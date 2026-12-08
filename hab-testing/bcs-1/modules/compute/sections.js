// Compute view sections: throughput against power cap and the cap sweep (E3), radiation (dose and single events), the known-answer
// test, the fault table, link volumes and the one honest comparison. Every number is read from data or computed here and tagged.
// No em dash anywhere (project rule).
import { COL, fmtN, sgn } from '../thermal/common.js';
import { relThroughput, makeCase, makeOrbit, simulate } from '../thermal/sim.js';

// ==================================================================== throughput and the cap sweep
export function createThroughput(host, ctx, ref) {
  const { el, tag } = ctx.ui;
  const TP = ref.throughput, d0 = ref.design_used, E3 = ctx.data.mission.study.e3;
  const grid = el('div', { class: 'bx-grid bx-g-2' });
  host.append(grid);
  // (a) relative throughput and tokens per joule
  const c1 = el('div', { class: 'bx-card' });
  grid.append(c1);
  const caps = []; for (let c = 200; c <= 700; c += 5) caps.push(c);
  const inf = caps.map((c) => relThroughput(TP, c, 'inf')), trn = caps.map((c) => relThroughput(TP, c, 'train'));
  const tpj = caps.map((c, i) => inf[i] * TP.tok_ref / c), tpjM = caps.map((c, i) => inf[i] * TP.tok_ref / (c + d0.host_w + d0.storage_net_w));
  const iG = tpj.indexOf(Math.max(...tpj)), iM = tpjM.indexOf(Math.max(...tpjM));
  const b1 = el('div'), b2 = el('div');
  c1.append(el('h3', {}, 'Throughput against the power cap (measured, SXM-class H100)'), b1,
    el('div', { class: 'bx-legend' }, el('span', {}, el('i', { style: { background: COL.violet } }), 'LLM inference (SGLang, LLaMA 3 8B)'), el('span', {}, el('i', { style: { background: COL.dim } }), 'LLM pre-training (LitGPT)'), el('span', {}, el('i', { style: { background: 'rgba(76,201,255,0.25)' } }), 'H100 NVL settable range 200 to 400 W')),
    el('div', { class: 'bx-faint' }, TP.source_rel, '. Lines between the six measured caps are linear, as in the simulator.'),
    el('h3', { style: { marginTop: '12px' } }, 'Tokens per joule: where the GPU is most efficient'), b2,
    el('div', { class: 'bx-legend' }, el('span', {}, el('i', { style: { background: COL.ok } }), 'GPU only'), el('span', {}, el('i', { style: { background: COL.sun } }), `GPU plus host and storage (${d0.host_w + d0.storage_net_w} W) `)),
    el('div', { class: 'bx-faint' }, `relative throughput x ${fmtN(TP.tok_ref, 0)} tokens/s / power `, tag('C'), `. ${TP.source_tok}. ${TP.transfer}.`),
    el('div', { class: 'bx-note' }, `Energy per token is lowest at ${caps[iG]} W for the GPU alone (${fmtN(tpj[iG], 1)} tokens/J) and at ${caps[iM]} W once the ${d0.host_w + d0.storage_net_w} W of host and storage are charged (${fmtN(tpjM[iM], 1)} tokens/J) `, tag('C'), `. At the ${d0.gpu_cap_w} W NVL limit the GPU makes ${fmtN(100 * relThroughput(TP, d0.gpu_cap_w) / relThroughput(TP, 700), 1)} % of its 700 W SXM throughput for ${fmtN(100 * d0.gpu_cap_w / 700, 0)} % of the power.`));
  const p1 = ctx.plot.line(b1, { height: 170, xlabel: 'power cap (W)', ylabel: 'relative', xlim: [200, 700], ylim: [0, 1.05], fmtX: (x) => x.toFixed(0) + ' W', fmtY: (y) => y.toFixed(3),
    bands: [{ x0: 200, x1: 400, color: 'rgba(78,121,167,0.08)' }], vlines: [{ x: d0.gpu_cap_w, color: COL.die }],
    series: [{ x: caps, y: trn, color: COL.dim, width: 1.2, label: 'training' }, { x: caps, y: inf, color: COL.violet, label: 'inference' },
      { x: TP.caps_w, y: TP.rel_inf, color: COL.violet, points: true, r: 3, width: 0 }] });
  const p2 = ctx.plot.line(b2, { height: 150, xlabel: 'power cap (W)', ylabel: 'tokens/J', xlim: [200, 700], fmtX: (x) => x.toFixed(0) + ' W', fmtY: (y) => y.toFixed(2),
    bands: [{ x0: 200, x1: 400, color: 'rgba(78,121,167,0.08)' }], vlines: [{ x: d0.gpu_cap_w, color: COL.die }],
    series: [{ x: caps, y: tpj, color: COL.ok, label: 'GPU only' }, { x: caps, y: tpjM, color: COL.sun, label: 'GPU + host' }] });
  // (b) the cap sweep: satellites re-sized for every cap
  const c2 = el('div', { class: 'bx-card' });
  grid.append(c2);
  const ok = E3.filter((r) => !(r.radiator_m2 >= 1.55 || r.Tj_max > 82.0)), bad = E3.filter((r) => r.radiator_m2 >= 1.55 || r.Tj_max > 82.0);
  const kgBest = ok.reduce((a, b) => (b.tokens_day_per_kg > a.tokens_day_per_kg ? b : a)), kjBest = ok.reduce((a, b) => (b.tokens_per_kJ > a.tokens_per_kJ ? b : a));
  const r400 = E3.find((r) => r.cap === d0.gpu_cap_w);
  const b3 = el('div'), b4 = el('div'), b5 = el('div'), b6 = el('div');
  c2.append(el('h3', {}, 'The cap sweep (E3): every cap gets its own array and radiator'),
    el('div', { class: 'bx-plotlab' }, el('b', {}, 'Tokens per day (year mean, 10^9)'), el('span', {}, 'hollow: radiator hit the 1.6 m2 search limit or die above 82 C; a lower bound')), b3,
    el('div', { class: 'bx-plotlab' }, el('b', {}, 'Satellite mass with margin (kg)')), b4,
    el('div', { class: 'bx-plotlab' }, el('b', {}, 'Tokens per day per kg of satellite (10^6)')), b5,
    el('div', { class: 'bx-plotlab' }, el('b', {}, 'Tokens per kJ of module energy (GPU, host, storage)')), b6,
    el('div', { class: 'bx-note' }, `Energy-optimal and mass-optimal are different caps. Tokens per kilojoule of module energy peak at ${kjBest.cap} W (${fmtN(kjBest.tokens_per_kJ, 0)} tokens/kJ); tokens per day per kilogram of satellite peak at ${kgBest.cap} W (${fmtN(kgBest.tokens_day_per_kg / 1e6, 2)} M/day/kg) `, tag('C'),
      `. In orbit energy is not bought per kilojoule: it is paid once, as array, radiator and battery mass. Past the energy optimum each extra watt still adds tokens faster than the fixed mass of bus, vault and structure grows, so the cap that maximises output per kilogram is higher. The H100 NVL cannot go past ${d0.gpu_cap_w} W; at that cap the sweep gives ${fmtN(r400.tokens_day_per_kg / 1e6, 2)} M/day/kg, ${fmtN(100 * r400.tokens_day_per_kg / kgBest.tokens_day_per_kg, 1)} % of the best.`),
    el('div', { class: 'bx-faint' }, `mission_study.e3: power-follow controller, ${ctx.data.mission.days.length} sample days (mission_study.DAYS), radiator sized for an 80 C die, array by closed form `, tag('C'),
      `. E3 is a v0.3 study (560 km, LTAN 06:00, nadir, PCM): its 400 W row weighs ${fmtN(r400.mass_kg, 1)} kg against ${fmtN(ctx.data.design.mass_total_kg, 1)} kg in the v${ctx.data.design.version} design.json. It was not re-run for v${ctx.data.design.version}.`));
  const x = (rs) => rs.map((r) => r.cap);
  const mk = (box, key, scale, col, h) => ctx.plot.line(box, { height: h, xlim: [180, 720], fmtX: (v) => v.toFixed(0) + ' W', fmtY: (v) => v.toFixed(2), pad: { l: 46, r: 10, t: 8, b: 18 },
    vlines: [{ x: d0.gpu_cap_w, color: COL.die }],
    series: [{ x: x(ok), y: ok.map((r) => r[key] / scale), color: col, points: true, r: 3, label: key, unit: '' }, { x: x(bad), y: bad.map((r) => r[key] / scale), color: 'rgba(26,30,35,0.32)', points: true, r: 3, width: 0, dash: [3, 3], label: key + ' (limit hit)' }] });
  const p3 = mk(b3, 'tokens_day', 1e9, COL.violet, 110);
  const p4 = mk(b4, 'mass_kg', 1, COL.acc, 100);
  const p5 = mk(b5, 'tokens_day_per_kg', 1e6, COL.ok, 100);
  const p6 = ctx.plot.line(b6, { height: 118, xlim: [180, 720], xlabel: 'GPU power cap (W)', fmtX: (v) => v.toFixed(0) + ' W', fmtY: (v) => v.toFixed(0), vlines: [{ x: d0.gpu_cap_w, color: COL.die }],
    series: [{ x: x(ok), y: ok.map((r) => r.tokens_per_kJ), color: COL.sun, points: true, r: 3, label: 'tokens/kJ' }, { x: x(bad), y: bad.map((r) => r.tokens_per_kJ), color: 'rgba(26,30,35,0.32)', points: true, r: 3, width: 0, label: 'tokens/kJ (limit hit)' }] });
  return { destroy() { [p1, p2, p3, p4, p5, p6].forEach((p) => p.destroy()); } };
}

// ==================================================================== radiation
export function createRadiation(host, ctx, ref) {
  const { el, tag, seg } = ctx.ui;
  const RAD = ctx.data.radiation, A = RAD.al, TL = ref.docs.tid_limits, ops = RAD.ops_10mm, meta = RAD.meta;
  const keys = Object.keys(A).sort((a, b) => A[a].mm - A[b].mm);
  const mm = keys.map((k) => A[k].mm);
  const grid = el('div', { class: 'bx-grid bx-g-2' });
  host.append(grid);
  const c1 = el('div', { class: 'bx-card' });
  grid.append(c1);
  const k10 = keys.find((k) => A[k].mm === 10), ratio = A[k10].dose / A[k10].dose_native;
  const VMM = ctx.data.design.vault_al_mm, kV = keys.find((k) => A[k].mm === VMM) || k10;   // the design's vault wall (v0.5: 5 mm; v0.3: 10 mm)
  const perYr = TL.hbm_first_irregularity_rad / TL.years;
  const b1 = el('div');
  c1.append(el('h3', {}, 'Total ionising dose behind an aluminium shell (Geant4, AP-8 / AE-8)'), b1,
    el('div', { class: 'bx-legend' }, el('span', {}, el('i', { style: { background: COL.bad } }), 'environment file as supplied (IGRF 2028 field)'), el('span', {}, el('i', { style: { background: COL.acc } }), 'model-epoch field (1964 / 1970)'),
      el('span', {}, el('i', { style: { background: '#b8901a' } }), `TPU HBM first irregularity, ${fmtN(TL.hbm_first_irregularity_rad, 0)} rad over ${TL.years} years`)),
    el('div', { class: 'bx-note' }, `The two curves differ by a factor of ${fmtN(ratio, 2)} at 10 mm `, tag('C'), ': that is a choice of magnetic-field epoch for AP-8, not physics, and neither is better established. Both lie inside the factor-2 accuracy of AP-8. Every figure below is given for both.'),
    el('div', { class: 'bx-faint' }, `rad(Si) per year in a 5 mm radius Si sphere at the centre of the shell, 560 km dawn-dusk orbit average (the radiation study's orbit, not re-run for ${ctx.data.design.h_km} km, LTAN 13:00), ${meta.geant4_runs} Geant4 runs `, tag('C'), `. Solid grey line: the ${VMM} mm design wall; dashed: the v0.3 10 mm wall. Limits: ${TL.source}.`));
  const p1 = ctx.plot.line(b1, { height: 210, logY: true, xlabel: 'aluminium thickness (mm)', ylabel: 'rad(Si)/yr', xlim: [0, 26], ylim: [40, 4000], fmtX: (v) => v.toFixed(1) + ' mm', fmtY: (v) => v.toFixed(1),
    hlines: [{ y: perYr, color: '#b8901a', label: `${fmtN(perYr, 0)} rad/yr = 2 krad in 5 yr` }], vlines: [{ x: VMM, color: COL.dim }, { x: 10, color: 'rgba(26,30,35,0.3)' }],
    series: [{ x: mm, y: keys.map((k) => A[k].dose), color: COL.bad, points: true, r: 2.5, label: 'supplied', unit: 'rad/yr' }, { x: mm, y: keys.map((k) => A[k].dose_native), color: COL.acc, points: true, r: 2.5, label: 'model epoch', unit: 'rad/yr' }] });
  // single events
  const c2 = el('div', { class: 'bx-card' });
  grid.append(c2);
  const b2 = el('div');
  c2.append(el('h3', {}, 'Single events per chip-year, scaled from a Google TPU beam test'), b2,
    el('div', { class: 'bx-legend' }, el('span', {}, el('i', { style: { background: COL.violet } }), 'silent data corruption (SDC), central and envelope'), el('span', {}, el('i', { style: { background: COL.acc } }), 'SDC, model-epoch field'), el('span', {}, el('i', { style: { background: COL.sun } }), 'HBM uncorrectable ECC (UECC)')),
    el('div', { class: 'bx-note bad' }, 'Every H100 number here is a transfer from a TPU ', tag('A'), ': no beam or dose measurement of an H100, Hopper or HBM3 part is public. The envelope covers the Weibull shape and the TPU cross-section range only; it does not bound the TPU-to-H100 transfer.'),
    el('div', { class: 'bx-faint' }, 'Trapped protons only; galactic cosmic-ray protons add about ', fmtN(RAD.gcr.Al_10mm.sdc.central, 2), ' SDC per year at 10 mm ', tag('A'), '; heavy ions are not estimated.'));
  const p2 = ctx.plot.line(b2, { height: 190, xlabel: 'aluminium thickness (mm)', ylabel: 'per chip-year', xlim: [0, 26], ylim: [0, 22], fmtX: (v) => v.toFixed(1) + ' mm', fmtY: (v) => v.toFixed(2), vlines: [{ x: VMM, color: COL.dim }, { x: 10, color: 'rgba(26,30,35,0.3)' }],
    series: [{ x: mm, y: keys.map((k) => A[k].sdc.hi), color: 'rgba(123,94,167,0.4)', width: 1, dash: [3, 3], label: 'SDC high' },
      { x: mm, y: keys.map((k) => A[k].sdc.lo), color: 'rgba(123,94,167,0.4)', width: 1, dash: [3, 3], label: 'SDC low' },
      { x: mm, y: keys.map((k) => A[k].sdc.central), color: COL.violet, points: true, r: 2.5, label: 'SDC' },
      { x: mm, y: keys.map((k) => A[k].sdc_native.central), color: COL.acc, width: 1.4, label: 'SDC model epoch' },
      { x: mm, y: keys.map((k) => A[k].uecc.central), color: COL.sun, width: 1.4, label: 'UECC' }] });
  // thickness table
  const c3 = el('div', { class: 'bx-card', style: { gridColumn: '1 / -1' } });
  grid.append(c3);
  const tb = el('div', { class: 'bx-scroll-x' });
  let sel = kV;
  const sg = seg(keys.map((k) => [k, A[k].mm + ' mm']), sel, (v) => { sel = v; draw(); });
  c3.append(el('h3', {}, 'Pick a shell thickness'), sg, tb);
  function draw() {
    const a = A[sel], t = RAD.tid5[sel];
    const tid = a.dose * TL.years, tidN = a.dose_native * TL.years;
    const rows = [
      ['areal density, mass for the 0.17 m2 vault', `${fmtN(a.sigma_gcm2, 3)} g/cm2, ${fmtN(a.mass_kg, 2)} kg`, 'C', ''],
      ['dose per year, supplied / model epoch', `${fmtN(a.dose, 1)} +/- ${fmtN(a.dose_err, 1)} / ${fmtN(a.dose_native, 1)} rad(Si)`, 'C', ''],
      [`${TL.years}-year total dose, supplied / model epoch`, `${fmtN(tid, 0)} / ${fmtN(tidN, 0)} rad(Si)`, 'C', `limit ${fmtN(TL.hbm_first_irregularity_rad, 0)} rad (TPU HBM) [P]`],
      ['margin to the HBM level, supplied / model epoch', `${fmtN(TL.hbm_first_irregularity_rad / tid, 2)} / ${fmtN(TL.hbm_first_irregularity_rad / tidN, 2)}`, 'C', `design margin wanted: ${TL.design_margin} [A]`],
      ['margin to the 15 krad test maximum', `${fmtN(TL.no_hard_failure_rad / tid, 1)} / ${fmtN(TL.no_hard_failure_rad / tidN, 1)}`, 'C', 'no hard failure up to 15 krad [P]'],
      ['silent data corruption per chip-year', `${fmtN(a.sdc.central, 2)} [${fmtN(a.sdc.lo, 2)} to ${fmtN(a.sdc.hi, 2)}], model epoch ${fmtN(a.sdc_native.central, 2)}`, 'A', 'TPU transfer'],
      ['HBM uncorrectable ECC per chip-year', `${fmtN(a.uecc.central, 2)} [${fmtN(a.uecc.lo, 2)} to ${fmtN(a.uecc.hi, 2)}]`, 'A', 'TPU transfer'],
      ['chip crash (SEFI) per chip-year', `${fmtN(a.sefi.central, 3)} [${fmtN(a.sefi.lo, 3)} to ${fmtN(a.sefi.hi, 3)}]`, 'A', 'TPU transfer'],
    ];
    if (t) rows.push(['consistency: stored margin vs 2 krad / 5-yr dose', `${fmtN(t.margin_hbm, 3)} vs ${fmtN(TL.hbm_first_irregularity_rad / t.tid5, 3)}`, 'C', Math.abs(t.margin_hbm - TL.hbm_first_irregularity_rad / t.tid5) < 1e-6 ? 'agree' : 'DISAGREE']);
    tb.replaceChildren(el('table', { class: 'bx-table' }, el('tbody', {}, rows.map(([a1, b, tg, lim]) => el('tr', {}, el('td', {}, a1), el('td', { class: 'num' }, b, ' ', tag(tg)), el('td', { class: 'bx-faint' }, lim))))));
  }
  draw();
  // operations at 10 mm
  const c4 = el('div', { class: 'bx-card', style: { gridColumn: '1 / -1' } });
  grid.append(c4);
  const o = ops;
  c4.append(el('h3', {}, 'What the rates mean in service, 10 mm Al (v0.3 wall), trapped plus GCR'),
    VMM !== 10 ? el('div', { class: 'bx-note' }, `Not re-run for the ${VMM} mm wall: GCR and the service rates were computed only at 2, 10 and 25 mm. Trapped protons alone give ${fmtN(A[kV].sdc.central, 2)} SDC per chip-year at ${VMM} mm against ${fmtN(A[k10].sdc.central, 2)} at 10 mm `, tag('A'), ', so the figures below change by that ratio, ', fmtN(A[kV].sdc.central / A[k10].sdc.central, 2), '.') : null,
    el('div', { class: 'bx-grid bx-g-m' },
    ctx.ui.metric({ label: 'SDC every', value: fmtN(o.central.mtbe_sdc_days, 0), unit: 'days', tag: 'A', limit: `envelope ${fmtN(o.high.mtbe_sdc_days, 0)} to ${fmtN(o.low.mtbe_sdc_days, 0)} days` }),
    ctx.ui.metric({ label: 'HBM UECC every', value: fmtN(o.central.mtbe_uecc_days, 0), unit: 'days', tag: 'A', limit: `${fmtN(o.high.mtbe_uecc_days, 0)} to ${fmtN(o.low.mtbe_uecc_days, 0)} days` }),
    ctx.ui.metric({ label: 'Chip crash every', value: fmtN(o.central.mtbe_sefi_days / 365.25, 0), unit: 'years', tag: 'A' }),
    ctx.ui.metric({ label: 'Service lost to restarts', value: fmtN(o.central.lost_s_per_yr, 0), unit: 's/yr', tag: 'C', limit: `${fmtN(100 * o.central.lost_fraction, 4)} % of an assumed 0.1 % allowance [A]` }),
    ctx.ui.metric({ label: 'Inferences per SDC at 1 Hz', value: fmtN(o.central.inferences_per_sdc_at_1hz / 1e6, 2), unit: 'M', tag: 'C' })),
    el('div', { class: 'bx-faint' }, `Restart budgets ${meta.restart_s.sdc} s per SDC, ${meta.restart_s.uecc} s per UECC, ${meta.restart_s.sefi} s per crash [A]. Trapped-proton events all fall in South Atlantic Anomaly crossings, so they cluster. Restarts are not the cost; undetected corruption is.`));
  return { destroy() { p1.destroy(); p2.destroy(); } };
}

// ==================================================================== known-answer test, faults, link volumes
export function createKat(host, ctx, ref, getTokRate) {
  const { el, tag, slider, seg } = ctx.ui;
  const ops = ctx.data.radiation.ops_10mm, K = ref.docs.kat;
  const grid = el('div', { class: 'bx-grid bx-g-2' });
  host.append(grid);
  const c1 = el('div', { class: 'bx-card' });
  grid.append(c1);
  let P = K.example_period_s, D = 2, env = 'central';
  const out = el('div');
  const sP = slider({ label: 'Known-answer test period', min: 1, max: 3.6, step: 0.01, value: Math.log10(P), fmt: (v) => fmtN(Math.pow(10, v), 0) + ' s', tagged: 'A', onInput: (v) => { P = Math.pow(10, v); draw(); } });
  const sD = slider({ label: 'Time one test takes on the GPU', min: 0.2, max: 10, step: 0.1, value: D, unit: 's', fmt: (v) => v.toFixed(1), tagged: 'A', onInput: (v) => { D = v; draw(); } });
  const sE = seg([['low', 'SDC low'], ['central', 'central'], ['high', 'high']], env, (v) => { env = v; draw(); });
  c1.append(el('h3', {}, 'What a known-answer test buys'),
    el('p', {}, 'ECC sees memory errors; it cannot see a silent corruption in the logic. The defence is a canary: every P seconds the GPU runs an inference whose answer is known, and on a mismatch the host quarantines and re-runs everything since the last good canary.'),
    el('div', { class: 'bx-faint' }, 'Source: ', K.source, '.'),
    sP, sD, el('div', { class: 'bx-faint' }, 'SDC rate (10 mm Al, trapped plus GCR)'), sE, out);
  function draw() {
    const lam = ops[env].sdc, rate = getTokRate();
    const over = D / P, lat = P / 2 + D;
    const tokPer = rate * P / 2, perYr = lam * tokPer, year = 3.15576e7;
    out.replaceChildren(el('table', { class: 'bx-table', style: { marginTop: '8px' } }, el('tbody', {},
      [['GPU time spent on canaries', fmtN(100 * over, 2) + ' %', 'C'],
        ['mean time to catch a persistent corruption', fmtN(lat, 0) + ' s', 'C'],
        ['tokens served wrong per persistent SDC, before the catch', fmtN(tokPer, 0), 'C'],
        [`SDC per year (${env})`, fmtN(lam, 2), 'A'],
        ['tokens re-run per year if every SDC were persistent', fmtN(perYr / 1e6, 2) + ' M', 'C'],
        ['fraction of a year exposed', fmtN(100 * lam * (P / 2) / year, 5) + ' %', 'C']].map(([a, b, tg]) => el('tr', {}, el('td', {}, a), el('td', { class: 'num' }, b, ' ', tag(tg)))))),
    el('div', { class: 'bx-faint' }, `Token rate ${fmtN(rate, 0)} tokens/s, the mean productive rate of the current run `, tag('C'), '. The trade is canary overhead (D / P) against exposure (P / 2).'),
    el('div', { class: 'bx-note' }, 'What it does not catch: a corruption confined to one computation that never repeats passes every canary. What fraction of SDCs are persistent on an H100 is unknown ', tag('U'), '; the "re-run" row assumes all are.'));
  }
  draw();
  const c2 = el('div', { class: 'bx-card' });
  grid.append(c2);
  c2.append(el('h3', {}, `Fault detection and response (D-001), ${ref.docs.faults_note}`),
    el('table', { class: 'bx-table' }, el('thead', {}, el('tr', {}, ['fault', 'detection', 'response'].map((h) => el('th', {}, h)))),
      el('tbody', {}, ref.docs.faults.map(([a, b, c]) => el('tr', {}, el('td', {}, a), el('td', {}, b), el('td', {}, c, ' ', tag(ref.docs.faults_tag)))))),
    el('div', { class: 'bx-faint' }, 'Design intent only: none of these responses is implemented or exercised. Open: the canary interval, the supervisor firmware, host radiation mitigation.'));
  // link volumes
  const LK = ctx.data.comms.link, gpu = LK.gpu_tokens_day, A = LK.assumptions;
  c2.append(el('h3', { style: { marginTop: '14px' } }, 'Can the radio keep the GPU fed?'),
    el('table', { class: 'bx-table' }, el('thead', {}, el('tr', {}, ['link, station', 'GB/day', 'G tokens/day', 'of GPU output'].map((h) => el('th', {}, h)))),
      el('tbody', {}, Object.entries(LK.daily_GB).map(([k, gb]) => { const tok = gb * 1e9 / A.bytes_per_token * A.compression; return el('tr', {}, el('td', {}, k), el('td', { class: 'num' }, fmtN(gb, 2)), el('td', { class: 'num' }, fmtN(tok / 1e9, 2)), el('td', { class: 'num ' + (tok < gpu ? 'bad' : 'ok') }, fmtN(100 * tok / gpu, 0) + ' %')); }))),
    el('div', { class: 'bx-faint' }, `link_budget.py `, tag('C'), `: ${A.bytes_per_token} bytes per token and ${A.compression}:1 compression `, tag('A'), `; GPU output ${fmtN(gpu / 1e9, 2)} G tokens/day. Keeping the GPU busy needs ${fmtN(LK.uplink_rate_needed_to_saturate_GPU_kbps, 0)} kbps of continuous uplink: Solapur S-band alone carries ${fmtN(100 * LK.daily_GB['Solapur S-band up'] * 1e9 / A.bytes_per_token * A.compression / gpu, 0)} % of it, so the prompt supply, not the GPU, limits a Solapur-only service.`));
  return { draw };
}

// ==================================================================== the honest comparison
export function createCompare(host, ctx, ref) {
  const { el, tag } = ctx.ui;
  const SC = ref.references.starcloud1, d = ctx.data.design;
  const card = el('div', { class: 'bx-card' });
  host.append(card);
  const box = el('div', { class: 'bx-busy' }, 'computing the year-mean GPU power over the study sample days ...');
  card.append(el('h3', {}, 'Sustained GPU power per kilogram of satellite'), box);
  let alive = true;
  setTimeout(() => {
    if (!alive) return;
    const DAYS = ctx.data.mission.days.map((x) => x.doy);
    let pw = 0, prod = 0;
    for (const doy of DAYS) {
      const cas = makeCase(ref, { controller: 'thermal-aware' });
      const r = simulate(ref.consts, ref.throughput, cas, makeOrbit(ref.consts, doy, cas), 6, true);
      const R = r.rec, n = r.nsteps, per = Math.round(r.orbit_s / 20);
      let s = 0, c = 0; for (let i = n - per; i < n; i++) { if (R.tok[i] > 0) { s += R.p_gpu[i]; c++; } }
      pw += s / per / DAYS.length; prod += c / per / DAYS.length;
    }
    if (!alive) return;
    const ours = pw / d.mass_total_kg;
    const scLo = SC.gpu_w * SC.duty[0] / SC.mass_kg, scHi = SC.gpu_w * SC.duty[1] / SC.mass_kg;
    const rows = [{ label: `BCS-1 v${ctx.data.design.version} (simulated)`, value: ours, color: COL.violet, note: '[C]' }, { label: 'Starcloud-1, duty 10 %', value: scHi, color: 'rgba(26,30,35,0.32)', note: '[U]' }, { label: 'Starcloud-1, duty 4 %', value: scLo, color: 'rgba(255,255,255,0.22)', note: '[U]' }];
    const bb = el('div');
    box.replaceChildren(bb,
      el('table', { class: 'bx-table', style: { marginTop: '8px' } }, el('tbody', {},
        el('tr', {}, el('td', {}, `BCS-1: time-average GPU power on productive steps (others count as zero), sixth orbit of the ${ctx.data.mission.days.length} sample days, thermal-aware`), el('td', { class: 'num' }, fmtN(pw, 0) + ' W ', tag('C')), el('td', { class: 'num' }, `${fmtN(100 * prod, 1)} % of the time`)),
        el('tr', {}, el('td', {}, 'BCS-1 mass with 25 % growth margin (design.json)'), el('td', { class: 'num' }, fmtN(d.mass_total_kg, 1) + ' kg ', tag('C')), el('td', {})),
        el('tr', {}, el('td', {}, `Starcloud-1: ${SC.gpu}, mass`), el('td', { class: 'num' }, `${fmtN(SC.gpu_w, 0)} W `, tag(SC.gpu_w_tag), `, ${fmtN(SC.mass_kg, 0)} kg `, tag(SC.mass_tag)), el('td', { class: 'bx-faint' }, SC.mass_src)),
        el('tr', {}, el('td', {}, 'Starcloud-1: GPU duty cycle'), el('td', { class: 'num' }, `${fmtN(100 * SC.duty[0], 0)} to ${fmtN(100 * SC.duty[1], 0)} % `, tag(SC.duty_tag)), el('td', { class: 'bx-faint' }, SC.duty_src)))),
      el('div', { class: 'bx-note' }, `BCS-1 sustains about ${fmtN(ours, 1)} W of GPU power per kg; Starcloud-1, on the bracketed duty cycle, ${fmtN(scLo, 2)} to ${fmtN(scHi, 2)} W/kg, so the BCS-1 figure is ${fmtN(ours / scHi, 0)} to ${fmtN(ours / scLo, 0)} times higher. The Starcloud figure rests on an uncertain duty cycle `, tag('U'), ': nothing measured is published. BCS-1 is a simulation of an unbuilt design.'),
      el('div', { class: 'bx-note bad' }, 'Not claimed: that orbital compute beats the ground. A ground H100 NVL server needs no array, radiator, battery or radiation vault and was not modelled here, so no density comparison with the ground is made.'));
    const bp = ctx.plot.bars(bb, { rows, unit: 'W/kg', fmt: (v) => v.toFixed(2), height: 100 });
    disp.push(() => bp.destroy());
  }, 400);
  const disp = [];
  return { destroy() { alive = false; disp.forEach((f) => f()); } };
}
