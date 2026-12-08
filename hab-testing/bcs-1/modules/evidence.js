// Evidence view (#evidence): the verification matrix with each deliberate-error result, the tools actually run, what the white
// paper may and may not claim (read from the white paper itself), open items, and the study figures with their captions.
// Sources: ctx.data.verification, assets/evidence/manifest.json (modules/evidence/build_evidence_assets.py), assets/reentry/validation.json,
// ../whitepaper/BCS-1-white-paper.html, ../report/BCS-1-technical-report.html, ../docs/verification-matrix.md (read at load time).
// No em dash anywhere (project rule).

const CSS = `
.ev { position: absolute; inset: 0; overflow: auto; background: var(--bg); }
.ev-in > * { min-width: 0; }
.ev-in { max-width: 1240px; margin: 0 auto; padding: 24px 32px 48px; }
.ev h1 { margin: 0 0 8px; font-size: 26px; line-height: 1.25; font-weight: 650; letter-spacing: -0.01em; }
.ev h2 { margin: 0 0 8px; font-size: 19px; font-weight: 650; }
.ev h4 { margin: 16px 0 6px; font-size: 13px; font-weight: 650; color: var(--text); }
.ev p { margin: 6px 0; color: var(--dim); max-width: 80ch; }
.ev-sec { padding: 24px 0 8px; border-top: 1px solid var(--line); }
.ev-sec:first-child { border-top: 0; padding-top: 0; }
.ev-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 0; margin: 16px 0 8px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.ev-metrics .metric { padding: 12px 16px; border-left: 1px solid var(--line); }
.ev-metrics .metric:first-child { border-left: 0; padding-left: 0; }
.ev-metrics .metric .v { white-space: nowrap; }
.ev-chip { font: 600 12.5px var(--sans); white-space: nowrap; }
.ev-chip.ok { color: var(--ok); } .ev-chip.part { color: var(--warn); } .ev-chip.na { color: var(--dim); } .ev-chip.bad { color: var(--bad); } .ev-chip.off { color: var(--faint); font-weight: 450; }
.ev table.t td { font-size: 13px; }
.ev table.t td.mono, .ev .mono { font-family: var(--mono); font-size: 12px; }
.ev table.t td .sub { display: block; color: var(--faint); font-size: 11.5px; margin-top: 2px; }
.ev-bar { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin: 8px 0 8px; }
.ev-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
.ev-claim { border-left: 3px solid var(--ok); background: var(--ok-weak); padding: 8px 16px 12px; }
.ev-noclaim { border-left: 3px solid var(--bad); background: var(--bad-weak); padding: 8px 16px 12px; }
.ev-claim ul, .ev-noclaim ul, .ev-open ul { margin: 4px 0 0; padding-left: 18px; color: var(--dim); }
.ev-claim li, .ev-noclaim li { margin: 5px 0; }
.ev-claim b, .ev-noclaim b { color: var(--text); }
.ev-flag { border-left: 3px solid var(--warn); background: var(--warn-weak); padding: 8px 16px; color: var(--text); margin-top: 16px; font-size: 13px; }
.ev-flag b { color: var(--text); }
.ev-open { display: block; border-top: 1px solid var(--line2); margin-top: 8px; }
.ev-item { display: grid; grid-template-columns: 140px minmax(0, 1fr); gap: 2px 16px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.ev-item .area { font-weight: 600; font-size: 13px; color: var(--text); grid-row: span 2; }
.ev-item .what { color: var(--text); font-size: 13px; max-width: 90ch; }
.ev-item .src { color: var(--faint); font-size: 12px; font-family: var(--mono); }
.ev-gal { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 24px 24px; margin-top: 8px; }
.ev-fig { cursor: zoom-in; display: flex; flex-direction: column; }
.ev-fig img { width: 100%; aspect-ratio: 16 / 10; object-fit: contain; background: #fff; display: block; border: 1px solid var(--line); }
.ev-fig:hover img { border-color: var(--acc); }
.ev-fig .cap { padding: 6px 0 0; font-size: 12px; color: var(--dim); line-height: 1.45; margin: 0; }
.ev-fig .cap b { color: var(--text); font-weight: 650; }
.ev-fig .cap .file { display: block; color: var(--faint); font: 11px var(--mono); margin-top: 2px; }
.ev-fig.old { opacity: 0.6; }
.ev-lb { position: fixed; inset: 0; z-index: 60; background: rgba(24, 27, 31, 0.96); display: grid; grid-template-rows: 1fr auto; color: #e3e6ea; }
.ev-lb .imgwrap { overflow: auto; display: grid; place-items: center; padding: 24px; }
.ev-lb img { max-width: 100%; max-height: calc(100vh - 150px); background: #fff; cursor: zoom-in; }
.ev-lb img.full { max-width: none; max-height: none; cursor: zoom-out; }
.ev-lb .bar { padding: 12px 24px 16px; color: #a6aeb7; font-size: 13px; display: flex; gap: 12px; align-items: flex-start; border-top: 1px solid #2a3036; background: #15181b; }
.ev-lb .bar .txt { flex: 1; } .ev-lb .bar b { color: #e3e6ea; }
.ev-lb .btn { background: #1d2227; color: #e3e6ea; border-color: #3b434b; }
.ev-md li { margin: 5px 0; color: var(--dim); }
@media (max-width: 1100px) { .ev-2 { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 700px) { .ev-in { padding: 16px 16px 32px; } .ev h1 { font-size: 22px; } .ev-item { grid-template-columns: 1fr; } .ev-item .area { grid-row: auto; }
  .ev-metrics .metric { border-left: 0; padding-left: 0; border-bottom: 1px solid var(--line); }
  .ev table.t { display: block; overflow-x: auto; } }
`;

export async function mount(root, ctx) {
  const { ui, data } = ctx;
  const { el, tag, fmt } = ui;
  const style = el('style', {}, CSS);
  document.head.append(style);
  const scroller = el('div', { class: 'ev' });
  const inner = el('div', { class: 'ev-in' });
  scroller.append(inner);
  root.append(scroller);
  const cleanups = [];
  const getJ = (p) => fetch(ctx.asset(p)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const getT = (p) => fetch(ctx.asset(p)).then((r) => (r.ok ? r.text() : null)).catch(() => null);
  const [man, val, wpHtml, rpHtml, vmMd] = await Promise.all([getJ('assets/evidence/manifest.json'), getJ('assets/reentry/validation.json'),
    getT('../whitepaper/BCS-1-white-paper.html'), getT('../report/BCS-1-technical-report.html'), getT('../docs/verification-matrix.md')]);
  if (!root.isConnected) { style.remove(); return { unmount() {} }; }
  const parse = (h) => (h ? new DOMParser().parseFromString(h, 'text/html') : null);
  const wp = parse(wpHtml), rp = parse(rpHtml);

  // ---------------------------------------------------------------- verification rows
  const classify = (s) => {
    const t = String(s || '').toLowerCase();
    if (t.startsWith('not applicable')) return ['na', 'not broken'];
    const m = /^yes, (\d+) of (\d+)/.exec(t);
    if (m) return m[1] === m[2] ? ['ok', 'caught'] : ['part', 'caught, partly'];
    if (t.startsWith('yes')) return ['ok', 'caught'];
    return ['bad', 'not caught'];
  };
  const vrows = data.verification.map((v) => ({ check: v.check, script: v.script, n: v.checks, err: v.deliberate_error, res: v.fails_as_it_should, src: 'docs/verification-matrix.md' }));
  if (val) {
    const br = val.break_run;
    vrows.push({ check: 'Re-entry demise model: US76 atmosphere, Allen-Eggers, heating law, lumped thermal, published demise cases (Lips 2005, Ostrom 2025), casualty area', script: 'sim/demise_validate.py', n: `${val.n} (${val.n_pass} pass)`,
      err: br ? br.faults.map((f) => f.fault).join('; ') : 'drag 30 % high; heating 2x; heat of fusion ignored; one US76 table entry 3 % wrong (docs/demise-study.md s6)',
      res: br ? `yes, ${br.caught} of ${br.n} faults caught; the normal run fails 1 of ${val.n} (Ostrom case 2), stated not hidden` : 'yes, 4 of 4 (docs/demise-study.md s6, not re-run here)', src: 'assets/reentry/validation.json (captured by this site)' });
  }
  vrows.push(
    { check: 'Site asset: re-run of the demise baseline with history reproduces data/demise.json (DA and risk within 0.1 %)', script: 'site/modules/reentry/build_reentry_assets.py', n: '1', err: 'risk scaled 1.1', res: 'yes', src: 'run for this site on 2026-12-03' },
    { check: 'Site asset: title blocks read from the 11 sheet PDFs (drawing number matches the file, sheets 1 to 11 once each), hotspot anchor text found on every sheet', script: 'site/modules/drawings/build_sheet_assets.py', n: '3', err: 'title-block window moved 60 mm', res: 'yes', src: 'run for this site on 2026-12-03' },
    { check: 'Site asset: every analysis tool has an installed version and its scripts exist and use it', script: 'site/modules/evidence/build_evidence_assets.py', n: '1', err: 'a script that does not exist', res: 'yes; the first normal run also caught a wrong claim (maneuvers.py does not use Orekit) and it was corrected', src: 'run for this site on 2026-12-03' },
  );
  const caught = vrows.filter((r) => ['ok', 'part'].includes(classify(r.res)[0])).length;

  // ---------------------------------------------------------------- header
  const head = el('div', { class: 'ev-sec' });
  const tools = man ? man.tools : [];
  head.append(el('h1', {}, 'Evidence: what was checked, with what, and what may be claimed'),
    el('p', {}, 'A check that has never failed is not yet a check: every script below was run normally and again with a deliberate error that must make it fail. Nothing in BCS-1 is built or measured; everything here is simulation, arithmetic and sources read.'));
  const met = el('div', { class: 'ev-metrics' });
  met.append(
    ui.metric({ label: 'Check scripts', value: String(vrows.length), unit: 'rows', tag: 'C', limit: `${data.verification.length} in docs/verification-matrix.md, ${vrows.length - data.verification.length} added here` }),
    ui.metric({ label: 'Deliberate error caught', value: `${caught} / ${vrows.length}`, unit: '', tag: 'C', limit: `${vrows.length - caught} not broken (validated against reality instead)` }),
    ui.metric({ label: 'Tools run', value: String(tools.filter((t) => t.status === 'run').length), unit: '', tag: 'C', limit: `${tools.filter((t) => t.status !== 'run').length} named tools not available` }),
    ui.metric({ label: 'Demise validation', value: val ? `${val.n_pass} / ${val.n}` : 'n/a', unit: 'pass', tag: 'C', limit: val && val.break_run ? `${val.break_run.caught} / ${val.break_run.n} faults caught` : '' }),
    ui.metric({ label: 'Measured values', value: 'none', unit: '', limit: 'no hardware, no beam test, no PCM at die flux' }),
  );
  head.append(met);
  inner.append(head);

  // ---------------------------------------------------------------- v0.5 checks (data.v05.checks, sim/build_site_data.py v05_checks)
  const V5C = (data.v05 && data.v05.checks) || [];
  if (V5C.length) {
    const s5 = el('div', { class: 'ev-sec' });
    const scripts = [...new Set(V5C.map((r) => r.script))];
    s5.append(el('h2', {}, `v${data.design.version} checks`),
      el('p', {}, `${scripts.length} scripts behind the ${data.meta.version} design point, ${V5C.length} rows. Every row was also run with a deliberate error (--break) and the column on the right says what that run did; a check that never failed is not counted as a check. Sources in grey under each row.`));
    const fl = (t) => (/FAIL/.test(t) ? el('span', { class: 'ev-chip ok' }, 'caught') : el('span', { class: 'ev-chip part' }, 'see note'));
    s5.append(ui.tabcap(`Checks of the v${data.design.version} studies.`, 'Result and limit as printed by each script or study document; the break column is the deliberate-error run.'),
      el('div', { style: { overflowX: 'auto' } }, el('table', { class: 't' },
        el('thead', {}, el('tr', {}, ['Script', 'Check', 'Result', 'Limit', 'Deliberate error'].map((h) => el('th', {}, h)))),
        el('tbody', {}, V5C.map((r) => el('tr', {}, el('td', { class: 'mono' }, r.script), el('td', {}, r.check, el('span', { class: 'sub' }, r.src)), el('td', {}, r.result), el('td', {}, r.limit),
          el('td', {}, fl(r.broken), el('span', { class: 'sub' }, r.broken))))))));
    inner.append(s5);
  }

  // ---------------------------------------------------------------- matrix
  const sm = el('div', { class: 'ev-sec' });
  sm.append(el('h2', {}, 'Verification matrix, v0.1 to v0.3 studies'));
  const matCap = ui.tabcap('Verification matrix.', 'Each check script, the deliberate error it was run with, and whether it failed as it should. Sources in grey under each check.');
  let filt = 'all';
  const bar = el('div', { class: 'ev-bar' }, ui.seg([['all', 'All'], ['ok', 'Caught'], ['part', 'Caught, partly'], ['na', 'Not broken']], filt, (v) => { filt = v; drawMatrix(); }));
  const mHost = el('div', {});
  sm.append(bar, matCap, mHost);
  function drawMatrix() {
    mHost.innerHTML = '';
    const rows = vrows.filter((r) => filt === 'all' || classify(r.res)[0] === filt);
    const t = el('table', { class: 't' });
    t.append(el('thead', {}, el('tr', {}, ['Check', 'Script', 'Checks', 'Deliberate error', 'Fails as it should'].map((h, i) => el('th', { class: i === 2 ? 'num' : null }, h)))));
    const tb = el('tbody', {});
    for (const r of rows) {
      const [c, lab] = classify(r.res);
      tb.append(el('tr', {}, el('td', {}, r.check, el('span', { class: 'sub' }, r.src)), el('td', { class: 'mono' }, r.script), el('td', { class: 'num' }, r.n), el('td', {}, r.err),
        el('td', {}, el('span', { class: `ev-chip ${c}` }, lab), el('span', { class: 'sub' }, r.res))));
    }
    t.append(tb);
    mHost.append(t);
  }
  drawMatrix();
  // bugs and the not-checked paragraph, read from docs/verification-matrix.md
  if (vmMd) {
    const bugs = [];
    const lines = vmMd.split('\n');
    let inB = false;
    for (const ln of lines) {
      if (/^Bugs these checks caught/.test(ln)) { inB = true; continue; }
      if (inB) { const m = /^\s*\d+\.\s+(.*)$/.exec(ln); if (m) bugs.push(m[1]); else if (/^\s{2,}\S/.test(ln) && bugs.length) bugs[bugs.length - 1] += ' ' + ln.trim(); else if (ln.trim() && !/^\s*\d+\./.test(ln)) inB = false; }
    }
    const notChecked = (lines.find((l) => l.startsWith('Not independently checked')) || '').trim();
    const sheetsNote = (lines.find((l) => l.startsWith('Drawing sheets')) || '').trim();
    const d2 = el('div', { class: 'ev-2' });
    d2.append(el('div', {}, el('h4', {}, `Bugs these checks caught (${bugs.length}, from docs/verification-matrix.md)`), el('ol', { class: 'ev-md' }, bugs.map((b) => el('li', {}, b.replace(/`/g, ''))))),
      el('div', {}, el('h4', {}, 'Stated limits of the matrix'), el('p', {}, notChecked.replace(/`/g, '')), el('p', {}, sheetsNote.replace(/`/g, ''))));
    sm.append(d2);
  }
  inner.append(sm);

  // ---------------------------------------------------------------- tools
  const stl = el('div', { class: 'ev-sec' });
  stl.append(el('h2', {}, 'Tools actually run'), el('p', {}, `Versions were read from this machine by modules/evidence/build_evidence_assets.py${man ? ' on ' + man.generated : ''} [C]. Where a commercial or agency tool is named as the standard and was not available, it is listed as such: no result in this study was run in it.`));
  if (man) {
    stl.append(ui.tabcap('Tools actually run.', 'Name, installed version, whether it was run, what for, and the scripts that call it.'));
    stl.append(ui.table(['Tool', 'Version', 'Status', 'Used for', 'Scripts'], tools.map((t) => [el('b', {}, t.name), el('span', { class: 'mono' }, t.version || 'none'),
      el('span', { class: `ev-chip ${t.status === 'run' ? 'ok' : 'off'}` }, t.status), t.used_for, el('span', { class: 'mono' }, t.scripts.join(', ') || 'none')])));
  } else stl.append(el('p', {}, 'assets/evidence/manifest.json not found: run modules/evidence/build_evidence_assets.py.'));
  inner.append(stl);

  // ---------------------------------------------------------------- claims (read from the white paper)
  const sc = el('div', { class: 'ev-sec' });
  sc.append(el('h2', {}, 'What we may and may not claim'), el('p', {}, 'Read from whitepaper/BCS-1-white-paper.html as it stands (its summary boxes and Tables of section 10), with checks of its numbers against the data files below.'));
  const flags = [];
  if (wp) {
    const cl = wp.querySelector('.claim'), nc = wp.querySelector('.noclaim');
    const c2 = el('div', { class: 'ev-2' });
    const boxC = el('div', { class: 'ev-claim' }), boxN = el('div', { class: 'ev-noclaim' });
    const h2s = [...wp.querySelectorAll('h2')];
    const h10 = h2s.find((h) => /can and cannot claim/i.test(h.textContent));
    const tables = [];
    if (h10) { let n = h10.nextElementSibling; while (n && n.tagName !== 'H2') { if (n.tagName === 'TABLE') tables.push(n); n = n.nextElementSibling; } }
    const tRows = (t) => [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent.trim()));
    boxC.append(el('h4', { style: { marginTop: 0 } }, 'May claim, with the caveat beside it'));
    if (tables[0]) boxC.append(el('ul', {}, tRows(tables[0]).map((r) => el('li', {}, el('b', {}, r[0]), `: ${r[1]}. `, el('span', { class: 'faint' }, `Caveat: ${r[2] || 'none'}`)))));
    if (cl) boxC.append(el('h4', {}, 'Summary box of the white paper'), el('ul', {}, [...cl.querySelectorAll('li')].map((li) => el('li', {}, li.textContent.trim()))));
    boxN.append(el('h4', { style: { marginTop: 0 } }, 'May not claim'));
    if (tables[1]) boxN.append(el('ul', {}, tRows(tables[1]).map((r) => el('li', {}, el('b', {}, r[0]), `: ${r[1]}`))));
    if (nc) boxN.append(el('h4', {}, 'Summary box of the white paper'), el('p', {}, nc.textContent.replace(/^What we do not claim\.\s*/, '').trim()));
    c2.append(boxC, boxN);
    sc.append(c2);
    // consistency checks of the white paper against data
    const C = data.compact;
    const cad = C.configs.find((c) => c.key === 'A2cad');
    if (tables[1]) {
      const dens = tRows(tables[1]).find((r) => /denser/i.test(r[0]));
      const m = dens && /(\d{3})\s+against/.exec(dens[1]);
      if (m) {
        const q = +m[1];
        const match = C.configs.filter((c) => c.bulk_kg_m3 && Math.abs(c.bulk_kg_m3 - q) < 1).map((c) => c.key);
        if (Math.abs(q - cad.bulk_kg_m3) > 1) flags.push(['Density in Table 5', `the white paper quotes ${q} kg/m3 for v0.3, which is the ${match.join(', ') || 'unmatched'} box of compact_study.json; as modelled in CAD the v0.3 bulk density is ${fmt.n(cad.bulk_kg_m3, 0)} kg/m3, which is the figure its own section 9.5 uses. The claim (not denser) holds either way.`]);
      }
    }
    const h12 = h2s.find((h) => /^12\./.test(h.textContent.trim()));
    if (h12 && h12.nextElementSibling && /not found/i.test(h12.nextElementSibling.textContent)) flags.push(['Section 12 is empty', `the white paper HTML says "${h12.nextElementSibling.textContent.trim()}", but data/demise.json exists (E = ${data.demise.baseline.summary.risk.toExponential(2)}); the HTML was built before it and must be rebuilt.`]);
    const ver = (wp.body.textContent.match(/Orekit ([\d.]+)/) || [])[1];
    const vOre = tools.find((t) => t.name === 'Orekit');
    if (ver && vOre && vOre.version && !vOre.version.startsWith(ver)) flags.push(['Orekit version', `the white paper names ${ver}; installed is ${vOre.version}.`]);
    const g = (wp.body.textContent.match(/Geant4 ([\d.]+)/) || [])[1];
    const vG = tools.find((t) => t.name === 'Geant4');
    if (g && vG && vG.version && !vG.version.includes(g.replace('.', '-').replace(/^(\d+)-(\d)$/, '$1-0$2'))) flags.push(['Geant4 version', `the white paper names ${g}; installed is ${vG.version}.`]);
    if (/stowage \(4\)/.test(wp.body.textContent)) flags.push(['Stowage check count', 'the white paper lists the stowage script with 4 checks; docs/verification-matrix.md lists 5 (the bus packing check was added).']);
  } else sc.append(el('p', {}, 'whitepaper/BCS-1-white-paper.html could not be read.'));
  if (flags.length) sc.append(el('div', { class: 'ev-flag' }, el('b', {}, `White paper against the data: ${flags.length} finding${flags.length > 1 ? 's' : ''}. `), el('ul', { style: { margin: '4px 0 0', paddingLeft: '18px' } }, flags.map(([a, b]) => el('li', {}, el('b', {}, a + ': '), b)))));
  else if (wp) sc.append(el('div', { class: 'ev-flag' }, 'White paper against the data: no inconsistency found by the checks on this page.'));
  inner.append(sc);

  // ---------------------------------------------------------------- open items
  const so = el('div', { class: 'ev-sec' });
  so.append(el('h2', {}, 'Open items'), el('p', {}, 'Unverified behaviour and missing work, stated plainly. Items from the white paper are read from it; the others cite the study document they come from.'));
  const items = [];
  if (wp) {
    const h11 = [...wp.querySelectorAll('h2')].find((h) => /^11\./.test(h.textContent.trim()));
    let n = h11 && h11.nextElementSibling;
    while (n && n.tagName !== 'H2') { if (n.tagName === 'UL') for (const li of n.querySelectorAll('li')) { const b = li.querySelector('b'); items.push({ area: b ? b.textContent.replace(/[.:]$/, '') : 'White paper', what: li.textContent.replace(b ? b.textContent : '', '').trim(), src: 'white paper section 11' }); } n = n.nextElementSibling; }
  }
  const dp = data.demise.design_point;
  items.push(
    data.v05 && data.v05.demise && data.v05.demise.baseline
      ? { area: 'End of life (v0.5)', what: `Re-entry screening of v0.5 in the project's model on the DAS tree: ${data.v05.demise.baseline.pct_limit.toFixed(0)} % of the casualty limit [C], ${Math.min(...data.v05.demise.cases.map((c) => c.pct_limit)).toFixed(0)} to ${Math.max(...data.v05.demise.cases.map((c) => c.pct_limit)).toFixed(0)} % across its cases. NASA DAS and ESA DRAMA have not been run; their inputs are ready (data/reentry_v05_das_input.json).`, src: 'data/demise_v05.json; docs/reentry-v05.md' }
      : { area: 'End of life', what: `The demise screening is frozen at ${dp.frozen} (${fmt.n(dp.total_kg, 2)} kg); design.json is now ${fmt.n(dp.design_json_total_kg_at_run_end, 2)} kg. Rerun on v0.3, then run NASA DAS or ORSAT before any licence application.`, src: 'data/demise.json design_point; docs/demise-study.md' },
    { area: 'End of life', what: `Casualty expectation ${data.demise.baseline.summary.risk.toExponential(2)} against 1.0e-4: no design response (wheel rotor material, vault segmentation, propulsion) has been chosen or analysed.`, src: 'docs/demise-study.md s1, white paper s12' },
    { area: 'Stowage', what: 'The star tracker projects 100 mm on -x and its field of view is marginal (far array tip 19.7 deg from the boresight against an assumed 20 deg half-angle); the hinge knuckles protrude 10 mm. The 250 L box holds only if both are fixed.', src: 'docs/structure-study.md s9' },
    { area: 'Stowage', what: `The A3 projection (0.4 m bus) is a volume and clearance check only (${fmt.pct(data.fill.packing['0.4 x 0.4 x 0.6 m'].fill_vs_interior, 0)} interior fill): no thermal, harness, access or structural rerun.`, src: 'data/structure_fill.json; sim/compact_study.py' },
    { area: 'Launch', what: 'Rideshare fit is arithmetic on raster-read dimensions; the width at the interface exceeds the Half plate; no CAD clearance run and the 4-point release hardware height is not printed.', src: 'research/09 s3' },
    { area: 'Structure', what: 'Hold-down stiffness and strength, insert and adhesive allowables, CFRP stiffness are assumed; stack contact, the five-panel chain with real hinges, the carry arm and boom are not modelled.', src: 'docs/structure-study.md s9 verification status' },
    { area: 'Claims', what: 'The only per-kg claim over Starcloud-1 rests on its duty cycle, which is uncertain [U] (4 to 10 percent bracket).', src: 'research/09 s5' },
    { area: 'Drawings', what: 'The A3 sheets have no automatic overlap or clipping check; layout was checked by eye.', src: 'docs/verification-matrix.md' },
  );
  const DEP = data.v05 && data.v05.deployment;
  items.unshift(
    ...linkItem(),
    { area: 'End of life (v0.5)', what: `Controlled re-entry needs ${data.v05.propulsion.controlled_reentry.map((c) => c.thrust_for_600s_N.toFixed(1)).join(' to ')} N for 600 s; no candidate of this size has it, so the casualty expectation stays over the limit.`, src: 'docs/v05-propulsion-gnc.md s3.5' },
    ...structureItems(),
    ...(DEP ? DEP.verdict.risks.map((r) => ({ area: `Deployment risk ${r.n} (v0.5)`, what: `${r.risk}: ${r.evidence}. Test: ${r.test}.`, src: 'docs/v05-deployment.md s6' })) : []),
    ...cadFindings(),
  );
  // open findings of the v0.5 A1 CAD (cad/bcs1_a1_checks.py, docs/structure-study.md s11); numbers read from data.v05.cad
  function linkItem() {
    const AN = data.v05 && data.v05.antenna, k = AN && AN.configurations && Object.keys(AN.configurations).find((x) => /^X: X1 /.test(x));
    if (!k) return [{ area: 'Link (v0.5)', what: 'Antenna pointing under SLEE-V is not analysed: the link budget holds a nadir patch, the v0.3 attitude.', src: 'docs/v05-propulsion-gnc.md' }];
    const v = AN.configurations[k].results.bmin.Solapur['X-band down'].GB_day, req = AN.need.x_requirement_GB_day_solapur;
    return [{ area: 'Link (v0.5)', what: `Switched +z and -z antenna pairs are recommended (${AN.recommended.S}; ${AN.recommended.X}). The X-band pair returns ${v.toFixed(1)} GB/day from Solapur [C] against the ${req} GB/day requirement [A]${v < req ? `; meeting it needs ${AN.recommended.X_if_10GB_from_Solapur_stands}` : ''}. The study's +z positions differ from the CAD's final ones.`, src: 'data/v05_antenna.json; docs/v05-antenna-pointing.md' }];
  }
  // whole-satellite FE and the vault-support fix (data/fe_vault_support.json, xcheck.fe_current; docs/structure-study.md s12.11)
  function structureItems() {
    const VS = data.v05 && data.v05.vault_support, VC = VS && VS.variants ? VS.variants[VS.chosen] : null, V0 = VS && VS.variants ? VS.variants.S0 : null;
    if (!VC) return [{ area: 'Structure (v0.5)', what: 'No whole-satellite FE in this build.', src: 'docs/structure-study.md s12' }];
    const f2 = (x, d = 2) => (Number.isFinite(+x) ? (+x).toFixed(d) : 'n/a');
    const fr = (v) => ['calculix', 'nastran95', 'mystran'].map((k) => f2(v.modal[k].f_hz, 1)).join(' / ');
    const SOL = [['calculix', 'CalculiX'], ['mystran', 'MYSTRAN'], ['nastran95', 'NASTRAN-95']], R = (data.v05.vault_random && data.v05.vault_random[VS.chosen]) || VC.random || {}, HD = data.v05.holddown || {};
    const ok = SOL.filter(([k]) => R[k] && R[k].dc_valid), bad = SOL.filter(([k]) => R[k] && R[k].dc_valid === false);
    const gpu = ok.map(([k, nm]) => ({ nm, g: Math.max(...R[k].gpu_grms_xyz), q: R[k].gevs_qual_grms })).sort((a, b) => b.g - a.g)[0];
    return [
      { area: 'Structure: vault support (v0.5)', what: `Four Al 7075 braces (${VS.chosen}, ${VC.description}) raise the vault's first mode from ${fr(V0)} Hz on the posts alone to ${fr(VC)} Hz (CalculiX / NASTRAN-95 / MYSTRAN) [C], against ${f2(VS.criteria.vault_mode_min_hz, 0)} Hz [A], for +${f2(1000 * VC.extra_total_kg, 0)} g with harness and growth [C from A]. Open: the brace foot joint (clip, cleat, bonded doubler) has no allowable and is not designed [U].`, src: 'data/fe_vault_support.json; docs/structure-study.md s12.11.5' },
      { area: 'Structure: hold-downs (v0.5)', what: HD.wing ? `The hold-down preloads are sized on the 3 sigma random loads, not tested: ${f2(HD.wing.preload_n, 0)} N per wing stack on ${HD.wing.device || 'its device'} (scatter admitted +-${f2(100 * HD.wing.scatter_admissible, 1)} %), and ${f2(HD.radiator.preload_n, 0)} N at the radiator on ${HD.radiator.device || 'its device'} [C]; the joint stiffness factor and the +-10 % scatter are assumed [A]. It needs a vibration test of a preloaded stack with a load-measuring bolt.` : 'Hold-down preload not sized in this build.', src: 'data/holddown_preload.json; docs/structure-study.md s12.12, s12.13' },
      { area: 'Structure: GPU mount (v0.5)', what: `With the braces the GPU mount sees ${f2(gpu.g, 1)} Grms on its worst axis (${gpu.nm}), ${f2(gpu.g / gpu.q)} of the ${f2(gpu.q, 1)} Grms GEVS qualification level [C]; the board is a rigid mass in the FE, and the v0.3 ratio of board to mount response would put the board above that level [U].`, src: 'data/fe_vault_support.json; docs/structure-study.md s12.11.4' },
      ...(bad.length ? [{ area: 'Structure: solver check (v0.5)', what: `${bad.map(([, nm]) => nm).join(', ')} fails the force-balance check R2 in the braced configuration (vertical force through the inserts and braces ${bad.map(([k]) => `${f2(R[k].dc_force_kg)} kg`).join(', ')} against ${f2(R[bad[0][0]].dc_carried_kg)} kg carried, limit 10 %): its random numbers are listed and flagged invalid, not used. The cause was not found.`, src: 'data/fe_vault_support.json; docs/structure-study.md s12.11.4' }] : []),
    ];
  }
  function cadFindings() {
    const A1 = data.v05 && data.v05.cad && data.v05.cad.a1_checks;
    if (!A1) return [];
    const mc = A1.mass_cg || {}, st = A1.star_tracker || {}, out = [];
    const f1 = (x, d = 1) => (Number.isFinite(+x) ? (+x).toFixed(d) : 'n/a');
    if (mc.deployed && mc.stowed) out.push({ area: 'CAD: thrust axis (v0.5)', what: `The thruster now exits through the interface (-z) cap inside the MLB ring; its axis sits ${f1(mc.deployed.thrust_line_offset_mm, 2)} mm from the deployed all-mass CG (check C4, limit 1.0 mm [A]) and ${f1(mc.stowed.thrust_line_offset_mm)} mm from the stowed CG (the thruster is used only after deployment). Burns fall in the SLEE-V noon segment with no roll (data/v05_placement.json). Open: the thruster mount and bracket are not designed; the plume is a geometric cone [A].`, src: 'data/structure_a1_checks.json mass_cg; docs/structure-study.md s11.10' });
    if (st.heads) {
      const cov = Object.values(st.coverage || {}), single = Object.values(st.single || {}).flat(), ex = st.exclusion_deg || {};
      out.push({ area: 'CAD: star trackers (v0.5)', what: `Two MDA Nano Star Tracker heads, opposite and pitched 28 deg, give a valid star field ${f1(100 * Math.min(...cov), 0)} % of the orbit at every beta studied, one head alone ${f1(100 * Math.min(...single), 0)} to ${f1(100 * Math.max(...single), 0)} % [C] (Sun ${ex.sun} deg, Earth ${ex.earth_limb} deg exclusions [P]). Open: the box edge along the boresight and the ${ex.fov_cone_half} deg structure keep-out are assumptions; head B is blocked by the stowed -x stack and cannot be used before deployment; the wedge brackets are not designed.`, src: 'data/structure_a1_checks.json star_tracker; data/v05_placement.json' });
    }
    const ac = A1.antenna_clear || {};
    if (Object.keys(ac).length) out.push({ area: 'CAD: antenna cones (v0.5)', what: `Nearest structure to each antenna's 60 deg cone [A]: ${Object.entries(ac).map(([k, v]) => `${k} ${f1(v.min_angle_deg)} deg (${v.nearest})`).join('; ')} [C]. The +z cones clear the star tracker heads by about 1 deg, and only with 5 and 10 mm stand-off frames; the antenna-pointing study used other +z positions and should be re-run with these.`, src: 'data/structure_a1_checks.json antenna_clear; docs/structure-study.md s11.10' });
    const PO = data.v05.cad.posts;
    if (PO && PO.first_mode_vs_kappa) out.push({ area: 'CAD: vault posts (v0.5)', what: `Four round tube posts (40 mm, 0.8 mm wall [A]) on two cap rails carry the vault over the thruster; smallest margin ${f1(PO.chosen.min_ms, 2)} (flange joints, hand calculation) [C]. The hand model's first mode (${f1(PO.first_mode_vs_kappa['0.5'], 0)} Hz at an assumed base knockdown of 0.5) is superseded by the whole-satellite FE and the vault braces (Structure items above). About 124 new fastener positions are not in the mass.`, src: 'data/structure_vault_posts.json; docs/structure-study.md s11.10, s12.11' });
    const xt = data.xcheck && data.xcheck.thermal && data.xcheck.thermal.status === 'present' ? data.xcheck.thermal.data : null;
    const d1 = xt ? (((xt.cases || []).find((c) => c.id === 'D1') || {}).rows || []) : [];
    const ta = d1.find((q) => /^die maximum, Elmer fin environment \(wings/.test(q.quantity)), pf = d1.find((q) => /power-follow/.test(q.quantity));
    const perf = data.design.performance || {}, lim = xt && xt.options ? xt.options.limits : null;
    if (ta) out.push({ area: 'Thermal: Elmer cross-check and the fin O6a (v0.5)', what: `Elmer sees the fin view the warm wing backs and the bus; carried through the mission simulator the two-leaf fin's worst die was ${f1(ta.theirs, 2)} C with the thermal-aware controller and ${pf ? f1(pf.theirs, 2) : 'n/a'} C with power-follow [C]. Adopted fix: ${data.design.radiator_leaves || 'n/a'} leaves, ${f1(data.design.radiator_area_m2, 2)} m2 (option ${(data.design.sizing || {}).radiator_option || 'n/a'}), faces at emittance ${f1(data.design.radiator_eps, 2)} (silicate white, adopted 7 December; Elmer re-run at that emittance) [A]; with the Elmer fin-environment correction the worst die is ${f1(perf.Tj_max, 2)} C thermal-aware and ${f1(perf.Tj_max_power_follow, 2)} C power-follow [C]${lim ? ` against ${f1(lim.thermal_aware_C, 1)} and ${f1(lim.power_follow_C, 1)} C [A]` : ''}. Open: the correction is one day's profile applied to every day [A], and the site's live simulators do not include it.`, src: 'data/xcheck_thermal.json options, options.coating, design_correction_O6a_e90; data/design.json performance; docs/xcheck-thermal.md s10.1 and s11; sim/fin_env_correction.py' });
    out.push({ area: 'CAD: not modelled (v0.5)', what: 'Hinge units, barrels, straps, clevis brackets, the NEA 9102G and NEA 9100 bodies, the cups, wheels, torquers, the tracker wedges and the thruster mount are placeholder shapes or not designed; the deployment path is not swept in the CAD (only the two end states are checked); the coolant jumpers and the coax runs are not modelled; the hold-down loads come from the FE with assumed stack ties [A], and the coolant crosses three radiator hinges in a hose that does not fit its bend radius.', src: 'docs/structure-study.md s11.9, s11.10' });
    return out;
  }

  for (const it of items) if (!/v0\.5/.test(it.area) && /Stowage|Launch|Drawings/.test(it.area)) it.area += ' (v0.3)';
  const og = el('div', { class: 'ev-open' });
  for (const it of items) og.append(el('div', { class: 'ev-item' }, el('div', { class: 'area' }, it.area), el('div', { class: 'what' }, it.what), el('div', { class: 'src' }, it.src)));
  so.append(og);
  inner.append(so);

  // ---------------------------------------------------------------- figures
  const sg = el('div', { class: 'ev-sec' });
  const caps = {};
  for (const [doc, name] of [[rp, 'technical report'], [wp, 'white paper']]) {
    if (!doc) continue;
    for (const f of doc.querySelectorAll('figure')) {
      const img = f.querySelector('img'), fc = f.querySelector('figcaption');
      if (!img || !fc) continue;
      const file = img.getAttribute('src').split('/').pop();
      const num = (fc.querySelector('b') || {}).textContent || '';
      caps[file] = { text: fc.textContent.replace(num, '').trim(), src: `${name}, ${num.replace(/\.$/, '')}` };     // white paper read last: its caption wins
    }
  }
  // figures neither document cites: a short description written for this site from the study document named, never a new number
  const FALLBACK = {
    'fig_demise_1_trajectory.png': ['Re-entry of the v0.2 baseline: vehicle to the 78 km breakup, then component altitude, speed and surface-average heating, and the Allen-Eggers validation case.', 'described from docs/demise-study.md s4 (Figure 1)'],
    'fig_demise_2_component_temperatures.png': ['Component temperatures through re-entry; the vault contents, exposed late, stay below their melting points.', 'described from docs/demise-study.md s4 (Figure 2)'],
    'fig_demise_3_survivors.png': ['Surviving items at the ground against impact kinetic energy (15 J threshold), v0.2 baseline.', 'caption from whitepaper/build_whitepaper.py s12 (absent from the current HTML)'],
    'fig_rad_2_coverage.png': ['Energy-bin coverage of the dose: which incident proton and electron energies deliver it behind aluminium.', 'described from docs/radiation-study.md s2 (figure 2)'],
    'fig_radiator_2_orbit_history.png': ['Orbit history of the absorbed flux on an along-track radiator face at the worst beta angle.', 'described from sim/radiator_study.py (figure 2)'],
    'fig_thermalfe_1_validation.png': ['CalculiX on exact problems: 1D transient slab, time convergence, radiating fin to 0 K and its root-heat error.', 'described from docs/thermal-fe-crosscheck.md s3 (fig 1)'],
    'fig_thermalfe_2_pcm_compare.png': ['PCM fin block: CalculiX against the study\'s own enthalpy solver, with the Stefan problem as the reference.', 'described from docs/thermal-fe-crosscheck.md s4 (fig 2)'],
    'fig_thermalfe_3_radiator_field.png': ['The 0.66 m2 heat-pipe radiator in 3D steady state: face-sheet temperature field, fin drop between pipes, step response.', 'described from docs/thermal-fe-crosscheck.md s5 (fig 3)'],
  };
  for (const [f, [text, src]] of Object.entries(FALLBACK)) if (!caps[f]) caps[f] = { text, src, fallback: true };
  const figs = man ? man.figures : [];
  const topicOf = (f) => (f.match(/^fig_([a-z]+)_/) || [])[1] || 'other';
  const TOP = { sys: 'System', orbit: 'Orbit', mission: 'Mission', pcm: 'PCM', radiator: 'Radiator', thermalfe: 'Thermal FE', rad: 'Radiation', struct: 'Structure', cad: 'CAD', link: 'Link', compact: 'Compactness', demise: 'Demise' };
  let topic = 'all', showOld = false;
  sg.append(el('h2', {}, `Figures (${figs.length} files)`), el('p', {}, 'Captions are read from the white paper (v0.5) or the technical report; a figure neither cites shows its file name only. Files ending _v01 or _v02 are superseded versions kept for the record.'));
  const fb = el('div', { class: 'ev-bar' });
  const topics = ['all', ...Object.keys(TOP).filter((k) => figs.some((f) => topicOf(f.file) === k))];
  fb.append(ui.seg(topics.map((k) => [k, k === 'all' ? 'All' : TOP[k]]), topic, (v) => { topic = v; drawGal(); }), ui.toggle('Show superseded versions', false, (v) => { showOld = v; drawGal(); }));
  const gal = el('div', { class: 'ev-gal' });
  sg.append(fb, gal);
  inner.append(sg);
  let shown = [];
  function drawGal() {
    gal.innerHTML = '';
    shown = figs.filter((f) => (topic === 'all' || topicOf(f.file) === topic) && (showOld || !/_v0\d\.png$/.test(f.file)));
    shown.forEach((f, i) => {
      const c = caps[f.file];
      const old = /_v0(\d)\.png$/.exec(f.file);
      const card = el('div', { class: 'ev-fig' + (old ? ' old' : ''), onclick: () => openLB(i) },
        el('img', { src: ctx.asset('assets/figures/' + f.file), alt: c ? c.text : f.file, loading: 'lazy' }),
        el('div', { class: 'cap' }, c && !c.fallback ? el('b', {}, c.src.charAt(0).toUpperCase() + c.src.slice(1) + '. ') : null,
          c ? `${c.text.slice(0, 150)}${c.text.length > 150 ? '...' : ''}` : el('span', { class: 'faint' }, 'Not cited in the white paper or the report.'),
          c && c.fallback ? el('span', { class: 'file' }, c.src) : null,
          el('span', { class: 'file' }, f.file + (old ? `  (superseded, v0.${old[1]})` : ''))));
      gal.append(card);
    });
  }
  drawGal();
  let lb = null, lbIdx = 0;
  function openLB(i) {
    lbIdx = i;
    if (!lb) {
      lb = el('div', { class: 'ev-lb' });
      lb.addEventListener('click', (e) => { if (e.target === lb || e.target.classList.contains('imgwrap')) closeLB(); });
      document.body.append(lb);
    }
    const f = shown[lbIdx], c = caps[f.file];
    lb.innerHTML = '';
    const img = el('img', { src: ctx.asset('assets/figures/' + f.file), alt: f.file });
    img.addEventListener('click', () => img.classList.toggle('full'));
    lb.append(el('div', { class: 'imgwrap' }, img), el('div', { class: 'bar' },
      el('div', { class: 'txt' }, el('b', {}, f.file), c ? ` (${c.src}) ` : ' ', c ? c.text : 'Not cited in the white paper or the report.', el('div', { class: 'faint', style: { marginTop: '4px', fontSize: '11.5px' } }, `${f.kb} kB, written ${f.modified}. Click the image for full size; arrow keys browse; Esc closes. Every value in a figure is simulated or computed unless its caption says otherwise.`)),
      el('a', { class: 'btn', href: ctx.asset('assets/figures/' + f.file), download: '' }, 'PNG'), el('button', { class: 'btn', onclick: closeLB }, 'Close')));
  }
  function closeLB() { if (lb) { lb.remove(); lb = null; } }
  const onKey = (e) => {
    if (!lb) return;
    if (e.key === 'Escape') closeLB();
    else if (e.key === 'ArrowRight') openLB((lbIdx + 1) % shown.length);
    else if (e.key === 'ArrowLeft') openLB((lbIdx - 1 + shown.length) % shown.length);
  };
  window.addEventListener('keydown', onKey);
  cleanups.push(() => { window.removeEventListener('keydown', onKey); closeLB(); });

  return {
    unmount() {
      cleanups.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
      style.remove();
      scroller.remove();
    },
  };
}
