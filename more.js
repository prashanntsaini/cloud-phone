(() => {
const read = () => { try { return JSON.parse(store.get('prefs', '{}')); } catch { return {}; } };
const P = Object.assign({ custom: false, level: 76, charging: false, size: 100, name: 'iPhone 20', bright: 100 }, read());
const save = () => store.set('prefs', JSON.stringify(P));
const real = $('#bat'), shown = el('span');
real.after(shown);
function apply() {
  real.hidden = P.custom; shown.hidden = !P.custom;
  shown.textContent = P.level + '%' + (P.charging ? ' ⚡' : '');
  $('#apps').style.zoom = P.size / 100;
  $('#dim').style.opacity = (100 - P.bright) / 100;
  $('#bright').value = P.bright;
}
$('#bright').addEventListener('input', e => { P.bright = +e.target.value; save(); });

function build(body) {
  const title = t => el('h3', { textContent: t });
  const button = (text, fn) => el('button', { textContent: text, onclick: fn });
  const toggle = (label, get, set) => {
    const b = button('', () => { set(!get()); save(); apply(); draw(); });
    const draw = () => b.textContent = label + ': ' + (get() ? 'On' : 'Off');
    draw(); return b;
  };
  const slider = (label, key, min, max) => {
    const out = el('span', { textContent: `${label}: ${P[key]}%` });
    const input = el('input', { type: 'range', min, max, value: P[key] });
    input.oninput = () => { P[key] = +input.value; out.textContent = `${label}: ${P[key]}%`; save(); apply(); };
    return el('label', {}, out, input);
  };
  const name = el('input', { value: P.name, ariaLabel: 'Phone name' });
  name.oninput = () => { P.name = name.value; save(); };
  const old = [...body.children];
  body.replaceChildren(
    title('Battery'),
    toggle('Set battery myself', () => P.custom, v => P.custom = v),
    slider('Battery level', 'level', 1, 100),
    toggle('Charger plugged in', () => P.charging, v => P.charging = v),
    title('Display and sound'),
    slider('Brightness', 'bright', 30, 100),
    slider('App text size', 'size', 90, 130),
    button('Dark or light mode', () => $('#theme').click()),
    button('Volume up', () => $('.up').click()),
    button('Volume down', () => $('.down').click()),
    title('Network'),
    button('Wi-Fi on or off', () => $('#wifi').click()),
    title('About phone'), name,
    el('p', { textContent: 'Model  iPhone 20' }),
    el('p', { textContent: 'Model Name  iPhone 20' }),
    el('p', { textContent: 'iOS Version  26.1' }),
    (() => {
      let taps = 0, timer;
      const ver = el('p', { textContent: 'Build  26A331', style: 'cursor:pointer;user-select:none' });
      ver.onclick = () => {
        clearTimeout(timer);
        taps++;
        if (taps >= 7) {
          taps = 0;
          document.body.classList.add('ios-secret');
          setTimeout(() => document.body.classList.remove('ios-secret'), 4200);
          toast('iPhone 20');
        } else {
          timer = setTimeout(() => { taps = 0; }, 1400);
        }
      };
      return ver;
    })(),
    el('p', { textContent: `Screen  ${screen.width} × ${screen.height}` }),
    title('Security, wallpaper and server'), ...old);
  body.querySelectorAll(':scope > *').forEach(n => n.style.flexShrink = 0);
}
const before = open;
open = (id, from, query) => {
  const isNew = !running.has(id);
  before(id, from, query);
  if (isNew && id === 'settings') build(running.get(id).root.querySelector('.body'));
};
apply();
})();
