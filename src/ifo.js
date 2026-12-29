// Reads a DVD's table of contents: which parts of the disc each title plays. MakeMKV does not tell,
// and some discs have more titles than video, because several titles play the same parts.
import { promises as fs } from 'node:fs';
import { language } from './tracks.js';

const SECTOR = 2048;

// Calls work({ read, open, files }) with the files in VIDEO_TS. Sectors are 2048 bytes.
export async function withDisc(path, work) {
  const file = await fs.open(path, 'r');
  try {
    const read = async (sector, size) => {
      const { bytesRead, buffer } = await file.read(Buffer.alloc(size), 0, size, sector * SECTOR);
      if (bytesRead < size) throw new Error('The disc could not be read');
      return buffer;
    };
    const list = async ({ sector, size }) => {
      const data = await read(sector, Math.min(size, 1 << 20));
      const entries = new Map();
      for (let at = 0; at < data.length;) {
        const length = data[at];
        if (!length) { at = (Math.floor(at / SECTOR) + 1) * SECTOR; continue; }
        const name = data.toString('latin1', at + 33, at + 33 + data[at + 32]).replace(/;.*$/, '').toUpperCase();
        entries.set(name, { sector: data.readUInt32LE(at + 2), size: data.readUInt32LE(at + 10) });
        at += length;
      }
      return entries;
    };
    const root = (await read(16, SECTOR)).subarray(156);
    const video = (await list({ sector: root.readUInt32LE(2), size: root.readUInt32LE(10) })).get('VIDEO_TS');
    if (!video) throw new Error('Not a video DVD');
    const files = await list(video);
    const open = async (name) => {
      const f = files.get(name);
      if (!f) throw new Error(`${name} is missing`);
      return read(f.sector, Math.min(f.size, 8 << 20));
    };
    return await work({ read, open, files });
  } finally { await file.close(); }
}

// Which sounds and subtitles a chain plays, in the order of the disc, with the ids they have in the video.
function streamsOf(ifo, chain) {
  const wide = ((ifo[0x200] >> 2) & 3) === 3;
  const lang = (at) => { const text = ifo.toString('latin1', at, at + 2); return /^[a-z]{2}$/.test(text) ? language(text) : null; };
  const audio = [];
  for (let n = 0; n < Math.min(8, ifo.readUInt16BE(0x202)); n++) {
    const use = chain.readUInt16BE(0x0c + n * 2);
    const base = { 0: 0x80, 2: 0xc0, 3: 0xc0, 4: 0xa0, 6: 0x88 }[ifo[0x204 + n * 8] >> 5];
    if (!(use & 0x8000) || base === undefined) continue;
    audio.push({ id: base + ((use >> 8) & 7), lang: lang(0x206 + n * 8), channels: (ifo[0x205 + n * 8] & 7) + 1, forced: false, commentary: [3, 4].includes(ifo[0x209 + n * 8]) });
  }
  const subs = [];
  for (let n = 0; n < Math.min(32, ifo.readUInt16BE(0x254)); n++) {
    const use = chain.readUInt32BE(0x1c + n * 4);
    if (!(use >>> 31)) continue;
    const kind = ifo[0x25b + n * 6];
    subs.push({ id: 0x20 + ((use >>> (wide ? 16 : 24)) & 31), lang: lang(0x258 + n * 6), channels: null, forced: kind === 9, commentary: [13, 14, 15].includes(kind) });
  }
  const once = (list) => list.filter((t, i) => list.findIndex((o) => o.id === t.id) === i);
  return { audio: once(audio), subs: once(subs), height: (ifo[0x200] >> 4) & 3 ? 576 : 480, palette: Array.from({ length: 16 }, (_, i) => [...chain.subarray(0xa5 + i * 4, 0xa8 + i * 4)]) };
}
const bcd = (n) => (n >> 4) * 10 + (n & 15);
// Returns Map(title number → [{ seconds, cells: [{ set, first, last }] }]). Cells are in playing order, and sectors count from the
// start of the title set. Most titles have one part, but "Play all" can have one for each episode, in the order they are on the disc.
// `places` tells where on the disc the video of each title set starts, and the size of the disc, in sectors.
export async function readLayout(path) {
  return withDisc(path, async ({ read, open, files }) => {
    const main = await open('VIDEO_TS.IFO');
    const titles = main.subarray(main.readUInt32BE(0xc4) * SECTOR);
    const sets = new Map();
    const layout = new Map();
    for (let n = 0; n < titles.readUInt16BE(0); n++) {
      const entry = titles.subarray(8 + n * 12);
      const [set, number] = [entry[6], entry[7]];
      if (!sets.has(set)) sets.set(set, await open(`VTS_${String(set).padStart(2, '0')}_0.IFO`));
      const ifo = sets.get(set);
      const chapters = ifo.subarray(ifo.readUInt32BE(0xc8) * SECTOR);
      const programs = ifo.subarray(ifo.readUInt32BE(0xcc) * SECTOR);
      const start = chapters.readUInt32BE(8 + (number - 1) * 4);
      const used = Array.from({ length: entry.readUInt16BE(2) }, (_, c) => chapters.readUInt16BE(start + c * 4));
      const chains = [...new Set(used)].filter((c) => c >= 1 && c <= programs.readUInt16BE(0)).sort((a, b) => a - b);
      layout.set(n + 1, chains.map((c) => {
        const chain = programs.subarray(programs.readUInt32BE(8 + (c - 1) * 8 + 4));
        const cells = chain.subarray(chain.readUInt16BE(0xe8));
        const programsAt = chain.subarray(chain.readUInt16BE(0xe6), chain.readUInt16BE(0xe6) + chain[2]);
        return {
          streams: streamsOf(ifo, chain),
          chapters: [...programsAt], // the first cell of each, from 1
          mixed: Array.from({ length: chain[3] }, (_, i) => Boolean(cells[i * 24] & 0x04) || ((cells[i * 24] >> 4) & 3) === 1),
          seconds: bcd(chain[4]) * 3600 + bcd(chain[5]) * 60 + bcd(chain[6]),
          cells: Array.from({ length: chain[3] }, (_, i) => ({ set, first: cells.readUInt32BE(i * 24 + 8), last: cells.readUInt32BE(i * 24 + 20) })),
        };
      }));
    }
    const starts = new Map();
    const ends = new Map(); // how many sectors of video each set has
    for (const set of sets.keys()) {
      const video = files.get(`VTS_${String(set).padStart(2, '0')}_1.VOB`);
      if (video) starts.set(set, video.sector);
      ends.set(set, [...files].filter(([n]) => new RegExp(`^VTS_${String(set).padStart(2, '0')}_[1-9]\\.VOB$`).test(n)).reduce((sum, [, f]) => sum + Math.floor(f.size / SECTOR), 0));
    }
    layout.files = [...files].map(([name, f]) => ({ name, ...f }));
    layout.places = { size: (await read(16, SECTOR)).readUInt32LE(80), starts, ends };
    return layout;
  });
}

// The parts of the disc that a title from MakeMKV plays. Nothing is better than something wrong, so the length must fit.
export function cellsOf({ number, part, seconds }, layout) {
  const fits = (p) => p && Math.abs(p.seconds - seconds) <= 10 + seconds * 0.05;
  const parts = layout.get(number) ?? [];
  if (part !== undefined) return fits(parts[part]) ? parts[part].cells : undefined;
  const possible = parts.filter(fits);
  return possible.length === 1 ? possible[0].cells : undefined;
}

const sectors = (cells) => cells.reduce((sum, c) => sum + c.last - c.first + 1, 0);
// How much of `cells` is also played by `others`, from 0 to 1.
export function shared(cells, others) {
  let same = 0;
  for (const c of cells) {
    let from = c.first;
    for (const o of others.filter((x) => x.set === c.set).sort((a, b) => a.first - b.first)) {
      const [start, end] = [Math.max(from, o.first), Math.min(c.last, o.last)];
      if (end >= start) { same += end - start + 1; from = end + 1; }
    }
  }
  return same / (sectors(cells) || 1);
}
// Titles that play straight through the disc are the real ones; those that jump around are put together from others.
export const jumps = (cells) => cells.filter((c, i) => i && (c.set !== cells[i - 1].set || c.first !== cells[i - 1].last + 1)).length;

// Long titles on the disc that MakeMKV did not list, and that are not the same video as one it did. Some discs hide a movie this way,
// among others that only look like one: they have too little video for their length, or point outside the disc.
export const HIDDEN = 1000; // added to the number of the title, to keep them apart from the list of MakeMKV
const LEAST = 60000; // bytes a second. Real video has at least twice that
export function hidden(layout, titles) {
  const listed = titles.flatMap((t) => t.cells ?? []);
  const numbers = new Set(titles.map((t) => t.number));
  const { starts, ends } = layout.places;
  return [...layout].flatMap(([number, parts]) => {
    const seconds = parts.reduce((sum, p) => sum + p.seconds, 0);
    const cells = parts.flatMap((p) => p.cells.map((c, i) => ({ ...c, ...(p.chapters?.includes(i + 1) && { chapter: true }), ...(p.mixed?.[i] && { mixed: true }) })));
    const bytes = sectors(cells) * SECTOR;
    if (seconds < 600 || numbers.has(number) || shared(cells, listed) >= 0.5 || bytes < seconds * LEAST) return [];
    if (cells.some((c) => c.last < c.first || !starts.has(c.set) || c.last >= ends.get(c.set))) return [];
    const { streams } = parts[0];
    const plain = (list) => list.map(({ id, ...t }) => t);
    return [{ index: HIDDEN + number, number, seconds, bytes, cells, streams, tracks: { audio: plain(streams.audio), subs: plain(streams.subs) }, hidden: true }];
  });
}
// What to call the titles: the numbers they have on the disc, which other players use too. Otherwise the place in the list.
export function nameTitles(titles) {
  const names = titles.map((t) => (t.number ? `${t.number}${t.part ? `/${t.part}` : ''}` : ''));
  const good = names.every(Boolean) && new Set(names).size === names.length;
  for (const [i, t] of titles.entries()) t.label = good ? names[i] : String(t.index + 1);
}
// All there is to know about a disc, as text to copy when something is wrong.
export function report({ label, drive, said, titles, layout, error, extra = [] }) {
  const lines = [`Disc: ${label}`, `Drive: ${drive}`, '', 'What MakeMKV says:', ...said.map((s) => `  ${s}`), '', 'Titles from MakeMKV:',
    ...titles.map((t) => `  ${t.index + 1}: title ${t.number ?? '?'} on the disc, ${t.seconds} s, ${t.bytes} bytes, ${t.cells ? `${t.cells.length} cells` : 'place unknown'}`), ''];
  if (!layout) return [...lines, `The table of contents could not be read: ${error}`, ''].join('\n');
  const listed = new Set(titles.map((t) => t.number));
  const read = new Set(extra.map((t) => t.number));
  lines.push('Titles in the table of contents:');
  for (const [n, parts] of layout) {
    if (!parts.length) lines.push(`  ${n}: empty`);
    for (const p of parts) {
      const cells = p.cells.map((c) => `${c.first}-${c.last}`);
      lines.push(`  ${n}: ${p.seconds} s, set ${p.cells[0]?.set ?? '?'}, ${cells.length} cells${listed.has(n) && cells.length > 2 ? `: ${cells[0]} ... ${cells.at(-1)}` : `: ${cells.slice(0, 60).join(' ')}${cells.length > 60 ? ' ...' : ''}`}${listed.has(n) ? '' : ` (not listed by MakeMKV${read.has(n) ? ', read by JellyUpload' : ''})`}`);
    }
  }
  lines.push('', `Files, of ${layout.places.size} sectors:`, ...layout.files.filter((f) => /\.(VOB|IFO)$/.test(f.name)).map((f) => `  ${f.name}: sector ${f.sector}, ${f.size} bytes`), '');
  return lines.join('\n');
}
