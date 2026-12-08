// Link budget for the Orbit and Link view: a line-by-line port of satellite/sim/link_budget.py (rate_bps, fspl_db, slant_km)
// fed with the ITU-R attenuation tables that export_link_tables.py computed with the real Python model (itur).
// No em dash anywhere (project rule).
import { DEG } from './astro.js';

export const K_DBW = -228.6;      // [P] Boltzmann constant, dBW/K/Hz (link_budget.K_DBW)
export const C_MS = 299792458.0;  // [P]
// modcod names for the MODCOD table of link_budget.py; table and names are from memory of ETSI EN 302 307 [A]
export const MODCOD_NAMES = ['QPSK 1/4', 'QPSK 1/2', 'QPSK 3/4', '8PSK 2/3', '8PSK 3/4', '16APSK 3/4', '32APSK 4/5'];

export const fsplDb = (dKm, fGhz) => 20 * Math.log10(4 * Math.PI * dKm * 1e3 * fGhz * 1e9 / C_MS);
export function slantKm(elDeg, h, R) {
  const e = elDeg * DEG;
  return Math.sqrt((R + h) ** 2 - (R * Math.cos(e)) ** 2) - R * Math.sin(e);
}
// numpy.interp semantics: clamped at both ends
export function interp(x, xs, ys) {
  if (x <= xs[0]) return ys[0];
  const n = xs.length;
  if (x >= xs[n - 1]) return ys[n - 1];
  let i = 1; while (xs[i] < x) i++;
  const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[i - 1] + t * (ys[i] - ys[i - 1]);
}

// Editable decomposition of the LINKS table. The Python builds eirp and gt from exactly these numbers:
//   S-band down eirp = 10 log10(2.0) + 3.0 - 1.0, X-band down eirp = 10 log10(2.0) + 9.0 - 1.0,
//   S-band up eirp = 10 log10(100) + 34 - 1, S-band up gt = 3.0 - 10 log10(450).
// Tags follow the link_budget.py header: radios, powers and gains [A]; transmitter powers sit inside the research/07 s11 ranges [S].
export function defaultInputs(L) {
  return {
    'S-band down': { dir: 'down', f: L['S-band down'].f, ptxW: 2.0, gtxDbi: 3.0, lossDb: 1.0, gtDbK: L['S-band down'].gt, bwHz: L['S-band down'].bw, rmax: L['S-band down'].rmax, p: L['S-band down'].p },
    'X-band down': { dir: 'down', f: L['X-band down'].f, ptxW: 2.0, gtxDbi: 9.0, lossDb: 1.0, gtDbK: L['X-band down'].gt, bwHz: L['X-band down'].bw, rmax: L['X-band down'].rmax, p: L['X-band down'].p },
    'S-band up': { dir: 'up', f: L['S-band up'].f, ptxW: 100.0, gtxDbi: 34.0, lossDb: 1.0, grxDbi: 3.0, tsysK: 450.0, bwHz: L['S-band up'].bw, rmax: L['S-band up'].rmax, p: L['S-band up'].p },
  };
}
export function linkFromInputs(x) {
  const eirp = 10 * Math.log10(x.ptxW) + x.gtxDbi - x.lossDb;
  const gt = x.dir === 'up' ? x.grxDbi - 10 * Math.log10(x.tsysK) : x.gtDbK;
  return { f: x.f, eirp, gt, bw: x.bwHz, rmax: x.rmax, p: x.p };
}

// rate_bps of link_budget.py, returning every intermediate term. opts.gainAdjDb applies a satellite antenna pattern
// correction (0 in the Python model, which holds the satellite gain constant over the pass).
export function evalLink(L, el, h, R, atm, modcod, opts = {}) {
  const margin = opts.marginDb ?? 3.0, pol = opts.polDb ?? 1.0, roll = opts.rolloff ?? 0.2, adj = opts.gainAdjDb ?? 0;
  const d = slantKm(el, h, R);
  const fs = fsplDb(d, L.f);
  const a = interp(el, atm.els, atm.total_db);
  const cn0 = L.eirp + adj + L.gt - fs - a - pol - K_DBW;
  const rs = L.bw / (1 + roll);
  const esn0 = cn0 - 10 * Math.log10(rs) - margin;
  let best = 0, idx = -1;
  for (let k = 0; k < modcod.length; k++) if (esn0 >= modcod[k][1]) { best = modcod[k][0]; idx = k; }
  const rate = Math.min(best * rs, L.rmax);
  // excess above the threshold of the modcod in use (or deficit to the lowest one), dB
  const excess = idx >= 0 ? esn0 - modcod[idx][1] : esn0 - modcod[0][1];
  return { slant: d, fspl: fs, atm: a, cn0, rs, esn0, modIdx: idx, eff: best, rate, capped: best * rs > L.rmax, excess };
}

// cos^n pattern of a nadir-pointing patch [A]: G(theta) = G0 + 10 n log10(cos theta) dBi for theta < 90 deg.
// For a pattern confined to the forward hemisphere the directivity is 2 (n + 1), so a peak gain G0 (efficiency 1 [A]) fixes n.
export const nFromPeak = (g0Dbi) => Math.max(0, Math.pow(10, g0Dbi / 10) / 2 - 1);
export function patternDb(thetaDeg, n) {
  const c = Math.cos(thetaDeg * DEG);
  return c <= 1e-6 ? -60 : 10 * n * Math.log10(c);
}
