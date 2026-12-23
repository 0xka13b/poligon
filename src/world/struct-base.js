// Everything behind the firing line, plus the distance boards.
import * as THREE from 'three';
import { box, cyl, lathe, ext, sheet, surf, rod, join, xf, R, TRAP, SINE, plane } from './struct-kit.js';
import * as P from './struct-props.js';
import { truck, jeep } from './struct-vehicles.js';
import { ladder } from './struct-ladder.js';
import { LAYOUT } from './layout.js';
import { fbm2 } from '../core/math.js';
import { groundHeight } from './heightfield.js';
const { PAINT } = P;
export const FLOODS = [];

/** ISO 20 ft container, 6.06 x 2.44 x 2.59; length along X, doors at +X. open = [left, right] door angles in degrees */
export function container(p, A, key, id, { open = null, ground = true } = {}) {
  const L = 6.058, W = 2.438, H = 2.591, q = p.vary(0.1), post = 0.09;
  for (const x of [-1, 1]) for (const z of [-1, 1]) { q.box(key, post, H - 0.236, post, x * (L / 2 - post / 2), H / 2, z * (W / 2 - post / 2), 0.008); for (const y of [0.059, H - 0.059]) { q.box(key, 0.178, 0.118, 0.162, x * (L / 2 - 0.089), y, z * (W / 2 - 0.081), 0.01); p.tint('#050505').box('paint', 0.07, 0.05, 0.003, x * (L / 2 - 0.09), y, z * (W / 2 + 0.0005)); p.tint('#050505').box('paint', 0.003, 0.05, 0.07, x * (L / 2 + 0.0005), y, z * (W / 2 - 0.085)); } }
  for (const z of [-1, 1]) { q.box(key, L - 0.3, 0.14, 0.05, 0, 0.09, z * (W / 2 - 0.028), 0.006); q.box(key, L - 0.3, 0.06, 0.06, 0, H - 0.04, z * (W / 2 - 0.032), 0.006); q.geo(key, xf(sheet(L - 0.18, H - 0.22, 0.278, 0.036, TRAP), [0, 0, 0], [90, 0, 0]), 0, H / 2 + 0.03, z * (W / 2 - 0.052), 0, z > 0 ? 0 : 180); }
  q.geo(key, xf(sheet(W - 0.18, H - 0.26, 0.278, 0.036, TRAP), [0, 0, 0], [90, 0, 0]), -L / 2 + 0.045, H / 2 + 0.02, 0, 0, -90); q.box(key, 0.06, 0.14, W - 0.3, -L / 2 + 0.03, 0.09, 0, 0.006); q.box(key, 0.06, 0.09, W - 0.3, -L / 2 + 0.03, H - 0.06, 0, 0.006); q.geo(key, sheet(W - 0.1, L - 0.1, 0.278, 0.02, TRAP), 0, H - 0.045, 0, 0, 90);
  p.tint('#8a7a60').box('planks', L - 0.1, 0.03, W - 0.1, 0, 0.16, 0);
  q.box(key, 0.09, 0.15, W - 0.2, L / 2 - 0.045, 0.085, 0, 0.006); q.box(key, 0.09, 0.11, W - 0.2, L / 2 - 0.045, H - 0.065, 0, 0.006);
  for (const s of [-1, 1]) { // doors
    const dw = (W - 0.18) / 2, dh = H - 0.3, d = p.sub(L / 2 - 0.03, 0, s * (W / 2 - 0.09), open ? -s * open[s > 0 ? 1 : 0] : 0), D = new d.constructor(d.b, d.m, q.t), zc = -s * dw / 2, yc = 0.17 + dh / 2;
    D.box(key, 0.045, dh, dw - 0.012, 0, yc, zc, 0.006); for (let k = 0; k < 5; k++) D.box(key, 0.014, 0.11, dw - 0.2, 0.026, 0.42 + k * 0.43, zc, 0.006); d.box('rubber', 0.03, dh + 0.02, 0.022, 0.008, yc, -s * (dw - 0.008)); for (const y of [0.32, 0.95, 1.6, 2.2]) D.box(key, 0.03, 0.13, 0.1, 0.035, y, -s * 0.03, 0.005);
    for (const f of [0.3, 0.76]) { const z = -s * dw * f; d.tint('#9a9a94').cyl('metalBare', 0.017, H - 0.12, 0.062, H / 2, z, { seg: 10 }); for (const y of [0.1, H - 0.09]) d.tint('#8a8a84').box('metalBare', 0.05, 0.06, 0.08, 0.06, y, z, 0.008); for (const y of [0.42, 1.72, 2.2]) D.box(key, 0.04, 0.05, 0.09, 0.055, y, z, 0.006); d.tint('#9a9a94').box('metalBare', 0.014, 0.035, 0.44, 0.09, 1.1, z - s * (f > 0.5 ? -0.2 : 0.2), 0.004, [f > 0.5 ? 2 : -2, 0, 0]); D.box(key, 0.03, 0.09, 0.05, 0.07, 1.12, z - s * (f > 0.5 ? -0.38 : 0.38), 0.005); }
    if (s < 0) { d.label('stencil', A.cont[id].code, 0.82, 0.148, 0.0345, 2.18, zc, [0, 90, 0]); d.label('stencil', A.spec, 0.72, 0.48, 0.0345, 1.68, zc, [0, 90, 0]); } else d.label('stencil', A.cont[id].big, 0.9, 0.28, 0.0345, 2.12, zc, [0, 90, 0]);
    p.label('stencil', A.cont[id].big, 2.4, 0.75, -0.8 * s, 1.62, s * (W / 2 - 0.012), [0, s > 0 ? 0 : 180, 0]); p.label('stencil', A.cont[id].code, 1.2, 0.217, 2.0 * s, 2.24, s * (W / 2 - 0.012), [0, s > 0 ? 0 : 180, 0]);
  }
  if (open) { p.collide(L, H, 0.12, 0, H / 2, W / 2 - 0.05); p.collide(L, H, 0.12, 0, H / 2, -W / 2 + 0.05); p.collide(0.12, H, W, -L / 2 + 0.05, H / 2, 0); p.collide(L, 0.175, W); for (const s of [-1, 1]) p.sub(L / 2 - 0.03, 0, s * (W / 2 - 0.09), -s * open[s > 0 ? 1 : 0]).collide(0.1, H, W / 2 - 0.12, 0.03, H / 2, -s * (W / 4 - 0.03)); } else p.collide(L, H, W); if (ground) p.contact(L + 1.1, W + 1.1);
}
/** Frame tent, 6 (ridge, along X) x 5 m, entrance at +X */
function tent(p, A, seed = 0) {
  const L = 6, W = 4.8, e = 1.75, rh = 2.95, c = p.tint('#aeae93').vary(0.08), n = (u, v, k) => 0.05 * fbm2(u * 7 + seed, v * 5 + k * 9, 3, 6);
  for (const s of [-1, 1]) {
    c.geo('canvas', surf((u, v) => { const x = (u - 0.5) * (L + 0.24) * s, sag = 0.11 * Math.sin(v * Math.PI) * (0.35 + 0.65 * Math.abs(Math.sin(u * Math.PI * 3))); return [x, e + (rh - e) * v - sag - 0.05 * (1 - v) + n(u, v, s) * 0.5, s * (W / 2 + 0.22) * (1 - v)]; }, 36, 10, L, 2.8));
    c.tint('#a3a388').geo('canvas', surf((u, v) => { const x = (u - 0.5) * L * s; return [x, 0.02 + (e + 0.02) * v, s * (W / 2 + 0.05 * Math.sin(u * Math.PI * 9) * (1 - v) + 0.03 * Math.sin(v * 3.1) + n(u, v, 2 + s))]; }, 44, 6, L, 1.8)); p.tint('#5b5846').geo('canvas', surf((u, v) => [(u - 0.5) * (L + 0.1) * s, 0.015 + 0.12 * v, s * (W / 2 + 0.24 * (1 - v))], 12, 1, L, 0.3));
    for (const x of [-1.6, 0.4]) { p.tint('#1c1c17').box('canvas', 0.6, 0.42, 0.012, x, 1.12, s * (W / 2 + 0.055)); }
    for (let k = 0; k < 4; k++) { const x = -L / 2 + k * L / 3; p.tint('#b9b39d').rod('canvas', [x, e - 0.03, s * (W / 2 + 0.2)], [x * 1.04, 0.05, s * (W / 2 + 1.55)], 0.006, 4); p.tint('#7d7564').cyl('timber', 0.02, 0.34, x * 1.045, 0.1, s * (W / 2 + 1.62), { rot: [s * 25, 0, 0], seg: 6 }); }
  }
  const gable = (x, sg, door) => { const hw = door ? 0.62 : 0; for (const s of [-1, 1]) c.tint('#a3a388').geo('canvas', surf((u, v) => { const z = s * (hw + (W / 2 - hw) * u), top = rh - (rh - e) * Math.abs(z) / (W / 2) - 0.03; return [x + sg * 0.03 * Math.sin(u * 14) * (1 - v), 0.02 + (top - 0.02) * v, z]; }, 14, 8, W / 2, 2.6).rotateX(0), 0, 0, 0); if (door) { c.tint('#a3a388').geo('canvas', surf((u, v) => { const z = (u - 0.5) * 2 * hw, top = rh - (rh - e) * Math.abs(z) / (W / 2) - 0.03; return [x, 2.0 + (top - 2.0) * v, z]; }, 4, 2, 1.2, 0.8)); for (const s of [-1, 1]) c.geo('canvas', surf((u, v) => { const a = u * 6.283, r = 0.07 + 0.02 * Math.sin(v * 12); return [x + 0.06 + Math.cos(a) * r, 0.05 + v * 1.95, s * (hw + 0.05) + Math.sin(a) * r]; }, 10, 8, 0.5, 2)); } };
  gable(L / 2, 1, true); gable(-L / 2, -1, false);
  for (const x of [-L / 2 + 0.1, L / 2 - 0.15]) p.tint('#8b8271').cyl('timber', 0.035, rh - 0.06, x, rh / 2, 0, { seg: 8 }); p.tint('#8b8271').cyl('timber', 0.03, L, 0, rh - 0.06, 0, { rot: [0, 0, 90], seg: 8 }); p.tint('#7a705a').vary().box('planks', L - 0.2, 0.05, W - 0.3, 0, 0.03, 0);
  for (const s of [-1, 1]) for (const x of [-1.7, 0.7]) { const b = p.sub(x, 0.05, s * 1.65); b.collide(1.9, 0.48, 0.66); b.tint('#8b8d74').box('canvas', 1.95, 0.05, 0.72, 0, 0.42, 0, 0.02); b.tint('#6f705e').box('canvas', 1.9, 0.09, 0.7, 0, 0.47, 0, 0.035); for (const k of [-0.9, 0, 0.9]) b.pipe('metalBare', [[k, 0, -0.33], [k, 0.4, 0.33]], 0.012); for (const k of [-0.9, 0, 0.9]) b.pipe('metalBare', [[k, 0, 0.33], [k, 0.4, -0.33]], 0.012); }
  p.collide(L, 2, 0.15, 0, 1, W / 2); p.collide(L, 2, 0.15, 0, 1, -W / 2); p.collide(0.15, 2, W, -L / 2, 1, 0); for (const s of [-1, 1]) p.collide(0.15, 2, W / 2 - 0.6, L / 2, 1, s * (W / 4 + 0.3)); p.contact(L + 1.4, W + 1.4);
}
function tower(p, bags, A) {
  const H = 5.2, b = 1.75, t = 1.2, w = p.tint('#a89a80'), leg = (sx, sz, y) => { const k = y / H; return [sx * (b + (t - b) * k), y, sz * (b + (t - b) * k)]; }, post = (a, c, s = 0.14) => { const A3 = new THREE.Vector3(...a), B = new THREE.Vector3(...c), d = B.clone().sub(A3), g = box(s, d.length(), s, 0.008); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); w.vary(0.12).geo('timber', g, ...A3.add(B).multiplyScalar(0.5).toArray()); };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { post(leg(sx, sz, -0.1), leg(sx, sz, H), 0.17); p.box('concreteDirty', 0.5, 0.3, 0.5, sx * b, 0.08, sz * b, 0.02); post([sx * t, H, sz * t], [sx * 1.25, H + 2.35, sz * 1.25], 0.1); p.collide(0.22, 5, 0.22, sx * b * 0.95, 2.5, sz * b * 0.95); }
  for (const [y0, y1] of [[0.25, 2.55], [2.55, 5.0]]) for (const s of [-1, 1]) { post(leg(-1, s, y0), leg(1, s, y1), 0.075); post(leg(1, s, y0), leg(-1, s, y1), 0.075); post(leg(s, -1, y0), leg(s, 1, y1), 0.075); post(leg(s, 1, y0), leg(s, -1, y1), 0.075); post(leg(-1, s, y1), leg(1, s, y1), 0.1); post(leg(s, -1, y1), leg(s, 1, y1), 0.1); }
  for (const z of [-1, 0, 1]) w.box('timber', 3.3, 0.16, 0.08, 0, H + 0.08, z * 1.1, 0.006); for (let k = 0; k < 17; k++) w.vary(0.15).box('timber', 0.185, 0.035, 3.3, -1.57 + k * 0.196, H + 0.178, 0, 0.004);
  const y0 = H + 0.195; for (const s of [-1, 1]) for (const ax of [0, 1]) { const q = ax ? p.sub(0, 0, 0, 90) : p; for (let k = 0; k < 5; k++) { if (ax && s > 0 && k > -1) { q.tint('#a89a80').vary(0.15).box('timber', 1.0, 0.17, 0.025, -1.05, y0 + 0.1 + k * 0.19, s * 1.55, 0.004); q.tint('#a89a80').vary(0.15).box('timber', 1.0, 0.17, 0.025, 1.05, y0 + 0.1 + k * 0.19, s * 1.55, 0.004); } else q.tint('#a89a80').vary(0.15).box('timber', 3.1, 0.17, 0.025, 0, y0 + 0.1 + k * 0.19, s * 1.55, 0.004); } for (const x of [-1.5, -0.5, 0.5, 1.5]) if (!(ax && s > 0 && Math.abs(x) < 1)) q.tint('#a89a80').box('timber', 0.07, 1.05, 0.05, x, y0 + 0.5, s * 1.515, 0.005); }
  for (const s of [-1, 1]) p.sub(0, H + 2.95, 0, 0, s * 19, 0).tint(new THREE.Color(0.42, 0.41, 0.38)).geo('corrugated', sheet(3.9, 2.1, 0.08, 0.018), 0, 0, s * 1.02); for (const s of [-1, 1]) { w.box('timber', 3.5, 0.1, 0.08, 0, H + 2.4, s * 1.25, 0.005); w.box('timber', 0.08, 0.1, 2.6, s * 1.25, H + 2.4, 0, 0.005); }
  const top = p.sub(0, y0, 0); for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) bags.add(top, -1.3 + k * 0.52 + (r % 2) * 0.2, 1.0 + 0.07 + r * 0.0, -1.55, 0, 0, 0, r ? 0.001 : 1);
  const l0 = [2.45, 0, 0], l1 = [1.62, H + 1.1, 0]; for (const z of [-0.23, 0.23]) post([l0[0], 0, z], [l1[0], l1[1], z], 0.075); for (let k = 1; k < 20; k++) { const f = k / 20; w.vary(0.15).box('timber', 0.035, 0.05, 0.46, l0[0] + (l1[0] - l0[0]) * f, l1[1] * f, 0, 0.004); }
  ladder(p, l0, [1.67, H, 0], [1, 0], y0);
  p.collide(3.3, 0.24, 3.3, 0, y0 - 0.12, 0); for (const s of [-1, 1]) p.collide(3.2, 1.05, 0.12, 0, y0 + 0.52, s * 1.55); p.collide(0.12, 1.05, 3.2, -1.55, y0 + 0.52, 0); for (const s of [-1, 1]) p.collide(0.12, 1.05, 1.0, 1.55, y0 + 0.52, s * 1.05); // floor and parapet; the gap is where the ladder comes up
  const sl = p.sub(-1.2, H + 2.0, -1.45, 200, 8, 0); sl.tint('#3a3c38').geo('paint', lathe([[-0.2, 0], [-0.19, 0.08], [-0.05, 0.17], [0, 0.18], [0.02, 0.18], [0.02, 0.165]], 20), 0, 0, 0, 90); sl.geo('lamp', lathe([[0, 0.165], [0.02, 0.1], [0.026, 0]], 18), 0, 0, 0.0, 90); p.contact(4.8, 4.8);
}
function powerPole(p, H = 8) {
  p.tint('#8d8576').geo('bark', lathe([[0.6, 0.12], [H, 0.085], [H, 0]], 10)); for (const s of [-1, 1]) p.box('concreteDirty', 0.12, 2.3, 0.18, s * 0.18, 0.9, 0, 0.01); for (const y of [0.9, 1.7]) p.geo('rust', new THREE.TorusGeometry(0.21, 0.012, 5, 16), 0, y, 0, 90);
  p.tint('#8d8576').box('timber', 1.7, 0.1, 0.09, 0, H - 0.35, 0.1, 0.006); for (const s of [-1, 1]) p.rod('rust', [s * 0.55, H - 0.4, 0.1], [0, H - 0.95, 0.09], 0.014); for (const x of [-0.75, 0, 0.75]) { p.cyl('rust', 0.01, 0.16, x, H - 0.24, 0.1, { seg: 6 }); p.tint('#cfcabb').geo('paint', lathe([[0, 0.02], [0, 0.036], [0.03, 0.042], [0.045, 0.026], [0.07, 0.034], [0.09, 0.028], [0.1, 0]], 12), x, H - 0.17, 0.1); }
  p.label('sign', new Array(4).fill(0).length ? p.b.A.volt : null, 0.2, 0.22, 0, 2.6, 0.118); p.collide(0.55, 4, 0.3, 0, 2, 0); p.contact(1, 0.8);
}
const wire = (p, a, b, sag, r = 0.008, n = 14) => p.geo('wire', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t); })), n, r, 4));
/** a barb is 2 mm thick: two crossed slivers instead of a tube */
const barb = () => join([0, 90].map((a) => xf(new THREE.PlaneGeometry(0.0044, 0.06), [0, 0, 0], [0, a, 0])));
function fence(p, x0, z0, x1, z1, coil = false) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 3), q = p.sub(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0) * 180 / Math.PI), d = L / n;
  for (let i = 0; i <= n; i++) { const c = q.vary(0.1); c.box('concreteDirty', 0.12, 2.5, 0.12, i * d, 1.2, 0, 0.01); q.rod('rust', [i * d, 2.4, 0], [i * d, 2.85, 0.32], 0.016); q.contact(0.4, 0.4, i * d, 0); }
  for (let i = 0; i < n; i++) { q.tint('#a5a69c').vary(0.12).geo('mesh', plane(d - 0.12, 2.15), (i + 0.5) * d, 1.18, 0, 0, 0, 0); }
  for (const y of [0.12, 2.24]) q.rod('wire', [0, y, 0], [L, y, 0], 0.004, 4); const B = [];
  for (let k = 0; k < 3; k++) { const y = 2.5 + k * 0.15, z = 0.07 + k * 0.107; for (let i = 0; i < n; i++) wire(q, [i * d, y, z], [(i + 1) * d, y, z], 0.03, 0.0035, 3); for (let x = 0.2; x < L; x += 0.32) { const a = R() * 180; B.push(xf(barb(), [x, y - 0.012, z], [a, 0, 30]), xf(barb(), [x + 0.012, y - 0.012, z], [a + 90, 0, -30])); } } if (B.length) q.geo('wire', B);
  if (coil) { const pts = [], N = Math.round(L / 0.16) * 9; for (let i = 0; i <= N; i++) { const a = i / 9 * 6.283; pts.push(new THREE.Vector3(i / N * L, 2.75 + Math.sin(a) * 0.27, Math.cos(a) * 0.27)); } q.geo('wire', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N, 0.0035, 3)); }
  q.collide(L, 2.6, 0.16, L / 2, 1.3, 0);
}
function hq(p, bags, A) {
  container(p, A, 'containerGreen', 2, {}); const W = 2.438, f = W / 2;
  // office door, window, sign on the +Z... the side that faces the firing line is -Z
  const s = p.sub(0, 0, -f, 180); s.tint('#a2a68b').box('metalPainted', 0.98, 2.1, 0.05, -1.6, 1.23, 0.02, 0.006); s.tint('#8d9177').box('metalPainted', 0.84, 1.98, 0.03, -1.6, 1.21, 0.045, 0.008); s.box('gunmetal', 0.03, 0.14, 0.05, -1.28, 1.2, 0.075, 0.005); s.tint('#a2a68b').box('metalPainted', 1.3, 0.95, 0.05, 0.7, 1.5, 0.02, 0.006); s.box('lens', 1.18, 0.83, 0.01, 0.7, 1.5, 0.045); for (let k = 0; k < 7; k++) s.box('rust', 0.012, 0.86, 0.012, 0.2 + k * 0.168, 1.5, 0.075); s.box('metalPainted', 1.1, 0.16, 0.6, -1.6, 0.08, 0.35, 0.01);
  s.tint('#444').box('metalPainted', 1.44, 0.48, 0.012, -1.6, 2.48, 0.055, 0.002); s.label('sign', A.hq, 1.4, 0.433, -1.6, 2.48, 0.063); s.label('sign', A.map, 0.52, 0.7, 2.1, 1.45, 0.03);
  bags.wall(s.sub(1.3, 0, 0.75), 2.6, 6); bags.wall(s.sub(2.75, 0, 2.0, 90), 2.2, 6, { end: 1 });
  // antennas on the roof and a guyed mast
  const r = p.sub(0, 2.6, 0); r.rod('gunmetal', [2.6, 0, 0.8], [2.6, 3.6, 0.8], 0.012); for (let k = 0; k < 4; k++) { const a = k * 1.571; r.rod('gunmetal', [2.6, 1.2, 0.8], [2.6 + Math.cos(a) * 0.5, 0.75, 0.8 + Math.sin(a) * 0.5], 0.006, 5); } r.rod('gunmetal', [-2.4, 0, 0.7], [-2.7, 4.2, 0.9], 0.006, 5); r.tint('#8c9084').geo('metalPainted', surf((u, v) => { const a = u * 6.283, q = v * 0.42; return [Math.cos(a) * q, 0.18 * v * v, Math.sin(a) * q]; }, 24, 5, 2.6, 0.45), 1.2, 0.55, 0.3, -48, 20, 0); r.rod('metalBare', [1.2, 0, 0.3], [1.2, 0.55, 0.3], 0.022); r.box('metalPainted', 0.7, 0.4, 0.5, -0.8, 0.22, 0.4, 0.02);
  const m = p.sub(4.6, 0, 0.6); m.box('concreteDirty', 0.5, 0.16, 0.5, 0, 0.06, 0, 0.02); for (let k = 0; k < 3; k++) { const a = k * 2.094, x = Math.cos(a) * 0.13, z = Math.sin(a) * 0.13, a2 = a + 2.094, x2 = Math.cos(a2) * 0.13, z2 = Math.sin(a2) * 0.13; m.tint('#a9aca0').rod('metalPainted', [x, 0, z], [x, 9.5, z], 0.014, 6); for (let y = 0; y < 26; y++) m.tint('#a9aca0').rod('metalPainted', [x, 0.2 + y * 0.36, z], [x2, 0.2 + (y + 1) * 0.36, z2], 0.006, 4); const g = [Math.cos(a + 0.5) * 4.2, 0.05, Math.sin(a + 0.5) * 4.2]; wire(m, [0, 8.6, 0], g, 0.08, 0.005, 5); wire(m, [0, 5.0, 0], g, 0.05, 0.005, 5); m.rod('rust', g, [g[0] * 1.03, 0.4, g[2] * 1.03], 0.012); }
  m.rod('gunmetal', [0, 9.4, 0], [0, 12, 0], 0.012); for (const [y, l] of [[9.9, 1.5], [10.3, 1.2], [10.7, 0.95]]) m.rod('gunmetal', [-l / 2, y, 0], [l / 2, y, 0], 0.007, 5); m.collide(0.4, 4, 0.4, 0, 2, 0);
  // net awning over the briefing table
  const n = s.sub(-0.4, 0, 4.0), C = [[-3.8, 2.5, -2.7], [0, 2.95, -2.9], [3.8, 2.45, -2.7], [-3.9, 2.35, 2.6], [0.1, 2.75, 2.9], [3.9, 2.3, 2.6]]; for (const c of C) { n.tint('#7d7f68').cyl('metalPainted', 0.028, c[1], c[0], c[1] / 2, c[2], { seg: 8 }); n.cyl('gunmetal', 0.16, 0.02, c[0], c[1] - 0.02, c[2], { seg: 12 }); wire(n, [c[0], c[1], c[2]], [c[0] * 1.32, 0.04, c[2] * 1.5], 0.03, 0.005, 4); n.collide(0.08, 2.3, 0.08, c[0], 1.15, c[2]); }
  n.geo('camoNet', surf((u, v) => { const x = (u - 0.5) * 9.4, z = (v - 0.5) * 7.4; let y = 2.02; for (const c of C) y = Math.max(y, c[1] + 0.02 - 0.42 * Math.hypot(x - c[0], z - c[2]) ** 0.75 * 0.62); const ed = Math.max(0, Math.max(Math.abs(x) - 3.9, Math.abs(z) - 2.8)); return [x, y - ed * 1.05 + 0.09 * fbm2(x * 1.3, z * 1.3, 3, 4), z]; }, 46, 36, 9.4, 7.4));
  const t = n.sub(0.6, 0, 0.1); for (let k = 0; k < 5; k++) t.tint('#a3957b').vary(0.12).box('timber', 2.0, 0.035, 0.17, 0, 0.75, -0.36 + k * 0.18, 0.004); for (const x of [-0.8, 0.8]) for (const s2 of [-1, 1]) t.tint('#a3957b').rod('timber', [x, 0, s2 * 0.4], [x, 0.73, -s2 * 0.3], 0.028, 5); t.label('sign', A.map, 0.62, 0.84, -0.2, 0.7695, 0, [-90, 0, 12]); t.collide(2, 0.8, 0.95); t.contact(2.5, 1.5);
  const rd = t.sub(0.66, 0.768, -0.1, -18); rd.tint('#6d7259').box('metalPainted', 0.36, 0.24, 0.28, 0, 0.125, 0, 0.014); rd.tint('#26271f').box('paint', 0.32, 0.2, 0.008, 0, 0.125, 0.142, 0.003); for (const [x, y] of [[-0.1, 0.17], [0, 0.17], [0.1, 0.17], [-0.1, 0.08]]) rd.cyl('gunmetal', 0.018, 0.024, x, y, 0.155, { rot: [90, 0, 0], ch: 0.004, seg: 12 }); rd.tint('#b9b49d').box('paint', 0.14, 0.045, 0.004, 0.06, 0.08, 0.147); rd.rod('gunmetal', [-0.15, 0.24, -0.1], [-0.17, 1.35, -0.12], 0.004, 5); P.fieldChair(t.sub(-0.4, 0, 1.0, 190)); P.fieldChair(t.sub(0.55, 0, 1.05, 170)); P.fieldChair(t.sub(-0.1, 0, -1.05, 8)); P.ammoCan(t.sub(-0.8, 0.768, 0.2, 30), A);
}

/** Earth walls either side of the firing point; batched with it because they stay in view downrange */
export function buildFlanks(p) {
  P.hesco(p.sub(-22.6, 0, 3.4), 9, 1.37, 1.06, 1.06, 2); P.hesco(p.sub(22.6, 0, 3.4), 9, 1.37, 1.06, 1.06, 3); P.hesco(p.sub(-27.0, 0, 4.0 + 1.6, 90), 2, 1.37, 1.06, 1.06, 4); P.hesco(p.sub(27.0, 0, 4.0 + 1.6, 90), 2, 1.37, 1.06, 1.06, 5);
}
export function buildBase(p, bags, A) {
  p.b.A = A;
  for (const s of [-1, 1]) { const f = p.sub(s * 19.2, 0, 9.3); P.floodMast(f, 7, 180 + s * 14); FLOODS.push(f.world(0, 6.9, 0)); } { const f = p.sub(7.5, 0, 46); P.floodMast(f, 7, 200); FLOODS.push(f.world(0, 6.9, 0)); }
  /* containers */
  container(p.sub(-25, 0, 14, 0), A, 'containerGreen', 0); container(p.sub(-25.2, 0, 16.62, 0.7), A, 'containerBlue', 1); container(p.sub(-24.6, 2.6, 14.9, -1.5), A, 'containerRed', 3, { ground: false });
  container(p.sub(-33.5, 0, 24, -14), A, 'containerRed', 3, { open: [118, 104] }); container(p.sub(32, 0, 17, 90), A, 'containerBlue', 1); container(p.sub(34.7, 0, 17.3, 91), A, 'containerRed', 0); container(p.sub(33.2, 2.6, 17.1, 89), A, 'containerGreen', 2, { ground: false });
  { const q = p.sub(-33.5, 0.18, 24, -14); for (let i = 0; i < 5; i++) P.ammoCrate(q.sub(-2.4 + (i % 2) * 0.56, Math.floor(i / 2) * 0.176, -0.8), A, { v: i }); P.transitCase(q.sub(-2.2, 0, 0.55, 90), A, 1.0, 0.7, 0.7, 2); }
  { // steel ladder up to the free strip of roof beside the top container
    const q = p.sub(-25.2, 0, 16.62, 0.7).sub(-1.9, 0, 1.219), t = q.tint('#8f8a62'); for (const x of [-0.2, 0.2]) { t.box('metalPainted', 0.045, 3.45, 0.02, x, 1.74, 0.13, 0.003); for (const y of [0.5, 2.3]) t.box('metalPainted', 0.03, 0.03, 0.13, x, y, 0.065); t.box('metalPainted', 0.03, 0.03, 0.42, x, 3.45, -0.07); t.box('metalPainted', 0.03, 0.86, 0.03, x, 3.03, -0.27); }
    for (let k = 0; k < 11; k++) t.cyl('metalPainted', 0.011, 0.4, 0, 0.3 + k * 0.29, 0.13, { rot: [0, 0, 90], seg: 6 }); ladder(q, [0, 0, 0.13], [0, 2.59, 0.13], [0, 1], 2.591); }
  /* tents */ tent(p.sub(-13.5, 0, 22, 0), A, 1); tent(p.sub(-13.8, 0, 31.5, 2), A, 7);
  /* headquarters */ hq(p.sub(15.5, 0, 25, 0), bags, A); P.generator(p.sub(23.6, 0, 27, 82), A); for (let i = 0; i < 1; i++) wire(p, [22.6, 1.0, 26.4], [18.55, 2.3, 25.4], 0.6, 0.014);
  /* vehicles */ truck(p.sub(13.2, 0, 41, 96), A, { v: 0 }); truck(p.sub(17.4, 0, 41.6, 90), A, { v: 1, tilt: false, body: '#8c8673' }); jeep(p.sub(7.3, 0, 16.6, 128), A, { v: 2 }); jeep(p.sub(-7.6, 0, 41, 74), A, { v: 0, top: false, body: '#a0967c' });
  /* fuel point */
  { const f = p.sub(27.5, 0, 33); P.pallet(f); const c = [PAINT.olive, PAINT.red, PAINT.blue, PAINT.olive]; [[-0.3, -0.29], [0.3, -0.29], [-0.3, 0.3], [0.3, 0.3]].forEach(([x, z], i) => P.drum(f.sub(x, 0.146, z), c[i])); f.collide(1.25, 1.05, 1.2); f.contact(1.9, 1.7); [[1.5, 0.1], [1.9, 0.62], [1.35, 0.72]].forEach(([x, z], i) => { const d = f.sub(x, 0, z); P.drum(d, c[i], { rusty: i === 1 }); d.collide(0.56, 0.9, 0.56); d.contact(0.95, 0.95); }); P.drum(f.sub(2.4, 0, -0.7, 35), PAINT.tan, { lying: true }); f.sub(2.4, 0, -0.7, 35).collide(0.56, 0.56, 0.9); f.sub(2.4, 0, -0.7, 35).contact(1, 1.3); for (let i = 0; i < 4; i++) P.jerrycan(f.sub(-1.1 + i * 0.03, 0, -0.5 + i * 0.26, 90)); f.tint('#7f8468').box('metalPainted', 0.05, 1.7, 0.05, -1.5, 0.85, 0.9, 0.004); f.label('sign', A.flam, 0.66, 0.26, -1.5, 1.55, 0.875, [0, 180, 0]); bags.wall(f.sub(0.6, 0, 1.75), 5, 7, { deep: 2 }); }
  { const f = p.sub(-26.5, 0, 26.5, 24); for (let i = 0; i < 6; i++) P.pallet(f.sub((R() - 0.5) * 0.06, i * 0.146, (R() - 0.5) * 0.06, (R() - 0.5) * 6)); f.collide(1.2, 0.9, 0.85); f.contact(1.7, 1.3); P.transitCase(f.sub(2.0, 0, 0.2, -8), A, 1.5, 0.95, 0.95, 1); P.transitCase(f.sub(2.05, 0.95, 0.15, 6), A, 1.1, 0.55, 0.7, 0); for (let i = 0; i < 4; i++) tyreFlat(f.sub(-1.6 + (R() - 0.5) * 0.08, i * 0.25 + 0.125, 0.2)); f.contact(1.6, 1.6, -1.6, 0.2); f.collide(1.0, 1.0, 1.0, -1.6, 0.5, 0.2); P.reel(f.sub(0.2, 0, 1.9, 40), 0.75, 0.7); f.collide(1.2, 1.5, 1.2, 0.2, 0.75, 1.9); }
  /* tower with a sandbagged foot */ tower(p.sub(-32, 0, 41, 0), bags, A); bags.wall(p.sub(-32, 0, 37.6), 4, 6, { deep: 2 }); bags.wall(p.sub(-34.3, 0, 38.8, 90), 2.4, 6, { deep: 2 });
  /* rear bastion */ P.hesco(p.sub(33, 0, 46), 8, 2.1, 1.06, 1.06, 6); P.hesco(p.sub(37.8, 0, 42.4, 90), 6, 2.1, 1.06, 1.06, 7); P.hesco(p.sub(-18, 0, 50), 6, 1.37, 1.06, 1.06, 8);
  /* road blocks and gate */
  for (const [x, z, a] of [[-2.4, 50, 82], [2.5, 47, 98], [-2.2, 44, 85], [6.3, 57.4, 4], [-6.3, 57.2, -5], [-6.2, 55.1, 2]]) P.jersey(p.sub(x, 0, z, a + 90), A); for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) P.jersey(p.sub(s * (5.6 + i * 0.1), 0, 9.6 + i * 2.1, s * 4), A); } P.fbs(p.sub(-8.6, 0, 9.4, 3)); P.fbs(p.sub(-11.1, 0, 9.5, -2)); P.fbs(p.sub(-9.8, 0.58, 9.45, 1)); P.fbs(p.sub(11, 0, 9.5, 2));
  gate(p.sub(0, 0, 60), A); const FZ = 60; fence(p, -43.6, 10.4, -43.6, FZ); fence(p, -43.6, FZ, -4.4, FZ, true); fence(p, 4.4, FZ, 47.6, FZ, true); fence(p, 47.6, FZ, 47.6, 10.4);
  /* power line */
  const poles = [[25.5, 11.5], [26, 35], [26.5, 57.5]]; poles.forEach(([x, z]) => powerPole(p.sub(x, 0, z))); for (let i = 0; i < 2; i++) for (const o of [-0.75, 0, 0.75]) wire(p, [poles[i][0] + o, 7.93, poles[i][1] + 0.1], [poles[i + 1][0] + o, 7.93, poles[i + 1][1] + 0.1], 0.75 + R() * 0.2, 0.009, 18); for (const o of [-0.75, 0.75]) wire(p, [25.5 + o, 7.93, 11.6], [16.1, 3.1 + o * 0.12, 7.0], 0.7, 0.009); wire(p, [26, 7.9, 35.1], [18.4, 2.75, 26.1], 0.5, 0.009); { const b = p.sub(16.32, 1.55, 6.2, 90); b.tint('#8b8d84').box('metalPainted', 0.5, 0.7, 0.2, 0, 0, 0.1, 0.01); b.label('sign', A.volt, 0.2, 0.22, 0, 0.12, 0.2015); b.rod('gunmetal', [0, 0.35, 0.06], [0, 1.5, 0.06], 0.016); }
}
function tyreFlat(p) { P.tyre(p, 0.52, 0.26, 20); }
function gate(p, A) {
  for (const s of [-1, 1]) { p.box('concreteDirty', 0.4, 2.7, 0.4, s * 4.2, 1.3, 0, 0.02); p.collide(0.4, 2.7, 0.4, s * 4.2, 1.35, 0); p.label('stencil', A.haz, 0.38, 0.8, s * 4.2, 0.9, -0.202, [0, 180, 0]);
    const g = p.sub(s * 3.95, 0, 0, s > 0 ? 180 : 0), t = g.tint('#a3a78c'); for (const y of [0.18, 1.2, 2.2]) t.box('metalPainted', 3.86, 0.06, 0.05, 1.93, y, 0, 0.006); for (const x of [0.03, 1.93, 3.83]) t.box('metalPainted', 0.06, 2.06, 0.05, x, 1.19, 0, 0.006); t.rod('metalPainted', [0.06, 0.2, 0], [1.9, 1.18, 0], 0.018); t.rod('metalPainted', [1.96, 1.18, 0], [3.8, 0.2, 0], 0.018); g.tint('#a5a69c').geo('mesh', plane(3.8, 2.0), 1.93, 1.19, 0.0); p.label('sign', A.gate, 1.1, 0.746, s * 2.0, 1.55, -0.04, [0, 180, 0]); p.label('sign', A.gate, 1.1, 0.746, s * 2.0, 1.55, 0.04); }
  p.collide(8, 2.4, 0.15, 0, 1.2, 0); p.box('gunmetal', 0.1, 0.12, 0.06, 0, 1.2, -0.05, 0.01);
}

/** Boards at x = +-18, readable from both directions; they grow with range so they stay legible. */
export function buildMarkers(p, A) {
  for (const d of LAYOUT.markers) for (const s of [-1, 1]) {
    const x = s * 18, z = -d, k = THREE.MathUtils.clamp(0.95 + d * 0.0042, 0.95, 4.4), w = k, h = k * 0.625, y0 = groundHeight(x, z), lift = 0.85 + k * 0.12, q = p.sub(x, y0, z, -s * Math.min(38, 900 / (d + 12))), t = Math.max(0.05, k * 0.045);
    for (const e of [-1, 1]) { q.tint('#a3957b').vary(0.12).box('timber', t * 1.5, lift + 0.5, t * 1.5, e * w * 0.36, lift / 2 - 0.25, 0, 0.006); if (d <= 100) q.contact(0.4 + t * 3, 0.4 + t * 3, e * w * 0.36, 0); } // no backing sheet and no posts behind the faces: millimetre gaps would z-fight at this range
    q.label('sign', A.dist[d], w, h, 0, lift + h / 2, 0.004); q.label('sign', A.dist[d], w, h, 0, lift + h / 2, -0.004, [0, 180, 0]); if (d <= 200) q.collide(w * 0.85, 2, 0.12);
  }
}
