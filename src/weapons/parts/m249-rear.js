import { D } from './m249-dims.js';
import * as G from './m249-geo.js';
export function buildStock({ K, M, O, part }) {
  const s = part('stock', { pivot: [0, -0.02, 0.055] });
  s.add(G.front([[-20.6, 8.4, 6], [-23.4, -44, 5], [-16, -49, 4], [16, -49, 4], [23.4, -44, 5], [20.6, 8.4, 6]], 55, 63, { bevel: 1, bseg: 2 }), M.steel);
  s.add([G.pinX(3, -24.6, 24.6, -40, 59.2), G.pinX(3, -23.2, 23.2, 1, 59.2)], M.steel);
  if (O.stock === 'para') {
    for (const x of [-17, 17]) { s.add(G.cyl(6.2, 60, 299, x, -6, { seg: 30 }), M.steel); s.add(G.tube(9.4, 6.1, 62, 96, x, -6), M.receiver); s.add(G.seq(4, (i) => G.lathe([[118 + i * 40, 5.6], [118 + i * 40, 6.4], [122 + i * 40, 6.4], [122 + i * 40, 5.6]], { seg: 28, p: [x, -6, 0] })), M.steel); }
    s.add([G.front([[-19, 4, 4], [19, 4, 4], [19, -40, 8], [-19, -40, 8]].reverse(), 62, 88, { bevel: 1.6, bseg: 2 })], M.receiver); s.add(G.cyl(12, 86, 112, 0, -26, { ch: 1.6, seg: 40 }), M.receiver); s.add(G.cyl(7, 111, 113, 0, -26), M.steel);
    s.add(G.pinX(4.4, 18, 29, -24, 76), M.steel); s.add(G.pinX(6.2, 27, 31.5, -24, 76), M.steel);
    // butt: cast frame with a curved shoulder plate
    s.add(G.front([[-26, 3, 6], [26, 3, 6], [26, -15, 6], [-26, -15, 6]].reverse(), 288, 304, { bevel: 1.8, bseg: 2 }), M.receiver);
    s.add(G.side([[292, 6, 3], [303, 9, 4], [314, 8, 4], [317, -10], [316, -50], [311, -92], [305, -108, 5], [297, -109, 4], [299, -92], [303.5, -50], [302, -24, 8], [292, -14, 3]], 30, { bevel: 2.2, bseg: 3, holes: [[[307, -30, 2], [312, -30, 2], [311, -56, 2], [307.5, -56, 2]].reverse()] }), M.receiver);
    s.add(G.seq(13, (i) => { const y = -98 + i * 8; return G.bx(-13, 13, y - 1.5, y + 1.5, plateZ(y) - 1, plateZ(y) + 1.4, 0.6); }), M.rubber);
    // casting webs under the tube sockets, locking collar and its release
    for (const x of [-17, 17]) { s.add(G.tube(9.2, 6.1, 272, 292, x, -6, { ch: 0.9 }), M.receiver); s.add(G.side([[279, -12, 1], [304, -12], [306, -66], [302.4, -66, 2], [298, -34, 16], [279, -17, 2]], 5.4, { x: x * 0.7, bevel: 1.1, bseg: 2 }), M.receiver); }
    s.add([G.pinX(2.6, -28, 28, -6, 297), G.pinY(3, -36.5, -40, 0, 76)], M.steel); s.add(G.seq(3, (i) => G.bx(-14 , 14, -35.6 + i * 9, -33.4 + i * 9, 87.4, 88.8, 0.4)), M.receiver);
  } else {
    const prof = [[53, 11, 1], [90, 13.5, 300], [150, 14, 900], [326, 9, 200], [343, 7, 6], [347.5, -40, 400], [346, -106, 7], [338, -114, 7], [306, -111, 60], [226, -76, 300], [150, -55, 260], [92, -50.5, 200], [53, -48, 1]];
    let body = G.side(prof, 40, { bevel: 7, bseg: 5, seg: 14 });
    const pocket = (x0, x1) => G.side([[236, -14, 7], [322, -18, 7], [324, -90, 9], [309, -94, 9], [236, -64, 9]], x1 - x0, { x: (x0 + x1) / 2, bevel: 0 }), groove = (x) => G.side([[92, -2, 4], [214, -4, 4], [214, -44, 8], [160, -42, 9], [92, -36, 6]], 3, { x, bevel: 0 });
    body = K.csg(body, [K.merge([pocket(-30, -17.2), pocket(17.2, 30), groove(-20.4), groove(20.4)]), G.side(G.slot(303, -2, 26, 9), 60, { bevel: 0 })]);
    s.add(G.soft(body, 0.35), M.furniture);
    for (const x of [-17.9, 17.9]) for (let i = 0; i < 4; i++) { const z = 254 + i * 17; s.add(G.soft(G.side([[z - 2, -18], [z + 2, -18], [z + 2, -72 - i * 6.6], [z - 2, -70.6 - i * 6.6]], 2.2, { x, bevel: 0.7 }), 0.4), M.furniture); }
    for (const q of [-1, 1]) { s.add(G.screw(q, 3.4, q * 18.8, -10, 104), M.steel); s.add(G.screw(q, 3.4, q * 18.8, -30, 104), M.steel); }
    // butt plate with ribs and the folded shoulder rest
    s.add(G.side([[343, 6, 3], [349, 4, 3], [351, -40, 40], [349.5, -106, 6], [343, -112, 5], [345, -60], [345, -20]], 36, { bevel: 2, bseg: 3 }), M.rubber);
    s.add(G.seq(12, (i) => G.bx(-14, 14, -99 + i * 7.6, -95.6 + i * 7.6, 348.4, 351.6, 0.7)), M.rubber);
    s.add([G.side([[322, 12.4, 2], [347, 9.6, 3], [353.5, 5, 3], [353.6, -16, 2], [350, -16, 1], [349.6, 2, 3], [344.6, 6, 2], [322, 9, 1]], 30, { bevel: 0.8 }), G.pinX(2.6, -16.5, 16.5, 10.4, 324)], M.steel);
    s.add(G.pipe([[-19, 0, 296], [-25.5, 0, 296], [-25.5, -4, 311], [-19, -4, 311]], 1.8, { seg: 24 }), M.steel);
  }
}
const plateZ = (y) => { const T = [[-98, 308.6], [-92, 311], [-50, 316], [-10, 317], [8, 314]]; for (let i = 1; i < T.length; i++) if (y <= T[i][0]) return T[i - 1][1] + (T[i][1] - T[i - 1][1]) * (y - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return 314; };
/** ammunition container under the receiver */
export function buildBox({ K, M, O, part, marks }) {
  const nut = O.magazine === 'nut', B = nut ? D.POUCH : D.BOX, [x0, x1, y0, y1, z0, z1] = [B.x0, B.x1, B.y0, B.y1, B.z0, B.z1].map((n) => n * 1000), m = part('magazine', { pivot: [0, D.BOX.y1, -0.160] }), mx = D.MOUTH[0] * 1000, cx = (x0 + x1) / 2, w = x1 - x0;
  const lid = (y, h, e) => { let g = G.front([[x0 - e, y, 2], [x1 + e, y, 2], [x1 + e, y + h, 3], [x0 - e, y + h, 3]].reverse(), z0 - e, z1 + e, { bevel: 1.2, bseg: 2 }); return K.csg(g, G.bx(mx - 8, mx + 8, y - 5, y + h + 5, -190, -126, 0)); };
  // dovetail clamp and latch shared by both containers
  m.add([G.front([[-23, -56.4], [23, -56.4], [23, -49.6, 1], [19.4, -49.6, 0.6], [19.4, -54, 0.5], [-19.4, -54, 0.5], [-19.4, -49.6, 0.6], [-23, -49.6, 1]].reverse(), -192, -128, { bevel: 0.6 }), G.bx(-9, 9, -57, -48.8, -114, -109, 1)], M.polymer);
  m.add([G.bx(mx - 11, mx - 8, -57, -50, -192, -124, 0.8), G.bx(mx + 8, mx + 11, -57, -46, -192, -124, 0.8), G.bx(mx - 11, mx + 11, -57, -51.5, -193.5, -190.4, 0.8), G.bx(mx - 11, mx + 11, -57, -51.5, -125.6, -122.5, 0.8)], M.polymer);
  m.add(G.bx(mx - 8.5, mx + 8.5, -66, -64, -191, -125, 0), M.bore);
  if (nut) {
    m.add(lid(-62, 5.6, 0.6), M.polymer);
    const mid = (z0 + z1) / 2000, sec = (y, a, b, n, dx = 0) => ({ p: [(cx + dx) / 1000, y / 1000, mid], w: a / 1000, h: b / 1000, a: 90, n });
    m.add(K.loft([sec(-60, w - 1, z1 - z0 - 1, 7), sec(-70, w + 3, z1 - z0 + 3, 5.4), sec(-92, w + 8, z1 - z0 + 8, 4.4, -1), sec(-120, w + 7, z1 - z0 + 9, 4.2, 1), sec(-142, w - 1, z1 - z0 + 3, 4), sec(-154, w - 16, z1 - z0 - 12, 3.6), sec(-158, w - 40, z1 - z0 - 36, 3)], { seg: 72, sub: 6 }), M.fabric);
    const ring = (y, a, b, r) => { const P = [], n = 40; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, e = 2 / 4.6, C = Math.cos(t), S = Math.sin(t); P.push([cx + Math.sign(C) * Math.abs(C) ** e * a / 2, y, mid * 1000 + Math.sign(S) * Math.abs(S) ** e * b / 2]); } return G.pipe(P, r, { closed: true, seg: 120, rad: 8 }); };
    m.add([ring(-65.6, w + 2.2, z1 - z0 + 2.2, 1.5), ring(-143.4, w - 1.5, z1 - z0 + 2.6, 1.5)], M.fabric);
    for (const z of [z1 + 4.6]) { m.add(G.bx(cx - 13, cx + 13, -140, -63, z - 1.2, z + 1.0, 0.8), M.fabric); m.add([G.bx(cx - 16, cx + 16, -112, -92, z + 0.6, z + 4.6, 1.4), G.bx(cx - 9, cx + 9, -107, -97, z + 4.2, z + 5.6, 0.6)], M.polymer); }
    for (const z of [z0 - 4]) m.add(G.bx(cx - 13, cx + 13, -138, -63, z - 1, z + 1.2, 0.8), M.fabric);
    marks.add(m, '100 RDS 5.56MM LINKED', [cx / 1000, -0.0800, z1 / 1000 + 0.00575], [-3, 0, 0], 0.0040);
    return { grip: [cx / 1000 - 0.012, y0 / 1000, mid], radius: 0.001 };
  }
  const body = G.front([[x0, y0, 12], [x1, y0, 12], [x1, -66, 3], [x0, -66, 3]].reverse(), z0, z1, { bevel: 2.4, bseg: 3, seg: 10 });
  const rec = (z, s) => G.front([[x0 + 9, y0 + 9, 8], [x1 - 9, y0 + 9, 8], [x1 - 9, -80, 5], [x0 + 9, -80, 5]].reverse(), z - s * 1.4, z + s * 5, { bevel: 0 });
  m.add(G.soft(K.csg(body, K.merge([rec(z1, 1), rec(z0, -1)])), 0.5), M.polymer);
  for (const [z, s] of [[z1 - 1.4, 1], [z0 + 1.4, -1]]) for (const x of [x0 + 26, x0 + 119 - 3]) m.add(G.soft(G.bx(x - 3, x + 3, y0 + 10, -81, z - 0.5, z + 1.6, 0.8), 0.5), M.polymer);
  m.add(lid(-66.4, 9.6, 1.2), M.polymer);
  for (let i = 0; i < 7; i++) for (const x of [x0, x1]) m.add(G.soft(G.bx(x - 1.8, x + 1.8, -166.5 + i * 7, -162.5 + i * 7, z0 + 14, z1 - 14, 1.3), 0.5), M.polymer);
  m.add([G.bx(x1 - 1, x1 + 3.6, -86, -58, -176, -143, 1.4), G.bx(x1 + 2.6, x1 + 4.8, -84, -78, -172, -147, 0.8)], M.polymer); m.add(G.cyl(1.8, z0 + 6, z1 - 6, x0 - 1.6, -66.6), M.steel);
  m.add(G.pipe([[cx - 30, y0 + 3, z1 + 0.4], [cx - 28, y0 + 3, z1 + 5], [cx + 28, y0 + 3, z1 + 5], [cx + 30, y0 + 3, z1 + 0.4]], 1.6, { seg: 40 }), M.steel);
  const mk = (t, y, h, dx = 0) => marks.add(m, t, [cx / 1000 + dx, y, z1 / 1000 - 0.00125], [0, 0, 0], h);
  mk('200 CARTRIDGES', -0.0960, 0.0095); mk('5.56MM  LINKED  M27', -0.1090, 0.0072); mk('4 BALL M855 / 1 TRACER M856', -0.1200, 0.0052); mk('M249', -0.1420, 0.0165); mk('LOT  LC-04D118-007', -0.1590, 0.0045);
  marks.add(m, 'M249', [x0 / 1000 - 0.00035, -0.0920, (z0 + z1) / 2000], [0, -90, 0], 0.0120); marks.add(m, '200 RDS 5.56MM', [x0 / 1000 - 0.00035, -0.1065, (z0 + z1) / 2000], [0, -90, 0], 0.0066);
  return { grip: [x0 / 1000 + 0.044, y0 / 1000, (z0 + z1) / 2000], radius: 0.001 };
}
