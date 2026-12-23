/**
 * Everything that clamps to a side or bottom rail. Local frame: y=0 rail surface, +Y away from the gun, -Z forward.
 * Under the barrel that frame is turned 180 degrees about Z, on the right side -90 (so local -X points up there).
 *   buildUnderbarrel(id, {M, spec, stats}) -> {root, grip?, setDeployed?(0..1), update?}
 *   buildTactical(id, {M, spec, stats})    -> {root, light?, laser?, setOn(light 0..1, laser 0..1)}   anchors look along -Z from the lens
 */
import * as THREE from 'three';
import * as K from '../kit.js';
import { clamp as railClamp, crossNut, qdLever, gear, boltHead, slotCap, UP, RIGHT, LEFT } from './optics-parts.js';
import { lamp, emitter, plate, label } from './rails-lamps.js';

const BOTH = [1, -1], smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
/** tone down edge wear on fine turned detail, which would otherwise be all edge */
const soft = (g, k) => { const w = g.attributes.wear.array; for (let i = 0; i < w.length; i++) w[i] *= k; return g; };
const knurl = (r, n, d, z0, z1, hole = 0) => gear(r, n, d, z0, z1, { hole, bevel: 0.0002 });

/* ================= underbarrel ================= */
/** straight foregrip: ribbed column, slightly waisted, screw cap at the foot */
function vgrip(root, { M }) {
  const p = new K.Part('vgrip'), S = [], y0 = 0.0085, y1 = 0.0955;
  const ys = [0, 0.03, 0.07, 0.11, 0.145]; for (let k = 0; k < 10; k++) for (const d of [0.16, 0.26, 0.74, 0.84]) ys.push((0.0215 + (k + d) * 0.0058 - y0) / (y1 - y0)); ys.push(0.86, 0.91, 0.96, 1); // rings only where the profile bends
  for (const q of ys) {
    const y = y0 + (y1 - y0) * q, u = (y - y0) / (y1 - y0), flare = 0.0032 * smooth(0.2, 0, u) + 0.0022 * smooth(0.82, 1, u), waist = -0.0010 * bell(u, 0.5, 0.28), k = (y - 0.0215) / 0.0058, f = k - Math.floor(k), rib = y > 0.0215 && y < 0.0795 ? -0.0011 * smooth(0.34, 0.24, Math.abs(f - 0.5)) : 0;
    S.push({ p: [0, y, 0.0006], w: 0.0292 + 2 * (flare * 0.55 + waist + rib), h: 0.0345 + 2 * (flare + waist + rib), n: 2.45, a: 90 });
  }
  p.add(K.loft(S, { seg: 36, sub: 1, linear: true, crease: 38 }), M.furniture);
  p.add(K.loft([[0.0960, 0.0304, 0.0357], [0.0966, 0.0322, 0.0375], [0.1015, 0.0322, 0.0375], [0.1035, 0.0300, 0.0353], [0.1040, 0.0268, 0.0320]].map(([y, w, h]) => ({ p: [0, y, 0.0006], w, h, n: 2.45, a: 90 })), { seg: 36, sub: 1, linear: true, crease: 30 }), M.polymerFine);
  p.add(K.xf(slotCap(0.0082, 0, 0.0014, { slot: 0.0024, depth: 0.0010 }), { r: UP, p: [0, 0.1036, 0.0006] }), M.steel);
  p.add(railClamp(-0.0215, 0.0215, { top: 0.0095, w: 0.0168 }), M.furniture); p.add([crossNut(0.0168, 0.0022, -0.0105, 1, 0.0056), crossNut(0.0168, 0.0022, 0.0105, 1, 0.0056)], M.steel); for (const z of [-0.0105, 0.0105]) p.add(K.xf(boltHead(0.0040, 0, 0.0018), { r: LEFT, p: [-0.0164, 0.0022, z] }), M.steel);
  p.mesh(K.marking('T·D  BATTLEGRIP', { h: 0.0030, opacity: 0.35 }), { p: [0.01485, 0.0172, 0.0006], r: [0, 90, 0] }); p.build(root);
  return { grip: K.anchor(root, 'gripL', [0, 0.0500, 0.0006], [0, 0, 180], { pose: 'verticalGrip', radius: 0.0162 }) };
}
/** angled grip: a wedge that deepens towards the shooter, ribbed where the fingers pull */
function agrip(root, { M }) {
  const p = new K.Part('agrip'), key = [[-0.0700, 0.0085, 0.0180], [-0.0660, 0.0115, 0.0215], [-0.0540, 0.0150, 0.0245], [-0.0380, 0.0205, 0.0272], [-0.0120, 0.0300, 0.0300], [0.0120, 0.0378, 0.0318], [0.0280, 0.0416, 0.0322], [0.0370, 0.0412, 0.0318], [0.0440, 0.0365, 0.0308], [0.0500, 0.0270, 0.0292], [0.0545, 0.0165, 0.0270], [0.0565, 0.0095, 0.0240]];
  const at = (z, c) => { for (let i = 1; i < key.length; i++) if (z <= key[i][0]) { const a = key[Math.max(0, i - 2)], b = key[i - 1], d = key[i], e = key[Math.min(key.length - 1, i + 1)], t = (z - b[0]) / (d[0] - b[0]); const m0 = (d[c] - a[c]) / (d[0] - a[0]) * (d[0] - b[0]), m1 = (e[c] - b[c]) / (e[0] - b[0]) * (d[0] - b[0]), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[c] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * d[c] + (t3 - t2) * m1; } return key.at(-1)[c]; };
  const S = [], zs = [-0.0700, -0.0680, -0.0660, -0.0630, -0.0590, -0.0540, -0.0480]; for (let k = 0; k < 11; k++) for (const d of [0.14, 0.26, 0.74, 0.86]) zs.push(-0.0400 + (k + d) * 0.0062); for (let z = 0.0300; z < 0.0565; z += 0.0024) zs.push(z); zs.push(0.0565); for (const z of zs) { const k = (z + 0.0400) / 0.0062, f = Math.abs(k - Math.floor(k) - 0.5), rib = z > -0.0400 && z < 0.0284 ? -0.0010 * smooth(0.36, 0.24, f) : 0, d = at(z, 1), w = at(z, 2); S.push({ p: [0, 0.0060, z], w: w + rib * 1.6, h: d - 0.0020 + rib, hb: 0.0040, n: 3 }); }
  p.add(K.loft(S, { seg: 40, sub: 1, linear: true, crease: 38 }), M.furniture);
  for (const [a, b] of [[-0.0560, -0.0400], [0.0230, 0.0400]]) { p.add(railClamp(a, b, { top: 0.0070, w: 0.0160 }), M.furniture); for (const k of BOTH) p.add(K.xf(boltHead(0.0032, 0, 0.0014), { r: k > 0 ? RIGHT : LEFT, p: [k * 0.0156, 0.0015, (a + b) / 2] }), M.steel); }
  p.mesh(K.marking('AFG', { h: 0.0040, opacity: 0.35 }), { p: [0.01475, 0.0125, -0.0040], r: [0, 90, 0] }); p.build(root);
  return { grip: K.anchor(root, 'gripL', [0, 0.0165, 0.0070], [70, 0, 180], { pose: 'handguard', radius: 0.0215 }) };
}
/** skeletonised hand stop: the hand rides the handguard and pushes against the hooked rear face */
function handstop(root, { M }) {
  const p = new K.Part('stop'); let g = K.side([[-0.0360, 0.0052, 0.002], [-0.0345, 0.0092, 0.004], [-0.0130, 0.0150, 0.020], [0.0070, 0.0300, 0.004], [0.0158, 0.0302, 0.003], [0.0140, 0.0200, 0.012], [0.0205, 0.0088, 0.004], [0.0215, 0.0052, 0.001]], 0.0190, { bevel: 0.0014, bseg: 2, holes: [[[-0.0125, 0.0085, 0.002], [0.0075, 0.0085, 0.002], [0.0065, 0.0215, 0.003], [-0.0020, 0.0155, 0.004]]] });
  g = K.csg(g, K.ribs(5, 0.0030, (d) => K.box(0.0140, 0.0010, 0.0022, { bevel: 0, r: [12, 0, 0], p: [0, 0.0215 + d, 0.0148 + Math.abs(d) * 0.05] }))); p.add(g, M.receiver);
  p.add(railClamp(-0.0350, 0.0205, { top: 0.0066, w: 0.0150 }), M.receiver); for (const z of [-0.0240, 0.0100]) p.add([K.xf(boltHead(0.0036, 0, 0.0016), { r: RIGHT, p: [0.0146, 0.0014, z] }), K.xf(boltHead(0.0030, 0, 0.0010), { r: LEFT, p: [-0.0148, 0.0014, z] })], M.steel); p.build(root);
  return { grip: K.anchor(root, 'gripL', [0, -0.0215, 0.0560], [90, 0, 180], { pose: 'handguard', radius: 0.0250 }) };
}

/**
 * Two-leg bipod. Rail type: folds forward under the barrel, legs telescope and splay. Belt gun: wider and longer, folds back under the handguard.
 * Each leg = splay group (about Z) > fold group (about X, 0 = along -Z) > leg, with a sliding inner tube.
 */
function bipod(root, { M, spec }) {
  const belt = spec.action === 'belt', p = new K.Part('bipodMount'), hx = belt ? 0.0190 : 0.0200, hy = belt ? 0.0235 : 0.0300, legs = [];
  if (belt) { // stamped yoke hanging on the gas tube, hinge bolt through both knuckles
    p.add(K.front([[-0.0135, -0.0050, 0.002], [0.0135, -0.0050, 0.002], [0.0150, 0.0100, 0.003], [0.0105, 0.0300, 0.005], [-0.0105, 0.0300, 0.005], [-0.0150, 0.0100, 0.003]], -0.0105, 0.0080, { bevel: 0.0012, bseg: 2 }), M.receiver); p.add(K.cyl(0.0082, -0.0160, 0.0130, { ch: 0.001, p: [0, 0.0100, 0] }), M.steel);
  } else {
    p.add(railClamp(-0.0220, 0.0220, { top: 0.0080, w: 0.0172 }), M.receiver); const q = qdLever(-0.0172, 0.0010, -0.0100, 0.0330, -1); p.add(q.lever, M.receiver); p.add([q.pin, crossNut(0.0168, 0.0010, -0.0100, 1, 0.0058)], M.steel);
    p.add(K.xf(K.merge([knurl(0.0168, 40, 0.0006, 0.0078, 0.0128), K.cyl(0.0148, 0.0126, 0.0165, { ch: 0.0006 })]), { r: UP }), M.receiver); // pan base
    p.add(K.front([[-0.0135, 0.0160, 0.002], [0.0135, 0.0160, 0.002], [0.0135, 0.0372, 0.005], [-0.0135, 0.0372, 0.005]], -0.0115, 0.0115, { bevel: 0.0012, bseg: 2 }), M.receiver); p.add(K.pin(0.0060, 0.0276, hy, 0, { ch: 0.0006 }), M.steel);
    p.add([K.xf(knurl(0.0072, 20, 0.0008, 0, 0.0065), { p: [0, 0.0270, 0.0112] }), K.cyl(0.0050, 0.0176, 0.0188, { p: [0, 0.0270, 0] })], M.polymerFine); // tilt lock knob faces the shooter
    p.mesh(K.marking('ATLAS  BT10', { h: 0.0026, opacity: 0.5 }), { p: [0.0173, 0.0043, 0.0085], r: [0, 90, 180] });
  }
  p.build(root); const body = belt ? 0.1450 : 0.1060, reach = 0.230 - hy, ext = belt ? 0.0750 : 0.0640, tilt = belt ? 25 : 21, foot = reach / Math.cos(tilt * Math.PI / 180) - 0.009;
  for (const k of BOTH) {
    const splay = new THREE.Group(), fold = new THREE.Group(), o = new K.Part('bipodLeg'), i = new K.Part('bipodInner'); splay.position.set(k * hx, hy, 0); splay.add(fold); root.add(splay);
    if (belt) {
      o.add(K.pin(0.0088, 0.0100, 0, 0, { ch: 0.0008, seg: 28 }), M.steel); const ch = K.front([[-0.0072, -0.0072, 0.002], [0.0072, -0.0072, 0.002], [0.0072, 0.0062, 0.0016], [0.0050, 0.0062], [0.0050, -0.0048, 0.001], [-0.0050, -0.0048, 0.001], [-0.0050, 0.0062], [-0.0072, 0.0062, 0.0016]], -body, 0.0020, { bevel: 0.0005 }); o.add(K.csg(ch, [-0.034, -0.060, -0.086].map((z) => K.xf(K.cyl(0.0028, -0.02, 0.02, { ch: 0, seg: 18 }), { r: [90, 0, 0], p: [0, 0, z] }))), M.receiver);
      o.add([K.front(K.rect(-0.0085, -0.0086, 0.0085, 0.0074, 0.0025), -body - 0.0030, -body + 0.0110, { bevel: 0.0008 }), K.pin(0.0028, 0.0200, 0, -body + 0.0040, { ch: 0.0005 })], M.steel);
    } else {
      o.add(K.xf(K.merge([K.cyl(0.0118, -0.0052, 0.0052, { ch: 0.0010, seg: 36 }), knurl(0.0104, 8, 0.0012, 0.0050, 0.0066)]), { r: k > 0 ? RIGHT : LEFT, p: [k * 0.0008, 0, 0] }), M.receiver); o.add(K.xf(boltHead(0.0042, 0.0060, 0.0078), { r: k > 0 ? RIGHT : LEFT }), M.receiver);
      o.add(K.front([[-0.0052, -0.0080, 0.003], [0.0052, -0.0080, 0.003], [0.0052, 0.0080, 0.003], [-0.0052, 0.0080, 0.003]], -0.0270, -0.0060, { bevel: 0.0010 }), M.receiver);
      const prof = [[-body, 0.0060], [-body, 0.0082], [-body + 0.0005, 0.0086]]; for (let n = 0; n < 7; n++) { const z = -body + 0.0200 + n * 0.0082; prof.push([z, 0.0086], [z + 0.0006, 0.0078], [z + 0.0022, 0.0078], [z + 0.0028, 0.0086]); } prof.push([-0.0232, 0.0086], [-0.0226, 0.0080], [-0.0226, 0.0060], [-body, 0.0060]); o.add(soft(K.lathe(prof, { seg: 36 }), 0.3), M.receiver);
      o.add([knurl(0.0104, 24, 0.0008, -body - 0.0060, -body + 0.0090, 0.0060), K.pin(0.0024, 0.0222, 0, -body + 0.0015)], M.receiver);
    }
    // inner leg: detents along it, ball joint, rubber foot
    const r = belt ? 0.0044 : 0.0057, tip = -foot; const det = []; for (let n = 0; n < 5; n++) det.push(K.cyl(0.0013, r - 0.0004, r + 0.0001, { ch: 0, seg: 8, p: [0, 0, tip + 0.0220 + n * 0.0128], r: [-90, 0, 0] }));
    i.add(K.cyl(r, tip + 0.0060, -0.0130 - ext, { ch: 0.0006, seg: 28 }), belt ? M.steel : M.alu); i.add(det, belt ? M.steel : M.alu); i.add([K.lathe([[tip + 0.0100, 0.0042], [tip + 0.0085, r + 0.0022], [tip + 0.0130, r + 0.0022], [tip + 0.0140, r + 0.0006], [tip + 0.0140, 0.0042], [tip + 0.0100, 0.0042]], { seg: 28 })], belt ? M.steel : M.alu);
    if (belt) { i.add(K.box(0.0240, 0.0290, 0.0030, { bevel: 0.0010, p: [0, 0, tip + 0.0012] }), M.steel); i.add(K.box(0.0100, 0.0120, 0.0110, { bevel: 0.0020, p: [0, 0, tip + 0.0070] }), M.steel); }
    else { const f = [[tip - 0.0090, 0], [tip - 0.0088, 0.0052], [tip - 0.0070, 0.0086], [tip - 0.0030, 0.0106], [tip + 0.0004, 0.0108], [tip + 0.0010, 0.0100], [tip + 0.0018, 0.0108], [tip + 0.0036, 0.0106], [tip + 0.0042, 0.0098], [tip + 0.0056, 0.0104], [tip + 0.0096, 0.0084], [tip + 0.0104, 0]]; i.add(soft(K.lathe(f, { seg: 30 }), 0), M.alu); }
    splay.userData.moves = true; o.build(fold); i.build(fold); fold.traverse((q) => { if (q !== fold) q.userData.hidden = true; }); legs.push({ k, splay, fold, inner: i.group });
  }
  let now = -1; const from = belt ? 180 : 0, to = belt ? 96 : 84;
  const setDeployed = (v) => { v = Math.min(1, Math.max(0, v || 0)); if (Math.abs(v - now) < 1e-4) return; now = v; const f = smooth(0, 0.62, v), s = smooth(0.35, 0.8, v), e = smooth(0.62, 1, v); for (const l of legs) { l.fold.rotation.x = (from + (to - from) * f) * Math.PI / 180; l.splay.rotation.z = -l.k * tilt * s * Math.PI / 180; l.inner.position.z = ext * (1 - e); } };
  setDeployed(0); root.userData.setDeployed = setDeployed; return { grip: null, setDeployed, update: (dt, vm) => setDeployed(vm?.bipodDeployed) };
}
const UNDER = { vgrip, agrip, stop: handstop, bipod };
export function buildUnderbarrel(id, { M, spec, stats }) {
  const root = new THREE.Group(); root.name = `under:${id}`; return UNDER[id] ? { root, ...UNDER[id](root, { M, spec, stats }) } : { root };
}

/* ================= tactical ================= */
const cable = (pts, M, p, r = 0.0017) => p.add(K.pipe(pts, r, { seg: 40, rad: 7 }), M.rubber);
/** scout light: slim body on an offset mount, flared head, tail cap wired to a pad strapped along the body */
function light(root, { M, spec }) {
  if (spec.sidearm) return pistolLight(root, { M, spec }, false);
  const p = new K.Part('light'), y = 0.0222, at = { p: [0, y, 0] }, zf = -0.0690, m = M.receiver;
  p.add(railClamp(-0.0120, 0.0190, { top: 0.0060, w: 0.0160 }), m); p.add(crossNut(0.0160, 0.0010, 0.0035, 1, 0.0066), M.steel); p.add(K.front([[-0.0078, 0.0050, 0.001], [0.0078, 0.0050, 0.001], [0.0062, 0.0135, 0.003], [-0.0062, 0.0135, 0.003]], -0.0110, 0.0180, { bevel: 0.0007 }), m); for (const z of [-0.0060, 0.0130]) p.add(K.xf(boltHead(0.0026, 0, 0.0015), { r: RIGHT, p: [0.0064, 0.0095, z] }), M.steel);
  // body, head and tail are one stack of turned pieces
  p.add(K.lathe([[-0.0345, 0], [-0.0345, 0.0096], [-0.0335, 0.0104], [-0.0200, 0.0104], [-0.0196, 0.0099], [-0.0186, 0.0099], [-0.0182, 0.0104], [0.0250, 0.0104], [0.0254, 0.0099], [0.0264, 0.0099], [0.0268, 0.0104], [0.0400, 0.0104], [0.0404, 0.0098], [0.0414, 0.0098], [0.0414, 0]], { ...at, seg: 44 }), m);
  p.add(K.xf(knurl(0.0109, 36, 0.0005, 0.0274, 0.0394, 0.0090), at), m); p.add(K.xf(knurl(0.0116, 10, 0.0011, 0.0420, 0.0520, 0.004), at), m);
  p.add(K.lathe([[0.0410, 0], [0.0410, 0.0108], [0.0424, 0.0112], [0.0520, 0.0109], [0.0560, 0.0100], [0.0585, 0.0072], [0.0590, 0]], { ...at, seg: 40 }), m); p.add(K.lathe([[0.0585, 0], [0.0585, 0.0066], [0.0612, 0.0058], [0.0622, 0.0040], [0.0624, 0]], at), M.rubber);
  const head = K.lathe([[zf, 0.0126], [zf, 0.0138], [zf + 0.0008, 0.0144], [zf + 0.0110, 0.0144], [zf + 0.0114, 0.0138], [zf + 0.0126, 0.0138], [zf + 0.0130, 0.0144], [zf + 0.0215, 0.0143], [zf + 0.0300, 0.0112], [zf + 0.0345, 0.0108], [zf + 0.0345, 0.0030], [zf + 0.0190, 0.0030], [zf + 0.0190, 0.0126], [zf, 0.0126]], { ...at, seg: 52 });
  const cuts = [...Array.from({ length: 8 }, (_, i) => K.xf(K.box(0.0052, 0.0060, 0.0030, { bevel: 0, p: [0, 0.0138, zf] }), { r: [0, 0, i * 45] })), ...Array.from({ length: 6 }, (_, i) => K.xf(K.box(0.0070, 0.0020, 0.0062, { bevel: 0, p: [0, 0.0148, zf + 0.0176] }), { r: [0, 0, i * 60 + 30] }))].map((g) => K.xf(g, at)); p.add(K.csg(head, cuts), m);
  const L = lamp(p, M, { r: 0.0125, z: zf + 0.0020, depth: 0.0155, y });
  // tape switch along the upper side of the body
  p.add(K.box(0.0042, 0.0120, 0.0500, { bevel: 0.0014, p: [-0.0124, y, 0.0040] }), M.rubber); p.add(K.box(0.0014, 0.0070, 0.0300, { bevel: 0.0006, p: [-0.0147, y, 0.0060] }), M.polymerFine); for (const z of [-0.0150, 0.0220]) p.add(K.tube(0.0150, 0.0143, z - 0.0032, z + 0.0032, { ...at, ch: 0.0003 }), M.rubber);
  cable([[0, y, 0.0600], [-0.0010, y, 0.0660], [-0.0075, y - 0.0010, 0.0705], [-0.0150, y - 0.0010, 0.0650], [-0.0160, y, 0.0520], [-0.0140, y, 0.0380], [-0.0126, y, 0.0270]], M, p);
  p.mesh(K.marking('M600DF  SCOUT LIGHT\n1000 LM', { h: 0.0027, opacity: 0.6 }), { p: [0, y + 0.01048, 0.0080], r: [-90, 0, 90] }); p.build(root); return { light: K.anchor(root, 'light', [0, y, zf + 0.0010]), setOn: (a) => L(a) };
}
/** aiming laser: machined box, brass-ringed aperture, two adjusters, battery cap */
function laser(root, { M, spec }) {
  if (spec.sidearm) return pistolLight(root, { M, spec }, true);
  const p = new K.Part('laser'), m = M.receiver, z0 = -0.0340, z1 = 0.0300, ax = -0.0055, ay = 0.0205; p.add(railClamp(-0.0170, 0.0170, { top: 0.0068, w: 0.0160 }), m); p.add(crossNut(0.0160, 0.0010, 0, 1, 0.0058), M.steel);
  p.add(K.csg(K.front([[-0.0150, 0.0062, 0.002], [0.0150, 0.0062, 0.002], [0.0150, 0.0260, 0.004], [0.0110, 0.0308, 0.003], [-0.0110, 0.0308, 0.003], [-0.0150, 0.0260, 0.004]], z0, z1, { bevel: 0.0011, bseg: 2 }), [K.cyl(0.0056, z0 - 0.001, z0 + 0.0050, { ch: 0, p: [ax, ay, 0] }), K.cyl(0.0052, z0 - 0.001, z0 + 0.0014, { ch: 0, p: [0.0075, 0.0165, 0] }), ...BOTH.map((k) => K.box(0.0020, 0.0030, 0.034, { bevel: 0, p: [k * 0.0152, 0.0155, -0.0020] }))]), m);
  p.add(K.tube(0.0054, 0.0031, z0 - 0.0006, z0 + 0.0040, { p: [ax, ay, 0] }), M.brass); p.add(K.cyl(0.0032, z0 + 0.0030, z0 + 0.0036, { p: [ax, ay, 0], ch: 0 }), M.bore); p.add(K.xf(slotCap(0.0050, 0, 0.0016), { r: [0, 180, 0], p: [0.0075, 0.0165, z0 + 0.0012] }), M.steel);
  p.add([K.xf(slotCap(0.0034, 0, 0.0014), { r: UP, p: [ax, 0.0306, -0.0220] }), K.xf(slotCap(0.0034, 0, 0.0014), { r: LEFT, p: [-0.0148, ay + 0.0010, -0.0220] })], M.steel); p.add(K.xf(K.merge([knurl(0.0105, 26, 0.0007, 0, 0.0070), slotCap(0.0088, 0.0066, 0.0086, { slot: 0.0022 })]), { p: [0, 0.0180, z1 - 0.0004] }), m);
  p.add(K.box(0.0120, 0.0022, 0.0165, { bevel: 0.0010, p: [0, 0.0312, 0.0120] }), M.rubber); p.mesh(plate('laser', 0.0230, 0.0088), { p: [-0.0151, 0.0190, 0.0050], r: [0, -90, 180] }); p.mesh(K.marking('LS-117G   5 mW', { h: 0.0026, opacity: 0.55 }), { p: [0, 0.03085, -0.0060], r: [-90, 0, 90] });
  const E = emitter(p, { x: ax, y: ay, z: z0 + 0.0020, r: 0.0030 }); p.build(root); return { laser: K.anchor(root, 'laser', [ax, ay, z0]), setOn: (a, b) => E(b) };
}
/** AN/PEQ-15: a flat, wide box with the emitters across its nose; sits on the top rail or on the side */
function peq(root, { M, spec, stats }) {
  const p = new K.Part('peq'), m = M.alu, zf = -0.0580, zr = 0.0530;
  p.add(railClamp(-0.0200, 0.0260, { top: 0.0062, w: 0.0165 }), m); p.add(K.xf(K.merge([knurl(0.0080, 22, 0.0010, 0, 0.0080), slotCap(0.0062, 0.0078, 0.0096)]), { r: LEFT, p: [-0.0165, 0.0005, 0.0030] }), m); p.add(K.xf(boltHead(0.0036, 0, 0.0014), { r: RIGHT, p: [0.0165, 0.0008, 0.0030] }), M.steel);
  // housing: shallow tray with cut corners, a raised deck, and the two optical barrels running through it
  const plan = (o, a, b) => [[-0.0350 + o, a + 0.010, 0.003], [-0.0280 + o, a, 0.003], [0.0280 - o, a, 0.003], [0.0350 - o, a + 0.010, 0.003], [0.0350 - o, b - 0.012, 0.004], [0.0270 - o, b, 0.004], [-0.0270 + o, b, 0.004], [-0.0350 + o, b - 0.012, 0.004]];
  let shell = K.top(plan(0, zf + 0.0060, zr), 0.0058, 0.0215, { bevel: 0.0014, bseg: 2 }); shell = K.csg(shell, [K.top(plan(0.0035, zf + 0.016, zr - 0.008), 0.0180, 0.0310, { bevel: 0.0016, bseg: 2 }), K.cyl(0.0118, zf + 0.0020, zr - 0.0240, { ch: 0.0010, p: [0.0215, 0.0170, 0] }), K.cyl(0.0108, zf + 0.0030, zr - 0.0040, { ch: 0.0010, p: [-0.0215, 0.0170, 0] })], 'add');
  const lx = -0.0010, seam = K.csg(K.top(plan(-0.002, zf, zr + 0.002), 0.0133, 0.0139, { bevel: 0 }), K.top(plan(0.0006, zf + 0.0066, zr - 0.0006), 0.0130, 0.0142, { bevel: 0 }));
  shell = K.csg(shell, [seam, K.cyl(0.0092, zf - 0.001, zf + 0.0050, { ch: 0, p: [0.0215, 0.0170, 0] }), K.cyl(0.0070, zf - 0.001, zf + 0.0080, { ch: 0, p: [-0.0215, 0.0170, 0] }), K.cyl(0.0052, zf, zf + 0.0130, { ch: 0, p: [lx, 0.0150, 0] }), ...K.ribs(4, 0.0052, (d) => K.box(0.0020, 0.0110, 0.0022, { bevel: 0, p: [0.0354, 0.0120, 0.0140 + d] })), ...K.ribs(4, 0.0052, (d) => K.box(0.0020, 0.0110, 0.0022, { bevel: 0, p: [-0.0354, 0.0120, 0.0140 + d] }))]); p.add(shell, m);
  // illuminator with its knurled focus ring, visible and infrared aiming lasers
  p.add(K.xf(knurl(0.0122, 30, 0.0008, zf - 0.0030, zf + 0.0045, 0.0096), { p: [0.0215, 0.0170, 0] }), M.polymerFine); const L = lamp(p, M, { r: 0.0094, z: zf - 0.0004, depth: 0.0050, x: 0.0215, y: 0.0170, ir: true });
  p.add([K.tube(0.0069, 0.0036, zf + 0.0014, zf + 0.0060, { p: [-0.0215, 0.0170, 0] }), K.tube(0.0051, 0.0028, zf + 0.0050, zf + 0.0100, { p: [lx, 0.0150, 0] })], M.steel); p.add([K.cyl(0.0037, zf + 0.0052, zf + 0.0058, { p: [-0.0215, 0.0170, 0], ch: 0 }), K.cyl(0.0029, zf + 0.0092, zf + 0.0098, { p: [lx, 0.0150, 0], ch: 0 })], M.bore);
  // adjusters, battery cap, mode knob, fire button, remote jack
  p.add([K.xf(slotCap(0.0042, 0, 0.0018), { r: UP, p: [-0.0215, 0.0276, zf + 0.0180] }), K.xf(slotCap(0.0042, 0, 0.0020), { r: LEFT, p: [-0.0346, 0.0165, zf + 0.0240] }), K.xf(slotCap(0.0042, 0, 0.0018), { r: UP, p: [0.0215, 0.0284, zf + 0.0180] }), K.xf(slotCap(0.0042, 0, 0.0020), { r: RIGHT, p: [0.0346, 0.0165, zf + 0.0240] })], M.steel);
  p.add(K.xf(K.merge([knurl(0.0108, 24, 0.0007, 0, 0.0065), slotCap(0.0090, 0.0060, 0.0084, { slot: 0.0024 })]), { p: [-0.0215, 0.0170, zr - 0.0050] }), m); p.add(K.xf(K.merge([K.cyl(0.0086, 0, 0.0018), knurl(0.0078, 14, 0.0012, 0.0016, 0.0062), K.box(0.0030, 0.0150, 0.0022, { p: [0, 0, 0.0070], bevel: 0.0006 })]), { r: [-90, 0, 0], p: [0.0190, 0.0306, zr - 0.0220] }), M.polymerFine);
  p.add(K.xf(K.lathe([[-0.001, 0], [-0.001, 0.0070], [0.0010, 0.0070], [0.0020, 0.0060], [0.0024, 0.0030], [0.0025, 0]]), { r: UP, p: [-0.0010, 0.0308, zr - 0.0220] }), M.rubber); p.add(K.tube(0.0088, 0.0074, -0.001, 0.0012, { r: UP, p: [-0.0010, 0.0308, zr - 0.0220] }), m); p.add(K.cyl(0.0046, zr - 0.002, zr + 0.0075, { p: [0.0060, 0.0145, 0] }), M.rubber);
  const top = 0.03108, turn = [-90, 0, 0]; p.mesh(plate('peq', 0.0390, 0.0150), { p: [0, top, -0.0165], r: turn }); p.mesh(plate('laser', 0.0190, 0.0073), { p: [0.0350 + 0.00008, 0.0160, -0.0090], r: [0, 90, 0] }); p.mesh(label([['O', -62], ['P', -28], ['AL', 6], ['DL', 40], ['AH', 76], ['DH', 112]], 0.0135), { p: [0.0190, top, zr - 0.0220], r: turn });
  const pad = spec.action === 'ar' && stats?.loadout?.handguard !== 'classic';
  if (pad) { p.add(K.box(0.0190, 0.0062, 0.0540, { bevel: 0.0018, p: [0, 0.0030, 0.1030] }), M.rubber); for (const z of [0.0900, 0.1140]) p.add(K.box(0.0120, 0.0018, 0.0190, { bevel: 0.0008, p: [0, 0.0066, z] }), M.polymerFine); cable([[0.0060, 0.0145, zr + 0.0060], [0.0070, 0.0135, zr + 0.0130], [0.0110, 0.0090, zr + 0.0180], [0.0090, 0.0048, zr + 0.0220], [0.0040, 0.0036, zr + 0.0260]], M, p); }
  else cable([[0.0060, 0.0145, zr + 0.0060], [0.0050, 0.0150, zr + 0.0140], [-0.0060, 0.0185, zr + 0.0190], [-0.0290, 0.0200, zr + 0.0110], [-0.0375, 0.0180, zr - 0.0100], [-0.0372, 0.0165, zr - 0.0330]], M, p), p.add(K.box(0.0050, 0.0110, 0.0300, { bevel: 0.0014, p: [-0.0372, 0.0165, zr - 0.0480] }), M.rubber);
  const E = emitter(p, { x: lx, y: 0.0150, z: zf + 0.0088, r: 0.0026 }); p.build(root);
  return { light: K.anchor(root, 'light', [0.0215, 0.0170, zf]), laser: K.anchor(root, 'laser', [lx, 0.0150, zf]), setOn: (a, b) => { L(a); E(b); } };
}
/** pistol unit under the dust cover (X300 pattern): light, or a flat-nosed laser module on the same chassis */
function pistolLight(root, { M }, green) {
  const p = new K.Part('pistolLight'), m = M.receiver, y = 0.0172, zf = green ? -0.0330 : -0.0470, rear = 0.0290;
  // chassis: jaws up the sides of the frame rail, belly with a finger scallop
  p.add(K.front([[-0.0136, -0.0062, 0.0012], [-0.0108, -0.0062, 0.0006], [-0.0108, 0.0004], [0.0108, 0.0004], [0.0108, -0.0062, 0.0006], [0.0136, -0.0062, 0.0012], [0.0146, 0.0080, 0.003], [0.0140, 0.0240, 0.006], [0.0085, 0.0312, 0.006], [-0.0085, 0.0312, 0.006], [-0.0140, 0.0240, 0.006], [-0.0146, 0.0080, 0.003]].reverse(), green ? zf : -0.0170, 0.0180, { bevel: 0.0011, bseg: 2 }), m);
  p.add(K.front([[-0.0100, 0.0010, 0.002], [0.0100, 0.0010, 0.002], [0.0132, 0.0080, 0.003], [0.0120, 0.0240, 0.005], [0.0070, 0.0285, 0.005], [-0.0070, 0.0285, 0.005], [-0.0120, 0.0240, 0.005], [-0.0132, 0.0080, 0.003]], 0.0174, rear, { bevel: 0.0012, bseg: 2 }), M.polymerFine);
  for (const k of BOTH) { p.add(K.side([[rear - 0.0020, 0.0040, 0.002], [rear + 0.0085, 0.0062, 0.002], [rear + 0.0085, 0.0180, 0.003], [rear - 0.0020, 0.0205, 0.002]], 0.0068, { bevel: 0.0011, x: k * 0.0088 }), M.polymerFine); p.add(K.ribs(4, 0.0028, (d) => K.box(0.0012, 0.0011, 0.0070, { bevel: 0.0003, p: [k * 0.0126, 0.0120 + d, rear + 0.0030] })), M.polymerFine); }
  p.add(crossNut(0.0142, 0.0030, 0.0020, 1, 0.0050), M.steel); p.add(K.xf(boltHead(0.0032, 0, 0.0012), { r: LEFT, p: [-0.0143, 0.0030, 0.0020] }), M.steel);
  if (green) {
    const ax = 0, ay = 0.0135; p.add(K.tube(0.0056, 0.0030, zf - 0.0010, zf + 0.0030, { p: [ax, ay, 0] }), M.brass); p.add(K.cyl(0.0031, zf - 0.0004, zf + 0.0002, { p: [ax, ay, 0], ch: 0 }), M.bore); p.add(K.xf(slotCap(0.0060, 0, 0.0014, { slot: 0.0018 }), { r: [0, 180, 0], p: [0, 0.0245, zf + 0.0002] }), M.steel); p.add([K.xf(slotCap(0.0024, 0, 0.0010), { r: RIGHT, p: [0.0143, 0.0150, zf + 0.0100] }), K.xf(slotCap(0.0024, 0, 0.0010), { r: [90, 0, 180], p: [0, 0.0314, zf + 0.0100] })], M.steel);
    p.mesh(plate('laser', 0.0210, 0.0080), { p: [-0.01455, 0.0165, -0.0080], r: [0, -90, 180] }); const E = emitter(p, { x: ax, y: ay, z: zf - 0.0006, r: 0.0029 }); p.build(root); return { laser: K.anchor(root, 'laser', [ax, ay, zf - 0.0012]), setOn: (a, b) => E(b) };
  }
  const at = { p: [0, y, 0] }, head = K.lathe([[zf, 0.0124], [zf, 0.0136], [zf + 0.0008, 0.0143], [zf + 0.0080, 0.0143], [zf + 0.0084, 0.0137], [zf + 0.0096, 0.0137], [zf + 0.0100, 0.0143], [-0.0180, 0.0143], [-0.0150, 0.0132], [-0.0120, 0.0120], [-0.0120, 0.0030], [zf + 0.0180, 0.0030], [zf + 0.0180, 0.0124], [zf, 0.0124]], { ...at, seg: 52 });
  p.add(K.csg(head, [...Array.from({ length: 6 }, (_, i) => K.xf(K.xf(K.box(0.0060, 0.0060, 0.0024, { bevel: 0, p: [0, 0.0136, zf] }), { r: [0, 0, i * 60 + 30] }), at)), ...BOTH.map((k) => K.box(0.0030, 0.0110, 0.0120, { bevel: 0, p: [k * 0.0151, y, -0.0270] }))]), m); const L = lamp(p, M, { r: 0.0123, z: zf + 0.0018, depth: 0.0150, y });
  p.mesh(K.marking('X300U-B   1000 LM', { h: 0.0026, opacity: 0.6 }), { p: [0.01465, 0.0150, -0.0020], r: [0, 90, 180] }); p.mesh(K.marking('SUREFIRE', { h: 0.0032, opacity: 0.6 }), { p: [-0.01465, 0.0150, -0.0020], r: [0, -90, 180] }); p.build(root);
  return { light: K.anchor(root, 'light', [0, y, zf + 0.0010]), setOn: (a) => L(a) };
}
const TAC = { light, laser, peq };
export function buildTactical(id, { M, spec, stats }) {
  const root = new THREE.Group(); root.name = `tactical:${id}`; return TAC[id] ? { root, ...TAC[id](root, { M, spec, stats }) } : { root };
}
