// Keeps /data (terminal files and browser logins) in a Tigris bucket.
const fs = require('fs'), { execFile } = require('child_process');
const run = require('util').promisify(execFile);
const DATA = process.env.DATA_DIR || '/data', TAR = '/tmp/phone.tgz';
fs.mkdirSync(DATA + '/home', { recursive: true });
const E = process.env, on = !!(E.BUCKET_NAME && E.AWS_ACCESS_KEY_ID && E.AWS_SECRET_ACCESS_KEY);
let last = on ? 'Connected, not saved yet' : 'Tigris not set up', ready = !on, queue = Promise.resolve();
async function s3(init) {
  const { AwsClient } = await import('aws4fetch');
  const c = new AwsClient({ accessKeyId: E.AWS_ACCESS_KEY_ID, secretAccessKey: E.AWS_SECRET_ACCESS_KEY, service: 's3', region: 'auto' });
  const u = new URL(E.AWS_ENDPOINT_URL_S3 || 'https://t3.storage.dev');
  return c.fetch(`${u.protocol}//${E.BUCKET_NAME}.${u.host}/phone.tgz`, init);
}
async function restore() {
  if (!on) return;
  try {
    const r = await s3();
    if (r.ok) { fs.writeFileSync(TAR, Buffer.from(await r.arrayBuffer())); await run('tar', ['xzf', TAR, '-C', DATA]); last = 'Restored from Tigris'; }
    else if (r.status !== 404) throw Error('Tigris ' + r.status);
    ready = true; // never overwrite a backup that could not be read
  } catch (e) { last = 'Restore failed: ' + e.message; console.error(last); }
}
const loaded = restore();
function save() {
  return queue = queue.then(async () => {
    await loaded;
    if (!on || !ready) return last;
    await run('tar', ['czf', TAR, '--exclude=node_modules', '--exclude=.cache', '-C', DATA, '.']);
    if (fs.statSync(TAR).size > 5e7) return last = 'Not saved: files are over 50 MB';
    const r = await s3({ method: 'PUT', body: fs.readFileSync(TAR) });
    return last = r.ok ? 'Saved to Tigris at ' + new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'Save failed: ' + r.status;
  }).catch(e => last = 'Save failed: ' + e.message);
}
module.exports = { DATA, loaded, save, status: () => last };
