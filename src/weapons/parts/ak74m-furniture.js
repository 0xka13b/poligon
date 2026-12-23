// Handguards, stocks, pistol grip and magazines of the AK-74M. Geometry only; the model file owns parts and anchors.
import * as K from '../kit.js';
import { skin, fil, mirror, ringZ, lerp, ss, zs, tab, magFrame, magSweep, magRib, strip, soft } from './ak74m-geo.js';
const D = Math.PI / 180;
/** quarter-round of radius r at both ends of a run */
const roll = (z, a, b, r) => { const d = Math.min(z - a, b - z); return d < r ? r * (1 - Math.sqrt(Math.max(0, 1 - (1 - d / r) ** 2))) : 0; }, rollZ = (a, b, r) => [0.06, 0.22, 0.5, 1].flatMap((k) => [a + r * k, b - r * k]);
const endFade = (z, a, b, e) => Math.sqrt(Math.max(0, 1 - Math.max(0, (a + e - z) / e, (z - (b - e)) / e) ** 2));

/* ---------- handguards ---------- */
function lowerPoly(z0, z1) {
  const zc = lerp(z0, z1, 0.52), hl = (z1 - z0) / 2;
  return skin(zs(z0, z1, 34, rollZ(z0, z1, 0.0020)).map((z) => {
    const q = 1 - Math.min(1, Math.abs((z - zc) / hl)) ** 2, s = 0.0021 * q, b = 0.0030 * q, e = roll(z, z0, z1, 0.0020) * 0.9, g = 0.0017 * endFade(z, z0 + 0.012, z1 - 0.012, 0.004);
    const P = [[0, -0.0118], [0.0118, -0.0118, 0.004], [0.0118, 0.0065], [0.0186 + 0.3 * s - e, 0.0065 - e, 0.0016, 1], [0.0216 + 0.6 * s - e, 0.0008, 0.007], [0.0231 + s - e, -0.0070, 0.005, 0.1], [0.0234 + s - e, -0.0126, 0.0009, 1],
      [0.0234 + s - g - e, -0.0142, 0.0007], [0.0232 + s - g - e, -0.0202, 0.0007], [0.0229 + s - e, -0.0219, 0.0009, 1], [0.0204 + s - e, -0.0335 - 0.5 * b, 0.012], [0.0085, -0.0376 - b + e, 0.012], [0, -0.0376 - b + e]];
    return ringZ(mirror(fil(P, 6)), z);
  }), { crease: 48 });
}
function lowerWood(z0, z1) {
  const zc = lerp(z0, z1, 0.5), hl = (z1 - z0) / 2;
  return skin(zs(z0, z1, 34, rollZ(z0, z1, 0.0024)).map((z) => {
    const q = Math.max(0, 1 - Math.abs((z - zc) / hl) ** 2.4), s = 0.0036 * q, b = 0.0040 * q, e = roll(z, z0, z1, 0.0024) * 0.9;
    return ringZ(mirror(fil([[0, -0.0118], [0.0118, -0.0118, 0.004], [0.0118, 0.0068], [0.0182 + 0.3 * s - e, 0.0068 - e, 0.0024], [0.0222 + s - e, -0.0030, 0.007], [0.0222 + s - e, -0.0190, 0.009], [0.0170 + 0.7 * s - e, -0.0335 - 0.7 * b, 0.010], [0, -0.0376 - b + e]], 7)), z);
  }), { crease: 45 });
}
function upperShell(z0, z1, { ribbed = true } = {}) {
  const angles = [90, 62, 36], cy = 0.0215, rx = 0.0178, ry = 0.0232;
  return skin(zs(z0, z1, 6, [z0 + 0.0008, z1 - 0.0008, z0 + 0.006, z0 + 0.0075, z1 - 0.006, z1 - 0.0075]).map((z) => {
    const e = z - z0 < 0.0004 || z1 - z < 0.0004 ? 0.0008 : 0, k = ribbed ? ss(z0 + 0.0055, z0 + 0.0078, z) * (1 - ss(z1 - 0.0078, z1 - 0.0055, z)) : 0, h = [];
    const at = (a, o, w = 0) => { const c = Math.cos(a * D), s = Math.sin(a * D); h.push([a > 89.9 ? 0 : (rx + o - e) * Math.abs(c) ** 0.86, cy + (ry + o - e) * Math.abs(s) ** 0.93, w]); };
    const base = -0.0009, top = lerp(-0.0009, 0.0009, k);
    at(90, top); at(84.5, top, k); at(82.5, base); for (const a of [78, 74, 71]) at(a, base);
    for (const a of angles.slice(1)) { at(a + 7.5, base); at(a + 5.5, top, k); at(a, top); at(a - 5.5, top, k); at(a - 7.5, base); at(a - 11, base); at(a - 14, base); }
    at(12, base); at(4, base); h.push([rx - 0.0009 - e, 0.0135, 0], [rx - 0.0016 - e, 0.0104, 1], [rx - 0.0023 - e, 0.0098, 0], [0.0122, 0.0098, 0]);
    for (let i = 0; i <= 8; i++) { const a = i / 8 * 90 * D; h.push([i === 8 ? 0 : Math.cos(a) * 0.0122, 0.0245 + Math.sin(a) * 0.0122, 0]); }
    return ringZ(mirror(h), z);
  }), { crease: 36 });
}
function zenitLower(z0, z1) {
  const P = [[-0.0205, 0.0065], [-0.0205, -0.026, 0.001], [-0.0135, -0.0365, 0.001], [0.0135, -0.0365, 0.001], [0.0205, -0.026, 0.001], [0.0205, 0.0065], [0.0165, 0.0065], [0.0165, -0.0245], [0.0115, -0.0325], [-0.0115, -0.0325], [-0.0165, -0.0245], [-0.0165, 0.0065]];
  const L = z1 - z0, n = Math.max(2, Math.floor((L - 0.02) / 0.034)), p = (L - 0.012) / n, cut = [];
  for (let i = 0; i < n; i++) { const z = z0 + 0.006 + p * (i + 0.5); cut.push(K.side(K.slotHole(z, 0.0005, p - 0.009, 0.0058), 0.07, { bevel: 0, seg: 6 })); if (i % 2) cut.push(K.side(K.slotHole(z, -0.0215, p - 0.013, 0.0042), 0.07, { bevel: 0, seg: 6 })); }
  return K.csg(K.front(P, z0, z1, { bevel: 0.0006 }), cut);
}
function zenitUpper(z0, z1) {
  const P = [[-0.0185, 0.0105, 0.0008], [-0.0185, 0.0330, 0.002], [-0.0100, 0.0412, 0.001], [0.0100, 0.0412, 0.001], [0.0185, 0.0330, 0.002], [0.0185, 0.0105, 0.0008], [0.0152, 0.0105], [0.0152, 0.0315], [0.0085, 0.0378], [-0.0085, 0.0378], [-0.0152, 0.0315], [-0.0152, 0.0105]];
  const L = z1 - z0, n = Math.max(2, Math.floor((L - 0.015) / 0.03)), p = (L - 0.012) / n, cut = [];
  for (let i = 0; i < n; i++) cut.push(K.side(K.slotHole(z0 + 0.006 + p * (i + 0.5), 0.0235, p - 0.009, 0.0062), 0.07, { bevel: 0, seg: 6 }));
  return K.csg(K.front(P, z0, z1, { bevel: 0.0006 }), cut);
}
/** z0 = front, z1 = rear of the lower; uz1 = rear of the upper. Adds to Part p. Returns {under, side:[x,y]} mount surfaces */
export function handguard(kind, p, M, { z0, z1, uz1, wood, pu = p }) {
  const L = z1 - z0, zm = (z0 + z1) / 2;
  if (kind === 'rail') {
    p.add(zenitLower(z0, z1), M.alu); pu.add(zenitUpper(z0 + 0.002, uz1), M.alu);
    p.add(K.rail(L - 0.004, { z: zm }), M.alu, { p: [0, -0.0365 - 0.0050, 0], r: [0, 0, 180] });
    for (const s of [1, -1]) p.add(K.rail(Math.min(0.062, L * 0.5), { z: z0 + Math.min(0.062, L * 0.5) / 2 + 0.003 }), M.alu, { p: [s * 0.0255, -0.0115, 0], r: [0, 0, -90 * s] });
    pu.add(K.rail(uz1 - z0 - 0.006, { z: (z0 + uz1) / 2 + 0.001, h: 0.0056 }), M.alu, { p: [0, 0.0464, 0] });
    for (const s of [1, -1]) { p.add([K.screw(0.0027, s * 0.0203, -0.0045, z1 - 0.007, { sideSign: s }), K.screw(0.0027, s * 0.0203, -0.0205, z1 - 0.007, { sideSign: s })], M.steel); pu.add([K.screw(0.0022, s * 0.0183, 0.0145, uz1 - 0.008, { sideSign: s }), K.screw(0.0022, s * 0.0183, 0.0145, z0 + 0.010, { sideSign: s })], M.steel); }
    return { under: -0.0415, side: 0.0255, sideY: -0.0115 };
  }
  const mat = wood ? M.wood : M.furniture; p.add(wood ? lowerWood(z0, z1) : lowerPoly(z0, z1), mat); pu.add(upperShell(z0 + 0.0035, uz1, { ribbed: !wood }), mat);
  p.add(K.side([[z0 + 0.004, -0.0125], [z1 - 0.004, -0.0125], [z1 - 0.004, -0.0112], [z0 + 0.004, -0.0112]], 0.023, { bevel: 0.0002 }), M.receiver);
  // sheet collars of the gas tube close both ends of the upper guard
  const collar = (a, b, e) => K.front([[0.0155 - e, 0.0104], ...Array.from({ length: 25 }, (_, i) => { const q = (4 + i * 172 / 24) * D, c = Math.cos(q); return [Math.sign(c) * (0.0172 - e) * Math.abs(c) ** 0.86, 0.0215 + (0.0226 - e) * Math.sin(q) ** 0.93]; }), [-0.0155 + e, 0.0104], [-0.0106, 0.0104], ...Array.from({ length: 13 }, (_, i) => { const q = (205 - i * 230 / 12) * D; return [Math.cos(q) * 0.0099, 0.0245 + Math.sin(q) * 0.0099]; }), [0.0106, 0.0104]], a, b, { bevel: 0.0004 });
  pu.add([collar(z0 + 0.0016, z0 + 0.0040, 0), collar(uz1 - 0.0008, uz1 + 0.0010, 0.0008)], M.receiver);
  return { under: null, side: null };
}
/** Short picatinny sections screwed onto a plain handguard, only when something hangs on them. */
export function railAdapter(p, M, which, z, len) {
  if (which === 'under') { p.add(K.box(0.018, 0.0052, len + 0.004, { p: [0, -0.0404, z], bevel: 0.001 }), M.alu); p.add(K.rail(len, { z }), M.alu, { p: [0, -0.0478, 0], r: [0, 0, 180] }); for (const s of [1, -1]) p.add(K.xf(K.screw(0.0026, 0, 0, 0), { r: [0, 0, -90], p: [0, -0.0478, z + s * (len / 2 - 0.008)] }), M.steel); return -0.0478; }
  p.add(K.box(0.0052, 0.017, len + 0.004, { p: [0.0252, -0.0165, z], bevel: 0.001 }), M.alu); p.add(K.rail(len, { z }), M.alu, { p: [0.0328, -0.0165, 0], r: [0, 0, -90] }); return 0.0328;
}

/* ---------- pistol grip ---------- */
const GZF = tab([[0, 0.0135], [0.012, 0.0155], [0.027, 0.0215], [0.052, 0.0300], [0.077, 0.0385], [0.097, 0.0445]]), GZB = tab([[0, 0.0560], [0.012, 0.0545], [0.027, 0.0590], [0.052, 0.0700], [0.077, 0.0800], [0.097, 0.0900]]), GW = tab([[0, 0.0118], [0.015, 0.0132], [0.045, 0.0148], [0.075, 0.0146], [0.097, 0.0154]]);
export function grip(p, M, mat) {
  const N = 52, T = zs(0, 0.097, 26, [0.0008, 0.0955, 0.0963]), tilt = (t) => 0.34 * ss(0.05, 0.097, t);
  const ring = (t) => { const e = t < 0.0004 ? 0.0006 : t > 0.0968 ? 0.0024 : t > 0.0961 ? 0.0010 : 0, f = GZF(t) + e, b = GZB(t) - e, w = GW(t) - e, c = (f + b) / 2, h = (b - f) / 2, o = []; for (let j = 0; j < N; j++) { const a = j / N * 2 * Math.PI, C = Math.cos(a), S = Math.sin(a), z = c + Math.sign(S) * Math.abs(S) ** 0.78 * h; o.push([Math.sign(C) * Math.abs(C) ** 0.74 * w, -0.0335 - t + tilt(t) * (z - c), z, e > 0.0005 && t > 0.05 ? 0.6 : 0]); } return o; };
  p.add(skin(T.map(ring), { crease: 50 }), mat);
  // moulded diamond checkering, one shallow pyramid per diamond
  const pt = (t, k, o = 0) => { const f = GZF(t), b = GZB(t), w = GW(t), c = (f + b) / 2, h = (b - f) / 2, z = c + k * h, y = -0.0335 - t + tilt(t) * (z - c), x = w * (1 - Math.min(0.999, Math.abs(k)) ** (2 / 0.78)) ** (0.74 / 2); return [x + o, y, z]; };
  const tri = [], d = 0.00125; for (let i = 0; i < 46; i++) for (let j = -9; j <= 9; j++) {
    const t = 0.024 + i * d, o = (i % 2) * d * 0.5 * 2, h = (GZB(t) - GZF(t)) / 2, k = (j * 2 * d + o) / h; if (Math.abs(k) > 0.66 || t > 0.080) continue; const dk = d / h, A = pt(t - d, k), B = pt(t, k + dk), C = pt(t + d, k), E = pt(t, k - dk), Z = pt(t, k, 0.00055);
    for (const s of [1, -1]) for (const [a, b] of [[A, B], [B, C], [C, E], [E, A]]) { const v = [[a[0] * s - s * 0.00005, a[1], a[2]], [b[0] * s - s * 0.00005, b[1], b[2]], [Z[0] * s, Z[1], Z[2]]]; if (s < 0) v.reverse(); tri.push(v); } }
  p.add(facets(tri), mat);
  const fr = [], wd = 0.0009, lo = 0.0222, hi = 0.0822; for (const s of [1, -1]) for (const k of [-0.70, 0.70]) fr.push(K.pipe(Array.from({ length: 9 }, (_, i) => { const q = pt(lerp(lo, hi, i / 8), k, -wd * 0.35); return [q[0] * s, q[1], q[2]]; }), wd, { seg: 16, rad: 6 })); for (const s of [1, -1]) for (const t of [lo, hi]) fr.push(K.pipe(Array.from({ length: 9 }, (_, i) => { const q = pt(t, lerp(-0.70, 0.70, i / 8), -wd * 0.35); return [q[0] * s, q[1], q[2]]; }), wd, { seg: 16, rad: 6 }));
  p.add(fr, mat);
  p.add([K.xf(K.cyl(0.0042, 0, 0.003, { seg: 24 }), { r: [90 + 18, 0, 0], p: [0, -0.1285, 0.0672] })], M.steel);
}
function facets(tri) {
  const ref = K.box(0.001, 0.001, 0.001), g = ref.clone(), n = tri.length * 3, P = new Float32Array(n * 3), W = new Float32Array(n), A = ref.attributes.position.constructor; tri.forEach((t, i) => t.forEach((v, j) => { P.set(v, (i * 3 + j) * 3); W[i * 3 + j] = j === 2 ? 0.7 : 0; }));
  g.setAttribute('position', new A(P, 3)); g.setAttribute('wear', new A(W, 1)); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return K.prep(g, { crease: 20 });
}

/* ---------- stocks ---------- */
const slab = ({ w, wb = w, yt, yb, rt, rb, gy, gh, gd }) => mirror(fil([[0, yt], [w, yt, rt, 0.2], [w, gy + gh, 0, gd > 0.0003 ? 0.8 : 0], [w - gd, gy + gh - gd * 0.7], [w - gd, gy - gh + gd * 0.7], [w, gy - gh, 0, gd > 0.0003 ? 0.8 : 0], [wb, yb, rb, 0.2], [0, yb]], 7));
export function stock(kind, p, M, { polymer }) {
  const hinge = () => {
    p.add([soft(K.side([[0.0792, -0.0310, 0.002], [0.0965, -0.0310, 0.001], [0.0965, 0.0012, 0.001], [0.0792, 0.0012, 0.003]], 0.0290, { bevel: 0.0012, bseg: 2 }), 0.3),
      ...[[-0.0312, -0.0208], [-0.0200, -0.0095], [-0.0087, 0.0014]].map(([a, b]) => K.xf(K.cyl(0.0050, a, b, { ch: 0.0006, seg: 28 }), { r: [-90, 0, 0], p: [-0.0158, 0, 0.0885] })), K.xf(K.cyl(0.0024, -0.0325, 0.0027, { seg: 18 }), { r: [-90, 0, 0], p: [-0.0158, 0, 0.0885] })], M.receiver);
    p.add([K.box(0.0030, 0.0110, 0.0075, { p: [0.0152, -0.0130, 0.0880], bevel: 0.0010 }), K.box(0.0012, 0.0014, 0.0060, { p: [0.0170, -0.0112, 0.0880] }), K.box(0.0012, 0.0014, 0.0060, { p: [0.0170, -0.0145, 0.0880] })], M.steel);
  };
  if (kind === 'zenit') {
    hinge(); const y = -0.0135;
    p.add([K.tube(0.0142, 0.0110, 0.0960, 0.2650, { p: [0, y, 0], ch: 0.0010 }), K.lathe([[0.0955, 0.0112], [0.0955, 0.0165], [0.0975, 0.0172], [0.1060, 0.0172], [0.1085, 0.0148], [0.1085, 0.0112], [0.0955, 0.0112]], { p: [0, y, 0] }), K.box(0.0075, 0.0060, 0.1500, { p: [0, y - 0.0155, 0.1830], bevel: 0.0008 })], M.alu);
    p.add(K.ribs(6, 0.018, (d) => K.xf(K.cyl(0.0022, 0, 0.0006, { seg: 16, ch: 0.0002 }), { r: [90, 0, 0], p: [0, y - 0.0185, 0.178 + d] })), M.bore);
    const body = K.side([[0.1720, 0.0045, 0.004], [0.3080, 0.0045, 0.004], [0.3130, -0.1220, 0.006], [0.2960, -0.1240, 0.008], [0.2080, -0.0440, 0.014], [0.1720, -0.0350, 0.005]], 0.0350, { bevel: 0.0050, bseg: 4, holes: [[[0.2440, -0.0400, 0.006], [0.2930, -0.0400, 0.006], [0.2960, -0.0930, 0.007]]] });
    p.add(K.csg(body, [K.cyl(0.0147, 0.165, 0.300, { p: [0, y, 0], ch: 0 }), K.side(K.rect(0.165, -0.0345, 0.262, y, 0), 0.0085, { bevel: 0 })]), M.polymer);
    for (const s of [1, -1]) p.add([K.side(K.slotHole(0.2060, -0.0125, 0.042, 0.0115), 0.0016, { x: s * 0.0176, bevel: 0.0005 }), ...K.ribs(5, 0.0055, (d) => K.box(0.0012, 0.0075, 0.0018, { p: [s * 0.0186, -0.0125, 0.206 + d], bevel: 0.0004 }))], M.polymer);
    p.add([K.side([[0.186, -0.0330, 0.002], [0.222, -0.0420, 0.003], [0.220, -0.0470, 0.002], [0.186, -0.0400, 0.002]], 0.0100, { bevel: 0.0012 }), K.pin(0.0022, 0.0365, -0.0345, 0.1900)], M.steel);
    p.add(butt(0.3085, 0.3225, 0.0170, 0.0080, -0.1275, 0.040), M.rubber); return;
  }
  const wood = kind === 'wood', top = (z) => (wood ? -0.0010 : 0.0000) - 0.060 * (z - 0.095), bot = (z) => { const y0 = wood ? -0.0302 : -0.0312, k = Math.max(0, z - 0.112), b = 0.022; return y0 - 0.0058 * ss(0.095, 0.128, z) * (1 - ss(0.17, 0.30, z)) - 0.522 * (Math.sqrt(k * k + b * b) - b); }, hw = tab([[0.095, wood ? 0.0132 : 0.0138], [0.125, 0.0152], [0.18, 0.0168], [0.323, wood ? 0.0192 : 0.0186]]);
  const zA = wood ? 0.0785 : 0.0950, zB = wood ? 0.3200 : 0.3170, sh = (z) => (y) => (y + 0.07) * 0.045 * ss(0.24, 0.317, z);
  const g0 = 0.150, g1 = 0.288, rows = zs(zA, zB, 46, [zA + 0.001, g0, g0 + 0.001, g0 + 0.0025, g0 + 0.005, g1 - 0.005, g1 - 0.0025, g1 - 0.001, g1, zB - 0.001]);
  p.add(skin(rows.map((z) => {
    const yt = top(z), yb = bot(z), w = hw(z), f = z > g0 && z < g1 ? endFade(z, g0, g1, 0.0075) : 0, gy = lerp(-0.0215, -0.0560, (z - g0) / (g1 - g0)), e = z - zA < 0.0005 || zB - z < 0.0005 ? 0.0009 : 0;
    const gyc = z < g0 ? lerp((yt + yb) / 2, -0.0215, ss(zA, g0, z)) : gy; return ringZ(slab({ w: w - e, wb: w - e - 0.0006, yt: yt - e, yb: yb + e, rt: wood ? 0.013 : 0.010, rb: wood ? 0.013 : 0.0095, gy: gyc, gh: 0.0075 * f + 0.0008, gd: 0.0024 * Math.min(1, f * 1.6) + 1e-5 }), z, sh(z));
  }), { crease: 42 }), wood ? M.wood : polymer);
  if (wood) {
    p.add([K.side([[0.070, 0.0010, 0.001], [0.1180, -0.0008, 0.002], [0.1180, 0.0008, 0.0005], [0.070, 0.0028, 0.0005]], 0.0130, { bevel: 0.0005 }), ...[0.095, 0.110].map((z) => K.xf(K.screw(0.0036, 0, 0, 0, { hex: false }), { r: [0, 0, 90], p: [0, 0.0012 - (z - 0.095) * 0.045, z] }))], M.receiver);
    p.add(butt(0.3200, 0.3235, 0.0188, -0.0145, -0.1285, 0.045, false), M.receiver);
    p.add([[0.0, -0.027], [0.0, -0.116]].map(([x, y]) => K.xf(K.screw(0.0042, 0, 0, 0, { hex: false }), { r: [0, -90, 0], p: [x, y, 0.3232 + (y + 0.07) * 0.045] })), M.receiver); p.add(K.xf(K.lathe([[0, 0], [0, 0.0085], [0.0008, 0.0082], [0.0010, 0.0070], [0.0010, 0]], { seg: 32 }), { p: [0, -0.072, 0.3230] }), M.receiver);
  } else {
    hinge(); p.add(butt(0.3170, 0.3230, 0.0184, -0.0142, -0.1285, 0.045), M.polymer);
    p.add(K.ribs(2, 0.0065, (d) => [1, -1].map((s) => K.side(K.slotHole(0.1185, -0.0160 + d, 0.028, 0.0022), 0.0016, { x: s * 0.0148, bevel: 0.0005 }))), polymer);
  }
  const lx = wood ? -0.0002 : -0.0186; if (wood) { const y = bot(0.272), sl = (z) => y - 0.5 * (z - 0.272); p.add([K.pipe([[-0.0070, y - 0.0010, 0.272], [-0.0070, y - 0.0140, 0.278], [0, y - 0.0180, 0.280], [0.0070, y - 0.0140, 0.278], [0.0070, y - 0.0010, 0.272]], 0.0013, { seg: 40 }), K.side([[0.2590, sl(0.2590) + 0.002], [0.2590, sl(0.2590) - 0.0014, 0.0008], [0.2850, sl(0.2850) - 0.0014, 0.0008], [0.2850, sl(0.2850) + 0.002]], 0.0180)], M.receiver); }
  else p.add([K.box(0.0016, 0.0150, 0.0230, { p: [lx, -0.0290, 0.2700], bevel: 0.0006 }), K.pipe([[lx - 0.0008, -0.0290, 0.2620], [lx - 0.0070, -0.0300, 0.2605], [lx - 0.0085, -0.0305, 0.2700], [lx - 0.0070, -0.0300, 0.2795], [lx - 0.0008, -0.0290, 0.2780]], 0.0014, { seg: 40 })], M.steel);
}
function butt(z0, z1, w, yt, yb, k, ribbed = true) {
  const sh = (y) => (y + 0.07) * k, P = (e) => mirror(fil([[0, yt - e], [w - e, yt - e, 0.010, 0.3], [w - e, yb + e, 0.010, 0.3], [0, yb + e]], 7)), t = z1 - z0, g = [skin([[z0, 0.0004], [z0 + 0.0008, 0], [z1 - t * 0.3, 0], [z1 - t * 0.08, 0.0008], [z1, 0.0022]].map(([z, e]) => ringZ(P(e), z, sh)), { crease: 50 })];
  if (ribbed) for (let y = yb + 0.010; y < yt - 0.008; y += 0.0052) if (Math.abs(y - (yt + yb) / 2) > 0.013) g.push(K.box((w - 0.004) * 2, 0.0024, 0.0016, { p: [0, y, z1 + sh(y) + 0.0002], bevel: 0.0006 }));
  if (ribbed) g.push(K.xf(K.lathe([[0, 0], [0, 0.0098], [0.0008, 0.0098], [0.0012, 0.0090], [0.0012, 0.0080], [0.0006, 0.0074], [0.0006, 0]], { seg: 36 }), { p: [0, (yt + yb) / 2, z1 + sh((yt + yb) / 2) - 0.0002] }));
  return g;
}

/* ---------- magazines ---------- */
export const MAG = { std: { len: 0.2060, R: 0.41 }, ext: { len: 0.2860, R: 0.41 }, quad: { len: 0.2350, R: 0.62 } };
export function magazine(kind, p, M, { mat, cart }) {
  const { len, R } = MAG[kind], F = magFrame({ z0: -0.1060, y0: -0.0105, straight: 0.045, R }), quad = kind === 'quad';
  const fat = quad ? tab([[0.054, 0], [0.064, 0.08], [0.076, 0.40], [0.088, 0.78], [0.100, 1]]) : () => 0, U = 0.0315;
  const sec = (s) => { const k = fat(s), e = s > len - 0.0008 ? 0.0006 : 0, w = lerp(0.0124, 0.0232, k) - e, u = U + 0.0015 * k - e; return mirror(fil([[0, -u - 0.0004], [0.0060 + 0.006 * k, -u, 0.0012, 0.6], [w - 0.0004, -u + 0.0072, 0.004, 0.4], [w, 0, 0.004], [w, u - 0.0052, 0.0022, 0.6], [0.0072 + 0.004 * k, u - 0.0022, 0.0010], [0.0066 + 0.003 * k, u + 0.0016, 0.0008, 1], [0, u + 0.0018]], 4)); };
  p.add(magSweep(F, sec, 0.0035, len, 40, { crease: 34, extra: [len - 0.0008, 0.054, 0.059, 0.064, 0.070, 0.076, 0.082, 0.088, 0.094, 0.100] }), mat);
  const x = 0.0124, ribs = [];
  for (const s of [1, -1]) {
    if (quad) { for (const u of [-0.0165, -0.0055, 0.0055, 0.0165]) ribs.push(magRib(F, s, 0.0232, u, 0.0040, 0.0010, 0.104, len - 0.010)); for (const u of [-0.014, 0, 0.014]) ribs.push(magRib(F, s, x, u, 0.0030, 0.0008, 0.026, 0.056, 6)); }
    else {
      for (const u of [-0.0115, 0.0005, 0.0125]) ribs.push(magRib(F, s, x, u, 0.0046, 0.0009, 0.060, len - 0.012, kind === 'ext' ? 34 : 24));
      for (let i = 0; i < 3; i++) ribs.push(sideBar(F, s, x, 0.0365 + i * 0.0062, -0.0205, 0.0215));
    }
  }
  p.add(ribs, mat);
  const w = quad ? 0.0245 : 0.0136, u = U + (quad ? 0.0030 : 0.0018), fl = (e) => mirror(fil([[0, -u - 0.0006 + e], [w * 0.55, -u + e, 0.001, 1], [w - e, -u + 0.0072, 0.003, 1], [w - e, u - 0.0015, 0.003, 1], [0, u + 0.0010 - e]], 4));
  p.add(magSweep(F, (s) => fl(s < len - 0.0008 || s > len + 0.0042 ? 0.0007 : 0), len - 0.0012, len + 0.0050, 1, { extra: [len - 0.0005, len + 0.0040], crease: 40 }), mat);
  p.add(K.xf(K.cyl(0.0034, 0, 0.0008, { seg: 20, ch: 0.0003 }), { r: [90 - (len - 0.045) / R / D, 0, 0], p: F(len + 0.0046, 0.004, 0) }), M.steel);
  // locking lugs, feed lips, follower
  p.add([K.side([[-0.1408, -0.0265, 0.0006], [-0.1370, -0.0265], [-0.1370, -0.0355], [-0.1408, -0.0340, 0.0006]], 0.0100, { bevel: 0.0005 }), K.side([[-0.0745, -0.0285], [-0.0700, -0.0290, 0.0006], [-0.0702, -0.0335, 0.0006], [-0.0745, -0.0370]], 0.0085, { bevel: 0.0005 })], M.steel);
  const lip = K.front([[0.0124, -0.0205], [0.0124, -0.0092, 0.0035], [0.0082, -0.0050, 0.0030], [0.0038, -0.0040, 0.0006], [0.0036, -0.0052, 0.0004], [0.0074, -0.0062, 0.0024], [0.0108, -0.0100, 0.0025], [0.0108, -0.0205]], -0.1190, -0.0750, { bevel: 0.0003, seg: 5 });
  p.add([lip, K.mirrorX(lip), K.side([[-0.0772, -0.0205], [-0.0745, -0.0205], [-0.0745, -0.0085, 0.001], [-0.0772, -0.0085, 0.001]], 0.0236, { bevel: 0.0004 })], M.steel);
  p.add(K.side([[-0.1355, -0.0230], [-0.0765, -0.0230], [-0.0765, -0.0136, 0.001], [-0.1330, -0.0132, 0.002]], 0.0205, { bevel: 0.0006 }), M.polymerFine);
  return { F, len, bottom: F(len, 0, 0), rounds: [[0.0034, -0.0108], [-0.0034, -0.0158]].map(([rx, ry]) => ({ p: [rx, ry, -0.0785] })) };
}
function sideBar(F, sgn, x, s, u0, u1) { const h = 0.0008, w = 0.0016; return magSweep(F, (q) => { const e = Math.abs(q - s) > w * 0.5 ? 0.00002 : h, i = e < h ? 0 : 0.0006; return [[sgn * (x - 0.0008), u0], [sgn * (x + e), u0 + i, e < h ? 0 : 1], [sgn * (x + e), u1 - i, e < h ? 0 : 1], [sgn * (x - 0.0008), u1]]; }, s - w, s + w, 1, { extra: [s - w * 0.45, s + w * 0.45] }); }
