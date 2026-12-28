// Instagram runs in a Chromium on THIS server. The phone only gets pictures and sends taps.
const { chromium, devices } = require('playwright-core');
const ALLOWED = /(^|\.)(instagram\.com|facebook\.com|youtube\.com|youtu\.be|google\.com|google\.co\.in|github\.com)$/;
const HOMES = { instagram: 'https://www.instagram.com/', youtube: 'https://m.youtube.com/', google: 'https://www.google.com/', github: 'https://github.com/' };
let site = 'instagram';
const allowed = u => { try { const x = new URL(u); return x.protocol === 'https:' && ALLOWED.test(x.hostname); } catch { return false; } };
let starting, saved, idle;

async function start() {
  const browser = await chromium.launch({ timeout: 120000, args: ['--disable-dev-shm-usage', '--no-sandbox', '--disable-gpu', '--js-flags=--max-old-space-size=192'] });
  const { userAgent } = devices['Pixel 7'];
  const context = await browser.newContext({ userAgent, viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true,
    locale: 'en-IN', timezoneId: 'Asia/Kolkata', storageState: saved, serviceWorkers: 'block' });
  await context.route('**/*', r => {
    const q = r.request();
    if (q.resourceType() === 'media' || (q.isNavigationRequest() && !allowed(q.url()))) return r.abort();
    r.continue();
  });
  const page = await context.newPage();
  context.on('page', async p => { if (p === page) return; await p.waitForLoadState().catch(() => {}); const u = p.url(); await p.close(); if (allowed(u)) page.goto(u).catch(() => {}); });
  browser.on('disconnected', () => starting = null);
  page.on('crash', () => browser.close());
  page.goto(HOMES[site]).catch(() => {});
  return { browser, context, page };
}
const get = () => starting ||= start().catch(e => { starting = null; throw e; });
async function stop() {
  const s = starting; starting = null;
  if (!s) return;
  const { browser, context } = await s;
  saved = await context.storageState().catch(() => saved);
  await browser.close();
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
  app.get('/api/remote/frame', lock, run(async ({ page }, req, res) => {
    const want = req.url.split('site=')[1];
    if (HOMES[want] && want !== site) { site = want; page.goto(HOMES[site]).catch(() => {}); }
    const img = await page.screenshot({ type: 'jpeg', quality: 55, timeout: 45000 });
    res.set('X-Url', encodeURI(page.url()).slice(0, 500)).set('Cache-Control', 'no-store').type('jpeg').send(img);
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
  return async () => { await stop().catch(() => {}); saved = undefined; };
};
