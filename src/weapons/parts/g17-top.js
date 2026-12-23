// G17 slide, sights, barrel and the small parts that live in them. Metres, gun space.
import * as THREE from 'three';
import * as K from '../kit.js';
export const S = { rear: 0.0680, front: -0.1180, w: 0.01275, flat: 0.0086, top: 0.0105, shoulder: 0.0064, bottom: -0.0117, breech: -0.0060, port: [-0.0396, -0.0060], travel: 0.0450, sightY: 0.0168, rearSight: 0.0565, frontSight: -0.1070, rmr: [0.0010, 0.0472], rodY: -0.0143, deck: 0.0081 };
const both = [1, -1], cut0 = { bevel: 0 };

export function slideShell({ windows, rmr }) {
  const { w, flat, top, shoulder, bottom } = S;
  let g = K.front([[flat, top, 0.0012], [w, shoulder, 0.0012], [w, bottom, 0.0004], [-w, bottom, 0.0004], [-w, shoulder, 0.0012], [-flat, top, 0.0012]], S.front, S.rear, { bevel: 0.0007, bseg: 2, seg: 4 });
  g = K.csg(g, K.cyl(0.0074, S.front, -0.1100, { ch: 0.0006, seg: 40, p: [0, S.rodY, 0] }), 'add');
  const C = [
    K.box(0.0186, 0.0300, 0.0714, { p: [0, 0.0079 - 0.0150, -0.0394 - 0.0357], bevel: 0 }),                                                        // barrel tunnel
    K.box(0.0186, 0.0300, 0.0337, { p: [0, 0.0040 - 0.0150, -0.02285], bevel: 0 }),                                                               // under the port
    K.box(0.0172, 0.0120, 0.0690, { p: [0, -0.0043 - 0.0060, 0.0295], bevel: 0 }),                                                                 // breech block underside
    K.lathe([[-0.1190, 0], [-0.1190, 0.0083], [-0.1180, 0.0083], [-0.1174, 0.00765], [-0.1000, 0.00765], [-0.1000, 0]], { seg: 64 }), K.cyl(0.0056, -0.13, -0.1000, { ch: 0, seg: 36, p: [0, S.rodY, 0] }),
    K.cyl(0.0043, S.breech + 0.0016, 0.0700, { ch: 0, seg: 28 }), K.cyl(0.0011, -0.0100, 0.0010, { ch: 0, seg: 14 }),                                  // striker channel, firing pin hole
    K.front([[-0.0088, 0.0200], [-0.0088, 0.0036, 0.0008], [0.0060, -0.0022], [0.0200, -0.0022], [0.0200, 0.0200]], S.port[0], S.port[1], { bevel: 0, seg: 3 }), // ejection port
    K.side([[-0.0058, -0.0014], [0.0232, -0.0014, 0.0010], [0.0232, 0.0036, 0.0010], [-0.0064, 0.0036]], 0.0050, { x: w, bevel: 0 }),                  // extractor bed
  ];
  const groove = (z, lean = 0, y0 = -0.0100, d = 0.0009) => both.map((s) => K.xf(K.front([[-d, -0.00045], [0.0004, -0.00100], [0.0004, 0.00100], [-d, 0.00045]].map(([a, b]) => [s * a, b]), -0.0140, 0.0140, cut0), { r: [90 + lean, 0, 0], p: [s * w, y0 + 0.0140, z] }));
  C.push(K.ribs(9, 0.00285, (d) => groove(0.0508 + d)));
  if (windows) {
    C.push(K.ribs(7, 0.00285, (d) => groove(-0.1012 + d, 0)));
    for (const z of [-0.0820, -0.0635]) { // lightening windows: slanted on the flanks, slots on top
      C.push(K.side([[z - 0.0072, -0.0062, 0.0014], [z + 0.0040, -0.0062, 0.0014], [z + 0.0072, 0.0042, 0.0014], [z - 0.0040, 0.0042, 0.0014]], 0.05, { bevel: 0, seg: 4 }));
      C.push(K.top([[-0.0052, z - 0.0066, 0.0018], [0.0052, z - 0.0066, 0.0018], [0.0052, z + 0.0066, 0.0018], [-0.0052, z + 0.0066, 0.0018]], 0.0060, 0.02, { bevel: 0, seg: 4 }));
    }
  }
  if (rmr) C.push(K.top([[-0.0200, S.rmr[0]], [0.0200, S.rmr[0]], [0.0200, S.rmr[1]], [-0.0200, S.rmr[1]]], S.deck, 0.0200, cut0));
  return K.csg(g, C);
}

/** black polymer irons; `up` raises them over an optic */
export function sights(up = 0) {
  const t = S.sightY + up, b = S.top - 0.0003, z = S.rearSight, f = S.frontSight, poly = [], white = [];
  let rear = K.csg(K.side([[z - 0.0068, b], [z + 0.0046, b], [z + 0.0046, t, 0.0005], [z - 0.0012, t, 0.0007], [z - 0.0066, b + 0.0022, 0.0008]], 0.0206, { bevel: 0.0005 }), K.front([[-0.0026, t + 0.002], [-0.0026, t - 0.0040, 0.0010], [0.0026, t - 0.0040, 0.0010], [0.0026, t + 0.002]], z - 0.02, z + 0.02, { bevel: 0, seg: 5 }));
  for (const s of both) rear = K.csg(rear, K.xf(K.box(0.006, 0.02, 0.03, { bevel: 0 }), { r: [0, 0, s * 14], p: [s * 0.0128, t - 0.0005, z] })); // tapered flanks
  poly.push(rear, K.side([[f - 0.0034, b], [f + 0.0032, b], [f + 0.0029, t, 0.0003], [f - 0.0006, t, 0.0005], [f - 0.0034, b + 0.0016, 0.0006]], 0.0034, { bevel: 0.0002 }));
  const o = 0.00365, i = 0.00300, d = t - 0.0040; // white U outline and dot, a hair proud of the faces
  white.push(K.front([[-o, t - 0.0004], [-o, d - 0.0008, 0.0018], [o, d - 0.0008, 0.0018], [o, t - 0.0004], [i, t - 0.0004], [i, d - 0.0002, 0.0014], [-i, d - 0.0002, 0.0014], [-i, t - 0.0004]], z + 0.0044, z + 0.0047, { bevel: 0, seg: 6 }));
  white.push(K.cyl(0.00115, f + 0.0024, f + 0.00318, { ch: 0.0001, seg: 24, p: [0, t - 0.0020, 0] }));
  return { poly, white };
}
/** polymer end cap: the face the shooter looks at */
export function coverPlate() {
  let g = K.front([[0.0072, 0.0074, 0.0020], [0.0098, 0.0044, 0.0014], [0.0098, -0.0098, 0.0016], [-0.0098, -0.0098, 0.0016], [-0.0098, 0.0044, 0.0014], [-0.0072, 0.0074, 0.0020]], 0.0660, 0.0689, { bevel: 0.0005, bseg: 2, seg: 5 });
  g = K.csg(g, [K.front(K.rect(-0.0074, -0.0076, 0.0074, -0.0066, 0.0003), 0.06835, 0.07, cut0), K.front(K.rect(-0.0074, -0.0058, 0.0074, -0.0052, 0.0002), 0.0685, 0.07, cut0), K.cyl(0.0018, 0.0672, 0.07, { ch: 0, seg: 20, p: [0, 0.0002, 0] })]);
  return [g, K.cyl(0.0040, 0.0560, 0.0664, { seg: 24 })];
}
/** right flank claw; its raised rib tells that a round is chambered */
export const extractor = () => [K.side([[-0.0074, -0.0009, 0.0005], [0.0227, -0.0009, 0.0008], [0.0227, 0.0031, 0.0008], [0.0040, 0.0031, 0.0012], [-0.0074, 0.0024, 0.0006]], 0.0026, { x: S.w - 0.0012, bevel: 0.0003 }),
  K.top([[S.w - 0.0010, -0.0072], [S.w + 0.0009, -0.0066, 0.0006], [S.w + 0.0009, -0.0030, 0.0010], [S.w - 0.0002, 0.0060], [S.w - 0.0010, 0.0060]], -0.0004, 0.0019, { bevel: 0.0002, seg: 4 })];
export const striker = () => K.lathe([[-0.0064, 0], [-0.0064, 0.0007], [-0.0034, 0.0009], [-0.0030, 0.0026], [0.0040, 0.0026], [0.0046, 0.0036], [0.0120, 0.0036], [0.0124, 0.0021], [0.0540, 0.0021], [0.0540, 0]], { seg: 28 });
export const strikerSpring = () => K.spring(0.0030, 0.00042, 0.0130, 0.0520, 13);

export function barrel({ thread }) {
  const steel = [], dark = [], R = 0.00715, front = -0.1190, B = S.breech - 0.0003;
  // tube: 1:250 polygonal bore, crown, outer steps
  const end = thread ? -0.1330 : front, ri = 0.0046;
  const prof = thread ? [[-0.0380, R], [-0.1190, R], [-0.1195, 0.0066], [-0.1205, 0.0061], ...ridges(-0.1210, -0.1322, 0.0008, 0.0067, 0.00615), [end, 0.0058], [end, ri + 0.0006], [end + 0.0007, ri]] : [[-0.0380, R], [front + 0.0012, R], [front + 0.0007, R - 0.00012], [front + 0.0003, R - 0.0004], [front + 0.00006, R - 0.0009], [front, R - 0.0013], [front, ri + 0.0011], [front + 0.0004, ri + 0.0007], [front + 0.0004, ri + 0.0005], [front + 0.0008, ri]];
  steel.push(K.lathe([[-0.0380, 0.0050], ...prof, [end + 0.0012, 0.0050], [-0.0380, 0.0050]], { seg: 64, crease: 42 }));
  steel.push(rifling(end + 0.0006, end + 0.0030, end, ri + 0.00002, 0.00026)); dark.push(rifling(end + 0.0030, end + 0.0260, end, ri + 0.00002, 0.00026), K.cyl(0.00485, -0.1000, -0.0270, { ch: 0, seg: 24 }));
  let block = K.front([[S.flat - 0.0003, 0.0103, 0.0009], [S.flat - 0.0003, -0.0078, 0.0010], [-S.flat + 0.0003, -0.0078, 0.0010], [-S.flat + 0.0003, 0.0103, 0.0009]], -0.0393, B, { bevel: 0.0005, bseg: 2, seg: 4 });
  block = K.csg(block, K.side([[-0.0330, -0.0050], [-0.0330, -0.0128, 0.001], [-0.0262, -0.0176, 0.001], [-0.0196, -0.0176, 0.001], [-0.0076, -0.0076, 0.002], [-0.0076, -0.0050]], 0.0098, { bevel: 0.0005 }), 'add');
  block = K.csg(block, [K.cyl(0.0050, -0.0262, 0.01, { ch: 0, seg: 36 }), K.cyl(0.0040, -0.05, -0.02, { ch: 0, seg: 24 }), K.xf(K.cyl(0.0062, -0.02, 0.02, { ch: 0, seg: 28 }), { r: [-38, 0, 0], p: [0, -0.0072, 0.0003] }), K.side([[-0.0290, -0.0118], [-0.0262, -0.0098], [-0.0215, -0.0128], [-0.0236, -0.0148]], 0.02, cut0)]);
  steel.push(block);
  return { steel, dark };
}
const ridges = (a, b, pitch, ro, ri) => { const o = [], n = Math.round(Math.abs(b - a) / pitch), d = (b - a) / n; for (let i = 0; i < n; i++) o.push([a + d * i, ri], [a + d * (i + 0.45), ro], [a + d * (i + 0.6), ro]); o.push([b, ri]); return o; };
/** visible first centimetres of the bore: rounded hexagon that twists */
function rifling(z0, z1, zRef, r, depth) {
  const N = 72, Mz = Math.ceil((z1 - z0) / 0.0014), at = (i, k) => { const z = z0 + (z1 - z0) * k / Mz, th = i / N * Math.PI * 2, tw = (z - zRef) * 25 * 3, q = r - depth * (0.5 + 0.5 * Math.cos(6 * (th - tw))); return [Math.cos(th) * q, Math.sin(th) * q, z]; }, p = [];
  for (let k = 0; k < Mz; k++) for (let i = 0; i < N; i++) { const a = at(i, k), b = at(i + 1, k), c = at(i + 1, k + 1), d = at(i, k + 1); p.push(...a, ...c, ...b, ...a, ...d, ...c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); return K.prep(g, { crease: 60 });
}
export const guideRod = () => [K.lathe([[-0.1176, 0.0014], [-0.1176, 0.0046], [-0.1170, 0.0052], [-0.1142, 0.0052], [-0.1142, 0.0037], [-0.0330, 0.0037], [-0.0330, 0.0058], [-0.0308, 0.0058], [-0.0308, 0]], { seg: 32, p: [0, S.rodY, 0] }), K.lathe([[-0.1160, 0], [-0.1160, 0.0015], [-0.1177, 0.0015]], { seg: 16, p: [0, S.rodY, 0] })];
export const recoilSpring = () => K.pipe(Array.from({ length: 15 * 14 + 1 }, (_, i) => { const t = i / 210, a = t * 15 * 6.2832; return [Math.cos(a) * 0.0050, S.rodY + Math.sin(a) * 0.0050, -0.0335 - t * 0.0800]; }), 0.00062, { seg: 270, rad: 5 });
