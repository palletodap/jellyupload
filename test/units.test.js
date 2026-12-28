import { Speed } from '../src/speed.js';
import { Tmdb } from '../src/tmdb.js';
import { mockTmdb } from './mock-tmdb.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/parse.js';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import http from 'node:http';
import { gunzipSync } from 'node:zlib';
import { execute, readMenus } from '../src/menu.js';
import { modelName, systemInfo } from '../src/system.js';
import { decode, drawSelected } from '../src/subpicture.js';
import { titleOf } from '../src/dvd.js';
import { Idle } from '../src/idle.js';
import { Updater } from '../src/update.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { Settings } from '../src/settings.js';
import { makeTrickplay, trickplayDir } from '../src/trickplay.js';
import { episodeFile, findExisting, findSeason, folderName, movieFile } from '../src/naming.js';

const cases = {
  'The.Bear.S02E03.1080p.WEB.h264-GRP.mkv': ['tv', 'The Bear', null, 2, 3, 3],
  'The.Office.US.2005.S01E01E02.mkv': ['tv', 'The Office US', 2005, 1, 1, 2],
  'Show.S01E01-E03.mkv': ['tv', 'Show', null, 1, 1, 3],
  'Show.S01E05-1080p.mkv': ['tv', 'Show', null, 1, 5, 5],
  'Friends 3x07.avi': ['tv', 'Friends', null, 3, 7, 7],
  'Borgen/Season 1/03 - Noget.mkv': ['tv', 'Borgen', null, 1, 3, 3],
  'Borgen (2010)/Sæson 2/S02E04.mkv': ['tv', 'Borgen', 2010, 2, 4, 4],
  'The.Bear.S02.1080p/Subs/The.Bear.S02E03/2_English.srt': ['tv', 'The Bear', null, 2, 3, 3],
  'Dune.Part.Two.2024.2160p.UHD.BluRay.x265.mkv': ['movie', 'Dune Part Two', 2024, null, null, null],
  '2012.2009.1080p.mkv': ['movie', '2012', 2009, null, null, null],
  'Blade Runner 2049 (2017).mkv': ['movie', 'Blade Runner 2049', 2017, null, null, null],
  '1917.mkv': ['movie', '1917', null, null, null, null],
  'Druk.2020.DANISH.1080p/abc-druk.mkv': ['movie', 'Druk', 2020, null, null, null],
  'Alien.1080p.BluRay.mkv': ['movie', 'Alien', null, null, null, null],
};
for (const [path, want] of Object.entries(cases)) {
  test(`parse ${path}`, () => {
    const p = parse(path);
    assert.deepEqual([p.type, p.title, p.year, p.season, p.episode, p.episodeEnd], want);
  });
}
test('subtitles get language and flags', () => {
  const p = parse('Dune.2021.da.forced.srt');
  assert.deepEqual([p.kind, p.lang, p.forced], ['subtitle', 'da', true]);
  assert.equal(movieFile('Dune (2021)', { ...p, name: 'x.srt' }), 'Dune (2021).da.forced.srt');
});
test('folder names follow the library and drop illegal characters', () => {
  const m = { title: 'Alene hjemme 2: Glemt i New York', year: 1992, imdb: 'tt0104431', names: ['Alene hjemme 2: Glemt i New York', 'Home Alone 2: Lost in New York'] };
  assert.equal(folderName(m), 'Alene hjemme 2 - Glemt i New York (1992)');
  assert.equal(folderName(m, 'imdb'), 'Alene hjemme 2 - Glemt i New York (1992) [imdbid-tt0104431]');
  assert.equal(findExisting(['Home Alone 2 - Lost in New York (1992)'], m), 'Home Alone 2 - Lost in New York (1992)');
  assert.ok(!folderName({ title: '../../etc: <x>?', year: 1996 }).includes('/'));
});
test('existing folders are reused, but not with another id', () => {
  const m = { title: 'The Office', year: 2005, imdb: 'tt0386676', tmdb: 2316 };
  assert.equal(findExisting(['The Office (2001)', 'the office (2005)'], m), 'the office (2005)');
  assert.equal(findExisting(['Kontoret [imdbid-tt0386676]', 'The Office (2005)'], m), 'Kontoret [imdbid-tt0386676]');
  assert.equal(findExisting(['The Office (2005) [imdbid-tt9999999]', 'The Office (2001)'], m), null);
  assert.equal(findExisting(['Beyblade: Metal Fight Beyblade (2009) [tmdbid-37807]'], { title: 'Andet navn', year: 2009, tmdb: 37807 }), 'Beyblade: Metal Fight Beyblade (2009) [tmdbid-37807]');
  assert.equal(findExisting(['Langt fra Las Vegas'], { title: 'Langt fra Las Vegas', year: 2001, tmdb: 1 }), 'Langt fra Las Vegas');
  assert.equal(findSeason(['Season 1', 'Season 2'], 2), 'Season 2');
});
test('episode name', () => {
  assert.equal(episodeFile({ title: 'The Bear', year: 2022 }, { name: 'a.mkv', kind: 'video', season: 2, episode: 3, episodeEnd: 3 }, 'Sundae'), 'The Bear (2022) S02E03 - Sundae.mkv');
});
test('folders saved by an older version become libraries', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'jellyupload-old-')), 'settings.json');
  writeFileSync(file, JSON.stringify({ values: { moviesDir: '/film', showsDir: '/serier' } }));
  assert.deepEqual(new Settings(file).libraries().map((l) => [l.type, l.path]), [['movie', '/film'], ['tv', '/serier']]);
});

test('timeline images have the name and form Jellyfin expects', async (t) => {
  assert.equal(trickplayDir('/serier/Show/Season 01/Show S01E02 - Mr. X.mkv'), '/serier/Show/Season 01/Show S01E02 - Mr. X.trickplay/320 - 10x10');
  const dir = mkdtempSync(join(tmpdir(), 'jellyupload-trick-'));
  const video = join(dir, 'v.mkv');
  if (spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=s=72x57:r=1', '-t', '1015', '-aspect', '4:3', '-c:v', 'mpeg4', '-g', '5', video]).error) return t.skip('ffmpeg is not installed');
  assert.equal(await makeTrickplay(video, join(dir, 'tiles')), 2);
  const size = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', join(dir, 'tiles/1.jpg')]).stdout.toString().trim();
  assert.equal(size, '3200,2400');
  await assert.rejects(makeTrickplay(join(dir, 'missing.mkv'), join(dir, 'tiles')), /No such file/);
});

test('updating from the web UI', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'jellyupload-update-'));
  const github = http.createServer((req, res) => res.end(JSON.stringify({ commits: ['Older\n\nDetails', 'Newest'].map((message) => ({ commit: { message } })) }))).listen(0, '127.0.0.1');
  await once(github, 'listening');
  t.after(() => github.close());
  let busy = 'Wait';
  const u = new Updater({ dataDir: dir, busy: () => busy, api: `http://127.0.0.1:${github.address().port}`, unit: join(dir, 'unit'), results: dir, active: join(dir, 'active'), app: dir, boot: join(dir, 'boot'), kernel: '6.1' });
  assert.deepEqual([(await u.state()).supported, (await u.state()).changes], [false, null]);
  await assert.rejects(u.request('update'), /install line/);
  writeFileSync(join(dir, 'unit'), '');
  writeFileSync(join(dir, 'VERSION'), `${'a'.repeat(40)}\n`);
  await assert.rejects(u.request('update'), /Wait/);
  busy = null;
  assert.deepEqual((await u.state()).changes, ['Newest', 'Older']);
  await u.request('update');
  assert.ok(existsSync(join(dir, 'request-update')));
  assert.equal((await u.state()).running, true);

  mkdirSync(join(dir, 'boot'));
  writeFileSync(join(dir, 'boot/vmlinuz-6.2'), '');
  writeFileSync(join(dir, 'status'), 'failed 1700000000\n');
  writeFileSync(join(dir, 'log'), '0/4 Updating Debian\n\n\x1b[1m1/4 Installing packages\x1b[0m\nE: no network\n');
  assert.equal((await u.state()).step, 'Starting');
  spawnSync('rm', [join(dir, 'request-update')]);
  mkdirSync(join(dir, 'active'));
  assert.equal((await u.state()).step, '1/4 Installing packages');
  spawnSync('rm', ['-r', join(dir, 'active')]);
  const state = await u.state();
  assert.deepEqual([state.running, state.result, state.finished, state.restart, state.log.at(-1)], [false, 'failed', 1700000000000, true, 'E: no network']);
});

test('episode descriptions come from the original language when the chosen one has none', async (t) => {
  const server = mockTmdb().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const tmdb = new Tmdb({ key: 'x', language: 'da-DK', base: `http://127.0.0.1:${server.address().port}` });
  assert.equal((await tmdb.season(136315, 2))[1].overview, '');
  assert.equal((await tmdb.season(136315, 2, 'en'))[1].overview, 'About Pasta');
  assert.equal((await tmdb.season(136315, 2, 'da'))[1].overview, '');
});

test('disc menus: where every button leads', async () => {
  // Made with dvdauthor. The buttons go straight to a title, through a hidden menu that reads a register, and to other menus.
  const image = join(mkdtempSync(join(tmpdir(), 'jellyupload-menu-')), 'menu.iso');
  writeFileSync(image, gunzipSync(readFileSync(new URL('menu.iso.gz', import.meta.url))));
  const menus = await readMenus(image);
  assert.deepEqual(menus.map((m) => m.buttons.map((b) => (b.title ? `title ${b.title.number} at ${b.title.sector}` : `menu ${b.menu}`))), [
    ['title 4 at 0', 'menu 1', 'menu 1'],
    ['title 3 at 59133', 'title 1 at 0', 'menu 2'],
    ['title 2 at 29221', 'title 3 at 72949', 'menu 0'],
  ]);
  assert.ok(menus.every((m) => m.video.length && !m.protected));
  // With onMenu the menus are handed over one at a time, in the same order.
  const given = [];
  await readMenus(image, { onMenu: async (m, i) => { given[i] = m.video.length / 2048; } });
  assert.deepEqual(given, menus.map((m) => m.video.length / 2048));
  const { x, y, width, height } = menus[1].buttons[0];
  assert.deepEqual([x, y, width, height].map((n) => n.toFixed(2)), ['0.13', '0.24', '0.57', '0.08']);
});

test('menu commands', () => {
  const memory = { general: new Array(16).fill(0), system: new Array(24).fill(0) };
  const run = (hex) => execute(Buffer.from(hex, 'hex'), memory);
  assert.deepEqual(run('3002000000030000'), { jump: ['title', 3] });
  assert.deepEqual(run('3005000200010000'), { jump: ['set title', 1, 2] });
  assert.equal(run('7100000100050000'), null); // g1 = 5
  assert.equal(memory.general[1], 5);
  assert.deepEqual(run('20a4000100050007'), { jump: ['chain', 7] }); // if g1 == 5
  assert.equal(run('20a4000100060007'), null);
});

test('a menu button is matched with a title in the list', () => {
  const cells = (...list) => list.map(([first, last]) => ({ set: 1, first, last }));
  const titles = [
    { index: 0, number: 1, seconds: 1500, cells: cells([0, 99]) }, { index: 1, number: 2, seconds: 1450, cells: cells([5, 99]) }, // the same episode without the intro
    { index: 2, number: 3, seconds: 1500, cells: cells([100, 199]) }, { index: 3, number: 9, seconds: 3000, cells: cells([0, 99], [100, 199]) },
  ];
  assert.deepEqual(titleOf({ set: 1, number: 1, sector: 0 }, titles), { title: 0, inside: false });
  assert.deepEqual(titleOf({ set: 1, number: 2, sector: 5 }, titles), { title: 0, inside: false });
  assert.deepEqual(titleOf({ set: 1, number: 1, sector: 40 }, titles), { title: 0, inside: true });
  assert.deepEqual(titleOf({ set: 1, number: 9, sector: 100 }, titles), { title: 2, inside: false }); // second half of "play all"
  assert.equal(titleOf({ set: 4, number: 7, sector: 0 }, titles), null);
});

test('text that is only shown on the selected button', () => {
  // 4 x 2 pixels at 10, 20: two of color 1, two of color 2, and a line of color 3.
  const drawing = Buffer.from('001a00079a0003000000070500a00d01401506000400050' + '1ff00', 'hex');
  const { pixels, ...area } = decode(drawing);
  assert.deepEqual(area, { x: 10, y: 20, width: 4, height: 2 });
  assert.deepEqual([...pixels], [1, 1, 2, 2, 3, 3, 3, 3]);

  const sector = Buffer.alloc(2048);
  sector.writeUInt32BE(0x1ba);
  sector.writeUInt32BE(0x1bd, 14);
  sector.writeUInt16BE(4 + drawing.length, 18);
  sector.set([0x80, 0x80, 0, 0x20], 20);
  drawing.copy(sector, 24);
  const rgb = Array.from({ length: 16 }, (_, i) => [i, i, i]);
  const colors = Buffer.from([0x00, 0x50, 0x00, 0xf0]); // only color 1 is visible when selected
  const [first, second, third] = drawSelected(sector, [{ x: [8, 11], y: [20, 21], colors }, { x: [12, 13], y: [20, 21], colors }, { x: [8, 11], y: [20, 21], colors: null }], { stream: 0, rgb });
  assert.deepEqual([first.readUInt32BE(16), first.readUInt32BE(20)], [4, 2]);
  assert.equal(second, null);
  assert.equal(third, null);
});

test('information about the machine', async () => {
  assert.equal(modelName('LENOVO', '10MRS0AB00', 'ThinkCentre M710q'), 'Lenovo ThinkCentre M710q');
  assert.equal(modelName('Dell Inc.', 'OptiPlex 3050', ''), 'Dell OptiPlex 3050');
  assert.equal(modelName('HP', 'HP EliteDesk 800', ''), 'HP EliteDesk 800');
  assert.equal(modelName('To Be Filled By O.E.M.', 'To Be Filled By O.E.M.', ''), null);

  const root = mkdtempSync(join(tmpdir(), 'jellyupload-system-'));
  const put = (path, content) => { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), content); return join(root, path); };
  put('sys/class/hwmon/hwmon0/name', 'acpitz\n');
  put('sys/class/hwmon/hwmon1/name', 'coretemp\n');
  put('sys/class/hwmon/hwmon1/temp1_input', '47600\n');
  put('etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\n');
  put('etc/debian_version', '13.2\n');
  put('proc/meminfo', 'MemTotal:  8000 kB\nMemFree: 1 kB\nMemAvailable:  6000 kB\n');
  const copy = put('stage/a', Buffer.alloc(300000, 1));
  put('stage/rip-b/t.mkv', Buffer.alloc(900000, 1));
  const info = await systemInfo({ stage: join(root, 'stage'), copies: [copy], sys: join(root, 'sys'), etc: join(root, 'etc'), proc: join(root, 'proc') });
  assert.deepEqual([info.temperature, info.system, info.model], [48, 'Debian GNU/Linux 13.2 (trixie)', null]);
  assert.deepEqual(info.memory, { total: 8192000, free: 6144000 });
  assert.ok(info.disk.copies >= 300000 && info.disk.copies < 400000 && info.disk.waiting >= 900000 && info.disk.waiting < 1000000);
  assert.equal(info.disk.free + info.disk.copies + info.disk.waiting + info.disk.other, info.disk.total);
});

test('upload speed', () => {
  const speed = new Speed(1000, 0); // continues a file that was partly sent
  assert.equal(speed.value(500), null);
  for (let t = 100; t <= 10000; t += 100) speed.add(1000 + t * 10, t);
  assert.equal(speed.value(10000), 10000);
  for (let t = 10100; t <= 20000; t += 100) speed.add(101000 + (t - 10000) * 50, t);
  assert.equal(speed.value(20000), 50000); // only the last seconds count
  assert.ok(speed.value(80000) < 5000); // stalled
});

test('copy protected menus', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellyupload-locked-'));
  const plain = gunzipSync(readFileSync(new URL('menu.iso.gz', import.meta.url)));
  writeFileSync(join(dir, 'plain.iso'), plain);
  const locked = Buffer.from(plain);
  for (let at = 0; at < locked.length; at += 2048) if (locked.readUInt32BE(at) === 0x1ba && locked[at + 0x11] === 0xe0) { locked[at + 0x14] |= 0x30; locked.fill(0x55, at + 0x80, at + 2048); }
  writeFileSync(join(dir, 'locked.iso'), locked);
  // Imitates jellyupload-dvdcss by reading the disc that is not protected, a few sectors at a time.
  const program = join(dir, 'dvdcss');
  writeFileSync(program, `#!/usr/bin/env node
    const disc = require('fs').readFileSync(process.argv[2].replace('locked.iso', 'plain.iso'));
    require('readline').createInterface({ input: process.stdin }).on('line', (line) => {
      const [, sector, count] = line.split(' ').map(Number);
      const size = Buffer.alloc(4); size.writeUInt32LE(Math.min(5, count));
      process.stdout.write(Buffer.concat([size, disc.subarray(sector * 2048, (sector + Math.min(5, count)) * 2048)]));
    });`, { mode: 0o755 });
  const broken = join(dir, 'broken');
  writeFileSync(broken, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const expected = await readMenus(join(dir, 'plain.iso'));
  const read = (p) => readMenus(join(dir, 'locked.iso'), { program: p });
  assert.ok((await read(join(dir, 'none'))).every((m) => m.protected && !m.tried && !m.video));
  assert.ok((await read(broken)).every((m) => m.protected && m.tried && !m.video));
  const menus = await read(program);
  assert.ok(menus.every((m, i) => !m.protected && m.video.equals(expected[i].video)));
});

test('turning off when idle', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellyupload-idle-'));
  writeFileSync(join(dir, 'unit'), '');
  mkdirSync(join(dir, 'sessions'));
  const updater = new Updater({ dataDir: dir, busy: () => null, unit: join(dir, 'unit'), active: join(dir, 'active') });
  const queue = { items: new Map(), groups: new Map(), receiving: new Set(), itemsOf: () => [...queue.items.values()] };
  const drives = { working: false };
  const settings = { values: { idleOff: '0' } };
  let time = 0;
  const idle = new Idle({ settings, queue, drives, updater, sessions: join(dir, 'sessions'), now: () => time, every: 1e8 });
  const request = join(dir, 'request-restart');
  const after = async (minutes) => { time += minutes * 60000; await idle.check(); return existsSync(request); };
  assert.equal(await after(1000), false); // off unless chosen
  settings.values.idleOff = '60';
  idle.used();
  assert.equal(await after(54), false);
  assert.equal(idle.state().left, null);
  assert.equal(await after(2), false);
  assert.equal(idle.state().left, 240);
  idle.used();
  assert.equal(idle.state().left, null);

  // Each of these keeps it on, and it waits the whole time again afterwards.
  const item = (i) => [() => queue.items.set('a', i), () => queue.items.clear()];
  for (const [start, stop] of [
    [() => { drives.working = true; }, () => { drives.working = false; }],
    [() => queue.receiving.add('a'), () => queue.receiving.clear()],
    [() => { queue.working = true; }, () => { queue.working = null; }],
    [() => { idle.playing = 1; }, () => { idle.playing = 0; }],
    item({ status: 'queued' }), item({ status: 'review', rip: 'waiting' }),
    [() => { queue.items.set('a', { status: 'review', rip: 'done' }); queue.groups.set('g', { disc: true, auto: true, match: {} }); }, () => { queue.items.clear(); queue.groups.clear(); }],
    [() => mkdirSync(join(dir, 'active')), () => spawnSync('rm', ['-r', join(dir, 'active')])],
    [() => writeFileSync(join(dir, 'sessions/4'), ''), () => spawnSync('rm', [join(dir, 'sessions/4')])],
  ]) {
    start();
    assert.equal(await after(100), false, String(start));
    stop();
    assert.equal(await after(59), false, String(stop));
  }
  queue.items.set('a', { status: 'review', rip: 'done' }); // waits for the user
  queue.items.set('b', { status: 'conflict' });
  assert.equal(await after(2), true);
  assert.equal(readFileSync(request, 'utf8'), 'poweroff');
  assert.equal(idle.state().off, true);
  await updater.request('restart');
  assert.equal(readFileSync(request, 'utf8'), 'restart');
  idle.close();
});
