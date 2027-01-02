import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { spawnSync } from 'node:child_process';
import { createApp } from '../src/server.js';
import { MakeMkv, findCopies, findDrives, parseLabel, parseLine, pickTitles, looksLikeSeries, readLabel, titleOf } from '../src/dvd.js';
import { gunzipSync } from 'node:zlib';
import { cellsOf, hidden, nameTitles, readLayout, report } from '../src/ifo.js';
import { copyTitle, Joiner, needsKey } from '../src/copy.js';
import { whyWait, signature } from '../src/auto.js';
import { Eta, piecesOf, workOf } from '../src/eta.js';
import { mockTmdb } from './mock-tmdb.js';

test('disc labels', () => {
  assert.deepEqual(parseLabel('THE_BEAR_S2_D1'), { title: 'The Bear', season: 2, disc: 1 });
  assert.deepEqual(parseLabel('THE_BEAR_S2D3'), { title: 'The Bear', season: 2, disc: 3 });
  assert.deepEqual(parseLabel('BLUE_MOUNTAIN_STATE_SEASON_1_DISC_2'), { title: 'Blue Mountain State', season: 1, disc: 2 });
  assert.deepEqual(parseLabel('101_DALMATIANS'), { title: '101 Dalmatians', season: null, disc: null });
  assert.equal(parseLabel('DVD_VIDEO').title, '');
  assert.equal(parseLabel('8_MILE_16X9').title, '8 Mile');
});
test('choosing titles', () => {
  const t = [130, 22, 23, 21, 22, 44].map((m, index) => ({ index, seconds: m * 60 }));
  assert.deepEqual(pickTitles(t, 'tv'), [1, 2, 3, 4]);
  assert.deepEqual(pickTitles(t, 'movie'), [0]);
  // A longer episode among the others, but not two in one.
  const real = (list) => list.map((m, index) => ({ index, seconds: m * 60 }));
  assert.deepEqual(pickTitles(real([124, 24, 24, 23, 24, 29]), 'tv'), [1, 2, 3, 4, 5]);
  assert.deepEqual(pickTitles(real([124, 23, 23, 24, 30, 46]), 'tv'), [1, 2, 3, 4]);
});
test('titles that repeat other titles are left out', () => {
  const cell = (first, last) => ({ set: 1, first, last });
  const t = [
    [cell(0, 49), cell(150, 199)], // put together from the next two
    [cell(0, 49), cell(50, 99)], [cell(100, 149), cell(150, 199)], [cell(200, 299)],
    [cell(200, 299)], // the same as the previous
    [cell(0, 299)], // play all
  ].map((cells, index) => ({ index, seconds: index === 5 ? 4200 : 1400, cells }));
  assert.deepEqual([...findCopies(t)], [[4, { title: 3, part: 1 }], [0, { title: 1, part: 1 }]]);
  assert.deepEqual(pickTitles(t, 'tv'), [1, 2, 3]);
  assert.deepEqual(pickTitles(t, 'movie'), [5]);

  // Each episode whole and without its first part, in either order.
  const pairs = [[cell(0, 99), 1440], [cell(8, 99), 1320], [cell(108, 199), 1320], [cell(100, 199), 1440], [cell(200, 299), 1440], [cell(208, 299), 1320]];
  assert.deepEqual(pickTitles(pairs.map(([c, seconds], index) => ({ index, seconds, cells: [c] })), 'tv'), [0, 3, 4]);
});
test('MakeMKV lines with commas and quotes', () => {
  assert.deepEqual(parseLine('MSG:5,0,1,"a, \\"b\\"","%1"'), { kind: 'MSG', fields: ['5', '0', '1', 'a, "b"', '%1'] });
});

// Two drives as Linux presents them: a built-in one and a USB one.
async function twoDrives(root) {
  const hardware = { sys: join(root, 'sys'), dev: join(root, 'dev') };
  await fs.mkdir(hardware.sys, { recursive: true });
  await fs.mkdir(join(hardware.dev, 'disk/by-id'), { recursive: true });
  for (const [name, bus, vendor, model] of [['sr0', 'pci/ata1', 'HL-DT-ST', 'DVDRAM GT80N'], ['sr1', 'pci/usb2/2-1', 'TSSTcorp', 'CDDVDW SE-208GB']]) {
    const device = join(root, 'devices', bus, name);
    await fs.mkdir(device, { recursive: true });
    await fs.writeFile(join(device, 'vendor'), `${vendor}\n`);
    await fs.writeFile(join(device, 'model'), `${model}  \n`);
    await fs.mkdir(join(hardware.sys, name));
    await fs.symlink(device, join(hardware.sys, name, 'device'));
    await fs.writeFile(join(hardware.dev, name), '');
  }
  await fs.symlink('../../sr1', join(hardware.dev, 'disk/by-id/usb-TSSTcorp'));
  return hardware;
}
// The first drive, for tests that only have one.
const single = (drives) => {
  const first = () => [...drives.all.values()][0];
  return { get state() { return first()?.state ?? { status: 'none' }; }, get busy() { return first()?.busy; }, get reading() { return first()?.reading; }, get label() { return first()?.label; }, poll: () => drives.poll(), list: () => drives.list(), start: (...a) => drives.start(...a) };
};
const discImage = (label) => {
  const image = Buffer.alloc(34816);
  image.write('\x01CD001', 32768, 'latin1');
  image.write(label.padEnd(32), 32768 + 40, 'latin1');
  return image;
};
test('several drives read and rip at the same time', async (t) => {
  const root = await fs.realpath(await fs.mkdtemp(join(tmpdir(), 'jellymaker-drives-')));
  const hardware = await twoDrives(root);
  const { queue, drives, settings } = createApp({ dataDir: join(root, 'data'), pollMs: 1e6, hardware, makemkv: fileURLToPath(new URL('fake-makemkvcon.js', import.meta.url)) });
  t.after(async () => { await drives.close(); await queue.close(); await fs.rm(root, { recursive: true }); });
  const [usb, internal] = [join(hardware.dev, 'sr1'), join(hardware.dev, 'sr0')];
  const seen = () => drives.state().map((d) => [d.name, d.status, d.label]);
  const groupIn = (id) => drives.get(id).group;
  const wait = async (check) => { for (let i = 0; i < 500 && !check(); i++) await new Promise((r) => setTimeout(r, 10)); assert.ok(check()); };

  assert.deepEqual((await findDrives(hardware)).map((d) => [d.name, d.usb, d.id]), [['Samsung SE-208GB', true, join(hardware.dev, 'disk/by-id/usb-TSSTcorp')], ['LG GT80N', false, internal]]);
  await drives.poll();
  assert.deepEqual(seen(), [['Samsung SE-208GB', 'empty', null], ['LG GT80N', 'empty', null]]);
  await fs.writeFile(internal, discImage('FIRST'));
  await fs.writeFile(usb, discImage('SECOND'));
  await drives.poll();
  assert.deepEqual(seen(), [['Samsung SE-208GB', 'ready', 'SECOND'], ['LG GT80N', 'ready', 'FIRST']]);
  assert.deepEqual((await drives.list()).map((d) => d.disc), ['SECOND', 'FIRST']);

  // Both rip at the same time, and stopping one leaves the other alone.
  const [first, second] = [groupIn('sr0'), groupIn('sr1')];
  await Promise.all([drives.start(first, { auto: false }), drives.start(second, { auto: false })]);
  const rips = (id) => queue.itemsOf({ id }).map((i) => i.rip);
  await wait(() => rips(first).includes('ripping') && rips(second).includes('ripping'));
  assert.ok(queue.promised() > 0);
  assert.throws(() => drives.start(first, {}), /busy/);
  await assert.rejects(drives.get('sr0').eject(), /busy/);
  await queue.stopRip(second);
  await wait(() => drives.get('sr1').state.status === 'finished');
  assert.equal(drives.get('sr0').state.status, 'ripping');
  await wait(() => drives.get('sr0').state.status === 'finished');
  assert.deepEqual(rips(first), ['done', 'done', 'done']);
  assert.equal(queue.promised(), 0);
  while (drives.get('sr0').busy || drives.get('sr1').busy) await Promise.all([drives.get('sr0').busy, drives.get('sr1').busy]);

  // A disc taken out of one drive does not touch what is in the other.
  await fs.writeFile(internal, discImage('THIRD'));
  await fs.writeFile(usb, discImage('FOURTH'));
  await drives.poll();
  const stays = groupIn('sr1');
  await fs.writeFile(internal, '');
  await drives.poll();
  assert.deepEqual(seen(), [['Samsung SE-208GB', 'ready', 'FOURTH'], ['LG GT80N', 'empty', null]]);
  assert.equal(queue.itemsOf({ id: stays }).length, 4);

  // Only the chosen drive, and then one that is unplugged.
  settings.update(settings.merge({ dvdDrive: internal }));
  await drives.poll();
  assert.deepEqual(seen(), [['LG GT80N', 'empty', null]]);
  assert.equal(queue.itemsOf({ id: stays }).length, 0);
  settings.update(settings.merge({ dvdDrive: 'auto' }));
  await fs.rm(join(hardware.sys, 'sr0'), { recursive: true });
  await drives.poll();
  assert.deepEqual(seen(), [['Samsung SE-208GB', 'ready', 'FOURTH']]);
  await fs.rm(hardware.sys, { recursive: true });
  await assert.rejects(drives.test({ dvdDrive: 'auto' }), /No DVD drive found/);
});

test('drives of the same model get a number', async (t) => {
  const root = await fs.realpath(await fs.mkdtemp(join(tmpdir(), 'jellymaker-same-')));
  t.after(() => fs.rm(root, { recursive: true }));
  const hardware = await twoDrives(root);
  for (const [file, text] of [['vendor', 'TSSTcorp'], ['model', 'CDDVDW SE-208GB']]) await fs.writeFile(join(hardware.sys, 'sr0/device', file), text);
  assert.deepEqual((await findDrives(hardware)).map((d) => d.name), ['Samsung SE-208GB (1)', 'Samsung SE-208GB (2)']);
});

test('disc to finished episodes, edited while ripping', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-dvd-'));
  for (const d of ['film', 'serier']) await fs.mkdir(join(root, d));
  const device = join(root, 'disc');
  const tmdb = mockTmdb().listen(0, '127.0.0.1');
  await once(tmdb, 'listening');
  const { queue, drives, settings } = createApp({ dataDir: join(root, 'data'), tmdbBase: `http://127.0.0.1:${tmdb.address().port}`, retryMs: 20, pollMs: 20, makemkv: fileURLToPath(new URL('fake-makemkvcon.js', import.meta.url)) });
  t.after(async () => { tmdb.close(); tmdb.closeAllConnections(); await drives.close(); await queue.close(); await fs.rm(root, { recursive: true }); });
  settings.update(settings.merge({ storage: 'local', libraries: [{ type: 'movie', path: join(root, 'film') }, { type: 'tv', path: join(root, 'serier') }], tmdbKey: 'k', dvdDrive: device }));
  queue.applySettings();
  const drive = single(drives);
  const until = async (check) => { for (let i = 0; i < 400; i++) { const v = check(); if (v) return v; await new Promise((r) => setTimeout(r, 10)); } throw new Error(`Timed out: ${JSON.stringify([drive.state, queue.state()])}`); };
  const insert = async (label) => {
    const image = Buffer.alloc(34816);
    image.write('\x01CD001', 32768, 'latin1');
    image.write(label.padEnd(32), 32768 + 40, 'latin1');
    await fs.writeFile(device, image);
  };
  const items = () => [...queue.items.values()];

  await insert('THE_BEAR_S2_D1');
  assert.equal(await readLabel(device), 'THE_BEAR_S2_D1');
  await until(() => items().length === 4 && items()[0].dest);
  assert.deepEqual(items().map((i) => [i.selected, i.season, i.episode]), [[true, 2, 1], [true, 2, 2], [true, 2, 3], [false, null, null]]);
  const group = [...queue.groups.values()][0];
  assert.equal(group.auto, false);
  assert.equal((await queue.tmdb.season(136315, 2))[2].name, 'Sundae');

  await drive.start(group.id, { auto: true });
  assert.throws(() => drive.start(group.id, {}), /busy/);
  assert.equal(items().length, 3);
  await assert.rejects(queue.approve(group.id), /Wait/);
  await queue.editGroup(group.id, { season: '2', firstEpisode: '2' });
  // Each episode is uploaded while the next ones are still being ripped.
  await until(() => items()[0].status === 'done');
  assert.notEqual(items()[2].rip, 'done');
  assert.equal(items()[2].status, 'review');
  await until(() => items().every((i) => i.status === 'done'));
  const season = join(root, 'serier/The Bear (2022) [tmdbid-136315]/Season 02');
  assert.deepEqual((await fs.readdir(season)).sort(), ['The Bear (2022) S02E02 - Pasta.mkv', 'The Bear (2022) S02E03 - Sundae.mkv', 'The Bear (2022) S02E04 - Honeydew.mkv']);
  assert.equal(await fs.readFile(join(season, 'The Bear (2022) S02E03 - Sundae.mkv'), 'utf8'), 'rip 1');

  // Disc 2: the first episode is unknown and must be filled in. Removing the disc removes the suggestion.
  await insert('THE_BEAR_S2_D2');
  await until(() => items().filter((i) => i.rip === 'pending').length === 4);
  assert.equal(items().find((i) => i.selected && i.rip === 'pending').episode, null);
  await fs.rm(device);
  await until(() => !items().some((i) => i.rip === 'pending') && drive.state.status === 'none');

  // Without a number the first episode waits, and two with the same number are not both sent.
  await insert('THE_BEAR_S2_D2');
  await until(() => drive.state.status === 'ready' && items().filter((i) => i.selected && i.rip === 'pending').length === 3);
  const unsure = [...queue.groups.values()].find((g) => g.id === drive.state.group);
  await drive.start(unsure.id, { auto: true });
  const [one, two, three] = queue.itemsOf(unsure);
  await until(() => one.rip === 'done' && two.rip === 'ripping');
  await queue.editItem(two.id, { episode: 6 });
  await until(() => two.status === 'done');
  assert.deepEqual([one.status, unsure.auto], ['review', true]);
  await queue.editItem(one.id, { episode: 6 });
  await until(() => unsure.error);
  assert.match(unsure.error, /same name/);
  await queue.editItem(one.id, { episode: 5 });
  await queue.editItem(three.id, { episode: 7 });
  await queue.editGroup(unsure.id, { auto: true });
  await until(() => [one, two, three].every((i) => i.status === 'done'));
  await until(() => drive.state.status === 'finished');
  await fs.rm(device);
  await until(() => drive.state.status === 'none');

  // Cancel in the middle of a rip.
  await insert('THE_BEAR_S2_D1');
  await until(() => drive.state.status === 'ready' && items().some((i) => i.rip === 'pending'));
  const again = [...queue.groups.values()].find((g) => g.disc && queue.itemsOf(g, 'review').length);
  await drive.start(again.id, { auto: false });
  await until(() => items().some((i) => i.rip === 'ripping'));
  await queue.removeGroup(again.id);
  await until(() => drive.state.status === 'finished');
  assert.deepEqual(await fs.readdir(queue.stage), []);

  // Stop after the first title, and keep it.
  settings.update(settings.merge({ trickplay: 'off' }));
  await fs.rm(device);
  await until(() => drive.state.status === 'none');
  await insert('THE_BEAR_S2_D1');
  await until(() => drive.state.status === 'ready' && items().some((i) => i.rip === 'pending'));
  const third = [...queue.groups.values()].find((g) => g.disc && queue.itemsOf(g, 'review').length);
  await drive.start(third.id, { auto: false });
  await until(() => queue.itemsOf(third).some((i) => i.rip === 'done') && queue.itemsOf(third).some((i) => i.rip === 'ripping'));
  const kept = queue.itemsOf(third).filter((i) => i.rip === 'done').map((i) => i.id);
  await queue.stopRip(third.id);
  await until(() => drive.state.status === 'finished');
  assert.deepEqual(queue.itemsOf(third).map((i) => [i.id, i.rip]), kept.map((id) => [id, 'done']));
  assert.deepEqual(await fs.readdir(queue.stage), kept);
});

test('the drive rests when the disc has been read, and starts again for a rip', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-rest-'));
  const hardware = { sys: join(root, 'sys'), dev: join(root, 'dev'), udev: join(root, 'udev') };
  for (const d of [join(hardware.sys, 'sr0/device'), hardware.dev, hardware.udev, join(root, 'film')]) await fs.mkdir(d, { recursive: true });
  await fs.writeFile(join(hardware.sys, 'sr0/dev'), '11:0\n');
  const device = join(hardware.dev, 'sr0');
  const insert = async (label) => {
    const image = Buffer.alloc(34816);
    image.write('\x01CD001', 32768, 'latin1');
    image.write(label.padEnd(32), 32768 + 40, 'latin1');
    await fs.writeFile(device, image);
    await fs.writeFile(join(hardware.udev, 'b11:0'), `I:123\nE:ID_CDROM=1\nE:ID_CDROM_MEDIA=1\nE:ID_FS_LABEL=${label}\n`);
  };
  await insert('BIG_BUCK_BUNNY');
  const { queue, drives, settings } = createApp({ dataDir: join(root, 'data'), pollMs: 1e6, hardware, makemkv: fileURLToPath(new URL('fake-makemkvcon.js', import.meta.url)) });
  t.after(async () => { await drives.close(); await queue.close(); await fs.rm(root, { recursive: true }); });
  settings.update(settings.merge({ storage: 'local', libraries: [{ type: 'movie', path: join(root, 'film') }], dvdDrive: 'auto' }));
  const motor = [];
  const drive = single(drives);
  drives.options.motor = async (d, on) => { assert.equal(d, device); motor.push(on ? 'start' : 'stop'); };
  await drive.poll();
  assert.equal(drive.state.status, 'ready');
  await drive.reading;
  assert.deepEqual(motor, []);
  for (let i = 0; i < 3; i++) await drive.poll();
  assert.deepEqual(motor, ['stop']);
  // At rest nothing is read: the disc could not be, and is still known.
  await fs.rename(device, `${device}.away`);
  await drive.poll();
  assert.equal(drive.state.status, 'ready');
  assert.equal((await drive.list())[0].disc, 'BIG_BUCK_BUNNY');
  await fs.rename(`${device}.away`, device);

  const group = [...queue.groups.values()][0];
  await drive.start(group.id, {});
  while (drive.busy) await drive.busy;
  assert.deepEqual(motor, ['stop', 'start']);
  await drive.poll();
  assert.deepEqual(motor, ['stop', 'start', 'stop']);

  await insert('ANOTHER_DISC');
  await drive.poll();
  assert.deepEqual([drive.label, motor.at(-1)], ['ANOTHER_DISC', 'start']);
  await drive.reading;
  await drive.poll();
  // The disc is taken out.
  await fs.writeFile(join(hardware.udev, 'b11:0'), 'I:123\nE:ID_CDROM=1\n');
  await fs.rm(device);
  await drive.poll();
  assert.equal(drive.state.status, 'none');
});

test('rip progress is only for the video itself', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-progress-'));
  t.after(() => fs.rm(root, { recursive: true }));
  // What MakeMKV 2.1.0 really prints, shortened, with a read error added.
  const lines = ['PRGT:5018,0,"Scanning CD-ROM devices"', 'PRGV:65536,65536,65536', 'PRGT:3100,0,"Opening DVD disc"', 'PRGV:65536,4000,65536', 'PRGT:5024,0,"Saving all titles to MKV files"',
    'MSG:5014,131072,2,"Saving 1 titles into directory x","Saving %1 titles into directory %2","1","x"', 'PRGV:0,16384,65536', "MSG:2003,0,3,\"Error 'Scsi error' occurred while reading\",\"\"", 'PRGV:0,65536,65536'];
  const command = join(root, 'makemkvcon');
  await fs.writeFile(command, `#!/bin/sh\ncat <<'END'\n${lines.join('\n')}\nEND\nfor last; do :; done; echo x > "$last/t.mkv"\n`, { mode: 0o755 });
  const seen = [];
  let errors = 0;
  await new MakeMkv({ dataDir: root, command }).rip('iso:x', 0, join(root, 'out'), { onProgress: (p) => seen.push(p), onPhase: (p) => seen.push(p), onReadError: () => { errors++; } });
  assert.deepEqual(seen, [0, 'opening', 0, null, 0.25, 1]);
  assert.equal(errors, 1);
});

test('episodes that are parts of one "Play all" title', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-parts-'));
  t.after(() => fs.rm(root, { recursive: true }));
  const image = gunzipSync(await fs.readFile(new URL('menu.iso.gz', import.meta.url)));
  // The two chapters of title 1 become episode 1 and episode 2.
  for (let s = 0; s < image.length; s += 2048) {
    if (image.toString('latin1', s, s + 12) !== 'DVDVIDEO-VTS') continue;
    const table = s + image.readUInt32BE(s + 0xc8) * 2048;
    const chapters = table + image.readUInt32BE(table + 8);
    image.writeUInt32BE(0x00010001, chapters);
    image.writeUInt32BE(0x00020001, chapters + 4);
  }
  await fs.writeFile(join(root, 'disc.iso'), image);
  const layout = await readLayout(join(root, 'disc.iso'));
  assert.deepEqual(layout.get(1).map((p) => p.seconds), [635, 650]);

  // What MakeMKV 2.1.0 prints for such a disc. Every title has number 01.
  const lines = [['1', '0:10:35'], ['1/1', '0:10:50'], ['1/2', '0:10:50']].map(([name, time]) => `MSG:3028,0,3,"Title #${name} was added (2 cell(s), ${time})","Title #%1 was added (%2 cell(s), %3)","${name}","2","${time}"`);
  lines.push('MSG:3027,0,3,"Title #01/2 in VTS 1 is equal to title #01/1 and was skipped","","1","#01/1","#01/2"');
  for (const [i, time] of ['0:10:35', '0:10:50'].entries()) lines.push(`TINFO:${i},9,0,"${time}"`, `TINFO:${i},24,0,"01"`);
  const command = join(root, 'makemkvcon');
  await fs.writeFile(command, `#!/bin/sh\ncat <<'END'\n${lines.join('\n')}\nEND\n`, { mode: 0o755 });
  const { titles } = await new MakeMkv({ dataDir: root, command }).titles('iso:x', {});
  for (const x of titles) x.cells = cellsOf(x, layout);
  assert.deepEqual(titles.map((x) => [x.number, x.part, x.cells[0].first]), [[1, 0, 0], [1, 1, 29221]]);
  assert.deepEqual(pickTitles(titles, 'tv'), [0, 1]);
  // Nothing is claimed about a title whose length does not fit.
  assert.equal(cellsOf({ number: 1, part: 0, seconds: 1300 }, layout), undefined);
});

test('specials and extra material', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-extra-'));
  const tmdb = mockTmdb().listen(0, '127.0.0.1');
  await once(tmdb, 'listening');
  const { queue, drives, settings } = createApp({ dataDir: join(root, 'data'), tmdbBase: `http://127.0.0.1:${tmdb.address().port}`, retryMs: 20, pollMs: 1e6 });
  t.after(async () => { tmdb.close(); tmdb.closeAllConnections(); await drives.close(); await queue.close(); await fs.rm(root, { recursive: true }); });
  settings.update(settings.merge({ storage: 'local', trickplay: 'off', tmdbKey: 'k', libraries: [{ type: 'movie', path: join(root, 'film') }, { type: 'tv', path: join(root, 'serier') }] }));
  queue.applySettings();
  const disc = (type, minutes) => queue.addDisc({ title: 'The Bear', season: type === 'tv' ? 2 : null, disc: 1, label: 'DISC', type, titles: minutes.map((m, index) => ({ index, seconds: m * 60, bytes: 1000, tracks: { audio: [], subs: [] } })) });
  const wait = async (check) => { for (let i = 0; i < 300 && !check(); i++) await new Promise((r) => setTimeout(r, 10)); assert.ok(check()); };
  const names = (list) => list.map((i) => i.dest && i.dest.split('/').slice(-2).join('/'));

  // Show: short titles are listed but never chosen. Extras and specials keep their place when the rest is numbered.
  const show = disc('tv', [30, 31, 3, 29, 12, 14]);
  await wait(() => show.match);
  const all = queue.itemsOf(show);
  assert.deepEqual(all.map((i) => i.selected), [true, true, false, true, false, false]);
  for (const n of [2, 4, 5]) await queue.editItem(all[n].id, { selected: true });
  assert.deepEqual([all[4].season, all[4].episode], [2, null]);
  await queue.editItem(all[2].id, { type: 'deleted scenes' });
  await queue.editItem(all[4].id, { type: 'behind the scenes', extraName: 'In the kitchen: part 1/2' });
  await queue.editItem(all[5].id, { type: 'special' });
  await queue.editItem(all[5].id, { episode: 1 });
  await queue.editGroup(show.id, { season: 2, firstEpisode: 1 });
  assert.deepEqual(all.map((i) => i.episode), [1, 2, null, 3, null, 1]);
  assert.deepEqual([names(all)[2], names(all)[4]], ['deleted scenes/Deleted scene 1.mkv', 'behind the scenes/In the kitchen - part 1-2.mkv']);
  assert.match(all[5].dest, /\/Season 00\/The Bear \(2022\) S00E01/);

  // A number already used on the server is skipped, whatever the case of the folder.
  const base = all[2].dest.split('/').slice(0, -2).join('/');
  await fs.mkdir(join(base, 'Deleted Scenes'), { recursive: true });
  await fs.writeFile(join(base, 'Deleted Scenes/Deleted scene 1.mkv'), '');
  queue.listings.clear();
  await queue.editItem(all[2].id, {});
  assert.equal(names(all)[2], 'Deleted Scenes/Deleted scene 2.mkv');
  await queue.editItem(all[2].id, { type: 'episode' });
  assert.deepEqual([all[2].extra, all[2].season, all[2].dest], [null, 2, null]);
  await queue.editItem(all[2].id, { type: 'interviews' });

  // All of it is uploaded, each to its own place.
  for (const i of all) { await fs.writeFile(queue.stagePath(i), 'x'.repeat(1000)); Object.assign(i, { rip: 'done', received: 1000 }); }
  await queue.approve(show.id);
  await wait(() => all.every((i) => i.status === 'done'));
  assert.deepEqual((await fs.readdir(base)).sort(), ['Deleted Scenes', 'Season 00', 'Season 02', 'behind the scenes', 'interviews']);

  // Movie: a second title is extra material, unless it replaces the first.
  const movie = disc('movie', [100, 20, 5]);
  await queue.setMatch(movie.id, { type: 'movie', title: 'Some Movie', year: 2006 });
  const [main, making, trailer] = queue.itemsOf(movie);
  await queue.editItem(making.id, { selected: true });
  await queue.editItem(trailer.id, { selected: true });
  await queue.editItem(trailer.id, { type: 'trailers' });
  assert.deepEqual(names([main, making, trailer]), ['Some Movie (2006)/Some Movie (2006).mkv', 'extras/Extra 1.mkv', 'trailers/Trailer 1.mkv']);
  await queue.editItem(trailer.id, { selected: false });
  await queue.editItem(main.id, { selected: false });
  assert.deepEqual([making.extra, names([making])[0]], [null, 'Some Movie (2006)/Some Movie (2006).mkv']);
});
test('short titles do not affect the choice of the long ones', () => {
  const cell = (first, last) => ({ set: 1, first, last });
  const titles = [[5400, cell(0, 999)], ...Array.from({ length: 10 }, (_, i) => [540, cell(i * 100, i * 100 + 99)]), [120, cell(2000, 2050)]].map(([seconds, c], index) => ({ index, seconds, cells: [c] }));
  assert.deepEqual(pickTitles(titles, 'movie'), [0]);
  assert.equal(looksLikeSeries(titles, null), false);
  assert.deepEqual([...findCopies(titles).keys()], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('ejecting while the disc is being read', async (t) => {
  const root = await fs.realpath(await fs.mkdtemp(join(tmpdir(), 'jellymaker-eject-')));
  const device = join(root, 'disc');
  const command = join(root, 'makemkvcon');
  await fs.writeFile(command, `#!/bin/sh\necho $$ >> ${root}/started\nexec sleep 60\n`, { mode: 0o755 });
  const { queue, drives, settings } = createApp({ dataDir: join(root, 'data'), pollMs: 1e6, makemkv: command });
  t.after(async () => { await drives.close(); await queue.close(); await fs.rm(root, { recursive: true }); });
  settings.update(settings.merge({ dvdDrive: device }));
  await fs.writeFile(device, discImage('SLOW'));
  const poll = drives.poll();
  const started = async () => (await fs.readFile(join(root, 'started'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean);
  for (let i = 0; i < 300 && !(await started()).length; i++) await new Promise((r) => setTimeout(r, 10));
  const drive = [...drives.all.values()][0];
  assert.equal(drive.state.status, 'scanning');
  let running = null;
  drive.openTray = async () => { try { process.kill(Number((await started())[0]), 0); running = true; } catch { running = false; } await fs.writeFile(device, ''); };
  await drive.eject();
  await poll;
  assert.equal(running, false); // MakeMKV has let go of the drive before the tray opens
  assert.deepEqual([drive.state.status, drive.state.error, queue.items.size], ['error', 'Reading was stopped', 0]);
  await drives.poll();
  assert.equal(drive.state.status, 'empty');

  // The same disc is read again when it is put back. This time it is taken out by hand, and then MakeMKV says nothing.
  drive.watchMs = 10;
  for (const [change, error] of [[() => { drive.trayState = async () => 'open'; }, /taken out/], [() => { drive.trayState = async () => null; drive.patience = 50; }, /in time/]]) {
    const before = (await started()).length;
    drive.trayState = async () => null;
    await fs.writeFile(device, discImage('SLOW'));
    const again = drives.poll();
    for (let i = 0; i < 300 && (await started()).length === before; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(drive.state.status, 'scanning');
    change();
    await again;
    assert.match(drive.state.error, error);
    await fs.writeFile(device, '');
    await drives.poll();
    assert.equal(drive.state.status, 'empty');
    assert.equal(drive.state.open, await drive.trayState() === 'open'); // Eject is hidden when the tray is out
  }
});

test('what is already on the server is found before the rip', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-there-'));
  const season = join(root, 'serier/The Bear (2022)/Sæson 2');
  await fs.mkdir(season, { recursive: true });
  await fs.mkdir(join(root, 'film/Alene hjemme 2 (1992) [tmdbid-772]'), { recursive: true });
  for (const name of ['the.bear.s02e01-e02.dvdrip.avi', 'The Bear S02E03.srt', 'The Bear S03E03.mkv']) await fs.writeFile(join(season, name), 'x');
  const tmdb = mockTmdb().listen(0, '127.0.0.1');
  await once(tmdb, 'listening');
  const device = join(root, 'disc');
  const { queue, drives, settings } = createApp({ dataDir: join(root, 'data'), tmdbBase: `http://127.0.0.1:${tmdb.address().port}`, retryMs: 20, pollMs: 1e6, makemkv: fileURLToPath(new URL('fake-makemkvcon.js', import.meta.url)) });
  t.after(async () => { tmdb.close(); tmdb.closeAllConnections(); await drives.close(); await queue.close(); await fs.rm(root, { recursive: true }); });
  settings.update(settings.merge({ storage: 'local', libraries: [{ type: 'movie', path: join(root, 'film') }, { type: 'tv', path: join(root, 'serier') }], tmdbKey: 'k', dvdDrive: device }));
  queue.applySettings();
  await fs.writeFile(device, discImage('THE_BEAR_S2_D1'));
  await drives.poll();
  const items = [...queue.items.values()];
  const until = async (check) => { for (let i = 0; i < 300 && !check(); i++) await new Promise((r) => setTimeout(r, 10)); assert.ok(check()); };
  await until(() => items[0].dest);
  // A double episode covers two titles. A subtitle or another season does not count.
  const old = 'the.bear.s02e01-e02.dvdrip.avi';
  assert.deepEqual(items.map((i) => i.there), [old, old, null, null]);
  const group = [...queue.groups.values()][0];
  await queue.editGroup(group.id, { season: '2', firstEpisode: '2' });
  assert.deepEqual(items.map((i) => i.there), [old, null, null, null]);
  const name = () => items[0].dest?.split('/').at(-1);
  assert.equal(name(), 'The Bear (2022) S02E02 - Pasta.mkv');
  for (const [on, wanted] of [['off', 'The Bear (2022) S02E02.mkv'], ['on', 'The Bear (2022) S02E02 - Pasta.mkv']]) {
    settings.update(settings.merge({ episodeTitles: on }));
    queue.applySettings();
    await until(() => name() === wanted);
  }
  await queue.editGroup(group.id, { skipThere: true });
  assert.deepEqual(items.map((i) => i.selected), [false, true, true, false]);

  // Movies: an empty folder does not count, nor does a trailer. A file directly in the library does.
  const film = join(root, 'film');
  const check = async () => { queue.listings.clear(); await queue.setMatch(group.id, { type: 'movie', tmdb: 772 }); return items.find((i) => i.selected).there; };
  assert.equal(await check(), null);
  await fs.writeFile(join(film, 'Alene hjemme 2 (1992) [tmdbid-772]/Alene hjemme 2-trailer.mp4'), 'x');
  assert.equal(await check(), null);
  await fs.writeFile(join(film, 'Home Alone 2 - Lost in New York (1992).avi'), 'x');
  assert.equal(await check(), 'Home Alone 2 - Lost in New York (1992).avi');
  await fs.writeFile(join(film, 'Alene hjemme 2 (1992) [tmdbid-772]/film.mkv'), 'x');
  assert.equal(await check(), 'film.mkv');

  // When the server does not answer, that is said, and it is tried again.
  const { list } = queue.target;
  queue.target.list = async () => { throw new Error('No connection'); };
  assert.equal(await check(), null);
  assert.equal(group.unchecked, true);
  queue.target.list = list;
  queue.listings.clear();
  group.nextCheck = 0;
  await until(() => group.unchecked === false && items.find((i) => i.selected).there === 'film.mkv');
});

test('titles are ripped from one opening of the disc', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-once-'));
  const device = join(root, 'disc');
  const { queue, drives, settings } = createApp({ dataDir: join(root, 'data'), retryMs: 1e6, pollMs: 1e6, makemkv: fileURLToPath(new URL('fake-makemkvcon.js', import.meta.url)) });
  t.after(async () => { delete process.env.FAKE_FAIL; await drives.close(); await queue.close(); await fs.rm(root, { recursive: true }); });
  settings.update(settings.merge({ dvdDrive: device }));
  const log = async () => { const text = await fs.readFile(`${device}.log`, 'utf8'); await fs.rm(`${device}.log`); return text.trim().split('\n'); };
  const rip = async (pick, during = () => {}, change = () => {}) => {
    await fs.writeFile(device, '');
    await drives.poll();
    await fs.writeFile(device, discImage('THE_BEAR_S2_D1'));
    await drives.poll();
    const drive = [...drives.all.values()][0];
    const items = [...queue.items.values()].filter((i) => i.rip === 'pending');
    for (const [n, i] of items.entries()) i.selected = pick.includes(n);
    change(drive);
    await drive.start(items[0].group, {});
    await during(items);
    await drive.busy;
    const out = [];
    for (const i of items.filter((i) => i.selected)) out.push(i.rip === 'done' ? await fs.readFile(queue.stagePath(i), 'utf8') : i.rip);
    assert.deepEqual((await fs.readdir(queue.stage)).filter((n) => n.startsWith('rip-')), []);
    return out;
  };
  const until = async (check) => { for (let i = 0; i < 400 && !check(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(check()); };

  assert.deepEqual(await rip([0, 1, 2]), ['rip 0', 'rip 1', 'rip 2']);
  assert.deepEqual(await log(), ['all']);
  // A small title nobody asked for is passed over. A large one is not worth it, so the titles are opened one by one.
  assert.deepEqual(await rip([0, 2]), ['rip 0', 'rip 2']);
  assert.deepEqual(await log(), ['all']);
  assert.deepEqual(await rip([1, 2], undefined, (drive) => { drive.titles[0].bytes = 1e9; }), ['rip 1', 'rip 2']);
  assert.deepEqual(await log(), ['1', '2']);
  assert.deepEqual(await rip([0, 1, 3], undefined, (drive) => { drive.titles[2].bytes = 1e9; }), ['rip 0', 'rip 1', 'rip 3']);
  assert.deepEqual(await log(), ['all', '3']);
  // One that was forgotten is added during the rip: on the way when it comes later on the disc, and otherwise afterwards.
  const add = (title, when) => async (items) => {
    await until(() => when(items));
    await drives.addTitle(items[0].group, title);
    await assert.rejects(drives.addTitle(items[0].group, title), /already/);
    const item = [...queue.items.values()].find((i) => i.group === items[0].group && i.title === title);
    added = item;
    assert.equal(item.rip, 'waiting');
    assert.equal(item.selected, true);
    assert.ok(queue.discs.find([...drives.all.values()][0].print).missing.some((m) => m.title === title));
  };
  let added;
  const started = (n) => (items) => items[n].rip === 'ripping' && items[n].ripped > 0;
  assert.deepEqual(await rip([0, 1], add(2, started(0))), ['rip 0', 'rip 1']);
  assert.deepEqual([added.rip, added.season, added.episode, await fs.readFile(queue.stagePath(added), 'utf8')], ['done', 2, 3, 'rip 2']);
  assert.deepEqual(await log(), ['all']);
  assert.deepEqual(await rip([1, 2], add(0, started(1))), ['rip 1', 'rip 2']);
  assert.deepEqual([added.rip, added.episode, await fs.readFile(queue.stagePath(added), 'utf8')], ['done', null, 'rip 0']);
  assert.deepEqual(await log(), ['all', '0']);
  // Also while the last title is being finished, and not when the rip is over.
  assert.deepEqual(await rip([0], add(1, started(0))), ['rip 0']);
  assert.equal(added.rip, 'done');
  assert.deepEqual(await log(), ['0', '1']);
  await assert.rejects(drives.addTitle(added.group, 2), /not being ripped any more/);

  // Cancelling one, and one that cannot be saved, do not touch the others.
  assert.deepEqual(await rip([0, 1, 2], async (items) => { await until(() => items[1].rip === 'ripping' && items[1].ripped > 0); await queue.remove(items[1].id); }), ['rip 0', 'removed', 'rip 2']);
  assert.equal((await log())[0], 'all');
  process.env.FAKE_FAIL = '1';
  assert.deepEqual(await rip([0, 1, 2]), ['rip 0', 'failed', 'rip 2']);
  assert.deepEqual(await log(), ['all']);
});

test('when a movie may be uploaded without asking', () => {
  const v = { audioLangs: 'da,en', subLangs: 'da', subsOn: 'auto' };
  const track = (lang, on = false) => ({ lang, on });
  const group = { type: 'movie', certain: true, match: { minutes: 110, originalLang: 'en' } };
  const item = { seconds: 106 * 60, tracks: { audio: [track('en', true)], subs: [track('da')] } };
  const why = (change = {}, g = {}, rules = {}) => whyWait({ ...group, ...g }, [{ ...item, ...change }], { ...v, ...rules });
  assert.deepEqual(why(), []);
  assert.match(why({}, { type: 'tv' })[0], /episode numbers/);
  assert.match(why({}, { certain: false })[0], /title is right/);
  assert.match(why({ seconds: 60 * 60 })[0], /110 min on TMDB, but 60/);
  assert.match(why({ readError: true })[0], /trouble/);
  assert.match(why({ there: 'x.mkv' })[0], /already/);
  assert.match(why({}, { unchecked: true })[0], /server/);
  assert.match(why({ tracks: null })[0], /not sorted/);
  assert.match(why({ tracks: { audio: [track('en', true)], subs: [track('sv')] } })[0], /No subtitles/);
  assert.deepEqual(why({ tracks: { audio: [track('en', true)], subs: [] } }, {}, { subsOn: 'never' }), []);
  assert.deepEqual(why({ tracks: { audio: [track('da', true)], subs: [] } }), []);
  assert.match(why({ tracks: { audio: [track('fr', true)], subs: [track('da')] } })[0], /No audio/);
  assert.match(why({ tracks: { audio: [track('en', true), track(null)], subs: [track('da')] } })[0], /unknown/);
});

test('full auto', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-auto-'));
  for (const d of ['film', 'serier']) await fs.mkdir(join(root, d));
  const tmdb = mockTmdb().listen(0, '127.0.0.1');
  await once(tmdb, 'listening');
  const device = join(root, 'disc');
  const open = () => createApp({ dataDir: join(root, 'data'), tmdbBase: `http://127.0.0.1:${tmdb.address().port}`, retryMs: 20, pollMs: 1e6, makemkv: fileURLToPath(new URL('fake-makemkvcon.js', import.meta.url)) });
  let app = open();
  const env = ['FAKE_FAIL', 'FAKE_READ', 'FAKE_SCAN', 'FAKE_STUCK', 'FAKE_MOVIE'];
  t.after(async () => { for (const k of env) delete process.env[k]; tmdb.close(); tmdb.closeAllConnections(); await app.drives.close(); await app.queue.close(); await fs.rm(root, { recursive: true }); });
  app.settings.update(app.settings.merge({ storage: 'local', libraries: [{ type: 'movie', path: join(root, 'film') }, { type: 'tv', path: join(root, 'serier') }], tmdbKey: 'k', dvdDrive: device, trickplay: 'off' }));
  app.queue.applySettings();
  const drive = () => [...app.drives.all.values()][0];
  let ejected = 0;
  // Inserts a disc and polls until it comes out, as the program does by itself.
  const feed = async (label, polls = 400) => {
    await fs.writeFile(device, '');
    await app.drives.poll();
    drive().openTray = async () => { ejected++; await fs.writeFile(device, ''); };
    const before = ejected;
    await fs.writeFile(device, discImage(label));
    for (let i = 0; i < polls && ejected === before; i++) { await app.drives.poll(); await new Promise((r) => setTimeout(r, 5)); }
    await app.drives.poll();
    return ejected > before;
  };
  const items = () => [...app.queue.items.values()].map((i) => [i.title, i.rip, i.status]);
  const discs = () => app.queue.discs.state().map((d) => [d.label, d.state, d.missing.map((m) => m.title)]);

  // Off from the start: nothing happens by itself.
  assert.equal(await feed('THE_BEAR_S2_D1', 20), false);
  assert.equal(app.queue.items.size, 4);
  app.settings.update(app.settings.merge({ autoRip: 'on' }));

  // A title that fails is tried again, then the disc is let go and remembered.
  process.env.FAKE_FAIL = '1';
  assert.equal(await feed('THE_BEAR_S2_D1'), true);
  assert.deepEqual(items(), [[0, 'done', 'review'], [1, 'failed', 'review'], [2, 'done', 'review']]);
  assert.deepEqual(discs(), [['THE_BEAR_S2_D1', 'partial', [1]]]);
  assert.deepEqual([drive().state.status, drive().last.tone, drive().last.count], ['empty', 'bad', 1]);
  // After a restart it is still remembered. When cleaned, only what is missing is ripped, into the same card and with its number.
  delete process.env.FAKE_FAIL;
  await app.drives.close(); await app.queue.close();
  app = open();
  assert.equal(await feed('THE_BEAR_S2_D1'), true);
  assert.deepEqual(items().sort(), [[0, 'done', 'review'], [1, 'done', 'review'], [2, 'done', 'review']]);
  assert.equal(app.queue.groups.size, 1);
  assert.deepEqual([...app.queue.items.values()].map((i) => [i.title, i.episode]).sort(), [[0, 1], [1, 2], [2, 3]]);
  assert.deepEqual(discs(), []);
  // The same disc by mistake: skipped.
  assert.equal(await feed('THE_BEAR_S2_D1'), true);
  assert.equal(app.queue.items.size, 3);
  assert.deepEqual([drive().last.tone, drive().last.reason], ['skip', 'Already ripped']);
  // Deleted by the user: it can be ripped again. One title has read errors, and is replaced after cleaning.
  await app.queue.removeGroup([...app.queue.groups.keys()][0]);
  drive().together = () => false;
  process.env.FAKE_READ = '2';
  assert.equal(await feed('THE_BEAR_S2_D1'), true);
  assert.deepEqual(discs(), [['THE_BEAR_S2_D1', 'partial', [2]]]);
  delete process.env.FAKE_READ;
  assert.equal(await feed('THE_BEAR_S2_D1'), true);
  assert.deepEqual([...app.queue.items.values()].map((i) => [i.title, i.rip, Boolean(i.readError)]).sort(), [[0, 'done', false], [1, 'done', false], [2, 'done', false]]);
  assert.deepEqual(discs(), []);

  // The drive gets stuck on a title: it gives up and takes the next one.
  drive().stall = { ms: 300, bytes: 900, open: 5000 };
  process.env.FAKE_STUCK = '1';
  assert.equal(await feed('THE_BEAR_S2_D3'), true);
  delete process.env.FAKE_STUCK;
  assert.deepEqual(discs(), [['THE_BEAR_S2_D3', 'partial', [1]]]);
  assert.match(app.queue.discs.state()[0].reason, /stuck/);

  // Without full auto only the missing title is shown, until the user asks to see all. There may be another movie on the disc.
  app.settings.update(app.settings.merge({ autoRip: 'off' }));
  assert.equal(await feed('THE_BEAR_S2_D3', 20), false);
  const pending = () => [...app.queue.items.values()].filter((i) => i.rip === 'pending').map((i) => i.title);
  assert.deepEqual(pending(), [1]);
  assert.ok(app.queue.groups.get(drive().group).onlyMissing);
  await drive().rescan(true);
  for (let i = 0; i < 100 && pending().length !== 4; i++) { await app.drives.poll(); await new Promise((r) => setTimeout(r, 5)); }
  assert.deepEqual(pending(), [0, 1, 2, 3]);
  assert.ok(!app.queue.groups.get(drive().group).onlyMissing);
  app.settings.update(app.settings.merge({ autoRip: 'on' }));
  await fs.writeFile(device, '');
  await app.drives.poll();
  assert.deepEqual(pending(), []);

  // A disc that cannot be read at all comes out after two tries. A key that has expired is not the fault of the disc.
  process.env.FAKE_SCAN = 'bad';
  assert.equal(await feed('SCRATCHED'), true);
  assert.deepEqual(discs()[0], ['SCRATCHED', 'failed', []]);
  process.env.FAKE_SCAN = 'key';
  assert.equal(await feed('FINE', 20), false);
  assert.match(drive().state.error, /new key/);
  assert.equal(discs().length, 2);
  delete process.env.FAKE_SCAN;

  process.env.FAKE_MOVIE = '1';
  // Movies: uploaded only when that has been accepted and all fits.
  app.settings.update(app.settings.merge({ autoUpload: 'on', autoRules: signature(app.settings.values) }));
  assert.equal(await feed('HOME_ALONE_2_LOST_IN_NEW_YORK'), true);
  const movie = [...app.queue.groups.values()].find((g) => g.type === 'movie');
  assert.deepEqual([movie.waits, movie.auto], [['Audio and subtitles were not sorted'], false]);
  await app.queue.removeGroup(movie.id);
  drive().sortTracks = async (item, file) => { item.tracks = { audio: [{ lang: 'en', on: true }], subs: [] }; return file; };
  assert.equal(await feed('HOME_ALONE_2_LOST_IN_NEW_YORK'), true);
  const film = join(root, 'film');
  for (let i = 0; i < 300 && (await fs.readdir(film)).filter((n) => !n.startsWith('.')).length === 0; i++) await new Promise((r) => setTimeout(r, 10));
  for (let i = 0; i < 300 && ![...app.queue.items.values()].some((i) => i.status === 'done'); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal([...app.queue.items.values()].filter((i) => i.status === 'done').length, 1);
  // It is skipped when it is on the server, even when nothing else is remembered. New language rules must be accepted first.
  app.queue.discs.drop(() => true);
  app.queue.listings.clear();
  assert.equal(await feed('HOME_ALONE_2_LOST_IN_NEW_YORK'), true);
  assert.equal(drive().last.reason, 'Already on the server');
  app.settings.update(app.settings.merge({ subLangs: 'da' }));
  await fs.rm(film, { recursive: true });
  await fs.mkdir(film);
  app.queue.discs.drop(() => true);
  app.queue.listings.clear();
  assert.equal(await feed('HOME_ALONE_2_LOST_IN_NEW_YORK'), true);
  assert.equal([...app.queue.groups.values()].filter((g) => g.type === 'movie' && g.auto === false).length, 1);
  assert.deepEqual(await fs.readdir(film), []);
});

test('the time left for a disc', () => {
  // One second at a time through a disc with two layers, in a drive that starts at 4.5 MB/s, with a break between titles.
  const size = 3900000;
  const titles = Array.from({ length: 6 }, (_, index) => ({ index, bytes: 650000 * 2048 }));
  const pieces = titles.map((t) => piecesOf(t, titles, null));
  const start = 4.5e6 / 2048 / 24;
  const total = workOf(pieces.flat(), size) / start;
  const eta = new Eta(size, { single: { time: 61000, seen: 3 } }); // it has seen the breaks on other discs
  let now = 0;
  let read = 0; // seconds of reading
  const speeds = [];
  pieces.forEach((p, n) => {
    eta.begin(p, now);
    const all = workOf(p, size);
    let part = 0;
    while (part < 1) {
      let [low, high] = [part, 1];
      for (let i = 0; i < 40; i++) { const mid = (low + high) / 2; if (workOf(p, size, mid) - workOf(p, size, part) < start) low = mid; else high = mid; }
      speeds.push((high - part) * 650000 * 2048 / 1e6);
      part = high > 0.999999 ? 1 : high;
      now += 1000; read++;
      eta.add(part, now);
      const left = eta.left(pieces.slice(n + 1), now);
      if (read <= 10) assert.equal(left, null);
      else if (part < 1) assert.ok(Math.abs(left - (total - read + 61 * (5 - n))) < 15, `${left} is not ${total - read + 61 * (5 - n)}`);
    }
    assert.ok(all > 0);
    now += 60000;
  });
  // Slow, fast and slow again, as real drives are.
  assert.ok(speeds[0] < 4.7 && Math.max(...speeds) > 9 && speeds.at(-2) < 4.8, `${speeds[0]} ${Math.max(...speeds)} ${speeds.at(-2)}`);
  // When nothing comes through, the time left grows.
  const stuck = new Eta(size);
  stuck.begin(pieces[0]);
  for (let s = 0; s <= 20; s++) stuck.add(s / 1000, s * 1000);
  const at20 = stuck.left([], 20000);
  assert.ok(stuck.left([], 60000) > at20 * 2);
  // It never disappears once it is known: not between titles, while the next one starts, or when the drive stands still.
  const steady = new Eta(size);
  steady.begin(pieces[0]);
  for (let s = 0; s <= 20; s++) steady.add(s / 200, s * 1000);
  const known = steady.left([pieces[1]], 20000);
  steady.end(20000);
  assert.ok(steady.left([pieces[1]], 25000) > 0);
  steady.begin(pieces[1], 26000);
  for (let s = 0; s <= 40; s++) { steady.add(0, 30000 + s * 1000); assert.ok(Math.abs(steady.left([], 30000 + s * 1000) - known) < known); }
  for (let s = 0; s <= 20; s++) steady.add(s / 200, 71000 + s * 1000);
  for (let s = 0; s <= 200; s++) { steady.add(0.1, 92000 + s * 1000); assert.ok(steady.left([], 92000 + s * 1000) > 0); }
  // A slow start on the next title moves it only a little, but a drive that stays slow is noticed.
  const calm = new Eta(size);
  const run = (seconds, speed, from, at) => { for (let s = 1; s <= seconds; s++) calm.add(from + s * speed, at + s * 1000); return calm.left([pieces[2]], at + seconds * 1000); };
  calm.begin(pieces[0]);
  calm.add(0, 0);
  run(200, 1 / 200, 0, 0);
  calm.end(200000);
  const before = calm.left([pieces[1], pieces[2]], 200000);
  calm.begin(pieces[1], 210000);
  calm.add(0, 210000);
  const slow = run(20, 1 / 1000, 0, 210000);
  assert.ok(slow > before * 0.95 && slow < before * 1.15, `${before} became ${slow}`);
  assert.ok(run(400, 1 / 1000, 0.02, 230000) > before * 1.5);
  // It learns how long the drive takes to get to the next title, and counts down through the break.
  const gaps = {};
  const wise = new Eta(size, gaps);
  let clock = 0;
  const seen = [];
  pieces.forEach((p, n) => {
    wise.begin(p, clock);
    for (let s = 0; s <= 40; s++) { wise.add(0, clock += 1000); if (n) seen.push([n, wise.left(pieces.slice(n + 1), clock)]); }
    for (let s = 1; s <= 100; s++) { wise.add(s / 100, clock += 1000); if (n) seen.push([n, wise.left(pieces.slice(n + 1), clock)]); }
    wise.end(clock);
  });
  assert.ok(Math.abs(gaps.single.time - 41000) < 1500, String(gaps.single.time));
  for (let i = 1; i < seen.length; i++) if (seen[i][0] > 1) assert.ok(seen[i][1] - seen[i - 1][1] <= 2, `${seen[i - 1]} became ${seen[i]}`);
  // A drive that is held back and reads at the same speed everywhere. The first disc teaches it, and the next is right at once.
  const memory = {};
  const wholeDisc = (whole) => {
    const flat = new Eta(size, whole);
    let ms = 0;
    const off = [];
    pieces.forEach((p, n) => {
      flat.begin(p, ms);
      for (let s = 0; s <= 400; s++) {
        flat.add(s / 400, ms += 1000);
        const left = flat.left(pieces.slice(n + 1), ms);
        if (left !== null) off.push(Math.abs(left - ((5 - n) * 402 + 400 - s)) / 2400);
      }
      flat.end(ms);
      ms += 1000;
    });
    assert.ok(flat.remember());
    return { off: Math.max(...off), all: off.length };
  };
  const one = wholeDisc(memory);
  const two = wholeDisc(JSON.parse(JSON.stringify(memory)));
  assert.ok(one.off > 0.1 && two.off < 0.03 && two.all > one.all, JSON.stringify([one, two]));
  // Other discs, and those with one layer, get a time at once too.
  assert.ok(new Eta(2e6, memory).left([[[0, 1e6]]]) > 0);
  // Where a title is, from the layout of the disc.
  assert.deepEqual(piecesOf({ index: 1, bytes: 1, cells: [{ set: 2, first: 0, last: 9 }, { set: 2, first: 20, last: 29 }] }, titles, { starts: new Map([[2, 1000]]) }), [[1000, 1010], [1020, 1030]]);
});

test('a movie that MakeMKV leaves out', () => {
  const part = (seconds, set, first, last) => [{ seconds, cells: [{ set, first, last }], chapters: [1], mixed: [false], streams: { audio: [{ id: 0x80, lang: 'da', channels: 6, forced: false, commentary: false }], subs: [] } }];
  const layout = new Map([[1, part(5460, 1, 0, 1e6)], [2, part(5460, 1, 0, 1e6)], [3, part(120, 2, 0, 9000)], [17, part(5203, 6, 0, 86719)], [18, part(5400, 3, 0, 2e6)], [20, part(5400, 3, 0, 9e5)]]);
  Object.assign(layout, { files: [{ name: 'VTS_03_1.VOB', sector: 5, size: 1000 }, { name: 'VTS_03_0.BUP', sector: 5, size: 1000 }], places: { size: 3e6, starts: new Map([[1, 0], [2, 0], [3, 0], [6, 0]]), ends: new Map([[1, 1e6 + 1], [2, 9001], [3, 9e5 + 1], [6, 86720]]) } });
  const titles = [{ index: 0, number: 1, seconds: 5460, bytes: 4e9, cells: layout.get(1)[0].cells }];
  // Title 2 is title 1 once more, title 3 is short, 17 has too little video for its length, and 18 goes on after the end of the disc.
  const extra = hidden(layout, titles);
  assert.deepEqual(extra.map(({ index, number, seconds, tracks }) => [index, number, seconds, tracks.audio]), [[1020, 20, 5400, [{ lang: 'da', channels: 6, forced: false, commentary: false }]]]);
  // The button that plays it is found by its number.
  assert.deepEqual(titleOf({ number: 20, set: 3, sector: 0 }, titles, extra), { title: 1020, inside: false });
  const text = report({ label: 'FAR_TIL_FIRE', drive: 'Lite-On', said: ['Title #20 was skipped'], titles, layout, extra });
  assert.match(text, /20: 5400 s, set 3, 1 cells: 0-900000 \(not listed by MakeMKV, read by JellyMaker\)/);
  assert.match(text, /17: .*\(not listed by MakeMKV\)/);
  assert.match(text, /Title #20 was skipped/);
  assert.match(text, /VTS_03_1/);
  assert.match(report({ label: 'X', drive: 'Y', said: [], titles, layout: null, error: 'broken' }), /could not be read: broken/);
});

test('titles have the numbers of the disc', () => {
  const names = (titles) => { nameTitles(titles); return titles.map((t) => t.label); };
  assert.deepEqual(names([{ index: 0, number: 3 }, { index: 1, number: 7 }]), ['3', '7']);
  assert.deepEqual(names([{ index: 0, number: 1, part: 0 }, { index: 1, number: 1, part: 1 }]), ['1', '1/1']);
  // Not when they are unknown or say the same.
  assert.deepEqual(names([{ index: 0 }, { index: 1, number: 7 }]), ['1', '2']);
  assert.deepEqual(names([{ index: 0, number: 4 }, { index: 1, number: 4 }]), ['1', '2']);
});

// Made with dvdauthor: a title of two parts, 3 and 2 seconds, each with a clock that starts from the beginning, two sounds and a subtitle.
const twoParts = async (root) => {
  const image = join(root, 'parts.iso');
  await fs.writeFile(image, gunzipSync(await fs.readFile(new URL('parts.iso.gz', import.meta.url))));
  const layout = await readLayout(image);
  const [part] = layout.get(1);
  const cells = part.cells.map((c, i) => ({ ...c, ...(part.chapters.includes(i + 1) && { chapter: true }) }));
  return { image, layout, title: { index: 1001, number: 1, label: '1', seconds: 5, bytes: 1e6, cells, streams: part.streams, tracks: { audio: [], subs: [] }, hidden: true } };
};
const noMkvmerge = spawnSync('mkvmerge', ['--version']).error ? 'mkvmerge is not installed' : false;

test('joining the parts of a title', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-join-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const { image, layout, title } = await twoParts(root);
  assert.deepEqual(title.streams.audio.map((a) => [a.id, a.lang]), [[0x80, 'da'], [0x81, 'en']]);
  assert.deepEqual(title.streams.subs.map((s) => [s.id, s.lang]), [[0x20, 'sv']]);
  const disc = await fs.readFile(image);
  const joiner = new Joiner([0xe0, 0x80, 0x20]);
  const begun = joiner.now;
  for (const c of title.cells) {
    const start = layout.places.starts.get(c.set);
    const kept = joiner.add(Buffer.from(disc.subarray((start + c.first) * 2048, (start + c.last + 1) * 2048)));
    assert.ok(kept.length);
    assert.ok(kept.every((p) => p[0x11] === 0xe0 || (p[0x11] === 0xbd && p[0x17 + p[0x16]] === 0x80))); // the English sound is left out
  }
  assert.ok(Math.abs((joiner.now - begun) / 90000 - 5) < 0.1);
  // The subtitle after one second, in both parts.
  const [first, second] = joiner.subs.get(0x20).times.map((s) => (s.time - begun) / 90000);
  assert.ok(Math.abs(first - 1) < 0.1 && Math.abs(second - 4) < 0.1, `${first} ${second}`);
});

test('reading a title without MakeMKV', { skip: noMkvmerge }, async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-copy-'));
  const { image, layout, title } = await twoParts(root);
  const app = createApp({ dataDir: join(root, 'data'), pollMs: 1e6, makemkv: fileURLToPath(new URL('fake-makemkvcon.js', import.meta.url)) });
  const { settings, queue, drives } = app;
  t.after(async () => { await drives.close(); await queue.close(); await fs.rm(root, { recursive: true, force: true }); });
  const seen = [];
  const program = join(root, 'none');
  const file = await copyTitle(image, title, layout.places.starts, join(root, 'out'), { program, onProgress: (p) => seen.push(p) });
  assert.equal(seen.at(-1), 1);
  assert.deepEqual(await fs.readdir(join(root, 'out')), ['title.mkv']);
  const info = JSON.parse(spawnSync('mkvmerge', ['-J', file]).stdout);
  assert.deepEqual(info.tracks.map((x) => [x.type, x.properties.language]), [['video', 'und'], ['audio', 'dan'], ['audio', 'eng'], ['subtitles', 'swe']]);
  assert.ok(Math.abs(info.container.properties.duration / 1e9 - 5) < 0.2);

  // Copy protected, and nothing to open it with.
  const locked = await fs.readFile(image);
  for (let at = 0; at < locked.length; at += 2048) if (locked.readUInt32BE(at) === 0x1ba && locked[at + 0x11] === 0xe0) locked[at + 0x14] |= 0x30;
  await fs.writeFile(join(root, 'locked.iso'), locked);
  await assert.rejects(copyTitle(join(root, 'locked.iso'), title, layout.places.starts, join(root, 'out2'), { program }), /copy protected/);
  assert.deepEqual([await needsKey(image, title, layout.places.starts, { program }), await needsKey(join(root, 'locked.iso'), title, layout.places.starts, { program })], [false, true]);

  // The whole way through a drive, next to titles from MakeMKV.
  settings.update(settings.merge({ storage: 'local', libraries: [{ type: 'movie', path: root }], dvdDrive: image, trickplay: 'off' }));
  queue.applySettings();
  const until = async (check) => { for (let i = 0; i < 500; i++) { const v = check(); if (v) return v; await new Promise((r) => setTimeout(r, 10)); } throw new Error(`Timed out: ${JSON.stringify(queue.state().items)}`); };
  await drives.poll();
  const drive = [...drives.all.values()][0];
  await until(() => drive.state.status === 'ready');
  await drive.reading;
  const group = queue.groups.get(drive.group);
  drive.extra = [title];
  queue.addTitles(group, [title], drive.titles, 'PARTS');
  const items = [...queue.items.values()];
  for (const i of items) i.selected = [0, 1001].includes(i.title);
  await drive.start(group.id, { auto: false });
  await until(() => drive.state.status === 'finished');
  const mine = [...queue.items.values()].map((i) => [i.title, i.rip, i.error ?? null]).sort();
  assert.deepEqual(mine, [[0, 'done', null], [1001, 'done', null]]);
});
