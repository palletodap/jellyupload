import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Reformat } from '../src/reformat.js';
import { Settings } from '../src/settings.js';
import { Work } from '../src/work.js';

test('the ring goes up all the way, also when a title is done', () => {
  const queue = { items: new Map(), receiving: new Set(), speed: null };
  const made = { rate: 0, paused: false, trouble: null, left: null };
  const reformat = { jobs: [], state() { return { ...made, jobs: this.jobs }; } };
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
  const dir = mkdtempSync(join(tmpdir(), 'jellyupload-library-'));
  const root = join(dir, 'shows');
  const put = (path) => { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), 'x'); };
  for (const p of ['Alf/Season 01/Alf S01E01.mkv', 'Alf/Season 01/Alf S01E02.mp4', 'Alf/Season 01/Alf S01E03.mkv', 'Alf/Season 01/Alf S01E03 - Browser.mp4', 'Alf/Season 01/Alf S01E01.srt', 'Alf/trailers/Trailer.mkv', 'Bo/Bo S01E01.mp4', 'Empty/readme.txt', '.jellyupload/originals/Old.mkv', 'Loose.avi']) put(p);
  const settings = new Settings(join(dir, 'settings.json'));
  settings.update(settings.merge({ storage: 'local', libraries: [{ type: 'tv', name: 'Shows', path: root }] }));
  const queue = { stage: join(dir, 'stage'), nextCopy: () => null };
  const reformat = new Reformat({ dataDir: dir, settings, queue });
  reformat.pump = () => {};
  const see = async (...more) => Object.fromEntries((await reformat.overview(root, ...more)).titles.map((t) => [t.name, [t.count, t.plays, t.listed]]));
  assert.deepEqual(await see(), { Alf: [3, 2, 0], Bo: [1, 1, 0], 'Loose.avi': [1, 0, 0] });
  await assert.rejects(reformat.overview(join(root, 'Alf')), /Choose a library/);
  // A whole folder takes only what does not play. One that is ticked by itself is taken anyway.
  const { files, have } = await reformat.expand([join(root, 'Alf')]);
  assert.deepEqual([files.map((f) => f.name), have], [['Alf S01E01.mkv'], 2]);
  assert.equal((await reformat.expand([join(root, 'Bo/Bo S01E01.mp4')])).files.length, 1);
  reformat.add({ files });
  put('Carl/Carl S01E01.mkv');
  assert.deepEqual(await see(), { Alf: [3, 2, 1], Bo: [1, 1, 0], 'Loose.avi': [1, 0, 0] }, 'kept, but what is in the list is new');
  await new Promise((r) => { setTimeout(r, 5); });
  queue.changedAt = Date.now();
  assert.deepEqual((await see()).Carl, [1, 0, 0], 'looked through again when something was added');
  await reformat.close();
  rmSync(dir, { recursive: true, force: true });
});
