// Reads the menus of a DVD: what they look like, where the buttons are, and what each button plays.
// A button holds a command for the small computer described in the DVD standard, and often goes through several
// steps before it reaches a title. So the commands are carried out here, just as a player would do it.
import { execFile, spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { withDisc } from './ifo.js';
import { unlock } from './unlock.js';
import { drawSelected } from './subpicture.js';

const SECTOR = 2048;
const MAX_MENUS = 40;
// "Play the movie" often shows an advert first. A button is said to play the film when it comes right after a clip.
const CLIP = 300;
const FILM = 1800;
const MAX_VIDEO = (40 << 20) / SECTOR; // about a minute
const setName = (n) => (n ? `VTS_${String(n).padStart(2, '0')}_0` : 'VIDEO_TS');

// --- Commands ---
const compare = (op, a, b) => [true, (a & b) !== 0, a === b, a !== b, a >= b, a > b, a <= b, a < b][op];
const calculate = (op, a, b) => {
  switch (op) {
    case 1: case 2: return b;
    case 3: return Math.min(a + b, 0xffff);
    case 4: return Math.max(a - b, 0);
    case 5: return Math.min(a * b, 0xffff);
    case 6: return b ? Math.floor(a / b) : 0xffff;
    case 7: return b ? a % b : 0xffff;
    case 8: return 1; // a random number from 1 to b
    case 9: return a & b;
    case 10: return a | b;
    case 11: return a ^ b;
    default: return a;
  }
};
const SUB = ['', 'top cell', 'next cell', 'previous cell', '', 'top program', 'next program', 'previous program', '', 'top chain', 'next chain', 'previous chain', 'up', 'tail', '', '', 'resume'];
// Carries out one 8-byte command. Returns { jump: [name, ...numbers] }, { line } or null for the next one.
export function execute(bytes, { general, system }) {
  const command = bytes.readBigUInt64BE(0);
  const bits = (start, count) => Number((command >> BigInt(start - count + 1)) & ((1n << BigInt(count)) - 1n));
  const register = (n) => (n & 0x80 ? system[n & 0x1f] ?? 0 : general[n & 0x0f]);
  const value = (direct, start) => (direct ? bits(start, 16) : register(bits(start - 8, 8)));
  const op = bits(54, 3);
  const direct = bits(55, 1);
  const change = (register1, register2, number) => {
    const how = bits(59, 4);
    if (how === 2) general[register2] = general[register1];
    general[register1] = calculate(how, general[register1], number);
  };
  const sub = () => { const name = SUB[bits(4, 5)]; return name ? { jump: [name] } : null; };
  const link = () => {
    switch (bits(51, 4)) {
      case 1: return sub();
      case 4: return { jump: ['chain', bits(14, 15)] };
      case 5: return { jump: ['chapter', bits(9, 10)] };
      case 6: return { jump: ['program', bits(6, 7)] };
      case 7: return { jump: ['cell', bits(7, 8)] };
      default: return null;
    }
  };
  const jump = () => {
    const where = bits(23, 2);
    const menu = bits(19, 4);
    switch (bits(51, 4)) {
      case 1: return { jump: ['exit'] };
      case 2: return { jump: ['title', bits(22, 7)] };
      case 3: return { jump: ['set title', bits(22, 7), 1] };
      case 5: return { jump: ['set title', bits(22, 7), bits(41, 10)] };
      case 6: return { jump: [['first'], ['main menu', menu], ['set menu', bits(31, 8), menu], ['main chain', bits(46, 15)]][where] };
      case 8: return { jump: [['first'], ['main menu', menu], ['set menu', 0, menu], ['main chain', bits(46, 15)]][where] };
      default: return null;
    }
  };
  switch (bits(63, 3)) {
    case 0:
      if (!compare(op, register(bits(39, 8)), value(direct, 31))) return null;
      if (bits(51, 4) === 3) system[13] = bits(11, 4);
      return [null, { line: bits(7, 8) }, { line: Infinity }, { line: bits(7, 8) }][bits(51, 4)] ?? null;
    case 1:
      if (bits(60, 1)) return compare(op, register(bits(15, 8)), register(bits(7, 8))) ? jump() : null;
      return compare(op, register(bits(39, 8)), value(direct, 31)) ? link() : null;
    case 2: {
      if (!compare(op, register(bits(15, 8)), register(bits(7, 8)))) return null;
      const set = bits(59, 4);
      const number = value(bits(60, 1), 47);
      if (set === 1) for (const i of [1, 2, 3]) if (bits(47 - i * 8, 1)) system[i] = bits(60, 1) ? bits(46 - i * 8, 7) : general[bits(43 - i * 8, 4)];
      if (set === 2) { system[9] = number; system[10] = bits(23, 8); }
      if (set === 3) general[bits(19, 4)] = number;
      if (set === 6) system[8] = value(bits(60, 1), 31);
      return link();
    }
    case 3:
      if (!compare(op, register(bits(47, 8)), value(direct, 15))) return null;
      change(bits(35, 4), bits(19, 4), value(bits(60, 1), 31));
      return link();
    case 4:
      change(bits(51, 4), bits(35, 4), value(bits(60, 1), 47));
      return compare(op, general[bits(51, 4)], value(direct, 31)) ? sub() : null;
    case 5: case 6: {
      const yes = bits(60, 1) ? compare(op, register(bits(31, 8)), register(bits(23, 8))) : compare(op, register(bits(39, 8)), value(direct, 31));
      if (yes) change(bits(51, 4), bits(35, 4), bits(60, 1) ? bits(47, 16) : register(bits(47, 8)));
      return yes || bits(63, 3) === 6 ? sub() : null;
    }
    default: return null;
  }
}

// --- Tables ---
// A program chain: a list of video cells with commands before, after and between them.
function chain(data) {
  const at = data.readUInt16BE(0xe4);
  const groups = [[], [], []];
  if (at) {
    let next = at + 8;
    groups.forEach((g, i) => { for (let n = data.readUInt16BE(at + i * 2); n > 0; n--, next += 8) g.push(data.subarray(next, next + 8)); });
  }
  const cells = data.subarray(data.readUInt16BE(0xe8));
  const map = data.subarray(data.readUInt16BE(0xe6));
  const bcd = (b) => (b >> 4) * 10 + (b & 15);
  return {
    pre: groups[0], post: groups[1], commands: groups[2], seconds: bcd(data[4]) * 3600 + bcd(data[5]) * 60 + bcd(data[6]),
    next: data.readUInt16BE(0x9c), previous: data.readUInt16BE(0x9e), up: data.readUInt16BE(0xa0),
    programs: Array.from({ length: data[2] }, (_, i) => map[i]), // the first cell of each
    cells: Array.from({ length: data[3] }, (_, i) => ({ still: cells[i * 24 + 2], command: cells[i * 24 + 3], first: cells.readUInt32BE(i * 24 + 8), last: cells.readUInt32BE(i * 24 + 20) })),
    streams: Array.from({ length: 32 }, (_, i) => data.readUInt32BE(0x1c + i * 4)), // drawings laid over the video
    palette: Array.from({ length: 16 }, (_, i) => data.subarray(0xa4 + i * 4 + 1, 0xa4 + i * 4 + 4)),
  };
}
const chains = (data) => Array.from({ length: data.readUInt16BE(0) }, (_, i) => ({ entry: data[8 + i * 8], ...chain(data.subarray(data.readUInt32BE(12 + i * 8))) }));
// The menus in one language: the wanted one if it is there.
function menuChains(ifo, languages) {
  const at = ifo.readUInt32BE(0xc8 + (ifo.toString('latin1', 0, 12) === 'DVDVIDEO-VMG' ? 0 : 8));
  if (!at) return [];
  const table = ifo.subarray(at * SECTOR);
  const units = Array.from({ length: table.readUInt16BE(0) }, (_, i) => ({ language: table.toString('latin1', 8 + i * 8, 10 + i * 8), start: table.readUInt32BE(12 + i * 8) }));
  const unit = languages.map((l) => units.find((u) => u.language === l)).find(Boolean) ?? units[0];
  return unit ? chains(table.subarray(unit.start)) : [];
}

async function readTables({ open, files }, languages) {
  const main = await open('VIDEO_TS.IFO');
  const list = main.subarray(main.readUInt32BE(0xc4) * SECTOR);
  const titles = Array.from({ length: list.readUInt16BE(0) }, (_, i) => ({ number: i + 1, set: list[14 + i * 12], inSet: list[15 + i * 12] }));
  const first = main.readUInt32BE(0x84);
  const describe = (ifo) => ({ menus: menuChains(ifo, languages), height: (ifo[0x100] >> 4) & 3 ? 576 : 480, wide: ((ifo[0x100] >> 2) & 3) === 3 });
  const sets = new Map([[0, { ...describe(main), titles: [], chains: [], chapters: [] }]]);
  for (let n = 1; n <= main.readUInt16BE(0x3e); n++) {
    if (!files.has(`${setName(n)}.IFO`)) continue;
    const ifo = await open(`${setName(n)}.IFO`);
    const table = ifo.subarray(ifo.readUInt32BE(0xc8) * SECTOR);
    const starts = Array.from({ length: table.readUInt16BE(0) }, (_, i) => table.readUInt32BE(8 + i * 4));
    const chapters = starts.map((from, i) => {
      const to = starts[i + 1] ?? table.readUInt32BE(4) + 1;
      return Array.from({ length: Math.max(0, (to - from) >> 2) }, (_, c) => ({ chain: table.readUInt16BE(from + c * 4), program: table.readUInt16BE(from + c * 4 + 2) }));
    });
    sets.set(n, { ...describe(ifo), chains: chains(ifo.subarray(ifo.readUInt32BE(0xcc) * SECTOR)), chapters });
  }
  return { first: first ? chain(main.subarray(first)) : null, titles, sets };
}

// --- Buttons ---
function readButtons(pack) {
  if (pack.readUInt32BE(0x26) !== 0x1bf || pack.readUInt32BE(0x400) !== 0x1bf) return null;
  const info = pack.subarray(0x2d + 96);
  const count = info.readUInt16BE(0) & 3 ? Math.min(info[17] & 63, 36) : 0;
  const buttons = Array.from({ length: count }, (_, i) => {
    const b = info.subarray(46 + i * 18, 64 + i * 18);
    const pair = (at) => [((b[at] & 63) << 4) | (b[at + 1] >> 4), ((b[at + 1] & 3) << 8) | b[at + 2]];
    const group = b[0] >> 6;
    return { x: pair(0), y: pair(3), colors: group ? Buffer.from(info.subarray(14 + group * 8, 18 + group * 8)) : null, command: Buffer.from(b.subarray(10, 18)) };
  });
  return { buttons, next: pack.readUInt32BE(0x407 + 8) + 1 };
}

// --- The player ---
export async function readMenus(path, { languages = ['en'], signal, limit = 60000, onMenu, program, cache } = {}) {
  const until = Date.now() + limit;
  return withDisc(path, async (disc) => {
    const tables = await readTables(disc, languages);
    const file = (set) => disc.files.get(`${setName(set)}.VOB`);
    const seen = new Map();
    // The first part of a menu cell that has buttons.
    const buttonsIn = async (set, cell) => {
      const key = `${set}/${cell.first}`;
      if (seen.has(key)) return seen.get(key);
      let found = null;
      const vob = file(set);
      for (let at = cell.first, tries = 0; vob && at <= cell.last && tries < 400 && Date.now() < until; tries++) {
        signal?.throwIfAborted();
        const part = readButtons(await disc.read(vob.sector + at, SECTOR));
        if (!part) break;
        if (part.buttons.length) { found = { at, buttons: part.buttons }; break; }
        at += part.next;
      }
      seen.set(key, found);
      return found;
    };

    // Plays from a place on the disc until a menu with buttons or a title is reached.
    // A place is { set, kind: 'menu' | 'title' | 'first', chain (from 1), title }.
    const player = async (place, memory, start) => {
      const { sets } = tables;
      const get = () => (place.kind === 'first' ? tables.first : sets.get(place.set)?.[place.kind === 'menu' ? 'menus' : 'chains'][place.chain - 1]);
      const go = (next, how = { from: 'pre' }) => { place = next; return how; };
      const menu = (set, id) => { const n = sets.get(set)?.menus.findIndex((c) => c.entry === (0x80 | id)) ?? -1; return n < 0 ? null : go({ set, kind: 'menu', chain: n + 1 }); };
      const title = (set, inSet, chapter) => {
        const c = sets.get(set)?.chapters[inSet - 1]?.[chapter - 1];
        return c ? go({ set, kind: 'title', chain: c.chain, title: inSet }, chapter > 1 ? { from: 'program', n: c.program } : { from: 'pre' }) : null;
      };
      const follow = ([name, a, b], cell) => {
        const c = get();
        const program = c ? c.programs.findLastIndex((first) => first <= cell) + 1 : 0;
        const other = (n) => (n ? go({ ...place, chain: n }) : null);
        switch (name) {
          case 'top cell': return { from: 'cell', n: cell };
          case 'next cell': return { from: 'cell', n: cell + 1 };
          case 'previous cell': return { from: 'cell', n: cell - 1 };
          case 'top program': return { from: 'program', n: program };
          case 'next program': return { from: 'program', n: program + 1 };
          case 'previous program': return { from: 'program', n: program - 1 };
          case 'top chain': return { from: 'pre' };
          case 'next chain': return other(c.next);
          case 'previous chain': return other(c.previous);
          case 'up': return other(c.up);
          case 'tail': return { from: 'post' };
          case 'chain': return other(a);
          case 'program': return { from: 'program', n: a };
          case 'cell': return { from: 'cell', n: a };
          case 'chapter': return title(place.set, place.title, a);
          case 'title': { const t = tables.titles[a - 1]; return t ? title(t.set, t.inSet, 1) : null; }
          case 'set title': return title(place.set, a, b);
          case 'first': return go({ set: 0, kind: 'first' });
          case 'main menu': return menu(0, a);
          case 'main chain': return go({ set: 0, kind: 'menu', chain: a });
          case 'set menu': return menu(a || place.set, b);
          default: return null; // exit, or back to a film that was never started
        }
      };
      const run = (commands) => {
        for (let line = 1, steps = 0; line <= commands.length && steps < 500; steps++) {
          const result = execute(commands[line - 1], memory);
          if (result?.jump) return result.jump;
          line = result?.line || line + 1;
        }
        return null;
      };

      let how = start.jump ? follow(start.jump, start.cell) : start;
      let clip = null; // an advert or a logo that was passed. It is the answer when no film follows
      const answer = (found) => (clip && !(found?.title && found.seconds >= FILM) ? clip : clip ? { ...found, after: clip.title } : found);
      for (let steps = 0; how && steps < 200; steps++) {
        signal?.throwIfAborted();
        const c = get();
        if (!c) return answer(null);
        if (how.from === 'pre') {
          const jump = run(c.pre);
          how = jump ? follow(jump, 1) : { from: 'cell', n: 1 };
          continue;
        }
        if (how.from === 'program') { how = { from: 'cell', n: c.programs[how.n - 1] ?? Infinity }; continue; }
        if (how.from === 'cell' && c.cells[how.n - 1]) {
          const cell = c.cells[how.n - 1];
          if (place.kind === 'title') {
            // A very short title is often only a stop on the way to the real one.
            if (c.seconds >= 60) {
              const found = { title: { set: place.set, inSet: place.title, chain: place.chain, sector: cell.first }, seconds: c.seconds };
              if (c.seconds >= CLIP) return answer(found);
              clip ??= found;
            }
          } else {
            const found = await buttonsIn(place.set, cell);
            if (found) return answer({ menu: { place: { ...place }, cell: how.n, ...found, palette: c.palette, streams: c.streams } });
          }
          how = { from: 'after', n: how.n };
          continue;
        }
        if (how.from === 'after') {
          const cell = c.cells[how.n - 1];
          const jump = cell.command && c.commands[cell.command - 1] ? run([c.commands[cell.command - 1]]) : null;
          how = jump ? follow(jump, how.n) : { from: 'cell', n: how.n + 1 };
          continue;
        }
        const jump = run(c.post);
        how = jump ? follow(jump, c.cells.length) : c.next ? go({ ...place, chain: c.next }) : null;
      }
      return answer(null);
    };

    // What is shown while nobody presses anything: the rest of the cell and the next ones with the same buttons.
    const extend = async (menu) => {
      const { cells } = tables.sets.get(menu.place.set).menus[menu.place.chain - 1];
      const same = (found) => !found || (found.buttons.length === menu.buttons.length && found.buttons.every((b, i) => b.command.equals(menu.buttons[i].command)));
      menu.ranges = [[menu.at, cells[menu.cell - 1].last]];
      let n = menu.cell;
      for (; !cells[n - 1].still && !cells[n - 1].command && cells[n]; n++) {
        if (!same(await buttonsIn(menu.place.set, cells[n]))) break;
        menu.ranges.push([cells[n].first, cells[n].last]);
      }
      menu.end = n;
      return cells[n - 1].still === 255 ? null : n; // the cell after which the disc goes on by itself
    };

    const code = (text) => (text.charCodeAt(0) << 8) | text.charCodeAt(1);
    const fresh = () => {
      const system = new Array(24).fill(0);
      Object.assign(system, { 0: code(languages[0]), 1: 15, 2: 62, 3: 1, 4: 1, 5: 1, 7: 1, 8: 1024, 12: code('US'), 13: 15, 14: 0x100, 16: code(languages[0]), 18: code(languages[0]), 20: 2 });
      return { general: new Array(16).fill(0), system };
    };
    const copy = (m) => ({ general: [...m.general], system: [...m.system] });

    const menus = [];
    const add = (found, memory) => {
      const { place, cell } = found;
      const key = `${place.set}/${place.kind}/${place.chain}`;
      let index = menus.findIndex((m) => m.key === key && m.cell <= cell && cell <= (m.end ?? m.cell));
      if (index < 0 && menus.length < MAX_MENUS) index = menus.push({ key, ...found, memory: copy(memory) }) - 1;
      return index;
    };
    // Press every button in every menu that can be reached, from the start of the disc and from each menu there is.
    const starts = [...(tables.first ? [{ set: 0, kind: 'first' }] : []), ...[...tables.sets].flatMap(([set, s]) => s.menus.map((_, i) => ({ set, kind: 'menu', chain: i + 1 })))];
    let done = 0;
    for (const place of starts) {
      if (Date.now() > until) break;
      if (menus.some((m) => m.place.kind === place.kind && m.place.set === place.set && m.place.chain === place.chain)) continue;
      const memory = fresh();
      const found = await player(place, memory, { from: 'pre' });
      if (found?.menu) add(found.menu, memory);
      for (; done < menus.length; done++) {
        const m = menus[done];
        const end = await extend(m);
        if (end) {
          const own = copy(m.memory);
          const later = await player({ ...m.place }, own, { from: 'after', n: end });
          if (later?.menu) add(later.menu, own);
        }
        for (const [i, b] of m.buttons.entries()) {
          const own = copy(m.memory);
          own.system[8] = (i + 1) << 10;
          const jump = execute(b.command, own)?.jump;
          const target = jump ? await player({ ...m.place }, own, { jump, cell: m.cell }) : null;
          if (target?.title) { b.title = target.title; b.after = target.after ?? null; }
          else if (target?.menu) b.menu = add(target.menu, own);
        }
      }
    }

    const numbers = new Map(tables.titles.map((t) => [`${t.set}/${t.inSet}`, t.number]));
    const numberOf = (t) => numbers.get(`${t.set}/${t.inSet}`) ?? null;
    return Promise.all(menus.map(async (m) => {
      const { height } = tables.sets.get(m.place.set);
      const result = { buttons: m.buttons.map((b) => ({
        x: b.x[0] / 720, y: b.y[0] / height, width: (b.x[1] - b.x[0]) / 720, height: (b.y[1] - b.y[0]) / height,
        title: b.title ? { set: b.title.set, sector: b.title.sector, number: numberOf(b.title), ...(b.after && { after: numberOf(b.after) }) } : null, menu: b.menu >= 0 ? b.menu : null,
      })), palette: m.palette, video: null, protected: false };
      return [m, result];
    })).then(async (list) => {
      const began = Date.now();
      let key; // for copy protected menus, when that has been installed
      for (const [index, [m, result]] of list.entries()) {
        const spent = Date.now() - began;
        if (spent > limit * 2) break;
        signal?.throwIfAborted();
        // The whole menu, since names and numbers can fade in late. Only the beginning when time is running out.
        const most = spent < limit ? MAX_VIDEO : 2048;
        const { sector } = file(m.place.set);
        const collect = async (read) => {
          const parts = [];
          let size = 0;
          for (const [first, last] of m.ranges) {
            for (let at = first; at <= last && size < most;) {
              const { next } = readButtons(await disc.read(sector + at, SECTOR)) ?? {};
              if (!next || next > 4096) break;
              signal?.throwIfAborted();
              parts.push(await read(sector + at, Math.min(next, last - at + 1)));
              at += next; size += next;
            }
          }
          const video = Buffer.concat(parts);
          for (let at = 0; at < video.length; at += SECTOR) if (video[at + 0x11] === 0xe0 && video[at + 0x14] & 0x30) return null;
          return video;
        };
        const attempt = (read) => collect(read).catch((e) => { if (signal?.aborted) throw e; return null; });
        result.video = await attempt((at, count) => disc.read(at, count * SECTOR));
        if (!result.video) {
          key ??= await unlock(path, { program, cache, signal });
          if (key) result.video = await attempt((at, count) => key.read(sector, at, count));
          result.protected = !result.video;
          result.tried = Boolean(key);
        }
        if (result.video) {
          const used = m.streams.find((s) => s >>> 31) ?? 0;
          const stream = (used >>> (tables.sets.get(m.place.set).wide ? 16 : 24)) & 31;
          drawSelected(result.video, m.buttons, { stream, rgb: m.palette.map(toRgb) }).forEach((look, i) => { result.buttons[i].look = look; });
        }
        if (onMenu) { await onMenu(result, index); result.video = null; } // one at a time, to save memory
      }
      key?.close();
      return list.map(([, result]) => result);
    });
  });
}

const lengthOf = (path) => new Promise((resolve) => {
  execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], (e, out) => resolve(Number(out) || 0));
});
export const toRgb = ([y, cr, cb]) => {
  const l = 1.164 * (y - 16);
  return [l + 1.596 * (cr - 128), l - 0.813 * (cr - 128) - 0.391 * (cb - 128), l + 2.018 * (cb - 128)].map((v) => Math.max(0, Math.min(255, Math.round(v))));
};
// Makes `${to}.jpg` and, when the menu moves, `${to}.mp4`. Returns { picture, video }.
// The text is sometimes drawn as subtitles, so those are included when they can be read.
export async function drawMenu({ video, palette }, to, signal) {
  const color = (c) => toRgb(c).map((v) => v.toString(16).padStart(2, '0')).join('');
  const run = (args, input) => new Promise((resolve) => {
    const child = spawn('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['pipe', 'ignore', 'ignore'], signal, killSignal: 'SIGKILL' });
    child.on('error', () => resolve(false));
    child.on('close', (code) => resolve(code === 0));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
  const mp4 = `${to}.mp4`;
  const look = 'yadif=deint=interlaced,scale=trunc(ih*dar/2)*2:ih,setsar=1,format=yuv420p';
  const encode = (filter) => run(['-palette', palette.map(color).join(','), '-f', 'mpeg', '-i', 'pipe:0', ...filter, '-an', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-g', '25', '-movflags', '+faststart', mp4], video);
  if (!(await encode(['-filter_complex', `[0:v:0][0:s:0]overlay,${look}`]) || await encode(['-map', '0:v:0', '-vf', look]))) return { picture: false, video: false };
  const length = await lengthOf(mp4);
  const moves = length >= 1;
  // Late enough for the text to be there, but before the menu fades out again.
  const picture = await run([...(moves ? ['-ss', String(length * 0.7)] : []), '-i', mp4, ...(moves ? ['-frames:v', '1'] : []), '-update', '1', '-q:v', '4', `${to}.jpg`]);
  if (!moves) await rm(mp4, { force: true });
  return { picture, video: moves };
}
