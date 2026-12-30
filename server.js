const express = require('express');
const http = require('http'), https = require('https'), dns = require('dns'), net = require('net');
const zlib = require('zlib'), crypto = require('crypto'), path = require('path');
const { pipeline } = require('stream');

let PIN = process.env.ACCESS_PIN;
if (!/^\d{4}$/.test(PIN || '')) { console.error('Set ACCESS_PIN to 4 digits'); process.exit(1); }
const SECRET = crypto.randomBytes(32);
let epoch = 0, fails = 0, lockedUntil = 0;
const WAITS = [10, 15, 60, 120, 300, 600, 900, 3600];
const UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('hex');
function authed(req) {
  const m = /(?:^|;\s*)cp=(\d+)\.(\d+)\.([a-f0-9]{64})/.exec(req.headers.cookie || '');
  return !!m && +m[1] > Date.now() && +m[2] === epoch &&
    crypto.timingSafeEqual(Buffer.from(m[3]), Buffer.from(sign(m[1] + '.' + m[2])));
}
function setSession(req, res) {
  const v = (Date.now() + 12 * 36e5) + '.' + epoch;
  res.cookie('cp', v + '.' + sign(v), { httpOnly: true, sameSite: 'strict', secure: req.secure, maxAge: 12 * 36e5 });
}
const lock = (req, res, next) => authed(req) ? next() : res.status(401).send('Phone is locked');
function checkPin(pin) {
  const left = Math.ceil((lockedUntil - Date.now()) / 1000);
  if (left > 0) return `Wait ${left} s`;
  if (pin === PIN) { fails = 0; return null; }
  if (++fails < 3) return 'Wrong PIN';
  const wait = WAITS[Math.min(fails - 3, WAITS.length - 1)];
  lockedUntil = Date.now() + wait * 1000;
  return `Wrong PIN. Wait ${wait} s`;
}

app.get('/healthz', (q, r) => r.send('ok'));
app.use(express.static(path.join(__dirname, 'public')));
const json = express.json({ limit: '2kb' });
app.post('/api/unlock', json, (req, res) => {
  const error = checkPin(String(req.body?.pin));
  if (error) return res.status(401).json({ error });
  setSession(req, res); res.json({ ok: true });
});
app.get('/api/session', (req, res) => res.json({ ok: authed(req) }));
app.post('/api/pin', lock, json, (req, res) => {
  const error = checkPin(String(req.body?.current));
  if (error) return res.status(400).json({ error });
  if (!/^\d{4}$/.test(req.body.next)) return res.status(400).json({ error: 'New PIN must be 4 digits' });
  PIN = req.body.next; epoch++; setSession(req, res); res.json({ ok: true });
});
// Whole container (Node + Chromium), not only Node.
function used() {
  try { return Math.round(require('fs').readFileSync('/sys/fs/cgroup/memory.current', 'utf8') / 1048576); }
  catch { return Math.round(process.memoryUsage().rss / 1048576); }
}
process.once('SIGTERM', () => require('./disk').save().finally(() => process.exit(0)));
app.get('/api/status', lock, (req, res) => res.json({
  rss: used(), limit: 512, uptime: Math.round(process.uptime())
}));
const clearRemote = require('./remote')(app, lock, json);
require('./term')(app, lock, express.json({ limit: '8kb' }));
require('./igpost')(app, lock, express.json({ limit: '16kb' }));
app.post('/api/clear-cookies', lock, async (q, r) => { jar.clear(); await clearRemote(); r.json({ ok: true }); });

// Server-side cookie jar: site cookies never reach your browser. Cleared on restart.
const jar = new Map();
const cookieFor = host => [...jar.values()]
  .filter(c => c.exact ? host === c.domain : host === c.domain || host.endsWith('.' + c.domain))
  .map(c => c.pair).join('; ');
function storeCookies(host, list = []) {
  for (const line of list) {
    const [pair, ...attrs] = line.split(';').map(s => s.trim());
    let domain = host, exact = true, dead = false;
    for (const a of attrs) {
      const [k, v = ''] = a.split('=');
      const key = k.toLowerCase(), d = v.replace(/^\./, '').toLowerCase();
      if (key === 'domain' && d.includes('.') && (host === d || host.endsWith('.' + d))) { domain = d; exact = false; }
      if ((key === 'max-age' && +v <= 0) || (key === 'expires' && Date.parse(v) < Date.now())) dead = true;
    }
    const id = domain + '|' + pair.split('=')[0];
    jar.delete(id);
    if (!dead && pair.length < 4096) jar.set(id, { pair, domain, exact });
    if (jar.size > 400) jar.delete(jar.keys().next().value);
  }
}

// Block private and internal addresses, checked at connect time.
const blocked = new net.BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) blocked.addSubnet(ip, bits);
const unsafe = ip => net.isIPv4(ip) ? blocked.check(ip) : !/^[23]/.test(ip);
function safeLookup(host, opts, cb) {
  dns.lookup(host, { all: true }, (err, list) => {
    if (err) return cb(err);
    if (list.some(a => unsafe(a.address))) return cb(new Error('Private address blocked'));
    opts.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
  });
}

const prox = u => '/proxy?url=' + encodeURIComponent(u);
const abs = (v, base) => {
  try { const u = new URL(v.replace(/&amp;/g, '&').trim(), base); return /^https?:$/.test(u.protocol) ? u.href : null; }
  catch { return null; }
};
const rw = (v, base) => { const u = v.startsWith('#') ? null : abs(v, base); return u ? prox(u) : v; };
const rwCss = (css, base) => css
  .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, v) => v.startsWith('data:') ? m : `url("${rw(v, base)}")`)
  .replace(/@import\s+(['"])([^'"]+)\1/gi, (m, q, v) => `@import "${rw(v, base)}"`);
const attr = (tag, name) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)?.slice(1).find(x => x !== undefined);
const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function rwHtml(html, pageUrl) {
  const b = /<base\b[^>]*>/i.exec(html);
  const base = (b && abs(attr(b[0], 'href') || '', pageUrl)) || pageUrl;
  return html
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<base\b[^>]*>|<meta[^>]+http-equiv\s*=\s*["']?(content-security-policy|refresh)[^>]*>/gi, '')
    .replace(/\s(integrity|target|nonce|crossorigin)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/<form\b[^>]*>/gi, tag => {
      const to = abs(attr(tag, 'action') || pageUrl, base) || pageUrl;
      const rest = tag.slice(5, -1).replace(/\saction\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, '');
      return /post/i.test(attr(tag, 'method') || '')
        ? `<form${rest} action="${prox(to)}">`
        : `<form${rest} action="/proxy"><input type="hidden" name="__u" value="${esc(to)}">`;
    })
    .replace(/(<(?!form)[a-z][^>]*?\s(?:href|src|poster|data-src)\s*=\s*)(["'])(.*?)\2/gi, (m, p, q, v) => p + q + rw(v, base) + q)
    .replace(/(\ssrcset\s*=\s*)(["'])(.*?)\2/gi, (m, p, q, v) =>
      p + q + v.split(/,\s+/).map(s => { const [u, ...d] = s.trim().split(/\s+/); return [rw(u, base), ...d].join(' '); }).join(', ') + q)
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (m, a, css, z) => a + rwCss(css, base) + z)
    .replace(/(\sstyle\s*=\s*")([^"]*url\([^"]*)"/gi, (m, p, css) => p + rwCss(css.replace(/&quot;/g, "'"), base) + '"');
}

let active = 0;
app.all('/proxy', lock, (req, res) => {
  let target;
  try {
    const q = new URL(req.originalUrl, 'http://x').searchParams;
    target = new URL(q.get('__u') || q.get('url'));
    if (q.has('__u')) { q.delete('__u'); target.search = q.toString(); }
    if (!/^https?:$/.test(target.protocol)) throw 0;
    const h = target.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(h) && unsafe(h)) throw 0;
  } catch { return res.status(400).send('Invalid address'); }
  if (active >= 24) return res.status(503).set('Retry-After', '2').send('Busy, try again');
  active++;
  res.once('close', () => active--);

  const headers = { 'user-agent': UA, 'accept-encoding': 'identity', accept: req.headers.accept || '*/*', 'accept-language': 'en-IN,en;q=0.9' };
  for (const h of ['content-type', 'content-length', 'range']) if (req.headers[h]) headers[h] = req.headers[h];
  const cookie = cookieFor(target.hostname);
  if (cookie) headers.cookie = cookie;
  if (req.method === 'POST') headers.origin = target.origin;

  const out = (target.protocol === 'https:' ? https : http).request(target, { method: req.method, headers, lookup: safeLookup }, up => {
    storeCookies(target.hostname, up.headers['set-cookie']);
    res.status(up.statusCode);
    // Scripts stay off, so a proxied page can never control your phone.
    res.set({ 'Content-Security-Policy': "script-src 'none'; object-src 'none'; sandbox allow-same-origin allow-forms",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' });
    if (up.headers.location) {
      const next = abs(up.headers.location, target.href);
      up.resume();
      return next ? res.set('Location', prox(next)).end() : res.end();
    }
    const type = up.headers['content-type'] || 'application/octet-stream';
    res.set('Content-Type', type);
    const isHtml = /text\/html|xhtml/i.test(type), isCss = /text\/css/i.test(type);
    const done = err => { if (err) { up.destroy(); res.destroy(); } };
    if (!isHtml && !isCss) {
      for (const h of ['content-length', 'content-range', 'accept-ranges', 'cache-control', 'content-encoding'])
        if (up.headers[h]) res.set(h, up.headers[h]);
      return pipeline(up, res, done);
    }
    const enc = up.headers['content-encoding'];
    const src = /gzip|deflate|br/.test(enc || '')
      ? pipeline(up, enc === 'br' ? zlib.createBrotliDecompress() : zlib.createUnzip(), done) : up;
    const chunks = []; let size = 0;
    src.on('data', c => {
      if ((size += c.length) > 3e6) { chunks.length = 0; up.destroy(); if (!res.headersSent) res.status(413).send('Page too large'); }
      else chunks.push(c);
    });
    src.on('end', () => {
      if (res.writableEnded) return;
      const text = Buffer.concat(chunks).toString('utf8');
      res.set('Content-Type', (isHtml ? 'text/html' : 'text/css') + '; charset=utf-8');
      res.send(isHtml ? rwHtml(text, target.href) : rwCss(text, target.href));
    });
    src.on('error', () => res.destroy());
  });
  out.setTimeout(20000, () => out.destroy(new Error('Site timed out')));
  out.on('error', e => res.headersSent ? res.destroy() : res.status(502).type('text').send('Could not load: ' + e.message));
  res.once('close', () => { if (!res.writableFinished) out.destroy(); });
  req.pipe(out);
});

app.listen(process.env.PORT || 3000, () => console.log('Cloud phone running'));
