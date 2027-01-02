import http from 'node:http';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { readFile, stat, statfs } from 'node:fs/promises';
import { pipeline } from 'node:stream';
import { join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { execFile, spawn } from 'node:child_process';
import { mayUpload, rulesOf, signature } from './auto.js';
import { Disks } from './disks.js';
import { Idle } from './idle.js';
import { Updater } from './update.js';
import { systemInfo } from './system.js';
import { Settings } from './settings.js';
import { HttpError, Queue, jellyfin, matchLibraries } from './queue.js';
import { Drives } from './dvd.js';
import { Reformat } from './reformat.js';
import { createTarget } from './target.js';
import { Tmdb } from './tmdb.js';
import { Work } from './work.js';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const FILES = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/icon.svg': ['icon.svg', 'image/svg+xml'], '/tmdb.svg': ['tmdb.svg', 'image/svg+xml'],
  '/icon-180.png': ['icon-180.png', 'image/png'], '/icon-512.png': ['icon-512.png', 'image/png'], '/app.webmanifest': ['app.webmanifest', 'application/manifest+json'] };
// Changes when the page does, so that one that is open can tell that it is old.
const BUILD = createHash('sha256').update(['index.html', 'app.js', 'style.css'].map((f) => readFileSync(join(PUBLIC, f), 'utf8')).join('')).digest('hex').slice(0, 12);
const HEADERS = {
  'content-security-policy': "default-src 'self'; img-src 'self' https://image.tmdb.org; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-cache',
};

// What an open page asks for by itself. It does not count as using the machine.
const WATCHING = ['GET state', 'GET system', 'GET drives', 'GET disks', 'GET update', 'GET items/:id/preview'];

const LONG = 5e6; // the paths of every film in a library

async function json(req, most = 100000) {
  let text = '';
  for await (const chunk of req.setEncoding('utf8')) {
    text += chunk;
    if (text.length > most) throw new HttpError(413, 'Request too large');
  }
  try { return text ? JSON.parse(text) : {}; } catch { throw new HttpError(400, 'Invalid JSON'); }
}

export function createApp({ dataDir, tmdbBase, retryMs, makemkv, pollMs, hardware, update, disk }) {
  const settings = new Settings(join(dataDir, 'settings.json'));
  const disks = new Disks({ dataDir, ...disk });
  const queue = new Queue({ dataDir, settings, tmdbBase, retryMs, disks });
  const drives = new Drives({ dataDir, settings, queue, command: makemkv, pollMs, hardware });
  const reformat = new Reformat({ dataDir, settings, queue });
  const updater = new Updater({ dataDir, ...update, busy: () => (drives.ripping ? 'Wait until the disc has been ripped'
    : queue.receiving.size ? 'Wait until the files from your browser have been received' : reformat.working ? reformat.discs.size ? 'Wait until the title from the disc has been converted' : 'Wait until the films that are being made playable are done. If more are waiting, press Pause first' : null) });
  const work = new Work({ queue, drives, reformat });
  const idle = new Idle({ settings, queue, drives, updater, reformat });

  async function withTarget(draft, work) {
    const target = createTarget(draft);
    try { return await work(target); } finally { target.close(); }
  }
  const tests = {
    async storage(draft) {
      return withTarget(draft, async (target) => {
        await target.home();
        const dirs = [...new Set(draft.libraries.map((l) => l.path).filter(Boolean))];
        for (const dir of dirs) {
          try { await target.list(dir); } catch (e) { throw new Error(`Cannot read ${dir}: ${e.message}`); }
          try { await target.mkdirp(posix.join(dir, '.jellymaker')); } catch (e) { throw new Error(`Cannot write to ${dir}: ${e.message}`); }
        }
        return dirs.length ? 'The connection works and the folders are writable' : 'The connection works. Now choose the folders under Libraries';
      });
    },
    async tmdb(draft) {
      await new Tmdb({ key: draft.tmdbKey, language: draft.language, ...(tmdbBase && { base: tmdbBase }) }).get('/configuration');
      return 'The TMDB key works';
    },
    async dvd(draft) { return drives.test(draft); },
    async jellyfin(draft) {
      const info = await (await jellyfin(draft, '/System/Info')).json();
      // Tells which libraries will be scanned, since the names and folders may differ.
      const folders = await (await jellyfin(draft, '/Library/VirtualFolders')).json();
      const text = draft.libraries.filter((l) => l.path).map((l) => { const names = matchLibraries(folders, l).map((f) => f.Name); return `${l.name}: ${names.length ? `scans ${names.join(' and ')}` : 'not found, so all libraries are scanned'}`; });
      return [`Connected to ${info.ServerName ?? 'Jellyfin'} ${info.Version ?? ''}`.trim(), ...text].join('. ');
    },
  };

  // Converts from `at` onwards to a format the browser can play. ffmpeg waits while the browser has enough, and stops with it.
  function clip(id, at, res) {
    const item = queue.item(id);
    if (item.received !== item.size || (item.status === 'done' && !item.local)) throw new HttpError(409, 'The file is not ready to play');
    const args = ['-v', 'error', '-ss', String(Math.max(0, Math.trunc(at) || 0)), '-i', queue.stagePath(item), '-map', '0:v:0', '-map', '0:a:0?', '-sn',
      '-vf', 'yadif=deint=interlaced,scale=640:-2,format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-c:a', 'aac', '-ac', '2',
      '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-f', 'mp4', 'pipe:1'];
    const child = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'inherit'] });
    child.on('error', () => { if (!res.headersSent) res.statusCode = 501; res.end(); });
    child.on('spawn', () => { res.setHeader('content-type', 'video/mp4'); child.stdout.pipe(res); });
    idle.playing++;
    res.on('close', () => { idle.playing--; idle.used(); child.kill('SIGKILL'); });
    return res;
  }

  // The length of the video, and the number of files with timeline images made so far.
  async function preview(id) {
    const item = queue.item(id);
    const seconds = item.seconds || await new Promise((resolve) => {
      execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', queue.stagePath(item)], { timeout: 20000 }, (e, out) => resolve(Math.round(Number(out)) || null));
    });
    return { seconds, tiles: item.tiles || 0, making: queue.needsTiles(item) };
  }
  const tiles = (id, n, res) => sendJpeg(join(queue.tilesPath(queue.item(id)), `${Math.trunc(n) || 0}.jpg`), res);
  async function sendJpeg(path, res, type = 'image/jpeg') {
    const body = await readFile(path).catch(() => { throw new HttpError(404, 'Not found'); });
    res.setHeader('content-type', type);
    res.end(body);
    return res;
  }

  // The pictures come from Jellyfin through here, so that the page only has to reach this machine.
  async function poster(id, res) {
    if (!/^[0-9a-f-]{32,36}$/i.test(id ?? '')) throw new HttpError(404, 'Not found');
    const picture = await jellyfin(settings.values, `/Items/${id}/Images/Primary?maxWidth=120&quality=85&format=Jpg`).catch(() => { throw new HttpError(404, 'Not found'); });
    res.setHeader('content-type', 'image/jpeg');
    res.setHeader('cache-control', 'private, max-age=604800');
    res.end(Buffer.from(await picture.arrayBuffer()));
    return res;
  }

  // The browser asks for parts of a video to be able to jump in it.
  async function sendVideo(path, req, res) {
    const { size } = await stat(path).catch(() => { throw new HttpError(404, 'Not found'); });
    const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '') ?? [];
    const start = Number(from ?? 0);
    const end = Math.min(to ? Number(to) : size - 1, size - 1);
    if (start > end) throw new HttpError(416, 'Outside the file');
    res.statusCode = from === undefined ? 200 : 206;
    if (from !== undefined) res.setHeader('content-range', `bytes ${start}-${end}/${size}`);
    res.setHeader('accept-ranges', 'bytes');
    res.setHeader('content-type', 'video/mp4');
    res.setHeader('content-length', end - start + 1);
    pipeline(createReadStream(path, { start, end }), res, () => {});
    return res;
  }

  // Those who were logged in when the program was called JellyUpload stay so, and a page that was open then still works.
  const NO_OLD = 'jellyupload=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0';
  const login = (req, res) => {
    const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    res.setHeader('set-cookie', [`jellymaker=${settings.issueToken()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000${secure}`, NO_OLD]);
  };
  const authed = (req) => [...(req.headers.cookie ?? '').matchAll(/(?:^|;\s*)jelly(?:maker|upload)=([^;]+)/g)].some(([, token]) => settings.validToken(token));

  async function api(req, res, url) {
    const [, , area, id, action] = url.pathname.split('/');
    const route = `${req.method} ${area}${id ? '/:id' : ''}${action ? `/${action}` : ''}`;
    // Another site cannot set this header without CORS permission, which is never granted.
    if (req.method !== 'GET' && (req.headers['x-jellymaker'] ?? req.headers['x-jellyupload']) !== '1') throw new HttpError(403, 'Rejected');

    if (route === 'GET session') return { setup: !settings.auth, loggedIn: authed(req) };
    if (route === 'POST setup') {
      const { password } = await json(req);
      if (settings.auth) throw new HttpError(409, 'The password has already been set');
      settings.setPassword(password);
      return login(req, res);
    }
    if (route === 'POST login') {
      const { password } = await json(req);
      if (!settings.checkPassword(password)) { await sleep(1000); throw new HttpError(401, 'Wrong password'); }
      return login(req, res);
    }
    if (!authed(req)) throw new HttpError(401, 'Log in first');

    if (!WATCHING.includes(route)) idle.used();
    switch (route) {
      case 'POST logout': res.setHeader('set-cookie', ['jellymaker=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0', NO_OLD]); return;
      case 'GET state': return { ...queue.state(), build: BUILD, reformat: reformat.state(), work: work.state(), drives: drives.state(), power: idle.state(), auto: { way: settings.values.discWay, format: settings.values.ripFormat, careful: settings.values.hardSubs === 'ask', rip: settings.values.autoRip === 'on', upload: settings.values.autoUpload === 'on', accepted: mayUpload(settings.values), rules: rulesOf(settings.values) } };
      case 'GET search': return queue.tmdb.search((url.searchParams.get('q') ?? '').trim(), url.searchParams.get('type') === 'tv' ? 'tv' : 'movie', url.searchParams.get('year'));
      case 'POST scan': return queue.scanNow();
      case 'POST seek': return queue.seekAgain();
      case 'POST items': { const { id: itemId, received, status } = await queue.add(await json(req)); return { id: itemId, received, status }; }
      case 'GET items/:id': return { received: queue.item(id).received };
      case 'PUT items/:id/data': return { received: (await queue.receive(id, Number(url.searchParams.get('offset')), req)).received };
      case 'GET items/:id/preview': return preview(id);
      case 'GET items/:id/tiles': return tiles(id, Number(url.searchParams.get('n')), res);
      case 'GET items/:id/clip': return clip(id, Number(url.searchParams.get('at')), res);
      case 'GET groups/:id/season': { const { match } = queue.group(id); return match?.tmdb && match.type === 'tv' ? queue.tmdb.season(match.tmdb, url.searchParams.get('n'), match.originalLang) : []; }
      case 'PATCH items/:id': return queue.editItem(id, await json(req));
      case 'DELETE items/:id': return queue.remove(id);
      case 'POST items/:id/retry': return queue.retry(id, false);
      case 'POST items/:id/resend': return queue.resend(id);
      case 'POST items/:id/overwrite': return queue.retry(id, true);
      case 'PUT groups/:id/match': return queue.setMatch(id, await json(req));
      case 'PATCH groups/:id': return queue.editGroup(id, await json(req));
      case 'POST groups/:id/rip': return drives.start(id, await json(req));
      case 'POST groups/:id/titles': return drives.addTitle(id, (await json(req)).title);
      case 'GET groups/:id/details': return { text: queue.group(id).details ?? '' };
      case 'GET groups/:id/menus': return JSON.parse(await readFile(join(queue.menus, queue.group(id).id, 'menus.json'), 'utf8').catch(() => '[]'));
      case 'GET groups/:id/menu': return sendJpeg(join(queue.menus, queue.group(id).id, `${Math.trunc(Number(url.searchParams.get('n'))) || 0}.jpg`), res);
      case 'GET groups/:id/menu-button': return sendJpeg(join(queue.menus, queue.group(id).id, `${Math.trunc(Number(url.searchParams.get('n'))) || 0}-${Math.trunc(Number(url.searchParams.get('b'))) || 0}.png`), res, 'image/png');
      case 'GET groups/:id/menu-video': return sendVideo(join(queue.menus, queue.group(id).id, `${Math.trunc(Number(url.searchParams.get('n'))) || 0}.mp4`), req, res);
      case 'POST groups/:id/stop': return queue.stopRip(id);
      case 'GET reformat': return reformat.list(url.searchParams.get('path'));
      case 'POST reformat': return reformat.add(await json(req, LONG));
      case 'DELETE reformat/:id': return reformat.drop(id);
      case 'POST reformat/:id': {
        const body = await json(req, LONG);
        if (id === 'twins') return reformat.twins();
        if (id === 'simplify') return reformat.simplify(body.paths);
        if (id === 'expand') return reformat.expand(body.paths);
        if (id === 'pause') return reformat.pause(body.on);
        if (id === 'clear') return reformat.clear(body.sent ? ['sent'] : ['sent', 'failed']);
        if (id === 'stop') return reformat.clear(['waiting', 'fetched']);
        if (id === 'send') return reformat.approve(body.id);
        if (id === 'change') return reformat.change(body);
        if (id === 'replace') return reformat.replace(body.id);
        if (id === 'restore') return reformat.restore(body.id);
        if (id === 'delete-originals') return reformat.deleteOriginals(body.ids);
        if (id === 'retry') return reformat.retry(body.id);
        if (id === 'reread') return reformat.reread(body.id);
        if (id === 'hard') return reformat.correct(body.id, body.changes);
        break;
      }
      case 'GET reformat/:id': {
        const [job, n, sub] = ['job', 'n', 'sub'].map((k) => url.searchParams.get(k));
        if (id === 'poster') return poster(url.searchParams.get('id'), res);
        if (id === 'overview') return reformat.overview(url.searchParams.get('path'), url.searchParams.has('fresh'));
        if (id === 'originals') return reformat.listOriginals();
        if (id === 'details') return reformat.details(job);
        if (id === 'video') return sendVideo(reformat.video(job), req, res);
        if (id === 'compare') return sendVideo(reformat.clip(job, Number(n)), req, res);
        if (id === 'texts') return reformat.texts(job);
        if (id === 'picture') {
          const image = await reformat.picture(job, Number(sub), Number(n));
          if (!image) throw new HttpError(404, 'Not found');
          res.setHeader('content-type', 'image/png');
          res.end(image);
          return res;
        }
        if (id !== 'subtitles') break;
        const text = await reformat.track(job, Math.trunc(Number(n)) || 0);
        res.setHeader('content-type', 'text/vtt; charset=utf-8');
        res.end(text);
        return res;
      }
      case 'GET system': return systemInfo({ stage: queue.stage, copies: [...queue.items.values()].filter((i) => i.status === 'done' && i.local && !i.disk).flatMap((i) => [queue.stagePath(i), queue.tilesPath(i)]) });
      case 'GET update': return updater.state(url.searchParams.has('check'));
      case 'POST update': return updater.request('update');
      case 'POST restart': return updater.request('restart');
      case 'POST poweroff': return idle.turnOff();
      case 'POST awake': return; // asking is enough
      case 'GET drives': return drives.list();
      case 'POST drives/:id/rescan': return drives.get(id).rescan(true);
      case 'POST drives/:id/eject': return drives.get(id).eject();
      case 'POST groups/:id/approve': return queue.approve(id);
      case 'DELETE groups/:id': return queue.removeGroup(id);
      case 'DELETE done': return queue.clearDone();
      case 'GET settings': return settings.visible();
      case 'PUT settings': settings.update(settings.merge(await json(req))); queue.applySettings(); return settings.visible();
      case 'PUT auto': {
        const { rip, upload, rules } = await json(req);
        // What is accepted must be what was shown.
        if (rip && signature(rules ?? {}) !== signature(settings.values)) throw new HttpError(409, 'The language settings have just been changed. Look at them again');
        settings.update(settings.merge({ autoRip: rip ? 'on' : 'off', autoUpload: rip && upload ? 'on' : 'off', ...(rip && { autoRules: signature(settings.values) }) }));
        return;
      }
      case 'GET disks': {
        const own = await statfs(queue.stage);
        const files = (d) => [...queue.items.values()].filter((i) => (i.disk ?? '') === d && (i.local || !['pending', 'failed'].includes(i.rip) && i.status !== 'done')).length;
        const list = (await disks.list()).map((d) => ({ ...d, files: files(d.id) }));
        const { disk: chosen, diskName: name } = settings.values;
        return { chosen, name, own: { free: own.bavail * own.bsize, size: own.blocks * own.bsize, files: files(''), model: await disks.own() }, disks: list };
      }
      case 'POST disks/:id/use': return queue.useDisk(id === 'own' ? '' : id);
      case 'POST disks/:id/look': await queue.mayFormat(id); return disks.look(id);
      case 'POST disks/:id/format': {
        const { print, confirm } = await json(req);
        return queue.formatDisk(id, String(print), confirm);
      }
      case 'GET disks/:id/contents': return queue.contents(id === 'own' ? '' : id);
      case 'POST disks/:id/clean': {
        const { ids } = await json(req);
        return queue.clean(id === 'own' ? '' : id, Array.isArray(ids) ? ids : []);
      }
      case 'POST disks/:id/release': return queue.releaseDisk(id);
      case 'DELETE discs/:id': return queue.discs.drop((d) => d.id === id);
      case 'POST password': {
        const { current, password } = await json(req);
        if (!settings.checkPassword(current)) throw new HttpError(403, 'The current password is wrong');
        settings.setPassword(password);
        return login(req, res);
      }
      case 'POST test/:id': {
        if (!Object.hasOwn(tests, id)) break;
        return { message: await tests[id](settings.merge(await json(req))) };
      }
      case 'POST browse': {
        const { path, settings: draft } = await json(req);
        return withTarget(settings.merge(draft), async (target) => {
          const at = path || (await target.home());
          return { path: at, dirs: (await target.list(at)).filter((n) => !n.startsWith('.')).sort((a, b) => a.localeCompare(b)) };
        });
      }
    }
    throw new HttpError(404, 'Unknown address');
  }

  const server = http.createServer(async (req, res) => {
    for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        const result = await api(req, res, url);
        if (result === res) return;
        const body = JSON.stringify(result ?? { ok: true });
        res.setHeader('content-type', 'application/json');
        return res.end(body);
      }
      const file = FILES[url.pathname];
      if (!file || req.method !== 'GET') throw new HttpError(404, 'Not found');
      const body = await readFile(join(PUBLIC, file[0]));
      res.setHeader('content-type', `${file[1]}; charset=utf-8`);
      res.end(body);
    } catch (e) {
      if (res.destroyed || res.headersSent) return;
      res.statusCode = e.status ?? 502;
      res.setHeader('content-type', 'application/json');
      if (!req.complete) res.setHeader('connection', 'close');
      res.end(JSON.stringify({ error: e.message }));
    }
  });
  server.requestTimeout = 0; // large chunks over slow wifi
  return { server, queue, settings, drives, idle, reformat };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 8080;
  const app = createApp({ dataDir: process.env.DATA_DIR || 'data' });
  app.server.listen(port, () => console.log(`JellyMaker is running at http://localhost:${port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      app.server.close();
      app.server.closeAllConnections();
      await app.drives.close();
      await app.reformat.close();
      await app.queue.close();
      process.exit(0);
    });
  }
}
