// Beta: makes a copy of one film from the library that browsers can play without the server having to convert it.
// The original is only ever read. The copy stays on this machine until the user puts it next to the original.
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { rmSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { kindOf } from './parse.js';
import { language, languageList } from './tracks.js';
import { readable, readSubtitles, toVtt, write } from './ocr.js';
import { createTarget, fetchFile, sendFile } from './target.js';
import { readJson, writeJson } from './settings.js';
import { HttpError } from './queue.js';

const RESERVE = 2 * 1024 ** 3;
const LABEL = 'Browser'; // Jellyfin shows it as a version of the movie
const TEXT = new Set(['subrip', 'srt', 'ass', 'ssa', 'webvtt', 'mov_text', 'text']);
const QUALITY = { balanced: { preset: 'slow', crf: '17' }, sharp: { preset: 'medium', crf: '16' }, small: { preset: 'slow', crf: '19' } };
const DEINTERLACE = 'bwdif=mode=send_frame:parity=auto:deint=interlaced';

const run = (command, args, signal, ok = 0) => new Promise((resolve, reject) => {
  execFile('nice', ['-n', '15', command, ...args], { signal, killSignal: 'SIGKILL', maxBuffer: 2 ** 26, env: { ...process.env, LC_ALL: 'C.UTF-8' } }, (e, out, err) => {
    if (e?.name === 'AbortError') reject(e);
    else if (e && !(e.code <= ok)) reject(new Error((err || out).trim().split('\n').at(-1) || e.message));
    else resolve(out);
  });
});

export async function probe(path, signal) {
  const info = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', path], signal));
  const video = info.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  if (!video) throw new Error('There is no video in the file');
  const ratio = (text) => { const [a, b] = String(text ?? '').split(':').map(Number); return a > 0 && b > 0 ? a / b : 1; };
  const tag = (s) => language(s.tags?.language);
  // The picture and sound decide the length. Subtitles can go on after the end.
  const length = (s) => Number(s.duration) || (s.tags?.DURATION ?? '').split(':').reduce((sum, n) => sum * 60 + Number(n), 0) || 0;
  const seconds = Math.max(...info.streams.filter((s) => s === video || s.codec_type === 'audio').map(length)) || Number(info.format.duration) || 0;
  return {
    seconds, size: Number(info.format.size) || 0,
    video: { index: video.index, codec: video.codec_name, width: video.width, height: video.height, wide: ratio(video.sample_aspect_ratio), plain: video.pix_fmt === 'yuv420p', progressive: !['tt', 'bb', 'tb', 'bt'].includes(video.field_order) },
    audio: info.streams.filter((s) => s.codec_type === 'audio').map((s) => ({ index: s.index, codec: s.codec_name, channels: s.channels ?? 2, lang: tag(s) })),
    subs: info.streams.filter((s) => s.codec_type === 'subtitle').map((s) => ({ index: s.index, codec: s.codec_name, lang: tag(s), forced: Boolean(s.disposition?.forced), on: Boolean(s.disposition?.default) })),
  };
}

// What ffmpeg is asked to do. Only what browsers cannot play is converted; the rest is copied as it is.
// `whole` is what isWhole found out.
export function plan(info, quality = 'balanced', whole = false) {
  const { video, audio } = info;
  const keep = video.codec === 'h264' && video.plain && video.progressive;
  const args = ['-map', `0:${video.index}`, ...audio.flatMap((a) => ['-map', `0:${a.index}`]), '-map_metadata', '0', '-map_chapters', '0', '-sn', '-dn'];
  if (keep) args.push('-c:v', 'copy');
  else {
    // Browsers need square pixels.
    const { preset, crf } = QUALITY[quality] ?? QUALITY.balanced;
    // With whole pictures, only those few that still have stripes are changed.
    const match = whole ? 'fieldmatch=mode=pc_n:combmatch=full,' : '';
    args.push('-vf', `${match}${DEINTERLACE},scale=trunc(iw*sar/2)*2:trunc(ih/2)*2:flags=lanczos,setsar=1,format=yuv420p`,
      '-c:v', 'libx264', '-preset', preset, '-crf', crf, '-tune', 'film', '-profile:v', 'high', '-g', '125');
  }
  audio.forEach((a, n) => {
    if (['aac', 'mp3'].includes(a.codec)) args.push(`-c:a:${n}`, 'copy');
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

export class Reformat {
  constructor({ dataDir, settings, queue }) {
    Object.assign(this, { settings, queue, file: join(dataDir, 'reformat.json') });
    this.job = readJson(this.file, null);
    // Nothing can go on after a restart, but a finished copy is still there, also when it was being sent.
    if (this.job?.status === 'sending') Object.assign(this.job, { status: 'ready', phase: null, error: 'It was interrupted when JellyUpload was restarted. Try again' });
    if (this.job && this.job.status !== 'ready' && this.job.status !== 'sent') Object.assign(this.job, { status: 'failed', phase: null, error: 'It was interrupted when JellyUpload was restarted' });
    this.sweep(this.queue.stage);
    // The queue shows what is on the disks, and must leave this alone.
    this.queue.keeps = (name, disk) => Boolean(this.job && ['working', 'ready', 'sending'].includes(this.job.status)) && (name ? name === `reformat-${this.job.id}` : this.job.disk === disk);
  }
  // Folders from jobs that are gone.
  sweep(folder) {
    try { for (const n of readdirSync(folder)) if (n.startsWith('reformat-') && !(this.job && ['ready', 'working', 'sending'].includes(this.job.status) && n === `reformat-${this.job.id}`)) rmSync(join(folder, n), { recursive: true, force: true }); } catch { /* the disk is away */ }
  }
  save() { writeJson(this.file, this.job); }
  get working() { return ['working', 'sending'].includes(this.job?.status); }
  state() {
    if (!this.job) return null;
    const { folder, ...job } = this.job;
    return job;
  }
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
    try { return await work(target); } finally { target.close(); }
  }
  async list(path) {
    if (!path) return { path: null, dirs: this.libraries().map((l) => ({ name: l.name, path: l.path })), files: [] };
    const { path: at, library } = this.allowed(path);
    const { dirs, files } = await this.withTarget((t) => t.look(at));
    const order = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
    return {
      path: at, library: library.name, root: library.path,
      dirs: dirs.filter((n) => !n.startsWith('.') && !n.endsWith('.trickplay')).map((name) => ({ name, path: posix.join(at, name) })).sort(order),
      files: files.filter((f) => !f.name.startsWith('.') && kindOf(f.name) === 'video').map((f) => ({ ...f, path: posix.join(at, f.name) })).sort(order),
    };
  }

  async start({ path, quality }) {
    if (this.starting || this.working) throw new HttpError(409, 'Wait until the other film is done');
    if (this.job?.status === 'ready') throw new HttpError(409, 'Delete the copy you have made first, or put it next to the original');
    const { path: source, library } = this.allowed(path);
    if (kindOf(source) !== 'video') throw new HttpError(415, 'Choose a video file');
    this.starting = true;
    try {
      const local = this.settings.values.storage === 'local';
      const size = await this.withTarget((t) => t.size(source));
      if (size === null) throw new HttpError(404, 'The file is no longer there');
      const { folder, disk, free } = await this.queue.room();
      if (free - RESERVE < size * (local ? 1 : 2)) throw new HttpError(507, 'Not enough space on the JellyUpload machine. Deleting local copies may help');
      this.sweep(folder);
      const id = randomUUID().slice(0, 8);
      this.job = { id, path: source, root: library.path, type: library.type, name: posix.basename(source), size, quality: Object.hasOwn(QUALITY, quality ?? '') ? quality : 'balanced', disk, folder: join(folder, `reformat-${id}`), status: 'working', phase: 'fetching', part: 0, notes: [], started: Date.now() };
      this.save();
    } finally { this.starting = false; }
    this.abort = new AbortController();
    this.run = this.make(this.job, this.abort.signal).catch((e) => this.fail(this.job, e)).finally(() => { this.save(); });
    return this.state();
  }
  async fail(job, e) {
    Object.assign(job, { status: 'failed', phase: null, error: this.abort.signal.aborted ? 'Cancelled' : e.message });
    console.log(`Reformat ${job.name}: ${job.error}`);
    await fs.rm(job.folder, { recursive: true, force: true }).catch(() => {});
  }
  step(job, phase) { Object.assign(job, { phase, part: 0, speedNow: null, left: null }); }
  progress(job, from, part, extra) {
    job.part = Math.min(1, part);
    const spent = (Date.now() - from) / 1000;
    job.left = spent > 5 && part > 0.005 ? Math.round(spent / part * (1 - part)) : null;
    Object.assign(job, extra);
  }

  async make(job, signal) {
    await fs.mkdir(job.folder, { recursive: true });
    let source = job.path;
    if (this.settings.values.storage !== 'local') {
      source = join(job.folder, 'original');
      const from = Date.now();
      await this.withTarget((t) => fetchFile(t, job.path, source, { size: job.size, signal, onProgress: (n) => this.progress(job, from, n / job.size) }));
    }
    this.step(job, 'reading');
    const info = await probe(source, signal);
    job.before = this.brief(info);
    job.subs = await this.subtitles(job, info, source, signal);

    this.step(job, 'checking');
    const whole = plan(info).keep || await isWhole(source, info, signal);
    this.step(job, 'converting');
    const { args, keep } = plan(info, job.quality, whole);
    const result = join(job.folder, 'copy.mp4');
    await this.convert(job, info, ['-i', source, ...args, result], signal);
    const after = await probe(result, signal);
    if (!(Math.abs(after.seconds - info.seconds) <= 2) || after.audio.length !== info.audio.length) throw new Error(`The copy does not match the original: ${Math.round(after.seconds)} s and ${after.audio.length} audio tracks, not ${Math.round(info.seconds)} s and ${info.audio.length}`);
    job.after = this.brief(after);
    if (keep) job.notes.push('The video could be played already, so it was copied without any change');
    if (source !== job.path) await fs.rm(source, { force: true });
    Object.assign(job, { status: 'ready', phase: null, part: 1, left: null, took: Math.round((Date.now() - job.started) / 1000) });
    console.log(`Reformat ${job.name}: ${(job.size / 1e9).toFixed(1)} GB became ${(job.after.size / 1e9).toFixed(1)} GB in ${Math.round(job.took / 60)} min`);
  }
  brief(i) { return { size: i.size, seconds: Math.round(i.seconds), video: i.video.codec, width: Math.round(i.video.width * i.video.wide), height: i.video.height, audio: i.audio.map(({ codec, channels, lang }) => ({ codec, channels, lang })), subs: i.subs.map(({ codec, lang }) => ({ codec, lang })) }; }

  convert(job, info, args, signal) {
    const from = Date.now();
    return new Promise((resolve, reject) => {
      let message = '';
      let rest = '';
      const child = spawn('nice', ['-n', '15', 'ffmpeg', '-v', 'error', '-nostdin', '-y', '-progress', 'pipe:1', ...args], { stdio: ['ignore', 'pipe', 'pipe'], signal, killSignal: 'SIGKILL' });
      child.stderr.setEncoding('utf8').on('data', (d) => { message = (message + d).slice(-600); });
      child.stdout.setEncoding('utf8').on('data', (d) => {
        const lines = (rest + d).split('\n');
        rest = lines.pop();
        const values = Object.fromEntries(lines.map((l) => l.split('=')));
        const done = Number(values.out_time_us ?? values.out_time_ms) / 1e6;
        if (done > 0 && info.seconds) this.progress(job, from, done / info.seconds, { speedNow: Number.parseFloat(values.speed) || null });
      });
      child.on('error', reject);
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(message.trim().split('\n').at(-1) || `ffmpeg stopped with ${code}`))));
    });
  }

  // The subtitles in the user's languages, or all of them when none of those are there, as files of text.
  async subtitles(job, info, source, signal) {
    const mine = languageList(this.settings.values.subLangs);
    const wanted = info.subs.some((s) => mine.includes(s.lang)) ? info.subs.filter((s) => mine.includes(s.lang)) : info.subs;
    if (!wanted.length) return [];
    const models = await readable();
    const pictures = wanted.filter((s) => s.codec === 'dvd_subtitle' && models.includes(s.lang));
    const done = [];
    const keep = async (s, srt, { ass, list, ...more }) => {
      if (!srt.trim()) return;
      if (more.unsure) { // kept until the copy is sent, so that the user can correct them
        const lines = [];
        for (const [n, { picture, ...line }] of list.entries()) {
          if (picture) await fs.writeFile(join(job.folder, `hard-${done.length}-${n}.png`), picture);
          lines.push({ ...line, hard: Boolean(picture) });
        }
        writeJson(join(job.folder, `sub-${done.length}.json`), lines);
        more.hard = more.unsure;
      }
      const file = `sub-${done.length}.srt`;
      await fs.writeFile(join(job.folder, file), srt);
      const placed = ass ? `sub-${done.length}.ass` : null;
      if (placed) await fs.writeFile(join(job.folder, placed), ass);
      done.push({ file, placed, lang: s.lang, forced: s.forced, ...more });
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
          const { srt, ass, list, count, unsure, top } = await readSubtitles(base(s), s.lang, join(job.folder, 'ocr'), { wide: info.video.wide, signal, onProgress: (p) => this.progress(job, from, (n + p) / pictures.length) });
          await keep(s, srt, { read: true, ass, list, count, unsure, top });
        }
      } catch (e) { if (signal.aborted) throw e; job.notes.push(`The subtitles could not be read: ${e.message}`); }
      await Promise.all([fs.rm(join(job.folder, 'ocr'), { recursive: true, force: true }), ...pictures.flatMap((s) => ['idx', 'sub'].map((x) => fs.rm(`${base(s)}.${x}`, { force: true })))]);
    }
    const left = wanted.filter((s) => !TEXT.has(s.codec) && !pictures.includes(s));
    if (left.length) job.notes.push(!models.length ? 'The subtitles are pictures, and the program that reads them is not installed. Update JellyUpload under Settings, System' : `Subtitles that could not be made into text: ${left.map((s) => s.lang ?? 'unknown language').join(', ')}`);
    return done;
  }

  ready() {
    if (this.job?.status !== 'ready') throw new HttpError(409, 'There is no finished copy');
    return this.job;
  }
  video() { return join(this.ready().folder, 'copy.mp4'); }
  async track(n) {
    const sub = this.ready().subs[n];
    if (!sub) throw new HttpError(404, 'Not found');
    return toVtt(await fs.readFile(join(this.job.folder, sub.file), 'utf8'));
  }
  // The subtitles that may be wrong, for the user to look at, and what the user made of them.
  hard() {
    const { subs, folder } = this.ready();
    return subs.flatMap((s, sub) => (s.hard ? [{ sub, lang: s.lang, lines: readJson(join(folder, `sub-${sub}.json`), []).flatMap(({ hard, ...line }, n) => (hard ? [{ n, ...line }] : [])) }] : []));
  }
  picture(sub, n) { return join(this.ready().folder, `hard-${Math.trunc(sub) || 0}-${Math.trunc(n) || 0}.png`); }
  async correct(changes) {
    const { subs, folder } = this.ready();
    if (!Array.isArray(changes)) throw new HttpError(400, 'Nothing to save');
    for (const [sub, s] of subs.entries()) {
      const mine = changes.filter((c) => c?.sub === sub);
      if (!s.hard || !mine.length) continue;
      const file = join(folder, `sub-${sub}.json`);
      const lines = readJson(file, []);
      // An empty line would end the subtitle in the file.
      for (const { n, text } of mine) if (lines[n]?.hard) lines[n].text = String(text ?? '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').split('\n').map((l) => l.trim()).filter(Boolean).join('\n').slice(0, 500);
      writeJson(file, lines);
      const { srt, ass, top } = write(lines);
      await fs.writeFile(join(folder, s.file), srt);
      const placed = ass ? s.file.replace(/srt$/, 'ass') : null;
      if (placed) await fs.writeFile(join(folder, placed), ass);
      Object.assign(s, { placed, top, checked: true });
    }
    this.save();
    return this.state();
  }
  // Puts the copy in the folder of the original, with a name of its own. Never over another file.
  async send() {
    const job = this.ready();
    const base = posix.join(posix.dirname(job.path), `${job.name.replace(/\.[^.]+$/, '')} - ${LABEL}`);
    const seen = new Map();
    const files = [{ from: 'copy.mp4', to: `${base}.mp4` }, ...job.subs.flatMap((s) => {
      const name = `.${s.lang ?? 'und'}${s.forced ? '.forced' : ''}`;
      seen.set(name, (seen.get(name) ?? 0) + 1);
      const end = `${name}${seen.get(name) > 1 ? `.${seen.get(name)}` : ''}`;
      return [{ from: s.file, to: `${base}${end}.srt` }, ...(s.placed ? [{ from: s.placed, to: `${base}.Placed${end}.ass` }] : [])];
    })];
    Object.assign(job, { status: 'sending', error: null });
    this.step(job, 'sending');
    this.abort = new AbortController();
    const { signal } = this.abort;
    this.run = this.withTarget(async (target) => {
      const sizes = await Promise.all(files.map(async (f) => (await fs.stat(join(job.folder, f.from))).size));
      const total = sizes.reduce((a, b) => a + b, 0);
      for (const f of files) if ((await target.size(f.to)) !== null) throw new Error(`${posix.basename(f.to)} is already there. Remove it first`);
      const from = Date.now();
      let before = 0;
      const parts = [];
      try {
        for (const [n, f] of files.entries()) {
          const part = posix.join(job.root, '.jellyupload', `reformat-${job.id}-${n}.part`);
          await target.mkdirp(posix.dirname(part));
          parts.push(part);
          await sendFile(target, join(job.folder, f.from), part, { offset: 0, exists: false, signal, onProgress: (p) => this.progress(job, from, (before + p) / total) });
          if ((await target.size(part)) !== sizes[n]) throw new Error('The file on the server has the wrong size');
          before += sizes[n];
        }
        for (const [n, f] of files.entries()) {
          if ((await target.size(f.to)) !== null) throw new Error(`${posix.basename(f.to)} is already there. Remove it first`);
          await target.rename(parts[n], f.to);
        }
      } catch (e) { for (const p of parts) await target.remove(p).catch(() => {}); throw e; }
      Object.assign(job, { status: 'sent', phase: null, sent: files.map((f) => f.to) });
      await fs.rm(job.folder, { recursive: true, force: true });
      this.queue.needScan = true;
    }).catch((e) => { Object.assign(job, { status: 'ready', phase: null, error: signal.aborted ? 'Cancelled' : e.message }); }).finally(() => this.save());
  }
  // Stops what is going on, or forgets the copy that was made.
  async drop() {
    const { job } = this;
    if (!job) return;
    if (this.working) { this.abort.abort(); await this.run; return; }
    await fs.rm(job.folder, { recursive: true, force: true });
    this.job = null;
    this.save();
  }
  async close() { if (this.working) { this.abort.abort(); await this.run; } }
}
