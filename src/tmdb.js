import { normalize } from './parse.js';

export class Tmdb {
  constructor({ key, language = 'da-DK', originalLanguages = ['da'], base = 'https://api.themoviedb.org/3' }) {
    Object.assign(this, { key, language, originalLanguages, base });
    this.seasons = new Map();
  }

  async get(path, params = {}) {
    if (!this.key) throw new Error('TMDB-nøglen mangler under Indstillinger');
    const url = new URL(this.base + path);
    for (const [k, v] of Object.entries({ language: this.language, ...params })) if (v) url.searchParams.set(k, v);
    const headers = {};
    if (this.key.startsWith('eyJ')) headers.authorization = `Bearer ${this.key}`;
    else url.searchParams.set('api_key', this.key);
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
    if (res.status === 404) return null;
    if (res.status === 401) throw new Error('TMDB afviste API-nøglen');
    if (!res.ok) throw new Error(`TMDB svarede ${res.status}`);
    return res.json();
  }

  toMatch(r, type) {
    const original = r.original_title ?? r.original_name;
    const local = r.title ?? r.name;
    return {
      type, tmdb: r.id, original, originalLang: r.original_language ?? null,
      title: this.originalLanguages.includes(r.original_language) ? original : local,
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

  // Fritekst, IMDb-link/tt-nummer eller TMDB-link.
  async search(query, type, year) {
    const imdb = /\btt\d{6,10}\b/.exec(query)?.[0];
    if (imdb) {
      const r = await this.get(`/find/${imdb}`, { external_source: 'imdb_id' });
      return [...(r?.movie_results ?? []).map((x) => this.toMatch(x, 'movie')), ...(r?.tv_results ?? []).map((x) => this.toMatch(x, 'tv'))];
    }
    const link = /themoviedb\.org\/(movie|tv)\/(\d+)/.exec(query);
    if (link) return [await this.details(link[1], link[2])];
    if (/^\d+$/.test(query)) { // rent tal: TMDB-id først, men titler som "1917" skal også findes
      const [byId, byText] = await Promise.all([this.details(type, query).catch(() => null), this.searchText(query, type)]);
      return [...byText, ...(byId ? [byId] : [])];
    }
    return this.searchText(query, type, year);
  }

  async details(type, id) {
    const r = await this.get(`/${type}/${Number(id)}`, { append_to_response: 'external_ids' });
    if (!r) throw new Error('Titlen findes ikke på TMDB');
    return { ...this.toMatch(r, type), imdb: r.external_ids?.imdb_id || r.imdb_id || null };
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

  async season(id, season) {
    const key = `${id}/${season}`;
    if (!this.seasons.has(key)) {
      const p = this.get(`/tv/${Number(id)}/season/${Number(season)}`);
      this.seasons.set(key, p);
      p.catch(() => this.seasons.delete(key));
    }
    const data = await this.seasons.get(key);
    return (data?.episodes ?? []).map((e) => ({ number: e.episode_number, name: e.name ?? '', minutes: e.runtime ?? null }));
  }
  async episodeTitle(id, season, episode) {
    const name = (await this.season(id, season)).find((e) => e.number === episode)?.name;
    return name && !/^(episode|afsnit) \d+$/i.test(name) ? name : null;
  }
}
