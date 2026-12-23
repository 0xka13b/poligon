// Helpers for the MP5: ring skins for pressed sheet metal, curved magazine sweep, pictogram decals, hand frames.
import * as THREE from 'three';
import * as K from '../kit.js';
import { thin } from './ak74m-geo.js';
export const DEG = Math.PI / 180;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 1 inside [a,b], smooth shoulders of width e outside */
export const band = (a, b, e, x) => ss(a - e, a, x) * (1 - ss(b, b + e, x));
export const zs = (a, b, n, extra = []) => [...Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n)), ...extra.filter((z) => z > Math.min(a, b) && z < Math.max(a, b))].sort((p, q) => p - q).filter((z, i, A) => !i || z - A[i - 1] > 4e-5);
export const soft = (g, k = 0.5) => { for (const q of [g].flat(9)) { const a = q.attributes.wear.array; for (let i = 0; i < a.length; i++) a[i] *= k; } return g; };
const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-7;
/** Closed mesh through rings of equal length. point = [x,y,z,wear?] */
export function skin(rings0, { crease = 40, caps = true } = {}) {
  const rings = thin(rings0);
  const d = [], w = [], n = rings[0].length;
  const tri = (a, b, c) => { if (same(a, b) || same(b, c) || same(a, c)) return; for (const p of [a, b, c]) { d.push(p[0], p[1], p[2]); w.push(p[3] ?? 0); } };
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n, A = rings[i], B = rings[i + 1]; tri(A[j], A[k], B[k]); tri(A[j], B[k], B[j]); }
  const cap = (r0, rev) => {
    const r = r0.filter((p, i) => !same(p, r0[(i + 1) % n])); let nx = 0, ny = 0, nz = 0;
    r.forEach((p, i) => { const q = r[(i + 1) % r.length]; nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]); });
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), m = az >= ax && az >= ay ? [0, 1, nz] : ay >= ax ? [2, 0, ny] : [1, 2, nx];
    const c = r.map((p) => new THREE.Vector2(p[m[0]], p[m[1]])), idx = r.map((_, i) => i); if (m[2] < 0) { c.reverse(); idx.reverse(); }
    for (const [a, b, e] of THREE.ShapeUtils.triangulateShape(c, [])) { const t = [r[idx[a]], r[idx[b]], r[idx[e]]]; if ((m[2] < 0) !== rev) t.reverse(); tri(...t); }
  };
  if (caps) { cap(rings[0], true); cap(rings.at(-1), false); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d), 3)); g.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(w), 1));
  if (K.signedVolume(g) < 0) for (const a of [g.attributes.position, g.attributes.wear]) { const s = a.itemSize, A = a.array; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < s; c++) { const t = A[(i + 1) * s + c]; A[(i + 1) * s + c] = A[(i + 2) * s + c]; A[(i + 2) * s + c] = t; } }
  return K.prep(g, { crease });
}
/** Fillet an OPEN polyline of [a,b,r?,wear?]; every radius gives exactly n+1 points so sections stay compatible. */
export function fil(P, n = 5) {
  const out = [];
  P.forEach((p, i) => {
    const r = p[2] ?? 0; if (!r || i === 0 || i === P.length - 1) { out.push([p[0], p[1], p[3] ?? 0]); return; }
    const A = P[i - 1], B = P[i + 1]; let ax = A[0] - p[0], ay = A[1] - p[1], bx = B[0] - p[0], by = B[1] - p[1]; const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1; ax /= la; ay /= la; bx /= lb; by /= lb;
    const th = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by))), t = Math.min(r / Math.tan(th / 2), la * 0.49, lb * 0.49);
    for (let k = 0; k <= n; k++) { const u = k / n, v = 1 - u; out.push([p[0] + ax * t * v * v + bx * t * u * u, p[1] + ay * t * v * v + by * t * u * u, p[3] ?? 0]); }
  }); return out;
}
export const mirror = (h) => [...h, ...h.slice().reverse().filter((p) => Math.abs(p[0]) > 1e-6).map((p) => [-p[0], p[1], p[2]])];
export const ringZ = (sec, z, shear = 0) => sec.map((p) => [p[0], p[1], z + shear * p[1], p[2] ?? 0]);
/** subdivide the long segments of an open polyline [x,y,...] so that a displacement field can act on it */
export const dense = (P, step) => P.flatMap((p, i) => { if (!i) return [p]; const a = P[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / step)); return Array.from({ length: n }, (_, k) => [lerp(a[0], p[0], (k + 1) / n), lerp(a[1], p[1], (k + 1) / n), p[2] ?? 0]); });
/** outward displacement of a half section (top centre -> bottom centre, x >= 0) by f(x,y)->d; the shoulder of the relief gets wear */
export function displace(P, f, sgn = 1) {
  return P.map((p, i) => { const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, P.length - 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, d = f(p[0], p[1], sgn); return [Math.abs(p[0]) < 1e-6 ? 0 : p[0] - ty / l * d, p[1] + tx / l * d, p[2] ?? 0]; });
}
/** bent sheet strip: path [z,y] smoothed, thickness th in the side plane, width across x */
export function strip(path, th, width, { x = 0, n = 40, bevel = 0.0004, tension = 0.4, taper = null } = {}) {
  const c = new THREE.CatmullRomCurve3(path.map(([z, y]) => new THREE.Vector3(z, y, 0)), false, 'catmullrom', tension), P = c.getSpacedPoints(n), L = [], R = [];
  P.forEach((p, i) => { const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, P.length - 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy), h = th / 2 * (taper ? taper(i / (P.length - 1)) : 1); L.push([p.x - dy / l * h, p.y + dx / l * h]); R.push([p.x + dy / l * h, p.y - dx / l * h]); });
  return K.side([...L, ...R.reverse()], width, { x, bevel });
}
/** flat pin head with a chamfer and centre dimple on a side face, sgn +1 = right */
export function pinHead(sgn, x, y, z, r = 0.0027, h = 0.0012) { return K.xf(K.lathe([[-0.0004, 0], [-0.0004, r], [h - 0.0004, r], [h, r - 0.0004], [h, r * 0.42], [h - 0.0005, r * 0.3], [h - 0.0005, 0]], { seg: 22 }), { r: [0, 90 * sgn, 0], p: [sgn * x, y, z] }); }
/** weld bead / spot weld: shallow dimple ring */
export function spot(sgn, x, y, z, r = 0.0021) { return soft(K.xf(K.lathe([[-0.0003, 0], [-0.0003, r], [0.00018, r * 0.86], [0.00018, r * 0.6], [-0.00002, r * 0.3], [-0.00002, 0]], { seg: 16, crease: 70 }), { r: [0, 90 * sgn, 0], p: [sgn * x, y, z] }), 0.5); }
/** magazine frame: s = distance down the spine, u = rearward, x = right */
export function magFrame({ z0, y0, straight, R }) { return (s, u, x, w = 0) => { const f = Math.max(0, s - straight) / R, c = Math.cos(f), q = Math.sin(f), y = y0 - Math.min(s, straight) - R * q, z = z0 - R * (1 - c); return [x, y - q * u, z + c * u, w]; }; }
/** Euler degrees (XYZ) of a hand frame: thumb = +Y, back of the palm = +Z */
export function frame(thumb, palm) { const Y = new THREE.Vector3(...thumb).normalize(), Z = new THREE.Vector3(...palm), X = new THREE.Vector3().crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y); const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); return [e.x / DEG, e.y / DEG, e.z / DEG]; }
/** canvas decal, w x h metres, facing +Z; paint(ctx, W, H) */
export function decal(w, h, paint, { res = 14000, opacity = 0.9, roughness = 0.6 } = {}) {
  const c = document.createElement('canvas'); c.width = Math.round(w * res); c.height = Math.round(h * res); paint(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity, roughness, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })); m.userData.decal = true; return m;
}
/** the four fire-control pictograms on one plate: items [{kind, u, v}] in metres from the plate centre; k = metres per glyph unit */
export function pictPlate(w, h, items, k = 0.0000725) {
  return decal(w, h, (x, W, H) => {
    const res = W / w;
    const bullet = (cx, col) => { const b = 13, t = 46, y = t / 2; x.beginPath(); x.moveTo(cx - b / 2, y); x.lineTo(cx + b / 2, y); x.lineTo(cx + b / 2, y - t * 0.62); x.quadraticCurveTo(cx + b / 2, y - t * 0.9, cx, y - t); x.quadraticCurveTo(cx - b / 2, y - t * 0.9, cx - b / 2, y - t * 0.62); x.closePath(); x.fillStyle = col; x.fill(); };
    const box = (b, col, open) => { x.strokeStyle = col; x.lineWidth = 5; x.beginPath(); const l = -b / 2, r = b / 2, t = -34; if (open) { x.moveTo(r, t); x.lineTo(l, t); x.lineTo(l, -t); x.lineTo(r, -t); } else x.rect(l, t, b, -2 * t); x.stroke(); }, red = '#b83a2c', white = '#d0cdc0';
    for (const { kind, u, v } of items) {
      x.save(); x.translate(W / 2 + u * res, H / 2 - v * res); x.scale(k * res, k * res);
      if (kind === 'safe') { bullet(0, white); box(44, white); x.lineWidth = 6; x.beginPath(); x.moveTo(-22, 34); x.lineTo(22, -34); x.moveTo(-22, -34); x.lineTo(22, 34); x.stroke(); }
      if (kind === 'semi') { bullet(0, red); box(40, red); }
      if (kind === 'burst') { for (const i of [-1, 0, 1]) bullet(i * 21, red); box(80, red); }
      if (kind === 'auto') { for (const i of [-2, -1, 0, 1, 2]) bullet(i * 20, red); box(116, red, true); }
      x.restore();
    }
  }, { res: 24000 });
}
