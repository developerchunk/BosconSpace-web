// Animated re-entry of the v0.2 baseline: altitude against (warped) time, altitude against speed, and a component ladder from
// exposure to demise or ground, all sharing one altitude axis. Data: assets/reentry/trajectory.json (sim/demise_study.py re-run).
// No em dash anywhere (project rule).

const KNOTS = [[0, 0], [0.16, 1000], [0.22, 1063.5], [0.66, 1180], [0.84, 2600], [1, 10500]];   // [u, t s]: warped time axis
export const warp = (t) => { for (let i = 1; i < KNOTS.length; i++) { const [u0, t0] = KNOTS[i - 1], [u1, t1] = KNOTS[i]; if (t <= t1) return u0 + (u1 - u0) * (t - t0) / (t1 - t0); } return 1; };
export const unwarp = (u) => { for (let i = 1; i < KNOTS.length; i++) { const [u0, t0] = KNOTS[i - 1], [u1, t1] = KNOTS[i]; if (u <= u1) return t0 + (t1 - t0) * (u - u0) / (u1 - u0); } return KNOTS[KNOTS.length - 1][1]; };

function heat(T) {                 // 300 K dark red to 1900 K near white
  const x = Math.max(0, Math.min(1, (T - 300) / 1600));
  const r = Math.round(90 + 165 * Math.min(1, x * 1.6)), g = Math.round(20 + 220 * Math.max(0, x - 0.3) / 0.7), b = Math.round(20 + 200 * Math.max(0, x - 0.75) / 0.25);
  return `rgb(${r},${g},${b})`;
}

export function createAnim(host, ctx, traj, rows, thr) {
  const css = (n) => getComputedStyle(host).getPropertyValue(n).trim();
  const cv = document.createElement('canvas');
  cv.className = 're-cv';
  const tip = document.createElement('div');
  tip.className = 're-tip';
  host.append(cv, tip);
  const g = cv.getContext('2d');
  const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
  const comps = traj.components.map((c) => {
    const r = byName[c.name] || {};
    const counted = c.status === 'impact' && (r.KE_J || 0) >= thr;
    return Object.assign({}, c, { row: r, counted, col: c.status === 'demised' ? css('--d-blue') : counted ? css('--d-red') : css('--d-ochre') });
  });
  // ladder order: demised by demise altitude (high first), then survivors below 15 J, then counted survivors by energy
  const ladder = [...comps].sort((a, b) => {
    const ka = a.status === 'demised' ? 0 : a.counted ? 2 : 1, kb = b.status === 'demised' ? 0 : b.counted ? 2 : 1;
    if (ka !== kb) return ka - kb;
    if (ka === 0) return (b.row.demise_alt_km || 0) - (a.row.demise_alt_km || 0);
    return (a.row.KE_J || 0) - (b.row.KE_J || 0);
  });
  const veh = traj.vehicle;
  let W = 0, H = 0, u = 0.2, hover = null;
  const P = { l: 52, r: 12, t: 14, b: 34 };
  let reg = null;

  function idxAt(arr, t) { let lo = 0, hi = arr.length - 1; if (t <= arr[0]) return -1; if (t >= arr[hi]) return hi; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m] <= t) lo = m; else hi = m; } return lo; }
  function stateAt(c, t) {
    const i = idxAt(c.t, t);
    if (i < 0) return null;
    if (i >= c.t.length - 1) return { h: c.h[c.h.length - 1], v: c.v[c.v.length - 1], T: c.T[c.T.length - 1], m: c.m[c.m.length - 1], done: true };
    const f = (t - c.t[i]) / (c.t[i + 1] - c.t[i]);
    const L = (a) => a[i] + (a[i + 1] - a[i]) * f;
    return { h: L(c.h), v: L(c.v), T: L(c.T), m: L(c.m), done: false };
  }

  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = host.clientWidth; H = Math.max(360, host.clientHeight);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const t = unwarp(u);
    const ph = H - P.t - P.b;
    const wA = (W - P.l - P.r) * 0.42, wB = (W - P.l - P.r) * 0.25, gap = 26, wC = W - P.l - P.r - wA - wB - 2 * gap;
    const xA = P.l, xB = xA + wA + gap, xC = xB + wB + gap;
    reg = { xA, wA, xB, wB, xC, wC, ph };
    const Y = (h) => P.t + ph * (1 - h / 122);
    const XA = (tt) => xA + warp(tt) * wA;
    const XB = (v) => xB + (v / 8200) * wB;
    const mono = '11px ' + css('--sans');
    g.font = mono; g.textBaseline = 'middle';
    // frames and grid
    g.strokeStyle = css('--grid'); g.fillStyle = css('--faint'); g.textAlign = 'right';
    for (let h = 0; h <= 120; h += 20) { const y = Math.round(Y(h)) + 0.5; g.beginPath(); g.moveTo(xA, y); g.lineTo(xA + wA, y); g.moveTo(xB, y); g.lineTo(xB + wB, y); g.moveTo(xC, y); g.lineTo(xC + wC, y); g.stroke(); g.fillText(String(h), xA - 6, y); }
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (const tt of [0, 500, 1000, 1080, 1120, 1160, 2000, 5000, 10000]) { const x = Math.round(XA(tt)) + 0.5; g.beginPath(); g.moveTo(x, P.t); g.lineTo(x, P.t + ph); g.stroke(); g.fillText(String(tt), x, P.t + ph + 4); }
    for (let v = 0; v <= 8000; v += 2000) { const x = Math.round(XB(v)) + 0.5; g.beginPath(); g.moveTo(x, P.t); g.lineTo(x, P.t + ph); g.stroke(); g.fillText(String(v / 1000), x, P.t + ph + 4); }
    g.strokeStyle = css('--axis');
    g.strokeRect(xA + 0.5, P.t + 0.5, wA, ph); g.strokeRect(xB + 0.5, P.t + 0.5, wB, ph); g.strokeRect(xC + 0.5, P.t + 0.5, wC, ph);
    g.fillStyle = css('--dim'); g.font = '11.5px ' + css('--sans'); g.textBaseline = 'bottom';
    g.fillText('time since 120 km (s, warped axis)', xA + wA / 2, H - 1);
    g.fillText('speed relative to the air (km/s)', xB + wB / 2, H - 1);
    g.fillText(`components: exposure to demise or ground (${comps.length})`, xC + wC / 2, H - 1);
    g.save(); g.translate(13, P.t + ph / 2); g.rotate(-Math.PI / 2); g.textBaseline = 'middle'; g.fillText('altitude (km)', 0, 0); g.restore();
    // breakup line
    const yb = Y(veh.h_break / 1000);
    g.save(); g.setLineDash([5, 4]); g.strokeStyle = css('--d-ochre'); g.beginPath(); g.moveTo(xA, yb); g.lineTo(xC + wC, yb); g.stroke(); g.restore();
    g.fillStyle = css('--d-ochre'); g.font = mono; g.textAlign = 'left'; g.textBaseline = 'bottom';
    g.fillText(`breakup ${(veh.h_break / 1000).toFixed(1)} km [P DAS rule]`, xA + 6, yb - 2);
    // vehicle trace
    g.lineWidth = 1.8; g.strokeStyle = css('--ink');
    g.beginPath(); let st = false;
    for (let i = 0; i < veh.t.length && veh.t[i] <= t; i++) { const x = XA(veh.t[i]), y = Y(veh.h[i]); if (!st) { g.moveTo(x, y); st = true; } else g.lineTo(x, y); }
    g.stroke();
    g.beginPath(); st = false;
    for (let i = 0; i < veh.t.length && veh.t[i] <= t; i++) { const x = XB(veh.v[i]), y = Y(veh.h[i]); if (!st) { g.moveTo(x, y); st = true; } else g.lineTo(x, y); }
    g.stroke();
    if (t < veh.t[veh.t.length - 1]) {
      const i = Math.max(0, idxAt(veh.t, t));
      g.fillStyle = css('--ink');
      g.beginPath(); g.arc(XA(t), Y(veh.h[i]), 4.5, 0, 7); g.fill();
      g.beginPath(); g.arc(XB(veh.v[i]), Y(veh.h[i]), 4.5, 0, 7); g.fill();
    }
    // component traces
    for (const c of comps) {
      const on = hover === c.name;
      g.globalAlpha = hover && !on ? 0.22 : 0.85;
      g.strokeStyle = c.col; g.lineWidth = on ? 2.4 : 1.1;
      for (const [X, key] of [[XA, 't'], [XB, 'v']]) {
        g.beginPath(); let s2 = false;
        for (let i = 0; i < c.t.length && c.t[i] <= t; i++) { const x = key === 't' ? X(c.t[i]) : X(c.v[i]), y = Y(c.h[i]); if (!s2) { g.moveTo(x, y); s2 = true; } else g.lineTo(x, y); }
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    for (const c of comps) {
      const s = stateAt(c, t);
      if (!s) continue;
      const on = hover === c.name;
      if (s.done) {
        if (c.status === 'demised') { g.strokeStyle = c.col; g.lineWidth = 1.2; const x = XA(c.t[c.t.length - 1]), y = Y(s.h); g.beginPath(); g.moveTo(x - 3, y - 3); g.lineTo(x + 3, y + 3); g.moveTo(x + 3, y - 3); g.lineTo(x - 3, y + 3); g.stroke(); }
        else { g.fillStyle = c.col; g.beginPath(); g.arc(XA(c.t[c.t.length - 1]), Y(0), on ? 5 : 3.2, 0, 7); g.fill(); }
        continue;
      }
      g.fillStyle = heat(s.T); g.strokeStyle = c.col; g.lineWidth = on ? 2 : 1;
      for (const x of [XA(t), XB(s.v)]) { g.beginPath(); g.arc(x, Y(s.h), on ? 5.5 : 3.6, 0, 7); g.fill(); g.stroke(); }
    }
    // time cursor
    g.strokeStyle = css('--cursor'); g.lineWidth = 1;
    g.beginPath(); g.moveTo(XA(t) + 0.5, P.t); g.lineTo(XA(t) + 0.5, P.t + ph); g.stroke();
    // ladder
    const cw = wC / ladder.length;
    ladder.forEach((c, k) => {
      const r = c.row;
      const x = xC + k * cw + cw * 0.18, w = Math.max(1.5, cw * 0.64);
      const hExp = r.exposure_alt_km ?? c.h[0], hEnd = c.status === 'demised' ? (r.demise_alt_km ?? c.h[c.h.length - 1]) : 0;
      const on = hover === c.name;
      g.globalAlpha = hover && !on ? 0.3 : 1;
      g.fillStyle = c.col;
      g.fillRect(x, Y(hExp), w, Y(hEnd) - Y(hExp));
      const s = stateAt(c, t);
      if (s && !s.done) { g.fillStyle = heat(s.T); g.fillRect(x - 1, Y(s.h) - 2, w + 2, 4); }
      if (on) { g.strokeStyle = css('--ink'); g.lineWidth = 1; g.strokeRect(x - 1.5, Y(hExp) - 1.5, w + 3, Y(hEnd) - Y(hExp) + 3); }
    });
    g.globalAlpha = 1;
    // heat key
    const kx = xB + 8, ky = P.t + 8;
    for (let i = 0; i < 60; i++) { g.fillStyle = heat(300 + i * 1600 / 59); g.fillRect(kx + i * 1.6, ky, 1.7, 7); }
    g.fillStyle = css('--faint'); g.font = mono; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText('300 K', kx, ky + 9); g.textAlign = 'right'; g.fillText('1900 K', kx + 96, ky + 9);
  }

  function onMove(e) {
    if (!reg) return;
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    let name = null;
    if (x >= reg.xC && x <= reg.xC + reg.wC) {
      const k = Math.floor((x - reg.xC) / (reg.wC / ladder.length));
      if (ladder[k]) name = ladder[k].name;
    }
    setHover(name, e);
  }
  let onHoverCb = null;
  function setHover(name, e) {
    if (name !== hover) { hover = name; draw(); onHoverCb && onHoverCb(name); }
    if (!name) { tip.style.display = 'none'; return; }
    const c = comps.find((x) => x.name === name);
    const r = c.row;
    tip.innerHTML = `<b style="color:${c.col}">${c.name}</b> (${c.n} x ${(r.mass_kg ?? 0).toFixed(3)} kg, ${r.mat || ''})<br>` +
      `exposed ${(r.exposure_alt_km ?? 0).toFixed(1)} km, peak ${Math.round(r.peak_T_K || 0)} K<br>` +
      (c.status === 'demised' ? `demised at ${(r.demise_alt_km ?? 0).toFixed(1)} km` : `reaches the ground: ${(r.impact_mass_kg ?? 0).toFixed(3)} kg at ${(r.impact_speed_m_s ?? 0).toFixed(1)} m/s, ${(r.KE_J ?? 0).toFixed(1)} J ` + (c.counted ? `(counts: above ${thr} J, DA ${(r.DA_m2 || 0).toFixed(2)} m2)` : `(under ${thr} J: not counted)`)) + ' [C]';
    if (e) {
      const b = host.getBoundingClientRect();
      tip.style.display = 'block';
      tip.style.left = Math.min(e.clientX - b.left + 14, b.width - 330) + 'px';
      tip.style.top = Math.min(e.clientY - b.top + 10, b.height - 80) + 'px';
    }
  }
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerleave', () => setHover(null));
  const ro = new ResizeObserver(draw); ro.observe(host);
  return {
    get u() { return u; },
    setU(v) { u = Math.max(0, Math.min(1, v)); draw(); },
    t: () => unwarp(u),
    highlight(name) { hover = name; draw(); },
    set onHover(fn) { onHoverCb = fn; },
    destroy() { ro.disconnect(); cv.remove(); tip.remove(); },
  };
}
