// Non-magnified sights: T-2 class micro dot, EXPS3 class holographic, RMR class open reflex.
import * as THREE from 'three';
import * as K from '../kit.js';
import { UP, RIGHT, LEFT, gear, slotCap, boltHead, clamp, qdLever, crossNut, dial, text, FONT } from './optics-parts.js';
import { lens, pane } from './optics-glass.js';
import { reflex } from './optics-reticle.js';
const disc = (r, y, z) => new THREE.CircleGeometry(r, 48).translate(0, y, z), paneGeo = (s, z) => new THREE.ShapeGeometry(s, 16).translate(0, 0, z);

export function buildT2({ M, state }) {
  const root = new THREE.Group(), p = new K.Part('optic'), H = 0.0399, R = 0.0128, r = 0.0106, rf = 0.0118, F = -0.034, B = 0.030;
  // one-piece lower-1/3 mount: rail clamp, waisted riser, saddle
  p.add(clamp(-0.021, 0.021, { top: 0.0072 }), M.alu);
  p.add(K.side([[-0.0205, 0.0065], [0.0205, 0.0065], [0.0205, 0.0095, 0.002], [0.0135, 0.0150, 0.006], [0.0135, 0.0225, 0.004], [0.0185, 0.0268, 0.001], [0.0185, 0.0282], [-0.0185, 0.0282], [-0.0185, 0.0268, 0.001], [-0.0150, 0.0225, 0.004], [-0.0150, 0.0150, 0.006], [-0.0205, 0.0095, 0.002]], 0.0245, { bevel: 0.0011, holes: [[[-0.0085, 0.0115, 0.003], [0.0075, 0.0115, 0.003], [0.0055, 0.0215, 0.003], [-0.0065, 0.0215, 0.003]]] }), M.alu);
  p.add([crossNut(0.0165, -0.0002, -0.010), crossNut(0.0165, -0.0002, 0.010)], M.steel); for (const z of [-0.010, 0.010]) p.add(K.xf(boltHead(0.0030, 0, 0.0014), { r: LEFT, p: [-0.0165, -0.0002, z] }), M.steel);
  // tube and the squarish body that grows out of it
  const T = (P) => K.lathe(P, { seg: 64, p: [0, H, 0] });
  p.add(T([[F, rf], [F, R + 0.0010], [F + 0.0008, R + 0.0018], [F + 0.0085, R + 0.0018], [F + 0.0098, R + 0.0002], [B - 0.0098, R + 0.0002], [B - 0.0085, R + 0.0014], [B - 0.0008, R + 0.0014], [B, R + 0.0006], [B, r], [B - 0.003, r], [F + 0.003, rf], [F, rf]]), M.alu);
  p.add(K.front([[-0.0140, 0.0258], [0.0140, 0.0258], [0.0152, 0.0330, 0.004], [0.0152, 0.0465, 0.006], [0.0090, 0.0545, 0.004], [-0.0090, 0.0545, 0.004], [-0.0147, 0.0465, 0.006], [-0.0147, 0.0330, 0.004]], -0.0215, 0.0165, { bevel: 0.0014, holes: [{ c: [0, H], r: 0.0117 }] }), M.alu);
  p.add(K.lathe([[F + 0.004, rf - 0.0002], [B - 0.004, r - 0.0002], [B - 0.004, r + 0.0003], [F + 0.004, rf + 0.0003], [F + 0.004, rf - 0.0002]], { seg: 40, p: [0, H, 0] }), M.bore);
  for (const [z, r1] of [[F + 0.0030, rf], [B - 0.0030, r]]) p.add(K.tube(r1 + 0.0004, r1 - 0.0004, z - 0.0009, z + 0.0009, { p: [0, H, 0], seg: 48, ch: 0.0002 }), M.bore);
  // turret caps: elevation on top, windage on the left; the battery and brightness knob on the right
  const cap = K.merge([gear(0.0077, 26, 0.0005, 0, 0.0062), slotCap(0.0066, 0.0060, 0.0076, { slot: 0.0018 })]);
  p.add(cap, M.alu, { r: UP, p: [0, 0.0540, -0.0035] }); p.add(K.cyl(0.0087, 0, 0.0016), M.alu, { r: UP, p: [0, 0.0535, -0.0035] });
  p.add(cap, M.alu, { r: LEFT, p: [-0.0147, H, -0.0035], s: 0.86 });
  p.add(K.cyl(0.0112, 0, 0.0030, { ch: 0.0006 }), M.alu, { r: RIGHT, p: [0.0148, H, -0.0035] });
  // thin lanyard strap that keeps the caps
  p.add(K.pipe([[0.004, 0.0552, -0.0118], [0.0115, 0.0532, -0.0135], [0.0165, 0.0480, -0.0130]], 0.0007, { seg: 20, rad: 6 }), M.rubber);
  const kr = 0.0103; p.add(K.merge([gear(kr, 20, 0.0007, 0, 0.0070, { duty: 0.6 }), slotCap(0.0078, 0.0068, 0.0084, { slot: 0.0020 })]), M.alu, { r: RIGHT, p: [0.0178, H, -0.0035] });
  const d = dial(kr - 0.0008, 0.0036, 0.0085 - 0.0002, (x, W, h) => { x.font = FONT(h * 0.8); ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '•'].forEach((s, i) => x.fillText(s, (i + 0.5) / 12 * W, h * 0.52)); }, { W: 1024 });
  d.scale.setScalar(1.06); d.scale.z = 1; p.mesh(d, { p: [0.0178 - 0.0060, H, -0.0035], r: RIGHT }); text(p, 'MICRO T-2\n2 MOA', { p: [-0.0148, 0.0318, 0.0075], r: LEFT }, { h: 0.0021, opacity: 0.6 }); p.build(root);
  const G = [lens(rf, F + 0.0032, -0.0009, 'reflex', { y: H, order: 4 }), lens(r, B - 0.0032, 0.0006, 'reflexIn', { y: H, order: 5 })]; root.add(...G);
  const aim = K.anchor(root, 'aim', [0, H, 0.118]); root.add(reflex(disc(rf, H, F + 0.0036), aim, { moa: 2, state }));
  return { root, kind: 'dot', aim, height: H, update() {} };
}

/** EXPS3 body. dz shifts it along the rail (the magnifier combo pushes it forward). */
export function buildHoloBody(root, { M, state, dz = 0, aim }) {
  const p = new K.Part('holo'), H = 0.0410, W = 0.0305, Hw = 0.0224, zA = -0.0315, zB = 0.0165; // window opening, hood z range
  const win = K.rect(-W / 2, H - Hw / 2, W / 2, H + Hw / 2, 0.0036), Z = (z) => z + dz;
  p.add(clamp(Z(-0.0480), Z(0.0440), { w: 0.0178, top: 0.0085, drop: 0.0080 }), M.alu);
  // electronics tray with sloped shoulders and the transverse battery tube at the front
  p.add(K.side([[Z(-0.0500), 0.0080, 0.001], [Z(0.0455), 0.0080, 0.001], [Z(0.0455), 0.0205, 0.003], [Z(0.0400), 0.0272, 0.004], [Z(-0.0440), 0.0272, 0.004], [Z(-0.0500), 0.0215, 0.004]], 0.0420, { bevel: 0.0016 }), M.alu);
  p.add(K.pin(0.0098, 0.0475, 0.0165, Z(-0.0445), { ch: 0.001, seg: 40 }), M.alu);
  p.add(K.xf(K.merge([gear(0.0092, 22, 0.0007, 0, 0.0052), slotCap(0.0080, 0.0050, 0.0068, { slot: 0.0022 })]), { r: RIGHT, p: [0.0236, 0.0165, Z(-0.0445)] }), M.alu);
  // hood: a separate armoured shell bolted over the prism housing
  const hood = (z0, z1, g) => K.front([[-0.0232 - g, 0.0180], [0.0232 + g, 0.0180], [0.0232 + g, 0.0525, 0.0025], [0.0168 + g, 0.0600 + g, 0.0025], [-0.0168 - g, 0.0600 + g, 0.0025], [-0.0232 - g, 0.0525, 0.0025]], z0, z1, { bevel: 0.0011, holes: [win] });
  const shell = hood(Z(zA), Z(zB), 0), q0 = shell.attributes.position, mid = Z((zA + zB) / 2); // both ends rake back towards the roof, like the real hood
  for (let i = 0; i < q0.count; i++) { const z = q0.getZ(i), y = q0.getY(i) - 0.0180; q0.setZ(i, z > mid ? z - y * 0.20 : z + y * 0.09); } K.weightedNormals(shell);
  p.add(shell, M.alu);
  p.add(K.front([[-0.0150, 0.0592, 0.001], [0.0150, 0.0592, 0.001], [0.0130, 0.0618, 0.001], [-0.0130, 0.0618, 0.001]], Z(zA + 0.0120), Z(zB - 0.0130), { bevel: 0.0007 }), M.alu);
  p.add(K.front(K.rect(-W / 2 - 0.0016, H - Hw / 2 - 0.0016, W / 2 + 0.0016, H + Hw / 2 + 0.0016, 0.004), Z(zA + 0.0125), Z(zB - 0.0110), { holes: [K.rect(-W / 2 + 0.0005, H - Hw / 2 + 0.0005, W / 2 - 0.0005, H + Hw / 2 - 0.0005, 0.0034)], bevel: 0.0002 }), M.bore);
  for (const s of [-1, 1]) { const r = s > 0 ? RIGHT : LEFT; for (const [y, z] of [[0.0310, -0.0205], [0.0310, 0.0100], [0.0480, -0.0100]]) p.add(K.xf(boltHead(0.0026, 0, 0.0014), { r, p: [s * 0.0231, y, Z(z)] }), M.steel); p.add(K.side([[Z(-0.0270), 0.0195, 0.002], [Z(0.0150), 0.0195, 0.002], [Z(0.0150), 0.0245, 0.002], [Z(-0.0270), 0.0245, 0.002]], 0.0014, { x: s * 0.0236, bevel: 0.0004 }), M.alu); }
  // side buttons with the NV key between the arrows, lever and pin of the QD base
  const pad = K.side([[Z(0.0120), 0.0098, 0.002], [Z(0.0430), 0.0098, 0.002], [Z(0.0430), 0.0202, 0.002], [Z(0.0120), 0.0202, 0.002]], 0.0016, { x: -0.0215, bevel: 0.0005 }); p.add(pad, M.rubber);
  for (const z of [0.0170, 0.0275, 0.0380]) p.add(K.xf(K.cyl(z === 0.0275 ? 0.0030 : 0.0038, 0, 0.0016, { ch: 0.0005, seg: 28 }), { r: LEFT, p: [-0.0220, 0.0150, Z(z)] }), M.rubber);
  text(p, '▲', { p: [-0.02365, 0.0150, Z(0.0170)], r: LEFT }, { h: 0.0032, opacity: 0.8 }); text(p, 'NV', { p: [-0.02365, 0.0150, Z(0.0275)], r: LEFT }, { h: 0.0026, opacity: 0.8 }); text(p, '▼', { p: [-0.02365, 0.0150, Z(0.0380)], r: LEFT }, { h: 0.0032, opacity: 0.8 });
  text(p, 'EXPS3-0  HOLOGRAPHIC\nLASER CLASS II  1 MOA / 68 MOA', { p: [0.02125, 0.0140, Z(0.0140)], r: RIGHT }, { h: 0.0019, opacity: 0.55 });
  const q = qdLever(-0.0178, -0.0002, Z(-0.0180), 0.0460); p.add(q.lever, M.steel); p.add(q.pin, M.steel); p.add(crossNut(0.0178, -0.0004, Z(-0.0180), 1, 0.0058), M.steel);
  for (const z of [-0.004, 0.006]) p.add(K.xf(slotCap(0.0030, 0, 0.0009, { slot: 0.0011 }), { r: RIGHT, p: [0.0210, 0.0222, Z(z + 0.030)] }), M.steel); // windage and elevation screws
  p.build(root);
  const s = K.shape(win), a = Z(zA + 0.0135), b = Z(zB - 0.0125); root.add(pane(s, a, 'holo', { order: 4 }), pane(s, b, 'holo', { order: 5 }));
  const ret = reflex(paneGeo(s, a + 0.0004), aim, { moa: 1, holo: true, state }); root.add(ret); return { height: H, reticle: ret };
}
export function buildHolo(o) {
  const root = new THREE.Group(), aim = K.anchor(root, 'aim', [0, 0.0410, 0.128]); const b = buildHoloBody(root, { ...o, aim }); return { root, kind: 'holo', aim, height: b.height, update() {} };
}

export function buildRMR({ M, spec, state }) {
  const root = new THREE.Group(), p = new K.Part('optic'), side = !!spec?.sidearm, y0 = side ? 0 : 0.0095, L = 0.0225, W = 0.0148, H = y0 + 0.0158;
  if (!side) { p.add(clamp(-0.019, 0.019, { top: 0.0098 }), M.alu); p.add(crossNut(0.0165, 0, 0, 1, 0.0056), M.steel); p.add(K.xf(boltHead(0.0030, 0, 0.0014), { r: LEFT, p: [-0.0165, 0, 0] }), M.steel); }
  else p.add(K.top(K.rect(-0.0132, -L + 0.001, 0.0132, L - 0.001, 0.003), -0.0016, 0.0002, { bevel: 0.0003 }), M.steel); // sealing plate let into the slide
  const w = K.rect(-0.0104, y0 + 0.0077, 0.0104, y0 + 0.0232, 0.0052), Y = (y) => y0 + y;
  p.add(K.side([[-L, Y(0), 0.0008], [L, Y(0), 0.0008], [L, Y(0.0052), 0.0015], [L - 0.004, Y(0.0078), 0.003], [-L, Y(0.0078), 0.001]], W * 2, { bevel: 0.0010 }), M.alu);
  // window frame with the scalloped top edge, and the shoulders that fall back from it
  p.add(K.front([[-W, Y(0.0060)], [W, Y(0.0060)], [W, Y(0.0215), 0.0035], [0.0112, Y(0.0262), 0.0025], [0.0048, Y(0.0250), 0.004], [-0.0048, Y(0.0250), 0.004], [-0.0112, Y(0.0262), 0.0025], [-W, Y(0.0215), 0.0035]], -L, -L + 0.0078, { bevel: 0.0010, holes: [w] }), M.alu);
  for (const s of [-1, 1]) p.add(K.side([[-L + 0.004, Y(0.0070)], [0.0065, Y(0.0070)], [0.0040, Y(0.0098), 0.003], [-0.0080, Y(0.0138), 0.006], [-L + 0.0070, Y(0.0220), 0.004], [-L + 0.004, Y(0.0220)]], 0.0032, { x: s * (W - 0.0017), bevel: 0.0007 }), M.alu);
  // emitter housing, two mounting screws, rubber +/- buttons on the sides
  p.add(K.side([[0.0020, Y(0.0074)], [L - 0.0045, Y(0.0074)], [L - 0.0065, Y(0.0092), 0.002], [0.0040, Y(0.0100), 0.002]], 0.0125, { bevel: 0.0006 }), M.alu); p.add(K.box(0.0038, 0.0012, 0.0004, { p: [0, Y(0.0090), 0.0024], bevel: 0.0001 }), M.fiber);
  for (const s of [-1, 1]) { p.add(K.xf(boltHead(0.0027, 0, 0.0012), { r: UP, p: [s * 0.0102, Y(0.0074), 0.0080] }), M.steel); p.add(K.side([[-0.0100, Y(0.0022), 0.0016], [0.0070, Y(0.0022), 0.0016], [0.0070, Y(0.0058), 0.0016], [-0.0100, Y(0.0058), 0.0016]], 0.0014, { x: s * (W + 0.0004), bevel: 0.0005 }), M.rubber); text(p, s > 0 ? '+' : '–', { p: [s * (W + 0.00115), Y(0.0040), -0.0015], r: s > 0 ? RIGHT : LEFT }, { h: 0.0034, opacity: 0.5 }); }
  p.add(K.xf(slotCap(0.0022, 0, 0.0007, { slot: 0.0009 }), { r: UP, p: [0, Y(0.0078), 0.0185 - 0.003] }), M.steel);
  text(p, 'RM06  3.25 MOA', { p: [W + 0.0001, Y(0.0040), 0.0140], r: RIGHT }, { h: 0.0016, opacity: 0.55 }); p.build(root);
  const s = K.shape(w); root.add(pane(s, -L + 0.0045, 'reflex', { order: 4 }));
  const aim = K.anchor(root, 'aim', [0, H - 0.0003, side ? 0.44 : 0.135]); root.add(reflex(paneGeo(s, -L + 0.0049), aim, { moa: 3.25, state })); return { root, kind: 'dot', aim, height: H, update() {} };
}
