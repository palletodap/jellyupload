// Turns the machine off when it has not been used for a while, if the user has chosen that.
import { promises as fs } from 'node:fs';

const WARNING = 5 * 60000; // how long before, the page tells about it

export class Idle {
  // `now` is a clock that never jumps: a machine with an old battery can start with the wrong date.
  constructor({ settings, queue, drives, updater, reformat = null, sessions = '/run/systemd/sessions', now = () => performance.now(), every = 5000 }) {
    Object.assign(this, { settings, queue, drives, updater, reformat, sessions, now, playing: 0, off: false });
    this.used();
    this.timer = setInterval(() => this.check(), every);
    this.timer.unref();
  }
  used() { this.last = this.now(); }
  get limit() { return Number(this.settings.values.idleOff) * 60000; }

  // Something that must finish first. Titles waiting for the user are kept, and do not count.
  async busy() {
    const { queue } = this;
    const items = [...queue.items.values()];
    return Boolean(this.drives.working || queue.receiving.size || queue.working || queue.drawing || (queue.needScan && !queue.nextScan) || this.playing || this.reformat?.working
      || items.some((i) => ['queued', 'sending'].includes(i.status) || ['waiting', 'ripping'].includes(i.rip))
      || [...queue.groups.values()].some((g) => g.disc && g.auto && g.match && queue.itemsOf(g, 'review').some((i) => i.rip === 'done')) // about to be uploaded
      || await this.updater.running()
      || (await fs.readdir(this.sessions).catch(() => [])).some((n) => !n.endsWith('.ref'))); // someone is logged in, such as over SSH
  }
  async check() {
    if (this.off || !this.limit) return;
    if (await this.busy()) return this.used();
    if (this.now() - this.last < this.limit) return;
    console.log(`Turning off after ${this.settings.values.idleOff} minutes without use`);
    await this.turnOff().catch((e) => { console.log(`Could not turn off: ${e.message}`); this.used(); });
  }
  async turnOff() {
    await this.updater.request('poweroff');
    this.off = true;
  }
  // Seconds left when it is soon, otherwise null.
  state() {
    const left = this.limit ? this.limit - (this.now() - this.last) : Infinity;
    return { off: this.off, left: left <= Math.min(WARNING, this.limit / 2) ? Math.max(0, Math.round(left / 1000)) : null };
  }
  close() { clearInterval(this.timer); }
}
