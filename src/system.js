// What the System page shows about the machine: disk space, hardware and how it is doing.
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import { join } from 'node:path';

const text = (file) => fs.readFile(file, 'utf8').then((s) => s.trim(), () => '');

// The space taken by a file, or a folder with everything in it.
export async function sizeOf(path) {
  let size = await fs.lstat(path).then((s) => s.blocks * 512, () => 0); // files come and go meanwhile
  for (const entry of await fs.readdir(path, { withFileTypes: true }).catch(() => [])) {
    size += await sizeOf(join(path, entry.name));
  }
  return size;
}

// "LENOVO" + "10MRS0AB00" + "ThinkCentre M710q" -> "Lenovo ThinkCentre M710q"
export function modelName(vendor, name, version) {
  const unknown = (s) => !s || /^(to be filled|default string|system (product|version|manufacturer)|not (specified|applicable)|none|n\/a|unknown|0|1\.0)/i.test(s);
  const model = /lenovo/i.test(vendor) && !unknown(version) ? version : name;
  if (unknown(model)) return null;
  const maker = unknown(vendor) ? '' : vendor.replace(/,? (inc|corp|corporation|ltd|co)\b.*$/i, '').replace(/^LENOVO$/, 'Lenovo');
  return model.toLowerCase().startsWith(maker.toLowerCase()) ? model : `${maker} ${model}`;
}

// The processor's own sensor, in degrees Celsius.
async function temperature(sys) {
  const base = join(sys, 'class/hwmon');
  for (const name of await fs.readdir(base).catch(() => [])) {
    if (!['coretemp', 'k10temp', 'zenpower', 'cpu_thermal'].includes(await text(join(base, name, 'name')))) continue;
    const value = Number(await text(join(base, name, 'temp1_input')));
    if (value > 0) return Math.round(value / 1000);
  }
  return null;
}

export async function systemInfo({ stage, copies, sys = '/sys', etc = '/etc', proc = '/proc' }) {
  const dmi = (name) => text(join(sys, 'class/dmi/id', name));
  const [disk, own, vendor, name, version, release, debian, memory, degrees] = await Promise.all([
    fs.statfs(stage), sizeOf(stage), dmi('sys_vendor'), dmi('product_name'), dmi('product_version'),
    text(join(etc, 'os-release')), text(join(etc, 'debian_version')), text(join(proc, 'meminfo')), temperature(sys),
  ]);
  const free = disk.bavail * disk.bsize;
  const used = (disk.blocks - disk.bfree) * disk.bsize;
  const kept = Math.min(own, (await Promise.all(copies.map(sizeOf))).reduce((sum, n) => sum + n, 0));
  const kilobytes = (key) => Number(new RegExp(`^${key}:\\s+(\\d+)`, 'm').exec(memory)?.[1] ?? 0) * 1024;
  const pretty = /^PRETTY_NAME="?([^"\n]*)/m.exec(release)?.[1] ?? os.type();
  const cpus = os.cpus();
  return {
    // `copies` have been uploaded and are kept for a while, `waiting` is everything on its way.
    disk: { total: used + free, free, copies: kept, waiting: own - kept, other: Math.max(0, used - own) },
    model: modelName(vendor, name, version),
    addresses: Object.values(os.networkInterfaces()).flat().filter((a) => a.family === 'IPv4' && !a.internal).map((a) => a.address),
    system: /^\d+\.\d+/.test(debian) && /debian/i.test(pretty) ? pretty.replace(/\b\d+(\.\d+)?\b/, debian) : pretty,
    processor: cpus[0]?.model.replace(/\((R|TM)\)|\bCPU\b/g, '').replace(/\s+/g, ' ').trim() || null,
    load: cpus.length ? Math.min(100, Math.round(os.loadavg()[0] / cpus.length * 100)) : null,
    memory: { total: kilobytes('MemTotal') || os.totalmem(), free: kilobytes('MemAvailable') || os.freemem() },
    temperature: degrees, uptime: Math.round(os.uptime()),
  };
}
