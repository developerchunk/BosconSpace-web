// BCS-1 Mission Explorer: router, data loading and the module contract.
// Each view is an ES module in ../modules/<id>.js exporting
//   export async function mount(root, ctx) { ...; return { unmount() { ... } }; }
// root is an empty element filling the view area; ctx is described in site/MODULES.md.
// Chrome (top bar, contents, breadcrumb bar, status bar) and the two themes are described in site/DESIGN.md.
// No em dash anywhere (project rule).
import * as THREE from 'three';
import * as ui from './ui.js';
import * as plot from './plot.js';

// theme: 'doc' (light, reading views) or 'work' (dark, the 3D workspaces). group: the contents heading.
export const VIEWS = [
  { id: 'overview', title: 'Overview', sub: 'Key parameters, status, sources', group: 'Summary', theme: 'doc' },
  { id: 'spacecraft', title: 'Spacecraft', sub: 'Digital twin, deploy, inspect', group: 'Configuration', theme: 'work', kind: '3D' },
  { id: 'deployment', title: 'Deployment', sub: 'A1 unfolding, sequence, risks', group: 'Configuration', theme: 'work', kind: '3D' },
  { id: 'build', title: 'Build', sub: 'Assembly sequence, BOM', group: 'Configuration', theme: 'work', kind: '3D' },
  { id: 'orbit', title: 'Orbit and link', sub: 'Ground track, passes, link budget', group: 'Analysis', theme: 'work', kind: '3D' },
  { id: 'thermal', title: 'Thermal', sub: 'Heat path, live simulator', group: 'Analysis', theme: 'doc' },
  { id: 'compute', title: 'Compute', sub: 'GPU control, data path, radiation', group: 'Analysis', theme: 'doc' },
  { id: 'compact', title: 'Compactness', sub: 'Folding, benchmarks', group: 'Analysis', theme: 'doc' },
  { id: 'reentry', title: 'End of life', sub: 'Decay, demise, casualty risk', group: 'Analysis', theme: 'doc' },
  { id: 'drawings', title: 'Drawings', sub: 'A3 engineering sheets', group: 'Records', theme: 'doc' },
  { id: 'tools', title: 'Independent tools', sub: 'Our tools against public reference tools', group: 'Records', theme: 'doc' },
  { id: 'evidence', title: 'Evidence', sub: 'Checks, claims, open items', group: 'Records', theme: 'doc' },
];
const DEFAULT_VIEW = 'overview';
// design status line in the top bar: which design the numbers belong to
export const REDESIGN = 'Baseline v0.5: 550 km rideshare (LTAN 13:00 worst case), iodine thruster, SLEE-V, A1 two-wing array.';

const bus = new EventTarget();
export const ctx = {
  THREE, ui, plot, data: null, bus, views: VIEWS, redesign: REDESIGN,
  emit: (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail })),
  on: (type, fn) => { const h = (e) => fn(e.detail); bus.addEventListener(type, h); return () => bus.removeEventListener(type, h); },
  go: (id, params) => { location.hash = '#' + id + (params ? '?' + new URLSearchParams(params) : ''); },
  params: () => new URLSearchParams((location.hash.split('?')[1]) || ''),
  // data files and the CAD GLBs carry the bundle's build stamp (meta.build, sim/build_site_data.py), so a rebuild is never read from a stale cache (GLBs since 2026-12-07)
  asset: (p) => { const u = new URL('../' + p, import.meta.url); const b = ctx.data && ctx.data.meta && ctx.data.meta.build; if (b && /\.(json|glb)$/.test(u.pathname)) u.searchParams.set('v', b); return u.href; },
  toast: (msg, ms = 2200) => { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms); },
};

let current = null;
let currentId = null;
let routeSeq = 0;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function buildRail() {
  const rail = document.getElementById('rail');
  let html = '', grp = null;
  VIEWS.forEach((v, i) => {
    if (v.group !== grp) { grp = v.group; html += `<div class="grp">${esc(grp)}</div>`; }
    html += `<a href="#${v.id}" data-id="${v.id}" title="${esc(v.sub)}"><span class="n">${i + 1}</span><b>${esc(v.title)}</b>${v.kind ? `<small>${v.kind}</small>` : '<small></small>'}</a>`;
  });
  html += `<div class="foot"><b>Evidence tags.</b> Every number carries one, as a bracketed superscript.<dl>` +
    [['P', 'primary source read'], ['S', 'secondary source'], ['U', 'uncertain'], ['C', 'computed in this study'], ['A', 'assumed']]
      .map(([t, d]) => `<dt class="tag ${t}" style="vertical-align:baseline;margin:0">${t}</dt><dd>${d}</dd>`).join('') +
    `</dl><p style="margin:12px 0 0">Concept study. Nothing is built, measured or tested.</p></div>`;
  rail.innerHTML = html;
  // narrow screens: the contents become a drawer
  const btn = document.getElementById('navbtn');
  const setOpen = (o) => { document.body.classList.toggle('nav-open', o); btn.setAttribute('aria-expanded', String(o)); };
  btn.addEventListener('click', () => setOpen(!document.body.classList.contains('nav-open')));
  document.getElementById('scrim').addEventListener('click', () => setOpen(false));
  rail.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
}

function setCrumbs(v, idx) {
  const c = document.getElementById('crumbs');
  const prev = VIEWS[idx - 1], next = VIEWS[idx + 1];
  c.innerHTML = `<ol><li><a href="#${DEFAULT_VIEW}">BCS-1</a></li><li>${esc(v.group)}</li><li>${idx + 1}. ${esc(v.title)}</li></ol><span class="sp"></span>` +
    `<span class="pn">${prev ? `<a href="#${prev.id}">Previous: ${esc(prev.title)}</a>` : ''}${next ? `<a href="#${next.id}">Next: ${esc(next.title)}</a>` : ''}</span>`;
  document.title = `${v.title} | BCS-1 Mission Explorer`;
}

async function route() {
  const id = (location.hash.replace('#', '').split('?')[0]) || DEFAULT_VIEW;
  if (id === currentId && current) { ctx.emit('params', ctx.params()); return; }
  const seq = ++routeSeq;
  document.querySelectorAll('.rail a').forEach((a) => { const on = a.dataset.id === id; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (current && current.unmount) { try { current.unmount(); } catch (e) { console.error(e); } }
  current = null; currentId = id;
  const idx = VIEWS.findIndex((x) => x.id === id);
  const v = VIEWS[idx];
  const host = document.getElementById('view');
  host.className = 'view';
  host.dataset.theme = v ? v.theme : 'doc';
  document.body.classList.toggle('work-view', !!v && v.theme === 'work');
  host.dataset.viewId = id;
  host.innerHTML = '';
  if (v) setCrumbs(v, idx);
  ui.resetNumbering();
  const root = document.createElement('div');
  root.className = 'stage';
  host.appendChild(root);
  try {
    const ver = ctx.data && ctx.data.meta ? encodeURIComponent(ctx.data.meta.build || ctx.data.meta.date) : '0';
    const mod = await import(`../modules/${id}.js?v=${ver}`);
    if (seq !== routeSeq) return;
    const handle = (await mod.mount(root, ctx)) || {};
    // the route may have changed while mount() was awaiting: keep the newer view's handle, unmount this one
    if (seq !== routeSeq) { if (handle.unmount) { try { handle.unmount(); } catch (e) { console.error(e); } } return; }
    current = handle;
  } catch (e) {
    console.error(e);
    if (seq !== routeSeq) return;
    root.innerHTML = `<div class="placeholder"><div><b>${esc(v ? v.title : id)}</b>This view failed to load: ${esc(e.message || e)}</div></div>`;
  }
}

function setChrome() {
  const D = ctx.data, d = D.design, m = D.meta;
  document.getElementById('status').innerHTML =
    `<span class="ver">Design <b>${esc(m.version)}</b></span><span class="sep"></span>` +
    `<span class="cs">Concept study, not a build</span><span class="sep cs"></span>` +
    `<span class="redesign" title="${esc(REDESIGN)}">${esc(REDESIGN)}</span><span class="redesign-s" title="${esc(REDESIGN)}">v0.5 baseline</span>`;
  document.getElementById('statusbar').innerHTML =
    `<span><b>BCS-1 ${esc(m.version)}</b></span><span class="sep"></span>` +
    `<span>Data bundle ${esc(m.date)}<span class="wide">, built by sim/build_site_data.py</span></span><span class="sep wide"></span>` +
    `<span class="wide">${esc(m.status)}</span><span class="sp"></span>` +
    `<span class="wide tagkey">Tags: P primary, S secondary, U uncertain, C computed, A assumed</span>`;
}

async function boot() {
  buildRail();
  const res = await fetch(new URL('../data/bundle.json', import.meta.url), { cache: 'no-cache' });   // revalidate: its stamp versions everything else
  ctx.data = await res.json();
  setChrome();
  window.addEventListener('hashchange', route);
  route();
}

boot();
