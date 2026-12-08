// Radiator-face study, JS-versus-Python validation and the honesty panel of the Thermal view. No em dash anywhere.
import { COL, fmtN, sgn } from './common.js';
import { makeCase, makeOrbit, simulate } from './sim.js';
import { runScenario, checkYearIter, checkBundleDays, checkDesign, checkOrbitSeries, LIMITS, BREAK } from './validate.js';

// ==================================================================== radiator face study
export function createFaces(host, ctx, ref, { onTry }) {
  const { el, tag, seg } = ctx.ui;
  const RF = ctx.data.radiator_face, SZ = ref.sizing, d0 = ref.design_used;
  const names = Object.keys(RF.faces);
  const short = (n) => n.startsWith('back') ? 'array back (anti-Sun, +y)' : n.startsWith('front') ? 'array front (Sun side, -y)' : 'along-track fin face (+x)';
  const tiny = (n) => n.startsWith('back') ? 'array back' : n.startsWith('front') ? 'array front' : 'fin face';
  const colr = (n) => n.startsWith('back') ? COL.acc : n.startsWith('front') ? COL.sun : COL.rad;
  const grid = el('div', { class: 'bx-grid bx-g-2' });
  host.append(grid);
  // (a) absorbed per face against beta
  const c1 = el('div', { class: 'bx-card' });
  grid.append(c1);
  c1.append(el('h3', {}, 'Orbit-mean absorbed flux per face against beta (v0.3 study, 560 km, LTAN 06:00)'));
  const pbox = el('div');
  c1.append(pbox, el('div', { class: 'bx-legend' }, names.map((n) => el('span', {}, el('i', { style: { background: colr(n) } }), short(n)))),
    el('div', { class: 'bx-faint' }, 'Hot environment, end-of-life absorptance 0.35, emittance 0.85, W per m2 of one face. sim/radiator_face_study.py on the validated view factors of env_loads.py ', tag('C'), '.'));
  const pl = ctx.plot.line(pbox, { height: 190, xlabel: '|beta| (deg)', ylabel: 'W/m2', logY: true, ylim: [40, 600], fmtX: (x) => x.toFixed(0) + ' deg', fmtY: (y) => y.toFixed(1),
    series: names.map((n) => ({ x: RF.betas, y: RF.faces[n].map((r) => r.absorbed), color: colr(n), label: short(n).split(' (')[0], points: true, r: 2.5, unit: 'W/m2' })) });
  // (b) breakdown at a chosen beta
  const c2 = el('div', { class: 'bx-card' });
  grid.append(c2);
  const tb = el('div');
  let bi = 0;
  const sg = seg(RF.betas.map((b, i) => [String(i), b.toFixed(0)]), '0', (v) => { bi = +v; drawTable(); });
  c2.append(el('h3', {}, 'Breakdown at |beta| (deg), v0.3 study'), sg, tb);
  function drawTable() {
    tb.replaceChildren(el('table', { class: 'bx-table' },
      el('thead', {}, el('tr', {}, ['face', 'Earth IR', 'albedo', 'Sun', 'absorbed', 'peak raw Sun'].map((h) => el('th', {}, h)))),
      el('tbody', {}, names.map((n) => { const r = RF.faces[n][bi]; return el('tr', {}, el('td', {}, tiny(n)), ...[r.ir, r.alb, r.sol, r.absorbed, r.sol_max].map((v) => el('td', { class: 'num' }, fmtN(v, 1)))); }))),
    el('div', { class: 'bx-faint' }, 'W per m2 of face; IR is emittance x irradiance, albedo and Sun are absorptance x irradiance; peak raw Sun is the largest direct flux on the bare face in the orbit ', tag('C'), '.'),
    el('table', { class: 'bx-table', style: { marginTop: '8px' } },
      el('thead', {}, el('tr', {}, ['face', 'net at 45 C', 'face area for 455 W'].map((h) => el('th', {}, h)))),
      el('tbody', {}, names.map((n) => el('tr', {}, el('td', {}, tiny(n)), el('td', { class: 'num' }, fmtN(RF.net_45C[n], 0) + ' W/m2'),
        el('td', { class: 'num' }, RF.area_for_455W_at_45C[n] > 0 ? fmtN(RF.area_for_455W_at_45C[n], 2) + ' m2' : 'cannot reject'))))),
    el('div', { class: 'bx-faint' }, 'Orbit mean over beta 59 to 89 deg at a 45 C surface ', tag('C'), '. The Sun side of the array absorbs more than it can emit at 45 C.'));
  }
  drawTable();
  // (c) sizing and the decision
  const c3 = el('div', { class: 'bx-card' });
  grid.append(c3);
  if (SZ && SZ.backface_area_m2 === undefined) {
    // current design (v0.4 and later): the SLEE fin sized in the coupled simulator by sim/v05_assemble.py S2; v0.3 beside it
    const D3 = ctx.data.v03 && ctx.data.v03.design;
    c3.append(el('h3', {}, `Radiator sizing, v${ref.design_version}`),
      el('table', { class: 'bx-table' }, el('thead', {}, el('tr', {}, ['design', 'panel', 'radiating face', 'panel mass'].map((h, i) => el('th', { class: i ? 'num' : null }, h)))),
        el('tbody', {},
          el('tr', {}, el('td', {}, `v${ref.design_version}, SLEE fin, no PCM`), el('td', { class: 'num' }, fmtN(SZ.fin_area_m2, 2) + ' m2 ', tag('C')), el('td', { class: 'num' }, fmtN(SZ.fin_face_area_m2, 2) + ' m2'),
            el('td', { class: 'num' }, `${fmtN(SZ.fin_panel_kg, 2)} kg at ${d0.radiator_kg_m2} kg/m2 `, tag('A'))),
          D3 ? el('tr', {}, el('td', {}, `v0.3, along-track fin, PCM ${D3.pcm_kg} kg`), el('td', { class: 'num' }, fmtN(D3.radiator_area_m2, 2) + ' m2 ', tag('C')), el('td', { class: 'num' }, fmtN(2 * D3.radiator_area_m2, 2) + ' m2'),
            el('td', { class: 'num' }, `${fmtN(D3.radiator_area_m2 * D3.radiator_kg_m2, 2)} kg at ${D3.radiator_kg_m2} kg/m2 `, tag('P'))) : null)),
      el('div', { class: 'bx-faint' }, `${SZ.method} `, tag('C'), `. Source: ${SZ.source}.`),
      el('p', {}, ref.docs.fin_choice.text, '. Source: ', ref.docs.fin_choice.source, '.'),
      el('div', { class: 'bx-row' },
        el('button', { class: 'bx-btn', onclick: () => onTry({ mode: 'slee', area: d0.radiator_area_m2 }) }, `SLEE fin as designed, ${d0.radiator_area_m2} m2`),
        el('button', { class: 'bx-btn', onclick: () => onTry({ mode: 'fin', area: d0.radiator_area_m2 }) }, `Same area, nadir attitude fin`),
        el('button', { class: 'bx-btn', onclick: () => onTry({ mode: 'slee', area: 0.45 }) }, 'SLEE fin, 0.45 m2 (S7)')));
  } else {
  c3.append(el('h3', {}, 'Fin or array back: sized by the full simulator'));
  if (SZ) {
    const mk = (lab, a, faces, kg) => el('tr', {}, el('td', {}, lab), el('td', { class: 'num' }, fmtN(a, 3) + ' m2'), el('td', { class: 'num' }, fmtN(a * faces, 2) + ' m2'), el('td', { class: 'num' }, fmtN(kg, 2) + ' kg'));
    c3.append(el('table', { class: 'bx-table' }, el('thead', {}, el('tr', {}, ['option', 'panel', 'radiating face', `panel at ${d0.radiator_kg_m2} kg/m2`].map((h) => el('th', {}, h)))),
      el('tbody', {}, mk('along-track fin, sized', SZ.fin_area_m2, 2, SZ.fin_panel_kg), mk('array back, sized', SZ.backface_area_m2, 1, SZ.backface_panel_kg_if_separate),
        mk('v0.3 design (fin)', d0.radiator_area_m2, 2, d0.radiator_area_m2 * d0.radiator_kg_m2))),
    el('div', { class: 'bx-faint' }, `${SZ.method} `, tag('C'), '. The array-back mass is for a separate panel; on the array it would share the wing structure, which is not costed.'),
    el('div', { class: 'bx-note bad' }, `With v0.3 inputs the same bisection that sized the fin in E3 now gives ${fmtN(SZ.fin_area_m2, 3)} m2 for an ${SZ.target_C} C die, ${fmtN(100 * (SZ.fin_area_m2 / d0.radiator_area_m2 - 1), 0)} % more than the ${d0.radiator_area_m2} m2 the design carries. `,
      `So the design point no longer meets its own 80 C target with the power-follow controller: E6's base case reaches ${fmtN(ctx.data.mission.study.e6_tornado.base.Tj_max, 1)} C over the sample year `, tag('C'), '. The thermal-aware controller holds the die near 80 C by trimming the cap instead (try it above).'),
    el('p', {}, 'Why v0.3 keeps the fin: it radiates from both faces, so it needs about ', fmtN(SZ.fin_area_m2 / SZ.backface_area_m2 * 100, 0), ' % of the back face\'s panel area. The back face never sees direct Sun at beta 59 to 89 deg and gives more thermal margin, but costs fluid hinges across the folding array chain. Source: ', ref.docs.fin_choice.source, '.'),
    el('div', { class: 'bx-row' },
      el('button', { class: 'bx-btn', onclick: () => onTry({ mode: 'backface', area: +SZ.backface_area_m2.toFixed(2) }) }, `Simulate the back face, ${fmtN(SZ.backface_area_m2, 2)} m2`),
      el('button', { class: 'bx-btn', onclick: () => onTry({ mode: 'fin', area: +SZ.fin_area_m2.toFixed(2) }) }, `Fin sized, ${fmtN(SZ.fin_area_m2, 2)} m2`),
      el('button', { class: 'bx-btn', onclick: () => onTry({ mode: 'fin', area: d0.radiator_area_m2 }) }, `Fin as designed, ${d0.radiator_area_m2} m2`)));
  } else c3.append(el('p', {}, 'Sizing not exported (run the exporter without --no-sizing).'));
  }
  // (d) the live orbit profile for the explorer's day
  const c4 = el('div', { class: 'bx-card' });
  grid.append(c4);
  const lab4 = el('div', { class: 'bx-plotlab' });
  const p4box = el('div');
  c4.append(el('h3', {}, 'Absorbed load over one orbit on the explorer day, both options'), lab4, p4box,
    el('div', { class: 'bx-legend' }, el('span', {}, el('i', { style: { background: COL.die } }), 'SLEE fin: both faces, W per m2 of panel'), el('span', {}, el('i', { style: { background: COL.rad } }), 'along-track fin, nadir attitude: both faces'), el('span', {}, el('i', { style: { background: COL.acc } }), 'array back: one face, W per m2 of panel'),
      el('span', {}, el('i', { style: { background: COL.ir } }), 'fin: Earth IR part')),
    el('div', { class: 'bx-faint' }, 'The JavaScript port of env_loads.face_loads, with the explorer\'s emittance and absorptance ', tag('C'), '. Spikes on the fin are direct Sun on one face near the terminator; the back face carries only Earth IR and a little albedo.'));
  const p4 = ctx.plot.line(p4box, { height: 170, xlabel: 'time in orbit (min)', ylabel: 'W/m2', fmtX: (x) => x.toFixed(1) + ' min', fmtY: (y) => y.toFixed(1), series: [{ x: [0, 1], y: [0, 1] }] });
  function update(run) {
    const s = run.s;
    const mk = (mode) => makeCase(ref, { d_over: { radiator_mode: mode, radiator_faces: mode === 'backface' ? 1 : 2, radiator_eps: s.eps, radiator_alpha_eol: s.alpha }, controller: s.controller });
    const of = makeOrbit(ref.consts, s.doy, mk('fin')), ob = makeOrbit(ref.consts, s.doy, mk('backface')), osl = makeOrbit(ref.consts, s.doy, mk('slee'));
    const np = of.phase.length, x = Array.from(of.phase, (p) => p / 360 * of.T / 60);
    const irF = Array.from({ length: np }, (_, i) => of.parts(i * of.T / np).ir);
    const bands = []; let s0 = -1;
    for (let i = 0; i <= np; i++) { const sh = i < np && of.shadow[i]; if (sh && s0 < 0) s0 = i; if (!sh && s0 >= 0) { bands.push({ x0: x[s0], x1: x[i - 1] + x[1], color: 'rgba(60,70,90,0.08)' }); s0 = -1; } }
    p4.update({ xlim: [0, of.T / 60], bands, series: [{ x, y: Array.from(osl.absorbed_sum), color: COL.die, label: 'SLEE fin', unit: 'W/m2', width: 1.8 }, { x, y: Array.from(of.absorbed_sum), color: COL.rad, label: 'fin, nadir', unit: 'W/m2', width: 1.8 },
      { x, y: Array.from(ob.absorbed_sum), color: COL.acc, label: 'array back', unit: 'W/m2', width: 1.8 }, { x, y: irF, color: COL.ir, label: 'fin IR', unit: 'W/m2', width: 1, dash: [4, 3] }] });
    const mean = (a) => a.reduce((p, v) => p + v, 0) / a.length;
    lab4.replaceChildren(el('span', {}, `day ${s.doy}, beta ${fmtN(of.beta, 1)} deg, eps ${s.eps.toFixed(2)}, alpha ${s.alpha.toFixed(2)}`),
      el('span', {}, `orbit mean: SLEE fin ${fmtN(mean(osl.absorbed_sum), 1)}, nadir fin ${fmtN(mean(of.absorbed_sum), 1)} (two faces), back ${fmtN(mean(ob.absorbed_sum), 1)} W/m2 of panel`));
  }
  return { update, destroy() { pl.destroy(); p4.destroy(); } };
}

// ==================================================================== JS against Python
export function createValidation(host, ctx, ref) {
  const { el, tag } = ctx.ui;
  const top = el('div', { class: 'bx-row', style: { marginBottom: '8px' } });
  const status = el('div', { class: 'bx-small' });
  const brk = el('button', { class: 'bx-btn danger' }, 'Break it deliberately');
  const rerun = el('button', { class: 'bx-btn' }, 'Re-run the checks');
  top.append(rerun, brk, status);
  const tblBox = el('div', { class: 'bx-scroll-x' });
  const geoBox = el('div');
  host.append(el('div', { class: 'bx-card' }, top, tblBox, geoBox,
    el('div', { class: 'bx-faint', style: { marginTop: '8px' } }, `Reference: data/thermal_ref.json, written ${ref.meta.generated} by ${ref.meta.by} from ${ref.meta.simulator}. ${ref.meta.note} `,
      'The same comparison runs from the command line: node satellite/site/modules/thermal/validate_node.mjs [--break]. Differences of 0.0005 K are the 3-decimal rounding of the stored Python series.')));
  let breakIt = false, gen = 0;
  brk.addEventListener('click', () => { breakIt = !breakIt; brk.classList.toggle('on', breakIt); brk.textContent = breakIt ? 'Fault inserted: click to remove' : 'Break it deliberately'; start(); });
  rerun.addEventListener('click', () => start());
  const pill = (ok, txt) => el('span', { class: 'bx-pill ' + (ok ? 'ok' : 'bad') }, txt || (ok ? 'PASS' : 'FAIL'));
  const STN = ['OFF', 'RESTART', 'RUN', 'THROTTLE', 'IDLE'];
  function start() {
    const my = ++gen;
    const rows = [];
    status.replaceChildren(breakIt ? el('span', { class: 'bad' }, 'Fault: ' + BREAK.label + '. The checks must fail.') : 'running ...');
    let i = 0;
    const next = () => {
      if (my !== gen) return;
      if (i < ref.scenarios.length) { rows.push(runScenario(ref, ref.scenarios[i++], { breakIt })); draw(rows); setTimeout(next, 0); return; }
      // geometry: 365 days a few at a time
      const it = checkYearIter(ref, { breakIt });
      const t0 = performance.now();
      const pump = () => {
        if (my !== gen) return;
        const tEnd = performance.now() + 40;
        let r = it.next();
        while (!r.done && performance.now() < tEnd) r = it.next();
        if (!r.done) { geoBox.replaceChildren(el('div', { class: 'bx-busy' }, `365-day orbit geometry against Python: ${fmtN(100 * r.value, 0)} % ...`)); setTimeout(pump, 0); return; }
        const y = r.value, d = checkBundleDays(ref, ctx.data.mission.days, { breakIt }), dz = checkDesign(ref, ctx.data.design);
        const os = checkOrbitSeries(ref, ctx.data.mission.orbit_series, { breakIt });
        const allOk = rows.every((x) => x.ok) && y.ok && d.ok && os.every((o) => o.ok);
        geoBox.replaceChildren(el('table', { class: 'bx-table', style: { marginTop: '10px' } },
          el('thead', {}, el('tr', {}, ['geometry check', 'result', 'limit', ''].map((h) => el('th', {}, h)))),
          el('tbody', {},
            el('tr', {}, el('td', {}, `beta angle, ${y.days} days`), el('td', { class: 'num' }, y.dBeta.toExponential(1) + ' deg'), el('td', { class: 'num' }, '1e-6 deg (export rounding)'), el('td', {}, pill(y.dBeta <= LIMITS.beta_deg))),
            el('tr', {}, el('td', {}, `eclipse fraction, ${y.days} days (${y.eclDays} with eclipse)`), el('td', { class: 'num' }, y.dEcl.toExponential(1)), el('td', { class: 'num' }, '1e-5 (one flag is 0.011)'), el('td', {}, pill(y.dEcl <= LIMITS.ecl_frac))),
            el('tr', {}, el('td', {}, 'absorbed radiator load, daily mean / max / min (fin), mean (back face)'), el('td', { class: 'num' }, [y.dMean, y.dMax, y.dMin, y.dBack].map((v) => fmtN(v, 4)).join(' / ') + ' W/m2'), el('td', { class: 'num' }, LIMITS.absorbed_Wm2 + ' W/m2'), el('td', {}, pill(Math.max(y.dMean, y.dMax, y.dMin, y.dBack) <= LIMITS.absorbed_Wm2))),
            el('tr', {}, el('td', {}, `bundle day tables (sim/build_site_data.py), ${d.days} days x 90 phases`), el('td', { class: 'num' }, `${fmtN(d.dAbs, 4)} W/m2, ${d.shadowMismatch} flags`), el('td', { class: 'num' }, LIMITS.absorbed_Wm2 + ' W/m2, 0 flags'), el('td', {}, pill(d.ok))),
            ...os.map((o) => el('tr', {}, el('td', {}, `bundle orbit_series ${o.key.replace(/_/g, ' ')} (day ${o.doy}, sixth orbit, ${o.n} steps): Tj / Tr / SoC / tokens per day`),
              el('td', { class: 'num' }, `${fmtN(o.Tj.max, 4)} K / ${fmtN(o.Tr.max, 4)} K / ${fmtN(o.soc.max, 4)} pp / ${fmtN(o.tok.pct, 4)} %`), el('td', { class: 'num' }, `${LIMITS.T_K} K / ${LIMITS.T_K} K / ${LIMITS.soc_pp} pp / ${LIMITS.tok_pct} %`), el('td', {}, pill(o.ok)))),
            el('tr', {}, el('td', {}, 'simulator Design() against the bundle design.json'), el('td', {}, dz.length ? dz.map((x) => `${x.key}: ${x.sim} vs ${x.bundle}`).join('; ') : 'identical on every shared key'), el('td', {}, 'identical'), el('td', {}, pill(!dz.length, dz.length ? 'DIFF' : 'PASS'))))),
          el('div', { class: 'bx-note ' + (allOk ? 'ok' : 'bad') }, allOk ? `Every check passes. Geometry took ${fmtN((performance.now() - t0) / 1000, 1)} s in this browser.` :
            (breakIt ? 'The inserted fault is caught: the failing rows are the evidence that these checks can fail.' : 'A check FAILED without an inserted fault: the JavaScript port does not match the Python simulator here. Do not trust the explorer until this is fixed.')),
          breakIt ? el('div', { class: 'bx-faint' }, 'Note what the fault does not catch: on the eclipse-free day the thermal-aware controller absorbs a 10 % conductance error almost entirely (die within 0.47 K of the reference), so a steady sunlit case alone would be a weak check of G_lr.') : null);
        status.replaceChildren(pill(allOk, allOk ? 'ALL PASS' : 'FAILED'), ' ', breakIt ? el('span', { class: 'bad' }, ' fault inserted: ' + BREAK.label) : '');
      };
      setTimeout(pump, 0);
    };
    next();
  }
  function draw(rows) {
    tblBox.replaceChildren(el('table', { class: 'bx-table' },
      el('thead', {}, el('tr', {}, ['run', 'exercises', 'states', 'max |dTj| (K)', 'rms dTj', 'max |dTr| (K)', 'max |dSoC| (pp)', 'd tokens/day', 'energy closure', 'steps', 'result'].map((h) => el('th', {}, h)))),
      el('tbody', {}, rows.map((r) => el('tr', {},
        el('td', {}, el('b', {}, r.id), ' ', r.label), el('td', { class: 'bx-faint' }, r.why), el('td', { class: 'bx-faint' }, r.states.map((s) => STN[s]).join(', ')),
        el('td', { class: 'num ' + (r.pass.Tj ? '' : 'bad') }, fmtN(r.Tj.max, 4)), el('td', { class: 'num' }, fmtN(r.Tj.rms, 4)),
        el('td', { class: 'num ' + (r.pass.Tr ? '' : 'bad') }, fmtN(r.Tr.max, 4)), el('td', { class: 'num ' + (r.pass.soc ? '' : 'bad') }, fmtN(r.soc.max, 4)),
        el('td', { class: 'num ' + (r.pass.tok ? '' : 'bad') }, fmtN(r.tok.pct, 4) + ' %'), el('td', { class: 'num' }, (100 * r.energy_gap).toExponential(1) + ' %'),
        el('td', { class: 'num' }, `${r.n}/${r.n_py}`), el('td', {}, pill(r.ok))))),
      el('tfoot', {}, el('tr', {}, el('td', { colspan: 3, class: 'bx-faint' }, 'limits, set before running'), el('td', { class: 'num bx-faint' }, LIMITS.T_K), el('td', {}), el('td', { class: 'num bx-faint' }, LIMITS.T_K),
        el('td', { class: 'num bx-faint' }, LIMITS.soc_pp), el('td', { class: 'num bx-faint' }, LIMITS.tok_pct + ' %'), el('td', { class: 'num bx-faint' }, '0.1 %'), el('td', { class: 'bx-faint' }, 'equal'), el('td', {})))));
  }
  start();
  return { destroy() { gen++; } };
}

// ==================================================================== honesty panel
export function createHonesty(host, ctx, ref) {
  const { el, tag } = ctx.ui;
  const FE = ctx.data.thermal_fe, L = ref.docs.fe_limits, S = ctx.data.mission.study, th = ref.thermal_default;
  const pill = (ok, t) => el('span', { class: 'bx-pill ' + (ok === null ? 'warn' : ok ? 'ok' : 'bad') }, t || (ok ? 'PASS' : 'FAIL'));
  const grid = el('div', { class: 'bx-grid bx-g-2' });
  host.append(grid);
  const V = FE.validation, pc = FE.pcm, rd = FE.radiator, ch = FE.chain;
  const chOff = ch.find((c) => !c.switch), chOn = ch.find((c) => c.switch);
  const row = (a, v, lim, ok, tg = 'C') => el('tr', {}, el('td', {}, a), el('td', { class: 'num' }, v, ' ', tag(tg)), el('td', { class: 'num bx-faint' }, lim), el('td', {}, ok));
  // (1) CalculiX table
  const c1 = el('div', { class: 'bx-card', style: { gridColumn: '1 / -1' } });
  grid.append(c1);
  const pcmRows = Object.entries(pc).map(([k, v]) => row(`PCM fin block vs pcm.py, ${k.replace('d', 'half-width ').replace('_q', ' K, ').replace(/$/, ' W/cm2')}`,
    `${fmtN(v.max_dT_K, 2)} K, df ${fmtN(v.max_df, 3)}`, `${L.pcm_dT_K} K, ${L.pcm_df}`, pill(v.max_dT_K <= L.pcm_dT_K && v.max_df <= L.pcm_df)));
  c1.append(el('h3', {}, 'CalculiX 2.23 cross-check (docs/thermal-fe-crosscheck.md)'),
    el('table', { class: 'bx-table' }, el('thead', {}, el('tr', {}, ['check', 'result', 'limit', ''].map((h) => el('th', {}, h)))),
      el('tbody', {},
        row('V1 slab step against erfc', fmtN(V.v1_err_pct, 3) + ' %', L.v1_pct + ' %', pill(V.v1_err_pct <= L.v1_pct)),
        row('V2a radiating plate', fmtN(V.v2a_err_K, 4) + ' K', L.v2a_K + ' K', pill(V.v2a_err_K <= L.v2a_K)),
        row('V2b radiating fin, root heat', fmtN(V.v2b_Q_err_pct, 4) + ' %', L.v2b_pct + ' %', pill(V.v2b_Q_err_pct <= L.v2b_pct)),
        row('fin efficiency: FE / exact / linearised', `${fmtN(V.eta_fe, 4)} / ${fmtN(V.eta_exact, 4)} / ${fmtN(V.eta_linearised, 4)}`, 'information', pill(null, 'INFO')),
        ...pcmRows,
        row('radiator panel alone, implied G_lr', fmtN(rd.G_lr_W_K, 0) + ' W/K', `lumped ${th.g_lr} W/K`, pill(null, 'DIFFERS')),
        row('radiator: manifold minus T_eq at 445 W', fmtN(rd.dT_eq_K, 2) + ' K', `lumped ${fmtN(445 / th.g_lr, 1)} K`, pill(null, 'DIFFERS')),
        row('radiator effective area', fmtN(rd.A_eff_m2, 3) + ' m2', `${ref.design_used.radiator_area_m2} m2 physical`, pill(null, 'INFO')),
        row('whole chain, die, max (switch off, 60 s steps)', fmtN(chOff.max_K, 2) + ' K', L.chain_max_K + ' K', pill(chOff.max_K <= L.chain_max_K)),
        row('whole chain, die, rms', fmtN(chOff.rms_K, 2) + ' K', L.chain_rms_K + ' K', pill(chOff.rms_K <= L.chain_rms_K)),
        row('whole chain, run completed', `${fmtN(chOff.t_reached_s / 60, 0)} of ${fmtN(L.chain_planned_s / 60, 0)} min`, 'two orbits', pill(false, 'PARTIAL')),
        row('whole chain with the switch on (the v0.3 design)', fmtN(chOn.max_K, 1) + ' K', 'not a valid comparison', pill(false, 'INVALID')))),
    el('div', { class: 'bx-note bad' }, `The whole-chain check FAILED: ${fmtN(chOff.max_K, 1)} K against ${L.chain_max_K} K, rms ${fmtN(chOff.rms_K, 2)} K against ${L.chain_rms_K} K, and only ${fmtN(100 * chOff.t_reached_s / L.chain_planned_s, 0)} % of the planned run finished. `,
      `The worst point is the first step after the GPU drops 400 to 73 W, where the lumped model alone moves ${L.lumped_step_effect_K} K between 20 s and 60 s steps; a ${L.freeze_deficit_K} K deficit late in the PCM freeze is a real, unexplained difference. The switch behaviour of the design is not cross-checked at all.`),
    el('div', { class: 'bx-note' }, `G_lr = ${th.g_lr} W/K is the least supported number in the network: the FE panel alone conducts ${fmtN(rd.G_lr_W_K, 0)} W/K with pipes along the long side and ${L.panel_only_pipes_across_W_K} W/K with pipes across. The ${th.g_lr} W/K survives only as a total that includes an unmodelled loop-to-evaporator interface (about ${fmtN(ch[0].g_if_W_K, 0)} W/K). Its sensitivity is in the tornado below.`));
  // (2) Monte Carlo and tornado
  const c2 = el('div', { class: 'bx-card' });
  grid.append(c2);
  const mc = S.e6_mc, tor = S.e6_tornado;
  const over = mc.Tj_max.filter((v) => v > th.t_throttle).length;
  c2.append(el('h3', {}, `Monte Carlo over the assumed inputs (E6, ${mc.n} draws; v0.3 study, 560 km, LTAN 06:00)`));
  const hb = el('div');
  c2.append(hb);
  const lo = Math.floor(Math.min(...mc.Tj_max)), hi = Math.ceil(Math.max(...mc.Tj_max));
  const nb = Math.max(8, hi - lo), bw = (hi - lo) / nb, cnt = new Array(nb).fill(0);
  mc.Tj_max.forEach((v) => { cnt[Math.min(nb - 1, Math.floor((v - lo) / bw))]++; });
  const xs = [], ys = [];
  cnt.forEach((c, i) => { xs.push(lo + i * bw, lo + (i + 1) * bw); ys.push(c, c); });
  const hp = ctx.plot.line(hb, { height: 150, xlabel: 'hottest die temperature of the year (C)', ylabel: 'draws', fmtX: (x) => x.toFixed(1) + ' C', fmtY: (y) => y.toFixed(0),
    series: [{ x: xs, y: ys, color: COL.acc, fill: true, width: 1.4, label: 'draws' }], vlines: [{ x: th.t_throttle, color: '#b8901a' }], ylim: [0, Math.max(...cnt) + 2] });
  c2.append(el('div', { class: 'bx-row', style: { gap: '18px', margin: '6px 0' } },
    ctx.ui.metric({ label: 'Die above 85 C', value: fmtN(100 * mc.p_tj_over_85, 1), unit: '%', tag: 'C', limit: `${over} of ${mc.n} draws; no limit was set`, state: 'warm' }),
    ctx.ui.metric({ label: 'Tokens per day p5 / p50 / p95', value: `${fmtN(mc.tok_p5 / 1e9, 2)} / ${fmtN(mc.tok_p50 / 1e9, 2)} / ${fmtN(mc.tok_p95 / 1e9, 2)}`, unit: 'G', tag: 'C' })),
    el('div', { class: 'bx-faint' }, 'Uniform draws over the ten [A] ranges of the tornado, power-follow controller, six sample days and five orbits per draw (mission_study.e6). The 85 C line is dashed. A third of the plausible designs reach the hardware slowdown at least once in the year. The pile-up just above 85 C is the modelled hardware throttle (40 W per K) holding the die there: the margin is thin, and the throttle turns it into lost tokens rather than heat.'));
  const tb = el('div');
  c2.append(el('h3', { style: { marginTop: '12px' } }, `Tornado: hottest die temperature (base ${fmtN(tor.base.Tj_max, 1)} C)`), tb);
  const rows = tor.rows.slice().sort((a, b) => Math.abs(b.tj_hi - b.tj_lo) - Math.abs(a.tj_hi - a.tj_lo));
  const mx = Math.max(...rows.map((r) => Math.max(Math.abs(r.tj_lo - tor.base.Tj_max), Math.abs(r.tj_hi - tor.base.Tj_max))));
  tb.append(el('div', { class: 'bx-sens', style: { gridTemplateColumns: 'minmax(0,1fr) 140px 90px' } },
    rows.flatMap((r) => {
      const a = r.tj_lo - tor.base.Tj_max, b = r.tj_hi - tor.base.Tj_max;
      const seg = (v, c) => el('i', { style: v >= 0 ? { left: '50%', width: (50 * v / mx) + '%', background: c } : { right: '50%', width: (50 * -v / mx) + '%', background: c } });
      return [el('div', {}, r.name, ' ', tag('A')), el('div', { class: 'bar' }, seg(a, 'rgba(209,75,84,0.75)'), seg(b, 'rgba(78,121,167,0.75)')), el('div', { class: 'v' }, `${sgn(a, 1)} / ${sgn(b, 1)}`)];
    })),
    el('div', { class: 'bx-faint', style: { marginTop: '4px' } }, 'K change of the year\'s hottest die for the low (red) and high (blue) end of each assumed range, power-follow controller ', tag('C'), '.'));
  // (3) PCM and switch
  const c3 = el('div', { class: 'bx-card' });
  grid.append(c3);
  const e4 = S.e4, e4k = Object.keys(e4);
  const cl = [COL.acc, COL.ok, COL.bad];
  const p3 = el('div');
  c3.append(el('h3', {}, 'Die temperature swing per orbit against PCM mass (E4, v0.3 study)'), p3,
    el('div', { class: 'bx-legend' }, e4k.map((k, i) => el('span', {}, el('i', { style: { background: cl[i] } }), k))),
    el('div', { class: 'bx-faint' }, `Worst eclipse day (day 200), power-follow controller, eight orbits [C]. The conductance switch does most of the work: at 1.2 kg of PCM the swing is ${fmtN(e4[e4k[0]].swing[3], 0)} K with a fixed radiator and ${fmtN(e4[e4k[2]].swing[3], 0)} K with the switch. Not cross-checked in FE (switch-on run invalid). The switch mass, 0.5 kg, has no source [A].`));
  const pp = ctx.plot.line(p3, { height: 160, xlabel: 'PCM mass (kg)', ylabel: 'K', fmtX: (x) => x.toFixed(1) + ' kg', fmtY: (y) => y.toFixed(1),
    series: e4k.map((k, i) => ({ x: e4[k].pcm_kg, y: e4[k].swing, color: cl[i], points: true, r: 2.5, label: k.split(',')[0], unit: 'K' })) });
  // (3b) the switch trade, computed here with the validated port (found while building this page)
  const c5 = el('div', { class: 'bx-card' });
  grid.append(c5);
  const tradeBox = el('div', { class: 'bx-busy' }, 'computing the switch trade over the study sample days ...');
  const S3 = ref.scenarios.find((x) => x.id === 'S3');
  c5.append(el('h3', {}, `The switch trade: less swing, less margin (v${ref.design_version || '0.3'})`),
    el('p', {}, `On the worst sample day (day ${S3.doy}) with the power-follow controller and the switch removed, the Python simulator gives a hottest die of ${fmtN(S3.py.Tj_max, 1)} C (reference run S3) `, tag('C'),
      '. The table compares it with the switch on over all sample days. In sunlight the loop sits near 50 C, inside the 40 to 52 C band of the valve, so the radiator link runs below full conductance exactly when the GPU is at full power.'), tradeBox);
  let tradeAlive = true;
  setTimeout(() => {
    if (!tradeAlive) return;
    const DAYS = ctx.data.mission.days.map((d) => d.doy);
    const out = {};
    for (const sw of [true, false]) {
      let tj = -1e9, swing = 0, tok = 0;
      for (const doy of DAYS) {
        const cas = makeCase(ref, { d_over: { loop_switch: sw }, controller: 'power-follow' });
        const r = simulate(ref.consts, ref.throughput, cas, makeOrbit(ref.consts, doy, cas), 6, false);
        tj = Math.max(tj, r.Tj_max); swing = Math.max(swing, r.swing_Tj); tok += r.tokens_day / DAYS.length;
      }
      out[sw] = { tj, swing, tok };
    }
    if (!tradeAlive) return;
    tradeBox.replaceChildren(el('table', { class: 'bx-table' }, el('thead', {}, el('tr', {}, ['power-follow, ' + DAYS.length + ' sample days', 'switch on (design)', 'switch off'].map((h) => el('th', {}, h)))),
      el('tbody', {}, [['hottest die of the year', (o) => fmtN(o.tj, 1) + ' C'], ['largest die swing in one orbit', (o) => fmtN(o.swing, 1) + ' K'], ['mean tokens per day', (o) => fmtN(o.tok / 1e9, 3) + ' G']].map(([a, f]) =>
        el('tr', {}, el('td', {}, a), el('td', { class: 'num' }, f(out[true]), ' ', tag('C')), el('td', { class: 'num' }, f(out[false]), ' ', tag('C')))))),
    el('div', { class: 'bx-faint', style: { marginTop: '6px' } }, `The bundle's ${DAYS.length} sample days (mission_study.DAYS), power-follow controller, six orbits, the v${ref.design_version || '0.3'} design at ${ref.consts.h_km} km, run here with the validated JavaScript port. The switch buys ${fmtN(out[false].swing - out[true].swing, 0)} K less swing per orbit (thermal cycling of the die, solder and the HBM stack) for ${fmtN(out[true].tj - out[false].tj, 1)} K less margin to 85 C. Raising the full-open point above the sunlit loop temperature would recover the margin; that variant is not studied.`));
  }, 600);
  // (4) what is not verified
  const c4 = el('div', { class: 'bx-card' });
  grid.append(c4);
  c4.append(el('h3', {}, 'Not verified, stated plainly'), el('ul', { class: 'bx-list' },
    el('li', {}, 'Nothing here is measured. Every thermal capacity and resistance of the network except the PCM properties is assumed [A]; the FE work checks the codes and the network, not the inputs.'),
    el('li', {}, 'The lumped model is a 5-node network; a production model (ESATAN-TMS, Thermal Desktop) would split each node by geometry, about 300 to 600 nodes (T-001 note 6).'),
    el('li', {}, 'The PCM reduced-order resistance r(f) was fitted on melting and is applied to freezing; the ROM geometry is 0.375 mm fins although labelled 0.5 mm (FE finding).'),
    el('li', {}, 'The thermostatic switch law s(T) on the loop node, its 40 and 52 C set points and its 0.04 floor are assumptions; the valve and pump hydraulics are not simulated.'),
    el('li', {}, 'The radiator environment is the hot case with end-of-life coating for the whole year; the cold case and beginning-of-life are not run in this view.'),
    el('li', {}, 'The hardware throttle (40 W per K above 85 C) and the 90 C shutdown are assumed behaviours of the card, not measured on an H100 NVL [A].'),
    el('li', {}, 'This page runs a JavaScript port. It matches the Python simulator to the stored precision on the eight reference runs above; settings outside those runs are the same code path but are not individually compared.')));
  return { destroy() { tradeAlive = false; hp.destroy(); pp.destroy(); } };
}
