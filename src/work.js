// How far everything that is being worked on has come, as one number for the ring on the page.

// How much of the work each step is, roughly.
const PLAIN = { get: 0.75, send: 0.25 };
const MADE = { get: 0.35, make: 0.55, send: 0.1 };
const sum = (list) => list.reduce((a, b) => a + b, 0);
const share = (now, whole) => (whole > 0 ? Math.min(1, Math.max(0, now / whole)) : 0);

const toRead = (i) => i.size * (1 - (i.rip === 'ripping' ? i.ripped ?? 0 : 0));

// Goes through the queue as it will be done, and tells how many seconds it takes. Each task can be fetched, made and sent, and is
// not there before `at`. One file is moved at a time, sending before fetching, and only one is fetched ahead. `slots` are made at a
// time, and together they get `both` times as much done as one alone.
export function finish(tasks, { slots = 1, both = 1 } = {}) {
  if (tasks.some((t) => [t.at, t.get, t.make, t.send].some(Number.isNaN))) return NaN;
  const all = tasks.map((t) => ({ ...t }));
  const later = all.filter((t) => t.at > 0).sort((a, b) => a.at - b.at);
  const queues = { get: [], make: [], send: [] };
  const makers = [];
  let mover = null; // [task, what]
  let now = 0;
  const next = (t) => { const what = ['get', 'make', 'send'].find((w) => t[w] > 0); if (what) queues[what].push(t); };
  const first = all.filter((t) => t.at <= 0);
  for (const t of first) {
    const what = t.get > 0 ? 'get' : 'send';
    if (t.moving && !mover && t[what] > 0) mover = [t, what]; else if (t.busy && t.make > 0) makers.push(t); else next(t);
  }
  for (;;) {
    while (later.length && later[0].at <= now + 1e-6) next(later.shift());
    while (makers.length < slots && queues.make.length) makers.push(queues.make.shift());
    if (!mover && queues.send.length) mover = [queues.send.shift(), 'send'];
    if (!mover && queues.get.length && !queues.make.length) mover = [queues.get.shift(), 'get'];
    const speed = makers.length > 1 ? both / makers.length : 1;
    const step = Math.min(mover ? mover[0][mover[1]] : Infinity, ...makers.map((t) => t.make / speed), later.length ? later[0].at - now : Infinity);
    if (step === Infinity) return now;
    now += step;
    if (mover) { const [t, what] = mover; t[what] -= step; if (t[what] < 1e-6) { t[what] = 0; mover = null; next(t); } }
    for (const t of [...makers]) { t.make -= step * speed; if (t.make < 1e-6) { t.make = 0; makers.splice(makers.indexOf(t), 1); next(t); } }
  }
}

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
      list.push({ id: i.id, size: i.size, part: step.get * got + (made ? step.make * (i.copy ? 1 : i.copying?.part ?? 0) : 0) + step.send * share(i.sent ?? 0, i.size) });
    }
    for (const j of this.reformat.jobs) {
      const reading = j.reread;
      if (!reading && !['waiting', 'fetched', 'working', 'outbox', 'sending'].includes(j.status)) continue;
      const at = j.part ?? 0;
      // Reading subtitles again is a small job next to converting a film.
      const part = reading ? (j.reread === 'working' ? at : 0) : j.status === 'waiting' ? 0 : j.status === 'fetched' ? 0.1 : j.status === 'outbox' ? 0.9 : j.status === 'sending' ? 0.9 + 0.1 * at
        : j.phase === 'fetching' ? 0.1 * at : j.phase === 'converting' ? 0.2 + 0.65 * at : j.phase === 'comparing' ? 0.85 + 0.05 * at : 0.1 + 0.1 * at;
      list.push({ id: j.id, size: j.size * (reading ? 0.1 : 1), part });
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
  // Seconds until all of it is done, or null when it cannot be told yet.
  left(now) {
    const here = new Set(now.map((w) => w.id));
    const made = this.reformat.state();
    const pace = this.reformat.pace();
    const drives = this.drives.state().filter((d) => d.status === 'ripping');
    const jobs = this.reformat.jobs.filter((j) => here.has(j.id));
    const items = [...this.queue.items.values()].filter((i) => here.has(i.id));
    const library = jobs.some((j) => ['waiting', 'fetched', 'working'].includes(j.status));
    if (jobs.some((j) => j.reread) || (library && made.paused) || (made.trouble && (library || items.some((i) => i.format && i.format !== 'original')))) return null;
    // How many are made now, and so how much of the machine each of them has.
    const making = (x) => Boolean(x) && !['fetching', 'fetched', 'turn'].includes(x.phase);
    const count = jobs.filter((j) => j.status === 'working' && making(j)).length + items.filter((i) => making(i.copying)).length;
    const part = count > 1 ? pace.both / count : 1;
    const whole = (x) => (pace.alone === null ? NaN : x.size * pace.alone * (x.quick ? pace.quick : 1));
    const rest = (x, at, least) => (at.phase === 'converting' && at.left !== null && at.left !== undefined ? at.left * part : at.phase === 'comparing' ? (whole(x) || 0) * 0.05 : Math.max((at.left ?? 0) * part, least));
    const sending = this.queue.speed?.value() || pace.send;
    const time = (size, speed) => (size <= 0 ? 0 : speed ? size / speed : NaN);
    const tasks = [];
    // Titles on a disc are ready one after the other.
    const ripping = new Map();
    for (const i of items) {
      const task = { at: 0, get: 0, make: 0, send: 0 };
      if (['waiting', 'ripping'].includes(i.rip)) {
        const drive = drives.find((d) => d.group === i.group) ?? drives[0];
        if (!drive || drive.left === null || drive.left === undefined) return null;
        if (!ripping.has(drive)) ripping.set(drive, { done: 0, all: sum(items.filter((x) => x.group === i.group && ['waiting', 'ripping'].includes(x.rip)).map(toRead)) });
        const disc = ripping.get(drive);
        disc.done += toRead(i);
        task.at = drive.left * share(disc.done, disc.all);
      }
      const copy = Boolean(i.rip && (i.format ?? 'original') !== 'original' && !i.copyFailed && !i.copy);
      if (copy) Object.assign(task, { make: i.copying ? rest(i, i.copying, whole(i) * 0.9) : whole(i), busy: Boolean(i.copying) });
      if (['queued', 'sending'].includes(i.status) || this.queue.groups?.get(i.group)?.auto) Object.assign(task, { send: time((i.size - (i.sent ?? 0)) * (copy ? pace.grown : 1), sending), moving: i.status === 'sending' });
      tasks.push(task);
    }
    for (const j of jobs) {
      const at = j.part ?? 0;
      const sent = j.status === 'sending' ? 1 - at : j.auto || j.status === 'outbox' ? 1 : 0;
      const fetching = j.status === 'working' && j.phase === 'fetching';
      const task = { at: 0, get: 0, make: 0, send: time((j.after?.size ?? j.size * pace.grown) * sent, pace.send), moving: fetching || j.status === 'sending' };
      if (!pace.local && (j.status === 'waiting' || fetching)) task.get = time(j.size * (fetching ? 1 - at : 1), pace.get);
      if (['waiting', 'fetched'].includes(j.status) || fetching) task.make = whole(j);
      else if (j.status === 'working') Object.assign(task, { busy: true, make: rest(j, j, whole(j) - (Date.now() - j.started) / 1000 * part) });
      tasks.push(task);
    }
    const end = finish(tasks, pace);
    return !tasks.length || Number.isNaN(end) ? null : Math.round(Math.max(end, ...drives.map((d) => d.left ?? 0)));
  }
  close() { clearInterval(this.timer); }
}
