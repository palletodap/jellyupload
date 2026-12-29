// How long the rest of a disc takes. A drive turns the disc at much the same rate all the way, so it reads faster the further
// out it is: from the middle outwards, and on discs with two layers also inwards again. Work is the time a part of the disc
// takes in a drive that reads one sector a second at a radius of 1 mm; how fast this drive gets through it is measured, and
// remembered for each part of the disc, as some drives are held back and read at the same speed everywhere.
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

// The disc in rings, from the first sector to the last. A drive has one list for discs with one layer and one for two.
const RINGS = 24;
const kindOf = (size) => (size > ONE * 1.01 ? 'two' : 'one');
const lengthOf = (size) => (size > ONE * 1.01 ? size : ONE);
// What the drive gets through in each ring, as far as it is known.
function ratesOf(memory, size) {
  const known = memory[kindOf(size)] ?? {};
  const other = Object.values(memory[kindOf(size) === 'one' ? 'two' : 'one'] ?? {}).map((r) => r.rate);
  const rings = Object.keys(known).map(Number);
  if (!rings.length && !other.length) return null;
  return Array.from({ length: RINGS }, (_, n) => (rings.length ? known[rings.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a))].rate : other.reduce((a, b) => a + b) / other.length));
}
const KNOWN = 60000; // what has been learned counts as much as a minute of reading

const ENOUGH = 10000;
const MEMORY = 180000;
const GAP = 10000; // a guess, until the first one has been seen
// The rate is an average for the whole disc that follows the last minutes. A slow start on a title or a scratch moves it a
// little, and only what lasts moves it much. The time between two titles is learned by itself, and is part of the time left.
export class Eta {
  // `memory` belongs to the drive and is kept from disc to disc: how fast it reads in each ring, and the time between titles.
  // Titles read in one go follow each other faster than those read one by one.
  constructor(size, memory = {}) {
    const rates = ratesOf(memory, size);
    Object.assign(this, { size, memory, rates, mode: 'single', rate: rates ? 1 : 0, time: rates ? KNOWN : 0, pieces: null, ended: null, rings: {} });
  }
  get gap() { return this.memory[this.mode]?.time ?? GAP; }
  // The work, or the seconds it takes this drive when that is known. `rate` is then how this disc compares with the others.
  effort(pieces, part = 1) {
    if (!this.rates) return workOf(pieces, this.size, part);
    const ring = lengthOf(this.size) / RINGS;
    let left = pieces.reduce((sum, [from, to]) => sum + to - from, 0) * part;
    let sum = 0;
    for (const [from, to] of pieces) {
      const end = from + Math.min(left, to - from);
      if (end <= from) break;
      for (let at = from; at < end;) {
        const n = Math.min(RINGS - 1, Math.floor(at / ring + 1e-9));
        const stop = n === RINGS - 1 ? end : Math.min(end, (n + 1) * ring);
        sum += workOf([[at, stop]], this.size) / this.rates[n];
        at = stop;
      }
      left -= end - from;
    }
    return sum;
  }
  ringAt(part) {
    let left = this.pieces.reduce((sum, [from, to]) => sum + to - from, 0) * part;
    for (const [from, to] of this.pieces) {
      if (left <= to - from) return Math.min(RINGS - 1, Math.floor((from + left) / lengthOf(this.size) * RINGS));
      left -= to - from;
    }
    return RINGS - 1;
  }
  // Remembers how fast this disc was read. Returns false when there was too little to learn from.
  remember() {
    let learned = false;
    for (const [n, { time, work }] of Object.entries(this.rings)) {
      if (time < ENOUGH || work <= 0) continue;
      const known = (this.memory[kindOf(this.size)] ??= {})[n] ??= { rate: 0, seen: 0 };
      known.seen++;
      known.rate += (work / time * 1000 - known.rate) * Math.max(0.3, 1 / known.seen);
      learned = true;
    }
    this.rings = {};
    return learned;
  }
  // The next title.
  begin(pieces, now = performance.now()) { this.end(now); Object.assign(this, { pieces, part: 0, at: null, work: 0, raw: 0, moved: false }); }
  // The title has been read. What follows is the time until the next one gives something.
  end(now = performance.now()) {
    if (this.pieces && this.moved) this.ended = this.part >= 1 ? this.at : now;
    this.pieces = null;
  }
  add(part, now = performance.now()) {
    if (!this.pieces) return;
    if (this.part >= 1 && this.moved) return;
    this.part = part;
    const work = this.effort(this.pieces, part);
    if (!this.moved) {
      this.moved = this.at !== null && work > this.work;
      if (!this.moved) { Object.assign(this, { at: now, work, raw: workOf(this.pieces, this.size, part) }); return; }
      if (this.ended !== null) this.learn(this.at - this.ended);
      this.ended = null;
    }
    this.measure(work, now);
  }
  learn(time) {
    const known = this.memory[this.mode] ??= { time, seen: 0 };
    known.seen++;
    known.time += (time - known.time) * Math.max(0.3, 1 / known.seen);
  }
  measure(work, now) {
    const passed = now - this.at;
    if (passed < 500 && this.part < 1) return;
    if (passed <= 0) return;
    const raw = workOf(this.pieces, this.size, this.part);
    const ring = this.rings[this.ringAt(this.part)] ??= { time: 0, work: 0 };
    ring.time += passed;
    ring.work += raw - this.raw;
    this.time += passed;
    this.rate += ((work - this.work) / passed * 1000 - this.rate) * Math.max(passed / this.time, 1 - Math.exp(-passed / MEMORY));
    Object.assign(this, { at: now, work, raw });
  }
  // Seconds for the rest of this title and `others`, or null until enough has been read.
  left(others, now = performance.now()) {
    const read = this.pieces ? this.effort(this.pieces, this.part) : 0;
    if (this.pieces && this.moved && this.part < 1) this.measure(read, now); // time also passes when nothing comes through
    if (this.time < ENOUGH || this.rate <= 0) return null;
    const work = (this.pieces ? this.effort(this.pieces) - read : 0) + others.reduce((sum, p) => sum + this.effort(p), 0);
    let wait = others.length * this.gap;
    if (this.ended !== null && (this.pieces || others.length)) wait += Math.max(0, this.gap - (now - this.ended)) - (this.pieces ? 0 : this.gap); // in the middle of one
    return Math.round(work / this.rate + wait / 1000);
  }
}
