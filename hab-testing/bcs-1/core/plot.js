// Minimal canvas plotting for the mission site: line and area series, shaded x-bands, horizontal limit lines,
// a hover read-out and an external cursor. Retina-aware. No dependencies. No em dash anywhere (project rule).
// Colours follow the view's theme: any colour may be a token, e.g. 'var(--d-blue)', resolved at draw time, and the
// grid, frame, tick labels and cursor read --grid, --axis, --faint and --cursor (core/theme.css, site/DESIGN.md).
//
//   const p = plot.line(container, { height: 180, xlabel: 'time (min)', ylabel: 'W', xlim: [0, 96], ylim: [0, 450],
//     series: [{ x: [...], y: [...], color: 'var(--d-blue)', label: 'GPU', width: 2, fill: false, dash: null, step: false }],
//     bands: [{ x0, x1, color: 'var(--grid)', label: 'eclipse' }],
//     hlines: [{ y: 85, color: 'var(--bad)', label: 'slowdown 85 C' }],
//     onHover: (x) => {}, fmtX: (x) => x.toFixed(1), fmtY: (y) => y.toFixed(1) });
//   p.update({ series }); p.cursor(x); p.destroy();

const cssOf = (name, node) => getComputedStyle(node || document.documentElement).getPropertyValue(name).trim() || '#888';
// resolve 'var(--x)' (optionally 'var(--x) / 0.3' for an alpha) to a concrete colour on node
function col(c, node, fallback) {
  if (!c) return fallback ? col(fallback, node) : cssOf('--d-blue', node);
  const m = /^var\((--[\w-]+)\)(?:\s*\/\s*([\d.]+))?$/.exec(String(c).trim());
  if (!m) return c;
  const v = cssOf(m[1], node);
  return m[2] !== undefined ? alpha(v, +m[2]) : v;
}
// a colour with an alpha, for hex (#rgb, #rrggbb) and rgb()/rgba() inputs
export function alpha(c, a) {
  const s = String(c).trim();
  let r, g, b;
  if (s[0] === '#') {
    const h = s.length === 4 ? s.slice(1).split('').map((x) => x + x).join('') : s.slice(1, 7);
    r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
  } else { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return s; [r, g, b] = m[1].split(',').map((x) => parseFloat(x)); }
  return `rgba(${r},${g},${b},${a})`;
}

function niceStep(span, n) {
  const raw = span / Math.max(1, n), mag = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mag;
  return (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
}
function ticks(a, b, n) {
  if (!(b > a)) return [a];
  const s = niceStep(b - a, n), out = [];
  for (let v = Math.ceil(a / s) * s; v <= b + 1e-9 * s; v += s) out.push(+v.toPrecision(12));
  return out;
}

export function line(container, opts) {
  const o = Object.assign({ height: 180, series: [], bands: [], hlines: [], vlines: [], pad: { l: 46, r: 12, t: 10, b: 30 }, fmtX: (x) => (+x).toFixed(1), fmtY: (y) => (+y).toFixed(1), logY: false }, opts);
  const wrap = document.createElement('div'); wrap.className = 'plot'; wrap.style.height = o.height + 'px';
  const cv = document.createElement('canvas'); const tip = document.createElement('div'); tip.className = 'tip';
  wrap.append(cv, tip); container.append(wrap);
  let cur = null, W = 0, H = 0;
  const g = cv.getContext('2d');
  const C = (c, fb) => col(c, wrap, fb);
  function lim() {
    let xs = [], ys = [];
    for (const s of o.series) { xs = xs.concat(s.x); ys = ys.concat(s.y.filter((v) => v !== null && Number.isFinite(v))); }
    const xl = o.xlim || [Math.min(...xs), Math.max(...xs)];
    let yl = o.ylim;
    if (!yl) { const lo = Math.min(...ys), hi = Math.max(...ys), m = (hi - lo) * 0.08 || 1; yl = [lo - m, hi + m]; }
    return { xl, yl };
  }
  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = wrap.clientWidth; H = wrap.clientHeight; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const sans = cssOf('--sans', wrap);
    const { xl, yl } = lim(); const p = o.pad; const pw = W - p.l - p.r, ph = H - p.t - p.b;
    const ty = (v) => o.logY ? Math.log10(Math.max(v, 1e-12)) : v;
    const yl2 = o.logY ? [Math.log10(yl[0]), Math.log10(yl[1])] : yl;
    const X = (x) => p.l + (x - xl[0]) / (xl[1] - xl[0]) * pw;
    const Y = (y) => p.t + ph - (ty(y) - yl2[0]) / (yl2[1] - yl2[0]) * ph;
    g.font = '10.5px ' + sans; g.textBaseline = 'middle';
    for (const b of o.bands) { g.fillStyle = C(b.color, 'var(--grid)'); g.fillRect(X(Math.max(b.x0, xl[0])), p.t, X(Math.min(b.x1, xl[1])) - X(Math.max(b.x0, xl[0])), ph); }
    g.strokeStyle = C('var(--grid)'); g.lineWidth = 1; g.fillStyle = C('var(--faint)');
    const ytk = o.logY ? [] : ticks(yl[0], yl[1], Math.max(3, Math.floor(ph / 34)));
    if (o.logY) { for (let e = Math.ceil(yl2[0]); e <= yl2[1]; e++) ytk.push(Math.pow(10, e)); }
    g.textAlign = 'right';
    for (const v of ytk) { const yy = Math.round(Y(v)) + 0.5; g.beginPath(); g.moveTo(p.l, yy); g.lineTo(p.l + pw, yy); g.stroke(); g.fillText(o.fmtTickY ? o.fmtTickY(v) : String(v), p.l - 5, yy); }
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (const v of ticks(xl[0], xl[1], Math.max(3, Math.floor(pw / 70)))) { const xx = Math.round(X(v)) + 0.5; g.beginPath(); g.moveTo(xx, p.t); g.lineTo(xx, p.t + ph); g.stroke(); g.fillText(o.fmtTickX ? o.fmtTickX(v) : String(v), xx, p.t + ph + 5); }
    g.strokeStyle = C('var(--axis)'); g.strokeRect(p.l + 0.5, p.t + 0.5, pw, ph);
    for (const h of o.hlines) { const yy = Y(h.y), hc = C(h.color, 'var(--bad)'); g.save(); g.setLineDash([5, 4]); g.strokeStyle = hc; g.beginPath(); g.moveTo(p.l, yy); g.lineTo(p.l + pw, yy); g.stroke(); g.restore();
      if (h.label) { g.fillStyle = hc; g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillText(h.label, p.l + pw - 4, yy - 2); } }
    for (const v of o.vlines) { const xx = X(v.x); g.save(); g.setLineDash([3, 3]); g.strokeStyle = C(v.color, 'var(--faint)'); g.beginPath(); g.moveTo(xx, p.t); g.lineTo(xx, p.t + ph); g.stroke(); g.restore(); }
    g.save(); g.beginPath(); g.rect(p.l, p.t, pw, ph); g.clip();
    for (const s of o.series) {
      const sc = C(s.color, 'var(--d-blue)');
      g.strokeStyle = sc; g.lineWidth = s.width || 1.6; g.setLineDash(s.dash || []);
      g.beginPath(); let started = false;
      for (let i = 0; i < s.x.length; i++) {
        const v = s.y[i]; if (v === null || !Number.isFinite(v)) { started = false; continue; }
        const xx = X(s.x[i]), yy = Y(v);
        if (!started) { g.moveTo(xx, yy); started = true; } else if (s.step) { g.lineTo(xx, Y(s.y[i - 1])); g.lineTo(xx, yy); } else g.lineTo(xx, yy);
      }
      g.stroke();
      if (s.fill) { g.lineTo(X(s.x[s.x.length - 1]), p.t + ph); g.lineTo(X(s.x[0]), p.t + ph); g.closePath(); g.fillStyle = s.fill === true ? alpha(sc, 0.13) : C(s.fill); g.fill(); }
      if (s.points) { g.fillStyle = sc; for (let i = 0; i < s.x.length; i++) { g.beginPath(); g.arc(X(s.x[i]), Y(s.y[i]), s.r || 3, 0, 7); g.fill(); } }
    }
    g.restore(); g.setLineDash([]);
    if (cur !== null && cur >= xl[0] && cur <= xl[1]) { const xx = X(cur); g.strokeStyle = C('var(--cursor)'); g.beginPath(); g.moveTo(xx, p.t); g.lineTo(xx, p.t + ph); g.stroke(); }
    g.fillStyle = C('var(--dim)'); g.font = '11px ' + sans; g.textAlign = 'center'; g.textBaseline = 'bottom';
    if (o.xlabel) g.fillText(o.xlabel, p.l + pw / 2, H - 1);
    if (o.ylabel) { g.save(); g.translate(11, p.t + ph / 2); g.rotate(-Math.PI / 2); g.textBaseline = 'middle'; g.fillText(o.ylabel, 0, 0); g.restore(); }
    wrap._map = { X, Y, xl, yl, p, pw, ph };
  }
  function nearest(s, x) { let bi = 0, bd = Infinity; for (let i = 0; i < s.x.length; i++) { const d = Math.abs(s.x[i] - x); if (d < bd) { bd = d; bi = i; } } return bi; }
  wrap.addEventListener('mousemove', (e) => {
    const m = wrap._map; if (!m) return; const r = wrap.getBoundingClientRect(); const px = e.clientX - r.left;
    if (px < m.p.l || px > m.p.l + m.pw) { tip.style.display = 'none'; return; }
    const x = m.xl[0] + (px - m.p.l) / m.pw * (m.xl[1] - m.xl[0]);
    const lines = [(o.xlabel ? o.xlabel.split(' (')[0] + ' ' : 'x ') + o.fmtX(x)];
    for (const s of o.series) { if (!s.label) continue; const i = nearest(s, x); lines.push(`<span style="color:${C(s.color)}">${s.label}</span> ${o.fmtY(s.y[i])}${s.unit ? ' ' + s.unit : ''}`); }
    tip.innerHTML = lines.join('<br>'); tip.style.display = 'block';
    tip.style.left = Math.min(px + 12, W - tip.offsetWidth - 4) + 'px'; tip.style.top = (m.p.t + 4) + 'px';
    if (o.onHover) o.onHover(x);
  });
  wrap.addEventListener('mouseleave', () => { tip.style.display = 'none'; if (o.onLeave) o.onLeave(); });
  const ro = new ResizeObserver(draw); ro.observe(wrap);
  draw();
  return {
    el: wrap,
    update(n) { Object.assign(o, n); draw(); },
    cursor(x) { cur = x; draw(); },
    destroy() { ro.disconnect(); wrap.remove(); },
  };
}

// horizontal bars: rows [{label, value, color, note}], with an optional reference line. labelW 'auto' sizes the label column to the
// longest label (up to half the width) instead of the default 190 px, so long labels are not clipped
export function bars(container, { rows, height, unit = '', xmax, ref, fmt = (v) => v.toFixed(0), log = false, labelW }) {
  const wrap = document.createElement('div'); wrap.className = 'plot'; wrap.style.height = (height || rows.length * 24 + 26) + 'px';
  const cv = document.createElement('canvas'); wrap.append(cv); container.append(wrap); const g = cv.getContext('2d');
  const C = (c, fb) => col(c, wrap, fb);
  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1); const W = wrap.clientWidth, H = wrap.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const sans = cssOf('--sans', wrap);
    g.font = '12px ' + sans;
    const lw = labelW === 'auto' ? Math.min(W * 0.5, Math.max(...rows.map((r) => g.measureText(r.label).width)) + 16) : Math.min(190, W * 0.42);
    const pw = W - lw - 60, rh = (H - 20) / rows.length;
    const mx = xmax || Math.max(...rows.map((r) => r.value)) * 1.1;
    const sx = (v) => log ? Math.log10(Math.max(v, 1)) / Math.log10(mx) * pw : v / mx * pw;
    g.font = '12px ' + sans; g.textBaseline = 'middle';
    rows.forEach((r, i) => {
      const y = 6 + i * rh;
      g.fillStyle = C('var(--dim)'); g.textAlign = 'right'; g.fillText(r.label, lw - 8, y + rh / 2);
      g.fillStyle = C(r.color, 'var(--d-gray)'); g.fillRect(lw, y + rh * 0.2, Math.max(1, sx(r.value)), rh * 0.6);
      g.fillStyle = C('var(--text)'); g.textAlign = 'left'; g.font = '11.5px ' + sans; g.fillText(fmt(r.value) + (unit ? ' ' + unit : '') + (r.note ? '  ' + r.note : ''), lw + sx(r.value) + 6, y + rh / 2);
      g.font = '12px ' + sans;
    });
    if (ref) { const x = lw + sx(ref.value), rc = C(ref.color, 'var(--bad)'); g.save(); g.setLineDash([4, 3]); g.strokeStyle = rc; g.beginPath(); g.moveTo(x, 2); g.lineTo(x, H - 14); g.stroke(); g.restore();
      g.fillStyle = rc; g.textAlign = 'center'; g.font = '11px ' + sans; g.fillText(ref.label || '', x, H - 6); }
  }
  const ro = new ResizeObserver(draw); ro.observe(wrap); draw();
  return { el: wrap, update(n) { if (n.rows) rows = n.rows; if (n.ref) ref = n.ref; draw(); }, destroy() { ro.disconnect(); wrap.remove(); } };
}
