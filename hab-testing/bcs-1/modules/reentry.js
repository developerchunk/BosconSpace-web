// End of Life view (#reentry): orbital decay, then the re-entry demise screening (trajectory, survivors, casualty risk,
// sensitivities, validation). Numbers: ctx.data.orbit.decay (sim/decay.py), ctx.data.demise (sim/demise_study.py), and
// assets/reentry/*.json (modules/reentry/build_reentry_assets.py). No em dash anywhere (project rule).
import { createAnim, warp, unwarp } from './reentry/anim.js';
import { hbars, HB_CSS } from './compact/hbars.js';

const CSS = `
.re { position: absolute; inset: 0; overflow: auto; background: var(--bg); }
.re-in > * { min-width: 0; }
.re-in { max-width: 1240px; margin: 0 auto; padding: 24px 32px 48px; }
.re h1 { margin: 0 0 8px; font-size: 26px; line-height: 1.25; font-weight: 650; letter-spacing: -0.01em; }
.re h2 { margin: 0 0 8px; font-size: 19px; font-weight: 650; }
.re h4 { margin: 16px 0 6px; font-size: 13px; font-weight: 650; color: var(--text); letter-spacing: 0; text-transform: none; }
.re p { margin: 6px 0; color: var(--dim); max-width: 80ch; }
.re-sec { padding: 24px 0 8px; border-top: 1px solid var(--line); }
.re-sec:first-child { border-top: 0; padding-top: 0; }
.re-banner { border-left: 3px solid var(--warn); background: var(--warn-weak); padding: 8px 16px; color: var(--text); margin-top: 12px; font-size: 13px; max-width: 110ch; }
.re-banner b { color: var(--text); }
.re-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 0; margin: 16px 0 8px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.re-metrics .metric { padding: 12px 16px; border-left: 1px solid var(--line); }
.re-metrics .metric:first-child { border-left: 0; padding-left: 0; }
.re-metrics .metric .v { white-space: nowrap; }
.re-2 { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 32px; }
.re-anim { position: relative; height: 480px; border: 1px solid var(--line); }
.re-cv { display: block; }
.re-tip { position: absolute; z-index: 3; pointer-events: none; display: none; background: var(--tip-bg); color: var(--text); border: 1px solid var(--line2); border-radius: 2px; padding: 6px 8px; font: 12px/1.45 var(--sans); font-variant-numeric: tabular-nums; max-width: 330px; }
.re-ctl { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin: 8px 0; }
.re-ctl .slider { flex: 1; min-width: 260px; margin: 0; }
.re-read { font: 12.5px var(--sans); font-variant-numeric: tabular-nums; color: var(--text); min-width: 380px; }
.re-read span { color: var(--faint); }
.re-key { display: flex; gap: 16px; flex-wrap: wrap; font-size: 12px; color: var(--dim); }
.re-sw { display: inline-block; width: 10px; height: 10px; margin-right: 6px; vertical-align: -1px; }
.re-events { font: 12px/1.6 var(--sans); font-variant-numeric: tabular-nums; color: var(--dim); margin-top: 8px; max-width: 120ch; }
.re-events b { color: var(--text); font-weight: 600; }
.re-gauge { position: relative; height: 32px; background: var(--bg2); border: 1px solid var(--line2); margin: 8px 0 28px; }
.re-gauge .fill { position: absolute; left: 0; top: 0; bottom: 0; }
.re-gauge .lim { position: absolute; top: -6px; bottom: -6px; border-left: 2px solid var(--text); }
.re-gauge .lim span { position: absolute; top: 40px; left: -40px; width: 80px; text-align: center; font: 12px var(--sans); color: var(--text); }
.re-gauge .val { position: absolute; top: 6px; font: 600 13px var(--sans); font-variant-numeric: tabular-nums; color: #fff; }
.re-gauge .tick { position: absolute; top: 34px; font: 11px var(--sans); color: var(--faint); transform: translateX(-50%); }
.re-note { font-size: 12px; color: var(--faint); margin-top: 8px; line-height: 1.5; max-width: 110ch; }
table.re-val td.res { font: 600 12px var(--sans); }
table.re-val tr.fail td { background: var(--bad-weak); }
.re-list { margin: 6px 0 0; padding-left: 18px; color: var(--dim); }
.re-list li { margin: 4px 0; }
.re-list b { color: var(--text); }
@media (max-width: 1200px) { .re-2 { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 700px) { .re-in { padding: 16px 16px 32px; } .re h1 { font-size: 22px; } .re-read { min-width: 0; }
  .re-metrics .metric { border-left: 0; padding-left: 0; border-bottom: 1px solid var(--line); } .re-anim { height: 420px; overflow-x: auto; } .re table.t { display: block; overflow-x: auto; } }
` + HB_CSS;

export async function mount(root, ctx) {
  const { ui, data } = ctx;
  const { el, tag, fmt } = ui;
  const DM = data.demise;
  const B = DM.baseline.summary;
  const M = DM.method;
  const DEC = data.orbit.decay.bcs1;
  const style = el('style', {}, CSS);
  document.head.append(style);
  const cleanups = [];
  const scroller = el('div', { class: 're' });
  const inner = el('div', { class: 're-in' });
  scroller.append(inner);
  root.append(scroller);
  const n = (x, d = 1) => fmt.n(x, d);
  const ex = (x, d = 2) => Number(x).toExponential(d).replace('e+', 'e');

  const [traj, val] = await Promise.all(['trajectory', 'validation'].map((f) => fetch(ctx.asset(`assets/reentry/${f}.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
  if (!root.isConnected) { style.remove(); return { unmount() {} }; }

  // ---------------------------------------------------------------- derived from data
  const thr = M.threshold_J, lim = M.risk_limit;
  const rows = DM.components;
  const counted = rows.filter((r) => r.status === 'impact' && r.KE_J >= thr);
  const nCounted = counted.reduce((s, r) => s + r.n, 0);
  const kgCounted = counted.reduce((s, r) => s + r.n * r.impact_mass_kg, 0);
  const sens = DM.sensitivities;
  const others = sens.filter((s) => s.label !== 'baseline');
  const rMin = Math.min(...others.map((s) => s.risk)), rMax = Math.max(...others.map((s) => s.risk));
  const daLim = lim / (B.pd * 1e-6);
  const dp = DM.design_point;
  const res560 = DEC.results['560'];
  const fccYears = 5, guideYears = 25;
  const veh = DM.baseline.vehicle;
  // v0.5 propulsion and lifetime (data/v05_propulsion.json, data/v05_orbit.json; docs/v05-propulsion-gnc.md s3)
  const PR = data.v05.propulsion, REC = PR.recommended, OR = data.v05.orbit, CRE = PR.controlled_reentry, LIFE = PR.lifetime;
  const PASS = ['DISP13_slee', 'DISP13_sail', 'DISP13_tumble', 'DISP13_tumble_lo'].map((k) => LIFE.passive[k]);
  const findRow = (nm) => rows.find((r) => r.name === nm) || {};
  // v0.5 re-entry screening (data/demise_v05.json, sim/demise_v05.py, docs/reentry-v05.md): project model on the DAS input tree
  const DV = data.v05 && data.v05.demise && data.v05.demise.baseline ? data.v05.demise : null;
  const dvCases = DV ? (DV.cases || []).filter((c) => !/^baseline/.test(c.label)) : [];
  const dvMin = dvCases.length ? Math.min(...dvCases.map((c) => c.pct_limit)) : null, dvMax = dvCases.length ? Math.max(...dvCases.map((c) => c.pct_limit)) : null;

  // ---------------------------------------------------------------- header
  const head = el('div', { class: 're-sec' });
  head.append(el('h1', {}, 'End of life: propulsion, decay, demise and casualty risk'),
    el('p', {}, `BCS-1 ${data.meta.version} carries a ${REC.name} iodine thruster `, tag('P'), `: it holds ${n(data.design.h_km, 0)} km for the five-year mission, and after it the cycle-26 maximum brings the satellite down ${n(Math.min(...PASS), 2)} to ${n(Math.max(...PASS), 2)} years after end of mission with no disposal burn `, tag('C'),
      `, inside the ${fccYears}-year FCC limit. Whether it burns up is a separate question. ${DV ? `The v${data.design.version} screening in the project's own model gives a debris casualty expectation of ${ex(DV.baseline.E)}, ${n(DV.baseline.pct_limit, 0)} % of the ${ex(lim, 1)} limit of NASA-STD-8719.14B Requirement 4.7-1 ` : `The screening answer is not good: the debris casualty expectation is ${ex(B.risk)} against the ${ex(lim, 1)} limit of NASA-STD-8719.14B Requirement 4.7-1 `}`, tag('P'),
      DV ? `, but its sensitivity cases run from ${n(dvMin, 0)} to ${n(dvMax, 0)} % of the limit and NASA DAS and ESA DRAMA have not been run (section 2)` : '',
      `. A controlled re-entry into an empty ocean would settle it, but it needs ${n(CRE[0].thrust_for_600s_N, 1)} to ${n(CRE[CRE.length - 1].thrust_for_600s_N, 1)} N for ${n(CRE[0].dv_ms, 0)} to ${n(CRE[CRE.length - 1].dv_ms, 0)} m/s in 600 s `, tag('C'), ', which no electric thruster of this size gives (0.35 to 7 mN).'),
    el('div', { class: 'callout warn' }, el('b', {}, 'Older studies on this page. '), `Section 2 is the v${data.design.version} re-entry screening. The demise detail of sections 4 to 7 is the earlier screening frozen at ${DM.design_point.frozen}, and the decay-by-altitude study (section 3) is the v0.3 one without a thruster. The v${data.design.version} propulsion and lifetime numbers (section 1) are from Orekit runs at 550 km, LTAN 13:00.`),
    el('div', { class: 're-banner' }, el('b', {}, 'Screening estimate, not DAS or ORSAT. '),
      `The demise model was written for this study and validated against analytic solutions and published cases (${val ? val.n_pass + ' of ' + val.n : '26 of 27'} checks pass). Nothing was run in NASA DAS, ORSAT, DRAMA or SCARAB, which must be done before any licence application. The study is frozen at ${dp.frozen} (${n(dp.total_kg, 2)} kg, ${n(B.mass_modelled_kg, 2)} kg of hardware modelled); design.json is now ${n(dp.design_json_total_kg_at_run_end, 2)} kg with ${Math.round(data.design.array_area_m2 / data.design.panel_area_m2)} panels of ${dp.design_json_panel_area_m2_at_run_end} m2, so it must be rerun on v0.3.`));
  const met = el('div', { class: 're-metrics' });
  met.append(
    ui.metric({ label: `Re-entry after end of mission, ${n(data.design.h_km, 0)} km held`, value: `${n(Math.min(...PASS), 2)} to ${n(Math.max(...PASS), 2)}`, unit: 'years', tag: 'C', limit: `passive, four attitudes and densities; limit ${fccYears} y (FCC 22-74) [P]`, state: Math.max(...PASS) <= fccYears ? 'ok' : 'bad' }),
    ui.metric({ label: 'Casualty expectation E', value: ex(B.risk), unit: '', tag: 'C', limit: `limit ${ex(lim, 1)} [P]: ${n(100 * B.risk / lim, 0)} % of it`, state: B.risk <= lim ? 'ok' : 'bad' }),
    ui.metric({ label: 'Debris casualty area DA', value: n(B.DA_m2, 1), unit: 'm2', tag: 'C', limit: `at ${B.pd} persons/km2 [A] the limit is DA ${n(daLim, 1)} m2` , state: B.DA_m2 <= daLim ? 'ok' : 'bad' }),
    ui.metric({ label: `Pieces above ${thr} J`, value: String(nCounted), unit: `items, ${counted.length} types`, tag: 'C', limit: `${n(kgCounted, 2)} kg of ${n(B.mass_surviving_kg, 1)} kg reaching the ground` }),
    ui.metric({ label: `Sensitivity range (${others.length} cases)`, value: `${ex(rMin, 1)} to ${ex(rMax, 1)}`, unit: '', tag: 'C', limit: `${n(100 * rMin / lim, 0)} to ${n(100 * rMax / lim, 0)} % of the limit: compliance not settled` }),
    ui.metric({ label: 'Model validation', value: val ? `${val.n_pass} / ${val.n}` : 'n/a', unit: 'checks', tag: 'C', limit: val && val.break_run ? `--break: ${val.break_run.caught} of ${val.break_run.n} injected faults caught` : 'one published case fails (see below)', state: val && val.n_pass < val.n ? 'warm' : '' }),
  );
  head.append(met);
  inner.append(head);

  // ---------------------------------------------------------------- 1. propulsion and lifetime (v0.5)
  const sp = el('div', { class: 're-sec' });
  const RUN = OR.runs || {};
  sp.append(el('h2', {}, `1. Propulsion and lifetime, v${data.design.version}: ${n(data.design.h_km, 0)} km held, then passive re-entry`),
    el('p', {}, `Orekit 13.1 numerical runs (Holmes-Featherstone 12 x 12, Sun and Moon, NRLMSISE-00 with CSSI space weather, drag on the SLEE panel areas) from 2028-06-01, ${n(OR.mass0, 2)} kg, LTAN 13:00 `, tag('C'),
      `. The thruster fires only in sunlight and only when the mean altitude falls below ${n(OR.band_km[0], 1)} km, until it is back above ${n(OR.band_km[1], 1)} km `, tag('A'), '. Source: docs/v05-propulsion-gnc.md s3, data/v05_orbit.json.'));
  const p2 = el('div', { class: 're-2' });
  const pPlot = el('div'), pSide = el('div');
  p2.append(pPlot, pSide);
  sp.append(p2);
  inner.append(sp);
  const series = [];
  const add = (k, color, label, dash) => { const r = RUN[k]; if (r && r.rows) series.push({ x: r.rows.map((q) => q[0]), y: r.rows.map((q) => q[1]), color, label, unit: 'km', width: 1.6, dash }); };
  add('SK13', 'var(--d-blue)', 'thruster, station keeping (SK13)');
  add('B0', 'var(--d-red)', 'no thruster, SLEE (B0, v0.4 inputs, 69.3 kg)');
  add('B0LO', 'var(--d-red)', 'no thruster, density x 0.67', [4, 3]);
  if (series.length) {
    const pp = ctx.plot.line(pPlot, { series, height: 250, xlabel: 'years from 2028-06-01', ylabel: 'mean altitude (km)', ylim: [180, 570], fmtX: (x) => x.toFixed(2), fmtY: (y) => y.toFixed(1),
      hlines: [{ y: OR.reentry_stop_km, color: 'var(--faint)', label: `re-entry counted below ${OR.reentry_stop_km} km mean perigee` }], vlines: [{ x: 5, color: 'var(--d-ochre)' }] });
    cleanups.push(() => pp.destroy());
    pPlot.append(el('div', { class: 're-key' }, ...series.map((q) => el('span', {}, el('i', { class: 're-sw', style: { background: q.color.startsWith('var') ? ui.css(q.color.slice(4, -1)) : q.color, opacity: q.dash ? 0.6 : 1 } }), q.label))));
    pPlot.append(ui.figcap('Mean altitude with and without the thruster, Orekit.', 'Dashed ochre: the planned end of mission, 2033-06-01. The runs are thinned to every 10th day for the page; ', `held band ${n(OR.band_km[0], 1)} to ${n(OR.band_km[1], 1)} km `, tag('A'), '.'));
  }
  const sk = PR.dv.sk;
  pSide.append(ui.tabcap('Delta-v budget, design values.', `With a 10 % margin; rocket equation at the unit's Isp for ${n(REC.m0_kg, 1)} kg. Source: data/v05_propulsion.json dv.`),
    ui.table(['Item', 'Delta-v (m/s)'], [...PR.dv.items.map((it) => [it.item, el('span', {}, n(it.dv_ms, 1), tag('C'))]),
      ['Sum', el('span', {}, n(PR.dv.sum_ms, 1), tag('C'))], ['With 10 % margin', el('span', {}, n(PR.dv.total_ms, 1), tag('C'))],
      [`At ${n(REC.m0_kg, 1)} kg with the ${REC.name}`, el('span', {}, n(REC.dv_total_ms, 1), tag('C'))], ['Unit capability', el('span', {}, n(REC.dv_capability_ms, 1), tag('C'))]], { numeric: [1] }),
    el('div', { class: 're-note' }, `Station keeping by local time, nominal density: 13:00 ${n(sk.SK13, 1)}, 10:30 ${n(sk.SK1030, 1)}, 06:00 ${n(sk.SK06, 1)} m/s; 13:00 with the array feathered in umbra ${n(sk.SK13F, 1)} m/s [C]. The thruster is on ${n(REC.fire_days, 1)} days in 5 years, taking the GPU cap to ${n(REC.gpu_cap_W, 0)} W while it fires: ${n(100 * REC.tokens_lost_frac, 2)} % of the 5-year token output [C].`));
  const lifeRows = [
    ['SLEE kept (attitude control alive)', LIFE.passive.DISP13_slee], ['array broadside to the flow (drag sail)', LIFE.passive.DISP13_sail],
    ['passivated and tumbling', LIFE.passive.DISP13_tumble], ['tumbling, density x 0.67', LIFE.passive.DISP13_tumble_lo],
    ['retro burn to a 450 km perigee, then tumbling', LIFE.passive.DISP13_retro450], ['no thruster at all, from launch (nominal / x 0.67)', null],
  ];
  pSide.append(ui.tabcap(`Re-entry after the 2033 end of mission, from ${n(data.design.h_km, 0)} km, LTAN 13:00.`, `Limit ${fccYears} years, FCC 22-74 [P]. Orekit, data/v05_propulsion.json lifetime.`),
    ui.table(['Case', 'Years after end of mission'], lifeRows.map(([a, y]) => [a, y === null
      ? el('span', {}, `${n(LIFE.failed_at_start.nominal_y, 2)} / ${n(LIFE.failed_at_start.low_density_y, 2)} from launch`, tag('C'))
      : el('span', { class: y <= fccYears ? 'ok' : 'bad' }, n(y, 2), tag('C'))]), { numeric: [1] }),
    el('div', { class: 're-note' }, `No disposal burn is needed at the planned end of mission: even tumbling at 0.67 x density the satellite re-enters ${n(LIFE.passive.DISP13_tumble_lo, 2)} years after it [C]. If the mission ends early at the 2030 solar minimum, tumbling at 0.67 x density takes ${n(LIFE.early.EARLY_tumble_lo.years, 2)} years, just over the limit; the budget keeps ${n(LIFE.early[LIFE.reserve_choice].dv, 1)} m/s for a retro burn to 500 km (${n(LIFE.early[LIFE.reserve_choice].years, 2)} years) [C].`),
    el('div', { class: 'callout bad' }, el('b', {}, 'Controlled re-entry is not available. '), `One burn to a ${CRE[0].perigee_km} km perigee needs ${n(CRE[0].dv_ms, 1)} m/s, to ${CRE[CRE.length - 1].perigee_km} km ${n(CRE[CRE.length - 1].dv_ms, 1)} m/s; delivered in 600 s on ${n(REC.m0_kg, 1)} kg that is ${n(CRE[0].thrust_for_600s_N, 1)} to ${n(CRE[CRE.length - 1].thrust_for_600s_N, 1)} N with ${n(CRE[0].prop_kg_isp280, 1)} to ${n(CRE[CRE.length - 1].prop_kg_isp280, 1)} kg of propellant at Isp 280 s [C]. Only 6.5 to 20 N chemical thrusters have the thrust, and none publishes a system mass at this size [P/S]. A lowered perigee alone does not reduce the casualty area: ${PR.reentry_fpa.map((r) => `${r.gamma_deg} deg gives ${ex(r.E)}`).join(', ')} [C, screening model].`));

  // ---------------------------------------------------------------- 2. v0.5 re-entry screening
  if (DV) {
    const s2 = el('div', { class: 're-sec' });
    const BL = DV.baseline, V2 = DV.v02 || {}, VC = DV.v02_convention || {}, Mth = DV.method || {};
    const dvLim = Mth.limit || lim, daLim5 = dvLim / ((Mth.pd_per_km2 || B.pd) * 1e-6);
    s2.append(el('h2', {}, `2. Re-entry screening of v${data.design.version}: ${n(BL.pct_limit, 0)} % of the casualty limit in the project's own model`),
      el('div', { class: 'callout warn' }, el('b', {}, 'Screening estimate. NASA DAS and ESA DRAMA have not been run. '), `Their input is ready (${DV.input || 'data/reentry_v05_das_input.json'}, the v${data.design.version} CAD as a DAS component tree). This section uses the study's own demise model with the DAS tree; it cannot settle compliance (docs/reentry-v05.md).`),
      el('p', {}, `Debris casualty area ${n(BL.DA_m2, 2)} m2 and casualty expectation ${ex(BL.E)} at ${Mth.pd_per_km2 || B.pd} persons/km2 `, tag('A'), `, against the ${ex(dvLim, 1)} limit `, tag('P'), ` (a casualty area of ${n(daLim5, 2)} m2 at that density). ${n(BL.mass_landing_kg, 1)} kg of the ${n(BL.mass_modelled_kg, 1)} kg modelled reaches the ground `, tag('C'),
        `. The same model gives ${n(VC.pct_limit, 0)} % when the bus shell holds everything inside it until it melts (the v0.2 convention) and reproduces the frozen v0.2 result, ${n(V2.pct_limit, 0)} % `, tag('C'),
        '. DAS will use its own population density for the inclination and the re-entry year, so compare casualty areas, not E, when it arrives.'));
    const met5 = el('div', { class: 're-metrics' });
    met5.append(
      ui.metric({ label: 'Casualty expectation E, v0.5 baseline', value: ex(BL.E), unit: '', tag: 'C', limit: `limit ${ex(dvLim, 1)} [P]: ${n(BL.pct_limit, 0)} % of it`, state: BL.E <= dvLim ? 'ok' : 'bad' }),
      ui.metric({ label: 'Debris casualty area', value: n(BL.DA_m2, 2), unit: 'm2', tag: 'C', limit: `limit ${n(daLim5, 2)} m2 at ${Mth.pd_per_km2 || B.pd} persons/km2 [A]` }),
      ui.metric({ label: `Sensitivity range (${dvCases.length} cases)`, value: `${n(dvMin, 0)} to ${n(dvMax, 0)}`, unit: '% of limit', tag: 'C', limit: 'heating x1.5 to x0.8 set the ends: not robust', state: dvMax > 100 ? 'bad' : '' }),
      ui.metric({ label: 'NASA DAS, ESA DRAMA', value: 'not run', unit: '', limit: 'inputs ready' }));
    s2.append(met5);
    const cs = [...(DV.cases || [])].sort((a, b) => a.pct_limit - b.pct_limit);
    const wrap = el('div', { class: 're-2' });
    const t1 = el('div', {}, ui.tabcap(`Casualty expectation of each v${data.design.version} case, as a percentage of the limit.`, 'Source: data/demise_v05.json cases (sim/demise_v05.py). Red: above the limit.'),
      ui.table(['Case', '% of limit', 'DA (m2)'], cs.map((c) => [c.label, el('span', { class: c.pct_limit > 100 ? 'bad' : 'ok' }, `${n(c.pct_limit, 0)} %`, ' ', tag('C')), n(c.DA_m2, 2)]), { numeric: [1, 2] }));
    const surv = (BL.survivors_over_15J || []).slice().sort((a, b) => b.DA_m2 - a.DA_m2);
    const t2 = el('div', {}, ui.tabcap(`What reaches the ground above ${Mth.threshold_J || thr} J, v${data.design.version} baseline.`, 'Impact energy per item and the casualty area of all n items. Source: data/demise_v05.json baseline.'),
      ui.table(['Component', 'n', 'KE each (J)', 'DA (m2)'], surv.map((c) => [el('span', {}, c.name, el('span', { class: 'dim', style: { display: 'block', fontSize: '11.5px' } }, c.mat)), String(c.n), n(c.KE_J, 1), n(c.DA_m2, 3)]), { numeric: [1, 2, 3] }));
    wrap.append(t1, t2);
    s2.append(wrap);
    inner.append(s2);
  }

  // ---------------------------------------------------------------- decay
  const sd = el('div', { class: 're-sec' });
  sd.append(el('h2', {}, '3. Orbital decay without a thruster (v0.3 study): years to re-entry by altitude'),
    el('p', {}, `Orbit-averaged NRLMSISE-00 density (Orekit, CSSI space weather) and the circular decay equation, day by day (sim/decay.py). Launch ${DEC.launch_year} and end of mission ${DEC.eom_year} (5-year life [A]); mass ${n(DEC.mass_kg, 2)} kg (v0.3), Cd ${DEC.cd} [A]. At end of mission the attitude changes: flat-on (nominal, radiator face-on, ${n(DEC.area_nominal, 2)} m2), tumbling (${n(DEC.area_tumbling, 2)} m2) or array broadside (${n(DEC.area_array_broadside, 2)} m2) [C].`));
  const d2 = el('div', { class: 're-2' });
  const decPlot = el('div', {});
  const decSide = el('div', {});
  d2.append(decPlot, decSide);
  sd.append(d2);
  inner.append(sd);
  const hs = Object.keys(DEC.results).map(Number).sort((a, b) => a - b);
  let decMode = 'eom';
  const decSeg = ui.seg([['eom', 'After end of mission'], ['launch', 'From launch']], decMode, (v) => { decMode = v; drawDecay(); });
  decPlot.append(decSeg);
  const decHost = el('div', { style: { marginTop: '8px' } });
  decPlot.append(decHost);
  let decP = null;
  function drawDecay() {
    const life = DEC.eom_year - DEC.launch_year;
    const get = (k) => hs.map((h) => { const r = DEC.results[String(h)]; const vL = r[k]; return decMode === 'eom' ? vL - life : vL; });
    const series = [
      { x: hs, y: get('years_to_decay_nominal_only'), color: 'var(--d-blue)', label: 'flat-on (nominal)', unit: 'y', points: true, width: 2 },
      { x: hs, y: get('years_to_decay_tumbling'), color: 'var(--d-purple)', label: 'tumbling', unit: 'y', points: true, width: 1.6 },
      { x: hs, y: get('years_to_decay_with_drag_attitude'), color: 'var(--d-teal)', label: 'array broadside', unit: 'y', points: true, width: 2 },
    ];
    const opts = { series, height: 260, xlabel: 'initial altitude (km)', ylabel: decMode === 'eom' ? 'years after end of mission' : 'years from launch', xlim: [445, 605],
      ylim: decMode === 'eom' ? [-3, 27] : [0, 27], fmtX: (x) => x.toFixed(0), fmtY: (y) => y.toFixed(2),
      hlines: decMode === 'eom' ? [{ y: fccYears, color: 'var(--bad)', label: `FCC 22-74: ${fccYears} years [P]` }, { y: guideYears, color: 'var(--faint)', label: `IADC / NASA guideline ${guideYears} years [P]` }, { y: 0, color: 'var(--axis)' }] : [],
      vlines: [{ x: data.design.h_km, color: 'var(--d-ochre)' }] };
    if (!decP) decP = ctx.plot.line(decHost, opts); else decP.update(opts);
  }
  drawDecay();
  cleanups.push(() => decP && decP.destroy());
  decPlot.append(ui.figcap('Years to re-entry against initial altitude, for three end-of-mission attitudes.', 'Dashed red: FCC 22-74 limit; dashed grey: IADC and NASA guideline. Source: data.orbit.decay (sim/decay.py).'));
  decPlot.append(el('div', { class: 're-note' }, `Dashed ochre vertical: the design altitude ${data.design.h_km} km. Below zero the satellite re-enters before the 5-year mission ends (450 km), so that orbit cannot complete the mission. Density accuracy of NRLMSISE-00 is about 15 to 30 % [P standard, sim/decay.py]; no eccentricity growth.`));
  const decRows = hs.map((h) => { const r = DEC.results[String(h)]; return [`${h} km`, n(r.h_eom_km, 0), n(r.years_after_eom_nominal, 2), n(r.years_after_eom_tumbling ?? (r.years_to_decay_tumbling - (DEC.eom_year - DEC.launch_year)), 2), n(r.years_after_eom_drag_attitude, 2)]; });
  decSide.append(ui.tabcap('Years after end of mission [C], limit 5 y [P].', 'Start altitude, altitude at end of mission (km) and years for each attitude.'), ui.table(['Start', 'h at EOM (km)', 'Flat-on (y)', 'Tumbling (y)', 'Broadside (y)'], decRows, { numeric: [1, 2, 3, 4] }));
  const sc = data.orbit.decay.starcloud1;
  decSide.append(el('h4', {}, 'Check against a real satellite'),
    el('p', {}, `Starcloud-1, 9 Oct to 1 Dec 2026: the model, with a ballistic coefficient fitted to the December rate, predicts an altitude drop of ${n(sc.drop_oct_dec_km, 2)} km against about 1.6 km reported `, tag('S'), ' (research/01; check limit 0.6 km in sim/decay.py): pass. This is one satellite over seven weeks, a sanity check of the density, not a lifetime validation.'),
    el('p', {}, 'Attitude cuts both ways: the broadside attitude that shortens the decay also lowers the speed at breakup and leaves more debris (section 5, v0.2).'));

  // ---------------------------------------------------------------- trajectory animation
  const sa = el('div', { class: 're-sec' });
  sa.append(el('h2', {}, `4. Re-entry, v0.2 baseline: from 120 km to the ground`),
    el('p', {}, `The tumbling vehicle (${n(DM.baseline.veh_mass, 2)} kg modelled, mean area ${n(DM.baseline.veh_area, 2)} m2) is not heated until the DAS breakup at ${n(veh.h_break / 1000, 1)} km [P DAS 3.2 s3.9]; then every component flies its own trajectory, is heated (Sutton-Graves and free-molecular, lumped temperature) and either melts away or reaches the ground. A part inside a box is exposed only when the box has demised. Dots are coloured by temperature; trails by outcome. Hover the ladder for a component.`));
  const key = el('div', { class: 're-key' });
  key.innerHTML = `<span><i class="re-sw" style="background:var(--ink)"></i>vehicle to breakup</span><span><i class="re-sw" style="background:var(--d-blue)"></i>demised</span><span><i class="re-sw" style="background:var(--d-ochre)"></i>reaches ground under ${thr} J (not counted)</span><span><i class="re-sw" style="background:var(--d-red)"></i>reaches ground at ${thr} J or more (counted)</span>`;
  const ctl = el('div', { class: 're-ctl' });
  const animHost = el('div', { class: 're-anim' });
  const events = el('div', { class: 're-events' });
  sa.append(key, ctl, animHost, ui.figcap('Re-entry of the v0.2 baseline from 120 km.', 'Left, altitude against warped time; centre, altitude against speed; right, each component from exposure to demise or the ground. Source: assets/reentry/trajectory.json.'), events);
  inner.append(sa);
  let anim = null;
  if (traj) {
    anim = createAnim(animHost, ctx, traj, rows, thr);
    cleanups.push(() => anim.destroy());
    let playing = true, speed = 1;
    const play = el('button', { class: 'btn on' }, 'Pause');
    play.addEventListener('click', () => { playing = !playing; play.textContent = playing ? 'Pause' : 'Play'; play.classList.toggle('on', playing); });
    const sl = ui.slider({ label: 'Warped time', min: 0, max: 1, step: 0.001, value: 0.2, fmt: (v) => `${Math.round(unwarp(v))} s`, onInput: (v) => { playing = false; play.textContent = 'Play'; play.classList.remove('on'); anim.setU(v); upd(); } });
    const spd = ui.seg([['0.5', '0.5x'], ['1', '1x'], ['3', '3x']], '1', (v) => { speed = parseFloat(v); });
    const jump = el('button', { class: 'btn', onclick: () => { anim.setU(warp(veh.t_break - 3)); sl.set(anim.u); upd(); } }, 'Breakup');
    const read = el('div', { class: 're-read' });
    ctl.append(play, jump, spd, sl, read);
    const tB = veh.t_break;
    const upd = () => {
      const t = anim.t();
      const vh = traj.vehicle;
      let txt;
      if (t < tB) {
        let i = 0; while (i < vh.t.length - 1 && vh.t[i + 1] <= t) i++;
        txt = `t ${Math.round(t)} s <span>|</span> vehicle ${n(vh.h[i], 1)} km, ${n(vh.v[i] / 1000, 2)} km/s`;
      } else {
        const alive = traj.components.filter((c) => c.t[0] <= t && t < c.t[c.t.length - 1]).length;
        const dem = traj.components.filter((c) => c.status === 'demised' && c.t[c.t.length - 1] <= t).length;
        const gnd = traj.components.filter((c) => c.status === 'impact' && c.t[c.t.length - 1] <= t).length;
        txt = `t ${Math.round(t)} s <span>|</span> in flight ${alive}, demised ${dem}, on the ground ${gnd} (component types)`;
      }
      read.innerHTML = txt;
    };
    const stop = ui.loop((dt) => {
      if (!playing || !root.isConnected) return;
      let u = anim.u + dt * speed / 26;
      if (u > 1) u = 0.12;
      anim.setU(u); sl.set(u); upd();
    });
    cleanups.push(stop);
    upd();
    const vault = findRow('compute_vault'), shell = findRow('bus_shell');
    const impacts = traj.components.filter((c) => c.status === 'impact').map((c) => c.t[c.t.length - 1]);
    events.innerHTML = `<b>Events [C]</b>: 120 km at ${n(traj.vehicle.v[0] / 1000, 2)} km/s relative, flight path angle -0.1 deg [A] <span>|</span> breakup ${n(veh.h_break / 1000, 1)} km at t ${n(veh.t_break, 1)} s, ${n(veh.v_break / 1000, 2)} km/s, ${n(veh.gamma_break, 2)} deg ` +
      `<span>|</span> bus shell demised ${n(shell.demise_alt_km, 1)} km <span>|</span> 10 mm aluminium vault demised ${n(vault.demise_alt_km, 1)} km, exposing the GPU, cold plate, host and chassis <span>|</span> first ground impact t ${Math.round(Math.min(...impacts))} s, last ${Math.round(Math.max(...impacts))} s (light plates drift down at terminal speed). ` +
      `The time axis is warped: the demise happens within about ${Math.round(vault.demise_alt_km ? (traj.components.find((c) => c.name === 'compute_vault').t.slice(-1)[0] - veh.t_break) : 0)} s of breakup.`;
  } else {
    animHost.append(el('p', {}, 'assets/reentry/trajectory.json not found: run satellite/.venv/bin/python satellite/site/modules/reentry/build_reentry_assets.py'));
  }

  // ---------------------------------------------------------------- survivors and casualty risk
  const ss = el('div', { class: 're-sec' });
  ss.append(el('h2', {}, `5. What reaches the ground, and the casualty risk (v0.2)`));
  const s2 = el('div', { class: 're-2' });
  const survHost = el('div', {}), riskHost = el('div', {});
  s2.append(survHost, riskHost);
  ss.append(s2);
  inner.append(ss);
  const surv = rows.filter((r) => r.status === 'impact').sort((a, b) => b.KE_J - a.KE_J);
  survHost.append(el('h4', { style: { marginTop: 0 } }, `Impact kinetic energy per piece, ${surv.length} surviving item types (log scale)`));
  hbars(survHost, {
    rows: surv.map((r) => ({ label: `${r.name} (${r.n} x)`, value: Math.max(r.KE_J, 0.001), color: r.KE_J >= thr ? 'var(--d-red)' : 'var(--d-ochre)', tag: 'C', strong: r.KE_J >= thr,
      note: `${r.n} x ${r.impact_mass_kg.toFixed(3)} kg at ${(r.impact_speed_m_s || 0).toFixed(1)} m/s; ${r.mat}; exposed ${(r.exposure_alt_km || 0).toFixed(1)} km; peak ${Math.round(r.peak_T_K)} K; DA ${r.DA_m2.toFixed(2)} m2`,
      onHover: (on) => anim && anim.highlight(on ? r.name : null) })),
    log: true, min: 0.001, max: 1000, fmt: (v) => (v < 0.1 ? v.toFixed(3) : v < 10 ? v.toFixed(1) : v.toFixed(0)), unit: 'J', refs: [{ value: thr, label: `${thr} J threshold [P]`, color: 'var(--bad)' }], axisLabel: 'J per piece, log',
  });
  survHost.append(ui.figcap('Impact kinetic energy per surviving piece, log scale.', `Red: at or above ${thr} J, counted; ochre: below, not counted. Hover a row to find the piece in the animation.`));
  survHost.append(el('div', { class: 're-note' }, `Counted: ${nCounted} items in ${counted.length} types at or above ${thr} J (NASA-STD-8719.14B Req. 4.7-1 [P]), ${n(kgCounted, 2)} kg. Most were inside the vault and are exposed only at ${n(findRow('compute_vault').demise_alt_km, 1)} km, too late and too slow to melt. Splits of boxes into housing and contents, of the GPU board and of the host module are assumed [A]; silicon properties are from memory, not DAS [A].`));

  riskHost.append(el('h4', { style: { marginTop: 0 } }, 'Casualty expectation against the limit'));
  const gauge = el('div', { class: 're-gauge' });
  riskHost.append(gauge);
  const pdS = ui.slider({ label: 'Population density under the ground track', min: 1, max: 200, step: 0.1, value: B.pd, unit: 'persons/km2', fmt: (v) => v.toFixed(1), tagged: 'A', onInput: () => drawGauge() });
  riskHost.append(pdS);
  const riskTxt = el('div', { class: 're-note' });
  riskHost.append(riskTxt);
  function drawGauge() {
    const pd = parseFloat(pdS.input.value);
    const E = B.DA_m2 * pd * 1e-6;
    const scaleMax = Math.max(4 * lim, E * 1.15);
    const pos = (v) => 100 * v / scaleMax;
    gauge.innerHTML = '';
    gauge.append(el('div', { class: 'fill', style: { width: Math.min(100, pos(E)) + '%', background: E > lim ? 'var(--bad)' : 'var(--ok)' } }),
      el('div', { class: 'val', style: pos(E) > 62 ? { right: `calc(${100 - Math.min(pos(E), 100)}% + 10px)`, color: '#fff' } : { left: `calc(${pos(E)}% + 10px)`, color: 'var(--text)' } }, `E = ${ex(E)} = ${n(100 * E / lim, 0)} % of the limit`),
      el('div', { class: 'lim', style: { left: pos(lim) + '%' } }, el('span', {}, `limit ${ex(lim, 1)}`)));
    for (let k = 1; k <= 4; k++) if (k * lim < scaleMax) gauge.append(el('div', { class: 'tick', style: { left: pos(k * lim * 1) + '%' } }, k === 1 ? '' : `${k}e-4`));
    riskTxt.innerHTML = `E = DA x PD = ${n(B.DA_m2, 2)} m2 x ${pd.toFixed(1)} /km2 x 1e-6 km2/m2 [C]. At this density the limit allows DA ${n(lim / (pd * 1e-6), 1)} m2. ` +
      `The baseline ${B.pd} persons/km2 is a global mean over land and sea (8.2e9 people over 5.10e8 km2) [A]; NASA and DAS use tables by inclination and year, which were not found in the documents read and were not used.`;
  }
  drawGauge();
  riskHost.append(el('h4', {}, 'How the casualty area is formed'),
    el('p', {}, `DA = sum over counted pieces of n (0.6 m + sqrt(A))^2, A the mean cross-section of the piece; 0.6 m is the root of the 0.36 m2 standing person (NASA-STD-8719.14B eq. 4.7-1, NASA-HDBK 8719.14 [P]). The largest contributions: ${counted.slice().sort((a, b) => b.DA_m2 - a.DA_m2).slice(0, 4).map((r) => `${r.name} ${n(r.DA_m2, 2)} m2`).join(', ')} [C].`),
    el('h4', {}, 'Design responses the study names (not done)'),
    el('ul', { class: 're-list' },
      el('li', {}, el('b', {}, 'Reaction wheel rotors: '), `three steel rotors arrive at ${n(findRow('wheel_rotor_steel').KE_J, 0)} J each; a lower-energy material is the first lever.`),
      el('li', {}, el('b', {}, 'Vault: '), `the 10 mm aluminium vault shields its contents until ${n(findRow('compute_vault').demise_alt_km, 1)} km; thin or segment it. A tungsten vault lowers DA by the formula but lands one object above 2 kJ: a survivable shield is not a safer shield.`),
      el('li', {}, el('b', {}, 'Controlled deorbit: '), 'needs propulsion, which the design does not have.'),
      el('li', {}, el('b', {}, 'Lower orbit: '), 'shortens the decay, not the casualty area.')));

  // ---------------------------------------------------------------- sensitivity
  const sv = el('div', { class: 're-sec' });
  sv.append(el('h2', {}, `6. Sensitivity: ${others.length} cases around the v0.2 baseline`),
    el('p', {}, `Each case changes one assumption and re-runs the whole fleet [C]. The spread, ${ex(rMin, 1)} to ${ex(rMax, 1)}, straddles the limit: the model neither proves nor disproves compliance. It is driven by when the vault opens and how the contents are packaged; trajectory details matter little.`));
  const sensHost = el('div', {});
  sv.append(sensHost);
  inner.append(sv);
  hbars(sensHost, {
    rows: [...sens].sort((a, b) => b.risk - a.risk).map((s) => ({ label: s.label, value: s.risk, color: s.label === 'baseline' ? 'var(--d-blue)' : (s.risk > lim ? 'var(--d-red)' : 'var(--d-green)'), strong: s.label === 'baseline', tag: 'C',
      note: `DA ${s.DA_m2.toFixed(2)} m2; ${s.survivors.filter((x) => x.KE_J >= thr).length} survivor types above ${thr} J; ${s.mass_surviving_kg.toFixed(1)} kg reaching the ground` })),
    log: true, min: 1e-5, max: 1e-3, fmt: (v) => ex(v, 2), refs: [{ value: lim, label: `limit ${ex(lim, 1)} [P]`, color: 'var(--text)' }], axisLabel: 'E at 16.1 /km2, log', fmtTick: (v) => ex(v, 0),
  });
  sv.append(ui.figcap('Casualty expectation of each sensitivity case against the limit, log scale.', 'Blue: baseline; red: above the limit; green: below it. Source: data.demise.sensitivities.'));
  sv.append(el('div', { class: 're-note' }, 'Read with care: "heating x1.50" reproduces ORSAT\'s 57.8 km demise of the Lips aluminium sphere, which the baseline does not (it leaves 11 % of that sphere); the baseline is deliberately left unadjusted, on the survival side, so it is better read as an upper-middle estimate than a best estimate (docs/demise-study.md s6, s7). The tungsten case looks better only because the formula counts the outer piece.'));

  // ---------------------------------------------------------------- validation
  const sx = el('div', { class: 're-sec' });
  sx.append(el('h2', {}, '7. Validation of the demise model'));
  if (val) {
    const fails = val.checks.filter((c) => !c.passed);
    sx.append(el('p', {}, `sim/demise_validate.py, normal run, captured for this page: `, el('b', { class: fails.length ? 'warm' : 'ok' }, `${val.n_pass} of ${val.n} checks pass`), ` [C]` +
      (val.break_run ? `. With --break, ${val.break_run.caught} of ${val.break_run.n} injected faults are caught (${val.break_run.faults.map((f) => `${f.fault}: ${f.newly_failing} check${f.newly_failing === 1 ? '' : 's'}`).join('; ')}); each fault must turn a check that passes normally into a FAIL.` : '.') +
      ` The failing case is stated, not hidden: ${fails.map((f) => f.label).join('; ')}, where every published code leaves the body surviving and the model melts about a quarter of it. The model is also less demising than ORSAT for thick aluminium, which errs towards survival.`));
    sx.append(ui.tabcap('Demise model validation, normal run.', 'Result, check and detail as printed by sim/demise_validate.py.'));
    const t = ui.table(['Result', 'Check', 'Detail'], val.checks.map((c) => [el('span', { class: c.passed ? 'ok' : 'bad' }, c.passed ? 'PASS' : 'FAIL'), c.label, c.detail]));
    t.classList.add('re-val');
    [...t.querySelectorAll('tbody tr')].forEach((tr, i) => { tr.firstChild.classList.add('res'); if (!val.checks[i].passed) tr.classList.add('fail'); });
    sx.append(t);
  } else sx.append(el('p', {}, 'assets/reentry/validation.json not found: run modules/reentry/build_reentry_assets.py.'));
  sx.append(el('div', { class: 're-note' }, 'Not done: a DAS or ORSAT run; fragment size distribution beyond the component list; structural breakup physics (only the DAS 78 km rule and one thermal-failure sensitivity); 1-D conduction; oxidation heating of metals; battery hazards; controlled-deorbit risk; a rerun on v0.3 (docs/demise-study.md s1, s9).'));
  inner.append(sx);

  return {
    unmount() {
      cleanups.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
      style.remove();
      scroller.remove();
    },
  };
}
