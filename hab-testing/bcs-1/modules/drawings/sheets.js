// Sheet gallery of the A3 drawing set with deep zoom (vector SVG of each PDF page, PNG while it loads), title-block metadata,
// downloads and hotspots that link a region of a sheet to another view. Coordinates are sheet millimetres from the top-left corner.
// No em dash anywhere (project rule).

export function createSheets(host, ctx, meta, { onLink, initial }) {
  const { el, tag } = ctx.ui;
  const NS = 'http://www.w3.org/2000/svg';
  const sheets = meta.sheets;
  const fr = meta.frame_mm;
  const wrap = el('div', { class: 'dw-sheets' });
  const list = el('div', { class: 'dw-list' });
  const main = el('div', { class: 'dw-main' });
  const info = el('div', { class: 'dw-info' });
  wrap.append(list, main, info);
  host.append(wrap);

  const bar = el('div', { class: 'dw-bar' });
  const stage = el('div', { class: 'dw-stage paper' });
  const page = el('div', { class: 'dw-page' });
  const lo = el('img', { class: 'lo', alt: '', draggable: 'false' });
  const hi = el('img', { class: 'hi', alt: '', draggable: 'false' });
  const ov = document.createElementNS(NS, 'svg');
  ov.setAttribute('class', 'dw-ov');
  page.append(lo, hi, ov);
  const readout = el('div', { class: 'dw-readout' }, 'drag to pan, wheel or double-click to zoom, arrow keys change sheet');
  const tip = el('div', { class: 'dw-tip' });
  const loading = el('div', { class: 'dw-loading' }, 'loading vector sheet');
  stage.append(page, readout, tip, loading);
  main.append(bar, stage);

  let cur = null, k = 1, tx = 0, ty = 0;              // k = screen px per sheet mm
  let showHot = true, showZones = false;
  let commitT = 0, layout = { k: 1, tx: 0, ty: 0 };
  const PX_PER_MM_REAL = 96 / 25.4;                    // CSS px per mm at 1:1 (assumes 96 CSS px per inch)

  // toolbar
  const btn = (label, title, fn) => el('button', { class: 'btn', title, onclick: fn }, label);
  const zoomLab = el('span', { class: 'dw-zoom' });
  const hotT = ctx.ui.toggle('Hotspots', true, (v) => { showHot = v; drawOverlay(); });
  const zoneT = ctx.ui.toggle('Zone grid', false, (v) => { showZones = v; drawOverlay(); });
  const dl = el('span', { class: 'dw-dl' });
  bar.append(btn('Fit', 'Fit the sheet (F)', () => fit()), btn('-', 'Zoom out', () => zoomAt(1 / 1.5)), btn('+', 'Zoom in', () => zoomAt(1.5)),
    btn('1:1', 'Real size: A3 at 96 CSS px per inch; screens vary', () => { const r = stage.getBoundingClientRect(); setK(PX_PER_MM_REAL, r.width / 2, r.height / 2); }),
    btn('4x', 'Four times real size', () => { const r = stage.getBoundingClientRect(); setK(PX_PER_MM_REAL * 4, r.width / 2, r.height / 2); }),
    zoomLab, hotT, zoneT, dl);

  // thumbnails
  const thumbs = {};
  for (const s of sheets) {
    const tb = s.title_block;
    const t = el('button', { class: 'dw-thumb', title: tb.title, onclick: () => open(s.sid) },
      el('img', { src: ctx.asset(s.thumb || s.png), alt: tb.title, loading: 'lazy' }),
      el('div', {}, el('b', {}, tb.dwg_no), el('span', {}, tb.title.charAt(0) + tb.title.slice(1).toLowerCase())));
    thumbs[s.sid] = t;
    list.append(t);
  }

  function apply(commit) {
    if (!cur) return;
    if (commit) {
      layout = { k, tx, ty };
      page.style.transform = '';
      page.style.left = tx + 'px'; page.style.top = ty + 'px';
      page.style.width = cur.w_mm * k + 'px'; page.style.height = cur.h_mm * k + 'px';
    } else {
      const s = k / layout.k;
      page.style.transform = `translate(${tx - layout.tx * s}px, ${ty - layout.ty * s}px) scale(${s})`;
      clearTimeout(commitT);
      commitT = setTimeout(() => apply(true), 140);
    }
    zoomLab.textContent = `${(k / PX_PER_MM_REAL).toFixed(2)} x real size`;
  }
  function setK(nk, cx, cy, commit = false) {
    nk = Math.min(60, Math.max(0.4, nk));
    const mx = (cx - tx) / k, my = (cy - ty) / k;
    k = nk; tx = cx - mx * k; ty = cy - my * k;
    apply(commit);
  }
  function zoomAt(f) { const r = stage.getBoundingClientRect(); setK(k * f, r.width / 2, r.height / 2); }
  function fit() {
    if (!cur) return;
    const r = stage.getBoundingClientRect();
    k = Math.min((r.width - 24) / cur.w_mm, (r.height - 24) / cur.h_mm);
    tx = (r.width - cur.w_mm * k) / 2; ty = (r.height - cur.h_mm * k) / 2;
    apply(true);
  }

  function onWheel(e) {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
    setK(k * f, e.clientX - r.left, e.clientY - r.top);
  }
  let drag = null;
  function onDown(e) {
    if (e.button !== 0) return;
    if (e.target.closest && e.target.closest('.hs')) return;
    drag = { x: e.clientX, y: e.clientY, tx, ty };
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('grab');
  }
  function onMove(e) {
    const r = stage.getBoundingClientRect();
    if (drag) { tx = drag.tx + e.clientX - drag.x; ty = drag.ty + e.clientY - drag.y; apply(false); }
    if (!cur) return;
    const mx = (e.clientX - r.left - tx) / k, my = (e.clientY - r.top - ty) / k;
    if (mx >= 0 && my >= 0 && mx <= cur.w_mm && my <= cur.h_mm) {
      const yb = cur.h_mm - my;
      let zone = '';
      if (mx >= fr.x0 && mx <= fr.x1 && yb >= fr.y0 && yb <= fr.y1) {
        const col = Math.min(fr.zones_x, Math.floor((mx - fr.x0) / ((fr.x1 - fr.x0) / fr.zones_x)) + 1);
        const row = 'ABCDEF'[Math.min(fr.zones_y - 1, Math.floor((my - (cur.h_mm - fr.y1)) / ((fr.y1 - fr.y0) / fr.zones_y)))];
        zone = `zone ${row}${col}  `;
      }
      readout.textContent = `${zone}x ${mx.toFixed(1)} mm, y ${yb.toFixed(1)} mm from the lower-left corner`;
    }
  }
  function onUp(e) { if (drag) { drag = null; stage.classList.remove('grab'); apply(true); } }
  function onKey(e) {
    if (!wrap.isConnected || wrap.offsetParent === null) return;
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    if (e.key === 'f' || e.key === 'F') fit();
    else if (e.key === '+' || e.key === '=') zoomAt(1.4);
    else if (e.key === '-') zoomAt(1 / 1.4);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') step(1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') step(-1);
  }
  function step(d) { const i = sheets.findIndex((s) => s === cur); open(sheets[(i + d + sheets.length) % sheets.length].sid); }
  stage.addEventListener('wheel', onWheel, { passive: false });
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('dblclick', (e) => { const r = stage.getBoundingClientRect(); setK(k * 2, e.clientX - r.left, e.clientY - r.top, true); });
  window.addEventListener('keydown', onKey);

  function drawOverlay() {
    ov.innerHTML = '';
    if (!cur) return;
    ov.setAttribute('viewBox', `0 0 ${cur.w_mm} ${cur.h_mm}`);
    if (showZones) {
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'zones');
      const top = cur.h_mm - fr.y1, bot = cur.h_mm - fr.y0;
      for (let i = 1; i < fr.zones_x; i++) { const x = fr.x0 + i * (fr.x1 - fr.x0) / fr.zones_x; g.innerHTML += `<line x1="${x}" y1="${top}" x2="${x}" y2="${bot}"/>`; }
      for (let j = 1; j < fr.zones_y; j++) { const y = top + j * (bot - top) / fr.zones_y; g.innerHTML += `<line x1="${fr.x0}" y1="${y}" x2="${fr.x1}" y2="${y}"/>`; }
      ov.append(g);
    }
    if (!showHot) return;
    for (const h of cur.hotspots) {
      const [x0, y0, x1, y1] = h.rect_mm;
      const r = document.createElementNS(NS, 'rect');
      Object.entries({ x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 1.2, class: 'hs' }).forEach(([a, v]) => r.setAttribute(a, v));
      r.addEventListener('mouseenter', (e) => showTip(e, `<b>${h.label}</b><br>opens #${h.view}${Object.keys(h.params).length ? ' (' + Object.entries(h.params).map(([a, b]) => a + ' ' + b).join(', ') + ')' : ''}<br><span class="faint">anchor text on the sheet: "${h.term}"</span>`));
      r.addEventListener('mousemove', moveTip);
      r.addEventListener('mouseleave', hideTip);
      r.addEventListener('click', (e) => { e.stopPropagation(); onLink(h.view, h.params); });
      ov.append(r);
    }
    for (const b of cur.balloons) {
      const c = document.createElementNS(NS, 'circle');
      Object.entries({ cx: b.c_mm[0], cy: b.c_mm[1], r: 4.0, class: 'hs ball' }).forEach(([a, v]) => c.setAttribute(a, v));
      c.addEventListener('mouseenter', (e) => showTip(e, `<b>BOM item ${b.item}: ${b.name}</b><br>part ${b.part}<br>click: open it in the 3D model`));
      c.addEventListener('mousemove', moveTip);
      c.addEventListener('mouseleave', hideTip);
      c.addEventListener('click', (e) => { e.stopPropagation(); onLink('spacecraft', { part: b.part }); });
      ov.append(c);
    }
  }
  function showTip(e, html) { tip.innerHTML = html; tip.style.display = 'block'; moveTip(e); }
  function moveTip(e) { const r = stage.getBoundingClientRect(); tip.style.left = Math.min(e.clientX - r.left + 14, r.width - 300) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; }
  function hideTip() { tip.style.display = 'none'; }

  function renderInfo() {
    const s = cur, tb = s.title_block;
    info.innerHTML = '';
    const rows = [['Drawing number', tb.dwg_no], ['Title', tb.title], ['Sheet', tb.sheet], ['Revision', tb.rev], ['Date', tb.date], ['Scale', tb.scale], ['Units', tb.units], ['Status', tb.status], ['Format', `A3, ${s.w_mm.toFixed(0)} x ${s.h_mm.toFixed(0)} mm, ISO 5457 frame`]];
    info.append(el('h4', {}, 'Title block (read from the PDF)'), el('div', { class: 'dw-sub' }, tb.subtitle),
      el('table', { class: 't' }, el('tbody', {}, rows.map(([a, b]) => el('tr', {}, el('td', { class: 'faint' }, a), el('td', {}, b || 'none'))))));
    if (tb.revisions && tb.revisions.length > 1) {
      info.append(el('h4', {}, 'Revisions'), el('table', { class: 't' }, el('thead', {}, el('tr', {}, tb.revisions[0].map((h) => el('th', {}, h)))),
        el('tbody', {}, tb.revisions.slice(1).map((r) => el('tr', {}, r.map((c) => el('td', {}, c)))))));
    }
    if (s.hotspots.length) {
      info.append(el('h4', {}, 'Links from this sheet'));
      const ul = el('div', { class: 'dw-links' });
      for (const h of s.hotspots) ul.append(el('button', { class: 'dw-link', onclick: () => onLink(h.view, h.params) }, el('b', {}, '#' + h.view), ' ', h.label));
      info.append(ul);
    }
    if (s.balloons.length) {
      info.append(el('h4', {}, `BOM balloons on this sheet (${s.balloons.length})`));
      const ul = el('div', { class: 'dw-links' });
      for (const b of [...s.balloons].sort((a, c) => a.item - c.item)) ul.append(el('button', { class: 'dw-link', onclick: () => onLink('spacecraft', { part: b.part }) }, el('b', {}, String(b.item)), ' ', b.name));
      info.append(ul);
    }
    info.append(el('div', { class: 'dw-note' }, 'Every value on the sheets is generated by sim/sheet.py from data/*.json, so the numbers agree with the budgets by construction; layout was checked by eye, and no automatic overlap check exists (docs/verification-matrix.md). Concept, not for build.'));
  }

  function open(sid) {
    const s = sheets.find((x) => x.sid === sid) || sheets[0];
    if (cur === s) return;
    cur = s;
    Object.entries(thumbs).forEach(([k2, t]) => t.classList.toggle('on', k2 === s.sid));
    thumbs[s.sid].scrollIntoView({ block: 'nearest' });
    hi.style.opacity = 0;
    loading.style.display = 'block';
    lo.src = ctx.asset(s.png);
    const want = ctx.asset(s.svg);
    hi.onload = () => { if (hi.src === want) { hi.style.opacity = 1; loading.style.display = 'none'; } };
    hi.onerror = () => { loading.textContent = 'vector sheet not found: showing the 170 dpi PNG'; };
    hi.src = want;
    dl.innerHTML = '';
    dl.append(el('a', { class: 'btn', href: ctx.asset(s.pdf), download: '', title: 'vector PDF' }, 'PDF'), el('a', { class: 'btn', href: ctx.asset(s.png), download: '', title: '2810 x 1987 px' }, 'PNG'),
      el('a', { class: 'btn', href: ctx.asset(s.svg), download: '', title: `vector SVG, ${s.svg_kb} kB` }, 'SVG'));
    renderInfo();
    drawOverlay();
    requestAnimationFrame(fit);
  }
  const offR = ctx.ui.onResize(stage, () => cur && fit());
  open(initial || sheets[0].sid);

  return {
    open,
    destroy() {
      offR();
      clearTimeout(commitT);
      window.removeEventListener('keydown', onKey);
      stage.removeEventListener('wheel', onWheel);
      hi.src = ''; lo.src = '';
      wrap.remove();
    },
    el: wrap,
  };
}
