// Everything is set up in the web UI and saved in settings.json in the data folder (readable by the owner only).
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { dirname } from 'node:path';
import { languageList } from './tracks.js';
import { isId } from './disks.js';

export function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 1), { mode: 0o600 });
  chmodSync(`${file}.tmp`, 0o600);
  renameSync(`${file}.tmp`, file);
}
export const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback);

const DEFAULTS = {
  storage: 'sftp', host: '', port: 22, username: '', password: '', privateKey: '', passphrase: '', hostKey: '',
  libraries: [{ id: 'movies', name: 'Movies', type: 'movie', path: '' }, { id: 'shows', name: 'Shows', type: 'tv', path: '' }], tmdbKey: '', language: 'en-US', movieIds: 'none', showIds: 'tmdb', episodeTitles: 'on', jellyfinUrl: '', jellyfinKey: '',
  dvdDrive: 'auto', makemkvKey: '',
  audioLangs: 'en', subLangs: 'en', otherLangs: 'keep', subsOn: 'auto', ripFormat: 'original',
  keepDays: '0', trickplay: 'on', idleOff: '0',
  disk: '', diskName: '',
  whenReady: 'many', original: 'one', keepAudio: 'all', keepSubs: 'mine', hardSubs: 'send', discWay: 'ask', // what happens with a film from the library when its copy is ready
  autoRip: 'off', autoUpload: 'off', autoRules: '',
};
const SECRETS = ['password', 'privateKey', 'passphrase', 'tmdbKey', 'jellyfinKey', 'makemkvKey'];
// Folders on the server, each with movies or shows. There can be as many as Jellyfin has.
function cleanLibraries(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).slice(0, 50).map((l) => {
    const type = l?.type === 'tv' ? 'tv' : 'movie';
    const path = String(l?.path ?? '').trim().replace(/(?<=.)\/+$/, '');
    const id = /^[\w-]{1,40}$/.test(l?.id ?? '') && !seen.has(l.id) ? l.id : randomUUID();
    seen.add(id);
    return { id, name: String(l?.name ?? '').trim().slice(0, 60) || path.split('/').at(-1) || (type === 'tv' ? 'Shows' : 'Movies'), type, path };
  });
}
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);

export class Settings {
  constructor(file) {
    this.file = file;
    const saved = readJson(file, {});
    this.auth = saved.auth ?? null;
    this.values = { ...DEFAULTS, ...saved.values };
    if (this.values.ripFormat !== 'original') this.values.ripFormat = 'mp4'; // there were several kinds once
    if (saved.values && !saved.values.libraries) { // saved before there could be several
      this.values.libraries = cleanLibraries([{ ...DEFAULTS.libraries[0], path: saved.values.moviesDir }, { ...DEFAULTS.libraries[1], path: saved.values.showsDir }]);
    }
  }
  save() { writeJson(this.file, { auth: this.auth, values: this.values }); }

  // An empty secret means "keep the saved one".
  merge(input = {}) {
    const next = { ...this.values };
    for (const key of Object.keys(DEFAULTS)) {
      if (key === 'hostKey' || key === 'libraries' || input[key] === undefined) continue;
      if (SECRETS.includes(key) && !input[key]) continue;
      next[key] = key === 'port' ? Number(input[key]) || 22 : String(input[key]).trim();
    }
    for (const key of ['audioLangs', 'subLangs']) next[key] = languageList(next[key]).join(',');
    if (next.keepDays !== 'forever' && !/^\d{1,3}$/.test(next.keepDays)) next.keepDays = '0';
    if (!/^\d{1,4}$/.test(next.idleOff)) next.idleOff = '0'; // minutes
    if (/[^\w@-]/.test(next.makemkvKey)) throw new Error('The MakeMKV key contains invalid characters');
    if (!next.dvdDrive.startsWith('/')) next.dvdDrive = 'auto';
    for (const key of ['trickplay', 'episodeTitles']) if (next[key] !== 'off') next[key] = 'on';
    if (next.ripFormat !== 'original') next.ripFormat = 'mp4';
    if (!['always', 'check', 'ask'].includes(next.whenReady)) next.whenReady = 'many'; // by itself when several are chosen together
    if (next.original !== 'both') next.original = 'one';
    if (next.keepAudio !== 'mine') next.keepAudio = 'all';
    if (next.otherLangs !== 'drop') next.otherLangs = 'keep';
    if (!['mine', 'disc'].includes(next.discWay)) next.discWay = 'ask'; // how a disc is saved: as the user prefers, or as it is
    if (next.keepSubs !== 'all') next.keepSubs = 'mine';
    if (next.hardSubs !== 'ask') next.hardSubs = 'send'; // for discs
    if (!['sftp', 'local'].includes(next.storage)) next.storage = 'sftp';
    if (!isId(next.disk)) next.disk = next.diskName = '';
    for (const key of ['autoRip', 'autoUpload']) if (next[key] !== 'on') next[key] = 'off';
    if (input.libraries) next.libraries = cleanLibraries(input.libraries);
    for (const key of input.clear ?? []) if (SECRETS.includes(key)) next[key] = '';
    if (input.forgetHostKey || next.host !== this.values.host || next.port !== this.values.port) next.hostKey = '';
    return next;
  }
  update(next) { this.values = next; this.save(); }
  visible() {
    const out = { ...this.values, saved: {} };
    for (const key of SECRETS) { out.saved[key] = Boolean(out[key]); out[key] = ''; }
    return out;
  }
  libraries(type) { return this.values.libraries.filter((l) => l.path && (!type || l.type === type)); }
  get ready() {
    const v = this.values;
    return Boolean(this.libraries().length && (v.storage === 'local' || (v.host && v.username)));
  }

  setPassword(password) {
    if (typeof password !== 'string' || password.length < 8) throw new Error('The password must be at least 8 characters');
    const salt = randomBytes(16).toString('hex');
    this.auth = { salt, hash: scryptSync(password, salt, 32).toString('hex'), secret: randomBytes(32).toString('hex') };
    this.save();
  }
  checkPassword(password) {
    return Boolean(this.auth) && same(scryptSync(String(password), this.auth.salt, 32), Buffer.from(this.auth.hash, 'hex'));
  }
  sign(expires) { return createHmac('sha256', this.auth.secret).update(String(expires)).digest('hex'); }
  issueToken(days = 30) { const t = Date.now() + days * 864e5; return `${t}.${this.sign(t)}`; }
  validToken(token) {
    const [expires, mac] = String(token ?? '').split('.');
    return Boolean(this.auth && mac) && Number(expires) > Date.now() && same(Buffer.from(mac), Buffer.from(this.sign(expires)));
  }
}
