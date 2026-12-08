// Stowed-box arithmetic of sim/compact_study.py (research/08 s10) and a to-scale Z-fold chain drawn from the same parameters.
// No em dash anywhere (project rule).
//
// Face stack h = g0 + n t + (n - 1) g, stacks on the +y and -y bus faces; radiator stack 71 mm on +x; radiator leaf 0.66 m tall.
// Box X = max(bus + 0.071, panel width), Y = bus + 2 h, Z = max(0.66, panel height). Area conservation: the array stacks hold
// at least A (t + g); stack minus floor = 2 F (g0 - g) with F the panel footprint (compact_study check 2).

export const RAD_X_STACK_M = 0.071;   // [C] two radiator leaves, research/08 s2 (compact_study.py)
export const RAD_LEAF_Z_M = 0.66;     // [C] radiator leaf length (compact_study.py)
export const BUS_H_M = 0.6;           // [P] design.json bus_dims_m (height kept)

export function stow(p) {
  // p: { t (mm), g (mm), n (panels per face), A (m2), s (bus width m), w (panel width m), g0 (mm), faces (2) }
  const faces = p.faces || 2;
  const N = p.n * faces;
  const F = p.A / N;                                   // panel footprint m2
  const pz = F / p.w;                                  // panel height m
  const h = (p.g0 + p.n * p.t + (p.n - 1) * p.g) * 1e-3; // face stack m
  const X = Math.max(p.s + RAD_X_STACK_M, p.w);
  const Y = p.s + faces * h;
  const Z = Math.max(RAD_LEAF_Z_M, pz);
  const V = X * Y * Z;                                 // m3
  const stacks = faces * F * h;                        // m3, array stacks alone
  const floorA = p.A * (p.t + p.g) * 1e-3;             // m3, area-conservation floor A (t + g)
  const noArray = (p.s + RAD_X_STACK_M) * p.s * RAD_LEAF_Z_M;   // m3, bus plus radiator stack with no array
  return { faces, N, F, pz, h, X, Y, Z, V, stacks, floorA, noArray, rest: Math.max(0, V - noArray - stacks),
    overhangX: p.w > p.s + RAD_X_STACK_M + 1e-9, overhangZ: pz > RAD_LEAF_Z_M + 1e-9 };
}

// planar Z-fold kinematics with axis-shifted hinges (pitch p = t + g). Panel j has its own frame; joint j between panels j and
// j + 1 sits at panel j local (L, s_j p / 2) and panel j + 1 local (0, s_j p / 2), s_j = +1, -1, ...; relative rotation
// s_j (pi - theta). theta = 0: stowed (panels stacked at pitch p), theta = pi: flat. Panel 1 mid-plane at g0 + t / 2 above the bus face.
export function chain(p, theta) {
  const L = p.w, t = p.t * 1e-3, pitch = (p.t + p.g) * 1e-3, y1 = p.g0 * 1e-3 + t / 2;
  const panels = [];
  let ox = 0, oy = y1, a = 0;            // frame of panel 1: origin (0, y1), angle 0
  const tf = (x, y) => [ox + x * Math.cos(a) - y * Math.sin(a), oy + x * Math.sin(a) + y * Math.cos(a)];
  for (let j = 0; j < p.n; j++) {
    const corners = [tf(0, -t / 2), tf(L, -t / 2), tf(L, t / 2), tf(0, t / 2)];
    panels.push(corners);
    if (j === p.n - 1) break;
    const sj = j % 2 === 0 ? 1 : -1;
    const hinge = tf(L, sj * pitch / 2);
    const beta = sj * (Math.PI - theta);
    a += beta;
    // new frame: local (0, sj pitch / 2) maps to the hinge
    const ca = Math.cos(a), sa = Math.sin(a);
    ox = hinge[0] - (0 * ca - sj * pitch / 2 * sa);
    oy = hinge[1] - (0 * sa + sj * pitch / 2 * ca);
    panels.hinges = panels.hinges || [];
    panels.hinges.push(hinge);
  }
  panels.hinges = panels.hinges || [];
  return panels;
}
