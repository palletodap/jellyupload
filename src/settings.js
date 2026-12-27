// Everything is set up in the web UI and saved in settings.json in the data folder (readable by the owner only).
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { dirname } from 'node:path';
import { languageList } from './tracks.js';

export function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 1), { mode: 0o600 });
  chmodSync(`${file}.tmp`, 0o600);
  renameSync(`${file}.tmp`, file);
}
export const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback);

const DEFAULTS = {
  storage: 'sftp', host: '', port: 22, username: '', password: '', privateKey: '', passphrase: '', hostKey: '',
  moviesDir: '', showsDir: '', tmdbKey: '', language: 'en-US', movieIds: 'none', showIds: 'tmdb', jellyfinUrl: '', jellyfinKey: '',
  dvdDevice: '/dev/sr0', makemkvKey: '',
  audioLangs: 'en', subLangs: 'en', otherLangs: 'keep', subsOn: 'auto',
  keepDays: '0',
};
const SECRETS = ['password', 'privateKey', 'passphrase', 'tmdbKey', 'jellyfinKey', 'makemkvKey'];
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);

export class Settings {
  constructor(file) {
    this.file = file;
    const saved = readJson(file, {});
    this.auth = saved.auth ?? null;
    this.values = { ...DEFAULTS, ...saved.values };
  }
  save() { writeJson(this.file, { auth: this.auth, values: this.values }); }

  // An empty secret means "keep the saved one".
  merge(input = {}) {
    const next = { ...this.values };
    for (const key of Object.keys(DEFAULTS)) {
      if (key === 'hostKey' || input[key] === undefined) continue;
      if (SECRETS.includes(key) && !input[key]) continue;
      next[key] = key === 'port' ? Number(input[key]) || 22 : String(input[key]).trim();
    }
    for (const key of ['audioLangs', 'subLangs']) next[key] = languageList(next[key]).join(',');
    if (next.keepDays !== 'forever' && !/^\d{1,3}$/.test(next.keepDays)) next.keepDays = '0';
    if (/[^\w@-]/.test(next.makemkvKey)) throw new Error('The MakeMKV key contains invalid characters');
    if (next.dvdDevice && !next.dvdDevice.startsWith('/')) throw new Error('The drive must be a path such as /dev/sr0');
    if (!['sftp', 'local'].includes(next.storage)) next.storage = 'sftp';
    for (const key of ['moviesDir', 'showsDir']) if (next[key].length > 1) next[key] = next[key].replace(/\/+$/, '');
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
  get ready() {
    const v = this.values;
    return Boolean(v.moviesDir && v.showsDir && (v.storage === 'local' || (v.host && v.username)));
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
