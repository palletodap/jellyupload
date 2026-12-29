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
const GAP = 10000; // a guess, until the first one has been seen
// The rate is an average for the whole disc that follows the last minutes. A slow start on a title or a scratch moves it a
// little, and only what lasts moves it much. The time between two titles is learned by itself, and is part of the time left.
export class Eta {
  // `gaps` is kept by the drive from disc to disc. Titles read in one go follow each other faster than those read one by one.
  constructor(size, gaps = {}) { Object.assign(this, { size, gaps, mode: 'single', rate: 0, time: 0, pieces: null, ended: null }); }
  get gap() { return this.gaps[this.mode]?.time ?? GAP; }
  // The next title.
  begin(pieces, now = performance.now()) { this.end(now); Object.assign(this, { pieces, part: 0, at: null, work: 0, moved: false }); }
  // The title has been read. What follows is the time until the next one gives something.
  end(now = performance.now()) {
    if (this.pieces && this.moved) this.ended = this.part >= 1 ? this.at : now;
    this.pieces = null;
  }
  add(part, now = performance.now()) {
    if (!this.pieces) return;
    if (this.part >= 1 && this.moved) return;
    this.part = part;
    const work = workOf(this.pieces, this.size, part);
    if (!this.moved) {
      this.moved = this.at !== null && work > this.work;
      if (!this.moved) { Object.assign(this, { at: now, work }); return; }
      if (this.ended !== null) this.learn(this.at - this.ended);
      this.ended = null;
    }
    this.measure(work, now);
  }
  learn(time) {
    const known = this.gaps[this.mode] ??= { time, seen: 0 };
    known.seen++;
    known.time += (time - known.time) * Math.max(0.3, 1 / known.seen);
  }
  measure(work, now) {
    const passed = now - this.at;
    if (passed < 500 && this.part < 1) return;
    if (passed <= 0) return;
    this.time += passed;
    this.rate += ((work - this.work) / passed * 1000 - this.rate) * Math.max(passed / this.time, 1 - Math.exp(-passed / MEMORY));
    Object.assign(this, { at: now, work });
  }
  // Seconds for the rest of this title and `others`, or null until enough has been read.
  left(others, now = performance.now()) {
    const read = this.pieces ? workOf(this.pieces, this.size, this.part) : 0;
    if (this.pieces && this.moved && this.part < 1) this.measure(read, now); // time also passes when nothing comes through
    if (this.time < ENOUGH || this.rate <= 0) return null;
    const work = (this.pieces ? workOf(this.pieces, this.size) - read : 0) + others.reduce((sum, p) => sum + workOf(p, this.size), 0);
    let wait = others.length * this.gap;
    if (this.ended !== null && (this.pieces || others.length)) wait += Math.max(0, this.gap - (now - this.ended)) - (this.pieces ? 0 : this.gap); // in the middle of one
    return Math.round(work / this.rate + wait / 1000);
  }
}
