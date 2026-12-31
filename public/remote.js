(() => {
const style = el('style', { textContent: `
.remote{color:#fff;flex:1;min-height:0;width:100%;object-fit:contain;background:#000;touch-action:none;cursor:pointer}
.keys{display:flex;gap:4px;padding:6px 8px}.keys input{flex:1;min-width:0}.keys button,.nav button{padding:8px 11px;border-radius:12px;background:var(--card)}
.nav{display:flex;gap:6px;padding:4px 8px;align-items:center}.nav small{flex:1;text-align:right;opacity:.7}
#boot{position:absolute;inset:0;z-index:66;background:#000;display:grid;place-content:center;font-size:64px;color:#fff;transition:opacity .7s cubic-bezier(.4,0,.2,1),transform .7s cubic-bezier(.4,0,.2,1);transform:scale(1)}` });
document.head.append(style);

Object.assign(APPS, { github: ['GitHub', '🐙', '#24292f'] });
const SERVER = ['instagram', 'youtube', 'google', 'github', 'x', 'reddit', 'wikipedia', 'amazon', 'flipkart', 'chatgpt'];
function remote(root, id) {
  const img = el('img', { className: 'remote', alt: 'Starting on server', draggable: false });
  const state = el('small', { textContent: 'Starting server browser…' });
  const act = body => api('/api/remote/act', body).catch(e => toast(e.message));
  const btn = (textContent, onclick) => el('button', { type: 'button', textContent, onclick });
  const input = el('input', { placeholder: 'Tap a field above, type here', autocapitalize: 'off', autocomplete: 'off' });
  const eye = btn('👁', () => input.type = input.type === 'password' ? 'text' : 'password');
  const form = el('form', { className: 'keys' }, input, eye, btn('⌫', () => act({ type: 'key', key: 'Backspace' })), el('button', { textContent: 'Type' }), btn('⏎', () => act({ type: 'key', key: 'Enter' })));
  form.onsubmit = async e => { e.preventDefault(); const text = input.value; input.value = ''; if (text) await act({ type: 'text', text }); };
  let video, start;
  const player = el('iframe', { className: 'remote', hidden: true, allow: 'autoplay; encrypted-media; fullscreen', allowFullscreen: true });
  const play = btn('▶ Sound', () => { const show = player.hidden; player.src = show ? 'https://www.youtube-nocookie.com/embed/' + video + '?playsinline=1&autoplay=1' : 'about:blank'; player.hidden = !show; img.hidden = show; play.textContent = show ? '✕ Close' : '▶ Sound'; });
  play.hidden = true;
  img.onpointerdown = e => { start = { x: e.clientX, y: e.clientY }; img.setPointerCapture(e.pointerId); };
  img.onpointermove = e => {
    if (!start || !img.naturalWidth || Date.now() - (start.sent || 0) < 90) return;
    const dy = start.y - e.clientY, r = img.getBoundingClientRect();
    if (Math.abs(dy) < 24) return;
    act({ type: 'scroll', dy: dy / Math.min(r.width / 360, r.height / 640) });
    start = { x: start.x, y: e.clientY, sent: Date.now(), moved: true };
  };
  img.onpointerup = e => {
    if (!start || !img.naturalWidth) return;
    const r = img.getBoundingClientRect(), k = Math.min(r.width / 360, r.height / 640);
    const dy = start.y - e.clientY, small = !start.moved && Math.abs(dy) < 12 && Math.abs(start.x - e.clientX) < 12;
    start = null;
    if (!small) return act({ type: 'scroll', dy: dy / k });
    const x = (e.clientX - r.left - (r.width - 360 * k) / 2) / (360 * k), y = (e.clientY - r.top - (r.height - 640 * k) / 2) / (640 * k);
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) act({ type: 'tap', x, y });
  };
  root.replaceChildren(el('div', { className: 'nav' }, btn('‹', () => act({ type: 'back' })), btn('⌂', () => act({ type: 'home' })), btn('⟳', () => act({ type: 'reload' })), play, state), img, player, form);
  (async function loop() {
    if (!root.isConnected) return;
    let wait = 30;
    if (!root.classList.contains('closed') && !document.hidden && online) {
      try {
        const r = await fetch('/api/remote/frame?site=' + id, { headers: { 'x-last': img.dataset.tag || '' } });
        if (r.status === 401) lockPhone();
        else if (r.status === 204) wait = 100;
        else if (!r.ok) throw Error((await r.json().catch(() => ({}))).error || 'Server error ' + r.status);
        else {
          video = /[?&]v=([\w-]{11})|shorts\/([\w-]{11})/.exec(r.headers.get('X-Url'))?.slice(1).find(Boolean) || (player.hidden ? null : video);
          play.hidden = !video;
          img.dataset.tag = r.headers.get('X-Frame'); const old = img.src; img.src = URL.createObjectURL(await r.blob()); if (old) URL.revokeObjectURL(old); state.textContent = 'Running on server'; }
      } catch (e) { state.textContent = 'Retrying…'; img.alt = e.message; wait = 3000; }
    }
    setTimeout(loop, wait);
  })();
  return { back: () => { act({ type: 'back' }); return false; }, go: url => act({ type: 'go', url }) };
}

const before = open;
open = (id, from, query) => {
  const isNew = !running.has(id), server = SERVER.includes(id);
  before(id, from, server ? undefined : query);
  const a = running.get(id);
  if (isNew && server) a.api = remote(a.root, id);
  if (server && query) setTimeout(() => a.api.go(query), 1500);
};
$('#pages').addEventListener('click', e => {
  if (e.target.closest('button')?.textContent.includes('GitHub')) { e.stopImmediatePropagation(); e.preventDefault(); open('github'); }
}, true);

// Nothing behind the lock screen is drawn while locked. The real protection is the server check.
document.head.append(el('style', { textContent: '.locked :is(#home,#apps,#recents){visibility:hidden!important}.locked #apps *{visibility:hidden!important}' }));
const lockState = () => $('#screen').classList.toggle('locked', !$('#lock').classList.contains('gone'));
new MutationObserver(lockState).observe($('#lock'), { attributeFilter: ['class'] }); lockState();

// Realism: boot screen and a light vibration on touch.
const boot = el('div', { id: 'boot', textContent: '◉' });
$('#screen').append(boot);
setTimeout(() => { boot.style.opacity = 0; boot.style.transform = 'scale(.92)'; }, 850); setTimeout(() => boot.remove(), 1600);
$('#phone').addEventListener('pointerdown', e => { if (e.target.closest('button')) navigator.vibrate?.(8); });
})();
