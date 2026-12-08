// Renderer, cameras, lights, environment and post-processing shared by the spacecraft and build views.
// mode 'space': Sun as a directional light, Earth below at true angular size (560 km altitude, from ctx.data.design.h_km),
// atmosphere rim, stars, earthshine; mode 'studio': integration-hall lighting on a dark floor.
// The spacecraft lives in `frame`, a group that turns the CAD frame (z nadir) into three.js y-up: CAD +z (nadir) is screen down.
// No em dash anywhere (project rule).
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { freeOrbit } from './freeorbit.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const NOISE = `
  float hash(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 7; i++){ s += a*noise(p); p = p*2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }`;

export function createStage(root, THREE, { mode = 'space', altitudeKm = 560, maxDpr = 1.5 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
  let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = mode === 'space' ? 1.0 : 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.localClippingEnabled = true;
  renderer.domElement.style.touchAction = 'none';
  root.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.domElement.style.position = 'absolute'; labels.domElement.style.inset = '0'; labels.domElement.style.pointerEvents = 'none';
  root.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.02, 300);
  camera.position.set(2.6, 1.3, 3.2);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.rotateSpeed = 0.55; controls.zoomSpeed = 0.9;
  // zoom limits [m from the target]: 0.25 reaches inside the vault; 30 leaves room to zoom out past the framings (the deployed iso
  // framing measured 13.6 m on a 404 px wide viewport, 2026-12-08, against the earlier limit of 14)
  controls.minDistance = 0.25; controls.maxDistance = 30;
  // free 360 degree turn in every direction (OrbitControls keeps zoom, pan and the limits above), and the "Reset view" button;
  // each view sets free.onReset to its own starting framing
  const free = freeOrbit(THREE, camera, controls, { speed: controls.rotateSpeed, mount: root });
  const frame = new THREE.Group(); frame.rotation.x = Math.PI / 2; scene.add(frame);

  const disposables = [];
  const sunDirCad = new THREE.Vector3(0, 1, 0);
  const sunW = new THREE.Vector3(0, 0, 1);
  const cadToWorldDir = (v, out = new THREE.Vector3()) => out.set(v.x, -v.z, v.y);

  // ------------------------------------------------ lights
  const sun = new THREE.DirectionalLight(0xfff4e6, mode === 'space' ? 3.3 : 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.0015;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0x0a1020, 0x5f86c0, mode === 'space' ? 0.35 : 0.0);
  scene.add(hemi);
  const amb = new THREE.AmbientLight(0x30405a, mode === 'space' ? 0.05 : 0.25);
  scene.add(amb);
  let fill = null, rim = null;
  // inspection light: a head light that follows the camera, for X-ray, section and exploded views where no sunlight reaches the
  // interior. Display only, not physical.
  const head = new THREE.DirectionalLight(0xffffff, 0);
  head.position.set(-0.6, 0.8, 1); camera.add(head); head.target.position.set(0, 0, -1); camera.add(head.target);
  scene.add(camera);
  const headAmb = new THREE.AmbientLight(0x8090a8, 0); scene.add(headAmb);
  if (mode === 'studio') {
    fill = new THREE.DirectionalLight(0xbfd6ff, 0.8); fill.position.set(-4, 2, -3); scene.add(fill);
    rim = new THREE.DirectionalLight(0xffe2c0, 0.7); rim.position.set(0, 3, -5); scene.add(rim);
  }

  // ------------------------------------------------ environment (reflections): Earth glow below, black sky above (space), or a room (studio)
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null, fillOn = false;
  const envScene = new THREE.Scene();
  const envMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uSun: { value: new THREE.Vector3(0, 0, 1) }, uLit: { value: 1 }, uRho: { value: 0.0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uSun; uniform float uLit; uniform float uRho; varying vec3 vD;
      void main(){ vec3 d = normalize(vD);
        float below = smoothstep(-uRho + 0.03, -uRho - 0.06, d.y);      // Earth disc below the horizon dip
        float day = clamp(dot(vec3(0.0,1.0,0.0), uSun) * 0.5 + 0.55, 0.0, 1.0);
        float side = clamp(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-4), normalize(vec3(uSun.x, 0.0, uSun.z) + 1e-4)) * 0.5 + 0.5, 0.0, 1.0);
        vec3 earth = mix(vec3(0.010,0.014,0.025), vec3(0.32,0.42,0.58), uLit * mix(0.25, 1.0, day) * mix(0.55, 1.0, side));
        vec3 sky = vec3(0.004,0.005,0.008);
        float limb = exp(-abs(d.y + uRho) * 40.0) * uLit;
        vec3 c = mix(sky, earth, below) + vec3(0.25,0.45,0.9) * limb * 0.6;
        gl_FragColor = vec4(c, 1.0); }`,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), envMat));
  disposables.push(envMat, envScene.children[0].geometry);
  // studio reflections for the inspection light (display only) and for the build view
  let roomRT = null;
  function roomEnv() {
    if (!roomRT) { const room = new RoomEnvironment(renderer); roomRT = pmrem.fromScene(room, 0.04); room.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    return roomRT.texture;
  }
  function rebuildEnv() {
    if (mode === 'space') { if (envRT) envRT.dispose(); envRT = pmrem.fromScene(envScene, 0, 0.1, 100); }
    scene.environment = mode === 'space' && !fillOn ? envRT.texture : roomEnv();
  }

  // ------------------------------------------------ background: Earth, atmosphere, stars, Sun (space mode); Earth radius = 1 unit
  const RE = 6371.0;
  const hRel = altitudeKm / RE;
  const rho = Math.asin(1 / (1 + hRel));                      // Earth angular radius seen from orbit [C]
  envMat.uniforms.uRho.value = Math.cos(rho);                 // horizon dip below the local horizontal, as sin(dip)
  const bg = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(34, 1, 0.0005, 400) };
  bg.camera.position.set(0, 1 + hRel, 0);
  const uSun = { value: new THREE.Vector3(0, 0, 1) };
  const uLitBg = { value: 1 };
  let earth = null, earthMat = null, atmo = null, stars = null, sunSprite = null;
  if (mode === 'space') {
    // the procedural Earth (decorative, not imagery) is baked once into an equirectangular texture; per frame only a sample and a
    // two-octave detail noise run, so the full-screen Earth costs little
    const SPH = 'vec3 sph(vec2 uv){ float ph = uv.x*6.2831853, th = (1.0 - uv.y)*3.1415927; return vec3(-cos(ph)*sin(th), cos(th), sin(ph)*sin(th)); }';
    const bakeW = Math.min(4096, renderer.capabilities.maxTextureSize), bakeH = bakeW / 2;
    const bakeRT = new THREE.WebGLRenderTarget(bakeW, bakeH, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    {
      const bm = new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `precision highp float; varying vec2 vUv; ${NOISE} ${SPH}
          void main(){
            vec3 p = sph(vUv);
            vec3 q = p*2.2 + vec3(fbm(p*3.0), fbm(p*3.0 + 7.1), fbm(p*3.0 + 3.3))*0.9;
            float h = fbm(q*1.6) + 0.12*fbm(p*40.0);
            float land = smoothstep(0.52, 0.56, h);
            float lat = abs(p.y);
            vec3 green = mix(vec3(0.08,0.14,0.05), vec3(0.22,0.21,0.10), fbm(p*18.0));
            vec3 desert = vec3(0.45,0.35,0.21);
            vec3 lcol = mix(green, desert, smoothstep(0.45, 0.7, fbm(p*6.0 + 2.0)) * (1.0 - smoothstep(0.55, 0.8, lat)));
            lcol = mix(lcol, vec3(0.85,0.88,0.92), smoothstep(0.86, 0.93, lat));
            vec3 ocean = mix(vec3(0.010,0.040,0.10), vec3(0.02,0.09,0.19), smoothstep(0.40, 0.52, h));
            vec3 albedo = mix(ocean, lcol, land);
            float cl = smoothstep(0.50, 0.80, fbm(p*9.0 + vec3(fbm(p*5.0)*1.5)));
            gl_FragColor = vec4(sqrt(albedo), cl);
          }`,
        depthTest: false, depthWrite: false,
      });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bm);
      const bs = new THREE.Scene(); bs.add(quad);
      const oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      renderer.setRenderTarget(bakeRT); renderer.render(bs, oc); renderer.setRenderTarget(null);
      quad.geometry.dispose(); bm.dispose();
    }
    earthMat = new THREE.ShaderMaterial({
      uniforms: { uSun, uLit: uLitBg, uTex: { value: bakeRT.texture } },
      vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vO; varying vec2 vUv;
        void main(){ vUv = uv; vO = position; vec4 wp = modelMatrix*vec4(position,1.0); vP = wp.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: `precision highp float; uniform vec3 uSun; uniform sampler2D uTex; varying vec3 vN; varying vec3 vP; varying vec3 vO; varying vec2 vUv;
        float hash(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){
          vec4 t = texture2D(uTex, vUv);
          vec3 albedo = t.rgb*t.rgb; float cl = t.a;
          vec3 p = normalize(vO);
          float det = noise(p*700.0)*0.6 + noise(p*1900.0)*0.4;
          float land = smoothstep(0.02, 0.06, albedo.r + albedo.g - albedo.b*0.8);
          albedo *= 0.82 + 0.36*det;
          cl = clamp(cl * (0.8 + 0.4*det), 0.0, 1.0);
          vec3 N = normalize(vN), L = normalize(uSun), V = normalize(cameraPosition - vP);
          float ndl = dot(N, L);
          vec3 col = albedo * (0.01 + 1.25*max(ndl, 0.0));
          col = mix(col, vec3(0.95) * (0.02 + 1.1*max(ndl, 0.0)), cl*0.8);
          vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.0);
          col += vec3(1.0,0.9,0.75) * (1.0 - land) * (1.0 - cl) * (pow(nh, 140.0)*1.4 + pow(nh, 16.0)*0.06) * smoothstep(0.0, 0.1, ndl);
          float night = 1.0 - smoothstep(-0.12, 0.02, ndl);
          float cluster = smoothstep(0.62, 0.8, noise(p*55.0));
          float cities = smoothstep(0.72, 0.95, det) * cluster * land * (1.0 - cl);
          col += vec3(1.0,0.72,0.4) * cities * night * 0.3;
          float term = smoothstep(-0.10, 0.04, ndl) * (1.0 - smoothstep(0.04, 0.3, ndl));
          col *= mix(vec3(1.0), vec3(1.25,0.8,0.6), term*0.6);
          float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
          col += vec3(0.16,0.36,0.85) * fres * smoothstep(-0.2, 0.3, ndl) * 0.6;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    earth = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 96), earthMat);
    earth.rotation.z = 1.9;   // start over mid latitudes [display]
    bg.scene.add(earth);
    disposables.push(bakeRT);
    atmo = new THREE.Mesh(new THREE.SphereGeometry(1.04, 128, 64), new THREE.ShaderMaterial({
      uniforms: { uSun }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vP; void main(){ vec4 wp = modelMatrix*vec4(position,1.0); vP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }',
      fragmentShader: `uniform vec3 uSun; varying vec3 vP;
        void main(){
          vec3 ro = cameraPosition, rd = normalize(vP - ro);
          float tca = -dot(ro, rd); vec3 pc = ro + rd*max(tca, 0.0);
          float d = length(pc); float h = max(d - 1.0, 0.0);
          float dens = exp(-h/0.0105) * (1.0 - smoothstep(0.03, 0.04, h));
          float s = dot(normalize(pc), normalize(uSun));
          float day = smoothstep(-0.3, 0.2, s);
          vec3 col = mix(vec3(0.28,0.55,1.0), vec3(1.0,0.5,0.25), smoothstep(0.3, -0.15, s));
          gl_FragColor = vec4(col * dens * day * 1.4, 1.0);
        }`,
    }));
    bg.scene.add(atmo);
    // stars: random directions, a magnitude-like size distribution; decorative, not a catalogue
    const N = 7000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), sz = new Float32Array(N);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      let x, y, z, l; do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; l = x * x + y * y + z * z; } while (l > 1 || l < 0.01);
      l = Math.sqrt(l); pos[i * 3] = x / l * 150; pos[i * 3 + 1] = y / l * 150 + 1 + hRel; pos[i * 3 + 2] = z / l * 150;
      const m = Math.pow(rnd(), 5), t = rnd();
      col[i * 3] = (0.75 + 0.25 * t) * (0.35 + 0.65 * m); col[i * 3 + 1] = (0.8 + 0.15 * t) * (0.35 + 0.65 * m); col[i * 3 + 2] = (1.0 - 0.2 * t) * (0.35 + 0.65 * m);
      sz[i] = 0.8 + m * 2.4;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3)); sg.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    stars = new THREE.Points(sg, new THREE.ShaderMaterial({
      uniforms: { uPx: { value: dpr } }, vertexColors: true, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aSize; uniform float uPx; varying vec3 vC; void main(){ vC = color; gl_PointSize = aSize*uPx; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5)*2.0; gl_FragColor = vec4(vC*smoothstep(1.0, 0.0, r), 1.0); }',
    }));
    stars.frustumCulled = false; stars.renderOrder = -2;
    bg.scene.add(stars);
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.05, 'rgba(255,252,240,1)'); gr.addColorStop(0.12, 'rgba(255,230,180,0.5)'); gr.addColorStop(0.4, 'rgba(255,200,140,0.08)'); gr.addColorStop(1, 'rgba(255,180,100,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const st = new THREE.CanvasTexture(c); st.colorSpace = THREE.SRGBColorSpace;
    sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: new THREE.Color(4, 3.8, 3.4) }));
    sunSprite.scale.setScalar(22); sunSprite.renderOrder = -1;
    bg.scene.add(sunSprite);
    disposables.push(earth.geometry, earthMat, atmo.geometry, atmo.material, sg, stars.material, st, sunSprite.material);
  } else {
    // studio: dark gradient backdrop, floor and a fine grid (the hall floor is 1 m below the bus centre, display only)
    const bgc = document.createElement('canvas'); bgc.width = 4; bgc.height = 256; const g = bgc.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#0d1522'); gr.addColorStop(0.6, '#070b13'); gr.addColorStop(1, '#04060b');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const bt = new THREE.CanvasTexture(bgc); bt.colorSpace = THREE.SRGBColorSpace; scene.background = bt; disposables.push(bt);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ color: '#0b0f16', metalness: 0.2, roughness: 0.85 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.62; floor.receiveShadow = true; scene.add(floor);
    const grid = new THREE.GridHelper(8, 80, 0x22324a, 0x152030); grid.position.y = -0.619; grid.material.transparent = true; grid.material.opacity = 0.55; scene.add(grid);
    disposables.push(floor.geometry, floor.material, grid.geometry, grid.material);
  }

  // ------------------------------------------------ post-processing: MSAA render target, restrained bloom at half resolution, ACES output
  // The background (Earth, atmosphere, stars, Sun) renders to its own half-float target at BG_SCALE of the canvas, without MSAA, and is
  // used as the main scene's background texture: one MSAA pass for the spacecraft only.
  const BG_SCALE = 0.6;
  const bgRT = mode === 'space' ? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true }) : null;
  if (bgRT) { scene.background = bgRT.texture; disposables.push(bgRT); }
  // The scene renders into a 4x MSAA target that is resolved once and copied into the composer's single-sample buffer; bloom and the
  // output pass then work on single-sample targets (on an M1, blending into and resolving MSAA half-float buffers cost about 10 ms a frame).
  class MSAAScenePass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
      this.ms = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
      this.mat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms), vertexShader: CopyShader.vertexShader, fragmentShader: CopyShader.fragmentShader, depthTest: false, depthWrite: false });
      this.quad = new FullScreenQuad(this.mat);
    }
    setSize(w, h) { this.ms.setSize(w, h); }
    render(r, writeBuffer, readBuffer) {
      r.setRenderTarget(this.ms); r.clear(); r.render(scene, camera);
      this.mat.uniforms.tDiffuse.value = this.ms.texture;
      r.setRenderTarget(this.renderToScreen ? null : readBuffer); this.quad.render(r);
    }
    dispose() { this.ms.dispose(); this.mat.dispose(); this.quad.dispose(); }
  }
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, rt);
  const mainPass = new MSAAScenePass();
  composer.addPass(mainPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), mode === 'space' ? 0.12 : 0.08, 0.55, 0.92);   // kept faint: no glow (site/DESIGN.md)
  const bloomSetSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => bloomSetSize(Math.max(2, Math.round(w * 0.5)), Math.max(2, Math.round(h * 0.5)));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let W = 1, H = 1;
  function resize(w, h) {
    W = Math.max(1, w); H = Math.max(1, h);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    composer.setPixelRatio(dpr); composer.setSize(W, H);
    if (bgRT) bgRT.setSize(Math.max(2, Math.round(W * dpr * BG_SCALE)), Math.max(2, Math.round(H * dpr * BG_SCALE)));
    labels.setSize(W, H);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    bg.camera.aspect = W / H; bg.camera.updateProjectionMatrix();
    if (typeof applyOffset === 'function') applyOffset();
  }

  // ------------------------------------------------ Sun: direction in the CAD frame, intensity (0 in eclipse), lit fraction for the Earth glow
  let shadowBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
  function placeSunLight() {
    const c = shadowBox.getCenter(new THREE.Vector3()), r = shadowBox.getSize(new THREE.Vector3()).length() / 2 + 0.05;
    sun.target.position.copy(c);
    sun.position.copy(c).addScaledVector(sunW, r + 2);
    const cam = sun.shadow.camera; cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 0.05; cam.far = 2 * r + 4; cam.updateProjectionMatrix();
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    renderer.shadowMap.needsUpdate = true;
  }
  let envTimer = 0, envDirty = true, lastLit = -1;
  function setSun(dirCad, lit = 1) {
    sunDirCad.copy(dirCad).normalize();
    cadToWorldDir(sunDirCad, sunW);
    sun.intensity = (mode === 'space' ? 3.3 : 2.4) * lit;
    uSun.value.copy(sunW); uLitBg.value = lit;
    envMat.uniforms.uSun.value.copy(sunW);
    // lit fraction of the Earth seen from orbit: cos of the Sun angle from the local vertical, clipped [display]
    const up = Math.max(0, Math.min(1, sunW.y * 0.5 + 0.5));
    envMat.uniforms.uLit.value = Math.max(0.05, up);
    hemi.intensity = mode === 'space' ? 0.08 + 0.4 * up : 0;
    if (sunSprite) { sunSprite.position.copy(sunW).multiplyScalar(120).add(bg.camera.position); sunSprite.visible = lit > 0.02; }
    placeSunLight();
    if (Math.abs(up - lastLit) > 0.02) { envDirty = true; lastLit = up; }
  }
  function setShadowBounds(boxWorld) { shadowBox.copy(boxWorld); placeSunLight(); }
  function setFill(on) {
    fillOn = !!on; head.intensity = fillOn ? 1.4 : 0; headAmb.intensity = fillOn ? 0.25 : 0;
    if (mode === 'space' && envRT) scene.environment = fillOn ? roomEnv() : envRT.texture;
  }
  // shift the projection centre so the target sits in the middle of the area the panels leave free (pixels from the canvas centre)
  let offX = 0, offY = 0;
  function applyOffset() {
    for (const cam of [camera, bg.camera]) { if (Math.abs(offX) < 1 && Math.abs(offY) < 1) cam.clearViewOffset(); else cam.setViewOffset(W, H, -offX, -offY, W, H); }
  }
  function setCentreOffset(dx, dy) { offX = dx; offY = dy; applyOffset(); }

  // ------------------------------------------------ frame timing (requestAnimationFrame deltas), adaptive pixel ratio
  const ft = []; let lastT = performance.now(), adaptT = 0;
  // one frame: background target, then the MSAA spacecraft pass, bloom and output
  function draw(dt) {
    bg.camera.quaternion.copy(camera.quaternion); bg.camera.fov = camera.fov; bg.camera.updateProjectionMatrix();
    if (earth) earth.rotation.z += dt * (2 * Math.PI / (95.86 * 60));   // ground scroll at one orbit per period [display]
    if (bgRT) { renderer.setRenderTarget(bgRT); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(bg.scene, bg.camera); renderer.setRenderTarget(null); }
    composer.render(dt);
  }
  // render cost measured synchronously (readPixels forces the GPU to finish): ms per frame at the given pixel ratios
  function bench(n = 30, ratios = [dpr]) {
    const gl = renderer.getContext(), px = new Uint8Array(4), out = {}, keep = dpr;
    for (const r of ratios) {
      dpr = r; resize(W, H);
      draw(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const t0 = performance.now(); for (let i = 0; i < n; i++) draw(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      out[r] = (performance.now() - t0) / n;
    }
    dpr = keep; resize(W, H);
    return out;
  }
  function render(dt) {
    const now = performance.now(); ft.push(now - lastT); lastT = now; if (ft.length > 240) ft.shift();
    free.update(dt);
    controls.update();
    if (envDirty && (now - envTimer > 250)) { rebuildEnv(); envDirty = false; envTimer = now; }
    draw(dt);
    labels.render(scene, camera);
    adaptT += dt;
    // lower the pixel ratio only when the page is visible and focused (a background tab's slow frames say nothing about the GPU)
    if (adaptT > 3 && ft.length >= 120 && document.visibilityState === 'visible' && document.hasFocus()) {
      adaptT = 0;
      const mean = ft.slice(-120).reduce((a, b) => a + b, 0) / 120;
      if (mean > 21 && dpr > 1.0) { dpr = Math.max(1.0, dpr - 0.25); resize(W, H); }
    }
  }
  function stats() {
    const a = ft.slice(-180); if (!a.length) return null;
    const mean = a.reduce((x, y) => x + y, 0) / a.length, s = [...a].sort((x, y) => x - y);
    return { fps: 1000 / mean, mean_ms: mean, p95_ms: s[Math.floor(0.95 * (s.length - 1))], n: a.length, dpr };
  }
  rebuildEnv();
  setSun(sunDirCad, 1);

  return {
    THREE, renderer, scene, camera, controls, free, frame, labels, composer, bloom, sun, bg, rho,
    get dpr() { return dpr; },
    resize, render, draw, bench, stats, setSun, setShadowBounds, setFill, setCentreOffset, cadToWorldDir,
    get fill() { return fillOn; },
    sunDirCad,
    dispose() {
      free.dispose();
      controls.dispose();
      composer.passes.forEach((p) => p.dispose && p.dispose());
      rt.dispose();
      if (envRT) envRT.dispose();
      if (roomRT) roomRT.dispose();
      pmrem.dispose();
      for (const d of disposables) d.dispose();
      sun.shadow.map && sun.shadow.map.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      labels.domElement.remove();
    },
  };
}
