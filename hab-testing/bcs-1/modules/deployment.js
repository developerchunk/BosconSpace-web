// Deployment view (#deployment): the v0.5 A1 deployment (two five-panel wings, the three-leaf radiator fin O6a) played from the MuJoCo
// keyframes named by the bundle (data.v05.keyframes: site/data/deploy_keyframes_v05b.json, sim/v05_deploy_rad3.py, case 'nominal'), with
// the 11-step sequence (trigger, device, telemetry, abort), the hinge latch-ups, the failure cases, the verdict and its five risks
// (data.v05.deployment, data/v05_deployment.json, block radiator_3leaf for the three-leaf run; docs/v05-deployment.md s8). The two-leaf
// run (site/data/deploy_keyframes.json) stays on disk as a record and is not played.
// The bodies are drawn as boxes of the simulated sizes; the Spacecraft view plays the same keyframes on the v0.5 CAD.
// Params: ?t=seconds. No em dash anywhere (project rule).
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { freeOrbit } from './spacecraft/freeorbit.js';

const CSS = `
.dp .vp { position: absolute; top: 0; left: 340px; right: 360px; bottom: 132px; overflow: hidden; background: #0d1013; }
.dp .vp canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.dp .panel { border-radius: 0; border-color: var(--line2); overflow: auto; }
.dp .p-left { left: 0; top: 0; bottom: 0; width: 340px; border-width: 0 1px 0 0; }
.dp .p-right { right: 0; top: 0; bottom: 0; width: 360px; border-width: 0 0 0 1px; }
.dp .p-bot { left: 340px; right: 360px; bottom: 0; height: 132px; border-width: 1px 0 0 0; overflow: hidden; }
.dp h2 { font-size: 15px; margin: 0 0 4px; }
.dp .note { font-size: 12px; color: var(--dim); line-height: 1.45; margin: 6px 0; }
.dp .sec { border-top: 1px solid var(--line); margin-top: 12px; padding-top: 10px; }
.dp .sec > h3 { margin: 0 0 6px; font-size: 12.5px; font-weight: 650; }
.dp .step { border-left: 3px solid transparent; padding: 5px 8px 5px 6px; cursor: pointer; }
.dp .step:hover { background: var(--bg3); }
.dp .step.on { border-left-color: var(--acc); background: var(--acc-weak); }
.dp .step .h { display: grid; grid-template-columns: 22px 1fr; gap: 6px; font-size: 12.5px; }
.dp .step .h b { font-weight: 600; }
.dp .step .h span.n { color: var(--faint); text-align: right; font-variant-numeric: tabular-nums; }
.dp .step .trig { grid-column: 2; color: var(--faint); font-size: 11.5px; }
.dp .step dl { display: none; grid-template-columns: 78px 1fr; gap: 3px 8px; margin: 6px 0 2px 28px; font-size: 11.5px; }
.dp .step.open dl { display: grid; }
.dp .step dt { color: var(--faint); }
.dp .step dd { margin: 0; color: var(--text); }
.dp table.t { font-size: 12px; }
.dp table.t td, .dp table.t th { padding: 3px 5px; }
.dp table.t { table-layout: fixed; width: 100%; }
.dp table.t th { font-size: 11px; white-space: normal; line-height: 1.25; }
.dp table.t td { overflow-wrap: break-word; hyphens: none; }
.dp table.t td.nw { white-space: nowrap; }
.dp table.t col.w1 { width: 30%; }
.dp table.t col.w2 { width: 15%; }
.dp table.t col.w3 { width: 21%; }
.dp table.t col.w4 { width: 17%; }
.dp .tl { display: grid; grid-template-columns: auto auto 1fr auto; gap: 10px; align-items: center; }
.dp .tl input[type=range] { width: 100%; accent-color: var(--acc); }
.dp .tl output { font: 600 13px var(--sans); font-variant-numeric: tabular-nums; min-width: 72px; text-align: right; }
.dp .marks { position: relative; height: 34px; margin: 2px 0 0; }
.dp .marks span { position: absolute; top: 0; height: 10px; border-left: 1px solid var(--faint); }
.dp .marks em { position: absolute; top: 12px; font: normal 11px var(--sans); color: var(--dim); white-space: nowrap; transform: translateX(-50%); }
.dp .phase { font-size: 12.5px; margin-top: 4px; }
.dp .phase b { font-weight: 650; }
.dp .lbl { position: absolute; font: 600 11px var(--sans); color: #a6aeb7; pointer-events: none; }
.dp .risk { margin: 6px 0; font-size: 12px; }
.dp .risk b { font-weight: 650; }
.dp .risk .ev { color: var(--dim); }
.dp .verdict { border-left: 3px solid var(--warn); background: var(--warn-weak); padding: 6px 10px; font-size: 12.5px; margin: 8px 0; }
@media (max-width: 1500px) { .dp .p-left { width: 300px; } .dp .vp, .dp .p-bot { left: 300px; } .dp .p-right { width: 320px; } .dp .vp, .dp .p-bot { right: 320px; } }
@media (max-width: 860px) {
  .dp { overflow-y: auto; overflow-x: hidden; }
  .dp .vp { position: relative; left: 0; right: 0; height: 52vh; }
  .dp .panel.p-left, .dp .panel.p-right, .dp .panel.p-bot { position: relative; left: auto; right: auto; top: auto; bottom: auto; width: auto; height: auto; border-width: 1px 0 0 0; overflow: visible; }
  .dp .panel.p-bot { order: -1; }
}
`;

export async function mount(root, ctx) {
  const { THREE, ui, data } = ctx;
  const { el, tag } = ui;
  const N = (x, d = 1) => ui.fmt.n(x, d);
  root.classList.add('dp');
  root.append(el('style', {}, CSS));
  const DP = data.v05 && data.v05.deployment;
  let KF = null;
  const kfPath = (data.v05 && data.v05.keyframes) || 'data/deploy_keyframes_v05b.json';
  try { const r = await fetch(ctx.asset(kfPath)); if (r.ok) KF = await r.json(); } catch (e) { /* handled below */ }
  if (!root.isConnected) return { unmount() {} };
  if (!DP || !KF) {
    root.append(el('div', { class: 'placeholder' }, el('div', {}, el('b', {}, 'Deployment'), `data/v05_deployment.json or site/${kfPath} is missing (sim/v05_deploy_study.py and sim/v05_deploy_rad3.py, then sim/build_site_data.py).`)));
    return { unmount() {} };
  }
  const offs = [];
  // the run the keyframes come from: the three-leaf fin (block radiator_3leaf) when the keyframes carry three leaves, else the A1 two-leaf run
  const nLeaf = Object.values(KF.body_kind || {}).filter((k) => k === 'radiator leaf').length;
  const R3 = nLeaf >= 3 && DP.radiator_3leaf ? DP.radiator_3leaf : null;
  const nom = R3 ? R3.cases.nominal : DP.cases.nominal, rec = DP.verdict.recommended;
  // headline numbers of the run played (the A1 verdict's own numbers are the two-leaf run)
  const nomHinges = Object.values(nom.hinges || {});
  const run = {
    maxRate: Math.max(...nomHinges.map((h) => h.latch_rate_deg_s || 0)), maxTq: Math.max(...nomHinges.map((h) => h.peak_latch_torque_Nm || 0)),
    busRate: nom.bus ? nom.bus.peak_rate_deg_s : rec.bus_peak_rate_deg_s, busAng: nom.bus ? nom.bus.peak_angle_deg : rec.bus_peak_angle_deg,
  };
  const frames = KF.frames, T_END = frames[frames.length - 1].t;
  const tWing = nom.group_p.last_latch_s, tRadRel = nom.group_r.release_s, tRad = nom.group_r.last_latch_s;

  // ------------------------------------------------------------ 3D: boxes of the simulated sizes, CAD frame (x velocity, y Sun side, z nadir)
  const vp = el('div', { class: 'vp' });
  root.append(vp);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  vp.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d1013);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  const free = freeOrbit(THREE, camera, controls, { speed: controls.rotateSpeed });   // free 360 degree turn; Frame stands it upright again
  scene.add(new THREE.HemisphereLight(0xdfe7f0, 0x20262c, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 5, 6); scene.add(key);
  const disp = [];
  const keep = (x) => { disp.push(x); return x; };
  // outer: CAD to three.js (+90 deg about x: CAD z nadir points down, CAD +y the Sun side faces +z); inner: bus attitude in free drift
  const outer = new THREE.Group(); outer.rotation.x = Math.PI / 2; scene.add(outer);
  const inner = new THREE.Group(); outer.add(inner);
  const edgesOf = (geo, color) => new THREE.LineSegments(keep(new THREE.EdgesGeometry(geo)), keep(new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 })));
  const [bx, by, bz] = KF.bus_dims_m;
  const busGeo = keep(new THREE.BoxGeometry(bx, by, bz));
  const bus = new THREE.Mesh(busGeo, keep(new THREE.MeshStandardMaterial({ color: 0xa9b0b8, metalness: 0.35, roughness: 0.55 })));
  bus.add(edgesOf(busGeo, 0x2a3036));
  inner.add(bus);
  const matPanel = keep(new THREE.MeshStandardMaterial({ color: 0x23365e, metalness: 0.25, roughness: 0.45 }));
  const matLeaf = keep(new THREE.MeshStandardMaterial({ color: 0xe6e9ec, metalness: 0.05, roughness: 0.7 }));
  const bodies = {};
  for (const [id, dims] of Object.entries(KF.body_dims_m)) {
    const g = keep(new THREE.BoxGeometry(dims[0], dims[1], dims[2]));
    const msh = new THREE.Mesh(g, KF.body_kind[id] === 'radiator leaf' ? matLeaf : matPanel);
    msh.add(edgesOf(g, KF.body_kind[id] === 'radiator leaf' ? 0x6b7480 : 0x9fb4d8));
    inner.add(msh);
    bodies[id] = msh;
  }
  // body axes of the bus, short, as an engineering triad (x velocity red, y Sun side teal, z nadir blue)
  const triad = new THREE.Group();
  for (const [dir, col] of [[[1, 0, 0], 0xe8707a], [[0, 1, 0], 0x5cbcb1], [[0, 0, 1], 0x74a0d4]]) {
    const g = keep(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(...dir).multiplyScalar(0.55)]));
    triad.add(new THREE.Line(g, keep(new THREE.LineBasicMaterial({ color: col }))));
  }
  inner.add(triad);
  const grid = new THREE.GridHelper(8, 32, 0x2a3036, 0x1b2025);
  grid.position.y = -bz / 2 - 0.6;
  keep(grid.geometry); keep(grid.material);
  scene.add(grid);

  // ------------------------------------------------------------ state, interpolation of the keyframes
  const S = { t: 0, playing: true, speed: 4, drift: true, open: 7 };
  const p0 = ctx.params(); if (p0.get('t')) S.t = Math.max(0, Math.min(T_END, +p0.get('t') || 0)), S.playing = false;
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  function frameIdx(t) {
    let lo = 0, hi = frames.length - 1;
    if (t <= frames[0].t) return [0, 0, 0];
    if (t >= frames[hi].t) return [hi, hi, 0];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (frames[m].t <= t) lo = m; else hi = m; }
    return [lo, hi, (t - frames[lo].t) / (frames[hi].t - frames[lo].t)];
  }
  function apply(t) {
    const [i, j, w] = frameIdx(t), A = frames[i], B = frames[j];
    for (const [id, msh] of Object.entries(bodies)) {
      const a = A.bodies[id], b = B.bodies[id];
      msh.position.set(a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w);
      qa.set(a[4], a[5], a[6], a[3]); qb.set(b[4], b[5], b[6], b[3]);
      msh.quaternion.copy(qa).slerp(qb, w);
    }
    if (S.drift && A.bus_quat_inertial) {
      const a = A.bus_quat_inertial, b = B.bus_quat_inertial;
      qa.set(a[1], a[2], a[3], a[0]); qb.set(b[1], b[2], b[3], b[0]);
      inner.quaternion.copy(qa).slerp(qb, w);
    } else inner.quaternion.identity();
    return { A, B, w };
  }

  // ------------------------------------------------------------ left: sequence
  const left = ui.panel(root, null, {}, 'p-left');
  const g3 = R3 ? R3.geometry : null;
  left.append(el('h2', {}, 'Deployment, v0.5 A1'),
    el('div', { class: 'note' }, rec.name, '. ', `${rec.release_devices} release devices, ${rec.hinge_lines + (R3 ? nLeaf - 2 : 0)} hinge lines, ${rec.motors} motors `, tag('C'), '.'),
    g3 ? el('div', { class: 'note' }, `Radiator fin O6a: ${g3.leaves} leaves of ${N(g3.leaf_m[0] * 1000, 0)} x ${N(g3.leaf_m[1] * 1000, 0)} x ${N(g3.leaf_m[2] * 1000, 0)} mm, ${N(g3.area_m2, 2)} m2 `, tag('A'),
      `, ${N(g3.areal_kg_m2, 4)} kg/m2 `, tag('C'), `; stowed width ${N(g3.stowed_width_mm, 1)} mm against the ${N(g3.stowed_width_mm + g3.width_margin_mm, 2)} mm Half plate (margin ${N(g3.width_margin_mm, 2)} mm) `, tag('C'),
      `, height ${N(g3.stowed_height_mm, 2)} mm (margin ${N(g3.height_margin_mm, 2)} mm) `, tag('C'), '. Root 90 deg about x = 200 mm, then two Z-fold hinges of 180 deg along -y (docs/v05-deployment.md s8).') : null,
    el('div', { class: 'note' }, 'Boxes of the simulated sizes (MuJoCo, case nominal). The Spacecraft view plays the same keyframes on the v0.5 CAD. Click a step for its trigger, device, telemetry and abort.'));
  const seqBox = el('div', { class: 'sec' }, el('h3', {}, `Sequence, separation to operations (${DP.sequence.length} steps)`));
  left.append(seqBox);
  const stepEls = DP.sequence.map((s) => {
    const dl = el('dl', {},
      ...[['Trigger', s.trigger], ['Device', s.device], ['Drive', s.hinge_drive], ['Power', s.power_W], ['Attitude', s.attitude], ['Telemetry', s.telemetry], ['Abort', s.abort], ['Time', s.duration]]
        .filter(([, v]) => v).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
    const e = el('div', { class: 'step' + (s.n === S.open ? ' open' : '') },
      el('div', { class: 'h' }, el('span', { class: 'n' }, String(s.n)), el('b', {}, s.step), el('span', { class: 'trig' }, s.trigger)), dl);
    e.addEventListener('click', () => { e.classList.toggle('open'); });
    seqBox.append(e);
    return e;
  });
  left.append(el('div', { class: 'note' }, 'Source: data/v05_deployment.json sequence (docs/v05-deployment.md s4). Tags are inside each field; times of steps 7 and 9 are the MuJoCo results. Mechanically the unfolding takes under a minute; the schedule is set by ground passes.'),
    R3 ? el('div', { class: 'note' }, 'The sequence text is the A1 two-leaf one: for the three-leaf fin step 9 has two fold lines (root 2 x SH-9010 class, each fold 4 x SH-18010 class, 0.30 N m of hose on each of three crossings [A]) and takes ', N(R3.cases.nominal.group_r.deploy_time_s, 1), ' s to the last latch ', tag('C'), ' (docs/v05-deployment.md s8).') : null);

  // ------------------------------------------------------------ right: hinges, failure cases, verdict, risks
  const right = ui.panel(root, null, {}, 'p-right');
  const HN = { root: 'root, 90 deg', h1: 'hinge 1, 180 deg', h2: 'hinge 2, 180 deg', h3: 'hinge 3, 180 deg', h4: 'hinge 4, 180 deg', h: 'leaf, 180 deg' };
  const hingeIds = Object.keys(frames[0].hinge_deg || {});
  const hb = el('tbody');
  const hRows = {};
  for (const id of hingeIds) {
    const h = nom.hinges[id] || {};
    const label = id.startsWith('wp') ? '+x ' : id.startsWith('wm') ? '-x ' : 'rad. ';
    const part = id.split('_')[1];
    const ang = el('td', { class: 'num' }), st = el('td', {});
    hRows[id] = { ang, st, h };
    const name = part === 'root' ? 'root (90)' : id.startsWith('rad') ? `fold ${part.replace('h', '')} (180)` : `${part} (180)`;
    hb.append(el('tr', {}, el('td', { class: 'nw' }, label + name), ang, st,
      el('td', { class: 'num' }, h.latch_rate_deg_s !== undefined && h.latch_rate_deg_s !== null ? N(h.latch_rate_deg_s, 2) : 'none'),
      el('td', { class: 'num' }, h.peak_latch_torque_Nm !== undefined ? N(h.peak_latch_torque_Nm, 2) : 'none')));
  }
  right.append(el('h3', {}, `Hinges, nominal case${R3 ? ', three-leaf fin' : ''} (target angle in deg)`),
    el('table', { class: 't' }, el('colgroup', {}, el('col', { class: 'w1' }), el('col', { class: 'w2' }), el('col', { class: 'w3' }), el('col', { class: 'w4' }), el('col', { class: 'w4' })),
      el('thead', {}, el('tr', {}, el('th', {}, 'Hinge'), el('th', { class: 'num' }, 'Angle (deg)'), el('th', {}, 'State'),
      el('th', { class: 'num' }, 'Latch-up (deg/s)', tag('C')), el('th', { class: 'num' }, 'Torque (N m)', tag('C')))), hb),
    el('div', { class: 'note' }, `Worst latch-up ${N(run.maxRate, 2)} deg/s against 10 deg/s `, tag('A'), `; peak latch torque ${N(run.maxTq, 2)} N m; bus in free drift peaks at ${N(run.busRate, 3)} deg/s and turns ${N(run.busAng, 2)} deg `, tag('C'),
      R3 ? `. Three-leaf run, angular momentum held to ${nom.momentum.dH_Nms.toExponential(1)} N m s (limit 1e-6); MuJoCo contact check: ${nom.contacts.steps} steps above 0.1 mm penetration, largest ${N(nom.contacts.max_pen_mm, 2)} mm (check R3-D1) ` : `. Holding the bus still would need ${N(rec.wheel_H_Nms, 3)} N m s but a ${N(rec.wheel_T_Nm, 2)} N m peak torque, so it deploys in free drift.`,
      R3 ? tag('C') : null, R3 ? '. Holding the bus still would need more peak torque than the wheels give, so it deploys in free drift (docs/v05-deployment.md s8).' : null));
  const CASES = { nominal: 'nominal', sequential: 'wings one after the other', ccl: 'closed cable loop', fail_root_damper: 'root damper failed', fail_tip_damper: 'outer hinge damper failed',
    stuck_h2_90: 'hinge 2 jammed at 90 deg', tipoff_1: 'tip-off 1 deg/s per axis', tipoff_5: 'tip-off 5 deg/s per axis', bus_v03: 'v0.3 bus core' };
  const cb = el('tbody');
  for (const [k, lab] of Object.entries(CASES)) {
    const c = DP.cases[k]; if (!c) continue;
    const hs = Object.values(c.hinges || {});
    const rate = Math.max(...hs.map((h) => h.latch_rate_deg_s || 0)), tq = Math.max(...hs.map((h) => h.peak_latch_torque_Nm || 0));
    const all = c.group_p.all_latched && c.group_m.all_latched && c.group_r.all_latched;
    cb.append(el('tr', {}, el('td', {}, lab), el('td', { class: all ? 'ok' : 'bad' }, all ? 'all latch' : 'not all'),
      el('td', { class: 'num ' + (rate > 10 ? 'bad' : '') }, N(rate, 1)), el('td', { class: 'num' }, N(tq, 2)), el('td', { class: 'num' }, N(c.bus.peak_rate_deg_s, 2))));
  }
  if (R3) {
    const C3 = { nominal: 'nominal', spin: 'tip-off spin 1 deg/s', fail_root_damper: 'radiator root damper failed', fail_fold2_damper: 'fold 2 damper failed',
      jam_rad_h1: 'fold 1 jammed at 90 deg', jam_rad_h2: 'fold 2 jammed at 90 deg', two_leaf: 'two-leaf fin, same model (reference)' };
    const cb3 = el('tbody');
    for (const [k, lab] of Object.entries(C3)) {
      const c = R3.cases[k]; if (!c) continue;
      const hs = Object.values(c.hinges || {});
      const rate = Math.max(...hs.map((h) => h.latch_rate_deg_s || 0)), tq = Math.max(...hs.map((h) => h.peak_latch_torque_Nm || 0));
      const all = c.group_p.all_latched && c.group_m.all_latched && c.group_r.all_latched;
      cb3.append(el('tr', {}, el('td', {}, lab), el('td', { class: all ? 'ok' : 'bad' }, all ? 'all latch' : 'not all'),
        el('td', { class: 'num ' + (rate > 10 ? 'bad' : '') }, N(rate, 1)), el('td', { class: 'num' }, N(tq, 2)), el('td', { class: 'num' }, c.bus ? N(c.bus.peak_rate_deg_s, 2) : 'n/a')));
    }
    right.append(el('div', { class: 'sec' }, el('h3', {}, 'Cases simulated, three-leaf fin'),
      el('table', { class: 't' }, el('colgroup', {}, el('col', { class: 'w1' }), el('col', { class: 'w3' }), el('col', { class: 'w4' }), el('col', { class: 'w4' }), el('col', { class: 'w4' })),
        el('thead', {}, el('tr', {}, el('th', {}, 'Case'), el('th', {}, 'Hinges'), el('th', { class: 'num' }, 'Latch-up (deg/s)'), el('th', { class: 'num' }, 'Torque (N m)'), el('th', { class: 'num' }, 'Bus peak (deg/s)'))), cb3),
      el('div', { class: 'note' }, `All values [C], MuJoCo at a 0.25 ms step, data/v05_deployment.json radiator_3leaf (sim/v05_deploy_rad3.py: ${R3.checks}). A jammed fold leaves an L-shaped fin; its thermal effect was not computed. A failed radiator damper sets the latch and hose loads (docs/v05-deployment.md s8).`)));
  }
  right.append(el('div', { class: 'sec' }, el('h3', {}, R3 ? 'Cases simulated with the two-leaf A1 fin (wing and system cases)' : 'Cases simulated'),
    el('table', { class: 't' }, el('colgroup', {}, el('col', { class: 'w1' }), el('col', { class: 'w3' }), el('col', { class: 'w4' }), el('col', { class: 'w4' }), el('col', { class: 'w4' })),
      el('thead', {}, el('tr', {}, el('th', {}, 'Case'), el('th', {}, 'Hinges'), el('th', { class: 'num' }, 'Latch-up (deg/s)'), el('th', { class: 'num' }, 'Torque (N m)'), el('th', { class: 'num' }, 'Bus peak (deg/s)'))), cb),
    el('div', { class: 'note' }, 'All values [C], MuJoCo, data/v05_deployment.json cases. With hinge 2 jammed, 70 % of the panel area still faces the Sun (docs/v05-deployment.md s5.6). The failed-damper cases set the latch and root qualification loads.')));
  const V = DP.verdict;
  right.append(el('div', { class: 'sec' }, el('h3', {}, 'Verdict'), el('div', { class: 'verdict' }, el('b', {}, 'Practical? '), V.practical, '.'),
    el('h3', {}, 'Five open risks, largest first'),
    ...V.risks.map((r) => el('div', { class: 'risk' }, el('b', {}, `${r.n}. ${r.risk}. `), el('span', { class: 'ev' }, r.evidence), el('div', { class: 'faint' }, 'Test that retires it: ', r.test))),
    el('div', { class: 'note' }, 'None of these is tested; every hinge, damper, harness and hose value is a datasheet range or an assumption (docs/v05-deployment.md s6, s7).')));

  // ------------------------------------------------------------ bottom: timeline
  const bot = ui.panel(root, null, {}, 'p-bot');
  const play = el('button', { class: 'btn' + (S.playing ? ' on' : '') }, S.playing ? 'Pause' : 'Play');
  play.addEventListener('click', () => { S.playing = !S.playing; play.textContent = S.playing ? 'Pause' : 'Play'; play.classList.toggle('on', S.playing); if (S.playing && S.t >= T_END - 1e-6) S.t = 0; });
  const spd = ui.seg([['1', '1x'], ['4', '4x'], ['10', '10x']], String(S.speed), (v) => { S.speed = +v; });
  const slider = el('input', { type: 'range', min: 0, max: T_END, step: 0.01, value: S.t });
  const out = el('output', {});
  slider.addEventListener('input', () => { S.t = +slider.value; S.playing = false; play.textContent = 'Play'; play.classList.remove('on'); });
  const marks = el('div', { class: 'marks' });
  const pct = (t) => `${100 * t / T_END}%`;
  for (const [t, lab] of [[0, 'hold-downs fire'], [tWing, `wings latched ${N(tWing, 1)} s`], [tRadRel, null], [tRad, `radiator latched ${N(tRad, 1)} s`]]) {
    marks.append(el('span', { style: { left: pct(t) } }));
    if (lab) marks.append(el('em', { style: { left: pct(Math.min(Math.max(t, T_END * 0.07), T_END * 0.93)) } }, lab));
  }
  const phase = el('div', { class: 'phase' });
  let auto = true, camDist = null;   // camera framing state (see frameTarget below)
  const frameBtn = el('button', { class: 'btn', onclick: () => { auto = true; camDist = null; free.upright(500); } }, 'Frame');
  const drift = ui.toggle('Show the bus turning in free drift', S.drift, (v) => { S.drift = v; });
  bot.append(el('div', { class: 'tl' }, el('div', { style: { display: 'flex', gap: '8px' } }, play, frameBtn), spd, el('div', {}, slider, marks), out), phase,
    el('div', { class: 'note', style: { margin: '2px 0 0' } }, drift, `Simulation choice: the radiator fires 10 s after the last wing latch [A]; in operations it is a separate ground command after the wings are confirmed (step 8).`));

  function stepAt(t) { return t < tWing ? 7 : t < tRadRel ? 8 : t < tRad ? 9 : 10; }
  let lastStep = -1;
  function updateUi(fr) {
    out.textContent = `${N(S.t, 1)} s`;
    slider.value = S.t;
    const st = stepAt(S.t);
    if (st !== lastStep) { lastStep = st; stepEls.forEach((e, i) => e.classList.toggle('on', DP.sequence[i].n === st)); }
    const s = DP.sequence.find((x) => x.n === st);
    phase.innerHTML = '';
    phase.append(el('b', {}, `Step ${st}: `), s ? s.step : '', '. ', el('span', { class: 'faint' }, s ? s.telemetry : ''));
    const H = fr.A.hinge_deg || {}, HB = fr.B.hinge_deg || {};
    for (const [id, r] of Object.entries(hRows)) {
      const a = H[id], b = HB[id];
      if (a === undefined) continue;
      r.ang.textContent = N(a + (b - a) * fr.w, 1);
      const tl = r.h.t_latch_s;
      r.st.textContent = tl !== null && tl !== undefined && S.t >= tl ? `latched ${N(tl, 1)} s` : (a > 0.5 ? 'open' : 'stowed');
      r.st.className = tl !== null && tl !== undefined && S.t >= tl ? 'ok' : '';
    }
  }

  // ------------------------------------------------------------ camera, resize, loop
  // Framing: the camera looks from the Sun side, a little above and to the right (fixed direction DIR), at the centre of the bodies'
  // current bounding box, at the distance that makes that box fill FILL of the viewport width (or height, whichever binds). The box
  // is floored at MIN_W so the stowed bus stays readable at t = 0, and the distance eases as the wings open; the deployed span
  // (about 5.3 m along x) then fills about 80 % of the width. Any drag or zoom hands the camera to the user until "Frame" is pressed.
  const DIR = new THREE.Vector3(0.32, 0.30, 1.0).normalize(), FILL = 0.86, MIN_W = 1.6;   // FILL 0.86 on the estimate gives about 0.8 on screen (oblique view, measured)
  const box = new THREE.Box3(), bsz = new THREE.Vector3(), bctr = new THREE.Vector3(), tmpB = new THREE.Box3();
  const camTarget = new THREE.Vector3();
  controls.addEventListener('start', () => { auto = false; });
  function frameTarget() {
    box.makeEmpty();
    inner.updateMatrixWorld(true);
    box.union(tmpB.setFromObject(bus));
    for (const m of Object.values(bodies)) box.union(tmpB.setFromObject(m));
    box.getSize(bsz); box.getCenter(bctr);
    const vw = Math.max(1, vp.clientWidth), vh = Math.max(1, vp.clientHeight);
    const tv = Math.tan(camera.fov * Math.PI / 360), th = tv * vw / vh;
    const wProj = Math.max(MIN_W, bsz.x * Math.sqrt(1 - DIR.x * DIR.x) + bsz.z * Math.abs(DIR.x));   // x span seen from DIR
    const hProj = Math.max(MIN_W * 0.6, bsz.y);
    const d = Math.max(wProj / 2 / (FILL * th), hProj / 2 / (FILL * tv)) + bsz.z / 2;
    return { d, c: bctr };
  }
  function applyFrame(dt) {
    const { d, c } = frameTarget();
    if (camDist === null || dt === null) { camDist = d; camTarget.copy(c); }
    else { const k = Math.min(1, dt * 2.5); camDist += (d - camDist) * k; camTarget.lerp(c, k); }
    controls.target.copy(camTarget);
    camera.position.copy(camTarget).addScaledVector(DIR, camDist);
  }
  offs.push(ui.onResize(vp, (w, h) => { renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); }));
  let last = null;
  const stop = ui.loop((dt) => {
    if (S.playing) { S.t += dt * S.speed; if (S.t >= T_END) { S.t = T_END; S.playing = false; play.textContent = 'Play'; play.classList.remove('on'); } }
    const fr = apply(S.t);
    if (!last || last !== S.t) { updateUi(fr); last = S.t; }
    if (auto) applyFrame(camDist === null ? null : dt);
    free.update(dt);
    controls.update();
    renderer.render(scene, camera);
  });
  offs.push(ctx.on('params', (p) => { if (p.get('t')) { S.t = Math.max(0, Math.min(T_END, +p.get('t') || 0)); S.playing = false; } }));
  // screen fraction of the viewport width the bodies span now (used by the site's own capture check)
  const widthFrac = () => { const bx = new THREE.Box3(); for (const m of [bus, ...Object.values(bodies)]) bx.union(new THREE.Box3().setFromObject(m)); let lo = 1, hi = -1;
    for (const x of [bx.min.x, bx.max.x]) for (const y of [bx.min.y, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) { const v = new THREE.Vector3(x, y, z).project(camera); lo = Math.min(lo, v.x); hi = Math.max(hi, v.x); }
    return (Math.min(hi, 1) - Math.max(lo, -1)) / 2; };
  window.__bcs1deploy = { S, T_END, frames: frames.length, bodies: Object.keys(bodies).length, widthFrac };

  return {
    unmount() {
      stop();
      offs.forEach((f) => f());
      free.dispose();
      controls.dispose();
      disp.forEach((x) => x.dispose && x.dispose());
      renderer.dispose();
      root.replaceChildren();
      if (window.__bcs1deploy && window.__bcs1deploy.S === S) delete window.__bcs1deploy;
    },
  };
}
