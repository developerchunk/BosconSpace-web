// Horizontal bar chart in plain HTML: crisp at any size, log or linear, value ranges, evidence tags and reference lines.
// Shared by the compact, reentry and evidence views. No em dash anywhere (project rule).
//
//   hbars(container, { rows: [{ label, value, hi, color, tag, note, strong, onHover }], log: true, min, max,
//     fmt: (v) => v.toFixed(0), unit: 'kg/m3', refs: [{ value, label, color }] })
// value is the bar end; hi (optional) draws a lighter extension to show a range.

export function hbars(container, o) {
  const fmt = o.fmt || ((v) => (+v).toFixed(0));
  const vals = o.rows.flatMap((r) => [r.value, r.hi ?? r.value]).concat((o.refs || []).map((r) => r.value)).filter((v) => v > 0);
  const lo = o.min ?? (o.log ? Math.pow(10, Math.floor(Math.log10(Math.min(...vals)))) : 0);
  const hi = o.max ?? (o.log ? Math.pow(10, Math.ceil(Math.log10(Math.max(...vals) * 1.05))) : Math.max(...vals) * 1.12);
  const pos = (v) => {
    if (o.log) return 100 * (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo));
    return 100 * (v - lo) / (hi - lo);
  };
  const wrap = document.createElement('div');
  wrap.className = 'hb';
  const grid = document.createElement('div');
  grid.className = 'hb-grid';
  wrap.append(grid);
  for (const r of o.rows) {
    const row = document.createElement('div');
    row.className = 'hb-row' + (r.strong ? ' strong' : '');
    const lab = document.createElement('div');
    lab.className = 'hb-lab';
    lab.textContent = r.label;
    const track = document.createElement('div');
    track.className = 'hb-track';
    const bar = document.createElement('div');
    bar.className = 'hb-bar';
    bar.style.width = Math.max(0.4, pos(r.value)) + '%';
    bar.style.background = r.color || 'var(--d-gray)';
    track.append(bar);
    if (r.hi !== undefined && r.hi > r.value) {
      const ext = document.createElement('div');
      ext.className = 'hb-ext';
      ext.style.left = pos(r.value) + '%';
      ext.style.width = (pos(r.hi) - pos(r.value)) + '%';
      ext.style.borderColor = r.color || 'var(--d-gray)';
      track.append(ext);
    }
    const val = document.createElement('div');
    val.className = 'hb-val';
    val.innerHTML = `<b>${fmt(r.value)}${r.hi !== undefined && r.hi > r.value ? ' to ' + fmt(r.hi) : ''}</b>${o.unit ? ' <small>' + o.unit + '</small>' : ''}` +
      (r.tag ? ` <span class="tag ${r.tag.charAt(0)}" title="${r.tagTitle || ''}">${r.tag}</span>` : '');
    row.append(lab, track, val);
    if (r.note) row.title = r.note;
    if (r.onHover) { row.addEventListener('mouseenter', () => r.onHover(true)); row.addEventListener('mouseleave', () => r.onHover(false)); }
    grid.append(row);
  }
  // reference lines: a dashed segment in every track (robust to any column widths), labels on the axis row
  const refLine = (track, rf) => {
    const l = document.createElement('div');
    l.className = 'hb-ref';
    l.style.left = pos(rf.value) + '%';
    l.style.borderColor = rf.color || 'var(--bad)';
    track.append(l);
    return l;
  };
  grid.querySelectorAll('.hb-track').forEach((tr) => (o.refs || []).forEach((rf) => refLine(tr, rf)));
  const ax = document.createElement('div');
  ax.className = 'hb-axis';
  const ticks = [];
  if (o.log) { for (let e = Math.log10(lo); e <= Math.log10(hi) + 1e-9; e++) ticks.push(Math.pow(10, e)); }
  else { const n = 4; for (let i = 0; i <= n; i++) ticks.push(lo + (hi - lo) * i / n); }
  for (const tv of ticks) {
    const t = document.createElement('span');
    t.style.left = pos(tv) + '%';
    t.textContent = o.fmtTick ? o.fmtTick(tv) : (tv >= 1e6 ? +(tv / 1e6).toPrecision(3) + 'M' : tv >= 1000 ? +(tv / 1000).toPrecision(3) + 'k' : String(+tv.toPrecision(3)));
    ax.append(t);
  }
  const axRow = document.createElement('div');
  axRow.className = 'hb-row hb-axrow';
  axRow.append(document.createElement('div'), ax, Object.assign(document.createElement('div'), { className: 'hb-val faint', textContent: o.axisLabel || '' }));
  for (const rf of o.refs || []) {
    const l = refLine(ax, rf);
    const t = document.createElement('em');
    t.textContent = rf.label;
    t.style.color = rf.color || 'var(--bad)';
    l.append(t);
  }
  grid.append(axRow);
  container.append(wrap);
  return { el: wrap, destroy() { wrap.remove(); } };
}

export const HB_CSS = `
.hb { position: relative; }
.hb-grid { position: relative; display: grid; grid-template-columns: minmax(120px, 34%) 1fr minmax(118px, auto); gap: 3px 10px; align-items: center; }
.hb-row { display: contents; }
.hb-lab { color: var(--dim); font-size: 12px; text-align: right; line-height: 1.25; }
.hb-row.strong .hb-lab { color: var(--text); font-weight: 650; }
.hb-track { position: relative; height: 16px; background: var(--bg2); }
.hb-bar { position: absolute; left: 0; top: 2px; bottom: 2px; }
.hb-ext { position: absolute; top: 2px; bottom: 2px; border: 1px dashed; border-left: 0; opacity: 0.8; }
.hb-val { font: 12px var(--sans); font-variant-numeric: tabular-nums; color: var(--dim); white-space: nowrap; }
.hb-val b { color: var(--text); font-weight: 600; }
.hb-row.strong .hb-val b { color: var(--text); font-weight: 700; }
.hb-ref { position: absolute; top: -2px; bottom: -2px; border-left: 1.5px dashed; pointer-events: none; }
.hb-axis .hb-ref { top: 0; bottom: auto; height: 30px; }
.hb-ref em { position: absolute; top: 15px; left: 4px; font: normal 11px var(--sans); white-space: nowrap; }
.hb-axrow .hb-axis { position: relative; height: 32px; border-top: 1px solid var(--line2); background: none; }
.hb-axis span { position: absolute; top: 3px; transform: translateX(-50%); font: 11px var(--sans); font-variant-numeric: tabular-nums; color: var(--faint); }
`;
