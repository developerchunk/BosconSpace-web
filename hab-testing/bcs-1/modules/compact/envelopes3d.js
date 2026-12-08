// To-scale 3D comparison of stowed envelopes and rideshare plate volumes. Metres, three.js y up (height above the interface).
// No em dash anywhere (project rule).
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

export function createEnvelopes(host, THREE, ui) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  host.append(renderer.domElement);
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'cx-labels';
  host.append(labels.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 200);
  camera.position.set(3.2, 3.4, 7.5);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.495;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a929c, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(4, 8, 5);
  scene.add(sun);

  const disposables = [];
  const track = (o) => { disposables.push(o); return o; };
  const grid = new THREE.GridHelper(14, 140, 0xc9cfd6, 0xe2e6ea);
  grid.material.transparent = true; grid.material.opacity = 0.65;
  scene.add(grid); track(grid.geometry); track(grid.material);
  const grid2 = new THREE.GridHelper(14, 14, 0xaab2bb, 0xaab2bb);
  grid2.position.y = 0.0005; grid2.material.transparent = true; grid2.material.opacity = 0.5;
  scene.add(grid2); track(grid2.geometry); track(grid2.material);

  const group = new THREE.Group();
  scene.add(group);
  let boxes = [];                 // {item, mesh, edges, label}
  let hoverKey = null;
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let onHover = null;

  function clearGroup() {
    for (const c of [...group.children]) {
      c.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
        if (o.isCSS2DObject && o.element) o.element.remove();
      });
      group.remove(c);
    }
    boxes = [];
  }

  function boxObj(item, x, z, opts = {}) {
    const [w, d, h] = item.dims;       // m: width (three x), depth (three z), height (three y)
    const g = new THREE.BoxGeometry(w, h, d);
    const col = new THREE.Color(item.color);
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: opts.opacity ?? 0.2, roughness: 0.6, metalness: 0.1, depthWrite: false }));
    mesh.position.set(x, h / 2, z);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: col }));
    edges.position.copy(mesh.position);
    mesh.userData.key = item.key;
    group.add(mesh, edges);
    let label = null;
    if (opts.label !== false) {
      const el = document.createElement('div');
      el.className = 'cx-l3' + (item.kind === 'bcs' ? ' bcs' : '');
      el.innerHTML = `<b style="color:${item.color}">${item.short || item.name}</b><span>${item.labelLine || ''}</span>`;
      label = new CSS2DObject(el);
      label.position.set(x, h + (opts.labelLift ?? 0.06), z);
      label.center.set(0.5, 1);
      group.add(label);
    }
    const b = { item, mesh, edges, label };
    boxes.push(b);
    return b;
  }

  // two rows: BCS-1 configurations in front, benchmarks behind, both sorted by volume; 0.3 m between boxes
  function lineup(items) {
    clearGroup();
    const rows = [items.filter((i) => i.kind === 'bcs'), items.filter((i) => i.kind !== 'bcs')];
    const gap = 0.32;
    let zFront = 0;
    rows.forEach((row, ri) => {
      const width = row.reduce((s, i) => s + i.dims[0], 0) + gap * (row.length - 1);
      let x = -width / 2;
      const depth = Math.max(...row.map((i) => i.dims[1]));
      const z = ri === 0 ? 0.9 : -0.9;
      row.forEach((it, k) => {
        const b = boxObj(it, x + it.dims[0] / 2, z, { labelLift: 0.05 + (k % 2) * 0.16 });
        if (ri === 0 && b.label) { b.label.position.set(x + it.dims[0] / 2, 0.0, z + it.dims[1] / 2 + 0.06); b.label.center.set(0.5, 0); b.label.element.classList.add('below'); }
        x += it.dims[0] + gap;
      });
      if (ri === 0) zFront = z + depth / 2;
    });
    // a 1 m scale bar on the floor in front
    const sb = new THREE.Group();
    const m = new THREE.LineBasicMaterial({ color: 0x6b7480 });
    const pts = [[-0.5, 0, 0], [0.5, 0, 0], [-0.5, 0, -0.05], [-0.5, 0, 0.05], [0.5, 0, -0.05], [0.5, 0, 0.05]].map((p) => new THREE.Vector3(...p));
    const gsb = new THREE.BufferGeometry().setFromPoints(pts);
    sb.add(new THREE.LineSegments(gsb, m));
    sb.position.set(0, 0.002, zFront + 0.45);
    const el = document.createElement('div'); el.className = 'cx-l3 scale'; el.textContent = '1 m';
    const lb = new CSS2DObject(el); lb.position.set(0, 0.02, 0.0); lb.center.set(0.5, 0); sb.add(lb);
    group.add(sb);
    controls.target.set(0, 0.25, 0.1);
    camera.position.set(0.9, 2.3, 6.4);
  }

  // straight-flanked plate volume (base width at the interface, top width at the arc, length along the vehicle axis) and one box inside
  function plateAt(plate, item, x0, keySuffix, lift = 0) {
    const L = plate.z / 1000, Hh = plate.x / 1000, w0 = plate.yInt / 1000, w1 = plate.yArc / 1000;
    const v = [[-w0 / 2, 0, -L / 2], [w0 / 2, 0, -L / 2], [w0 / 2, 0, L / 2], [-w0 / 2, 0, L / 2],
      [-w1 / 2, Hh, -L / 2], [w1 / 2, Hh, -L / 2], [w1 / 2, Hh, L / 2], [-w1 / 2, Hh, L / 2]].map((p) => new THREE.Vector3(p[0] + x0, p[1], p[2]));
    const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    const pts = E.flatMap(([a, b]) => [v[a], v[b]]);
    const lg = new THREE.BufferGeometry().setFromPoints(pts);
    const lines = new THREE.LineSegments(lg, new THREE.LineDashedMaterial({ color: 0x2e7a72, dashSize: 0.05, gapSize: 0.02 }));
    lines.computeLineDistances();
    group.add(lines);
    const pg = new THREE.PlaneGeometry(w0, L);
    const pm = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0x3d9a90, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    pm.rotation.x = -Math.PI / 2; pm.position.set(x0, 0.001, 0); group.add(pm);
    const el = document.createElement('div'); el.className = 'cx-l3 plate';
    el.innerHTML = `<b>${plate.name}</b><span>Z_PL ${plate.z.toFixed(1)} x X_PL ${plate.x.toFixed(1)} mm<br>Y_PL ${plate.yInt.toFixed(1)} to ${plate.yArc.toFixed(1)} mm</span>`;
    const lb = new CSS2DObject(el); lb.position.set(x0, Hh + 0.04 + lift, -L / 2); lb.center.set(0.5, 1); group.add(lb);
    // the satellite: longest horizontal side along Z_PL (the orientation research/09 says it needs)
    const [a, b, h] = item.dims;
    const along = Math.max(a, b), across = Math.min(a, b);
    return boxObj(Object.assign({}, item, { key: item.key + (keySuffix || ''), dims: [across, along, h] }), x0, 0, { opacity: 0.32, label: !keySuffix });
  }
  function fit(plate, item) {
    clearGroup();
    const bx = plateAt(plate, item, 0);
    const Hh = plate.x / 1000, w1 = plate.yArc / 1000, L = plate.z / 1000;
    controls.target.set(0, Hh * 0.45, 0);
    camera.position.set(Math.max(w1, 1.2) * 0.95, Hh * 1.05, L * 1.35 + 0.7);
    return bx;
  }
  function fitAll(plates, item) {
    clearGroup();
    const gap = 0.45;
    const total = plates.reduce((s, p) => s + p.yArc / 1000, 0) + gap * (plates.length - 1);
    let x = -total / 2;
    plates.forEach((p, i) => { const w = p.yArc / 1000; plateAt(p, item, x + w / 2, ':' + i, (i % 2) * 0.32); x += w + gap; });
    controls.target.set(0, 0.55, 0);
    camera.position.set(1.2, 3.4, 9.6);
  }

  function resize(w, h) {
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    labels.setSize(w, h);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  const offResize = ui.onResize(host, resize);

  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(mouse, camera);
    const hit = raycaster.intersectObjects(boxes.map((b) => b.mesh), false)[0];
    const key = hit ? hit.object.userData.key : null;
    if (key !== hoverKey) { hoverKey = key; highlight(key); onHover && onHover(key, e); }
    else if (key && onHover) onHover(key, e);
  }
  function leave() { if (hoverKey) { hoverKey = null; highlight(null); onHover && onHover(null); } }
  renderer.domElement.addEventListener('pointermove', pick);
  renderer.domElement.addEventListener('pointerleave', leave);

  function highlight(key) {
    for (const b of boxes) {
      const on = key && b.item.key.split(':')[0] === key.split(':')[0];
      b.mesh.material.opacity = on ? 0.45 : (key ? 0.1 : 0.2);
      b.edges.material.opacity = key && !on ? 0.35 : 1; b.edges.material.transparent = true;
      if (b.label) b.label.element.classList.toggle('on', !!on);
    }
  }

  const stop = ui.loop(() => { controls.update(); renderer.render(scene, camera); labels.render(scene, camera); });
  return {
    lineup, fit, fitAll, highlight,
    set onHover(fn) { onHover = fn; },
    dispose() {
      stop(); offResize();
      renderer.domElement.removeEventListener('pointermove', pick);
      renderer.domElement.removeEventListener('pointerleave', leave);
      clearGroup();
      disposables.forEach((d) => d.dispose && d.dispose());
      controls.dispose();
      renderer.dispose();
      renderer.forceContextLoss && renderer.forceContextLoss();
      renderer.domElement.remove();
      labels.domElement.remove();
    },
  };
}
