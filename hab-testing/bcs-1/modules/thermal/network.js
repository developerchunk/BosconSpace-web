// BCS1-T-001 made live: the lumped network of the simulator (ESATAN style). Nodes coloured by temperature, conductors carrying
// animated heat-flow arrows whose width is the watts flowing, the thermostatic switch drawn at its conductance fraction, the PCM
// node filled to its melt fraction, and a node balance table (C dT/dt = in - out) for the selected instant. No em dash anywhere.
import { svg, txt, tColor, COL, fmtN } from './common.js';

const R0 = 34;
const N = {
  1001: { x: 120, y: 230, name: 'DIE', key: 'Tj', C: 'c_j' },
  1010: { x: 330, y: 230, name: 'COLD PLATE', key: 'Tc', C: 'c_c' },
  1020: { x: 330, y: 430, name: 'PCM', key: 'Tp' },
  1100: { x: 540, y: 230, name: 'LOOP', key: 'Tl', C: 'c_l' },
  2001: { x: 790, y: 230, name: 'RADIATOR', key: 'Tr' },
  4001: { x: 540, y: 430, name: 'BUS INT.', fixed: 't_bus' },
  3001: { x: 960, y: 230, name: 'SPACE' },
  3002: { x: 690, y: 70, name: 'EARTH IR' },
  3003: { x: 800, y: 58, name: 'ALBEDO' },
  3004: { x: 910, y: 70, name: 'SUN' },
};

export function createNetwork(host, ctx, ref) {
  const { el, tag } = ctx.ui;
  const wrap = el('div', { class: 'bx-svgwrap' });
  const root = svg('svg', { viewBox: '0 0 1040 520', class: 'bx-svg', role: 'img', 'aria-label': 'Thermal network T-001, live' });
  wrap.append(root);
  host.append(wrap);
  const defs = svg('defs');
  root.append(defs);
  for (const [id, c] of [['ah', '#1a1e23'], ['ahh', COL.die], ['ahs', COL.sun], ['ahi', COL.ir], ['aha', COL.alb], ['ahr', COL.rad]])
    defs.append(svg('marker', { id: 'bx-' + id, viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 4, markerHeight: 4, orient: 'auto-start-reverse' }, svg('path', { d: 'M0,0 L10,5 L0,10 z', fill: c })));
  const gL = svg('g'), gN = svg('g'), gT = svg('g');
  root.append(gL, gN, gT);

  // ---------------------------------------------------------------- links: base line, resistor glyph, flow overlay, labels
  const links = [];
  function link(id, a, b, color, opts = {}) {
    const p0 = typeof a === 'object' ? a : N[a], p1 = typeof b === 'object' ? b : N[b];
    const dx = p1.x - p0.x, dy = p1.y - p0.y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const r0 = opts.r0 ?? R0, r1 = opts.r1 ?? R0;
    const x0 = p0.x + ux * r0, y0 = p0.y + uy * r0, x1 = p1.x - ux * r1, y1 = p1.y - uy * r1;
    const d = `M${x0},${y0} L${x1},${y1}`;
    const base = svg('path', { d, stroke: 'rgba(26,30,35,0.16)', 'stroke-width': 1.4, fill: 'none', 'stroke-dasharray': opts.radiative ? '6 5' : null });
    const flow = svg('path', { d, stroke: color, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'butt', 'stroke-dasharray': '10 12', opacity: 0.9 });
    const head = svg('path', { d: '', fill: color });
    gL.append(base, flow, head);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const off = opts.labelOff || [0, -14];
    const lw = txt(mx + off[0], my + off[1], '', { 'text-anchor': 'middle', class: 'mono', 'font-size': 12.5, 'font-weight': 650, fill: color });
    const lg = txt(mx + off[0], my + off[1] + (off[1] < 0 ? -15 : 15), opts.glabel || '', { 'text-anchor': 'middle', 'font-size': 10.5, class: 'dim' });
    gT.append(lw, lg);
    const o = { id, x0, y0, x1, y1, ux, uy, L: Math.hypot(x1 - x0, y1 - y0), flow, head, lw, lg, color, off: 0, w: 0, opts };
    links.push(o);
    return o;
  }
  // heat sources
  const srcGpu = { x: 120, y: 120 }, srcHost = { x: 330, y: 120 };
  const Lgpu = link('gpu', srcGpu, 1001, COL.die, { r0: 0, labelOff: [40, 0], glabel: '' });
  const Lhost = link('host', srcHost, 1010, COL.plate, { r0: 0, labelOff: [36, 0], glabel: '' });
  const Ljc = link('jc', 1001, 1010, COL.die, { glabel: '' });
  const Lcl = link('cl', 1010, 1100, COL.plate, { glabel: '' });
  const Lpcm = link('pcm', 1010, 1020, COL.pcm, { labelOff: [70, 0], glabel: '' });
  const Llr = link('lr', 1100, 2001, COL.loop, { labelOff: [0, -18], glabel: '' });
  const Lpar = link('par', 1100, 4001, COL.dim, { labelOff: [60, 0], glabel: '' });
  const Lrad = link('rad', 2001, 3001, COL.rad, { radiative: true, labelOff: [0, -14], glabel: '' });
  const Lir = link('ir', 3002, 2001, COL.ir, { labelOff: [-34, 6], glabel: '' });
  const Lalb = link('alb', 3003, 2001, COL.alb, { labelOff: [-30, 0], glabel: '' });
  const Lsol = link('sol', 3004, 2001, COL.sun, { labelOff: [36, 6], glabel: '' });
  gT.append(txt(120, 104, 'Q_gpu', { 'text-anchor': 'middle', 'font-size': 11, fill: COL.die }), txt(330, 104, 'Q_host + storage', { 'text-anchor': 'middle', 'font-size': 11, fill: COL.plate }));

  // the thermostatic switch glyph on the loop-radiator link
  const swx = 665, swy = 230;
  const swBlade = svg('line', { x1: swx - 22, y1: swy, x2: swx + 22, y2: swy, stroke: COL.acc, 'stroke-width': 2.4, 'stroke-linecap': 'round' });
  gN.append(svg('circle', { cx: swx - 22, cy: swy, r: 3.5, fill: COL.acc }), svg('circle', { cx: swx + 22, cy: swy, r: 3.5, fill: COL.acc }), swBlade);
  const swLab = txt(swx, swy + 44, '', { 'text-anchor': 'middle', 'font-size': 10.5, fill: COL.acc });
  const swLab2 = txt(swx, swy + 58, '', { 'text-anchor': 'middle', 'font-size': 10.5, class: 'dim' });
  gT.append(swLab, swLab2);

  // ---------------------------------------------------------------- nodes
  const nodes = {};
  for (const [id, n] of Object.entries(N)) {
    const g = svg('g', { transform: `translate(${n.x},${n.y})`, style: 'cursor: default' });
    const boundary = !n.key;
    const circ = svg('circle', { r: R0, fill: boundary ? 'rgba(78,121,167,0.08)' : '#e9edf1', stroke: boundary ? 'rgba(78,121,167,0.6)' : 'rgba(26,30,35,0.7)', 'stroke-width': 1.5 });
    g.append(circ);
    let level = null;
    if (id === '1020') {
      const cp = svg('clipPath', { id: 'bx-pcmclip' }, svg('circle', { r: R0 - 2 }));
      defs.append(cp);
      level = svg('rect', { x: -R0, y: R0, width: 2 * R0, height: 0, fill: 'rgba(201,113,138,0.5)', 'clip-path': 'url(#bx-pcmclip)' });
      g.append(level);
    }
    g.append(txt(0, -4, id, { 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: '#0a0f18' }), txt(0, 10, n.name, { 'text-anchor': 'middle', 'font-size': 8.5, fill: '#0a0f18', 'font-weight': 600 }));
    const tv = txt(0, R0 + 17, '', { 'text-anchor': 'middle', class: 'mono', 'font-size': 13, 'font-weight': 650 });
    const sub = txt(0, R0 + 31, '', { 'text-anchor': 'middle', 'font-size': 10.5, class: 'dim' });
    g.append(tv, sub);
    gN.append(g);
    nodes[id] = { g, circ, tv, sub, level, boundary };
    if (boundary) { g.querySelectorAll('text').forEach((t, i) => { if (i < 2) t.setAttribute('fill', '#2b4a6f'); }); }
  }

  // ---------------------------------------------------------------- balance table beside the drawing
  const tbl = el('table', { class: 'bx-table' });
  const note = el('div', { class: 'bx-faint', style: { marginTop: '6px' } });
  const side = el('div'), side2 = el('div');
  side.append(el('h3', {}, 'Node balance at the cursor: C dT/dt = in - out'), tbl);
  side2.append(el('h3', {}, 'Reading the drawing'), note, el('ul', { class: 'bx-list bx-small' },
    el('li', {}, 'Conductances G = 1/R are the lumped values of mission_sim.Thermal; all are assumed except the PCM tie, which is the reduced-order fit of the 2D enthalpy solver [C].'),
    el('li', {}, 'The PCM node is drawn filled to its melt fraction. It melts in sunlight above 54 C and freezes in eclipse, holding the plate up while the GPU idles.'),
    el('li', {}, 'The switch blade opens as the loop cools from 52 C to 40 C: the radiator is cut to 4 % of its conductance so the loop does not freeze the electronics in eclipse.'),
    el('li', {}, 'The radiator node exchanges with space (emission), Earth infrared, albedo and direct Sun on its faces; the absorbed terms come from the view-factor port for the chosen day and coating.')));

  let run = null;
  function widthOf(w) { return Math.max(1.2, Math.min(18, 1.2 + Math.abs(w) / 28)); }
  function setFlow(o, w, gtext) {
    o.w = w;
    const sw = widthOf(w);
    o.flow.setAttribute('stroke-width', sw.toFixed(2));
    o.flow.setAttribute('opacity', Math.abs(w) < 0.5 ? 0.15 : 0.9);
    o.lw.textContent = fmtN(Math.abs(w), Math.abs(w) < 10 ? 1 : 0) + ' W';
    if (gtext !== undefined) o.lg.textContent = gtext;
    // arrow head at the downstream end
    const fwd = w >= 0, hx = fwd ? o.x1 : o.x0, hy = fwd ? o.y1 : o.y0, ux = fwd ? o.ux : -o.ux, uy = fwd ? o.uy : -o.uy;
    const a = Math.max(7, sw * 1.25), b = Math.max(5, sw * 0.95);
    const bx = hx - ux * a, by = hy - uy * a;
    o.head.setAttribute('d', Math.abs(w) < 0.5 ? '' : `M${hx},${hy} L${bx - uy * b},${by + ux * b} L${bx + uy * b},${by - ux * b} z`);
  }
  function setStep(k) {
    if (!run) return;
    const { res, cas } = run, Rr = res.rec, t = cas.th, dsn = cas.design;
    k = Math.max(0, Math.min(res.nsteps - 1, k));
    const T = { Tj: Rr.Tj[k], Tc: Rr.Tc[k], Tp: Rr.Tp[k], Tl: Rr.Tl[k], Tr: Rr.Tr[k] };
    for (const [id, n] of Object.entries(N)) {
      const o = nodes[id];
      if (n.key) {
        const v = T[n.key];
        o.circ.setAttribute('fill', id === '1020' && t.pcm_kg <= 0 ? 'rgba(26,30,35,0.05)' : tColor(v));
        o.tv.textContent = id === '1020' && t.pcm_kg <= 0 ? 'no PCM' : fmtN(v, 1) + ' C';
        o.tv.setAttribute('fill', tColor(v));
      } else if (id === '4001') { o.tv.textContent = fmtN(t.t_bus, 0) + ' C'; o.sub.textContent = 'boundary [A]'; }
      else if (id === '3001') { o.tv.textContent = '0 K sink'; }
      else o.tv.textContent = '';
    }
    nodes['1001'].sub.textContent = `C ${t.c_j} J/K [A]`;
    nodes['1010'].sub.textContent = `C ${t.c_c} J/K [A]`;
    nodes['1100'].sub.textContent = `C ${t.c_l} J/K [A]`;
    nodes['2001'].sub.textContent = `C ${fmtN(res.C_r, 0)} J/K [C]`;
    if (t.pcm_kg > 0) {
      const f = Rr.f[k], h = 2 * R0 * f;
      nodes['1020'].level.setAttribute('y', R0 - h); nodes['1020'].level.setAttribute('height', h);
      nodes['1020'].sub.textContent = `${fmtN(t.pcm_kg, 1)} kg, melt ${fmtN(100 * f, 0)} %`;
    } else { nodes['1020'].level.setAttribute('height', 0); nodes['1020'].sub.textContent = 'node removed'; }
    setFlow(Lgpu, Rr.P_die[k]);
    setFlow(Lhost, Rr.P_oth[k]);
    setFlow(Ljc, Rr.q_jc[k], `G ${fmtN(1 / t.r_jc, 1)} W/K [A]`);
    setFlow(Lcl, Rr.q_cl[k], `G ${fmtN(1 / t.r_cl, 1)} W/K [A]`);
    setFlow(Lpcm, t.pcm_kg > 0 ? Rr.qp[k] : 0, t.pcm_kg > 0 ? `G = 1/R(f) = ${fmtN(Rr.g_pcm[k], 0)} W/K [C]` : 'no PCM');
    setFlow(Llr, Rr.q_lr[k], `G ${t.g_lr} x s = ${fmtN(t.g_lr * Rr.sw[k], 1)} W/K [A]`);
    setFlow(Lpar, Rr.q_par[k], `G ${t.parasitic_w_k} W/K [A]`);
    setFlow(Lrad, Rr.emitted[k], `${dsn.radiator_faces} x eps sigma A T^4`);
    nodes['3001'].sub.textContent = `${fmtN(dsn.radiator_area_m2, 2)} m2, eps ${fmtN(dsn.radiator_eps, 2)}`;
    setFlow(Lir, Rr.q_ir[k]); setFlow(Lalb, Rr.q_alb[k]); setFlow(Lsol, Rr.q_sol[k]);
    // switch blade angle: closed (horizontal) when s = 1, open 40 deg when s = sw_min
    const s = Rr.sw[k], ang = t.switch ? (1 - (s - t.sw_min) / (1 - t.sw_min)) * 40 : 0;
    const a = -ang * Math.PI / 180;
    swBlade.setAttribute('x2', swx - 22 + 44 * Math.cos(a)); swBlade.setAttribute('y2', swy + 44 * Math.sin(a));
    swLab.textContent = t.switch ? `switch s = ${fmtN(s, 2)}` : 'switch off (s = 1)';
    swLab2.textContent = t.switch ? `40 to 52 C on the loop node [A]` : 'fixed radiator';
    // balance table
    const dt = cas.dt;
    const rows = [
      ['1001 die', Rr.Tj[k], t.c_j, Rr.P_die[k], Rr.q_jc[k]],
      ['1010 cold plate', Rr.Tc[k], t.c_c, Rr.q_jc[k] + Rr.P_oth[k], Rr.q_cl[k] + Rr.qp[k]],
      ['1020 PCM (enthalpy)', Rr.Tp[k], null, Rr.qp[k], 0],
      ['1100 loop', Rr.Tl[k], t.c_l, Rr.q_cl[k], Rr.q_lr[k] + Rr.q_par[k]],
      ['2001 radiator', Rr.Tr[k], res.C_r, Rr.q_lr[k] + Rr.absorbed[k], Rr.emitted[k]],
    ];
    tbl.replaceChildren(el('thead', {}, el('tr', {}, ['node', 'T (C)', 'in (W)', 'out (W)', 'stored (W)', 'dT/dt (K/min)'].map((h) => el('th', {}, h)))),
      el('tbody', {}, rows.filter((r) => !(r[0].startsWith('1020') && t.pcm_kg <= 0)).map(([n, Tn, C, qin, qout]) => {
        const st = qin - qout;
        return el('tr', {}, el('td', {}, n), el('td', { class: 'num' }, fmtN(Tn, 1)), el('td', { class: 'num' }, fmtN(qin, 1)), el('td', { class: 'num' }, fmtN(qout, 1)),
          el('td', { class: 'num', style: { color: st > 0.5 ? COL.die : st < -0.5 ? COL.acc : '' } }, fmtN(st, 1)), el('td', { class: 'num' }, C ? fmtN(st / C * 60, 2) : 'latent'));
      })));
    const tot = Rr.P_die[k] + Rr.P_oth[k];
    note.replaceChildren(`t = ${fmtN(Rr.t[k] / 60, 1)} min, ${Rr.shadow[k] ? 'in eclipse' : 'sunlit'}. Heat in ${fmtN(tot, 0)} W electrical; radiator absorbs ${fmtN(Rr.absorbed[k], 0)} W and emits ${fmtN(Rr.emitted[k], 0)} W; ${fmtN(Rr.q_par[k], 1)} W leaks to the bus. `,
      'Flows are evaluated at the end of the implicit step from the converged temperatures, so each row closes to the stored term exactly ', tag('C'), '. ',
      `Arrow width is proportional to watts (1 px per 28 W). G_lr is the least certain number here: the CalculiX panel alone gives 236 W/K (see the honesty panel).`);
  }
  function update(r) { run = r; }
  // animate: dash offsets move along the flow direction at a speed proportional to the watts
  function tick(dt) {
    for (const o of links) {
      if (Math.abs(o.w) < 0.5) continue;
      const v = Math.sign(o.w) * Math.min(160, 18 + Math.abs(o.w) * 0.22);
      o.off = (o.off - v * dt) % 220;
      o.flow.setAttribute('stroke-dashoffset', o.off.toFixed(1));
    }
  }
  return { el: wrap, side, side2, update, setStep, tick };
}
