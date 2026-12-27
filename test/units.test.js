import { Tmdb } from '../src/tmdb.js';
import { mockTmdb } from './mock-tmdb.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/parse.js';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import http from 'node:http';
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
