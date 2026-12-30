// Where the files go: a local folder or an SFTP server behind the same interface.
import * as fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { posix } from 'node:path';
import ssh2 from 'ssh2';

const BLOCK = 32000;
const WINDOW = 64; // blocks in flight; keeps the speed up on high-latency connections

class LocalTarget {
  rewind = 0;
  // The folders in a folder, or its files.
  async list(dir, files) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    if (files) return entries.filter((e) => e.isFile()).map((e) => e.name);
    return entries.filter((e) => e.isDirectory() || e.isSymbolicLink()).map((e) => e.name);
  }
  // The folders and files in a folder, with the size of each file.
  async look(dir) {
    const files = await this.list(dir, true);
    return { dirs: await this.list(dir), files: await Promise.all(files.map(async (name) => ({ name, size: (await fs.stat(posix.join(dir, name))).size }))) };
  }
  async openToRead(path) {
    const file = await fs.open(path, 'r');
    return { read: async (buf, pos) => (await file.read(buf, 0, buf.length, pos)).bytesRead, close: () => file.close() };
  }
  async size(path) {
    try { return (await fs.stat(path)).size; } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  }
  async mkdirp(dir) { await fs.mkdir(dir, { recursive: true }); }
  async open(path, exists) {
    const file = await fs.open(path, exists ? 'r+' : 'w');
    return { write: (buf, pos) => file.write(buf, 0, buf.length, pos), close: () => file.close() };
  }
  async rename(from, to) { await fs.rename(from, to); }
  async remove(path) { await fs.rm(path, { force: true }); }
  // How full the disk with a folder is, or null when the server does not tell. `id` is the same for folders on one disk.
  async space(dir) {
    const [s, { dev }] = await Promise.all([fs.statfs(dir), fs.stat(dir)]);
    return { id: String(dev), size: s.blocks * s.bsize, free: s.bavail * s.bsize, used: (s.blocks - s.bfree) * s.bsize };
  }
  async home() { return '/'; }
  close() {}
}

class SftpTarget {
  rewind = BLOCK * WINDOW; // after an interruption only the last WINDOW blocks can have gaps
  constructor(settings, onHostKey) { this.settings = settings; this.onHostKey = onHostKey; }

  connect() {
    this.connection ??= new Promise((resolve, reject) => {
      const s = this.settings;
      const client = new ssh2.Client();
      let changed = false;
      const drop = (error) => {
        if (this.client === client) { this.client = null; this.connection = null; }
        for (const fail of this.waiting) fail(error);
        this.waiting.clear();
        reject(error);
      };
      this.client = client;
      this.waiting = new Set();
      client.on('ready', () => client.sftp((e, sftp) => {
        if (e) { client.end(); return drop(e); }
        sftp.on('error', drop);
        resolve(sftp);
      }));
      client.on('error', (e) => drop(changed ? new Error('The server\'s SSH key has changed. Check the server, and choose "Forget the server key" under Settings, Connection, Advanced if this is expected.')
        : e.level === 'client-authentication' ? new Error('SFTP login rejected: wrong username, password or key') : e));
      client.on('close', () => drop(new Error('The SFTP connection was closed')));
      client.on('keyboard-interactive', (_n, _i, _l, prompts, finish) => finish(prompts.map(() => s.password)));
      try {
        client.connect({
          host: s.host, port: s.port, username: s.username, tryKeyboard: Boolean(s.password),
          ...(s.password && { password: s.password }),
          ...(s.privateKey && { privateKey: s.privateKey + '\n', passphrase: s.passphrase || undefined }),
          readyTimeout: 20000, keepaliveInterval: 15000, keepaliveCountMax: 3,
          hostVerifier: (key) => {
            const print = `SHA256:${createHash('sha256').update(key).digest('base64').replace(/=+$/, '')}`;
            if (s.hostKey && s.hostKey !== print) { changed = true; return false; }
            this.fingerprint = print;
            return true;
          },
        });
      } catch (e) { drop(e); }
    }).then((sftp) => {
      // Only trust the key from now on once login has succeeded.
      if (!this.settings.hostKey) { this.settings.hostKey = this.fingerprint; this.onHostKey?.(this.fingerprint); }
      return sftp;
    });
    return this.connection;
  }

  async call(method, ...args) {
    const sftp = await this.connect();
    const { waiting } = this;
    return new Promise((resolve, reject) => {
      waiting.add(reject);
      const done = (fn, v) => { waiting.delete(reject); fn(v); };
      try { sftp[method](...args, (e, value) => (e ? done(reject, e) : done(resolve, value))); } catch (e) { done(reject, e); }
    });
  }
  async list(dir, files) {
    const entries = await this.call('readdir', dir);
    if (files) return entries.filter((e) => e.attrs.isFile()).map((e) => e.filename);
    return entries.filter((e) => e.attrs.isDirectory() || e.attrs.isSymbolicLink()).map((e) => e.filename).filter((n) => n !== '.' && n !== '..');
  }
  async look(dir) {
    const entries = (await this.call('readdir', dir)).filter((e) => e.filename !== '.' && e.filename !== '..');
    return { dirs: entries.filter((e) => e.attrs.isDirectory() || e.attrs.isSymbolicLink()).map((e) => e.filename), files: entries.filter((e) => e.attrs.isFile()).map((e) => ({ name: e.filename, size: e.attrs.size })) };
  }
  async openToRead(path) {
    const handle = await this.call('open', path, 'r');
    return { read: (buf, pos) => this.call('read', handle, buf, 0, buf.length, pos).catch((e) => { if (e.code === 1) return 0; throw e; }), close: () => this.call('close', handle) };
  }
  async size(path) {
    try { return (await this.call('stat', path)).size; } catch (e) { if (e.code === 2) return null; throw e; }
  }
  async mkdirp(dir) {
    if (dir === '/' || dir === '.' || (await this.size(dir)) !== null) return;
    await this.mkdirp(posix.dirname(dir));
    try { await this.call('mkdir', dir); } catch (e) { if ((await this.size(dir)) === null) throw e; }
  }
  async open(path, exists) {
    const handle = await this.call('open', path, exists ? 'r+' : 'w');
    return { write: (buf, pos) => this.call('write', handle, buf, 0, buf.length, pos), close: () => this.call('close', handle) };
  }
  async rename(from, to, overwrite) {
    if (!overwrite) return this.call('rename', from, to);
    try { await this.call('ext_openssh_rename', from, to); } catch {
      if ((await this.size(from)) === null) throw new Error('The temporary file is missing on the server');
      if ((await this.size(to)) !== null) await this.call('unlink', to);
      await this.call('rename', from, to);
    }
  }
  async remove(path) { try { await this.call('unlink', path); } catch (e) { if (e.code !== 2) throw e; } }
  async space(dir) {
    let s;
    try { s = await this.call('ext_openssh_statvfs', dir); } catch (e) { if (/does not support/.test(e.message) || e.code === 8) return null; throw e; }
    const size = Number(s.f_frsize) || Number(s.f_bsize);
    const [free, used] = [Number(s.f_bavail) * size, (Number(s.f_blocks) - Number(s.f_bfree)) * size];
    return free + used > 0 ? { id: `${s.f_sid}:${s.f_blocks}`, size: Number(s.f_blocks) * size, free, used } : null; // some servers answer with nothing
  }
  async home() { return this.call('realpath', '.'); }
  close() { this.client?.end(); }
}

export const createTarget = (settings, onHostKey) => (settings.storage === 'local' ? new LocalTarget() : new SftpTarget(settings, onHostKey));

// Fetches a file from the target to a local file. The answers can come in any order, and be shorter than what was asked for.
export async function fetchFile(target, path, to, { size, signal, onProgress = () => {} }) {
  const output = await fs.open(to, 'w');
  const pending = [];
  let input;
  let done = 0;
  try {
    input = await target.openToRead(path);
    const part = async (at, length) => {
      const buf = Buffer.allocUnsafe(length);
      for (let have = 0; have < length;) {
        const got = await input.read(buf.subarray(have), at + have);
        if (!got) throw new Error('The file on the server is shorter than expected');
        have += got;
      }
      await output.write(buf, 0, length, at);
      done += length;
    };
    for (let at = 0; at < size; at += BLOCK) {
      signal?.throwIfAborted();
      const work = part(at, Math.min(BLOCK, size - at));
      work.catch(() => {});
      pending.push(work);
      if (pending.length >= WINDOW) { await pending.shift(); onProgress(done); }
    }
    while (pending.length) await pending.shift();
    onProgress(done);
  } finally {
    await Promise.allSettled(pending);
    await input?.close().catch(() => {});
    await output.close();
  }
}

// Sends a local file from `offset`. Always waits for the oldest block, so gaps can only be in the last window.
export async function sendFile(target, source, path, { offset, exists, signal, onProgress = () => {} }) {
  const input = await fs.open(source, 'r');
  let output;
  const pending = [];
  try {
    output = await target.open(path, exists);
    const { size } = await input.stat();
    for (let pos = offset; pos < size;) {
      signal?.throwIfAborted();
      const buf = Buffer.allocUnsafe(Math.min(BLOCK, size - pos));
      const { bytesRead } = await input.read(buf, 0, buf.length, pos);
      if (!bytesRead) throw new Error('The staged file is too short');
      const at = pos;
      const write = output.write(buf.subarray(0, bytesRead), at).then(() => at + bytesRead);
      write.catch(() => {});
      pending.push(write);
      pos += bytesRead;
      if (pending.length >= WINDOW) onProgress(await pending.shift());
    }
    while (pending.length) onProgress(await pending.shift());
    await output.close();
    output = null;
  } finally {
    await Promise.allSettled(pending);
    await output?.close().catch(() => {});
    await input.close();
  }
}
