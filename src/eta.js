// How long the rest of a disc takes. A drive turns the disc at much the same rate all the way, so it reads faster the further
// out it is: from the middle outwards, and on discs with two layers also inwards again. Work is the time a part of the disc
// takes in a drive that reads one sector a second at a radius of 1 mm; how fast this drive gets through it is measured.
const [INNER, OUTER] = [24, 58]; // mm
const [ONE, TWO] = [2295104, 2084960]; // sectors in a layer, on discs with one and two layers

const radius = (x) => Math.sqrt(INNER ** 2 + Math.min(1, Math.max(0, x)) * (OUTER ** 2 - INNER ** 2));
// The work before a sector.
function until(sector, size) {
  const two = size > ONE * 1.01;
  const layer = two ? TWO : ONE;
  const one = (s) => 2 * layer / (OUTER ** 2 - INNER ** 2) * (radius(s / layer) - INNER);
  const middle = two ? size / 2 : Infinity;
  return sector <= middle ? one(sector) : 2 * one(middle) - one(Math.max(0, size - sector));
}
// The work for the first `part` of some pieces of the disc, [from, to] in sectors.
export function workOf(pieces, size, part = 1) {
  let left = pieces.reduce((sum, [from, to]) => sum + to - from, 0) * part;
  let work = 0;
  for (const [from, to] of pieces) {
    const n = Math.min(left, to - from);
    if (n <= 0) break;
    work += until(from + n, size) - until(from, size);
    left -= n;
  }
  return work;
}

// Where a title is on the disc. `places` is what readLayout found. Without it, the titles are taken to follow each other.
export function piecesOf(title, titles, places) {
  if (title.cells?.length && places && title.cells.every((c) => places.starts.has(c.set))) return title.cells.map((c) => [places.starts.get(c.set) + c.first, places.starts.get(c.set) + c.last + 1]);
  const from = titles.filter((t) => t.index < title.index).reduce((sum, t) => sum + t.bytes, 0) / 2048;
  return [[from, from + title.bytes / 2048]];
}

const ENOUGH = 10000;
const MEMORY = 180000;
// The rate is an average for the whole disc that follows the last minutes. A slow start on a title or a scratch moves it a
// little, and only what lasts moves it much.
export class Eta {
  constructor(size) { Object.assign(this, { size, rate: 0, time: 0, pieces: null }); }
  // The next title. The time between titles does not count, and neither does finding the start of it.
  begin(pieces) { Object.assign(this, { pieces, part: 0, at: null, work: 0, moved: false }); }
  add(part, now = performance.now()) {
    if (!this.pieces) return;
    this.part = part;
    const work = workOf(this.pieces, this.size, part);
    if (!this.moved) {
      this.moved = this.at !== null && work > this.work;
      if (!this.moved) { Object.assign(this, { at: now, work }); return; }
    }
    this.measure(work, now);
  }
  measure(work, now) {
    const passed = now - this.at;
    if (passed < 500) return;
    this.time += passed;
    this.rate += ((work - this.work) / passed * 1000 - this.rate) * Math.max(passed / this.time, 1 - Math.exp(-passed / MEMORY));
    Object.assign(this, { at: now, work });
  }
  end() { this.pieces = null; }
  // Seconds for the rest of this title and `others`, or null until enough has been read.
  left(others, now = performance.now()) {
    const read = this.pieces ? workOf(this.pieces, this.size, this.part) : 0;
    if (this.pieces && this.moved) this.measure(read, now); // time also passes when nothing comes through
    if (this.time < ENOUGH || this.rate <= 0) return null;
    const work = (this.pieces ? workOf(this.pieces, this.size) - read : 0) + others.reduce((sum, p) => sum + workOf(p, this.size), 0);
    return Math.round(work / this.rate);
  }
}
