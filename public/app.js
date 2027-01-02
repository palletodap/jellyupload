const $ = (id) => document.getElementById(id);
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'icon') el.append(icon(v));
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
// Built-in icons; the paths never come from outside.
const ICONS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5',  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', gear: 'M4 7h9m4 0h3M4 17h3m4 0h9M15 4.5v5M9 14.5v5',
  upload: 'M12 16V4m-5 5 5-5 5 5M4 20h16', disc: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', close: 'M6 6l12 12M18 6 6 18',
  play: 'M8 5l11 7-11 7z', trash: 'M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13', film: 'M4 5h16v14H4zM8 5v14m8-14v14M4 12h16', folder: 'M3 6h6l2 2h10v11H3z', back: 'M15 5l-7 7 7 7', forward: 'M9 5l7 7-7 7',
  back10: 'M8.2 5A8.5 8.5 0 1 1 4 9.6M8.8 1.8 7.6 5.3l3.5 1.2M9.2 10.6l1.4-1v5.6M14.3 9.6c-1 0-1.5 1.1-1.5 2.8s.5 2.8 1.5 2.8 1.5-1.1 1.5-2.8-.5-2.8-1.5-2.8z', ahead10: 'M15.8 5A8.5 8.5 0 1 0 20 9.6M15.2 1.8l1.2 3.5-3.5 1.2M9.2 10.6l1.4-1v5.6M14.3 9.6c-1 0-1.5 1.1-1.5 2.8s.5 2.8 1.5 2.8 1.5-1.1 1.5-2.8-.5-2.8-1.5-2.8z',
  pause: 'M8 5v14M16 5v14', start: 'M6 5v14M19 5 9 12l10 7z', end: 'M18 5v14M5 5l10 7-10 7z', ahead: 'M4 6l8 6-8 6zM12 6l8 6-8 6z',
  eject: 'M5 14l7-9 7 9zM5 19h14', check: 'M5 12.5l5 5L19 7', warn: 'M12 4 2.5 20h19zM12 10v4.5M12 17.3h.01', bolt: 'M13 3 5 14h6l-1 7 8-11h-6z', moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z', sound: 'M4 9.5v5h4l5 4v-13l-5 4zM16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11', text: 'M4 5h16v12h-9l-5 4v-4H4zM8 9.5h8M8 13h5',
  scratched: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM3.5 3.5l17 17', wipe: 'M4 14c3-6 6 2 9-4s5-3 7-5M4 20c3-6 6 2 9-4s5-3 7-5', loop: 'M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5',
  system: 'M3 4h18v12H3zM8 20h8M12 16v4', update: 'M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6', link: 'M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', server: 'M4 4h16v7H4zm0 9h16v7H4zM8 7.5h.01M8 16.5h.01', tag: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4v5l3 2', lock: 'M6 11h12v9H6zm2 0V8a4 4 0 0 1 8 0v3',
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}
for (const el of document.querySelectorAll('[data-icon]')) el.prepend(icon(el.dataset.icon));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bytes = (n) => (n >= 1e12 ? `${(n / 1e12).toFixed(2)} TB` : n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.ceil(n / 1e3)} kB`);

async function api(method, path, body, raw, signal) {
  const res = await fetch(`/api/${path}`, {
    method, headers: { 'x-jellymaker': '1', ...(body && !raw && { 'content-type': 'application/json' }) },
    body: raw ? body : body && JSON.stringify(body), signal,
  });
  const data = await res.json().catch(() => ({ error: `The server responded with ${res.status}` }));
  if (res.ok) return data;
  if (res.status === 401 && path !== 'login') showAuth(false);
  throw Object.assign(new Error(data.error), { status: res.status });
}
let noticeTimer;
function notice(text, { sticky } = {}) {
  clearTimeout(noticeTimer);
  $('notice').textContent = text ?? '';
  $('notice').hidden = !text;
  // Above an open window too, where the browser can.
  if ($('notice').matches(':popover-open')) $('notice').hidePopover();
  if (text) $('notice').showPopover?.();
  if (text && !sticky) noticeTimer = setTimeout(() => notice(), 7000);
}
async function act(work) {
  try { await work(); await poll(); } catch (e) { notice(e.message); }
}

// --- Views ---
let view = null;
const PAGES = ['home', 'add', 'library', 'settings'];
function show(name) {
  if (view !== name) scrollTo(0, 0);
  view = name;
  for (const id of ['auth', ...PAGES]) $(id).hidden = id !== name;
  $('side').hidden = name === 'auth';
  for (const id of PAGES) $(`nav-${id}`).toggleAttribute('aria-current', id === name);
}
function showAuth(setup) {
  if (view === 'auth') return;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  show('auth');
  const input = h('input', { type: 'password', id: 'password', required: true, 'aria-label': 'Password', placeholder: setup ? 'At least 8 characters' : 'Password', minLength: setup ? 8 : 1, autocomplete: setup ? 'new-password' : 'current-password' });
  $('auth').replaceChildren(h('div', { className: 'panel login' },
    h('img', { src: '/icon.svg', alt: '', width: 56, height: 56 }),
    h('h2', {}, setup ? 'Welcome to JellyMaker' : 'JellyMaker'),
    setup && h('p', { className: 'soft' }, 'Choose a password for this site.'),
    h('form', { onsubmit: async (e) => {
      e.preventDefault();
      try {
        await api('POST', setup ? 'setup' : 'login', { password: input.value });
        if (setup) await api('PUT', 'settings', browserLanguage());
        await start();
      } catch (err) { notice(err.message); }
    } }, input, h('button', { className: 'primary' }, setup ? 'Continue' : 'Log in'))));
  input.focus();
}
const stopVideos = () => { for (const v of $('dialog-body').querySelectorAll('video')) { v.removeAttribute('src'); v.load(); } }; // stops the download at once
function openDialog(title, ...content) {
  listing = null;
  stopVideos();
  $('dialog-title').textContent = title;
  $('dialog-body').replaceChildren(...content.filter(Boolean));
  if (!$('dialog').open) $('dialog').showModal();
}
const closeDialog = () => $('dialog').close();
$('dialog-close').onclick = closeDialog;
$('dialog').addEventListener('close', () => {
  if ($('dialog').open) return; // the browser tells it late, and something else may have been opened meanwhile
  listing = null;
  stopVideos();
  $('dialog-body').replaceChildren();
});
$('dialog').addEventListener('click', (e) => { if (e.target === $('dialog')) closeDialog(); });

// --- Upload from the browser ---
const IDLE = 'The name, year and episode are found for you.';
// How far the browser is with sending its files here. Also shown on the front page, where you end up after adding them.
function tell(text) {
  $('local').textContent = text;
  $('receiving').textContent = text;
  $('receiving').hidden = text === IDLE;
}
tell(IDLE);
const CHUNK = 8 * 1024 * 1024;
const WANTED = /\.(mkv|mp4|m4v|avi|mov|ts|m2ts|wmv|webm|mpe?g|srt|ass|ssa|sub|idx|vtt|sup)$/i;
const local = [];
let running = false;

async function fromEntry(entry, out) {
  if (entry.isFile) {
    const file = await new Promise((ok, no) => entry.file(ok, no));
    out.push({ file, path: entry.fullPath });
  } else {
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise((ok, no) => reader.readEntries(ok, no));
      if (!batch.length) break;
      for (const child of batch) await fromEntry(child, out);
    }
  }
}
async function addFiles(list) {
  const wanted = list.filter(({ file }) => WANTED.test(file.name) && !/(^|[^a-z])sample([^a-z]|$)/i.test(file.name));
  if (!wanted.length) return notice('No video or subtitle files found');
  wanted.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
  for (const { file, path } of wanted) {
    try {
      const item = await api('POST', 'items', { path, size: file.size, modified: file.lastModified });
      if (item.received < file.size && !local.some((l) => l.id === item.id)) local.push({ id: item.id, file, offset: item.received });
      if ($('files').open) $('files').close();
      if (view === 'add') show('home'); // where they are checked
    } catch (e) { notice(`${file.name}: ${e.message}`); }
  }
  poll();
  pump();
}
async function pump() {
  if (running) return;
  running = true;
  while (local.length) {
    const job = local[0];
    let fails = 0;
    while (job.offset < job.file.size) {
      try {
        const start = performance.now();
        const { received } = await api('PUT', `items/${job.id}/data?offset=${job.offset}`, job.file.slice(job.offset, job.offset + CHUNK), true);
        const speed = (received - job.offset) / ((performance.now() - start) / 1000);
        job.offset = received;
        fails = 0;
        const left = local.reduce((sum, l) => sum + l.file.size - l.offset, 0);
        tell(`Receiving ${job.file.name}, ${Math.floor(received / job.file.size * 100)}%. ${bytes(left)} left at ${bytes(speed)}/s. Keep this page open.`);
      } catch (e) {
        if ([404, 413].includes(e.status)) break; // removed from the queue
        if (e.name === 'NotFoundError' || e.name === 'NotReadableError' || ++fails > 8 && !e.status) {
          try { await job.file.slice(0, 1).arrayBuffer(); } catch { notice(`${job.file.name} can no longer be read. Add it again.`); break; }
        }
        tell('Lost connection to JellyMaker. Retrying ...');
        await sleep(Math.min(15000, 500 * 2 ** Math.min(fails, 5)));
        try { job.offset = (await api('GET', `items/${job.id}`)).received; } catch (err) { if (err.status === 404) break; }
      }
    }
    local.shift();
  }
  tell(IDLE);
  running = false;
  poll();
}
window.addEventListener('beforeunload', (e) => { if (local.length) e.preventDefault(); });
window.addEventListener('dragover', (e) => { e.preventDefault(); $('drop').classList.add('over'); $('add').classList.add('over'); });
const dragEnd = () => { $('drop').classList.remove('over'); $('add').classList.remove('over'); };
window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) dragEnd(); });
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragEnd();
  if (!['home', 'add'].includes(view) || document.querySelector('dialog[open]:not(#files)')) return;
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  const out = [];
  try { for (const entry of entries) await fromEntry(entry, out); } catch (err) { notice(`Could not read the folder: ${err.message}`); }
  addFiles(out);
});
$('add-files').onclick = () => $('files').showModal();
$('files-close').onclick = () => $('files').close();
$('files').addEventListener('click', (e) => { if (e.target === $('files')) $('files').close(); });
for (const id of ['pick-files', 'pick-folder']) {
  $(id).addEventListener('change', (e) => {
    addFiles([...e.target.files].map((file) => ({ file, path: `/${file.webkitRelativePath || file.name}` })));
    e.target.value = '';
  });
}

// --- Review ---
let state = { groups: [], items: [], libraries: [], drives: [] };
let card = null; // the disc or the files that are open for a closer look: { id, el, signature }
const doubles = new Set(); // rows where the "To" episode field is shown
const base = (path) => path.split('/').at(-1);
const parent = (path) => path.split('/').slice(0, -1);
const tail = (parts, n) => parts.slice(-n).join(' / ');
const poster = (path, title) => (path
  ? h('img', { className: 'poster', src: `https://image.tmdb.org/t/p/w342${path}`, alt: `Poster: ${title}`, loading: 'lazy' })
  : h('div', { className: 'poster', icon: 'film' }));

function openFinder(group, after = () => {}) {
  let type = group.type;
  let query = group.title ?? '';
  const results = h('div', {});
  const choose = async (choice) => {
    try { await api('PUT', `groups/${group.id}/match`, choice); closeDialog(); await poll(); after(); } catch (e) { notice(e.message); }
  };
  const list = (hits, searched) => results.replaceChildren(hits.length
    ? h('div', { className: 'hits' }, hits.map((m) => h('button', { type: 'button', className: 'hit', title: m.overview, onclick: () => choose({ type: m.type, tmdb: m.tmdb }) },
      poster(m.poster, m.title), h('div', {}, m.title), h('div', { className: 'soft' }, [m.year, m.type === 'tv' ? 'Show' : 'Movie'].filter(Boolean).join(', ')))))
    : h('p', { className: 'soft' }, searched ? 'No results. Try a shorter title, the original title or an IMDb link.' : 'Search by title, or paste a link from IMDb or TMDB.'));
  const kind = h('select', { id: 'find-type', 'aria-label': 'Type', onchange: () => { type = kind.value; } }, h('option', { value: 'movie' }, 'Movie'), h('option', { value: 'tv' }, 'Show'));
  kind.value = type;
  const input = h('input', { id: 'find-query', 'aria-label': 'Title, IMDb link or TMDB link', placeholder: 'Title, IMDb link or TMDB link', required: true, value: query, oninput: () => { query = input.value; } });
  list(group.candidates, false);
  openDialog('Find title',
    h('form', { className: 'search', onsubmit: async (e) => {
      e.preventDefault();
      try { list(await api('GET', `search?type=${type}&q=${encodeURIComponent(query)}`), true); } catch (err) { notice(err.message); }
    } }, input, kind, h('button', { className: 'primary' }, 'Search')),
    results,
    h('details', {}, h('summary', {}, 'Enter the title yourself'),
      h('form', { className: 'search', onsubmit: (e) => { e.preventDefault(); const d = new FormData(e.target); choose({ type, title: d.get('title'), year: d.get('year') }); } },
        h('input', { name: 'title', id: 'manual-title', 'aria-label': 'Title', placeholder: 'Title', required: true, value: query }),
        h('input', { name: 'year', id: 'manual-year', 'aria-label': 'Year', placeholder: 'Year', inputMode: 'numeric', pattern: '\\d{4}', value: group.year ?? '' }),
        h('button', {}, 'Use'))));
  input.select();
}

const minutes = (seconds) => `${Math.round(seconds / 60)} min`;
const seasons = new Map();
let menuFields = null; // draws what can be chosen in the window with the disc menu
// Episodes from TMDB, fetched once per show and season.
function episodesOf(group, season) {
  if (group.type !== 'tv' || !group.match?.tmdb || season === null) return [];
  const key = `${group.match.tmdb}/${season}`;
  if (!seasons.has(key)) {
    seasons.set(key, []);
    api('GET', `groups/${group.id}/season?n=${season}`).then((list) => {
      seasons.set(key, list);
      const now = state.groups.find((g) => g.id === group.id);
      if (now && card?.id === group.id) renderCard(now);
      menuFields?.();
    }, () => setTimeout(() => seasons.delete(key), 10000));
  }
  return seasons.get(key);
}
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
async function openClip(group, item, start = 0) {
  const url = `/api/items/${item.id}`;
  let from = 0;
  let length = item.seconds ?? 0;
  const video = h('video', { controls: true, autoplay: true });
  const play = (to) => { from = Math.max(0, length ? Math.min(to, length - 10) : to); video.src = `${url}/clip?at=${Math.trunc(from)}`; line.value = from; show(from); };
  // Short jumps stay in what the browser already has, when they can; otherwise the video is converted from there.
  const jump = (by) => {
    const to = Math.max(-from, video.currentTime + by);
    const loaded = [...Array(video.buffered.length).keys()].some((i) => to >= video.buffered.start(i) && to < video.buffered.end(i));
    if (loaded) video.currentTime = to; else play(from + to);
  };
  // The video is converted while it plays, so the player itself does not know the length. This is the timeline.
  const time = h('span', { className: 'soft' });
  const line = h('input', { type: 'range', min: 0, step: 1, value: 0, 'aria-label': 'Position' });
  const timeline = h('div', { className: 'timeline', hidden: true }, line, time);
  const skip = (name, label, onclick) => h('button', { type: 'button', className: 'icon', icon: name, title: label, 'aria-label': label, onclick });
  const last = skip('end', 'Last minute', () => play(length - 60));
  const strip = h('div', { className: 'strip', hidden: true });
  let dragging = false;
  const show = (s) => { time.textContent = `${clock(s)} / ${clock(length)}`; };
  const setLength = () => { line.max = length; timeline.hidden = last.hidden = !length; show(from + video.currentTime); };
  video.addEventListener('timeupdate', () => { if (!dragging) { line.value = from + video.currentTime; show(from + video.currentTime); } });
  line.addEventListener('input', () => { dragging = true; show(line.value); });
  line.addEventListener('change', () => { dragging = false; play(Number(line.value)); });
  video.addEventListener('error', () => { if (video.isConnected) notice('The video could not be played. Is ffmpeg installed?'); });
  const about = h('div', { className: 'plots' });
  openDialog(item.dest ? base(item.dest) : item.name, video, timeline, strip, h('div', { className: 'skips' },
    skip('start', 'From start', () => play(0)), skip('back10', '10 seconds back', () => jump(-10)), skip('ahead10', '10 seconds ahead', () => jump(10)), skip('ahead', '2 minutes ahead', () => jump(120)), last), about);
  setLength();
  play(start);
  renderPlots(about, group.id, item.id);

  // The images are made in the background after the rip, so they can turn up while the video is open.
  while (video.isConnected) {
    const info = await api('GET', `items/${item.id}/preview`).catch(() => null);
    if (!info || !video.isConnected) return;
    if (!length && info.seconds) { length = info.seconds; setLength(); }
    if (info.tiles && length) return fillStrip(strip, url, info.tiles, length, play);
    if (!info.making) return;
    await new Promise((r) => setTimeout(r, 3000));
  }
}
// All the timeline images of a video, as they are sent to Jellyfin.
async function openTiles(group, item) {
  const grid = h('div', { className: 'strip all', hidden: true });
  const text = h('p', { className: 'soft', role: 'status' }, 'Loading ...');
  openDialog(item.dest ? base(item.dest) : item.name, text, grid);
  const info = await api('GET', `items/${item.id}/preview`).catch(() => null);
  if (!grid.isConnected) return;
  if (info?.tiles && info.seconds) await fillStrip(grid, `/api/items/${item.id}`, info.tiles, info.seconds, (s) => openClip(group, item, s), 10);
  text.textContent = grid.hidden ? 'The images could not be shown' : `${grid.children.length} images, 10 seconds apart. Press one to play from there.`;
}
// One image for every half minute, or as often as asked. Each file holds 10 x 10 images, 10 seconds apart.
async function fillStrip(strip, url, files, length, play, every = 30) {
  const sheet = new Image();
  sheet.src = `${url}/tiles?n=0`;
  try { await sheet.decode(); } catch { return; }
  for (let s = 0; s < length && s < files * 1000; s += every) {
    const n = s / 10 % 100;
    const button = h('button', { type: 'button', title: clock(s), 'aria-label': `Play from ${clock(s)}`, onclick: () => play(s) }, h('span', {}, clock(s)));
    Object.assign(button.style, { aspectRatio: `${sheet.naturalWidth} / ${sheet.naturalHeight}`, backgroundImage: `url("${url}/tiles?n=${Math.floor(s / 1000)}")`, backgroundPosition: `${n % 10 / 9 * 100}% ${Math.floor(n / 10) / 9 * 100}%` });
    strip.append(button);
  }
  strip.hidden = false;
}
// Play, pause and jump in the video of a menu, for text that is only shown for a while.
function menuTimeline(video) {
  const line = h('input', { type: 'range', min: 0, max: 1, step: 0.1, value: 0, 'aria-label': 'Position' });
  const button = h('button', { type: 'button', className: 'icon', onclick: () => (video.paused ? video.play() : video.pause()) });
  const show = () => { const text = video.paused ? 'Play' : 'Pause'; button.replaceChildren(icon(text.toLowerCase())); button.title = text; button.setAttribute('aria-label', text); };
  for (const event of ['play', 'pause']) video.addEventListener(event, show);
  video.addEventListener('loadedmetadata', () => { line.max = video.duration; });
  video.addEventListener('timeupdate', () => { if (!video.seeking) line.value = video.currentTime; });
  line.oninput = () => { video.pause(); video.currentTime = Number(line.value); };
  show();
  return h('div', { className: 'timeline' }, button, line);
}
const timeLeft = (seconds) => `${seconds < 60 ? 'less than a minute' : `about ${seconds < 5400 ? minutes(seconds) : `${Math.floor(seconds / 3600)} h ${Math.round(seconds % 3600 / 60)} min`}`} left`;
const atSpeed = (speed, left) => {
  if (!speed) return speed === 0 ? '0 MB/s' : '';
  return `${bytes(speed)}/s, ${timeLeft(left / speed)}`;
};
// For the whole disc: how long, and the time on the clock when the drive needs the next one.
const discLeft = (seconds) => {
  if (seconds === null || seconds === undefined) return { left: 'Calculating time left', done: '' };
  if (seconds > 86400) return { left: 'The disc is hard to read', done: '' };
  const left = timeLeft(seconds);
  return { left: left[0].toUpperCase() + left.slice(1), done: seconds < 60 ? '' : `Done at ${new Date(Date.now() + seconds * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` };
};
// The title in the drive. The one before it may still be having its tracks sorted.
const nowRipping = (items) => { const at = items.findIndex((i) => i.rip === 'ripping' && i.phase !== 'tracks'); return at < 0 ? items.findIndex((i) => i.rip === 'ripping') : at; };
const percentOf = (item) => {
  if (item.rip !== 'ripping' || item.phase) return '';
  const speed = atSpeed(state.drives.find((d) => d.group === item.group)?.speed, item.size * (1 - item.ripped));
  return ` ${Math.floor(item.ripped * 100)}%${speed && ` at ${speed}`}`;
};
// The menus of a disc. Every button is marked with the title it plays, to compare with what the menu says.
async function openDetails(groupId) {
  let text;
  try { ({ text } = await api('GET', `groups/${groupId}/details`)); } catch (e) { notice(e.message); return; }
  if (!text) { notice('Press Read again on the drive to get the details'); return; }
  const box = h('textarea', { className: 'details', readOnly: true, value: text, 'aria-label': 'Disc details', spellcheck: false });
  openDialog('Disc details', h('p', { className: 'soft' }, 'What the disc and MakeMKV say about the titles. Copy it when you ask for help with a disc. It holds nothing about you.'), box,
    h('div', { className: 'buttons go' }, h('button', { type: 'button', className: 'primary', onclick: () => {
      box.focus();
      box.setSelectionRange(0, text.length);
      notice(document.execCommand('copy') ? 'Copied' : 'Select the text and copy it yourself'); // the newer way needs https
    } }, 'Copy')));
}
async function openMenu(groupId, start) {
  let menus;
  try { menus = await api('GET', `groups/${groupId}/menus`); } catch (e) { notice(e.message); return; }
  if (!menus.length) { notice('No menu was found on this disc'); return; }
  const [top, box, titles] = [h('div', { className: 'menu-head' }), h('div', { className: 'menus' }), h('ul', { className: 'menu-titles' })];
  openDialog('Disc menu', top, box, titles);
  const itemOf = (title) => state.items.find((i) => i.group === groupId && i.title === title);
  const named = (t) => state.groups.find((g) => g.id === groupId)?.titles?.find((x) => x.index === t)?.label ?? t + 1;
  const label = (b) => {
    if (b.title !== null) return b.inside ? `Scene in title ${named(b.title)}` : `Title ${named(b.title)}`;
    if (b.menu !== null) return `Menu ${b.menu + 1}`;
    return b.other ? 'Skipped by MakeMKV' : 'Unknown';
  };
  const episodeField = (title) => {
    const group = state.groups.find((g) => g.id === groupId);
    const item = itemOf(title);
    if (item?.extra && item.status === 'review' && (item.rip !== 'pending' || item.selected)) return extraName(item, `menu-title-${title}`);
    if (!item && notRipped(group).some((t) => t.index === title)) return ripToo(group, title, () => fields());
    if (!item) return h('span', { className: 'soft' }, state.items.some((i) => i.group === groupId && i.rip && i.rip !== 'pending') || !group ? 'Not ripped, as it was not chosen' : 'Removed from the list');
    if (item.rip === 'pending' && !item.selected) return h('span', { className: 'soft' }, 'Not chosen for ripping');
    if (group?.type !== 'tv') return h('span', { className: 'soft' }, item.rip === 'pending' ? 'Chosen for ripping' : item.status !== 'review' ? 'On its way' : item.rip === 'done' ? 'Ripped' : item.rip === 'failed' ? 'Could not be ripped' : 'Being ripped');
    if (item.status !== 'review') return h('span', { className: 'soft' }, item.dest ? base(item.dest) : '');
    const episodes = episodesOf(group, item.season);
    const change = (e) => act(() => api('PATCH', `items/${item.id}`, { episode: e.target.value, episodeEnd: e.target.value }));
    const id = `menu-title-${title}`;
    if (!episodes.length) return h('input', { id, inputMode: 'numeric', 'aria-label': `Episode for title ${named(title)}`, placeholder: 'Episode', value: item.episode ?? '', onchange: change });
    const select = h('select', { id, 'aria-label': `Episode for title ${named(title)}`, onchange: change }, h('option', { value: '' }, 'Choose episode'), episodes.map((e) => h('option', { value: e.number }, `${e.number}. ${e.name}`)));
    select.value = item.episode ?? '';
    return select;
  };
  // How long a title is, and a box to choose it with while nothing has been ripped yet.
  const titleRow = (t) => {
    const known = state.groups.find((g) => g.id === groupId)?.titles?.find((x) => x.index === t);
    const item = itemOf(t);
    const pending = item?.rip === 'pending';
    const box = pending && h('input', { type: 'checkbox', id: `menu-pick-${t}`, checked: item.selected, onchange: async (e) => { await act(() => api('PATCH', `items/${item.id}`, { selected: e.target.checked })); fields(); } });
    return h('li', {}, h(pending ? 'label' : 'span', { className: 'which', ...(pending && { htmlFor: `menu-pick-${t}` }) }, box, h('span', {}, `Title ${named(t)}`, known && h('span', { className: 'soft small' }, known.seconds < 90 ? `${known.seconds} s` : minutes(known.seconds)))), episodeField(t));
  };
  let marks = true;
  let at = 0;
  const shownTitles = () => [...new Set(menus[at].buttons.map((b) => b.title).filter((t) => t !== null))].sort((a, b) => a - b);
  // The show, the season and the episodes. The menu plays on meanwhile.
  const fields = () => {
    if (!box.isConnected) { menuFields = null; return; }
    const active = document.activeElement;
    const focus = top.contains(active) || titles.contains(active) ? active.id : null;
    if (focus && active.matches('input:not([type=checkbox])') && active.value !== active.defaultValue) return; // do not disturb typing
    const group = state.groups.find((g) => g.id === groupId);
    const open = group ? groupItems(group) : [];
    const first = open.find((i) => !i.extra && i.season !== 0 && i.season !== null && (i.rip !== 'pending' || i.selected));
    top.hidden = !group;
    if (group) top.replaceChildren(...[h('strong', { className: 'grow' }, groupName(group)),
      group.type === 'tv' && open.length > 0 && h('label', {}, 'Season', h('input', { id: 'menu-season', inputMode: 'numeric', defaultValue: first?.season ?? group.disc?.season ?? 1, onchange: async (e) => { if (Number(e.target.value) > 0) await act(() => api('PATCH', `groups/${groupId}`, { season: e.target.value })); e.target.value = e.target.defaultValue; fields(); } })),
      open.length > 0 && h('button', { type: 'button', id: 'menu-wrong', disabled: group.searching, onclick: () => openFinder(group, () => openMenu(groupId, at)) }, group.match ? 'Wrong title?' : 'Find title')].filter(Boolean));
    titles.replaceChildren(...shownTitles().map(titleRow));
    titles.hidden = !titles.children.length;
    if (focus) $(focus)?.focus();
  };
  const draw = (n) => {
    at = n;
    const menu = menus[n];
    const address = `/api/groups/${groupId}/menu`;
    const video = menu.video && h('video', { src: `${address}-video?n=${n}`, poster: `${address}?n=${n}`, muted: true, loop: true, autoplay: true, playsInline: true });
    const screen = video || (menu.picture && h('img', { src: `${address}?n=${n}`, alt: `Menu ${n + 1}` }));
    const picture = h('div', { className: `menu${screen ? '' : ' blank'}${marks ? '' : ' plain'}` }, screen,
      // What a DVD player only shows on the button that is selected. Here all of it is shown at once.
      screen && menu.buttons.map((b, i) => {
        if (!b.look) return null;
        const el = h('img', { className: 'look', src: `${address}-button?n=${n}&b=${i}`, alt: '' });
        Object.assign(el.style, { left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.width * 100}%`, height: `${b.height * 100}%` });
        return el;
      }),
      menu.buttons.map((b) => {
        const el = h('button', { type: 'button', className: b.height > 0.12 ? 'tall' : b.x + b.width > 0.75 ? 'left' : '', title: label(b), 'aria-label': label(b), onclick: () => (b.menu !== null ? draw(b.menu) : $(`menu-title-${b.title}`)?.focus()) }, h('span', {}, label(b)));
        Object.assign(el.style, { left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.width * 100}%`, height: `${b.height * 100}%` });
        return el;
      }));
    const step = (name, text, to) => h('button', { type: 'button', className: 'icon', icon: name, title: text, 'aria-label': text, disabled: !menus[to], onclick: () => draw(to) });
    box.replaceChildren(...[
      menus.length > 1 && h('div', { className: 'steps' }, step('back', 'Previous menu', n - 1), h('span', { className: 'soft' }, `Menu ${n + 1} of ${menus.length}`), step('forward', 'Next menu', n + 1)),
      picture,
      screen && h('div', { className: 'menu-tools' }, video && menuTimeline(video),
        h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: marks, onchange: (e) => { marks = e.target.checked; picture.classList.toggle('plain', !marks); } }), 'Show titles')),
      !screen && h('p', { className: 'soft' }, `${menu.protected ? 'The picture is copy protected and cannot be shown.' : 'The picture could not be read.'} The boxes show where the buttons are.`,
        menu.protected && !menu.tried && [' ', h('a', { href: 'https://github.com/palletodap/jellymaker/blob/HEAD/docs/install.md#copy-protected-discs', target: '_blank', rel: 'noreferrer' }, 'How to show it')]),
    ].filter(Boolean));
    fields();
  };
  // Start with the menu that says most about the titles.
  const count = menus.map((m) => new Set(m.buttons.map((b) => b.title).filter((t) => t !== null)).size);
  menuFields = fields;
  draw(start ?? count.indexOf(Math.max(...count)));
  titles.after(h('p', {}, h('button', { type: 'button', className: 'link', onclick: () => openDetails(groupId) }, 'Disc details')));
}
// What TMDB writes about the episodes this file could be, to compare with the video.
function renderPlots(box, groupId, itemId) {
  const group = state.groups.find((g) => g.id === groupId);
  const items = state.items.filter((i) => i.group === groupId && i.kind === 'video');
  const item = items.find((i) => i.id === itemId);
  if (!group || !item) return;
  $('dialog-title').textContent = item.dest ? base(item.dest) : item.name;
  const all = item.extra ? [] : episodesOf(group, item.season);
  const mine = (e) => e.number >= item.episode && e.number <= item.episodeEnd;
  const plot = (e, extra) => h('div', { className: 'about' }, e.still && h('img', { src: `https://image.tmdb.org/t/p/w300${e.still}`, alt: '' }),
    h('div', {}, h('p', { className: 'name' }, `${e.number}. ${e.name}`, tmdbEpisode(group, item.season, e.number)), h('p', { className: 'soft' }, e.overview || 'TMDB has no description of this episode.'), extra));
  const used = items.filter((i) => i.season === item.season && i.episode !== null && (i.rip !== 'pending' || i.selected)).map((i) => i.episode);
  const near = all.filter((e) => !mine(e) && used.length && e.number >= Math.min(...used) - 2 && e.number <= Math.max(...used) + 2);
  const locked = item.status !== 'review' || item.episodeEnd > item.episode;
  const open = box.querySelector('details')?.open;
  const choose = async (e) => {
    // A file that already has this number takes over the number of this one.
    const other = items.find((i) => i !== item && i.status === 'review' && i.season === item.season && i.episode === e.number && i.episodeEnd === e.number);
    await act(async () => {
      await api('PATCH', `items/${item.id}`, { episode: e.number, episodeEnd: e.number });
      if (other) await api('PATCH', `items/${other.id}`, { episode: item.episode, episodeEnd: item.episode });
    });
    renderPlots(box, groupId, itemId);
  };
  box.replaceChildren(...all.filter(mine).map((e) => plot(e)), ...(near.length ? [h('details', { open: open ?? true }, h('summary', {}, 'Compare with other episodes'),
    near.map((e) => plot(e, !locked && h('button', { type: 'button', onclick: () => choose(e) }, 'It is this one'))))] : []));
}

const names = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'code' });
const langName = (code) => { try { return code ? names.of(code) : 'unknown language'; } catch { return code; } };
const channels = (n) => ({ 1: ' mono', 2: ' stereo', 6: ' 5.1', 8: ' 7.1' }[n] ?? '');
const trackName = (t) => `${langName(t.lang)}${channels(t.channels)}${t.commentary ? ' commentary' : ''}${t.forced ? ' forced' : ''}`;
function trackText({ audio, subs }) {
  const line = (list) => list.map((t) => `${trackName(t)}${t.on ? ' (default)' : ''}`).join(', ') || 'none';
  return `Audio: ${line(audio)}. Subtitles: ${line(subs)}.`;
}
const external = (text, href, label) => h('a', { className: 'button external', href, target: '_blank', rel: 'noreferrer', title: label, 'aria-label': label }, text, icon('link'));
function tmdbEpisode(group, season, number, text) {
  const link = external(text ?? '', `https://www.themoviedb.org/tv/${group.match.tmdb}/season/${season}/episode/${number}`, `Open season ${season}, episode ${number} on TMDB`);
  if (!text) link.className = 'external small';
  return link;
}
const EXTRAS = { extras: 'Extra', 'behind the scenes': 'Behind the scenes', 'deleted scenes': 'Deleted scene', interviews: 'Interview', featurettes: 'Featurette', trailers: 'Trailer' };
const extraName = (item, id = `extra-${item.id}`) => h('input', { id, className: 'long', 'aria-label': `Name of title ${(item.title ?? 0) + 1}`, defaultValue: item.extraName ?? '', maxLength: 120, placeholder: item.dest ? base(item.dest).replace(/\.\w+$/, '') : EXTRAS[item.extra], onchange: (e) => act(() => api('PATCH', `items/${item.id}`, { extraName: e.target.value })) });
// What a video is. Specials are season 0 on TMDB and in Jellyfin.
function typePicker(group, item) {
  const own = group.type === 'tv' ? { episode: 'Episode', special: 'Special' } : { movie: 'Movie' };
  const options = (list) => Object.entries(list).map(([value, text]) => h('option', { value }, text));
  const select = h('select', { id: `type-${item.id}`, className: 'kind', onchange: (e) => act(() => api('PATCH', `items/${item.id}`, { type: e.target.value })) }, options(own), h('optgroup', { label: 'Extra material' }, options(EXTRAS)));
  select.value = item.extra ?? (group.type !== 'tv' ? 'movie' : item.season === 0 ? 'special' : 'episode');
  return h('label', {}, 'Type', select);
}
const shorts = new Set(); // discs where the short titles are shown
const isShort = (i) => i.rip === 'pending' && !i.selected && i.seconds < 600;
function shortTitles(group, items) {
  const count = items.filter(isShort).length;
  if (!count || count === items.length) return null;
  const open = shorts.has(group.id);
  return h('p', { className: 'more' }, h('button', { type: 'button', className: 'link', id: `short-${group.id}`, 'aria-expanded': String(open), onclick: () => { if (open) shorts.delete(group.id); else shorts.add(group.id); renderCard(group, true); } }, open ? 'Hide short titles' : `Show ${count} short title${count === 1 ? '' : 's'}`));
}
function fileRow(group, item, alone) {
  const patch = (body) => act(() => api('PATCH', `items/${item.id}`, body));
  const number = (text, key, value = item[key]) => h('label', {}, text, h('input', { id: `${key}-${item.id}`, inputMode: 'numeric', defaultValue: value ?? '', onchange: (e) => patch({ [key]: e.target.value }) }));
  const tv = group.type === 'tv' && !item.extra;
  const special = tv && item.season === 0;
  const pending = item.rip === 'pending';
  const typed = item.kind === 'video' && (group.type === 'tv' || item.extra || group.disc || !alone);
  const on = !pending || item.selected;
  const episodes = tv ? episodesOf(group, item.season) : [];
  const known = episodes.filter((e) => e.number >= item.episode && e.number <= item.episodeEnd);
  const expected = known.length && known.every((e) => e.minutes) ? known.reduce((sum, e) => sum + e.minutes, 0) : null;
  const mismatch = tv && on && item.seconds && expected && Math.abs(item.seconds / 60 - expected) > expected * 0.25;
  const link = tv && group.match?.tmdb && item.season !== null && item.episode !== null && tmdbEpisode(group, item.season, item.episode);
  const headed = (field, className) => h('div', { className }, h('div', { className: 'over' }, h('label', { htmlFor: field.id }, 'Episode'), link), field);
  let episode = headed(h('input', { id: `episode-${item.id}`, inputMode: 'numeric', defaultValue: item.episode ?? '', onchange: (e) => patch({ episode: e.target.value }) }), '');
  if (episodes.length) {
    const select = h('select', { id: `episode-${item.id}`, onchange: (e) => patch({ episode: e.target.value, episodeEnd: e.target.value }) },
      h('option', { value: '' }, special ? 'Choose special' : 'Choose episode'), episodes.map((e) => h('option', { value: e.number }, `${e.number}. ${e.name}${e.minutes ? ` (${e.minutes} min)` : ''}`)),
      item.episode !== null && !episodes.some((e) => e.number === item.episode) && h('option', { value: item.episode }, `${item.episode}. Unknown episode`));
    select.value = item.episode ?? '';
    episode = headed(select, 'wide');
  }
  const isDouble = item.episodeEnd > item.episode;
  const source = item.seconds ? `Title ${item.label ?? item.title + 1}, ${minutes(item.seconds)}, ${bytes(item.size)}` : `${base(item.rel)}, ${bytes(item.size)}`;
  const status = item.phase === 'tracks' ? 'Sorting audio and subtitles' : item.phase === 'opening' ? 'Opening the disc' : { waiting: 'Waiting for the drive', ripping: 'Ripping', done: 'Ripped' }[item.rip];
  const tracks = item.tracks ?? item.discTracks;
  return h('li', { className: `file${on ? '' : ' off'}` },
    pending && h('input', { type: 'checkbox', id: `pick-${item.id}`, 'aria-label': `Rip title ${item.label ?? item.title + 1}`, checked: item.selected, onchange: (e) => patch({ selected: e.target.checked }) }),
    h('div', { className: 'grow' },
      h('p', { className: 'name', title: item.dest }, !on ? source : item.dest ? base(item.dest) : group.match ? 'Choose season and episode' : source),
      on && (item.dest || group.match) && h('p', { className: 'soft' }, status, item.rip === 'ripping' && h('span', { id: `rip-text-${item.id}` }, percentOf(item)), status && ' · ', source),
      item.there && h('p', { className: on ? 'warn' : 'soft' }, !on ? `Already on the server: ${item.there}` : item.dest && base(item.dest) === item.there ? 'Already on the server. You will be asked before it is replaced.' : `Already on the server as ${item.there}. Both files would be kept.`),
      item.readError && h('p', { className: 'warn' }, 'The drive had trouble reading the disc, which may be dirty or scratched. Watch the video before you send it.'),
      pending && item.hidden && h('p', { className: 'soft' }, group.hidden?.find((t) => t.index === item.title)?.played ? 'Skipped by MakeMKV, but the disc menu plays it' : 'Skipped by MakeMKV'),
      pending && item.copyOf && h('p', { className: 'soft' }, `${Math.round(item.copyOf.part * 100)}% repeats other titles, mostly title ${group.titles?.find((t) => t.index === item.copyOf.title)?.label ?? item.copyOf.title + 1}`),
      on && tracks && h('p', { className: 'soft' }, trackText(tracks)),
      item.rip === 'failed' && h('p', { className: 'bad' }, `Rip failed: ${item.error}`),
      item.trackNote && h('p', { className: 'warn' }, item.trackNote),
      copyText(item) && h('p', { className: 'soft', id: `copy-text-${item.id}` }, copyText(item)),
      item.copying && h('progress', { id: `copy-${item.id}`, max: 1, value: item.copying.part, 'aria-label': 'Conversion progress' }),
      item.copyFailed && h('p', { className: 'warn' }, `Could not be made playable everywhere, and is sent as it is on the disc: ${item.copyFailed}`),
      item.copy && h('p', { className: 'good' }, `Plays everywhere: ${bytes(item.copy.before.size)} became ${bytes(item.copy.after.size)}`),
      item.copy?.compare?.length > 0 && item.dest && h('p', {}, compareButton(item)),
      item.copy?.notes.map((n) => h('p', { className: 'warn' }, `${n}.`)),
      hardOf(item) === 0 && checkButton(item) && h('p', {}, checkButton(item)),
      hardOf(item) > 0 && h('p', {}, checkButton(item) || h('span', { className: 'soft' }, `${hardOf(item)} subtitles were hard to read. Choose the title first, and then check them`)),
      state.drawing === item.id ? h('p', { className: 'soft' }, 'Making timeline images ...') : item.tiles > 0 ? h('p', {}, h('button', { type: 'button', className: 'link', onclick: () => openTiles(group, item) }, 'Show timeline images')) : item.tiles === 0 && h('p', { className: 'warn' }, 'Timeline images could not be made. Jellyfin can make them instead'),
      mismatch && h('p', { className: 'warn' }, `The episode is ${expected} min on TMDB, but ${minutes(item.seconds)} on the disc. `,
        !isDouble && !doubles.has(item.id) && h('button', { className: 'link', onclick: () => { doubles.add(item.id); renderCard(group, true); $(`episodeEnd-${item.id}`)?.focus(); } }, 'Is it a double episode?')),
      item.rip === 'ripping' && h('progress', { id: `rip-${item.id}`, max: 1, value: item.ripped, 'aria-label': 'Rip progress' })),
    on && (tv || typed || item.kind === 'subtitle') && h('div', { className: 'fields' },
      typed && typePicker(group, item),
      item.extra && h('label', { className: 'wide' }, 'Name', extraName(item)),
      tv && [!special && number('Season', 'season'), episode],
      tv && (isDouble || doubles.has(item.id)) && number('To', 'episodeEnd', isDouble ? item.episodeEnd : null),
      item.kind === 'subtitle' && h('label', {}, 'Language', h('input', { id: `lang-${item.id}`, defaultValue: item.lang ?? '', maxLength: 3, placeholder: 'en', onchange: (e) => patch({ lang: e.target.value.toLowerCase() }) }))),
    !pending && h('div', { className: 'tools' },
      item.kind === 'video' && item.received === item.size && h('button', { className: 'icon', icon: 'play', title: 'Watch', 'aria-label': 'Watch', onclick: () => openClip(group, item) }),
      !alone && h('button', { className: 'icon', icon: item.rip === 'ripping' ? 'close' : 'trash', title: item.rip === 'ripping' ? 'Cancel' : 'Remove', 'aria-label': `${item.rip === 'ripping' ? 'Cancel' : 'Remove'} ${source}`, onclick: () => act(() => api('DELETE', `items/${item.id}`)) })));
}
// Where a title is after it has been approved.
function wayText(item) {
  const part = item.status === 'sending' ? item.sent / item.size : item.received < item.size ? item.received / item.size : item.copying?.part ?? null;
  const text = item.status === 'done' ? `Sent${item.seen ? `. ${seenText[item.seen]}` : ''}`
    : item.status === 'conflict' ? 'The file already exists on the server'
      : item.status === 'sending' ? `Sending ${Math.floor(part * 100)}% of ${bytes(item.size)}${speedText(item)}`
        : item.away ? 'Waiting: connect the disk it is on' : item.received < item.size ? `Receiving ${Math.floor(part * 100)}%` : item.error ? `Tries again by itself: ${item.error}`
          : copyText(item) ?? (state.drawing === item.id ? 'Making timeline images' : state.reformat.paused ? 'Paused, and is sent afterwards' : 'Waiting to be sent');
  return { text, part, tone: item.status === 'done' ? item.seen === 'no' ? 'warn' : 'good' : item.status === 'conflict' || item.error || item.away ? 'warn' : 'soft' };
}
// A title that is on its way, or has been sent. It keeps its place among the others, but cannot be changed any more.
function wayItem(item) {
  const { text, part, tone } = wayText(item);
  const about = item.seconds ? `Title ${item.label ?? item.title + 1}, ${minutes(item.seconds)}, ${bytes(item.size)}` : bytes(item.size);
  const post = (action) => () => act(() => api('POST', `items/${item.id}/${action}`));
  return h('li', { className: 'file' },
    h('div', { className: 'grow' },
      h('p', { className: 'name', title: item.dest }, base(item.dest)),
      h('p', { className: 'soft' }, `${item.rip ? 'Ripped · ' : ''}${about}`),
      h('p', { className: tone, id: `way-text-${item.id}` }, text),
      item.copyFailed && h('p', { className: 'warn' }, `Could not be made playable everywhere, and is sent as it is on the disc: ${item.copyFailed}`),
      part !== null && h('progress', { id: `way-${item.id}`, max: 1, value: part, 'aria-label': 'Progress' })),
    h('div', { className: 'buttons' }, compareButton(item), checkButton(item), item.status === 'conflict' && h('button', { type: 'button', onclick: post('overwrite') }, 'Overwrite'), item.status === 'queued' && item.error && h('button', { type: 'button', onclick: post('retry') }, 'Try now'),
      item.status !== 'done' && h('button', { type: 'button', className: 'icon', icon: 'close', title: 'Cancel', 'aria-label': `Cancel ${base(item.dest)}`, onclick: () => act(() => api('DELETE', `items/${item.id}`)) })));
}
function numbering(group, items) {
  if (group.type !== 'tv' || !group.disc || items.length < 2) return null;
  const first = items.find((i) => (i.rip !== 'pending' || i.selected) && !i.extra && i.season !== 0);
  return h('form', { className: 'numbering', onsubmit: (e) => { e.preventDefault(); document.activeElement.blur(); act(() => api('PATCH', `groups/${group.id}`, Object.fromEntries(new FormData(e.target)))); } },
    h('label', {}, 'Season', h('input', { name: 'season', id: `s-${group.id}`, inputMode: 'numeric', required: true, defaultValue: first?.season ?? group.disc.season ?? 1 })),
    h('label', {}, 'starts with episode', h('input', { name: 'firstEpisode', id: `f-${group.id}`, inputMode: 'numeric', required: true, defaultValue: first?.episode ?? '' })),
    h('button', {}, 'Number all'));
}
// Offers to leave out what is already on the server.
const alreadyThere = (items) => items.filter((i) => i.rip === 'pending' && i.selected && i.there);
function skipRow(group, items) {
  const there = alreadyThere(items).length;
  if (!there) return null;
  const chosen = items.filter((i) => i.selected).length;
  const text = group.type === 'movie' ? 'This movie is already on the server.' : there < chosen ? `${there} of ${titles(chosen)} ${there === 1 ? 'is' : 'are'} already on the server.` : `${there === 1 ? 'This title is' : 'All the chosen titles are'} already on the server.`;
  return h('div', { className: 'numbering there' }, h('span', { className: 'warn' }, text), h('button', { type: 'button', id: `skip-${group.id}`, onclick: () => act(() => api('PATCH', `groups/${group.id}`, { skipThere: true })) }, there === 1 ? 'Skip it' : 'Skip them'));
}
// Choose which audio and subtitles to keep from the disc.
function trackRows(group, items) {
  if (!items.some((i) => i.rip === 'pending')) return null;
  const save = (tracks) => act(() => api('PATCH', `groups/${group.id}`, { tracks }));
  return [['audio', 'Keep audio'], ['subtitles', 'Keep subtitles']].map(([type, title]) => {
    const list = group.tracks.filter((t) => t.type === type);
    if (list.length < (type === 'audio' ? 2 : 1)) return null;
    const on = list.some((t) => t.on);
    return h('fieldset', { className: 'numbering tracks' }, h('legend', {}, title), list.map((t, i) => {
      const nth = list.slice(0, i + 1).filter((o) => trackName(o) === trackName(t)).length;
      return h('label', { className: 'chip' }, h('input', { type: 'checkbox', id: `${t.key}-${group.id}`, checked: t.on, onchange: (e) => act(() => api('PATCH', `groups/${group.id}`, { tracks: { [t.key]: e.target.checked } }).catch((error) => { e.target.checked = t.on; throw error; })) }), `${trackName(t)}${nth > 1 ? ` ${nth}` : ''}`);
    }), type === 'subtitles' && list.length > 1 && h('button', { type: 'button', className: 'link', id: `subs-${group.id}`, onclick: () => save(Object.fromEntries(list.map((t) => [t.key, !on]))) }, on ? 'None' : 'All'));
  });
}
// How a disc is saved. The user is asked, unless it is chosen in the settings.
function wayRow(group, items) {
  if (!group.disc || !items.some((i) => i.rip === 'pending')) return null;
  const { rules, way: usual, format } = state.auto;
  const list = (codes) => codes.split(',').filter(Boolean).map(langName).join(', ') || 'all';
  const mine = `${(items[0].format ?? format) === 'original' ? 'MKV' : 'Plays everywhere'}. Audio: ${list(rules.audioLangs)}. Subtitles: ${list(rules.subLangs)}. Other languages are ${rules.otherLangs === 'keep' ? 'kept' : 'removed'}`;
  const save = (way) => act(() => api('PATCH', `groups/${group.id}`, { way }));
  const exact = 'An MKV file with everything in it, and nothing is changed';
  return h('div', { className: 'numbering way' }, either('How to save it', [['disc', 'As on the disc', exact], ['mine', 'My preferences', mine]], group.way, save, group.way === 'disc' ? exact : group.way === 'mine' ? mine : 'Choose one before you rip'),
    usual === 'ask' && group.way && h('button', { type: 'button', className: 'link', onclick: () => act(async () => { await api('PUT', 'settings', { discWay: group.way }); notice('Saved. You can change it under Settings, Workflow'); }) }, 'Do it this way from now on'));
}
const FORMATS = { original: 'MKV, not converted', mp4: 'Plays everywhere (MP4)' };
function formatRow(group, items) {
  const open = items.filter((i) => i.rip && !i.copy && !i.copying && !i.copyFailed);
  if (!group.disc || !open.length) return null;
  const select = h('select', { id: `format-${group.id}`, onchange: () => act(() => api('PATCH', `groups/${group.id}`, { format: select.value })) }, Object.entries(FORMATS).map(([value, text]) => h('option', { value }, text)));
  select.value = (open[0].format ?? 'original') === 'original' ? 'original' : 'mp4';
  return h('div', { className: 'numbering library' }, h('label', {}, 'File type', select), select.value !== 'original' && h('p', { className: 'soft' }, 'Made after the rip, and sent instead of the MKV file.'));
}
// How far something is, how fast it goes, and how long it takes. A transfer has a flow, and a film that is being converted a speed.
function progressText({ phase, part, left, speedNow, fps, flow }, otherwise) {
  const rest = flow?.left ?? left;
  return [PHASES[phase] ?? otherwise, `${Math.floor(part * 100)}%`, flow && `${bytes(flow.moved)} of ${bytes(flow.total)}`, flow && flow.rate !== null && (flow.rate ? `${bytes(flow.rate)}/s` : '0 MB/s'),
    speedNow && `${speedNow.toFixed(1)}x the speed of the film`, fps && `${fps} frames/s`, rest !== null && rest !== undefined && `${span(rest)} left`].filter(Boolean).join(' · ');
}
// Where a title from a disc is with being converted, if it is going to be.
function copyText(item) {
  if (item.copying) return progressText(item.copying, 'Making it playable');
  if (item.rip === 'done' && (item.format ?? 'original') !== 'original' && !item.copy && !item.copyFailed) return state.reformat.paused ? 'Paused, and is made playable afterwards' : item.copyWait ?? 'Waiting to be made playable';
  return null;
}
const hardOf = (item) => item.copy?.subs.filter((s) => !s.checked).reduce((sum, s) => sum + (s.hard ?? 0), 0) ?? 0;
const compareButton = (item) => item.copy?.compare?.length > 0 && item.dest && h('button', { type: 'button', className: 'link', onclick: () => compareCopy({ id: item.id, name: base(item.dest), compare: item.copy.compare }) }, 'Compare with the disc');
const checkButton = (item) => (hardOf(item) > 0 || item.copy?.subs.some((x) => x.pictures)) && item.dest && item.status !== 'sending' && h('button', { type: 'button', className: 'link', onclick: () => correctText({ id: item.id, name: base(item.dest), status: item.status === 'done' ? 'sent' : 'ready' }) }, hardOf(item) ? `Check ${hardOf(item)} ${hardOf(item) === 1 ? 'subtitle' : 'subtitles'}` : 'Subtitles');
function libraryRow(group) {
  const options = state.libraries.filter((l) => l.type === group.type);
  if (options.length < 2) return null;
  const select = h('select', { id: `lib-${group.id}`, onchange: () => act(() => api('PATCH', `groups/${group.id}`, { library: select.value })) }, options.map((l) => h('option', { value: l.id }, l.name)));
  select.value = group.target ?? options[0].id;
  return h('div', { className: 'numbering library' }, h('label', {}, 'Library', select));
}
const titles = (n) => `${n} ${n === 1 ? 'title' : 'titles'}`;
function stopRipping(id) {
  const items = state.items.filter((i) => i.group === id && i.status === 'review');
  const ripped = items.filter((i) => i.rip === 'done').length;
  const left = items.filter((i) => ['waiting', 'ripping'].includes(i.rip)).length;
  const sent = state.items.some((i) => i.group === id && i.status !== 'review');
  const run = (work) => { closeDialog(); act(work); };
  const stop = () => run(() => api('POST', `groups/${id}/stop`));
  openDialog('Stop ripping?',
    h('p', {}, ripped ? `${titles(ripped)} ripped, ${left} not finished. Do you want to keep what has been ripped?` : sent ? 'The title being ripped is not finished, and will not be kept.' : 'No title is finished yet, so there is nothing to keep.'),
    sent && h('p', { className: 'soft' }, 'Titles that are on their way already are not affected.'),
    h('div', { className: 'buttons' },
      ripped ? h('button', { className: 'primary', onclick: stop }, `Stop and keep ${titles(ripped)}`) : h('button', { className: 'danger', onclick: stop }, 'Stop'),
      ripped > 0 && h('button', { className: 'danger', onclick: () => run(() => api('DELETE', `groups/${id}`)) }, 'Stop and delete all'),
      h('button', { onclick: closeDialog }, 'Continue ripping')));
}
function footer(group, items) {
  if (!items.length) return null;
  const pending = items.some((i) => i.rip === 'pending');
  const ripping = ripsNow(items);
  const blocked = !group.match || !state.ready;
  if (pending) {
    const off = !group.way || driveOf(group)?.status !== 'ready' || !items.some((i) => i.selected);
    const rip = (auto) => () => act(async () => { await api('POST', `groups/${group.id}/rip`, { auto }); closeSheet(); show('home'); });
    return h('div', { className: 'card-foot' }, h('button', { type: 'button', className: 'link', onclick: closeSheet }, 'Not now'),
      h('button', { type: 'button', id: `rip-only-${group.id}`, title: 'You send it yourself afterwards', disabled: off, onclick: rip(false) }, 'Only rip'),
      h('button', { type: 'button', id: `rip-send-${group.id}`, title: 'Each title is sent as soon as it has been ripped', className: 'primary', disabled: off, onclick: rip(true) }, 'Rip and send'));
  }
  return h('div', { className: 'card-foot' },
    ripping
      ? h('label', { className: 'toggle' }, h('input', { type: 'checkbox', role: 'switch', id: `auto-${group.id}`, checked: group.auto, onchange: (e) => act(() => api('PATCH', `groups/${group.id}`, { auto: e.target.checked })) }), 'Send when ripped')
      : h('button', { className: 'link danger', onclick: () => {
        const ripped = items.filter((i) => i.rip === 'done').length;
        if (!ripped || confirm(`Delete ${titles(ripped)} already ripped? You will need the disc to rip again.`)) act(async () => { await api('DELETE', `groups/${group.id}`); closeSheet(); });
      } }, items.length === 1 ? 'Remove' : state.items.some((i) => i.group === group.id && i.status !== 'review') ? 'Remove those not sent' : 'Remove all'),
    ripping ? h('button', { className: 'danger', onclick: () => stopRipping(group.id) }, 'Stop ripping')
      : h('button', { className: 'primary', disabled: blocked || items.some((i) => i.rip === 'failed'), onclick: () => act(async () => { await api('POST', `groups/${group.id}/approve`); closeSheet(); }) }, items.length > 1 ? 'Send all' : 'Send'));
}
// Titles on a disc that is being ripped, which were not chosen.
const notRipped = (group) => (group && driveOf(group)?.status === 'ripping' ? (group.titles ?? []).filter((t) => !state.items.some((i) => i.group === group.id && i.title === t.index)) : []);
const ripToo = (group, title, after = () => {}) => h('button', { type: 'button', id: `rip-too-${title}`, onclick: async () => { await act(async () => { await api('POST', `groups/${group.id}/titles`, { title }); notice(group.type === 'tv' ? 'It is ripped too. Check that the episode is right' : 'It is ripped too, as extra material'); }); after(); } }, 'Rip this one too');
let leftOpen = false;
function leftOut(group) {
  const left = notRipped(group);
  if (!left.length) return null;
  return h('details', { className: 'choices-more left-out', open: leftOpen, ontoggle: (e) => { leftOpen = e.target.open; } }, h('summary', {}, 'Titles that were not chosen', h('span', { className: 'soft' }, `: ${left.length}`)),
    h('ul', {}, left.map((t) => h('li', {}, h('span', { className: 'grow' }, `Title ${t.label ?? t.index + 1}`, h('span', { className: 'soft' }, `, ${t.seconds < 90 ? `${t.seconds} s` : minutes(t.seconds)}`)), ripToo(group, t.index)))));
}
const waitingGroups = () => state.groups.filter((g) => state.items.some((i) => i.group === g.id && i.status === 'review'));
// What the disc offers that is right from the start most of the time.
let moreOpen = localStorage.getItem('more') === 'yes';
function moreChoices(group, items) {
  const rows = [trackRows(group, items), formatRow(group, items)].flat().filter(Boolean);
  if (!rows.length) return null;
  const named = [group.tracks?.some((x) => x.type === 'audio') && items.some((i) => i.rip === 'pending') && 'audio and subtitles', formatRow(group, items) && 'file type'].filter(Boolean).join(', ');
  return h('details', { className: 'choices-more', open: moreOpen, ontoggle: (e) => { moreOpen = e.target.open; localStorage.setItem('more', moreOpen ? 'yes' : ''); } }, h('summary', {}, 'More choices', h('span', { className: 'soft' }, `: ${named}`)), rows);
}
// Says so when everything points the same way, so that the user does not have to check it.
function lengthsFit(group, items) {
  if (group.type !== 'tv') return false;
  const chosen = items.filter((i) => i.kind === 'video' && !i.extra && (i.rip !== 'pending' || i.selected));
  return chosen.length > 1 && chosen.every((i) => {
    const known = episodesOf(group, i.season).filter((e) => i.episode !== null && e.number >= i.episode && e.number <= i.episodeEnd);
    const expected = known.length && known.every((e) => e.minutes) ? known.reduce((sum, e) => sum + e.minutes, 0) : 0;
    return expected > 0 && i.seconds && Math.abs(i.seconds / 60 - expected) <= expected * 0.25;
  });
}
function summary(group, items) {
  const chosen = items.filter((i) => i.rip !== 'pending' || i.selected);
  const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const failed = items.filter((i) => i.rip === 'failed').length;
  const unread = items.filter((i) => i.readError).length;
  const unnumbered = group.type === 'tv' && group.match ? chosen.filter((i) => !i.extra && (i.season === null || i.episode === null)).length : 0;
  const there = alreadyThere(items).length;
  const warnings = [group.error, there > 0 && `${count(there, 'title')} already on the server`, !group.match && !group.searching && 'Title not found', group.match && !group.certain && 'Check that the title is right', failed > 0 && `${count(failed, 'title')} could not be ripped`,
    unnumbered > 0 && `Choose episode for ${count(unnumbered, 'title')}`, unread > 0 && `The drive had trouble reading ${count(unread, 'title')}`].filter(Boolean);
  if (!group.disc) return { text: `${count(items.length, 'file')} ready to send`, warnings, part: null };
  if (items.some((i) => i.rip === 'pending')) return { text: chosen.length ? `Ready to rip ${count(chosen.length, 'title')}` : 'No titles chosen', warnings, part: null };
  // Titles that have been sent on already are part of the whole.
  const all = state.items.filter((i) => i.group === group.id && i.rip);
  const at = nowRipping(all) + 1;
  const sent = all.filter((i) => i.status === 'done').length;
  const uploaded = sent > 0 && `${sent} sent`;
  if (!all.some((i) => ['waiting', 'ripping'].includes(i.rip))) return { text: [`${count(all.filter((i) => i.rip === 'done').length, 'title')} ripped`, uploaded, !group.auto && 'ready to send'].filter(Boolean).join(' · '), warnings, part: null };
  const size = all.reduce((sum, i) => sum + i.size, 0);
  const part = size ? all.reduce((sum, i) => sum + i.size * (i.rip === 'done' ? 1 : i.rip === 'ripping' ? i.ripped : 0), 0) / size : 0;
  const drive = driveOf(group);
  const busy = drive?.status === 'ripping'; // also between two titles
  const left = busy ? discLeft(drive.left) : null;
  return { warnings, part, time: left?.left ?? '', done: left?.done ?? '',
    text: [`${Math.floor(part * 100)}%`, !at ? (busy ? 'Finding the next title' : 'Waiting for the drive') : all.length > 1 ? `Title ${at} of ${all.length}` : 'Ripping', at > 0 && !all[at - 1].phase && drive?.speed > 0 && `${bytes(drive.speed)}/s`, uploaded, state.drives.length > 1 && drive?.name].filter(Boolean).join(' · ') };
}
function renderCard(group, force) {
  const all = state.items.filter((i) => i.group === group.id);
  const items = all.filter((i) => i.status === 'review');
  const way = all.filter((i) => i.status !== 'review');
  const signature = JSON.stringify([group, way.map((i) => [i.id, i.dest, i.status, i.error, i.away, i.seen, i.copy, i.copyFailed, wayText(i).part === null]), state.auto.way, state.auto.rules, state.ready, state.libraries, state.drives.length > 1, driveOf(group)?.name, driveOf(group)?.status, items.map((i) => [i.id, i.dest, i.season, i.episode, i.episodeEnd, i.extra, i.extraName, i.there, i.lang, i.selected, i.rip, i.phase, i.tracks, i.discTracks, i.error, i.readError, i.tiles, state.drawing === i.id, i.received === i.size, i.format, i.copying?.phase, i.copyWait, i.copyFailed, i.copy]), group.type === 'tv' && items.map((i) => episodesOf(group, i.season))]);
  const old = card?.id === group.id ? card : null;
  if (!old) return;
  if (old.el && !force) {
    for (const i of way) { const { text, part } = wayText(i); const [line, bar] = [$(`way-text-${i.id}`), $(`way-${i.id}`)]; if (line) put(line, text); if (bar && part !== null) bar.value = part; }
    for (const i of items) if (i.copying && $(`copy-${i.id}`)) { $(`copy-${i.id}`).value = i.copying.part; put($(`copy-text-${i.id}`), copyText(i)); }
    for (const i of items) if (i.rip === 'ripping' && $(`rip-${i.id}`)) { $(`rip-${i.id}`).value = i.ripped; const text = $(`rip-text-${i.id}`); if (text) text.textContent = percentOf(i); }
    if (old.signature === signature) return;
    const active = document.activeElement;
    if (old.el.contains(active) && active.matches('input:not([type=checkbox])') && active.value !== active.defaultValue) return; // do not disturb typing
  }
  const m = group.match;
  const shown = shorts.has(group.id) || items.every(isShort) ? items : items.filter((i) => !isShort(i));
  const list = all.filter((i) => i.status !== 'review' || shown.includes(i));
  const main = all.some((i) => i.dest && !i.extra) ? all.filter((i) => !i.extra) : all;
  const dirs = [...new Set(main.filter((i) => i.dest).map((i) => parent(i.dest).join('/')))];
  const folder = !dirs.length ? null : group.type === 'movie' ? tail(dirs[0].split('/'), 2) : dirs.length === 1 ? tail(dirs[0].split('/'), 3) : tail(parent(dirs[0]), 2);
  const el = h('article', { className: 'card' },
    h('div', { className: 'card-head' },
      poster(m?.poster, m?.title),
      h('div', { className: 'grow' },
        h('h2', { id: 'sheet-title' }, groupName(group)),
        h('p', { className: 'soft' }, group.searching ? 'Looking up the title ...' : [group.type === 'tv' ? 'Show' : 'Movie', group.disc && `DVD: ${group.disc.label}`, state.drives.length > 1 && driveOf(group)?.name].filter(Boolean).join(' · ')),
        (m?.tmdb || m?.imdb || group.menus > 0) && h('div', { className: 'links' },
          m?.tmdb && external(`TMDB ${m.tmdb}`, `https://www.themoviedb.org/${group.type}/${m.tmdb}`, `Open ${m.title} on TMDB`),
          m?.imdb && external(`IMDb ${m.imdb}`, `https://www.imdb.com/title/${m.imdb}/`, `Open ${m.title} on IMDb`),
          group.menus > 0 && h('button', { type: 'button', className: 'external', onclick: () => openMenu(group.id) }, 'Show disc menu')),
        folder && h('p', { className: 'soft', title: dirs.join('\n') }, `Saved in ${folder}`),
        !group.searching && !group.certain && h('p', { className: 'pill' }, m ? 'Check that the title is right' : 'Title not found'),
        group.hidden?.length > 0 && items.some((i) => i.rip === 'pending' && i.hidden) && h('div', { className: 'pill' },
          `MakeMKV skipped ${group.hidden.length === 1 ? 'a long title' : `${group.hidden.length} long titles`}. JellyMaker can read ${group.hidden.length === 1 ? 'it' : 'them'} by itself${group.locked ? ', but this disc is copy protected' : ': tick the one you want'}. `,
          group.locked ? h('a', { href: 'https://github.com/palletodap/jellymaker/blob/HEAD/docs/install.md#copy-protected-discs', target: '_blank', rel: 'noreferrer' }, 'What to do') : h('button', { type: 'button', className: 'link inline', onclick: () => openDetails(group.id) }, 'Disc details')),
        group.onlyMissing && items.some((i) => i.rip === 'pending') && h('p', { className: 'pill' }, 'Only what was missing last time is shown. Press Read again on the drive to see every title'),
        group.unchecked && h('p', { className: 'pill' }, 'The server could not be checked for titles it already has. Trying again'),
        group.existing && group.type === 'movie' && !items.some((i) => i.there) && h('p', { className: 'pill' }, 'This movie already has a folder on the server'),
        !state.ready ? h('p', { className: 'pill' }, 'Set up the connection and libraries under Settings first')
          : !state.libraries.some((l) => l.type === group.type) && h('p', { className: 'pill' }, `Add a library for ${group.type === 'tv' ? 'shows' : 'movies'} under Settings first`),
        group.waits?.length > 0 && h('p', { className: 'pill' }, `Waiting for you. ${group.waits.join('. ')}`),
        group.error && h('p', { className: 'bad' }, group.error)),
      items.length > 0 && h('button', { className: m ? '' : 'primary', disabled: group.searching, onclick: () => openFinder(group) }, m ? 'Wrong title?' : 'Find title')),
    items.length > 0 && libraryRow(group),
    numbering(group, items),
    skipRow(group, items),
    h('ul', {}, list.map((i) => (i.status === 'review' ? fileRow(group, i, list.length === 1) : wayItem(i)))),
    shortTitles(group, items),
    leftOut(group),
    lengthsFit(group, items) && h('p', { className: 'more good' }, icon('check'), 'The lengths fit the episodes'),
    wayRow(group, items),
    (group.way !== 'disc' || !items.some((i) => i.rip === 'pending')) && moreChoices(group, items),
    footer(group, items));
  placeCard(group, el, signature);
}
function placeCard(group, el, signature) {
  const focus = card.el?.contains(document.activeElement) ? document.activeElement.id : null;
  const top = $('sheet-body').scrollTop;
  $('sheet-body').replaceChildren(el);
  card = { id: group.id, el, signature };
  $('sheet-body').scrollTop = top;
  if (focus) $(focus)?.focus();
}

// --- What is on its way, and what has been sent ---
// What Jellyfin has been asked.
const scanLooks = {};
function showScan(id) {
  const s = state.scan;
  const again = s?.again > Date.now() + 90000 ? `in ${Math.ceil((s.again - Date.now()) / 60000)} minutes` : 'in a moment';
  const text = !s ? '' : s.waits ? (s.ok === false ? `Jellyfin could not be asked to scan: ${s.error}. It is asked again ${again}.` : 'Jellyfin is asked to scan when no more of the same film or show is on its way, at most every 10 minutes.')
    : s.at ? `Jellyfin was asked to scan ${s.names ? new Intl.ListFormat('en').format(s.names) : 'all libraries'} at ${new Date(s.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.${s.check ? ` It cannot be seen whether the videos have turned up: ${s.check}.` : ''}` : '';
  if (scanLooks[id] === text) return;
  scanLooks[id] = text;
  $(id).replaceChildren(text, ...(s?.waits ? [' ', h('button', { type: 'button', className: 'link', onclick: () => act(() => api('POST', 'scan', {})) }, 'Ask now')] : []));
}
const seenText = { wait: 'Jellyfin has not been asked to scan yet', asked: 'Waiting for Jellyfin to scan', yes: 'In Jellyfin', no: 'Jellyfin has not found it yet. JellyMaker goes on looking' };
const speedText = (item) => {
  const speed = atSpeed(state.speed, item.size - item.sent);
  return speed && ` at ${speed}`;
};
function transferRow(item) {
  const receiving = item.received < item.size;
  const percent = Math.floor((receiving ? item.received : item.sent) / item.size * 100);
  const type = state.groups.find((g) => g.id === item.group)?.type;
  const until = item.deleteAt && new Date(item.deleteAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  const status = {
    queued: item.away ? 'Waiting: connect the disk it is on' : receiving ? `Receiving, ${percent}%` : item.error ? `Retrying automatically: ${item.error}` : state.drawing === item.id ? 'Making timeline images' : copyText(item) ?? (state.reformat.paused ? 'Paused' : 'Waiting'),
    sending: `Sending, ${percent}% of ${bytes(item.size)}${speedText(item)}`,
    conflict: 'The file already exists on the server',
    done: `Done${item.tilesSent ? ', with timeline images' : ''}${!item.local ? '' : until ? `. Local copy is deleted on ${until}` : '. Local copy is kept'}`,
  }[item.status];
  const tone = item.status === 'done' ? 'good' : item.status === 'conflict' || item.error ? 'warn' : 'soft';
  const button = (action, text, className) => h('button', { className, 'data-act': action, 'data-id': item.id }, text);
  return h('li', { className: 'row' },
    h('div', { className: 'grow' },
      h('p', { className: 'name', title: item.dest }, base(item.dest)),
      h('p', { className: 'soft' }, tail(parent(item.dest), type === 'tv' ? 3 : 2)),
      h('p', { className: tone }, status),
      item.status === 'done' && item.seen && h('p', { className: { yes: 'good', no: 'warn' }[item.seen] ?? 'soft' }, seenText[item.seen]),
      item.copyFailed && h('p', { className: 'warn' }, `Sent as it is on the disc: ${item.copyFailed}`),
      item.copying && item.status === 'queued' && h('progress', { max: 1, value: item.copying.part, 'aria-label': 'Progress' }),
      (item.status === 'sending' || receiving) && h('progress', { max: 100, value: percent, 'aria-label': 'Progress' })),
    h('div', { className: 'buttons' }, compareButton(item), checkButton(item),
      item.tiles > 0 && (item.status !== 'done' || item.local) && button('tiles', 'Show timeline images', 'link'),
      item.status === 'done' ? item.local && [button('remove', 'Delete copy', 'link danger'), button('resend', 'Send again')]
        : [button('remove', 'Cancel', 'link danger'), item.status === 'conflict' && button('overwrite', 'Overwrite'), item.error && button('retry', 'Try now')]));
}
// The listener sits on the page, so no click is lost when the rows are redrawn.
$('home').addEventListener('click', (e) => {
  const { act: action, id } = e.target.dataset;
  const item = state.items.find((i) => i.id === id);
  if (action === 'tiles') { if (item) openTiles(state.groups.find((g) => g.id === item.group), item); }
  else if (action === 'remove') act(() => api('DELETE', `items/${id}`));
  else if (action) act(() => api('POST', `items/${id}/${action}`));
});
const driveOf = (group) => state.drives.find((d) => d.group === group.id);
const drivePanels = new Map();
function drivePanel(id) {
  const button = (text, onclick) => h('button', { type: 'button', onclick }, text);
  const p = {
    name: h('h2'), text: h('p', { role: 'status' }), time: h('p'),
    open: h('button', { type: 'button', className: 'primary', onclick: () => openSheet(state.drives.find((d) => d.id === id)?.group) }, 'Check and rip'),
    menu: button('Show disc menu', () => openMenu(state.drives.find((d) => d.id === id)?.group)),
    rescan: button('Read again', () => act(() => api('POST', `drives/${id}/rescan`))),
    eject: button('Eject', () => act(() => api('POST', `drives/${id}/eject`))),
  };
  p.el = h('section', { className: 'panel' }, h('span', { className: 'badge', icon: 'disc' }), h('div', { className: 'grow' }, p.name, p.text, p.time), h('div', { className: 'buttons' }, p.menu, p.rescan, p.eject, p.open));
  return p;
}
// What happened to the disc that was in the drive last, until the next one is inserted.
function lastText(last) {
  if (!last) return null;
  const name = last.label || 'The disc';
  if (last.tone === 'good') return `${name} is done. Insert the next disc`;
  if (last.tone === 'skip') return `${name} was skipped: ${last.reason.toLowerCase()}`;
  if (last.reason) return `${name} was not finished: ${last.reason.toLowerCase()}`;
  return `${last.count && last.count < last.total ? `${name}: ${last.count} of ${last.total} titles had errors` : `${name} could not be read`}. Put it aside for cleaning`;
}
function renderDrives() {
  for (const [id, p] of drivePanels) if (!state.drives.some((d) => d.id === id)) { p.el.remove(); drivePanels.delete(id); }
  for (const { id, name, status, label, group, error, ok, open, last, note, left } of state.drives) {
    if (!drivePanels.has(id)) { drivePanels.set(id, drivePanel(id)); $('drives').append(drivePanels.get(id).el); }
    const p = drivePanels.get(id);
    const titles = state.items.filter((i) => i.group === group && i.rip);
    const at = nowRipping(titles) + 1;
    const text = {
      empty: lastText(last) ?? 'Insert a disc', scanning: `Reading ${label || 'the disc'} ...`, ready: note ?? `${label || 'The disc'} is ready to rip`,
      ripping: `Ripping ${label || 'the disc'}${at && titles.length > 1 ? `, ${at}\u00a0of\u00a0${titles.length}` : ''}`, finished: lastText(last) ?? (ok ? 'Done. Insert the next disc' : 'Some titles were not ripped'), error,
    }[status] ?? '';
    p.name.textContent = name;
    const rest = status === 'ripping' ? discLeft(left) : null;
    p.time.textContent = rest ? [rest.left, rest.done.toLowerCase()].filter(Boolean).join(', ') : '';
    p.time.hidden = !rest;
    if (p.text.textContent !== text) p.text.textContent = text;
    const shown = ['empty', 'finished'].includes(status) ? last?.tone : null;
    p.text.className = status === 'error' || shown === 'bad' ? 'bad' : shown === 'good' ? 'good' : note ? 'warn' : 'soft';
    p.el.classList.toggle('failed', shown === 'bad');
    const menus = state.groups.find((g) => g.id === group)?.menus;
    p.menu.hidden = !menus || !['ready', 'ripping', 'finished'].includes(status);
    p.menu.disabled = menus === 'reading';
    p.menu.textContent = menus === 'reading' ? 'Reading menu ...' : 'Show disc menu';
    const waits = state.items.some((i) => i.group === group && i.status === 'review');
    p.open.hidden = !waits || !['ready', 'ripping'].includes(status);
    put(p.open, status === 'ready' ? 'Check and rip' : 'Open');
    p.open.classList.toggle('primary', status === 'ready');
    p.rescan.hidden = !['ready', 'finished', 'error'].includes(status);
    p.eject.hidden = status === 'ripping' || Boolean(open);
  }
}
// --- The bar: how far everything has come ---
const atClock = (seconds) => new Date(Date.now() + seconds * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function put(el, text) { if (el.textContent !== text) el.textContent = text; }
const waitingJobs = () => state.reformat.jobs.filter((j) => ['waiting', 'fetched'].includes(j.status) || j.reread === 'waiting');
// Also when nothing is left to do, so that a pause is never forgotten.
const canPause = () => state.work.count > 0 || state.reformat.paused;
const movesNow = () => state.items.some((i) => i.status === 'sending' || i.copying) || state.reformat.jobs.some(jobBusy);
// Why nothing moves, when something should.
function stuck() {
  const { paused, trouble, jobs } = state.reformat;
  const moving = state.drives.some((d) => d.status === 'ripping') || state.items.some((i) => i.status === 'sending' || i.copying || i.received < i.size) || jobs.some(jobBusy);
  if (moving || paused) return null;
  const item = state.items.find((i) => i.status === 'queued' && (i.away || i.error));
  return item ? (item.away ? 'Connect the disk the files are on' : item.error) : waitingJobs().length ? trouble : null;
}
let step = 0;
function renderRing(needs) {
  const { count, part, left } = state.work;
  const { paused } = state.reformat;
  const waits = stuck();
  const ripping = state.drives.some((d) => d.status === 'ripping');
  const percent = count ? Math.min(99, Math.floor(part * 100)) : 100;
  const look = paused && !ripping && !movesNow() ? 'paused' : !count ? 'done' : waits ? 'waits' : 'works';
  const [title, text] = { done: needs ? ['Your turn', plural(needs, 'thing to do', 'things to do')] : ['All done', 'Insert a disc'], waits: ['Waiting', waits], paused: ['Paused', 'Press play to go on'],
    works: ['Working', paused ? (movesNow() ? 'Pauses after this' : 'Paused, but still ripping') : left ? `Done at ${atClock(left)}` : `${count} in progress`] }[look];
  $('ring').className = look;
  put($('ring-number'), { done: needs ? String(needs) : 'OK', waits: '!', paused: count ? null : String(needs || '') }[look] ?? `${percent}%`);
  put($('ring-text').firstElementChild, title);
  put($('ring-text').lastElementChild, text);
  $('ring').title = text;
  // A step for every answer, like the second hand of a clock. An animation makes the browser draw the page 60 times a second for as long as it runs.
  if (look === 'works') $('ring').querySelector('.point').style.transform = `rotate(${step = (step + 30) % 360}deg)`;
  $('ring').querySelector('.part').setAttribute('stroke-dasharray', `${percent} 200`);
  $('ring').setAttribute('aria-label', `${title}. ${text}${count ? `. ${percent}%` : ''}. Go to Home`);
  const name = paused ? 'Go on' : 'Pause';
  for (const id of ['pause', 'pause-rest']) $(id).hidden = !canPause();
  put($('pause-rest'), paused ? 'Go on' : 'Pause the rest');
  $('pause-rest').title = paused ? '' : 'Nothing more is converted or sent. What has begun is finished first. Then you can update or restart, and go on afterwards';
  if ($('pause').dataset.name !== name) {
    $('pause').dataset.name = name;
    $('pause').title = paused ? 'Go on converting and sending' : 'Pause converting and sending. What is being worked on is finished first';
    $('pause').setAttribute('aria-label', $('pause').title);
    $('pause').replaceChildren(icon(paused ? 'play' : 'pause'));
  }
  $('needs-count').hidden = !needs;
  put($('needs-count'), String(needs));
}

// --- Home ---
// Rows in a list. One that looks the same is kept, so that no click or focus is lost; `live` changes what moves all the time.
function lines(list, rows) {
  const old = new Map([...list.children].map((el) => [el.dataset.key, el]));
  const held = list.contains(document.activeElement) ? document.activeElement : null;
  const key = held?.closest('[data-key]')?.dataset.key;
  const nth = held ? [...held.closest('[data-key]').querySelectorAll('button, a')].indexOf(held) : -1;
  rows.forEach((row, n) => {
    let el = old.get(row.key);
    const look = JSON.stringify(row.look);
    if (el?.dataset.look !== look) {
      const fresh = row.build();
      fresh.dataset.key = row.key;
      fresh.dataset.look = look;
      if (el) el.replaceWith(fresh);
      el = fresh;
      old.set(row.key, el);
    }
    if (list.children[n] !== el) list.insertBefore(el, list.children[n] ?? null);
    row.live?.(el);
  });
  while (list.children.length > rows.length) list.lastElementChild.remove();
  if (held && !held.isConnected) [...list.children].find((el) => el.dataset.key === key)?.querySelectorAll('button, a')[nth]?.focus();
  list.hidden = !rows.length;
}
const openRows = new Set(); // lines on the front page that show their details
const toggleRow = (key) => { if (openRows.has(key)) openRows.delete(key); else openRows.add(key); render(); };
// What the user has said no to for now. Remembered in this browser.
const hushed = new Set(JSON.parse(localStorage.getItem('hushed') ?? '[]'));
function hush(ids) {
  for (const id of ids) hushed.add(id);
  const there = JSON.stringify([state.items.map((i) => i.id), state.reformat.jobs.map((j) => j.id), state.server.map((d) => d.names)]);
  for (const id of hushed) if (!there.includes(id.split(':')[1])) hushed.delete(id);
  localStorage.setItem('hushed', JSON.stringify([...hushed]));
  render();
}
const loud = (kind) => (x) => !hushed.has(`${kind}:${x.id}`);
const plain = (name) => name.replace(/\.[^.]+$/, '').replace(/ - Browser$/, '');
// Episodes of one season are shown together.
function seasonOf(name) {
  const [, title, season] = /^(.*?) S(\d+)E\d/.exec(name) ?? [];
  return title ? { key: `${title} ${season}`, name: `${title}, ${Number(season) ? `season ${Number(season)}` : 'specials'}`, many: 'episode' } : { key: plain(name), name: plain(name), many: 'video' };
}
function gather(list) {
  const all = new Map();
  for (const x of list) {
    const season = seasonOf(x.name);
    if (!all.has(season.key)) all.set(season.key, { ...season, list: [] });
    all.get(season.key).list.push(x);
  }
  return [...all.values()];
}
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const groupItems = (group) => state.items.filter((i) => i.group === group.id && i.status === 'review');
const groupName = (group) => (group.match ? `${group.match.title}${group.match.year ? ` (${group.match.year})` : ''}` : group.title || group.disc?.label || 'Unknown title');
// Everything that is done, or will be, without the user.
// Ripped, and is being made playable, or is going to be.
const beingMade = (i) => Boolean(i.copying) || (i.rip === 'done' && (i.format ?? 'original') !== 'original' && !i.copy && !i.copyFailed);
const byItself = (group, items) => group.auto && group.match && !group.waits?.length && !group.error && items.some((i) => i.rip && i.rip !== 'pending') && !items.some((i) => i.rip === 'failed' || (group.type === 'tv' && i.rip !== 'pending' && !i.extra && (i.season === null || i.episode === null)));
const ripsNow = (items) => items.some((i) => ['waiting', 'ripping'].includes(i.rip));

// Everything that waits for the user, the most important first.
function needsYou() {
  const rows = [];
  const add = (key, name, text, button, go, more = {}) => rows.push({ key, name, text, button, go, ...more });
  const { reformat } = state;
  if (!state.ready) add('setup', 'Finish the setup', 'Tell where your movies and shows are, and add the key for titles.', 'Open Settings', () => openSettings(), { icon: 'gear', primary: true });
  if (state.space?.away) add('away', `The disk ${state.space.name} is not connected`, 'Nothing is ripped until it is back, or you choose another.', 'Look', () => openSettings('copies'), { icon: 'server', tone: 'bad' });
  for (const d of state.drives) if (d.status === 'error') add(`drive-${d.id}`, d.name, d.error, 'Look', () => show('add'), { icon: 'disc', tone: 'bad' });
  const groups = waitingGroups().map((group) => ({ group, items: groupItems(group) }));
  // A disc that can be ripped keeps a drive waiting, so it comes first.
  const first = ({ items }) => (items.some((i) => i.rip === 'pending') ? 0 : 1);
  for (const { group, items } of groups.sort((a, b) => first(a) - first(b))) {
    const { text, warnings } = summary(group, items);
    const pending = items.some((i) => i.rip === 'pending');
    const ripping = ripsNow(items) || (!pending && items.some(beingMade));
    const wrong = [...warnings, ...(group.waits ?? [])].filter((w, n, all) => all.indexOf(w) === n);
    if (ripping ? !wrong.length : byItself(group, items)) continue;
    const hard = items.reduce((sum, i) => sum + hardOf(i), 0);
    const from = group.disc && [group.disc.label, state.drives.length > 1 && driveOf(group)?.name].filter(Boolean).join(', ');
    add(`group-${group.id}`, groupName(group), ripping ? 'You can do it while it works' : [text, from].filter(Boolean).join(' · '), pending ? 'Check and rip' : ripping ? 'Look' : 'Check and send', () => openSheet(group.id),
      { poster: group.match?.poster ?? null, icon: group.disc ? 'disc' : 'film', primary: !ripping, warn: [...wrong, hard > 0 && `${plural(hard, 'subtitle')} to check`].filter(Boolean).join('. ') });
  }
  for (const i of state.items.filter((x) => x.status === 'conflict')) add(`conflict-${i.id}`, base(i.dest), 'The file already exists on the server', 'Overwrite', () => act(() => api('POST', `items/${i.id}/overwrite`)), { icon: 'warn', cancel: () => act(() => api('DELETE', `items/${i.id}`)) });
  if (state.auto.rip && state.auto.upload && !state.auto.accepted) add('auto', 'Your language settings have changed', 'Movies wait until you accept them.', 'Look at them', openAuto, { icon: 'bolt' });
  const dirty = state.discs.filter((d) => d.state !== 'skipped');
  if (dirty.length) add('dirty', dirty.length === 1 ? `Clean ${dirty[0].title || dirty[0].label || 'a disc'} and insert it again` : `Clean ${dirty.length} discs and insert them again`, 'The drive could not read everything. Only what is missing is ripped.', 'Look', () => openList('dirty'), { icon: 'scratched' });
  const ready = reformat.jobs.filter((j) => j.status === 'ready' && !j.reread);
  if (ready.length) add('ready', ready.length === 1 ? plain(ready[0].name) : `${ready.length} films are ready`, ready.length === 1 ? (ready[0].held ? 'Subtitles were hard to read, or are missing.' : 'Plays everywhere now. Watch it, and put it in your library.') : ready.some((j) => j.held) ? `${plural(ready.filter((j) => j.held).length, 'film waits', 'films wait')} because of the subtitles.` : 'They play everywhere now. Put them in your library.', 'Look', () => openList('ready'), { icon: 'film', primary: true });
  const failed = reformat.jobs.filter((j) => j.status === 'failed');
  if (failed.length) add('failed', failed.length === 1 ? plain(failed[0].name) : `${failed.length} films could not be made playable`, failed[0].error, 'Look', () => openList('failed'), { icon: 'warn', tone: 'bad' });
  const hard = finished().filter((x) => x.hard > 0 && loud('hard')(x));
  for (const s of gather(hard)) {
    const n = s.list.reduce((sum, x) => sum + x.hard, 0);
    add(`hard-${s.key}`, s.name, `${plural(n, 'subtitle was', 'subtitles were')} hard to read${s.list.length > 1 ? `, in ${plural(s.list.length, s.many)}` : ''}.`, 'Check', () => (s.list.length === 1 ? correctText(s.list[0].check) : openList('hard', s.key)), { icon: 'text', hush: s.list.map((x) => `hard:${x.id}`) });
  }
  const lost = finished().filter((x) => x.seen === 'no' && loud('lost')(x));
  if (lost.length) add('lost', `Jellyfin has not found ${lost.length === 1 ? plain(lost[0].name) : `${lost.length} videos`}`, 'The file is in your library. Jellyfin may still be scanning.', 'Look', () => openList('lost'), { icon: 'search', hush: lost.map((x) => `lost:${x.id}`) });
  for (const d of state.server) if (d.free < 10e9 && !hushed.has(`space:${d.names.join(', ')}`)) add(`space-${d.names}`, 'Your library is almost full', `${bytes(d.free)} free in ${d.names.join(', ')}`, 'Look', () => show('add'), { icon: 'server', tone: 'bad', hush: [`space:${d.names.join(', ')}`] });
  return rows;
}
function needLine(row) {
  const { key, name, text, warn, button, go, primary, tone = 'soft', poster: picture, icon: sign, hush: ids, cancel } = row;
  return { key, look: [name, text, warn, button, primary, tone, picture, ids], build: () => h('li', { className: 'line' },
    picture ? poster(picture, name) : h('span', { className: `badge amber${tone === 'bad' ? ' red' : ''}`, icon: sign }),
    h('div', { className: 'grow' }, h('h3', {}, name), text && h('p', { className: tone }, text), warn && h('p', { className: 'warn' }, warn)),
    h('div', { className: 'buttons' }, ids && h('button', { type: 'button', className: 'link quiet', onclick: () => hush(ids) }, 'Not now'), cancel && h('button', { type: 'button', className: 'link danger', onclick: cancel }, 'Forget it'),
      h('button', { type: 'button', className: primary ? 'primary' : '', onclick: go }, button))) };
}

// What is done, from discs and files as well as from the library, in one form.
const finished = () => [
  ...state.items.filter((i) => i.status === 'done').map((i) => ({ id: i.id, name: base(i.dest), at: i.finished ?? 0, seen: i.seen, hard: i.kind === 'video' ? hardOf(i) : 0, item: i, check: { id: i.id, name: base(i.dest), status: 'sent' } })),
  ...state.reformat.jobs.filter((j) => j.status === 'sent').map((j) => ({ id: j.id, name: j.name, at: j.finished ?? 0, seen: j.seen, hard: j.reread ? 0 : j.hard, job: j, check: j })),
].sort((a, b) => b.at - a.at);

// Lists in a window, which follow along while it is open.
let listing = null; // { kind, key, look }
const LISTS = {
  dirty: () => ({ title: 'Discs to clean', rows: state.discs.filter((d) => d.state !== 'skipped').map(discRow) }),
  skipped: () => ({ title: 'Skipped discs', rows: state.discs.filter((d) => d.state === 'skipped').map(discRow) }),
  ready: () => {
    const rows = state.reformat.jobs.filter((j) => j.status === 'ready');
    return { title: 'Ready for your library', rows: rows.map(jobRow), foot: rows.length > 0 && h('button', { type: 'button', className: 'primary', onclick: () => act(() => api('POST', 'reformat/send', {})) }, rows.length === 1 ? 'Put it in the library' : 'Put all in the library') };
  },
  failed: () => {
    const rows = state.reformat.jobs.filter((j) => j.status === 'failed');
    return { title: 'Could not be made playable', rows: rows.map(jobRow), foot: rows.length > 1 && h('button', { type: 'button', onclick: () => act(async () => { for (const j of rows) await api('POST', 'reformat/retry', { id: j.id }); }) }, 'Try all again') };
  },
  hard: (key) => ({ title: 'Check subtitles', rows: finished().filter((x) => x.hard > 0 && seasonOf(x.name).key === key).map((x) => h('li', { className: 'line' }, h('div', { className: 'grow' }, h('p', { className: 'name' }, plain(x.name)), h('p', { className: 'soft' }, `${plural(x.hard, 'subtitle')} to check`)), h('button', { type: 'button', onclick: () => correctText(x.check, () => openList('hard', key)) }, 'Check'))) }),
  lost: () => ({ title: 'Not found in Jellyfin', text: 'The files are in your library, so nothing is lost. A scan of a large library can take hours, and JellyMaker goes on looking. If a title does not turn up, check in Jellyfin that the library uses this folder.', foot: h('button', { type: 'button', className: 'primary', onclick: () => act(() => api('POST', 'seek', {})) }, 'Ask Jellyfin again'), rows: finished().filter((x) => x.seen === 'no').map((x) => h('li', { className: 'line' }, h('div', { className: 'grow' }, h('p', { className: 'name' }, plain(x.name))))) }),
};
const listLook = (kind) => JSON.stringify([state.discs, kind !== 'dirty' && kind !== 'skipped' && [state.reformat.jobs.filter((j) => ['ready', 'failed', 'sent'].includes(j.status)).map((j) => ({ ...j, part: 0, left: 0 })), state.items.filter((i) => i.status === 'done').map((i) => [i.id, i.seen, hardOf(i)])]]);
function openList(kind, key) {
  const { title, text, rows, foot } = LISTS[kind](key);
  if (!rows.length) { if (listing) closeDialog(); return; }
  openDialog(title, text && h('p', { className: 'soft' }, text), h('ul', { className: 'inside' }, rows), foot && h('div', { className: 'buttons go' }, foot));
  listing = { kind, key, look: listLook(kind) };
}

// How far something is, step by step: [name, part, text under it].
function stepBars(steps) {
  const now = steps.findIndex(([, part]) => part < 1);
  return h('ol', { className: 'steps-row' }, steps.map(([name], n) => h('li', { className: n < now || now < 0 ? 'past' : n === now ? 'now' : '' }, h('span', { className: 'track' }, h('i')), h('span', { className: 'step' }, name))));
}
function moveBars(el, steps) {
  const now = steps.findIndex(([, part]) => part < 1);
  [...el.querySelectorAll('.steps-row > li')].forEach((li, n) => {
    const part = Math.min(1, steps[n][1]);
    li.className = now < 0 || part >= 1 ? 'past' : n === now || part > 0 ? 'now' : '';
    li.querySelector('i').style.width = `${(part * 100).toFixed(1)}%`;
    li.setAttribute('aria-label', `${steps[n][0]}, ${Math.floor(part * 100)}%`);
  });
}
// `next` tells what happens afterwards, and opens the details, where it can be changed.
function workLine({ key, name, steps, time = '', text = '', tone = 'soft', next = '', open, details, cancel, look = [] }) {
  const shown = openRows.has(key);
  const fold = { 'aria-expanded': String(shown), onclick: () => toggleRow(key) };
  return { key, look: [name, steps.map(([s]) => s), tone, next, Boolean(open), shown, shown && look],
    build: () => h('li', { className: 'work' }, h('div', { className: 'line' },
      h('div', { className: 'grow' }, h('div', { className: 'ends' }, h('h3', {}, name), h('span', { className: 'soft small when' })), stepBars(steps), h('p', { className: `${tone} small what` }),
        next && h('button', { type: 'button', className: 'link small next', title: shown ? 'Close' : 'Change what happens next', ...fold }, h('span', {}, `Next: ${next}`), icon(shown ? 'up' : 'down'))),
      open && h('button', { type: 'button', onclick: open }, 'Open'),
      details && !next && h('button', { type: 'button', className: 'icon', icon: shown ? 'up' : 'down', title: shown ? 'Hide the details' : 'Show the details', 'aria-label': `${shown ? 'Hide' : 'Show'} the details of ${name}`, ...fold }),
      cancel && h('button', { type: 'button', className: 'icon', icon: 'close', title: 'Cancel', 'aria-label': `Cancel ${name}`, onclick: cancel })),
    shown && details && h('ul', { className: 'inside' }, details())),
    live: (el) => { moveBars(el, steps); put(el.querySelector('.when'), time); put(el.querySelector('.what'), text); el.querySelector('.what').hidden = !text; } };
}
// A question with its answers next to each other. None is chosen when they are different for several films.
const either = (title, options, now, pick, hint = '') => h('div', { className: 'choice' }, h('span', { className: 'grow' }, title, hint && h('span', { className: 'soft small block' }, hint)),
  h('div', { className: 'segments', role: 'group', 'aria-label': title }, options.map(([value, text, tip]) => h('button', { type: 'button', ...(tip && { title: tip }), 'aria-pressed': String(value === now), onclick: () => { if (value !== now) pick(value); } }, text))));
// What happens to films from the library when their copies are ready.
const changeable = (job) => ['waiting', 'fetched', 'working', 'ready', 'outbox'].includes(job.status);
const WHEN = [['send', 'Send it'], ['check', 'Send if all is well'], ['wait', 'Wait for me']];
const WHENS = { send: { auto: true, careful: false }, check: { auto: true, careful: true }, wait: { auto: false } };
const WHEN_HINTS = { send: 'It goes to your library by itself', check: 'It waits for you if many subtitles were hard to read, or some are missing', wait: 'You can watch it first' };
const whenOf = (j) => (!j.auto ? 'wait' : j.careful ? 'check' : 'send');
// Danish (dansk)
const bothNames = (code) => { const own = native(code); return own.toLowerCase() === langName(code).toLowerCase() ? langName(code) : `${langName(code)} (${own})`; };
function jobChoices(jobs, save, send = true) {
  const same = (key) => (jobs.every((j) => Boolean(j[key]) === Boolean(jobs[0][key])) ? Boolean(jobs[0][key]) : null);
  const replace = same('replace');
  const answer = (of) => (jobs.every((j) => of(j) === of(jobs[0])) ? of(jobs[0]) : null);
  const [ready, sound, text] = [answer(whenOf), answer((j) => j.sound), answer((j) => j.text)];
  const { audioLangs, subLangs } = state.reformat.usual;
  // What the choice means is shown when it is chosen, and when the mouse is held over it.
  const mine = (codes, more = '') => (codes.length ? `${codes.map(bothNames).join(', ')}${more}` : 'You have not chosen any languages yet, so all are kept');
  const hint = (now, yes, no) => (now === null ? 'Different for some of them' : now ? yes : no);
  return [send && either('When it is ready', WHEN, ready, (value) => save(WHENS[value]), ready === null ? 'Different for some of them' : WHEN_HINTS[ready]),
    either('The original', [[true, 'Replace it'], [false, 'Keep it too']], replace, (value) => save({ replace: value }), hint(replace, 'It is moved out of the way, and can be put back', 'The new file is put next to it')),
    ...(jobs.every((j) => !j.status || ['waiting', 'fetched'].includes(j.status)) ? [
      either('Audio', [['all', 'All'], ['mine', 'My languages', mine(audioLangs, ', and the original language')]], sound, (value) => save({ sound: value }), sound === null ? 'Different for some of them' : sound === 'all' ? 'Every language in the file' : mine(audioLangs, ', and the original language')),
      either('Subtitles', [['mine', 'My languages', mine(subLangs)], ['all', 'All']], text, (value) => save({ text: value }), text === null ? 'Different for some of them' : text === 'all' ? 'Every language that can be made into text' : mine(subLangs))] : [])].filter(Boolean);
}
const changeJobs = (jobs, after = () => {}) => (change) => act(async () => { await api('POST', 'reformat/change', { ids: jobs.map((j) => j.id), ...change }); after(); });
const jobNext = (job) => `${job.status === 'outbox' ? 'sent' : job.held ? 'waits for you, because of the subtitles, then sent' : job.auto ? (job.careful ? 'sent if all is well' : 'sent') : 'waits for you, then sent'}, ${job.replace ? 'in place of' : 'next to'} the original`;
// What is in the file, and what becomes of it.
function jobFacts({ from, size }) {
  if (!from) return null;
  const keep = from.video === 'h264';
  const sounds = from.audio.map((a) => `${langName(a.lang)} ${codec(a.codec)}${channels(a.channels)}`).join(', ');
  return h('p', { className: 'soft small facts' }, [`${bytes(size)}, ${codec(from.video)}, ${from.width} x ${from.height}`, sounds && `Audio: ${sounds}`, from.subs?.length && `Subtitles: ${[...new Set(from.subs.map((s) => langName(s.lang)))].join(', ')}`, `Becomes an MP4 file with H.264 video${keep ? '. The picture is copied if it can be' : ''}`].filter(Boolean).map((x) => h('span', { className: 'block' }, x)));
}
// What happens to the titles of a disc after the rip, as long as they have not been sent.
function groupChoices(group, yours, formats) {
  const save = (change) => act(() => api('PATCH', `groups/${group.id}`, change));
  const careful = group.careful ?? state.auto.careful;
  const now = yours ? 'wait' : careful && formats.length ? 'check' : 'send';
  return [either('When it is ready', formats.some((i) => (i.format ?? 'original') !== 'original') ? WHEN : WHEN.filter(([id]) => id !== 'check'), now, (value) => save(WHENS[value]), { ...WHEN_HINTS, send: 'Each title is sent as soon as it can be', wait: 'You check it, and send it yourself' }[now]),
    formats.length > 0 && either('File type', [['original', 'MKV'], ['mp4', 'Plays everywhere']], (formats[0].format ?? 'original') === 'original' ? 'original' : 'mp4', (format) => save({ format }), 'For the titles that have not been made yet')].filter(Boolean);
}
// A disc, or files that were added together.
function groupWork(group) {
  const all = state.items.filter((i) => i.group === group.id && i.status !== 'conflict' && (!i.rip || i.rip !== 'pending'));
  const review = all.filter((i) => i.status === 'review');
  const moving = all.filter((i) => ['queued', 'sending'].includes(i.status));
  const ripping = ripsNow(review);
  const receiving = all.some((i) => i.received < i.size && !i.rip);
  const making = review.some(beingMade);
  if (!ripping && !moving.length && !receiving && !making && !(review.length && byItself(group, review))) return null;
  const whole = all.reduce((sum, i) => sum + i.size, 0) || 1;
  const share = (one) => all.reduce((sum, i) => sum + i.size * Math.min(1, one(i)), 0) / whole;
  const disc = all.some((i) => i.rip);
  const makes = all.some((i) => i.rip && !i.copyFailed && (i.format ?? 'original') !== 'original');
  const yours = review.length > 0 && !group.auto;
  const open = all.filter((i) => i.rip && (i.status === 'review' || (i.status === 'queued' && !i.sent)));
  const formats = open.filter((i) => !i.copy && !i.copying && !i.copyFailed);
  const steps = [disc ? ['Rip', share((i) => (i.rip === 'done' ? 1 : i.rip === 'ripping' ? i.ripped ?? 0 : 0))] : ['Receive', share((i) => i.received / i.size)],
    makes && ['Make playable', share((i) => (i.status === 'done' || i.copy || i.copyFailed || (i.format ?? 'original') === 'original' ? (i.rip === 'done' ? 1 : 0) : i.copying?.part ?? 0))],
    [yours ? 'Send, when you have checked it' : 'Send', share((i) => (i.status === 'done' ? 1 : i.status === 'sending' ? i.sent / i.size : 0))]].filter(Boolean);
  const sum = ripping ? summary(group, review) : null;
  const sending = moving.find((i) => i.status === 'sending');
  const wrong = moving.find((i) => i.error || i.away);
  const copying = all.filter((i) => i.copying);
  const sends = sending && `Sending ${moving.length > 1 ? `${plural(moving.length, 'file')}, ` : ''}${bytes(moving.reduce((n, i) => n + i.size - (i.sent ?? 0), 0))} left${speedText(sending) || ''}`;
  // A disc can be ripped while its first titles are made playable and sent. Each has a line of its own.
  const made = copying.map((i) => `${all.length > 1 && i.episode ? `Episode ${i.episode}: ` : ''}${copyText(i)}`);
  // So that nobody wonders whether those that wait are sent anyway.
  const sent = all.filter((i) => i.status === 'done').length;
  const checks = yours ? review.filter((i) => (!i.rip || i.rip === 'done') && !beingMade(i)).length : 0;
  const tally = all.length > 1 && [!ripping && sent > 0 && `${sent} of ${all.length} sent`, checks > 0 && `${checks} ${checks === 1 ? 'is' : 'are'} ready and ${checks === 1 ? 'waits' : 'wait'} for you`].filter(Boolean).join(' · ');
  const busy = [ripping && `${copying.length || sending ? 'Ripping · ' : ''}${sum.text}`, ...made, sends].filter(Boolean);
  if (busy.length && tally) busy.push(tally);
  const text = busy.length ? busy.join('\n') : wrong ? (wrong.away ? 'Connect the disk it is on' : `Tries again by itself: ${wrong.error}`) : all.map(copyText).find(Boolean) ?? (receiving ? 'Receiving from your browser' : 'Waiting for its turn');
  return workLine({ key: `work-${group.id}`, name: groupName(group), steps, text, tone: wrong && !busy.length ? 'warn' : 'soft', time: sum?.time ? [sum.time, sum.done.toLowerCase()].filter(Boolean).join(', ') : '',
    next: group.disc && open.length ? [makes && !all.every((i) => i.copy || i.copying || i.copyFailed) && 'made playable', yours ? 'waits for you' : 'sent by itself'].filter(Boolean).join(', then ') : '',
    open: () => openSheet(group.id), details: (moving.length > 0 || (group.disc && open.length > 0)) && (() => [group.disc && open.length > 0 && h('li', { className: 'flow' }, groupChoices(group, yours, formats)), ...moving.map(transferRow)].filter(Boolean)),
    look: [moving, state.drawing, moving.length && state.speed, yours, group.careful, formats.map((i) => i.format)] });
}
const INNER = { turn: 0, fetching: 0, fetched: 0, reading: 0.02, subtitles: 0.05, checking: 0.12, converting: 0.15, comparing: 0.92 };
function jobWork(job) {
  const part = job.part ?? 0;
  const order = ['waiting', 'fetched', 'working', 'outbox', 'sending', 'sent'].indexOf(job.status);
  const made = job.status === 'working' && job.phase !== 'fetching' ? (INNER[job.phase] ?? 0) + part * ({ subtitles: 0.07, checking: 0.03, converting: 0.77, comparing: 0.08 }[job.phase] ?? 0) : order > 2 ? 1 : 0;
  const steps = job.reread ? [!state.reformat.local && ['Fetch', job.phase === 'fetching' ? part : job.phase === 'turn' ? 0 : 1], ['Read the subtitles', ['fetching', 'turn', 'fetched'].includes(job.phase) ? 0 : part]].filter(Boolean)
    : [!state.reformat.local && ['Fetch', job.status === 'working' && job.phase === 'fetching' ? part : 1], ['Make playable', made], [job.auto || order > 2 ? 'Send' : 'Send, when you have seen it', job.status === 'sending' ? part : 0]].filter(Boolean);
  return workLine({ key: `job-${job.id}`, name: plain(job.name), steps, text: jobText(job), tone: job.error ? 'warn' : 'soft', next: !job.reread && changeable(job) ? jobNext(job) : '',
    details: !job.reread && changeable(job) && (() => [h('li', { className: 'flow' }, jobChoices([job], changeJobs([job])), jobFacts(job))]), look: [job.auto, job.careful, job.held, job.replace, job.sound, job.text, job.from], cancel: () => act(() => api('DELETE', `reformat/${job.id}`)) });
}
// One that waits for its turn. Press it to change what happens with it.
function waitingRow(job, first) {
  const key = `next-${job.id}`;
  const shown = openRows.has(key);
  const name = plain(job.name);
  return h('li', {}, h('div', { className: `line${first ? ' tight' : ''}` },
    h('div', { className: 'grow' }, h('p', { className: 'name' }, name), h('p', { className: 'soft' }, jobText(job)), h('button', { type: 'button', className: 'link small next', title: shown ? 'Close' : 'Change what happens next', 'aria-expanded': String(shown), onclick: () => toggleRow(key) }, h('span', {}, `Next: ${jobNext(job)}`), icon(shown ? 'up' : 'down'))),
    h('div', { className: 'buttons' }, !first && h('button', { type: 'button', onclick: () => act(() => api('POST', 'reformat/change', { ids: [job.id], next: true })) }, 'Do it next'),
      h('button', { type: 'button', className: 'icon', icon: 'close', title: 'Remove from the list', 'aria-label': `Remove ${name} from the list`, onclick: () => act(() => api('DELETE', `reformat/${job.id}`)) }))),
  shown && h('div', { className: 'flow' }, jobChoices([job], changeJobs([job]))));
}
function working() {
  const { jobs, gain } = state.reformat;
  const rows = state.groups.map(groupWork).filter(Boolean);
  const now = jobs.filter((j) => jobBusy(j) || j.status === 'outbox');
  rows.push(...now.sort((a, b) => Number(b.status === 'working') - Number(a.status === 'working')).map(jobWork));
  const rest = waitingJobs().filter((j) => !now.includes(j)).sort((a, b) => Number(Boolean(b.first)) - Number(Boolean(a.first)));
  if (rest.length) {
    const open = openRows.has('waiting');
    const mine = rest.filter((j) => !j.reread);
    const only = (statuses) => rest.some((j) => statuses.includes(j.status));
    const next = rest.find((j) => j.first) ?? rest.find((j) => j.status === 'fetched') ?? rest[0];
    rows.push({ key: 'waiting', look: [rest.map((j) => [j.id, j.status, j.reread, j.first, j.auto, j.careful, j.sound, j.text, j.replace, openRows.has(`next-${j.id}`)]), open, gain], build: () => h('li', { className: 'work' },
      h('button', { type: 'button', className: 'line fold', 'aria-expanded': String(open), onclick: () => toggleRow('waiting') }, h('span', { className: 'badge', icon: 'clock' }),
        h('span', { className: 'grow' }, h('span', { className: 'name' }, rest.length === 1 ? '1 more is waiting' : `${rest.length} more are waiting`), h('span', { className: 'soft block' }, `Next: ${plain(next.name)}`)), icon(open ? 'up' : 'down')),
      open && h('ul', { className: 'inside' }, mine.length > 1 && h('li', { className: 'flow' }, h('p', { className: 'name' }, `For all ${mine.length}`), jobChoices(mine, changeJobs(mine))),
        rest.map((j) => (j.reread ? jobRow(j) : waitingRow(j, j === mine[0])))),
      open && h('div', { className: 'card-foot' }, h('p', { className: 'soft small grow' }, gain ? gain < 1.1 ? 'One film is made playable at a time, as two are not faster on this machine.' : `Two films are made playable at a time. Measured on this machine, that gets ${Math.round(gain * 100 - 100)}% more done.` : ''),
        only(['waiting', 'fetched']) && h('button', { type: 'button', className: 'link danger', onclick: () => { if (confirm('Remove all those that are waiting? Nothing happens to your films.')) act(() => api('POST', 'reformat/stop', {})); } }, 'Remove those waiting'))) });
  }
  return rows;
}
const LATEST = 6;
let allDone = false; // whether everything that is done is shown, or only the latest
function doneRows() {
  const all = gather(finished());
  const rows = (allDone ? all : all.slice(0, LATEST)).map((s) => {
    const key = `done-${s.key}`;
    const open = openRows.has(key);
    const count = (one) => s.list.filter(one).length;
    const videos = s.list.filter((x) => x.job || x.item.kind === 'video');
    const everywhere = s.list.some((x) => x.job) && s.list.every((x) => x.job || x.item.copy);
    const seen = videos.length && videos.every((x) => x.seen === 'yes') ? 'In Jellyfin' : count((x) => x.seen === 'no') ? 'Jellyfin has not found all of it' : videos.some((x) => x.seen) ? 'Waiting for Jellyfin' : 'In your library';
    const hard = s.list.reduce((sum, x) => sum + (x.hard ?? 0), 0);
    const text = [s.many === 'episode' && plural(videos.length, 'episode'), everywhere && 'Plays everywhere', seen, hard > 0 && `${plural(hard, 'subtitle')} to check`].filter(Boolean).join(' · ');
    return { key, look: [s.name, text, open, open && s.list], build: () => h('li', { className: 'work' },
      h('button', { type: 'button', className: 'line fold', 'aria-expanded': String(open), onclick: () => toggleRow(key) }, h('span', { className: 'tick-sign', icon: 'check' }), h('span', { className: 'grow' }, h('span', { className: 'name' }, s.name), h('span', { className: 'soft block' }, text)), icon(open ? 'up' : 'down')),
      open && h('ul', { className: 'inside' }, [...s.list].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map((x) => (x.job ? jobRow(x.job) : transferRow(x.item))))) };
  });
  const skipped = state.discs.filter((d) => d.state === 'skipped').length;
  if (skipped) rows.push({ key: 'skipped', look: [skipped], build: () => h('li', { className: 'line' }, h('span', { className: 'tick-sign', icon: 'disc' }), h('div', { className: 'grow' }, h('p', { className: 'name' }, `${plural(skipped, 'disc was', 'discs were')} skipped`), h('p', { className: 'soft' }, 'You have them already.')), h('button', { type: 'button', onclick: () => openList('skipped') }, 'Look')) });
  if (all.length > LATEST) rows.push({ key: 'all', look: [allDone, all.length], build: () => h('li', { className: 'more' }, h('button', { type: 'button', className: 'link', 'aria-expanded': String(allDone), onclick: () => { allDone = !allDone; render(); } }, icon(allDone ? 'up' : 'down'), allDone ? `Show only the latest ${LATEST}` : `Show all ${all.length}`)) });
  return rows;
}
function renderHome(needs) {
  const work = working();
  put($('home-title'), needs.length ? plural(needs.length, 'thing to do', 'things to do') : work.length ? state.reformat.paused ? 'Paused' : 'Everything is on track' : 'All caught up');
  put($('home-text'), work.length ? state.reformat.paused ? 'Press Go on when it may continue.' : needs.length ? 'The rest takes care of itself.' : 'There is nothing you need to do.' : needs.length ? 'Nothing else is going on.' : 'Insert a disc, or choose something in your library.');
  lines($('needs'), needs.map(needLine));
  const { paused, trouble } = state.reformat;
  const { left } = state.work;
  $('working-section').hidden = !work.length;
  const ripping = state.drives.some((d) => d.status === 'ripping');
  $('working-note').className = `grow ${paused ? 'warn' : trouble ? 'bad' : 'soft'}`;
  put($('working-note'), paused ? movesNow() ? 'Paused. What has begun is finished first' : ripping ? 'Paused. The disc is still ripped' : 'Paused. You can update or restart now, and the rest waits' : trouble ? `Waiting: ${trouble}` : left ? `All done around ${atClock(left)}` : '');
  lines($('working'), work);
  const done = doneRows();
  $('done-section').hidden = !done.length && !state.scan;
  $('clear-done').hidden = !state.items.some((i) => i.status === 'done' && !i.local) && !state.reformat.jobs.some((j) => j.status === 'sent');
  lines($('done'), done);
  showScan('scan');
}
// Clears everything that is done. Subtitles cannot be corrected here afterwards.
function clearDone() {
  const work = async () => { await api('DELETE', 'done'); if (state.reformat.jobs.some((j) => j.status === 'sent')) await api('POST', 'reformat/clear', { sent: true }); };
  const hard = finished().filter((x) => x.hard > 0 && (x.job || !x.item.local)).length;
  const again = state.reformat.jobs.filter((j) => j.status === 'sent' && j.reread).length;
  if (!hard && !again) return act(work);
  return openDialog('Clear list', hard > 0 && h('p', {}, `${videos(hard)} ${hard === 1 ? 'has' : 'have'} subtitles you have not checked. After this you can only correct them in a text editor.`),
    again > 0 && h('p', {}, `The subtitles of ${videos(again)} are being read again. That stops.`),
    h('div', { className: 'buttons go' }, h('button', { type: 'button', onclick: closeDialog }, 'Cancel'), h('button', { type: 'button', className: 'primary', onclick: () => { closeDialog(); act(work); } }, 'Clear')));
}

// --- The window for one disc, or for files that were added ---
function openSheet(id) {
  const group = state.groups.find((g) => g.id === id);
  if (!group) return;
  card = null;
  $('sheet-body').replaceChildren();
  card = { id, el: null, signature: null };
  renderCard(group, true);
  if (!$('sheet').open) $('sheet').showModal();
  $('sheet-body').scrollTop = 0;
}
const closeSheet = () => $('sheet').close();
$('sheet').addEventListener('close', () => { card = null; $('sheet-body').replaceChildren(); });
$('sheet-close').onclick = () => closeSheet();
$('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) closeSheet(); });

// --- Hands-free ---
const native = (code) => { try { const n = new Intl.DisplayNames([code], { type: 'language' }).of(code); return n[0].toUpperCase() + n.slice(1); } catch { return langName(code); } };
let autoLook = '';
function renderAuto() {
  const { auto, space } = state;
  $('auto').hidden = !state.drives.length && !auto.rip;
  const look = JSON.stringify([auto, space && [Math.round(space.free / 1e9), space.discs, space.total, space.name, space.away]]);
  if (look === autoLook) return;
  autoLook = look;
  const paused = auto.rip && auto.upload && !auto.accepted;
  const change = async (e) => {
    if (e.target.checked) { e.target.checked = false; openAuto(); return; }
    await act(() => api('PUT', 'auto', { rip: false }));
    notice('Hands-free is off. A disc that is being ripped is finished first');
  };
  const used = space && !space.away ? 1 - space.free / space.total : 0;
  $('auto').className = `panel${auto.rip ? ' on' : ''}`;
  $('auto').replaceChildren(...[h('span', { className: 'badge', icon: 'bolt' }),
    h('div', { className: 'grow' }, h('h2', {}, 'Hands-free'),
      h('p', { className: paused ? 'warn' : 'soft' }, !auto.rip ? 'Just insert discs. The rest happens by itself.' : paused ? 'Your language settings have changed. Movies wait until you accept them. '
        : auto.upload ? 'On. Insert discs. Movies are sent when everything fits.' : 'On. Insert discs, and look through them when you like.', ' ',
      auto.rip && h('button', { type: 'button', className: 'link inline', onclick: openAuto }, paused ? 'Look at them' : 'How it works'))),
    space?.away && h('p', { className: 'room bad' }, `The disk ${space.name} is not connected`),
    space && !space.away && h('div', { className: 'room' }, h('p', {}, h('strong', {}, space.discs ? `Room for about ${space.discs} DVD${space.discs === 1 ? '' : 's'}` : 'No room for more DVDs')),
      h('div', { className: `gauge${space.discs < 1 ? ' full' : space.discs < 4 ? ' low' : ''}`, role: 'img', 'aria-label': `${bytes(space.free)} free of ${bytes(space.total)}` }, h('i', { style: `width:${(used * 100).toFixed(1)}%` })),
      h('p', { className: 'soft' }, `${bytes(space.free)} free of ${bytes(space.total)}${space.name ? ` on ${space.name}` : ''}`)),
    h('input', { type: 'checkbox', role: 'switch', id: 'auto-switch', checked: auto.rip, 'aria-label': 'Hands-free', onchange: change })].filter(Boolean));
}
// Explains it with pictures and few words, and starts only when the user says so.
function openAuto() {
  const { auto } = state;
  const { rules } = auto;
  const step = (name, title, text, tone = '') => h('li', {}, h('span', { className: `big ${tone}`, icon: name }), h('strong', {}, title), h('span', { className: 'soft' }, text));
  const langs = (list) => { const codes = list.split(',').filter(Boolean); return codes.length ? codes.flatMap((c, i) => [i > 0 && icon('forward'), h('span', { className: 'chip' }, h('b', {}, i + 1), native(c))]) : [h('span', { className: 'soft' }, 'No choice')]; };
  const rule = (name, title, ...value) => h('div', { className: 'rule' }, h('span', { icon: name }), h('span', { className: 'what' }, title), h('span', { className: 'langs' }, ...value));
  const needs = h('ul', { className: 'needs' }, ['Right title', 'Right length', 'Your languages', 'No errors', 'Not on the server'].map((t) => h('li', {}, icon('check'), t)));
  const upload = h('input', { type: 'checkbox', role: 'switch', id: 'auto-upload', checked: auto.upload, onchange: () => { more.hidden = !upload.checked; } });
  const more = h('div', { hidden: !auto.upload }, needs, h('p', { className: 'soft' }, 'If just one is missing, the movie waits for you. Shows always wait for you.'));
  openDialog('Hands-free',
    h('ol', { className: 'story' },
      step('disc', 'Insert a DVD', 'In any drive'), step('bolt', 'It rips', 'By itself', 'accent'), step('eject', 'It comes out', 'Insert the next one'), step('moon', 'In the evening', 'Check and send', 'dark')),
    h('ul', { className: 'cases' },
      h('li', {}, h('span', { className: 'big red', icon: 'scratched' }), h('div', {}, h('strong', {}, 'Cannot read the disc?'), h('p', { className: 'soft' }, 'It tries again. Then the disc comes out, and you see it in a list. Clean it and insert it again.'))),
      h('li', {}, h('span', { className: 'big green', icon: 'check' }), h('div', {}, h('strong', {}, 'Already have it?'), h('p', { className: 'soft' }, 'The disc is skipped.')))),
    h('section', { className: 'choices' }, h('div', { className: 'heading' }, h('h3', {}, 'Your languages'), h('button', { type: 'button', className: 'link', onclick: () => { closeDialog(); openSettings('flow'); } }, 'Change')),
      rule('sound', 'Audio', langs(rules.audioLangs)), rule('text', 'Subtitles', langs(rules.subLangs)),
      rule(rules.otherLangs === 'keep' ? 'check' : 'trash', 'Other languages', rules.otherLangs === 'keep' ? 'Kept' : 'Removed'),
      rule('play', 'Subtitles turned on', { auto: 'When the audio is in another language', always: 'Always', never: 'Never' }[rules.subsOn])),
    h('section', { className: 'choices' }, h('label', { className: 'toggle' }, h('span', { className: 'big accent', icon: 'upload' }), h('span', { className: 'grow' }, h('strong', {}, 'Send movies by itself'), h('span', { className: 'soft block' }, 'Only when all of this fits')), upload), more),
    h('div', { className: 'buttons go' }, h('button', { type: 'button', onclick: closeDialog }, icon('close'), 'Cancel'),
      h('button', { type: 'button', className: 'primary', id: 'auto-go', onclick: () => act(async () => { await api('PUT', 'auto', { rip: true, upload: upload.checked, rules }); closeDialog(); }) }, icon('check'), auto.rip ? 'Yes, save' : 'Yes, start')));
}
// Discs to clean and insert again, and those that were skipped.
function discRow(d) {
  const skipped = d.state === 'skipped';
  const which = d.missing.map((m) => (m.episode ? `S${String(m.season).padStart(2, '0')}E${String(m.episode).padStart(2, '0')}` : `title ${m.label ?? m.title + 1}`)).join(', ');
  const what = skipped ? `Skipped: ${d.reason.toLowerCase()}` : !d.missing.length ? 'The disc could not be read' : `${d.missing.length} of ${d.total} ${d.total === 1 ? 'title' : 'titles'} missing or damaged: ${which}`;
  const when = new Date(d.time).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return h('li', { className: 'disc' }, h('span', { className: `big ${skipped ? 'green' : 'red'}`, icon: skipped ? 'check' : 'scratched' }),
    h('div', { className: 'grow' }, h('p', { className: 'name' }, d.title ? `${d.title} · ${d.label}` : d.label || 'Disc without a name'), h('p', { className: skipped ? 'soft' : 'warn' }, what),
      h('p', { className: 'soft' }, [d.drive, when, !skipped && d.missing.length > 0 && d.reason].filter(Boolean).join(' · ')),
      !skipped && h('p', { className: 'soft' }, d.missing.length ? 'Clean the disc and insert it again. Only what is missing is ripped.' : 'Clean the disc and insert it again, or try another drive.')),
    h('button', { type: 'button', className: 'icon', icon: 'close', title: 'Remove from the list', 'aria-label': `Remove ${d.label || 'the disc'} from the list`, onclick: () => act(() => api('DELETE', `discs/${d.id}`)) }));
}

// How full the disks are that the films end up on.
let serverLook = '';
function renderServer() {
  const { server } = state;
  const look = JSON.stringify(server.map((d) => [d.names, Math.round(d.free / 1e8), Math.round(d.used / 1e8)]));
  $('server-space').hidden = !server.length;
  if (look === serverLook) return;
  serverLook = look;
  $('server-space').replaceChildren(...server.map(({ names, free, used }) => {
    const total = free + used;
    return h('div', {}, h('div', { className: 'ends' }, h('strong', {}, server.length > 1 ? names.join(', ') : 'Space in your library'), h('span', {}, `${bytes(free)} free`)),
      h('div', { className: `gauge${free < 10e9 ? ' full' : free < 50e9 ? ' low' : ''}`, role: 'img', 'aria-label': `${bytes(used)} used of ${bytes(total)}` }, h('i', { style: `width:${(used / total * 100).toFixed(1)}%` })),
      h('div', { className: 'ends soft small' }, h('span', {}, `${bytes(used)} used of ${bytes(total)}`), h('span', {}, `${Math.round(used / total * 100)}%`)));
  }));
}

const OFF = 'The machine has been turned off. Press its power button to use it again.';
function renderPower({ off, left }) {
  const show = !off && left !== null;
  if (show && $('power').hidden) $('power').replaceChildren(h('span', {}), h('button', { onclick: () => act(() => api('POST', 'awake')) }, 'Keep it on'));
  $('power').hidden = !show;
  if (show) {
    const text = left > 60 ? `Nothing is going on, so the machine turns off in ${Math.ceil(left / 60)} minutes.` : 'Nothing is going on, so the machine turns off in less than a minute.';
    if ($('power').firstChild.textContent !== text) $('power').firstChild.textContent = text;
  }
  if (off) notice(OFF, { sticky: true });
}
function render() {
  renderPower(state.power);
  const needs = needsYou();
  renderRing(needs.length);
  if (view === 'home') renderHome(needs);
  if (view === 'add') { renderDrives(); renderAuto(); renderServer(); }
  if (view === 'library') renderLibrary();
  if (card) { const group = state.groups.find((g) => g.id === card.id); if (group) renderCard(group); else closeSheet(); }
  if (listing && listing.look !== listLook(listing.kind)) openList(listing.kind, listing.key);
}
let offline = false;
let failing = null; // since when nothing has come through
let build = null; // the version of this page
let asked = 0;
let shown = 0;
let asking = 0;
const PATIENCE = 8000; // a phone often loses a request or two, for example when it wakes up
async function poll() {
  if (!PAGES.includes(view) || updating) { failing = null; if (offline) { offline = false; notice(); } return; }
  const turn = ++asked;
  asking++;
  try {
    const fresh = await api('GET', 'state', null, false, AbortSignal.timeout(10000));
    failing = null;
    if (offline) { offline = false; notice(); }
    if (turn < shown) return; // a newer answer came first
    shown = turn;
    state = fresh;
  } catch (e) {
    if (e.status || document.hidden) return;
    failing ??= Date.now();
    if (!state?.power.off && Date.now() - failing < PATIENCE) return;
    offline = true;
    notice(state?.power.off ? OFF : 'No connection to JellyMaker. Retrying ...', { sticky: true });
    return;
  } finally { asking--; }
  build ??= state.build;
  // JellyMaker has been updated. On a home screen there is no button for loading the page again.
  if (state.build !== build && !document.querySelector('dialog[open]') && !document.activeElement?.matches('input, select') && !document.querySelector('.save:not([hidden])') && !local.length) { location.reload(); return; }
  render();
}
setInterval(() => { if (!asking) poll(); }, 1000);
document.addEventListener('visibilitychange', () => { failing = null; if (!document.hidden) poll(); }); // a phone stops the clock meanwhile

// --- Settings ---
const LANGUAGES = ['da', 'en', 'sv', 'no', 'fi', 'is', 'de', 'fr', 'es', 'it', 'nl', 'pt', 'pl', 'cs', 'hu', 'el', 'tr', 'ru', 'ar', 'ja', 'ko', 'zh'];
// Titles come in one of these languages. The browser's own language is chosen the first time.
const LOCALES = { 'en-US': 'en', 'da-DK': 'da', 'sv-SE': 'sv', 'no-NO': 'no', 'fi-FI': 'fi', 'is-IS': 'is', 'de-DE': 'de', 'fr-FR': 'fr', 'es-ES': 'es', 'it-IT': 'it', 'nl-NL': 'nl', 'pt-PT': 'pt', 'pt-BR': 'pt-BR', 'pl-PL': 'pl', 'cs-CZ': 'cs', 'hu-HU': 'hu', 'el-GR': 'el', 'tr-TR': 'tr', 'ru-RU': 'ru', 'ar-SA': 'ar', 'ja-JP': 'ja', 'ko-KR': 'ko', 'zh-CN': 'zh' };
function browserLanguage() {
  const wanted = navigator.language.replace(/^(nb|nn)\b/, 'no');
  const code = wanted.slice(0, 2);
  const language = Object.keys(LOCALES).find((l) => l === wanted) ?? Object.keys(LOCALES).find((l) => l.startsWith(code)) ?? 'en-US';
  const langs = [...new Set([language.slice(0, 2), 'en'])].join(',');
  return { language, audioLangs: langs, subLangs: langs };
}
// Priority list. The value is kept in a hidden field as "da,en".
function priorityList(name, value, changed) {
  const input = h('input', { type: 'hidden', name, value });
  const box = h('ol', { className: 'priority' });
  const add = h('select', { id: `add-${name}`, 'aria-label': 'Add language', onchange: () => { set([...get(), add.value]); add.focus(); } });
  const get = () => input.value.split(',').filter(Boolean);
  const set = (list) => { input.value = list.join(','); draw(); changed(); };
  const move = (i, by) => { const list = get(); [list[i], list[i + by]] = [list[i + by], list[i]]; set(list); box.children[i + by].querySelector('button:enabled')?.focus(); };
  function draw() {
    const list = get();
    const tool = (name, text, disabled, onclick) => h('button', { type: 'button', className: 'icon', icon: name, title: text, 'aria-label': text, disabled, onclick });
    box.replaceChildren(...list.map((code, i) => h('li', {}, h('span', {}, `${i + 1}. ${langName(code)}`),
      tool('up', `Move ${langName(code)} up`, i === 0, () => move(i, -1)), tool('down', `Move ${langName(code)} down`, i === list.length - 1, () => move(i, 1)),
      tool('close', `Remove ${langName(code)}`, false, () => set(list.filter((c) => c !== code))))));
    add.replaceChildren(h('option', { value: '' }, 'Add language'), ...LANGUAGES.filter((c) => !list.includes(c)).map((c) => h('option', { value: c }, langName(c))));
  }
  draw();
  return h('div', {}, input, box, add);
}
// Shows the connected DVD drives and updates by itself when one is plugged in.
function drivePicker(value, changed) {
  const input = h('input', { type: 'hidden', name: 'dvdDrive', value });
  const box = h('div', { role: 'radiogroup', 'aria-label': 'DVD drive' });
  let drawn = '';
  function draw(drives) {
    const signature = JSON.stringify([drives, input.value]);
    if (signature === drawn) return;
    drawn = signature;
    const focused = box.contains(document.activeElement) ? document.activeElement.value : null;
    const missing = input.value !== 'auto' && !drives.some((d) => d.id === input.value);
    const choose = drives.length > 1 || input.value !== 'auto';
    const row = (id, name, text, tone = 'soft') => h(choose ? 'label' : 'div', { className: 'drive' },
      choose && h('input', { type: 'radio', name: 'drive-choice', value: id, checked: input.value === id, onchange: () => { input.value = id; changed(); draw(drives); } }),
      h('span', { className: 'badge', icon: 'disc' }),
      h('span', { className: 'grow' }, h('span', { className: 'name' }, name), h('span', { className: tone }, text)));
    box.replaceChildren(...[
      choose && row('auto', 'Automatic', 'Uses all drives, and they can rip at the same time'),
      ...drives.map((d) => row(d.id, d.name, d.error ?? [d.usb ? 'USB' : 'Built-in', d.disc === null ? 'No disc' : `Disc: ${d.disc || 'no name'}`].join(' · '), d.error ? 'bad' : 'good')),
      missing && row(input.value, 'Chosen drive', 'Not connected', 'warn'),
      !drives.length && !missing && h('div', { className: 'drive' }, h('span', { className: 'badge', icon: 'disc' }),
        h('span', { className: 'grow' }, h('span', { className: 'name' }, 'No DVD drive found'), h('span', { className: 'soft' }, 'Connect it to a USB port on the machine JellyMaker runs on. It appears here by itself.'))),
    ].filter(Boolean));
    if (focused) [...box.querySelectorAll('input')].find((i) => i.value === focused)?.focus();
  }
  const refresh = async () => { try { draw(await api('GET', 'drives')); } catch { /* the next try is in a moment */ } };
  refresh();
  const timer = setInterval(() => { if (!box.isConnected) clearInterval(timer); else if (box.offsetParent) refresh(); }, 3000);
  return h('div', {}, input, box);
}
// Where rips and files are kept until they have been sent. Takes effect at once.
function diskPicker() {
  const box = h('div', { className: 'panel group', role: 'radiogroup', 'aria-label': 'Where to keep files', oninput: (e) => e.stopPropagation(), onchange: (e) => e.stopPropagation() }); // not part of what Save changes saves
  let drawn = '';
  let working = null;
  const run = async (text, path, done, body) => {
    working = text;
    drawn = '';
    await refresh();
    try { await api('POST', path, body); notice(done); } catch (e) { notice(e.message); }
    working = null;
    drawn = '';
    await refresh();
  };
  // Shows what is on the disk, and erases it only when the user has typed the word.
  async function ask(disk, title) {
    working = `Looking at what is on ${title} ...`;
    drawn = '';
    refresh();
    let seen;
    try { seen = await api('POST', `disks/${disk}/look`); } catch (e) { notice(e.message); return; } finally { working = null; drawn = ''; refresh(); }
    const go = h('button', { type: 'submit', className: 'erase', disabled: true }, 'Format as exFAT');
    const word = h('input', { id: 'erase-word', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, oninput: () => { go.disabled = word.value.trim().toUpperCase() !== 'ERASE'; } });
    const { files } = seen;
    openDialog('Format this disk as exFAT?',
      h('div', { className: 'victim' }, h('span', { className: 'big red', icon: 'warn' }), h('div', {}, h('p', { className: 'name' }, [seen.name, seen.model, bytes(seen.size)].filter(Boolean).join(' · ')), h('p', { className: 'bad' }, 'Everything on it is deleted and cannot be brought back.'))),
      files.length ? h('div', {}, h('p', {}, h('strong', {}, `On the disk now${seen.used ? ` (${bytes(seen.used)})` : ''}:`)), h('ul', { className: 'contents' }, files.slice(0, 12).map((f) => h('li', {}, icon('folder'), h('span', {}, f)))), files.length > 12 && h('p', { className: 'soft' }, `and ${files.length > 199 ? 'many' : files.length - 12} more`)) : null,
      seen.unknown && h('p', { className: 'warn' }, 'There is something on the disk that JellyMaker cannot read. Look at it on another computer first if you are not sure.'),
      !files.length && !seen.unknown && h('p', { className: 'soft' }, 'No files were found on it.'),
      h('p', { className: 'soft' }, 'Windows and Mac can also read exFAT. New files are kept on the disk from then on.'),
      h('form', { onsubmit: (e) => { e.preventDefault(); if (go.disabled) return; closeDialog(); run(`Formatting ${title}. Do not unplug it ...`, `disks/${disk}/format`, 'The disk is formatted and in use', { print: seen.print, confirm: 'ERASE' }); } },
        h('label', { htmlFor: 'erase-word' }, 'Type ERASE to go on'), word,
        h('div', { className: 'buttons go' }, h('button', { type: 'button', onclick: closeDialog }, 'Cancel'), go)));
    word.focus();
  }
  // What JellyMaker keeps on a disk, and why it is still there.
  async function showFiles(id, title) {
    let seen;
    try { seen = await api('GET', `disks/${id || 'own'}/contents`); } catch (e) { notice(e.message); return; }
    const left = seen.files.filter((f) => f.kind === 'left');
    const date = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const why = (f) => ({
      reformat: 'Being made, or waiting for you', texts: 'Kept until you clear the list of what is done, so that you can correct them',
      review: 'Waits for you on Home', queued: 'Waiting to be sent', ripping: 'Being ripped now',
      copy: f.deleteAt ? (f.deleteAt <= Date.now() ? 'Sent. The copy is deleted in a moment' : `Sent. The copy is deleted ${date(f.deleteAt)}`) : 'Sent. The copy is kept until you remove it',
      left: `Not used by JellyMaker any more${f.changed ? `. From ${date(f.changed)}` : ''}`,
    })[f.kind];
    const name = (f) => f.name ?? (f.kind === 'ripping' || f.rip ? (f.kind === 'left' ? 'A rip that was interrupted' : 'Rip in progress') : `Left over file ${f.id.slice(0, 8)}`);
    const clean = async (e) => {
      e.target.disabled = true;
      try { await api('POST', `disks/${id || 'own'}/clean`, { ids: left.map((f) => f.id) }); notice('Deleted'); } catch (err) { notice(err.message); }
      drawn = '';
      refresh();
      showFiles(id, title);
    };
    openDialog(`Files on ${id ? title : "this machine's own disk"}`,
      seen.files.length ? h('ul', { className: 'kept' }, seen.files.map((f) => h('li', {}, h('div', { className: 'ends' }, h('strong', {}, name(f)), h('span', {}, bytes(f.size))), h('p', { className: f.kind === 'left' ? 'warn' : 'soft' }, why(f)))))
        : h('p', {}, 'JellyMaker has no files here.'),
      id && seen.other > 0 && h('p', { className: 'soft' }, seen.other < 1e9 ? `The disk itself uses ${bytes(seen.other)} to keep track of its files. That is normal.` : `${bytes(seen.other)} is used by other things on the disk, outside JellyMaker's folder.`),
      h('div', { className: 'buttons go' }, h('button', { type: 'button', onclick: closeDialog }, 'Close'),
        left.length > 0 && h('button', { type: 'button', className: 'danger', onclick: clean }, `Delete unused (${bytes(left.reduce((sum, f) => sum + f.size, 0))})`)));
  }
  function draw({ chosen, name, own, disks }) {
    const signature = JSON.stringify([chosen, own.files, Math.round(own.free / 1e8), disks.map((d) => ({ ...d, free: Math.round(d.free / 1e8) })), working]);
    if (signature === drawn) return;
    drawn = signature;
    const types = { ntfs: 'NTFS', exfat: 'exFAT', vfat: 'FAT32' };
    const about = (d) => [d.usb ? 'USB' : 'Built-in', d.model !== d.name && d.model, types[d.type] ?? d.type];
    const files = (n) => n > 0 && `${n} file${n === 1 ? '' : 's'} here`;
    const row = (id, title, text, { tone = 'soft', off, release, format, files: look } = {}) => h('div', { className: 'drive' }, h('label', { className: 'pick' },
      h('input', { type: 'radio', name: 'disk-choice', value: id, checked: chosen === id, disabled: off || working !== null, onchange: () => run(`Connecting ${title} ...`, `disks/${id || 'own'}/use`, `New files are kept on ${id ? title : "this machine's own disk"}`) }),
      h('span', { className: 'badge', icon: id ? 'server' : 'system' }),
      h('span', { className: 'grow' }, h('span', { className: 'name' }, title), h('span', { className: tone }, text.filter(Boolean).join(' · ')))),
    look && h('button', { type: 'button', disabled: working !== null, onclick: () => showFiles(id, title) }, 'Show files'),
    release && h('button', { type: 'button', disabled: working !== null, onclick: () => run(`Disconnecting ${title} ...`, `disks/${id}/release`, `You can unplug ${title} now`) }, 'Disconnect'),
    format && h('button', { type: 'button', className: 'danger', disabled: working !== null, onclick: () => ask(format, title) }, 'Format'));
    box.replaceChildren(...[
      row('', "This machine's own disk", [`${bytes(own.free)} free of ${bytes(own.size)}`, 'Debian runs from this one', own.model, files(own.files)], { files: true }),
      ...disks.map((d) => row(d.id ?? d.device, d.name, d.problem ? [bytes(d.size), ...about(d), d.problem] : d.connected ? [`${bytes(d.free ?? 0)} free of ${bytes(d.size)}`, ...about(d), files(d.files)]
        : [bytes(d.size), ...about(d), d.resting ? 'Can be unplugged' : 'Ready to use'], { tone: d.problem ? 'warn' : 'soft', off: Boolean(d.problem), release: d.connected, files: d.connected, format: d.format && !d.connected && d.disk })),
      chosen && !disks.some((d) => d.id === chosen) && row(chosen, name, ['Not connected. Nothing is ripped until it is back, or you choose another'], { tone: 'warn' }),
      working && h('p', { className: 'drive soft', role: 'status' }, working),
    ].filter(Boolean));
  }
  const refresh = async () => { try { draw(await api('GET', 'disks')); } catch { /* the next try is in a moment */ } };
  refresh();
  const timer = setInterval(() => { if (!box.isConnected) clearInterval(timer); else if (box.offsetParent && working === null) refresh(); }, 3000);
  return box;
}
function libraryList(saved, changed, browse) {
  const rows = [];
  const list = h('div', {});
  const add = ({ id, name = '', type = 'movie', path = '' } = {}) => {
    const label = h('input', { value: name, placeholder: 'Name', 'aria-label': 'Library name', maxLength: 60 });
    const kind = h('select', { 'aria-label': 'Content' }, h('option', { value: 'movie' }, 'Movies'), h('option', { value: 'tv' }, 'Shows'));
    kind.value = type;
    const folder = h('input', { value: path, placeholder: 'Folder', 'aria-label': 'Folder', autocomplete: 'off' });
    const row = { read: () => ({ id, name: label.value, type: kind.value, path: folder.value }), label };
    row.el = h('div', { className: 'setting lib' }, label, kind, h('div', { className: 'with' }, folder, h('button', { type: 'button', onclick: () => browse(folder, folder.value) }, 'Browse')),
      h('button', { type: 'button', className: 'icon', icon: 'trash', title: 'Remove', 'aria-label': 'Remove library', onclick: () => { rows.splice(rows.indexOf(row), 1); row.el.remove(); changed(); } }));
    rows.push(row);
    list.append(row.el);
    return row;
  };
  saved.forEach(add);
  return {
    read: () => rows.map((r) => r.read()),
    el: h('div', { className: 'panel group' }, list, h('div', { className: 'setting' }, h('div', {}, h('button', { type: 'button', onclick: () => { add().label.focus(); changed(); } }, 'Add library')))),
  };
}
const INSTALL = 'wget -qO- https://raw.githubusercontent.com/palletodap/jellymaker/HEAD/install.sh | sudo bash';
let updateTimer;
let updating = false; // the program goes away for a moment, and that is no problem
// `watch` is set while an update or a restart is under way; the app goes away for a moment and comes back.
// Disk space and how the machine is doing. Kept up to date while the page is open.
async function renderSystem(box, onCopies) {
  if (!box.isConnected || box.closest('[hidden]')) return;
  let s = null;
  try { s = await api('GET', 'system'); } catch (e) { if (!box.children.length) box.replaceChildren(h('p', { className: 'bad' }, e.message)); }
  if (s) {
    const { disk, memory } = s;
    const parts = [['copies', 'Local copies', disk.copies], ['waiting', 'Not sent yet', disk.waiting], ['other', 'Debian and programs', disk.other], ['free', 'Free', disk.free]];
    const bar = h('div', { className: 'space', role: 'img', 'aria-label': `${bytes(disk.free)} free of ${bytes(disk.total)}` }, parts.slice(0, 3).map(([id, , size]) => {
      const part = h('span', { className: id });
      part.style.width = `${size / disk.total * 100}%`;
      return part;
    }));
    const days = Math.floor(s.uptime / 86400);
    const hours = Math.floor(s.uptime / 3600) % 24;
    const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    const facts = [['Model', s.model], ['Address', s.addresses.join(', ')], ['System', s.system], ['Processor', s.processor],
      ['Processor use', s.load !== null && `${s.load}%`], ['Temperature', s.temperature !== null && `${s.temperature} °C`],
      ['Memory', `${bytes(memory.total - memory.free)} used of ${bytes(memory.total)}`],
      ['Running for', days ? `${count(days, 'day')}, ${count(hours, 'hour')}` : hours ? count(hours, 'hour') : count(Math.max(1, Math.floor(s.uptime / 60)), 'minute')]];
    const hadFocus = box.contains(document.activeElement);
    box.replaceChildren(
      h('div', { className: 'panel box' }, h('p', { className: 'name' }, `${bytes(disk.free)} free of ${bytes(disk.total)}`), bar,
        h('ul', { className: 'legend' }, parts.filter(([id, , size]) => id === 'free' || size > 1e6).map(([id, name, size]) => h('li', {}, h('i', { className: id }), `${name} `, h('span', { className: 'soft' }, bytes(size))))),
        disk.free < 10e9 && h('p', { className: 'warn' }, 'There may not be room for another DVD, which can take up to 9 GB.'),
        disk.copies > 0 && h('p', {}, h('button', { type: 'button', className: 'link', onclick: onCopies }, 'Choose how long local copies are kept'))),
      h('dl', { className: 'panel facts' }, facts.filter(([, value]) => value).map(([name, value]) => h('div', {}, h('dt', {}, name), h('dd', {}, value)))));
    if (hadFocus) box.querySelector('button')?.focus();
  }
  clearTimeout(systemTimer);
  systemTimer = setTimeout(() => renderSystem(box, onCopies), 5000);
}
let systemTimer;
async function renderUpdate(box, { check, watch } = {}) {
  clearTimeout(updateTimer);
  updating = Boolean(watch) && box.isConnected;
  const again = (options) => { updateTimer = setTimeout(() => { if (box.isConnected) renderUpdate(box, options); else updating = false; }, 2000); };
  let u;
  try { u = await api('GET', `update${check ? '?check' : ''}`); } catch (e) {
    if (!watch || e.status === 401) { box.replaceChildren(h('p', { className: 'bad' }, e.message)); return; }
    watch.away = true;
    box.replaceChildren(h('p', {}, watch.restart ? 'The machine is restarting ...' : 'JellyMaker is restarting ...'), h('progress', { 'aria-label': 'Working' }));
    return again({ watch });
  }
  if (u.running) {
    updating = true;
    box.replaceChildren(h('p', {}, `Updating: ${u.step.replace(/^\d\/\d /, '')}`), h('progress', { 'aria-label': 'Updating' }), h('p', { className: 'soft' }, 'This can take several minutes. You can close the page; it continues by itself.'));
    return again({ watch: watch ?? {} });
  }
  if (watch?.restart && !watch.away) return again({ watch });
  if (watch && !watch.restart && u.result !== 'failed') { sessionStorage.setItem('updated', u.result); location.reload(); return; } // the page itself may be new
  const start = async (what, question) => {
    if (!confirm(question)) return;
    try { await api('POST', what); renderUpdate(box, { watch: { restart: what === 'restart' } }); } catch (e) { notice(e.message); }
  };
  const failed = { failed: 'The last update did not succeed. Try again in a little while.', partial: 'JellyMaker was updated, but Debian was not. Try again in a little while.' }[u.result];
  const status = u.error ?? (u.changes === null ? 'The installed version is unknown.' : u.changes.length ? 'A new version of JellyMaker is ready.' : 'JellyMaker is up to date.');
  box.replaceChildren(...[
    h('div', { className: 'panel box' }, h('p', { className: 'name' }, status),
      u.changes?.length > 0 && h('ul', { className: 'news' }, u.changes.slice(0, 12).map((c) => h('li', {}, c))),
      h('p', { className: 'soft' }, [u.version && `Installed version: ${u.version.slice(0, 7)}`, u.finished && u.result !== 'failed' && `last updated ${new Date(u.finished).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })}`].filter(Boolean).join(', '))),
    failed && h('p', { className: 'bad' }, failed),
    failed && u.log.length > 0 && h('details', {}, h('summary', {}, 'Details'), h('pre', {}, u.log.join('\n'))),
    u.restart && h('p', { className: 'warn' }, 'Restart the machine to finish updating Debian.'),
    u.supported ? h('div', { className: 'buttons' },
      h('button', { type: 'button', className: u.restart && !u.changes?.length ? '' : 'primary', onclick: () => start('update', 'Update JellyMaker and Debian now? What is being sent pauses, and goes on afterwards.') }, 'Update now'),
      h('button', { type: 'button', className: u.restart && !u.changes?.length ? 'primary' : '', onclick: () => start('restart', 'Restart the machine now? What is being sent goes on afterwards.') }, 'Restart machine'),
      h('button', { type: 'button', className: 'link', onclick: () => renderUpdate(box, { check: true }) }, 'Check again'))
      : h('div', {}, h('p', {}, 'Run this once on the machine. After that, you can update from here.'), h('pre', {}, INSTALL)),
  ].filter(Boolean));
}
let tab = null; // the part of the settings that is open, or none for the overview
const openSettings = (id = null) => { tab = id; showSettings().catch((e) => notice(e.message)); };
async function showSettings() {
  const v = await api('GET', 'settings');
  const save = h('div', { className: 'save', hidden: true }, h('button', { className: 'primary' }, 'Save changes'));
  const changed = () => { save.hidden = false; };
  const row = (text, control) => h('div', { className: 'setting' }, control.id ? h('label', { htmlFor: control.id }, text) : h('span', {}, text), control);
  const input = (name, props = {}) => h(props.tag ?? 'input', { name, id: `set-${name}`, value: v[name] ?? '', autocomplete: 'off', placeholder: v.saved[name] ? 'Saved' : '', ...props });
  const secret = (name) => input(name, { type: 'password', autocomplete: 'new-password' });
  const choice = (name, options) => {
    const list = h('select', { name, id: `set-${name}` }, Object.entries(options).map(([value, text]) => h('option', { value }, text)));
    list.value = v[name];
    return list;
  };
  const group = (...rows) => h('div', { className: 'panel group' }, rows);
  const pane = (id, title, text, ...content) => h('section', { className: 'pane', 'data-tab': id }, h('h2', {}, title), h('p', { className: 'soft' }, text), content);
  const read = () => ({ ...Object.fromEntries(new FormData(form)), libraries: libraries.read(), forgetHostKey: forget?.checked });
  const tester = (what, text) => {
    const out = h('span', { role: 'status' });
    return h('div', { className: 'test' }, h('button', { type: 'button', onclick: async () => {
      out.className = 'soft'; out.textContent = 'Testing ...';
      try { out.textContent = (await api('POST', `test/${what}`, read())).message; out.className = 'good'; } catch (e) { out.textContent = e.message; out.className = 'bad'; }
    } }, text), out);
  };
  async function browse(field, path) {
    try {
      const { path: at, dirs } = await api('POST', 'browse', { path, settings: read() });
      const join = (d) => `${at.replace(/\/$/, '')}/${d}`;
      openDialog('Choose folder', h('p', { className: 'name' }, at),
        h('div', { className: 'dirs' }, at !== '/' && h('button', { type: 'button', icon: 'back', onclick: () => browse(field, at.replace(/\/[^/]+\/?$/, '') || '/') }, 'Back'),
          dirs.map((d) => h('button', { type: 'button', icon: 'folder', onclick: () => browse(field, join(d)) }, d))),
        h('div', { className: 'end' }, h('button', { type: 'button', onclick: closeDialog }, 'Cancel'),
          h('button', { type: 'button', className: 'primary', onclick: () => { field.value = at; changed(); closeDialog(); } }, 'Choose folder')));
    } catch (e) { notice(e.message); }
  }
  const libraries = libraryList(v.libraries, changed, browse);

  const storage = choice('storage', { sftp: 'Server over SFTP', local: 'This machine' });
  const forget = v.hostKey ? h('input', { type: 'checkbox', role: 'switch', id: 'forget' }) : null;
  const sftp = h('div', {},
    group(row('Server', input('host', { placeholder: '192.168.1.20' })), row('Port', input('port', { inputMode: 'numeric' })), row('Username', input('username')), row('Password', secret('password'))),
    h('details', {}, h('summary', {}, 'Advanced'),
      group(row('Private SSH key', input('privateKey', { tag: 'textarea' })), row('Key passphrase', secret('passphrase')),
        forget && h('div', { className: 'setting' }, h('label', { htmlFor: 'forget' }, 'Forget the server key', h('p', { className: 'soft' }, v.hostKey)), h('span', { className: 'toggle' }, forget)))));
  const toggle = () => { sftp.hidden = storage.value !== 'sftp'; };
  storage.addEventListener('change', toggle);
  toggle();
  const folders = { none: 'Title (year)', tmdb: 'Title (year) [tmdbid-12345]', imdb: 'Title (year) [imdbid-tt1234567]' };

  const form = h('form', { oninput: changed, onchange: changed, onsubmit: async (e) => {
    e.preventDefault();
    try { await api('PUT', 'settings', read()); notice('Settings saved'); await showSettings(); } catch (err) { notice(err.message); }
  } },
  pane('connection', 'Connection', 'Where movies and shows are stored. Use the same details as in your SFTP program, such as FileZilla.',
    group(row('Location', storage)), sftp, tester('storage', 'Test connection')),
  pane('libraries', 'Libraries', 'The folders your Jellyfin libraries use, as seen on the server. Add as many as you like. A title goes to the library that already has it, or else to the first of its kind, and you can always choose another.',
    libraries.el, tester('storage', 'Test folders')),
  pane('titles', 'Titles', 'Titles and posters are looked up on TMDB. Here you also choose what folders and files are called.',
    group(h('div', { className: 'setting' }, h('label', { htmlFor: 'set-tmdbKey' }, 'TMDB key', h('p', { className: 'soft' }, 'Free. Create it on ', h('a', { href: 'https://www.themoviedb.org/settings/api', target: '_blank', rel: 'noreferrer' }, 'TMDB'), ' after logging in.')), secret('tmdbKey')), row('Title language', choice('language', Object.fromEntries(Object.entries(LOCALES).map(([locale, code]) => [locale, langName(code)]))))),
    group(row('Movie folders', choice('movieIds', folders)), row('Show folders', choice('showIds', folders)), row('Episode files', choice('episodeTitles', { on: 'Show (year) S01E02 - Episode title', off: 'Show (year) S01E02' }))), tester('tmdb', 'Test TMDB')),
  pane('dvd', 'DVD', 'Drives are found automatically. Nothing is ripped until you say so, unless hands-free is on.',
    h('div', { className: 'panel group' }, drivePicker(v.dvdDrive, changed)),
    group(h('div', { className: 'setting' }, h('label', { htmlFor: 'set-makemkvKey' }, 'MakeMKV key', h('p', { className: 'soft' }, 'Get the free beta key on the ', h('a', { href: 'https://forum.makemkv.com/forum/viewtopic.php?f=5&t=1053', target: '_blank', rel: 'noreferrer' }, 'MakeMKV forum'), '. It changes now and then.')), secret('makemkvKey'))),
    tester('dvd', 'Test drive'),
    h('p', { className: 'soft' }, 'Your languages, and how discs are saved, are under Workflow.')),
  pane('flow', 'Workflow', 'What happens when you do not choose anything else. You can always change it for one disc or one film, also while it is being worked on.',
    h('h3', {}, 'Discs'), h('p', { className: 'soft' }, 'As on the disc saves everything in an MKV file, and changes nothing. My preferences are what you choose below. Hands-free cannot ask, so it uses My preferences.'),
    group(row('How a disc is saved', choice('discWay', { ask: 'Ask before each rip', mine: 'My preferences', disc: 'As on the disc' }))),
    h('h3', {}, 'My preferences'), h('p', { className: 'soft' }, 'Browsers cannot play what is on a DVD without Jellyfin converting it. JellyMaker can do it once, before the film is sent: choose Plays everywhere. The first of your languages that is on the disc becomes the default.'),
    group(row('File type', choice('ripFormat', FORMATS)), row('Audio', priorityList('audioLangs', v.audioLangs, changed)), row('Subtitles', priorityList('subLangs', v.subLangs, changed)),
      row('Other languages', choice('otherLangs', { keep: 'Keep, after yours', drop: 'Remove, except the original language' })),
      row('Turn on subtitles', choice('subsOn', { auto: 'When the audio is in another language', always: 'Always', never: 'Never' })), row('Subtitles are hard to read', choice('hardSubs', { send: 'Send it, and tell me', ask: 'Wait for me' }))),
    h('h3', {}, 'Films from your library'), h('p', { className: 'soft' }, 'For what you make playable under Library.'),
    group(row('When it is ready', choice('whenReady', { many: 'Send it, if I chose several', always: 'Send it', check: 'Send it, if all is well', ask: 'Wait for me' })), row('The original', choice('original', { one: 'Replace it', both: 'Keep it too' })),
      row('Audio', choice('keepAudio', { all: 'All', mine: 'My languages, and the original' })), row('Subtitles', choice('keepSubs', { mine: 'My languages', all: 'All' }))),
    h('p', { className: 'soft' }, 'If all is well: it waits for you when many of its subtitles were hard to read, or some of yours are missing. ', `Your languages are ${[...new Set([v.audioLangs, v.subLangs].flatMap((l) => l.split(',').filter(Boolean)))].map(bothNames).join(', ') || 'not chosen yet'}. You choose them above, under My preferences.`)),
  pane('jellyfin', 'Jellyfin', 'Optional. With an address and a key, Jellyfin is asked to scan when a film or the last episode on its way has been sent, and only the libraries that got something new. Create the key in Jellyfin under Dashboard, API Keys.',
    group(h('div', { className: 'setting' }, h('label', { htmlFor: 'set-trickplay' }, 'Timeline images (trickplay)', h('p', { className: 'soft' }, 'For each library in Jellyfin, turn on trickplay, "Save trickplay images next to media" and "Extract trickplay images during the library scan".')), choice('trickplay', { on: 'Make them here', off: 'Leave it to Jellyfin' }))),
    group(row('Address', input('jellyfinUrl', { placeholder: 'http://192.168.1.20:8096' })), row('API key', secret('jellyfinKey'))), tester('jellyfin', 'Test Jellyfin')),
  pane('copies', 'Storage', 'Where rips and files are kept until they have been sent. Plug in a bigger disk if you need more room, and choose it here. Nothing on it is deleted: files go in a folder called JellyMaker.',
    diskPicker(), h('p', { className: 'soft' }, 'Files stay on the disk they are on, so you can change disk at any time. Press Disconnect before you unplug or format one.'),
    h('h3', {}, 'After they have been sent'), h('p', { className: 'soft' }, 'How long a file is kept here after it has been sent. This also applies to copies already here.'),
    group(row('Delete the copy', choice('keepDays', { 0: 'Immediately', 1: 'After 1 day', 3: 'After 3 days', 7: 'After 7 days', 14: 'After 14 days', 30: 'After 30 days', forever: 'Never' })))),
  save);
  const passwords = h('form', { onsubmit: async (e) => {
    e.preventDefault();
    try { await api('POST', 'password', Object.fromEntries(new FormData(e.target))); e.target.reset(); notice('Password changed'); } catch (err) { notice(err.message); }
  } }, pane('password', 'Password', 'The one you use to log in to JellyMaker.',
    group(row('Current', h('input', { type: 'password', id: 'pw-current', name: 'current', required: true, autocomplete: 'current-password' })),
      row('New', h('input', { type: 'password', id: 'pw-new', name: 'password', required: true, minLength: 8, placeholder: 'At least 8 characters', autocomplete: 'new-password' }))),
    h('div', { className: 'end' }, h('button', { className: 'primary' }, 'Change password'))));

  const idle = h('select', { id: 'idle-off', onchange: async () => {
    try { await api('PUT', 'settings', { idleOff: idle.value }); v.idleOff = idle.value; notice('Settings saved'); } catch (e) { idle.value = v.idleOff; notice(e.message); }
  } }, Object.entries({ 0: 'Never', 30: 'After 30 minutes', 60: 'After 1 hour', 120: 'After 2 hours', 240: 'After 4 hours' }).map(([value, text]) => h('option', { value }, text)));
  idle.value = v.idleOff;
  const turnOff = async () => {
    if (!confirm('Turn the machine off now? Everything in the list is kept, and goes on when you turn it on again with its power button.')) return;
    try { await api('POST', 'poweroff'); show('home'); } catch (e) { notice(e.message); }
  };
  const updates = h('div', { id: 'update' });
  const machine = h('div', { id: 'system' });
  const systemPane = pane('system', 'System', 'Disk space, information about this machine, updates and power.', machine,
    h('h3', {}, 'Update'), h('p', { className: 'soft' }, 'Gets the newest JellyMaker and the updates for Debian. Your settings and lists are kept.'), updates,
    h('h3', {}, 'Power'), h('p', { className: 'soft' }, 'When the machine is off, press its power button to use it again. Everything in your lists is kept.'),
    group(h('div', { className: 'setting' }, h('label', { htmlFor: 'idle-off' }, 'Turn off when idle', h('p', { className: 'soft' }, 'Only when nothing is being ripped, sent or made playable, and nobody is using JellyMaker.')), idle)),
    h('div', { className: 'buttons' }, h('button', { type: 'button', onclick: turnOff }, 'Shut down')),
    h('h3', {}, 'Credits'),
    h('p', { className: 'credit soft' }, h('img', { src: 'tmdb.svg', alt: 'TMDB' }), 'Titles, episodes and posters come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.'),
    h('p', { className: 'soft' }, 'DVDs are read with ', h('a', { href: 'https://www.makemkv.com', target: '_blank', rel: 'noreferrer' }, 'MakeMKV'), '. FFmpeg and MKVToolNix take care of the video files.'));
  const not = (text) => h('span', { className: 'warn' }, text);
  const langs = (list) => list.split(',').filter(Boolean).map(langName).join(', ') || 'no choice';
  const have = v.libraries.filter((l) => l.path);
  const rows = [
    ['connection', 'upload', 'Connection', v.storage === 'local' ? 'This machine' : v.host ? `${v.host}, over SFTP` : not('Not set up yet')],
    ['libraries', 'folder', 'Libraries', have.length ? have.map((l) => l.name || l.path).join(', ') : not('None yet')],
    ['titles', 'tag', 'Titles', v.saved.tmdbKey ? `${langName(LOCALES[v.language])}, from TMDB` : not('The TMDB key is missing')],
    ['dvd', 'disc', 'DVD', 'Drives and the MakeMKV key'],
    ['flow', 'bolt', 'Workflow', `Discs: ${{ ask: 'you are asked', mine: v.ripFormat === 'original' ? 'your preferences, as MKV' : 'your preferences, play everywhere', disc: 'as they are' }[v.discWay]}. Audio: ${langs(v.audioLangs)}. Subtitles: ${langs(v.subLangs)}. Library: ${{ many: 'several are sent by themselves', always: 'sent by itself', check: 'sent if all is well', ask: 'waits for you' }[v.whenReady]}, ${v.original === 'one' ? 'and replaces the original' : 'next to the original'}`],
    ['jellyfin', 'film', 'Jellyfin', v.jellyfinUrl && v.saved.jellyfinKey ? `Is asked to scan at ${v.jellyfinUrl}` : 'Not connected. Optional'],
    ['copies', 'server', 'Storage', state.space ? state.space.away ? not(`${state.space.name} is not connected`) : `${bytes(state.space.free)} free${state.space.name ? ` on ${state.space.name}` : ' on this machine'}` : 'Where files are kept until they have been sent'],
    ['system', 'system', 'System', 'Updates, restart, turning off, and how the machine is doing'],
    ['password', 'lock', 'Password', 'The one you use to log in']];
  const overview = h('div', { id: 'overview' }, h('header', { className: 'page' }, h('h1', {}, 'Settings'), h('p', { className: 'soft' }, state.ready ? 'You rarely need to come here.' : 'Start with Connection, Libraries and Titles. Then you are ready.')),
    h('ul', { className: 'panel lines' }, rows.map(([id, name, title, text]) => h('li', {}, h('button', { type: 'button', className: 'line fold', id: `to-${id}`, onclick: () => pick(id) }, h('span', { className: 'badge', icon: name }), h('span', { className: 'grow' }, h('span', { className: 'name' }, title), h('span', { className: 'soft block' }, text)), icon('forward'))))),
    h('div', { className: 'end' }, h('button', { type: 'button', id: 'logout', onclick: async () => { await api('POST', 'logout').catch(() => {}); location.reload(); } }, 'Log out')));
  const back = h('button', { type: 'button', className: 'link back', onclick: () => pick(null) }, icon('back'), 'Settings');
  const pick = (id) => {
    const from = tab;
    tab = id;
    if (id === 'system') setTimeout(() => { renderSystem(machine, () => pick('copies')); renderUpdate(updates); });
    for (const el of $('settings').querySelectorAll('.pane')) el.hidden = el.dataset.tab !== id;
    overview.hidden = id !== null;
    back.hidden = id === null;
    if (view === 'settings') { scrollTo(0, 0); if (id === null && from) $(`to-${from}`)?.focus(); else back.focus(); }
  };
  $('settings').replaceChildren(back, overview, form, passwords, systemPane);
  pick(tab);
  show('settings');
  poll();
}

// --- Library: make what is there playable everywhere ---
const CODECS = { mpeg2video: 'MPEG-2', mpeg1video: 'MPEG-1', h264: 'H.264', hevc: 'H.265', vc1: 'VC-1', av1: 'AV1', ac3: 'Dolby Digital', eac3: 'Dolby Digital Plus', dts: 'DTS', aac: 'AAC', mp3: 'MP3', mp2: 'MP2', truehd: 'TrueHD', flac: 'FLAC' };
const codec = (name) => CODECS[name] ?? name;
const PHASES = { fetched: 'Fetched, and waiting for its turn', turn: 'Waiting for another file to be moved', fetching: 'Fetching the original', reading: 'Looking at the file', subtitles: 'Reading the subtitles', checking: 'Looking at the picture', converting: 'Making it playable', comparing: 'Making clips to compare', sending: 'Sending the copy' };
let filmLook = null;
const span = (seconds) => (seconds < 60 ? 'less than a minute' : seconds < 5400 ? minutes(seconds) : `${Math.round(seconds / 3600)} hours`);
const about = (seconds) => (seconds < 60 ? span(seconds) : `about ${span(seconds)}`);
const videos = (n) => `${n} ${n === 1 ? 'video' : 'videos'}`;
let betterLook = '';
function renderLibrary() {
  const { jobs, originals } = state.reformat;
  renderOriginals(originals);
  const old = jobs.filter((j) => j.old).length;
  if (betterLook !== String(old)) {
    betterLook = String(old);
    $('better').hidden = !old;
    $('better').replaceChildren(h('div', { className: 'films-head' }, h('div', { className: 'grow' }, h('h3', {}, 'Better subtitles'), h('p', { className: 'soft' }, `JellyMaker has become better at reading subtitles since ${old === 1 ? 'one of your films was' : `${old} of your films were`} made playable. Only the subtitles are made again, and what you have corrected is kept. To try one first, find it under Finished on Home.`)),
      h('button', { type: 'button', onclick: () => act(async () => { await api('POST', 'reformat/reread', {}); show('home'); }) }, old === 1 ? 'Read it again' : 'Read all again')));
  }
  // What is in the list, or has a copy by now, cannot be chosen.
  const now = JSON.stringify(jobs.map((j) => [j.id, ['sent', 'failed'].includes(j.status)]));
  if (now !== filmLook) { filmLook = now; pickTitles(true); }
}
const jobBusy = (job) => ['working', 'sending'].includes(job.status) || job.reread === 'working';
function jobText(job) {
  if (job.reread === 'waiting') return `Waiting for its subtitles to be read again${job.first ? ', and is next' : ''}`;
  if (jobBusy(job)) return progressText(job, 'Starting');
  const hard = job.hard > 0 && `${job.hard} ${job.hard === 1 ? 'subtitle' : 'subtitles'} to check`;
  const sizes = job.copy && `${bytes(job.size)} became ${bytes(job.copy)}`;
  return { waiting: () => `Waiting · ${bytes(job.size)}`, fetched: () => 'Fetched, and next in line', outbox: () => job.error ? `Tries again soon: ${job.error}` : 'Waiting to be sent', failed: () => job.error,
    ready: () => job.error || ['Ready', sizes, hard].filter(Boolean).join(' · '), sent: () => job.error || [job.replace ? 'Has replaced the original' : 'Next to the original', sizes, hard].filter(Boolean).join(' · ') }[job.status]();
}
function jobRow(job) {
  const { jobs } = state.reformat;
  const button = (text, work, className = '') => h('button', { type: 'button', className, onclick: () => act(work) }, text);
  const tone = job.status === 'failed' || (['ready', 'sent'].includes(job.status) && job.error) ? 'bad' : ['ready', 'sent'].includes(job.status) && !job.reread ? 'good' : 'soft';
  const name = plain(job.name);
  return h('li', { className: 'line', id: `job-${job.id}` }, h('div', { className: 'grow' }, h('p', { className: 'name' }, name), h('p', { className: tone }, jobText(job)), job.status === 'sent' && job.seen && h('p', { className: { yes: 'good', no: 'warn' }[job.seen] ?? 'soft' }, seenText[job.seen])),
    h('div', { className: 'buttons' },
      job.reread === 'waiting' && !job.first && jobs.filter((j) => j.reread).length > 1 && button('Read it next', () => api('POST', 'reformat/reread', { id: job.id })),
      job.old && button('Read subtitles again', () => api('POST', 'reformat/reread', { id: job.id })),
      (job.hard > 0 || job.texts) && !job.reread && ['ready', 'sent'].includes(job.status) && h('button', { type: 'button', onclick: () => correctText(job) }, job.hard > 0 ? 'Check subtitles' : 'Subtitles'),
      ['ready', 'sent'].includes(job.status) && h('button', { type: 'button', onclick: () => jobDetails(job) }, job.status === 'ready' ? 'See the copy' : 'Details'),
      job.status === 'failed' && button('Try again', () => api('POST', 'reformat/retry', { id: job.id })),
      job.status !== 'ready' && h('button', { type: 'button', className: 'icon', icon: 'close', title: 'Remove from the list', 'aria-label': `Remove ${name} from the list`, onclick: () => act(() => api('DELETE', `reformat/${job.id}`)) })));
}
async function jobDetails({ id }) {
  let job;
  try { job = await api('GET', `reformat/details?job=${id}`); } catch (e) { notice(e.message); return; }
  openDialog(job.name, h('div', { className: 'made' }, jobView(job)));
}
function jobView(job) {
  const list = (tracks, one) => (tracks.length ? tracks.map((t) => h('span', { className: 'line' }, one(t))) : 'None');
  const row = (name, a, b) => h('tr', {}, h('th', { scope: 'row' }, name), h('td', {}, a), h('td', {}, b));
  const { before, after } = job;
  const video = (v) => `${codec(v.video)}, ${v.width} x ${v.height}`;
  const sound = (a) => `${langName(a.lang)}, ${codec(a.codec)}${channels(a.channels)}`;
  const table = h('table', { className: 'compare' }, h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, 'Original'), h('th', { scope: 'col' }, 'Copy'))), h('tbody', {},
    row('Size', bytes(before.size), bytes(after.size)), row('Video', video(before), video(after)), row('Audio', list(before.audio, sound), list(after.audio, sound)),
    row('Subtitles', list(before.subs, (s) => `${langName(s.lang)}, ${/dvd|pgs|dvb/.test(s.codec) ? 'pictures' : 'text'}`), list(job.subs, (s) => `${langName(s.lang)}, text`))));
  const read = job.subs.filter((s) => s.read);
  const notes = [...read.map((s) => (s.checked ? `${langName(s.lang)}: you have checked ${s.hard === 1 ? 'the one subtitle that was' : `the ${s.hard} subtitles that were`} hard to read.` : s.unsure ? `${langName(s.lang)}: ${s.unsure} of ${s.count} subtitles were hard to read, and may be wrong.` : `${langName(s.lang)}: all ${s.count} subtitles were read. There can still be small mistakes.`)),
    ...read.filter((s) => s.top).map((s) => `${langName(s.lang)}: ${s.top} of them are at the top of the picture. Choose Placed in Jellyfin to see them there.`), ...job.notes.map((n) => `${n}.`)];
  const body = [table, notes.length > 0 && h('ul', { className: 'job-notes soft' }, notes.map((n) => h('li', {}, n))), job.error && h('p', { className: 'job-notes bad' }, job.error)].filter(Boolean);
  const compare = job.compare?.length > 0 && h('button', { type: 'button', onclick: () => compareCopy(job) }, 'Compare');
  const does = (work) => () => { closeDialog(); act(work); };
  const again = (!job.reread || (job.reread === 'waiting' && !job.first)) && job.subs.some((s) => s.read) && h('button', { type: 'button', onclick: does(() => api('POST', 'reformat/reread', { id: job.id })) }, job.reread ? 'Read its subtitles next' : 'Read subtitles again');
  if (job.reread) body.push(h('p', { className: 'job-notes soft' }, job.reread === 'working' ? 'Its subtitles are being read again.' : `${jobText(job)}.`));
  if (job.status === 'sent') {
    return [h('p', { className: 'good' }, job.replace ? 'The copy has taken the place of the original' : 'The copy is next to the original'), h('p', { className: 'soft names' }, job.sent.map(base).join(', ')), ...body,
      h('p', { className: 'job-notes soft' }, job.replace ? 'The original has been moved to a folder that Jellyfin does not see. Under Library you can put it back, or delete it.' : job.type === 'tv' ? 'Jellyfin may show the episode twice. Press Replace the original to have only the copy.' : 'In Jellyfin, choose Browser under Version on the page of the movie.'),
      (compare || again || !job.replace) && h('div', { className: 'buttons go' }, again, compare, !job.replace && h('button', { type: 'button', onclick: does(() => api('POST', 'reformat/replace', { id: job.id })) }, 'Replace the original'))];
  }
  return [h('p', { className: 'good' }, `The copy is ready${job.took ? `, after ${span(job.took)}` : ''}`), h('p', { className: 'soft names' }, 'It is only on this machine until you put it in your library.'), ...body,
    h('div', { className: 'flow' }, jobChoices([job], changeJobs([job], () => jobDetails(job)), false)),
    h('div', { className: 'buttons go' }, h('button', { type: 'button', className: 'link danger', onclick: does(() => api('DELETE', `reformat/${job.id}`)) }, 'Delete the copy'),
      again, compare, h('button', { type: 'button', onclick: () => watchCopy(job) }, 'Watch it here'),
      h('button', { type: 'button', className: 'primary', onclick: does(() => api('POST', 'reformat/send', { id: job.id })) }, `${job.replace ? 'Replace the original' : 'Put it next to the original'}`))];
}
// The real file, just as a browser gets it from Jellyfin. If it plays here, nothing has to be converted.
function watchCopy(job) {
  const problem = h('p', { className: 'bad', hidden: true }, 'This browser cannot play the copy');
  const video = h('video', { className: 'copy', controls: true, autoplay: true, playsInline: true, src: `/api/reformat/video?job=${job.id}`, onerror: () => { problem.hidden = false; } },
    job.subs.map((s, n) => h('track', { kind: 'subtitles', src: `/api/reformat/subtitles?job=${job.id}&n=${n}`, srclang: s.lang ?? 'und', label: langName(s.lang), default: n === 0 })));
  openDialog(job.name, video, problem, h('p', { className: 'soft' }, 'This is the copy itself, and nothing is converted while you watch. Look for stripes when something moves, check that sound and picture fit, and read some of the subtitles.'));
}
// The original and the copy are in one video, next to each other, so they are always at the same frame. It is drawn on a canvas:
// on top of each other with a line that can be moved, or side by side.
function compareCopy({ id, name, compare }) {
  const canvas = h('canvas', { role: 'img', 'aria-label': 'The original and the copy at the same moment' });
  const video = h('video', { muted: true, loop: true, autoplay: true, playsInline: true, hidden: true });
  const problem = h('p', { className: 'bad', hidden: true }, 'This browser cannot play the clip');
  const line = h('input', { type: 'range', min: 0, max: 1000, value: 500, 'aria-label': 'Where the original ends and the copy begins' });
  const view = { side: false, zoom: 1, x: 0.5, y: 0.5 };
  const pen = canvas.getContext('2d');
  const hint = h('p', { className: 'soft' });
  const label = (text, x, y, size, right) => {
    pen.font = `600 ${size}px system-ui, sans-serif`;
    const wide = pen.measureText(text).width + size;
    const left = right ? x - wide : x;
    pen.fillStyle = 'rgb(0 0 0/.6)'; pen.fillRect(left, y, wide, size * 1.7);
    pen.fillStyle = '#fff'; pen.textBaseline = 'middle'; pen.fillText(text, left + size / 2, y + size * 0.9);
  };
  const draw = () => {
    if (!canvas.isConnected) return;
    requestAnimationFrame(draw);
    const [w, high] = [video.videoWidth / 2, video.videoHeight];
    if (!w || video.readyState < 2) return;
    const below = view.side && innerWidth < innerHeight; // not next to each other on a phone
    // As large as there is room for.
    const across = view.side && !below ? 2 : 1;
    const ratio = w * across / (high * (below ? 2 : 1));
    const room = box.classList.contains('full') ? [box.clientWidth, box.clientHeight - controls.offsetHeight] : [box.clientWidth, Math.max(200, innerHeight - 310)];
    canvas.style.width = `${Math.floor(Math.min(room[0], room[1] * ratio))}px`;
    // As many dots as on the screen, so that zooming in shows the real ones.
    const shown = canvas.clientWidth * devicePixelRatio;
    const one = Math.round(Math.max(w, Math.min(3840 / across, view.side && !below ? shown / 2 : shown)));
    const tall = Math.round(one * high / w);
    const size = [view.side && !below ? one * 2 : one, below ? tall * 2 : tall];
    if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;
    const [sw, sh] = [w / view.zoom, high / view.zoom];
    const [sx, sy] = [(w - sw) * view.x, (high - sh) * view.y];
    pen.imageSmoothingEnabled = view.zoom < 4;
    const text = 13 * canvas.width / canvas.clientWidth;
    line.style.width = `${canvas.clientWidth}px`;
    if (view.side) {
      pen.drawImage(video, sx, sy, sw, sh, 0, 0, one, tall);
      pen.drawImage(video, w + sx, sy, sw, sh, below ? 0 : one, below ? tall : 0, one, tall);
      pen.fillStyle = '#fff';
      if (below) pen.fillRect(0, tall - 1, one, 2); else pen.fillRect(one - 1, 0, 2, tall);
      label('Original', text / 2, text / 2, text); label('Copy', (below ? 0 : one) + text / 2, (below ? tall : 0) + text / 2, text);
      return;
    }
    const cut = Math.round(one * line.value / 1000);
    pen.drawImage(video, sx, sy, sw, sh, 0, 0, one, tall);
    if (cut < one) pen.drawImage(video, w + sx + sw * cut / one, sy, sw * (one - cut) / one, sh, cut, 0, one - cut, tall);
    pen.fillStyle = '#fff'; pen.fillRect(cut - 1, 0, 3, tall);
    label('Original', text / 2, text / 2, text); label('Copy', one - text / 2, text / 2, text, true);
  };
  // Dragging moves the line, or the picture when it is larger than its frame.
  let from = null;
  canvas.onpointerdown = (e) => { from = { x: e.clientX, y: e.clientY, at: { ...view } }; canvas.setPointerCapture(e.pointerId); canvas.onpointermove(e); };
  canvas.onpointermove = (e) => {
    if (!from) return;
    const at = canvas.getBoundingClientRect();
    if (view.zoom === 1) { if (!view.side) line.value = 1000 * (e.clientX - at.left) / at.width; return; }
    const below = view.side && innerWidth < innerHeight;
    const move = (key, by, length) => { view[key] = Math.min(1, Math.max(0, from.at[key] - by / length / (view.zoom - 1))); };
    move('x', e.clientX - from.x, at.width / (view.side && !below ? 2 : 1)); move('y', e.clientY - from.y, at.height / (below ? 2 : 1));
  };
  canvas.onpointerup = canvas.onpointercancel = () => { from = null; };
  const pressed = (buttons, on) => buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(n === on)));
  const choose = (label, texts, pick) => {
    const buttons = texts.map((text, n) => h('button', { type: 'button', onclick: () => { pressed(buttons, n); pick(n); } }, text));
    pressed(buttons, 0);
    return h('div', { className: 'segments', role: 'group', 'aria-label': label }, buttons);
  };
  const tell = () => {
    line.hidden = view.side;
    canvas.style.touchAction = view.zoom > 1 ? 'none' : 'pan-y';
    canvas.style.cursor = view.zoom > 1 ? 'move' : view.side ? '' : 'ew-resize';
    hint.textContent = view.zoom > 1 ? 'Drag the picture to look around in it.' : view.side ? 'Zoom in to see the small differences.' : 'Drag the line to see more of one or the other.';
  };
  const play = h('button', { type: 'button', onclick: () => (video.paused ? video.play().catch(() => {}) : video.pause()) }, 'Pause');
  video.onplay = video.onpause = () => { play.textContent = video.paused ? 'Play' : 'Pause'; };
  video.onerror = () => { problem.hidden = !video.getAttribute('src'); };
  const open = (n) => { problem.hidden = true; video.src = `/api/reformat/compare?job=${encodeURIComponent(id)}&n=${n}`; video.play().catch(() => {}); };
  // An iPhone cannot give the whole screen to anything but a video, so there it fills the window.
  const larger = (on) => { box.classList.toggle('full', on); whole.textContent = on ? 'Smaller' : 'Full screen'; };
  const whole = h('button', { type: 'button', onclick: () => {
    if (!box.classList.contains('full')) { larger(true); box.requestFullscreen?.().catch(() => {}); return; }
    larger(false);
    if (document.fullscreenElement) document.exitFullscreen();
  } }, 'Full screen');
  const controls = h('div', { className: 'controls' }, line, h('div', { className: 'tools' }, play, whole,
    choose('View', ['Slider', 'Side by side'], (n) => { view.side = n === 1; tell(); }), choose('Zoom', ['1x', '2x', '4x'], (n) => { view.zoom = 2 ** n; tell(); }),
    compare.length > 1 && choose('Place in the film', compare.map((s) => clock(s)), open)));
  const box = h('div', { className: 'versus', onfullscreenchange: () => { if (!document.fullscreenElement) larger(false); } }, video, canvas, problem, controls, hint, h('p', { className: 'soft' }, 'Short clips without sound. The original is shown as a DVD player would show it.'));
  openDialog(name, box);
  tell(); open(0); draw();
}
// One picture with all of them, to send to someone who can see what goes wrong: from the disc, what was read, and the correction.
async function drawAll(name, rows) {
  const MOST = 80;
  const [WIDE, PAD, TEXT] = [1200, 24, 20];
  const font = `${TEXT}px Inter, sans-serif`;
  const shown = rows.slice(0, MOST);
  const images = shown.map(({ src }) => h('img', { src }));
  await Promise.all(images.map((img) => img.decode().catch(() => {})));
  const half = (WIDE - PAD * 3) / 2;
  const parts = shown.map((r, n) => {
    const img = images[n];
    const scale = Math.min(1, half / (img.naturalWidth || 1));
    const read = r.read.split('\n');
    const now = r.text === r.read ? [] : r.text.trim() ? r.text.split('\n') : ['(left out)'];
    const [w, high] = [img.naturalWidth * scale, img.naturalHeight * scale];
    return { ...r, img, lines: read, now, w, high, size: Math.max(high, (read.length + now.length) * TEXT * 1.4) + TEXT * 1.4 + PAD };
  });
  const canvas = h('canvas', { width: WIDE, height: Math.ceil(PAD * 2 + TEXT * 3 + parts.reduce((sum, p) => sum + p.size, 0)) });
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height);
  c.textBaseline = 'top';
  const write = (text, x, y, color, style = font) => { c.font = style; c.fillStyle = color; c.fillText(text, x, y, x > WIDE / 2 ? half : WIDE - PAD * 2); };
  write(name, PAD, PAD, '#111', `600 ${font}`);
  write(`${rows.length} ${rows.length === 1 ? 'subtitle' : 'subtitles'}${rows.length > MOST ? `, the first ${MOST} are here` : ''}. Left: the disc. Right: what was read, and corrections in green.`, PAD, PAD + TEXT * 1.4, '#555');
  let y = PAD + TEXT * 3.4;
  for (const p of parts) {
    c.fillStyle = '#ddd'; c.fillRect(PAD, y - 8, WIDE - PAD * 2, 1);
    write(`${p.lang}, ${p.at}`, PAD, y, '#555');
    const top = y + TEXT * 1.4;
    if (p.w) c.drawImage(p.img, PAD, top, p.w, p.high);
    [...p.lines.map((t) => [t, '#111']), ...p.now.map((t) => [t, '#0a7a35'])].forEach(([t, color], n) => write(t, PAD * 2 + half, top + n * TEXT * 1.4, color));
    y += p.size;
  }
  return new Promise((resolve, reject) => { canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made'))), 'image/png'); });
}
// Every subtitle with the text below it, close together on as few pictures as can still be read. Gives one picture at a time.
const PAGE = { wide: 1560, high: 1560, columns: 4, edge: 16, top: 44, line: 19 };
async function* drawPages(title, rows) {
  const { wide, high, columns, edge, top, line } = PAGE;
  const room = (wide - edge * (columns + 1)) / columns;
  const font = (size, weight = '') => `${weight} ${size}px Inter, sans-serif`;
  const pen = h('canvas').getContext('2d');
  pen.font = font(15);
  const wrap = (text) => text.split('\n').flatMap((row) => row.split(' ').reduce((out, word) => {
    const longer = out.length ? `${out.at(-1)} ${word}` : word;
    if (out.length && pen.measureText(longer).width > room) out.push(word); else out.splice(-1, 1, longer);
    return out;
  }, []));
  let page = 0;
  for (let at = 0; at < rows.length;) {
    const canvas = h('canvas', { width: wide, height: high });
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, wide, high);
    c.textBaseline = 'top';
    const write = (text, x, y, color, style) => { c.font = style; c.fillStyle = color; c.fillText(text, x, y); };
    const first = at;
    let [column, y] = [0, top];
    // Loaded some at a time, as the place they take tells how many there is room for.
    let ready = [];
    for (; at < rows.length; at++) {
      if (!ready.length) { ready = rows.slice(at, at + 20).map(({ src }) => h('img', { src })); await Promise.all(ready.map((img) => img.decode().catch(() => {}))); }
      const r = rows[at];
      const img = ready[0];
      const CUT = 14; // the white around it
      const [w, tall] = [Math.max(1, img.naturalWidth - CUT * 2), Math.max(1, img.naturalHeight - CUT * 2)];
      const scale = Math.min(0.42, room / w);
      const text = r.text.trim() ? wrap(r.text) : ['(nothing)'];
      const size = 15 + tall * scale + text.length * line + 12;
      if (y + size > high - edge && y > top) { column++; y = top; }
      if (column === columns) break;
      const x = edge + column * (room + edge);
      if (r.hard) { c.fillStyle = '#fff3c4'; c.fillRect(x - 4, y - 2, room + 8, size - 6); }
      write(r.at, x, y, '#777', font(12));
      if (img.naturalWidth) c.drawImage(img, CUT, CUT, w, tall, x, y + 15, w * scale, tall * scale);
      text.forEach((t, n) => write(t, x, y + 17 + tall * scale + n * line, r.text === r.read ? '#0b46b5' : '#0a7a35', font(15)));
      c.fillStyle = '#ddd'; c.fillRect(x, y + size - 6, room, 1);
      y += size;
      ready.shift();
    }
    write(`${title}, ${first + 1} to ${at} of ${rows.length}`, edge, 12, '#111', font(17, 600));
    yield { blob: await new Promise((resolve, reject) => { canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be made'))), 'image/png'); }), page: ++page, done: at / rows.length };
  }
}
function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
// The picture from the disc above the text that was read: for each that may be wrong, or for all.
async function correctText(job, after) {
  let tracks;
  try { tracks = await api('GET', `reformat/texts?job=${job.id}`); } catch (e) { notice(e.message); return; }
  const all = tracks.map((t, n) => ({ ...t, name: langName(t.lang), label: `${langName(t.lang)}${tracks.slice(0, n).some((o) => o.lang === t.lang) ? ` ${tracks.slice(0, n).filter((o) => o.lang === t.lang).length + 1}` : ''}`,
    lines: t.lines.map((l) => ({ ...l, sub: t.sub, read: l.text, lang: langName(t.lang), at: clock(l.from / 1000), src: `/api/reformat/picture?sub=${t.sub}&n=${l.n}&job=${job.id}`, twins: [] })) }));
  // Discs often have the same language twice. What is the same in both is corrected at once.
  for (const t of all) for (const o of all) if (o !== t && o.lang === t.lang) {
    const byText = new Map(o.lines.map((l) => [l.read, []]));
    for (const l of o.lines) byText.get(l.read).push(l);
    for (const l of t.lines) { const twin = byText.get(l.read)?.find((x) => Math.abs(x.from - l.from) < 1000); if (twin) l.twins.push(twin); }
  }
  const lines = all.flatMap((t) => t.lines);
  const hard = lines.filter((l) => l.hard);
  const whole = all.filter((t) => t.all);
  const list = h('div', {});
  const row = (l) => {
    const field = h('textarea', { rows: 2, defaultValue: l.text, 'aria-label': 'Text', spellcheck: true, oninput: () => { for (const x of [l, ...l.twins]) x.text = field.value; } });
    return h('li', {}, h('p', { className: 'soft' }, `At ${l.at}${l.top ? ', at the top' : ''}`), h('img', { src: l.src, alt: 'The subtitle on the disc', loading: 'lazy' }), field);
  };
  const showHard = () => list.replaceChildren(...all.map((t) => {
    const mine = t.lines.filter((l) => l.hard && !l.twins.some((x) => x.hard && x.sub < l.sub));
    return mine.length > 0 && h('section', {}, h('h3', {}, t.name), h('ul', { className: 'hard' }, mine.map(row)));
  }).filter(Boolean));
  const find = h('input', { type: 'search', placeholder: 'Find a word', 'aria-label': 'Find a word', oninput: () => showTrack() });
  let track = null;
  const shown = () => track.lines.filter((l) => l.text.toLowerCase().includes(find.value.trim().toLowerCase()));
  const pages = h('button', { type: 'button', title: 'Every subtitle with its picture, to have someone look them through', onclick: async () => {
    pages.disabled = true;
    const name = job.name.replace(/\.[^.]+$/, '');
    try {
      for await (const { blob, page, done } of drawPages(`${name}, ${track.label}`, shown())) {
        if (!pages.isConnected) return; // closed meanwhile
        saveFile(blob, `${name} ${track.label} ${page}.png`);
        pages.textContent = `Saving, ${Math.floor(done * 100)}%`;
      }
    } catch (e) { notice(e.message); }
    pages.textContent = 'Save all as pictures';
    pages.disabled = false;
  } }, 'Save all as pictures');
  const showTrack = () => {
    const word = find.value.trim().toLowerCase();
    const mine = shown();
    list.replaceChildren(h('p', { className: 'soft' }, word ? `${mine.length} of ${track.lines.length} subtitles` : `${track.lines.length} subtitles`), h('ul', { className: 'hard' }, mine.map(row)));
  };
  // While they are saved, another language cannot be chosen.
  const views = [hard.length > 0 && { text: 'Hard to read', show: () => { track = null; find.hidden = pages.hidden = true; showHard(); } }, ...whole.map((t) => ({ text: hard.length ? `All ${t.label}` : t.label, show: () => { track = t; find.hidden = pages.hidden = false; showTrack(); } }))].filter(Boolean);
  const buttons = views.map((v, n) => h('button', { type: 'button', onclick: () => open(n) }, v.text));
  const open = (n) => { if (pages.disabled) return; buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === n))); views[n].show(); };
  const save = h('button', { type: 'button', className: 'primary', onclick: async () => {
    save.disabled = true;
    try {
      const changes = lines.filter((l) => l.hard || l.text !== l.read).map(({ sub, n, text }) => ({ sub, n, text }));
      if (changes.length) await api('POST', 'reformat/hard', { id: job.id, changes });
      closeDialog();
      await poll();
      after?.();
    } catch (e) { notice(e.message); save.disabled = false; }
  } }, 'Save');
  const share = h('button', { type: 'button', title: 'One picture of those that were hard to read or that you have corrected, to ask for help with', onclick: async () => {
    const some = lines.filter((l) => (l.hard || l.text !== l.read) && !l.twins.some((x) => x.sub < l.sub));
    if (!some.length) { notice('Correct those that are wrong first. Then they will be in the picture'); return; }
    share.disabled = true;
    try {
      saveFile(await drawAll(job.name, some), 'subtitles.png');
    } catch (e) { notice(e.message); }
    share.disabled = false;
  } }, 'Save as picture');
  if (!views.length) { notice('There are no subtitles to look at'); return; }
  openDialog(hard.length ? 'Check subtitles' : 'Subtitles', h('p', { className: 'soft' }, `Compare the text with the picture from the disc, and correct it. Empty the field to leave a subtitle out.${job.status === 'sent' ? ' The files in your library are replaced.' : ''}`),
    h('div', { className: 'pick-texts' }, views.length > 1 && h('div', { className: 'segments', role: 'group', 'aria-label': 'Which subtitles' }, buttons), find, pages), list,
    h('div', { className: 'buttons go' }, share, h('button', { type: 'button', onclick: closeDialog }, 'Cancel'), save));
  open(0);
}
// The originals that copies have taken the place of.
let originalsLook = '';
function renderOriginals({ count, size }) {
  const look = `${count} ${size}`;
  if (look === originalsLook) return;
  originalsLook = look;
  $('reformat-originals').hidden = !count;
  $('reformat-originals').replaceChildren(h('div', { className: 'films-head' }, h('div', { className: 'grow' }, h('h3', {}, 'Originals that were replaced'), h('p', { className: 'soft' }, `${videos(count)}, ${bytes(size)}. Jellyfin does not see them. Delete them when you are happy with the copies.`)),
    h('button', { type: 'button', onclick: openOriginals }, 'See them')));
}
async function openOriginals() {
  let list;
  try { list = await api('GET', 'reformat/originals'); } catch (e) { notice(e.message); return; }
  if (!list.length) { closeDialog(); return; }
  const size = bytes(list.reduce((sum, o) => sum + o.size, 0));
  const run = async (e, work) => { e.target.disabled = true; try { await work(); await poll(); await openOriginals(); } catch (error) { notice(error.message); e.target.disabled = false; } };
  // Asks once more, in the same place.
  const remove = h('button', { type: 'button', className: 'danger', onclick: (e) => {
    if (!remove.dataset.sure) { remove.dataset.sure = 'yes'; remove.textContent = `Yes, delete ${videos(list.length)} for good`; return; }
    run(e, async () => { const { kept } = await api('POST', 'reformat/delete-originals', { ids: list.map((o) => o.id) }); if (kept.length) notice(`Not deleted, because the copy is not there: ${kept.join(', ')}`); });
  } }, `Delete all, ${size}`);
  openDialog('Originals that were replaced', h('p', { className: 'soft' }, 'Put back means that the original returns to its place, and the copy is deleted.'),
    h('ul', { className: 'originals' }, list.map((o) => h('li', {}, h('div', { className: 'grow' }, h('p', { className: 'job-name' }, o.name), h('p', { className: 'soft' }, bytes(o.size))), h('button', { type: 'button', onclick: (e) => run(e, () => api('POST', 'reformat/restore', { id: o.id })) }, 'Put back')))),
    h('div', { className: 'buttons go' }, h('button', { type: 'button', onclick: closeDialog }, 'Close'), remove));
}
// The same subtitles twice, next to films that are in the library already.
async function simplifyTexts(e) {
  const button = e.target;
  button.disabled = true;
  button.textContent = 'Looking through your library';
  let list;
  try { list = await api('POST', 'reformat/twins', {}); } catch (error) { notice(error.message); return; } finally { button.disabled = false; button.textContent = 'Look for them'; }
  const close = h('button', { type: 'button', onclick: closeDialog }, 'Close');
  if (!list.length) { openDialog('Simplify subtitles', h('p', {}, 'No film has the same subtitles twice as files in your library.'), h('p', { className: 'soft' }, 'Those inside an MKV file are not looked at. They are simplified when you make the film playable.'), h('div', { className: 'buttons go' }, close)); return; }
  const remove = h('button', { type: 'button', className: 'primary', onclick: async () => {
    remove.disabled = true;
    try { const { removed } = await api('POST', 'reformat/simplify', { paths: list.map((t) => t.path) }); closeDialog(); notice(`${plural(removed, 'file')} removed`); await poll(); } catch (error) { notice(error.message); remove.disabled = false; }
  } }, `Remove ${plural(list.length, 'file')}`);
  openDialog('Simplify subtitles', h('p', {}, 'These say the same as another file in the same language. One of each stays, so there is only one to choose in Jellyfin.'),
    h('ul', { className: 'originals' }, list.slice(0, 300).map((t) => h('li', {}, h('div', { className: 'grow' }, h('p', { className: 'job-name' }, t.name), h('p', { className: 'soft' }, `${langName(t.lang)}: removes ${base(t.path).slice(t.name.length)}, keeps ${t.keep.slice(t.name.length)}`))))),
    list.length > 300 && h('p', { className: 'soft' }, `and ${list.length - 300} more`), h('p', { className: 'soft hint' }, 'The files are deleted for good. Subtitles that differ are never touched, such as those for the hard of hearing.'), h('div', { className: 'buttons go' }, close, remove));
}
$('simplify').onclick = simplifyTexts;
// What is ticked, in all libraries: path -> the file.
const ticked = new Map();
let pickTurn = 0;
const STATES = { plays: ['Plays directly', 'good'], quick: ['Quick fix', 'link-tone'], convert: ['Needs converting', 'warn'] };
const QUICK = 0.1; // how much of the time it takes when the picture is only copied, roughly
const timeFor = (files) => files.reduce((sum, f) => sum + f.size * state.reformat.rate * (f.state === 'quick' ? QUICK : 1), 0);
const look = { root: null, all: false, word: '', title: null, season: undefined };
async function pickTitles(again, fresh = false) {
  const box = $('reformat-pick');
  const turn = ++pickTurn;
  const fail = (text, ...buttons) => box.replaceChildren(h('div', { className: 'panel box' }, h('p', { className: 'soft' }, text), h('div', { className: 'buttons' }, buttons)));
  if (!again) box.classList.add('busy');
  let roots;
  let found;
  try {
    roots = (await api('GET', 'reformat')).dirs;
    if (turn !== pickTurn) return;
    if (!roots.length) { fail('Add a library under Settings first.', h('button', { type: 'button', onclick: () => openSettings('libraries') }, 'Open Settings')); return; }
    if (!roots.some((d) => d.path === look.root)) look.root = roots[0].path;
    if (!box.children.length) box.replaceChildren(h('div', { className: 'panel box' }, h('p', { className: 'soft' }, 'Looking through your library ...'), h('progress', { 'aria-label': 'Looking through your library' })));
    found = await api('GET', `reformat/overview?path=${encodeURIComponent(look.root)}${fresh ? '&fresh' : ''}`);
  } catch (e) {
    if (turn === pickTurn) fail(e.message, h('button', { type: 'button', onclick: () => pickTitles() }, 'Try again'));
    return;
  } finally { if (turn === pickTurn) box.classList.remove('busy'); }
  if (turn !== pickTurn) return;
  drawTitles(box, roots, found);
}
function drawTitles(box, roots, { titles: found, why }) {
  const typing = document.activeElement?.id === 'find-title';
  const order = (a, b) => (a ?? 1e6) - (b ?? 1e6);
  const free = (f) => f.state !== 'plays' && !f.listed;
  const list = found.map((x) => ({ ...x, files: [...x.files].sort((a, b) => order(a.season, b.season) || order(a.episode, b.episode) || a.label.localeCompare(b.label, undefined, { numeric: true })) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || order(a.year, b.year));
  // What is in the list, or plays by now, cannot be chosen.
  for (const f of list.flatMap((x) => x.files)) if (!free(f)) ticked.delete(f.path); else if (ticked.has(f.path)) ticked.set(f.path, f);
  const ul = h('ul', { className: 'films' });
  const foot = h('div', { className: 'picked panel' });
  const note = h('p', { className: 'soft grow' });
  const everything = h('button', { type: 'button', className: 'link' });
  const set = (files, on) => { for (const f of files.filter(free)) if (on) ticked.set(f.path, f); else ticked.delete(f.path); draw(); };
  // One box for a film, an episode, a season or a whole show.
  const tick = (id, files, name) => {
    const can = files.filter(free);
    const on = can.filter((f) => ticked.has(f.path)).length;
    const el = h('input', { type: 'checkbox', id, checked: can.length > 0 && on === can.length, disabled: !can.length, 'aria-label': `Choose ${name}`, onchange: () => set(files, el.checked) });
    el.indeterminate = on > 0 && on < can.length;
    return el;
  };
  const mark = (files) => {
    const [only] = files;
    const count = (one) => files.filter(one).length;
    if (files.length === 1 ? only.listed : count((f) => f.listed) && !count(free)) return h('span', { className: 'mark soft' }, 'In the list');
    const left = files.filter((f) => f.state !== 'plays');
    const worst = left.some((f) => f.state === 'convert') ? 'convert' : left.length ? 'quick' : 'plays';
    const [text, tone] = STATES[worst];
    if (files.length === 1 || !left.length) return h('span', { className: `mark ${tone}` }, text);
    const n = count((f) => f.state === worst);
    return h('span', { className: `mark ${tone}` }, worst === 'convert' ? `${n} of ${files.length} ${n === 1 ? 'needs' : 'need'} converting` : `${plural(n, 'quick fix', 'quick fixes')} of ${files.length}`);
  };
  // A show opens its seasons, and a season its episodes. The path at the top leads back.
  const enter = (title = null, season = undefined) => { Object.assign(look, { title, season }); draw(); if (ul.getBoundingClientRect().top < 0 || title) crumbs.scrollIntoView({ block: 'nearest' }); (crumbs.hidden ? search : crumbs.querySelector('button')).focus({ preventScroll: true }); };
  // Only the box chooses. The rest of the line opens it, when there is something in it.
  const row = (id, files, name, text, { picture = null, open = null } = {}) => h('li', { className: files.some((f) => f.state !== 'plays') ? '' : 'playable' },
    h('label', { className: files.some(free) ? '' : 'off' }, tick(`tick-${id}`, files, name)),
    h('div', { className: `about${files.some(free) ? '' : ' off'}${open ? ' opens' : ''}`, ...(open && { onclick: open }) }, picture, h('span', { className: 'grow' }, h('span', { className: 'name' }, name), text && h('span', { className: 'soft block' }, text)), mark(files)),
    open && h('button', { type: 'button', className: 'icon', id: `open-${id}`, icon: 'forward', title: 'Open', 'aria-label': `Open ${name}`, onclick: open }));
  const size = (files) => bytes(files.reduce((sum, f) => sum + f.size, 0));
  const nameOf = (x) => `${x.name}${x.year && !x.name.includes(`(${x.year})`) ? ` (${x.year})` : ''}`;
  const seasonName = (n) => (n === null ? 'Other' : n === 0 ? 'Specials' : `Season ${n}`);
  const seasonsOf = (x) => [...new Set(x.files.map((f) => f.season))];
  const isShow = (x) => x.files.some((f) => f.season !== null);
  const titleRow = (x) => {
    const picture = why === null && (x.poster ? h('img', { className: 'poster', src: `/api/reformat/poster?id=${x.id}`, alt: '', loading: 'lazy', onerror: (e) => { x.poster = false; e.target.replaceWith(h('span', { className: 'poster', icon: 'film' })); } }) : h('span', { className: 'poster', icon: 'film' }));
    if (x.files.length === 1 && !isShow(x)) return row(x.id, x.files, nameOf(x), [size(x.files), x.files[0].why].filter(Boolean).join(' · '), { picture });
    return row(x.id, x.files, nameOf(x), [isShow(x) ? plural(x.files.length, 'episode') : videos(x.files.length), size(x.files)].join(' · '), { picture, open: () => enter(x.id) });
  };
  const seasonRow = (x, season) => {
    const files = x.files.filter((f) => f.season === season);
    return row(`${x.id}/${season}`, files, seasonName(season), [plural(files.length, 'episode'), size(files)].join(' · '), { open: () => enter(x.id, season) });
  };
  const fileRow = (x, f) => row(f.path, [f], isShow(x) && f.episode !== null && why === null ? `${f.episode}. ${f.label}` : f.label, [bytes(f.size), f.why].filter(Boolean).join(' · '));
  const draw = () => {
    const held = ul.contains(document.activeElement) ? document.activeElement.id : null;
    const inside = list.find((x) => x.id === look.title) ?? null;
    if (!inside) Object.assign(look, { title: null, season: undefined });
    const deep = inside && (!isShow(inside) || seasonsOf(inside).includes(look.season));
    const word = look.word.trim().toLowerCase();
    const shown = list.filter((x) => (look.all || x.files.some((f) => f.state !== 'plays')) && x.name.toLowerCase().includes(word));
    const here = !inside ? shown.flatMap((x) => x.files) : deep && isShow(inside) ? inside.files.filter((f) => f.season === look.season) : inside.files;
    const files = here.filter(free);
    const library = roots.find((d) => d.path === look.root).name;
    const path = [[library, () => enter()], ...(inside ? [[nameOf(inside), () => enter(inside.id)]] : []), ...(deep && isShow(inside) ? [[seasonName(look.season)]] : [])];
    crumbs.hidden = !inside;
    crumbs.replaceChildren(...path.flatMap(([text, to], n) => [n > 0 && h('span', { className: 'soft', 'aria-hidden': 'true' }, '/'), n < path.length - 1 ? h('button', { type: 'button', className: 'link', onclick: to }, text) : h('strong', { 'aria-current': 'page' }, text)]).filter(Boolean));
    if (inside) ul.replaceChildren(...(deep ? here.map((f) => fileRow(inside, f)) : seasonsOf(inside).map((n) => seasonRow(inside, n))));
    else ul.replaceChildren(...shown.slice(0, 300).map(titleRow), ...(shown.length > 300 ? [h('li', { className: 'soft more' }, `${shown.length - 300} more. Search to find them`)] : []),
      ...(shown.length ? [] : [h('li', { className: 'soft more' }, !list.length ? 'There are no videos here' : word ? 'Nothing found' : 'Everything here plays directly')]));
    const every = files.length > 0 && files.every((f) => ticked.has(f.path));
    everything.hidden = !files.length;
    put(everything, every ? 'Select none' : 'Select all');
    everything.onclick = () => set(files, !every);
    const better = list.filter((x) => x.files.some((f) => f.state !== 'plays')).length;
    const needs = here.filter((f) => f.state !== 'plays').length;
    if (inside) put(note, needs ? `${needs} of ${isShow(inside) ? plural(here.length, 'episode') : videos(here.length)} can be improved` : 'All of it plays directly');
    else put(note, better ? `${better} of ${plural(list.length, 'title')} can be improved` : `${plural(list.length, 'title')}, and all play directly`);
    [...segments.children].forEach((b, n) => b.setAttribute('aria-pressed', String(Boolean(n) === look.all)));
    drawFoot();
    if (held) $(held)?.focus({ preventScroll: true });
  };
  const drawFoot = () => {
    const all = [...ticked.values()];
    const quick = all.filter((f) => f.state === 'quick').length;
    foot.hidden = !all.length;
    foot.replaceChildren(h('div', { className: 'grow' }, h('strong', {}, `${videos(all.length)} chosen`), h('p', { className: 'soft' }, [size(all), state.reformat.rate && about(timeFor(all)), quick > 0 && plural(quick, 'quick fix', 'quick fixes')].filter(Boolean).join(' · '))),
      h('button', { type: 'button', className: 'link', onclick: () => { ticked.clear(); draw(); } }, 'Clear'), h('button', { type: 'button', className: 'primary', onclick: confirmFilms }, 'Make playable'));
  };
  const segments = h('div', { className: 'segments', role: 'group', 'aria-label': 'Show' }, ['Can be improved', 'All'].map((text, n) => h('button', { type: 'button', onclick: () => { Object.assign(look, { all: Boolean(n), title: null }); draw(); } }, text)));
  const crumbs = h('nav', { className: 'crumbs', 'aria-label': 'Where you are', hidden: true });
  const search = h('input', { type: 'search', id: 'find-title', 'aria-label': 'Find a title', placeholder: 'Find a title', value: look.word, oninput: (e) => { Object.assign(look, { word: e.target.value, title: null }); draw(); } });
  const which = roots.length > 1 && h('select', { id: 'which-library', 'aria-label': 'Library', onchange: (e) => { Object.assign(look, { root: e.target.value, title: null }); pickTitles(); } }, roots.map((d) => h('option', { value: d.path }, d.name)));
  if (which) which.value = look.root;
  const guess = why !== null && h('p', { className: 'soft guess' }, why === 'off' ? ['This goes by the type of each file. ', h('button', { type: 'button', className: 'link inline', onclick: () => openSettings('jellyfin') }, 'Connect Jellyfin'), ' to know what is inside them.'] : `Jellyfin could not be used, so this goes by the type of each file. ${why}.`);
  box.replaceChildren(...[h('div', { className: 'finder' }, which, search, segments), guess, crumbs, h('div', { className: 'panel films-box' }, h('div', { className: 'films-head' }, note, everything, h('button', { type: 'button', className: 'icon', icon: 'update', title: 'Look again', 'aria-label': 'Look through the library again', onclick: () => pickTitles(false, true) })), ul), foot].filter(Boolean));
  draw();
  if (typing) search.focus();
}
async function confirmFilms(e) {
  const button = e.target;
  button.disabled = true;
  button.textContent = 'Looking for the files';
  let found;
  try { found = await api('POST', 'reformat/expand', { paths: [...ticked.keys()] }); } catch (error) { notice(error.message); return; } finally { button.disabled = false; button.textContent = 'Make playable'; }
  const { have, missing } = found;
  const files = found.files.map((f) => ({ ...f, state: ticked.get(f.path)?.state, large: ticked.get(f.path)?.large }));
  const quick = files.filter((f) => f.state === 'quick').length;
  const large = files.filter((f) => f.large).length;
  const gone = missing > 0 && `${videos(missing)} ${missing === 1 ? 'was' : 'were'} not found on the server, and will be left out. Jellyfin may have to scan first.`;
  const skipped = have > 0 && `${videos(have)} ${have === 1 ? 'plays everywhere or is' : 'play everywhere or are'} in the list already, and will be left out.`;
  if (!files.length) { openDialog('Nothing to do', h('p', {}, skipped || gone || 'There are no videos in what you have selected.')); return; }
  const size = files.reduce((sum, f) => sum + f.size, 0);
  const { rate } = state.reformat;
  // They start with what is usual, which can be changed for all of them, or for one at a time.
  const { usual } = state.reformat;
  for (const f of files) Object.assign(f, { auto: ['always', 'check'].includes(usual.whenReady) || (usual.whenReady === 'many' && files.length > 1), careful: usual.whenReady === 'check', sound: usual.keepAudio, text: usual.keepSubs, replace: usual.original === 'one' && !f.large });
  const flow = h('div', { className: 'flow' });
  const list = h('ul', { className: 'chosen' });
  const opened = new Set();
  let touched = false;
  const draw = () => {
    const held = [flow, list].find((el) => el.contains(document.activeElement));
    const nth = held && [...held.querySelectorAll('button')].indexOf(document.activeElement);
    const even = files.every((f) => whenOf(f) === whenOf(files[0]) && ['replace', 'sound', 'text'].every((key) => f[key] === files[0][key]));
    flow.replaceChildren(...jobChoices(files, (change) => { touched = true; files.forEach((f) => Object.assign(f, change)); draw(); }),
      ...(touched && even ? [h('p', {}, h('button', { type: 'button', className: 'link', onclick: async () => {
        try { await api('PUT', 'settings', { whenReady: { send: 'always', check: 'check', wait: 'ask' }[whenOf(files[0])], original: files[0].replace ? 'one' : 'both', keepAudio: files[0].sound, keepSubs: files[0].text }); touched = false; notice('Saved. You can change it under Settings, Workflow'); draw(); } catch (err) { notice(err.message); }
      } }, 'Do it this way from now on'))] : []));
    list.replaceChildren(...files.slice(0, 300).map((f) => (files.length === 1 ? h('li', { className: 'soft' }, f.name) : h('li', {}, h('button', { type: 'button', 'aria-expanded': String(opened.has(f)), title: 'Choose for this one', onclick: () => { if (opened.has(f)) opened.delete(f); else opened.add(f); draw(); } }, h('span', { className: 'grow' }, f.name, !even && h('span', { className: 'soft small block' }, `Next: ${jobNext(f)}`)), icon(opened.has(f) ? 'up' : 'down')),
      opened.has(f) && h('div', { className: 'flow' }, jobChoices([f], (change) => { Object.assign(f, change); draw(); }))))), ...(files.length > 300 ? [h('li', { className: 'soft' }, `and ${files.length - 300} more`)] : []));
    if (held) held.querySelectorAll('button')[nth]?.focus();
  };
  draw();
  openDialog(files.length === 1 ? 'Make playable' : `Make ${files.length} videos playable`, flow, files.length > 1 && h('p', { className: 'soft small' }, 'Press a film to choose something else for it.'), list,
    h('p', {}, `${bytes(size)}${rate ? `, ${about(timeFor(files))} on this machine` : ''}.${quick ? ` ${quick === files.length ? 'The picture is' : `In ${videos(quick)}, the picture is`} copied without any change.` : ''}`),
    large > 0 && h('p', { className: 'warn' }, `${videos(large)} ${large === 1 ? 'does' : 'do'} not look like ${large === 1 ? 'a DVD' : 'DVDs'}. This is not tested with Blu-ray and 4K: it can take very long, and subtitles may be left out. The ${large === 1 ? 'original is' : 'originals are'} kept too, unless you choose something else.`), gone && h('p', { className: 'warn' }, gone), skipped && h('p', { className: 'soft' }, skipped),
    h('p', { className: 'soft hint' }, 'You can change your mind until each of them is being sent. An original that is moved still takes up space, until you delete it under Library.'),
    h('div', { className: 'buttons go' }, h('button', { type: 'button', onclick: closeDialog }, 'Cancel'), h('button', { type: 'button', className: 'primary', onclick: async (event) => {
      event.target.disabled = true;
      try { await api('POST', 'reformat', { files: files.map((f) => ({ path: f.path, size: f.size, quick: f.state === 'quick', auto: f.auto, careful: f.careful, replace: f.replace, sound: f.sound, text: f.text })) }); ticked.clear(); closeDialog(); show('home'); await poll(); } catch (err) { notice(err.message); event.target.disabled = false; }
    } }, 'Start')));
}
const go = { home: () => show('home'), add: () => show('add'), library: () => { show('library'); filmLook = null; }, settings: () => openSettings() };
for (const id of PAGES) $(`nav-${id}`).onclick = () => { go[id](); poll(); };
$('ring').onclick = go.home;
$('pause').onclick = $('pause-rest').onclick = () => act(() => api('POST', 'reformat/pause', { on: !state.reformat.paused }));
$('clear-done').onclick = clearDone;
$('how-library').onclick = () => openDialog('How it works',
  h('p', {}, 'A browser cannot play the video on a DVD, and not its subtitles either, which are small pictures. Your server then has to convert the film every time somebody watches it there.'),
  h('p', {}, 'JellyMaker does it once instead. It makes an MP4 file with the subtitles as text, and puts it in your library. '),
  h('ul', { className: 'marks' }, [['plays', 'A browser can play it as it is.'], ['quick', 'Only the sound or the kind of file is changed. The picture is copied, so it is fast.'], ['convert', 'The picture has to be made again. All DVDs need it.']].map(([id, text]) => h('li', {}, h('strong', { className: STATES[id][1] }, STATES[id][0]), ` ${text}`))),
  h('p', { className: 'soft' }, 'Jellyfin tells what is inside each file. Browsers are different, so this goes by what Chrome, Edge and Safari can all do.'),
  h('p', {}, 'The original is never deleted by itself. The new file takes its place, and the original is moved out of the way, until you delete it or put it back. You can also keep both.'),
  h('p', { className: 'soft' }, 'This is made for DVDs, and is still in beta. Keep the originals of Blu-ray and 4K films.'));

async function start() {
  const session = await api('GET', 'session');
  if (!session.loggedIn) return showAuth(session.setup);
  show('home');
  await poll();
  if (!state.ready) await showSettings();
}
start().catch((e) => notice(e.message, { sticky: true }));
if (sessionStorage.getItem('updated')) { sessionStorage.removeItem('updated'); notice('The update is done'); }
