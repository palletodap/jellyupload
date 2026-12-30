// The part of a DVD menu that is only shown on the button that is selected: a drawing in four colors, laid over
// the video, where every button has its own colors for "selected". Text can be hidden there until then.
import { crc32, deflateSync } from 'node:zlib';

// The drawings in a piece of video, for one of up to 32 streams.
export function* packets(video, stream) {
  let parts = [];
  let size = 0;
  for (let sector = 0; sector + 2048 <= video.length; sector += 2048) {
    const end = sector + 2048;
    for (let at = sector + 14 + (video[sector + 13] & 7); at + 9 < end && video.readUIntBE(at, 3) === 1;) {
      const next = at + 6 + video.readUInt16BE(at + 4);
      if (video[at + 3] === 0xbd && next <= end) {
        const from = at + 9 + video[at + 8];
        if (video[from] === (0x20 | stream)) {
          if (video[at + 7] & 0x80) { parts = []; size = 0; } // a new drawing starts here
          parts.push(video.subarray(from + 1, next));
          size += next - from - 1;
          const all = Buffer.concat(parts);
          if (size >= 4 && size >= all.readUInt16BE(0)) { yield all.subarray(0, all.readUInt16BE(0)); parts = []; size = 0; }
        }
      }
      at = next;
    }
  }
}

// Returns { x, y, width, height, pixels }, where every pixel is 0 to 3.
export function decode(data) {
  let area = null;
  let lines = null;
  for (let at = data.readUInt16BE(2), last = -1; at > last && at + 4 <= data.length;) {
    last = at;
    const next = data.readUInt16BE(at + 2);
    for (let p = at + 4; p < data.length && data[p] !== 0xff;) {
      const command = data[p++];
      if (command === 3 || command === 4) p += 2;
      else if (command === 5) {
        const [a, b, c, d, e, f] = data.subarray(p, p + 6);
        area = { x: (a << 4) | (b >> 4), right: ((b & 15) << 8) | c, y: (d << 4) | (e >> 4), bottom: ((e & 15) << 8) | f };
        p += 6;
      } else if (command === 6) { lines = [data.readUInt16BE(p), data.readUInt16BE(p + 2)]; p += 4; }
      else if (command === 7) p += data.readUInt16BE(p);
      else if (command > 7) break;
    }
    at = next;
  }
  if (!area || !lines) return null;
  const width = area.right - area.x + 1;
  const height = area.bottom - area.y + 1;
  if (width < 1 || height < 1 || width > 720 || height > 576) return null;
  const pixels = Buffer.alloc(width * height);
  const places = lines.map((l) => l * 2); // counted in half bytes
  const half = (field) => { const n = places[field]++; const b = data[n >> 1] ?? 0; return n & 1 ? b & 15 : b >> 4; };
  for (let y = 0; y < height; y++) {
    const field = y & 1;
    for (let x = 0; x < width;) {
      let code = half(field);
      for (let least = 4; code < least && least <= 0x40; least *= 4) code = (code << 4) | half(field);
      const length = code >> 2 || width - x;
      pixels.fill(code & 3, y * width + x, y * width + Math.min(width, x + length));
      x += length;
    }
    places[field] += places[field] & 1;
  }
  return { x: area.x, y: area.y, width, height, pixels };
}

// How a subtitle looks and how long it is shown: { colors, solid } for each of the four, and `from` and `to` in milliseconds.
export function describe(data) {
  const look = { colors: [0, 0, 0, 0], solid: [0, 0, 0, 0], from: 0, to: null, forced: false };
  const four = (at) => [data[at + 1] & 15, data[at + 1] >> 4, data[at] & 15, data[at] >> 4];
  for (let at = data.readUInt16BE(2), last = -1; at > last && at + 4 <= data.length;) {
    last = at;
    const time = data.readUInt16BE(at) * 1024 / 90;
    const next = data.readUInt16BE(at + 2);
    for (let p = at + 4; p < data.length && data[p] !== 0xff;) {
      const command = data[p++];
      if (command === 0) look.forced = true;
      else if (command === 1) look.from = time;
      else if (command === 2) look.to = time;
      else if (command === 3) { look.colors = four(p); p += 2; }
      else if (command === 4) { const solid = four(p); if (solid.some(Boolean)) look.solid = solid; p += 2; } // it can fade out at the end
      else if (command === 5) p += 6;
      else if (command === 6) p += 4;
      else if (command === 7) p += data.readUInt16BE(p);
      else break;
    }
    at = next;
  }
  return look;
}

export function png(width, height, rgba) {
  const chunk = (name, body) => {
    const data = Buffer.concat([Buffer.from(name), body]);
    const out = Buffer.alloc(data.length + 8);
    out.writeUInt32BE(body.length);
    data.copy(out, 4);
    out.writeUInt32BE(crc32(data), data.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width);
  head.writeUInt32BE(height, 4);
  head.set([8, 6], 8);
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) rgba.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

// What each button looks like when it is selected, as a PNG the size of the button, or null when nothing is drawn.
// A button is { x: [from, to], y: [from, to], colors }, where `colors` holds four colors and how solid each one is.
export function drawSelected(video, buttons, { stream, rgb }) {
  const read = (n) => [...packets(video, n)].map((p) => { try { return decode(p); } catch { return null; } }).filter(Boolean);
  let drawings = read(stream);
  for (let n = 0; n < 4 && !drawings.length; n++) drawings = read(n);
  return buttons.map(({ x, y, colors }) => {
    if (!colors) return null;
    const looks = [3, 2, 1, 0].map((i) => { const n = (at) => (i & 1 ? colors[at] >> 4 : colors[at] & 15); return [...rgb[n(i > 1 ? 0 : 1)], n(i > 1 ? 2 : 3) * 17]; }).reverse();
    const width = x[1] - x[0] + 1;
    const height = y[1] - y[0] + 1;
    let best = null;
    let most = 0;
    for (const d of drawings) { // drawings can follow each other; the fullest one says the most
      const rgba = Buffer.alloc(width * height * 4);
      let count = 0;
      for (let row = Math.max(y[0], d.y); row <= y[1] && row < d.y + d.height; row++) {
        for (let col = Math.max(x[0], d.x); col <= x[1] && col < d.x + d.width; col++) {
          const look = looks[d.pixels[(row - d.y) * d.width + col - d.x]];
          if (!look[3]) continue;
          rgba.set(look, ((row - y[0]) * width + col - x[0]) * 4);
          count++;
        }
      }
      if (count > most) { most = count; best = rgba; }
    }
    return best && png(width, height, best);
  });
}
