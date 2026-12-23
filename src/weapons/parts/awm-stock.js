import { D } from './awm-dims.js';
import { sculpt, relax, inset, curve, sm, bell, knurl, worn } from './awm-geo.js';
const W0 = 0.025, tone = '#cfcbb8';
const widthZ = curve([[-0.386, 0.0225], [-0.350, 0.0252], [-0.030, 0.0252], [0.010, 0.0222], [0.040, 0.0190], [0.100, 0.0182], [0.170, 0.0190], [0.310, 0.0208]]);
/** half width of the shells at (z, y) */
export function halfW(z, y) {
  let w = widthZ(z);
  if (z < 0) w -= 0.0034 * sm(-0.026, -0.060, y) * sm(-0.150, -0.185, z);
  w += 0.0030 * bell(z, 0.064, 0.030) * bell(y, -0.094, 0.034);
  return w;
}
/** outline as short segments: without them the big flats are filled with needle triangles that shade badly once bent */
const dense = (K, pts, step = 0.0140) => { const P = inset(pts, 0, 7), o = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }); return o; };
const shell = (K, pts, holes = []) => sculpt(relax(K.side(dense(K, pts), W0 * 2, { bevel: 0.0065, bseg: 3, holes: holes.map((h) => dense(K, h)) })), 0.0185, (v) => { v[0] *= halfW(v[2], v[1]) / W0; });

const FRONT = [[D.FORE_F, D.STOCK_TOP, 0.011], [D.FORE_F, -0.0400, 0.014], [-0.3600, D.FORE_BOT, 0.022], [-0.1850, -0.0610, 0.03], [-0.1590, D.WELL_BOT, 0.014], [-0.0330, D.WELL_BOT, 0.011], [-0.0330, -0.0290, 0.009], [0.0220, -0.0290, 0.013]];
const GRIP = [[0.0270, -0.0600, 0.03], [0.0470, -0.1380, 0.013], [0.0960, -0.1430, 0.014]];
const THUMB = { pts: [...FRONT, ...GRIP, [0.1160, -0.1290, 0.022], [0.2000, -0.1130, 0.05], [0.2700, -0.1240, 0.03], [D.BUTT + 0.006, -0.1330, 0.010], [D.BUTT + 0.006, -0.0260, 0.010], [0.1700, -0.0260, 0.012], [0.1560, D.COMB, 0.012], [0.0520, D.COMB, 0.016], [0.0400, D.STOCK_TOP, 0.012]], hole: [[0.0730, -0.0480, 0.016], [0.0890, -0.1130, 0.013], [0.1330, -0.1060, 0.022], [0.1660, -0.0790, 0.022], [0.1620, -0.0470, 0.016]] };
const FOLD_F = [...FRONT, ...GRIP, [0.1010, -0.1260, 0.013], [0.0850, -0.0760, 0.024], [0.1140, -0.0720, 0.011], [0.1140, D.COMB, 0.010], [0.0520, D.COMB, 0.016], [0.0400, D.STOCK_TOP, 0.012]];
const FOLD_R = [[0.1300, D.COMB, 0.010], [0.1300, -0.0720, 0.012], [0.1720, -0.0780, 0.03], [0.2300, -0.1180, 0.03], [0.2700, -0.1240, 0.03], [D.BUTT + 0.006, -0.1330, 0.010], [D.BUTT + 0.006, -0.0260, 0.010], [0.1700, -0.0260, 0.012], [0.1560, D.COMB, 0.012]];
const FOLD_HOLE = [[0.2020, -0.0500, 0.012], [0.2250, -0.0880, 0.014], [0.2450, -0.0920, 0.012], [0.2450, -0.0500, 0.012]];

/** Cuts the centre seam through a shell and returns [shell, metal core seen in the seam]. */
function split(K, g, pts, holes, cuts) {
  const seam = K.box(0.0008, 0.4, 1.2, { bevel: 0, p: [0, -0.05, 0] }), core = K.side(inset(pts, 0.0011), 0.0030, { bevel: 0, seg: 6, holes: holes.map((h) => inset(h, -0.0011)) });
  return [K.csg(g, [seam, ...cuts]), core];
}
const socket = (K, M, p, z, y, s, r = 0.0052) => { const x = halfW(z, y); p.add(K.screw(r - 0.0004, s * (x - 0.0024), y, z, { sideSign: s, h: 0.0016 }), M.steel); };
const sink = (K, z, y, s, r = 0.0052) => K.pin(r, 0.012, y, z, { x: s * (halfW(z, y) + 0.0036), ch: 0, seg: 28 });

export function buildStock({ K, M, O, part }) {
  const fold = O.stock === 'folding', p = part('stock'), b = fold ? part('butt', { pivot: [0.012, -0.045, 0.122] }) : p, f = D.FORE_F;
  const frontScrews = [[-0.346, -0.0150], [-0.1720, -0.0460], [-0.0250 - 0.0170, -0.0180], [0.0330, -0.0350]], rearScrews = fold ? [[0.1480, -0.0440], [0.2950, -0.0440], [0.2950, -0.1130]] : [[0.1900, -0.0440], [0.1240, -0.0300], [0.2950, -0.0440], [0.2950, -0.1130], [0.1900, -0.1000]];
  const both = (list) => list.flatMap(([z, y]) => [-1, 1].map((s) => [z, y, s])), r3 = D.REC_W / 2 + 0.0003;
  const inlet = [
    K.box(r3 * 2, 0.0400, D.REC_R - D.REC_F + 0.0030, { bevel: 0, p: [0, D.REC_BOT - 0.0003 + 0.0200, (D.REC_R + D.REC_F) / 2 + 0.0010] }),
    K.front([[-0.0185, 0.03], [0.0185, 0.03], [0.0185, -0.0015, 0.003], [0.0172, -0.0085, 0.006], [0.0085, -0.0185, 0.008], [-0.0085, -0.0185, 0.008], [-0.0172, -0.0085, 0.006], [-0.0185, -0.0015, 0.003]], f - 0.02, D.REC_F + 0.001, { bevel: 0, seg: 6 }),
    K.box(D.MAG.w + 0.0020, 0.09, D.MAG.z1 - D.MAG.z0 + 0.0024, { bevel: 0, p: [0, -0.050, (D.MAG.z0 + D.MAG.z1) / 2] }),
    K.box(0.0120, 0.040, 0.0480, { bevel: 0, p: [0, -0.030, -0.0060] }),
    K.front([[-0.0130, 0.02], [0.0130, 0.02], [0.0130, -0.004, 0.004], [0.0100, -0.0130, 0.006], [-0.0100, -0.0130, 0.006], [-0.0130, -0.004, 0.004]], D.REC_R - 0.002, 0.060, { bevel: 0, seg: 5 }),
    K.side([[0.0165, 0.02], [0.0165, -0.0260, 0.006], [0.0440, -0.0260, 0.010], [0.0500, 0.02]], 0.040, { x: 0.0260, bevel: 0 }),
  ];
  // long finger flutes in the fore-end, shallow panels in the butt
  const R = 0.0105, dip = 0.0026, f0 = -0.366, f1 = -0.196, cutter = [[f0, 0]], ramp = (z) => R - dip + dip * sm(0, 0.022, Math.min(z - f0, f1 - z)); for (let i = 0; i <= 26; i++) { const t = i / 26, z = f0 + (f1 - f0) * (t < 0.3 ? t * 0.5 : t > 0.7 ? 1 - (1 - t) * 0.5 : 0.15 + (t - 0.3) * 1.75); cutter.push([z, ramp(z)]); } cutter.push([f1, 0]);
  const flute = [-1, 1].map((q) => K.lathe(cutter, { seg: 40, p: [q * (halfW(-0.27, -0.0315) + R - dip), -0.0315, 0] }));
  worn(flute); inlet.push(...flute);
  const panel = (z0, z1, y0, y1) => [-1, 1].map((q) => K.side([[z0, y0, 0.008], [z1, y0, 0.008], [z1, y1, 0.008], [z0, y1, 0.008]], 0.010, { x: q * (halfW((z0 + z1) / 2, (y0 + y1) / 2) - 0.0018 + 0.005), bevel: 0.0011, bseg: 3 }));
  const cheekCut = [[0.2060, -0.0260], [0.2810, -0.0260]].map(([z]) => K.cyl(0.0056, -0.050, 0.0, { ch: 0, seg: 28, p: [0, 0, z], r: [90, 0, 0] })), slotCut = (z0, z1) => [-1, 1].map((s) => K.side(K.rect(z0, -0.0400, z1, -0.0345, 0.0027), 0.0060, { x: s * (halfW((z0 + z1) / 2, -0.037) + 0.0008), bevel: 0 }));
  const tail = [K.box(0.08, 0.3, 0.05, { bevel: 0, p: [0, -0.06, D.BUTT + 0.025] }), K.cyl(0.0090, 0.060, 0.1500, { ch: 0, seg: 32, r: [90, 0, 0], p: [0, 0, 0.2560] }), ...cheekCut, ...slotCut(0.2260, 0.2620), ...(fold ? [] : panel(0.2260, 0.2800, -0.0900, -0.0540))];
  worn([inlet, tail]);
  if (!fold) {
    const [g, core] = split(K, shell(K, THUMB.pts, [THUMB.hole]), THUMB.pts, [THUMB.hole], [...inlet, ...tail, ...both([...frontScrews, ...rearScrews]).map((q) => sink(K, ...q))]);
    p.add(g, M.furniture); p.add(K.csg(core, [...inlet, ...tail]), M.alu);
  } else {
    const [g, core] = split(K, shell(K, FOLD_F), FOLD_F, [], [...inlet, K.box(0.08, 0.2, 0.06, { bevel: 0, p: [0, -0.045 + 0.0, 0.1080 + 0.03] }), ...both(frontScrews).map((q) => sink(K, ...q))]); p.add(g, M.furniture); p.add(K.csg(core, [...inlet, K.box(0.08, 0.2, 0.06, { bevel: 0, p: [0, -0.045, 0.1380] })]), M.alu);
    const [h, hc] = split(K, shell(K, FOLD_R, [FOLD_HOLE]), FOLD_R, [FOLD_HOLE], [...tail, K.box(0.08, 0.2, 0.05, { bevel: 0, p: [0, -0.045, 0.1360 - 0.025] }), ...both(rearScrews).map((q) => sink(K, ...q))]); b.add(h, M.furniture); b.add(K.csg(hc, [...tail, K.box(0.08, 0.2, 0.05, { bevel: 0, p: [0, -0.045, 0.1110] })]), M.alu);
    // hinge: two milled blocks with interleaved knuckles on the left, lock button on the right
    const blk = (z0, z1) => worn(K.csg(K.side([[z0, -0.0180, 0.002], [z1, -0.0180, 0.002], [z1, -0.0690, 0.003], [z0, -0.0690, 0.003]], 0.0390, { bevel: 0.0012, bseg: 2 }), [-1, 1].map((s) => K.side(K.rect(z0 + 0.002, -0.0560, z1 - 0.002, -0.0310, 0.002), 0.003, { x: s * 0.0195, bevel: 0 }))), 0.3);
    p.add(blk(0.1072, 0.1217), M.alu); b.add(blk(0.1223, 0.1368), M.alu);
    [[-0.0190, -0.0262], [-0.0355, -0.0427], [-0.0520, -0.0592]].forEach(([y1, y0]) => p.add(K.tube(0.0062, 0.0030, y0, y1, { seg: 32, r: [-90, 0, 0], p: [-0.0200, 0, 0.1220] }), M.alu)); [[-0.0268, -0.0349], [-0.0433, -0.0514], [-0.0598, -0.0680]].forEach(([y1, y0]) => b.add(K.tube(0.0062, 0.0030, y0, y1, { seg: 32, r: [-90, 0, 0], p: [-0.0200, 0, 0.1220] }), M.alu));
    p.add(K.cyl(0.0031, -0.0690, -0.0180, { seg: 24, r: [-90, 0, 0], p: [-0.0200, 0, 0.1220] }), M.steel);
    p.add(K.pin(0.0062, 0.0040, -0.0435, 0.1145, { x: 0.0195, ch: 0.0008, seg: 32 }), M.steel); p.add(K.pin(0.0040, 0.0030, -0.0435, 0.1145, { x: 0.0215, ch: 0.0008, seg: 24 }), M.steel);
    for (const y of [-0.0240, -0.0630]) for (const s of [-1, 1]) { p.add(K.screw(0.0026, s * 0.0193, y, 0.1145, { sideSign: s, h: 0.0009 }), M.steel); b.add(K.screw(0.0026, s * 0.0193, y, 0.1298, { sideSign: s, h: 0.0009 }), M.alu); }
  }
  for (const q of both(frontScrews)) socket(K, M, p, ...q); for (const q of both(rearScrews)) socket(K, fold ? { steel: M.alu } : M, b, ...q);
  // chassis metal: magazine well liner, trigger guard, bipod spigot
  p.add(K.csg(K.box(D.MAG.w + 0.0060, 0.0085, D.MAG.z1 - D.MAG.z0 + 0.0064, { bevel: 0.0012, p: [0, D.WELL_BOT + 0.0022, (D.MAG.z0 + D.MAG.z1) / 2] }), [K.box(D.MAG.w + 0.0010, 0.03, D.MAG.z1 - D.MAG.z0 + 0.0014, { bevel: 0, p: [0, D.WELL_BOT, (D.MAG.z0 + D.MAG.z1) / 2] })]), M.alu);
  p.add(worn(K.side([[-0.0445, -0.0630], [-0.0360, -0.0640, 0.003], [-0.0270, -0.0722, 0.012], [0.0200, -0.0735, 0.010], [0.0340, -0.0690], [0.0370, -0.0800], [0.0200, -0.0776, 0.012], [-0.0310, -0.0764, 0.013], [-0.0400, -0.0690, 0.003], [-0.0445, -0.0690]], 0.0140, { bevel: 0.0011, bseg: 3, seg: 14 }), 0.35), M.alu);
  p.add(K.box(0.0112, 0.0024, 0.0470, { p: [0, -0.0284, -0.0060], bevel: 0.0003 }), M.alu);
  const uz = -0.3280, uy = D.FORE_BOT - 0.0062;
  p.add(K.rail(0.0555, { h: 0.0080, z: uz }), M.alu, { r: [0, 0, 180], p: [0, uy, 0] });
  for (const z of [uz - 0.0228, uz + 0.0072 + 0.0101]) p.add(K.cyl(0.0021, -0.0012, 0.0012, { seg: 18, r: [90, 0, 0], p: [0, uy + 0.0036, z] }), M.steel);
  p.add(K.lathe([[f + 0.004, 0], [f - 0.0010, 0.0100], [f - 0.0020, 0.0100], [f - 0.0020, 0.0072], [f - 0.0165, 0.0070], [f - 0.0172, 0.0062], [f - 0.0172, 0.0036], [f - 0.0140, 0.0034], [f - 0.0140, 0]].map(([z, r]) => [z, r]), { seg: 36, p: [0, -0.0310, 0] }), M.steel);
  // laser rail on the right of the fore-end
  const tz = -0.2900, tx = halfW(tz, -0.0315) + 0.0076; p.add(K.rail(0.0555, { h: 0.0118, z: tz }), M.alu, { r: [0, 0, -90], p: [tx, -0.0315, 0] });
  // flush sling cups
  for (const [z, y, q] of [[-0.2380, -0.0315, p], fold ? [0.2790, -0.0790, b] : [0.2100, -0.0720, b]]) { const x = -halfW(z, y) + (q === p && z < 0 ? 0.0026 : 0); q.add(K.tube(0.0076, 0.0046, -0.0012, 0.0016, { ch: 0.0006, seg: 32, r: [0, -90, 0], p: [x, y, z] }), fold && q === b ? M.alu : M.steel); q.add(K.cyl(0.0048, -0.0014, 0.0008, { seg: 24, ch: 0, r: [0, -90, 0], p: [x, y, z] }), M.bore); }
  // cheek piece on two posts
  const [c0, c1, ct] = D.CHEEK, c = part('cheek', { pivot: [0, -0.02, 0.244] });
  c.add(sculpt(relax(K.side(dense(K, [[c0, ct - 0.0050, 0.009], [c0 + 0.004, ct - 0.0180, 0.008], [c1 - 0.002, ct - 0.0180, 0.008], [c1, ct - 0.0030, 0.009], [c1 - 0.03, ct, 0.02], [c0 + 0.02, ct, 0.02]]), 0.0400, { bevel: 0.0062, bseg: 4 })), 0.0160, (v) => { const t = sm(ct - 0.020, ct, v[1]); v[0] *= 1 - 0.20 * t; }), M.furniture);
  for (const z of [0.2060, 0.2810]) { c.add(K.cyl(0.0050, -0.046, ct - 0.0150, { seg: 32, r: [-90, 0, 0], p: [0, 0, z] }), M.steel); c.add(K.tube(0.0078, 0.0052, -0.0270, -0.0245, { seg: 32, ch: 0.0006, r: [-90, 0, 0], p: [0, 0, z] }), M.steel); for (let i = 0; i < 3; i++) c.add(K.tube(0.00512, 0.0045, -0.0232 + i * 0.002, -0.0229 + i * 0.002, { seg: 24, ch: 0, r: [-90, 0, 0], p: [0, 0, z] }), M.steel); }
  const kx = halfW(0.244, -0.0373); c.add(K.xf(knurl(0.0066, 0, 0.0062, 26, 0.0006), { r: [0, 90, 0], p: [kx - 0.0010, -0.0373, 0.2440] }), M.steel); c.add(K.xf(K.screw(0.0040, 0, 0, 0, { h: 0.0010 }), { p: [kx + 0.0052, -0.0373, 0.2440] }), M.steel); c.add(K.screw(0.0042, -(kx - 0.0008), -0.0373, 0.2440, { sideSign: -1, h: 0.0014 }), M.steel);
  // butt spacers and recoil pad
  const e = D.BUTT, prof = (x, y0, y1, r) => [[-x, y0, r], [x, y0, r], [x, y1, r], [-x, y1, r]], pad = part('pad');
  pad.add(K.front(prof(0.0196, -0.1300, -0.0275, 0.013), e + 0.0002, e + 0.0040, { bevel: 0.0004 }), M.rubber);
  for (let i = 0; i < 2; i++) pad.add(K.front(prof(0.0202, -0.1312, -0.0265, 0.013), e + 0.0044 + i * 0.0074, e + 0.0114 + i * 0.0074, { bevel: 0.0006 }), M.rubber);
  const rz = e + 0.0192, P = D.PAD, padG = K.side([[rz, -0.0255, 0.002], [P - 0.0050, -0.0245, 0.008], [P - 0.0015, -0.0500, 0.03], [P - 0.0030, -0.0850, 0.04], [P + 0.0010, -0.1270, 0.012], [P - 0.0060, -0.1345, 0.008], [rz, -0.1322, 0.002]], 0.0430, { bevel: 0.0060, bseg: 4, seg: 8 });
  pad.add(K.csg(padG, [...Array.from({ length: 9 }, (_, i) => K.box(0.0300, 0.0022, 0.0040, { bevel: 0, p: [0, -0.0420 - i * 0.0095, P - 0.0008] })), ...[-1, 1].map((s) => K.side(K.rect(rz + 0.0045, -0.1200, rz + 0.0068, -0.0380, 0.0011), 0.004, { x: s * 0.0215, bevel: 0 }))]), M.rubber);
  // rear spike
  const sp = part('spike', { pivot: [0, -0.110, 0.256] }), up = (g) => K.xf(g, { r: [90, 0, 0], p: [0, 0, 0.2560] });
  sp.add(up(K.lathe([[0.060, 0], [0.060, 0.0084], [0.1262, 0.0084], [0.1262, 0.0108], [0.1290, 0.0108], [0.1300, 0.0098], [0.1300, 0.0050]], { seg: 40 })), M.steel);
  sp.add(up(knurl(0.0116, 0.1304, 0.1380, 34, 0.0008)), M.steel);
  const thr = [[0.1375, 0.0052]]; for (let z = 0.1385; z < 0.1560; z += 0.0015) thr.push([z, 0.0052], [z + 0.0006, 0.0058], [z + 0.0008, 0.0058]); thr.push([0.1570, 0.0050], [0.1580, 0.0050]);
  sp.add(up(K.lathe(thr, { seg: 28 })), M.steel); sp.add(up(K.lathe([[0.1575, 0.0045], [0.1580, 0.0090], [0.1592, 0.0098], [0.1640, 0.0098], [0.1672, 0.0070], [0.1680, 0]], { seg: 36 })), M.rubber);
  if (fold) for (const q of [c, pad, sp]) q.attach = b;
  // magazine catch ahead of the trigger guard
  const mr = part('magRelease', { pivot: [0, -0.0560, -0.0410] });
  mr.add(K.side([[-0.0440, -0.0480, 0.001], [-0.0392, -0.0480, 0.001], [-0.0385, -0.0640, 0.002], [-0.0350, -0.0700, 0.001], [-0.0385, -0.0735, 0.0015], [-0.0440, -0.0660, 0.002]], 0.0190, { bevel: 0.0008, bseg: 2 }), M.steel);
  for (let i = 0; i < 3; i++) mr.add(K.box(0.0150, 0.0007, 0.0010, { bevel: 0.0002, p: [0, -0.0678 - i * 0.0016, -0.0366 - i * 0.0009], r: [40, 0, 0] }), M.steel);
  p.mesh(K.marking('AW · .338', { h: 0.0050, color: tone, opacity: 0.45 }), { p: [-halfW(-0.098, -0.044) - 0.00015, -0.0440, -0.0980], r: [0, -90, 0] });
  if (!fold) p.mesh(K.marking('L115A1\nRACK 07', { h: 0.0062, color: tone, opacity: 0.5 }), { p: [-halfW(0.252, -0.072) + 0.0018 - 0.0002, -0.0720, 0.2520], r: [0, -90, 0] });
  return { under: [0, uy, uz], tac: [tx, -0.0315, tz] };
}
