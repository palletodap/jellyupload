// All the way through the HTTP API, with a local folder as the target and a mock TMDB.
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
  throw new Error('Timed out');
}

test('from upload to finished file', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-'));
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
    const res = await fetch(`${base}/api/${path}`, { method, headers: { cookie, 'x-jellymaker': '1' }, body: raw ? body : body && JSON.stringify(body) });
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
  assert.equal((await fetch(`${base}/api/setup`, { method: 'POST', body: '{"password":"secret-pw-1"}' })).status, 403);
  await call('POST', 'setup', { password: 'secret-pw-1' });
  assert.equal((await call('POST', 'setup', { password: 'stolen-pw-1' })).status, 409);
  await call('PUT', 'settings', { storage: 'local', libraries: [{ name: 'Film', type: 'movie', path: `${film}/` }, { name: 'Serier', type: 'tv', path: serier }], tmdbKey: 'topsecret' });
  assert.ok(!JSON.stringify(await call('GET', 'settings')).includes('topsecret'));
  assert.equal((await call('POST', 'test/storage', {})).status, 200);

  await t.test('movie with a localised title', async () => {
    const id = await upload('/Home.Alone.2.Lost.in.New.York.1992.1080p.mkv', 'christmas');
    const { group } = await matched(id);
    assert.equal(group.certain, true);
    await call('POST', `groups/${group.id}/approve`);
    await until(async () => (await find(id)).item.status === 'done');
    const name = 'Alene hjemme 2 - Glemt i New York (1992)';
    assert.equal(await fs.readFile(join(film, name, `${name}.mkv`), 'utf8'), 'christmas');
  });
  await t.test('episode gets season folder and name', async () => {
    const id = await upload('/The.Bear.S02E03.mkv', 'episode');
    const { group } = await matched(id);
    await call('POST', `groups/${group.id}/approve`);
    await until(async () => (await find(id)).item.status === 'done');
    assert.equal(await fs.readFile(join(serier, 'The Bear (2022) [tmdbid-136315]/Season 02/The Bear (2022) S02E03 - Sundae.mkv'), 'utf8'), 'episode');
  });
  await t.test('unknown title is chosen via IMDb, and an existing file is only overwritten on request', async () => {
    const name = '101 Dalmatinere - Hund og hund imellem (1961)';
    const dest = join(film, name, `${name}.mkv`);
    await fs.writeFile(dest, 'old');
    const id = await upload('/disc1.mkv', 'new version');
    const { group } = await until(async () => { const f = await find(id); return !f.group.searching && f; });
    assert.equal(group.match, null);
    const hits = await fetch(`${base}/api/search?type=movie&q=https://www.imdb.com/title/tt0055254/`, { headers: { cookie } }).then((r) => r.json());
    await call('PUT', `groups/${group.id}/match`, { type: 'movie', tmdb: hits[0].tmdb });
    assert.equal((await find(id)).group.existing, name);
    await call('POST', `groups/${group.id}/approve`);
    await until(async () => (await find(id)).item.status === 'conflict');
    assert.equal(await fs.readFile(dest, 'utf8'), 'old');
    await call('POST', `items/${id}/overwrite`);
    await until(async () => (await find(id)).item.status === 'done');
    assert.equal(await fs.readFile(dest, 'utf8'), 'new version');
    assert.deepEqual(await fs.readdir(join(film, '.jellymaker')), []);
  });
  await t.test('local copy is kept, can be sent again and is deleted when due', async () => {
    await call('PUT', 'settings', { keepDays: '3' });
    const id = await upload('/The.Bear.S02E04.mkv', 'kept');
    const { group } = await matched(id);
    await call('POST', `groups/${group.id}/approve`);
    const done = () => until(async () => { const { item } = await find(id); return item.status === 'done' && item; });
    const item = await done();
    const stage = join(root, 'data/stage', id);
    assert.equal(item.deleteAt, item.finished + 3 * 864e5);
    await call('DELETE', 'done');
    assert.equal(await fs.readFile(stage, 'utf8'), 'kept');

    await fs.rm(item.dest);
    await call('POST', `items/${id}/resend`);
    await done();
    assert.equal(await fs.readFile(item.dest, 'utf8'), 'kept');

    app.queue.items.get(id).finished -= 3 * 864e5;
    await until(async () => !(await find(id)).item.local);
    await until(() => fs.stat(stage).then(() => false, (e) => e.code === 'ENOENT')); // it is marked just before the file is gone
    assert.equal(await fs.readFile(item.dest, 'utf8'), 'kept');
    assert.equal((await call('POST', `items/${id}/resend`)).status, 409);
  });
  await t.test('several libraries: an existing title decides, and the user can choose', async () => {
    const kids = join(root, 'kids');
    await fs.mkdir(join(kids, '101 Dalmatinere - Hund og hund imellem (1961)'), { recursive: true });
    await fs.rm(join(film, '101 Dalmatinere - Hund og hund imellem (1961)'), { recursive: true });
    const { libraries } = await call('GET', 'settings');
    const saved = await call('PUT', 'settings', { libraries: [...libraries, { name: 'Kids', type: 'movie', path: `${kids}/` }, { name: 'Empty', type: 'tv', path: '' }] });
    assert.deepEqual(saved.libraries.map((l) => [l.name, l.type, l.path]), [['Film', 'movie', film], ['Serier', 'tv', serier], ['Kids', 'movie', kids], ['Empty', 'tv', '']]);
    assert.deepEqual(saved.libraries.slice(0, 2).map((l) => l.id), libraries.map((l) => l.id));
    assert.equal((await call('GET', 'state')).libraries.length, 3);

    const known = await upload('/101.Dalmatinere.Hund.og.hund.imellem.1961.mkv', 'in kids');
    assert.ok((await matched(known)).item.dest.startsWith(kids));
    const other = await upload('/Home.Alone.2.Lost.in.New.York.1992.720p.mkv', 'chosen');
    const { group, item } = await matched(other);
    assert.ok(item.dest.startsWith(film));
    await call('PATCH', `groups/${group.id}`, { library: saved.libraries[2].id });
    await call('POST', `groups/${group.id}/approve`);
    const done = await until(async () => { const f = await find(other); return f.item.status === 'done' && f.item; });
    assert.ok(done.dest.startsWith(kids));
    assert.equal(await fs.readFile(done.dest, 'utf8'), 'chosen');
  });
});

test('how full the library disks are', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-space-'));
  for (const d of ['film', 'serier']) await fs.mkdir(join(root, d));
  const { queue, settings } = createApp({ dataDir: join(root, 'data'), retryMs: 20 });
  t.after(async () => { await queue.close(); await fs.rm(root, { recursive: true }); });
  settings.update(settings.merge({ storage: 'local', libraries: [{ name: 'Film', type: 'movie', path: join(root, 'film') }, { name: 'Serier', type: 'tv', path: join(root, 'serier') }] }));
  queue.applySettings();
  assert.deepEqual(queue.state().server, []);
  const [disk, ...more] = await until(() => queue.server.length && queue.server);
  assert.equal(more.length, 0);
  assert.deepEqual(disk.names, ['Film', 'Serier']);
  assert.ok(disk.free > 0 && disk.used > 0);

  // On different disks, one that is missing, and a server that does not tell.
  queue.target.space = async (path) => (path.endsWith('film') ? { id: 'a', free: 1, used: 2 } : { id: 'b', free: 3, used: 4 });
  await queue.measureServer();
  assert.deepEqual(queue.server, [{ names: ['Film'], free: 1, used: 2 }, { names: ['Serier'], free: 3, used: 4 }]);
  // Shared folders on one disk in a NAS: with Btrfs both tell about the whole disk, with ZFS only about themselves.
  queue.target.space = async (path) => ({ id: path, size: 12, free: 4, used: 8 });
  await queue.measureServer();
  assert.deepEqual(queue.server, [{ names: ['Film', 'Serier'], free: 4, used: 8 }]);
  queue.target.space = async (path) => (path.endsWith('film') ? { id: 'a', size: 9, free: 4, used: 5 } : { id: 'b', size: 7, free: 4, used: 3 });
  await queue.measureServer();
  assert.deepEqual(queue.server, [{ names: ['Film', 'Serier'], free: 4, used: 8 }]);
  queue.target.space = async (path) => { if (path.endsWith('film')) throw new Error('gone'); return null; };
  await queue.measureServer();
  assert.deepEqual(queue.server, []);
});

test('what is kept on a disk, and cleaning up', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-kept-'));
  const { queue } = createApp({ dataDir: join(root, 'data'), retryMs: 1e6 });
  t.after(async () => { await queue.close(); await fs.rm(root, { recursive: true }); });
  const put = async (name) => { const path = join(queue.stage, name); await fs.mkdir(join(path, '..'), { recursive: true }); await fs.writeFile(path, 'x'.repeat(5000)); };
  for (const n of ['aaaa', 'aaaa.trickplay/0.jpg', 'bbbb', 'cccc', 'dddd', 'dddd.trickplay/0.jpg', 'rip-all-aaaa/title_t00.mkv']) await put(n);
  const item = (id, more) => queue.items.set(id, { id, group: 'g', kind: 'video', name: `${id}.mkv`, size: 5000, received: 5000, ...more });
  item('aaaa', { status: 'review', rip: 'done' });
  item('bbbb', { status: 'done', local: true, finished: Date.now(), dest: '/film/Heat (1995)/Heat (1995).mkv' });
  item('cccc', { status: 'review', rip: 'ripping', ripped: 0.5 });
  const kinds = async () => Object.fromEntries((await queue.contents('')).files.map((f) => [f.id, f.kind]));
  assert.deepEqual(await kinds(), { aaaa: 'review', bbbb: 'copy', cccc: 'review', dddd: 'left', 'rip-all-aaaa': 'ripping' });
  assert.equal((await queue.contents('')).files.find((f) => f.id === 'bbbb').name, 'Heat (1995).mkv');

  // Only what is left over goes, whatever is asked for.
  await queue.clean('', ['aaaa', 'bbbb', 'rip-all-aaaa', '../settings.json', '..']);
  assert.equal(Object.keys(await kinds()).length, 5);
  await queue.clean('', ['dddd', 'aaaa']);
  assert.deepEqual((await fs.readdir(queue.stage)).sort(), ['aaaa', 'aaaa.trickplay', 'bbbb', 'cccc', 'rip-all-aaaa']);

  // The first title of an interrupted rip is safe, and the rest of the rip is not kept because of it.
  queue.sweep(queue.stage);
  assert.ok((await kinds())['rip-all-aaaa']);
  queue.items.delete('cccc');
  assert.equal((await kinds())['rip-all-aaaa'], 'left');
  queue.sweep(queue.stage);
  assert.deepEqual((await fs.readdir(queue.stage)).sort(), ['aaaa', 'aaaa.trickplay', 'bbbb', 'cccc']);
  await assert.rejects(queue.contents('1234-5678'), /not connected/);
});

test('the page can be put on a home screen', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-home-'));
  const app = createApp({ dataDir: join(root, 'data') });
  const base = await listen(app.server);
  t.after(async () => { app.server.close(); app.server.closeAllConnections(); await app.queue.close(); await fs.rm(root, { recursive: true }); });
  const page = await (await fetch(base)).text();
  const links = [...page.matchAll(/<link [^>]*href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.includes('/icon-180.png') && links.includes('/app.webmanifest'));
  const manifest = await (await fetch(`${base}/app.webmanifest`)).json();
  assert.equal(manifest.display, 'standalone');
  // Everything is there without logging in, as phones ask for it on their own.
  for (const path of [...links, ...manifest.icons.map((i) => i.src)]) assert.equal((await fetch(base + path)).status, 200, path);
});

test('what is left from when it was called JellyUpload gets the new name', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'jellymaker-named-'));
  const [film, tv, both] = ['film', 'tv', 'both'].map((n) => join(root, n));
  const data = join(root, 'data');
  for (const d of [join(film, '.jellyupload/originals/Heat (1995)'), tv, join(both, '.jellyupload'), join(both, '.jellymaker'), join(data, 'stage')]) await fs.mkdir(d, { recursive: true });
  await fs.writeFile(join(film, '.jellyupload/originals/Heat (1995)/Heat (1995).mkv'), 'original');
  await fs.writeFile(join(film, '.jellyupload/aaaa.part'), 'half');
  const item = (id, dir) => ({ id, group: 'g', kind: 'video', name: `${id}.mkv`, size: 9, received: 9, status: 'conflict', dest: join(dir, `${id}.mkv`), part: join(dir, '.jellyupload', `${id}.part`) });
  const original = { id: 'o', name: 'Heat', path: join(film, 'Heat (1995)/Heat (1995).mkv'), kept: join(film, '.jellyupload/originals/Heat (1995)/Heat (1995).mkv'), size: 8, root: film, files: [join(film, 'Heat (1995)/Heat (1995).mp4')] };
  await fs.writeFile(join(data, 'settings.json'), JSON.stringify({ auth: null, values: { storage: 'local', libraries: [{ id: 'f', name: 'Film', type: 'movie', path: film }, { id: 't', name: 'TV', type: 'tv', path: tv }] } }));
  const write = async () => {
    await fs.writeFile(join(data, 'queue.json'), JSON.stringify({ items: [item('aaaa', film), item('bbbb', both)], groups: [{ id: 'g', name: 'Heat', type: 'movie', match: {} }] }));
    await fs.writeFile(join(data, 'reformat.json'), JSON.stringify({ jobs: [], originals: [original] }));
  };
  const open = () => createApp({ dataDir: data, retryMs: 1e6 });
  const close = async (app) => { await app.reformat.close(); await app.drives.close(); await app.queue.close(); };
  t.after(() => fs.rm(root, { recursive: true }));
  const right = async (app) => {
    await until(() => app.queue.named);
    assert.equal(app.queue.items.get('aaaa').part, join(film, '.jellymaker/aaaa.part'));
    assert.equal(app.queue.items.get('bbbb').part, join(both, '.jellyupload/bbbb.part')); // both are there, so nothing is touched
    assert.equal(await fs.readFile(app.reformat.originals[0].kept, 'utf8'), 'original');
    assert.match(app.reformat.originals[0].kept, /\.jellymaker\/originals/);
    assert.deepEqual(await fs.readdir(film), ['.jellymaker']);
    assert.deepEqual(await fs.readdir(tv), []);
    assert.equal(JSON.parse(await fs.readFile(join(data, 'queue.json'), 'utf8')).named, true);
  };
  await write();
  let app = open();
  await right(app);
  await close(app);

  // The power went when the folder had been moved, but the paths had not been saved.
  await write();
  app = open();
  await right(app);

  // No connection: nothing is changed, and it is tried again.
  const { queue } = app;
  const gone = { size: async () => { throw new Error('The SFTP connection was closed'); } };
  Object.assign(queue, { named: false });
  Object.assign(queue.settings.values, { storage: 'sftp' });
  await assert.rejects(queue.moveFolders(gone), /closed/);
  assert.equal(queue.named, false);
  // The server says no: the old name is kept, and still works.
  queue.items.get('aaaa').part = join(film, '.jellyupload/aaaa.part');
  await queue.moveFolders({ size: async (p) => (p.endsWith('.jellyupload') ? 1 : null), rename: async () => { throw Object.assign(new Error('Permission denied'), { code: 3 }); } });
  assert.equal(queue.items.get('aaaa').part, join(film, '.jellyupload/aaaa.part'));
  assert.equal(queue.named, true);

  // Those who were logged in stay so, and pages that are open still work. Logging out counts for both names.
  const base = await listen(app.server);
  const ask = async (method, path, headers, body) => { const res = await fetch(`${base}/api/${path}`, { method, headers, body: body && JSON.stringify(body) }); return { status: res.status, cookies: res.headers.getSetCookie(), ...(await res.json()) }; };
  assert.equal((await ask('POST', 'setup', {}, { password: 'hemmeligt' })).status, 403);
  const { cookies } = await ask('POST', 'setup', { 'x-jellyupload': '1' }, { password: 'hemmeligt' });
  const token = /^jellymaker=([^;]+)/.exec(cookies[0])[1];
  for (const name of ['jellymaker', 'jellyupload']) assert.equal((await ask('GET', 'session', { cookie: `a=b; ${name}=${token}` })).loggedIn, true);
  assert.equal((await ask('GET', 'session', { cookie: 'jellyupload=wrong' })).loggedIn, false);
  const out = await ask('POST', 'logout', { cookie: `jellyupload=${token}`, 'x-jellymaker': '1' });
  assert.ok(out.cookies.some((c) => c.startsWith('jellyupload=;')) && out.cookies.some((c) => c.startsWith('jellymaker=;')));
  app.server.close(); app.server.closeAllConnections();
  await close(app);
});
