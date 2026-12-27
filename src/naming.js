// Bygger Jellyfin-stier og genkender mapper, der allerede findes på serveren.
import { extension, normalize } from './parse.js';

const pad = (n) => String(n).padStart(2, '0');

export function clean(name) {
  const out = name.replace(/\s*:\s*/g, ' - ').replace(/[/\\|]/g, '-').replace(/[<>"?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').replace(/^\.+/, '');
  return [...out].slice(0, 120).join('') || 'Uden titel';
}

export const label = (m) => clean(m.title) + (m.year ? ` (${m.year})` : '');
// ids: 'none', 'tmdb' eller 'imdb'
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
  const conflicts = (p) => (m.imdb && p.ids.imdb) || (m.tmdb && p.ids.tmdb); // et andet id = en anden titel
  // Biblioteket kan have den danske eller den originale titel; den originale kræver samme årstal.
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
export const seasonFolder = (n) => `Season ${pad(n)}`;
