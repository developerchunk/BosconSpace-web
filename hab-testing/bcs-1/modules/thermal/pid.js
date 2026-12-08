// BCS1-T-002 made live: the pumped single-phase loop with the thermostatic three-way valve TCV-101. The valve position (radiator
// fraction) is the simulator's switch fraction s(T_loop); flow in each branch is animated at a speed proportional to its mass flow.
// The lumped simulator has one loop temperature and models the valve as G_lr x s; the flow split drawn here is that same s applied
// to the design mass flow, which is design intent [A], not a hydraulic simulation. No em dash anywhere (project rule).
import { svg, txt, tColor, COL, fmtN } from './common.js';

export function createPid(host, ctx, ref) {
  const { el, tag } = ctx.ui;
  const P = ref.pid, d0 = ref.design_used;
  const Qd = d0.gpu_cap_w + d0.host_w + d0.storage_net_w;
  const mdot = Qd / (P.cp_J_kgK * P.dT_K);                       // kg/s at the design point [C]
  const qv = mdot / P.rho_kg_m3, hyd = qv * P.dp_total_Pa;
  const wrap = el('div', { class: 'bx-svgwrap' });
  const root = svg('svg', { viewBox: '0 0 1040 470', class: 'bx-svg', role: 'img', 'aria-label': 'Coolant loop T-002, live' });
  wrap.append(root);
  host.append(wrap);
  const gP = svg('g'), gF = svg('g'), gS = svg('g'), gT = svg('g');
  root.append(gP, gF, gS, gT);
  const pipes = [];
  function pipe(pts, share, label) {
    const d = 'M' + pts.map((p) => p.join(',')).join(' L');
    gP.append(svg('path', { d, stroke: 'rgba(26,30,35,0.55)', 'stroke-width': 5, fill: 'none', 'stroke-linejoin': 'round' }));
    const f = svg('path', { d, stroke: '#1a1e23', 'stroke-width': 2.6, fill: 'none', 'stroke-dasharray': '7 9', 'stroke-linejoin': 'round' });
    gF.append(f);
    const o = { f, share, off: 0, rate: 0, label };
    pipes.push(o);
    return o;
  }
  // pumps and suction header
  pipe([[40, 400], [40, 150], [92, 150]], 'main');
  pipe([[128, 150], [250, 150], [250, 80], [300, 80]], 'main');
  gP.append(svg('path', { d: 'M40,230 L92,230 M128,230 L250,230 L250,150', stroke: 'rgba(26,30,35,0.25)', 'stroke-width': 4, fill: 'none' }));
  // filter, flow meter, split to the two cold plates
  pipe([[330, 80], [430, 80]], 'main');
  const b1 = pipe([[430, 80], [470, 80]], 'cp1'); pipe([[610, 80], [660, 80], [660, 125]], 'cp1');
  const b2 = pipe([[430, 80], [430, 170], [470, 170]], 'cp2'); pipe([[610, 170], [660, 170], [660, 125]], 'cp2');
  pipe([[660, 125], [700, 125]], 'main');
  // TCV-101 to the radiator and the bypass
  pipe([[740, 125], [800, 125], [800, 128]], 'rad');
  const tubes = [];
  for (let i = 0; i < 8; i++) { const x = 820 + i * 22; tubes.push(pipe([[x, 130], [x, 330]], 'tube')); }
  pipe([[984, 330], [1010, 330], [1010, 400]], 'rad');
  pipe([[720, 145], [720, 400]], 'byp');
  pipe([[1010, 400], [720, 400]], 'rad');
  pipe([[720, 400], [40, 400]], 'main');
  // headers of the radiator
  gS.append(svg('rect', { x: 790, y: 100, width: 210, height: 260, rx: 6, fill: 'rgba(61,154,144,0.06)', stroke: 'rgba(26,30,35,0.55)', 'stroke-width': 1.5 }));
  const radFill = svg('rect', { x: 791, y: 101, width: 208, height: 258, rx: 6, fill: 'rgba(61,154,144,0.1)' });
  gS.append(radFill);
  gS.append(svg('path', { d: 'M800,128 L984,128 M800,332 L984,332', stroke: 'rgba(26,30,35,0.6)', 'stroke-width': 4 }));
  gT.append(txt(895, 92, 'E-201 RADIATOR PANEL', { 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700 }));
  const radT = txt(895, 352, '', { 'text-anchor': 'middle', class: 'mono', 'font-size': 12, 'font-weight': 650 });
  gT.append(radT);
  // pumps
  function pump(x, y, lab, run) {
    const g = svg('g', { transform: `translate(${x},${y})` });
    g.append(svg('circle', { r: 18, fill: run ? 'rgba(78,121,167,0.12)' : 'rgba(26,30,35,0.03)', stroke: run ? COL.acc : 'rgba(26,30,35,0.32)', 'stroke-width': 1.6 }));
    const imp = svg('path', { d: 'M-9,-10 L12,0 L-9,10 z', fill: run ? COL.acc : 'rgba(26,30,35,0.25)' });
    g.append(imp);
    gS.append(g);
    gT.append(txt(x, y + 34, lab, { 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }), txt(x, y + 47, run ? 'gear pump, running' : 'cold spare', { 'text-anchor': 'middle', 'font-size': 9.5, class: 'dim' }));
    return imp;
  }
  const impA = pump(110, 150, 'P-101A', true);
  pump(110, 230, 'P-101B', false);
  // filter, flow meter, valves, accumulator
  gS.append(svg('rect', { x: 300, y: 70, width: 30, height: 20, fill: 'rgba(26,30,35,0.05)', stroke: '#4a535e' }));
  gT.append(txt(315, 60, 'F-101', { 'text-anchor': 'middle', 'font-size': 10 }));
  gT.append(txt(380, 50, 'FT', { 'text-anchor': 'middle', 'font-size': 9.5, class: 'dim' }));
  // check valves CV-101A and CV-101B on the pump discharges
  for (const [y, run] of [[150, true], [230, false]]) {
    gS.append(svg('circle', { cx: 175, cy: y, r: 8, fill: '#ffffff', stroke: run ? '#4a535e' : 'rgba(26,30,35,0.32)' }), svg('path', { d: `M171,${y - 5} L180,${y} L171,${y + 5} z`, fill: run ? '#4a535e' : 'rgba(26,30,35,0.32)' }));
    gT.append(txt(175, y - 13, y === 150 ? 'CV-101A' : 'CV-101B', { 'text-anchor': 'middle', 'font-size': 8.5, class: 'dim' }));
  }
  gS.append(svg('circle', { cx: 380, cy: 58, r: 11, fill: 'none', stroke: 'rgba(26,30,35,0.4)' }), svg('line', { x1: 380, y1: 69, x2: 380, y2: 80, stroke: 'rgba(26,30,35,0.4)' }));
  gS.append(svg('rect', { x: 20, y: 300, width: 40, height: 50, rx: 5, fill: 'rgba(26,30,35,0.04)', stroke: 'rgba(26,30,35,0.4)' }));
  gT.append(txt(40, 290, 'A-101', { 'text-anchor': 'middle', 'font-size': 10 }), txt(40, 330, 'bellows', { 'text-anchor': 'middle', 'font-size': 8.5, class: 'dim' }));
  // cold plates
  function hx(x, y, lab, sub) {
    const r = svg('rect', { x, y: y - 18, width: 140, height: 36, rx: 4, fill: 'rgba(209,75,84,0.07)', stroke: 'rgba(26,30,35,0.6)', 'stroke-width': 1.4 });
    gS.append(r);
    for (let i = 0; i < 5; i++) gS.append(svg('line', { x1: x + 10, x2: x + 130, y1: y - 12 + i * 6, y2: y - 12 + i * 6, stroke: 'rgba(26,30,35,0.16)' }));
    gT.append(txt(x + 70, y - 25, lab, { 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }));
    const q = txt(x + 70, y + 32, sub, { 'text-anchor': 'middle', class: 'mono', 'font-size': 11.5, 'font-weight': 650 });
    gT.append(q);
    return { r, q };
  }
  const E101 = hx(470, 80, 'E-101 cold plate, H100 NVL', '');
  const E102 = hx(470, 170, 'E-102 cold plate, host and NVMe', '');
  // TCV-101 three-way valve: bowtie plus a branch triangle; the radiator half is filled by s
  const vg = svg('g', { transform: 'translate(720,125)' });
  const triIn = svg('path', { d: 'M-20,-12 L0,0 L-20,12 z', fill: 'rgba(26,30,35,0.14)', stroke: '#4a535e' });
  const triRad = svg('path', { d: 'M20,-12 L0,0 L20,12 z', fill: COL.acc, stroke: '#4a535e' });
  const triByp = svg('path', { d: 'M-12,20 L0,0 L12,20 z', fill: COL.acc, stroke: '#4a535e' });
  vg.append(triIn, triRad, triByp, svg('line', { x1: 0, y1: 0, x2: 0, y2: -26, stroke: '#4a535e' }), svg('rect', { x: -9, y: -40, width: 18, height: 14, rx: 3, fill: 'rgba(26,30,35,0.05)', stroke: '#4a535e' }));
  gS.append(vg);
  gT.append(txt(720, 72, 'TCV-101', { 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700 }), txt(720, 60, 'wax-element 3-way valve', { 'text-anchor': 'middle', 'font-size': 9.5, class: 'dim' }));
  const vRad = txt(752, 104, '', { 'text-anchor': 'middle', class: 'mono', 'font-size': 11, fill: COL.acc });
  const vByp = txt(684, 300, '', { 'text-anchor': 'end', class: 'mono', 'font-size': 11, fill: COL.acc });
  gT.append(vRad, vByp, txt(684, 284, 'BYPASS', { 'text-anchor': 'end', 'font-size': 10, class: 'dim' }));
  // instrument bubbles with the simulator's two loop-side temperatures
  function bubble(x, y, a, b) {
    gS.append(svg('circle', { cx: x, cy: y, r: 15, fill: '#ffffff', stroke: 'rgba(26,30,35,0.6)' }));
    gT.append(txt(x, y - 1, a, { 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 700 }), txt(x, y + 9, b, { 'text-anchor': 'middle', 'font-size': 8 }));
  }
  bubble(560, 420, 'TT', '105'); bubble(960, 380, 'TT', '104');
  gS.append(svg('line', { x1: 560, y1: 405, x2: 560, y2: 400, stroke: '#6b7480' }));
  const ttLoop = txt(582, 446, '', { class: 'mono', 'font-size': 11.5, 'font-weight': 650 });
  const ttRad = txt(960, 410, '', { 'text-anchor': 'middle', class: 'mono', 'font-size': 11, 'font-weight': 650 });
  gT.append(ttLoop, ttRad);
  const flowLab = txt(380, 28, '', { 'text-anchor': 'middle', class: 'mono', 'font-size': 11 });
  gT.append(flowLab);

  // side read-out
  const side = el('div'), side2 = el('div');
  const box = el('div'), box2 = el('div');
  side.append(el('h3', {}, 'Loop at the cursor'), box);
  side2.append(el('h3', {}, 'What the drawing is, and is not'), box2);

  let run = null;
  function update(r) { run = r; }
  function setStep(k) {
    if (!run) return;
    const { res, cas } = run, R = res.rec, t = cas.th;
    k = Math.max(0, Math.min(res.nsteps - 1, k));
    const s = R.sw[k], Tl = R.Tl[k], Tr = R.Tr[k];
    const rate = { main: mdot, cp1: mdot * P.cold_plate_split[0], cp2: mdot * P.cold_plate_split[1], rad: mdot * s, tube: mdot * s / P.n_tubes, byp: mdot * (1 - s) };
    for (const p of pipes) { p.rate = rate[p.share] || 0; p.f.setAttribute('stroke', tColor(Tl)); p.f.setAttribute('opacity', p.rate < 1e-4 ? 0.12 : 0.95); }
    for (const tb of tubes) tb.f.setAttribute('stroke', tColor(Tr));
    radFill.setAttribute('fill', tColor(Tr, 0.22));
    triRad.setAttribute('fill-opacity', (0.15 + 0.85 * s).toFixed(2));
    triByp.setAttribute('fill-opacity', (0.15 + 0.85 * (1 - s)).toFixed(2));
    vRad.textContent = `radiator ${fmtN(100 * s, 0)} %`;
    vByp.textContent = `${fmtN(100 * (1 - s), 0)} %`;
    radT.textContent = `node 2001: ${fmtN(Tr, 1)} C`;
    radT.setAttribute('fill', tColor(Tr));
    ttLoop.textContent = `node 1100 loop ${fmtN(Tl, 1)} C`;
    ttLoop.setAttribute('fill', tColor(Tl));
    ttRad.textContent = `${fmtN(Tr, 1)} C`;
    E101.q.textContent = `Q ${fmtN(R.P_die[k], 0)} W`;
    E102.q.textContent = `Q ${fmtN(R.P_oth[k], 0)} W`;
    E101.r.setAttribute('fill', tColor(R.Tc[k], 0.25));
    flowLab.textContent = `${fmtN(mdot * 1000, 1)} g/s, ${fmtN(qv * 6e4, 2)} L/min (design)`;
    const rise = (R.P_die[k] + R.P_oth[k]) / (mdot * P.cp_J_kgK);
    box.replaceChildren(el('table', { class: 'bx-table' }, el('tbody', {},
      [['valve, radiator fraction s(T_loop)', t.switch ? fmtN(100 * s, 1) + ' %' : '100 % (switch off)', 'C'],
        ['radiator branch flow', fmtN(1000 * mdot * s, 1) + ' g/s', 'C'], ['bypass flow', fmtN(1000 * mdot * (1 - s), 1) + ' g/s', 'C'],
        ['heat to the radiator, q_lr', fmtN(R.q_lr[k], 0) + ' W', 'C'], ['loop node 1100', fmtN(Tl, 1) + ' C', 'C'], ['radiator node 2001', fmtN(Tr, 1) + ' C', 'C'],
        ['fluid rise across the cold plates at design flow', fmtN(rise, 1) + ' K', 'C'], ['design loop delta-T', fmtN(P.dT_K, 0) + ' K', 'A'],
        ['design mass flow, Q / (cp dT)', `${fmtN(mdot * 1000, 1)} g/s at ${fmtN(Qd, 0)} W`, 'C'], ['hydraulic power, total dP ' + fmtN(P.dp_total_Pa / 1000, 0) + ' kPa', fmtN(hyd, 2) + ' W', 'C'],
        ['pump electrical budget', fmtN(P.pump_budget_W, 0) + ' W', 'A']].map(([a, b, tg]) => el('tr', {}, el('td', {}, a), el('td', { class: 'num' }, b, ' ', tag(tg)))))));
    box2.replaceChildren(el('div', { class: 'bx-note' }, 'The simulator has one loop node and scales the loop-to-radiator conductance by s; it does not model the valve hydraulics, the fluid temperature along the pipes or the pumps. The rise across the cold plates is a hand calculation at the design flow, not a simulated value. Fluid: Galden HT55 class, cp 960 J/kg/K, 1680 kg/m3, from memory ', tag('A'), '.'));
  }
  let ang = 0;
  function tick(dt) {
    for (const p of pipes) {
      if (p.rate < 1e-4) continue;
      const v = Math.min(140, 6 + p.rate * 1000 * 1.6);
      p.off = (p.off - v * dt) % 160;
      p.f.setAttribute('stroke-dashoffset', p.off.toFixed(1));
    }
    ang = (ang + 240 * dt) % 360;
    impA.setAttribute('transform', `rotate(${ang.toFixed(1)})`);
  }
  return { el: wrap, side, side2, update, setStep, tick, mdot };
}
