// Updates, restarting and turning off from the web UI. The app has no rights to change the system: it leaves a request file in its data folder,
// and systemd (jellyupload-update.path, set up by install.sh) starts a fixed script as root.
import { promises as fs } from 'node:fs';
import { release } from 'node:os';
import { join } from 'node:path';

const REPO = 'https://api.github.com/repos/palletodap/jellyupload';
const text = (file) => fs.readFile(file, 'utf8').then((s) => s.trim(), () => '');

export class Updater {
  constructor({ dataDir, busy, api = REPO, unit = '/etc/systemd/system/jellyupload-update.path', results = '/var/lib/jellyupload-update', active = '/run/jellyupload-update', // exists while the script runs
    app = new URL('..', import.meta.url).pathname, boot = '/boot', kernel = release() }) {
    Object.assign(this, { dataDir, busy, api, unit, results, active, app, boot, kernel });
  }

  // What is new since the installed version. Asks GitHub at most every ten minutes, unless the user presses Check.
  async news(version, force) {
    if (!/^[0-9a-f]{40}$/.test(version)) return { changes: null };
    if (!force && this.checked?.version === version && this.checked.until > Date.now()) return this.checked.news;
    try {
      const res = await fetch(`${this.api}/compare/${version}...HEAD`, { headers: { 'user-agent': 'JellyUpload' }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error([403, 429].includes(res.status) ? 'GitHub has been asked too often' : `GitHub responded with ${res.status}`);
      const { commits } = await res.json();
      const news = { changes: commits.map((c) => c.commit.message.split('\n')[0]).reverse() };
      this.checked = { version, news, until: Date.now() + 600000 };
      return news;
    } catch (e) { return { changes: null, error: `Could not see what is new: ${e.message}. You can still update.` }; }
  }
  // A new kernel is used only after a restart.
  async needsRestart() {
    const names = (await fs.readdir(this.boot).catch(() => [])).filter((n) => n.startsWith('vmlinuz-'));
    const kernels = await Promise.all(names.map(async (n) => ({ name: n.slice(8), time: (await fs.stat(join(this.boot, n))).mtimeMs })));
    return kernels.length > 0 && kernels.sort((a, b) => b.time - a.time)[0].name !== this.kernel;
  }
  running() { return Promise.any([join(this.dataDir, 'request-update'), this.active].map((f) => fs.access(f))).then(() => true, () => false); }
  async state(force) {
    const supported = await fs.access(this.unit).then(() => true, () => false);
    const version = await text(join(this.app, 'VERSION'));
    const [status, finished] = (await text(join(this.results, 'status'))).split(' ');
    const requested = await fs.access(join(this.dataDir, 'request-update')).then(() => true, () => false);
    const running = requested || await fs.access(this.active).then(() => true, () => false);
    const log = running || status === 'failed' || status === 'partial' ? (await text(join(this.results, 'log'))).replace(/\x1b\[[\d;]*m/g, '').split('\n').filter(Boolean) : [];
    return {
      supported, version, running, result: requested ? null : status || null, finished: Number(finished) * 1000 || null,
      step: requested ? 'Starting' : running ? log.findLast((l) => /^\d\/\d /.test(l)) ?? 'Starting' : null, log: running ? [] : log.slice(-15),
      restart: await this.needsRestart(), ...(running ? { changes: null } : await this.news(version, force)),
    };
  }
  async request(what) {
    if (!(await fs.access(this.unit).then(() => true, () => false))) throw Object.assign(new Error('This installation cannot do that yet. Run the install line from the README'), { status: 409 });
    const reason = this.busy();
    if (reason) throw Object.assign(new Error(reason), { status: 409 });
    if (what === 'poweroff' && await this.running()) throw Object.assign(new Error('Wait until the update has finished'), { status: 409 });
    // systemd acts as soon as the file is there, so it must be complete from the start.
    const file = join(this.dataDir, 'request.tmp');
    await fs.writeFile(file, what);
    await fs.rename(file, join(this.dataDir, `request-${what === 'poweroff' ? 'restart' : what}`));
  }
}
