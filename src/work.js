// How far everything that is being worked on has come, as one number for the ring on the page.

// How much of the work each step is, roughly.
const PLAIN = { get: 0.75, send: 0.25 };
const MADE = { get: 0.35, make: 0.55, send: 0.1 };
const sum = (list) => list.reduce((a, b) => a + b, 0);
const share = (now, whole) => (whole > 0 ? Math.min(1, Math.max(0, now / whole)) : 0);

export class Work {
  constructor({ queue, drives, reformat, every = 5000 }) {
    Object.assign(this, { queue, drives, reformat, batch: new Map() });
    this.timer = setInterval(() => this.look(), every); // also when no page is open
    this.timer.unref();
  }
  // What the machine is going to do by itself. A title that waits for the user is not part of it.
  active() {
    const list = [];
    for (const i of this.queue.items.values()) {
      const made = Boolean(i.rip && (i.format ?? 'original') !== 'original' && !i.copyFailed);
      const ripping = ['waiting', 'ripping'].includes(i.rip);
      const making = made && i.rip === 'done' && !i.copy;
      const receiving = this.queue.receiving.has(i.id);
      if (!ripping && !making && !receiving && !['queued', 'sending'].includes(i.status)) continue;
      const step = made ? MADE : PLAIN;
      const got = i.rip ? (i.rip === 'done' ? 1 : i.rip === 'ripping' ? i.ripped ?? 0 : 0) : share(i.received, i.size);
      list.push({ id: i.id, size: i.size, part: step.get * got + (made ? step.make * (i.copy ? 1 : i.copying?.part ?? 0) : 0) + step.send * share(i.sent ?? 0, i.size),
        make: made && !i.copy ? i.size * (1 - (i.copying?.part ?? 0)) : 0, send: ['queued', 'sending'].includes(i.status) ? i.size - (i.sent ?? 0) : 0 });
    }
    for (const j of this.reformat.jobs) {
      const reading = j.reread;
      if (!reading && !['waiting', 'fetched', 'working', 'outbox', 'sending'].includes(j.status)) continue;
      const at = j.part ?? 0;
      // Reading subtitles again is a small job next to converting a film.
      const part = reading ? (j.reread === 'working' ? at : 0) : j.status === 'waiting' ? 0 : j.status === 'fetched' ? 0.1 : j.status === 'outbox' ? 0.9 : j.status === 'sending' ? 0.9 + 0.1 * at
        : j.phase === 'fetching' ? 0.1 * at : j.phase === 'converting' ? 0.2 + 0.65 * at : j.phase === 'comparing' ? 0.85 + 0.05 * at : 0.1 + 0.1 * at;
      list.push({ id: j.id, size: j.size * (reading ? 0.1 : 1), part, make: 0, send: 0, reading: Boolean(reading) });
    }
    return list;
  }
  // Everything since the machine last had nothing to do counts, so that the number goes up all the way.
  look() {
    const now = this.active();
    if (!now.length) this.batch.clear();
    const here = new Set(now.map((w) => w.id));
    for (const w of now) this.batch.set(w.id, { size: w.size || 1, part: w.part });
    for (const [id, w] of this.batch) {
      if (here.has(id)) continue;
      const item = this.queue.items.get(id);
      const job = this.reformat.jobs.find((j) => j.id === id);
      if (w.done || (item && item.rip !== 'failed') || (job && job.status !== 'failed')) Object.assign(w, { done: true, part: 1 }); // as far as it goes by itself
      else this.batch.delete(id); // taken out of the list
    }
    return now;
  }
  state() {
    const now = this.look();
    if (!now.length) return { count: 0, part: 1, left: null };
    const all = [...this.batch.values()];
    return { count: now.length, part: share(sum(all.map((w) => w.size * w.part)), sum(all.map((w) => w.size))), left: this.left(now) };
  }
  // Ripping, converting and sending go on at the same time, so the longest of them decides. Null when one of them is not known.
  left(now) {
    const times = [];
    for (const d of this.drives.state()) if (d.status === 'ripping') times.push(d.left ?? null);
    const made = this.reformat.state();
    const converting = made.jobs.some((j) => ['waiting', 'fetched', 'working'].includes(j.status));
    const discs = sum(now.map((w) => w.make));
    if (converting || discs) times.push(!made.rate || made.paused && converting || made.trouble ? null : made.left + discs * made.rate);
    if (now.some((w) => w.reading)) times.push(null);
    const send = sum(now.map((w) => w.send));
    const speed = this.queue.speed?.value();
    if (send) times.push(speed ? send / speed : null);
    return !times.length || times.includes(null) ? null : Math.round(Math.max(...times));
  }
  close() { clearInterval(this.timer); }
}
