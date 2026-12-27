// Køen: modtag filer til mellemlageret -> find titel -> godkend -> send -> omdøb på plads -> scan Jellyfin.
import * as fs from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { join, posix } from 'node:path';
import { kindOf, normalize, parse } from './parse.js';
import { clean, episodeFile, findExisting, findSeason, folderName, movieFile, seasonFolder } from './naming.js';
import { createTarget, sendFile } from './target.js';
import { Tmdb } from './tmdb.js';
import { readJson, writeJson } from './settings.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const RESERVE = 1024 ** 3; // lad altid 1 GB være fri
const integer = (v) => (v === null || v === '' || v === undefined ? null : Math.max(0, Math.min(9999, Math.trunc(Number(v)) || 0)));

export class Queue {
  constructor({ dataDir, settings, tmdbBase, retryMs = 5000 }) {
    Object.assign(this, { dataDir, settings, tmdbBase, retryMs });
    this.stage = join(dataDir, 'stage');
    this.stateFile = join(dataDir, 'queue.json');
    mkdirSync(this.stage, { recursive: true });
    const saved = readJson(this.stateFile, { items: [], groups: [] });
    this.items = new Map(saved.items.map((i) => [i.id, { ...i, status: i.status === 'sending' ? 'queued' : i.status, nextTry: 0 }]));
    this.groups = new Map(saved.groups.map((g) => [g.id, { ...g, searching: false }]));
    this.needScan = saved.needScan ?? false;
    this.receiving = new Set();
    this.applySettings();
    this.saver = setInterval(() => this.dirty && this.save(), 2000);
    this.timer = setInterval(() => this.kick(), Math.min(1000, retryMs));
    this.saver.unref(); this.timer.unref();
  }

  save() {
    this.dirty = false;
    writeJson(this.stateFile, { items: [...this.items.values()], groups: [...this.groups.values()], needScan: this.needScan });
  }
  applySettings() {
    this.abort?.abort(new Error('Indstillingerne blev ændret'));
    this.target?.close();
    const v = this.settings.values;
    this.target = createTarget({ ...v }, (hostKey) => { this.settings.values.hostKey = hostKey; this.settings.save(); });
    this.tmdb = new Tmdb({ key: v.tmdbKey, language: v.language, ...(this.tmdbBase && { base: this.tmdbBase }) });
    this.listings = new Map();
    for (const item of this.items.values()) item.nextTry = 0;
    for (const group of this.groups.values()) this.identify(group, !group.match && !group.manual);
  }
  async close() {
    clearInterval(this.saver); clearInterval(this.timer);
    this.closed = true;
    this.abort?.abort(new Error('Lukker'));
    this.target.close();
    await this.working;
    this.save();
  }

  item(id) { return this.items.get(id) ?? this.missing(); }
  group(id) { return this.groups.get(id) ?? this.missing(); }
  missing() { throw new HttpError(404, 'Findes ikke længere i køen'); }
  itemsOf(group, status) { return [...this.items.values()].filter((i) => i.group === group.id && (!status || i.status === status)); }
  stagePath(item) { return join(this.stage, item.id); }

  // --- Modtagelse fra browseren ---
  async add({ path, size, modified }) {
    const rel = String(path ?? '').replaceAll('\\', '/').split('/').filter((p) => p && p !== '.' && p !== '..').join('/');
    if (!kindOf(rel)) throw new HttpError(415, 'Kun video- og undertekstfiler kan tilføjes');
    if (!Number.isSafeInteger(size) || size <= 0) throw new HttpError(400, 'Filen er tom');
    const id = createHash('sha256').update(JSON.stringify([rel, size, modified])).digest('hex').slice(0, 24);
    const known = this.items.get(id);
    if (known && known.status !== 'done') return known;

    const disk = await fs.statfs(this.stage);
    const promised = [...this.items.values()].reduce((sum, i) => sum + (i.status === 'done' ? 0 : i.size - i.received), 0);
    if (disk.bavail * disk.bsize - promised - RESERVE < size) throw new HttpError(507, 'Ikke plads nok i mellemlageret');
    await fs.writeFile(join(this.stage, id), '');
    if (this.items.has(id) && this.items.get(id).status !== 'done') return this.items.get(id);

    const info = parse(rel);
    const key = [info.type, normalize(info.title), info.year].join('|');
    let group = [...this.groups.values()].find((g) => g.key === key);
    const item = { id, rel, name: rel.split('/').at(-1), size, received: 0, sent: 0, status: 'review', ...info, added: Date.now(), attempts: 0, nextTry: 0 };
    if (!group) {
      group = { id: randomUUID(), key, type: info.type, title: info.title, year: info.year, match: null, candidates: [], certain: false };
      this.groups.set(group.id, group);
      item.group = group.id;
      this.items.set(id, item);
      this.identify(group, true);
    } else {
      item.group = group.id;
      this.items.set(id, item);
      this.refresh(group);
    }
    this.save();
    return item;
  }

  async receive(id, offset, stream) {
    const item = this.item(id);
    if (this.receiving.has(id)) throw new HttpError(423, 'Filen modtages allerede');
    if (offset !== item.received) throw new HttpError(409, 'Forkert position');
    this.receiving.add(id);
    const file = await fs.open(this.stagePath(item), 'r+').catch((e) => { this.receiving.delete(id); throw e; });
    try {
      for await (const chunk of stream) {
        if (item.received + chunk.length > item.size) throw new HttpError(413, 'Filen er større end oplyst');
        let done = 0;
        while (done < chunk.length) done += (await file.write(chunk, done, chunk.length - done, item.received + done)).bytesWritten;
        item.received += chunk.length;
      }
    } finally {
      await file.close();
      this.receiving.delete(id);
      this.dirty = true;
    }
    if (item.received === item.size) { this.save(); this.kick(); }
    return item;
  }

  // --- Titel og sti ---
  async identify(group, search) {
    if (search) {
      group.searching = true;
      group.error = null;
      const type = group.type;
      try {
        const found = await this.tmdb.guess(group);
        // Brugeren kan have valgt noget selv, mens søgningen kørte.
        if (!group.match && group.type === type) Object.assign(group, found);
      } catch (e) { group.error = e.message; }
      group.searching = false;
    }
    await this.refresh(group);
  }

  async refresh(group) {
    const turn = group.turn = (group.turn ?? 0) + 1;
    const items = this.itemsOf(group, 'review');
    if (!group.match || !items.length) { this.dirty = true; return; }
    try {
      const paths = await this.plan(group, items, false);
      if (turn === group.turn) items.forEach((i, n) => { if (i.status === 'review') i.dest = paths[n]; });
    } catch (e) { if (turn === group.turn) group.error = e.message; }
    this.dirty = true;
  }

  async list(dir, strict) {
    const hit = this.listings.get(dir);
    if (hit && hit.until > Date.now() && !(strict && hit.failed)) return hit.names;
    let names = [];
    let failed = false;
    try { names = await this.target.list(dir); } catch (e) {
      if (e.code !== 2 && e.code !== 'ENOENT') {
        if (strict) throw new HttpError(502, `Kan ikke læse ${dir}: ${e.message}`);
        failed = true;
      }
    }
    this.listings.set(dir, { names, failed, until: Date.now() + (failed ? 10000 : 60000) });
    return names;
  }

  async plan(group, items, strict) {
    const { moviesDir, showsDir } = this.settings.values;
    const { match } = group;
    const tv = group.type === 'tv';
    const root = tv ? showsDir : moviesDir;
    if (!root) return items.map(() => null);
    const existing = findExisting(await this.list(root, strict), match);
    group.existing = existing;
    const folder = existing ?? folderName(match, this.settings.values[tv ? 'showIds' : 'movieIds']);
    const base = posix.join(root, folder);
    if (!tv) {
      const videos = this.itemsOf(group).filter((i) => i.kind === 'video');
      const versions = videos.length > 1 && new Set(videos.map((v) => v.resolution)).size === videos.length;
      return items.map((i) => posix.join(base, movieFile(folder, i, versions ? i.resolution : null)));
    }
    const seasons = await this.list(base, strict);
    return Promise.all(items.map(async (i) => {
      if (i.season === null || i.episode === null) return null;
      const title = match.tmdb && !(i.episodeEnd > i.episode) ? await this.tmdb.episodeTitle(match.tmdb, i.season, i.episode).catch(() => null) : null;
      return posix.join(base, findSeason(seasons, i.season) ?? seasonFolder(i.season), episodeFile(match, i, title));
    }));
  }

  async setMatch(id, { type, tmdb, title, year }) {
    const group = this.group(id);
    if (type !== 'tv' && type !== 'movie') throw new HttpError(400, 'Ugyldig type');
    const match = tmdb ? await this.tmdb.details(type, tmdb)
      : { type, title: clean(String(title ?? '').trim()), year: integer(year) || null, tmdb: null, imdb: null };
    if (!tmdb && !String(title ?? '').trim()) throw new HttpError(400, 'Skriv en titel');
    Object.assign(group, { type, match, certain: true, error: null });
    await this.refresh(group);
    this.save();
  }
  async editItem(id, input) {
    const item = this.item(id);
    if (item.status !== 'review') throw new HttpError(409, 'Filen er allerede godkendt');
    for (const key of ['season', 'episode', 'episodeEnd']) if (key in input) item[key] = integer(input[key]);
    if (!(item.episodeEnd > item.episode)) item.episodeEnd = item.episode;
    if ('lang' in input) item.lang = /^[a-z]{2,3}$/.test(input.lang) ? input.lang : null;
    await this.refresh(this.group(item.group));
    this.save();
  }

  async approve(id) {
    const group = this.group(id);
    if (!this.settings.ready) throw new HttpError(400, 'Udfyld forbindelse og mapper under Indstillinger først');
    if (!group.match) throw new HttpError(400, 'Vælg en titel først');
    const items = this.itemsOf(group, 'review');
    const paths = await this.plan(group, items, true);
    if (paths.includes(null)) throw new HttpError(400, 'Udfyld sæson og afsnit for alle filer');
    const taken = new Set([...this.items.values()].filter((i) => !['review', 'done'].includes(i.status)).map((i) => i.dest));
    for (const p of paths) {
      if (taken.has(p)) throw new HttpError(409, `To filer får samme navn: ${p.split('/').at(-1)}`);
      taken.add(p);
    }
    items.forEach((i, n) => Object.assign(i, {
      status: 'queued', dest: paths[n], sent: 0, error: null,
      part: posix.join(group.type === 'tv' ? this.settings.values.showsDir : this.settings.values.moviesDir, '.jellyupload', `${i.id}.part`),
    }));
    this.save();
    this.kick();
  }

  retry(id, overwrite) {
    const item = this.item(id);
    if (!['queued', 'conflict'].includes(item.status)) return;
    Object.assign(item, { status: 'queued', nextTry: 0, error: null, overwrite: overwrite || item.overwrite });
    this.save();
    this.kick();
  }
  async remove(id) {
    const item = this.item(id);
    this.items.delete(id);
    if (this.active === item) { this.abort.abort(new Error('Annulleret')); await this.working; }
    await fs.rm(this.stagePath(item), { force: true });
    if (item.part && item.status !== 'done') this.target.remove(item.part).catch(() => {});
    this.prune();
  }
  async removeGroup(id) { for (const i of this.itemsOf(this.group(id), 'review')) await this.remove(i.id); }
  clearDone() {
    for (const i of this.items.values()) if (i.status === 'done') this.items.delete(i.id);
    this.prune();
  }
  prune() {
    for (const g of this.groups.values()) if (!this.itemsOf(g).length) this.groups.delete(g.id);
    this.save();
  }

  // --- Afsendelse ---
  kick() {
    if (this.working || this.closed) return;
    const next = [...this.items.values()].find((i) => i.status === 'queued' && i.received === i.size && i.nextTry <= Date.now());
    const work = next ? this.send(next) : this.needScan && ![...this.items.values()].some((i) => i.status === 'queued') ? this.scan() : null;
    if (!work) return;
    this.working = work.catch((e) => console.error(e)).finally(() => { this.working = null; if (next) this.kick(); });
  }

  async send(item) {
    const { target } = this;
    this.active = item;
    this.abort = new AbortController();
    const { signal } = this.abort;
    item.status = 'sending';
    item.error = null;
    try {
      const partSize = await target.size(item.part);
      const existing = await target.size(item.dest);
      const alreadyMoved = item.finishing && partSize === null && existing === item.size;
      if (!alreadyMoved) {
        if (existing !== null && !item.overwrite) { item.status = 'conflict'; return; }
        await target.mkdirp(posix.dirname(item.part));
        const offset = partSize === null ? 0 : Math.max(0, Math.min(partSize, item.size) - target.rewind);
        item.sent = offset;
        await sendFile(target, this.stagePath(item), item.part, {
          offset, exists: partSize !== null, signal, onProgress: (n) => { item.sent = n; },
        });
        if ((await target.size(item.part)) !== item.size) throw new Error('Filen på serveren har forkert størrelse');
        signal.throwIfAborted();
        await target.mkdirp(posix.dirname(item.dest));
        if (!item.overwrite && (await target.size(item.dest)) !== null) { item.status = 'conflict'; return; }
        item.finishing = true;
        this.save();
        await target.rename(item.part, item.dest, item.overwrite);
      }
      Object.assign(item, { status: 'done', sent: item.size, finished: Date.now(), attempts: 0 });
      this.needScan = true;
      this.listings.clear();
      await fs.rm(this.stagePath(item), { force: true });
    } catch (e) {
      // Prøv igen med stigende pause, højst fem minutter.
      item.status = 'queued';
      item.error = e.message;
      item.nextTry = Date.now() + Math.min(300000, this.retryMs * 2 ** Math.min(item.attempts++, 10));
    } finally {
      this.active = null;
      this.save();
    }
  }

  async scan() {
    this.needScan = false;
    const { jellyfinUrl, jellyfinKey } = this.settings.values;
    if (!jellyfinUrl || !jellyfinKey) return;
    try {
      await jellyfin(this.settings.values, '/Library/Refresh', 'POST');
      this.scanStatus = { ok: true, at: Date.now() };
    } catch (e) { this.scanStatus = { ok: false, at: Date.now(), error: e.message }; }
    this.dirty = true;
  }

  state() {
    return {
      ready: this.settings.ready, tmdb: Boolean(this.settings.values.tmdbKey), scan: this.scanStatus ?? null,
      groups: [...this.groups.values()].map(({ turn, key, ...g }) => g),
      items: [...this.items.values()].map(({ part, ...i }) => i),
    };
  }
}

export async function jellyfin({ jellyfinUrl, jellyfinKey }, path, method = 'GET') {
  const res = await fetch(jellyfinUrl.replace(/\/+$/, '') + path, {
    method, headers: { authorization: `MediaBrowser Token="${jellyfinKey}"` }, signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(res.status === 401 ? 'Jellyfin afviste API-nøglen' : `Jellyfin svarede ${res.status}`);
  return res;
}
