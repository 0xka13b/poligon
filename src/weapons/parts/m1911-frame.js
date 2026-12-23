import * as THREE from 'three';
import { D, gp, ungp, gripXf } from './m1911-dims.js';
import { ringLoft, pad, skin, planeNormals, keepFinish, clean, soften, slotScrew } from './m1911-geo.js';
const W = D.FRAME_W / 2, T = D.FRAME_TOP;
const L = (u, v, r) => [...gp(u, v), ...(r ? [r] : [])];
/** outside of a rounded lower edge: a cutter that runs out where the radius goes to zero */
function edgeCutter(k, rows) { return ringLoft(rows.map(([z, yb, r, ry]) => { const P = [[W + 0.003, yb - 0.003], [W + 0.003, yb + ry]]; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; P.push([W + 0.00004 - r * (1 - Math.cos(a)), yb + ry * (1 - Math.sin(a)) - 0.00004]); } P.push([W - r, yb - 0.003]); return P.map(([x, y]) => [k * x, y, z]); })); }
/** front edge of the frame below the trigger slot, top to bottom: front face, S-shaped shoulder behind the guard, front strap */
const STRAP = new THREE.CatmullRomCurve3([[0.0072, -0.0320], [0.0078, -0.0390], [0.0084, -0.0435], [0.0106, -0.0474], [0.0142, -0.0503], [0.0170, -0.0538], gp(0, 0.0125), gp(0, 0.030), gp(0, D.GRIP_LEN), gp(0, 0.095)].map(([z, y]) => new THREE.Vector3(z, y, 0)), false, 'centripetal').getSpacedPoints(64);
function strapCutter(k) {
  let run = 0; const rings = STRAP.map((p, i) => {
    const a = STRAP[Math.max(0, i - 1)], b = STRAP[Math.min(STRAP.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y), nz = -(b.y - a.y) / l, ny = (b.x - a.x) / l; if (i) run += p.distanceTo(STRAP[i - 1]);
    const e = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); }, r = 0.0001 + 0.0044 * e(run / 0.007) + 0.0041 * e((run - 0.013) / 0.016), P = [[W + 0.003, -0.002], [W + 0.003, r]];
    for (let q = 0; q <= 14; q++) { const c = q / 14 * Math.PI / 2; P.push([W + 0.00004 - r * (1 - Math.cos(c)), r * (1 - Math.sin(c)) - 0.00004]); } P.push([W - r, -0.002]);
    return P.map(([x, u]) => [k * x, p.y + ny * u, p.x + nz * u]);
  }); return ringLoft(rings, { crease: 40 });
}
export function buildFrame({ K, M, O, part, marks }) {
  const f = part('body'), rail = O.tactical !== 'none', len = D.GRIP_LEN;
  const outline = [
    [D.FRAME_F, T], [0.0536, T, 0.0012], [0.0580, -0.0172, 0.007], [0.0664, -0.0181, 0.0010], [0.0668, -0.0197, 0.001], [0.0600, -0.0235, 0.004], L(43.5e-3, -0.004, 0.006), L(0.0432, 0.020), L(0.0432, len, 0.002), L(0, len, 0.002), ...STRAP.filter((p) => ungp(p.x, p.y)[1] < len - 0.003).reverse().map((p) => [p.x, p.y]), [0.0062, -0.0262, 0.0040], [-0.0340, D.DUST_BOT, 0.0015], [D.FRAME_F, D.DUST_BOT, 0.0006],
  ];
  let g = K.side(outline, D.FRAME_W, { bevel: 0.00055, seg: 8, crease: 30 });
  const cut = [];
  for (const k of [1, -1]) {
    cut.push(edgeCutter(k, [[-0.110, D.DUST_BOT, 0.0098, 0.0098], [-0.0480, D.DUST_BOT, 0.0098, 0.0098], [-0.0420, D.DUST_BOT, 0.0085, 0.0080], [-0.0360, D.DUST_BOT, 0.0050, 0.0040], [-0.0310, D.DUST_BOT, 0.0018, 0.0012], [-0.0285, D.DUST_BOT, 0.0001, 0.0001]]));
    cut.push(strapCutter(k)); // half-round front strap, faded in behind the trigger
    cut.push(K.lathe([[-0.0100, 0], [-0.0085, 0.0045], [-0.004, 0.0078], [0, 0.0090], [0.004, 0.0078], [0.0085, 0.0045], [0.0100, 0]], { seg: 32, r: [0, 90, 0], p: [k * (W + 0.0068), -0.0365, 0.0085] })); // A1 clearance scallops behind the trigger
  }
  for (const k of [1, -1]) { const P = [[k * (W + 0.002), 0.0585], [k * (W + 0.002), 0.0700], [k * (W - 0.0052), 0.0700]]; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; P.push([k * (W + 0.00004 - 0.0052 * (1 - Math.sin(a))), 0.0598 + 0.0072 * Math.cos(a)]); } cut.push(K.top(k > 0 ? P : P.reverse(), -0.0260, -0.0115, { bevel: 0 })); } // rounded tang corners
  cut.push(
    K.xf(K.box(0.0143, 0.0354, 0.140, { bevel: 0, p: [0, 0.0201, 0.030] }), gripXf), // magazine well
    K.box(0.0074, 0.0190, 0.0200, { bevel: 0, p: [0, -0.0355, 0.0080] }), // trigger slot
    K.box(0.0180, 0.0070, 0.0520, { bevel: 0, p: [0, -0.0140, -0.0400] }), K.cyl(0.0084, -0.1100, -0.0370, { ch: 0, seg: 40, p: [0, D.TUNNEL_Y, 0] }), K.box(0.0168, 0.006, 0.0730, { bevel: 0, p: [0, -0.0130, -0.0735] }), K.box(0.0090, 0.0100, 0.0230, { bevel: 0, p: [0, -0.0175, -0.0260] }),
    K.box(0.0090, 0.0260, 0.0190, { bevel: 0, p: [0, -0.0110, 0.0490] }), // hammer slot
    K.box(0.0060, 0.0300, 0.0090, { bevel: 0, p: [0, -0.0110, 0.0360] }),
    K.xf(K.box(0.0168, 0.0100, 0.0560, { bevel: 0, p: [0, 0.0447, 0.0475] }), gripXf), // seat of the mainspring housing
  );
  g = keepFinish(planeNormals(K.csg(g, clean(cut))), (x, y, z) => y > D.FRAME_TOP - 0.0008 && z < 0.0525); f.add(g, M.receiver);
  for (const k of [1, -1]) f.add(K.box(0.0020, 0.0032, 0.0620, { bevel: 0.0003, p: [k * 0.0079, -0.0096, 0.0180] }), M.receiver); // slide rails
  for (const k of [1, -1]) f.add(K.box(0.0011, 0.0040, 0.0620, { bevel: 0.0002, p: [k * 0.0074, -0.0120, 0.0180] }), M.receiver);
  for (const k of [1, -1]) f.add(K.box(0.0042, 0.0062, 0.0050, { bevel: 0.0004, p: [k * 0.0067, -0.0103, 0.0485] }), M.receiver);
  f.add(K.side([[-0.0082, -0.0150], [-0.0082, -0.0118, 0.001], [0.0010, -0.0190], [0.0010, -0.0230]], 0.0112, { bevel: 0.0003 }), M.steel); // feed ramp
  // trigger guard, a rounded bow narrower than the frame
  f.add(soften(K.side([[-0.0400, -0.0230], [-0.0392, -0.0262, 0.003], [-0.0312, -0.0300, 0.012], [-0.0278, -0.0499, 0.020], [0.0135, -0.0499, 0.003], [0.0195, -0.0480], [0.0150, -0.0420], [0.0075, -0.0462, 0.006], [-0.0232, -0.0464, 0.018], [-0.0270, -0.0262, 0.0040], [-0.0200, -0.0262], [-0.0200, -0.0230]], 0.0128, { bevel: 0.0017, bseg: 4, seg: 14, crease: 60 }), 0.45), M.receiver);
  // plunger tube
  const px = -W - 0.0012, py = -0.0166; f.add([K.lathe([[-0.0006, 0], [-0.0006, 0.0010], [0.0004, 0.0022], [0.0016, 0.0024], [0.0208, 0.0024], [0.0222, 0.0018], [0.0226, 0]], { seg: 24, p: [px, py, 0] }), K.box(0.0026, 0.0036, 0.0160, { bevel: 0.0008, p: [-W - 0.0002, py - 0.0006, 0.0110] }), K.cyl(0.0010, -0.0016, 0.0240, { ch: 0.0003, seg: 14, p: [px, py, 0] })], M.blued);
  // pins
  const P = (r, [y, z], o = {}) => K.pin(r, D.FRAME_W + (o.h ?? 0.0008), y, z, { ch: 0.0003, ...o });
  f.add([P(0.0024, D.HAMMER), P(0.0015, D.SEAR), P(0.0014, [gp(0.0405, 0.0675)[1], gp(0.0405, 0.0675)[0]], { h: 0.0005 })], M.steel);
  for (const k of [1, -1]) for (const v of [-0.0115, 0.0635]) { const q = gp(0.0222, v); f.add(K.tube(0.0031, 0.0019, 0, 0.0016, { ch: 0.0002, seg: 24, r: [0, 90 * k, 0], p: [k * (W - 0.0002), q[1], q[0]] }), M.steel); } // stock-screw bushings, seen when the panels come off
  if (rail) { // accessory rail cut under the dust cover
    f.add(K.front([[-0.0100, -0.0175], [0.0100, -0.0175], [0.0100, -0.0262, 0.001], [0.0076, D.RAIL + 0.0052], [-0.0076, D.RAIL + 0.0052], [-0.0100, -0.0262, 0.001]], -0.0975, -0.0425, { bevel: 0.0006, holes: [{ c: [0, D.TUNNEL_Y], r: 0.0001 }] }), M.receiver);
    f.add(K.rail(0.0540, { z: 0.0700 }), M.receiver, { r: [180, 0, 0], p: [0, D.RAIL, 0] });
  }
  for (const k of [1, -1]) marks.add(f, k > 0 ? 'UNITED STATES PROPERTY' : '', [k * (W + 0.00003), -0.0172, k > 0 ? -0.0690 : 0], [0, k * 90, 0], 0.0022);
  marks.add(f, 'No 1 247 911', [W + 0.00003, -0.0172, -0.0140], [0, 90, 0], 0.0026); marks.add(f, 'M 1911 A1  U.S. ARMY', [W + 0.00003, -0.0208, -0.0690], [0, 90, 0], 0.0022); marks.add(f, 'P', [-W - 0.00003, -0.0296, 0.0095], [0, -90, 0], 0.0030, { weight: 700 });
  buildHousing({ K, M, part }); buildControls({ K, M, O, part });
}
const HV0 = 0.0225, HV1 = 0.0737, arch = (v) => { const t = Math.min(1, Math.max(0, (v - HV0) / (HV1 - HV0))); return 0.0472 + 0.0040 * Math.sin(Math.PI * t ** 1.35) + 0.0006 * t; };
function buildHousing({ K, M, part }) {
  const h = part('housing'), back = Array.from({ length: 22 }, (_, i) => { const v = HV0 + (HV1 - HV0) * i / 21; return [v, arch(v)]; });
  // side profile authored as [v, u] rows, rounded across the back
  const rows = back.map(([v, u]) => { const R = [], w = 0.0082; R.push([-w, 0.0402], [w, 0.0402]); for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI, c = Math.cos(a), s = Math.sin(a); R.push([Math.sign(c) * Math.abs(c) ** 0.72 * w, u - 0.0050 + s ** 0.72 * 0.0050]); } return R.map(([x, q]) => [x, q, v]); });
  h.add(ringLoft(rows, { crease: 32 }), M.blued, gripXf);
  const map = (a, v, q) => { const k = Math.min(1, Math.abs(a) / 0.0082) ** (1 / 0.72), s = Math.sqrt(Math.max(0, 1 - k * k)); const p = gp(arch(v) - 0.0050 + s ** 0.72 * 0.0050 + (q === 'floor' ? -0.0006 : q + 0.00034), v); return [a, p[1], p[0]]; };
  const edge = (a, v) => Math.min(0.0062 - Math.abs(a), v - HV0 - 0.0035, HV1 - 0.0060 - v);
  h.add(skin({ map, box: [-0.0063, HV0 + 0.003, 0.0063, HV1 - 0.005], step: 0.0010, inside: edge, field: (a, v) => edge(a, v) - 0.0006, pitch: 0.00115, angle: 32, depth: 0.00034 }), M.blued);
  h.add(K.lathe([[0.0130, 0], [0.0130, 0.0016], [0.0215, 0.0016], [0.0215, 0.0030], [0.0240, 0.0030], [0.0240, 0]], { seg: 20 }), M.blued, { r: gripXf.r, p: [0, gp(0.0435, 0)[1], gp(0.0435, 0)[0]] }); // mainspring cap and strut
  const q = (u, v, x) => { const p = gp(u, v); return [x, p[1], p[0]]; }; // lanyard loop
  h.add(K.pipe([q(0.0445, 0.0715, -0.0052), q(0.0445, 0.0760, -0.0053), q(0.0444, 0.0795, -0.0046), q(0.0443, 0.0818, -0.0024), q(0.0443, 0.0824, 0), q(0.0443, 0.0818, 0.0024), q(0.0444, 0.0795, 0.0046), q(0.0445, 0.0760, 0.0053), q(0.0445, 0.0715, 0.0052)], 0.00125, { seg: 44, rad: 12 }), M.blued);
  const s = part('gripSafety', { pivot: [0, ...D.SAFETY] }), sec = (z, y, w, inn, out, a, n = 2.8) => ({ p: [0, y, z], w, h: inn + out, hb: out, a, n });
  s.add(K.loft([sec(0.0802, -0.0172, 0.0070, 0.0009, 0.0009, 0, 2.2), sec(0.0790, -0.0174, 0.0118, 0.0014, 0.0016, -4), sec(0.0745, -0.0186, 0.0152, 0.0020, 0.0025, -12), sec(0.0690, -0.0206, 0.0166, 0.0024, 0.0034, -24), sec(0.0640, -0.0244, 0.0167, 0.0034, 0.0042, -48), sec(0.0610, -0.0300, 0.0166, 0.0050, 0.0040, -76), sec(...gp(0.0445, 0.0010), 0.0165, 0.0050, 0.0036, -94), sec(...gp(0.0445, 0.0120), 0.0164, 0.0050, 0.0038, -106), sec(...gp(0.0447, 0.0190), 0.0162, 0.0050, 0.0034, -106.5), sec(...gp(0.0447, 0.0220), 0.0156, 0.0050, 0.0024, -106.5)], { seg: 40, sub: 6, crease: 50 }), M.blued);
}
function buildControls({ K, M, O, part }) {
  const x0 = -W, st = part('slideStop', { pivot: [0, ...D.STOP] });
  st.add(K.side([[-0.0362, -0.0172, 0.003], [-0.0335, -0.0136, 0.003], [-0.0160, -0.0133, 0.0008], [-0.0145, -0.0129, 0.0004], [-0.0085, -0.0129, 0.0006], [-0.0078, -0.0136, 0.001], [-0.0016, -0.0140, 0.0014], [-0.0012, -0.0186, 0.0016], [-0.0075, -0.0194, 0.002], [-0.0150, -0.0182, 0.006], [-0.0240, -0.0190, 0.008], [-0.0300, -0.0222, 0.004], [-0.0350, -0.0212, 0.003]], 0.0024, { bevel: 0.0005, bseg: 2, x: x0 - 0.0013 }), M.blued);
  st.add(K.side([[-0.0092, -0.0137, 0.0012], [-0.0014, -0.0137, 0.0012], [-0.0012, -0.0188, 0.0014], [-0.0088, -0.0190, 0.0014]], 0.0050, { bevel: 0.0006, bseg: 2, x: x0 - 0.0028 }), M.blued); st.add(pad(-0.0086, -0.0184, -0.0018, -0.0142, x0 - 0.0054, -1), M.blued);
  st.add([K.pin(0.0025, 0.0218, ...D.STOP, { x: 0.0002, ch: 0.0006 }), K.pin(0.0030, 0.0008, ...D.STOP, { x: x0 - 0.0026 })], M.blued);
  st.add(K.box(0.0030, 0.0022, 0.0050, { bevel: 0.0004, p: [-0.0104, -0.0134, -0.0118] }), M.blued);
  const sf = part('selector', { pivot: [0, ...D.SAFETY] });
  sf.add(K.side([[0.0555, -0.0232, 0.003], [0.0530, -0.0186, 0.004], [0.0480, -0.0150, 0.003], [0.0395, -0.0134, 0.002], [0.0330, -0.0142, 0.003], [0.0310, -0.0176, 0.0025], [0.0370, -0.0188, 0.003], [0.0440, -0.0206, 0.004], [0.0495, -0.0262, 0.004], [0.0545, -0.0262, 0.003]], 0.0022, { bevel: 0.0005, bseg: 2, x: x0 - 0.0012 }), M.blued);
  sf.add(K.side([[0.0368, -0.0138, 0.0012], [0.0265, -0.0145, 0.0018], [0.0252, -0.0166, 0.0016], [0.0268, -0.0186, 0.0016], [0.0362, -0.0188, 0.0012]], 0.0054, { bevel: 0.0007, bseg: 2, x: x0 - 0.0028 }), M.blued); sf.add(pad(0.0272, -0.0181, 0.0352, -0.0149, x0 - 0.0056, -1, { angle: 0.01 + 45 }), M.blued);
  sf.add([K.pin(0.0021, 0.0214, ...D.SAFETY, { x: 0.0002, ch: 0.0005 }), K.pin(0.0031, 0.0010, ...D.SAFETY, { x: x0 - 0.0023, ch: 0.0004 })], M.blued);
  const mr = part('magRelease'), my = -0.0350, mz = 0.0122;
  mr.add(K.lathe([[0, 0], [0, 0.0034], [0.0004, 0.0039], [0.0036, 0.0039], [0.0044, 0.0044], [0.0060, 0.0044]].map(([a, b]) => [a, b]), { seg: 36, r: [0, 90, 0], p: [x0 - 0.0034, my, mz] }), M.blued);
  mr.add(skin({ map: (a, b, h) => [x0 - 0.0035 - (h === 'floor' ? -0.0004 : h), my + b, mz + a], box: [-0.0036, -0.0036, 0.0036, 0.0036], step: 0.0006, inside: (a, b) => 0.0034 - Math.hypot(a, b), field: (a, b) => 0.0031 - Math.hypot(a, b), pitch: 0.0009, angle: 45, depth: 0.0003, wear: 0.35 }), M.blued);
  mr.add(slotScrew(0.0034, 0.0012, { turn: 24 }), M.blued, { r: [0, 90, 0], p: [W - 0.0018, my, mz] });
  const tr = part('trigger'), face = [[-0.0002, -0.0268, 0.001], [0.0012, -0.0330, 0.006], [0.0004, -0.0390, 0.006], [-0.0026, -0.0438, 0.0012], [-0.0008, -0.0448, 0.001], [0.0080, -0.0436, 0.001], [0.0125, -0.0434], [0.0125, -0.0272]];
  tr.add(K.side(face, 0.0066, { bevel: 0.0007, bseg: 3, seg: 10 }), M.blued);
  for (const k of [1, -1]) tr.add(K.box(0.0007, 0.0062, 0.0440, { bevel: 0.0002, p: [k * 0.0077, -0.0385, 0.0335] }), M.blued); tr.add([K.box(0.0158, 0.0062, 0.0008, { bevel: 0.0002, p: [0, -0.0385, 0.0552] }), K.box(0.0158, 0.0062, 0.0008, { bevel: 0.0002, p: [0, -0.0385, 0.0119] })], M.blued); // stirrup round the magazine
  for (let i = 0; i < 9; i++) tr.add(K.box(0.0048, 0.0004, 0.0009, { bevel: 0.0001, p: [0, -0.0318 - i * 0.00092, 0.0007 - Math.abs(i - 2) * 0.00011] }), M.blued);
  const hm = part('hammer', { pivot: [0, ...D.HAMMER] });
  hm.add(K.side([[0.0533, -0.0068, 0.0010], [0.0533, 0.0036, 0.0022], [0.0556, 0.0066, 0.0030], [0.0592, 0.0062, 0.004], [0.0598, 0.0024, 0.005], [0.0590, -0.0040, 0.006], [0.0572, -0.0108, 0.008], [0.0528, -0.0178, 0.006], [0.0490, -0.0232, 0.005], [0.0420, -0.0232, 0.005], [0.0400, -0.0168, 0.004], [0.0440, -0.0116, 0.004], [0.0505, -0.0104, 0.004]], 0.0080, { bevel: 0.0008, bseg: 3, seg: 14, crease: 40 }), M.blued);
  // spur: flares out of the head into a short, wide, upswept pad
  const SP = [[0.0552, 0.0024, 0.0078, 0.0070, 0], [0.0580, 0.0038, 0.0080, 0.0056, -16], [0.0604, 0.0052, 0.0092, 0.0038, -30], [0.0628, 0.0069, 0.0106, 0.0026, -36], [0.0650, 0.0086, 0.0108, 0.0019, -38], [0.0659, 0.0093, 0.0100, 0.0012, -38]];
  hm.add(K.loft(SP.map(([z, y, w, h, a]) => ({ p: [0, y, z], w, h, n: 5, a })), { seg: 48, sub: 6, crease: 42 }), M.blued);
  for (let i = 0; i < 8; i++) { const t = i / 7; hm.add(K.box(0.0088, 0.0004, 0.00042, { bevel: 0.00012, r: [-37, 0, 0], p: [0, 0.00755 + t * 0.0022, 0.0608 + t * 0.0030] }), M.blued); }
}
