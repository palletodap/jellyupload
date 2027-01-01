// Builds Jellyfin paths and recognises folders that already exist on the server.
import { extension, normalize } from './parse.js';

const pad = (n) => String(n).padStart(2, '0');

export function clean(name) {
  const out = name.replace(/\s*:\s*/g, ' - ').replace(/[/\\|]/g, '-').replace(/[<>"?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').replace(/^\.+/, '');
  return [...out].slice(0, 120).join('') || 'Untitled';
}

export const label = (m) => clean(m.title) + (m.year ? ` (${m.year})` : '');
// ids: 'none', 'tmdb' or 'imdb'
export function folderName(m, ids = 'none') {
  const id = ids !== 'none' && m[ids];
  return label(m) + (id ? ` [${ids}id-${id}]` : '');
}

export function findExisting(names, m) {
  const parsed = names.map((name) => {
    const ids = Object.fromEntries([...name.matchAll(/[[{](imdb|tmdb)(?:id)?[-=]([a-z0-9]+)[\]}]/gi)].map((x) => [x[1].toLowerCase(), x[2]]));
    const bare = name.replace(/[[{].*?[\]}]/g, '').trim();
    const year = /\((\d{4})\)\s*$/.exec(bare)?.[1];
    return { name, ids, year: year ? Number(year) : null, title: normalize(bare.replace(/\(\d{4}\)\s*$/, '')) };
  });
  const byId = parsed.find((p) => (m.imdb && p.ids.imdb === m.imdb) || (m.tmdb && p.ids.tmdb === String(m.tmdb)));
  if (byId) return byId.name;
  const conflicts = (p) => (m.imdb && p.ids.imdb) || (m.tmdb && p.ids.tmdb); // another id = another title
  // The library may use the local or the original title; the original one needs the same year.
  const title = normalize(clean(m.title));
  const titles = [title, ...(m.names ?? []).filter(Boolean).map((n) => normalize(clean(n)))];
  const open = parsed.filter((p) => !conflicts(p));
  return (open.find((p) => p.year && p.year === m.year && titles.includes(p.title))
    ?? open.find((p) => p.title === title && (!p.year || !m.year)))?.name ?? null;
}

export function findSeason(names, season) {
  return names.find((n) => {
    const m = /^(?:season|sæson)\s*(\d+)$/i.exec(n);
    return (m && Number(m[1]) === season) || (season === 0 && /^specials$/i.test(n));
  }) ?? null;
}

function suffix(item) {
  const ext = `.${extension(item.name)}`;
  if (item.kind !== 'subtitle') return ext;
  return [item.lang && `.${item.lang}`, item.forced && '.forced', item.sdh && '.sdh', ext].filter(Boolean).join('');
}

export function movieFile(folder, item, version) {
  return folder + (version ? ` - ${version}` : '') + suffix(item);
}
export function episodeFile(m, item, episodeTitle) {
  const range = pad(item.episode) + (item.episodeEnd > item.episode ? `-E${pad(item.episodeEnd)}` : '');
  const name = episodeTitle ? ` - ${clean(episodeTitle)}` : '';
  return `${label(m)} S${pad(item.season)}E${range}${name}${suffix(item)}`;
}
// The subtitles that were made into text for a video: { from: the file here, to: where it goes }. `base` is the path without the ending.
// Files with text next to a video, by the video and the language. What comes after the language does not tell them apart here.
export function textFile(name) {
  const found = /^(.+)\.([a-z]{2,3}(?:-[a-z]{2,4})?)((?:\.(?:default|forced|sdh|cc|hi|\d{1,2}))*)\.srt$/i.exec(name);
  return found && { video: found[1], lang: found[2].toLowerCase(), more: found[3].toLowerCase() };
}
export function sidecars(base, subs) {
  const seen = new Map();
  return subs.flatMap((s) => {
    const name = `.${s.lang ?? 'und'}${s.on ? '.default' : ''}${s.forced ? '.forced' : ''}`;
    seen.set(name, (seen.get(name) ?? 0) + 1);
    const end = `${name}${seen.get(name) > 1 ? `.${seen.get(name)}` : ''}`;
    if (s.gone) return []; // the same as another one, and taken away by the user
    return [{ from: s.file, to: `${base}${end}.srt` }, ...(s.placed ? [{ from: s.placed, to: `${base}.Placed${end.replace('.default', '')}.ass` }] : [])];
  });
}
// Extra material, by the folder names Jellyfin knows. The text names those the user has not named.
export const EXTRAS = { extras: 'Extra', 'behind the scenes': 'Behind the scenes', 'deleted scenes': 'Deleted scene', interviews: 'Interview', featurettes: 'Featurette', trailers: 'Trailer' };
export const seasonFolder = (n) => `Season ${pad(n)}`;
