// Range furniture and military supplies. Every builder takes a Pen (local frame, y=0 on the floor) and adds to its batch.
import * as THREE from 'three';
import { box, cyl, lathe, ext, pipe, rod, surf, sheet, join, xf, R, TRAP, SINE } from './struct-kit.js';
import { fbm2, rng } from '../core/math.js';
const OLIVE = '#5d6346', PAINT = { olive: '#4a4f38', dark: '#2b2d24', red: '#64281e', orange: '#c1501c', white: '#b9b5a6', yellow: '#b98d24', grey: '#6e706a', blue: '#34495a', black: '#191a18', tan: '#8d7c58' };
export { PAINT };

/* ---------- sandbags (instanced) ---------- */
export function sandbagGeo(nu = 20, nv = 14) {
  const L = 0.54, W = 0.31, H = 0.145;
  const g = surf((u, v) => {
    const a = u * Math.PI * 2, t = v * 2 - 1, e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.8)), 0.55), cx = Math.cos(a), cy = Math.sin(a), sq = (q, n) => Math.sign(q) * Math.pow(Math.abs(q), n);
    const wr = 1 + 0.16 * fbm2(t * 3.2 + 3, Math.cos(a) * 1.6, 3, 5) + 0.07 * Math.sin(a * 7 + t * 3) * Math.pow(Math.abs(t), 3), sag = -0.012 * Math.cos(t * 4) * (1 - e);
    return [t * L / 2 * (1 + 0.02 * cy), sq(cy, 0.72) * H / 2 * (0.07 + 0.93 * e) * wr + sag, -sq(cx, 0.72) * W / 2 * (0.66 + 0.34 * e) * wr];
  }, nu, nv, 0.86, 0.54);
  // close the shading seam where u wraps
  const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, v = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  const cap = (s) => xf(box(0.026, 0.009, 0.2, nu > 12 ? 0.003 : 0), [s * (L / 2 + 0.01), -0.001, 0], [0, 0, s * -14]);
  return join([g, cap(1), cap(-1)]);
}
export class Bags {
  constructor() { this.m = []; this.c = []; }
  add(pen, x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
    const D = Math.PI / 180, j = (a) => (R() - 0.5) * 2 * a, m = pen.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x + j(0.012), y + j(0.004), z + j(0.012)), new THREE.Quaternion().setFromEuler(new THREE.Euler((rx + j(3)) * D, (ry + j(4)) * D, (rz + j(2.5)) * D)), new THREE.Vector3(s * (1 + j(0.05)), s * (1 + j(0.07)), s * (1 + j(0.05)))));
    this.m.push(m); const k = 0.78 + R() * 0.34, w = R() * 0.08; this.c.push(new THREE.Color(k * (1 + w), k, k * (1 - w)));
  }
  /** running-bond wall along local X; rows of bags lying along the wall, `deep` rows thick */
  wall(pen, len, rows, { deep = 1, end = 0 } = {}) {
    for (let r = 0; r < rows; r++) { const l = len - end * r * 0.5, n = Math.max(1, Math.round(l / 0.5)), off = r % 2 ? 0.25 : 0; for (let d = 0; d < deep; d++) for (let i = 0; i < n - (r % 2 && !end ? 0 : 0); i++) { const x = -l / 2 + 0.25 + i * (l / n) + off; if (x > l / 2 + 0.02) continue; this.add(pen, x, 0.068 + r * 0.122, (d - (deep - 1) / 2) * 0.29); } }
    pen.collide(len, rows * 0.125, 0.32 * deep); pen.contact(len + 0.5, 0.36 * deep + 0.5);
  }
  build(parent, geo, material, world, name) {
    if (!this.m.length) return null; const g = geo.clone(); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    const im = new THREE.InstancedMesh(g, material, this.m.length); this.m.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, this.c[i]); }); im.castShadow = im.receiveShadow = true; im.name = name; im.computeBoundingSphere(); im.computeBoundingBox(); parent.add(im); world.addShootable(im, { surface: 'sandbag', thickness: Infinity }); return im;
  }
}

/* ---------- ammunition and crates ---------- */
export function ammoCan(p, A, { open = false } = {}) {
  const q = p.tint(PAINT.olive).vary(0.15), w = 0.155, h = 0.175, l = 0.28;
  q.box('paint', w, h, l, 0, h / 2, 0, 0.008); q.box('paint', w + 0.008, 0.012, l + 0.008, 0, h - 0.006, 0, 0.003);
  const lid = open ? q.sub(-w / 2 - 0.004, h + 0.004, 0, 0, 0, 112) : q.sub(-w / 2 - 0.004, h + 0.004, 0);
  lid.box('paint', w + 0.012, 0.016, l + 0.012, w / 2 + 0.004, 0.006, 0, 0.004); lid.box('paint', w * 0.6, 0.005, l * 0.7, w / 2, 0.0155, 0, 0.002);
  lid.pipe('gunmetal', [[w / 2, 0.016, -0.07], [w / 2, 0.026, -0.06], [w / 2, 0.026, 0.06], [w / 2, 0.016, 0.07]], 0.0035);
  q.box('paint', 0.006, 0.07, 0.045, w / 2 + 0.005, h * 0.72, 0, 0.002); q.cyl('gunmetal', 0.004, 0.05, w / 2 + 0.01, h * 0.93, 0, { rot: [90, 0, 0], seg: 8 }); q.box('paint', w * 0.7, 0.07, 0.004, 0, h * 0.55, l / 2 + 0.002, 0.0015);
  p.label('stencil', A.can[0], 0.2, 0.09, w / 2 + 0.0015, h * 0.4, 0, [0, 90, 0]); p.label('stencil', A.can[0], 0.2, 0.09, -w / 2 - 0.0015, h * 0.42, 0, [0, -90, 0]);
  if (open) { q.tint('#0a0a08').box('paint', w - 0.02, 0.002, l - 0.02, 0, h * 0.7, 0); for (let i = 0; i < 26; i++) { const x = -0.055 + R() * 0.11, z = -0.115 + R() * 0.23, a = R() * 180; p.cyl('brass', 0.0048, 0.045, x, h * 0.7 + 0.008 + R() * 0.012, z, { rot: [90, a, R() * 20], seg: 8 }); } }
}
/** Soviet-pattern wooden ammunition crate */
export function ammoCrate(p, A, { v = 0, open = false } = {}) {
  const w = 0.49, h = 0.16, d = 0.35, t = 0.014, q = p.tint([ '#7d8461', '#8b8a66', '#978b70' ][v % 3], 1.0).vary(0.12);
  for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) q.vary(0.08).box('timber', w, h / 2 - 0.002, t, 0, h * (0.25 + 0.5 * i), s * (d / 2 - t / 2), 0.0018); q.box('timber', t, h - 0.004, d - 2 * t, s * (w / 2 - t / 2), h / 2, 0, 0.0018); for (const y of [0.028, h - 0.028]) q.box('timber', 0.016, 0.034, d - 0.01, s * (w / 2 + 0.008), y, 0, 0.003); q.pipe('canvas', [[s * (w / 2 + 0.014), 0.09, -0.07], [s * (w / 2 + 0.032), 0.06, -0.035], [s * (w / 2 + 0.032), 0.06, 0.035], [s * (w / 2 + 0.014), 0.09, 0.07]], 0.006, { curved: true, seg: 10 }); }
  const lid = open ? q.sub(0, h, -d / 2, 0, -108, 0) : q.sub(0, h, -d / 2); for (let i = 0; i < 3; i++) lid.vary(0.08).box('timber', w + 0.004, 0.015, d / 3 - 0.002, 0, 0.0085, d * (i + 0.5) / 3, 0.002); for (const x of [-0.17, 0.17]) lid.box('timber', 0.042, 0.012, d - 0.02, x, 0.022, d / 2, 0.003);
  for (const x of [-0.17, 0.17]) { p.box('metalBare', 0.026, 0.055, 0.004, x, h - 0.02, d / 2 + 0.002, 0.001); p.box('metalBare', 0.03, 0.02, 0.012, x, h - 0.004, d / 2 + 0.006, 0.003); }
  p.label('stencil', A.crate[v % A.crate.length], 0.3, 0.12, 0, h / 2, d / 2 + 0.0015); p.label('stencil', A.crate[(v + 1) % A.crate.length], 0.3, 0.12, 0, h / 2, -d / 2 - 0.0015, [0, 180, 0]);
  if (open) { q.tint('#1a1610').box('timber', w - 0.03, 0.004, d - 0.03, 0, h * 0.55, 0); for (let i = 0; i < 12; i++) p.tint('#85775c').vary(0.1).box('cardboard', 0.07, 0.032, 0.095, -0.19 + (i % 6) * 0.076, h * 0.55 + 0.02 + R() * 0.008, i < 6 ? -0.08 : 0.07, 0.002, [0, (R() - 0.5) * 8, 0]); }
}
/** Plywood transit case w*h*d with battens */
export function transitCase(p, A, w, h, d, label = 0, tint = '#a9a48c') {
  const q = p.tint(tint).vary(0.1); q.box('plywood', w - 0.036, h - 0.1, d - 0.036, 0, h / 2 + 0.03, 0, 0.002);
  for (const x of [-1, 1]) { q.box('timber', 0.09, 0.08, d, x * (w / 2 - 0.12), 0.04, 0, 0.005); for (const z of [-1, 1]) { q.vary(0.1).box('timber', 0.07, h - 0.08, 0.02, x * (w / 2 - 0.035), h / 2 + 0.04, z * (d / 2 - 0.01), 0.003); } for (const y of [0.11, h - 0.035]) q.vary(0.1).box('timber', 0.02, 0.07, d - 0.04, x * (w / 2 - 0.01), y, 0, 0.003); }
  for (const z of [-1, 1]) for (const y of [0.115, h - 0.035]) q.vary(0.1).box('timber', w - 0.14, 0.07, 0.02, 0, y, z * (d / 2 - 0.01), 0.003);
  for (const x of [-0.25, 0.25]) p.tint('#77776f').box('metalBare', 0.02, 0.004, d + 0.004, x * w, h - 0.018, 0);
  const lw = Math.min(w * 0.72, 0.9), r = A.transit[label % A.transit.length]; p.label('stencil', r, lw, lw * 0.4, 0, h / 2 + 0.03, d / 2 - 0.016); p.label('stencil', r, lw, lw * 0.4, 0, h / 2 + 0.03, -d / 2 + 0.016, [0, 180, 0]);
  p.collide(w, h, d); p.contact(w + 0.4, d + 0.4);
}
export function pallet(p) { const q = p.vary(0.15); for (let i = 0; i < 7; i++) q.vary(0.14).box('timber', 1.2, 0.022, 0.098, 0, 0.133, -0.35 + i * 0.1167, 0.003); for (const z of [-0.35, 0, 0.35]) { for (const x of [-0.53, 0, 0.53]) q.box('timber', 0.145, 0.078, 0.1, x, 0.061, z, 0.004); q.box('timber', 1.2, 0.022, 0.1, 0, 0.011, z, 0.003); } }
export function drum(p, color = PAINT.olive, { lying = false, rusty = false } = {}) {
  const r = 0.286, h = 0.88, bead = (y) => [[y - 0.022, r], [y - 0.008, r + 0.009], [y + 0.008, r + 0.009], [y + 0.022, r]];
  const g = lathe([[0.022, 0], [0.022, r - 0.018], [0, r - 0.01], [0, r + 0.004], [0.016, r + 0.004], [0.022, r], ...bead(0.3), ...bead(0.58), [h - 0.022, r], [h - 0.016, r + 0.004], [h, r + 0.004], [h, r - 0.01], [h - 0.02, r - 0.018], [h - 0.02, 0]], 28);
  const q = lying ? p.sub(0, r + 0.006, h / 2, 0, -90, 0) : p, c = q.tint(color).vary(0.14); c.geo(rusty ? 'rust' : 'paint', g, 0, 0, 0, 0, R() * 360); c.cyl('metalBare', 0.032, 0.014, 0.19, h - 0.015, 0, { ch: 0.003 }); c.cyl('metalBare', 0.017, 0.012, -0.19, h - 0.015, 0, { ch: 0.002, seg: 10 });
}
export function jerrycan(p, c = PAINT.olive) {
  const q = p.tint(c).vary(0.12), w = 0.345, h = 0.41, d = 0.16; q.geo('paint', ext([[-w / 2, 0, 0.03], [w / 2, 0, 0.03], [w / 2, h - 0.06, 0.03], [w / 2 - 0.09, h, 0.02], [-w / 2, h, 0.03]], d, { b: 0.014 }));
  for (const s of [-1, 1]) for (const a of [38, -38]) q.box('paint', 0.36, 0.02, 0.008, 0, h * 0.44, s * d / 2, 0.003, [0, 0, a]); for (const z of [-0.05, 0, 0.05]) q.pipe('paint', [[-0.1, h - 0.005, z], [-0.09, h + 0.04, z], [0.03, h + 0.04, z], [0.04, h - 0.005, z]], 0.008);
  q.cyl('metalBare', 0.028, 0.05, 0.125, h - 0.012, 0, { rot: [0, 0, -40], ch: 0.004 }); q.box('metalBare', 0.05, 0.012, 0.05, 0.145, h + 0.012, 0, 0.003, [0, 0, -40]);
}
export function tyre(p, r = 0.38, w = 0.24, lug = 22, key = 'rubber') {
  const b = r * 0.56, q = p; q.geo(key, lathe([[-w * 0.36, b], [-w * 0.44, b + 0.015], [-w / 2, r * 0.8], [-w * 0.46, r * 0.95], [-w * 0.38, r * 0.985], [w * 0.38, r * 0.985], [w * 0.46, r * 0.95], [w / 2, r * 0.8], [w * 0.44, b + 0.015], [w * 0.36, b], [0, b - 0.02], [-w * 0.36, b]], 30));
  const L = []; for (let i = 0; i < lug; i++) for (const s of [-1, 1]) L.push(xf(xf(box(r * 0.03 + 0.012, w * 0.42, r * 0.115, 0.004), [r * 0.985, s * w * 0.255, 0], [s * 24, 0, 0]), [0, 0, 0], [0, (i + (s > 0 ? 0.5 : 0)) / lug * 360, 0])); q.geo(key, L);
}
export function bucket(p, key = 'metalBare') { p.geo(key, lathe([[0.012, 0], [0.012, 0.098], [0, 0.102], [0, 0.108], [0.02, 0.108], [0.27, 0.146], [0.274, 0.15], [0.28, 0.146], [0.274, 0.141], [0.02, 0.102], [0.02, 0]], 26)); p.pipe('metalBare', [[-0.148, 0.255, 0], [-0.13, 0.16, 0.1], [0, 0.11, 0.16], [0.13, 0.16, 0.1], [0.148, 0.255, 0]], 0.003, { curved: true, seg: 18 }); }

/* ---------- range furniture ---------- */
/** Shooting bench 1.5 x 0.76 x 0.78; the shooter stands on +Z */
export function bench(p, bags, A, i) {
  const h = 0.8, w = 1.5, d = 0.74, wood = p.tint('#9b8f78').vary(0.08);
  for (let k = 0; k < 5; k++) wood.vary(0.13).box('timber', w + (R() - 0.5) * 0.012, 0.042, d / 5 - 0.004, 0, h - 0.021, -d / 2 + d / 5 * (k + 0.5), 0.004);
  const st = p.tint('#a29c93'); for (const x of [-1, 1]) { for (const z of [-1, 1]) { st.box('metalPainted', 0.05, h - 0.045, 0.05, x * (w / 2 - 0.1), (h - 0.045) / 2, z * (d / 2 - 0.08), 0.005); st.box('metalPainted', 0.11, 0.006, 0.11, x * (w / 2 - 0.1), 0.004, z * (d / 2 - 0.08), 0.001); } st.box('metalPainted', 0.04, 0.04, d - 0.2, x * (w / 2 - 0.1), 0.18, 0, 0.004); st.box('metalPainted', 0.04, 0.05, d - 0.06, x * (w / 2 - 0.1), h - 0.068, 0, 0.004); st.rod('metalPainted', [x * (w / 2 - 0.12), h - 0.09, 0.1], [x * (w / 2 - 0.42), h - 0.05, 0.1], 0.012); }
  st.box('metalPainted', w - 0.24, 0.04, 0.04, 0, 0.18, -d / 2 + 0.08, 0.004); st.box('metalPainted', w - 0.24, 0.05, 0.04, 0, h - 0.068, d / 2 - 0.08, 0.004);
  for (let k = 0; k < 10; k++) p.cyl('metalBare', 0.007, 0.004, (k < 5 ? -1 : 1) * (w / 2 - 0.1), h + 0.001, -d / 2 + d / 5 * ((k % 5) + 0.5), { seg: 8, ch: 0.0015 });
  p.tint('#8f8f88').box('rubber', 0.78, 0.005, 0.42, 0.06, h + 0.003, 0.12, 0.002);
  p.collide(w, h, d); p.contact(w + 0.3, d + 0.3, 0, 0, 1, 0.032);
  // front rest: two bags crosswise and one on top, plus a small rear bag
  const y = h + 0.062, dx = [0, 0.05, -0.04, 0.02][i % 4]; bags.add(p, -0.18 + dx, y, -0.2, 88, 0, 0, 0.86); bags.add(p, 0.13 + dx, y, -0.2, 93, 0, 0, 0.86); if (i % 3 !== 1) bags.add(p, -0.02 + dx, y + 0.108, -0.2, 3, 0, 0, 0.84); bags.add(p, 0.12, h + 0.03, 0.24, 20 + i * 31, 0, 0, 0.46);
}
export function spottingScope(p) {
  const q = p.tint('#3b3f31'), h = 0.3; for (const a of [90, 210, 330]) { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); p.rod('gunmetal', [c * 0.02, h - 0.06, s * 0.02], [c * 0.15, 0.01, s * 0.15], 0.007, 8); p.cyl('rubber', 0.011, 0.016, c * 0.152, 0.008, s * 0.152, { seg: 10 }); }
  p.cyl('gunmetal', 0.024, 0.05, 0, h - 0.05, 0, { ch: 0.004 }); p.box('gunmetal', 0.04, 0.022, 0.07, 0, h - 0.012, 0, 0.004); p.rod('gunmetal', [0, h - 0.02, 0], [0.03, h - 0.08, 0.15], 0.005, 8);
  const t = q.sub(0, h + 0.045, 0, 0, 86, 0); // lathe axis Y becomes the optical axis, pointing downrange
  const body = (prof, key) => q.sub(0, h + 0.045, 0, 0, -88, 0).geo(key, lathe(prof, 26), 0, 0, 0, 0, 0, 0);
  body([[0.24, 0.0], [0.24, 0.036], [0.27, 0.041], [0.27, 0.046], [0.17, 0.046], [0.16, 0.043], [0.1, 0.034], [-0.02, 0.032], [-0.06, 0.036], [-0.09, 0.036], [-0.1, 0.026], [-0.1, 0]].reverse(), 'paint'); body([[0.262, 0.04], [0.262, 0]].reverse().map(([y, r]) => [y, r]), 'lens');
  const e = q.sub(0, h + 0.052, 0.1, 0, 47, 0); e.geo('paint', lathe([[-0.02, 0], [-0.02, 0.026], [0.02, 0.028], [0.05, 0.022], [0.07, 0.022], [0.07, 0]], 20)); e.geo('rubber', lathe([[0.068, 0], [0.068, 0.0245], [0.1, 0.0245], [0.108, 0.021], [0.1, 0.013], [0.1, 0]], 20));
}
export function earMuffs(p, c = '#8d2f1c') { // hanging from a hook at the origin
  p.pipe('gunmetal', [[0, 0.0, -0.05], [0, 0.0, 0.02], [0, 0.02, 0.03]], 0.004); const P = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14; P.push([Math.cos(a) * 0.072, -0.082 + Math.sin(a) * 0.078, 0.008]); } P.unshift([0.07, -0.13, 0.008]); P.push([-0.07, -0.13, 0.008]); p.pipe('rubber', P, 0.0065, { curved: true, seg: 30 });
  for (const s of [-1, 1]) { p.tint(c).cyl('paint', 0.036, 0.026, s * 0.074, -0.14, 0.008, { rot: [0, 0, 90], ch: 0.008, seg: 20 }); p.cyl('rubber', 0.037, 0.018, s * 0.053, -0.14, 0.008, { rot: [0, 0, 90], ch: 0.006, seg: 20 }); }
}
export function cagedLamp(p) { // hangs from y=0
  p.tint(PAINT.grey).cyl('paint', 0.045, 0.05, 0, -0.025, 0, { ch: 0.006 }); p.cyl('gunmetal', 0.05, 0.014, 0, -0.057, 0, { ch: 0.003 }); p.geo('lamp', lathe([[-0.175, 0], [-0.172, 0.018], [-0.155, 0.036], [-0.12, 0.043], [-0.062, 0.043]], 16));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); p.pipe('gunmetal', [[c * 0.05, -0.06, s * 0.05], [c * 0.055, -0.14, s * 0.055], [c * 0.03, -0.185, s * 0.03], [0, -0.193, 0]], 0.0022, { rad: 5 }); } for (const y of [-0.095, -0.14]) p.geo('gunmetal', new THREE.TorusGeometry(0.055, 0.0022, 5, 18), 0, y, 0, 90);
}
export function reel(p, r = 0.42, w = 0.4) { // wooden cable drum lying on its rim, axis X
  const q = p.sub(0, r, 0, 0, 0, 90).tint('#b3a27e').vary(0.12); for (const s of [-1, 1]) { q.geo('timber', lathe([[s * w / 2 - 0.018, 0.04], [s * w / 2 - 0.018, r - 0.003], [s * w / 2 - 0.015, r], [s * w / 2 + 0.015, r], [s * w / 2 + 0.018, r - 0.003], [s * w / 2 + 0.018, 0.04]], 26)); for (let i = 0; i < 6; i++) q.cyl('metalBare', 0.012, 0.012, Math.cos(i * 1.047) * r * 0.5, s * (w / 2 + 0.02), Math.sin(i * 1.047) * r * 0.5, { seg: 6 }); }
  const P = []; const rows = Math.round(w / 0.028) - 1; for (let i = 0; i < rows; i++) { const y = -w / 2 + 0.034 + i * 0.028; P.push([y - 0.014, r * 0.7], [y - 0.007, r * 0.7 + 0.011], [y, r * 0.7 + 0.014], [y + 0.007, r * 0.7 + 0.011]); } P.push([w / 2 - 0.02, r * 0.7]); q.tint('#1b1b1b').geo('rubber', lathe(P, 26));
}
export function fieldChair(p) { const s = p.tint('#8f947a'); for (const x of [-0.2, 0.2]) { s.pipe('metalPainted', [[x, 0.01, 0.21], [x, 0.44, -0.17], [x, 0.44, 0.2], [x, 0.01, -0.21]], 0.011, { rad: 8 }); s.pipe('metalPainted', [[x, 0.44, 0.19], [x, 0.84, 0.27]], 0.011, { rad: 8 }); } s.geo('canvas', surf((u, v) => [(u - 0.5) * 0.42, 0.452 - 0.03 * Math.sin(u * Math.PI), (v - 0.5) * 0.38], 8, 2, 0.42, 0.38).rotateX(0)); s.geo('canvas', surf((u, v) => [(u - 0.5) * 0.42, 0.66 + v * 0.18, 0.237 + v * 0.035 + 0.03 * Math.sin(u * Math.PI)], 8, 2, 0.42, 0.18)); }

/* ---------- barriers and big stuff ---------- */
export function jersey(p, A, len = 2) {
  const q = p.tint('#c9c7bf').vary(0.12); q.geo('concreteDirty', ext([[-0.3, 0, 0.01], [0.3, 0, 0.01], [0.3, 0.075, 0.01], [0.13, 0.33, 0.03], [0.085, 0.81, 0.02], [-0.085, 0.81, 0.02], [-0.13, 0.33, 0.03], [-0.3, 0.075, 0.01]], len, { b: 0.012 }));
  for (const z of [-0.45, 0.45]) p.pipe('rust', [[0, 0.8, z - 0.06], [0, 0.86, z - 0.05], [0, 0.86, z + 0.05], [0, 0.8, z + 0.06]], 0.007); p.collide(0.5, 0.81, len); p.contact(0.95, len + 0.35);
}
export function fbs(p, w = 2.38, h = 0.58, d = 0.5) { p.vary(0.12).box('concreteDirty', w, h, d, 0, h / 2, 0, 0.014); for (const x of [-0.6, 0.6]) p.pipe('rust', [[x - 0.05, h - 0.01, 0], [x - 0.04, h + 0.05, 0], [x + 0.04, h + 0.05, 0], [x + 0.05, h - 0.01, 0]], 0.007); p.collide(w, h, d); p.contact(w + 0.3, d + 0.35); }
/** Earth-filled gabion wall along local X */
export function hesco(p, n, h = 1.37, w = 1.06, d = 1.06, seed = 1) {
  const L = n * w; for (let i = 0; i < n; i++) {
    const cx = -L / 2 + w * (i + 0.5), q = p.sub(cx, 0, 0).vary(0.13), s = seed * 17 + i * 5.3, bul = (u, v, k) => (0.045 + 0.05 * fbm2(u * 2.4 + s, v * 2.2 + k * 9, 3, 4)) * Math.sin(u * Math.PI) ** 0.6 * (0.55 + 0.45 * Math.sin(v * Math.PI)) + 0.012 * Math.sin(v * h / 0.0762 * Math.PI * 2 / 4) * Math.sin(u * Math.PI);
    for (const sg of [1, -1]) q.geo('hesco', surf((u, v) => [(u - 0.5) * w * sg, v * h, sg * (d / 2 + bul(u, v, sg))], 8, 9, w, h));
    if (i === 0 || i === n - 1) { const sg = i ? 1 : -1; for (const k of n === 1 ? [-1, 1] : [sg]) q.geo('hesco', surf((u, v) => [k * (w / 2 + bul(u, v, 3 + k)), v * h, -(u - 0.5) * d * k], 8, 9, d, h)); }
    q.geo('dirt', surf((u, v) => [(u - 0.5) * w, h - 0.05 + 0.13 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) + 0.05 * fbm2(u * 3 + s, v * 3, 3, 7), -(v - 0.5) * d], 7, 7, w, d)); // spoil heaped on top
    for (const sx of i === n - 1 ? [-1, 1] : [-1]) for (const sz of [-1, 1]) { p.tint('#8a8880').cyl('metalBare', 0.013, h + 0.03, cx + sx * w / 2, h / 2, sz * (d / 2 + 0.008), { seg: 6 }); }
    for (const sz of [-1, 1]) p.tint('#8a8880').rod('metalBare', [cx - w / 2, h + 0.004, sz * d / 2], [cx + w / 2, h + 0.004, sz * d / 2], 0.0035, 4);
  }
  p.collide(L + 0.08, h, d + 0.08); p.contact(L + 0.9, d + 0.9);
}
export function floodMast(p, H = 7, face = 0) {
  p.box('concreteDirty', 0.9, 0.3, 0.9, 0, 0.13, 0, 0.02); const q = p.tint('#8b8d84'); q.geo('metalPainted', lathe([[0.28, 0.09], [0.32, 0.09], [H * 0.5, 0.075], [H * 0.5 + 0.02, 0.06], [H, 0.052], [H + 0.02, 0]], 14)); q.box('metalPainted', 0.3, 0.02, 0.3, 0, 0.29, 0, 0.003); for (const x of [-0.11, 0.11]) for (const z of [-0.11, 0.11]) q.cyl('metalBare', 0.012, 0.06, x, 0.32, z, { seg: 6 });
  q.box('metalPainted', 0.24, 0.34, 0.14, 0, 1.4, 0.13, 0.008); const h = q.sub(0, H - 0.15, 0, face); h.box('metalPainted', 1.9, 0.07, 0.07, 0, 0, 0, 0.005);
  for (const x of [-0.72, -0.24, 0.24, 0.72]) { const l = h.sub(x, 0.06, 0.1, x * 14, 28, 0); l.tint('#3a3c38').geo('paint', ext([[-0.18, -0.14, 0.02], [0.18, -0.14, 0.02], [0.18, 0.14, 0.02], [-0.18, 0.14, 0.02]], 0.1, { b: 0.012 })); l.box('lamp', 0.31, 0.23, 0.006, 0, 0, 0.053); for (let k = -3; k <= 3; k++) l.tint('#3a3c38').box('paint', 0.004, 0.24, 0.045, k * 0.045, 0, -0.065); l.pipe('gunmetal', [[-0.2, 0, 0], [-0.2, -0.17, 0], [0.2, -0.17, 0], [0.2, 0, 0]], 0.008); }
  p.collide(0.5, 3, 0.5); p.contact(1.5, 1.5);
}
export function generator(p, A) {
  const q = p.tint('#5a6048'); q.box('metalPainted', 2.3, 0.16, 1.0, 0, 0.33, 0, 0.01); q.box('metalPainted', 2.1, 1.0, 0.92, 0, 0.93, 0, 0.025); q.box('metalPainted', 2.16, 0.05, 0.98, 0, 1.45, 0, 0.012);
  for (const s of [-1, 1]) { for (let k = 0; k < 11; k++) q.tint('#30342a').box('paint', 0.62, 0.05, 0.012, -0.62, 0.6 + k * 0.065, s * 0.466, 0, [s * 28, 0, 0]); for (const x of [0.1, 0.72]) { q.box('metalPainted', 0.56, 0.8, 0.014, x, 0.92, s * 0.465, 0.005); q.box('gunmetal', 0.03, 0.1, 0.02, x + 0.2, 0.95, s * 0.476, 0.004); } }
  q.tint('#23251f').box('paint', 0.36, 0.3, 0.02, 0.1, 1.1, 0.474, 0.004); for (let i = 0; i < 4; i++) q.tint(['#c9c5b5', '#c9c5b5', '#8f2a1a', '#3e6b34'][i]).cyl('paint', i < 2 ? 0.045 : 0.014, 0.012, 0 + i * 0.075 - (i < 2 ? 0 : -0.0), 1.13, 0.488, { rot: [90, 0, 0], seg: 16 });
  p.geo('rust', pipe([[-0.7, 1.45, 0], [-0.7, 1.72, 0], [-0.86, 1.82, 0]], 0.036, { rad: 10 })); const w = q.tint('#2d2f28'); for (const s of [-1, 1]) { tyre(p.sub(-0.1, 0.33, s * 0.62, 0, 90, 0), 0.33, 0.18, 18); w.cyl('paint', 0.18, 0.12, -0.1, 0.33, s * 0.62, { rot: [90, 0, 0], ch: 0.02 }); q.geo('paint', surf((u, v) => { const a = Math.PI * u; return [-0.1 - Math.cos(a) * 0.4, 0.36 + Math.sin(a) * 0.38, s * 0.62 + (v - 0.5) * 0.24 * s]; }, 10, 1, 1, 0.24)); }
  q.box('metalPainted', 1.1, 0.07, 0.07, 1.65, 0.33, 0, 0.005); q.cyl('metalPainted', 0.03, 0.5, 2.0, 0.25, 0.08); p.label('stencil', A.transit[3], 0.5, 0.2, 0.72, 1.12, 0.4745); p.collide(2.4, 1.5, 1.3); p.contact(2.9, 1.8);
  p.tint('#9a2018').cyl('paint', 0.06, 0.4, 1.12, 0.62, 0.3, { ch: 0.03 });
}

/* ---------- arms on the rack: merged generic silhouettes, butt at y=0, muzzle up, bore along Y, +Z = the sight side ---------- */
const prof = (pts, w, b = 0.002, holes) => ext(pts, w, { b, holes }); // profile in (along, up) -> stands upright below
function arm(p, parts) { const q = p.sub(0, 0, 0, 90, 0, 90); for (const [key, g, tint] of parts) (tint ? q.tint(tint) : q).geo(key, g); }
const bore = (r, a, b, y = 0) => xf(cyl(r, b - a, 14, 0.001), [(a + b) / 2, y, 0], [0, 0, 90]);
export function rifleAK(p, wood = '#8c6a52') {
  arm(p, [['gunmetal', prof([[0.27, -0.045], [0.53, -0.045], [0.53, 0.012, 0.006], [0.27, 0.02, 0.01]], 0.031)], ['gunmetal', prof([[0.275, 0.012], [0.5, 0.012], [0.5, 0.03, 0.01], [0.3, 0.035, 0.015]], 0.026, 0.005)], ['gunmetal', bore(0.0085, 0.52, 0.9)], ['gunmetal', bore(0.0095, 0.53, 0.72, 0.026)], ['gunmetal', bore(0.0115, 0.885, 0.925)], ['gunmetal', prof([[0.84, -0.012], [0.87, -0.012], [0.862, 0.052], [0.848, 0.052]], 0.012)], ['gunmetal', prof([[0.7, -0.012], [0.73, -0.012], [0.725, 0.034], [0.69, 0.034]], 0.018)], ['gunmetal', prof([[0.5, 0.025], [0.57, 0.03], [0.57, 0.048], [0.515, 0.045]], 0.02)],
    ['timber', prof([[0.53, -0.036, 0.01], [0.69, -0.03, 0.01], [0.69, -0.002], [0.53, -0.002]], 0.044, 0.006), wood], ['timber', prof([[0.57, 0.012], [0.69, 0.014], [0.69, 0.042, 0.008], [0.57, 0.044, 0.008]], 0.034, 0.005), wood], ['timber', prof([[0, -0.115, 0.012], [0.05, -0.115, 0.01], [0.28, -0.04], [0.28, 0.005], [0.02, -0.012, 0.01]], 0.036, 0.008), wood],
    ['timber', prof([[0.305, -0.045], [0.345, -0.045], [0.315, -0.135, 0.01], [0.275, -0.128, 0.01]], 0.03, 0.006), wood], ['gunmetal', prof([[0.42, -0.045], [0.485, -0.045], [0.51, -0.13], [0.565, -0.205, 0.004], [0.515, -0.24, 0.004], [0.452, -0.15]], 0.025, 0.003)], ['gunmetal', prof([[0.345, -0.047], [0.41, -0.047], [0.41, -0.082, 0.01], [0.345, -0.082, 0.01]], 0.01, 0.001, [[[0.35, -0.05], [0.405, -0.05], [0.405, -0.076, 0.008], [0.35, -0.076, 0.008]]])], ['gunmetal', xf(cyl(0.004, 0.03, 8), [0.43, 0.005, 0.028], [90, 0, 0])]]);
}
export function rifleAR(p) {
  arm(p, [['gunmetal', prof([[0.21, -0.03], [0.27, -0.058], [0.4, -0.058], [0.4, -0.014], [0.21, -0.012]], 0.028)], ['gunmetal', prof([[0.21, -0.014], [0.405, -0.014], [0.405, 0.026], [0.225, 0.026], [0.21, 0.014]], 0.03, 0.003)], ['gunmetal', prof([[0.23, 0.024], [0.71, 0.024], [0.71, 0.031], [0.23, 0.031]], 0.021)], ['gunmetal', ext(Array.from({ length: 8 }, (_, i) => [Math.cos((i + 0.5) * Math.PI / 4) * 0.024, Math.sin((i + 0.5) * Math.PI / 4) * 0.024]), 0.3, { b: 0.002 }).rotateY(Math.PI / 2).translate(0.558, 0, 0)], ['gunmetal', bore(0.009, 0.7, 0.8)], ['gunmetal', bore(0.0112, 0.795, 0.845)], ['gunmetal', bore(0.015, 0.05, 0.215, -0.004)],
    ['rubber', prof([[0, -0.13, 0.008], [0.035, -0.13, 0.01], [0.075, -0.04, 0.02], [0.17, -0.026], [0.17, 0.018, 0.008], [0, 0.018, 0.006]], 0.034, 0.006)], ['rubber', prof([[0.235, -0.05], [0.278, -0.055], [0.262, -0.15, 0.008], [0.212, -0.142, 0.01]], 0.03, 0.006)], ['rubber', prof([[0.335, -0.05], [0.395, -0.05], [0.408, -0.13], [0.425, -0.2, 0.004], [0.36, -0.215, 0.004], [0.345, -0.13]], 0.024, 0.003)],
    ['gunmetal', prof([[0.28, -0.058], [0.33, -0.058], [0.33, -0.084, 0.01], [0.28, -0.084, 0.01]], 0.01, 0.001, [[[0.285, -0.055], [0.325, -0.055], [0.325, -0.079, 0.008], [0.285, -0.079, 0.008]]])], ['gunmetal', prof([[0.3, 0.031], [0.35, 0.031], [0.345, 0.075, 0.008], [0.305, 0.075, 0.008]], 0.034, 0.003, [[[0.31, 0.04], [0.34, 0.04], [0.336, 0.069, 0.006], [0.314, 0.069, 0.006]]])], ['gunmetal', prof([[0.66, 0.031], [0.675, 0.031], [0.671, 0.058], [0.664, 0.058]], 0.01)]]);
}
export function rifleBolt(p, wood = '#78604c') {
  arm(p, [['gunmetal', bore(0.0145, 0.36, 0.6)], ['gunmetal', bore(0.0105, 0.6, 1.1)], ['gunmetal', bore(0.013, 1.1, 1.17)], ['timber', prof([[0, -0.13, 0.01], [0.04, -0.13, 0.01], [0.24, -0.062, 0.03], [0.29, -0.095, 0.02], [0.325, -0.09, 0.015], [0.35, -0.045, 0.02], [0.82, -0.034, 0.012], [0.82, -0.004], [0.35, -0.004], [0.27, -0.018, 0.02], [0.2, -0.004, 0.02], [0, -0.012, 0.01]], 0.044, 0.009), wood], ['gunmetal', bore(0.017, 0.3, 0.6, 0.062)], ['gunmetal', bore(0.025, 0.58, 0.66, 0.062)], ['gunmetal', bore(0.021, 0.27, 0.33, 0.062)], ['gunmetal', xf(cyl(0.012, 0.03, 12), [0.45, 0.085, 0])], ['gunmetal', xf(box(0.03, 0.04, 0.03, 0.004), [0.38, 0.03, 0])], ['gunmetal', xf(box(0.03, 0.04, 0.03, 0.004), [0.53, 0.03, 0])], ['gunmetal', rod([0.36, 0, 0.015], [0.345, -0.03, 0.06], 0.005, 8)], ['gunmetal', xf(new THREE.SphereGeometry(0.011, 10, 8), [0.343, -0.033, 0.064])], ['gunmetal', prof([[0.4, -0.04], [0.48, -0.04], [0.48, -0.09, 0.006], [0.4, -0.085, 0.006]], 0.02)]]);
}
export function shotgun(p) {
  arm(p, [['gunmetal', prof([[0.3, -0.04, 0.008], [0.5, -0.04], [0.5, 0.022], [0.32, 0.022, 0.02]], 0.034, 0.004)], ['gunmetal', bore(0.0115, 0.5, 0.98, 0.008)], ['gunmetal', bore(0.0125, 0.5, 0.92, -0.02)], ['rubber', prof([[0.6, -0.044, 0.012], [0.79, -0.044, 0.012], [0.79, -0.004], [0.6, -0.004]], 0.042, 0.008)], ['rubber', prof([[0, -0.135, 0.01], [0.03, -0.135, 0.01], [0.21, -0.075, 0.03], [0.31, -0.04], [0.31, 0.0], [0.02, -0.02, 0.01]], 0.036, 0.008)], ['gunmetal', prof([[0.35, -0.042], [0.41, -0.042], [0.41, -0.07, 0.01], [0.35, -0.07, 0.01]], 0.01, 0.001, [[[0.355, -0.04], [0.405, -0.04], [0.405, -0.065, 0.008], [0.355, -0.065, 0.008]]])], ['brass', xf(new THREE.SphereGeometry(0.003, 8, 6), [0.97, 0.022, 0])]]);
}
export function pistol(p) { // lying flat on its left side at y=0
  const q = p.sub(0, 0.015, 0, 0, -90, 0); q.geo('gunmetal', prof([[-0.09, 0.0], [0.095, 0.0], [0.095, 0.03, 0.004], [-0.09, 0.03, 0.006]], 0.027, 0.003)); q.geo('rubber', prof([[-0.082, 0.001], [0.085, 0.001], [0.085, -0.018, 0.004], [-0.02, -0.02], [-0.045, -0.1, 0.004], [-0.098, -0.088, 0.006]], 0.028, 0.004)); q.geo('gunmetal', prof([[-0.022, -0.017], [0.03, -0.017], [0.03, -0.044, 0.01], [-0.026, -0.046, 0.01]], 0.01, 0.001, [[[-0.018, -0.015], [0.025, -0.015], [0.025, -0.039, 0.008], [-0.021, -0.041, 0.008]]]));
}
