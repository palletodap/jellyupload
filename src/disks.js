// Extra disks that rips and files can be kept on until they are uploaded. Only root may connect a disk, so the program
// leaves a request, and /usr/local/sbin/jellyupload-disk (see install.sh) does the work.
import { execFile } from 'node:child_process';
import { promises as fs, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const isId = (id) => /^[0-9A-Za-z-]{4,64}$/.test(id);
const GOOD = ['ext4', 'xfs', 'btrfs', 'exfat', 'ntfs'];
const problem = (d) => (!d.fstype ? 'Not formatted yet'
  : d.fstype === 'vfat' ? 'FAT32 cannot hold files over 4 GB'
    : !GOOD.includes(d.fstype) ? `JellyUpload cannot use this format (${d.fstype})` : d.ro ? 'The disk is write protected' : null);

const model = (disk) => (disk.model ?? '').replace(/_/g, ' ').trim() || null;
const parts = (disk) => [disk, ...(disk.children ?? []).flatMap(parts)];
// The model of the disk that Debian runs from, so that it can be told from the others.
export const ownModel = (devices) => { const own = devices.find((d) => d.type === 'disk' && parts(d).some((p) => p.mountpoints?.includes('/'))); return own ? model(own) : null; };

// The disks to choose from in the output of lsblk. A disk the system itself uses is left out with all its parts.
export function usable(devices, base) {
  const found = [];
  for (const disk of devices) {
    if (disk.type !== 'disk' || !disk.size || /^(zram|loop|ram|fd|mmcblk\d+boot)/.test(disk.name)) continue;
    const all = parts(disk);
    if (all.some((d) => d.mountpoints?.some((m) => m && !m.startsWith(`${base}/`)))) continue;
    // The biggest part that works is the one people think of. The others are for starting the computer.
    const [part] = all.filter((d) => (d === disk ? !disk.children?.length || disk.fstype : d.type === 'part')).sort((a, b) => Boolean(problem(a)) - Boolean(problem(b)) || b.size - a.size);
    if (!part || disk.size < 4e9 || (!problem(part) && part.size < 4e9)) continue;
    const id = part.uuid && isId(part.uuid) ? part.uuid : null;
    const name = part.label || model(disk) || 'Disk';
    // Not when it is a piece of something bigger.
    const format = !all.some((d) => d.ro || !['disk', 'part'].includes(d.type) || /_member$|^crypto_|^swap$/.test(d.fstype ?? '')) && /^(sd[a-z]{1,3}|nvme\d+n\d+|mmcblk\d+)$/.test(disk.name);
    found.push({ id, disk: disk.name, format, device: part.name, name, size: Number((problem(part) ? disk : part).size), total: Number(disk.size), usb: disk.tran === 'usb', model: model(disk), type: part.fstype, problem: problem(part) ?? (id ? null : 'The disk has no ID') });
  }
  return found;
}

export class Disks {
  constructor({ dataDir, base = '/media/jellyupload', results = '/run/jellyupload-disk', unit = '/etc/systemd/system/jellyupload-disk.path', mounts = '/proc/self/mountinfo', dev = '/dev', lsblk } = {}) {
    Object.assign(this, { dataDir, base, results, unit, mounts, dev, resting: new Set(), tried: new Map() });
    this.lsblk = lsblk ?? (() => new Promise((resolve, reject) => {
      execFile('lsblk', ['-J', '-b', '-o', 'NAME,UUID,FSTYPE,LABEL,SIZE,MODEL,TYPE,MOUNTPOINTS,RO,TRAN'], { timeout: 10000 }, (e, out) => (e ? reject(e) : resolve(JSON.parse(out).blockdevices)));
    }));
  }
  // The folder JellyUpload on the disk is connected here.
  folder(id) { return join(this.base, id); }
  // Connected and still there. A disk that was pulled out stays in the list of mounts, but its device is gone.
  connected(id) {
    try {
      const line = readFileSync(this.mounts, 'utf8').split('\n').findLast((l) => l.split(' ')[4] === this.folder(id));
      if (!line?.split(' ')[3].endsWith('/JellyUpload')) return false;
      const device = line.split(' - ')[1].split(' ')[1];
      return existsSync(join(this.dev, device.replace(/^\/dev\//, '')));
    } catch { return false; }
  }
  async list() {
    const list = usable(await this.lsblk(), this.base);
    for (const id of this.resting) if (!list.some((d) => d.id === id)) this.resting.delete(id); // unplugged after it was disconnected
    return Promise.all(list.map(async (d) => {
      const connected = Boolean(d.id) && this.connected(d.id);
      const s = connected ? await fs.statfs(this.folder(d.id)).catch(() => null) : null;
      return { ...d, connected, resting: this.resting.has(d.id), free: s ? s.bavail * s.bsize : null };
    }));
  }
  async own() { return ownModel(await this.lsblk().catch(() => [])); }
  // Asks for it and waits for the answer.
  request(what, id, print = '') {
    const work = (this.asking ?? Promise.resolve()).then(async () => {
      if (!existsSync(this.unit)) throw Object.assign(new Error('Update JellyUpload under Settings, System to use other disks'), { status: 409 });
      const answer = join(this.results, 'answer');
      const token = `${Date.now()}`;
      const file = join(this.dataDir, 'request-disk.tmp');
      await fs.writeFile(file, `${what} ${id} ${token} ${print}\n`);
      await fs.rename(file, join(this.dataDir, 'request-disk'));
      for (let i = 0; i < 600; i++) {
        const text = await fs.readFile(answer, 'utf8').catch(() => '');
        if (text.startsWith(`${token} `) && text.endsWith('\n')) {
          const [said, ...more] = text.slice(token.length + 1).trimEnd().split('\n');
          if (said === 'ok') return more;
          throw Object.assign(new Error(said), { status: 409 });
        }
        await new Promise((r) => setTimeout(r, 200));
      }
      throw Object.assign(new Error('The disk did not answer'), { status: 409 });
    });
    this.asking = work.catch(() => {});
    return work;
  }
  async connect(id) {
    if (this.connected(id)) return;
    this.resting.delete(id);
    await this.request('connect', id);
    if (!this.connected(id)) throw Object.assign(new Error('The disk could not be connected'), { status: 409 });
  }
  async disconnect(id) {
    this.resting.add(id);
    try { await this.request('disconnect', id); } catch (e) { this.resting.delete(id); throw e; }
  }
  async formattable(name) {
    const disk = (await this.list()).find((d) => d.disk === name);
    if (disk?.connected) throw Object.assign(new Error('Press Disconnect first'), { status: 409 });
    if (!disk?.format) throw Object.assign(new Error(disk ? 'The disk cannot be formatted here' : 'The disk is not there'), { status: 409 });
    return disk;
  }
  // What is on a disk now, for the user to see before it is erased.
  async look(name) {
    const { name: title, total: size, model } = await this.formattable(name);
    const lines = (await this.request('look', name)).map((l) => [l.slice(0, l.indexOf(' ')), l.slice(l.indexOf(' ') + 1)]);
    const all = (kind) => lines.filter(([k]) => k === kind).map(([, v]) => v);
    return { name: title, size, model: model === title ? null : model, print: all('print')[0], used: all('used').reduce((sum, n) => sum + Number(n), 0), files: all('file').filter((f) => !['System Volume Information', 'lost+found'].includes(f)), unknown: all('unknown').length > 0 };
  }
  // Erases everything on it. `print` is what `look` said, so that it is certain to be the same disk with the same content.
  async format(name, print, confirm) {
    if (confirm !== 'ERASE' || !/^[0-9a-f]{64}$/.test(print)) throw Object.assign(new Error('Type ERASE to format the disk'), { status: 400 });
    await this.formattable(name);
    console.log(`Formatting ${name}`);
    await this.request('format', name, print);
    const made = (await this.list()).find((d) => d.disk === name);
    if (!made?.id || made.problem) throw Object.assign(new Error('The disk was formatted, but is not ready. Unplug it and plug it in again'), { status: 409 });
    return made.id;
  }
  // Connects the disks that are in use when they are plugged in, also after a restart.
  async keep(ids) {
    const missing = ids.filter((id) => !this.connected(id) && !this.resting.has(id));
    if (!missing.length || !existsSync(this.unit)) return;
    const there = await this.list();
    for (const id of missing) {
      if (!there.some((d) => d.id === id && !d.problem)) { this.tried.delete(id); continue; }
      if (this.tried.get(id) > Date.now()) continue;
      this.tried.set(id, Date.now() + 60000);
      await this.connect(id).then(() => console.log('The extra disk is connected'), (e) => console.log(`The extra disk: ${e.message}`));
    }
  }
}
