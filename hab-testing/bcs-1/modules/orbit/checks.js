// JS-versus-Python agreement for the Orbit and Link view. Every reference value is read from a data file written by the
// study's own Python (data/bundle.json and data/link_tables.json); nothing here is hard-coded except the check limits,
// which are stated next to each result. A deliberate break (wrong inclination, or EIRP 10 dB low, the same breaks the
// Python scripts use; or 'delta0', the grazing-pass band of the contact comparison set to zero) must turn checks red.
// No em dash anywhere (project rule).
import * as A from './astro.js';
import { evalLink } from './link.js';

export const STUDY_EPOCH_MS = Date.UTC(2028, 8, 1);   // 2028-09-01 00:00 UTC, the epoch of orbit.contacts

function yearSeries(h, ltan, iDeg, K, jd0, n) {
  const beta = new Float64Array(n), ecl = new Float64Array(n), T = A.periodS(h, K) / 60;
  for (let k = 0; k < n; k++) { beta[k] = A.betaDeg(h, ltan, jd0 + k, iDeg); ecl[k] = A.eclipseFraction(h, beta[k], K) * T; }
  return { beta, ecl };
}

// Volume by the study's method: sum of rate over every 10 s sample at or above the mask, per day.
export function dailyVolumesGB(passRes, tables, h, R, opts = {}) {
  const out = {};
  for (const r of passRes) {
    for (const [name, L0] of Object.entries(opts.links || tables.links)) {
      const L = opts.eirpShift ? { ...L0, eirp: L0.eirp + opts.eirpShift } : L0;
      const atm = tables.atm[r.station][name];
      let tot = 0;
      for (let j = 0; j < r.n; j++) {
        const e = r.el[j];
        if (e >= 10) {
          const adj = opts.gainAdj ? opts.gainAdj(name, e) : 0;
          tot += evalLink(L, e, h, R, atm, tables.modcod, { gainAdjDb: adj }).rate * r.stepS;
        }
      }
      out[`${r.station} ${name}`] = tot / 8 / 1e9 / (r.n * r.stepS / 86400);
    }
  }
  return out;
}

export function runChecks({ data, tables, K, stations, breakMode = 'none' }) {
  const rows = [];
  const add = (group, label, js, py, diff, limit, pass, unit = '') => rows.push({ group, label, js, py, diff, limit, pass, unit });
  // the current design point (data.orbit.current, sim/build_site_data.py) and the Python references exported for the same orbit
  // (link_tables.json sso and orekit, site/modules/orbit/export_link_tables.py, which reads data/design.json)
  const cur = data.orbit.current, h = cur.h_km, LT = cur.ltan_h;
  const study = { period_min: tables.sso.period_min, beta_star_deg: tables.sso.beta_star_deg };
  const iStudy = tables.sso.inclination_deg;
  const iUse = breakMode === 'inclination' ? iStudy - 1.0 : iStudy;

  // ---------------- orbit closed forms
  const iJs = A.ssoInclinationDeg(h, K);
  add('Orbit', 'SSO inclination, J2 closed form', iJs, iStudy, iJs - iStudy, 0.001, Math.abs(iJs - iStudy) < 0.001, 'deg');
  const TJs = A.periodS(h, K) / 60;
  add('Orbit', 'Orbital period', TJs, study.period_min, TJs - study.period_min, 0.001, Math.abs(TJs - study.period_min) < 0.001, 'min');
  const nod = A.nodalRateDegDay(h, iUse, K);
  add('Orbit', 'Nodal rate (J2) vs Sun mean motion [P]', nod, K.SUN_RATE, nod - K.SUN_RATE, 0.005, Math.abs(nod - K.SUN_RATE) < 0.005, 'deg/day');
  const ok = tables.orekit;
  if (ok) {
    const dn = nod - ok.nodal_rate_numerical_deg_day;
    add('Orbit', 'Nodal rate (J2) vs Orekit numerical, 8x8 gravity, Sun, Moon', nod, ok.nodal_rate_numerical_deg_day, dn, 0.005, Math.abs(dn) < 0.005, 'deg/day');
  }
  const bs = A.betaStarDeg(h, K);
  add('Orbit', 'Eclipse threshold beta* (cylinder)', bs, study.beta_star_deg, bs - study.beta_star_deg, 0.001, Math.abs(bs - study.beta_star_deg) < 0.001, 'deg');

  // beta and eclipse for every day of 2028 vs the Python closed form
  const y = tables.year_2028, jd2028 = A.jdFromYmd(2028, 1, 1) + 0.5;
  const ys = yearSeries(h, LT, iUse, K, jd2028, y.beta_deg.length);
  let db = 0, de = 0;
  for (let k = 0; k < y.beta_deg.length; k++) { db = Math.max(db, Math.abs(ys.beta[k] - y.beta_deg[k])); de = Math.max(de, Math.abs(ys.ecl[k] - y.eclipse_min[k])); }
  add('Orbit', 'Beta angle, every day of 2028, max difference', db, 0, db, 0.01, db < 0.01, 'deg');
  add('Orbit', 'Eclipse per orbit, every day of 2028, max difference', de, 0, de, 0.05, de < 0.05, 'min');

  // the study year (1 June 2028, 365 days) with an interpolated eclipse table (the orbit_study.metrics method) against the exact
  // conical-umbra closed form of sim/orbit.py (data.orbit.current)
  const tb = new Float64Array(1801), tf = new Float64Array(1801);
  for (let k = 0; k < 1801; k++) { tb[k] = 90 * k / 1800; tf[k] = A.eclipseFraction(h, tb[k], K); }
  const jdS = A.jdFromYmd(2028, 6, 1) + 0.5, T = A.periodS(h, K) / 60;
  let nEcl = 0, maxE = 0, sunlit = 0;
  for (let k = 0; k < 365; k++) {
    const b = Math.abs(A.betaDeg(h, LT, jdS + k, iUse));
    const i = Math.min(1799, Math.floor(b / 0.05)), t = (b - tb[i]) / 0.05, fe = tf[i] + t * (tf[i + 1] - tf[i]);
    if (fe > 0) nEcl++; maxE = Math.max(maxE, fe * T); sunlit += 1 - fe;
  }
  sunlit /= 365;
  const s6 = { days_with_eclipse: cur.days_with_eclipse, max_ecl_min: cur.ecl_max_min, mean_sunlit: cur.sunlit_frac_mean };
  add('Orbit', 'Study year: days with eclipse', nEcl, s6.days_with_eclipse, nEcl - s6.days_with_eclipse, 0, nEcl === s6.days_with_eclipse, 'days');
  add('Orbit', 'Study year: longest eclipse', maxE, s6.max_ecl_min, maxE - s6.max_ecl_min, 0.05, Math.abs(maxE - s6.max_ecl_min) < 0.05, 'min');
  add('Orbit', 'Study year: mean sunlit fraction', sunlit * 100, s6.mean_sunlit * 100, (sunlit - s6.mean_sunlit) * 100, 0.05, Math.abs(sunlit - s6.mean_sunlit) * 100 < 0.05, '%');

  // ---------------- propagator and contacts vs Orekit (7 days from 2028-09-01 00:00 UTC, 10 s, 10 deg mask)
  const orb = A.makeOrbit({ hKm: h, iDeg: iUse, ltanH: LT, epochMs: STUDY_EPOCH_MS, K });
  let passRes = null, maxErrKm = NaN;
  if (ok) {
    const r = [0, 0, 0], re = [0, 0, 0];
    let maxErr = 0, sum2 = 0;
    for (const [t, x, yv, z] of ok.itrf_track_km) {
      const ms = STUDY_EPOCH_MS + t * 1000;
      orb.state(ms, r); A.eciToEcef(r, A.jdFromMs(ms), re);
      const e = Math.hypot(re[0] - x, re[1] - yv, re[2] - z);
      maxErr = Math.max(maxErr, e); sum2 += e * e;
    }
    const rms = Math.sqrt(sum2 / ok.itrf_track_km.length);
    maxErrKm = maxErr;
    // 10 s of along-track motion (one sample of the study's 10 s elevation grid) is 75 km at 7.6 km/s
    add('Propagator', 'Position vs Orekit Eckstein-Hechler, 7 days, max', maxErr, 0, maxErr, 75, maxErr < 75, 'km');
    add('Propagator', 'Position vs Orekit Eckstein-Hechler, 7 days, RMS', rms, 0, rms, 75, rms < 75, 'km');
  }
  passRes = A.findPasses(orb, stations, STUDY_EPOCH_MS, 7 * 86400, 10, 10);
  const MASK = 10, DAYS7 = 7;
  // Grazing band. The propagator here has a measured position error against Orekit (maxErr, the row above). A pass whose Orekit peak
  // is within delta of the mask can be gained or lost by that error alone, with
  //   delta_deg = degrees(maxErr_km / rho_mask_km),  rho_mask = sqrt((R + h)^2 - (R cos e)^2) - R sin e  at e = the 10 deg mask
  // (slant range at the mask, spherical Earth of radius R). Pass statistics are compared over the passes whose Orekit peak is at
  // least mask + delta, matched pass by pass; the others are set aside and counted in the labels. The 'delta0' break sets delta to 0.
  let delta = null, rhoMask = null;
  if (ok && Number.isFinite(maxErrKm)) {
    const e = MASK * A.DEG, aR = K.R + h;
    rhoMask = Math.sqrt(aR * aR - (K.R * Math.cos(e)) ** 2) - K.R * Math.sin(e);
    delta = breakMode === 'delta0' ? 0 : maxErrKm / rhoMask / A.DEG;
  }
  const cs = ok ? ok.passes : data.comms.contacts.stations;
  const keyOf = (name) => Object.keys(cs).find((k) => k.startsWith(name));
  const fmt3 = (x) => (Math.round(x * 1000) / 1000).toFixed(3);
  let maxDt = 0, nMatched = 0, nTot = 0, nAside = 0;
  const asideAll = [];
  for (const r of passRes) {
    const py = cs[keyOf(r.station)];
    if (!ok || delta === null) {   // no Orekit passes: the v0.3 summary is the only reference, compared as before
      const st = A.passStats(r, DAYS7);
      add('Contacts', `${r.station}: passes per day`, st.passes_per_day, py.passes_per_day, st.passes_per_day - py.passes_per_day, 0, Math.abs(st.passes_per_day - py.passes_per_day) < 1e-9, '/day');
      add('Contacts', `${r.station}: mean pass length`, st.mean_pass_s, py.mean_pass_s, st.mean_pass_s - py.mean_pass_s, 10, Math.abs(st.mean_pass_s - py.mean_pass_s) <= 10, 's');
      const dc0 = (st.contact_min_per_day - py.contact_min_per_day) / py.contact_min_per_day * 100;
      add('Contacts', `${r.station}: contact time per day`, st.contact_min_per_day, py.contact_min_per_day, dc0, 2, Math.abs(dc0) <= 2, 'min/day');
      add('Contacts', `${r.station}: mean peak elevation`, st.mean_peak_el_deg, py.mean_peak_el_deg, st.mean_peak_el_deg - py.mean_peak_el_deg, 0.5, Math.abs(st.mean_peak_el_deg - py.mean_peak_el_deg) <= 0.5, 'deg');
      continue;
    }
    const thr = MASK + delta;
    const opa = py.start_s.map((t, i) => ({ t, dur: py.duration_s[i], peak: py.peak_el_deg[i], keep: py.peak_el_deg[i] >= thr }));
    // each page pass is matched to the nearest Orekit pass start within 600 s; matched to a set-aside pass, or unmatched and itself
    // below mask + delta, it is set aside too; unmatched and above it, it stays and makes the counts differ
    const jsKeep = [];
    for (const p of r.passes) {
      const t = p.i0 * r.stepS;
      let best = null, bd = Infinity;
      for (const q of opa) { const dd = Math.abs(q.t - t); if (dd < bd) { bd = dd; best = q; } }
      if (best && bd < 600) { if (best.keep) jsKeep.push({ p, q: best, dt: bd }); }
      else if (p.peakEl >= thr) jsKeep.push({ p, q: null, dt: Infinity });
    }
    const pyKeep = opa.filter((q) => q.keep), aside = opa.filter((q) => !q.keep);
    nAside += aside.length;
    for (const q of aside) asideAll.push(`${r.station} peak ${fmt3(q.peak)} deg, ${q.dur.toFixed(0)} s`);
    const asideTxt = aside.length ? `${aside.length} grazing pass${aside.length > 1 ? 'es' : ''} (Orekit peak ${aside.map((q) => fmt3(q.peak)).join(', ')} deg) set aside` : 'none set aside';
    const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const jsN = jsKeep.length / DAYS7, pyN = pyKeep.length / DAYS7;
    const jsDur = jsKeep.map((x) => x.p.durS), pyDur = pyKeep.map((q) => q.dur);
    add('Contacts', `${r.station}: passes per day, Orekit peak at least ${fmt3(thr)} deg (${asideTxt})`, jsN, pyN, jsN - pyN, 0, jsKeep.length === pyKeep.length, '/day');
    add('Contacts', `${r.station}: mean pass length, same passes`, mean(jsDur), mean(pyDur), mean(jsDur) - mean(pyDur), 10, Math.abs(mean(jsDur) - mean(pyDur)) <= 10, 's');
    const cJ = jsDur.reduce((x, y) => x + y, 0) / 60 / DAYS7, cP = pyDur.reduce((x, y) => x + y, 0) / 60 / DAYS7, dc = cP ? (cJ - cP) / cP * 100 : 0;
    add('Contacts', `${r.station}: contact time per day, same passes`, cJ, cP, dc, 2, Math.abs(dc) <= 2, 'min/day');
    const pkJ = mean(jsKeep.map((x) => x.p.peakEl)), pkP = mean(pyKeep.map((q) => q.peak));
    add('Contacts', `${r.station}: mean peak elevation, same passes`, pkJ, pkP, pkJ - pkP, 0.5, Math.abs(pkJ - pkP) <= 0.5, 'deg');
    nTot += pyKeep.length;
    for (const q of pyKeep) {
      const m = jsKeep.find((x) => x.q === q);
      if (m) { nMatched++; maxDt = Math.max(maxDt, m.dt); }
    }
  }
  if (ok && delta !== null) add('Contacts', `Pass start times, ${nMatched} of ${nTot} Orekit passes matched, max difference; passes with an Orekit peak under 10 + delta deg set aside: ${nAside}` +
    `${nAside ? ' (' + asideAll.join('; ') + ')' : ''}; delta = degrees(maxErr / rho_mask) = degrees(${maxErrKm.toFixed(2)} km / ${rhoMask.toFixed(1)} km) = ${delta.toFixed(3)} deg, ` +
    `rho_mask = sqrt((R + h)^2 - (R cos 10 deg)^2) - R sin 10 deg at h = ${h} km${breakMode === 'delta0' ? ' (BREAK: delta set to 0)' : ''}`, maxDt, 0, maxDt, 20, maxDt <= 20 && nMatched === nTot, 's');
  else if (ok) add('Contacts', 'Pass start times', 0, 0, 0, 20, false, 's');

  // ---------------- link budget vs link_budget.rate_bps (three stations, every reference elevation)
  const eShift = breakMode === 'eirp' ? -10 : 0;
  const linkRows = [];
  let maxCn0 = 0, nRateBad = 0, nRef = 0;
  for (const st of Object.keys(tables.reference)) {
    for (const [name, refs] of Object.entries(tables.reference[st])) {
      const L = { ...tables.links[name], eirp: tables.links[name].eirp + eShift };
      for (const ref of refs) {
        const r = evalLink(L, ref.el, h, K.R, tables.atm[st][name], tables.modcod, { marginDb: tables.margin_db });
        const d = r.cn0 - ref.cn0_dbhz;
        maxCn0 = Math.max(maxCn0, Math.abs(d)); nRef++;
        if (Math.abs(r.rate - ref.rate_bps) > 1) nRateBad++;
        if (st === 'Solapur' && [10, 20, 45, 90].includes(ref.el)) linkRows.push({ link: name, el: ref.el, js: r.rate, py: ref.rate_bps, cn0: r.cn0, cn0py: ref.cn0_dbhz, atm: r.atm, atmPy: ref.atm_db });
      }
    }
  }
  add('Link', `C/N0, ${nRef} cases (3 links, 3 stations, ${tables.ref_elevations.length} elevations), max difference`, maxCn0, 0, maxCn0, 0.01, maxCn0 < 0.01, 'dB');
  add('Link', `Achievable rate, ${nRef} cases, mismatches over 1 bit/s`, nRateBad, 0, nRateBad, 0, nRateBad === 0, 'cases');

  // ---------------- daily volume, JS passes vs Orekit passes (both through rate_bps)
  const vol = dailyVolumesGB(passRes, tables, h, K.R, { eirpShift: eShift });
  if (ok) {
    for (const [k, py] of Object.entries(ok.daily_GB)) {
      const js = vol[k], d = (js - py) / py * 100;
      add('Volume', `${k}`, js, py, d, 3, Math.abs(d) <= 3, 'GB/day');
    }
  }
  const lk = data.comms.link, bpt = lk.assumptions.bytes_per_token, comp = lk.assumptions.compression;
  const need = lk.gpu_tokens_day / comp * bpt * 8 / 86400 / 1e3;
  add('Volume', 'Continuous uplink that saturates the GPU', need, lk.uplink_rate_needed_to_saturate_GPU_kbps, need - lk.uplink_rate_needed_to_saturate_GPU_kbps, 0.01, Math.abs(need - lk.uplink_rate_needed_to_saturate_GPU_kbps) < 0.01, 'kbps');

  return { rows, linkRows, passRes, volumes: vol, orbit: orb, nPass: rows.filter((r) => r.pass).length, nFail: rows.filter((r) => !r.pass).length };
}
