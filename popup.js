const D = { pos: 'after', label: 'Play all', home: true, videos: true, shorts: true, streams: true, shows: true, playlists: true };
const fields = [...document.querySelectorAll('[data-k]')];
const get = (f) => (f.type === 'checkbox' ? f.checked : f.value);
const put = (f, v) => {
  if (f.type === 'checkbox') f.checked = v;
  else if (f.type === 'radio') f.checked = f.value === v;
  else f.value = v;
};
const fill = (s) => fields.forEach((f) => put(f, s[f.dataset.k]));

browser.storage.sync.get(D).then(fill);

let t;
const save = () => {
  const o = {};
  fields.forEach((f) => { if (f.type !== 'radio' || f.checked) o[f.dataset.k] = get(f); });
  o.label = o.label.trim() || D.label;
  browser.storage.sync.set(o);
};
fields.forEach((f) => {
  const text = f.type === 'text';
  f.addEventListener(text ? 'input' : 'change', () => { clearTimeout(t); t = setTimeout(save, text ? 400 : 0); });
});
document.getElementById('reset').onclick = () => browser.storage.sync.set(D).then(() => fill(D));
