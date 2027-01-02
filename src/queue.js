// The queue: receive files to staging -> find title -> approve -> send -> rename into place -> scan Jellyfin.
import { doubtful, discTracks, languageList, planTracks } from './tracks.js';
import * as fs from 'node:fs/promises';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { join, posix } from 'node:path';
import { kindOf, normalize, parse } from './parse.js';
import { EXTRAS, clean, episodeFile, findExisting, findSeason, folderName, movieFile, seasonFolder, sidecars } from './naming.js';
import { findCopies, pickTitles } from './dvd.js';
import { Speed } from './speed.js';
import { Discs } from './auto.js';
import { Disks } from './disks.js';
import { makeTrickplay, trickplayDir } from './trickplay.js';
import { createTarget, sendFile } from './target.js';
import { Tmdb } from './tmdb.js';
import { readJson, writeJson } from './settings.js';
import { sizeOf } from './system.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const RESERVE = 1024 ** 3; // always leave 1 GB free
const FORMATS = ['original', 'mp4']; // as on the disc, or a copy that browsers can play
const HARD = 'Subtitles were hard to read, or are missing';
const SCAN_PACE = 600000; // between two scans while there is more to send
const CHECKS = [10, 30, 90, 180, 360, 600, 1200, 1800]; // seconds after Jellyfin was asked to scan
const LATE = 3600000; // how often it looks for a video that it has told the user about
const LATEST = 14 * 86400000; // and for how long
const troubleOf = (e) => (e.cause?.code === 'ECONNREFUSED' || e.message === 'fetch failed' ? 'Jellyfin does not answer' : e.message);
const DVD = 7e9; // what a typical disc takes, to tell how many there is room for
const integer = (v) => (v === null || v === '' || v === undefined ? null : Math.max(0, Math.min(9999, Math.trunc(Number(v)) || 0)));

export class Queue {
  constructor({ dataDir, settings, tmdbBase, retryMs = 5000, disks = new Disks({ dataDir }) }) {
    Object.assign(this, { dataDir, settings, tmdbBase, retryMs, disks });
    this.stage = join(dataDir, 'stage');
    this.menus = join(dataDir, 'menus');
    this.stateFile = join(dataDir, 'queue.json');
    this.discs = new Discs(join(dataDir, 'discs.json'));
    mkdirSync(this.stage, { recursive: true });
    this.sweep(this.stage); // rips that were interrupted
    const saved = readJson(this.stateFile, { items: [], groups: [], named: true });
    this.named = saved.named ?? false; // see moveFolders
    this.items = new Map(saved.items.map((i) => [i.id, { ...i, status: i.status === 'sending' ? 'queued' : i.status, nextTry: 0 }]));
    // A rip cannot be resumed; the disc is read again after a restart.
    for (const i of this.items.values()) if (i.rip && i.rip !== 'done') this.items.delete(i.id);
    for (const i of this.items.values()) delete i.copying; // starts over
    this.groups = new Map(saved.groups.map((g) => [g.id, { ...g, searching: false, ...(g.menus === 'reading' && { menus: 0 }) }]));
    this.toScan = new Set(saved.toScan ?? []); // our libraries with something new that Jellyfin has not been told about
    this.scanSince = Date.now();
    this.nextScan = 0; // after a failure
    this.checks = saved.checks ?? []; // what Jellyfin should have found: { id, path, root, at, asked, tries, next, again }
    this.leftovers = saved.leftovers ?? [];
    this.receiving = new Set();
    this.present = new Set();
    this.applySettings();
    this.prune();
    this.seek(this.lost());
    this.measure().catch(() => {});
    this.moveFolders().catch(() => {});
    this.saver = setInterval(() => this.dirty && this.save(), 2000);
    this.timer = setInterval(() => { this.kick(); this.recheck(); }, Math.min(1000, retryMs));
    this.saver.unref(); this.timer.unref();
  }

  save() {
    this.dirty = false;
    writeJson(this.stateFile, { items: [...this.items.values()], groups: [...this.groups.values()], toScan: [...this.toScan], checks: this.checks, leftovers: this.leftovers, named: this.named });
  }
  applySettings() {
    this.abort?.abort(new Error('The settings were changed'));
    this.target?.close();
    const v = this.settings.values;
    this.target = createTarget({ ...v }, (hostKey) => { this.settings.values.hostKey = hostKey; this.settings.save(); });
    this.tmdb = new Tmdb({ key: v.tmdbKey, language: v.language, ...(this.tmdbBase && { base: this.tmdbBase }) });
    this.listings = new Map();
    this.server = [];
    this.serverMeasured = 0;
    this.nextScan = this.scanFails = 0;
    for (const item of this.items.values()) item.nextTry = 0;
    for (const group of this.groups.values()) this.identify(group, !group.match && !group.manual);
  }
  async close() {
    clearInterval(this.saver); clearInterval(this.timer);
    this.closed = true;
    this.abort?.abort(new Error('Shutting down'));
    this.drawing?.abort.abort();
    await this.drawing?.done;
    this.target.close();
    await this.working;
    this.save();
  }

  item(id) { return this.items.get(id) ?? this.missing(); }
  group(id) { return this.groups.get(id) ?? this.missing(); }
  missing() { throw new HttpError(404, 'No longer in the queue'); }
  itemsOf(group, status) { return [...this.items.values()].filter((i) => i.group === group.id && (!status || i.status === status)); }
  // Every file stays on the disk it was made on, also when another disk is chosen later.
  folderOf(item) { return item.disk ? this.disks.folder(item.disk) : this.stage; }
  away(item) { return Boolean(item.disk) && !this.disks.connected(item.disk); }
  // Where new files go. Never somewhere else than chosen: this machine's own disk may be small.
  async room() {
    const { disk, diskName } = this.settings.values;
    if (disk && !this.disks.connected(disk)) throw new HttpError(409, `The disk ${diskName} is not connected. Connect it, or choose another under Settings, Storage`);
    const folder = disk ? this.disks.folder(disk) : this.stage;
    const s = await fs.statfs(folder);
    return { folder, disk: disk || null, total: s.blocks * s.bsize, free: s.bavail * s.bsize - this.promised(disk || null) };
  }
  rippingTo(disk) { return [...(this.items?.values() ?? [])].some((i) => (i.disk ?? '') === disk && ['waiting', 'ripping'].includes(i.rip)); }
  // Half finished rips. Nothing can go on from them.
  sweep(folder, disk = '') {
    if (this.rippingTo(disk)) return;
    for (const n of readdirSync(folder)) if (n.startsWith('rip-')) rmSync(join(folder, n), { recursive: true, force: true });
  }
  // What is in JellyMaker's folder on a disk, and why. '' is the machine's own.
  async contents(disk) {
    if (disk && !this.disks.connected(disk)) throw new HttpError(409, 'The disk is not connected');
    const folder = disk ? this.disks.folder(disk) : this.stage;
    const found = new Map();
    for (const name of (await fs.readdir(folder)).sort()) {
      const id = name.replace(/\.(trickplay|copy)$/, '');
      if (found.has(id)) found.get(id).names.push(name); else found.set(id, { names: [name] });
    }
    const files = await Promise.all([...found].map(async ([id, { names }]) => {
      const size = (await Promise.all(names.map((n) => sizeOf(join(folder, n))))).reduce((a, b) => a + b, 0);
      const item = this.items.get(id);
      if (item && (item.disk ?? '') === disk && (item.status !== 'done' || item.local)) {
        const deleteAt = item.status === 'done' ? this.deleteAt(item) : null;
        return { id, size, kind: item.status === 'done' ? 'copy' : item.status === 'review' ? 'review' : 'queued', name: item.dest ? posix.basename(item.dest) : item.name, ...(item.status === 'done' && { deleteAt: Number.isFinite(deleteAt) ? deleteAt : null }) };
      }
      if (item?.copy && (item.disk ?? '') === disk) return { id, size, kind: 'texts', name: `Subtitles for ${posix.basename(item.dest)}` };
      if (this.keeps?.(id)) return { id, size, kind: 'reformat', name: 'A copy that plays everywhere' };
      const rip = id.startsWith('rip-');
      if (rip && this.rippingTo(disk)) return { id, size, kind: 'ripping' };
      const changed = await fs.stat(join(folder, names[0])).then((s) => s.mtimeMs, () => null);
      return { id, size, kind: 'left', rip, changed, names };
    }));
    const s = await fs.statfs(folder);
    const used = (s.blocks - s.bfree) * s.bsize;
    return { files: files.sort((a, b) => b.size - a.size), used, other: Math.max(0, used - files.reduce((sum, f) => sum + f.size, 0)) };
  }
  // Deletes only what nothing in JellyMaker uses any more, and only what the user has seen.
  async clean(disk, ids) {
    const { files } = await this.contents(disk);
    const folder = disk ? this.disks.folder(disk) : this.stage;
    for (const f of files) if (f.kind === 'left' && ids.includes(f.id) && !this.items.has(f.id)) for (const n of f.names) await fs.rm(join(folder, n), { recursive: true, force: true });
    await this.measure();
  }
  // Connects the disks in use, and tidies up those that come back.
  async watchDisks() {
    const ids = [...new Set([this.settings.values.disk, ...[...this.items.values()].map((i) => i.disk), ...this.leftovers.map((l) => l.disk)].filter(Boolean))];
    if (ids.length) await this.disks.keep(ids);
    for (const id of ids) {
      const now = this.disks.connected(id);
      if (now && !this.present.has(id)) this.sweep(this.disks.folder(id), id);
      if (now) this.present.add(id); else this.present.delete(id);
    }
    for (const l of this.leftovers.filter((l) => this.disks.connected(l.disk))) {
      await this.removeStaged(l);
      this.leftovers.splice(this.leftovers.indexOf(l), 1);
      this.dirty = true;
    }
  }
  // Uses a disk for everything from now on. '' is the machine's own.
  async useDisk(id) {
    let name = '';
    if (id) {
      const disk = (await this.disks.list()).find((d) => d.id === id);
      if (!disk) throw new HttpError(404, 'The disk is not there');
      if (disk.problem) throw new HttpError(409, disk.problem);
      await this.disks.connect(id);
      name = disk.name;
    }
    this.settings.update(this.settings.merge({ disk: id, diskName: name }));
    await this.measure();
  }
  // Not while something on it is still waiting to be uploaded.
  async mayFormat(name) {
    const disk = (await this.disks.list()).find((d) => d.disk === name);
    if (disk?.id && [...this.items.values()].some((i) => i.disk === disk.id && (i.status !== 'done' || i.local))) throw new HttpError(409, 'Files in JellyMaker are still on this disk. Send or remove them first');
    return disk?.id;
  }
  async formatDisk(name, print, confirm) {
    const old = await this.mayFormat(name);
    const id = await this.disks.format(name, print, confirm);
    this.leftovers = this.leftovers.filter((l) => l.disk !== old);
    await this.useDisk(id);
  }
  async releaseDisk(id) {
    const mine = [...this.items.values()].filter((i) => i.disk === id);
    if (mine.some((i) => ['waiting', 'ripping'].includes(i.rip))) throw new HttpError(409, 'Wait until the discs have been ripped');
    if (mine.some((i) => this.receiving.has(i.id))) throw new HttpError(409, 'Wait until the files from your browser have been received');
    if (mine.includes(this.active)) throw new HttpError(409, 'Wait until it has been sent');
    if (mine.includes(this.drawing?.item)) throw new HttpError(409, 'Timeline images are being made. Try again in a moment');
    if (this.keeps?.(null, id)) throw new HttpError(409, 'A film is being converted on this disk. Finish it first');
    this.disks.resting.add(id); // nothing new is started from it
    await this.disks.disconnect(id);
    if (this.settings.values.disk === id) this.settings.update(this.settings.merge({ disk: '', diskName: '' }));
    await this.measure();
  }
  stagePath(item) { return join(this.folderOf(item), item.id); }
  tilesPath(item) { return `${this.stagePath(item)}.trickplay`; }
  copyPath(item) { return `${this.stagePath(item)}.copy`; } // what goes with a video that was converted
  async removeStaged(item) {
    if (this.away(item)) { this.leftovers.push({ id: item.id, disk: item.disk }); return; } // when the disk is back
    await fs.rm(this.stagePath(item), { force: true });
    await fs.rm(this.tilesPath(item), { recursive: true, force: true });
    // Subtitles that may be wrong can be corrected, and the pictures compared, as long as the video is in the list.
    if (!(item.status === 'done' && this.items.has(item.id) && (item.copy?.compare?.length || item.copy?.subs.some((s) => s.hard || s.pictures)))) await fs.rm(this.copyPath(item), { recursive: true, force: true });
  }

  // The space needed by what is on its way in: from browsers, and from discs that are being ripped.
  promised(disk = null) {
    let sum = 0;
    const extra = new Map(); // sorting the tracks needs room for a title twice, for each disc
    for (const i of this.items.values()) {
      if ((i.disk ?? null) !== disk || i.status === 'done' || ['pending', 'failed', 'done'].includes(i.rip)) continue;
      sum += i.rip ? i.size * (1 - i.ripped) : i.size - i.received;
      if (i.rip) extra.set(i.group, Math.max(i.size, extra.get(i.group) ?? 0));
    }
    // Up to two are converted at a time, and each needs room for one more.
    const convert = [...this.items.values()].filter((i) => (i.disk ?? null) === disk && (this.needsCopy(i) || (i.rip && i.rip !== 'done' && i.format !== 'original'))).map((i) => i.size);
    return [...extra.values()].reduce((a, b) => a + b, sum) + convert.sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0);
  }

  // --- Copies for browsers instead of what is on the disc ---
  // How a disc is saved: 'mine' follows the settings, 'disc' changes nothing, and null means that the user has not been asked yet.
  wayOf(group) { const { discWay } = this.settings.values; return group?.way ?? (discWay === 'ask' ? null : discWay); }
  formatOf(group) { if (!group.format && this.wayOf(group) === 'disc') return 'original'; return group.format ? (group.format === 'original' ? 'original' : 'mp4') : this.itemsOf(group).some((i) => i.rip === 'pending') ? this.settings.values.ripFormat : 'original'; }
  // Gives the files the right ending. What has been converted, or is being, stays as it is.
  applyFormat(group) {
    if (!group.disc) return;
    const format = this.formatOf(group);
    for (const i of this.itemsOf(group, 'review')) if (i.rip && !i.copy && !i.copying && !i.copyFailed) Object.assign(i, { format, name: format === 'original' ? 'title.mkv' : 'title.mp4' });
  }
  // Waits for the user when the subtitles were hard to read.
  careful(group) { return group.careful ?? this.settings.values.hardSubs === 'ask'; }
  // The subtitles have been checked, and that was all it waited for.
  async release(item) {
    if (!item.held || item.status !== 'review' || doubtful(item.copy)) return;
    await this.approve(item.group, [item.id]).catch((e) => { this.group(item.group).error = e.message; });
  }
  needsCopy(i) { return Boolean(i.format) && i.format !== 'original' && !i.copy && !i.copyFailed && i.rip === 'done' && ['review', 'queued'].includes(i.status); }
  // Those that have been approved first.
  nextCopy(running = new Map()) {
    const all = [...this.items.values()].filter((i) => this.needsCopy(i) && !this.away(i) && !running.has(i.id));
    return all.find((i) => i.status === 'queued') ?? all[0] ?? null;
  }
  async copyDone(item, copy) {
    const { size } = await fs.stat(this.stagePath(item));
    Object.assign(item, { copy, size, received: size, copyWait: null });
    const group = this.groups.get(item.group);
    if (group && this.careful(group) && doubtful(copy) && (this.canChange(item) || (item.status === 'review' && group.auto))) {
      // The others that are on their way go on. Those that are still being ripped wait too.
      Object.assign(item, { status: 'review', held: true, error: null, nextTry: 0 });
      Object.assign(group, { auto: false, waits: [HARD] });
    }
    this.save();
    this.kick();
  }
  // The title is uploaded as it was on the disc instead.
  copyFailed(item, message) {
    Object.assign(item, { copyFailed: message, copyWait: null, name: 'title.mkv', ...(item.dest && { dest: item.dest.replace(/\.mp4$/, '.mkv') }) });
    this.save();
    this.kick();
  }
  textsOf(item) { return item.copy ? sidecars(item.dest.replace(/\.[^./]+$/, ''), item.copy.subs) : []; }

  // --- Receiving from the browser ---
  async add({ path, size, modified }) {
    const rel = String(path ?? '').replaceAll('\\', '/').split('/').filter((p) => p && p !== '.' && p !== '..').join('/');
    if (!kindOf(rel)) throw new HttpError(415, 'Only video and subtitle files can be added');
    if (!Number.isSafeInteger(size) || size <= 0) throw new HttpError(400, 'The file is empty');
    const id = createHash('sha256').update(JSON.stringify([rel, size, modified])).digest('hex').slice(0, 24);
    const known = this.items.get(id);
    if (known && known.status !== 'done') return known;

    const { folder, disk, free } = await this.room();
    if (free - RESERVE < size) throw new HttpError(507, 'Not enough space on the JellyMaker machine. Deleting local copies may help');
    await fs.writeFile(join(folder, id), '');
    if (this.items.has(id) && this.items.get(id).status !== 'done') return this.items.get(id);

    const info = parse(rel);
    const key = [info.type, normalize(info.title), info.year].join('|');
    let group = [...this.groups.values()].find((g) => g.key === key);
    const item = { id, disk, rel, name: rel.split('/').at(-1), size, received: 0, sent: 0, status: 'review', ...info, added: Date.now(), attempts: 0, nextTry: 0 };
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
    if (item.rip) throw new HttpError(409, 'The file comes from the DVD drive');
    if (this.receiving.has(id)) throw new HttpError(423, 'The file is already being received');
    if (offset !== item.received) throw new HttpError(409, 'Wrong offset');
    this.receiving.add(id);
    const file = await fs.open(this.stagePath(item), 'r+').catch((e) => { this.receiving.delete(id); throw e; });
    try {
      for await (const chunk of stream) {
        if (item.received + chunk.length > item.size) throw new HttpError(413, 'The file is larger than announced');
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

  // --- DVD ---
  // `again` is what is known about a disc that was not finished: only what is missing is suggested, with the numbers it had.
  addDisc({ title, season, disc, label, type, titles, extra = [], print = null, again = null }) {
    const old = again && this.groups.get(again.group);
    const all = [...titles, ...extra].map(({ index, label, seconds, bytes }) => ({ index, label, seconds, bytes })); // also those that are not ripped
    if (old) {
      old.titles = all;
      for (const i of this.itemsOf(old)) if (i.rip === 'failed' && again.missing.some((m) => m.title === i.title)) this.items.delete(i.id);
      this.addTitles(old, [...titles, ...extra].filter((t) => again.missing.some((m) => m.title === t.index)), titles, label);
      this.restore(old, again);
      Object.assign(old, { auto: false, waits: null, onlyMissing: true });
      this.identify(old, !old.match);
      return old;
    }
    const group = { id: randomUUID(), key: `dvd|${randomUUID()}`, type, title, year: null, match: null, candidates: [], certain: false, auto: type === 'movie', disc: { label, season, number: disc, print }, titles: all };
    this.groups.set(group.id, group);
    this.addTitles(group, [...titles, ...extra], titles, label);
    this.chooseTitles(group);
    if (again?.missing.length) {
      this.restore(group, again);
      if (again.match) Object.assign(group, { type: again.match.type, match: again.match, certain: true });
    }
    this.identify(group, !group.match);
    return group;
  }
  restore(group, { missing }) {
    for (const i of this.itemsOf(group)) {
      if (i.rip !== 'pending') continue;
      const known = missing.find((m) => m.title === i.title);
      Object.assign(i, { selected: Boolean(known) }, known);
    }
  }
  addTitles(group, titles, all, label) {
    const copies = findCopies(all);
    for (const t of titles) {
      const id = randomUUID().replaceAll('-', '').slice(0, 24);
      this.items.set(id, {
        id, group: group.id, rel: `${label}, title ${t.label ?? t.index + 1}`, label: t.label, hidden: t.hidden, name: 'title.mkv', kind: 'video', title: t.index, cells: t.cells, copyOf: copies.get(t.index) ?? null, seconds: t.seconds,
        size: t.bytes, received: 0, sent: 0, status: 'review', rip: 'pending', ripped: 0, number: t.number, selected: false, resolution: null,
        discTracks: t.tracks, season: null, episode: null, episodeEnd: null, added: Date.now(), attempts: 0, nextTry: 0,
      });
    }
  }
  chooseTitles(group) {
    const items = this.itemsOf(group).filter((i) => i.rip === 'pending');
    const picked = pickTitles(items.filter((i) => !i.hidden).map((i) => ({ index: i.title, seconds: i.seconds, cells: i.cells })), group.type);
    for (const i of items) Object.assign(i, { selected: picked.includes(i.title), extra: null, season: null });
    this.numberEpisodes(group, group.disc.season ?? 1, group.disc.number > 1 ? null : 1);
  }
  // Which audio and subtitles to keep: what is ticked for the disc, and otherwise the settings.
  trackRules(group) {
    const v = this.settings.values;
    if (this.wayOf(group) === 'disc') return { audioLangs: [], subLangs: [], others: 'exact', subsOn: v.subsOn, original: null };
    return { audioLangs: languageList(v.audioLangs), subLangs: languageList(v.subLangs), others: v.otherLangs, subsOn: v.subsOn, original: group?.match?.originalLang ?? null, picked: group?.picked };
  }
  // The tracks on the chosen titles, and whether they will be kept.
  trackChoices(group) {
    const found = new Map();
    const rules = this.trackRules(group);
    for (const i of this.itemsOf(group)) {
      if (i.rip !== 'pending' || !i.selected) continue;
      const { keys } = planTracks(i.discTracks, rules);
      for (const { id, ...t } of discTracks(i.discTracks)) found.set(t.key, { ...t, on: keys.includes(t.key) || Boolean(found.get(t.key)?.on) });
    }
    return [...found.values()].sort((a, b) => a.type.localeCompare(b.type));
  }
  pickTracks(group, input) {
    const known = this.trackChoices(group);
    const picked = { ...group.picked };
    for (const { key } of known) if (typeof input?.[key] === 'boolean') picked[key] = input[key];
    const audio = known.filter((t) => t.type === 'audio');
    if (audio.length && audio.every((t) => !(picked[t.key] ?? t.on))) throw new HttpError(400, 'Keep at least one audio track');
    group.picked = picked;
  }
  // Consecutive episodes. If the first is unknown (disc 2 onwards) it must be filled in, so nothing gets a wrong number.
  numberEpisodes(group, season, first) {
    let next = first;
    for (const i of this.itemsOf(group, 'review').sort((a, b) => (group.disc ? a.title - b.title : 0))) {
      if (i.extra || (i.season === 0 && season !== 0)) continue; // extra material and specials have their own place
      const on = group.type === 'tv' && (i.rip !== 'pending' || i.selected);
      i.season = on ? season : null;
      i.episode = i.episodeEnd = on && next !== null ? next++ : null;
    }
  }
  dropDisc(groupId) {
    for (const i of this.items.values()) if (i.group === groupId && i.rip === 'pending') this.items.delete(i.id);
    this.prune();
  }
  // self: started by full auto.
  async startRip(groupId, { auto, self }) {
    const group = this.group(groupId);
    const format = this.formatOf(group);
    const pending = this.itemsOf(group).filter((i) => i.rip === 'pending');
    const items = pending.filter((i) => i.selected);
    if (!items.length) throw new HttpError(400, 'Choose at least one title on the disc');
    const { disk, free } = await this.room();
    if (free - RESERVE < items.reduce((sum, i) => sum + i.size, 0) + Math.max(...items.map((i) => i.size))) throw new HttpError(507, 'Not enough space to rip the disc. Deleting local copies may help');
    for (const i of pending) if (i.selected) Object.assign(i, { rip: 'waiting', disk }); else this.items.delete(i.id);
    Object.assign(group, { way: this.wayOf(group) ?? 'mine', format, auto: Boolean(auto), self: Boolean(self), waits: null });
    this.applyFormat(group);
    this.save();
    return items;
  }
  // A title that was not chosen before the rip began. `check` tells whether it is still going on.
  async addToRip(groupId, title, { all, label, check }) {
    const group = this.group(groupId);
    const have = () => { if (this.itemsOf(group).some((i) => i.title === title.index)) throw new HttpError(409, 'That title is in the list already'); };
    have();
    const { disk, free } = await this.room();
    if (free - RESERVE < title.bytes * 2) throw new HttpError(507, 'Not enough space for that title. Deleting local copies may help');
    check();
    have();
    this.addTitles(group, [title], all, label);
    const item = this.itemsOf(group).find((i) => i.title === title.index);
    item.selected = true;
    this.sortSelected(group, item);
    if (group.type === 'tv' && item.season) {
      // It most likely follows the one before it on the disc.
      const others = this.itemsOf(group).filter((i) => i !== item && !i.extra && i.season === item.season && i.episode !== null);
      const before = others.filter((i) => i.title < item.title).sort((a, b) => b.title - a.title)[0];
      const next = before && before.episodeEnd + 1;
      if (next && !others.some((i) => i.episode <= next && i.episodeEnd >= next)) item.episode = item.episodeEnd = next;
    }
    Object.assign(item, { rip: 'waiting', disk });
    this.applyFormat(group);
    await this.refresh(group).catch(() => {});
    this.save();
    return item;
  }
  async ripDone(item, file) {
    if (!this.items.has(item.id)) return;
    await fs.rename(file, this.stagePath(item));
    const { size } = await fs.stat(this.stagePath(item));
    Object.assign(item, { rip: 'done', ripped: 1, phase: null, size, received: size });
    this.save();
    this.onCopy?.();
  }
  // Uploads each title as soon as it has been ripped, while the rest of the disc is still being ripped.
  async autoApprove() {
    if (this.approving) return;
    this.approving = true;
    try {
      for (const group of [...this.groups.values()]) {
        if (!group.disc || !group.auto || !group.match || group.nextAuto > Date.now()) continue;
        const items = this.itemsOf(group, 'review');
        let ready = items.filter((i) => i.rip === 'done');
        // An episode without a number waits for one. When everything has been ripped, the user is told.
        if (items.some((i) => ['waiting', 'ripping'].includes(i.rip)) && group.type === 'tv') ready = ready.filter((i) => i.extra || (i.season !== null && i.episode !== null));
        if (!ready.length) continue;
        try { await this.approve(group.id, ready.map((i) => i.id)); group.error = null; if (!group.auto) this.holdBack(group); } catch (e) {
          group.error = e.message;
          if (e.status === 502) group.nextAuto = Date.now() + 30000; // the server is not responding right now
          else group.auto = false; // the user must fix something
        }
      }
    } finally { this.approving = false; }
  }
  // Nothing of it is on the server yet.
  canChange(i) { return i.status === 'queued' && i !== this.active && !i.sent && !i.finishing; }
  // Titles from a disc that are waiting to be sent wait for the user instead. They go on being made playable.
  holdBack(group) { for (const i of this.itemsOf(group, 'queued')) if (i.rip && this.canChange(i)) Object.assign(i, { status: 'review', error: null, nextTry: 0 }); }
  async editGroup(id, input) {
    const group = this.group(id);
    if ('library' in input) group.library = this.settings.libraries(group.type).find((l) => l.id === input.library)?.id ?? null;
    if ('careful' in input) group.careful = Boolean(input.careful);
    if ('auto' in input) {
      group.auto = Boolean(input.auto);
      if (!group.auto) this.holdBack(group);
      else if (!this.careful(group) || !this.itemsOf(group, 'review').some((i) => i.held)) group.waits = null;
      else group.auto = false;
    }
    if (['mine', 'disc'].includes(input.way)) {
      if (this.itemsOf(group).some((i) => i.rip && i.rip !== 'pending')) throw new HttpError(409, 'The disc is being ripped already');
      Object.assign(group, { way: input.way, format: null, picked: {} });
    } else if (('tracks' in input || 'format' in input) && !this.wayOf(group)) group.way = 'mine';
    if (FORMATS.includes(input.format)) {
      group.format = input.format;
      const format = this.formatOf(group);
      const ending = format === 'original' ? '.mkv' : '.mp4';
      for (const i of this.itemsOf(group, 'queued')) if (i.rip && this.canChange(i) && !i.copy && !i.copying && !i.copyFailed) Object.assign(i, { format, name: `title${ending}`, dest: i.dest.replace(/\.(mkv|mp4)$/, ending), copyWait: null });
    }
    if ('tracks' in input) this.pickTracks(group, input.tracks);
    if (input.skipThere) for (const i of this.itemsOf(group)) if (i.rip === 'pending' && i.there) i.selected = false;
    if ('firstEpisode' in input) this.numberEpisodes(group, integer(input.season) ?? 1, integer(input.firstEpisode));
    else if (group.disc && integer(input.season) > 0) {
      // The same episodes, in another season. Specials have their own place.
      group.disc.season = integer(input.season);
      for (const i of this.itemsOf(group, 'review')) if (!i.extra && (i.season || (group.type === 'tv' && i.season === null && (i.rip !== 'pending' || i.selected)))) i.season = group.disc.season;
    }
    await this.refresh(group);
    this.save();
    this.onCopy?.();
    this.kick();
  }

  // --- Title and path ---
  async identify(group, search) {
    if (search) {
      group.searching = true;
      group.error = null;
      const type = group.type;
      try {
        const found = await this.tmdb.guess(group);
        // The user may have chosen a title while the search was running.
        if (!group.match && group.type === type) Object.assign(group, found);
      } catch (e) { group.error = e.message; }
      group.searching = false;
    }
    await this.refresh(group);
  }

  async refresh(group) {
    const turn = group.turn = (group.turn ?? 0) + 1;
    this.applyFormat(group);
    const items = this.itemsOf(group, 'review');
    if (!group.match || !items.length) { this.dirty = true; return; }
    try {
      const paths = await this.plan(group, items, false);
      const { names, failed } = await this.onServer(group, items);
      if (turn === group.turn) {
        items.forEach((i, n) => { if (i.status === 'review') Object.assign(i, { dest: paths[n], there: names[n] }); });
        Object.assign(group, { unchecked: failed, nextCheck: Date.now() + 30000 });
      }
    } catch (e) { if (turn === group.turn) group.error = e.message; }
    this.dirty = true;
  }

  // Free space, less what is on its way, and about how many DVDs that is.
  async measure() {
    this.measured = Date.now();
    const { diskName: name } = this.settings.values;
    const room = await this.room().catch(() => null);
    const free = Math.max(0, room?.free ?? 0);
    this.space = !room ? { name, away: true } : { name, free, total: room.total, discs: Math.max(0, Math.floor((free - RESERVE) / DVD)) };
  }
  // How full the disks with the libraries are. Several libraries are often on the same one.
  async measureServer() {
    this.serverMeasured = Date.now();
    if (!this.settings.ready) return;
    const { target } = this;
    const libraries = this.settings.libraries();
    // All at once, so that what is being uploaded does not come between them.
    const spaces = await Promise.all(libraries.map(({ path }) => target.space(path).catch(() => null)));
    const disks = [];
    for (const [i, s] of spaces.entries()) {
      if (!s) continue;
      // Shared folders on a NAS look like disks of their own, but have exactly the same room left. With ZFS each only counts
      // what is in itself.
      const same = disks.find((d) => d.ids.includes(s.id) || d.free === s.free);
      if (!same) { disks.push({ names: [libraries[i].name], ids: [s.id], sizes: [s.size], free: s.free, used: s.used }); continue; }
      same.names.push(libraries[i].name);
      if (!same.ids.includes(s.id) && !same.sizes.includes(s.size)) same.used += s.used;
      same.ids.push(s.id);
      same.sizes.push(s.size);
    }
    if (target === this.target && !this.closed) this.server = disks.map(({ names, free, used }) => ({ names, free, used }));
  }
  // Looks again when the server could not be reached.
  recheck() {
    if (!(Date.now() - this.measured < 5000)) { this.measure().catch(() => {}); this.watching ??= this.watchDisks().catch((e) => console.error(e.message)).finally(() => { this.watching = null; }); }
    for (const group of this.groups.values()) {
      if (!group.unchecked || group.nextCheck > Date.now()) continue;
      group.nextCheck = Date.now() + 30000;
      this.refresh(group);
    }
  }

  async list(dir, strict, files = false) {
    const key = files ? `${dir}/*` : dir;
    const hit = this.listings.get(key);
    if (hit && hit.until > Date.now() && !(strict && hit.failed)) return hit.names;
    let names = [];
    let failed = false;
    try { names = await this.target.list(dir, files); } catch (e) {
      if (e.code !== 2 && e.code !== 'ENOENT') {
        if (strict) throw new HttpError(502, `Cannot read ${dir}: ${e.message}`);
        failed = true;
      }
    }
    this.listings.set(key, { names, failed, until: Date.now() + (failed ? 10000 : 60000) });
    return names;
  }

  // The chosen library, or the one that already has the title, or the first of its kind.
  async libraryOf(group, strict) {
    const all = this.settings.libraries(group.type);
    const fixed = all.find((l) => l.id === group.library) ?? (strict && all.find((l) => l.id === group.target));
    if (fixed || all.length < 2) return fixed || all[0];
    for (const l of all) if (findExisting(await this.list(l.path), group.match)) return l;
    return all[0];
  }

  async plan(group, items, strict) {
    const { match } = group;
    const tv = group.type === 'tv';
    const library = await this.libraryOf(group, strict);
    group.target = library?.id ?? null;
    if (!library) {
      if (strict) throw new HttpError(400, `Add a library for ${tv ? 'shows' : 'movies'} under Settings first`);
      return items.map(() => null);
    }
    const root = library.path;
    const existing = findExisting(await this.list(root, strict), match);
    group.existing = existing;
    const folder = existing ?? folderName(match, this.settings.values[tv ? 'showIds' : 'movieIds']);
    const base = posix.join(root, folder);
    const extras = await this.planExtras(group, base, strict);
    if (!tv) {
      const videos = this.itemsOf(group).filter((i) => i.kind === 'video' && !i.extra);
      const versions = videos.length > 1 && new Set(videos.map((v) => v.resolution)).size === videos.length;
      return items.map((i) => extras.get(i) ?? posix.join(base, movieFile(folder, i, versions ? i.resolution : null)));
    }
    const seasons = await this.list(base, strict);
    return Promise.all(items.map(async (i) => {
      if (i.extra) return extras.get(i);
      if (i.season === null || i.episode === null) return null;
      const title = this.settings.values.episodeTitles === 'on' && match.tmdb && !(i.episodeEnd > i.episode) ? await this.tmdb.episodeTitle(match.tmdb, i.season, i.episode).catch(() => null) : null;
      return posix.join(base, findSeason(seasons, i.season) ?? seasonFolder(i.season), episodeFile(match, i, title));
    }));
  }

  // The file on the server that already holds each title, whatever it is called, so nothing is ripped twice.
  async onServer(group, items) {
    const root = this.settings.libraries(group.type).find((l) => l.id === group.target)?.path;
    if (!root) return { names: items.map(() => null), failed: false };
    let failed = Boolean(this.listings.get(root)?.failed);
    const videos = async (dir) => {
      const names = await this.list(dir, false, true);
      failed ||= Boolean(this.listings.get(`${dir}/*`)?.failed);
      return names.filter((n) => kindOf(n) === 'video' && !/-(trailer|sample|behindthescenes|deleted|deletedscene|featurette|interview|scene|short|clip|other|extra)\.\w+$/i.test(n));
    };
    const base = group.existing && posix.join(root, group.existing);
    if (group.type !== 'tv') {
      const inFolder = base ? (await videos(base))[0] : null;
      // A movie can also lie directly in the library, without a folder.
      const loose = inFolder ? [] : await videos(root);
      const stem = findExisting(loose.map((n) => posix.parse(n).name), group.match);
      const name = inFolder ?? loose.find((n) => posix.parse(n).name === stem) ?? null;
      return { names: items.map((i) => (i.kind === 'video' && !i.extra ? name : null)), failed };
    }
    const wanted = items.map((i) => i.kind === 'video' && !i.extra && i.season !== null && i.episode !== null);
    if (!base || !wanted.includes(true)) return { names: items.map(() => null), failed };
    const folders = await this.list(base);
    failed ||= Boolean(this.listings.get(base)?.failed);
    const found = [];
    for (const folder of ['', ...new Set(items.filter((i, n) => wanted[n]).map((i) => findSeason(folders, i.season)).filter(Boolean))]) {
      for (const name of await videos(posix.join(base, folder))) found.push({ name, ...parse(posix.join(folder, name)) });
    }
    const names = items.map((i, n) => (wanted[n] && found.find((f) => f.season === i.season && f.episode <= i.episodeEnd && f.episodeEnd >= i.episode)?.name) || null);
    return { names, failed };
  }

  // Extra material goes in a folder of its own kind. Without a name it gets the first free number.
  async planExtras(group, base, strict) {
    const paths = new Map();
    const waiting = this.itemsOf(group, 'review').filter((i) => i.extra);
    if (!waiting.length) return paths;
    const folders = await this.list(base, strict);
    const used = new Set([...this.items.values()].filter((i) => i.dest && i.status !== 'review').map((i) => i.dest.toLowerCase()));
    for (const i of waiting) {
      const dir = posix.join(base, folders.find((f) => f.toLowerCase() === i.extra) ?? i.extra);
      const there = await this.list(dir, strict, true);
      const path = (name) => posix.join(dir, clean(name) + posix.extname(i.name).toLowerCase());
      let to = path(i.extraName || posix.parse(i.name).name);
      if (!i.extraName && i.rip) {
        const taken = (p) => used.has(p.toLowerCase()) || there.some((n) => n.toLowerCase() === posix.basename(p).toLowerCase());
        for (let n = 1; taken(to = path(`${EXTRAS[i.extra]} ${n}`)); n++);
      }
      used.add(to.toLowerCase());
      paths.set(i, to);
    }
    return paths;
  }

  async setMatch(id, { type, tmdb, title, year }) {
    const group = this.group(id);
    if (type !== 'tv' && type !== 'movie') throw new HttpError(400, 'Invalid type');
    const match = tmdb ? await this.tmdb.details(type, tmdb)
      : { type, title: clean(String(title ?? '').trim()), year: integer(year) || null, tmdb: null, imdb: null };
    if (!tmdb && !String(title ?? '').trim()) throw new HttpError(400, 'Enter a title');
    const changed = group.type !== type;
    Object.assign(group, { type, match, certain: true, error: null, waits: null });
    if (group.disc && changed) this.chooseTitles(group);
    await this.refresh(group);
    this.save();
  }
  async editItem(id, input) {
    const item = this.item(id);
    if (item.status !== 'review') throw new HttpError(409, 'The file has already been approved');
    for (const key of ['season', 'episode', 'episodeEnd']) if (key in input) item[key] = integer(input[key]);
    if (!(item.episodeEnd > item.episode)) item.episodeEnd = item.episode;
    const group = this.group(item.group);
    if ('selected' in input && item.rip === 'pending') {
      item.selected = Boolean(input.selected);
      this.sortSelected(group, item);
    }
    if ('type' in input && item.kind === 'video') {
      const extra = Object.hasOwn(EXTRAS, input.type) ? input.type : null;
      if (!extra && group.type === 'tv') Object.assign(item, { season: input.type === 'special' ? 0 : this.usualSeason(group, item), episode: null, episodeEnd: null });
      Object.assign(item, { extra, guessed: false });
    }
    if ('extraName' in input) item.extraName = String(input.extraName ?? '').trim().slice(0, 120);
    if ('lang' in input) item.lang = /^[a-z]{2,3}$/.test(input.lang) ? input.lang : null;
    await this.refresh(group);
    this.save();
  }
  usualSeason(group, item) { return this.itemsOf(group).find((i) => i !== item && !i.extra && i.season)?.season ?? group.disc?.season ?? 1; }
  // A disc has one movie, so what else is ticked must be extra material, until the user says otherwise.
  sortSelected(group, item) {
    if (group.type === 'tv') {
      if (item.selected && !item.extra && item.season === null) item.season = this.usualSeason(group, item);
      return;
    }
    const on = this.itemsOf(group, 'review').filter((i) => i.selected);
    if (item.selected && !item.extra && on.some((i) => i !== item && !i.extra)) Object.assign(item, { extra: 'extras', guessed: true });
    if (!item.selected && on.length === 1 && on[0].guessed) Object.assign(on[0], { extra: null, guessed: false });
  }

  // Approves the whole group, or only the items in `only`.
  async approve(id, only) {
    const group = this.group(id);
    if (!this.settings.ready) throw new HttpError(400, 'Set up the connection and folders under Settings first');
    if (!group.match) throw new HttpError(400, 'Choose a title first');
    const items = this.itemsOf(group, 'review').filter((i) => !only || only.includes(i.id));
    if (items.some((i) => i.rip && i.rip !== 'done')) throw new HttpError(409, 'Wait until the disc is ripped, or remove the titles that failed');
    const turn = group.turn;
    const paths = await this.plan(group, items, true);
    // If the title or an episode was changed meanwhile, the old path must not be used.
    if (turn !== group.turn) return this.approve(id, only);
    if (paths.includes(null)) throw new HttpError(400, 'Fill in season and episode for all files');
    const taken = new Set([...this.items.values()].filter((i) => !items.includes(i) && (i.group === id ? i.dest : !['review', 'done'].includes(i.status))).map((i) => i.dest));
    for (const p of paths) {
      if (taken.has(p)) throw new HttpError(409, `Two files get the same name: ${p.split('/').at(-1)}`);
      taken.add(p);
    }
    const root = this.settings.libraries().find((l) => l.id === group.target).path;
    items.forEach((i, n) => Object.assign(i, {
      status: 'queued', dest: paths[n], sent: 0, error: null, held: false,
      part: posix.join(root, '.jellymaker', `${i.id}.part`),
    }));
    if (group.waits?.includes(HARD) && !this.itemsOf(group, 'review').some((i) => i.held)) group.waits = null;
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
    // Someone who deletes a ripped title may want to rip the disc again.
    if (item.status === 'review' && item.rip === 'done') this.discs.drop((d) => d.state === 'ok' && d.group === item.group);
    this.onRemove?.(item);
    if (this.active === item) { this.abort.abort(new Error('Cancelled')); await this.working; }
    await this.stopCopy?.(item);
    if (this.drawing?.item === item) { this.drawing.abort.abort(); await this.drawing.done; }
    await this.removeStaged(item);
    if (item.part && item.status !== 'done') this.target.remove(item.part).catch(() => {});
    this.prune();
  }
  async removeGroup(id) { for (const i of this.itemsOf(this.group(id), 'review')) await this.remove(i.id); }
  // Stops the rip but keeps what has been ripped. Those waiting go first, so that none of them is started.
  async stopRip(id) {
    const left = this.itemsOf(this.group(id)).filter((i) => ['waiting', 'ripping'].includes(i.rip));
    for (const i of left.sort((a, b) => (a.rip === 'ripping') - (b.rip === 'ripping'))) await this.remove(i.id);
  }
  // Local copies are deleted once they have been kept for the chosen time after a successful upload.
  deleteAt(item) {
    const { keepDays } = this.settings.values;
    return keepDays === 'forever' ? Infinity : item.finished + Number(keepDays) * 864e5;
  }
  async expire() {
    for (const item of this.items.values()) {
      if (item.status !== 'done' || !item.local || this.away(item) || this.deleteAt(item) > Date.now()) continue;
      item.local = false;
      this.dirty = true;
      await this.removeStaged(item).catch((e) => { item.local = true; console.error(e.message); });
    }
  }
  resend(id) {
    const item = this.item(id);
    if (item.status !== 'done' || !item.local) throw new HttpError(409, 'The local copy has been deleted');
    Object.assign(item, { status: 'queued', sent: 0, nextTry: 0, error: null, finished: null, finishing: false, overwrite: false, local: false });
    this.save();
    this.kick();
  }
  clearDone() {
    for (const i of this.items.values()) if (i.status === 'done' && !i.local) {
      this.items.delete(i.id);
      if (i.copy) this.removeStaged(i).catch((e) => console.error(e.message));
    }
    this.prune();
  }
  prune() {
    for (const g of this.groups.values()) {
      if (this.itemsOf(g).length) continue;
      this.groups.delete(g.id);
      if (g.disc) fs.rm(join(this.menus, g.id), { recursive: true, force: true }).catch(() => {});
    }
    this.save();
  }

  // --- Timeline images ---
  // Made one at a time in the background, as soon as a video is here. The upload of that video waits for them.
  needsTiles(i) { return this.settings.values.trickplay === 'on' && i.kind === 'video' && !this.away(i) && i.tiles === undefined && ['review', 'queued'].includes(i.status) && i.received === i.size && (!i.rip || i.rip === 'done'); }
  draw() {
    if (this.drawing) return;
    const waiting = [...this.items.values()].filter((i) => this.needsTiles(i));
    const item = waiting.find((i) => i.status === 'queued') ?? waiting[0];
    if (!item) return;
    const abort = new AbortController();
    const done = makeTrickplay(this.stagePath(item), this.tilesPath(item), abort.signal).then((n) => { item.tiles = n; }, (e) => {
      if (abort.signal.aborted) return;
      item.tiles = 0; // the video is uploaded without them, and Jellyfin can make its own
      console.error(`No timeline images for ${item.name}: ${e.message}`);
    }).finally(() => { this.drawing = null; this.dirty = true; this.kick(); });
    this.drawing = { item, abort, done };
  }
  async sendTiles(item, signal) {
    const { target } = this;
    const dir = trickplayDir(item.dest);
    await target.mkdirp(dir);
    for (let n = 0; n < item.tiles; n++) {
      const part = `${item.part}.${n}.jpg`;
      await sendFile(target, join(this.tilesPath(item), `${n}.jpg`), part, { offset: 0, exists: false, signal });
      await target.rename(part, posix.join(dir, `${n}.jpg`), true);
    }
    // Left over from a longer video with the same name.
    for (let n = item.tiles; (await target.size(posix.join(dir, `${n}.jpg`))) !== null; n++) await target.remove(posix.join(dir, `${n}.jpg`));
  }

  // The subtitles of a video that was converted. false: another file has the name.
  async sendTexts(item, signal) {
    const { target } = this;
    const files = await Promise.all(this.textsOf(item).map(async (f) => ({ ...f, here: join(this.copyPath(item), f.from), size: (await fs.stat(join(this.copyPath(item), f.from))).size })));
    // One with the same size was sent before an interruption.
    if (!item.overwrite) for (const f of files) if (![null, f.size].includes(await target.size(f.to))) return false;
    for (const [n, f] of files.entries()) {
      const part = `${item.part}.${n}.text`;
      await sendFile(target, f.here, part, { offset: 0, exists: false, signal });
      await target.rename(part, f.to, true);
    }
    return true;
  }

  // --- Sending ---
  // The folder on the server was called .jellyupload until January 2027. It gets its new name once, before anything else is done
  // there, and so do the paths that are kept here. Where that is not possible, both stay as they are, and still work.
  moveFolders(target = this.target) {
    if (this.named) return Promise.resolve();
    this.naming ??= (async () => {
      const mine = [...this.items.values()].map((i) => i.part).concat(this.keptPaths?.() ?? []).filter((p) => p?.includes('/.jellyupload/')).map((p) => p.slice(0, p.indexOf('/.jellyupload/')) || '/');
      const moved = [];
      for (const root of new Set([...this.settings.values.libraries.map((l) => l.path).filter(Boolean), ...mine])) {
        const [from, to] = ['.jellyupload', '.jellymaker'].map((n) => posix.join(root, n));
        try {
          const [old, now] = [await target.size(from), await target.size(to)];
          if (old !== null && now === null) await target.rename(from, to);
          else if (old !== null || now === null) continue; // both are there, or none
          moved.push(root);
        } catch (e) {
          // Only an answer from the server counts. When there is no connection, it is tried again.
          if (this.settings.values.storage !== 'local' && ![3, 4].includes(e.code)) throw e;
          console.error(`${from} could not get its new name: ${e.message}`);
        }
      }
      const path = (p) => { const root = moved.find((r) => p?.startsWith(posix.join(r, '.jellyupload/'))); return root ? posix.join(root, '.jellymaker', p.slice(posix.join(root, '.jellyupload').length)) : p; };
      for (const i of this.items.values()) if (i.part) i.part = path(i.part);
      this.onMoved?.(path);
      this.named = true;
      this.save();
    })().finally(() => { this.naming = null; });
    return this.naming;
  }
  canSend(i) { return i.status === 'queued' && i.received === i.size && i.nextTry <= Date.now() && !this.away(i) && !this.needsTiles(i) && !this.needsCopy(i); }
  // Films from the library are moved too, and only one file is moved at a time. Reformat puts its own line here.
  turn(work) { return work(); }
  kick() {
    if (this.closed) return;
    this.autoApprove();
    this.expire();
    if (!this.halted?.()) this.draw();
    this.checkJellyfin();
    if (this.working) return;
    const due = this.dueScan();
    const next = !due && !this.halted?.() && [...this.items.values()].find((i) => this.canSend(i));
    // It may have been changed or removed while another file was moved.
    const work = next ? this.turn(() => (!this.closed && !this.halted?.() && this.items.get(next.id) === next && this.canSend(next) ? this.send(next) : null)) : due ? this.scan(due) : null;
    if (!work) return;
    this.working = work.catch((e) => console.error(e)).finally(() => { this.working = null; if (next || due) this.kick(); });
  }

  async send(item) {
    const { target } = this;
    this.active = item;
    this.abort = new AbortController();
    const { signal } = this.abort;
    item.status = 'sending';
    item.error = null;
    try {
      await this.moveFolders(target);
      const partSize = await target.size(item.part);
      const existing = await target.size(item.dest);
      const alreadyMoved = item.finishing && partSize === null && existing === item.size;
      if (!alreadyMoved) {
        if (existing !== null && !item.overwrite) { item.status = 'conflict'; return; }
        await target.mkdirp(posix.dirname(item.part));
        const offset = partSize === null ? 0 : Math.max(0, Math.min(partSize, item.size) - target.rewind);
        item.sent = offset;
        this.speed = new Speed(offset);
        await sendFile(target, this.stagePath(item), item.part, {
          offset, exists: partSize !== null, signal, onProgress: (n) => { item.sent = n; this.speed.add(n); },
        });
        this.speed = null;
        if ((await target.size(item.part)) !== item.size) throw new Error('The file on the server has the wrong size');
        signal.throwIfAborted();
        await target.mkdirp(posix.dirname(item.dest));
        if (!item.overwrite && (await target.size(item.dest)) !== null) { item.status = 'conflict'; return; }
        if (item.copy && !(await this.sendTexts(item, signal))) { item.status = 'conflict'; return; }
        if (item.tiles) {
          try { await this.sendTiles(item, signal); item.tilesSent = true; } catch (e) {
            signal.throwIfAborted();
            console.error(`The timeline images for ${item.dest} were not uploaded: ${e.message}`);
          }
        }
        item.finishing = true;
        this.save();
        await target.rename(item.part, item.dest, item.overwrite);
      }
      this.listings.clear(); // the server has something new
      Object.assign(item, { status: 'done', sent: item.size, finished: Date.now(), attempts: 0, local: true });
      this.serverMeasured = 0; // there is less room now
      this.changed(posix.dirname(posix.dirname(item.part)), item.kind === 'video' && !item.extra ? { id: item.id, path: item.dest } : null);
      this.listings.clear();
      await this.expire();
    } catch (e) {
      // Retry with a growing delay, at most five minutes.
      item.status = 'queued';
      item.error = e.message;
      item.nextTry = Date.now() + Math.min(300000, this.retryMs * 2 ** Math.min(item.attempts++, 10));
    } finally {
      this.active = null;
      this.speed = null;
      this.save();
    }
  }

  // Something new is in the library at `root`. `file` is a video that Jellyfin should show afterwards.
  changed(root, file = null) {
    this.changedAt = Date.now();
    const { jellyfinUrl, jellyfinKey } = this.settings.values;
    if (file && jellyfinUrl && jellyfinKey) {
      this.checks = this.checks.filter((c) => c.id !== file.id);
      this.checks.push({ ...file, root, at: Date.now(), asked: null, tries: 0 });
      this.setSeen(file.id, 'wait');
    }
    if (!this.toScan.size) this.scanSince = Date.now();
    this.toScan.add(root);
    this.dirty = true;
  }
  get needScan() { return this.toScan.size > 0; }
  // Not before all uploads are done. More that is on its way from a disc or from Convert is waited for too, but not for more than an hour.
  mayScan() {
    if (Date.now() < this.nextScan) return false;
    const items = [...this.items.values()];
    if (this.halted?.()) return !this.sendingCopy?.() && !items.some((i) => i.status === 'sending'); // the rest can wait for long
    if (items.some((i) => i.status === 'queued' && !this.needsCopy(i)) || this.sendingCopy?.()) return false;
    const more = items.some((i) => (i.status === 'queued') || (['waiting', 'ripping'].includes(i.rip) && this.groups.get(i.group)?.auto)) || this.makingCopies?.();
    return !more || Date.now() - this.scanSince > 3600000;
  }
  // The libraries Jellyfin is to look through now, or null. Everything is told when nothing more is on its way. Before that, a film,
  // or a show with no more episodes on their way, is not kept waiting for the others, as they can take hours.
  dueScan() {
    if (!this.needScan) return null;
    if (this.mayScan()) return [...this.toScan];
    if (Date.now() < this.nextScan || Date.now() - (this.scannedAt ?? 0) < SCAN_PACE) return null;
    const ready = this.checks.filter((c) => !c.asked && this.toScan.has(c.root));
    if (!ready.length) return null;
    const coming = [...this.items.values()].filter((i) => ['queued', 'sending'].includes(i.status) || (['waiting', 'ripping'].includes(i.rip) && this.groups.get(i.group)?.auto)).map((i) => i.dest).concat(this.copiesComing?.() ?? []).filter(Boolean);
    // The folder of the film or the show.
    const folder = (c) => posix.join(c.root, posix.relative(c.root, c.path).split('/')[0]);
    const roots = new Set(ready.filter((c) => { const own = folder(c); return !coming.some((p) => p === own || p.startsWith(`${own}/`)); }).map((c) => c.root));
    return roots.size ? [...roots] : null;
  }
  async scan(roots = [...this.toScan]) {
    for (const root of roots) this.toScan.delete(root);
    this.dirty = true;
    const began = Date.now();
    const { jellyfinUrl, jellyfinKey } = this.settings.values;
    if (!jellyfinUrl || !jellyfinKey) { for (const c of this.checks.splice(0)) this.setSeen(c.id, null); return; }
    try {
      this.scanStatus = { ok: true, at: Date.now(), names: await scanLibraries(this.settings.values, roots, this.settings.libraries()) };
      this.nextScan = this.scanFails = 0;
      this.scannedAt = Date.now();
      for (const c of this.checks) if (roots.includes(c.root) && c.at <= began) Object.assign(c, { asked: Date.now(), tries: 0, next: null });
      for (const c of this.checks) if (c.asked) this.setSeen(c.id, 'asked');
    } catch (e) {
      // Asked again until it answers, also after a restart.
      for (const root of roots) this.toScan.add(root);
      this.scanFails = (this.scanFails ?? 0) + 1;
      this.nextScan = Date.now() + Math.min(900000, 30000 * 2 ** (this.scanFails - 1));
      this.scanStatus = { ok: false, at: Date.now(), error: troubleOf(e), again: this.nextScan };
    }
  }
  // The user does not want to wait for the rest.
  async scanNow() {
    if (!this.needScan) return;
    this.nextScan = 0;
    await this.scan();
  }
  setSeen(id, seen) {
    const item = this.items.get(id);
    if (item) item.seen = seen; else this.onSeen?.(id, seen);
    this.dirty = true;
  }
  // Those that Jellyfin has not found, from the queue and from Convert.
  lost() {
    const rootOf = (path) => this.settings.libraries().find((l) => path.startsWith(`${l.path.replace(/\/+$/, '')}/`))?.path;
    return [...[...this.items.values()].filter((i) => i.seen === 'no' && i.dest).map((i) => ({ id: i.id, path: i.dest, root: rootOf(i.dest) })), ...(this.lostCopies?.() ?? [])];
  }
  // The videos the user has been told about. It goes on looking for them, as a scan of a large library can take hours.
  seek(videos) {
    for (const { id, path, root } of videos) if (path && root && !this.checks.some((c) => c.id === id)) this.checks.push({ id, path, root, at: Date.now(), asked: Date.now(), tries: CHECKS.length, next: Date.now(), again: true });
  }
  // The file is no longer there, as another took its place. Jellyfin is not to be expected to show it.
  forget(path) {
    const ids = new Set([...this.checks.filter((c) => c.path === path), ...[...this.items.values()].filter((i) => i.seen && i.dest === path)].map((x) => x.id));
    this.checks = this.checks.filter((c) => !ids.has(c.id));
    for (const id of ids) this.setSeen(id, null);
  }
  // Starts over with them, and asks Jellyfin to scan again.
  async seekAgain() {
    for (const { id, path, root } of this.lost()) if (path && root) this.changed(root, { id, path });
    await this.scanNow();
  }
  // Looks whether the new videos have turned up in Jellyfin. A scan can take a while, so it looks several times during half an hour.
  // Then Jellyfin is asked to scan once more, and after another half an hour the user is told. The time between two looks is from
  // the last one, so that none are used up while the machine is off.
  checkJellyfin() {
    if (this.checking || !this.checks.length) return;
    const due = this.checks.filter((c) => c.asked && Date.now() >= (c.next ?? c.asked + CHECKS[c.tries] * 1000));
    if (!due.length) return;
    this.checking = findInJellyfin(this.settings.values, due).then((found) => {
      this.checkTrouble = null;
      for (const c of due) {
        if (!this.checks.includes(c)) continue; // uploaded once more meanwhile
        if (found.has(c) || Date.now() - c.at > LATEST) {
          this.checks.splice(this.checks.indexOf(c), 1);
          this.setSeen(c.id, found.has(c) ? 'yes' : 'no');
        } else if (++c.tries < CHECKS.length) c.next = Date.now() + (CHECKS[c.tries] - CHECKS[c.tries - 1]) * 1000;
        else if (!c.again) {
          Object.assign(c, { again: true, asked: null, next: null, tries: 0 });
          this.setSeen(c.id, 'wait');
          if (!this.toScan.size) this.scanSince = Date.now();
          this.toScan.add(c.root);
        } else {
          Object.assign(c, { tries: CHECKS.length, next: Date.now() + LATE });
          this.setSeen(c.id, 'no');
        }
      }
      this.dirty = true;
    }, (e) => { this.checkTrouble = e.name === 'TimeoutError' ? 'It takes too long to answer' : troubleOf(e); for (const c of due) c.next = Date.now() + 60000; this.dirty = true; }).finally(() => { this.checking = null; });
  }

  state() {
    // Only while somebody looks, and not often.
    if (Date.now() - this.serverMeasured > (this.server.length ? 600000 : 60000)) this.measureServer().catch(() => {});
    return {
      server: this.server,
      discs: this.discs.state(), space: this.space ?? null, ready: this.settings.ready, libraries: this.settings.libraries().map(({ id, name, type }) => ({ id, name, type })), tmdb: Boolean(this.settings.values.tmdbKey), scan: this.scanStatus || this.needScan ? { ...this.scanStatus, waits: this.needScan && Boolean(this.settings.values.jellyfinUrl && this.settings.values.jellyfinKey), check: this.checkTrouble ?? null } : null, drawing: this.drawing?.item.id ?? null, speed: this.speed?.value() ?? null,
      groups: [...this.groups.values()].map(({ turn, key, nextAuto, nextCheck, picked, details, ...g }) => (g.disc ? { ...g, way: this.wayOf(g), tracks: this.trackChoices({ ...g, picked }) } : g)),
      items: [...this.items.values()].map(({ part, cells, ...i }) => (this.away(i) ? { ...i, away: true } : i)).map((i) => (i.local ? { ...i, deleteAt: this.deleteAt(i) }
        : i.rip && !i.tracks ? { ...i, discTracks: planTracks(i.discTracks, this.trackRules(this.groups.get(i.group))) } : i)),
    };
  }
}

// The ones of `files` that Jellyfin knows, also as one of several versions of a movie. Its paths may begin differently from ours.
export async function findInJellyfin(settings, files) {
  // Without collapseBoxSetItems=false, Jellyfin goes on giving the first answer it gave, also when there is something new.
  const ask = async (query) => (await (await jellyfin(settings, `/Items?${query}&collapseBoxSetItems=false&enableImages=false&enableUserData=false&enableTotalRecordCount=false`, 'GET', 60000)).json()).Items;
  const same = (path) => `/${String(path).replace(/\\/g, '/').normalize('NFC').toLowerCase()}`;
  // The file with the folder it is in, and for an episode the folder of the show too. What comes before that may be different.
  const end = (f) => same(posix.relative(f.root, f.path).split('/').slice(-3).join('/'));
  const find = (rows) => new Set(files.filter((f) => rows.some((r) => r.path.endsWith(end(f)))));
  const items = (await ask('recursive=true&includeItemTypes=Movie,Episode,Video&fields=Path')).filter((i) => i.Path).map((i) => ({ id: i.Id, path: same(i.Path) }));
  const found = find(items);
  // One of several versions is only told about on the page of the movie. That is slow to ask about, so only for those in the same folder.
  const folders = files.filter((f) => !found.has(f)).map((f) => posix.dirname(end(f)));
  const near = items.filter((i) => folders.some((d) => d !== '/' && posix.dirname(i.path).endsWith(d))).slice(0, 60);
  if (!near.length) return found;
  const versions = (await ask(`ids=${near.map((i) => i.id).join(',')}&fields=Path,MediaSources`)).flatMap((i) => (i.MediaSources ?? []).filter((m) => m.Path).map((m) => ({ path: same(m.Path) })));
  return new Set([...found, ...find(versions)]);
}
// The libraries in Jellyfin that hold the folder of one of ours. The server and Jellyfin may see the same folder under different
// paths, so the one whose path ends most like ours is chosen, or else the one with the same name. Several when it is a tie.
export function matchLibraries(folders, { path, name }) {
  const parts = (p) => String(p).toLowerCase().split(/[\\/]+/).filter(Boolean);
  const ours = parts(path);
  const points = folders.map((f) => Math.max(0, ...(f.Locations ?? []).map((l) => {
    const theirs = parts(l);
    if (theirs.length && theirs.every((p, n) => p === ours[n])) return 1000 + theirs.length; // the folder itself, or one around it
    let n = 0;
    while (n < Math.min(ours.length, theirs.length) && ours.at(-1 - n) === theirs.at(-1 - n)) n++;
    return n;
  })));
  const best = Math.max(0, ...points);
  if (best) return folders.filter((f, n) => points[n] === best);
  return folders.filter((f) => name && f.Name?.toLowerCase() === name.toLowerCase());
}
// Asks Jellyfin to look for new files in the libraries at `roots`. Returns their names, or null when it had to be asked to scan everything.
export async function scanLibraries(settings, roots, libraries) {
  const folders = (await (await jellyfin(settings, '/Library/VirtualFolders')).json()).filter((f) => f.ItemId);
  const found = roots.map((path) => matchLibraries(folders, { path, name: libraries.find((l) => l.path === path)?.name }));
  if (found.some((f) => !f.length)) { await jellyfin(settings, '/Library/Refresh', 'POST'); return null; }
  const all = [...new Set(found.flat())];
  for (const f of all) await jellyfin(settings, `/Items/${encodeURIComponent(f.ItemId)}/Refresh?Recursive=true&ImageRefreshMode=Default&MetadataRefreshMode=Default&ReplaceAllImages=false&ReplaceAllMetadata=false`, 'POST');
  return all.map((f) => f.Name);
}
export async function jellyfin({ jellyfinUrl, jellyfinKey }, path, method = 'GET', wait = 15000) {
  const res = await fetch(jellyfinUrl.replace(/\/+$/, '') + path, {
    method, headers: { authorization: `MediaBrowser Token="${jellyfinKey}"` }, signal: AbortSignal.timeout(wait),
  });
  if (!res.ok) throw new Error(res.status === 401 ? 'Jellyfin rejected the API key' : `Jellyfin responded with ${res.status}`);
  return res;
}
