// Drawings view (#drawings): (a) the A3 sheet set with deep zoom, title blocks, downloads and hotspots; (b) the interactive
// hidden-line viewer built from the CAD exports. Params: ?sheet=T002, or ?tab=viewer&cfg=stowed|deployed|section&v=front|...&part=id.
// Assets: assets/sheets_hd/meta.json and *.svg (modules/drawings/build_sheet_assets.py), assets/drawing/*.json (cad/bcs1_drawing.py).
// No em dash anywhere (project rule).
import { createSheets } from './drawings/sheets.js';
import { createViewer } from './drawings/hlr.js';

const CSS = `
.dw { position: absolute; inset: 0; display: grid; grid-template-rows: auto 1fr; background: var(--bg); }
.dw-top { display: flex; align-items: center; gap: 16px; padding: 8px 16px; border-bottom: 1px solid var(--line2); background: var(--bg); flex-wrap: wrap; }
.dw-top h1 { margin: 0; font-size: 19px; font-weight: 650; }
.dw-top .sub { color: var(--dim); font-size: 12.5px; }
.dw-body { position: relative; min-height: 0; }
.dw-sheets, .dw-hlr { position: absolute; inset: 0; display: grid; gap: 0; }
.dw-sheets { grid-template-columns: 200px minmax(0, 1fr) 304px; }
.dw-hlr { grid-template-columns: minmax(0, 1fr) 328px; }
.dw-list { overflow: auto; padding: 8px 0; border-right: 1px solid var(--line2); display: grid; gap: 0; align-content: start; background: var(--bg2); }
.dw-thumb { display: grid; gap: 4px; padding: 8px 12px 8px 13px; border: 0; border-left: 3px solid transparent; background: none; cursor: pointer; text-align: left; border-radius: 0; color: var(--text); }
.dw-thumb:hover { background: var(--bg3); }
.dw-thumb img { width: 100%; aspect-ratio: 2810 / 1987; object-fit: cover; background: #fff; display: block; border: 1px solid var(--line2); }
.dw-thumb b { display: block; font: 600 12px var(--sans); color: var(--text); font-variant-numeric: tabular-nums; }
.dw-thumb span { display: block; font-size: 12px; color: var(--dim); line-height: 1.3; }
.dw-thumb.on { border-left-color: var(--acc); background: var(--acc-weak); }
.dw-thumb.on img { border-color: var(--acc-line); }
.dw-main, .dw-hl-main { display: grid; grid-template-rows: auto 1fr; min-width: 0; min-height: 0; }
.dw-bar { display: flex; align-items: center; gap: 8px; padding: 6px 12px; border-bottom: 1px solid var(--line); flex-wrap: wrap; background: var(--bg); }
.dw-bar .toggle { margin: 0 4px; align-items: center; }
.dw-zoom { font: 12px var(--sans); font-variant-numeric: tabular-nums; color: var(--dim); min-width: 110px; }
.dw-dl { display: flex; gap: 8px; margin-left: auto; }
.dw-stage { position: relative; overflow: hidden; cursor: grab; user-select: none; touch-action: none; }
.dw-stage.grab { cursor: grabbing; }
.dw-stage.paper { background: #e4e7eb; }
.dw-stage.hl.paper { background: #fcfcfb; }
.dw-stage.dark { background: #101316; }
.dw-page { position: absolute; left: 0; top: 0; transform-origin: 0 0; box-shadow: 0 0 0 1px #b8bfc7; background: #fff; }
.dw-page img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.dw-page img.hi { transition: opacity .25s; }
.dw-ov { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.dw-ov .hs { fill: rgba(31,95,174,0.06); stroke: #1f5fae; stroke-width: 1.5px; vector-effect: non-scaling-stroke; cursor: pointer; }
.dw-ov .hs:hover { fill: rgba(31,95,174,0.16); stroke-width: 2.5px; }
.dw-ov .hs.ball { fill: rgba(209,75,84,0.07); stroke: #d14b54; }
.dw-ov .zones line { stroke: #1f5fae; stroke-dasharray: 6 4; stroke-width: 1px; vector-effect: non-scaling-stroke; opacity: 0.55; }
.dw-readout { position: absolute; left: 8px; bottom: 8px; font: 12px var(--sans); font-variant-numeric: tabular-nums; color: #2a3036; background: rgba(255,255,255,0.92); border: 1px solid #c6ccd3; padding: 2px 6px; border-radius: 2px; pointer-events: none; }
.dw-stage.dark .dw-readout { color: #a6aeb7; background: rgba(16,19,22,0.9); border-color: #3b434b; }
.dw-tip { position: absolute; z-index: 5; pointer-events: none; display: none; background: var(--tip-bg); color: var(--text); border: 1px solid var(--line2); border-radius: 2px; padding: 6px 8px; font: 12px/1.45 var(--sans); max-width: 300px; }
.dw-tip .faint { color: var(--faint); }
.dw-loading { position: absolute; right: 8px; bottom: 8px; font: 12px var(--sans); color: #2a3036; background: rgba(255,255,255,0.92); border: 1px solid #c6ccd3; padding: 2px 6px; border-radius: 2px; pointer-events: none; }
.dw-info, .dw-hl-side { overflow: auto; padding: 12px 16px; border-left: 1px solid var(--line2); font-size: 13px; background: var(--bg); }
.dw-info h4, .dw-hl-side h4 { margin: 16px 0 6px; font-size: 13px; font-weight: 650; color: var(--text); letter-spacing: 0; text-transform: none; }
.dw-info h4:first-child, .dw-hl-side h4:first-child { margin-top: 0; }
.dw-sub { color: var(--dim); margin-bottom: 8px; }
.dw-info table.t td { padding: 4px 6px; }
.dw-links { display: grid; gap: 0; border-top: 1px solid var(--line); }
.dw-link { text-align: left; border: 0; border-bottom: 1px solid var(--line); background: none; border-radius: 0; padding: 6px 0; cursor: pointer; color: var(--dim); font-size: 12.5px; }
.dw-link b { color: var(--acc); font: 600 12px var(--mono); }
.dw-link:hover { color: var(--text); background: var(--bg2); }
.dw-note { color: var(--faint); font-size: 12px; margin: 8px 0; line-height: 1.45; }
.dw-svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.dw-svg text { font-family: "DejaVu Sans", var(--sans); }
.dw-stage.paper .dw-svg { --ink: #14181e; --hid: #7b8492; --hl: #d14b54; --dim: #2b4a6f; --cut: #3b4250; --meas: #7b5ea7; }
.dw-stage.dark .dw-svg { --ink: #dde2e8; --hid: #66717e; --hl: #6ea7e6; --dim: #90b1d8; --cut: #9aa3ad; --meas: #c3a6e6; }
.dw-svg .vis { fill: none; stroke: var(--ink); stroke-width: 1.15px; vector-effect: non-scaling-stroke; stroke-linecap: round; }
.dw-svg .hid { fill: none; stroke: var(--hid); stroke-width: 0.75px; stroke-dasharray: 5 3; vector-effect: non-scaling-stroke; }
.dw-svg .cut { stroke: none; opacity: 0.9; }
.dw-svg .hatch { stroke: var(--cut); stroke-width: 0.7px; vector-effect: non-scaling-stroke; }
.dw-svg .hit { fill: none; stroke: transparent; stroke-width: 7px; vector-effect: non-scaling-stroke; pointer-events: stroke; cursor: pointer; }
.dw-svg path.cut { pointer-events: fill; cursor: pointer; }
.dw-stage.nohid .dw-svg .hid { display: none; }
.dw-stage.nodims .dw-svg .dims { display: none; }
.dw-stage.hl-on .dw-svg g.pt:not(.hl) { opacity: 0.32; }
.dw-svg g.pt.hl .vis { stroke: var(--hl); stroke-width: 2.1px; }
.dw-svg g.pt.hl .hid { stroke: var(--hl); stroke-width: 1.1px; }
.dw-svg g.pt.hl .hatch { stroke: var(--hl); }
.dw-svg .dims line { stroke: var(--dim); stroke-width: 0.8px; vector-effect: non-scaling-stroke; }
.dw-svg .dims line.ext { stroke-width: 0.5px; }
.dw-svg .dims text { fill: var(--dim); }
.dw-svg .arrow { fill: var(--dim); }
.dw-svg .vtitle { fill: var(--ink); font-weight: 600; letter-spacing: 0.04em; }
.dw-svg .vsub { fill: var(--hid); }
.dw-svg .meas line { stroke: var(--meas); stroke-width: 1.3px; vector-effect: non-scaling-stroke; }
.dw-svg .meas circle { fill: var(--meas); }
.dw-svg .meas text { fill: var(--meas); font-weight: 600; paint-order: stroke; stroke: rgba(255,255,255,0.9); stroke-width: 3px; vector-effect: non-scaling-stroke; }
.dw-stage.dark .dw-svg .meas text { stroke: rgba(16,19,22,0.9); }
.dw-svg .meas .live { opacity: 0.75; }
.dw-stage.measuring { cursor: crosshair; }
.dw-stage.measuring .dw-svg .hit { cursor: crosshair; }
.dw-layers .toggle { margin: 3px 0; }
.dw-card { border-top: 1px solid var(--line2); border-bottom: 1px solid var(--line); padding: 8px 0; min-height: 64px; }
.dw-card table.t td { padding: 3px 4px; font-size: 12px; }
.dw-card .btn { margin-top: 8px; }
.dw-pid { font: 600 12.5px var(--mono); color: var(--text); margin-bottom: 4px; }
.dw-search { width: 100%; padding: 4px 8px; min-height: 28px; border-radius: 2px; border: 1px solid var(--line2); background: var(--surface); margin-bottom: 8px; }
.dw-bom table.t td { padding: 3px 4px; font-size: 12px; cursor: pointer; }
.dw-bom tr:hover td { background: var(--acc-weak); }
.dw-err { position: absolute; left: 20px; top: 20px; color: var(--bad); }
.dw-key { display: flex; gap: 12px; align-items: center; font-size: 12px; color: var(--dim); }
.dw-key svg { vertical-align: middle; }
@media (max-width: 1200px) { .dw-sheets { grid-template-columns: 160px minmax(0, 1fr); } .dw-info { display: none; } .dw-hlr { grid-template-columns: minmax(0, 1fr); } .dw-hl-side { display: none; } }
@media (max-width: 700px) {
  .dw-top { gap: 8px; padding: 8px 12px; } .dw-top .sub { display: none; }
  .dw-sheets { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .dw-list { grid-auto-flow: column; grid-auto-columns: 132px; overflow-x: auto; overflow-y: hidden; border-right: 0; border-bottom: 1px solid var(--line2); padding: 0; }
  .dw-thumb { border-left: 0; border-bottom: 3px solid transparent; padding: 6px 8px; } .dw-thumb.on { border-bottom-color: var(--acc); }
  .dw-thumb span { display: none; }
  .dw-dl { margin-left: 0; }
}
`;

export async function mount(root, ctx) {
  const { el, tag } = ctx.ui;
  const style = el('style', {}, CSS);
  document.head.append(style);
  const shell = el('div', { class: 'dw' });
  const top = el('div', { class: 'dw-top' });
  const body = el('div', { class: 'dw-body' });
  shell.append(top, body);
  root.append(shell);

  const [meta, bom] = await Promise.all([
    fetch(ctx.asset('assets/sheets_hd/meta.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch(ctx.asset('assets/drawing/bom.json')).then((r) => r.json()),
  ]);
  if (!root.isConnected) { style.remove(); return { unmount() {} }; }
  const fallbackMeta = () => ({ frame_mm: { x0: 20, y0: 10, x1: 410, y1: 287, zones_x: 8, zones_y: 6 }, sheets: ctx.data.sheets.map((s) => ({ id: s.id, sid: s.id.split('_')[1], png: s.png, pdf: s.pdf, svg: s.png, w_mm: 420, h_mm: 297, svg_kb: 0, title_block: { dwg_no: s.title.split(' ')[0], title: s.title.split(' ').slice(1).join(' '), sheet: '', subtitle: 'title block not extracted: run modules/drawings/build_sheet_assets.py' }, hotspots: [], balloons: [] })) });
  const M = meta || fallbackMeta();

  let tab = null, sheets = null, viewer = null;
  const tabSeg = ctx.ui.seg([['sheets', `Sheet set (${M.sheets.length} x A3)`], ['viewer', 'Hidden-line viewer']], 'sheets', (v) => show(v));
  const key = el('div', { class: 'dw-key' });
  key.innerHTML = '<span><svg width="26" height="8"><line x1="0" y1="4" x2="26" y2="4" stroke="#14181e" stroke-width="1.6"/></svg> visible</span>' +
    '<span><svg width="26" height="8"><line x1="0" y1="4" x2="26" y2="4" stroke="#7b8492" stroke-width="1" stroke-dasharray="5 3"/></svg> hidden</span>' +
    '<span><svg width="16" height="12"><rect x="0.5" y="0.5" width="15" height="11" fill="none" stroke="#7b8492"/><path d="M0 12L12 0M4 12L16 0M-4 12L8 0" stroke="#7b8492"/></svg> cut face</span>';
  top.append(el('h1', {}, 'Drawings'), tabSeg, el('span', { class: 'sub' }, 'Concept study, not for build. Sheet set v0.5 (revision ' + ([...new Set(M.sheets.map((x) => (x.title_block && x.title_block.rev) || '?'))].join(', ')) + '); hidden-line viewer from the v0.5 A1 CAD (cad/bcs1_drawing.py), dimensions in mm, hidden lines by OpenCASCADE HLR ', tag('C')), key);

  const linkTo = (view, params) => {
    if (view === 'drawings') { const before = location.hash; ctx.go('drawings', params); if (location.hash === before) applyParams(new URLSearchParams(params)); return; }
    ctx.go(view, Object.keys(params || {}).length ? params : undefined);
  };
  function show(t, opts = {}) {
    if (tab === t && !opts.force) return;
    tab = t;
    tabSeg.set(t);
    key.style.display = t === 'viewer' ? 'flex' : 'none';
    if (t === 'sheets') {
      if (viewer) viewer.el.style.display = 'none';
      if (!sheets) sheets = createSheets(body, ctx, M, { onLink: linkTo, initial: opts.sheet });
      else { sheets.el.style.display = ''; if (opts.sheet) sheets.open(opts.sheet); }
    } else {
      if (sheets) sheets.el.style.display = 'none';
      if (!viewer) viewer = createViewer(body, ctx, bom, { onOpenPart: (id) => ctx.go('spacecraft', { part: id }), initial: opts.viewer });
      else { viewer.el.style.display = ''; if (opts.viewer) viewer.set(opts.viewer); }
    }
  }
  function applyParams(p) {
    if (p.get('tab') === 'viewer' || p.get('cfg') || p.get('part')) {
      const o = {};
      if (p.get('cfg')) o.cfg = p.get('cfg');
      if (p.get('v')) o.v = p.get('v');
      if (p.get('part')) o.part = p.get('part');
      if (viewer) { show('viewer'); viewer.set(o); } else show('viewer', { viewer: o });
    } else if (p.get('sheet')) {
      const sid = p.get('sheet').replace(/^sheet_/, '').split('_')[0].replace(/^BCS1-?/, '').replace(/-/g, '');
      if (sheets) { show('sheets'); sheets.open(sid); } else show('sheets', { sheet: sid });
    } else if (!tab) show('sheets');
  }
  applyParams(ctx.params());
  const offP = ctx.on('params', (p) => applyParams(p));

  return {
    unmount() {
      offP();
      if (sheets) sheets.destroy();
      if (viewer) viewer.destroy();
      style.remove();
      shell.remove();
    },
  };
}
