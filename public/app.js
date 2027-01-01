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
for (const el of document.querySelectorAll('[data-icon]')) el.append(icon(el.dataset.icon));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bytes = (n) => (n >= 1e12 ? `${(n / 1e12).toFixed(2)} TB` : n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.ceil(n / 1e3)} kB`);

async function api(method, path, body, raw, signal) {
  const res = await fetch(`/api/${path}`, {
    method, headers: { 'x-jellyupload': '1', ...(body && !raw && { 'content-type': 'application/json' }) },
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
  if (text && !sticky) noticeTimer = setTimeout(() => notice(), 7000);
}
async function act(work) {
  try { await work(); await poll(); } catch (e) { notice(e.message); }
}

// --- Views ---
let view = null;
function show(name) {
  view = name;
  for (const id of ['auth', 'queue', 'reformat', 'settings']) $(id).hidden = id !== name;
  $('top').hidden = name === 'auth';
  for (const id of ['queue', 'reformat', 'settings']) $(`nav-${id}`).toggleAttribute('aria-current', id === name);
}
function showAuth(setup) {
  if (view === 'auth') return;
  if ($('dialog').open) $('dialog').close();
  show('auth');
  const input = h('input', { type: 'password', id: 'password', required: true, 'aria-label': 'Password', placeholder: setup ? 'At least 8 characters' : 'Password', minLength: setup ? 8 : 1, autocomplete: setup ? 'new-password' : 'current-password' });
  $('auth').replaceChildren(h('div', { className: 'panel login' },
    h('img', { src: '/icon.svg', alt: '', width: 56, height: 56 }),
    h('h2', {}, setup ? 'Welcome to JellyUpload' : 'JellyUpload'),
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
function openDialog(title, ...content) {
  $('dialog-title').textContent = title;
  $('dialog-body').replaceChildren(...content.filter(Boolean));
  if (!$('dialog').open) $('dialog').showModal();
}
const closeDialog = () => $('dialog').close();
$('dialog-close').onclick = closeDialog;
$('dialog').addEventListener('close', () => {
  for (const v of $('dialog-body').querySelectorAll('video')) { v.removeAttribute('src'); v.load(); } // stops the download at once
  $('dialog-body').replaceChildren();
});
$('dialog').addEventListener('click', (e) => { if (e.target === $('dialog')) closeDialog(); });

// --- Upload from the browser ---
const IDLE = 'Drag files or folders here';
$('local').textContent = IDLE;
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
        $('local').textContent = `Receiving ${job.file.name}, ${Math.floor(received / job.file.size * 100)}%. ${bytes(left)} left at ${bytes(speed)}/s. Keep this page open.`;
      } catch (e) {
        if ([404, 413].includes(e.status)) break; // removed from the queue
        if (e.name === 'NotFoundError' || e.name === 'NotReadableError' || ++fails > 8 && !e.status) {
          try { await job.file.slice(0, 1).arrayBuffer(); } catch { notice(`${job.file.name} can no longer be read. Add it again.`); break; }
        }
        $('local').textContent = 'Lost connection to JellyUpload. Retrying ...';
        await sleep(Math.min(15000, 500 * 2 ** Math.min(fails, 5)));
        try { job.offset = (await api('GET', `items/${job.id}`)).received; } catch (err) { if (err.status === 404) break; }
      }
    }
    local.shift();
  }
  $('local').textContent = IDLE;
  running = false;
  poll();
}
window.addEventListener('beforeunload', (e) => { if (local.length) e.preventDefault(); });
window.addEventListener('dragover', (e) => { e.preventDefault(); $('drop').classList.add('over'); });
window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  $('drop').classList.remove('over');
  if (view !== 'queue' || $('dialog').open) return;
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  const out = [];
  try { for (const entry of entries) await fromEntry(entry, out); } catch (err) { notice(`Could not read the folder: ${err.message}`); }
  addFiles(out);
});
for (const id of ['pick-files', 'pick-folder']) {
  $(id).addEventListener('change', (e) => {
    addFiles([...e.target.files].map((file) => ({ file, path: `/${file.webkitRelativePath || file.name}` })));
    e.target.value = '';
  });
}

// --- Review ---
let state = { groups: [], items: [], libraries: [], drives: [] };
const cards = new Map();
const doubles = new Set(); // rows where the "To" episode field is shown
const base = (path) => path.split('/').at(-1);
const parent = (path) => path.split('/').slice(0, -1);
const tail = (parts, n) => parts.slice(-n).join(' / ');
const poster = (path, title) => (path
  ? h('img', { className: 'poster', src: `https://image.tmdb.org/t/p/w342${path}`, alt: `Poster: ${title}`, loading: 'lazy' })
  : h('div', { className: 'poster', icon: 'film' }));

function openFinder(group) {
  let type = group.type;
  let query = group.title ?? '';
  const results = h('div', {});
  const choose = async (choice) => {
    try { await api('PUT', `groups/${group.id}/match`, choice); closeDialog(); await poll(); } catch (e) { notice(e.message); }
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
// Episodes from TMDB, fetched once per show and season.
function episodesOf(group, season) {
  if (group.type !== 'tv' || !group.match?.tmdb || season === null) return [];
  const key = `${group.match.tmdb}/${season}`;
  if (!seasons.has(key)) {
    seasons.set(key, []);
    api('GET', `groups/${group.id}/season?n=${season}`).then((list) => {
      seasons.set(key, list);
      const now = state.groups.find((g) => g.id === group.id);
      if (now && cards.has(group.id)) renderCard(now);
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
async function openMenu(groupId) {
  let menus;
  try { menus = await api('GET', `groups/${groupId}/menus`); } catch (e) { notice(e.message); return; }
  if (!menus.length) { notice('No menu was found on this disc'); return; }
  const box = h('div', { className: 'menus' });
  openDialog('Disc menu', box);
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
    if (!item) return h('span', { className: 'soft' }, state.items.some((i) => i.group === groupId && i.rip && i.rip !== 'pending') || !group ? 'Not ripped, as it was not chosen' : 'Removed from the list');
    if (item.rip === 'pending' && !item.selected) return h('span', { className: 'soft' }, 'Not chosen for ripping');
    if (group?.type !== 'tv') return h('span', { className: 'soft' }, item.rip === 'pending' ? 'Chosen for ripping' : item.status !== 'review' ? 'Under Transfers' : item.rip === 'done' ? 'Ripped' : item.rip === 'failed' ? 'Could not be ripped' : 'Being ripped');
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
  const titleRow = (t, again) => {
    const known = state.groups.find((g) => g.id === groupId)?.titles?.find((x) => x.index === t);
    const item = itemOf(t);
    const pending = item?.rip === 'pending';
    const box = pending && h('input', { type: 'checkbox', id: `menu-pick-${t}`, checked: item.selected, onchange: async (e) => { await act(() => api('PATCH', `items/${item.id}`, { selected: e.target.checked })); again(); } });
    return h('li', {}, h(pending ? 'label' : 'span', { className: 'which', ...(pending && { htmlFor: `menu-pick-${t}` }) }, box, h('span', {}, `Title ${named(t)}`, known && h('span', { className: 'soft small' }, known.seconds < 90 ? `${known.seconds} s` : minutes(known.seconds)))), episodeField(t));
  };
  let marks = true;
  const draw = (n) => {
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
    const here = [...new Set(menu.buttons.map((b) => b.title).filter((t) => t !== null))].sort((a, b) => a - b);
    box.replaceChildren(...[
      menus.length > 1 && h('div', { className: 'steps' }, step('back', 'Previous menu', n - 1), h('span', { className: 'soft' }, `Menu ${n + 1} of ${menus.length}`), step('forward', 'Next menu', n + 1)),
      picture,
      screen && h('div', { className: 'menu-tools' }, video && menuTimeline(video),
        h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: marks, onchange: (e) => { marks = e.target.checked; picture.classList.toggle('plain', !marks); } }), 'Show titles')),
      !screen && h('p', { className: 'soft' }, `${menu.protected ? 'The picture is copy protected and cannot be shown.' : 'The picture could not be read.'} The boxes show where the buttons are.`,
        menu.protected && !menu.tried && [' ', h('a', { href: 'https://github.com/palletodap/jellyupload/blob/HEAD/docs/install.md#copy-protected-discs', target: '_blank', rel: 'noreferrer' }, 'How to show it')]),
      here.length > 0 && h('ul', { className: 'menu-titles' }, here.map((t) => titleRow(t, () => draw(n)))),
    ].filter(Boolean));
  };
  // Start with the menu that says most about the titles.
  const count = menus.map((m) => new Set(m.buttons.map((b) => b.title).filter((t) => t !== null)).size);
  draw(count.indexOf(Math.max(...count)));
  box.after(h('p', {}, h('button', { type: 'button', className: 'link', onclick: () => openDetails(groupId) }, 'Disc details')));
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
      item.readError && h('p', { className: 'warn' }, 'The drive had trouble reading the disc, which may be dirty or scratched. Watch the video before you upload it.'),
      pending && item.hidden && h('p', { className: 'soft' }, group.hidden?.find((t) => t.index === item.title)?.played ? 'Skipped by MakeMKV, but the disc menu plays it' : 'Skipped by MakeMKV'),
      pending && item.copyOf && h('p', { className: 'soft' }, `${Math.round(item.copyOf.part * 100)}% repeats other titles, mostly title ${group.titles?.find((t) => t.index === item.copyOf.title)?.label ?? item.copyOf.title + 1}`),
      on && tracks && h('p', { className: 'soft' }, trackText(tracks)),
      item.rip === 'failed' && h('p', { className: 'bad' }, `Rip failed: ${item.error}`),
      item.trackNote && h('p', { className: 'warn' }, item.trackNote),
      copyText(item) && h('p', { className: 'soft', id: `copy-text-${item.id}` }, copyText(item)),
      item.copying && h('progress', { id: `copy-${item.id}`, max: 1, value: item.copying.part, 'aria-label': 'Conversion progress' }),
      item.copyFailed && h('p', { className: 'warn' }, `Could not be converted, and is uploaded as it is on the disc: ${item.copyFailed}`),
      item.copy && h('p', { className: 'good' }, `Converted for browsers: ${bytes(item.copy.before.size)} became ${bytes(item.copy.after.size)}`),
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
const FORMATS = { original: 'As on the disc, MKV', mp4: 'For browsers, MP4' };
function formatRow(group, items) {
  const open = items.filter((i) => i.rip && !i.copy && !i.copying && !i.copyFailed);
  if (!group.disc || !open.length) return null;
  const select = h('select', { id: `format-${group.id}`, onchange: () => act(() => api('PATCH', `groups/${group.id}`, { format: select.value })) }, Object.entries(FORMATS).map(([value, text]) => h('option', { value }, text)));
  select.value = (open[0].format ?? 'original') === 'original' ? 'original' : 'mp4';
  return h('div', { className: 'numbering library' }, h('label', {}, 'Format', select), select.value !== 'original' && h('p', { className: 'soft' }, 'Converted after the rip, and uploaded instead of the MKV file.'));
}
// Where a title from a disc is with being converted, if it is going to be.
function copyText(item) {
  if (item.copying) return [PHASES[item.copying.phase] ?? 'Converting', `${Math.floor(item.copying.part * 100)}%`, item.copying.left && `${span(item.copying.left)} left`, item.copying.speedNow && `${item.copying.speedNow.toFixed(1)}x the speed of the film`].filter(Boolean).join(' · ');
  if (item.rip === 'done' && (item.format ?? 'original') !== 'original' && !item.copy && !item.copyFailed) return item.copyWait ?? 'Waiting to be converted for browsers';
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
    sent && h('p', { className: 'soft' }, 'Titles already under Transfers are not affected.'),
    h('div', { className: 'buttons' },
      ripped ? h('button', { className: 'primary', onclick: stop }, `Stop and keep ${titles(ripped)}`) : h('button', { className: 'danger', onclick: stop }, 'Stop'),
      ripped > 0 && h('button', { className: 'danger', onclick: () => run(() => api('DELETE', `groups/${id}`)) }, 'Stop and delete all'),
      h('button', { onclick: closeDialog }, 'Continue ripping')));
}
function footer(group, items) {
  const pending = items.some((i) => i.rip === 'pending');
  const ripping = items.some((i) => ['waiting', 'ripping'].includes(i.rip));
  const blocked = !group.match || !state.ready;
  return h('div', { className: 'card-foot' },
    pending || ripping
      ? h('label', { className: 'toggle' }, h('input', { type: 'checkbox', role: 'switch', id: `auto-${group.id}`, checked: group.auto, onchange: (e) => act(() => api('PATCH', `groups/${group.id}`, { auto: e.target.checked })) }), 'Upload when ripped')
      : h('button', { className: 'link danger', onclick: () => {
        const ripped = items.filter((i) => i.rip === 'done').length;
        if (!ripped || confirm(`Delete ${titles(ripped)} already ripped? You will need the disc to rip again.`)) act(() => api('DELETE', `groups/${group.id}`));
      } }, items.length === 1 ? 'Remove' : 'Remove all'),
    pending ? h('button', { className: 'primary', disabled: driveOf(group)?.status !== 'ready' || !items.some((i) => i.selected), onclick: () => act(async () => {
      await api('POST', `groups/${group.id}/rip`, { auto: group.auto });
      if (waitingGroups().length > 1) fold([group.id], true); // makes room for the next disc
    }) }, group.auto ? 'Rip and upload' : 'Rip')
      : ripping ? h('button', { className: 'danger', onclick: () => stopRipping(group.id) }, 'Stop ripping')
        : h('button', { className: 'primary', disabled: blocked || items.some((i) => i.rip === 'failed'), onclick: () => act(() => api('POST', `groups/${group.id}/approve`)) }, 'Upload'));
}
// Cards can be folded to one line that tells how far it is and whether something is needed. Remembered in this browser.
const folded = new Set(JSON.parse(localStorage.getItem('folded') ?? '[]'));
const waitingGroups = () => state.groups.filter((g) => state.items.some((i) => i.group === g.id && i.status === 'review'));
function fold(ids, on) {
  for (const id of ids) if (on) folded.add(id); else folded.delete(id);
  for (const id of folded) if (!state.groups.some((g) => g.id === id)) folded.delete(id);
  localStorage.setItem('folded', JSON.stringify([...folded]));
  render();
}
const foldButton = (group, name) => {
  const open = !folded.has(group.id);
  return h('button', { type: 'button', className: 'icon', id: `fold-${group.id}`, icon: open ? 'up' : 'down', title: open ? 'Fold' : 'Open', 'aria-label': `${open ? 'Fold' : 'Open'} ${name}`, 'aria-expanded': String(open), onclick: (e) => { e.stopPropagation(); fold([group.id], open); } });
};
function summary(group, items) {
  const chosen = items.filter((i) => i.rip !== 'pending' || i.selected);
  const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const failed = items.filter((i) => i.rip === 'failed').length;
  const unread = items.filter((i) => i.readError).length;
  const unnumbered = group.type === 'tv' && group.match ? chosen.filter((i) => !i.extra && (i.season === null || i.episode === null)).length : 0;
  const there = alreadyThere(items).length;
  const warnings = [group.error, there > 0 && `${count(there, 'title')} already on the server`, !group.match && !group.searching && 'Title not found', group.match && !group.certain && 'Check that the title is right', failed > 0 && `${count(failed, 'title')} could not be ripped`,
    unnumbered > 0 && `Choose episode for ${count(unnumbered, 'title')}`, unread > 0 && `The drive had trouble reading ${count(unread, 'title')}`].filter(Boolean);
  if (!group.disc) return { text: `${count(items.length, 'file')} ready for review`, warnings, part: null };
  if (items.some((i) => i.rip === 'pending')) return { text: chosen.length ? `Ready to rip ${count(chosen.length, 'title')}` : 'No titles chosen', warnings, part: null };
  // Titles that have been sent on already are part of the whole.
  const all = state.items.filter((i) => i.group === group.id && i.rip);
  const at = nowRipping(all) + 1;
  const sent = all.filter((i) => i.status === 'done').length;
  const uploaded = sent > 0 && `${sent} uploaded`;
  if (!all.some((i) => ['waiting', 'ripping'].includes(i.rip))) return { text: [`${count(all.filter((i) => i.rip === 'done').length, 'title')} ripped`, uploaded, !group.auto && 'waiting for you to press Upload'].filter(Boolean).join(' · '), warnings, part: null };
  const size = all.reduce((sum, i) => sum + i.size, 0);
  const part = size ? all.reduce((sum, i) => sum + i.size * (i.rip === 'done' ? 1 : i.rip === 'ripping' ? i.ripped : 0), 0) / size : 0;
  const drive = driveOf(group);
  const busy = drive?.status === 'ripping'; // also between two titles
  const left = busy ? discLeft(drive.left) : null;
  return { warnings, part, time: left?.left ?? '', done: left?.done ?? '',
    text: [`${Math.floor(part * 100)}%`, !at ? (busy ? 'Finding the next title' : 'Waiting for the drive') : all.length > 1 ? `Title ${at} of ${all.length}` : 'Ripping', at > 0 && !all[at - 1].phase && drive?.speed > 0 && `${bytes(drive.speed)}/s`, uploaded, state.drives.length > 1 && drive?.name].filter(Boolean).join(' · ') };
}
function foldedCard(group, items) {
  const m = group.match;
  const name = m ? `${m.title}${m.year ? ` (${m.year})` : ''}` : group.title || group.disc?.label || 'Unknown title';
  const { text, warnings, part, time, done } = summary(group, items);
  const from = [group.disc?.label, state.drives.length > 1 && driveOf(group)?.name].filter(Boolean).join(' · ');
  return h('article', { className: 'panel card folded', onclick: () => fold([group.id], false) },
    poster(m?.poster, m?.title),
    // While it rips, the time comes first and the details below the bar.
    h('div', { className: 'grow' }, ...(part === null ? [h('h3', {}, name), h('p', { id: `sum-${group.id}` }, text), from && h('p', { className: 'soft small' }, from)].filter(Boolean) : [
      h('div', { className: 'ends' }, h('h3', {}, name), h('strong', { id: `sum-time-${group.id}` }, time)),
      h('progress', { id: `sum-bar-${group.id}`, max: 1, value: part, 'aria-label': `Rip progress for ${name}` }),
      h('div', { className: 'ends soft small' }, h('span', { id: `sum-${group.id}` }, text), h('span', { id: `sum-done-${group.id}` }, done))]),
      warnings.length > 0 && h('p', { className: 'warn' }, warnings.join('. '))),
    foldButton(group, name));
}
function renderCard(group, force) {
  const items = state.items.filter((i) => i.group === group.id && i.status === 'review');
  const signature = JSON.stringify([group, state.ready, state.libraries, state.drives.length > 1, driveOf(group)?.name, driveOf(group)?.status, items.map((i) => [i.id, i.dest, i.season, i.episode, i.episodeEnd, i.extra, i.extraName, i.there, i.lang, i.selected, i.rip, i.phase, i.tracks, i.discTracks, i.error, i.readError, i.tiles, state.drawing === i.id, i.received === i.size, i.format, i.copying?.phase, i.copyWait, i.copyFailed, i.copy]), group.type === 'tv' && items.map((i) => episodesOf(group, i.season))]);
  const old = cards.get(group.id);
  if (folded.has(group.id)) {
    const { text, warnings, part, time, done } = summary(group, items);
    const look = JSON.stringify(['folded', group.match, group.title, warnings, part === null, state.drives.length > 1, driveOf(group)?.name]);
    if (old?.signature === look) {
      const put = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
      put(`sum-${group.id}`, text);
      if (part !== null) { $(`sum-bar-${group.id}`).value = part; put(`sum-time-${group.id}`, time); put(`sum-done-${group.id}`, done); }
      return;
    }
    return placeCard(group, foldedCard(group, items), look);
  }
  if (old && !force && !old.el.classList.contains('folded')) {
    for (const i of items) if (i.copying && $(`copy-${i.id}`)) { $(`copy-${i.id}`).value = i.copying.part; if ($(`copy-text-${i.id}`).textContent !== copyText(i)) $(`copy-text-${i.id}`).textContent = copyText(i); }
    for (const i of items) if (i.rip === 'ripping' && $(`rip-${i.id}`)) { $(`rip-${i.id}`).value = i.ripped; const text = $(`rip-text-${i.id}`); if (text) text.textContent = percentOf(i); }
    if (old.signature === signature) return;
    const active = document.activeElement;
    if (old.el.contains(active) && active.matches('input:not([type=checkbox])') && active.value !== active.defaultValue) return; // do not disturb typing
  }
  const m = group.match;
  const shown = shorts.has(group.id) || items.every(isShort) ? items : items.filter((i) => !isShort(i));
  const main = items.some((i) => i.dest && !i.extra) ? items.filter((i) => !i.extra) : items;
  const dirs = [...new Set(main.filter((i) => i.dest).map((i) => parent(i.dest).join('/')))];
  const folder = !dirs.length ? null : group.type === 'movie' ? tail(dirs[0].split('/'), 2) : dirs.length === 1 ? tail(dirs[0].split('/'), 3) : tail(parent(dirs[0]), 2);
  const el = h('article', { className: 'panel card' },
    h('div', { className: 'card-head' },
      poster(m?.poster, m?.title),
      h('div', { className: 'grow' },
        h('h3', {}, m ? `${m.title}${m.year ? ` (${m.year})` : ''}` : group.title || group.disc?.label || 'Unknown title'),
        h('p', { className: 'soft' }, group.searching ? 'Looking up the title ...' : [group.type === 'tv' ? 'Show' : 'Movie', group.disc && `DVD: ${group.disc.label}`, state.drives.length > 1 && driveOf(group)?.name].filter(Boolean).join(' · ')),
        (m?.tmdb || m?.imdb || group.menus > 0) && h('div', { className: 'links' },
          m?.tmdb && external(`TMDB ${m.tmdb}`, `https://www.themoviedb.org/${group.type}/${m.tmdb}`, `Open ${m.title} on TMDB`),
          m?.imdb && external(`IMDb ${m.imdb}`, `https://www.imdb.com/title/${m.imdb}/`, `Open ${m.title} on IMDb`),
          group.menus > 0 && h('button', { type: 'button', className: 'external', onclick: () => openMenu(group.id) }, 'Show disc menu')),
        folder && h('p', { className: 'soft', title: dirs.join('\n') }, `Saved in ${folder}`),
        !group.searching && !group.certain && h('p', { className: 'pill' }, m ? 'Check that the title is right' : 'Title not found'),
        group.hidden?.length > 0 && items.some((i) => i.rip === 'pending' && i.hidden) && h('div', { className: 'pill' },
          `MakeMKV skipped ${group.hidden.length === 1 ? 'a long title' : `${group.hidden.length} long titles`}. JellyUpload can read ${group.hidden.length === 1 ? 'it' : 'them'} by itself${group.locked ? ', but this disc is copy protected' : ': tick the one you want'}. `,
          group.locked ? h('a', { href: 'https://github.com/palletodap/jellyupload/blob/HEAD/docs/install.md#copy-protected-discs', target: '_blank', rel: 'noreferrer' }, 'What to do') : h('button', { type: 'button', className: 'link inline', onclick: () => openDetails(group.id) }, 'Disc details')),
        group.onlyMissing && items.some((i) => i.rip === 'pending') && h('p', { className: 'pill' }, 'Only what was missing last time is shown. Press Read again on the drive to see every title'),
        group.unchecked && h('p', { className: 'pill' }, 'The server could not be checked for titles it already has. Trying again'),
        group.existing && group.type === 'movie' && !items.some((i) => i.there) && h('p', { className: 'pill' }, 'This movie already has a folder on the server'),
        !state.ready ? h('p', { className: 'pill' }, 'Set up the connection and libraries under Settings first')
          : !state.libraries.some((l) => l.type === group.type) && h('p', { className: 'pill' }, `Add a library for ${group.type === 'tv' ? 'shows' : 'movies'} under Settings first`),
        group.waits?.length > 0 && h('p', { className: 'pill' }, `Waiting for you. ${group.waits.join('. ')}`),
        group.error && h('p', { className: 'bad' }, group.error)),
      h('button', { className: m ? '' : 'primary', disabled: group.searching, onclick: () => openFinder(group) }, m ? 'Change title' : 'Find title'),
      foldButton(group, m?.title ?? (group.title || 'this title'))),
    libraryRow(group),
    numbering(group, items),
    trackRows(group, items),
    formatRow(group, items),
    skipRow(group, items),
    h('ul', {}, shown.map((i) => fileRow(group, i, shown.length === 1))),
    shortTitles(group, items),
    footer(group, items));
  placeCard(group, el, signature);
}
function placeCard(group, el, signature) {
  const old = cards.get(group.id);
  const focus = old?.el.contains(document.activeElement) ? document.activeElement.id : null;
  if (old) old.el.replaceWith(el); else $('review').append(el);
  cards.set(group.id, { el, signature });
  if (focus) $(focus)?.focus();
}

// --- Transfers ---
// What Jellyfin has been asked, on both pages.
const scanLooks = {};
function showScan(id) {
  const s = state.scan;
  const again = s?.again > Date.now() + 90000 ? `in ${Math.ceil((s.again - Date.now()) / 60000)} minutes` : 'in a moment';
  const text = !s ? '' : s.waits ? (s.ok === false ? `Jellyfin could not be asked to scan: ${s.error}. It is asked again ${again}.` : 'Jellyfin is asked to scan when everything that is on its way is done.')
    : s.at ? `Jellyfin was asked to scan ${s.names ? new Intl.ListFormat('en').format(s.names) : 'all libraries'} at ${new Date(s.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.${s.check ? ` It cannot be seen whether the videos have turned up: ${s.check}.` : ''}` : '';
  if (scanLooks[id] === text) return;
  scanLooks[id] = text;
  $(id).replaceChildren(text, ...(s?.waits ? [' ', h('button', { type: 'button', className: 'link', onclick: () => act(() => api('POST', 'scan', {})) }, 'Ask now')] : []));
}
const seenText = { wait: 'Jellyfin has not been asked to scan yet', asked: 'Waiting for Jellyfin to scan', yes: 'In Jellyfin', no: 'Jellyfin has not found it. Look for the title there, and check that the library uses this folder' };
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
    queued: item.away ? 'Waiting: connect the disk it is on' : receiving ? `Receiving, ${percent}%` : item.error ? `Retrying automatically: ${item.error}` : state.drawing === item.id ? 'Making timeline images' : copyText(item) ?? 'Waiting',
    sending: `Uploading, ${percent}% of ${bytes(item.size)}${speedText(item)}`,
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
      item.copyFailed && h('p', { className: 'warn' }, `Not converted: ${item.copyFailed}`),
      item.copying && item.status === 'queued' && h('progress', { max: 1, value: item.copying.part, 'aria-label': 'Conversion progress' }),
      (item.status === 'sending' || receiving) && h('progress', { max: 100, value: percent, 'aria-label': 'Progress' })),
    h('div', { className: 'buttons' }, compareButton(item), checkButton(item),
      item.tiles > 0 && (item.status !== 'done' || item.local) && button('tiles', 'Show timeline images', 'link'),
      item.status === 'done' ? item.local && [button('remove', 'Delete copy', 'link danger'), button('resend', 'Send again')]
        : [button('remove', 'Cancel', 'link danger'), item.status === 'conflict' && button('overwrite', 'Overwrite'), item.error && button('retry', 'Try now')]));
}
// The listener sits on the list, so no click is lost when the rows are redrawn.
$('transfers').addEventListener('click', (e) => {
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
    menu: button('Show disc menu', () => openMenu(state.drives.find((d) => d.id === id)?.group)),
    rescan: button('Read again', () => act(() => api('POST', `drives/${id}/rescan`))),
    eject: button('Eject', () => act(() => api('POST', `drives/${id}/eject`))),
  };
  p.el = h('section', { className: 'panel' }, h('span', { className: 'badge', icon: 'disc' }), h('div', { className: 'grow' }, p.name, p.text, p.time), h('div', { className: 'buttons' }, p.menu, p.rescan, p.eject));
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
    if (!drivePanels.has(id)) { drivePanels.set(id, drivePanel(id)); $('sources').append(drivePanels.get(id).el); }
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
    p.rescan.hidden = !['ready', 'finished', 'error'].includes(status);
    p.eject.hidden = status === 'ripping' || Boolean(open);
  }
  $('sources').classList.toggle('many', state.drives.length > 1);
}
// --- Full auto ---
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
    notice('Full auto is off. A disc that is being ripped is finished first');
  };
  const used = space && !space.away ? 1 - space.free / space.total : 0;
  $('auto').className = `panel${auto.rip ? ' on' : ''}`;
  $('auto').replaceChildren(...[h('span', { className: 'badge', icon: 'bolt' }),
    h('div', { className: 'grow' }, h('h2', {}, 'Full auto'),
      h('p', { className: paused ? 'warn' : 'soft' }, !auto.rip ? 'Just insert discs. The rest happens by itself.' : paused ? 'Your language settings have changed. Movies wait until you accept them. '
        : auto.upload ? 'On. Insert discs. Movies are uploaded when everything fits.' : 'On. Insert discs, and look through them when you like.', ' ',
      auto.rip && h('button', { type: 'button', className: 'link inline', onclick: openAuto }, paused ? 'Look at them' : 'How it works'))),
    space?.away && h('p', { className: 'room bad' }, `The disk ${space.name} is not connected`),
    space && !space.away && h('div', { className: 'room' }, h('p', {}, h('strong', {}, space.discs ? `Room for about ${space.discs} DVD${space.discs === 1 ? '' : 's'}` : 'No room for more DVDs')),
      h('div', { className: `gauge${space.discs < 1 ? ' full' : space.discs < 4 ? ' low' : ''}`, role: 'img', 'aria-label': `${bytes(space.free)} free of ${bytes(space.total)}` }, h('i', { style: `width:${(used * 100).toFixed(1)}%` })),
      h('p', { className: 'soft' }, `${bytes(space.free)} free of ${bytes(space.total)}${space.name ? ` on ${space.name}` : ''}`)),
    h('input', { type: 'checkbox', role: 'switch', id: 'auto-switch', checked: auto.rip, 'aria-label': 'Full auto', onchange: change })].filter(Boolean));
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
  openDialog('Full auto',
    h('ol', { className: 'story' },
      step('disc', 'Insert a DVD', 'In any drive'), step('bolt', 'It rips', 'By itself', 'blue'), step('eject', 'It comes out', 'Insert the next one'), step('moon', 'In the evening', 'Check and upload', 'dark')),
    h('ul', { className: 'cases' },
      h('li', {}, h('span', { className: 'big red', icon: 'scratched' }), h('div', {}, h('strong', {}, 'Cannot read the disc?'), h('p', { className: 'soft' }, 'It tries again. Then the disc comes out, and you see it in a list. Clean it and insert it again.'))),
      h('li', {}, h('span', { className: 'big green', icon: 'check' }), h('div', {}, h('strong', {}, 'Already have it?'), h('p', { className: 'soft' }, 'The disc is skipped.')))),
    h('section', { className: 'choices' }, h('div', { className: 'heading' }, h('h3', {}, 'Your languages'), h('button', { type: 'button', className: 'link', onclick: () => { closeDialog(); tab = 'dvd'; $('nav-settings').click(); } }, 'Change')),
      rule('sound', 'Audio', langs(rules.audioLangs)), rule('text', 'Subtitles', langs(rules.subLangs)),
      rule(rules.otherLangs === 'keep' ? 'check' : 'trash', 'Other languages', rules.otherLangs === 'keep' ? 'Kept' : 'Removed'),
      rule('play', 'Subtitles turned on', { auto: 'When the audio is in another language', always: 'Always', never: 'Never' }[rules.subsOn])),
    h('section', { className: 'choices' }, h('label', { className: 'toggle' }, h('span', { className: 'big blue', icon: 'upload' }), h('span', { className: 'grow' }, h('strong', {}, 'Upload movies by itself'), h('span', { className: 'soft block' }, 'Only when all of this fits')), upload), more),
    h('div', { className: 'buttons go' }, h('button', { type: 'button', onclick: closeDialog }, icon('close'), 'Cancel'),
      h('button', { type: 'button', className: 'primary', id: 'auto-go', onclick: () => act(async () => { await api('PUT', 'auto', { rip: true, upload: upload.checked, rules }); closeDialog(); }) }, icon('check'), auto.rip ? 'Yes, save' : 'Yes, start')));
}
// Discs to clean and insert again, and those that were skipped.
let againLook = '';
function renderAgain() {
  const look = JSON.stringify(state.discs);
  if (look === againLook) return;
  againLook = look;
  $('again-section').hidden = !state.discs.length;
  const bad = state.discs.filter((d) => d.state !== 'skipped');
  $('again-section').querySelector('h2').textContent = bad.length ? `Try ${bad.length === 1 ? 'this disc' : `these ${bad.length} discs`} again` : 'Skipped discs';
  const row = (d) => {
    const skipped = d.state === 'skipped';
    const which = d.missing.map((m) => (m.episode ? `S${String(m.season).padStart(2, '0')}E${String(m.episode).padStart(2, '0')}` : `title ${m.label ?? m.title + 1}`)).join(', ');
    const what = skipped ? `Skipped: ${d.reason.toLowerCase()}` : !d.missing.length ? 'The disc could not be read' : `${d.missing.length} of ${d.total} ${d.total === 1 ? 'title' : 'titles'} missing or damaged: ${which}`;
    const when = new Date(d.time).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return h('li', { className: 'disc' }, h('span', { className: `big ${skipped ? 'green' : 'red'}`, icon: skipped ? 'check' : 'scratched' }),
      h('div', { className: 'grow' }, h('p', { className: 'name' }, d.title ? `${d.title} · ${d.label}` : d.label || 'Disc without a name'), h('p', { className: skipped ? 'soft' : 'warn' }, what),
        h('p', { className: 'soft' }, [d.drive, when, !skipped && d.missing.length > 0 && d.reason].filter(Boolean).join(' · ')),
        !skipped && h('p', { className: 'soft' }, d.missing.length ? 'Clean the disc and insert it again. Only what is missing is ripped.' : 'Clean the disc and insert it again, or try another drive.')),
      h('button', { type: 'button', className: 'icon', icon: 'close', title: 'Remove from the list', 'aria-label': `Remove ${d.label || 'the disc'} from the list`, onclick: () => act(() => api('DELETE', `discs/${d.id}`)) }));
  };
  $('again').replaceChildren(...bad.map(row), ...state.discs.filter((d) => d.state === 'skipped').map(row));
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

let lastTransfers = '';
let allDone = false; // whether every finished upload is shown, or only the latest
const LATEST = 4;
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
  renderDrives();
  renderAuto();
  renderAgain();
  const waiting = waitingGroups();
  for (const [id, { el }] of cards) if (!waiting.some((g) => g.id === id)) { el.remove(); cards.delete(id); }
  for (const g of waiting) renderCard(g);
  $('review-section').hidden = !waiting.length;
  $('fold-all').hidden = waiting.length < 2;
  $('fold-all').textContent = waiting.every((g) => folded.has(g.id)) ? 'Open all' : 'Fold all';

  const order = { sending: 0, conflict: 1, queued: 2, done: 3 };
  const moving = state.items.filter((i) => i.status !== 'review').sort((a, b) => order[a.status] - order[b.status] || (b.finished ?? 0) - (a.finished ?? 0));
  const signature = JSON.stringify([moving, state.drawing, state.speed, allDone]);
  if (signature !== lastTransfers) {
    const focused = document.activeElement.dataset;
    const { act: action, id } = focused ?? {};
    const done = moving.filter((i) => i.status === 'done');
    const hide = done.length > LATEST;
    const shown = hide && !allDone ? moving.slice(0, moving.length - done.length + LATEST) : moving;
    $('transfers').replaceChildren(...shown.map(transferRow), ...(hide ? [h('li', { className: 'more' },
      h('button', { type: 'button', className: 'link', 'data-act': 'all-done', 'data-id': 'all', 'aria-expanded': String(allDone), onclick: () => { allDone = !allDone; render(); } },
        icon(allDone ? 'up' : 'down'), allDone ? `Show only the latest ${LATEST}` : `Show all ${done.length} finished`))] : []));
    if (action) $('transfers').querySelector(`[data-act="${action}"][data-id="${id}"]`)?.focus();
    lastTransfers = signature;
  }
  renderServer();
  $('transfers').hidden = !moving.length;
  $('transfer-section').hidden = !moving.length && !state.server.length;
  $('clear-done').hidden = !moving.some((i) => i.status === 'done' && !i.local);
  showScan('scan');
}
let offline = false;
let failing = null; // since when nothing has come through
let build = null; // the version of this page
let asked = 0;
let shown = 0;
let asking = 0;
const PATIENCE = 8000; // a phone often loses a request or two, for example when it wakes up
async function poll() {
  if (view !== 'queue' && view !== 'reformat') { failing = null; if (offline) { offline = false; notice(); } return; }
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
    notice(state?.power.off ? OFF : 'No connection to JellyUpload. Retrying ...', { sticky: true });
    return;
  } finally { asking--; }
  build ??= state.build;
  // JellyUpload has been updated. On a home screen there is no button for loading the page again.
  if (state.build !== build && !document.querySelector('dialog[open]') && !document.activeElement?.matches('input, select')) { location.reload(); return; }
  if (view === 'reformat') renderReformat(); else render();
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
        h('span', { className: 'grow' }, h('span', { className: 'name' }, 'No DVD drive found'), h('span', { className: 'soft' }, 'Connect it to a USB port on the machine JellyUpload runs on. It appears here by itself.'))),
    ].filter(Boolean));
    if (focused) [...box.querySelectorAll('input')].find((i) => i.value === focused)?.focus();
  }
  const refresh = async () => { try { draw(await api('GET', 'drives')); } catch { /* the next try is in a moment */ } };
  refresh();
  const timer = setInterval(() => { if (!box.isConnected) clearInterval(timer); else if (box.offsetParent) refresh(); }, 3000);
  return h('div', {}, input, box);
}
// Where rips and files are kept until they are uploaded. Takes effect at once.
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
      seen.unknown && h('p', { className: 'warn' }, 'There is something on the disk that JellyUpload cannot read. Look at it on another computer first if you are not sure.'),
      !files.length && !seen.unknown && h('p', { className: 'soft' }, 'No files were found on it.'),
      h('p', { className: 'soft' }, 'Windows and Mac can also read exFAT. New files are kept on the disk from then on.'),
      h('form', { onsubmit: (e) => { e.preventDefault(); if (go.disabled) return; closeDialog(); run(`Formatting ${title}. Do not unplug it ...`, `disks/${disk}/format`, 'The disk is formatted and in use', { print: seen.print, confirm: 'ERASE' }); } },
        h('label', { htmlFor: 'erase-word' }, 'Type ERASE to go on'), word,
        h('div', { className: 'buttons go' }, h('button', { type: 'button', onclick: closeDialog }, 'Cancel'), go)));
    word.focus();
  }
  // What JellyUpload keeps on a disk, and why it is still there.
  async function showFiles(id, title) {
    let seen;
    try { seen = await api('GET', `disks/${id || 'own'}/contents`); } catch (e) { notice(e.message); return; }
    const left = seen.files.filter((f) => f.kind === 'left');
    const date = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const why = (f) => ({
      reformat: 'Being made, or waiting for you', texts: 'Kept until you clear the upload from the list, so that you can correct them',
      review: 'Ready for review. Upload or remove it on the front page', queued: 'Waiting to be uploaded', ripping: 'Being ripped now',
      copy: f.deleteAt ? (f.deleteAt <= Date.now() ? 'Uploaded. The copy is deleted in a moment' : `Uploaded. The copy is deleted ${date(f.deleteAt)}`) : 'Uploaded. The copy is kept until you remove it',
      left: `Not used by JellyUpload any more${f.changed ? `. From ${date(f.changed)}` : ''}`,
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
        : h('p', {}, 'JellyUpload has no files here.'),
      id && seen.other > 0 && h('p', { className: 'soft' }, seen.other < 1e9 ? `The disk itself uses ${bytes(seen.other)} to keep track of its files. That is normal.` : `${bytes(seen.other)} is used by other things on the disk, outside JellyUpload's folder.`),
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
const INSTALL = 'wget -qO- https://raw.githubusercontent.com/palletodap/jellyupload/HEAD/install.sh | sudo bash';
let updateTimer;
// `watch` is set while an update or a restart is under way; the app goes away for a moment and comes back.
// Disk space and how the machine is doing. Kept up to date while the page is open.
async function renderSystem(box, onCopies) {
  if (!box.isConnected || box.closest('[hidden]')) return;
  let s = null;
  try { s = await api('GET', 'system'); } catch (e) { if (!box.children.length) box.replaceChildren(h('p', { className: 'bad' }, e.message)); }
  if (s) {
    const { disk, memory } = s;
    const parts = [['copies', 'Local copies', disk.copies], ['waiting', 'Not uploaded yet', disk.waiting], ['other', 'Debian and programs', disk.other], ['free', 'Free', disk.free]];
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
  const again = (options) => { updateTimer = setTimeout(() => box.isConnected && renderUpdate(box, options), 2000); };
  let u;
  try { u = await api('GET', `update${check ? '?check' : ''}`); } catch (e) {
    if (!watch || e.status === 401) { box.replaceChildren(h('p', { className: 'bad' }, e.message)); return; }
    watch.away = true;
    box.replaceChildren(h('p', {}, watch.restart ? 'The machine is restarting ...' : 'JellyUpload is restarting ...'), h('progress', { 'aria-label': 'Working' }));
    return again({ watch });
  }
  if (u.running) {
    box.replaceChildren(h('p', {}, `Updating: ${u.step.replace(/^\d\/\d /, '')}`), h('progress', { 'aria-label': 'Updating' }), h('p', { className: 'soft' }, 'This can take several minutes. You can close the page; it continues by itself.'));
    return again({ watch: watch ?? {} });
  }
  if (watch?.restart && !watch.away) return again({ watch });
  if (watch && !watch.restart && u.result !== 'failed') { sessionStorage.setItem('updated', u.result); location.reload(); return; } // the page itself may be new
  const start = async (what, question) => {
    if (!confirm(question)) return;
    try { await api('POST', what); renderUpdate(box, { watch: { restart: what === 'restart' } }); } catch (e) { notice(e.message); }
  };
  const failed = { failed: 'The last update did not succeed. Try again in a little while.', partial: 'JellyUpload was updated, but Debian was not. Try again in a little while.' }[u.result];
  const status = u.error ?? (u.changes === null ? 'The installed version is unknown.' : u.changes.length ? 'A new version of JellyUpload is ready.' : 'JellyUpload is up to date.');
  box.replaceChildren(...[
    h('div', { className: 'panel box' }, h('p', { className: 'name' }, status),
      u.changes?.length > 0 && h('ul', { className: 'news' }, u.changes.slice(0, 12).map((c) => h('li', {}, c))),
      h('p', { className: 'soft' }, [u.version && `Installed version: ${u.version.slice(0, 7)}`, u.finished && u.result !== 'failed' && `last updated ${new Date(u.finished).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })}`].filter(Boolean).join(', '))),
    failed && h('p', { className: 'bad' }, failed),
    failed && u.log.length > 0 && h('details', {}, h('summary', {}, 'Details'), h('pre', {}, u.log.join('\n'))),
    u.restart && h('p', { className: 'warn' }, 'Restart the machine to finish updating Debian.'),
    u.supported ? h('div', { className: 'buttons' },
      h('button', { type: 'button', className: u.restart && !u.changes?.length ? '' : 'primary', onclick: () => start('update', 'Update JellyUpload and Debian now? Uploads pause and continue afterwards.') }, 'Update now'),
      h('button', { type: 'button', className: u.restart && !u.changes?.length ? 'primary' : '', onclick: () => start('restart', 'Restart the machine now? Uploads continue afterwards.') }, 'Restart machine'),
      h('button', { type: 'button', className: 'link', onclick: () => renderUpdate(box, { check: true }) }, 'Check again'))
      : h('div', {}, h('p', {}, 'Run this once on the machine. After that, you can update from here.'), h('pre', {}, INSTALL)),
  ].filter(Boolean));
}
let tab = 'connection';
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
  pane('dvd', 'DVD', 'Drives are found automatically. Nothing is ripped until you press Rip, unless full auto is on.',
    h('div', { className: 'panel group' }, drivePicker(v.dvdDrive, changed)),
    group(h('div', { className: 'setting' }, h('label', { htmlFor: 'set-makemkvKey' }, 'MakeMKV key', h('p', { className: 'soft' }, 'Get the free beta key on the ', h('a', { href: 'https://forum.makemkv.com/forum/viewtopic.php?f=5&t=1053', target: '_blank', rel: 'noreferrer' }, 'MakeMKV forum'), '. It changes now and then.')), secret('makemkvKey'))),
    tester('dvd', 'Test drive'),
    h('h3', {}, 'Languages'), h('p', { className: 'soft' }, 'The first language in the list that is on the disc becomes the default.'),
    group(row('Audio', priorityList('audioLangs', v.audioLangs, changed)), row('Subtitles', priorityList('subLangs', v.subLangs, changed)),
      row('Other languages', choice('otherLangs', { keep: 'Keep', drop: 'Remove, except the original language' })),
      row('Turn on subtitles', choice('subsOn', { auto: 'When the audio is in another language', always: 'Always', never: 'Never' }))),
    h('h3', {}, 'Format'), h('p', { className: 'soft' }, 'Browsers cannot play what is on a DVD without Jellyfin converting it. JellyUpload can do it once, before the upload. You can choose for each disc too.'),
    group(row('Upload', choice('ripFormat', FORMATS)))),
  pane('jellyfin', 'Jellyfin', 'Optional. With an address and a key, Jellyfin is asked to scan when all uploads are done, and only the libraries that got something new. Create the key in Jellyfin under Dashboard, API Keys.',
    group(h('div', { className: 'setting' }, h('label', { htmlFor: 'set-trickplay' }, 'Timeline images (trickplay)', h('p', { className: 'soft' }, 'For each library in Jellyfin, turn on trickplay, "Save trickplay images next to media" and "Extract trickplay images during the library scan".')), choice('trickplay', { on: 'Make them here', off: 'Leave it to Jellyfin' }))),
    group(row('Address', input('jellyfinUrl', { placeholder: 'http://192.168.1.20:8096' })), row('API key', secret('jellyfinKey'))), tester('jellyfin', 'Test Jellyfin')),
  pane('copies', 'Storage', 'Where rips and files are kept until they are uploaded. Plug in a bigger disk if you need more room, and choose it here. Nothing on it is deleted: files go in a folder called JellyUpload.',
    diskPicker(), h('p', { className: 'soft' }, 'Files stay on the disk they are on, so you can change disk at any time. Press Disconnect before you unplug or format one.'),
    h('h3', {}, 'After the upload'), h('p', { className: 'soft' }, 'How long a file is kept here after a successful upload. This also applies to copies already here.'),
    group(row('Delete the copy', choice('keepDays', { 0: 'Immediately', 1: 'After 1 day', 3: 'After 3 days', 7: 'After 7 days', 14: 'After 14 days', 30: 'After 30 days', forever: 'Never' })))),
  save);
  const passwords = h('form', { onsubmit: async (e) => {
    e.preventDefault();
    try { await api('POST', 'password', Object.fromEntries(new FormData(e.target))); e.target.reset(); notice('Password changed'); } catch (err) { notice(err.message); }
  } }, pane('password', 'Password', 'The one you use to log in to JellyUpload.',
    group(row('Current', h('input', { type: 'password', id: 'pw-current', name: 'current', required: true, autocomplete: 'current-password' })),
      row('New', h('input', { type: 'password', id: 'pw-new', name: 'password', required: true, minLength: 8, placeholder: 'At least 8 characters', autocomplete: 'new-password' }))),
    h('div', { className: 'end' }, h('button', { className: 'primary' }, 'Change password'))));

  const idle = h('select', { id: 'idle-off', onchange: async () => {
    try { await api('PUT', 'settings', { idleOff: idle.value }); v.idleOff = idle.value; notice('Settings saved'); } catch (e) { idle.value = v.idleOff; notice(e.message); }
  } }, Object.entries({ 0: 'Never', 30: 'After 30 minutes', 60: 'After 1 hour', 120: 'After 2 hours', 240: 'After 4 hours' }).map(([value, text]) => h('option', { value }, text)));
  idle.value = v.idleOff;
  const turnOff = async () => {
    if (!confirm('Turn the machine off now? The queue is kept, and uploads continue when you turn it on again with its power button.')) return;
    try { await api('POST', 'poweroff'); $('nav-queue').click(); } catch (e) { notice(e.message); }
  };
  const updates = h('div', { id: 'update' });
  const machine = h('div', { id: 'system' });
  const updating = pane('system', 'System', 'Disk space, information about this machine, updates and power.', machine,
    h('h3', {}, 'Update'), h('p', { className: 'soft' }, 'Gets the newest JellyUpload and the updates for Debian. Your settings and the queue are kept.'), updates,
    h('h3', {}, 'Power'), h('p', { className: 'soft' }, 'When the machine is off, press its power button to use it again. Everything in the queue is kept.'),
    group(h('div', { className: 'setting' }, h('label', { htmlFor: 'idle-off' }, 'Turn off when idle', h('p', { className: 'soft' }, 'Only when nothing is being ripped or uploaded, and nobody is using JellyUpload.')), idle)),
    h('div', { className: 'buttons' }, h('button', { type: 'button', onclick: turnOff }, 'Shut down')),
    h('h3', {}, 'Credits'),
    h('p', { className: 'credit soft' }, h('img', { src: 'tmdb.svg', alt: 'TMDB' }), 'Titles, episodes and posters come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.'),
    h('p', { className: 'soft' }, 'DVDs are read with ', h('a', { href: 'https://www.makemkv.com', target: '_blank', rel: 'noreferrer' }, 'MakeMKV'), '. FFmpeg and MKVToolNix take care of the video files.'));
  const tabs = h('nav', { id: 'tabs', 'aria-label': 'Settings' });
  const pick = (id) => {
    tab = id;
    if (id === 'system') setTimeout(() => { renderSystem(machine, () => pick('copies')); renderUpdate(updates); });
    for (const el of $('settings').querySelectorAll('.pane')) el.hidden = el.dataset.tab !== id;
    for (const el of tabs.children) el.toggleAttribute('aria-current', el.dataset.tab === id);
  };
  tabs.append(...[['connection', 'upload', 'Connection'], ['libraries', 'folder', 'Libraries'], ['titles', 'tag', 'Titles'], ['dvd', 'disc', 'DVD'], ['jellyfin', 'film', 'Jellyfin'], ['copies', 'server', 'Storage'], ['password', 'lock', 'Password'], ['system', 'system', 'System']]
    .map(([id, name, text]) => h('button', { type: 'button', icon: name, 'data-tab': id, onclick: () => pick(id) }, text)));
  $('settings').replaceChildren(tabs, h('div', {}, form, passwords, updating));
  pick(tab);
  show('settings');
}

// --- Convert (beta) ---
const CODECS = { mpeg2video: 'MPEG-2', mpeg1video: 'MPEG-1', h264: 'H.264', hevc: 'H.265', vc1: 'VC-1', av1: 'AV1', ac3: 'Dolby Digital', eac3: 'Dolby Digital Plus', dts: 'DTS', aac: 'AAC', mp3: 'MP3', mp2: 'MP2', truehd: 'TrueHD', flac: 'FLAC' };
const codec = (name) => CODECS[name] ?? name;
const PHASES = { fetched: 'Fetched, and waiting for its turn', turn: 'Waiting for another file to be moved', fetching: 'Fetching the original', reading: 'Looking at the file', subtitles: 'Reading the subtitles', checking: 'Looking at the picture', converting: 'Converting', comparing: 'Making clips to compare', sending: 'Sending the copy' };
let jobLook = '';
let filmLook = null;
const span = (seconds) => (seconds < 60 ? 'less than a minute' : seconds < 5400 ? minutes(seconds) : `${Math.round(seconds / 3600)} hours`);
const about = (seconds) => (seconds < 60 ? span(seconds) : `about ${span(seconds)}`);
const videos = (n) => `${n} ${n === 1 ? 'video' : 'videos'}`;
function renderReformat() {
  const { jobs, paused, trouble, left, originals, gain } = state.reformat;
  renderOriginals(originals);
  showScan('scan-copies');
  const look = JSON.stringify([jobs.map((j) => ({ ...j, part: 0, left: 0, speedNow: 0 })), paused, trouble, gain]);
  if (look !== jobLook) {
    jobLook = look;
    $('reformat-job').hidden = !jobs.length;
    if (jobs.length) {
      const top = $('reformat-job').querySelector('.jobs')?.scrollTop ?? 0;
      $('reformat-job').replaceChildren(...queueView(state.reformat));
      $('reformat-job').querySelector('.jobs').scrollTop = top;
    }
  }
  for (const job of jobs) {
    const row = document.getElementById(`job-${job.id}`);
    if (!row?.querySelector('progress')) continue;
    row.querySelector('progress').value = job.part;
    const text = jobText(job);
    if (row.querySelector('.job-text').textContent !== text) row.querySelector('.job-text').textContent = text;
  }
  const sum = jobs.length ? queueText(jobs, left) : '';
  if (jobs.length && $('reformat-sum').textContent !== sum) $('reformat-sum').textContent = sum;
  // What is in the list, or has a copy by now, cannot be chosen.
  const now = JSON.stringify(jobs.map((j) => [j.id, ['sent', 'failed'].includes(j.status)]));
  if (now !== filmLook) { filmLook = now; pickFilm($('reformat-pick').dataset.path ?? '', true); }
}
function queueText(jobs, left) {
  const count = (...statuses) => jobs.filter((j) => statuses.includes(j.status)).length;
  const rest = count('waiting', 'fetched', 'working');
  const again = jobs.filter((j) => j.reread).length;
  return [again && `${again} to read again`, rest && `${rest} to go${left ? `, ${about(left)}` : ''}`, count('ready') && `${count('ready')} ready`, count('sent') && `${count('sent')} done`, count('failed') && `${count('failed')} failed`].filter(Boolean).join(' · ') || 'Sending';
}
const jobBusy = (job) => ['working', 'sending'].includes(job.status) || job.reread === 'working';
function jobText(job) {
  if (job.reread === 'waiting') return `Waiting for its subtitles to be read again${job.first ? ', and is next' : ''}`;
  if (jobBusy(job)) return [PHASES[job.phase] ?? 'Starting', `${Math.floor(job.part * 100)}%`, job.left !== null && job.left !== undefined && `${span(job.left)} left`, job.speedNow && `${job.speedNow.toFixed(1)}x the speed of the film`].filter(Boolean).join(' · ');
  const hard = job.hard > 0 && `${job.hard} ${job.hard === 1 ? 'subtitle' : 'subtitles'} to check`;
  const sizes = job.copy && `${bytes(job.size)} became ${bytes(job.copy)}`;
  return { waiting: () => `Waiting · ${bytes(job.size)}`, fetched: () => 'Fetched, and next to be converted', outbox: () => job.error ? `Tries again soon: ${job.error}` : 'Waiting to be sent', failed: () => job.error,
    ready: () => job.error || ['Ready', sizes, hard].filter(Boolean).join(' · '), sent: () => job.error || [job.replace ? 'Has replaced the original' : 'Next to the original', sizes, hard].filter(Boolean).join(' · ') }[job.status]();
}
function queueView({ jobs, paused, trouble, gain }) {
  const has = (...statuses) => jobs.some((j) => statuses.includes(j.status));
  const button = (text, work, className = '') => h('button', { type: 'button', className, onclick: () => act(work) }, text);
  const row = (job) => {
    const tone = job.status === 'failed' || (['ready', 'sent'].includes(job.status) && job.error) ? 'bad' : ['ready', 'sent'].includes(job.status) && !job.reread ? 'good' : 'soft';
    const name = job.name.replace(/\.[^.]+$/, '');
    return h('li', { id: `job-${job.id}` }, h('div', { className: 'grow' }, h('p', { className: 'job-name' }, name), jobBusy(job) && h('progress', { max: 1, value: job.part, 'aria-label': name }), h('p', { className: `job-text ${tone}` }, jobText(job)), job.status === 'sent' && job.seen && h('p', { className: { yes: 'good', no: 'warn' }[job.seen] ?? 'soft' }, seenText[job.seen])),
      job.reread === 'waiting' && !job.first && jobs.filter((j) => j.reread).length > 1 && button('Read it next', () => api('POST', 'reformat/reread', { id: job.id })),
      job.old && button('Read subtitles again', () => api('POST', 'reformat/reread', { id: job.id })),
      (job.hard > 0 || job.texts) && !job.reread && ['ready', 'sent'].includes(job.status) && h('button', { type: 'button', onclick: () => correctText(job) }, job.hard > 0 ? 'Check subtitles' : 'Subtitles'),
      ['ready', 'sent'].includes(job.status) && h('button', { type: 'button', onclick: () => jobDetails(job) }, job.status === 'ready' ? 'See the copy' : 'Details'),
      job.status === 'failed' && button('Try again', () => api('POST', 'reformat/retry', { id: job.id })),
      job.status !== 'ready' && h('button', { type: 'button', className: 'icon', icon: 'close', title: ['working', 'sending'].includes(job.status) ? 'Cancel' : 'Remove from the list', 'aria-label': `${['working', 'sending'].includes(job.status) ? 'Cancel' : 'Remove'} ${name}`, onclick: () => act(() => api('DELETE', `reformat/${job.id}`)) }));
  };
  const order = ['working', 'sending', 'ready', 'failed', 'outbox', 'fetched', 'waiting', 'sent'];
  const rank = (j) => (j.reread === 'working' ? -2 : j.first ? -1 : order.indexOf(j.status));
  const sorted = [...jobs].sort((a, b) => rank(a) - rank(b));
  const old = jobs.filter((j) => j.old).length;
  return [h('div', { className: 'films-head' }, h('div', { className: 'grow' }, h('h3', {}, paused ? 'Copies, paused' : 'Copies'), h('p', { id: 'reformat-sum', className: 'soft' })),
    (paused || has('waiting', 'fetched') || jobs.some((j) => j.reread)) && button(paused ? 'Go on' : 'Pause', () => api('POST', 'reformat/pause', { on: !paused }))),
  paused && jobs.some((j) => j.status === 'working' || j.reread === 'working') && h('p', { className: 'job-notes soft' }, 'What is being worked on is finished first.'), trouble && h('p', { className: 'job-notes bad' }, `Waiting: ${trouble}`),
  gain && has('waiting', 'fetched', 'working') && h('p', { className: 'job-notes soft' }, gain < 1.1 ? 'One film is converted at a time, as two are not faster on this machine.' : `Two films are converted at a time. Measured on this machine, that gets ${Math.round(gain * 100 - 100)}% more done.`),
  h('ul', { className: 'jobs' }, sorted.map(row)),
  old > 0 && h('div', { className: 'card-foot better' }, h('p', { className: 'soft grow' }, `JellyUpload has become better at reading subtitles since ${old === 1 ? 'one of these was' : `${old} of these were`} made. Only the subtitles are made again, and what you have corrected is kept. Try one first if you like.`), button(old === 1 ? 'Read it again' : 'Read all again', () => api('POST', 'reformat/reread', {}))),
  has('waiting', 'fetched', 'sent', 'failed', 'ready') && h('div', { className: 'card-foot' },
    has('waiting', 'fetched') ? button('Remove those waiting', () => api('POST', 'reformat/stop', {}), 'link danger') : h('span'),
    has('sent', 'failed') && h('button', { type: 'button', onclick: () => clearCopies(jobs) }, 'Clear finished'),
    has('ready') && button(jobs.filter((j) => j.status === 'ready').length === 1 ? 'Put it in the library' : 'Put all in the library', () => api('POST', 'reformat/send', {}), 'primary'))].filter(Boolean);
}
function clearCopies(jobs) {
  const work = () => api('POST', 'reformat/clear', {});
  const hard = jobs.filter((j) => j.status === 'sent' && j.hard).length;
  if (!hard) return act(work);
  return openDialog('Clear finished', h('p', {}, `${videos(hard)} ${hard === 1 ? 'has' : 'have'} subtitles you have not checked. After this you can only correct them in a text editor.`),
    h('div', { className: 'buttons go' }, h('button', { type: 'button', onclick: closeDialog }, 'Cancel'), h('button', { type: 'button', className: 'primary', onclick: () => { closeDialog(); act(work); } }, 'Clear')));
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
      h('p', { className: 'job-notes soft' }, job.replace ? 'The original has been moved to a folder that Jellyfin does not see. Under Convert you can put it back, or delete it.' : job.type === 'tv' ? 'Jellyfin may show the episode twice. Press Replace the original to have only the copy.' : 'In Jellyfin, choose Browser under Version on the page of the movie.'),
      (compare || again || !job.replace) && h('div', { className: 'buttons go' }, again, compare, !job.replace && h('button', { type: 'button', onclick: does(() => api('POST', 'reformat/replace', { id: job.id })) }, 'Replace the original'))];
  }
  return [h('p', { className: 'good' }, `The copy is ready${job.took ? `, after ${span(job.took)}` : ''}`), h('p', { className: 'soft names' }, 'It is only on this machine until you put it in your library.'), ...body,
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
async function correctText(job) {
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
// What is ticked, in all folders: path -> { name, size }. Folders have no size.
const ticked = new Map();
let pickTurn = 0;
// The way to the folder that is open. Each folder on the way can be pressed.
function crumbs({ path, root, library }) {
  const steps = [{ name: 'Libraries', path: '' }, { name: library, path: root }];
  for (const name of path.slice(root.length).split('/').filter(Boolean)) steps.push({ name, path: `${steps.at(-1).path.replace(/\/$/, '')}/${name}` });
  const short = (name) => name.replace(/ \[\w+id-\w+\]$/, '');
  return h('nav', { className: 'crumbs', 'aria-label': 'Folder' }, h('ol', {}, steps.map((s, n) => h('li', {}, n === steps.length - 1 ? h('span', { 'aria-current': 'page' }, short(s.name))
    : [h('button', { type: 'button', className: 'link', onclick: () => pickFilm(s.path) }, short(s.name)), icon('forward')]))));
}
async function pickFilm(path, again = false) {
  const box = $('reformat-pick');
  const turn = ++pickTurn;
  let list;
  box.hidden = false;
  if (!again) box.classList.add('busy');
  try { list = await api('GET', `reformat?path=${encodeURIComponent(path)}`); } catch (e) {
    if (turn !== pickTurn) return;
    if (path) { notice(e.message); pickFilm(''); return; }
    box.replaceChildren(h('p', { className: 'job-notes bad' }, e.message), h('div', { className: 'card-foot' }, h('button', { type: 'button', onclick: () => pickFilm('') }, 'Try again')));
    return;
  } finally { if (turn === pickTurn) box.classList.remove('busy'); }
  if (turn !== pickTurn) return; // another folder was opened meanwhile
  const word = again ? box.querySelector('[type=search]')?.value ?? '' : '';
  const top = again ? box.querySelector('.films')?.scrollTop ?? 0 : 0;
  box.dataset.path = path;
  const back = path && (path === list.root ? '' : parent(path).join('/'));
  for (const f of list.files) if (f.copy || f.listed) ticked.delete(f.path);
  const rows = [...list.dirs.map((d) => ({ ...d, dir: true })), ...list.files];
  const above = [...ticked.keys()].some((t) => path === t || path.startsWith(`${t}/`)); // the folder itself is ticked
  const free = (r) => !above && !r.copy && !r.listed;
  const ul = h('ul', { className: 'films' });
  const foot = h('div', { className: 'card-foot picked' });
  const all = h('button', { type: 'button', className: 'link' });
  let shown = rows;
  const count = () => {
    const usable = shown.filter(free);
    const every = usable.length > 0 && usable.every((r) => ticked.has(r.path));
    all.hidden = !path || !usable.length;
    all.textContent = every ? 'Select none' : 'Select all';
    all.onclick = () => { for (const r of usable) if (every) ticked.delete(r.path); else ticked.set(r.path, r); draw(); };
    foot.hidden = !ticked.size;
    const dirs = [...ticked.values()].filter((t) => t.dir).length;
    const size = [...ticked.values()].reduce((sum, t) => sum + (t.size ?? 0), 0);
    foot.replaceChildren(h('p', {}, [dirs && `${dirs} ${dirs === 1 ? 'folder' : 'folders'}`, ticked.size > dirs && `${videos(ticked.size - dirs)}, ${bytes(size)}`].filter(Boolean).join(' and ')),
      h('button', { type: 'button', onclick: () => { ticked.clear(); pickFilm(path, true); } }, 'Clear'), h('button', { type: 'button', className: 'primary', onclick: confirmFilms }, 'Make copies'));
  };
  const line = (r) => {
    const box = h('input', { type: 'checkbox', checked: above || ticked.has(r.path), disabled: !free(r), 'aria-label': `Select ${r.name}`, onchange: () => { if (box.checked) ticked.set(r.path, r); else ticked.delete(r.path); count(); } });
    const inside = [icon(r.dir ? 'folder' : 'film'), h('span', { className: 'grow' }, r.name), !r.dir && h('span', { className: 'soft' }, r.copy ? 'Has a copy' : r.listed ? 'In the list' : bytes(r.size))];
    return h('li', {}, r.dir ? [box, h('button', { type: 'button', onclick: () => pickFilm(r.path) }, inside)] : h('label', { className: free(r) ? '' : 'off' }, box, inside));
  };
  const draw = () => {
    ul.replaceChildren(...shown.slice(0, 200).map(line), ...(shown.length > 200 ? [h('li', { className: 'soft more' }, `${shown.length - 200} more. Search to find them`)] : []),
      ...(!shown.length ? [h('li', { className: 'soft more' }, rows.length ? 'Nothing found' : path ? 'There are no video files here' : 'Add a library under Settings first')] : []));
    count();
  };
  const fill = (text) => { shown = rows.filter((r) => r.name.toLowerCase().includes(text.trim().toLowerCase())); draw(); };
  const typing = again && document.activeElement?.type === 'search' && box.contains(document.activeElement);
  const search = rows.length > 8 && h('input', { type: 'search', 'aria-label': 'Search', placeholder: 'Search', value: word, oninput: (e) => fill(e.target.value) });
  box.replaceChildren(...(path ? [crumbs(list)] : []), h('div', { className: 'films-head' }, ...[path && h('button', { type: 'button', className: 'icon', icon: 'back', 'aria-label': 'Back', title: 'Back', onclick: () => pickFilm(back) }), h('h3', { className: 'grow' }, path ? (path === list.root ? list.library : base(path)) : 'Choose films and episodes'), all, search].filter(Boolean)), ul, foot);
  fill(search ? word : '');
  ul.scrollTop = top;
  if (typing && search) search.focus();
}
async function confirmFilms(e) {
  const button = e.target;
  button.disabled = true;
  button.textContent = 'Looking in the folders';
  let found;
  try { found = await api('POST', 'reformat/expand', { paths: [...ticked.keys()] }); } catch (error) { notice(error.message); return; } finally { button.disabled = false; button.textContent = 'Make copies'; }
  const { files, have } = found;
  const skipped = have > 0 && `${videos(have)} ${have === 1 ? 'has a copy or is' : 'have a copy or are'} in the list already, and will be left out.`;
  if (!files.length) { openDialog('Nothing to do', h('p', {}, skipped || 'There are no videos in what you have selected.')); return; }
  const size = files.reduce((sum, f) => sum + f.size, 0);
  const { rate } = state.reformat;
  const auto = h('input', { type: 'checkbox', checked: files.length > 1 });
  const replace = h('select', {}, h('option', { value: '' }, 'Stays, so there are two files'), h('option', { value: 'yes' }, 'Is replaced by the copy'));
  const moved = h('p', { className: 'soft', hidden: true }, 'The original disappears from Jellyfin, but is not deleted. It is moved to a folder that Jellyfin does not see, and still takes up space, until you delete it under Convert. You can put it back until then.');
  replace.onchange = () => { moved.hidden = !replace.value; };
  openDialog(files.length === 1 ? 'Make a copy for browsers' : `Make ${files.length} copies for browsers`, h('ul', { className: 'chosen soft' }, files.slice(0, 300).map((f) => h('li', {}, f.name)), files.length > 300 && h('li', {}, `and ${files.length - 300} more`)),
    h('p', {}, `${bytes(size)}${rate ? `, ${about(size * rate)} on this machine` : ''}.`), skipped && h('p', { className: 'soft' }, skipped),
    h('label', { className: 'speed' }, 'The original', replace), moved, h('label', { className: 'tick' }, auto, files.length === 1 ? 'Put the copy in the library when it is ready' : 'Put each copy in the library when it is ready'),
    h('p', { className: 'soft hint' }, 'Otherwise the copies wait here, so that you can watch them first. Subtitles that were hard to read can be corrected in both cases.'),
    h('div', { className: 'buttons go' }, h('button', { type: 'button', onclick: closeDialog }, 'Cancel'), h('button', { type: 'button', className: 'primary', onclick: async (event) => {
      event.target.disabled = true;
      try { await api('POST', 'reformat', { files: files.map((f) => ({ path: f.path, size: f.size })), auto: auto.checked, replace: Boolean(replace.value) }); ticked.clear(); closeDialog(); await poll(); scrollTo(0, 0); } catch (err) { notice(err.message); event.target.disabled = false; }
    } }, 'Start')));
}
$('nav-reformat').onclick = () => { show('reformat'); jobLook = ''; filmLook = null; poll(); };

$('nav-queue').onclick = () => { show('queue'); poll(); };
$('nav-settings').onclick = () => showSettings().catch((e) => notice(e.message));
$('nav-logout').onclick = async () => { await api('POST', 'logout').catch(() => {}); location.reload(); };
$('fold-all').onclick = () => { const all = waitingGroups(); fold(all.map((g) => g.id), !all.every((g) => folded.has(g.id))); };
$('clear-done').onclick = () => act(() => api('DELETE', 'done'));

async function start() {
  const session = await api('GET', 'session');
  if (!session.loggedIn) return showAuth(session.setup);
  show('queue');
  await poll();
  if (!state.ready) await showSettings();
}
start().catch((e) => notice(e.message, { sticky: true }));
if (sessionStorage.getItem('updated')) { sessionStorage.removeItem('updated'); notice('The update is done'); }
