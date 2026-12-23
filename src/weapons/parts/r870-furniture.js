import { D } from './r870-dims.js';
import { sweep, span, skin, checker, curve, loftHalf } from './r870-geo.js';
const DEG = Math.PI / 180;

/** Forend cross-section: round belly about the tube, flanks up to the lips, channel that clears the barrel. mod(a) = radial offset, a as on a circle */
function cradle(rx, ry, lip, mod = null, n = 2.3) {
  const y = D.TUBE_Y, P = [], ch = 0.0131, top = 0.95, xl = rx * 0.885, q = 2 / n, H = lip - y, up = (u) => rx - (rx - xl) * u ** 2.6;
  for (let i = 0; i <= 60; i++) {
    const a = top - (Math.PI + 2 * top) * i / 60; const c = Math.cos(a), s = Math.sin(a), d = mod?.(a) ?? 0;
    if (s > 0) { const u = Math.max(0, Math.min(1, a / top)); P.push([up(u) + d, y + u * H]); } else P.push([Math.sign(c) * Math.abs(c) ** q * (rx + d), y - Math.abs(s) ** q * (ry + d)]);
    if (a < -Math.PI) { const u = (-Math.PI - a) / top, p = P[P.length - 1]; p[0] = -(up(u) + d); p[1] = y + u * H; }
  }
  const cx = Math.sqrt(ch * ch - lip * lip), b0 = Math.atan2(lip, -cx), b1 = Math.atan2(lip, cx);
  for (let i = 0; i <= 10; i++) { const t = b0 + (b1 - b0) * i / 10; P.push([Math.cos(t) * ch, Math.sin(t) * ch]); }
  return P;
}
export function buildForend({ K, M, O, part }) {
  const p = part('forend', { pivot: [0, D.TUBE_Y, -0.35] }), [z0, z1] = D.FOREND, y = D.TUBE_Y, bore = K.cyl(D.TUBE_R + 0.0006, z0 - 0.02, z1 + 0.02, { ch: 0, seg: 40, p: [0, y, 0] });
  for (const s of [-1, 1]) { // twin action bars
    p.add(K.side([[z1 - 0.012, -0.0140], [-0.0990, -0.0140], [-0.0970, -0.0155], [-0.0970, -0.0225], [-0.0990, -0.0235], [z1 - 0.012, -0.0235]], 0.0019, { x: s * 0.0132, bevel: 0.0003, holes: s < 0 ? [K.rect(-0.1580, -0.0238 + 0.0030, -0.1500, -0.0180)] : [] }), M.steel);
  }
  p.add(K.tube(0.0150, D.TUBE_R + 0.0004, z1 - 0.004, z1 + 0.0045, { ch: 0.0006, seg: 40, p: [0, y, 0] }), M.steel); // forend tube nut
  let grip = 0.0205;
  if (O.stock === 'wood' || (O.stock === 'poly' && O.finish === 'classic')) {
    const e = curve([[z0, 0.0172, 0.0168], [z0 + 0.006, 0.0192, 0.0190], [z0 + 0.030, 0.0212, 0.0213], [z0 + 0.090, 0.0217, 0.0222], [z1 - 0.030, 0.0208, 0.0210], [z1 - 0.004, 0.0184, 0.0183], [z1, 0.0174, 0.0172]]);
    const fade = (z) => { const t = Math.min(1, Math.max(0, Math.min(z - z0 - 0.017, z1 - 0.017 - z) / 0.007)); return t * t * (3 - 2 * t); };
    const ring = (z) => { const [rx, ry] = e(z), k = fade(z); return cradle(rx, ry, -0.0060, (a) => { const w = Math.min(1, Math.max(0, (0.55 - a) / 0.1)) * Math.min(1, Math.max(0, (a + Math.PI + 0.55) / 0.1)), c = Math.cos(a * 22); return -0.0011 * k * w * Math.max(0, c) ** 0.7; }); }; // long flutes
    p.add(K.csg(sweep(ring, [...span(z0, z0 + 0.032, 16), ...span(z0 + 0.040, z1 - 0.040, 8), ...span(z1 - 0.032, z1, 16)], { chamfer: 0.0008, crease: 34 }), bore), O.stock === 'wood' ? M.wood : M.furniture);
  } else if (O.stock === 'mag') {
    const e = curve([[z0, 0.0236, 0.0262], [z0 + 0.006, 0.0244, 0.0274], [z0 + 0.018, 0.0226, 0.0240], [z0 + 0.034, 0.0214, 0.0224], [z1 - 0.050, 0.0212, 0.0224], [z1 - 0.022, 0.0214, 0.0236], [z1 - 0.006, 0.0222, 0.0256], [z1, 0.0214, 0.0246]]);
    let g = K.csg(sweep((z) => { const [rx, ry] = e(z); return cradle(rx, ry, -0.0045, null, 3.4); }, span(z0, z1, 44), { chamfer: 0.0010, crease: 36 }), bore); const cuts = [];
    for (const s of [-1, 1]) for (const z of [-0.388, -0.348]) cuts.push(K.side(K.slotHole(z, y + 0.0015, 0.0320, 0.0070), 0.0060, { x: s * 0.0225, bevel: 0 }));
    for (const z of [-0.388, -0.348]) cuts.push(K.top(K.slotHole(0, z, 0.0070, 0.0320).map(([a, b]) => [a, b, 0.0034]), y - 0.0270, y - 0.0195, { bevel: 0 }));
    p.add(K.csg(g, cuts), M.furniture);
    const flank = { half(z, v) { const [rx, ry] = e(z), q = v - y; return q > 0 ? rx * (1 - 0.115 * (q / (-0.0045 - y)) ** 2.6) : rx * Math.max(0, 1 - (-q / ry) ** 3.4) ** (1 / 3.4); } }, za = z0 + 0.026, zb = z1 - 0.020; // moulded grip panels above and below the slots
    for (const [b, t] of [[0.0072, 0.0150], [-0.0140, -0.0046]]) p.add(checker(flank, [[za, y + t], [(za + zb) / 2, y + t], [zb, y + t], [zb, y + b], [(za + zb) / 2, y + b], [za, y + b]], { pitch: 0.0021, h: 0.0005 }), M.furniture);
    grip = 0.0215;
  } else { // corncob
    const e = curve([[z0, 0.0176, 0.0178], [z0 + 0.005, 0.0194, 0.0196], [z0 + 0.012, 0.0197, 0.0200], [z1 - 0.012, 0.0197, 0.0200], [z1 - 0.004, 0.0190, 0.0190], [z1, 0.0178, 0.0178]]);
    p.add(K.csg(sweep((z) => { const [rx, ry] = e(z); return cradle(rx - 0.0004, ry - 0.0004, -0.0060); }, [...span(z0, z0 + 0.013, 7), ...span(z1 - 0.013, z1, 7)], { chamfer: 0.0008, crease: 36 }), bore), M.furniture);
    const n = 14, a = z0 + 0.0150, b = z1 - 0.0150, pitch = (b - a) / n, notch = (a) => { const k = Math.abs(((a / DEG + 720) % 24) - 12) / 12; const e = a > -Math.PI / 2 ? a0(a) : a0(-Math.PI - a); return -0.0014 * Math.min(1, Math.max(0, (k - 0.80) / 0.10)) * (1 - e) - 0.0026 * e; }, a0 = (a) => { const u = Math.min(1, Math.max(0, (a - 0.62) / 0.22)); return u * u * (3 - 2 * u); }; // the lugs die out below the lip
    for (let i = 0; i < n; i++) { const c = a + (i + 0.5) * pitch, w = pitch * 0.70; p.add(K.csg(sweep((z) => { const k = Math.abs(z - c) / (w / 2), r = 0.0212 - 0.0011 * Math.max(0, (k - 0.55) / 0.45); return cradle(r, r + 0.0002, -0.0064, notch); }, [c - w / 2, c - w * 0.28, c + w * 0.28, c + w / 2], { chamfer: 0, crease: 28 }), bore), M.furniture); }
  }
  return { grip };
}

const pad = (K, M, p, z0, z1, top, bot, w, n, mat, { step = 0, vents = true } = {}) => { // recoil pad: two lips and a waist
  const s = skin([[z0, top, bot, w, n], [z0 + (z1 - z0) * 0.6, top + step, bot - step * 0.5, w + 0.0004, n], [z1, top - 0.0008 + step, bot + 0.0010, w - 0.0016, n]], { n: 6, seg: 40, chamfer: 0.0018, inset: (z) => { const u = (z - z0) / (z1 - z0); return u > 0.24 && u < 0.40 ? 0.0010 : u > 0.56 && u < 0.70 ? 0.0008 : 0; }, zs: [0.235, 0.24, 0.40, 0.405, 0.555, 0.56, 0.70, 0.705].map((u) => z0 + (z1 - z0) * u) });
  let g = s.geo; if (vents) g = K.csg(g, [0.24, 0.41, 0.59, 0.76].map((u) => K.side(K.slotHole(z0 + (z1 - z0) * 0.48, top + (bot - top) * u, (z1 - z0) * 0.30, (top - bot) * 0.10).map(([a, b, r]) => [a, b, 0.0024]), 0.08, { bevel: 0 }))); p.add(g, mat);
};
const stud = (K, M, p, y, z, tilt) => { p.add(K.xf(K.merge([K.cyl(0.0040, 0, 0.0016, { seg: 20 }), K.cyl(0.0022, 0, 0.0090, { seg: 16 }), K.xf(K.tube(0.0042, 0.0020, -0.0014, 0.0014, { seg: 22, ch: 0.0004 }), { r: [0, 90, 0], p: [0, 0, 0.0100] })]), { r: [90 + tilt, 0, 0], p: [0, y, z] }), M.rubber); };

export function buildStock({ K, M, O, part }) {
  const p = part('stock', { pivot: [0, -0.024, D.REAR] }), z0 = D.REAR + 0.0002; let grip = { p: [0, -0.0530, 0.0700], r: [-50, 0, 0], radius: 0.0195 };
  // wrist, comb nose, capped pistol grip, straight toe line
  const field = [[z0, 0.0004, -0.0442, 0.0306, 2.9], [0.034, -0.0038, -0.0456, 0.0310, 2.8], [0.050, -0.0120, -0.0524, 0.0312, 2.5], [0.066, -0.0204, -0.0640, 0.0316, 2.35], [0.080, -0.0252, -0.0774, 0.0324, 2.25], [0.090, -0.0268, -0.0850, 0.0332, 2.25], [0.0955, -0.0270, -0.0878, 0.0338, 2.3], [0.102, -0.0267, -0.0889, 0.0342, 2.35], [0.1105, -0.0256, -0.0890, 0.0348, 2.4], [0.1160, -0.0244, -0.0876, 0.0350, 2.4], [0.1210, -0.0230, -0.0850, 0.0352, 2.35], [0.128, -0.0212, -0.0826, 0.0354, 2.3], [0.136, -0.0198, -0.0824, 0.0358, 2.3], [0.146, -0.0196, -0.0856, 0.0364, 2.3], [0.200, -0.0258, -0.1070, 0.0382, 2.35], [0.270, -0.0345, -0.1370, 0.0402, 2.45], [0.334, -0.0428, -0.1640, 0.0412, 2.6]];
  if (O.stock === 'wood') {
    const S = skin(field.map(([z, t, b, w, n], i) => [z, t, b, w + (i > 1 ? 0.0010 : 0), n]), { n: 64, seg: 48, crease: 45 }); p.add(S.geo, M.wood);
    p.add(checker(S, [[0.046, -0.0225], [0.064, -0.0285], [0.088, -0.0350], [0.108, -0.0450], [0.114, -0.0640], [0.109, -0.0820], [0.096, -0.0800], [0.076, -0.0620], [0.052, -0.0450]], { pitch: 0.0014, h: 0.00036 }), M.wood);
    p.add(skin([[0.3340, -0.0428, -0.1640, 0.0422, 2.6], [0.3362, -0.0430, -0.1645, 0.0422, 2.6]], { n: 2, seg: 56 }).geo, M.paintWhite); pad(K, M, p, 0.3362, 0.3560, -0.0432, -0.1652, 0.0418, 2.6, M.rubber); stud(K, M, p, -0.1440, 0.2920, 24);
  } else if (O.stock === 'poly') {
    const S = skin(field, { n: 50, seg: 48, crease: 45, inset: (z) => (z > 0.3270 && z < 0.3290 ? 0.0006 : 0), zs: [0.3268, 0.3270, 0.3290, 0.3292] }); p.add(S.geo, M.furniture);
    p.add(checker(S, [[0.046, -0.0225], [0.064, -0.0285], [0.088, -0.0350], [0.108, -0.0450], [0.114, -0.0640], [0.109, -0.0820], [0.096, -0.0800], [0.076, -0.0620], [0.052, -0.0450]], { pitch: 0.0021, h: 0.00048 }), M.furniture);
    for (const s of [-1, 1]) p.add(K.xf(K.lathe([[0, 0], [0, 0.0068], [0.0005, 0.0072], [0.0009, 0.0068], [0.0009, 0.0052], [0.0004, 0.0048], [0.0004, 0]], { seg: 32 }), { r: [0, 90 * s, 0], p: [s * (S.half(0.262, -0.0850) - 0.0003), -0.0850, 0.2620] }), M.furniture); // moulded roundel
    pad(K, M, p, 0.3340, 0.3560, -0.0430, -0.1648, 0.0414, 2.6, M.rubber); stud(K, M, p, -0.1440, 0.2920, 24);
  } else if (O.stock === 'mag') {
    const S = skin([[z0, 0.0004, -0.0444, 0.0314, 3.2], [0.036, -0.0044, -0.0470, 0.0322, 3.2], [0.047, -0.0110, -0.0560, 0.0328, 2.9], [0.056, -0.0146, -0.0740, 0.0334, 2.7], [0.066, -0.0180, -0.0960, 0.0340, 2.6], [0.075, -0.0204, -0.1100, 0.0346, 2.6], [0.086, -0.0222, -0.1165, 0.0350, 2.6], [0.098, -0.0226, -0.1168, 0.0352, 2.6], [0.107, -0.0218, -0.1120, 0.0354, 2.7], [0.114, -0.0202, -0.1000, 0.0356, 2.9], [0.121, -0.0180, -0.0880, 0.0360, 3.1], [0.130, -0.0158, -0.0812, 0.0366, 3.3], [0.142, -0.0146, -0.0800, 0.0372, 3.4], [0.200, -0.0146, -0.1010, 0.0388, 3.6], [0.290, -0.0152, -0.1360, 0.0400, 3.8], [0.316, -0.0154, -0.1460, 0.0400, 3.8]], { n: 66, seg: 48, crease: 42, inset: (z) => (z > 0.2990 && z < 0.3008 ? 0.0009 : 0), zs: [0.2988, 0.2990, 0.3008, 0.3010] });
    const cuts = [K.side(K.slotHole(0.2720, -0.1040, 0.0300, 0.0074), 0.08, { bevel: 0 }), ...[1, -1].map((s) => K.side([[0.140, -0.0520, 0.006], [0.250, -0.0520, 0.008], [0.250, -0.0780, 0.008], [0.200, -0.0780, 0.010], [0.150, -0.0660, 0.006]], 0.0060, { bevel: 0.0012, x: s * 0.0212 }))];
    p.add(K.csg(S.geo, cuts), M.furniture); // cheek riser seam, relief panels, sling slot
    p.add(checker(S, [[0.058, -0.0330], [0.078, -0.0340], [0.104, -0.0460], [0.108, -0.0860], [0.100, -0.1060], [0.084, -0.1080], [0.072, -0.0960], [0.062, -0.0720]], { pitch: 0.0023, h: 0.0005 }), M.furniture);
    for (const s of [-1, 1]) for (const q of [[0.268, -0.0300], [0.160, -0.0300]]) p.add(K.screw(0.0034, s * (S.half(q[0], q[1]) - 0.0004), q[1], q[0], { sideSign: s, h: 0.0009 }), M.rubber);
    p.add(skin([[0.3162, -0.0156, -0.1461, 0.0394, 3.8], [0.3280, -0.0158, -0.1500, 0.0396, 3.8]], { n: 8, seg: 60 }).geo, M.furniture); pad(K, M, p, 0.3282, 0.3500, -0.0150, -0.1510, 0.0402, 3.8, M.rubber, { vents: false });
    grip = { p: [0, -0.0690, 0.0790], r: [-26, 0, 0], radius: 0.0200 };
  } else { // bird's-head pistol grip with finger grooves
    const S = [{ p: [0, -0.0220, z0], w: 0.0308, h: 0.0442, a: 0, n: 2.9 }, { p: [0, -0.0250, 0.0360], w: 0.0312, h: 0.0425, a: 10, n: 2.8 }, { p: [0, -0.0330, 0.0500], w: 0.0312, h: 0.0410, a: 33, n: 2.6 }, { p: [0, -0.0460, 0.0610], w: 0.0310, h: 0.0405, a: 54, n: 2.5 }, { p: [0, -0.0620, 0.0690], w: 0.0312, h: 0.0385, a: 63, n: 2.4 }, { p: [0, -0.0720, 0.0735], w: 0.0322, h: 0.0420, hb: 0.0222, a: 65, n: 2.4 }, { p: [0, -0.0820, 0.0780], w: 0.0322, h: 0.0405, hb: 0.0200, a: 66, n: 2.4 }, { p: [0, -0.0920, 0.0823], w: 0.0332, h: 0.0436, hb: 0.0224, a: 67, n: 2.4 }, { p: [0, -0.1020, 0.0866], w: 0.0332, h: 0.0422, hb: 0.0204, a: 67, n: 2.4 }, { p: [0, -0.1120, 0.0908], w: 0.0342, h: 0.0456, hb: 0.0226, a: 68, n: 2.4 }, { p: [0, -0.1220, 0.0950], w: 0.0344, h: 0.0476, hb: 0.0232, a: 68, n: 2.5 }, { p: [0, -0.1275, 0.0973], w: 0.0322, h: 0.0450, hb: 0.0218, a: 68, n: 2.5 }, { p: [0, -0.1292, 0.0980], w: 0.0280, h: 0.0400, hb: 0.0195, a: 68, n: 2.5 }];
    p.add(K.loft(S, { seg: 44, sub: 5 }), M.furniture);
    p.add(checker(loftHalf(S), [[0.0640, -0.0560], [0.0800, -0.0640], [0.0920, -0.0900], [0.1020, -0.1130], [0.0940, -0.1190], [0.0860, -0.1140], [0.0760, -0.0900], [0.0640, -0.0660]], { pitch: 0.0017, h: 0.00045 }), M.furniture);
    p.add(K.xf(K.lathe([[0, 0], [0, 0.0060], [0.0014, 0.0060], [0.0018, 0.0054], [0.0018, 0.0030], [0.0006, 0.0028], [0.0006, 0]], { seg: 28 }), { r: [112, 0, 0], p: [0, -0.1288, 0.0986] }), M.steel);
    grip = { p: [0, -0.0800, 0.0770], r: [-24, 0, 0], radius: 0.0195 };
  }
  return grip;
}

/** Six-shell carrier on the left flank, brass down */
export function buildSaddle({ K, M, part, live }) {
  const p = part('saddle'), n = 6, zi = (i) => D.SLOT0 + i * D.SLOT_PITCH, a = zi(0) - 0.0135, b = zi(n - 1) + 0.0135, W = D.HALF;
  p.add(K.side([[a, -0.0360, 0.002], [b, -0.0360, 0.002], [b, 0.0010, 0.002], [a, 0.0010, 0.002]], 0.0018, { x: -(W + 0.0010), bevel: 0.0004 }), M.alu);
  const x0 = -(W + 0.0018), x1 = -0.0372, za = a + 0.0008, zb = b - 0.0008; // C-clips: jaws reach past the middle of each shell
  p.add(K.csg(K.top([[x0, za, 0.0010], [x1, za, 0.0060], [x1, zb, 0.0060], [x0, zb, 0.0010]], -0.0365, -0.0105, { bevel: 0.0011, bseg: 1 }), [
    ...Array.from({ length: n }, (_, i) => K.cyl(0.01042, -0.04, 0.04, { ch: 0, seg: 26, r: [90, 0, 0], p: [D.SLOT_X, -0.018, zi(i)] })),
    ...Array.from({ length: n }, (_, i) => K.box(0.0060, 0.0400, 0.0186, { bevel: 0, p: [x1, -0.0195, zi(i)] })), // mouths
    K.box(0.0120, 0.0016, 0.3, { bevel: 0.0004, p: [x1, -0.0175, (a + b) / 2] }), K.box(0.0120, 0.0016, 0.3, { bevel: 0.0004, p: [x1, -0.0295, (a + b) / 2] }), // grip lines
  ]), M.polymer);
  for (const z of [-0.0660, 0.0100]) if (z < b) p.add(K.screw(0.0036, -(W + 0.0018), -0.0343, z, { sideSign: -1, h: 0.0016 }), M.alu);
  p.add(K.screw(0.0024, -(W + 0.0018), -0.0040, a + 0.0045, { sideSign: -1, h: 0.0010 }), M.alu); p.add(K.screw(0.0024, -(W + 0.0018), -0.0040, b - 0.0045, { sideSign: -1, h: 0.0010 }), M.alu);
  const s = part('saddleShells'), at = (i) => ({ r: [90, 0, 0], p: [D.SLOT_X, D.SLOT_Y, zi(i)] });
  for (let i = 0; i < n; i++) { s.add(live.brass, M.brass, at(i)); s.add(live.hull, M.hull, at(i)); s.add(live.primer, M.brass, at(i)); }
  return { n, z: zi };
}
