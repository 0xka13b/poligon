// Batch: collects geometry in local frames and merges it per (material, surface, thickness, 28 m cell). Plus the wall panel mesher.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, xf } from '../../world/struct-kit.js';
import { rng } from '../../core/math.js';
const V = THREE.Vector3, M4 = THREE.Matrix4, D = Math.PI / 180, CELL = 28;
export const SURFACES = { wall: ['concrete', Infinity], block: ['concrete', Infinity], floor: ['concrete', Infinity], wood: ['wood', 0.04], metal: ['metal', 0.0015], cloth: ['fabric', 0.002], print: ['fabric', 0.002], glow: ['glass', 0.004] };
const NOSHADOW = new Set(['decal', 'drift', 'halo', 'glow']), ORDER = { drift: 1, decal: 2, halo: 3 };
const _c = new THREE.Color(), colors = new Map();
export const rgb = (c) => { if (Array.isArray(c)) return c; if (c?.isColor) return [c.r, c.g, c.b]; if (!colors.has(c)) { _c.set(c); colors.set(c, [_c.r, _c.g, _c.b]); } return colors.get(c); };
export const mul = (c, k) => rgb(c).map((v) => v * k);

export class Batch {
  constructor(kit, name) { this.kit = kit; this.ctx = kit.ctx; this.name = name; this.map = new Map(); this.meshes = []; let h = 7; for (const c of name) h = (h * 31 + c.charCodeAt(0)) | 0; this.R = rng(Math.abs(h) + 1); }
  at(x = 0, y = 0, z = 0, yaw = 0) { return new Pen(this, new M4().makeRotationY(yaw * D).setPosition(x, y, z)); }
  push(key, g, m, { tint = [1, 1, 1], p = 0, q = 0, sway = 0, ao = 1, surface, thickness } = {}) {
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); g.applyMatrix4(m); g.morphAttributes = {};
    const n = g.attributes.position.count, P = g.attributes.position, t = typeof tint === 'function' ? null : rgb(tint);
    if (!g.attributes.color) { const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = t ?? tint(P.getX(i), P.getY(i), P.getZ(i)); c.set(v, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    if (!g.attributes.aux) { const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([p, q, sway, ao], i * 4); g.setAttribute('aux', new THREE.BufferAttribute(a, 4)); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'aux'].includes(k)) g.deleteAttribute(k);
    const S = SURFACES[key] ?? [null, 0], s = surface ?? S[0], th = thickness ?? S[1], e = m.elements, id = `${key}|${s}|${th}|${Math.floor(P.getX(0) / CELL)},${Math.floor(P.getZ(0) / CELL)}`;
    (this.map.get(id) ?? this.map.set(id, { key, s, th, list: [] }).get(id)).list.push(g);
  }
  build(parent = this.ctx.world.root) {
    for (const [id, { key, s, th, list }] of this.map) {
      const g = mergeGeometries(list), m = new THREE.Mesh(g, this.kit.material(key)); m.name = `bz:${this.name}:${id}`; g.computeBoundingSphere(); g.computeBoundingBox(); m.castShadow = !NOSHADOW.has(key); m.receiveShadow = key !== 'halo'; m.renderOrder = ORDER[key] ?? 0; m.matrixAutoUpdate = false;
      parent.add(m); this.meshes.push(m); if (s) this.ctx.world.addShootable(m, { surface: s, thickness: th }); else m.raycast = () => {};
    } this.map.clear(); return this;
  }
  get triangles() { let n = 0; for (const m of this.meshes) n += m.geometry.index.count / 3; for (const e of this.map.values()) for (const g of e.list) n += g.index.count / 3; return n; }
}
/** Local frame of a piece: metres, +Y up, front = +Z. Same options object everywhere: { tint, p, q, sway, ao, surface, thickness, r:[deg,deg,deg], b: bevel }. */
export class Pen {
  constructor(b, m) { this.b = b; this.m = m; }
  sub(x, y, z, ry = 0, rx = 0, rz = 0) { return new Pen(this.b, this.m.clone().multiply(new M4().makeRotationFromEuler(new THREE.Euler(rx * D, ry * D, rz * D, 'YXZ')).setPosition(x, y, z))); }
  geo(key, g, x = 0, y = 0, z = 0, o = {}) {
    if (x || y || z || o.r) xf(g, [x, y, z], o.r ?? [0, 0, 0]); if (o.uvo !== false) { const R = this.b.R, u = g.attributes.uv, a = R() * 9, c = o.uvo ?? R() * 9; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + a, u.getY(i) + c); }
    this.b.push(key, g, this.m, o); return this;
  }
  box(key, w, h, d, x = 0, y = 0, z = 0, o = {}) { return this.geo(key, box(w, h, d, o.b ?? 0), x, y, z, o); }
  /** atlas quad facing +Z */
  quad(key, rect, w, h, x, y, z, o = {}) { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) { const f = o.flip ? 1 - u.getX(i) : u.getX(i); u.setXY(i, rect[0] + (rect[2] - rect[0]) * f, rect[1] + (rect[3] - rect[1]) * u.getY(i)); } return this.geo(key, g, x, y, z, { p: 1, ...o, uvo: false }); }
  world(x, y, z) { return new V(x, y, z).applyMatrix4(this.m); }
  get yaw() { const e = this.m.elements; return Math.atan2(-e[2], e[0]); }
  collide(w, h, d, x = 0, y = h / 2, z = 0) { const c = this.world(x, y, z); return this.b.ctx.world.addCollider({ center: [c.x, c.y, c.z], half: [w / 2, h / 2, d / 2], yaw: this.yaw }); }
}
export function mesh(pos, uv, idx, nor) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals(); return g; }

/** Points of an opening's head from (a, y) to (b, y) going right to left or left to right; rise = height of the curve. kind: round | pointed | segment | flat */
export function archCurve(kind, w, spring, n = 14) {
  const out = [], r = w / 2; // from the right springing over the crown to the left one, x centred on 0
  if (kind === 'round') for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; out.push([Math.cos(a) * r, spring + Math.sin(a) * r]); }
  else if (kind === 'pointed') { const R = w * 0.72, cx = r - R, top = Math.acos(-cx / R), h = n / 2; for (let i = 0; i <= h; i++) { const a = top * i / h; out.push([cx + Math.cos(a) * R, spring + Math.sin(a) * R]); } for (let i = h - 1; i >= 0; i--) out.push([-out[i][0], out[i][1]]); }
  else if (kind === 'segment') { const s = w * 0.16, R = (r * r + s * s) / (2 * s), a0 = Math.asin(r / R); for (let i = 0; i <= 8; i++) { const a = a0 - 2 * a0 * i / 8; out.push([Math.sin(a) * R, spring + Math.cos(a) * R - (R - s)]); } }
  else out.push([r, spring], [-r, spring]);
  return out;
}
export const archRise = (kind, w) => (kind === 'round' ? w / 2 : kind === 'pointed' ? Math.sqrt((w * 0.72) ** 2 - (w * 0.22) ** 2) : kind === 'segment' ? w * 0.16 : 0);

/**
 * Solid slab in the XY plane, thickness t on Z, any outline with holes, chamfered edges.
 * outer: CCW points; holes: CW loops {pts, blind} (blind = depth of a niche in the +Z face, no hole at the back). skip(k): leave out that outer edge (hidden ends).
 */
export function panel(outer, holes, t, { b = 0.022, u0 = 0, back = true, edge = 0, p = 0, q: raw = 0, square = null } = {}) {
  const pos = [], nor = [], uv = [], idx = [], au = [], T = t / 2;
  const v = (x, y, z, n, u, w, c) => { pos.push(x, y, z); nor.push(...n); uv.push(u, w); au.push(Math.min(1, p > 0 ? p + c : 0), raw, 0, 1); return pos.length / 3 - 1; };
  const norms = (L) => L.map((q, i) => { const r = L[(i + 1) % L.length], x = r[0] - q[0], y = r[1] - q[1], l = Math.hypot(x, y) || 1; return [y / l, -x / l]; }); // outward for CCW outlines, into the opening for CW holes
  const inset = (L, N, d) => L.map((q, i) => { const a = N[(i + N.length - 1) % N.length], c = N[i], k = 1 + a[0] * c[0] + a[1] * c[1], s = d / Math.max(k, 0.35); return [q[0] - (a[0] + c[0]) * s, q[1] - (a[1] + c[1]) * s]; });
  const loops = [{ pts: outer }, ...holes].map((h) => { const N = norms(h.pts); return { ...h, N, face: inset(h.pts, N, b) }; });
  if (square) { const xs = outer.map((q) => q[0]), E = [Math.min(...xs), Math.max(...xs)]; outer.forEach((q, i) => E.forEach((x, k) => { if (square[k] && Math.abs(q[0] - x) < 1e-4) loops[0].face[i][0] = x; })); } // an end that butts into another wall keeps no bevel, or the corner gapes
  const face = (z, sg, list) => { const o = pos.length / 3, all = []; for (const l of list) for (const q of l.face) { all.push(q); v(q[0], q[1], z, [0, 0, sg], q[0] + u0, q[1], 0); } const tri = THREE.ShapeUtils.triangulateShape(list[0].face.map((q) => new THREE.Vector2(...q)), list.slice(1).map((l) => l.face.map((q) => new THREE.Vector2(...q))));
    for (const [a, c, d] of tri) { const A = all[a], B = all[c], C = all[d], cw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0; (sg > 0) !== cw ? idx.push(o + a, o + c, o + d) : idx.push(o + a, o + d, o + c); } };
  face(T, 1, loops); if (back) face(-T, -1, loops.filter((l) => !l.blind));
  for (const l of loops) {
    const n = l.pts.length, zb = l.blind ? T - l.blind : -T, rings = [[l.face, T], [l.pts, T - b], [l.pts, l.blind || !back ? zb : -T + b]]; if (!l.blind && back) rings.push([l.face, -T]);
    for (let k = 0; k < n; k++) {
      if (l.skip?.(l.pts[k], l.pts[(k + 1) % n])) continue; const k1 = (k + 1) % n, N = l.N[k], sm = (o) => { const x = N[0] + o[0], y = N[1] + o[1], q = Math.hypot(x, y); return N[0] * o[0] + N[1] * o[1] > 0.8 ? [x / q, y / q] : N; }, n0 = sm(l.N[(k + n - 1) % n]), n1 = sm(l.N[k1]);
      const horiz = Math.abs(N[1]) > 0.7;
      for (let r = 0; r < rings.length - 1; r++) { const [A, za] = rings[r], [B, z2] = rings[r + 1], mid = r === 1, nz = mid ? 0 : r === 0 ? 1 : -1, nn = (q) => { const s = nz ? Math.SQRT1_2 : 1; return [q[0] * s, q[1] * s, nz * s]; };
        const uvq = (q, z) => (horiz ? [q[0] + u0, q[1] + (T - z)] : [q[0] + u0 + (T - z), q[1]]), e = [[A[k], za, n0], [A[k1], za, n1], [B[k1], z2, n1], [B[k], z2, n0]], I = e.map(([q, z, m]) => v(q[0], q[1], z, nn(m), ...uvq(q, z), edge)); idx.push(I[0], I[2], I[1], I[0], I[3], I[2]); }
    }
    if (l.blind) { const o = pos.length / 3; for (const q of l.pts) v(q[0], q[1], zb, [0, 0, 1], q[0] + u0, q[1], 0); for (const f of THREE.ShapeUtils.triangulateShape(l.pts.map((q) => new THREE.Vector2(...q)), [])) { const [A, B, C] = f.map((i) => l.pts[i]), cw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0; cw ? idx.push(o + f[0], o + f[2], o + f[1]) : idx.push(o + f[0], o + f[1], o + f[2]); } }
  }
  const g = mesh(pos, uv, idx, nor); g.setAttribute('aux', new THREE.Float32BufferAttribute(au, 4)); return g;
}
export { THREE, M4, V, D, box, xf };
