// Orbit and Link view of the BCS-1 Mission Explorer.
// 3D Earth lit by the true Sun, the design point's SSO (v0.5: 550 km, LTAN 13:00) propagated analytically (J2 secular rates), the
// spacecraft in its attitude law (v0.5: Sun-locked Earth-edge, +y to the Sun, +z toward the Earth),
// three ground stations with 10 deg masks, live S-band and X-band links during passes, a link-budget calculator that
// reproduces sim/link_budget.py, data volume against the GPU's demand, the antenna geometry, and a JS-versus-Python check table.
// Reference data: data/bundle.json (ctx.data) and data/link_tables.json (written by modules/orbit/export_link_tables.py).
// No em dash anywhere (project rule).
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import * as A from './orbit/astro.js';
import * as LK from './orbit/link.js';
import { createEarth } from './orbit/earth.js';
import { buildScene, COL } from './orbit/scene.js';
import { runChecks, dailyVolumesGB, STUDY_EPOCH_MS } from './orbit/checks.js';

const DAY = 86400000;
const Y0 = Date.UTC(2028, 0, 1);
const NDAYS = 366;
const BANDS = [['s', 'S-band down'], ['x', 'X-band down'], ['up', 'S-band up']];
const pad = (n, w = 2) => String(n).padStart(w, '0');
const ymd = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const hms = (ms) => { const d = new Date(ms); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
const hm = (ms) => { const d = new Date(ms); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dlabel = (ms) => { const d = new Date(ms); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const dur = (s) => s >= 3600 ? `${Math.floor(s / 3600)} h ${pad(Math.floor(s % 3600 / 60))} min` : `${Math.floor(s / 60)} min ${pad(Math.round(s % 60))} s`;

const CSS = `
.ol .gl { position: absolute; inset: 0; }
.ol-labels { position: absolute; inset: 0; pointer-events: none; }
.ol-lab { font: 600 11px var(--sans); color: var(--c, #e3e6ea); padding: 1px 5px; border-radius: 2px; background: rgba(16,19,22,0.82); border: 1px solid rgba(255,255,255,0.16); white-space: nowrap; transform: translateY(-14px); }
.ol-lab.sat { color: #e3e6ea; border-color: rgba(110,167,230,0.6); transform: translate(calc(50% + 12px), -22px); }
.ol-lab.st { border-color: var(--c); }
/* opaque docked panels: no backdrop blur, no shadow (site/DESIGN.md) */
.ol .panel { padding: 12px; background: var(--surface); }
.ol-left { left: 8px; top: 8px; bottom: 8px; width: 300px; overflow: auto; }
.ol-right { right: 8px; top: 8px; bottom: 8px; width: 388px; overflow: auto; padding-top: 0 !important; }
.ol-bottom { left: 316px; right: 404px; bottom: 8px; height: 132px; padding: 8px 10px 6px !important; }
.ol .metric .v { font-size: 15px; }
.ol .metric .lim { font-size: 11px; line-height: 1.3; }
.ol .mgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 12px; margin: 8px 0; }
.ol .mgrid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px 10px; margin: 8px 0; }
.ol .clock { font: 600 16px/1.1 var(--sans); font-variant-numeric: tabular-nums; letter-spacing: 0; white-space: nowrap; }
.ol .clock small { font-size: 11px; color: var(--dim); font-weight: 500; }
.ol .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 6px 0; }
.ol .sec { border-top: 1px solid var(--line); margin-top: 12px; padding-top: 10px; }
.ol .sec > h3, .ol h3.sub { margin: 0 0 6px; font-size: 12.5px; letter-spacing: 0; text-transform: none; color: var(--text); font-weight: 650; }
.ol .note { color: var(--faint); font-size: 11.5px; line-height: 1.45; margin: 6px 0; }
.ol .note b { color: var(--dim); }
.ol .verdict { border-left: 3px solid var(--warn); background: var(--warn-weak); padding: 8px 10px; margin: 8px 0; color: var(--text); font-size: 12.5px; line-height: 1.5; }
.ol .verdict b { color: var(--text); }
.ol .lstat { padding: 6px 10px; margin: 8px 0; background: var(--bg2); border-left: 3px solid var(--line2); font-size: 12.5px; }
.ol .lstat.live { border-left-color: var(--ok); background: var(--ok-weak); }
.ol .tabs { position: sticky; top: 0; z-index: 4; padding: 12px 0 8px; margin-bottom: 4px; background: var(--surface); }
.ol .tabs .seg { display: grid; grid-template-columns: repeat(5, 1fr); width: 100%; }
.ol .tabs .seg button { padding: 6px 4px; }
.ol table.t { font-size: 12px; }
.ol table.t td, .ol table.t th { padding: 4px 5px; }
.ol table.t th { font-size: 11px; }
.ol table.t td.nw { white-space: nowrap; }
.ol .metric .v.long { font-size: 13px; }
.ol td.pass { color: var(--ok); font: 650 12px var(--sans); }
.ol td.fail { color: var(--bad); font: 650 12px var(--sans); }
.ol .inp { display: grid; grid-template-columns: 1fr 78px 46px; gap: 4px 6px; align-items: center; font-size: 12.5px; }
.ol .inp label { color: var(--dim); }
.ol .inp input { width: 100%; background: var(--bg2); border: 1px solid var(--line2); border-radius: 2px; padding: 3px 6px; font: 12.5px var(--sans); font-variant-numeric: tabular-nums; color: var(--text); }
.ol .inp input.ed { border-color: var(--acc); background: var(--acc-weak); }
.ol .inp .u { color: var(--faint); font: 12px var(--sans); }
.ol .kv { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; font-size: 12.5px; }
.ol .kv span:nth-child(even) { font-variant-numeric: tabular-nums; text-align: right; }
.ol .bud td:first-child { color: var(--dim); }
.ol .bud tr.tot td { border-top: 1px solid var(--line2); font-weight: 650; color: var(--text); }
.ol .legend { display: flex; gap: 10px; flex-wrap: wrap; font-size: 11.5px; color: var(--dim); margin: 4px 0; }
.ol .legend i { display: inline-block; width: 14px; height: 2px; vertical-align: middle; margin-right: 5px; }
.ol .tl { position: relative; height: 100%; }
.ol .tl canvas { width: 100%; height: 100%; display: block; cursor: pointer; }
.ol .tl .tip { position: absolute; pointer-events: none; background: var(--tip-bg); border: 1px solid var(--line2); border-radius: 2px; padding: 4px 6px; font: 11.5px/1.4 var(--sans); font-variant-numeric: tabular-nums; white-space: nowrap; display: none; z-index: 5; bottom: 100%; margin-bottom: 6px; }
.ol .pill { display: inline; font: 600 11.5px var(--sans); font-variant-numeric: tabular-nums; padding: 0; border: 0; color: var(--dim); }
.ol .pill.on { color: var(--ok); }
.ol .pill.ecl { color: var(--heat); }
.ol .hide { display: none !important; }
.ol .skyrow { display: grid; grid-template-columns: 150px 1fr; gap: 10px; align-items: center; }
.ol canvas.sky { width: 150px; height: 150px; display: block; }
.ol .psum { font-size: 11.5px; gap: 1px 6px; }
.ol .psum span:nth-child(odd) { color: var(--faint); white-space: nowrap; }
.ol .psum span:nth-child(even) { white-space: nowrap; }
.ol .hbars { margin: 4px 0; }
.ol .hgrp { color: var(--text); font-size: 12px; font-weight: 600; letter-spacing: 0; text-transform: none; margin: 12px 0 2px; }
.ol .hb { margin: 6px 0 8px; }
.ol .hh { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
.ol .hh .hl { color: var(--dim); }
.ol .hh .hv { font: 12px var(--sans); font-variant-numeric: tabular-nums; white-space: nowrap; }
.ol .ht { position: relative; height: 8px; margin-top: 3px; background: var(--bg3); }
.ol .ht i { position: absolute; left: 0; top: 0; bottom: 0; }
.ol .ht b { position: absolute; top: -3px; bottom: -3px; width: 0; border-left: 1.5px dashed var(--bad); }
.ol .ht em { position: absolute; right: 4px; top: -1px; font: 9.5px var(--sans); color: rgba(0,0,0,0.75); font-style: normal; }
.ol .seg button { font-size: 12px; }
.ol .collapse { position: absolute; top: 10px; right: 10px; z-index: 6; }
.ol .bigbtn { min-width: 62px; }
.ol .warnline { color: var(--warn); font-size: 12px; }
@media (max-width: 1500px) { .ol-left { width: 276px; } .ol-right { width: 360px; } .ol-bottom { left: 292px; right: 376px; } }
@media (max-width: 1100px) { .ol-right { width: 320px; } .ol-bottom { right: 336px; } }
/* phone and narrow tablet: the globe on top, the panels stacked below it in one scrolling column */
@media (max-width: 860px) {
  .ol { overflow-y: auto; overflow-x: hidden; }
  .ol .gl, .ol-labels { position: absolute; left: 0; right: 0; top: 0; bottom: auto; height: 52vh !important; width: 100% !important; }
  .ol .panel.ol-left, .ol .panel.ol-right, .ol .panel.ol-bottom { position: relative; left: auto; right: auto; top: auto; bottom: auto; width: auto; height: auto; margin: 0 8px 8px; overflow: visible; }
  .ol .panel.ol-left { margin-top: calc(52vh + 8px); }
  .ol .panel.ol-bottom { height: 150px; }
  .ol .mgrid3 { grid-template-columns: 1fr 1fr; }
  .ol .tabs .seg { grid-template-columns: repeat(5, auto); overflow-x: auto; }
}
`;

export async function mount(root, ctx) {
  const { THREE, ui, plot } = ctx;
  const { el, tag } = ui;
  const N = (x, d = 1) => ui.fmt.n(x, d);
  const offs = [];
  const plots = [];
  root.classList.add('ol');
  root.append(el('style', {}, CSS));

  // ------------------------------------------------------------------ data
  let tables;
  try {
    const r = await fetch(ctx.asset('data/link_tables.json'));
    if (!r.ok) throw new Error('HTTP ' + r.status);
    tables = await r.json();
  } catch (e) {
    root.append(el('div', { class: 'placeholder' }, el('div', {}, el('b', {}, 'Orbit and Link'),
      'data/link_tables.json is missing. Run: satellite/.venv/bin/python satellite/site/modules/orbit/export_link_tables.py')));
    return { unmount() {} };
  }
  if (!root.isConnected) return { unmount() {} };
  // the current design point (data.orbit.current from sim/orbit.py, and link_tables.json sso exported for the same orbit)
  const D = ctx.data, K = A.constants(tables), cur = D.orbit.current;
  const H = cur.h_km, INC = tables.sso.inclination_deg, LTAN = cur.ltan_h, T_MIN = tables.sso.period_min;
  const BSTAR = tables.sso.beta_star_deg, BSTAR_CONE = A.betaStarConeDeg(H, K);
  const ATT = (D.design.attitude || 'nadir').startsWith('slee') ? 'slee' : 'nadir';
  const PROP = D.v05 && D.v05.propulsion, OREK = D.v05 && D.v05.orbit;
  const lt = (x) => `${pad(Math.floor(x))}:${pad(Math.round((x % 1) * 60))}`;
  const stations = Object.entries(tables.stations).map(([n, [la, lo, al]]) => A.station(n, la, lo, al, K.R));
  const orb = A.makeOrbit({ hKm: H, iDeg: INC, ltanH: LTAN, epochMs: STUDY_EPOCH_MS, K });
  const comms = D.comms, link = comms.link;
  // GPU demand: the current design's year mean from the mission simulator (design.json performance); the link study's own figure
  // (link_budget.json, v0.3) is kept for the arithmetic check in the Checks tab
  const GPU_TOK = (D.design.performance && D.design.performance.tokens_day) || link.gpu_tokens_day, BPT = link.assumptions.bytes_per_token, COMP = link.assumptions.compression;
  const NEED_KBPS = link.uplink_rate_needed_to_saturate_GPU_kbps;
  const tokFromGB = (gb) => gb * 1e9 / BPT * COMP;
  const NADIR10 = A.nadirAngleDeg(10, H, K.R), LAMBDA10 = A.centralAngleDeg(10, H, K.R), LIMB = A.betaStarDeg(H, K);

  // ------------------------------------------------------------------ state
  const S = {
    ms: STUDY_EPOCH_MS + 60e3, playing: true, warp: 30, station: 'Auto', tab: 'link', follow: false, pattern: false,
    layers: { track: true, shadow: true, cones: true, footprint: true, links: true, labels: true, grid: false, night: true },
    inputs: LK.defaultInputs(tables.links), bLink: 'X-band down', bStation: 'Solapur', bEl: 20, margin: tables.margin_db, pol: tables.pol_point_loss_db, roll: tables.rolloff,
    gX: 9.0, gS: 3.0, relay: 0.4, breakMode: 'none',
  };
  const P = ctx.params();
  if (P.get('tab')) S.tab = P.get('tab');
  if (P.get('station')) S.station = P.get('station');
  if (P.get('date')) { const t = Date.parse(P.get('date') + 'T00:00:00Z'); if (!Number.isNaN(t)) S.ms = t + 60e3; }

  // ------------------------------------------------------------------ renderer and scene
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'gl';
  root.append(renderer.domElement);
  const labels = new CSS2DRenderer(); labels.domElement.className = 'ol-labels'; root.append(labels.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.002, 3000);
  camera.position.set(2.2, 2.6, 4.6);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 1.12; controls.maxDistance = 30; controls.rotateSpeed = 0.6;
  const earth = createEarth(THREE, renderer);
  scene.add(earth.group, earth.sky);
  const sunLight = new THREE.DirectionalLight(0xfff4e6, 3.2); scene.add(sunLight);
  scene.add(new THREE.AmbientLight(0x30405a, 0.45));
  let modelInfo = 'loading';
  const sc = buildScene(THREE, { scene, earth, K, hKm: H, stations, attitude: ATT, assetUrl: ctx.asset('assets/model/bcs1_deployed.glb'),
    onModel: (ok) => { modelInfo = ok ? 'cad' : 'placeholder'; } });

  // ------------------------------------------------------------------ panels
  const left = ui.panel(root, null, {}, 'ol-left');
  const right = ui.panel(root, null, {}, 'ol-right');
  const bottom = ui.panel(root, null, {}, 'ol-bottom');

  function live(label, unit, t, limit) {
    const num = el('span', {}, '...');
    const lim = limit !== undefined ? el('div', { class: 'lim' }, limit) : null;
    const v = el('div', { class: 'v' }, num, unit ? el('small', {}, unit) : null, t ? tag(t) : null);
    const box = el('div', { class: 'metric' }, el('div', { class: 'k' }, label), v, lim);
    box.set = (txt, state, limTxt) => { num.textContent = txt; v.className = 'v ' + (state || ''); if (limTxt !== undefined && lim) lim.textContent = limTxt; };
    return box;
  }
  const tcell = (txt, t) => el('span', {}, txt, t ? tag(t) : null);

  // ---------------- left: orbit, time, Sun
  const clock = el('div', { class: 'clock' });
  const playBtn = el('button', { class: 'btn bigbtn', onclick: () => { S.playing = !S.playing; syncPlay(); } });
  const syncPlay = () => { playBtn.textContent = S.playing ? 'Pause' : 'Play'; };
  const warpSeg = ui.seg([[1, '1x'], [10, '10x'], [30, '30x'], [120, '120x'], [600, '600x']], S.warp, (v) => { S.warp = +v; });
  const dateSl = ui.slider({ label: 'Date in 2028', min: 0, max: NDAYS - 1, step: 1, value: 0, fmt: (v) => `${dlabel(Y0 + v * DAY)}, day ${v + 1}`, onInput: (v) => { const tod = ((S.ms - Y0) % DAY + DAY) % DAY; S.ms = Y0 + v * DAY + tod; onJump(); } });
  const todSl = ui.slider({ label: 'Time of day, UTC', min: 0, max: 1439, step: 1, value: 0, fmt: (v) => `${pad(Math.floor(v / 60))}:${pad(v % 60)}`, onInput: (v) => { const d0 = Y0 + Math.floor((S.ms - Y0) / DAY) * DAY; S.ms = d0 + v * 60e3; onJump(); } });
  const mBeta = live('Beta angle (date)', 'deg', 'C');
  const mEcl = live('Eclipse per orbit (date)', 'min', 'C');
  const mSun = live('Spacecraft now', '', 'C');
  const mPf = live('Array power factor', '', 'C');
  const mSub = live('Sub-satellite point', '', 'C', '');
  const mVel = live('Orbital speed', '', 'C', '');
  const left1 = el('div', {},
    el('h3', {}, 'Orbit and time'),
    el('div', { class: 'row', style: { justifyContent: 'space-between' } }, clock, playBtn),
    el('div', { class: 'row' }, warpSeg, el('span', { class: 'note', style: { margin: 0 } }, 'time warp')),
    dateSl, todSl,
    el('div', { class: 'mgrid' }, mBeta, mEcl, mSun, mPf, mSub, mVel));
  const orbitFacts = el('div', { class: 'kv' },
    el('span', {}, 'Altitude, circular'), tcell(`${N(H, 0)} km`, 'A'),
    el('span', {}, 'LTAN, ascending node'), tcell(`${pad(Math.floor(LTAN))}:${pad(Math.round((LTAN % 1) * 60))}`, 'A'),
    el('span', {}, 'Inclination, J2 SSO'), tcell(`${N(INC, 3)} deg`, 'C'),
    el('span', {}, 'Period'), tcell(`${N(T_MIN, 2)} min`, 'C'),
    el('span', {}, 'Nodal rate, J2 (this view)'), tcell(`${N(A.nodalRateDegDay(H, INC, K), 5)} deg/day`, 'C'),
    el('span', {}, 'required: Sun mean motion'), tcell(`${N(K.SUN_RATE, 5)} deg/day`, 'P'),
    tables.orekit ? el('span', {}, 'Orekit numerical (8x8, Sun, Moon)') : null, tables.orekit ? tcell(`${N(tables.orekit.nodal_rate_numerical_deg_day, 5)} deg/day`, 'C') : null,
    el('span', {}, 'Eclipse threshold beta*'), tcell(`${N(BSTAR, 1)} deg`, 'C'),
    el('span', {}, 'same, conical umbra'), tcell(`${N(BSTAR_CONE, 2)} deg`, 'C'),
    el('span', {}, 'Attitude'), el('span', {}, ATT === 'slee' ? 'SLEE-V' : 'nadir', ATT === 'slee' ? tag('C') : null),
    PROP ? el('span', {}, `Thruster (${PROP.recommended.name.split(' ')[0]})`) : null, PROP ? tcell(PROP.recommended.name.split(' ').slice(1).join(' '), 'P') : null,
    OREK && OREK.runs && OREK.runs.SK13 ? el('span', {}, 'Station keeping, 5 y, nominal density') : null, OREK && OREK.runs && OREK.runs.SK13 ? tcell(`${N(OREK.runs.SK13.dv_ms, 1)} m/s`, 'C') : null,
    OREK && OREK.runs && OREK.runs.SK13HI ? el('span', {}, 'same, density x 1.5 (design)') : null, OREK && OREK.runs && OREK.runs.SK13HI ? tcell(`${N(OREK.runs.SK13HI.dv_ms, 1)} m/s`, 'C') : null,
    OREK && OREK.band_km ? el('span', {}, 'Altitude band held') : null, OREK && OREK.band_km ? tcell(`${N(OREK.band_km[0], 1)} to ${N(OREK.band_km[1], 1)} km`, 'A') : null);
  const yearBox = el('div', {});
  const eclBox = el('div', {});
  const layerBox = el('div', { class: 'grid', style: { gridTemplateColumns: '1fr 1fr', gap: '0 8px' } });
  const imgNote = el('div', { class: 'note' });
  left.append(left1,
    el('div', { class: 'sec' }, el('h3', {}, 'Orbit design'), orbitFacts,
      ATT === 'slee' ? el('div', { class: 'note' }, el('b', {}, 'Attitude and thrusting. '), 'SLEE: +y (the array) on the Sun, +z toward the Earth, the fin edge-on to both (Orekit AlignedAndConstrained, Basilisk celestialTwoBodyPoint) [C]; SLEE-V rolls with the velocity through noon and midnight instead of flipping, which the drawing here does not show. ',
        OREK ? `The thruster fires only in sunlight, in the burn attitude, where the pointing efficiency is at least ${N(OREK.e_min_sk, 1)}, with a 60 s guard at each window edge [A]; a campaign starts when the mean altitude falls below ${N(OREK.band_km[0], 1)} km and runs until it is above ${N(OREK.band_km[1], 1)} km (docs/v05-propulsion-gnc.md s3). ` : '',
        el('b', {}, 'Not analysed: '), 'the antenna pointing under SLEE-V. The link numbers below assume a nadir-pointing patch, the v0.3 attitude; under SLEE-V the +z face leaves nadir near noon and midnight, when passes at LTAN 13:00 happen.') : null,
      el('div', { class: 'note' }, 'Propagation: circular mean elements with J2 secular node and argument-of-latitude rates, checked against Orekit (Checks tab). Along-track phase is ', el('b', {}, 'assumed'), ': ascending node at 2028-09-01 00:00 UTC, the study epoch. Passes on other days are representative, not predictions.')),
    el('div', { class: 'sec' }, el('h3', {}, 'Beta and eclipse over 2028'), yearBox, eclBox,
      el('div', { class: 'note' }, `Closed forms of sim/orbit.py, noon UT each day, maintained SSO at LTAN ${lt(LTAN)}. Click a plot to set the date.`)),
    el('div', { class: 'sec' }, el('h3', {}, 'Layers'), layerBox,
      el('div', { class: 'row' }, el('button', { class: 'btn', onclick: () => setFollow(!S.follow) }, 'Follow BCS-1'), el('button', { class: 'btn', onclick: () => setFollow(false, true) }, 'Whole Earth')),
      imgNote));
  syncPlay();
  const layerDefs = [['track', 'Ground track'], ['shadow', 'Earth shadow'], ['cones', 'Station masks'], ['footprint', 'Coverage at 10 deg'], ['links', 'Link beams'], ['labels', 'Labels'], ['grid', 'Graticule'], ['night', 'City lights']];
  const layerTg = {};
  for (const [k, lab] of layerDefs) { layerTg[k] = ui.toggle(lab, S.layers[k], (v) => { S.layers[k] = v; applyLayers(); }); layerBox.append(layerTg[k]); }

  // year curves (computed here, checked against Python in the Checks tab)
  const jd2028 = A.jdFromYmd(2028, 1, 1) + 0.5;
  const yr = { x: [], b: [], e: [] };
  for (let k = 0; k < NDAYS; k++) { const b = A.betaDeg(H, LTAN, jd2028 + k, INC); yr.x.push(k + 1); yr.b.push(Math.abs(b)); yr.e.push(A.eclipseFraction(H, b, K) * T_MIN); }
  let hoverDay = null;
  const bLo = Math.max(0, Math.floor(Math.min(...yr.b) / 5) * 5 - 5), bHi = Math.min(92, Math.max(Math.ceil(Math.max(...yr.b) / 5) * 5 + 5, BSTAR + 4));
  const pBeta = plot.line(yearBox, { height: 118, xlabel: 'day of 2028', ylabel: '|beta| (deg)', xlim: [1, NDAYS], ylim: [bLo, bHi],
    series: [{ x: yr.x, y: yr.b, color: 'var(--d-orange)', label: '|beta|', unit: 'deg', width: 1.6 }],
    hlines: [{ y: BSTAR, color: 'var(--d-red)', label: `beta* ${N(BSTAR, 1)} deg: eclipses below` }],
    fmtX: (x) => `${dlabel(Y0 + (Math.round(x) - 1) * DAY)}`, fmtY: (y) => y.toFixed(2), onHover: (x) => { hoverDay = Math.round(x); } });
  const pEcl = plot.line(eclBox, { height: 104, xlabel: 'day of 2028', ylabel: 'eclipse (min)', xlim: [1, NDAYS], ylim: [0, Math.ceil(Math.max(...yr.e) / 5) * 5 + 5],
    series: [{ x: yr.x, y: yr.e, color: 'var(--d-red)', label: 'eclipse per orbit', unit: 'min', width: 1.6, fill: true }],
    fmtX: (x) => `${dlabel(Y0 + (Math.round(x) - 1) * DAY)}`, fmtY: (y) => y.toFixed(2), onHover: (x) => { hoverDay = Math.round(x); } });
  plots.push(pBeta, pEcl);
  for (const p of [pBeta, pEcl]) p.el.addEventListener('click', () => { if (hoverDay) { const tod = ((S.ms - Y0) % DAY + DAY) % DAY; S.ms = Y0 + (hoverDay - 1) * DAY + tod; onJump(); } });

  // ---------------- right: tabs
  const tabSeg = ui.seg([['link', 'Link'], ['budget', 'Budget'], ['volume', 'Volume'], ['antenna', 'Antenna'], ['checks', 'Checks']], S.tab, (v) => setTab(v));
  const tabs = { link: el('div'), budget: el('div'), volume: el('div'), antenna: el('div'), checks: el('div') };
  right.append(el('div', { class: 'tabs' }, tabSeg), ...Object.values(tabs));
  function setTab(v) {
    S.tab = v; tabSeg.set(v);
    for (const [k, e] of Object.entries(tabs)) e.classList.toggle('hide', k !== v);
    if (v === 'budget') renderBudget();
    if (v === 'volume') renderVolume();
    if (v === 'antenna') renderAntenna();
    if (v === 'checks') renderChecks();
  }

  // ================================================================== LINK tab (live)
  const stSeg = ui.seg([['Auto', 'Auto'], ...stations.map((s) => [s.name, s.name === 'Hartebeesthoek' ? 'Hartebeest.' : s.name])], S.station, (v) => { S.station = v; focusKey = ''; });
  const linkStatus = el('div', { class: 'lstat' });
  const gEl = live('Elevation', 'deg', 'C', 'mask 10 deg [A]');
  const gAz = live('Azimuth', 'deg', 'C');
  const gRange = live('Slant range', 'km', 'C');
  const gRr = live('Range rate', 'km/s', 'C');
  const gNad = live('Off-nadir', 'deg', 'C', `limb ${N(LIMB, 1)} deg`);
  const gLeft = live('Pass time left', '', 'C');
  const linkTbody = el('tbody');
  const linkTable = el('table', { class: 't' },
    el('thead', {}, el('tr', {}, [['Link'], ['Rate Mbps', 'C'], ['C/N0 dBHz', 'C'], ['Es/N0 dB', 'C'], ['Modcod', 'A'], ['Doppler kHz, Hz/s', 'C']].map(([h, t]) => el('th', {}, h, t ? tag(t) : null)))), linkTbody);
  const linkRowsEl = {};
  for (const [b, name] of BANDS) {
    const cells = Array.from({ length: 6 }, () => el('td', { class: 'num' }));
    cells[0].className = 'nw'; cells[0].append(el('span', { style: { color: COL[b] } }, name.replace('-band', '')));
    linkRowsEl[b] = cells; linkTbody.append(el('tr', {}, cells));
  }
  const stRows = el('div', { class: 'kv' });
  const passPlots = el('div');
  const agreeLine = el('div', { class: 'note' }, 'Checking passes against Orekit...');
  const skyCv = el('canvas', { class: 'sky' });
  const passSum = el('div', { class: 'kv psum' });
  function drawSky(prof, cur) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = skyCv.clientWidth, Hh = skyCv.clientHeight;
    if (!W || !Hh) return;
    if (skyCv.width !== W * dpr) { skyCv.width = W * dpr; skyCv.height = Hh * dpr; }
    const g = skyCv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hh);
    const cx = W / 2, cy = Hh / 2, R = Math.min(W, Hh) / 2 - 12;
    const P = (az, e) => { const r = (90 - Math.max(0, e)) / 90 * R, a = az * A.DEG; return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; };
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
    for (const e of [0, 30, 60]) { g.beginPath(); g.arc(cx, cy, (90 - e) / 90 * R, 0, 7); g.stroke(); }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + R * Math.sin(a), cy - R * Math.cos(a)); g.stroke(); }
    g.setLineDash([4, 3]); g.strokeStyle = 'rgba(232,112,122,0.8)'; g.beginPath(); g.arc(cx, cy, 80 / 90 * R, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#7f8893'; g.font = '10.5px ' + ui.css('--sans'); g.textAlign = 'center'; g.textBaseline = 'middle';
    [['N', 0], ['E', 90], ['S', 180], ['W', 270]].forEach(([t, az]) => { const [x, y] = P(az, -6); g.fillText(t, x, y); });
    g.fillText('60', cx + 4, cy - R / 3 + 7); g.fillText('30', cx + 4, cy - 2 * R / 3 + 7);
    if (!prof) return;
    g.strokeStyle = COL[prof.station]; g.lineWidth = 2; g.beginPath();
    let started = false;
    for (let i = 0; i < prof.az.length; i++) { if (prof.el[i] < 0) { started = false; continue; } const [x, y] = P(prof.az[i], prof.el[i]); if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y); }
    g.stroke();
    const i0 = prof.el.findIndex((e) => e >= 10);
    if (i0 >= 0) { const [x, y] = P(prof.az[i0], prof.el[i0]); g.fillStyle = COL[prof.station]; g.fillText('AOS', x + (x < cx ? -14 : 14), y); }
    if (cur && cur.el > -1) { const [x, y] = P(cur.az, cur.el); g.fillStyle = cur.el >= 10 ? '#ffffff' : '#a6aeb7'; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); }
  }
  const patternTg = ui.toggle('Apply a cos^n nadir-patch pattern to the live rates [A]', S.pattern, (v) => { S.pattern = v; focusKey = ''; });
  tabs.link.append(
    el('div', { class: 'row' }, stSeg),
    linkStatus,
    el('div', { class: 'mgrid3' }, gEl, gAz, gRange, gRr, gNad, gLeft),
    linkTable,
    el('div', { class: 'note' }, 'Rates: link_budget.rate_bps with the ITU-R attenuation exported from Python, 3 dB margin [A], availability 99.9 % S-band, 99 % X-band [A]. Doppler: minus f times range rate over c [P], f = 2.2, 8.2 and 2.05 GHz [A]. Satellite antenna gain is constant over the pass in the Python model, as here unless the pattern toggle is on.'),
    patternTg,
    el('div', { class: 'row' },
      el('button', { class: 'btn', onclick: () => jumpNext(false) }, 'Jump to next pass'),
      el('button', { class: 'btn', onclick: () => jumpNext(true) }, 'Next pass, this station')),
    el('div', { class: 'sec' }, el('h3', {}, 'All stations now'), stRows, agreeLine),
    el('div', { class: 'sec' }, el('h3', {}, 'Pass sky track and totals'), el('div', { class: 'skyrow' }, skyCv, passSum)),
    el('div', { class: 'sec' }, el('h3', {}, 'Pass profile'), el('div', { class: 'legend' },
      ...BANDS.map(([b, n]) => el('span', {}, el('i', { style: { background: COL[b] } }), n)), el('span', {}, el('i', { style: { background: COL.x, opacity: 0.5 } }), 'X with cos^n pattern [A]')), passPlots));
  const stLive = {};
  for (const st of stations) {
    const v = el('span', {}, '...');
    stRows.append(el('span', {}, el('span', { style: { color: COL[st.name] } }, '● '), st.name, ' ', el('span', { class: 'faint' }, `${N(Math.abs(st.lat), 2)} ${st.lat >= 0 ? 'N' : 'S'}, ${N(st.lon, 2)} E`), tag('A')), v);
    stLive[st.name] = v;
  }
  const pfEl = plot.line(passPlots, { height: 112, xlabel: 'minutes from AOS', ylabel: 'elev. (deg)', series: [{ x: [0, 1], y: [0, 0], color: 'var(--ink)' }], ylim: [0, 90], hlines: [{ y: 10, color: 'var(--d-red)', label: 'mask 10 deg [A]' }], fmtY: (y) => y.toFixed(1) });
  const pfRate = plot.line(passPlots, { height: 128, xlabel: 'minutes from AOS', ylabel: 'rate (Mbps)', series: [{ x: [0, 1], y: [1, 1], color: 'var(--ink)' }], logY: true, ylim: [0.5, 300], fmtY: (y) => (y === null || y === undefined) ? 'none' : y.toFixed(1), fmtTickY: (v) => String(v) });
  const pfDop = plot.line(passPlots, { height: 112, xlabel: 'minutes from AOS', ylabel: 'Doppler (kHz)', series: [{ x: [0, 1], y: [0, 0], color: 'var(--ink)' }], fmtY: (y) => y.toFixed(1) });
  plots.push(pfEl, pfRate, pfDop);

  // ================================================================== BUDGET tab
  const bLinkSeg = ui.seg(BANDS.map(([b, n]) => [n, n.replace('-band ', ' ')]), S.bLink, (v) => { S.bLink = v; renderBudget(true); });
  const bStSeg = ui.seg(stations.map((s) => [s.name, s.name === 'Hartebeesthoek' ? 'Hartebeest.' : s.name]), S.bStation, (v) => { S.bStation = v; renderBudget(); });
  const bElSl = ui.slider({ label: 'Elevation', min: 10, max: 90, step: 0.5, value: S.bEl, unit: 'deg', fmt: (v) => v.toFixed(1), onInput: (v) => { S.bEl = v; renderBudget(); } });
  const bInputs = el('div', { class: 'inp' });
  const bTable = el('div');
  const bPlotBox = el('div');
  const bRef = el('div');
  tabs.budget.append(
    el('div', { class: 'row' }, bLinkSeg), el('div', { class: 'row' }, bStSeg), bElSl,
    el('h3', { class: 'sub' }, 'Assumptions (edit to explore)'), bInputs,
    el('div', { class: 'note' }, 'Python values: satellite transmitters 2 W, the top of the 0.4 to 2 W range in research/07 s11 [S]; antenna gains, G/T, bandwidths, caps, margin, losses and roll-off are assumptions of sim/link_budget.py [A]. Availability (percent of time the attenuation is not exceeded) is fixed by the exported ITU-R tables; changing it needs a new export.'),
    el('div', { class: 'row' }, el('button', { class: 'btn', onclick: () => { S.inputs = LK.defaultInputs(tables.links); S.margin = tables.margin_db; S.pol = tables.pol_point_loss_db; S.roll = tables.rolloff; renderBudget(true); } }, 'Reset to the Python values')),
    el('div', { class: 'sec' }, el('h3', {}, 'Budget at this elevation'), bTable),
    el('div', { class: 'sec' }, el('h3', {}, 'Rate against elevation'), bPlotBox),
    el('div', { class: 'sec' }, el('h3', {}, 'JS against Python (link_budget.rate_bps)'), bRef));
  const pBud = plot.line(bPlotBox, { height: 150, xlabel: 'elevation (deg)', ylabel: 'rate (Mbps)', xlim: [10, 90], series: [{ x: [10, 90], y: [0, 0], color: 'var(--ink)' }], fmtY: (y) => (y ?? 0).toFixed(2) });
  plots.push(pBud);
  function budgetInputsUI() {
    bInputs.innerHTML = '';
    const x = S.inputs[S.bLink], def = LK.defaultInputs(tables.links)[S.bLink];
    const row = (label, key, unit, t, step, obj = x, defv = def[key], scale = 1) => {
      const inp = el('input', { type: 'number', step, value: +(obj[key] / scale).toPrecision(6) });
      const mark = () => inp.classList.toggle('ed', Math.abs(obj[key] - defv) > 1e-9);
      inp.addEventListener('input', () => { const v = parseFloat(inp.value); if (Number.isFinite(v) && v > -1e9) { obj[key] = v * scale; mark(); renderBudget(); } });
      mark();
      bInputs.append(el('label', {}, label, tag(t)), inp, el('span', { class: 'u' }, unit));
    };
    const up = x.dir === 'up';
    row(up ? 'Ground transmit power' : 'Satellite transmit power', 'ptxW', 'W', 'A', 0.1);
    row(up ? 'Ground antenna gain' : 'Satellite antenna gain', 'gtxDbi', 'dBi', 'A', 0.5);
    row('Transmit line loss', 'lossDb', 'dB', 'A', 0.1);
    if (up) { row('Satellite antenna gain', 'grxDbi', 'dBi', 'A', 0.5); row('Satellite system noise temp.', 'tsysK', 'K', 'A', 10); }
    else row('Ground station G/T', 'gtDbK', 'dB/K', 'A', 0.1);
    row('Channel bandwidth', 'bwHz', 'MHz', 'A', 0.5, x, def.bwHz, 1e6);
    row('Rate cap (radio)', 'rmax', 'Mbps', 'A', 0.5, x, def.rmax, 1e6);
    const g = { margin: S.margin, pol: S.pol, roll: S.roll };
    const gDef = { margin: tables.margin_db, pol: tables.pol_point_loss_db, roll: tables.rolloff };
    const grow = (label, key, unit, step) => {
      const inp = el('input', { type: 'number', step, value: g[key] });
      const mark = () => inp.classList.toggle('ed', Math.abs(S[key] - gDef[key]) > 1e-9);
      inp.addEventListener('input', () => { const v = parseFloat(inp.value); if (Number.isFinite(v)) { S[key] = v; mark(); renderBudget(); } });
      mark();
      bInputs.append(el('label', {}, label, tag('A')), inp, el('span', { class: 'u' }, unit));
    };
    grow('Link margin', 'margin', 'dB', 0.5); grow('Polarisation and pointing loss', 'pol', 'dB', 0.1); grow('Roll-off', 'roll', '', 0.05);
  }
  function budgetLink() { return LK.linkFromInputs(S.inputs[S.bLink]); }
  function renderBudget(rebuild) {
    if (S.tab !== 'budget') return;
    if (rebuild || !bInputs.childElementCount) budgetInputsUI();
    const x = S.inputs[S.bLink], L = budgetLink(), atm = tables.atm[S.bStation][S.bLink], e = S.bEl;
    const opts = { marginDb: S.margin, polDb: S.pol, rolloff: S.roll };
    const r = LK.evalLink(L, e, H, K.R, atm, tables.modcod, opts);
    const comp = ['gas_db', 'cloud_db', 'rain_db', 'scint_db'].map((k) => LK.interp(e, atm.els, atm[k]));
    const up = x.dir === 'up';
    const rows = [
      [up ? 'Ground transmit power' : 'Transmit power', `${N(10 * Math.log10(x.ptxW), 2)} dBW`, 'A'],
      ['Transmit antenna gain', `${N(x.gtxDbi, 2)} dBi`, 'A'],
      ['Line loss', `-${N(x.lossDb, 2)} dB`, 'A'],
      ['EIRP', `${N(L.eirp, 2)} dBW`, 'C', 'tot'],
      ['Slant range', `${N(r.slant, 1)} km`, 'C'],
      [`Free-space loss at ${N(L.f, 2)} GHz`, `-${N(r.fspl, 2)} dB`, 'C'],
      [`Atmosphere, ${N(100 - x.p, 1)} % availability`, `-${N(r.atm, 2)} dB`, 'C'],
      ['  gas / cloud / rain / scintillation, combined as gas + sqrt((cloud + rain)^2 + scint^2), ITU-R P.618', comp.map((v) => N(v, 2)).join(' / ') + ' dB', 'C'],
      ['Polarisation and pointing', `-${N(S.pol, 2)} dB`, 'A'],
      [up ? 'Satellite G/T' : 'Ground G/T', `${N(L.gt, 2)} dB/K`, up ? 'C' : 'A'],
      [`Minus Boltzmann constant (k = ${N(LK.K_DBW, 1)} dBW/K/Hz)`, `+${N(-LK.K_DBW, 1)} dB`, 'P'],
      ['C/N0', `${N(r.cn0, 2)} dBHz`, 'C', 'tot'],
      ['Symbol rate (bandwidth over 1 + roll-off)', `${N(r.rs / 1e6, 3)} Msym/s`, 'C'],
      ['Es/N0 after margin', `${N(r.esn0, 2)} dB`, 'C'],
      ['Modcod (DVB-S2 table)', r.modIdx >= 0 ? `${LK.MODCOD_NAMES[r.modIdx]}, needs ${N(tables.modcod[r.modIdx][1], 2)} dB` : 'none closes', 'A'],
      [r.modIdx >= 0 ? 'Excess over that threshold' : 'Short of the lowest modcod', `${N(r.excess, 2)} dB`, 'C'],
      ['Achievable rate', `${N(r.rate / 1e6, 2)} Mbps${r.capped ? ' (radio cap)' : ''}`, 'C', 'tot'],
    ];
    bTable.innerHTML = '';
    bTable.append(el('table', { class: 't bud' }, el('tbody', {}, rows.map(([k, v, t, cls]) => el('tr', { class: cls || '' }, el('td', {}, k), el('td', { class: 'num' }, v, tag(t)))))));
    const lim = up ? 'The uplink is limited by its channel and cap, not by power: ' : 'Power-limited until the cap: ';
    bTable.append(el('div', { class: 'note' }, r.capped ? `${lim}the modcod gives ${N(r.eff * r.rs / 1e6, 2)} Mbps but the radio caps it at ${N(L.rmax / 1e6, 1)} Mbps [A], with ${N(r.excess, 1)} dB to spare.` :
      r.modIdx < 0 ? `The link does not close at ${N(e, 1)} deg: ${N(-r.excess, 2)} dB short of the lowest modcod.` : `Rate set by the modcod; the next one needs ${r.modIdx + 1 < tables.modcod.length ? N(tables.modcod[r.modIdx + 1][1] - r.esn0, 2) + ' dB more' : 'no more (top of the table)'}.`));
    // rate vs elevation: current inputs against the Python defaults
    const els = []; for (let v = 10; v <= 90; v += 0.5) els.push(v);
    const defL = tables.links[S.bLink];
    const yNow = els.map((v) => LK.evalLink(L, v, H, K.R, atm, tables.modcod, opts).rate / 1e6);
    const yPy = els.map((v) => LK.evalLink(defL, v, H, K.R, atm, tables.modcod).rate / 1e6);
    pBud.update({ series: [{ x: els, y: yPy, color: 'var(--dim)', label: 'Python inputs', unit: 'Mbps', width: 1.4, dash: [4, 3], step: true },
      { x: els, y: yNow, color: COL[BANDS.find((b) => b[1] === S.bLink)[0]], label: 'these inputs', unit: 'Mbps', width: 2, step: true }],
      ylim: [0, Math.max(...yNow, ...yPy) * 1.12 || 1], vlines: [{ x: e }] });
    // reference comparison
    const refs = tables.reference[S.bStation][S.bLink];
    const edited = Object.keys(x).some((k) => Math.abs((x[k] ?? 0) - (LK.defaultInputs(tables.links)[S.bLink][k] ?? 0)) > 1e-9) || S.margin !== tables.margin_db || S.pol !== tables.pol_point_loss_db || S.roll !== tables.rolloff;
    const trs = refs.map((rf) => {
      const j = LK.evalLink(defL, rf.el, H, K.R, atm, tables.modcod);
      return el('tr', {}, el('td', { class: 'num' }, N(rf.el, 0)), el('td', { class: 'num' }, N(j.rate / 1e6, 3)), el('td', { class: 'num' }, N(rf.rate_bps / 1e6, 3)),
        el('td', { class: 'num' }, (j.rate - rf.rate_bps).toFixed(0)), el('td', { class: 'num' }, N(j.cn0, 3)), el('td', { class: 'num' }, N(rf.cn0_dbhz, 3)), el('td', { class: 'num' }, (j.cn0 - rf.cn0_dbhz).toFixed(4)));
    });
    bRef.innerHTML = '';
    bRef.append(el('table', { class: 't' }, el('thead', {}, el('tr', {}, ['El deg', 'JS Mbps', 'Py Mbps', 'diff bit/s', 'JS C/N0 dBHz', 'Py C/N0 dBHz', 'diff dB'].map((h) => el('th', {}, h)))), el('tbody', {}, trs)),
      el('div', { class: 'note' }, `Python inputs at ${S.bStation}, computed by link_budget.rate_bps in export_link_tables.py; the JS columns use the same inputs, not the edited ones. All values [C].${edited ? ' Inputs are edited (orange), so the budget above differs from this table by design.' : ''}`));
  }

  // ================================================================== VOLUME tab
  const volBox = el('div');
  tabs.volume.append(volBox);
  const XMAX = 300;
  // one bar row: label and value on a line, then a track with the GPU line at 100 %
  function hbar(row) {
    const fill = el('i', { style: { width: `${Math.min(XMAX, row.pct) / XMAX * 100}%`, background: row.color } });
    const val = el('span', { class: 'hv' });
    const lab = el('span', { class: 'hl' });
    const em = el('em', {}, 'beyond the axis');
    const w = el('div', { class: 'hb' }, el('div', { class: 'hh' }, lab, val), el('div', { class: 'ht' }, fill, el('b', { style: { left: `${100 / XMAX * 100}%` } }), em));
    w.set = (r) => { lab.textContent = r.label; val.innerHTML = ''; val.append(`${N(r.gtok, 2)} Gtoken/day, `, el('b', { style: { color: r.pct >= 100 ? 'var(--ok)' : 'var(--bad)' } }, `${N(r.pct, 0)} %`), tag(r.tag)); fill.style.width = `${Math.min(XMAX, r.pct) / XMAX * 100}%`; em.style.display = r.pct > XMAX ? '' : 'none'; };
    w.set(row);
    return w;
  }
  let relayBar = null;
  const relayRow = () => { const gb = S.relay * 1e6 / 8 * 86400 / 1e9, p = tokFromGB(gb) / GPU_TOK * 100; return { label: `Relay or inter-satellite link, ${N(S.relay, 2)} Mbps, 24 h`, pct: p, gtok: tokFromGB(gb) / 1e9, color: 'var(--d-purple)', tag: 'C' }; };
  const relaySl = ui.slider({ label: 'Relay rate, continuous', min: 0.1, max: 5, step: 0.05, value: S.relay, unit: 'Mbps', tagged: 'A', fmt: (v) => v.toFixed(2),
    onInput: (v) => { S.relay = v; if (relayBar) relayBar.set(relayRow()); } });
  let checkRes = null;
  const volPlots = [], antPlots = [];
  const clearPlots = (arr) => { while (arr.length) { try { arr.pop().destroy(); } catch (e) { /* gone */ } } };
  offs.push(() => { clearPlots(volPlots); clearPlots(antPlots); });
  function renderVolume() {
    if (S.tab !== 'volume') return;
    clearPlots(volPlots);
    volBox.innerHTML = '';
    if (!checkRes) { volBox.append(el('div', { class: 'note' }, 'Computing seven days of passes...')); return; }
    const v7 = checkRes.volumes, py = tables.orekit ? tables.orekit.daily_GB : {};
    const day = dayCache.get(curDay());
    const upGB = (names) => names.reduce((a, n) => a + v7[`${n} S-band up`], 0);
    const scen = [
      ['Solapur only', upGB(['Solapur']), ['Solapur']],
      ['Solapur + Svalbard', upGB(['Solapur', 'Svalbard']), ['Solapur', 'Svalbard']],
      ['+ Hartebeesthoek', upGB(['Solapur', 'Svalbard', 'Hartebeesthoek']), ['Solapur', 'Svalbard', 'Hartebeesthoek']],
    ];
    const pct = (gb) => tokFromGB(gb) / GPU_TOK * 100;
    const p0 = pct(scen[0][1]);
    const waits = scen.map((s) => gapStats(checkRes.passRes.filter((r) => s[2].includes(r.station)), 7));
    volBox.append(el('div', { class: 'verdict' },
      el('b', {}, 'For text inference the uplink, not the GPU, is the bottleneck. '),
      `With Solapur alone the S-band uplink carries ${N(p0, 0)} % of the prompts the GPU could serve (${N(GPU_TOK / 1e9, 2)} Gtoken/day [C] needs ${N(NEED_KBPS, 0)} kbps continuous [C]), so the GPU would sit idle about ${N(100 - Math.min(100, p0), 0)} % of the time for lack of work. `,
      `Adding Svalbard reaches ${N(pct(scen[1][1]), 0)} %, marginal on [A] inputs. A continuous relay of ${N(NEED_KBPS / 1000, 2)} Mbps or more removes the limit and the ${N(waits[0].maxGapH, 1)} h wait between Solapur contacts. `,
      `The downlink is not the limit: X-band to Solapur alone could return ${N(pct(v7['Solapur X-band down']) / 100, 1)} times the GPU's daily output.`));
    // scenario bars
    const barsBox = el('div', { class: 'hbars' });
    const up = (lab, gb, i) => ({ label: lab, pct: pct(gb), gtok: tokFromGB(gb) / 1e9, color: ['#5cbcb1', '#4aa69b', '#3a8f85'][i], tag: 'C' });
    barsBox.append(el('div', { class: 'hgrp' }, 'Uplink, prompts in (S-band, 2 Mbps cap [A])'));
    scen.forEach(([lab, gb], i) => barsBox.append(hbar(up(lab, gb, i))));
    relayBar = hbar(relayRow());
    barsBox.append(relayBar, relaySl);
    barsBox.append(el('div', { class: 'hgrp' }, 'Downlink, results out'));
    barsBox.append(hbar({ label: 'X-band, Solapur only', pct: pct(v7['Solapur X-band down']), gtok: tokFromGB(v7['Solapur X-band down']) / 1e9, color: COL.x, tag: 'C' }));
    barsBox.append(hbar({ label: 'S-band, Solapur only', pct: pct(v7['Solapur S-band down']), gtok: tokFromGB(v7['Solapur S-band down']) / 1e9, color: COL.s, tag: 'C' }));
    volBox.append(el('div', { class: 'sec' }, el('h3', {}, 'Tokens per day each path can carry, against the GPU'), barsBox,
      el('div', { class: 'note' }, `Red line: the GPU's ${N(GPU_TOK / 1e9, 3)} Gtoken/day, the mission simulator's year mean [C]. Text at ${N(BPT, 0)} bytes per token [A], ${N(COMP, 0)}:1 compression [A]. Axis to ${XMAX} %. Ground-station rows use this page's seven-day volumes (table below).`)));
    // waits
    volBox.append(el('div', { class: 'sec' }, el('h3', {}, 'Waiting for a contact (7 days, JS passes)'),
      el('table', { class: 't' }, el('thead', {}, el('tr', {}, ['Stations', 'Longest gap', 'Mean wait', 'Contact'].map((h) => el('th', {}, h)))),
        el('tbody', {}, scen.map(([lab], i) => el('tr', {}, el('td', {}, lab), el('td', { class: 'num' }, `${N(waits[i].maxGapH, 1)} h`, tag('C')), el('td', { class: 'num' }, `${N(waits[i].meanWaitH, 1)} h`, tag('C')), el('td', { class: 'num' }, `${N(waits[i].contactMin, 0)} min/day`, tag('C')))))),
      el('div', { class: 'note' }, 'Mean wait: average time from a random moment to the next contact, the queueing delay a prompt sees without a relay. A relay makes it zero.')));
    // per station and band
    const trs = [];
    for (const st of stations) for (const [b, name] of BANDS) {
      const k = `${st.name} ${name}`, js = v7[k], p = py[k];
      trs.push(el('tr', {}, el('td', {}, st.name === 'Hartebeesthoek' ? 'Hartebeest.' : st.name), el('td', {}, el('span', { style: { color: COL[b] } }, name.replace('-band ', ' '))),
        el('td', { class: 'num' }, N(js, 2)), el('td', { class: 'num' }, p !== undefined ? N(p, 2) : 'none'), el('td', { class: 'num' }, p !== undefined ? `${N((js - p) / p * 100, 1)} %` : 'none'),
        el('td', { class: 'num' }, day ? N(day.vol[k], 2) : '')));
    }
    volBox.append(el('div', { class: 'sec' }, el('h3', {}, 'Data per day by station and band (GB)'),
      el('table', { class: 't' }, el('thead', {}, el('tr', {}, ['Station', 'Band', 'JS 7-day', 'Python', 'Diff', dlabel(Y0 + curDay() * DAY)].map((h) => el('th', {}, h)))), el('tbody', {}, trs)),
      el('div', { class: 'note' }, 'All values [C]. JS 7-day: this page\'s passes from 2028-09-01 through rate_bps. Python: the same rate model over Orekit passes (link_budget.py for Solapur and Svalbard, export_link_tables.py for Hartebeesthoek). Last column: the selected day. Satellite antenna gain constant, as in Python; the Antenna tab shows what a fixed patch changes.')));
  }
  function gapStats(resList, days) {
    const iv = [];
    for (const r of resList) for (const p of r.passes) iv.push([p.i0 * r.stepS, p.i1 * r.stepS]);
    iv.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const x of iv) { if (merged.length && x[0] <= merged[merged.length - 1][1]) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], x[1]); else merged.push([...x]); }
    const T = days * 86400; let maxG = 0, sq = 0, cont = 0;
    for (let i = 0; i < merged.length; i++) {
      cont += merged[i][1] - merged[i][0];
      const g = (i + 1 < merged.length ? merged[i + 1][0] : merged[0][0] + T) - merged[i][1];
      maxG = Math.max(maxG, g); sq += g * g;
    }
    return { maxGapH: maxG / 3600, meanWaitH: sq / (2 * T) / 3600, contactMin: cont / 60 / days };
  }

  // ================================================================== ANTENNA tab
  const antBox = el('div');
  const antSl = ui.slider({ label: 'X-band peak gain G0', min: 3, max: 16, step: 0.5, value: S.gX, unit: 'dBi', tagged: 'A', fmt: (v) => v.toFixed(1), onInput: (v) => { S.gX = v; renderAntenna(); } });
  // ---- the antenna-pointing study (data/v05_antenna.json, docs/v05-antenna-pointing.md): switched +z and -z pairs and their data volumes
  const AN = ctx.data.v05 && ctx.data.v05.antenna;
  if (AN && AN.configurations) {
    const C = AN.configurations, bm = 'bmin', betaTxt = AN.meta && AN.meta.beta_deg ? N(AN.meta.beta_deg[bm], 1) : 'n/a';
    const ST3 = ['Solapur', 'Svalbard', 'Hartebeesthoek'];
    const pick = (re) => Object.keys(C).find((k) => re.test(k));
    const rows = [];
    const ref = AN.reference_constant_gain && AN.reference_constant_gain[bm];
    const add = (lab, sub, getter) => rows.push(el('tr', {}, el('td', {}, lab, el('span', { class: 'note', style: { display: 'block', margin: 0 } }, sub)), ...ST3.map((st) => { const v = getter(st); return el('td', { class: 'num' }, v === null || v === undefined ? 'n/a' : N(v, 2)); })));
    if (ref) for (const link of ['S-band down', 'S-band up', 'X-band down']) add('Link study, constant gain', link, (st) => ref[st] && ref[st][link] ? ref[st][link].GB_day : null);
    for (const key of [pick(/^S: S0/), pick(/^S: S1 /), pick(/^X: X0 /), pick(/^X: X1 /)].filter(Boolean)) {
      const cfg = C[key], links = key.startsWith('S') ? ['S-band down', 'S-band up'] : ['X-band down'];
      for (const link of links) add(key.replace(/^[SX]: /, ''), `${link}; ${N(cfg.mass_kg, 3)} kg, peak ${N(cfg.power_peak_W, 1)} W`, (st) => { const q = cfg.results && cfg.results[bm] && cfg.results[bm][st]; return q && q[link] ? q[link].GB_day : null; });
    }
    const x1 = C[pick(/^X: X1 /)], x1Sol = x1 && x1.results[bm].Solapur['X-band down'].GB_day, need = AN.need || {};
    const s1 = C[pick(/^S: S1 /)];
    tabs.antenna.append(el('div', { class: 'sec' }, el('h3', {}, 'Switched antenna pairs: the antenna-pointing study'),
      el('div', { class: 'note' }, 'Under SLEE-V the +z face looks at the Earth only from midnight to noon; a second antenna of each band on the -z cap (inside the MLB ring) covers the other half, and a latching switch selects one. Recommended by the study: ',
        el('b', {}, `${AN.recommended.S}; ${AN.recommended.X}`), ` [C]. Volumes from 7 days of passes at beta ${betaTxt} deg, 10 deg mask, with the antennas' real patterns [P datasheets, C].`),
      ui.tabcap(`Data per day by configuration and station (GB/day), beta ${betaTxt} deg.`, 'Every value computed ', tag('C'), '. Source: data/v05_antenna.json (sim/v05_antenna.py). The first three rows are the earlier link study with a constant gain over the pass.'),
      el('table', { class: 't' }, el('thead', {}, el('tr', {}, ['Configuration', 'Solapur', 'Svalbard', 'Hartebeest.'].map((h, i) => el('th', { class: i ? 'num' : '' }, h)))), el('tbody', {}, rows)),
      el('div', { class: 'note' }, s1 ? `S1 in beam ${N(100 * s1.results[bm].Solapur.in_beam_frac, 0)} % of Solapur pass time, no view ${N(100 * s1.results[bm].Solapur.no_view_frac, 1)} % [C]. ` : '',
        need.up_GB_day ? `Uplink need ${N(need.up_GB_day, 2)} GB/day [C]; ` : '',
        x1Sol !== undefined ? el('span', { class: x1Sol >= (need.x_requirement_GB_day_solapur || 0) ? 'ok' : 'bad' }, `X1 gives ${N(x1Sol, 2)} GB/day from Solapur against the ${N(need.x_requirement_GB_day_solapur, 0)} GB/day requirement [A]`) : '',
        AN.recommended.X_if_10GB_from_Solapur_stands ? `; if that requirement stands the study recommends ${AN.recommended.X_if_10GB_from_Solapur_stands}.` : '.')));
  }
  tabs.antenna.append(el('div', { class: 'note' }, ATT === 'slee' ? 'The pattern model below holds the antenna at nadir, as the earlier link study did; the switched pairs above are the antenna-pointing study under SLEE-V. The pattern model is ' : 'The spacecraft points nadir, so its patch antennas point at the ground directly below. The pattern model is ', el('b', {}, 'assumed [A]'),
    ': G(theta) = G0 + 10 n log10(cos theta) dBi, theta off nadir. A cos^n pattern confined to one hemisphere has directivity 2 (n + 1), so the peak gain fixes n (efficiency 1 [A]). The Python link budget instead holds the gain constant over the pass.'), antSl, antBox);
  const patAdj = (name, e) => {
    const n = name.startsWith('X') ? LK.nFromPeak(S.gX) : LK.nFromPeak(S.gS);
    return LK.patternDb(A.nadirAngleDeg(e, H, K.R), n);
  };
  function renderAntenna() {
    if (S.tab !== 'antenna') return;
    clearPlots(antPlots);
    antBox.innerHTML = '';
    const nX = LK.nFromPeak(S.gX), nS = LK.nFromPeak(S.gS);
    const dFs = 20 * Math.log10(LK.slantKm(10, H, K.R) / H);
    antBox.append(
      el('div', { class: 'mgrid' },
        ui.metric({ label: 'Off-nadir at 10 deg elevation', value: N(NADIR10, 1), unit: 'deg', tag: 'C', limit: `Earth limb at ${N(LIMB, 1)} deg [C]` }),
        ui.metric({ label: 'Coverage radius at 10 deg', value: N(LAMBDA10 * A.DEG * K.R, 0), unit: 'km', tag: 'C', limit: `central angle ${N(LAMBDA10, 2)} deg [C]` }),
        ui.metric({ label: 'Slant range, mask to zenith', value: `${N(LK.slantKm(10, H, K.R), 0)} / ${N(H, 0)}`, unit: 'km', tag: 'C' }),
        ui.metric({ label: 'Path-loss spread over a pass', value: N(dFs, 1), unit: 'dB', tag: 'C', limit: '20 log10 of the range ratio [P]' }),
        ui.metric({ label: 'Coverage area at 10 deg', value: N((1 - Math.cos(LAMBDA10 * A.DEG)) / 2 * 100, 2), unit: '% of Earth', tag: 'C' }),
        ui.metric({ label: `n for X ${N(S.gX, 1)} dBi / S ${N(S.gS, 0)} dBi`, value: `${N(nX, 2)} / ${N(nS, 2)}`, unit: '', tag: 'C', limit: 'S at 3 dBi [A] is a hemisphere (n near 0)' })));
    const gBox = el('div'), rBox = el('div');
    antBox.append(el('div', { class: 'sec' }, el('h3', {}, 'Gain against off-nadir angle'), gBox), el('div', { class: 'sec' }, el('h3', {}, 'X-band rate over a pass at Solapur'), rBox));
    const th = []; for (let t = 0; t <= 70; t += 0.5) th.push(t);
    const iso = th.map((t) => { if (t > LIMB) return null; const e = Math.acos(Math.min(1, (K.R + H) / K.R * Math.sin(t * A.DEG))) / A.DEG; return S.gX + 20 * Math.log10(LK.slantKm(e, H, K.R) / H) - dFs; });
    const pG = plot.line(gBox, { height: 150, xlabel: 'off-nadir angle (deg)', ylabel: 'gain (dBi)', xlim: [0, 70], ylim: [-15, 18],
      series: [{ x: th, y: th.map((t) => S.gX + LK.patternDb(t, nX)), color: COL.x, label: `X cos^${N(nX, 2)}`, unit: 'dBi', width: 2 },
        { x: th, y: th.map((t) => S.gS + LK.patternDb(t, nS)), color: COL.s, label: `S cos^${N(nS, 2)}`, unit: 'dBi', width: 2 },
        { x: th, y: th.map(() => S.gX), color: 'rgba(238,149,80,0.55)', label: 'X, Python (constant)', unit: 'dBi', dash: [4, 3], width: 1.3 },
        { x: th, y: iso, color: 'var(--dim)', label: 'isoflux shape, same edge gain', unit: 'dBi', dash: [2, 3], width: 1.3 }],
      vlines: [{ x: NADIR10, color: 'var(--d-red)' }, { x: LIMB, color: 'var(--faint)' }], fmtY: (y) => (y ?? 0).toFixed(1) });
    antPlots.push(pG);
    // a representative Solapur pass at the mean peak elevation: use the 7-day pass with the highest peak and the lowest one
    const atm = tables.atm.Solapur['X-band down'];
    const els = []; for (let e = 10; e <= 90; e += 0.5) els.push(e);
    const L = tables.links['X-band down'];
    const r0 = els.map((e) => LK.evalLink(L, e, H, K.R, atm, tables.modcod).rate / 1e6);
    const r1 = els.map((e) => LK.evalLink(L, e, H, K.R, atm, tables.modcod, { gainAdjDb: LK.patternDb(A.nadirAngleDeg(e, H, K.R), nX) }).rate / 1e6);
    const closeEl = els.find((e, i) => r1[i] > 0);
    const pR = plot.line(rBox, { height: 140, xlabel: 'elevation (deg)', ylabel: 'rate (Mbps)', xlim: [10, 90], ylim: [0, 165],
      series: [{ x: els, y: r0, color: 'rgba(238,149,80,0.6)', label: 'constant gain (Python)', unit: 'Mbps', dash: [4, 3], step: true },
        { x: els, y: r1, color: COL.x, label: `cos^${N(nX, 2)} patch`, unit: 'Mbps', width: 2, step: true }], fmtY: (y) => (y ?? 0).toFixed(1) });
    antPlots.push(pR);
    if (checkRes) {
      const v0 = checkRes.volumes, v1 = dailyVolumesGB(checkRes.passRes, tables, H, K.R, { gainAdj: (name, e) => patAdj(name, e) });
      const tr = (k) => el('tr', {}, el('td', {}, k.replace('Hartebeesthoek', 'Hartebeest.')), el('td', { class: 'num' }, N(v0[k], 2)), el('td', { class: 'num' }, N(v1[k], 2)), el('td', { class: 'num' }, `${N((v1[k] - v0[k]) / v0[k] * 100, 0)} %`));
      antBox.append(el('div', { class: 'sec' }, el('h3', {}, 'Daily volume with the patch pattern (GB/day, 7 days, JS)'),
        el('table', { class: 't' }, el('thead', {}, el('tr', {}, ['Link', 'Constant', 'cos^n', 'Change'].map((h) => el('th', {}, h)))),
          el('tbody', {}, ['Solapur X-band down', 'Svalbard X-band down', 'Solapur S-band down', 'Solapur S-band up'].map(tr))),
        el('div', { class: 'verdict' }, el('b', {}, 'Antenna finding [C from A]: '),
          closeEl ? `a fixed ${N(S.gX, 1)} dBi nadir patch closes the X-band link only above ${N(closeEl, 1)} deg elevation, so the low-elevation part of every pass is lost. ` : `a fixed ${N(S.gX, 1)} dBi nadir patch never closes the X-band link. `,
          `The Python study holds the gain constant, which a real antenna gives only if it is isoflux-shaped or steered. A ${N(dFs, 1)} dB rise from nadir to the 10 deg mask is what an isoflux antenna must provide. The S-band patches (3 dBi, near-hemispherical) are unaffected. `,
          `Even with the patch, X-band to Solapur returns ${N(tokFromGB(v1['Solapur X-band down']) / GPU_TOK, 1)} times the GPU's daily output, so the conclusion on the uplink does not change.`)));
    }
  }

  // ---- hardware illustrations C1 to C3 (whitepaper/figures_hw.json)
  {
    const HW = ((ctx.data.hw_figures && ctx.data.hw_figures.figures) || []).filter((f) => /fig_hw_c\d/.test(f.file));
    if (HW.length) {
      const box = el('div', { class: 'sec' }, el('h3', {}, 'Hardware of the communication chain'));
      for (const f of HW) {
        const src = ctx.asset('assets/figures/' + f.file.split('/').pop());
        box.append(el('figure', { style: { margin: '8px 0 16px' } }, el('a', { href: src, target: '_blank', rel: 'noopener' }, el('img', { src, alt: f.title, loading: 'lazy', style: { width: '100%', height: 'auto', background: '#fff' } })), ui.figcap(f.title + '.', f.caption)));
      }
      tabs.antenna.append(box);
    }
  }

  // ================================================================== CHECKS tab
  const chkBox = el('div');
  const brkSeg = ui.seg([['none', 'No break'], ['inclination', 'Inclination -1 deg'], ['eirp', 'EIRP -10 dB'], ['delta0', 'Grazing band 0']], S.breakMode, (v) => { S.breakMode = v; renderChecks(true); });
  tabs.checks.append(el('div', { class: 'note' }, 'Every reference number comes from the study\'s own Python, through data/bundle.json or data/link_tables.json. A deliberate break (the same breaks the Python scripts use) must turn checks red; otherwise a check is not a check.'),
    el('div', { class: 'row' }, el('span', { class: 'note', style: { margin: 0 } }, 'Deliberate break:'), brkSeg), chkBox);
  let chkShown = null;
  function renderChecks(force) {
    if (S.tab !== 'checks') return;
    if (!checkRes) { chkBox.innerHTML = ''; chkBox.append(el('div', { class: 'note' }, 'Running...')); return; }
    if (!force && chkShown === S.breakMode) return;
    const res = S.breakMode === 'none' ? checkRes : runChecks({ data: D, tables, K, stations, breakMode: S.breakMode });
    chkShown = S.breakMode;
    chkBox.innerHTML = '';
    const fmtv = (v, u) => {
      if (typeof v !== 'number') return String(v);
      const a = Math.abs(v);
      if (a !== 0 && (a < 1e-3 || a >= 1e6)) return v.toExponential(2);
      return v.toFixed(u === 'deg/day' ? 5 : a >= 100 ? 1 : 3);
    };
    chkBox.append(el('div', { class: res.nFail ? 'verdict' : 'lstat live' },
      res.nFail ? `${res.nFail} of ${res.rows.length} checks fail with the "${S.breakMode}" break, as they must.` : `${res.nPass} of ${res.rows.length} checks pass. Switch on a break to see them fail.`));
    let grp = '';
    const tb = el('tbody');
    for (const r of res.rows) {
      if (r.group !== grp) { grp = r.group; tb.append(el('tr', {}, el('td', { colspan: 5, style: { color: 'var(--acc)', fontWeight: 650, paddingTop: '8px' } }, grp))); }
      tb.append(el('tr', {}, el('td', {}, r.label, el('div', { class: 'faint', style: { fontSize: '10.5px' } }, `limit ${r.limit} ${r.unit === '%' && r.group === 'Volume' ? '%' : r.unit}${r.group === 'Volume' && r.unit === 'GB/day' ? ' (percent)' : ''}`)),
        el('td', { class: 'num' }, fmtv(r.js, r.unit)), el('td', { class: 'num' }, fmtv(r.py, r.unit)), el('td', { class: 'num' }, fmtv(r.diff, r.unit)), el('td', { class: r.pass ? 'pass' : 'fail' }, r.pass ? 'PASS' : 'FAIL')));
    }
    chkBox.append(el('table', { class: 't' }, el('thead', {}, el('tr', {}, ['Check (unit, limit)', 'JS', 'Python', 'Diff', ''].map((h) => el('th', {}, h)))), tb));
    // explain contact failures in the unbroken run: list the Orekit passes this page's propagator did not find (limits unchanged)
    if (S.breakMode === 'none' && tables.orekit && res.nFail) {
      const miss = [];
      for (const r of res.passRes) {
        const o = tables.orekit.passes[r.station]; if (!o) continue;
        const js = r.passes.map((p) => p.i0 * r.stepS);
        o.start_s.forEach((st, i) => { if (Math.min(...js.map((q) => Math.abs(q - st))) > 600) miss.push(`${r.station}, ${N(st / 3600, 2)} h after the epoch, ${N(o.duration_s[i], 0)} s long, peak ${N(o.peak_el_deg[i], 3)} deg`); });
      }
      if (miss.length) chkBox.append(el('div', { class: 'verdict' }, el('b', {}, `Why ${res.nFail} check${res.nFail > 1 ? 's' : ''} fail${res.nFail > 1 ? '' : 's'} without a break. `),
        `Orekit finds ${miss.length} pass${miss.length > 1 ? 'es' : ''} this page does not: ${miss.join('; ')} [C]. A pass that peaks a few hundredths of a degree above the 10 deg mask is found or missed by the J2-only mean-element propagator here against Orekit's J2 to J6 Eckstein-Hechler; the pass statistics of that station then differ. The limits were set before the run and are not changed.`));
    }
    const lr = res.linkRows;
    chkBox.append(el('div', { class: 'sec' }, el('h3', {}, 'Rates at Solapur, four elevations per link'),
      el('table', { class: 't' }, el('thead', {}, el('tr', {}, ['Link', 'El', 'JS Mbps', 'Py Mbps', 'C/N0 JS', 'C/N0 Py'].map((h) => el('th', {}, h)))),
        el('tbody', {}, lr.map((x) => el('tr', {}, el('td', {}, x.link.replace('-band ', ' ')), el('td', { class: 'num' }, N(x.el, 0)), el('td', { class: 'num' }, N(x.js / 1e6, 3)), el('td', { class: 'num' }, N(x.py / 1e6, 3)), el('td', { class: 'num' }, N(x.cn0, 3)), el('td', { class: 'num' }, N(x.cn0py, 3))))))),
      el('div', { class: 'note' }, `Units: Volume rows compare GB/day and the Diff column is in percent. Pass statistics: 7 days from 2028-09-01 00:00 UTC, 10 s sampling, 10 deg mask, the method of orbit.contacts. Orekit data generated ${tables.meta.generated} with itur ${tables.meta.itur_version}. Not checked: the Python model itself (its own checks are in docs/verification-matrix.md), the modcod table (from memory [A]), and every assumed input.`));
  }

  // ================================================================== timeline (bottom)
  const tlWrap = el('div', { class: 'tl' });
  const tlCanvas = el('canvas'); const tlTip = el('div', { class: 'tip' });
  tlWrap.append(tlCanvas, tlTip);
  bottom.append(tlWrap);
  const TL_ROWS = ['Eclipse', ...stations.map((s) => s.name)];
  let tlMap = null, tlHover = null;
  function drawTimeline() {
    const day = dayCache.get(curDay()); if (!day) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = tlWrap.clientWidth, Hh = tlWrap.clientHeight;
    if (!W || !Hh) return;
    tlCanvas.width = W * dpr; tlCanvas.height = Hh * dpr;
    const g = tlCanvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hh);
    const lw = 92, rw = 150, top = 16, rh = (Hh - top - 4) / TL_ROWS.length, pw = W - lw - rw;
    const X = (ms) => lw + (ms - day.d0) / DAY * pw;
    g.font = '10.5px ' + ui.css('--sans');
    g.textBaseline = 'middle';
    const hstep = pw < 330 ? 6 : pw < 560 ? 4 : 3;
    for (let hh = 0; hh <= 24; hh += hstep) { const x = Math.round(lw + hh / 24 * pw) + 0.5; g.strokeStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.moveTo(x, top - 2); g.lineTo(x, Hh - 2); g.stroke(); g.fillStyle = '#7f8893'; g.textAlign = 'center'; g.fillText(pw < 560 ? `${pad(hh)}h` : `${pad(hh)}:00`, x, 7); }
    g.textAlign = 'left'; g.fillStyle = '#a6aeb7'; g.fillText('UTC', 4, 7);
    TL_ROWS.forEach((name, i) => {
      const y = top + i * rh, c = name === 'Eclipse' ? COL.umbra : COL[name];
      g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(lw, y + 2, pw, rh - 4);
      g.fillStyle = c; g.textAlign = 'left'; g.fillText(name === 'Hartebeesthoek' ? 'Hartebeest.' : name, 4, y + rh / 2);
      g.textAlign = 'left'; g.fillStyle = '#a6aeb7';
      if (name === 'Eclipse') {
        for (const [a, b, s] of day.ecl) { g.fillStyle = s === 2 ? 'rgba(232,112,122,0.85)' : 'rgba(232,112,122,0.38)'; g.fillRect(X(a), y + 4, Math.max(1, X(b) - X(a)), rh - 8); }
        const um = day.ecl.filter((x) => x[2] === 2).reduce((a, x) => a + (x[1] - x[0]), 0) / 60000;
        g.fillStyle = '#a6aeb7'; g.fillText(um > 0 ? `${N(um, 0)} min umbra [C]` : 'no eclipse [C]', W - rw + 8, y + rh / 2);
      } else {
        const ps = day.passes[name];
        for (const p of ps) { const a = 0.35 + 0.65 * Math.min(1, p.peakEl / 70); g.globalAlpha = a; g.fillStyle = c; g.fillRect(X(p.aosMs), y + 3, Math.max(2, X(p.losMs) - X(p.aosMs)), rh - 6); g.globalAlpha = 1; }
        const tot = ps.reduce((a, p) => a + (p.losMs - p.aosMs), 0) / 60000;
        g.fillStyle = '#a6aeb7'; g.fillText(`${ps.length} passes, ${N(tot, 1)} min [C]`, W - rw + 8, y + rh / 2);
      }
    });
    // cursor
    const x = X(S.ms);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, top - 2); g.lineTo(x, Hh - 2); g.stroke();
    tlMap = { lw, pw, top, rh, X, W };
  }
  tlCanvas.addEventListener('mousemove', (e) => {
    const day = dayCache.get(curDay()); if (!tlMap || !day) return;
    const r = tlCanvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    const row = Math.floor((py - tlMap.top) / tlMap.rh), t = day.d0 + (px - tlMap.lw) / tlMap.pw * DAY;
    tlHover = null; let html = '';
    if (row >= 1 && row < TL_ROWS.length && px >= tlMap.lw) {
      const name = TL_ROWS[row];
      const p = day.passes[name].find((q) => t >= q.aosMs - 3 * 60e3 && t <= q.losMs + 3 * 60e3);
      if (p) { tlHover = p; html = `<span style="color:${COL[name]}">${name}</span> AOS ${hms(p.aosMs)} LOS ${hms(p.losMs)} UTC<br>${dur((p.losMs - p.aosMs) / 1000)}, max elevation ${p.peakEl.toFixed(1)} deg [C]<br>click to jump to AOS`; }
    } else if (row === 0) {
      const ec = day.ecl.find((q) => t >= q[0] && t <= q[1]);
      if (ec) html = `${ec[2] === 2 ? 'umbra' : 'penumbra'} ${hms(ec[0])} to ${hms(ec[1])} UTC, ${N((ec[1] - ec[0]) / 60000, 1)} min [C]`;
    }
    if (!html && px >= tlMap.lw && px <= tlMap.lw + tlMap.pw) html = `${hms(t)} UTC, click to set the time`;
    tlTip.innerHTML = html; tlTip.style.display = html ? 'block' : 'none';
    tlTip.style.left = Math.min(Math.max(0, px - 80), tlMap.W - 260) + 'px'; tlTip.style.top = '-4px';
  });
  tlCanvas.addEventListener('mouseleave', () => { tlTip.style.display = 'none'; tlHover = null; });
  tlCanvas.addEventListener('click', (e) => {
    const day = dayCache.get(curDay()); if (!tlMap || !day) return;
    const r = tlCanvas.getBoundingClientRect(), px = e.clientX - r.left;
    if (tlHover) { S.ms = tlHover.aosMs - 20e3; if (S.station !== 'Auto') { S.station = tlHover.station; stSeg.set(S.station); } }
    else if (px >= tlMap.lw) S.ms = day.d0 + Math.max(0, Math.min(DAY - 1000, (px - tlMap.lw) / tlMap.pw * DAY));
    onJump();
  });

  // ================================================================== day computations
  const dayCache = new Map();
  const curDay = () => Math.max(0, Math.min(NDAYS - 1, Math.floor((S.ms - Y0) / DAY)));
  function getDay(idx) {
    if (dayCache.has(idx)) return dayCache.get(idx);
    const d0 = Y0 + idx * DAY, margin = 20 * 60;
    const res = A.findPasses(orb, stations, d0 - margin * 1000, 86400 + 2 * margin, 10, 10);
    const passes = {}, vol = {};
    for (const r of res) {
      passes[r.station] = r.passes.filter((p) => p.aosMs >= d0 && p.aosMs < d0 + DAY);
      const j0 = margin / 10, j1 = j0 + 8640;
      const inDay = { ...r, el: r.el.subarray(j0, j1), n: 8640 };
      Object.assign(vol, dailyVolumesGB([inDay], tables, H, K.R));
    }
    // eclipse intervals, 20 s sampling of the conical shadow test
    const ecl = []; const rr = [0, 0, 0]; let cur = null;
    for (let t = d0; t <= d0 + DAY; t += 20e3) {
      orb.state(t, rr); const s = A.sun(A.jdFromMs(t)); const sh = A.shadowState(rr, s.u, s.rKm, K.R);
      if (sh && (!cur || cur[2] !== sh)) { if (cur) ecl.push(cur); cur = [t, t, sh]; } else if (sh && cur) cur[1] = t; else if (!sh && cur) { ecl.push(cur); cur = null; }
    }
    if (cur) ecl.push(cur);
    const jdN = A.jdFromMs(d0) + 0.5;
    const beta = A.betaDeg(H, LTAN, jdN, INC);
    const day = { idx, d0, passes, vol, ecl, beta, eclMin: A.eclipseFraction(H, beta, K) * T_MIN };
    dayCache.set(idx, day);
    if (dayCache.size > 6) dayCache.delete(dayCache.keys().next().value);
    return day;
  }
  function allPassesFrom(ms, only) {
    const out = [];
    for (let k = 0; k < 2; k++) {
      const idx = Math.floor((ms - Y0) / DAY) + k; if (idx < 0 || idx >= NDAYS) continue;
      const d = getDay(idx);
      for (const st of stations) if (!only || only === st.name) out.push(...d.passes[st.name]);
    }
    return out.sort((a, b) => a.aosMs - b.aosMs);
  }
  function jumpNext(thisStation) {
    const only = thisStation && S.station !== 'Auto' ? S.station : (thisStation ? focusStation : null);
    const p = allPassesFrom(S.ms, only).find((q) => q.aosMs > S.ms + 30e3);
    if (p) { S.ms = p.aosMs - 20e3; onJump(); }
  }
  function onJump() {
    S.ms = Math.max(Y0, Math.min(Y0 + NDAYS * DAY - 1000, S.ms));
    lastRing = -Infinity; lastTrack = -Infinity; focusKey = '';
    getDay(curDay()); syncDay(); drawTimeline();
  }
  let shownDay = -1;
  function syncDay() {
    const idx = curDay(); const day = getDay(idx);
    dateSl.set(idx);
    if (shownDay !== idx) {
      shownDay = idx;
      pBeta.cursor(idx + 1); pEcl.cursor(idx + 1);
      mBeta.set(N(day.beta, 2), Math.abs(day.beta) < BSTAR ? 'warm' : '', `eclipse when |beta| < ${N(BSTAR, 1)} deg [C]`);
      mEcl.set(N(day.eclMin, 1), day.eclMin > 0 ? 'warm' : 'ok', `of a ${N(T_MIN, 2)} min orbit; year max ${N(Math.max(...yr.e), 1)} min [C]`);
      // SLEE keeps the array normal on the Sun whenever it is lit (mission_sim arch "C": factor 1); nadir pointing with a body-fixed
      // array along the orbit normal gives sin|beta| (arch "A")
      const pf = (ATT === 'slee' ? 1 : Math.sin(Math.abs(day.beta) * A.DEG)) * (1 - day.eclMin / T_MIN);
      mPf.set(N(pf, 3), '', ATT === 'slee' ? 'sunlit fraction; SLEE holds the array on the Sun when lit [C]' : 'sin|beta| x sunlit fraction, body-fixed array along the orbit normal [C]');
      if (S.tab === 'volume') renderVolume();
    }
  }

  // ================================================================== layers, camera
  function applyLayers() {
    const L = S.layers;
    sc.track().visible = L.track; sc.ring.visible = true;
    sc.shadow.visible = L.shadow;
    for (const o of Object.values(sc.stObjs)) o.grp.visible = L.cones;
    sc.fpRing.visible = L.footprint; sc.fpCone.visible = L.footprint && !S.follow;
    sc.marker.visible = !S.follow;
    labels.domElement.style.display = L.labels ? '' : 'none';
    earth.uniforms.uGrid.value = L.grid ? 1 : 0;
    earth.uniforms.uNightOn.value = L.night ? 1 : 0;
  }
  applyLayers();
  const satPrev = new THREE.Vector3();
  function setFollow(on, reset) {
    S.follow = on; applyLayers();
    if (on) {
      const p = sc.sat.position.clone(), up = p.clone().normalize();
      const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(sc.sat.quaternion);
      camera.position.copy(p).addScaledVector(fwd, -0.22).addScaledVector(up, 0.12).add(new THREE.Vector3(0, 1, 0).applyQuaternion(sc.sat.quaternion).multiplyScalar(-0.1));
      controls.target.copy(p); satPrev.copy(p); controls.minDistance = 0.02;
    } else {
      controls.target.set(0, 0, 0); controls.minDistance = 1.12;
      if (reset) homeView();
      else if (camera.position.length() < 2.2) camera.position.setLength(4.5);
    }
  }

  // view offset: centre the globe in the area left free by the panels
  let W = 1, Hh = 1;
  function layout(w0, h0) {
    const stacked = getComputedStyle(left).position !== 'absolute';
    const w = stacked ? (renderer.domElement.clientWidth || w0) : w0, h = stacked ? (renderer.domElement.clientHeight || h0) : h0;
    W = w; Hh = h;
    renderer.setSize(w, h, false); labels.setSize(w, h);
    camera.aspect = w / h;
    const lft = stacked ? 0 : left.offsetWidth + 12, rgt = stacked ? 0 : right.offsetWidth + 12, btm = stacked ? 0 : bottom.offsetHeight + 12;
    const xc = (lft + (w - rgt)) / 2, yc = (h - btm) / 2;
    camera.setViewOffset(w, h, w / 2 - xc, h / 2 - yc, w, h);
    camera.updateProjectionMatrix();
    sc.setResolution(w, h);
    drawTimeline();
  }
  offs.push(ui.onResize(root, layout));

  // ================================================================== frame loop
  const r = [0, 0, 0], v = [0, 0, 0], re = [0, 0, 0], re2 = [0, 0, 0], r2 = [0, 0, 0], v2 = [0, 0, 0], lk = {};
  const sunDir = new THREE.Vector3();
  let lastRing = -Infinity, lastTrack = -Infinity, lastUi = 0, lastPlotCursor = 0, focusKey = '', focusStation = 'Solapur', focusPass = null, focusProfile = null;
  let fpsN = 0, fpsT = performance.now(), fps = 0, frameMsAcc = 0;
  const sunAt = (t) => A.sun(A.jdFromMs(t));
  const occl = (p) => { const c = camera.position, dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z; const a = dx * dx + dy * dy + dz * dz, b = 2 * (c.x * dx + c.y * dy + c.z * dz), cc = c.lengthSq() - 1; const disc = b * b - 4 * a * cc; if (disc <= 0) return false; const t1 = (-b - Math.sqrt(disc)) / (2 * a); return t1 > 0 && t1 < 0.995; };
  const wp = new THREE.Vector3();
  function stationLive(st, ms, rE, vE) {
    // elevation, azimuth, range and range rate of the spacecraft (ECI state rE, vE at time ms) from one station
    const jd = A.jdFromMs(ms);
    A.eciToEcef(rE, jd, re);
    const th = A.gmstRad(jd), c = Math.cos(th), s = Math.sin(th);
    const ve = [c * vE[0] + s * vE[1] + A.OMEGA_E * re[1], -s * vE[0] + c * vE[1] - A.OMEGA_E * re[0], vE[2]];
    A.look(st, re, lk);
    const dx = re[0] - st.ecef[0], dy = re[1] - st.ecef[1], dz = re[2] - st.ecef[2];
    const rr = (dx * ve[0] + dy * ve[1] + dz * ve[2]) / lk.range;
    return { el: lk.el, az: lk.az, range: lk.range, rr };
  }
  function linkAt(st, el, opts = {}) {
    const out = {};
    for (const [b, name] of BANDS) {
      const adj = (opts.pattern ?? S.pattern) ? patAdj(name, el) : 0;
      out[b] = LK.evalLink(tables.links[name], el, H, K.R, tables.atm[st][name], tables.modcod, { gainAdjDb: adj });
    }
    return out;
  }
  function buildProfile(p) {
    const t0 = p.aosMs - 30e3, t1 = p.losMs + 30e3, st = stations.find((s) => s.name === p.station);
    const xs = [], elv = [], az = [], rate = { s: [], x: [], up: [], xp: [] }, dop = { s: [], x: [], up: [] };
    const rr0 = [0, 0, 0], vv0 = [0, 0, 0], ree = [0, 0, 0], l0 = {};
    for (let t = t0; t <= t1; t += 5e3) {
      orb.state(t, rr0, vv0); const jd = A.jdFromMs(t); A.eciToEcef(rr0, jd, ree); A.look(st, ree, l0);
      const th = A.gmstRad(jd), c = Math.cos(th), s = Math.sin(th);
      const ve = [c * vv0[0] + s * vv0[1] + A.OMEGA_E * ree[1], -s * vv0[0] + c * vv0[1] - A.OMEGA_E * ree[0], vv0[2]];
      const rdot = ((ree[0] - st.ecef[0]) * ve[0] + (ree[1] - st.ecef[1]) * ve[1] + (ree[2] - st.ecef[2]) * ve[2]) / l0.range;
      xs.push((t - p.aosMs) / 60e3); elv.push(l0.el); az.push(l0.az);
      const lkc = l0.el >= 10 ? linkAt(p.station, l0.el, { pattern: false }) : null;
      const lkp = l0.el >= 10 ? linkAt(p.station, l0.el, { pattern: true }) : null;
      for (const [b] of BANDS) rate[b].push(lkc && lkc[b].rate > 0 ? lkc[b].rate / 1e6 : null);
      rate.xp.push(lkp && lkp.x.rate > 0 ? lkp.x.rate / 1e6 : null);
      for (const [b, name] of BANDS) dop[b].push(-tables.links[name].f * 1e9 * rdot / A.C_KMS / 1e3);
    }
    pfEl.update({ series: [{ x: xs, y: elv, color: COL[p.station], label: 'elevation', unit: 'deg', width: 2 }], xlim: [xs[0], xs[xs.length - 1]] });
    pfRate.update({ series: [...BANDS.map(([b, n]) => ({ x: xs, y: rate[b], color: COL[b], label: n.replace('-band ', ' '), unit: 'Mbps', width: 2, step: true })),
      { x: xs, y: rate.xp, color: 'rgba(238,149,80,0.6)', label: 'X, cos^n', unit: 'Mbps', width: 1.4, dash: [4, 3], step: true }], xlim: [xs[0], xs[xs.length - 1]] });
    const mx = Math.max(...dop.x.map(Math.abs));
    pfDop.update({ series: BANDS.map(([b, n]) => ({ x: xs, y: dop[b], color: COL[b], label: n.replace('-band ', ' '), unit: 'kHz', width: 1.8 })), xlim: [xs[0], xs[xs.length - 1]], ylim: [-mx * 1.1, mx * 1.1] });
    // per-pass summary: volume by the study's rule (rate times time above the mask), largest Doppler and Doppler rate
    const volMB = {}, maxRate = {};
    for (const [bnd] of BANDS) { volMB[bnd] = rate[bnd].reduce((a, r) => a + (r || 0) * 5, 0) / 8; maxRate[bnd] = Math.max(...dop[bnd].slice(1).map((d, i) => Math.abs(d - dop[bnd][i]) * 1e3 / 5)); }
    passSum.innerHTML = '';
    const row = (k, v, t) => { passSum.append(el('span', {}, k), el('span', {}, v, tag(t))); };
    row('Station', p.station, 'A'); row('AOS', `${hms(p.aosMs)} UTC`, 'C'); row('LOS', `${hms(p.losMs)} UTC`, 'C'); row('Duration', dur((p.losMs - p.aosMs) / 1000), 'C'); row('Max el.', `${N(p.peakEl, 1)} deg`, 'C');
    row('S down', `${N(volMB.s, 0)} MB`, 'C'); row('X down', `${N(volMB.x / 1000, 2)} GB`, 'C'); row('S up', `${N(volMB.up, 0)} MB`, 'C');
    row('Doppler S', `±${N(Math.max(...dop.s.map(Math.abs)), 1)} kHz`, 'C'); row('Doppler X', `±${N(mx, 1)} kHz`, 'C'); row('X rate max', `${N(maxRate.x, 0)} Hz/s`, 'C');
    return { station: p.station, xs, el: elv, az, maxDop: { s: Math.max(...dop.s.map(Math.abs)), x: mx, up: Math.max(...dop.up.map(Math.abs)) } };
  }

  let errN = 0;
  function frame(dt) {
    dt = Math.max(0, dt);   // the first rAF timestamp can precede the loop's start time, which would run the clock backwards
    const f0 = performance.now();
    if (S.playing) {
      S.ms += dt * 1000 * S.warp;
      if (S.ms >= Y0 + NDAYS * DAY - 1000) { S.ms = Y0 + NDAYS * DAY - 1000; S.playing = false; syncPlay(); }
    }
    const ms = S.ms, jd = A.jdFromMs(ms);
    earth.group.rotation.y = A.gmstRad(jd);
    earth.group.updateMatrixWorld();
    const su = A.sun(jd);
    sunDir.set(su.u[0], su.u[2], -su.u[1]).normalize();
    earth.sunUniform.value.copy(sunDir);
    earth.sunSprite.position.copy(sunDir).multiplyScalar(320);
    sunLight.position.copy(sunDir).multiplyScalar(10);
    orb.state(ms, r, v);
    const satP = sc.updateSat(r, v, sunDir);
    const shadowNow = A.shadowState(r, su.u, su.rKm, K.R);
    if (Math.abs(ms - lastRing) > 90e3) { sc.updateRing(orb, ms, su.u, su.rKm); lastRing = ms; }
    if (Math.abs(ms - lastTrack) > 20e3) { sc.updateTrack(orb, ms, sunAt); lastTrack = ms; }
    if (curDay() !== shownDay) { syncDay(); drawTimeline(); }

    // stations
    const st = {};
    for (const s of stations) st[s.name] = stationLive(s, ms, r, v);
    const inView = stations.filter((s) => st[s.name].el >= 10).sort((a, b) => st[b.name].el - st[a.name].el);
    const active = [];
    for (const s of inView) {
      const lkk = linkAt(s.name, st[s.name].el);
      active.push({ station: s.name, rates: { s: lkk.s.rate, x: lkk.x.rate, up: lkk.up.rate } });
    }
    sc.updateBeams(S.layers.links ? active : [], satP, camera, performance.now() / 1000);
    for (const [name, o] of Object.entries(sc.stObjs)) {
      const on = st[name].el >= 10;
      o.coneMat.opacity = on ? 0.16 : 0.06; o.ringMat.opacity = on ? 0.95 : 0.45;
    }

    // focus station and pass
    if (S.station === 'Auto') {
      if (inView.length) focusStation = inView[0].name;
      else { const nx = allPassesFrom(ms).find((p) => p.losMs > ms); if (nx) focusStation = nx.station; }
    } else focusStation = S.station;
    const fp = allPassesFrom(ms, focusStation).find((p) => p.losMs > ms);
    const key = fp ? `${fp.station}${fp.aosMs}${S.pattern}` : '';
    if (key !== focusKey) { focusKey = key; focusPass = fp; focusProfile = fp ? buildProfile(fp) : null; }

    // camera
    if (S.follow) { const d = satP.clone().sub(satPrev); camera.position.add(d); controls.target.copy(satP); satPrev.copy(satP); }
    controls.update();

    // labels: hide those behind the Earth
    if (S.layers.labels) {
      for (const o of Object.values(sc.stObjs)) { o.lobj.getWorldPosition(wp); o.lab.style.visibility = occl(wp) ? 'hidden' : 'visible'; }
      sc.satLabEl.style.visibility = occl(satP) ? 'hidden' : 'visible';
      sc.satLabEl.textContent = shadowNow === 2 ? 'BCS-1, in umbra' : shadowNow === 1 ? 'BCS-1, penumbra' : 'BCS-1';
    }
    renderer.render(scene, camera);
    if (S.layers.labels) labels.render(scene, camera);
    frameMsAcc += performance.now() - f0;

    // throttled DOM
    const now = performance.now();
    fpsN++; if (now - fpsT > 1000) { fps = fpsN * 1000 / (now - fpsT); root.dataset.fps = fps.toFixed(0); root.dataset.frameMs = (frameMsAcc / fpsN).toFixed(2); fpsN = 0; fpsT = now; frameMsAcc = 0; }
    if (now - lastUi > 120) {
      lastUi = now;
      clock.innerHTML = `${ymd(ms)} <span style="color:var(--acc)">${hms(ms)}</span> <small>UTC</small>`;
      const tod = Math.floor(((ms - Y0) % DAY) / 60e3); todSl.set(tod);
      mSun.set(shadowNow === 2 ? 'Umbra' : shadowNow === 1 ? 'Penumbra' : 'Sunlit', shadowNow === 2 ? 'bad' : shadowNow === 1 ? 'warm' : 'ok', 'conical shadow, apparent radii [C]');
      A.eciToEcef(r, jd, re2);
      const lat = Math.asin(re2[2] / Math.hypot(...re2)) / A.DEG, lon = Math.atan2(re2[1], re2[0]) / A.DEG;
      mSub.set(`${N(Math.abs(lat), 1)} ${lat >= 0 ? 'N' : 'S'}, ${N(Math.abs(lon), 1)} ${lon >= 0 ? 'E' : 'W'}`, '', 'geocentric latitude');
      mVel.set(`${N(Math.hypot(...v), 3)} km/s`, '', `at ${N(Math.hypot(...r) - K.R, 0)} km above the equatorial radius [A]`);
      // live link panel
      const fs = stations.find((s) => s.name === focusStation), g = st[focusStation];
      const inPass = g.el >= 10;
      const nadir = A.nadirAngleDeg(Math.max(-0.0, g.el), H, K.R);
      gEl.set(N(g.el, 1), inPass ? 'ok' : 'dim'); gAz.set(N(g.az, 1), inPass ? '' : 'dim'); gRange.set(N(g.range, 0), inPass ? '' : 'dim', `${N(LK.slantKm(10, H, K.R), 0)} km at the mask`);
      gRr.set(N(g.rr, 3), inPass ? '' : 'dim'); gNad.set(g.el > -2 ? N(nadir, 1) : 'none', inPass ? '' : 'dim');
      if (inPass && focusPass) gLeft.set(dur(Math.max(0, (focusPass.losMs - ms) / 1000)), 'long', `of ${dur((focusPass.losMs - focusPass.aosMs) / 1000)}, max ${N(focusPass.peakEl, 1)} deg`);
      else gLeft.set(focusPass ? 'AOS in ' + dur(Math.max(0, (focusPass.aosMs - ms) / 1000)) : 'none', 'dim long', focusPass ? `${hm(focusPass.aosMs)} UTC, max ${N(focusPass.peakEl, 1)} deg` : '');
      linkStatus.className = 'lstat' + (inView.length ? ' live' : '');
      linkStatus.innerHTML = inView.length
        ? `<b style="color:var(--cool)">In contact</b> with ${inView.map((s) => `<span style="color:${COL[s.name]}">${s.name}</span> (${st[s.name].el.toFixed(1)} deg)`).join(', ')}. Showing ${focusStation}.`
        : (() => { const nx = allPassesFrom(ms).find((p) => p.aosMs > ms); return nx ? `No station in view. Next AOS: <span style="color:${COL[nx.station]}">${nx.station}</span> at ${hms(nx.aosMs)} UTC, in ${dur((nx.aosMs - ms) / 1000)}.` : 'No station in view.'; })();
      // per-link rows (Doppler from the instantaneous range rate; rate of change by a 1 s difference)
      const lkk = linkAt(focusStation, Math.max(g.el, -90));
      orb.state(ms + 1000, r2, v2);
      const g2 = stationLive(fs, ms + 1000, r2, v2);
      for (const [b, name] of BANDS) {
        const c = linkRowsEl[b], x = lkk[b], f = tables.links[name].f * 1e9;
        const d1 = -f * g.rr / A.C_KMS, d2 = -f * g2.rr / A.C_KMS;
        const ok = inPass && x.rate > 0;
        c[1].textContent = inPass ? (x.rate > 0 ? N(x.rate / 1e6, 2) : '0') : 'none';
        c[1].className = 'num ' + (ok ? 'ok' : inPass ? 'bad' : 'faint');
        c[2].textContent = inPass ? N(x.cn0, 1) : 'none'; c[3].textContent = inPass ? N(x.esn0, 1) : 'none';
        c[4].textContent = inPass ? (x.modIdx >= 0 ? LK.MODCOD_NAMES[x.modIdx] : 'no close') : 'none';
        c[5].innerHTML = g.el > -5 ? `${N(d1 / 1e3, 2)}<br><span class="faint">${N(d2 - d1, 0)}</span>` : 'none';
        for (const k of [2, 3, 4, 5]) c[k].className = 'num' + (inPass ? '' : ' faint');
      }
      drawSky(focusProfile, g);
      for (const s of stations) {
        const q = st[s.name];
        stLive[s.name].innerHTML = q.el >= 10 ? `<span class="pill on">${q.el.toFixed(1)} deg, ${q.range.toFixed(0)} km</span>` : `<span class="faint">${q.el.toFixed(1)} deg</span>`;
      }
      imgNote.textContent = `Imagery: ${earth.status.imagery === 'gibs' ? `NASA GIBS Blue Marble 2004 and VIIRS City Lights 2012, ${earth.status.tiles} tiles` : earth.status.imagery === 'offline' ? 'offline, procedural globe with graticule only (no coastlines)' : 'loading NASA GIBS tiles, procedural globe until then'}. Spacecraft ${modelInfo === 'cad' ? 'v0.5 A1 CAD model (deployed GLB)' : modelInfo === 'placeholder' ? 'placeholder box (CAD model failed to load)' : 'loading'}, drawn about 0.045 Earth radii long (not to scale), in the ${ATT === 'slee' ? 'SLEE' : 'nadir'} attitude. Render ${fps.toFixed(0)} fps.`;
    }
    if (now - lastPlotCursor > 250) {
      lastPlotCursor = now;
      drawTimeline();
      if (focusPass && S.tab === 'link') { const x = (ms - focusPass.aosMs) / 60e3; pfEl.cursor(x); pfRate.cursor(x); pfDop.cursor(x); }
    }
  }
  // a bug in one frame must not freeze the view: report it (first three) and keep running
  const stop = ui.loop((dt) => { try { frame(dt); } catch (e) { if (errN++ < 3) console.error(e); } });

  // keyboard: space toggles play, unless typing
  const onKey = (e) => { if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); S.playing = !S.playing; syncPlay(); } };
  window.addEventListener('keydown', onKey);
  offs.push(() => window.removeEventListener('keydown', onKey));
  offs.push(ctx.on('params', (p) => { if (p.get('tab')) setTab(p.get('tab')); if (p.get('station')) { S.station = p.get('station'); stSeg.set(S.station); focusKey = ''; } }));

  // opening view: three-quarter view from the day side of the terminator, centred on the spacecraft
  function homeView() {
    const rr = [0, 0, 0]; orb.state(S.ms, rr);
    const su = A.sun(A.jdFromMs(S.ms));
    const sd = new THREE.Vector3(su.u[0], su.u[2], -su.u[1]).normalize();
    const sp = new THREE.Vector3(rr[0], rr[2], -rr[1]).normalize();
    const dir = sp.multiplyScalar(0.8).addScaledVector(sd, 0.5).add(new THREE.Vector3(0, 0.35, 0)).normalize();
    camera.position.copy(dir.multiplyScalar(7.4)); controls.target.set(0, 0, 0); controls.update();
  }
  homeView();
  // offline: no imagery, so switch the graticule on to give the procedural globe its geography
  earth.ready.then((st) => { if (st.imagery === 'offline' && root.isConnected) { S.layers.grid = true; layerTg.grid.input.checked = true; applyLayers(); } });
  // first paint, then the heavier checks (about 0.1 s)
  getDay(curDay()); syncDay(); setTab(S.tab);
  const chkTimer = setTimeout(() => {
    if (!root.isConnected) return;
    checkRes = runChecks({ data: D, tables, K, stations });
    root.dataset.checks = `${checkRes.nPass}/${checkRes.rows.length}`;
    {
      const cs = tables.orekit ? tables.orekit.passes : D.comms.contacts.stations, key = (n) => Object.keys(cs).find((k) => k.startsWith(n));
      const parts = checkRes.passRes.map((r) => { const j = A.passStats(r, 7), py = cs[key(r.station)]; return `${r.station} ${N(j.passes_per_day, 1)} vs ${N(py.passes_per_day, 1)} passes/day, mean pass ${N(j.mean_pass_s, 0)} vs ${N(py.mean_pass_s, 0)} s`; });
      agreeLine.innerHTML = '';
      agreeLine.append(el('b', {}, 'Agreement with Orekit [C]: '), `seven days from 2028-09-01, 10 deg mask, ${N(H, 0)} km, LTAN ${lt(LTAN)}, this page vs orbit.contacts in data/link_tables.json: ${parts.join('; ')}. ${checkRes.nPass} of ${checkRes.rows.length} checks pass (Checks tab).`);
    }
    if (S.tab === 'volume') renderVolume();
    if (S.tab === 'antenna') renderAntenna();
    if (S.tab === 'checks') renderChecks(true);
  }, 60);

  return {
    unmount() {
      clearTimeout(chkTimer);
      stop();
      for (const o of offs) o();
      for (const p of plots) { try { p.destroy(); } catch (e) { /* already removed */ } }
      controls.dispose();
      sc.dispose(); earth.dispose();
      renderer.dispose(); renderer.forceContextLoss();
      renderer.domElement.remove(); labels.domElement.remove();
      dayCache.clear();
    },
  };
}
