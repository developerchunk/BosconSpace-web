// What-if explorer: controls, six-orbit plots and the margin analysis. No em dash anywhere (project rule).
import { COL, eclipseBands, fmtN, sgn, dateOfDoy, lastOrbitRange, argmax, debouncer, runSettings } from './common.js';

export function createExplorer(host, ctx, ref, { getSettings, setSettings, onStep, baseline }) {
  const { el, tag, slider, seg, toggle, metric } = ctx.ui;
  const th = ref.thermal_default, d0 = ref.design_used, Y = ref.year, T = ref.consts.period_s, VER = ref.design_version || '0.3';
  const SD = ref.sample_days || { worst: 200, high_beta: 90 };
  const grid = el('div', { class: 'bx-grid bx-g-ex' });
  host.append(grid);

  // ---------------------------------------------------------------- controls
  const ctl = el('div', { class: 'bx-card bx-ctl' });
  grid.append(ctl);
  const s0 = getSettings();
  const W = {};
  const set = (k) => (v) => setSettings({ [k]: v });
  const g1 = el('div', { class: 'grp' }, el('h3', {}, 'GPU and controller'));
  W.cap = slider({ label: 'GPU power cap', min: d0.gpu_cap_min_w, max: d0.gpu_tdp_w, step: 10, value: s0.cap, unit: 'W', tagged: 'A', onInput: set('cap') });
  W.controller = seg([['naive', 'naive'], ['power-follow', 'power-follow'], ['thermal-aware', 'thermal-aware']], s0.controller, set('controller'));
  W.cie = toggle('battery runs the GPU in eclipse', s0.cie, set('cie'));
  g1.append(W.cap, el('div', { class: 'bx-faint' }, 'controller'), W.controller, W.cie,
    el('div', { class: 'bx-faint' }, `NVL cap range ${d0.gpu_cap_min_w} to ${d0.gpu_tdp_w} W `, tag('P'), `; v${VER} uses ${d0.gpu_cap_w} W `, tag('A')));
  const g2 = el('div', { class: 'grp' }, el('h3', {}, 'Radiator'));
  W.mode = seg([['slee', 'SLEE fin, 2 faces'], ['fin', 'along-track fin (nadir)'], ['backface', 'array back, 1 face']], s0.mode, (v) => setSettings({ mode: v }));
  W.area = slider({ label: 'Radiator panel area', min: 0.2, max: 1.6, step: 0.01, value: s0.area, unit: 'm2', fmt: (v) => v.toFixed(2), tagged: 'C', onInput: set('area') });
  W.eps = slider({ label: 'Emittance', min: 0.70, max: 0.92, step: 0.01, value: s0.eps, fmt: (v) => v.toFixed(2), tagged: 'A', onInput: set('eps') });
  W.alpha = slider({ label: 'End-of-life solar absorptance', min: 0.15, max: 0.60, step: 0.01, value: s0.alpha, fmt: (v) => v.toFixed(2), tagged: 'A', onInput: set('alpha') });
  W.sw = toggle('thermostatic conductance switch (TCV-101)', s0.sw, set('sw'));
  g2.append(W.mode, W.area, W.eps, W.alpha, W.sw);
  const g3 = el('div', { class: 'grp' }, el('h3', {}, 'Storage'));
  W.pcm = slider({ label: 'PCM mass (RT55-like, melt 54 C)', min: 0, max: 4.8, step: 0.1, value: s0.pcm, unit: 'kg', fmt: (v) => v.toFixed(1), tagged: 'A', onInput: set('pcm') });
  g3.append(W.pcm);
  const g4 = el('div', { class: 'grp' }, el('h3', {}, 'Season'));
  const dayInfo = el('div', { class: 'bx-faint' });
  W.doy = slider({ label: 'Day (after 1 June 2028)', min: 0, max: 364, step: 1, value: s0.doy, fmt: (v) => String(v), tagged: 'C', onInput: set('doy') });
  let worstDoy = 0; Y.ecl_frac.forEach((f, i) => { if (f > Y.ecl_frac[worstDoy]) worstDoy = i; });
  const quick = el('div', { class: 'bx-row' },
    el('button', { class: 'bx-btn', onclick: () => setSettings({ doy: SD.worst }) }, `day ${SD.worst} (hottest sample day)`),
    el('button', { class: 'bx-btn', onclick: () => setSettings({ doy: worstDoy }) }, `day ${worstDoy} (longest eclipse)`),
    el('button', { class: 'bx-btn', onclick: () => setSettings({ doy: SD.high_beta }) }, `day ${SD.high_beta} (largest |beta|)`));
  const yearBox = el('div', {});
  g4.append(W.doy, dayInfo, yearBox, quick);
  const g5 = el('div', { class: 'grp' },
    el('button', { class: 'bx-btn', onclick: () => setSettings(Object.assign({}, baseline.s)) }, `Reset to the v${VER} design`),
    el('p', { class: 'bx-faint' }, `Hot environment, end-of-life array and coating, ${ref.consts.h_km} km, LTAN ${String(Math.floor(ref.consts.ltan_h)).padStart(2, '0')}:${String(Math.round(ref.consts.ltan_h % 1 * 60)).padStart(2, '0')}, array ${ref.arch === 'C' ? 'held on the Sun when lit (SLEE)' : 'body-fixed along the orbit normal'}, 20 s implicit Euler steps,` + ' six orbits from a warm start (die, plate, loop 60 C, radiator 48 C, PCM liquid if any). Statistics are over the sixth orbit, as in the study.'));
  ctl.append(g1, g2, g3, g4, g5);
  const yearPlot = ctx.plot.line(yearBox, { height: 92, xlabel: '', ylabel: 'min', pad: { l: 30, r: 6, t: 6, b: 16 }, fmtX: (x) => 'day ' + Math.round(x), fmtY: (y) => y.toFixed(1),
    series: [{ x: Y.doy, y: Y.ecl_frac.map((f) => f * T / 60), color: COL.alb, width: 1.4, label: 'eclipse', unit: 'min' }], xlim: [0, 364], vlines: [{ x: s0.doy, color: COL.sun }] });

  // ---------------------------------------------------------------- plots
  const pc = el('div', { class: 'bx-card' });
  grid.append(pc);
  const head = el('div', { class: 'bx-plotlab' });
  pc.append(el('h3', {}, 'Six orbits, re-simulated live'), head);
  const P = {};
  function mk(key, title, keys, height) {
    const lab = el('div', { class: 'bx-plotlab' }, el('span', {}, el('b', {}, title)), el('span', {}, keys.map(([c, l]) => el('span', { class: 'bx-key' }, el('i', { style: { background: c } }), l))));
    const box = el('div');
    pc.append(lab, box);
    P[key] = ctx.plot.line(box, { height, series: [{ x: [0, 1], y: [0, 1] }], xlabel: key === 'tok' ? 'time (min)' : '', pad: { l: 46, r: 10, t: 8, b: key === 'tok' ? 30 : 16 },
      fmtX: (x) => x.toFixed(1) + ' min', fmtY: (y) => y.toFixed(1), onHover: (x) => onStep(Math.round(x * 3)) });
  }
  mk('tj', 'Die and cold plate (C)', [[COL.die, 'die Tj'], [COL.plate, 'cold plate'], ['#b8901a', 'slowdown 85'], ['#b3261e', 'shutdown 90']], 150);
  mk('tt', 'PCM, loop and radiator (C)', [[COL.pcm, 'PCM'], [COL.loop, 'loop'], [COL.rad, 'radiator']], 130);
  mk('f', 'PCM melt fraction and switch conductance fraction', [[COL.pcm, 'melt fraction'], [COL.acc, 'switch s(T_loop)']], 92);
  mk('pw', 'Power (W)', [[COL.die, 'GPU (after throttle)'], ['#1a1e23', 'controller cap'], [COL.sun, 'array to bus'], [COL.dim, 'total load']], 120);
  mk('soc', 'Battery state of charge (%)', [[COL.acc, 'SoC'], ['#b3261e', 'brownout 5 %'], ['#b8901a', 'restart gate 30 %']], 92);
  mk('tok', 'Tokens per second', [[COL.violet, 'tokens/s (inference, relative throughput x 15,270)']], 110);
  pc.append(el('div', { class: 'bx-faint' }, 'Shaded: eclipse. Hover any plot to move the time cursor; the network and coolant loop below follow it. Every curve is the JavaScript port of sim/mission_sim.py ', ctx.ui.tag('C'), ', validated step by step against the Python run at the end of this page.'));

  // ---------------------------------------------------------------- side: metrics, margin ladder, sensitivity
  const side = el('div', { class: 'bx-card bx-side' });
  grid.append(side);
  const mBox = el('div', { class: 'bx-grid bx-g-m' });
  const ladderBox = el('div');
  const balBox = el('div');
  const sensBox = el('div');
  side.append(el('h3', {}, 'Result, sixth orbit'), mBox, el('h3', { style: { marginTop: '14px' } }, 'Margin to 85 C: where the die temperature comes from'), ladderBox, balBox,
    el('h3', { style: { marginTop: '14px' } }, 'What moves the hottest die temperature'), sensBox);

  let cur = null;
  function update(run) {
    cur = run;
    const { res, orb, cas, s } = run, R = res.rec, n = res.nsteps;
    const x = Array.from(R.t, (t) => t / 60);
    const bands = eclipseBands(R, (i) => x[i]);
    const xl = [0, x[n - 1] + 1 / 3];
    const tjMax = Math.max(...R.Tj), tjMin = Math.min(...R.Tj, ...R.Tc);
    P.tj.update({ xlim: xl, bands, ylim: [Math.floor(tjMin - 3), Math.max(94, Math.ceil(tjMax + 2))],
      hlines: [{ y: th.t_throttle, color: '#b8901a', label: 'slowdown 85 C' }, { y: th.t_shutdown, color: '#b3261e', label: 'shutdown 90 C' }],
      series: [{ x, y: R.Tc, color: COL.plate, width: 1.2, label: 'plate', unit: 'C' }, { x, y: R.Tj, color: COL.die, width: 1.8, label: 'die', unit: 'C' }] });
    const tlo = Math.min(...R.Tr, ...R.Tl), thi = Math.max(...R.Tp, ...R.Tl, ...R.Tr);
    P.tt.update({ xlim: xl, bands, ylim: [Math.floor(tlo - 3), Math.ceil(thi + 3)],
      hlines: cas.th.switch ? [{ y: th.sw_close, color: 'rgba(78,121,167,0.65)', label: 'switch closes 40 C' }, { y: th.sw_open, color: 'rgba(78,121,167,0.65)', label: 'fully open 52 C' }] : [],
      series: [{ x, y: R.Tr, color: COL.rad, label: 'radiator', unit: 'C' }, { x, y: R.Tl, color: COL.loop, label: 'loop', unit: 'C' }].concat(cas.th.pcm_kg > 0 ? [{ x, y: R.Tp, color: COL.pcm, label: 'PCM', unit: 'C' }] : []) });
    P.f.update({ xlim: xl, bands, ylim: [-0.05, 1.08], fmtY: (y) => y.toFixed(3),
      series: [{ x, y: R.sw, color: COL.acc, width: 1.3, label: 's', unit: '' }].concat(cas.th.pcm_kg > 0 ? [{ x, y: R.f, color: COL.pcm, label: 'melt', unit: '' }] : []) });
    const pmax = Math.max(...R.load, ...R.gen.map((g) => g * cas.design.pcdu_eff), cas.design.gpu_cap_w) * 1.08;
    P.pw.update({ xlim: xl, bands, ylim: [0, pmax], fmtY: (y) => y.toFixed(0),
      series: [{ x, y: Array.from(R.gen, (g) => g * cas.design.pcdu_eff), color: COL.sun, width: 1.2, label: 'array to bus', unit: 'W' },
        { x, y: R.load, color: COL.dim, width: 1.0, label: 'load', unit: 'W' },
        { x, y: R.cap, color: 'rgba(26,30,35,0.55)', width: 1, dash: [4, 3], label: 'cap', unit: 'W' },
        { x, y: R.p_gpu, color: COL.die, width: 1.8, label: 'GPU', unit: 'W' }] });
    P.soc.update({ xlim: xl, bands, ylim: [0, 105], fmtY: (y) => y.toFixed(1),
      hlines: [{ y: 5, color: '#b3261e', label: 'brownout 5 %' }, { y: 30, color: '#b8901a', label: 'restart gate 30 %' }],
      series: [{ x, y: Array.from(R.soc, (v) => 100 * v), color: COL.acc, label: 'SoC', unit: '%' }] });
    P.tok.update({ xlim: xl, bands, ylim: [0, Math.max(1000, ...R.tok) * 1.1], fmtY: (y) => y.toFixed(0),
      series: [{ x, y: R.tok, color: COL.violet, label: 'tokens/s', unit: '' }] });
    yearPlot.update({ vlines: [{ x: s.doy, color: COL.sun }] });
    dayInfo.textContent = `${dateOfDoy(ref, s.doy)}: beta ${fmtN(orb.beta, 1)} deg, eclipse ${fmtN(orb.ecl_frac * orb.T / 60, 1)} min of ${fmtN(orb.T / 60, 1)} min per orbit [C]`;
    head.replaceChildren(el('span', {}, `beta ${fmtN(orb.beta, 1)} deg, eclipse ${fmtN(orb.ecl_frac * orb.T / 60, 1)} min/orbit, array ${fmtN(res.p_gen_sun, 0)} W in sun, battery ${fmtN(res.battery_wh, 0)} Wh`),
      el('span', {}, `simulated in ${fmtN(run.ms, 0)} ms`));
    // metrics
    const marg = th.t_throttle - res.Tj_max;
    const b = baseline.res;
    mBox.replaceChildren(
      metric({ label: 'Hottest die', value: fmtN(res.Tj_max, 1), unit: 'C', tag: 'C', limit: 'slowdown 85 C, shutdown 90 C', state: res.Tj_max > th.t_shutdown ? 'bad' : res.Tj_max > th.t_throttle ? 'warm' : 'ok' }),
      metric({ label: 'Margin to 85 C', value: sgn(marg, 1), unit: 'K', tag: 'C', limit: 'design target 80 C (5 K) [A]', state: marg < 0 ? 'bad' : marg < 5 ? 'warm' : 'ok' }),
      metric({ label: 'Tokens per day', value: fmtN(res.tokens_day / 1e9, 3), unit: 'G', tag: 'C', limit: `v${VER} here: ${fmtN(b.tokens_day / 1e9, 3)} G (${sgn(100 * (res.tokens_day / b.tokens_day - 1), 1)} %)` }),
      metric({ label: 'Battery minimum', value: fmtN(100 * res.soc_min, 1), unit: '%', tag: 'C', limit: 'brownout cut 5 %, restart gate 30 %', state: res.soc_min < 0.05 ? 'bad' : res.soc_min < 0.3 ? 'warm' : 'ok' }),
      metric({ label: 'Die swing per orbit', value: fmtN(res.swing_Tj, 1), unit: 'K', tag: 'C', limit: 'no limit set; drives thermal cycling (E4)' }),
      metric({ label: 'Radiator range', value: `${fmtN(res.Tr_min, 0)} to ${fmtN(res.Tr_max, 0)}`, unit: 'C', tag: 'C', limit: 'no limit set' }),
      metric({ label: 'Productive time', value: fmtN(100 * res.productive_frac[res.productive_frac.length - 1], 1), unit: '%', tag: 'C', limit: 'cap at least 200 W' }),
      metric({ label: 'Coolest die', value: fmtN(res.Tj_min, 1), unit: 'C', tag: 'C', limit: 'no limit set' }));
    ladder();
    scheduleSens();
  }

  function ladder() {
    const { res, cas } = cur, R = res.rec, [i0, i1] = lastOrbitRange(res);
    const k = argmax(R.Tj, i0, i1);
    const Tj = R.Tj[k], Tc = R.Tc[k], Tl = R.Tl[k], Tr = R.Tr[k];
    const lo = Math.min(-20, Math.floor((Tr - 10) / 10) * 10), hi = 95;
    const X = (v) => (100 * (v - lo) / (hi - lo)).toFixed(2) + '%';
    const segs = [[lo, Tr, 'rgba(61,154,144,0.4)'], [Tr, Tl, COL.loop], [Tl, Tc, COL.plate], [Tc, Tj, COL.die]];
    const L = el('div', { class: 'bx-ladder' });
    for (const [a, b, c] of segs) { const x0 = Math.min(a, b), x1 = Math.max(a, b); L.append(el('div', { class: 'seg', style: { left: X(x0), width: `calc(${X(x1)} - ${X(x0)})`, background: c } })); }
    for (const [v, c, lab] of [[th.t_throttle, '#b8901a', '85'], [th.t_shutdown, '#b3261e', '90']]) L.append(el('div', { class: 'lim', style: { left: X(v), borderColor: c } }, el('span', { style: { color: c } }, lab)));
    for (let v = Math.ceil(lo / 20) * 20; v <= hi; v += 20) L.append(el('div', { class: 'ax', style: { left: X(v) } }, String(v)));
    const t = cas.th, swk = R.sw[k];
    const rows = [
      [COL.die, 'die to cold plate', Tj - Tc, `${fmtN(R.q_jc[k], 0)} W x r_jc ${t.r_jc} K/W`, 'A'],
      [COL.plate, 'cold plate to loop', Tc - Tl, `${fmtN(R.q_cl[k], 0)} W x r_cl ${t.r_cl} K/W`, 'A'],
      [COL.loop, 'loop to radiator', Tl - Tr, `${fmtN(R.q_lr[k], 0)} W / (G_lr ${t.g_lr} W/K x s ${fmtN(swk, 2)})`, 'A'],
      ['rgba(61,154,144,0.9)', 'radiator temperature', Tr, 'set by emission against absorbed loads and storage', 'C'],
    ];
    ladderBox.replaceChildren(
      el('div', { class: 'bx-small' }, `At the hottest instant of the sixth orbit (${fmtN(R.t[k] / 60, 1)} min${R.shadow[k] ? ', eclipse' : ', sunlit'}): die ${fmtN(Tj, 1)} C `, ctx.ui.tag('C')),
      L,
      el('table', { class: 'bx-table' }, el('tbody', {}, rows.map(([c, a, v, why, tg]) => el('tr', {},
        el('td', {}, el('span', { class: 'bx-key' }, el('i', { style: { background: c } }), a)), el('td', { class: 'num' }, (a.startsWith('radiator') ? '' : '+') + fmtN(v, 1) + (a.startsWith('radiator') ? ' C' : ' K')),
        el('td', { class: 'bx-faint' }, why, ' ', ctx.ui.tag(tg)))))));
    const em = R.emitted[k], ir = R.q_ir[k], al = R.q_alb[k], so = R.q_sol[k];
    balBox.replaceChildren(el('div', { class: 'bx-small', style: { marginTop: '8px' } },
      `Radiator at that instant: emits ${fmtN(em, 0)} W, absorbs ${fmtN(ir, 0)} W Earth IR + ${fmtN(al, 0)} W albedo + ${fmtN(so, 0)} W Sun, receives ${fmtN(R.q_lr[k], 0)} W from the loop `, ctx.ui.tag('C'),
      `. The 85 C margin is mostly the radiator temperature plus the three series drops; the drops scale with power, the radiator term with (power + absorbed) / (emittance x area).`));
  }

  // local sensitivity: re-run the same six orbits with one input moved, report the change of the hottest die temperature
  const deb = debouncer(380);
  let gen = 0;
  function scheduleSens() {
    const my = ++gen;
    sensBox.replaceChildren(el('div', { class: 'bx-busy' }, 'computing ...'));
    deb(() => {
      const s = cur.s, base = cur.res.Tj_max;
      const P = [
        ['radiator area +0.05 m2', 'C', { area: s.area + 0.05 }],
        ['emittance +0.02', 'A', { eps: Math.min(0.95, s.eps + 0.02) }],
        ['EOL absorptance +0.05', 'A', { alpha: s.alpha + 0.05 }],
        ['PCM +0.3 kg', 'A', { pcm: s.pcm + 0.3 }],
        ['GPU cap -20 W', 'A', { cap: Math.max(200, s.cap - 20) }],
        ['G_lr +20 % (50 W/K is the least certain link)', 'A', { g_lr: s.g_lr * 1.2 }],
        ['r_jc +20 % (die, TIM, lid)', 'A', { r_jc: s.r_jc * 1.2 }],
        [s.sw ? 'switch removed' : 'switch added', 'A', { sw: !s.sw }],
      ];
      const rows = []; let i = 0;
      const step = () => {
        if (my !== gen) return;
        if (i < P.length) {
          const [lab, tg, over] = P[i++];
          const r = runSettings(ref, Object.assign({}, s, over), 6, false);
          rows.push([lab, tg, r.res.Tj_max - base, r.res.tokens_day / cur.res.tokens_day - 1]);
          setTimeout(step, 0); return;
        }
        const mx = Math.max(1, ...rows.map((r) => Math.abs(r[2])));
        sensBox.replaceChildren(el('div', { class: 'bx-sens' },
          el('div', { class: 'bx-faint' }, 'input change'), el('div', { class: 'bx-faint' }, 'change of hottest die'), el('div', { class: 'bx-faint', style: { textAlign: 'right' } }, 'K'),
          rows.flatMap(([lab, tg, dT]) => [el('div', {}, lab, ' ', ctx.ui.tag(tg)),
            el('div', { class: 'bar' }, el('i', { style: dT >= 0 ? { left: '50%', width: (50 * dT / mx) + '%', background: COL.bad } : { right: '50%', width: (50 * -dT / mx) + '%', background: COL.ok } })),
            el('div', { class: 'v' }, sgn(dT, 2))])),
          el('div', { class: 'bx-faint', style: { marginTop: '6px' } }, 'Each row is a full six-orbit re-run with one input moved [C]. Red: hotter. A controller that throttles (thermal-aware) can hide a change in temperature and show it in tokens instead.'));
      };
      step();
    });
  }

  function setControls(s) {
    W.cap.set(s.cap); W.area.set(s.area); W.eps.set(s.eps); W.alpha.set(s.alpha); W.pcm.set(s.pcm); W.doy.set(s.doy);
    W.controller.set(s.controller); W.mode.set(s.mode); W.sw.input.checked = s.sw; W.cie.input.checked = s.cie;
  }
  function setStep(k) {
    if (!cur) return;
    const x = cur.res.rec.t[Math.max(0, Math.min(cur.res.nsteps - 1, k))] / 60;
    for (const p of Object.values(P)) p.cursor(x);
  }
  return { update, setStep, setControls, destroy() { gen++; deb.cancel(); for (const p of Object.values(P)) p.destroy(); yearPlot.destroy(); } };
}
