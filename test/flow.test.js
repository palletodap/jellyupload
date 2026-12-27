// Hele vejen gennem HTTP-API'et med en lokal mappe som modtager og en efterlignet TMDB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/server.js';
import { mockTmdb } from './mock-tmdb.js';

const listen = async (server) => { server.listen(0, '127.0.0.1'); await once(server, 'listening'); return `http://127.0.0.1:${server.address().port}`; };
async function until(check) {
  for (let i = 0; i < 200; i++) { const v = await check(); if (v) return v; await new Promise((r) => setTimeout(r, 25)); }
  throw new Error('Ventede for længe');
}

test('fra upload til færdig fil', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellyupload-'));
  const film = join(root, 'film');
  const serier = join(root, 'serier');
  await fs.mkdir(join(film, '101 Dalmatinere - Hund og hund imellem (1961)'), { recursive: true });
  await fs.mkdir(serier);
  const tmdb = mockTmdb();
  const app = createApp({ dataDir: join(root, 'data'), tmdbBase: await listen(tmdb), retryMs: 20 });
  const base = await listen(app.server);
  t.after(async () => { app.server.close(); app.server.closeAllConnections(); tmdb.close(); tmdb.closeAllConnections(); await app.queue.close(); await fs.rm(root, { recursive: true }); });

  let cookie = '';
  const call = async (method, path, body, raw) => {
    const res = await fetch(`${base}/api/${path}`, { method, headers: { cookie, 'x-jellyupload': '1' }, body: raw ? body : body && JSON.stringify(body) });
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return { status: res.status, ...(await res.json()) };
  };
  const upload = async (path, content) => {
    const data = Buffer.from(content);
    const { id } = await call('POST', 'items', { path, size: data.length, modified: 1 });
    const half = Math.floor(data.length / 2);
    await call('PUT', `items/${id}/data?offset=0`, data.subarray(0, half), true);
    assert.equal((await call('PUT', `items/${id}/data?offset=0`, data, true)).status, 409);
    await call('PUT', `items/${id}/data?offset=${half}`, data.subarray(half), true);
    return id;
  };
  const find = async (id) => { const s = await call('GET', 'state'); const item = s.items.find((i) => i.id === id); return { item, group: s.groups.find((g) => g.id === item?.group) }; };
  const matched = (id) => until(async () => { const f = await find(id); return f.item.dest && f; });

  assert.equal((await call('GET', 'state')).status, 401);
  assert.equal((await fetch(`${base}/api/setup`, { method: 'POST', body: '{"password":"hemmelig1"}' })).status, 403);
  await call('POST', 'setup', { password: 'hemmelig1' });
  assert.equal((await call('POST', 'setup', { password: 'overtaget1' })).status, 409);
  await call('PUT', 'settings', { storage: 'local', moviesDir: `${film}/`, showsDir: serier, tmdbKey: 'topsecret' });
  assert.ok(!JSON.stringify(await call('GET', 'settings')).includes('topsecret'));
  assert.equal((await call('POST', 'test/storage', {})).status, 200);

  await t.test('film med dansk titel', async () => {
    const id = await upload('/Home.Alone.2.Lost.in.New.York.1992.1080p.mkv', 'julefilm');
    const { group } = await matched(id);
    assert.equal(group.certain, true);
    await call('POST', `groups/${group.id}/approve`);
    await until(async () => (await find(id)).item.status === 'done');
    const name = 'Alene hjemme 2 - Glemt i New York (1992)';
    assert.equal(await fs.readFile(join(film, name, `${name}.mkv`), 'utf8'), 'julefilm');
  });
  await t.test('afsnit får sæsonmappe og navn', async () => {
    const id = await upload('/The.Bear.S02E03.mkv', 'afsnit');
    const { group } = await matched(id);
    await call('POST', `groups/${group.id}/approve`);
    await until(async () => (await find(id)).item.status === 'done');
    assert.equal(await fs.readFile(join(serier, 'The Bear (2022) [tmdbid-136315]/Season 02/The Bear (2022) S02E03 - Sundae.mkv'), 'utf8'), 'afsnit');
  });
  await t.test('ukendt titel vælges via IMDb, og eksisterende fil overskrives kun efter svar', async () => {
    const name = '101 Dalmatinere - Hund og hund imellem (1961)';
    const dest = join(film, name, `${name}.mkv`);
    await fs.writeFile(dest, 'gammel');
    const id = await upload('/disc1.mkv', 'ny udgave');
    const { group } = await until(async () => { const f = await find(id); return !f.group.searching && f; });
    assert.equal(group.match, null);
    const hits = await fetch(`${base}/api/search?type=movie&q=https://www.imdb.com/title/tt0055254/`, { headers: { cookie } }).then((r) => r.json());
    await call('PUT', `groups/${group.id}/match`, { type: 'movie', tmdb: hits[0].tmdb });
    assert.equal((await find(id)).group.existing, name);
    await call('POST', `groups/${group.id}/approve`);
    await until(async () => (await find(id)).item.status === 'conflict');
    assert.equal(await fs.readFile(dest, 'utf8'), 'gammel');
    await call('POST', `items/${id}/overwrite`);
    await until(async () => (await find(id)).item.status === 'done');
    assert.equal(await fs.readFile(dest, 'utf8'), 'ny udgave');
    assert.deepEqual(await fs.readdir(join(film, '.jellyupload')), []);
  });
  await t.test('lokal kopi beholdes, kan sendes igen og slettes efter fristen', async () => {
    await call('PUT', 'settings', { keepDays: '3' });
    const id = await upload('/The.Bear.S02E04.mkv', 'gemt');
    const { group } = await matched(id);
    await call('POST', `groups/${group.id}/approve`);
    const done = () => until(async () => { const { item } = await find(id); return item.status === 'done' && item; });
    const item = await done();
    const stage = join(root, 'data/stage', id);
    assert.equal(item.deleteAt, item.finished + 3 * 864e5);
    await call('DELETE', 'done');
    assert.equal(await fs.readFile(stage, 'utf8'), 'gemt');

    await fs.rm(item.dest);
    await call('POST', `items/${id}/resend`);
    await done();
    assert.equal(await fs.readFile(item.dest, 'utf8'), 'gemt');

    app.queue.items.get(id).finished -= 3 * 864e5;
    await until(async () => !(await find(id)).item.local);
    await assert.rejects(fs.stat(stage), { code: 'ENOENT' });
    assert.equal(await fs.readFile(item.dest, 'utf8'), 'gemt');
    assert.equal((await call('POST', `items/${id}/resend`)).status, 409);
  });
});
