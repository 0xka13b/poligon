import { D, half, soft, torx } from './scarh-dims.js';
const { RAIL, SEAM, REAR, FRONT, HW } = D, S2 = [1, -1];

export function buildUpper({ K, M, part, marks }) {
  const u = part('upper'), deck = RAIL - 0.0053;
  // extrusion: wide lower box, shadow groove, narrower top box with the rail; open underneath
  const L = [[HW - 0.0006, SEAM], [HW, SEAM + 0.0006], [HW, 0.0208, 0.0016], [0.0180, 0.0246, 0.0008], [0.0160, 0.0250], [0.0160, 0.0270], [0.0168, 0.0276], [0.0162, 0.0442, 0.0012], [0.0122, deck], [0, deck]];
  const I = [[0.0176, SEAM], [0.0176, 0.0196, 0.001], [0.0132, 0.0226, 0.001], [0.0132, 0.0405, 0.001], [0, 0.0405]];
  const neg = ([x, y, r]) => [-x, y, r], IN = I.slice(0, -1);
  const shell = K.front([...L, ...L.slice(0, -1).reverse().map(neg), ...IN.map(neg), ...IN.slice().reverse()], FRONT, REAR, { bevel: 0.0006 });
  const [z0, z1, y0, y1] = D.PORT, [s0, s1, t0, t1] = D.SLOT, cut = [];
  const slot = (a, b, z) => { const m = (a + b) / 2; return [[D.BOAT + 0.0195, a, 0.006], [z, a, 0.0030], [z, b, 0.0030], [D.BOAT + 0.0195, b, 0.006], [D.BOAT - 0.0010, m + 0.0014, 0.002], [D.BOAT - 0.0010, m - 0.0014, 0.002]]; };
  cut.push(K.side(slot(y0, y1, z1), 0.012, { x: 0.0200, bevel: 0 }), K.side(slot(t0, t1, s1), 0.012, { x: -0.0200, bevel: 0 }));
  // long lightening windows over the gas system
  const wins = [[-0.1545, 0.0330], [-0.2010, 0.0400], [-0.2510, 0.0400], [-0.3010, 0.0400]];
  for (const s of S2) for (const [z, l] of wins) cut.push(K.side(K.slotHole(z, 0.0352, l, 0.0082), 0.010, { x: s * 0.0150, bevel: 0 }));
  // relief for the bolt catch and rear sight foot, takedown and barrel screw counterbores
  for (const s of S2) { for (const z of [0.0790, 0.0660]) cut.push(K.pin(0.0031, 0.0028, 0.0045, z, { x: s * HW, ch: 0 })); for (const z of [-0.3390, 0.0830]) cut.push(K.pin(0.0036, 0.0026, 0.0360, z, { x: s * 0.0172, ch: 0 })); }
  u.add(soft(K.csg(shell, K.merge(cut)), 0.8), M.receiver);
  for (const s of S2) {
    for (const z of [0.0790, 0.0660]) u.add(torx(K, 0.0028, s * (HW - 0.0014), 0.0045, z, s), M.steel);
    for (const z of [-0.3390, 0.0830]) u.add(torx(K, 0.0033, s * 0.0154, 0.0360, z, s), M.steel);
    // fine extrusion ledge above the seam
    u.add(soft(K.side(K.rect(FRONT + 0.0004, SEAM + 0.0002, REAR - 0.0004, SEAM + 0.0024), 0.0009, { x: s * (HW + 0.0002), bevel: 0.0003 }), 0.2), M.receiver);
  }
  u.add(soft(K.rail(REAR - 0.006 - FRONT, { z: (FRONT + REAR - 0.006) / 2 }), 0.6), M.receiver, { p: [0, RAIL, 0] });
  u.add(K.front(half([[0.0100, deck - 0.0004], [0.0098, RAIL - 0.0012, 0.001]]), REAR - 0.0064, REAR - 0.0004, { bevel: 0.0005 }), M.receiver);
  // dark liner, so windows never show the far wall lit
  u.add(K.front([[-0.0131, 0.0228], [-0.0131, 0.0403], [0.0131, 0.0403], [0.0131, 0.0228], [0.0128, 0.0228], [0.0128, 0.0400], [-0.0128, 0.0400], [-0.0128, 0.0228]], FRONT + 0.006, 0.0, { bevel: 0 }), M.bore);
  for (const s of S2) u.add(K.side(K.rect(s > 0 ? z1 + 0.001 : s1 + 0.001, -0.009, REAR - 0.004, 0.019), 0.0003, { x: s * 0.0174, bevel: 0 }), M.bore);
  for (const [x, lo, hi] of [[0.0174, y0 - 0.0002, y1 + 0.0002], [-0.0174, t0 - 0.0002, t1 + 0.0002]]) for (const [a, b] of [[SEAM + 0.0005, lo], [hi, 0.0192]]) u.add(K.side(K.rect(D.BOAT - 0.001, a, z1 + 0.0012, b), 0.0003, { x, bevel: 0 }), M.bore);
  // front bulkhead with barrel and gas-tube bores
  u.add(K.front(half([[0.0179, SEAM + 0.0002], [0.0179, 0.0194, 0.001], [0.0135, 0.0224, 0.001], [0.0135, 0.0407]]), FRONT + 0.0012, FRONT + 0.0070, { bevel: 0.0004, holes: [K.ngon(0.0118, 40), K.ngon(0.0066, 28).map(([x, y]) => [x, y + D.GAS_Y])], seg: 8 }), M.receiver);
  // rear plate the stock hangs on
  u.add(K.front(half([[0.0150, -0.0420, 0.004], [HW, -0.0360, 0.003], [HW, 0.0225, 0.002], [0.0172, 0.0265, 0.001], [0.0166, 0.0442, 0.002], [0.0110, 0.0488, 0.001]]), REAR + 0.0001, REAR + 0.0062, { bevel: 0.0008, bseg: 2 }), M.polymer);
  // boats: tapered port-front inserts, two screws each
  for (const s of S2) {
    const [a, b] = s > 0 ? [y0 + 0.0002, y1 - 0.0002] : [y0 + 0.0012, y1 - 0.0012], m = (a + b) / 2, zr = s > 0 ? z0 : s0;
    u.add(K.side([[zr, a, 0.0008], [zr, b, 0.0008], [D.BOAT + 0.018, b, 0.008], [D.BOAT - 0.0030, m + 0.0020, 0.003], [D.BOAT - 0.0030, m - 0.0020, 0.003], [D.BOAT + 0.018, a, 0.008]], 0.0072, { x: s * 0.0196, bevel: 0.0014, bseg: 3 }), M.polymer);
    u.add(K.side(K.rect(D.BOAT - 0.001, a - 0.0015, zr, b + 0.0015), 0.0004, { x: s * 0.0174, bevel: 0 }), M.bore);
    for (const z of [zr - 0.0120, zr - 0.0290]) u.add(torx(K, 0.0027, s * 0.0229, m, z, s, 0.0010), M.steel);
  }
  // cartridge deflector behind the port
  u.add(soft(K.loft([[-0.0440, 0.0060, 0.0168], [-0.0405, 0.0092, 0.0176], [-0.0340, 0.0096, 0.0176], [-0.0260, 0.0066, 0.0160], [-0.0150, 0.0024, 0.0090], [-0.0125, 0.0012, 0.0070]].map(([z, w, h]) => ({ p: [HW - 0.0006 + w / 2, 0.0050, z], w: w + 0.001, h, n: 4.5 })), { seg: 36, sub: 4, crease: 40 }), 0.6), M.polymer);
  u.add(torx(K, 0.0022, HW + 0.0072, 0.0052, -0.0345, 1, 0.0022), M.steel);
  // side rails, bolted on
  for (const s of S2) {
    const l = 0.1100, zc = -0.3035, X = { r: [0, 0, -90 * s], p: [s * (HW + 0.0082), 0.0035, 0] };
    u.add(K.rail(l, { z: zc, h: 0.0084 }), M.polymer, X);
    for (const z of [zc - 0.0400, zc + 0.0400]) u.add(K.lathe([[0, 0], [0, 0.0030], [0.0006, 0.0034], [0.0012, 0.0034], [0.0016, 0.0030], [0.0016, 0.0017], [0.0008, 0.0014], [0.0008, 0]], { seg: 22 }), M.steel, { r: [0, 90 * s, 0], p: [s * (HW + 0.0048), 0.0035, z] });
  }
  // QD sling loop on the rear left
  u.add(K.tube(0.0068, 0.0046, 0, 0.0040, { ch: 0.0008, seg: 32 }), M.steel, { r: [0, -90, 0], p: [-0.0160, 0.0350, 0.0540] });
  u.add(K.cyl(0.0046, 0, 0.0006, { ch: 0, seg: 24 }), M.bore, { r: [0, -90, 0], p: [-0.0162, 0.0350, 0.0540] });
  u.add(K.tube(0.0068, 0.0046, 0, 0.0040, { ch: 0.0008, seg: 32 }), M.steel, { r: [0, 90, 0], p: [0.0160, 0.0350, 0.0540] });
  u.add(K.cyl(0.0046, 0, 0.0006, { ch: 0, seg: 24 }), M.bore, { r: [0, 90, 0], p: [0.0162, 0.0350, 0.0540] });
  const xl = -HW - 0.00012;
  marks.add(u, 'FN HERSTAL BELGIUM', [xl, 0.0152, 0.0220], [0, -90, 0], 0.0042, { weight: 700 }); marks.add(u, 'MK 17 MOD 0   CAL 7.62×51mm', [xl, 0.0040, 0.0190], [0, -90, 0], 0.0034);
  marks.add(u, 'H034187', [xl, -0.0025, 0.0060], [0, -90, 0], 0.0034, { weight: 700 }); marks.add(u, 'US PROPERTY', [xl, -0.0025, 0.0330], [0, -90, 0], 0.0028);
  marks.add(u, 'SCAR-H', [HW + 0.00012, 0.0060, 0.0300], [0, 90, 0], 0.0062, { weight: 800 }); marks.add(u, '7.62×51', [HW + 0.00012, -0.0015, 0.0300], [0, 90, 0], 0.0030);
  for (let i = 0; i < 21; i++) marks.add(u, `${i * 2 + 1}`, [0, RAIL + 0.00012, 0.0752 - i * 0.02002], [-90, 0, 0], 0.0024);
  return u;
}

export function buildLower({ K, M, part, marks }) {
  const l = part('lower'), w = D.WELL_HW, h = D.FCG_HW, [m0, m1] = D.MAG_Z, F = M.furniture, T = SEAM - 0.0002, S = (g, k = 0.55) => soft(g, k);
  const well = K.box(0.0264, 0.16, m1 - m0 + 0.0014, { bevel: 0, p: [0, -0.05, (m0 + m1) / 2] });
  const pocket = K.side([[-0.0480, 0.0], [0.0800, 0.0], [0.0800, -0.0320], [0.0560, -0.0470], [-0.0480, -0.0470]], 0.0250, { bevel: 0 });
  const slot = K.box(0.0086, 0.03, 0.0215, { bevel: 0, p: [0, -0.0510, 0.0020] });
  // fire-control housing and the neck that carries the grip
  const fcg = K.side([[-0.0500, SEAM + 0.0018], [REAR - 0.0002, SEAM + 0.0018], [REAR - 0.0002, -0.0395, 0.004], [0.0760, -0.0420, 0.010], [0.0600, -0.0530, 0.012], [0.0535, -0.0680, 0.008], [0.0545, -0.0800, 0.004], [0.0150, -0.0925, 0.004], [0.0112, -0.0880, 0.003], [0.0112, -0.0560, 0.004], [-0.0500, -0.0560]], h * 2, { bevel: 0.0022, bseg: 4 });
  const magwell = K.side([[-0.0420, T + 0.0040], [-0.1670, T + 0.0040, 0.0015], [-0.1675, -0.0215, 0.006], [-0.1600, -0.0275, 0.005], [-0.1525, -0.0290, 0.006], [-0.1480, -0.0380, 0.008], [-0.1480, -0.0715, 0.0015], [-0.0505, -0.0852, 0.0015], [-0.0490, -0.0600, 0.004], [-0.0420, -0.0540, 0.003]], w * 2, { bevel: 0.0022, bseg: 3 });
  const lip = K.side([[-0.1492, -0.0655, 0.0015], [-0.0495, -0.0795, 0.0015], [-0.0492, -0.0862, 0.0015], [-0.1496, -0.0722, 0.0015]], w * 2 + 0.0022, { bevel: 0.0012, bseg: 2 });
  const flush = K.box(0.06, 0.02, 0.20, { bevel: 0, p: [0, T + 0.0100, -0.10] }); // square top edge, so the seam stays a hairline
  const pinHole = K.pin(0.0040, 0.06, -0.0185, -0.1580);
  l.add(S([K.csg(fcg, [pocket, slot, well]), K.csg(magwell, [well, pinHole, flush]), K.csg(lip, well)]), F);
  for (const s of S2) l.add(K.box(0.0032, 0.0052, 0.1150, { bevel: 0, p: [s * 0.0156, T - 0.0009, -0.1085] }), F); // lip that laps the seam from inside
  // trigger guard, moulded in one with the lower
  l.add(S(K.side([[0.0135, -0.0860], [0.0135, -0.0925, 0.001], [-0.0440, -0.0925, 0.004], [-0.0505, -0.0855, 0.002], [-0.0505, -0.0545, 0.001], [-0.0450, -0.0545, 0.001], [-0.0470, -0.0640, 0.010], [-0.0470, -0.0800, 0.010], [-0.0390, -0.0888, 0.008], [0.0060, -0.0888, 0.004], [0.0125, -0.0850, 0.002]], 0.0146, { bevel: 0.0014, bseg: 3 })), F);
  // blended shoulder between housing and well, stepped seam line
  for (const s of S2) {
    l.add(S(K.side([[-0.0530, T - 0.0010, 0.001], [-0.0440, T - 0.0010, 0.002], [-0.0400, -0.0300, 0.012], [-0.0440, -0.0530, 0.006], [-0.0530, -0.0550, 0.002]], 0.0042, { x: s * 0.0160, bevel: 0.0014, bseg: 3 })), F);
    // fence round the magazine release
    l.add(S(K.side([[-0.0655, -0.0235, 0.004], [-0.0265, -0.0235, 0.005], [-0.0265, -0.0500, 0.005], [-0.0655, -0.0530, 0.006]], 0.0050, { x: s * 0.0186, bevel: 0.0014, bseg: 3, holes: [K.rect(-0.0605, -0.0482, -0.0315, -0.0282, 0.0030)] })), F);
    l.add(K.side(K.rect(-0.0612, -0.0488, -0.0308, -0.0276), 0.0008, { x: s * 0.0184, bevel: 0 }), F);
    // moulded reinforcing panel on the well
    l.add(S(K.side([[-0.1400, -0.0235, 0.004], [-0.0750, -0.0235, 0.004], [-0.0720, -0.0600, 0.004], [-0.0720, -0.0690, 0.003], [-0.1400, -0.0600, 0.003]], 0.0012, { x: s * (w + 0.0003), bevel: 0.0005, bseg: 2 }), 0.35), F);
    // pivot pin, trigger and hammer pins, selector detent
    l.add(K.lathe([[0, 0], [0, 0.0039], [0.0010, 0.0039], [0.0016, 0.0033], [0.0016, 0.0016], [0.0009, 0.0013], [0.0009, 0]], { seg: 28 }), M.steel, { r: [0, 90 * s, 0], p: [s * (w - 0.0010), -0.0185, -0.1580] });
    for (const [z, y] of [D.TRIG, [0.0560, -0.0200]]) { l.add(K.pin(0.0023, 0.0011, y, z, { x: s * (h + 0.0001), seg: 22 }), M.steel); l.add(K.pin(0.0009, 0.0002, y, z, { x: s * (h + 0.0007), ch: 0.00005, seg: 12 }), M.bore); }
    marks.add(l, 'S', [s * (h + 0.00012), -0.0210, 0.0040], [0, 90 * s, 0], 0.0036, { weight: 800 }); marks.add(l, '1', [s * (h + 0.00012), -0.0148, 0.0220], [0, 90 * s, 0], 0.0036, { weight: 800 }); marks.add(l, 'A', [s * (h + 0.00012), -0.0262, 0.0390], [0, 90 * s, 0], 0.0036, { weight: 800 });
  }
  l.add(K.box(0.0240, 0.0006, 0.0900, { bevel: 0, p: [0, -0.0468, -0.0020] }), M.bore);
  marks.add(l, 'FN', [-w - 0.00105, -0.0410, -0.1060], [0, -90, 0], 0.0110, { weight: 800 }); marks.add(l, 'CAL 7.62×51mm NATO', [w + 0.00105, -0.0400, -0.1060], [0, 90, 0], 0.0042, { weight: 700 }); marks.add(l, 'FNH USA  COLUMBIA SC', [w + 0.00105, -0.0465, -0.1060], [0, 90, 0], 0.0030);
  return l;
}

export function buildInternals({ K, M, part, marks }) {
  const b = part('bolt', { pivot: [0, 0, D.BOLT_FACE] }), F = D.BOLT_FACE;
  // carrier: tall mass running forward over the barrel, lower body around the bolt
  const body = K.side([[-0.1280, -0.0075, 0.002], [-0.1280, 0.0165, 0.001], [-0.0300, 0.0165, 0.001], [-0.0300, -0.0040, 0.003], [-0.0420, -0.0075, 0.003]], 0.0334, { bevel: 0.0010, bseg: 2 });
  const mass = K.side([[-0.2550, 0.0215, 0.002], [-0.2550, 0.0375, 0.003], [-0.0340, 0.0375, 0.004], [-0.0300, 0.0320, 0.003], [-0.0300, 0.0155], [-0.1300, 0.0155, 0.003], [-0.1360, 0.0215, 0.003]], 0.0236, { bevel: 0.0011, bseg: 2 });
  const cuts = [K.cyl(0.0108, -0.14, -0.05, { ch: 0, seg: 40 }), K.box(0.0130, 0.02, 0.07, { bevel: 0, p: [0, -0.0130, -0.055] }), ...S2.map((s) => K.side([[-0.1200, 0.0022, 0.002], [-0.1200, 0.0066, 0.002], [-0.0860, 0.0066, 0.002], [-0.0740, 0.0022, 0.002]], 0.0030, { x: s * 0.0168, bevel: 0 }))];
  b.add(K.csg(body, cuts), M.bolt); b.add(mass, M.bolt); b.add(K.box(0.0118, 0.0012, 0.150, { bevel: 0.0004, p: [0, 0.0379, -0.150] }), M.bolt);
  for (const s of S2) b.add(K.ribs(9, 0.0034, (o) => K.box(0.0008, 0.0110, 0.0014, { bevel: 0.0003, p: [s * 0.0168, 0.0100, -0.0510 + o] })), M.bolt);
  // bolt with lugs, extractor, ejector
  b.add(K.lathe([[F + 0.0016, 0], [F + 0.0016, 0.0062], [F, 0.0062], [F, 0.0080], [F + 0.0090, 0.0080], [F + 0.0090, 0.0086], [-0.1330, 0.0086], [-0.1330, 0.0100], [-0.0520, 0.0100], [-0.0520, 0]], { seg: 44 }), M.bolt);
  for (let i = 0; i < 8; i++) if (i) b.add(K.xf(K.front([[0.0065, -0.0023], [0.0108, -0.0024, 0.0004], [0.0108, 0.0024, 0.0004], [0.0065, 0.0023]], F, F + 0.0086, { bevel: 0.0005 }), { r: [0, 0, i * 45] }), M.bolt);
  b.add(K.side([[F + 0.0002, 0.0018], [F + 0.0002, -0.0018], [F + 0.0185, -0.0024, 0.001], [F + 0.0185, 0.0024, 0.001]], 0.0040, { x: 0.0088, bevel: 0.0006 }), M.bolt);
  b.add(K.cyl(0.0014, F + 0.0006, F + 0.002, { p: [-0.0040, 0.0014, 0], seg: 16 }), M.bolt); b.add(K.cyl(0.0011, F + 0.0010, F + 0.002, { seg: 12 }), M.bolt);
  b.add(K.xf(K.cyl(0.0036, 0.0060, 0.0176, { seg: 22 }), { r: [-90, 0, 0], p: [0, 0, -0.1120] }), M.bolt);

  // reciprocating handle on the port side: stem through the slot, swept paddle
  const c = part('chargingHandle', { pivot: [-0.020, 0.006, -0.142] }), cy = 0.0060, cz = -0.1420;
  c.add(K.side(K.rect(cz - 0.0062, cy - 0.0044, cz + 0.0090, cy + 0.0044, 0.0014), 0.0090, { x: -0.0215, bevel: 0.0008, bseg: 2 }), M.polymer);
  c.add(soft(K.loft([[-0.0235, cz + 0.0010, 0.0112, 0.0092], [-0.0290, cz + 0.0004, 0.0086, 0.0086], [-0.0350, cz - 0.0018, 0.0088, 0.0098], [-0.0420, cz - 0.0052, 0.0104, 0.0118], [-0.0470, cz - 0.0080, 0.0104, 0.0122], [-0.0492, cz - 0.0092, 0.0076, 0.0096]].map(([x, z, l, hh]) => ({ p: [z, cy, -x], w: l, h: hh, n: 3.6 })), { seg: 40, sub: 6, crease: 40 }), 0.6), M.polymer, { r: [0, -90, 0] });
  c.add(K.ribs(5, 0.0025, (o) => K.box(0.0011, 0.0090, 0.0010, { bevel: 0.0004, r: [0, -28, 0], p: [-0.0425 + o * 0.86, cy, cz - 0.0002 + o * 0.47] })), M.polymer);
  c.add(K.pin(0.0017, 0.0130, cy, cz + 0.0050, { x: -0.0205 }), M.polymer);

  const tr = part('trigger', { pivot: [0, D.TRIG[1], D.TRIG[0]] });
  tr.add(K.side([[0.0095, -0.0520, 0.002], [0.0090, -0.0610, 0.004], [0.0064, -0.0710, 0.012], [0.0050, -0.0770, 0.010], [0.0022, -0.0832, 0.0015], [-0.0018, -0.0826, 0.0012], [0.0, -0.0768, 0.008], [0.0004, -0.0690, 0.012], [-0.0034, -0.0610, 0.006], [-0.0050, -0.0520, 0.002]], 0.0076, { bevel: 0.0016, bseg: 4 }), M.steel);
  tr.add(K.side([[-0.0180, -0.0460, 0.001], [-0.0170, -0.0535, 0.001], [0.0120, -0.0545, 0.001], [0.0300, -0.0470, 0.001], [0.0300, -0.0420, 0.001], [0.0080, -0.0440, 0.002]], 0.0078, { bevel: 0.0006 }), M.steel);
  const [hz, hy] = D.HAMMER, hm = part('hammer', { pivot: [0, hy, hz] });
  hm.add(K.side([[hz - 0.0058, hy - 0.0045, 0.003], [hz + 0.0060, hy - 0.0058, 0.003], [hz + 0.0068, hy + 0.0050, 0.002], [hz + 0.0045, hy + 0.0160, 0.003], [hz + 0.0085, hy + 0.0235, 0.002], [hz + 0.0080, hy + 0.0310, 0.003], [hz - 0.0046, hy + 0.0325, 0.0015], [hz - 0.0046, hy + 0.0205, 0.001], [hz - 0.0030, hy + 0.0150, 0.002]], 0.0080, { bevel: 0.0008, bseg: 2 }), M.steel);
  hm.add(K.pin(0.0044, 0.0220, hy, hz), M.steel); for (const s of S2) hm.add(K.xf(K.spring(0.0058, 0.0006, -0.0020, 0.0020, 2), { r: [0, 90, 0], p: [s * 0.0078, hy, hz] }), M.steel);

  const [sz, sy] = D.SEL, sel = part('selector', { pivot: [0, sy, sz] }); sel.add(K.pin(0.0052, 0.0346, sy, sz), M.polymer);
  for (const s of S2) {
    const x = s * D.FCG_HW, len = s < 0 ? 0.0225 : 0.0165;
    sel.add(K.pin(0.0074, 0.0030, sy, sz, { x: x + s * 0.0016, seg: 40, ch: 0.0008 }), M.polymer);
    sel.add(K.side([[sz + 0.0060, sy - 0.0020, 0.002], [sz + 0.0060, sy + 0.0020, 0.002], [sz - 0.0030, sy + 0.0042, 0.003], [sz - len, sy + 0.0030, 0.002], [sz - len, sy - 0.0030, 0.002], [sz - 0.0030, sy - 0.0042, 0.003]], 0.0040, { x: x + s * 0.0046, bevel: 0.0011, bseg: 3 }), M.polymer);
    sel.add(K.ribs(4, 0.0022, (o) => K.box(0.0010, 0.0050, 0.0010, { bevel: 0.0003, p: [x + s * 0.0067, sy, sz - len + 0.0062 + o] })), M.polymer);
    sel.add(K.pin(0.0010, 0.0003, sy, sz + 0.0010, { x: x + s * 0.0067, ch: 0.0001, seg: 12 }), M.paintWhite);
  }
  // port side: bolt release paddle; both sides: magazine release plates inside the fences
  const bc = part('boltCatch', { pivot: [-0.0180, -0.0300, -0.0520] });
  bc.add(K.side([[-0.0598, -0.0140, 0.002], [-0.0432, -0.0140, 0.002], [-0.0432, -0.0232, 0.002], [-0.0482, -0.0262, 0.002], [-0.0482, -0.0300, 0.001], [-0.0560, -0.0300, 0.001], [-0.0560, -0.0262, 0.002], [-0.0598, -0.0232, 0.002]], 0.0044, { x: -0.0212, bevel: 0.0010, bseg: 3 }), M.steel);
  bc.add(K.ribs(4, 0.0021, (o) => K.box(0.0009, 0.0009, 0.0130, { bevel: 0.0003, p: [-0.0236, -0.0186 + o, -0.0515] })), M.steel);
  const mr = part('magRelease', { pivot: [0, -0.0380, -0.0460] });
  for (const s of S2) {
    const y1 = s < 0 ? -0.0318 : -0.0296;
    mr.add(K.side([[-0.0592, -0.0468, 0.0022], [-0.0330, -0.0468, 0.0022], [-0.0330, y1, 0.0022], [-0.0592, y1, 0.0022]], 0.0040, { x: s * 0.0202, bevel: 0.0009, bseg: 3 }), M.polymer);
    mr.add(torx(K, 0.0023, s * 0.0219, -0.0382, -0.0540, s, 0.0010), M.polymer);
    mr.add(K.ribs(5, 0.0022, (o) => K.box(0.0009, 0.0100, 0.0010, { bevel: 0.0003, p: [s * 0.0223, -0.0392, -0.0415 + o] })), M.polymer);
  }
  // recoil spring on its guide, seated in the rear plate
  const g = part('guideRod'); g.add(K.cyl(0.0036, -0.0290, REAR - 0.0005, { p: [0, 0.0290, 0], seg: 20 }), M.steel); g.add(K.lathe([[REAR - 0.0070, 0], [REAR - 0.0070, 0.0088], [REAR - 0.0005, 0.0088], [REAR - 0.0005, 0]], { p: [0, 0.0290, 0], seg: 28 }), M.steel);
  const sp = part('recoilSpring', { pivot: [0, 0.0290, REAR - 0.0070] }); sp.add(K.spring(0.0068, 0.0009, -0.0285, REAR - 0.0072, 17), M.stainless, { p: [0, 0.0290, 0] });
}
