// Small DOM helpers shared by all views. No framework. Styles: core/theme.css, rules: site/DESIGN.md.
// No em dash anywhere (project rule).

export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}

const TAG_TIP = { P: 'primary source read', S: 'secondary source', U: 'uncertain', C: 'computed in this study', A: 'assumed' };
export function tag(t) { return el('span', { class: `tag ${t}`, title: TAG_TIP[t] || t }, t); }

// current value of a theme token (e.g. css('--d-blue')), read from an element inside the view so the view's theme applies
export function css(name, from) {
  const node = from || document.getElementById('view') || document.documentElement;
  return getComputedStyle(node).getPropertyValue(name).trim();
}

// figures and tables are numbered like a paper, per view, in creation order: figcap('Title.', 'Description') gives
// "Figure 3. Title. Description"; tabcap() gives "Table 2. ...". The number is on the element as .no.
const counters = { Figure: 0, Table: 0 };
export function resetNumbering() { counters.Figure = 0; counters.Table = 0; }
function caption(kind, title, ...body) {
  const n = ++counters[kind];
  const e = el(kind === 'Figure' ? 'figcaption' : 'div', { class: kind === 'Figure' ? 'cap' : 'tcap' }, el('b', { class: 'no' }, `${kind} ${n}.`), ' ',
    title ? el('span', { class: 't' }, title) : null, body.length ? ' ' : null, ...body);
  e.no = n;
  return e;
}
export const figcap = (title, ...body) => caption('Figure', title, ...body);
export const tabcap = (title, ...body) => caption('Table', title, ...body);

// opaque panel positioned inside a view: pos = {left, top, right, bottom, width, maxHeight}
export function panel(root, title, pos = {}, cls = '') {
  const p = el('div', { class: `panel ${cls}` });
  for (const [k, v] of Object.entries(pos)) p.style[k] = typeof v === 'number' ? v + 'px' : v;
  if (title) p.append(el('h3', {}, title));
  root.append(p);
  return p;
}

export function slider({ label, min, max, step = 1, value, unit = '', fmt = (v) => v, onInput, tagged }) {
  const out = el('output', {}, fmt(value) + (unit ? ' ' + unit : ''));
  const inp = el('input', { type: 'range', min, max, step, value });
  inp.addEventListener('input', () => { const v = parseFloat(inp.value); out.textContent = fmt(v) + (unit ? ' ' + unit : ''); onInput && onInput(v); });
  const lab = el('label', {}, label, tagged ? tag(tagged) : null);
  const w = el('div', { class: 'slider' }, lab, out, inp);
  w.input = inp; w.set = (v) => { inp.value = v; out.textContent = fmt(v) + (unit ? ' ' + unit : ''); };
  return w;
}

export function toggle(label, checked, onChange) {
  const inp = el('input', { type: 'checkbox' }); inp.checked = !!checked;
  inp.addEventListener('change', () => onChange && onChange(inp.checked));
  const w = el('label', { class: 'toggle' }, inp, label); w.input = inp; return w;
}

export function seg(options, value, onChange) {
  const w = el('div', { class: 'seg' });
  const set = (v) => { [...w.children].forEach((b) => b.classList.toggle('on', b.dataset.v === String(v))); };
  for (const o of options) {
    const [v, lab] = Array.isArray(o) ? o : [o, o];
    w.append(el('button', { 'data-v': v, onclick: () => { set(v); onChange && onChange(v); } }, lab));
  }
  set(value); w.set = set; return w;
}

// value with units, source tag and an optional limit line: metric({label:'Die max', value:'80.4', unit:'C', tag:'C', limit:'limit 85 C', state:'ok'})
export function metric({ label, value, unit = '', tag: t, limit, state }) {
  const v = el('div', { class: 'v ' + (state || '') }, String(value), unit ? el('small', {}, unit) : null, t ? tag(t) : null);
  return el('div', { class: 'metric' }, el('div', { class: 'k' }, label), v, limit ? el('div', { class: 'lim' }, limit) : null);
}

export function table(header, rows, { numeric = [] } = {}) {
  const t = el('table', { class: 't' });
  t.append(el('thead', {}, el('tr', {}, header.map((h, i) => el('th', { class: numeric.includes(i) ? 'num' : null }, h)))));
  t.append(el('tbody', {}, rows.map((r) => el('tr', {}, r.map((c, i) => el('td', { class: numeric.includes(i) ? 'num' : '' }, c && c.nodeType ? c : String(c)))))));
  return t;
}

export const fmt = {
  n: (x, d = 1) => (x === null || x === undefined || Number.isNaN(x)) ? 'n/a' : Number(x).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }),
  pct: (x, d = 1) => (x === null || x === undefined || Number.isNaN(x)) ? 'n/a' : (100 * x).toFixed(d) + ' %',
  exp: (x, d = 2) => (x === null || x === undefined) ? 'n/a' : Number(x).toExponential(d).replace('e', ' x 10^').replace('^+', '^'),
};

// render loop helper that stops on unmount and pauses when the tab is hidden
export function loop(fn) {
  let id = 0, alive = true, last = performance.now();
  const tick = (t) => { if (!alive) return; const dt = Math.max(0, Math.min(0.1, (t - last) / 1000)); last = t; fn(dt, t / 1000); id = requestAnimationFrame(tick); };
  id = requestAnimationFrame(tick);
  return () => { alive = false; cancelAnimationFrame(id); };
}

// resize observer that calls fn(width, height) for an element
export function onResize(elm, fn) {
  const ro = new ResizeObserver(() => fn(elm.clientWidth, elm.clientHeight));
  ro.observe(elm); fn(elm.clientWidth, elm.clientHeight);
  return () => ro.disconnect();
}
