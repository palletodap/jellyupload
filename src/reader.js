// Reads lines of text with PP-OCR, a small neural network that is good at this kind of letters. It runs as a program of its own, so that
// it can give way to everything else, and its memory is free again afterwards.
//   node reader.js <file with pictures> <extra letters>
// The file holds the pictures one after the other: width, height and then the pixels, 0 is black. The answer is JSON: [{ text, sure, least }].
import { promises as fs } from 'node:fs';
import { availableParallelism } from 'node:os';
import { InferenceSession, Tensor } from 'onnxruntime-node';

const HEIGHT = 48;
const TOGETHER = 12;
const model = new URL('../models/PP-OCRv6_rec_small', import.meta.url).pathname;

const data = await fs.readFile(process.argv[2]);
const pictures = [];
for (let at = 0; at < data.length;) {
  const [w, h] = [data.readUInt32LE(at), data.readUInt32LE(at + 4)];
  pictures.push({ n: pictures.length, w, h, pixels: data.subarray(at + 8, at + 8 + w * h), width: Math.max(16, Math.round(w * HEIGHT / h)) });
  at += 8 + w * h;
}
// It knows thousands of letters, most of them Chinese. Only those that can be there are looked at. Number 0 is "no letter".
const all = ['', ...(await fs.readFile(`${model}.txt`, 'utf8')).split('\n'), ' '];
const wanted = new Set([' ', ...process.argv[3] ?? '']);
const allowed = all.flatMap((c, n) => (n === 0 || /^[!-~]$/.test(c) || wanted.has(c) ? [n] : []));

const session = await InferenceSession.create(`${model}.onnx`, { intraOpNumThreads: Math.max(1, availableParallelism() - 1), logSeverityLevel: 3 });
const out = [];
pictures.sort((a, b) => a.width - b.width);
for (let from = 0; from < pictures.length; from += TOGETHER) {
  const batch = pictures.slice(from, from + TOGETHER);
  const width = Math.ceil(batch.at(-1).width / 8) * 8;
  const input = new Float32Array(batch.length * 3 * HEIGHT * width);
  for (const [b, p] of batch.entries()) {
    for (let y = 0; y < HEIGHT; y++) {
      const sy = Math.min(p.h - 1, Math.max(0, (y + 0.5) * p.h / HEIGHT - 0.5));
      const [y0, fy] = [Math.floor(sy), sy % 1];
      const y1 = Math.min(p.h - 1, y0 + 1);
      for (let x = 0; x < p.width; x++) {
        const sx = Math.min(p.w - 1, Math.max(0, (x + 0.5) * p.w / p.width - 0.5));
        const [x0, fx] = [Math.floor(sx), sx % 1];
        const x1 = Math.min(p.w - 1, x0 + 1);
        const v = (p.pixels[y0 * p.w + x0] * (1 - fx) + p.pixels[y0 * p.w + x1] * fx) * (1 - fy) + (p.pixels[y1 * p.w + x0] * (1 - fx) + p.pixels[y1 * p.w + x1] * fx) * fy;
        for (let c = 0; c < 3; c++) input[((b * 3 + c) * HEIGHT + y) * width + x] = v / 127.5 - 1;
      }
    }
  }
  const result = Object.values(await session.run({ [session.inputNames[0]]: new Tensor('float32', input, [batch.length, 3, HEIGHT, width]) }))[0];
  const [, steps, letters] = result.dims;
  for (const [b, p] of batch.entries()) {
    let text = '';
    let last = 0;
    const chances = [];
    for (let t = 0; t < steps; t++) {
      const row = (b * steps + t) * letters;
      let best = 0;
      for (const n of allowed) if (result.data[row + n] > result.data[row + best]) best = n;
      const chance = result.data[row + best] * 100;
      if (best && best !== last) { text += all[best]; chances.push(chance); } else if (best) chances[chances.length - 1] = Math.max(chances.at(-1), chance);
      last = best;
    }
    out[p.n] = { text: text.replace(/ +/g, ' ').trim(), sure: chances.length ? chances.reduce((a, c) => a + c, 0) / chances.length : 0, least: chances.length ? Math.min(...chances) : 0 };
  }
}
process.stdout.write(JSON.stringify(out));
