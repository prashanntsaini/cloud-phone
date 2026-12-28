(() => {
const style = el('style', { textContent: `
.remote{color:#fff;flex:1;min-height:0;width:100%;object-fit:contain;background:#000;touch-action:none;cursor:pointer}
.keys{display:flex;gap:4px;padding:6px 8px}.keys input{flex:1;min-width:0}.keys button,.nav button{padding:8px 11px;border-radius:12px;background:var(--card)}
.nav{display:flex;gap:6px;padding:4px 8px;align-items:center}.nav small{flex:1;text-align:right;opacity:.7}
#boot{position:absolute;inset:0;z-index:66;background:#000;display:grid;place-content:center;font-size:56px;transition:opacity .5s}` });
document.head.append(style);

function instagram(root) {
  const img = el('img', { className: 'remote', alt: 'Instagram running on server', draggable: false });
  const state = el('small', { textContent: 'Starting server browser…' });
  const act = body => api('/api/remote/act', body).catch(e => toast(e.message));
  const btn = (textContent, onclick) => el('button', { type: 'button', textContent, onclick });
  const input = el('input', { placeholder: 'Tap a field above, type here', autocapitalize: 'off', autocomplete: 'off' });
  const eye = btn('👁', () => input.type = input.type === 'password' ? 'text' : 'password');
  const form = el('form', { className: 'keys' }, input, eye, btn('⌫', () => act({ type: 'key', key: 'Backspace' })), el('button', { textContent: 'Type' }), btn('⏎', () => act({ type: 'key', key: 'Enter' })));
  form.onsubmit = async e => { e.preventDefault(); const text = input.value; input.value = ''; if (text) await act({ type: 'text', text }); };
  let start;
  img.onpointerdown = e => { start = { x: e.clientX, y: e.clientY }; img.setPointerCapture(e.pointerId); };
  img.onpointerup = e => {
    if (!start || !img.naturalWidth) return;
    const r = img.getBoundingClientRect(), k = Math.min(r.width / 360, r.height / 640);
    const dy = start.y - e.clientY, small = Math.abs(dy) < 12 && Math.abs(start.x - e.clientX) < 12;
    start = null;
    if (!small) return act({ type: 'scroll', dy: dy / k });
    const x = (e.clientX - r.left - (r.width - 360 * k) / 2) / (360 * k), y = (e.clientY - r.top - (r.height - 640 * k) / 2) / (640 * k);
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) act({ type: 'tap', x, y });
  };
  root.replaceChildren(el('div', { className: 'nav' }, btn('‹', () => act({ type: 'back' })), btn('⌂', () => act({ type: 'home' })), btn('⟳', () => act({ type: 'reload' })), state), img, form);
  (async function loop() {
    if (!root.isConnected) return;
    let wait = 600;
    if (!root.classList.contains('closed') && !document.hidden && online) {
      try {
        const r = await fetch('/api/remote/frame');
        if (r.status === 401) lockPhone();
        else if (!r.ok) throw Error((await r.json().catch(() => ({}))).error || 'Server error ' + r.status);
        else { const old = img.src; img.src = URL.createObjectURL(await r.blob()); if (old) URL.revokeObjectURL(old); state.textContent = 'Running on server'; }
      } catch (e) { state.textContent = 'Retrying…'; img.alt = e.message; wait = 3000; }
    }
    setTimeout(loop, wait);
  })();
  return { back: () => { act({ type: 'back' }); return false; }, go: url => act({ type: 'go', url }) };
}

const before = open;
open = (id, from, query) => {
  const isNew = !running.has(id);
  before(id, from, id === 'instagram' ? undefined : query);
  const a = running.get(id);
  if (isNew && id === 'instagram') a.api = instagram(a.root);
  if (id === 'instagram' && query) a.api.go(query);
};

// Realism: boot screen and a light vibration on touch.
const boot = el('div', { id: 'boot', textContent: '◉' });
$('#screen').append(boot);
setTimeout(() => boot.style.opacity = 0, 900); setTimeout(() => boot.remove(), 1500);
$('#phone').addEventListener('pointerdown', e => { if (e.target.closest('button')) navigator.vibrate?.(8); });
})();
