(() => {
const screen = $('#screen');
const btn = (textContent, onclick) => el('button', { textContent, onclick });
const paint = src => { screen.style.background = src ? `center/cover url("${src}")` : ''; };
paint(store.get('photoWall', ''));
const baseWall = nextWall;
nextWall = () => { try { localStorage.removeItem('photoWall'); } catch {} paint(''); baseWall(); };
$('#wall').onclick = nextWall;

const dbp = new Promise((ok, no) => { const r = indexedDB.open('phone', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos', { autoIncrement: true }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, fn) => { const db = await dbp; return new Promise((ok, no) => { const t = db.transaction('photos', mode), r = fn(t.objectStore('photos')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
const shrink = async (file, max) => {
  const img = await createImageBitmap(file), k = Math.min(1, max / Math.max(img.width, img.height));
  const c = el('canvas', { width: img.width * k, height: img.height * k });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img.close();
  return c.toDataURL('image/jpeg', .82);
};
const picker = (label, done, camera) => {
  const i = el('input', { type: 'file', accept: 'image/*', hidden: true, multiple: !camera });
  if (camera) i.setAttribute('capture', 'environment');
  i.onchange = async () => { try { for (const f of i.files) await done(f); } catch { toast('Could not save that photo'); } i.value = ''; };
  return el('div', {}, btn(label, () => i.click()), i);
};
const setWall = src => { paint(src); store.set('photoWall', src); toast('Wallpaper set'); };

function gallery(body) {
  const grid = el('div'); grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:4px';
  const add = async f => { const src = await shrink(f, 1600); await tx('readwrite', s => s.add(src)); await draw(); };
  async function draw() {
    const keys = await tx('readonly', s => s.getAllKeys()), all = await tx('readonly', s => s.getAll());
    grid.replaceChildren(...all.map((src, n) => {
      const img = el('img', { src, alt: 'Photo ' + (n + 1) }); img.style.cssText = 'width:100%;aspect-ratio:1;object-fit:cover';
      img.onclick = () => {
        const big = el('img', { src, alt: 'Selected photo' }); big.style.width = '100%';
        grid.replaceChildren(el('div', {}, big, btn('Set as wallpaper', () => setWall(src)), btn('Delete', async () => { await tx('readwrite', s => s.delete(keys[n])); draw(); }), btn('All photos', draw)));
        grid.style.display = 'block';
      };
      return img;
    }));
    grid.style.display = 'grid';
    if (!all.length) grid.append(el('p', { textContent: 'No photos yet' }));
  }
  body.append(picker('Add photos', add), picker('Take photo', add, true), grid);
  draw().catch(() => toast('Gallery storage is blocked'));
}
function calculator(body) {
  let a = null, op = null, cur = '0', fresh = true;
  const out = el('h1', { textContent: '0' }); out.style.cssText = 'text-align:right;font-size:44px;overflow:hidden';
  const pad = el('div'); pad.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:8px';
  const solve = () => { const b = +cur; return { '+': a + b, '−': a - b, '×': a * b, '÷': b ? a / b : NaN }[op]; };
  const press = k => {
    if (/[\d.]/.test(k)) { if (fresh) { cur = k === '.' ? '0.' : k; fresh = false; } else if (k !== '.' || !cur.includes('.')) cur += k; }
    else if (k === 'C') { a = op = null; cur = '0'; fresh = true; }
    else { if (op && !fresh) cur = String(+solve().toFixed(10)); else if (op && k === '=') cur = String(+solve().toFixed(10)); a = +cur; op = k === '=' ? null : k; fresh = true; }
    out.textContent = cur === 'NaN' ? 'Error' : cur;
  };
  pad.append(...'789÷456×123−0.=+C'.split('').map(k => btn(k, () => press(k))));
  body.append(out, pad);
}
function clock(body) {
  let start = 0, total = 0, timer;
  const out = el('h1', { textContent: '0.0 s' });
  const show = () => out.textContent = ((total + (start ? Date.now() - start : 0)) / 1000).toFixed(1) + ' s';
  body.append(out, btn('Start or stop', () => { if (start) { total += Date.now() - start; start = 0; clearInterval(timer); } else { start = Date.now(); timer = setInterval(() => out.isConnected ? show() : clearInterval(timer), 100); } show(); }), btn('Reset', () => { total = 0; if (start) start = Date.now(); show(); }));
}

const EXTRA = { gallery, calculator, clock };
Object.assign(APPS, { gallery: ['Gallery', '🖼️', '#7a4fd0'], calculator: ['Calculator', '🧮', '#444c5c'], clock: ['Clock', '⏱️', '#111'] });
const baseOpen = open;
open = (id, from, query) => {
  const isNew = !running.has(id);
  baseOpen(id, from, query);
  const root = running.get(id).root;
  if (isNew && EXTRA[id]) { const body = el('div', { className: 'body' }); root.replaceChildren(body); EXTRA[id](body); }
  if (isNew && id === 'settings') {
    const body = root.querySelector('.body');
    body.append(picker('Choose wallpaper photo', async f => setWall(await shrink(f, 1200))));
    [...body.querySelectorAll('button')].find(b => b.textContent === 'Change PIN')?.addEventListener('click', () => localStorage.removeItem('pinhash'));
  }
};
const page = el('div', { className: 'page' }, ...Object.keys(EXTRA).map(icon));
pages.push(Object.keys(EXTRA)); $('#pages').append(page); dots();

// Offline unlock: keeps a hash of the last PIN the server accepted.
const hash = async p => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cp:' + p)))].join('.');
let tries = 0, wait = 0;
key = async k => {
  if (pin.length >= 4 && k !== '⌫') return;
  pin = k === '⌫' ? pin.slice(0, -1) : pin + k; pips();
  if (pin.length < 4) return;
  const entered = pin;
  try { await api('/api/unlock', { pin: entered }); store.set('pinhash', await hash(entered)); unlock(); }
  catch (e) {
    if (!(e instanceof TypeError)) toast(e.message);
    else if (Date.now() < wait) toast('Wait 30 seconds');
    else if (await hash(entered) === store.get('pinhash', '')) { tries = 0; unlock(); toast('Offline mode'); }
    else { if (++tries >= 5) { tries = 0; wait = Date.now() + 30000; } toast('Wrong PIN'); }
  }
  pin = ''; pips();
};
tryUnlock = async () => {
  try { if ((await api('/api/session')).ok) return unlock(); } catch {}
  $('#pad').hidden = false; $('#msg').hidden = true;
};
$('#msg').onclick = tryUnlock;
navigator.serviceWorker?.register('/sw.js');
})();
