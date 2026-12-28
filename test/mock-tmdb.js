import http from 'node:http';
const movies = [
  { id: 772, title: 'Alene hjemme 2: Glemt i New York', original_title: 'Home Alone 2: Lost in New York', original_language: 'en', runtime: 33, release_date: '1992-11-19' },
  { id: 12230, title: '101 Dalmatinere: Hund og hund imellem', original_title: 'One Hundred and One Dalmatians', original_language: 'en', release_date: '1961-01-25' },
];
const shows = [{ id: 136315, name: 'The Bear', original_name: 'The Bear', original_language: 'en', first_air_date: '2022-06-23' }];
export const mockTmdb = () => http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const [, a, b, c, d] = url.pathname.split('/');
  const text = (url.searchParams.get('query') ?? '').toLowerCase();
  const hit = (list) => ({ results: list.filter((m) => Object.values(m).join(' ').toLowerCase().replace(/:/g, '').includes(text)) });
  const imdb = { 772: 'tt0104431', 12230: 'tt0055254', 136315: 'tt14452776' };
  let out = null;
  if (a === 'configuration') out = {};
  else if (a === 'search') out = hit(b === 'tv' ? shows : movies);
  else if (a === 'find') out = { movie_results: movies.filter((m) => imdb[m.id] === b), tv_results: [] };
  else if (c === 'season') out = { episodes: ['Beef', 'Pasta', 'Sundae', 'Honeydew', 'Pop', 'Fishes'].map((name, i) => ({ episode_number: i + 1, name, runtime: i === 5 ? 66 : 11, overview: url.searchParams.get('language').startsWith('en') ? `About ${name}` : '' })) };
  else if (a === 'movie' || a === 'tv') { const m = [...movies, ...shows].find((x) => x.id === Number(b)); out = m && { ...m, external_ids: { imdb_id: imdb[m.id] } }; }
  res.statusCode = out ? 200 : 404;
  res.end(JSON.stringify(out));
});
