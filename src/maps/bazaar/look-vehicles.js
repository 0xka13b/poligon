// Dead cars, a shipping box, and prop(): one plan.js PROPS entry -> the right piece at the right size.
import { THREE, D, box, mesh, mul, rgb } from './look-geo.js';
import { cyl, lathe, rod } from '../../world/struct-kit.js';
import { tint, jit, decal, leaf, TINTS } from './look-build.js';
import { crate, barrel } from './look-props.js';

/** Loft: rows of half sections [[x, y], ...] at z; mirrored, smooth along the body, creased across. */
function loft(rows, crease = 0.8) {
  const pos = [], uv = [], idx = []; for (const s of [1, -1]) for (let r = 0; r < rows.length - 1; r++) { const [za, A] = rows[r], [zb, B] = rows[r + 1]; let acc = 0; for (let i = 0; i < A.length - 1; i++) { const o = pos.length / 3, l = Math.hypot(A[i + 1][0] - A[i][0], A[i + 1][1] - A[i][1]); for (const [p, z, u] of [[A[i], za, acc], [A[i + 1], za, acc + l], [B[i + 1], zb, acc + l], [B[i], zb, acc]]) { pos.push(p[0] * s, p[1], z); uv.push(z, u); } acc += l; s > 0 ? idx.push(o, o + 1, o + 2, o, o + 2, o + 3) : idx.push(o, o + 2, o + 1, o, o + 3, o + 2); } }
  const g = mesh(pos, uv, idx), P = g.attributes.position, N = g.attributes.normal, m = new Map(), key = (i) => `${Math.round(P.getX(i) * 500)},${Math.round(P.getY(i) * 500)},${Math.round(P.getZ(i) * 500)}`, src = N.array.slice();
  for (let i = 0; i < P.count; i++) (m.get(key(i)) ?? m.set(key(i), []).get(key(i))).push(i); const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Vector3();
  for (const L of m.values()) for (const i of L) { v.fromArray(src, i * 3); w.set(0, 0, 0); for (const j of L) if (q.fromArray(src, j * 3).dot(v) > crease) w.add(q); w.normalize(); N.setXYZ(i, w.x, w.y, w.z); } return g;
}
/** burnt-out or simply forgotten saloon / pickup-like van; forward = +Z. w, h, l: overall size. kind: saloon | van */
export function car(b, { x, y = 0, z, yaw = 0, w = 1.85, h = 1.45, l = 4.35, kind = 'saloon', tint: c = null, rust = 0.62, flatTyres = true, solid = true }) {
  const p = b.at(x, y - (flatTyres ? 0.045 : 0), z, yaw), R = b.R, col = jit(b, c ?? ['#9aa19b', '#8a8f7a', '#a59a80', '#6f8288'][R() * 4 | 0]), a = w / 2, H = h, K = l / 4.35, van = kind === 'van', o = { tint: col, p: rust, thickness: 0.0012 }, dark = { tint: [0.02, 0.018, 0.016], p: 0.6 };
  const belt = van ? H * 0.56 : H * 0.63, S = (k, top, sill = 0.27, mid = 0.6) => [[a * k * 0.93, sill], [a * k, 0.46], [a * k, mid], [a * k * 0.965, top - 0.06], [a * k * 0.9, top], [0, top + 0.025]];
  const Z = (v) => v * K, body = van ? [[Z(-2.17), S(0.95, belt)], [Z(-2.1), S(1, belt)], [Z(1.55), S(1, belt)], [Z(2.0), S(0.97, belt - 0.12)], [Z(2.17), S(0.9, belt - 0.22)]] : [[Z(-2.17), S(0.9, belt - 0.1, 0.36)], [Z(-2.08), S(0.97, belt - 0.03)], [Z(-1.25), S(1, belt)], [Z(0.75), S(1, belt)], [Z(1.5), S(0.98, belt - 0.07)], [Z(2.05), S(0.95, belt - 0.13)], [Z(2.17), S(0.88, belt - 0.24, 0.36)]];
  // wheel arches: the skirt between the axles, cut out as dark discs inside the wheel well
  p.geo('metal', loft(body), 0, 0, 0, o); for (const [zz, s] of [[body[0][0], -1], [body.at(-1)[0], 1]]) { const f = body[s < 0 ? 0 : body.length - 1][1], sh = new THREE.Shape([...f.map((q) => new THREE.Vector2(...q)), ...f.slice(0, -1).reverse().map((q) => new THREE.Vector2(-q[0], q[1]))]), g = new THREE.ShapeGeometry(sh); if (s < 0) g.rotateY(Math.PI); p.geo('metal', g, 0, 0, zz, o); }
  p.box('metal', w * 0.86, 0.05, l * 0.93, 0, 0.27, 0, dark);
  // cabin: roof on pillars, empty window holes with dark inside
  const cz = van ? [-2.1, -2.02, 1.1, 1.62] : [-1.72, -1.02, 0.28, 1.02], tw = 0.78, top = H - 0.03, q = [[a * 0.89, belt], [a * tw, top]], pil = (z0, z1, wd) => { for (const s of [-1, 1]) { const A = new THREE.Vector3(s * q[0][0], belt - 0.02, Z(z0)), B = new THREE.Vector3(s * q[1][0], top - 0.02, Z(z1)), dl = A.distanceTo(B), g = box(0.05, dl, wd, 0.008); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); p.geo('metal', g, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2, o); } };
  const R0 = [[a * tw + 0.02, top - 0.05], [a * tw, top], [a * tw * 0.8, top + 0.03], [0, top + 0.045]]; p.geo('metal', loft([[Z(cz[1]) - 0.06, R0.map(([u, v]) => [u * 0.96, v - 0.02])], [Z(cz[1]) + 0.1, R0], [Z(cz[2]) - 0.1, R0], [Z(cz[2]) + 0.06, R0.map(([u, v]) => [u * 0.96, v - 0.02])]]), 0, 0, 0, o); p.box('metal', a * tw * 2, 0.03, Z(cz[2] - cz[1]), 0, top - 0.02, Z(cz[1] + cz[2]) / 2, dark);
  pil(cz[0], cz[1], 0.26); pil(cz[3], cz[2], 0.075); p.box('metal', w * 0.8, 0.02, Z(cz[3] - cz[0]) - 0.2, 0, belt + 0.024, Z(cz[0] + cz[3]) / 2, { tint: [0.006, 0.0055, 0.005], p: 0, b: 0.003 }); pil(van ? 0.2 : -0.3, van ? 0.2 : -0.32, 0.08); if (van) for (const s of [-1, 1]) p.box('metal', 0.03, top - belt, Z(2.2), s * a * 0.84, (top + belt) / 2, Z(-0.95), { ...o, r: [0, 0, s * 9.5] });
  p.box('cloth', w * 0.7, 0.42, 0.14, 0, belt - 0.02, Z(-0.72), { tint: '#4b4136', r: [-12, 0, 0] }); for (const s of [-1, 1]) p.box('cloth', 0.44, 0.62, 0.13, s * 0.36, belt + 0.02, Z(0.16), { tint: '#4b4136', r: [-12, 0, 0] }); p.box('metal', w * 0.8, 0.16, 0.3, 0, belt - 0.08, Z(0.84), dark); p.box('metal', w * 0.84, 0.03, Z(2.4), 0, belt - 0.24, Z(-0.3), dark);
  // seams, bumpers, lamps
  for (const s of [-1, 1]) { for (const zz of [-1.18, -0.3, 0.72]) p.box('metal', 0.006, belt - 0.36, 0.014, s * (a + 0.0005), (belt + 0.3) / 2, Z(zz), dark); for (const zz of [-0.95, -0.05]) p.box('metal', 0.02, 0.022, 0.13, s * (a + 0.008), belt - 0.13, Z(zz), { tint: '#5b564c', p: 0.4 }); }
  for (const s of [-1, 1]) { p.box('metal', w * 0.98, 0.13, 0.12, 0, 0.43, s * (l / 2 - 0.01), { tint: '#4e4b45', p: 0.35, b: 0.02 }); for (const k of [-1, 1]) p.box('glow', 0.26, 0.12, 0.03, k * (a - 0.27), belt - 0.27, s * (l / 2 + 0.004), { tint: s > 0 ? [0.32, 0.31, 0.27] : [0.19, 0.03, 0.02], surface: 'glass' }); } p.box('metal', w * 0.46, 0.13, 0.02, 0, belt - 0.28, l / 2 + 0.004, dark);
  const tyre = lathe([[-0.09, 0.19], [-0.09, 0.285], [-0.065, 0.31], [0.065, 0.31], [0.09, 0.285], [0.09, 0.19]], 20), hub = lathe([[0.02, 0], [0.03, 0.06], [0.0, 0.1], [-0.01, 0.17], [0.05, 0.195]].map(([u, v]) => [u, v]), 16);
  for (const s of [-1, 1]) for (const zz of [-1.33, 1.36]) { p.geo('metal', cyl(0.365, 0.02, 20), s * (a - 0.006), 0.33, Z(zz), { ...dark, r: [0, 0, 90] }); p.geo('metal', tyre.clone(), s * (a - 0.055), 0.31, Z(zz), { r: [0, 0, -90 * s], tint: '#2c2a28', p: 0, surface: 'rubber', thickness: 0.02 }); p.geo('metal', hub.clone(), s * (a - 0.03), 0.31, Z(zz), { r: [0, 0, -90 * s], tint: '#6e675a', p: 0.75 }); }
  p.sub(0, 0.06, 0, 0, -90).quad('decal', b.kit.atlas.rects.shade, w * 1.55, l * 1.25, 0, 0, 0, { p: 0.9 }); if (solid) p.collide(w, h, l);
}
/** corrugated steel box; doors on +Z */
export function container(b, { x, y = 0, z, yaw = 0, w = 2.4, h = 2.5, d = 4.4, tint: c = '#7b8a83', rust = 0.5, solid = true }) {
  const p = b.at(x, y, z, yaw), col = jit(b, c, 0.06), o = { tint: col, p: rust, thickness: 0.002 }, f = 0.1; p.box('metal', w - 0.1, h - 0.1, d - 0.1, 0, h / 2, 0, { ...o, tint: mul(col, 0.8) });
  const wavy = (L, H) => { const n = Math.max(2, Math.round(L / 0.27)), pos = [], uv = [], idx = [], nor = [], t = 0.035, P = []; for (let i = 0; i < n; i++) for (const [u, v] of [[0, 1], [0.26, 1], [0.38, 0], [0.64, 0], [0.76, 1]]) P.push([(i + u) / n * L - L / 2, v * t]); P.push([L / 2, t]); for (let i = 0; i < P.length - 1; i++) { const [a, e] = [P[i], P[i + 1]], l = Math.hypot(e[0] - a[0], e[1] - a[1]), k = pos.length / 3; for (const [q, yy] of [[a, 0], [e, 0], [e, H], [a, H]]) { pos.push(q[0], yy, q[1]); uv.push(q[0], yy); nor.push(-(e[1] - a[1]) / l, 0, (e[0] - a[0]) / l); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); } return mesh(pos, uv, idx, nor); };
  for (const [a, L, off] of [[90, d, w / 2], [270, d, w / 2], [180, w, d / 2]]) p.sub(0, 0, 0, a).geo('metal', wavy(L - 2 * f + 0.02, h - 0.24), 0, 0.12, off - 0.04, o);
  for (const s of [-1, 1]) for (const q of [-1, 1]) p.box('metal', f, h, f, s * (w - f) / 2, h / 2, q * (d - f) / 2, { ...o, b: 0.01 }); for (const yy of [0.07, h - 0.05]) { for (const s of [-1, 1]) { p.box('metal', f * 0.8, yy < 1 ? 0.14 : 0.1, d - 2 * f, s * (w - f * 0.8) / 2, yy, 0, { ...o, b: 0.01 }); p.box('metal', w - 2 * f, yy < 1 ? 0.14 : 0.1, f * 0.8, 0, yy, s * (d - f * 0.8) / 2, { ...o, b: 0.01 }); } } p.box('metal', w - 0.1, 0.03, d - 0.1, 0, h - 0.03, 0, o);
  for (const s of [-1, 1]) { p.box('metal', w / 2 - f - 0.01, h - 0.28, 0.04, s * (w / 4 - f / 2), h / 2, d / 2 - 0.05, { ...o, tint: mul(col, 0.94), b: 0.006 }); for (const u of [0.2, 0.42]) { p.geo('metal', cyl(0.017, h - 0.16, 8), s * w * u * 0.98, h / 2, d / 2 + 0.005, { tint: '#8b867a', p: 0.65 }); p.box('metal', 0.05, 0.05, 0.05, s * w * u * 0.98, 1.05, d / 2 + 0.01, { tint: '#6b665b', p: 0.7 }); } }
  p.sub(0, 0.02, 0, 0, -90).quad('decal', b.kit.atlas.rects.shade, w * 1.4, d * 1.25, 0, 0, 0, { p: 0.7 }); if (solid) p.collide(w, h, d);
}
/** low wall or loading block of sandstone, coping on top */
export function block(b, { x, y = 0, z, yaw = 0, w, h, d, mat = 'block', tint: c = 'stone', coping = h < 1.6, solid = true }) {
  const p = b.at(x, y, z, yaw), k = coping ? 0.09 : 0; p.box(mat === 'block' ? 'block' : 'wall', w - (coping ? 0.06 : 0), h - k + 0.05, d - (coping ? 0.06 : 0), 0, (h - k - 0.05) / 2, 0, { tint: tint(c), b: 0.02, p: mat === 'block' ? 0 : 0.35 }); if (coping) { const n = Math.max(1, Math.round(w / 0.8)); for (let i = 0; i < n; i++) p.box('block', w / n - 0.008, 0.095, d, (i + 0.5) * w / n - w / 2, h - 0.0475, 0, { tint: jit(b, c, 0.12), b: 0.02 }); } if (solid) p.collide(w, h, d);
}
/** Everything the plan stands on the ground, without colliders (the plan already has them). o overrides any option of the piece. */
export function prop(b, e, plan, o = {}) {
  const [w, h, d] = e.size, f = { x: e.at[0], y: plan.propBase(e), z: e.at[1], yaw: e.yaw, solid: false };
  if (e.kind === 'crate') return crate(b, { ...f, w, h, d, kind: ['frame', 'frame', 'ply'][b.R() * 3 | 0], mark: b.R() < 0.5 ? 'fragile' : null, ...o });
  if (e.kind === 'car') return car(b, { ...f, w, h, l: d, kind: h > 1.9 ? 'van' : 'saloon', ...o });
  if (e.kind === 'container') return container(b, { ...f, w, h, d, ...o }); if (e.kind === 'barrel') return barrel(b, { ...f, ...o });
  if (e.kind === 'leaf') { const c = rgb(tint(o.tint ?? 'blue')); return leaf(b.at(f.x, f.y + 0.02, f.z, e.yaw).sub(-w / 2, 0, 0), b, w, h - 0.02, o.th ?? 0.07, c, o.paint ?? 0.7, { zs: o.side ?? 1 }); }
  return block(b, { ...f, w, h, d, ...o });
}
