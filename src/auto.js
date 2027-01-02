// Full auto: what the program remembers about discs, and when it may act without asking.
import { createHash, randomUUID } from 'node:crypto';
import { readJson, writeJson } from './settings.js';

// The language rules the user has seen and accepted. If they change, nothing is uploaded until they are accepted again.
export const rulesOf = (v) => ({ audioLangs: v.audioLangs, subLangs: v.subLangs, otherLangs: v.otherLangs, subsOn: v.subsOn });
export const signature = (v) => JSON.stringify(rulesOf(v));
export const mayUpload = (v) => v.autoRip === 'on' && v.autoUpload === 'on' && v.autoRules === signature(v);

// The same disc gives the same print, also in another drive.
export const discPrint = (label, titles) => createHash('sha256').update(JSON.stringify([label, titles.map((t) => [t.index, t.seconds, t.bytes])])).digest('hex').slice(0, 24);

// PAL discs run 4% faster than the movie did in the cinema.
export const lengthFits = (seconds, minutes) => Boolean(seconds && minutes) && Math.abs(seconds / 60 - minutes) <= Math.max(4, minutes * 0.08);

// Why a ripped disc must wait for the user. Empty: everything fits, and it can be uploaded.
export function whyWait(group, items, v) {
  if (group.type === 'tv') return ['Check the episode numbers'];
  const why = [];
  const [item] = items;
  if (items.length !== 1 || item.extra) return ['There is more than one title'];
  if (!group.match || !group.certain) why.push('Check that the title is right');
  else if (!lengthFits(item.seconds, group.match.minutes)) why.push(group.match.minutes ? `The movie is ${group.match.minutes} min on TMDB, but ${Math.round(item.seconds / 60)} min on the disc` : 'TMDB does not know the length of the movie');
  if (item.readError) why.push('The drive had trouble reading the disc');
  if (group.unchecked) why.push('The server could not be checked for the movie');
  if (item.there) why.push('The movie is already on the server');
  if (!item.tracks) return [...why, 'Audio and subtitles were not sorted'];
  const { audio, subs } = item.tracks;
  const [audioLangs, subLangs] = [v.audioLangs, v.subLangs].map((l) => l.split(',').filter(Boolean));
  // When nothing is changed, the one that is on from the start may be another than the user's.
  const sound = (v.exact && audio.find((t) => audioLangs.includes(t.lang))) || audio.find((t) => t.on);
  if ([...audio, ...subs].some((t) => !t.lang)) why.push('The language of a track is unknown');
  if (!sound || !(audioLangs.includes(sound.lang) || sound.lang === group.match?.originalLang)) why.push('No audio in your languages');
  if (v.subsOn !== 'never' && subLangs.length && sound?.lang !== subLangs[0] && !subs.some((t) => subLangs.includes(t.lang) && !t.forced && !t.commentary)) why.push('No subtitles in your languages');
  return why;
}

// Discs that need another try, and those that are done, so that none is ripped twice.
// state: ripping, ok, partial, failed or skipped. missing: the titles that are not ripped well, with what they were going to be.
export class Discs {
  constructor(file) {
    this.file = file;
    this.list = readJson(file, []).map((d) => (d.state === 'ripping' ? { ...d, state: 'partial', reason: 'The rip was interrupted' } : d));
  }
  save() { writeJson(this.file, this.list); }
  find(print) { return this.list.find((d) => d.print && d.print === print) ?? null; }
  put(disc) {
    this.list = [{ id: randomUUID(), time: Date.now(), missing: [], ...disc }, ...this.list.filter((d) => (disc.print ? d.print !== disc.print : d.print || d.label !== disc.label))].slice(0, 2000);
    this.save();
  }
  drop(test) {
    const left = this.list.filter((d) => !test(d));
    if (left.length !== this.list.length) { this.list = left; this.save(); }
  }
  // One more title is going to be ripped.
  add(print, plan) {
    const disc = this.find(print);
    if (disc?.state !== 'ripping') return; // it is written down when the rip begins
    disc.missing = [...disc.missing.filter((m) => m.title !== plan.title), plan];
    disc.total++;
    this.save();
  }
  // One more title is safe.
  done(print, title) {
    const disc = this.find(print);
    if (disc?.state !== 'ripping') return;
    disc.missing = disc.missing.filter((m) => m.title !== title);
    this.save();
  }
  state() {
    return this.list.filter((d) => ['partial', 'failed', 'skipped'].includes(d.state)).map(({ print, group, match, ...d }) => d);
  }
}
