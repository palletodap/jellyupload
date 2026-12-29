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

const WINDOW = 60000;
const ENOUGH = 10000;
export class Eta {
  constructor(size) { this.size = size; this.rate = null; }
  // The next title. The time between titles does not count.
  begin(pieces) { this.pieces = pieces; this.part = 0; this.marks = []; this.moved = false; }
  add(part, now = performance.now()) {
    if (!this.pieces) return;
    this.part = part;
    const work = workOf(this.pieces, this.size, part);
    // Finding the start of a title is not reading.
    if (!this.moved) { this.moved = this.marks.length > 0 && work > this.marks[0][1]; if (!this.moved) { this.marks = [[now, work]]; return; } }
    if (now - this.marks.at(-1)[0] < 500) return;
    this.marks.push([now, work]);
    while (this.marks.length > 2 && now - this.marks[1][0] >= WINDOW) this.marks.shift();
  }
  end() { this.pieces = null; }
  // Seconds for the rest of this title and `others`, or null until enough has been read. Once known, it stays known: while a
  // new title starts or the drive stands still, the last measured rate is used.
  left(others, now = performance.now()) {
    const first = this.marks?.[0];
    if (this.pieces && this.moved && now - first[0] >= ENOUGH) {
      const rate = (workOf(this.pieces, this.size, this.part) - first[1]) / (now - first[0]) * 1000;
      if (rate > 0) this.rate = rate;
    }
    if (!this.rate) return null;
    const work = (this.pieces ? workOf(this.pieces, this.size) - workOf(this.pieces, this.size, this.part) : 0) + others.reduce((sum, p) => sum + workOf(p, this.size), 0);
    return Math.round(work / this.rate);
  }
}
