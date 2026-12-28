(() => {
const load = k => { try { return JSON.parse(store.get(k, '[]')); } catch { return []; } };
const add = (k, url) => store.set(k, JSON.stringify([url, ...load(k).filter(u => u !== url)].slice(0, 200)));
const newTab = url => el('a', { href: url, target: '_blank', rel: 'noopener' }).click();
const HEAVY = /(^|\.)(instagram\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|facebook\.com|google\.com|whatsapp\.com)$/;
const send = (app, value) => { const root = running.get(app).root, i = root.querySelector('form input'); i.value = value; i.form.requestSubmit(); };

function visit(value) {
  const url = toUrl(value);
  let host; try { host = new URL(url).hostname; } catch { return toast('That address is not valid'); }
  const app = /(^|\.)(instagram|youtube|google|github)\.com$/.exec(host)?.[2];
  if (app) { add('history', url); return open(app, null, url.replace(/^http:/, 'https:')); }
  if (HEAVY.test(host)) { add('history', url); return newTab(url); }
  open('browser'); send('browser', url);
}

function list(body, key, empty) {
  const items = load(key);
  body.replaceChildren(...(items.length ? items.map(u => el('button', { textContent: u.slice(0, 70), onclick: () => visit(u) })) : [el('p', { textContent: empty })]),
    el('button', { textContent: 'Clear this list', onclick: () => { store.set(key, '[]'); list(body, key, empty); } }));
}

function terminal(body) {
  const out = el('pre'), input = el('input', { placeholder: 'Type help', autocapitalize: 'off', autocomplete: 'off' });
  out.style.cssText = 'flex:1;overflow:auto;white-space:pre-wrap;word-break:break-all;font:13px monospace';
  const print = t => { out.textContent += t + '\n'; out.scrollTop = out.scrollHeight; };
  const run = {
    help: () => 'open <address>\nsearch <words>\nhistory\nsaved\nnote <text>\nstatus\ntime\nclear',
    open: a => a ? (visit(a), 'Opening ' + a) : 'Add an address',
    search: a => a ? (newTab('https://www.google.com/search?q=' + encodeURIComponent(a)), 'Searching') : 'Add some words',
    history: () => load('history').slice(0, 20).join('\n') || 'No history yet',
    saved: () => load('saved').join('\n') || 'Nothing saved yet',
    note: a => { store.set('notes', store.get('notes', '') + a + '\n'); kill('notes'); return 'Saved to Notes'; },
    status: () => api('/api/status').then(s => `Server memory ${s.rss}/${s.limit} MB, up ${Math.round(s.uptime / 60)} min`),
    time: () => new Date().toLocaleString(),
    clear: () => { out.textContent = ''; return ''; }
  };
  const form = el('form', {}, input);
  input.style.width = '100%';
  form.onsubmit = async e => {
    e.preventDefault();
    const [cmd, ...rest] = input.value.trim().split(' '); input.value = '';
    if (!cmd) return;
    print('$ ' + [cmd, ...rest].join(' '));
    try { const r = await (Object.hasOwn(run, cmd) ? run[cmd](rest.join(' ')) : 'Unknown command. Type help'); if (r) print(r); } catch (err) { print(err.message); }
  };
  body.append(out, form);
}

Object.assign(APPS, { history: ['History', '🕘', '#3b6ea8'], saved: ['Saved', '★', '#b7791f'], terminal: ['Terminal', '>_', '#000'] });
const before = open;
open = (id, from, query) => {
  const isNew = !running.has(id);
  before(id, from, query);
  const root = running.get(id).root;
  if (id === 'history' || id === 'saved' || (id === 'terminal' && isNew)) {
    let body = root.querySelector('.body');
    if (isNew) { body = el('div', { className: 'body' }); root.replaceChildren(body); }
    if (id === 'terminal') terminal(body); else list(body, id, id === 'history' ? 'No history yet' : 'Tap ★ in the browser to save a page');
  }
  if (!isNew || (id !== 'browser' && id !== 'reddit')) return;
  const address = root.querySelector('form.bar input');
  root.addEventListener('submit', e => {
    const url = toUrl(address.value);
    let host; try { host = new URL(url).hostname; } catch { return; }
    if (HEAVY.test(host)) { e.preventDefault(); e.stopPropagation(); visit(url); }
  }, true);
  root.addEventListener('load', e => {
    try { const u = realUrl(e.target.contentWindow.location.href); if (u) add('history', u); } catch {}
  }, true);
  root.querySelector('form.bar').append(el('button', { type: 'button', textContent: '★', ariaLabel: 'Save page', onclick: () => { if (address.value) { add('saved', toUrl(address.value)); toast('Saved'); } } }));
};
const ids = ['history', 'saved', 'terminal'];
pages.push(ids); $('#pages').append(el('div', { className: 'page' }, ...ids.map(icon))); dots();
})();
