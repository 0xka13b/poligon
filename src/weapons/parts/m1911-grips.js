import * as THREE from 'three';
import { D, gp, ungp, gripXf } from './m1911-dims.js';
import { sdf, skin, slotScrew } from './m1911-geo.js';
const W = D.FRAME_W / 2, SCREWS = [[0.0222, -0.0115], [0.0222, 0.0635]];
const OUT = [ungp(0.0165, -0.0270).concat(0.004), ungp(0.0200, -0.0205).concat(0.003), ungp(0.0385, -0.0208).concat(0.003), ungp(0.0432, -0.0296).concat(0.010), [0.0388, 0.0030, 0.012], [0.0392, 0.0712, 0.0016], [0.0052, 0.0712, 0.0016], [0.0052, -0.0060, 0.006]];
/** The wood shader runs its grain along the barrel; grip blanks are cut with the grain down the handle. */
function lengthwise(mat) {
  const m = mat.clone(), u = m.userData.u?.uGun; if (!u) return mat;
  u.value = new THREE.Matrix4().makeRotationX((D.GRIP_ANGLE - 90) * Math.PI / 180).setPosition(0.013, 0.021, 0.004); m.onBeforeRender = () => {}; return m;
}
export function buildGrips({ K, M, O, part }) {
  const kind = O.grip, mat = kind === 'g10' ? M.polymerFine : lengthwise(kind === 'pearl' ? M.ivory : M.wood), outline = sdf(OUT), thick = kind === 'g10' ? 0.0056 : 0.0064;
  const hole = (u, v, r) => Math.min(...SCREWS.map(([a, b]) => Math.hypot(u - a, v - b))) - r, inside = (u, v) => Math.min(outline(u, v), hole(u, v, 0.0038));
  const T = (u, v) => { const e = Math.min(1, Math.max(0, outline(u, v)) / 0.0125), c = Math.max(0, 1 - ((u - 0.0222) / 0.0215) ** 2); return 0.0021 + (thick - 0.0021) * (0.62 * Math.sqrt(1 - (1 - e) ** 2) + 0.38 * c * Math.sqrt(1 - (1 - e) ** 2)); };
  const rhomb = (u, v) => Math.min(...SCREWS.map(([a, b]) => (Math.abs(u - a) / 0.0105 + Math.abs(v - b) / 0.0185 - 1) * 0.0091));
  const field = kind === 'walnut' ? (u, v) => Math.min(outline(u, v) - 0.0024, rhomb(u, v)) : kind === 'g10' ? (u, v) => Math.min(outline(u, v) - 0.0030, hole(u, v, 0.0068)) : null;
  const o = kind === 'g10' ? { pitch: 0.0027, angle: 36, depth: 0.0008, flat: 0.42, wear: 0.1 } : { pitch: 0.00126, angle: 29, depth: 0.00046, wear: 0.10 };
  let panel; for (const [name, k] of [['gripPanelL', -1], ['gripPanelR', 1]]) {
    const p = part(name), map = (u, v, h) => { const q = gp(u, v), t = h === 'floor' ? 0.00005 : T(u, v) + h; return [k * (W + t), q[1], q[0]]; };
    if (k < 0) panel = skin({ map, box: [0.0035, -0.0290, 0.0400, 0.0725], step: 0.0016, inside, field, levels: [0.0004, 0.0011, 0.0022, 0.0040, 0.0066, 0.0096, 0.0124].map((d) => (u, v) => outline(u, v) - d), ...o });
    p.add(k < 0 ? panel : K.mirrorX(panel), mat);
    p.add(K.side(OUT.map(([u, v, r]) => [...gp(u, v), r]), 0.0005, { bevel: 0, x: k * (W + 0.0004) }), mat);
    for (const [u, v] of SCREWS) { const q = gp(u, v), t = T(u, v); p.add(K.tube(0.00385, 0.0033, 0, t - 0.0004, { ch: 0.0002, seg: 28, r: [0, 90 * k, 0], p: [k * W, q[1], q[0]] }), M.steel); p.add(kind === 'g10' ? K.screw(0.0032, k * (W + t - 0.0021), q[1], q[0], { sideSign: k, h: 0.0015 }) : slotScrew(0.0032, 0.0017, { turn: 90 * Math.sin(u * 900 + v * 700 + k) }), kind === 'pearl' ? M.stainless : M.blued, kind === 'g10' ? undefined : { r: [0, 90 * k, 0], p: [k * (W + t - 0.0021), q[1], q[0]] }); p.add(K.cyl(0.0033, 0, t - 0.0018, { ch: 0, seg: 20, r: [0, 90 * k, 0], p: [k * W, q[1], q[0]] }), M.steel); }
    if (kind === 'pearl') { // inlaid star medallion
      const [u, v] = [0.0222, 0.0245], q = gp(u, v), x = k * (W + T(u, v)); const star = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.0020 : 0.0050; return [Math.cos(a) * r, Math.sin(a) * r]; }), t = { r: [0, 90 * k, 0], p: [x, q[1], q[0]] };
      p.add([K.cyl(0.0071, -0.0014, 0.00025, { ch: 0.0002, seg: 40 }), K.tube(0.0071, 0.0062, 0, 0.0006, { ch: 0.0002, seg: 40 })], M.brass, t); p.add(K.front(star, 0, 0.0007, { bevel: 0.0002 }), M.stainless, t);
    }
  }
}
/** single-stack magazine: body, witness holes, round follower, cartridges */
export function buildMagazine({ K, M, O, part }) {
  const ext = O.magazine === 'ext', m = part('magazine'), u0 = 0.0028, u1 = 0.0372, w = 0.00685, end = ext ? 0.1115 : 0.0744, G = gripXf, cap = ext ? 10 : 7;
  const topCut = (y) => [ungp(-0.02, y)[1], ungp(0.08, y)[1]];
  const sec = (a, b, hw, r) => [[-hw, a, r], [hw, a, r], [hw, b, 0.0016], [-hw, b, 0.0016]], yTop = -0.0094;
  let body = K.xf(K.front(sec(u0, u1, w, 0.0042), -0.0420, end, { bevel: 0.0003, seg: 8 }), G);
  const cuts = [K.xf(K.front(sec(u0 + 0.0008, u1 - 0.0008, w - 0.0008, 0.0036), -0.06, end - 0.002, { bevel: 0, seg: 8 }), G), K.side([[-0.03, yTop], [0.07, yTop], [0.07, 0.03], [-0.03, 0.03]], 0.05, { bevel: 0 }), K.side([[-0.03, -0.0165], [0.0125, -0.0165, 0.003], [0.0205, yTop + 0.0002], [0.0205, 0.03], [-0.03, 0.03]], 0.05, { bevel: 0 })];
  const holes = []; for (let i = 0; i < cap - 2; i++) { const q = gp(0.0305, 0.0010 + i * 0.01215); holes.push(K.pin(0.0015, 0.03, q[1], q[0], { ch: 0, seg: 16 })); }
  body = K.csg(body, [...cuts, ...holes]); m.add(body, M.blued);
  for (const k of [1, -1]) m.add(K.side([[0.0212, yTop - 0.0028], [0.0212, yTop, 0.0006], [0.0395, yTop, 0.0006], [0.0402, yTop - 0.0028]], 0.0022, { bevel: 0.0005, bseg: 2, x: k * (w - 0.0016) }), M.blued); // feed lips
  if (ext) { m.add(K.xf(K.front([[-0.0092, -0.0012, 0.004], [0.0092, -0.0012, 0.004], [0.0092, 0.0410, 0.003], [-0.0092, 0.0410, 0.003]], end - 0.0015, end + 0.0085, { bevel: 0.0012, bseg: 3 }), G), M.polymer); for (let i = 0; i < 3; i++) m.add(K.xf(K.box(0.0187, 0.030, 0.0008, { bevel: 0.0003, p: [0, 0.020, end + 0.0012 + i * 0.0023] }), G), M.polymer); m.add(K.xf(K.box(0.0166, 0.0385, 0.0030, { bevel: 0.0006, p: [0, 0.0200, 0.0765] }), G), M.polymer); }
  else m.add(K.xf(K.front([[-0.0074, -0.0024, 0.0045], [0.0074, -0.0024, 0.0045], [0.0074, 0.0392, 0.002], [-0.0074, 0.0392, 0.002]], end - 0.0002, end + 0.0022, { bevel: 0.0005, bseg: 2 }), G), M.blued);
  const cart = K.cartridge('45'), place = (i) => { const v = -0.0232 + i * 0.01215, q = gp(0.0341, v); return { p: [0, q[1], q[0]], r: [i ? 0 : 2.5, 0, 0] }; };
  const topR = part('magTop', { parent: m }); topR.add([cart.case, cart.primer], M.brass, place(0)); topR.add(cart.bullet, M.copper, place(0));
  const stack = part('magStack', { parent: m }), can = K.cyl(0.0059, -0.0228, 0, { ch: 0.0004, seg: 20 }); for (let i = 1; i < cap; i++) { stack.add(i === 1 ? [cart.case, cart.primer] : can, M.brass, place(i)); if (i === 1) stack.add(cart.bullet, M.copper, place(1)); }
  const fol = part('follower', { parent: m }); fol.add(K.side([[0.0088, -0.0215, 0.003], [0.0112, -0.0178, 0.003], [0.0205, -0.0142, 0.005], [0.0355, -0.0128, 0.002], [0.0372, -0.0190, 0.001], [0.0100, -0.0240, 0.001]], 0.0112, { bevel: 0.0022, bseg: 4 }), M.stainless);
  const g = gp(0.0215, ext ? 0.0930 : 0.0640); return { topR, stack, fol, grip: [0, g[1], g[0]], end };
}
