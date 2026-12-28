const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { toast('Storage is full or blocked'); } } };
const api = (url, body) => fetch(url, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async r => { if (r.status === 401 && url === '/api/status') lockPhone(); const d = await r.json().catch(() => ({ error: 'Phone is locked' })); if (!r.ok) throw Error(d.error); return d; });
let toastTimer, online = true, volume = 5, zoomOrigin = '50% 50%';
function toast(t) { $('#toast').textContent = t; $('#toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2200); }

const APPS = {
  youtube: ['YouTube', '▶', '#e5282a'], instagram: ['Instagram', '◎', 'linear-gradient(45deg,#f9a13a,#d62976,#5b51d8)'],
  x: ['X', '𝕏', '#000'], reddit: ['Reddit', '👽', '#ff5414'], google: ['Google', 'G', '#3876e0'],
  browser: ['Browser', '🌐', '#128a7e'], notes: ['Notes', '📝', '#d99a18'], settings: ['Settings', '⚙', '#5a6478']
};
const REAL = { youtube: 'https://m.youtube.com', instagram: 'https://www.instagram.com', x: 'https://x.com', google: 'https://www.google.com' };

function toUrl(s) {
  s = s.trim();
  if (/^https?:\/\//i.test(s)) return s;
  return /^[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(s) ? 'https://' + s : 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(s);
}
const realUrl = loc => { try { const u = new URL(loc); if (u.pathname !== '/proxy') return null; const q = u.searchParams; const t = new URL(q.get('__u') || q.get('url')); if (q.has('__u')) { q.delete('__u'); t.search = q; } return t.href; } catch { return null; } };

function browser(root, start) {
  const tabs = []; let cur;
  const bar = el('div', { className: 'bar' }), url = el('input', { placeholder: 'Search or type address', ariaLabel: 'Address' });
  const form = el('form', { className: 'bar' });
  const button = (text, fn, label) => el('button', { type: 'button', textContent: text, onclick: fn, ariaLabel: label || text });
  const draw = () => {
    bar.replaceChildren(...tabs.map((t, i) => { const b = button((t.url ? new URL(t.url).hostname : 'New tab'), () => show(t)); b.className = t === cur ? 'sel' : ''; return b; }),
      button('+', () => add(), 'New tab'), button('✕', close, 'Close tab'));
    url.value = cur.url || '';
  };
  const show = t => { cur = t; tabs.forEach(x => x.frame.hidden = x !== t); draw(); };
  const load = u => cur.frame.contentWindow.location.replace('/proxy?url=' + encodeURIComponent(u));
  const go = u => { if (!online) return toast('Wi-Fi is off'); $('#screen').classList.add('busy'); cur.url = u; cur.hist.splice(++cur.pos, Infinity, u); load(u); draw(); };
  const move = d => { const p = cur.pos + d; if (!online || p < 0 || p >= cur.hist.length) return false; cur.pos = p; cur.url = cur.hist[p]; load(cur.url); draw(); return true; };
  function add(u) {
    if (tabs.length >= 3) return toast('3 tabs is the limit');
    const t = { hist: [], pos: -1, url: '', frame: el('iframe', { title: 'Web page' }) };
    t.frame.setAttribute('sandbox', 'allow-same-origin allow-forms');
    t.frame.onload = () => {
      $('#screen').classList.remove('busy');
      let now; try { now = realUrl(t.frame.contentWindow.location.href); } catch {}
      if (now && now !== t.url) { t.url = now; t.hist.splice(++t.pos, Infinity, now); draw(); }
    };
    tabs.push(t); root.append(t.frame); show(t);
    if (u) go(u);
  }
  function close() { cur.frame.remove(); tabs.splice(tabs.indexOf(cur), 1); tabs.length ? show(tabs.at(-1)) : add(); }
  form.append(button('‹', () => move(-1), 'Previous page'), button('›', () => move(1), 'Next page'), url, button('⟳', () => cur.url && load(cur.url), 'Reload'));
  form.onsubmit = e => { e.preventDefault(); if (url.value.trim()) go(toUrl(url.value)); url.blur(); };
  root.append(bar, form);
  add(start);
  return { back: () => move(-1), go };
}

function youtube(root) {
  const input = el('input', { placeholder: 'Paste a YouTube link' }), frame = el('iframe', { title: 'Video player', allow: 'autoplay; encrypted-media; picture-in-picture', allowFullscreen: true, hidden: true });
  const form = el('form', { className: 'bar' }, input, el('button', { textContent: 'Play' }));
  form.onsubmit = e => {
    e.preventDefault();
    const id = input.value.match(/(?:v=|youtu\.be\/|shorts\/|live\/)([\w-]{11})/)?.[1];
    if (!online || !id) return toast(online ? 'That is not a video link' : 'Wi-Fi is off');
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?playsinline=1&autoplay=1'; frame.hidden = false;
  };
  root.append(form, frame, external('youtube'));
}
const external = id => el('div', { className: 'body' },
  el('p', { textContent: `${APPS[id][0]} needs its own scripts and secure sign-in, so it opens in a real tab on your device.` }),
  el('button', { textContent: `Open ${APPS[id][0]}`, onclick: () => window.open(REAL[id], '_blank', 'noopener') }));

function notes(root) {
  const area = el('textarea', { value: store.get('notes', ''), placeholder: 'Write a note. It saves as you type.' });
  area.oninput = () => store.set('notes', area.value);
  root.append(el('div', { className: 'body' }, area));
}
function settings(root) {
  const cur = el('input', { type: 'password', inputMode: 'numeric', maxLength: 4, placeholder: 'Current PIN' });
  const next = el('input', { type: 'password', inputMode: 'numeric', maxLength: 4, placeholder: 'New PIN' });
  const ram = el('p', { textContent: 'Server memory: not checked' });
  const b = (textContent, onclick) => el('button', { textContent, onclick });
  root.append(el('div', { className: 'body' },
    b('Change wallpaper', nextWall), cur, next,
    b('Change PIN', () => api('/api/pin', { current: cur.value, next: next.value }).then(() => { cur.value = next.value = ''; toast('PIN changed until server restarts'); }, e => toast(e.message))),
    ram, b('Check server memory', () => api('/api/status').then(s => ram.textContent = `Server memory: ${s.rss} of ${s.limit} MB. Up ${Math.round(s.uptime / 60)} min.`, e => toast(e.message))),
    b('Sign out of all websites', () => api('/api/clear-cookies', {}).then(() => toast('Site cookies cleared'), e => toast(e.message)))));
}

const running = new Map(); let active = null;
function open(id, btn, query) {
  if (btn) { const s = $('#screen').getBoundingClientRect(), r = btn.getBoundingClientRect(); zoomOrigin = `${r.x - s.x + r.width / 2}px ${r.y - s.y + r.height / 2}px`; }
  let a = running.get(id);
  if (!a) {
    if (running.size >= 4) kill(running.keys().next().value);
    const root = el('div', { className: 'app closed' });
    a = { root }; $('#apps').append(root); running.set(id, a);
    if (id === 'browser') a.api = browser(root);
    else if (id === 'reddit') a.api = browser(root, 'https://old.reddit.com');
    else if (id === 'youtube') youtube(root);
    else if (id === 'notes') notes(root);
    else if (id === 'settings') settings(root);
    else root.append(external(id));
    if (id === 'google') root.prepend(searchForm());
    root.offsetWidth;
  }
  home(); a.root.style.transformOrigin = zoomOrigin; a.root.classList.remove('closed');
  active = id; $('#status').classList.add('inapp');
  if (query) a.api?.go(toUrl(query));
}
function searchForm() {
  const i = el('input', { placeholder: 'Search privately in the phone' });
  return el('form', { className: 'bar', onsubmit: e => { e.preventDefault(); if (i.value.trim()) open('browser', null, i.value); } }, i);
}
function home() { running.forEach(a => a.root.classList.add('closed')); active = null; $('#recents').hidden = true; $('#control').classList.remove('open'); $('#status').classList.remove('inapp'); $('#screen').classList.remove('busy'); }
function kill(id) { const a = running.get(id); if (!a) return; a.root.querySelectorAll('iframe').forEach(f => f.src = 'about:blank'); a.root.remove(); running.delete(id); }
function recents() {
  home(); const box = $('#recents'); box.hidden = false;
  box.replaceChildren(...[...running.keys()].reverse().map(id => {
    const card = el('button', { className: 'card' }, el('b', { textContent: APPS[id][1] }), APPS[id][0], el('small', { textContent: 'Swipe up to close' }));
    let y, moved = 0;
    card.onpointerdown = e => { y = e.clientY; moved = 0; card.setPointerCapture(e.pointerId); };
    card.onpointermove = e => { if (y == null) return; moved = Math.min(0, e.clientY - y); card.style.transform = `translateY(${moved}px)`; };
    card.onpointerup = () => { y = null; if (moved < -90) { kill(id); card.remove(); if (!running.size) home(); } else card.style.transform = ''; };
    card.onpointercancel = () => { y = null; card.style.transform = ''; };
    card.onclick = () => { if (moved > -8) open(id); };
    return card;
  }));
  if (!running.size) box.append(el('p', { textContent: 'No open apps' }));
}

function swipe(node, done) {
  let start;
  node.addEventListener('pointerdown', e => { start = { y: e.clientY, t: Date.now() }; if (!e.target.closest('button')) node.setPointerCapture(e.pointerId); });
  node.addEventListener('pointerup', e => { if (start) done(start.y - e.clientY, Date.now() - start.t); start = null; });
}
swipe($('#gesture'), (up, ms) => up > 40 && ms > 300 ? recents() : home());
swipe($('#status'), up => up < -20 && $('#control').classList.add('open'));
swipe($('#lock'), up => up > 60 && tryUnlock());
$('#status').ondblclick = () => $('#control').classList.toggle('open');
$('#gesture').onkeydown = e => e.key === 'Enter' && home();
$('#rec').onclick = recents;
$('#back').onclick = () => { if (!$('#recents').hidden) return home(); if (!running.get(active)?.api?.back()) home(); };

let pin = '';
const pips = () => $('#pips').textContent = '●'.repeat(pin.length) + '○'.repeat(4 - pin.length);
function lockPhone() { home(); pin = ''; pips(); $('#lock').classList.remove('gone'); $('#pad').hidden = true; $('#msg').hidden = false; }
const unlock = () => $('#lock').classList.add('gone');
async function tryUnlock() {
  try { if ((await api('/api/session')).ok) return unlock(); } catch { return toast('Server is waking up. Try again.'); }
  $('#pad').hidden = false; $('#msg').hidden = true;
}
async function key(k) {
  if (pin.length >= 4 && k !== '⌫') return;
  pin = k === '⌫' ? pin.slice(0, -1) : pin + k; pips();
  if (pin.length === 4) {
    try { await api('/api/unlock', { pin }); unlock(); } catch (e) { toast(e.message); }
    pin = ''; pips();
  }
}
['1','2','3','4','5','6','7','8','9','','0','⌫'].forEach(k => $('#keys').append(k ? el('button', { textContent: k, onclick: () => key(k) }) : el('span')));
$('#msg').onclick = tryUnlock; pips();
document.addEventListener('keydown', e => { if (!$('#lock').classList.contains('gone') && !$('#pad').hidden && /^(\d|Backspace)$/.test(e.key)) key(e.key === 'Backspace' ? '⌫' : e.key); });

const icon = id => { const [name, glyph, bg] = APPS[id]; const b = el('button', { className: 'icon', ariaLabel: name }, el('b', { textContent: glyph }), el('span', { textContent: name })); b.firstChild.style.background = bg; b.onclick = () => REAL[id] && id !== 'youtube' ? window.open(REAL[id], '_blank', 'noopener') : open(id, b); return b; };
const pages = [['youtube', 'instagram', 'x', 'reddit', 'google'], ['notes', 'settings', 'browser']];
$('#pages').append(...pages.map(p => el('div', { className: 'page' }, ...p.map(icon))));
$('#dock').append(...['browser', 'youtube', 'notes', 'settings'].map(icon));
const dots = () => { const i = Math.round($('#pages').scrollLeft / $('#pages').clientWidth) || 0; $('#dots').textContent = pages.map((p, n) => n === i ? '●' : '○').join(''); };
$('#pages').onscroll = dots; dots();
$('#search').onsubmit = e => { e.preventDefault(); const i = e.target.firstElementChild; if (i.value.trim()) window.open('https://www.google.com/search?q=' + encodeURIComponent(i.value), '_blank', 'noopener'); i.value = ''; };

function nextWall() { const w = (+$('#screen').dataset.wall + 1) % 4; $('#screen').dataset.wall = w; store.set('wall', w); }
function theme(t) { document.documentElement.dataset.theme = t; $('#theme').textContent = t === 'dark' ? 'Light mode' : 'Dark mode'; store.set('theme', t); }
$('#screen').dataset.wall = store.get('wall', 0); theme(store.get('theme', 'dark'));
$('#theme').onclick = () => theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
$('#wall').onclick = nextWall;
$('#closecc').onclick = () => $('#control').classList.remove('open');
$('#wifi').onclick = e => { online = !online; e.target.classList.toggle('on', online); e.target.textContent = online ? 'Wi-Fi on' : 'Wi-Fi off'; $('#net').textContent = online ? '5G ▂▄▆' : 'Offline'; };
$('#bright').oninput = e => $('#dim').style.opacity = (100 - e.target.value) / 100;
$('#full').onclick = e => { const f = document.body.classList.toggle('full'); e.target.textContent = f ? 'Show phone frame' : 'Full screen'; };
$('.power').onclick = () => { if ($('#off').classList.toggle('on')) lockPhone(); };
$('#off').onclick = () => $('#off').classList.remove('on');
for (const [sel, d] of [['.up', 1], ['.down', -1]]) $(sel).onclick = () => { volume = Math.max(0, Math.min(10, volume + d)); toast('Volume ' + '▮'.repeat(volume) + '▯'.repeat(10 - volume)); };

function tick() {
  const now = new Date();
  document.querySelectorAll('.time').forEach(n => n.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[ap]\.?m\.?/i, ''));
  $('#date').textContent = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}
tick(); setInterval(tick, 5000);
setInterval(() => { if ($('#control').classList.contains('open') && !document.hidden) api('/api/status').then(s => $('#health').textContent = `Server memory ${s.rss} of ${s.limit} MB`, () => $('#health').textContent = 'Unlock to see server health'); }, 4000);
navigator.getBattery?.().then(b => { const f = () => $('#bat').textContent = Math.round(b.level * 100) + '%' + (b.charging ? ' ⚡' : ''); b.onlevelchange = b.onchargingchange = f; f(); });

;(() => {
  APPS.insta = ['Insta', '📸', 'linear-gradient(45deg,#f9a13a,#d62976,#5b51d8)'];
  const before = open;
  open = (id, from, query) => {
    const isNew = !running.has(id);
    before(id, from, query);
    if (!isNew || id !== 'insta') return;
    const input = el('input', { placeholder: 'Paste a post or reel link' });
    const frame = el('iframe', { title: 'Instagram post', hidden: true, allow: 'autoplay; encrypted-media' });
    const form = el('form', { className: 'bar' }, input, el('button', { textContent: 'Show' }));
    form.onsubmit = e => {
      e.preventDefault();
      const m = input.value.match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/);
      if (!m) return toast('That is not a post or reel link');
      frame.src = `https://www.instagram.com/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}/embed/`;
      frame.hidden = false;
    };
    const full = el('a', { textContent: 'Open full Instagram', href: 'https://www.instagram.com', target: '_blank', rel: 'noopener' });
    full.style.cssText = 'padding:12px;text-align:center;color:inherit';
    running.get(id).root.replaceChildren(form, full, frame);
  };
  pages.push(['insta']);
  $('#pages').append(el('div', { className: 'page' }, icon('insta')));
  dots();
})();
