// Handguards, fire-control housing, stocks and magazines of the MP5 family.
import * as K from '../kit.js';
import { skin, fil, mirror, ringZ, dense, displace, band, ss, lerp, zs, soft, strip, pinHead, magFrame, pictPlate, DEG } from './mp5-geo.js';
const sides = [1, -1];

/* ---------- handguards ---------- */
/** open-topped shell wrapped round the barrel: half outline from the lip beside the cocking tube down to the keel */
function shellRings(half, z0, z1, field, { wall = 0.0026, lip = 0.0014, n = 60, step = 0.0013, extra = [], sag = null } = {}) {
  const base = dense(half, step), inner = displace(half, () => -wall).map((p) => [p[0], p[1], 0]); inner[0][1] = half[0][1];
  return zs(z0, z1, n, [z0 + 0.0004, z0 + 0.0012, z0 + 0.0024, z1 - 0.0004, z1 - 0.0012, z1 - 0.0024, ...extra]).map((z) => {
    const e = Math.min(z - z0, z1 - z), r = e < 0.0024 ? (1 - Math.sqrt(1 - (1 - e / 0.0024) ** 2)) * lip : 0;
    const R = displace(base, (x, y) => field(x, y, z) - r).map((p) => [Math.max(p[0], 0), p[1], z, r > 0.0001 ? 0.35 : p[2] ?? 0]), I = (sag ? displace(inner, (x, y) => sag(x, y, z)) : inner).map((p) => [Math.max(p[0], 0), p[1], z, 0]);
    const L = R.slice(0, -1).reverse().map((p) => [-p[0], p[1], p[2], p[3]]), J = I.slice().reverse(), JL = I.slice(0, -1).map((p) => [-p[0], p[1], p[2], 0]);
    return [...R, ...L, ...JL, ...J];
  });
}
/** end wall between the shell and the barrel */
function bulkhead(half, z0, z1, hole) { const P = displace(half, () => -0.0018).filter((q) => q[1] < 0.0180); P.unshift([P[0][0], 0.0182]); return K.front([...P, ...P.slice(0, -1).reverse().map((q) => [-q[0], q[1]])], z0, z1, { bevel: 0.0003, holes: [{ c: [0, 0], r: hole }] }); }
/** plate that closes the gap between a forend (right half, top to keel) and the round thing it surrounds; open above y = top */
function collar(half, r, z0, z1, top = 0.0110) {
  const a = Math.asin(top / r), arc = Array.from({ length: 33 }, (_, i) => { const t = lerp(Math.PI - a, 2 * Math.PI + a, i / 32); return [Math.cos(t) * r, Math.sin(t) * r]; }), H = [[half[0][0], top], ...half.filter((q) => q[1] < top - 0.0005)];
  return K.front([...H, ...H.filter((q) => q[0] > 1e-5).reverse().map((q) => [-q[0], q[1]]), ...arc], z0, z1, { bevel: 0.0003 });
}
export function handguard(kind, p, M, V) {
  const [z0, z1] = V.hg, mid = (z0 + z1) / 2, len = z1 - z0;
  if (kind === 'tropical') {
    const half = fil([[0.0118, 0.0212], [0.0205, 0.0205, 0.005, 0.2], [0.0262, 0.0060, 0.016], [0.0252, -0.0180, 0.018], [0.0150, -0.0318, 0.012], [0, -0.0335]], 7);
    const sag = (x, y, z) => (-0.0062 * ss(z1 - 0.046, z1 + 0.012, z) - 0.0030 * (1 - ss(z0 - 0.010, z0 + 0.022, z))) * (1 - ss(-0.0250, 0.0100, y));
    const field = (x, y, z) => {
      const belly = sag(x, y, z), win = band(z0 + 0.016, z1 - 0.017, 0.0030, z) * band(-0.0245, 0.0085, 0.0010, y) * ss(0.012, 0.016, x);
      const g = Math.abs(((y + 0.0245) / 0.0041) % 1 - 0.5) * 2; return belly - win * 0.0011 * ss(0.30, 0.62, g);
    };
    p.add(skin(shellRings(half, z0, z1, field, { sag, n: 24, step: 0.00105, extra: [z0 + 0.0130, z0 + 0.0140, z0 + 0.0150, z0 + 0.0160, z1 - 0.0140, z1 - 0.0150, z1 - 0.0160, z1 - 0.0170] }), { crease: 34 }), M.furniture);
    for (const [a, hole] of [[z0 + 0.0030, 0.0105], [z1 - 0.0052, 0.0125]]) p.add(bulkhead(displace(half, (x, y) => sag(x, y, a)), a, a + 0.0022, hole), M.furniture);
    // heat shield seen through the open top
    p.add(K.front([[0.0205, 0.0165], [0.0215, 0.0040, 0.006], [0.0190, -0.0200, 0.010], [-0.0190, -0.0200, 0.010], [-0.0215, 0.0040, 0.006], [-0.0205, 0.0165], [-0.0197, 0.0165], [-0.0207, 0.0040, 0.006], [-0.0182, -0.0192, 0.010], [0.0182, -0.0192, 0.010], [0.0207, 0.0040, 0.006], [0.0197, 0.0165]], z0 + 0.0056, z1 - 0.0036, { bevel: 0.0001 }), M.alu);
    for (const s of sides) p.add(pinHead(s, 0.0262, -0.0010, z0 + 0.0075, 0.0026, 0.0009), M.steel);
    p.add(K.pin(0.0022, 0.0510, -0.0010, z0 + 0.0075), M.steel);
    return { under: -0.0335, side: 0.0262, sideY: -0.0050 };
  }
  if (kind === 'sd') {
    const half = fil([[0.0150, 0.0205], [0.0236, 0.0165, 0.006, 0.2], [0.0262, 0.0010, 0.016], [0.0225, -0.0185, 0.016], [0.0120, -0.0262, 0.012], [0, -0.0272]], 4);
    const field = (x, y, z) => { const a = band(z0 + 0.016, z1 - 0.016, 0.001, z) * (1 - ss(0.0075, 0.0100, y)), g = Math.abs(((z - z0 - 0.016) / 0.0062) % 1 - 0.5) * 2; return -a * 0.0015 * ss(0.38, 0.64, g) - 0.0016 * ss(z1 - 0.012, z1, z) * (1 - ss(0.0080, 0.0150, y)); };
    const extra = []; for (let z = z0 + 0.016; z < z1 - 0.016; z += 0.0062) extra.push(z + 0.0011, z + 0.0020, z + 0.0042, z + 0.0051);
    p.add(skin(shellRings(half, z0, z1, field, { wall: 0.0024, n: 10, step: 0.0054, extra }), { crease: 34 }), M.furniture);
    const wall = displace(half, () => -0.0018); for (const z of [z0 + 0.0020, z1 - 0.0050]) p.add(collar([[0.0236, 0], ...wall.filter((q) => q[1] < 0.0100)], 0.0192, z, z + 0.0026), M.furniture);
    for (const s of sides) p.add(pinHead(s, 0.0256, 0.0020, z0 + 0.0075, 0.0026, 0.0009), M.steel);
    return { under: -0.0272, side: 0.0262, sideY: -0.0010 };
  }
  if (kind === 'k') {
    const half = fil([[0.0105, 0.0212], [0.0175, 0.0200, 0.004, 0.2], [0.0205, 0.0050, 0.012], [0.0195, -0.0130, 0.012], [0.0135, -0.0212, 0.007], [0, -0.0222]], 7);
    p.add(skin(shellRings(half, z0, z1, () => 0, { wall: 0.0024, n: 8, step: 0.003 }), { crease: 38 }), M.furniture);
    p.add([bulkhead(half, z0 + 0.0030, z0 + 0.0052, 0.0105), bulkhead(half, z1 - 0.0030, z1 - 0.0008, 0.0125)], M.furniture);
    const gz = mid + 0.004;
    const secs = [[-0.0130, 0.0330, 0.0480, 0], [-0.0220, 0.0300, 0.0420, 0.0004], [-0.0310, 0.0276, 0.0345, 0.0010], [-0.0470, 0.0288, 0.0330, 0.0020], [-0.0640, 0.0296, 0.0338, 0.0030], [-0.0800, 0.0282, 0.0330, 0.0042], [-0.0930, 0.0290, 0.0350, 0.0052], [-0.0975, 0.0268, 0.0328, 0.0056]].map(([y, w, h, dz]) => ({ p: [0, y, gz + dz], w, h, a: 90, n: 2.7 }));
    p.add(K.loft(secs, { seg: 48, sub: 7, wear: 0 }), M.furniture);
    for (let i = 0; i < 9; i++) p.add(K.loft([[-0.0014, 0], [-0.0007, 0.0012], [0.0007, 0.0012], [0.0014, 0]].map(([q, e]) => ({ p: [0, -0.0400 - i * 0.0050 + q, gz + 0.0015 + i * 0.0003], w: 0.0288 + e, h: 0.0334 + e, a: 90, n: 2.7 })), { seg: 44, sub: 1, linear: true }), M.furniture);
    // hand stop ahead of the fingers
    p.add(soft(K.side([[z0 + 0.0004, -0.0120], [z0 + 0.0004, -0.0440, 0.004], [z0 + 0.0058, -0.0450, 0.003], [z0 + 0.0105, -0.0280, 0.010], [z0 + 0.0240, -0.0205], [z0 + 0.0240, -0.0120]], 0.0250, { bevel: 0.0022, bseg: 3 }), 0.3), M.furniture);
    for (const s of sides) p.add(pinHead(s, 0.0196, 0.0040, z0 + 0.0065, 0.0024, 0.0009), M.steel);
    return { under: null, side: 0.0203, sideY: 0.0000, grip: [0, -0.060, gz + 0.0028] };
  }
  // three-rail aluminium forend
  const sd = kind === 'railsd', w = sd ? 0.0238 : 0.0205, bot = sd ? -0.0245 : -0.0225, top = sd ? 0.0205 : 0.0208, inW = w - 0.0026, holes = [], n = Math.floor((len - 0.030) / 0.026);
  let g = K.front([[inW - 0.004, top], [w, top - 0.0035, 0.002], [w, bot + 0.006, 0.003], [w - 0.006, bot, 0.003], [-w + 0.006, bot, 0.003], [-w, bot + 0.006, 0.003], [-w, top - 0.0035, 0.002], [-inW + 0.004, top], [-inW + 0.0035, top - 0.0036], [-inW, top - 0.006, 0.001], [-inW, bot + 0.007, 0.002], [-inW + 0.005, bot + 0.0025, 0.002], [inW - 0.005, bot + 0.0025, 0.002], [inW, bot + 0.007, 0.002], [inW, top - 0.006, 0.001], [inW - 0.0035, top - 0.0036]], z0, z1, { bevel: 0.0007, bseg: 2 });
  for (let i = 0; i < n; i++) { const z = mid + (i - (n - 1) / 2) * 0.026; for (const y of [0.0125, -0.0140]) if (!(sd && y < 0)) holes.push(K.side(K.slotHole(z, y, 0.0160, 0.0046), 0.08, { bevel: 0, seg: 8 })); }
  p.add(K.csg(g, holes), M.alu);
  for (const z of [z0 + 0.0020, z1 - 0.0050]) p.add(collar([[inW + 0.0002, 0], [inW + 0.0002, bot + 0.0070], [inW - 0.0048, bot + 0.0023], [0, bot + 0.0023]], sd ? 0.0192 : 0.0125, z, z + 0.0026), M.alu);
  const rl = Math.floor((len - 0.010) / 0.01001) * 0.01001 - 0.0048;
  p.add(K.rail(rl, { h: 0.0075 }), M.alu, { r: [0, 0, 180], p: [0, bot - 0.0070, mid] });
  for (const s of sides) { p.add(K.rail(rl, { h: 0.0075 }), M.alu, { r: [0, 0, -90 * s], p: [s * (w + 0.0070), -0.0010, mid] }); for (const z of [z0 + 0.0085, z1 - 0.0085]) p.add(K.screw(0.0026, s * (w - 0.0002), 0.0130, z, { sideSign: s }), M.steel); }
  return { under: bot - 0.0070, side: w + 0.0070, sideY: -0.0010, railed: true };
}
/** short rail screwed to a polymer handguard */
export function railStub(p, M, where, z, len, surf) {
  if (where === 'under') { const y = surf.under - 0.0075; p.add([K.rail(len, { h: 0.0070 }), K.box(0.0190, 0.0036, len + 0.004, { p: [0, -0.0072, 0], bevel: 0.0008 })], M.alu, { r: [0, 0, 180], p: [0, y, z] }); return y; }
  const x = surf.side + 0.0068; p.add([K.rail(len, { h: 0.0070 }), K.box(0.0180, 0.0040, len + 0.004, { p: [0, -0.0070, 0], bevel: 0.0008 })], M.alu, { r: [0, 0, -90], p: [x, surf.sideY, z] }); return x;
}

/* ---------- fire-control housing (Navy type) ---------- */
export const SEL = [0.0215, -0.0287], ARC = [15, 1, -13, -26];
export function lower(p, M) {
  const G = M.furniture, w = 0.0310;
  let box = K.side([[-0.0480, -0.0192], [0.0925, -0.0192], [0.0925, -0.0262, 0.004], [0.0810, -0.0325, 0.010], [0.0700, -0.0335], [0.0300, -0.0335], [0.0260, -0.0452], [0.0130, -0.0445, 0.008], [-0.0400, -0.0420, 0.005], [-0.0480, -0.0350, 0.004]], w, { bevel: 0.0022, bseg: 3, seg: 8 });
  box = K.csg(box, [K.box(0.0225, 0.0140, 0.1180, { p: [0, -0.0190, 0.0200], bevel: 0 }), K.box(0.0085, 0.0460, 0.0240, { p: [0, -0.0350, 0.0020], bevel: 0 }), ...sides.map((s) => K.xf(K.cyl(0.0082, -0.0009, 0.0015, { ch: 0.0002, seg: 36 }), { r: [0, 90 * s, 0], p: [s * w / 2, SEL[1], SEL[0]] }))]);
  p.add(soft(box, 0.55), G);
  // grip: spline loft with thumb shelf, palm swell and the flared toe
  const S = [[-0.0290, 0.0311, 0.0680, 0.0520, 9.0], [-0.0350, 0.0311, 0.0590, 0.0478, 8.0], [-0.0420, 0.0308, 0.0475, 0.0436, 5.5], [-0.0520, 0.0290, 0.0405, 0.0424, 3.2], [-0.0620, 0.0286, 0.0436, 0.0446, 2.5], [-0.0760, 0.0312, 0.0466, 0.0490, 2.4], [-0.0900, 0.0322, 0.0468, 0.0534, 2.4], [-0.1040, 0.0312, 0.0456, 0.0573, 2.45], [-0.1170, 0.0302, 0.0466, 0.0603, 2.5], [-0.1280, 0.0310, 0.0506, 0.0622, 2.6], [-0.1345, 0.0308, 0.0520, 0.0634, 2.7]];
  p.add(K.loft(S.map(([y, gw, h, z, n]) => ({ p: [0, y, z], w: gw, h, a: 90, n })), { seg: 48, sub: 5 }), G);
  p.add(K.loft([[-0.1344, 0.0302, 0.0512], [-0.1364, 0.0298, 0.0508], [-0.1370, 0.0282, 0.0492]].map(([y, gw, h], i) => ({ p: [0, y, 0.0635 + i * 0.0003], w: gw, h, a: 90, n: 2.7 })), { seg: 48, sub: 2 }), G);
  // moulded side panels with fine horizontal grooves, lying on the loft
  const at = (y) => { let i = 0; while (i < S.length - 2 && S[i + 1][0] > y) i++; const t = (y - S[i][0]) / (S[i + 1][0] - S[i][0]); return S[i].map((v, k) => lerp(v, S[i + 1][k], t)); };
  for (let i = 0; i < 15; i++) { const y = -0.0660 - i * 0.0040, [, gw, h, z, n] = at(y), arc = (sg) => { const P = [], Q = []; for (let k = 0; k <= 14; k++) { const u = lerp(-0.66, 0.60, k / 14), x = (1 - Math.abs(u) ** n) ** (1 / n) * gw / 2; P.push([sg * (x + 0.00035), z + u * h / 2]); Q.push([sg * (x - 0.0008), z + u * h / 2]); } return [...P, ...Q.reverse()]; }; for (const s of sides) p.add(soft((K.top(arc(s), y - 0.0010, y + 0.0010, { bevel: 0.0003 })), 0.12), G); }
  // trigger guard
  p.add(soft(strip([[-0.0460, -0.0345], [-0.0445, -0.0450], [-0.0410, -0.0580], [-0.0330, -0.0655], [-0.0200, -0.0680], [0.0000, -0.0680], [0.0140, -0.0655], [0.0215, -0.0585], [0.0280, -0.0500]], 0.0036, 0.0150, { n: 64, bevel: 0.0011, taper: (t) => 1 + 0.7 * (1 - ss(0, 0.16, t)) + 0.9 * ss(0.86, 1, t) }), 0.35), G);
  // front lug and pins
  p.add(K.side([[-0.0535, -0.0205], [-0.0460, -0.0205], [-0.0460, -0.0360, 0.002], [-0.0535, -0.0310, 0.003]], 0.0200, { bevel: 0.0012 }), G);
  p.add([K.pin(0.0030, 0.0325, -0.0258, -0.0425), ...sides.map((s) => pinHead(s, 0.0156, -0.0258, -0.0425, 0.0036, 0.0012))], M.steel);
  const c = [-0.0010, -0.0322]; // plate centre [z, y]
  for (const s of sides) p.mesh(pictPlate(0.0170, 0.0250, ['safe', 'semi', 'burst', 'auto'].map((kind, i) => { const a = ARC[i] * DEG; return { kind, u: -s * (SEL[0] - Math.cos(a) * (0.0245 - (i === 3 ? 0.0010 : 0)) - c[0]), v: SEL[1] + Math.sin(a) * 0.0245 - c[1] }; }), 0.000059), { p: [s * 0.01553, c[1], c[0]], r: [0, 90 * s, 0] });
}

/* ---------- stocks ---------- */
const capSec = (e = 0) => mirror(fil([[0, 0.0390 + e], [0.0105 + e, 0.0370 + e, 0.009], [0.0154 + e, 0.0235, 0.009], [0.0150 + e, 0.0110, 0.006], [0.0168 + e, 0.0050, 0.004], [0.0168 + e, -0.0205 - e, 0.004], [0, -0.0205 - e]], 5));
export function stock(kind, p, M) {
  const z0 = 0.1005, cap = (z1) => skin([[z0, -0.0002], [z0 + 0.0008, 0.0007], [z1 - 0.0022, 0.0007], [z1 - 0.0006, -0.0002], [z1, -0.0016]].map(([z, e]) => ringZ(capSec(e), z)), { crease: 36 });
  const lockPin = [K.pin(0.0036, 0.0400, -0.0140, 0.1080), ...sides.map((s) => pinHead(s, 0.0176, -0.0140, 0.1080, 0.0046, 0.0022))];
  if (kind === 'a2') {
    p.add(cap(0.1230), M.furniture); p.add(lockPin, M.steel);
    // [z, top, bottom, width]
    const S = [[0.1215, 0.0345, -0.0190, 0.0300], [0.1300, 0.0320, -0.0200, 0.0310], [0.1450, 0.0290, -0.0235, 0.0322], [0.1700, 0.0268, -0.0330, 0.0330], [0.2100, 0.0248, -0.0500, 0.0342], [0.2600, 0.0225, -0.0705, 0.0354], [0.3100, 0.0202, -0.0900, 0.0364], [0.3280, 0.0194, -0.0965, 0.0366]];
    p.add(K.loft(S.map(([z, t, b, w]) => ({ p: [0, (t + b) / 2, z], w, h: t - b, n: 4.2 })), { seg: 56, sub: 4 }), M.furniture);
    p.add(K.loft([[0.3275, 0.0004], [0.3285, 0.0014], [0.3390, 0.0014], [0.3430, 0.0004], [0.3450, -0.0024]].map(([z, e]) => ({ p: [0, -0.0386, z], w: 0.0366 + e, h: 0.1160 + e * 2, n: 4.2 })), { seg: 72, sub: 3 }), M.rubber);
    for (let i = 0; i < 13; i++) p.add(K.box(0.0270, 0.0026, 0.0024, { p: [0, 0.0085 - i * 0.0078, 0.3447], bevel: 0.0008 }), M.rubber);
    // moulded recess frame and sling loop
    for (const s of sides) p.add(soft(K.side([[0.1900, 0.0130, 0.004], [0.3080, 0.0080, 0.004], [0.3080, -0.0690, 0.006], [0.1900, -0.0240, 0.006]], 0.0016, { x: s * 0.0172, bevel: 0.0007, holes: [[[0.1935, 0.0098, 0.003], [0.3045, 0.0050, 0.003], [0.3045, -0.0640, 0.005], [0.1935, -0.0208, 0.005]]] }), 0.35), M.furniture);
    p.add([K.pin(0.0030, 0.0400, -0.0550, 0.3160), K.pin(0.0046, 0.0385, -0.0550, 0.3160)], M.steel);
    return;
  }
  // A3: steel head, two rails and a concave butt plate
  p.add(cap(0.1290), M.receiver); p.add(lockPin, M.steel);
  p.add(K.lathe([[0.1288, 0], [0.1288, 0.0092], [0.1304, 0.0086], [0.1304, 0.0060], [0.1296, 0.0052], [0.1296, 0]], { seg: 32, p: [0, 0.0235, 0] }), M.steel);
  const ry = 0.0010, rh = 0.0098;
  for (const s of sides) {
    const x = s * 0.0196, rod = K.front([[x - s * 0.0022, ry - rh / 2, 0.001], [x + s * 0.0022, ry - rh / 2, 0.0016], [x + s * 0.0022, ry + rh / 2, 0.0016], [x - s * 0.0022, ry + rh / 2, 0.001]], 0.0985, 0.3130, { bevel: 0.0008 });
    const cuts = [K.side(K.slotHole(0.2200, ry, 0.1500, 0.0040), 0.0018, { x: x + s * 0.0024, bevel: 0 })]; for (const z of [0.1340, 0.2900]) cuts.push(K.box(0.02, 0.0034, 0.0070, { p: [x, ry - rh / 2, z], bevel: 0 }));
    p.add(K.csg(rod, cuts), M.steel);
    // sleeve that guides the rail along the head
    p.add(soft(K.front([[s * 0.0160, ry - 0.0076], [s * 0.0236, ry - 0.0076, 0.0022], [s * 0.0236, ry + 0.0076, 0.0022], [s * 0.0160, ry + 0.0076]], z0 + 0.0008, 0.1282, { bevel: 0.0012, bseg: 2, holes: [[[s * 0.0172, ry - rh / 2 - 0.0002], [s * 0.0220, ry - rh / 2 - 0.0002], [s * 0.0220, ry + rh / 2 + 0.0002], [s * 0.0172, ry + rh / 2 + 0.0002]]] }), 0.45), M.receiver);
  }
  // release lever under the head
  p.add([K.side([[0.1060, -0.0195], [0.1270, -0.0195], [0.1300, -0.0250, 0.002], [0.1275, -0.0325, 0.003], [0.1215, -0.0325, 0.003], [0.1140, -0.0260, 0.006], [0.1060, -0.0250, 0.002]], 0.0160, { bevel: 0.0012, bseg: 2 }), ...K.ribs(4, 0.0022, (d) => K.box(0.0130, 0.0012, 0.0012, { p: [0, -0.0278 + d, 0.1289], bevel: 0.0004 }))], M.steel);
  const Y0 = 0.0300, Y1 = -0.0940, back = (y) => 0.3230 - 0.0085 * (1 - ((y + 0.0320) / 0.0620) ** 2), end = (y) => Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - Math.min(Y0 - y, y - Y1) / 0.0070) ** 2));
  const ys = [0, 0.0005, 0.0016, 0.0034, 0.0070, 0.0130, 0.0220, 0.0340, 0.0480, 0.0620, 0.0760, 0.0900, 0.1020, 0.1110, 0.1170, 0.1206, 0.1224, 0.1235, 0.1240].map((d) => Y0 - d);
  const slab = (w, off, th, rim, n) => K.loft(ys.map((y) => { const e = end(y), t = th + (rim ? 0.0045 * band(-0.013, 0.014, 0.012, y) : 0); return { p: [0, y, back(y) + off - t / 2], w: w * (0.72 + 0.28 * e), h: Math.max(0.0012, t * (0.45 + 0.55 * e)), a: 90, n }; }), { seg: 44, sub: 2, linear: true, crease: 40 });
  p.add(slab(0.0350, 0, 0.0108, true, 6), M.furniture);
  p.add(slab(0.0312, 0.0022, 0.0040, false, 8), M.rubber);
  for (let i = 0; i < 17; i++) { const y = 0.0205 - i * 0.0066; p.add(K.box(0.0262, 0.0026, 0.0022, { p: [0, y, back(y) + 0.0022], bevel: 0.0008 }), M.rubber); }
  p.add(K.side([[0.3000, ry + 0.0080, 0.003], [0.3120, ry + 0.0100], [0.3120, ry - 0.0100], [0.3000, ry - 0.0080, 0.003]], 0.0450, { bevel: 0.0016, bseg: 2 }), M.furniture);
  p.add([K.pin(0.0020, 0.0462, ry, 0.3060), ...sides.map((s) => pinHead(s, 0.0224, ry, 0.3060, 0.0028, 0.0010))], M.steel);
}

/* ---------- magazines ---------- */
export const MAGZ = -0.0868;
export function magazine(kind, p, M) {
  const std = kind === 'std', len = std ? 0.1980 : 0.1200, F = magFrame({ z0: MAGZ, y0: -0.0085, straight: std ? 0.052 : 0.30, R: 0.355 }), U = 0.0178, w = 0.0107;
  const rib = [-0.0098, 0, 0.0098], bell = (u) => Math.max(...rib.map((r) => band(r - 0.0012, r + 0.0012, 0.0008, u))), a = 0.064, b = len - 0.012;
  const half = dense(fil([[0, -U], [0.0062, -U, 0.0015, 0.3], [w, -U + 0.0052, 0.003, 0.2], [w, U - 0.0022, 0.0018, 0.35], [0, U]], 4), 0.0011);
  const sec = (s) => mirror(displace(half, (x, u) => (x > w - 0.0004 ? 0.00085 * bell(u) * band(a, b, 0.0024, s) : 0)));
  const ringsAt = zs(0.0060, len, 20, [a - 0.0024, a - 0.0016, a - 0.0008, a, b, b + 0.0008, b + 0.0016, b + 0.0024]);
  p.add(skin(ringsAt.map((s) => sec(s).map((q) => F(s, q[1], q[0], q[2] ?? 0))), { crease: 34 }), M.steel);
  // floor plate with rolled flanges
  const fl = (e) => mirror(fil([[0, -U - 0.0020 + e], [0.0072, -U - 0.0018 + e, 0.0015, 0.8], [w + 0.0019 - e, -U + 0.0045, 0.003, 0.8], [w + 0.0019 - e, U + 0.0002 - e, 0.0018, 0.8], [0, U + 0.0012 - e]], 4));
  p.add(skin([[len - 0.0022, 0.0004], [len - 0.0018, 0], [len + 0.0030, 0], [len + 0.0036, 0.0006]].map(([s, e]) => fl(e).map((q) => F(s, q[1], q[0], q[2]))), { crease: 40 }), M.steel);
  const tilt = std ? (len - 0.052) / 0.355 / DEG : 0; p.add(K.xf(K.cyl(0.0042, 0, 0.0008, { seg: 22, ch: 0.0003 }), { r: [90 - tilt, 0, 0], p: F(len + 0.0036, 0.001, 0) }), M.steel);
  // feed lips, follower, catch shelf on the spine
  for (const s of sides) p.add(K.front([[s * w, -0.0180], [s * w, -0.0083, 0.0022], [s * 0.0052, -0.0043, 0.0008], [s * 0.0046, -0.0054, 0.0003], [s * (w - 0.0011), -0.0097, 0.0016], [s * (w - 0.0011), -0.0180]], MAGZ - 0.0070, MAGZ + U - 0.0010, { bevel: 0.0003 }), M.steel);
  p.add(K.side([[MAGZ - U + 0.0015, -0.0190], [MAGZ + U - 0.0015, -0.0190], [MAGZ + U - 0.0015, -0.0142, 0.001], [MAGZ - U + 0.0015, -0.0146, 0.002]], 0.0190, { bevel: 0.0005 }), M.polymerFine);
  p.add(K.box(0.0090, 0.0030, 0.0018, { p: [0, -0.0300, MAGZ + U + 0.0003], bevel: 0.0005 }), M.steel);
  return { F, len, rounds: [[0.0032, -0.0107], [-0.0032, -0.0179]] };
}
