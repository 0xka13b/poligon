/** The soldier in the bind pose: standing, arms hanging, facing -Z, right hand at +X. Every bone rests with zero rotation, so a bone matrix is just R, p - R * JOINT. */
import * as THREE from 'three';
import { Bag, at } from './avatar-kit.js';
import { smooth, invLerp, noise2 } from '../core/math.js';
export const PELVIS = 0, SPINE = 1, CHEST = 2, HEAD = 3, UPPER = 4, FORE = 6, HAND = 8, THIGH = 10, SHIN = 12, FOOT = 14, BONES = 16; // limbs: right = +0, left = +1
const J = [[0, 0.95, 0], [0, 1.08, 0], [0, 1.28, 0], [0, 1.50, 0.01]]; for (const s of [1, -1]) { const k = s > 0 ? 0 : 1; J[UPPER + k] = [s * 0.185, 1.425, 0.01]; J[FORE + k] = [s * 0.185, 1.135, 0.01]; J[HAND + k] = [s * 0.185, 0.875, 0.01]; J[THIGH + k] = [s * 0.095, 0.90, 0]; J[SHIN + k] = [s * 0.095, 0.48, 0]; J[FOOT + k] = [s * 0.095, 0.09, 0.01]; }
export const JOINT = J;
export const LEN = { upper: 0.29, fore: 0.26, thigh: 0.42, shin: 0.39 };
/** centre of what the fist holds, from the wrist, for side s */
export const PALM = (s) => [-s * 0.032, -0.088, -0.002];
const WEB = '#45463a', PAD = '#2b2c26', CORD = '#55553f', CORD2 = '#4b4a36', BLACK = '#1c1d1c', GLOVE = '#35322a', BOOT = '#40342a', SOLE = '#1d1a17', WOOL = '#3c3d33', MUD = [0.80, 0.70, 0.60];
const two = (y0, y1, hi, lo) => (y) => [lo, hi, smooth(invLerp(y0, y1, y))]; // lo below y0, hi above y1
let cache = null;

export function bodyGeometry() {
  if (cache) return cache; const B = new Bag(), folds = (amp, joint, seed, w = 0.09) => (g, y) => { const near = Math.exp(-(((y - joint) / w) ** 2)); return amp * ((0.35 + 1.2 * near) * Math.sin(y * 88 + 1.9 * Math.sin(g + seed) + seed * 3) * (0.5 + 0.5 * Math.cos(g - 2.4 - seed)) + 1.6 * noise2(Math.sin(g) * 1.6 + seed * 5, y * 17 + Math.cos(g) * 1.4, seed)); };
  // --- trousers
  B.loft([[0.80, 0, 0.004, 0.100, 0.070, 2.2], [0.87, 0, 0.006, 0.165, 0.112, 2.4], [0.95, 0, 0.004, 0.172, 0.122, 2.4], [1.06, 0, 0, 0.160, 0.112, 2.3]], 9, 24, { color: '#efe9dd', weights: two(1.0, 1.1, SPINE, PELVIS), bump: folds(0.004, 0.86, 3), tint: (y) => 0.82 + 0.18 * smooth(invLerp(0.8, 0.95, y)) });
  for (const [k, s] of [[0, 1], [1, -1]]) {
    const x = s * 0.095;
    B.loft([[0.17, x, 0.012, 0.055, 0.060], [0.225, x, 0.012, 0.074, 0.080], [0.30, x, 0.012, 0.073, 0.081], [0.42, x, 0.006, 0.068, 0.074], [0.50, x, -0.004, 0.070, 0.077], [0.62, x + s * 0.004, 0, 0.082, 0.088], [0.76, x + s * 0.004, 0.004, 0.090, 0.099], [0.86, x + s * 0.002, 0.006, 0.088, 0.106], [0.95, x, 0.006, 0.070, 0.096]], 25, 16, {
      color: '#efe9dd', weights: (y) => (y > 0.7 ? [THIGH + k, PELVIS, 0.75 * smooth(invLerp(0.84, 0.95, y))] : [SHIN + k, THIGH + k, smooth(invLerp(0.42, 0.54, y))]), bump: folds(0.0055, 0.47, 1 + k), tint: (y) => { const m = 1 - smooth(invLerp(0.2, 0.40, y)); return MUD.map((c) => 1 - m * 0.75 * (1 - c)); } });
    B.box(at(x + s * 0.088, 0.68, 0.004, 0, 0, s * 2), 0.042, 0.17, 0.135, 0.014, '#e6dccf', 0.95, THIGH + k, true); B.box(at(x + s * 0.096, 0.755, 0.004, 0, 0, s * 2), 0.036, 0.045, 0.142, 0.008, '#d8cfc2', 0.95, THIGH + k, true);
    B.box(at(x, 0.49, -0.071, 4), 0.108, 0.155, 0.034, 0.015, PAD, 0.7, SHIN + k); B.box(at(x, 0.49, -0.088, 4), 0.07, 0.09, 0.016, 0.007, '#33342d', 0.55, SHIN + k); for (const y of [0.445, 0.53]) B.loft([[y - 0.012, x, 0, 0.074, 0.08], [y + 0.012, x, 0, 0.075, 0.081]], 1, 12, { color: BLACK, weights: () => [SHIN + k, 0, 0], cloth: false });
    // --- boots
    B.loft([[0.05, x, 0.026, 0.047, 0.058], [0.11, x, 0.018, 0.048, 0.058], [0.20, x, 0.014, 0.056, 0.063], [0.245, x, 0.013, 0.061, 0.067]], 6, 14, { color: BOOT, rough: 0.8, weights: two(0.10, 0.17, SHIN + k, FOOT + k), cloth: false, bump: (g, y) => 0.0022 * Math.sin(y * 190) * Math.max(0, -Math.cos(g)) });
    B.loft([[-0.080, x, 0.052, 0.034, 0.032], [-0.045, x, 0.062, 0.045, 0.048, 2.3], [0.03, x, 0.064, 0.045, 0.052, 2.3], [0.11, x, 0.051, 0.051, 0.038, 2.5], [0.165, x, 0.044, 0.047, 0.029, 2.5], [0.192, x, 0.039, 0.028, 0.017]], 8, 12, { color: BOOT, rough: 0.78, m: at(0, 0, 0, -90), weights: () => [FOOT + k, 0, 0], cloth: false, caps: 1 }); // laid along -Z: local z is height
    B.box(at(x, 0.014, -0.052), 0.104, 0.030, 0.288, 0.012, SOLE, 0.9, FOOT + k);
    // --- sleeves
    const X = s * 0.185;
    B.loft([[0.865, X, 0.01, 0.036, 0.040], [0.90, X, 0.01, 0.046, 0.050], [1.02, X, 0.01, 0.054, 0.058], [1.135, X, 0.012, 0.054, 0.060], [1.25, X, 0.01, 0.062, 0.066], [1.36, X - s * 0.004, 0.01, 0.066, 0.074], [1.435, X - s * 0.014, 0.008, 0.062, 0.074], [1.475, X - s * 0.034, 0.008, 0.040, 0.054], [1.492, X - s * 0.045, 0.008, 0.012, 0.018]], 21, 14, {
      color: '#e4e6d6', weights: (y) => (y > 1.3 ? [UPPER + k, CHEST, 0.6 * smooth(invLerp(1.44, 1.495, y))] : [FORE + k, UPPER + k, smooth(invLerp(1.09, 1.18, y))]), bump: folds(0.0045, 1.13, 5 + k, 0.08) });
    B.box(at(X + s * 0.004, 1.118, 0.052, -8), 0.074, 0.10, 0.026, 0.010, PAD, 0.8, FORE + k); B.box(at(X + s * 0.059, 1.27, 0.01), 0.016, 0.1, 0.09, 0.006, '#dfe0d0', 0.95, UPPER + k, true);
    // --- gloves: cuff, back, knuckles, fingers wrapped round a bar along Z
    const h = HAND + k, g = (m, a, b, c, r = 0.006, co = GLOVE) => B.box(m, a, b, c, r, co, 0.82, h), W = [X, 0.875, 0.01], P = (dx, dy, dz, rz = 0, rx = 0) => at(W[0] + s * dx, W[1] + dy, W[2] + dz, rx, 0, s * rz);
    B.loft([[0.845, X, 0.01, 0.033, 0.040], [0.905, X, 0.01, 0.040, 0.044]], 2, 12, { color: BLACK, rough: 0.9, weights: () => [h, 0, 0], cloth: false });
    B.geo(new THREE.SphereGeometry(0.038, 9, 6), at(X, 0.875, 0.01), BLACK, 0.9, h); // fills the joint when the wrist bends
    g(P(0.004, -0.052, 0), 0.032, 0.085, 0.086, 0.012); g(P(0.020, -0.082, 0), 0.016, 0.026, 0.082, 0.006, PAD);
    for (let i = 0; i < 4; i++) { const z = -0.032 + i * 0.0215, f = i === 0 && s > 0; if (f) { g(P(0.004, -0.112, z, -8), 0.019, 0.044, 0.020); g(P(-0.010, -0.146, z - 0.002, -30), 0.017, 0.036, 0.018); continue; } g(P(0.004, -0.106, z, -18), 0.020, 0.040, 0.0205); g(P(-0.022, -0.130, z, -72), 0.019, 0.040, 0.0200); g(P(-0.053, -0.122, z, -140), 0.018, 0.032, 0.0195); }
    g(P(-0.018, -0.040, -0.046, -28, 24), 0.026, 0.050, 0.026, 0.008); g(P(-0.042, -0.072, -0.058, -30, 10), 0.021, 0.042, 0.021, 0.007);
  }
  const armFrom = B.p.length / 3; for (const [k, s] of [[0, 1], [1, -1]]) B.loft([[1.325, s * 0.185, 0.01, 0.0715, 0.0775], [1.385, s * 0.184, 0.01, 0.0725, 0.0805]], 2, 16, { color: '#ffffff', rough: 0.85, weights: () => [UPPER + k, 0, 0], cloth: false }); B.box(at(0, 1.70, 0.1465, -14), 0.05, 0.026, 0.008, 0.002, '#ffffff', 0.85, HEAD); const armTo = B.p.length / 3;
  // --- jacket
  B.loft([[0.90, 0, 0.004, 0.186, 0.134, 2.4], [0.98, 0, 0.004, 0.178, 0.130, 2.4], [1.08, 0, 0.002, 0.168, 0.118, 2.3], [1.20, 0, 0, 0.176, 0.120, 2.4], [1.32, 0, 0.004, 0.188, 0.124, 2.5], [1.41, 0, 0.008, 0.182, 0.112, 2.4], [1.465, 0, 0.012, 0.135, 0.092, 2.1], [1.505, 0, 0.012, 0.094, 0.088], [1.555, 0, 0.004, 0.084, 0.092]], 19, 24, { color: '#e4e6d6', weights: (y) => (y > 1.14 ? [SPINE, CHEST, smooth(invLerp(1.14, 1.27, y))] : [PELVIS, SPINE, smooth(invLerp(0.97, 1.09, y))]), bump: folds(0.004, 1.08, 8, 0.12) });
  // --- belt with pouches, dump bag, first aid kit, holster
  B.loft([[0.975, 0, 0.004, 0.187, 0.139, 2.5], [1.03, 0, 0.004, 0.185, 0.137, 2.5]], 1, 24, { color: WEB, weights: () => [PELVIS, 0, 0], cloth: false }); B.box(at(0, 1.002, -0.140), 0.05, 0.038, 0.014, 0.004, BLACK, 0.5, PELVIS);
  B.box(at(-0.185, 0.97, -0.055, 0, 28), 0.05, 0.12, 0.075, 0.012, CORD2, 0.92, PELVIS); B.box(at(-0.150, 0.94, 0.115, 6, -40), 0.13, 0.19, 0.055, 0.024, '#3f4031', 0.95, PELVIS); B.box(at(0.075, 0.985, 0.158), 0.15, 0.10, 0.062, 0.016, CORD, 0.92, PELVIS); B.box(at(0.198, 0.95, 0.045, 0, -78), 0.075, 0.13, 0.045, 0.012, CORD2, 0.92, PELVIS);
  B.box(at(0.205, 0.80, -0.012, 3, 0, 3), 0.036, 0.17, 0.062, 0.010, BLACK, 0.6, THIGH); B.box(at(0.210, 0.905, 0.026, -20, 0, 3), 0.026, 0.085, 0.040, 0.007, '#232425', 0.6, THIGH);
  // --- plate carrier
  const C = (m, a, b, c, r, co = CORD, ro = 0.93) => B.box(m, a, b, c, r, co, ro, CHEST), web = (y, z, w, ry = 0) => C(at(0, y, z, 0, ry), w, 0.022, 0.006, 0.002, WEB, 0.88);
  C(at(0, 1.275, -0.132, -2), 0.285, 0.335, 0.052, 0.020); C(at(0, 1.285, 0.136, 3), 0.295, 0.350, 0.050, 0.020);
  B.loft([[1.10, 0, 0.002, 0.192, 0.138, 2.7], [1.17, 0, 0.002, 0.196, 0.142, 2.7], [1.255, 0, 0.002, 0.200, 0.142, 2.7]], 3, 26, { color: CORD2, weights: () => [CHEST, 0, 0], cloth: false });
  for (const s of [1, -1]) { C(at(s * 0.105, 1.462, -0.082, -48, 0, -s * 3), 0.062, 0.022, 0.125, 0.007, CORD2); C(at(s * 0.105, 1.492, 0.018, 0, 0, -s * 6), 0.066, 0.026, 0.110, 0.009, CORD2); C(at(s * 0.105, 1.455, 0.108, 50, 0, -s * 3), 0.062, 0.022, 0.115, 0.007, CORD2); }
  for (let i = -1; i <= 1; i++) { C(at(i * 0.086, 1.185, -0.178, -2), 0.079, 0.145, 0.040, 0.009, i ? CORD : '#50503b'); C(at(i * 0.086, 1.265, -0.176, -2), 0.062, 0.05, 0.026, 0.006, BLACK, 0.6); C(at(i * 0.086, 1.225, -0.200, -2), 0.022, 0.085, 0.006, 0.002, WEB); }
  web(1.325, -0.161, 0.262); web(1.365, -0.160, 0.255); C(at(0.055, 1.385, -0.166, -2), 0.125, 0.075, 0.026, 0.008, CORD2); C(at(-0.085, 1.395, -0.164, -2), 0.07, 0.04, 0.007, 0.002, '#3a3b2e');
  C(at(-0.150, 1.235, -0.128, 0, 35), 0.062, 0.135, 0.044, 0.010, CORD2); C(at(-0.150, 1.315, -0.128, 0, 35), 0.050, 0.06, 0.030, 0.006, BLACK, 0.55); B.cyl(at(-0.166, 1.425, -0.112, 4, 0, 5), 0.0065, 0.0045, 0.2, 6, BLACK, 0.7, CHEST);
  C(at(0.168, 1.20, -0.105, 0, -42), 0.075, 0.11, 0.05, 0.012); // utility pouch
  C(at(0, 1.30, 0.192, 4), 0.215, 0.315, 0.085, 0.034, CORD2); C(at(0, 1.235, 0.243, 4), 0.17, 0.16, 0.04, 0.016, CORD); for (const y of [1.33, 1.37, 1.41]) C(at(0, y, 0.236 + (y - 1.33) * 0.02, 4), 0.19, 0.02, 0.006, 0.002, WEB); for (const s of [1, -1]) C(at(s * 0.128, 1.18, 0.168), 0.045, 0.12, 0.05, 0.012);
  // --- head: neck gaiter, balaclava, glasses
  const H = () => [HEAD, 0, 0], blob = (g, g0, w) => Math.exp(-(((g - g0) / w) ** 2)), nose = (g, y) => 0.017 * blob(g, Math.PI, 0.26) * blob(y, 1.637, 0.022) + 0.005 * blob(g, Math.PI, 0.5) * blob(y, 1.592, 0.02);
  B.loft([[1.465, 0, 0.016, 0.092, 0.094], [1.50, 0, 0.012, 0.078, 0.082], [1.54, 0, 0.002, 0.071, 0.082], [1.565, 0, -0.012, 0.071, 0.096], [1.60, 0, -0.012, 0.077, 0.103], [1.65, 0, -0.008, 0.080, 0.104], [1.70, 0, -0.004, 0.080, 0.103], [1.75, 0, 0, 0.072, 0.092]], 20, 24, { color: WOOL, rough: 1, cloth: false, weights: two(1.47, 1.54, HEAD, CHEST), bump: (g, y) => nose(g, y) + (y < 1.56 ? 0.003 * Math.sin(y * 260 + Math.sin(g * 2)) : 0), tint: (y, g) => (Math.abs(g - Math.PI) < 0.75 && y > 1.655 && y < 1.695 ? [2.6, 1.9, 1.7] : 1) });
  const F = [Math.PI - 1.15, Math.PI + 1.15]; B.loft([[1.646, 0, -0.008, 0.086, 0.111, 2.2], [1.668, 0, -0.008, 0.089, 0.117, 2.2], [1.692, 0, -0.008, 0.087, 0.115, 2.2]], 3, 14, { color: '#0b0c0d', rough: 0.10, cloth: false, weights: H, arc: F }); B.loft([[1.690, 0, -0.008, 0.088, 0.116, 2.2], [1.700, 0, -0.008, 0.088, 0.115, 2.2]], 1, 14, { color: '#111', rough: 0.5, cloth: false, weights: H, arc: F });
  B.loft([[1.662, 0, -0.006, 0.083, 0.107], [1.680, 0, -0.006, 0.084, 0.108]], 1, 20, { color: BLACK, weights: H, cloth: false });
  // --- helmet: high-cut shell, the rim runs low at the nape and clears the ears
  const seg = 24, rows = 8, pts = [], rim = (g) => { const f = -Math.cos(g); return f > 0 ? 0.030 - 0.012 * (1 - f) : 0.018 - 0.092 * smooth(-f); }, shell = (g, t, o) => { const yr = rim(g), a = t * Math.acos(yr / 0.130), S = Math.sin(a), n = 1 + 0.012 * noise2(g * 2.1, t * 5, 4) * Math.min(1, t * 4) + o; return new THREE.Vector3(Math.sin(g) * S * 0.123 * n, Math.cos(a) * 0.130 * n, Math.cos(g) * S * 0.146 * n); };
  const hp = [], hi = []; for (let r = 0; r <= rows + 2; r++) for (let s = 0; s <= seg; s++) { const g = s / seg * Math.PI * 2, v = shell(g, Math.min(1, r / rows), r > rows + 1 ? -0.10 : r > rows ? 0.012 : 0); if (r > rows) v.y -= r > rows + 1 ? 0.002 : 0.006; hp.push(v.x, v.y, v.z); } for (let r = 0; r < rows + 2; r++) for (let s = 0; s < seg; s++) { const k = r * (seg + 1) + s; hi.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setIndex(hi); hg.computeVertexNormals(); B.geo(hg, at(0, 1.690, 0.004, -4), '#dfe0cf', 0.92, HEAD, true);
  const Hb = (m, a, b, c, r, co, ro = 0.6, cl = false) => B.box(m, a, b, c, r, co, ro, HEAD, cl); Hb(at(0, 1.765, -0.131, 24), 0.046, 0.052, 0.016, 0.005, BLACK); Hb(at(0, 1.755, -0.144, 24), 0.024, 0.026, 0.018, 0.004, '#2c2d2c');
  for (const s of [1, -1]) { Hb(at(s * 0.121, 1.728, 0.008, -4, 0, s * 8), 0.012, 0.022, 0.135, 0.004, BLACK); Hb(at(s * 0.095, 1.655, 0.014, 0, 0, s * 4), 0.044, 0.078, 0.062, 0.016, '#3b3d30', 0.65); Hb(at(s * 0.116, 1.655, 0.014, 0, 0, s * 4), 0.010, 0.056, 0.042, 0.005, BLACK, 0.6); Hb(at(s * 0.078, 1.597, -0.028, 28, 0, s * 8), 0.006, 0.13, 0.018, 0.002, WEB, 0.9); Hb(at(s * 0.06, 1.80, 0.02, 0, 0, -s * 34), 0.05, 0.005, 0.07, 0.002, '#3f4033', 0.95); }
  Hb(at(0, 1.560, -0.086, 30), 0.062, 0.016, 0.022, 0.006, WEB, 0.9); Hb(at(-0.068, 1.602, -0.088, 0, 24, -16), 0.07, 0.008, 0.008, 0.003, BLACK); Hb(at(-0.030, 1.596, -0.116, 0, 10), 0.024, 0.016, 0.014, 0.005, BLACK, 0.9); Hb(at(0, 1.735, 0.151, -14), 0.075, 0.045, 0.028, 0.009, '#3f4033', 0.95);
  const geometry = B.build(true); geometry.boundingSphere.set(new THREE.Vector3(0, 0.7, 0), 1.9); return cache = { geometry, tris: B.tris, armFrom, armTo };
}

/** Raycast shapes in the bind pose: they use the bone matrix unchanged. */
export const HIT = [];
{
  const t = (bone, zone, part, y0, y1, rx0, rz0, rx1, rz1, x = 0, z = 0) => { const g = new THREE.CylinderGeometry(1, 1, 1, 8, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getY(i) + 0.5; p.setXYZ(i, x + p.getX(i) * (rx0 + (rx1 - rx0) * u), y0 + (y1 - y0) * u, z + p.getZ(i) * (rz0 + (rz1 - rz0) * u)); } HIT.push({ bone, zone, part, geometry: g }); };
  t(HEAD, 'head', 'head', 1.535, 1.815, 0.092, 0.115, 0.095, 0.115); t(CHEST, 'torso', 'chest', 1.16, 1.50, 0.20, 0.17, 0.15, 0.12, 0, 0.01); t(PELVIS, 'torso', 'pelvis', 0.84, 1.17, 0.17, 0.125, 0.185, 0.135);
  for (const [k, s] of [[0, 1], [1, -1]]) { const X = s * 0.185, x = s * 0.095; t(UPPER + k, 'limb', 'arm', 1.12, 1.46, 0.056, 0.06, 0.066, 0.07, X, 0.01); t(FORE + k, 'limb', 'arm', 0.77, 1.15, 0.044, 0.05, 0.056, 0.06, X, 0.01); t(THIGH + k, 'limb', 'leg', 0.47, 0.88, 0.07, 0.076, 0.09, 0.10, x); t(SHIN + k, 'limb', 'leg', 0.09, 0.49, 0.06, 0.066, 0.07, 0.076, x, 0.01); t(FOOT + k, 'limb', 'leg', 0, 0.11, 0.055, 0.145, 0.05, 0.09, x, -0.04); }
}
