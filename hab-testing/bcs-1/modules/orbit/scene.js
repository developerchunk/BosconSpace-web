// 3D layers of the Orbit and Link view: orbit ring, ground track, satellite in LVLH, station masks, footprint, shadow cone,
// link beams and labels. Scene unit: 1 = Earth equatorial radius (6378.137 km). ECI (mean of date) maps to three.js as
// (x, y, z) -> (x, z, -y), a proper rotation, so cross products keep their meaning; Earth-fixed objects live in the Earth
// group, which is rotated by GMST each frame.
// No em dash anywhere (project rule).
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as A from './astro.js';

// workspace (dark) data palette, site/DESIGN.md: S-band blue, X-band orange, uplink teal, one colour per station
export const COL = { s: '#74a0d4', x: '#ee9550', up: '#5cbcb1', Solapur: '#d8b544', Svalbard: '#a48ad2', Hartebeesthoek: '#e094aa', track: '#8fb4dc', ground: '#dfe5ec', umbra: '#e8707a' };

export function buildScene(THREE, { scene, earth, K, hKm, stations, assetUrl, onModel, attitude = "nadir" }) {
  const R = K.R, aS = (R + hKm) / R;
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const lineMats = [];
  const lmat = (o) => { const m = keep(new LineMaterial(Object.assign({ linewidth: 1.5, transparent: true, worldUnits: false }, o))); lineMats.push(m); return m; };
  const v3 = (a, out = new THREE.Vector3()) => out.set(a[0] / R, a[2] / R, -a[1] / R);

  // ---------------- orbit ring (inertial), coloured by the conical shadow test
  let ringGeo = new LineGeometry();
  const ringN = 361;
  ringGeo.setPositions(new Float32Array(ringN * 3)); ringGeo.setColors(new Float32Array(ringN * 3));
  const ring = new Line2(ringGeo, lmat({ vertexColors: true, linewidth: 2.4, opacity: 1.0 }));
  ring.frustumCulled = false;
  scene.add(ring);

  // ---------------- ground track (Earth-fixed)
  let trackGeo = keep(new LineGeometry());
  const trackMat = lmat({ vertexColors: true, linewidth: 1.4, opacity: 0.8 });
  const track = new Line2(trackGeo, trackMat); track.frustumCulled = false;
  earth.group.add(track);

  // ---------------- satellite attitude: 'nadir' (v0.3, LVLH: x along velocity, y = -orbit normal, z nadir) or 'slee' (v0.4 and v0.5:
  // +y to the Sun, +z toward the Earth as far as +y allows, x = y cross z; Orekit AlignedAndConstrained, docs/v05-propulsion-gnc.md s1)
  const sat = new THREE.Group();
  scene.add(sat);
  const modelHolder = new THREE.Group(); sat.add(modelHolder);
  const antennas = [];
  // placeholder until the CAD model arrives (and fallback if it cannot load)
  const ph = new THREE.Group();
  {
    // v0.5 shape: 0.4 x 0.4 x 0.6 m bus, the two wings as one 5.25 m sheet in the plane y = 0.215 m (cad/bcs1_layout.py)
    const bus = new THREE.Mesh(keep(new THREE.BoxGeometry(0.4, 0.4, 0.6)), keep(new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.3, roughness: 0.5 })));
    const arr = new THREE.Mesh(keep(new THREE.BoxGeometry(5.25, 0.01, 0.648)), keep(new THREE.MeshStandardMaterial({ color: 0x1b2f6b, metalness: 0.2, roughness: 0.35 })));
    arr.position.set(0, 0.215, 0.029);
    ph.add(bus, arr);
    ph.scale.setScalar(0.045 / 5.25);
    modelHolder.add(ph);
  }
  let disposed = false;
  new GLTFLoader().load(assetUrl, (g) => {
    const m = g.scene;
    if (disposed) {   // the view was closed while the model loaded: free it and stop
      m.traverse((o) => { if (o.isMesh) { o.geometry && o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((mm) => { if (mm.map) mm.map.dispose(); mm.dispose(); }); } });
      return;
    }
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
    const s = 0.045 / Math.max(size.x, size.y, size.z);
    m.scale.setScalar(s);
    m.traverse((o) => {
      if (o.isMesh) { o.geometry && disposables.push(o.geometry); const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach((mm) => { disposables.push(mm); if (mm.map) disposables.push(mm.map); }); }
    });
    for (const id of ['s_band_antenna', 'x_band_antenna']) {
      const n = m.getObjectByName(id);
      if (n) n.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(id[0] === 's' ? COL.s : COL.x); o.material.emissiveIntensity = 0; disposables.push(o.material); antennas.push({ band: id[0], mat: o.material }); } });
    }
    modelHolder.remove(ph);
    modelHolder.add(m);
    if (onModel) onModel(true, size);
  }, undefined, () => { if (!disposed && onModel) onModel(false); });

  // always-visible marker
  const dotC = document.createElement('canvas'); dotC.width = dotC.height = 64;
  { const g = dotC.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.34, 'rgba(255,255,255,1)'); gr.addColorStop(0.42, 'rgba(16,19,22,0.9)'); gr.addColorStop(0.5, 'rgba(16,19,22,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const dotTex = keep(new THREE.CanvasTexture(dotC));
  const marker = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: dotTex, sizeAttenuation: false, depthWrite: false, toneMapped: false })));
  marker.scale.setScalar(0.022);
  scene.add(marker);

  // ---------------- satellite coverage at the 10 deg mask: ground ring and the cone from the spacecraft
  const FN = 96;
  const fpRingGeo = keep(new THREE.BufferGeometry()); fpRingGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FN * 3), 3));
  const fpRing = new THREE.LineLoop(fpRingGeo, keep(new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 })));
  fpRing.frustumCulled = false;
  const fpConeGeo = keep(new THREE.BufferGeometry());
  fpConeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((FN + 1) * 3), 3));
  { const idx = []; for (let k = 0; k < FN; k++) idx.push(0, 1 + k, 1 + ((k + 1) % FN)); fpConeGeo.setIndex(idx); }
  const fpCone = new THREE.Mesh(fpConeGeo, keep(new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false })));
  fpCone.frustumCulled = false;
  scene.add(fpRing, fpCone);

  // ---------------- ground stations: 10 deg elevation-mask cones up to the orbit shell (Earth-fixed)
  const stObjs = {};
  const lam = A.centralAngleDeg(10, hKm, R) * A.DEG;
  for (const st of stations) {
    const col = new THREE.Color(COL[st.name] || '#ffffff');
    const p0 = v3(st.ecef), up = p0.clone().normalize();
    const t1 = new THREE.Vector3(0, 1, 0).cross(up).normalize(), t2 = up.clone().cross(t1);
    const ringPts = [], groundPts = [];
    for (let k = 0; k <= 96; k++) {
      const ph2 = 2 * Math.PI * k / 96;
      const d = up.clone().multiplyScalar(Math.cos(lam)).addScaledVector(t1, Math.sin(lam) * Math.cos(ph2)).addScaledVector(t2, Math.sin(lam) * Math.sin(ph2));
      ringPts.push(d.clone().multiplyScalar(aS)); groundPts.push(d.clone().multiplyScalar(1.0015));
    }
    const g = keep(new THREE.BufferGeometry());
    const pos = new Float32Array((ringPts.length + 1) * 3);
    p0.toArray(pos, 0); ringPts.forEach((p, i) => p.toArray(pos, 3 + i * 3));
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const idx = []; for (let k = 0; k < 96; k++) idx.push(0, 1 + k, 2 + k); g.setIndex(idx);
    const coneMat = keep(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
    const cone = new THREE.Mesh(g, coneMat);
    const lg = keep(new LineGeometry()); lg.setPositions(ringPts.flatMap((p) => [p.x, p.y, p.z]));
    const ringMat = lmat({ color: col, linewidth: 1.3, opacity: 0.55 });
    const ringL = new Line2(lg, ringMat);
    const gg = keep(new LineGeometry()); gg.setPositions(groundPts.flatMap((p) => [p.x, p.y, p.z]));
    const groundMat = lmat({ color: col, linewidth: 1.2, opacity: 0.6, dashed: true, dashSize: 0.012, gapSize: 0.008 });
    const groundL = new Line2(gg, groundMat); groundL.computeLineDistances();
    const pin = new THREE.Mesh(keep(new THREE.SphereGeometry(0.008, 16, 8)), keep(new THREE.MeshBasicMaterial({ color: col })));
    pin.position.copy(p0.clone().multiplyScalar(1.001));
    const grp = new THREE.Group(); grp.add(cone, ringL, groundL);
    earth.group.add(grp, pin);
    const lab = document.createElement('div'); lab.className = 'ol-lab st'; lab.style.setProperty('--c', COL[st.name]); lab.textContent = st.name;
    const lobj = new CSS2DObject(lab); lobj.position.copy(p0.clone().multiplyScalar(1.02)); earth.group.add(lobj);
    stObjs[st.name] = { st, p0, grp, coneMat, ringMat, groundMat, pin, lobj, lab, col };
  }

  // ---------------- link beams: three bands per station, dashed and moving (downlinks to the ground, uplink to the spacecraft)
  const beams = [];
  for (const st of stations) for (const band of ['s', 'x', 'up']) {
    const g = keep(new LineGeometry()); g.setPositions([0, 0, 0, 0, 0, 1]);
    const m = lmat({ color: COL[band], linewidth: band === 'x' ? 2.6 : 2.0, opacity: 0.95, dashed: true, dashSize: 0.016, gapSize: 0.01 });
    const l = new Line2(g, m); l.computeLineDistances(); l.frustumCulled = false; l.visible = false;
    scene.add(l);
    beams.push({ station: st.name, band, line: l, geo: g, mat: m });
  }

  // ---------------- Earth's umbra (cone, apex about 217 Earth radii behind) and penumbra edge, drawn to 3.2 radii
  const LU = R * A.AU_KM / (A.R_SUN_KM - R) / R, LP = R * A.AU_KM / (A.R_SUN_KM + R) / R, LEN = 3.2;
  const shadow = new THREE.Group();
  const mkCone = (r0, r1, op, edge) => {
    const g = keep(new THREE.CylinderGeometry(r1, r0, LEN, 96, 1, true)); g.translate(0, LEN / 2, 0);
    const m = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uOp: { value: op }, uEdge: { value: edge } },
      vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = position.y; vec4 wp = modelMatrix*vec4(position,1.0); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix*viewMatrix*wp; }',
      fragmentShader: `uniform float uOp, uEdge; varying float vY; varying vec3 vN; varying vec3 vV;
        void main(){ float f = 1.0 - smoothstep(0.0, ${LEN.toFixed(2)}, vY); float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0);
          vec3 c = mix(vec3(0.01,0.015,0.03), vec3(0.35,0.5,0.8), rim*uEdge);
          gl_FragColor = vec4(c, (uOp + 0.35*rim*uEdge) * f); }`,
    }));
    return new THREE.Mesh(g, m);
  };
  const umbra = mkCone(1.0, 1 - LEN / LU, 0.2, 1.0);
  const penum = mkCone(1.0, 1 + LEN / LP, 0.0, 0.45);
  umbra.renderOrder = 3; penum.renderOrder = 3;
  shadow.add(umbra, penum);
  scene.add(shadow);

  // ---------------- labels
  const satLabEl = document.createElement('div'); satLabEl.className = 'ol-lab sat'; satLabEl.textContent = 'BCS-1';
  const satLab = new CSS2DObject(satLabEl); scene.add(satLab);

  // ---------------- update helpers
  const tmp = { r: [0, 0, 0], re: [0, 0, 0], v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Vector3(), m: new THREE.Matrix4() };
  const Y = new THREE.Vector3(0, 1, 0);
  function updateRing(orb, ms, sunU, sunR) {
    const pos = new Float32Array(ringN * 3), col = new Float32Array(ringN * 3);
    const dt = orb.uDot > 0 ? 2 * Math.PI / orb.uDot * 1000 : 0;
    const cS = new THREE.Color(COL.track), cU = new THREE.Color(COL.umbra), cP = new THREE.Color('#e8a0a6');
    for (let k = 0; k < ringN; k++) {
      const t = ms + dt * k / (ringN - 1);
      orb.state(t, tmp.r);
      v3(tmp.r, tmp.v).toArray(pos, k * 3);
      const s = A.shadowState(tmp.r, sunU, sunR, R);
      (s === 2 ? cU : s === 1 ? cP : cS).toArray(col, k * 3);
    }
    const g = new LineGeometry(); g.setPositions(pos); g.setColors(col);
    ring.geometry = g; ringGeo.dispose(); ringGeo = g;
  }
  function updateTrack(orb, ms, sunAt) {
    const T = 2 * Math.PI / orb.uDot * 1000, step = 30000;
    const t0 = ms - 0.5 * T, t1 = ms + 1.5 * T, n = Math.floor((t1 - t0) / step) + 1;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const cF = new THREE.Color(COL.ground), cPast = new THREE.Color('#6b7c8f'), cU = new THREE.Color(COL.umbra);
    for (let k = 0; k < n; k++) {
      const t = t0 + k * step;
      orb.state(t, tmp.r);
      A.eciToEcef(tmp.r, A.jdFromMs(t), tmp.re);
      const L = Math.hypot(tmp.re[0], tmp.re[1], tmp.re[2]);
      tmp.v.set(tmp.re[0] / L, tmp.re[2] / L, -tmp.re[1] / L).multiplyScalar(1.003).toArray(pos, k * 3);
      const su = sunAt(t);
      const sh = A.shadowState(tmp.r, su.u, su.rKm, R) === 2;
      const c = sh ? cU : (t < ms ? cPast : cF);
      c.toArray(col, k * 3);
    }
    // a fresh geometry each time: LineGeometry cannot shrink its instanced buffers in place
    const g = new LineGeometry(); g.setPositions(pos); g.setColors(col);
    track.geometry = g; trackGeo.dispose(); trackGeo = g;
  }
  function updateSat(r, v, sunDir) {
    const p = v3(r, new THREE.Vector3()), vv = v3(v, new THREE.Vector3()).normalize();
    const zN = p.clone().normalize().negate();
    const h = p.clone().cross(vv).normalize();
    const yA = h.clone().negate();
    const xA = yA.clone().cross(zN).normalize();
    if (attitude === 'slee') {
      const yS = sunDir.clone().normalize();
      const zS = zN.clone().addScaledVector(yS, -zN.dot(yS));
      if (zS.lengthSq() < 1e-12) zS.copy(xA); zS.normalize();
      const xS = yS.clone().cross(zS).normalize();
      tmp.m.makeBasis(xS, yS, zS);
    } else tmp.m.makeBasis(xA, yA, zN);
    sat.quaternion.setFromRotationMatrix(tmp.m);
    sat.position.copy(p); marker.position.copy(p); satLab.position.copy(p);
    // coverage cone at the 10 deg mask
    const lamS = A.centralAngleDeg(10, hKm, R) * A.DEG, up = p.clone().normalize();
    const t1 = xA.clone(), t2 = yA.clone();
    const rp = fpRingGeo.attributes.position.array, cp = fpConeGeo.attributes.position.array;
    p.toArray(cp, 0);
    for (let k = 0; k < FN; k++) {
      const a = 2 * Math.PI * k / FN;
      tmp.w.copy(up).multiplyScalar(Math.cos(lamS)).addScaledVector(t1, Math.sin(lamS) * Math.cos(a)).addScaledVector(t2, Math.sin(lamS) * Math.sin(a)).multiplyScalar(1.002);
      tmp.w.toArray(rp, k * 3); tmp.w.toArray(cp, 3 + k * 3);
    }
    fpRingGeo.attributes.position.needsUpdate = true; fpConeGeo.attributes.position.needsUpdate = true;
    // shadow cones along the anti-Sun direction
    shadow.quaternion.setFromUnitVectors(Y, sunDir.clone().negate());
    return p;
  }
  // beams: list of {station, band, on, rate}; offsets keep the three bands side by side
  function updateBeams(active, satP, camera, t) {
    for (const b of beams) b.line.visible = false;
    for (const a of active) {
      const o = stObjs[a.station]; const sp = o.p0.clone().multiplyScalar(1.001).applyMatrix4(earth.group.matrixWorld);
      const dir = satP.clone().sub(sp), len = dir.length(); dir.normalize();
      const side = dir.clone().cross(camera.position.clone().sub(sp).normalize()).normalize();
      ['s', 'x', 'up'].forEach((band, i) => {
        const b = beams.find((x) => x.station === a.station && x.band === band);
        if (!a.rates[band]) return;
        const off = (i - 1) * 0.0045;
        const p0 = sp.clone().addScaledVector(side, off), p1 = satP.clone().addScaledVector(side, off);
        const ist = b.geo.attributes.instanceStart.data;
        ist.array.set([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z]); ist.needsUpdate = true;
        const ids = b.geo.attributes.instanceDistanceStart && b.geo.attributes.instanceDistanceStart.data;
        if (ids) { ids.array[0] = 0; ids.array[1] = len; ids.needsUpdate = true; }
        b.mat.dashOffset = (band === 'up' ? 1 : -1) * t * 0.25;
        b.line.visible = true;
      });
    }
    for (const an of antennas) {
      const on = active.some((a) => an.band === 's' ? (a.rates.s || a.rates.up) : a.rates.x);
      an.mat.emissiveIntensity = on ? 0.6 + 0.4 * Math.sin(t * 6) : 0;
    }
  }
  function setResolution(w, h) { for (const m of lineMats) m.resolution.set(w, h); }

  return {
    ring, track: () => track, sat, marker, fpRing, fpCone, stObjs, beams, shadow, umbra, penum, satLab, satLabEl,
    updateRing, updateTrack, updateSat, updateBeams, setResolution,
    dispose() { disposed = true; trackGeo.dispose(); ringGeo.dispose(); for (const d of disposables) d.dispose && d.dispose(); },
  };
}
