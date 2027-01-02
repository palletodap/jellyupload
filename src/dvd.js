// The DVD drives: detects discs, reads titles and rips with MakeMKV. The queue handles the upload.
// Each drive works on its own, so that several discs can be ripped at the same time.
import { constants, promises as fs } from 'node:fs';
import { execFile, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { cellsOf, hidden, jumps, nameTitles, readLayout, report, shared } from './ifo.js';
import { drawMenu, readMenus } from './menu.js';
import { copyTitle, needsKey } from './copy.js';
import { Speed } from './speed.js';
import { Eta, piecesOf } from './eta.js';
import { readJson, writeJson } from './settings.js';
import { discPrint, lengthFits, mayUpload, whyWait } from './auto.js';
import { applyTracks, language, languageList } from './tracks.js';

const WASTE = 300e6; // ripping this much for nothing takes about as long as opening the disc again
const MIN_SECONDS = 30; // shorter titles are logos and parts of menus
const isShort = (t) => t.seconds < 600; // extra material at most, so never chosen by itself
const NO_MEDIA = new Set(['ENOMEDIUM', 'EIO', 'EMEDIUMTYPE', 'ENXIO', 'EBUSY', 'EAGAIN']);
const GENERIC = /^(dvd ?(video|volume|rom)?( ?\d+)?|logical volume id|undefined|untitled|disc ?\d*|disk ?\d*|new|cdrom|video ts)$/i;

// null: no disc. Otherwise the disc label, which can be empty.
export async function readLabel(device) {
  // O_NONBLOCK keeps an open tray from being pulled in on every check.
  const file = await fs.open(device, constants.O_RDONLY | constants.O_NONBLOCK).catch((e) => {
    if (NO_MEDIA.has(e.code) || e.errno === -123) return null;
    throw e;
  });
  if (!file) return null;
  try {
    const { bytesRead, buffer } = await file.read(Buffer.alloc(2048), 0, 2048, 32768);
    if (!bytesRead) return null;
    return buffer.toString('latin1', 1, 6) === 'CD001' ? buffer.toString('latin1', 40, 72).replace(/\0/g, '').trim() : '';
  } catch (e) {
    if (NO_MEDIA.has(e.code) || e.errno === -123) return null;
    throw e;
  } finally { await file.close(); }
}

// What Debian (udev) knows about the disc in a drive. It is kept up to date without reading from the disc,
// so the drive can be at rest. null: no disc, or nothing is known.
export async function discMark(device, { sys = '/sys/class/block', udev = '/run/udev/data' } = {}) {
  // Opening it, without reading, makes Linux ask the drive whether the disc has been changed.
  await fs.open(device, constants.O_RDONLY | constants.O_NONBLOCK).then((f) => f.close()).catch(() => {});
  try {
    const number = (await fs.readFile(join(sys, basename(device), 'dev'), 'utf8')).trim();
    const lines = (await fs.readFile(join(udev, `b${number}`), 'utf8')).split('\n').filter((l) => /^E:ID_(CDROM_MEDIA|FS_)/.test(l));
    return lines.includes('E:ID_CDROM_MEDIA=1') ? lines.sort().join('\n') : null;
  } catch { return null; }
}
// Starts or stops the motor. Node cannot do this itself, but Perl is part of every Debian. 2048 = O_NONBLOCK, which leaves the tray alone.
const spin = (device, on) => new Promise((resolve) => {
  const code = 'sysopen(my $d, $ARGV[0], 2048) or die "$!\\n"; defined(ioctl($d, $ARGV[1], 0)) or die "$!\\n"';
  execFile('perl', ['-e', code, device, String(on ? 0x5308 : 0x5307)], { timeout: 30000 }, (e, out, err) => {
    if (e) console.log(`The drive could not be ${on ? 'started' : 'stopped'}: ${err.trim() || e.message}`);
    resolve();
  });
});

// Asks the drive itself whether there is a disc, without reading from it. 'none', 'open' (the tray is out), or null when
// there is a disc or the drive does not say.
const trayState = (device) => new Promise((resolve) => {
  const code = 'sysopen(my $d, $ARGV[0], 2048) or die; print int(ioctl($d, 0x5326, 0x7fffffff) || 0)';
  execFile('perl', ['-e', code, device], { timeout: 20000, killSignal: 'SIGKILL' }, (e, out) => resolve((!e && { 1: 'none', 2: 'open' }[out.trim()]) || null));
});
// Gives up waiting when the signal says so, even if the drive never answers.
const unless = (signal, promise) => new Promise((resolve, reject) => {
  const stop = () => reject(signal.reason);
  if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true });
  promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
});

const BRANDS = { tsstcorp: 'Samsung', 'hl-dt-st': 'LG', matshita: 'Panasonic', slimtype: 'Lite-On', plds: 'Lite-On' }; // what drives call themselves
// All DVD drives connected to the machine, USB first. `id` stays the same when drives are plugged in another order.
export async function findDrives({ sys = '/sys/class/block', dev = '/dev' } = {}) {
  const nodes = (await fs.readdir(sys).catch(() => [])).filter((n) => /^sr\d+$/.test(n));
  const ids = new Map();
  for (const n of (await fs.readdir(join(dev, 'disk/by-id')).catch(() => [])).sort()) {
    const link = join(dev, 'disk/by-id', n);
    const target = await fs.realpath(link).catch(() => null);
    if (target && !ids.has(target)) ids.set(target, link);
  }
  const drives = await Promise.all(nodes.map(async (n) => {
    const read = async (file) => (await fs.readFile(join(sys, n, 'device', file), 'utf8').catch(() => '')).trim();
    const vendor = await read('vendor');
    const model = (await read('model')).replace(/^(cddvdw|dvdram|dvd-ram)\s+/i, '');
    const device = join(dev, n);
    const usb = /\/usb\d*\//.test(await fs.realpath(join(sys, n, 'device')).catch(() => ''));
    return { id: ids.get(await fs.realpath(device).catch(() => device)) ?? device, device, usb, name: [BRANDS[vendor.toLowerCase()] ?? vendor, model].filter(Boolean).join(' ') || 'DVD drive' };
  }));
  drives.sort((a, b) => Number(b.usb) - Number(a.usb) || a.device.localeCompare(b.device, undefined, { numeric: true }));
  // Drives of the same model get a number.
  const names = drives.map((d) => d.name);
  for (const [i, d] of drives.entries()) if (names.filter((n) => n === d.name).length > 1) d.name += ` (${names.slice(0, i + 1).filter((n) => n === names[i]).length})`;
  return drives;
}
const reason = (e) => (e.code === 'ENOENT' ? 'Not connected' : e.code === 'EACCES' || e.code === 'EPERM' ? 'JellyMaker has no access to the drive. Run the install line again' : e.message);

export function parseLabel(label) {
  let text = label.replace(/[_.]+/g, ' ').replace(/\s+/g, ' ').trim();
  const take = (pattern) => {
    const m = pattern.exec(text);
    if (!m) return null;
    text = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
    return Number(m[1]);
  };
  const season = take(/\b(?:season|sæson|series|s) ?(\d{1,2})(?!\d)/i);
  const disc = take(/\b(?:disc|disk|dvd|d) ?(\d{1,2})\b/i) ?? (season !== null ? take(/d(?:isc)? ?(\d{1,2})\b/i) : null);
  text = text.replace(/\b(16x9|4x3|pal|ntsc|ws|nordic|scandinavian|dk|r2)\b/gi, '').replace(/\s+/g, ' ').trim();
  if (GENERIC.test(text)) text = '';
  if (text === text.toUpperCase()) text = text.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
  return { title: text, season, disc };
}

// Finds titles that mostly repeat video from other titles of similar length (`cells` comes from readLayout).
// Some discs have each episode both whole and without the intro; the whole one is kept.
// Short titles say nothing about the long ones, but can be a scene from one of them.
// Returns Map(index → { title, part }): the title it has most in common with, and how much of it is repeated.
export function findCopies(titles) {
  const kept = [];
  const copies = new Map();
  for (const t of titles.filter((x) => x.cells?.length).sort((a, b) => isShort(a) - isShort(b) || jumps(a.cells) - jumps(b.cells) || b.seconds - a.seconds || a.index - b.index)) {
    const alike = kept.filter((k) => (isShort(t) && !isShort(k)) || Math.abs(k.seconds - t.seconds) <= t.seconds * 0.5);
    const part = shared(t.cells, alike.flatMap((k) => k.cells));
    if (part < 0.5) { kept.push(t); continue; }
    const most = alike.map((k) => [shared(t.cells, k.cells), k.index]).sort((a, b) => b[0] - a[0])[0][1];
    copies.set(t.index, { title: most, part });
  }
  return copies;
}

// Which title in the list a menu button plays: { title: index, inside: true when it starts in the middle }.
export function titleOf({ number, set, sector }, titles, extra = []) {
  const own = extra.find((t) => t.number === number);
  if (own) return { title: own.index, inside: own.cells[0].set !== set || own.cells[0].first !== sector };
  const copies = findCopies(titles);
  const starts = (t) => t.cells?.[0]?.set === set && t.cells[0].first === sector;
  const named = titles.find((t) => t.number === number);
  const kept = titles.filter((t) => !copies.has(t.index)).sort((a, b) => a.seconds - b.seconds);
  if (named && copies.has(named.index) && starts(named)) return { title: copies.get(named.index).title, inside: false };
  const hit = named && starts(named) ? named : kept.find(starts) ?? kept.find((t) => t.cells?.some((c) => c.set === set && c.first <= sector && sector <= c.last));
  if (hit) return { title: hit.index, inside: !starts(hit) };
  return named ? { title: copies.get(named.index)?.title ?? named.index, inside: false } : null;
}

// Episodes: the largest group of titles of similar length. Movie: the longest one.
export function pickTitles(all, type) {
  const copies = findCopies(all);
  const kept = all.filter((t) => !copies.has(t.index));
  const long = kept.filter((t) => !isShort(t));
  const titles = long.length ? long : kept;
  if (!titles.length) return [];
  if (type === 'movie') return [titles.reduce((a, b) => (b.seconds > a.seconds ? b : a)).index];
  const groups = titles.map((t) => titles.filter((o) => Math.abs(o.seconds - t.seconds) <= t.seconds * 0.2));
  const alike = groups.reduce((a, b) => (b.length > a.length ? b : a));
  // One episode is often a little longer than the rest, such as the last one of a season.
  const usual = alike.map((t) => t.seconds).sort((a, b) => a - b)[alike.length >> 1];
  return titles.filter((t) => alike.includes(t) || (alike.length > 2 && t.seconds > usual && t.seconds <= usual * 1.35)).map((t) => t.index);
}
// What is needed to go on with a title another time.
const planOf = (i) => ({ title: i.title, season: i.season, episode: i.episode, episodeEnd: i.episodeEnd, extra: i.extra, extraName: i.extraName, label: i.label });
export const looksLikeSeries = (titles, season) => season !== null || pickTitles(titles, 'tv').length >= 3;

const unquote = (s) => s.replace(/^"|"$/g, '').replace(/\\(["\\])/g, '$1');
export function parseLine(line) {
  const at = line.indexOf(':');
  const fields = (line.slice(at + 1).match(/"(?:\\.|[^"\\])*"|[^,]+/g) ?? []).map(unquote);
  return { kind: line.slice(0, at), fields };
}
const seconds = (text) => text.split(':').reduce((sum, n) => sum * 60 + Number(n), 0);

export class MakeMkv {
  constructor({ dataDir, command = 'makemkvcon' }) { this.command = command; this.home = join(dataDir, 'makemkv'); }

  run(args, { onLine, onOutput, signal, key }) {
    const dir = join(this.home, '.MakeMKV');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'settings.conf'), [key && `app_Key = "${key}"`, 'app_DefaultSelectionString = "+sel:all"', ''].filter((l) => l !== '').join('\n') + '\n', { mode: 0o600 });
    return new Promise((resolve, reject) => {
      const child = spawn(this.command, ['-r', '--messages=-stdout', '--progress=-same', `--minlength=${MIN_SECONDS}`, ...args],
        { env: { ...process.env, HOME: this.home }, stdio: ['ignore', 'pipe', 'ignore'], signal, killSignal: 'SIGKILL' });
      let rest = '';
      let message = '';
      child.stdout.setEncoding('utf8').on('data', (data) => {
        onOutput?.();
        const lines = (rest + data).split(/\r?\n/);
        rest = lines.pop();
        for (const text of lines) {
          const line = parseLine(text);
          if (line.kind === 'MSG') message = line.fields[3] ?? message;
          onLine(line);
        }
      });
      let stopped = null; // the drive is not free until the program has ended
      child.on('error', (e) => { if (e.name === 'AbortError') { stopped = e; setTimeout(() => reject(e), 10000).unref(); } else reject(e.code === 'ENOENT' ? Object.assign(new Error('MakeMKV is not installed. Run the install line from the README again'), { fatal: true }) : e); });
      child.on('close', (code) => { if (stopped) reject(stopped); else resolve({ code, message }); });
    });
  }

  async titles(source, options) {
    const found = new Map();
    let name = '';
    const streams = new Map();
    let added = [];
    const said = [];
    const { message } = await this.run(['--noscan', 'info', source], { ...options, onLine: ({ kind, fields }) => {
      if (kind === 'MSG' && said.at(-1) !== fields[3]) said.push(fields[3]);
      // "Title #1/2 was added (5 cell(s), 0:21:30)": part 2 of title 1, where the first part is 0 and has no number.
      if (kind === 'MSG' && fields[0] === '3028') added.push({ name: fields[5], part: Number(/\/(\d+)$/.exec(fields[5])?.[1] ?? 0), seconds: seconds(fields[7] ?? '') });
      // "Title #04 in VTS 1 is equal to title #01 and was skipped"
      if (kind === 'MSG' && fields[0] === '3027') added = added.filter((a) => a.name !== fields[7]?.replace(/^#0*/, ''));
      if (kind === 'SINFO') { // title, track, attribute, code, value. 1: type, 3: language, 14: channels, 22: flags
        const key = `${fields[0]}/${fields[1]}`;
        streams.set(key, { ...streams.get(key), title: Number(fields[0]), [fields[2]]: fields[4], [`code${fields[2]}`]: fields[3] });
      }
      if (kind === 'CINFO' && (fields[0] === '32' || (fields[0] === '2' && !name))) name = fields[2] ?? '';
      if (kind !== 'TINFO') return;
      const index = Number(fields[0]);
      const title = found.get(index) ?? { index, seconds: 0, bytes: 0 };
      if (fields[1] === '9') title.seconds = seconds(fields[3]);
      if (fields[1] === '24') title.number = Number(fields[3]);
      if (fields[1] === '11') title.bytes = Number(fields[3]);
      found.set(index, title);
    } });
    if (!found.size) console.log(`MakeMKV could not read ${source}:\n  ${said.slice(-20).join('\n  ')}`);
    // Not the fault of the disc.
    if (!found.size && said.some((m) => /too old|has expired|(key|registration).*(invalid|expired)/i.test(m ?? ''))) throw Object.assign(new Error('MakeMKV needs a new key or a new version. See Settings, DVD'), { fatal: true });
    if (!found.size) throw new Error(message ? `MakeMKV: ${message}` : 'No movies found on the disc');
    const all = [...found.values()].sort((a, b) => a.index - b.index);
    if (added.length === all.length && all.every((t, i) => t.seconds === added[i].seconds)) for (const [i, t] of all.entries()) t.part = added[i].part;
    const list = (title, code) => [...streams.values()].filter((s) => s.title === title && s.code1 === code).map((s) => ({ lang: language(s[3]), channels: Number(s[14]) || null, forced: Boolean(s[22] & 4096), commentary: Boolean(s[22] & 3) }));
    return { name, said, titles: [...found.values()].map((t) => ({ ...t, tracks: { audio: list(t.index, '6202'), subs: list(t.index, '6203') } })) };
  }

  async rip(source, index, dir, options) {
    await fs.rm(dir, { recursive: true, force: true });
    await fs.mkdir(dir, { recursive: true });
    const { onProgress, onPhase = () => {}, onReadError = () => {}, ...rest } = options;
    // MakeMKV looks for drives and opens the disc first, each with its own progress from 0 to 100%. Only the last part is the video.
    let saving = true;
    let reached = 0;
    const phase = (now) => { if (now !== saving) { saving = now; reached = 0; onProgress(0); onPhase(saving ? null : 'opening'); } };
    const { message } = await this.run(['--noscan', 'mkv', source, String(index), dir], { ...rest, onLine: ({ kind, fields }) => {
      if (kind === 'PRGT') phase(fields[0] === '5024');
      if (kind === 'MSG' && fields[0] === '5014') phase(true);
      if (kind === 'PRGV' && saving) {
        const done = Number(fields[1]) / Number(fields[2]);
        if (done < reached - 0.05) console.log(`Title ${index + 1}: MakeMKV went back from ${Math.round(reached * 100)}% to ${Math.round(done * 100)}%`);
        reached = done;
        onProgress(done);
      }
      if (kind === 'MSG' && fields[0] === '2003') onReadError();
      if (kind === 'MSG' && !/^(1005|5074|5042|3007|3028|3027|3025)$/.test(fields[0])) console.log(`Title ${index + 1}: MakeMKV ${fields[0]}: ${fields[3]}`);
      // 5004: "N titles saved, M failed". MakeMKV can exit with code 0 even if something failed.
      if (kind === 'MSG' && fields[0] === '5004' && Number(fields[6]) > 0) this.failed = true;
    } });
    const failed = this.failed;
    this.failed = false;
    const files = (await fs.readdir(dir)).filter((n) => n.endsWith('.mkv'));
    if (failed || files.length !== 1) throw new Error(message ? `MakeMKV: ${message}` : 'The rip failed');
    return join(dir, files[0]);
  }
  // Opens the disc once and saves the titles in order, instead of opening it again for each of them, which takes long on a real drive.
  // onTitle: a title is about to be saved; false stops here. onSaved: it is done, with its file or null if it failed.
  async ripAll(source, count, dir, { onTitle, onSaved, onProgress, onReadError, signal, ...rest }) {
    await fs.rm(dir, { recursive: true, force: true });
    await fs.mkdir(dir, { recursive: true });
    const stop = new AbortController();
    let now = null;
    let start = 0;
    let total = 0;
    let failed = false;
    let work = Promise.resolve();
    const next = (n) => {
      if (stop.signal.aborted || signal.aborted) return;
      if (now !== null) {
        const [index, bad] = [now, failed];
        // The file of a title is complete when the next one begins.
        work = work.then(async () => onSaved(index, bad ? null : (await fs.readdir(dir)).filter((f) => Number(/_t(\d+)\.mkv$/.exec(f)?.[1] ?? -1) === index).map((f) => join(dir, f))[0] ?? null));
      }
      [now, start, failed] = [n, total, false];
      if (n !== null && onTitle(n) === false) stop.abort();
    };
    try {
      await this.run(['--noscan', 'mkv', source, 'all', dir], { ...rest, signal: AbortSignal.any([signal, stop.signal]), onLine: ({ kind, fields }) => {
        const [code] = fields;
        if (kind === 'MSG' && code === '5014' && Number(fields[5]) !== count) stop.abort(); // not the titles that were listed
        if (kind === 'PRGC' && (code === '5057' || code === '5017') && Number(fields[1]) !== now) next(Number(fields[1]));
        if (kind === 'PRGV' && now !== null) { total = Number(fields[1]) / Number(fields[2]); onProgress(total - start); }
        if (kind !== 'MSG') return;
        if (code === '2003') onReadError();
        if (code === '5003') failed = true;
        if (code === '5004' || code === '5005') next(null);
        if (!/^(1005|5074|5042|3007|3028|3027|3025)$/.test(code)) console.log(`Title ${(now ?? 0) + 1}: MakeMKV ${code}: ${fields[3]}`);
      } });
    } catch (e) { if (!stop.signal.aborted || signal.aborted) { await work; throw e; } }
    await work;
  }
}

// The first edition of jellymaker-dvdcss kept a file for every small piece it read. There should be one for each video file on a disc.
async function tidyKeys(dir) {
  for (const name of await fs.readdir(dir)) {
    const disc = join(dir, name);
    if ((await fs.readdir(disc).catch(() => [])).length > 500) await fs.rm(disc, { recursive: true, force: true });
  }
}

// Finds the drives and keeps one Drive for each.
export class Drives {
  constructor({ pollMs = 3000, ...options }) {
    this.options = { motor: spin, trayState, ...options };
    this.all = new Map();
    this.makemkv = new MakeMkv(options);
    // What is known about each drive, also those that are not connected now.
    this.memoryFile = join(options.dataDir, 'drives.json');
    this.memories = readJson(this.memoryFile, {});
    tidyKeys(join(options.dataDir, 'dvdcss')).catch(() => {});
    this.timer = setInterval(() => this.poll(), pollMs);
    this.timer.unref();
    options.queue.onRemove = (item) => { for (const d of this.all.values()) d.removed(item); };
  }
  // The drives to use: the chosen one, or all of them.
  async candidates(choice = this.options.settings.values.dvdDrive) {
    const found = await findDrives(this.options.hardware);
    if (choice === 'auto') return found;
    const device = await fs.realpath(choice).catch(() => choice);
    return [found.find((d) => d.device === device) ?? { device, name: 'DVD drive' }];
  }
  // Looking for drives is quick and done one at a time, but a drive that is busy must not hold up the others.
  async poll() {
    this.looking ??= this.look().catch((e) => console.log(`Could not look for drives: ${e.message}`)).finally(() => { this.looking = null; });
    await this.looking;
    await Promise.all([...this.all.values()].map(async (d) => { await d.poll(); await d.step().catch((e) => console.log(`${d.name}: ${e.message}`)); }));
  }
  async look() {
    const found = await this.candidates();
    if (this.closed) return;
    for (const [device, d] of this.all) {
      if (d.busy || found.some((f) => f.device === device)) continue;
      this.all.delete(device);
      d.leave();
    }
    for (const { id, device, name } of found) {
      if (!this.all.has(device)) this.all.set(device, new Drive({ ...this.options, device }));
      const d = this.all.get(device);
      d.name = name;
      if (d.busy) continue;
      d.memory = this.memories[id ?? device] ??= {};
      d.remember = () => writeJson(this.memoryFile, this.memories);
    }
  }
  get ripping() { return [...this.all.values()].some((d) => d.state.status === 'ripping'); }
  get working() { return [...this.all.values()].some((d) => ['scanning', 'ripping'].includes(d.state.status) || d.readingMenu || d.starting); }
  state() { return [...this.all.values()].filter((d) => d.state.status !== 'none').map((d) => ({ id: d.id, name: d.name, speed: d.speed?.value() ?? null, last: d.last ?? null, left: d.left(), ...d.state })); }
  async list() {
    return Promise.all((await findDrives(this.options.hardware)).map(async (d) => {
      const used = this.all.get(d.device);
      if (used && (used.mark || ['scanning', 'ripping'].includes(used.state.status))) return { ...d, disc: used.label }; // do not disturb a drive at work or at rest
      try { return { ...d, disc: await readLabel(d.device) }; } catch (e) { return { ...d, disc: null, error: reason(e) }; }
    }));
  }
  get(id) {
    const drive = [...this.all.values()].find((d) => d.id === id);
    if (!drive) throw Object.assign(new Error('The drive is not connected'), { status: 404 });
    return drive;
  }
  start(groupId, input) {
    const drive = [...this.all.values()].find((d) => d.group === groupId);
    if (!drive) throw Object.assign(new Error('The disc is no longer in the drive'), { status: 409 });
    return drive.start(groupId, input);
  }
  addTitle(groupId, title) {
    const drive = [...this.all.values()].find((d) => d.group === groupId);
    if (!drive) throw Object.assign(new Error('The disc is no longer in the drive'), { status: 409 });
    return drive.addTitle(title);
  }
  async test(draft) {
    const drives = await this.candidates(draft.dvdDrive);
    if (!drives.length) throw new Error('No DVD drive found. Check that it is connected to the JellyMaker machine');
    for (const { device, name } of drives) {
      const used = this.all.get(device);
      if (used?.state.status === 'ripping') continue; // it works
      await used?.wake();
      await readLabel(device).catch((e) => { throw new Error(`${name}: ${reason(e)}`); });
    }
    await this.makemkv.run([], { key: draft.makemkvKey, onLine() {} });
    return drives.length > 1 ? `${drives.length} drives and MakeMKV are ready` : 'The drive and MakeMKV are ready';
  }
  async close() {
    this.closed = true;
    clearInterval(this.timer);
    await this.looking;
    await Promise.all([...this.all.values()].map((d) => d.close()));
  }
}

class Drive {
  constructor({ dataDir, settings, queue, command, hardware, motor, trayState, patience = 300000, watchMs = 3000, stall = { ms: 600000, bytes: 100e6, open: 900000 }, device }) {
    Object.assign(this, { settings, queue, hardware, motor, trayState, patience, watchMs, stall, device, id: basename(device), resting: false, mark: null, group: null, titles: [], extra: [], sorting: new Map(), sorted: Promise.resolve() });
    this.makemkv = new MakeMkv({ dataDir: join(dataDir, 'drives', this.id), command }); // MakeMKV keeps files of its own, which two rips should not share
    this.state = { status: 'none' };
  }
  get source() { return `${this.device.startsWith('/dev/') ? 'dev' : 'iso'}:${this.device}`; }
  get options() { return { key: this.settings.values.makemkvKey, signal: this.abort.signal }; }
  set(status, extra = {}) { this.state = { status, label: this.label, group: this.group, ...extra }; }

  poll() {
    if (this.busy || this.closed) return this.busy;
    const busy = this.busy = this.check().catch((e) => this.set('error', { error: e.message, fatal: e.fatal, quiet: e.quiet })).finally(() => { if (this.busy === busy) this.busy = null; });
    return this.busy;
  }
  // The motor is stopped when everything has been read, and started again before the disc is used.
  async rest() {
    if (this.resting) return;
    this.resting = true;
    await this.motor(this.device, false);
  }
  async wake() {
    if (!this.resting) return;
    this.resting = false;
    await this.motor(this.device, true);
  }
  dropDisc() {
    this.menuAbort?.abort();
    if (this.group) this.queue.dropDisc(this.group);
    this.group = null;
  }
  async check() {
    if (this.mark && this.mark === await discMark(this.device, this.hardware)) {
      if (!this.readingMenu) await this.rest();
      return;
    }
    this.mark = null;
    await this.wake();
    const label = await readLabel(this.device).catch((e) => { if (e.code !== 'ENOENT') throw new Error(reason(e)); });
    if (label === null || label === undefined) {
      this.dropDisc();
      this.label = null;
      this.tries = 0;
      this.wantsAll = false;
      this.handled = false;
      if (label === undefined) return this.set('none');
      return this.set('empty', { open: await this.trayState(this.device) === 'open' });
    }
    this.mark = await discMark(this.device, this.hardware);
    if (label === this.label) return; // same disc as last time
    this.dropDisc();
    this.label = label;
    await this.scan();
  }

  async scan() {
    this.menuAbort?.abort();
    await this.reading;
    this.last = null;
    this.set('scanning');
    this.abort = new AbortController();
    const { abort } = this;
    const { signal } = abort;
    const stop = (reason) => { this.stopReason ??= reason; abort.abort(); };
    this.stopReason = null;
    let gone = 0;
    const stopped = () => { if (signal.aborted) throw Object.assign(new Error(this.stopReason ?? 'Reading was stopped'), { quiet: !this.stopReason || gone >= 2 }); };
    if (this.ejecting) abort.abort();
    stopped();
    // MakeMKV can go on for a long time after the disc has been taken out, or say nothing at all.
    const began = performance.now();
    let heard = began;
    let asking = false;
    const watch = setInterval(async () => {
      if (performance.now() - heard > this.patience || (this.auto && performance.now() - began > this.patience * 4)) stop('The disc could not be read in time. It may be dirty or scratched. Clean it and press Read again');
      if (asking || signal.aborted) return;
      asking = true;
      gone = await this.trayState(this.device) ? gone + 1 : 0;
      asking = false;
      if (gone >= 2) stop('The disc was taken out');
    }, this.watchMs);
    try { await this.readDisc(signal, stopped, () => { heard = performance.now(); }); } finally { clearInterval(watch); }
  }
  async readDisc(signal, stopped, onOutput) {
    const { name, titles, said } = await this.makemkv.titles(this.source, { ...this.options, onOutput }).catch((e) => { stopped(); throw e; });
    onOutput();
    this.places = null;
    let layout = null;
    let trouble = null;
    try {
      layout = await unless(signal, readLayout(this.device));
      this.places = layout.places;
      for (const t of titles) t.cells = cellsOf(t, layout);
      console.log(`Disc ${this.label || name}: ${titles.map((t) => `${t.index + 1}=${(t.cells ?? []).map((c) => `${c.set}:${c.first}-${c.last}`).join(',')}`).join(' ')}`);
    } catch (e) { layout = null; trouble = e.message; console.log(`The disc layout could not be read: ${e.message}`); }
    stopped();
    this.titles = titles;
    this.extra = layout ? hidden(layout, titles) : [];
    nameTitles(titles);
    for (const t of this.extra) t.label = titles.every((x) => x.label !== String(t.number)) ? String(t.number) : `${t.number} on the disc`;
    this.print = discPrint(this.label, titles);
    this.queue.discs.drop((d) => !d.print && d.label && d.label === this.label); // it can be read now
    const known = this.queue.discs.find(this.print);
    const again = ['partial', 'failed'].includes(known?.state) && known.missing.length && !this.wantsAll ? known : null;
    this.wantsAll = false;
    const parsed = parseLabel(this.label || name);
    this.label ||= '';
    const group = this.queue.addDisc({ ...parsed, label: this.label || name || 'DVD', type: looksLikeSeries(titles, parsed.season) ? 'tv' : 'movie', titles, extra: this.extra, print: this.print, again });
    this.group = group.id;
    group.hidden = this.extra.map((t) => ({ index: t.index, number: t.number, label: t.label, seconds: t.seconds }));
    if (this.extra.length) console.log(`Not listed by MakeMKV: ${this.extra.map((t) => `title ${t.number}, ${Math.round(t.seconds / 60)} min`).join('; ')}`);
    group.details = report({ label: this.label || name, drive: this.name, said, titles, layout, error: trouble, extra: this.extra });
    this.reading = this.readMenu(group, titles);
    this.set('ready');
  }
  // Reads the menus while the user looks at the list. A rip waits for it, so that they do not compete for the drive.
  async readMenu(group, titles) {
    const abort = this.menuAbort = new AbortController();
    this.readingMenu = true;
    const dir = join(this.queue.menus, group.id);
    group.menus = 'reading';
    let count = 0;
    try {
      const { audioLangs } = this.settings.values;
      await fs.mkdir(dir, { recursive: true });
      const shown = [];
      const onMenu = async (m, i) => { 
        if (m.video) shown[i] = await drawMenu(m, join(dir, String(i)), abort.signal);
        for (const [n, b] of m.buttons.entries()) { if (b.look) await fs.writeFile(join(dir, `${i}-${n}.png`), b.look); b.look = Boolean(b.look); }
      };
      const menus = await readMenus(this.device, { languages: [...languageList(audioLangs), 'en'], signal: abort.signal, onMenu, cache: join(this.queue.dataDir, 'dvdcss') });
      const list = [];
      for (const [i, m] of menus.entries()) {
        list.push({ picture: false, video: false, ...shown[i], protected: m.protected, tried: m.tried, buttons: m.buttons.map((b) => ({ ...b, other: Boolean(b.title), ...(b.title && { ...titleOf(b.title, titles, this.extra), number: b.title.number, after: b.title.after }), ...(!b.title && { title: null }) })) });
      }
      for (const b of list.flatMap((m) => m.buttons)) if (typeof b.title === 'object') b.title = null; // plays something that is not in the list
      await fs.writeFile(join(dir, 'menus.json'), JSON.stringify(list));
      const played = new Set(list.flatMap((m) => m.buttons).filter((b) => b.title !== null && !b.inside).map((b) => b.title));
      for (const t of group.hidden) t.played = played.has(t.index);
      group.details += `\nMenus, and what the buttons play:\n${list.map((m, i) => `  ${i + 1}: ${m.buttons.map((b) => (b.number ? `title ${b.after ? `${b.after} and then ` : ''}${b.number}${b.inside ? ' (a scene)' : ''}` : b.menu !== null ? `menu ${b.menu + 1}` : 'unknown')).join(', ')}`).join('\n')}\n`;
      count = list.length;
      console.log(`Disc menus: ${list.map((m, i) => `${i + 1}${m.protected ? ` (protected${m.tried ? ', no key' : ''})` : list[i].video ? ' (video)' : ''}=${m.buttons.map((b) => (b.title !== null ? `t${b.title + 1}` : b.menu !== null ? `m${b.menu + 1}` : '?')).join(',')}`).join(' ')}`);
    } catch (e) { if (!abort.signal.aborted) console.log(`The disc menus could not be read: ${e.message}`); }
    if (this.extra.length && !abort.signal.aborted) group.locked = await needsKey(this.device, this.extra[0], this.places.starts, this.keyOptions(abort.signal)).catch(() => false);
    this.readingMenu = false;
    group.menus = count;
    if (!this.queue.groups.has(group.id)) await fs.rm(dir, { recursive: true, force: true });
    this.queue.save();
  }
  keyOptions(signal) { return { signal, cache: join(this.queue.dataDir, 'dvdcss') }; }
  async idle() {
    await (['scanning', 'ripping'].includes(this.state.status) ? null : this.busy); // a routine check is over quickly
    if (this.busy) throw Object.assign(new Error('The drive is busy. Try again in a moment'), { status: 409 });
  }
  // `all` is when the user asks for it: then every title is shown, also on a disc where only some are missing.
  async rescan(all = false) {
    await this.idle();
    this.handled = false;
    this.dropDisc();
    this.wantsAll = all && !this.auto;
    this.label = null;
    this.mark = null;
    this.poll();
  }
  // Also while the disc is being read, which is then stopped.
  async eject() {
    if (this.starting || this.state.status === 'ripping') throw Object.assign(new Error('The drive is busy. Stop ripping first'), { status: 409 });
    this.ejecting = true;
    try {
      if (this.state.status === 'scanning') this.abort.abort();
      await this.busy;
      this.menuAbort?.abort();
      await this.reading;
      await this.openTray();
    } finally { this.ejecting = false; }
  }
  openTray() {
    if (!this.device.startsWith('/dev/')) return null;
    return new Promise((resolve) => { spawn('eject', [this.device], { stdio: 'ignore', timeout: 30000 }).on('error', resolve).on('close', resolve); });
  }

  // One more title from the disc that is being ripped. It is read after the others, or on the way when that is possible.
  async addTitle(title) {
    const check = () => { if (!this.taking) throw Object.assign(new Error('The disc is not being ripped any more. Insert it again, or press Read again on the drive'), { status: 409 }); };
    check();
    const found = [...this.titles, ...this.extra].find((t) => t.index === title);
    if (!found) throw Object.assign(new Error('That title is not on the disc'), { status: 404 });
    const item = await this.queue.addToRip(this.group, found, { all: this.titles, label: this.label, check });
    const gone = this.plan.findIndex((i) => i.title === title && i.rip === 'removed');
    if (gone >= 0) this.plan.splice(gone, 1);
    this.plan.push(item);
    if (this.batch && this.titles.includes(found) && title > this.readAt) this.batch.push(item);
    this.queue.discs.add(this.print, planOf(item));
  }
  start(groupId, input) {
    if (this.starting || this.state.status !== 'ready') throw Object.assign(new Error('The drive is busy. Try again in a moment'), { status: 409 });
    this.starting = true;
    // A routine check of the drive may be running; wait for it instead of turning the user away.
    const run = Promise.resolve(this.busy).then(() => this.queue.startRip(groupId, input)).finally(() => { this.starting = false; }).then((items) => { started(); return this.rip(items); });
    let started;
    const begun = new Promise((resolve, reject) => { started = resolve; run.catch(reject); });
    const busy = this.busy = run.catch(() => {}).finally(() => { if (this.busy === busy) this.busy = null; });
    return begun;
  }
  async rip(items) {
    this.set('ripping');
    this.plan = items;
    this.taking = true;
    try { await this.ripDisc(items); } finally { this.taking = false; }
  }
  async ripDisc(items) {
    await this.wake();
    await this.reading;
    const group = this.queue.groups.get(items[0].group);
    const before = this.queue.discs.find(this.print);
    const earlier = before?.missing.length ? before.total - items.length : 0; // those that were ripped another time
    const others = (before?.missing ?? []).filter((m) => !items.some((i) => i.title === m.title));
    const about = (more) => ({ print: this.print, label: this.label, title: group.match?.title ?? null, match: group.certain ? group.match : null, group: group.id, drive: this.name, total: earlier + items.length, ...more });
    this.queue.discs.put(about({ state: 'ripping', missing: [...others, ...items.map(planOf)] }));
    this.eta = new Eta(this.places?.size || this.titles.reduce((sum, t) => sum + t.bytes, 0) / 2048, this.memory ??= {});
    const guard = group.self ? this.guard() : null;
    await this.ripAll(items);
    if (group.self && !this.closed) {
      // Many errors are gone the second time.
      const failed = items.filter((i) => i.rip === 'failed' && !i.stalled && i.error !== 'Cancelled' && !this.queue.away(i));
      for (const i of failed) Object.assign(i, { rip: 'waiting', error: null, ripped: 0 });
      if (failed.length) await this.ripAll(items, true);
    }
    while (!this.closed && items.some((i) => i.rip === 'waiting')) await this.ripAll(items, true); // added at the last moment
    this.taking = false;
    clearInterval(guard);
    this.eta.remember();
    this.remember?.();
    if (this.closed) return; // the disc is taken up again after the restart
    await this.settle(items, group);
    const bad = items.filter((i) => i.rip === 'failed' || (i.rip === 'done' && i.readError));
    const missing = [...others, ...bad.map(planOf)];
    const removed = items.some((i) => i.rip === 'removed');
    const saved = items.filter((i) => i.rip === 'done').length;
    const lost = bad.some((i) => this.queue.away(i)) ? 'The disk for rips was disconnected' : null; // not the fault of the disc
    if (missing.length) {
      const failed = items.filter((i) => i.rip === 'failed');
      this.queue.discs.put(about({ state: saved ? 'partial' : 'failed', missing, reason: lost ?? failed[0]?.error ?? 'The drive had trouble reading the disc' }));
    } else if (group.self && !removed) this.queue.discs.put(about({ state: 'ok' }));
    else this.queue.discs.drop((d) => d.print === this.print);
    this.last = bad.length ? { tone: 'bad', label: this.label, count: bad.length, total: items.length, reason: lost } : removed ? null : { tone: 'good', label: this.label };
    if (group.self && !removed) await this.maySend(items, group);
    if (saved === items.length || (group.self && !removed)) await this.openTray();
    this.set('finished', { ok: saved === items.length });
  }
  // A title that was ripped again without errors replaces the one with errors; otherwise the first one is kept.
  async settle(items, group) {
    for (const i of items) {
      const old = this.queue.itemsOf(group, 'review').find((o) => o !== i && o.title === i.title && o.rip === 'done' && o.readError);
      if (old && i.rip === 'done') await this.queue.remove(i.readError ? i.id : old.id);
    }
  }
  // Uploads a movie when everything about it fits what the user has accepted. Otherwise it says why not.
  async maySend(items, group) {
    if (!mayUpload(this.settings.values)) return;
    await this.queue.refresh(group);
    const waits = whyWait(group, this.queue.itemsOf(group, 'review'), { ...this.settings.values, exact: this.queue.wayOf(group) === 'disc' });
    Object.assign(group, waits.length ? { waits } : { auto: true });
    this.queue.save();
  }
  // A scratched disc can keep a drive busy for days. Gives up on a title when almost nothing has been read for a while.
  guard() {
    let mark = null;
    const { ms, bytes, open } = this.stall;
    const timer = setInterval(() => {
      const item = this.current;
      if (!item) { mark = null; return; }
      const read = item.phase ? 0 : item.ripped * item.size;
      if (mark?.item !== item || mark.phase !== item.phase || read - mark.read >= bytes) { mark = { item, phase: item.phase, read, at: performance.now() }; return; }
      if (performance.now() - mark.at < (item.phase ? open : ms)) return;
      item.stalled = true;
      this.fail(item, 'The drive got stuck on this title');
      this.abort.abort();
      mark = null;
    }, Math.min(5000, ms / 4));
    return timer;
  }
  get auto() { return this.settings.values.autoRip === 'on'; }
  // Full auto: takes care of the disc in the drive when it can.
  async step() {
    if (!this.auto || this.closed || this.busy || this.starting || this.ejecting || this.handled || this.stepping) return;
    const { status, error, fatal, quiet } = this.state;
    if (!(status === 'ready' || (status === 'error' && !fatal && !quiet && this.label !== null))) return;
    this.stepping = true;
    try {
      if (status === 'error') {
        this.tries = (this.tries ?? 0) + 1;
        if (this.tries < 2) return await this.rescan();
        this.queue.discs.put({ print: null, label: this.label, drive: this.name, state: 'failed', reason: error });
        return await this.letGo({ tone: 'bad', label: this.label });
      }
      const group = this.queue.groups.get(this.group);
      // The title and what is on the server come first.
      if (!group || group.searching || (group.match && !group.nextCheck && !group.error) || this.nextStart > performance.now()) return;
      const chosen = this.queue.itemsOf(group).filter((i) => i.rip === 'pending' && i.selected);
      const known = this.queue.discs.find(this.print);
      const skip = (reason) => {
        if (known?.state !== 'ok') this.queue.discs.put({ print: this.print, label: this.label, title: group.match?.title ?? null, drive: this.name, state: 'skipped', reason });
        return this.letGo({ tone: 'skip', label: this.label, reason });
      };
      if (known?.state === 'ok') return await skip('Already ripped');
      if (!chosen.length) return await skip('No titles to rip');
      if (!known?.missing.length && this.surelyThere(group, chosen)) return await skip('Already on the server');
      try { await this.start(group.id, { auto: false, self: true }); } catch (e) {
        this.nextStart = performance.now() + 10000;
        if (this.state.status === 'ready') this.set('ready', { note: e.status === 507 ? 'Waiting for disk space. Send or delete something' : e.message });
      }
    } finally { this.stepping = false; }
  }
  // Only when there is no doubt. A bonus disc also has the title of the movie, and only the first disc of a season tells its episodes.
  surelyThere(group, chosen) {
    if (!group.certain || !chosen.every((i) => i.there)) return false;
    return group.type === 'movie' ? chosen.length === 1 && lengthFits(chosen[0].seconds, group.match.minutes) : group.disc.number === 1 && group.disc.season !== null;
  }
  async letGo(last) {
    this.handled = true;
    this.last = last;
    this.menuAbort?.abort();
    await this.reading;
    await this.openTray();
  }
  async ripAll(items, alone = false) {
    for (let left; (left = items.filter((i) => i.rip === 'waiting')).length && !this.closed;) {
      const own = left.filter((i) => this.extra.some((t) => t.index === i.title));
      left = left.filter((i) => !own.includes(i));
      this.oneGo = !alone && this.together(left);
      this.eta.mode = this.oneGo ? 'oneGo' : 'single';
      if (!this.oneGo) await this.ripOne(left[0] ?? own[0]);
      else alone = !(await this.ripTogether(left));
    }
    await this.sorted;
  }
  // Titles are saved in the order of the disc, also those nobody asked for. That is only worth it when they are small.
  together(wanted) {
    let count = 0;
    let waste = 0;
    for (const t of this.titles) {
      if (wanted.some((i) => i.title === t.index)) count++; else waste += t.bytes;
      if (count > 1) return true;
      if (waste > WASTE) return false;
    }
    return false;
  }
  // Seconds until everything chosen has been read, or null when it cannot be told yet.
  left() {
    if (this.state.status !== 'ripping' || !this.eta) return null;
    const waiting = this.plan.filter((i) => i.rip === 'waiting' || (i.rip === 'ripping' && i.phase === 'opening')).map((i) => i.title);
    // In one go, also those in between are read.
    const last = Math.max(...waiting.filter((n) => this.titles.some((t) => t.index === n)));
    const next = [...this.titles, ...this.extra].filter((t) => waiting.includes(t.index) || (this.oneGo && t.index > this.readAt && t.index < last));
    const pieces = (t) => piecesOf(t, this.titles, this.places);
    return this.eta.left(next.map(pieces));
  }
  begin(item) {
    const title = item && [...this.titles, ...this.extra].find((t) => t.index === item.title);
    if (title) this.eta?.begin(piecesOf(title, this.titles, this.places)); else this.eta?.end();
    this.current = item;
    this.speed = null;
    if (item) Object.assign(item, { rip: 'ripping', phase: null });
  }
  onProgress(item, part) {
    item.ripped = Math.min(1, Math.max(0, part));
    this.speed ??= new Speed(item.ripped * item.size);
    this.speed.add(item.ripped * item.size);
    this.eta?.add(item.ripped);
  }
  fail(item, message) { if (!['removed', 'failed'].includes(item.rip)) Object.assign(item, { rip: 'failed', phase: null, error: message }); }
  async ripOne(item) {
    this.begin(item);
    this.abort = new AbortController();
    const dir = join(this.queue.folderOf(item), `rip-${item.id}`);
    let from = null; // when saving began, without the time it takes to open the disc
    const own = this.extra.find((t) => t.index === item.title);
    const rip = own ? (options) => copyTitle(this.device, own, this.places.starts, dir, { ...options, ...this.keyOptions(this.abort.signal) }) : (options) => this.makemkv.rip(this.source, item.title, dir, options);
    try {
      const file = await rip({
        ...this.options,
        onProgress: (p) => { from ??= performance.now(); this.onProgress(item, p); },
        onPhase: (p) => { item.phase = p; this.speed = from = null; },
        onReadError: () => { item.readError = true; },
      });
      this.finish(item, file, from);
    } catch (e) {
      this.fail(item, e.name === 'AbortError' ? 'Cancelled' : e.message);
      await fs.rm(dir, { recursive: true, force: true });
    } finally { this.begin(null); }
  }
  // Returns false if the rest must be ripped one by one.
  async ripTogether(items) {
    const [first] = items;
    const dir = join(this.queue.folderOf(first), `rip-all-${first.id}`);
    const wanted = (i) => i.rip === 'waiting' || (i === first && i.rip === 'ripping' && i.phase === 'opening');
    const { signal } = this.abort = new AbortController();
    let waste = 0;
    const began = new Map();
    let done = 0;
    let enough = false;
    let share = 1;
    const size = this.titles.reduce((sum, t) => sum + t.bytes, 0);
    this.begin(first);
    first.phase = 'opening';
    this.eta?.end();
    this.readAt = -1;
    this.batch = items;
    let skipping = false;
    try {
      await this.makemkv.ripAll(this.source, this.titles.length, dir, {
        ...this.options, signal,
        onTitle: (n) => {
          const item = items.find((i) => i.title === n && wanted(i));
          const title = this.titles.find((t) => t.index === n);
          this.readAt = n;
          skipping = !item;
          share = title?.bytes / size || 1;
          if (!item) {
            waste += title?.bytes ?? Infinity;
            enough = !items.some((i) => i.title > n && wanted(i)) || waste > WASTE;
            if (this.current !== first || first.phase !== 'opening') this.begin(null);
            if (title) this.eta?.begin(piecesOf(title, this.titles, this.places));
            return !enough;
          }
          this.begin(item);
          began.set(n, performance.now());
          return true;
        },
        onProgress: (p) => {
          if (skipping) this.eta?.add(Math.min(1, p / share));
          else if (this.current && !this.current.phase) this.onProgress(this.current, p / share);
        },
        onReadError: () => { if (this.current) this.current.readError = true; },
        onSaved: async (n, file) => {
          const item = items.find((i) => i.title === n && i.rip === 'ripping' && !i.phase);
          if (!item) { if (file) await fs.rm(file, { force: true }); return; }
          done++;
          if (!file) return this.fail(item, 'MakeMKV could not save the title');
          const own = join(this.queue.folderOf(item), `rip-${item.id}`);
          item.phase = 'tracks'; // from here on it no longer needs the drive
          if (this.current === item) this.eta?.end();
          await fs.mkdir(own, { recursive: true });
          await fs.rename(file, join(own, 'title.mkv'));
          this.finish(item, join(own, 'title.mkv'), began.get(n));
        },
      });
    } catch (e) { if (e.name !== 'AbortError') console.log(`The titles are ripped one by one: ${e.message}`); }
    this.batch = null;
    // What was not finished is tried again on its own.
    for (const i of items) if (i.rip === 'ripping' && i.phase !== 'tracks') Object.assign(i, { rip: 'waiting', phase: null, ripped: 0 });
    this.begin(null);
    await fs.rm(dir, { recursive: true, force: true });
    return signal.aborted || (enough && done > 0);
  }
  // Sorting the tracks does not need the drive, so the next title can be ripped meanwhile.
  finish(item, file, from) {
    const seconds = (performance.now() - from) / 1000;
    if (from && seconds > 1) console.log(`Ripped title ${item.label ?? item.title + 1} of ${this.label || 'the disc'} in ${this.name}: ${(item.size / 1e9).toFixed(1)} GB in ${Math.round(seconds / 60)} min, ${(item.size / 1e6 / seconds).toFixed(1)} MB/s${item.readError ? ', with read errors' : ''}`);
    Object.assign(item, { phase: 'tracks', ripped: 1 });
    const dir = dirname(file);
    const abort = new AbortController();
    this.sorting.set(item, abort);
    this.sorted = this.sorted.then(async () => {
      try {
        abort.signal.throwIfAborted();
        await this.queue.ripDone(item, await this.sortTracks(item, file, dir, abort.signal));
        if (!item.readError) this.queue.discs.done(this.print, item.title);
      } catch (e) { this.fail(item, e.name === 'AbortError' ? 'Cancelled' : e.message); }
      this.sorting.delete(item);
      await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    });
  }
  // If choosing tracks fails, the full rip with all tracks is kept.
  async sortTracks(item, file, dir, signal) {
    item.phase = 'tracks';
    const output = join(dir, 'sorted.mkv');
    try {
      const { untouched, ...tracks } = await applyTracks(file, output, { ...this.queue.trackRules(this.queue.groups.get(item.group)), disc: item.discTracks }, signal);
      item.tracks = tracks;
      return untouched ? file : output;
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      item.trackNote = `Audio and subtitles were not sorted: ${e.message}`;
      return file;
    }
  }
  removed(item) {
    if (!item.rip || item.rip === 'done') return;
    item.rip = 'removed';
    if (this.current === item) this.abort.abort();
    this.sorting.get(item)?.abort();
  }

  // The drive has been unplugged, or another one has been chosen.
  leave() {
    this.dropDisc();
    this.close();
  }
  async close() {
    this.closed = true;
    this.abort?.abort();
    for (const abort of this.sorting.values()) abort.abort();
    this.menuAbort?.abort();
    await this.busy;
    await this.reading;
  }
}
