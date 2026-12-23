import * as THREE from 'three';
import * as F from '../parts/ak74m-furniture.js';
import { skin, fil, mirror, ringZ, lerp, ss, zs, strip, rivet, pinHead, arcWall, soft } from '../parts/ak74m-geo.js';
import { makeClips } from '../parts/ak74m-clips.js';

const R = { rear: 0.0790, front: -0.1810, w: 0.0158, t: 0.0012, top: 0.0040, bot: -0.0340 };
const BREECH = -0.1460, SIGHT = 0.0490, TRAVEL = 0.1000, GAS_Y = 0.0245, ROD_Y = -0.0158;
const VAR = {
  std: { shoulder: -0.5410, end: -0.5545, hg: [-0.3450, -0.1835], upper: -0.2352, gb: [-0.3985, -0.3655], tube: [-0.3660, -0.2300], piston: -0.3560, notch: -0.1460, eye: 0.0000 },
  krink: { shoulder: -0.3390, end: -0.3520, hg: [-0.2830, -0.1835], upper: -0.1900, gb: [-0.3370, -0.2960], tube: [-0.2980, -0.1850], piston: -0.2860, notch: -0.0830, eye: 0.0170 },
};

export default function build({ M, kit: K, opts, spec, stats }) {
  const root = new THREE.Group(), parts = {}, list = [];
  const part = (n, o) => { const p = new K.Part(n, o); parts[n] = p.group; list.push(p); return p; };
  const krink = opts.barrel === 'krink', V = VAR[krink ? 'krink' : 'std'], hgKind = opts.handguard ?? 'std', stockKind = opts.stock ?? 'fold', magKind = opts.magazine ?? 'std', classic = opts.finish === 'classic', hasOptic = opts.optic && opts.optic !== 'iron';
  const under = opts.underbarrel && opts.underbarrel !== 'none', tac = opts.tactical && opts.tactical !== 'none';
  const plastic = classic ? M.bakelite : M.furniture, sides = [1, -1], BL = M.blued;
  if (!classic) { BL.roughness = 0.47; BL.metalness = 0.5; BL.color.set('#403f3f'); } // AK-74M small parts wear baked black enamel, not polished blue; M belongs to this gun alone

  /* ================= receiver ================= */
  const body = part('body');
  const o = R.w, i = R.w - R.t;
  let shell = K.front([[o, R.top], [o, R.bot, 0.0036], [-o, R.bot, 0.0036], [-o, R.top], [-i, R.top], [-i, R.bot + R.t, 0.0024], [i, R.bot + R.t, 0.0024], [i, R.top]], R.front, R.rear, { bevel: 0.0002, seg: 6 });
  shell = K.csg(K.merge([shell]), [K.box(0.0262, 0.02, 0.0680, { p: [0, R.bot, -0.1057], bevel: 0 }), K.box(0.0080, 0.02, 0.0320, { p: [0, R.bot, 0.0020], bevel: 0 }), K.side([[0.0700, -0.0350], [0.0800, -0.0350], [0.0800, -0.0250]], 0.05, { bevel: 0 }), K.side([[-0.1420, 0.0100], [-0.1420, -0.0012, 0.0025], [-0.0780, -0.0012, 0.0025], [-0.0780, 0.0100]], 0.0060, { x: o, bevel: 0 })]);
  // magazine well dimples: pressed into a doubled wall so the sheet never opens up
  let walls = sides.map((s) => K.side(K.rect(-0.1330, -0.0290, -0.0790, -0.0060, 0.003), 0.0016, { x: s * (i - 0.0006), bevel: 0.0003 }));
  body.add(K.csg(shell, sides.map((s) => K.side(K.slotHole(-0.1060, -0.0168, 0.0360, 0.0112), 0.0030, { x: s * (o + 0.0006), bevel: 0.0010, bseg: 3, seg: 12 }))), M.receiver);
  body.add(walls, M.receiver);
  body.add(K.csg(K.side([[R.front + 0.0004, -0.0322, 0.002], [-0.1425, -0.0322], [-0.1425, 0.0036], [R.front + 0.0004, 0.0036]], 0.0288, { bevel: 0.0004 }), [K.cyl(0.0098, -0.17, -0.139, { ch: 0 }), K.side([[-0.1440, -0.0060], [-0.1400, -0.0060], [-0.1400, -0.0220], [-0.1510, -0.0060]], 0.016, { bevel: 0 })]), BL);
  body.add(K.side([[0.0470, -0.0225, 0.003], [R.rear - 0.0002, -0.0225], [R.rear + 0.0004, 0.0038, 0.001], [0.0470, 0.0038, 0.002]], 0.0288, { bevel: 0.0004 }), BL);
  body.add(K.side([[0.0640, 0.0030], [0.0800, 0.0030], [0.0800, 0.0125, 0.003], [0.0725, 0.0125, 0.002]], 0.0170, { bevel: 0.0008 }), M.receiver);
  // rolled top lip of the stamping, lower reinforcement plate at the guard
  for (const s of sides) {
    for (const [a, b] of s > 0 ? [[-0.1800, -0.1430], [-0.0770, 0.0780]] : [[-0.1800, 0.0780]]) body.add(soft(K.side([[a, 0.0010], [b, 0.0010], [b, 0.0037], [a, 0.0037]], 0.0007, { x: s * (o + 0.0002), bevel: 0.0003 }), 0.5), M.receiver);
    const riv = [[-0.1735, -0.0085], [-0.1545, -0.0235], [-0.1735, -0.0260], [0.0560, -0.0065], [0.0690, -0.0065], [0.0560, -0.0178], [-0.0610, -0.0050], [-0.0640, -0.0275], [0.0275, -0.0288]];
    body.add(riv.map(([z, y], n) => rivet(s, o, y, z, n < 6 ? 0.0030 : 0.0026, 0.0010)), M.receiver);
    body.add([pinHead(s, o, -0.0192, 0.0075, 0.0027), pinHead(s, o, -0.0192, -0.0180, 0.0027), pinHead(s, o, -0.0105, -0.0300, 0.0021)], BL);
  }
  body.add([K.pin(0.0024, 0.0300, -0.0192, 0.0075), K.pin(0.0024, 0.0300, -0.0192, -0.0180)], BL);
  // retaining wire of the axis pins, seen on the left side
  body.add(K.pipe([[-o - 0.0004, -0.0168, 0.0082], [-o - 0.0007, -0.0150, 0.0000], [-o - 0.0007, -0.0150, -0.0110], [-o - 0.0004, -0.0168, -0.0186]], 0.0005, { seg: 24, rad: 6 }), BL);
  // selector stop rivet, pivot escutcheon left
  body.add([pinHead(-1, o, -0.0130, 0.0260, 0.0050, 0.0008), rivet(1, o, -0.0285, -0.0500, 0.0022, 0.0012)], M.receiver);
  // trigger guard, front plate, catch housing
  body.add([strip([[-0.0655, -0.0349], [-0.0560, -0.0349], [-0.0450, -0.0350], [-0.0420, -0.0400], [-0.0415, -0.0520], [-0.0385, -0.0595], [-0.0310, -0.0622], [-0.0120, -0.0628], [0.0050, -0.0620], [0.0135, -0.0570], [0.0165, -0.0470], [0.0185, -0.0372], [0.0245, -0.0349], [0.0400, -0.0349]], 0.0019, 0.0148, { n: 80, bevel: 0.0005 })], M.receiver);
  body.add([-0.0610, -0.0510, 0.0290].flatMap((z) => sides.map((s) => K.xf(rivet(1, 0, 0, 0, 0.0021, 0.0008), { r: [0, 0, -90], p: [s * 0.0044, -0.0357, z] }))), M.receiver);
  body.add(sides.map((s) => K.side([[-0.0690, -0.0335], [-0.0540, -0.0335], [-0.0560, -0.0430, 0.002], [-0.0660, -0.0430, 0.002]], 0.0014, { x: s * 0.0064, bevel: 0.0004 })), M.receiver); body.add(K.pin(0.0017, 0.0162, -0.0395, -0.0612), BL);
  // left dovetail
  const dov = K.csg(K.front([[-0.0156, -0.0036], [-0.0186, -0.0036], [-0.0186, -0.0018], [-0.0222, -0.0050, 0.0005], [-0.0222, -0.0186, 0.0005], [-0.0186, -0.0218], [-0.0186, -0.0200], [-0.0156, -0.0200]], -0.0860, 0.0440, { bevel: 0.0006 }), [K.side(K.slotHole(-0.0440, -0.0118, 0.0260, 0.0070), 0.004, { x: -0.0226, bevel: 0.0004 }), K.side(K.slotHole(0.0050, -0.0118, 0.0260, 0.0070), 0.004, { x: -0.0226, bevel: 0.0004 }), K.box(0.0060, 0.0060, 0.0060, { p: [-0.0215, -0.0210, -0.0205], bevel: 0 })]);
  body.add(dov, M.receiver); body.add([-0.0750, -0.0195, 0.0330].map((z) => rivet(-1, 0.0220, -0.0118, z, 0.0034, 0.0008)), BL);
  F.grip(body, M, classic ? M.bakelite : M.polymer);

  /* ---------- rear sight block / krink hinge block ---------- */
  if (!krink) {
    body.add(soft(K.side([[-0.1530, 0.0045], [-0.1530, 0.0318, 0.0015], [-0.1640, 0.0352, 0.010], [-0.1860, 0.0380, 0.006], [-0.2120, 0.0385, 0.002], [-0.2235, 0.0400, 0.004], [-0.2345, 0.0345, 0.003], [-0.2345, 0.0085, 0.001], [-0.2290, 0.0070], [-0.2290, -0.0100, 0.002], [-0.1820, -0.0100], [-0.1820, 0.0045]], 0.0230, { bevel: 0.0009, bseg: 2 }), 0.6), M.receiver);
    body.add(soft(K.front([[-0.0134, 0.0080, 0.003], [0.0134, 0.0080, 0.003], [0.0134, 0.0270, 0.007], [0.0090, 0.0350, 0.003], [-0.0090, 0.0350, 0.003], [-0.0134, 0.0270, 0.007]], -0.2342, -0.2240, { bevel: 0.0008, bseg: 2 }), 0.3), M.receiver);
    for (const s of sides) body.add([K.side([[-0.2110, 0.0340], [-0.1540, 0.0290], [-0.1530, 0.0330, 0.003], [-0.1700, 0.0406, 0.014], [-0.1900, 0.0424, 0.010], [-0.2110, 0.0412, 0.002]], 0.0026, { x: s * 0.0094, bevel: 0.0005 }), K.side([[-0.2245, 0.0380], [-0.2110, 0.0380], [-0.2130, 0.0446, 0.003], [-0.2215, 0.0446, 0.003]], 0.0030, { x: s * 0.0092, bevel: 0.0006 })], M.receiver);
    // press-fit lower half stands proud of the leaf housing
    body.add(sides.map((s) => K.side([[-0.1545, 0.0046], [-0.1545, 0.0150, 0.003], [-0.1700, 0.0176, 0.008], [-0.2130, 0.0176, 0.005], [-0.2205, 0.0110, 0.003], [-0.2205, 0.0046]], 0.0022, { x: s * 0.0114, bevel: 0.0007, bseg: 2 })), M.receiver); body.add([-0.1640, -0.2080].flatMap((z) => sides.map((s) => pinHead(s, 0.0124, 0.0095, z, 0.0022, 0.0005))), BL);
    body.add(K.pin(0.0014, 0.0222, 0.0418, -0.2175), BL);
    // tangent leaf with notch plate and slider
    const a = 2.0, L = (z, y) => { const t = (z + 0.2175); return [z, 0.0418 + y + t * Math.tan(a * Math.PI / 180)]; };
    body.add(K.side([L(-0.2200, -0.0014), L(-0.1465, -0.0012), L(-0.1465, 0.0011), L(-0.2150, 0.0014), L(-0.2200, 0.0014)].map((p, n) => [...p, n > 2 ? 0.001 : 0]), 0.0126, { bevel: 0.0003 }), BL);
    const n = 0.00105; body.add(K.front([[-0.0072, 0.0428], [0.0072, 0.0428], [0.0072, 0.0491, 0.0014], [n, 0.0491], [n, 0.0470], [n * 0.6, 0.0464], [-n * 0.6, 0.0464], [-n, 0.0470], [-n, 0.0491], [-0.0072, 0.0491, 0.0014]], -0.1478, -0.1452, { bevel: 0.0002 }), BL);
    body.add(Array.from({ length: 9 }, (_, q) => sides.map((s) => K.box(0.0014, 0.0004, 0.0010, { p: [s * 0.0057, L(0, 0.00125)[1] + (-0.2080 + q * 0.0062) * Math.tan(a * Math.PI / 180), -0.2080 + q * 0.0062], bevel: 0.0001 }))), BL);
    const sy = L(-0.1700, 0)[1]; body.add([K.box(0.0176, 0.0024, 0.0082, { p: [0, sy + 0.0019, -0.1700], bevel: 0.0005 }), K.box(0.0176, 0.0014, 0.0082, { p: [0, sy - 0.0020, -0.1700], bevel: 0.0004 }), ...sides.map((s) => K.box(0.0026, 0.0062, 0.0080, { p: [s * 0.0083, sy - 0.0001, -0.1700], bevel: 0.0006 })), ...sides.flatMap((s) => K.ribs(4, 0.0017, (d) => K.box(0.0008, 0.0050, 0.0008, { p: [s * 0.0098, sy, -0.1700 + d], bevel: 0.0002 })))], BL);
    body.mesh(K.marking('9\n7\n5\n3', { h: 0.0054, opacity: 0.75 }), { p: [0, L(-0.1905, 0.00155)[1], -0.1905], r: [-90 - a, 0, 0] });
    // gas tube lock lever, right side
    body.add([K.pin(0.0036, 0.0040, 0.0185, -0.2262, { x: 0.0142 }), K.side([[-0.2300, 0.0150, 0.002], [-0.2225, 0.0150, 0.002], [-0.2222, 0.0300, 0.002], [-0.2280, 0.0312, 0.002], [-0.2300, 0.0210]], 0.0022, { x: 0.0151, bevel: 0.0005 }), K.box(0.0034, 0.0030, 0.0056, { p: [0.0166, 0.0296, -0.2250], bevel: 0.0008 })], BL);
  } else {
    body.add(K.side([[-0.1530, 0.0045], [-0.1530, 0.0290, 0.002], [-0.1570, 0.0325, 0.002], [-0.1640, 0.0360, 0.003], [-0.1735, 0.0360, 0.003], [-0.1880, 0.0340, 0.003], [-0.1880, 0.0075], [-0.2050, 0.0060], [-0.2050, -0.0100, 0.002], [-0.1820, -0.0100], [-0.1820, 0.0045]], 0.0230, { bevel: 0.0009, bseg: 2 }), M.receiver);
    body.add([K.pin(0.0030, 0.0270, 0.0318, -0.1665), ...sides.map((s) => pinHead(s, 0.0132, 0.0318, -0.1665, 0.0036, 0.0010))], BL);
  }

  /* ================= barrel group ================= */
  const barrel = part('barrel', { pivot: [0, 0, BREECH] }), E = V.end, S = V.shoulder;
  const bore = 0.0028;
  const thr = []; for (let z = S - 0.0008; z > E + 0.0012; z -= 0.0015) thr.push([z, 0.0119], [z - 0.00045, 0.0119], [z - 0.00075, 0.0111], [z - 0.0012, 0.0111]);
  barrel.add(K.lathe([[E - 0.0004, bore], [E - 0.0008, 0.0042], [E - 0.0008, 0.0064], [E, 0.0074], [S - 0.001, 0.0075], [V.gb[0], 0.0076], [V.gb[1], 0.0086], [-0.2300, 0.0095], [-0.1750, 0.0115], [BREECH - 0.0006, 0.0115], [BREECH, 0.0105], [BREECH, 0.0050], [BREECH - 0.030, 0.0046], [BREECH - 0.034, bore], [E - 0.0004, bore]], { seg: 44 }), BL);
  barrel.add(K.lathe([[S + 0.002, 0.0070], [S + 0.002, 0.0119], ...thr, [E + 0.0010, 0.0110], [E + 0.0004, 0.0104], [E + 0.0004, 0.0070]], { seg: 44 }), BL);
  // bore liner with four dark lands: the rifling hint
  barrel.add(K.xf(K.tube(0.00285, 0.00262, E + 0.0002, E + 0.040, { ch: 0, seg: 28 }), {}), M.bore);
  for (let q = 0; q < 4; q++) barrel.add(skin(zs(E + 0.0003, E + 0.030, 8).map((z) => { const f = q * Math.PI / 2 + (z - E) * 31, at = (r, d) => [Math.cos(f + d) * r, Math.sin(f + d) * r, z]; return [at(0.00275, -0.38), at(0.0024, -0.32), at(0.0024, 0.32), at(0.00275, 0.38)]; })), BL);
  const [g0, g1] = V.gb, gm = (g0 + g1) / 2;
  if (!krink) {
    // 90-degree gas block
    barrel.add([K.tube(0.0122, 0.0070, g0 + 0.0015, g1 - 0.002, { ch: 0.0008 }), K.side([[g0 + 0.0060, 0.0060], [g1 - 0.0060, 0.0060], [g1 - 0.0045, 0.0190], [g0 + 0.0040, 0.0190]], 0.0165, { bevel: 0.0025, bseg: 3 }), K.lathe([[g0 - 0.0006, 0], [g0 - 0.0006, 0.0058], [g0, 0.0066], [g0, 0.0106], [g0 + 0.0008, 0.0114], [g1 - 0.0085, 0.0114], [g1 - 0.0078, 0.0106], [g1 - 0.0010, 0.0100], [g1, 0.0092], [g1, 0]], { p: [0, GAS_Y, 0], seg: 44 }),
      K.side([[g0 + 0.0040, -0.0080], [g0 + 0.0040, -0.0205, 0.002], [g1 - 0.0050, -0.0205, 0.002], [g1 - 0.0050, -0.0080]], 0.0100, { bevel: 0.0012, bseg: 2 }), ...[g0 + 0.0085, g1 - 0.0100].map((z) => K.pin(0.0017, 0.0190, -0.0074, z))], M.receiver);
    barrel.add([K.pin(0.0014, 0.0178, 0.0128, gm + 0.002)], BL);
    // sling loop on the left
    barrel.add([K.box(0.0050, 0.0060, 0.0080, { p: [-0.0134, 0.0010, gm + 0.003], bevel: 0.0010 }), K.pipe([[-0.0150, 0.0010, gm - 0.0050], [-0.0215, 0.0000, gm - 0.0060], [-0.0245, -0.0030, gm + 0.0030], [-0.0215, 0.0000, gm + 0.0120], [-0.0150, 0.0010, gm + 0.0110]], 0.0014, { seg: 40 }), K.pin(0.0021, 0.0030, 0.0010, gm + 0.0030, { x: -0.0155 })], BL);
    // front sight block
    barrel.add([K.lathe([[S, 0.0070], [S, 0.0126], [S + 0.0008, 0.0134], [S + 0.0165, 0.0134], [S + 0.0180, 0.0124], [S + 0.0370, 0.0118], [S + 0.0380, 0.0110], [S + 0.0380, 0.0070], [S, 0.0070]], { seg: 48 }),
      K.side([[S + 0.0012, 0.0060], [S + 0.0016, 0.0190, 0.006], [S + 0.0064, 0.0362, 0.001], [S + 0.0222, 0.0362, 0.001], [S + 0.0262, 0.0250, 0.010], [S + 0.0372, 0.0100, 0.004], [S + 0.0372, 0.0060]], 0.0122, { bevel: 0.0018, bseg: 3 }),
      K.side([[S + 0.0060, -0.0080], [S + 0.0060, -0.0200, 0.0015], [S + 0.0240, -0.0205, 0.0015], [S + 0.0285, -0.0150, 0.002], [S + 0.0340, -0.0140, 0.002], [S + 0.0340, -0.0080]], 0.0092, { bevel: 0.0010, bseg: 2 }), ...[S + 0.0110, S + 0.0290].map((z) => K.pin(0.0017, 0.0200, -0.0070, z))], M.receiver);
    sightTop(S + 0.0143); barrel.add(K.xf(K.cyl(0.0019, S - 0.0024, S + 0.003, { seg: 18 }), { p: [0.0086, 0.0086, 0] }), BL);
    // cleaning rod
    barrel.add(K.csg(K.lathe([[-0.3500, 0], [-0.3500, 0.0025], [E + 0.0120, 0.0025], [E + 0.0110, 0.0031], [E + 0.0010, 0.0031], [E, 0.0025], [E, 0]], { seg: 18, p: [0, ROD_Y, 0] }), K.box(0.0011, 0.02, 0.0060, { p: [0, ROD_Y, E + 0.0065], bevel: 0 })), BL);
  } else {
    barrel.add([K.tube(0.0126, 0.0070, S, g1, { ch: 0.0008 }), K.side([[S + 0.0010, 0.0050], [S + 0.0010, 0.0250, 0.004], [S + 0.0080, 0.0365, 0.001], [S + 0.0215, 0.0365, 0.001], [S + 0.0250, 0.0300, 0.003], [g1, 0.0280], [g1 - 0.0010, 0.0050]], 0.0150, { bevel: 0.0022, bseg: 3 }), K.cyl(0.0115, g1 - 0.0300, g1, { p: [0, GAS_Y, 0], ch: 0.0009 }), K.side([[S + 0.0050, -0.0080], [S + 0.0050, -0.0190, 0.002], [g1 - 0.0080, -0.0190, 0.002], [g1 - 0.0030, -0.0080]], 0.0095, { bevel: 0.0012, bseg: 2 }), ...[S + 0.0110, g1 - 0.0110].map((z) => K.pin(0.0017, 0.0205, -0.0074, z))], M.receiver);
    sightTop(S + 0.0148); barrel.add(K.xf(K.cyl(0.0019, S - 0.0024, S + 0.003, { seg: 18 }), { p: [0.0086, 0.0086, 0] }), BL);
    barrel.add([K.pin(0.0022, 0.0060, 0.0040, g1 - 0.012, { x: -0.0140 }), K.pipe([[-0.0145, 0.0040, g1 - 0.0200], [-0.0220, 0.0030, g1 - 0.0210], [-0.0245, 0.0000, g1 - 0.0120], [-0.0220, 0.0030, g1 - 0.0030], [-0.0145, 0.0040, g1 - 0.0040]], 0.0014, { seg: 40 })], BL);
  }
  function sightTop(z) {
    const ear = () => K.side([[z - 0.0079, 0.0330], [z - 0.0079, 0.0470, 0.005], [z - 0.0046, 0.0580, 0.004], [z + 0.0046, 0.0580, 0.004], [z + 0.0079, 0.0470, 0.005], [z + 0.0079, 0.0330]], 0.0300, { bevel: 0 });
    barrel.add([K.csg(arcWall(0.0114, 0.0088, -66, 68, z - 0.0090, z + 0.0090, { p: [0, 0.0458] }), ear(), 'int'), K.csg(arcWall(0.0114, 0.0088, 112, 246, z - 0.0090, z + 0.0090, { p: [0, 0.0458] }), ear(), 'int'), K.box(0.0136, 0.0030, 0.0156, { p: [0, 0.0360, z], bevel: 0.0006 }), K.pin(0.0042, 0.0148, 0.0318, z, { ch: 0.0006, seg: 28 })], M.receiver);
    barrel.add([K.xf(K.lathe([[0, 0], [0, 0.0024], [0.0030, 0.0024], [0.0036, 0.0018], [0.0060, 0.0018], [0.0068, 0.00160], [SIGHT - 0.0366, 0.00150], [SIGHT - 0.0366, 0]], { seg: 24 }), { r: [-90, 0, 0], p: [0, 0.0366, z] })], BL);
  }
  // booster of the AKS-74U: only without another muzzle device
  const booster = krink && (!opts.muzzle || opts.muzzle === 'none' || opts.muzzle === 'brake');
  if (booster) {
    const z = S - 0.0003; barrel.add([K.csg(K.lathe([[z, 0.0122], [z, 0.0142], [z - 0.0010, 0.0152], [z - 0.0420, 0.0152], [z - 0.0440, 0.0144], [z - 0.0465, 0.0108], [z - 0.0490, 0.0100], [z - 0.0700, 0.0146], [z - 0.0712, 0.0143], [z - 0.0706, 0.0132], [z - 0.0500, 0.0060], [z - 0.0440, 0.0045], [z - 0.0420, 0.0110], [z - 0.0150, 0.0122], [z, 0.0122]], { seg: 52 }), [0, 90, 180, 270].map((a) => K.xf(K.box(0.0030, 0.0030, 0.0070, { p: [0, 0.0156, z - 0.0020], bevel: 0 }), { r: [0, 0, a + 45] })))], BL);
    barrel.add([K.cyl(0.0044, z - 0.0480, z - 0.0440, { ch: 0 })], M.bore); for (const d of [0.012, 0.018, 0.024]) barrel.add(K.tube(0.0156, 0.0148, z - d - 0.0022, z - d, { ch: 0.0004 }), BL);
  }

  /* ================= gas tube + handguards ================= */
  const gas = part('gasTube', { pivot: [0, GAS_Y, V.tube[1]] }), hg = part('forend');
  gas.add([K.tube(0.0100, 0.0084, V.tube[0], V.tube[1], { p: [0, GAS_Y, 0] }), K.tube(0.0112, 0.0098, V.hg[0] - 0.0045, V.hg[0] + 0.0030, { p: [0, GAS_Y, 0] })], M.receiver);
  if (!krink) gas.add(K.ribs(4, 0.0032, (d) => K.tube(0.0104, 0.0098, V.hg[0] - 0.0135 + d - 0.0006, V.hg[0] - 0.0135 + d + 0.0006, { p: [0, GAS_Y, 0], ch: 0.0003 })), M.receiver);
  const surf = F.handguard(hgKind, hg, M, { z0: V.hg[0], z1: V.hg[1], uz1: V.upper, wood: hgKind === 'wood', pu: gas });
  // front ferrule clamping the lower handguard, with its swing lever
  const zf = V.hg[0], capP = (e) => mirror(fil([[0, 0.0078], [0.0120, 0.0078], [0.0192 + e, 0.0078, 0.002, 1], [0.0226 + e, 0.0000, 0.008], [0.0238 + e, -0.0150, 0.010], [0.0205 + e, -0.0345, 0.012], [0, -0.0384 - e]], 5));
  if (hgKind !== 'rail') hg.add([skin([[zf - 0.0095, -0.0020], [zf - 0.0088, -0.0012], [zf - 0.0010, 0], [zf + 0.0040, 0.0002], [zf + 0.0046, -0.0004]].map(([z, e]) => ringZ(capP(e), z)), { crease: 55 }), K.pin(0.0030, 0.0040, -0.0040, zf - 0.0045, { x: 0.0236 }), K.side([[zf - 0.0070, -0.0070, 0.002], [zf - 0.0070, 0.0030, 0.002], [zf - 0.0005, 0.0045, 0.002], [zf + 0.0005, -0.0060, 0.003]], 0.0020, { x: 0.0250, bevel: 0.0005 })], M.receiver);
  else hg.add(K.side([[zf - 0.0060, -0.0300, 0.003], [zf + 0.0010, -0.0340], [zf + 0.0010, 0.0060], [zf - 0.0060, 0.0040, 0.003]], 0.0330, { bevel: 0.0020, bseg: 2 }), M.alu);
  const uz = lerp(V.hg[0], V.hg[1], krink ? 0.5 : 0.42), uy = surf.under ?? (under ? F.railAdapter(hg, M, 'under', uz, krink ? 0.056 : 0.086) : -0.0390), tz = V.hg[0] + (krink ? 0.034 : 0.040), tx = surf.side ?? (tac ? F.railAdapter(hg, M, 'side', tz, 0.056) : 0.0250), ty = surf.sideY ?? -0.0165;

  /* ================= stock ================= */
  const stk = part('stock'); F.stock(stockKind, stk, M, { polymer: M.furniture });

  /* ================= dust cover ================= */
  const cover = part('dustCover', { pivot: [0, 0.0318, krink ? -0.1665 : 0.0720] });
  const C = { z0: -0.1524, z1: 0.0770, base: 0.0034, y0: 0.0150, hw: 0.0151, h: 0.0184, portEnd: -0.0660, slotEnd: 0.0030, portY: 0.0178, slotY: 0.0143 };
  const ribZ = krink ? [-0.0420, -0.0240, -0.0060, 0.0120, 0.0300, 0.0480] : [-0.1240, -0.0500, -0.0310, -0.0120, 0.0070, 0.0260, 0.0450], rb = (z) => { let v = 0; for (const r of ribZ) v = Math.max(v, 1 - ss(0.0028, 0.0047, Math.abs(z - r))); return v; };
  const edge = (z) => (z < C.portEnd ? C.portY : z < C.slotEnd ? C.slotY : C.base), cz = zs(C.z0, C.z1, 14, [...ribZ.flatMap((r) => [-0.0047, -0.0041, -0.0034, -0.0028, 0.0028, 0.0034, 0.0041, 0.0047].map((d) => r + d)), C.portEnd - 0.0002, C.portEnd, C.slotEnd - 0.0002, C.slotEnd, C.z0 + 0.0005]);
  const section = (z, inset, rib) => {
    const out = [], nA = 16, q = 2 / 2.55, W = C.hw - inset, H = C.h - inset, half = (sg, lim) => { const h = []; for (let k = 0; k <= nA; k++) { const a = Math.PI / 2 * (1 - k / nA), c = Math.cos(a) ** q, s = Math.sin(a) ** q, b = 0.0009 * rib * ss(0.1, 0.45, s); h.push([sg * (W + b) * (k === 0 ? 0 : c), C.y0 + (H + b) * (k === nA ? 0 : s)]); } for (const y of [0.0135, 0.0120, 0.0090, 0.0060, C.base]) h.push([sg * W, y]); const cut = h.findIndex((p) => p[1] < lim); if (cut > 0) { const a = h[cut - 1], b = h[cut], t = (a[1] - lim) / (a[1] - b[1] || 1), P = [lerp(a[0], b[0], t), lim]; for (let k = cut; k < h.length; k++) h[k] = P; } return h; };
    const l = half(-1, C.base).reverse(), r = half(1, edge(z)); out.push(...l, ...r.slice(1)); return out;
  };
  const cap = (z) => { const e = z > C.z1 - 0.0045 ? (1 - Math.sqrt(Math.max(0, 1 - ((z - C.z1 + 0.0045) / 0.0045) ** 2))) * 0.0040 : z < C.z0 + 0.0003 ? 0.0003 : 0, k = rb(z), a = section(z, e, k), b = section(z, 0.0011 + e, k).reverse(); return [...a.map((p, n) => [p[0], p[1], z, k > 0.05 && k < 0.95 ? 0.18 * ss(0.0165, 0.022, p[1]) : 0]), ...b.map((p) => [p[0], p[1], z, 0])]; };
  cover.add(skin([...cz.filter((z) => z < C.z1 - 0.0046), ...[0.0045, 0.0032, 0.0020, 0.0010, 0.0004, 0].map((d) => C.z1 - d)].map(cap), { crease: 48 }), M.receiver);
  { const back = section(0.05, 0.0030, 0).map(([x, y]) => [x, y]); cover.add(K.front(back, C.z1 - 0.0016, C.z1 - 0.0002, { bevel: 0.0004, holes: [K.rect(-0.0046, 0.0125, 0.0046, 0.0235, 0.001)] }), M.receiver); }
  { const plug = section(0.05, 0.00135, 0).filter(([, y]) => y > 0.0044); body.add(K.front([...plug, [plug.at(-1)[0], 0.0043], [plug[0][0], 0.0043]], -0.1550, -0.1500, { bevel: 0.0003 }), M.receiver); }
  // pressed rim round the port and along the handle slot
  cover.add(K.pipe([[0.0148, 0.0188, C.z0 + 0.003], [0.0149, 0.0186, -0.1100], [0.0149, 0.0186, C.portEnd - 0.004], [0.0151, 0.0168, C.portEnd + 0.0010], [0.0151, 0.0154, C.portEnd + 0.005], [0.0151, 0.0152, -0.0300], [0.0151, 0.0152, C.slotEnd - 0.002]], 0.0006, { seg: 90, rad: 6, tension: 0.2 }), M.receiver);
  if (krink) {
    cover.add(sides.map((s) => K.side([[-0.1510, 0.0270], [-0.1480, 0.0240], [-0.1400, 0.0250], [-0.1440, 0.0310, 0.003], [-0.1640, 0.0350, 0.003], [-0.1700, 0.0330, 0.003], [-0.1690, 0.0290, 0.003]], 0.0022, { x: s * 0.0128, bevel: 0.0005 })), M.receiver);
    const z = V.notch; cover.add([K.side([[z - 0.0130, 0.0310], [z + 0.0130, 0.0310], [z + 0.0110, 0.0356, 0.001], [z - 0.0110, 0.0356, 0.001]], 0.0170, { bevel: 0.0008 }), ...sides.map((s) => K.side([[z - 0.0085, 0.0325], [z + 0.0085, 0.0325], [z + 0.0050, 0.0420, 0.003], [z - 0.0050, 0.0420, 0.003]], 0.0022, { x: s * 0.0084, bevel: 0.0005 }))], M.receiver);
    const n = 0.00105, flip = K.front([[-0.0066, 0.0345], [0.0066, 0.0345], [0.0066, 0.0491, 0.0015], [n, 0.0491], [n, 0.0470], [n * 0.6, 0.0464], [-n * 0.6, 0.0464], [-n, 0.0470], [-n, 0.0491], [-0.0066, 0.0491, 0.0015]], z - 0.0012, z + 0.0012, { bevel: 0.0003 });
    cover.add([hasOptic ? K.xf(K.xf(flip, { p: [0, -0.0380, -z] }), { r: [90, 0, 0], p: [0, 0.0372, z] }) : flip, K.box(0.0120, 0.0030, 0.0110, { p: [0, 0.0370, z + 0.001], bevel: 0.0008 }), K.pin(0.0016, 0.0196, 0.0380, z)], BL);
  }

  /* ================= recoil spring ================= */
  const guide = part('guideRod', { pivot: [0, 0.0170, 0.0700] }), spr = part('recoilSpring', { pivot: [0, 0.0170, 0.0600] });
  guide.add([K.side([[0.0600, 0.0085], [0.0745, 0.0085], [0.0745, 0.0245, 0.002], [0.0600, 0.0245, 0.003]], 0.0150, { bevel: 0.0008 }), K.box(0.0084, 0.0102, 0.0060, { p: [0, 0.0180, 0.0769], bevel: 0.0008 }), ...K.ribs(4, 0.0022, (d) => K.box(0.0076, 0.0010, 0.0010, { p: [0, 0.0180 + d, 0.0800], bevel: 0.0003 })), K.cyl(0.0026, -0.0340, 0.0620, { p: [0, 0.0170, 0], seg: 18 })], M.steel);
  spr.add(K.spring(0.0052, 0.00062, 0.0600, -0.0450, 26), M.steel);

  /* ================= bolt carrier, bolt, round ================= */
  const bolt = part('bolt', { pivot: [0, 0.0100, -0.1120] }), head = part('boltHead', { pivot: [0, 0, BREECH] }), round = part('round', { pivot: [0, 0, BREECH] });
  const csec = []; for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; csec.push([Math.cos(a) * 0.0119, 0.0150 + Math.sin(a) * 0.0119]); } csec.push([-0.0119, -0.0030], [0.0119, -0.0030]);
  bolt.add(K.csg(K.front(csec, -0.1400, -0.0420, { bevel: 0.0007 }), [K.box(0.05, 0.0200, 0.0420, { p: [0, 0.0000, -0.1220], bevel: 0 }), ...sides.map((s) => K.box(0.0040, 0.0034, 0.0800, { p: [s * 0.0125, 0.0022, -0.0650], bevel: 0 })), K.side([[-0.0640, 0.0300], [-0.0400, 0.0300], [-0.0400, 0.0205]], 0.05, { bevel: 0 }), K.cyl(0.0062, -0.0900, -0.0300, { p: [0, 0.0170, 0], ch: 0 }), K.cyl(0.0093, -0.1420, -0.0900, { ch: 0 }), K.box(0.0110, 0.0110, 0.0700, { p: [0, -0.0030, -0.0600], bevel: 0 }), K.side(K.slotHole(-0.0740, 0.0152, 0.0300, 0.0046), 0.0030, { x: 0.0128, bevel: 0 })]), BL);
  bolt.add([K.lathe([[-0.1660, 0], [-0.1660, 0.0062], [-0.1640, 0.0082], [-0.1395, 0.0082], [-0.1395, 0]], { p: [0, GAS_Y - 0.0045, 0] }), K.lathe([[V.piston, 0], [V.piston, 0.0068], [V.piston + 0.0010, 0.0077], [V.piston + 0.0040, 0.0077], [V.piston + 0.0045, 0.0070], [V.piston + 0.0065, 0.0070], [V.piston + 0.0070, 0.0077], [V.piston + 0.0100, 0.0077], [V.piston + 0.0105, 0.0070], [V.piston + 0.0125, 0.0070], [V.piston + 0.0130, 0.0077], [V.piston + 0.0220, 0.0077], [V.piston + 0.0250, 0.0048], [-0.1500, 0.0048], [-0.1500, 0]], { p: [0, GAS_Y, 0] })], M.chrome);
  const hx = (x) => { const t = (x - 0.0100) / 0.0300, r = t > 0.9 ? Math.sqrt(Math.max(0, 1 - ((t - 0.9) / 0.1) ** 2)) : 1; return { hy: lerp(0.0044, 0.0036, ss(0, 0.4, t)) * lerp(0.35, 1, r), hz: (lerp(0.0085, 0.0044, ss(0, 0.45, t)) + 0.0009 * ss(0.55, 0.85, t)) * lerp(0.35, 1, r), z: 0.0030 * t * t - 0.0010, y: 0.0010 * t }; };
  bolt.add(skin(zs(0.0100, 0.0400, 26, [0.0375, 0.0385, 0.0392, 0.0397]).map((x) => { const h = hx(x); return Array.from({ length: 24 }, (_, k) => { const a = k / 24 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); return [x, 0.0102 + h.y + Math.sign(c) * Math.abs(c) ** 0.85 * h.hy, -0.1120 + h.z + Math.sign(s) * Math.abs(s) ** 0.85 * h.hz, 0.25]; }); }), { crease: 60 }), BL);
  head.add([K.lathe([[BREECH + 0.0012, 0], [BREECH + 0.0012, 0.0052], [BREECH, 0.0055], [BREECH, 0.0080], [BREECH + 0.0006, 0.0088], [-0.1080, 0.0088], [-0.1070, 0.0078], [-0.1050, 0.0056], [-0.0600, 0.0056], [-0.0590, 0.0048], [-0.0590, 0]], { seg: 36 }), K.box(0.0050, 0.0068, 0.0110, { p: [0.0088, -0.0045, -0.1370], bevel: 0.0008 }), K.box(0.0050, 0.0060, 0.0110, { p: [-0.0088, -0.0040, -0.1370], bevel: 0.0008 })], M.bolt);
  head.add([K.side([[BREECH - 0.0004, 0.0005], [-0.1270, 0.0005, 0.001], [-0.1270, 0.0055, 0.001], [BREECH - 0.0004, 0.0050]], 0.0030, { x: 0.0080, bevel: 0.0005 }), K.pin(0.0009, 0.0040, 0.0030, -0.1310, { x: 0.0080 })], M.bolt);
  const cart = K.cartridge('545'), caseMat = M.steelCase, addRound = (p, P, tilt = 0) => { const t = { p: P, r: [tilt, 0, 0] }; p.add(cart.case, caseMat, t); p.add(cart.bullet, M.copper, t); p.add(cart.primer, caseMat, t); };
  addRound(round, [0, 0, BREECH + 0.0009]);

  /* ================= fire control ================= */
  const trig = part('trigger', { pivot: [0, -0.0192, 0.0075] }), ham = part('hammer', { pivot: [0, -0.0192, -0.0180] }), sel = part('selector', { pivot: [0, -0.0130, 0.0260] }), rel = part('magRelease', { pivot: [0, -0.0395, -0.0612] });
  trig.add([strip([[0.0072, -0.0220], [0.0076, -0.0300], [0.0066, -0.0370], [0.0044, -0.0430], [0.0018, -0.0482], [-0.0014, -0.0530], [-0.0062, -0.0572]], 0.0054, 0.0082, { n: 46, bevel: 0.0015, taper: (t) => lerp(1.25, 0.62, t) }), K.side([[-0.0130, -0.0215, 0.001], [0.0180, -0.0245, 0.001], [0.0180, -0.0175, 0.002], [0.0075, -0.0140, 0.003], [-0.0130, -0.0170, 0.001]], 0.0120, { bevel: 0.0008 })], BL);
  ham.add([K.side([[-0.0225, -0.0215, 0.003], [-0.0135, -0.0215, 0.003], [-0.0150, -0.0125, 0.002], [-0.0240, -0.0020, 0.002], [-0.0275, 0.0035, 0.001], [-0.0350, 0.0020, 0.001], [-0.0325, -0.0045, 0.003]], 0.0090, { bevel: 0.0010 }), K.spring(0.0052, 0.0006, -0.011, 0.011, 9)].map((g, n) => (n ? K.xf(g, { r: [0, 90, 0], p: [0, -0.0192, -0.0180] }) : g)), M.steel);
  const sx = o + 0.0017;
  sel.add([K.side([[0.0345, -0.0170, 0.006], [0.0345, -0.0045, 0.008], [0.0200, 0.0030, 0.010], [0.0080, 0.0156, 0.008], [-0.0630, 0.0156, 0.003], [-0.0665, 0.0100, 0.003], [-0.0660, 0.0042, 0.002], [-0.0060, 0.0036, 0.010], [0.0120, -0.0080, 0.010], [0.0200, -0.0205, 0.007], [0.0300, -0.0212, 0.006]], 0.0014, { x: sx, bevel: 0.0004, seg: 8 }),
    K.side(K.slotHole(-0.0260, 0.0090, 0.0540, 0.0034), 0.0012, { x: sx + 0.0008, bevel: 0.0005 }), K.xf(strip([[-0.0580, 0.0000], [-0.0540, 0.0012], [-0.0400, 0.0012], [-0.0360, 0.0000]], 0.0012, 0.0060, { n: 14 }), { p: [sx + 0.0024, 0.0030, 0] }), K.xf(K.lathe([[0, 0], [0, 0.0064], [0.0010, 0.0064], [0.0016, 0.0056], [0.0016, 0.0024], [0.0010, 0.0018], [0.0010, 0]], { seg: 32 }), { r: [0, 90, 0], p: [sx + 0.0004, -0.0130, 0.0260] })], M.receiver);
  sel.add(K.pin(0.0046, 0.0270, -0.0130, 0.0260, { x: 0.0030 }), M.receiver);
  rel.add([strip([[-0.0670, -0.0322], [-0.0650, -0.0365], [-0.0612, -0.0400], [-0.0585, -0.0470], [-0.0560, -0.0540], [-0.0520, -0.0590]], 0.0040, 0.0118, { n: 30, bevel: 0.0010, taper: (t) => lerp(1.4, 0.8, t) }), ...K.ribs(4, 0.0026, (d) => K.box(0.0090, 0.0009, 0.0010, { p: [0, -0.0515 + d, -0.0553 - d * 0.42], r: [22, 0, 0], bevel: 0.0003 }))], M.receiver);

  /* ================= magazines ================= */
  const magPivot = [0, -0.0300, -0.1390], mag = part('magazine', { pivot: magPivot }), mag2 = part('mag2', { pivot: magPivot }), top1 = part('magRound1', { pivot: magPivot });
  const mg = F.magazine(magKind, mag, M, { mat: classic ? M.bakelite : M.polymerFine });
  mg.rounds.forEach((r) => addRound(top1, r.p, 0));

  /* ================= optic mount ================= */
  const mount = hasOptic ? part('mount') : null, railY = 0.0486;
  if (mount) {
    const arm = K.csg(K.front([[-0.0345, -0.0250, 0.002], [-0.0345, 0.0160, 0.006], [-0.0215, 0.0430, 0.006], [0.0104, 0.0430, 0.001], [0.0104, 0.0362, 0.002], [-0.0135, 0.0362, 0.006], [-0.0236, 0.0170, 0.004], [-0.0236, -0.0010, 0.001], [-0.0190, -0.0010], [-0.0190, 0.0000], [-0.0236, -0.0050], [-0.0236, -0.0186], [-0.0190, -0.0222], [-0.0190, -0.0250]], -0.0900, 0.0080, { bevel: 0.0010, bseg: 2 }), [[-0.0560, 0.0080], [-0.0260, 0.0080]].map(([z, y]) => K.side(K.slotHole(z, y, 0.0200, 0.0090), 0.03, { x: -0.0300, bevel: 0, seg: 10 })).concat([K.side([[-0.1000, -0.0300], [-0.0730, -0.0300], [-0.0730, 0.0010, 0.006], [-0.0915, 0.0340, 0.004], [-0.1000, 0.0340]], 0.05, { x: -0.03, bevel: 0 }), K.side([[0.0200, -0.0300], [-0.0090, -0.0300], [-0.0090, 0.0010, 0.006], [0.0095, 0.0340, 0.004], [0.0200, 0.0340]], 0.05, { x: -0.03, bevel: 0 })]));
    mount.add([arm, K.box(0.0200, 0.0060, 0.1260, { p: [0, 0.0402, -0.0710], bevel: 0.0010 })], M.alu); mount.add(K.rail(0.1260, { z: -0.0710 }), M.alu, { p: [0, railY, 0] });
    mount.add([K.pin(0.0062, 0.0042, -0.0135, -0.0410, { x: -0.0362 }), K.side([[-0.0480, -0.0185, 0.004], [-0.0340, -0.0195, 0.005], [-0.0080, -0.0165, 0.003], [-0.0080, -0.0095, 0.003], [-0.0340, -0.0075, 0.005], [-0.0480, -0.0085, 0.004]], 0.0034, { x: -0.0390, bevel: 0.0010 }), K.screw(0.0032, -0.0345, -0.0135, -0.0640, { sideSign: -1 }), ...[-0.1180, -0.0240].map((z) => K.xf(K.screw(0.0024, 0, 0, 0), { r: [0, 0, 90], p: [0, railY - 0.0050, z] }))], BL);
  }

  /* ================= markings ================= */
  const mk = (t, h, sgn, z, y, p = body, x = o + 0.0003, op) => p.mesh(K.marking(t, { h, opacity: op }), { p: [sgn * x, y, z], r: [0, 90 * sgn, 0] });
  mk('АВ\n\n\nОД', 0.00517, 1, -0.0720, -0.01625, body, o + 0.0003, 0.85);
  mk('△ 91   4817052', 0.0046, -1, -0.1100, -0.0065, body, o + 0.0003, 0.6); mk(krink ? 'АКС-74У  5,45×39' : 'АК-74М  5,45×39', 0.0042, -1, -0.0190, -0.0278, body, o + 0.0003, 0.55);

  // plastic and wood scuff, they do not chip to bare metal along every edge; sheet steel only at the real corners
  const RUB = new Map([[M.receiver, 0.42], [M.steel, 0.5], [BL, 0.5], [M.furniture, classic ? 0.12 : 0.2], [M.wood, 0.12], [M.polymer, 0.22], [M.polymerFine, 0.2], [M.bakelite, 0.1], [M.alu, 0.5]]);
  for (const p of list) for (const [m, L] of p.items) if (RUB.has(m)) soft(L, RUB.get(m));
  for (const p of list) p.build(root);
  for (const m of mag.group.children) mag2.group.add(new THREE.Mesh(m.geometry, m.material)); const rounds2 = []; for (const m of top1.group.children) { const c = new THREE.Mesh(m.geometry, m.material); mag2.group.add(c); rounds2.push(c); }
  // loose rounds ride inside the magazine
  for (const m of [...top1.group.children]) mag.group.add(m); const rounds1 = mag.group.children.slice(-2); top1.group.removeFromParent(); delete parts.magRound1;
  mag2.group.children.forEach((c) => (c.visible = false));

  const A = {}, a = (n, p, r, u, pt) => (A[n] = K.anchor(root, n, p, r, u, pt));
  a('muzzle', [0, 0, S], [0, 0, 0], { boreR: bore, threadR: 0.0120 }, barrel);
  if (mount) a('optic', [0, railY, -0.0640], [0, 0, 0], {}, mount); else a('optic', [0, railY, -0.0640]);
  a('sight', [0, SIGHT, V.eye]);
  a('underbarrel', [0, uy, uz], [0, 0, 180], {}, hg); a('tactical', [tx, ty, tz], [0, 0, -90], {}, hg);
  a('ejection', [0.0175, 0.0120, -0.1060], [0, 28, 22]);
  a('gripR', [0, -0.0700, 0.0445], [-17, 0, 0], { pose: 'pistolGrip', radius: 0.0190 });
  a('gripL', [0, -0.0155, krink ? -0.2360 : -0.2620], [-90, 0, 0], { pose: 'handguard', radius: 0.0250 });
  const mp = mg.F(0.128, 0, 0), ma = (0.128 - 0.045) / F.MAG[magKind].R * 180 / Math.PI, mr = magKind === 'quad' ? 0.030 : 0.0245;
  a('gripMag', mp, [ma, -125, 0], { pose: 'mag', radius: mr }, mag); a('gripMag2', mp, [ma, -125, 0], { pose: 'mag', radius: mr }, mag2);
  const gc = [0.0540, 0.0112, -0.1095]; a('gripCharge', gc, [72, 0, -90], { pose: 'charge', radius: 0.0055 }, bolt); a('gripChargeBack', [gc[0], gc[1], gc[2] + TRAVEL], [72, 0, -90], { pose: 'charge', radius: 0.0055 });
  a('gripSel', [0.0230, -0.0040, 0.0100], [22, 90, 0], { pose: 'flat', radius: 0.001 });
  a('gripRel', [0, -0.0560, -0.0570], [0, 0, 0], { pose: 'pinch', radius: 0.012 });

  let left = stats?.magSize ?? 30, chambered = true;
  const show = (l, n) => l.forEach((m) => (m.visible = n > 0));
  return {
    root, parts, anchors: A, clips: makeClips({ TRAVEL, krink, long: magKind !== 'std' }),
    motion: { bolt: { p: [0, 0, TRAVEL] }, boltHead: { p: [0, 0, TRAVEL] }, round: { p: [0, 0, TRAVEL] }, trigger: { r: [-14, 0, 0] }, hammer: { r: [72, 0, 0] }, selector: { axis: [1, 0, 0], modes: { safe: 0, auto: -10.5, semi: -20 } }, magazine: { manual: true }, mag2: { manual: true } },
    explode: { barrel: [0, 0, -0.17], forend: [0, -0.10, -0.12], gasTube: [0, 0.095, -0.17], dustCover: [0, 0.225, 0.02], guideRod: [0, 0.135, 0.19], recoilSpring: [0, 0.135, 0.085], bolt: [0, 0.135, 0], boltHead: [0, 0.085, 0.010], round: [0, 0.085, -0.06], hammer: [0.05, 0.02, 0], trigger: [0, -0.07, -0.01], selector: [0.09, 0, 0], magRelease: [0, -0.05, -0.02], magazine: [0, -0.12, -0.03], stock: [0, 0, 0.12], mount: [-0.12, 0.05, 0] },
    lockOpen: 0,
    setAmmo(n, max, ch) { left = n; chambered = ch == null ? n > 0 : !!ch; show(rounds1, n); },
    onOptic() {
      const d = A.muzzle.children[0], dead = []; let tip; d?.traverse((c) => { if (c.name === '@tip') tip = c; else if (c.isMesh) { if (booster) dead.push(c); else if (c.material === M.steel) c.material = BL; } });
      for (const m of dead) { m.removeFromParent(); m.geometry.dispose(); } // the booster replaces the brake, only its tip anchor stays
      if (booster && tip) d.position.z += -0.0712 - tip.position.z;
    },
    update(dt, vm) {
      const travel = parts.bolt.position.z + 0.1120; parts.recoilSpring.scale.z = Math.max(0.06, 1 - Math.max(0, travel) / 0.105);
      const c = vm.player?.clip ? vm.player.name : '', swap = c === 'reloadEmpty'; if (mag2.group.children[0].visible !== swap) mag2.group.children.forEach((m) => (m.visible = swap));
      const cyc = vm.cyc, vis = cyc ? cyc.t / cyc.dur < 0.3 : chambered; for (const m of parts.round.children) m.visible = vis;
    },
  };
}
