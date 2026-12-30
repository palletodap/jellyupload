// Subtitles on a DVD are small pictures. Here they are read with Tesseract and become text, which browsers can show.
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { decode, describe, packets, png } from './subpicture.js';

const MODELS = { da: 'dan', en: 'eng', no: 'nor', sv: 'swe', fi: 'fin', is: 'isl', de: 'deu', fr: 'fra', es: 'spa', it: 'ita', nl: 'nld' };
const UNSURE = 40; // how sure Tesseract must be of a text that was read the same way twice, from 0 to 100
// Letters that are wide on the disc are read better when they are made narrower. How much is different from disc to disc.
const WIDTHS = [1, 0.78, 0.62, 0.48];
const score = (r) => r.sure + r.least; // one bad word matters, also in a long line
// The same subtitle, read in two to four widths. Mistakes are seldom the same, so what is read twice is right. Otherwise the user must look.
const alike = (a, b) => a.replace(/(\.\.\.) /g, '$1') === b.replace(/(\.\.\.) /g, '$1'); // the space there is hard to see
export function agree(reads) {
  const best = [...reads].sort((a, b) => score(b) - score(a));
  const twice = best.find((r, n) => r.text && best.some((o, m) => m !== n && alike(o.text, r.text)));
  const lines = best.map((r) => r.text.split('\n'));
  if (!twice && lines[0].length > 1 && lines.every((l) => l.length === lines[0].length)) { // each line may have been read twice
    const same = lines[0].map((_, i) => lines.find((l, n) => lines.some((o, m) => m !== n && alike(o[i], l[i])))?.[i]);
    if (same.every(Boolean)) return { text: same.join('\n'), hard: best[0].sure < UNSURE };
  }
  return twice ? { text: twice.text, hard: twice.sure < UNSURE } : { text: best[0].text, hard: true };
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

// Black text on white. `way` tells what is text: 'light' for what is bright on the screen, or the number of one of the four colors.
export function draw({ picture, look }, palette, way, wide = 1) {
  const { width, height, pixels } = picture;
  const ink = [0, 1, 2, 3].map((i) => {
    if (!look.solid[i]) return 0;
    if (way !== 'light') return i === way ? 1 : 0;
    const [r, g, b] = palette[look.colors[i]];
    return (0.3 * r + 0.59 * g + 0.11 * b) / 255 * (look.solid[i] / 15);
  });
  const [w, h] = [Math.round(width * SCALE * wide) + EDGE * 2, height * SCALE + EDGE * 2];
  const out = Buffer.alloc(w * h, 255);
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : ink[pixels[y * width + x]]);
  for (let y = EDGE; y < h - EDGE; y++) {
    const sy = (y - EDGE + 0.5) / SCALE - 0.5;
    const [y0, fy] = [Math.floor(sy), sy - Math.floor(sy)];
    for (let x = EDGE; x < w - EDGE; x++) {
      const sx = (x - EDGE + 0.5) / (SCALE * wide) - 0.5;
      const [x0, fx] = [Math.floor(sx), sx - Math.floor(sx)];
      const v = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
      out[y * w + x] = 255 - Math.round(v * 255);
    }
  }
  return Buffer.concat([Buffer.from(`P5\n${w} ${h}\n255\n`), out]);
}

// What Tesseract often gets wrong in subtitles. Only what is safe in every language.
export const tidy = (line) => line.replace(/[|¦]/g, 'I').replace(/[—–]/g, '-').replace(/[“”„]/g, '"').replace(/[‘’`´]/g, "'").replace(/…\.*/g, '...')
  .replace(/(?<![\p{L}])II(?=l)/gu, 'Il').replace(/(?<=\p{Ll})I(?=\p{Ll}|\b)/gu, 'l').replace(/(?<![\p{L}\p{N}'])l(?=[\s,.!?]|$)/gu, 'I').replace(/^- ?(?=\S)/, '- ')
  // An apostrophe between two letters, I've and I'm, and three dots at the start.
  .replace(/(?<=[\p{L}[])"(?=\p{L})/gu, "'").replace(/(?<![\p{L}\p{N}])[lI1[]?'(?=(?:ve|m)(?!\p{L}))/gu, "I'").replace(/(?<![\p{L}\p{N}])[l1[]'(?=(?:ll|d)(?!\p{L}))/gu, "I'").replace(/^(- )?\.\.-?(?=\p{L})/u, '$1...')
  // Some letters only differ in size: ...SO we, and so We came.
  .replace(/(?<=^(?:- )?\.\.\. ?)[COSUVWXZ]{2}(?= (?:\p{Ll}|We ))/u, (w) => w.toLowerCase()).replace(/(?<=\p{Ll} )We(?= \p{Ll})/gu, 'we').replace(/\s+([,.!?])(?=\s|$)/g, '$1').replace(/\s+/g, ' ').trim();

// The curve of a question mark is often seen as a quotation mark or > too. Without a partner it does not belong there.
export function unquote(text) {
  let out = /[<«‹]/.test(text) ? text : text.replace(/([?!]) ?[>»›]+/g, '$1');
  if (!out.includes(']')) out = out.replace(/\[(?=\p{Ll})/gu, 'I'); // a tall letter, and not a bracket
  return (out.match(/"/g) ?? []).length % 2 ? out.replace(/([?!])"/, '$1') : out;
}

// Reads the words from Tesseract's table: one page for each picture. Returns [{ text, sure }].
function fromTable(table, count) {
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
  return pages.map((p) => ({ text: unquote([...p.lines.values()].map((words) => tidy(words.join(' '))).filter(Boolean).join('\n')), sure: p.letters ? p.sum / p.letters : 0, least: p.letters ? p.least : 0 }));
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
        fromTable(table, mine.length).forEach((r, i) => { out[mine[i]] = r; });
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

// Reads the subtitles in `base`.idx and `base`.sub. `wide` is how much wider the picture is shown than it is stored.
// Returns what `write` does, and `list` with every subtitle: { from, to, top, text, picture }. The picture is a PNG, and only there
// when the text may be wrong, so that the user can compare. `unsure` is how many that is.
export async function readSubtitles(base, lang, dir, { wide = 1, signal, onProgress = () => {} } = {}) {
  const { palette, list } = subtitles(await fs.readFile(`${base}.idx`, 'utf8'), await fs.readFile(`${base}.sub`));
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
  const reader = (widths, items, progress) => readPictures(items.flatMap((s) => widths.map((x) => () => draw(s, palette, way, wide * x))), MODELS[lang], dir, signal, progress);
  const tried = await reader(WIDTHS, sample);
  const total = WIDTHS.map((_, w) => tried.reduce((sum, r, n) => sum + (n % WIDTHS.length === w && r.text ? score(r) : 0), 0));
  const [first, second, ...others] = [...WIDTHS.keys()].sort((a, b) => total[b] - total[a]).map((w) => WIDTHS[w]);
  const twice = await reader([first, second], list, (p) => onProgress(p * 0.9));
  const reads = list.map((_, n) => [twice[n * 2], twice[n * 2 + 1]]);
  for (const width of others) {
    const differ = [...reads.keys()].filter((n) => agree(reads[n]).hard);
    (await reader([width], differ.map((n) => list[n]))).forEach((r, k) => reads[differ[k]].push(r));
  }
  onProgress(1);
  const all = list.map((s, n) => {
    const { text, hard } = agree(reads[n]);
    return { from: s.from, to: s.to, top: s.top, text, picture: hard ? toPng(draw(s, palette, way, wide)) : null };
  });
  return { ...write(all), list: all, unsure: all.filter((s) => s.picture).length };
}
