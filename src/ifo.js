// Reads a DVD's table of contents: which parts of the disc each title plays. MakeMKV does not tell,
// and some discs have more titles than video, because several titles play the same parts.
import { promises as fs } from 'node:fs';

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

// Returns Map(title number → [{ set, first, last }]), in playing order. Sectors count from the start of the title set.
export async function readLayout(path) {
  return withDisc(path, async ({ open }) => {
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
      const program = chapters.readUInt16BE(chapters.readUInt32BE(8 + (number - 1) * 4));
      const chain = programs.subarray(programs.readUInt32BE(8 + (program - 1) * 8 + 4));
      const cells = chain.subarray(chain.readUInt16BE(0xe8));
      layout.set(n + 1, Array.from({ length: chain[3] }, (_, c) => ({ set, first: cells.readUInt32BE(c * 24 + 8), last: cells.readUInt32BE(c * 24 + 20) })));
    }
    return layout;
  });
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
