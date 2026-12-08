// Shared helpers for the Thermal and Compute views: reference data loading, scoped styles, colour scale, SVG helpers,
// the explorer settings shared between the two views, and the default case. No em dash anywhere (project rule).
import { makeCase, makeOrbit, simulate } from './sim.js';

let refPromise = null;
export function loadRef(ctx) {
  if (!refPromise) refPromise = fetch(ctx.asset('data/thermal_ref.json')).then((r) => { if (!r.ok) throw new Error('thermal_ref.json: HTTP ' + r.status); return r.json(); });
  return refPromise;
}

// Explorer settings, shared by the Thermal and Compute views for the life of the page (module state)
export const store = { settings: null, listeners: new Set() };
export function defaultSettings(ref) {
  const d = ref.design_used;
  return { cap: d.gpu_cap_w, mode: d.radiator_mode, area: d.radiator_area_m2, pcm: d.pcm_kg, sw: !!d.loop_switch, eps: d.radiator_eps,
    alpha: d.radiator_alpha_eol, doy: ref.sample_days ? ref.sample_days.worst : 200, controller: 'thermal-aware', cie: false, g_lr: ref.thermal_default.g_lr, r_jc: ref.thermal_default.r_jc };
}
export function caseFromSettings(ref, s) {
  return makeCase(ref, {
    d_over: { gpu_cap_w: s.cap, radiator_mode: s.mode, radiator_faces: s.mode === 'backface' ? 1 : 2, radiator_area_m2: s.area, pcm_kg: s.pcm,
      radiator_eps: s.eps, radiator_alpha_eol: s.alpha, loop_switch: s.sw },
    th_over: { g_lr: s.g_lr, r_jc: s.r_jc },
    controller: s.controller, compute_in_eclipse: s.cie,
  });
}
export function runSettings(ref, s, nOrbits = 6, record = true) {
  const cas = caseFromSettings(ref, s);
  const orb = makeOrbit(ref.consts, s.doy, cas);
  const res = simulate(ref.consts, ref.throughput, cas, orb, nOrbits, record);
  return { cas, orb, res, s: Object.assign({}, s) };
}

// ------------------------------------------------------------------ styles, injected once per mount and removed on unmount
const CSS = `
.bx-page { position: absolute; inset: 0; overflow: auto; padding: 0 32px 48px; scroll-behavior: smooth; background: var(--bg); }
.bx-page > * { max-width: 1400px; margin-left: auto; margin-right: auto; }
.bx-head { margin: 0 auto; padding: 24px 0 8px; }
.bx-head h1 { margin: 0 0 8px; font-size: 26px; line-height: 1.25; font-weight: 650; letter-spacing: -0.01em; }
.bx-head .sub { color: var(--dim); font-size: 15px; line-height: 1.55; max-width: 84ch; }
.bx-nav { position: sticky; top: 0; z-index: 6; display: flex; flex-wrap: wrap; gap: 0 16px; align-items: baseline; margin: 8px auto 8px; padding: 0; white-space: nowrap;
  background: var(--bg); border-bottom: 1px solid var(--line2); }
.bx-nav .bx-otp { color: var(--faint); font-size: 12px; font-weight: 600; flex: none; padding: 10px 0 9px; }
.bx-nav button { font-size: 12.5px; padding: 10px 0 8px; border: 0; border-bottom: 2px solid transparent; border-radius: 0; color: var(--dim); background: none; cursor: pointer; flex: none; }
.bx-nav button:hover { color: var(--text); border-bottom-color: var(--line2); }
.bx-nav button.on { color: var(--text); font-weight: 600; border-bottom-color: var(--acc); }
.bx-sec { margin: 24px auto 40px; scroll-margin-top: 56px; }
.bx-sec > h2 { font-size: 19px; margin: 0 0 8px; font-weight: 650; display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.bx-sec > h2 small { color: var(--faint); font-weight: 450; font-size: 12.5px; letter-spacing: 0; }
.bx-lead { color: var(--dim); margin: 0 0 16px; max-width: 84ch; }
.bx-grid { display: grid; gap: 16px; align-items: start; }
.bx-g-ex { grid-template-columns: 290px minmax(0, 1fr) 320px; }
.bx-g-2 { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.bx-g-21 { grid-template-columns: minmax(0, 1.7fr) minmax(280px, 1fr); }
.bx-g-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.bx-g-diag { grid-template-columns: minmax(0, 1fr); }
.bx-g-diag > .bx-dside { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 16px; }
@media (min-width: 1750px) { .bx-g-diag { grid-template-columns: minmax(0, 2.3fr) minmax(320px, 1fr); } .bx-g-diag > .bx-dside { display: block; } }
@media (max-width: 1000px) { .bx-g-diag > .bx-dside { grid-template-columns: minmax(0, 1fr); } }
.bx-g-m { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px 16px; }
@media (max-width: 1350px) { .bx-g-ex { grid-template-columns: 270px minmax(0, 1fr); } .bx-g-ex > .bx-side { grid-column: 1 / -1; } }
@media (max-width: 1100px) { .bx-g-ex, .bx-g-2, .bx-g-21, .bx-g-3 { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 900px) { .bx-nav { flex-wrap: nowrap; overflow-x: auto; } .bx-page { padding: 0 16px 48px; } .bx-head h1 { font-size: 22px; } .bx-head .sub { font-size: 14px; } }
@media (max-width: 700px) {
  .bx-table { display: block; overflow-x: auto; }
  .bx-scrub { grid-template-columns: auto minmax(0, 1fr); }
  .bx-scrub input[type=range], .bx-scrub output { grid-column: 1 / -1; }
  .bx-scrub output { white-space: normal; }
  .bx-card { padding: 12px; }
  .bx-g-m { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .bx-sens { grid-template-columns: minmax(0, 1fr) 70px 46px; }
  .bx-plotlab span { white-space: normal; }
  .seg { max-width: 100%; overflow-x: auto; flex-wrap: nowrap; }
}
.bx-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 16px; min-width: 0; }
.bx-card h3 { margin: 0 0 8px; font-size: 13px; letter-spacing: 0; text-transform: none; color: var(--text); font-weight: 650; }
.bx-card p { margin: 6px 0; color: var(--dim); }
.bx-plotlab { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--dim); margin: 8px 0 2px; flex-wrap: wrap; }
.bx-plotlab b { color: var(--text); font-weight: 600; }
.bx-key { display: inline-flex; align-items: center; gap: 4px; margin-right: 12px; }
.bx-key i { display: inline-block; width: 14px; height: 2px; }
.bx-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.bx-small { font-size: 12px; color: var(--dim); }
.bx-faint { font-size: 12px; color: var(--faint); }
.bx-pill { display: inline; font: 650 12px var(--sans); padding: 0; border: 0; }
.bx-pill.ok { color: var(--ok); } .bx-pill.bad { color: var(--bad); } .bx-pill.warn { color: var(--warn); }
.bx-svgwrap { position: relative; width: 100%; }
.bx-svgwrap svg { display: block; width: 100%; height: auto; }
.bx-svg text { font-family: var(--sans); fill: var(--text); }
.bx-svg .mono { font-family: var(--mono); }
.bx-svg .dim { fill: var(--dim); } .bx-svg .faint { fill: var(--faint); }
.bx-scrub { display: grid; grid-template-columns: auto auto 1fr auto; gap: 12px; align-items: center; margin: 8px 0 4px; }
.bx-scrub input[type=range] { width: 100%; accent-color: var(--acc); }
.bx-scrub output { font: 600 12.5px var(--sans); font-variant-numeric: tabular-nums; white-space: nowrap; }
.bx-ladder { position: relative; height: 54px; margin: 8px 0 4px; }
.bx-ladder .seg { position: absolute; top: 14px; height: 22px; border-radius: 0; border: 0; overflow: visible; background: none; }
.bx-ladder .lim { position: absolute; top: 4px; bottom: 6px; border-left: 1.5px dashed; }
.bx-ladder .lim span { position: absolute; top: -2px; left: 3px; font: 11px var(--sans); white-space: nowrap; }
.bx-ladder .ax { position: absolute; bottom: -4px; font: 11px var(--sans); font-variant-numeric: tabular-nums; color: var(--faint); transform: translateX(-50%); }
.bx-sens { display: grid; grid-template-columns: minmax(0, 1fr) 120px 56px; gap: 3px 8px; align-items: center; font-size: 12px; }
.bx-sens .bar { position: relative; height: 10px; background: var(--bg2); }
.bx-sens .bar i { position: absolute; top: 0; bottom: 0; }
.bx-sens .bar::after { content: ''; position: absolute; left: 50%; top: -2px; bottom: -2px; border-left: 1px solid var(--line2); }
.bx-sens .v { font: 12px var(--sans); font-variant-numeric: tabular-nums; text-align: right; }
.bx-ctl .slider { margin: 6px 0; }
.bx-ctl .grp { border-top: 1px solid var(--line); margin-top: 12px; padding-top: 12px; }
.bx-ctl .grp:first-child { border-top: 0; margin-top: 0; padding-top: 0; }
.bx-ctl .seg { margin: 4px 0 8px; }
.bx-ctl .seg button { padding: 4px 8px; font-size: 12px; }
.bx-btn { display: inline-flex; align-items: center; border: 1px solid var(--line2); background: var(--surface); padding: 4px 10px; min-height: 28px; border-radius: var(--radius); cursor: pointer; font-size: 12.5px; color: var(--text); }
.bx-btn:hover { background: var(--bg2); border-color: var(--faint); }
.bx-btn.on { border-color: var(--acc); color: var(--acc); background: var(--acc-weak); }
.bx-btn.danger:hover, .bx-btn.danger.on { border-color: var(--bad); color: var(--bad); background: var(--bad-weak); }
.bx-table { border-collapse: collapse; width: 100%; font-size: 13px; font-variant-numeric: tabular-nums; }
.bx-table th { text-align: left; color: var(--text); font-weight: 600; font-size: 12px; letter-spacing: 0; text-transform: none; padding: 6px 8px; border-bottom: 1px solid var(--line2); border-top: 1px solid var(--line2); background: var(--bg2); vertical-align: bottom; }
.bx-table td { padding: 6px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
.bx-table td.num { font-family: var(--sans); text-align: right; white-space: nowrap; }
.bx-table tr.sel td { background: var(--acc-weak); }
.bx-scroll-x { overflow-x: auto; }
.bx-note { border-left: 3px solid var(--warn); padding: 6px 12px; color: var(--text); background: var(--warn-weak); margin: 8px 0; font-size: 12.5px; }
.bx-note.bad { border-color: var(--bad); background: var(--bad-weak); }
.bx-note.ok { border-color: var(--ok); background: var(--ok-weak); }
.bx-big { font: 650 22px/1.15 var(--sans); font-variant-numeric: tabular-nums; }
.bx-timeline { position: relative; height: 18px; overflow: hidden; background: var(--bg2); cursor: pointer; border: 1px solid var(--line); }
.bx-timeline canvas { display: block; width: 100%; height: 100%; }
.bx-legend { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12px; color: var(--dim); margin-top: 6px; }
.bx-legend span i { display: inline-block; width: 10px; height: 10px; margin-right: 4px; vertical-align: -1px; }
.bx-list { margin: 6px 0; padding-left: 18px; color: var(--dim); }
.bx-list li { margin: 3px 0; }
.bx-eq { font: 12.5px/1.6 var(--mono); color: var(--text); background: var(--bg2); border: 1px solid var(--line); border-radius: var(--radius); padding: 8px 12px; overflow-x: auto; white-space: nowrap; }
.bx-eq .c { color: var(--acc); } .bx-eq .w { color: #9a5617; } .bx-eq .h { color: var(--bad); } .bx-eq .k { color: var(--faint); }
.bx-busy { color: var(--faint); font-size: 12px; }
`;
export function injectStyle() {
  const st = document.createElement('style');
  st.textContent = CSS;
  st.dataset.owner = 'bcs1-thermal-compute';
  document.head.append(st);
  return () => st.remove();
}

// "On this page": a label before the section buttons, and the button of the section in view marked .on
export function spyNav(page, nav) {
  const lab = document.createElement('span'); lab.className = 'bx-otp'; lab.textContent = 'On this page'; nav.prepend(lab);
  const upd = () => {
    const secs = [...page.querySelectorAll('section.bx-sec')], btns = [...nav.querySelectorAll('button')];
    const top = nav.getBoundingClientRect().bottom + 40;
    let k = 0; secs.forEach((s, i) => { if (s.getBoundingClientRect().top <= top) k = i; });
    btns.forEach((b, i) => b.classList.toggle('on', i === k));
  };
  page.addEventListener('scroll', upd, { passive: true });
  requestAnimationFrame(upd);
  return () => page.removeEventListener('scroll', upd);
}

// ------------------------------------------------------------------ colour scale for temperatures (C): a diverging blue-to-red
// research colormap (ColorBrewer RdYlBu, reversed), readable on the light document theme
const STOPS = [[-40, [49, 54, 149]], [0, [69, 117, 180]], [30, [145, 191, 219]], [55, [254, 224, 144]], [75, [244, 109, 67]], [90, [165, 0, 38]]];
export function tColor(T, alpha = 1) {
  let a = STOPS[0], b = STOPS[STOPS.length - 1];
  if (T <= a[0]) b = a; else if (T >= b[0]) a = b;
  else for (let i = 0; i < STOPS.length - 1; i++) if (T >= STOPS[i][0] && T <= STOPS[i + 1][0]) { a = STOPS[i]; b = STOPS[i + 1]; break; }
  const w = a === b ? 0 : (T - a[0]) / (b[0] - a[0]);
  const c = a[1].map((v, i) => Math.round(v + (b[1][i] - v) * w));
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}
// data colours for the light document theme (site/DESIGN.md palette): heat red, power orange, radiator teal, compute purple
export const COL = { die: '#d14b54', plate: '#e07b28', pcm: '#c9718a', loop: '#7b5ea7', rad: '#3d9a90', acc: '#4e79a7', sun: '#b8901a', ir: '#8b6b55', alb: '#7f8790', bad: '#b3261e', ok: '#1d7a45', dim: '#4a535e', faint: '#6b7480', violet: '#7b5ea7' };
export const STATE_COL = ['#9aa2ab', '#d8b544', '#5a9a48', '#d14b54', '#4e79a7'];

// ------------------------------------------------------------------ SVG helpers
const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v);
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
export function txt(x, y, s, attrs = {}) { return svg('text', Object.assign({ x, y }, attrs), s); }

// eclipse runs of a record as plot bands
export function eclipseBands(rec, xOf, color = 'rgba(60,70,90,0.08)') {
  const out = []; let s0 = -1; const n = rec.shadow.length;
  for (let i = 0; i <= n; i++) {
    const sh = i < n && rec.shadow[i] > 0.5;
    if (sh && s0 < 0) s0 = i;
    if (!sh && s0 >= 0) { out.push({ x0: xOf(s0), x1: xOf(i - 1) + (xOf(1) - xOf(0)), color }); s0 = -1; }
  }
  return out;
}
export const fmtN = (x, d = 1) => (x === null || x === undefined || !Number.isFinite(x)) ? 'n/a' : Number(x).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
export const sgn = (x, d = 1) => (x >= 0 ? '+' : '') + fmtN(x, d);
export function dateOfDoy(ref, doy) {
  const [y, m, d] = ref.consts.epoch_ymd;
  const t = new Date(Date.UTC(y, m - 1, d) + doy * 86400000);
  return t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
export function lastOrbitRange(res) { const n = res.nsteps, per = Math.round(res.orbit_s / 20); return [Math.max(0, n - per), n]; }
export function argmax(a, i0 = 0, i1 = a.length) { let b = i0; for (let i = i0; i < i1; i++) if (a[i] > a[b]) b = i; return b; }
export function argmin(a, i0 = 0, i1 = a.length) { let b = i0; for (let i = i0; i < i1; i++) if (a[i] < a[b]) b = i; return b; }
// a debounced, cancellable scheduler: run(fn) replaces any pending call
export function debouncer(ms) {
  let h = 0; const f = (fn) => { clearTimeout(h); h = setTimeout(fn, ms); }; f.cancel = () => clearTimeout(h); return f;
}
export { makeCase, makeOrbit, simulate };
