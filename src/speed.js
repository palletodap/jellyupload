// Bytes per second over the last few seconds. Falls towards zero when nothing gets through.
export class Speed {
  constructor(start, now = Date.now()) { this.marks = [[now, start]]; this.latest = start; }
  add(bytes, now = Date.now()) {
    this.latest = bytes;
    if (now - this.marks.at(-1)[0] >= 500) this.marks.push([now, bytes]);
    while (this.marks.length > 2 && now - this.marks[1][0] >= 5000) this.marks.shift();
  }
  value(now = Date.now()) {
    const [time, bytes] = this.marks[0];
    return now - time < 1000 ? null : Math.round((this.latest - bytes) / (now - time) * 1000);
  }
}
