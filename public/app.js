const $ = (id) => document.getElementById(id);
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bytes = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.ceil(n / 1e3)} kB`).replace('.', ',');

// Vis stien fra film- eller seriemappen; hele stien ligger i title.
const shortPath = (path, type) => path.split('/').slice(type === 'tv' ? -4 : -3).join('/');

async function api(method, path, body, raw) {
  const res = await fetch(`/api/${path}`, {
    method, headers: { 'x-jellyupload': '1', ...(body && !raw && { 'content-type': 'application/json' }) },
    body: raw ? body : body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: `Serveren svarede ${res.status}` }));
  if (res.ok) return data;
  if (res.status === 401 && path !== 'login') showAuth(false);
  throw Object.assign(new Error(data.error), { status: res.status });
}
let noticeTimer;
function notice(text, { sticky, good } = {}) {
  clearTimeout(noticeTimer);
  $('notice').textContent = text ?? '';
  $('notice').hidden = !text;
  $('notice').classList.toggle('ok', Boolean(good));
  if (text && !sticky) noticeTimer = setTimeout(() => notice(), 7000);
}
async function act(work) {
  try { await work(); await poll(); } catch (e) { notice(e.message); }
}

// --- Visninger ---
let view = null;
function show(name) {
  view = name;
  for (const id of ['auth', 'queue', 'settings']) $(id).hidden = id !== name;
  $('nav').hidden = name === 'auth';
  for (const id of ['queue', 'settings']) $(`nav-${id}`).toggleAttribute('aria-current', id === name);
}
function showAuth(setup) {
  if (view === 'auth') return;
  show('auth');
  const input = h('input', { type: 'password', id: 'password', required: true, minLength: setup ? 8 : 1, autocomplete: setup ? 'new-password' : 'current-password' });
  $('auth').replaceChildren(h('div', { className: 'narrow' },
    h('h2', {}, setup ? 'Velkommen. Vælg en adgangskode' : 'Log ind'),
    h('form', { onsubmit: async (e) => {
      e.preventDefault();
      try {
        await api('POST', setup ? 'setup' : 'login', { password: input.value });
        await start();
      } catch (err) { notice(err.message); }
    } }, h('label', { className: 'field' }, setup ? 'Adgangskode, mindst 8 tegn' : 'Adgangskode', input), h('button', {}, setup ? 'Fortsæt' : 'Log ind'))));
  input.focus();
}

// --- Upload fra browseren ---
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
  if (!wanted.length) return notice('Der var ingen video- eller undertekstfiler');
  wanted.sort((a, b) => a.path.localeCompare(b.path, 'da', { numeric: true }));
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
        $('local').textContent = `Modtager ${job.file.name}: ${Math.floor(received / job.file.size * 100)} % (${bytes(speed)}/s, ${bytes(left)} tilbage). Hold siden åben imens.`;
      } catch (e) {
        if ([404, 413].includes(e.status)) break; // fjernet fra køen
        if (e.name === 'NotFoundError' || e.name === 'NotReadableError' || ++fails > 8 && !e.status) {
          try { await job.file.slice(0, 1).arrayBuffer(); } catch { notice(`${job.file.name} kan ikke læses længere. Tilføj den igen.`); break; }
        }
        $('local').textContent = 'Forbindelsen til JellyUpload er afbrudt. Prøver igen ...';
        await sleep(Math.min(15000, 500 * 2 ** Math.min(fails, 5)));
        try { job.offset = (await api('GET', `items/${job.id}`)).received; } catch (err) { if (err.status === 404) break; }
      }
    }
    local.shift();
  }
  $('local').textContent = '';
  running = false;
  poll();
}
window.addEventListener('beforeunload', (e) => { if (local.length) e.preventDefault(); });
window.addEventListener('dragover', (e) => { e.preventDefault(); $('drop').classList.add('over'); });
window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  $('drop').classList.remove('over');
  if (view !== 'queue') return;
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  const out = [];
  try { for (const entry of entries) await fromEntry(entry, out); } catch (err) { notice(`Kunne ikke læse mappen: ${err.message}`); }
  addFiles(out);
});
for (const id of ['pick-files', 'pick-folder']) {
  $(id).addEventListener('change', (e) => {
    addFiles([...e.target.files].map((file) => ({ file, path: `/${file.webkitRelativePath || file.name}` })));
    e.target.value = '';
  });
}

// --- Godkendelse ---
let state = { groups: [], items: [], drive: { status: 'none' } };
const finders = new Map();
const cards = new Map();
const poster = (path, title) => (path
  ? h('img', { className: 'poster', src: `https://image.tmdb.org/t/p/w342${path}`, alt: `Plakat: ${title}`, loading: 'lazy' })
  : h('div', { className: 'poster' }, 'Ingen plakat'));

function finderFor(group) {
  if (!finders.has(group.id)) finders.set(group.id, { open: null, query: group.title ?? '', type: group.type, year: group.year ?? '', hits: null });
  return finders.get(group.id);
}
function finderView(group, f) {
  const choose = (choice) => act(async () => {
    await api('PUT', `groups/${group.id}/match`, choice);
    f.open = false;
  });
  const type = h('select', { id: `type-${group.id}`, 'aria-label': 'Type', onchange: (e) => { f.type = e.target.value; } },
    h('option', { value: 'movie' }, 'Film'), h('option', { value: 'tv' }, 'Serie'));
  type.value = f.type;
  const hits = f.hits ?? group.candidates;
  return h('div', { className: 'finder' },
    h('form', { onsubmit: async (e) => {
      e.preventDefault();
      try {
        f.hits = await api('GET', `search?type=${f.type}&q=${encodeURIComponent(f.query)}`);
        renderCard(group, true);
      } catch (err) { notice(err.message); }
    } },
    h('input', { id: `query-${group.id}`, 'aria-label': 'Titel, IMDb-link eller TMDB-link', placeholder: 'Titel, tt-nummer, IMDb- eller TMDB-link', required: true, value: f.query, oninput: (e) => { f.query = e.target.value; } }),
    type, h('button', {}, 'Søg')),
    hits.length
      ? h('div', { className: 'hits' }, hits.map((m) => h('button', { type: 'button', className: 'hit', title: m.overview, onclick: () => choose({ type: m.type, tmdb: m.tmdb }) },
        poster(m.poster, m.title), m.title, h('br'), h('span', { className: 'soft' }, `${m.type === 'tv' ? 'Serie' : 'Film'}${m.year ? `, ${m.year}` : ''}`))))
      : f.hits && h('p', { className: 'soft' }, 'Ingen resultater. Prøv en kortere titel, den originale titel eller et IMDb-link.'),
    h('details', {}, h('summary', {}, 'Findes titlen ikke? Skriv den selv'),
      h('form', { onsubmit: (e) => { e.preventDefault(); const d = new FormData(e.target); choose({ type: f.type, title: d.get('title'), year: d.get('year') }); } },
        h('input', { name: 'title', id: `manual-${group.id}`, 'aria-label': 'Titel', placeholder: 'Titel', required: true, defaultValue: group.title ?? '' }),
        h('input', { name: 'year', id: `year-${group.id}`, 'aria-label': 'År', placeholder: 'År', inputMode: 'numeric', pattern: '\\d{4}', defaultValue: group.year ?? '' }),
        h('button', { className: 'plain' }, 'Brug'))));
}
const minutes = (seconds) => `${Math.round(seconds / 60)} min`;
const seasons = new Map();
// Afsnit fra TMDB, hentet én gang pr. serie og sæson.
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
function openClip(item) {
  const video = $('clip-video');
  const play = (at) => { video.src = `/api/items/${item.id}/clip?at=${at}`; };
  let at = 0;
  $('clip-start').onclick = () => play(at = 0);
  $('clip-later').onclick = () => play(at += 120);
  $('clip-end').hidden = !item.seconds;
  $('clip-end').onclick = () => play(at = Math.max(0, item.seconds - 60));
  play(0);
  $('clip').showModal();
}
$('clip-close').onclick = () => $('clip').close();
$('clip').addEventListener('close', () => { $('clip-video').removeAttribute('src'); $('clip-video').load(); });
$('clip-video').addEventListener('error', () => { if ($('clip').open) notice('Klippet kunne ikke afspilles. Er ffmpeg installeret?'); });

const names = new Intl.DisplayNames(['da'], { type: 'language', fallback: 'code' });
const langName = (code) => { try { return code ? names.of(code) : 'ukendt sprog'; } catch { return code; } };
const channels = (n) => ({ 1: ' mono', 2: ' stereo', 6: ' 5.1', 8: ' 7.1' }[n] ?? '');
function trackText({ audio, subs }) {
  const line = (list) => list.map((t) => `${langName(t.lang)}${channels(t.channels)}${t.on ? ' (standard)' : ''}`).join(', ') || 'ingen';
  return `Lyd: ${line(audio)}. Undertekster: ${line(subs)}.`;
}
function fileRow(group, item, alone) {
  const patch = (body) => act(() => api('PATCH', `items/${item.id}`, body));
  const field = (text, key) => h('label', {}, text, h('input', { id: `${key}-${item.id}`, inputMode: 'numeric', defaultValue: (key === 'episodeEnd' && item.episodeEnd === item.episode ? null : item[key]) ?? '',
    onchange: (e) => patch({ [key]: e.target.value }) }));
  const pending = item.rip === 'pending';
  const active = !pending || item.selected;
  const episodes = episodesOf(group, item.season);
  const known = episodes.filter((e) => e.number >= item.episode && e.number <= item.episodeEnd);
  const expected = known.length && known.every((e) => e.minutes) ? known.reduce((sum, e) => sum + e.minutes, 0) : null;
  const mismatch = active && item.seconds && expected && Math.abs(item.seconds / 60 - expected) > expected * 0.25;
  let episode = field('Afsnit', 'episode');
  if (episodes.length) {
    const select = h('select', { id: `episode-${item.id}`, onchange: (e) => patch({ episode: e.target.value, episodeEnd: e.target.value }) },
      h('option', { value: '' }, 'Vælg afsnit'), episodes.map((e) => h('option', { value: e.number }, `${e.number}. ${e.name}${e.minutes ? ` (${e.minutes} min)` : ''}`)),
      item.episode !== null && !episodes.some((e) => e.number === item.episode) && h('option', { value: item.episode }, `${item.episode}. Ukendt afsnit`));
    select.value = item.episode ?? '';
    episode = h('label', { className: 'wide' }, 'Afsnit', select);
  }
  const tracks = item.tracks ?? item.discTracks;
  const ripStatus = item.phase === 'tracks' ? 'Sorterer lyd og undertekster' : { waiting: 'Venter på at blive rippet', ripping: 'Ripper', failed: `Rip fejlede: ${item.error}`, done: 'Rippet og klar' }[item.rip];
  return h('li', { className: active ? '' : 'unpicked' },
    pending && h('label', { className: 'check' }, h('input', { type: 'checkbox', id: `pick-${item.id}`, checked: item.selected, onchange: (e) => patch({ selected: e.target.checked }) }), `Titel ${item.title + 1}, ${minutes(item.seconds)}`),
    active && h('p', { className: 'path', title: item.dest }, item.dest ? shortPath(item.dest, group.type) : group.match ? 'Udfyld sæson og afsnit' : 'Navnet dannes, når titlen er valgt'),
    !pending && h('p', { className: 'soft' }, `${item.rel} (${item.seconds ? `${minutes(item.seconds)}, ` : ''}${bytes(item.size)})`),
    ripStatus && h('p', { className: item.rip === 'failed' ? 'bad' : item.rip === 'done' ? 'good' : 'soft' }, ripStatus),
    active && tracks && h('p', { className: 'soft' }, trackText(tracks)),
    item.trackNote && h('p', { className: 'bad' }, item.trackNote),
    item.rip === 'ripping' && h('progress', { id: `rip-${item.id}`, max: 1, value: item.ripped, 'aria-label': 'Rip' }),
    mismatch && h('p', { className: 'bad' }, `Længden passer ikke: ${minutes(item.seconds)} på discen, ${expected} min på TMDB. Er det et andet afsnit eller et dobbeltafsnit?`),
    active && h('div', { className: 'small' },
      group.type === 'tv' && [field('Sæson', 'season'), episode, field('Til afsnit', 'episodeEnd')],
      item.kind === 'subtitle' && h('label', {}, 'Sprog (da, en)', h('input', { id: `lang-${item.id}`, defaultValue: item.lang ?? '', maxLength: 3, onchange: (e) => patch({ lang: e.target.value.toLowerCase() }) })),
      item.kind === 'video' && item.received === item.size && h('button', { className: 'plain', onclick: () => openClip(item) }, 'Se klip'),
      !alone && !pending && h('button', { className: 'plain', onclick: () => act(() => api('DELETE', `items/${item.id}`)) }, item.rip === 'ripping' ? 'Afbryd' : 'Fjern')));
}
function numbering(group, items) {
  if (group.type !== 'tv' || !group.disc || items.length < 2) return null;
  const first = items.find((i) => i.rip !== 'pending' || i.selected);
  return h('form', { className: 'small', onsubmit: (e) => { e.preventDefault(); act(() => api('PATCH', `groups/${group.id}`, Object.fromEntries(new FormData(e.target)))); document.activeElement.blur(); } },
    h('label', {}, 'Sæson', h('input', { name: 'season', id: `s-${group.id}`, inputMode: 'numeric', required: true, defaultValue: first?.season ?? group.disc.season ?? 1 })),
    h('label', {}, 'Første afsnit', h('input', { name: 'firstEpisode', id: `f-${group.id}`, inputMode: 'numeric', required: true, defaultValue: first?.episode ?? '' })),
    h('button', { className: 'plain' }, 'Nummerér i rækkefølge'));
}
function actions(group, items, open, f) {
  const pending = items.some((i) => i.rip === 'pending');
  const ripping = items.some((i) => ['waiting', 'ripping'].includes(i.rip));
  const rip = (auto) => act(() => api('POST', `groups/${group.id}/rip`, { auto }));
  const ripButton = (auto, main) => h('button', { className: main ? '' : 'plain', disabled: state.drive.status !== 'ready', onclick: () => rip(auto) }, auto ? 'Rip og upload' : group.type === 'tv' ? 'Rip, og lad mig tjekke først' : 'Kun rip');
  return [
    ripping && h('label', { className: 'check' }, h('input', { type: 'checkbox', id: `auto-${group.id}`, checked: group.auto, onchange: (e) => act(() => api('PATCH', `groups/${group.id}`, { auto: e.target.checked })) }), 'Upload automatisk, når alt er rippet'),
    h('div', { className: 'row actions' },
      pending ? (group.type === 'tv' ? [ripButton(false, true), ripButton(true)] : [ripButton(true, true), ripButton(false)])
        : !ripping && h('button', { disabled: !group.match || !state.ready || items.some((i) => i.rip === 'failed'), onclick: () => act(() => api('POST', `groups/${group.id}/approve`)) }, 'Godkend og upload'),
      h('button', { className: 'plain', onclick: () => { f.open = !open; renderCard(group, true); } }, open ? 'Luk søgning' : 'Vælg en anden titel'),
      !pending && h('button', { className: 'plain', onclick: () => act(() => api('DELETE', `groups/${group.id}`)) }, ripping ? 'Afbryd alle' : items.length === 1 ? 'Fjern' : 'Fjern alle')),
  ];
}
function renderCard(group, force) {
  const items = state.items.filter((i) => i.group === group.id && i.status === 'review');
  const f = finderFor(group);
  const signature = JSON.stringify([group, f.open, state.ready, items.map((i) => [i.id, i.dest, i.season, i.episode, i.episodeEnd, i.lang, i.selected, i.rip, i.phase, i.tracks, i.error, i.received === i.size]), state.drive.status, group.type === 'tv' && items.map((i) => episodesOf(group, i.season))]);
  const old = cards.get(group.id);
  if (old && !force) {
    for (const i of items) if (i.rip === 'ripping' && $(`rip-${i.id}`)) $(`rip-${i.id}`).value = i.ripped;
    if (old.signature === signature) return;
    const active = document.activeElement;
    if (old.el.contains(active) && active.tagName === 'INPUT' && active.value !== active.defaultValue) return; // forstyr ikke indtastning
  }
  const m = group.match;
  const open = f.open ?? (!group.searching && !group.certain);
  const el = h('article', { className: 'card' },
    m ? poster(m.poster, m.title) : h('div', { className: 'poster' }, group.searching ? 'Søger ...' : 'Ukendt'),
    h('div', {},
      h('h3', {}, m ? `${m.title}${m.year ? ` (${m.year})` : ''}` : group.title || 'Ukendt titel'),
      group.disc && h('p', { className: 'soft' }, `Dvd: ${group.disc.label}`),
      m && h('p', { className: 'soft' }, [group.type === 'tv' ? 'Serie' : 'Film', m.imdb, m.tmdb && `TMDB ${m.tmdb}`].filter(Boolean).join(', ')),
      group.searching ? h('p', { className: 'soft' }, 'Slår titlen op ...')
        : group.certain ? h('p', { className: 'good' }, 'Titlen er fundet')
          : h('p', { className: 'bad' }, m ? 'Usikkert match. Tjek, at det er den rigtige' : 'Titlen blev ikke fundet. Søg den frem herunder'),
      group.existing && h('p', { className: group.type === 'movie' ? 'bad' : 'soft' }, group.type === 'movie' ? `Filmen har allerede en mappe på serveren: ${group.existing}` : `Lægges i den eksisterende mappe: ${group.existing}`),
      group.error && h('p', { className: 'bad' }, group.error),
      numbering(group, items),
      h('ul', { className: 'files' }, items.map((i) => fileRow(group, i, items.length === 1))),
      actions(group, items, open, f),
      open && finderView(group, f)));
  const focus = old?.el.contains(document.activeElement) ? document.activeElement.id : null;
  if (old) old.el.replaceWith(el); else $('review').append(el);
  cards.set(group.id, { el, signature });
  if (focus) $(focus)?.focus();
}

function transferRow(item) {
  const receiving = item.received < item.size;
  const percent = Math.floor((receiving ? item.received : item.sent) / item.size * 100);
  const status = {
    queued: receiving ? `Godkendt. Modtages fra browseren, ${percent} %` : item.error ? `Prøver igen automatisk: ${item.error}` : 'Venter i kø',
    sending: `Sender, ${percent} % af ${bytes(item.size)}`,
    conflict: 'Filen findes allerede på serveren',
    done: !item.local ? 'Færdig' : `Færdig. Lokal kopi (${bytes(item.size)}) ${item.deleteAt ? `slettes ${new Date(item.deleteAt).toLocaleString('da-DK', { dateStyle: 'medium', timeStyle: 'short' })}` : 'beholdes, til du sletter den'}`,
  }[item.status];
  return h('li', {},
    h('p', { className: 'path', title: item.dest }, shortPath(item.dest, state.groups.find((g) => g.id === item.group)?.type)),
    (item.status === 'sending' || receiving) && h('progress', { max: 100, value: percent, 'aria-label': 'Fremdrift' }),
    h('p', { className: item.status === 'done' ? 'good' : item.error || item.status === 'conflict' ? 'bad' : 'soft' }, status),
    item.local && h('div', { className: 'row' },
      h('button', { className: 'plain', 'data-act': 'resend', 'data-id': item.id }, 'Send igen'),
      h('button', { className: 'plain', 'data-act': 'remove', 'data-id': item.id }, 'Slet lokal kopi nu')),
    item.status !== 'done' && h('div', { className: 'row' },
      item.status === 'conflict' && h('button', { 'data-act': 'overwrite', 'data-id': item.id }, 'Overskriv'),
      item.error && h('button', { className: 'plain', 'data-act': 'retry', 'data-id': item.id }, 'Prøv nu'),
      h('button', { className: 'plain', 'data-act': 'remove', 'data-id': item.id }, 'Annuller')));
}
// Lytteren sidder på listen, så et klik ikke tabes, når rækkerne tegnes om.
$('transfers').addEventListener('click', (e) => {
  const { act: action, id } = e.target.dataset;
  if (action === 'remove') act(() => api('DELETE', `items/${id}`));
  else if (action) act(() => api('POST', `items/${id}/${action}`));
});
let lastTransfers = '';
function renderDrive({ status, label, error, ok }) {
  $('drive').hidden = status === 'none';
  const text = {
    empty: 'Dvd-drev: sæt en disc i', scanning: `Dvd-drev: læser ${label || 'discen'} ...`, ready: `Dvd-drev: ${label || 'discen'} er klar til rip`,
    ripping: `Dvd-drev: ripper ${label || 'discen'}`, finished: ok ? 'Dvd-drev: færdig. Sæt den næste disc i' : 'Dvd-drev: ikke alt blev rippet', error: `Dvd-drev: ${error}`,
  }[status] ?? '';
  if ($('drive-text').textContent !== text) $('drive-text').textContent = text;
  $('rescan').hidden = !['ready', 'finished', 'error'].includes(status);
}
$('rescan').onclick = () => act(() => api('POST', 'rescan'));
function render() {
  renderDrive(state.drive);
  const waiting = state.groups.filter((g) => state.items.some((i) => i.group === g.id && i.status === 'review'));
  for (const [id, { el }] of cards) if (!waiting.some((g) => g.id === id)) { el.remove(); cards.delete(id); finders.delete(id); }
  for (const g of waiting) renderCard(g);
  $('review-section').hidden = !waiting.length;

  const order = { sending: 0, conflict: 1, queued: 2, done: 3 };
  const moving = state.items.filter((i) => i.status !== 'review').sort((a, b) => order[a.status] - order[b.status] || (b.finished ?? 0) - (a.finished ?? 0));
  const signature = JSON.stringify(moving);
  if (signature !== lastTransfers) {
    const focused = document.activeElement.dataset;
    const { act: action, id } = focused ?? {};
    $('transfers').replaceChildren(...moving.map(transferRow));
    if (action) $('transfers').querySelector(`[data-act="${action}"][data-id="${id}"]`)?.focus();
    lastTransfers = signature;
  }
  $('transfer-section').hidden = !moving.length;
  $('clear-done').hidden = !moving.some((i) => i.status === 'done' && !i.local);
  $('scan').textContent = state.scan ? (state.scan.ok ? 'Jellyfin er bedt om at scanne biblioteket.' : `Jellyfin-scanning fejlede: ${state.scan.error}`) : '';
}
let offline = false;
async function poll() {
  if (view !== 'queue') return;
  try {
    state = await api('GET', 'state');
    if (offline) { offline = false; notice(); }
    render();
  } catch (e) {
    if (!e.status) { offline = true; notice('Ingen forbindelse til JellyUpload. Prøver igen ...', { sticky: true }); }
  }
}
setInterval(poll, 1000);

// --- Indstillinger ---
const LANGUAGES = ['da', 'en', 'sv', 'no', 'fi', 'is', 'de', 'fr', 'es', 'it', 'nl', 'pt', 'pl', 'cs', 'hu', 'el', 'tr', 'ru', 'ar', 'ja', 'ko', 'zh'];
// Prioritetsliste. Værdien ligger i et skjult felt som "da,en".
function priorityList(text, name, value) {
  const input = h('input', { type: 'hidden', name, value });
  const box = h('ol', { className: 'priority' });
  const add = h('select', { id: `add-${name}`, 'aria-label': `Tilføj sprog til ${text.toLowerCase()}`, onchange: () => { set([...get(), add.value]); add.focus(); } });
  const get = () => input.value.split(',').filter(Boolean);
  const set = (list) => { input.value = list.join(','); draw(); };
  const move = (i, by) => { const list = get(); [list[i], list[i + by]] = [list[i + by], list[i]]; set(list); box.children[i + by].querySelector('button:enabled')?.focus(); };
  function draw() {
    const list = get();
    box.replaceChildren(...list.map((code, i) => h('li', {}, h('span', {}, `${i + 1}. ${langName(code)}`),
      h('button', { type: 'button', className: 'plain', disabled: i === 0, 'aria-label': `Flyt ${langName(code)} op`, onclick: () => move(i, -1) }, 'Op'),
      h('button', { type: 'button', className: 'plain', disabled: i === list.length - 1, 'aria-label': `Flyt ${langName(code)} ned`, onclick: () => move(i, 1) }, 'Ned'),
      h('button', { type: 'button', className: 'plain', 'aria-label': `Fjern ${langName(code)}`, onclick: () => set(list.filter((c) => c !== code)) }, 'Fjern'))));
    add.replaceChildren(h('option', { value: '' }, 'Tilføj sprog'), ...LANGUAGES.filter((c) => !list.includes(c)).map((c) => h('option', { value: c }, langName(c))));
  }
  draw();
  return h('div', {}, h('strong', {}, text), input, box, add);
}
async function showSettings() {
  const v = await api('GET', 'settings');
  show('settings');
  const field = (text, name, props = {}) => {
    const secret = v.saved[name];
    return h('label', { className: 'field' }, text, h(props.tag ?? 'input', { name, id: `set-${name}`, value: v[name] ?? '', autocomplete: 'off', placeholder: secret ? 'Gemt. Udfyld kun for at ændre' : '', ...props }));
  };
  const read = () => ({ ...Object.fromEntries(new FormData(form)), forgetHostKey: forget?.checked });
  const tester = (what, text) => {
    const out = h('span', { role: 'status' });
    return h('div', { className: 'row' }, h('button', { type: 'button', className: 'plain', onclick: async () => {
      out.className = 'soft'; out.textContent = 'Tester ...';
      try { out.textContent = (await api('POST', `test/${what}`, read())).message; out.className = 'good'; } catch (e) { out.textContent = e.message; out.className = 'bad'; }
    } }, text), out);
  };
  const browser = h('div', { className: 'dirs', hidden: true });
  async function browse(name, path) {
    try {
      const { path: at, dirs } = await api('POST', 'browse', { path, settings: read() });
      const join = (d) => `${at.replace(/\/$/, '')}/${d}`;
      browser.hidden = false;
      browser.replaceChildren(h('strong', {}, `Vælg mappe til ${name === 'moviesDir' ? 'film' : 'serier'}`), h('p', { className: 'path' }, at),
        h('ul', {}, at !== '/' && h('li', {}, h('button', { type: 'button', className: 'plain', onclick: () => browse(name, at.replace(/\/[^/]+\/?$/, '') || '/') }, 'Op et niveau')),
          dirs.map((d) => h('li', {}, h('button', { type: 'button', className: 'plain', onclick: () => browse(name, join(d)) }, d)))),
        h('div', { className: 'row' }, h('button', { type: 'button', onclick: () => { form.elements[name].value = at; browser.hidden = true; } }, 'Brug denne mappe'),
          h('button', { type: 'button', className: 'plain', onclick: () => { browser.hidden = true; } }, 'Luk')));
      browser.scrollIntoView({ block: 'nearest' });
    } catch (e) { notice(e.message); }
  }
  const storage = field('Hvor ligger Jellyfin-mapperne?', 'storage', { tag: 'select' });
  const select = storage.querySelector('select');
  select.append(h('option', { value: 'sftp' }, 'På en server med SFTP'), h('option', { value: 'local' }, 'På denne maskine'));
  select.value = v.storage;
  const forget = v.hostKey ? h('input', { type: 'checkbox', id: 'forget' }) : null;
  if (forget) forget.style.cssText = 'width:22px;min-height:22px;vertical-align:middle';
  const sftp = h('div', {},
    h('div', { className: 'grid' }, field('Server', 'host', { placeholder: 'fx 192.168.1.20 eller server.dk' }), field('Port', 'port', { inputMode: 'numeric' }), field('Brugernavn', 'username'), field('Adgangskode', 'password', { type: 'password', autocomplete: 'new-password' })),
    h('details', {}, h('summary', {}, 'Log ind med SSH-nøgle'), h('div', { className: 'grid' }, field('Privat nøgle', 'privateKey', { tag: 'textarea' }), field('Kode til nøglen', 'passphrase', { type: 'password', autocomplete: 'new-password' }))),
    v.hostKey && h('p', { className: 'soft' }, `Servernøgle: ${v.hostKey} `, h('label', {}, forget, ' Glem servernøgle')));
  const toggle = () => { sftp.hidden = select.value !== 'sftp'; };
  select.addEventListener('change', toggle);
  toggle();
  const language = field('Sprog for titler', 'language', { tag: 'select' });
  language.querySelector('select').append(h('option', { value: 'da-DK' }, 'Dansk'), h('option', { value: 'en-US' }, 'Engelsk (danske film beholder dansk titel)'));
  language.querySelector('select').value = v.language;
  const choice = (text, name, options) => {
    const label = field(text, name, { tag: 'select' });
    const list = label.querySelector('select');
    list.append(...Object.entries(options).map(([value, name]) => h('option', { value }, name)));
    list.value = v[name];
    return label;
  };
  const folders = { none: 'Titel (år)', tmdb: 'Titel (år) [tmdbid-12345]', imdb: 'Titel (år) [imdbid-tt1234567]' };
  const ids = [choice('Mappenavne til film', 'movieIds', folders), choice('Mappenavne til serier', 'showIds', folders)];
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault();
    try { await api('PUT', 'settings', read()); notice('Indstillingerne er gemt', { good: true }); show('queue'); await poll(); } catch (err) { notice(err.message); }
  } },
  h('section', {}, h('h2', {}, 'Forbindelse'), h('div', { className: 'grid' }, storage), sftp,
    h('div', { className: 'grid' }, ['moviesDir', 'showsDir'].map((n) => h('div', {}, field(n === 'moviesDir' ? 'Mappe til film' : 'Mappe til serier', n), h('button', { type: 'button', className: 'plain', style: 'margin-top:8px', onclick: () => browse(n, form.elements[n].value) }, 'Find mappe')))),
    browser, tester('storage', 'Test forbindelse')),
  h('section', {}, h('h2', {}, 'Lokale kopier'), h('p', { className: 'soft' }, 'Hvor længe skal filen blive på denne maskine efter en vellykket upload? Valget gælder også kopier, der allerede ligger her.'),
    h('div', { className: 'grid' }, choice('Slet lokal kopi', 'keepDays', { 0: 'Straks efter upload', 1: 'Efter 1 dag', 3: 'Efter 3 dage', 7: 'Efter 7 dage', 14: 'Efter 14 dage', 30: 'Efter 30 dage', forever: 'Aldrig, jeg sletter selv' }))),
  h('section', {}, h('h2', {}, 'Titelopslag (TMDB)'), h('p', { className: 'soft' }, 'Opret en gratis nøgle på themoviedb.org under Settings, API.'),
    h('div', { className: 'grid' }, field('API-nøgle', 'tmdbKey', { type: 'password', autocomplete: 'new-password' }), language, ids), tester('tmdb', 'Test TMDB')),
  h('section', {}, h('h2', {}, 'Jellyfin (valgfrit)'), h('p', { className: 'soft' }, 'Bruges til at scanne biblioteket, når en upload er færdig. Nøglen laves i Jellyfin under Kontrolpanel, API-nøgler.'),
    h('div', { className: 'grid' }, field('Adresse', 'jellyfinUrl', { placeholder: 'http://192.168.1.20:8096' }), field('API-nøgle', 'jellyfinKey', { type: 'password', autocomplete: 'new-password' })), tester('jellyfin', 'Test Jellyfin')),
  h('section', {}, h('h2', {}, 'Dvd-drev (valgfrit)'), h('p', { className: 'soft' }, 'Kræver MakeMKV. Nøglen er den, du har købt, eller den gratis betanøgle fra MakeMKV-forummet.'),
    h('div', { className: 'grid' }, field('Drev', 'dvdDevice'), field('MakeMKV-nøgle', 'makemkvKey', { type: 'password', autocomplete: 'new-password' })), tester('dvd', 'Test drev')),
  h('section', {}, h('h2', {}, 'Lyd og undertekster ved rip'), h('p', { className: 'soft' }, 'Det øverste sprog, der findes på discen, bliver standard.'),
    h('div', { className: 'grid' }, priorityList('Lyd', 'audioLangs', v.audioLangs), priorityList('Undertekster', 'subLangs', v.subLangs)),
    h('div', { className: 'grid' }, choice('Andre sprog', 'otherLangs', { keep: 'Behold dem sidst i listen', drop: 'Fjern dem (originalsproget beholdes)' }),
      choice('Undertekster slået til', 'subsOn', { auto: 'Når lyden ikke er det øverste undertekstsprog', always: 'Altid', never: 'Aldrig' }))),
  h('button', {}, 'Gem indstillinger'));
  const passwords = h('form', { onsubmit: async (e) => {
    e.preventDefault();
    try { await api('POST', 'password', Object.fromEntries(new FormData(e.target))); e.target.reset(); notice('Adgangskoden er ændret', { good: true }); } catch (err) { notice(err.message); }
  } }, h('div', { className: 'grid' }, h('label', { className: 'field' }, 'Nuværende', h('input', { type: 'password', name: 'current', required: true, autocomplete: 'current-password' })),
    h('label', { className: 'field' }, 'Ny, mindst 8 tegn', h('input', { type: 'password', name: 'password', required: true, minLength: 8, autocomplete: 'new-password' }))), h('button', { className: 'plain' }, 'Skift adgangskode'));
  $('settings').replaceChildren(form, h('section', { style: 'margin-top:48px' }, h('h2', {}, 'Adgangskode til JellyUpload'), passwords));
}

$('nav-queue').onclick = () => { show('queue'); poll(); };
$('nav-settings').onclick = () => showSettings().catch((e) => notice(e.message));
$('nav-logout').onclick = async () => { await api('POST', 'logout').catch(() => {}); location.reload(); };
$('clear-done').onclick = () => act(() => api('DELETE', 'done'));

async function start() {
  const session = await api('GET', 'session');
  if (!session.loggedIn) return showAuth(session.setup);
  show('queue');
  await poll();
  if (!state.ready) await showSettings();
}
start().catch((e) => notice(e.message, { sticky: true }));
