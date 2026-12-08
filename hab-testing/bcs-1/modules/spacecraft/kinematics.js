// BCS-1 deployment kinematics: a JavaScript port of cad/bcs1_fold.py (zfold_panels, stack_flip_polygons) and of the
// deployed positions in cad/bcs1_layout.py (array_panel_centres, radiator_leaf_centres). Every constant comes from
// ctx.data.layout (the same bcs1_layout.py constants the CAD and the fold check use). CAD frame: x velocity,
// y orbit normal (+y Sun side), z nadir, metres, origin at the bus centre. No em dash anywhere (project rule).
//
// Fold model (docs/structure-study.md section 9):
//   Row A = the +y stack. Boom A lifts the stack by the stroke dY = DEP_Y - y1, then the Z-fold opens: hinge j (between panels j and j+1,
//   axis parallel to z) sits at the -x edge for odd j and the +x edge for even j, shifted by half the stacking pitch from the panel mid-plane;
//   hinges alternate in sense and all open by the same fold angle beta (0 stowed, 180 deg flat). The chain unfolds along UNFOLD (-x).
//   Row B = the -y stack. It is carried around the interface (zenith) end: rotation phi (0 to 180 deg) about the x-parallel axis through
//   (y = 0, z = ZI), then the carry arm pushes it out by dY and it unfolds exactly like row A.
//   The deployed sheet is shifted down by DEP_DZ (6 mm) so its top edge is the nadir cap plane; the shift is applied with the stroke.
// Radiator: bcs1_fold.py does not model it. The path used here (both leaves out along +x on the arms, leaf B slides +z by one leaf length,
// then steps into the plane of leaf A) is an assumption [A]; only its end points are the CAD positions.

const DEG = Math.PI / 180;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

export function makeKinematics(THREE, L) {
  const T = L.T_ARR, P = L.ARR_PITCH, W = L.ARR_DX, HZ = L.ARR_DZ, N = L.PER_FACE, SX = L.UNFOLD;
  const y1 = L.BY / 2 + L.ARR_GAP + T / 2;          // stowed mid-plane of panel 1 [m]
  const dY = L.DEP_Y - y1;                          // boom A and carry arm B stroke along y [m]
  const dZ = L.DEP_DZ;                              // deployed sheet shift along z [m]
  const ZI = L.ZI, FY = L.FLIP_AXIS[0], FZ = L.FLIP_AXIS[1];
  const xa = L.BX / 2 + L.RAD_GAP + L.T_RAD / 2;    // stowed radiator leaf A centre x
  const xd = L.BX / 2 + L.RAD_OFFSET_DEPLOYED + L.T_RAD / 2;   // deployed radiator plane x
  const radStroke = xd - xa;

  const hingeAxis = (j) => ({ x: SX * (j % 2 === 1 ? W / 2 : -W / 2), y: y1 + (j - 1) * P + P / 2 });
  const hingeAngle = (j, betaDeg, sense = 1) => sense * SX * betaDeg * DEG * (j % 2 === 1 ? -1 : 1);

  const _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), _c = new THREE.Matrix4();
  // rotation about the z-parallel axis through (ax, ay) by ang, as a 4x4 matrix
  function rotZAbout(ax, ay, ang, out) {
    _a.makeTranslation(ax, ay, 0); _b.makeRotationZ(ang); _c.makeTranslation(-ax, -ay, 0);
    return out.copy(_a).multiply(_b).multiply(_c);
  }
  const _r = new THREE.Matrix4();
  // F_k(beta): p' = R_1(R_2(...R_{k-1}(p))) exactly as the loop in zfold_panels (outermost hinge first)
  function foldMatrix(k, betaDeg, out, sense = 1) {
    out.identity();
    for (let j = 1; j <= k - 1; j++) {
      const a = hingeAxis(j);
      out.multiply(rotZAbout(a.x, a.y, hingeAngle(j, betaDeg, sense), _r));
    }
    return out;
  }
  const _f = new THREE.Matrix4(), _t = new THREE.Matrix4();
  function flipMatrix(phiDeg, out, sense = 1) {
    _a.makeTranslation(0, FY, FZ); _b.makeRotationX(sense * phiDeg * DEG); _c.makeTranslation(0, -FY, -FZ);
    return out.copy(_a).multiply(_b).multiply(_c);
  }

  // Timeline: tau in [0, 4]. Phase 1 row A, phase 2 row B flip, phase 3 row B out and open, phase 4 radiator [A path].
  const PHASES = [
    { key: 'A', title: 'Row A: hold-downs released, boom A out, Z-fold opens', t0: 0, t1: 1 },
    { key: 'F', title: 'Row B: hold-downs released, 180 deg carry-over about x at (y 0, z -0.30 m)', t0: 1, t1: 2 },
    { key: 'B', title: 'Row B: carry arm out, Z-fold opens', t0: 2, t1: 3 },
    { key: 'R', title: 'Radiator leaves deploy (path assumed, end points from CAD)', t0: 3, t1: 4 },
  ];
  const TAU_MAX = 4;
  function state(tau) {
    const u = (a, b) => ease((tau - a) / (b - a));
    return {
      tau,
      releaseA: u(0.0, 0.1),
      boomA: u(0.1, 0.35),
      betaA: 180 * u(0.35, 1.0),
      releaseB: u(1.0, 1.1),
      phi: 180 * u(1.1, 2.0),
      armB: u(2.0, 2.35),
      betaB: 180 * u(2.35, 3.0),
      releaseR: u(3.0, 3.1),
      radOut: u(3.1, 3.5),
      radSlide: u(3.5, 3.9),
      radIn: u(3.9, 4.0),
      phase: PHASES.find((p) => tau >= p.t0 && tau < p.t1) || PHASES[PHASES.length - 1],
    };
  }
  const STOWED = state(0), DEPLOYED = state(TAU_MAX);

  // Matrix that maps a point of array panel (side 'yp' | 'ym', k = 1..N) from its STOWED CAD position to the current position.
  function panelMatrix(side, k, st, out, sense = 1) {
    if (side === 'yp') {
      foldMatrix(k, st.betaA, _f, sense);
      _t.makeTranslation(0, st.boomA * dY, st.boomA * dZ);
      return out.copy(_t).multiply(_f);
    }
    foldMatrix(k, st.betaB, _f, sense);
    flipMatrix(st.phi, _r, sense);
    _t.makeTranslation(0, st.armB * dY, st.armB * dZ);
    return out.copy(_t).multiply(_f).multiply(_r);
  }
  // radiator leaves: pure translation [A path]
  function radiatorMatrix(leaf, st, out, gapB) {
    if (leaf === 'a') return out.makeTranslation(st.radOut * radStroke, 0, 0);
    return out.makeTranslation(st.radOut * radStroke - st.radIn * gapB, 0, st.radSlide * L.RAD_DZ);
  }

  // ------------------------------------------------------------ planar checks (port of check_zfold and check_flip)
  // rectangle of thickness t around the mid-line (u0, v0) to (u1, v1): 4 corners
  function rectAround(u0, v0, u1, v1, t) {
    const dx = u1 - u0, dy = v1 - v0, l = Math.hypot(dx, dy), nx = -dy / l * t / 2, ny = dx / l * t / 2;
    return [[u0 + nx, v0 + ny], [u1 + nx, v1 + ny], [u1 - nx, v1 - ny], [u0 - nx, v0 - ny]];
  }
  const _v = new THREE.Vector3();
  // x-y section of one chain at fold angle beta with its root mid-plane at y0 (bcs1_fold.zfold_panels; y0 = DEP_Y)
  function zfoldPolys(betaDeg, sense = 1, y0 = L.DEP_Y) {
    const m = new THREE.Matrix4(), out = [];
    for (let k = 1; k <= N; k++) {
      foldMatrix(k, betaDeg, m, sense);
      const yk = y1 + (k - 1) * P;
      const pa = _v.set(-SX * W / 2, yk, 0).applyMatrix4(m).clone();
      const pb = _v.set(SX * W / 2, yk, 0).applyMatrix4(m).clone();
      const sh = y0 - y1;
      out.push(rectAround(pa.x, pa.y + sh, pb.x, pb.y + sh, T));
    }
    return out;
  }
  // y-z section of the -y stack after a rotation phi about (FY, FZ) (bcs1_fold.stack_flip_polygons)
  function flipPolys(phiDeg, sense = 1) {
    const c = Math.cos(sense * phiDeg * DEG), s = Math.sin(sense * phiDeg * DEG), out = [];
    for (let i = 0; i < N; i++) {
      const yc = -(L.BY / 2 + L.ARR_GAP + T / 2 + i * P);
      const pts = [[yc - T / 2, ZI], [yc + T / 2, ZI], [yc + T / 2, ZI + HZ], [yc - T / 2, ZI + HZ]];
      out.push(pts.map(([y, z]) => { const dy = y - FY, dz = z - FZ; return [FY + dy * c - dz * s, FZ + dy * s + dz * c]; }));
    }
    return out;
  }
  const box2 = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  function segDist(p, a, b) {
    const abx = b[0] - a[0], aby = b[1] - a[1], apx = p[0] - a[0], apy = p[1] - a[1];
    const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / (abx * abx + aby * aby || 1)));
    return Math.hypot(apx - t * abx, apy - t * aby);
  }
  // separating-axis overlap test for two convex quads
  function overlap(A, B) {
    for (const poly of [A, B]) {
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length], nx = q[1] - p[1], ny = p[0] - q[0];
        let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
        for (const v of A) { const d = v[0] * nx + v[1] * ny; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
        for (const v of B) { const d = v[0] * nx + v[1] * ny; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
        const len = Math.hypot(nx, ny) || 1;
        if (a1 <= b0 + 1e-12 * len || b1 <= a0 + 1e-12 * len) return false;
      }
    }
    return true;
  }
  // distance between two convex polygons (0 when they touch or overlap), as shapely Polygon.distance
  function polyDist(A, B) {
    if (overlap(A, B)) return 0;
    let d = Infinity;
    for (const [P1, P2] of [[A, B], [B, A]]) for (const p of P1) for (let i = 0; i < P2.length; i++) d = Math.min(d, segDist(p, P2[i], P2[(i + 1) % P2.length]));
    return d;
  }
  const bus2xy = box2(-L.BX / 2, -L.BY / 2, L.BX / 2, L.BY / 2);
  const bus2yz = box2(-L.BY / 2, L.ZI, L.BY / 2, L.ZN);
  const ring2yz = box2(-0.19, L.ZI - 0.05, 0.19, L.ZI);   // [A] separation ring 381 mm diameter, 50 mm deep, exactly as bcs1_fold.check_flip
  const stackP2yz = box2(L.BY / 2 + L.ARR_GAP, L.ZI, L.BY / 2 + L.STACK_H, L.ZI + HZ);
  function checkZfold(betaDeg, sense = 1) {
    const pans = zfoldPolys(betaDeg, sense);
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity, clr = Infinity;
    pans.forEach((pg, k) => {
      for (const [x, y] of pg) { xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); }
      if (k >= 1) clr = Math.min(clr, polyDist(pg, bus2xy));
    });
    let selfHits = 0;
    for (let a = 0; a < pans.length; a++) for (let b = a + 2; b < pans.length; b++) if (overlap(pans[a], pans[b])) selfHits++;
    return { x_min_m: xMin, x_max_m: xMax, y_min_m: yMin, y_max_m: yMax, clearance_to_bus_m: clr, self_overlaps: selfHits };
  }
  function checkFlip(phiDeg, sense = 1) {
    const pans = flipPolys(phiDeg, sense);
    let bus = Infinity, ring = Infinity, stk = Infinity;
    for (const pg of pans) { bus = Math.min(bus, polyDist(pg, bus2yz)); ring = Math.min(ring, polyDist(pg, ring2yz)); stk = Math.min(stk, polyDist(pg, stackP2yz)); }
    return { clearance_bus_m: bus, clearance_ring_m: ring, clearance_stackp_m: stk };
  }
  // compare this port with data.fold (written by bcs1_fold.py) at its tabulated angles; returns the worst difference in metres
  function verifyAgainstFold(fold, sense = 1) {
    let worst = 0; const rows = [];
    for (const [ang, ref] of Object.entries(fold.zfold || {})) {
      const r = checkZfold(+ang, sense);
      for (const k of ['x_min_m', 'x_max_m', 'y_min_m', 'y_max_m', 'clearance_to_bus_m']) { const d = Math.abs(r[k] - ref[k]); worst = Math.max(worst, d); rows.push({ check: 'zfold', ang: +ang, key: k, js: r[k], py: ref[k], diff: d }); }
    }
    for (const [ang, ref] of Object.entries(fold.flip || {})) {
      if (!Number.isFinite(+ang)) continue;
      const r = checkFlip(+ang, sense);
      for (const k of ['clearance_bus_m', 'clearance_ring_m', 'clearance_stackp_m']) { const d = Math.abs(r[k] - ref[k]); worst = Math.max(worst, d); rows.push({ check: 'flip', ang: +ang, key: k, js: r[k], py: ref[k], diff: d }); }
    }
    return { worst_m: worst, n: rows.length, rows };
  }
  // nearest tabulated angle of data.fold
  function nearestFold(fold, kind, angDeg) {
    const tab = fold[kind] || {};
    let best = null, bd = Infinity;
    for (const k of Object.keys(tab)) { if (!Number.isFinite(+k)) continue; const d = Math.abs(+k - angDeg); if (d < bd) { bd = d; best = k; } }
    return best === null ? null : { angle: +best, row: tab[best] };
  }

  return {
    L, T, P, W, HZ, N, y1, dY, dZ, xa, xd, radStroke, PHASES, TAU_MAX, STOWED, DEPLOYED,
    state, foldMatrix, flipMatrix, panelMatrix, radiatorMatrix, hingeAxis,
    zfoldPolys, flipPolys, checkZfold, checkFlip, verifyAgainstFold, nearestFold,
  };
}
