import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { judge, translate } from '../src/library.js';
import { Pace, Reformat } from '../src/reformat.js';
import { Queue } from '../src/queue.js';
import { Settings } from '../src/settings.js';
import { doubtful, language } from '../src/tracks.js';
import { finish, Work } from '../src/work.js';

test('the ring goes up all the way, also when a title is done', () => {
  const queue = { items: new Map(), receiving: new Set(), speed: null };
  const made = { rate: 0, paused: false, trouble: null, left: null };
  const reformat = { jobs: [], state() { return { ...made, jobs: this.jobs }; }, pace: () => ({ slots: 1, both: 1, grown: 1, quick: 0.1, alone: null, get: null, send: null, local: false }) };
  let drives = [];
  const work = new Work({ queue, reformat, drives: { state: () => drives } });
  assert.deepEqual(work.state(), { count: 0, part: 1, left: null });
  queue.items.set('a', { id: 'a', size: 1000, rip: 'ripping', ripped: 0.5, status: 'review' });
  queue.items.set('b', { id: 'b', size: 1000, rip: 'waiting', status: 'review' });
  drives = [{ status: 'ripping', left: 90 }];
  const first = work.state();
  assert.deepEqual([first.count, first.part, first.left], [2, 0.1875, 90]);
  // The first is done and waits for the user. It still counts, as far as it goes by itself.
  Object.assign(queue.items.get('a'), { rip: 'done' });
  queue.items.get('b').rip = 'ripping';
  assert.deepEqual([work.state().count, work.state().part], [1, 0.5]);
  // Taken out of the list by the user.
  reformat.jobs.push({ id: 'c', size: 6000, status: 'waiting', part: 0 });
  assert.ok(work.state().part < 0.2);
  assert.equal(work.state().left, null, 'the time is not known, so it is not told');
  reformat.jobs.pop();
  assert.equal(work.state().part, 0.5);
  queue.items.get('b').rip = 'done';
  assert.deepEqual(work.state(), { count: 0, part: 1, left: null });
  // The next time starts from the beginning.
  queue.items.set('d', { id: 'd', size: 1000, received: 1000, sent: 0, status: 'queued' });
  drives = [];
  queue.speed = { value: () => 100 };
  assert.deepEqual(work.state(), { count: 1, part: 0.75, left: 10 });
  work.close();
});

test('the library tells what plays everywhere', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-library-'));
  const root = join(dir, 'shows');
  const put = (path) => { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), 'x'); };
  for (const p of ['Alf/Season 01/Alf S01E01.mkv', 'Alf/Season 01/Alf S01E02.mp4', 'Alf/Season 01/Alf S01E03.mkv', 'Alf/Season 01/Alf S01E03 - Browser.mp4', 'Alf/Season 01/Alf S01E01.srt', 'Alf/trailers/Trailer.mkv', 'Bo/Bo S01E01.mp4', 'Empty/readme.txt', '.jellymaker/originals/Old.mkv', 'Loose.avi']) put(p);
  const settings = new Settings(join(dir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', libraries: [{ type: 'tv', name: 'Shows', path: root }] }));
  const queue = { stage: join(dir, 'stage'), nextCopy: () => null, seek() {}, moveFolders() {} };
  const reformat = new Reformat({ dataDir: dir, settings, queue });
  reformat.pump = () => {};
  const see = async (...more) => Object.fromEntries((await reformat.overview(root, ...more)).titles.map((t) => [t.name, [t.files.length, t.files.filter((f) => f.state === 'plays').length, t.files.filter((f) => f.listed).length]]));
  assert.deepEqual(await see(), { Alf: [3, 2, 0], Bo: [1, 1, 0], Loose: [1, 0, 0] });
  await assert.rejects(reformat.overview(join(root, 'Alf')), /Choose a library/);
  // A whole folder takes only what does not play. One that is ticked by itself is taken anyway.
  const { files, have } = await reformat.expand([join(root, 'Alf')]);
  assert.deepEqual([files.map((f) => f.name), have], [['Alf S01E01.mkv'], 2]);
  assert.equal((await reformat.expand([join(root, 'Bo/Bo S01E01.mp4')])).files.length, 1);
  reformat.add({ files });
  put('Carl/Carl S01E01.mkv');
  assert.deepEqual(await see(), { Alf: [3, 2, 1], Bo: [1, 1, 0], Loose: [1, 0, 0] }, 'kept, but what is in the list is new');
  await new Promise((r) => { setTimeout(r, 5); });
  queue.changedAt = Date.now();
  assert.deepEqual((await see()).Carl, [1, 0, 0], 'looked through again when something was added');
  await reformat.close();
  rmSync(dir, { recursive: true, force: true });
});

const video = (Codec, more) => ({ Type: 'Video', Codec, Width: 720, Height: 576, BitDepth: 8, PixelFormat: 'yuv420p', ...more });
const audio = (Codec, more) => ({ Type: 'Audio', Codec, ...more });
test('what a browser can play as it is', () => {
  const say = (Path, ...MediaStreams) => { const r = judge({ Path, MediaStreams }); return r && [r.state, r.why, r.large]; };
  assert.deepEqual(say('/a.mp4', video('h264'), audio('aac')), ['plays', '', false]);
  assert.deepEqual(say('/a.mp4', video('h264'), audio('ac3'), audio('aac', { IsDefault: true })), ['plays', '', false]);
  assert.deepEqual(say('/a.mp4', video('h264'), audio('ac3')), ['quick', 'Dolby Digital audio', false]);
  assert.deepEqual(say('/a.mkv', video('h264', { Width: 1920, Height: 1080 }), audio('aac')), ['quick', 'MKV file', false]);
  assert.deepEqual(say('/a.mkv', video('mpeg2video', { IsInterlaced: true }), audio('ac3')), ['convert', 'MPEG-2 video', false]);
  assert.deepEqual(say('/a.mp4', video('hevc', { Width: 3840, Height: 2160 }), audio('aac')), ['convert', 'H.265 video', true]);
  assert.deepEqual(say('/a.mkv', video('h264', { BitDepth: 10 }), audio('aac')), ['convert', 'H.264 video, 10 bit', false]);
  assert.deepEqual(say('/a.mkv', video('h264'), audio('dts'), { Type: 'Subtitle', Codec: 'PGSSUB' }), ['quick', 'DTS audio', true]);
  assert.equal(say('/a.mkv'), null);
});
test('paths in Jellyfin become ours', () => {
  const at = (path, ...Locations) => translate([{ ItemId: '1', Name: 'Movies', Locations }, { ItemId: '2', Name: 'Shows', Locations: ['/data/shows'] }], { path, name: 'Movies' });
  assert.equal(at('/srv/media/movies', '/data/movies').path('/data/movies/A (1)/A.mkv'), '/srv/media/movies/A (1)/A.mkv');
  assert.equal(at('/data/movies/kids', '/data/movies').path('/data/movies/B.mkv'), null, 'outside ours');
  assert.equal(at('/data/movies/kids', '/data/movies').path('/data/movies/kids/B.mkv'), '/data/movies/kids/B.mkv');
  assert.equal(at('/movies', 'D:\\Media\\Movies').path('D:\\Media\\Movies\\B\\B.mkv'), '/movies/B/B.mkv');
  assert.equal(at('/movies', '/a/movies', '/b/movies'), null, 'it cannot be told which one');
  assert.equal(at('/movies', '/a/movies').path('/a/movies2/B.mkv'), null);
});
test('the library is read from Jellyfin, and from the files when that does not work', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-jellyfin-'));
  const root = join(dir, 'shows');
  for (const n of [1, 2, 3]) { mkdirSync(join(root, 'Alf (1986)'), { recursive: true }); writeFileSync(join(root, 'Alf (1986)', `Alf S01E0${n}.mkv`), 'x'); }
  let base = '/data/shows';
  const episode = (n, codec) => ({ Id: `e${n}`, Type: 'Episode', Name: `Part ${n}`, SeriesId: 's1', SeriesName: 'Alf', ParentIndexNumber: 1, IndexNumber: n, Path: `${base}/Alf (1986)/Alf S01E0${n}.mkv`,
    MediaSources: [{ Path: `${base}/Alf (1986)/Alf S01E0${n}.mkv`, Size: 9, MediaStreams: [video(codec), audio('ac3')] }, ...(n === 3 ? [{ Path: `${base}/Alf (1986)/Alf S01E03 - Browser.mp4`, Size: 9, MediaStreams: [video('h264'), audio('aac')] }] : [])] });
  let down = false;
  const server = createServer((req, res) => {
    if (down) { res.statusCode = 500; return res.end(); }
    return res.end(JSON.stringify(req.url.startsWith('/Library') ? [{ ItemId: 'l1', Name: 'TV', Locations: [base] }] : { Items: [episode(1, 'mpeg2video'), episode(2, 'h264'), episode(3, 'mpeg2video'), { Id: 'm', Type: 'Episode', Name: 'Not there', LocationType: 'Virtual' }] }));
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  const settings = new Settings(join(dir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', jellyfinUrl: `http://127.0.0.1:${server.address().port}`, jellyfinKey: 'k', libraries: [{ type: 'tv', name: 'Shows', path: root }] }));
  const reformat = new Reformat({ dataDir: dir, settings, queue: { stage: join(dir, 'stage'), nextCopy: () => null, seek() {}, moveFolders() {} } });
  reformat.pump = () => {};
  const { why, titles } = await reformat.overview(root);
  assert.equal(why, null);
  assert.deepEqual(titles.map((t) => [t.name, t.year, t.files.map((f) => [f.season, f.episode, f.state, f.path.startsWith(root)])]), [['Alf', 1986, [[1, 1, 'convert', true], [1, 2, 'quick', true], [1, 3, 'plays', true]]]]);
  const [one, two] = titles[0].files;
  // Only what is on the server is taken.
  const { files, missing } = await reformat.expand([one.path, two.path, join(root, 'Gone', 'Gone.mkv')]);
  assert.deepEqual([files.length, missing], [2, 1]);
  reformat.jobs.push({ id: 'j', path: one.path, status: 'sent' });
  assert.equal((await reformat.overview(root)).titles[0].files[0].state, 'plays', 'known before Jellyfin has looked again');
  base = '/somewhere/else';
  const moved = await reformat.overview(root, true);
  assert.match(moved.why, /was not found/);
  base = '/wrong/shows';
  rmSync(join(root, 'Alf (1986)'), { recursive: true });
  assert.match((await reformat.overview(root, true)).why, /not where Jellyfin says/);
  down = true;
  assert.match((await reformat.overview(root, true)).why, /500/);
  reformat.jobs = [];
  await reformat.close();
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

test('what happens next can be changed until it is sent', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-change-'));
  const settings = new Settings(join(dir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', whenReady: 'nonsense', libraries: [{ type: 'movie', name: 'Movies', path: '/m' }] }));
  const reformat = new Reformat({ dataDir: dir, settings, queue: { stage: join(dir, 'stage'), nextCopy: () => null, seek() {}, moveFolders() {} } });
  reformat.pump = () => {};
  assert.deepEqual(reformat.state().usual, { whenReady: 'many', original: 'one', keepAudio: 'all', keepSubs: 'mine', audioLangs: ['en'], subLangs: ['en'] });
  reformat.add({ files: [{ path: '/m/a.mkv' }, { path: '/m/b.mkv', auto: false, replace: true }, { path: '/m/c.mkv' }], auto: true });
  const look = () => reformat.jobs.map((j) => [j.name[0], j.status, j.auto, j.replace]);
  assert.deepEqual(look(), [['a', 'waiting', true, false], ['b', 'waiting', false, true], ['c', 'waiting', true, false]]);
  const [a, b, c] = reformat.jobs;
  a.status = 'working';
  reformat.change({ ids: [a.id, c.id], replace: true });
  reformat.change({ ids: [a.id], auto: false });
  reformat.change({ ids: [c.id], next: true });
  assert.deepEqual(look(), [['c', 'waiting', true, true], ['a', 'working', false, true], ['b', 'waiting', false, true]]);
  // One that is ready goes when it is told to, and stays when it has not gone yet.
  b.status = 'ready';
  reformat.change({ ids: [b.id], auto: true, replace: false });
  assert.deepEqual([b.status, reformat.files({ ...b, subs: [] })[0].to], ['outbox', '/m/b - Browser.mp4']);
  reformat.change({ ids: [b.id], auto: false });
  assert.equal(b.status, 'ready');
  // Sent only if all is well. Once the subtitles have been checked, it is.
  b.subs = [{ hard: 30, count: 1000 }];
  reformat.change({ ids: [b.id], auto: true, careful: true });
  assert.deepEqual([b.status, b.held], ['ready', true]);
  b.subs[0].checked = true;
  reformat.settle(b);
  assert.deepEqual([b.status, b.held], ['outbox', false]);
  Object.assign(b, { missed: true });
  reformat.change({ ids: [b.id], careful: true });
  assert.equal(b.status, 'ready');
  reformat.change({ ids: [b.id], careful: false });
  assert.equal(b.status, 'outbox');
  // The languages can be changed until it is being made.
  reformat.change({ ids: [c.id], sound: 'mine', text: 'all' });
  assert.deepEqual([c.sound, c.text], ['mine', 'all']);
  assert.throws(() => reformat.change({ ids: [a.id, c.id], sound: 'all' }), /languages/);
  assert.equal(c.sound, 'mine');
  b.status = 'sending';
  assert.throws(() => reformat.change({ ids: [b.id], replace: true }), /too late/);
  Object.assign(b, { status: 'outbox', moved: true });
  assert.throws(() => reformat.change({ ids: [b.id], auto: false }), /too late/);
  assert.throws(() => reformat.change({ ids: ['x'] }), /no longer/);
  rmSync(dir, { recursive: true, force: true });
});

test('the speed is what it is now, and not since the start', () => {
  const pace = new Pace();
  let done = 0;
  let now = null;
  const run = (from, to, speed) => { for (let s = from; s < to; s++) { done += speed; now = pace.add(s * 1000, done); } return now && Math.round(now * 10) / 10; };
  assert.equal(run(0, 10, 2.3), null);
  assert.equal(run(10, 1000, 2.3), 2.3);
  assert.equal(run(1000, 1100, 3.9), 3.9); // the other film is done
  assert.ok(pace.seen.length < 100);
  pace.clear();
  assert.equal(run(1100, 1105, 2), null);
});

test('a disc waits while a film from the library is moved', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-turn-'));
  const settings = new Settings(join(dir, 'settings.json'));
  const queue = new Queue({ dataDir: dir, settings, pollMs: 1e6 });
  const reformat = new Reformat({ dataDir: dir, settings, queue });
  const moved = [];
  queue.canSend = (i) => i.status === 'queued';
  queue.send = async (i) => { moved.push(i.id); i.status = 'done'; };
  for (const id of ['a', 'b']) queue.items.set(id, { id, status: 'queued' });
  let finish;
  const film = reformat.turn(() => new Promise((resolve) => { moved.push('film'); finish = resolve; }));
  queue.kick();
  await new Promise((resolve) => { setTimeout(resolve, 20); });
  assert.deepEqual(moved, ['film']);
  queue.items.delete('a'); // the user takes it out of the line meanwhile
  const first = queue.working;
  finish();
  await film; await first;
  while (queue.working) await queue.working;
  assert.deepEqual(moved, ['film', 'b']);
  await reformat.close(); await queue.close();
  rmSync(dir, { recursive: true });
});

test('a language is known by its codes, and by what others call it', () => {
  const is = (code, ...texts) => assert.deepEqual(texts.filter((x) => language(x) !== code), [], code);
  is('da', 'da', 'dan', 'da-DK', 'DANISH', 'Dansk', 'Danska', 'Tanska', 'Dänisch', 'danois');
  is('en', 'en', 'eng', 'en-US', 'en_GB', 'English', 'Engelsk', 'Engelska', 'Englanti', 'Enska', 'Englisch', 'anglais');
  is('sv', 'swe', 'Svensk', 'Svenska', 'Ruotsi', 'Sænska');
  is('no', 'nor', 'nob', 'nno', 'nb-NO', 'Norsk', 'Norska', 'Norja', 'Bokmål');
  is('fi', 'fin', 'Finsk', 'Finska', 'Suomi');
  is('de', 'ger', 'deu', 'Tysk', 'Tyska', 'Saksa', 'Deutsch');
  is(null, null, '', 'und', 'zxx', 'mul');
  // The name of the track counts when the file does not know, or says English, as it does when it does not know.
  assert.deepEqual([language('eng', 'Danska (5.1)'), language(null, 'Tanska'), language('und', 'Dansk')], ['da', 'da', 'da']);
  assert.deepEqual([language('swe', 'Dansk'), language('eng', 'Commentary in Danish'), language('eng', 'Dansk/Norsk'), language('eng', 'Stereo')], ['sv', 'en', 'en', 'en']);
});

test('the same subtitles twice are removed from the library', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-twins-'));
  const film = join(dir, 'movies', 'Heat (1995)');
  mkdirSync(film, { recursive: true });
  const srt = (word) => Array.from({ length: 30 }, (_, n) => `${n + 1}\n00:00:${String(n + 10)},000 --> 00:00:${String(n + 10)},900\n${word} ${n}\n`).join('\n');
  const put = (name, text) => writeFileSync(join(film, `Heat (1995)${name}`), text);
  const all = { '.mp4': 'x', '.da.srt': srt('Hej med dig'), '.da.2.srt': srt('Hej med dig'), '.da.3.srt': srt('Om musikken'), '.Placed.da.ass': 'p', '.Placed.da.2.ass': 'p', '.en.srt': srt('Hello you'), '.eng.default.srt': srt('Hello you'), '.sv.srt': srt('Hej med dig') };
  for (const [name, text] of Object.entries(all)) put(name, text);
  const settings = new Settings(join(dir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', libraries: [{ type: 'movie', name: 'Movies', path: join(dir, 'movies') }] }));
  const changed = [];
  const queue = { stage: join(dir, 'stage'), nextCopy: () => null, seek() {}, moveFolders() {}, items: new Map(), changed: (root) => changed.push(root), save() {} };
  const reformat = new Reformat({ dataDir: dir, settings, queue });
  reformat.pump = () => {};
  const path = join(film, 'Heat (1995).mkv');
  const job = { id: 'a', path, name: 'Heat (1995).mkv', root: join(dir, 'movies'), replace: true, status: 'sent', notes: [], subs: [0, 1, 2].map((n) => ({ file: `sub-${n}.srt`, placed: null, lang: 'da', hard: 1 })) };
  job.sent = reformat.files(job).map((f) => f.to);
  reformat.jobs.push(job);
  const list = await reformat.twins();
  assert.deepEqual(list.map((t) => [t.path.slice(film.length + 12), t.keep.slice(11), t.remove.length]), [['.da.2.srt', '.da.srt', 2], ['.en.srt', '.eng.default.srt', 1]]);
  // One that was changed after the list was shown stays.
  put('.en.srt', srt('Something else'));
  assert.deepEqual(await reformat.simplify(list.map((t) => t.path)), { removed: 1 });
  assert.deepEqual(readdirSync(film).map((n) => n.slice(11)).sort(), ['.Placed.da.ass', '.da.3.srt', '.da.srt', '.en.srt', '.eng.default.srt', '.mp4', '.sv.srt']);
  assert.deepEqual([changed.length, job.subs.map((s) => Boolean(s.gone))], [1, [false, true, false]]);
  assert.deepEqual(reformat.files(job).map((f) => f.to), job.sent); // the third keeps its name
  await assert.rejects(reformat.simplify(['/etc/passwd']), /libraries/);
  await reformat.close();
  rmSync(dir, { recursive: true });
});

test('a few lines that were hard to read do not stop a film', () => {
  const film = (hard, count, more) => doubtful({ subs: [{ hard, count, ...more }] });
  assert.deepEqual([film(5, 100), film(6, 100), film(20, 1000), film(21, 1000), film(90, 1000, { checked: true })], [false, true, false, true, false]);
  assert.deepEqual([doubtful(), doubtful({ subs: [] }), doubtful({ subs: [], missed: true })], [false, false, true]);
});

test('the original language is kept with those of the user', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-sound-'));
  const settings = new Settings(join(dir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', audioLangs: 'da,en', libraries: [{ type: 'movie', name: 'Movies', path: '/m' }] }));
  const asked = [];
  const tmdb = { details: async (type, id) => { asked.push([type, id]); return { originalLang: 'ja' }; }, guess: async ({ title, year }) => { asked.push([title, year]); return { certain: title !== 'Odd', match: { originalLang: 'de' } }; } };
  const reformat = new Reformat({ dataDir: dir, settings, queue: { stage: join(dir, 'stage'), nextCopy: () => null, seek() {}, moveFolders() {}, tmdb } });
  const all = ['ja', 'de', 'fr', 'da', null].map((lang, index) => ({ index, lang }));
  const see = async (path, audio = all) => { const job = { path, root: '/m', type: 'movie', notes: [] }; return [(await reformat.mySound(job, audio)).map((a) => a.lang).join(), job.notes.length]; };
  assert.deepEqual(await see('/m/Spirited Away (2001) [tmdbid-129]/Spirited Away (2001).mkv'), ['ja,da,', 0]);
  assert.deepEqual(await see('/m/Das Boot (1981)/Das Boot (1981).mkv'), ['de,da,', 0]);
  assert.deepEqual(await see('/m/Odd (2000).mkv'), ['ja,de,fr,da,', 1]); // not known, so nothing is lost
  assert.deepEqual(await see('/m/No.mkv', all.slice(2, 3)), ['fr', 1]);
  const before = asked.length;
  assert.deepEqual(await see('/m/Mine (1999).mkv', all.slice(3)), ['da,', 0]);
  assert.equal(asked.length, before);
  await reformat.close();
  rmSync(dir, { recursive: true });
});

test('a title from a disc waits when its subtitles were hard to read', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-held-'));
  const settings = new Settings(join(dir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', hardSubs: 'ask', ripFormat: 'mp4', libraries: [{ type: 'movie', name: 'Movies', path: join(dir, 'movies') }] }));
  const queue = new Queue({ dataDir: dir, settings, tmdbBase: 'http://127.0.0.1:1' });
  queue.kick = () => {};
  const rip = async (title) => {
    const group = queue.addDisc({ title, season: null, disc: null, label: title, type: 'movie', titles: [{ index: 0, label: 1, seconds: 5400, bytes: 1000, tracks: [] }] });
    await queue.setMatch(group.id, { type: 'movie', title, year: 1995 });
    const [item] = await queue.startRip(group.id, { auto: true });
    writeFileSync(join(dir, 'title.mkv'), 'x');
    await queue.ripDone(item, join(dir, 'title.mkv'));
    await queue.autoApprove();
    assert.equal(item.status, 'queued');
    return [item, group];
  };
  const bad = () => ({ subs: [{ hard: 50, count: 100 }] });
  const [good] = await rip('Good');
  await queue.copyDone(good, { subs: [{ hard: 2, count: 100 }] });
  assert.equal(good.status, 'queued');
  const [item, group] = await rip('Bad');
  await queue.copyDone(item, bad());
  await queue.autoApprove();
  assert.deepEqual([item.status, item.held, group.auto, group.waits?.length], ['review', true, false, 1]);
  await queue.release(item);
  assert.equal(item.status, 'review');
  item.copy.subs[0].checked = true;
  await queue.release(item);
  assert.deepEqual([item.status, item.held, group.waits], ['queued', false, null]);
  // The user sends it anyway, or has said so before.
  const [other, its] = await rip('Other');
  await queue.copyDone(other, bad());
  await queue.approve(its.id);
  assert.deepEqual([other.status, its.waits], ['queued', null]);
  const [last, own] = await rip('Last');
  await queue.editGroup(own.id, { careful: false });
  await queue.copyDone(last, bad());
  assert.equal(last.status, 'queued');
  // One that is being made playable waits too, when the user says so meanwhile. One that is being sent goes on.
  const [late, mine] = await rip('Late');
  late.copying = { phase: 'converting', part: 0.3 };
  await queue.editGroup(mine.id, { auto: false });
  await queue.copyDone(late, { subs: [] });
  await queue.autoApprove();
  assert.equal(late.status, 'review');
  const [going, ours] = await rip('Going');
  await queue.copyDone(going, { subs: [] });
  Object.assign(going, { status: 'sending', sent: 5 });
  await queue.editGroup(ours.id, { auto: false });
  assert.equal(going.status, 'sending');
  await queue.close();
  rmSync(dir, { recursive: true });
});

test('a disc is saved as it is, or as the user prefers', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-way-'));
  const settings = new Settings(join(dir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', ripFormat: 'mp4', audioLangs: 'da', subLangs: 'da', otherLangs: 'drop', libraries: [{ type: 'movie', name: 'Movies', path: join(dir, 'movies') }] }));
  const queue = new Queue({ dataDir: dir, settings, tmdbBase: 'http://127.0.0.1:1' });
  queue.kick = () => {};
  const tracks = { audio: [{ lang: 'de', channels: 2 }, { lang: 'da', channels: 6 }, { lang: 'fr', channels: 2 }], subs: [{ lang: 'sv' }, { lang: 'da' }] };
  const disc = (title) => {
    const group = queue.addDisc({ title, season: null, disc: null, label: title, type: 'movie', titles: [{ index: 0, label: 1, seconds: 5400, bytes: 1000, tracks }] });
    const [item] = queue.itemsOf(group);
    item.selected = true;
    return [group, item];
  };
  const kept = (group) => queue.trackChoices(group).filter((t) => t.on).map((t) => t.lang).join();
  const way = (group) => queue.state().groups.find((g) => g.id === group.id).way;
  const [group, item] = disc('One');
  assert.deepEqual([way(group), queue.formatOf(group), kept(group)], [null, 'mp4', 'da,da']);
  await queue.editGroup(group.id, { way: 'disc' });
  assert.deepEqual([way(group), queue.formatOf(group), item.format, kept(group)], ['disc', 'original', 'original', 'de,da,fr,sv,da']);
  await queue.editGroup(group.id, { way: 'mine' });
  assert.deepEqual([way(group), item.format, kept(group)], ['mine', 'mp4', 'da,da']);
  // Choosing something under More choices means the user's own way.
  const [other] = disc('Two');
  await queue.editGroup(other.id, { format: 'original' });
  assert.deepEqual([way(other), queue.formatOf(other), kept(other)], ['mine', 'original', 'da,da']);
  // Chosen once and for all. A disc that is being ripped keeps what it began with.
  settings.update(settings.merge({ discWay: 'disc' }));
  const [third, its] = disc('Three');
  assert.equal(way(third), 'disc');
  await queue.startRip(third.id, { auto: false });
  settings.update(settings.merge({ discWay: 'nonsense' }));
  assert.deepEqual([settings.values.discWay, way(third), its.format], ['ask', 'disc', 'original']);
  await assert.rejects(queue.editGroup(third.id, { way: 'mine' }), /being ripped/);
  await queue.editGroup(third.id, { format: 'mp4' });
  assert.deepEqual([queue.formatOf(third), queue.trackRules(third).others], ['mp4', 'exact']);
  await queue.close();
  rmSync(dir, { recursive: true });
});

test('a transfer tells how fast it goes, and how much there is left', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-flow-'));
  const settings = new Settings(join(dir, 'settings.json'));
  const queue = new Queue({ dataDir: dir, settings, tmdbBase: 'http://127.0.0.1:1' });
  const reformat = new Reformat({ dataDir: dir, settings, queue });
  assert.equal(reformat.flowOf('a'), null);
  await reformat.stream('get', 'a', 1000e6, async (tell) => {
    const { speed } = reformat.streams.get('a');
    assert.deepEqual(reformat.flowOf('a'), { moved: 0, total: 1000e6, rate: null, left: null });
    speed.marks[0][0] -= 4000; // four seconds ago
    tell(200e6);
    const { moved, rate, left } = reformat.flowOf('a');
    assert.equal(moved, 200e6);
    assert.ok(rate > 48e6 && rate <= 50e6, String(rate));
    assert.ok(left >= 16 && left <= 17, String(left));
  });
  assert.equal(reformat.flowOf('a'), null);
  await assert.rejects(reformat.stream('get', 'b', 10, async () => { throw new Error('gone'); }), /gone/);
  assert.equal(reformat.streams.size, 0);
  await reformat.close();
  await queue.close();
  rmSync(dir, { recursive: true });
});

test('the time left follows the whole queue', () => {
  const one = (make, get = 0, send = 0, more = {}) => ({ at: 0, get, make, send, ...more });
  const end = (tasks, pace) => Math.round(finish(tasks, pace));
  assert.equal(end([]), 0);
  assert.equal(end([one(100, 10, 10)]), 120);
  // The next is fetched while the first is made, and sent in the end.
  assert.equal(end([one(100, 10, 10), one(100, 10, 10)]), 220);
  // Two at a time get 1.25 times as much done. The third has the machine to itself.
  assert.equal(end([one(100), one(100)], { slots: 2, both: 1.25 }), 160);
  assert.equal(end([one(100), one(100), one(100)], { slots: 2, both: 1.25 }), 260);
  // When the network is the slow part, it decides.
  assert.equal(end([one(1, 100, 50), one(1, 100, 50), one(1, 100, 50)]), 451);
  // A title from a disc is not there yet.
  assert.equal(end([one(20, 0, 5, { at: 60 }), one(10)]), 85);
  assert.ok(Number.isNaN(finish([one(NaN)])));
  const many = Date.now();
  assert.ok(finish(Array.from({ length: 2000 }, () => one(300, 20, 20)), { slots: 2, both: 1.3 }) > 400000);
  assert.ok(Date.now() - many < 500, 'it is asked for every second');

  // Like three episodes from the library: two are made, and one is fetched.
  const GB = 1e9;
  const now = Date.now();
  const jobs = [{ id: 'a', size: GB, status: 'working', phase: 'converting', part: 0.5, left: 200, started: now - 200000, auto: true },
    { id: 'b', size: GB, status: 'working', phase: 'subtitles', part: 0.2, left: 30, started: now, auto: true },
    { id: 'c', size: GB, status: 'working', phase: 'fetching', part: 0.5, auto: true }];
  const pace = { slots: 2, both: 1, grown: 1, quick: 0.1, alone: 200 / GB, get: GB / 20, send: GB / 20, local: false };
  const made = { paused: false, trouble: null };
  const work = new Work({ queue: { items: new Map(), receiving: new Set(), speed: null }, drives: { state: () => [] }, reformat: { jobs, state: () => made, pace: () => pace } });
  // 100 + 200 + 200 seconds of work for the machine, and the last one is sent afterwards.
  assert.equal(work.state().left, 520);
  jobs[2].auto = false;
  assert.ok(work.state().left < 520);
  pace.alone = null;
  assert.equal(work.state().left, null);
  pace.alone = 200 / GB;
  made.paused = true;
  assert.equal(work.state().left, null);
  work.close();
});

test('the season of a disc is changed without losing the episodes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-season-'));
  const settings = new Settings(join(dir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', libraries: [{ type: 'tv', name: 'TV', path: join(dir, 'tv') }] }));
  const queue = new Queue({ dataDir: dir, settings, tmdbBase: 'http://127.0.0.1:1' });
  queue.kick = () => {};
  const group = queue.addDisc({ title: 'Alf', season: 1, disc: null, label: 'ALF', type: 'tv', titles: [0, 1, 2, 3].map((index) => ({ index, label: index + 1, seconds: 1500, bytes: 1000, tracks: [] })) });
  await queue.setMatch(group.id, { type: 'tv', title: 'Alf', year: 1986 });
  await queue.editGroup(group.id, { season: 1, firstEpisode: 1 });
  const items = queue.itemsOf(group);
  await queue.editItem(items[1].id, { episode: 7, episodeEnd: 7 });
  await queue.editItem(items[2].id, { type: 'special' });
  await queue.editItem(items[2].id, { episode: 2 });
  await queue.editItem(items[3].id, { type: 'extras' });
  items[0].status = 'queued'; // approved already
  await queue.editGroup(group.id, { season: '3' });
  assert.deepEqual(items.slice(0, 3).map((i) => [i.season, i.episode]), [[1, 1], [3, 7], [0, 2]]);
  assert.equal(items[3].extra, 'extras');
  assert.match(items[1].dest, /Season 03\/.*S03E07/);
  for (const season of ['', '0', 'x']) await queue.editGroup(group.id, { season });
  assert.equal(items[1].season, 3);
  await queue.close();
  rmSync(dir, { recursive: true });
});
