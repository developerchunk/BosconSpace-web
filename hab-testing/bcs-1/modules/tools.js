// View "Independent tools" (#tools): the study's own tools against public reference tools, one section per discipline.
// 1 Structures: CalculiX against NASTRAN-95 and MYSTRAN (data/fe_three_solvers*.json, docs/fe-solvers.md); the whole-satellite cases come
//   from the current design's file (xcheck.fe_current), and the vault-support decision with its open findings (data.v05.vault_support,
//   data/fe_vault_support.json, docs/structure-study.md s12.11)
// 2 Orbit: Orekit against NASA GMAT (data/xcheck_gmat.json, docs/xcheck-gmat-42.md)
// 3 Attitude: Basilisk against NASA 42 (data/xcheck_42.json, docs/xcheck-gmat-42.md)
// 4 Thermal: the mission simulator and CalculiX against an open thermal tool, Elmer preferred (data/xcheck_thermal.json, docs/xcheck-thermal.md)
// 5 Done earlier, for the record: Geant4 against the Bethe estimate, MuJoCo against closed-form mechanics, the thermal and orbit ports.
// 6 Tools considered and not used (research/10-open-source-tools.md section g).
// The results files are copied into the bundle by sim/build_site_data.py (ctx.data.xcheck) when they exist. A missing file, a file that
// does not parse, or a case that is not in the file prints as plain text ("not yet run", "running", "not in the file yet"); no value is
// ever filled in by this page. The row format the page reads is described in site/MODULES.md. No em dash anywhere (project rule).
import * as A from './orbit/astro.js';
import { runChecks } from './orbit/checks.js';
import { LIMITS as TH_LIMITS } from './thermal/validate.js';

const CSS = `
.it-nav { position: sticky; top: 0; z-index: 6; display: flex; flex-wrap: wrap; gap: 0 16px; align-items: baseline; margin: 8px 0 8px; padding: 0; white-space: nowrap;
  background: var(--bg); border-bottom: 1px solid var(--line2); }
.it-nav .otp { color: var(--faint); font-size: 12px; font-weight: 600; flex: none; padding: 10px 0 9px; }
.it-nav button { font-size: 12.5px; padding: 10px 0 8px; border: 0; border-bottom: 2px solid transparent; border-radius: 0; color: var(--dim); background: none; cursor: pointer; flex: none; }
.it-nav button:hover { color: var(--text); border-bottom-color: var(--line2); }
.it-sec { scroll-margin-top: 48px; }
.it-sec .who { color: var(--dim); font-size: 13px; margin: 0 0 4px; max-width: 90ch; }
.it .t td { font-size: 13px; vertical-align: top; }
.it .t td .sub, .it .t td a { overflow-wrap: break-word; }
.it .t td.num { white-space: normal; }
.it .it-tw { overflow-x: auto; max-width: 100%; }
.it .it-tw > .t { width: 100%; }
.it .t td .sub { display: block; color: var(--faint); font-size: 11.5px; margin-top: 2px; white-space: normal; }
.it .res { font-weight: 600; white-space: nowrap; }
.it .res.ok { color: var(--ok); } .it .res.bad { color: var(--bad); } .it .res.na { color: var(--dim); font-weight: 450; }
.it .pend { color: var(--dim); white-space: normal; }
.it .src { font: 12px var(--mono); color: var(--faint); margin: 6px 0 0; }
.it .mean { max-width: 84ch; }
.it .plotwrap { max-width: 980px; }
`;

// the planned cross-checks; case ids as given in the work order, titles come from the results files when they exist
const PLAN = [
  { key: 'fe', title: 'Structures', ours: 'CalculiX 2.23', oursNote: 'GPL-2.0 [P]', theirs: ['NASTRAN-95', 'MYSTRAN'],
    theirsNote: 'NASTRAN-95: NASA, NASA Open Source Agreement 1.3 [P]; MYSTRAN: MIT on PyPI [P] (research/10 s g)', cases: ['B1', 'B2', 'B3', 'B4', 'B5'],
    later: 'then the whole-satellite v0.5 model', files: 'data/fe_three_solvers*.json', doc: 'docs/fe-solvers.md',
    context: 'Every structural number in the study (stowed modes, quasi-static margins, random and shock response, the vault lid) comes from CalculiX. Until this section no Nastran had been run (research/10 s g); the whole-satellite model now runs in all three solvers, so the wording is "CalculiX, cross-checked in NASTRAN-95 and MYSTRAN" for the results listed here, and "CalculiX" alone for everything else. NASTRAN-95 is NASA\'s original code and MYSTRAN an independent solver that reads the same input deck, so one deck run in three solvers separates a modelling error from a solver error.' },
  { key: 'gmat', title: 'Orbit', ours: 'Orekit', oursNote: '', theirs: ['NASA GMAT'],
    theirsNote: 'GMAT: NASA GSFC, Apache 2.0 [S], NASA catalog GSC-19640-1 [P] (research/10 s g)', cases: ['G1', 'G2', 'G3', 'G4', 'G5'],
    files: 'data/xcheck_gmat.json', doc: 'docs/xcheck-gmat-42.md',
    context: 'Orekit produced the station keeping, the decay and the pass statistics at 550 km. GMAT is NASA\'s mission design tool and the one a reviewer knows; agreement on the same cases means the orbit numbers do not depend on one library.' },
  { key: 'f42', title: 'Attitude', ours: 'Basilisk', oursNote: 'ISC [P]', theirs: ['NASA 42'],
    theirsNote: '42: NASA GSFC, open source since 2014 [P NTRS 20180000954], NASA catalog GSC-16720-1 (research/10 s g)', cases: ['F1', 'F2', 'F3', 'F4'],
    files: 'data/xcheck_42.json', doc: 'docs/xcheck-gmat-42.md',
    context: 'Basilisk produced the SLEE-V attitude results (wheel momentum, torques, pointing). NASA 42 is an independent multibody attitude and orbit simulator; agreement on the same cases checks the dynamics and environment models, not the guidance law choice.' },
  { key: 'thermal', title: 'Thermal', ours: 'mission simulator and CalculiX', oursNote: '', theirs: ['Elmer FEM (preferred)'],
    theirsNote: 'Elmer: GPL-2.0 [P] (research/10 tool register); the tool actually used is named in the results file', cases: [],
    files: 'data/xcheck_thermal.json', doc: 'docs/xcheck-thermal.md',
    context: 'The temperatures in the Thermal view come from the project\'s own lumped mission simulator, with CalculiX for the conduction checks. An open thermal solver run on the same geometry and loads shows whether the lumped network and the view factors hold.' },
];

export async function mount(root, ctx) {
  const { ui, data } = ctx;
  const { el, tag } = ui;
  ui.resetNumbering();
  const style = el('style', {}, CSS);
  document.head.append(style);
  const scroller = el('div', { class: 'doc it' });
  const page = el('div', { class: 'doc-in' });
  scroller.append(page);
  root.append(scroller);
  const disposers = [];
  const X = data.xcheck || {};

  // ---------------------------------------------------------------- number formatting (values as given; nothing estimated here)
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  // significant digits: 4 by default; a pair of values (ours, theirs) gets the fewest digits that still tell them apart (up to 12)
  const fnum = (v, dig = 4) => {
    if (!isNum(v)) return v === null || v === undefined ? 'n/a' : String(v);
    const a = Math.abs(v);
    if (v === 0) return '0';
    if (a >= 1e6 || a < 1e-3) return v.toExponential(Math.max(1, dig - 1));
    return String(+v.toPrecision(dig));
  };
  const digitsFor = (a, b) => { let d = 4; if (isNum(a) && isNum(b) && a !== b) while (d < 12 && fnum(a, d) === fnum(b, d)) d++; return d; };
  const withUnit = (v, u, dig) => (isNum(v) ? `${fnum(v, dig)}${u && u !== '-' ? '\u00a0' + u.replace(/ /g, '\u00a0') : ''}` : fnum(v));
  const res = (p) => (p === true ? el('span', { class: 'res ok' }, 'pass') : p === false ? el('span', { class: 'res bad' }, 'fail') : el('span', { class: 'res na' }, 'not stated'));
  const pend = (s) => el('span', { class: 'pend' }, s);
  const valCell = (v, u, t, dig) => (isNum(v) ? el('span', {}, withUnit(v, u, dig), ' ', tag(t || 'C')) : pend(fnum(v)));

  // ---------------------------------------------------------------- reading a results file (tolerant of field names; see site/MODULES.md)
  const first = (o, keys) => { for (const k of keys) if (o && o[k] !== undefined && o[k] !== null) return o[k]; return undefined; };
  const OURS = ['ours', 'our', 'our_value', 'ours_value', 'value_ours', 'calculix', 'orekit', 'basilisk', 'sim', 'mission_sim'];
  const THEIRS = ['theirs', 'their', 'their_value', 'theirs_value', 'value_theirs', 'reference', 'ref', 'public'];
  const TOOLKEYS = { nastran95: 'NASTRAN-95', nastran_95: 'NASTRAN-95', mystran: 'MYSTRAN', gmat: 'NASA GMAT', nasa42: 'NASA 42', '42': 'NASA 42', elmer: 'Elmer' };
  function rowsOf(c) {
    const list = first(c, ['rows', 'quantities', 'comparisons', 'metrics', 'results']);
    if (Array.isArray(list)) return list;
    if (list && typeof list === 'object') return Object.entries(list).map(([k, v]) => Object.assign({ quantity: k }, v));
    return first(c, OURS) !== undefined ? [c] : [];
  }
  // one table row per public tool: a row whose reference is a map {tool: value} (or which carries per-tool keys) expands
  function expand(r, defaultTool) {
    const label = first(r, ['quantity', 'label', 'name', 'metric', 'what']) || 'value';
    const unit = first(r, ['unit', 'units']) || '';
    const ours = first(r, OURS);
    let theirs = first(r, THEIRS);
    const toolMap = {};
    if (theirs && typeof theirs === 'object' && !Array.isArray(theirs)) Object.assign(toolMap, theirs);
    for (const [k, nm] of Object.entries(TOOLKEYS)) if (r[k] !== undefined) toolMap[nm] = r[k];
    const pick = (v, tool) => (v && typeof v === 'object' && !Array.isArray(v) ? (v[tool] !== undefined ? v[tool] : first(v, Object.keys(TOOLKEYS).filter((k) => TOOLKEYS[k] === tool))) : v);
    const diffRaw = first(r, ['diff', 'difference', 'delta', 'diff_pct', 'rel_diff_pct', 'rel_diff', 'abs_diff']);
    const diffUnit = first(r, ['diff_unit']) || (r.diff_pct !== undefined || r.rel_diff_pct !== undefined ? '%' : unit);
    const limRaw = first(r, ['limit', 'tolerance', 'tol']);
    const limUnit = first(r, ['limit_unit']) || diffUnit;
    const passRaw = first(r, ['pass', 'ok', 'passed']);
    const resultRaw = first(r, ['result', 'verdict']);
    const passOf = (tool) => { const p = pick(passRaw, tool); if (typeof p === 'boolean') return p; const q = pick(resultRaw, tool); return typeof q === 'string' ? (/^pass/i.test(q) ? true : /^fail/i.test(q) ? false : undefined) : undefined; };
    const tools = Object.keys(toolMap).length ? Object.keys(toolMap) : [first(r, ['tool', 'public_tool', 'reference_tool']) || defaultTool];
    const tg = String(r.tag || 'C').replace(/[\[\]\s]/g, '').split('/')[0] || 'C';
    const note = typeof (r.note || r.comment) === 'string' ? (r.note || r.comment) : '';
    // a file whose differences are each solver against an analytic reference (diff_basis): one row for our tool against the reference,
    // then one row per public tool against the same reference, each with its own stated pass
    if (isNum(r.reference) && /reference/i.test(r.diff_basis || '') && diffRaw && typeof diffRaw === 'object') {
      const oursKey = Object.keys(diffRaw).find((k) => !(k in toolMap));
      const out = [{ label, unit, ours, theirs: r.reference, tool: 'analytic reference', diff: oursKey ? diffRaw[oursKey] : undefined, diffUnit, limit: pick(limRaw, oursKey), limUnit, pass: oursKey ? passOf(oursKey) : undefined, tag: tg, basis: `${oursKey || 'ours'} against the reference`, note }];
      for (const tool of Object.keys(toolMap)) out.push({ label, unit, ours, theirs: toolMap[tool], tool, diff: pick(diffRaw, tool), diffUnit, limit: pick(limRaw, tool), limUnit, pass: passOf(tool), tag: tg, basis: `${tool} against the reference`, note });
      return out;
    }
    return tools.map((tool) => ({ label, unit, ours, theirs: Object.keys(toolMap).length ? toolMap[tool] : theirs, tool, diff: pick(diffRaw, tool), diffUnit, limit: pick(limRaw, tool), limUnit, pass: passOf(tool), tag: tg, note }));
  }
  function parse(rec, plan) {
    if (!rec || rec.status === 'missing') return { status: 'missing', file: rec ? rec.file : plan.files, cases: new Map() };
    if (rec.status === 'unreadable') return { status: 'unreadable', file: rec.file, error: rec.error, cases: new Map() };
    const d = rec.data || {};
    let list = first(d, ['cases', 'benchmarks', 'results', 'checks']);
    if (!list) { const ks = Object.keys(d).filter((k) => /^[A-Z]{1,2}\d+$/.test(k)); if (ks.length) list = Object.fromEntries(ks.map((k) => [k, d[k]])); }
    const cases = new Map();
    if (Array.isArray(list)) list.forEach((c, i) => cases.set(String(first(c, ['id', 'case', 'key']) || `case ${i + 1}`), c));
    else if (list && typeof list === 'object') for (const [k, c] of Object.entries(list)) cases.set(String(first(c, ['id', 'case']) || k), c);
    return { status: 'present', file: rec.file, written: rec.written_utc, meta: d.meta || d.about || null, keys: Object.keys(d), recognised: cases.size > 0, cases };
  }

  // ---------------------------------------------------------------- the vault-support decision (structures section): results from data/fe_vault_support.json;
  // the insert threshold +0.05 and the 1.9 joint factor are the criteria as stated in docs/structure-study.md s12.11.4 and s12.11.5
  function vaultSupport(s, VS) {
    const V = VS.variants || {}, C = V[VS.chosen], S0 = V.S0, cr = VS.criteria || {};
    if (!C) return;
    const SOL = [['calculix', 'CalculiX'], ['nastran95', 'NASTRAN-95'], ['mystran', 'MYSTRAN']];
    const f = (x, d = 1) => (isNum(x) ? x.toFixed(d) : 'n/a');
    const sg = (x, d = 2) => (isNum(x) ? (x >= 0 ? '+' : '') + x.toFixed(d) : 'n/a');
    const modal = (v) => SOL.map(([k]) => (v.modal && v.modal[k] && isNum(v.modal[k].f_hz) ? f(v.modal[k].f_hz) : 'n/a')).join(' / ');
    const valid = (v) => SOL.filter(([k]) => v.random && v.random[k] && v.random[k].dc_valid);
    s.append(el('h3', {}, `The vault-support decision: ${VS.chosen} chosen`),
      el('p', { class: 'mean' }, `On its four posts the vault's first mode is ${modal(S0)} Hz (CalculiX / NASTRAN-95 / MYSTRAN) `, tag('C'), ` against at least ${f(cr.vault_mode_min_hz, 0)} Hz `, tag('A'),
        ': the cap under the two rails is too compliant. Every option below was run in the same whole-satellite FE. Criteria, stated before the random results were read: C1 the vault mode in every solver; C2 bound B margins above 0 (',
        cr.bound_b || 'n/a', '); C3 random (', cr.random || 'n/a', `), inserts at or above +0.05; C4 the GPU mount at most the GEVS qualification level, ${f(cr.gevs_qual_grms, 1)} Grms `, tag('P'),
        ', on each axis; among the options that pass, the lightest. Only solvers that pass the force-balance check R2 count.'));
    const rows = Object.entries(V).map(([id, v]) => {
      const rv = valid(v), R = v.random || {};
      const ins = rv.length ? rv.map(([k, nm]) => `${sg(R[k].insert_ms_1p9)} ${nm}`).join(', ') : 'not run';
      const gpu = rv.length ? rv.map(([k, nm]) => `${f(Math.max(...R[k].gpu_grms_xyz) / R[k].gevs_qual_grms, 2)} ${nm}`).join(', ') : 'not run';
      const vd = v.verdict ? (v.verdict.ok ? el('span', { class: 'res ok' }, id === VS.chosen ? 'passes, chosen' : 'passes') : el('span', { class: 'res bad' }, 'fails', el('span', { class: 'sub' }, v.verdict.failed.join('; ')))) : el('span', { class: 'res na' }, 'probe or not taken to the random stage');
      return [el('span', {}, el('b', {}, id), el('span', { class: 'sub' }, v.description)), `${f(1000 * v.extra_cad_kg, 0)} / ${f(1000 * v.extra_total_kg, 0)}`, modal(v), ins, gpu, vd];
    });
    s.append(ui.tabcap('Vault-support options in the whole-satellite FE.', 'Added mass: CAD parts / with 7 % harness and 25 % growth [C from A]. Insert margin: 3 sigma random with the 1.9 joint factor, per valid solver (check R2); GPU: worst axis over the GEVS qualification level, per valid solver. Source: data/fe_vault_support.json (sim/fe_vault_support.py, sim/fe_vault_random.py, sim/fe_vault_report.py); docs/structure-study.md s12.11.'),
      el('div', { class: 'it-tw' }, ui.table(['Option', 'Added mass (g)', 'Vault mode CalculiX / NASTRAN-95 / MYSTRAN (Hz)', 'Inserts, random MS with 1.9', 'GPU mount, worst axis / qualification', 'Criteria C1 to C4'], rows, { numeric: [1, 2] })));
    // the chosen fix in the three solvers and its open findings, stated plainly
    const RR = (data.v05 && data.v05.vault_random && data.v05.vault_random[VS.chosen]) || null;   // the random run repeated with the design (structure-study 12.13)
    const R = RR || C.random || {}, rv = valid(RR ? { random: RR } : C), inv = SOL.filter(([k]) => R[k] && R[k].dc_valid === false);
    const st = C.static || {};
    const hdAllow = rv.length ? (1 + R[rv[0][0]].hd_wing_ms_1p9) * 1.9 * R[rv[0][0]].hd_wing_3s_n : null;   // the allowable the margins imply [A]
    const gpuW = rv.map(([k, nm]) => ({ nm, g: Math.max(...R[k].gpu_grms_xyz), q: R[k].gevs_qual_grms })).sort((a, b) => b.g - a.g)[0];
    s.append(el('h3', {}, `Open findings for ${VS.chosen}`), el('ul', { class: 'mean' },
      el('li', {}, el('b', {}, 'Hold-downs: preload sized, not tested. '), `The 3 sigma hold-down loads are ${rv.map(([k, nm]) => `${f(R[k].hd_wing_3s_n, 0)} N (wing) and ${f(R[k].hd_radiator_3s_n, 0)} N (radiator) in ${nm}`).join('; ')} `, tag('C'),
        (data.v05 && data.v05.holddown && data.v05.holddown.wing) ? `; sized on them with the 1.9 factor, the preloads are ${f(data.v05.holddown.wing.preload_n, 0)} N per wing stack on ${data.v05.holddown.wing.device || 'its device'} (scatter admitted +-${f(100 * data.v05.holddown.wing.scatter_admissible, 1)} %) and ${f(data.v05.holddown.radiator.preload_n, 0)} N at the radiator on ${data.v05.holddown.radiator.device || 'its device'} (docs/structure-study.md 12.12 to 12.14). The superseded check ` : '; the superseded check ',
        `scored them against a holding allowable of ${f(hdAllow, 0)} N that is assumed and has no source `, tag('A'), `; with the posts alone the margins were wing ${sg(S0.random.calculix.hd_wing_ms_1p9)}, radiator ${sg(S0.random.calculix.hd_radiator_ms_1p9)} (CalculiX), so this is a finding about the stacks on one hold-down each, not about the vault. Bound B gives ${f(st.calculix && st.calculix.hd_wing_max_n, 0)} and ${f(st.calculix && st.calculix.hd_radiator_max_n, 0)} N (CalculiX). A vibration test of a preloaded stack with a load-measuring bolt is what retires it.`),
      gpuW ? el('li', {}, el('b', {}, 'The GPU mount is close to its qualification level. '), `Worst axis ${f(gpuW.g, 1)} Grms (${gpuW.nm}), ${f(gpuW.g / gpuW.q, 2)} of the ${f(gpuW.q, 1)} Grms GEVS qualification level `, tag('C'), `; on the posts alone it was ${f(Math.max(...S0.random.mystran.gpu_grms_xyz), 1)} Grms (MYSTRAN), the stiffer support moves the vault modes up the flat PSD. The board is a rigid mass in this FE; its own plate modes are not in `, tag('U'), '.') : null,
      el('li', {}, el('b', {}, 'The brace foot joint is not designed. '), `The braces carry ${rv.filter(([k]) => isNum(R[k].brace_axial_3s_n)).map(([k, nm]) => `${f(R[k].brace_axial_3s_n, 0)} N (${nm})`).join(', ') || 'n/a'} at 3 sigma into a clip under the post flange and a cleat on a bonded doubler on the shear web; neither has an allowable `, tag('U'), '; the 8 g per end is a mass allowance, not a design.'),
      inv.length ? el('li', {}, el('b', {}, `${inv.map(([, nm]) => nm).join(', ')}: random numbers not used. `), `In the braced configuration it fails the force-balance check R2: the vertical force through the inserts and braces is ${inv.map(([k]) => f(R[k].dc_force_kg, 2)).join(', ')} kg against the ${f(R[inv[0][0]].dc_carried_kg, 2)} kg carried (limit 10 %); its modes and static results stand, its random results are flagged invalid. The cause was not found.`) : null));
    s.append(el('p', { class: 'src' }, 'Source: data/fe_vault_support.json; docs/structure-study.md s12.11.1 to s12.11.9'));
  }

  // ---------------------------------------------------------------- page header
  const nav = el('nav', { class: 'it-nav', 'aria-label': 'On this page' }, el('span', { class: 'otp' }, 'On this page'));
  page.append(el('h1', {}, 'Independent tools: our results against public reference tools'),
    el('p', { class: 'lede' }, 'Each discipline below re-runs cases from the study in a public tool, most of them NASA\'s, and puts the two answers side by side with the limit for agreement. ',
      'A row says "not yet run" until its results file exists; this page never fills in a value. Agreement checks the tool on that case, not the design.'));
  const byline = el('div', { class: 'byline' });
  page.append(byline, nav);
  const navs = [];
  let secNo = 0;
  function section(id, title, short) {
    secNo++;
    const s = el('section', { class: 'it-sec', id: 'it-' + id });
    s.append(el('h2', {}, el('span', { class: 'secno' }, String(secNo)), title));
    page.append(s);
    navs.push(el('button', { type: 'button', title, onclick: () => s.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, short || title));
    return s;
  }

  // ---------------------------------------------------------------- figure 1 host (filled once all sections are known)
  const sFig = el('section', { class: 'it-sec', id: 'it-summary' });
  sFig.append(el('h2', {}, 'Every comparison against its limit'));
  page.append(sFig);
  navs.push(el('button', { type: 'button', title: 'Every comparison against its limit', onclick: () => sFig.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, 'Summary'));
  const figHost = el('div', { class: 'plotwrap' });
  sFig.append(figHost);
  const ratios = [];   // {label, value (|difference| / limit), ok}

  // ---------------------------------------------------------------- sections 1 to 4: the planned cross-checks
  const HEAD = ['Our tool', 'Public tool', 'Case', 'Our value', 'Their value', 'Difference', 'Limit', 'Result'];
  const tally = { planned: 0, withResult: 0, pass: 0, fail: 0, unstated: 0, files: 0 };
  for (const plan of PLAN) {
    const recs0 = plan.key === 'fe' ? (Array.isArray(X.fe) ? X.fe : [X.fe]) : [X[plan.key]];
    // structures: the current design's whole-satellite file is read last, so its cases (M1, M2, Q1) replace those of the earlier v0.5 runs
    const recs = plan.key === 'fe' && X.fe_current ? [...recs0.filter((r) => r && r.file !== X.fe_current), ...recs0.filter((r) => r && r.file === X.fe_current)] : recs0;
    const parsed = recs.map((r) => parse(r, plan));
    const present = parsed.filter((p) => p.status === 'present');
    // the tool actually used, from the file (thermal: meta.tool; structures: meta.solvers)
    for (const p of present) { const m = p.meta || {}; if (typeof m.tool === 'string' && plan.key !== 'fe') plan.theirs = [m.tool]; }
    tally.files += present.length ? 1 : 0;
    const s = section(plan.key, `${plan.title}: ${plan.ours} against ${plan.theirs.join(' and ')}`, plan.title);
    s.append(el('p', { class: 'who' }, `Public tool${plan.theirs.length > 1 ? 's' : ''}: ${plan.theirsNote}.`, plan.oursNote ? ` Our tool: ${plan.ours}, ${plan.oursNote}.` : ''));
    // case list: planned ids first, then any extra case in the files
    const all = new Map();
    for (const id of plan.cases) all.set(id, null);
    for (const p of present) for (const [id, c] of p.cases) all.set(id, { c, p });
    if (!all.size) all.set(`cases in ${plan.doc}`, null);
    const rows = [];
    let nCmp = 0, nPass = 0, nFail = 0, nUn = 0, nPend = 0, nInfo = 0;
    const fileState = present.length ? null : parsed.find((p) => p.status === 'unreadable') ? 'file unreadable (being written?)' : 'not yet run';
    for (const [id, hit] of all) {
      if (plan.cases.includes(id) || hit) tally.planned++;
      if (!hit) {
        nPend++;
        const why = fileState || 'not in the file yet';
        rows.push([plan.ours, plan.theirs.join(', '), el('span', {}, id, plan.cases.includes(id) ? el('span', { class: 'sub' }, 'definition in ' + plan.doc) : null), pend(why), pend(why), 'n/a', 'n/a', el('span', { class: 'res na' }, why)]);
        continue;
      }
      const { c } = hit;
      const title = first(c, ['title', 'name', 'description', 'label']) || '';
      const status = String(first(c, ['status', 'state']) || '').toLowerCase();
      const caseCell = el('span', {}, id, title ? el('span', { class: 'sub' }, title) : null, plan.key === 'fe' && present.length > 1 ? el('span', { class: 'sub' }, hit.p.file + (hit.p.file === X.fe_current ? ', current design' : '')) : null);
      const rws = rowsOf(c).flatMap((r) => expand(r, plan.theirs[0]));
      if (!rws.length || /running|queued|not run|pending/.test(status)) {
        nPend++;
        const why = /running/.test(status) ? 'running' : /queued|pending/.test(status) ? 'queued' : rws.length ? status : (status || 'no result rows in the file');
        rows.push([plan.ours, plan.theirs.join(', '), caseCell, pend(why), pend(why), 'n/a', 'n/a', el('span', { class: 'res na' }, why)]);
        continue;
      }
      tally.withResult++;
      rws.forEach((r, k) => {
        // a stated pass whose own difference exceeds its own limit (same unit) is shown as inconsistent and counted as a fail
        const sameU = isNum(r.diff) && isNum(r.limit) && r.diffUnit === r.limUnit;
        if (r.pass === true && sameU && Math.abs(r.diff) > r.limit) { r.pass = false; r.inconsistent = true; }
        const info = (r.limit === null || r.limit === undefined) && r.pass === undefined;
        if (info) nInfo++; else { nCmp++; if (r.pass === true) nPass++; else if (r.pass === false) nFail++; else nUn++; }
        if (isNum(r.diff) && isNum(r.limit) && r.limit > 0 && r.diffUnit === r.limUnit) ratios.push({ label: `${id} ${String(r.label).slice(0, 18)}, ${r.tool.replace('NASA ', '')}`, value: Math.abs(r.diff) / r.limit, ok: r.pass !== false && Math.abs(r.diff) <= r.limit });
        rows.push([plan.ours, r.tool, k === 0 || rws[k - 1].label !== r.label ? el('span', {}, caseCell.cloneNode(true), el('span', { class: 'sub' }, r.label)) : el('span', { class: 'sub' }, r.label),
          valCell(r.ours, r.unit, r.tag, digitsFor(r.ours, r.theirs)), valCell(r.theirs, r.unit, r.tag, digitsFor(r.ours, r.theirs)),
          el('span', {}, isNum(r.diff) ? withUnit(r.diff, r.diffUnit === '-' ? '' : r.diffUnit) : fnum(r.diff), r.basis ? el('span', { class: 'sub' }, r.basis) : null),
          isNum(r.limit) ? withUnit(r.limit, r.limUnit === '-' ? '' : r.limUnit) : 'none',
          r.inconsistent ? el('span', { class: 'res bad' }, 'file says pass, difference over the limit') : ((r.limit === null || r.limit === undefined) && r.pass === undefined) ? el('span', { class: 'res na' }, 'information, no limit') : res(r.pass)]);
      });
    }
    tally.pass += nPass; tally.fail += nFail; tally.unstated += nUn;
    const role = (p) => (plan.key !== 'fe' || !X.fe_current ? '' : p.file === X.fe_current ? ' (current design: final layout, three-leaf fin, vault braces; its cases are the ones shown)' : p.meta && p.meta.model ? ' (earlier v0.5 run, superseded by the current file: history)' : '');
    const fileTxt = parsed.map((p) => (p.status === 'present' ? `${p.file}${role(p)}, written ${p.written}${p.recognised ? '' : ', format not recognised by this page (top-level keys: ' + p.keys.join(', ') + ')'}` : p.status === 'unreadable' ? `${p.file} does not parse (${p.error})` : `${p.file} not present in this build`)).join('; ');
    s.append(ui.tabcap(`${plan.ours.charAt(0).toUpperCase() + plan.ours.slice(1)} against ${plan.theirs.join(' and ')}${plan.cases.length ? `, cases ${plan.cases[0]} to ${plan.cases[plan.cases.length - 1]}` : ''}${plan.later ? ', ' + plan.later : ''}.`,
      `${nCmp ? `${nCmp} comparisons, ${nPass} pass, ${nFail} fail, ${nUn} without a stated result${nInfo ? `, plus ${nInfo} information rows without a limit` : ''}; ` : ''}${nPend ? `${nPend} case${nPend > 1 ? 's' : ''} without results. ` : ''}Results: ${fileTxt}.`));
    s.append(el('div', { class: 'it-tw' }, ui.table(HEAD, rows, { numeric: [3, 4, 5, 6] })));
    // a fix study written into the same file as "options" (thermal): shown as given, one row per option, scalar fields only
    for (const p of present) {
      const opts = p.status === 'present' && recs.find((rc) => rc.file === p.file) && (recs.find((rc) => rc.file === p.file).data || {}).options;
      if (!opts) continue;
      const list = Array.isArray(opts) ? opts : Object.entries(opts).map(([k, v]) => Object.assign({ option: k }, typeof v === 'object' && v ? v : { value: v }));
      const keys = [...new Set(list.flatMap((o) => Object.keys(o).filter((k) => ['string', 'number', 'boolean'].includes(typeof o[k]))))].slice(0, 7);
      if (!keys.length) continue;
      s.append(ui.tabcap(`Fix options studied (${p.file}, "options").`, 'As written in the file; this page does not rank them.'),
        el('div', { class: 'it-tw' }, ui.table(keys, list.map((o) => keys.map((k) => (typeof o[k] === 'number' ? fnum(o[k]) : o[k] === undefined ? 'n/a' : String(o[k])))), { numeric: keys.map((k, i) => (list.some((o) => typeof o[k] === 'number') ? i : -1)).filter((i) => i >= 0) })));
    }
    if (plan.key === 'fe' && data.v05 && data.v05.vault_support) vaultSupport(s, data.v05.vault_support);
    // what this means
    let verdict;
    if (!present.length) verdict = `No results yet: ${parsed[0].status === 'unreadable' ? 'the results file exists but does not parse, so it is probably still being written' : 'the results file is not in this build'}. Nothing here confirms or contradicts the study until it is.`;
    else if (!nCmp) verdict = 'The results file is present but holds no finished comparison yet.';
    else if (nFail) verdict = `${nFail} of ${nCmp} comparisons are outside their limits (red above): for those cases the study's ${plan.ours} numbers are not confirmed and the difference needs an explanation before they are used.${nUn ? ` ${nUn} carry no stated result.` : ''}${nPend ? ` ${nPend} case${nPend > 1 ? 's are' : ' is'} still without results.` : ''}`;
    else if (nUn) verdict = `${nPass} of ${nCmp} comparisons are within their limits; ${nUn} carry no stated result in the file, so they confirm nothing yet.${nPend ? ` ${nPend} case${nPend > 1 ? 's are' : ' is'} still without results.` : ''}`;
    else verdict = `All ${nCmp} comparisons are within their limits: on these cases ${plan.ours} and ${plan.theirs.join(' and ')} agree.${nPend ? ` ${nPend} case${nPend > 1 ? 's are' : ' is'} still without results.` : ''} This covers the cases run, not every model in the study.`;
    s.append(el('h3', {}, 'What this means'), el('p', { class: 'mean' }, plan.context), el('p', { class: 'mean' }, el('b', {}, verdict)));
    s.append(el('p', { class: 'src' }, `Source: ${plan.files}; ${plan.doc}`));
  }

  // ---------------------------------------------------------------- section 5: done earlier, for the record
  const s5 = section('done', 'Done earlier, for the record', 'Done earlier');
  s5.append(el('p', { class: 'who' }, 'These comparisons already ran in the study or run live in this site. Each one has a deliberate-error twin that fails (docs/verification-matrix.md).'));
  const done = [];
  // Geant4 against the Bethe estimate (rad study check 2, limit 15 %)
  const RB = data.radiation && data.radiation.checks && data.radiation.checks.bethe;
  if (RB) for (const [k, v] of Object.entries(RB)) {
    const mm = k.replace('Al_', '').replace('mm', ' mm Al'), d = 100 * (v.ratio - 1);
    ratios.push({ label: `Geant4 vs Bethe, ${mm}`, value: Math.abs(d) / 15, ok: Math.abs(d) <= 15 });
    done.push(['Geant4', el('span', {}, 'Bethe estimate', el('span', { class: 'sub' }, 'same AP-8 MIN input, research/05')), el('span', {}, 'proton dose behind ' + mm, el('span', { class: 'sub' }, 'rad(Si) per year')),
      valCell(v.geant4, 'rad/yr'), valCell(v.bethe, 'rad/yr'), `${d >= 0 ? '+' : ''}${d.toFixed(1)} %`, '15 %', res(Math.abs(d) <= 15)]);
  }
  // MuJoCo against closed-form mechanics (sim/v05_deploy_validate.py); limits from the validation table of docs/v05-deployment.md
  const VD = data.v05 && data.v05.deployment && data.v05.deployment.validation;
  const mj = (data.v05 && data.v05.deployment && data.v05.deployment.meta && data.v05.deployment.meta.software || 'MuJoCo').split(' (')[0];
  if (VD) {
    const add = (cs, sub, short, ours, theirs, u, diff, diffU, lim, limU) => {
      const pass = Math.abs(diff) <= lim;
      if (lim > 0) ratios.push({ label: `${mj.split(' ')[0]} ${cs} ${short}`, value: Math.abs(diff) / lim, ok: pass });
      const dg = digitsFor(ours, theirs);
      done.push([mj, 'closed-form mechanics', el('span', {}, cs, el('span', { class: 'sub' }, sub)), valCell(ours, u, 'C', dg), valCell(theirs, u, 'C', dg), withUnit(diff, diffU), withUnit(lim, limU), res(pass)]);
    };
    const v1 = VD.V1, v2 = VD.V2_V4_V6_V7, v3 = VD.V3, v5 = VD.V5;
    if (v1) { add('V1', 'one panel on a spring hinge: period against 2 pi sqrt(I/k)', 'period', v1.T_sim_s, v1.T_closed_s, 's', v1.err_pct, '%', 0.1, '%');
      add('V1', 'energy drift over the run, fraction of E0', 'energy drift', v1.energy_drift_rel, 0, '', v1.energy_drift_rel, '', 1e-6, ''); }
    if (v2) { add('V2', 'free-floating deployment: change of angular momentum', 'angular momentum', v2.dH_max, 0, 'N m s', v2.dH_max, 'N m s', 1e-6, 'N m s');
      add('V2', 'change of linear momentum', 'linear momentum', v2.dP_max, 0, 'N s', v2.dP_max, 'N s', 1e-6, 'N s'); }
    if (v3) add('V3', 'spin-down as the wings deploy: final rate against I_dep^-1 H', 'spin-down rate', v3.w_final_sim_deg_s[2], v3.w_final_closed_deg_s[2], 'deg/s', 100 * v3.rel_err, '%', 1, '%');
    if (v2) add('V4', 'energy balance residual against the spring work', 'energy balance', v2.E_res_max, 0, 'J', 100 * v2.E_res_max / v2.spring_work, '%', 0.5, '%');
    if (v5) { add('V5', 'step 0.5 ms against 0.25 ms: latch-up rates', 'latch-up rates', v5.rate_err_pct, 0, '%', v5.rate_err_pct, '%', 3, '%');
      add('V5', 'peak latch torques', 'peak torques', v5.peak_err_pct, 0, '%', v5.peak_err_pct, '%', 1, '%'); }
    if (v2) { add('V6', 'root hinge moment from the transmitted wrench against the applied torque', 'hinge moment', v2.wrench_rel_err, 0, '', 100 * v2.wrench_rel_err, '%', 2, '%');
      add('V7', `penetration between panels, bus and radiator, nominal run (${v2.contacts} contact steps)`, 'penetration', v2.max_pen_mm, 0, 'mm', v2.max_pen_mm, 'mm', 0, 'mm'); }
  }
  // thermal port: runs in the Thermal view (about 20 s in a browser), not repeated here
  done.push(['Thermal simulator in JavaScript (this site)', el('span', {}, 'Python mission simulator', el('span', { class: 'sub' }, 'mission_sim.py')), el('span', {}, 'eight scenarios, the orbit series, a year of geometry, the day tables', el('span', { class: 'sub' }, 'validate.js')),
    pend('run in the Thermal view'), pend('run in the Thermal view'), 'n/a', el('span', { style: { whiteSpace: 'normal' } }, `Tj and Tr ${TH_LIMITS.T_K} K, state of charge ${TH_LIMITS.soc_pp} pp, tokens per day ${TH_LIMITS.tok_pct} %`),
    el('a', { href: '#thermal' }, 'Thermal, section JavaScript against Python')]);
  // orbit port: run here, live
  let orbitRes = null;
  try {
    const r = await fetch(ctx.asset('data/link_tables.json'));
    if (r.ok) {
      const tables = await r.json();
      const K = A.constants(tables);
      const stations = Object.entries(tables.stations).map(([n, [la, lo, al]]) => A.station(n, la, lo, al, K.R));
      orbitRes = runChecks({ data, tables, K, stations, breakMode: 'none' });
    }
  } catch (e) { console.warn('tools: orbit checks not run', e); }
  if (!root.isConnected) { style.remove(); return { unmount() {} }; }
  if (orbitRes) {
    const groups = new Map();
    for (const q of orbitRes.rows) { if (!groups.has(q.group)) groups.set(q.group, []); groups.get(q.group).push(q); }
    for (const [g, list] of groups) {
      const n = list.length, np = list.filter((q) => q.pass).length;
      const rated = list.filter((q) => isNum(q.diff) && isNum(q.limit) && q.limit > 0).map((q) => ({ q, ratio: Math.abs(q.diff) / q.limit }));
      const w = rated.sort((a, b) => b.ratio - a.ratio)[0];
      if (w) ratios.push({ label: `Orbit port, ${g.toLowerCase()} (worst of ${n})`, value: w.ratio, ok: np === n });
      done.push(['Orbit and link in JavaScript (this site)', el('span', {}, 'Orekit', el('span', { class: 'sub' }, 'link_tables.json')), el('span', {}, `${g}: ${n} quantities`, w ? el('span', { class: 'sub' }, 'worst: ' + w.q.label.slice(0, 70)) : null),
        w ? valCell(w.q.js, w.q.unit, 'C', digitsFor(w.q.js, w.q.py)) : 'n/a', w ? valCell(w.q.py, w.q.unit, 'C', digitsFor(w.q.js, w.q.py)) : 'n/a', w ? withUnit(w.q.diff, w.q.unit) : 'n/a', w ? withUnit(w.q.limit, w.q.unit) : 'per row',
        el('span', { class: 'res ' + (np === n ? 'ok' : 'bad') }, `${np} of ${n} pass`)]);
    }
  } else done.push(['Orbit and link in JavaScript (this site)', 'Orekit', 'all checks', pend('not run here'), pend('not run here'), 'n/a', 'n/a', el('a', { href: '#orbit' }, 'Orbit and link, Checks')]);
  s5.append(ui.tabcap('Comparisons already run, with their limits.', `Geant4: data/rad_study.json checks.bethe (check 2 of docs/radiation-study.md s7). ${mj}: data/v05_deployment.json validation, limits from the validation table of docs/v05-deployment.md. Orbit port: computed on this page now from data/link_tables.json${orbitRes ? `, ${orbitRes.nPass} of ${orbitRes.rows.length} pass` : ''}.`));
  s5.append(el('div', { class: 'it-tw' }, ui.table(HEAD, done, { numeric: [3, 4, 5, 6] })));
  s5.append(el('h3', {}, 'What this means'),
    el('p', { class: 'mean' }, 'Geant4 transports the NASA AP-8 and AE-8 environment through the vault wall; the Bethe estimate is an independent, simpler calculation of the proton part, so agreement within 15 % checks the dose scale, not the shell thickness (a 25 % thickness error moves the dose only 5 to 7 %, docs/radiation-study.md s7). Against published data the picture is mixed: at 5 mm Al the total agrees with SIRI-1 within 10 % (273 against 250 rad(Si) per year), while the electron-dominated rows behind 1 and 2 mm disagree strongly (1303 against 1e4 at 1 mm), which the study attributes to AE-8 against AE9.'),
    el('p', { class: 'mean' }, `The ${mj} rows test the simulator against physics with a known answer (a spring period, conservation of momentum and energy, the spin-down of a body whose inertia grows), not against another code. The two ports show that the browser reproduces the Python and Orekit results the site displays.`));
  s5.append(el('p', { class: 'src' }, 'Source: data/rad_study.json, docs/radiation-study.md; data/v05_deployment.json, docs/v05-deployment.md; modules/thermal/validate.js; modules/orbit/checks.js, data/link_tables.json'));

  // ---------------------------------------------------------------- section 6: considered and not used
  const s6 = section('notused', 'Tools considered and not used', 'Not used');
  const NU = [
    ['MSC Nastran (Hexagon)', 'commercial Nastran', '30-day trial of MSC Apex with MSC Nastran [S, page dated Jan 2023, availability not confirmed]; no public price', 'commercial; trial terms likely forbid commercial use [U]'],
    ['Simcenter Nastran (Siemens)', 'commercial Nastran (ex NX Nastran)', 'Simcenter 3D Student Edition free to enrolled students, 100,000-node limit [P product sheet]; no public price', 'student terms only; a company needs a quote'],
    ['NASTRAN-93 (NASA)', 'the 1993 release', 'NASA Open Source Agreement [P]', 'superseded by NASTRAN-95 [P README]'],
    ['ESA DRAMA (SESAM, SERAM)', 're-entry survival and ground risk', 'free download from the ESA Space Debris User Portal after registration [P]; eligibility wording differs between ESA pages [U]', 'not yet run; the demise result is the study\'s own screening model (End of life view)'],
    ['NASA DAS', 're-entry survival and casualty expectation', 'not recorded in research/10; the demise study read the DAS 3.2 Users Guide [P] for its breakup rule and material data', 'not yet run; DAS or ORSAT is required before any licence application (docs/demise-study.md)'],
    ['DLR Virtual Satellite', 'open MBSE tool with FreeCAD export and CalculiX thermal', 'open source [P]', 'not needed for these cross-checks'],
    ['S2T2 (TU Delft thesis)', 'small-satellite thermal analysis with ray-traced view factors', 'stated open source; repository and licence not confirmed [U]', 'not found as a usable release'],
    ['SATMO', 'six-node CubeSat thermal model', 'open, needs MATLAB', 'lower fidelity than the study\'s own network'],
    ['RayNer (ESA)', 'ray tracer for view factors', 'prototype; licence not stated [U]', 'not released'],
  ];
  s6.append(ui.tabcap('Public and commercial tools considered for the cross-checks and not used.', 'Licence and access as recorded in research/10-open-source-tools.md section g (web search 2026-12-03); the tags are the research file\'s.'));
  s6.append(el('div', { class: 'it-tw' }, ui.table(['Tool', 'What it is', 'Licence and access', 'Why not used'], NU)));
  s6.append(el('p', { class: 'src' }, 'Source: research/10-open-source-tools.md section g; docs/demise-study.md'));

  // ---------------------------------------------------------------- figure 1 and the byline
  if (ratios.length) {
    const xmax = Math.max(1.25, ...ratios.map((r) => r.value)) * 1.08;
    ctx.plot.bars(figHost, { rows: ratios.map((r) => ({ label: r.label, value: r.value, color: r.ok ? 'var(--ok)' : 'var(--bad)' })),
      xmax, labelW: 'auto', ref: { value: 1, label: 'limit', color: 'var(--bad)' }, fmt: (v) => (v === 0 ? '0' : v < 1e-3 ? v.toExponential(1) : v.toFixed(3)) });
  }
  figHost.append(ui.figcap(`Every comparison with a numeric limit, as a normalised ratio: |difference| / limit (${ratios.length} bars; 1.0 = at the limit).`,
    'Every bar is that ratio, not a raw value; the number at the end of the bar is the ratio, dimensionless. The differences and limits themselves, with units, are in the tables of sections 1 to 5. Green within the limit, red outside. Comparisons from the four planned cross-checks (sections 1 to 4) appear here when their results files exist; until then the bars are the earlier checks of section ', String(PLAN.length + 1), '. The orbit port contributes its worst row per group; limits of zero (V7 penetration) have no ratio and are in the table of section ', String(PLAN.length + 1), ' only.'));
  const planned = PLAN.reduce((s, p) => s + p.cases.length, 0);
  byline.append(
    el('div', {}, el('span', {}, 'Planned cross-checks'), el('b', {}, `${PLAN.length} disciplines, ${planned} named cases plus the thermal set`)),
    el('div', {}, el('span', {}, 'Results files present'), el('b', {}, `${tally.files} of ${PLAN.length}`)),
    el('div', {}, el('span', {}, 'Cases with results'), el('b', {}, `${tally.withResult}`)),
    el('div', {}, el('span', {}, 'Comparisons'), el('b', {}, `${tally.pass} pass, ${tally.fail} fail, ${tally.unstated} not stated`)),
    el('div', {}, el('span', {}, 'Data bundle'), el('b', {}, `${data.meta.date}, build ${data.meta.build || 'n/a'}`)));
  nav.append(...navs);

  return {
    unmount() {
      disposers.forEach((f) => f());
      style.remove();
    },
  };
}
