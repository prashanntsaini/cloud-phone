(() => {
APPS.igpost = ['IG Post', '➕', '#d62976'];
const before = open;
open = (id, from, query) => {
  const isNew = !running.has(id);
  before(id, from, query);
  if (!isNew || id !== 'igpost') return;
  const image = el('input', { type: 'url', placeholder: 'Public photo link (https, JPEG)', required: true });
  const caption = el('textarea', { placeholder: 'Caption', rows: 4 });
  const send = el('button', { textContent: 'Post to Instagram' });
  const form = el('form', { className: 'body' }, image, caption, send);
  form.onsubmit = async e => {
    e.preventDefault(); send.disabled = true; send.textContent = 'Posting…';
    try { const d = await api('/api/ig/post', { image: image.value.trim(), caption: caption.value }); toast('Posted on @' + d.username); form.reset(); }
    catch (err) { toast(err.message); }
    send.disabled = false; send.textContent = 'Post to Instagram';
  };
  running.get(id).root.replaceChildren(form);
};
const extra = el('div', { className: 'page' }, icon('igpost'));
pages.push(['igpost']); $('#pages').append(extra); dots();
})();
