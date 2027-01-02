// Beta: makes copies of films from the library that browsers can play without the server having to convert it.
// The original is only read. A copy stays on this machine until it is put next to the original, or takes its place. Then the
// original is moved to a folder that Jellyfin does not see, until the user deletes it.
import { compareClips } from './compare.js';
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { existsSync, rmSync, readdirSync } from 'node:fs';
import { availableParallelism, cpus, totalmem } from 'node:os';
import { join, posix } from 'node:path';
import { EXTRAS, sidecars, textFile } from './naming.js';
import { kindOf } from './parse.js';
import { doubtful, language, languageList } from './tracks.js';
import { fromSrt, pictures, readable, readSubtitles, sameText, toVtt, write } from './ocr.js';
import { readLibrary } from './library.js';
import { folderOf, fromNote, isNote, notePath, toNote } from './originals.js';
import { Speed } from './speed.js';
import { createTarget, fetchFile, sendFile } from './target.js';
import { readJson, writeJson } from './settings.js';
import { HttpError } from './queue.js';

const RESERVE = 2 * 1024 ** 3;
// One film does not always keep many cores busy, so two may get more done together. They need memory for it. Whether it helps is
// measured on the machine itself, and when they gain less than this, it is one at a time.
const WORTH = 1.1;
const MACHINE = `${cpus()[0]?.model} x${cpus().length}`;
const AT_ONCE = availableParallelism() >= 6 && totalmem() > 6e9 ? 2 : 1;
const LABEL = 'Browser'; // Jellyfin shows it as a version of the movie
const copyName = (name) => `${name.replace(/\.[^.]+$/, '')} - ${LABEL}`;
const isCopy = (name) => new RegExp(` - ${LABEL}\\.[^.]+$`).test(name);
const PLAYS = ['aac', 'mp3'];
const TEXT = new Set(['subrip', 'srt', 'ass', 'ssa', 'webvtt', 'mov_text', 'text']);
// As close to the DVD as makes sense: a film takes about the same space as before. A lower crf makes larger files, and hardly a better picture.
const PRESET = 'medium'; // slow takes nearly twice as long, for a difference that can be measured but hardly seen
const READER = 3; // goes up when subtitles are read better, so that those read before can be read again
const CRF = 17;
const MOST = 22; // never compressed more than this
const DEINTERLACE = 'bwdif=mode=send_frame:parity=auto:deint=interlaced';

const run = (command, args, signal, ok = 0) => new Promise((resolve, reject) => {
  execFile('nice', ['-n', '15', command, ...args], { signal, killSignal: 'SIGKILL', maxBuffer: 2 ** 26, env: { ...process.env, LC_ALL: 'C.UTF-8' } }, (e, out, err) => {
    if (e?.name === 'AbortError') reject(e);
    else if (e && !(e.code <= ok)) reject(new Error((err || out).trim().split('\n').at(-1) || e.message));
    else resolve(out);
  });
});

async function readText(target, path, size) {
  const buf = Buffer.alloc(size);
  const file = await target.openToRead(path);
  try {
    let at = 0;
    while (at < size) { const n = await file.read(buf.subarray(at, at + 32000), at); if (!n) break; at += n; }
    return buf.toString('utf8', 0, at);
  } finally { await file.close(); }
}
const LANGUAGE = new Intl.DisplayNames(['en'], { type: 'language' });

// How many seconds of film are made in a second, over the latest minute and a half. Nothing until there is enough to go by.
export class Pace {
  constructor(window = 90000, least = 15000) { Object.assign(this, { window, least, seen: [] }); }
  clear() { this.seen = []; }
  add(at, done) {
    const last = this.seen.at(-1);
    if (!last || at - last.at >= 1000) this.seen.push({ at, done });
    while (this.seen.length > 2 && at - this.seen[1].at >= this.window) this.seen.shift();
    const [first] = this.seen;
    return at - first.at >= this.least && done > first.done ? (done - first.done) / ((at - first.at) / 1000) : null;
  }
}

// What a picture from a DVD goes through to be shown on a screen, which needs whole pictures and square pixels.
// With whole pictures on the disc, only those few that still have stripes are changed.
export const picture = (whole) => `${whole ? 'fieldmatch=mode=pc_n:combmatch=full,' : ''}${DEINTERLACE},scale=trunc(iw*sar/2)*2:trunc(ih/2)*2:flags=lanczos,setsar=1,format=yuv420p`;

export async function probe(path, signal) {
  const info = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', path], signal));
  const video = info.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  if (!video) throw new Error('There is no video in the file');
  const ratio = (text) => { const [a, b] = String(text ?? '').split(':').map(Number); return a > 0 && b > 0 ? a / b : 1; };
  const tag = (s) => language(s.tags?.language, s.tags?.title);
  // The picture and sound decide the length. Subtitles can go on after the end.
  const length = (s) => Number(s.duration) || (s.tags?.DURATION ?? '').split(':').reduce((sum, n) => sum * 60 + Number(n), 0) || 0;
  const seconds = Math.max(...info.streams.filter((s) => s === video || s.codec_type === 'audio').map(length)) || Number(info.format.duration) || 0;
  return {
    seconds, size: Number(info.format.size) || 0,
    video: { index: video.index, codec: video.codec_name, width: video.width, height: video.height, wide: ratio(video.sample_aspect_ratio), rate: /^[1-9]\d*\/[1-9]\d*$/.test(video.avg_frame_rate) ? video.avg_frame_rate : '25/1', plain: video.pix_fmt === 'yuv420p', progressive: !['tt', 'bb', 'tb', 'bt'].includes(video.field_order) },
    audio: info.streams.filter((s) => s.codec_type === 'audio').map((s) => ({ index: s.index, codec: s.codec_name, channels: s.channels ?? 2, lang: tag(s) })),
    subs: info.streams.filter((s) => s.codec_type === 'subtitle').map((s) => ({ index: s.index, codec: s.codec_name, lang: tag(s), forced: Boolean(s.disposition?.forced), on: Boolean(s.disposition?.default) })),
  };
}

// What ffmpeg is asked to do. Only what browsers cannot play is converted; the rest is copied as it is.
// `whole` is what isWhole found out.
export function plan(info, whole = false, crf = CRF) {
  const { video, audio } = info;
  const keep = video.codec === 'h264' && video.plain && video.progressive;
  const args = ['-map', `0:${video.index}`, ...audio.flatMap((a) => ['-map', `0:${a.index}`]), '-map_metadata', '0', '-map_chapters', '0', '-sn', '-dn'];
  if (keep) args.push('-c:v', 'copy');
  else {
    args.push('-vf', picture(whole),
      '-c:v', 'libx264', '-preset', PRESET, '-crf', String(crf), '-tune', 'film', '-profile:v', 'high', '-g', '125');
  }
  audio.forEach((a, n) => {
    if (PLAYS.includes(a.codec)) args.push(`-c:a:${n}`, 'copy');
    else args.push(`-c:a:${n}`, 'aac', `-b:a:${n}`, a.channels > 2 ? '384k' : '192k');
  });
  return { args: [...args, '-max_muxing_queue_size', '4096', '-movflags', '+faststart', '-f', 'mp4'], keep };
}

// Most films on DVD have whole pictures, although the disc says that they are interlaced. Taking away lines that are not there
// costs sharpness. A few places in the film tell: true when the pictures are whole.
export async function isWhole(path, info, signal) {
  const at = info.seconds > 120 ? [0.15, 0.35, 0.55, 0.75].map((p) => info.seconds * p) : [0];
  const sum = { TFF: 0, BFF: 0, Progressive: 0 };
  for (const s of at) {
    const text = await new Promise((resolve, reject) => {
      execFile('nice', ['-n', '15', 'ffmpeg', '-hide_banner', '-nostats', '-nostdin', '-ss', String(s), '-t', '8', '-i', path, '-map', `0:${info.video.index}`, '-vf', 'idet', '-f', 'null', '-'],
        { signal, killSignal: 'SIGKILL', maxBuffer: 2 ** 24 }, (e, out, err) => (e?.name === 'AbortError' ? reject(e) : resolve(err)));
    });
    const last = text.split('\n').filter((l) => l.includes('Multi frame detection')).at(-1) ?? '';
    for (const key of Object.keys(sum)) sum[key] += Number(new RegExp(`${key}:\\s*(\\d+)`).exec(last)?.[1] ?? 0);
  }
  const { TFF, BFF, Progressive } = sum;
  return Progressive > 50 && (TFF + BFF) / (TFF + BFF + Progressive) < 0.03;
}

// Grain and noise take a lot of space, so a grainy film would become much larger than it was on the DVD. Some places in it are
// tried first, and when they are too large, the film is compressed a little more.
export async function pickCrf(path, info, whole, signal, onProgress = () => {}) {
  if (info.video.codec !== 'mpeg2video') return CRF;
  const LENGTH = 6;
  const places = info.seconds > 120 ? [0.1, 0.25, 0.4, 0.55, 0.7, 0.85].map((p) => Math.round(info.seconds * p)) : [0];
  let before = 0;
  for (const at of places) {
    const packets = await run('ffprobe', ['-v', 'error', '-select_streams', String(info.video.index), '-read_intervals', `${at}%+${LENGTH + 1}`, '-show_entries', 'packet=pts_time,size', '-of', 'csv=p=0', path], signal);
    for (const [time, size] of packets.split('\n').map((l) => l.split(',').map(Number))) if (size > 0 && time >= at && time < at + LENGTH) before += size;
  }
  let done = 0;
  // How large the video becomes, compared to what it was.
  const ratio = async (crf) => {
    const { args } = plan({ ...info, audio: [] }, whole, crf);
    const video = args.slice(args.indexOf('-vf'), args.indexOf('-max_muxing_queue_size'));
    let bytes = 0;
    for (const at of places) {
      bytes += await new Promise((resolve, reject) => {
        const child = spawn('nice', ['-n', '15', 'ffmpeg', '-v', 'error', '-nostdin', '-ss', String(at), '-t', String(LENGTH), '-i', path, '-map', `0:${info.video.index}`, ...video, '-f', 'h264', 'pipe:1'], { signal, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'] });
        let sum = 0;
        child.stdout.on('data', (d) => { sum += d.length; });
        child.on('error', reject);
        child.on('close', (code) => (code === 0 ? resolve(sum) : reject(new Error(`ffmpeg stopped with ${code}`))));
      });
      onProgress(++done / places.length / 2);
    }
    return bytes / before;
  };
  if (!before) return CRF;
  const first = await ratio(CRF);
  if (!(first > 1.08)) return CRF;
  // How much one step saves is different from film to film, so a second try tells.
  const guess = Math.min(MOST, CRF + Math.max(1, Math.log(first) / 0.15));
  const step = Math.log(first / await ratio(guess)) / (guess - CRF);
  return Math.min(MOST, Math.max(CRF, Math.round((CRF + Math.log(first) / Math.max(step, 0.05)) * 10) / 10));
}

const QUICK = 0.1; // how much of the time it takes when the picture is only copied, roughly
const PLAYABLE = /\.(mp4|m4v|webm)$/i;

export class Reformat {
  constructor({ dataDir, settings, queue, atOnce = AT_ONCE, test = 45 }) {
    // What is being made, and the files that are being moved.
    Object.assign(this, { streams: new Map(), running: new Map(), discs: new Map(), fetching: null, sending: null, line: Promise.resolve(), atOnce, test, encoders: new Map(), measuring: false, seen: new Map() });
    Object.assign(this, { settings, queue, file: join(dataDir, 'reformat.json'), aborts: new Map(), trouble: null, retryAt: 0, closing: false });
    const saved = readJson(this.file, null);
    this.jobs = saved?.jobs ?? (saved?.id ? [saved] : []); // there used to be only one
    this.paused = saved?.paused ?? false;
    this.gain = saved?.gain?.machine === MACHINE ? saved.gain : null;
    if (this.gain && this.gain.times < WORTH) this.atOnce = Math.min(1, atOnce);
    this.moved = saved?.moved ?? {}; // how fast files were fetched and sent the last time, in bytes per second
    this.originals = saved?.originals ?? []; // those that a copy took the place of, and where they are now. `note` is the size of the note about it in the library
    Object.assign(this, { sharing: null, shareAt: 0, sharedAt: 0 });
    for (const job of this.jobs) {
      if (job.reread) job.reread = 'waiting';
      if (job.status === 'sending') this.back(job, 'outbox');
      // It has to start over. A film that stops the program every time must not do so forever.
      if (job.status === 'working') { if ((job.tries = (job.tries ?? 0) + 1) < 3) this.back(job, 'waiting'); else Object.assign(job, { status: 'failed', phase: null, error: 'It was interrupted several times' }); }
    }
    this.sweep(this.queue.stage);
    // The queue shows what is on the disks, and must leave this alone.
    this.queue.keeps = (name, disk) => (!name && [...this.discs.values()].some((i) => (i.disk ?? '') === disk)) || this.jobs.some((j) => (name ? name === `reformat-${j.id}` : j.disk === disk && ['fetched', 'working', 'ready', 'outbox', 'sending'].includes(j.status)));
    // Titles from discs that are converted before they are uploaded. They go before the list.
    this.itemRetryAt = 0;
    this.queue.onCopy = () => { this.itemRetryAt = 0; this.pump(); };
    this.queue.stopCopy = async (item) => { this.aborts.get(item.id)?.abort(); await this.running.get(item.id); };
    this.queue.onSeen = (id, seen) => { const job = this.jobs.find((j) => j.id === id); if (job) { job.seen = seen; this.save(); } };
    for (const o of this.originals) if (!o.files?.includes(o.path)) this.queue.forget(o.path);
    this.queue.lostCopies = () => this.jobs.filter((j) => j.seen === 'no' && j.status === 'sent').map((j) => ({ id: j.id, path: j.sent?.[0], root: j.root }));
    this.queue.seek(this.queue.lostCopies());
    this.queue.keptPaths = () => this.originals.map((o) => o.kept);
    this.queue.onMoved = (path) => { for (const o of this.originals) o.kept = path(o.kept); this.save(); };
    // Jellyfin is asked to scan when these are done.
    this.queue.turn = (work) => this.turn(work);
    this.queue.sendingCopy = () => this.jobs.some((j) => j.status === 'sending' || (j.status === 'outbox' && !j.error && !this.paused));
    this.queue.halted = () => this.paused;
    this.queue.copiesComing = () => this.jobs.filter((j) => j.status === 'sending' || (!this.paused && j.status === 'outbox') || (j.auto && !this.paused && ['waiting', 'fetched', 'working'].includes(j.status))).map((j) => j.path);
    this.queue.makingCopies = () => !this.paused && !this.trouble && this.jobs.some((j) => (j.auto && ['waiting', 'fetched', 'working'].includes(j.status)) || j.reread);
    this.timer = setInterval(() => this.pump(), 5000);
    this.timer.unref();
    this.pump();
  }
  back(job, status) { Object.assign(job, { status, phase: null, part: 0, left: null, speedNow: null, fps: null }); }
  // Folders from jobs that are gone.
  sweep(folder) {
    const keep = new Set(this.jobs.filter((j) => ['fetched', 'working', 'ready', 'outbox', 'sending'].includes(j.status) || j.status === 'sent' && (j.compare?.length || j.reread || j.subs?.some((s) => s.hard || s.pictures))).map((j) => `reformat-${j.id}`));
    try { for (const n of readdirSync(folder)) if (n.startsWith('reformat-') && !keep.has(n)) rmSync(join(folder, n), { recursive: true, force: true }); } catch { /* the disk is away */ }
  }
  save() { writeJson(this.file, { jobs: this.jobs, paused: this.paused, originals: this.originals, gain: this.gain, moved: this.moved }); }
  get working() { return Boolean(this.running.size || this.fetching || this.sending); }
  // What is needed to tell when everything is done. `alone` is the seconds of work for each byte when a film has the machine to itself,
  // and `both` how much more two at a time get done. Null is what nobody knows yet.
  pace() {
    const both = this.atOnce < 2 ? 1 : this.gain?.times ?? 1.3;
    const share = (atOnce) => (atOnce === 2 ? both / 2 : 1);
    const add = (list, of) => list.reduce((sum, j) => sum + of(j), 0);
    let timed = this.jobs.filter((j) => j.took && j.size && !j.kept).slice(-10);
    const grown = add(timed, (j) => j.after?.size ?? j.size) / add(timed, (j) => j.size) || 1;
    // The first film tells it as soon as its own time is known.
    if (!timed.length) timed = this.jobs.filter((j) => j.status === 'working' && j.phase === 'converting' && j.left > 0 && !j.quick).map((j) => ({ size: j.size, took: (Date.now() - j.started) / 1000 + j.left, atOnce: Math.min(2, this.busy) }));
    const now = (way) => [...this.streams.values()].filter((s) => s.way === way).map((s) => s.speed.value()).find(Boolean);
    const [get, send] = [now('get') ?? this.moved.get, now('send') ?? this.moved.send];
    return { slots: Math.max(1, this.atOnce), both, grown, quick: QUICK, alone: add(timed, (j) => j.took * share(j.atOnce)) / add(timed, (j) => j.size) || null, get: get ?? send ?? null, send: send ?? get ?? null, local: this.local };
  }
  // What the page asks for every second, so only the little that a line in the list needs.
  state() {
    const timed = this.jobs.filter((j) => j.took && j.size && !j.kept).slice(-10);
    const rate = timed.reduce((sum, j) => sum + j.took / (j.atOnce ?? 1), 0) / timed.reduce((sum, j) => sum + j.size, 0) || 0; // seconds for each byte
    const { whenReady, original, keepAudio, keepSubs, audioLangs, subLangs } = this.settings.values;
    return {
      usual: { whenReady, original, keepAudio, keepSubs, audioLangs: languageList(audioLangs), subLangs: languageList(subLangs) },
      originals: { count: this.originals.length, size: this.originals.reduce((sum, o) => sum + o.size, 0) },
      gain: this.gain?.times ?? null, local: this.local, paused: this.paused, trouble: this.trouble, rate,
      jobs: this.jobs.map(({ id, name, size, status, phase, part, left: rest, speedNow, fps, error, auto, before, after, subs, replace, seen, reread, first, reader, type, finished, careful, sound, text, held }) => ({ type, finished, careful, sound: sound ?? 'all', text: text ?? 'mine', held, replace, seen, reread, first, old: Boolean(['ready', 'sent'].includes(status) && !reread && (reader ?? 1) < READER && subs?.some((s) => s.read)), texts: subs?.some((s) => s.pictures) ?? false, id, name, size, status, phase, part, left: rest, speedNow, fps, flow: this.flowOf(id), error, auto, ...(status === 'working' && before && { from: before }), copy: after?.size, hard: subs?.filter((s) => !s.checked).reduce((sum, s) => sum + (s.hard ?? 0), 0) || 0, checked: subs?.some((s) => s.checked) })),
    };
  }
  find(id, statuses = null) {
    const job = this.jobs.find((j) => j.id === id) ?? this.fromDisc(id);
    if (!job) throw new HttpError(404, 'It is no longer in the list');
    if (statuses && !statuses.includes(job.status)) throw new HttpError(409, 'There is no finished copy');
    return job;
  }
  // A title from a disc that was converted, seen as one from the list.
  fromDisc(id) {
    const item = this.queue.items.get(id);
    if (!item?.copy || !item.dest || this.queue.away(item)) return null;
    const base = item.dest.replace(/\.[^./]+$/, '');
    const { subs, compare } = item.copy;
    return { id, base, subs, compare, item, folder: this.queue.copyPath(item), status: item.status === 'done' ? 'sent' : item.status === 'sending' ? 'sending' : 'ready', root: item.part && posix.dirname(posix.dirname(item.part)), sent: sidecars(base, subs).map((f) => f.to) };
  }
  details(id) { const { folder, ...job } = this.find(id); return job; }
  libraries() { return this.settings.values.libraries.filter((l) => l.path); }
  // Only inside the libraries.
  allowed(path) {
    const clean = posix.normalize(String(path ?? ''));
    const library = this.libraries().find((l) => clean === l.path || clean.startsWith(l.path === '/' ? '/' : `${l.path}/`));
    if (!library) throw new HttpError(403, 'Choose something in one of the libraries');
    return { path: clean, library };
  }
  async withTarget(work) {
    const target = createTarget({ ...this.settings.values }, (hostKey) => { this.settings.values.hostKey = hostKey; this.settings.save(); });
    try { await this.queue.moveFolders(target); return await work(target); } finally { target.close(); }
  }
  // One that is being moved has no note yet.
  moving(o) { return this.swapping || this.jobs.some((j) => j.id === o.id && ['outbox', 'sending'].includes(j.status)); }
  // The notes in the libraries and the list here are made alike: another JellyMaker may have replaced, put back or deleted some.
  syncOriginals() {
    this.sharing ??= this.withTarget(async (target) => {
      for (const { path } of this.libraries()) await this.syncIn(target, path);
    }).then(() => { this.sharedAt = Date.now(); }, (e) => { if (!this.closing) console.error(`The list of originals could not be shared: ${e.message}`); })
      .finally(() => { this.sharing = null; this.shareAt = Date.now() + 600000; if (!this.closing) this.save(); });
    return this.sharing;
  }
  async syncIn(target, root) {
    const gone = (e) => { if (e.code === 'ENOENT' || e.code === 2) return { files: [] }; throw e; };
    const notes = new Map((await target.look(folderOf(root)).catch(gone)).files.filter((f) => isNote(f.name) && f.size < 1e6).map((f) => [f.name.slice(0, -5), f.size]));
    const todo = [...new Set([...notes.keys(), ...this.originals.filter((o) => o.root === root).map((o) => o.id)])];
    const one = async (id) => {
      const known = this.originals.find((o) => o.id === id);
      if (known && (known.root !== root || this.moving(known))) return;
      const size = notes.get(id);
      if (known?.note && known.note === size) return;
      if (size !== undefined && (!known || known.note)) {
        const found = fromNote(root, id, await readText(target, posix.join(folderOf(root), `${id}.json`), size));
        if (!found) return;
        if (known) { Object.assign(known, { files: found.files, copy: found.copy, note: size }); return; }
        if ((await target.size(found.kept)) === null) { await target.remove(notePath(found)); return; }
        if (this.closing || this.originals.some((o) => o.id === id)) return;
        this.originals.push({ ...found, note: size });
        if (!found.files.includes(found.path)) this.queue.forget(found.path); // the video has another name now
        return;
      }
      if ((await target.size(known.kept)) === null) {
        if (!known.note || !this.originals.includes(known) || this.moving(known)) return;
        // It was put back or deleted from another JellyMaker.
        const back = (await target.size(known.path)) === known.size;
        this.originals = this.originals.filter((o) => o !== known);
        const job = back && this.jobs.find((j) => j.id === id && j.status === 'sent' && !j.reread);
        if (job) { this.jobs = this.jobs.filter((j) => j !== job); await fs.rm(job.folder, { recursive: true, force: true }); }
        return;
      }
      if (this.closing || this.moving(known) || !this.originals.includes(known)) return;
      const text = Buffer.from(toNote(known));
      const file = await target.open(notePath(known), false);
      try { await file.write(text, 0); } finally { await file.close(); }
      known.note = text.length;
    };
    await Promise.all(Array.from({ length: 6 }, async () => { while (todo.length && !this.closing) await one(todo.shift()); }));
  }
  // It has been changed here, so its note is written again.
  noteAgain(o) { o.note = null; this.shareAt = 0; }
  // For the page. What is known here is shown when the library cannot be reached at once.
  async listOriginals() {
    await Promise.race([this.syncOriginals(), new Promise((resolve) => { setTimeout(resolve, 8000).unref(); })]);
    return this.originals;
  }
  async list(path) {
    if (!path) return { path: null, dirs: this.libraries().map((l) => ({ name: l.name, path: l.path })), files: [] };
    const { path: at, library } = this.allowed(path);
    const { dirs, files } = await this.withTarget((t) => t.look(at));
    const order = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
    return {
      path: at, library: library.name, root: library.path,
      dirs: dirs.filter((n) => !n.startsWith('.') && !n.endsWith('.trickplay')).map((name) => ({ name, path: posix.join(at, name) })).sort(order),
      files: this.films(at, files).sort(order),
    };
  }
  // The films in a folder, without the copies, and whether they have one.
  films(dir, files) {
    const names = new Set(files.map((f) => f.name));
    const active = new Set(this.jobs.filter((j) => !['failed', 'sent'].includes(j.status)).map((j) => j.path));
    const copies = new Set(this.originals.map((o) => o.files[0]));
    return files.filter((f) => !f.name.startsWith('.') && kindOf(f.name) === 'video' && !isCopy(f.name))
      .map((f) => ({ ...f, path: posix.join(dir, f.name), copy: names.has(`${copyName(f.name)}.mp4`) || copies.has(posix.join(dir, f.name)), listed: active.has(posix.join(dir, f.name)) }));
  }
  // Each title in a library with its files, and whether they play in a browser as they are. Jellyfin knows what is inside them. When
  // it cannot be asked, the folders are looked through instead, and the type of the file tells. Kept for a while.
  async overview(path, fresh) {
    const { path: root, library } = this.allowed(path);
    if (root !== library.path) throw new HttpError(400, 'Choose a library');
    if (Date.now() - this.sharedAt > 60000) this.syncOriginals();
    let known = this.seen.get(root);
    if (!known || fresh || known.at <= (this.queue.changedAt ?? 0) || Date.now() - known.at > 600000) {
      const at = Date.now();
      const { jellyfinUrl, jellyfinKey } = this.settings.values;
      let why = jellyfinUrl && jellyfinKey ? null : 'off';
      let titles;
      if (!why) try { titles = await this.askJellyfin(library); } catch (e) { why = e.message; console.log(`The library ${library.name} was read without Jellyfin: ${e.message}`); }
      known = { at, why, titles: titles ?? await this.lookThrough(root) };
      this.seen.set(root, known);
    }
    // What has been made here is known before Jellyfin has looked again.
    const listed = new Set(this.jobs.filter((j) => !['failed', 'sent'].includes(j.status)).map((j) => j.path));
    const made = new Set([...this.jobs.filter((j) => j.status === 'sent').map((j) => j.path), ...this.originals.map((o) => o.path)]);
    return { why: known.why, titles: known.titles.map((x) => ({ ...x, files: x.files.map((f) => ({ ...f, ...(made.has(f.path) && { state: 'plays', why: '' }), listed: listed.has(f.path) })) })) };
  }
  async askJellyfin(library) {
    const items = await readLibrary(this.settings.values, library);
    const titles = new Map();
    // A copy that is an episode of its own in Jellyfin belongs to the one it was made from.
    const copies = new Set(items.flatMap((i) => i.sources).filter((s) => isCopy(s.path)).map((s) => s.path.replace(/\.[^.]+$/, '')));
    for (const { own, sources, title, season, episode, label } of items) {
      const mine = sources.filter((s) => !isCopy(s.path) && kindOf(s.path) === 'video');
      const main = mine.find((s) => s.path === own) ?? mine[0];
      if (!main) continue;
      const copied = sources.some((s) => s.state === 'plays') || copies.has(posix.join(posix.dirname(main.path), copyName(posix.basename(main.path))));
      const guess = PLAYABLE.test(main.path) ? 'plays' : 'convert'; // one that Jellyfin has not looked inside yet
      if (!titles.has(title.id)) titles.set(title.id, { ...title, files: [] });
      titles.get(title.id).files.push({ path: main.path, size: main.size, label, season, episode, state: copied ? 'plays' : main.state ?? guess, why: copied ? '' : main.why ?? '', large: !copied && Boolean(main.large) });
    }
    // The paths are translated, so a few of them are tried.
    const files = [...titles.values()].flatMap((x) => x.files);
    const some = [0, 0.5, 1].map((n) => files[Math.round(n * (files.length - 1))]).filter(Boolean);
    if (some.length && !(await this.withTarget((t) => Promise.all(some.map((f) => t.size(f.path).catch(() => null))))).some((s) => s !== null)) throw new Error('The files are not where Jellyfin says');
    return [...titles.values()];
  }
  async lookThrough(root) {
    const titles = new Map();
    await this.withTarget(async (target) => {
      const todo = [{ path: root, title: null, depth: 0 }];
      let busy = 0;
      const work = async () => {
        while (todo.length || busy) {
          const next = todo.shift();
          if (!next) { await new Promise((resolve) => { setTimeout(resolve, 5); }); continue; }
          busy++;
          try {
            const { dirs, files } = await target.look(next.path);
            for (const f of this.films(next.path, files)) {
              const t = next.title ?? { id: f.path, name: f.name.replace(/\.[^.]+$/, ''), files: [] };
              titles.set(t.id, t);
              const [, season, episode] = /\bS(\d+)E(\d+)/i.exec(f.name) ?? [];
              t.files.push({ path: f.path, size: f.size, label: f.name.replace(/\.[^.]+$/, ''), season: season ? Number(season) : null, episode: episode ? Number(episode) : null, state: f.copy || PLAYABLE.test(f.name) ? 'plays' : 'convert', why: '', large: false });
            }
            if (next.depth < 4) for (const n of dirs) if (!n.startsWith('.') && !n.endsWith('.trickplay') && !Object.hasOwn(EXTRAS, n.toLowerCase())) { const path = posix.join(next.path, n); todo.push({ path, title: next.title ?? { id: path, name: n.replace(/ \[\w+id-\w+\]$/, ''), files: [] }, depth: next.depth + 1 }); }
          } finally { busy--; }
        }
      };
      await Promise.all(Array.from({ length: 6 }, work));
    });
    return [...titles.values()];
  }
  // Every film in the files and folders that were ticked.
  async expand(paths) {
    const start = (Array.isArray(paths) ? paths : []).slice(0, 5000).map((p) => this.allowed(p).path);
    const found = new Map();
    let have = 0;
    let missing = 0;
    await this.withTarget(async (target) => {
      const looks = new Map();
      const look = (dir) => { if (!looks.has(dir)) looks.set(dir, target.look(dir)); return looks.get(dir); };
      const take = (f) => { if (f.copy || f.listed) have += found.has(f.path) ? 0 : 1; else found.set(f.path, f); };
      const todo = start.map((path) => ({ path, depth: 0 }));
      const work = async () => {
        for (let next; (next = todo.shift());) {
          const { path, depth } = next;
          if (depth === 0 && kindOf(path) === 'video') {
            const dir = posix.dirname(path);
            const there = await look(dir).catch((e) => { if (e.code === 'ENOENT' || e.code === 2) return null; throw e; });
            const file = there && this.films(dir, there.files).find((f) => f.path === path);
            if (file) take(file); else missing++;
            continue;
          }
          const { dirs, files } = await look(path);
          // In a whole folder, those that most likely play already are left out. They can still be ticked one by one.
          for (const f of this.films(path, files)) take(PLAYABLE.test(f.name) ? { ...f, copy: true } : f);
          if (depth < 4) todo.push(...dirs.filter((n) => !n.startsWith('.') && !n.endsWith('.trickplay') && !Object.hasOwn(EXTRAS, n.toLowerCase())).map((n) => ({ path: posix.join(path, n), depth: depth + 1 })));
        }
      };
      // Several at a time. One that finds more folders goes on with them itself.
      await Promise.all(Array.from({ length: 6 }, work));
    });
    return { files: [...found.values()].sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true })), have, missing };
  }

  add({ files, auto, replace }) {
    const usual = this.settings.values;
    const active = new Set(this.jobs.filter((j) => !['failed', 'sent'].includes(j.status)).map((j) => j.path));
    const fresh = (Array.isArray(files) ? files : []).slice(0, 5000).map((f) => ({ ...this.allowed(f?.path), size: Number(f?.size) || 0, quick: Boolean(f?.quick), auto: Boolean(f?.auto ?? auto), replace: Boolean(f?.replace ?? replace), careful: Boolean(f?.careful), sound: f?.sound ?? usual.keepAudio, text: f?.text ?? usual.keepSubs }))
      .filter(({ path }) => kindOf(path) === 'video' && !isCopy(path) && !active.has(path) && active.add(path));
    if (!fresh.length) throw new HttpError(400, 'Choose at least one film that is not in the list already');
    const paths = new Set(fresh.map((f) => f.path));
    this.jobs = this.jobs.filter((j) => !(j.status === 'failed' && paths.has(j.path)));
    for (const { path, library, size, quick, auto: send, replace: swap, careful, sound, text } of fresh) {
      this.jobs.push({ id: randomUUID().slice(0, 8), path, root: library.path, type: library.type, name: posix.basename(path), size, ...(quick && { quick }), auto: send, replace: swap, careful, sound: sound === 'mine' ? 'mine' : 'all', text: text === 'all' ? 'all' : 'mine', status: 'waiting', phase: null, part: 0, notes: [] });
    }
    this.go();
  }
  // Something has changed, so what could not be done before may be possible now.
  go() { this.retryAt = 0; this.save(); this.pump(); }
  // Nothing more is converted, fetched or sent, whether it comes from a disc or from the library. What has begun is finished.
  pause(on) { this.paused = Boolean(on); this.go(); this.queue.kick(); }
  // Converting goes on while the next film is fetched and the one before it is sent. Only one file is moved at a time, since they
  // would only slow each other down, and only one is fetched ahead, for the sake of the space.
  pump() {
    if (this.closing) return;
    const now = Date.now();
    if (now >= this.shareAt && !this.sharing && this.libraries().length && (!this.sharedAt || this.originals.some((o) => !o.note && !this.moving(o)))) this.syncOriginals();
    const out = !this.sending && !this.paused && this.jobs.find((j) => j.status === 'outbox' && (j.again ?? 0) <= now);
    if (out) this.sending = this.turn(() => (out.status === 'outbox' && this.jobs.includes(out) && !this.paused ? this.send(out) : null)).catch((e) => console.error(e)).finally(() => { this.sending = null; this.save(); this.pump(); });
    while (this.busy < this.atOnce && this.startOne(now));
    if (this.atOnce === 2 && !this.gain && !this.measuring && this.encoders.size === 2) this.measure().catch((e) => console.error(e));
    const go = !this.paused && now >= this.retryAt;
    const next = go && !this.local && !this.fetching && !this.jobs.some((j) => j.status === 'fetched') && this.jobs.find((j) => j.status === 'waiting');
    if (next) {
      this.fetching = this.turn(() => (next.status === 'waiting' && this.jobs.includes(next) && !this.paused ? this.fetch(next) : null)).catch((e) => { console.error(e); this.later(e.message); })
        .finally(() => { this.fetching = null; this.save(); this.pump(); });
    }
    if (!this.working && !this.jobs.some((j) => ['waiting', 'fetched'].includes(j.status) || j.reread)) this.trouble = null;
  }
  // Those that use the processor. Files that are on their way, or wait for the others, do not.
  get busy() { return this.running.size - this.jobs.filter((j) => j.reread === 'working' && ['turn', 'fetching', 'fetched'].includes(j.phase)).length; }
  // Do two at a time get more done than one? Each is stopped for a while, so that the other is alone, and the same films are
  // compared with themselves. Both are measured twice, since some scenes take longer than others.
  async measure() {
    this.measuring = true;
    const two = [...this.encoders.values()];
    const same = () => !this.closing && this.encoders.size === 2 && two.every((e) => this.encoders.get(e.job) === e);
    const sleep = (s) => new Promise((resolve) => { setTimeout(resolve, s * 1000).unref(); });
    const hold = (e, on) => e.child.kill(on ? 'SIGSTOP' : 'SIGCONT');
    // How far each of them gets in a second.
    const speed = async (alone) => {
      two.forEach((e) => hold(e, alone && e !== alone));
      await sleep(this.test / 9);
      const [from, before] = [Date.now(), two.map((e) => e.done)];
      await sleep(this.test);
      return two.map((e, n) => (e.done - before[n]) / (Date.now() - from));
    };
    try {
      await sleep(this.test / 3);
      const rounds = [];
      for (const alone of [null, two[0], two[1], null]) { if (!same()) return; rounds.push(await speed(alone)); }
      if (!same()) return;
      const [a, b, c, d] = rounds;
      const times = (a[0] + d[0]) / 2 / b[0] + (a[1] + d[1]) / 2 / c[1];
      if (!Number.isFinite(times) || times <= 0) return;
      this.gain = { times: Math.round(times * 100) / 100, machine: MACHINE };
      if (times < WORTH) this.atOnce = 1;
      console.log(`Two at a time get ${this.gain.times} times as much done as one. From now on: ${this.atOnce} at a time`);
      this.save();
    } finally { two.forEach((e) => hold(e, false)); this.measuring = false; }
  }
  get local() { return this.settings.values.storage === 'local'; }
  // Titles from discs go first, and then subtitles to be read again, which is quick.
  startOne(now) {
    if (this.paused) return false;
    const item = now >= this.itemRetryAt && this.queue.nextCopy(this.running);
    if (item) {
      this.discs.set(item.id, item);
      return this.start(item.id, () => this.convertItem(item).finally(() => this.discs.delete(item.id)), () => { this.itemRetryAt = Date.now() + 30000; });
    }
    const free = this.jobs.filter((j) => !this.running.has(j.id));
    const late = (e) => this.later(e.message);
    const ahead = this.jobs.filter((j) => j.reread === 'working');
    if (ahead.some((j) => j.phase === 'fetched')) return false; // it goes on by itself
    if (now >= this.retryAt && !ahead.some((j) => ['turn', 'fetching'].includes(j.phase))) {
      const reads = free.filter((j) => j.reread === 'waiting' && ['ready', 'sent'].includes(j.status));
      const again = reads.find((j) => j.first) ?? reads[0];
      if (again) return this.start(again.id, () => this.readAgain(again), late);
    }
    const fetched = free.find((j) => j.status === 'fetched');
    if (fetched) return this.start(fetched.id, () => this.work(fetched), late);
    const next = this.local && now >= this.retryAt && free.find((j) => j.status === 'waiting');
    return next ? this.start(next.id, async () => { await this.fetch(next); if (next.status === 'fetched') await this.work(next); }, late) : false;
  }
  start(id, work, failed) {
    this.running.set(id, work().catch((e) => { console.error(e); failed(e); }).finally(() => { this.running.delete(id); this.save(); this.pump(); }));
    return true;
  }
  // Waits until no other file is being moved.
  async turn(work, signal) {
    const before = this.line;
    let done;
    this.line = new Promise((resolve) => { done = resolve; });
    try {
      await (signal ? Promise.race([before, new Promise((_, reject) => { if (signal.aborted) reject(signal.reason); signal.addEventListener('abort', () => reject(signal.reason), { once: true }); })]) : before);
      return this.closing ? null : await work();
    } finally { before.then(done); }
  }
  // The space that those on their way will still take.
  reserved(but) {
    return this.jobs.filter((j) => j !== but && (['working', 'fetched'].includes(j.status) || j.reread === 'working')).reduce((sum, j) => sum + j.size * (j.phase === 'fetching' && !this.local ? 2 - j.part : 1), 0);
  }
  async convertItem(item) {
    const { queue } = this;
    const source = queue.stagePath(item);
    const wait = (message) => { item.copyWait = message; this.itemRetryAt = Date.now() + 30000; queue.dirty = true; };
    let space;
    try { space = await fs.statfs(queue.folderOf(item)); } catch (e) { return wait(e.message); }
    const others = [...this.discs.values()].filter((i) => i !== item).reduce((sum, i) => sum + i.size, 0);
    if (space.bavail * space.bsize - RESERVE - others < item.size) return wait('There is not enough space to convert it. It goes on when there is');
    if ((item.copyTries = (item.copyTries ?? 0) + 1) > 3) return queue.copyFailed(item, 'It was interrupted several times');
    const abort = new AbortController();
    this.aborts.set(item.id, abort);
    // What is shown while it goes on. The rest is only needed here.
    const job = item.copying = { phase: 'reading', part: 0, left: null, speedNow: null, fps: null };
    const work = { path: source, here: true, name: item.rel, size: item.size, folder: queue.copyPath(item), notes: [], started: Date.now() };
    const both = new Proxy(work, { set(o, key, value) { o[key] = value; if (Object.hasOwn(job, key)) job[key] = value; return true; } });
    queue.save();
    try {
      await fs.rm(work.folder, { recursive: true, force: true });
      await this.make(both, abort.signal);
      abort.signal.throwIfAborted();
      await fs.rename(join(work.folder, 'copy.mp4'), source);
      delete item.copying;
      await queue.copyDone(item, { subs: work.subs, missed: work.missed, notes: work.notes, compare: work.compare, before: work.before, after: work.after, took: work.took });
    } catch (e) {
      delete item.copying;
      await fs.rm(work.folder, { recursive: true, force: true }).catch(() => {});
      if (abort.signal.aborted) item.copyTries--; // cancelled, or the program is stopping
      else { console.log(`Convert ${work.name}: ${e.message}`); queue.copyFailed(item, e.message); }
    } finally { this.aborts.delete(item.id); }
    return null;
  }
  // The server or a disk is away, or there is no space. The films wait.
  later(message) { this.trouble = message; this.retryAt = Date.now() + 30000; }
  // Gets a film ready to be converted. When the library is on this machine, there is nothing to move.
  async fetch(job) {
    const { local } = this;
    let size;
    let copy;
    let room;
    try {
      const to = `${posix.join(posix.dirname(job.path), job.replace ? job.name.replace(/\.[^.]+$/, '') : copyName(job.name))}.mp4`;
      [size, copy] = await this.withTarget(async (t) => [await t.size(job.path), to === job.path ? null : await t.size(to)]);
      room = await this.queue.room();
    } catch (e) { return this.later(e.message); }
    if (!this.jobs.includes(job) || this.closing) return null;
    if (size === null || copy !== null) return this.fail(job, new Error(size === null ? 'The file is no longer there' : 'There is already a copy next to it'));
    const others = this.reserved(job);
    if (room.free - RESERVE - others < size * (local ? 1 : 2)) {
      if (others) { this.retryAt = Date.now() + 30000; return null; } // there is more when they are done
      return this.later(this.jobs.some((j) => j.status === 'ready') ? 'There is not enough space. Put the finished copies in your library, or delete them' : 'There is not enough space on this machine. Deleting local copies may help');
    }
    this.trouble = null;
    this.sweep(room.folder);
    const abort = new AbortController();
    const { signal } = abort;
    this.aborts.set(job.id, abort);
    Object.assign(job, { size, disk: room.disk, folder: join(room.folder, `reformat-${job.id}`), status: 'working', phase: 'fetching', part: 0, notes: [], error: null, fetched: !local });
    this.save();
    try {
      await fs.mkdir(job.folder, { recursive: true });
      const from = Date.now();
      if (!local) await this.stream('get', job.id, size, (tell) => this.withTarget((t) => fetchFile(t, job.path, join(job.folder, 'original'), { size, signal, onProgress: (n) => { tell(n); this.progress(job, from, n / size); } })));
      signal.throwIfAborted();
      this.back(job, 'fetched');
    } catch (e) {
      await fs.rm(job.folder, { recursive: true, force: true }).catch(() => {});
      if (signal.aborted) this.back(job, 'waiting'); // stopping the program. One that was cancelled is out of the list
      else if ((job.misses = (job.misses ?? 0) + 1) < 5) { this.back(job, 'waiting'); this.later(e.message); } else this.fail(job, e);
    } finally { this.aborts.delete(job.id); }
    return null;
  }
  async work(job) {
    const abort = new AbortController();
    this.aborts.set(job.id, abort);
    Object.assign(job, { status: 'working', phase: 'reading', part: 0, started: Date.now() });
    this.save();
    try {
      // It may have been fetched long ago, before a restart.
      if (job.fetched && (await fs.stat(join(job.folder, 'original')).catch(() => null))?.size !== job.size) { this.back(job, 'waiting'); return; }
      await this.make(job, abort.signal);
    } catch (e) {
      await fs.rm(job.folder, { recursive: true, force: true }).catch(() => {});
      if (abort.signal.aborted) this.back(job, 'waiting'); else this.fail(job, e);
    } finally { this.aborts.delete(job.id); }
  }
  fail(job, e) {
    this.back(job, 'failed');
    job.error = e.message;
    console.log(`Convert ${job.name}: ${job.error}`);
  }
  step(job, phase) { Object.assign(job, { phase, part: 0, speedNow: null, fps: null, left: null }); }
  // Runs a transfer, and keeps an eye on how fast it goes.
  async stream(way, id, total, run) {
    const stream = { way, total, speed: new Speed(0) };
    const from = Date.now();
    this.streams.set(id, stream);
    try {
      const result = await run((n) => stream.speed.add(n));
      const spent = (Date.now() - from) / 1000;
      if (spent > 0.5) this.moved[way] = Math.round(stream.speed.latest / spent);
      return result;
    } finally { if (this.streams.get(id) === stream) this.streams.delete(id); }
  }
  flowOf(id) {
    const stream = this.streams.get(id);
    if (!stream) return null;
    const { total, speed } = stream;
    const rate = speed.value();
    return { moved: speed.latest, total, rate, left: rate ? Math.round((total - speed.latest) / rate) : null };
  }
  progress(job, from, part, extra) {
    job.part = Math.min(1, part);
    const spent = (Date.now() - from) / 1000;
    job.left = spent > 5 && part > 0.005 ? Math.round(spent / part * (1 - part)) : null;
    Object.assign(job, extra);
  }

  async make(job, signal) {
    await fs.mkdir(job.folder, { recursive: true });
    const source = job.fetched ? join(job.folder, 'original') : job.path;
    this.step(job, 'reading');
    const info = await probe(source, signal);
    if (/\.(mp4|m4v)$/i.test(job.name) && plan(info).keep && info.audio.every((a) => PLAYS.includes(a.codec))) throw new Error('Browsers can play this file already');
    job.before = this.brief(info);
    if (!job.here && job.sound === 'mine') info.audio = await this.mySound(job, info.audio);
    job.reader = READER;
    job.subs = await this.subtitles(job, info, source, signal);

    this.step(job, 'checking');
    const whole = plan(info).keep || await isWhole(source, info, signal);
    const crf = plan(info).keep ? CRF : await pickCrf(source, info, whole, signal, (part) => { job.part = part; });
    if (crf > CRF) job.notes.push('The picture has a lot of grain, which takes much space. It was compressed a little more, so that the file does not grow');
    this.step(job, 'converting');
    const { args, keep } = plan(info, whole, crf);
    const result = join(job.folder, 'copy.mp4');
    await this.convert(job, info, ['-i', source, ...args, result], signal);
    const after = await probe(result, signal);
    if (!(Math.abs(after.seconds - info.seconds) <= 2) || after.audio.length !== info.audio.length) throw new Error(`The copy does not match the original: ${Math.round(after.seconds)} s and ${after.audio.length} audio tracks, not ${Math.round(info.seconds)} s and ${info.audio.length}`);
    job.after = this.brief(after);
    job.kept = keep;
    if (keep) job.notes.push('The video could be played already, so it was copied without any change');
    // To see the difference afterwards. The copy is just as good without it.
    job.compare = [];
    if (!keep && after.video.width <= 1920) {
      this.step(job, 'comparing');
      job.compare = await compareClips({ source, copy: result, folder: job.folder, filter: picture(whole), seconds: after.seconds, rate: after.video.rate, signal, onProgress: (part) => { job.part = part; } })
        .catch((e) => { if (signal.aborted) throw e; console.log(`No comparison for ${job.name}: ${e.message}`); return []; });
    }
    if (source !== job.path) await fs.rm(source, { force: true });
    this.settle(job);
    Object.assign(job, { phase: null, part: 1, left: null, took: Math.round((Date.now() - job.started) / 1000), atOnce: this.atOnce });
    console.log(`Convert ${job.name}: ${(job.size / 1e9).toFixed(1)} GB became ${(job.after.size / 1e9).toFixed(1)} GB in ${Math.round(job.took / 60)} min`);
  }
  // Sent by itself, or waits for the user.
  settle(job) {
    job.held = Boolean(job.auto && job.careful && doubtful(job));
    job.status = job.auto && !job.held ? 'outbox' : 'ready';
  }
  // The user's languages and the original one. Nothing is left out when it is not known which that is.
  async mySound(job, audio) {
    const mine = languageList(this.settings.values.audioLangs);
    const others = audio.filter((a) => a.lang && !mine.includes(a.lang));
    if (!mine.length || !others.length) return audio;
    const original = await this.originalLang(job).catch(() => null);
    if (!original) { job.notes.push('All audio was kept, as it is not known which language the film was made in'); return audio; }
    const kept = audio.filter((a) => !others.includes(a) || a.lang === original);
    return kept.length ? kept : audio;
  }
  // From TMDB, by the number in the name of the folder or file, or by the title and year.
  async originalLang({ path, root, type }) {
    const parts = posix.relative(root, path).split('/').reverse();
    const ids = parts.map((p) => /\[(imdb|tmdb)(?:id)?[-=](\w+)\]/i.exec(p)).find(Boolean);
    const named = (type === 'tv' ? [parts.at(-1)] : parts).map((p) => /^(.+?) \((\d{4})\)/.exec(p)).find(Boolean);
    const key = ids?.[0] ?? named?.[0];
    if (!key) return null;
    this.madeIn ??= new Map();
    if (!this.madeIn.has(key)) {
      const { tmdb } = this.queue;
      const found = !ids ? await tmdb.guess({ type, title: named[1], year: Number(named[2]) }).then((g) => (g.certain ? g.match : null))
        : ids[1].toLowerCase() === 'imdb' ? (await tmdb.search(ids[2], type))[0] : await tmdb.details(type, ids[2]);
      this.madeIn.set(key, found?.originalLang ? language(found.originalLang) : null);
    }
    return this.madeIn.get(key);
  }
  brief(i) { return { size: i.size, seconds: Math.round(i.seconds), video: i.video.codec, width: Math.round(i.video.width * i.video.wide), height: i.video.height, audio: i.audio.map(({ codec, channels, lang }) => ({ codec, channels, lang })), subs: i.subs.map(({ codec, lang }) => ({ codec, lang })) }; }

  convert(job, info, args, signal) {
    const from = Date.now();
    return new Promise((resolve, reject) => {
      let message = '';
      let rest = '';
      const pace = new Pace();
      const child = spawn('nice', ['-n', '15', 'ffmpeg', '-v', 'error', '-nostdin', '-y', '-progress', 'pipe:1', ...args], { stdio: ['ignore', 'pipe', 'pipe'], signal, killSignal: 'SIGKILL' });
      const encoder = { child, job, done: 0 };
      this.encoders.set(job, encoder);
      child.stderr.setEncoding('utf8').on('data', (d) => { message = (message + d).slice(-600); });
      child.stdout.setEncoding('utf8').on('data', (d) => {
        const lines = (rest + d).split('\n');
        rest = lines.pop();
        const values = Object.fromEntries(lines.map((l) => l.split('=')));
        const done = Number(values.out_time_us ?? values.out_time_ms) / 1e6;
        if (done > 0) encoder.done = done;
        if (!(done > 0 && info.seconds)) return;
        // ffmpeg tells the speed since the start. What it is now is another thing when a second film has come or gone.
        if (this.measuring) pace.clear();
        const now = pace.add(Date.now(), done);
        const speedNow = now ?? (Number.parseFloat(values.speed) || null);
        const fps = speedNow && Number(values.frame) > 0 ? Math.round(speedNow * values.frame / done) : null;
        this.progress(job, from, done / info.seconds, now ? { fps, speedNow, left: Math.round(Math.max(0, info.seconds - done) / now) } : { fps, speedNow });
      });
      child.on('error', reject);
      child.on('close', (code) => this.encoders.delete(job) && (code === 0 ? resolve() : reject(new Error(message.trim().split('\n').at(-1) || `ffmpeg stopped with ${code}`))));
    });
  }

  // The subtitles in the user's languages, or all of them when none of those are there, as files of text.
  async subtitles(job, info, source, signal) {
    const mine = languageList(this.settings.values.subLangs);
    // On a disc, the user has chosen already. Those without a language may be the right ones.
    const wanted = !job.here && job.text !== 'all' && info.subs.some((s) => mine.includes(s.lang)) ? info.subs.filter((s) => !s.lang || mine.includes(s.lang)) : info.subs;
    job.missed = false;
    if (!wanted.length) return [];
    const models = await readable();
    const pictures = wanted.filter((s) => s.codec === 'dvd_subtitle' && models.includes(s.lang));
    const done = [];
    const texts = [];
    const keep = async (s, srt, { ass, list, ...more }, from) => {
      if (!srt.trim()) return;
      // The same subtitles once more are left out. The one that was easiest to read is kept, in the place of the first.
      const said = fromSrt(srt);
      const twin = done.findIndex((d, n) => d.lang === s.lang && sameText(texts[n], said));
      const at = twin < 0 ? done.length : twin;
      if (twin >= 0) {
        const old = done[twin];
        job.notes.push(`${old.lang ? LANGUAGE.of(old.lang) : 'Subtitles in an unknown language'}: the same subtitles were there twice, so one of them was left out`);
        if (job.here) more.on = old.on ||= s.on;
        more.forced = old.forced &&= s.forced;
        if ((more.unsure ?? 0) >= (old.unsure ?? 0)) return;
        for (const n of await fs.readdir(job.folder)) if (n.startsWith(`sub-${at}.`) || n.startsWith(`hard-${at}-`)) await fs.rm(join(job.folder, n));
      }
      if (from) { // the pictures, so that the user can look at any of them
        for (const x of ['idx', 'sub']) await fs.rename(`${from}.${x}`, join(job.folder, `sub-${at}.${x}`));
        Object.assign(more, { pictures: true, wide: info.video.wide });
      }
      if (list) { // kept until the copy is sent, so that the user can correct them
        const lines = [];
        for (const [n, { picture, ...line }] of list.entries()) {
          if (picture) await fs.writeFile(join(job.folder, `hard-${at}-${n}.png`), picture);
          lines.push({ ...line, hard: Boolean(picture) });
        }
        writeJson(join(job.folder, `sub-${at}.json`), lines);
        more.hard = more.unsure;
      }
      const file = `sub-${at}.srt`;
      await fs.writeFile(join(job.folder, file), srt);
      const placed = ass ? `sub-${at}.ass` : null;
      if (placed) await fs.writeFile(join(job.folder, placed), ass);
      done[at] = { file, placed, lang: s.lang, forced: s.forced, ...(job.here && { on: s.on }), ...more };
      texts[at] = said;
    };
    for (const s of wanted) if (TEXT.has(s.codec)) {
      const out = join(job.folder, 'text.srt');
      await run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', source, '-map', `0:${s.index}`, '-f', 'srt', out], signal);
      await keep(s, await fs.readFile(out, 'utf8'), { read: false });
      await fs.rm(out, { force: true });
    }
    if (pictures.length) {
      // Works for MKV files, which is what a DVD is ripped to. The numbers are the same as in ffmpeg.
      const base = (s) => join(job.folder, `picture-${s.index}`);
      try {
        await run('mkvextract', [source, 'tracks', ...pictures.map((s) => `${s.index}:${base(s)}.sub`)], signal, 1);
        this.step(job, 'subtitles');
        const from = Date.now();
        for (const [n, s] of pictures.entries()) {
          const { srt, ass, list, count, unsure, top, way } = await readSubtitles(base(s), s.lang, join(job.folder, 'ocr'), { wide: info.video.wide, signal, onProgress: (p) => this.progress(job, from, (n + p) / pictures.length) });
          await keep(s, srt, { read: true, ass, list, count, unsure, top, way }, base(s));
        }
      } catch (e) { if (signal.aborted) throw e; job.notes.push(`The subtitles could not be read: ${e.message}`); job.missed = true; }
      await Promise.all([fs.rm(join(job.folder, 'ocr'), { recursive: true, force: true }), ...pictures.flatMap((s) => ['idx', 'sub'].map((x) => fs.rm(`${base(s)}.${x}`, { force: true })))]);
    }
    const left = wanted.filter((s) => !TEXT.has(s.codec) && !pictures.includes(s));
    if (left.some((s) => mine.includes(s.lang))) job.missed = true;
    if (left.length) job.notes.push(!models.length ? 'The subtitles are pictures, and the program that reads them is not installed. Update JellyMaker under Settings, System' : `Subtitles that could not be made into text: ${left.map((s) => s.lang ?? 'unknown language').join(', ')}`);
    return done;
  }

  // The subtitles of one copy, or of all that were made before the program learned to read better. Only they are made again, not the video.
  reread(id) {
    // One that waits already is moved to the front.
    const waits = id && this.jobs.find((j) => j.id === id && j.reread === 'waiting');
    if (waits) {
      for (const j of this.jobs) delete j.first;
      waits.first = true;
      this.go();
      return;
    }
    const old = new Set(id ? [this.find(id, ['ready', 'sent'])].filter((j) => !j.item && !j.reread && j.subs.some((s) => s.read)).map((j) => j.id) : this.state().jobs.filter((j) => j.old).map((j) => j.id));
    if (!old.size) throw new HttpError(409, 'There is nothing to read again');
    for (const job of this.jobs) if (old.has(job.id)) Object.assign(job, { reread: 'waiting', error: null, misses: 0 });
    this.go();
  }
  async readAgain(job) {
    const path = this.originals.find((o) => o.id === job.id)?.kept ?? job.path;
    const { local } = this;
    const stop = (message) => { Object.assign(job, { reread: null, phase: null, left: null, error: `The subtitles could not be read again: ${message}` }); };
    let size;
    let room;
    try { [size, room] = [await this.withTarget((t) => t.size(path)), await this.queue.room()]; } catch (e) { return this.later(e.message); }
    if (!this.jobs.includes(job) || this.closing) return null;
    if (size !== job.size) return stop(size === null ? 'the original is gone' : 'the original is not the same file any more');
    if (!local && room.free - RESERVE - this.reserved(job) < size) return this.later('There is not enough space on this machine. Deleting local copies may help');
    this.trouble = null;
    const abort = new AbortController();
    const { signal } = abort;
    this.aborts.set(job.id, abort);
    const made = join(room.folder, `reformat-${job.id}`, 'again');
    const work = new Proxy({ path, name: job.name, size, text: job.text, folder: made, notes: [] }, { set(o, key, value) { o[key] = value; if (['phase', 'part', 'left'].includes(key)) job[key] = value; return true; } });
    job.reread = 'working';
    delete job.first;
    this.step(work, local ? 'reading' : 'turn');
    try {
      await fs.rm(made, { recursive: true, force: true });
      await fs.mkdir(made, { recursive: true });
      const source = local ? path : join(made, 'original');
      if (!local) {
        await this.turn(() => {
          this.step(work, 'fetching');
          const from = Date.now();
          return this.stream('get', job.id, size, (tell) => this.withTarget((t) => fetchFile(t, path, source, { size, signal, onProgress: (n) => { tell(n); this.progress(work, from, n / size); } })));
        }, signal);
        this.step(work, 'fetched');
        while (this.busy >= this.atOnce && !signal.aborted) await new Promise((resolve) => { setTimeout(resolve, 300); });
      }
      signal.throwIfAborted();
      this.step(work, 'reading');
      work.subs = await this.subtitles(work, await probe(source, signal), source, signal);
      if (!local) await fs.rm(source, { force: true });
      const failed = work.notes.find((n) => n.startsWith('The subtitles'));
      if (failed || !work.subs.length) throw Object.assign(new Error(failed ?? 'there were none'), { final: true });
      await this.keepCorrections(job, work);
      signal.throwIfAborted();
      await this.newText(job, work);
      job.disk = room.disk;
      Object.assign(job, { reread: null, reader: READER, phase: null, left: null, error: null });
      console.log(`Read the subtitles of ${job.name} again`);
    } catch (e) {
      Object.assign(job, { phase: null, left: null });
      if (signal.aborted) job.reread = this.closing ? 'waiting' : null;
      else if (!e.final && (job.misses = (job.misses ?? 0) + 1) < 5) { job.reread = 'waiting'; this.later(e.message); } else stop(e.message);
    } finally {
      this.aborts.delete(job.id);
      await fs.rm(made, { recursive: true, force: true }).catch(() => {});
    }
    return null;
  }
  // What the user has corrected stays as it is.
  async keepCorrections(job, work) {
    // The same one is not always in the same place, as one that was there twice may be gone.
    const left = job.subs.map((s, n) => ({ s, before: readJson(join(job.folder, `sub-${n}.json`), []) }));
    for (const [n, s] of work.subs.entries()) {
      const lines = readJson(join(work.folder, `sub-${n}.json`), []);
      const fits = left.filter((o) => o.s.lang === s.lang && o.before.length === lines.length && o.before.every((l, k) => Math.abs(l.from - lines[k].from) < 1000));
      const changed = ({ s: old, before: list }) => list.some((l) => l.edited || (old.checked && l.hard));
      const found = fits.find(changed);
      if (!found) continue;
      left.splice(left.indexOf(found), 1);
      const { s: old, before } = found;
      const mine = (l) => l.edited || (old.checked && l.hard);
      for (const [k, b] of before.entries()) if (mine(b)) Object.assign(lines[k], { text: b.text, hard: false, edited: true });
      writeJson(join(work.folder, `sub-${n}.json`), lines);
      await this.writeText(work.folder, s, lines);
      s.hard = s.unsure = lines.filter((l) => l.hard).length;
    }
  }
  async writeText(folder, s, lines) {
    const { srt, ass, top } = write(lines);
    await fs.writeFile(join(folder, s.file), srt);
    const placed = ass ? s.file.replace(/srt$/, 'ass') : null;
    if (placed) await fs.writeFile(join(folder, placed), ass);
    Object.assign(s, { placed, top });
  }
  // The new files take the place of the old ones, on the server first when the copy is there.
  async newText(job, work) {
    const then = { ...job, subs: work.subs };
    if (job.status === 'sent') await this.replaceText(job, this.files(then).slice(1), work.folder);
    const folder = posix.dirname(work.folder);
    if (job.folder !== folder && existsSync(job.folder)) for (const n of await fs.readdir(job.folder)) if (/^compare-|^copy\./.test(n)) { await fs.copyFile(join(job.folder, n), join(folder, n)); }
    for (const n of await fs.readdir(folder)) if (/^(sub|hard)-/.test(n)) await fs.rm(join(folder, n));
    for (const n of await fs.readdir(work.folder)) if (/^(sub|hard)-/.test(n)) await fs.rename(join(work.folder, n), join(folder, n));
    if (job.folder !== folder) await fs.rm(job.folder, { recursive: true, force: true });
    job.folder = folder;
    Object.assign(job, { subs: work.subs, missed: work.missed });
    if (job.held) this.settle(job);
    this.open = null;
    if (job.status === 'sent' && !job.compare?.length && !job.subs.some((s) => s.hard || s.pictures)) await fs.rm(folder, { recursive: true, force: true });
  }
  // Puts files with text next to a copy that was sent, and removes those that do not belong to it any more. Only ever its own.
  async replaceText(job, files, folder, touched = files) {
    await this.withTarget(async (target) => {
      for (const f of touched) if (!job.sent.includes(f.to) && (await target.size(f.to)) !== null) throw Object.assign(new HttpError(409, `${posix.basename(f.to)} is already there. Remove it first`), { final: true });
      for (const [n, f] of touched.entries()) {
        const part = posix.join(job.root, '.jellymaker', `reformat-${job.id}-text-${n}.part`);
        await target.mkdirp(posix.dirname(part));
        await sendFile(target, join(folder, f.from), part, { offset: 0, exists: false });
        await target.rename(part, f.to, true);
        if (!job.sent.includes(f.to)) job.sent.push(f.to); // known at once, in case it stops here
      }
      const video = job.item ? [] : [job.sent[0]];
      for (const to of job.sent) if (!video.includes(to) && !files.some((f) => f.to === to)) await target.remove(to).catch(() => {});
      job.sent = [...video, ...files.map((f) => f.to)];
    });
    const original = this.originals.find((o) => o.id === job.id);
    if (original) { original.files = job.sent; this.noteAgain(original); }
    this.queue.changed(job.root);
  }
  async stopReading(jobs) {
    const mine = jobs.filter((j) => j.reread);
    const busy = mine.filter((j) => j.reread === 'working').map((j) => this.running.get(j.id));
    for (const j of mine) { j.reread = null; this.aborts.get(j.id)?.abort(); }
    await Promise.all(busy);
  }

  clip(id, n) { return join(this.find(id, ['ready', 'outbox', 'sending', 'sent']).folder, `compare-${Math.trunc(n) || 0}.mp4`); }
  video(id) { return join(this.find(id, ['ready', 'outbox', 'sending']).folder, 'copy.mp4'); }
  async track(id, n) {
    const job = this.find(id, ['ready', 'outbox', 'sending']);
    if (!job.subs[n]) throw new HttpError(404, 'Not found');
    return toVtt(await fs.readFile(join(job.folder, job.subs[n].file), 'utf8'));
  }
  // The subtitles for the user to look at, and what the user made of them. Also after the copy was sent. Without the pictures from the
  // disc, only those that may be wrong.
  texts(id) {
    const { subs, folder } = this.find(id, ['ready', 'sent']);
    return subs.flatMap((s, sub) => {
      if (s.gone) return [];
      const lines = readJson(join(folder, `sub-${sub}.json`), []).flatMap((line, n) => (s.pictures || line.hard ? [{ n, ...line, hard: Boolean(line.hard && s.hard) }] : []));
      return lines.length ? [{ sub, lang: s.lang, all: Boolean(s.pictures), lines }] : [];
    });
  }
  async picture(id, sub, n) {
    const job = this.find(id, ['ready', 'sent']);
    const s = job.subs[sub];
    if (!s || !Number.isSafeInteger(n)) throw new HttpError(404, 'Not found');
    const known = await fs.readFile(join(job.folder, `hard-${sub}-${n}.png`)).catch(() => null);
    if (known || !s.pictures) return known;
    // The browser asks for many from the same file, so the last one stays open.
    const key = `${job.folder} ${sub} ${job.reader}`;
    clearTimeout(this.forget);
    this.forget = setTimeout(() => { this.open = null; }, 300000).unref();
    if (this.open?.key !== key) this.open = { key, draw: pictures(join(job.folder, `sub-${sub}`), s) };
    return (await this.open.draw)(n);
  }
  async correct(id, changes) {
    const job = this.find(id, ['ready', 'sent']);
    const { subs, folder } = job;
    if (!Array.isArray(changes)) throw new HttpError(400, 'Nothing to save');
    if (job.reread) throw new HttpError(409, 'Wait until the subtitles have been read again');
    const touched = [];
    for (const [sub, s] of subs.entries()) {
      const mine = changes.filter((c) => c?.sub === sub);
      const file = join(folder, `sub-${sub}.json`);
      const lines = readJson(file, []);
      if (!mine.length || !lines.length) continue;
      // An empty line would end the subtitle in the file.
      for (const { n, text } of mine) if (lines[n]?.hard || (lines[n] && s.pictures)) {
        const now = String(text ?? '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').split('\n').map((l) => l.trim()).filter(Boolean).join('\n').slice(0, 500);
        if (now !== lines[n].text) Object.assign(lines[n], { text: now, edited: true });
      }
      writeJson(file, lines);
      await this.writeText(folder, s, lines);
      touched.push(s.file, s.placed);
      if (s.hard && lines.every((l, n) => !l.hard || mine.some((c) => c.n === n))) s.checked = true;
    }
    if (job.status === 'sent' && touched.length) {
      const after = this.files(job).slice(1);
      await this.replaceText(job, after, folder, after.filter((f) => touched.includes(f.from)));
    }
    if (job.item) { this.queue.save(); await this.queue.release(job.item); } else if (job.held && !doubtful(job)) { this.settle(job); this.go(); } else this.save();
  }
  // Every file of a copy, and where it goes: the folder of the original, with a name of its own, or that of the original.
  files(job) {
    const base = job.base ?? posix.join(posix.dirname(job.path), job.replace ? job.name.replace(/\.[^.]+$/, '') : copyName(job.name));
    return [{ from: 'copy.mp4', to: `${base}.mp4` }, ...sidecars(base, job.subs)];
  }
  // One, or all that are finished.
  approve(id) {
    for (const job of id ? [this.find(id, ['ready'])] : this.jobs.filter((j) => j.status === 'ready' && !j.reread)) if (job.reread) throw new HttpError(409, 'Wait until the subtitles have been read again'); else Object.assign(job, { status: 'outbox', held: false, error: null, again: 0, sends: 0 });
    this.go();
  }
  // What happens when a copy is ready can be changed until it is being sent, as the copy is made the same way in any case.
  change({ ids, auto, careful, replace, sound, text, next }) {
    const jobs = this.jobs.filter((j) => Array.isArray(ids) && ids.includes(j.id));
    if (!jobs.length) throw new HttpError(404, 'It is no longer in the list');
    if (jobs.some((j) => j.moved || !['waiting', 'fetched', 'working', 'ready', 'outbox'].includes(j.status))) throw new HttpError(409, 'It is too late to change this. It is being sent, or has been');
    if ((sound || text) && !jobs.every((j) => ['waiting', 'fetched'].includes(j.status))) throw new HttpError(409, 'It is too late to change the languages. The film is being made');
    for (const j of jobs) {
      if (typeof replace === 'boolean') j.replace = replace;
      if (['all', 'mine'].includes(sound)) j.sound = sound;
      if (['all', 'mine'].includes(text)) j.text = text;
      if (typeof careful === 'boolean') j.careful = careful;
      if (typeof auto === 'boolean') j.auto = auto;
      if (typeof (auto ?? careful) !== 'boolean' || j.reread || !['ready', 'outbox'].includes(j.status)) continue;
      const before = j.status;
      this.settle(j);
      if (j.status !== before) Object.assign(j, { error: null, sends: 0, again: 0 });
    }
    if (next) { const first = jobs.filter((j) => ['waiting', 'fetched'].includes(j.status)); this.jobs = [...first, ...this.jobs.filter((j) => !first.includes(j))]; }
    this.go();
  }
  // Never over another file.
  async send(job) {
    const files = this.files(job);
    const abort = new AbortController();
    const { signal } = abort;
    this.aborts.set(job.id, abort);
    Object.assign(job, { status: 'sending', error: null });
    this.step(job, 'sending');
    const taken = (f) => Object.assign(new Error(`${posix.basename(f.to)} is already there. Remove it first`), { final: true });
    try {
      await this.withTarget(async (target) => {
        const sizes = await Promise.all(files.map(async (f) => (await fs.stat(join(job.folder, f.from))).size));
        const total = sizes.reduce((a, b) => a + b, 0);
        // After an interruption, some may be in place already.
        const placed = new Set();
        for (const [n, f] of files.entries()) {
          const there = await target.size(f.to);
          if (there !== null && job.moved && there === sizes[n]) placed.add(f);
          else if (there !== null && !(job.replace && !job.moved && f.to === job.path)) throw taken(f);
        }
        const from = Date.now();
        let before = 0;
        const parts = [];
        try {
          await this.stream('send', job.id, total, async (tell) => {
            for (const [n, f] of files.entries()) {
              if (placed.has(f)) continue;
              const part = posix.join(job.root, '.jellymaker', `reformat-${job.id}-${n}.part`);
              await target.mkdirp(posix.dirname(part));
              parts[n] = part;
              await sendFile(target, join(job.folder, f.from), part, { offset: 0, exists: false, signal, onProgress: (p) => { tell(before + p); this.progress(job, from, (before + p) / total); } });
              if ((await target.size(part)) !== sizes[n]) throw new Error('The file on the server has the wrong size');
              before += sizes[n];
            }
          });
          await this.place(target, job, files.map((f, n) => ({ from: parts[n], to: f.to })).filter((f) => f.from), taken);
        } catch (e) { for (const p of parts.filter(Boolean)) await target.remove(p).catch(() => {}); throw e; }
      });
      Object.assign(job, { status: 'sent', finished: Date.now(), phase: null, sent: files.map((f) => f.to) });
      // The subtitles that may be wrong can still be corrected, and the pictures compared.
      await fs.rm(job.compare?.length || job.subs.some((s) => s.hard || s.pictures) ? join(job.folder, 'copy.mp4') : job.folder, { recursive: true, force: true });
      this.queue.changed(job.root, { id: job.id, path: job.sent[0] });
      this.retryAt = 0; // there is more space now
    } catch (e) {
      if (this.closing) this.back(job, 'outbox');
      else if (signal.aborted || e.final || (job.sends = (job.sends ?? 0) + 1) >= 20) Object.assign(job, { status: 'ready', phase: null, error: signal.aborted ? null : e.message });
      else { this.back(job, 'outbox'); Object.assign(job, { error: e.message, again: Date.now() + 60000 }); }
    } finally { this.aborts.delete(job.id); }
  }
  // Gives the files their names. When the original is to be replaced, it is moved out of the way first, and back if something
  // goes wrong. Never deleted: asking Jellyfin to delete it would take the copy or its subtitles too.
  async place(target, job, moves, taken) {
    if (job.replace && !job.moved) {
      if ((await target.size(job.path)) !== job.size) throw Object.assign(new Error('The original is not the same file any more'), { final: true });
      // Jellyfin does not look in folders with a dot. It is on the same disk, so nothing is copied.
      const kept = posix.join(job.root, '.jellymaker', 'originals', posix.relative(job.root, job.path));
      if ((await target.size(kept)) !== null) throw Object.assign(new Error('There is already an original with this name among those that were replaced'), { final: true });
      await target.mkdirp(posix.dirname(kept));
      job.moved = true;
      this.originals.push({ id: job.id, name: job.name, path: job.path, kept, size: job.size, copy: job.after.size, root: job.root, files: this.files(job).map((f) => f.to), at: Date.now() });
      this.shareAt = 0;
      this.save(); // before it is done, so that it is never lost
      try { await target.rename(job.path, kept); } catch (e) { if ((await target.size(job.path).catch(() => null)) !== null) this.unmoved(job); throw e; }
    }
    const done = [];
    try {
      for (const m of moves) {
        if ((await target.size(m.to)) !== null) throw taken(m);
        await target.rename(m.from, m.to);
        done.push(m);
      }
    } catch (e) {
      // If the connection is gone, it goes on from here at the next try.
      try {
        for (const m of done.reverse()) await target.rename(m.to, m.from);
        const original = this.originals.find((o) => o.id === job.id);
        if (job.moved && original) { await target.rename(original.kept, job.path); this.unmoved(job); }
      } catch { /* the original is in the list of those that were replaced */ }
      throw e;
    }
    if (job.replace && !moves.some((m) => m.to === job.path)) this.queue.forget(job.path);
  }
  unmoved(job) {
    job.moved = false;
    this.originals = this.originals.filter((o) => o.id !== job.id);
    this.save();
  }
  // Lets a copy that is next to the original take its place.
  async replace(id) {
    const job = this.find(id, ['sent']);
    if (job.reread) throw new HttpError(409, 'Wait until the subtitles have been read again');
    if (job.replace || job.item || this.swapping) throw new HttpError(409, 'The original has been replaced already');
    this.swapping = true;
    const from = job.sent;
    job.replace = true;
    try {
      const files = this.files(job);
      await this.withTarget((target) => this.place(target, job, files.map((f, n) => ({ from: from[n], to: f.to })), (f) => new HttpError(409, `${posix.basename(f.to)} is already there. Remove it first`)));
      job.sent = files.map((f) => f.to);
      this.queue.changed(job.root, { id: job.id, path: job.sent[0] });
    } catch (e) { if (!job.moved) job.replace = false; throw e; } finally { this.swapping = false; this.save(); }
  }
  // Puts an original back, and deletes the copy that took its place.
  async restore(id) {
    const o = this.originals.find((x) => x.id === id);
    if (!o) throw new HttpError(404, 'It is no longer in the list');
    if (this.jobs.some((j) => j.id === id && ['outbox', 'sending'].includes(j.status))) throw new HttpError(409, 'Wait until the copy has been sent');
    await this.stopReading(this.jobs.filter((j) => j.id === id));
    await this.withTarget(async (target) => {
      if ((await target.size(o.kept)) === null) throw new HttpError(404, 'The original is not there any more');
      const there = await target.size(o.path);
      if (there !== null && !(o.files[0] === o.path && there === o.copy)) throw new HttpError(409, `There is another file called ${o.name}`);
      if (there !== null) await target.remove(o.path);
      await target.rename(o.kept, o.path);
      for (const f of o.files) if (f !== o.path && (await target.size(f)) !== null) await target.remove(f);
      await target.remove(notePath(o)).catch(() => {}); // or it is removed when it is seen that the original is gone
    });
    this.originals = this.originals.filter((x) => x !== o);
    const job = this.jobs.find((j) => j.id === id);
    if (job) { this.jobs = this.jobs.filter((j) => j !== job); await fs.rm(job.folder, { recursive: true, force: true }); }
    this.queue.changed(o.root);
    this.go();
  }
  // For good, and only those the user has seen. Not when the copy is gone.
  // Subtitles next to the films that are the same as another one in the same language. Nothing is changed.
  async twins() {
    const found = [];
    await this.withTarget(async (target) => {
      const todo = this.libraries().map((l) => ({ path: l.path, depth: 0 }));
      let busy = 0;
      const work = async () => {
        while (todo.length || busy) {
          const next = todo.shift();
          if (!next) { await new Promise((resolve) => { setTimeout(resolve, 5); }); continue; }
          busy++;
          try {
            const { dirs, files } = await target.look(next.path);
            found.push(...await this.twinsIn(target, next.path, files));
            if (next.depth < 4) for (const n of dirs) if (!n.startsWith('.') && !n.endsWith('.trickplay')) todo.push({ path: posix.join(next.path, n), depth: next.depth + 1 });
          } finally { busy--; }
        }
      };
      await Promise.all(Array.from({ length: 6 }, work));
    });
    return found.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
  }
  async twinsIn(target, dir, files) {
    const sets = new Map();
    for (const f of files) {
      const t = textFile(f.name);
      if (!t || f.size > 2e6) continue;
      const key = `${t.video}/${language(t.lang)}`;
      if (!sets.has(key)) sets.set(key, []);
      sets.get(key).push({ ...f, ...t, lang: language(t.lang) });
    }
    const twins = [];
    for (const set of sets.values()) {
      if (set.length < 2) continue;
      // The one that is on from the start stays, and otherwise the one with the plainest name.
      set.sort((a, b) => b.more.includes('default') - a.more.includes('default') || a.more.length - b.more.length || a.name.localeCompare(b.name));
      const kept = [];
      for (const f of set) {
        const lines = fromSrt(await readText(target, posix.join(dir, f.name), f.size));
        const same = kept.find((k) => sameText(k.lines, lines));
        if (!same) { kept.push({ ...f, lines }); continue; }
        // Placed is the same once more, with each text where it was on the disc.
        const placed = (x) => `${x.video}.Placed.${x.name.slice(x.video.length + 1, -4).replace('.default', '')}.ass`;
        const there = (x) => files.some((o) => o.name === placed(x));
        twins.push({ path: posix.join(dir, f.name), name: f.video, lang: f.lang, keep: same.name, remove: [f.name, ...(placed(f) !== placed(same) && there(f) && there(same) ? [placed(f)] : [])].map((n) => posix.join(dir, n)) });
      }
    }
    return twins;
  }
  // Deletes those the user has seen in the list, if they are still the same as the one that stays.
  async simplify(paths) {
    const wanted = new Set((Array.isArray(paths) ? paths : []).slice(0, 5000).map((p) => this.allowed(p).path));
    if (!wanted.size) throw new HttpError(400, 'There is nothing to remove');
    const gone = new Set();
    try {
      await this.withTarget(async (target) => {
        for (const dir of new Set([...wanted].map((p) => posix.dirname(p)))) {
          const { files } = await target.look(dir);
          for (const t of await this.twinsIn(target, dir, files)) if (wanted.has(t.path)) for (const p of t.remove) { await target.remove(p); gone.add(p); }
        }
      });
    } finally {
      // Those in the list of what is done must not come back when a text is corrected.
      const lists = [...this.jobs.filter((j) => j.status === 'sent').map((j) => [j.subs, this.files(j).slice(1)]), ...[...this.queue.items.values()].filter((i) => i.status === 'done' && i.copy).map((i) => [i.copy.subs, this.queue.textsOf(i)])];
      for (const [subs, files] of lists) for (const f of files) if (gone.has(f.to)) for (const s of subs) if (s.file === f.from) Object.assign(s, { gone: true, checked: true });
      for (const j of this.jobs) if (j.sent) j.sent = j.sent.filter((p) => !gone.has(p));
      for (const o of this.originals) if (o.files.some((p) => gone.has(p))) { o.files = o.files.filter((p) => !gone.has(p)); this.noteAgain(o); }
      for (const root of new Set([...gone].map((p) => this.allowed(p).library.path))) this.queue.changed(root);
      this.save();
      if (gone.size) this.queue.save();
    }
    return { removed: [...wanted].filter((p) => gone.has(p)).length };
  }
  async deleteOriginals(ids) {
    const mine = this.originals.filter((o) => Array.isArray(ids) && ids.includes(o.id));
    const kept = [];
    await this.withTarget(async (target) => {
      for (const o of mine) {
        if ((await target.size(o.files[0])) !== o.copy) { kept.push(o.name); continue; }
        if ((await target.size(o.kept)) !== null) await target.remove(o.kept);
        await target.remove(notePath(o)).catch(() => {});
        this.originals = this.originals.filter((x) => x !== o);
        this.save();
      }
    });
    return { deleted: mine.length - kept.length, kept };
  }
  retry(id) { Object.assign(this.find(id, ['failed']), { status: 'waiting', error: null, misses: 0, tries: 0 }); this.go(); }
  // Takes one out of the list, with the copy when it has not been sent. One that is being sent goes back to being ready.
  async drop(id) {
    const job = this.find(id);
    if (job.moved && job.status !== 'sent') throw new HttpError(409, 'The original has been moved already. Send the copy, or put the original back');
    if (job.status === 'sending') { this.aborts.get(id)?.abort(); await this.sending; return; }
    await this.stopReading([job]);
    this.jobs = this.jobs.filter((j) => j !== job);
    if (job.status === 'working') { const busy = job.phase === 'fetching' && !this.running.has(id) ? this.fetching : this.running.get(id); this.aborts.get(id)?.abort(); await busy; }
    if (job.folder) await fs.rm(job.folder, { recursive: true, force: true });
    this.go();
  }
  async clear(statuses) {
    const gone = this.jobs.filter((j) => statuses.includes(j.status));
    await this.stopReading(gone);
    this.jobs = this.jobs.filter((j) => !gone.includes(j));
    for (const j of gone) if (j.folder) await fs.rm(j.folder, { recursive: true, force: true });
    this.go();
  }
  async close() {
    this.closing = true;
    clearInterval(this.timer);
    for (const a of this.aborts.values()) a.abort();
    await Promise.all([...this.running.values(), this.fetching, this.sending, this.sharing && Promise.race([this.sharing, new Promise((resolve) => { setTimeout(resolve, 2000); })])]);
    this.save();
  }
}
