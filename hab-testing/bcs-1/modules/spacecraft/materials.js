// Physically based materials for the BCS-1 visual twin. Every texture is generated here (no downloads).
// MLI crinkle, carbon weave, normal-from-height and the cell pattern are adapted from visuals/boscon-mesh-3d/models.js.
// Surface finishes are representative [A]: the thermal model in this study does not set them. No em dash anywhere (project rule).

const PI = Math.PI;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// generated once and read back for the normal maps, so CPU-backed canvases
function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }

// height (red channel) to a tangent-space normal map
function heightToNormal(src, strength) {
  const w = src.width, h = src.height;
  const s = src.getContext('2d').getImageData(0, 0, w, h).data;
  const [c, g] = canvas(w, h);
  const out = g.createImageData(w, h);
  const H = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      out.data[i] = (-dx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  return c;
}

function mliTextures() {
  const r = rng(11), S = 512;
  const [hc, hg] = canvas(S);
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S);
  for (let i = 0; i < 1500; i++) {
    const x = r() * S, y = r() * S, a = r() * PI * 2, L = 10 + r() * 60;
    hg.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${0.05 + r() * 0.12})` : `rgba(0,0,0,${0.05 + r() * 0.12})`;
    hg.lineWidth = 1 + r() * 4;
    hg.beginPath(); hg.moveTo(x, y);
    hg.quadraticCurveTo(x + Math.cos(a + 0.8) * L * 0.5, y + Math.sin(a + 0.8) * L * 0.5, x + Math.cos(a) * L, y + Math.sin(a) * L);
    hg.stroke();
  }
  for (let i = 0; i < 90; i++) {
    const x = r() * S, y = r() * S, rad = 20 + r() * 50, v = r() < 0.5 ? 255 : 0;
    const gr = hg.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(${v},${v},${v},0.10)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
    hg.fillStyle = gr; hg.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const [bc, bg] = canvas(S);
  bg.filter = 'blur(1.2px)'; bg.drawImage(hc, 0, 0); bg.filter = 'none';
  // tape seams and tie points (button stitches) of the blanket
  bg.strokeStyle = 'rgba(255,255,255,0.35)'; bg.lineWidth = 6;
  bg.beginPath(); bg.moveTo(0, S * 0.5); bg.lineTo(S, S * 0.5); bg.moveTo(S * 0.5, 0); bg.lineTo(S * 0.5, S); bg.stroke();
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { bg.fillStyle = 'rgba(40,40,40,0.8)'; bg.beginPath(); bg.arc(S * (0.125 + i * 0.25), S * (0.125 + j * 0.25), 3, 0, PI * 2); bg.fill(); }
  const normal = heightToNormal(bc, 3.2);
  const h = bg.getImageData(0, 0, S, S).data;
  const tint = (lo, hi) => {
    const [c, g] = canvas(S); const img = g.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { const t = Math.pow(h[i * 4] / 255, 1.4) * 1.25; for (let k = 0; k < 3; k++) img.data[i * 4 + k] = Math.min(255, lo[k] + (hi[k] - lo[k]) * t); img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0); return c;
  };
  return { gold: tint([150, 96, 22], [255, 208, 110]), silver: tint([120, 124, 132], [236, 239, 243]), black: tint([10, 10, 12], [60, 62, 66]), normal };
}

// GaAs triple-junction cells, 40 x 80 mm class, one tile = 4 columns x 2 rows = 160 x 160 mm; corner cropped, fingers, busbar,
// silver interconnects across the gaps, Kapton showing between cells. Layout and size are representative [A].
function cellTextures() {
  const S = 1024, cols = 4, rows = 2, cw = S / cols, ch = S / rows;
  const [c, g] = canvas(S); const [rc, rg] = canvas(S);
  const r = rng(5);
  g.fillStyle = '#4a3418'; g.fillRect(0, 0, S, S);              // amber Kapton between cells
  rg.fillStyle = '#d0d0d0'; rg.fillRect(0, 0, S, S);           // roughness map: Kapton rough
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const gap = 6, x = i * cw + gap, y = j * ch + gap, w = cw - 2 * gap, hh = ch - 2 * gap, cut = 26;
    const v = r() * 8;
    const gr = g.createLinearGradient(x, y, x + w, y + hh);
    gr.addColorStop(0, `rgb(${30 + v},${34 + v},${86 + v * 2})`); gr.addColorStop(0.55, `rgb(${22 + v},${26 + v},${70 + v * 2})`); gr.addColorStop(1, `rgb(${34 + v},${26 + v},${78 + v * 2})`);
    g.fillStyle = gr;
    const path = (cx) => { cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + w - cut, y); cx.lineTo(x + w, y + cut); cx.lineTo(x + w, y + hh); cx.lineTo(x, y + hh); cx.closePath(); };
    path(g); g.fill();
    rg.fillStyle = '#262626'; path(rg); rg.fill();           // coverglass: smooth
    g.save(); path(g); g.clip();
    g.fillStyle = 'rgba(150,160,190,0.28)';
    for (let f = y + 10; f < y + hh; f += 9) g.fillRect(x, f, w, 1);        // grid fingers
    g.fillStyle = 'rgba(170,176,190,0.75)'; g.fillRect(x, y + hh - 9, w, 6);  // busbar along one edge
    g.restore();
    // bypass diode in the cropped corner
    g.fillStyle = '#2b2f36'; g.beginPath(); g.moveTo(x + w - cut + 6, y + 2); g.lineTo(x + w - 2, y + cut - 6); g.lineTo(x + w - 2, y + 2); g.closePath(); g.fill();
    // interconnects across the gap to the next cell
    g.fillStyle = '#a9afba';
    for (const fx of [0.2, 0.5, 0.8]) { g.fillRect(x + w * fx - 6, y + hh - 3, 12, gap * 2 + 6); rg.fillStyle = '#4a4a4a'; rg.fillRect(x + w * fx - 6, y + hh - 3, 12, gap * 2 + 6); }
  }
  return { color: c, rough: rc };
}

// 2 x 2 twill carbon fibre, dark, with a height map for a weave normal
function carbonTextures() {
  const S = 256, n = 16, p = S / n;
  const [c, g] = canvas(S); const [hc, hg] = canvas(S);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const warp = ((i + j) >> 1) % 2 === 0;
    const x = i * p, y = j * p;
    const gr = warp ? g.createLinearGradient(x, y, x + p, y) : g.createLinearGradient(x, y, x, y + p);
    gr.addColorStop(0, '#17191c'); gr.addColorStop(0.5, warp ? '#3a3e45' : '#2c3036'); gr.addColorStop(1, '#17191c');
    g.fillStyle = gr; g.fillRect(x, y, p, p);
    const hgr = warp ? hg.createLinearGradient(x, y, x + p, y) : hg.createLinearGradient(x, y, x, y + p);
    hgr.addColorStop(0, '#202020'); hgr.addColorStop(0.5, '#e0e0e0'); hgr.addColorStop(1, '#202020');
    hg.fillStyle = hgr; hg.fillRect(x, y, p, p);
  }
  return { color: c, normal: heightToNormal(hc, 1.5) };
}

// white-painted radiator leaf with 8 tubes along the leaf length and inlet / outlet headers (sheet T002: 8 tubes, 6 mm OD, headers top and bottom)
function radiatorTextures() {
  const Wd = 512, Hd = 1024;
  const [c, g] = canvas(Wd, Hd); const [hc, hg] = canvas(Wd, Hd);
  g.fillStyle = '#eef0f2'; g.fillRect(0, 0, Wd, Hd);
  hg.fillStyle = '#000'; hg.fillRect(0, 0, Wd, Hd);
  const tube = (x0, y0, x1, y1, wpx) => {
    const horiz = y0 === y1;
    const gr = horiz ? hg.createLinearGradient(0, y0 - wpx, 0, y0 + wpx) : hg.createLinearGradient(x0 - wpx, 0, x0 + wpx, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    hg.fillStyle = gr;
    if (horiz) hg.fillRect(x0, y0 - wpx, x1 - x0, 2 * wpx); else hg.fillRect(x0 - wpx, y0, 2 * wpx, y1 - y0);
    g.fillStyle = 'rgba(150,158,170,0.18)';
    if (horiz) g.fillRect(x0, y0 - 2, x1 - x0, 4); else g.fillRect(x0 - 2, y0, 4, y1 - y0);
  };
  const m = 26;
  for (let k = 0; k < 8; k++) tube(m + (k + 0.5) * (Wd - 2 * m) / 8, m, 0, Hd - m, 9);
  tube(m, m, Wd - m, m, 12); tube(m, Hd - m, Wd - m, Hd - m, 12);
  g.fillStyle = 'rgba(70,75,85,0.55)';
  for (let y = 60; y < Hd; y += 120) for (const x of [10, Wd - 10]) { g.beginPath(); g.arc(x, y, 3, 0, PI * 2); g.fill(); }
  g.strokeStyle = 'rgba(80,86,96,0.45)'; g.lineWidth = 4; g.strokeRect(2, 2, Wd - 4, Hd - 4);
  return { color: c, normal: heightToNormal(hc, 2.2) };
}

// honeycomb core seen edge-on (ribbons) and in plan (hexagons) for cut faces
function honeycombTexture() {
  const S = 256; const [c, g] = canvas(S);
  g.fillStyle = '#8d8f86'; g.fillRect(0, 0, S, S);
  g.strokeStyle = '#d8d6c8'; g.lineWidth = 2;
  const r = 14, h = r * Math.sqrt(3);
  for (let y = -h; y < S + h; y += h) for (let x = -r * 3; x < S + r * 3; x += r * 3) {
    for (const [ox, oy] of [[0, 0], [r * 1.5, h / 2]]) {
      g.beginPath();
      for (let k = 0; k <= 6; k++) { const a = k * PI / 3; const px = x + ox + r * Math.cos(a), py = y + oy + r * Math.sin(a); k ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.stroke();
    }
  }
  return c;
}

// brushed / machined aluminium: fine linear marks as a height map
function brushedNormal() {
  const S = 256; const r = rng(21); const [c, g] = canvas(S);
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) { const y = r() * S, v = r() < 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${0.04 + r() * 0.08})`; g.fillRect(0, y, S, 0.6 + r() * 1.2); }
  return heightToNormal(c, 1.2);
}

// fly-cut circular tool marks for the machined vault and interface cap
function flycutNormal() {
  const S = 512; const [c, g] = canvas(S);
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  for (let k = -6; k < 14; k++) {
    const cx = -S * 0.6, cy = k * 48;
    for (let rr = S * 0.9; rr < S * 1.9; rr += 3) { g.strokeStyle = `rgba(${rr % 6 < 3 ? 255 : 0},128,128,0.06)`; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, rr, -0.6, 0.6); g.stroke(); }
  }
  return heightToNormal(c, 0.9);
}

// printed circuit board: solder mask with traces and vias; tone sets mask colour
function pcbTexture(seed, mask) {
  const S = 512; const r = rng(seed); const [c, g] = canvas(S);
  g.fillStyle = mask; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 2;
  for (let i = 0; i < 160; i++) {
    let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { if (r() < 0.5) x += (r() - 0.5) * 140; else y += (r() - 0.5) * 140; g.lineTo(x, y); }
    g.stroke();
  }
  g.fillStyle = 'rgba(210,180,90,0.5)';
  for (let i = 0; i < 500; i++) { g.beginPath(); g.arc(r() * S, r() * S, 1.6, 0, PI * 2); g.fill(); }
  return c;
}

// magnetorquer winding: copper wire turns (height map), u along the rod axis
function windingTextures() {
  const S = 256; const [c, g] = canvas(S); const [hc, hg] = canvas(S);
  for (let x = 0; x < S; x += 4) {
    const gr = g.createLinearGradient(x, 0, x + 4, 0); gr.addColorStop(0, '#5a2c10'); gr.addColorStop(0.5, '#e09060'); gr.addColorStop(1, '#5a2c10');
    g.fillStyle = gr; g.fillRect(x, 0, 4, S);
    const hr = hg.createLinearGradient(x, 0, x + 4, 0); hr.addColorStop(0, '#000'); hr.addColorStop(0.5, '#fff'); hr.addColorStop(1, '#000');
    hg.fillStyle = hr; hg.fillRect(x, 0, 4, S);
  }
  return { color: c, normal: heightToNormal(hc, 2.5) };
}

// patch antenna substrate with copper patches (n x n) and feed lines
function patchTexture(n) {
  const S = 512; const [c, g] = canvas(S);
  g.fillStyle = '#e9e2cf'; g.fillRect(0, 0, S, S);           // PTFE ceramic laminate, cream
  const p = S / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const w = p * 0.56, x = i * p + (p - w) / 2, y = j * p + (p - w) / 2;
    const gr = g.createLinearGradient(x, y, x + w, y + w); gr.addColorStop(0, '#d79a52'); gr.addColorStop(1, '#a86b2c');
    g.fillStyle = gr; g.fillRect(x, y, w, w);
    g.fillStyle = '#b97a3a'; g.fillRect(x + w / 2 - 2, y + w, 4, (p - w) / 2);
  }
  return c;
}

export function createMaterials(THREE, renderer) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures = [];
  const tex = (cv, srgb = true, rep = true) => {
    const t = new THREE.CanvasTexture(cv);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    textures.push(t);
    return t;
  };
  const mli = mliTextures();
  const mliN = tex(mli.normal, false);
  const cells = cellTextures();
  const carbon = carbonTextures();
  const rad = radiatorTextures();
  const radN = tex(rad.normal, false); radN.wrapS = radN.wrapT = THREE.ClampToEdgeWrapping;
  const radC = tex(rad.color); radC.wrapS = radC.wrapT = THREE.ClampToEdgeWrapping;
  const brushN = tex(brushedNormal(), false);
  const flyN = tex(flycutNormal(), false);
  const wind = windingTextures();
  const hc = tex(honeycombTexture());
  const S = (o) => new THREE.MeshStandardMaterial(o);
  const Ph = (o) => new THREE.MeshPhysicalMaterial(o);
  const V2 = (a) => new THREE.Vector2(a, a);
  // cut colour: shown on back faces while the section plane is active (closed solids only), hatched in screen space
  const m = {
    mliGold: S({ map: tex(mli.gold), normalMap: mliN, normalScale: V2(0.8), metalness: 0.85, roughness: 0.32, name: 'MLI, aluminised Kapton, gold side out [A]' }),
    mliSilver: S({ map: tex(mli.silver), normalMap: mliN, normalScale: V2(0.8), metalness: 0.85, roughness: 0.28, name: 'MLI, aluminised outer layer [A]' }),
    mliBlack: S({ map: tex(mli.black), normalMap: mliN, normalScale: V2(0.6), metalness: 0.3, roughness: 0.55, name: 'MLI, black Kapton outer layer [A]' }),
    skinAl: S({ color: '#c9ced4', metalness: 1, roughness: 0.38, normalMap: brushN, normalScale: V2(0.25), name: 'Al face sheet' }),
    interior: S({ color: '#aeb4bc', metalness: 0.85, roughness: 0.5, normalMap: brushN, normalScale: V2(0.2), name: 'inner face sheet, bare Al [A]' }),
    honeycomb: S({ map: hc, color: '#c4c2b6', metalness: 0.7, roughness: 0.45, name: 'Al 5056 honeycomb core' }),
    machined: S({ color: '#d4d8de', metalness: 1, roughness: 0.22, normalMap: flyN, normalScale: V2(0.35), name: 'machined aluminium' }),
    alodine: S({ color: '#d9c98a', metalness: 1, roughness: 0.33, normalMap: brushN, normalScale: V2(0.2), name: 'chromate conversion coated Al [A]' }),
    anodBlack: S({ color: '#1b1d21', metalness: 0.55, roughness: 0.42, name: 'black anodised Al [A]' }),
    anodGrey: S({ color: '#5d636c', metalness: 0.75, roughness: 0.36, normalMap: brushN, normalScale: V2(0.2), name: 'clear anodised Al [A]' }),
    anodBlue: S({ color: '#2b4a78', metalness: 0.7, roughness: 0.35, name: 'blue anodised Al [A]' }),
    cells: Ph({ map: tex(cells.color), roughnessMap: tex(cells.rough, false), metalness: 0.25, roughness: 1, clearcoat: 1, clearcoatRoughness: 0.04, name: 'GaAs triple-junction cells under coverglass [A layout]' }),
    kapton: S({ color: '#5a3d18', metalness: 0.1, roughness: 0.5, name: 'Kapton insulating film' }),
    cfrp: S({ map: tex(carbon.color), normalMap: tex(carbon.normal, false), normalScale: V2(0.6), metalness: 0.35, roughness: 0.38, name: 'CFRP face sheet' }),
    panelEdge: S({ color: '#30343a', metalness: 0.4, roughness: 0.6, name: 'panel edge close-out' }),
    radiator: S({ map: radC, normalMap: radN, normalScale: V2(0.9), color: '#ffffff', metalness: 0.02, roughness: 0.62, name: 'white AO-resistant paint, eps 0.85 [A], over Al face sheet with 8 tubes' }),
    copper: S({ color: '#d0835a', metalness: 1, roughness: 0.27, normalMap: brushN, normalScale: V2(0.2), name: 'copper' }),
    nickel: S({ color: '#c8c6c0', metalness: 1, roughness: 0.25, name: 'nickel-plated' }),
    stainless: S({ color: '#aeb3b9', metalness: 1, roughness: 0.3, name: 'stainless steel' }),
    goldPlate: S({ color: '#e4b04f', metalness: 1, roughness: 0.22, name: 'gold plating' }),
    pcbGreen: S({ map: tex(pcbTexture(7, '#1d4a2c')), metalness: 0.1, roughness: 0.5, name: 'FR4, green solder mask' }),
    pcbBlack: S({ map: tex(pcbTexture(9, '#121418')), metalness: 0.1, roughness: 0.45, name: 'FR4, black solder mask' }),
    chip: S({ color: '#121316', metalness: 0.3, roughness: 0.35, name: 'moulded package' }),
    die: Ph({ color: '#1a1d26', metalness: 0.6, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, name: 'silicon die' }),
    hbm: S({ color: '#3a3d44', metalness: 0.7, roughness: 0.25, name: 'HBM stack lid' }),
    ferrite: S({ color: '#3b3f46', metalness: 0.2, roughness: 0.6, name: 'power inductor' }),
    connector: S({ color: '#202226', metalness: 0.3, roughness: 0.5, name: 'connector shell' }),
    glass: Ph({ color: '#0b1020', metalness: 0, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.01, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [220, 520], name: 'AR-coated lens' }),
    white: S({ color: '#eceef1', metalness: 0, roughness: 0.5, name: 'white paint' }),
    radome: S({ color: '#ded8c6', metalness: 0, roughness: 0.6, name: 'radome / ceramic' }),
    patchX: S({ map: tex(patchTexture(4)), metalness: 0.4, roughness: 0.4, name: 'X-band patch array (4 x 4) [A]' }),
    patchS: S({ map: tex(patchTexture(1)), metalness: 0.4, roughness: 0.4, name: 'S-band patch [A]' }),
    winding: S({ map: tex(wind.color), normalMap: tex(wind.normal, false), metalness: 0.9, roughness: 0.35, name: 'enamelled copper winding' }),
    insulation: S({ color: '#e7e3d9', metalness: 0, roughness: 0.85, name: 'insulation sleeve [A]' }),
    pcmShell: S({ color: '#b8bec6', metalness: 1, roughness: 0.32, normalMap: brushN, normalScale: V2(0.3), name: 'Al PCM shell' }),
    fin: S({ color: '#9aa1aa', metalness: 1, roughness: 0.4, name: 'Al fin' }),
    battery: S({ color: '#2e3a4a', metalness: 0.6, roughness: 0.4, name: 'battery housing [A]' }),
    cellTop: S({ color: '#8b97a6', metalness: 0.9, roughness: 0.3, name: 'cell cans' }),
    hinge: S({ color: '#9ea4ab', metalness: 1, roughness: 0.3, name: 'titanium hinge [A]' }),
    boom: S({ color: '#2d3036', metalness: 0.5, roughness: 0.35, normalMap: tex(carbon.normal, false), normalScale: V2(0.4), name: 'CFRP tube [A]' }),
    led: new THREE.MeshBasicMaterial({ color: '#57ffb0' }),
  };
  const cutColor = {
    skinAl: '#b9bec6', interior: '#b9bec6', honeycomb: '#d7c98c', machined: '#c9ced6', alodine: '#c9ced6', anodBlack: '#9aa0a8', anodGrey: '#9aa0a8',
    anodBlue: '#9aa0a8', copper: '#d0835a', pcbGreen: '#3f8a52', pcbBlack: '#3a3f46', pcmShell: '#c9ced6', fin: '#c9ced6', battery: '#7b8796',
    cfrp: '#5b5f66', cells: '#5b5f66', kapton: '#a0763c', radiator: '#d0d4da', insulation: '#e7e3d9', stainless: '#aeb3b9', chip: '#555a62',
  };
  const cutUniform = { value: 0 };
  const list = [];
  let section = null;
  function patch(mat, cutHex) {
    const cc = new THREE.Color(cutHex || '#a7adb5');
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uCut = cutUniform;
      sh.uniforms.uCutColor = { value: cc };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uCut;\nuniform vec3 uCutColor;')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          if (uCut > 0.5 && !gl_FrontFacing) {
            float hatch = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) / 9.0));
            gl_FragColor = vec4(uCutColor * mix(0.55, 0.8, hatch), 1.0);
          }`);
    };
    mat.customProgramCacheKey = () => 'bcs1cut';
    list.push(mat);
    if (section) applySection(mat);
    return mat;
  }
  function applySection(mat) {
    const on = !!(section && section.length);
    mat.clippingPlanes = on ? section : null;
    const side = on ? THREE.DoubleSide : THREE.FrontSide;
    if (mat.side !== side) { mat.side = side; mat.needsUpdate = true; }
  }
  for (const [k, mat] of Object.entries(m)) {
    if (mat.isMeshBasicMaterial) continue;
    mat.userData.key = k;
    patch(mat, cutColor[k]);
  }
  let envK = 1;
  return {
    m, list, cutUniform, patch,
    // a material made elsewhere (subsystem or thermal colours) that must follow the section plane and the environment level
    extra(mat, cutHex) { patch(mat, cutHex); mat.envMapIntensity = envK; return mat; },
    // the section plane needs back faces so the cut solid shows its hatched cut colour
    setSection(planes) {
      section = planes && planes.length ? planes : null;
      cutUniform.value = section ? 1 : 0;
      for (const mat of list) applySection(mat);
    },
    setEnvIntensity(k) { envK = k; for (const mat of list) mat.envMapIntensity = k; },
    dispose() { for (const mat of list) mat.dispose(); m.led.dispose(); for (const t of textures) t.dispose(); },
  };
}

// box-projected UVs in metres times `scale` so textures keep one physical size on every face and part
export function worldUV(THREE, geo, scale = 1) {
  const pos = geo.attributes.position;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = pos.getY(i); v = pos.getZ(i); }
    else if (ay >= az) { u = pos.getX(i); v = pos.getZ(i); }
    else { u = pos.getX(i); v = pos.getY(i); }
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
