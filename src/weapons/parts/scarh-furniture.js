import * as THREE from 'three';
import { D, half, arc, soft, torx } from './scarh-dims.js';
const { RAIL, SEAM, REAR, FRONT } = D, S2 = [1, -1];

export function buildBarrel({ K, M, O, part, marks }) {
  const b = part('barrel'), sh = D.SHOULDER[O.barrel] ?? D.SHOULDER.std, end = sh - D.THREAD, r = O.barrel === 'lb' ? 0.0106 : 0.0095, F = D.BOLT_FACE, [g0, g1] = D.GB;
  const p = [[end, 0.0044], [end, 0.0070], [end + 0.0008, 0.0078], [sh, 0.0078], [sh, r - 0.0006], [sh + 0.0008, r]];
  if (O.barrel === 'lb') { for (const z of [-0.6100, -0.5600, -0.5100]) p.push([z, r], [z + 0.004, r - 0.0004]); p.push([g0 - 0.006, r - 0.0004]); }
  p.push([g0 - 0.0010, r], [g0 - 0.0010, 0.0104], [g1 + 0.0010, 0.0104], [g1 + 0.0012, 0.0113], [-0.3000, 0.0113], [-0.2860, 0.0128], [-0.2050, 0.0132], [-0.2020, 0.0142], [F - 0.0040, 0.0142], [F - 0.0032, 0.0136], [F - 0.0032, 0.0090], [-0.1950, 0.0062], [-0.2000, 0.0040], [end + 0.0012, 0.0040], [end, 0.0044]);
  b.add(K.lathe(p, { seg: 56 }), M.steel);
  for (let i = 0; i < 9; i++) b.add(K.lathe([[end + 0.0014 + i * 0.00145, 0.0077], [end + 0.0021 + i * 0.00145, 0.0084], [end + 0.0028 + i * 0.00145, 0.0077]], { seg: 36 }), M.steel);
  // bore: dark throat and four twisting lands
  b.add(K.lathe([[end + 0.0060, 0.0], [end + 0.0060, 0.0039], [end + 0.0004, 0.00395], [end + 0.0004, 0.00385], [end + 0.0056, 0.0038], [end + 0.0056, 0]], { seg: 28 }), M.bore);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) b.add(K.xf(K.box(0.0017, 0.0004, 0.0013, { bevel: 0.0001, p: [0, 0.00378, end + 0.0010 + k * 0.0011] }), { r: [0, 0, i * 90 + k * 7] }), M.steel);
  // gas block: barrel sleeve, web, cylinder with regulator, cross screws
  const R = M.steel; // barrel assemblies are phosphated as a unit, whatever the receiver colour
  b.add(K.lathe([[g0, 0.0103], [g0, 0.0128], [g0 + 0.0012, 0.0139], [g1 - 0.0014, 0.0139], [g1, 0.0128], [g1, 0.0103], [g0, 0.0103]], { seg: 52 }), R);
  b.add(K.front(half([[0.0088, 0.0090], [0.0092, 0.0180, 0.003], [0.0104, 0.0240, 0.003], [0.0104, 0.0350, 0.004], [0.0072, 0.0402, 0.001]]), g0 + 0.0135, g1 - 0.0006, { bevel: 0.0009, bseg: 2 }), R);
  b.add(K.lathe([[g0 + 0.0048, 0.0052], [g0 + 0.0048, 0.0082], [g0 + 0.0056, 0.0090], [g0 + 0.0142, 0.0090], [g0 + 0.0142, 0.0052], [g0 + 0.0048, 0.0052]], { seg: 36, p: [0, D.GAS_Y, 0] }), R);
  b.add(K.front(half([[0.0062, 0.0100], [0.0058, 0.0225]]), g0 + 0.0060, g0 + 0.0140, { bevel: 0.0008, bseg: 2 }), R);
  const Y = { p: [0, D.GAS_Y, 0] };
  b.add(K.lathe([[g0 - 0.0040, 0], [g0 - 0.0040, 0.0024], [g0 - 0.0034, 0.0030], [g0 - 0.0008, 0.0030], [g0 - 0.0004, 0.0062], [g0 + 0.0002, 0.0068], [g0 + 0.0044, 0.0068], [g0 + 0.0050, 0.0050], [g0 + 0.0090, 0.0050], [g0 + 0.0090, 0]], { seg: 36 }), M.steel, Y);
  b.add(Array.from({ length: 14 }, (_, i) => K.xf(K.box(0.0013, 0.0010, 0.0036, { bevel: 0.0003, p: [0, 0.0070, g0 + 0.0024] }), { r: [0, 0, i * 360 / 14] })), M.steel, Y);
  b.add(K.side([[g0 - 0.0010, 0.0010, 0.0006], [g0 + 0.0046, 0.0010, 0.0008], [g0 + 0.0046, 0.0105, 0.001], [g0 + 0.0008, 0.0105, 0.001]], 0.0042, { bevel: 0.0006, bseg: 2 }), M.steel, { ...Y, r: [0, 0, 32] });
  for (const s of S2) { for (const z of [g1 - 0.0085, g1 - 0.0200]) b.add(torx(K, 0.0021, s * 0.0102, 0.0290, z, s, 0.0009), M.steel); b.add(K.pin(0.0014, 0.0008, 0.0150, g1 - 0.0150, { x: s * 0.0091, seg: 16 }), M.steel); }
  b.add(K.tube(0.0056, 0.0040, g1 - 0.002, -0.262, { ...Y, seg: 28 }), M.steel); // piston tube inside the windows
  marks.add(b, 'S', [-0.0092, 0.0355, g0 + 0.0162], [0, -90, 0], 0.0026); marks.add(b, 'MK17 7.62 NATO 1:12', [0, r * 0.707 + 0.0001 + r * 0.293, sh + 0.050], [-90, 0, 90], 0.0032);
  return { shoulder: sh, top: 0.0402 };
}

export function buildSights({ K, M, part }) {
  const S = D.SIGHT, pz = D.POST_Z, py = 0.0480;
  // front: ears on the gas block carry a folding tower with a ring hood
  const fb = part('barrel2'); // merged with the barrel motion: static in the SCAR
  for (const s of S2) fb.add(K.side([[pz - 0.0075, 0.0385], [pz + 0.0085, 0.0385], [pz + 0.0080, 0.0450, 0.003], [pz + 0.0042, 0.0522, 0.004], [pz - 0.0042, 0.0522, 0.004], [pz - 0.0110, 0.0420, 0.002], [pz - 0.0110, 0.0385]], 0.0026, { x: s * 0.0082, bevel: 0.0006, bseg: 2 }), M.polymer);
  fb.add(K.box(0.0190, 0.0030, 0.0190, { bevel: 0.0006, p: [0, 0.0402, pz] }), M.polymer);
  fb.add([K.pin(0.0026, 0.0212, py, pz, { seg: 24 })], M.steel); fb.add(K.lathe([[0, 0], [0, 0.0042], [0.0024, 0.0042], [0.0030, 0.0036], [0.0030, 0]], { seg: 26 }), M.steel, { r: [0, -90, 0], p: [-0.0095, py, pz] });
  const f = part('frontSight', { pivot: [0, py, pz] }), rh = 0.0094;
  f.add(K.csg(K.side([[pz - 0.0045, py - 0.0040, 0.003], [pz + 0.0045, py - 0.0040, 0.003], [pz + 0.0046, py + 0.0100, 0.004], [pz + 0.0036, py + 0.0220, 0.006], [pz + 0.0050, S - rh + 0.0002, 0.001], [pz - 0.0050, S - rh + 0.0002, 0.001], [pz - 0.0036, py + 0.0220, 0.006], [pz - 0.0046, py + 0.0100, 0.004]], 0.0132, { bevel: 0.0012, bseg: 2 }), [K.box(0.0068, 0.0150, 0.03, { bevel: 0, p: [0, py + 0.0185, pz] })]), M.polymer);
  f.add(K.lathe([[-0.0058, 0.0080], [-0.0058, rh], [-0.0050, rh + 0.0007], [0.0050, rh + 0.0007], [0.0058, rh], [0.0058, 0.0080], [-0.0058, 0.0080]], { seg: 48 }), M.polymer, { p: [0, S, pz] });
  f.add(K.xf(K.lathe([[0, 0], [0, 0.0014], [0.0104, 0.0016], [0.0104, 0.0034], [0.0120, 0.0034], [0.0120, 0]], { seg: 24 }), { r: [90, 0, 0], p: [0, S, pz] }), M.polymer);

  // rear: ramped foot clamped to the rail, star elevation wheel on the right, aperture leaf
  const rb = part('rearBase'), z = D.REAR_Z, y0 = RAIL + 0.0004, ry = 0.0610;
  rb.add(K.side([[z - 0.0330, y0, 0.001], [z + 0.0135, y0, 0.001], [z + 0.0135, y0 + 0.0052, 0.002], [z + 0.0070, y0 + 0.0060, 0.002], [z - 0.0100, y0 + 0.0060, 0.003], [z - 0.0330, y0 + 0.0026, 0.0015]], 0.0216, { bevel: 0.0008, bseg: 2 }), M.polymer);
  for (const s of S2) {
    rb.add(K.side([[z - 0.0330, RAIL - 0.0058, 0.002], [z + 0.0125, RAIL - 0.0058, 0.002], [z + 0.0125, y0 + 0.0030, 0.001], [z - 0.0330, y0 + 0.0020, 0.001]], 0.0030, { x: s * 0.0120, bevel: 0.0008, bseg: 2 }), M.polymer);
    rb.add(K.side([[z - 0.0082, y0 + 0.0030], [z + 0.0082, y0 + 0.0030], [z + 0.0062, ry + 0.0038, 0.004], [z - 0.0050, ry + 0.0038, 0.004]], 0.0028, { x: s * 0.0086, bevel: 0.0007, bseg: 2 }), M.polymer);
    rb.add(torx(K, 0.0026, s * 0.0133, RAIL - 0.0008, z - 0.0240, s), M.polymer);
  }
  const star = Array.from({ length: 36 }, (_, i) => { const a = i / 36 * 2 * Math.PI, q = 0.0074 + 0.0009 * Math.cos(a * 6); return [Math.cos(a) * q, Math.sin(a) * q]; });
  rb.add(K.front(star, 0, 0.0056, { bevel: 0.0009, bseg: 2 }), M.polymer, { r: [0, 90, 0], p: [0.0102, ry, z] }); rb.add(torx(K, 0.0026, 0.0158, ry, z, 1), M.polymer);
  rb.add([K.pin(0.0024, 0.0220, ry, z), K.pin(0.0036, 0.0022, ry, z, { x: -0.0108, seg: 24 })], M.polymer);
  const l = part('rearSight', { pivot: [0, ry, z] }), P = M.polymer;
  l.add(K.csg(K.front(half([[0.0058, ry - 0.0034, 0.0015], [0.0058, ry + 0.0110, 0.003], [0.0034, S - 0.0085, 0.004], [0.0034, S - 0.0060]]), z - 0.0030, z + 0.0030, { bevel: 0.0008, bseg: 2 }), [K.xf(K.cyl(0.0021, z - 0.01, z + 0.01, { ch: 0, seg: 24 }), { p: [0, ry + 0.0148, 0] }), K.box(0.02, 0.0150, 0.0040, { bevel: 0, p: [0, S - 0.0080, z + 0.0038] })]), P);
  l.add(K.lathe([[-0.0010, 0.0052], [-0.0018, 0.0058], [-0.0018, 0.0066], [-0.0012, 0.0071], [0.0012, 0.0071], [0.0018, 0.0066], [0.0018, 0.0058], [0.0010, 0.0052], [0.0003, 0.0049], [-0.0003, 0.0049], [-0.0010, 0.0052]], { seg: 56 }), P, { p: [0, S, z] });
  l.add(K.ribs(4, 0.0016, (o) => K.box(0.0070, 0.0006, 0.0006, { bevel: 0.0002, p: [0, ry + 0.0065 + o, z + 0.0031] })), P);
  l.add(K.pin(0.0027, 0.0030, ry + 0.0080, z, { x: -0.0070, seg: 24 }), P); l.add(Array.from({ length: 10 }, (_, i) => K.xf(K.box(0.0024, 0.0006, 0.0007, { bevel: 0.0002, p: [0, 0.0028, 0] }), { r: [i * 36, 0, 0], p: [-0.0070, ry + 0.0080, z] })), P);
}

export function buildHandguard({ K, M, part, marks }) {
  const h = part('forend'), z0 = -0.3585, z1 = -0.1740, y = -0.0230;
  const out = half([[0.0118, y - 0.0002], [0.0150, y + 0.0036, 0.002], [0.0168, -0.0145, 0.002], [0.0168, SEAM - 0.0004, 0.0006]]);
  h.add(K.csg(K.front(out, z0, z1, { bevel: 0.0008, bseg: 2 }), [...S2.map((s) => K.box(0.0030, 0.0026, 0.1700, { bevel: 0, p: [s * 0.0172, -0.0136, (z0 + z1) / 2] })), K.cyl(0.0150, z0 - 0.01, z1 + 0.01, { ch: 0, p: [0, 0.0010, 0] })]), M.receiver);
  h.add(K.rail(z1 - z0 - 0.0010, { z: (z0 + z1) / 2, h: 0.0062 }), M.polymer, { r: [0, 0, 180], p: [0, y - 0.0056, 0] });
  for (const s of S2) for (const z of [z1 - 0.0110, z0 + 0.0110]) h.add(torx(K, 0.0028, s * 0.0162, -0.0182, z, s, 0.0009), M.polymer);
  // hinge ear that meets the pivot pin
  h.add(soft(K.side([[-0.1770, SEAM - 0.0006], [-0.1680, SEAM - 0.0006], [-0.1680, -0.0190, 0.003], [-0.1770, -0.0222, 0.002]], 0.0322, { bevel: 0.0010, bseg: 2 }), 0.3), M.receiver);
  // tongues that slide inside the upper and close the seam
  for (const s of S2) h.add(K.box(0.0021, 0.0060, z1 - z0 - 0.0020, { bevel: 0, p: [s * 0.0164, SEAM + 0.0004, (z0 + z1) / 2] }), M.receiver);
  return { under: y - 0.0056 };
}

/** diamond checkering laid on a superellipse flank: rows of raised four-sided points */
function checker(K, at, nu, nv, h) {
  const P = [], tri = (a, b, c) => P.push(...a, ...b, ...c);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    if ((i + j) % 2) continue; const q = [at(i - 1, j), at(i, j - 1), at(i + 1, j), at(i, j + 1)], c = at(i, j, h);
    if (i < 1 || j < 1 || i > nu - 2 || j > nv - 2) continue; for (let k = 0; k < 4; k++) tri(q[k], q[(k + 1) % 4], c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return K.prep(g, { crease: 20, wear: 0.25 });
}
export function buildGrip({ K, M, part }) {
  const g = part('grip'), F = M.furniture;
  const L3 = (rows, n) => rows.map(([y, z, w, h]) => ({ p: [0, y, z], w, h, a: 90, n }));
  const secs = L3([[-0.0880, 0.0450, 0.0335, 0.0460], [-0.1000, 0.0505, 0.0325, 0.0460], [-0.1200, 0.0620, 0.0315, 0.0480], [-0.1400, 0.0735, 0.0320, 0.0515], [-0.1530, 0.0810, 0.0325, 0.0550]], 3.0);
  // the tang climbs behind the neck in one sweep: authored by its front (buried) and back edges
  const neck = [[-0.0480, 0.0300, 0.0560, 0.0250], [-0.0560, 0.0290, 0.0578, 0.0290], [-0.0640, 0.0275, 0.0602, 0.0312], [-0.0720, 0.0255, 0.0630, 0.0325], [-0.0800, 0.0240, 0.0657, 0.0332]].map(([y, z0, z1, w]) => [y, (z0 + z1) / 2, w, z1 - z0]);
  g.add(soft(K.loft([...L3(neck, 3.0), ...secs], { seg: 44, sub: 4, crease: 80 }), 0.3), F);
  g.add(K.loft(L3([[-0.1020, 0.0390, 0.0180, 0.010], [-0.1080, 0.0395, 0.0200, 0.0150], [-0.1140, 0.0392, 0.0215, 0.0190], [-0.1185, 0.0415, 0.0215, 0.0190], [-0.1235, 0.0465, 0.0200, 0.0180], [-0.1290, 0.0540, 0.0180, 0.0140]], 2.5), { seg: 28, sub: 4 }), F);
  const S = secs, at = (s) => (i, j, h = 0) => { const v = -0.62 + 1.24 * i / 20, y = -0.0960 - 0.0480 * j / 44; let k = 0; while (k < S.length - 2 && y < S[k + 1].p[1]) k++; const A = S[k], B = S[k + 1], t = (A.p[1] - y) / (A.p[1] - B.p[1]), L = (a, b) => a + (b - a) * t; const w = L(A.w, B.w) / 2, hh = L(A.h, B.h) / 2; return [s * (w * (1 - Math.abs(v) ** 3) ** (1 / 3) + 0.00005 + h), y, L(A.p[2], B.p[2]) + v * hh]; };
  for (const s of S2) { const c = checker(K, at(s), 21, 45, 0.00055); g.add(s > 0 ? c : K.xf(K.mirrorX(checker(K, at(1), 21, 45, 0.00055)), {}), F); }
  g.add(K.loft([[-0.1525, 0.0807, 0.0328, 0.0554], [-0.1545, 0.0818, 0.0338, 0.0566], [-0.1575, 0.0834, 0.0338, 0.0568], [-0.1588, 0.0842, 0.0326, 0.0556]].map(([y, z, w, h]) => ({ p: [0, y, z], w, h, a: 90, n: 3.0 })), { seg: 44, sub: 2, crease: 45 }), F);
  g.add(K.loft([[-0.1580, 0.0840, 0.0240, 0.0450], [-0.1590, 0.0843, 0.0240, 0.0450]].map(([y, z, w, h]) => ({ p: [0, y, z], w, h, a: 90, n: 3.0 })), { seg: 40, sub: 1, linear: true }), M.bore);
}

export function buildStock({ K, M, O, part, marks }) {
  const [hx, hz] = D.HINGE, st = part('stock', { pivot: [hx, 0, hz] }), F = M.furniture, R0 = REAR + 0.0066, prec = O.stock === 'prec';
  const add = (g, mat = F, t, k = 0.45) => st.add(soft(g, k), mat, t);
  // hinge: fixed centre knuckle on the receiver plate, two on the stock, one pin
  const fx = part('hinge'); const knuckle = (a, b, r = 0.0062) => K.xf(K.cyl(r, -b, -a, { ch: 0.0007, seg: 32 }), { r: [90, 0, 0], p: [hx, 0, hz] });
  fx.add(knuckle(-0.0125, 0.0150), M.polymer); fx.add(K.top([[0.0140, REAR + 0.0010], [0.0262, REAR + 0.0010, 0.003], [0.0342, hz - 0.0030, 0.003], [0.0290, hz + 0.0010], [0.0225, hz - 0.0070, 0.002], [0.0140, REAR + 0.0062]], -0.0122, 0.0147, { bevel: 0.0007, bseg: 2 }), M.polymer);
  st.add(knuckle(-0.0340, 0.0405, 0.0026), M.polymer);
  for (const [a, b] of [[-0.0335, -0.0131], [0.0156, 0.0400]]) { add(knuckle(a, b)); add(K.top([[0.0150, hz - 0.0040], [0.0290, hz - 0.0050, 0.002], [0.0300, hz + 0.0060, 0.003], [0.0190, hz + 0.0190, 0.004], [0.0150, hz + 0.0190]], a + 0.0002, b - 0.0002, { bevel: 0.0008, bseg: 2 })); }
  // latch socket on the front face, seen when the stock is off
  st.add(K.box(0.0200, 0.0460, 0.0010, { bevel: 0, p: [-0.0030, 0.0020, R0 + 0.0003] }), M.rubber); st.add(K.box(0.0090, 0.0200, 0.0010, { bevel: 0.0002, p: [-0.0060, 0.0020, R0 + 0.0002] }), M.polymer);
  if (!prec) {
    // fixed shell: drops a little behind the receiver, stays deep
    const shell = K.side([[R0 - 0.0120, -0.0400], [R0 - 0.0120, 0.0480], [R0 + 0.0240, 0.0480, 0.006], [R0 + 0.0400, 0.0405, 0.008], [0.2360, 0.0405, 0.008], [0.2360, -0.0335, 0.010], [0.2100, -0.0410, 0.008]], 0.0396, { bevel: 0.0062, bseg: 6 });
    const face = K.box(0.06, 0.12, 0.0200, { bevel: 0, p: [0, 0, R0 - 0.0100] }), latch = K.side(K.rect(0.1045, -0.0115, 0.1285, 0.0055, 0.0040), 0.0060, { x: -0.0205, bevel: 0 });
    const trims = [face, latch, ...S2.map((s) => K.side([[0.1500, -0.0070], [0.2400, -0.0070], [0.2400, -0.0055], [0.1500, -0.0055]], 0.0020, { x: s * 0.0201, bevel: 0 })), K.side(K.rect(0.222, -0.029, 0.250, 0.030, 0.004), 0.0290, { bevel: 0 })];
    add(K.csg(shell, trims));
    // separate cheekpiece: a cap over the shell with its own parting line and a sloped tail
    const cap = K.front(half([[0.0211, -0.0040, 0.0008], [0.0213, 0.0250, 0.006], [0.0200, 0.0370, 0.0050], [0.0130, 0.0434, 0.008], [0.0060, 0.0442]]), 0.1420, 0.2480, { bevel: 0.0014, bseg: 3, seg: 16 });
    add(K.csg(cap, [K.side([[0.2300, 0.0500], [0.2300, 0.0430, 0.006], [0.2420, 0.0190, 0.004], [0.2700, 0.0190], [0.2700, 0.0500]], 0.06, { bevel: 0 }), K.side(K.rect(0.2360, -0.03, 0.26, 0.0215), 0.0300, { bevel: 0 })]));
    for (const s of S2) {
      add(K.side([[0.1520, 0.0030, 0.002], [0.2250, 0.0030, 0.002], [0.2250, 0.0052, 0.001], [0.1520, 0.0052, 0.001]], 0.0010, { x: s * 0.0212, bevel: 0.0004 }));
      add(K.pin(0.0052, 0.0016, 0.0180, 0.1600, { x: s * 0.0212, seg: 32, ch: 0.0005 }), M.polymer); add(K.pin(0.0026, 0.0010, 0.0180, 0.1600, { x: s * 0.0222, seg: 20, ch: 0.0003 }), M.polymer);
      add(K.ribs(4, 0.0052, (o) => K.side(K.rect(0.1720, -0.0250 + o, 0.2180, -0.0232 + o, 0.0008), 0.0018, { x: s * 0.0201, bevel: 0.0006 })));
      add(torx(K, 0.0026, s * 0.0196, 0.0300, 0.1180, s), M.polymer);
    }
    // folding latch on the port side, sunk in a moulded pocket
    add(K.side(K.rect(0.1056, -0.0104, 0.1274, 0.0044, 0.0034), 0.0040, { x: -0.0188, bevel: 0.0009, bseg: 3 }), M.polymer);
    add(K.ribs(5, 0.0028, (o) => K.box(0.0012, 0.0100, 0.0012, { bevel: 0.0004, p: [-0.0209, -0.0030, 0.1165 + o] })), M.polymer);
    // length release button under the shell
    add(K.side([[0.1960, -0.0400, 0.001], [0.2160, -0.0400, 0.001], [0.2150, -0.0445, 0.002], [0.1970, -0.0445, 0.002]], 0.0130, { bevel: 0.0010, bseg: 2 }), M.polymer);
    add(K.ribs(5, 0.0030, (o) => K.box(0.0110, 0.0009, 0.0010, { bevel: 0.0003, p: [0, -0.0446, 0.2060 + o] })), M.polymer);
    // sliding butt: neck and the boot toe
    const butt = K.side([[0.2150, 0.0200], [0.3540, 0.0205], [0.3540, -0.1255], [0.3180, -0.1205, 0.010], [0.2790, -0.0430, 0.014], [0.2660, -0.0280, 0.010], [0.2150, -0.0280]], 0.0282, { bevel: 0.0050, bseg: 5 });
    const cut = [K.box(0.06, 0.20, 0.02, { bevel: 0, p: [0, -0.05, 0.3520] }), K.side(K.rect(0.3030, 0.0118, 0.3340, 0.0146, 0.0013), 0.05, { bevel: 0 }), K.side(K.slotHole(0.3290, -0.1040, 0.0060, 0.0240), 0.05, { bevel: 0 }), ...S2.flatMap((s) => [K.side([[0.2400, 0.0060, 0.003], [0.2900, 0.0060, 0.003], [0.2900, -0.0100, 0.003], [0.2400, -0.0100, 0.003]], 0.0050, { x: s * 0.0152, bevel: 0.0008 }), K.side([[0.2990, 0.0040, 0.003], [0.3330, 0.0040, 0.003], [0.3330, -0.0830, 0.003], [0.3180, -0.0830, 0.004], [0.2990, -0.0480, 0.006]], 0.0050, { x: s * 0.0152, bevel: 0.0008 })])];
    add(K.csg(butt, cut));
    for (const s of S2) { for (let i = 0; i < 6; i++) add(K.box(0.0010, 0.0085, 0.0022, { bevel: 0.0004, p: [s * 0.0130, -0.0020, 0.2450 + i * 0.0082] })); add(K.side([[0.3110, 0.0020, 0.001], [0.3140, 0.0020, 0.001], [0.3140, -0.0700, 0.001], [0.3110, -0.0640, 0.001]], 0.0020, { x: s * 0.0132, bevel: 0.0005 })); add(K.pin(0.0040, 0.0024, -0.0460, 0.3240, { x: s * 0.0134, seg: 26 }), M.polymer); }
    // rubber pad with grip ribs
    add(K.side([[0.3420, 0.0225, 0.002], [0.3520, 0.0225, 0.005], [0.3560, -0.0500, 0.1], [0.3520, -0.1270, 0.006], [0.3420, -0.1270, 0.002]], 0.0320, { bevel: 0.0044, bseg: 4 }), M.rubber);
    add(K.ribs(23, 0.0060, (o) => K.box(0.0225, 0.0026, 0.0026, { bevel: 0.0007, p: [0, -0.0520 + o, 0.3547 - 0.0025 * (o / 0.066) ** 2] })), M.rubber);
    marks.add(st, 'FN', [-0.02135, 0.0200, 0.1950], [0, -90, 0], 0.0110, { weight: 800 });
  } else {
    // fixed SSR stock: deep skeleton, dial-adjusted cheek and length
    const main = K.side([[R0 - 0.0120, -0.0400], [R0 - 0.0120, 0.0480], [0.1240, 0.0480, 0.006], [0.1400, 0.0380, 0.008], [0.3260, 0.0330, 0.004], [0.3260, -0.1180, 0.006], [0.2980, -0.1180, 0.010], [0.2500, -0.0560, 0.020], [0.2200, -0.0410, 0.010]], 0.0372, { bevel: 0.0058, bseg: 5 });
    add(K.csg(main, [K.box(0.06, 0.12, 0.0200, { bevel: 0, p: [0, 0, R0 - 0.0100] }), K.side([[0.2450, -0.0220, 0.006], [0.3060, -0.0220, 0.006], [0.3060, -0.0960, 0.006], [0.2960, -0.0960, 0.006], [0.2560, -0.0440, 0.010]], 0.06, { bevel: 0 }), K.box(0.0240, 0.024, 0.1240, { bevel: 0, p: [0, 0.0370, 0.2200] }), ...S2.map((s) => K.side([[0.1500, 0.0180, 0.004], [0.2300, 0.0180, 0.004], [0.2300, -0.0250, 0.006], [0.1500, -0.0250, 0.004]], 0.0030, { x: s * 0.0186, bevel: 0 }))]));
    for (const z of [0.1780, 0.2620]) { add(K.xf(K.cyl(0.0042, -0.0500, -0.0200, { seg: 26 }), { r: [90, 0, 0], p: [0, 0, z] }), M.polymer, undefined, 1); }
    add(K.front(half([[0.0182, 0.0408, 0.002], [0.0200, 0.0470, 0.005], [0.0150, 0.0540, 0.006], [0.0060, 0.0556]]), 0.1540, 0.2880, { bevel: 0.0024, bseg: 4, seg: 16 }));
    for (const s of S2) {
      add(K.lathe([[0, 0], [0, 0.0105], [0.0052, 0.0105], [0.0062, 0.0095], [0.0062, 0]], { seg: 40 }), M.polymer, { r: [0, 90 * s, 0], p: [s * 0.0168, 0.0040, 0.1780] });
      add(Array.from({ length: 20 }, (_, i) => K.xf(K.box(0.0018, 0.0011, 0.0044, { bevel: 0.0004, p: [0, 0.0107, 0.0028] }), { r: [0, 0, i * 18] })), M.polymer, { r: [0, 90 * s, 0], p: [s * 0.0168, 0.0040, 0.1780] });
      add(torx(K, 0.0034, s * 0.0229, 0.0040, 0.1780, s), M.polymer); add(K.tube(0.0070, 0.0048, 0, 0.0032, { ch: 0.0007 }), M.polymer, { r: [0, 90 * s, 0], p: [s * 0.0160, 0.0080, 0.2900] }); add(K.cyl(0.0048, 0, 0.0008, { ch: 0 }), M.polymer, { r: [0, 90 * s, 0], p: [s * 0.0186, 0.0080, 0.2900] });
      add(torx(K, 0.0026, s * 0.0184, 0.0300, 0.1180, s), M.polymer);
    }
    for (const y of [0.0100, -0.0900]) add(K.cyl(0.0044, 0.3200, 0.3440, { p: [0, y, 0], seg: 26 }), M.polymer, undefined, 1);
    add(K.lathe([[0.3262, 0], [0.3262, 0.0125], [0.3270, 0.0134], [0.3330, 0.0134], [0.3338, 0.0125], [0.3338, 0]], { seg: 40, p: [0, -0.0400, 0] }), M.polymer); add(Array.from({ length: 24 }, (_, i) => K.xf(K.box(0.0017, 0.0012, 0.0060, { bevel: 0.0004, p: [0, 0.0137, 0.3300] }), { r: [0, 0, i * 15], p: [0, -0.0400, 0] })), M.polymer);
    add(K.side([[0.3400, 0.0340, 0.003], [0.3460, 0.0340, 0.002], [0.3460, -0.1220, 0.002], [0.3400, -0.1220, 0.003]], 0.0350, { bevel: 0.0022, bseg: 3 }), F);
    add(K.side([[0.3460, 0.0360, 0.002], [0.3590, 0.0360, 0.006], [0.3640, -0.0430, 0.1], [0.3590, -0.1240, 0.006], [0.3460, -0.1240, 0.002]], 0.0360, { bevel: 0.0050, bseg: 5 }), M.rubber);
    add(K.ribs(25, 0.0060, (o) => K.box(0.0255, 0.0026, 0.0026, { bevel: 0.0007, p: [0, -0.0440 + o, 0.3618 - 0.0028 * (o / 0.072) ** 2] })), M.rubber);
    add(K.xf(K.rail(0.0450, { h: 0.0070 }), { r: [0, 0, 180], p: [0, -0.0425, 0.1850] }), M.polymer);
    marks.add(st, 'MK 20 SSR', [-0.01725, -0.0030, 0.2060], [0, -90, 0], 0.0060, { weight: 800 });
  }
}

export function buildMagazine({ K, M, O, part, marks, stats }) {
  const ext = O.magazine === 'ext', m = part('magazine', { pivot: [0, -0.078, -0.099] }), [z0, z1] = D.MAG_Z, a = z0 + 0.0002, b = z1 - 0.0002, zc = (a + b) / 2, w = 0.0126, top = -0.0290, d = ext ? 0.0310 : 0, bl = 0.0136, F = M.receiver, yb = (z) => -0.1520 - d - bl * (z - a) / (b - a);
  const body = K.side([[a, top], [b, top], [b, yb(b)], [a, yb(a)]], w * 2, { bevel: 0.0024, bseg: 3 });
  // pressed ribs: two long flutes and a stepped rear third, per side
  const cut = S2.flatMap((s) => [[-0.1352, -0.1100], [-0.1052, -0.0800]].map(([p, q]) => K.side([[p, -0.0560, 0.004], [q, -0.0560, 0.004], [q, yb(q) + 0.0100, 0.004], [p, yb(p) + 0.0100, 0.004]], 0.0060, { x: s * (w + 0.0011), bevel: 0.0014, bseg: 2 })));
  m.add(soft(K.csg(body, K.merge(cut)), 0.45), F);
  for (const s of S2) {
    m.add(soft(K.side([[-0.0725, -0.0560, 0.001], [-0.0695, -0.0560, 0.001], [-0.0695, yb(-0.071) + 0.0060, 0.001], [-0.0725, yb(-0.071) + 0.0060, 0.001]], 0.0010, { x: s * (w + 0.0001), bevel: 0.0004 }), 0.25), F);
    // walls and feed lips above the solid part, so the rounds sit between them
    m.add(K.side([[a + 0.0004, top - 0.004], [b - 0.0004, top - 0.004], [b - 0.0004, -0.0150, 0.002], [-0.1000, -0.0150, 0.002], [-0.1060, -0.0200, 0.002], [a + 0.0004, -0.0220, 0.002]], 0.0014, { x: s * (w - 0.0007), bevel: 0.0003 }), F);
    m.add(K.front([[s * w, -0.0190], [s * w, -0.0135, 0.003], [s * 0.0068, -0.0092, 0.001], [s * 0.0060, -0.0104, 0.0005], [s * (w - 0.0014), -0.0148, 0.002], [s * (w - 0.0014), -0.0190]], -0.0990, -0.0600, { bevel: 0.0003 }), F);
  }
  m.add(K.box(w * 2 - 0.001, 0.0190, 0.0014, { bevel: 0.0003, p: [0, -0.0245, b - 0.0009] }), F); m.add(K.box(w * 2 - 0.001, 0.0110, 0.0014, { bevel: 0.0003, p: [0, -0.0275, a + 0.0009] }), F);
  // welded spine, catch window, slanted floor plate with a toe
  m.add(soft(K.box(0.0090, 0.0700 + d, 0.0010, { bevel: 0.0004, p: [0, -0.1080 - d / 2, b + 0.0002] }), 0.2), F);
  m.add(soft(K.side([[a - 0.0030, yb(a) + 0.0035, 0.002], [b + 0.0014, yb(b) + 0.0035, 0.001], [b + 0.0014, yb(b) - 0.0045, 0.002], [a - 0.0030, yb(a) - 0.0045, 0.003]], w * 2 + 0.0036, { bevel: 0.0013, bseg: 3 }), 0.6), M.polymer);
  m.add(K.cyl(0.0032, 0, 0.0008, { ch: 0.0002, seg: 20 }), M.polymer, { r: [90 - 8.9, 0, 0], p: [0, yb(zc) - 0.0040, zc] });
  marks.add(m, '7.62×51', [-w + 0.00178, -0.1280 - d, -0.0926], [0, -90, 0], 0.0050, { weight: 700 }); if (ext) marks.add(m, '25', [-w + 0.00178, -0.1180, -0.0926], [0, -90, 0], 0.0070, { weight: 800 });
  // visible cartridges (staggered) and the follower
  const rd = K.cartridge('762n'), rounds = part('rounds', { parent: m, pivot: m.pivot }), fol = part('follower', { parent: m, pivot: m.pivot });
  for (const [x, y] of [[0.0044, -0.0165], [-0.0044, -0.0262]]) { const t = { r: [3, 0, 0], p: [x, y, b - 0.0022] }; rounds.add([rd.case, rd.primer], M.brass, t); rounds.add(rd.bullet, M.copper, t); }
  fol.add(K.side([[a + 0.0020, -0.0300, 0.002], [b - 0.0020, -0.0300, 0.002], [b - 0.0020, -0.0190, 0.003], [-0.0920, -0.0165, 0.004], [a + 0.0020, -0.0240, 0.003]], 0.0215, { bevel: 0.0020, bseg: 3 }), M.polymer);
  return { rounds, follower: fol, gripY: -0.1230 - d * 0.6, gripZ: -0.0990 };
}
