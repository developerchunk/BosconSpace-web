// BCS-1 Mission Explorer, Thermal view: the heat path and a live port of the mission simulator.
// Sections: what-if explorer, thermal network (T-001), coolant loop (T-002), radiator face study, JS against Python, honesty panel.
// All simulation runs in the browser (modules/thermal/sim.js), validated against data/thermal_ref.json from the Python simulator.
// No em dash anywhere (project rule).
import { loadRef, injectStyle, store, defaultSettings, runSettings, lastOrbitRange, argmax, fmtN, STATE_COL, spyNav } from './thermal/common.js';
import { STATES } from './thermal/sim.js';
import { createExplorer } from './thermal/explorer.js';
import { createNetwork } from './thermal/network.js';
import { createPid } from './thermal/pid.js';
import { createFaces, createValidation, createHonesty } from './thermal/panels.js';

const NUM_KEYS = { cap: 'cap', area: 'area', pcm: 'pcm', eps: 'eps', alpha: 'alpha', doy: 'doy' };

export async function mount(root, ctx) {
  const offStyle = injectStyle();
  const { el, tag } = ctx.ui;
  const page = el('div', { class: 'bx-page' });
  root.append(page);
  page.append(el('div', { class: 'bx-busy', style: { padding: '24px 0' } }, 'Loading the simulator reference data ...'));
  let ref;
  try { ref = await loadRef(ctx); } catch (e) {
    page.replaceChildren(el('div', { class: 'placeholder' }, el('div', {}, el('b', {}, 'Thermal'), 'data/thermal_ref.json could not be loaded: ' + e.message + '. Run satellite/site/modules/thermal/export_thermal_ref.py.')));
    return { unmount() { offStyle(); } };
  }
  if (!root.isConnected) { offStyle(); return { unmount() {} }; }
  page.replaceChildren();
  const disposers = [];

  // ---------------------------------------------------------------- settings: shared store, URL parameters
  const baseS = defaultSettings(ref);
  const t0 = performance.now();
  const baseline = runSettings(ref, baseS);
  baseline.ms = performance.now() - t0;
  let settings = Object.assign({}, baseS, store.settings || {});
  function fromParams(p) {
    const o = {};
    for (const [k, key] of Object.entries(NUM_KEYS)) if (p.has(k) && Number.isFinite(+p.get(k))) o[key] = +p.get(k);
    if (p.has('mode') && ['slee', 'fin', 'backface'].includes(p.get('mode'))) o.mode = p.get('mode');
    if (p.has('controller') && ['naive', 'power-follow', 'thermal-aware'].includes(p.get('controller'))) o.controller = p.get('controller');
    if (p.has('switch')) o.sw = p.get('switch') !== '0';
    return o;
  }
  Object.assign(settings, fromParams(ctx.params()));

  // ---------------------------------------------------------------- header and navigation (buttons: the hash is the router's)
  const head = el('div', { class: 'bx-head' });
  const nav = el('nav', { class: 'bx-nav', 'aria-label': 'Thermal sections' });
  const d0 = ref.design_used;
  head.append(el('h1', {}, `Thermal: how BCS-1 gets rid of ${fmtN(d0.gpu_cap_w + d0.host_w + d0.storage_net_w, 0)} W`),
    el('div', { class: 'sub' }, `Design v${ref.design_version || '0.3'}: die to cold plate to a pumped loop to a ${d0.radiator_area_m2} m2 two-face ${d0.radiator_mode === 'slee' ? 'fin held edge-on to the Sun and the Earth (SLEE attitude)' : 'fin'}, `,
      d0.pcm_kg > 0 ? `a ${d0.pcm_kg} kg PCM buffer ` : 'no phase-change buffer ', `and a thermostatic conductance switch, at ${fmtN(ref.consts.h_km, 0)} km, LTAN ${String(Math.floor(ref.consts.ltan_h)).padStart(2, '0')}:${String(Math.round(ref.consts.ltan_h % 1 * 60)).padStart(2, '0')}, where every orbit has an eclipse of up to ${fmtN(ref.consts.ecl_max_min_battery, 1)} min. `,
      'Everything below is the mission simulator, re-run in this browser as you move a control.'));
  page.append(head, nav);
  // ---------------------------------------------------------------- caution: the Elmer cross-check (data/xcheck_thermal.json), pending the fix study
  {
    const xr = ctx.data.xcheck && ctx.data.xcheck.thermal, xd = xr && xr.status === 'present' ? xr.data : null;
    const cs = (id) => xd && (xd.cases || []).find((c) => c.id === id);
    const row = (id, re) => { const c = cs(id); return c ? (c.rows || []).find((q) => re.test(q.quantity)) : null; };
    const hot = row('R1', /radiation-equivalent temperature, steady hot/), cold = row('R1', /radiation-equivalent temperature, steady cold/);
    const ta = row('D1', /^die maximum, Elmer fin environment \(wings/), pf = row('D1', /power-follow/), tok = row('D1', /tokens per day/);
    const tr = row('R6', /orbit maximum fin temperature/);
    if (hot && ta) {
      const n1 = (x, d = 1) => fmtN(x, d);
      const box = el('div', { class: 'callout warn', style: { maxWidth: '96ch', margin: '8px 0 16px' } },
        el('b', {}, xd.options ? 'The Elmer cross-check of the two-leaf fin (history, the reason for the fix below) found the fin hotter than the simulator assumes. ' : 'Caution: the Elmer cross-check finds the fin hotter than the simulator assumes. '),
        `Elmer FEM, with the wings, the bus and the Earth blockage in view, puts the fin's radiation-equivalent temperature ${n1(hot.diff)} K above the simulator's radiator node in the steady hot case (${n1(hot.theirs)} against ${n1(hot.ours)} C) `, tag('C'),
        cold ? `, and ${n1(Math.abs(cold.diff))} K below it in the steady cold case ` : ' ', cold ? tag('C') : null,
        `. The simulator gives the fin a view of the Earth and space only; the fin also sees the warm backs of the wings and the bus (R4 in the cross-check). Carried through the mission simulator, the worst die temperature rises from ${n1(ta.ours, 2)} to ${n1(ta.theirs, 2)} C with the thermal-aware controller (design point 80 C) `, tag('C'),
        pf ? `, and to ${n1(pf.theirs, 2)} C with power-follow (slowdown 85 C) ` : ' ', pf ? tag('C') : null,
        tok ? `; tokens per day fall by ${n1(Math.abs(tok.diff), 1)} % ` : '', tok ? tag('C') : null,
        tr ? `. Orbit maximum fin temperature ${n1(tr.theirs)} C against ${n1(tr.ours)} C in the simulator ` : '', tr ? tag('C') : null,
        '. ', xd.options ? 'The fix options studied are listed under ' : 'A fix study is running; ', el('a', { href: '#tools' }, 'Independent tools, section 4'), ' has every case; docs/xcheck-thermal.md has the method.');
      page.append(box);
      // the adopted fix: the design point's own numbers (data/design.json performance, sim/v05_assemble.py with sim/fin_env_correction.py)
      const dd = ctx.data.design, perf = dd.performance || {}, lim = xd.options && xd.options.limits, S1 = (ref.scenarios || []).find((q) => q.id === 'S1');
      if (lim && perf.Tj_max !== undefined) {
        page.append(el('div', { class: 'callout', style: { maxWidth: '96ch', margin: '0 0 16px' } },
          el('b', {}, `Adopted fix: ${dd.radiator_leaves || 'n/a'} leaves, ${n1(dd.radiator_area_m2, 2)} m2 (option ${(dd.sizing || {}).radiator_option || 'n/a'}, docs/xcheck-thermal.md s10.1). `),
          `With the Elmer fin-environment correction the worst die over the ${((ctx.data.mission.orbit_series.year || {}).days || []).length} sample days is ${n1(perf.Tj_max, 2)} C with the thermal-aware controller and ${n1(perf.Tj_max_power_follow, 2)} C with power-follow `, tag('C'),
          `, against ${n1(lim.thermal_aware_C, 1)} and ${n1(lim.power_follow_C, 1)} C `, tag('A'), `; die swing ${n1(perf.swing_max, 1)} K per orbit `, tag('C'), ` (data/design.json performance). `,
          el('b', {}, 'The live simulator on this page runs the O6a fin without that correction'),
          S1 && S1.py ? `: on day ${S1.doy} it gives ${n1(S1.py.Tj_max, 2)} C, ${n1(perf.Tj_max - S1.py.Tj_max, 2)} K below the corrected value, so read its die temperatures as low by about that much. ` : '. ',
          'The correction is one day\'s Elmer profile applied to every day ', tag('A'), ' (sim/fin_env_correction.py).'));
      }
    }
  }
  const sections = {};
  function section(id, title, sub, lead) {
    const s = el('section', { class: 'bx-sec', id: 'bx-' + id });
    s.append(el('h2', {}, title, sub ? el('small', {}, sub) : null));
    if (lead) s.append(el('p', { class: 'bx-lead' }, ...[].concat(lead)));
    page.append(s);
    sections[id] = s;
    const NAV_SHORT = { 'Coolant loop and the thermostatic valve': 'Coolant loop', 'JavaScript against Python': 'JS against Python', 'What is checked, what failed, what is open': 'Checks and open items', 'Thermal network, live': 'Thermal network' };   // short labels keep the 'On this page' bar on one line; the full title stays as the heading and tooltip
    nav.append(el('button', { type: 'button', title, onclick: () => s.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, NAV_SHORT[title] || title));
    return s;
  }

  // ---------------------------------------------------------------- 1. explorer
  const sx = section('explorer', 'What-if explorer', 'six orbits, 20 s steps, about 30 ms per run',
    ['Move any control and the coupled simulator re-runs: orbit and eclipse, array power, battery, the GPU power cap from the chosen controller, the five-node thermal network with the PCM enthalpy model and the switch, the hardware throttle and the shutdown logic. Tags: ', tag('C'), ' computed here, ', tag('A'), ' assumed, ', tag('P'), ' primary source.']);
  let current = null, step = 0;
  const explorer = createExplorer(sx, ctx, ref, {
    getSettings: () => settings,
    setSettings: (o) => { Object.assign(settings, o); store.settings = Object.assign({}, settings); explorer.setControls(settings); schedule(); },
    onStep: (k) => setStep(k, true),
    baseline,
  });
  disposers.push(() => explorer.destroy());

  // ---------------------------------------------------------------- scrubber (one per diagram, both bound to the same step)
  const scrubs = [];
  let playing = false, speed = 1, fstep = 0;
  function scrubber() {
    const play = el('button', { class: 'bx-btn' }, 'Play');
    const sp = ctx.ui.seg([['0.5', '0.5x'], ['1', '1x'], ['4', '4x']], '1', (v) => { speed = +v; scrubs.forEach((s) => s.sp.set(v)); });
    const rng = el('input', { type: 'range', min: 0, max: 1724, step: 1, value: 0 });
    const out = el('output', {});
    const hot = el('button', { class: 'bx-btn' }, 'hottest instant');
    const bar = el('div', { class: 'bx-scrub' }, play, sp, rng, out);
    const row2 = el('div', { class: 'bx-row bx-small' }, hot, el('span', { class: 'bx-faint' }, 'The time cursor is shared with the explorer plots: hover a plot or drag here.'));
    play.addEventListener('click', () => { playing = !playing; scrubs.forEach((s) => { s.play.textContent = playing ? 'Pause' : 'Play'; s.play.classList.toggle('on', playing); }); });
    rng.addEventListener('input', () => setStep(+rng.value, true));
    hot.addEventListener('click', () => { const [i0, i1] = lastOrbitRange(current.res); setStep(argmax(current.res.rec.Tj, i0, i1), true); });
    const o = { el: el('div', {}, bar, row2), play, sp, rng, out };
    scrubs.push(o);
    return o.el;
  }

  // ---------------------------------------------------------------- 2. network
  const sn = section('network', 'Thermal network, live', 'BCS1-T-001',
    ['The lumped network the simulator integrates: five diffusion nodes, the PCM as an enthalpy node behind the reduced-order resistance R(f), the radiator exchanging with space, Earth infrared, albedo and the Sun. Node colour is temperature; arrow width is watts; arrows move with the heat. Drag the time cursor or press Play.']);
  sn.append(scrubber());
  const gN = el('div', { class: 'bx-grid bx-g-diag' });
  const nCard = el('div', { class: 'bx-card' }), nSide = el('div', { class: 'bx-card bx-dside' });
  gN.append(nCard, nSide);
  sn.append(gN);
  const net = createNetwork(nCard, ctx, ref);
  const stateBox = el('div', { class: 'bx-small', style: { marginTop: '10px' } });
  net.side.append(stateBox);
  nSide.append(net.side, net.side2);

  // ---------------------------------------------------------------- 3. coolant loop
  const sp = section('loop', 'Coolant loop and the thermostatic valve', 'BCS1-T-002',
    ['A redundant pumped single-phase loop (one gear pump running, one cold spare) carries the heat from the two cold plates to the radiator. TCV-101 is a passive wax-element valve: below 40 C it sends almost all flow through the bypass so the radiator cannot over-cool the loop in eclipse; above 52 C all flow goes to the radiator. In the simulator this is the switch fraction s on G_lr.']);
  sp.append(scrubber());
  const gP = el('div', { class: 'bx-grid bx-g-diag' });
  const pCard = el('div', { class: 'bx-card' }), pSide = el('div', { class: 'bx-card bx-dside' });
  gP.append(pCard, pSide);
  sp.append(gP);
  const pid = createPid(pCard, ctx, ref);
  pSide.append(pid.side, pid.side2);

  // ---------------------------------------------------------------- 4. radiator faces
  const sf = section('faces', 'Which face radiates', 'radiator face study',
    ['The radiator face study was made for v0.3 (560 km, LTAN 06:00, beta 59 to 89 deg all year) and chose an along-track fin over the array back; its tables below are that study. v0.4 and v0.5 fly the Sun-locked Earth-edge attitude, which turns the fin so both faces stay edge-on to the Sun and the Earth at any local time; that is what lets v0.5 drop the PCM. The orbit plot compares all three on the explorer\'s day.']);
  const faces = createFaces(sf, ctx, ref, { onTry: (o) => { Object.assign(settings, o); store.settings = Object.assign({}, settings); explorer.setControls(settings); schedule(); sections.explorer.scrollIntoView({ behavior: 'smooth' }); } });
  disposers.push(() => faces.destroy());

  // ---------------------------------------------------------------- 5. validation
  const sv = section('validation', 'JavaScript against Python', 'step-by-step comparison, limits set first',
    ['Eight reference runs of the real Python simulator (sim/mission_sim.py through mission_study.make_case) are stored at every 20 s step for all six orbits. The same cases run here through the JavaScript port and are compared step by step. "Break it deliberately" lowers G_lr by 10 % and the absorptance by 0.01 on the JavaScript side only: the checks must then fail, or they are not checks.']);
  const val = createValidation(sv, ctx, ref);
  disposers.push(() => val.destroy());

  // ---------------------------------------------------------------- 6. honesty
  const sh = section('honesty', 'What is checked, what failed, what is open', 'CalculiX cross-check, Monte Carlo',
    ['The lumped model was cross-checked against a finite-element code. Some of it agrees; the whole-chain comparison failed its own limits and the switch was never cross-checked. The Monte Carlo over the assumed inputs (a v0.3 study at 560 km, LTAN 06:00, not re-run for v0.5) put the die above 85 C in about a third of draws.']);
  const hon = createHonesty(sh, ctx, ref);
  disposers.push(() => hon.destroy());

  // ---------------------------------------------------------------- 7. hardware illustrations H1 to H5 (whitepaper/figures_hw.json)
  {
    const HW = ((ctx.data.hw_figures && ctx.data.hw_figures.figures) || []).filter((f) => /fig_hw_h\d/.test(f.file));
    if (HW.length) {
      const sw = section('hardware', 'Hardware of the heat path', 'illustrations H1 to H5, white paper',
        ['How the loop, the cold plate, the radiator leaves and the hinge crossing are built. The CAD parts are real; the detail each caption marks [A] is representative. Captions as written for the white paper (whitepaper/figures_hw.json).']);
      for (const f of HW) {
        const src = ctx.asset('assets/figures/' + f.file.split('/').pop());
        const fig = el('figure', { class: 'fig', style: { margin: '16px 0 28px', maxWidth: '1100px' } },
          el('a', { href: src, target: '_blank', rel: 'noopener' }, el('img', { src, alt: f.title, loading: 'lazy', style: { width: '100%', height: 'auto' } })),
          ctx.ui.figcap(f.title + '.', f.caption));
        sw.append(fig);
      }
    }
  }

  // ---------------------------------------------------------------- run and step
  function setStep(k, fromUser) {
    if (!current) return;
    const n = current.res.nsteps;
    step = Math.max(0, Math.min(n - 1, Math.round(k)));
    if (fromUser) fstep = step;
    net.setStep(step); pid.setStep(step); explorer.setStep(step);
    const R = current.res.rec, tmin = R.t[step] / 60, T = current.res.orbit_s / 60;
    const label = `${fmtN(tmin, 1)} min (orbit ${Math.floor(tmin / T) + 1}, ${fmtN(tmin % T, 1)} min) ${R.shadow[step] ? 'eclipse' : 'sun'}`;
    for (const s of scrubs) { s.rng.max = n - 1; s.rng.value = step; s.out.textContent = label; }
    const st = R.state[step];
    stateBox.replaceChildren(el('span', {}, 'GPU state (D-001): '), el('b', { style: { color: STATE_COL[st] } }, STATES[st]),
      `, ${fmtN(R.p_gpu[step], 0)} W at the die, ${fmtN(R.tok[step], 0)} tokens/s, SoC ${fmtN(100 * R.soc[step], 1)} %. `,
      el('a', { href: '#compute', onclick: (e) => { e.preventDefault(); ctx.go('compute'); } }, 'See the control loop in Compute.'));
  }
  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; if (alive) rerun(); }, 0);       // a timer, not rAF: must also run in a background tab
  }
  function rerun() {
    const t1 = performance.now();
    const r = runSettings(ref, settings);
    r.ms = performance.now() - t1;
    const first = !current;
    current = r;
    explorer.update(r); net.update(r); pid.update(r); faces.update(r);
    if (first) { const [i0, i1] = lastOrbitRange(r.res); fstep = argmax(r.res.rec.Tj, i0, i1); }
    setStep(fstep);
    ctx.emit('bcs1:thermal-run', { settings: Object.assign({}, settings) });
  }
  let alive = true;
  explorer.setControls(settings);
  rerun();
  const stopLoop = ctx.ui.loop((dt) => {
    if (!current) return;
    if (playing) {
      fstep += dt * speed * 14.4;                    // 1x: one orbit (287 steps) in about 20 s
      if (fstep >= current.res.nsteps) fstep = 0;
      if (Math.floor(fstep) !== step) setStep(Math.floor(fstep));
    }
    net.tick(dt); pid.tick(dt);
  });
  const offParams = ctx.on('params', (p) => { const o = fromParams(p); if (Object.keys(o).length) { Object.assign(settings, o); explorer.setControls(settings); schedule(); } });

  disposers.push(spyNav(page, nav));
  return {
    unmount() {
      alive = false;
      stopLoop(); offParams();
      for (const d of disposers) { try { d(); } catch (e) { console.error(e); } }
      root.replaceChildren();
      offStyle();
    },
  };
}
