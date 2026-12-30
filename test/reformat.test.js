import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Queue } from '../src/queue.js';
import { plan, probe, Reformat } from '../src/reformat.js';
import { Settings } from '../src/settings.js';
import { apart, parseIdx, readable, tidy, toAss, toSrt, toVtt, unquote } from '../src/ocr.js';
import { fetchFile } from '../src/target.js';

const has = (command, args) => { try { execFileSync(command, args, { stdio: 'ignore' }); return true; } catch { return false; } };
const missing = !(has('ffmpeg', ['-version']) && has('mkvmerge', ['--version']) && (await readable()).includes('da')) && 'ffmpeg, mkvmerge or tesseract with Danish is not installed';

test('subtitle text and what is converted', () => {
  assert.deepEqual(['IIle er væk .', 'l morgen', 'heIt aIene', '-Er du der?', 'Det | dag'].map(tidy), ['Ille er væk.', 'I morgen', 'helt alene', '- Er du der?', 'Det I dag']);
  assert.deepEqual(['Kan I høre mig?" Kom!', '"Hvad?" sagde du', 'Shiva og Ganesh?>', '«Hvad?»'].map(unquote), ['Kan I høre mig? Kom!', '"Hvad?" sagde du', 'Shiva og Ganesh?', '«Hvad?»']);
  const srt = toSrt([{ from: 3723004, to: 3725000, text: 'Hej' }]);
  assert.equal(srt, '1\n01:02:03,004 --> 01:02:05,000\nHej\n');
  assert.match(toVtt(srt), /^WEBVTT\n\n1\n01:02:03\.004 --> 01:02:05\.000\nHej/);
  assert.deepEqual(parseIdx('palette: ff0000, 00ff00\nid: da, index: 2\ntimestamp: 00:00:01:500, filepos: 000000a00').times, [{ time: 1500, at: 2560 }]);
  const video = { index: 0, codec: 'mpeg2video', plain: true, progressive: false };
  const dvd = plan({ video, audio: [{ index: 1, codec: 'ac3', channels: 6 }, { index: 2, codec: 'aac', channels: 2 }] });
  assert.match(dvd.args.join(' '), /libx264.*-c:a:0 aac -b:a:0 384k -c:a:1 copy/);
  assert.ok(plan({ video: { ...video, codec: 'h264', progressive: true }, audio: [] }).keep);
  assert.ok(!plan({ video: { ...video, codec: 'h264' }, audio: [] }).keep); // interlaced
  assert.ok(!dvd.args.join().includes('fieldmatch'));
  assert.match(plan({ video, audio: [] }, 'small', true).args.join(' '), /fieldmatch.*-crf 19/);

  // Text at the top and at the bottom in one picture.
  const pixels = new Uint8Array(4 * 500);
  pixels.fill(1, 0, 40);
  pixels.fill(1, 4 * 480);
  const both = apart({ from: 1000, to: 2000, picture: { x: 0, y: 20, width: 4, height: 500, pixels }, look: { solid: [0, 15, 0, 0] } });
  assert.deepEqual(both.map((s) => [s.picture.y, s.picture.height, s.picture.pixels.length]), [[20, 10, 40], [500, 20, 80]]);
  const placed = [{ from: 1000, to: 2500, top: true, text: 'Skilt\n{to}' }];
  assert.match(toSrt(placed), /\n\{\\an8\}Skilt/);
  assert.match(toVtt(toSrt(placed)), /00:00:02\.500 line:5%\nSkilt/);
  assert.match(toAss(placed), /Dialogue: 0,0:00:01\.00,0:00:02\.50,Default,,0,0,0,,\{\\an8\}Skilt\\Nto\n/);
});

test('fetching a file in pieces that come late and short', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellyupload-'));
  const data = Buffer.from(Array.from({ length: 200000 }, (_, i) => (i * 7) % 251));
  let closed = 0;
  const target = (length) => ({ openToRead: async () => ({
    read: async (buf, at) => { await new Promise((r) => { setTimeout(r, at % 3); }); return data.copy(buf, 0, at, Math.min(length, at + Math.min(buf.length, 9000))); },
    close: async () => { closed++; },
  }) });
  await fetchFile(target(data.length), 'x', join(dir, 'x'), { size: data.length });
  assert.ok(readFileSync(join(dir, 'x')).equals(data));
  await assert.rejects(fetchFile(target(100000), 'x', join(dir, 'x'), { size: data.length }), /shorter/);
  assert.equal(closed, 2);
  rmSync(dir, { recursive: true });
});

test('a copy for browsers', { skip: missing }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellyupload-'));
  const film = join(dir, 'movies', 'Heat (1995)');
  const original = join(film, 'Heat (1995).mkv');
  mkdirSync(film, { recursive: true });
  execFileSync('tar', ['xzf', new URL('subtitles.tar.gz', import.meta.url).pathname, '-C', dir]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=720x576:r=25:d=20', '-f', 'lavfi', '-i', 'sine=d=20', '-c:v', 'mpeg2video', '-aspect', '16:9', '-b:v', '2M', '-c:a', 'ac3', join(dir, 'v.mkv')]);
  execFileSync('mkvmerge', ['-q', '-o', original, '--language', '1:da', join(dir, 'v.mkv'), '--language', '0:da', join(dir, 't.idx')]);
  const before = readFileSync(original);

  const dataDir = join(dir, 'data');
  const settings = new Settings(join(dataDir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', subLangs: 'da', libraries: [{ type: 'movie', name: 'Movies', path: join(dir, 'movies') }] }));
  const queue = new Queue({ dataDir, settings, pollMs: 1e6 });
  const reformat = new Reformat({ dataDir, settings, queue });
  assert.deepEqual((await reformat.list(film)).files.map((f) => f.name), ['Heat (1995).mkv']);
  await assert.rejects(reformat.list(join(dir, 'movies', '..', 'data')), /libraries/);
  await assert.rejects(reformat.start({ path: join(dataDir, 'x.mkv') }), /libraries/);

  // Stopped on the way: nothing is left.
  await reformat.start({ path: original });
  await assert.rejects(reformat.start({ path: original }), /Wait/);
  await reformat.drop();
  assert.equal(reformat.job.error, 'Cancelled');
  assert.ok(!existsSync(reformat.job.folder));

  await reformat.start({ path: original });
  await reformat.run;
  assert.equal(reformat.job.status, 'ready', reformat.job.error);
  assert.match(await reformat.track(0), /Hvad laver du her så sent på aftenen\?[\s\S]*Er du sulten\?\n- Nej tak, jeg har lige spist\./);
  assert.deepEqual(reformat.hard(), []); // nothing was hard to read
  const lines = [{ from: 0, to: 900, top: true, text: 'Hvod?', hard: true }, { from: 1000, to: 1900, text: 'Ja', hard: false }];
  writeFileSync(join(reformat.job.folder, 'sub-0.json'), JSON.stringify(lines));
  reformat.job.subs[0].hard = 1;
  assert.deepEqual(reformat.hard()[0].lines, [{ n: 0, from: 0, to: 900, top: true, text: 'Hvod?' }]);
  await reformat.correct([{ sub: 0, n: 0, text: ' Hvad?\n\nNej. ' }, { sub: 0, n: 1, text: 'not hard' }, { sub: 7, n: 0, text: 'x' }]);
  assert.match(await reformat.track(0), /line:5%\nHvad\?\nNej\.\n\n2\n.*\nJa\n/);
  assert.deepEqual([reformat.job.subs[0].placed, reformat.job.subs[0].checked], ['sub-0.ass', true]);
  await reformat.correct([{ sub: 0, n: 0, text: '' }]);
  assert.ok(!(await reformat.track(0)).includes('Hvad') && reformat.job.subs[0].placed === null);
  const copy = await probe(reformat.video());
  assert.deepEqual([copy.video.codec, copy.video.width, copy.audio.map((a) => [a.codec, a.lang])], ['h264', 1024, [['aac', 'da']]]);
  assert.ok(new Reformat({ dataDir, settings, queue }).job.status === 'ready' && existsSync(reformat.video())); // after a restart

  // Never over another file.
  writeFileSync(join(film, 'Heat (1995) - Browser.mp4'), 'mine');
  await reformat.send();
  await reformat.run;
  assert.match(reformat.job.error, /already there/);
  assert.equal(readFileSync(join(film, 'Heat (1995) - Browser.mp4'), 'utf8'), 'mine');
  rmSync(join(film, 'Heat (1995) - Browser.mp4'));
  await reformat.send();
  await reformat.run;
  assert.equal(reformat.job.status, 'sent', reformat.job.error);
  assert.deepEqual(readdirSync(film).sort(), ['Heat (1995) - Browser.da.srt', 'Heat (1995) - Browser.mp4', 'Heat (1995).mkv']);
  assert.ok(readFileSync(original).equals(before));
  assert.deepEqual(readdirSync(join(dataDir, 'stage')), []);
  await queue.close();
  rmSync(dir, { recursive: true });
});
