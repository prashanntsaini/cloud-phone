// Real shell on the server. Off unless TERMINAL_PASSWORD (12+ characters) is set.
const { exec } = require('child_process'), crypto = require('crypto');
const disk = require('./disk');
const hash = s => crypto.createHash('sha256').update(String(s)).digest();
let fails = 0, until = 0, busy = false, cwd = disk.DATA + '/home', timer;
module.exports = (app, lock, json) => app.post('/api/term', lock, json, async (req, res) => {
  const pass = process.env.TERMINAL_PASSWORD || '';
  const say = out => res.json({ out, cwd });
  if (pass.length < 12) return say('Terminal is off. Set TERMINAL_PASSWORD (12+ characters) in Render.');
  if (Date.now() < until) return say('Too many wrong passwords. Wait 15 minutes.');
  let termPass = '';
  try { termPass = decodeURIComponent(req.get('x-term') || ''); } catch { termPass = ''; }
  if (!crypto.timingSafeEqual(hash(termPass), hash(pass))) {
    if (++fails >= 5) { until = Date.now() + 9e5; fails = 0; }
    return res.status(403).json({ error: 'Wrong terminal password' });
  }
  fails = 0;
  const cmd = String(req.body?.cmd || '').slice(0, 1500);
  if (cmd === 'save') return say(await disk.save());
  if (cmd === 'disk') return say(disk.status());
  if (busy) return say('A command is still running');
  busy = true; await disk.loaded;
  const home = disk.DATA + '/home';
  const env = { HOME: home, LANG: 'C.UTF-8', TERM: 'dumb', DEBIAN_FRONTEND: 'noninteractive', PIP_BREAK_SYSTEM_PACKAGES: '1', PIP_USER: '1',
    NPM_CONFIG_PREFIX: home + '/.npm-global', PATH: `${home}/.local/bin:${home}/.npm-global/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin` };
  const mark = '__CWD__';
  exec(`${cmd}\nprintf '\\n${mark}%s' "$PWD"`, { cwd, env, shell: '/bin/bash', timeout: 180000, maxBuffer: 1 << 20 }, (err, stdout, stderr) => {
    busy = false;
    const [out, dir] = stdout.split('\n' + mark);
    if (dir) cwd = dir;
    say((out + stderr + (err?.killed ? '\nStopped: too long or too much output' : '')).slice(-20000).trim());
    clearTimeout(timer); timer = setTimeout(disk.save, 15000);
  });
});
