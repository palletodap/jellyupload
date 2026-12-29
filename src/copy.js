// Reads a title straight from the disc, for those that MakeMKV leaves out. Nothing is compressed again. The parts of the title are
// joined into one film with a single clock, and mkvmerge puts it into an MKV file with languages, subtitles and chapters.
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { unlock } from './unlock.js';
import { toRgb } from './menu.js';

const SECTOR = 2048;
const CHUNK = 512; // sectors at a time
const STEP = 64;
const BLOCK = 16; // what a DVD stores together, so an error takes at least this much
const MOST_LOST = 0.02; // more than this, and it is not a film any more
const LOCKED = 'The title is copy protected. See "Copy protected discs" in the install guide';

const time33 = (b, at) => ((b[at] >> 1) & 7) * 2 ** 30 + (b[at + 1] << 22) + ((b[at + 2] >> 1) << 15) + (b[at + 3] << 7) + (b[at + 4] >> 1);
function putTime(b, at, t) {
  b[at] = (b[at] & 0xf1) | (Math.floor(t / 2 ** 30) & 7) << 1;
  b[at + 1] = (t % 2 ** 30) >>> 22;
  b[at + 2] = ((t >>> 14) & 0xfe) | 1;
  b[at + 3] = (t >>> 7) & 0xff;
  b[at + 4] = ((t << 1) & 0xfe) | 1;
}
export const isLocked = (pack) => pack.readUInt32BE(0) === 0x1ba && pack[0x0e] === 0 && pack[0x0f] === 0 && pack[0x11] >= 0xbd && pack[0x11] !== 0xbe && pack[0x11] !== 0xbf && (pack[0x14] & 0x30) !== 0;

// Joins packs from different places on the disc. Every part has a clock of its own; here they are moved so that each one goes on
// where the last one stopped. `streams` are the ids to keep: 0xe0 video, 0xc0 and up MPEG audio, 0x80 and up other audio, 0x20 and up subtitles.
export class Joiner {
  constructor(streams) { Object.assign(this, { streams: new Set(streams), end: 90000, move: null, first: Infinity, subs: new Map(), locked: false }); }
  get now() { return this.end; }
  // Returns the packs to keep of `data`, with new times. Subtitles are gathered in `subs`.
  add(data) {
    const kept = [];
    for (let at = 0; at + SECTOR <= data.length; at += SECTOR) {
      const pack = data.subarray(at, at + SECTOR);
      if (pack.readUInt32BE(0) !== 0x1ba) continue;
      if (pack.readUInt32BE(0x26) === 0x1bf && pack.readUInt32BE(0x400) === 0x1bf) {
        const [start, end] = [pack.readUInt32BE(0x2d + 12), pack.readUInt32BE(0x2d + 16)];
        this.move = this.end - start;
        if (end > start) this.end += end - start;
        continue;
      }
      if (this.move === null) continue; // the clock is not known before the first of these
      if (isLocked(pack)) this.locked = true;
      const id = this.shift(pack);
      if (id === null) continue;
      if (id.id >= 0x20 && id.id < 0x40) {
        if (!this.subs.has(id.id)) this.subs.set(id.id, { packs: [], times: [] });
        const sub = this.subs.get(id.id);
        if (id.time !== null) sub.times.push({ time: id.time, at: sub.packs.length * SECTOR });
        if (sub.times.length) sub.packs.push(Buffer.from(pack));
      } else kept.push(pack);
    }
    return kept;
  }
  shift(pack) {
    let found = null;
    for (let at = 14 + (pack[13] & 7); at + 9 < SECTOR && pack.readUIntBE(at, 3) === 1;) {
      const code = pack[at + 3];
      const length = pack.readUInt16BE(at + 4);
      const media = code === 0xbd || (code >= 0xc0 && code <= 0xef);
      if (media) {
        const id = code === 0xbd ? pack[at + 9 + pack[at + 8]] : code;
        const flags = pack[at + 7] >> 6;
        let time = null;
        if (flags & 2) {
          time = Math.max(0, time33(pack, at + 9) + this.move);
          putTime(pack, at + 9, time);
          if (flags === 3) putTime(pack, at + 14, Math.max(0, time33(pack, at + 14) + this.move));
        }
        if (!this.streams.has(id)) return null;
        if (time !== null && (id < 0x20 || id >= 0x40)) this.first = Math.min(this.first, time);
        found ??= { id, time };
      }
      at += 6 + length;
    }
    return found;
  }
}

const stamp = (t, dot = '.') => {
  const ms = Math.max(0, Math.round(t / 90));
  const two = (n) => String(n).padStart(2, '0');
  return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${dot}${String(ms % 1000).padStart(3, '0')}`;
};
const run = (args, signal) => new Promise((resolve, reject) => {
  execFile('mkvmerge', args, { signal, killSignal: 'SIGKILL', maxBuffer: 2 ** 26, env: { ...process.env, LC_ALL: 'C.UTF-8' } }, (e, out) => {
    if (e?.code === 'ENOENT') reject(new Error('mkvtoolnix is not installed'));
    else if (e && e.code !== 1) reject(e.name === 'AbortError' ? e : new Error(out.trim().split('\n').at(-1) || e.message)); // 1 = warnings only
    else resolve(out);
  });
});

// Reads sectors, from the drive or through jellyupload-dvdcss when that is installed.
async function reader(path, start, options) {
  const key = await unlock(path, options);
  if (key) return { read: (at, count) => key.read(start, start + at, count), close: () => key.close(), keyed: true };
  const file = await fs.open(path, 'r');
  return {
    read: async (at, count) => {
      const { bytesRead, buffer } = await file.read(Buffer.alloc(count * SECTOR), 0, count * SECTOR, (start + at) * SECTOR);
      if (bytesRead < count * SECTOR) throw new Error('The disc could not be read');
      return buffer;
    },
    close: () => file.close(),
    keyed: false,
  };
}

// Whether a title needs jellyupload-dvdcss and it is missing. Looks at a piece in the middle, as the start is often open.
export async function needsKey(path, title, starts, options) {
  const cell = title.cells.reduce((a, b) => (b.last - b.first > a.last - a.first ? b : a));
  const source = await reader(path, starts.get(cell.set), options);
  try {
    if (source.keyed) return false;
    const data = await source.read(Math.floor((cell.first + cell.last) / 2), Math.min(256, Math.ceil((cell.last - cell.first + 1) / 2)));
    for (let at = 0; at < data.length; at += SECTOR) if (isLocked(data.subarray(at, at + SECTOR))) return true;
    return false;
  } catch { return true; // a drive refuses to hand over protected parts
  } finally { await source.close(); }
}

// `title` comes from `hidden` in ifo.js. Returns the MKV file in `dir`.
export async function copyTitle(path, title, starts, dir, { signal, program, cache, onProgress = () => {}, onPhase = () => {}, onReadError = () => {} }) {
  if (title.cells.some((c) => c.mixed)) throw new Error('The title has several camera angles, which only MakeMKV can read');
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  const { audio, subs } = title.streams;
  const join1 = new Joiner([0xe0, ...audio.map((t) => t.id), ...subs.map((t) => t.id)]);
  const total = title.cells.reduce((sum, c) => sum + c.last - c.first + 1, 0);
  const film = join(dir, 'title.mpg');
  const out = await fs.open(film, 'w');
  const chapters = [];
  let done = 0;
  let lost = 0;
  let source = null;
  let from = null;
  try {
    for (const c of title.cells) {
      if (c.set !== from) { await source?.close(); source = await reader(path, starts.get(c.set), { program, cache, signal }); from = c.set; }
      if (c.chapter) chapters.push(join1.now);
      for (let at = c.first; at <= c.last;) {
        signal?.throwIfAborted();
        const count = Math.min(CHUNK, c.last - at + 1);
        const parts = [];
        try { parts.push(await source.read(at, count)); } catch {
          // Somewhere in here is a scratch, or a trap. Keep what can be read, and take small steps only where it is.
          for (let n = 0; n < count; n += STEP) {
            const size = Math.min(STEP, count - n);
            const piece = await source.read(at + n, size).catch(() => null);
            if (piece) { parts.push(piece); continue; }
            for (let k = 0; k < size; k += BLOCK) {
              signal?.throwIfAborted();
              const small = Math.min(BLOCK, size - k);
              try { parts.push(await source.read(at + n + k, small)); } catch { lost += small; }
            }
          }
          signal?.throwIfAborted();
          if (lost > Math.max(256, total * MOST_LOST)) throw new Error(source.keyed ? 'Too much of the title could not be read' : `The title could not be read. It may be copy protected. See "Copy protected discs" in the install guide`);
        }
        const kept = parts.flatMap((p) => join1.add(p));
        if (join1.locked) throw new Error(source.keyed ? 'The copy protection of the title could not be opened' : LOCKED);
        if (kept.length) await out.writeFile(Buffer.concat(kept));
        at += count; done += count;
        onProgress(done / total);
      }
    }
    if (lost) { console.log(`${lost} of ${total} sectors could not be read`); onReadError(); }
  } finally { await out.close(); await source?.close(); }
  if (join1.first === Infinity) throw new Error('There is no video in the title');

  onPhase('tracks');
  // The clock starts at the first picture or sound, as in the MKV file.
  const zero = join1.first;
  const { tracks } = JSON.parse(await run(['-J', film], signal));
  const args = ['-o', join(dir, 'title.mkv')];
  const flags = (id, t) => ['--language', `${id}:${t.lang ?? 'und'}`, ...(t.commentary ? ['--commentary-flag', `${id}:1`] : []), ...(t.forced ? ['--forced-display-flag', `${id}:1`] : [])];
  const order = tracks.filter((t) => t.type === 'video').map((t) => `0:${t.id}`);
  const sounds = tracks.filter((t) => t.type === 'audio').map((t) => ({ id: t.id, rank: audio.findIndex((a) => a.id === (t.properties.stream_id === 0xbd ? t.properties.sub_stream_id : t.properties.stream_id)) }));
  for (const { id, rank } of sounds.sort((a, b) => a.rank - b.rank)) { order.push(`0:${id}`); if (audio[rank]) args.push(...flags(id, audio[rank])); }
  if (chapters.length > 1) {
    await fs.writeFile(join(dir, 'chapters.txt'), chapters.map((t, i) => { const n = String(i + 1).padStart(2, '0'); return `CHAPTER${n}=${stamp(t - zero)}\nCHAPTER${n}NAME=Chapter ${n}\n`; }).join(''));
    args.push('--chapters', join(dir, 'chapters.txt'));
  }
  args.push(film);
  const palette = title.streams.palette.map((c) => toRgb(c).map((v) => v.toString(16).padStart(2, '0')).join('')).join(', ');
  let file = 1;
  for (const t of subs) {
    const found = join1.subs.get(t.id);
    if (!found) continue;
    const name = join(dir, `sub-${t.id}`);
    await fs.writeFile(`${name}.sub`, Buffer.concat(found.packs));
    await fs.writeFile(`${name}.idx`, ['# VobSub index file, v7 (do not modify this line!)', `size: 720x${title.streams.height}`, `palette: ${palette}`, `id: ${t.lang ?? '--'}, index: ${t.id - 0x20}`,
      ...found.times.map((x) => `timestamp: ${stamp(x.time - zero, ':')}, filepos: ${x.at.toString(16).padStart(9, '0')}`), ''].join('\n'));
    args.push(...flags(0, t), `${name}.idx`);
    order.push(`${file++}:0`);
  }
  args.push('--track-order', order.join(','));
  await run(args, signal);
  for (const n of await fs.readdir(dir)) if (n !== 'title.mkv') await fs.rm(join(dir, n));
  return join(dir, 'title.mkv');
}
