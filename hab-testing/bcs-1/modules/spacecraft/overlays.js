// Engineering overlays for the BCS-1 v0.5 twin, all in the CAD frame (x velocity, y orbit normal, z nadir, metres): stowed envelope
// against the SpaceX Half plate volume, CG and principal axes with the thrust-line offset, body axes, Sun and nadir vectors, the
// star-tracker and antenna fields of view with a live intrusion check, the thruster plume cone, the MLB 15 in stay-out with the
// hinge axes, and the CAD clash result. Reference values come from data.v05.cad.a1_checks (cad/bcs1_a1_checks.py, docs/structure-study.md
// s11); the live angles are computed here from the GLB vertices in the twin's current state [C]. The field-of-view half-angles
// (20 deg star tracker, 60 deg antennas) and the 30 deg plume cone are assumptions [A]. No em dash anywhere (project rule).
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

export const FOV_ANTENNA_DEG = 60;   // [A] cad/bcs1_cad.py
export const FOV_TRACKER_DEG = 20;   // [A] cad/bcs1_a1_checks.py exclusion_assumed_deg.fov_half

// symmetric 3 x 3 eigen decomposition (Jacobi), for the principal axes of inertia [C, computed here from the data tensor]
export function eigSym3(A) {
  const a = A.map((r) => r.slice()), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) off += a[i][j] * a[i][j];
    if (off < 1e-20) break;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(a[p][q]) < 1e-30) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
    }
  }
  const out = [0, 1, 2].map((i) => ({ value: a[i][i], vec: [v[0][i], v[1][i], v[2][i]] }));
  return out.sort((x, y) => x.value - y.value);
}

export function createOverlays(THREE, twin, cad, data) {
  const group = new THREE.Group(); group.name = 'overlays (CAD frame)';
  const sets = {};
  const disposables = [];
  const A1 = (data.v05 && data.v05.cad && data.v05.cad.a1_checks) || {};
  const L = data.layout;
  const mk = (key) => { const g = new THREE.Group(); g.name = key; g.visible = false; group.add(g); sets[key] = g; return g; };
  const label = (g, html, pos, cls = '') => { const d = document.createElement('div'); d.className = 'bcs-lbl ' + cls; d.innerHTML = html; const o = new CSS2DObject(d); o.position.copy(pos); g.add(o); return o; };
  const lineMat = (color, opacity = 0.9, dashed = false) => { const m = dashed ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 0.02, gapSize: 0.014, depthTest: false }) : new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false }); disposables.push(m); return m; };
  const seg = (g, a, b, mat) => { const geo = new THREE.BufferGeometry().setFromPoints([a, b]); disposables.push(geo); const l = new THREE.Line(geo, mat); if (mat.isLineDashedMaterial) l.computeLineDistances(); l.renderOrder = 20; g.add(l); return l; };
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const tag = (t) => `<span class="tag ${t}">${t}</span>`;
  const mm = (m) => (m * 1000).toFixed(0);
  const f1 = (x, d = 1) => Number(x).toFixed(d);

  // ------------------------------------------------ stowed envelope from the CAD GLB [C] and the SpaceX Half plate volume [P]
  const env = mk('envelope');
  const all = new THREE.Box3();
  for (const v of cad.stowed.values()) all.union(v.box);
  const sAll = all.getSize(new THREE.Vector3());
  const boxEdges = (b) => {
    const c = [[b.min.x, b.min.y, b.min.z], [b.max.x, b.min.y, b.min.z], [b.max.x, b.max.y, b.min.z], [b.min.x, b.max.y, b.min.z], [b.min.x, b.min.y, b.max.z], [b.max.x, b.min.y, b.max.z], [b.max.x, b.max.y, b.max.z], [b.min.x, b.max.y, b.max.z]];
    const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    const pts = []; for (const [i, j] of E) pts.push(v3(...c[i]), v3(...c[j]));
    return new THREE.BufferGeometry().setFromPoints(pts);
  };
  const boxLines = (b, mat, g = env) => { const geo = boxEdges(b); disposables.push(geo); const h = new THREE.LineSegments(geo, mat); h.renderOrder = 20; if (mat.isLineDashedMaterial) h.computeLineDistances(); g.add(h); return h; };
  boxLines(all, lineMat('#ee9550', 0.9));
  const E = A1.envelope || {};
  // plate volume: width (y) 528.68 mm, length (x) 1168.4 mm, height 891.7 mm above the plate [P research/11]; the plate plane is the
  // interface plane less the MLB stack height (E1 height minus the leaf top). Placement on the plate is not studied: drawn centred [A].
  const PLATE = { w: 0.52868, l: 1.1684, h: 0.8917 };
  let plate = null;
  if (E.height_mm) {
    const zPlate = all.max.z - E.height_mm / 1000, cx = (all.min.x + all.max.x) / 2, cy = (all.min.y + all.max.y) / 2;
    plate = new THREE.Box3(v3(cx - PLATE.l / 2, cy - PLATE.w / 2, zPlate), v3(cx + PLATE.l / 2, cy + PLATE.w / 2, zPlate + PLATE.h));
    boxLines(plate, lineMat('#74a0d4', 0.85, true));
    label(env, `<b>SpaceX Half plate volume</b> ${f1(PLATE.l * 1000)} x ${f1(PLATE.w * 1000, 2)} x ${f1(PLATE.h * 1000)} mm ${tag('P')}<br><span class="dim">research/11; plate plane ${f1((all.min.z - zPlate) * 1000)} mm below the satellite-side ring (the rest of the MLB stack); drawn centred, placement ${tag('A')}</span>`, v3(cx, cy, plate.max.z), 'arith');
  }
  const ext = E.extreme_parts ? Object.entries(E.extreme_parts).map(([k, v]) => `${k} ${v}`).join(', ') : '';
  label(env, `<b>CAD stowed envelope</b> ${mm(sAll.x)} x ${mm(sAll.y)} x ${mm(sAll.z)} mm ${tag('C')}<br><span class="dim">from the GLB, all ${cad.stowed.size} parts; height above the plate incl. the MLB stack ${E.height_mm ? f1(E.height_mm) : 'n/a'} mm ${tag('C')}</span>` +
    (E.margin_width_mm !== undefined ? `<br>margins: width ${f1(E.margin_width_mm)} mm, length ${f1(E.margin_length_mm)} mm, height ${f1(E.margin_height_mm)} mm ${tag('C')} <span class="dim">(limit at least 0)</span>` : '') +
    (ext ? `<br><span class="dim">extremes: ${ext}</span>` : ''), v3((all.min.x + all.max.x) / 2, all.max.y, all.min.z - 0.05), 'env');
  label(env, `x ${mm(sAll.x)} mm`, v3((all.min.x + all.max.x) / 2, all.max.y, all.min.z), 'dimx');
  label(env, `y ${mm(sAll.y)} mm`, v3(all.max.x, (all.min.y + all.max.y) / 2, all.min.z), 'dimx');
  label(env, `z ${mm(sAll.z)} mm`, v3(all.max.x, all.max.y, (all.min.z + all.max.z) / 2), 'dimx');
  const envelope = { all, sAll, plate };

  // ------------------------------------------------ CG, principal axes of inertia and the thrust line (a1_checks.mass_cg, the whole launch mass of design.json) [C]
  const cgG = mk('cg');
  const mc = A1.mass_cg || {};
  const cgObj = {};
  const EXIT = v3(...(L.THRUSTER_EXIT || [0, 0, L.THRUSTER_EXIT_Z || 0])), TDIR = v3(...(L.THRUST_DIR || [0, 0, 1])).normalize();
  seg(cgG, EXIT.clone().addScaledVector(TDIR, -0.25), EXIT.clone().addScaledVector(TDIR, 0.95), lineMat('#d8b544', 0.9, true)).computeLineDistances();
  label(cgG, `thrust axis (x ${f1(EXIT.x * 1000)}, y ${f1(EXIT.y * 1000)}) mm, thrust along ${TDIR.z > 0 ? '+' : '-'}z ${tag('C')}<br><span class="dim">placed on the deployed all-mass CG (check C4, limit 1.0 mm ${tag('A')})</span>`, EXIT.clone().addScaledVector(TDIR, -0.3), 'small');
  for (const cfg of ['stowed', 'deployed']) {
    const g = new THREE.Group(); g.visible = cfg === 'stowed'; cgG.add(g); cgObj[cfg] = g;
    const m = mc[cfg]; if (!m) continue;
    const c = v3(...m.cg_m);
    const mW = new THREE.MeshBasicMaterial({ color: '#f2f2f2', depthTest: false }), mB = new THREE.MeshBasicMaterial({ color: '#111', depthTest: false }); disposables.push(mW, mB);
    for (let i = 0; i < 4; i++) { const q = new THREE.SphereGeometry(0.0225, 12, 8, i * Math.PI / 2, Math.PI / 2, 0, Math.PI); disposables.push(q); const s = new THREE.Mesh(q, i % 2 ? mB : mW); s.position.copy(c); s.renderOrder = 30; g.add(s); }
    const eig = eigSym3(m.inertia_about_cg_kgm2);
    const cols = ['#e8707a', '#5cbcb1', '#a48ad2'];
    eig.forEach((e, i) => {
      const d = v3(...e.vec).normalize(), Lx = 0.18 + 0.03 * i;
      seg(g, c.clone().addScaledVector(d, -Lx), c.clone().addScaledVector(d, Lx), lineMat(cols[i], 0.95));
      label(g, `I${i + 1} ${e.value.toFixed(2)} kg m2 ${tag('C')}`, c.clone().addScaledVector(d, Lx + 0.02), 'small');
    });
    const t = m.inertia_about_cg_kgm2, off = m.thrust_line_offset_mm, tq = m.thrust_torque_Nm_at_1p1mN;
    const h = cfg === 'stowed' && mc.compare ? mc.compare.cg_height_above_interface_m : null, hl = mc.compare ? mc.compare.cg_height_limit_m : null;
    label(g, `<b>CG ${cfg}</b> (${f1(c.x * 1000)}, ${f1(c.y * 1000)}, ${f1(c.z * 1000)}) mm ${tag('C')}<br>Ixx ${t[0][0].toFixed(2)}, Iyy ${t[1][1].toFixed(2)}, Izz ${t[2][2].toFixed(2)} kg m2 ${tag('C')}<br>` +
      (off !== undefined ? (cfg === 'deployed'
        ? `<span class="${off <= 1 ? 'ok' : 'bad'}">${f1(off, 2)} mm off the thrust axis</span> ${tag('C')} <span class="dim">limit 1.0 mm (C4) ${tag('A')}; ${f1(tq * 1e6, 2)} micro N m at 1.1 mN</span><br>`
        : `${f1(off)} mm off the thrust axis ${tag('C')} <span class="dim">(${f1(tq * 1e6, 0)} micro N m at 1.1 mN; the thruster is used only after deployment)</span><br>`) : '') +
      (h ? `CG ${f1(h * 1000, 0)} mm above the interface ${tag('C')} <span class="dim">against about ${f1(hl * 1000, 0)} mm ${tag('P')} research/07, graph +-15 mm</span><br>` : '') +
      `<span class="dim">all ${m.mass_kg.toFixed(2)} kg incl. growth; principal axes computed here</span>`, c.clone().add(v3(0, 0, -0.06)), 'cg');
    cgObj[cfg].eig = eig;
  }

  // ------------------------------------------------ body axes and velocity
  const ax = mk('axes');
  const arrow = (g, dir, len, color, txt, origin = v3(0, 0, 0)) => {
    const a = new THREE.ArrowHelper(dir.clone().normalize(), origin, len, color, 0.06, 0.03);
    a.line.material.depthTest = false; a.cone.material.depthTest = false; a.line.renderOrder = 21; a.cone.renderOrder = 21;
    disposables.push(a.line.geometry, a.line.material, a.cone.geometry, a.cone.material);
    g.add(a);
    if (txt) label(g, txt, origin.clone().addScaledVector(dir.clone().normalize(), len + 0.05), 'axis');
    return a;
  };
  arrow(ax, v3(1, 0, 0), 0.75, '#e8707a', '+x');
  arrow(ax, v3(0, 1, 0), 0.75, '#5cbcb1', '+y array normal, Sun side');
  arrow(ax, v3(0, 0, 1), 0.75, '#74a0d4', '+z nadir cap, thruster exhaust');

  // ------------------------------------------------ Sun and nadir vectors (anchored above the bus)
  const vec = mk('vectors');
  const anchor = v3(0.15, 0, -0.45);
  arrow(vec, v3(0, 0, 1), 0.55, '#7fd0ff', null, anchor);
  label(vec, 'nadir (Earth centre), plain-SLEE frame', anchor.clone().add(v3(0, 0, 0.62)), 'axis');
  const sunArrow = arrow(vec, v3(0, 1, 0), 0.55, '#d8b544', null, anchor);
  const sunLbl = label(vec, 'Sun', anchor.clone().add(v3(0, 0.6, 0)), 'axis sun');

  // ------------------------------------------------ live angle survey over the GLB vertices in the twin's current state [C]
  // Each part's stowed CAD vertices carried by its kinematic matrix (the visible shape for the parts that change shape); edges are
  // sampled at 8 points so that the nearest point of a flat panel is found also inside an edge.
  // Parts whose bounding sphere cannot beat the best angle found so far in their group are skipped.
  const _tm = new THREE.Matrix4(), _c = new THREE.Vector3();
  function survey(apex, dir, skip, groupOf) {
    const best = {}, cand = [];
    const D = 180 / Math.PI;
    for (const p of twin.parts.values()) {
      if (skip(p.id)) continue;
      let geo, km;
      if (p.swap) { const dep = p.repD.visible; geo = (dep ? cad.deployed : cad.stowed).get(p.id).geometry; km = dep && p.body ? _tm.multiplyMatrices(p.kin, p.repD.matrix).clone() : p.kin.clone(); }
      else { geo = cad.stowed.get(p.id).geometry; km = p.kin.clone(); }
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      _c.copy(geo.boundingSphere.center).applyMatrix4(km);
      const dx = _c.x - apex.x, dy = _c.y - apex.y, dz = _c.z - apex.z, r = Math.hypot(dx, dy, dz), R = geo.boundingSphere.radius;
      const a = Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dy * dir.y + dz * dir.z) / (r || 1)))) * D;
      cand.push({ p, geo, km, lb: r <= R ? 0 : a - Math.asin(R / r) * D, grp: groupOf(p.id) });
    }
    cand.sort((u, w) => u.lb - w.lb);
    const V = new Float64Array(9);
    for (const c of cand) {
      const cur = best[c.grp];
      if (cur && c.lb >= cur.ang) continue;
      let bc = cur ? Math.cos(cur.ang / D) : -2, bx = 0, by = 0, bz = 0, found = false;
      const e = c.km.elements, P = c.geo.attributes.position.array, idx = c.geo.index ? c.geo.index.array : null;
      const n = idx ? idx.length : P.length / 3;
      for (let i = 0; i + 2 < n; i += 3) {
        for (let k = 0; k < 3; k++) {
          const j = 3 * (idx ? idx[i + k] : i + k), x = P[j], y = P[j + 1], z = P[j + 2];
          V[3 * k] = e[0] * x + e[4] * y + e[8] * z + e[12]; V[3 * k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; V[3 * k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
        for (let k = 0; k < 3; k++) {
          const a0 = 3 * k, a1 = 3 * ((k + 1) % 3);
          for (let s = 0; s < 8; s++) {
            const f = s / 8, x = V[a0] + (V[a1] - V[a0]) * f, y = V[a0 + 1] + (V[a1 + 1] - V[a0 + 1]) * f, z = V[a0 + 2] + (V[a1 + 2] - V[a0 + 2]) * f;
            const dx = x - apex.x, dy = y - apex.y, dz = z - apex.z, r = Math.hypot(dx, dy, dz); if (r < 1e-6) continue;
            const cs = (dx * dir.x + dy * dir.y + dz * dir.z) / r;
            if (cs > bc) { bc = cs; bx = x; by = y; bz = z; found = true; }
          }
        }
      }
      if (found) best[c.grp] = { ang: Math.acos(Math.max(-1, Math.min(1, bc))) * D, p: new THREE.Vector3(bx, by, bz), id: c.p.id };
    }
    return best;
  }
  const groupFov = (id) => (/^array_wp/.test(id) ? '+x wing sheet' : /^array_wm/.test(id) ? '-x wing sheet' : /^mech_/.test(id) ? 'hinge hardware' : /^radiator_leaf/.test(id) ? 'radiator fin' : 'bus and equipment');

  // ------------------------------------------------ fields of view [A] and the live intrusion check [C]
  const fov = mk('fov');
  const coneMesh = (g, apex, dir, halfDeg, len, color) => {
    const r = len * Math.tan(halfDeg * Math.PI / 180);
    const geo = new THREE.ConeGeometry(r, len, 48, 1, true); geo.translate(0, -len / 2, 0); geo.rotateX(Math.PI); // apex at origin, opening along +y
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 15;
    m.position.copy(apex); m.quaternion.setFromUnitVectors(v3(0, 1, 0), dir.clone().normalize());
    const eg = new THREE.EdgesGeometry(new THREE.ConeGeometry(r, len, 12, 1, true).translate(0, -len / 2, 0).rotateX(Math.PI), 1);
    const el = new THREE.LineSegments(eg, lineMat(color, 0.35)); m.add(el);
    disposables.push(geo, mat, eg);
    g.add(m); m.raycast = () => {}; el.raycast = () => {};
    return m;
  };
  const ST = A1.star_tracker || {}, EXC = ST.exclusion_deg || {};
  const KEEP = EXC.fov_cone_half || FOV_TRACKER_DEG;
  // tracker heads from the CAD check data (aperture, boresight); a single legacy head falls back to the layout boresight
  const heads = [];
  for (const k of ['a', 'b']) { const h = ST.heads && ST.heads[k]; if (h && cad.stowed.has('star_tracker_' + k)) heads.push({ key: k, id: 'star_tracker_' + k, apex: v3(...h.aperture_m), dir: v3(...h.boresight).normalize(), ref: ST['head_' + k + '_fov'] || null }); }
  if (!heads.length && cad.stowed.has('star_tracker')) heads.push({ key: '', id: 'star_tracker', apex: cad.stowed.get('star_tracker').box.getCenter(new THREE.Vector3()), dir: v3(...(L.STAR_TRACKER_BORESIGHT || [1, 0, 0])).normalize(), ref: null });
  const hitGeo = new THREE.SphereGeometry(0.02, 16, 12); disposables.push(hitGeo);
  for (const h of heads) {
    h.cone = coneMesh(fov, h.apex, h.dir, KEEP, 1.4, '#d8b544');
    h.hitMat = new THREE.MeshBasicMaterial({ color: '#e5675c', depthTest: false }); disposables.push(h.hitMat);
    h.hit = new THREE.Mesh(hitGeo, h.hitMat); h.hit.renderOrder = 31; fov.add(h.hit);
    h.lineGeo = new THREE.BufferGeometry().setFromPoints([v3(0, 0, 0), v3(1, 0, 0)]); disposables.push(h.lineGeo);
    const ln = new THREE.Line(h.lineGeo, lineMat('#e5675c', 0.9)); ln.renderOrder = 31; fov.add(ln);
    h.lbl = label(fov, '', h.apex.clone().addScaledVector(h.dir, 1.0).add(v3(0, 0, h.dir.z >= 0 ? -0.35 : 0.35)), 'fov');
  }
  // antennas on both caps: the cone starts at the radiating face, outward
  const ants = [];
  for (const [id, cs] of cad.stowed) {
    if (!/^[sx]_band_antenna(_mz)?$/.test(id)) continue;
    const b = cs.box, up = (b.min.z + b.max.z) >= 0 ? 1 : -1;
    const apex = v3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, up > 0 ? b.max.z : b.min.z), dir = v3(0, 0, up);
    coneMesh(fov, apex, dir, FOV_ANTENNA_DEG, 0.4, '#5fb97c');
    ants.push({ id, apex, dir, up, ref: (A1.antenna_clear || {})[id] || null });
  }
  const antLbl = label(fov, '', v3(0, 0, -1.22), 'fov');
  const sv = ST.sleev_angles || {};
  let lastFov = null;
  function updateFov() {
    const out = { heads: [], antennas: [] };
    for (const h of heads) {
      const g = survey(h.apex, h.dir, (id) => /^star_tracker/.test(id), groupFov);
      const best = Object.values(g).reduce((a, b) => (b.ang < a.ang ? b : a), { ang: 999 });
      out.heads.push({ key: h.key, best, groups: g });
      const intr = best.ang < KEEP;
      if (best.p) { h.hit.position.copy(best.p); const pos = h.lineGeo.attributes.position; pos.setXYZ(0, h.apex.x, h.apex.y, h.apex.z); pos.setXYZ(1, best.p.x, best.p.y, best.p.z); pos.needsUpdate = true; h.lineGeo.computeBoundingSphere(); }
      h.hitMat.color.set(intr ? '#e5675c' : (best.ang < KEEP + 2 ? '#d8b544' : '#5fb97c'));
      h.cone.material.color.set(intr ? '#e5675c' : '#d8b544');
      h.lbl.element.innerHTML = `<b>Star tracker${h.key ? ' head ' + h.key.toUpperCase() : ''}</b> boresight (${h.dir.toArray().map((x) => x.toFixed(3)).join(', ')}), structure keep-out ${KEEP} deg ${tag('A')}<br>` +
        `nearest structure here ${best.ang.toFixed(1)} deg (${best.id}) ${tag('C')} ` + (intr ? '<span class="bad">inside the cone</span>' : '<span class="ok">clear</span>') +
        (h.ref ? `<br><span class="dim">deployed, bcs1_a1_checks.py: ${h.ref.nearest_deg.toFixed(1)} deg (${h.ref.nearest})</span>` : '');
    }
    for (const a of ants) {
      const capId = a.up > 0 ? 'bus_panel_zp_nadir' : 'bus_panel_zm_interface';
      const r = survey(a.apex, a.dir, (pid) => pid === a.id || pid === capId || pid === `mount_plate_${a.id}_standoff`, () => 'all').all;
      out.antennas.push({ id: a.id, r, ref: a.ref });
    }
    lastFov = Object.assign(out, { tracker: out.heads.length ? out.heads.reduce((x, y) => (y.best.ang < x.best.ang ? y : x)).best : null });
    const cov = ST.coverage ? Object.values(ST.coverage) : [], single = ST.single ? Object.values(ST.single).flat() : [];
    antLbl.element.innerHTML = `<b>Antennas</b>, half-angle ${FOV_ANTENNA_DEG} deg ${tag('A')}, nearest structure from the face centre ${tag('C')}<br>` +
      out.antennas.map((x) => `${x.id.replace('_antenna', '').replace('_mz', ' -z').replace(/^([sx])_band$/, '$1_band +z')}: ${x.r.ang.toFixed(1)} deg (${x.r.id}) ` + (x.r.ang < FOV_ANTENNA_DEG ? '<span class="bad">inside</span>' : '<span class="ok">clear</span>') +
        (x.ref ? ` <span class="dim">CAD check ${x.ref.min_angle_deg.toFixed(1)} deg, margin ${(x.ref.min_angle_deg - FOV_ANTENNA_DEG).toFixed(1)} deg</span>` : '')).join('<br>') +
      (cov.length ? `<br><b>Two heads together</b> see a valid star field ${f1(100 * Math.min(...cov), 0)} % of the orbit ${tag('C')} <span class="dim">(one head alone ${f1(100 * Math.min(...single), 0)} to ${f1(100 * Math.max(...single), 0)} %; Sun ${EXC.sun} deg and Earth-limb ${EXC.earth_limb} deg exclusions ${tag('P')}; head B is blocked by the stowed -x stack)</span>` : '');
    return lastFov;
  }

  // ------------------------------------------------ thruster plume cone [A] with the live nearest part [C]
  const plumeG = mk('plume');
  const exitC = EXIT.clone(), plumeDir = TDIR.clone().negate();
  const PLUME_DEG = L.PLUME_HALF_ANGLE_DEG || 30;
  coneMesh(plumeG, exitC, plumeDir, PLUME_DEG, 0.9, '#e8707a');
  const plumeLbl = label(plumeG, '', exitC.clone().addScaledVector(plumeDir, 0.85).add(v3(0.45, 0, 0)), 'fov');
  const PL = A1.plume || {};
  const PLC = (data.v05 && data.v05.placement) || {};
  let lastPlume = null;
  function updatePlume() {
    const r = survey(exitC, plumeDir, (id) => id === 'thruster_module', () => 'all').all;
    lastPlume = r;
    const w = (PLC.thrust_axis && PLC.thrust_axis.windows || []).find((x) => Math.abs(x.beta - 9.59) < 0.05) || (PLC.thrust_axis && PLC.thrust_axis.windows || [])[0];
    plumeLbl.element.innerHTML = `<b>Thruster plume</b> cone from the exit plane along ${plumeDir.z < 0 ? '-z' : '+z'}, half-angle ${PLUME_DEG} deg ${tag('A')}<br>nearest part here ${r.ang.toFixed(1)} deg from the exhaust axis (${r.id}) ${tag('C')}<br>` +
      (PL.stowed ? `<span class="dim">bcs1_a1_checks.py: ${PL.stowed.min_angle_deg.toFixed(1)} deg stowed, ${PL.deployed.min_angle_deg.toFixed(1)} deg deployed (${PL.deployed.part}); limit: no part within ${PLUME_DEG} deg</span><br>` : '') +
      (w ? `Firing: thrust along +z in the SLEE-V noon segment, no roll; at beta ${f1(w.beta, 1)} deg ${w.n} windows a day of ${f1(w.mean_len_s, 0)} s mean, duty ${f1(100 * w.duty, 1)} % ${tag('C')} <span class="dim">(data/v05_placement.json)</span>` : '');
    return r;
  }

  // ------------------------------------------------ MLB 15 in stay-out zone [P diameter, A shape] and the hinge axes
  const ring = mk('ring');
  const SO = A1.stay_out || {};
  {
    const r = (SO.stay_out_diameter_mm || 432.308) / 2000, hz = 0.0533;   // stack height 53.3 mm (structure study s11.1, MLB manual [P])
    if (SO.clear_opening_diameter_mm) {
      const ri = SO.clear_opening_diameter_mm / 2000;
      const eg2 = new THREE.EdgesGeometry(new THREE.CylinderGeometry(ri, ri, hz, 36, 1, true).rotateX(Math.PI / 2).translate(0, 0, L.ZI - hz / 2));
      ring.add(new THREE.LineSegments(eg2, lineMat('#5fb97c', 0.8))); disposables.push(eg2);
      const bm = SO.below_plane_margin_mm ? Object.entries(SO.below_plane_margin_mm).map(([k, v]) => `${k} ${f1(v)} mm`).join(', ') : '';
      label(ring, `<b>Clear opening</b> ${f1(SO.clear_opening_diameter_mm)} mm ${tag('P')}: parts may stand below the interface plane inside it<br><span class="dim">margins ${tag('C')}: ${bm}</span>`, v3(-ri, 0, L.ZI - 0.11), 'small');
    }
    const geo = new THREE.CylinderGeometry(r, r, hz, 72, 1, true); geo.rotateX(Math.PI / 2); geo.translate(0, 0, L.ZI - hz / 2);
    const mat = new THREE.MeshBasicMaterial({ color: '#ff9f6b', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(geo, mat); m.raycast = () => {}; ring.add(m);
    const eg = new THREE.EdgesGeometry(new THREE.CylinderGeometry(r, r, hz, 36, 1, true).rotateX(Math.PI / 2).translate(0, 0, L.ZI - hz / 2));
    ring.add(new THREE.LineSegments(eg, lineMat('#ff9f6b', 0.7)));
    disposables.push(geo, mat, eg);
    const by = SO.by_group_mm ? Object.entries(SO.by_group_mm).map(([k, v]) => `${k} ${f1(v)} mm`).join(', ') : '';
    label(ring, `<b>MLB 15 in stay-out</b>, diameter ${f1(r * 2000)} mm ${tag('P')} below the interface plane, shape ${tag('A')}<br>closest ${SO.closest_part || 'n/a'} at ${SO.closest_mm !== undefined ? f1(SO.closest_mm) : 'n/a'} mm ${tag('C')} <span class="dim">(limit at least 0 mm)</span>` + (by ? `<br><span class="dim">${by}</span>` : ''), v3(r, 0, L.ZI - 0.07), 'small');
    // hinge axes, all parallel to z: wing roots at (+-X1, YR), radiator root at (RX, RY1)
    const zl = L.PZ0 !== undefined ? [L.PZ0 - 0.04, L.PZ0 + L.PH + 0.04] : [-0.34, 0.4];
    for (const [x, y, t] of [[L.X1, L.YR, '+x wing root hinge'], [-L.X1, L.YR, '-x wing root hinge'], [L.RX, L.RY1, 'radiator root hinge']]) {
      seg(ring, v3(x, y, zl[0]), v3(x, y, zl[1]), lineMat('#ff7ad9', 0.9, true)).computeLineDistances();
      label(ring, `${t} (x ${f1(x * 1000)}, y ${f1(y * 1000)}) mm`, v3(x, y, zl[1] + 0.03), 'small');
    }
  }

  // ------------------------------------------------ CAD clashes: the boolean check of cad/bcs1_clash.py [C]
  const clashG = mk('clash');
  const clashes = twin.clashes();
  const cl = (data.v05 && data.v05.clash) || {};
  for (const c of clashes) {
    const A = cad.stowed.get(c.a).box, B = cad.stowed.get(c.b).box;
    const I = A.clone().intersect(B);
    boxLines(I, lineMat('#e5675c', 1), clashG);
    label(clashG, `${c.a} into ${c.b} ${tag('C')}`, I.getCenter(new THREE.Vector3()), 'small bad');
  }
  label(clashG, `<b>CAD interference</b> (boolean common, cad/bcs1_clash.py) ${tag('C')}<br>stowed ${cl.stowed ? cl.stowed.clashes.length : 'n/a'} clashes in ${cl.stowed ? cl.stowed.n_candidate_pairs : 'n/a'} pairs; deployed ${cl.deployed ? cl.deployed.clashes.length : 'n/a'} in ${cl.deployed ? cl.deployed.n_candidate_pairs : 'n/a'}<br><span class="dim">tolerance 1 mm3 or 0.1 mm; the deployment path between the two states is not swept in the CAD</span>`, v3(all.max.x, all.min.y, all.max.z), 'small');

  // CSS2DRenderer looks only at a label's own `visible`, so propagate the visibility of its parents
  function refreshLabels() {
    group.traverse((o) => {
      if (!o.isCSS2DObject) return;
      let v = true, q = o.parent; while (q) { if (!q.visible) { v = false; break; } q = q.parent; }
      o.visible = v;
    });
  }
  refreshLabels();
  return {
    group, sets, envelope, clashes, cgObj, refreshLabels,
    setVisible(key, on) { if (sets[key]) sets[key].visible = on; refreshLabels(); },
    setConfig(deployedFrac) { if (cgObj.stowed) cgObj.stowed.visible = deployedFrac < 0.5; if (cgObj.deployed) cgObj.deployed.visible = deployedFrac >= 0.5; refreshLabels(); },
    setSun(dirCad, lit) {
      sunArrow.setDirection(dirCad.clone().normalize());
      sunLbl.position.copy(anchor).addScaledVector(dirCad.clone().normalize(), 0.62);
      sunLbl.element.innerHTML = `Sun ${lit > 0.5 ? '' : '(eclipsed)'} `;
      sunArrow.setColor(lit > 0.5 ? '#d8b544' : '#5f6b7e');
    },
    updateFov, updatePlume, get lastFov() { return lastFov; }, get lastPlume() { return lastPlume; },
    dispose() {
      group.traverse((o) => { if (o.isCSS2DObject) o.element.remove(); });
      for (const d of disposables) d.dispose && d.dispose();
      group.removeFromParent();
    },
  };
}
