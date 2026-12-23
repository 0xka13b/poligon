import { D } from './m249-dims.js';
import * as G from './m249-geo.js';
/** barrel group: barrel, gas block, front sight, heat shield, carrying handle */
export function buildBarrel({ K, M, O, part, marks }) {
  const p = part('barrel', { pivot: [0, 0, D.BREECH] }), sh = D.SHOULDER[O.barrel] * 1000, crown = sh - 15, para = O.barrel === 'para';
  p.add(G.lathe([[-192, 6], [-192, 12.2], [-193.5, 13], [-206, 13], [-207, 12.2], [-222, 12.2], [-223, 13.4], [-236, 13.4], [-238, 12], [-262, 11.6], [-300, 11.2], [-470, 9.9], [-487, 9.7], [-522, 9.7], [-524, 9.2], ...(para ? [] : [[-560, 8.9], [-622, 8.6], [-623, 9.0], [-634, 9.0]]), [sh + 0.6, 8.6], [sh, 8.0], [sh, 6.1]].reverse(), { seg: 48 }), M.steel);
  p.add(G.lathe([[sh + 0.4, 5.2], [sh + 0.4, 5.9], [sh - 1.2, 5.9], ...G.seq(10, (i) => [[sh - 1.6 - i * 1.25, 6.3], [sh - 2.2 - i * 1.25, 5.75]]).flat(), [crown + 0.6, 6.0], [crown, 5.5], [crown, 5.2]].reverse(), { seg: 32, crease: 20 }), M.steel);
  p.add(G.rifled(5.3, 2.85, crown, crown + 1.4), M.steel); p.add(G.rifled(5.2, 2.85, crown + 1.4, crown + 24), M.bore); p.add(G.cyl(3.1, crown + 22, crown + 23, 0, 0, { ch: 0 }), M.bore);
  p.add(G.tube(6.1, 2.9, -205, -192.4, 0, 0, { ch: 0.8 }), M.steel); p.add(G.cyl(3, -206, -204.8, 0, 0, { ch: 0 }), M.bore);
  // gas block: one casting round the barrel and the gas cylinder
  const gy = D.GAS_Y * 1000, casting = [...G.arc(0, 0, 13.4, -32, 212, 26), ...G.arc(0, gy, 14.2, 148, 392, 26)];
  p.add(G.front(casting, -519, -489, { bevel: 1.1, holes: [G.arc(0, 0, 9.6, 0, -345, 23), G.arc(0, gy, 9.5, 0, -345, 23)] }), M.receiver);
  p.add(G.front([...G.arc(0, 0, 14.6, -30, 210, 24), [-9, -13], [9, -13]], -494, -490.5, { bevel: 0.5, holes: [G.arc(0, 0, 9.6, 0, -345, 23)] }), M.receiver);
  p.add([...G.both(G.pinX(2, 12.4, 14.0, -9.5, -497)), ...G.both(G.pinX(1.6, 13, 14.7, gy, -512))], M.steel);
  // regulator: collar, knurled ring, lever and gas port nose
  p.add([G.lathe([[-548, 0], [-548, 5.2], [-547, 6], [-541, 6], [-540, 9.2], [-519.5, 9.2], [-519.5, 0]], { seg: 32, p: [0, gy, 0] })], M.steel);
  p.add(G.knurl(12.2, -538, -527, 28, 0.8, [0, gy, 0]), M.steel); p.add(G.lathe([[-526.8, 0], [-526.8, 12.6], [-526, 13.2], [-521, 13.2], [-520.4, 12.6], [-520.4, 0]], { seg: 36, p: [0, gy, 0] }), M.steel);
  p.add(G.bx(-3, 3, gy - 21, gy - 10, -536, -529, 0.8), M.steel); p.add(G.tube(3.6, 2, -549.5, -546, 0, gy), M.steel); p.add(G.cyl(2.1, -548.6, -548.2, 0, gy, { ch: 0 }), M.bore);
  // front sight tower
  p.add(G.side([[-520, 8], [-494, 8], [-497.5, 30, 6], [-499, 53, 1.5], [-517, 53, 1.5], [-518, 30, 6]], 13, { bevel: 1.2, bseg: 2, holes: [[[-514, 20, 2.5], [-501.5, 20, 2.5], [-503, 37, 2.5], [-514, 37, 2.5]]] }), M.receiver);
  p.add(G.front([[-11, 52, 2], [11, 52, 2], [11.4, 56.5, 1], [-11.4, 56.5, 1]], -517, -499, { bevel: 0.6 }), M.receiver);
  for (const s of [-1, 1]) { const w = [[10.2, 53], [12.2, 60], [11.6, 68], [8.4, 74.6], [6.6, 73.4], [9.5, 67], [10.1, 60], [8.2, 53]].map(([x, y]) => [x * s, y]); p.add(G.front(s < 0 ? w.reverse() : w, -515.5, -500.5, { bevel: 0.5, crease: 40 }), M.receiver); }
  p.add([G.pinY(3.4, 56, 58.2, 0, -508), G.pinY(2.1, 58, 60.6, 0, -508), G.pinY(1.25, 60.4, 66, 0, -508, { ch: 0.1, seg: 16 })], M.steel);
  p.add([G.screw(-1, 2.2, -6.4, 45, -508), G.screw(1, 2.2, 6.4, 45, -508)], M.steel);
  // heat shield: thin sheet with three rows of slots
  const skin = G.arcWall(0.0186, 0.0174, -14, 194, -0.440, -0.272, { n: 40, bevel: 0.0003 }), cut = [];
  for (const a of [32, 90, 148]) for (let i = 0; i < 5; i++) cut.push(K.xf(K.xf(G.top([[-3.5, -11, 3.3], [3.5, -11, 3.3], [3.5, 11, 3.3], [-3.5, 11, 3.3]], 14, 22, { bevel: 0 }), { p: [0, 0, -0.4210 + i * 0.0325] }), { r: [0, 0, a - 90] }));
  p.add(K.csg(skin, K.merge(cut)), M.receiver);
  for (const z of [-438, -277]) p.add(G.arcWall(0.0193, 0.0110, -14, 194, (z - 2) / 1000, (z + 2) / 1000, { n: 36 }), M.receiver);
  // carrying handle, folded to the right so it clears the sight line
  p.add(G.front([...G.arc(0, 0, 16.6, -38, 218, 26)], -268, -240, { bevel: 1, holes: [G.arc(0, 0, 11.5, 0, -345, 23)] }), M.receiver);
  p.add(G.bx(5, 19, 8, 19, -264, -244, 1.6), M.receiver); p.add(G.cyl(4.6, -267, -241, 15.5, 16.5), M.steel); p.add(G.cyl(2.4, -268.5, -239.5, 15.5, 16.5), M.steel);
  const piv = [15.5, 16.5], tilt = (g) => { K.xf(g, { p: [-piv[0] / 1000, -piv[1] / 1000, 0] }); K.xf(g, { r: [0, 0, -54] }); return K.xf(g, { p: [piv[0] / 1000, piv[1] / 1000, 0] }); }, hx = piv[0], hy = piv[1];
  p.add(tilt(G.tube(7, 4.4, -262, -246, hx, hy)), M.receiver);
  p.add(tilt(G.pipe([[hx, hy + 5, -254], [hx, hy + 20, -254], [hx, hy + 36, -256], [hx, hy + 44, -264], [hx, hy + 45.5, -276], [hx, hy + 45.5, -330], [hx, hy + 45.5, -372]], 3.6, { seg: 40, rad: 14 })), M.steel);
  p.add(tilt(G.lathe([[-374, 0], [-374, 9], [-372.6, 10.4], [-369, 10.8], ...G.seq(9, (i) => { const z = -365 + i * 9.4; return [[z, 10.8], [z + 0.8, 9.9], [z + 2, 9.9], [z + 2.8, 10.8]]; }).flat(), [-284, 10.8], [-281, 10], [-280, 8.6], [-280, 0]], { seg: 32, p: [hx, hy + 45.5, 0] })), M.furniture);
  p.add(tilt(G.cyl(4.2, -376, -373.6, hx, hy + 45.5)), M.steel);
  marks?.add(p, 'FN 5.56 NATO  C MP', [0.0101, 0.0009, -0.4640], [0, 90, 0], 0.0032); marks?.add(p, '1:7', [-0.0101, 0.0009, -0.4600], [0, -90, 0], 0.0032);
  return { shoulder: sh / 1000 };
}
/** gas cylinder, bipod yoke and the polymer handguard */
export function buildFore({ K, M, O, part }) {
  const g = part('gasTube', { pivot: [0, D.GAS_Y, -0.36] }), y = D.GAS_Y * 1000, R = D.GAS_R * 1000;
  g.add(G.tube(R, 9.6, -489.5, -247, 0, y, { seg: 40 }), M.steel); g.add([G.tube(13.4, 11, -484, -478, 0, y), G.tube(13.4, 11, -457, -451, 0, y)], M.steel);
  g.add(G.front([...G.arc(0, y, 14.4, -40, 220, 24), [-10.5, y - 13.5, 1.5], [-10.5, y - 17, 1], [10.5, y - 17, 1], [10.5, y - 13.5, 1.5]], -477.6, -457.4, { bevel: 0.9 }), M.steel);
  g.add([...G.both(G.pinX(3.2, 13.5, 16.4, y - 3, -467.5)), ...G.both(G.pinX(1.7, 10, 11.6, y - 14.6, -463))], M.steel);
  const h = part('handguard', { pivot: [0, -0.035, -0.345] }), sec = (o) => [...G.arc(0, 0, 19.6, -22, -158, 18), [-21 - o, -7.2, 1.2], [-25.4 - o, -13, 4], [-24.8 - o, -45, 11], [-13, -59 - o, 8], [13, -59 - o, 8], [24.8 + o, -45, 11], [25.4 + o, -13, 4], [21 + o, -7.2, 1.2]].reverse();
  h.add(G.front(sec(0), -441, -252, { bevel: 1.6, bseg: 2, seg: 8 }), M.furniture);
  const band = (o) => [[0, -24], [-19, -20], [-25.4 - o, -17, 1.6], [-24.8 - o, -45, 11], [-13, -59 - o, 8], [13, -59 - o, 8], [24.8 + o, -45, 11], [25.4 + o, -17, 1.6], [19, -20]].reverse();
  for (let i = 0; i < 11; i++) h.add(G.soft(G.front(band(1.5), -424.5 + i * 13.4, -416.5 + i * 13.4, { bevel: 1.1, bseg: 2, seg: 8 }), 0.45), M.furniture);
  h.add([G.front(sec(1.2), -441.6, -431, { bevel: 1, seg: 8 }), G.front(sec(1.2), -268, -251.5, { bevel: 1, seg: 8 })], M.furniture);
  for (const s of [-1, 1]) { h.add(G.screw(s, 3.1, s * 26.4, -24, -260), M.steel); h.add(G.rivet(s, 26.3, -24, -436.4, 2.4), M.steel); }
  h.add(G.pinX(2.6, -28.2, 28.2, -40, -260), M.steel);
  if (O.underbarrel === 'vgrip' || O.underbarrel === 'agrip' || O.underbarrel === 'stop') { h.add(K.rail(0.105), M.alu, { p: [0, -0.0668, -0.352], r: [0, 0, 180] }); h.add(G.bx(-8, 8, -62.6, -58, -402, -302, 0.6), M.alu); }
  if (O.tactical !== 'none') { h.add(K.rail(0.075), M.alu, { p: [0.0352, -0.030, -0.386], r: [0, 0, -90] }); h.add(G.bx(24, 30.6, -36, -24, -422, -350, 0.6), M.alu); }
}
