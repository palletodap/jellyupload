import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Disks, ownModel, usable } from '../src/disks.js';
import { Settings } from '../src/settings.js';
import { Queue } from '../src/queue.js';

const part = (name, uuid, fstype, more = {}) => ({ name, uuid, fstype, label: null, size: 1e12, type: 'part', mountpoints: [null], ro: false, ...more });
const disk = (name, model, children, more = {}) => ({ name, uuid: null, fstype: null, label: null, size: 1e12, model, type: 'disk', mountpoints: [null], ro: false, tran: 'usb', children, ...more });

test('the disk Debian runs from', () => {
  assert.equal(ownModel([disk('sdb', 'Other', [part('sdb1', 'x', 'ntfs')]), disk('sda', 'THNSNJ256G8NY_256GB', [part('sda1', 'y', 'ext4', { mountpoints: ['/'] })])]), 'THNSNJ256G8NY 256GB');
  assert.equal(ownModel([]), null);
});

test('which disks can be chosen', () => {
  const found = usable([
    disk('sda', 'System', [part('sda1', 'AAAA-0001', 'vfat', { size: 1e9, mountpoints: ['/boot/efi'] }), part('sda2', 'aaaa-0002', 'ext4', { mountpoints: ['/'] }), part('sda3', 'aaaa-0003', 'ntfs')]),
    disk('sdb', 'Portable_SSD_T7', [part('sdb1', 'BBBB-0001', 'vfat', { size: 2e8 }), part('sdb2', 'BBBB-0002', 'exfat')]),
    disk('sdc', 'Stick', undefined, { uuid: 'CCCC-0001', fstype: 'vfat', label: 'FAT' }),
    disk('sdd', 'New', undefined),
    disk('sde', 'Mine', [part('sde1', 'eeee-0001', 'ext4', { mountpoints: ['/media/jellyupload/eeee-0001'] })]),
    disk('sdf', 'Tiny', undefined, { size: 1e9, uuid: 'FFFF-0001', fstype: 'exfat' }),
    disk('sdg', 'Raid', undefined, { uuid: 'abcd-0001', fstype: 'linux_raid_member' }),
    disk('sdh', 'Works', [part('sdh1', 'abcd-0009', 'vfat', { size: 5e11 }), part('sdh2', 'abcd-0002', 'ntfs', { size: 1e11 })]),
    disk('sr0', null, undefined, { type: 'rom' }), disk('zram0', null, undefined),
  ], '/media/jellyupload');
  assert.deepEqual(found.map((d) => [d.name, d.id, d.problem?.split(/[. ]/)[0] ?? null, d.format]), [['Portable SSD T7', 'BBBB-0002', null, true], ['FAT', 'CCCC-0001', 'FAT32', true], ['New', null, 'Not', true], ['Mine', 'eeee-0001', null, true], ['Raid', 'abcd-0001', 'JellyUpload', false], ['Works', 'abcd-0002', null, true]]);
});

test('files stay on their disk, and nothing goes elsewhere when it is gone', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellyupload-disks-'));
  const [base, results, unit, mounts, dev] = ['media', 'results', 'unit', 'mounts', 'dev'].map((n) => join(root, n));
  for (const d of [base, results, dev]) await fs.mkdir(d);
  for (const f of [unit, mounts, join(dev, 'sdb1')]) await fs.writeFile(f, '');
  const lsblk = async () => [disk('sdb', 'T7', [part('sdb1', 'BBBB-0002', 'exfat')])];
  const disks = new Disks({ dataDir: root, base, results, unit, mounts, dev, lsblk });
  const at = join(base, 'BBBB-0002');
  const plug = async () => { await fs.mkdir(at, { recursive: true }); await fs.writeFile(mounts, `1 2 8:1 /JellyUpload ${at} rw - exfat /dev/sdb1 rw\n`); };
  const unplug = async () => { await fs.writeFile(mounts, ''); await fs.rename(at, join(root, 'kept')); };
  // Plays the part of the script that runs as root.
  let answer = 'ok';
  const root2 = setInterval(async () => {
    const text = await fs.readFile(join(root, 'request-disk'), 'utf8').catch(() => null);
    if (!text) return;
    await fs.rm(join(root, 'request-disk'));
    const [what, , token] = text.trim().split(' ');
    if (answer === 'ok') { if (what === 'connect') await plug(); else await unplug(); }
    await fs.writeFile(join(results, 'answer'), `${token} ${answer}\n`);
  }, 20);
  const settings = new Settings(join(root, 'settings.json'));
  const queue = new Queue({ dataDir: root, settings, retryMs: 1e6, disks });
  t.after(async () => { clearInterval(root2); await queue.close(); await fs.rm(root, { recursive: true }); });

  const first = await queue.add({ path: 'One.2001.mkv', size: 10, modified: 1 });
  answer = 'The disk could not be opened';
  await assert.rejects(queue.useDisk('BBBB-0002'), /could not be opened/);
  assert.equal(settings.values.disk, '');
  answer = 'ok';
  await queue.useDisk('BBBB-0002');
  assert.deepEqual([settings.values.disk, settings.values.diskName], ['BBBB-0002', 'T7']);
  const second = await queue.add({ path: 'Two.2002.mkv', size: 10, modified: 1 });
  assert.ok((await fs.readdir(join(root, 'stage'))).includes(first.id));
  assert.deepEqual(await fs.readdir(at), [second.id]);
  await fs.mkdir(join(at, 'rip-old'));

  // It holds a file that waits.
  await assert.rejects(queue.formatDisk('sdb', 'a'.repeat(64), 'ERASE'), /still on this disk/);

  // Pulled out: the device is gone.
  await fs.rm(join(dev, 'sdb1'));
  assert.deepEqual(queue.state().items.map((i) => Boolean(i.away)), [false, true]);
  await assert.rejects(queue.add({ path: 'Three.2003.mkv', size: 10, modified: 1 }), /T7 is not connected/);
  await queue.measure();
  assert.equal(queue.space.away, true);
  // Removed meanwhile: its file goes when the disk is back, and so does what was left of a rip.
  await queue.remove(second.id);
  await fs.writeFile(join(dev, 'sdb1'), '');
  await queue.watchDisks();
  assert.deepEqual(await fs.readdir(at), []);

  // Disconnected on purpose: it stays so, and the machine's own disk is used.
  await queue.releaseDisk('BBBB-0002');
  assert.equal(settings.values.disk, '');
  assert.deepEqual((await disks.list()).map((d) => [d.connected, d.resting]), [[false, true]]);
});

test('formatting asks for what was seen and the word', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellyupload-format-'));
  t.after(() => fs.rm(root, { recursive: true }));
  let now = [disk('sdc', 'Stick', undefined, { uuid: 'CCCC-0001', fstype: 'vfat' }), disk('sdb', 'Good', undefined, { uuid: 'BBBB-0001', fstype: 'exfat' })];
  const disks = new Disks({ dataDir: root, base: join(root, 'media'), mounts: join(root, 'none'), lsblk: async () => now });
  const print = 'a'.repeat(64);
  const asked = [];
  disks.request = async (...args) => {
    asked.push(args);
    if (args[0] === 'look') return [`print ${print}`, 'used 1000', 'file Holiday photos', 'file System Volume Information', 'unknown apfs'];
    now = [disk('sdc', 'Stick', [part('sdc1', 'DDDD-0001', 'exfat', { label: 'JellyUpload' })])];
    return [];
  };
  assert.deepEqual(await disks.look('sdc'), { name: 'Stick', size: 1e12, model: null, print, used: 1000, files: ['Holiday photos'], unknown: true });
  await assert.rejects(disks.look('sda'), /not there/);
  disks.connected = (id) => id === 'BBBB-0001';
  await assert.rejects(disks.look('sdb'), /Disconnect first/);
  await assert.rejects(disks.format('sdb', print, 'ERASE'), /Disconnect first/);
  await assert.rejects(disks.format('sdc', print, 'yes'), /Type ERASE/);
  await assert.rejects(disks.format('sdc', '', 'ERASE'), /Type ERASE/);
  assert.equal(asked.length, 1);
  assert.equal(await disks.format('sdc', print, 'ERASE'), 'DDDD-0001');
  assert.deepEqual(asked[1], ['format', 'sdc', print]);
});
