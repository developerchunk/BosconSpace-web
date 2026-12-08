// Interactive hidden-line drawing viewer built from the CAD exports in assets/drawing/*.json (cad/bcs1_drawing.py, OpenCASCADE HLR).
// Views in third-angle arrangement, visible edges solid, hidden edges dashed, section cut faces hatched; hover a part to highlight it
// in every view with its BOM item; click to open it in the 3D model; measure in true millimetres; filter by subsystem.
// No em dash anywhere (project rule).

const NS = 'http://www.w3.org/2000/svg';
export const SUBSYS = [
  { key: 'structure', label: 'Structure', rows: ['Primary structure (honeycomb panels)', 'Brackets, webs, fasteners'] },
  { key: 'power', label: 'Power and array', rows: ['Solar array (panels, PVA)', 'Array mechanisms', 'PCDU / EPS', 'Battery'] },
  { key: 'thermal', label: 'Thermal', rows: ['Radiator panel', 'Radiator mechanism', 'Coolant loop and plumbing', 'Loop conductance switch', 'PCM buffer (PCM plus fins and shell)', 'GPU cold plate'] },
  { key: 'compute', label: 'Compute and vault', rows: ['H100 NVL board', 'Host board, RAM, NVMe', 'Compute chassis and mounts', 'Radiation vault (Al shell)'] },
  { key: 'adcs', label: 'ADCS', rows: ['ADCS (wheels, torquers, trackers, GNSS)', 'ADCS'] },
  { key: 'avionics', label: 'Comms and OBC', rows: ['Communications', 'OBC and supervisor'] },
  { key: 'other', label: 'Other', rows: [] },
];
const VIEW_NAME = { front: 'FRONT VIEW', side: 'RIGHT SIDE VIEW', top: 'TOP VIEW', iso: 'ISOMETRIC VIEW', section_vault: 'SECTION A-A THROUGH THE VAULT', section_hinge: 'SECTION B-B THROUGH THE +x WING STACK' };
// screen axes of each view in CAD axes: view x = up x direction (cad/bcs1_drawing.py)
const AXES = { front: ['x', 'z'], side: ['y', 'z'], top: ['x', 'y'], section_vault: ['x', 'z'], section_hinge: ['x', 'y'] };

export function createViewer(host, ctx, bom, { onOpenPart, initial }) {
  const { el, tag } = ctx.ui;
  const partInfo = {};
  for (const it of bom.items) for (const id of it.part_ids) partInfo[id] = it;
  const subOf = (id) => { const it = partInfo[id]; if (!it) return 'other'; const s = SUBSYS.find((x) => x.rows.includes(it.budget_row)); return s ? s.key : 'other'; };
  const cache = {};
  const load = (name) => cache[name] || (cache[name] = fetch(ctx.asset(`assets/drawing/${name}.json`)).then((r) => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); }));

  const wrap = el('div', { class: 'dw-hlr' });
  const left = el('div', { class: 'dw-hl-main' });
  const side = el('div', { class: 'dw-hl-side' });
  wrap.append(left, side);
  host.append(wrap);
  const bar = el('div', { class: 'dw-bar' });
  const stage = el('div', { class: 'dw-stage paper hl' });
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'dw-svg');
  const tip = el('div', { class: 'dw-tip' });
  const readout = el('div', { class: 'dw-readout' }, 'hover a part; drag to pan, wheel to zoom; M measures, F fits, Esc clears');
  stage.append(svg, tip, readout);
  left.append(bar, stage);

  const st = Object.assign({ cfg: 'stowed', v: 'all', hidden: true, dims: true, dark: false, measure: false }, initial || {});
  if (st.cfg === 'section' && !['section_vault', 'section_hinge', 'all'].includes(st.v)) st.v = 'all';
  const layers = Object.fromEntries(SUBSYS.map((s) => [s.key, true]));
  let views = [];                 // [{name, data, g, ox, oy, pts: Float32Array endpoints}]
  let vb = [0, 0, 100, 100], vbFit = null;
  let hoverId = null, pinned = null;
  const measures = [];
  let mStart = null;

  // ---------------- toolbar
  const cfgSeg = ctx.ui.seg([['stowed', 'Stowed'], ['deployed', 'Deployed'], ['section', 'Sections']], st.cfg, (v) => { st.cfg = v; st.v = 'all'; syncViewSeg(); build(); });
  const viewSeg = el('span', {});
  function syncViewSeg() {
    viewSeg.innerHTML = '';
    const opts = st.cfg === 'section' ? [['all', 'Both'], ['section_vault', 'A-A vault'], ['section_hinge', 'B-B hinge']]
      : [['all', '4 views'], ['front', 'Front'], ['side', 'Side'], ['top', 'Top'], ['iso', 'Iso']];
    viewSeg.append(ctx.ui.seg(opts, st.v, (v) => { st.v = v; build(); }));
  }
  syncViewSeg();
  const mBtn = el('button', { class: 'btn', title: 'Measure: click two points in one view (snaps to edge ends within 8 px). Esc cancels.' }, 'Measure');
  mBtn.addEventListener('click', () => { st.measure = !st.measure; mBtn.classList.toggle('on', st.measure); stage.classList.toggle('measuring', st.measure); mStart = null; drawMeasures(); });
  const clrBtn = el('button', { class: 'btn', title: 'Clear measurements' }, 'Clear');
  clrBtn.addEventListener('click', () => { measures.length = 0; mStart = null; drawMeasures(); });
  const fitBtn = el('button', { class: 'btn', title: 'Fit (F)' }, 'Fit');
  fitBtn.addEventListener('click', () => fit());
  const hidT = ctx.ui.toggle('Hidden lines', st.hidden, (v) => { st.hidden = v; stage.classList.toggle('nohid', !v); });
  const dimT = ctx.ui.toggle('Overall dims', st.dims, (v) => { st.dims = v; stage.classList.toggle('nodims', !v); });
  const darkT = ctx.ui.toggle('Dark', st.dark, (v) => { st.dark = v; stage.classList.toggle('paper', !v); stage.classList.toggle('dark', v); });
  bar.append(cfgSeg, viewSeg, fitBtn, mBtn, clrBtn, hidT, dimT, darkT);

  // ---------------- side panel: layers, part card, BOM
  const layerBox = el('div', { class: 'dw-layers' });
  const card = el('div', { class: 'dw-card' });
  const search = el('input', { class: 'dw-search', type: 'search', placeholder: 'Search the BOM (name, item, row)' });
  const bomBox = el('div', { class: 'dw-bom' });
  side.append(el('h4', {}, 'Layers by subsystem (BOM budget row)'), layerBox,
    el('div', { class: 'dw-note' }, 'Hiding a layer does not recompute hidden lines: visibility comes from the HLR of the full assembly, so a part behind a hidden layer stays dashed. Overall dimensions are of the whole view.'), el('h4', {}, 'Part'), card, el('h4', {}, `Bill of materials (${bom.items.length} items)`), search, bomBox);
  const counts = {};
  for (const it of bom.items) for (const id of it.part_ids) { const s = subOf(id); counts[s] = (counts[s] || 0) + 1; }
  for (const s of SUBSYS) {
    if (!counts[s.key] && s.key !== 'other') continue;
    const t = ctx.ui.toggle(`${s.label} (${counts[s.key] || 0})`, true, (v) => { layers[s.key] = v; applyLayers(); });
    t.classList.add('sub-' + s.key);
    layerBox.append(t);
  }
  function applyLayers() { svg.querySelectorAll('g.pt').forEach((g) => { g.style.display = layers[g.dataset.sub] ? '' : 'none'; }); }

  function renderCard(id) {
    card.innerHTML = '';
    if (!id) { card.append(el('div', { class: 'faint' }, 'Hover a part in the drawing or a BOM row. Click a part to open it in the 3D model.')); return; }
    const it = partInfo[id];
    card.append(el('div', { class: 'dw-pid' }, id));
    if (!it) { card.append(el('div', { class: 'faint' }, 'No BOM item lists this part.')); return; }
    const rows = [['BOM item', String(it.item)], ['Name', it.name], ['Quantity', String(it.quantity)], ['Mass each', `${it.mass_each_kg.toFixed(3)} kg`], ['Mass, item', `${it.mass_kg.toFixed(3)} kg`],
      ['Budget row', it.budget_row], ['Material', it.material], ['Basis', it.basis]];
    card.append(el('table', { class: 't' }, el('tbody', {}, rows.map(([a, b]) => el('tr', {}, el('td', { class: 'faint' }, a), el('td', {}, b))))),
      el('div', { class: 'dw-note' }, 'Mass basis: CAD volume x density for structure, budget point mass for equipment (BOM). ', tag(it.basis && it.basis.includes('CAD') ? 'C' : 'A')),
      el('button', { class: 'btn', onclick: () => onOpenPart(id) }, 'Open in the 3D model'));
  }
  renderCard(null);
  function renderBom() {
    const q = search.value.trim().toLowerCase();
    bomBox.innerHTML = '';
    const rows = bom.items.filter((it) => !q || `${it.item} ${it.name} ${it.budget_row} ${it.part_ids.join(' ')}`.toLowerCase().includes(q));
    const tb = el('tbody', {});
    for (const it of rows) {
      const tr = el('tr', {}, el('td', { class: 'num' }, String(it.item)), el('td', {}, it.name), el('td', { class: 'num' }, String(it.quantity)), el('td', { class: 'num' }, it.mass_kg.toFixed(3)));
      tr.addEventListener('mouseenter', () => { hl(it.part_ids); renderCard(it.part_ids[0]); });
      tr.addEventListener('mouseleave', () => { hl(null); });
      tr.addEventListener('click', () => zoomTo(it.part_ids));
      if (!it.part_ids.length) tr.classList.add('faint');
      tb.append(tr);
    }
    bomBox.append(el('table', { class: 't' }, el('thead', {}, el('tr', {}, ['#', 'item', 'qty', 'kg'].map((h) => el('th', {}, h)))), tb));
    bomBox.append(el('div', { class: 'dw-note' }, `BOM total ${bom.bom_total_kg.toFixed(3)} kg against the design.json total ${bom.design_total_kg.toFixed(3)} kg: gap ${bom.gap_kg >= 0 ? '+' : ''}${bom.gap_kg.toFixed(3)} kg `, tag('C'), `. ${bom.gap_note}`));
  }
  search.addEventListener('input', renderBom);
  renderBom();

  // ---------------- build the SVG
  const r1 = (v) => Math.round(v * 10) / 10;
  const segPath = (segs) => segs.map((s) => `M${r1(s[0])} ${r1(s[1])}L${r1(s[2])} ${r1(s[3])}`).join('');
  function bounds(d) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of d.parts) for (const s of p.visible.concat(p.hidden)) { x0 = Math.min(x0, s[0], s[2]); x1 = Math.max(x1, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); y1 = Math.max(y1, s[1], s[3]); }
    return [x0, y0, x1, y1];
  }
  let token = 0;
  async function build() {
    const my = ++token;
    const names = st.cfg === 'section' ? (st.v === 'all' ? ['section_vault', 'section_hinge'] : [st.v]) : (st.v === 'all' ? ['front', 'side', 'top', 'iso'] : [st.v]);
    const files = names.map((n) => (st.cfg === 'section' ? n : `${st.cfg}_${n}`));
    let datas;
    try { datas = await Promise.all(files.map(load)); } catch (e) { stage.querySelector('.dw-err')?.remove(); stage.append(el('div', { class: 'dw-err' }, 'Drawing export not found: ' + e.message)); return; }
    if (my !== token || !wrap.isConnected) return;
    const bx = datas.map(bounds);
    const span = Math.max(...bx.map((b) => Math.max(b[2] - b[0], b[3] - b[1])));
    const gap = Math.max(90, span * 0.22);
    const pos = {};
    if (st.cfg !== 'section' && st.v === 'all') {
      const [f, s, t, i] = bx;
      pos.front = [0, 0];
      pos.top = [0, t[1] - f[3] - gap];
      pos.side = [f[2] + gap - s[0], 0];
      pos.iso = [f[2] + gap - i[0], i[1] - f[3] - gap];
    } else if (st.cfg === 'section' && st.v === 'all') {
      pos.section_vault = [0, 0];
      pos.section_hinge = [bx[0][2] + gap - bx[1][0], (bx[1][3] + bx[1][1]) / 2 - (bx[0][3] + bx[0][1]) / 2];
    } else pos[names[0]] = [0, 0];
    svg.innerHTML = '';
    const defs = document.createElementNS(NS, 'defs');
    const hs = Math.max(3, span / 160);
    defs.innerHTML = [0, 1, 2, 3].map((k) => `<pattern id="dwh${k}" patternUnits="userSpaceOnUse" width="${hs * (1 + (k % 2) * 0.6)}" height="${hs * (1 + (k % 2) * 0.6)}" patternTransform="rotate(${k < 2 ? 45 : 135})"><line x1="0" y1="0" x2="0" y2="${hs * 2}" class="hatch"/></pattern>`).join('') +
      `<marker id="dwar" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="${(span / 75).toFixed(2)}" markerHeight="${(span / 75).toFixed(2)}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 2L10 5L0 8z" class="arrow"/></marker>`;
    svg.append(defs);
    views = [];
    let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity;
    datas.forEach((d, vi) => {
      const name = names[vi];
      const [ox, oy] = pos[name];
      const b = bx[vi];
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('transform', `translate(${ox} ${oy}) scale(1 -1)`);
      g.setAttribute('class', 'view');
      g.dataset.view = name;
      const ends = [];
      const segs = [], segPart = [], segHid = [];
      let partIdx = 0;
      for (const p of d.parts) {
        const pg = document.createElementNS(NS, 'g');
        pg.setAttribute('class', 'pt');
        pg.dataset.id = p.id;
        pg.dataset.sub = subOf(p.id);
        if (p.cut && p.cut.length) {
          const c = document.createElementNS(NS, 'path');
          c.setAttribute('d', p.cut.map((loop) => loop.map((q, i) => `${i ? 'L' : 'M'}${r1(q[0])} ${r1(q[1])}`).join('') + 'Z').join(''));
          c.setAttribute('class', 'cut');
          c.setAttribute('fill', `url(#dwh${partIdx % 4})`);
          c.setAttribute('fill-rule', 'evenodd');
          pg.append(c);
          partIdx++;
        }
        if (p.hidden.length) { const h = document.createElementNS(NS, 'path'); h.setAttribute('d', segPath(p.hidden)); h.setAttribute('class', 'hid'); pg.append(h); }
        if (p.visible.length) { const v = document.createElementNS(NS, 'path'); v.setAttribute('d', segPath(p.visible)); v.setAttribute('class', 'vis'); pg.append(v); }
        const hit = document.createElementNS(NS, 'path');
        hit.setAttribute('d', segPath(p.visible.concat(p.hidden)) + (p.cut ? p.cut.map((loop) => loop.map((q, i) => `${i ? 'L' : 'M'}${r1(q[0])} ${r1(q[1])}`).join('') + 'Z').join('') : ''));
        hit.setAttribute('class', 'hit');
        pg.append(hit);
        g.append(pg);
        for (const s of p.visible.concat(p.hidden)) ends.push(s[0], s[1], s[2], s[3]);
        for (const s of p.visible) { segs.push(s[0], s[1], s[2], s[3]); segPart.push(p.id); segHid.push(0); }
        for (const s of p.hidden) { segs.push(s[0], s[1], s[2], s[3]); segPart.push(p.id); segHid.push(1); }
      }
      // overall dimensions (CAD bounds of this view), not for the isometric
      const dg = document.createElementNS(NS, 'g');
      dg.setAttribute('class', 'dims');
      if (name !== 'iso') {
        const off = Math.max(28, span * 0.06);
        const wv = b[2] - b[0], hv = b[3] - b[1];
        dg.innerHTML = `<line x1="${b[0]}" y1="${b[1] - off}" x2="${b[2]}" y2="${b[1] - off}" marker-start="url(#dwar)" marker-end="url(#dwar)"/>` +
          `<line x1="${b[0]}" y1="${b[1] - 4}" x2="${b[0]}" y2="${b[1] - off - 6}" class="ext"/><line x1="${b[2]}" y1="${b[1] - 4}" x2="${b[2]}" y2="${b[1] - off - 6}" class="ext"/>` +
          `<line x1="${b[0] - off}" y1="${b[1]}" x2="${b[0] - off}" y2="${b[3]}" marker-start="url(#dwar)" marker-end="url(#dwar)"/>` +
          `<line x1="${b[0] - 4}" y1="${b[1]}" x2="${b[0] - off - 6}" y2="${b[1]}" class="ext"/><line x1="${b[0] - 4}" y1="${b[3]}" x2="${b[0] - off - 6}" y2="${b[3]}" class="ext"/>`;
        const fs = Math.max(11, span / 42);
        const t1 = document.createElementNS(NS, 'text');
        t1.setAttribute('transform', `translate(${(b[0] + b[2]) / 2} ${b[1] - off - fs * 0.35}) scale(1 -1)`);
        t1.setAttribute('text-anchor', 'middle'); t1.setAttribute('font-size', fs); t1.textContent = Math.round(wv);
        const t2 = document.createElementNS(NS, 'text');
        t2.setAttribute('transform', `translate(${b[0] - off - fs * 0.35} ${(b[1] + b[3]) / 2}) rotate(90) scale(1 -1)`);
        t2.setAttribute('text-anchor', 'middle'); t2.setAttribute('font-size', fs); t2.textContent = Math.round(hv);
        dg.append(t1, t2);
      }
      g.append(dg);
      // view title (two lines: name, then the screen axes in CAD axes)
      const fs = Math.max(11, span / 40);
      const ax = AXES[name];
      const ty0 = b[1] - (name === 'iso' ? fs * 1.4 : Math.max(28, span * 0.06) + fs * 2.2);
      const tt = document.createElementNS(NS, 'text');
      tt.setAttribute('transform', `translate(${(b[0] + b[2]) / 2} ${ty0}) scale(1 -1)`);
      tt.setAttribute('text-anchor', 'middle'); tt.setAttribute('class', 'vtitle'); tt.setAttribute('font-size', fs);
      tt.textContent = VIEW_NAME[name] || name.toUpperCase();
      const t2 = document.createElementNS(NS, 'text');
      t2.setAttribute('transform', `translate(${(b[0] + b[2]) / 2} ${ty0 - fs * 1.25}) scale(1 -1)`);
      t2.setAttribute('text-anchor', 'middle'); t2.setAttribute('class', 'vsub'); t2.setAttribute('font-size', fs * 0.72);
      t2.textContent = ax ? `screen right = +${ax[0]}, up = +${ax[1]} (CAD axes), mm` : 'axonometric: lengths are projected, not true';
      g.append(tt, t2);
      const mg = document.createElementNS(NS, 'g');
      mg.setAttribute('class', 'meas');
      g.append(mg);
      svg.append(g);
      views.push({ name, data: d, g, mg, ox, oy, b, ends: Float32Array.from(ends), segs: Float32Array.from(segs), segPart, segHid, axes: ax });
      gx0 = Math.min(gx0, ox + b[0] - span * 0.12); gx1 = Math.max(gx1, ox + b[2] + span * 0.06);
      gy0 = Math.min(gy0, oy - b[3] - span * 0.05); gy1 = Math.max(gy1, oy - b[1] + span * 0.24);
    });
    vbFit = [gx0, gy0, gx1 - gx0, gy1 - gy0];
    applyLayers();
    stage.classList.toggle('nohid', !st.hidden);
    stage.classList.toggle('nodims', !st.dims);
    measures.length = 0; mStart = null;
    fit();
    if (pinned) hl(pinned);
  }

  function fit() {
    if (!vbFit) return;
    const r = stage.getBoundingClientRect();
    const a = r.width / Math.max(1, r.height);
    let [x, y, w, h] = vbFit;
    if (w / h < a) { const nw = h * a; x -= (nw - w) / 2; w = nw; } else { const nh = w / a; y -= (nh - h) / 2; h = nh; }
    vb = [x, y, w, h];
    setVB();
  }
  function setVB() { svg.setAttribute('viewBox', vb.join(' ')); }
  function clientToVB(cx, cy) { const r = stage.getBoundingClientRect(); return [vb[0] + (cx - r.left) / r.width * vb[2], vb[1] + (cy - r.top) / r.height * vb[3]]; }
  function zoomTo(ids) {
    let best = null;
    for (const v of views) {
      for (const p of v.data.parts) {
        if (!ids.includes(p.id)) continue;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const s of p.visible.concat(p.hidden)) { x0 = Math.min(x0, s[0], s[2]); x1 = Math.max(x1, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); y1 = Math.max(y1, s[1], s[3]); }
        if (!Number.isFinite(x0)) continue;
        best = best || [v.ox + x0, v.oy - y1, x1 - x0, y1 - y0];
      }
      if (best) break;
    }
    if (!best) { ctx.toast('This item has no geometry in these views'); return; }
    const r = stage.getBoundingClientRect();
    const pad = Math.max(best[2], best[3]) * 1.2 + 40;
    let w = best[2] + pad * 2, h = best[3] + pad * 2;
    const a = r.width / r.height;
    if (w / h < a) w = h * a; else h = w / a;
    vb = [best[0] + best[2] / 2 - w / 2, best[1] + best[3] / 2 - h / 2, w, h];
    setVB();
    pinned = ids; hl(ids);
  }

  // ---------------- highlight
  function hl(ids) {
    const want = ids || pinned;
    svg.querySelectorAll('g.pt.hl').forEach((g) => g.classList.remove('hl'));
    stage.classList.toggle('hl-on', !!(want && want.length));
    if (want) for (const id of want) svg.querySelectorAll(`g.pt[data-id="${CSS.escape(id)}"]`).forEach((g) => g.classList.add('hl'));
  }

  // ---------------- pointer: pan, hover, click, measure
  let drag = null;
  function onDown(e) {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, vb: vb.slice(), moved: false };
    stage.setPointerCapture(e.pointerId);
  }
  function viewAt(e) {
    const g = e.target && e.target.closest ? e.target.closest('g.view') : null;
    if (g) return views.find((v) => v.g === g);
    const [X, Y] = clientToVB(e.clientX, e.clientY);
    return views.find((v) => X >= v.ox + v.b[0] - 30 && X <= v.ox + v.b[2] + 30 && Y >= v.oy - v.b[3] - 30 && Y <= v.oy - v.b[1] + 30);
  }
  function localPt(v, e, snap = true) {
    const [X, Y] = clientToVB(e.clientX, e.clientY);
    let x = X - v.ox, y = v.oy - Y;
    let snapped = false;
    if (snap) {
      const r = stage.getBoundingClientRect();
      const tol = 8 * vb[2] / r.width;
      let bd = tol * tol, bi = -1;
      const E = v.ends;
      for (let i = 0; i < E.length; i += 2) { const dx = E[i] - x, dy = E[i + 1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; bi = i; } }
      if (bi >= 0) { x = E[bi]; y = E[bi + 1]; snapped = true; }
    }
    return { x, y, snapped };
  }
  // nearest edge of a visible part within 12 px (hidden edges count 1.6 times farther), so parts are easy to hover
  function pickPart(e) {
    const direct = e.target && e.target.closest ? e.target.closest('g.pt') : null;
    if (direct) return direct.dataset.id;
    const v = viewAt(e);
    if (!v) return null;
    const [X, Y] = clientToVB(e.clientX, e.clientY);
    const x = X - v.ox, y = v.oy - Y;
    const r = stage.getBoundingClientRect();
    const tol = 12 * vb[2] / r.width;
    let best = tol * tol, id = null;
    const S = v.segs;
    for (let i = 0, k = 0; i < S.length; i += 4, k++) {
      const pid = v.segPart[k];
      if (!layers[subOf(pid)]) continue;
      if (v.segHid[k] && !st.hidden) continue;
      const ax = S[i], ay = S[i + 1], bx = S[i + 2], by = S[i + 3];
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      let t = L2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / L2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + t * dx - x, ey = ay + t * dy - y;
      const d = (ex * ex + ey * ey) * (v.segHid[k] ? 2.56 : 1);
      if (d < best) { best = d; id = pid; }
    }
    return id;
  }
  function onMove(e) {
    if (drag) {
      const r = stage.getBoundingClientRect();
      const dx = (e.clientX - drag.x) / r.width * vb[2], dy = (e.clientY - drag.y) / r.height * vb[3];
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 4) drag.moved = true;
      if (drag.moved) { vb[0] = drag.vb[0] - dx; vb[1] = drag.vb[1] - dy; setVB(); }
      return;
    }
    const v = viewAt(e);
    if (v) {
      const p = localPt(v, e, st.measure);
      readout.textContent = v.axes ? `${VIEW_NAME[v.name] || v.name}: ${v.axes[0]} ${p.x.toFixed(1)} mm, ${v.axes[1]} ${p.y.toFixed(1)} mm${p.snapped ? '  (snapped to an edge end)' : ''}` : `${VIEW_NAME[v.name]}: projected coordinates, not true lengths`;
      if (st.measure && mStart && mStart.v === v) drawMeasures(p);
    }
    const id = pickPart(e);
    if (id !== hoverId) { hoverId = id; hl(id ? [id] : null); renderCard(id || (pinned && pinned[0])); }
    if (id) {
      const it = partInfo[id];
      tip.innerHTML = `<b>${id}</b>` + (it ? `<br>BOM ${it.item}: ${it.name}, ${it.quantity} x ${it.mass_each_kg.toFixed(3)} kg<br><span class="faint">${it.budget_row}</span>` : '<br><span class="faint">not in the BOM</span>') + (st.measure ? '' : '<br><span class="faint">click: open in the 3D model</span>');
      const r = stage.getBoundingClientRect();
      tip.style.display = 'block';
      tip.style.left = Math.min(e.clientX - r.left + 14, r.width - 290) + 'px';
      tip.style.top = Math.min(e.clientY - r.top + 14, r.height - 80) + 'px';
    } else tip.style.display = 'none';
  }
  function onUp(e) {
    const d = drag; drag = null;
    if (!d || d.moved) return;
    if (st.measure) {
      const v = viewAt(e);
      if (!v) return;
      const p = localPt(v, e, true);
      if (!mStart || mStart.v !== v) { mStart = { v, p }; drawMeasures(p); }
      else { measures.push({ v, a: mStart.p, b: p }); mStart = null; drawMeasures(); }
      return;
    }
    const id = pickPart(e);
    if (id) onOpenPart(id);
  }
  function onWheel(e) {
    e.preventDefault();
    const [X, Y] = clientToVB(e.clientX, e.clientY);
    const f = Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
    const nw = Math.min(Math.max(vb[2] * f, 5), 60000);
    const s = nw / vb[2];
    vb = [X - (X - vb[0]) * s, Y - (Y - vb[1]) * s, vb[2] * s, vb[3] * s];
    setVB();
  }
  function onKey(e) {
    if (!wrap.isConnected || wrap.offsetParent === null) return;
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    if (e.key === 'Escape') { mStart = null; drawMeasures(); if (pinned) { pinned = null; hl(null); } }
    else if (e.key === 'f' || e.key === 'F') fit();
    else if (e.key === 'm' || e.key === 'M') mBtn.click();
  }
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointerleave', () => { tip.style.display = 'none'; if (hoverId) { hoverId = null; hl(null); renderCard(pinned && pinned[0]); } });
  stage.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);

  // ---------------- measurements: drawn as dimension lines in the view, true mm in the view plane
  function drawMeasures(live) {
    for (const v of views) v.mg.innerHTML = '';
    const r = stage.getBoundingClientRect();
    const fs = 12 * vb[2] / Math.max(1, r.width);
    const one = (v, a, b, cls) => {
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      const up = (ang > 90 || ang < -90) ? ang + 180 : ang;
      const lab = `${d.toFixed(1)} mm` + (v.axes ? `  (d${v.axes[0]} ${(b.x - a.x).toFixed(1)}, d${v.axes[1]} ${(b.y - a.y).toFixed(1)})` : '  projected');
      v.mg.insertAdjacentHTML('beforeend', `<g class="${cls}"><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" marker-start="url(#dwar)" marker-end="url(#dwar)"/>` +
        `<circle cx="${a.x}" cy="${a.y}" r="${fs * 0.3}"/><circle cx="${b.x}" cy="${b.y}" r="${fs * 0.3}"/>` +
        `<text transform="translate(${mx} ${my}) rotate(${up}) translate(0 ${fs * 0.5}) scale(1 -1)" text-anchor="middle" font-size="${fs}">${lab}</text></g>`);
    };
    for (const m of measures) one(m.v, m.a, m.b, 'm');
    if (mStart) {
      mStart.v.mg.insertAdjacentHTML('beforeend', `<circle class="m0" cx="${mStart.p.x}" cy="${mStart.p.y}" r="${fs * 0.35}"/>`);
      if (live) one(mStart.v, mStart.p, live, 'm live');
    }
  }

  const offR = ctx.ui.onResize(stage, () => { if (vbFit) fit(); });
  build().then(() => { if (initial && initial.part) zoomTo([initial.part]); });
  return {
    set(opts) {
      let rebuild = false;
      if (opts.cfg && opts.cfg !== st.cfg) { st.cfg = opts.cfg; cfgSeg.set(opts.cfg); rebuild = true; }
      if (opts.v && opts.v !== st.v) { st.v = opts.v; rebuild = true; }
      if (rebuild) { syncViewSeg(); build().then(() => { if (opts.part) zoomTo([opts.part]); }); }
      else if (opts.part) zoomTo([opts.part]);
    },
    destroy() {
      offR();
      window.removeEventListener('keydown', onKey);
      stage.removeEventListener('wheel', onWheel);
      wrap.remove();
    },
    el: wrap,
  };
}
