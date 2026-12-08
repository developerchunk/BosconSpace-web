// JS port against the real Python simulator. Pure functions, used by the Thermal view and by validate_node.mjs.
// Limits are set here, before any run, and are the ones the brief proposed: 0.5 K on temperatures, 1 percentage point on the
// battery state of charge, 1 % on tokens per day. A deliberate fault (opts.breakIt) must make the checks fail.
// No em dash anywhere (project rule).
import { makeCase, makeOrbit, simulate, dayGeometry, energyGap } from './sim.js';

// beta and eclipse fraction are exported rounded to 6 decimals, so 1e-6 is the resolution of the reference, not a physics limit;
// one eclipse flag of 90 is 0.011 of an orbit, so any flag mismatch shows above 1e-5.
export const LIMITS = { T_K: 0.5, soc_pp: 1.0, tok_pct: 1.0, beta_deg: 1e-6, ecl_frac: 1e-5, absorbed_Wm2: 0.05, energy_frac: 1e-3 };

function diffStats(a, b, scale = 1) {
  let mx = 0, s2 = 0, at = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { const e = (a[i] - b[i]) * scale; if (Math.abs(e) > Math.abs(mx)) { mx = e; at = i; } s2 += e * e; }
  return { max: Math.abs(mx), signed: mx, rms: Math.sqrt(s2 / Math.max(1, n)), at, n };
}

// The deliberate fault: the loop-to-radiator conductance 10 % low in the JS model only.
export const BREAK = { th_over: { g_lr: 45.0 }, d_geo: { radiator_alpha_eol: 0.36 }, consts: { ltan_dh: 0.05 },
  label: 'G_lr 50 to 45 W/K (10 % low) in the simulator; absorptance 0.35 to 0.36 and LTAN 3 min late in the geometry checks; JS side only' };
const brokenConsts = (C) => Object.assign({}, C, { ltan_h: C.ltan_h + BREAK.consts.ltan_dh });

export function runScenario(ref, sc, { breakIt = false } = {}) {
  const C = ref.consts, tp = ref.throughput;
  const th_over = Object.assign({}, sc.th_over, breakIt ? BREAK.th_over : {});
  const cas = makeCase(ref, { d_over: sc.d_over, th_over, controller: sc.controller, compute_in_eclipse: sc.compute_in_eclipse });
  const orb = makeOrbit(C, sc.doy, cas);
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const r = simulate(C, tp, cas, orb, sc.n_orbits, true);
  const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  const S = sc.series, R = r.rec;
  const geo = {
    beta: Math.abs(orb.beta - sc.py.beta),
    shadow_mismatch: sc.py.shadow.reduce((n, v, i) => n + (v !== orb.shadow[i] ? 1 : 0), 0),
    absorbed: sc.py.absorbed_sum.reduce((m, v, i) => Math.max(m, Math.abs(v - orb.absorbed_sum[i])), 0),
  };
  const out = {
    id: sc.id, label: sc.label, why: sc.why, ms, n: r.nsteps, n_py: S.Tj.length,
    Tj: diffStats(R.Tj, S.Tj), Tc: diffStats(R.Tc, S.Tc), Tl: diffStats(R.Tl, S.Tl), Tr: diffStats(R.Tr, S.Tr),
    f: diffStats(R.f, S.f), soc: diffStats(R.soc, S.soc, 100), cap: diffStats(R.cap_eff, S.cap_eff),
    tok: { js: r.tokens_day, py: sc.py.tokens_day, pct: 100 * Math.abs(r.tokens_day - sc.py.tokens_day) / Math.max(1, Math.abs(sc.py.tokens_day)) },
    Tj_max: { js: r.Tj_max, py: sc.py.Tj_max }, soc_min: { js: r.soc_min, py: sc.py.soc_min },
    battery_wh: { js: r.battery_wh, py: sc.py.battery_wh }, p_gen_sun: { js: r.p_gen_sun, py: sc.py.p_gen_sun },
    energy_gap: energyGap(cas, r), newton_max_iter: r.newton_max_iter, geo,
    states: Array.from(new Set(Array.from(R.state))).sort(),
  };
  out.pass = {
    Tj: out.Tj.max <= LIMITS.T_K, Tr: out.Tr.max <= LIMITS.T_K, soc: out.soc.max <= LIMITS.soc_pp, tok: out.tok.pct <= LIMITS.tok_pct,
    len: out.n === out.n_py, energy: out.energy_gap < LIMITS.energy_frac,
  };
  out.ok = Object.values(out.pass).every(Boolean);
  return out;
}

// Orbit geometry for every day of the year against Python: beta, eclipse fraction, absorbed load summary (fin and back face).
// A generator, so the page can run it a few days per frame; checkYear runs it to the end.
export function* checkYearIter(ref, { breakIt = false } = {}) {
  const C = breakIt ? brokenConsts(ref.consts) : ref.consts, Y = ref.year, bo = breakIt ? BREAK.d_geo : {};
  const casF = makeCase(ref, { d_over: Object.assign({}, bo), controller: 'thermal-aware' });
  const casB = makeCase(ref, { d_over: Object.assign({ radiator_mode: 'backface', radiator_faces: 1 }, bo), controller: 'thermal-aware' });
  let dBeta = 0, dEcl = 0, dMean = 0, dMax = 0, dMin = 0, dBack = 0, eclDays = 0;
  for (let i = 0; i < Y.doy.length; i++) {
    const doy = Y.doy[i];
    const o = makeOrbit(C, doy, casF), ob = makeOrbit(C, doy, casB);
    dBeta = Math.max(dBeta, Math.abs(o.beta - Y.beta_deg[i]));
    dEcl = Math.max(dEcl, Math.abs(o.ecl_frac - Y.ecl_frac[i]));
    let s = 0, mx = -1e9, mn = 1e9; for (const v of o.absorbed_sum) { s += v; mx = Math.max(mx, v); mn = Math.min(mn, v); }
    let sb = 0; for (const v of ob.absorbed_sum) sb += v;
    dMean = Math.max(dMean, Math.abs(s / o.absorbed_sum.length - Y.absorbed_mean[i]));
    dMax = Math.max(dMax, Math.abs(mx - Y.absorbed_max[i])); dMin = Math.max(dMin, Math.abs(mn - Y.absorbed_min[i]));
    if (Y.back_absorbed_mean) dBack = Math.max(dBack, Math.abs(sb / ob.absorbed_sum.length - Y.back_absorbed_mean[i]));   // v0.3 export only
    if (Y.ecl_frac[i] > 0) eclDays++;
    yield (i + 1) / Y.doy.length;
  }
  const ok = dBeta <= LIMITS.beta_deg && dEcl <= LIMITS.ecl_frac && Math.max(dMean, dMax, dMin, dBack) <= LIMITS.absorbed_Wm2;
  return { days: Y.doy.length, eclDays, dBeta, dEcl, dMean, dMax, dMin, dBack, ok };
}
export function checkYear(ref, opts = {}) {
  const it = checkYearIter(ref, opts);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

// The bundle's own per-day tables (sim/build_site_data.py), full 90-phase arrays, as a second, independent reference
export function checkBundleDays(ref, bundleDays, { breakIt = false } = {}) {
  const C = breakIt ? brokenConsts(ref.consts) : ref.consts;
  const cas = makeCase(ref, { d_over: breakIt ? BREAK.d_geo : {}, controller: 'thermal-aware' });
  let dAbs = 0, dBeta = 0, sh = 0;
  for (const dd of bundleDays || []) {
    const o = makeOrbit(C, dd.doy, cas);
    dBeta = Math.max(dBeta, Math.abs(o.beta - dd.beta_deg));
    dd.absorbed_sum.forEach((v, i) => { dAbs = Math.max(dAbs, Math.abs(v - o.absorbed_sum[i])); });
    dd.shadow.forEach((v, i) => { if (v !== o.shadow[i]) sh++; });
  }
  return { days: (bundleDays || []).length, dAbs, dBeta, shadowMismatch: sh, ok: dAbs <= LIMITS.absorbed_Wm2 && dBeta <= LIMITS.beta_deg && sh === 0 };
}

// Design constants the JS uses (ref.design_used, the Python Design() defaults) against the site bundle's design.json
export function checkDesign(ref, bundleDesign) {
  const diffs = [];
  for (const [k, v] of Object.entries(ref.design_used)) {
    if (!(k in (bundleDesign || {}))) continue;
    const b = bundleDesign[k];
    if (typeof v === 'number' ? Math.abs(v - b) > 1e-9 * Math.max(1, Math.abs(v)) : v !== b) diffs.push({ key: k, sim: v, bundle: b });
  }
  return diffs;
}

// The series the site bundle itself carries (sim/build_site_data.py orbit_series: the sixth orbit, thermal-aware, the current design);
// `worst_eclipse_day` is an alias of `worst_day` kept for older views, and `year` is a summary, so both are skipped
export function checkOrbitSeries(ref, orbitSeries, { breakIt = false } = {}) {
  const out = [];
  for (const [key, os] of Object.entries(orbitSeries || {})) {
    if (!os || !Array.isArray(os.Tj) || (key === 'worst_eclipse_day' && orbitSeries.worst_day)) continue;
    const cas = makeCase(ref, { th_over: breakIt ? BREAK.th_over : {}, controller: 'thermal-aware' });
    const orb = makeOrbit(ref.consts, os.doy, cas);
    const r = simulate(ref.consts, ref.throughput, cas, orb, 6, true), R = r.rec;
    const i0 = R.t.findIndex((t) => t >= 5 * orb.T);
    const sl = (a) => Array.from(a.slice(i0));
    const o = { key, doy: os.doy, n: R.t.length - i0, n_py: os.Tj.length, Tj: diffStats(sl(R.Tj), os.Tj), Tr: diffStats(sl(R.Tr), os.Tr), soc: diffStats(sl(R.soc), os.soc, 100),
      tok: { js: r.tokens_day, py: os.tokens_day, pct: 100 * Math.abs(r.tokens_day - os.tokens_day) / os.tokens_day } };
    o.ok = o.n === o.n_py && o.Tj.max <= LIMITS.T_K && o.Tr.max <= LIMITS.T_K && o.soc.max <= LIMITS.soc_pp && o.tok.pct <= LIMITS.tok_pct;
    out.push(o);
  }
  return out;
}

export function runAll(ref, bundle, opts = {}) {
  const scen = ref.scenarios.map((sc) => runScenario(ref, sc, opts));
  const series = checkOrbitSeries(ref, bundle && bundle.mission && bundle.mission.orbit_series, opts);
  return { scen, series, year: checkYear(ref, opts), days: checkBundleDays(ref, bundle && bundle.mission && bundle.mission.days, opts), design: checkDesign(ref, bundle && bundle.design),
    ok: scen.every((s) => s.ok) && series.every((s) => s.ok) };
}

export function dayGeometryReady(ref, doy) { return dayGeometry(ref.consts, doy); }
