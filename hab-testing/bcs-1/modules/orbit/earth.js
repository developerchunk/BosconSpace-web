// Earth, atmosphere rim, stars and Sun for the Orbit and Link view. Scene unit: 1 = Earth equatorial radius.
// Day and night imagery: NASA GIBS (Blue Marble Next Generation 2004, VIIRS City Lights 2012). Before the tiles arrive, or when
// offline, the globe is procedural: ocean shading and a graticule only (no coastlines), and the UI says so.
// Lighting uses the true Sun direction passed in uSun, so the terminator is real for the date and time shown.
// No em dash anywhere (project rule).
import { LAYERS, paintGlobal } from './tiles.js';

export function createEarth(THREE, renderer) {
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const group = new THREE.Group();          // Earth-fixed frame (rotated by GMST each frame)
  const sky = new THREE.Group();            // inertial decorations: stars, Sun sprite, atmosphere
  const sunUniform = { value: new THREE.Vector3(1, 0, 0) };
  const maxTex = Math.min(4096, renderer.capabilities.maxTextureSize);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const mkCanvas = (w) => { const c = document.createElement('canvas'); c.width = w; c.height = w / 2; return c; };
  const dayCanvas = mkCanvas(maxTex), nightCanvas = mkCanvas(maxTex);
  paintProcedural(dayCanvas);
  { const g = nightCanvas.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, nightCanvas.width, nightCanvas.height); }
  const canvasTex = (c) => { const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = THREE.RepeatWrapping; return t; };
  const dayTex = canvasTex(dayCanvas), nightTex = canvasTex(nightCanvas);

  const uniforms = { uDay: { value: dayTex }, uNight: { value: nightTex }, uSun: sunUniform, uGrid: { value: 0.0 }, uNightOn: { value: 1.0 } };
  const mat = keep(new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){ vUv = uv; vec4 wp = modelMatrix*vec4(position,1.0); vP = wp.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `precision highp float;
      uniform sampler2D uDay, uNight; uniform vec3 uSun; uniform float uGrid, uNightOn;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){
        vec3 day = texture2D(uDay, vUv).rgb;
        vec3 N = normalize(vN), L = normalize(uSun), V = normalize(cameraPosition - vP);
        float ndl = dot(N, L);
        float dayF = smoothstep(-0.10, 0.20, ndl);
        float water = smoothstep(1.5, 2.6, day.b/(max(day.r, day.g) + 0.004)) * (1.0 - smoothstep(0.12, 0.3, dot(day, vec3(0.3,0.59,0.11))));
        vec3 col = day * (0.012 + 1.35*pow(max(ndl, 0.0), 0.8));
        vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.0);
        col += vec3(1.0, 0.9, 0.75) * water * (pow(nh, 120.0)*1.4 + pow(nh, 14.0)*0.07) * smoothstep(0.0, 0.12, ndl);
        float nightF = 1.0 - smoothstep(-0.16, 0.04, ndl);
        col += texture2D(uNight, vUv).rgb * vec3(1.0, 0.74, 0.45) * 2.2 * nightF * uNightOn;
        float term = smoothstep(-0.12, 0.04, ndl) * (1.0 - smoothstep(0.04, 0.32, ndl));
        col *= mix(vec3(1.0), vec3(1.25, 0.82, 0.62), term*0.7);
        // graticule every 30 deg, equator and prime meridian brighter
        if (uGrid > 0.5) {
          float lon = vUv.x*360.0, lat = vUv.y*180.0;
          vec2 g = abs(fract(vec2(lon, lat)/30.0 + 0.5) - 0.5)*30.0;
          vec2 w = fwidth(vec2(lon, lat))*0.9;
          float line = 1.0 - min(smoothstep(0.0, w.x, g.x), smoothstep(0.0, w.y, g.y));
          float main = 1.0 - smoothstep(0.0, fwidth(lat)*1.2, abs(lat - 90.0));
          col += vec3(0.30, 0.55, 0.75) * (0.22*line + 0.25*main) * (0.35 + 0.65*dayF);
        }
        float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);
        col += vec3(0.16, 0.36, 0.85) * fres * (0.08 + 0.92*dayF) * 0.75;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mat.extensions = { derivatives: true };
  const mesh = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 160, 80)), mat);
  group.add(mesh);

  // atmosphere rim (inertial, it only depends on the Sun)
  const atmo = new THREE.Mesh(keep(new THREE.SphereGeometry(1.045, 96, 48)), keep(new THREE.ShaderMaterial({
    uniforms: { uSun: sunUniform },
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vP; void main(){ vec4 wp = modelMatrix*vec4(position,1.0); vP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }',
    fragmentShader: `uniform vec3 uSun; varying vec3 vP;
      void main(){
        vec3 ro = cameraPosition, rd = normalize(vP - ro);
        float tca = -dot(ro, rd);
        vec3 pc = ro + rd*max(tca, 0.0);
        float h = max(length(pc) - 1.0, 0.0);
        float dens = exp(-h/0.0095) * (1.0 - smoothstep(0.032, 0.045, h));
        float s = dot(normalize(pc), normalize(uSun));
        float day = smoothstep(-0.32, 0.22, s);
        vec3 col = mix(vec3(0.28, 0.55, 1.0), vec3(1.0, 0.5, 0.25), smoothstep(0.35, -0.15, s));
        gl_FragColor = vec4(col * dens * day * 1.4, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  atmo.renderOrder = 2;
  sky.add(atmo);

  // stars: deterministic so the sky does not change between visits (decoration, not a catalogue)
  {
    let s = 0x9e3779b9; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const N = 6000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
    const gal = new THREE.Vector3(0.45, 0.85, -0.28).normalize();
    const t1 = new THREE.Vector3(1, 0, 0).cross(gal).normalize(), t2 = gal.clone().cross(t1), v = new THREE.Vector3();
    const tints = [[0.7, 0.8, 1.0], [0.85, 0.9, 1.0], [1, 1, 1], [1, 0.95, 0.85], [1, 0.85, 0.7]];
    for (let i = 0; i < N; i++) {
      if (rnd() < 0.4) { const a = rnd() * Math.PI * 2, b = (rnd() + rnd() + rnd() - 1.5) * 0.18; v.copy(t1).multiplyScalar(Math.cos(a)).addScaledVector(t2, Math.sin(a)).addScaledVector(gal, b).normalize(); }
      else { v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); if (v.lengthSq() > 1 || v.lengthSq() < 0.01) { i--; continue; } v.normalize(); }
      v.multiplyScalar(400).toArray(pos, i * 3);
      const t = tints[Math.floor(rnd() * tints.length)], m = Math.pow(rnd(), 4);
      for (let k = 0; k < 3; k++) col[i * 3 + k] = t[k] * (0.3 + 0.7 * m);
      size[i] = 0.6 + m * 2.4;
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const stars = new THREE.Points(g, keep(new THREE.ShaderMaterial({
      uniforms: { uPx: { value: Math.min(2, window.devicePixelRatio || 1) } },
      vertexShader: 'attribute float aSize; uniform float uPx; varying vec3 vC; void main(){ vC=color; gl_PointSize=aSize*uPx; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vC; void main(){ float r=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,r); gl_FragColor=vec4(vC*a,1.0); }',
      vertexColors: true, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true,
    })));
    stars.renderOrder = -2; stars.frustumCulled = false;
    sky.add(stars);
  }
  // Sun disc and glow (direction is true, distance is a display choice)
  const sunCanvas = document.createElement('canvas'); sunCanvas.width = sunCanvas.height = 256;
  { const g = sunCanvas.getContext('2d'); const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    [[0, 'rgba(255,255,255,1)'], [0.06, 'rgba(255,250,235,1)'], [0.12, 'rgba(255,225,170,0.55)'], [0.35, 'rgba(255,190,120,0.12)'], [1, 'rgba(255,170,90,0)']].forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
  const sunTex = keep(new THREE.CanvasTexture(sunCanvas)); sunTex.colorSpace = THREE.SRGBColorSpace;
  const sunSprite = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: sunTex, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
  sunSprite.scale.setScalar(70); sunSprite.renderOrder = -1;
  sky.add(sunSprite);

  // imagery: global level 2, then night lights, then level 3
  let alive = true;
  const abort = new AbortController();
  const stale = () => !alive;
  const status = { imagery: 'procedural', tiles: 0 };
  const ready = (async () => {
    const n2 = await paintGlobal(LAYERS.day, 2, dayCanvas, { stale, signal: abort.signal });
    if (!alive) return status;
    if (n2 === 0) { paintProcedural(dayCanvas); dayTex.needsUpdate = true; status.imagery = 'offline'; return status; }
    dayTex.needsUpdate = true; status.imagery = 'gibs'; status.tiles = n2;
    status.tiles += await paintGlobal(LAYERS.night, 2, nightCanvas, { stale, signal: abort.signal }); if (!alive) return status; nightTex.needsUpdate = true;
    status.tiles += await paintGlobal(LAYERS.day, 3, dayCanvas, { stale, signal: abort.signal }); if (!alive) return status; dayTex.needsUpdate = true;
    status.tiles += await paintGlobal(LAYERS.night, 3, nightCanvas, { stale, signal: abort.signal }); if (!alive) return status; nightTex.needsUpdate = true;
    return status;
  })();

  return {
    group, sky, mesh, uniforms, sunUniform, sunSprite, status, ready,
    dispose() {
      alive = false; abort.abort();
      for (const d of disposables) d.dispose && d.dispose();
      dayCanvas.width = dayCanvas.height = 1; nightCanvas.width = nightCanvas.height = 1;
    },
  };
}

// procedural fallback: ocean shading, polar tint and a graticule; deliberately no invented coastlines
function paintProcedural(c) {
  const g = c.getContext('2d'), W = c.width, H = c.height;
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#c9d6e3'); gr.addColorStop(0.07, '#1d3c66'); gr.addColorStop(0.5, '#0d2b55'); gr.addColorStop(0.93, '#1d3c66'); gr.addColorStop(1, '#dfe7ef');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(140,180,220,0.35)'; g.lineWidth = Math.max(1, W / 2048);
  for (let lon = 0; lon <= 360; lon += 15) { const x = lon / 360 * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let lat = 0; lat <= 180; lat += 15) { const y = lat / 180 * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
}
