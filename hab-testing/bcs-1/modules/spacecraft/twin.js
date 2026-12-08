// BCS-1 visual twin, v0.5 baseline (architecture A1): built from the CAD GLBs (assets/model/bcs1_stowed.glb, bcs1_deployed.glb; z up,
// metres, node names are CAD part ids; cad/bcs1_cad.py). Every part keeps its CAD position and size. Structure (bus panels, webs,
// closeouts, vault and lid, feet, plates, ring) uses the CAD solids, split by face for their finishes; the equipment boxes of the CAD
// are bounding volumes, so each visible one is replaced by representative geometry fitted INSIDE its CAD box (star tracker, thruster,
// torquers, antennas, sensors, boards). The wings and the radiator fin (three leaves since the O6a fin) move with kinematics_a1.js (port of
// cad/bcs1_layout.py wing_frames and radiator_frames), driven by the MuJoCo keyframes that the Deployment view plays (data.v05.keyframes). Usable by other views: buildTwin
// returns a group in the CAD frame (x velocity, y orbit normal, z nadir). No em dash anywhere (project rule).
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createMaterials, worldUV } from './materials.js';
import { makeA1, WING_SIDES } from './kinematics_a1.js';

export const SUBSYSTEMS = [
  { key: 'structure', label: 'Structure', color: '#9aa6b8' },
  { key: 'power', label: 'Power', color: '#ee9550' },
  { key: 'thermal', label: 'Thermal', color: '#e8707a' },
  { key: 'compute', label: 'Compute', color: '#a48ad2' },
  { key: 'adcs', label: 'ADCS', color: '#74a0d4' },
  { key: 'prop', label: 'Propulsion', color: '#d8b544' },
  { key: 'comms', label: 'Comms and C&DH', color: '#7fbf6c' },
  { key: 'mech', label: 'Mechanisms', color: '#e094aa' },
];

export function subsystemOf(id, bom) {
  if (/^(bus_panel|closeout|shear_web|vault_foot|mount_plate|mlb_ring|thruster_bracket)/.test(id)) return 'structure';
  if (/^rf_switch/.test(id)) return 'comms';
  if (/^(array_|battery|pcdu)/.test(id)) return 'power';
  if (/^(gpu_cold_plate|coolant_|loop_conductance|radiator_leaf)/.test(id)) return 'thermal';
  if (/^(gpu_card|host_board|compute_chassis|compute_vault|vault_)/.test(id)) return 'compute';
  if (/^(reaction_wheel|magnetorquer|star_tracker|sun_sensor|gnss)/.test(id)) return 'adcs';
  if (/^thruster_module/.test(id)) return 'prop';
  if (/^(comms_stack|diplexer|s_band|x_band|obc)/.test(id)) return 'comms';
  if (/^mech_/.test(id)) return 'mech';
  const row = (bom && bom.budget_row) || '';
  if (/ADCS/i.test(row)) return 'adcs';
  if (/Communications|OBC/i.test(row)) return 'comms';
  if (/Thruster/i.test(row)) return 'prop';
  if (/Solar|Battery|PCDU/i.test(row)) return 'power';
  if (/Radiator|Coolant|Loop|cold plate/i.test(row)) return 'thermal';
  if (/H100|Host|Compute|vault/i.test(row)) return 'compute';
  if (/mechanism/i.test(row)) return 'mech';
  return 'structure';
}

// Engineering role of each part, and whether the geometry is representative. Text only; every value is from docs/structure-study.md s11
// or the manifest, with its tag.
export function roleOf(id, L = {}, data = {}) {
  const R = (role, rep = false) => ({ role, representative: rep });
  const mm = (m, d = 0) => (Number.isFinite(m) ? (m * 1000).toFixed(d) : 'n/a');
  if (id === 'bus_panel_zm_interface') return R('Interface cap (-z): carries the MLB 15 in separation ring; the thruster exits through an opening in it and the two -z antennas sit inside the ring bore; inside, two rails carry the four vault posts. Outer face is the launch interface, left bare (finish [A]).');
  if (id === 'bus_panel_zp_nadir') return R('Nadir cap (+z): the two star tracker heads, the +z S-band and X-band antennas on stand-off frames, the sun sensors and the GNSS unit on its outer face; the four reaction wheels hang from the inner face. Outer layer drawn as aluminised MLI [A].');
  if (id.startsWith('bus_panel')) return R('Bus side wall, Al-honeycomb sandwich (0.5 mm skins, 25.4 mm core [A]): primary structure and equipment mounting face. The +-x walls carry the wing hold-downs and the -y wall the radiator hold-down; holes pass the hold-down rods and the two coolant lines. Outer blanket drawn as gold Kapton MLI [A].');
  if (id.startsWith('closeout')) return R('Edge close-out, Al L-profile along one of the 12 box edges: joins two sandwich panels.');
  if (id.startsWith('shear_web')) return R('Internal shear web (x-z plane) at y = +-115 mm with corner notches; the -y web passes the two coolant lines.');
  if (id === 'mlb_ring_satellite_side') return R('MLB 15 in separation ring, satellite side (upper assembly 0.667 kg [P]); the thruster exit and the two -z antennas sit inside its bore. Modelled as a thin tube of the right height and mass, not the product.');
  if (id === 'compute_vault') return R('Radiation vault tub: 5 mm Al wall [P design.json] with an outward flange and M4 inserts [A], around the GPU card, cold plate, host board and chassis. Closed by the bolted lid (structure study s10).');
  if (id === 'vault_lid') return R('Vault lid, cap and skirt [A]: 34 M4 screws on the flange and 4 dowels locate it (structure study s10). Lifts off in the exploded view.');
  if (id === 'vault_gasket') return R('Knitted Monel wire-mesh EMI gasket in the lid groove [A].');
  if (id === 'vault_lid_fasteners') return R('34 M4 socket head screws and inserts on the lid flange [A].');
  if (id === 'vault_lid_dowels') return R('Four dowel pins that locate the lid [A].');
  if (id.startsWith('vault_fitting')) return R('Coolant fitting on the lid: the pumped loop enters and leaves the vault here.');
  if (id.startsWith('vault_connector')) return R('Micro-D 51-pin bulkhead connector on the lid (15 g [A]).');
  if (id === 'vault_vent_baffle') return R('Vent baffle on the lid for depressurisation at launch [A].');
  if (/^vault_foot_rail/.test(id)) return R('Cap rail, 3 mm Al, 72.5 x 200 mm, on the inner face of the interface cap: carries two vault posts on 30 potted M4 inserts [A] (sim/struct_vault_posts.py; hand calculation, no finite-element run).');
  if (/^vault_foot_brace_\d$/.test(id)) {
    const VS = (data.v05 && data.v05.vault_support) || {}, ch = VS.variants && VS.chosen ? VS.variants[VS.chosen] : null, b0 = VS.variants && VS.variants.S0;
    const fr = (v) => (v && v.modal ? ['calculix', 'nastran95', 'mystran'].map((k) => (v.modal[k] ? v.modal[k].f_hz.toFixed(1) : 'n/a')).join(' / ') : 'n/a');
    return R(`Vault brace, fix ${VS.chosen || 'C18'} (${ch ? ch.description : 'props 18 x 1.0 mm'}, docs/structure-study.md s12.11): Al 7075 tube [A], one per vault post in the y-z plane, from a clip under the post flange to a cleat and 40 x 40 x 1 mm doubler on the shear web 10 mm above the cap [A]. ` +
      `Vault first mode ${fr(ch)} Hz (CalculiX / NASTRAN-95 / MYSTRAN) [C], was ${fr(b0)} Hz on the posts alone, against 100 Hz [A]; adds ${ch ? (1000 * ch.extra_cad_kg).toFixed(0) : 'n/a'} g of CAD parts [C from A]. The foot joint (clip, cleat, bonded doubler) is not designed and has no allowable [U].`);
  }
  if (id.startsWith('vault_foot')) return R('Vault stand-off post: round tube of 40 mm outer size and 0.8 mm wall, 56 mm end flanges with eight M4 bolts [A]. The posts lift the vault so that the thruster fits under it (sim/struct_vault_posts.py; hand calculation, no finite-element run).');
  if (/antenna_standoff$/.test(id)) return R('Stand-off frame under a +z antenna (5 mm S-band, 10 mm X-band [A]): it lifts the antenna until its 60 deg cone [A] clears the raised rear ends of the star tracker heads (structure study s11.10).');
  if (id.startsWith('mount_plate')) return R('Equipment mounting plate, 3 mm Al, footprint plus margin.');
  if (id === 'gpu_card_h100_nvl') return R('NVIDIA H100 NVL board with its heatsink replaced by the cold plate. Drawn as board, GPU package with HBM, power stages and edge connectors inside the 40 mm CAD envelope [A]; layout representative.', true);
  if (id === 'gpu_cold_plate') return R('Liquid cold plate on the GPU package (first link of the heat path: die to cold plate to loop). Drawn as a copper body with two ports.', true);
  if (id === 'host_board') return R('Host computer: CPU module, RAM and NVMe storage feeding the GPU. Layout representative.', true);
  if (id === 'compute_chassis') return R('Compute chassis tray and mounts: holds the card and the host board inside the vault (the card stand-offs are drawn with it).', true);
  if (id.startsWith('coolant_line')) return R('Coolant line, OD 8 mm, bend radius 24 mm [A]: from a lid fitting out through holes in the -y web and the -y wall.');
  if (id.startsWith('coolant_hose')) return R('Flexible coolant hose, OD 6 mm, bend radius 9 mm [U]: rises along the radiator hinge line, clear of the stowed and the deployed leaf. The jumper from the hose end to the leaf inlet is not modelled.');
  if (id === 'loop_conductance_switch') return R('Loop conductance switch, TCV-101 on sheet T002: a wax-element three-way valve that bypasses the radiator below 40 C and opens it fully above 52 C. Drawn representative.', true);
  if (id.startsWith('radiator_leaf')) {
    const n = L.N_RAD || 2, core = L.RAD_CORE, skin = L.RAD_SKIN;
    return R(`Radiator leaf ${id.slice(-1)} of ${n}: ${mm(L.RW, 0)} x ${mm(L.RH, 0)} x ${mm(L.RT, 0)} mm (Al skins ${mm(skin, 1)} mm, ${mm(core, 0)} mm core, ${Number.isFinite(L.RAD_KG_M2) ? L.RAD_KG_M2.toFixed(4) : 'n/a'} kg/m2 [C from A]), white paint both faces [A]. ` +
      `Fin O6a (docs/xcheck-thermal.md s10.1). Stowed as a ${n}-leaf stack on the -y face with a ${mm(L.RS0, 0)} mm stand-off and ${mm(L.RG, 0)} mm gaps; leaf 1 turns 90 deg about the root hinge at (x ${mm(L.RX, 0)}, y ${mm(L.RY1, 1)}) mm, then ${n - 1} fold hinge${n > 2 ? 's open' : ' opens'} 180 deg (Z-fold) into a fin in the plane x = ${mm(L.RX, 0)} mm, along -y.`);
  }
  if (id.startsWith('array_')) return R('Solar array panel 0.48 x 0.648 x 0.010 m: CFRP and honeycomb substrate, cells under coverglass on the face that points to +y once deployed (stowed: odd panels cells out, even panels cells in). Drilled for the hold-down rod. Cell layout representative [A].', true);
  if (/^mech_w[pm]_root_knuckles$/.test(id)) return R('Root hinge knuckle units, rigid with panel 1, on the root hinge axis at (x +-225, y 215) mm. Placeholder shape at the budget mass [A].', true);
  if (/root_bracket$/.test(id)) return R('Clevis bracket of the root hinge on the bus corner. Placeholder shape at the budget mass [A].', true);
  if (/^mech_w[pm]_hinge_\d$/.test(id)) return R('Panel hinge line, two units: barrels beyond the stack ends when stowed, straps on the sheet back face when deployed. The CAD holds the two states only, so the twin switches shape at half travel (display). Placeholder shapes at the budget mass [A].', true);
  if (/^mech_w[pm]_holddown$/.test(id)) return R('EBAD NEA 9102G hold-down (130 g, 17.8 kN release [P]): body 1.700 x 1.550 in with a two-hole flange [P], face-mounted on the inner face of the wall over its hard point; .250-28 UNJF rod through the stack, shown stowed only (the rod retracts at release).', true);
  if (/holddown$/.test(id)) return R('EBAD NEA 9100 hold-down (70 g, 6,000 N release [P]): body 38 x 44 mm [A], face-mounted on the inner face of the -y wall over its hard point; 5-40 UNC rod through the leaves, shown stowed only (the rod retracts at release).', true);
  if (/hardpoint$/.test(id)) return R('Through-wall hard point: Al 7075 bushing 20 mm OD through the 26.6 mm wall, bore of the release rod plus 1 mm, potted into the core to r 13 mm [A]; the preload crosses the wall through it in compression (docs/structure-study.md 12.12.4). Geometry of the joint FE (sim/holddown_joint_fe.py); 28 g on a wing wall, 30 g on the -y wall [C from A].', true);
  if (/cup$/.test(id)) return R('Cup on the outer panel or leaf that seats the hold-down rod [A]. Placeholder shape.', true);
  if (id === 'mech_rad_root_knuckles') return R('Radiator root hinge knuckles, rigid with leaf 1. Placeholder shape at the budget mass [A].', true);
  if (/^mech_rad_leaf_hinge(_\d)?$/.test(id)) { const j = +(id.match(/_(\d)$/) || [0, 1])[1]; return R(`Radiator fold hinge line ${j}, between leaf ${j} and leaf ${j + 1} (at the ${j % 2 ? '-x' : '+x'} end of leaf ${j}); the CAD holds the stowed and the deployed shape only, so the twin switches at half travel (display). Placeholder [A].`, true); }
  if (id === 'star_tracker') return R('Star tracker on the nadir cap. Optical head, baffle and electronics representative.', true);
  if (/^star_tracker_[a-z]$/.test(id)) return R(`Star tracker head ${id.slice(-1).toUpperCase()}: MDA Nano Star Tracker with the Mid Extension baffle, 0.45 kg, 170 x 85 x 70 mm [P datasheet; the box edge along the boresight is A], on the nadir cap at the ${id.endsWith('a') ? '+x edge, boresight pitched up 28 deg' : '-x edge, boresight opposite to head A, pitched down 28 deg'}. Field of view 10 x 12 deg, Sun exclusion 22 deg, Earth exclusion 15 deg [P]; the structure keep-out cone is 20 deg [A].${id.endsWith('b') ? ' Head B is blocked by the stowed -x stack and is not used before deployment.' : ''} Optical head, baffle and electronics representative.`, true);
  if (id.startsWith('reaction_wheel')) return R('Reaction wheel (RW4-0.4 class, 0.75 kg [P]) hung from the nadir cap; four in a pyramid, axes 54.74 deg from z [P]. Drawn as the CAD cylinder, 85 x 45 mm [A].', true);
  if (id.startsWith('magnetorquer')) return R('Magnetorquer rod (0.249 kg [P]), 100 x 20 x 20 mm [A], one per axis: wound ferromagnetic core for momentum unloading.', true);
  if (id.startsWith('sun_sensor')) return R('Coarse sun sensor on the nadir cap.', true);
  if (id === 'gnss_receiver') return R('GNSS unit on the nadir cap; antenna view not studied.', true);
  if (id === 's_band_antenna') return R('S-band patch antenna (TT&C) on the +z cap, on a 5 mm stand-off frame; field of view half-angle 60 deg [A] about +z. Switched with the -z S-band patch (docs/v05-antenna-pointing.md).', true);
  if (id === 'x_band_antenna') return R('X-band wide-beam patch (payload downlink) on the +z cap, on a 10 mm stand-off frame; field of view half-angle 60 deg [A] about +z. Switched with the -z X-band patch.', true);
  if (id === 's_band_antenna_mz') return R('S-band patch on the -z cap inside the MLB ring bore, beside the thruster; field of view half-angle 60 deg [A] about -z. Switched with the +z S-band patch by a latching RF switch.', true);
  if (id === 'x_band_antenna_mz') return R('Thin X-band patch on the -z cap inside the MLB ring bore (a thin unit because a thicker one reaches the thruster exit plane); field of view half-angle 60 deg [A] about -z. Switched with the +z X-band antenna.', true);
  if (/^rf_switch/.test(id)) return R('Latching SPDT RF switch (Radiall class, 44 g, 5.1 W during a 20 ms pulse, 0 W hold [P datasheet, docs/v05-antenna-pointing.md]): selects the +z or the -z antenna of its band.', true);
  if (id === 'comms_stack') return R('Radio stack (S-band, X-band, UHF modules) on the -y wall.', true);
  if (id === 'diplexer') return R('Diplexer and RF distribution on the -y wall.', true);
  if (id === 'obc') return R('On-board computer and supervisor (command and data handling) on the +y wall.', true);
  if (id === 'pcdu') return R('Power conditioning and distribution unit (200 x 40 x 150 mm [A]) in the +y bay.', true);
  if (id === 'battery') return R('Li-ion battery for eclipse ride-through.', true);
  if (id === 'thruster_module') return R('ThrustMe NPT30-I2 1.5U iodine thruster, 1.7 kg wet [P datasheet], box 93 x 93 x 155 mm, recessed through the interface (-z) cap inside the MLB ring and under the vault. It exhausts along -z, so the thrust is along +z; its axis is placed on the deployed all-mass CG (check C4, CG overlay). Burns fall in the SLEE-V noon segment with no roll (data/v05_placement.json). Body, exit and neutraliser drawn representative.', true);
  if (id === 'thruster_bracket') return R('Bracket frame of the thruster at the interface cap (0.1 kg budget); not designed.');
  return R('Part of the CAD assembly, drawn as its CAD solid.');
}

const SIDE_FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];

// ---------------------------------------------------------------- CAD loading
export async function loadCad(THREE, ctx) {
  const loader = new GLTFLoader();
  // the keyframes named by the bundle (sim/build_site_data.py: the three-leaf run, data/deploy_keyframes_v05b.json)
  const kfPath = (ctx.data && ctx.data.v05 && ctx.data.v05.keyframes) || 'data/deploy_keyframes_v05b.json';
  const one = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));
  const [st, dp, keyframes] = await Promise.all([one(ctx.asset('assets/model/bcs1_stowed.glb')), one(ctx.asset('assets/model/bcs1_deployed.glb')),
    fetch(ctx.asset(kfPath)).then((r) => { if (!r.ok) throw new Error(`${kfPath}: HTTP ${r.status}`); return r.json(); })]);
  const take = (gltf) => {
    const map = new Map();
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      g.computeBoundingBox();
      map.set(o.name, { geometry: g, box: g.boundingBox.clone() });
    });
    gltf.scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material) o.material.dispose(); } });
    return map;
  };
  return { stowed: take(st), deployed: take(dp), keyframes };
}

// ---------------------------------------------------------------- geometry kit (absolute CAD coordinates)
function makeKit(THREE) {
  const items = [];
  const D90 = Math.PI / 2;
  const k = {
    items,
    add(mat, geo, uvScale) { if (uvScale) worldUV(THREE, geo, uvScale); items.push({ mat, geo, uvScale }); return geo; },
    box(mat, sx, sy, sz, cx, cy, cz, uvScale) { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(cx, cy, cz); return k.add(mat, g, uvScale); },
    // only some faces of a box ('px','nx','py','ny','pz','nz'); returns a non-indexed geometry
    faces(mat, sx, sy, sz, cx, cy, cz, list, uvScale, uvMul) {
      const b = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
      const parts = [];
      b.groups.forEach((gr, i) => {
        if (!list.includes(SIDE_FACES[i])) return;
        const g = new THREE.BufferGeometry();
        for (const name of ['position', 'normal', 'uv']) {
          const a = b.attributes[name];
          g.setAttribute(name, new THREE.BufferAttribute(a.array.slice(gr.start * a.itemSize, (gr.start + gr.count) * a.itemSize), a.itemSize));
        }
        parts.push(g);
      });
      b.dispose();
      const g = parts.length > 1 ? mergeGeometries(parts) : parts[0];
      if (parts.length > 1) parts.forEach((p) => p.dispose());
      if (uvMul) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, uvMul.swap ? v * uvMul.u : u * uvMul.u, uvMul.swap ? u * uvMul.v : v * uvMul.v); } }
      g.translate(cx, cy, cz);
      return k.add(mat, g, uvScale);
    },
    // cylinder along axis 'x' | 'y' | 'z'
    cyl(mat, r, h, axis, cx, cy, cz, seg = 24, rTop, open = false, uvScale) {
      const g = new THREE.CylinderGeometry(rTop === undefined ? r : rTop, r, h, seg, 1, open);
      if (axis === 'x') g.rotateZ(-D90); else if (axis === 'z') g.rotateX(D90);
      g.translate(cx, cy, cz);
      return k.add(mat, g, uvScale);
    },
    torus(mat, R, r, axis, cx, cy, cz) {
      const g = new THREE.TorusGeometry(R, r, 8, 28);
      if (axis === 'x') g.rotateY(D90); else if (axis === 'y') g.rotateX(D90);
      g.translate(cx, cy, cz);
      return k.add(mat, g);
    },
    raw(mat, geo, flat = true, uvScale) {
      let g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const n of Object.keys(g.attributes)) if (n !== 'position') g.deleteAttribute(n);
      if (flat) g.computeVertexNormals();
      if (!uvScale) uvScale = 4;
      return k.add(mat, g, uvScale);
    },
  };
  return k;
}

// merge kit items per material into meshes
function bakeKit(THREE, kit, partId) {
  const by = new Map();
  for (const { mat, geo } of kit.items) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
    g.groups = [];
    if (g !== geo) geo.dispose();
    if (!by.has(mat)) by.set(mat, []);
    by.get(mat).push(g);
  }
  const meshes = [];
  for (const [mat, list] of by) {
    const geo = list.length > 1 ? mergeGeometries(list, false) : list[0];
    if (list.length > 1) list.forEach((g) => g.dispose());
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.partId = partId; mesh.userData.mat = mat;
    meshes.push(mesh);
  }
  return meshes;
}

// Split the triangles of a CAD solid (a layered sandwich, possibly drilled) by face, for per-face finishes: the faces normal to the thin
// axis `ax` at its two extremes (lo, hi), side faces whose centre lies within `band` of the mid-plane (the core), and the other side
// faces. Faces normal to the thin axis that are not at an extreme are internal layer boundaries and are dropped (they are hidden).
function splitFaces(THREE, geo, ax, band) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const P = g.attributes.position.array;
  let lo = Infinity, hi = -Infinity;
  for (let i = ax; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); }
  const mid = (lo + hi) / 2, tol = 1e-4, out = { lo: [], hi: [], core: [], side: [] };
  for (let i = 0; i < P.length; i += 9) {
    const ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], nl = Math.hypot(n[0], n[1], n[2]) || 1;
    const ca = (P[i + ax] + P[i + 3 + ax] + P[i + 6 + ax]) / 3;
    let key = null;
    if (Math.abs(n[ax]) / nl > 0.99) key = Math.abs(ca - hi) < tol ? 'hi' : Math.abs(ca - lo) < tol ? 'lo' : null;
    else key = Math.abs(ca - mid) < band ? 'core' : 'side';
    if (key) for (let j = 0; j < 9; j++) out[key].push(P[i + j]);
  }
  if (g !== geo) g.dispose();
  const mk = (arr) => { if (!arr.length) return null; const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); b.computeVertexNormals(); return b; };
  return { lo: mk(out.lo), hi: mk(out.hi), core: mk(out.core), side: mk(out.side) };
}

// ---------------------------------------------------------------- the twin
export function buildTwin(THREE, renderer, cad, data, opts = {}) {
  const L = data.layout;
  const K = makeA1(THREE, L, cad.keyframes);
  const lib = createMaterials(THREE, renderer);
  const M = lib.m;
  const root = new THREE.Group();
  root.name = 'BCS-1 twin (CAD frame: x velocity, y orbit normal, z nadir)';
  const parts = new Map();
  const bomByPart = new Map();
  for (const it of (data.bom && data.bom.items) || []) for (const pid of it.part_ids) bomByPart.set(pid, it);
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const size = (b) => b.getSize(new THREE.Vector3());
  const ctr = (b) => b.getCenter(new THREE.Vector3());

  // explode: a mount offset (the panel the part is attached to) plus a local lift [display only]
  const MOUNT = { cap: v3(0, 0, -0.30), nadir: v3(0, 0, 0.55), xp: v3(0.42, 0, 0), xm: v3(-0.42, 0, 0), yp: v3(0, 0.42, 0), ym: v3(0, -0.42, 0), none: v3(0, 0, 0) };
  // kinematic matrices at the CAD deployed state (the last keyframe), inverted: they carry deployed CAD geometry into the body frame
  const FEND = K.frames(K.endAngles), KendInv = {};
  for (const b of K.BODIES) KendInv[b] = K.kinMatrix(b, FEND[b]).invert();

  function addPart(id, kit, extra = {}) {
    const node = new THREE.Group();
    node.name = id; node.matrixAutoUpdate = false;
    const meshes = bakeKit(THREE, kit, id);
    meshes.forEach((m) => node.add(m));
    root.add(node);
    const cs = cad.stowed.get(id), cd = cad.deployed.get(id);
    const p = Object.assign({
      id, node, meshes, sub: subsystemOf(id, bomByPart.get(id)), info: roleOf(id, L, data), bom: bomByPart.get(id) || null,
      box0: cs ? cs.box.clone() : null, boxDep: cd ? cd.box.clone() : null, body: null, swap: null,
      kin: new THREE.Matrix4(), explode: v3(0, 0, 0), extra: v3(0, 0, 0), userHidden: false, exterior: false, ghost: false, visible: true, children: [],
    }, extra);
    parts.set(id, p);
    return p;
  }
  const kitOf = () => makeKit(THREE);
  const B0 = (id) => cad.stowed.get(id).box;
  const rawPart = (id, mat, uv, extra) => { const cs = cad.stowed.get(id); if (!cs) return null; const k = kitOf(); k.raw(mat, cs.geometry, true, uv); return addPart(id, k, extra); };

  // ------------------------------------------------ bus panels: the CAD sandwich (with its holes), outer face blanket, inner skin, core edges
  function sandwichPanel(id, outerMat, mount) {
    const cs = cad.stowed.get(id); if (!cs) return;
    const s = size(cs.box), c = ctr(cs.box);
    const ax = s.x < s.y && s.x < s.z ? 0 : (s.y < s.z ? 1 : 2);
    const sg = Math.sign(c.getComponent(ax)) || 1;
    const sp = splitFaces(THREE, cs.geometry, ax, L.BUS_CORE / 2);
    const k = kitOf();
    const outer = sg > 0 ? sp.hi : sp.lo, inner = sg > 0 ? sp.lo : sp.hi;
    if (outer) k.add(outerMat, outer, outerMat === M.machined ? 3 : 1.6);
    if (inner) k.add(M.interior, inner, 2);
    if (sp.core) k.add(M.honeycomb, sp.core, 18);
    if (sp.side) k.add(M.skinAl, sp.side, 6);
    addPart(id, k, { explode: MOUNT[mount].clone(), exterior: true });
  }
  sandwichPanel('bus_panel_zm_interface', M.machined, 'cap');
  sandwichPanel('bus_panel_zp_nadir', M.mliSilver, 'nadir');
  sandwichPanel('bus_panel_xp', M.mliGold, 'xp');
  sandwichPanel('bus_panel_xm', M.mliGold, 'xm');
  sandwichPanel('bus_panel_yp', M.mliGold, 'yp');
  sandwichPanel('bus_panel_ym', M.mliGold, 'ym');
  // shear webs: 0.3 mm skins + 15 mm core, with their notches and coolant holes
  for (const id of ['shear_web_yp', 'shear_web_ym']) {
    const cs = cad.stowed.get(id); if (!cs) continue;
    const sp = splitFaces(THREE, cs.geometry, 1, L.WEB_CORE / 2), k = kitOf();
    for (const g of [sp.lo, sp.hi, sp.side]) if (g) k.add(M.anodGrey, g, 6);
    if (sp.core) k.add(M.honeycomb, sp.core, 18);
    addPart(id, k, { explode: v3(0, Math.sign(ctr(cs.box).y) * 0.2, 0), exterior: true });
  }
  // closeouts: the CAD L-profiles
  for (const [id, cs] of cad.stowed) {
    if (!id.startsWith('closeout')) continue;
    const k = kitOf(); k.raw(M.alodine, cs.geometry, true, 8);
    const m = id.match(/closeout_([xyz])_([mp])([xyz])([mp])([xyz])/);
    const e = v3(0, 0, 0);
    if (m) { e.setComponent('xyz'.indexOf(m[3]), (m[2] === 'p' ? 1 : -1) * 0.3); e.setComponent('xyz'.indexOf(m[5]), (m[4] === 'p' ? 1 : -1) * 0.3); }
    addPart(id, k, { explode: e, exterior: true });
  }

  // ------------------------------------------------ compute vault (tub and bolted lid, structure study s10) and contents: CAD solids
  rawPart('compute_vault', M.machined, 3, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.1)), exterior: true, ghostable: 'vault' });
  rawPart('vault_lid', M.machined, 3, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.72)), exterior: true, ghostable: 'vault' });
  rawPart('vault_gasket', M.stainless, 20, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.66)) });
  rawPart('vault_lid_fasteners', M.stainless, 20, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.8)) });
  rawPart('vault_lid_dowels', M.stainless, 20, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.69)) });
  for (const id of ['vault_fitting_coolant_A', 'vault_fitting_coolant_B', 'vault_vent_baffle']) rawPart(id, M.stainless, 20, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.76)) });
  for (const id of ['vault_connector_1', 'vault_connector_2']) rawPart(id, M.anodBlack, 20, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.76)) });
  for (let i = 1; i <= 4; i++) {
    const id = 'vault_foot_' + i, cs = cad.stowed.get(id), k = kitOf();
    k.raw(M.anodGrey, cs.geometry, true, 10);
    addPart(id, k, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.05)) });
  }
  // vault braces (support fix C18, structure study s12.11): the CAD tubes with their clips and cleats, exploded with the posts
  for (let i = 1; i <= 4; i++) rawPart('vault_foot_brace_' + i, M.machined, 10, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.05)) });
  // compute chassis: pocketed tray plus the card stand-offs (the budget row is "Compute chassis and mounts")
  {
    const id = 'compute_chassis', b = B0(id), s = size(b), c = ctr(b), k = kitOf();
    k.box(M.anodGrey, s.x, s.y, s.z * 0.5, c.x, c.y, b.min.z + s.z * 0.25, 6);
    for (const sy of [-1, 1]) k.box(M.anodGrey, s.x, 0.012, s.z * 0.5, c.x, c.y + sy * (s.y / 2 - 0.006), b.max.z - s.z * 0.25, 6);
    for (let i = -2; i <= 2; i++) k.box(M.anodGrey, 0.006, s.y - 0.024, s.z * 0.5, c.x + i * s.x / 5, c.y, b.max.z - s.z * 0.25, 6);
    const card = B0('gpu_card_h100_nvl');
    const pcbBottom = card.max.z - 0.0085;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.cyl(M.stainless, 0.0035, pcbBottom - b.max.z, 'z', sx * 0.115, sy * 0.042, (pcbBottom + b.max.z) / 2, 12);
    addPart(id, k, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.2)) });
  }
  // H100 NVL card: PCB 8.5 mm below the cold plate face, package + 6 HBM + die touching the plate, power stages, edge fingers, NVLink bridges
  {
    const id = 'gpu_card_h100_nvl', b = B0(id), s = size(b), c = ctr(b), k = kitOf();
    const zt = b.max.z, pcbT = 0.002, pz = zt - 0.0065 - pcbT / 2;
    k.box(M.pcbGreen, s.x, s.y, pcbT, c.x, c.y, pz, 3.5);
    k.box(M.goldPlate, 0.09, 0.008, pcbT * 1.02, c.x - 0.04, b.min.y + 0.004, pz);                                 // PCIe x16 fingers
    for (let i = 0; i < 3; i++) k.box(M.connector, 0.022, 0.006, 0.006, c.x - 0.03 + i * 0.03, b.max.y - 0.004, pz + 0.004);   // NVLink bridge connectors
    const gx = c.x + 0.02;
    k.box(M.pcbGreen, 0.062, 0.056, 0.002, gx, c.y, zt - 0.0065 + 0.001, 20);                                     // package substrate
    k.box(M.die, 0.028, 0.030, 0.0035, gx, c.y, zt - 0.0005 - 0.00175);                                          // GH100 die (CoWoS)
    for (const sx of [-1, 1]) for (const iy of [-1, 0, 1]) k.box(M.hbm, 0.011, 0.0095, 0.0032, gx + sx * 0.0215, c.y + iy * 0.0105, zt - 0.0008 - 0.0016);
    k.box(M.chip, 0.002, 0.04, 0.0003, gx, c.y, zt - 0.00015);                                                   // TIM line
    for (let i = 0; i < 8; i++) for (const sy of [-1, 1]) k.box(M.ferrite, 0.009, 0.009, 0.005, b.min.x + 0.018 + i * 0.011, c.y + sy * 0.024, pz + pcbT / 2 + 0.0025);
    for (let i = 0; i < 6; i++) k.box(M.chip, 0.006, 0.006, 0.0012, b.min.x + 0.02 + i * 0.012, c.y, pz + pcbT / 2 + 0.0006);
    for (let i = 0; i < 4; i++) k.box(M.chip, 0.012, 0.008, 0.0015, c.x + 0.075 + (i % 2) * 0.018, c.y + (i < 2 ? -1 : 1) * 0.02, pz + pcbT / 2 + 0.00075);
    k.box(M.anodBlack, s.x - 0.01, s.y - 0.012, 0.0025, c.x, c.y, pz - pcbT / 2 - 0.00125, 6);                     // back stiffener plate
    addPart(id, k, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.3)) });
  }
  {
    const id = 'gpu_cold_plate', b = B0(id), s = size(b), c = ctr(b), k = kitOf();
    k.box(M.copper, s.x, s.y, s.z * 0.75, c.x, c.y, b.min.z + s.z * 0.375, 8);
    k.box(M.nickel, s.x - 0.006, s.y - 0.006, s.z * 0.25, c.x, c.y, b.max.z - s.z * 0.125, 8);
    for (const sx of [-1, 1]) { k.cyl(M.stainless, 0.007, 0.0025, 'z', c.x + sx * 0.1, c.y, b.max.z - 0.00125, 20); k.cyl(M.anodBlack, 0.0035, 0.0027, 'z', c.x + sx * 0.1, c.y, b.max.z - 0.00125, 12); }
    for (let i = 0; i < 6; i++) for (const sy of [-1, 1]) k.cyl(M.stainless, 0.002, 0.0005, 'z', b.min.x + 0.02 + i * (s.x - 0.04) / 5, c.y + sy * (s.y / 2 - 0.006), b.max.z + 0.00025 - 0.0005, 8);
    addPart(id, k, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.4)) });
  }
  {
    const id = 'host_board', b = B0(id), s = size(b), c = ctr(b), k = kitOf();
    const pz = b.min.z + 0.003;
    k.box(M.pcbBlack, s.x, s.y, 0.0016, c.x, c.y, pz, 4);
    k.box(M.chip, 0.04, 0.04, 0.003, c.x - 0.045, c.y, pz + 0.0023);
    k.box(M.machined, 0.034, 0.034, 0.0012, c.x - 0.045, c.y, pz + 0.0044);
    for (let i = 0; i < 2; i++) { k.box(M.pcbGreen, 0.068, 0.03, 0.0012, c.x + 0.04, c.y - 0.022 + i * 0.044, pz + 0.006 + i * 0.006, 6); for (let j = 0; j < 4; j++) k.box(M.chip, 0.011, 0.008, 0.0012, c.x + 0.015 + j * 0.017, c.y - 0.022 + i * 0.044, pz + 0.0072 + i * 0.006); }
    k.box(M.pcbBlack, 0.08, 0.022, 0.0012, c.x - 0.02, c.y + 0.03, pz + 0.004, 6);
    k.box(M.white, 0.05, 0.016, 0.0002, c.x - 0.02, c.y + 0.03, pz + 0.0047);
    k.box(M.connector, 0.012, 0.03, 0.008, b.max.x - 0.008, c.y, pz + 0.0048);
    addPart(id, k, { explode: MOUNT.cap.clone().add(v3(0, 0, 0.5)) });
  }
  // coolant: two OD 8 mm lines from the lid fittings out through the -y web and wall, then two flexible hoses up the radiator hinge line
  for (const id of ['coolant_line_a', 'coolant_line_b']) rawPart(id, M.machined, 20, { explode: v3(0, -0.22, 0.12) });
  for (const id of ['coolant_hose_a', 'coolant_hose_b']) rawPart(id, M.stainless, 30, { explode: v3(0, -0.46, 0), rad: true });
  {
    const id = 'loop_conductance_switch', b = B0(id), s = size(b), c = ctr(b), k = kitOf();
    k.cyl(M.stainless, 0.016, s.y - 0.01, 'y', c.x, c.y, c.z + 0.005, 24);
    k.cyl(M.machined, 0.02, 0.012, 'y', c.x, b.max.y - 0.006, c.z + 0.005, 24);
    for (const [dy, dz] of [[-0.02, 0.018], [0.0, 0.018], [0.02, -0.012]]) k.cyl(M.stainless, 0.006, 0.014, 'z', c.x, c.y + dy, c.z + dz + Math.sign(dz) * 0.005, 16);
    k.box(M.anodGrey, s.x * 0.12, s.y, s.z, b.max.x - s.x * 0.06, c.y, c.z, 10);
    addPart(id, k, { explode: MOUNT.xp.clone().add(v3(-0.08, 0, 0)) });
  }

  // ------------------------------------------------ avionics boxes (black anodised housings with connectors, fitted to the CAD box)
  function eBox(id, conFace, mount, lift, kind, finish) {
    const b = B0(id), s = size(b), c = ctr(b), k = kitOf();
    const ax = 'xyz'.indexOf(conFace[1]), sg = conFace[0] === 'p' ? 1 : -1;
    const inset = 0.006, body = s.clone(); body.setComponent(ax, s.getComponent(ax) - inset);
    const bc = c.clone(); bc.setComponent(ax, c.getComponent(ax) - sg * inset / 2);
    const skin = kind === 'battery' ? M.battery : (finish || M.anodBlack);
    k.box(skin, body.x, body.y, body.z, bc.x, bc.y, bc.z, 8);
    // cooling or stiffening ribs on the two faces normal to the longest in-face axis
    const free = [0, 1, 2].filter((a) => a !== ax);
    const along = s.getComponent(free[0]) > s.getComponent(free[1]) ? free[0] : free[1];
    const other = free.find((a) => a !== along);
    const nR = Math.max(2, Math.floor(s.getComponent(along) / 0.02));
    for (let i = 1; i < nR; i++) for (const so of [-1, 1]) {
      const pc = bc.clone(); pc.setComponent(along, b.min.getComponent(along) + i * s.getComponent(along) / nR); pc.setComponent(other, c.getComponent(other) + so * (s.getComponent(other) / 2 - 0.0012));
      const rs = v3(0, 0, 0); rs.setComponent(along, 0.0025); rs.setComponent(other, 0.0024); rs.setComponent(ax, body.getComponent(ax) * 0.8);
      k.box(skin, rs.x, rs.y, rs.z, pc.x, pc.y, pc.z);
    }
    // connectors on the connector face, within the inset
    const nC = kind === 'stack' ? 3 : Math.max(1, Math.min(4, Math.floor(s.getComponent(along) / 0.04)));
    for (let i = 0; i < nC; i++) {
      const pc = c.clone(); pc.setComponent(ax, c.getComponent(ax) + sg * (s.getComponent(ax) / 2 - inset / 2));
      pc.setComponent(along, b.min.getComponent(along) + (i + 0.5) * s.getComponent(along) / nC);
      const cs = v3(0, 0, 0); cs.setComponent(ax, inset); cs.setComponent(along, Math.min(0.03, s.getComponent(along) / nC * 0.6)); cs.setComponent(other, Math.min(0.012, s.getComponent(other) * 0.5));
      k.box(M.goldPlate, cs.x, cs.y, cs.z, pc.x, pc.y, pc.z);
      const sh = cs.clone().multiplyScalar(1); sh.setComponent(ax, inset * 0.6); sh.setComponent(along, cs.getComponent(along) * 1.18); sh.setComponent(other, cs.getComponent(other) * 1.4);
      const ps = pc.clone(); ps.setComponent(ax, c.getComponent(ax) + sg * (s.getComponent(ax) / 2 - inset * 0.7));
      k.box(M.stainless, sh.x, sh.y, sh.z, ps.x, ps.y, ps.z);
    }
    if (kind === 'stack') for (let i = 1; i < 3; i++) { const pc = bc.clone(); pc.setComponent(2, b.min.z + i * s.z / 3); k.box(M.anodGrey, body.x + 0.001, body.y + 0.001, 0.003, pc.x, pc.y, pc.z); }
    if (kind === 'battery') {
      const nx = Math.max(1, Math.floor((s.x - 0.008) / 0.023)), ny = Math.max(1, Math.floor((s.y - 0.008) / 0.023));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) k.cyl(M.cellTop, 0.0092, 0.002, 'z', c.x + (i - (nx - 1) / 2) * 0.023, c.y + (j - (ny - 1) / 2) * 0.023, b.max.z - 0.001, 16);
    }
    if (kind === 'led') { const pc = c.clone(); pc.setComponent(ax, c.getComponent(ax) + sg * (s.getComponent(ax) / 2 - inset + 0.0006)); pc.setComponent(along, b.max.getComponent(along) - 0.008); k.box(M.led, 0.003, 0.003, 0.003, pc.x, pc.y, pc.z); }
    return addPart(id, k, { explode: MOUNT[mount].clone().add(lift) });
  }
  // the wall a box sits on is the side of its CAD mount plate (mount_plate_<id>); connectors face away from it. Without a plate the
  // nearest bus face is used. So a unit that moves bay in the CAD is drawn correctly without editing this file.
  const FACE_MOUNT = { px: 'xp', nx: 'xm', py: 'yp', ny: 'ym', pz: 'nadir', nz: 'cap' };
  function seat(id) {
    const c = ctr(B0(id)), pl = cad.stowed.get('mount_plate_' + id);
    let d;
    if (pl) d = ctr(pl.box).sub(c);
    else { const h = [L.BX / 2, L.BY / 2, L.BZ / 2], q = [c.x, c.y, c.z].map((v, i) => Math.abs(v) / h[i]); const a = q.indexOf(Math.max(...q)); d = v3(0, 0, 0); d.setComponent(a, Math.sign([c.x, c.y, c.z][a]) || 1); }
    const a = [Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)], ax = a.indexOf(Math.max(...a)), sg = Math.sign(d.getComponent(ax)) || 1, key = 'xyz'[ax];
    const lift = v3(0, 0, 0); lift.setComponent(ax, -sg * 0.08);
    return { conFace: (sg > 0 ? 'n' : 'p') + key, mount: FACE_MOUNT[(sg > 0 ? 'p' : 'n') + key], lift };
  }
  const AVIONICS = { obc: ['led', M.anodGrey], pcdu: [null, M.alodine], comms_stack: ['stack', M.anodGrey], diplexer: [null, M.alodine], battery: ['battery', null], rf_switch_s: [null, M.stainless], rf_switch_x: [null, M.stainless] };
  for (const [id, [kind, fin]] of Object.entries(AVIONICS)) { if (!cad.stowed.has(id)) continue; const st = seat(id); eBox(id, st.conFace, st.mount, st.lift, kind, fin); }
  for (const [cs] of cad.stowed) {
    if (!cs.startsWith('mount_plate')) continue;
    const id = cs, k = kitOf(); k.raw(M.alodine, cad.stowed.get(id).geometry, true, 8);
    const host = id.replace('mount_plate_', '').replace(/_standoff$/, '');
    let mount = 'cap', lift = v3(0, 0, 0.04);
    if (cad.stowed.has(host)) { const st = seat(host); mount = st.mount; lift = st.lift.clone().multiplyScalar(0.4); }
    addPart(id, k, { explode: MOUNT[mount].clone().add(lift) });
  }

  // ------------------------------------------------ ADCS
  for (let i = 1; i <= 4; i++) rawPart('reaction_wheel_' + i, M.anodBlack, 12, { explode: MOUNT.nadir.clone().add(v3(0, 0, -0.16)) });
  for (const ax of ['x', 'y', 'z']) {
    const id = 'magnetorquer_' + ax, b = B0(id), s = size(b), c = ctr(b), k = kitOf();
    const L0 = s[ax], r = Math.min(...['x', 'y', 'z'].filter((a) => a !== ax).map((a) => s[a])) / 2;
    const g = new THREE.CylinderGeometry(r * 0.86, r * 0.86, L0 * 0.82, 24, 1, false);
    // winding texture runs around the rod: u along the circumference is fine for a wound look
    if (ax === 'x') g.rotateZ(-Math.PI / 2); else if (ax === 'z') g.rotateX(Math.PI / 2);
    g.translate(c.x, c.y, c.z); k.add(M.winding, g);
    for (const sg of [-1, 1]) { const p = c.clone(); p[ax] += sg * L0 * 0.455; k.cyl(M.anodBlack, r, L0 * 0.09, ax, p.x, p.y, p.z, 20); }
    const e = c.clone().multiplyScalar(0).add(v3(Math.sign(c.x) * 0.15, Math.sign(c.y) * 0.15, 0.3));
    addPart(id, k, { explode: e });
  }
  // star tracker heads (star_tracker_a, star_tracker_b, or the single legacy star_tracker): electronics block at the inboard end,
  // baffle toward the boresight, lens recessed in the baffle. Built in the head frame (boresight +x; size ST_SIZE) and turned by the
  // head's yaw and pitch (data.v05.cad.a1_checks.star_tracker.heads) onto its CAD box; if the turned box does not reproduce the CAD box
  // within 2 mm the CAD solid is drawn instead.
  const HEADS = (data.v05 && data.v05.cad && data.v05.cad.a1_checks && data.v05.cad.a1_checks.star_tracker && data.v05.cad.a1_checks.star_tracker.heads) || {};
  for (const [id, cs] of cad.stowed) {
    const m = id.match(/^star_tracker(?:_([a-z]))?$/); if (!m) continue;
    const hd = m[1] ? HEADS[m[1]] : null;
    const yaw = ((hd ? hd.yaw_deg : L.ST_YAW) || 0) * Math.PI / 180, pitch = ((hd ? hd.pitch_deg : 0) || 0) * Math.PI / 180;
    const cw = ctr(cs.box), sz = L.ST_SIZE || [size(cs.box).x, size(cs.box).y, size(cs.box).z];
    const R = new THREE.Matrix4().makeRotationZ(yaw).multiply(new THREE.Matrix4().makeRotationY(-pitch));
    const test = new THREE.Box3(), half = v3(sz[0] / 2, sz[1] / 2, sz[2] / 2);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz2 of [-1, 1]) test.expandByPoint(v3(sx * half.x, sy * half.y, sz2 * half.z).applyMatrix4(R).add(cw));
    const fits = Math.max(...['x', 'y', 'z'].flatMap((a2) => [Math.abs(test.min[a2] - cs.box.min[a2]), Math.abs(test.max[a2] - cs.box.max[a2])])) < 0.002;
    if (!fits) { rawPart(id, M.anodBlack, 12, { explode: MOUNT.nadir.clone().add(v3(0, 0, 0.14)) }); continue; }
    const k = kitOf(), bx = { min: -half.x, max: half.x }, sY = sz[1], sZ = sz[2];
    const eL = Math.min(0.05, sz[0] * 0.3);
    k.box(M.anodBlack, eL, sY, sZ, bx.min + eL / 2, 0, 0, 8);
    for (const sy of [-1, 1]) for (const sz2 of [-1, 1]) k.cyl(M.stainless, 0.003, 0.004, 'x', bx.min + 0.002, sy * (sY / 2 - 0.01), sz2 * (sZ / 2 - 0.01), 10);
    k.box(M.goldPlate, 0.012, 0.01, 0.01, bx.min + 0.022, sY / 2 - 0.005, 0);
    const bL = sz[0] - eL, rb = Math.min(sY, sZ) / 2;
    k.cyl(M.anodBlack, rb * 0.6, bL, 'x', bx.max - bL / 2, 0, 0, 32, rb * 0.98, true);
    k.cyl(M.anodBlack, rb * 0.58, bL * 0.98, 'x', bx.max - bL / 2, 0, 0, 32, rb * 0.96, true);
    for (let i = 1; i <= 3; i++) { const t = i / 4; k.torus(M.anodBlack, rb * (0.6 + 0.38 * t) - 0.003, 0.0018, 'x', bx.max - bL + bL * t, 0, 0); }
    const lensG = new THREE.CircleGeometry(rb * 0.52, 32); lensG.rotateY(Math.PI / 2); lensG.translate(bx.min + eL + 0.002, 0, 0); k.add(M.glass, lensG);
    k.torus(M.machined, rb * 0.54, 0.002, 'x', bx.min + eL + 0.002, 0, 0);
    const Mx = R.clone().setPosition(cw.x, cw.y, cw.z);
    for (const it of k.items) it.geo.applyMatrix4(Mx);
    addPart(id, k, { explode: MOUNT.nadir.clone().add(v3(0, 0, 0.14)) });
  }
  for (const id of ['sun_sensor_a', 'sun_sensor_b']) {
    const b = B0(id), s = size(b), c = ctr(b), k = kitOf();
    k.box(M.anodBlack, s.x, s.y, s.z * 0.7, c.x, c.y, b.min.z + s.z * 0.35, 10);
    k.box(M.machined, s.x * 0.7, s.y * 0.7, s.z * 0.3, c.x, c.y, b.max.z - s.z * 0.15, 10);
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) { const g = new THREE.PlaneGeometry(s.x * 0.22, s.y * 0.22); g.translate(c.x + dx * s.x * 0.15, c.y + dy * s.y * 0.15, b.max.z + 0.0002); k.add(M.glass, g); }
    addPart(id, k, { explode: MOUNT.nadir.clone().add(v3(0, 0, 0.08)) });
  }
  {
    const id = 'gnss_receiver', b = B0(id), s = size(b), c = ctr(b), k = kitOf();
    k.box(M.anodGrey, s.x, s.y, s.z * 0.55, c.x, c.y, b.min.z + s.z * 0.275, 10);
    k.box(M.radome, s.x * 0.8, s.y * 0.85, s.z * 0.45, c.x, c.y, b.max.z - s.z * 0.225);
    k.box(M.goldPlate, 0.01, 0.01, s.z * 0.4, b.max.x - 0.005, c.y, b.min.z + s.z * 0.25);
    addPart(id, k, { explode: MOUNT.nadir.clone().add(v3(0, 0, 0.08)) });
  }
  for (const [id] of cad.stowed) {
    const m = id.match(/^([sx])_band_antenna(_mz)?$/); if (!m) continue;
    const b = B0(id), sz = size(b), c = ctr(b), k = kitOf(), up = c.z >= 0 ? 1 : -1;
    const tSub = Math.min(0.004, sz.z * 0.4), zf = up > 0 ? b.max.z - tSub / 2 : b.min.z + tSub / 2, zb = up > 0 ? b.min.z + (sz.z - tSub) / 2 : b.max.z - (sz.z - tSub) / 2;
    k.box(M.machined, sz.x, sz.y, sz.z - tSub, c.x, c.y, zb, 8);
    k.faces(m[1] === 'x' && sz.x > 0.05 ? M.patchX : M.patchS, sz.x, sz.y, tSub, c.x, c.y, zf, [up > 0 ? 'pz' : 'nz']);
    k.faces(M.radome, sz.x, sz.y, tSub, c.x, c.y, zf, ['px', 'nx', 'py', 'ny']);
    if (sz.z > 0.008) k.cyl(M.goldPlate, Math.min(0.004, sz.z / 3), 0.01, 'x', b.max.x, c.y, up > 0 ? b.min.z + Math.min(0.006, sz.z / 2) : b.max.z - Math.min(0.006, sz.z / 2), 12);
    addPart(id, k, { explode: (up > 0 ? MOUNT.nadir : MOUNT.cap).clone().add(v3(0, 0, up * 0.12)) });
  }

  {
    // ThrustMe NPT30-I2 1.5U: body, exit neck with the grid at the exit plane (z = THRUSTER_EXIT_Z), neutraliser, connector; all inside the CAD box
    const id = 'thruster_module', b = B0(id), s = size(b), c = ctr(b), k = kitOf();
    const ex = (L.EXHAUST_DIR ? L.EXHAUST_DIR[2] : (L.THRUST_DIR ? -L.THRUST_DIR[2] : 1)) < 0 ? -1 : 1;   // exit face: +1 max z, -1 min z
    const zIn = ex > 0 ? b.min.z : b.max.z, zOut = ex > 0 ? b.max.z : b.min.z;   // mounting end and exit plane
    const hb = s.z * 0.76, rN = Math.min(s.x, s.y) * 0.33, hN = s.z - hb;
    k.box(M.anodGrey, s.x, s.y, hb, c.x, c.y, zIn + ex * hb / 2, 6);
    for (const f of [0.33, 0.66]) k.box(M.anodBlack, s.x + 0.0004, s.y + 0.0004, 0.003, c.x, c.y, zIn + ex * hb * f);
    k.cyl(M.machined, rN, hN, 'z', c.x, c.y, zIn + ex * (hb + hN / 2), 40);
    const grid = new THREE.CircleGeometry(rN * 0.86, 40); if (ex < 0) grid.rotateX(Math.PI); grid.translate(c.x, c.y, zOut + ex * 0.0002); k.add(M.anodBlack, grid);
    k.torus(M.stainless, rN * 0.92, 0.002, 'z', c.x, c.y, zOut - ex * 0.002);
    k.cyl(M.stainless, 0.005, 0.02, 'z', c.x + rN + 0.008, c.y, zIn + ex * (hb + 0.01), 12);
    k.box(M.goldPlate, 0.02, 0.006, 0.012, c.x, b.min.y + 0.003, zIn + ex * 0.03);
    addPart(id, k, { explode: (ex > 0 ? MOUNT.nadir : MOUNT.cap).clone().add(v3(0, 0, ex * 0.24)), exhaust: ex });
  }
  if (cad.stowed.has('thruster_bracket')) rawPart('thruster_bracket', M.alodine, 8, { explode: (ctr(B0('thruster_bracket')).z > 0 ? MOUNT.nadir : MOUNT.cap).clone().add(v3(0, 0, Math.sign(ctr(B0('thruster_bracket')).z || 1) * 0.1)) });
  rawPart('mlb_ring_satellite_side', M.machined, 6, { explode: MOUNT.cap.clone().add(v3(0, 0, -0.1)), exterior: true });

  // ------------------------------------------------ deployables. Rigid with a body (kinematics_a1 BODIES): the ten wing panels, the
  // radiator leaves, the root knuckles (panel 1, leaf 1) and the cups (panel 5, the outer leaf). The hinge lines and the hold-downs change shape between the
  // two CAD states (barrels or straps; rod or no rod), so they carry both shapes: a hinge line switches at half travel of its hinge, a
  // hold-down when its group is released (keyframe events). Which body carries which part was found from the two GLBs (every rigid
  // attachment reproduces the deployed CAD box; check b in the Spacecraft view).
  const mechMat = (id) => (/cup$/.test(id) ? M.stainless : /bracket$/.test(id) ? M.machined : /holddown$/.test(id) ? M.anodGrey : M.hinge);
  const rawMove = (id, body, extra) => { const cs = cad.stowed.get(id); if (!cs) return null; const k = kitOf(); k.raw(mechMat(id), cs.geometry, true, 20); return addPart(id, k, Object.assign({ body }, extra)); };
  function swapPart(id, body, rule, extra) {
    const cs = cad.stowed.get(id), cd = cad.deployed.get(id); if (!cs || !cd) return null;
    const p = addPart(id, kitOf(), Object.assign({ body, swap: rule }, extra));
    const gS = new THREE.Group(), gD = new THREE.Group(); gS.matrixAutoUpdate = false; gD.matrixAutoUpdate = false;
    const ks = kitOf(); ks.raw(mechMat(id), cs.geometry, true, 20); bakeKit(THREE, ks, id).forEach((m) => { gS.add(m); p.meshes.push(m); });
    const kd = kitOf(); kd.raw(mechMat(id), cd.geometry, true, 20); bakeKit(THREE, kd, id).forEach((m) => { gD.add(m); p.meshes.push(m); });
    if (body) gD.matrix.copy(KendInv[body]);
    gD.visible = false; p.node.add(gS, gD); p.repS = gS; p.repD = gD;
    return p;
  }
  for (const [side, sx] of WING_SIDES) {
    const w = `w${side}`, ex = (kk) => v3(sx * (0.25 + 0.06 * kk), 0, 0);
    for (let kk = 1; kk <= 5; kk++) {
      const id = `array_${w}_p${kk}`, cs = cad.stowed.get(id); if (!cs) continue;
      // cells on the outward face of odd panels and the inward face of even panels (bcs1_cad.py _wing_panel_shapes: all face +y deployed)
      const sp = splitFaces(THREE, cs.geometry, 0, L.PT / 2), cellsHi = sx * (kk % 2 === 1 ? 1 : -1) > 0, k = kitOf();
      const cg = cellsHi ? sp.hi : sp.lo, bg = cellsHi ? sp.lo : sp.hi;
      if (cg) k.add(M.cells, cg, 1 / 0.16);
      if (bg) k.add(M.cfrp, bg, 9);
      for (const g of [sp.core, sp.side]) if (g) k.add(M.panelEdge, g, 8);
      addPart(id, k, { body: `${w}_p${kk}`, wing: side, kind: 'panel', exterior: true, explode: ex(kk) });
    }
    rawMove(`mech_${w}_root_knuckles`, `${w}_p1`, { wing: side, explode: ex(0.6) });
    rawPart(`mech_${w}_root_bracket`, mechMat('root_bracket'), 20, { explode: v3(sx * 0.2, 0, 0) });
    for (let j = 1; j <= 4; j++) swapPart(`mech_${w}_hinge_${j}`, `${w}_p${j + 1}`, { rule: 'half', hinge: `${w}_h${j}` }, { wing: side, explode: ex(j + 0.5) });
    swapPart(`mech_${w}_holddown`, null, { rule: 'release', group: side }, { explode: v3(sx * 0.3, 0, 0) });
    rawMove(`mech_${w}_cup`, `${w}_p5`, { wing: side, explode: ex(5.6) });
  }
  for (let n = 1; n <= K.nRad; n++) {
    const id = `radiator_leaf_${n}`, body = `rad_l${n}`, cs = cad.stowed.get(id); if (!cs) continue;
    const sp = splitFaces(THREE, cs.geometry, 1, L.RAD_CORE / 2), bb = cs.box, k = kitOf();
    // the tube texture spans one leaf: u across the leaf width RW (x when stowed), v along the leaf height RH (z)
    const uvLeaf = (g) => { const pp = g.attributes.position, uv = new Float32Array(pp.count * 2); for (let i = 0; i < pp.count; i++) { uv[2 * i] = (pp.getX(i) - bb.min.x) / (bb.max.x - bb.min.x); uv[2 * i + 1] = (pp.getZ(i) - bb.min.z) / (bb.max.z - bb.min.z); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
    for (const g of [sp.lo, sp.hi]) if (g) k.add(M.radiator, uvLeaf(g));
    for (const g of [sp.core, sp.side]) if (g) k.add(M.anodGrey, g, 8);
    addPart(id, k, { body, rad: true, kind: 'radiator', exterior: true, explode: v3(0, -(0.25 + 0.1 * n), 0) });
  }
  rawMove('mech_rad_root_knuckles', 'rad_l1', { rad: true, explode: v3(0, -0.3, 0) });
  rawPart('mech_rad_root_bracket', mechMat('root_bracket'), 20, { explode: v3(0, -0.2, 0) });
  // fold hinge line j joins leaf j and leaf j + 1 and moves with leaf j + 1 (both GLBs: its deployed box follows rad_l(j + 1))
  for (let j = 1; j < K.nRad; j++) swapPart(j === 1 ? 'mech_rad_leaf_hinge' : `mech_rad_leaf_hinge_${j}`, `rad_l${j + 1}`, { rule: 'half', hinge: `rad_h${j}` }, { rad: true, explode: v3(0, -(0.32 + 0.1 * j), 0) });
  swapPart('mech_rad_holddown', null, { rule: 'release', group: 'r' }, { explode: v3(0, -0.3, 0) });
  rawMove('mech_rad_cup', `rad_l${K.nRad}`, { rad: true, explode: v3(0, -(0.3 + 0.1 * K.nRad), 0) });

  // any CAD part not drawn above (a new part in the manifest) is drawn as its CAD solid with a finish chosen by subsystem, so the twin
  // follows the CAD without code changes; such parts are listed in twin.generic
  const GEN_MAT = { structure: M.alodine, power: M.anodGrey, thermal: M.stainless, compute: M.anodGrey, adcs: M.anodBlack, prop: M.anodGrey, comms: M.anodGrey, mech: M.hinge };
  const generic = [];
  for (const [id, cs] of cad.stowed) {
    if (parts.has(id)) continue;
    const sub = subsystemOf(id, bomByPart.get(id)), c = ctr(cs.box);
    const a = [Math.abs(c.x) / (L.BX / 2), Math.abs(c.y) / (L.BY / 2), Math.abs(c.z) / (L.BZ / 2)], ax = a.indexOf(Math.max(...a));
    const mount = FACE_MOUNT[(([c.x, c.y, c.z][ax] >= 0) ? 'p' : 'n') + 'xyz'[ax]];
    rawPart(id, GEN_MAT[sub] || M.alodine, 10, { explode: MOUNT[mount].clone().multiplyScalar(1.1), generic: true });
    generic.push(id);
  }
  // every CAD part must exist in the twin
  const missing = [...cad.stowed.keys()].filter((id) => !parts.has(id));

  // ------------------------------------------------ state, matrices
  let st = K.state(K.T_END), explodeF = 0;
  const _m = new THREE.Matrix4(), _t = new THREE.Matrix4();
  function compose() {
    for (const p of parts.values()) {
      let ef = explodeF;
      // the deployables spread in the exploded view only while stowed
      if (p.wing) ef *= 1 - Math.min(1, Math.abs(st.h[`w${p.wing}_root`]) / 90);
      else if (p.rad) ef *= 1 - Math.min(1, Math.abs(st.h.rad_root) / 90);
      _t.makeTranslation(p.explode.x * ef + p.extra.x, p.explode.y * ef + p.extra.y, p.explode.z * ef + p.extra.z);
      if (p.body) { K.kinMatrix(p.body, st.f[p.body], p.kin); p.node.matrix.multiplyMatrices(_t, p.kin); }
      else { p.kin.identity(); p.node.matrix.copy(_t); }
      if (p.swap) {
        const dep = p.swap.rule === 'release' ? st.t > (K.release[p.swap.group] || 0) + 1e-9 : Math.abs(st.h[p.swap.hinge]) >= 0.5 * Math.abs(K.endAngles[p.swap.hinge]);
        p.repS.visible = !dep; p.repD.visible = dep;
      }
      p.node.matrixWorldNeedsUpdate = true;
    }
  }
  compose();

  // ------------------------------------------------ check b: the twin's end state against the deployed CAD [C]
  // Parts the twin moves rigidly: their stowed CAD vertices carried by the twin's kinematic matrix at the last keyframe; the bounding box
  // is compared with the deployed CAD box. Parts the twin holds still: stowed CAD box against deployed CAD box, which fails if the twin
  // holds still a part that moves. Limit 0.1 mm on every box face. The parts that change shape are shown from both GLBs and not compared.
  function checkEndState() {
    const sEnd = K.state(K.T_END), m = new THREE.Matrix4(), v = new THREE.Vector3(), A = new THREE.Box3();
    const err = (a, b) => 1000 * Math.max(Math.abs(a.min.x - b.min.x), Math.abs(a.min.y - b.min.y), Math.abs(a.min.z - b.min.z), Math.abs(a.max.x - b.max.x), Math.abs(a.max.y - b.max.y), Math.abs(a.max.z - b.max.z));
    const moved = { n: 0, worst_mm: 0, where: '' }, still = { n: 0, worst_mm: 0, where: '' }, swapped = [];
    for (const p of parts.values()) {
      const cs = cad.stowed.get(p.id), cd = cad.deployed.get(p.id); if (!cs || !cd) continue;
      if (p.swap) { swapped.push(p.id); continue; }
      if (p.body) {
        K.kinMatrix(p.body, sEnd.f[p.body], m); A.makeEmpty();
        const pos = cs.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) A.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m));
        const e = err(A, cd.box); moved.n++; if (e >= moved.worst_mm) { moved.worst_mm = e; moved.where = p.id; }
      } else { const e = err(cs.box, cd.box); still.n++; if (e >= still.worst_mm) { still.worst_mm = e; still.where = p.id; } }
    }
    return { moved, still, swapped, lim_mm: 0.1, ok: moved.worst_mm <= 0.1 && still.worst_mm <= 0.1, ideal: K.brk.ideal };
  }

  // ------------------------------------------------ looks: PBR, subsystem colours, thermal colours, X-ray ghost
  const subMat = {};
  for (const s of SUBSYSTEMS) subMat[s.key] = lib.extra(new THREE.MeshStandardMaterial({ color: s.color, metalness: 0.15, roughness: 0.55, emissive: new THREE.Color(s.color).multiplyScalar(0.12) }), s.color);
  const thermalMat = {};
  for (const q of ['Tj', 'Tc', 'Tp', 'Tl', 'Tr']) thermalMat[q] = lib.extra(new THREE.MeshStandardMaterial({ color: '#888', metalness: 0.1, roughness: 0.5, emissive: '#000' }), '#cccccc');
  const ghostFill = new THREE.MeshBasicMaterial({ color: '#7fc8ff', transparent: true, opacity: 0.035, depthWrite: false, side: THREE.DoubleSide });
  const ghostLine = new THREE.LineBasicMaterial({ color: '#8fd4ff', transparent: true, opacity: 0.28, depthWrite: false });
  // simulator nodes on the CAD parts (v0.5 carries no PCM, so node Tp has no part)
  const THERMAL_OF = (id) => (id === 'gpu_card_h100_nvl' ? 'Tj' : id === 'gpu_cold_plate' ? 'Tc' : /^coolant_(line|hose)/.test(id) ? 'Tl' : id.startsWith('radiator_leaf') ? 'Tr' : null);
  let look = { mode: 'pbr', xray: false, hidden: new Set() };
  function ensureEdges(p) {
    if (p.edges) return;
    p.edges = [];
    for (const m of p.meshes) {
      if (m.material === M.led) continue;
      const eg = new THREE.EdgesGeometry(m.geometry, 25);
      const ls = new THREE.LineSegments(eg, ghostLine); ls.raycast = () => {}; ls.visible = false; ls.userData.edge = true;
      m.add(ls); p.edges.push(ls);
    }
  }
  function applyLook() {
    for (const p of parts.values()) {
      const hidden = look.hidden.has(p.sub) || p.userHidden;
      p.node.visible = !hidden;
      if (hidden) continue;
      const tq = THERMAL_OF(p.id);
      const ghost = (look.xray && (p.exterior || p.ghostable)) || (look.mode === 'thermal' && !tq);
      if (ghost) ensureEdges(p);
      for (const m of p.meshes) {
        if (ghost) { m.material = ghostFill; m.castShadow = false; }
        else if (look.mode === 'subsystem') { m.material = subMat[p.sub]; m.castShadow = true; }
        else if (look.mode === 'thermal' && tq) { m.material = thermalMat[tq]; m.castShadow = true; }
        else { m.material = m.userData.mat; m.castShadow = true; }
      }
      if (p.edges) p.edges.forEach((e) => { e.visible = ghost; });
      p.ghost = ghost;
    }
  }

  // ------------------------------------------------ highlight overlays (hover and selection)
  const hlMat = {
    hover: new THREE.MeshBasicMaterial({ color: '#8fb4dc', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    select: new THREE.MeshBasicMaterial({ color: '#6ea7e6', transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    clash: new THREE.MeshBasicMaterial({ color: '#e5675c', transparent: true, opacity: 0.45, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }),
  };
  const hl = { hover: null, select: null };
  const hlObjs = { hover: [], select: [] };
  function setHighlight(kind, id) {
    if (hl[kind] === id) return;
    for (const o of hlObjs[kind]) { o.parent && o.parent.remove(o); if (o.isLineSegments) { o.geometry.dispose(); o.material.dispose(); } }
    hlObjs[kind] = [];
    hl[kind] = id;
    const p = id && parts.get(id);
    if (!p) return;
    for (const m of p.meshes) {
      const o = new THREE.Mesh(m.geometry, hlMat[kind]); o.raycast = () => {}; o.renderOrder = 5; m.add(o); hlObjs[kind].push(o);
      if (kind === 'select') { const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), new THREE.LineBasicMaterial({ color: '#cfe0f5', transparent: true, opacity: 0.9, depthTest: false })); e.raycast = () => {}; e.renderOrder = 6; m.add(e); hlObjs[kind].push(e); }
    }
  }

  // ------------------------------------------------ queries
  const _b = new THREE.Box3();
  function partBox(id, out = new THREE.Box3()) {
    const p = parts.get(id); out.makeEmpty();
    root.updateMatrixWorld(true);
    for (const m of p.meshes) {
      let o = m, vis = true; while (o && o !== p.node) { if (!o.visible) { vis = false; break; } o = o.parent; }
      if (!vis) continue;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); _b.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); out.union(_b);
    }
    return out;
  }
  // bounds in the CAD frame (root's own frame), visible parts only
  function boundsCad(filter) {
    const out = new THREE.Box3(), inv = new THREE.Matrix4();
    root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
    for (const p of parts.values()) {
      if (!p.node.visible || (filter && !filter(p))) continue;
      for (const m of p.meshes) {
        let o = m, vis = true; while (o && o !== root) { if (!o.visible) { vis = false; break; } o = o.parent; }
        if (!vis) continue;
        _b.copy(m.geometry.boundingBox).applyMatrix4(_m.copy(inv).multiply(m.matrixWorld)); out.union(_b);
      }
    }
    return out;
  }
  function pickables() { const out = []; for (const p of parts.values()) if (p.node.visible) for (const m of p.meshes) { let o = m, v = true; while (o && o !== root) { if (!o.visible) { v = false; break; } o = o.parent; } if (v) out.push(m); } return out; }

  // interference of the CAD solids: the boolean check of cad/bcs1_clash.py (data.v05.clash, both states). Clashes are listed as pairs;
  // the v0.5 model has none in either state (structure study s11.3). Returned in the shape the overlays expect.
  function clashes() {
    const out = [], cl = (data.v05 && data.v05.clash) || {};
    for (const cfg of ['stowed', 'deployed']) for (const c of ((cl[cfg] && cl[cfg].clashes) || [])) out.push({ a: c.a, b: c.b, depth_m: (c.depth_mm || c.volume_mm3 || 0) / 1000, cfg });
    return out;
  }

  return {
    root, parts, K, lib, mats: M, missing, generic,
    get state() { return st; },
    // deployment time in s along the MuJoCo keyframes (0 stowed, K.T_END deployed)
    setT(t) { st = K.state(t); compose(); return st; },
    setTau(t) { st = K.state(t); compose(); return st; },
    checkEndState,
    setState(s) { st = s; compose(); },
    setExplode(f) { explodeF = f; compose(); },
    setMode(mode) { look.mode = mode; applyLook(); },
    setXray(on) { look.xray = on; applyLook(); },
    setHidden(set) { look.hidden = new Set(set); applyLook(); },
    // per-part display offset (CAD frame, metres) and visibility, used by the build sequence
    setExtra(id, x, y, z) { const p = parts.get(id); if (p) p.extra.set(x, y, z); },
    setPartsHidden(ids) { const s = new Set(ids); for (const p of parts.values()) p.userHidden = s.has(p.id); applyLook(); },
    update() { compose(); },
    setThermal(vals, colorOf) { for (const q of Object.keys(thermalMat)) if (vals[q] !== undefined) { const c = colorOf(vals[q]); thermalMat[q].color.copy(c); thermalMat[q].emissive.copy(c).multiplyScalar(0.35); } },
    setSection(planes) { lib.setSection(planes); ghostFill.clippingPlanes = planes && planes.length ? planes : null; ghostLine.clippingPlanes = ghostFill.clippingPlanes; ghostFill.needsUpdate = true; ghostLine.needsUpdate = true; },
    setHighlight, partBox, boundsCad, pickables, clashes,
    thermalOf: THERMAL_OF,
    dispose() {
      root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isLineSegments && o.material && !Object.values(hlMat).includes(o.material) && o.material !== ghostLine) o.material.dispose(); });
      lib.dispose();
      for (const m of [...Object.values(subMat), ...Object.values(thermalMat)]) m.dispose();
      ghostFill.dispose(); ghostLine.dispose(); Object.values(hlMat).forEach((m) => m.dispose());
      for (const map of [cad.stowed, cad.deployed]) for (const v of map.values()) v.geometry.dispose();
      root.removeFromParent();
    },
  };
}
