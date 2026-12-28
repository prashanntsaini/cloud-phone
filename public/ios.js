(() => {
const hello = el('strong'), info = el('span');
const widget = el('div', { className: 'widget' }, hello, info);
$('.page').prepend(widget);
const update = () => {
  const d = new Date(), h = d.getHours();
  hello.textContent = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  info.textContent = d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) + (navigator.onLine ? '' : ', offline');
};
update(); setInterval(update, 30000); addEventListener('online', update); addEventListener('offline', update);

const SITES = [['Gmail','mail.google.com','✉️'],['Maps','maps.google.com','🗺️'],['WhatsApp','web.whatsapp.com','💬'],['Telegram','web.telegram.org','✈️'],
  ['Amazon','www.amazon.in','🛒'],['Flipkart','www.flipkart.com','🛍️'],['News','news.google.com','📰'],['Cricket','www.cricbuzz.com','🏏'],
  ['ChatGPT','chatgpt.com','🤖'],['Claude','claude.ai','✳️'],['Wikipedia','www.wikipedia.org','📚'],['GitHub','github.com','🐙']];
const tiles = SITES.map(([name, host, glyph]) => {
  const a = el('a', { className: 'icon', href: 'https://' + host, target: '_blank', rel: 'noopener' }, el('b', { textContent: glyph }), el('span', { textContent: name }));
  a.style.textDecoration = 'none'; a.firstChild.style.background = '#ffffff30';
  return a;
});
const page = el('div', { className: 'page' }, ...tiles);
pages.push(SITES); $('#pages').append(page); dots();

const PERMS = {
  Camera: () => navigator.mediaDevices.getUserMedia({ video: true }).then(s => s.getTracks().forEach(t => t.stop())),
  Microphone: () => navigator.mediaDevices.getUserMedia({ audio: true }).then(s => s.getTracks().forEach(t => t.stop())),
  Location: () => new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { timeout: 15000 })),
  Notifications: async () => { if (await Notification.requestPermission() !== 'granted') throw Error(); }
};
const before = open;
open = (id, from, query) => {
  const isNew = !running.has(id);
  before(id, from, query);
  if (!isNew || id !== 'settings') return;
  const body = running.get(id).root.querySelector('.body');
  body.append(el('h3', { textContent: 'Permissions' }), ...Object.entries(PERMS).map(([name, ask]) => {
    const b = el('button', { textContent: 'Allow ' + name.toLowerCase() });
    b.onclick = () => ask().then(() => b.textContent = name + ': Allowed', () => b.textContent = name + ': Not allowed');
    return b;
  }));
};
})();
