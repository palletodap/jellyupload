// Subtitles on a DVD are small pictures. Here they are read and become text, which browsers can show. PP-OCR reads all of them twice, Tesseract
// helps with those that were not read the same, and in the end the letters of the whole film are compared.
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { learn, letters, part } from './glyphs.js';
import { decode, describe, packets, png } from './subpicture.js';

const MODELS = { da: 'dan', en: 'eng', no: 'nor', sv: 'swe', fi: 'fin', is: 'isl', de: 'deu', fr: 'fra', es: 'spa', it: 'ita', nl: 'nld' };
const UNSURE = 40; // how sure Tesseract must be of a text that was read the same way twice, from 0 to 100
// Letters that are wide on the disc are read better when they are made narrower. How much is different from disc to disc.
const WIDTHS = [0.78, 0.48];
const pause = () => new Promise((resolve) => { setImmediate(resolve); }); // so that the page answers while a film is read
const score = (r) => r.sure + r.least; // one bad word matters, also in a long line
// The same subtitle, read in two to four widths. Mistakes are seldom the same, so what is read twice is right. Otherwise the user must look.
const alike = (a, b) => a.replace(/(\.\.\.) /g, '$1') === b.replace(/(\.\.\.) /g, '$1'); // the space there is hard to see
const bare = (word) => word.toLowerCase().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
// `known` holds the words that were read well elsewhere in the film.
export function agree(reads, known = new Set()) {
  const best = [...reads].sort((a, b) => score(b) - score(a));
  const twice = best.find((r, n) => r.text && best.some((o, m) => m !== n && alike(o.text, r.text)));
  if (twice) return { text: twice.text, hard: twice.sure < UNSURE };
  const lines = best.map((r) => r.text.split('\n'));
  if (!best[0].text || lines.some((l) => l.length !== lines[0].length)) return { text: best[0].text, hard: true };
  // Each line may have been read twice, or each word in it.
  let sure = best[0].sure >= UNSURE;
  const text = lines[0].map((_, i) => {
    const same = lines.find((l, n) => lines.some((o, m) => m !== n && alike(o[i], l[i])))?.[i];
    if (same) return same;
    const split = lines.map((l) => l[i].split(' '));
    const sizes = split.map((w) => split.filter((o) => o.length === w.length).length);
    const group = split.filter((w) => w.length === split[sizes.indexOf(Math.max(...sizes))].length);
    return group[0].map((_, k) => {
      const votes = new Map();
      for (const w of group) votes.set(w[k], (votes.get(w[k]) ?? 0) + 1);
      const [first, second] = [...votes].sort((a, b) => b[1] - a[1]);
      if (first[1] > 1 && first[1] > (second?.[1] ?? 0)) return first[0];
      const real = [...votes.keys()].filter((w) => bare(w).length > 2 && known.has(bare(w)));
      if (real.length === 1) return real[0];
      if (votes.size > 1 || group.length < 2) sure = false;
      return first[0];
    }).join(' ');
  }).join('\n');
  return { text, hard: !sure };
}
const SCALE = 2; // larger letters gave more mistakes, not fewer
const EDGE = 24;

const run = (command, args, signal) => new Promise((resolve, reject) => {
  execFile('nice', ['-n', '15', command, ...args], { signal, killSignal: 'SIGKILL', maxBuffer: 2 ** 27, env: { ...process.env, OMP_THREAD_LIMIT: '1', LC_ALL: 'C.UTF-8' } }, (e, out) => (e ? reject(e) : resolve(out)));
});
// The languages that can be read on this machine.
export async function readable() {
  const out = await run('tesseract', ['--list-langs']).catch(() => '');
  const have = new Set(out.split('\n').map((l) => l.trim()));
  return Object.keys(MODELS).filter((l) => have.has(MODELS[l]));
}

const clock = (text) => { const [h, m, s, ms] = text.split(':').map(Number); return ((h * 60 + m) * 60 + s) * 1000 + ms; };
export function parseIdx(text) {
  const palette = (/^palette:\s*(.+)$/m.exec(text)?.[1] ?? '').split(',').map((c) => Number.parseInt(c, 16)).map((c) => (Number.isFinite(c) ? [c >> 16 & 255, c >> 8 & 255, c & 255] : [128, 128, 128]));
  while (palette.length < 16) palette.push([128, 128, 128]);
  const stream = Number(/^id:.*index:\s*(\d+)/m.exec(text)?.[1] ?? 0);
  const times = [...text.matchAll(/^timestamp:\s*([\d:]+),\s*filepos:\s*([0-9a-f]+)/gim)].map((m) => ({ time: clock(m[1]), at: Number.parseInt(m[2], 16) }));
  const height = Number(/^size:\s*\d+x(\d+)/m.exec(text)?.[1]) || 576;
  return { palette, stream, times, height };
}
// One picture can have text both at the top and at the bottom. Those are two subtitles, shown at the same time.
const GAP = 80;
export function apart(s) {
  const { width, height, pixels, y } = s.picture;
  const inked = Array.from({ length: height }, (_, row) => pixels.subarray(row * width, (row + 1) * width).some((p) => s.look.solid[p]));
  const parts = [];
  for (let row = 0, last = -Infinity; row < height; row++) if (inked[row]) {
    if (row - last > GAP) parts.push([row, row]);
    parts.at(-1)[1] = last = row;
  }
  return parts.map(([a, b]) => ({ ...s, picture: { ...s.picture, y: y + a, height: b - a + 1, pixels: pixels.subarray(a * width, (b + 1) * width) } }));
}
// Every subtitle: when it is shown, in milliseconds, and its picture.
export function subtitles(idx, sub) {
  const { palette, times, height } = parseIdx(idx);
  const list = [];
  for (const [n, { time, at }] of times.entries()) {
    const piece = sub.subarray(at, times[n + 1]?.at ?? sub.length);
    const from = piece.length > 0x18 ? piece[0x0e + 9 + piece[0x16]] & 31 : 0;
    let picture = null;
    let look = null;
    for (const data of packets(piece, from)) { try { picture = decode(data); look = describe(data); } catch { picture = null; } break; }
    if (!picture) continue;
    list.push({ from: time + look.from, to: look.to === null || look.to <= look.from ? null : time + look.to, picture, look });
  }
  for (const [n, s] of list.entries()) {
    const next = list[n + 1]?.from ?? Infinity;
    s.to = Math.min(s.to ?? s.from + 6000, Math.max(next, s.from + 1)); // it stays until the next one, when the disc does not say
  }
  return { palette, list: list.flatMap(apart).map((s) => ({ ...s, top: s.picture.y + s.picture.height / 2 < height * 0.4 })) };
}

// Tesseract knows upright letters best: a slanted I becomes ! or /, and l becomes f. So slanted words are made upright first.
// A line of text is from `top` to `bottom`. Dots and rings above the letters belong to the line below them.
function bands(ink, width, height) {
  const found = [];
  for (let y = 0, on = false; y < height; y++) {
    const inked = ink.subarray(y * width, (y + 1) * width).some((v) => v > 0.5);
    if (inked && !on) found.push({ top: y, bottom: y });
    if (inked) found.at(-1).bottom = y;
    on = inked;
  }
  const tall = Math.max(0, ...found.map((b) => b.bottom - b.top + 1));
  const out = [];
  let above = null;
  for (const b of found) {
    if (b.bottom - b.top + 1 < tall * 0.35) { above ??= b.top; continue; }
    out.push({ top: above ?? b.top, bottom: b.bottom });
    above = null;
  }
  return out;
}
// Upright letters have clear edges when everything in a column is added up. This tells how clear, after moving the top of the letters `lean` to the left.
function edges(ink, width, { top, bottom }, from, to, lean) {
  const middle = (top + bottom) / 2;
  const room = Math.ceil(Math.abs(lean) * (bottom - top)) + 2;
  const sums = new Float64Array(to - from + 1 + room * 2);
  for (let y = top; y <= bottom; y++) {
    const move = room - lean * (middle - y);
    const whole = Math.floor(move);
    const part = move - whole;
    for (let x = from; x <= to; x++) {
      const v = ink[y * width + x];
      if (!v) continue;
      sums[x - from + whole] += v * (1 - part);
      sums[x - from + whole + 1] += v * part;
    }
  }
  let sum = 0;
  for (let n = 1; n < sums.length; n++) sum += (sums[n] - sums[n - 1]) ** 2;
  return sum;
}
const CLEAR = 1.25;
const inkOf = ({ picture, look }, palette, way) => {
  const ink = [0, 1, 2, 3].map((i) => {
    if (!look.solid[i]) return 0;
    if (way !== 'light') return i === way ? 1 : 0;
    const [r, g, b] = palette[look.colors[i]];
    return (0.3 * r + 0.59 * g + 0.11 * b) / 255 * (look.solid[i] / 15);
  });
  return Float32Array.from(picture.pixels, (p) => ink[p]);
};
// How much the slanted letters lean in these subtitles, or 0 when there are none. It is the same all through a film.
export function leaning(list, palette, way) {
  const found = [];
  for (const s of list) {
    const { width, height } = s.picture;
    const ink = inkOf(s, palette, way);
    for (const band of bands(ink, width, height)) {
      const upright = edges(ink, width, band, 0, width - 1, 0) * CLEAR;
      let best = [upright, 0];
      for (let lean = 0.1; lean < 0.42; lean += 0.02) { const clear = edges(ink, width, band, 0, width - 1, lean); if (clear > best[0]) best = [clear, lean]; }
      if (best[1]) found.push(best[1]);
    }
  }
  return found.length > 1 ? found.sort((a, b) => a - b)[found.length >> 1] : 0;
}
// Which words lean: for every line, its parts from left to right.
function slanted(ink, width, height, lean) {
  return bands(ink, width, height).map((band) => {
    const tall = band.bottom - band.top + 1;
    const line = edges(ink, width, band, 0, width - 1, lean) / edges(ink, width, band, 0, width - 1, 0);
    const columns = [];
    for (let x = 0; x < width; x++) for (let y = band.top; y <= band.bottom; y++) if (ink[y * width + x] > 0.5) { columns.push(x); break; }
    // Some discs have much space between the letters, and then there is even more between the words.
    const gaps = columns.slice(1).map((x, n) => x - columns[n]).filter((g) => g > 1).sort((a, b) => a - b);
    const space = Math.max(4, tall * 0.2, (gaps[gaps.length >> 1] ?? 0) * 1.7);
    const parts = [];
    for (const [n, x] of columns.entries()) {
      if (!n || x - columns[n - 1] > space) parts.push({ from: x, to: x });
      parts.at(-1).to = x;
    }
    for (const p of parts) p.word = edges(ink, width, band, p.from, p.to, lean) / edges(ink, width, band, p.from, p.to, 0);
    for (const [n, p] of parts.entries()) {
      // A single / leans by itself, so one letter alone goes with the word next to it.
      const near = p.to - p.from < tall * 0.8 ? [parts[n - 1], parts[n + 1]].filter((o) => o && o.to - o.from >= tall * 0.8) : [];
      const clear = near.length ? Math.max(...near.map((o) => o.word)) : p.to - p.from < tall * 0.8 ? line : p.word;
      p.lean = clear > CLEAR || (p.word > 1 / CLEAR && line > 1) ? lean : 0;
      p.end = parts[n + 1] ? (p.to + parts[n + 1].from) / 2 : Infinity;
    }
    return { ...band, middle: (band.top + band.bottom) / 2, parts };
  });
}

// Black text on white. `way` tells what is text: 'light' for what is bright on the screen, or the number of one of the four colors.
export function draw({ picture, look }, palette, way, wide = 1, lean = 0) {
  const { width, height } = picture;
  const ink = inkOf({ picture, look }, palette, way);
  const lines = lean ? slanted(ink, width, height, lean) : [];
  const [w, h] = [Math.round(width * SCALE * wide) + EDGE * 2, height * SCALE + EDGE * 2];
  const out = Buffer.alloc(w * h, 255);
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : ink[y * width + x]);
  for (let y = EDGE; y < h - EDGE; y++) {
    const sy = (y - EDGE + 0.5) / SCALE - 0.5;
    const [y0, fy] = [Math.floor(sy), sy - Math.floor(sy)];
    const line = lines.find((l) => sy > l.top - 1 && sy < l.bottom + 1);
    let n = 0;
    for (let x = EDGE; x < w - EDGE; x++) {
      let sx = (x - EDGE + 0.5) / (SCALE * wide) - 0.5;
      if (line) {
        while (sx > line.parts[n].end) n++;
        const part = line.parts[n];
        sx += part.lean * (line.middle - sy);
        if (part.lean && (sx < part.from - 1 || sx > part.to + 1)) continue; // this belongs to the next word
      }
      const [x0, fx] = [Math.floor(sx), sx - Math.floor(sx)];
      const v = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
      out[y * w + x] = 255 - Math.round(v * 255);
    }
  }
  return Buffer.concat([Buffer.from(`P5\n${w} ${h}\n255\n`), out]);
}

// What Tesseract often gets wrong in subtitles. Only what is safe in every language.
export const tidy = (line) => line.replace(/[|¦]/g, 'I').replace(/(?<=^(?:- ?)?)[!{}/](?= \p{L})/u, 'I').replace(/[—–]/g, '-').replace(/[“”„]/g, '"').replace(/[‘’`´]/g, "'").replace(/…\.*/g, '...')
  .replace(/(?<![\p{L}])II(?=l)/gu, 'Il').replace(/(?<=\p{Ll})I(?=\p{Ll}|\b)/gu, 'l').replace(/(?<![\p{L}\p{N}'])l(?=[\s,.!?]|$)/gu, 'I').replace(/^- ?-(?=\p{L})/u, '--').replace(/^-(?!-) ?(?=\S)/, '- ')
  // An apostrophe between two letters, I've and I'm, and three dots at the start.
  .replace(/(?<=[\p{L}[])"(?=\p{L})/gu, "'").replace(/(?<![\p{L}\p{N}])[lI1[]?'(?=(?:ve|m)(?!\p{L}))/gu, "I'").replace(/(?<![\p{L}\p{N}])[l1[]'(?=(?:ll|d)(?!\p{L}))/gu, "I'").replace(/^(- )?\.\.-?(?=\p{L})/u, '$1...')
  // Some letters only differ in size: ...SO we, and so We came.
  .replace(/(?<=^(?:- )?\.\.\. ?)[COSUVWXZ]{2}(?= (?:\p{Ll}|We ))/u, (w) => w.toLowerCase()).replace(/(?<=\p{Ll} )We(?= \p{Ll})/gu, 'we')
  // I and l look the same in many fonts. No word starts with l and a consonant, and hardly any with Ii.
  .replace(/(?<!\p{L})l(?=[bcdfghjkmnpqrstvwxz])/gu, 'I').replace(/(?<!\p{L})I(?=i\p{Ll})/gu, 'l')
  .replace(/\s+([,.!?])(?=\s|$)/g, '$1').replace(/\s+/g, ' ').trim();

// I is a word of its own in English, and i is not.
export const english = (line) => line.replace(/(?<!\p{L})Iam(?!\p{L})/gu, 'I am').replace(/(?<![^\s"([-])[/!|{l1Ii]'[l/I|i!]{2}(?![^\s,.?])/gu, "I'll").replace(/(?<![^\s"([-])i(?=$|[\s,?!]|'(?:m|ll|d|ve)(?!\p{L}))/gu, 'I');

// The curve of a question mark is often seen as a quotation mark or > too. Without a partner it does not belong there.
export function unquote(text) {
  let out = /[<«‹]/.test(text) ? text : text.replace(/([?!]) ?[>»›]+/g, '$1');
  if (!out.includes(']')) out = out.replace(/\[(?=\p{Ll})/gu, 'I'); // a tall letter, and not a bracket
  return (out.match(/"/g) ?? []).length % 2 ? out.replace(/([?!])"/, '$1') : out;
}

const nordic = (line) => line.replace(/(?<!\p{L})AE(?=\p{L})/gu, 'Æ');
const clean = (lines, model) => unquote(lines.map(tidy).map((line) => (model === 'dan' || model === 'nor' ? nordic(line) : line)).map((line) => (model === 'eng' ? english(line) : line)).filter(Boolean).join('\n'));
const together = (lines, model) => {
  const some = lines.filter((l) => l.text);
  const size = some.reduce((sum, l) => sum + l.text.length, 0);
  return { text: clean(some.map((l) => l.text), model), sure: size ? some.reduce((sum, l) => sum + l.sure * l.text.length, 0) / size : 0, least: size ? Math.min(...some.map((l) => l.least)) : 0 };
};
const rowsOf = (s, { top, bottom }) => ({ ...s, picture: { ...s.picture, height: bottom - top + 1, pixels: s.picture.pixels.subarray(top * s.picture.width, (bottom + 1) * s.picture.width) } });
// Lines of text, one in each picture, read by the program in reader.js.
// Also those in words and names from other languages, such as Voilà and señor.
const EXTRA = { en: 'éèêëàâáäçñíïóôöüÉ', da: 'æøåÆØÅéÉèêëàáóöäüçñíïÖÄÜ', no: 'æøåÆØÅéèêòóôÉöäüÖÄÜ', sv: 'åäöÅÄÖéÉüàæøÆØ', fi: 'åäöÅÄÖéšž', is: 'áðéíóúýþæöÁÐÉÍÓÚÝÞÆÖ', de: 'äöüÄÖÜßé', fr: 'àâæçéèêëîïôœùûüÿÀÂÆÇÉÈÊËÎÏÔŒÙÛÜ«»', es: 'áéíóúüñÁÉÍÓÚÜÑ¿¡ç', it: 'àèéìíîòóùúÀÈÉÌÒÙ', nl: 'äëïöüéèêáíóúçÉ' };
async function readLines(pictures, lang, dir, signal, onDone) {
  const PART = 500;
  const out = [];
  for (let n = 0; n < pictures.length; n += PART) {
    signal?.throwIfAborted();
    const file = join(dir, 'lines');
    const all = [];
    for (const make of pictures.slice(n, n + PART)) {
      const { w, h, pixels } = trim(make());
      const head = Buffer.alloc(8);
      head.writeUInt32LE(w);
      head.writeUInt32LE(h, 4);
      all.push(head, pixels);
      if (all.length % 40 === 0) await pause();
    }
    await fs.writeFile(file, Buffer.concat(all));
    const read = JSON.parse(await run(process.execPath, [new URL('reader.js', import.meta.url).pathname, file, EXTRA[lang] ?? ''], signal));
    // A speck above an i looks like an accent far more often than it is one.
    if (lang === 'en' || lang === 'da') for (const r of read) r.text = r.text.replace(/[íï]/g, 'i');
    out.push(...read);
    await fs.rm(file, { force: true });
    onDone(out.length / pictures.length);
  }
  return out;
}
// A line with only a little white around it.
function trim(pgm) {
  const [, w, h] = /^P5\n(\d+) (\d+)\n255\n/.exec(pgm.subarray(0, 40).toString('latin1')).map(Number);
  const grey = pgm.subarray(pgm.length - w * h);
  let [left, right] = [w, 0];
  for (let n = 0; n < grey.length; n++) if (grey[n] < 128) { left = Math.min(left, n % w); right = Math.max(right, n % w); }
  if (left > right) [left, right] = [0, w - 1];
  [left, right] = [Math.max(0, left - 12), Math.min(w - 1, right + 12)];
  const top = EDGE - 8;
  const size = { w: right - left + 1, h: h - top * 2 };
  return { ...size, pixels: Buffer.concat(Array.from({ length: size.h }, (_, y) => grey.subarray((y + top) * w + left, (y + top) * w + right + 1))) };
}

// Reads the words from Tesseract's table: one page for each picture. Returns [{ text, sure }].
function fromTable(table, count, model) {
  const pages = Array.from({ length: count }, () => ({ lines: new Map(), sum: 0, letters: 0, least: 100 }));
  for (const row of table.split('\n')) {
    const f = row.split('\t');
    if (f[0] !== '5' || !f[11]?.trim()) continue;
    const page = pages[f[1] - 1];
    if (!page) continue;
    const key = `${f[2]}/${f[3]}/${f[4]}`;
    page.lines.set(key, [...(page.lines.get(key) ?? []), f[11].trim()]);
    page.sum += Number(f[10]) * f[11].trim().length;
    page.letters += f[11].trim().length;
    if (/[\p{L}\p{N}]/u.test(f[11])) page.least = Math.min(page.least, Number(f[10]));
  }
  return pages.map((p) => ({ text: unquote([...p.lines.values()].map((words) => tidy(words.join(' '))).map((line) => (model === 'eng' ? english(line) : line)).filter(Boolean).join('\n')), sure: p.letters ? p.sum / p.letters : 0, least: p.letters ? p.least : 0 }));
}
// How many lines of text there are in a picture. Dots and rings above the letters are not lines.
export function rows(pgm) {
  const [, head, width] = /^(P5\s+(\d+)\s+\d+\s+\d+\s)/.exec(pgm.toString('latin1', 0, 40));
  const bands = [];
  let tall = 0;
  for (let at = head.length; at <= pgm.length; at += Number(width)) {
    if (at < pgm.length && pgm.subarray(at, at + Number(width)).some((v) => v < 128)) tall++;
    else if (tall) { bands.push(tall); tall = 0; }
  }
  return bands.filter((b) => b > Math.max(...bands) * 0.45).length;
}
async function readPictures(pictures, model, dir, signal, onDone = () => {}) {
  const PAGES = 40; // in one go, since starting Tesseract takes time
  const parts = [];
  for (let n = 0; n < pictures.length; n += PAGES) parts.push(n);
  const out = new Array(pictures.length);
  let done = 0;
  const work = async () => {
    for (let n; (n = parts.shift()) !== undefined;) {
      signal?.throwIfAborted();
      const end = Math.min(pictures.length, n + PAGES);
      const file = (k) => join(dir, `${k}.pgm`);
      // Wide letters on one line can look like several short lines, so Tesseract is told when there is only one.
      const ways = { 6: [], 7: [] };
      for (let k = n; k < end; k++) { const picture = pictures[k](); ways[rows(picture) === 1 ? 7 : 6].push(k); await fs.writeFile(file(k), picture); }
      for (const [way, mine] of Object.entries(ways)) {
        if (!mine.length) continue;
        const list = join(dir, `list-${n}.txt`);
        await fs.writeFile(list, `${mine.map(file).join('\n')}\n`);
        const table = await run('tesseract', [list, 'stdout', '-l', model, '--psm', way, '--dpi', '200', 'tsv'], signal);
        fromTable(table, mine.length, model).forEach((r, i) => { out[mine[i]] = r; });
        await Promise.all([list, ...mine.map(file)].map((f) => fs.rm(f, { force: true })));
      }
      done += end - n;
      onDone(done / pictures.length);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, work));
  return out;
}

const stamp = (ms) => `${[3600000, 60000, 1000].map((n, i) => String(Math.floor(ms / n) % (i ? 60 : 100)).padStart(2, '0')).join(':')},${String(Math.floor(ms % 1000)).padStart(3, '0')}`;
export const toSrt = (list) => list.map((s, n) => `${n + 1}\n${stamp(s.from)} --> ${stamp(s.to)}\n${s.top ? '{\\an8}' : ''}${s.text}\n`).join('\n');
// Only when each line starts, and what it says.
export const fromSrt = (srt) => [...srt.replace(/\r/g, '').matchAll(/^(\d+):(\d\d):(\d\d)[,.](\d{3}) --> .*\n((?:.+\n?)*)/gm)].map(([, h, m, s, ms, text]) => ({ from: ((h * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number(ms), text }));
// Are two lists of subtitles the same? Many discs have them twice, for two shapes of the picture. A few letters may have been read
// differently, but one with sounds for the hard of hearing, or about something else, is not the same.
export function sameText(a, b) {
  const most = Math.max(a.length, b.length);
  if (!most || Math.min(a.length, b.length) < most * 0.95) return false;
  const plain = (l) => l.text.replace(/<[^>]*>|\{[^}]*\}/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  let same = 0;
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    const late = a[i].from - b[j].from;
    if (Math.abs(late) > 1000) { if (late < 0) i++; else j++; continue; }
    const [x, y] = [plain(a[i++]), plain(b[j++])];
    if (x === y || differ(x, y) <= Math.floor(Math.max(x.length, y.length) * 0.15)) same++;
  }
  return same >= most * 0.95;
}
// How many letters have to be changed to make one into the other.
function differ(x, y) {
  let row = Array.from({ length: y.length + 1 }, (_, n) => n);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) next.push(Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[y.length];
}
export const toVtt = (srt) => `WEBVTT\n\n${srt.replace(/\r/g, '').replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2').replace(/^(.+ --> .+)\n\{\\an8\}/gm, '$1 line:5%\n')}`;
// SubStation Alpha: Jellyfin shows an .srt at the bottom always, but puts these where they belong.
export function toAss(list) {
  const time = (ms) => `${Math.floor(ms / 3600000)}:${stamp(ms).slice(3, 8)}.${stamp(ms).slice(9, 11)}`;
  return `[Script Info]
ScriptType: v4.00+
PlayResX: 1024
PlayResY: 576
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,34,&H00F0F0F0,&H00F0F0F0,&H00101010,&H00000000,0,0,0,0,100,100,0,0,1,2,0,2,40,40,30,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${list.map((s) => `Dialogue: 0,${time(s.from)},${time(s.to)},Default,,0,0,0,,${s.top ? '{\\an8}' : ''}${s.text.replace(/[{}\\]/g, '').replace(/\n/g, '\\N')}`).join('\n')}
`;
}

// The files for Jellyfin. `ass` is only there when some of the subtitles are at the top.
export function write(list) {
  const found = list.filter((s) => s.text);
  const top = found.filter((s) => s.top).length;
  return { srt: toSrt(found), ass: top ? toAss(found) : null, top, count: list.length };
}
function toPng(pgm) {
  const [, w, h] = /^P5\n(\d+) (\d+)\n255\n/.exec(pgm.subarray(0, 40).toString('latin1'));
  const grey = pgm.subarray(pgm.length - w * h);
  const rgba = Buffer.alloc(grey.length * 4, 255);
  for (let n = 0; n < grey.length; n++) rgba.fill(grey[n], n * 4, n * 4 + 3);
  return png(Number(w), Number(h), rgba);
}

// Every picture in `base`.idx and `base`.sub as a PNG, when it is asked for. `way` is what `readSubtitles` found.
export async function pictures(base, { way, wide }) {
  const { palette, list } = subtitles(await fs.readFile(`${base}.idx`, 'utf8'), await fs.readFile(`${base}.sub`));
  return (n) => (list[n] ? toPng(draw(list[n], palette, way, wide)) : null);
}

// Reads the subtitles in `base`.idx and `base`.sub. `wide` is how much wider the picture is shown than it is stored.
// Returns what `write` does, and `list` with every subtitle: { from, to, top, text, picture }. The picture is a PNG, and only there
// when the text may be wrong, so that the user can compare. `unsure` is how many that is.
export async function readSubtitles(base, lang, dir, { wide = 1, signal, onProgress = () => {} } = {}) {
  return readAll(subtitles(await fs.readFile(`${base}.idx`, 'utf8'), await fs.readFile(`${base}.sub`)), lang, dir, { wide, signal, onProgress });
}
export async function readAll({ palette, list }, lang, dir, { wide = 1, signal, onProgress = () => {} } = {}) {
  if (!list.length) return { ...write([]), list: [], unsure: 0 };
  await fs.mkdir(dir, { recursive: true });
  // The letters are nearly always the bright part, but not on every disc. A few of the fullest ones tell.
  const sample = [...list].sort((a, b) => b.picture.width * b.picture.height - a.picture.width * a.picture.height).slice(0, Math.min(8, list.length));
  let way = 'light';
  let best = -1;
  for (const w of ['light', 1, 2, 3, 0]) {
    const result = await readPictures(sample.map((s) => () => draw(s, palette, w, wide)), MODELS[lang], dir, signal);
    const sure = result.reduce((sum, r) => sum + (r.text.length > 2 ? r.sure : 0), 0) / result.length;
    if (sure > best + (w === 'light' ? 0 : 5)) { best = sure; way = w; }
    if (best > 85) break;
  }
  const some = Math.ceil(list.length / 200); // a part of the film tells how much it leans
  const lean = leaning(list.filter((_, n) => n % some === 0), palette, way);
  const found = [];
  for (const s of list) {
    const { width, height } = s.picture;
    const ink = inkOf(s, palette, way);
    found.push({ ink, width, height, lines: bands(ink, width, height) });
    if (found.length % 50 === 0) await pause();
  }
  const talls = found.flatMap((f) => f.lines.map((b) => b.bottom - b.top + 1)).sort((a, b) => a - b);
  const usual = talls[talls.length >> 1];
  for (const f of found) f.lines = part(f.ink, f.width, f.lines, usual);
  // Every line is read as it is and made upright, in two widths. Those that are not read the same are read by Tesseract too.
  const ways = [[0.78, lean], [1, 0]];
  const pictures = ways.flatMap(([width, upright]) => list.flatMap((s, n) => found[n].lines.map((l) => () => draw(rowsOf(s, l), palette, way, wide * width, upright))));
  const lines = await readLines(pictures, lang, dir, signal, (p) => onProgress(p * 0.8)).catch((e) => {
    if (signal?.aborted) throw e;
    console.log(`The subtitles are read by Tesseract alone: ${e.message.split('\n').slice(0, 3).join(' ')}`);
    return null;
  });
  let at = 0;
  const reads = list.map(() => []);
  if (lines) for (const _ of ways) for (const [n, f] of found.entries()) reads[n].push(together(lines.slice(at, at += f.lines.length), MODELS[lang]));
  const widths = lines ? WIDTHS : [1, ...WIDTHS, 0.62];
  const differ = [...reads.keys()].filter((n) => !reads[n].length || agree(reads[n]).hard);
  const more = await readPictures(differ.flatMap((n) => widths.map((x) => () => draw(list[n], palette, way, wide * x, lean))), MODELS[lang], dir, signal, (p) => onProgress(0.8 + p * 0.2));
  more.forEach((r, k) => reads[differ[Math.floor(k / widths.length)]].push(r));
  onProgress(1);
  const known = new Set(reads.map((r) => agree(r)).filter((r) => !r.hard).flatMap((r) => r.text.split(/\s+/).map(bare)));
  const cut = [];
  for (const f of found) { cut.push(letters(f.ink, f.width, f.height, f.lines, lean, usual)); if (cut.length % 50 === 0) await pause(); }
  const letter = learn(cut, reads);
  const all = list.map((s, n) => {
    let { text, hard } = agree(reads[n], known);
    const better = letter(n, text);
    if (better) {
      text = clean(better.text.split('\n'), MODELS[lang]);
      if (better.sure) hard = false;
    }
    return { from: s.from, to: s.to, top: s.top, text, picture: hard ? toPng(draw(s, palette, way, wide)) : null };
  });
  return { ...write(all), list: all, unsure: all.filter((s) => s.picture).length, way };
}
