// Posting through Instagram's official API. The token stays on the server (IG_ACCESS_TOKEN).
const API = 'https://graph.instagram.com/v25.0/';
async function ig(path, params) {
  const r = await fetch(API + path, { method: params ? 'POST' : 'GET', body: params && new URLSearchParams(params),
    headers: { Authorization: 'Bearer ' + process.env.IG_ACCESS_TOKEN }, signal: AbortSignal.timeout(20000) });
  const d = await r.json();
  if (!r.ok) throw Error(d.error?.error_user_msg || d.error?.message || 'Instagram error ' + r.status);
  return d;
}
let busy = false;
module.exports = (app, lock, json) => app.post('/api/ig/post', lock, json, async (req, res) => {
  const { image, caption = '' } = req.body || {};
  if (!process.env.IG_ACCESS_TOKEN) return res.status(400).json({ error: 'Add IG_ACCESS_TOKEN in Render Environment' });
  if (!/^https:\/\/\S+$/.test(image || '')) return res.status(400).json({ error: 'Give a public https link to a JPEG photo' });
  if (busy) return res.status(429).json({ error: 'A post is already going' });
  busy = true;
  try {
    const me = await ig('me?fields=user_id,username');
    const box = await ig(me.user_id + '/media', { image_url: image, caption: String(caption).slice(0, 2200) });
    let status;
    for (let i = 0; i < 10; i++) {
      status = (await ig(box.id + '?fields=status_code')).status_code;
      if (status !== 'IN_PROGRESS') break;
      await new Promise(r => setTimeout(r, 3000));
    }
    if (status !== 'FINISHED') throw Error('Photo not ready: ' + status);
    await ig(me.user_id + '/media_publish', { creation_id: box.id });
    res.json({ ok: true, username: me.username });
  } catch (e) { res.status(502).json({ error: e.message }); }
  finally { busy = false; }
});
