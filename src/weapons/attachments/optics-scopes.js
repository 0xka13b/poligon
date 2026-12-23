// Magnified sights: ACOG class prismatic, 1-6x24 and 5-25x56 tubes, and the holographic + flip-to-side 3x magnifier.
import * as THREE from 'three';
import * as K from '../kit.js';
import { UP, RIGHT, LEFT, gear, slotCap, boltHead, clamp, qdLever, crossNut, dial, text, turret, capped, dull, ring, scale, FONT } from './optics-parts.js';
import { lens } from './optics-glass.js';
import { ocular } from './optics-lens.js';
import { buildHoloBody } from './optics-reflex.js';
import { damp, clamp as clip } from '../../core/math.js';
const TAN = (d) => Math.tan(d * Math.PI / 180);
/** open-ended barrel with real wall thickness: outer profile [[z, r]...] rear to front, bored to ri */
const shell = (P, ri, y, depthR = 0.03, depthF = 0.03) => { const a = P[0], b = P.at(-1), io = Array.isArray(ri) ? ri : [ri, ri]; return dull(K.lathe([[a[0], io[0]], ...P, [b[0], io[1]], [b[0] + depthF, io[1] - 0.0006], [b[0] + depthF, 0.0001], [a[0] - depthR, 0.0001], [a[0] - depthR, io[0] - 0.0006], [a[0], io[0]]], { seg: Math.round(Math.max(...P.map((q) => q[1])) * 2730), p: [0, y, 0], crease: 30 }), 0.45); };
const well = (r, z0, z1, y) => K.tube(r + 0.0004, r - 0.0002, z0, z1, { ch: 0.0001, seg: 56, p: [0, y, 0] });
/** screw thread look for diopters and objective threads */
const thread = (r, z0, z1, y, n) => { const P = [], st = (z1 - z0) / n; for (let i = 0; i < n; i++) P.push([z0 + st * i, r + 0.0004], [z0 + st * (i + 0.5), r - 0.0002]); P.push([z1, r + 0.0004], [z1, r + 0.0008], [z0, r + 0.0008], P[0]); return K.lathe(P, { seg: 40, p: [0, y, 0], crease: 30 }); };
const ZR = Math.PI * 150 / 180;

export function buildAcog({ M, state }) {
  const root = new THREE.Group(), p = new K.Part('optic'), H = 0.0388, eye = 0.1185, zo = 0.0605, zf = -0.0850;
  p.add(clamp(-0.0290, 0.0290, { w: 0.0172, top: 0.0090 }), M.alu); for (const z of [-0.0170, 0.0170]) { p.add(K.xf(K.merge([gear(0.0082, 24, 0.0009, 0, 0.0070), slotCap(0.0070, 0.0068, 0.0085, { slot: 0.0022 })]), { r: LEFT, p: [-0.0172, 0.0010, z] }), M.alu); p.add(K.xf(boltHead(0.0034, 0, 0.0012), { r: RIGHT, p: [0.0172, 0.0010, z] }), M.steel); }
  p.add(K.side([[-0.0270, 0.0085], [0.0270, 0.0085], [0.0250, 0.0125, 0.003], [0.0200, 0.0190, 0.004], [-0.0200, 0.0190, 0.004], [-0.0250, 0.0125, 0.003]], 0.0220, { bevel: 0.0014, holes: [{ c: [-0.013, 0.0135], r: 0.0026 }, { c: [0.013, 0.0135], r: 0.0026 }] }), M.alu);
  // forged body: round ocular, boxy prism housing hanging below the axis, waist, objective bell
  const S = (z, w, h, n, hb, dy = 0) => ({ p: [0, H + dy, z], w, h, n, hb });
  p.add(K.loft([S(0.0470, 0.0340, 0.0340, 2, 0.0170), S(0.0420, 0.0345, 0.0345, 2.1, 0.0173), S(0.0345, 0.0355, 0.0400, 3.4, 0.0212), S(0.0290, 0.0365, 0.0425, 5.5, 0.0226), S(-0.0120, 0.0365, 0.0425, 5.5, 0.0226), S(-0.0190, 0.0350, 0.0395, 4, 0.0208), S(-0.0290, 0.0325, 0.0335, 2.4, 0.0168), S(-0.0400, 0.0330, 0.0330, 2, 0.0165), S(-0.0500, 0.0364, 0.0364, 2, 0.0182)], { seg: 56, sub: 5, crease: 40 }), M.alu);
  p.add(shell([[0.0660, 0.0166], [0.0650, 0.0180], [0.0560, 0.0184], [0.0550, 0.0175], [0.0470, 0.0172]].map(([z, r]) => [z, r]), [0.0142, 0.0100], H, 0.0100, 0.001), M.alu); p.add(dull(K.lathe([[0.0562, 0.0150], [0.0562, 0.0184], [0.0572, 0.0190], [0.0605, 0.0190], [0.0655, 0.0172], [0.0668, 0.0162], [0.0668, 0.0152], [0.0562, 0.0150]], { p: [0, H, 0], seg: 52 }), 0), M.rubber);
  p.add(shell([[-0.0495, 0.0182], [-0.0560, 0.0196], [-0.0580, 0.0201], [-0.0820, 0.0203], [zf - 0.0012, 0.0197]], [0.0100, 0.0172], H, 0.001, 0.012), M.alu); p.add(well(0.0172, zf, zf + 0.0115, H), M.bore); p.add(thread(0.0170, zf + 0.0006, zf + 0.0040, H, 4), M.bore);
  // light-collecting fibre in its ribbed channel
  const yt = H + 0.0199; p.add(K.side([[-0.0800, yt - 0.0035], [0.0240, yt - 0.0035], [0.0225, yt + 0.0012, 0.001], [-0.0780, yt + 0.0012, 0.001]], 0.0096, { bevel: 0.0007 }), M.alu); p.add(K.cyl(0.0019, -0.0770, 0.0060, { p: [0, yt + 0.0018, 0], seg: 20, ch: 0.0008 }), M.fiber);
  for (const s of [-1, 1]) p.add(K.side([[-0.0790, yt + 0.0004], [0.0215, yt + 0.0004], [0.0200, yt + 0.0036, 0.001], [-0.0770, yt + 0.0036, 0.001]], 0.0015, { x: s * 0.0036, bevel: 0.0004 }), M.alu);
  for (const z of [-0.0740, -0.0500, -0.0260, -0.0020]) p.add(K.box(0.0086, 0.0016, 0.0042, { p: [0, yt + 0.0040, z], bevel: 0.0005 }), M.alu); p.add(K.box(0.0086, 0.0042, 0.0150, { p: [0, yt + 0.0020, 0.0135], bevel: 0.0009 }), M.alu);
  // adjusters: elevation behind the fibre, windage on the right; retaining wire
  p.add(capped(0.0066, 0.0078), M.alu, { r: UP, p: [0, yt + 0.0034, 0.0135] }); p.add(capped(0.0070, 0.0086), M.alu, { r: RIGHT, p: [0.0178, H + 0.0010, 0.0085] });
  p.add(K.pipe([[0.0070, yt + 0.0042, 0.0135], [0.0130, yt + 0.0010, 0.0185], [0.0200, H + 0.0110, 0.0165], [0.0215, H + 0.0085, 0.0085]], 0.0006, { seg: 26, rad: 6 }), M.rubber);
  text(p, '4×32  BDC 5.56', { p: [-0.01835, H + 0.0055, 0.0085], r: LEFT }, { h: 0.0034, opacity: 0.6 }); text(p, 'PRISM COMBAT SIGHT\nMADE FOR RANGE USE', { p: [-0.01835, H - 0.0035, 0.0085], r: LEFT }, { h: 0.0018, opacity: 0.5 }); p.build(root);
  const aim = K.anchor(root, 'aim', [0, H, eye]); root.add(lens(0.0170, zf + 0.0100, -0.0022, 'amber', { y: H }), lens(0.0142, zo + 0.0004, 0.0009, 'ocular', { y: H, order: 6 }));
  const L = ocular({ r: 0.0143, z: zo - eye, axis: aim, reach: eye - zf, reticle: 'acog', tanField: TAN(12.8), exit: () => 0.0040, state, day: 1.2, night: 0.6, tint: [0.90, 0.935, 0.92], mag: () => 4, mirage: 0.5, parallaxFree: 100 }); return { root, kind: 'scope', aim, height: H, lens: L, update() {} };
}

/** shared layout of the two tube scopes */
function rotor(root, name, z, H) { const g = new K.Part(name, { pivot: [0, H, z] }); return { part: g, done(...extra) { g.build(root); g.group.userData.moves = true; for (const e of extra) g.group.add(e); return g.group; } }; }
const zoomAngle = (m, lo, hi) => Math.log(clip(m, lo, hi) / lo) / Math.log(hi / lo) * ZR;
const zoomDial = (r, h, list, lo, hi) => dial(r, h, 0, (x, W, Hh) => { x.font = FONT(Hh * 0.62); for (const m of list) { const px = (0.5 + zoomAngle(m, lo, hi) / (2 * Math.PI)) * W; x.fillText(String(m), px, Hh * 0.62); x.fillRect(px - 2.5, 0, 5, Hh * 0.22); } });

export function buildLpvo({ M, state }) {
  const root = new THREE.Group(), p = new K.Part('optic'), H = 0.0381, eye = 0.1720, zo = 0.0820, R = 0.0150, zf = -0.1860;
  // one-piece cantilever mount
  p.add(clamp(-0.0420, 0.0300, { top: 0.0090 }), M.alu); p.add(K.side([[-0.0880, 0.0066, 0.002], [0.0300, 0.0066], [0.0300, 0.0110, 0.002], [0.0060, 0.0122, 0.004], [-0.0840, 0.0122, 0.003], [-0.0880, 0.0095, 0.002]], 0.0262, { bevel: 0.0010, holes: [[[-0.0640, 0.0078, 0.001], [-0.0480, 0.0078, 0.001], [-0.0480, 0.0108, 0.001], [-0.0640, 0.0108, 0.001]]] }), M.alu);
  for (const [a, b] of [[0.0060, 0.0250], [-0.0830, -0.0640]]) { const q = ring(R, H, a, b, { foot: 0.0120, base: 0.0118 }); p.add(q.body, M.alu); p.add(q.screws, M.steel); }
  for (const z of [-0.0300, 0.0160]) { p.add(crossNut(0.0165, 0, z), M.steel); p.add(K.xf(boltHead(0.0032, 0, 0.0014), { r: LEFT, p: [-0.0165, 0, z] }), M.steel); }
  // tube
  p.add(shell([[0.0860, 0.0212], [0.0852, 0.0220], [0.0650, 0.0222], [0.0640, 0.0212], [0.0620, 0.0212], [0.0600, 0.0220], [0.0545, 0.0214], [0.0530, 0.0200], [0.0300, 0.0190], [0.0275, R], [0.001, R]], [0.0204, 0.0010], H, 0.0050, 0.001), M.alu); p.add(K.tube(0.0226, 0.0202, 0.0740, 0.0868, { p: [0, H, 0], ch: 0.0010, seg: 64 }), M.rubber); p.add(gear(0.0226, 60, 0.0005, 0.0660, 0.0725, { hole: 0.0200 }), M.alu, { p: [0, H, 0] });
  p.add(shell([[-0.0300, R], [-0.1420, R], [-0.1460, 0.0166], [-0.1840, 0.0170], [zf, 0.0163]], [0.0010, 0.0134], H, 0.001, 0.0120), M.alu); p.add(well(0.0134, zf + 0.0002, zf + 0.0115, H), M.bore); p.add(thread(0.0132, zf + 0.0006, zf + 0.0046, H, 5), M.bore);
  // turret saddle
  p.add(K.front([[-0.0150, H - 0.0135, 0.006], [0.0150, H - 0.0135, 0.006], [0.0178, H - 0.0080, 0.004], [0.0178, H + 0.0090, 0.004], [0.0120, H + 0.0172, 0.004], [-0.0120, H + 0.0172, 0.004], [-0.0178, H + 0.0090, 0.004], [-0.0178, H - 0.0080, 0.004]], -0.0310, 0.0020, { bevel: 0.0022, bseg: 2 }), M.alu);
  p.add(K.cyl(0.0126, 0, 0.0030, { ch: 0.0008 }), M.alu, { r: RIGHT, p: [0.0172, H, -0.0145] }); p.add(capped(0.0118, 0.0120), M.alu, { r: RIGHT, p: [0.0200, H, -0.0145] }); p.add(K.cyl(0.0128, 0, 0.0040, { ch: 0.0008 }), M.alu, { r: LEFT, p: [-0.0172, H, -0.0145] });
  text(p, '1–6×24  FFP  MIL', { p: [-0.01515, H + 0.0002, -0.1180], r: LEFT }, { h: 0.0032, opacity: 0.55 }); text(p, 'CANTILEVER 30 MM', { p: [-0.0132, 0.0094, -0.0180], r: LEFT }, { h: 0.0022, opacity: 0.45 });
  text(p, '•', { p: [0, H + 0.0203, 0.0522], r: UP }, { h: 0.0034, opacity: 0.9 });
  p.add(K.merge([gear(0.0118, 28, 0.0008, 0, 0.0085), slotCap(0.0096, 0.0083, 0.0100, { slot: 0.0022 })]), M.alu, { r: LEFT, p: [-0.0212, H, -0.0145] }); p.build(root); // illumination knob
  const T = turret(0.0118, 0.0160, { teeth: 40, marks: 50, every: 5, label: (i) => (i ? i : 0) }), el = new K.Part('elevation', { pivot: [0, H + 0.0170, -0.0145] }); el.add(T.body, M.alu, { r: UP, p: [0, H + 0.0170, -0.0145] }); el.add(T.cap, M.alu, { r: UP, p: [0, H + 0.0170, -0.0145] }); el.build(root); el.group.userData.moves = true; const eg = new THREE.Group(); eg.rotation.x = -Math.PI / 2; eg.add(T.dial()); el.group.add(eg);
  const z = rotor(root, 'power', 0.0415, H); z.part.add(K.merge([gear(0.0214, 54, 0.0006, 0.0330, 0.0430, { hole: 0.0170, duty: 0.6 }), K.tube(0.0209, 0.0180, 0.0428, 0.0498, { seg: 64 })]), M.alu, { p: [0, H, 0] });
  const lever = K.front([[-0.0052, 0.0195], [0.0052, 0.0195], [0.0036, 0.0250, 0.002], [0.0026, 0.0350, 0.0018], [-0.0026, 0.0350, 0.0018], [-0.0036, 0.0250, 0.002]], 0.0335, 0.0425, { bevel: 0.0008 }); z.part.add(lever, M.alu, { r: [0, 0, 118], p: [0, H, 0] });
  const zd = zoomDial(0.0209, 0.0058, [1, 1.5, 2, 3, 4, 5, 6], 1, 6); zd.position.z = 0.0464 - 0.0415; const pow = z.done(zd);
  const aim = K.anchor(root, 'aim', [0, H, eye]); root.add(lens(0.0134, zf + 0.0100, -0.0016, 'green', { y: H }), lens(0.0204, zo + 0.0004, 0.0012, 'ocular', { y: H, order: 6 }));
  const L = ocular({ r: 0.0205, z: zo - eye, axis: aim, reach: eye - zf, reticle: 'lpvo', tanField: TAN(12), exit: (m) => Math.min(0.0055, 0.0120 / m + 0.0008), state, day: 1.25, night: 0.55, mag: () => clip(state.zoomNow, 1, 6), mirage: 0.7, parallaxFree: 100 });
  let e = 0; return { root, kind: 'scope', aim, height: H, lens: L, update(dt) { pow.rotation.z = -zoomAngle(state.zoomNow, 1, 6); e = damp(e, state.zeroNow / 100 * 0.5, 14, dt); el.group.rotation.y = e; } };
}

export function buildSniper({ M, state }) {
  const root = new THREE.Group(), p = new K.Part('optic'), H = 0.0385, eye = 0.1920, zo = 0.1000, R = 0.0170, zf = -0.2050, zs = -0.2720;
  p.add(clamp(-0.0860, 0.0320, { top: 0.0092, w: 0.0172 }), M.alu); p.add(K.box(0.0262, 0.0050, 0.1160, { p: [0, 0.0098, -0.0270], bevel: 0.0010 }), M.alu);
  for (const [a, b] of [[0.0080, 0.0300], [-0.0840, -0.0620]]) { const q = ring(R, H, a, b, { foot: 0.0126, base: 0.0118 }); p.add(q.body, M.alu); p.add(q.screws, M.steel); }
  for (const z of [-0.0730, -0.0270, 0.0190]) { p.add(crossNut(0.0172, 0, z), M.steel); p.add(K.xf(boltHead(0.0032, 0, 0.0014), { r: LEFT, p: [-0.0172, 0, z] }), M.steel); }
  p.add(shell([[0.1050, 0.0216], [0.1042, 0.0226], [0.0790, 0.0230], [0.0775, 0.0222], [0.0750, 0.0222], [0.0735, 0.0232], [0.0655, 0.0228], [0.0640, 0.0208], [0.0420, 0.0200], [0.0385, R], [-0.0030, R]], [0.0210, 0.0010], H, 0.0060, 0.001), M.alu); p.add(K.tube(0.0236, 0.0207, 0.0900, 0.1058, { p: [0, H, 0], ch: 0.0012, seg: 72 }), M.rubber); p.add(gear(0.0235, 66, 0.0005, 0.0800, 0.0870, { hole: 0.0205 }), M.alu, { p: [0, H, 0] });
  p.add(shell([[-0.0440, R], [-0.1040, R], [-0.1080, 0.0176], [-0.1420, 0.0300], [-0.1470, 0.0311], [-0.1980, 0.0311], [-0.1985, 0.0303], [-0.2010, 0.0303], [zf, 0.0303]], [0.0010, 0.0284], H, 0.001, 0.0070), M.alu);
  p.add(K.tube(0.0312, 0.0291, zs, -0.2012, { p: [0, H, 0], ch: 0.0009, seg: 80 }), M.alu); p.add(well(0.0291, zs + 0.0010, -0.2020, H), M.bore); p.add(thread(0.0289, zs + 0.0020, -0.2060, H, 15), M.bore);
  p.add(K.front([[-0.0165, H - 0.0165, 0.006], [0.0165, H - 0.0165, 0.006], [0.0208, H - 0.0090, 0.005], [0.0208, H + 0.0100, 0.005], [0.0140, H + 0.0198, 0.005], [-0.0140, H + 0.0198, 0.005], [-0.0208, H + 0.0100, 0.005], [-0.0208, H - 0.0090, 0.005]], -0.0450, -0.0020, { bevel: 0.0026, bseg: 2 }), M.alu);
  text(p, '5–25×56  FFP', { p: [-0.03125, H, -0.1720], r: LEFT }, { h: 0.0034, opacity: 0.55 }); text(p, 'UP →   0.1 MRAD / CLICK', { p: [0, H + 0.0199, -0.0060], r: [-90, 0, 0] }, { h: 0.0017, opacity: 0.6 });
  text(p, '•', { p: [0, H + 0.0210, 0.0632], r: UP }, { h: 0.0036, opacity: 0.9 });
  // only the elevation turret turns; the others are part of the body
  const fixed = (r, h, pos, rot, opt) => { const T = turret(r, h, opt), k = rot.map((d) => d * Math.PI / 180), d = T.dial(); p.add([T.body, T.cap], M.alu, { r: rot, p: pos }); d.geometry.rotateY(k[1]); p.mesh(d, { p: pos }); };
  const mk = (name, r, h, pos, rot, opt) => { const T = turret(r, h, opt), q = new K.Part(name, { pivot: pos }); q.add([T.body, T.cap], M.alu, { r: rot, p: pos }); q.build(root); q.group.userData.moves = true; const g = new THREE.Group(); g.rotation.set(...rot.map((d) => d * Math.PI / 180)); g.add(T.dial()); q.group.add(g); return q.group; };
  const el = mk('elevation', 0.0162, 0.0285, [0, H + 0.0194, -0.0235], UP, { marks: 100, every: 10, skirt: 0.0078, teeth: 52 }); fixed(0.0140, 0.0215, [0.0204, H, -0.0235], RIGHT, { marks: 100, every: 10, skirt: 0.0066, teeth: 46, label: (i) => (i <= 5 ? i : 10 - i) });
  fixed(0.0150, 0.0165, [-0.0204, H, -0.0235], LEFT, { marks: 10, every: 1, skirt: 0.0070, teeth: 46, label: (i) => ['25', '50', '75', '100', '150', '200', '300', '500', '800', '∞'][i] }); fixed(0.0098, 0.0100, [-0.0366, H, -0.0235], LEFT, { marks: 12, every: 1, skirt: 0.0040, teeth: 30, label: (i) => (i ? i : '•') }); p.build(root);
  const z = rotor(root, 'power', 0.0520, H); z.part.add(K.merge([gear(0.0226, 58, 0.0007, 0.0435, 0.0545, { hole: 0.0180, duty: 0.6 }), K.tube(0.0220, 0.0190, 0.0543, 0.0620, { seg: 64 })]), M.alu, { p: [0, H, 0] }); z.part.add(K.front([[-0.0046, 0.0205], [0.0046, 0.0205], [0.0030, 0.0290, 0.002], [-0.0030, 0.0290, 0.002]], 0.0440, 0.0540, { bevel: 0.0010 }), M.alu, { r: [0, 0, 118], p: [0, H, 0] });
  const zd = zoomDial(0.0220, 0.0064, [5, 7, 10, 15, 20, 25], 5, 25); zd.position.z = 0.0583 - 0.0520; const pow = z.done(zd);
  const aim = K.anchor(root, 'aim', [0, H, eye]); root.add(lens(0.0286, zf + 0.0050, -0.0032, 'violet', { y: H }), lens(0.0210, zo + 0.0004, 0.0013, 'ocular', { y: H, order: 6 }));
  const L = ocular({ r: 0.0211, z: zo - eye, axis: aim, reach: eye - zf, reticle: 'sniper', tanField: TAN(12.2), exit: (m) => Math.min(0.0050, 0.0280 / m + 0.0011), state, day: 1.1, night: 0.5, mag: () => clip(state.zoomNow, 5, 25), mirage: 1 });
  let e = 0; return { root, kind: 'scope', aim, height: H, lens: L, update(dt) { pow.rotation.z = -zoomAngle(state.zoomNow, 5, 25); e = damp(e, state.zeroNow / 100 * 0.42, 14, dt); el.rotation.y = e; } };
}

export function buildHolo3x({ M, state }) {
  const root = new THREE.Group(), H = 0.0410, eye = 0.1620, zo = 0.1060, aim = K.anchor(root, 'aim', [0, H, eye]); buildHoloBody(root, { M, state, dz: -0.0460, aim });
  // fixed half of the flip mount
  const b = new K.Part('magBase'), HX = 0.0205, HY = 0.0125; b.add(clamp(0.0350, 0.0790, { w: 0.0172, top: 0.0085 }), M.alu); const q = qdLever(-0.0172, -0.0002, 0.0460, 0.0340); b.add([q.lever, q.pin], M.steel); b.add(crossNut(0.0172, -0.0004, 0.0460, 1, 0.0054), M.steel);
  for (const z of [0.0395, 0.0745]) b.add(K.front([[0.0080, 0.0080], [0.0170, 0.0060], [0.0245, 0.0085, 0.002], [0.0255, 0.0140, 0.004], [HX, 0.0175, 0.003], [0.0150, 0.0135, 0.003], [0.0080, 0.0100]], z - 0.0040, z + 0.0040, { bevel: 0.0008 }), M.alu); b.build(root);
  // swinging half: arm, clamp ring and the 3x tube
  const m = new K.Part('magnifier', { pivot: [HX, HY, 0] }), S = (P) => shell(P, [0.0126, 0.0128], H, 0.0050, 0.0075);
  m.add(K.cyl(0.0052, 0.0440, 0.0700, { p: [HX, HY, 0], ch: 0.0006, seg: 28 }), M.alu); m.add(K.cyl(0.0021, 0.0345, 0.0800, { p: [HX, HY, 0], ch: 0.0004, seg: 18 }), M.steel);
  m.add(K.front([[-0.0130, 0.0100, 0.001], [0.0140, 0.0100, 0.002], [HX + 0.0030, HY - 0.0040, 0.003], [HX + 0.0045, HY + 0.0040, 0.003], [0.0168, 0.0240, 0.004], [0.0150, 0.0300], [-0.0150, 0.0300], [-0.0140, 0.0170, 0.003]], 0.0445, 0.0695, { bevel: 0.0010 }), M.alu);
  m.add(S([[0.1040, 0.0176], [0.1030, 0.0186], [0.0890, 0.0188], [0.0878, 0.0178], [0.0760, 0.0176], [0.0750, 0.0166], [0.0400, 0.0166], [0.0390, 0.0178], [0.0330, 0.0184], [0.0180, 0.0184], [0.0168, 0.0174]]), M.alu); m.add(gear(0.0193, 48, 0.0007, 0.0790, 0.0868, { hole: 0.0160 }), M.alu, { p: [0, H, 0] }); m.add(dull(K.lathe([[0.0980, 0.0126], [0.0980, 0.0186], [0.0990, 0.0193], [0.1030, 0.0193], [0.1100, 0.0166], [0.1115, 0.0154], [0.1115, 0.0142], [0.1068, 0.0127], [0.0980, 0.0126]], { p: [0, H, 0], seg: 52 }), 0), M.rubber); m.add(gear(0.0190, 40, 0.0006, 0.0200, 0.0290, { hole: 0.0160 }), M.rubber, { p: [0, H, 0] }); m.add(well(0.0128, 0.0170, 0.0240, H), M.bore);
  m.add(K.tube(0.0200, 0.0160, 0.0470, 0.0670, { p: [0, H, 0], ch: 0.0008, seg: 56 }), M.alu); for (const z of [0.0520, 0.0620]) m.add(K.xf(boltHead(0.0024, 0, 0.0014), { r: LEFT, p: [-0.0195, H, z] }), M.steel); m.add(capped(0.0052, 0.0050), M.alu, { r: UP, p: [0, H + 0.0176, 0.0720] });
  text(m, '3×  MAGNIFIER G33', { p: [-0.01685, H, 0.0590 + 0.0125], r: LEFT }, { h: 0.0024, opacity: 0.5 });
  const axis = new THREE.Object3D(); axis.name = '@magAxis'; m.mesh(axis, { p: [0, H, eye] }); m.mesh(lens(0.0128, 0, -0.0012, 'green'), { p: [0, H, 0.0230] }); m.mesh(lens(0.0126, 0, 0.0008, 'ocular', { order: 6 }), { p: [0, H, zo + 0.0004] }); m.build(root); m.group.userData.moves = true;
  let flip = state.zoomNow > 2 ? 1 : 0, v = 0, first = true;
  const L = ocular({ r: 0.0127, z: zo - eye, axis, reach: eye - 0.0168, reticle: 'holo', tanField: TAN(11.6), exit: () => 0.0042, state, day: 1.6, night: 0.7, tint: [0.92, 0.94, 0.92], mag: () => 3, on: () => flip > 0.35, mirage: 0.4 });
  return { root, get kind() { return flip > 0.5 ? 'scope' : 'holo'; }, aim, height: H, lens: L, get flip() { return flip; }, magnifier: m.group,
    update(dt) { // sprung hinge with a hard stop: it snaps over centre and rattles once
      const to = state.zoomNow > 2 ? 1 : 0; if (first) { flip = to; first = false; } for (let i = 0, n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; i < n; i++) { v += ((to - flip) * 520 - v * 26) * h; flip += v * h; if (flip > 1) { flip = 1; v *= -0.22; } if (flip < 0) { flip = 0; v *= -0.22; } }
      m.group.rotation.z = -(1 - flip) * 106 * Math.PI / 180; } };
}
