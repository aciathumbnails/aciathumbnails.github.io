'use strict';

const $ = id => document.getElementById(id);
const details = $('details'); // Moves into whichever thumbnail is selected.
const similar = $('similar');
const WEB = window.WEB || null; // Set only on the website; the Windows app has its own server.

// ---------- Icons ----------
const ICONS = {
  down: 'M6 10l6 6 6-6',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.5l3 2',
  up: 'M6 14l6-6 6 6',
  list: 'M3 5h7v5H3zM3 14h7v5H3zM14 6h7M14 9h4M14 15h7M14 18h4',
  sizes: 'M3 5h18v14H3zM3 12h10v7M13 12v7',
  chart: 'M4 20V13M10 20V9M16 20V4M21 20H3',
  desktop: 'M3 4h18v12H3zM8 20h8M12 16v4',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5',
  side: 'M4 4h16v16H4zM14 4v16',
  phone: 'M7 2h10v20H7zM11 18.5h2',
  shuffle: 'M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3',
  reset: 'M4 5v5h5M4.6 10A8 8 0 1 1 4 14',
  dice: 'M4 4h16v16H4zM8 8h.8v.8H8zM15.2 8h.8v.8h-.8zM11.6 11.6h.8v.8h-.8zM8 15.2h.8v.8H8zM15.2 15.2h.8v.8h-.8z',
  plus: 'M12 5v14M5 12h14',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
  moon: 'M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5',
  close: 'M6 6l12 12M18 6L6 18',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM4 4l16 16',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  camera: 'M3 7h4l2-3h6l2 3h4v12H3zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  check: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM7.5 12.5l3 3 6-6.5',
};

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

/** Build an element. Text always goes in as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'dir') node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter(child => child !== null && child !== undefined && child !== ''));
  return node;
}

// ---------- State ----------
const START = { view: 'youtube', mode: 'home', theme: 'dark', query: 'DonutSMP', outliers: false };
const SLOTS = [1, 6, 11, 4, 9, 14, 2, 7, 12];
const TOPICS = ['Chess', 'Minecraft', 'Street food', 'Guitar lessons', 'Formula 1', 'Room makeover', 'Space', 'Baking',
  'Football skills', 'Drawing tutorial', 'Travel vlog', 'Tech review', 'Magic tricks', 'Survival challenge', 'Dogs',
  'Lego builds', 'Roblox', 'Skincare routine', 'Woodworking', 'Speedrun', 'Home workout', 'True crime', 'Fortnite',
  'Photography tips', 'Car restoration', 'Science experiments', 'Fishing', 'Study with me', 'Skateboarding', 'Animation'];

let settings = { ...START };
let channel = { name: '', avatar: '' };
let mine = [];          // { id, src, title, views, age, length, slot, on }
let selected = null;    // id of the thumbnail being edited
let recents = [];       // topics searched before, newest first
let results = [];
let nextToken = '';
let status = 'loading'; // loading | ready | error
let errorText = '';
let loadingMore = false;
let similarTo = '';     // set while results are ordered by likeness
let searchRun = 0;      // lets a newer search cancel an older one
const usual = new Map(); // channelId -> usual views, or null when unknown

// ---------- Saving (this browser only) ----------
const db = new Promise((resolve, reject) => {
  const open = indexedDB.open('acia-thumbnail-tester', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('kv');
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});

async function load() {
  const store = (await db).transaction('kv').objectStore('kv');
  return new Promise((resolve, reject) => {
    const request = store.get('state');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 250);
}
async function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    // "strict" waits until it is really on the disk, so a sudden shutdown can't lose it.
    const tx = (await db).transaction('kv', 'readwrite', { durability: 'strict' });
    tx.objectStore('kv').put({ settings, channel, mine, selected, recents }, 'state');
    tx.onerror = tx.onabort = () => toast("Your browser is out of space, so new changes won't be kept after you close this page.");
  } catch { /* Private window: everything still works, it just isn't kept. */ }
}
// Closing or leaving the page saves whatever is still waiting.
addEventListener('visibilitychange', () => { if (document.hidden && saveTimer !== null) saveNow(); });
addEventListener('pagehide', () => { if (saveTimer !== null) saveNow(); });
// Ask the browser not to clear this page's data when the disk gets full.
navigator.storage?.persist?.().catch(() => {});

// ---------- Small helpers ----------
let toastTimer;
function toast(text, action, run) {
  clearTimeout(toastTimer);
  $('toast').replaceChildren(text);
  if (action) $('toast').append(el('button', { textContent: action, onclick: () => { $('toast').hidden = true; run(); } }));
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, action ? 8000 : 5000);
}

async function api(path, params) {
  let response, data;
  try {
    response = await fetch(`${WEB ? WEB.helper : '/api/'}${path}?${new URLSearchParams(params)}`);
    data = await response.json();
  } catch {
    throw new Error(WEB ? "Couldn't reach the search. Check your internet connection and try again." : "The tester has stopped. Close it, open it again, then retry.");
  }
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data;
}

function avatarOf(src, name) {
  const letter = () => el('span', { className: 'letter', textContent: (name.trim()[0] || 'A').toUpperCase() });
  // YouTube's picture server turns some requests away when they say which site they came from.
  return el('span', { className: 'ava' }, src
    ? el('img', { referrerPolicy: 'no-referrer', alt: '', loading: 'lazy', onerror: event => event.target.replaceWith(letter()), src })
    : letter());
}

const channelName = () => channel.name.trim() || 'Channel name';

// ---------- Feed ----------
/** Results with your thumbnails placed at their spots. */
function feed() {
  const list = settings.mode === 'side' ? results.slice(1) : results.slice();
  for (const item of mine.filter(m => m.on).sort((a, b) => a.slot - b.slot)) {
    list.splice(Math.min(item.slot, list.length), 0, item);
  }
  return list;
}

function asVideo(item) {
  if (!item.src) return item;
  return {
    mine: true, id: item.id, thumb: item.src, title: item.title.trim() || 'Add a title below',
    channel: channelName(), avatar: channel.avatar, length: item.length.trim(), age: item.age.trim(),
    views: item.views.trim() && (/[a-z]{3}/i.test(item.views) ? item.views.trim() : `${item.views.trim()} views`),
    description: '',
  };
}

function boostOf(video) {
  if (!settings.outliers || video.mine || !video.viewCount) return null;
  const typical = usual.get(video.channelId);
  if (!typical) return null;
  const times = video.viewCount / typical;
  const label = times >= 10 ? Math.round(times).toLocaleString('en') : times.toFixed(1);
  return el('span', { className: `boost${times >= 2 ? ' big' : ''}`, textContent: `${label}x`, title: `${label} times this channel's usual views` });
}

function card(item) {
  const video = asVideo(item);
  const { mode } = settings;
  const link = video.mine ? {} : { href: `https://www.youtube.com/watch?v=${video.id}`, target: '_blank', rel: 'noopener', draggable: false };
  const tag = video.mine ? 'div' : 'a';
  const pic = el(tag, { ...link, className: 'pic', ...(video.mine ? {} : { tabIndex: -1 }) },
    el('img', { src: video.thumb, alt: '', loading: 'lazy', draggable: false }),
    boostOf(video),
    video.live ? el('span', { className: 'len live', textContent: 'LIVE' })
      : video.length && el('span', { className: 'len', textContent: video.length }));
  const title = el('h3', { dir: 'auto' }, el(tag, { ...link, textContent: video.title }));
  const stats = [video.views, video.age].filter(Boolean).join(' • ');
  const who = el('div', { className: 'who sub' }, el('span', { textContent: video.channel, dir: 'auto' }), video.verified ? icon('check') : null);
  const statsLine = el('p', { className: 'sub', textContent: stats });
  const face = avatarOf(video.avatar, video.channel);

  let parts;
  if (mode === 'search') {
    who.prepend(face);
    parts = [pic, el('div', { className: 'info' }, title, statsLine, who, el('p', { className: 'sub desc', textContent: video.description, dir: 'auto' }))];
  } else if (mode === 'side') {
    parts = [pic, el('div', { className: 'info' }, title, who, statsLine)];
  } else if (mode === 'phone') {
    const line = el('p', { className: 'sub', textContent: [video.channel, stats].filter(Boolean).join(' • ') });
    parts = [pic, el('div', { className: 'body' }, face, el('div', { className: 'info' }, title, line))];
  } else {
    parts = [pic, el('div', { className: 'body' }, face, el('div', { className: 'info' }, title, who, statsLine))];
  }

  const node = el('article', { className: `card${video.mine ? ' mine' : ''}` }, ...parts);
  if (video.mine) {
    if (WEB) node.querySelector('.info').append(el('p', { className: 'own', textContent: 'Your preview' }));
    node.dataset.mine = video.id;
    node.draggable = true;
    node.title = 'Drag to another spot';
    node.addEventListener('click', () => select(video.id, false));
    node.addEventListener('dragstart', event => {
      dragging = video.id;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', '');
    });
    node.addEventListener('dragend', () => { dragging = null; });
  }
  node.addEventListener('dragover', event => {
    if (!dragging) return;
    event.preventDefault();
    node.classList.add('over');
  });
  node.addEventListener('dragleave', () => node.classList.remove('over'));
  node.addEventListener('drop', event => {
    if (!dragging) return;
    event.preventDefault();
    moveTo(dragging, [...node.parentNode.querySelectorAll('.card')].indexOf(node));
  });
  return node;
}

let dragging = null;

function moveTo(id, slot) {
  const item = mine.find(m => m.id === id);
  const other = mine.find(m => m !== item && m.on && m.slot === slot);
  if (other) other.slot = item.slot;
  item.slot = slot;
  dragging = null;
  renderDetails();
  renderMain();
  save();
}

// Cards are kept between renders so pictures don't flicker or reload.
let cards = new Map();
let cardsFor = '';
function cardFor(item) {
  if (!cards.has(item.id)) cards.set(item.id, card(item));
  const node = cards.get(item.id);
  node.classList.remove('over');
  return node;
}
function refreshMine() {
  for (const item of mine) cards.delete(item.id);
  renderMain();
}

const watcher = new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting)) loadMore();
}, { root: $('screen'), rootMargin: '600px' });

function message(text, action, run) {
  return el('div', { className: 'message' }, el('p', { textContent: text }),
    action ? el('button', { textContent: action, onclick: run }) : null);
}

function player(video) {
  return el('div', { className: 'player' },
    el('div', { className: 'pic' }, el('img', { src: video.thumb, alt: '' }), el('span', { className: 'bar' })),
    el('h3', { textContent: video.title, dir: 'auto' }),
    el('div', { className: 'body' }, avatarOf(video.avatar, video.channel),
      el('div', {}, el('div', { className: 'who' }, el('span', { textContent: video.channel, dir: 'auto' })),
        el('p', { className: 'sub', textContent: [video.views, video.age].filter(Boolean).join(' • ') }))));
}

function renderMain() {
  watcher.disconnect();
  const { view, mode, theme, outliers } = settings;
  document.documentElement.dataset.theme = theme;

  $('notice').hidden = !(similarTo && view === 'youtube' && status === 'ready');
  if (similarTo) {
    $('notice').replaceChildren(el('span', { textContent: `Closest look first, compared with ${similarTo}.`, dir: 'auto' }),
      el('button', { textContent: "Use YouTube's order", onclick: () => search(settings.query) }));
  }

  if (view === 'size') return $('main').replaceChildren(sizeView());
  if (status === 'error') return $('main').replaceChildren(message(errorText, 'Try again', () => search(settings.query)), recentChips());

  if (cardsFor !== `${mode}|${outliers}`) {
    cards = new Map();
    cardsFor = `${mode}|${outliers}`;
  }

  const scroll = document.querySelector('.phone')?.scrollTop || 0;
  let items;
  if (status === 'loading') {
    items = Array.from({ length: 12 }, () => el('div', { className: 'card ghost', ariaHidden: 'true' },
      el('div', { className: 'pic' }), el('div', { className: 'info' }, el('div', { className: 'bone' }), el('div', { className: 'bone' }))));
  } else if (!results.length) {
    return $('main').replaceChildren(message(`YouTube has no videos for “${settings.query}”. Try a shorter or more common topic.`));
  } else {
    items = feed().map(cardFor);
    if (nextToken) {
      const end = el('div', { className: 'more' });
      items.push(end);
      watcher.observe(end);
    }
  }

  const list = el('div', { className: { home: 'home', search: 'results', side: 'side', phone: 'phone' }[mode] }, ...items);
  if (mode === 'side') {
    $('main').replaceChildren(el('div', { className: 'watch' }, results[0] && status === 'ready' ? player(results[0]) : el('div', { className: 'player ghost' }, el('div', { className: 'pic' })), list));
  } else if (mode === 'phone') {
    $('main').replaceChildren(el('div', { className: 'handset' }, list));
    list.scrollTop = scroll;
  } else {
    $('main').replaceChildren(list);
  }
}

const SIZES = [
  ['Phone home page', 390],
  ['Computer home page', 360],
  ['Suggested videos', 168],
  ['Playlist', 100],
];
function sizeView() {
  const shown = mine.filter(m => m.on);
  if (!shown.length) {
    return message(mine.length ? 'All your thumbnails are hidden. Use the eye on a thumbnail to show it.' : 'Add thumbnails to compare them at the sizes viewers see.',
      mine.length ? '' : 'Add thumbnails', () => $('files').click());
  }
  return el('div', { className: 'sizes' }, ...SIZES.map(([name, width]) => el('section', {},
    el('h2', { textContent: name }),
    el('p', { textContent: `${width} × ${Math.round(width * 9 / 16)} pixels` }),
    el('div', { className: 'row' }, ...shown.map(item => {
      const pic = el('div', { className: 'pic' }, el('img', { src: item.src, alt: '' }),
        item.length.trim() ? el('span', { className: 'len', textContent: item.length.trim() }) : null);
      if (width < 200) pic.style.borderRadius = '8px';
      const figure = el('figure', {}, pic, el('figcaption', { textContent: item.title.trim() || 'Untitled', dir: 'auto' }));
      figure.style.width = `${width}px`;
      return figure;
    })))));
}

// ---------- Searching ----------
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
function remember(query) {
  recents = [query, ...recents.filter(topic => !same(topic, query))].slice(0, 9);
}
/** Everything searched before, apart from what is showing now. */
const earlier = () => recents.filter(topic => !same(topic, settings.query)).slice(0, 8);

/** The list under the search bar. */
function showRecents(open) {
  const list = open ? earlier() : [];
  $('recents').hidden = !list.length;
  $('recents').replaceChildren(el('h2', { textContent: 'Recent searches' }), ...list.map(topic => el('div', {},
    el('button', { type: 'button', className: 'again', onclick: () => { showRecents(false); search(topic); } }, icon('clock'), el('span', { textContent: topic, dir: 'auto' })),
    el('button', { type: 'button', className: 'forget', ariaLabel: `Remove ${topic}`, title: 'Remove', onclick: () => {
      recents = recents.filter(other => other !== topic);
      save();
      showRecents(true);
      $('query').focus();
    } }, icon('close')))));
}

/** Shown when a search fails, so there is always something to go back to. */
function recentChips() {
  const list = earlier();
  return list.length ? el('div', { className: 'chips' }, el('p', { textContent: 'Go back to a recent search' }),
    ...list.map(topic => el('button', { textContent: topic, dir: 'auto', onclick: () => search(topic) }))) : '';
}

async function search(query) {
  query = query.trim();
  if (!query) return $('query').focus();
  const run = ++searchRun;
  settings.query = query;
  settings.view = 'youtube';
  $('query').value = query;
  similarTo = '';
  status = 'loading';
  results = [];
  nextToken = '';
  loadingMore = false;
  cards = new Map();
  $('screen').scrollTop = 0;
  renderPanel();
  renderMain();
  save();
  try {
    const data = await api('search', { q: query });
    if (run !== searchRun) return;
    addResults(data);
    status = 'ready';
    remember(query);
    save();
  } catch (error) {
    if (run !== searchRun) return;
    status = 'error';
    errorText = error.message;
  }
  renderPanel();
  renderMain();
  loadOutliers();
}

function addResults(data) {
  const seen = new Set(results.map(video => video.id));
  for (const video of data.videos) {
    if (!seen.has(video.id)) results.push(video);
    seen.add(video.id);
  }
  nextToken = data.next;
}

async function loadMore() {
  if (loadingMore || !nextToken || status !== 'ready') return;
  const run = searchRun;
  loadingMore = true;
  try {
    const data = await api('search', { token: nextToken });
    if (run !== searchRun) return;
    addResults(data);
  } catch (error) {
    if (run !== searchRun) return;
    nextToken = '';
    toast(error.message);
  }
  loadingMore = false;
  renderMain();
  loadOutliers();
}

let outlierRun = 0;
async function loadOutliers() {
  const run = ++outlierRun;
  if (!settings.outliers) return;
  const waiting = [...new Set(results.map(video => video.channelId))].filter(id => id && !usual.has(id));
  const worker = async () => {
    while (waiting.length && run === outlierRun) {
      const id = waiting.shift();
      try { usual.set(id, (await api('channel', { id })).usual); } catch { usual.set(id, null); }
      for (const video of results) if (video.channelId === id) cards.delete(video.id);
      if (run === outlierRun) renderSoon();
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
}
let soon;
function renderSoon() {
  clearTimeout(soon);
  soon = setTimeout(renderMain, 150);
}

// ---------- Find similar ----------
/** A picture's colours overall, and where they sit. */
async function look(src) {
  const img = new Image();
  img.crossOrigin = 'anonymous'; // Lets the page read the colours of a picture from YouTube.
  img.src = src;
  await img.decode();
  const canvas = el('canvas', { width: 32, height: 18 });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, 32, 18);
  const { data } = ctx.getImageData(0, 0, 32, 18);
  const colours = new Float32Array(64);
  const places = new Float32Array(8 * 6 * 3);
  for (let i = 0; i < 576; i++) {
    const [r, g, b] = data.subarray(i * 4, i * 4 + 3);
    colours[(r >> 6) * 16 + (g >> 6) * 4 + (b >> 6)] += 1 / 576;
    const cell = (Math.floor(Math.floor(i / 32) / 3) * 8 + Math.floor((i % 32) / 4)) * 3;
    places[cell] += r / 12; places[cell + 1] += g / 12; places[cell + 2] += b / 12;
  }
  return { colours, places };
}
function likeness(a, b) {
  let shared = 0, apart = 0;
  a.colours.forEach((value, i) => { shared += Math.min(value, b.colours[i]); });
  a.places.forEach((value, i) => { apart += Math.abs(value - b.places[i]); });
  return shared + 1 - apart / a.places.length / 255;
}

async function findSimilar() {
  const item = mine.find(m => m.id === selected);
  if (!item) return;
  similar.disabled = true;
  similar.textContent = 'Comparing thumbnails…';
  try {
    await search(item.title.trim() || settings.query);
    const run = searchRun;
    if (status !== 'ready') return;
    for (let page = 0; page < 2 && nextToken && results.length < 45; page++) {
      const data = await api('search', { token: nextToken });
      if (run !== searchRun) return;
      addResults(data);
    }
    const target = await look(item.src);
    const scores = new Map();
    await Promise.all(results.map(async video => {
      try { scores.set(video.id, likeness(target, await look(WEB ? `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg` : `/api/thumb?id=${video.id}`))); } catch { scores.set(video.id, 0); }
    }));
    if (run !== searchRun) return;
    results.sort((a, b) => scores.get(b.id) - scores.get(a.id));
    nextToken = ''; // More pages would arrive unsorted.
    similarTo = item.title.trim() ? `“${item.title.trim()}”` : 'your selected thumbnail';
    renderMain();
    loadOutliers();
  } catch (error) {
    toast(error.message);
  } finally {
    similar.disabled = false;
    similar.textContent = 'Find similar thumbnails';
    renderPanel();
  }
}

// ---------- Your thumbnails ----------
async function shrink(file, maxWidth) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = el('canvas', { width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)) });
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { src: canvas.toDataURL('image/jpeg', 0.92), ratio: bitmap.width / bitmap.height };
}

function freeSlot() {
  const used = new Set(mine.map(m => m.slot));
  const slot = SLOTS.find(s => !used.has(s));
  if (slot !== undefined) return slot;
  let next = 16;
  while (used.has(next)) next += 3;
  return next;
}

async function addFiles(files) {
  const unreadable = [], cropped = [];
  for (const file of files) {
    try {
      const { src, ratio } = await shrink(file, 1280);
      const id = crypto.randomUUID();
      mine.push({ id, src, title: '', views: '123K', age: '1 hour ago', length: '14:57', slot: freeSlot(), on: true });
      selected = id;
      if (Math.abs(ratio - 16 / 9) > 0.03) cropped.push(file.name);
    } catch {
      unreadable.push(file.name);
    }
  }
  if (unreadable.length) toast(`Couldn't open ${unreadable.join(', ')}. Use a JPG, PNG or WebP picture.`);
  else if (cropped.length) toast(`${cropped.join(', ')} isn't 16:9, so its edges are cut off here. 1280 × 720 fits exactly.`);
  renderPanel();
  renderMain();
  save();
}

function removeThumb(id) {
  const index = mine.findIndex(m => m.id === id);
  const [item] = mine.splice(index, 1);
  if (selected === id) selected = (mine[index] || mine[index - 1])?.id || null;
  renderPanel();
  renderMain();
  save();
  toast('Thumbnail removed.', 'Undo', () => {
    mine.splice(index, 0, item);
    selected = id;
    renderPanel();
    renderMain();
    save();
  });
}

function select(id, find = true) {
  selected = id;
  renderPanel();
  save();
  const node = find && document.querySelector(`[data-mine="${id}"]`);
  if (!node) return;
  node.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  node.classList.remove('found');
  void node.offsetWidth; // restart the ring
  node.classList.add('found');
}

// ---------- Panel ----------
function renderTiles() {
  const active = document.activeElement;
  const inside = $('tiles').contains(active);
  const scroll = $('tiles').scrollLeft;
  drawTiles();
  $('tiles').scrollLeft = scroll;
  if (!inside) return;
  const again = active.isConnected ? active : $('tiles').querySelector(`[data-key="${active.dataset.key}"]`);
  (again || $('add')).focus({ preventScroll: true });
}

function drawTiles() {
  $('tray').append(details);
  $('tiles').replaceChildren(...mine.map((item, index) => {
    const name = item.title.trim() || `Thumbnail ${index + 1}`;
    const slide = el('div', { className: 'slide' },
      el('button', { className: 'pick', 'data-key': `pick ${item.id}`, ariaLabel: `Select ${name} and find it in the feed`, ariaPressed: String(item.id === selected), onclick: () => select(item.id) }, el('img', { src: item.src, alt: '' })),
      el('button', { className: 'corner eye', 'data-key': `eye ${item.id}`, ariaLabel: `${item.on ? 'Hide' : 'Show'} ${name}`, title: item.on ? 'Hide from feed' : 'Show in feed',
        onclick: () => { item.on = !item.on; renderPanel(); renderMain(); save(); } }, icon(item.on ? 'eye' : 'eyeOff')),
      el('button', { className: 'corner remove', 'data-key': `remove ${item.id}`, ariaLabel: `Remove ${name}`, title: 'Remove', onclick: () => removeThumb(item.id) }, icon('close')));
    const title = el('label', { className: 'write' }, icon('pencil'), el('input', { 'data-key': `title ${item.id}`, value: item.title, placeholder: 'Add video title', maxLength: 100, ariaLabel: `Title for thumbnail ${index + 1}`, dir: 'auto',
        onfocus: event => pickOnly(item.id, event.target.closest('.mount')),
        oninput: event => { item.title = event.target.value; refreshMine(); save(); } }));
    return el('div', { className: `mount${item.id === selected ? ' selected' : ''}${item.on ? '' : ' off'}` }, slide, item.id === selected ? details : null, title);
  }));
  $('addHint').hidden = mine.length > 0;
  $('tiles').hidden = !mine.length;
}

/** Select while typing, without redrawing the field under the cursor. */
function pickOnly(id, tile) {
  if (selected === id) return;
  selected = id;
  for (const other of $('tiles').querySelectorAll('.mount')) {
    other.classList.toggle('selected', other === tile);
    other.querySelector('.pick').ariaPressed = String(other === tile);
  }
  tile.append(details);
  renderDetails();
  save();
}

function renderDetails() {
  const item = mine.find(m => m.id === selected);
  details.hidden = !item;
  if (!item) return;
  if (details.dataset.shows !== item.id) {
    details.dataset.shows = item.id;
    details.closest('.mount').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  for (const input of details.querySelectorAll('[data-field]')) {
    input.value = input.dataset.field === 'slot' ? item.slot + 1 : item[input.dataset.field];
  }
}

function renderChannel() {
  $('avatar').replaceChildren(avatarOf(channel.avatar, channelName()), el('span', { className: 'badge' }, icon('camera')));
  if ($('channelName') !== document.activeElement) $('channelName').value = channel.name;
}

function renderPanel() {
  for (const button of document.querySelectorAll('[data-mode]')) button.ariaPressed = String(settings.view === 'youtube' && button.dataset.mode === settings.mode);
  $('sizes').ariaPressed = String(settings.view === 'size');
  $('theme').replaceChildren(icon(settings.theme === 'dark' ? 'moon' : 'sun'), settings.theme === 'dark' ? 'Dark' : 'Light');
  $('shuffle').disabled = !mine.some(m => m.on);
  $('outliers').ariaChecked = String(settings.outliers);
  renderTiles();
  renderDetails();
  renderChannel();
}

function change(update) {
  Object.assign(settings, update);
  renderPanel();
  renderMain();
  save();
}

function toggleTray(closed) {
  document.body.classList.toggle('tray-closed', closed);
  $('trayToggle').ariaExpanded = String(!closed);
  $('trayToggle').replaceChildren(icon(closed ? 'up' : 'down'), closed ? 'Show your thumbnails' : 'Hide');
}

function shuffle() {
  const spots = Array.from({ length: Math.max(12, mine.length * 3) }, (_, i) => i);
  for (const item of mine) item.slot = spots.splice(Math.floor(Math.random() * spots.length), 1)[0];
  if (settings.view === 'size') settings.view = 'youtube';
  $('screen').scrollTop = 0;
  change({});
}

function reset() {
  mine.forEach((item, i) => { item.slot = SLOTS[i] ?? 16 + (i - SLOTS.length) * 3; item.on = true; });
  settings = { ...START };
  search(START.query);
}

// ---------- Wiring ----------
for (const node of document.querySelectorAll('[data-icon]')) node.append(icon(node.dataset.icon));
$('sizes').addEventListener('click', () => { $('screen').scrollTop = 0; change({ view: 'size' }); });
for (const button of document.querySelectorAll('[data-mode]')) button.addEventListener('click', () => { $('screen').scrollTop = 0; change({ view: 'youtube', mode: button.dataset.mode }); });
$('theme').addEventListener('click', () => change({ theme: settings.theme === 'dark' ? 'light' : 'dark' }));
$('shuffle').addEventListener('click', shuffle);
$('reset').addEventListener('click', reset);
$('dice').addEventListener('click', () => {
  const others = TOPICS.filter(topic => topic !== settings.query);
  search(others[Math.floor(Math.random() * others.length)]);
});
$('outliers').addEventListener('click', () => {
  change({ outliers: !settings.outliers });
  if (settings.outliers) toast("The number on each video shows how it did next to its channel's usual views. 2x means twice as many.");
  loadOutliers();
});
similar.addEventListener('click', findSimilar);
$('trayToggle').addEventListener('click', () => toggleTray(!document.body.classList.contains('tray-closed')));
$('tiles').addEventListener('wheel', event => { if (!event.deltaX) $('tiles').scrollLeft += event.deltaY; }, { passive: true });
$('searchForm').addEventListener('submit', event => { event.preventDefault(); showRecents(false); search($('query').value); });
for (const type of ['focus', 'click']) $('query').addEventListener(type, () => { if ($('recents').hidden) showRecents(true); });
$('searchForm').addEventListener('focusout', event => { if (!$('searchForm').contains(event.relatedTarget)) showRecents(false); });
$('searchForm').addEventListener('keydown', event => { if (event.key === 'Escape') showRecents(false); });
// Keeps the search bar focused while the list is pressed, so the list doesn't close first.
$('recents').addEventListener('pointerdown', event => event.preventDefault());
$('recents').addEventListener('mousedown', event => event.preventDefault());

$('add').addEventListener('click', () => $('files').click());
$('files').addEventListener('change', async event => {
  const files = [...event.target.files];
  event.target.value = '';
  await addFiles(files);
});
details.addEventListener('input', event => {
  const item = mine.find(m => m.id === selected);
  const { field } = event.target.dataset;
  if (field === 'slot') return;
  item[field] = event.target.value;
  refreshMine();
  save();
});
details.addEventListener('change', event => {
  if (event.target.dataset.field !== 'slot') return;
  const spot = Math.round(Number(event.target.value));
  if (spot >= 1 && spot <= 200) moveTo(selected, spot - 1);
  else renderDetails();
});
$('channelName').addEventListener('input', event => { channel.name = event.target.value; renderChannel(); refreshMine(); save(); });
$('avatar').addEventListener('click', () => $('avatarFile').click());
$('avatarFile').addEventListener('change', async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try { channel.avatar = (await shrink(file, 200)).src; } catch { return toast(`Couldn't open ${file.name}. Use a JPG, PNG or WebP picture.`); }
  renderChannel();
  refreshMine();
  save();
});

const hasFiles = event => event.dataTransfer?.types.includes('Files');
addEventListener('dragover', event => { if (hasFiles(event)) { event.preventDefault(); $('drop').hidden = false; } });
addEventListener('dragleave', event => { if (!event.relatedTarget) $('drop').hidden = true; });
addEventListener('drop', event => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  $('drop').hidden = true;
  addFiles([...event.dataTransfer.files]);
});
addEventListener('paste', event => {
  const files = [...event.clipboardData.files].filter(file => file.type.startsWith('image/'));
  if (files.length) { event.preventDefault(); addFiles(files); }
});

const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Speech) {
  const mic = $('mic');
  const speech = new Speech();
  let listening = false;
  mic.hidden = false;
  mic.addEventListener('click', () => { if (listening) speech.stop(); else speech.start(); });
  speech.onstart = () => { listening = true; mic.classList.add('on'); };
  speech.onend = () => { listening = false; mic.classList.remove('on'); };
  speech.onresult = event => search(event.results[0][0].transcript);
  speech.onerror = event => {
    if (event.error !== 'aborted') toast(event.error === 'no-speech' ? "Didn't hear anything. Try again." : "Voice search can't use your microphone here. Type your topic instead.");
  };
}

(async () => {
  if (WEB) await WEB.ready;
  try {
    const saved = await load();
    if (saved) {
      settings = { ...START, ...saved.settings };
      ({ channel, mine, selected, recents = [] } = saved);
    }
  } catch { /* Nothing saved, or saving is blocked: start fresh. */ }
  toggleTray(false);
  WEB?.point();
  const { view } = settings;
  const first = search(settings.query);
  if (view === 'size') change({ view });
  await first;
})();
