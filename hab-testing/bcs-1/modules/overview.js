// Overview view (#overview, the default route): a technical summary of BCS-1 in the form of a documentation page.
// Key parameters of the current design (v0.5) beside v0.3, with units, evidence tags and limits (read from data/bundle.json and
// data/link_tables.json, never typed in), the mass waterfall v0.3 to v0.5, the deployment and propulsion figures, what is verified
// and what is not, the views of this explorer and the source documents.
// Every value here is also shown, with its derivation, in the view named in the Source column.
// No em dash anywhere (project rule).

const CSS = `
.ov .cols { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 32px; align-items: start; }
.ov .cols > * { min-width: 0; }
.ov table.t td.grp { background: var(--bg); font-weight: 650; color: var(--text); padding-top: 14px; border-bottom: 1px solid var(--line2); }
.ov table.t tbody tr:hover td.grp { background: var(--bg); }
.ov table.t td.q { color: var(--text); }
.ov table.t td.q small { display: block; color: var(--faint); font-size: 11.5px; }
.ov table.t td.v { white-space: nowrap; font-weight: 550; }
.ov table.t td.lim { color: var(--dim); font-size: 12.5px; }
.ov table.t td.chk { white-space: nowrap; font-weight: 600; font-size: 12.5px; }
.ov table.t td.src a { white-space: nowrap; }
.ov .kv { display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; margin: 8px 0; font-size: 13px; }
.ov .kv dt { color: var(--dim); }
.ov .kv dd { margin: 0; }
.ov ul.plain { margin: 6px 0; padding-left: 18px; }
.ov ul.plain li { margin: 4px 0; max-width: 78ch; }
.ov figure { margin: 0 0 24px; }
.ov figure > a { display: block; }
.ov .figs { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 32px; align-items: start; }
.ov .figs figure { margin: 8px 0 0; }
.ov .figs img { max-height: 520px; width: auto; max-width: 100%; margin: 0 auto; }
.ov table.t td.chk .faint { font-weight: 400; }
.ov .t1 { max-width: 1240px; }
.ov table.t td.v3 { white-space: nowrap; color: var(--dim); }
.ov table.t tr.sum td { font-weight: 650; border-top: 1px solid var(--line2); }
.ov .refs { margin: 8px 0; padding-left: 22px; font-size: 13px; }
.ov .refs li { margin: 4px 0; }
.ov .refs code { color: var(--dim); }
@media (max-width: 1100px) { .ov .cols, .ov .figs { grid-template-columns: 1fr; } }
@media (max-width: 600px) { .ov table.t td.src, .ov table.t th.src { display: none; } .ov table.t td.v { white-space: normal; } }
`;

export async function mount(root, ctx) {
  const { ui, data: D } = ctx;
  const { el, tag, fmt } = ui;
  const n = (x, d = 1) => fmt.n(x, d);
  const style = el('style', {}, CSS);
  document.head.append(style);
  const doc = el('div', { class: 'doc ov' });
  const inn = el('div', { class: 'doc-in' });
  doc.append(inn);
  root.append(doc);

  const getJ = (p) => fetch(ctx.asset(p)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [val, LT] = await Promise.all([getJ('assets/reentry/validation.json'), getJ('data/link_tables.json')]);
  if (!root.isConnected) { style.remove(); return { unmount() {} }; }

  const m = D.meta, d = D.design, d3 = D.v03.design, cur = D.orbit.current, v3o = D.orbit.study.ltan_6;
  const perf = d.performance, env = d.envelope, ws = D.mission.orbit_series.worst_day;
  const th = D.mission.thermal_params;
  const V5 = D.v05, prop = V5.propulsion, rec = prop.recommended, dep = V5.deployment.verdict.recommended;
  // the three-leaf radiator fin O6a (data/v05_deployment.json radiator_3leaf, docs/v05-deployment.md s8): the run the site plays
  const R3 = V5.deployment.radiator_3leaf || null, n3 = R3 ? R3.cases.nominal : null;
  const dep3 = n3 ? {
    wing_deploy_s: Math.max(n3.group_p.deploy_time_s, n3.group_m.deploy_time_s), radiator_deploy_s: n3.group_r.deploy_time_s,
    max_latch_rate_deg_s: Math.max(...Object.values(n3.hinges).map((h) => h.latch_rate_deg_s || 0)),
    first_mode_Hz: R3.modes && R3.modes['6.0'] ? R3.modes['6.0'].spacecraft_Hz[0] : dep.first_mode_Hz,
    hinge_lines: dep.hinge_lines + (R3.geometry.leaves - 2), release_devices: dep.release_devices, motors: dep.motors,
  } : dep;
  // whole-satellite FE of the current design (xcheck.fe_current: final layout, vault braces C18) and the vault-support decision
  const feCur = (D.xcheck && D.xcheck.fe || []).find((r) => r.file === (D.xcheck && D.xcheck.fe_current) && r.status === 'present');
  const feRow = (id, re) => { const c = feCur && (feCur.data.cases || []).find((x) => x.id === id); return c ? (c.rows || []).find((q) => re.test(q.quantity)) : null; };
  const VS = V5.vault_support || null, vsC = VS && VS.variants ? VS.variants[VS.chosen] : null, vs0 = VS && VS.variants ? VS.variants.S0 : null;
  const xtOpt = D.xcheck && D.xcheck.thermal && D.xcheck.thermal.status === 'present' && D.xcheck.thermal.data.options ? D.xcheck.thermal.data.options.limits : null;
  const rad5 = D.radiation.tid5 && D.radiation.tid5.Al_5mm, rad10 = D.radiation.tid5 && D.radiation.tid5.Al_10mm;
  const cad3 = D.compact.configs.find((c) => c.key === 'A2cad');
  const dec3 = D.orbit.decay.bcs1.results['560'];
  const dem = D.demise, risk = dem.baseline.summary.risk, riskLim = dem.method.risk_limit;
  // v0.5 re-entry screening (data/demise_v05.json): project model on the DAS input tree; DAS and DRAMA not run
  const DV = D.v05 && D.v05.demise && D.v05.demise.baseline ? D.v05.demise : null;
  const dvPct = DV ? (DV.cases || []).filter((c) => !/^baseline/.test(c.label)).map((c) => c.pct_limit) : [];
  const passive = prop.lifetime.passive, cre = prop.controlled_reentry;
  const pDisp = ['DISP13_slee', 'DISP13_sail', 'DISP13_tumble', 'DISP13_tumble_lo'].map((k) => passive[k]);
  const HALF = V5.deployment.architecture.half_plate;
  const FCC_YEARS = 5; // FCC 22-74 five-year rule, as in the End of life view [P]
  const HALF_KG = 100; // SpaceX Half plate "included" mass [P research/11, docs/v04-rideshare-design.md s1]
  const go = (id, label) => el('a', { href: '#' + id }, label);
  const hm = (x) => `${String(Math.floor(x)).padStart(2, '0')}:${String(Math.round((x % 1) * 60)).padStart(2, '0')}`;
  const mm = (x) => Math.round(x * 1000);

  // ------------------------------------------------------------ title, byline, abstract
  inn.append(
    el('h1', {}, 'BCS-1 compute satellite: concept study overview'),
    el('div', { class: 'byline' },
      el('div', {}, el('span', {}, 'Design version'), el('b', {}, `${m.version} baseline`)),
      el('div', {}, el('span', {}, 'Data bundle'), el('b', {}, m.date)),
      el('div', {}, el('span', {}, 'Status'), el('b', {}, 'Concept study, not a build')),
      el('div', {}, el('span', {}, 'Documents'), el('b', {},
        el('a', { href: '/hab-testing/bcs-1/docs/BCS-1-white-paper.pdf', target: '_blank', rel: 'noopener' }, 'White paper'), ', ',
        el('a', { href: '/hab-testing/bcs-1/docs/BCS-1-technical-report.pdf', target: '_blank', rel: 'noopener' }, 'Technical report'), ', ',
        el('a', { href: '/hab-testing/bcs-1/docs/BCS-1-drawing-set.pdf', target: '_blank', rel: 'noopener' }, 'Drawing set'), ' (PDF)'))),
    el('div', { class: 'callout warn' }, el('b', {}, 'Design status. '), `${m.version} baseline: ${n(d.h_km, 0)} km Sun-synchronous rideshare `, tag('A'),
      `, worst-case local time ${hm(d.ltan_h)} `, tag('A'), `, ${rec.name} thruster, SLEE-V attitude, A1 two-wing array, a ${d.radiator_leaves || 2}-leaf radiator fin (${d.sizing.radiator_option || 'A1'}) and the vault braces (${VS ? VS.chosen : 'none'}). v0.3 is kept beside it for comparison. `,
      `The 3D models in Spacecraft, Build and Orbit and link and the hidden-line drawings are the final v0.5 A1 CAD (${Object.keys(D.manifest.parts || {}).length} parts). The white paper and the technical report predate the three-leaf fin and the braces; the A3 sheet set in Drawings is being redrawn for them.`),
    el('p', { class: 'lede' },
      `BCS-1 is a concept for a small satellite that carries one ${d.gpu} GPU, capped at ${n(d.gpu_cap_w, 0)} W `, tag('A'),
      `, on a ${n(d.h_km, 0)} km Sun-synchronous rideshare whose local time it cannot choose. Its total mass is ${n(d.mass_total_kg, 2)} kg `, tag('C'),
      `, including a ${n(100 * d.growth_margin, 0)} % growth margin `, tag('A'),
      `. The array stays on the Sun and the radiator fin edge-on to Sun and Earth (SLEE-V), so the fin needs no phase-change buffer; a ${rec.name} iodine thruster holds the altitude for five years. `,
      el('b', {}, m.status), ' Every number below is read from the study\'s data files and carries its evidence tag; the view named in the last column shows how it was obtained.'));

  // ------------------------------------------------------------ 1: figures
  const figs = el('div', { class: 'figs' });
  inn.append(el('h2', {}, el('span', { class: 'secno' }, '1'), 'Configuration and deployment'), figs);
  figs.append(
    el('figure', {},
      el('a', { href: ctx.asset(R3 ? 'assets/figures/fig_deploy_8_radiator3.png' : 'assets/figures/fig_deploy_1_sequence.png'), target: '_blank', rel: 'noopener' },
        el('img', { src: ctx.asset(R3 ? 'assets/figures/fig_deploy_8_radiator3.png' : 'assets/figures/fig_deploy_1_sequence.png'), alt: R3 ? 'Three-leaf radiator fin unfolding in top view at four instants, the hinge rates of root and both folds against the 10 deg/s limit, and the bus attitude change for three and two leaves' : 'Top view of the simulated A1 deployment at eight instants', loading: 'lazy' })),
      R3 ? ui.figcap('The three-leaf radiator fin of v0.5, simulated in MuJoCo.', `(a) Top view of the fin opening along -y in the plane x = 200 mm; (b) hinge rates, root and the two folds, against the 10 deg/s latch-up limit `, tag('A'), `; (c) bus attitude change in free drift. The fin latches ${n(dep3.radiator_deploy_s, 1)} s after its release, both five-panel wings ${n(dep3.wing_deploy_s, 1)} s after theirs `, tag('C'),
        '. Source: assets/figures/fig_deploy_8_radiator3.png (sim/v05_deploy_rad3.py, docs/v05-deployment.md s8). Play the whole sequence in 3D in ', go('deployment', 'Deployment'), '.')
        : ui.figcap('The v0.5 A1 deployment, simulated in MuJoCo.', `Top view; both five-panel wings latch ${n(dep.wing_deploy_s, 1)} s after the hold-downs fire, the radiator ${n(dep.radiator_deploy_s, 1)} s after its own release `, tag('C'),
        '. Source: assets/figures/fig_deploy_1_sequence.png (sim/v05_deploy_study.py). Play it in 3D in ', go('deployment', 'Deployment'), '.')),
    el('figure', {},
      el('a', { href: ctx.asset('assets/figures/fig_v05_3_budget.png'), target: '_blank', rel: 'noopener' },
        el('img', { src: ctx.asset('assets/figures/fig_v05_3_budget.png'), alt: 'Delta-v budget bars and the added launch mass of eight thruster candidates', loading: 'lazy' })),
      ui.figcap('Delta-v budget and thruster choice.', `(a) ${n(prop.dv.sum_ms, 1)} m/s, ${n(prop.dv.total_ms, 1)} m/s with the 10 % margin `, tag('C'), '; (b) added launch mass of each candidate for that budget. Source: assets/figures/fig_v05_3_budget.png (docs/v05-propulsion-gnc.md).')));

  // ------------------------------------------------------------ 2: Table 1, key parameters v0.5 against v0.3
  const t1box = el('div', { class: 't1' });
  inn.append(el('h2', {}, el('span', { class: 'secno' }, '2'), 'Key parameters'), t1box);
  const V = (txt, t) => (txt === null ? el('span', { class: 'faint' }, 'none') : el('span', {}, txt, t ? tag(t) : null));
  const chk = (ok, okTxt = 'within', badTxt = 'exceeds') => (ok === null ? el('span', { class: 'faint' }, 'none') : el('span', { class: ok ? 'ok' : 'bad' }, ok ? okTxt : badTxt));
  const solX = LT && LT.orekit ? LT.orekit.daily_GB['Solapur X-band down'] : null;
  const rows = [
    ['Mission and orbit'],
    ['Orbit', 'circular, Sun-synchronous', V(`${n(d.h_km, 0)} km`, 'A'), V(`${n(d3.h_km, 0)} km`, 'A'), 'none stated', null, 'orbit'],
    ['Local time of ascending node', 'v0.5: worst common rideshare time', V(hm(d.ltan_h), 'A'), V(hm(d3.ltan_h), 'A'), 'none stated', null, 'orbit'],
    ['Inclination', 'J2 Sun-synchronous', V(`${n(cur.inclination_deg, 2)} deg`, 'C'), V(`${n(D.orbit.study.inclination_deg, 2)} deg`, 'C'), 'none stated', null, 'orbit'],
    ['Longest eclipse', `v0.5: on ${cur.days_with_eclipse} of 365 days; v0.3: on ${v3o.days_with_eclipse}`, V(`${n(cur.ecl_max_min, 1)} min per orbit`, 'C'), V(`${n(v3o.max_ecl_min, 1)} min`, 'C'), 'none stated', null, 'orbit'],
    ['Attitude', null, V(d.attitude === 'slee-v' ? 'SLEE-V' : d.attitude), V(d3.attitude || 'nadir'), 'none stated', null, 'orbit'],
    ['Payload'],
    ['GPU power cap', d.gpu, V(`${n(d.gpu_cap_w, 0)} W`, 'A'), V(`${n(d3.gpu_cap_w, 0)} W`, 'A'), el('span', {}, `settable ${n(d.gpu_cap_min_w, 0)} to ${n(d.gpu_tdp_w, 0)} W `, tag('P'), `; ${n(rec.gpu_cap_W, 0)} W while the thruster fires `, tag('C')), chk(rec.gpu_cap_W >= d.gpu_cap_min_w), 'thermal'],
    ['Tokens per day, mean of the sample days', `thermal-aware controller; net of thruster firing ${n(perf.tokens_day_net_of_thruster / 1e9, 3)} x 10^9`, V(`${n(perf.tokens_day / 1e9, 3)} x 10^9`, 'C'), V(`${n(D.mission.study.e2['dawn-dusk 560 km, battery for idle only'].tokens_day_mean / 1e9, 3)} x 10^9 (E2)`, 'C'), 'none stated', null, 'compute'],
    ['Mass and structure'],
    ['Total mass', `incl. ${n(100 * d.growth_margin, 0)} % growth and 7 % harness`, V(`${n(d.mass_total_kg, 2)} kg`, 'C'), V(`${n(d3.mass_total_kg, 2)} kg`, 'C'), el('span', {}, `Half plate included mass ${HALF_KG} kg `, tag('P')), chk(d.mass_total_kg <= HALF_KG), 'compact'],
    ['Stowed envelope', 'v0.5 incl. the 53.3 mm Lightband stack; v0.3 CAD box without one', V(`${mm(env.dx)} x ${mm(env.dy)} x ${mm(env.h)} mm`, 'C'), V(`${mm(cad3.box[0])} x ${mm(cad3.box[1])} x ${mm(cad3.box[2])} mm`, 'C'),
      el('span', {}, `Half plate ${n(HALF.width * 1000, 2)} x ${n(HALF.length * 1000, 1)} x ${n(HALF.height * 1000, 1)} mm `, tag('P')), chk(env.fits, 'fits', 'does not fit'), 'compact'],
    (() => {
      const lx = feRow('M1', /^lateral x mode, largest effective mass: frequency/), m1 = feRow('M1', /^stowed mode 1 frequency/);
      if (!lx) return ['First natural frequency, stowed', 'CalculiX; whole-satellite FE not in this build', V(null), V(`${n(D.structure.modal.first_mode_hz, 1)} Hz`, 'C'), el('span', {}, `above ${n(D.structure.modal.requirement_hz, 0)} Hz `, tag('P')), chk(null), 'tools'];
      return ['First global lateral mode, stowed', `whole-satellite FE, CalculiX (NASTRAN-95 ${n(lx.theirs['NASTRAN-95'], 1)}, MYSTRAN ${n(lx.theirs.MYSTRAN, 1)} Hz); wing-stack local modes from ${n(m1.ours, 1)} Hz, whether the 40 Hz applies to them is not established [U]`,
        V(`${n(lx.ours, 1)} Hz`, 'C'), V(`${n(D.structure.modal.first_mode_hz, 1)} Hz`, 'C'), el('span', {}, `above ${n(D.structure.modal.requirement_hz, 0)} Hz `, tag('P')), chk(lx.ours > D.structure.modal.requirement_hz, 'meets', 'fails'), 'tools'];
    })(),
    vsC ? ['Vault first mode, on posts and braces', `vault braces ${VS.chosen} (${vsC.description}), +${n(1000 * vsC.extra_cad_kg, 0)} g CAD; CalculiX / NASTRAN-95 / MYSTRAN; posts alone ${n(vs0.modal.calculix.f_hz, 1)} Hz`,
      V(`${n(vsC.modal.calculix.f_hz, 1)} / ${n(vsC.modal.nastran95.f_hz, 1)} / ${n(vsC.modal.mystran.f_hz, 1)} Hz`, 'C'), V(null), el('span', {}, `at least ${n(VS.criteria.vault_mode_min_hz, 0)} Hz `, tag('A')),
      chk(Math.min(vsC.modal.calculix.f_hz, vsC.modal.nastran95.f_hz, vsC.modal.mystran.f_hz) >= VS.criteria.vault_mode_min_hz, 'meets', 'fails'), 'tools'] : null,
    ['First mode, deployed', `A1${R3 ? ' with the three-leaf fin' : ''}, latched hinges at 6 N m/deg`, V(`${n(dep3.first_mode_Hz, 3)} Hz`, 'C'), V(null), el('span', {}, 'at least 0.5 Hz ', tag('A')), chk(dep3.first_mode_Hz >= 0.5, 'meets', 'fails'), 'deployment'],
    ['Power and thermal'],
    ['Solar array area', `${d.sizing.n_panels} panels of ${n(d.sizing.panel_m[0], 2)} x ${n(d.sizing.panel_m[1], 3)} m`, V(`${n(d.array_area_m2, 3)} m2`, 'C'), V(`${n(d3.array_area_m2, 2)} m2`, 'C'), el('span', {}, `needs ${n(d.sizing.array_need_m2, 3)} m2 `, tag('C')), chk(d.array_area_m2 >= d.sizing.array_need_m2, 'covers', 'short'), 'thermal'],
    ['Battery', `rides a ${n(d.ecl_min, 1)} min eclipse at GPU idle`, V(`${n(d.battery_wh, 0)} Wh`, 'C'), V(`${n(d3.battery_wh, 0)} Wh`, 'C'), 'none stated', null, 'thermal'],
    ['Battery minimum state of charge', 'sample days', V(`${n(100 * perf.soc_min, 1)} %`, 'C'), V(null), el('span', {}, 'restart gate 30 % ', tag('A')), chk(perf.soc_min >= 0.3), 'thermal'],
    ['Radiator', `${d.radiator_faces}-face fin, ${d.radiator_mode === 'slee' ? 'SLEE, edge-on to Sun and Earth' : d.radiator_mode}${d.sizing.radiator_leaf_m ? `; ${d.sizing.radiator_leaves} leaves of ${n(d.sizing.radiator_leaf_m[0], 2)} x ${n(d.sizing.radiator_leaf_m[1], 2)} m, ${n(d.sizing.radiator_leaf_t_mm, 0)} mm, ${n(d.radiator_kg_m2, 4)} kg/m2 (option ${d.sizing.radiator_option})` : ''}`, V(`${n(d.radiator_area_m2, 2)} m2`, 'C'), V(`${n(d3.radiator_area_m2, 2)} m2`, 'C'), 'none stated', null, 'thermal'],
    ['Phase-change buffer', null, V(`${n(d.pcm_kg, 1)} kg`, 'C'), V(`${n(d3.pcm_kg, 1)} kg`, 'A'), 'none stated', null, 'thermal'],
    xtOpt && perf.Tj_max_power_follow !== undefined
      ? ['Hottest die', `${((D.mission.orbit_series.year || {}).days || []).length} sample days, ${perf.thermal_model || 'Python mission simulator'}; slowdown ${n(th.t_throttle, 0)} C [A]`, V(`${n(perf.Tj_max, 2)} C thermal-aware, ${n(perf.Tj_max_power_follow, 2)} C power-follow`, 'C'), V(null),
        el('span', {}, `${n(xtOpt.thermal_aware_C, 1)} C thermal-aware, ${n(xtOpt.power_follow_C, 1)} C power-follow `, tag('A')), chk(perf.Tj_max <= xtOpt.thermal_aware_C && perf.Tj_max_power_follow <= xtOpt.power_follow_C, 'below', 'above'), 'thermal']
      : ['Hottest die', 'sample days, Python mission simulator', V(`${n(perf.Tj_max, 1)} C`, 'C'), V(null), el('span', {}, `slowdown ${n(th.t_throttle, 0)} C, shutdown ${n(th.t_shutdown, 0)} C `, tag('A')), chk(perf.Tj_max < th.t_throttle, 'below', 'above'), 'thermal'],
    perf.swing_max !== undefined ? ['Die swing per orbit, worst sample day', 'same runs; drives thermal cycling of the package', V(`${n(perf.swing_max, 1)} K`, 'C'), V(null), 'none stated', null, 'thermal'] : null,
    ['Radiation vault wall', 'aluminium; five-year dose behind it (Geant4 study, 560 km)', V(`${n(d.vault_al_mm, 0)} mm, ${rad5 ? n(rad5.tid5, 0) + ' rad(Si)' : 'n/a'}`, 'C'), V(`${n(d3.vault_al_mm, 0)} mm, ${rad10 ? n(rad10.tid5, 0) + ' rad(Si)' : 'n/a'}`, 'C'),
      el('span', {}, 'TPU HBM first irregularity 2,000 rad(Si) ', tag('P')), chk(rad5 ? rad5.tid5 < 2000 : null, 'below', 'above'), 'compute'],
    ['Propulsion and end of life'],
    ['Thruster', `${n(rec.wet_kg, 1)} kg wet, ${rec.P_fire_W} W firing, sunlit only`, V(rec.name, 'P'), V(null), 'none stated', null, 'reentry'],
    ['Delta-v budget, with 10 % margin', `at ${n(rec.m0_kg, 1)} kg`, V(`${n(rec.dv_total_ms, 1)} m/s`, 'C'), V(null), el('span', {}, `unit capability ${n(rec.dv_capability_ms, 1)} m/s `, tag('C')), chk(rec.dv_total_ms <= rec.dv_capability_ms), 'reentry'],
    ['Re-entry after end of mission, passive', 'v0.5: from 550 km held; v0.3: from 560 km, no thruster', V(`${n(Math.min(...pDisp), 2)} to ${n(Math.max(...pDisp), 2)} y`, 'C'), V(`${n(dec3.years_after_eom_drag_attitude, 2)} to ${n(dec3.years_after_eom_nominal, 2)} y`, 'C'),
      el('span', {}, `${FCC_YEARS} y, FCC 22-74 `, tag('P')), chk(Math.max(...pDisp) <= FCC_YEARS, 'meets', 'fails'), 'reentry'],
    DV ? ['Casualty expectation', `project screening model; v${m.version} on the DAS tree, ${n(Math.min(...dvPct), 0)} to ${n(Math.max(...dvPct), 0)} % of the limit across its cases; v0.3 column: frozen at ${dem.design_point.frozen}; DAS and DRAMA not run`, V(DV.baseline.E.toExponential(2), 'C'), V(risk.toExponential(2), 'C'), el('span', {}, `${riskLim.toExponential(1)}, NASA-STD-8719.14B 4.7-1 `, tag('P')), chk(DV.baseline.E <= riskLim, 'meets (screening)', 'fails'), 'reentry']
      : ['Casualty expectation', `screening model, frozen at ${dem.design_point.frozen}`, V(risk.toExponential(2), 'C'), V(risk.toExponential(2), 'C'), el('span', {}, `${riskLim.toExponential(1)}, NASA-STD-8719.14B 4.7-1 `, tag('P')), chk(risk <= riskLim, 'meets', 'fails'), 'reentry'],
    ['Controlled re-entry, thrust needed', 'one burn to a 50 or 0 km perigee within 600 s', V(`${n(cre[0].thrust_for_600s_N, 1)} to ${n(cre[cre.length - 1].thrust_for_600s_N, 1)} N`, 'C'), V(null), el('span', {}, 'electric candidates 0.35 to 7 mN ', tag('P')), chk(false, 'available', 'not available'), 'reentry'],
    ['Data link and deployment'],
    ['X-band down, Solapur', `Orekit passes, 7 days, ${n(d.h_km, 0)} km`, V(solX === null ? null : `${n(solX, 1)} GB/day`, 'C'), V(`${n(D.comms.link.daily_GB['Solapur X-band down'], 1)} GB/day`, 'C'), 'none stated', null, 'orbit'],
    ['Deployment, last latch', `wings / radiator, each from its own release${R3 ? '; three-leaf fin' : ''}`, V(`${n(dep3.wing_deploy_s, 1)} / ${n(dep3.radiator_deploy_s, 1)} s`, 'C'), V(null), 'none stated', null, 'deployment'],
    ['Worst latch-up rate, nominal', `MuJoCo, ${dep3.release_devices} release devices, ${dep3.hinge_lines} hinge lines, ${dep3.motors} motors`, V(`${n(dep3.max_latch_rate_deg_s, 2)} deg/s`, 'C'), V(null), el('span', {}, '10 deg/s ', tag('A')), chk(dep3.max_latch_rate_deg_s <= 10), 'deployment'],
  ];
  const vt = {}; for (const v of ctx.views || []) vt[v.id] = v;
  const tb = el('tbody');
  for (const r of rows.filter(Boolean)) {
    if (r.length === 1) { tb.append(el('tr', {}, el('td', { class: 'grp', colspan: 6 }, r[0]))); continue; }
    const [q, sub, v5, v3, lim, c, view] = r;
    tb.append(el('tr', {},
      el('td', { class: 'q' }, q, sub ? el('small', {}, sub) : null),
      el('td', { class: 'v num' }, v5), el('td', { class: 'v3 num' }, v3),
      el('td', { class: 'lim' }, lim),
      el('td', { class: 'chk' }, c || el('span', { class: 'faint' }, 'none')),
      el('td', { class: 'src' }, go(view, vt[view] ? vt[view].title : view))));
  }
  t1box.append(ui.tabcap(`Key parameters of BCS-1 ${m.version}, with v0.3 for comparison.`, `Values from data/bundle.json (${m.date}) and data/link_tables.json; "none" means no value or no limit exists for that row. Check compares the ${m.version} value with the limit in the same row and nothing else.`),
    el('table', { class: 't' }, el('thead', {}, el('tr', {}, el('th', {}, 'Quantity'), el('th', { class: 'num' }, m.version), el('th', { class: 'num' }, 'v0.3'), el('th', {}, 'Limit or reference'), el('th', {}, 'Check'), el('th', { class: 'src' }, 'Source view'))), tb));

  // ------------------------------------------------------------ 3: mass waterfall v0.3 to v0.5
  inn.append(el('h2', {}, el('span', { class: 'secno' }, '3'), 'Mass waterfall, v0.3 to ' + m.version));
  const wrows = [];
  for (const r of V5.v04_ledger.rows) wrows.push([r.step, r.total_kg, r.delta_kg, 'data/v04_mass_ledger.json']);
  for (const r of V5.assembly.rows.slice(1)) wrows.push([r.step, r.total_kg, r.delta_kg, 'data/v05_assembly.json']);
  const wb = el('tbody', {}, wrows.map(([s, t, dlt, src], i) => el('tr', { class: i === wrows.length - 1 ? 'sum' : null }, el('td', {}, s),
    el('td', { class: 'num' }, n(t, 2), tag('C')), el('td', { class: 'num' }, i === 0 ? 'none' : (dlt >= 0 ? '+' : '') + n(dlt, 2)), el('td', {}, el('code', {}, src)))));
  inn.append(ui.tabcap('Launch mass at each step, v0.3 to v0.4 (rideshare re-sizing) and v0.4 to v0.5 (orbit, mechanisms, lid, thruster, separation ring).',
    'Every step includes the 7 % harness and 25 % growth margin, as every ledger in the study does; each step changes only what its row names.'),
  el('table', { class: 't', style: { maxWidth: '1000px' } }, el('thead', {}, el('tr', {}, el('th', {}, 'Step'), el('th', { class: 'num' }, 'Launch mass (kg)'), el('th', { class: 'num' }, 'Change (kg)'), el('th', {}, 'Source'))), wb));

  // ------------------------------------------------------------ 4: status
  const classify = (s) => {
    const t = String(s || '').toLowerCase();
    if (t.startsWith('not applicable')) return 'na';
    const mm2 = /^yes, (\d+) of (\d+)/.exec(t);
    if (mm2) return mm2[1] === mm2[2] ? 'ok' : 'part';
    return t.startsWith('yes') ? 'ok' : 'bad';
  };
  const cls = D.verification.map((v) => classify(v.fails_as_it_should));
  const cnt = (k) => cls.filter((c) => c === k).length;
  const v5c = V5.checks, v5scripts = [...new Set(v5c.map((r) => r.script))];
  inn.append(el('h2', {}, el('span', { class: 'secno' }, '4'), 'Status: what is verified and what is not'));
  const st = el('div', { class: 'cols' });
  const sv = el('div'), sn = el('div');
  st.append(sv, sn);
  inn.append(st);
  sv.append(el('h3', {}, 'Verified, by simulation and arithmetic only'),
    el('dl', { class: 'kv' },
      el('dt', {}, 'v0.5 check scripts'), el('dd', {}, `${v5scripts.length} scripts, ${v5c.length} rows `, tag('C'), '; every one was run again with a deliberate error and failed as it should (Evidence).'),
      el('dt', {}, 'v0.3 to v0.2 matrix'), el('dd', {}, `${D.verification.length} scripts in docs/verification-matrix.md `, tag('C'), `: ${cnt('ok')} caught fully, ${cnt('part')} partly, ${cnt('na')} not broken.`),
      el('dt', {}, 'Site ports'), el('dd', {}, 'the Thermal JavaScript simulator against the Python one for the v0.5 orbit and design, and the Orbit and link JavaScript against Orekit at 550 km, 13:00 (their Checks tabs).'),
      el('dt', {}, 'Re-entry model'), el('dd', {}, val ? el('span', {}, `${val.n_pass} of ${val.n} published and analytic cases pass `, tag('C')) : 'assets/reentry/validation.json not found'),
      el('dt', {}, 'Measured values'), el('dd', {}, el('b', {}, 'none'), '. No hardware, no beam test, no hinge or damper test, no thermal-vacuum test.')),
    el('p', {}, 'The full list with each break result is in ', go('evidence', 'Evidence'), '.'));
  const notMet = [];
  if (DV) notMet.push(el('li', {}, `Re-entry casualty expectation ${DV.baseline.E.toExponential(2)} `, tag('C'), `, ${n(DV.baseline.pct_limit, 0)} % of the ${riskLim.toExponential(1)} limit `, tag('P'), ` in the project's screening model, but its sensitivity cases run from ${n(Math.min(...dvPct), 0)} to ${n(Math.max(...dvPct), 0)} % and NASA DAS and ESA DRAMA have not been run (inputs ready). A controlled re-entry needs ${n(cre[0].thrust_for_600s_N, 1)} to ${n(cre[cre.length - 1].thrust_for_600s_N, 1)} N, which no candidate thruster of this size has. See `, go('reentry', 'End of life'), '.'));
  else {
    if (risk > riskLim) notMet.push(el('li', {}, `Casualty expectation ${risk.toExponential(2)} `, tag('C'), ` exceeds the ${riskLim.toExponential(1)} limit `, tag('P'), `; a controlled re-entry needs ${n(cre[0].thrust_for_600s_N, 1)} to ${n(cre[cre.length - 1].thrust_for_600s_N, 1)} N, which no candidate thruster of this size has. See `, go('reentry', 'End of life'), '.'));
    notMet.push(el('li', {}, `The demise screening is still frozen at ${dem.design_point.frozen}; it must be rerun on ${m.version}, then in NASA DAS or ORSAT, before any licence application.`));
  }
  {
    const AN = D.v05 && D.v05.antenna, x1k = AN && AN.configurations && Object.keys(AN.configurations).find((k) => /^X: X1 /.test(k));
    const x1 = x1k ? AN.configurations[x1k].results.bmin.Solapur['X-band down'].GB_day : null, req = AN && AN.need ? AN.need.x_requirement_GB_day_solapur : null;
    if (x1 !== null) notMet.push(el('li', {}, `Antennas under SLEE-V: switched +z and -z pairs are recommended; the X-band pair returns ${n(x1, 1)} GB/day from Solapur `, tag('C'), ` against the ${n(req, 0)} GB/day requirement `, tag('A'), x1 < req ? `; meeting it needs the two-axis gimbal option (${AN.recommended.X_if_10GB_from_Solapur_stands}). See ` : '. See ', go('orbit', 'Orbit and link'), '.'));
    else notMet.push(el('li', {}, 'Antenna pointing under SLEE-V is not analysed: the link budget assumes a nadir patch, the v0.3 attitude.'));
  }
  if (vsC) {
    // open findings of the vault-support decision for the chosen fix (data/fe_vault_support.json, docs/structure-study.md s12.11), valid solvers only (check R2)
    const SOL = [['calculix', 'CalculiX'], ['mystran', 'MYSTRAN'], ['nastran95', 'NASTRAN-95']];
    const rnd = (V5.vault_random && V5.vault_random[VS.chosen]) || vsC.random || {}, ok = SOL.filter(([k]) => rnd[k] && rnd[k].dc_valid), bad = SOL.filter(([k]) => rnd[k] && rnd[k].dc_valid === false);
    const HD = V5.holddown || {}, hd = HD.wing ? `wing ${n(HD.wing.preload_n, 0)} N on ${HD.wing.device || 'its device'} (scatter admitted +-${n(100 * HD.wing.scatter_admissible, 1)} %), radiator ${n(HD.radiator.preload_n, 0)} N on ${HD.radiator.device || 'its device'}` : 'not sized';
    const gpu = ok.map(([k, nm]) => { const g = Math.max(...rnd[k].gpu_grms_xyz); return { nm, g, r: g / rnd[k].gevs_qual_grms, q: rnd[k].gevs_qual_grms }; }).sort((a, b) => b.r - a.r)[0];
    notMet.push(el('li', {}, `Structure, whole-satellite FE in three solvers with the vault braces ${VS.chosen}: the hold-down preloads are sized on the 3 sigma random load but not tested (${hd}) `, tag('C'),
      ', with an assumed joint stiffness and +-10 % scatter ', tag('A'), `; the GPU mount reaches ${n(gpu.g, 1)} Grms on its worst axis (${gpu.nm}), ${n(gpu.r, 2)} of the ${n(gpu.q, 1)} Grms GEVS qualification level `, tag('C'),
      '; the brace foot joint (clip, cleat, bonded doubler) is not designed and has no allowable ', tag('U'), bad.length ? `; ${bad.map(([, nm]) => nm).join(', ')} fails the force-balance check R2 in the braced configuration, so its random numbers are not used` : '', '. See ', go('tools', 'Independent tools'), '.'));
  } else notMet.push(el('li', {}, 'The stowed structure is not run in the whole-satellite FE for this build.'));
  notMet.push(el('li', {}, 'Deployment: five open risks (failed damper, deployed first mode, custom five-panel wing, coolant hose across the radiator hinges, harness torque); none tested. See ', go('deployment', 'Deployment'), '.'));
  {
    const A1 = (D.v05 && D.v05.cad && D.v05.cad.a1_checks) || {}, ac = A1.antenna_clear || {}, PO = (D.v05 && D.v05.cad && D.v05.cad.posts) || {};
    const xr = D.xcheck && D.xcheck.thermal && D.xcheck.thermal.status === 'present' ? D.xcheck.thermal.data : null;
    const d1 = xr ? ((xr.cases || []).find((c) => c.id === 'D1') || {}).rows || [] : [], ta = d1.find((q) => /^die maximum, Elmer fin environment \(wings/.test(q.quantity));
    const margins = Object.values(ac).map((v) => v.min_angle_deg - 60);
    const items = [];
    if (margins.length) items.push(`the antenna cones clear the structure by only ${n(Math.min(...margins), 1)} deg on an assumed 60 deg half-angle`);
    if (PO.first_mode_vs_kappa && !vsC) items.push(`the vault on its posts has a first mode of ${n(PO.first_mode_vs_kappa['0.5'], 0)} Hz at an assumed base knockdown of 0.5 and ${n(PO.first_mode_vs_kappa['0.25'], 0)} Hz at 0.25, against 100 Hz [A] (hand calculation, no FE)`);
    if (ta && xtOpt) items.push(`the radiator is the three-leaf fin O6a because Elmer put the two-leaf fin's worst die at ${n(ta.theirs, 2)} C; its faces are a silicate white at emittance ${n(D.design.radiator_eps, 2)} [A]; with O6a and the Elmer fin-environment correction the worst die is ${n(perf.Tj_max, 2)} C against ${n(xtOpt.thermal_aware_C, 1)} C [A], a margin of ${n(xtOpt.thermal_aware_C - perf.Tj_max, 2)} K, and the live simulators of this site do not include that correction (see Thermal)`);
    else if (ta) items.push(`Elmer puts the fin hotter than the simulator assumes and the worst die at ${n(ta.theirs, 2)} C against the 80 C design point (see Thermal)`);
    if (R3) items.push(`the coolant now crosses three radiator hinges; the hose that fits the bend radius, its torque (0.30 N m per crossing [A] gives torque margins ${Object.values(R3.torque_margins).map((t) => (t.margin >= 0 ? '+' : '') + n(t.margin, 2)).join(' / ')}) and its leak rate are not designed`);
    items.push('about 124 new fastener positions are not in the mass');
    notMet.push(el('li', {}, `Open on the v0.5 CAD: ${items.join('; ')}. The thrust axis now sits on the deployed CG and the two star tracker heads cover the orbit (see `, go('spacecraft', 'Spacecraft'), ' and ', go('evidence', 'Evidence'), ').'));
  }
  sn.append(el('h3', {}, 'Not met, or not done'), el('ul', { class: 'plain' }, notMet));

  // ------------------------------------------------------------ 5: views
  // ------------------------------------------------------------ 5: the orbital environment (data/environment_payload.json, docs/environment-and-payload.md)
  const EV = D.environment;
  if (EV && EV.A_heat) {
    inn.append(el('h2', {}, el('span', { class: 'secno' }, '5'), 'The orbital environment and the payload'));
    const A = EV.A_heat.worst_day, Bs = EV.B_sun, Cc = EV.C_cycles, AO = EV.D_atomic_oxygen, Ec = EV.E_contamination, Fm = EV.F_mmod, G = EV.G_electrical;
    const tube = Fm && Fm.cases ? Fm.cases['0.5 mm tube wall'] : null;
    const nl = Cc && Cc.norris_landzberg ? Object.values(Cc.norris_landzberg)[0] : null;
    const rowsE = [
      ['Heat sink: Earth load on each fin face, worst day', V(`${n(A.abs_face_mean, 1)} W/m2`, 'C'), `fin ${n(A.Tr_min, 1)} to ${n(A.Tr_max, 1)} C over the orbit `, null],
      ['Sunlight: fraction of the year sunlit', V(`${n(100 * Bs.sunlit_frac, 1)} %`, 'C'), el('span', {}, `TSI ${n(Bs.tsi, 1)} W/m2 `, tag('P'), `; day-mean ${n(Bs.orbit_insolation_mean_w_m2, 0)} W/m2 on the array, ${n(Bs.ratio_insolation_us, 1)} times US utility PV `, tag('C')), null],
      ['Thermal cycling: die swing per orbit, worst day', V(`${n(Cc.worst_swing, 1)} K`, 'C'), el('span', {}, `${n(Cc.cycles_5y, 0)} cycles in 5 years${nl ? `, about ${n(nl.equiv_tc1_cycles, 0)} cycles of a 0 to 100 C test (Norris-Landzberg, constants ` : ''}`, nl ? tag('S') : null, nl ? '); no public H100 package qualification data' : ''), null],
      ['Atomic oxygen: fluence on a ram surface, mission', V(`${(AO.fluence_cssi.ram).toExponential(1)} atoms/cm2`, 'C'), `${(AO.fluence_mean_activity.ram).toExponential(1)} at constant moderate activity; bare silver and Kapton on the +z cap would be consumed`, null],
      tube ? ['Micrometeoroids and debris: radiator tubes 6 x 0.5 mm, 5 years', V(`${n(tube.pnp_met_only, 2)} / ${n(tube.pnp_met_nasa90, 2)} / ${n(tube.pnp_met_ordem, 2)}`, 'C'), el('span', {}, 'probability of no penetration: meteoroids only / with NASA 90 debris / with ORDEM 3.0; target 0.99 ', tag('A')), chk(tube.pnp_met_ordem >= 0.99, 'meets', 'fails')] : null,
      ['Electrical: array string voltage at beginning of life', V(`${n(G.string_vmp_bol, 1)} V`, 'C'), el('span', {}, `above the ${n(G.hdbk4006_string_v, 0)} V below which no trigger arcs are seen in LEO `, tag('P')), chk(G.string_vmp_bol <= G.hdbk4006_string_v, 'meets', 'fails')],
      Ec && Ec.slee ? ['Contamination: fin temperature per 0.1 of absorptance', V(`${n(Ec.slee.dT_per_0p1_alpha, 2)} K`, 'C'), `under SLEE-V the fin sees no direct Sun; ${n(Ec.along_track.dT_per_0p1_alpha, 1)} K for a fin that does`, null] : null,
      EV.radiation_summary ? ['Radiation (earlier study, not re-run at 550 km)', V(`${n(EV.radiation_summary.dose_10mm_560km_rad_yr[0], 0)} rad(Si)/yr`, 'C'), 'behind 10 mm Al at 560 km, supplied AP-8 file; docs/radiation-study.md', null] : null,
    ].filter(Boolean);
    inn.append(el('p', {}, 'The environment gives the payload a cold sky with no air, strong sunlight and vacuum, and costs it a die temperature cycle every orbit, radiation, atomic oxygen, micrometeoroids and debris, and arcing risk on the array. Numbers below are from sim/environment_payload.py; the method, sources and the requirements it derives are in ',
      el('span', { title: 'not on this site' }, 'docs/environment-and-payload.md'), '.'),
      ui.tabcap(`The orbital environment at ${n(D.design.h_km, 0)} km, LTAN 13:00, and what it does to BCS-1.`, 'Source: data/environment_payload.json; tags as in the study.'),
      ui.table(['Effect', 'Value', 'Context or limit', ''], rowsE.map((rw) => [rw[0], rw[1], rw[2], rw[3] || el('span', { class: 'dim' }, 'none')]), { numeric: [1] }));
  }

  inn.append(el('h2', {}, el('span', { class: 'secno' }, EV && EV.A_heat ? '6' : '5'), 'Views in this explorer'));
  const WHAT = {
    spacecraft: 'v0.5 A1 CAD digital twin, deploying along the MuJoCo keyframes: section, inspect parts with mass and material, fields of view, plume, stay-out.',
    deployment: 'The v0.5 A1 deployment (two wings, the three-leaf radiator fin) from the MuJoCo simulation in 3D, with the 11-step sequence, failure cases, verdict and risks.',
    build: 'Assembly sequence from the v0.5 bill of materials, cumulative mass against the total, and the stowed checks.',
    orbit: 'Live orbit and ground track at 550 km, 13:00, SLEE attitude, passes over three stations, link budget, data volume, checks against Orekit.',
    thermal: 'The heat path from die to radiator and the mission simulator for v0.5, re-run in the browser as controls change.',
    compute: 'GPU power-cap control, the data path from prompt to token, radiation dose and single events.',
    compact: 'Stowed volume and bulk density against flown and published satellites; the v0.5 Half-plate fit and the v0.3 fold.',
    reentry: 'Thruster, station keeping, re-entry with and without propulsion, demise and the casualty expectation against the limit.',
    drawings: `The ${(D.sheets || []).length}-sheet A3 drawing set (being redrawn for the three-leaf fin and the vault braces) and the hidden-line viewer of the v0.5 CAD, with links into the other views.`,
    tools: 'The study\'s tools against public reference tools: CalculiX against NASTRAN-95 and MYSTRAN, Orekit against GMAT, Basilisk against NASA 42, the thermal models against an open solver.',
    evidence: 'v0.5 and earlier check scripts with deliberate errors, tools run, claims, open items and every study figure.',
  };
  const vrows = (ctx.views || []).filter((v) => v.id !== 'overview').map((v) => [String(ctx.views.indexOf(v) + 1), go(v.id, v.title), v.group, WHAT[v.id] || v.sub]);
  inn.append(ui.tabcap('Views and what each answers.', 'The 3D views use a dark workspace; the others are light reading pages.'), ui.table(['No.', 'View', 'Group', 'Contents'], vrows, { numeric: [0] }));

  // ------------------------------------------------------------ 6: sources
  inn.append(el('h2', {}, el('span', { class: 'secno' }, EV && EV.A_heat ? '7' : '6'), 'Sources and provenance'),
    el('ol', { class: 'refs' },
      el('li', {}, 'Current design: ', el('code', {}, 'data/design.json'), ' written by ', el('code', {}, 'sim/v05_assemble.py'), '; v0.3 frozen in ', el('code', {}, 'data/design_v0.3.json'), '.'),
      el('li', {}, 'Propulsion and GNC: ', el('code', {}, 'docs/v05-propulsion-gnc.md'), ', ', el('code', {}, 'data/v05_propulsion.json'), ', ', el('code', {}, 'data/v05_orbit.json'), ', ', el('code', {}, 'data/v05_attitude.json'), '.'),
      el('li', {}, 'Deployment: ', el('code', {}, 'docs/v05-deployment.md'), ' (three-leaf fin: section 8), ', el('code', {}, 'data/v05_deployment.json'), ', ', el('code', {}, 'site/' + (V5.keyframes || 'data/deploy_keyframes_v05b.json')), ' (the two-leaf run stays in ', el('code', {}, 'site/data/deploy_keyframes.json'), ' as a record).'),
      el('li', {}, 'Rideshare re-sizing: ', el('code', {}, 'docs/v04-rideshare-design.md'), ', ', el('code', {}, 'data/v04_mass_ledger.json'), '; vault lid and clash check: ', el('code', {}, 'docs/structure-study.md'), ' section 10.'),
      el('li', {}, 'Structure: whole-satellite FE in CalculiX, NASTRAN-95 and MYSTRAN and the vault-support fix: ', el('code', {}, 'docs/structure-study.md'), ' sections 12 and 12.11, ', el('code', {}, D.xcheck && D.xcheck.fe_current || 'data/fe_three_solvers_v05b_fix.json'), ', ', el('code', {}, 'data/fe_vault_support.json'), '.'),
      el('li', {}, 'Thermal fix O6a and the Elmer cross-check: ', el('code', {}, 'docs/xcheck-thermal.md'), ' section 10.1, ', el('code', {}, 'data/xcheck_thermal.json'), ', ', el('code', {}, 'sim/fin_env_correction.py'), '.'),
      el('li', {}, `Site data bundle, ${m.date}, `, el('code', {}, 'site/data/bundle.json'), ', built by ', el('code', {}, 'sim/build_site_data.py'), '.'),
      el('li', {}, 'White paper, technical report and drawing set (PDF, v0.5).')),
    el('p', { class: 'faint', style: { fontSize: '12.5px' } }, 'Tags: [P] primary source read, [S] secondary source, [U] uncertain, [C] computed in this study, [A] assumed. A value tagged [C] is the output of a model, not a measurement.'));

  return { unmount() { style.remove(); doc.remove(); } };
}
