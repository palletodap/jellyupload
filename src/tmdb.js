import { normalize } from './parse.js';

export class Tmdb {
  constructor({ key, language = 'en-US', base = 'https://api.themoviedb.org/3' }) {
    Object.assign(this, { key, language, base });
    this.seasons = new Map();
  }

  async get(path, params = {}) {
    if (!this.key) throw new Error('The TMDB key is missing under Settings');
    const url = new URL(this.base + path);
    for (const [k, v] of Object.entries({ language: this.language, ...params })) if (v) url.searchParams.set(k, v);
    const headers = {};
    if (this.key.startsWith('eyJ')) headers.authorization = `Bearer ${this.key}`;
    else url.searchParams.set('api_key', this.key);
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
    if (res.status === 404) return null;
    if (res.status === 401) throw new Error('TMDB rejected the API key');
    if (!res.ok) throw new Error(`TMDB responded with ${res.status}`);
    return res.json();
  }

  toMatch(r, type) {
    const original = r.original_title ?? r.original_name;
    const local = r.title ?? r.name;
    return {
      type, tmdb: r.id, original, originalLang: r.original_language ?? null,
      title: local,
      year: Number((r.release_date ?? r.first_air_date ?? '').slice(0, 4)) || null,
      poster: r.poster_path ?? null,
      overview: (r.overview ?? '').slice(0, 240),
      names: [local, original],
    };
  }

  async searchText(query, type, year) {
    const params = { query, [type === 'tv' ? 'first_air_date_year' : 'year']: year };
    const found = await this.get(`/search/${type}`, params);
    return (found?.results ?? []).slice(0, 8).map((r) => this.toMatch(r, type));
  }

  // Free text, IMDb link/tt number or TMDB link.
  async search(query, type, year) {
    const imdb = /\btt\d{6,10}\b/.exec(query)?.[0];
    if (imdb) {
      const r = await this.get(`/find/${imdb}`, { external_source: 'imdb_id' });
      return [...(r?.movie_results ?? []).map((x) => this.toMatch(x, 'movie')), ...(r?.tv_results ?? []).map((x) => this.toMatch(x, 'tv'))];
    }
    const link = /themoviedb\.org\/(movie|tv)\/(\d+)/.exec(query);
    if (link) return [await this.details(link[1], link[2])];
    if (/^\d+$/.test(query)) { // a plain number can be a TMDB id, but also a title such as "1917"
      const [byId, byText] = await Promise.all([this.details(type, query).catch(() => null), this.searchText(query, type)]);
      return [...byText, ...(byId ? [byId] : [])];
    }
    return this.searchText(query, type, year);
  }

  async details(type, id) {
    const r = await this.get(`/${type}/${Number(id)}`, { append_to_response: 'external_ids' });
    if (!r) throw new Error('The title does not exist on TMDB');
    return { ...this.toMatch(r, type), imdb: r.external_ids?.imdb_id || r.imdb_id || null, minutes: r.runtime || null };
  }

  async guess({ type, title, year }) {
    let candidates = title ? await this.searchText(title, type, year) : [];
    if (!candidates.length && title && year) candidates = await this.searchText(title, type);
    const wanted = normalize(title ?? '');
    const exact = candidates.filter((c) => c.names.some((n) => n && normalize(n) === wanted));
    const hits = year ? exact.filter((c) => c.year === year) : exact;
    const certain = hits.length === 1;
    const best = hits[0] ?? candidates[0];
    return { candidates, certain, match: best ? await this.details(type, best.tmdb) : null };
  }

  // Descriptions missing in the chosen language are taken from `fallback`, the language the show was made in.
  async season(id, season, fallback) {
    const own = await this.seasonIn(id, season, this.language);
    if (!fallback || this.language.startsWith(fallback) || own.every((e) => e.overview)) return own;
    const other = await this.seasonIn(id, season, fallback).catch(() => []);
    return own.map((e) => ({ ...e, overview: e.overview || (other.find((o) => o.number === e.number)?.overview ?? '') }));
  }
  async seasonIn(id, season, language) {
    const key = `${id}/${season}/${language}`;
    if (!this.seasons.has(key)) {
      const p = this.get(`/tv/${Number(id)}/season/${Number(season)}`, { language });
      this.seasons.set(key, p);
      p.catch(() => this.seasons.delete(key));
    }
    const data = await this.seasons.get(key);
    return (data?.episodes ?? []).map((e) => ({ number: e.episode_number, name: e.name ?? '', minutes: e.runtime ?? null, overview: e.overview ?? '', still: e.still_path ?? null }));
  }
  async episodeTitle(id, season, episode) {
    const name = (await this.season(id, season)).find((e) => e.number === episode)?.name;
    return name && !/^(episode|afsnit) \d+$/i.test(name) ? name : null;
  }
}
