// View 1, #spacecraft: the BCS-1 v0.5 digital twin (A1 CAD). CAD geometry with physically based materials, Sun along +y over the Earth,
// deployment timeline driven by the MuJoCo keyframes through the A1 kinematics (cad/bcs1_layout.py wing_frames, radiator_frames),
// exploded view, section plane, X-ray, subsystem layers, inspector with BOM and budget rows, engineering overlays and an
// orbit-time thermal colour mode.
// Numbers come from ctx.data and the CAD GLBs; every number shown carries units and an evidence tag. No em dash anywhere (project rule).
import { loadCad, buildTwin, SUBSYSTEMS } from './spacecraft/twin.js';
import { createStage } from './spacecraft/stage.js';
import { createOverlays, FOV_TRACKER_DEG } from './spacecraft/overlays.js';
import { CSS, partName, massTags, tagsHtml, thermalColor, THERMAL_RANGE, findBomRow } from './spacecraft/common.js';

export async function mount(root, ctx) {
  const { THREE, ui } = ctx;
  const data = ctx.data;
  const { el, tag, fmt } = ui;
  let dead = false;
  const offs = [];
  const on = (t, type, fn, o) => { t.addEventListener(type, fn, o); offs.push(() => t.removeEventListener(type, fn, o)); };
  root.append(el('style', {}, CSS));
  const loading = el('div', { class: 'sc-loading' }, el('div', { class: 'spin' }), el('div', {}, el('b', {}, 'Loading the CAD twin'), el('span', {}, 'bcs1_stowed.glb and bcs1_deployed.glb and the deployment keyframes; building materials and representative equipment')));
  root.append(loading);

  const stage = createStage(root, THREE, { mode: 'space', altitudeKm: data.design.h_km, maxDpr: 1.5 });
  // docked layout (site/DESIGN.md): the 3D viewport is the area between the left, right and bottom panels; the canvas and its
  // label layer live in it, so picking (canvas rect) and the projection need no offset
  const vp = el('div', { class: 'sc-vp' });
  for (const c of [...root.children]) if (c !== loading && c.tagName !== 'STYLE') vp.append(c);
  root.append(vp);
  let cad;
  try { cad = await loadCad(THREE, ctx); } catch (e) { loading.innerHTML = `<div><b>CAD failed to load</b><span>${String(e.message || e).replace(/</g, '&lt;')}</span></div>`; return { unmount() { stage.dispose(); } }; }
  if (!root.isConnected) { stage.dispose(); return { unmount() {} }; }
  const twin = buildTwin(THREE, stage.renderer, cad, data);
  stage.frame.add(twin.root);
  const ov = createOverlays(THREE, twin, cad, data);
  stage.frame.add(ov.group);
  stage.frame.updateMatrixWorld(true);
  loading.remove();
  if (twin.missing.length) console.warn('twin is missing CAD parts', twin.missing);

  // ------------------------------------------------------------ checks that run in the browser (each has a break that makes it fail)
  // a1: kinematics_a1.js against cad/bcs1_layout.py at eight angle sets (modules/spacecraft/a1_fk_ref.json, export_a1_fk.py)
  // a2: the same port fed the keyframe hinge angles, against the MuJoCo body poses of all 360 keyframes (rounding bound)
  // b:  the twin's end state against the deployed CAD GLB (rigid parts carried by the kinematics; held-still parts unchanged)
  const K = twin.K;
  const chk = { a1: null, a2: null, b: null, brkFk: false, brkEnd: false };
  let fkRef = null;
  function runChecks() {
    K.brk.flipOdd = chk.brkFk; K.brk.ideal = chk.brkEnd;
    chk.a1 = fkRef ? K.checkPython(fkRef) : null;
    chk.a2 = K.checkKeyframes();
    chk.b = twin.checkEndState();
    if (S) setT(S.t);
  }
  fetch(ctx.asset('modules/spacecraft/a1_fk_ref.json')).then((r) => (r.ok ? r.json() : null)).then((j) => { fkRef = j; runChecks(); }).catch(() => {});

  // ------------------------------------------------------------ state
  const S = {
    t: K.T_END, playing: false, explode: 0, mode: 'pbr', xray: false, hidden: new Set(), section: null, sectionAt: 0,
    sun: 'design', orbitI: 0, orbitPlay: false, selected: null, hover: null,
    overlays: { envelope: false, cg: false, axes: false, vectors: false, fov: false, plume: false, ring: false, clash: false }, fillUser: false,
  };
  const series = data.mission.orbit_series.worst_eclipse_day;
  const shadowIdx = series.shadow.map((v, i) => (v > 0.5 ? i : -1)).filter((i) => i >= 0);
  const tMid = shadowIdx.length ? (series.t_min[shadowIdx[0]] + series.t_min[shadowIdx[shadowIdx.length - 1]]) / 2 : series.t_min[0];
  const betaRad = Math.abs(series.beta_deg) * Math.PI / 180;
  const period = series.period_min;
  const dt0 = series.t_min[1] - series.t_min[0];
  const simEclipseMin = shadowIdx.length * dt0;
  // geometric check of the simulator's shadow flag: cylindrical Earth shadow at this beta and altitude [C]
  const rhoRad = stage.rho, x = Math.sqrt(1 - Math.sin(rhoRad) ** 2) / Math.cos(betaRad);
  const geoEclipseMin = x < 1 ? 2 * Math.acos(x) / (2 * Math.PI) * period : 0;

  // ------------------------------------------------------------ UI
  const hud = el('div', { class: 'sc-hud' });
  hud.style.display = 'none';   // frame timing is a diagnostic: off by default, a toggle in the left panel shows it
  vp.append(hud);
  const tip = el('div', { class: 'sc-tip' }); root.append(tip);

  // left: controls
  const left = ui.panel(root, null, { left: 0, top: 0, bottom: 0, width: 304 }, 'sc-left');
  left.append(el('h2', {}, 'BCS-1 ', el('span', { class: 'dim' }, data.meta.version), ' digital twin'));
  left.append(el('p', { class: 'sc-note' }, `A1 CAD: CAD positions and sizes are exact (${cad.stowed.size} parts from the GLB, cad/bcs1_cad.py). Equipment is representative inside its CAD envelope; hinge, hold-down and bracket shapes are placeholders at the budget masses `, tag('A'), '. Finishes are representative ', tag('A'), '. The motion is the MuJoCo nominal run also shown in ', el('a', { href: '#deployment' }, 'Deployment'), '.'));
  const cfgSeg = ui.seg([['stowed', 'Stowed'], ['deployed', 'Deployed']], 'deployed', (v) => { stopPlay(); setT(v === 'stowed' ? 0 : K.T_END); frameAll(); });
  const viewSeg = ui.seg([['iso', 'Iso'], ['sun', '+y'], ['rad', '-y'], ['ram', '+x'], ['nadir', '+z'], ['zenith', '-z']], 'iso', (v) => viewPreset(v));
  left.append(row('Configuration', cfgSeg), row('View', viewSeg));
  const modeSeg = ui.seg([['pbr', 'Materials'], ['subsystem', 'Subsystem'], ['thermal', 'Thermal']], 'pbr', (v) => setMode(v));
  left.append(row('Colour', modeSeg));
  const legend = el('div', { class: 'sc-legend' }); left.append(legend);
  const xr = ui.toggle('X-ray: ghost the walls, arrays, radiator and vault', false, (v) => { S.xray = v; twin.setXray(v); afterLook(); });
  const fillT = ui.toggle('Inspection light (display only, not physical)', false, (v) => { S.fillUser = v; refreshFill(); });
  const fillNote = el('div', { class: 'sc-note' });
  left.append(xr, fillT, fillNote);
  const exS = ui.slider({ label: 'Exploded view (display offsets)', min: 0, max: 1, step: 0.01, value: 0, fmt: (v) => (100 * v).toFixed(0), unit: '%', onInput: (v) => { S.explode = v; twin.setExplode(v); afterMove(); refreshFill(); } });
  left.append(exS);
  const secSeg = ui.seg([['off', 'Off'], ['x', 'x'], ['y', 'y'], ['z', 'z']], 'off', (v) => { setSection(v === 'off' ? null : v); if (v !== 'off') lookAtCut(); });
  const secS = ui.slider({ label: 'Section plane position', min: -0.4, max: 0.4, step: 0.001, value: 0, fmt: (v) => (v * 1000).toFixed(0), unit: 'mm', onInput: (v) => { S.sectionAt = v; applySection(); } });
  const secFlip = el('button', { class: 'btn', style: { padding: '3px 8px', marginLeft: '6px' }, onclick: () => { if (S.section) { S.sectionSign = -(S.sectionSign || 1); applySection(); } } }, 'Flip');
  left.append(row('Section', el('div', { style: { display: 'flex', alignItems: 'center' } }, secSeg, secFlip)), secS);
  const secNote = el('p', { class: 'sc-note' }, 'Cut solids show hatched. y = 0 cuts the vault through the GPU card, cold plate, host board and chassis (as drawing section_vault).');
  left.append(secNote);
  const sunSeg = ui.seg([['design', 'Sun +y'], ['orbit', 'Orbit']], 'design', (v) => { S.sun = v; refreshSun(); showOrbit(); });
  left.append(row('Sun', sunSeg));
  // layers
  const layers = el('div', { class: 'sc-grid2' });
  for (const s of SUBSYSTEMS) {
    const t = ui.toggle(el('span', {}, el('i', { class: 'sw', style: { background: s.color } }), s.label), true, (v) => { if (v) S.hidden.delete(s.key); else S.hidden.add(s.key); twin.setHidden(S.hidden); afterLook(); });
    layers.append(t);
  }
  left.append(el('details', { class: 'sc-det' }, el('summary', {}, 'Layers by subsystem'), layers));
  const ovBox = el('div', { class: 'sc-grid2' });
  const OVL = [['envelope', 'Envelope, plate'], ['cg', 'CG, thrust line'], ['axes', 'Body axes'], ['vectors', 'Sun, nadir vectors'], ['fov', 'Fields of view'], ['plume', 'Thruster plume'], ['ring', 'MLB stay-out, hinges'], ['clash', 'CAD clashes']];
  for (const [k, lab] of OVL) ovBox.append(ui.toggle(lab, S.overlays[k], (v) => overlay(k, v, true)));
  function overlay(k, v, move) {
    S.overlays[k] = v; ov.setVisible(k, v);
    if (!v) return;
    if ((k === 'envelope' || k === 'ring') && S.t > 0) setT(0);
    if (k === 'fov' && S.t < K.T_END) setT(K.T_END);
    if (k === 'fov') { ov.updateFov(); refreshChecks(); }
    if (k === 'plume') ov.updatePlume();
    if (move) { if (k === 'fov' || k === 'plume') frameCap(k); else viewPreset('iso'); }
  }

  // fields of view and plume: a side view from -y, a little toward +x and from below (nadir side), framed on the caps and their cones
  // (the tracker heads look along +-x, the antennas along +-z, the plume along the exhaust direction)
  function frameCap(k) {
    const ex = (data.layout.THRUSTER_EXIT || [0, 0, -0.32])[2];
    const b = k === 'plume' ? new THREE.Box3(new THREE.Vector3(-0.7, -0.4, Math.min(ex - 0.95, -0.4)), new THREE.Vector3(0.7, 0.3, 0.5))
      : new THREE.Box3(new THREE.Vector3(-1.35, -0.5, -1.4), new THREE.Vector3(1.35, 0.3, 0.95));
    frameBox(worldBox(b), stage.cadToWorldDir(new THREE.Vector3(0.2, -1, 0.3)));
  }

  left.append(el('details', { class: 'sc-det', open: true }, el('summary', {}, 'Engineering overlays'), ovBox,
    el('p', { class: 'sc-note' }, 'Envelope and stay-out show the stowed state; fields of view the deployed state; CG and inertia show at the two end states only. Reference values are from cad/bcs1_a1_checks.py; the live angles are computed here from the GLB.')));
  for (const [k] of OVL) ov.setVisible(k, S.overlays[k]);
  left.append(el('p', { class: 'sc-note' }, 'Drag to turn the model in any direction, over the top and underneath; right-drag or two fingers to pan; wheel or pinch to zoom; Reset view (bottom right of the viewport) goes back to the start; double-click frames a part. Keys: ', el('span', { class: 'kbd' }, 'H'), ' hide panels, ', el('span', { class: 'kbd' }, 'Space'), ' play, ', el('span', { class: 'kbd' }, 'Esc'), ' clear selection.'));
  left.append(el('details', { class: 'sc-det' }, el('summary', {}, 'Diagnostics'), ui.toggle('Show frame timing over the viewport', false, (v) => { hud.style.display = v ? '' : 'none'; })));
  // orientation gizmo: body axes, Sun and nadir projected with the camera (top left of the free area)
  const giz = el('div', { class: 'sc-giz' });
  giz.innerHTML = '<svg viewBox="-60 -60 120 120" width="120" height="120"></svg>';
  vp.append(giz);
  const gsvg = giz.firstChild;

  // right: inspector and parts list
  const insp = ui.panel(root, 'Inspector', { right: 0, top: 0, width: 316, height: '40%' }, 'sc-insp');
  const inspBody = el('div', {}, el('p', { class: 'dim' }, 'Click a part, or pick one from the list. Hover shows its name.'));
  insp.append(inspBody);
  const listP = ui.panel(root, `Parts (${cad.stowed.size} CAD parts, ${(data.bom.items || []).filter((i) => i.part_ids.length).length} BOM items)`, { right: 0, bottom: 0, width: 316, top: '40%' }, 'sc-list');
  const search = el('input', { class: 'sc-search', type: 'search', placeholder: 'Search part, id or BOM item' });
  const listBody = el('div', { class: 'sc-listbody' });
  listP.append(search, listBody);
  on(search, 'input', () => buildList());

  // bottom: deployment timeline
  const tl = ui.panel(root, null, { left: 304, right: 316, bottom: 0 }, 'sc-tl');
  const playBtn = el('button', { class: 'btn on', onclick: () => togglePlay() }, 'Play deployment');
  const stowBtn = el('button', { class: 'btn', onclick: () => { stopPlay(); setT(0); } }, 'Stow');
  const tauIn = el('input', { type: 'range', min: 0, max: K.T_END, step: 0.01, value: S.t, class: 'sc-tau' });
  on(tauIn, 'input', () => { stopPlay(); setT(parseFloat(tauIn.value)); });
  const PH_LAB = { W: 'wings', S: 'hold', R: 'radiator', E: 'settle' };
  const marks = el('div', { class: 'sc-marks' }, K.PHASES.map((p, i) => el('span', { title: p.title, style: { left: (100 * p.t0 / K.T_END) + '%', width: (100 * (p.t1 - p.t0) / K.T_END) + '%' } }, `${i + 1}. ${PH_LAB[p.key]}`)));
  const tlPhase = el('div', { class: 'sc-phase' });
  const tlRead = el('div', { class: 'sc-read' });
  const tlClr = el('div', { class: 'sc-clr' });
  const tlChk = el('div', { class: 'sc-chk' });
  const chkDet = el('details', { class: 'sc-det sc-chkdet' }, el('summary', {}, 'Checks: kinematics against bcs1_layout.py and MuJoCo, end state against the CAD'), tlChk);
  tl.append(el('div', { class: 'sc-tlrow' }, playBtn, stowBtn, el('div', { class: 'sc-tauwrap' }, tauIn, marks)), tlPhase, tlRead, tlClr, chkDet);

  // bottom-left: orbit and thermal panel (shown for thermal colours or the orbit Sun)
  const orb = ui.panel(root, 'Worst eclipse day, one orbit', { left: 0, bottom: 0, width: 304 }, 'sc-orbit');
  orb.style.display = 'none';
  const orbPlay = el('button', { class: 'btn', onclick: () => { S.orbitPlay = !S.orbitPlay; orbPlay.textContent = S.orbitPlay ? 'Pause' : 'Play orbit'; } }, 'Play orbit');
  const orbS = ui.slider({ label: 'Orbit time', min: 0, max: series.t_min.length - 1, step: 0.01, value: 0, fmt: (v) => interp('t_min', v).toFixed(1), unit: 'min', onInput: (v) => { S.orbitI = v; refreshOrbit(); } });
  const orbRead = el('div', { class: 'sc-orbread' });
  const orbPlotHost = el('div', { class: 'sc-orbplot' });
  // Close: back to material colours and the Sun on +y, which hides this panel (its switches are in the left panel it sits under)
  orb.querySelector('h3').append(el('button', { class: 'btn sc-orbclose', type: 'button', title: 'Close: material colours, Sun on +y', onclick: () => closeOrbit() }, 'Close'));
  offs.push(ui.onResize(orb, () => layoutLeft()));
  orb.append(el('div', { class: 'sc-tlrow' }, orbPlay, el('span', { class: 'dim small' }, `doy ${series.doy}, beta ${series.beta_deg.toFixed(1)} deg `, tag('C'), `, period ${period.toFixed(2)} min `, tag('C'))), orbS, orbRead, orbPlotHost);
  let orbPlot = null;

  // ------------------------------------------------------------ helpers
  function row(label, ctrl) { return el('div', { class: 'sc-row' }, el('label', {}, label), ctrl); }
  function interp(key, fi) { const a = series[key]; const i = Math.max(0, Math.min(a.length - 1, Math.floor(fi))), j = Math.min(a.length - 1, i + 1), f = fi - i; return a[i] + (a[j] - a[i]) * f; }
  const worldBox = (b) => b.clone().applyMatrix4(stage.frame.matrixWorld);

  function setT(t) {
    S.t = Math.max(0, Math.min(K.T_END, t));
    twin.setT(S.t);
    tauIn.value = S.t;
    const stowed = S.t <= 1e-6, deployed = S.t >= K.T_END - 1e-6;
    if (stowed) cfgSeg.set('stowed'); else if (deployed) cfgSeg.set('deployed'); else cfgSeg.set('');
    ov.setConfig(stowed ? 0 : deployed ? 1 : -1);
    if (ov.cgObj.stowed) { ov.cgObj.stowed.visible = stowed; ov.cgObj.deployed.visible = deployed; ov.refreshLabels(); }
    afterMove();
    refreshTimeline();
  }
  let fovT = 0;
  function afterMove() {
    stage.frame.updateMatrixWorld(true);
    stage.setShadowBounds(worldBox(twin.boundsCad()));
    stage.renderer.shadowMap.needsUpdate = true;
    const now = performance.now();
    if ((S.overlays.fov || S.overlays.plume) && now - fovT > 150) { fovT = now; if (S.overlays.fov) ov.updateFov(); if (S.overlays.plume) ov.updatePlume(); }
  }
  function afterLook() { stage.renderer.shadowMap.needsUpdate = true; pickCache = null; refreshLegend(); refreshFill(); }
  // sunlight cannot reach the interior: the inspection light switches on by itself for X-ray, section, exploded and colour modes
  function refreshFill() {
    const auto = S.xray || !!S.section || S.explode > 0.01 || S.mode !== 'pbr';
    stage.setFill(S.fillUser || auto);
    fillNote.textContent = S.fillUser ? 'Inspection light on.' : auto ? 'Inspection light on automatically (X-ray, section, exploded or colour mode).' : 'Physical lighting: Sun, earthshine, environment. In the deployed state the bus sits in the array shadow, as computed in the structure study.';
  }

  function setMode(m) {
    S.mode = m; twin.setMode(m); modeSeg.set(m);
    if (m === 'thermal' && S.sun !== 'orbit') { S.sun = 'orbit'; sunSeg.set('orbit'); refreshSun(); }
    showOrbit(); refreshOrbit(); afterLook();
  }
  function refreshLegend() {
    legend.innerHTML = '';
    if (S.mode === 'subsystem') {
      legend.append(el('div', { class: 'sc-chips' }, SUBSYSTEMS.map((s) => el('span', {}, el('i', { class: 'sw', style: { background: s.color } }), s.label))));
    } else if (S.mode === 'thermal') {
      const stops = []; for (let t = THERMAL_RANGE[0]; t <= THERMAL_RANGE[1]; t += 5) stops.push(`#${thermalColor(THREE, t).getHexString()} ${(100 * (t - THERMAL_RANGE[0]) / (THERMAL_RANGE[1] - THERMAL_RANGE[0])).toFixed(1)}%`);
      const lim = data.mission.thermal_params.t_throttle;
      legend.append(el('div', { class: 'sc-bar', style: { background: `linear-gradient(90deg, ${stops.join(',')})` } }, el('i', { style: { left: (100 * (lim - THERMAL_RANGE[0]) / (THERMAL_RANGE[1] - THERMAL_RANGE[0])) + '%' } })),
        el('div', { class: 'sc-barlab' }, el('span', {}, `${THERMAL_RANGE[0]} C`), el('span', { class: 'bad' }, `GPU slowdown ${lim} C `, tag('P'), tag('A')), el('span', {}, `${THERMAL_RANGE[1]} C`)),
        el('p', { class: 'sc-note' }, `Simulator nodes (mission_sim, worst eclipse day): Tj GPU die on the card, Tc cold plate, Tl coolant lines and hoses, Tr radiator leaves. v0.5 carries no PCM (${data.mission.thermal_params.pcm_kg} kg in the simulator), so node Tp has no part. Other parts ghosted. Node temperatures, not a field solution `, tag('C'), '.'));
    }
  }

  // section plane in the CAD frame, applied in world space
  // the half nearer the camera is removed, so the cut faces the viewer; the sign is fixed when the axis is chosen (Flip reverses it)
  function setSection(axis) {
    S.section = axis; secSeg.set(axis || 'off');
    if (axis) {
      const b = ov.envelope.all; const lo = b.min[axis], hi = b.max[axis];
      secS.input.min = (lo - 0.02).toFixed(3); secS.input.max = (hi + 0.02).toFixed(3);
      S.sectionAt = axis === 'z' ? data.layout.VAULT_C[2] : 0; secS.set(S.sectionAt);
      const camCad = stage.camera.position.clone().sub(stage.controls.target);
      const comp = { x: camCad.x, y: camCad.z, z: -camCad.y }[axis];   // world to CAD: (x, y, z)w -> (x, z, -y)
      S.sectionSign = comp > 0 ? -1 : 1;
    }
    applySection();
  }
  // turn the camera to face the cut, a little oblique
  function lookAtCut() {
    if (!S.section) return;
    const sg = -(S.sectionSign || 1), d = new THREE.Vector3(0.28, 0.22, -0.25);
    d[S.section] = sg; if (S.section === 'z') { d.x = 0.3; d.y = 0.35; }
    const bw = worldBox(twin.boundsCad((p) => !p.body && !p.swap));
    frameBox(bw, stage.cadToWorldDir(d));
  }
  const secPlane = new THREE.Plane();
  function applySection() {
    if (!S.section) { twin.setSection(null); afterLook(); return; }
    const sg = S.sectionSign || 1;
    const n = new THREE.Vector3(S.section === 'x' ? sg : 0, S.section === 'y' ? sg : 0, S.section === 'z' ? sg : 0);
    secPlane.set(n, -sg * S.sectionAt).applyMatrix4(stage.frame.matrixWorld);
    twin.setSection([secPlane]);
    secNote.textContent = `Keeps ${S.section} ${sg > 0 ? '>=' : '<='} ${(S.sectionAt * 1000).toFixed(0)} mm. Cut solids show hatched. y = 0 cuts the vault through the GPU card, cold plate, host board and chassis (as drawing section_vault).`;
    afterLook();
  }

  // Sun: design (+y exactly) or the orbit geometry of the worst eclipse day; eclipse from the simulator's shadow flag
  const sunCad = new THREE.Vector3(0, 1, 0);
  let lit = 1;
  // SLEE and SLEE-V (mission_sim arch C) hold the array normal +y on the Sun when lit, so in the body frame the Sun stays on +y and only the
  // eclipse changes; the nadir-pointing arch A turns the Sun around the body with the orbit phase
  const archC = data.mission.arch === 'C';
  function refreshSun() {
    if (S.sun === 'orbit') {
      const t = interp('t_min', S.orbitI);
      const th = Math.PI + 2 * Math.PI * (t - tMid) / period;
      if (archC) sunCad.set(0, 1, 0);
      else sunCad.set(-Math.cos(betaRad) * Math.sin(th), Math.sin(betaRad), -Math.cos(betaRad) * Math.cos(th));
      lit = 1 - series.shadow[Math.round(S.orbitI)];
    } else { sunCad.set(0, 1, 0); lit = 1; }
    stage.setSun(sunCad, lit);
    ov.setSun(sunCad, lit);
  }
  function closeOrbit() {
    S.orbitPlay = false; orbPlay.textContent = 'Play orbit';
    S.sun = 'design'; sunSeg.set('design'); refreshSun();
    if (S.mode === 'thermal') setMode('pbr'); else showOrbit();
  }
  // the left panel ends where the orbit panel begins (measured after the plot is built; the orbit panel is capped at half the height)
  function layoutLeft() {
    const show = orb.style.display !== 'none';
    left.style.bottom = show ? orb.offsetHeight + 'px' : '0px';
    left.style.maxHeight = '';
  }
  function showOrbit() {
    const show = S.mode === 'thermal' || S.sun === 'orbit';
    orb.style.display = show ? '' : 'none';
    if (show && !orbPlot) {
      const X = series.t_min;
      const bands = []; let s0 = null;
      series.shadow.forEach((v, i) => { if (v > 0.5 && s0 === null) s0 = X[i]; if ((v <= 0.5 || i === X.length - 1) && s0 !== null) { bands.push({ x0: s0, x1: X[i], color: 'rgba(120,140,200,0.12)' }); s0 = null; } });
      orbPlot = ctx.plot.line(orbPlotHost, {
        height: 150, xlabel: 'orbit time (min)', ylabel: 'C', xlim: [X[0], X[X.length - 1]], ylim: [0, 95], bands,
        hlines: [{ y: data.mission.thermal_params.t_throttle, color: '#e5675c', label: `slowdown ${data.mission.thermal_params.t_throttle} C` }],
        series: [['Tj', '#e5675c'], ['Tc', '#ee9550'], ...(data.mission.thermal_params.pcm_kg > 0 ? [['Tp', '#a48ad2']] : []), ['Tl', '#74a0d4'], ['Tr', '#5cbcb1']].map(([k, c]) => ({ x: X, y: series[k], color: c, label: k, unit: 'C', width: 1.6 })),
        onHover: (xv) => { const i = X.findIndex((t) => t >= xv); if (i >= 0) { S.orbitI = i; orbS.set(i); refreshOrbit(); } },
      });
    }
    layoutLeft();
  }
  function refreshOrbit() {
    const i = Math.round(S.orbitI);
    const v = { Tj: interp('Tj', S.orbitI), Tc: interp('Tc', S.orbitI), Tp: interp('Tp', S.orbitI), Tl: interp('Tl', S.orbitI), Tr: interp('Tr', S.orbitI) };
    twin.setThermal(v, (t) => thermalColor(THREE, t));
    if (S.sun === 'orbit') refreshSun();
    const lim = data.mission.thermal_params.t_throttle;
    const shadow = series.shadow[i] > 0.5;
    orbRead.innerHTML = '';
    const cell = (k, lab, val, unit, t, limTxt, state) => el('div', { class: 'metric' }, el('div', { class: 'k' }, lab), el('div', { class: 'v ' + (state || '') }, val, el('small', {}, unit), tag(t)), limTxt ? el('div', { class: 'lim' }, ...[].concat(limTxt)) : null);
    orbRead.append(...[
      cell('Tj', 'Tj GPU die', v.Tj.toFixed(1), 'C', 'C', [`slowdown ${lim} C `, tag('P'), tag('A')], v.Tj > lim ? 'bad' : ''),
      cell('Tc', 'Tc cold plate', v.Tc.toFixed(1), 'C', 'C'),
      data.mission.thermal_params.pcm_kg > 0 ? cell('Tp', 'Tp PCM', v.Tp.toFixed(1), 'C', 'C', [`melt ${data.mission.thermal_params.pcm_tm} C `, tag('P')]) : null,
      cell('Tl', 'Tl loop', v.Tl.toFixed(1), 'C', 'C'),
      cell('Tr', 'Tr radiator', v.Tr.toFixed(1), 'C', 'C'),
      cell('f', 'GPU cap use', (100 * interp('f', S.orbitI)).toFixed(0), '%', 'C', shadow ? 'eclipse' : 'sunlit', shadow ? 'warm' : ''),
    ].filter(Boolean));
    orbRead.append(el('p', { class: 'sc-note' }, `Eclipse from the simulator's shadow flag: ${simEclipseMin.toFixed(1)} min `, tag('C'), `; cylindrical-shadow check at this beta and ${data.design.h_km.toFixed(0)} km: ${geoEclipseMin.toFixed(1)} min `, tag('C'), archC ? '. Attitude SLEE-V: the array normal +y holds the Sun when lit (mission_sim arch C), so the Sun stays on +y here and only the eclipse changes ' : '. Sun direction from beta and orbit phase, attitude LVLH with +y to the Sun side ', tag(archC ? 'C' : 'A'), '.'));
    const perf = data.design.performance || {};
    if (perf.Tj_max !== undefined && /correction/.test(perf.thermal_model || '')) orbRead.append(el('p', { class: 'sc-note' }, `These node temperatures are mission_sim without the Elmer fin-environment correction (orbit maximum Tj ${Math.max(...series.Tj).toFixed(1)} C here); with it the design point's worst die is ${perf.Tj_max.toFixed(2)} C `, tag('C'), ' (data/design.json performance, sim/fin_env_correction.py).'));
    if (orbPlot) orbPlot.cursor(interp('t_min', S.orbitI));
  }

  // ------------------------------------------------------------ timeline read-outs
  const LATCH = (data.v05 && data.v05.deployment) || {};
  const folds = Array.from({ length: K.nRad - 1 }, (_, i) => i + 1);   // radiator fold hinges rad_h1 .. rad_h(N_RAD - 1)
  function refreshTimeline() {
    const st = twin.state, h = st.h, t = S.t;
    const stowed = t <= 1e-6, deployed = t >= K.T_END - 1e-6;
    tlPhase.innerHTML = '';
    tlPhase.append(el('b', {}, stowed ? 'Stowed launch configuration' : deployed ? `Deployed: both wings in the plane y = 215 mm, cells to +y; ${K.nRad}-leaf radiator fin in the plane x = 200 mm` : st.phase.title),
      el('span', { class: 'dim' }, ` (t ${t.toFixed(1)} of ${K.T_END.toFixed(1)} s, MuJoCo case nominal `), tag('C'), el('span', { class: 'dim' }, ', played at 4 x real time)'));
    const d1 = (x) => x.toFixed(1) + ' deg';
    const span = (side) => { const v = [1, 2, 3, 4].map((j) => h[`w${side}_h${j}`]); return `${Math.min(...v).toFixed(1)} to ${Math.max(...v).toFixed(1)} deg`; };
    const latched = st.events.filter((e) => /^latch /.test(e.event)).length, nLatch = K.events.filter((e) => /^latch /.test(e.event)).length;
    tlRead.innerHTML = '';
    const item = (lab, val, tg) => el('span', {}, el('i', {}, lab), ' ', el('b', {}, val), tg ? tag(tg) : null);
    tlRead.append(
      item('+x wing root', d1(h.wp_root), 'C'), item('+x panel hinges', span('p'), 'C'),
      item('-x wing root', d1(h.wm_root), 'C'), item('-x panel hinges', span('m'), 'C'),
      item('radiator root', d1(h.rad_root), 'C'), ...folds.map((j) => item(`fold ${j}`, d1(h[`rad_h${j}`]), 'C')),
      item('latched', `${latched} of ${nLatch} hinges`, 'C'),
      el('span', { class: 'faint' }, `end angles ${K.endAngles.wp_root} / ${K.endAngles.wp_h1} / ${K.endAngles.rad_root} / ${folds.map((j) => K.endAngles[`rad_h${j}`]).join(' / ')} deg (wing root, panel, radiator root, ${folds.map((j) => 'fold ' + j).join(', ')})`),
    );
    tlClr.innerHTML = '';
    const last = st.events.slice(-2).map((e) => `${e.t.toFixed(1)} s ${e.event}`).join('; ');
    if (deployed) tlClr.append(el('span', {}, 'End state = the CAD deployed state: the latches deflect under the residual spring torque, so the outer panel stands 5.2 mm off the plane y = 215 mm (structure study s11.2) ', tag('C'), '.'));
    else if (!stowed) tlClr.append(el('span', {}, `Events so far: ${last || 'none'}. `), el('span', { class: 'dim' }, 'The path is simulated in MuJoCo with box contacts (panels, leaves, bus); the CAD checks only the two end states, and hinge hardware and hoses are not checked along the path (structure study s11.3).'));
    else tlClr.append(el('span', { class: 'dim' }, `Hold-downs: the two wings release at ${K.release.p.toFixed(1)} s, the radiator at ${K.release.r.toFixed(1)} s (keyframe events; in operations the radiator is a separate ground command). Hinge lines and hold-downs change shape between the two CAD states; the twin switches a hinge line at half travel and a hold-down rod at release (display).`));
    refreshChecks();
  }
  const fmtE = (x) => (x === 0 ? '0' : x < 1e-3 ? x.toExponential(1) : x.toFixed(4));
  const brkA = ui.toggle('Break a: reverse the odd panel hinges (a1 and a2 must fail)', false, (v) => { chk.brkFk = v; runChecks(); });
  const brkB = ui.toggle('Break b: end state at exactly 90 and 180 deg (b must fail)', false, (v) => { chk.brkEnd = v; runChecks(); });
  function refreshChecks() {
    tlChk.innerHTML = '';
    const row = (ok, ...parts) => el('div', { class: 'sc-chkrow' }, el('b', { class: ok ? 'ok' : 'bad' }, ok ? 'PASS ' : 'FAIL '), ...parts);
    const { a1, a2, b } = chk;
    if (a1) tlChk.append(row(a1.ok, `a1 JS kinematics against cad/bcs1_layout.py: ${a1.n} values at ${a1.sets} angle sets, worst ${fmtE(a1.worst_mm)} mm and ${fmtE(a1.worst_deg)} deg (limit ${a1.lim_mm} mm, ${a1.lim_deg.toExponential(0)} deg) `, tag('C')));
    else tlChk.append(el('div', { class: 'sc-chkrow dim' }, 'a1: reference modules/spacecraft/a1_fk_ref.json not loaded'));
    if (a2) tlChk.append(row(a2.ok, `a2 fed the keyframe hinge angles, against the MuJoCo body poses: ${a2.n} poses in ${a2.frames} frames, worst ${a2.worst_mm.toFixed(3)} mm and ${a2.worst_deg.toFixed(4)} deg, ${(100 * a2.worst_ratio).toFixed(0)} % of the rounding bound at ${a2.where} (limit 100 %) `, tag('C')));
    if (b) tlChk.append(row(b.ok, `b end state against the deployed CAD: ${b.moved.n} moving parts, worst box face ${fmtE(b.moved.worst_mm)} mm (${b.moved.where}); ${b.still.n} parts held still, worst ${fmtE(b.still.worst_mm)} mm (limit ${b.lim_mm} mm each); ${b.swapped.length} parts change shape and are drawn from both GLBs, not compared `, tag('C')));
    tlChk.append(el('div', { class: 'sc-chkbrk' }, brkA, brkB));
    if (S.overlays.fov && ov.lastFov) {
      const A1 = (data.v05 && data.v05.cad && data.v05.cad.a1_checks && data.v05.cad.a1_checks.star_tracker) || {};
      if (S.t >= K.T_END - 1e-6) for (const h of ov.lastFov.heads || []) { const ref = A1['head_' + h.key + '_fov']; tlChk.append(el('div', { class: 'sc-chkrow' }, `Star tracker${h.key ? ' head ' + h.key.toUpperCase() : ''} nearest structure: ${h.best.ang.toFixed(2)} deg here`, ref ? `, ${ref.nearest_deg.toFixed(2)} deg (${ref.nearest}) in bcs1_a1_checks.py ` : ' ', tag('C'))); }
    }
  }

  // ------------------------------------------------------------ inspector and list
  const clashOf = new Map(); for (const c of ov.clashes) { if (!clashOf.has(c.a)) clashOf.set(c.a, []); clashOf.get(c.a).push(c); if (!clashOf.has(c.b)) clashOf.set(c.b, []); clashOf.get(c.b).push(c); }
  function select(id, frameIt = false) {
    S.selected = id || null;
    twin.setHighlight('select', S.selected);
    inspBody.innerHTML = '';
    if (!id) { inspBody.append(el('p', { class: 'dim' }, 'Click a part, or pick one from the list. Hover shows its name.')); return; }
    const p = twin.parts.get(id);
    const bom = p.bom, man = data.manifest.parts[id] || {};
    const sub = SUBSYSTEMS.find((s) => s.key === p.sub);
    inspBody.append(el('h2', {}, partName(id, bom)), el('div', { class: 'sc-sub' }, el('i', { class: 'sw', style: { background: sub.color } }), `${sub.label}  `, el('code', {}, id)));
    const rows = [];
    const mt = massTags(bom, data);
    if (bom) {
      rows.push(['BOM item', el('span', {}, String(bom.item), el('span', { class: 'dim' }, `  ${bom.name}, ${bom.quantity} off`))]);
      rows.push(['Material', el('span', {}, bom.material)]);
      rows.push(['Mass each', el('span', {}, `${bom.mass_each_kg.toFixed(3)} kg `, tagsHtml(ui, mt.tags), el('span', { class: 'dim' }, `  ${mt.basis}`))]);
      if (bom.quantity > 1) rows.push(['Item mass', el('span', {}, `${bom.mass_kg.toFixed(3)} kg for ${bom.quantity} `, tag('C'))]);
      const br = findBomRow(data, bom.budget_row);
      if (br) rows.push(['Budget row', el('span', {}, bom.budget_row, el('br'), el('span', { class: 'dim' }, `design ${br.design.kg.toFixed(3)} kg `), tagsHtml(ui, br.tags),
        el('span', { class: 'dim' }, br.bom ? `; BOM row${br.bom.row !== bom.budget_row ? ` "${br.bom.row}"` : ''}: budget ${br.bom.budget_kg.toFixed(3)} kg, BOM ${br.bom.bom_kg.toFixed(3)} kg, difference ${(br.bom.difference_kg >= 0 ? '+' : '') + br.bom.difference_kg.toFixed(3)} kg` : '; no BOM row'))]);
      else rows.push(['Budget row', el('span', {}, bom.budget_row)]);
    } else rows.push(['BOM', el('span', { class: 'bad' }, 'not found in bom.json')]);
    const boxTxt = (b) => { const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()); return `${(s.x * 1000).toFixed(1)} x ${(s.y * 1000).toFixed(1)} x ${(s.z * 1000).toFixed(1)} mm at (${c.x.toFixed(3)}, ${c.y.toFixed(3)}, ${c.z.toFixed(3)}) m `; };
    rows.push(['CAD box', el('span', {}, boxTxt(cad.stowed.get(id).box), tag('C'), el('span', { class: 'dim' }, ' stowed GLB'))]);
    if ((p.body || p.swap) && cad.deployed.get(id)) rows.push(['Deployed', el('span', {}, boxTxt(cad.deployed.get(id).box), tag('C'), el('span', { class: 'dim' }, p.body ? ` deployed GLB; moves with ${p.body}` : ' deployed GLB; shape changes'))]);
    if (man.mass) rows.push(['Manifest', el('span', { class: 'dim' }, man.mass)]);
    inspBody.append(ui.table(['', ''], rows.map(([k, v]) => [el('span', { class: 'faint' }, k), v])));
    inspBody.querySelector('thead').remove();
    inspBody.append(el('p', { class: 'sc-role' }, p.info.role));
    if (p.info.representative) inspBody.append(el('p', { class: 'sc-rep' }, 'Representative geometry inside the CAD envelope: shape and details are illustrative, position and size are CAD.'));
    const cl = clashOf.get(id);
    if (cl) inspBody.append(el('p', { class: 'sc-clash' }, 'CAD interference ', tag('C'), ': ', cl.map((x) => `${x.a} reaches ${(x.depth_m * 1000).toFixed(1)} mm into ${x.b}`).join('; '), '. Bounding boxes of the CAD solids; not listed in the structure study.'));
    inspBody.append(el('div', { class: 'sc-links' },
      el('button', { class: 'btn', onclick: () => frameBox(twin.partBox(id), null, 0.6) }, 'Frame'),
      el('button', { class: 'btn', onclick: () => ctx.go('thermal', { part: id }) }, 'Thermal'),
      el('button', { class: 'btn', onclick: () => ctx.go('compute', { part: id }) }, 'Compute'),
      el('button', { class: 'btn', onclick: () => ctx.go('build', { part: id }) }, 'Build step')));
    [...listBody.querySelectorAll('.sc-item')].forEach((e) => e.classList.toggle('on', e.dataset.id === id));
    if (frameIt) frameBox(twin.partBox(id), null, 0.6);
  }
  function buildList() {
    const q = search.value.trim().toLowerCase();
    listBody.innerHTML = '';
    for (const s of SUBSYSTEMS) {
      const items = [...twin.parts.values()].filter((p) => p.sub === s.key).filter((p) => !q || p.id.includes(q) || partName(p.id, p.bom).toLowerCase().includes(q) || (p.bom && String(p.bom.item) === q));
      if (!items.length) continue;
      listBody.append(el('div', { class: 'sc-grp' }, el('i', { class: 'sw', style: { background: s.color } }), s.label, el('span', { class: 'faint' }, ` ${items.length}`)));
      for (const p of items) {
        listBody.append(el('div', { class: 'sc-item' + (S.selected === p.id ? ' on' : ''), 'data-id': p.id, onclick: () => select(p.id, true), onmouseenter: () => twin.setHighlight('hover', p.id), onmouseleave: () => twin.setHighlight('hover', null) },
          el('span', {}, partName(p.id, p.bom)), el('span', { class: 'faint' }, p.bom ? `#${p.bom.item}  ${p.bom.mass_each_kg.toFixed(3)} kg` : '')));
      }
    }
  }
  buildList();

  // ------------------------------------------------------------ camera
  let camAnim = null;
  function animateCam(pos, target, ms = 700) { camAnim = { p0: stage.camera.position.clone(), t0: stage.controls.target.clone(), p1: pos, t1: target, start: performance.now(), ms }; }
  // the free area between the panels, in canvas pixels; the projection centre is shifted to its middle
  const free = { w: 1, h: 1, H: 1 };
  function layoutFree() {
    const clean = root.classList.contains('sc-clean');
    const stacked = getComputedStyle(left).position !== 'absolute';   // phone: viewport on top, panels below (spacecraft/common.js)
    vp.style.left = stacked ? '' : clean ? '0px' : left.offsetWidth + 'px';
    vp.style.right = stacked ? '' : clean ? '0px' : insp.offsetWidth + 'px';
    vp.style.bottom = stacked ? '' : clean ? '0px' : tl.offsetHeight + 'px';
    const w = vp.clientWidth, h = vp.clientHeight;
    free.w = Math.max(200, w); free.h = Math.max(200, h); free.H = Math.max(1, h);
    stage.setCentreOffset(0, 0);
  }
  // Framing: the camera looks along dirW at the centre of the box and stands at the distance where the box, seen from that direction,
  // fills FILL of the viewport width or of its height, whichever binds; the deployed span (about 5.3 m along x) then reads at about
  // 80 % of the width (window.__bcs1.widthFrac measures it: 0.72 on screen for a 0.80 estimate, so the width target is 0.89)
  const FILL_W = 0.89, FILL_H = 0.78;
  function frameBox(bw, dirW, fill = 1) {
    if (dirW) stage.free.upright(700);   // a framing with a fixed direction (presets, caps, cuts, reset) also stands the camera upright
    const c = bw.getCenter(new THREE.Vector3());
    const d = (dirW ? dirW.clone() : stage.camera.position.clone().sub(stage.controls.target)).normalize();
    const up0 = Math.abs(d.y) > 0.98 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up0, d).normalize(), up = new THREE.Vector3().crossVectors(d, right);
    let wx = 0.06, hy = 0.06, dz = 0;
    for (const x of [bw.min.x, bw.max.x]) for (const y of [bw.min.y, bw.max.y]) for (const z of [bw.min.z, bw.max.z]) {
      const v = new THREE.Vector3(x - c.x, y - c.y, z - c.z);
      wx = Math.max(wx, Math.abs(v.dot(right))); hy = Math.max(hy, Math.abs(v.dot(up))); dz = Math.max(dz, Math.abs(v.dot(d)));
    }
    const tv = Math.tan(stage.camera.fov * Math.PI / 360), th = tv * free.w / free.H;
    const dist = Math.max(wx / (fill * FILL_W * th), hy / (fill * FILL_H * tv)) + dz * 0.5;
    animateCam(c.clone().addScaledVector(d, dist), c);
  }
  function frameAll(dirW) { frameBox(worldBox(twin.boundsCad()), dirW); }
  function viewPreset(v) {
    // directions in the CAD frame from the target to the camera: iso is on the Sun (+y) side, a little toward +x and above (-z is zenith)
    const D = { iso: [0.42, 1, -0.42], sun: [0.04, 1, -0.12], rad: [0.04, -1, -0.12], ram: [1, 0.05, -0.12], nadir: [0, 0, 1], zenith: [0, 0, -1] }[v] || [1, 1, -0.3];
    const cadDir = new THREE.Vector3(...D); const w = stage.cadToWorldDir(cadDir);
    if (v === 'nadir' || v === 'zenith') w.set(0.0001, v === 'nadir' ? -1 : 1, 0.2).normalize();
    frameAll(w);
  }
  // fraction of the viewport width the twin covers on screen (projected bounding-box corners of every visible mesh)
  function widthFrac() {
    stage.frame.updateMatrixWorld(true); stage.camera.updateMatrixWorld(true);
    let lo = Infinity, hi = -Infinity; const v = new THREE.Vector3(), bb = new THREE.Box3();
    for (const p of twin.parts.values()) {
      if (!p.node.visible) continue;
      for (const m of p.meshes) {
        let o = m, vis = true; while (o && o !== twin.root) { if (!o.visible) { vis = false; break; } o = o.parent; }
        if (!vis) continue;
        bb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
        for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) { v.set(x, y, z).project(stage.camera); lo = Math.min(lo, v.x); hi = Math.max(hi, v.x); }
      }
    }
    return (Math.min(1, hi) - Math.max(-1, lo)) / 2;
  }

  // ------------------------------------------------------------ picking
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let pickCache = null, downAt = null, lastMove = null;
  function pick(ev) {
    const r = stage.renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    if (!pickCache) pickCache = twin.pickables();
    const hits = ray.intersectObjects(pickCache, false);
    for (const h of hits) {
      if (S.section && secPlane.distanceToPoint(h.point) < 0) continue;
      const p = twin.parts.get(h.object.userData.partId);
      if (p && p.ghost && hits.some((x) => !twin.parts.get(x.object.userData.partId).ghost)) continue;   // look through ghosted walls
      return h.object.userData.partId;
    }
    return null;
  }
  on(stage.renderer.domElement, 'pointermove', (ev) => { lastMove = ev; });
  on(stage.renderer.domElement, 'pointerleave', () => { lastMove = null; twin.setHighlight('hover', null); tip.style.display = 'none'; });
  on(stage.renderer.domElement, 'pointerdown', (ev) => { downAt = [ev.clientX, ev.clientY]; });
  on(stage.renderer.domElement, 'pointerup', (ev) => {
    if (!downAt || Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 4) return;
    const id = pick(ev); select(id);
  });
  on(stage.renderer.domElement, 'dblclick', (ev) => { const id = pick(ev); if (id) select(id, true); });
  function hoverTick() {
    if (!lastMove) return;
    const ev = lastMove; lastMove = null;
    const id = pick(ev);
    twin.setHighlight('hover', id);
    if (id) {
      const p = twin.parts.get(id), r = root.getBoundingClientRect();
      tip.style.display = 'block'; tip.textContent = partName(id, p.bom) + (p.bom ? `  (#${p.bom.item}, ${p.bom.mass_each_kg.toFixed(3)} kg)` : '');
      tip.style.left = (ev.clientX - r.left + 14) + 'px'; tip.style.top = (ev.clientY - r.top + 12) + 'px';
    } else tip.style.display = 'none';
    stage.renderer.domElement.style.cursor = id ? 'pointer' : '';
  }

  // ------------------------------------------------------------ playback
  function togglePlay() { if (S.playing) stopPlay(); else { if (S.t >= K.T_END - 1e-6) setT(0); S.playing = true; playBtn.textContent = 'Pause'; } }
  function stopPlay() { S.playing = false; playBtn.textContent = S.t >= K.T_END - 1e-6 ? 'Replay deployment' : 'Play deployment'; }

  // ------------------------------------------------------------ keyboard: H hides the panels (presentation), Space plays, Escape clears the selection
  on(window, 'keydown', (ev) => {
    if (ev.target && /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
    if (ev.key === 'h' || ev.key === 'H') { root.classList.toggle('sc-clean'); layoutFree(root.clientWidth, root.clientHeight); }
    else if (ev.key === ' ') { ev.preventDefault(); togglePlay(); }
    else if (ev.key === 'Escape') select(null);
  });

  // ------------------------------------------------------------ params from other views (ctx.go('spacecraft', { part }))
  function readParams() { const pid = ctx.params().get('part'); if (pid && twin.parts.has(pid)) select(pid, true); }
  offs.push(ctx.on('params', readParams));

  // ------------------------------------------------------------ loop
  offs.push(ui.onResize(vp, (w, h) => { stage.resize(w, h); layoutFree(); }));
  offs.push(ui.onResize(root, () => layoutFree()));
  const roTl = new ResizeObserver(() => layoutFree(root.clientWidth, root.clientHeight)); roTl.observe(tl); offs.push(() => roTl.disconnect());
  const _gv = new THREE.Vector3();
  const GZ = [['x', '+x', '#e8707a', new THREE.Vector3(1, 0, 0)], ['y', '+y', '#5cbcb1', new THREE.Vector3(0, 1, 0)], ['z', '+z', '#74a0d4', new THREE.Vector3(0, 0, 1)], ['s', 'Sun', '#d8b544', sunCad]];
  function drawGizmo() {
    const items = GZ.map(([k, lab, col, v]) => {
      stage.cadToWorldDir(v, _gv).normalize().transformDirection(stage.camera.matrixWorldInverse);
      return { k, lab, col, x: _gv.x * 40, y: -_gv.y * 40, z: _gv.z };
    }).sort((a, b) => a.z - b.z);
    gsvg.innerHTML = '<circle r="54" fill="rgba(5,8,14,0.45)" stroke="rgba(255,255,255,0.10)"/>' + items.map((i) => {
      const op = i.z > 0.2 ? 0.45 : 1, dash = i.k === 's' ? ' stroke-dasharray="3 2"' : '';
      return `<g opacity="${op}"><line x1="0" y1="0" x2="${i.x.toFixed(1)}" y2="${i.y.toFixed(1)}" stroke="${i.col}" stroke-width="2"${dash}/><circle cx="${i.x.toFixed(1)}" cy="${i.y.toFixed(1)}" r="${i.k === 's' ? 4 : 2.5}" fill="${i.col}"/><text x="${(i.x * 1.12).toFixed(1)}" y="${(i.y * 1.12 + 3).toFixed(1)}" fill="${i.col}" font-size="9" font-family="monospace" text-anchor="middle">${i.lab}</text></g>`;
    }).join('');
  }
  runChecks();
  setT(S.t);
  refreshSun();
  refreshLegend();
  stage.frame.updateMatrixWorld(true);
  viewPreset('iso');
  if (camAnim) { stage.camera.position.copy(camAnim.p1); stage.controls.target.copy(camAnim.t1); camAnim = null; }
  stage.free.onReset = () => { viewSeg.set('iso'); viewPreset('iso'); };
  on(stage.controls, 'start', () => { camAnim = null; });   // grabbing the model ends a camera move in progress
  readParams();
  let hudT = 0;
  const stop = ui.loop((dt) => {
    if (dead) return;
    if (S.playing) {
      const speed = 4;   // simulated seconds per second: the 71.7 s run plays in about 18 s [display]
      const nt = Math.min(K.T_END, S.t + dt * speed);
      setT(nt);
      if (nt >= K.T_END) stopPlay();
    }
    if (S.orbitPlay) { S.orbitI = (S.orbitI + dt * (series.t_min.length / 40)) % (series.t_min.length - 1); orbS.set(S.orbitI); refreshOrbit(); }
    if (camAnim) {
      const f = Math.min(1, (performance.now() - camAnim.start) / camAnim.ms), e = f * f * (3 - 2 * f);
      stage.camera.position.lerpVectors(camAnim.p0, camAnim.p1, e); stage.controls.target.lerpVectors(camAnim.t0, camAnim.t1, e);
      if (f >= 1) camAnim = null;
    }
    hoverTick();
    stage.render(dt);
    drawGizmo();
    hudT += dt;
    if (hudT > 0.5) {
      hudT = 0; const s = stage.stats();
      if (s) hud.innerHTML = `<b>${s.fps.toFixed(0)}</b> fps &nbsp;${s.mean_ms.toFixed(1)} ms mean, p95 ${s.p95_ms.toFixed(1)} ms, ${s.n} frames, pixel ratio ${s.dpr.toFixed(2)}, measured here from requestAnimationFrame`;
    }
  });
  window.__bcs1 = { stage, twin, ov, S, chk, runChecks, setT, select, setMode, setSection, lookAtCut, viewPreset, frameAll, frameCap, widthFrac,
    brk: (a, b) => { chk.brkFk = !!a; chk.brkEnd = !!b; brkA.input.checked = !!a; brkB.input.checked = !!b; runChecks(); return { a1: chk.a1 && chk.a1.ok, a2: chk.a2.ok, b: chk.b.ok }; },
    clean: (v) => { root.classList.toggle('sc-clean', v); layoutFree(root.clientWidth, root.clientHeight); }, setXray: (v) => { S.xray = v; xr.input.checked = v; twin.setXray(v); afterLook(); }, setExplode: (v) => { S.explode = v; exS.set(v); twin.setExplode(v); afterMove(); refreshFill(); }, overlay: (k, v) => overlay(k, v, false) };

  return {
    unmount() {
      dead = true;
      stop();
      offs.forEach((f) => f());
      if (orbPlot) orbPlot.destroy();
      ov.dispose();
      twin.dispose();
      stage.dispose();
      if (window.__bcs1 && window.__bcs1.stage === stage) delete window.__bcs1;
    },
  };
}
