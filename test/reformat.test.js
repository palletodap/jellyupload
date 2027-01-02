import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { Queue, matchLibraries, scanLibraries } from '../src/queue.js';
import { pickCrf, plan, probe, Reformat } from '../src/reformat.js';
import { Settings } from '../src/settings.js';
import { align } from '../src/compare.js';
import { agree, apart, english, fromSrt, sameText, parseIdx, readable, readAll, rows, tidy, toAss, toSrt, toVtt, unquote } from '../src/ocr.js';
import { createTarget, fetchFile } from '../src/target.js';
import { applyTracks } from '../src/tracks.js';

const has = (command, args) => { try { execFileSync(command, args, { stdio: 'ignore' }); return true; } catch { return false; } };
const missing = !(has('ffmpeg', ['-version']) && has('mkvmerge', ['--version']) && (await readable()).includes('da')) && 'ffmpeg, mkvmerge or tesseract with Danish is not installed';

test('subtitle text and what is converted', () => {
  assert.deepEqual(['IIle er væk .', 'l morgen', 'heIt aIene', '-Er du der?', 'Det | dag'].map(tidy), ['Ille er væk.', 'I morgen', 'helt alene', '- Er du der?', 'Det I dag']);
  assert.deepEqual(['Kan I høre mig?" Kom!', '"Hvad?" sagde du', 'Shiva og Ganesh?>', '«Hvad?»'].map(unquote), ['Kan I høre mig? Kom!', '"Hvad?" sagde du', 'Shiva og Ganesh?', '«Hvad?»']);
  assert.deepEqual(['...l"ve got', '-I"m Peter', "- 'm Peter", "...['ve", '..-in a', "l'll", "Get 'em, l'amour, we've", 'He said "no"'].map(tidy), ["...I've got", "- I'm Peter", "- I'm Peter", "...I've", '...in a', "I'll", "Get 'em, l'amour, we've", 'He said "no"']);
  assert.deepEqual(['--phylum, which', '-...and these.', '-Well--'].map(tidy), ['--phylum, which', '- ...and these.', '- Well--']);
  assert.deepEqual(['...SO We came', '...SOS we', 'We came. We went', 'SO we'].map(tidy), ['...so we came', '...SOS we', 'We came. We went', 'SO we']);
  assert.deepEqual(['[lle er her', '[musik]'].map(unquote), ['Ille er her', '[musik]']);
  // One line with a dot above a letter, and two lines.
  const pgm = (lines) => Buffer.concat([Buffer.from(`P5\n4 ${lines.length}\n255\n`), ...lines.map((ink) => Buffer.from([255, ink ? 0 : 255, 255, 255]))]);
  assert.deepEqual([rows(pgm([0, 1, 0, 1, 1, 1, 1, 1, 0])), rows(pgm([0, 1, 1, 1, 0, 0, 1, 1, 1]))], [1, 2]);
  const read = (text, sure, least = sure) => ({ text, sure, least });
  assert.deepEqual(agree([read('... Yes.\nI wlll', 80), read('...Yes.\nI will', 70), read('Yes.\nI will', 60)]), { text: '... Yes.\nI will', hard: false }); // line by line
  assert.deepEqual(agree([read('VWell, whatever.', 94, 90), read('Well, whatever.', 80), read('Well, whatever.', 70)]), { text: 'Well, whatever.', hard: false });
  assert.deepEqual(agree([read('Hvod?', 50), read('Hvad?', 90), read('Hvad ?', 60)]), { text: 'Hvad?', hard: true });
  assert.deepEqual([agree([read('', 0), read('', 0), read('', 0)]).hard, agree([read('xx', 20), read('xx', 20)]).hard], [true, true]);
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
  assert.match(plan({ video, audio: [] }, true).args.join(' '), /fieldmatch.*-crf 17/);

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
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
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

test('frames that belong together are found', () => {
  const frames = Array.from({ length: 20 }, (_, n) => Buffer.alloc(8, n * 10));
  assert.deepEqual([align(frames, frames), align(frames, frames.slice(1)), align(frames.slice(2), frames)], [[0, 0], [1, 0], [0, 2]]);
});

test('slanted letters are read right', { skip: missing }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
  const films = JSON.parse(gunzipSync(readFileSync(new URL('slanted.json.gz', import.meta.url))));
  const palette = [[0, 0, 0], [240, 240, 240], [130, 130, 130], [16, 16, 16]];
  try {
    for (const [name, film] of Object.entries(films)) {
      const lang = name === 'wide' ? 'en' : name; // much space between the letters, and a / that is not slanted
      const list = film.map((s, n) => ({ from: n * 3000, to: n * 3000 + 2000, top: false, picture: { x: 0, y: 400, width: s.w, height: s.h, pixels: Buffer.from([...s.p].map(Number)) }, look: { colors: [0, 1, 2, 3], solid: [0, 15, 15, 15] } }));
      const read = await readAll({ palette, list }, lang, join(dir, lang), { wide: 1.42 });
      assert.deepEqual(read.list.map((s) => s.text), film.map((s) => s.t));
      assert.equal(read.unsure, 0);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.equal(english("i know, and l'll go. Iam here"), "I know, and I'll go. I am here");
});

test('a film with a lot of grain is compressed more', { skip: missing }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
  const make = (name, look, rate) => execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `testsrc2=s=720x576:r=25:d=3${look}`, '-c:v', 'mpeg2video', '-aspect', '16:9', '-b:v', rate, '-maxrate', '8M', '-bufsize', '1835k', join(dir, name)]);
  make('plain.mkv', '', '6M');
  make('grain.mkv', ',noise=alls=12:allf=t', '5M');
  const pick = async (name) => pickCrf(join(dir, name), await probe(join(dir, name)), false);
  try {
    assert.equal(await pick('plain.mkv'), 17);
    const crf = await pick('grain.mkv');
    assert.ok(crf > 18 && crf <= 22, String(crf));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a copy for browsers', { skip: missing }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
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
  assert.deepEqual((await reformat.list(film)).files.map((f) => [f.name, f.copy]), [['Heat (1995).mkv', false]]);
  await assert.rejects(reformat.list(join(dir, 'movies', '..', 'data')), /libraries/);
  await assert.rejects(reformat.expand([join(dataDir, 'x')]), /libraries/);
  assert.throws(() => reformat.add({ files: [{ path: join(dataDir, 'x.mkv') }] }), /libraries/);

  // A folder means all films in it, but not extra material, or those that have a copy.
  const second = join(film, 'Heat 2 (2027).mkv');
  writeFileSync(second, 'not a film');
  mkdirSync(join(film, 'extras'));
  for (const n of ['extras/Interview.mkv', 'Old.avi', 'Old - Browser.mp4']) writeFileSync(join(film, n), 'x');
  const { files, have } = await reformat.expand([join(dir, 'movies', 'Heat (1995)'), original]);
  assert.deepEqual([files.map((f) => f.name), have], [['Heat (1995).mkv', 'Heat 2 (2027).mkv'], 1]);

  const until = async (test) => { for (let n = 0; !test(); n++) { assert.ok(n < 600, JSON.stringify(reformat.state())); await new Promise((r) => { setTimeout(r, 50); }); } };
  const at = (n) => reformat.jobs[n]?.status;
  // Cancelled on the way: nothing is left. Paused: nothing more is started.
  reformat.add({ files, auto: true });
  assert.throws(() => reformat.add({ files }), /already/);
  await until(() => at(0) === 'working');
  reformat.pause(true);
  await reformat.drop(reformat.jobs[0].id);
  assert.deepEqual(readdirSync(join(dataDir, 'stage')), []);
  assert.deepEqual(reformat.jobs.map((j) => [j.name, j.status]), [['Heat 2 (2027).mkv', 'waiting']]);

  // One that fails does not stop the next one. Without `auto`, the copy waits for the user.
  reformat.add({ files: [files[0]] });
  reformat.pause(false);
  await until(() => at(1) === 'ready');
  assert.equal(at(0), 'failed');
  const { id, folder, subs } = reformat.jobs[1];
  assert.match(await reformat.track(id, 0), /Hvad laver du her så sent på aftenen\?[\s\S]*Er du sulten\?\n- Nej tak, jeg har lige spist\./);
  // Nothing was hard to read, but all can be seen, each with its picture from the disc.
  const [seen] = reformat.texts(id);
  assert.deepEqual([seen.lang, seen.all, seen.lines.some((l) => l.hard)], ['da', true, false]);
  assert.match(seen.lines[0].text, /Hvad laver du her/);
  assert.equal((await reformat.picture(id, 0, 0)).subarray(1, 4).toString(), 'PNG');
  assert.equal(await reformat.picture(id, 0, 999), null);
  // The clip to compare with shows the same frame of both all the time. A frame off gives less than 30.
  assert.deepEqual(reformat.jobs[1].compare, [0]);
  const { stderr } = spawnSync('ffmpeg', ['-hide_banner', '-i', reformat.clip(id, 0), '-lavfi', 'split[a][b];[a]crop=iw/2:ih:0:0[l];[b]crop=iw/2:ih:iw/2:0[r];[l][r]psnr', '-f', 'null', '-'], { encoding: 'utf8' });
  assert.ok(Number(/PSNR.* min:([\d.]+)/.exec(stderr)[1]) > 33, stderr);
  const lines = [{ from: 0, to: 900, top: true, text: 'Hvod?', hard: true }, { from: 1000, to: 1900, text: 'Ja', hard: false }];
  writeFileSync(join(folder, 'sub-0.json'), JSON.stringify(lines));
  subs[0].hard = 1;
  assert.deepEqual(reformat.texts(id)[0].lines.map((l) => [l.n, l.text, l.hard]), [[0, 'Hvod?', true], [1, 'Ja', false]]);
  await reformat.correct(id, [{ sub: 0, n: 0, text: ' Hvad?\n\nNej. ' }, { sub: 0, n: 1, text: 'Jo' }, { sub: 7, n: 0, text: 'x' }]);
  assert.match(await reformat.track(id, 0), /line:5%\nHvad\?\nNej\.\n\n2\n.*\nJo\n/);
  assert.deepEqual([subs[0].placed, subs[0].checked], ['sub-0.ass', true]);
  const copy = await probe(reformat.video(id));
  assert.deepEqual([copy.video.codec, copy.video.width, copy.audio.map((a) => [a.codec, a.lang])], ['h264', 1024, [['aac', 'da']]]);

  // Never over another file.
  writeFileSync(join(film, 'Heat (1995) - Browser.mp4'), 'mine');
  reformat.approve(id);
  await until(() => at(1) === 'ready');
  assert.match(reformat.jobs[1].error, /already there/);
  assert.equal(readFileSync(join(film, 'Heat (1995) - Browser.mp4'), 'utf8'), 'mine');
  rmSync(join(film, 'Heat (1995) - Browser.mp4'));
  reformat.approve();
  await until(() => at(1) === 'sent');
  const there = () => readdirSync(film).filter((n) => n.startsWith('Heat (1995)')).sort();
  assert.deepEqual(there(), ['Heat (1995) - Browser.Placed.da.ass', 'Heat (1995) - Browser.da.srt', 'Heat (1995) - Browser.mp4', 'Heat (1995).mkv']);
  assert.ok(readFileSync(original).equals(before));

  // The text can still be corrected. Nothing is at the top any more, so that file goes away.
  await reformat.correct(id, [{ sub: 0, n: 0, text: '' }]);
  assert.deepEqual(there(), ['Heat (1995) - Browser.da.srt', 'Heat (1995) - Browser.mp4', 'Heat (1995).mkv']);
  assert.ok(!readFileSync(join(film, 'Heat (1995) - Browser.da.srt'), 'utf8').includes('Hvad'));
  // Read again after the program has become better at it, without touching the video. What the user has corrected is kept.
  const sent = reformat.jobs[1];
  const video = readFileSync(join(film, 'Heat (1995) - Browser.mp4'));
  const text = () => readFileSync(join(film, 'Heat (1995) - Browser.da.srt'), 'utf8');
  assert.throws(() => reformat.reread(), /nothing/);
  const again1 = async () => { sent.reader = 1; reformat.reread(); await until(() => !sent.reread); };
  await again1();
  assert.equal(sent.error, null);
  assert.match(text(), /Hvad laver du her så sent på aftenen\?/);
  assert.deepEqual([there(), reformat.state().jobs[1].old], [['Heat (1995) - Browser.da.srt', 'Heat (1995) - Browser.mp4', 'Heat (1995).mkv'], false]);
  const all1 = JSON.parse(readFileSync(join(sent.folder, 'sub-0.json')));
  all1[0].hard = true;
  writeFileSync(join(sent.folder, 'sub-0.json'), JSON.stringify(all1));
  sent.subs[0].hard = 1;
  await reformat.correct(id, [{ sub: 0, n: 0, text: 'Mit eget' }]);
  await again1();
  assert.match(text(), /^1\n.*\nMit eget\n/);
  assert.doesNotMatch(text(), /Hvad laver du her/);
  assert.match(text(), /Er du sulten/);
  // Without the original, nothing is changed.
  renameSync(original, join(dir, 'away.mkv'));
  const kept1 = text();
  await again1();
  assert.match(sent.error, /the original is gone/);
  assert.equal(text(), kept1);
  renameSync(join(dir, 'away.mkv'), original);
  assert.ok(readFileSync(join(film, 'Heat (1995) - Browser.mp4')).equals(video));
  await reformat.clear(['sent', 'failed']);
  assert.deepEqual([reformat.jobs, readdirSync(join(dataDir, 'stage'))], [[], []]);

  // After a restart it goes on by itself, and puts the copy in place.
  for (const n of there().filter((x) => x.includes('Browser'))) rmSync(join(film, n));
  reformat.add({ files: [files[0]], auto: true });
  await until(() => at(0) === 'working');
  await reformat.close();
  assert.equal(JSON.parse(readFileSync(join(dataDir, 'reformat.json'), 'utf8')).jobs[0].status, 'waiting');
  const again = new Reformat({ dataDir, settings, queue });
  for (let n = 0; again.jobs[0].status !== 'sent'; n++) { assert.ok(n < 600, JSON.stringify(again.state())); await new Promise((r) => { setTimeout(r, 50); }); }
  assert.ok(existsSync(join(film, 'Heat (1995) - Browser.mp4')));

  // Taking the place of the original moves it out of the way, and back again. A name that is taken changes nothing.
  const job = again.jobs[0];
  const kept = join(dir, 'movies/.jellymaker/originals/Heat (1995)/Heat (1995).mkv');
  writeFileSync(join(film, 'Heat (1995).da.srt'), 'mine');
  const all = there();
  await assert.rejects(again.replace(job.id), /already there/);
  assert.deepEqual([there(), existsSync(kept), again.originals, job.replace], [all, false, [], false]);
  rmSync(join(film, 'Heat (1995).da.srt'));
  await again.replace(job.id);
  assert.deepEqual(there(), ['Heat (1995).da.srt', 'Heat (1995).mp4']);
  assert.ok(readFileSync(kept).equals(before));
  assert.equal((await again.list(film)).files.find((f) => f.name === 'Heat (1995).mp4').copy, true);
  await again.restore(job.id);
  assert.deepEqual([there(), again.originals, again.jobs], [['Heat (1995).mkv'], [], []]);
  assert.ok(readFileSync(original).equals(before));

  // The same from the start. Stopped after the original was moved, it goes on where it was.
  again.add({ files: [files[0]], auto: false, replace: true });
  for (let n = 0; again.jobs[0].status !== 'ready'; n++) { assert.ok(n < 600, JSON.stringify(again.state())); await new Promise((r) => { setTimeout(r, 50); }); }
  const target = { rename: 0 };
  const real = again.withTarget.bind(again);
  again.withTarget = (work) => real((t) => { const { rename } = t; t.rename = (...args) => { if (++target.rename > 2) throw new Error('No connection'); return rename.apply(t, args); }; return work(t); });
  again.approve();
  for (let n = 0; !again.jobs[0].error; n++) { assert.ok(n < 100); await new Promise((r) => { setTimeout(r, 50); }); }
  assert.deepEqual([existsSync(original), existsSync(kept), again.originals.length], [false, true, 1]);
  await assert.rejects(again.drop(again.jobs[0].id), /moved already/);
  again.withTarget = real;
  again.jobs[0].again = 0;
  again.go();
  for (let n = 0; again.jobs[0].status !== 'sent'; n++) { assert.ok(n < 100, JSON.stringify(again.state())); await new Promise((r) => { setTimeout(r, 50); }); }
  assert.deepEqual(there(), ['Heat (1995).da.srt', 'Heat (1995).mp4']);

  // The original is used where it is now.
  const swapped = again.jobs[0];
  writeFileSync(join(film, 'Heat (1995).da.srt'), 'old');
  swapped.reader = 1;
  again.reread(swapped.id);
  // One that waits in a line is moved to the front.
  const late = { id: 'late', status: 'sent', reread: 'waiting', subs: [], sent: [] };
  again.jobs.push(late);
  again.reread('late');
  assert.equal(again.state().jobs.find((j) => j.id === 'late').first, true);
  again.jobs.splice(again.jobs.indexOf(late), 1);
  for (let n = 0; swapped.reread; n++) { assert.ok(n < 600, JSON.stringify(again.state())); await new Promise((r) => { setTimeout(r, 50); }); }
  assert.equal(swapped.error, null);
  assert.match(readFileSync(join(film, 'Heat (1995).da.srt'), 'utf8'), /Er du sulten/);
  assert.deepEqual([there(), again.originals[0].files.length], [['Heat (1995).da.srt', 'Heat (1995).mp4'], 2]);

  // Deleted only when the copy is there.
  const [{ id: old }] = again.originals;
  assert.deepEqual(await again.deleteOriginals(['x']), { deleted: 0, kept: [] });
  renameSync(join(film, 'Heat (1995).mp4'), join(dir, 'away.mp4'));
  assert.deepEqual(await again.deleteOriginals([old]), { deleted: 0, kept: ['Heat (1995).mkv'] });
  assert.ok(existsSync(kept));
  renameSync(join(dir, 'away.mp4'), join(film, 'Heat (1995).mp4'));
  assert.deepEqual(await again.deleteOriginals([old]), { deleted: 1, kept: [] });
  assert.deepEqual([existsSync(kept), again.originals], [false, []]);
  await again.close();
  await queue.close();
  rmSync(dir, { recursive: true });
});

test('a pause also holds back what comes from a disc', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
  const settings = new Settings(join(dir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', trickplay: 'off', libraries: [{ type: 'tv', name: 'TV', path: join(dir, 'tv') }] }));
  const queue = new Queue({ dataDir: dir, settings });
  const reformat = new Reformat({ dataDir: dir, settings, queue, atOnce: 1 });
  const made = [];
  let finish;
  reformat.convertItem = (item) => { made.push(item.id); return new Promise((resolve) => { finish = () => { item.copy = { subs: [] }; resolve(); }; }); };
  const add = (id, more) => {
    writeFileSync(queue.stagePath({ id }), 'film');
    queue.items.set(id, { id, group: 'g', kind: 'video', status: 'queued', size: 4, received: 4, sent: 0, attempts: 0, nextTry: 0, rip: 'done', dest: join(dir, `tv/Alf/${id}.mkv`), part: join(dir, `tv/.jellymaker/${id}.part`), ...more });
  };
  const rest = () => new Promise((r) => { setTimeout(r, 60); });
  queue.groups.set('g', { id: 'g', type: 'tv' });
  add('one', { format: 'mp4' });
  add('two', { format: 'mp4' });
  reformat.pump();
  assert.deepEqual(made, ['one']);
  reformat.pause(true);
  add('ready', {});
  finish();
  await rest();
  queue.kick();
  reformat.pump();
  await rest();
  // The one that had begun is finished, and then nothing more is converted or sent.
  assert.deepEqual([made, queue.items.get('one').status, queue.items.get('ready').status, queue.mayScan()], [['one'], 'queued', 'queued', true]);
  reformat.pause(false);
  for (let n = 0; ['one', 'ready'].some((id) => queue.items.get(id)?.status !== 'done'); n++) { assert.ok(n < 100, JSON.stringify([...queue.items.values()])); await rest(); }
  assert.deepEqual([made, readdirSync(join(dir, 'tv/Alf')).sort().join()], [['one', 'two'], 'one.mkv,ready.mkv']);
  finish();
  await reformat.close();
  await queue.close();
  rmSync(dir, { recursive: true });
});

test('every JellyMaker knows the originals that were replaced', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
  const open = (name, path) => {
    const dataDir = join(dir, name);
    mkdirSync(dataDir, { recursive: true });
    const settings = new Settings(join(dataDir, 'settings.json'));
    settings.update(settings.merge({ storage: 'local', libraries: [{ type: 'movie', name: 'Film', path }] }));
    const queue = new Queue({ dataDir, settings });
    return { queue, r: new Reformat({ dataDir, settings, queue }) };
  };
  const end = async ({ queue, r }) => { await r.close(); await queue.close(); };
  const root = join(dir, 'movies');
  symlinkSync(root, join(dir, 'box')); // the same library, reached in another way
  const put = (name, text) => { mkdirSync(join(root, name, '..'), { recursive: true }); writeFileSync(join(root, name), text); };
  const original = (id, film) => {
    put(`.jellymaker/originals/${film}/${film}.mkv`, 'the original');
    put(`${film}/${film}.mp4`, 'copy');
    put(`${film}/${film}.da.srt`, 'text');
    return { id, name: `${film}.mkv`, path: join(root, film, `${film}.mkv`), kept: join(root, '.jellymaker/originals', film, `${film}.mkv`), size: 12, copy: 4, root, files: [join(root, film, `${film}.mp4`), join(root, film, `${film}.da.srt`)], at: 5 };
  };
  const note = (id) => join(root, '.jellymaker/originals', `${id}.json`);
  // A list from before there were notes.
  mkdirSync(join(dir, 'a'));
  writeFileSync(join(dir, 'a/reformat.json'), JSON.stringify({ jobs: [], originals: [original('one', 'Alf'), original('two', 'Bo'), original('three', 'Cy')] }));
  const a = open('a', root);
  await a.r.syncOriginals();
  assert.deepEqual(['one', 'two', 'three'].map((id) => existsSync(note(id))), [true, true, true]);
  const b = open('b', join(dir, 'box'));
  const ids = async ({ r }) => { await r.syncOriginals(); await r.syncOriginals(); return r.originals.map((o) => o.id).sort(); };
  assert.deepEqual(await ids(b), ['one', 'three', 'two']);
  assert.deepEqual(b.r.originals.find((o) => o.id === 'one').files, [join(dir, 'box/Alf/Alf.mp4'), join(dir, 'box/Alf/Alf.da.srt')]);
  // Put back and deleted in one is seen in the other, and its job with the copy is gone too.
  a.r.jobs.push({ id: 'one', status: 'sent', folder: join(dir, 'none'), subs: [], sent: [] }, { id: 'two', status: 'sent', folder: join(dir, 'none'), subs: [], sent: [] });
  await b.r.restore('one');
  assert.deepEqual(readdirSync(join(root, 'Alf')), ['Alf.mkv']);
  assert.deepEqual(await b.r.deleteOriginals(['two']), { deleted: 1, kept: [] });
  assert.deepEqual([await ids(a), a.r.jobs.map((j) => j.id)], [['three'], ['two']]);
  assert.deepEqual([existsSync(note('one')), existsSync(note('two'))], [false, false]);
  // What changes in one changes in the other.
  const three = a.r.originals[0];
  three.files.pop();
  a.r.noteAgain(three);
  await ids(a);
  await ids(b);
  assert.equal(b.r.originals[0].files.length, 1);
  // One that is being moved waits. A lost note is written again.
  rmSync(note('three'));
  a.r.jobs.push({ id: 'three', status: 'sending' });
  await ids(a);
  assert.equal(existsSync(note('three')), false);
  a.r.jobs.pop();
  await ids(a);
  assert.equal(existsSync(note('three')), true);
  // A note about a file that is gone is removed, and one that leads out of the library is not used.
  put('.jellymaker/originals/gone.json', readFileSync(note('three'), 'utf8').replaceAll('Cy', 'Di'));
  put('.jellymaker/originals/bad.json', readFileSync(note('three'), 'utf8').replaceAll('Cy/', '../'));
  put('.jellymaker/originals/half.json', '{"name":');
  assert.deepEqual(await ids(b), ['three']);
  assert.deepEqual([existsSync(note('gone')), existsSync(note('bad'))], [false, true]);
  // Installed again, with nothing left from before.
  await end(a);
  rmSync(join(dir, 'a'), { recursive: true });
  const c = open('a', root);
  assert.deepEqual((await c.r.listOriginals()).map((o) => o.name), ['Cy.mkv']);
  await c.r.restore('three');
  assert.equal(readFileSync(join(root, 'Cy/Cy.mkv'), 'utf8'), 'the original');
  await end(b);
  await end(c);
  rmSync(dir, { recursive: true });
});

test('the next film is fetched while others are converted, and only one file is moved at a time', { skip: missing }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
  const movies = join(dir, 'movies');
  mkdirSync(movies);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=720x576:r=25:d=6', '-c:v', 'mpeg2video', '-aspect', '16:9', '-b:v', '2M', join(dir, 'v.mkv')]);
  const names = ['A', 'B', 'C', 'D'].map((n) => `${n} (2000).mkv`);
  for (const n of names) copyFileSync(join(dir, 'v.mkv'), join(movies, n));
  const dataDir = join(dir, 'data');
  const settings = new Settings(join(dataDir, 'settings.json'));
  settings.update(settings.merge({ storage: 'sftp', host: '127.0.0.1', port: 1, username: 'x', libraries: [{ type: 'movie', name: 'Movies', path: movies }] }));
  const queue = new Queue({ dataDir, settings, pollMs: 1e6 });
  const reformat = new Reformat({ dataDir, settings, queue, atOnce: 2 });
  // A server that is a folder here, and slow enough to see what happens at the same time.
  let moving = 0;
  const seen = { moving: 0, making: 0, ahead: false };
  const slow = (o, name) => {
    const real = o[name].bind(o);
    o[name] = async (...args) => {
      const file = await real(...args);
      const close = file.close.bind(file);
      seen.moving = Math.max(seen.moving, ++moving);
      file.close = async () => { moving--; return close(); };
      await new Promise((r) => { setTimeout(r, 300); });
      return file;
    };
  };
  reformat.withTarget = async (work) => { const t = createTarget({ ...settings.values, storage: 'local' }); slow(t, 'openToRead'); slow(t, 'open'); try { return await work(t); } finally { t.close(); } };
  const until = async (test) => {
    for (let n = 0; !test(); n++) {
      assert.ok(n < 2400, JSON.stringify(reformat.state()));
      const making = reformat.jobs.filter((j) => j.status === 'working' && j.phase !== 'fetching').length;
      seen.making = Math.max(seen.making, making);
      seen.ahead ||= making > 0 && reformat.jobs.some((j) => j.phase === 'fetching');
      assert.ok(reformat.jobs.filter((j) => j.status === 'fetched').length <= 1);
      await new Promise((r) => { setTimeout(r, 15); });
    }
  };
  try {
    const { files } = await reformat.expand([movies]);
    reformat.add({ files, auto: true });
    await until(() => reformat.jobs.filter((j) => j.status === 'sent').length === 4);
    assert.deepEqual(seen, { moving: 1, making: 2, ahead: true });
    assert.equal(readdirSync(movies).filter((n) => n.endsWith('- Browser.mp4')).length, 4);

    // Paused with one that was fetched: it is still there after a restart. One that is being fetched can be cancelled.
    await reformat.clear(['sent']);
    for (const n of readdirSync(movies)) if (n.includes('Browser')) rmSync(join(movies, n));
    reformat.atOnce = 0;
    reformat.add({ files, auto: true });
    await until(() => reformat.jobs[0].phase === 'fetching');
    await reformat.drop(reformat.jobs[0].id);
    await until(() => reformat.jobs[0].status === 'fetched' && !reformat.working);
    reformat.pause(true);
    await reformat.close();
    const again = new Reformat({ dataDir, settings, queue, atOnce: 1 });
    assert.deepEqual(again.jobs.map((j) => j.status), ['fetched', 'waiting', 'waiting']);
    assert.ok(existsSync(join(again.jobs[0].folder, 'original')));
    await again.clear(['waiting', 'fetched']);
    assert.deepEqual([again.jobs, readdirSync(join(dataDir, 'stage'))], [[], []]);
    await again.close();
  } finally { await reformat.close(); await queue.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('subtitles that are the same are found', () => {
  const list = (change = (l) => l) => Array.from({ length: 100 }, (_, n) => change({ from: n * 3000, text: `Det her er linje nummer ${n}` }, n)).filter(Boolean);
  const first = list();
  assert.ok(sameText(first, list((l) => ({ from: l.from + 200, text: l.text.replace('linje', 'Iinje').toUpperCase() }))));
  assert.ok(sameText(first, list((l, n) => (n === 50 ? null : l))));
  assert.ok(!sameText(first, list((l, n) => (n % 10 ? l : { ...l, text: `[dør smækker] ${l.text}` })))); // for the hard of hearing
  assert.ok(!sameText(first, list((l) => ({ ...l, text: 'Her talte vi om musikken' })))); // a commentary
  assert.ok(!sameText(first, first.slice(0, 20)));
  assert.ok(!sameText(first, list((l) => ({ ...l, from: l.from + 1500 }))));
  assert.ok(!sameText([], []));
  const read = fromSrt(toSrt([{ from: 3723004, to: 3725000, text: 'Hej\ndu' }, { from: 3726000, to: 3727000, text: 'Ja', top: true }]));
  assert.deepEqual(read.map((l) => [l.from, l.text.trim()]), [[3723004, 'Hej\ndu'], [3726000, '{\\an8}Ja']]);
});

test('subtitles that are there twice are kept once', { skip: missing }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
  execFileSync('tar', ['xzf', new URL('subtitles.tar.gz', import.meta.url).pathname, '-C', dir]);
  writeFileSync(join(dir, 'other.srt'), '1\n00:00:01,000 --> 00:00:02,000\nNoget andet\n');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=720x576:r=25:d=20', '-c:v', 'mpeg2video', join(dir, 'v.mkv')]);
  const film = join(dir, 'film.mkv');
  execFileSync('mkvmerge', ['-q', '-o', film, join(dir, 'v.mkv'), ...[1, 2].flatMap(() => ['--language', '0:da', join(dir, 't.idx')]), '--language', '0:da', join(dir, 'other.srt')]);
  const settings = new Settings(join(dir, 'data', 'settings.json'));
  settings.update(settings.merge({ storage: 'local', subLangs: 'da' }));
  const queue = new Queue({ dataDir: join(dir, 'data'), settings, pollMs: 1e6 });
  const reformat = new Reformat({ dataDir: join(dir, 'data'), settings, queue });
  const job = { folder: join(dir, 'new'), notes: [] };
  mkdirSync(job.folder);
  job.subs = await reformat.subtitles(job, await probe(film), film);
  assert.deepEqual([job.subs.map((s) => [s.file, s.lang, s.read]), job.notes], [[['sub-0.srt', 'da', false], ['sub-1.srt', 'da', true]], ['Danish: the same subtitles were there twice, so one of them was left out']]);
  assert.deepEqual(readdirSync(job.folder).filter((n) => n.startsWith('sub-2') || n.startsWith('picture')), []);
  // What was corrected in the second of them, when both were kept, is not lost.
  const before = join(dir, 'before');
  mkdirSync(before);
  const lines = JSON.parse(readFileSync(join(job.folder, 'sub-1.json')));
  writeFileSync(join(before, 'sub-1.json'), JSON.stringify(lines));
  writeFileSync(join(before, 'sub-2.json'), JSON.stringify(lines.map((l, n) => (n ? l : { ...l, text: 'Mit eget', edited: true }))));
  await reformat.keepCorrections({ folder: before, subs: [job.subs[0], job.subs[1], { ...job.subs[1] }] }, job);
  assert.match(readFileSync(join(job.folder, 'sub-1.srt'), 'utf8'), /^1\n.*\nMit eget\n/);
  await reformat.close();
  await queue.close();
  rmSync(dir, { recursive: true });
});

test('only the languages of the user come along', { skip: missing }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
  const movies = join(dir, 'movies');
  mkdirSync(movies);
  writeFileSync(join(dir, 's.srt'), '1\n00:00:01,000 --> 00:00:02,000\nHej\n');
  const sound = ['-f', 'lavfi', '-i', 'sine=d=4'];
  const text = ['-i', join(dir, 's.srt')];
  const film = join(movies, 'Heat (1995) [tmdbid-949].mkv');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=320x240:r=25:d=4', ...sound, ...sound, ...sound, ...text, ...text, ...text, ...[0, 1, 2, 3, 4, 5, 6].flatMap((n) => ['-map', String(n)]), '-c:v', 'mpeg2video', '-c:a', 'ac3',
    '-metadata:s:a:0', 'language=ger', '-metadata:s:a:1', 'language=eng', '-metadata:s:a:2', 'language=fre', '-metadata:s:s:0', 'title=Danska', '-metadata:s:s:1', 'language=swe', '-metadata:s:s:2', 'language=eng', film]);
  const dataDir = join(dir, 'data');
  const settings = new Settings(join(dataDir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', audioLangs: 'da,en', subLangs: 'da', libraries: [{ type: 'movie', name: 'Movies', path: movies }] }));
  const queue = new Queue({ dataDir, settings, pollMs: 1e6 });
  queue.tmdb = { details: async () => ({ originalLang: 'de' }) };
  const reformat = new Reformat({ dataDir, settings, queue });
  const make = async (choice) => {
    reformat.add({ files: [{ path: film, ...choice }] });
    const job = reformat.jobs.at(-1);
    for (let n = 0; job.status !== 'ready'; n++) { assert.ok(n < 900 && job.status !== 'failed', JSON.stringify(job)); await new Promise((r) => { setTimeout(r, 50); }); }
    const made = [(await probe(reformat.video(job.id))).audio.map((a) => a.lang).join(), job.subs.map((s) => s.lang).join(), job.before.audio.length];
    await reformat.drop(job.id);
    return made;
  };
  assert.deepEqual(await make({}), ['de,en,fr', 'da', 3]);
  assert.deepEqual(await make({ sound: 'mine', text: 'all' }), ['de,en', 'da,sv,en', 3]);
  await reformat.close();
  await queue.close();
  rmSync(dir, { recursive: true });
});

test('two at a time only when it helps', () => {
  // Two that share the machine, and get `both` of their own speed when they do.
  const run = async (both) => {
    const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
    const settings = new Settings(join(dir, 'settings.json'));
    const queue = new Queue({ dataDir: dir, settings, pollMs: 1e6 });
    const reformat = new Reformat({ dataDir: dir, settings, queue, atOnce: 2, test: 0.4 });
    const held = new Set();
    for (const [n, speed] of [3, 1].entries()) reformat.encoders.set(n, { job: n, done: 0, speed, child: { kill: (s) => (s === 'SIGSTOP' ? held.add(n) : held.delete(n)) } });
    const clock = setInterval(() => { for (const e of reformat.encoders.values()) if (!held.has(e.job)) e.done += e.speed * (held.size ? 1 : both); }, 4);
    await reformat.measure();
    clearInterval(clock);
    reformat.encoders.clear();
    await reformat.close();
    const again = new Reformat({ dataDir: dir, settings, queue, atOnce: 2 });
    await again.close();
    await queue.close();
    rmSync(dir, { recursive: true, force: true });
    return [Math.round(reformat.gain.times * 5) / 5, reformat.atOnce, again.atOnce, held.size];
  };
  return Promise.all([run(0.7), run(0.5)]).then((r) => assert.deepEqual(r, [[1.4, 2, 2, 0], [1, 1, 1, 0]]));
});

test('a title from a disc is converted before it is uploaded', { skip: missing }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
  const file = (n) => join(dir, 'movies', n);
  mkdirSync(join(dir, 'movies'));
  execFileSync('tar', ['xzf', new URL('subtitles.tar.gz', import.meta.url).pathname, '-C', dir]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=720x576:r=25:d=20', '-f', 'lavfi', '-i', 'sine=d=20', '-c:v', 'mpeg2video', '-aspect', '16:9', '-b:v', '2M', '-c:a', 'ac3', join(dir, 'v.mkv')]);
  execFileSync('mkvmerge', ['-q', '-o', join(dir, 'rip.mkv'), '--language', '1:da', join(dir, 'v.mkv'), '--language', '0:da', '--default-track', '0:yes', join(dir, 't.idx')]);
  const dataDir = join(dir, 'data');
  const settings = new Settings(join(dataDir, 'settings.json'));
  // Danish is not among the languages, but was kept in the rip, and must not get lost here.
  // An older choice of quality still means a copy for browsers.
  writeFileSync(join(dir, 'old.json'), JSON.stringify({ values: { ripFormat: 'sharp' } }));
  assert.equal(new Settings(join(dir, 'old.json')).values.ripFormat, 'mp4');
  settings.update(settings.merge({ storage: 'local', subLangs: 'en', trickplay: 'off', ripFormat: 'mp4', libraries: [{ type: 'movie', name: 'Movies', path: join(dir, 'movies') }] }));
  const queue = new Queue({ dataDir, settings, tmdbBase: 'http://127.0.0.1:1' });
  const reformat = new Reformat({ dataDir, settings, queue });
  const rip = async (title, from, format) => {
    const group = queue.addDisc({ title, season: null, disc: null, label: title, type: 'movie', titles: [{ index: 0, label: 1, seconds: 5400, bytes: 1000, tracks: [] }] });
    await queue.setMatch(group.id, { type: 'movie', title, year: 1995 });
    if (format) await queue.editGroup(group.id, { format });
    const [item] = await queue.startRip(group.id, { auto: true });
    copyFileSync(from, join(dir, 'title.mkv'));
    await queue.ripDone(item, join(dir, 'title.mkv'));
    return item;
  };
  const until = async (test) => { for (let n = 0; !test(); n++) { assert.ok(n < 900, JSON.stringify([...queue.items.values()])); await new Promise((r) => { setTimeout(r, 50); }); } };

  const [heat, plain] = [await rip('Heat', join(dir, 'rip.mkv')), await rip('Plain', join(dir, 'rip.mkv'), 'original')];
  await until(() => heat.copying);
  // One that is not converted does not wait for the other.
  await until(() => plain.status === 'done');
  assert.equal(heat.status, 'queued');
  // The user can take it back while it is being made. It goes on, and is not sent before it is told to.
  await queue.editGroup(heat.group, { auto: false });
  assert.deepEqual([heat.status, Boolean(heat.copying)], ['review', true]);
  await until(() => heat.copy);
  await new Promise((r) => { setTimeout(r, 300); });
  assert.equal(heat.status, 'review');
  await queue.editGroup(heat.group, { auto: true });
  await until(() => heat.status === 'done');
  // The type of the file can be changed as long as it has not been made.
  const next = queue.nextCopy;
  queue.nextCopy = () => null;
  const late = await rip('Late', join(dir, 'rip.mkv'));
  await until(() => late.status === 'queued');
  assert.match(late.dest, /\.mp4$/);
  await queue.editGroup(late.group, { format: 'original' });
  await until(() => late.status === 'done');
  assert.deepEqual(readdirSync(file('Late (1995)')), ['Late (1995).mkv']);
  queue.nextCopy = next;
  assert.ok(readFileSync(file('Plain (1995)/Plain (1995).mkv')).equals(readFileSync(join(dir, 'rip.mkv'))));
  assert.deepEqual(readdirSync(file('Heat (1995)')).sort(), ['Heat (1995).da.default.srt', 'Heat (1995).mp4']);
  assert.equal((await probe(file('Heat (1995)/Heat (1995).mp4'))).video.codec, 'h264');
  assert.match(readFileSync(file('Heat (1995)/Heat (1995).da.default.srt'), 'utf8'), /Hvad laver du her/);
  // The clip to compare with is there until the title is taken out of the list.
  assert.ok(existsSync(reformat.clip(heat.id, 0)));
  await queue.remove(heat.id);
  assert.deepEqual(readdirSync(join(dataDir, 'stage')), []);

  // What cannot be converted is uploaded as it is.
  writeFileSync(join(dir, 'bad.mkv'), 'not a film');
  const bad = await rip('Bad', join(dir, 'bad.mkv'));
  await until(() => bad.status === 'done');
  assert.ok(bad.copyFailed);
  assert.deepEqual(readdirSync(file('Bad (1995)')), ['Bad (1995).mkv']);

  // Removed on the way: nothing is left. Subtitles of others are never replaced without asking.
  const gone = await rip('Gone', join(dir, 'rip.mkv'));
  await until(() => gone.copying);
  await queue.remove(gone.id);
  assert.deepEqual(readdirSync(join(dataDir, 'stage')), []);
  mkdirSync(file('Mine (1995)'));
  writeFileSync(file('Mine (1995)/Mine (1995).da.default.srt'), 'mine');
  const mine = await rip('Mine', join(dir, 'rip.mkv'));
  await until(() => mine.status === 'conflict');
  assert.equal(readFileSync(file('Mine (1995)/Mine (1995).da.default.srt'), 'utf8'), 'mine');

  // The text can be corrected before the upload and after it.
  const folder = queue.copyPath(mine);
  writeFileSync(join(folder, 'sub-0.json'), JSON.stringify([{ from: 0, to: 900, top: false, text: 'Hvod?', hard: true }]));
  mine.copy.subs[0].hard = 1;
  await reformat.correct(mine.id, [{ sub: 0, n: 0, text: 'Hvad?' }]);
  queue.retry(mine.id, true);
  await until(() => mine.status === 'done' && !queue.working);
  assert.match(readFileSync(file('Mine (1995)/Mine (1995).da.default.srt'), 'utf8'), /Hvad\?/);
  await reformat.correct(mine.id, [{ sub: 0, n: 0, text: 'Hvem?' }]);
  assert.match(readFileSync(file('Mine (1995)/Mine (1995).da.default.srt'), 'utf8'), /Hvem\?/);
  queue.clearDone();
  await until(() => !readdirSync(join(dataDir, 'stage')).length);
  await reformat.close();
  await queue.close();
  rmSync(dir, { recursive: true });
});
test('only the libraries with something new are scanned', async () => {
  const folders = [['Film', '/media/movies'], ['Børn', '/media/kids/movies'], ['TV', '/media/tv']].map(([Name, path], n) => ({ Name, Locations: [path], ItemId: `id${n}` }));
  const names = (library) => matchLibraries(folders, library).map((f) => f.Name);
  assert.deepEqual([{ path: '/media/movies' }, { path: '/srv/kids/movies' }, { path: '/media/tv/danish' }, { path: '/x/shows', name: 'tv' }, { path: '/movies' }, { path: '/x/y', name: 'z' }].map(names),
    [['Film'], ['Børn'], ['TV'], ['TV'], ['Film', 'Børn'], []]);
  const asked = [];
  let items = [];
  const rows = (url) => items.map((i) => ({ ...i, MediaSources: url.includes('ids=') ? i.MediaSources : undefined }));
  const server = createServer((req, res) => { if (req.method === 'POST') asked.push(req.url.split('?')[0]); res.end(JSON.stringify(req.url.startsWith('/Items?') && req.url.includes('collapseBoxSetItems=false') ? { Items: rows(req.url) } : folders)); }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const settings = { jellyfinUrl: `http://127.0.0.1:${server.address().port}`, jellyfinKey: 'k' };
  assert.deepEqual(await scanLibraries(settings, ['/media/tv', '/srv/kids/movies'], []), ['TV', 'Børn']);
  assert.equal(await scanLibraries(settings, ['/media/tv', '/unknown'], []), null);
  assert.deepEqual(asked, ['/Items/id2/Refresh', '/Items/id1/Refresh', '/Library/Refresh']);

  // Not before the last upload is done, and only once.
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
  const values = new Settings(join(dir, 'settings.json'));
  values.update(values.merge({ ...settings, storage: 'local', trickplay: 'off', libraries: [{ type: 'tv', name: 'TV', path: join(dir, 'tv') }] }));
  const queue = new Queue({ dataDir: dir, settings: values });
  asked.length = 0;
  queue.changed(join(dir, 'tv'));
  queue.items.set('a', { id: 'a', status: 'queued', received: 0, size: 1 });
  assert.equal(queue.mayScan(), false);
  queue.items.set('a', { id: 'a', status: 'review', rip: 'ripping', group: 'g' });
  queue.groups.set('g', { id: 'g', auto: true });
  assert.equal(queue.mayScan(), false);
  queue.scanSince -= 3700000; // it has waited long enough for the disc
  assert.equal(queue.mayScan(), true);
  queue.items.clear();
  queue.groups.clear();
  queue.kick();
  await queue.working;
  assert.deepEqual([asked, queue.needScan, queue.state().scan.names], [['/Items/id2/Refresh'], false, ['TV']]);

  // When Jellyfin does not answer, it is asked again later. The machine may turn off meanwhile.
  const url = values.values.jellyfinUrl;
  values.values.jellyfinUrl = 'http://127.0.0.1:1';
  queue.items.set('b', { id: 'b', status: 'done', dest: join(dir, 'tv/None.mkv') });
  queue.changed(join(dir, 'tv'), { id: 'b', path: join(dir, 'tv/Ærø/Ærø S01E01.mkv') });
  await queue.scan();
  assert.deepEqual([queue.scanStatus.error, queue.needScan, queue.mayScan(), queue.items.get('b').seen, queue.checks[0].asked], ['Jellyfin does not answer', true, false, 'wait', null]);
  values.values.jellyfinUrl = url;
  queue.nextScan = 0;
  assert.equal(queue.mayScan(), true);
  await queue.scan();
  assert.deepEqual([queue.scanStatus.ok, queue.needScan], [true, false]);
  // Then it looks whether the video is there. Another file with a similar name does not count.
  const look = async () => { Object.assign(queue.checks[0], { asked: 1, next: null }); queue.checkJellyfin(); await queue.checking; return queue.items.get('b').seen; };
  items = [{ Path: '/x/Mere Ærø/Ærø S01E01.mkv' }];
  assert.equal(await look(), 'asked');
  items = [{ Id: 'x', Path: 'D:\\TV\\Ærø\\ærø S01E01 - Other.mkv', MediaSources: [{ Path: 'D:\\TV\\Ærø\\Ærø S01E01.mkv'.normalize('NFD') }] }];
  assert.equal(await look(), 'yes');
  assert.deepEqual(queue.checks, []);
  queue.changed(join(dir, 'tv'), { id: 'b', path: join(dir, 'tv/None.mkv') });
  for (let n = 0; n < 7; n++) assert.equal(await look(), 'wait');
  // None are used up while the machine is off.
  assert.ok(queue.checks[0].next > Date.now() + 500000);
  queue.checkJellyfin();
  assert.equal(queue.checking, null);
  values.values.jellyfinUrl = 'http://127.0.0.1:1';
  await look();
  assert.equal(queue.state().scan.check, 'Jellyfin does not answer');
  values.values.jellyfinUrl = url;
  // Jellyfin is asked to scan once more before the user is told.
  queue.toScan.clear();
  assert.deepEqual([await look(), queue.needScan, queue.checks[0].asked], ['wait', true, null]);
  await queue.scan();
  for (let n = 0; n < 7; n++) assert.equal(await look(), 'asked');
  assert.equal(await look(), 'no');
  // It goes on looking, also after a restart, and also for those from before it did.
  assert.ok(queue.checks[0].next > Date.now() + 3000000);
  queue.checks = [];
  await queue.close();
  queue.save();
  const next = new Queue({ dataDir: dir, settings: values });
  assert.equal(next.items.get('b').seen, 'no');
  asked.length = 0;
  await next.seekAgain();
  assert.deepEqual([next.items.get('b').seen, asked], ['asked', ['/Items/id2/Refresh']]);
  items = [{ Path: '/tv/None.mkv' }];
  next.checks[0].next = 1;
  next.checkJellyfin();
  await next.checking;
  assert.deepEqual([next.items.get('b').seen, next.checks], ['yes', []]);
  // A file that another took the place of is not looked for.
  next.changed(join(dir, 'tv'), { id: 'b', path: join(dir, 'tv/None.mkv') });
  next.forget(join(dir, 'tv/None.mkv'));
  assert.deepEqual([next.items.get('b').seen, next.checks], [null, []]);
  await next.close();
  server.close();
  rmSync(dir, { recursive: true });
});

test('a film is not kept waiting for the others before Jellyfin is asked', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
  const [tv, movies] = [join(dir, 'tv'), join(dir, 'movies')];
  const asked = [];
  const server = createServer((req, res) => { if (req.method === 'POST') asked.push(req.url.split('/')[2]); res.end(JSON.stringify([['TV', tv], ['Film', movies]].map(([Name, path]) => ({ Name, Locations: [path], ItemId: Name })))); }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const values = new Settings(join(dir, 'settings.json'));
  values.update(values.merge({ jellyfinUrl: `http://127.0.0.1:${server.address().port}`, jellyfinKey: 'k', storage: 'local', trickplay: 'off', libraries: [{ type: 'tv', name: 'TV', path: tv }, { type: 'movie', name: 'Film', path: movies }] }));
  const queue = new Queue({ dataDir: dir, settings: values });
  const send = (root, name) => queue.changed(root, { id: name, path: join(root, name) });
  const coming = (id, dest, more) => queue.items.set(id, { id, status: 'queued', received: 0, size: 1, dest, ...more });
  const due = () => queue.dueScan()?.map((r) => r.slice(dir.length + 1)) ?? null;
  // The next film is on its way, and the show has one more episode.
  coming('next', join(movies, 'Alf 2 (1990)/Alf 2 (1990).mkv'));
  coming('more', join(tv, 'Show/Season 02/Show S02E01.mkv'));
  send(tv, 'Show/Season 01/Show S01E01.mkv');
  assert.equal(due(), null);
  send(movies, 'Alf (1990)/Alf (1990).mkv');
  assert.deepEqual(due(), ['movies']);
  queue.kick();
  await queue.working;
  assert.deepEqual([asked, [...queue.toScan], queue.checks.map((c) => Boolean(c.asked))], [['Film'], [tv], [false, true]]);
  // Not again at once, unless it was the last.
  queue.items.delete('more');
  assert.equal(due(), null);
  queue.scannedAt -= 600000;
  assert.deepEqual(due(), ['tv']);
  // The rest may come from a disc, or from the library.
  queue.groups.set('g', { id: 'g', auto: true });
  coming('more', join(tv, 'Show/Season 01/Show S01E02.mkv'), { status: 'review', rip: 'waiting', group: 'g' });
  assert.equal(due(), null);
  queue.groups.get('g').auto = false; // that one waits for the user
  assert.deepEqual(due(), ['tv']);
  queue.copiesComing = () => [join(tv, 'Show/Season 01/Show S01E03.mkv')];
  assert.equal(due(), null);
  queue.copiesComing = () => [join(tv, 'Show 2/Season 01/Show 2 S01E03.mkv')];
  assert.deepEqual(due(), ['tv']);
  queue.nextScan = Date.now() + 1000; // Jellyfin did not answer
  assert.equal(due(), null);
  queue.nextScan = 0;
  queue.scannedAt = Date.now();
  queue.items.clear();
  assert.deepEqual(due(), ['tv']);
  await queue.scan(queue.dueScan());
  assert.deepEqual([asked, due()], [['Film', 'TV'], null]);
  queue.groups.clear();
  await queue.close();
  server.close();
  rmSync(dir, { recursive: true });
});

test('everything can be kept just as it is on the disc', { skip: missing }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jellymaker-'));
  const [film, output] = [join(dir, 'film.mkv'), join(dir, 'sorted.mkv')];
  const sound = ['-f', 'lavfi', '-i', 'sine=d=1'];
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=320x240:r=25:d=1', ...sound, ...sound, '-map', '0', '-map', '1', '-map', '2', '-c:a', 'ac3', '-metadata:s:a:0', 'language=ger', '-metadata:s:a:1', 'language=dan', film]);
  const rules = { audioLangs: ['da'], subLangs: ['da'], subsOn: 'auto', original: null };
  const exact = await applyTracks(film, output, { ...rules, others: 'exact' });
  assert.deepEqual([exact.untouched, exact.audio.map((t) => [t.lang, t.on]), existsSync(output)], [true, [['de', true], ['da', false]], false]);
  const kept = await applyTracks(film, output, { ...rules, others: 'keep' });
  assert.deepEqual([kept.untouched, kept.audio.map((t) => [t.lang, t.on]), existsSync(output)], [undefined, [['da', true], ['de', false]], true]);
  rmSync(dir, { recursive: true });
});
