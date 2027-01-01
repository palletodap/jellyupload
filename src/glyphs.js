// A letter looks the same all through a film. So every letter is cut out, those that look alike are put together, and what Tesseract
// read most often for them is what they are. One wrong reading of a letter is then put right by all the others.

const MANY = 3; // a letter must have been seen this many times
const SURE = 0.75; // and been read the same this often
const TWINS = ['I', 'l']; // these can be the very same drawing

// The separate drawings in the picture, where pixels that touch belong together.
function pieces(ink, width, height) {
  const seen = new Uint8Array(ink.length);
  const out = [];
  for (let start = 0; start < ink.length; start++) {
    if (seen[start] || ink[start] <= 0.5) continue;
    const p = { dots: [], left: width, right: 0, top: height, bottom: 0 };
    const todo = [start];
    seen[start] = 1;
    while (todo.length) {
      const at = todo.pop();
      const x = at % width;
      const y = (at - x) / width;
      p.dots.push([x, y]);
      p.left = Math.min(p.left, x); p.right = Math.max(p.right, x); p.top = Math.min(p.top, y); p.bottom = Math.max(p.bottom, y);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
        const next = ny * width + nx;
        if (!seen[next] && ink[next] > 0.5) { seen[next] = 1; todo.push(next); }
      }
    }
    out.push(p);
  }
  return out;
}
const commonest = (list) => { const n = new Map(); for (const v of list) n.set(v, (n.get(v) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; };

// Two lines that touch, such as a g above a tall letter, part where there is the least ink. `usual` is how tall a line is in this film.
export function part(ink, width, bands, usual) {
  return bands.flatMap((b) => {
    if (b.bottom - b.top + 1 < usual * 1.6) return [b];
    const from = Math.round(b.top + (b.bottom - b.top) * 0.35);
    const to = Math.round(b.top + (b.bottom - b.top) * 0.65);
    let least = [Infinity, from];
    for (let y = from; y <= to; y++) { const sum = ink.subarray(y * width, (y + 1) * width).reduce((s, v) => s + v, 0); if (sum < least[0]) least = [sum, y]; }
    return [{ top: b.top, bottom: least[1] }, { top: least[1] + 1, bottom: b.bottom }];
  });
}
// The letters in a picture, line by line and from left to right. `lines` are the lines, and `lean` is how much slanted letters lean.
export function letters(ink, width, height, lines, lean, usual) {
  const all = pieces(ink, width, height);
  return lines.map((line, n) => {
    const mine = all.filter((p) => { const m = (p.top + p.bottom) / 2; return m >= (n ? lines[n - 1].bottom + 0.5 : -1) && m < line.bottom + 0.5; });
    const middle = (line.top + line.bottom) / 2;
    for (const p of mine) {
      const xs = p.dots.map(([x, y]) => x - lean * (middle - y));
      p.from = Math.min(...xs); p.to = Math.max(...xs);
    }
    mine.sort((a, b) => a.from - b.from);
    // The dot over an i, and the two parts of a question mark.
    const found = [];
    for (const p of mine) {
      const under = found.slice(-3).find((g) => {
        const shared = Math.min(g.to, p.to) - Math.max(g.from, p.from) + 1;
        return shared > 0.5 * (Math.min(g.to - g.from, p.to - p.from) + 1) && (p.bottom < g.top || p.top > g.bottom);
      });
      if (!under) { found.push(p); continue; }
      under.dots.push(...p.dots);
      under.pieces = (under.pieces ?? 1) + 1;
      for (const [k, f] of [['left', Math.min], ['from', Math.min], ['top', Math.min], ['right', Math.max], ['to', Math.max], ['bottom', Math.max]]) under[k] = f(under[k], p[k]);
    }
    const base = commonest(found.filter((g) => g.bottom - g.top > usual * 0.3).map((g) => g.bottom)) ?? line.bottom;
    return found.map((g, k) => {
      const [w, h] = [g.right - g.left + 1, g.bottom - g.top + 1];
      const shape = new Uint8Array(w * h);
      for (const [x, y] of g.dots) shape[(y - g.top) * w + x - g.left] = 1;
      return { w, h, pieces: g.pieces ?? 1, shape, size: g.dots.length, low: g.bottom - base, gap: k ? g.from - found[k - 1].to : 0 };
    });
  }).filter((l) => l.length);
}

// Gives every letter in the film a `kind`. Those of the same kind look the same.
function sort(films) {
  const shelves = new Map();
  for (const g of films.flat(2)) {
    const key = `${g.w}x${g.h}/${g.pieces}`;
    if (!shelves.has(key)) shelves.set(key, []);
    const shelf = shelves.get(key);
    const room = Math.max(1, g.size * 0.06);
    g.kind = shelf.find((k) => {
      if (Math.abs(k.low - g.low) > 1) return false;
      let differ = 0;
      for (let n = 0; n < g.shape.length; n++) if (g.shape[n] !== k.shape[n] && ++differ > room) return false;
      return true;
    });
    if (!g.kind) { g.kind = { shape: g.shape, low: g.low, votes: new Map(), sum: 0 }; shelf.push(g.kind); }
  }
}
const split = (word) => [...word.replace(/"/g, "''")]; // a quotation mark is two drawings
function label(kind) {
  if (kind.sum < MANY) return null;
  const order = [...kind.votes].sort((a, b) => b[1] - a[1]);
  if (order[0][1] / kind.sum >= SURE) return order[0][0];
  const twins = TWINS.reduce((s, t) => s + (kind.votes.get(t) ?? 0), 0);
  return twins / kind.sum >= 0.5 && TWINS.includes(order[0][0]) ? TWINS : null;
}
const fits = (l, char) => (Array.isArray(l) ? l.includes(char) : l === char);

// `films` is the letters in every subtitle, and `reads` what Tesseract read, several times for each. Returns a function that takes the
// number of a subtitle and the text so far, and gives { text, sure }, or null when the letters do not tell enough.
export function learn(films, reads) {
  sort(films);
  // How wide the space between two words is: what goes best with the readings.
  const gaps = [];
  const vote = (g, text) => { g.kind.votes.set(text, (g.kind.votes.get(text) ?? 0) + 1); g.kind.sum++; };
  films.forEach((lines, n) => {
    for (const read of reads[n]) {
      const rows = read.text.split('\n');
      if (rows.length !== lines.length) continue;
      lines.forEach((line, i) => {
        const words = rows[i].split(' ').map(split);
        if (words.flat().length !== line.length) return;
        let at = 0;
        for (const word of words) word.forEach((char, k) => { if (at) gaps.push([line[at].gap, k === 0]); vote(line[at++], char); });
      });
    }
  });
  if (gaps.length < 50) return () => null;
  gaps.sort((a, b) => a[0] - b[0]);
  let wrong = gaps.filter(([, space]) => !space).length;
  let least = [wrong, 0];
  gaps.forEach(([gap, space], n) => {
    wrong += space ? 1 : -1;
    const next = gaps[n + 1]?.[0] ?? gap;
    if (next > gap && wrong < least[0]) least = [wrong, (gap + next) / 2];
  });
  const space = least[1];
  const cut = (line) => { const words = []; for (const g of line) { if (!words.length || g.gap > space) words.push([]); words.at(-1).push(g); } return words; };
  // Two letters that touch are one drawing. When all the others in the word are known, what is left is those two.
  films.forEach((lines, n) => {
    for (const read of reads[n]) {
      const rows = read.text.split('\n');
      if (rows.length !== lines.length) continue;
      lines.forEach((line, i) => {
        const words = rows[i].split(' ').map(split);
        const drawn = cut(line);
        if (words.length !== drawn.length) return;
        drawn.forEach((word, k) => {
          const text = words[k];
          if (text.length <= word.length) return;
          let a = 0;
          let b = 0;
          while (a < word.length && fits(label(word[a].kind), text[a])) a++;
          while (b < word.length - a && fits(label(word.at(-1 - b).kind), text.at(-1 - b))) b++;
          if (a + b === word.length - 1 && text.length - a - b < 4) vote(word[a], text.slice(a, text.length - b).join(''));
        });
      });
    }
  });
  return (n, now) => {
    const lines = films[n];
    const rows = now.split('\n');
    let sure = true;
    const text = lines.map((line, i) => {
      const before = rows.length === lines.length ? rows[i] : '';
      const flat = split(before.replaceAll(' ', ''));
      // The spaces are where they were read, and only measured when that does not fit.
      let start = 0;
      const words = flat.length === line.length ? before.split(' ').map((w) => line.slice(start, start += split(w).length)) : cut(line);
      // What was read for each drawing, from this or any other of the readings with the right number of letters.
      const others = [flat, ...reads[n].map((r) => r.text.split('\n')).filter((r) => r.length === lines.length).map((r) => split(r[i].replaceAll(' ', '')))].filter((r) => r.length === line.length);
      let at = 0;
      let known = true;
      const out = words.map((word) => word.map((g) => {
        const l = label(g.kind);
        const read = others.map((r) => r[at]);
        at++;
        if (typeof l === 'string') return l;
        if (l) return read.find((c) => l.includes(c)) ?? 'l'; // tidied up afterwards
        known = false;
        return read[0] ?? null;
      }));
      if (!known) sure = false;
      if (out.flat().includes(null)) return null;
      return out.map((w) => w.join('')).join(' ').replace(/''/g, '"');
    });
    return text.includes(null) ? null : { text: text.join('\n'), sure };
  };
}
