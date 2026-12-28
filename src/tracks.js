// Chooses and sorts audio and subtitle tracks by the user's priority lists, and what is ticked for the disc.
import { execFile } from 'node:child_process';
import { LANGS } from './parse.js';

export const language = (code) => LANGS[String(code ?? '').toLowerCase()] ?? (code && code !== 'und' ? String(code).toLowerCase() : null);
export const languageList = (text) => [...new Set(String(text ?? '').toLowerCase().match(/\b[a-z]{2}\b/g) ?? [])];

// tracks: [{ id, type: 'audio'|'subtitles', lang, channels, forced, commentary }]
export function chooseTracks(tracks, { audioLangs, subLangs, others, original, subsOn, picked }) {
  const sorted = (type, langs) => {
    const rank = (t) => { const i = langs.indexOf(t.lang); return i < 0 ? langs.length : i; };
    const all = tracks.filter((t) => t.type === type);
    // Unknown languages are always kept, as they may be the right one.
    const kept = others === 'keep' ? all : all.filter((t) => !t.lang || langs.includes(t.lang) || (type === 'audio' && t.lang === original));
    const known = kept.some((t) => t.lang);
    const usual = type === 'audio' && !known ? all : kept;
    const wanted = all.filter((t) => chosen(t, picked) ?? usual.includes(t));
    const pick = type === 'audio' && !wanted.length ? usual : wanted; // never a movie without sound
    return pick.map((t, i) => [t, i]).sort(([a, i], [b, j]) => rank(a) - rank(b) || Number(a.commentary) - Number(b.commentary) || i - j).map(([t]) => t);
  };
  const audio = sorted('audio', audioLangs);
  const subs = sorted('subtitles', subLangs);
  const listed = audio.find((t) => audioLangs.includes(t.lang) && !t.commentary) ?? audio.find((t) => audioLangs.includes(t.lang));
  const sound = listed ?? audio.find((t) => t.lang && t.lang === original) ?? audio.find((t) => !t.commentary) ?? audio[0] ?? null;
  const best = subs.find((t) => subLangs.includes(t.lang) && !t.forced && !t.commentary);
  const understood = sound?.lang && sound.lang === subLangs[0];
  const text = subsOn === 'never' ? null
    : subsOn === 'always' ? best
      : understood ? subs.find((t) => t.forced && t.lang === sound.lang) : best;
  return { audio, subs, defaultAudio: sound?.id ?? null, defaultSub: text?.id ?? null };
}

const run = (command, args, signal) => new Promise((resolve, reject) => {
  execFile(command, args, { signal, killSignal: 'SIGKILL', maxBuffer: 2 ** 26, env: { ...process.env, LC_ALL: 'C.UTF-8' } }, (e, stdout) => {
    if (e?.code === 'ENOENT') reject(new Error('mkvtoolnix is not installed'));
    else if (e && e.code !== 1) reject(e.name === 'AbortError' ? e : new Error(stdout.trim().split('\n').at(-1) || e.message)); // 1 = warnings only
    else resolve(stdout);
  });
});

export async function readTracks(file, signal) {
  const { tracks } = JSON.parse(await run('mkvmerge', ['-J', file], signal));
  return tracks.map(({ id, type, properties: p }) => ({
    id, type, lang: language(p.language), channels: p.audio_channels ?? null, forced: Boolean(p.forced_track),
    commentary: Boolean(p.flag_commentary) || /comment|kommentar/i.test(p.track_name ?? ''),
  }));
}

// The tracks on the disc as one list. The key names a track across the titles of a disc: the second Danish subtitle, say.
export function discTracks(disc) {
  const count = new Map();
  return [['audio', disc?.audio], ['subtitles', disc?.subs]].flatMap(([type, list]) => (list ?? []).map((t) => {
    const kind = `${type}/${t.lang ?? 'und'}${t.forced ? '/forced' : ''}`;
    count.set(kind, (count.get(kind) ?? 0) + 1);
    const key = `${kind}/${count.get(kind)}`;
    return { ...t, forced: Boolean(t.forced), type, key, id: key };
  }));
}
// Finds the tracks of a file on the disc, as the disc says more: which languages are really unknown (Matroska reads a missing
// language as English), and what is a commentary. MakeMKV leaves out empty tracks, so the numbers do not always match.
export function matchDisc(tracks, disc) {
  const all = discTracks(disc);
  for (const type of ['audio', 'subtitles']) {
    const here = tracks.filter((t) => t.type === type);
    const there = all.filter((t) => t.type === type);
    for (const [i, t] of here.entries()) {
      let found = there[i];
      if (here.length === there.length) { if (!found.lang) t.lang = null; } else {
        const alike = (o) => o.lang === t.lang && Boolean(o.forced) === Boolean(t.forced);
        const options = there.filter(alike);
        found = options.length === here.filter(alike).length ? options[here.filter(alike).indexOf(t)] : null;
      }
      if (found) t.commentary ||= Boolean(found.commentary);
      t.keys = found ? [found.key] : there.filter((o) => o.lang === t.lang).map((o) => o.key);
    }
  }
  return tracks;
}
// What the user has chosen for a track: true, false, or undefined when it is left to the settings. Kept when in doubt.
function chosen(track, picked = {}) {
  const answers = (track.keys ?? [track.key]).map((k) => picked[k]);
  return answers.includes(true) ? true : answers.length && answers.every((a) => a === false) ? false : undefined;
}
const brief = (list, on) => list.map((t) => ({ lang: t.lang, channels: t.channels, forced: t.forced, commentary: t.commentary, on: t.id === on }));
// What will be kept from a title, before it is ripped.
export function planTracks(disc, rules) {
  const { audio, subs, defaultAudio, defaultSub } = chooseTracks(discTracks(disc), rules);
  return { audio: brief(audio, defaultAudio), subs: brief(subs, defaultSub), keys: [...audio, ...subs].map((t) => t.key) };
}

export async function applyTracks(source, output, rules, signal) {
  const tracks = matchDisc(await readTracks(source, signal), rules.disc);
  const { audio, subs, defaultAudio, defaultSub } = chooseTracks(tracks, rules);
  const args = ['-o', output];
  const select = (flag, none, list) => (list.length ? args.push(flag, list.map((t) => t.id).join(',')) : args.push(none));
  select('--audio-tracks', '--no-audio', audio);
  select('--subtitle-tracks', '--no-subtitles', subs);
  for (const t of audio) args.push('--default-track-flag', `${t.id}:${t.id === defaultAudio ? 1 : 0}`);
  for (const t of subs) args.push('--default-track-flag', `${t.id}:${t.id === defaultSub ? 1 : 0}`);
  for (const t of [...audio, ...subs]) if (!t.lang) args.push('--language', `${t.id}:und`);
  const order = [...tracks.filter((t) => t.type === 'video'), ...audio, ...subs];
  args.push('--track-order', order.map((t) => `0:${t.id}`).join(','), source);
  await run('mkvmerge', args, signal);
  return { audio: brief(audio, defaultAudio), subs: brief(subs, defaultSub) };
}
