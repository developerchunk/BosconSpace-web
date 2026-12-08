// BCS-1 Mission Explorer, Compute view: how the GPU is run. The D-001 data path, the thermal-aware cap loop and the GPU power
// state machine, all driven by the JavaScript port of the mission simulator; throughput against cap and the cap sweep; radiation
// and single events with the known-answer test; one honest comparison. No em dash anywhere (project rule).
import { loadRef, injectStyle, store, defaultSettings, runSettings, lastOrbitRange, argmax, fmtN, STATE_COL, COL, spyNav } from './thermal/common.js';
import { STATES } from './thermal/sim.js';
import { createDataPath, createLoop, createStates, createTimeline, TRANS } from './compute/diagrams.js';
import { createThroughput, createRadiation, createKat, createCompare } from './compute/sections.js';

export async function mount(root, ctx) {
  const offStyle = injectStyle();
  const { el, tag } = ctx.ui;
  const page = el('div', { class: 'bx-page' });
  root.append(page);
  page.append(el('div', { class: 'bx-busy', style: { padding: '24px 0' } }, 'Loading the simulator reference data ...'));
  let ref;
  try { ref = await loadRef(ctx); } catch (e) {
    page.replaceChildren(el('div', { class: 'placeholder' }, el('div', {}, el('b', {}, 'Compute'), 'data/thermal_ref.json could not be loaded: ' + e.message)));
    return { unmount() { offStyle(); } };
  }
  if (!root.isConnected) { offStyle(); return { unmount() {} }; }
  page.replaceChildren();
  const disposers = [];
  const d0 = ref.design_used;
  const head = el('div', { class: 'bx-head' });
  const nav = el('nav', { class: 'bx-nav', 'aria-label': 'Compute sections' });
  head.append(el('h1', {}, `Compute: how the ${ref.docs.gpu_card.name} is run`),
    el('div', { class: 'sub' }, `One GPU, capped at ${d0.gpu_cap_w} W, fed by radio passes and an NVMe queue, steered every 20 s by a controller that watches the battery, the Sun and the die temperature. The live parts run the same validated simulator as the Thermal view.`));
  page.append(head, nav);
  const sections = {};
  function section(id, title, sub, lead) {
    const s = el('section', { class: 'bx-sec', id: 'bx-' + id });
    s.append(el('h2', {}, title, sub ? el('small', {}, sub) : null));
    if (lead) s.append(el('p', { class: 'bx-lead' }, ...[].concat(lead)));
    page.append(s);
    sections[id] = s;
    const NAV_SHORT = { 'Data path: prompts in, tokens out': 'Data path', 'The thermal-aware power-cap loop': 'Power-cap loop', 'Radiation: dose and single events': 'Radiation', 'Silent corruption, the known-answer test and faults': 'Faults', 'Throughput against power cap': 'Throughput', 'One honest comparison': 'Comparison' };   // short labels keep the 'On this page' bar on one line; the full title stays as the heading and tooltip
    nav.append(el('button', { type: 'button', title, onclick: () => s.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, NAV_SHORT[title] || title));
    return s;
  }

  // ---------------------------------------------------------------- the run that drives the live diagrams
  // sample days of the current design (thermal_ref.json sample_days: hottest die, largest abs(beta)); v0.3 used day 200 and day 90
  const DW = ref.sample_days ? ref.sample_days.worst : 200, DB = ref.sample_days ? ref.sample_days.high_beta : 90;
  const SCEN = {
    nominal: { label: `v${ref.design_version || '0.3'}, worst sample day (day ${DW})`, s: Object.assign(defaultSettings(ref), { controller: 'thermal-aware', doy: DW }) },
    clear: { label: `v${ref.design_version || '0.3'}, largest |beta| (day ${DB})`, s: Object.assign(defaultSettings(ref), { controller: 'thermal-aware', doy: DB }) },
    shutdown: { label: 'undersized radiator 0.20 m2 (S8)', s: Object.assign(defaultSettings(ref), { controller: 'power-follow', area: 0.20, doy: DW }) },
    brownout: { label: 'naive, 0.30 m2 (S5)', s: Object.assign(defaultSettings(ref), { controller: 'naive', area: 0.30, doy: DW }) },
    explorer: { label: 'Thermal explorer settings', s: null },
  };
  let which = 'nominal';
  const sel = ctx.ui.seg(Object.entries(SCEN).map(([k, v]) => [k, v.label]), which, (v) => {
    if (v === 'explorer' && !store.settings) { ctx.toast('Open the Thermal view and move a control first; showing the design run.'); sel.set(which); return; }
    which = v; rerun();
  });

  // ---------------------------------------------------------------- 1. data path
  const s1 = section('path', 'Data path: prompts in, tokens out', 'BCS1-D-001 A',
    ['Prompts arrive over S-band during ground passes and wait on the NVMe queue; the host runs the inference runtime, the scheduler and the health agent; the GPU sits on PCIe Gen5 x16. The GPU box and the packet rate follow the simulated run at the cursor.']);
  const runBar = el('div', { class: 'bx-card', style: { marginBottom: '10px' } });
  const play = el('button', { class: 'bx-btn' }, 'Play');
  const sp = ctx.ui.seg([['1', '1x'], ['4', '4x'], ['12', '12x']], '4', (v) => { speed = +v; });
  const rng = el('input', { type: 'range', min: 0, max: 1724, step: 1, value: 0 });
  const out = el('output', {});
  const tlBox = el('div');
  const runInfo = el('div', { class: 'bx-small' });
  runBar.append(el('div', { class: 'bx-row' }, el('span', { class: 'bx-faint' }, 'Run'), sel), el('div', { class: 'bx-scrub' }, play, sp, rng, out), tlBox,
    el('div', { class: 'bx-legend' }, STATES.map((s, i) => el('span', {}, el('i', { style: { background: STATE_COL[i] } }), s)), el('span', {}, el('i', { style: { background: 'rgba(60,70,90,0.3)' } }), 'eclipse (lower strip)')), runInfo);
  s1.append(runBar);
  const c1 = el('div', { class: 'bx-card' });
  s1.append(c1);
  const dp = createDataPath(c1, ctx, ref);
  let playing = false, speed = 4, fstep = 0, step = 0;
  play.addEventListener('click', () => { playing = !playing; play.textContent = playing ? 'Pause' : 'Play'; play.classList.toggle('on', playing); });
  rng.addEventListener('input', () => setStep(+rng.value, true));
  const tl = createTimeline(tlBox, ctx, (k) => setStep(k, true));
  disposers.push(() => tl.destroy());

  // ---------------------------------------------------------------- 2. control loop
  const s2 = section('loop', 'The thermal-aware power-cap loop', 'BCS1-D-001 B',
    ['Every 20 s the OBC takes the power the array can spare after the bus and battery recharge, and the thermal term moves the cap by 4 W for every kelvin the die is away from 80 C. The card itself throttles above 85 C and shuts down above 90 C. The equation lines below are evaluated with the numbers of the simulated step at the cursor.']);
  const c2 = el('div', { class: 'bx-card' });
  s2.append(c2);
  const loop = createLoop(c2, ctx, ref);
  const lp = el('div');
  c2.append(el('div', { class: 'bx-plotlab', style: { marginTop: '10px' } }, el('b', {}, 'Cap candidates and the result (W)'),
    el('span', {}, [[COL.sun, 'power-limited cap_avail'], [COL.acc, 'thermal cap_th'], ['#1a1e23', 'chosen cap'], [COL.die, 'GPU after throttle']].map(([c, l]) => el('span', { class: 'bx-key' }, el('i', { style: { background: c } }), l)))), lp);
  const lp2 = el('div');
  c2.append(el('div', { class: 'bx-plotlab' }, el('b', {}, 'Die temperature (C) against the 80 C set point'), el('span', {}, 'set point 80 C [A], slowdown 85 C, shutdown 90 C')), lp2);
  const pLoop = ctx.plot.line(lp, { height: 150, series: [{ x: [0, 1], y: [0, 1] }], fmtX: (x) => x.toFixed(1) + ' min', fmtY: (y) => y.toFixed(0), pad: { l: 46, r: 10, t: 8, b: 16 }, onHover: (x) => setStep(Math.round(x * 3), true) });
  const pTj = ctx.plot.line(lp2, { height: 120, xlabel: 'time (min)', series: [{ x: [0, 1], y: [0, 1] }], fmtX: (x) => x.toFixed(1) + ' min', fmtY: (y) => y.toFixed(1), onHover: (x) => setStep(Math.round(x * 3), true) });
  disposers.push(() => { pLoop.destroy(); pTj.destroy(); });

  // ---------------------------------------------------------------- 3. state machine
  const s3 = section('states', 'GPU power states', 'BCS1-D-001 C, transitions T1 to T7',
    ['The five states of the supervisor and their transitions, as the simulator implements them. The active state is lit; an arrow thickens on the step a transition fires. Pick the undersized-radiator run to see a thermal shutdown and restart, or the naive run for a battery brownout.']);
  const g3 = el('div', { class: 'bx-grid bx-g-2' });
  const c3 = el('div', { class: 'bx-card' }), c3b = el('div', { class: 'bx-card' });
  g3.append(c3, c3b);
  s3.append(g3);
  const sm = createStates(c3, ctx, ref);
  const transBox = el('div');
  c3b.append(el('h3', {}, 'Transitions in this run'), transBox);

  // ---------------------------------------------------------------- 4. throughput
  const s4 = section('throughput', 'Throughput against power cap', 'research/06, mission study E3',
    ['The measured curve the simulator uses, what it means for energy per token, and the sweep that re-sizes the whole satellite for every cap.']);
  const thr = createThroughput(s4, ctx, ref);
  disposers.push(() => thr.destroy());

  // ---------------------------------------------------------------- 5. radiation
  const s5 = section('radiation', 'Radiation: dose and single events', 'docs/radiation-study.md',
    (() => { const T = ctx.data.radiation.tid5, VM = ctx.data.design.vault_al_mm, t5 = T && T[`Al_${VM}mm`], t10 = T && T.Al_10mm;
      return [`The GPU sits in a ${VM} mm aluminium vault (v0.3: 10 mm; v0.4 ledger step L2 halved it). `,
        t5 && t10 ? el('span', {}, `Five-year dose behind it ${fmtN(t5.tid5, 0)} rad(Si) against ${fmtN(t10.tid5, 0)} at 10 mm, margin to the 2 krad(Si) TPU HBM level ${fmtN(t5.margin_hbm, 2)} against ${fmtN(t10.margin_hbm, 2)} `, ctx.ui.tag('C'), ' (data/rad_study.json tid5; the threshold is [P], the TPU-to-H100 transfer [A]). ') : '',
        'Single events barely respond to shielding and are the operational issue. All event rates are TPU numbers carried over to an H100.']; })());
  const rad = createRadiation(s5, ctx, ref);
  disposers.push(() => rad.destroy());
  const s6 = section('faults', 'Silent corruption, the known-answer test and faults', 'D-001 fault table',
    ['Restarts cost little service time. A silent corruption costs trust, because nothing flags it. The known-answer test is the only detector for it in the design.']);
  let meanTok = 0;
  const kat = createKat(s6, ctx, ref, () => meanTok);

  // ---------------------------------------------------------------- 7. comparison
  const s7 = section('compare', 'One honest comparison', 'sustained GPU power per kg',
    ['Against the one flown GPU satellite, on the one quantity both have, with the uncertainty of the other side stated.']);
  const cmp = createCompare(s7, ctx, ref);
  disposers.push(() => cmp.destroy());

  // ---------------------------------------------------------------- run, step, animate
  let current = null;
  function rerun() {
    const s = which === 'explorer' ? store.settings : SCEN[which].s;
    const t0 = performance.now();
    current = runSettings(ref, s);
    current.ms = performance.now() - t0;
    const R = current.res.rec, n = current.res.nsteps;
    const x = Array.from(R.t, (t) => t / 60);
    const bands = []; let b0 = -1;
    for (let i = 0; i <= n; i++) { const sh = i < n && R.shadow[i] > 0.5; if (sh && b0 < 0) b0 = i; if (!sh && b0 >= 0) { bands.push({ x0: x[b0], x1: x[i - 1] + 1 / 3, color: 'rgba(60,70,90,0.08)' }); b0 = -1; } }
    const clip = (a) => Array.from(a, (v) => (Number.isFinite(v) ? Math.max(-50, Math.min(600, v)) : null));
    pLoop.update({ xlim: [0, x[n - 1]], bands, ylim: [0, Math.max(450, current.cas.design.gpu_cap_w * 1.1)],
      series: [{ x, y: clip(R.cap_pow), color: COL.sun, width: 1.2, label: 'cap_avail', unit: 'W' }, { x, y: clip(R.cap_th), color: COL.acc, width: 1.2, label: 'cap_th', unit: 'W' },
        { x, y: R.cap, color: 'rgba(26,30,35,0.6)', width: 1, dash: [4, 3], label: 'cap', unit: 'W' }, { x, y: R.p_gpu, color: COL.die, width: 1.8, label: 'GPU', unit: 'W' }] });
    pTj.update({ xlim: [0, x[n - 1]], bands, ylim: [Math.min(...R.Tj) - 3, Math.max(94, Math.max(...R.Tj) + 2)],
      hlines: [{ y: 80, color: 'rgba(78,121,167,0.7)' }, { y: 85, color: '#b8901a' }, { y: 90, color: '#b3261e' }],
      series: [{ x, y: R.Tj, color: COL.die, label: 'die', unit: 'C' }] });
    tl.update(current);
    sm.setStats(current);
    // transitions table
    const cnt = {}; const other = {};
    for (let i = 1; i < n; i++) { const a = R.state[i - 1], b = R.state[i]; if (a === b) continue; const id = TRANS[a + '>' + b] || `${STATES[a]} to ${STATES[b]}`; cnt[id] = (cnt[id] || 0) + 1; }
    const rows = ref.docs.transitions.map(([id, a, b, cond]) => {
      const c = (cnt[id] || 0);
      return el('tr', {}, el('td', {}, el('b', {}, id)), el('td', {}, `${a} to ${b}`), el('td', { class: 'bx-faint' }, cond), el('td', { class: 'num' }, String(c)));
    });
    const extra = Object.entries(cnt).filter(([id]) => id.endsWith('*') || id.includes(' to '));
    transBox.replaceChildren(...[el('table', { class: 'bx-table' }, el('thead', {}, el('tr', {}, ['id', 'transition', 'condition [C], from mission_sim', 'count'].map((h) => el('th', {}, h)))), el('tbody', {}, rows)),
      extra.length ? el('div', { class: 'bx-note' }, 'Not on the D-001 sheet but taken by the simulator: ', extra.map(([id, c]) => `${id === 'T6*' ? 'THROTTLE to IDLE' : id === 'T7*' ? 'IDLE to OFF' : id === 'T5*' ? 'IDLE to THROTTLE' : id} (${c})`).join(', '), '. The sheet should carry them.') : null,
      el('div', { class: 'bx-faint' }, 'Counts over all six simulated orbits from a warm start. T2 counts the restart ending, whichever state follows.')].filter(Boolean));
    // mean productive token rate (for the known-answer test)
    let sTok = 0, cTok = 0; for (let i = 0; i < n; i++) if (R.tok[i] > 0) { sTok += R.tok[i]; cTok++; }
    meanTok = cTok ? sTok / cTok : 0;
    kat.draw();
    runInfo.replaceChildren(`${SCEN[which].label}: controller ${current.cas.controller}, radiator ${fmtN(current.cas.design.radiator_area_m2, 2)} m2, PCM ${fmtN(current.cas.th.pcm_kg, 1)} kg, day ${current.s.doy}; `,
      `hottest die ${fmtN(current.res.Tj_max, 1)} C, ${fmtN(current.res.tokens_day / 1e9, 3)} G tokens/day, battery minimum ${fmtN(100 * current.res.soc_min, 1)} % (sixth orbit) `, tag('C'), ` simulated in ${fmtN(current.ms, 0)} ms.`);
    rng.max = n - 1;
    if (step >= n) step = 0;
    if (which === 'shutdown' || which === 'brownout') { const i = Array.from(R.state).indexOf(0); fstep = i > 0 ? Math.max(0, i - 6) : fstep; }
    setStep(fstep, false);
  }
  function setStep(k, fromUser) {
    if (!current) return;
    const n = current.res.nsteps;
    step = Math.max(0, Math.min(n - 1, Math.round(k)));
    if (fromUser) fstep = step;
    const R = current.res.rec, tmin = R.t[step] / 60, T = current.res.orbit_s / 60;
    rng.value = step;
    out.textContent = `${fmtN(tmin, 1)} min (orbit ${Math.floor(tmin / T) + 1}) ${R.shadow[step] ? 'eclipse' : 'sun'}, ${STATES[R.state[step]]}`;
    dp.setStep(current, step); loop.setStep(current, step); sm.setStep(current, step); tl.setStep(step);
    pLoop.cursor(R.t[step] / 60); pTj.cursor(R.t[step] / 60);
  }
  rerun();
  { const [i0, i1] = lastOrbitRange(current.res); fstep = argmax(current.res.rec.Tj, i0, i1) - 40; setStep(fstep, true); }
  const stopLoop = ctx.ui.loop((dt) => {
    if (!current) return;
    if (playing) { fstep += dt * speed * 14.4; if (fstep >= current.res.nsteps) fstep = 0; if (Math.floor(fstep) !== step) setStep(Math.floor(fstep)); }
    dp.tick(dt);
  });

  disposers.push(spyNav(page, nav));
  return {
    unmount() {
      stopLoop();
      for (const d of disposers) { try { d(); } catch (e) { console.error(e); } }
      root.replaceChildren();
      offStyle();
    },
  };
}
