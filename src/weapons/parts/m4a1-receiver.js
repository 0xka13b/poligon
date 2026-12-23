import { D, half, arc, soft, lugZ } from './m4a1-dims.js';
const { DECK, RAIL, FACE, REAR } = D;

/** points of a quadratic curve that passes through m halfway */
const bow = (a, m, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t, c = [0, 1].map((k) => 2 * m[k] - (a[k] + b[k]) / 2); return [0, 1].map((k) => u * u * a[k] + 2 * u * t * c[k] + t * t * b[k]); });
export function buildUpper({ K, M, part, marks }) {
  const u = part('upper');
  const r = 0.0153, inner = 0.01285, chX = 0.0068, chY = Math.sqrt(inner ** 2 - chX ** 2), a0 = Math.asin(chY / inner) * 180 / Math.PI;
  const outer = half([[0.0119, DECK], [0.0124, -0.0112], ...arc(0, 0, r, -35, 41, 14), [0.0107, 0.0116], [0.0101, 0.0133], [0.0097, 0.0153], [0.0095, 0.0176], [0.0095, 0.0224, 0.0012], [0.0079, 0.0253]]);
  const hole = [...arc(0, 0, inner, a0, -180 - a0, 40), [-chX, 0.0233], [chX, 0.0233]];
  const shell = K.front(outer, FACE + 0.003, REAR, { bevel: 0.0007, holes: [hole] });
  const [z0, z1, y0, y1] = D.PORT;
  const cut = [
    K.side(K.rect(z0, y0, z1, y1, 0.0028), 0.026, { x: 0.0215, bevel: 0 }),
    K.side(K.rect(-0.1005, -0.03, 0.046, -0.0052), 0.0212, { bevel: 0 }),
    // relief step around the port that the closed dust cover sits in
    K.side(K.rect(z0 - 0.0035, y0 - 0.0006, z1 + 0.003, y1 + 0.0021, 0.003), 0.004, { x: 0.01695, bevel: 0 }),
  ];
  u.add(K.csg(shell, cut), M.receiver);
  for (const [a, b, m] of [[64, 206, M.bore], [206, 236, M.steel]]) u.add(K.front([...arc(0, 0, 0.01290, a, b, 24), ...arc(0, 0, 0.01265, b, a, 24)], -0.1005, REAR - 0.004, { bevel: 0 }), m); // far wall behind the port: dark, with the rubbed track of the carrier low down
  // front collar and threaded nose
  u.add(K.tube(0.0166, inner, FACE, FACE + 0.0085, { ch: 0.0009, seg: 56 }), M.receiver);
  u.add(K.rail(REAR - 0.0135 - FACE, { z: (FACE + REAR - 0.0135) / 2 }), M.receiver, { p: [0, RAIL, 0] });
  // rail end stop, gas tube tunnel, forged side ribs
  u.add(K.front(half([[0.0088, 0.0138], [0.0092, 0.0225, 0.001], [0.0079, 0.0252]]), FACE + 0.0002, FACE + 0.0036, { bevel: 0.0008, holes: [{ c: [0, D.GAS_Y], r: 0.0031 }] }), M.receiver);
  u.add(K.cyl(0.0036, FACE + 0.0024, FACE + 0.003, { ch: 0, p: [0, D.GAS_Y, 0] }), M.steel);
  // pivot and takedown lugs
  u.add(K.side([[-0.1205, -0.0125], [-0.1175, -0.0225, 0.003], [-0.1135, -0.0285, 0.005], [-0.1065, -0.0285, 0.005], [-0.1025, -0.0205, 0.002], [-0.1005, -0.0125]], 0.0125, { holes: [{ c: D.PIVOT, r: 0.0032 }] }), M.receiver);
  u.add(K.side([[0.0435, -0.0125], [0.0455, -0.0272, 0.004], [0.0585, -0.0272, 0.005], [0.0605, -0.0125]], 0.0125, { holes: [{ c: D.TAKEDOWN, r: 0.0032 }] }), M.receiver);
  // brass deflector: steep front face, long rear taper
  u.add(soft(K.loft([[-0.0438, 0.0146, 0.0100, 0.0030], [-0.0418, 0.0186, 0.0128, 0.0032], [-0.0385, 0.0213, 0.0142, 0.0034], [-0.0345, 0.0212, 0.0146, 0.0034], [-0.0270, 0.0180, 0.0140, 0.0030], [-0.0180, 0.0146, 0.0110, 0.0024]].map(([z, x, h, y]) => ({ p: [(x + 0.004) / 2, y, z], w: x - 0.004, h, n: 4 })), { seg: 40, sub: 5, crease: 40 }), 0.5), M.receiver);
  // forward assist
  const yaw = -25, fa = { p: [0.0166, 0.0052, 0.0215], r: [0, -yaw, 0] };
  u.add(K.lathe([[-0.0195, 0], [-0.0195, 0.0052], [-0.0135, 0.0082], [-0.009, 0.0091], [0.0125, 0.0091], [0.0137, 0.0082], [0.0137, 0.0066], [0.0105, 0.0066], [0.0105, 0]], { seg: 44 }), M.receiver, fa);
  u.add(soft(K.side([[-0.0065, -0.0035, 0.003], [0.031, -0.0035, 0.004], [0.031, 0.0128, 0.005], [-0.0065, 0.0118, 0.004]], 0.0085, { x: 0.0130, bevel: 0.0030, bseg: 4 }), 0.3), M.receiver);
  const btn = K.lathe([[0.009, 0], [0.009, 0.0042], [0.0145, 0.0042], [0.0149, 0.0061], [0.0192, 0.0061], [0.0202, 0.0054], [0.0205, 0.004], [0.0206, 0]], { seg: 40 });
  u.add([btn, ...K.ribs(7, 0.00145, (o) => K.box(2 * Math.sqrt(0.0051 ** 2 - o * o), 0.00065, 0.0007, { bevel: 0.0002, p: [0, o, 0.0207] }))], M.steel, fa);
  u.add(K.pin(0.0011, 0.004, 0.0005, 0.024, { x: 0.0225 }), M.steel);
  // dust cover hinge rod with its lugs and torsion spring
  u.add(K.cyl(0.00105, z0 - 0.0075, z1 + 0.0065, { ch: 0.0002, seg: 14, p: [0.0148, -0.0102, 0] }), M.steel);
  for (const z of [z0 - 0.0045, z1 + 0.0038]) u.add(K.front([[0.011, -0.0125], [0.0152, -0.0125, 0.001], [0.0168, -0.0102, 0.0012], [0.0158, -0.0072, 0.001], [0.011, -0.0065]], z - 0.0021, z + 0.0021, { bevel: 0.0005 }), M.receiver);
  u.add(K.spring(0.0016, 0.00028, z0 + 0.024, z0 + 0.036, 9), M.steel, { p: [0.0148, -0.0102, 0] });
  // T-slot numbers every second lug
  for (let i = 0; i < 9; i++) marks.add(u, `T${i * 2 + 1}`, [0.0, RAIL + 0.00012, lugZ(REAR - 0.0135 - FACE, (FACE + REAR - 0.0135) / 2, 17 - i * 2)], [-90, 0, 0], 0.0021);
  return u;
}

export function buildLower({ K, M, part, marks }) {
  const l = part('lower'), add0 = l.add.bind(l); l.add = (g, mat, t) => add0(soft(g, 0.6), mat, t); const [mz0, mz1] = D.MAG_Z, hw = 0.0113, mw = 0.0143;
  const well = K.box(0.0236, 0.09, mz1 - mz0 + 0.0008, { bevel: 0, p: [0, -0.052, (mz0 + mz1) / 2] });
  const pocket = K.side([[-0.0305, 0], [0.0475, 0], [0.0475, -0.030], [0.036, -0.0412], [-0.0305, -0.0412]], 0.0174, { bevel: 0 });
  const slot = K.box(0.0076, 0.02, 0.0215, { bevel: 0, p: [0, -0.045, 0.0035] });
  const lugs = K.box(0.0128, 0.021, 0.0245, { bevel: 0, p: [0, -0.0195, -0.1115] });
  const ej = 0.0315;
  // magazine well with the front ears round the pivot pin
  const magwell = K.side([[-0.0335, DECK], [-0.1135, DECK, 0.002], [-0.1172, -0.0192, 0.004], [-0.1165, -0.0262, 0.004], [-0.1062, -0.0352, 0.008], [-0.1043, -0.046, 0.01], [-0.1043, -0.0718, 0.0015], [-0.0358, -0.0718, 0.0015], [-0.0358, -0.05, 0.004], [-0.0335, -0.0445, 0.003]], mw * 2, { bevel: 0.0014, bseg: 2 });
  const flare = K.side([[-0.1052, -0.0665, 0.002], [-0.0352, -0.0665, 0.002], [-0.0344, -0.0735, 0.002], [-0.1062, -0.0735, 0.002]], 0.0302, { bevel: 0.0011, bseg: 2 });
  const fcg = K.side([[-0.0385, DECK], [0.0655, DECK], [0.0655, -0.0172], [0.0605, -0.0232, 0.006], [0.0515, -0.0335, 0.009], [0.0415, -0.0455, 0.006], [-0.0385, -0.0455]], hw * 2, { bevel: 0.0012, bseg: 2 });
  const pinCut = [K.pin(0.0033, 0.05, D.PIVOT[1], D.PIVOT[0]), K.pin(0.0033, 0.05, D.TAKEDOWN[1], D.TAKEDOWN[0])];
  l.add([K.csg(magwell, K.merge([well, ...pinCut.slice(0, 1)])), K.csg(flare, well), K.csg(fcg, [K.merge([pocket, pinCut[1]]), slot])], M.receiver);
  l.add(K.box(0.0128, 0.018, 0.0008, { bevel: 0, p: [0, -0.024, -0.1002] }), M.receiver);
  // internal bevel inside the well: a sloped lip
  l.add(K.csg(K.side(K.rect(-0.1047, -0.0738, -0.0355, -0.0728), 0.0292, { bevel: 0.0004 }), well), M.receiver);
  // serrations on the front of the magazine well
  l.add(K.ribs(9, 0.0026, (o) => K.box(0.019, 0.0011, 0.0016, { bevel: 0.0004, p: [0, -0.0585 + o, -0.1043] })), M.receiver);
  // raised shield on the port side, reinforcement ribs on the starboard side
  l.add(K.side([[-0.0995, -0.0395, 0.002], [-0.058, -0.0395, 0.002], [-0.0555, -0.0435, 0.002], [-0.0555, -0.0635, 0.003], [-0.0995, -0.0635, 0.003]], 0.0014, { x: -mw - 0.0001, bevel: 0.0005, bseg: 2 }), M.receiver);
  l.add(K.side([[-0.0995, -0.0395, 0.002], [-0.058, -0.0395, 0.002], [-0.0525, -0.0475, 0.003], [-0.0525, -0.0635, 0.003], [-0.0995, -0.0635, 0.003]], 0.0010, { x: mw, bevel: 0.0004, bseg: 2 }), M.receiver);
  // fence round the magazine release (starboard)
  l.add(K.side([[-0.0475, -0.0238, 0.003], [-0.0232, -0.0238, 0.004], [-0.0215, -0.0315, 0.004], [-0.0245, -0.0435, 0.005], [-0.0475, -0.0435, 0.003]], 0.0052, { x: 0.0133, bevel: 0.0011, bseg: 2, holes: [K.rect(-0.0392, -0.0388, -0.0282, -0.0282, 0.0045)] }), M.receiver);
  l.add(K.side(K.rect(-0.0395, -0.039, -0.028, -0.028, 0.003), 0.0008, { x: 0.0113, bevel: 0 }), M.receiver);
  // bosses: pivot detent, bolt catch ears, takedown detent, selector stops
  for (const s of [1, -1]) {
    l.add(K.pin(0.0062, 0.0021, ...[D.PIVOT[1], D.PIVOT[0]], { x: s * (mw - 0.0002), seg: 32, ch: 0.0006 }), M.receiver);
    l.add(K.csg(K.pin(0.0067, 0.0030, D.TAKEDOWN[1], D.TAKEDOWN[0], { x: s * (hw + 0.0002), seg: 32, ch: 0.0007 }), pinCut[1]), M.receiver);
    l.add(K.pin(0.0047, 0.0018, D.PIVOT[1], D.PIVOT[0], { x: s * (mw + 0.0008), seg: 28, ch: 0.0005 }), M.steel);
    l.add(K.pin(0.00305, 0.0010, D.TAKEDOWN[1], D.TAKEDOWN[0], { x: s * (hw + 0.0012), seg: 24, ch: 0.0004 }), M.steel);
    for (const [z, y] of [D.TRIG, D.HAMMER]) { l.add(K.pin(0.0019, 0.0012, y, z, { x: s * (hw + 0.0001), seg: 20, ch: 0.0003 }), M.steel); l.add(K.pin(0.0007, 0.0002, y, z, { x: s * (hw + 0.0007), ch: 0.00005, seg: 12 }), M.bore); }
  }
  l.add(K.pin(0.0036, 0.0014, D.SEL[1], D.SEL[0], { x: hw + 0.0004, seg: 28, ch: 0.0004 }), M.steel);
  l.add(K.box(0.0006, 0.0008, 0.0056, { bevel: 0.0001, p: [hw + 0.0012, D.SEL[1], D.SEL[0]] }), M.bore);
  // bolt catch mount (port side) and its roll pin
  for (const y of [-0.0205, -0.0282]) l.add(K.side([[-0.0435, y - 0.0014, 0.0008], [-0.0325, y - 0.0014, 0.0008], [-0.0325, y + 0.0014, 0.0008], [-0.0435, y + 0.0014, 0.0008]], 0.0048, { x: -0.0129, bevel: 0.0005 }), M.receiver);
  l.add(K.xf(K.cyl(0.0012, -0.0305, -0.0183, { seg: 14 }), { r: [90, 0, 0] }), M.steel, { p: [-0.0142, -0.0488, -0.0335] });
  // buffer tower
  l.add(K.csg(K.lathe([[REAR + 0.0002, 0.0152], [REAR + 0.0002, 0.0172], [REAR + 0.0011, 0.0179], [0.0735, 0.0179], [0.0748, 0.017], [0.0748, 0.0145], [REAR + 0.0002, 0.0145]], { seg: 44 }), K.box(0.05, 0.01, 0.04, { bevel: 0, p: [0, 0.0226, 0.07] })), M.receiver);
  l.add(K.side([[0.0425, -0.0165], [0.0742, -0.0102, 0.002], [0.0742, -0.0185, 0.004], [0.0655, -0.0215, 0.006], [0.0565, -0.0305, 0.008], [0.049, -0.0355, 0.004]], 0.0158, { bevel: 0.0034, bseg: 4 }), M.receiver);
  // trigger guard, its ears and pins
  l.add(K.side([[-0.0365, -0.0605, 0.001], [-0.0325, -0.0605, 0.002], [-0.0245, -0.0622, 0.01], [0.0085, -0.0622, 0.01], [0.0175, -0.0598, 0.006], [0.0262, -0.0598, 0.001], [0.0262, -0.0632, 0.0015], [0.0185, -0.0634, 0.004], [0.0095, -0.0656, 0.008], [-0.026, -0.0656, 0.008], [-0.0365, -0.0650, 0.0015]], 0.0112, { bevel: 0.0009, bseg: 2 }), M.receiver);
  for (const s of [1, -1]) l.add(K.side([[0.0172, -0.0445], [0.0305, -0.0445], [0.0305, -0.0650, 0.002], [0.0202, -0.0650, 0.004], [0.0202, -0.0545, 0.005]], 0.0042, { x: s * 0.0082, bevel: 0.0009, bseg: 2 }), M.receiver);
  l.add([K.pin(0.0013, 0.0215, -0.0617, 0.0238), K.pin(0.0013, 0.0125, -0.0626, -0.0332)], M.steel);
  // receiver end plate, castle nut
  l.add(K.csg(K.side([[0.0751, -0.0245, 0.003], [0.0768, -0.0245, 0.0005], [0.0768, 0.0185, 0.0005], [0.0751, 0.0185, 0.0005]], 0.0345, { bevel: 0.0004 }), [K.csg(K.box(0.06, 0.08, 0.01, { bevel: 0, p: [0, 0, 0.076] }), K.loft([{ p: [0, -0.002, 0.069], w: 0.0362, h: 0.0405, n: 2.4 }, { p: [0, -0.002, 0.083], w: 0.0362, h: 0.0405, n: 2.4 }], { sub: 1 })), K.cyl(0.014, 0.07, 0.08, { ch: 0 })]), M.steel);
  const nut = K.lathe([[0.0772, 0.0145], [0.0772, 0.0176], [0.0779, 0.0184], [0.0862, 0.0184], [0.0869, 0.0176], [0.0869, 0.0145], [0.0772, 0.0145]], { seg: 48 });
  l.add(K.csg(nut, K.merge(Array.from({ length: 8 }, (_, i) => K.xf(K.box(0.0052, 0.006, i % 2 ? 0.0042 : 0.0036, { bevel: 0, p: [0, 0.0194, i % 2 ? 0.0871 : 0.077] }), { r: [0, 0, i * 45 + 12] })))), M.steel);
  // stake marks
  for (const a of [35, 215]) l.add(K.xf(K.cyl(0.0011, 0.07662, 0.07705, { ch: 0.0001, seg: 10, p: [0, 0.0178, 0] }), { r: [0, 0, a] }), M.bore);
  // receiver extension with position holes underneath
  const te = 0.262, holes = Array.from({ length: 6 }, (_, i) => K.xf(K.cyl(0.0029, -0.028, -0.0135, { ch: 0, seg: 16 }), { r: [-90, 0, 0], p: [0, -0.034, 0.124 + i * 0.0205] }));
  l.add(K.csg(K.merge([K.lathe([[0.0745, 0.0128], [0.0745, 0.0142], [0.088, 0.0142], [0.0886, 0.01455], [te - 0.0012, 0.01455], [te, 0.0134], [te, 0.004], [te - 0.004, 0.004], [te - 0.004, 0.0128], [0.0745, 0.0128]], { seg: 48 })]), []), M.receiver);
  l.add(K.csg(K.side([[0.092, -0.0125], [te - 0.004, -0.0125], [te - 0.004, -0.0186, 0.001], [0.092, -0.0186, 0.001]], 0.0088, { bevel: 0.0009 }), K.merge(holes.map((h) => h))), M.receiver);
  l.add(Array.from({ length: 6 }, (_, i) => K.xf(K.cyl(0.0029, 0, 0.0004, { ch: 0, seg: 16 }), { r: [90, 0, 0], p: [0, -0.0147, 0.124 + i * 0.0205] })), M.bore);
  // roll marks
  const L = [0, -90, 0], x = -mw - 0.00095;
  marks.add(l, 'PROPERTY OF U.S. GOVT', [x, -0.0428, -0.0775], L, 0.0021); marks.add(l, 'M4A1 CARBINE', [x, -0.0465, -0.0775], L, 0.0033, { weight: 800 }); marks.add(l, 'CAL. 5.56 MM', [x, -0.0505, -0.0775], L, 0.0024);
  marks.add(l, 'W 318204', [x, -0.0550, -0.0775], L, 0.0033, { weight: 800 }); marks.add(l, 'POLIGON ARMS WORKS', [x, -0.0594, -0.0775], L, 0.0019);
  const sx = -hw - 0.0002; marks.add(l, 'SAFE', [sx, -0.0212, -0.0008], L, 0.0021, { weight: 800 }); marks.add(l, 'SEMI', [sx, -0.0402, D.SEL[0]], L, 0.0021, { weight: 800 }); marks.add(l, 'AUTO', [sx, -0.0212, 0.0392], L, 0.0021, { weight: 800 });
  marks.add(l, '6048A', [mw + 0.0007, -0.0585, -0.0885], [0, 90, 0], 0.0026);
  return l;
}

/** Bolt carrier group, buffer, charging handle and the fire-control parts: everything that comes out in the field strip. */
export function buildInternals({ K, M, part }) {
  const b = part('bolt', { pivot: [0, 0, D.BOLT_FACE] }), F = D.BOLT_FACE, c0 = -0.0962, c1 = 0.0715;
  const R = 0.01262;
  const body = K.lathe([[c0, 0.0069], [c0, 0.0116], [c0 + 0.001, R], [-0.0285, R], [-0.0278, 0.0121], [-0.0225, 0.0121], [-0.0218, R], [0.048, R], [0.0486, 0.0118], [0.0535, 0.0118], [0.0542, R], [c1 - 0.0012, R], [c1, 0.0114], [c1, 0.0086], [0.012, 0.0086], [0.012, 0.0069], [c0, 0.0069]], { seg: 64 });
  const cuts = [
    K.box(0.0125, 0.02, 0.078, { bevel: 0, p: [0, -0.0145, 0.0125] }),
    K.box(0.03, 0.006, 0.0375, { bevel: 0, p: [0, -0.0145, -0.078] }),
    ...K.ribs(11, 0.0031, (o) => K.xf(K.box(0.004, 0.0075, 0.0018, { bevel: 0, p: [0.0142, 0, 0] }), { r: [0, 0, 16], p: [0, 0, -0.012 + o] })),
    K.xf(K.side(K.rect(-0.0905, -0.0045, -0.034, 0.0045, 0.0044), 0.004, { x: 0.0143, bevel: 0 }), { r: [0, 0, -4] }),
    K.xf(K.cyl(0.0042, 0.006, 0.02, { ch: 0, seg: 24 }), { r: [-90, 0, 0], p: [0.0, 0, -0.071] }),
    K.xf(K.cyl(0.0014, 0.009, 0.02, { ch: 0, seg: 14 }), { r: [0, 90, 0], p: [0, 0.0015, -0.0315] }),
  ];
  const core = K.csg(body, K.merge(cuts)); for (let i = 0, w = core.attributes.wear.array; i < w.length; i++) w[i] = Math.max(w[i], 0.45); b.add(core, M.steel); // rubbed bright by the rails
  // gas key, its staked screws and nozzle
  b.add(K.front(half([[0.0044, 0.0112], [0.0050, 0.0138], [0.0050, 0.0165], [0.0036, 0.0205, 0.001]]), -0.0535, -0.0165, { bevel: 0.0007, bseg: 2 }), M.steel);
  b.add(K.tube(0.0043, 0.0026, -0.0735, -0.0525, { p: [0, D.GAS_Y, 0], seg: 28 }), M.steel);
  b.add(K.cyl(0.0026, -0.066, -0.064, { ch: 0, p: [0, D.GAS_Y, 0], seg: 20 }), M.steel);
  for (const z of [-0.0435, -0.0265]) b.add(K.screw(0.0025, 0, 0, 0, { h: 0.0016 }), M.steel, { r: [0, 0, 90], p: [0, 0.0199, z] });
  // bolt: seven lugs, extractor, ejector, gas rings, cam pin, firing pin
  b.add(K.lathe([[F + 0.0016, 0], [F + 0.0016, 0.0049], [F, 0.0049], [F, 0.0063], [F + 0.0072, 0.0063], [F + 0.0072, 0.0066], [-0.0905, 0.0066], [-0.0905, 0.0052], [-0.0445, 0.0052], [-0.0445, 0]], { seg: 40 }), M.steel);
  for (let i = 0; i < 8; i++) if (i !== 0) b.add(K.xf(K.front([[0.0050, -0.00185], [0.0092, -0.0020, 0.0003], [0.0096, 0], [0.0092, 0.0020, 0.0003], [0.0050, 0.00185]], F, F + 0.0071, { bevel: 0.0005 }), { r: [0, 0, i * 45] }), M.steel);
  b.add(K.side([[F + 0.0002, 0.0014], [F + 0.0002, -0.0014], [F + 0.0145, -0.0019, 0.001], [F + 0.0145, 0.0019, 0.001]], 0.0036, { x: 0.0069, bevel: 0.0006 }), M.steel);
  b.add(K.cyl(0.0012, F + 0.0006, F + 0.002, { p: [-0.0031, 0.0012, 0], seg: 16 }), M.steel); b.add(K.cyl(0.0009, F + 0.0012, F + 0.002, { seg: 12 }), M.steel);
  for (const z of [-0.0545]) b.add(K.tube(0.0067, 0.005, z - 0.0023, z + 0.0023, { ch: 0.0002, seg: 28 }), M.steel);
  b.add(K.xf(K.cyl(0.0039, 0.0055, 0.0136, { seg: 24 }), { r: [-90, 0, 0], p: [0, 0, -0.071] }), M.steel);
  b.add(K.lathe([[-0.0445, 0], [-0.0445, 0.0021], [0.006, 0.0021], [0.006, 0.0048], [0.0082, 0.0048], [0.0082, 0]], { seg: 20 }), M.steel);

  const buf = part('buffer', { pivot: [0, 0, 0.08] });
  buf.add(K.lathe([[0.0722, 0], [0.0722, 0.0098], [0.0730, 0.0106], [0.0778, 0.0106], [0.0784, 0.0098], [0.0784, 0.0083], [0.128, 0.0083], [0.128, 0.0115], [0.1295, 0.0121], [0.137, 0.0121], [0.138, 0.0115], [0.138, 0]], { seg: 36 }), M.alu);
  buf.add(K.lathe([[0.138, 0], [0.138, 0.0095], [0.147, 0.0088], [0.148, 0.008], [0.148, 0]], { seg: 28 }), M.alu);
  const spr = part('bufferSpring', { pivot: [0, 0, 0.08] }); spr.add(K.spring(0.0106, 0.0009, 0.0792, 0.256, 7), M.stainless);

  const ch = part('chargingHandle', { pivot: [0, 0.02, REAR] });
  ch.add(K.front(half([[0.0058, 0.0186], [0.0061, 0.0229, 0.0006]]).concat([]), -0.098, REAR + 0.002, { bevel: 0.0004, holes: [] }), M.alu);
  ch.add(K.merge([K.box(0.0012, 0.0035, 0.11, { bevel: 0.0003, p: [0.0052, 0.0172, -0.04] }), K.box(0.0012, 0.0035, 0.11, { bevel: 0.0003, p: [-0.0052, 0.0172, -0.04] })]), M.alu);
  const T = REAR + 0.0008;
  ch.add(K.top([[-0.0068, T - 0.0045], [0.0068, T - 0.0045], [0.0082, T, 0.001], [0.0186, T + 0.0012, 0.002], [0.0202, T + 0.0045, 0.002], [0.0190, T + 0.0096, 0.002], ...bow([0.0168, T + 0.0104], [0, T + 0.0121], [-0.0158, T + 0.0104], 14), [-0.0172, T + 0.0096, 0.002], [-0.0172, T + 0.0012, 0.001], [-0.0082, T, 0.001]], 0.0180, 0.0252, { bevel: 0.0011, bseg: 3 }), M.alu);
  // latch on the port side with serrated edge, pivot pin
  ch.add(K.top([[-0.0092, T - 0.0072, 0.001], [-0.0118, T - 0.0078, 0.001], [-0.0128, T - 0.0005, 0.002], [-0.0212, T + 0.0006, 0.002], [-0.0224, T + 0.0050, 0.002], [-0.0212, T + 0.0098, 0.002], [-0.0145, T + 0.0098, 0.001], [-0.0098, T + 0.0040, 0.001]], 0.0190, 0.0243, { bevel: 0.0008, bseg: 2 }), M.alu);
  ch.add(K.ribs(5, 0.0015, (o) => K.box(0.0009, 0.0044, 0.0007, { bevel: 0.0002, p: [-0.0224, 0.02165, T + 0.0052 + o] })), M.alu);
  ch.add(K.ribs(5, 0.0015, (o) => K.box(0.0009, 0.0052, 0.0007, { bevel: 0.0002, p: [0.0200, 0.0216, T + 0.0058 + o] })), M.alu);
  ch.add(K.xf(K.cyl(0.0011, 0.0176, 0.0256, { seg: 14 }), { r: [-90, 0, 0], p: [-0.0122, 0, T + 0.0038] }), M.alu);

  const tr = part('trigger', { pivot: [0, D.TRIG[1], D.TRIG[0]] });
  tr.add(K.side([[0.0100, -0.0325], ...bow([0.0094, -0.0385], [0.0072, -0.0500], [0.0020, -0.0573], 8), [0.0002, -0.0588, 0.0012], [-0.0024, -0.0578, 0.0012], ...bow([-0.0014, -0.0552], [0.0030, -0.0470], [-0.0030, -0.0372], 10), [-0.0042, -0.0325]], 0.0074, { bevel: 0.0017, bseg: 3, crease: 60 }), M.steel);
  tr.add(K.side([[-0.0135, -0.0262, 0.001], [-0.0125, -0.0315, 0.001], [0.027, -0.0335, 0.001], [0.027, -0.0275, 0.001], [0.008, -0.0245, 0.002]], 0.0088, { bevel: 0.0006, holes: [{ c: D.TRIG, r: 0.0019 }] }), M.steel);
  tr.add(K.side([[0.005, -0.0245, 0.001], [0.028, -0.0268, 0.001], [0.028, -0.0238, 0.001], [0.019, -0.0190, 0.002], [0.014, -0.0190, 0.001]], 0.0042, { bevel: 0.0005 }), M.steel);
  const h = part('hammer', { pivot: [0, D.HAMMER[1], D.HAMMER[0]] }), [hz, hy] = D.HAMMER;
  h.add(K.side([[hz - 0.0052, hy - 0.004, 0.003], [hz + 0.0055, hy - 0.0055, 0.003], [hz + 0.0062, hy + 0.0045, 0.002], [hz + 0.0042, hy + 0.0145, 0.003], [hz + 0.0085, hy + 0.0205, 0.002], [hz + 0.0085, hy + 0.0275, 0.003], [hz - 0.0045, hy + 0.0290, 0.0015], [hz - 0.0045, hy + 0.0185, 0.001], [hz - 0.0028, hy + 0.0135, 0.002]], 0.0068, { bevel: 0.0008, bseg: 2, holes: [{ c: [hz, hy], r: 0.002 }] }), M.steel);
  h.add([K.pin(0.0041, 0.0158, hy, hz)], M.steel); for (const s of [1, -1]) h.add(K.xf(K.spring(0.0052, 0.00055, -0.0018, 0.0018, 2), { r: [0, 90, 0], p: [s * 0.0056, hy, hz] }), M.steel);

  const [sz, sy] = D.SEL, sel = part('selector', { pivot: [0, sy, sz] }), sx = -0.0113;
  sel.add(K.pin(0.0047, 0.0225, sy, sz, { x: 0.0 }), M.steel);
  sel.add(K.pin(0.0062, 0.0026, sy, sz, { x: sx - 0.0014, seg: 36, ch: 0.0006 }), M.steel);
  sel.add(K.side([[sz + 0.0088, sy - 0.0014, 0.001], [sz + 0.0088, sy + 0.0014, 0.001], [sz + 0.002, sy + 0.0048, 0.002], [sz - 0.0045, sy + 0.0045, 0.002], [sz - 0.0165, sy + 0.0032, 0.002], [sz - 0.0165, sy - 0.0032, 0.002], [sz - 0.0045, sy - 0.0045, 0.002], [sz + 0.002, sy - 0.0048, 0.002]], 0.0026, { x: sx - 0.0036, bevel: 0.0007, bseg: 2 }), M.steel);
  sel.add(K.ribs(5, 0.0019, (o) => K.box(0.0016, 0.0062, 0.0009, { bevel: 0.0003, p: [sx - 0.0052, sy, sz - 0.0118 + o] })), M.steel);

  const mr = part('magRelease', { pivot: [0.0143, -0.0335, -0.0337] });
  mr.add(K.side(K.rect(-0.0384, -0.0380, -0.0290, -0.0290, 0.0038), 0.0048, { x: 0.0133, bevel: 0.0006, bseg: 2 }), M.steel);
  mr.add(K.ribs(5, 0.0015, (o) => K.box(0.0006, 0.0007, 2 * Math.sqrt(Math.max(0.0041 ** 2 - o * o, 1e-6)), { bevel: 0.0002, p: [0.0159, -0.0335 + o, -0.0337] })), M.steel);
  mr.add(K.side(K.rect(-0.0600, -0.0368, -0.0455, -0.0302, 0.0025), 0.0026, { x: -0.0143, bevel: 0.0007, bseg: 2 }), M.steel);
  mr.add(K.pin(0.0016, 0.0008, -0.0335, -0.0528, { x: -0.0159, seg: 16 }), M.steel);

  const bc = part('boltCatch', { pivot: [-0.0142, -0.0244, -0.0335] });
  bc.add(K.side([[-0.0448, -0.0100, 0.003], [-0.0302, -0.0100, 0.003], [-0.0302, -0.0185, 0.002], [-0.0345, -0.0225, 0.002], [-0.0345, -0.0272, 0.002], [-0.0318, -0.0302, 0.003], [-0.0318, -0.0378, 0.0035], [-0.0415, -0.0378, 0.0035], [-0.0415, -0.0302, 0.003], [-0.0402, -0.0272, 0.002], [-0.0402, -0.0225, 0.002], [-0.0448, -0.0185, 0.002]], 0.0030, { x: -0.0163, bevel: 0.0008, bseg: 2 }), M.steel);
  bc.add(K.ribs(6, 0.0014, (o) => K.box(0.0007, 0.0007, 0.0118, { bevel: 0.0002, p: [-0.0179, -0.0142 + o, -0.0375] })), M.steel);
  bc.add(K.ribs(4, 0.0015, (o) => K.box(0.0007, 0.0007, 0.0062, { bevel: 0.0002, p: [-0.0179, -0.0341 + o, -0.0367] })), M.steel);

  const dc = part('dustCover', { pivot: [0.0148, -0.0102, -0.0748] }), [z0, z1] = D.PORT, arcP = [...arc(0, 0, 0.0171, -31, 41, 14), ...arc(0, 0, 0.0157, 41, -31, 14)];
  dc.add(K.front(arcP, z0 - 0.0025, z1 + 0.002, { bevel: 0.0004 }), M.receiver);
  dc.add(K.front([...arc(0, 0, 0.0177, -16, 28, 8), ...arc(0, 0, 0.0169, 28, -16, 8)], z0 + 0.004, z1 - 0.0045, { bevel: 0.0003 }), M.receiver);
  dc.add(K.box(0.0022, 0.0065, 0.0165, { bevel: 0.0005, p: [0.0149, 0.0020, -0.0748] }), M.receiver); dc.add(K.pin(0.0013, 0.0014, 0.0020, -0.0748, { x: 0.0134 }), M.receiver);
  dc.add([K.tube(0.0019, 0.0011, z0 + 0.0005, z0 + 0.021, { p: [0.0148, -0.0102, 0], seg: 16 }), K.tube(0.0019, 0.0011, z0 + 0.039, z1 - 0.0005, { p: [0.0148, -0.0102, 0], seg: 16 })], M.receiver);
}
