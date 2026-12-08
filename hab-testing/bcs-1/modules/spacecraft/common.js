// Shared helpers and styles for the spacecraft and build views: part names, mass evidence tags, the thermal colour scale.
// No em dash anywhere (project rule).

export const THERMAL_RANGE = [0, 90];   // C, colour scale of the thermal mode [display]
const T_STOPS = [[0, '#313695'], [20, '#4575b4'], [40, '#91bfdb'], [55, '#fee090'], [70, '#fc8d59'], [85, '#d73027'], [90, '#a50026']];   // ColorBrewer RdYlBu, reversed
export function thermalColor(THREE, t) {
  const c = new THREE.Color();
  if (t <= T_STOPS[0][0]) return c.set(T_STOPS[0][1]);
  for (let i = 1; i < T_STOPS.length; i++) {
    if (t <= T_STOPS[i][0]) { const f = (t - T_STOPS[i - 1][0]) / (T_STOPS[i][0] - T_STOPS[i - 1][0]); return c.set(T_STOPS[i - 1][1]).lerp(new THREE.Color(T_STOPS[i][1]), f); }
  }
  return c.set(T_STOPS[T_STOPS.length - 1][1]);
}

const SPECIAL = {
  bus_panel_zm_interface: 'Interface cap (-z, MLB ring)', bus_panel_zp_nadir: 'Nadir cap (+z, thruster)', bus_panel_xp: 'Bus wall +x (+x wing)', bus_panel_xm: 'Bus wall -x (-x wing)',
  bus_panel_yp: 'Bus wall +y (Sun side)', bus_panel_ym: 'Bus wall -y (radiator)', shear_web_yp: 'Shear web +y', shear_web_ym: 'Shear web -y', compute_vault: 'Compute vault (radiation tub)',
  vault_lid: 'Vault lid', vault_gasket: 'Vault lid gasket', vault_lid_fasteners: 'Vault lid screws (34 x M4)', vault_lid_dowels: 'Vault lid dowels', vault_vent_baffle: 'Vault vent baffle',
  gpu_card_h100_nvl: 'GPU card, H100 NVL', gpu_cold_plate: 'GPU cold plate', host_board: 'Host board, RAM, NVMe', compute_chassis: 'Compute chassis and mounts',
  loop_conductance_switch: 'Loop conductance switch (TCV-101)', obc: 'OBC and supervisor', pcdu: 'PCDU', comms_stack: 'Comms stack', diplexer: 'Diplexer',
  s_band_antenna: 'S-band antenna, +z cap', x_band_antenna: 'X-band antenna, +z cap', star_tracker: 'Star tracker', gnss_receiver: 'GNSS unit', battery: 'Battery',
  mlb_ring_satellite_side: 'MLB 15 in ring, satellite side', thruster_module: 'Thruster, NPT30-I2 1.5U', thruster_bracket: 'Thruster bracket',
  mech_rad_root_knuckles: 'Radiator root hinge knuckles', mech_rad_root_bracket: 'Radiator root hinge bracket', mech_rad_leaf_hinge: 'Radiator fold hinge line 1 (leaves 1 to 2)', mech_rad_leaf_hinge_2: 'Radiator fold hinge line 2 (leaves 2 to 3)',
  mech_rad_holddown: 'Radiator hold-down (NEA 9100)', mech_rad_cup: 'Radiator hold-down cup', mech_rad_hardpoint: 'Radiator hold-down hard point (-y wall)',
};
const sgn = (c) => (c === 'p' ? '+' : '-');
export function partName(id, bom) {
  if (SPECIAL[id]) return SPECIAL[id];
  let m;
  if ((m = id.match(/^array_w([pm])_p(\d)$/))) return `Wing ${sgn(m[1])}x, panel ${m[2]}`;
  if ((m = id.match(/^mech_w([pm])_hinge_(\d)$/))) return `Hinge line, wing ${sgn(m[1])}x, panels ${m[2]} to ${+m[2] + 1}`;
  if ((m = id.match(/^mech_w([pm])_root_knuckles$/))) return `Root hinge knuckles, wing ${sgn(m[1])}x`;
  if ((m = id.match(/^mech_w([pm])_root_bracket$/))) return `Root hinge bracket, wing ${sgn(m[1])}x`;
  if ((m = id.match(/^mech_w([pm])_holddown$/))) return `Hold-down (NEA 9102G), wing ${sgn(m[1])}x`;
  if ((m = id.match(/^mech_w([pm])_hardpoint$/))) return `Hold-down hard point, ${sgn(m[1])}x wall`;
  if ((m = id.match(/^mech_w([pm])_cup$/))) return `Hold-down cup, wing ${sgn(m[1])}x`;
  if ((m = id.match(/^radiator_leaf_(\d)$/))) return `Radiator leaf ${m[1]}`;
  if ((m = id.match(/^closeout_([xyz])_([mp])([xyz])([mp])([xyz])$/))) return `Close-out, ${m[1]} edge at ${sgn(m[2])}${m[3]} ${sgn(m[4])}${m[5]}`;
  if ((m = id.match(/^vault_foot_(\d)$/))) return `Vault post ${m[1]}`;
  if ((m = id.match(/^vault_foot_brace_(\d)$/))) return `Vault brace ${m[1]} (fix C18)`;
  if ((m = id.match(/^vault_foot_rail_([pm])$/))) return `Cap rail ${sgn(m[1])}x (vault posts)`;
  if ((m = id.match(/^star_tracker_([a-z])$/))) return `Star tracker head ${m[1].toUpperCase()}`;
  if ((m = id.match(/^([sx])_band_antenna_mz$/))) return `${m[1].toUpperCase()}-band antenna, -z cap`;
  if ((m = id.match(/^mount_plate_([sx])_band_antenna_standoff$/))) return `Stand-off frame, +z ${m[1].toUpperCase()}-band antenna`;
  if ((m = id.match(/^rf_switch_([sx])$/))) return `RF switch, ${m[1].toUpperCase()}-band`;
  if ((m = id.match(/^vault_fitting_coolant_([AB])$/))) return `Vault coolant fitting ${m[1]}`;
  if ((m = id.match(/^vault_connector_(\d)$/))) return `Vault connector ${m[1]}`;
  if ((m = id.match(/^coolant_line_([ab])$/))) return `Coolant line ${m[1].toUpperCase()}`;
  if ((m = id.match(/^coolant_hose_([ab])$/))) return `Coolant hose ${m[1].toUpperCase()}`;
  if ((m = id.match(/^reaction_wheel_(\d)$/))) return `Reaction wheel ${m[1]}`;
  if ((m = id.match(/^magnetorquer_([xyz])$/))) return `Magnetorquer ${m[1]}`;
  if ((m = id.match(/^sun_sensor_([ab])$/))) return `Sun sensor ${m[1].toUpperCase()}`;
  if ((m = id.match(/^mount_plate_(.+)$/))) return `Mount plate, ${partName(m[1]).toLowerCase()}`;
  const n = bom ? bom.name : id.replace(/_/g, ' ');
  return n.charAt(0).toUpperCase() + n.slice(1);
}

export function parseTags(s) {
  const out = []; const re = /\[([PSUCA](?:\/[PSUCA])*)\b/g; let m;
  while ((m = re.exec(s || ''))) for (const t of m[1].split('/')) if (!out.includes(t)) out.push(t);
  return out;
}
export function findBomRow(data, rowName) {
  const design = (data.design.mass_rows || []).find((r) => r.item === rowName);
  if (!design) return null;
  const rows = data.bom.budget_rows || [];
  // the BOM may carry a wider row (the vault row includes the lid joint): fall back to the row that starts with the design row's name
  const bom = rows.find((r) => r.row === rowName) || rows.find((r) => r.row.startsWith(rowName)) || null;
  return { design, bom, tags: parseTags(design.source) };
}
// evidence tags of a BOM item's mass: CAD volume x density is computed [C] (densities [A]); a budget point mass carries the tag of its budget row
export function massTags(bom, data) {
  if (!bom) return { tags: [], basis: '' };
  if (/CAD volume/.test(bom.basis)) return { tags: ['C'], basis: 'CAD volume x density (densities [A])' };
  const own = parseTags(bom.basis);
  if (own.length) return { tags: own, basis: bom.basis };
  const r = findBomRow(data, bom.budget_row);
  return { tags: r ? r.tags : [], basis: `${bom.basis}; tag of its budget row` };
}
export function tagsHtml(ui, tags) { return ui.el('span', {}, ...tags.map((t) => ui.tag(t))); }

export const CSS = `
.sc-loading { position: absolute; inset: 0; display: grid; place-items: center; z-index: 9; background: var(--bg); }
.sc-vp { position: absolute; top: 0; left: 304px; right: 316px; bottom: 156px; overflow: hidden; background: #000; }
.sc-vp > canvas { position: absolute; inset: 0; }
.sc-loading > div { display: flex; flex-direction: column; align-items: center; gap: 6px; color: var(--dim); text-align: center; max-width: 420px; }
.sc-loading b { color: var(--text); font-size: 15px; }
.sc-loading .spin { width: 28px; height: 28px; border-radius: 50%; border: 2px solid var(--line2); border-top-color: var(--acc); animation: scspin 0.9s linear infinite; }
@keyframes scspin { to { transform: rotate(360deg); } }
.sc-hud { position: absolute; top: 8px; right: 8px; font: 11.5px var(--sans); font-variant-numeric: tabular-nums; color: var(--dim); background: rgba(16,19,22,0.85); border: 1px solid var(--line2); border-radius: 2px; padding: 2px 8px; pointer-events: none; z-index: 3; white-space: nowrap; }
.sc-hud b { color: var(--text); }
.sc-clean .panel { display: none !important; }
.sc-keys { position: absolute; bottom: 6px; left: 50%; transform: translateX(-50%); font-size: 11px; color: var(--faint); pointer-events: none; white-space: nowrap; }
.sc-giz { position: absolute; top: 8px; left: 8px; pointer-events: none; z-index: 2; }
.sc-det { margin-top: 8px; }
.sc-det { border-top: 1px solid var(--line); padding-top: 4px; }
.sc-det summary { cursor: pointer; font-size: 12.5px; letter-spacing: 0; text-transform: none; color: var(--text); font-weight: 600; padding: 4px 0; }
.sc-det summary:hover { color: var(--acc); }
.sc-chkdet { margin-top: 6px; }
.sc-chkdet summary { font-size: 12px; color: var(--dim); font-weight: 500; }
.sc-tip { position: absolute; display: none; pointer-events: none; background: var(--tip-bg); color: var(--text); border: 1px solid var(--line2); border-radius: 2px; padding: 3px 8px; font-size: 12px; z-index: 6; white-space: nowrap; }
.panel.sc-left, .panel.sc-insp, .panel.sc-list, .panel.sc-tl, .panel.sc-orbit { border-radius: 0; border-color: var(--line2); }
.panel.sc-left, .panel.sc-orbit { border-width: 0 1px 0 0; }
.panel.sc-insp { border-width: 0 0 1px 1px; }
.panel.sc-list { border-width: 0 0 0 1px; }
.panel.sc-orbit { border-top-width: 1px; max-height: 50%; overflow: auto; }
.panel.sc-orbit h3 { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.sc-orbclose { padding: 2px 10px; font-size: 12px; font-weight: 500; }
.panel.sc-left, .panel.sc-insp, .panel.sc-list, .panel.bd-steps, .panel.bd-right { overflow: auto; }
.panel.sc-left h2 { font-size: 15px; }
.sc-note { font-size: 12px; color: var(--dim); margin: 4px 0 8px !important; line-height: 1.45; }
.sc-row { display: grid; grid-template-columns: 76px 1fr; align-items: center; gap: 6px; margin: 7px 0; }
.sc-row > label { color: var(--dim); font-size: 12px; }
.sc-row .seg { flex-wrap: nowrap; overflow: hidden; width: max-content; max-width: 100%; }
.sc-row .seg button { padding: 4px 5px; font-size: 12px; white-space: nowrap; }
.panel h3 { margin-top: 12px !important; }
.sc-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 6px; }
.sc-grid2 .toggle { margin: 3px 0; font-size: 11.5px; }
i.sw { display: inline-block; width: 9px; height: 9px; border-radius: 1px; margin-right: 6px; vertical-align: 0; }
.sc-legend:empty { display: none; }
.sc-chips { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 11px; color: var(--dim); margin: 4px 0 6px; }
.sc-bar { position: relative; height: 10px; margin: 6px 0 2px; }
.sc-bar i { position: absolute; top: -3px; bottom: -3px; width: 2px; background: #fff; }
.sc-barlab { display: flex; justify-content: space-between; font: 11px var(--sans); color: var(--dim); }
.sc-insp h2 { font-size: 16px; margin-bottom: 2px; }
.sc-sub { color: var(--dim); font-size: 11.5px; margin-bottom: 8px; }
.sc-sub code { font: 11.5px var(--mono); color: var(--faint); }
.sc-insp table.t td { font-size: 12px; padding: 4px 4px; }
.sc-insp table.t td:first-child { width: 84px; }
.sc-role { color: var(--text) !important; font-size: 12px; }
.sc-rep { font-size: 11.5px; color: var(--tagA) !important; border-left: 2px solid var(--tagA); padding-left: 8px; }
.sc-clash { font-size: 11.5px; color: var(--bad) !important; border-left: 2px solid var(--bad); padding-left: 8px; }
.sc-links { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.sc-search { width: 100%; background: var(--bg2); border: 1px solid var(--line2); border-radius: 2px; padding: 4px 8px; min-height: 28px; margin-bottom: 6px; color: var(--text); }
.sc-grp { font-size: 12px; font-weight: 600; letter-spacing: 0; text-transform: none; color: var(--text); margin: 10px 0 3px; }
.sc-item { display: flex; justify-content: space-between; gap: 8px; padding: 3px 6px; border-radius: 0; cursor: pointer; font-size: 12.5px; border-left: 2px solid transparent; }
.sc-item span:last-child { font: 11.5px var(--sans); font-variant-numeric: tabular-nums; color: var(--dim); white-space: nowrap; }
.sc-item:hover { background: var(--bg3); }
.sc-item.on { background: var(--acc-weak); color: var(--text); border-left-color: var(--acc); }
.panel.sc-tl { padding: 10px 14px; height: 156px; overflow: auto; }
.sc-tlrow { display: flex; align-items: center; gap: 8px; }
.sc-tauwrap { flex: 1; position: relative; padding-bottom: 16px; }
.sc-tau { width: 100%; accent-color: var(--acc); }
.sc-marks { position: absolute; left: 0; right: 0; bottom: 0; height: 14px; }
.sc-marks span { position: absolute; top: 0; font: 11px var(--sans); color: var(--faint); border-left: 1px solid var(--line2); padding-left: 4px; white-space: nowrap; overflow: hidden; }
.sc-phase { margin: 6px 0 2px; font-size: 12.5px; }
.sc-read { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 11.5px; color: var(--dim); }
.sc-read b { font: 600 12px var(--sans); font-variant-numeric: tabular-nums; color: var(--text); }
.sc-read i { font-style: normal; color: var(--faint); }
.sc-clr, .sc-chk { font-size: 12px; color: var(--dim); margin-top: 4px; line-height: 1.45; }
.sc-chk { font-size: 12px; font-variant-numeric: tabular-nums; }
.sc-chkrow { margin: 2px 0; }
.sc-chkrow > b.ok { color: var(--ok, #5fb97c); } .sc-chkrow > b.bad { color: var(--bad, #e5675c); }
.sc-chkbrk { display: flex; flex-wrap: wrap; gap: 2px 18px; margin-top: 4px; }
.sc-orbread { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px 8px; margin: 4px 0; }
.sc-orbread .metric .v { font-size: 14px; }
.sc-orbread .sc-note { grid-column: 1 / -1; }
.small { font-size: 11px; }
.bcs-lbl { font: 11.5px/1.35 var(--sans); font-variant-numeric: tabular-nums; color: var(--text); background: rgba(16,19,22,0.86); border: 1px solid var(--line2); border-radius: 2px; padding: 2px 6px; white-space: nowrap; }
.bcs-lbl.dimx { font: 600 11.5px var(--sans); color: var(--d-ochre); background: rgba(16,19,22,0.7); }
.bcs-lbl.env { border-color: rgba(216,181,68,0.6); }
.bcs-lbl.arith { border-color: rgba(110,167,230,0.6); }
.bcs-lbl.axis { font: 600 11.5px var(--sans); background: rgba(16,19,22,0.6); border: none; }
.bcs-lbl.small { font-size: 10.5px; }
.bcs-lbl.fov { white-space: normal; width: 300px; }
.bcs-lbl .tag { font-size: 9px; }
.bd-step { display: grid; grid-template-columns: 22px 1fr; gap: 8px; padding: 6px 8px 6px 6px; border-radius: 0; cursor: pointer; border: 0; border-left: 3px solid transparent; margin: 0; }
.bd-step .n { font: 500 12px var(--sans); font-variant-numeric: tabular-nums; color: var(--faint); text-align: right; padding: 0; }
.bd-step b { font-size: 12.5px; font-weight: 600; }
.bd-step small { display: block; color: var(--faint); font-size: 11.5px; }
.bd-step:hover { background: var(--bg3); }
.bd-step.on { background: var(--acc-weak); border-left-color: var(--acc); }
.bd-step.on .n { color: var(--acc); }
.bd-step.done .n { color: var(--ok); }
.bd-banner { font-size: 12px; color: var(--text); border-left: 3px solid var(--warn); background: var(--warn-weak); padding: 6px 10px; margin: 6px 0 8px; }
.bd-mass { position: relative; height: 14px; background: var(--bg3); overflow: hidden; margin: 6px 0 3px; }
.bd-mass i { position: absolute; top: 0; bottom: 0; left: 0; }
.bd-mass .lim { position: absolute; top: -2px; bottom: -2px; width: 2px; background: var(--text); }
.bd-notes { margin: 6px 0 0; padding-left: 18px; color: var(--dim); font-size: 12px; }
.bd-notes li { margin: 4px 0; }
.bd-right table.t td { font-size: 12px; padding: 3px 5px; }
.bd-ctl { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
/* phone: the 3D viewport on top, the docked panels stacked below it in one scrolling column */
@media (max-width: 860px) {
  .view[data-view-id="spacecraft"] > .stage, .view[data-view-id="build"] > .stage { overflow-y: auto; overflow-x: hidden; }
  .sc-vp { position: relative; left: 0; right: 0; top: 0; bottom: auto; width: 100%; height: 56vh; }
  .panel.sc-left, .panel.sc-insp, .panel.sc-list, .panel.sc-tl, .panel.sc-orbit, .panel.bd-steps, .panel.bd-right {
    position: relative !important; left: auto !important; right: auto !important; top: auto !important; bottom: auto !important;
    width: auto !important; height: auto !important; max-height: none !important; overflow: visible; border-width: 1px 0 0 0; }
  .panel.sc-list .sc-listbody { max-height: 360px; overflow: auto; }
  .sc-giz { transform: scale(0.75); transform-origin: 0 0; }
}
`;
