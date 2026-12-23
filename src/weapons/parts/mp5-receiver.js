// Pressed-steel receiver, magazine well, sights, cocking tube, barrel and bolt group.
import * as K from '../kit.js';
import { skin, fil, dense, displace, band, ss, lerp, zs, soft, pinHead, spot, decal, DEG } from './mp5-geo.js';
const sides = [1, -1];
export const TUBE_Y = 0.0278, SIGHT = 0.0565, BREECH = -0.1100, RZ = [-0.1310, 0.1012], WALL = 0.0011, REAR = 0.0430, PHI = 150;

/* ---------- receiver shell ---------- */
const BC = 0.0235, BR = 0.0150;
const outline = () => { const P = []; for (let i = 0; i <= 20; i++) { const a = lerp(90, -28, i / 20) * DEG; P.push([i ? Math.cos(a) * BR : 0, BC + Math.sin(a) * BR]); } return [...P, ...dense(fil([[P.at(-1)[0], P.at(-1)[1]], [0.0128, 0.0118, 0.0040], [0.0160, 0.0066, 0.0040], [0.0160, -0.0205]], 5), 0.00085).slice(1)]; };
/** the stamping: every pressed rib and flute of the MP5, outward positive */
function press(x, y, z) {
  let d = 0;
  d -= 0.00115 * band(-0.0490, 0.0905, 0.0014, z) * band(-0.0052, -0.0008, 0.0011, y) * (y < 0.01 ? 1 : 0); // bolt guide flute
  d -= 0.00080 * band(-0.1255, -0.1155, 0.0016, z) * band(-0.0125, 0.0010, 0.0012, y);                          // trunnion spot press
  d += 0.00070 * band(-0.0440, 0.0760, 0.0016, z) * band(-0.0145, -0.0122, 0.0010, y);                          // lower stiffening bead
  d += 0.00095 * band(0.0815, 0.0965, 0.0018, z) * band(-0.0165, 0.0035, 0.0014, y);                           // stock pin boss
  for (const c of [-0.0470, 0.0110]) d += 0.0016 * band(c - 0.0060, c + 0.0060, 0.0014, z) * band(0.0262, 0.0302, 0.0009, y); // claw mount lugs
  d -= 0.00060 * band(-0.1030, 0.0180, 0.0030, z) * ss(0.0366, 0.0376, y);                                      // flat along the crown
  return d;
}
export function receiver(p, M, V) {
  const O = outline(), IN = displace(O, () => -WALL).filter((_, i) => i % 4 === 0 || i === O.length - 1).map((q) => [Math.max(0, q[0]), q[1]]), e3 = (c, h, w) => [c - h - w, c - h - w / 2, c - h, c + h, c + h + w / 2, c + h + w];
  const Z = zs(RZ[0], RZ[1], 16, [RZ[0] + 0.0003, RZ[1] - 0.0003, ...e3(0.02075, 0.06975, 0.0014), ...e3(-0.1205, 0.005, 0.0016), ...e3(0.0890, 0.0075, 0.0018), ...e3(-0.0470, 0.006, 0.0014), ...e3(0.0110, 0.006, 0.0014), ...e3(0.016, 0.060, 0.0016), ...e3(-0.0425, 0.0605, 0.003)]);
  const rings = Z.map((z) => { const g = displace(O, (x, y) => press(x, y, z)), a = g.map((q, i) => [q[0], q[1], z, Math.min(0.6, Math.abs(press(O[i][0], O[i][1] + 0.0005, z) - press(O[i][0], O[i][1] - 0.0005, z)) * 380)]), b = IN.map((q) => [q[0], q[1], z, 0]); return [...a.slice(1).reverse().map((q) => [-q[0], q[1], z, q[3]]), ...a, ...b.slice().reverse(), ...b.slice(1).map((q) => [-q[0], q[1], z, 0])]; });
  const cut = [K.side([[-0.1000, -0.0050, 0.0022], [-0.0570, -0.0050, 0.0022], [-0.0570, 0.0106, 0.0030], [-0.1000, 0.0106, 0.0030]], 0.0140, { x: 0.0160, bevel: 0, seg: 8 })];
  if (V.short) cut.push(K.box(0.05, 0.0300, 0.0300, { p: [0, 0.0292, -0.1290], bevel: 0 }));
  p.add(K.csg(skin(rings, { crease: 38 }), cut), M.receiver);
  // K: the shell is notched for the short cocking slot, a welded saddle carries the tube there
  if (V.short) p.add(soft(K.front([[-0.0136, 0.0115], [0.0136, 0.0115], [0.0140, 0.0142, 0.001], [0.0108, 0.0200, 0.004], [0.0080, 0.0252, 0.001], [-0.0080, 0.0252, 0.001], [-0.0108, 0.0200, 0.004], [-0.0140, 0.0142, 0.001]], RZ[0] + 0.0004, -0.1035, { bevel: 0.0005 }), 0.4), M.receiver);
  // folded lip round the ejection port and the brass deflector hump behind it
  p.add(soft(K.side([[-0.0568, 0.0012], [-0.0530, 0.0012, 0.002], [-0.0504, 0.0046, 0.002], [-0.0530, 0.0085, 0.002], [-0.0568, 0.0085]], 0.0042, { x: 0.0146, bevel: 0.0012, bseg: 3 }), 0.4), M.receiver);
  // trunnion, floor and front face
  const plug = displace(O, () => -WALL - 0.0001).filter((_, i) => i % 2 === 0 || i === O.length - 1).map((q) => [Math.max(0, q[0]), Math.min(q[1], V.short ? 0.0140 : 1)]).filter((q, i, A) => !i || Math.hypot(q[0] - A[i - 1][0], q[1] - A[i - 1][1]) > 1e-5);
  let tr = K.front([...plug, ...plug.slice(plug[0][0] < 1e-6 ? 1 : 0).reverse().map((q) => [-q[0], q[1]])], RZ[0] + 0.0010, BREECH - 0.0002, { bevel: 0.0003 });
  p.add(K.csg(tr, [K.cyl(0.0098, -0.14, -0.10, { ch: 0 }), ...(V.short ? [] : [K.cyl(0.0086, -0.14, -0.10, { ch: 0, p: [0, TUBE_Y, 0] })])]), M.steel);
  p.add(K.top([[-0.0158, RZ[0] + 0.0006], [0.0158, RZ[0] + 0.0006], [0.0158, -0.0470], [-0.0158, -0.0470]], -0.0212, -0.0197, { bevel: 0.0004, holes: [K.rect(-0.0112, -0.1052, 0.0112, -0.0684, 0.0015)] }), M.receiver);
  for (const s of sides) {
    p.add([pinHead(s, 0.0152, -0.0062, -0.1205, 0.0034, 0.0012), pinHead(s, 0.0168, -0.0070, 0.0890, 0.0028, 0.0009)], M.steel);
    p.add([-0.0585, -0.0530].map((z) => spot(s, 0.0160, -0.0168, z)), M.receiver); p.add([-0.1280, -0.1130].map((z) => spot(s, 0.0160, -0.0172, z)), M.receiver);
  }
  // magazine release button through the right wall
  p.add(K.xf(K.tube(0.0052, 0.0040, 0, 0.0016, { ch: 0.0004, seg: 28 }), { r: [0, 90, 0], p: [0.0156, -0.0125, -0.0555] }), M.receiver);

  /* magazine well: welded box with the pressed panel on each side and a rolled mouth */
  const inn = K.shape(K.rect(-0.0114, -0.1053, 0.0114, -0.0683, 0.0026)).getPoints(6), y0 = -0.0200, y1 = -0.0560, wx = 0.0136, zf = -0.1076, zr = -0.0660, cr = 0.0042, cz = (zf + zr) / 2;
  const step3 = (...c) => c.flatMap(([v, w]) => [v, v + w / 2, v + w]), sideZ = zs(zf + cr, zr - cr, 8, step3([-0.1012, 0.0016], [-0.0752, 0.0016], [-0.0906, 0.0014], [-0.0858, 0.0014])), arc = (x, z, a0) => Array.from({ length: 5 }, (_, i) => { const a = (a0 + 90 * (i + 1) / 6) * DEG; return [x + Math.cos(a) * cr, z + Math.sin(a) * cr]; });
  // samples sit on the edges of the pressings, otherwise the relief smears across long triangles
  const W0 = [...sideZ.map((z) => [wx, z]), ...arc(wx - cr, zr - cr, 0), ...[1, 0.5, 0, -0.5, -1].map((k) => [k * (wx - cr), zr]), ...arc(-wx + cr, zr - cr, 90), ...sideZ.slice().reverse().map((z) => [-wx, z]), ...arc(-wx + cr, zf + cr, 180), ...[-1, -0.5, 0, 0.5, 1].map((k) => [k * (wx - cr), zf]), ...arc(wx - cr, zf + cr, 270)];
  const well = zs(y1, y0, 7, [y1 + 0.0004, y1 + 0.0010, y1 + 0.0020, y1 + 0.0030, ...step3([-0.0500, 0.0016], [-0.0280, 0.0016])]).reverse().map((y) => W0.map(([x, z]) => {
    const flare = 0.0011 * (1 - ss(y1 + 0.0010, y1 + 0.0030, y)) - (y < y1 + 0.0003 ? 0.0004 : 0) + 0.0022 * ss(-0.0230, -0.0200, y), flat = Math.abs(x) > wx - 1e-5;
    const pan = flat ? band(-0.0996, -0.0752, 0.0016, z) * band(-0.0484, -0.0280, 0.0016, y) : 0, bead = flat ? band(-0.0892, -0.0858, 0.0014, z) : 0, d = flare - 0.0010 * pan * (1 - bead);
    return [x + Math.sign(x) * (Math.abs(x) > 0.0095 ? d : 0), y, z + (z > cz ? 1 : -1) * (Math.abs(z - cz) > 0.0166 ? flare : 0), y < y1 + 0.0012 ? 0.5 : 0.22 * (4 * pan * (1 - pan) + pan * 4 * bead * (1 - bead))];
  }));
  p.add(K.csg(skin(well, { crease: 36 }), K.top(inn.map((q) => [q.x, q.y]), -0.0700, -0.0100, { bevel: 0 })), M.receiver);
  // housing that carries the paddle
  p.add(K.side([[-0.0668, -0.0205], [-0.0490, -0.0205], [-0.0490, -0.0250, 0.002], [-0.0545, -0.0350, 0.004], [-0.0668, -0.0350]], 0.0210, { bevel: 0.0012, bseg: 2 }), M.receiver);
  p.add([K.pin(0.0017, 0.0232, -0.0310, -0.0605)], M.steel);
  // sling bar eyelets at the rear
  p.add(K.pin(0.0034, 0.0350, -0.0070, 0.0890), M.steel);
}
export function markings(p, model) {
  const ink = '#b9b6ab', F = (w, s) => `${w} ${s}px "Sofia Sans Condensed","Arial Narrow",sans-serif`;
  p.mesh(decal(0.0370, 0.0074, (x, W, H) => { x.fillStyle = ink; x.textBaseline = 'middle'; x.font = F(700, 58); x.fillText(model, 4, H * 0.30); x.font = F(600, 36); x.fillText('Kal. 9 mm x 19', 236, H * 0.32); x.font = F(600, 34); x.fillText('62-417305   6/92', 4, H * 0.80); }, { opacity: 0.62 }), { p: [-0.01612, -0.0104, -0.0880], r: [0, -90, 0] });
  p.mesh(decal(0.0140, 0.0040, (x, W, H) => { x.strokeStyle = ink; x.lineWidth = 3; x.strokeRect(6, 8, 40, H - 16); x.beginPath(); x.arc(76, H / 2, 17, 0, 7); x.stroke(); x.fillStyle = ink; x.font = F(700, 34); x.textBaseline = 'middle'; x.fillText('N', 17, H / 2 + 1); x.fillText('IB', 108, H / 2 + 1); }, { opacity: 0.5 }), { p: [0.01612, -0.0130, -0.0870], r: [0, 90, 0] });
}

/* ---------- sights ---------- */
export function rearSight(p, M) {
  const z = REAR, T = 18, Ro = 0.0108, Ri = 0.0092, peep = 0.0048, dr = (g) => K.xf(g, { r: [90 + T, 0, 0], p: [0, SIGHT, z] }); // lathe axis +Z -> down
  // welded saddle whose top is a ramp square to the drum axis
  p.add(soft(K.csg(K.side([[z - 0.0200, 0.0300], [z + 0.0168, 0.0300], [z + 0.0168, 0.0385, 0.003], [z + 0.0110, 0.0432, 0.004], [z - 0.0112, 0.0494, 0.004], [z - 0.0200, 0.0410, 0.004]], 0.0262, { bevel: 0.0018, bseg: 3 }), dr(K.cyl(0.0113, -0.0110, 0.0125, { ch: 0, seg: 56 }))), 0.35), M.receiver);
  // ears that guard the drum
  for (const s of sides) p.add(soft(K.side([[z - 0.0124, 0.0440], [z + 0.0100, 0.0385], [z + 0.0118, 0.0432, 0.002], [z + 0.0062, 0.0518, 0.006], [z - 0.0060, 0.0554, 0.006], [z - 0.0124, 0.0500, 0.003]], 0.0022, { x: s * 0.0126, bevel: 0.0007, bseg: 2, seg: 8 }), 0.4), M.receiver);
  const sight = (r, a) => K.xf(K.lathe([[-0.002, r], [0.0160, r], [0.0160, 0], [-0.002, 0]], { seg: 28 }), { r: [0, a, 0], p: [0, SIGHT, z] });
  const drum = K.csg(dr(K.lathe([[-0.0076, 0], [-0.0076, Ro - 0.0018], [-0.0070, Ro - 0.0007], [-0.0058, Ro], [0.0066, Ro], [0.0070, Ro - 0.0006], [0.0105, Ro - 0.0006], [0.0105, Ri], [-0.0058, Ri], [-0.0058, 0]], { seg: 72 })), [sight(peep, 0), K.cyl(0.0068, z - 0.0200, z - 0.0020, { ch: 0, p: [0, SIGHT, 0], seg: 36 }), sight(0.0016, 90), sight(0.0020, -90),
    ...[0, 90].map((a) => dr(K.box(0.0018, 0.0260, 0.0022, { p: [0, 0, -0.0076], r: [0, 0, a + 45], bevel: 0 })))]);
  p.add([drum, soft(K.lathe([[0.0050, peep], [0.0050, 0.0060], [0.0111, 0.0060], [0.0115, 0.0056], [0.0107, peep], [0.0050, peep]], { seg: 48, r: [12, 0, 0], p: [0, SIGHT, z] }), 0.5)], M.steel);
  // knurled skirt
  p.add(Array.from({ length: 36 }, (_, i) => dr(K.box(0.0010, 0.0008, 0.0030, { bevel: 0.0003 }).translate(0, -Ro + 0.0004, 0.0086).rotateZ(i / 36 * Math.PI * 2))).filter((_, i) => i > 5 && i < 31), M.steel); // none across the front opening
  // windage screw and lock screw
  p.add([K.screw(0.0034, 0.0129, 0.0372, z - 0.0100, { hex: false, h: 0.0012 }), K.screw(0.0024, 0.0129, 0.0352, z + 0.0108, { h: 0.0009 }), K.screw(0.0024, -0.0129, 0.0352, z + 0.0108, { sideSign: -1, h: 0.0009 })], M.steel);
}
export function frontSight(p, M, V) {
  const z = V.fs, f = z - 0.0085, r = z + 0.0125;
  p.add(K.csg(K.tube(0.0112, 0.0086, f, r, { ch: 0.0010, p: [0, TUBE_Y, 0], seg: 48 }), K.box(0.008, 0.012, 0.0090, { p: [0, TUBE_Y - 0.0120, z + 0.008], bevel: 0 })), M.receiver);
  // neck and hood
  p.add(K.side([[f + 0.0018, 0.0375], [r - 0.0005, 0.0375], [z + 0.0058, 0.0490, 0.006], [z + 0.0058, 0.0505], [z - 0.0062, 0.0505], [f + 0.0022, 0.0450, 0.004]], 0.0092, { bevel: 0.0020, bseg: 3 }), M.receiver);
  p.add(K.tube(0.0088, 0.0072, z - 0.0066, z + 0.0066, { ch: 0.0006, p: [0, SIGHT, 0], seg: 52 }), M.receiver);
  p.add([K.side([[z - 0.0030, SIGHT - 0.0078], [z + 0.0034, SIGHT - 0.0078], [z + 0.0014, SIGHT, 0.0003], [z - 0.0008, SIGHT, 0.0003]], 0.0024, { bevel: 0.0002 })], M.bore); p.add([K.box(0.0050, 0.0014, 0.0090, { p: [0, SIGHT - 0.0068, z], bevel: 0.0004 })], M.steel);
  p.add(K.pin(0.0014, 0.0112, 0.0428, z - 0.0005), M.steel);
  if (V.barrelRing) { // the same casting reaches down to the barrel
    p.add([K.tube(0.0112, 0.0079, f + 0.0010, r, { ch: 0.0010, seg: 48 }), ...sides.map((s) => K.side([[f + 0.0020, 0.0060], [r - 0.0010, 0.0060], [r - 0.0010, 0.0220], [f + 0.0020, 0.0220]], 0.0030, { x: s * 0.0072, bevel: 0.0009, bseg: 2 })), K.side([[f + 0.0040, -0.0090], [r - 0.0020, -0.0090], [r - 0.0020, -0.0145, 0.002], [f + 0.0060, -0.0145, 0.003]], 0.0090, { bevel: 0.0014, bseg: 2 })], M.receiver);
    p.add([K.pin(0.0016, 0.0200, -0.0060, z + 0.0035)], M.steel);
  }
}

/* ---------- cocking tube and handle ---------- */
const spin = (g, a) => K.xf(g, { r: [0, 0, a], p: [0, TUBE_Y, 0] });
export function cockingTube(p, M, V) {
  const f = V.fs - 0.0070, b = V.short ? -0.1080 : -0.1140, s0 = V.hz - 0.0050, s1 = V.hz + V.stroke + 0.0052, cut = [spin(K.box(0.0100, 0.0076, s1 - s0, { p: [0.0090, 0, (s0 + s1) / 2], bevel: 0 }), PHI)];
  for (let a = PHI - 7; a >= PHI - 28; a -= 7) cut.push(spin(K.box(0.0100, 0.0076, 0.0106, { p: [0.0090, 0, s1 - 0.0053], bevel: 0 }), a));
  p.add(K.csg(K.tube(0.0086, 0.0074, f, b, { p: [0, TUBE_Y, 0], seg: 56 }), cut), M.receiver);
  p.add(soft(K.lathe([[f + 0.004, 0], [f + 0.004, 0.0072], [f - 0.0004, 0.0072], [f - 0.0004, 0.0084], [f - 0.0036, 0.0084], [f - 0.0046, 0.0074], [f - 0.0046, 0.0046], [f - 0.0036, 0.0040], [f - 0.0036, 0]], { seg: 44, p: [0, TUBE_Y, 0] }), 0.5), M.receiver);
}
export function handle(p, M, V) {
  const z = V.hz, at = (g) => spin(g, PHI);
  p.add(at(K.lathe([[z - 0.0200, 0], [z - 0.0200, 0.0056], [z - 0.0190, 0.0070], [z - 0.0080, 0.0070], [z + 0.0170, 0.0070], [z + 0.0180, 0.0060], [z + 0.0180, 0]], { seg: 36 })), M.steel);
  p.add(at(K.box(0.0130, 0.0062, 0.0092, { p: [0.0095, 0, z], bevel: 0.0008 })), M.steel);
  // swept knob: flat root, waist, bulbous end
  const S = [[0, 0.0104, 0.0076], [0.0035, 0.0112, 0.0086], [0.0070, 0.0108, 0.0090], [0.0120, 0.0122, 0.0104], [0.0170, 0.0134, 0.0114], [0.0215, 0.0134, 0.0112], [0.0240, 0.0112, 0.0092], [0.0248, 0.0070, 0.0056]];
  p.add(at(K.xf(K.loft(S.map(([q, w, h]) => ({ p: [q * q * 6, 0, q], w, h, n: 2.5 })), { seg: 32, sub: 4 }), { r: [0, 90, 0], p: [0.0118, 0, z] })), M.steel);
  p.add(at(K.xf(K.cyl(0.0014, -0.0048, 0.0048, { seg: 18 }), { r: [90, 0, 0], p: [0.0136, 0, z] })), M.steel);
}

/* ---------- barrel ---------- */
export function barrel(p, M, V) {
  const s = V.shoulder, e = V.end, b = 0.0045, z = BREECH;
  if (V.sd) {
    p.add(K.lathe([[V.sdBarrel, b], [V.sdBarrel - 0.0003, 0.0058], [V.sdBarrel, 0.0064], [z - 0.030, 0.0072], [z - 0.024, 0.0094], [z, 0.0094], [z, 0.0050], [z - 0.018, 0.0050], [z - 0.019, b], [V.sdBarrel, b]], { seg: 40 }), M.steel);
    for (let i = 0; i < 5; i++) for (let k = 0; k < 6; k++) p.add(K.xf(K.cyl(0.0014, 0.0060, 0.0072, { ch: 0.0001, seg: 12 }), { r: [90, 0, 0] }).rotateZ(k * Math.PI / 3).translate(0, 0, z - 0.036 - i * 0.008), M.bore);
    return;
  }
  const thr = []; for (let q = s - 0.0006; q > e + 0.0014; q -= 0.0011) thr.push([q, 0.00635], [q - 0.00055, 0.0058]);
  p.add(K.lathe([[e + 0.0010, b], [e, b + 0.0008], [e, 0.0053], [e + 0.0007, 0.0060], ...thr.reverse(), [s, 0.0058], [s, 0.0072], [s + 0.0006, 0.0077], [V.fs + 0.018, 0.0077], [z - 0.030, 0.0082], [z - 0.024, 0.0096], [z, 0.0096], [z, 0.0050], [z - 0.018, 0.0050], [z - 0.019, b], [e + 0.0010, b]], { seg: 52 }), M.steel);
  // three locking lugs
  if (!V.short) for (const a of [90, 210, 330]) p.add(K.xf(K.loft([[s + 0.0052, 0.0052, 0.0002], [s + 0.0056, 0.0058, 0.0010], [s + 0.0112, 0.0058, 0.0010], [s + 0.0118, 0.0052, 0.0002]].map(([q, w, h]) => ({ p: [0, 0.0072, q], w, h: h * 2 + 0.0016, n: 7 })), { seg: 28, sub: 1, linear: true }), { r: [0, 0, a - 90] }), M.steel);
  rifling(p, M, e);
}
function rifling(p, M, e) {
  p.add(K.tube(0.0046, 0.0043, e + 0.0012, e + 0.045, { ch: 0, seg: 30 }), M.bore);
  for (let q = 0; q < 6; q++) p.add(skin(zs(e + 0.0013, e + 0.034, 8).map((z) => { const f = q * Math.PI / 3 + (z - e) * 25, at = (r, d) => [Math.cos(f + d) * r, Math.sin(f + d) * r, z]; return [at(0.0044, -0.24), at(0.00405, -0.20), at(0.00405, 0.20), at(0.0044, 0.24)]; })), M.steel);
}
export function suppressor(p, M, V) {
  const a = V.end, b = -0.1318, R = 0.0188;
  p.add(soft(K.lathe([[a + 0.0016, 0.0052], [a, 0.0066], [a, 0.0118], [a + 0.0022, 0.0160], [a + 0.0060, R - 0.0004], [a + 0.0068, R], [a + 0.0250, R], [a + 0.0254, R - 0.0005], [a + 0.0262, R - 0.0005], [a + 0.0266, R], [b - 0.0010, R], [b, R - 0.0010], [b, 0.0098], [a + 0.0080, 0.0098], [a + 0.0080, 0.0052], [a + 0.0016, 0.0052]], { seg: 72 }), 0.4), M.receiver);
  p.add(K.tube(0.0058, 0.0050, a + 0.0030, a + 0.0460, { ch: 0, seg: 28 }), M.bore);
  // spanner flats round the nose
  for (let i = 0; i < 6; i++) p.add(K.xf(K.cyl(0.0014, a - 0.0002, a + 0.0008, { ch: 0.0001, seg: 14 }), { p: [Math.cos(i * Math.PI / 3) * 0.0096, Math.sin(i * Math.PI / 3) * 0.0096, 0] }), M.bore);
}

/* ---------- bolt group ---------- */
export function boltGroup(car, head, M, V) {
  const x = 0.0126, sec = [[x, 0.0090, 0.0015], [0.0085, 0.0118, 0.002], [0.0078, 0.0200], [-0.0078, 0.0200], [-0.0085, 0.0118, 0.002], [-x, 0.0090, 0.0015], [-x, -0.0086, 0.001], [-0.0114, -0.0086], [-0.0114, -0.0036, 0.001], [0.0114, -0.0036, 0.001], [0.0114, -0.0086], [x, -0.0086, 0.001]];
  car.add(K.csg(K.front(sec, -0.0880, 0.0100, { bevel: 0.0007, bseg: 2 }), [K.side([[-0.0100, -0.0100], [0.0200, -0.0100], [0.0200, 0.0120], [0.0060, 0.0070, 0.004]], 0.0140, { bevel: 0 }), ...sides.map((s) => K.box(0.0030, 0.0040, 0.1040, { p: [s * 0.0130, -0.0030, -0.0390], bevel: 0 }))]), M.bolt);
  const f = V.hz + 0.0205; car.add(K.lathe([[-0.0980, 0.0050], [-0.0980, 0.0068], [-0.0960, 0.0084], [0.0090, 0.0084], [0.0100, 0.0076], [0.0100, 0.0058], [-0.0600, 0.0058], [-0.0600, 0.0050], [-0.0980, 0.0050]], { seg: 40, p: [0, 0.0245, 0] }), M.bolt);
  car.add(K.lathe([[f, 0], [f, 0.0050], [f + 0.0010, 0.0068], [-0.0975, 0.0068], [-0.0975, 0]], { seg: 40, p: [0, 0.0245, 0] }), M.steel); // the front tube is phosphated: it is what the cocking slot shows
  const rz = -0.1046; // rollers: behind the solid wall ahead of the port while locked
  head.add(K.csg(K.lathe([[BREECH + 0.0002, 0], [BREECH + 0.0002, 0.0052], [BREECH - 0.0008, 0.0056], [BREECH - 0.0008, 0.0090], [BREECH, 0.0099], [-0.0990, 0.0099], [-0.0986, 0.0094], [-0.0974, 0.0094], [-0.0970, 0.0099], [-0.0884, 0.0099], [-0.0878, 0.0092], [-0.0878, 0]], { seg: 44 }), [K.box(0.03, 0.0100, 0.0300, { p: [0, -0.0110, -0.0990], bevel: 0 }), ...sides.map((s) => K.xf(K.cyl(0.0043, -0.012, 0.012, { ch: 0 }), { r: [90, 0, 0], p: [s * 0.0092, 0, rz] })), K.box(0.0040, 0.0050, 0.0170, { p: [0.0100, 0.0002, -0.0915], bevel: 0 })]), M.bolt);
  head.add(sides.map((s) => K.xf(K.cyl(0.0040, -0.0038, 0.0070, { ch: 0.0006, seg: 30 }), { r: [-90, 0, 0], p: [s * 0.0092, 0, rz] })), M.chrome);
  // extractor with its claw, pivot and flat spring
  head.add([K.side([[BREECH - 0.0006, -0.0018], [-0.0890, -0.0020, 0.001], [-0.0890, 0.0024, 0.001], [BREECH - 0.0006, 0.0022]], 0.0024, { x: 0.0096, bevel: 0.0005 }), K.pipe([[0.0104, 0.0002, -0.0985], [0.0111, 0.0002, -0.0940], [0.0106, 0.0002, -0.0892]], 0.0005, { seg: 12, rad: 8 })], M.steel);
}
/** locking piece (the wedge that drives the rollers) with the firing pin through it */
export function lockingPiece(p, M) {
  p.add([K.lathe([[-0.1010, 0.0015], [-0.1010, 0.0024], [-0.0935, 0.0046], [-0.0900, 0.0050], [-0.0790, 0.0050], [-0.0780, 0.0042], [-0.0730, 0.0042], [-0.0725, 0.0060], [-0.0690, 0.0060], [-0.0690, 0.0015], [-0.1010, 0.0015]], { seg: 36 })], M.stainless);
  p.add([K.lathe([[BREECH + 0.0010, 0], [BREECH + 0.0012, 0.0007], [BREECH + 0.0050, 0.0008], [BREECH + 0.0070, 0.0014], [-0.0600, 0.0014], [-0.0595, 0.0030], [-0.0560, 0.0030], [-0.0555, 0]], { seg: 24 }), K.spring(0.0024, 0.0004, -0.0688, -0.0600, 7)], M.steel);
}
