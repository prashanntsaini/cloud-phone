(() => {
const svg = (d, bg) => ({ bg, html: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>` });
const site = host => ({ bg: '#fff', html: `<img alt="" src="https://www.google.com/s2/favicons?domain=${host}&sz=128">` });
const ICONS = {
  youtube: site('youtube.com'), instagram: site('instagram.com'), x: site('x.com'), reddit: site('reddit.com'), google: site('google.com'), github: site('github.com'),
  wikipedia: site('wikipedia.org'), amazon: site('amazon.in'), flipkart: site('flipkart.com'), chatgpt: site('chatgpt.com'),
  browser: svg('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>', 'linear-gradient(#3aa0ff,#1457d9)'),
  calculator: svg('<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>', '#2b2f36'),
  terminal: svg('<path d="M5 8l4 4-4 4M12 16h7"/>', '#0c0f14'),
  notes: svg('<path d="M7 4h10v16H7zM10 9h4M10 13h4"/>', 'linear-gradient(#ffd35a,#e99b12)'),
  settings: svg('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7" stroke-dasharray="3 2.5" stroke-width="3"/>', 'linear-gradient(#8d95a5,#4a5263)'),
  gallery: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 17l5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="9.5" r="1"/>', 'linear-gradient(#a57bf0,#6236c4)'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', '#111'),
  history: svg('<path d="M4 12a8 8 0 1 0 3-6L4 8M4 4v4h4M12 8v4l3 2"/>', '#3b6ea8'),
  saved: svg('<path d="M6 4h12v16l-6-4-6 4z"/>', '#b7791f'),
  igpost: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>', 'linear-gradient(45deg,#f9a13a,#d62976,#5b51d8)')
};
for (const [id, name] of [['wikipedia', 'Wikipedia'], ['amazon', 'Amazon'], ['flipkart', 'Flipkart'], ['chatgpt', 'ChatGPT']]) APPS[id] = [name, name[0], '#fff'];
const make = (id, label = true) => {
  const b = el('button', { className: 'icon', ariaLabel: APPS[id][0] }, el('b', { innerHTML: ICONS[id].html }));
  b.firstChild.style.background = ICONS[id].bg;
  if (label) b.append(el('span', { textContent: APPS[id][0] }));
  b.onclick = () => open(id, b); return b;
};
const widget = $('.widget'), dock = ['browser', 'youtube', 'instagram', 'terminal'];
$('#pages').replaceChildren(el('div', { className: 'page' }, widget, ...Object.keys(ICONS).filter(id => !dock.includes(id)).map(id => make(id))));
$('#dock').replaceChildren(...dock.map(id => make(id, false)));
pages.length = 1; $('#dots').hidden = true;

function calc(root) {
  let exp = '', done = false;
  const top = el('small'), out = el('output', { textContent: '0' });
  const value = s => {
    const t = s.replace(/[+−×÷.]$/, '').match(/^−?[\d.]+%?|[+−×÷]|−?[\d.]+%?/g) || ['0'];
    const num = x => parseFloat(x.replace('−', '-')) / (x.endsWith('%') ? 100 : 1);
    const sum = [num(t[0])];
    for (let i = 1; i < t.length; i += 2) {
      const n = num(t[i + 1]), op = t[i];
      if (op === '×') sum.push(sum.pop() * n); else if (op === '÷') sum.push(sum.pop() / n); else sum.push(op === '−' ? -n : n);
    }
    const v = sum.reduce((a, b) => a + b);
    return Number.isFinite(v) ? String(+v.toPrecision(12)).replace('-', '−') : 'Error';
  };
  const press = k => {
    if (done && /[\d.]/.test(k)) exp = '';
    if (done) top.textContent = '';
    done = false;
    const last = exp.split(/(?<=[\d.%])[+−×÷]|[+×÷]/).pop();
    if (k === 'AC') { exp = ''; top.textContent = ''; }
    else if (k === '⌫') exp = exp.slice(0, -1);
    else if (k === '=') { if (!exp) return; top.textContent = exp; const v = value(exp); out.textContent = v; exp = v === 'Error' ? '' : v; done = true; return; }
    else if (/[+−×÷]/.test(k)) { if (exp) exp = exp.replace(/[+−×÷.]$/, '') + k; else if (k === '−') exp = k; }
    else if (k === '%') { if (/[\d]$/.test(exp)) exp += k; }
    else if (k === '.') { if (!last.includes('.') && !last.endsWith('%')) exp += /\d$/.test(exp) ? '.' : '0.'; }
    else if (!exp.endsWith('%') && exp.length < 40) exp += k;
    out.textContent = exp || '0';
  };
  const keys = 'AC ⌫ % ÷ 7 8 9 × 4 5 6 − 1 2 3 + 0 . ='.split(' ').map(k => el('button', { textContent: k, className: /[÷×−+=]/.test(k) ? 'op' : /AC|⌫|%/.test(k) ? 'fn' : k === '0' ? 'zero' : '', onclick: () => press(k) }));
  root.replaceChildren(el('div', { className: 'calc' }, el('div', { className: 'screen' }, top, out), el('div', { className: 'pad' }, ...keys)));
}

function term(root) {
  let pass = '';
  const out = el('pre', { textContent: 'Enter your terminal password.\n' });
  const input = el('input', { type: 'password', autocapitalize: 'off', autocomplete: 'off', spellcheck: false, ariaLabel: 'Command' });
  const print = t => { out.textContent = (out.textContent + t + '\n').slice(-40000); out.scrollTop = out.scrollHeight; };
  const form = el('form', {}, el('span', { textContent: '$' }), input);
  form.onsubmit = async e => {
    e.preventDefault();
    const cmd = input.value; input.value = '';
    if (!cmd) return;
    if (cmd === 'clear') return out.textContent = '';
    const first = !pass;
    if (first) pass = cmd; else print('$ ' + cmd);
    try {
      const r = await fetch('/api/term', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-term': encodeURIComponent(pass) }, body: JSON.stringify({ cmd: first ? 'disk' : cmd }) });
      if (r.status === 401) return lockPhone();
      const d = await r.json();
      if (d.error) { pass = ''; return print(d.error); }
      if (first) { input.type = 'text'; print('Ready. Try: ls, python3, pip install, npm i -g, apt-get update, save'); }
      print(d.out);
    } catch { print('Server not reachable'); }
  };
  root.replaceChildren(el('div', { className: 'term' }, out, form));
}

const before = open;
open = (id, from, query) => {
  const isNew = !running.has(id);
  before(id, from, query);
  if (isNew && id === 'calculator') calc(running.get(id).root);
  if (isNew && id === 'terminal') term(running.get(id).root);
};
})();
