// Tolker filnavne fra release-navne til titel, år, sæson, afsnit og undertekstsprog.
const VIDEO = new Set(['mkv', 'mp4', 'm4v', 'avi', 'mov', 'ts', 'm2ts', 'wmv', 'webm', 'mpg', 'mpeg']);
const SUBTITLE = new Set(['srt', 'ass', 'ssa', 'sub', 'idx', 'vtt', 'sup']);
export const LANGS = {
  da: 'da', dan: 'da', danish: 'da', dansk: 'da', en: 'en', eng: 'en', english: 'en', engelsk: 'en',
  sv: 'sv', swe: 'sv', swedish: 'sv', no: 'no', nor: 'no', nob: 'no', norwegian: 'no',
  fi: 'fi', fin: 'fi', finnish: 'fi', de: 'de', ger: 'de', deu: 'de', german: 'de',
  fr: 'fr', fre: 'fr', fra: 'fr', french: 'fr', es: 'es', spa: 'es', spanish: 'es',
  it: 'it', ita: 'it', italian: 'it', nl: 'nl', dut: 'nl', nld: 'nl', dutch: 'nl',
  ja: 'ja', jpn: 'ja', ko: 'ko', kor: 'ko', zh: 'zh', chi: 'zh', zho: 'zh', pl: 'pl', pol: 'pl', pt: 'pt', por: 'pt',
  ru: 'ru', rus: 'ru', tr: 'tr', tur: 'tr', ar: 'ar', ara: 'ar', isl: 'is', ice: 'is', el: 'el', gre: 'el', ell: 'el', hun: 'hu', cze: 'cs', ces: 'cs',
};
const JUNK = /\b(2160p|1080p|1080i|720p|576p|480p|4k|uhd|blu-?ray|bdrip|brrip|web-?dl|web-?rip|web|hdtv|dvdrip|dvd|remux|x26[45]|h\s?26[45]|hevc|xvid|hdr10?|proper|repack|extended|unrated|directors cut|multi|nordic|complete)\b.*$/i;
const EPISODE = /(?:^|[^a-z0-9])s(\d{1,2})[ ._-]*e(\d{1,3})((?:[ ._]*-?[ ._]*e\d{1,3}|-\d{1,3}(?![0-9a-z]))*)/i;
const CROSS = /(?:^|[^a-z0-9])(\d{1,2})x(\d{2,3})(?![0-9])/i;
const SEASON_DIR = /^(?:season|sæson|series|s)[ ._-]*(\d{1,2})$/i;

export function extension(name) {
  return (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? '').toLowerCase();
}
export function kindOf(name) {
  const ext = extension(name);
  return VIDEO.has(ext) ? 'video' : SUBTITLE.has(ext) ? 'subtitle' : null;
}
export const normalize = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const spaced = (s) => s.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
const tidy = (s) => spaced(s).replace(/^\[[^\]]*\]\s*/, '').replace(/[\s([{-]+$/, '').replace(/^[\s-]+/, '').trim();

function titleAndYear(raw) {
  const text = spaced(raw);
  // Sidste årstal, der ikke er selve titlens start ("2012 2009 1080p" -> 2012, 2009).
  const years = [...text.matchAll(/(?<![0-9])(19\d{2}|20\d{2})(?![0-9p])/g)].filter((m) => m.index > 0);
  const year = years.at(-1);
  if (year) return { title: tidy(text.slice(0, year.index)), year: Number(year[1]) };
  return { title: tidy(text.replace(JUNK, '')), year: null };
}

function episodeOf(segment) {
  const m = EPISODE.exec(segment);
  if (m) {
    const first = Number(m[2]);
    const last = Math.max(first, ...[...m[3].matchAll(/\d+/g)].map((n) => Number(n[0])));
    return { season: Number(m[1]), episode: first, episodeEnd: last, before: segment.slice(0, m.index) };
  }
  const x = CROSS.exec(segment);
  if (x) return { season: Number(x[1]), episode: Number(x[2]), episodeEnd: Number(x[2]), before: segment.slice(0, x.index) };
  return null;
}

function subtitleInfo(stem) {
  const words = stem.toLowerCase().split(/[^a-zæøå]+/).filter(Boolean).slice(-3);
  const lang = [...words].reverse().map((w) => LANGS[w]).find(Boolean) ?? null;
  return { lang, forced: words.includes('forced'), sdh: words.includes('sdh') || words.includes('cc') };
}

export function parse(relPath) {
  const parts = relPath.split('/').filter(Boolean);
  const file = parts.at(-1);
  const stem = file.slice(0, file.length - extension(file).length - 1);
  const dirs = parts.slice(0, -1).reverse().filter((d) => !/^(subs?|subtitles?|undertekster)$/i.test(d));
  const kind = kindOf(file);
  const sub = kind === 'subtitle' ? subtitleInfo(stem) : {};
  const resolution = /\b(2160|1080|720|576|480)[pi]\b/i.exec(relPath)?.[0].toLowerCase() ?? null;
  const base = { kind, resolution, ...sub };

  for (const segment of [stem, ...dirs]) {
    const ep = episodeOf(segment);
    if (!ep) continue;
    let named = titleAndYear(ep.before);
    if (!named.title) {
      const parent = dirs.find((d) => d !== segment && !SEASON_DIR.test(d));
      if (parent) named = titleAndYear(parent.replace(/\bs(eason)?[ ._]?\d{1,2}\b.*$/i, ''));
    }
    return { ...base, type: 'tv', ...named, season: ep.season, episode: ep.episode, episodeEnd: ep.episodeEnd };
  }

  const seasonIndex = dirs.findIndex((d) => SEASON_DIR.test(d));
  const number = /^(?:e|ep|episode|afsnit)?[ ._-]*(\d{1,3})(?![0-9p])/i.exec(stem);
  if (seasonIndex >= 0 && number) {
    const named = titleAndYear(dirs[seasonIndex + 1] ?? '');
    const episode = Number(number[1]);
    return { ...base, type: 'tv', ...named, season: Number(SEASON_DIR.exec(dirs[seasonIndex])[1]), episode, episodeEnd: episode };
  }

  const options = [stem, ...dirs].map(titleAndYear);
  const named = options.find((o) => o.year && o.title) ?? options.find((o) => o.title) ?? { title: stem, year: null };
  return { ...base, type: 'movie', ...named, season: null, episode: null, episodeEnd: null };
}
