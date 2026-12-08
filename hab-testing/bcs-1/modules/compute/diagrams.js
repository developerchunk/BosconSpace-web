// BCS1-D-001 made live: (A) the data path from ground to GPU and back, (B) the thermal-aware power-cap loop with its equations
// evaluated at the cursor, (C) the GPU power state machine with transitions T1 to T7 highlighted from the simulator run.
// No em dash anywhere (project rule).
import { svg, txt, COL, STATE_COL, fmtN, tColor } from '../thermal/common.js';
import { STATES } from '../thermal/sim.js';

function box(g, x, y, w, h, title, fill, stroke = 'rgba(26,30,35,0.55)') {
  const r = svg('rect', { x, y, width: w, height: h, rx: 8, fill, stroke, 'stroke-width': 1.4 });
  g.append(r, txt(x + 10, y + 19, title, { 'font-size': 12.5, 'font-weight': 700 }));
  g.append(svg('line', { x1: x, x2: x + w, y1: y + 27, y2: y + 27, stroke: 'rgba(26,30,35,0.14)' }));
  return r;
}

// ==================================================================== (A) data path
export function createDataPath(host, ctx, ref) {
  const { el } = ctx.ui;
  // ground contacts of the current orbit (bundle comms.current_passes, Orekit at the design's altitude and LTAN); else the v0.3 contact study
  const C = ctx.data.comms, CP = C.current_passes, st = CP ? CP.stations : C.contacts.stations, L = ref.docs.links, card = ref.docs.gpu_card, d0 = ref.design_used;
  const root = svg('svg', { viewBox: '0 0 1080 330', class: 'bx-svg', role: 'img', 'aria-label': 'Data path D-001 A, live' });
  host.append(el('div', { class: 'bx-svgwrap' }, root));
  const gB = svg('g'), gL = svg('g'), gP = svg('g'), gT = svg('g');
  root.append(gB, gL, gP, gT);
  box(gB, 10, 30, 180, 190, 'GROUND', 'rgba(90,154,72,0.06)');
  Object.entries(st).forEach(([n, v], i) => {
    gT.append(txt(20, 66 + i * 44, n.split(' (')[0], { 'font-size': 11.5, 'font-weight': 600 }),
      txt(20, 81 + i * 44, `${fmtN(v.passes_per_day, 0)} passes, ${fmtN(v.contact_min_per_day, 0)} min/day [C]`, { 'font-size': 10.5, class: 'dim' }));
  });
  gT.append(txt(20, 206, CP ? `${CP.days} days, ${CP.min_elevation_deg} deg mask, ${CP.h_km} km` : `${C.contacts.days} days, ${C.contacts.min_elevation_deg} deg mask`, { 'font-size': 9.5, class: 'faint' }));
  box(gB, 230, 30, 130, 190, 'COMMS', 'rgba(90,154,72,0.06)');
  L.bands.forEach(([b, f], i) => gT.append(txt(242, 62 + i * 18, `${b} ${f} GHz`, { 'font-size': 11 })));
  gT.append(txt(242, 130, 'modem + Ethernet', { 'font-size': 11 }), txt(242, 146, 'bridge [A]', { 'font-size': 11 }));
  box(gB, 410, 30, 270, 280, `HOST SoC   ${d0.host_w} W [${L.host_w_tag}]`, 'rgba(26,30,35,0.03)');
  const layers = ref.docs.host_layers.map(([t, tg], i) => {
    const r = svg('rect', { x: 422, y: 70 + i * 52, width: 246, height: 42, rx: 5, fill: 'rgba(26,30,35,0.03)', stroke: 'rgba(26,30,35,0.3)' });
    gB.append(r);
    const [a, b] = t.includes(': ') ? t.split(': ') : [t, ''];
    gT.append(txt(432, b ? 87 + i * 52 : 95 + i * 52, b ? a + ':' : `${a} [${tg}]`, { 'font-size': 10.5, 'font-weight': 600 }));
    if (b) gT.append(txt(432, 102 + i * 52, `${b} [${tg}]`, { 'font-size': 10, class: 'dim' }));
    return r;
  });
  box(gB, 790, 30, 280, 190, `${card.name}   cap ${d0.gpu_cap_w} W`, 'rgba(209,75,84,0.05)');
  card.lines.forEach(([t, tg], i) => gT.append(txt(800, 62 + i * 18, `${t} [${tg}]`, { 'font-size': 10 })));
  const gpuLive = txt(800, 162, '', { class: 'mono', 'font-size': 12, 'font-weight': 650 });
  const gpuLive2 = txt(800, 182, '', { class: 'mono', 'font-size': 11 });
  const gpuLive3 = txt(800, 202, '', { class: 'mono', 'font-size': 11 });
  gT.append(gpuLive, gpuLive2, gpuLive3);
  box(gB, 790, 250, 280, 60, 'NVMe SSD', 'rgba(26,30,35,0.03)');
  gT.append(txt(800, 296, 'weights, checkpoints, prompt queue, logs [A]', { 'font-size': 10.5 }));
  // links
  const links = [];
  function link(x0, x1, y, color, lab, sub, dashed) {
    gL.append(svg('line', { x1: x0, x2: x1, y1: y, y2: y, stroke: color, 'stroke-width': 1.6, 'stroke-dasharray': dashed ? '6 5' : null }));
    gT.append(txt((x0 + x1) / 2, y - 8, lab, { 'text-anchor': 'middle', 'font-size': 10.5, fill: color }));
    if (sub) gT.append(txt((x0 + x1) / 2, y + 18, sub, { 'text-anchor': 'middle', 'font-size': 9, fill: color }));
    const o = { x0, x1, y, color, pk: [], rate: 0, acc: 0, dir: 1 };
    links.push(o);
    return o;
  }
  const lRF = link(190, 230, 120, COL.ok, 'RF', 'passes', true);
  const lEth = link(360, 410, 120, COL.acc, L.host_eth[0], '');
  const lPCIe = link(680, 790, 120, COL.acc, L.pcie[0], `${L.pcie[1]} [${L.pcie[2]}]`);
  const lNV = link(680, 790, 280, COL.acc, L.nvme[0], '');
  const legend = txt(10, 322, 'Packets: prompts in (blue) and tokens out (violet); their rate follows the simulated token rate at the cursor. The radio link carries traffic only during passes; between passes prompts and results wait on the NVMe queue.', { 'font-size': 10, class: 'faint' });
  gT.append(legend);
  let tokRate = 0, Tj = 0;
  function setStep(run, k) {
    const R = run.res.rec;
    tokRate = R.tok[k]; Tj = R.Tj[k];
    gpuLive.textContent = `now: ${fmtN(R.p_gpu[k], 0)} W, Tj ${fmtN(Tj, 1)} C [C]`;
    gpuLive.setAttribute('fill', tColor(Tj));
    gpuLive2.textContent = `${fmtN(tokRate, 0)} tokens/s, state ${STATES[R.state[k]]}`;
    gpuLive3.textContent = `NVML poll 1 Hz [A]: T, P, clocks, ECC`;
    const busy = tokRate > 0 ? 1 : 0;
    layers.forEach((r, i) => r.setAttribute('stroke', busy && i < 3 ? COL.acc : 'rgba(26,30,35,0.3)'));
  }
  function tick(dt) {
    for (const o of links) {
      const r = o === lRF ? 0.6 : o === lNV ? (tokRate > 0 ? 0.8 : 0.1) : tokRate / 4000;
      o.acc += dt * r * 3;
      while (o.acc > 1) {
        o.acc -= 1;
        const out = Math.random() < 0.5;
        const c = svg('circle', { r: 3, fill: out ? COL.violet : COL.acc, cy: o.y + (out ? 4 : -4) });
        gP.append(c);
        o.pk.push({ c, p: 0, out });
      }
      o.pk = o.pk.filter((p) => {
        p.p += dt * 1.4;
        if (p.p >= 1) { p.c.remove(); return false; }
        const x = p.out ? o.x1 - (o.x1 - o.x0) * p.p : o.x0 + (o.x1 - o.x0) * p.p;
        p.c.setAttribute('cx', x.toFixed(1));
        return true;
      });
    }
  }
  return { setStep, tick };
}

// ==================================================================== (B) control loop
export function createLoop(host, ctx, ref) {
  const { el, tag } = ctx.ui;
  const root = svg('svg', { viewBox: '0 0 1080 200', class: 'bx-svg', role: 'img', 'aria-label': 'Thermal-aware power-cap loop D-001 B' });
  host.append(el('div', { class: 'bx-svgwrap' }, root));
  const gB = svg('g'), gT = svg('g');
  root.append(gB, gT);
  const B = [['OBC', 'thermal-aware controller [C]', 20, 'rgba(78,121,167,0.12)'], ['HOST agent', 'NVML set power limit', 290, 'rgba(26,30,35,0.04)'], ['H100', 'P = cap_eff', 560, 'rgba(209,75,84,0.07)'], ['THERMAL PLANT', 'die, plate, PCM, loop, radiator', 800, 'rgba(255,181,71,0.09)']];
  const vals = [];
  for (const [t, s, x, f] of B) {
    box(gB, x, 20, 220, 110, t, f);
    gT.append(txt(x + 10, 50, s, { 'font-size': 10.5, class: 'dim' }));
    const v = txt(x + 10, 80, '', { class: 'mono', 'font-size': 13, 'font-weight': 650 });
    const v2 = txt(x + 10, 102, '', { class: 'mono', 'font-size': 11 });
    const v3 = txt(x + 10, 120, '', { class: 'mono', 'font-size': 11 });
    gT.append(v, v2, v3);
    vals.push([v, v2, v3]);
  }
  for (const [x0, x1, lab, c] of [[240, 290, 'cap', COL.acc], [510, 560, 'limit', COL.acc], [780, 800, 'P_die', COL.die]]) {
    gB.append(svg('line', { x1: x0, x2: x1, y1: 75, y2: 75, stroke: c, 'stroke-width': 2 }), svg('path', { d: `M${x1},75 l-7,-4 l0,8 z`, fill: c }));
    gT.append(txt((x0 + x1) / 2, 68, lab, { 'text-anchor': 'middle', 'font-size': 10, fill: c }));
  }
  gB.append(svg('path', { d: 'M910,130 L910,165 L130,165 L130,130', stroke: COL.acc, fill: 'none', 'stroke-width': 1.5 }), svg('path', { d: 'M130,130 l-4,8 l8,0 z', fill: COL.acc }),
    svg('path', { d: 'M400,165 L400,130', stroke: COL.acc, 'stroke-width': 1.2 }));
  gT.append(txt(520, 185, 'T_j, P_gpu, ECC from NVML, 1 Hz [A]; SoC, array power and shadow flag from the PCDU', { 'text-anchor': 'middle', 'font-size': 10.5, fill: COL.acc }));
  const eq = el('div', { class: 'bx-eq' });
  host.append(eq);
  function setStep(run, k) {
    const { res, cas } = run, R = res.rec, d = cas.design, t = cas.th;
    const eta = d.pcdu_eff, base = d.host_w + d.storage_net_w + d.bus_w;
    const gen = R.gen[k], sh = R.shadow[k] > 0.5, Tjp = k > 0 ? R.Tj[k - 1] : 60;
    const ctl = cas.controller;
    vals[0][0].textContent = `cap ${fmtN(R.cap[k], 0)} W`;
    vals[0][1].textContent = ctl === 'naive' ? 'naive: always cap_max' : sh && !cas.compute_in_eclipse ? 'eclipse: idle' : `cap_avail ${Number.isFinite(R.cap_pow[k]) ? fmtN(R.cap_pow[k], 0) : 'n/a'} W`;
    vals[0][2].textContent = ctl === 'thermal-aware' && Number.isFinite(R.cap_th[k]) ? `cap_th ${fmtN(R.cap_th[k], 0)} W` : ctl;
    vals[1][0].textContent = `limit ${fmtN(R.cap[k], 0)} W`;
    vals[1][1].textContent = `state ${STATES[R.state[k]]}`;
    vals[2][0].textContent = `${fmtN(R.p_gpu[k], 0)} W`;
    vals[2][1].textContent = R.throttled[k] ? `hardware throttle above ${t.t_throttle} C` : 'no throttle';
    vals[2][2].textContent = `${fmtN(R.tok[k], 0)} tokens/s`;
    vals[3][0].textContent = `Tj ${fmtN(R.Tj[k], 1)} C`;
    vals[3][1].textContent = `loop ${fmtN(R.Tl[k], 1)} C, radiator ${fmtN(R.Tr[k], 1)} C`;
    vals[3][2].textContent = `PCM melt ${fmtN(100 * R.f[k], 0)} %`;
    vals[3][0].setAttribute('fill', tColor(R.Tj[k]));
    const rech = sh || R.soc[Math.max(0, k - 1)] >= 0.999 ? 0 : Math.min(0.35 * res.battery_wh * 0.95, 120);
    const S = (c, s) => `<span class="${c}">${s}</span>`;
    const lines = [];
    lines.push(`${S('k', 'power  ')} cap_avail = min( cap_max ${S('c', d.gpu_cap_w)}, eta ${S('c', eta)} x P_gen ${S('w', fmtN(gen, 0))} - P_base ${S('c', base)} - P_recharge ${S('w', fmtN(rech, 0))} ) = ${S('w', sh ? (cas.compute_in_eclipse ? d.gpu_cap_w + ' (battery carries it)' : 'eclipse, GPU idle ' + d.gpu_idle_w) : fmtN(Math.min(d.gpu_cap_w, eta * gen - base - rech), 0))} W`);
    if (ctl === 'thermal-aware') {
      lines.push(`${S('k', 'thermal')} cap_th = cap(k-1) + 4 W/K x (80 C - Tj ${S('h', fmtN(Tjp, 1))} C) = ${S('w', Number.isFinite(R.cap_th[k]) ? fmtN(R.cap_th[k], 0) : 'n/a')} W`);
      lines.push(`${S('k', 'choose ')} cap = min(cap_avail, max(cap_th, 199)) = ${S('w', fmtN(R.cap[k], 0))} W; below ${d.gpu_cap_min_w} W the GPU is held at idle ${d.gpu_idle_w} W`);
    }
    else lines.push(`${S('k', 'thermal')} ${ctl === 'naive' ? 'naive controller: no thermal term, cap = cap_max' : 'power-follow controller: no thermal term'}`);
    lines.push(`${S('k', 'card   ')} ${R.throttled[k] ? `Tj ${S('h', fmtN(Tjp, 1))} C above ${t.t_throttle} C: cap_eff = cap - ${t.k_throttle} W/K x (Tj - ${t.t_throttle}) = ${S('w', fmtN(R.p_gpu[k], 0))} W` : `Tj ${S('h', fmtN(Tjp, 1))} C, below ${t.t_throttle} C: cap_eff = cap`};  shutdown above ${t.t_shutdown} C; brownout cut below 5 % SoC (SoC ${S('c', fmtN(100 * R.soc[k], 1))} %)`);
    eq.innerHTML = lines.join('<br>') + `<br><span class="k">[C] as coded in mission_sim.py. Simulated only, never run on hardware. Tj in the equations is the value at the start of the step.</span>`;
  }
  return { setStep };
}

// ==================================================================== (C) power states
const POS = { OFF: [20, 60, 150, 80], RESTART: [250, 60, 150, 80], RUN: [490, 60, 230, 80], THROTTLE: [250, 215, 150, 80], IDLE: [490, 215, 230, 80] };
export const TRANS = { '0>1': 'T1', '1>2': 'T2', '1>4': 'T2', '1>3': 'T2', '2>4': 'T3', '4>2': 'T4', '2>3': 'T5', '3>2': 'T6', '2>0': 'T7', '3>0': 'T7', '4>0': 'T7*', '3>4': 'T6*', '4>3': 'T5*' };
export function createStates(host, ctx, ref) {
  const { el } = ctx.ui;
  const root = svg('svg', { viewBox: '0 0 740 310', class: 'bx-svg', role: 'img', 'aria-label': 'GPU power states D-001 C, live' });
  host.append(el('div', { class: 'bx-svgwrap' }, root));
  const gA = svg('g'), gB = svg('g'), gT = svg('g');
  root.append(gA, gB, gT);
  const subs = { OFF: '0 W', RESTART: 'idle 73 W, 120 s', RUN: 'cap 200 to 400 W', THROTTLE: 'cap - 40 W/K x (Tj - 85)', IDLE: 'eclipse or no power: 73 W' };
  const R = {};
  STATES.forEach((s, i) => {
    const [x, y, w, h] = POS[s];
    const r = svg('rect', { x, y, width: w, height: h, rx: 9, fill: STATE_COL[i] + '22', stroke: STATE_COL[i], 'stroke-width': 1.4 });
    const glow = svg('rect', { x: x - 5, y: y - 5, width: w + 10, height: h + 10, rx: 13, fill: 'none', stroke: STATE_COL[i], 'stroke-width': 3, opacity: 0 });
    gB.append(glow, r);
    gT.append(txt(x + w / 2, y + 27, s, { 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 700 }), txt(x + w / 2, y + 47, subs[s], { 'text-anchor': 'middle', 'font-size': 10.5, class: 'dim' }));
    const pct = txt(x + w / 2, y + 68, '', { 'text-anchor': 'middle', class: 'mono', 'font-size': 10.5, fill: STATE_COL[i] });
    gT.append(pct);
    R[s] = { r, glow, pct };
  });
  const arrows = {};
  function arrow(id, pts, lx, ly, color = 'rgba(26,30,35,0.55)') {
    const d = 'M' + pts.map((p) => p.join(',')).join(' L');
    const p = svg('path', { d, stroke: color, 'stroke-width': 1.6, fill: 'none', 'marker-end': 'url(#bx-sm-ah)' });
    gA.append(p);
    gT.append(svg('circle', { cx: lx, cy: ly, r: 11, fill: '#ffffff', stroke: color }), txt(lx, ly + 4, id, { 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700 }));
    (arrows[id] = arrows[id] || []).push(p);
  }
  gA.append(svg('defs', {}, svg('marker', { id: 'bx-sm-ah', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, svg('path', { d: 'M0,0 L10,5 L0,10 z', fill: 'rgba(255,255,255,0.8)' }))));
  arrow('T1', [[170, 100], [250, 100]], 210, 84);
  arrow('T2', [[400, 100], [490, 100]], 445, 84);
  arrow('T3', [[575, 140], [575, 215]], 575, 178);
  arrow('T4', [[640, 215], [640, 140]], 640, 178);
  arrow('T5', [[490, 125], [445, 125], [445, 240], [400, 240]], 445, 178);
  arrow('T6', [[400, 272], [468, 272], [468, 133], [490, 133]], 468, 205);
  arrow('T7', [[250, 255], [60, 255], [60, 140]], 160, 255, COL.bad);
  arrow('T7', [[605, 60], [605, 30], [95, 30], [95, 60]], 350, 30, COL.bad);
  let lastState = -1;
  function setStep(run, k) {
    const s = run.res.rec.state[k];
    STATES.forEach((n, i) => { R[n].glow.setAttribute('opacity', i === s ? 0.9 : 0); R[n].r.setAttribute('fill', STATE_COL[i] + (i === s ? '55' : '18')); });
    if (k > 0) {
      const p = run.res.rec.state[k - 1];
      for (const a of Object.values(arrows).flat()) a.setAttribute('stroke-width', 1.6);
      if (p !== s) { const id = TRANS[p + '>' + s]; if (id && arrows[id.replace('*', '')]) for (const a of arrows[id.replace('*', '')]) a.setAttribute('stroke-width', 4); }
    }
    lastState = s;
  }
  function setStats(run) {
    const st = run.res.rec.state, n = st.length, c = new Array(5).fill(0);
    for (let i = 0; i < n; i++) c[st[i]]++;
    STATES.forEach((s, i) => { R[s].pct.textContent = `${fmtN(100 * c[i] / n, 1)} % of 6 orbits`; });
  }
  return { setStep, setStats };
}

// timeline strip of states over the run, click or drag to seek
export function createTimeline(host, ctx, onSeek) {
  const wrap = ctx.ui.el('div', { class: 'bx-timeline' });
  const cv = document.createElement('canvas');
  wrap.append(cv);
  host.append(wrap);
  let run = null, cur = 0;
  function draw() {
    if (!run) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = wrap.clientWidth, H = wrap.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const st = run.res.rec.state, sh = run.res.rec.shadow, n = st.length;
    for (let i = 0; i < n; i++) { g.fillStyle = STATE_COL[st[i]]; g.fillRect(i / n * W, 0, W / n + 0.6, H * 0.7); if (sh[i] > 0.5) { g.fillStyle = 'rgba(60,70,90,0.3)'; g.fillRect(i / n * W, H * 0.75, W / n + 0.6, H * 0.25); } }
    g.fillStyle = '#1a1e23'; g.fillRect(cur / n * W - 1, 0, 2, H);
  }
  const ro = new ResizeObserver(draw); ro.observe(wrap);
  let down = false;
  const seek = (e) => { if (!run) return; const r = wrap.getBoundingClientRect(); onSeek(Math.round((e.clientX - r.left) / r.width * (run.res.nsteps - 1))); };
  wrap.addEventListener('pointerdown', (e) => { down = true; wrap.setPointerCapture(e.pointerId); seek(e); });
  wrap.addEventListener('pointermove', (e) => { if (down) seek(e); });
  wrap.addEventListener('pointerup', () => { down = false; });
  return { update(r) { run = r; draw(); }, setStep(k) { cur = k; draw(); }, destroy() { ro.disconnect(); } };
}
