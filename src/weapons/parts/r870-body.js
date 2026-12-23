import * as THREE from 'three';
import { D } from './r870-dims.js';
import { sweep, span, curve, flankCut, shell, smooth } from './r870-geo.js';

const arc = (cx, cy, r, a0, a1, n) => span(a0, a1, n).map((a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
/** receiver outline at z: domed top, flat flanks, radiused belly */
const topLine = curve([[D.FRONT, D.TOP], [-0.024, D.TOP], [-0.006, D.TOP - 0.0006], [0.008, 0.0144], [0.0175, 0.0092], [D.REAR, 0.0012]]);
function outline(z) {
  const T = topLine(z)[0], W = D.HALF, B = D.BOTTOM, ht = Math.min(0.0148, 0.0148 + (T - D.TOP) * 0.2), y0 = T - ht, P = [];
  for (let i = 0; i <= 26; i++) { const a = i / 26 * Math.PI, c = Math.cos(a), s = Math.sin(a); P.push([Math.sign(c) * Math.abs(c) ** 0.86 * W, y0 + s ** 0.86 * ht]); }
  P.push([-W, y0 - 0.006], [-W, B + 0.012]); P.push(...arc(-W + 0.0045, B + 0.0045, 0.0045, Math.PI, Math.PI * 1.5, 6), ...arc(W - 0.0045, B + 0.0045, 0.0045, Math.PI * 1.5, Math.PI * 2, 6)); P.push([W, B + 0.012], [W, y0 - 0.006]); return P;
}
export function buildReceiver({ K, M, part, rail }) {
  const p = part('body'), W = D.HALF, [P0, P1, PY0, PY1] = D.PORT, [L0, L1, LX] = D.LOAD, y = D.TUBE_Y;
  const zs = [...span(D.FRONT, -0.034, 5), ...span(-0.030, D.REAR, 26)];
  const cuts = [
    K.cyl(0.0130, D.FRONT - 0.01, -0.1490, { ch: 0, seg: 48 }), K.cyl(D.TUBE_R + 0.0003, D.FRONT - 0.01, -0.1590, { ch: 0, seg: 48, p: [0, y, 0] }),
    K.cyl(0.0123, -0.1700, 0.0062, { ch: 0.0004, seg: 48 }), K.box(0.0244, 0.0162, 0.1840, { bevel: 0.0005, p: [0, -0.0083, -0.0762] }), // bolt race
    K.box(0.0290, 0.0112, 0.2042, { bevel: 0, p: [0, -0.0183, -0.0799] }), // action bar tracks, open to the front
    K.box(LX * 2, 0.0340, 0.1660, { bevel: 0, p: [0, -0.0300, -0.0770] }), // belly: loading port and trigger plate well
    K.front(K.rect(-LX - 0.0012, D.BOTTOM - 0.006, LX + 0.0012, D.BOTTOM + 0.0012, 0.001), L0 - 0.0012, 0.0060 + 0.0012, { bevel: 0.0012 }),
    K.box(0.0190, 0.0070, 0.0200, { bevel: 0, r: [-24, 0, 0], p: [0, D.BOTTOM - 0.0015, L0 - 0.004] }), // thumb relief ahead of the port
    ...flankCut([P0, P1, PY0, PY1], 0.0052, 0.0080, 0.0260, W, 1, 0.0008),
    K.pin(0.0036, 0.05, -0.0343, -0.0660), K.pin(0.0036, 0.05, -0.0343, 0.0100), // trigger plate pin bosses
  ];
  p.add(K.csg(sweep(outline, zs, { chamfer: 0.0008, crease: 42, endWear: 0.4 }), cuts), M.receiver);
  p.add(K.side([[-0.1480, 0.0006], [-0.0700, 0.0006], [-0.0700, 0.0040], [-0.0800, 0.0052, 0.002], [-0.0860, 0.0036, 0.002], [-0.1480, 0.0028]], 0.0008, { x: -0.0120, bevel: 0.0002 }), M.steel); // ejector spring on the left wall
  for (const z of [-0.0660, 0.0100]) { p.add(K.pin(0.0033, 0.0314, -0.0343, z, { ch: 0.0005 }), M.steel); p.add(K.pin(0.0012, 0.0317, -0.0343, z, { ch: 0.0002 }), M.steel); }
  p.add(K.pin(0.0021, 0.0319, -0.0215, -0.1625, { ch: 0.0004 }), M.receiver); // shell latch rivets
  p.add(K.pin(0.0017, 0.0319, -0.0330, -0.1665, { ch: 0.0004 }), M.receiver);
  if (!rail) { const n = 9, S = []; for (let i = 0; i < n; i++) { const x = -0.0034 + i * 0.00085; S.push([x - 0.00042, 0.01705], [x, 0.01745]); } p.add(K.front([[-0.0040, 0.0150], [0.0040, 0.0150], [0.0040, 0.01705], ...S.reverse()], D.FRONT + 0.001, -0.0230, { bevel: 0.0002 }), M.receiver); } // matted sight plane
  const name = (t, h, q, side = -1, o = 0.55) => { const m = K.marking(t, { h, color: '#d3d0c4', opacity: o }); p.mesh(m, { p: [side * (W + 0.00006), q[0], q[1]], r: [0, 90 * side, 0] }); };
  return { p, name };
}

export function buildRail({ K, M, part, ghost }) {
  const p = part('rail'), L = 0.1335, z = -0.0935;
  p.add(K.rail(L, { h: 0.0062 }), M.alu, { p: [0, D.RAIL_TOP, z] });
  const saddle = [[-0.0085, D.RAIL_TOP - 0.0058], [0.0085, D.RAIL_TOP - 0.0058], [0.0104, 0.0168], [0.0112, 0.0132], [0.0098, 0.0136], ...arc(0, 0.0024, 0.0148, 0.85, Math.PI - 0.85, 14), [-0.0098, 0.0136], [-0.0112, 0.0132], [-0.0104, 0.0168]];
  p.add(K.front(saddle, z - L / 2 + 0.001, z + L / 2 - 0.001, { bevel: 0.0005 }), M.alu);
  for (const i of [1, 5, 8]) p.add(K.xf(K.screw(0.0024, 0, 0, 0, { h: 0.0010 }), { r: [0, 0, 90], p: [0, D.RAIL_TOP - 0.0032, -0.14854 + i * 0.01001] }), M.alu); // mounting screws, seen in the slots
  if (!ghost) return p;
  const r = part('rearSight'), y = D.SIGHT, zr = -0.0385, b = D.RAIL_TOP;
  r.add(K.front([[-0.0118, b - 0.0046], [-0.0098, b - 0.0060], [-0.0096, b + 0.0001], [0.0096, b + 0.0001], [0.0098, b - 0.0060], [0.0118, b - 0.0046], [0.0118, b + 0.0032, 0.0008], [0.0070, b + 0.0052, 0.0008], [-0.0070, b + 0.0052, 0.0008], [-0.0118, b + 0.0032, 0.0008]], zr - 0.0095, zr + 0.0095, { bevel: 0.0006 }), M.steel);
  r.add(K.lathe([[-0.0011, 0.0047], [-0.0017, 0.0053], [-0.0017, 0.0061], [-0.0011, 0.0067], [0.0011, 0.0067], [0.0017, 0.0061], [0.0017, 0.0053], [0.0011, 0.0047], [-0.0011, 0.0047]], { seg: 56, crease: 50, p: [0, y, zr] }), M.steel); // aperture ring
  r.add(K.front([[-0.0068, b + 0.0046], [0.0068, b + 0.0046], [0.0060, y - 0.0040, 0.001], ...arc(0, y, 0.0059, -0.60, -Math.PI + 0.60, 16), [-0.0060, y - 0.0040, 0.001]], zr - 0.0015, zr + 0.0015, { bevel: 0.0004 }), M.steel);
  for (const s of [-1, 1]) r.add(K.side([[zr - 0.0085, b + 0.0020], [zr + 0.0085, b + 0.0020], [zr + 0.0060, y - 0.0002, 0.0015], [zr - 0.0030, y + 0.0030, 0.0015]], 0.0020, { x: s * 0.0105, bevel: 0.0005 }), M.steel);
  { const kn = []; for (let i = 0; i < 16; i++) for (const [u, q] of [[0, 0.0034], [0.5, 0.0034], [0.6, 0.0030], [0.9, 0.0030]]) { const t = (i + u) / 16 * Math.PI * 2; kn.push([Math.cos(t) * q, Math.sin(t) * q]); } r.add(K.xf(K.front(kn, 0, 0.0030, { bevel: 0.0003 }), { r: [0, 90, 0], p: [0.0112, b - 0.0006, zr - 0.0040] }), M.steel); } // windage knob
  r.add(K.screw(0.0030, 0.0114, b - 0.0010, zr + 0.0046, { h: 0.0014 }), M.steel); r.add(K.screw(0.0022, -0.0113, b + 0.0012, zr - 0.0046, { sideSign: -1, h: 0.0012, hex: false }), M.steel);
  return p;
}

export function buildAction({ K, M, part }) {
  // bolt: round-topped block in the white, locking block window, claw extractor on the right
  const b = part('bolt', { pivot: [0, 0, D.BOLT_FACE] }), z0 = D.BOLT_FACE + 0.0002, r = 0.01165;
  const sec = [...arc(0, 0, r, -0.72, Math.PI + 0.72, 34)];
  const body = K.csg(K.front(sec, z0, -0.0900, { bevel: 0.0007 }), [
    K.box(0.0150, 0.0060, 0.0160, { bevel: 0.0008, p: [0, 0.0112, -0.1300] }), // locking block window
    K.box(0.0040, 0.0060, 0.0300, { bevel: 0.0003, p: [0.0125, 0.0022, z0 + 0.0140] }), // extractor slot
    K.cyl(0.0114 - 0.0004, z0 - 0.002, z0 + 0.0016, { ch: 0, seg: 40 }), K.cyl(0.0008, z0 - 0.001, z0 + 0.004, { ch: 0, seg: 10 }),
    ...[0, 1, 2].map((i) => K.box(0.0300, 0.0010, 0.0012, { bevel: 0.0003, p: [0, r, -0.0980 - i * 0.0030] })),
  ]);
  b.add(body, M.bolt); b.add(K.box(0.0142, 0.0050, 0.0150, { bevel: 0.0008, p: [0, 0.0080, -0.1300] }), M.bolt);
  b.add(K.side([[z0 - 0.0030, 0.0004], [z0 + 0.0010, 0.0004], [z0 + 0.0270, 0.0002], [z0 + 0.0270, 0.0042], [z0 - 0.0030, 0.0042, 0.0008]], 0.0024, { x: 0.0109, bevel: 0.0004 }), M.bolt);
  b.add(K.pin(0.0011, 0.0010, 0.0022, z0 + 0.0215, { x: 0.0122, ch: 0.0002 }), M.bolt);
  b.add(K.front(arc(0, -0.004, 0.0088, 0.2, Math.PI - 0.2, 14).concat([[-0.0086, -0.0085], [0.0086, -0.0085]]), -0.0902, -0.0800, { bevel: 0.0006 }), M.bolt); b.add(K.cyl(0.0022, -0.0805, -0.0785, { p: [0, -0.002, 0], seg: 16 }), M.bolt); // tail and firing pin
  const s = part('slideBlock', { pivot: [0, -0.018, -0.105] }); // rides on the action bars, carries the bolt
  s.add(K.csg(K.side([[-0.1300, -0.0092], [-0.0880, -0.0092], [-0.0880, -0.0240, 0.002], [-0.1220, -0.0240, 0.002], [-0.1300, -0.0160]], 0.0236, { bevel: 0.0006 }), K.box(0.0130, 0.0300, 0.0200, { bevel: 0, p: [0, -0.0165, -0.1140] })), M.steel);
  for (const q of [-1, 1]) s.add(K.box(0.0024, 0.0072, 0.0100, { p: [q * 0.0127, -0.0185, -0.1020], bevel: 0.0003 }), M.steel);

  const c = part('carrier', { pivot: [0, -0.0310, -0.0745] }); // lifter: skeletonised fork with side arms
  c.add(K.csg(K.top([[-0.0112, -0.1570, 0.002], [-0.0052, -0.1570, 0.002], [-0.0048, -0.1130, 0.0045], [0.0048, -0.1130, 0.0045], [0.0052, -0.1570, 0.002], [0.0112, -0.1570, 0.002], [0.0112, -0.0830], [-0.0112, -0.0830]], -0.0418, -0.0390, { bevel: 0.0005 }), K.cyl(0.0112, -0.17, -0.07, { ch: 0, seg: 40, p: [0, -0.0290, 0] })), M.steel);
  for (const q of [-1, 1]) c.add(K.side([[-0.1000, -0.0412], [-0.0800, -0.0412], [-0.0700, -0.0340, 0.003], [-0.0700, -0.0272, 0.003], [-0.0790, -0.0272, 0.003], [-0.0850, -0.0350, 0.004]], 0.0018, { x: q * 0.0104, bevel: 0.0004 }), M.steel);
}

export function buildTrigger({ K, M, part }) {
  const g = part('lower'), x = 0.0121, SY = -0.0528, SZ = 0.0186; // SY, SZ: safety button
  g.add(K.box(x * 2 - 0.0004, 0.0125, 0.0900, { bevel: 0.0005, p: [0, -0.03630, -0.0365] }), M.polymerFine); // plate, flush with the belly
  // one casting: the bow swells into the plate at both roots
  const bowOut = smooth([[-0.0700, -0.0424], [-0.0625, -0.0440], [-0.0560, -0.0496], [-0.0505, -0.0598], [-0.0425, -0.0690], [-0.0300, -0.0742], [-0.0120, -0.0754], [0.0050, -0.0736], [0.0165, -0.0676], [0.0232, -0.0586], [0.0258, -0.0490], [0.0258, -0.0424]]), bowIn = smooth([[0.0060, -0.0440], [0.0094, -0.0468], [0.0108, -0.0540], [0.0086, -0.0630], [0.0020, -0.0692], [-0.0100, -0.0722], [-0.0240, -0.0716], [-0.0350, -0.0676], [-0.0424, -0.0590], [-0.0466, -0.0500], [-0.0500, -0.0452], [-0.0540, -0.0440]]);
  g.add(K.side([...bowOut, [0.0040, -0.0400], [-0.0500, -0.0400]], 0.0130, { bevel: 0.0020, bseg: 3, holes: [bowIn], crease: 60 }), M.polymerFine);
  const root = (w, P) => g.add(K.side(P, w, { bevel: 0.0026, bseg: 4, crease: 60, seg: 8 }), M.polymerFine); // swollen roots
  root(0.0160, [[-0.0730, -0.0400], [-0.0730, -0.0430], [-0.0640, -0.0440, 0.006], [-0.0556, -0.0505, 0.004], [-0.0522, -0.0560], [-0.0474, -0.0500], [-0.0500, -0.0452, 0.004], [-0.0440, -0.0400]]); root(0.0186, [[0.0040, -0.0400], [0.0106, -0.0470, 0.004], [0.0120, -0.0560, 0.004], [0.0160, -0.0610, 0.004], [0.0210, -0.0590, 0.004], [0.0252, -0.0490, 0.006], [0.0254, -0.0400]]);
  for (const s of [-1, 1]) g.add(K.xf(K.tube(0.0050, 0.0041, -0.0007, 0.0007, { ch: 0.0003, seg: 32 }), { r: [0, 90, 0], p: [s * 0.0092, SY, SZ] }), M.polymerFine);
  const t = part('trigger', { pivot: [0, -0.0350, -0.0030] });
  const face = smooth([[-0.0085, -0.0395], [-0.0052, -0.0455], [-0.0022, -0.0515], [-0.0004, -0.0575], [-0.0009, -0.0625], [-0.0032, -0.0666], [-0.0058, -0.0686]], 5), back = smooth([[-0.0044, -0.0706], [0.0004, -0.0685], [0.0036, -0.0640], [0.0046, -0.0580], [0.0030, -0.0515], [0.0022, -0.0455], [0.0036, -0.0395]], 5);
  t.add(K.side([...face, ...back], 0.0078, { bevel: 0.0014, bseg: 3, crease: 60 }), M.steel);
  const h = part('hammer', { pivot: [0, -0.0330, -0.0420] });
  h.add(K.side([[-0.0480, -0.0360, 0.003], [-0.0360, -0.0370, 0.003], [-0.0400, -0.0240, 0.004], [-0.0480, -0.0080, 0.002], [-0.0560, -0.0085, 0.002], [-0.0520, -0.0240, 0.004]], 0.0085, { bevel: 0.0006, holes: [{ c: [-0.0420, -0.0325], r: 0.0024 }] }), M.steel);
  const s = part('selector', { pivot: [0, SY, SZ] });
  s.add(K.pin(0.0039, 0.0200, SY, SZ, { ch: 0.0007, seg: 28, x: 0.0014 }), M.steel); s.add(K.pin(0.0028, 0.0006, SY, SZ, { ch: 0.0002, seg: 28, x: 0.0115 }), M.steel); s.add(K.pin(0.00395, 0.0011, SY, SZ, { ch: 0, seg: 28, x: -0.0076 }), M.paintRed);
  const l = part('slideRelease', { pivot: [-0.0080, -0.0420, -0.0600] }); // action bar lock, left front of the guard
  l.add(K.side([[-0.0575, -0.0410], [-0.0475, -0.0410], [-0.0452, -0.0480, 0.002], [-0.0470, -0.0545, 0.002], [-0.0530, -0.0545, 0.002]], 0.0026, { x: -0.0086, bevel: 0.0005 }), M.steel);
  for (let i = 0; i < 4; i++) l.add(K.box(0.0010, 0.0007, 0.0062, { bevel: 0.0002, p: [-0.0101, -0.0482 - i * 0.0016, -0.0494] }), M.steel);
}

export function buildShells({ K, M, part }) {
  const live = shell(D.SHELL), fired = shell(0.0680, true), z = D.BOLT_FACE + 0.0015;
  const add = (p, s, at) => { p.add(s.brass, M.brass, at); p.add(s.hull, M.hull, at); p.add(s.primer, M.brass, at); return p; };
  add(part('round', { pivot: [0, 0, z] }), live, { p: [0, 0, z] }); add(part('spent', { pivot: [0, 0, z] }), fired, { p: [0, 0, z] });
  add(part('shell', { pivot: [0, 0, 0] }), live); // origin at the case head; posed by clips
  return { add, live };
}
