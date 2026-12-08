// View 2, #build: a PROPOSED assembly and integration sequence for BCS-1 v0.5 (A1 CAD), built on the same CAD twin as #spacecraft.
// Ten steps drawn from the BOM (cad/out/drawing/bom.json): parts fly in per step, the step's BOM rows, the cumulative mass against the
// design.json TOTAL, and integration notes. The sequence is a concept, not a released procedure: torques, inspection points and test
// levels are assumptions [A] unless a data file holds them. No em dash anywhere (project rule).
import { loadCad, buildTwin } from './spacecraft/twin.js';
import { createStage } from './spacecraft/stage.js';
import { CSS, partName, massTags, tagsHtml } from './spacecraft/common.js';

export async function mount(root, ctx) {
  const { THREE, ui } = ctx;
  const data = ctx.data;
  const { el, tag } = ui;
  const offs = [];
  const on = (t, type, fn, o) => { t.addEventListener(type, fn, o); offs.push(() => t.removeEventListener(type, fn, o)); };
  root.append(el('style', {}, CSS));
  const loading = el('div', { class: 'sc-loading' }, el('div', {}, el('div', { class: 'spin' }), el('b', {}, 'Loading the CAD twin'), el('span', {}, 'Building the assembly sequence from bom.json')));
  root.append(loading);
  const stage = createStage(root, THREE, { mode: 'studio', maxDpr: 1.5 });
  // docked layout (site/DESIGN.md): the 3D viewport is the area between the step list and the step sheet
  const vp = el('div', { class: 'sc-vp bd-vp' });
  for (const c of [...root.children]) if (c !== loading && c.tagName !== 'STYLE') vp.append(c);
  root.append(vp);
  let cad;
  try { cad = await loadCad(THREE, ctx); } catch (e) { loading.innerHTML = `<div><b>CAD failed to load</b><span>${String(e.message || e).replace(/</g, '&lt;')}</span></div>`; return { unmount() { stage.dispose(); } }; }
  if (!root.isConnected) { stage.dispose(); return { unmount() {} }; }
  const twin = buildTwin(THREE, stage.renderer, cad, data);
  // integration orientation: interface cap down on the stand (CAD -z down), nadir up
  stage.frame.rotation.x = -Math.PI / 2;
  stage.frame.add(twin.root);
  twin.setT(0);
  stage.setFill(false);
  loading.remove();

  // stand under the interface cap (display only): a ring on a pedestal down to the hall floor
  const standMat = new THREE.MeshStandardMaterial({ color: '#39414d', metalness: 0.6, roughness: 0.45 });
  // the ring of the stand meets the MLB ring face (CAD z of the ring's lowest point)
  const zRing = cad.stowed.get('mlb_ring_satellite_side') ? cad.stowed.get('mlb_ring_satellite_side').box.min.z : data.layout.ZI;
  const standGeo = [new THREE.CylinderGeometry(0.21, 0.21, 0.03, 64), new THREE.CylinderGeometry(0.06, 0.09, 0.27, 32), new THREE.CylinderGeometry(0.3, 0.3, 0.02, 48)];
  const stand = new THREE.Group();
  const s1 = new THREE.Mesh(standGeo[0], standMat); s1.position.y = zRing - 0.015;
  const s2 = new THREE.Mesh(standGeo[1], standMat); s2.position.y = zRing - 0.165;
  const s3 = new THREE.Mesh(standGeo[2], standMat); s3.position.y = zRing - 0.31;
  stand.add(s1, s2, s3); stand.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  stage.scene.add(stand);

  // ------------------------------------------------------------ steps (proposed). Part lists are CAD ids from bom.json part_ids (v0.5, A1).
  const P = (re) => [...twin.parts.keys()].filter((id) => re.test(id));
  const lay = data.layout, tp = data.mission.thermal_params, K = twin.K;
  const A1 = (data.v05 && data.v05.cad && data.v05.cad.a1_checks) || {}, CADM = (data.v05 && data.v05.cad) || {};
  const mc = A1.mass_cg || {}, st0 = A1.star_tracker || {}, pl = A1.plume || {}, so = A1.stay_out || {}, en = A1.envelope || {};
  const fmt1 = (x, d = 1) => (x === undefined || x === null || !Number.isFinite(+x) ? 'n/a' : Number(x).toFixed(d));
  const mmx = (b) => { const z = b.getSize(new THREE.Vector3()); return `${fmt1(z.x * 1000, 0)} x ${fmt1(z.y * 1000, 0)} x ${fmt1(z.z * 1000, 0)} mm`; };
  const envAll = new THREE.Box3(); for (const v of cad.stowed.values()) envAll.union(v.box);
  const ev = (re) => { const e = K.events.find((x) => re.test(x.event)); return e ? e.t : null; };
  const evMax = (re) => Math.max(...K.events.filter((x) => re.test(x.event)).map((x) => x.t));
  const N = (t, ...parts) => ({ t, parts });   // a note: tag + text parts
  const HS = (data.v05 && data.v05.hoses) || {}, HSmin = HS.hoses ? Math.min(...Object.values(HS.hoses).map((h) => h.min_bend_radius_m)) : NaN;   // fin-hinge hoses
  const ringH = cad.stowed.get('mlb_ring_satellite_side') ? cad.stowed.get('mlb_ring_satellite_side').box.getSize(new THREE.Vector3()).z : null;
  const PO = CADM.posts || {}, POC = PO.chosen || {}, PG = POC.gates || {};
  const mz = A1.mz_antennas || {}, ac = A1.antenna_clear || {}, EXC = st0.exclusion_deg || {};
  // vault-support fix (data/fe_vault_support.json, docs/structure-study.md s12.11) and the whole-satellite FE of the current design
  const VS = (data.v05 && data.v05.vault_support) || {}, VC = VS.variants && VS.chosen ? VS.variants[VS.chosen] : null, V0 = VS.variants ? VS.variants.S0 : null;
  const fr3 = (v) => (v && v.modal ? `${fmt1(v.modal.calculix.f_hz)} / ${fmt1(v.modal.nastran95.f_hz)} / ${fmt1(v.modal.mystran.f_hz)} Hz` : 'n/a');
  const feCur = ((data.xcheck && data.xcheck.fe) || []).find((r) => r.file === (data.xcheck && data.xcheck.fe_current) && r.status === 'present');
  const feRow = (id, re) => { const c = feCur && (feCur.data.cases || []).find((x) => x.id === id); return c ? (c.rows || []).find((q) => re.test(q.quantity)) : null; };
  const HDS = (data.v05 && data.v05.holddown) || {};   // sized hold-down preloads (sim/holddown_preload.py)
  const rndOk = VC && VC.random ? [['calculix', 'CalculiX'], ['mystran', 'MYSTRAN'], ['nastran95', 'NASTRAN-95']].filter(([k]) => VC.random[k] && VC.random[k].dc_valid) : [];
  const cov = st0.coverage ? Object.values(st0.coverage) : [], single = st0.single ? Object.values(st0.single).flat() : [];
  const exitZ = (lay.THRUSTER_EXIT || [0, 0, lay.THRUSTER_EXIT_Z])[2];
  const has = (id) => cad.stowed.has(id);
  // Steps are rules on the CAD part ids (bom.json part_ids); a part that no rule names (a new part in the manifest) is placed in the
  // step of its subsystem and listed in that step's notes, so every CAD part is in exactly one step without editing this file.
  const STEPS = [
    { key: 'cap', title: 'Interface cap, MLB ring, cap rails and vault posts', short: 'Cap on the stand, ring, rails and posts fitted',
      parts: P(/^(bus_panel_zm_interface|mlb_ring_satellite_side|vault_foot_(\d|rail_[pm]))$/),
      notes: [
        N('P', `MLB 15 in separation ring, satellite side (upper assembly ${has('mlb_ring_satellite_side') ? fmt1(twin.parts.get('mlb_ring_satellite_side').bom.mass_each_kg, 3) : 'n/a'} kg); the CAD ring is ${fmt1(ringH * 1000)} mm high and the stack 53.3 mm (structure study s11.1, MLB manual). Drawn as a thin tube of the right height and mass, not the product.`),
        POC.kind ? N('C', `Vault posts: ${POC.kind.replace('_', ' ')} 40 mm, wall ${fmt1(POC.wall_mm)} mm [A], on two 3 mm cap rails with 30 potted M4 inserts each [A]; post system ${fmt1(POC.mass_system_kg, 3)} kg. Smallest margin ${fmt1(POC.min_ms, 2)} (flange joints, limit 0), hand calculation (sim/struct_vault_posts.py).`) : null,
        VC ? N('C', `On the posts alone the whole-satellite FE puts the vault's first mode at ${fr3(V0)} (CalculiX / NASTRAN-95 / MYSTRAN) against at least ${fmt1(VS.criteria.vault_mode_min_hz, 0)} Hz [A]: the cap under the rails is too compliant. The fix, four braces (${VS.chosen}), goes in with the shear webs (step 6).`) : null,
        N('A', 'Integration orientation: interface cap down on a stand (display only).'),
      ].filter(Boolean) },
    { key: 'prop', title: 'Thruster and the -z antennas, inside the ring bore', short: 'Thruster through the cap, two -z patches',
      parts: P(/^(thruster_bracket|thruster_module|[sx]_band_antenna_mz)$/),
      notes: [
        N('C', `Thruster recessed through the interface cap under the vault, exit plane at z = ${fmt1(exitZ * 1000, 1)} mm, thrust along +z; axis at (${fmt1((lay.THRUSTER_EXIT || [0])[0] * 1000)}, ${fmt1((lay.THRUSTER_EXIT || [0, 0])[1] * 1000)}) mm, ${fmt1(mc.deployed && mc.deployed.thrust_line_offset_mm, 2)} mm from the deployed all-mass CG (check C4, limit 1.0 mm [A]).`),
        N('C', `Plume cone ${fmt1(lay.PLUME_HALF_ANGLE_DEG, 0)} deg [A]: nearest part ${fmt1(pl.deployed && pl.deployed.min_angle_deg)} deg from the exhaust axis (${pl.deployed ? pl.deployed.part : 'n/a'}). Burns in the SLEE-V noon segment, no roll (data/v05_placement.json).`),
        so.clear_opening_diameter_mm ? N('C', `Inside the MLB clear opening (${fmt1(so.clear_opening_diameter_mm)} mm [P]): margins ${Object.entries(so.below_plane_margin_mm || {}).map(([k, v]) => `${k} ${fmt1(v)} mm`).join(', ')}; antenna gaps to the thruster box ${Object.entries(mz).map(([k, v]) => `${k} ${fmt1(v.thruster_gap_mm)} mm`).join(', ')}.`) : null,
      ].filter(Boolean) },
    { key: 'vault', title: 'Compute vault: tub, chassis, GPU card, cold plate, host board', short: 'Card on its cold plate inside the tub, on the posts',
      parts: P(/^(compute_vault|compute_chassis|gpu_card_h100_nvl|gpu_cold_plate|host_board)$/),
      notes: [
        N('P', `Vault wall ${fmt1(data.design.vault_al_mm, 0)} mm Al (design.json), cavity 270 x 140 x 110 mm (structure study s10); it stands on the four posts, above the thruster.`),
        N('A', 'Thermal interface between the GPU package and the cold plate: material and clamp pressure not selected.'),
        VC ? N('C', `Whole-satellite FE in three solvers (${data.xcheck.fe_current}): vault first mode ${fr3(VC)} with the braces ${VS.chosen}. GPU mount, random 3 sigma: worst axis ${rndOk.map(([k, nm]) => `${fmt1(Math.max(...VC.random[k].gpu_grms_xyz))} Grms (${nm})`).join(', ')} against the ${fmt1(VS.criteria.gevs_qual_grms)} Grms GEVS qualification level [P]; the board is a rigid mass in this FE, its own plate modes are not in [U] (structure study s12.11.4).`)
          : N('C', 'No whole-satellite finite-element run in this build.'),
      ] },
    { key: 'lid', title: 'Vault lid closed', short: 'Gasket, lid, dowels, 34 screws, fittings, connectors',
      parts: P(/^(vault_gasket|vault_lid|vault_lid_dowels|vault_lid_fasteners|vault_fitting_coolant_[AB]|vault_connector_\d|vault_vent_baffle)$/),
      notes: [
        N('A', `Bolted lid: ${fmt1(data.v05.vault_lid.geometry_mm.n_bolts, 0)} M4 screws on the flange, 4 dowels, knitted Monel EMI gasket compressed from ${fmt1(data.v05.vault_lid.geometry_mm.gasket_h0)} to ${fmt1(data.v05.vault_lid.geometry_mm.gasket_h)} mm; screw torque not defined.`),
        N('C', 'The lid loads of structure study s10 came from the v0.3 FE and were not recomputed for v0.5.'),
      ] },
    { key: 'walls', title: 'Wall subassemblies: avionics and RF switches on the side walls', short: 'Units on their walls',
      parts: P(/^(bus_panel_(xp|xm|yp|ym)|obc|pcdu|battery|comms_stack|diplexer|rf_switch_.*|mount_plate_(obc|pcdu|battery|comms_stack|diplexer))$/),
      allow: [['harness', 'Harness and coax routed from here on (no CAD geometry)']],
      notes: [
        N('A', 'Each unit is integrated on the wall that carries its mount plate (Spacecraft view: the inspector names the wall); the walls close in the next step.'),
        has('rf_switch_s') ? N('P', 'Two latching SPDT RF switches select the +z or the -z antenna of each band (Radiall class, 44 g, 0 W hold; docs/v05-antenna-pointing.md). The coax runs are not modelled.') : null,
        N('C', `Battery ${fmt1(data.design.battery_wh, 0)} Wh (design.json). Harness allowance ${fmt1(lay.M_HARN, 2)} kg (7 % of dry mass) has no geometry; it is counted in this step.`),
      ].filter(Boolean) },
    { key: 'box', title: 'Shear webs, close-outs and torquers', short: 'The box closes, nadir end open',
      parts: P(/^(shear_web_(yp|ym)|closeout_.*|magnetorquer_[xyz]|vault_foot_brace_\d)$/),
      allow: [['inserts fasteners', 'Potted inserts and bolts (no geometry)']],
      notes: [
        VC ? N('C', `Vault braces ${VS.chosen} (${VC.description}): one per post in the y-z plane, from a clip under the post flange to a cleat and bonded 40 x 40 x 1 mm doubler on the shear web 10 mm above the cap [A]; +${fmt1(1000 * VC.extra_cad_kg, 0)} g of CAD parts, +${fmt1(1000 * VC.extra_total_kg, 0)} g with harness and growth [C from A]. Bound B insert tension ${fmt1(VC.static.calculix.insert_tension_max_n, 0)} N with the braces against ${fmt1(V0.static.calculix.insert_tension_max_n, 0)} N without (CalculiX) [C]. The foot joint has no allowable and is not designed [U].`) : null,
        N('C', `Sandwich walls ${fmt1(lay.TP * 1000)} mm (Al ${fmt1(lay.BUS_SKIN * 1000, 1)} mm skins, ${fmt1(lay.BUS_CORE * 1000, 1)} mm core); webs ${fmt1(lay.TW * 1000)} mm at y = +-${fmt1(lay.YW * 1000, 0)} mm with corner notches.`),
        N('A', 'About 124 fastener positions added with the vault posts (60 potted inserts, 64 post bolts) are not in the 0.8 kg insert allowance (structure study s11.10). The access sequence is not studied.'),
      ].filter(Boolean) },
    { key: 'nadir', title: 'Nadir cap: wheels, star tracker heads, antennas, sensors', short: 'The +z cap closes the box',
      parts: P(/^(bus_panel_zp_nadir|reaction_wheel_\d|mount_plate_reaction_wheel_\d|star_tracker.*|sun_sensor_[ab]|gnss_receiver|[sx]_band_antenna|mount_plate_[sx]_band_antenna_standoff)$/),
      allow: [['adcs unallocated', 'ADCS allowance with no geometry']],
      notes: [
        N('P', 'Four reaction wheels in a pyramid, axes 54.74 deg from z, hung from the cap; wheel size 85 x 45 mm [A].'),
        st0.heads ? N('C', `Two MDA Nano Star Tracker heads at the +x and -x edges, boresights opposite and pitched 28 deg; nearest structure ${fmt1(st0.head_a_fov && st0.head_a_fov.nearest_deg)} and ${fmt1(st0.head_b_fov && st0.head_b_fov.nearest_deg)} deg against a ${fmt1(EXC.fov_cone_half, 0)} deg keep-out [A]; together a valid star field ${cov.length ? fmt1(100 * Math.min(...cov), 0) : 'n/a'} % of the orbit, one head alone ${single.length ? fmt1(100 * Math.min(...single), 0) + ' to ' + fmt1(100 * Math.max(...single), 0) : 'n/a'} % (Sun ${EXC.sun} deg, Earth ${EXC.earth_limb} deg exclusions [P]). Head B is blocked by the stowed -x stack.`) : null,
        Object.keys(ac).length ? N('C', `Antenna cones (60 deg [A]) against the nearest structure: ${Object.entries(ac).map(([k, v]) => `${k} ${fmt1(v.min_angle_deg)} deg`).join(', ')}. The +z antennas need their 5 and 10 mm stand-off frames for this; margins about 1 deg.`) : null,
        N('A', 'GNSS unit on the nadir cap: antenna view not studied.'),
      ].filter(Boolean) },
    { key: 'loop', title: 'Coolant lines, hoses and the loop switch', short: 'Loop connected, filled and leak-tested',
      parts: P(/^(coolant_line_[ab]|coolant_riser_[ab]|coolant_hose_\w+|loop_conductance_switch)$/),
      notes: [
        N('A', 'Lines OD 8 mm (bend radius 24 mm) from the lid fittings out through the -y web and wall, then rigid risers OD 8 mm in the radiator stand-off gap up to the hose planes above the leaves. The tubes inside the leaves are not modelled.'),
        HS.hose ? N('C', `Six flexible hoses, two per fin hinge (1/4 in braided corrugated stainless, OD ${fmt1(HS.hose.od_m * 1000)} mm [P]), each an omega loop in a plane across its hinge axis: smallest bend radius over the deployment ${fmt1(HSmin * 1000)} mm against ${fmt1(HS.r_limit_m * 1000)} mm static [P]; closest approach ${fmt1(HS.clearance_min_m * 1000)} mm; ${fmt1(HS.mass.total_kg, 2)} kg with twelve fittings, carried in the loop row since 7 December. Hose stiffness assumed; no bend, flex-cycle or leak test (docs/v05-deployment.md s10).`) : null,
        N('A', `Fill and leak-test the loop before closure (sheet T002 note 4); leak-rate criterion not defined. TCV-101: radiator branch nearly closed below ${tp.sw_close} C, fully open above ${tp.sw_open} C.`),
      ].filter(Boolean) },
    { key: 'rad', title: 'Radiator fin and its hold-down', short: `${K.nRad} leaves on the -y face`,
      parts: P(/^(radiator_leaf_\d|mech_rad_.*)$/),
      notes: [
        N('A', `${K.nRad} leaves ${fmt1(lay.RW * 1000, 0)} x ${fmt1(lay.RH * 1000, 0)} x ${fmt1(lay.RT * 1000, 0)} mm (fin option O6a, docs/xcheck-thermal.md s10.1), stowed as a stack on the -y face with a ${fmt1(lay.RS0 * 1000, 0)} mm stand-off and ${fmt1(lay.RG * 1000, 0)} mm gaps; root hinge at (x ${fmt1(lay.RX * 1000, 0)}, y ${fmt1(lay.RY1 * 1000, 1)}) mm, ${K.nRad - 1} fold hinge lines (docs/v05-deployment.md s8).`),
        N('C', `Deployment, MuJoCo nominal: hold-down release ${fmt1(ev(/release, group r/))} s, root latch ${fmt1(ev(/latch rad_root/))} s, ${Array.from({ length: K.nRad - 1 }, (_, i) => `fold ${i + 1} latch ${fmt1(ev(new RegExp(`latch rad_h${i + 1}$`)))} s`).join(', ')}.`),
        N('A', `One NEA 9100 hold-down for the ${K.nRad}-leaf stack, as for two leaves, face-mounted on a through-wall hard point in the -y wall (docs/structure-study.md 12.12.4); the hold-down layout for three leaves is not studied (docs/v05-deployment.md s8).`),
      ] },
    { key: 'wings', title: 'Wings: two five-panel Z-fold stacks', short: 'Stacks on the +-x faces, hinges, hold-downs',
      parts: P(/^(array_w[pm]_p\d|mech_w[pm]_.*)$/),
      notes: [
        N('P', `Five panels per wing, ${fmt1(lay.PW * 1000, 0)} x ${fmt1(lay.PH * 1000, 0)} x ${fmt1(lay.PT * 1000, 0)} mm; stowed stack ${fmt1(lay.STACK_H * 1000, 0)} mm; root hinge axis at (x +-${fmt1(lay.X1 * 1000, 0)}, y ${fmt1(lay.YR * 1000, 0)}) mm.`),
        N('C', `Deployment, MuJoCo nominal: both wings released at ${fmt1(K.release.p)} s, panel hinges latch ${fmt1(K.wingLatchFirst)} to ${fmt1(evMax(/latch w[pm]_h/))} s, roots ${fmt1(K.wingLatchLast)} s.`),
        N('A', 'The NEA 9102G body sits inside the +-x wall on a through-wall hard point (Al 7075 bushing, potted): it has to be fitted before the wall closes or through an access hole; access not studied.'),
        (() => {
          const ws = feRow('M2', /^first wing-stack mode/), rm = feRow('M2', /^first radiator mode/);
          if (!ws || !VC) return N('C', 'No whole-satellite FE in this build: stowed modes and hold-down loads are open.');
          return N('C', `Whole-satellite FE: first wing-stack mode ${fmt1(ws.ours, 1)} Hz, first radiator-stack mode ${rm ? fmt1(rm.ours, 1) : 'n/a'} Hz (CalculiX) [C]; the stack ties are [A]. Hold-downs, random 3 sigma with the 1.9 joint factor: margins ${rndOk.map(([k, nm]) => `${nm} wing ${fmt1(VC.random[k].hd_wing_ms_1p9, 2)}, radiator ${fmt1(VC.random[k].hd_radiator_ms_1p9, 2)}`).join('; ')}, negative, against a holding allowable that is assumed and has no source [A] (structure study s12.11.1).`);
        })(),
      ] },
    { key: 'check', title: 'Stowed configuration check', short: 'Mass, envelope, stay-out, CG, fields of view',
      parts: [], check: true,
      allow: [['growth margin', 'Growth margin (allowance, not hardware)']],
      notes: [] },
  ];
  // parts no rule names: into the step of their subsystem
  const BY_SUB = { structure: 'box', power: 'walls', thermal: 'loop', compute: 'vault', adcs: 'nadir', prop: 'prop', comms: 'walls', mech: 'wings' };
  {
    const named = new Set(STEPS.flatMap((x) => x.parts));
    const extra = [...twin.parts.keys()].filter((id) => !named.has(id));
    for (const id of extra) { const st = STEPS.find((x) => x.key === (BY_SUB[twin.parts.get(id).sub] || 'box')); st.parts.push(id); (st.extra = st.extra || []).push(id); }
    for (const st of STEPS) if (st.extra) st.notes.push(N('C', `Placed here by subsystem (new in the CAD, no rule yet): ${st.extra.join(', ')}.`));
    // allowances in the BOM (items with no part ids) that no step names: into the step of their budget row
    const namedA = new Set(STEPS.flatMap((x) => (x.allow || []).map((q) => q[0])));
    const ROW_STEP = [[/ADCS/i, 'nadir'], [/Communications|Harness|OBC/i, 'walls'], [/Brackets|structure/i, 'box'], [/Thruster/i, 'prop'], [/Radiator|Coolant|Loop/i, 'loop']];
    for (const it of (data.bom.items || []).filter((q) => !q.part_ids.length && !namedA.has(q.name))) {
      const key = (ROW_STEP.find(([re]) => re.test(it.budget_row)) || [null, 'check'])[1];
      const st = STEPS.find((x) => x.key === key); (st.allow = st.allow || []).push([it.name, `${it.name.charAt(0).toUpperCase() + it.name.slice(1)} (${it.budget_row}; no geometry)`]);
    }
  }
  // every CAD part belongs to exactly one step
  const stepOf = new Map();
  STEPS.forEach((st, i) => st.parts.forEach((id) => stepOf.set(id, i)));
  const unassigned = [...twin.parts.keys()].filter((id) => !stepOf.has(id));
  if (unassigned.length) console.warn('build: parts in no step', unassigned);

  // masses per step from the BOM (each part counts mass_each_kg of its item) and the allowances (BOM items with no part ids)
  const allowItems = new Map((data.bom.items || []).filter((it) => !it.part_ids.length).map((it) => [it.name, it]));
  const stepMass = STEPS.map((s) => {
    let cadKg = 0; for (const id of s.parts) { const b = twin.parts.get(id).bom; if (b) cadKg += b.mass_each_kg; }
    let allowKg = 0; for (const [nm] of s.allow || []) { const it = allowItems.get(nm); if (it) allowKg += it.mass_kg; }
    return { cadKg, allowKg };
  });
  const budget = data.design.mass_total_kg;
  const cum = []; let acc = 0, accA = 0; stepMass.forEach((m) => { acc += m.cadKg; accA += m.allowKg; cum.push({ cad: acc, allow: accA }); });

  // ------------------------------------------------------------ UI
  const left = ui.panel(root, 'Assembly and integration (proposed)', { left: 0, top: 0, width: 304, bottom: 0 }, 'bd-steps');
  left.append(el('div', { class: 'bd-banner' }, 'Proposed concept sequence for builders, not a released procedure. Torques, inspection points and test levels are assumptions ', tag('A'), ' unless a value is cited.'));
  const list = el('div');
  const ctl = el('div', { class: 'bd-ctl', style: { margin: '4px 0 8px' } });
  const prev = el('button', { class: 'btn', onclick: () => go(cur - 1) }, 'Previous');
  const next = el('button', { class: 'btn on', onclick: () => go(cur + 1) }, 'Next step');
  const play = el('button', { class: 'btn', onclick: () => { auto = !auto; play.textContent = auto ? 'Pause' : 'Play all'; if (auto && cur >= STEPS.length - 1) go(0); autoT = 0; } }, 'Play all');
  const replay = el('button', { class: 'btn', onclick: () => go(cur, true) }, 'Replay');
  ctl.append(prev, next, play, replay); left.append(ctl, list);
  left.append(el('p', { class: 'sc-note' }, `${twin.parts.size} CAD parts in ${STEPS.length} steps; ${unassigned.length ? unassigned.length + ' unassigned' : 'none unassigned'}. Orientation for integration: interface cap down on a stand (display only).`));
  const right = ui.panel(root, null, { right: 0, top: 0, width: 404, bottom: 0 }, 'bd-right');
  const tip = el('div', { class: 'sc-tip' }); root.append(tip);

  function renderList() {
    list.innerHTML = '';
    STEPS.forEach((s, i) => list.append(el('div', { class: 'bd-step' + (i === cur ? ' on' : i < cur ? ' done' : ''), onclick: () => go(i) },
      el('span', { class: 'n' }, String(i + 1).padStart(2, '0')),
      el('span', {}, el('b', {}, s.title), el('small', {}, `${s.short}; +${fmt1(stepMass[i].cadKg + stepMass[i].allowKg, 2)} kg, total ${fmt1(cum[i].cad + cum[i].allow, 1)} kg`)))));
  }
  function bomRows(s) {
    const byItem = new Map();
    for (const id of s.parts) { const b = twin.parts.get(id).bom; if (!b) continue; if (!byItem.has(b.item)) byItem.set(b.item, { b, n: 0 }); byItem.get(b.item).n++; }
    return [...byItem.values()].sort((a, b) => a.b.item - b.b.item);
  }
  function renderRight() {
    const s = STEPS[cur], m = stepMass[cur], c = cum[cur];
    right.innerHTML = '';
    right.append(el('h3', {}, `Step ${cur + 1} of ${STEPS.length}`), el('h2', {}, s.title));
    // cumulative mass against the budget
    const tot = c.cad + c.allow;
    const bar = el('div', { class: 'bd-mass' },
      el('i', { style: { width: (100 * c.cad / (budget * 1.02)) + '%', background: 'var(--acc)' } }),
      el('i', { style: { left: (100 * c.cad / (budget * 1.02)) + '%', width: (100 * c.allow / (budget * 1.02)) + '%', background: 'repeating-linear-gradient(45deg, var(--d-ochre) 0 3px, transparent 3px 6px)' } }),
      el('span', { class: 'lim', style: { left: (100 / 1.02) + '%' } }));
    right.append(el('div', { class: 'sc-row', style: { gridTemplateColumns: '1fr auto' } },
      el('div', { class: 'metric' }, el('div', { class: 'k' }, 'Cumulative mass after this step'), el('div', { class: 'v' }, fmt1(tot, 2), el('small', {}, 'kg'), tag('C')),
        el('div', { class: 'lim' }, `of the design.json TOTAL ${fmt1(budget, 2)} kg `, tag('C'), ` (with ${fmt1(100 * data.design.growth_margin, 0)} % growth)`)),
      el('div', { class: 'metric' }, el('div', { class: 'k' }, 'This step'), el('div', { class: 'v' }, '+' + fmt1(m.cadKg + m.allowKg, 2), el('small', {}, 'kg'), tag('C')))),
      bar, el('div', { class: 'sc-barlab' }, el('span', {}, el('i', { class: 'sw', style: { background: 'var(--acc)' } }), `CAD parts ${fmt1(c.cad, 2)} kg`), el('span', {}, el('i', { class: 'sw', style: { background: 'var(--d-ochre)' } }), `allowances without geometry ${fmt1(c.allow, 2)} kg`)));
    // BOM rows of the step
    const rows = bomRows(s);
    if (rows.length) {
      right.append(el('h3', {}, `BOM rows in this step (${s.parts.length} parts)`));
      right.append(ui.table(['Item', 'Part', 'Material', 'Qty', 'Mass each'], rows.map(({ b, n }) => {
        const mt = massTags(b, data);
        return [String(b.item), b.name, el('span', { class: 'dim' }, b.material), n === b.quantity ? String(n) : `${n} of ${b.quantity}`, el('span', {}, `${b.mass_each_kg.toFixed(3)} kg`, tagsHtml(ui, mt.tags))];
      }), { numeric: [0, 3, 4] }));
    }
    if (s.allow && s.allow.length) {
      right.append(el('h3', {}, 'Allowances counted here (BOM items with no geometry)'));
      right.append(ui.table(['Item', 'Allowance', 'Basis', 'Mass'], s.allow.map(([nm, lab]) => { const it = allowItems.get(nm); return it ? [String(it.item), lab, el('span', { class: 'dim' }, it.basis), el('span', {}, `${it.mass_kg.toFixed(3)} kg`, (nm === 'harness' ? tag('P') : nm === 'growth margin' || nm === 'inserts fasteners' ? tag('A') : tagsHtml(ui, massTags(it, data).tags.length ? massTags(it, data).tags : ['A'])))] : [nm, lab, 'not in bom.json', 'n/a']; }), { numeric: [0, 3] }));
    }
    if (s.check) right.append(checkTable());
    if (s.notes.length) {
      right.append(el('h3', {}, 'Integration notes'));
      right.append(el('ul', { class: 'bd-notes' }, s.notes.map((n) => el('li', {}, tag(n.t), ' ', ...n.parts))));
    }
    right.append(el('div', { class: 'sc-links', style: { marginTop: '10px' } },
      el('button', { class: 'btn', onclick: () => ctx.go('spacecraft', s.parts.length ? { part: s.parts[0] } : undefined) }, 'Open in Spacecraft'),
      el('button', { class: 'btn', onclick: () => ctx.go('drawings') }, 'Drawings')));
    if (selected) right.append(selInfo());
  }
  function checkTable() {
    const bom = data.bom, dry = CADM.dry_total || {};
    const ok = (b) => el('span', { class: b === null ? 'warm' : b ? 'ok' : 'bad' }, b === null ? 'open' : b ? 'meets' : 'fails');
    const dryPct = dry.cad_kg && dry.budget_kg ? 100 * (dry.cad_kg / dry.budget_kg - 1) : null;
    const hgt = mc.compare ? mc.compare.cg_height_above_interface_m : null, hlim = mc.compare ? mc.compare.cg_height_limit_m : null;
    const kd = A1.keyframes && A1.keyframes.deployed ? A1.keyframes.deployed.worst_mm : null;
    const cl = (data.v05 && data.v05.clash) || {};
    const firstMode = (data.manifest.mass_properties && data.manifest.mass_properties.stowed && data.manifest.mass_properties.stowed['first mode']) || 'not computed';
    const rows = [
      ['BOM mass', el('span', {}, `${fmt1(bom.bom_total_kg, 3)} kg `, tag('C')), el('span', {}, `design TOTAL ${fmt1(bom.design_total_kg, 3)} kg `, tag('C')), el('span', { class: 'warm' }, `gap +${fmt1(bom.gap_kg, 3)} kg`)],
      ['CAD dry mass (M1)', el('span', {}, `${fmt1(dry.cad_kg, 3)} kg `, tag('C')), el('span', {}, `budget ${fmt1(dry.budget_kg, 3)} kg, ${dryPct === null ? 'n/a' : (dryPct >= 0 ? '+' : '') + fmt1(dryPct, 2)} % of an allowed 3 % `, tag('A')), ok(dryPct !== null && Math.abs(dryPct) <= 3)],
      ['Stowed envelope (E1)', el('span', {}, `${fmt1(en.dx_mm)} x ${fmt1(en.dy_mm)} x ${fmt1(en.height_mm)} mm `, tag('C')), el('span', {}, 'SpaceX Half plate 1168.4 x 528.68 x 891.7 mm ', tag('P'), el('span', { class: 'dim' }, ` margins ${fmt1(en.margin_length_mm)}, ${fmt1(en.margin_width_mm)}, ${fmt1(en.margin_height_mm)} mm`)), ok(en.margin_width_mm >= 0 && en.margin_length_mm >= 0 && en.margin_height_mm >= 0)],
      ['MLB stay-out (S1)', el('span', {}, `${fmt1(so.closest_mm)} mm to ${so.closest_part || 'n/a'} `, tag('C')), el('span', {}, `diameter ${fmt1(so.stay_out_diameter_mm)} mm `, tag('P'), ', at least 0 mm; zone shape ', tag('A')), ok(so.closest_mm >= 0)],
      ...(so.below_plane_margin_mm ? [['Below the interface plane (S2)', el('span', {}, `smallest margin ${fmt1(Math.min(...Object.values(so.below_plane_margin_mm)))} mm (${Object.entries(so.below_plane_margin_mm).sort((x, y) => x[1] - y[1])[0][0]}) `, tag('C')), el('span', {}, `inside the ${fmt1(so.clear_opening_diameter_mm)} mm clear opening `, tag('P'), ', at least 0 mm'), ok(Math.min(...Object.values(so.below_plane_margin_mm)) >= 0)]] : []),
      ['CG above the interface (C3)', el('span', {}, `${fmt1(hgt * 1000, 0)} mm `, tag('C')), el('span', {}, `about ${fmt1(hlim * 1000, 0)} mm `, tag('P'), el('span', { class: 'dim' }, ' research/07 graph, +-15 mm')), ok(hgt !== null && hgt < hlim)],
      ['Thrust axis to deployed CG (C4)', el('span', {}, `${fmt1(mc.deployed && mc.deployed.thrust_line_offset_mm, 2)} mm `, tag('C'), el('span', { class: 'dim' }, ` (stowed ${fmt1(mc.stowed && mc.stowed.thrust_line_offset_mm)} mm; used only deployed)`)), el('span', {}, 'at most 1.0 mm ', tag('A')), ok(mc.deployed && mc.deployed.thrust_line_offset_mm <= 1)],
      ['Plume (P1)', el('span', {}, `${fmt1(pl.stowed && pl.stowed.min_angle_deg)} deg stowed, ${fmt1(pl.deployed && pl.deployed.min_angle_deg)} deg deployed `, tag('C')), el('span', {}, `no part within ${fmt1(lay.PLUME_HALF_ANGLE_DEG, 0)} deg `, tag('A')), ok(pl.stowed && pl.stowed.min_angle_deg > lay.PLUME_HALF_ANGLE_DEG && pl.deployed.min_angle_deg > lay.PLUME_HALF_ANGLE_DEG)],
      ...(st0.heads ? [['Star tracker fields (T2)', el('span', {}, `head A ${fmt1(st0.head_a_fov && st0.head_a_fov.nearest_deg)} deg, head B ${fmt1(st0.head_b_fov && st0.head_b_fov.nearest_deg)} deg `, tag('C')), el('span', {}, `keep-out ${fmt1(EXC.fov_cone_half, 0)} deg `, tag('A')), ok(st0.head_a_fov.nearest_deg > EXC.fov_cone_half && st0.head_b_fov.nearest_deg > EXC.fov_cone_half)],
        ['Star tracker coverage', el('span', {}, `${cov.length ? fmt1(100 * Math.min(...cov), 1) : 'n/a'} % of the orbit, two heads `, tag('C')), el('span', {}, `at least ${fmt1(100 * EXC.coverage_min, 1)} % `, tag('A'), el('span', { class: 'dim' }, ` one head ${single.length ? fmt1(100 * Math.min(...single), 0) + ' to ' + fmt1(100 * Math.max(...single), 0) : 'n/a'} %`)), ok(cov.length && Math.min(...cov) >= EXC.coverage_min)]] : []),
      ...(Object.keys(ac).length ? [['Antenna cones', el('span', {}, `nearest ${fmt1(Math.min(...Object.values(ac).map((v) => v.min_angle_deg)))} deg (${Object.entries(ac).sort((x, y) => x[1].min_angle_deg - y[1].min_angle_deg)[0][0]}) `, tag('C')), el('span', {}, 'outside 60 deg ', tag('A'), el('span', { class: 'dim' }, ' margin about 1 deg on the +z cap')), ok(Math.min(...Object.values(ac).map((v) => v.min_angle_deg)) > 60)]] : []),
      ['Deployed end state (K3)', el('span', {}, `${fmt1(kd, 2)} mm worst corner `, tag('C')), el('span', {}, 'CAD against MuJoCo, tolerance 1.00 mm'), ok(kd !== null && kd <= 1)],
      ['CAD clashes (K2)', el('span', {}, `${cl.stowed ? cl.stowed.clashes.length : 'n/a'} stowed, ${cl.deployed ? cl.deployed.clashes.length : 'n/a'} deployed `, tag('C')), el('span', { class: 'dim' }, 'boolean common, tolerance 1 mm3 or 0.1 mm'), ok(cl.stowed && !cl.stowed.clashes.length && cl.deployed && !cl.deployed.clashes.length)],
      (() => {
        const lx = feRow('M1', /^lateral x mode, largest effective mass: frequency/);
        if (!lx) return ['First mode', el('span', { class: 'dim' }, firstMode.split(';')[0]), el('span', {}, 'requirement above 40 Hz'), ok(null)];
        return ['First global lateral mode (FE)', el('span', {}, `${fmt1(lx.ours, 1)} Hz CalculiX, ${fmt1(lx.theirs['NASTRAN-95'], 1)} NASTRAN-95, ${fmt1(lx.theirs.MYSTRAN, 1)} MYSTRAN `, tag('C')), el('span', {}, `above ${fmt1(data.structure.modal.requirement_hz, 0)} Hz `, tag('P'), el('span', { class: 'dim' }, ' primary modes; wing-stack local modes are lower')), ok(lx.ours > data.structure.modal.requirement_hz)];
      })(),
      ...(VC ? [(() => { const vr = feRow('M2', /^vault on its posts/); const fs = vr ? [vr.ours, vr.theirs['NASTRAN-95'], vr.theirs.MYSTRAN] : [VC.modal.calculix.f_hz, VC.modal.nastran95.f_hz, VC.modal.mystran.f_hz];   // the current whole-satellite FE first, the options record otherwise
        return ['Vault first mode (FE)', el('span', {}, `${fs.map((x) => fmt1(x)).join(' / ')} Hz `, tag('C')), el('span', {}, `at least ${fmt1(VS.criteria.vault_mode_min_hz, 0)} Hz `, tag('A'), el('span', { class: 'dim' }, ` braces ${VS.chosen}`)), ok(Math.min(...fs) >= VS.criteria.vault_mode_min_hz)]; })(),
        ['Hold-down preload (FE, sized)', el('span', {}, HDS.wing ? `${fmt1(HDS.wing.preload_n, 0)} / ${fmt1(HDS.radiator.preload_n, 0)} N, scatter admitted +-${fmt1(100 * HDS.wing.scatter_admissible, 1)} / +-${fmt1(100 * HDS.radiator.scatter_admissible, 1)} % ` : 'not sized ', tag('C')), el('span', {}, `joint closed at 3 sigma x 1.9, release rating ${HDS.wing ? fmt1(HDS.wing.release_n / 1e3, 1) + ' / ' + fmt1(HDS.radiator.release_n / 1e3, 1) + ' kN' : ''}, bus-wall inserts; wing / radiator; scatter +-10 % `, tag('A')), ok(!!(HDS.wing && HDS.wing.passes && HDS.radiator.passes && HDS.wing.scatter_admissible >= 0.10 && HDS.radiator.scatter_admissible >= 0.10))]] : []),
    ];
    const w = el('div');
    w.append(el('h3', {}, 'Stowed configuration check, values from the data files'));
    const t = ui.table(['Check', 'Value', 'Limit or reference', ''], rows); w.append(t);
    w.append(el('p', { class: 'sc-note' }, `Sources: cad/bcs1_a1_checks.py (data/structure_a1_checks.json), cad/bcs1_clash.py, cad/out/drawing/bom.json; docs/structure-study.md s11, s12.11; ${(data.xcheck && data.xcheck.fe_current) || 'no whole-satellite FE file'}, data/fe_vault_support.json. Not covered: shock, the deployed configuration and random above about 550 Hz in the FE; the hold-down allowable and preload, the insert allowables and the brace foot joint (no allowable); lid loads (v0.3 FE); harness routing; the deployment path in the CAD; deployment tests. All are open.`));
    return w;
  }

  // ------------------------------------------------------------ animation
  let cur = 0, anim = null, auto = false, autoT = 0, selected = null;
  const flyDir = new Map();
  for (const p of twin.parts.values()) {
    const c = p.box0 ? p.box0.getCenter(new THREE.Vector3()) : new THREE.Vector3();
    const d = new THREE.Vector3(c.x, c.y, 0); if (d.lengthSq() < 1e-4) d.set(0.3, 0.3, 0); d.normalize();
    flyDir.set(p.id, d.multiplyScalar(0.55).add(new THREE.Vector3(0, 0, 0.75)));   // outward and up (CAD +z is up in this orientation)
  }
  function go(i, replayIt = false) {
    i = Math.max(0, Math.min(STEPS.length - 1, i));
    const changed = i !== cur || replayIt;
    cur = i;
    const later = []; STEPS.forEach((s, k) => { if (k > cur) later.push(...s.parts); });
    twin.setPartsHidden(later);
    const now = STEPS[cur].parts;
    for (const p of twin.parts.values()) twin.setExtra(p.id, 0, 0, 0);
    if (changed && now.length) anim = { t: 0, ids: now }; else anim = null;
    applyAnim();
    renderList(); renderRight();
    prev.disabled = cur === 0; next.disabled = cur === STEPS.length - 1;
    frameSoFar();
  }
  const ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
  function applyAnim() {
    if (!anim) { twin.update(); stage.renderer.shadowMap.needsUpdate = true; return; }
    const n = anim.ids.length;
    anim.ids.forEach((id, k) => {
      const f = 1 - ease((anim.t - k * Math.min(0.06, 0.6 / n)) / 1.1);
      const d = flyDir.get(id); twin.setExtra(id, d.x * f, d.y * f, d.z * f);
    });
    twin.update();
    stage.renderer.shadowMap.needsUpdate = true;
    if (anim.t > 1.1 + n * Math.min(0.06, 0.6 / n)) { anim = null; twin.setHighlight('hover', null); }
  }
  // the camera frames the parts installed so far (CAD stowed boxes of steps 1 to the current one), so the first steps are not a
  // small plate in an empty hall; shadows always cover the whole stowed spacecraft and the stand
  function frameSoFar(dirW) {
    stage.frame.updateMatrixWorld(true);
    const bw = envAll.clone().applyMatrix4(stage.frame.matrixWorld);
    stage.setShadowBounds(bw.clone().expandByScalar(0.5));
    camFirst = false;
    const so = new THREE.Box3();
    for (let i = 0; i <= cur; i++) for (const id of STEPS[i].parts) { const cb = cad.stowed.get(id); if (cb) so.union(cb.box); }
    const bs = so.isEmpty() ? bw : so.applyMatrix4(stage.frame.matrixWorld);
    const c = bs.getCenter(new THREE.Vector3()), r = Math.max(0.18, bs.getSize(new THREE.Vector3()).length() / 2 + 0.05);
    const t = Math.tan(stage.camera.fov * Math.PI / 360) * Math.min(free.w, free.h) / free.H * 0.9;
    const dist = r / Math.sin(Math.atan(t));
    const dir = dirW ? dirW.clone().normalize() : stage.camera.position.clone().sub(stage.controls.target).normalize();
    camAnim = { p0: stage.camera.position.clone(), t0: stage.controls.target.clone(), p1: c.clone().addScaledVector(dir, dist), t1: c, start: performance.now(), ms: 900 };
  }
  let camAnim = null, camFirst = true;
  const free = { w: 1, h: 1, H: 1 };
  function layoutFree() {
    const stacked = getComputedStyle(left).position !== 'absolute';   // phone: viewport on top, panels below (spacecraft/common.js)
    vp.style.left = stacked ? '' : left.offsetWidth + 'px'; vp.style.right = stacked ? '' : right.offsetWidth + 'px'; vp.style.bottom = stacked ? '' : '0px';
    const w = vp.clientWidth, h = vp.clientHeight;
    free.w = Math.max(200, w); free.h = Math.max(200, h); free.H = Math.max(1, h);
    stage.setCentreOffset(0, 0);
  }

  // ------------------------------------------------------------ picking: hover name, click shows the part and its step
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let lastMove = null, downAt = null;
  function pick(ev) {
    const r = stage.renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    const h = ray.intersectObjects(twin.pickables(), false)[0];
    return h ? h.object.userData.partId : null;
  }
  on(stage.renderer.domElement, 'pointermove', (ev) => { lastMove = ev; });
  on(stage.renderer.domElement, 'pointerleave', () => { lastMove = null; tip.style.display = 'none'; if (!anim) twin.setHighlight('hover', null); });
  on(stage.renderer.domElement, 'pointerdown', (ev) => { downAt = [ev.clientX, ev.clientY]; stage.controls.autoRotate = false; });
  on(stage.renderer.domElement, 'pointerup', (ev) => { if (!downAt || Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 4) return; selected = pick(ev); twin.setHighlight('select', selected); renderRight(); });
  function selInfo() {
    const p = twin.parts.get(selected); if (!p) return el('span');
    const b = p.bom, mt = massTags(b, data);
    return el('div', { class: 'card', style: { marginTop: '10px' } }, el('b', {}, partName(selected, b)), el('div', { class: 'dim small' }, `${selected}, BOM item ${b ? b.item : 'n/a'}, step ${stepOf.get(selected) + 1}`),
      b ? el('div', { class: 'small' }, `${b.mass_each_kg.toFixed(3)} kg `, tagsHtml(ui, mt.tags), `  ${b.material}`) : null,
      el('button', { class: 'btn', style: { marginTop: '6px' }, onclick: () => ctx.go('spacecraft', { part: selected }) }, 'Inspect in Spacecraft'));
  }
  function hoverTick() {
    if (!lastMove) return; const ev = lastMove; lastMove = null;
    const id = pick(ev);
    if (!anim) twin.setHighlight('hover', id);
    if (id) { const p = twin.parts.get(id), r = root.getBoundingClientRect(); tip.style.display = 'block'; tip.textContent = `${partName(id, p.bom)}  (step ${stepOf.get(id) + 1}${p.bom ? ', #' + p.bom.item : ''})`; tip.style.left = (ev.clientX - r.left + 14) + 'px'; tip.style.top = (ev.clientY - r.top + 12) + 'px'; }
    else tip.style.display = 'none';
  }
  on(window, 'keydown', (ev) => {
    if (ev.target && /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
    if (ev.key === 'ArrowRight') go(cur + 1); else if (ev.key === 'ArrowLeft') go(cur - 1);
  });

  // part requested by another view: open the step that installs it
  function readParams() { const pid = ctx.params().get('part'); if (pid && stepOf.has(pid)) { go(stepOf.get(pid)); selected = pid; twin.setHighlight('select', pid); renderRight(); } }
  offs.push(ctx.on('params', readParams));

  // ------------------------------------------------------------ loop
  offs.push(ui.onResize(vp, (w, h) => { stage.resize(w, h); layoutFree(); }));
  offs.push(ui.onResize(root, () => layoutFree()));
  stage.setSun(new THREE.Vector3(0.55, 0.65, -1), 1);   // key light from the upper front right of the hall [display]
  stage.camera.position.set(1.9, 1.2, 2.1); stage.controls.target.set(0, 0, 0);
  stage.controls.autoRotate = true; stage.controls.autoRotateSpeed = 0.35;
  // Reset view: the starting direction, upright, framed on the parts installed so far; grabbing the model ends a camera move
  const HOME_DIR = new THREE.Vector3(1.9, 1.2, 2.1).normalize();
  stage.free.onReset = () => { stage.free.upright(900); frameSoFar(HOME_DIR); };
  on(stage.controls, 'start', () => { camAnim = null; });
  go(0, true);
  readParams();
  const stop = ui.loop((dt) => {
    if (anim) { anim.t += dt; applyAnim(); }
    if (auto && !anim) { autoT += dt; if (autoT > 2.2) { autoT = 0; if (cur < STEPS.length - 1) go(cur + 1); else { auto = false; play.textContent = 'Play all'; } } }
    if (camAnim) {
      const f = Math.min(1, (performance.now() - camAnim.start) / camAnim.ms), e = f * f * (3 - 2 * f);
      stage.camera.position.lerpVectors(camAnim.p0, camAnim.p1, e); stage.controls.target.lerpVectors(camAnim.t0, camAnim.t1, e);
      if (f >= 1) camAnim = null;
    }
    hoverTick();
    stage.render(dt);
  });
  window.__bcs1build = { stage, twin, go, STEPS, stepMass, cum, unassigned, get cur() { return cur; } };

  return {
    unmount() {
      stop();
      offs.forEach((f) => f());
      twin.dispose();
      stand.removeFromParent(); standGeo.forEach((g) => g.dispose()); standMat.dispose();
      stage.dispose();
      if (window.__bcs1build && window.__bcs1build.stage === stage) delete window.__bcs1build;
    },
  };
}
