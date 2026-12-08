// Compactness view (#compact): stowed envelopes to scale, the fold explorer, benchmarks and the honest verdict.
// Numbers come from ctx.data.compact (sim/compact_study.py), ctx.data.design, the CAD drawing exports, and research/08 and 09
// (modules/compact/refdata.js, with tags). No em dash anywhere (project rule).
import { createEnvelopes } from './compact/envelopes3d.js';
import { stow, chain, RAD_X_STACK_M, RAD_LEAF_Z_M, BUS_H_M } from './compact/fold.js';
import { hbars, HB_CSS } from './compact/hbars.js';
import { RIDESHARE, POWER_BENCH, COMPUTE_BENCH, PACKAGING } from './compact/refdata.js';

const CSS = `
.cx { position: absolute; inset: 0; overflow: auto; background: var(--bg); }
.cx-in > * { min-width: 0; }
.cx-in { max-width: 1240px; margin: 0 auto; padding: 24px 32px 48px; }
.cx h1 { margin: 0 0 8px; font-size: 26px; line-height: 1.25; font-weight: 650; letter-spacing: -0.01em; }
.cx h2 { margin: 0 0 8px; font-size: 19px; font-weight: 650; }
.cx h4 { margin: 16px 0 6px; font-size: 13px; font-weight: 650; color: var(--text); letter-spacing: 0; text-transform: none; }
.cx p { margin: 6px 0; color: var(--dim); max-width: 80ch; }
.cx .lede { font-size: 15px; line-height: 1.55; color: var(--text); max-width: 84ch; }
.cx-sec { padding: 24px 0 8px; border-top: 1px solid var(--line); }
.cx-sec:first-child { border-top: 0; padding-top: 0; }
.cx-kv { max-width: 1000px; margin-top: 8px; }
.cx-kv td.v { white-space: nowrap; font-weight: 600; }
.cx-kv td.v.bad { color: var(--bad); }
.cx-kv td.lim { color: var(--dim); font-size: 12.5px; }
.cx-3d { display: grid; grid-template-columns: minmax(0, 1fr) 430px; gap: 24px; align-items: start; }
.cx-canvas { position: relative; height: 470px; overflow: hidden; background: #f3f5f7; border: 1px solid var(--line2); }
.cx-canvas canvas { display: block; }
.cx-labels { position: absolute; inset: 0; pointer-events: none; }
.cx-l3.below { transform: translateY(4px); }
.cx-l3 { font: 11px/1.25 var(--sans); font-variant-numeric: tabular-nums; color: #4a535e; text-align: center; background: rgba(255,255,255,0.86); padding: 1px 5px; border-radius: 2px; white-space: nowrap; border: 1px solid transparent; transform: translateY(-4px); }
.cx-l3 b { display: block; font: 600 11.5px var(--sans); color: #1a1e23; }
.cx-l3 span { display: block; }
.cx-l3.on { border-color: #9aa2ab; color: #1a1e23; }
.cx-l3.scale { background: none; color: #6b7480; }
.cx-l3.plate b { color: #2e7a72; }
.cx-tools { position: absolute; left: 8px; top: 8px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; z-index: 2; }
.cx-tip { position: absolute; z-index: 3; pointer-events: none; background: var(--tip-bg); color: var(--text); border: 1px solid var(--line2); border-radius: 2px; padding: 6px 8px; font: 12px/1.45 var(--sans); font-variant-numeric: tabular-nums; display: none; max-width: 320px; white-space: normal; }
.cx-legend { font-size: 12.5px; max-height: 520px; overflow: auto; }
.cx-legend table.t { font-size: 12px; }
.cx-legend table.t td { padding: 4px 6px; white-space: nowrap; }
.cx-legend table.t td:first-child { white-space: normal; }
.cx-legend tr.on td { background: var(--acc-weak); }
.cx-sw { display: inline-block; width: 9px; height: 9px; margin-right: 6px; vertical-align: 0; }
.cx-fit { margin-top: 8px; font-size: 12.5px; }
.cx-fit .row { display: grid; grid-template-columns: 1fr auto; gap: 6px; padding: 4px 0; border-bottom: 1px solid var(--line); }
.cx-fit .row b { font-variant-numeric: tabular-nums; font-weight: 600; }
.cx-fold { display: grid; grid-template-columns: 330px minmax(0, 1fr); gap: 24px; }
.cx-presets { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 4px; }
.cx-svg { width: 100%; height: 300px; display: block; background: #fbfbfa; border: 1px solid var(--line2); }
.cx-svgwrap { position: relative; }
.cx-svgwrap .cap { position: absolute; left: 10px; top: 8px; font: 12px var(--sans); color: #39424f; pointer-events: none; margin: 0; }
.cx-svgwrap .cap2 { position: absolute; right: 10px; top: 8px; font: 12px var(--sans); color: #39424f; text-align: right; pointer-events: none; }
.cx-playrow { display: flex; gap: 12px; align-items: center; margin-top: 8px; }
.cx-playrow .slider { flex: 1; margin: 0; }
.cx-out { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 0 24px; margin-top: 12px; border-top: 1px solid var(--line2); }
.cx-out .metric { padding: 8px 0; border-bottom: 1px solid var(--line); }
.cx-out .metric .v { font-size: 16px; }
.cx-stackbar { display: flex; height: 24px; overflow: hidden; margin: 8px 0 4px; border: 1px solid var(--line2); }
.cx-stackbar div { height: 100%; position: relative; min-width: 1px; }
.cx-stackkey { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 12px; color: var(--dim); }
.cx-stackkey span b { font-variant-numeric: tabular-nums; color: var(--text); font-weight: 600; }
.cx-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
.cx-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; }
.cx-note { font-size: 12px; color: var(--faint); margin-top: 8px; line-height: 1.5; }
.cx-verdict { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
.cx-verdict ul { margin: 6px 0 0; padding-left: 18px; color: var(--dim); }
.cx-verdict li { margin: 5px 0; }
.cx-verdict li b { color: var(--text); }
.cx-check { font: 12px var(--sans); color: var(--dim); margin-top: 8px; }
.cx-check .ok, .cx-check .bad { font-weight: 650; }
@media (max-width: 1200px) { .cx-3d, .cx-fold, .cx-2, .cx-3, .cx-verdict { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 700px) { .cx-in { padding: 16px 16px 32px; } .cx h1 { font-size: 22px; } .cx-canvas { height: 380px; } .cx table.t { display: block; overflow-x: auto; } .cx-kv td.v { white-space: normal; } }
` + HB_CSS;

// data colours (site/DESIGN.md palette): v0.2 red, v0.3 as modelled orange, v0.3 arithmetic teal, A3 purple, benchmarks grey
const COL = { v02: '#d14b54', A2cad: '#e07b28', A2: '#3d9a90', A3: '#7b5ea7', A: '#c9718a', bench: '#8a929c', v05: '#4e79a7' };

export async function mount(root, ctx) {
  const { ui, data } = ctx;
  const { el, tag, fmt } = ui;
  const C = data.compact;
  const D = data.design;                                   // current design (v0.5): the A1 envelope rows only
  const D3 = (data.v03 && data.v03.design) || D;            // v0.3: the fold study, benchmarks and verdict below are the v0.3 study
  const cfg = Object.fromEntries(C.configs.map((c) => [c.key, c]));
  const style = el('style', {}, CSS);
  document.head.append(style);
  const cleanups = [];
  const scroller = el('div', { class: 'cx' });
  const inner = el('div', { class: 'cx-in' });
  scroller.append(inner);
  root.append(scroller);
  const n0 = (x, d = 0) => fmt.n(x, d);
  const kv = (o) => o;
  const tagOf = (str) => { const m = /\[([PSUCA])(?:\/([PSUCA]))?\]/.exec(str || ''); if (!m) return el('span', { class: 'faint' }, str || ''); const t = tag(m[1]); t.title = str; return m[2] ? el('span', {}, t, tag(m[2])) : t; };
  const mm = (m) => n0(m * 1000, 0);

  // ---------------------------------------------------------------- v0.3 CAD bounds without the star tracker, from the v0.3 drawing exports
  // (assets/drawing_v03, copied from cad/out/v03/drawing by sim/build_site_data.py --cad; assets/drawing is the v0.5 A1 CAD)
  let noTracker = null;
  try {
    const [fr, tp] = await Promise.all(['stowed_front', 'stowed_top'].map((n) => fetch(ctx.asset(`assets/drawing_v03/${n}.json`)).then((r) => r.json())));
    const bounds = (v, skip) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of v.parts) {
        if (skip.includes(p.id)) continue;
        for (const s of p.visible.concat(p.hidden)) { x0 = Math.min(x0, s[0], s[2]); x1 = Math.max(x1, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); y1 = Math.max(y1, s[1], s[3]); }
      }
      return [x0, y0, x1, y1];
    };
    const f0 = bounds(fr, []), t0 = bounds(tp, []);
    const f1 = bounds(fr, ['star_tracker']), t1 = bounds(tp, ['star_tracker']);
    const all = [(f0[2] - f0[0]) / 1000, (t0[3] - t0[1]) / 1000, (f0[3] - f0[1]) / 1000];
    const nt = [(f1[2] - f1[0]) / 1000, (t1[3] - t1[1]) / 1000, (f1[3] - f1[1]) / 1000];
    noTracker = { all, nt, vAll: all[0] * all[1] * all[2], vNt: nt[0] * nt[1] * nt[2] };
  } catch (e) { console.warn('compact: drawing exports not loaded', e); }
  if (!root.isConnected) return { unmount() { style.remove(); } };

  // ---------------------------------------------------------------- items (BCS-1 configurations and benchmarks)
  const bcs = [
    { key: 'v0.2', name: 'BCS-1 v0.2 (4 panels of 1.0 x 0.76 m)', short: 'BCS-1 v0.2', color: COL.v02 },
    { key: 'A2cad', name: 'BCS-1 v0.3 as modelled in CAD', short: 'v0.3 as modelled', color: COL.A2cad },
    { key: 'A2', name: 'BCS-1 v0.3 box arithmetic (no star tracker, no knuckles)', short: 'v0.3 arithmetic', color: COL.A2 },
    { key: 'A3', name: 'A3 projection: v0.3 stacks on a 0.4 x 0.4 x 0.6 m bus', short: 'A3 projection', color: COL.A3 },
  ].map((b) => {
    const c = cfg[b.key];
    return Object.assign(b, { kind: 'bcs', dims: [c.box[0], c.box[1], c.box[2]], mass: c.mass, vol_L: c.vol_L, bulk: c.bulk_kg_m3, tagStr: '[C]',
      src: b.key === 'A2cad' ? 'CAD bounds from the drawing exports (cad/bcs1_drawing.py), compact_study.json' : 'sim/compact_study.py box arithmetic (research/08 s10)' });
  });
  // v0.5 (A1 two-wing): stowed envelope from data/design.json envelope (sim/v05_assemble.py, the deployment study's geometry), whose
  // height includes the 53.3 mm Lightband 15 in stack; the benchmarks' published envelopes carry no separation system, so the
  // comparison box below drops the stack [C]
  const ENV = D.envelope, STACK = data.v05 && data.v05.deployment ? data.v05.deployment.architecture.mlb15.stack_h : 0;
  const D5CAD = ctx.data.v05 && ctx.data.v05.cad && ctx.data.v05.cad.a1_checks;
  const V5 = ENV ? { key: 'v05', name: `BCS-1 v${D.version} A1, without the ${n0(STACK * 1000, 1)} mm Lightband stack`, short: `v${D.version} A1`, color: COL.v05, kind: 'bcs',
    dims: [ENV.dx, ENV.dy, ENV.h - STACK], mass: D.mass_total_kg, tagStr: '[C]', src: 'data/design.json envelope (sim/v05_assemble.py, v05_deploy_arch envelopes), height minus the MLB 15 in stack' } : null;
  if (V5) { V5.vol_L = V5.dims[0] * V5.dims[1] * V5.dims[2] * 1000; V5.bulk = V5.mass / (V5.vol_L / 1000); bcs.unshift(V5); }
  const v5Full = ENV ? { vol_L: ENV.dx * ENV.dy * ENV.h * 1000 } : null;
  if (v5Full) v5Full.bulk = D.mass_total_kg / (v5Full.vol_L / 1000);
  const bench = Object.entries(C.benchmarks).map(([name, b]) => ({ key: 'b:' + name, name, short: name.replace(' (flown)', '').replace('TakeMe2Space ', ''), kind: 'bench', color: COL.bench,
    dims: b.envelope_m, mass: b.mass_kg, vol_L: b.envelope_m[0] * b.envelope_m[1] * b.envelope_m[2] * 1000, bulk: b.bulk_kg_m3, tagStr: b.tag, src: b.tag }));
  const items = [...bcs, ...bench];
  for (const it of items) it.labelLine = `${mm(it.dims[0])} x ${mm(it.dims[1])} x ${mm(it.dims[2])} mm<br>${n0(it.bulk, 0)} kg/m3`;
  bcs.sort((a, b) => b.vol_L - a.vol_L); bench.sort((a, b) => b.vol_L - a.vol_L);

  const ranked = [...bench.map((b) => ({ name: b.name, bulk: b.bulk })), { name: 'v0.3 CAD', bulk: cfg.A2cad.bulk_kg_m3 }].sort((a, b) => a.bulk - b.bulk);
  const rankCad = ranked.findIndex((r) => r.name === 'v0.3 CAD') + 1;
  const ranked5 = V5 ? [...bench.map((b) => ({ name: b.name, bulk: b.bulk })), { name: 'v0.5', bulk: V5.bulk }].sort((a, b) => a.bulk - b.bulk) : null;
  const rank5 = ranked5 ? ranked5.findIndex((r) => r.name === 'v0.5') + 1 : null;
  const benchBulk = bench.map((b) => b.bulk).sort((a, b) => a - b);
  const leastBench = benchBulk[0];
  const leastBenchName = bench.find((b) => b.bulk === leastBench).short;
  const nonCubeBench = bench.filter((b) => b.bulk < 1000).map((b) => b.bulk);
  const bulkNt = noTracker ? cfg.A2cad.mass / noTracker.vNt : null;

  // ---------------------------------------------------------------- header
  const head = el('div', { class: 'cx-sec' });
  head.append(el('h1', {}, 'Compactness: what folding can and cannot buy'),
    V5 ? el('p', { class: 'lede' }, `BCS-1 v${D.version} (A1, two five-panel wings on the 0.4 m bus) stows in ${mm(ENV.dx)} x ${mm(ENV.dy)} x ${mm(ENV.h)} mm including the ${n0(STACK * 1000, 1)} mm Lightband stack `, tag('C'),
      `, inside the SpaceX Half plate with ${n0(ENV.margin_width_mm, 1)} mm of width and ${n0(ENV.margin_height_mm, 1)} mm of height to spare. Counted like the benchmarks (the bounding box of the satellite, no separation system: ${mm(V5.dims[0])} x ${mm(V5.dims[1])} x ${mm(V5.dims[2])} mm, ${n0(V5.vol_L)} L), its bulk density is ${n0(V5.bulk)} kg/m3 `, tag('C'),
      `, rank ${rank5} of ${ranked5.length} (1 = least dense). `, el('b', {}, rank5 === 1 ? `v${D.version} is still the least dense.` : `v${D.version} is denser than ${rank5 - 1} of the ${bench.length} benchmarks.`),
      ` The envelope comes from the deployment study's A1 geometry (sim/v05_deploy_arch.py); the v0.5 A1 CAD gives the same box (${(() => { const e = D5CAD && D5CAD.envelope; return e ? `${e.dx_mm.toFixed(1)} x ${e.dy_mm.toFixed(1)} x ${e.height_mm.toFixed(1)} mm, check E1 of cad/bcs1_a1_checks.py` : 'check E1 of cad/bcs1_a1_checks.py'; })()}) `, tag('C'), '. The rest of this page is the v0.3 study.') : null,
    el('p', { class: 'lede' }, `As modelled in CAD, BCS-1 v0.3 stows in ${mm(cfg.A2cad.box[0])} x ${mm(cfg.A2cad.box[1])} x ${mm(cfg.A2cad.box[2])} mm = ${n0(cfg.A2cad.vol_L)} L, `,
      tag('C'), ` down from ${n0(cfg['v0.2'].vol_L)} L for v0.2. Its bulk density of ${n0(cfg.A2cad.bulk_kg_m3)} kg/m3 still ranks ${rankCad} of ${ranked.length} (1 = least dense) among the ${bench.length} flown or published 14 to 120 kg satellites sized in research/09 (${n0(leastBench)} to ${n0(Math.max(...nonCubeBench))} kg/m3 excluding the 6U cubesat): `,
      el('b', {}, rankCad === 1 ? 'v0.3 is still the least dense of the eight as modelled.' : `v0.3 is not the least dense (rank ${rankCad}).`),
      ` The fold made it ${n0(cfg.A2cad.bulk_kg_m3 / cfg['v0.2'].bulk_kg_m3, 1)} times denser than v0.2; it did not make it a lead. Nothing here is built or measured.`));
  // stowage summary as a captioned table (quantity, value with unit and tag, reference), not tiles
  const kvRows = [
    ...(V5 ? [
      kv({ label: `v${D.version} stowed envelope, incl. Lightband stack`, value: n0(v5Full.vol_L), unit: 'L', tag: 'C', limit: `${mm(ENV.dx)} x ${mm(ENV.dy)} x ${mm(ENV.h)} mm; Half plate width 528.68, height 891.7 mm [P]; ${ENV.fits ? 'fits' : 'does not fit'}`, state: ENV.fits ? 'ok' : 'bad' }),
      kv({ label: `v${D.version} without the stack (as the benchmarks)`, value: n0(V5.vol_L), unit: 'L', tag: 'C', limit: `${mm(V5.dims[0])} x ${mm(V5.dims[1])} x ${mm(V5.dims[2])} mm` }),
      kv({ label: `Bulk density v${D.version}`, value: n0(V5.bulk), unit: 'kg/m3', tag: 'C', limit: `${n0(v5Full.bulk)} kg/m3 with the stack; benchmarks ${n0(leastBench)} to ${n0(Math.max(...nonCubeBench))}`, state: V5.bulk < leastBench ? 'bad' : '' }),
    ] : []),
    kv({ label: 'v0.3 stowed box, CAD', value: n0(cfg.A2cad.vol_L), unit: 'L', tag: 'C', limit: `${mm(cfg.A2cad.box[0])} x ${mm(cfg.A2cad.box[1])} x ${mm(cfg.A2cad.box[2])} mm; tracker projects 100 mm on -x` }),
    kv({ label: 'v0.3 box arithmetic', value: n0(cfg.A2.vol_L), unit: 'L', tag: 'C', limit: `${mm(cfg.A2.box[0])} x ${mm(cfg.A2.box[1])} x ${mm(cfg.A2.box[2])} mm, compact_study` }),
    noTracker ? kv({ label: 'CAD without star tracker', value: n0(noTracker.vNt * 1000), unit: 'L', tag: 'C', limit: `${mm(noTracker.nt[0])} x ${mm(noTracker.nt[1])} x ${mm(noTracker.nt[2])} mm; the 10 mm over 571 is hinge knuckles` }) : null,
    kv({ label: 'Bulk density v0.3 (CAD)', value: n0(cfg.A2cad.bulk_kg_m3), unit: 'kg/m3', tag: 'C', limit: `benchmarks ${n0(leastBench)} to ${n0(Math.max(...nonCubeBench))} (6U: ${n0(Math.max(...benchBulk))})`, state: rankCad === 1 ? 'bad' : '' }),
    kv({ label: 'Mass held for density', value: n0(cfg.A2cad.mass, 2), unit: 'kg', tag: 'C', limit: `v0.3 total incl. ${Math.round(100 * D3.growth_margin)} % growth [A]; v0.2 ${n0(cfg['v0.2'].mass, 2)} kg` }),
    kv({ label: 'No-array floor', value: n0(C.floor_no_array_L), unit: 'L', tag: 'C', limit: 'bus plus radiator stack: no array option goes below it' }),
  ].filter(Boolean);
  const met = el('div', { class: 'cx-kv' }, ui.tabcap(`Stowed envelope and bulk density, v${D.version} and v0.3.`, `v${D.version}: data/design.json envelope, mass ${n0(D.mass_total_kg, 2)} kg [C]; v0.3: sim/compact_study.py and the CAD drawing exports, mass ${n0(cfg.A2cad.mass, 2)} kg. The right column gives the dimensions, comparison or limit.`),
    el('table', { class: 't' }, el('thead', {}, el('tr', {}, el('th', {}, 'Quantity'), el('th', { class: 'num' }, 'Value'), el('th', {}, 'Dimensions, comparison or limit'))),
      el('tbody', {}, kvRows.map((r) => el('tr', {}, el('td', {}, r.label), el('td', { class: 'num v ' + (r.state || '') }, `${r.value} ${r.unit}`, r.tag ? tag(r.tag) : null), el('td', { class: 'lim' }, r.limit || 'none'))))));
  head.append(met);
  if (noTracker) {
    const okCad = Math.abs(noTracker.vAll * 1000 - cfg.A2cad.vol_L) / cfg.A2cad.vol_L < 0.005;
    head.append(el('div', { class: 'cx-check' }, 'check: CAD box recomputed here from the drawing exports ', el('span', { class: okCad ? 'ok' : 'bad' }, okCad ? 'PASS' : 'FAIL'),
      `: ${n0(noTracker.vAll * 1000, 1)} L against ${n0(cfg.A2cad.vol_L, 1)} L in compact_study.json (limit 0.5 %)`));
  }
  if (V5 && cfg['v0.5ex']) {
    const ok5 = Math.abs(V5.vol_L - cfg['v0.5ex'].vol_L) / cfg['v0.5ex'].vol_L < 0.005 && Math.abs(v5Full.vol_L - cfg['v0.5'].vol_L) / cfg['v0.5'].vol_L < 0.005;
    head.append(el('div', { class: 'cx-check' }, `check: v${D.version} boxes recomputed here from design.json `, el('span', { class: ok5 ? 'ok' : 'bad' }, ok5 ? 'PASS' : 'FAIL'),
      `: ${n0(V5.vol_L, 1)} and ${n0(v5Full.vol_L, 1)} L against ${n0(cfg['v0.5ex'].vol_L, 1)} and ${n0(cfg['v0.5'].vol_L, 1)} L in compact_study.json (limit 0.5 %)`));
  }
  inner.append(head);

  // ---------------------------------------------------------------- 3D envelopes
  const s3 = el('div', { class: 'cx-sec' });
  s3.append(el('h2', {}, 'Stowed envelopes to scale'),
    el('p', {}, 'Front row: BCS-1 configurations. Back row: the benchmark satellites as published. Height is above the launch interface. Drag to orbit, scroll to zoom, hover a box for its numbers. The rideshare mode puts one BCS-1 box inside a SpaceX plate volume.'));
  const g3 = el('div', { class: 'cx-3d' });
  const cv = el('div', { class: 'cx-canvas' });
  const tools = el('div', { class: 'cx-tools' });
  const tip = el('div', { class: 'cx-tip' });
  cv.append(tools, tip);
  const side = el('div', { class: 'cx-legend' });
  g3.append(cv, side);
  s3.append(g3, ui.figcap('Stowed envelopes to scale.', 'Front row: BCS-1 configurations; back row: benchmark satellites as published; boxes are bounding envelopes above the launch interface. In Rideshare fit, one BCS-1 box inside a SpaceX plate volume. Sources: sim/compact_study.py, research/09.'));
  inner.append(s3);
  const env = createEnvelopes(cv, ctx.THREE, ui);
  cleanups.push(() => env.dispose());
  let mode = 'lineup', plateKey = 'all', fitKey = 'A2cad';
  const modeSeg = ui.seg([['lineup', 'Line-up'], ['fit', 'Rideshare fit']], mode, (v) => { mode = v; render3d(); });
  tools.append(modeSeg);
  const fitTools = el('div', { style: { display: 'none', gap: '8px', flexWrap: 'wrap' } });
  const plateSeg = ui.seg([['all', 'All five'], ...RIDESHARE.plates.map((p) => [p.key, p.name.replace(' plate', '')])], plateKey, (v) => { plateKey = v; render3d(); });
  if (V5) fitKey = 'v05';
  const cfgSeg = ui.seg([...(V5 ? [['v05', `v${D.version}`]] : []), ['v0.2', 'v0.2'], ['A2cad', 'v0.3 CAD'], ['A2', 'v0.3 arith.'], ['A3', 'A3']], fitKey, (v) => { fitKey = v; render3d(); });
  fitTools.append(plateSeg, cfgSeg);
  tools.append(fitTools);

  function legend() {
    side.innerHTML = '';
    if (mode === 'lineup') {
      const rows = items.map((it) => {
        const tr = el('tr', { 'data-k': it.key }, el('td', {}, el('span', { class: 'cx-sw', style: { background: it.color } }), it.short),
          el('td', { class: 'num' }, `${mm(it.dims[0])}x${mm(it.dims[1])}x${mm(it.dims[2])}`), el('td', { class: 'num' }, n0(it.vol_L)), el('td', { class: 'num' }, n0(it.mass, 1)),
          el('td', { class: 'num' }, n0(it.bulk)), el('td', { title: it.src }, it.kind === 'bcs' ? tag('C') : tagOf(it.tagStr)));
        tr.addEventListener('mouseenter', () => env.highlight(it.key));
        tr.addEventListener('mouseleave', () => env.highlight(null));
        return tr;
      });
      const t = el('table', { class: 't' }, el('thead', {}, el('tr', {}, ['', 'box mm', 'L', 'kg', 'kg/m3', 'tag'].map((h) => el('th', {}, h)))), el('tbody', {}, rows));
      side.append(el('h4', { style: { marginTop: 0 } }, 'Envelopes, mass, bulk density'), t,
        el('div', { class: 'cx-note' }, 'BCS-1 boxes are [C] from sim/compact_study.py and the CAD; benchmark masses and envelopes carry the tag of their source in research/09 ([P] primary, [S] secondary, [U] uncertain). Bulk density = mass over the stowed bounding box; the metric is ours, no source defines it (research/09 s1).'));
    } else if (plateKey === 'all') {
      const it = items.find((i) => i.key === fitKey);
      const [a, b, h] = it.dims.map((x) => x * 1000);
      const along = Math.max(a, b), across = Math.min(a, b);
      const cell = (m) => el('b', { class: m >= 0 ? 'ok' : 'bad', style: { fontFamily: 'var(--mono)' } }, (m >= 0 ? '+' : '') + n0(m));
      const t = el('table', { class: 't' }, el('thead', {}, el('tr', {}, ['plate', 'height', 'length', 'width at interface'].map((x) => el('th', {}, x)))),
        el('tbody', {}, RIDESHARE.plates.map((p) => el('tr', {}, el('td', {}, p.name.replace(' plate', '')), el('td', { class: 'num' }, cell(p.x - h)), el('td', { class: 'num' }, cell(p.z - along)), el('td', { class: 'num' }, cell(p.yInt - across))))));
      side.append(el('h4', { style: { marginTop: 0 } }, `${it.short}: margin to each plate volume, mm `), t,
        el('p', {}, `Box ${n0(a)} x ${n0(b)} x ${n0(h)} mm, longer side along Z_PL [C]. A negative width margin at the interface is not a proven clash (the volume widens with height) and a positive one is not a proven fit (no CAD clearance, release hardware height unknown).`),
        el('div', { class: 'cx-note' }, `${RIDESHARE.caveat} Source: ${RIDESHARE.src}.`));
    } else {
      const plate = RIDESHARE.plates.find((p) => p.key === plateKey);
      const it = items.find((i) => i.key === fitKey);
      const [a, b, h] = it.dims.map((x) => x * 1000);
      const along = Math.max(a, b), across = Math.min(a, b);
      const rows = [
        ['Height above interface', h, plate.x, 'X_PL'],
        ['Length (longer side along Z_PL)', along, plate.z, 'Z_PL'],
        ['Width at the interface', across, plate.yInt, 'Y_PL at interface'],
      ];
      const box = el('div', { class: 'cx-fit' });
      box.append(el('h4', { style: { marginTop: 0 } }, `${it.short} in the ${plate.name}`));
      for (const [lab, v, lim, nm] of rows) {
        const m = lim - v;
        box.append(el('div', { class: 'row' }, el('span', {}, lab, ' ', el('span', { class: 'faint' }, `${n0(v)} mm against ${nm} ${n0(lim, 2)} mm`), ' ', tag('C')),
          el('b', { class: m >= 0 ? 'ok' : 'bad' }, (m >= 0 ? 'margin ' : 'over by ') + n0(Math.abs(m)) + ' mm')));
      }
      const wOk = across <= plate.yInt;
      const widthNote = wOk ? 'Fits the printed numbers on all three axes.' : (across <= plate.yArc
        ? `The width exceeds the printed width at the interface; the volume widens with height (to ${n0(plate.yArc, 2)} mm at the arc), but the width at a given height is not printed and the stowed panels start at the interface plane, so this is not shown to fit.`
        : 'The width exceeds even the width at the arc: it does not fit.');
      box.append(el('p', {}, widthNote), el('div', { class: 'cx-note' }, `${RIDESHARE.caveat} Source: ${RIDESHARE.src}. Mass and CG limits of the interfaces are not checked here.`),
        el('div', { class: 'cx-note' }, `This plate serves: ${plate.used}.`));
      side.append(box);
    }
  }
  function render3d() {
    fitTools.style.display = mode === 'fit' ? 'flex' : 'none';
    if (mode === 'lineup') env.lineup(items);
    else if (plateKey === 'all') env.fitAll(RIDESHARE.plates, items.find((i) => i.key === fitKey));
    else env.fit(RIDESHARE.plates.find((p) => p.key === plateKey), items.find((i) => i.key === fitKey));
    legend();
  }
  env.onHover = (key, e) => {
    side.querySelectorAll('tr[data-k]').forEach((tr) => tr.classList.toggle('on', tr.dataset.k === key));
    if (!key) { tip.style.display = 'none'; return; }
    const it = items.find((i) => i.key === key.split(':')[0]);
    if (!it || !e) return;
    tip.innerHTML = `<b style="color:${it.color}">${it.name}</b><br>${mm(it.dims[0])} x ${mm(it.dims[1])} x ${mm(it.dims[2])} mm = ${n0(it.vol_L)} L<br>` +
      `${n0(it.mass, 2)} kg, ${n0(it.bulk)} kg/m3<br><span style="color:var(--faint)">${it.kind === 'bcs' ? '[C] ' + it.src : it.src}</span>`;
    const r = cv.getBoundingClientRect();
    tip.style.display = 'block';
    tip.style.left = Math.min(e.clientX - r.left + 14, r.width - 330) + 'px';
    tip.style.top = Math.min(e.clientY - r.top + 12, r.height - 90) + 'px';
  };
  render3d();

  // ---------------------------------------------------------------- fold explorer
  const sf = el('div', { class: 'cx-sec' });
  sf.append(el('h2', {}, 'Fold explorer: the stowed box follows the formula'),
    el('p', {}, 'Each face stack is h = g0 + n t + (n - 1) g. The box is X = max(bus + 71 mm radiator stack, panel width), Y = bus + 2 h, Z = max(660 mm radiator leaf, panel height). Area is conserved: however the panels fold, the stacks hold at least A (t + g). The chain below is drawn to scale from the same numbers (x-y section of one face, fold angle 0 = stowed, 180 = flat).'));
  const fold = el('div', { class: 'cx-fold' });
  const ctl = el('div', {});
  const right = el('div', {});
  fold.append(ctl, right);
  sf.append(fold);
  inner.append(sf);

  const PRE = {
    'v0.2': { t: data.design_v02.array_panel_t_mm ?? 15.8, g: data.design_v02.array_gap_mm ?? 12, n: 2, A: data.design_v02.array_area_m2, s: data.design_v02.bus_dims_m ? data.design_v02.bus_dims_m[0] : 0.5, w: 1.0, g0: 20, mass: C.mass_v02_kg, ref: 'v0.2' },
    A: { t: 15.8, g: 12, n: 5, A: D3.array_area_m2, s: D3.bus_dims_m[0], w: 0.5, g0: D3.array_standoff_mm, mass: cfg.A.mass, ref: 'A' },
    A2: { t: D3.array_panel_t_mm, g: D3.array_gap_mm, n: D3.panels_per_face, A: D3.array_area_m2, s: D3.bus_dims_m[0], w: 0.5, g0: D3.array_standoff_mm, mass: D3.mass_total_kg, ref: 'A2' },
    A3: { t: D3.array_panel_t_mm, g: D3.array_gap_mm, n: D3.panels_per_face, A: D3.array_area_m2, s: 0.4, w: 0.5, g0: D3.array_standoff_mm, mass: cfg.A3.mass, ref: 'A3' },
  };
  const P = Object.assign({ theta: 0 }, PRE.A2);
  let activePreset = 'A2';
  const presetBtns = {};
  const pres = el('div', { class: 'cx-presets' });
  for (const [k, lab] of [['v0.2', 'v0.2 baseline'], ['A', 'A: 15.8 mm'], ['A2', 'A2 = v0.3'], ['A3', 'A3: 0.4 m bus']]) {
    presetBtns[k] = el('button', { class: 'btn', onclick: () => applyPreset(k) }, lab);
    pres.append(presetBtns[k]);
  }
  ctl.append(el('h4', { style: { marginTop: 0 } }, 'Presets (sim/compact_study.py configurations)'), pres);
  const sliders = {};
  const mk = (key, opt) => { const s = ui.slider(Object.assign({ value: P[key], onInput: (v) => { P[key] = v; activePreset = null; refresh(); } }, opt)); sliders[key] = s; ctl.append(s); };
  mk('t', { label: 'Panel thickness t', min: 2, max: 20, step: 0.2, unit: 'mm', fmt: (v) => v.toFixed(1) });
  mk('g', { label: 'Gap between panels g', min: 0, max: 15, step: 0.5, unit: 'mm', fmt: (v) => v.toFixed(1) });
  mk('n', { label: 'Panels per face n', min: 1, max: 8, step: 1, unit: '', fmt: (v) => v.toFixed(0) });
  mk('A', { label: 'Array area A', min: 1, max: 6, step: 0.01, unit: 'm2', fmt: (v) => v.toFixed(2) });
  mk('s', { label: 'Bus width (square face, 0.6 m tall)', min: 0.3, max: 0.7, step: 0.01, unit: 'm', fmt: (v) => v.toFixed(2) });
  mk('w', { label: 'Panel width (along x)', min: 0.3, max: 1.2, step: 0.01, unit: 'm', fmt: (v) => v.toFixed(2) });
  mk('g0', { label: 'First-panel stand-off g0', min: 0, max: 40, step: 1, unit: 'mm', fmt: (v) => v.toFixed(0), tagged: 'A' });
  ctl.append(el('div', { class: 'cx-note' }, `Mass for bulk density is held at the preset's total (${n0(P.mass, 2)} kg now) [C]; in reality thickness and hinge count change it. Panel BOL power uses ${D3.array_bol_w_m2} W/m2 `, tag('A'), `: ${PACKAGING.bol_w_m2_note}.`));
  const massNote = ctl.lastChild;

  const svgWrap = el('div', { class: 'cx-svgwrap' });
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'cx-svg');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const cap = el('div', { class: 'cap' });
  const cap2 = el('div', { class: 'cap2' });
  svgWrap.append(svg, cap, cap2);
  const play = el('button', { class: 'btn' }, 'Play');
  const thS = ui.slider({ label: 'Fold angle', min: 0, max: 180, step: 1, value: 0, unit: 'deg', fmt: (v) => v.toFixed(0), onInput: (v) => { P.theta = v * Math.PI / 180; playing = false; play.textContent = 'Play'; drawChain(); } });
  const exS = ui.toggle('Exaggerate thickness x4 (not to scale)', false, () => drawChain());
  const pr = el('div', { class: 'cx-playrow' }, play, thS, exS);
  const out = el('div', { class: 'cx-out' });
  const stackbar = el('div', { class: 'cx-stackbar' });
  const stackkey = el('div', { class: 'cx-stackkey' });
  const chk = el('div', { class: 'cx-check' });
  const sweepHost = el('div', {});
  right.append(svgWrap, pr, out, el('h4', {}, 'Where the stowed volume goes'), stackbar, stackkey, chk, el('h4', {}, 'Stowed box against panel thickness (current n, A, bus, panel width)'), sweepHost);

  let playing = false, dir = 1;
  play.addEventListener('click', () => { playing = !playing; play.textContent = playing ? 'Pause' : 'Play'; });
  const stopAnim = ui.loop((dt) => {
    if (!playing) return;
    P.theta += dir * dt * 0.9;
    if (P.theta >= Math.PI) { P.theta = Math.PI; dir = -1; }
    if (P.theta <= 0) { P.theta = 0; dir = 1; }
    thS.set(P.theta * 180 / Math.PI);
    drawChain();
  });
  cleanups.push(stopAnim);

  let vb = null;
  function drawChain() {
    const ex = exS.input.checked ? 4 : 1;
    const q = Object.assign({}, P, { t: P.t * ex, g: P.g * ex, g0: P.g0 * ex });
    const panels = chain(q, P.theta);
    const st = stow(q);
    let x0 = Infinity, y0 = 0, x1 = -Infinity, y1 = -Infinity;
    for (const pnl of panels) for (const [x, y] of pnl) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const busX0 = P.w / 2 - P.s / 2, busX1 = P.w / 2 + P.s / 2;
    x0 = Math.min(x0, busX0); x1 = Math.max(x1, busX1);
    y1 = Math.max(y1, st.h);
    const padX = (x1 - x0) * 0.08 + 0.05, padY = Math.max((y1 - y0) * 0.25, 0.04);
    const W = svg.clientWidth || 800, H = svg.clientHeight || 300;
    let bx = x0 - padX - 0.12, by = -(y1 + padY), bw = (x1 - x0) + 2 * padX + 0.12, bh = (y1 - y0) + padY + 0.08 + padY * 0.3;
    if (bw / bh < W / H) { const nw = bh * W / H; bx -= (nw - bw) / 2; bw = nw; } else { const nh = bw * H / W; by -= (nh - bh) / 2; bh = nh; }
    const target = [bx, by, bw, bh];
    vb = vb ? vb.map((v, i) => v + (target[i] - v) * 0.25) : target;
    svg.setAttribute('viewBox', vb.join(' '));
    const px = vb[2] / W;                    // metres per pixel
    const parts = [];
    // bus face block, hatched (section)
    parts.push(`<defs><pattern id="cxh" patternUnits="userSpaceOnUse" width="${8 * px}" height="${8 * px}" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="${8 * px}" stroke="#8a94a3" stroke-width="${px}"/></pattern></defs>`);
    parts.push(`<rect x="${busX0}" y="0" width="${P.s}" height="0.12" fill="url(#cxh)" stroke="#2b3440" stroke-width="${1.4 * px}"/>`);
    parts.push(`<text x="${busX0 + 6 * px}" y="${0.12 - 6 * px}" font-size="${11 * px}" fill="#39424f" font-family="monospace">bus face (+y), ${n0(P.s * 1000)} mm</text>`);
    // stowed ghost stack outline
    parts.push(`<rect x="0" y="${-st.h}" width="${P.w}" height="${st.h - P.g0 * ex * 1e-3}" fill="none" stroke="#9aa6b6" stroke-dasharray="${4 * px} ${3 * px}" stroke-width="${px}"/>`);
    // stack height dimension (stowed)
    const dx = -18 * px;
    parts.push(`<line x1="${dx}" y1="0" x2="${dx}" y2="${-st.h}" stroke="#c2410c" stroke-width="${1.2 * px}"/>`,
      `<line x1="${dx - 5 * px}" y1="0" x2="${5 * px}" y2="0" stroke="#c2410c" stroke-width="${px}"/>`,
      `<line x1="${dx - 5 * px}" y1="${-st.h}" x2="${5 * px}" y2="${-st.h}" stroke="#c2410c" stroke-width="${px}"/>`,
      `<text x="${dx - 6 * px}" y="${-st.h / 2}" font-size="${11 * px}" fill="#c2410c" text-anchor="end" dominant-baseline="middle" font-family="monospace">h ${n0(st.h * 1000 / ex, 1)} mm</text>`);
    panels.forEach((pnl, j) => {
      const d = pnl.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${-y}`).join(' ') + 'Z';
      parts.push(`<path d="${d}" fill="${j % 2 ? '#1e3a5f' : '#24507f'}" stroke="#0b1b2e" stroke-width="${px}"/>`);
    });
    for (const [hx, hy] of panels.hinges) parts.push(`<circle cx="${hx}" cy="${-hy}" r="${3 * px}" fill="#f59e0b" stroke="#7c4a03" stroke-width="${0.8 * px}"/>`);
    svg.innerHTML = parts.join('');
    cap.textContent = `fold angle ${n0(P.theta * 180 / Math.PI)} deg, ${P.n} panels of ${n0(P.w * 1000)} x ${n0(st.pz * 1000)} mm, pitch ${n0((P.t + P.g), 1)} mm`;
    cap2.textContent = `chain length flat ${n0(P.n * P.w * 1000)} mm\n` + (ex > 1 ? 'thickness exaggerated x4' : 'to scale');
    if (vb && target.some((v, i) => Math.abs(v - vb[i]) > 1e-4 * Math.max(1, Math.abs(v)))) requestAnimationFrame(() => { if (!playing && root.isConnected) drawChain(); });
  }

  let sweep = null;
  function refresh() {
    const st = stow(P);
    for (const [k, b] of Object.entries(presetBtns)) b.classList.toggle('on', k === activePreset);
    massNote.firstChild.textContent = `Mass for bulk density is held at the preset's total (${n0(P.mass, 2)} kg now) [C]; in reality thickness and hinge count change it. Panel BOL power uses ${D3.array_bol_w_m2} W/m2 `;
    const pBol = P.A * D3.array_bol_w_m2;
    out.innerHTML = '';
    out.append(
      ui.metric({ label: 'Face stack h', value: n0(st.h * 1000, 1), unit: 'mm', tag: 'C', limit: `${n0(P.g0)} + ${P.n} x ${n0(P.t, 1)} + ${P.n - 1} x ${n0(P.g, 1)}` }),
      ui.metric({ label: 'Stowed box X x Y x Z', value: `${mm(st.X)} x ${mm(st.Y)} x ${mm(st.Z)}`, unit: 'mm', tag: 'C', limit: (st.overhangX ? 'panel overhangs in x; ' : '') + (st.overhangZ ? 'panel taller than the 660 mm leaf' : (st.overhangX ? '' : 'no overhang')) }),
      ui.metric({ label: 'Stowed volume', value: n0(st.V * 1000, 1), unit: 'L', tag: 'C', limit: `v0.2 ${n0(cfg['v0.2'].vol_L)} L; no-array floor ${n0(st.noArray * 1000)} L` }),
      ui.metric({ label: 'Bulk density', value: n0(P.mass / st.V), unit: 'kg/m3', tag: 'C', limit: `least dense benchmark ${n0(leastBench)} (${leastBenchName})`, state: P.mass / st.V < leastBench ? 'bad' : 'ok' }),
      ui.metric({ label: 'Array stacks vs A (t + g)', value: `${n0(st.stacks * 1000, 1)} / ${n0(st.floorA * 1000, 1)}`, unit: 'L', tag: 'C', limit: `stack minus floor ${n0((st.stacks - st.floorA) * 1000, 2)} L = 2 F (g0 - g)`, state: st.stacks >= st.floorA - 1e-12 ? '' : 'bad' }),
      ui.metric({ label: 'Array packaging', value: n0(pBol / 1000 / st.stacks, 1), unit: 'kW/m3', tag: 'C', limit: `rigid SOA ${PACKAGING.nasa_soa_kw_m3.v} [P]; flexible ${PACKAGING.flexible_kw_m3.v[0]} to ${PACKAGING.flexible_kw_m3.v[1]} [P]; BOL ${n0(pBol)} W` }),
    );
    // where the volume goes
    const segs = [
      ['No-array floor (bus + radiator stack)', st.noArray, '#8a929c'],
      ['Area-conservation floor A (t + g)', st.floorA, '#3d9a90'],
      ['Stack overhead 2 F (g0 - g)', Math.max(0, st.stacks - st.floorA), '#b8901a'],
      ['Empty envelope (overhang, corners)', st.rest, '#d14b54'],
    ];
    stackbar.innerHTML = ''; stackkey.innerHTML = '';
    for (const [lab, v, c] of segs) {
      stackbar.append(el('div', { style: { width: (100 * v / st.V) + '%', background: c }, title: `${lab}: ${n0(v * 1000, 1)} L` }));
      stackkey.append(el('span', {}, el('span', { class: 'cx-sw', style: { background: c } }), lab, ': ', el('b', {}, n0(v * 1000, 1) + ' L'), ` (${n0(100 * v / st.V, 0)} %)`));
    }
    // live reproduction of compact_study.json for the presets (a check that fails if this arithmetic drifts from the study)
    if (activePreset) {
      const ref = cfg[PRE[activePreset].ref];
      const okv = Math.abs(st.V - ref.vol_m3) / ref.vol_m3 < 0.005;
      chk.innerHTML = '';
      chk.append('check: this page reproduces compact_study.json for ', el('b', {}, activePreset), ': ', el('span', { class: okv ? 'ok' : 'bad' }, okv ? 'PASS' : 'FAIL'),
        ` ${n0(st.V * 1000, 1)} L against ${n0(ref.vol_L, 1)} L (limit 0.5 %)`);
    } else chk.textContent = 'custom parameters: no study value to compare with';
    // sweep chart
    const ts = []; for (let t = 2; t <= 20.001; t += 0.5) ts.push(+t.toFixed(2));
    const vol = (t, g) => stow(Object.assign({}, P, { t, g })).V * 1000;
    const lb = (t) => (stow(P).noArray + P.A * (t + P.g) * 1e-3) * 1000;
    const series = [
      { x: ts, y: ts.map((t) => vol(t, P.g)), color: 'var(--d-blue)', label: `box, gap ${n0(P.g, 1)} mm`, unit: 'L', width: 2 },
      { x: ts, y: ts.map(lb), color: 'var(--d-teal)', label: 'lower bound: floor + A (t + g)', unit: 'L', dash: [5, 4] },
      { x: [P.t], y: [st.V * 1000], color: 'var(--d-orange)', label: 'current', unit: 'L', points: true, r: 4, width: 0.01 },
    ];
    const opts = { series, hlines: [{ y: cfg['v0.2'].vol_L, color: 'var(--d-red)', label: `v0.2 ${n0(cfg['v0.2'].vol_L)} L` }, { y: st.noArray * 1000, color: 'var(--faint)', label: `no-array floor ${n0(st.noArray * 1000)} L` }],
      xlabel: 'panel thickness t (mm)', ylabel: 'stowed box (L)', ylim: [100, Math.max(520, ...series[0].y) * 1.05], xlim: [2, 20], height: 220, fmtY: (y) => y.toFixed(1) };
    if (!sweep) sweep = ctx.plot.line(sweepHost, opts); else sweep.update(opts);
    drawChain();
  }
  function applyPreset(k) {
    Object.assign(P, PRE[k]);
    activePreset = k;
    for (const key of ['t', 'g', 'n', 'A', 's', 'w', 'g0']) sliders[key].set(P[key]);
    refresh();
  }
  cleanups.push(() => sweep && sweep.destroy());
  const offR = ui.onResize(svg, () => { vb = null; drawChain(); });
  cleanups.push(offR);
  applyPreset('A2');

  // ---------------------------------------------------------------- benchmarks
  const sb = el('div', { class: 'cx-sec' });
  sb.append(el('h2', {}, 'Benchmarks'), el('p', {}, 'Bulk density and compute per kg are metrics no source defines; they are ours (research/09 s1). Specific power is shown on each satellite\'s own published basis, which differ: compare EOL with EOL.'));
  const b3 = el('div', { class: 'cx-3' });
  const c1 = el('div', {}), c2 = el('div', {}), c3 = el('div', {});
  b3.append(c1, c2, c3);
  sb.append(b3);
  inner.append(sb);
  // (1) bulk density
  const dens = [
    ...bench.map((b) => ({ label: b.short, value: b.bulk, color: COL.bench, tag: b.tagStr.split(' ')[0].replace(/[[\]]/g, ''), note: b.tagStr })),
    V5 ? { label: `BCS-1 v${D.version} (A1, no stack)`, value: V5.bulk, color: COL.v05, tag: 'C', strong: true, note: V5.src } : null,
    { label: 'BCS-1 v0.2', value: cfg['v0.2'].bulk_kg_m3, color: COL.v02, tag: 'C', strong: true },
    { label: 'BCS-1 v0.3 as modelled', value: cfg.A2cad.bulk_kg_m3, color: COL.A2cad, tag: 'C', strong: true },
    bulkNt ? { label: 'v0.3 CAD, tracker recessed', value: bulkNt, color: COL.A2cad, tag: 'C', note: 'CAD bounds without the star tracker, from the drawing exports' } : null,
    { label: 'v0.3 arithmetic box', value: cfg.A2.bulk_kg_m3, color: COL.A2, tag: 'C' },
    { label: 'A3 projection (not a design)', value: cfg.A3.bulk_kg_m3, color: COL.A3, tag: 'C' },
  ].filter(Boolean).sort((a, b) => b.value - a.value);
  c1.append(el('h4', { style: { marginTop: 0 } }, 'Stowed bulk density (kg/m3)'));
  hbars(c1, { rows: dens, log: true, min: 100, max: 3000, fmt: (v) => n0(v), unit: '', axisLabel: 'kg/m3, log' });
  c1.append(el('div', { class: 'cx-note' }, `Benchmark envelopes are as published; masses for IMS-1 come from a search summary [U]. The A3 projection packs the 19 internal parts by volume only (fill ${fmt.pct(data.fill.packing['0.4 x 0.4 x 0.6 m'].fill_vs_interior, 0)} of the interior), with no thermal, harness or structure rerun.`));
  // (2) specific power
  const mV3 = D3.mass_total_kg;
  const pw = [
    { label: 'BCS-1 v0.3, array BOL', value: D3.array_area_m2 * D3.array_bol_w_m2 / mV3, color: COL.A2cad, tag: 'C', strong: true, note: `${n0(D3.array_area_m2 * D3.array_bol_w_m2)} W BOL [C] over ${n0(mV3, 2)} kg` },
    { label: 'BCS-1 v0.3, array EOL worst day', value: D3.sizing.need_array_w / mV3, color: COL.A2cad, tag: 'C', strong: true, note: `${n0(D3.sizing.need_array_w, 1)} W (design.json sizing) over ${n0(mV3, 2)} kg` },
    { label: 'BCS-1 v0.3, average load', value: C.load_w / mV3, color: COL.A2cad, tag: 'C', strong: true, note: `${n0(C.load_w)} W orbit-average load (mission simulation) over ${n0(mV3, 2)} kg` },
    ...POWER_BENCH.map((b) => { const lo = b.w[0] / b.kg[1], hi = b.w[1] / b.kg[0]; return { label: `${b.name} (${b.basis.split(',')[0]})`, value: lo, hi: hi > lo * 1.001 ? hi : undefined, color: COL.bench, tag: b.tag, note: `${b.w[0] === b.w[1] ? b.w[0] : b.w.join(' to ')} W over ${b.kg[0] === b.kg[1] ? b.kg[0] : b.kg.join(' to ')} kg; ${b.basis}; ${b.note}` }; }),
  ].sort((a, b) => b.value - a.value);
  c2.append(el('h4', { style: { marginTop: 0 } }, 'Electrical specific power, whole satellite (W/kg)'));
  hbars(c2, { rows: pw, log: false, min: 0, max: 12, fmt: (v) => n0(v, 1), axisLabel: 'W/kg' });
  c2.append(el('div', { class: 'cx-note' }, 'Benchmarks from research/09 s2b on their stated basis (EOL, orbit-average, peak or generation); dashed extension = published range. BCS-1 is simulated, not measured, and every ratio moves one for one with mass.'));
  // (3) compute per kg
  const cp = [
    { label: 'BCS-1 v0.3 (simulated satellite)', value: C.gpu_fp8_tflops / mV3, color: COL.A2cad, tag: 'C', strong: true, note: `${n0(C.gpu_fp8_tflops, 1)} TFLOPS FP8 dense over ${n0(mV3, 2)} kg` },
    { label: 'BCS-1 v0.2', value: C.gpu_fp8_tflops / C.mass_v02_kg, color: COL.v02, tag: 'C', note: `over ${n0(C.mass_v02_kg, 2)} kg` },
    ...COMPUTE_BENCH.map((b) => { const lo = b.tflops[0] / b.kg[1], hi = b.tflops[1] / b.kg[0]; return { label: b.name, value: lo, hi: hi > lo * 1.001 ? hi : undefined, color: COL.bench, tag: b.tag, note: b.note }; }),
  ].sort((a, b) => b.value - a.value);
  c3.append(el('h4', { style: { marginTop: 0 } }, 'Peak FP8 dense compute per kg (TFLOPS/kg)'));
  hbars(c3, { rows: cp, log: true, min: 1, max: 10000, fmt: (v) => n0(v, v < 100 ? 1 : 0), axisLabel: 'TFLOPS/kg, log' });
  c3.append(el('div', { class: 'cx-note' }, `The H100 NVL card is ${n0(1.214 / mV3 * 100, 1)} % of the v0.3 mass [C]; the rest is power, heat rejection, shielding, structure and margin. Ground figures leave out the building, grid and chillers; no like-for-like ground figure was found (research/09 s4).`));

  // ---------------------------------------------------------------- verdict
  const sv = el('div', { class: 'cx-sec' });
  const dv = el('div', { class: 'cx-verdict' });
  const st2 = stow(PRE.A2), st0 = stow(PRE['v0.2']);
  dv.append(
    el('div', {}, el('h2', {}, 'What folding can do'), el('ul', {},
      el('li', {}, el('b', {}, 'Remove the overhang. '), `v0.2's 1.0 x 0.76 m panels overhung a 0.5 x 0.6 m bus face: ${n0(st0.rest * 1000)} L of its ${n0(st0.V * 1000)} L box was empty envelope [C]. Matching the panel to the bus face removes it (v0.3 arithmetic: ${n0(st2.rest * 1000, 1)} L).`),
      el('li', {}, el('b', {}, 'Thin the stack. '), `Panels 15.8 to 10 mm and gaps 12 to 3 mm take a face stack from ${n0(stow(PRE.A).h * 1000)} to ${n0(st2.h * 1000)} mm [C]. Thickness is the lever that matters once nothing overhangs.`),
      el('li', {}, el('b', {}, 'Reach the floor, not beat it. '), `v0.3's stacks hold ${n0(st2.stacks * 1000, 1)} L against the A (t + g) floor of ${n0(st2.floorA * 1000, 1)} L; the difference is only the stand-off minus the gap on each face [C].`),
      el('li', {}, el('b', {}, 'Shrink the bus. '), `Parts fill ${fmt.pct(data.fill.fill_vs_bus, 1)} of the 150 L bus by bounding volume [C]. The A3 projection (0.4 m bus) reaches ${n0(cfg.A3.vol_L)} L and ${n0(cfg.A3.bulk_kg_m3)} kg/m3, but it is a volume-and-clearance check only, not a design.`))),
    el('div', {}, el('h2', {}, 'What folding cannot do'), el('ul', {},
      el('li', {}, el('b', {}, 'Beat area conservation. '), `A rigid ${n0(D3.array_area_m2, 2)} m2 array cannot stow below A (t + g) whatever the pattern (research/08) `, tag('C'), '. Origami reshapes the stack; it does not shrink it.'),
      el('li', {}, el('b', {}, 'Make thick panels fold like paper. '), PACKAGING.origami_gap.text, ' ', tag('P'), `; ${PACKAGING.flasher_penalty.src} `, tag('C'), '.'),
      el('li', {}, el('b', {}, 'Fold the radiator by conduction. '), `${PACKAGING.hinge_conductance.src} `, tag('P'), ': the coolant line itself must cross the hinge, and its flexible section is not qualified.'),
      el('li', {}, el('b', {}, 'Match flexible arrays. '), `Rigid stacks reach ${n0(D3.array_area_m2 * D3.array_bol_w_m2 / 1000 / st2.stacks, 1)} kW/m3 here [C] against ${PACKAGING.flexible_kw_m3.v[0]} to ${PACKAGING.flexible_kw_m3.v[1]} kW/m3 for flexible blankets [P]; the blanket option (C) was ${n0(cfg.C.vol_L)} L, only ${n0(cfg.A2.vol_L - cfg.C.vol_L)} L below A2, so its risk was not bought.`),
      el('li', {}, el('b', {}, 'Make v0.3 a compact satellite. '), `As modelled it is ${n0(cfg.A2cad.bulk_kg_m3)} kg/m3 against ${n0(leastBench)} for ${leastBenchName}, the least dense benchmark; recessing the star tracker would give about ${bulkNt ? n0(bulkNt) : 'n/a'} kg/m3 [C]. Not verified: the 5-panel deployed frequency, the 10 mm panel stiffness, the fluid hinge, the star tracker field of view (19.7 deg against an assumed 20 deg half-angle, docs/structure-study.md s9).`))),
  );
  sv.append(dv);
  inner.append(sv);

  return {
    unmount() {
      cleanups.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
      style.remove();
      scroller.remove();
    },
  };
}
