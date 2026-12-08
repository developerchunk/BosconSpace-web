// Orbit, Sun and ground-station geometry for the Orbit and Link view. Pure functions, no three.js.
// Every formula mirrors satellite/sim/orbit.py so the browser reproduces the study rather than re-deriving it:
//   Sun direction: Astronomical Almanac low-precision formula (orbit.sun_unit_eci) [P]
//   SSO inclination and J2 nodal rate: Vallado eq. 11-6 (orbit.sso_inclination_deg) [P]
//   eclipse fraction: conical umbra, 8000-point quadrature (orbit.eclipse_fraction) [C]
//   propagation: circular mean elements with first-order J2 secular rates for the node and the argument of latitude,
//   the same J2 terms as Orekit's Eckstein-Hechler propagator that produced data/contact_study.json [P]
//   station frames: WGS-84 geodetic, elevation from the ellipsoid normal (as Orekit's TopocentricFrame) [P]
// No em dash anywhere (project rule).

export const DEG = Math.PI / 180;
export const C_KMS = 299792.458;             // [P] speed of light
export const AU_KM = 149597870.7;            // [P] IAU 2012
export const R_SUN_KM = 695700.0;            // [P] IAU 2015 nominal solar radius
export const WGS84_F = 1 / 298.257223563;    // [P] WGS-84 flattening
export const OMEGA_E = 7.2921158553e-5;      // [P] Earth rotation rate, rad/s (IERS)

// constants come from link_tables.json (written from sim/common.py) so both sides use the same values
export function constants(tables) {
  const c = tables.constants;
  return { R: c.R_EARTH_KM, MU: c.MU_KM3S2, J2: c.J2, SUN_RATE: c.SUN_RATE_DEG_DAY };
}

// ------------------------------------------------------------------ time
export const jdFromMs = (ms) => 2440587.5 + ms / 86400000;
export const msFromJd = (jd) => (jd - 2440587.5) * 86400000;
// Julian date, Meeus ch. 7, identical to orbit.jd_from_ymd (UTC treated as TT, 69 s, irrelevant here) [P]
export function jdFromYmd(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}
// Greenwich mean sidereal time, IAU 1982 (radians) [P]
export function gmstRad(jd) {
  const d = jd - 2451545.0, T = d / 36525;
  const g = 280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - T * T * T / 38710000;
  return ((g % 360) + 360) % 360 * DEG;
}

// ------------------------------------------------------------------ Sun
// unit vector (mean equator and equinox of date) and distance, Astronomical Almanac, about 0.01 deg [P]
export function sun(jd) {
  const d = jd - 2451545.0;
  const L = ((280.460 + 0.9856474 * d) % 360) * DEG;
  const g = ((357.528 + 0.9856003 * d) % 360) * DEG;
  const lam = L + (1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG;
  const eps = (23.439 - 0.0000004 * d) * DEG;
  const rAu = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
  return { u: [Math.cos(lam), Math.cos(eps) * Math.sin(lam), Math.sin(eps) * Math.sin(lam)], rKm: rAu * AU_KM };
}
export const meanSunRaDeg = (jd) => (((280.460 + 0.9856474 * (jd - 2451545.0)) % 360) + 360) % 360;

// ------------------------------------------------------------------ SSO closed forms
export function ssoInclinationDeg(h, K) {
  const a = K.R + h, n = Math.sqrt(K.MU / a ** 3);
  const target = K.SUN_RATE * DEG / 86400;
  return Math.acos(-target / (1.5 * K.J2 * n * (K.R / a) ** 2)) / DEG;
}
export const periodS = (h, K) => 2 * Math.PI * Math.sqrt((K.R + h) ** 3 / K.MU);
// J2 secular nodal rate, deg/day (negative cos i gives eastward precession) [P]
export function nodalRateDegDay(h, iDeg, K) {
  const a = K.R + h, n = Math.sqrt(K.MU / a ** 3);
  return -1.5 * K.J2 * n * (K.R / a) ** 2 * Math.cos(iDeg * DEG) / DEG * 86400;
}
export const betaStarDeg = (h, K) => Math.asin(K.R / (K.R + h)) / DEG;
export function orbitNormal(iDeg, raanDeg) {
  const i = iDeg * DEG, O = raanDeg * DEG;
  return [Math.sin(i) * Math.sin(O), -Math.sin(i) * Math.cos(O), Math.cos(i)];
}
// beta for a maintained SSO at fixed LTAN (orbit.beta_deg)
export function betaDeg(h, ltanH, jd, iDeg) {
  const raan = (meanSunRaDeg(jd) + (ltanH - 12) * 15 + 360) % 360;
  const nrm = orbitNormal(iDeg, raan), s = sun(jd).u;
  return Math.asin(nrm[0] * s[0] + nrm[1] * s[1] + nrm[2] * s[2]) / DEG;
}
// conical umbra fraction of a circular orbit, the same 8000-point quadrature as orbit.eclipse_fraction
const NPHI = 8000;
const COSPHI = new Float64Array(NPHI);
for (let k = 0; k < NPHI; k++) COSPHI[k] = Math.cos(2 * Math.PI * k / NPHI);
export function eclipseFraction(h, bDeg, K) {
  const R = K.R, a = R + h, cb = Math.cos(Math.abs(bDeg) * DEG);
  const L = R * AU_KM / (R_SUN_KM - R);
  let n = 0;
  for (let k = 0; k < NPHI; k++) {
    const x = -a * cb * COSPHI[k];
    if (x <= 0) continue;
    const rho = Math.sqrt(a * a - (a * cb * COSPHI[k]) ** 2);
    if (rho < R * (1 - x / L)) n++;
  }
  return n / NPHI;
}
// the eclipse threshold for the conical umbra (bisection on eclipseFraction > 0)
export function betaStarConeDeg(h, K) {
  let lo = 50, hi = 75;
  for (let i = 0; i < 40; i++) { const m = 0.5 * (lo + hi); if (eclipseFraction(h, m, K) > 0) lo = m; else hi = m; }
  return 0.5 * (lo + hi);
}

// ------------------------------------------------------------------ propagator
// Circular orbit, mean elements, J2 secular node and argument-of-latitude rates.
// u0Deg is the argument of latitude at epochMs; raan0 follows the LTAN rule at the epoch (orbit.contacts does the same).
export function makeOrbit({ hKm, iDeg, ltanH, epochMs, u0Deg = 0, K, j2Along = true }) {
  const a = K.R + hKm, n0 = Math.sqrt(K.MU / a ** 3), q2 = (K.R / a) ** 2, ci = Math.cos(iDeg * DEG), si = Math.sin(iDeg * DEG);
  const raanDot = -1.5 * K.J2 * n0 * q2 * ci;                                   // rad/s
  const uDot = j2Along ? n0 * (1 + 0.75 * K.J2 * q2 * (8 * ci * ci - 2)) : n0;  // rad/s, Eckstein-Hechler first-order term
  const raan0 = ((meanSunRaDeg(jdFromMs(epochMs)) + (ltanH - 12) * 15) % 360 + 360) % 360 * DEG;
  const o = { hKm, a, n0, uDot, raanDot, raan0, iDeg, ci, si, epochMs, u0: u0Deg * DEG, ltanH };
  // ECI (mean of date) position and velocity, km and km/s
  o.state = (ms, r, v) => {
    const dt = (ms - epochMs) / 1000;
    const u = o.u0 + uDot * dt, O = raan0 + raanDot * dt;
    const cu = Math.cos(u), su = Math.sin(u), cO = Math.cos(O), sO = Math.sin(O);
    r[0] = a * (cO * cu - sO * su * ci); r[1] = a * (sO * cu + cO * su * ci); r[2] = a * su * si;
    if (v) {
      v[0] = uDot * a * (-cO * su - sO * cu * ci) + raanDot * a * (-sO * cu - cO * su * ci);
      v[1] = uDot * a * (-sO * su + cO * cu * ci) + raanDot * a * (cO * cu - sO * su * ci);
      v[2] = uDot * a * cu * si;
    }
    return O;
  };
  o.normal = (ms) => {   // unit orbit normal h = r x v
    const O = raan0 + raanDot * (ms - epochMs) / 1000;
    return [si * Math.sin(O), -si * Math.cos(O), ci];
  };
  return o;
}

// ECI to Earth-fixed by GMST (nutation and polar motion ignored: under 0.5 km at the ground)
export function eciToEcef(r, jd, out) {
  const th = gmstRad(jd), c = Math.cos(th), s = Math.sin(th);
  out[0] = c * r[0] + s * r[1]; out[1] = -s * r[0] + c * r[1]; out[2] = r[2];
  return out;
}

// ------------------------------------------------------------------ stations
export function station(name, latDeg, lonDeg, altM, R) {
  const f = WGS84_F, e2 = f * (2 - f), la = latDeg * DEG, lo = lonDeg * DEG, h = altM / 1000;
  const N = R / Math.sqrt(1 - e2 * Math.sin(la) ** 2);
  const ecef = [(N + h) * Math.cos(la) * Math.cos(lo), (N + h) * Math.cos(la) * Math.sin(lo), (N * (1 - e2) + h) * Math.sin(la)];
  const E = [-Math.sin(lo), Math.cos(lo), 0];
  const Nn = [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)];
  const U = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
  return { name, lat: latDeg, lon: lonDeg, altM, ecef, E, N: Nn, U };
}
// elevation, azimuth (deg) and range (km) of an Earth-fixed position seen from a station
export function look(st, rEcef, out = {}) {
  const dx = rEcef[0] - st.ecef[0], dy = rEcef[1] - st.ecef[1], dz = rEcef[2] - st.ecef[2];
  const rng = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const u = (dx * st.U[0] + dy * st.U[1] + dz * st.U[2]) / rng;
  const e = dx * st.E[0] + dy * st.E[1];
  const n = dx * st.N[0] + dy * st.N[1] + dz * st.N[2];
  out.el = Math.asin(u) / DEG; out.az = ((Math.atan2(e, n) / DEG) + 360) % 360; out.range = rng;
  return out;
}

// ------------------------------------------------------------------ passes
// Sample elevation every stepS from startMs for durS and find passes. Statistics use exactly the edge
// rule of orbit.contacts (sample counts times the step); AOS and LOS are also interpolated for display.
export function findPasses(orb, stations, startMs, durS, stepS, maskDeg) {
  const n = Math.floor(durS / stepS);
  const r = [0, 0, 0], re = [0, 0, 0], lk = {};
  const el = stations.map(() => new Float32Array(n));
  for (let j = 0; j < n; j++) {
    const ms = startMs + j * stepS * 1000;
    orb.state(ms, r);
    eciToEcef(r, jdFromMs(ms), re);
    for (let k = 0; k < stations.length; k++) el[k][j] = look(stations[k], re, lk).el;
  }
  return stations.map((st, k) => {
    const e = el[k], up = (j) => e[j] >= maskDeg;
    const starts = [], ends = [];
    if (up(0)) starts.push(0);
    for (let j = 1; j < n; j++) { if (up(j) && !up(j - 1)) starts.push(j); if (!up(j) && up(j - 1)) ends.push(j); }
    if (up(n - 1)) ends.push(n);
    const m = Math.min(starts.length, ends.length), passes = [];
    for (let p = 0; p < m; p++) {
      const s = starts[p], f = ends[p];
      let pk = -90, ipk = s;
      for (let j = s; j < f; j++) if (e[j] > pk) { pk = e[j]; ipk = j; }
      const aos = s > 0 ? (s - 1) + (maskDeg - e[s - 1]) / (e[s] - e[s - 1]) : 0;
      const los = f < n ? (f - 1) + (maskDeg - e[f - 1]) / (e[f] - e[f - 1]) : n - 1;
      passes.push({ station: st.name, i0: s, i1: f, durS: (f - s) * stepS, peakEl: pk,
        aosMs: startMs + aos * stepS * 1000, losMs: startMs + los * stepS * 1000, tcaMs: startMs + ipk * stepS * 1000 });
    }
    return { station: st.name, el: e, passes, stepS, startMs, n };
  });
}
export function passStats(res, days) {
  const p = res.passes, m = p.length;
  const sum = p.reduce((a, x) => a + x.durS, 0);
  return { passes_per_day: m / days, mean_pass_s: m ? sum / m : 0, max_pass_s: m ? Math.max(...p.map((x) => x.durS)) : 0,
    contact_min_per_day: sum / 60 / days, mean_peak_el_deg: m ? p.reduce((a, x) => a + x.peakEl, 0) / m : 0 };
}

// ------------------------------------------------------------------ shadow
// conical shadow test from apparent radii (Montenbruck and Gill 3.4.2, as orbit.year_orekit): 0 sunlit, 1 penumbra, 2 umbra
export function shadowState(r, sunU, sunRkm, Re) {
  const sx = sunU[0] * sunRkm - r[0], sy = sunU[1] * sunRkm - r[1], sz = sunU[2] * sunRkm - r[2];
  const ds = Math.sqrt(sx * sx + sy * sy + sz * sz), dr = Math.sqrt(r[0] * r[0] + r[1] * r[1] + r[2] * r[2]);
  const a = Math.asin(R_SUN_KM / ds), b = Math.asin(Re / dr);
  const c = Math.acos(Math.max(-1, Math.min(1, -(r[0] * sx + r[1] * sy + r[2] * sz) / (dr * ds))));
  if (c < b - a && b > a) return 2;
  if (c < a + b) return 1;
  return 0;
}

// Earth central angle (deg) from the sub-satellite point to where the satellite is seen at elevation el (spherical Earth)
export function centralAngleDeg(elDeg, h, R) {
  const eta = Math.asin(R * Math.cos(elDeg * DEG) / (R + h));
  return 90 - elDeg - eta / DEG;
}
export const nadirAngleDeg = (elDeg, h, R) => Math.asin(R * Math.cos(elDeg * DEG) / (R + h)) / DEG;
