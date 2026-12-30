// Instagram runs in a Chromium on THIS server. The phone only gets pictures and sends taps.
const { chromium, devices } = require('playwright-core');
const fs = require('fs'), crypto = require('crypto'), disk = require('./disk');
const STATE = disk.DATA + '/state.json';
const ALLOWED = /(^|\.)(instagram\.com|facebook\.com|youtube\.com|youtu\.be|google\.com|google\.co\.in|github\.com|x\.com|twitter\.com|reddit\.com|wikipedia\.org|amazon\.in|flipkart\.com|chatgpt\.com)$/;
const HOMES = { instagram: 'https://www.instagram.com/', youtube: 'https://m.youtube.com/', google: 'https://www.google.com/', github: 'https://github.com/',
  x: 'https://x.com/', reddit: 'https://www.reddit.com/', wikipedia: 'https://www.wikipedia.org/', amazon: 'https://www.amazon.in/', flipkart: 'https://www.flipkart.com/', chatgpt: 'https://chatgpt.com/' };
let site = 'instagram';
const allowed = u => { try { const x = new URL(u); return x.protocol === 'https:' && ALLOWED.test(x.hostname); } catch { return false; } };
let starting, saved, idle;

async function start() {
  await disk.loaded;
  if (!saved) try { saved = JSON.parse(fs.readFileSync(STATE)); } catch {}
  const browser = await chromium.launch({ timeout: 120000, args: ['--disable-dev-shm-usage', '--no-sandbox', '--disable-gpu', '--renderer-process-limit=1', '--no-zygote', '--disable-features=IsolateOrigins,site-per-process,Translate,BackForwardCache', '--disable-site-isolation-trials', '--disable-extensions', '--disable-background-networking', '--disk-cache-size=16777216', '--js-flags=--max-old-space-size=256'] });
  const { userAgent } = devices['Pixel 7'];
  const context = await browser.newContext({ userAgent, viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true,
    locale: 'en-IN', timezoneId: 'Asia/Kolkata', storageState: saved, serviceWorkers: 'block' });
  await context.route('**/*', r => {
    const q = r.request();
    if (['media', 'font'].includes(q.resourceType()) || (q.isNavigationRequest() && !allowed(q.url()))) return r.abort();
    r.continue();
  });
  const page = await context.newPage();
  context.on('page', async p => { if (p === page) return; await p.waitForLoadState().catch(() => {}); const u = p.url(); await p.close(); if (allowed(u)) page.goto(u).catch(() => {}); });
  browser.on('disconnected', () => starting = null);
  page.on('crash', () => { console.error('Page crashed, restarting'); starting = null; browser.close().catch(() => {}); });
  // Chromium pushes a picture only when the screen changes: smoother and lighter than screenshots.
  const view = { img: null, id: 0, wake: [] };
  const cdp = await context.newCDPSession(page);
  cdp.on('Page.screencastFrame', f => {
    view.img = Buffer.from(f.data, 'base64'); view.id++;
    view.wake.splice(0).forEach(done => done());
    setTimeout(() => cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}), 60);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 50, maxWidth: 360, maxHeight: 640 });
  // Keep logins after a crash, and reload before the server runs out of memory.
  let reloaded = 0, ticks = 0;
  const guard = setInterval(async () => {
    if (++ticks % 12 === 0) {
      saved = await context.storageState().catch(() => saved);
      if (saved) fs.writeFileSync(STATE, JSON.stringify(saved));
    }
    if (memory() > 460 && Date.now() - reloaded > 90000) { reloaded = Date.now(); page.reload().catch(() => {}); }
  }, 5000);
  browser.on('disconnected', () => clearInterval(guard));
  page.goto(HOMES[site]).catch(() => {});
  return { browser, context, page, view };
}
function memory() {
  try {
    const read = n => fs.readFileSync('/sys/fs/cgroup/' + n, 'utf8');
    return (+read('memory.current') - +(/^inactive_file (\d+)/m.exec(read('memory.stat'))?.[1] || 0)) / 1048576;
  } catch { return 0; }
}
const get = () => starting ||= start().catch(e => { starting = null; throw e; });
async function stop() {
  const s = starting; starting = null;
  if (!s) return;
  const { browser, context } = await s;
  saved = await context.storageState().catch(() => saved);
  await browser.close();
  if (saved) { fs.writeFileSync(STATE, JSON.stringify(saved)); disk.save(); }
}
function touch() { clearTimeout(idle); idle = setTimeout(() => stop().catch(() => {}), 3e5); idle.unref(); }

module.exports = function (app, lock, json) {
  const run = fn => async (req, res) => {
    try { touch(); await fn(await get(), req, res); }
    catch (e) {
      console.error(e.message);
      const error = /Executable doesn't exist|missing dependencies/i.test(e.message) ? 'Chromium is not installed. The Render service must use the Docker runtime.'
        : /closed|crash/i.test(e.message) ? 'Server browser crashed, most likely out of memory. Use a bigger plan.'
        : e.message.split('\n')[0].slice(0, 200);
      res.status(502).json({ error });
    }
  };
  app.get('/api/remote/frame', lock, run(async ({ page, view }, req, res) => {
    const want = req.url.split('site=')[1];
    if (HOMES[want] && want !== site) { site = want; page.goto(HOMES[site]).catch(() => {}); }
    // Wait for the next new picture instead of asking again and again.
    if (req.get('x-last') === String(view.id)) await new Promise(done => { view.wake.push(done); setTimeout(done, 1500); });
    res.set({ 'X-Url': encodeURI(page.url()).slice(0, 500), 'X-Frame': String(view.id), 'Cache-Control': 'no-store' });
    if (!view.img || req.get('x-last') === String(view.id)) return res.status(204).end();
    res.type('jpeg').send(view.img);
  }));
  app.post('/api/remote/act', lock, json, run(async ({ page }, req, res) => {
    const { type, x, y, dy, text, key, url } = req.body || {};
    const unit = n => Math.min(1, Math.max(0, Number(n) || 0));
    if (type === 'tap') await page.touchscreen.tap(unit(x) * 360, unit(y) * 640);
    else if (type === 'scroll') { await page.mouse.move(180, 320); await page.mouse.wheel(0, Math.max(-1500, Math.min(1500, Number(dy) || 0))); }
    else if (type === 'text') await page.keyboard.insertText(String(text).slice(0, 500));
    else if (type === 'key' && ['Enter', 'Backspace', 'Tab'].includes(key)) await page.keyboard.press(key);
    else if (type === 'back') await page.goBack({ timeout: 10000 }).catch(() => {});
    else if (type === 'reload') page.reload().catch(() => {});
    else if (type === 'home') page.goto(HOMES[site]).catch(() => {});
    else if (type === 'go' && allowed(url)) page.goto(url).catch(() => {});
    res.json({ ok: true });
  }));
  return async () => { await stop().catch(() => {}); saved = undefined; fs.rmSync(STATE, { force: true }); await disk.save(); };
};
