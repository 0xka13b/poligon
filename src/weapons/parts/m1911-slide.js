import * as THREE from 'three';
import { D } from './m1911-dims.js';
import { rifling, planeNormals, keepFinish, clean, soften } from './m1911-geo.js';
const R = D.SLIDE_W / 2, AX = D.SLIDE_AXIS;
const arc = (r, cy, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [Math.cos(a) * r, cy + Math.sin(a) * r]; });
/** slide with its sights, firing-pin stop and extractor */
export function buildSlide({ K, M, O, part, marks }) {
  const s = part('slide'), iron = O.optic === 'iron', tall = O.muzzle === 'supp' ? 0.0062 : 0, top = AX + R;
  let g = K.front([[-R, D.SLIDE_BOT], [R, D.SLIDE_BOT], ...arc(R, AX, 0, 180, 40)], D.SLIDE_F, D.SLIDE_R, { bevel: 0.0007, crease: 30 });
  // nose: the flats are scalloped down to the round recoil-spring tunnel
  const nose = [[0.0128, 0.0002], [0.01175, 0.0002], [0.0114, -0.0032], [0.0105, -0.0066], [0.0097, -0.0095], [0.0094, -0.0132], [0.0128, -0.0132]], sweep = K.side([[-0.145, 0.0036], [-0.0958, 0.0036, 0.0135], [-0.0958, -0.0160], [-0.145, -0.0160]], 0.04, { bevel: 0, seg: 28 });
  for (const k of [1, -1]) g = K.csg(g, clean(K.csg(K.front(k > 0 ? nose : nose.map(([x, y]) => [-x, y]).reverse(), -0.144, -0.09, { bevel: 0 }), sweep, 'int')));
  g = K.csg(g, K.front([[D.TUNNEL_R, -0.0060], ...arc(D.TUNNEL_R, D.TUNNEL_Y, 0, -180, 30), [-D.TUNNEL_R, -0.0060]], D.SLIDE_F, -0.0968, { bevel: 0.0007, crease: 30 }), 'add');
  const port = K.side([[-0.0425, 0.0008, 0.0022], [-0.0078, 0.0008, 0.0016], [-0.0078, 0.02], [-0.0425, 0.02]], 0.02, { bevel: 0, x: 0.0068 });
  const flutes = [];
  for (let i = 0; i < 20; i++) { const z = 0.0232 + i * 0.00138; for (const k of [1, -1]) flutes.push(K.top([[k * (R + 0.0004), z - 0.00066], [k * (R - 0.00052), z - 0.00012], [k * (R - 0.00052), z + 0.00012], [k * (R + 0.0004), z + 0.00066]], D.SLIDE_BOT + 0.0011, 0.0098, { bevel: 0 })); }
  const cut = [
    K.cyl(0.00895, -0.140, D.BREECH, { ch: 0, seg: 48 }), K.cyl(0.0079, -0.140, -0.090, { ch: 0, seg: 40, p: [0, D.TUNNEL_Y, 0] }),
    K.box(0.0179, 0.0200, 0.0887, { bevel: 0, p: [0, -0.0101, -0.05235] }), K.box(0.0179, 0.0046, 0.064, { bevel: 0, p: [0, -0.0111, 0.023] }), ...[1, -1].map((k) => K.box(0.0055, 0.0030, 0.064, { bevel: 0, p: [k * 0.0062, -0.0083, 0.023] })), port, K.merge(flutes),
    K.side([[-0.0660, -0.0140], [-0.0660, -0.0098, 0.0012], [-0.0585, -0.0098, 0.0018], [-0.0572, -0.0140]], 0.006, { bevel: 0, x: -0.0125 }), K.side([[-0.0415, -0.0140], [-0.0405, -0.0106, 0.0020], [-0.0360, -0.0106, 0.0020], [-0.0350, -0.0140]], 0.006, { bevel: 0, x: -0.0125 }),
    K.side([[0.0352, -0.0140], [0.0352, -0.0098, 0.0008], [0.0392, -0.0098, 0.0008], [0.0392, -0.0140]], 0.006, { bevel: 0, x: -0.0125 }),
    K.front([[-0.0054, -0.0062, 0.0008], [0.0054, -0.0062, 0.0008], [0.0054, 0.0062, 0.0008], [-0.0054, 0.0062, 0.0008]], 0.0526, 0.0540, { bevel: 0 }), K.cyl(0.0028, 0.0526, 0.0540, { ch: 0, seg: 24, p: [0.0079, 0.0016, 0] }), K.cyl(0.0022, -0.0095, -0.0060, { ch: 0, seg: 20 }),
  ];
  if (iron) cut.push(K.box(0.03, 0.0026, 0.0092, { bevel: 0, p: [0, top - 0.0002, D.REAR_SIGHT] }));
  g = keepFinish(planeNormals(K.csg(g, clean(cut))), (x, y, z) => y < -0.0116 && z > D.SCALLOP); s.add(g, M.receiver);
  s.add(planeNormals(K.front([[-0.0053, -0.0061, 0.0008], [0.0053, -0.0061, 0.0008], [0.0053, 0.0061, 0.0008], [-0.0053, 0.0061, 0.0008]], 0.0520, 0.05315, { bevel: 0.0003, holes: [{ c: [0, 0], r: 0.0017 }] })), M.steel);
  s.add([soften(K.cyl(0.0026, 0.0500, 0.05312, { ch: 0.0003, seg: 28, p: [0.0079, 0.0016, 0] }), 0.3)], M.blued);
  s.add(K.box(0.0022, 0.0042, 0.0050, { bevel: 0.0004, p: [0.0079, 0.0016, -0.0070] }), M.steel); // extractor claw in the port
  // firing pin and its spring: only the tail and tip show until the slide comes apart
  const fp = part('firingPin'); fp.add([K.lathe([[-0.0084, 0], [-0.0084, 0.0007], [-0.0080, 0.0010], [0.0010, 0.0010], [0.0035, 0.0021], [0.0415, 0.0021], [0.0425, 0.0028], [0.0462, 0.0028], [0.0470, 0.0015], [0.0532, 0.00145], [0.0537, 0.0010], [0.0537, 0]], { seg: 20 }), K.spring(0.0024, 0.00035, 0.0055, 0.0420, 17)], M.steel);
  // front blade
  const fy = top - 0.0008, h = D.SIGHT + tall;
  s.add(K.side([[-0.1285, fy], [-0.1272, h - 0.0022, 0.0016], [-0.1225, h, 0.0018], [-0.1182, h, 0.0002], [-0.1178, fy]], 0.0031, { bevel: 0.00015, seg: 8 }), M.blued);
  if (iron) {
    const y0 = top - 0.0030, z = D.REAR_SIGHT, body = K.front([[-0.0072, y0], [0.0072, y0], [0.0068, y0 + 0.0022, 0.0006], [0.0062, h - 0.0006, 0.0010], [0.0054, h, 0.0006], [0.0024, h], [0.0024, h - 0.0034, 0.0006], [-0.0024, h - 0.0034, 0.0006], [-0.0024, h], [-0.0054, h, 0.0006], [-0.0062, h - 0.0006, 0.0010], [-0.0068, y0 + 0.0022, 0.0006]], z - 0.0046, z + 0.0046, { bevel: 0.0002 });
    s.add(planeNormals(K.csg(body, clean(K.side([[z - 0.02, y0 + 0.0036], [z - 0.0030, y0 + 0.0036, 0.001], [z + 0.0012, h + 0.0012], [z - 0.02, h + 0.0012]], 0.03, { bevel: 0 })))), M.blued);
  } else { // milled adapter saddle in place of the rear sight
    const y = D.OPTIC_Y; s.add(K.front([[-0.0118, 0.0068, 0.0008], [-0.0129, 0.0080, 0.0008], [-0.0129, y - 0.0004, 0.0006], [-0.0126, y, 0.0004], [0.0126, y, 0.0004], [0.0129, y - 0.0004, 0.0006], [0.0129, 0.0080, 0.0008], [0.0118, 0.0068, 0.0008], ...arc(R + 0.00003, AX, 38, 142, 20)], 0.0025, 0.0505, { bevel: 0.0005 }), M.blued);
    for (const k of [1, -1]) for (const z of [0.0085, 0.0445]) s.add(K.screw(0.0017, k * 0.0128, 0.0095, z, { sideSign: k, h: 0.0006 }), M.steel);
  }
  marks.add(s, 'M1911A1  U.S. ARMY', [-R - 0.00003, -0.0036, -0.0560], [0, -90, 0], 0.0033, { weight: 700 }); marks.add(s, 'CAL. .45  AUTO', [-R - 0.00003, -0.0078, -0.0560], [0, -90, 0], 0.0023);
  marks.add(s, 'PATENTED APR.29.1905  DEC.19.1905', [-R - 0.00003, -0.0041, -0.0140], [0, -90, 0], 0.0017); marks.add(s, 'FEB.14.1911  AUG.19.1913', [-R - 0.00003, -0.0067, -0.0140], [0, -90, 0], 0.0017);
  marks.add(s, 'MODEL OF 1911.  U.S. ARMY', [R + 0.00003, -0.0058, -0.0640], [0, 90, 0], 0.0026);
  return { sightY: h };
}
/** barrel with rifling and link, bushing, recoil system */
export function buildBarrel({ K, M, O, part, marks }) {
  const device = O.muzzle !== 'none', b = part('barrel', { pivot: [0, 0, -0.1310] }), r = D.BARREL_R, end = device ? D.MUZZLE - 0.0030 : D.MUZZLE;
  const tube = K.lathe([[end + 0.0006, D.BORE_R], [end + 0.00005, D.BORE_R + 0.0005], [end, r - 0.0009], [end + 0.0008, r], [-0.0440, r], [-0.0405, D.CHAMBER_R], [D.BREECH - 0.0004, D.CHAMBER_R], [D.BREECH, D.CHAMBER_R - 0.0004], [D.BREECH, 0.0063], [D.BREECH - 0.0230, 0.0060], [-0.0325, D.BORE_R]], { seg: 56 });
  b.add(planeNormals(K.csg(tube, clean([1, -1].map((k) => K.box(0.0060, 0.0200, 0.0080, { bevel: 0, p: [k * 0.0088, 0.0020, D.BREECH - 0.0030 + 0.0040] }))))), M.steel); // the hood stands proud between two shoulders
  b.add(rifling(D.BORE_R, 0.00548, end + 0.0006, end + 0.0400), M.bore); b.add(rifling(D.BORE_R, 0.00548, end + 0.0400, -0.0310, { rings: 3, seg: 36 }), M.bore);
  if (device) { const n = 11, p = [[end + 0.0002, 0.0060]], r1 = 0.0072; for (let i = 0; i < n; i++) { const z = end - 0.0004 - i * 0.00091; p.push([z, r1 - 0.0005], [z - 0.00045, r1]); } p.push([end - 0.0110, r1 - 0.0008], [end - 0.0110, D.BORE_R], [end + 0.0002, D.BORE_R]); b.add(K.lathe(p, { seg: 40, crease: 15 }), M.steel); }
  const rib = (z) => K.front([...arc(D.CHAMBER_R + 0.0001, 0, 28, 152, 24), ...arc(r - 0.001, 0, 152, 28, 24)], z - 0.0021, z + 0.0021, { bevel: 0.0003 }); b.add([rib(-0.0470), rib(-0.0545)], M.steel);
  b.add(K.side([[-0.0365, -0.0050], [-0.0365, -0.0126, 0.0012], [-0.0225, -0.0126, 0.002], [-0.0150, -0.0050]], 0.0086, { bevel: 0.0005 }), M.steel);
  b.add(K.side([[-0.0385, -0.0106, 0.004], [-0.0295, -0.0106, 0.004], [-0.0270, -0.0200, 0.0042], [-0.0350, -0.0212, 0.0042]], 0.0030, { bevel: 0.0004, holes: [{ c: [-0.0310, -0.0168], r: 0.0024 }] }), M.blued); b.add(K.pin(0.0019, 0.0088, -0.0118, -0.0340), M.blued);
  marks.add(b, 'P   45 AUTO', [Math.sin(1.02) * (D.CHAMBER_R + 0.00005), Math.cos(1.02) * (D.CHAMBER_R + 0.00005), -0.0250], [-90, 58, 90], 0.0019);
  const u = part('bushing'), ring = [...arc(0.0088, 0, -48, 228, 44), [-0.0058, -0.0110, 0.0012], [-0.0040, -0.0128, 0.0012], [0.0040, -0.0128, 0.0012], [0.0058, -0.0110, 0.0012]];
  u.add(K.front(ring, -0.1357, -0.1336, { bevel: 0.0004, holes: [{ c: [0, 0], r: r + 0.00012 }] }), M.blued); u.add(K.tube(0.0088, r + 0.00012, -0.1340, -0.1200), M.blued);
  const pl = part('plug'), pr = D.PLUG_R, at = { p: [0, D.TUNNEL_Y, 0] };
  pl.add(K.lathe([[-0.1338, 0], [-0.1358, 0], [-0.1358, 0.0032], [-0.1354, 0.0055], [-0.1345, pr - 0.0004], [-0.1335, pr], [-0.1010, pr], [-0.1010, pr - 0.0008], [-0.1330, pr - 0.0008], [-0.1338, 0]], { seg: 40 }), M.blued, at);
  const knurl = []; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.hypot(i, j) < 3.3) knurl.push(K.prep(new THREE.ConeGeometry(0.00052, 0.0004, 4, 1).rotateX(-Math.PI / 2).translate(i * 0.00078, D.TUNNEL_Y + j * 0.00078, -0.1360), { crease: 10, wear: 0.4 })); pl.add(knurl, M.blued);
  const sp = part('recoilSpring', { pivot: [0, D.TUNNEL_Y, -0.0400] }); sp.add(K.spring(0.0053, 0.00055, -0.1320, -0.0400, 26), M.steel, at);
  const gd = part('guideRod'); gd.add([K.lathe([[-0.0820, 0], [-0.0820, 0.0036], [-0.0812, 0.0042], [-0.0395, 0.0042], [-0.0395, 0.0070], [-0.0370, 0.0070], [-0.0370, 0]], { seg: 32 })], M.steel, at);
  return { shoulder: end };
}
