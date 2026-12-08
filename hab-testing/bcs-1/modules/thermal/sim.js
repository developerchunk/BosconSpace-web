// BCS-1 coupled mission simulator, JavaScript port of satellite/sim/mission_sim.py (simulate, Orbit, pcm_state, h_from_T),
// of the orbit geometry it uses (orbit.py beta_deg, period_s, jd_from_ymd; Orbit._in_shadow) and of the face-load view-factor
// quadrature (env_loads.py cap_directions, face_loads, lvlh_geometry). Same equations, same order, same constants: the constants
// come from data/thermal_ref.json, which site/modules/thermal/export_thermal_ref.py reads out of the Python modules.
// Pure functions, no DOM: the Thermal and Compute views and the Node check (validate_node.mjs) all use this file.
// No em dash anywhere (project rule).

const DEG = Math.PI / 180;
const pmod = (a, n) => ((a % n) + n) % n;               // Python's % for floats

// ------------------------------------------------------------------ orbit.py
export function jdFromYmd(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.trunc(365.25 * (y + 4716)) + Math.trunc(30.6001 * (m + 1)) + d + B - 1524.5;
}
export function periodS(C, h) { const a = C.R_EARTH_KM + h; return 2 * Math.PI * Math.sqrt(a ** 3 / C.MU_KM3S2); }
export function ssoInclinationDeg(C, h) {
  const a = C.R_EARTH_KM + h, n = Math.sqrt(C.MU_KM3S2 / a ** 3), target = C.SUN_RATE_DEG_DAY * DEG / 86400.0;
  const cosI = -target / (1.5 * C.J2 * n * (C.R_EARTH_KM / a) ** 2);
  return Math.acos(cosI) / DEG;
}
function sunUnitEci(jd) {
  const d = jd - 2451545.0;
  const L = pmod(280.460 + 0.9856474 * d, 360) * DEG, g = pmod(357.528 + 0.9856003 * d, 360) * DEG;
  const lam = L + 1.915 * DEG * Math.sin(g) + 0.020 * DEG * Math.sin(2 * g);
  const eps = (23.439 - 0.0000004 * d) * DEG;
  return [Math.cos(lam), Math.cos(eps) * Math.sin(lam), Math.sin(eps) * Math.sin(lam)];
}
export function betaDeg(C, h, ltan, jd) {
  const i = ssoInclinationDeg(C, h) * DEG;
  const raan = pmod(pmod(280.460 + 0.9856474 * (jd - 2451545.0), 360) + (ltan - 12.0) * 15.0, 360) * DEG;
  const n = [Math.sin(i) * Math.sin(raan), -Math.sin(i) * Math.cos(raan), Math.cos(i)];
  const s = sunUnitEci(jd);
  return Math.asin(n[0] * s[0] + n[1] * s[1] + n[2] * s[2]) / DEG;
}
export function jdOfDay(C, doy) { const [y, m, d] = C.epoch_ymd; return jdFromYmd(y, m, d) + 0.5 + doy; }

// ------------------------------------------------------------------ env_loads.py
const grids = new Map();
export function capGrid(C, h) {
  const key = h + ':' + C.NU + ':' + C.NPH;
  if (grids.has(key)) return grids.get(key);
  const R = C.R_EARTH_KM, d = R + h, rho = Math.asin(R / d), cmax = Math.cos(rho);
  const NU = C.NU, NPH = C.NPH, N = NU * NPH;
  const g = { dx: new Float64Array(N), dy: new Float64Array(N), dz: new Float64Array(N), nx: new Float64Array(N), ny: new Float64Array(N), nz: new Float64Array(N),
    dOm: (2 * Math.PI * (1 - cmax)) / (NU * NPH), rho, N };
  for (let i = 0; i < NU; i++) {
    const u = (i + 0.5) / NU, ct = 1.0 - u * (1.0 - cmax), st = Math.sqrt(1 - ct * ct);
    const t = d * ct - Math.sqrt(Math.max(R * R - d * d * st * st, 0.0));
    for (let j = 0; j < NPH; j++) {
      const ph = (j + 0.5) * 2 * Math.PI / NPH, k = i * NPH + j;
      const x = st * Math.cos(ph), y = st * Math.sin(ph), z = ct;
      g.dx[k] = x; g.dy[k] = y; g.dz[k] = z;
      g.nx[k] = (x * t) / R; g.ny[k] = (y * t) / R; g.nz[k] = (z * t - d) / R;
    }
  }
  grids.set(key, g);
  return g;
}
// The cap points a face can see, with their cosine weights: fixed for a face normal, so cached (speed only, same sums)
function visible(g, n) {
  const key = n.join(',');
  g.vis = g.vis || new Map();
  if (g.vis.has(key)) return g.vis.get(key);
  const idx = [], w = []; let sv = 0;
  for (let k = 0; k < g.N; k++) { const v = g.dx[k] * n[0] + g.dy[k] * n[1] + g.dz[k] * n[2]; if (v > 0) { idx.push(k); w.push(v); sv += v; } }
  const out = { idx: Int32Array.from(idx), w: Float64Array.from(w), sv };
  g.vis.set(key, out);
  return out;
}
// (Earth IR irradiance, albedo irradiance, direct solar irradiance), W/m2 of face, before emittance and absorptance
export function faceLoads(C, g, n, s, env = 'hot') {
  const [S, M, a] = C.ENV[env];
  const V = visible(g, n);
  let svz = 0;
  const nx = g.nx, ny = g.ny, nz = g.nz, s0 = s[0], s1 = s[1], s2 = s[2];
  for (let q = 0; q < V.idx.length; q++) {
    const k = V.idx[q], z = nx[k] * s0 + ny[k] * s1 + nz[k] * s2;
    if (z > 0) svz += V.w[q] * z;
  }
  return [M * V.sv * g.dOm / Math.PI, S * a * svz * g.dOm / Math.PI, S * Math.max(0, n[0] * s0 + n[1] * s1 + n[2] * s2)];
}
export function lvlhSun(betaD, phaseD) {
  const b = betaD * DEG, p = phaseD * DEG;
  const sun = [Math.cos(b), 0, Math.sin(b)];
  const r = [Math.cos(p), Math.sin(p), 0], v = [-Math.sin(p), Math.cos(p), 0];
  const z = [-r[0], -r[1], -r[2]], x = v;
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  return [dot(sun, x), dot(sun, y), dot(sun, z)];
}

// ------------------------------------------------------------------ mission_sim.Orbit
export const NORMALS = { fin: [[1, 0, 0], [-1, 0, 0]], backface: [[0, 1, 0]] };
export function inShadow(C, h, betaAbsDeg, phaseDeg) {
  const R = C.R_EARTH_KM, a = R + h, b = betaAbsDeg * DEG;
  const x = -a * Math.cos(b) * Math.cos(phaseDeg * DEG);
  const rho = Math.sqrt(a * a - x * x);
  const L = R * C.AU_KM / (C.R_SUN_KM - R);
  return x > 0 && rho < R * (1 - x / L);
}

// Geometry of one day: beta, eclipse flags and raw face irradiances per 4 deg of orbit phase, for both radiator modes.
// Independent of emittance and absorptance, so it is cached and the coating sliders only re-weight it.
const dayCache = new Map();
export function dayGeometry(C, doy, env = 'hot') {
  const key = [doy, env, C.h_km, C.ltan_h, C.NU, C.NPH].join(':');      // geometry depends on these, never on the coating
  if (dayCache.has(key)) return dayCache.get(key);
  const h = C.h_km, T = periodS(C, h), beta = betaDeg(C, h, C.ltan_h, jdOfDay(C, doy)), bb = Math.abs(beta);
  const np = C.n_phase, step = C.phase_step_deg, g = capGrid(C, h);
  const phase = new Float64Array(np), shadow = new Uint8Array(np);
  const faces = {};
  for (const mode of Object.keys(NORMALS)) faces[mode] = NORMALS[mode].map(() => ({ ir: new Float64Array(np), alb: new Float64Array(np), sol: new Float64Array(np) }));
  // "slee": Sun-locked Earth-edge attitude; the two fin faces have normals +-(s x nadir) = +-(s_y, -s_x, 0) normalised, recomputed at every
  // phase (mission_sim.Orbit, radiator_mode "slee")
  faces.slee = [0, 1].map(() => ({ ir: new Float64Array(np), alb: new Float64Array(np), sol: new Float64Array(np) }));
  for (let i = 0; i < np; i++) {
    const p = i * step; phase[i] = p;
    shadow[i] = inShadow(C, h, bb, p) ? 1 : 0;
    const s = lvlhSun(bb, p);
    for (const mode of Object.keys(NORMALS)) NORMALS[mode].forEach((n, k) => {
      const [ir, alb, sol] = faceLoads(C, g, n, s, env);
      faces[mode][k].ir[i] = ir; faces[mode][k].alb[i] = alb; faces[mode][k].sol[i] = sol;
    });
    const nl = Math.max(Math.hypot(s[1], -s[0], 0), 1e-12), nn = [s[1] / nl, -s[0] / nl, 0];
    [nn, [-nn[0], -nn[1], -0]].forEach((n, k) => {
      const [ir, alb, sol] = faceLoads(C, g, n, s, env);
      faces.slee[k].ir[i] = ir; faces.slee[k].alb[i] = alb; faces.slee[k].sol[i] = sol;
    });
  }
  let ecl = 0; for (let i = 0; i < np; i++) ecl += shadow[i];
  const out = { doy, beta, bb, sinb: Math.sin(bb * DEG), cosb: Math.cos(bb * DEG), T, phase, shadow, ecl_frac: ecl / np, faces };
  dayCache.set(key, out);
  return out;
}

// An Orbit as the simulator sees it: radiator absorbed flux summed over the radiating faces (W per m2 of one face),
// eps * IR + alpha * (albedo + Sun) with the Sun and albedo terms removed in eclipse, linearly interpolated in phase.
export function makeOrbit(C, doy, cas) {
  const geo = dayGeometry(C, doy, cas.env);
  const d = cas.design, a = cas.life === 'EOL' ? d.radiator_alpha_eol : 0.20, eps = d.radiator_eps;
  const fl = geo.faces[d.radiator_mode in geo.faces ? d.radiator_mode : 'fin'];
  const np = geo.phase.length;
  const absorbed = new Float64Array(np), pIR = new Float64Array(np), pALB = new Float64Array(np), pSOL = new Float64Array(np);
  for (let i = 0; i < np; i++) {
    const sh = geo.shadow[i];
    let tot = 0;
    for (const f of fl) {
      tot += eps * f.ir[i] + a * (sh ? 0.0 : (f.alb[i] + f.sol[i]));
      pIR[i] += eps * f.ir[i]; if (!sh) { pALB[i] += a * f.alb[i]; pSOL[i] += a * f.sol[i]; }
    }
    absorbed[i] = tot;
  }
  const T = geo.T, step = 360 / np;
  function idx(t) {
    const ph = pmod(360.0 * pmod(t, T) / T, 360.0);
    const i = Math.floor(ph / step) % np, j = (i + 1) % np, w = (ph - geo.phase[i]) / step;
    return [i, j, w];
  }
  return {
    doy, T, beta: geo.beta, sinb: geo.sinb, cosb: geo.cosb, ecl_frac: geo.ecl_frac, shadow: geo.shadow, phase: geo.phase, absorbed_sum: absorbed,
    at(t) { const [i, j, w] = idx(t); return [geo.shadow[i] === 1, (1 - w) * absorbed[i] + w * absorbed[j]]; },
    parts(t) { const [i, j, w] = idx(t); const L = (A) => (1 - w) * A[i] + w * A[j]; return { ir: L(pIR), alb: L(pALB), sol: L(pSOL) }; },
  };
}

// ------------------------------------------------------------------ mission_sim.py: throughput, PCM, case
export function relThroughput(tp, cap, kind = 'inf') {
  const xs = tp.caps_w, ys = kind === 'inf' ? tp.rel_inf : tp.rel_train;
  if (cap <= xs[0]) return ys[0];
  if (cap >= xs[xs.length - 1]) return ys[ys.length - 1];
  let k = 0; while (cap > xs[k + 1]) k++;
  return ys[k] + (ys[k + 1] - ys[k]) * (cap - xs[k]) / (xs[k + 1] - xs[k]);
}
export function pcmState(H, m, th, out) {
  const mc = m * th.pcm_c, mL = m * th.pcm_l, d = th.delta, Hlo = -mc * d, Hhi = mc * d + mL;
  if (H <= Hlo) { out[0] = th.pcm_tm + H / mc; out[1] = 0.0; return out; }
  if (H >= Hhi) { out[0] = th.pcm_tm + (H - mL) / mc; out[1] = 1.0; return out; }
  const f = (H - Hlo) / (Hhi - Hlo); out[0] = th.pcm_tm - d + 2 * d * f; out[1] = f; return out;
}
export function hFromT(T, m, th) {
  const mc = m * th.pcm_c, mL = m * th.pcm_l, d = th.delta;
  if (T <= th.pcm_tm - d) return mc * (T - th.pcm_tm);
  if (T >= th.pcm_tm + d) return mL + mc * (T - th.pcm_tm);
  return -mc * d + (T - (th.pcm_tm - d)) / (2 * d) * (mc * 2 * d + mL);
}
export function batteryWhIdle(d, eclMin = (d.ecl_min ?? 21.1)) { return (d.gpu_idle_w + d.host_w + d.storage_net_w + d.bus_w) * eclMin / 60.0 / d.battery_dod / 0.9; }
export function batteryWhFor(cas) {
  const d = cas.design;
  let Eb;
  if (cas.battery_wh !== null && cas.battery_wh !== undefined) Eb = cas.battery_wh;
  else if (cas.compute_in_eclipse) Eb = (d.gpu_cap_w + d.host_w + d.storage_net_w + d.bus_w) * 21.1 / 60.0 / d.battery_dod / 0.9;
  else Eb = batteryWhIdle(d);
  return Math.max(Eb, 20.0);
}
// mission_study.make_case: Thermal.pcm_kg = Design.pcm_kg, Thermal.switch = Design.loop_switch, then overrides
// arch: "A" fixed array normal to the orbit normal, "B" one-axis tracking, "C" Sun-locked (SLEE, SLEE-V: power factor 1 when lit); the
// default is the reference design's own (thermal_ref.json `arch`), as mission_study.make_case is given it by the study
export function makeCase(ref, { d_over = {}, th_over = {}, controller = 'power-follow', compute_in_eclipse = false, battery_wh = null, arch = null } = {}) {
  const design = Object.assign({}, ref.design_used, d_over);
  const th = Object.assign({}, ref.thermal_default, { pcm_kg: design.pcm_kg, switch: design.loop_switch }, th_over);
  return { design, th, arch: arch || ref.arch || 'A', life: 'EOL', env: 'hot', controller, workload: 'inf', dt: 20.0, battery_wh, compute_in_eclipse };
}

// 5 x 5 linear solve, Gaussian elimination with partial pivoting (numpy.linalg.solve uses LU with partial pivoting)
function solve5(J, r, x) {
  const A = J, b = r.slice(), n = 5;
  for (let c = 0; c < n; c++) {
    let p = c, mx = Math.abs(A[c][c]);
    for (let i = c + 1; i < n; i++) if (Math.abs(A[i][c]) > mx) { mx = Math.abs(A[i][c]); p = i; }
    if (p !== c) { const t = A[p]; A[p] = A[c]; A[c] = t; const tb = b[p]; b[p] = b[c]; b[c] = tb; }
    for (let i = c + 1; i < n; i++) {
      const f = A[i][c] / A[c][c];
      if (f === 0) continue;
      for (let k = c; k < n; k++) A[i][k] -= f * A[c][k];
      b[i] -= f * b[c];
    }
  }
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = s / A[i][i]; }
  return x;
}

// D-001 power states of the GPU, derived per step from the simulator's own state and throttle branch
export const STATES = ['OFF', 'RESTART', 'RUN', 'THROTTLE', 'IDLE'];

// ------------------------------------------------------------------ mission_sim.simulate
export function simulate(C, tp, cas, orb, nOrbits = 6, record = false) {
  const d = cas.design, th = cas.th, SIGMA = C.SIGMA, K0 = C.K0;
  const eta = d.pcdu_eff;
  const fArr = d.array_bol_w_m2 * (cas.life === 'EOL' ? d.array_temp_factor * d.array_rad_factor : 1.0);
  const geom = cas.arch === 'C' ? 1.0 : (cas.arch === 'A' ? orb.sinb : orb.cosb);
  const pGenSun = d.array_area_m2 * fArr * geom;
  const Eb = batteryWhFor(cas);
  const mP = th.pcm_kg, Af = Math.max(mP / th.pcm_kg_per_m2, 1e-4), Ar = d.radiator_area_m2;
  const Cr = Ar * d.radiator_kg_m2 * 900.0;
  const hostW = d.host_w, busW = d.bus_w, storW = d.storage_net_w;
  const rBlock = (f) => th.pcm_k_scale * (th.r0 + th.r1 * f + th.r2 * f * f) / Af;
  const sw = (Tl_) => {
    if (!th.switch) return 1.0;
    const x = (Tl_ - th.sw_close) / (th.sw_open - th.sw_close);
    return th.sw_min + (1 - th.sw_min) * Math.min(1.0, Math.max(0.0, x));
  };
  let Tj = 60.0, Tc = 60.0, Tl = 60.0, Tr = 48.0;
  let Hp = mP > 0 ? hFromT(Tc, mP, th) : 0.0;
  let soc = 1.0, state = 'on', offT = 0.0, capPrev = d.gpu_cap_w, t = 0.0;
  const dt = cas.dt, T = orb.T, nsteps = Math.trunc(nOrbits * T / dt);
  const tokTotal = new Float64Array(nOrbits), prodTime = new Float64Array(nOrbits);
  let eIn = 0.0, eRad = 0.0;
  const last = { Tj_max: -1e9, Tj_min: 1e9, soc_min: 1.0, Tr_min: 1e9, Tr_max: -1e9 };
  const KEYS = ['t', 'Tj', 'Tc', 'Tl', 'Tr', 'Tp', 'f', 'soc', 'cap', 'cap_eff', 'p_gpu', 'gen', 'load', 'tok', 'shadow', 'q_rad', 'absorbed', 'emitted',
    'q_jc', 'q_cl', 'qp', 'q_lr', 'q_par', 'P_die', 'P_oth', 'sw', 'state', 'cap_pow', 'cap_th', 'q_ir', 'q_alb', 'q_sol', 'batt_w', 'throttled', 'g_pcm'];
  const rec = record ? Object.fromEntries(KEYS.map((k) => [k, new Float64Array(nsteps)])) : null;
  const ps = [0, 0], ps2 = [0, 0];
  // step-level inputs of the residual
  let P_die = 0, P_oth = 0, absb = 0;
  const res = (y, out) => {
    const Tj_ = y[0], Tc_ = y[1], H_ = y[2], Tl_ = y[3], Tr_ = y[4];
    let qp = 0.0;
    if (mP > 0) { pcmState(H_, mP, th, ps2); qp = (Tc_ - ps2[0]) / rBlock(ps2[1]); }
    const q_jc = (Tj_ - Tc_) / th.r_jc, q_cl = (Tc_ - Tl_) / th.r_cl, q_lr = th.g_lr * sw(Tl_) * (Tl_ - Tr_);
    const q_par = th.parasitic_w_k * (Tl_ - th.t_bus);
    const q_rad = Ar * (d.radiator_faces * d.radiator_eps * SIGMA * (Tr_ + K0) ** 4 - absb);
    out[0] = th.c_j * (Tj_ - Tj) / dt - (P_die - q_jc);
    out[1] = th.c_c * (Tc_ - Tc) / dt - (q_jc + P_oth - q_cl - qp);
    out[2] = (H_ - Hp) / dt - qp;
    out[3] = th.c_l * (Tl_ - Tl) / dt - (q_cl - q_lr - q_par);
    out[4] = Cr * (Tr_ - Tr) / dt - (q_lr - q_rad);
    return out;
  };
  const y = [0, 0, 0, 0, 0], yy = [0, 0, 0, 0, 0], r = [0, 0, 0, 0, 0], r2 = [0, 0, 0, 0, 0], dx = [0, 0, 0, 0, 0];
  const J = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]];
  let newtonMax = 0;

  for (let k = 0; k < nsteps; k++) {
    const orbitIdx = Math.floor(t / T);
    const [shadow, ab] = orb.at(t);
    absb = ab;
    const gen = shadow ? 0.0 : pGenSun;
    // ----- controller: choose GPU cap
    const idle = d.gpu_idle_w, baseLoad = hostW + storW + busW;
    let cap, productive, capPow = NaN, capTh = NaN;
    if (state !== 'on') { cap = 0.0; productive = false; }
    else {
      const c = cas.controller;
      if (c === 'naive') cap = d.gpu_cap_w;
      else {
        if (shadow && !cas.compute_in_eclipse) cap = idle;
        else {
          let avail = eta * gen - baseLoad;
          if (shadow) avail = d.gpu_cap_w;
          const recharge = (shadow || soc >= 0.999) ? 0.0 : Math.min(0.35 * Eb * 0.95, 120.0);
          cap = Math.min(d.gpu_cap_w, avail - recharge);
          capPow = cap;
          if (c === 'thermal-aware') {
            const cth = capPrev + 4.0 * (80.0 - Tj) * dt / 20.0;
            capTh = cth;
            cap = Math.min(cap, Math.max(cth, d.gpu_cap_min_w - 1));
          }
          cap = cap >= d.gpu_cap_min_w ? cap : idle;
        }
      }
      productive = cap >= d.gpu_cap_min_w;
    }
    if (cap >= d.gpu_cap_min_w) capPrev = cap;
    // hardware throttle
    let capEff = cap, throttled = false;
    if (state === 'on' && cap > idle && Tj > th.t_throttle) {
      capEff = Math.max(idle, cap - th.k_throttle * (Tj - th.t_throttle));
      productive = capEff >= d.gpu_cap_min_w; throttled = true;
    }
    if (state === 'on' && Tj > th.t_shutdown) { state = 'off'; offT = 0.0; capEff = 0.0; productive = false; }
    let pGpu = state === 'on' ? capEff : (state === 'restart' ? idle : 0.0);
    // ----- electrical
    let load = pGpu + baseLoad;
    let battFlow = load / eta - gen;
    let dE = battFlow > 0 ? -battFlow / 0.9 * dt / 3600.0 : Math.min(-battFlow, 0.35 * Eb) * 0.95 * dt / 3600.0;
    let socNew = soc + dE / Eb;
    if (socNew < 0.05 && state === 'on') {
      state = 'off'; offT = 0.0;
      pGpu = 0.0; productive = false; capEff = 0.0;
      load = baseLoad;
      battFlow = load / eta - gen;
      dE = battFlow > 0 ? -battFlow / 0.9 * dt / 3600.0 : Math.min(-battFlow, 0.35 * Eb) * 0.95 * dt / 3600.0;
      socNew = soc + dE / Eb;
    }
    soc = Math.min(1.0, Math.max(0.0, socNew));
    const stepState = state === 'off' ? 0 : state === 'restart' ? 1 : throttled ? 3 : productive ? 2 : 4;
    // ----- thermal step (implicit Euler, Newton with a forward-difference Jacobian, as in Python)
    P_die = pGpu;
    P_oth = state !== 'off' ? (hostW + storW) : storW * 0.3;
    y[0] = Tj; y[1] = Tc; y[2] = Hp; y[3] = Tl; y[4] = Tr;
    let it = 0;
    for (; it < 12; it++) {
      res(y, r);
      if (Math.max(Math.abs(r[0]), Math.abs(r[1]), Math.abs(r[3]), Math.abs(r[4])) < 1e-6 && Math.abs(r[2]) < 1e-6) break;
      for (let i = 0; i < 5; i++) {
        for (let q = 0; q < 5; q++) yy[q] = y[q];
        const h = i !== 2 ? 1e-4 * Math.max(1.0, Math.abs(y[i])) : 1e-2;
        yy[i] += h;
        res(yy, r2);
        for (let q = 0; q < 5; q++) J[q][i] = (r2[q] - r[q]) / h;
      }
      solve5(J, r, dx);
      for (let q = 0; q < 5; q++) y[q] -= dx[q];
    }
    if (it > newtonMax) newtonMax = it;
    Tj = y[0]; Tc = y[1]; const HpNew = y[2]; Tl = y[3]; Tr = y[4];
    const emitted = Ar * d.radiator_faces * d.radiator_eps * SIGMA * (Tr + K0) ** 4;
    const qRadNow = Ar * (d.radiator_faces * d.radiator_eps * SIGMA * (Tr + K0) ** 4 - absb);
    // flows at the end of the step (for the network view), from the converged state
    let qpEnd = 0, gp = 0;
    if (record && mP > 0) { pcmState(HpNew, mP, th, ps2); gp = 1 / rBlock(ps2[1]); qpEnd = (Tc - ps2[0]) * gp; }
    Hp = HpNew;
    eIn += (P_die + P_oth) * dt;
    eRad += qRadNow * dt + th.parasitic_w_k * (Tl - th.t_bus) * dt;
    // ----- throttling state machine
    if (state === 'off') {
      offT += dt;
      if (offT > 120 && Tj < th.t_restart && soc > 0.3) { state = 'restart'; offT = 0.0; }
    } else if (state === 'restart') {
      offT += dt;
      if (offT > 120) state = 'on';
    }
    // ----- metrics
    const oi = Math.min(orbitIdx, nOrbits - 1);
    let rt = 0;
    if (productive) { rt = relThroughput(tp, capEff, cas.workload) * tp.tok_ref; tokTotal[oi] += rt * dt; prodTime[oi] += dt; }
    if (orbitIdx >= nOrbits - 1) {
      last.Tj_max = Math.max(last.Tj_max, Tj); last.Tj_min = Math.min(last.Tj_min, Tj);
      last.soc_min = Math.min(last.soc_min, soc);
      last.Tr_min = Math.min(last.Tr_min, Tr); last.Tr_max = Math.max(last.Tr_max, Tr);
    }
    if (record) {
      pcmState(Hp, mP, th, ps);
      const Tp_ = mP > 0 ? ps[0] : th.pcm_tm, f_ = mP > 0 ? ps[1] : 0.0;
      const pr = orb.parts(t);
      const R = rec;
      R.t[k] = t; R.Tj[k] = Tj; R.Tc[k] = Tc; R.Tl[k] = Tl; R.Tr[k] = Tr; R.Tp[k] = Tp_; R.f[k] = f_; R.soc[k] = soc; R.cap[k] = cap;
      R.cap_eff[k] = state === 'on' ? capEff : 0.0; R.p_gpu[k] = pGpu; R.gen[k] = gen; R.load[k] = load; R.tok[k] = productive ? rt : 0.0;
      R.shadow[k] = shadow ? 1 : 0; R.q_rad[k] = qRadNow; R.absorbed[k] = Ar * absb; R.emitted[k] = emitted;
      R.q_jc[k] = (Tj - Tc) / th.r_jc; R.q_cl[k] = (Tc - Tl) / th.r_cl; R.qp[k] = qpEnd; R.q_lr[k] = th.g_lr * sw(Tl) * (Tl - Tr);
      R.q_par[k] = th.parasitic_w_k * (Tl - th.t_bus); R.P_die[k] = P_die; R.P_oth[k] = P_oth; R.sw[k] = sw(Tl); R.state[k] = stepState;
      R.cap_pow[k] = capPow; R.cap_th[k] = capTh; R.q_ir[k] = Ar * pr.ir; R.q_alb[k] = Ar * pr.alb; R.q_sol[k] = Ar * pr.sol;
      R.batt_w[k] = battFlow; R.throttled[k] = throttled ? 1 : 0; R.g_pcm[k] = gp;
    }
    t += dt;
  }
  const out = {
    final: [Tj, Tc, Tl, Tr], Hp0: mP > 0 ? hFromT(60.0, mP, th) : 0.0, Hp1: Hp, C_r: Cr, tokens_per_orbit: tokTotal,
    productive_frac: Array.from(prodTime, (v) => v / T), orbit_s: T, ecl_frac: orb.ecl_frac, beta: orb.beta, p_gen_sun: pGenSun, battery_wh: Eb,
    e_in_J: eIn, e_rad_J: eRad, ...last, nsteps, newton_max_iter: newtonMax,
  };
  out.tokens_day = tokTotal[nOrbits - 1] * 86400.0 / T;
  out.swing_Tj = last.Tj_max - last.Tj_min;
  if (record) out.rec = rec;
  return out;
}

// Energy closure of a run (as mission_sim.validate check 2): heat in minus radiated and parasitic, against stored energy
export function energyGap(cas, r) {
  const th = cas.th, [Tj1, Tc1, Tl1, Tr1] = r.final;
  const stored = th.c_j * (Tj1 - 60.0) + th.c_c * (Tc1 - 60.0) + th.c_l * (Tl1 - 60.0) + r.C_r * (Tr1 - 48.0) + (r.Hp1 - r.Hp0);
  return Math.abs((r.e_in_J - r.e_rad_J) - stored) / Math.max(Math.abs(r.e_in_J), 1.0);
}
