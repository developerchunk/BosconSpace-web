// BCS-1 v0.5 deployment kinematics, architecture A1 (two five-panel Z-fold wings on the +-x faces, an N_RAD-leaf radiator fin on the
// -y face; three leaves since the O6a fin, docs/xcheck-thermal.md s10.1). A JavaScript port of cad/bcs1_layout.py wing_frames and
// radiator_frames, which repeat sim/v05_deploy_model._hinges. Every constant comes from ctx.data.layout (the bcs1_layout.py constants
// saved beside the GLBs by sim/build_site_data.py --cad), the leaf count included (L.N_RAD). The hinge angles come from the MuJoCo
// keyframes (site/data/deploy_keyframes_v05b.json, case nominal of sim/v05_deploy_rad3.py), so this twin and the Deployment view play
// the same motion. CAD frame: x velocity, y orbit normal (+y Sun side), z nadir, metres, origin at the bus centre. Every hinge axis is
// parallel to z, so the pose of a body is its box centre and one angle about z. No em dash anywhere (project rule).
//
// Chain (bcs1_layout.wing_frames): wing side p (sx = +1) or m (sx = -1). Panel 1 turns about the root hinge axis at (sx X1, YR) with
// axis sign sx; panel k + 1 turns about hinge k at the origin offset (sx PP (0.5 if k = 1 else 1), -PW if k odd else +PW) in the frame
// of panel k, with axis sign -sx for odd k and +sx for even k; the box centre sits at (sx PP / 2, +PW / 2 if k odd else -PW / 2) from
// that origin (root: (0, -PW / 2)).
// Radiator (bcs1_layout.radiator_frames), p = RT + RG: leaf 1 turns about the root axis at (RX, RY1), axis +z, centre (-RW / 2, 0) from
// it. Leaf k (k = 2 .. N_RAD) turns about fold hinge rad_h(k - 1) in the frame of leaf k - 1: for even k at the -x end, origin offset
// (-RW, -p / 2 if k = 2 else -p), axis -z, centre (RW / 2, -p / 2); for odd k at the +x end, origin offset (RW, -p), axis +z, centre
// (-RW / 2, -p / 2). Every fold axis lies in the mid-gap of the two leaves it joins.

const DEG = Math.PI / 180;
export const WING_SIDES = [['p', 1], ['m', -1]];

// body and hinge names for a fin of nRad leaves (the keyframes and the layout must agree on nRad; makeA1 checks it)
export function names(nRad) {
  const BODIES = [], HINGES = [], CHAIN = {}, AXIS_BODY = {}, BODY_PART = {};
  for (const s of ['p', 'm']) {
    const ch = [];
    for (let k = 1; k <= 5; k++) {
      const hk = k === 1 ? `w${s}_root` : `w${s}_h${k - 1}`;
      BODIES.push(`w${s}_p${k}`); HINGES.push(hk); ch.push(hk);
      CHAIN[`w${s}_p${k}`] = ch.slice(); AXIS_BODY[hk] = `w${s}_p${k}`; BODY_PART[`w${s}_p${k}`] = `array_w${s}_p${k}`;
    }
  }
  const ch = [];
  for (let k = 1; k <= nRad; k++) {
    const hk = k === 1 ? 'rad_root' : `rad_h${k - 1}`;
    BODIES.push(`rad_l${k}`); HINGES.push(hk); ch.push(hk);
    CHAIN[`rad_l${k}`] = ch.slice(); AXIS_BODY[hk] = `rad_l${k}`; BODY_PART[`rad_l${k}`] = `radiator_leaf_${k}`;
  }
  return { BODIES, HINGES, CHAIN, AXIS_BODY, BODY_PART };
}

export function makeA1(THREE, L, kf) {
  const PW = L.PW, PP = L.PP;
  const nRad = L.N_RAD || 2;
  const { BODIES, HINGES, CHAIN, AXIS_BODY, BODY_PART } = names(nRad);
  const kfRad = Object.keys((kf.frames[0] || {}).bodies || {}).filter((b) => /^rad_l\d+$/.test(b)).length;
  if (kfRad && kfRad !== nRad) console.warn(`kinematics_a1: the layout has ${nRad} radiator leaves, the keyframes ${kfRad}`);
  // deliberate errors for the break twins of the checks (each must make its check fail): flipOdd reverses the axis sign of the odd
  // panel hinges (checks a1 and a2), ideal builds the end state at exactly 90 and 180 deg instead of the keyframe end angles (check b),
  // leafOffset (m) moves every radiator fold hinge along the leaf width (check a1 and modules/spacecraft/check_a1_fk.py --break)
  const brk = { flipOdd: false, ideal: false, leafOffset: 0 };

  // forward kinematics: h = hinge angles in deg (keys of HINGES) -> body poses { cx, cy, z, a (rad), ox, oy (hinge axis point) }
  function frames(h) {
    const out = {};
    for (const [side, sx] of WING_SIDES) {
      let a0 = 0, t0x = 0, t0y = 0;
      for (let k = 0; k < 5; k++) {
        let px, py, s, gx, gy, q;
        if (k === 0) { px = sx * L.X1; py = L.YR; s = sx; gx = 0; gy = -PW / 2; q = h[`w${side}_root`]; }
        else {
          const odd = k % 2 === 1;
          px = sx * PP * (k === 1 ? 0.5 : 1); py = odd ? -PW : PW; s = odd ? -sx : sx;
          if (brk.flipOdd && odd) s = -s;
          gx = sx * PP / 2; gy = odd ? PW / 2 : -PW / 2; q = h[`w${side}_h${k}`];
        }
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const t1x = t0x + c0 * px - s0 * py, t1y = t0y + s0 * px + c0 * py;
        const a1 = a0 + s * (q || 0) * DEG, c1 = Math.cos(a1), s1 = Math.sin(a1);
        out[`w${side}_p${k + 1}`] = { ox: t1x, oy: t1y, cx: t1x + c1 * gx - s1 * gy, cy: t1y + s1 * gx + c1 * gy, z: L.PZC, a: a1 };
        a0 = a1; t0x = t1x; t0y = t1y;
      }
    }
    const p = L.RT + L.RG;
    let ap = (h.rad_root || 0) * DEG, tpx = L.RX, tpy = L.RY1;
    {
      const c = Math.cos(ap), s = Math.sin(ap), gx = -L.RW / 2;
      out.rad_l1 = { ox: tpx, oy: tpy, cx: tpx + c * gx, cy: tpy + s * gx, z: L.RZC, a: ap };
    }
    for (let k = 2; k <= nRad; k++) {
      const even = k % 2 === 0;
      const px = (even ? -L.RW : L.RW) + (even ? -1 : 1) * brk.leafOffset, py = even && k === 2 ? -p / 2 : -p;
      const sgn = even ? -1 : 1, gx = even ? L.RW / 2 : -L.RW / 2, gy = -p / 2;
      const c0 = Math.cos(ap), s0 = Math.sin(ap);
      const tx = tpx + c0 * px - s0 * py, ty = tpy + s0 * px + c0 * py;
      const a = ap + sgn * (h[`rad_h${k - 1}`] || 0) * DEG, c = Math.cos(a), s = Math.sin(a);
      out[`rad_l${k}`] = { ox: tx, oy: ty, cx: tx + c * gx - s * gy, cy: ty + s * gx + c * gy, z: L.RZC, a };
      ap = a; tpx = tx; tpy = ty;
    }
    return out;
  }
  const ZERO = Object.fromEntries(HINGES.map((k) => [k, 0]));
  const F0 = frames(ZERO);
  // world pose matrix of a body (local box frame to CAD frame) and the kinematic matrix that carries its STOWED CAD geometry to pose f
  const _a = new THREE.Matrix4();
  function poseMatrix(f, out = new THREE.Matrix4()) { return out.makeRotationZ(f.a).setPosition(f.cx, f.cy, f.z); }
  const inv0 = {};
  for (const b of BODIES) inv0[b] = poseMatrix(F0[b]).invert();
  function kinMatrix(body, f, out = new THREE.Matrix4()) { return out.multiplyMatrices(poseMatrix(f, _a), inv0[body]); }

  // ------------------------------------------------------------ keyframes (linear interpolation of the hinge angles in time)
  const FR = kf.frames, T = FR.map((f) => f.t), T_END = T[T.length - 1];
  const endAngles = FR[FR.length - 1].hinge_deg;
  const IDEAL = { wp_root: L.Q_IDEAL[0], wm_root: L.Q_IDEAL[0], rad_root: L.Q_IDEAL[2] };
  for (const s of ['p', 'm']) for (let j = 1; j <= 4; j++) IDEAL[`w${s}_h${j}`] = L.Q_IDEAL[1];
  for (let j = 1; j < nRad; j++) IDEAL[`rad_h${j}`] = L.Q_IDEAL[3];
  function anglesAt(t) {
    if (t >= T_END) return brk.ideal ? Object.assign({}, IDEAL) : Object.assign({}, endAngles);
    if (t <= T[0]) { const h = {}; for (const k of HINGES) h[k] = FR[0].hinge_deg[k] * Math.max(0, t) / T[0]; return h; }
    let lo = 0, hi = T.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
    const f = (t - T[lo]) / (T[hi] - T[lo]), A = FR[lo].hinge_deg, B = FR[hi].hinge_deg, h = {};
    for (const k of HINGES) h[k] = A[k] + (B[k] - A[k]) * f;
    return h;
  }
  // events and phases from the keyframe event list
  const EV = kf.events || [];
  const evT = (re, agg = Math.max) => { const ts = EV.filter((e) => re.test(e.event)).map((e) => e.t); return ts.length ? agg(...ts) : null; };
  const release = { p: evT(/release, group p/), m: evT(/release, group m/), r: evT(/release, group r/) };
  const wingLatchFirst = evT(/latch w[pm]_/, Math.min), wingLatchLast = evT(/latch w[pm]_/), radLatchLast = evT(/latch rad_/);
  const PHASES = [
    { key: 'W', t0: 0, t1: wingLatchLast, title: 'Wings: hold-downs released, Z-fold opens, latches close' },
    { key: 'S', t0: wingLatchLast, t1: release.r, title: 'Wings latched; radiator still held' },
    { key: 'R', t0: release.r, t1: radLatchLast, title: `Radiator: hold-down released, root and ${nRad - 1} fold hinge${nRad > 2 ? 's' : ''} open and latch` },
    { key: 'E', t0: radLatchLast, t1: T_END, title: 'All hinges latched, bus in free drift to the end of the run' },
  ];
  function state(t) {
    t = Math.max(0, Math.min(T_END, t));
    const h = anglesAt(t);
    return { t, h, f: frames(h), phase: PHASES.find((p) => t >= p.t0 && t < p.t1) || PHASES[PHASES.length - 1], events: EV.filter((e) => e.t <= t + 1e-9) };
  }

  // hinge angles of one reference angle set: q = [wing root, wing panel hinges, radiator root, fold 1, fold 2, ...] in deg; a set
  // with one fold value (the two-leaf reference) uses it for every fold
  function anglesOfSet(q) {
    const h = {};
    for (const s of ['p', 'm']) { h[`w${s}_root`] = q[0]; for (let j = 1; j <= 4; j++) h[`w${s}_h${j}`] = q[1]; }
    h.rad_root = q[2];
    for (let j = 1; j < nRad; j++) h[`rad_h${j}`] = q[Math.min(2 + j, q.length - 1)];
    return h;
  }

  // ------------------------------------------------------------ check a1: this port against cad/bcs1_layout.py at tabulated angle sets
  // ref = modules/spacecraft/a1_fk_ref.json (export_a1_fk.py). Limits: 0.001 mm on every centre and hinge-axis point, 1e-6 deg on every angle.
  const wrapDeg = (d) => { d = ((d + 180) % 360 + 360) % 360 - 180; return Math.abs(d); };
  function checkPython(ref) {
    let worstMm = 0, worstDeg = 0, n = 0, where = '', missing = 0;
    for (const set of ref.sets) {
      const f = frames(anglesOfSet(set.q));
      for (const b of BODIES) {
        const r = set.bodies[b], m = f[b];
        if (!r) { missing++; continue; }
        const dc = Math.hypot(m.cx - r.centre[0], m.cy - r.centre[1], m.z - r.centre[2]) * 1000;
        const dor = Math.hypot(m.ox - r.origin[0], m.oy - r.origin[1]) * 1000;
        const da = wrapDeg(m.a / DEG - r.angle_deg);
        if (Math.max(dc, dor) > worstMm) { worstMm = Math.max(dc, dor); where = `${b} at ${set.label}`; }
        worstDeg = Math.max(worstDeg, da); n += 3;
      }
    }
    return { worst_mm: worstMm, worst_deg: worstDeg, n, sets: ref.sets.length, where, missing, lim_mm: 1e-3, lim_deg: 1e-6, ok: !missing && worstMm <= 1e-3 && worstDeg <= 1e-6 };
  }

  // ------------------------------------------------------------ check a2: this port, fed the keyframe hinge angles, against the MuJoCo body poses
  // The keyframes round positions to 1e-5 m, quaternions to 1e-5 and hinge angles to 1e-3 deg. The limit per body and frame is the
  // rounding bound: half a step of every hinge in its chain times the distance from that hinge axis to the body centre, plus the
  // position rounding (sqrt(3) x 5e-6 m); in angle, half a step per hinge plus the quaternion rounding (2 x 1e-5 rad).
  function checkKeyframes() {
    const hs = 0.5e-3 * DEG, posR = Math.sqrt(3) * 5e-6, quatR = 2e-5;
    let worstRatio = 0, worstMm = 0, worstDeg = 0, n = 0, where = '', fails = 0, missing = 0;
    for (const fr of FR) {
      const f = frames(fr.hinge_deg);
      for (const b of BODIES) {
        const p = fr.bodies[b]; if (!p) { missing++; continue; }
        const m = f[b];
        const d = Math.hypot(m.cx - p[0], m.cy - p[1], m.z - p[2]);
        const aq = 2 * Math.atan2(p[6], p[3]);
        const da = wrapDeg((m.a - aq) / DEG);
        let bound = posR;
        for (const hk of CHAIN[b]) {
          const ax = f[AXIS_BODY[hk]];
          bound += hs * Math.hypot(m.cx - ax.ox, m.cy - ax.oy);
        }
        const boundDeg = CHAIN[b].length * 0.5e-3 + quatR / DEG;
        const ratio = Math.max(d / bound, da / boundDeg);
        if (ratio > 1) fails++;
        if (ratio > worstRatio) { worstRatio = ratio; where = `${b} at t ${fr.t.toFixed(2)} s`; }
        worstMm = Math.max(worstMm, d * 1000); worstDeg = Math.max(worstDeg, da); n++;
      }
    }
    return { n, frames: FR.length, worst_mm: worstMm, worst_deg: worstDeg, worst_ratio: worstRatio, where, fails, missing, ok: fails === 0 && missing === 0 };
  }

  return {
    L, brk, nRad, BODIES, HINGES, CHAIN, AXIS_BODY, BODY_PART, frames, F0, poseMatrix, kinMatrix, anglesAt, anglesOfSet, state, PHASES, T_END, endAngles, IDEAL,
    release, wingLatchFirst, wingLatchLast, radLatchLast, events: EV, STOWED: () => state(0), DEPLOYED: () => state(T_END), checkPython, checkKeyframes,
  };
}
