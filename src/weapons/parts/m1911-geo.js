import * as THREE from 'three';
import * as K from '../kit.js';
const V = THREE.Vector3;
/** Closed mesh through rings of equal point count (each ring a simple polygon, any morph between them). */
export function ringLoft(rings, { crease = 40, wear = 0 } = {}) {
  const d = [], n = rings[0].length, tri = (a, b, c) => d.push(...a, ...b, ...c);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n, A = rings[i], B = rings[i + 1]; tri(A[j], A[k], B[k]); tri(A[j], B[k], B[j]); }
  for (const [R, flip] of [[rings[0], true], [rings.at(-1), false]]) {
    const a = new V(...R[0]), nn = new V(); for (let j = 1; j < n - 1; j++) nn.add(new V(...R[j]).sub(a).cross(new V(...R[j + 1]).sub(a))); nn.normalize();
    const u = Math.abs(nn.x) > 0.9 ? new V(0, 1, 0) : new V(1, 0, 0); u.addScaledVector(nn, -u.dot(nn)).normalize(); const w = nn.clone().cross(u), p = R.map((q) => { const t = new V(...q); return new THREE.Vector2(t.dot(u), t.dot(w)); });
    for (const f of THREE.ShapeUtils.triangulateShape(p, [])) flip ? tri(R[f[0]], R[f[2]], R[f[1]]) : tri(R[f[0]], R[f[1]], R[f[2]]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d, 3)); if (K.signedVolume(g) < 0) swap(g);
  return K.prep(g, { crease, wear });
}
function swap(g) { const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 9) for (let c = 0; c < 3; c++) { const t = p[i + 3 + c]; p[i + 3 + c] = p[i + 6 + c]; p[i + 6 + c] = t; } }
/** Normals after booleans: every face weighs as much as the whole plane it lies on, so slivers next to a big flat never tint it. */
export function planeNormals(g, crease = 30) {
  const p = g.attributes.position, n = p.count, F = n / 3, fn = new Float32Array(n), w = new Float32Array(F), plane = new Map(), ids = new Array(F), a = new V(), b = new V(), c = new V(), cosC = Math.cos(crease * Math.PI / 180), verts = new Map(), key = new Array(n);
  for (let f = 0; f < F; f++) {
    const i = f * 3; a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); const l = b.length(); b.divideScalar(l || 1); fn[i] = b.x; fn[i + 1] = b.y; fn[i + 2] = b.z;
    const k = (ids[f] = l > 1e-13 ? `${Math.round(b.x * 60)},${Math.round(b.y * 60)},${Math.round(b.z * 60)},${Math.round(a.dot(b) * 2e4)}` : ''); plane.set(k, (plane.get(k) ?? 0) + (k ? l : 0));
    for (let j = i; j < i + 3; j++) { const h = (key[j] = `${Math.round(p.getX(j) * 5e4)},${Math.round(p.getY(j) * 5e4)},${Math.round(p.getZ(j) * 5e4)}`), L = verts.get(h); L ? L.push(f) : verts.set(h, [f]); }
  }
  for (let f = 0; f < F; f++) w[f] = plane.get(ids[f]);
  const out = new Float32Array(n * 3);
  for (let j = 0; j < n; j++) { const f = (j / 3 | 0), i = f * 3; let x = 0, y = 0, z = 0; for (const q of verts.get(key[j])) { const o = q * 3; if (fn[o] * fn[i] + fn[o + 1] * fn[i + 1] + fn[o + 2] * fn[i + 2] >= cosC) { x += fn[o] * w[q]; y += fn[o + 1] * w[q]; z += fn[o + 2] * w[q]; } } const l = Math.hypot(x, y, z); if (l > 1e-20) { out[j * 3] = x / l; out[j * 3 + 1] = y / l; out[j * 3 + 2] = z / l; } else { out[j * 3] = fn[i]; out[j * 3 + 1] = fn[i + 1]; out[j * 3 + 2] = fn[i + 2]; } }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
/** protected edges keep their finish: wear is cleared where test(x, y, z) holds */
export function keepFinish(g, test) { const p = g.attributes.position, w = g.attributes.wear; for (let i = 0; i < p.count; i++) if (test(p.getX(i), p.getY(i), p.getZ(i))) w.setX(i, 0); return g; }
/** signed distance (positive inside) to a filleted polygon */
export function sdf(pts, div = 5) {
  const P = K.shape(pts).getPoints(div).filter((p, i, a) => i === 0 || p.distanceTo(a[i - 1]) > 1e-6), n = P.length;
  return (x, y) => { let d = 1e9, inside = false; for (let i = 0, j = n - 1; i < n; j = i++) { const a = P[i], b = P[j], ex = b.x - a.x, ey = b.y - a.y, wx = x - a.x, wy = y - a.y, t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1))); d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t)); if ((a.y > y) !== (b.y > y) && x < ex * (y - a.y) / ey + a.x) inside = !inside; } return inside ? d : -d; };
}
/**
 * A skin with cut chequering. map(a, b, h) -> [x,y,z], h = height above the surface, 'floor' = where the skirt ends.
 * inside(a,b) > 0 : the skin exists.  field(a,b) > 0 : chequered zone (pyramids standing in a pocket `depth` deep).
 */
export function skin({ map, box: [a0, b0, a1, b1], step, inside, field, levels = [], pitch = 0.0012, angle = 30, depth = 0.0004, flat = 0, wear = 0.12 }) {
  const base = [], cut = [], e = 1e-5, sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const put = (out, A, B, C, n) => { const c = cross(sub(B, A), sub(C, A)); if (dot(c, c) < 1e-22) return; dot(c, n) > 0 ? out.push(...A, ...B, ...C) : out.push(...A, ...C, ...B); };
  const up = (a, b) => sub(map(a, b, 1e-4), map(a, b, 0));
  /** clip a polygon of [a,b,h] by f>0; returns the polygon and the segment lying on the contour */
  const clip = (P, f) => { const v = P.map((p) => f(p[0], p[1])), out = [], seg = []; for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; if (v[i] > 0) out.push(P[i]); if ((v[i] > 0) !== (v[j] > 0)) { const t = v[i] / (v[i] - v[j]), m = P[i].map((x, k) => x + (P[j][k] - x) * t); out.push(m); seg.push(m); } } return [out, seg]; };
  const fan = (out, P) => { if (P.length < 3) return; const Q = P.map((p) => map(...p)), n = up(P[0][0], P[0][1]); for (let i = 1; i < P.length - 1; i++) put(out, Q[0], Q[i], Q[i + 1], n); };
  const wall = (seg, f, sign, low) => { if (seg.length < 2) return; const [p, q] = seg, ga = f(p[0] + e, p[1]) - f(p[0] - e, p[1]), gb = f(p[0], p[1] + e) - f(p[0], p[1] - e), l = Math.hypot(ga, gb) || 1, n = sub(map(p[0] + ga / l * sign * 1e-4, p[1] + gb / l * sign * 1e-4, 0), map(p[0], p[1], 0)), A = map(p[0], p[1], 0), B = map(q[0], q[1], 0), c = map(q[0], q[1], low), d = map(p[0], p[1], low); put(base, A, B, c, n); put(base, A, c, d, n); };
  /** cut a polygon along contour lines so that steep profiles keep clean edges */
  const split = (P, i = 0) => (i >= levels.length || P.length < 3 ? [P] : [...split(clip(P, levels[i])[0], i + 1), ...split(clip(P, (a, b) => -levels[i](a, b))[0], i + 1)]);
  const nf = field && ((a, b) => -field(a, b)), na = Math.ceil((a1 - a0) / step), nb = Math.ceil((b1 - b0) / step), sa = (a1 - a0) / na, sb = (b1 - b0) / nb;
  for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
    const a = a0 + i * sa, b = b0 + j * sb, q = [[a, b, 0], [a + sa, b, 0], [a + sa, b + sb, 0], [a, b + sb, 0]];
    for (const T of (i + j) % 2 ? [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] : [[q[0], q[1], q[3]], [q[1], q[2], q[3]]]) {
      const [P, s] = clip(T, inside); wall(s, inside, -1, 'floor'); if (P.length < 3) continue;
      for (const Q of split(P)) { if (Q.length < 3) continue; if (!field) { fan(base, Q); continue; } const [R, w] = clip(Q, nf); fan(base, R); wall(w, field, 1, -depth); }
    }
  }
  if (field) {
    const t = angle * Math.PI / 180, L = pitch / Math.sin(2 * t), e1 = [Math.sin(t) * L, Math.cos(t) * L], e2 = [-Math.sin(t) * L, Math.cos(t) * L], both = (a, b) => Math.min(field(a, b), inside(a, b)), ca = (a0 + a1) / 2, cb = (b0 + b1) / 2, N = Math.ceil(Math.max(a1 - a0, b1 - b0) / Math.min(e1[0], e1[1])) + 2;
    const at = (i, j, h) => [ca + i * e1[0] + j * e2[0], cb + i * e1[1] + j * e2[1], h];
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
      const m = at(i, j, 0); if (m[0] < a0 - L || m[0] > a1 + L || m[1] < b0 - L || m[1] > b1 + L || both(m[0], m[1]) < -L) continue;
      const q = [at(i - 0.5, j - 0.5, -depth), at(i + 0.5, j - 0.5, -depth), at(i + 0.5, j + 0.5, -depth), at(i - 0.5, j + 0.5, -depth)], k = flat / 2, r = flat ? [at(i - k, j - k, 0), at(i + k, j - k, 0), at(i + k, j + k, 0), at(i - k, j + k, 0)] : null, F = [];
      for (let s = 0; s < 4; s++) { const u = (s + 1) % 4; F.push(r ? [q[s], q[u], r[u], r[s]] : [q[s], q[u], m]); } if (r) F.push(r);
      for (const f of F) fan(cut, clip(f, both)[0]);
    }
  }
  const mk = (d, crease, w) => { if (!d.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d, 3)); return K.prep(g, { crease, wear: w }); };
  return K.merge([mk(base, 40, 0), mk(cut, 12, wear)]);
}
/** small raised pyramids or ribs on a flat pad: centre p, a along Z, b along Y, facing `sx` (x sign) */
export const pad = (z0, y0, z1, y1, x, sx, o = {}) => skin({ map: (a, b, h) => [x + sx * (h === 'floor' ? -0.0006 : h), b, a], box: [z0, y0, z1, y1], step: 0.0012, inside: () => 1, field: (a, b) => Math.min(a - z0, z1 - a, b - y0, y1 - b) - 0.0004, pitch: 0.0009, angle: 45, depth: 0.00028, wear: 0.35, ...o });
/** bore with six left-hand lands, seen from the muzzle */
export function rifling(rGroove, rLand, z0, z1, { seg = 72, rings = 14, twist = 1 / 0.406 } = {}) {
  const d = [], P = (i, j) => { const z = z0 + (z1 - z0) * i / rings, t = j / seg * 2 * Math.PI, f = ((j / seg * 6) % 1), r = f < 0.42 ? rLand : rGroove, w = t + (z - z0) * twist * 2 * Math.PI; return [Math.cos(w) * r, Math.sin(w) * r, z]; };
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = P(i, j), b = P(i, j + 1), c = P(i + 1, j + 1), e = P(i + 1, j), A = new V(...a), n = new V(...b).sub(A).cross(new V(...c).sub(A)); n.x * a[0] + n.y * a[1] < 0 ? d.push(...a, ...b, ...c, ...a, ...c, ...e) : d.push(...a, ...c, ...b, ...a, ...e, ...c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d, 3)); return K.prep(g, { crease: 30 });
}
/** cutters leave clean metal: faces they open carry no edge-wear flag */
export const clean = (list) => { for (const g of [list].flat(9)) g.attributes.wear.array.fill(0); return list; };
/** scale the edge-wear flag: worn less than an exposed corner */
export const soften = (g, k) => { const a = g.attributes.wear.array; for (let i = 0; i < a.length; i++) a[i] *= k; return g; };
/** domed fillister screw with a slot milled right across; seat at z=0, grows to +Z. turn = where the slot came to rest */
export function slotScrew(r, h, { turn = 0, slot = 0.00095 } = {}) {
  const head = K.lathe([[0, 0], [0, r], [h * 0.55, r], [h * 0.75, r * 0.95], [h * 0.93, r * 0.72], [h, r * 0.36], [h, 0]], { seg: 32, crease: 50 });
  return soften(K.xf(K.csg(head, clean(K.box(r * 2.4, slot, h, { bevel: 0, p: [0, 0, h * 0.98] }))), { r: [0, 0, turn] }), 0.6);
}
