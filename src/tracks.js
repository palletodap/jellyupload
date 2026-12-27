// Vælger og sorterer lydspor og undertekster efter brugerens prioritetsliste.
import { execFile } from 'node:child_process';
import { LANGS } from './parse.js';

export const language = (code) => LANGS[String(code ?? '').toLowerCase()] ?? (code && code !== 'und' ? String(code).toLowerCase() : null);
export const languageList = (text) => [...new Set(String(text ?? '').toLowerCase().match(/\b[a-z]{2}\b/g) ?? [])];

// tracks: [{ id, type: 'audio'|'subtitles', lang, channels, forced, commentary }]
export function chooseTracks(tracks, { audioLangs, subLangs, others, original, subsOn }) {
  const sorted = (type, langs) => {
    const rank = (t) => { const i = langs.indexOf(t.lang); return i < 0 ? langs.length : i; };
    const all = tracks.filter((t) => t.type === type);
    // Ukendt sprog beholdes altid, for det kan være det rigtige.
    const kept = others === 'keep' ? all : all.filter((t) => !t.lang || langs.includes(t.lang) || (type === 'audio' && t.lang === original));
    const known = kept.some((t) => t.lang);
    const pick = type === 'audio' && !known ? all : kept; // aldrig en film uden lyd
    return pick.map((t, i) => [t, i]).sort(([a, i], [b, j]) => rank(a) - rank(b) || Number(a.commentary) - Number(b.commentary) || i - j).map(([t]) => t);
  };
  const audio = sorted('audio', audioLangs);
  const subs = sorted('subtitles', subLangs);
  const listed = audio.find((t) => audioLangs.includes(t.lang));
  const sound = listed ?? audio.find((t) => t.lang && t.lang === original) ?? audio[0] ?? null;
  const best = subs.find((t) => subLangs.includes(t.lang) && !t.forced);
  const understood = sound?.lang && sound.lang === subLangs[0];
  const text = subsOn === 'never' ? null
    : subsOn === 'always' ? best
      : understood ? subs.find((t) => t.forced && t.lang === sound.lang) : best;
  return { audio, subs, defaultAudio: sound?.id ?? null, defaultSub: text?.id ?? null };
}

const run = (command, args, signal) => new Promise((resolve, reject) => {
  execFile(command, args, { signal, killSignal: 'SIGKILL', maxBuffer: 2 ** 26, env: { ...process.env, LC_ALL: 'C.UTF-8' } }, (e, stdout) => {
    if (e?.code === 'ENOENT') reject(new Error('mkvtoolnix er ikke installeret'));
    else if (e && e.code !== 1) reject(e.name === 'AbortError' ? e : new Error(stdout.trim().split('\n').at(-1) || e.message)); // 1 = kun advarsler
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

export async function applyTracks(source, output, rules, signal) {
  const tracks = await readTracks(source, signal);
  const { audio, subs, defaultAudio, defaultSub } = chooseTracks(tracks, rules);
  const args = ['-o', output];
  const select = (flag, none, list) => (list.length ? args.push(flag, list.map((t) => t.id).join(',')) : args.push(none));
  select('--audio-tracks', '--no-audio', audio);
  select('--subtitle-tracks', '--no-subtitles', subs);
  for (const t of audio) args.push('--default-track-flag', `${t.id}:${t.id === defaultAudio ? 1 : 0}`);
  for (const t of subs) args.push('--default-track-flag', `${t.id}:${t.id === defaultSub ? 1 : 0}`);
  const order = [...tracks.filter((t) => t.type === 'video'), ...audio, ...subs];
  args.push('--track-order', order.map((t) => `0:${t.id}`).join(','), source);
  await run('mkvmerge', args, signal);
  const brief = (list, chosen) => list.map((t) => ({ lang: t.lang, channels: t.channels, on: t.id === chosen }));
  return { audio: brief(audio, defaultAudio), subs: brief(subs, defaultSub) };
}
