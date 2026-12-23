import * as THREE from 'three';
import { D, half, arc, soft, lugZ } from './m4a1-dims.js';
const { RAIL, FACE } = D;

/* ---------- barrel, gas system, front sight ---------- */
function rifledCrown(K, z0, z1) { // six lands with a visible twist
  const pts = []; for (let i = 0; i < 6; i++) { const a = i * 60; pts.push(...arc(0, 0, 0.00305, a, a + 32, 3), ...arc(0, 0, 0.00272, a + 35, a + 57, 3)); }
  const out = [], n = 6; for (let i = 0; i < n; i++) { const a = z0 + (z1 - z0) * i / n, b = z0 + (z1 - z0) * (i + 1) / n, g = K.front(arc(0, 0, 0.0046, 0, 354, 40), a, b, { bevel: 0, holes: [pts], seg: 2 }); out.push(K.xf(g, { r: [0, 0, i * 8] })); }
  return out;
}
export function buildBarrel({ K, M, O, part, marks }) {
  const b = part('barrel'), sh = D.SHOULDER[O.barrel] ?? D.SHOULDER.std, crown = sh - D.THREAD, mlok = O.handguard === 'mlok', J = 0.00952, bi = 0.0046;
  const p = [[FACE - 0.004, 0.0099], [FACE - 0.022, 0.0099], [FACE - 0.026, 0.0083], [-0.292, 0.0083], [-0.2945, J], [-0.341, J]];
  if (O.barrel === 'std') p.push([-0.3525, J], [-0.3545, 0.0079], [-0.392, 0.0079], [-0.394, J]);
  else if (O.barrel === 'long') p.push([-0.352, J], [-0.356, 0.0091]);
  p.push([sh + 0.0008, O.barrel === 'long' ? 0.0091 : J], [sh, (O.barrel === 'long' ? 0.0091 : J) - 0.0008], [sh, 0.0058], [sh - 0.0014, 0.0058], [sh - 0.002, 0.0063]);
  if (O.muzzle !== 'none') p.push([sh - 0.0024, 0.0062], [crown + 0.0016, 0.0062]); // threads are covered
  else for (let z = sh - 0.0024; z > crown + 0.0016; z -= 0.0009) p.push([z, 0.00635], [z - 0.00045, 0.00588]);
  p.push([crown + 0.0009, 0.0058], [crown, 0.0050], [crown, 0.0040], [crown + 0.0009, 0.0032], [crown + 0.0009, bi], [crown + 0.03, bi], [crown + 0.03, 0.0], );
  b.add(K.lathe(p.reverse(), { seg: 36 }), M.steel); b.add(rifledCrown(K, crown + 0.0009, crown + 0.0105), M.steel); b.add(K.cyl(0.0033, crown + 0.0085, crown + 0.0100, { ch: 0, seg: 20 }), M.bore);
  if (O.barrel === 'long') for (let i = 0; i < 6; i++) b.add(K.xf(K.side([[sh + 0.022, 0.0092], [sh + 0.026, 0.0099, 0.002], [-0.366, 0.0099, 0.002], [-0.362, 0.0092]], 0.0042, { bevel: 0.0005 }), { r: [0, 0, i * 60] }), M.steel);
  // barrel extension, feed-ramp side with its lugs, chamber
  b.add(K.lathe([[FACE - 0.004, 0.0098], [FACE - 0.004, 0.0134], [FACE - 0.0008, 0.0134], [FACE - 0.0008, 0.0126], [-0.1018, 0.0126], [-0.1012, 0.0119], [-0.1012, 0.0106], [-0.1062, 0.0101], [-0.1105, 0.0101], [-0.1105, 0.0052], [FACE - 0.004, 0.0052]], { seg: 44 }), M.steel);
  for (let i = 0; i < 8; i++) if (i !== 0) b.add(K.xf(K.front([[0.0082, -0.00125], [0.0118, -0.0023], [0.0118, 0.0023], [0.0082, 0.00125]], -0.1105, -0.1018, { bevel: 0.0005 }), { r: [0, 0, 22.5 + i * 45] }), M.steel);
  b.add(K.cyl(0.0053, -0.1175, -0.1165, { ch: 0, seg: 24 }), M.bore);
  marks.add(b, 'C MP 5.56 NATO 1/7', [0, J + 0.0001, sh + 0.034], [-90, 0, 90], 0.0024);
  const gasEnd = mlok ? -0.312 : -0.3085;
  b.add(K.pipe([[0, D.GAS_Y, -0.112], [0, D.GAS_Y, -0.128], [0, D.GAS_Y, -0.142], [0, D.GAS_Y - 0.0006, -0.165], [0, D.GAS_Y - 0.0006, -0.28], [0, D.GAS_Y - 0.0006, gasEnd]], 0.0023, { seg: 14, rad: 9 }), M.bolt);
  if (mlok) { // low-profile gas block
    b.add(K.csg(K.front([[-0.0118, 0.004], [-0.0118, -0.004], ...arc(0, 0, 0.0124, 200, 340, 10), [0.0118, -0.004], [0.0118, 0.004], [0.006, 0.0208, 0.002], [-0.006, 0.0208, 0.002]], -0.3185, -0.2985, { bevel: 0.0008, holes: [{ c: [0, 0], r: J - 0.0001 }] }), K.xf(K.cyl(0.002, -0.02, 0, { ch: 0, seg: 16 }), { r: [90, 0, 0], p: [0, -0.02, -0.304] })), M.steel);
  } else frontSightBase(K, M, b, marks);
  return { barrel: b, shoulder: sh };
}
function frontSightBase(K, M, b, marks) {
  const J = 0.0095, z0 = D.FSB, S = D.SIGHT;
  const band = (a, c) => K.front([...arc(0, 0, 0.0143, 128, 412, 34)], c, a, { bevel: 0.0009, bseg: 2, holes: [{ c: [0, 0], r: J - 0.0001 }] });
  b.add([band(z0, z0 - 0.0112), band(z0 - 0.0262, z0 - 0.0374)], M.steel);
  // tower: two sloping legs joined under the post, with the window between them
  b.add(K.side([[z0, 0.0112], [z0, 0.0205, 0.003], [z0 - 0.0022, 0.0225, 0.003], [z0 - 0.0140, 0.0525, 0.004], [z0 - 0.0140, 0.0560, 0.001], [z0 - 0.0305, 0.0560, 0.001], [z0 - 0.0312, 0.0490, 0.003], [z0 - 0.0374, 0.0150, 0.003], [z0 - 0.0374, 0.0112]], 0.0112, { bevel: 0.0016, bseg: 3, holes: [[[z0 - 0.0098, 0.0165, 0.0022], [z0 - 0.0190, 0.0455, 0.0025], [z0 - 0.0252, 0.0455, 0.0025], [z0 - 0.0292, 0.0165, 0.0022]]] }), M.steel);
  b.add(K.side([[z0 - 0.0006, 0.0075], [z0 - 0.0006, 0.0140, 0.002], [z0 - 0.0106, 0.0140, 0.002], [z0 - 0.0106, 0.0075]], 0.0205, { bevel: 0.0022, bseg: 3 }), M.steel);
  b.add(K.side([[z0 - 0.0268, 0.0075], [z0 - 0.0268, 0.0140, 0.002], [z0 - 0.0368, 0.0140, 0.002], [z0 - 0.0368, 0.0075]], 0.0205, { bevel: 0.0022, bseg: 3 }), M.steel);
  // protective ears, flared outwards
  for (const s of [1, -1]) b.add(K.xf(K.side([[z0 - 0.0142, -0.0050, 0.0006], [z0 - 0.0140, 0.0030, 0.004], [z0 - 0.0168, 0.0160, 0.003], [z0 - 0.0272, 0.0160, 0.003], [z0 - 0.0300, 0.0040, 0.004], [z0 - 0.0302, -0.0050, 0.0006]], 0.0023, { bevel: 0.0007, bseg: 2 }), { r: [0, 0, -s * 9], p: [s * 0.00455, 0.0560, 0] }), M.steel);
  // post, its threaded base and detent
  b.add(K.xf(K.lathe([[0.0555, 0], [0.0555, 0.0033], [0.0572, 0.0033], [0.0576, 0.0029], [0.0576, 0.00105], [S - 0.0002, 0.00092], [S, 0.0008], [S, 0]], { seg: 24 }), { r: [-90, 0, 0], p: [0, 0, D.POST_Z] }), M.steel);
  for (let i = 0; i < 4; i++) b.add(K.xf(K.cyl(0.0006, 0.0576, 0.05775, { ch: 0, seg: 10, p: [0.0023, 0, 0] }), { r: [-90, 0, i * 90 + 45] }).translate(0, 0, D.POST_Z), M.bore);
  for (const [z, y] of [[z0 - 0.0056, -0.0112], [z0 - 0.0318, -0.0112]]) b.add(K.pin(0.0014, 0.0178, y, z), M.steel);
  // bayonet lug, sling swivel
  b.add(K.side([[z0 - 0.0268, -0.0118], [z0 - 0.0372, -0.0118], [z0 - 0.0372, -0.0225, 0.0015], [z0 - 0.0268, -0.0225, 0.0015]], 0.0090, { bevel: 0.0008, bseg: 2 }), M.steel);
  b.add(K.side([[z0 - 0.0268, -0.0185], [z0 - 0.0372, -0.0185], [z0 - 0.0372, -0.0225, 0.0008], [z0 - 0.0268, -0.0225, 0.0008]], 0.0128, { bevel: 0.0008 }), M.steel);
  b.add(K.side([[z0 - 0.0010, -0.0120], [z0 - 0.0100, -0.0120], [z0 - 0.0085, -0.0205, 0.003], [z0 - 0.0028, -0.0205, 0.003]], 0.0062, { bevel: 0.0008, holes: [{ c: [z0 - 0.0056, -0.0170], r: 0.0014 }] }), M.steel);
  b.add(K.pipe([[0.0150, -0.0172, 0], [0.0163, -0.0215, 0], [0.0150, -0.0270, 0], [0.0060, -0.0288, 0], [-0.0060, -0.0288, 0], [-0.0150, -0.0270, 0], [-0.0163, -0.0215, 0], [-0.0150, -0.0172, 0], [-0.006, -0.0168, 0], [0.006, -0.0168, 0]].map(([x, y]) => [x, y, z0 - 0.0056]), 0.0014, { seg: 40, rad: 6, closed: true }), M.steel);
  marks.add(b, 'F', [-0.00572, 0.0492, z0 - 0.0222], [0, -90, 0], 0.0030, { weight: 800 });
}

/* ---------- handguards ---------- */
/** one oval-slot cutter that points outward at angle a (degrees, 0 = +X) */
const slotCut = (K, z, len, w, a, r0, r1) => K.xf(K.side(K.slotHole(z, 0, len, w), r1 - r0, { x: (r0 + r1) / 2, bevel: 0, seg: 3 }), { r: [0, 0, a] });
const cover = (K, len, ribs) => { // KAC rail panel: rides over a rail whose top is y=0
  const c = [[-0.0128, -0.0052, 0.0008], [-0.0128, 0.0008, 0.002], [-0.0098, 0.0036, 0.002], [0.0098, 0.0036, 0.002], [0.0128, 0.0008, 0.002], [0.0128, -0.0052, 0.0008], [0.0110, -0.0052], [0.0110, 0.0002], [-0.0110, 0.0002], [-0.0110, -0.0052]];
  const out = [K.front(c, -len / 2, len / 2, { bevel: 0.0007, bseg: 2, seg: 5 })], n = Math.floor((len - 0.012) / 0.005);
  if (ribs) for (let i = 0; i < n; i++) out.push(K.front([[-0.0134, -0.0030], [-0.0134, 0.0016], [-0.0117, 0.0041], [-0.0090, 0.0047], [0.0090, 0.0047], [0.0117, 0.0041], [0.0134, 0.0016], [0.0134, -0.0030]], (i - (n - 1) / 2) * 0.005 - 0.00125, (i - (n - 1) / 2) * 0.005 + 0.00125, { bevel: 0.0007 }));
  return out;
};
export function deltaRing(K, M, h) {
  h.add(K.lathe([[FACE - 0.0006, 0.0140], [FACE - 0.0006, 0.0182], [FACE - 0.0022, 0.0192], [FACE - 0.0055, 0.0198], [FACE - 0.0115, 0.0222], [FACE - 0.0168, 0.0252], [FACE - 0.0196, 0.0256], [FACE - 0.0206, 0.0250], [FACE - 0.0206, 0.0232], [FACE - 0.0150, 0.0205], [FACE - 0.0150, 0.0140], [FACE - 0.0006, 0.0140]], { seg: 52 }), M.receiver);
  h.add(K.tube(0.0188, 0.0140, FACE - 0.0020, FACE - 0.0002, { seg: 48 }), M.steel);
}
export function buildHandguard({ K, M, O, part, marks, shoulder }) {
  const h = part('handguard'), kind = O.handguard, ub = O.underbarrel !== 'none', tac = O.tactical, sidePeq = tac === 'peq' && O.optic === 'iron', usesSide = tac === 'light' || tac === 'laser' || sidePeq; // with bare irons the laser box moves off the sight line
  const A = {};
  if (kind !== 'mlok') { deltaRing(K, M, h); // handguard cap against the front sight base
    h.add(K.csg(K.front(arc(0, 0, 0.0232, 0, 354, 60), D.CAP - 0.0012, D.CAP + 0.0022, { bevel: 0.0006, holes: [{ c: [0, 0], r: 0.0096 }] }), K.cyl(0.0029, -0.31, -0.29, { ch: 0, seg: 16, p: [0, D.GAS_Y - 0.0006, 0] })), M.steel); }
  if (kind === 'ris') {
    const z1 = FACE - 0.0190, z0 = D.CAP + 0.0004, L = z1 - z0, zc = (z0 + z1) / 2, side = 0.0262, bot = -0.0262;
    const outer = half([[0.0102, bot + 0.0052], [0.0205, -0.0102, 0.001], [side - 0.0052, -0.0098], [side - 0.0052, 0.0098], [0.0205, 0.0104, 0.001], [0.0102, RAIL - 0.0052]]), inner = half([[0.0092, bot + 0.0072], [0.0184, -0.0094], [0.0184, 0.0094], [0.0092, RAIL - 0.0072]]);
    const cut = []; for (let i = 0; i < 8; i++) for (const [a, r] of [[33, 0.0245], [147, 0.0245], [-35, 0.0225], [215, 0.0225]]) cut.push(slotCut(K, z0 + L * (i + 0.5) / 8, 0.0118, 0.0066, a, r - 0.012, r + 0.012));
    h.add(K.csg(K.front(outer, z0, z1, { bevel: 0.0007, holes: [inner] }), K.merge(cut)), M.receiver);
    for (const [a, p, open] of [[0, [0, RAIL, 0], true], [-90, [side, 0, 0], usesSide], [180, [0, bot, 0], ub], [90, [-side, 0, 0], false]]) h.add(K.rail(L - 0.003, { z: zc, slots: open }), M.receiver, { r: [0, 0, a], p }); // lugs only where no panel hides them
    // inner aluminium shield, seam between the halves and the front/rear lock screws
    h.add(K.tube(0.0150, 0.0143, z0 + 0.004, z1 - 0.004, { ch: 0.0002, seg: 32 }), M.steel);
    for (const s of [1, -1]) { h.add(K.box(0.0006, 0.0005, L - 0.002, { bevel: 0, p: [s * 0.0211, 0.0102, zc] }), M.steel); for (const z of [z0 + L / 8, z1 - L / 8]) h.add(K.xf(K.screw(0.0020, 0, 0, 0, { sideSign: 1, h: 0.001 }), { p: [0.0225, s * 0.0032, z] }), M.steel, { r: [0, 0, s > 0 ? 34.7 : 145.3] }); }
    for (let i = 0; i < 7; i++) { const z = lugZ(L - 0.003, zc, 14 - i * 2); marks.add(h, `T${i * 2 + 14}`, [0, RAIL + 0.00012, z], [-90, 0, 0], 0.0021); marks.add(h, `L${i * 2 + 14}`, [-side - 0.00012, 0, z], [0, -90, 0], 0.0024); }
    const put = (len, z, a, p) => h.add(cover(K, len, true), M.polymer, { r: [0, 0, a], p: [p[0], p[1], z] });
    put(L - 0.006, zc, 90, [-side, 0]); if (usesSide) { if (!sidePeq) put(0.062, z1 - 0.034, -90, [side, 0]); } else put(L - 0.006, zc, -90, [side, 0]);
    if (ub) put(0.046, z1 - 0.026, 180, [0, bot]); else put(L - 0.006, zc, 180, [0, bot]);
    A.under = [0, bot, -0.243]; A.tac = usesSide ? { p: [side, 0, -0.262], r: [0, 0, -90] } : { p: [0, RAIL, -0.262], r: [0, 0, 0] }; A.gripL = { y: -0.002, z: -0.228, radius: 0.0285 };
  } else if (kind === 'classic') {
    const z1 = FACE - 0.0192, z0 = D.CAP + 0.0004, prof = [], n = 17, L = z1 - z0; prof.push([z0, 0.0150], [z0, 0.0212], [z0 + 0.006, 0.0228]);
    const rr = (t) => 0.0258 - 0.0022 * t; // slight taper toward the muzzle
    for (let i = 0; i < n; i++) { const a = z0 + 0.0078 + (L - 0.0150) * i / n, w = (L - 0.0150) / n, r = rr(1 - i / n); prof.push([a, r - 0.0017], [a + w * 0.18, r - 0.0002], [a + w * 0.30, r], [a + w * 0.62, r], [a + w * 0.74, r - 0.0002], [a + w * 0.92, r - 0.0017]); }
    prof.push([z1 - 0.0068, 0.0238], [z1 - 0.0055, 0.0230], [z1, 0.0226], [z1, 0.0150], [z0, 0.0150]);
    const cut = []; for (let i = 0; i < 7; i++) for (const a of [72, 108, 252, 288]) cut.push(slotCut(K, z0 + 0.0245 + i * 0.0182, 0.0092, 0.0050, a, 0.0172, 0.032));
    cut.push(K.box(0.0011, 0.004, L + 0.01, { bevel: 0, p: [0, 0.0262, (z0 + z1) / 2] }), K.box(0.0011, 0.004, L + 0.01, { bevel: 0, p: [0, -0.0262, (z0 + z1) / 2] }));
    h.add(soft(K.csg(K.lathe(prof, { seg: 56, crease: 28 }), K.merge(cut)), 0.15), M.furniture); h.add(K.tube(0.0178, 0.0172, z0 + 0.003, z1 - 0.003, { ch: 0.0002, seg: 36 }), M.alu);
    const seg = (len, z, a, r) => { h.add(K.rail(len, { z }), M.alu, { r: [0, 0, a], p: [Math.sin(-a * Math.PI / 180) * r, Math.cos(a * Math.PI / 180) * r, 0] }); h.add(K.box(0.0150, 0.0042, len - 0.002, { bevel: 0.0007, p: [0, r - 0.0072, z] }), M.alu, { r: [0, 0, a] }); for (const dz of [-len / 2 + 0.0092, len / 2 - 0.0092]) h.add(K.screw(0.0022, 0, 0, 0, { h: 0.0008 }), M.steel, { r: [0, 0, 90 + a], p: [Math.sin(-a * Math.PI / 180) * (r - 0.0026), Math.cos(a * Math.PI / 180) * (r - 0.0026), z + dz] }); };
    if (ub) seg(0.0650, -0.243, 180, 0.0338); if (tac !== 'none') seg(0.0650, -0.250, -90, 0.0338);
    A.under = [0, -0.0338, -0.243]; A.tac = { p: [0.0338, 0, -0.250], r: [0, 0, -90] }; A.gripL = { y: 0, z: -0.226, radius: 0.0252 };
  } else {
    const z1 = FACE - 0.0010, z0 = Math.max(FACE - 0.3300, shoulder + 0.0060), L = z1 - z0, zc = (z0 + z1) / 2, W = 0.0193, B = -0.0212;
    const outer = half([[0.0094, B, 0.0015], [W, -0.0108, 0.0025], [W, 0.0098, 0.0025], [0.0112, 0.0226, 0.002], [0.0079, 0.0252]]), inner = half([[0.0084, B + 0.0025, 0.001], [W - 0.0025, -0.0098, 0.002], [W - 0.0025, 0.0088, 0.002], [0.0092, 0.0212, 0.001]]);
    const cut = [], N = Math.floor((L - 0.052) / 0.040) + 1, s0 = z0 + 0.024;
    for (let i = 0; i < N; i++) { const z = s0 + i * 0.040; for (const a of z < z1 - 0.046 ? [0, 180, 270] : [0, 180]) cut.push(slotCut(K, z, 0.0320, 0.0070, a, 0.0140, 0.030)); for (const a of [-47.5, 227.5]) cut.push(slotCut(K, z, 0.0320, 0.0070, a, 0.0140, 0.030)); }
    for (let i = 0; i < Math.floor((L - 0.03) / 0.02); i++) for (const a of [43, 137]) cut.push(slotCut(K, z0 + 0.016 + i * 0.020, 0.0130, 0.0055, a, 0.0140, 0.034));
    const lip = K.xf(K.box(0.06, 0.05, 0.03, { bevel: 0 }), { r: [24, 0, 0], p: [0, -0.0290, z0 - 0.0135] }); // angled front lip
    h.add(K.csg(K.front(outer, z0, z1, { bevel: 0.0008, holes: [inner] }), [K.merge(cut), lip]), M.receiver);
    h.add(K.rail(L - 0.001, { z: zc }), M.receiver, { p: [0, RAIL, 0] });
    // clamp at the receiver: anti-rotation tabs and cross bolts, and the barrel nut inside
    h.add(K.tube(0.0165, 0.0134, FACE - 0.036, FACE - 0.0004, { seg: 48 }), M.steel);
    for (const s of [1, -1]) { h.add(K.side([[FACE + 0.0052, -0.0060, 0.001], [FACE + 0.0052, 0.0050, 0.001], [FACE - 0.006, 0.0070, 0.002], [FACE - 0.006, -0.0080, 0.002]], 0.0022, { x: s * 0.0181, bevel: 0.0006 }), M.receiver); for (const z of [FACE - 0.0080, FACE - 0.0240]) h.add(K.screw(0.0029, s * 0.0110, -0.0193, z, { sideSign: s, h: 0.0075 }), M.steel); }
    for (const z of [FACE - 0.0080, FACE - 0.0240]) h.add(K.pin(0.0019, 0.0240, -0.0193, z), M.steel);
    marks.add(h, 'M-LOK', [-W - 0.00012, 0.0066, z1 - 0.022], [0, -90, 0], 0.0026);
    const iu = Math.max(1, Math.round((-0.236 - s0) / 0.040)), zu = s0 + Math.min(iu, N - 1) * 0.040;
    const seg = (len, z, a, r) => { const S = Math.sin(-a * Math.PI / 180), C = Math.cos(a * Math.PI / 180); h.add(K.rail(len, { z }), M.alu, { r: [0, 0, a], p: [S * r, C * r, 0] }); h.add(K.box(0.0166, 0.0026, len - 0.001, { bevel: 0.0005, p: [0, r - 0.0064, z] }), M.alu, { r: [0, 0, a] }); for (const dz of [-0.02, 0.02]) h.add(K.screw(0.0024, 0, 0, 0, { h: 0.0008 }), M.steel, { r: [0, 0, 90 + a], p: [S * (r - 0.0026), C * (r - 0.0026), z + dz] }); };
    if (ub) seg(0.0650, zu, 180, -B + 0.0076); const zt = O.barrel === 'cqb' ? z0 + 0.047 : zu - 0.040; if (usesSide) seg(sidePeq ? 0.1550 : 0.0550, sidePeq ? zt + 0.050 : zt, -90, W + 0.0076);
    A.under = [0, B - 0.0076, zu]; A.tac = usesSide ? { p: [W + 0.0076, 0, zt], r: [0, 0, -90] } : { p: [0, RAIL, zt], r: [0, 0, 0] }; A.gripL = { y: -0.001, z: -0.262, radius: 0.0215 }; A.front = z0;
  }
  return A;
}

/* ---------- flip-up sights ---------- */
export function buildSights({ K, M, part, front }) {
  const Z = D.REAR_SIGHT_Z, S = D.SIGHT, base = part('rearBase');
  const clamp = (P, z, len) => {
    P.add(K.front(half([[0.0088, RAIL - 0.0056], [0.0126, RAIL - 0.0050, 0.0008], [0.0126, RAIL + 0.0018, 0.001], [0.0104, RAIL + 0.0048, 0.001]]).filter(([, y]) => y > 0), z - len / 2, z + len / 2, { bevel: 0.0006, bseg: 2, holes: [[[-0.01075, RAIL - 0.0028], [-0.0079, RAIL + 0.0001], [0.0079, RAIL + 0.0001], [0.01075, RAIL - 0.0028], [0.0082, RAIL - 0.0053], [-0.0082, RAIL - 0.0053]]] }), M.receiver);
    P.add(K.pin(0.0024, 0.0292, RAIL - 0.0022, z, { seg: 6 }), M.receiver);
    for (const s of [1, -1]) P.add(K.side([[z - 0.0058, RAIL + 0.0040], [z - 0.0050, RAIL + 0.0098, 0.0035], [z + 0.0050, RAIL + 0.0098, 0.0035], [z + 0.0058, RAIL + 0.0040]], 0.0024, { x: s * 0.0091, bevel: 0.0006, bseg: 2 }), M.receiver);
    P.add(K.pin(0.0014, 0.0222, RAIL + 0.0062, z, { seg: 16 }), M.receiver);
  };
  clamp(base, Z, 0.0165);
  const leaf = part('rearSight', { pivot: [0, RAIL + 0.0062, Z] }), y0 = RAIL + 0.0036;
  // leaf: upright with a round peep between two wings
  leaf.add(K.csg(K.front(half([[0.0075, y0, 0.001], [0.0075, S - 0.0092, 0.002], [0.0098, S - 0.0052, 0.003], [0.0098, S + 0.0062, 0.0015], [0.0078, S + 0.0062, 0.0015], [0.0076, S - 0.0020, 0.003], [0.0050, S - 0.0056, 0.002]]), Z - 0.0021, Z + 0.0021, { bevel: 0.0006, bseg: 2 }), K.merge([K.box(0.0062, 0.0090, 0.02, { bevel: 0, p: [0, RAIL + 0.0168, Z] })])), M.receiver);
  leaf.add(K.tube(0.0050, 0.0036, Z - 0.0008, Z + 0.0014, { ch: 0.0005, seg: 40, p: [0, S, 0] }), M.steel);
  leaf.add(K.front([[-0.0026, S - 0.0092], [0.0026, S - 0.0092], [0.0022, S - 0.0040], [-0.0022, S - 0.0040]], Z - 0.0007, Z + 0.0010, { bevel: 0.0003 }), M.steel);
  leaf.add([K.pin(0.0036, 0.0050, S - 0.0128, Z, { x: 0.0092, seg: 28, ch: 0.0006 })], M.steel);
  leaf.add(Array.from({ length: 12 }, (_, i) => K.xf(K.box(0.0040, 0.0007, 0.0009, { bevel: 0.0002, p: [0.0094, 0.0036, 0] }), { r: [i * 30, 0, 0], p: [0, S - 0.0128, Z] })), M.steel);
  let fs = null;
  if (front) {
    const z = front, fb = part('frontBase'); clamp(fb, z, 0.0165); fs = part('frontSight', { pivot: [0, RAIL + 0.0062, z] });
    fs.add(K.front(half([[0.0070, y0, 0.001], [0.0070, S - 0.0118, 0.002], [0.0090, S - 0.0072, 0.003], [0.0098, S + 0.0052, 0.0015], [0.0080, S + 0.0062, 0.001], [0.0066, S - 0.0050, 0.003], [0.0042, S - 0.0092, 0.002]]), z - 0.0024, z + 0.0024, { bevel: 0.0006, bseg: 2, holes: [K.rect(-0.0032, RAIL + 0.0130, 0.0032, S - 0.0165, 0.001)] }), M.receiver);
    fs.add(K.xf(K.lathe([[S - 0.0100, 0], [S - 0.0100, 0.0030], [S - 0.0084, 0.0030], [S - 0.0080, 0.0012], [S - 0.0002, 0.0009], [S, 0.0008], [S, 0]], { seg: 22 }), { r: [-90, 0, 0], p: [0, 0, z] }), M.steel);
  }
  return { leaf, base, fs };
}

/* ---------- pistol grip ---------- */
export function buildGrip({ K, M, part }) {
  const g = part('grip'), P = M.furniture, ax = (t) => [0, -0.0455 - 0.1015 * t, 0.0430 + 0.0400 * t];
  const sec = [[-0.03, 0.0225, 0.0400, 3.2], [0.06, 0.0262, 0.0415, 3], [0.2, 0.0278, 0.0425, 2.7], [0.38, 0.0286, 0.0430, 2.5], [0.6, 0.0292, 0.0432, 2.5], [0.82, 0.0296, 0.0440, 2.6], [0.965, 0.0300, 0.0452, 2.8], [1, 0.0290, 0.0440, 2.8]];
  g.add(K.loft(sec.map(([t, w, h, n]) => ({ p: ax(t), w, h, n, a: 90 })), { seg: 32, sub: 3 }), P);
  // web of the hand under the buffer tower, and the finger rest of the A2 grip
  const lay = (L, n) => K.loft(L.map(([y, f, r, w]) => ({ p: [0, y, (f + r) / 2], w, h: r - f, n, a: 90 })), { seg: 26, sub: 3 });
  g.add(lay([[-0.0233, 0.0595, 0.0636, 0.0110], [-0.0241, 0.0578, 0.0655, 0.0165], [-0.0265, 0.0550, 0.0668, 0.0204], [-0.0310, 0.0505, 0.0662, 0.0220], [-0.0380, 0.0440, 0.0652, 0.0224], [-0.0450, 0.0380, 0.0656, 0.0232], [-0.0560, 0.0360, 0.0688, 0.0258], [-0.0690, 0.0420, 0.0728, 0.0262]], 2.8), P);
  g.add(lay([[-0.0740, 0.0345, 0.0560, 0.0200], [-0.0785, 0.0326, 0.0560, 0.0228], [-0.0825, 0.0313, 0.0560, 0.0238], [-0.0850, 0.0316, 0.0560, 0.0238], [-0.0880, 0.0342, 0.0570, 0.0228], [-0.0920, 0.0396, 0.0580, 0.0200]], 2.3), P);
  // moulded checkering: small pyramids following the side panels, ribs across the back strap
  const pos = [], nrm = new THREE.Vector3(), pt = (t, u, s, o) => { const [, y, z] = ax(t), w = 0.0284 + 0.0010 * t, hz = 0.0432, e = 2.55, q = Math.abs(u) * 2, x = w / 2 * (1 - q ** e) ** (1 / e); nrm.set(x > 0 ? (x / (w / 2)) ** (e - 1) / w : 1, 0, Math.sign(u) * q ** (e - 1) / hz).normalize(); return [s * (x + nrm.x * o), y, z + u * hz + nrm.z * o]; };
  const dt = 0.0290, du = 0.064;
  for (const s of [1, -1]) for (let i = 0; i < 26; i++) for (let j = 0; j < 12; j++) {
    const t = 0.17 + i * dt, u = (j - 5.5 + (i % 2) * 0.5) * du; if (Math.abs(u) > 0.355) continue;
    const c = pt(t, u, s, 0.00045), r = [[t - dt, u], [t, u + du / 2], [t + dt, u], [t, u - du / 2]].map(([a, b]) => pt(a, b, s, -0.00005)); for (let k = 0; k < 4; k++) { const a = r[k], b = r[(k + 1) % 4]; pos.push(...c, ...(s > 0 ? [...a, ...b] : [...b, ...a])); }
  }
  const dots = new THREE.BufferGeometry(); dots.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.add(K.prep(dots, { crease: 20, wear: 0.12 }), P);
  for (let i = 0; i < 18; i++) { const [, y, z] = ax(0.2 + i * 0.0413); g.add(K.side([[z + 0.0170, y - 0.0012], [z + 0.0219, y - 0.0012, 0.0006], [z + 0.0219, y + 0.0008, 0.0006], [z + 0.0170, y + 0.0008]], 0.0120, { bevel: 0.0006, seg: 3 }), P); }
  return g;
}

/* ---------- stocks ---------- */
export function buildStock({ K, M, O, part }) {
  const s = part('stock'), add0 = s.add.bind(s); s.add = (g, mat, t) => add0(soft(g, 0.45), mat, t); const P = M.furniture, B = D.BUTT, tubeR = 0.0148;
  const pad = (y0, y1, w, z = B) => { s.add(K.front([[-w / 2, y0, w * 0.42], [w / 2, y0, w * 0.42], [w / 2, y1, w * 0.42], [-w / 2, y1, w * 0.42]], z - 0.0105, z, { bevel: 0.0022, bseg: 3 }), M.rubber); const n = Math.floor((y1 - y0 - 0.022) / 0.0052); for (let i = 0; i < n; i++) s.add(K.box(w - 0.0075, 0.0026, 0.0022, { bevel: 0.0008, p: [0, y0 + 0.0125 + i * 0.0052, z + 0.0003] }), M.rubber); };
  if (O.stock === 'light') { // CTR: skeleton A-frame
    const z0 = 0.1300; s.add(K.tube(0.0196, tubeR, z0, 0.3265, { ch: 0.0018, seg: 48 }), P);
    s.add(K.side([[0.1360, -0.0151], [0.1360, -0.0240, 0.004], [0.1560, -0.0420, 0.010], [0.1960, -0.0440, 0.010], [0.2900, -0.1010, 0.012], [0.3275, -0.1060, 0.003], [0.3275, 0.0150, 0.003], [0.3170, 0.0150, 0.003], [0.3170, -0.0151]], 0.0245, { bevel: 0.0036, bseg: 3, holes: [[[0.2180, -0.0265, 0.005], [0.3060, -0.0265, 0.007], [0.3060, -0.0850, 0.010], [0.2920, -0.0850, 0.012], [0.2180, -0.0405, 0.006]]] }), P);
    s.add(K.side([[0.2050, 0.0050], [0.3270, 0.0050], [0.3270, 0.0218, 0.002], [0.2380, 0.0218, 0.030]], 0.0290, { bevel: 0.0032, bseg: 4 }), P);
    // release lever, shroud bridge and friction lock
    s.add(K.side([[0.1420, -0.0265, 0.002], [0.1440, -0.0360, 0.003], [0.1830, -0.0405, 0.003], [0.1880, -0.0330, 0.002]], 0.0155, { bevel: 0.0016, bseg: 2, x: 0 }), M.rubber);
    s.add(K.side([[0.1470, -0.0390, 0.002], [0.1770, -0.0435, 0.002], [0.1790, -0.0480, 0.003], [0.1500, -0.0455, 0.003]], 0.0145, { bevel: 0.0014, bseg: 2 }), M.rubber);
    for (const x of [1, -1]) { s.add(K.pin(0.0058, 0.0018, -0.0385, 0.3130, { x: x * 0.0123, seg: 28, ch: 0.0005 }), M.steel); s.add(K.pin(0.0036, 0.0008, -0.0385, 0.3130, { x: x * 0.0130, seg: 24 }), M.rubber); s.add(K.pin(0.0024, 0.0016, -0.0320, 0.1600, { x: x * 0.0123, seg: 18 }), M.steel); }
    pad(-0.1075, 0.0225, 0.0315);
  } else if (O.stock === 'prs') { // fixed precision stock: adjustable cheek riser and length of pull
    s.add(K.tube(0.0205, tubeR, 0.0895, 0.2350, { ch: 0.0016, seg: 48 }), P);
    s.add(K.side([[0.0960, -0.0151], [0.0960, -0.0235, 0.006], [0.1500, -0.0265, 0.020], [0.2050, -0.0560, 0.030], [0.2450, -0.0930, 0.008], [0.3120, -0.0950, 0.004], [0.3120, 0.0175, 0.003], [0.2330, 0.0175, 0.003], [0.2330, -0.0151]], 0.0280, { bevel: 0.0040, bseg: 3, holes: [[[0.2380, -0.0350, 0.006], [0.2960, -0.0350, 0.006], [0.2960, -0.0760, 0.006], [0.2520, -0.0760, 0.010]]] }), P);
    s.add(K.side([[0.2000, 0.0080], [0.3125, 0.0080], [0.3125, 0.0170, 0.002], [0.2000, 0.0170, 0.002]], 0.0330, { bevel: 0.0022, bseg: 3 }), P);
    for (const z of [0.2270, 0.2890]) s.add(K.cyl(0.0042, 0.0150, 0.0275, { seg: 20 }), M.steel, { r: [-90, 0, 0], p: [0, 0, z] });
    s.add(K.front(half([[0.0182, 0.0196, 0.003], [0.0176, 0.0300, 0.008], [0.0070, 0.0348, 0.004]]), 0.2000, 0.3095, { bevel: 0.0034, bseg: 4, seg: 8 }), P);
    const wheel = (y, z, axis) => { s.add(K.lathe([[-0.0052, 0], [-0.0052, 0.0098], [-0.0044, 0.0106], [0.0044, 0.0106], [0.0052, 0.0098], [0.0052, 0]], { seg: 40 }), M.steel, { r: axis, p: [0, y, z] }); s.add(Array.from({ length: 24 }, (_, i) => K.xf(K.box(0.0012, 0.0012, 0.0088, { bevel: 0.0003, p: [0.0106, 0, 0] }), { r: [0, 0, i * 15] })), M.steel, { r: axis, p: [0, y, z] }); };
    s.add(K.box(0.0225, 0.0130, 0.0230, { bevel: 0.0008, p: [0, -0.0145, 0.2580] }), M.rubber); for (const x of [1, -1]) s.add(K.xf(K.lathe([[0, 0], [0, 0.0088], [0.0040, 0.0094], [0.0048, 0.0088], [0.0048, 0]], { seg: 36 }), { r: [0, 90 * x, 0], p: [x * 0.0136, -0.0100, 0.2580] }), M.steel), s.add(Array.from({ length: 20 }, (_, i) => K.xf(K.box(0.0036, 0.0012, 0.0012, { bevel: 0.0003, p: [x * 0.0160, 0.0092, 0] }), { r: [i * 18, 0, 0], p: [0, -0.0100, 0.2580] })), M.steel);
    wheel(-0.0550, 0.3180, [0, 0, 0]); for (const y of [-0.0180, -0.0850]) s.add(K.cyl(0.0038, 0.3080, 0.3270, { seg: 20, p: [0, y, 0] }), M.steel);
    s.add(K.side([[0.3235, -0.1040, 0.003], [0.3280, -0.1040, 0.001], [0.3280, 0.0200, 0.001], [0.3235, 0.0200, 0.003]], 0.0262, { bevel: 0.0014, bseg: 2 }), M.alu); pad(-0.1090, 0.0250, 0.0345, B + 0.0020);
    s.add(K.rail(0.0450, { z: 0.2790 }), M.alu, { r: [0, 0, 180], p: [0, -0.1000, 0] });
    for (const x of [1, -1]) { s.add(K.pin(0.0062, 0.0016, 0.0000, 0.3000, { x: x * 0.0141, seg: 28, ch: 0.0005 }), M.steel); s.add(K.pin(0.0040, 0.0008, 0.0000, 0.3000, { x: x * 0.0148, seg: 24 }), M.rubber); }
  } else { // LMT SOPMOD: sloping cheek weld with two watertight tubes
    const z0 = 0.1360, z1 = 0.3260; s.add(K.tube(0.0194, tubeR, z0, z1, { ch: 0.0016, seg: 48 }), P);
    const wedge = (t) => half([[0.0085, -0.0290 + t, 0.003], [0.0212, -0.0215 + t, 0.006], [0.0258, -0.0110 + t, 0.008], [0.0122, 0.0172, 0.006], [0.0050, 0.0196, 0.002]]);
    s.add(K.csg(K.front(wedge(0), z0 + 0.0140, z1, { bevel: 0.0022, bseg: 3 }), K.merge([K.cyl(0.0190, 0.10, z1 - 0.004, { ch: 0, seg: 40 })])), P);
    for (const x of [1, -1]) {
      s.add(K.xf(K.lathe([[z0 + 0.0060, 0], [z0 + 0.0060, 0.0082], [z0 + 0.0078, 0.0100], [z1, 0.0100], [z1, 0]], { seg: 36 }), { p: [x * 0.0192, -0.0140, 0] }), P);
      s.add(K.xf(K.lathe([[z0 + 0.0022, 0], [z0 + 0.0022, 0.0076], [z0 + 0.0034, 0.0088], [z0 + 0.0100, 0.0088], [z0 + 0.0100, 0]], { seg: 32 }), { p: [x * 0.0192, -0.0140, 0] }), M.rubber); s.add(K.box(0.0105, 0.0016, 0.0016, { bevel: 0.0005, p: [x * 0.0192, -0.0140, z0 + 0.0020] }), M.rubber);
      s.add(K.pin(0.0056, 0.0018, -0.0520, 0.3120, { x: x * 0.0115, seg: 28, ch: 0.0005 }), M.steel); s.add(K.pin(0.0036, 0.0008, -0.0520, 0.3120, { x: x * 0.0123, seg: 24 }), M.rubber);
    }
    // web down to the toe, with the open sling slot
    s.add(K.side([[0.1440, -0.0180], [0.1440, -0.0330, 0.004], [0.1720, -0.0400, 0.012], [0.2200, -0.0420, 0.020], [0.2980, -0.1030, 0.010], [z1, -0.1060, 0.003], [z1, -0.0180]], 0.0225, { bevel: 0.0034, bseg: 3, holes: [[[0.2660, -0.0450, 0.005], [0.2960, -0.0450, 0.005], [0.2960, -0.0720, 0.006], [0.2860, -0.0720, 0.006]]] }), P);
    s.add(K.side([[0.1500, -0.0360, 0.002], [0.1520, -0.0440, 0.003], [0.1850, -0.0480, 0.004], [0.1930, -0.0400, 0.003]], 0.0140, { bevel: 0.0016, bseg: 2 }), M.rubber); s.add(K.pin(0.0021, 0.0236, -0.0360, 0.1780), M.steel); s.add(K.cyl(0.0040, 0.0300, 0.0470, { seg: 24 }), M.steel, { r: [90, 0, 0], p: [0, 0, 0.1610] });
    pad(-0.1075, 0.0225, 0.0345);
  }
  return s;
}

/* ---------- magazines ---------- */
export function buildMagazine({ K, M, O, part, marks, stats }) {
  const kind = O.magazine, m = part('magazine', { pivot: [0, -0.045, -0.07] }), add0 = m.add.bind(m); m.add = (g, mat, t) => add0(soft(g, 0.35), mat, t); const zc = (D.MAG_Z[0] + D.MAG_Z[1]) / 2, y0 = -0.0122, bend = -0.072, kk = kind === 'pmag' ? 1.4 : 1.25, dz = (y) => (y < bend ? kk * (bend - y) ** 2 : 0);
  // curved band between two offsets (from the centre line, + = rear) and two heights
  const band = (a, b, ya, yb, n = 16) => { const P = (y, o) => { const sl = y < bend ? 2 * kk * (bend - y) : 0, l = Math.hypot(1, sl); return [zc - dz(y) + o / l, y - o * sl / l]; }, r = []; for (let i = 0; i <= n; i++) r.push(P(ya + (yb - ya) * i / n, a)); for (let i = n; i >= 0; i--) r.push(P(ya + (yb - ya) * i / n, b)); return r; };
  const plateAt = (y, o0, o1, h, w, bev) => { const sl = 2 * kk * (bend - y), ang = Math.atan(sl) * 180 / Math.PI; return K.xf(K.side([[o0, -h / 2, 0.002], [o1, -h / 2, 0.002], [o1, h / 2, 0.0008], [o0, h / 2, 0.0008]], w, { bevel: bev, bseg: 2 }), { r: [ang, 0, 0], p: [0, y, zc - dz(y)] }); };
  let gripY = -0.120, gripR = 0.020;
  const lips = (mat, w = 0.0222) => { // feed lips: open top with two curled walls, so the rounds sit visibly between them
    for (const s of [1, -1]) m.add(K.front([[s * w / 2, y0 - 0.0165], [s * w / 2, y0 - 0.0030, 0.003], [s * 0.0062, y0 + 0.0008, 0.0006], [s * 0.0056, y0 - 0.0006, 0.0004], [s * (w / 2 - 0.0014), y0 - 0.0042, 0.002], [s * (w / 2 - 0.0014), y0 - 0.0165]], zc - 0.0050, zc + 0.0285, { bevel: 0.0003 }), mat);
    for (const s of [1, -1]) m.add(K.side([[zc - 0.0298, y0 - 0.0165], [zc - 0.0298, y0 - 0.0085, 0.002], [zc - 0.0050, y0 - 0.0065, 0.002], [zc - 0.0050, y0 - 0.0165]], 0.0014, { x: s * (w / 2 - 0.0007), bevel: 0.0003 }), mat);
    m.add(K.box(w, 0.0140, 0.0013, { bevel: 0.0003, p: [0, y0 - 0.0098, zc + 0.0292] }), mat); m.add(K.box(w, 0.0072, 0.0013, { bevel: 0.0003, p: [0, y0 - 0.0128, zc - 0.0292] }), mat);
  };
  const yb = y0 - 0.0160;
  if (kind === 'drum') {
    const P = M.polymer; m.add(K.side(K.rect(zc - 0.0298, -0.0960, zc + 0.0298, yb), 0.0222, { bevel: 0.0022, bseg: 2 }), P); lips(P);
    const cy = -0.1370, R = 0.0525, za = zc - 0.0345, zb = zc + 0.0330;
    const shell = [...arc(0, cy, R, 62, -242, 56), [-0.0190, -0.0850, 0.004], [-0.0162, -0.0770, 0.002], [0.0162, -0.0770, 0.002], [0.0190, -0.0850, 0.004]];
    m.add(K.front(shell, za, zb, { bevel: 0.0042, bseg: 3 }), P); m.add(K.front(shell.map(([x, y, r]) => [x * 1.018, cy + (y - cy) * 1.018, r]), zc + 0.0030, zc + 0.0066, { bevel: 0.0012 }), P);
    // reinforcing ribs, rear round-count window, winding lever
    for (let i = 0; i < 9; i++) for (const z of [za - 0.0002, zb + 0.0002]) { if (z > 0 && i > 9) continue; m.add(K.xf(K.box(0.0026, 0.0185, 0.0020, { bevel: 0.0008, p: [0, 0.0370, z] }), { r: [0, 0, 60 + i * 30], p: [0, cy, 0] }), P); }
    m.add(K.lathe([[zb - 0.001, 0], [zb - 0.001, 0.0225], [zb + 0.0024, 0.0215], [zb + 0.0030, 0.0205], [zb + 0.0030, 0]], { seg: 44, p: [0, cy, 0] }), P); m.add(K.lathe([[za + 0.001, 0], [za + 0.001, 0.0235], [za - 0.0020, 0.0225], [za - 0.0026, 0.0215], [za - 0.0026, 0]], { seg: 44, p: [0, cy, 0] }), P);
    m.add(K.xf(K.box(0.0105, 0.0420, 0.0042, { bevel: 0.0015, p: [0, 0.0150, zb + 0.0050] }), { r: [0, 0, -38], p: [0, cy, 0] }), M.polymerFine); m.add(K.cyl(0.0068, zb + 0.002, zb + 0.0085, { seg: 32, p: [0, cy, 0] }), M.polymerFine);
    marks.add(m, 'D-60', [0, cy - 0.0290, zb + 0.0002], [0, 0, 0], 0.0062, { weight: 800 }); marks.add(m, '5.56×45 / 60', [0, cy - 0.0370, zb + 0.0002], [0, 0, 0], 0.0040);
    gripY = -0.137; gripR = 0.034;
  } else if (kind === 'pmag') {
    const P = M.polymer, end = -0.1865; m.add(K.side(band(-0.0298, 0.0298, yb, end), 0.0222, { bevel: 0.0026, bseg: 3 }), P); lips(P);
    m.add(K.side(band(-0.0306, 0.0306, -0.0760, end), 0.0240, { bevel: 0.0036, bseg: 3 }), P);
    m.add(K.side(band(-0.0322, -0.0240, -0.0765, end + 0.001), 0.0170, { bevel: 0.0030, bseg: 2 }), P);
    for (let i = 0; i < 9; i++) { const y = -0.1130 - i * 0.0076; m.add(K.side(band(-0.0292, 0.0288, y, y - 0.0040, 3), 0.0252, { bevel: 0.0009, bseg: 2 }), P); }
    for (const s of [1, -1]) { m.add(K.side(band(-0.0222, -0.0195, -0.0800, -0.1080, 6), 0.0008, { x: s * 0.0121, bevel: 0.0003 }), P); m.add(K.side(band(0.0170, 0.0197, -0.0800, -0.1080, 6), 0.0008, { x: s * 0.0121, bevel: 0.0003 }), P); }
    m.add(plateAt(end - 0.0025, -0.0355, 0.0335, 0.0098, 0.0292, 0.0022), P); m.add(plateAt(end - 0.0025, -0.0372, -0.0340, 0.0062, 0.0200, 0.0012), P);
    m.add(K.xf(K.cyl(0.0042, -0.0010, 0.0002, { ch: 0.0002, seg: 22 }), { r: [90, 0, 0], p: [0, end - 0.0082, zc - dz(end) + 0.002] }), M.polymerFine);
    marks.add(m, 'PMAG 30', [-0.01215, -0.0935, zc - 0.0010], [0, -90, 0], 0.0062, { weight: 800 }); marks.add(m, '5.56×45 NATO', [-0.01215, -0.1005, zc - 0.0010], [0, -90, 0], 0.0028);
    marks.add(m, '30 GEN M3', [0.01215, -0.0935, zc - 0.0010], [0, 90, 0], 0.0050, { weight: 800 }); gripY = -0.128; gripR = 0.0215;
  } else {
    const A = M.alu, end = -0.1845; m.add(K.side(band(-0.0298, 0.0298, yb, end, 18), 0.0203, { bevel: 0.0024, bseg: 3 }), A); lips(A, 0.0218);
    // pressed ribs: two long ones full length, short centre one, horizontal stop embossing
    for (const [a, b] of [[-0.0252, -0.0128], [0.0128, 0.0252]]) m.add(K.side(band(a, b, -0.0360, end + 0.007, 18), 0.0227, { bevel: 0.0013, bseg: 2 }), A);
    m.add(K.side(band(-0.0052, 0.0052, -0.0800, end + 0.007, 14), 0.0227, { bevel: 0.0013, bseg: 2 }), A);
    m.add(K.side(K.rect(-0.0592, -0.0375, -0.0462, -0.0296, 0.001), 0.0003, { x: -0.01140, bevel: 0 }), A);
    m.add(plateAt(end - 0.0008, -0.0322, 0.0322, 0.0024, 0.0238, 0.0006), A); m.add(plateAt(end + 0.0010, -0.0310, 0.0310, 0.0036, 0.0230, 0.0006), A); m.add(plateAt(end - 0.0021, -0.0130, 0.0110, 0.0010, 0.0130, 0.0004), A);
    for (const z of [-0.0225, 0.0215]) for (const s of [1, -1]) { const y = -0.0275; m.add(K.pin(0.0012, 0.0006, y, zc + z, { x: s * 0.0103, seg: 14 }), A); }
    marks.add(m, 'CAL. 5.56 MM', [-0.01142, -0.1130, zc + 0.0185 - dz(-0.113)], [0, -90, 0], 0.0018); marks.add(m, 'MADE IN U.S.A.', [-0.01142, -0.1158, zc + 0.0184 - dz(-0.1158)], [0, -90, 0], 0.0015);
  }
  // rounds between the lips, and the follower for the empty magazine
  const c = K.cartridge('556'), rounds = part('magRounds', { pivot: [0, y0, zc], parent: m });
  for (const [i, y] of [[0, y0 - 0.0052], [1, y0 - 0.0130]]) { const t = { p: [(i ? -1 : 1) * 0.0043, y, zc + 0.0283], r: [i ? 0 : 1.2, 0, 0] }; rounds.add(c.case, M.brass, t); rounds.add(c.bullet, M.copper, t); rounds.add(c.primer, M.brass, t); }
  const f = part('follower', { pivot: [0, y0 - 0.008, zc], parent: m }); f.add(K.box(0.0184, 0.0060, 0.0560, { bevel: 0.0012, p: [0, y0 - 0.0100, zc] }), kind === 'std' ? M.furniture : M.polymerFine); f.add(K.side([[zc - 0.022, y0 - 0.0075], [zc - 0.016, y0 - 0.0045, 0.002], [zc + 0.026, y0 - 0.0045, 0.001], [zc + 0.026, y0 - 0.0075]], 0.0078, { x: 0.0042, bevel: 0.0012 }), kind === 'std' ? M.furniture : M.polymerFine);
  return { mag: m, rounds, follower: f, gripY, gripR, gripZ: zc - dz(gripY) };
}
