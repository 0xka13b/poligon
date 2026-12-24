/** Geometry bag, textures and the one shader every avatar shares. Vertex colour: rgb albedo (linear), a = roughness. uv.y > 50 means "hard gear": grain instead of camouflage. */
import * as THREE from 'three';
import { rng, lerp, smooth } from '../core/math.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M4 = new THREE.Matrix4(), N3 = new THREE.Matrix3(), a = V(), b = V(), c = V();
export const TILE = 0.75;
/** authored transform: position, euler degrees */
export const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx * Math.PI / 180, ry * Math.PI / 180, rz * Math.PI / 180, 'YXZ')), V(1, 1, 1));
const lin = new Map(), col = (h) => { let v = lin.get(h); if (!v) { const q = new THREE.Color(h); lin.set(h, v = [q.r, q.g, q.b]); } return v; };

export class Bag {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.si = []; this.sw = []; this.i = []; }
  vert(p, n, u, v, color, rough, A = 0, B = 0, k = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.t.push(u, v); this.c.push(color[0], color[1], color[2], rough); this.si.push(A, B, 0, 0); this.sw.push(1 - k, k, 0, 0); return this.p.length / 3 - 1; }
  /** any three.js geometry, planar mapped along its dominant normal */
  geo(g, m, color, rough = 0.85, bone = 0, cloth = false) {
    const P = g.attributes.position, N = g.attributes.normal, base = this.p.length / 3; m ??= M4.identity(); N3.getNormalMatrix(m); color = col(color);
    for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(N, i); const x = Math.abs(b.x), y = Math.abs(b.y), z = Math.abs(b.z), u = x > y && x > z ? a.z : a.x, v = y > x && y > z ? a.z : a.y; a.applyMatrix4(m); b.applyMatrix3(N3).normalize(); this.vert(a, b, u / TILE + a.x * 0.7, v / TILE + a.y * 0.7 + (cloth ? 0 : 100), color, rough, bone); }
    if (g.index) for (const k of g.index.array) this.i.push(base + k); else for (let k = 0; k < P.count; k++) this.i.push(base + k); return this;
  }
  /** chamfered box, 44 triangles, shaded as if rounded */
  box(m, sx, sy, sz, bevel, color, rough, bone, cloth) { return this.geo(chamfer(sx, sy, sz, Math.min(bevel, sx * 0.49, sy * 0.49, sz * 0.49)), m, color, rough, bone, cloth); }
  cyl(m, r0, r1, len, seg, color, rough, bone) { return this.geo(new THREE.CylinderGeometry(r1, r0, len, seg), m, color, rough, bone); }
  /** tube along Y through sections [y, cx, cz, rx, rz, power=2]. weights(y) -> [boneA, boneB, k]; bump(angle, y) metres; angle 0 = back, PI = front */
  loft(keys, rings, seg, { color = '#fff', rough = 0.95, weights, bump, tint, m = null, cloth = true, caps = 0, arc = null }) {
    const base = this.p.length / 3, W = seg + 1, pts = [], nor = [], C = col(color), [a0, a1] = arc ?? [0, Math.PI * 2];
    for (let r = 0; r <= rings; r++) {
      const f = r / rings * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(f)), t = f - i, A = keys[i], B = keys[i + 1], q = (j, d) => lerp(A[j] ?? d, B[j] ?? d, j ? smooth(t) * 0.5 + t * 0.5 : t), y = q(0), e = 2 / q(5, 2);
      for (let s = 0; s <= seg; s++) { const g = lerp(a0, a1, s / seg), S = Math.sin(g), K = Math.cos(g), o = bump ? bump(g, y) : 0; pts.push(V(q(1, 0) + Math.sign(S) * Math.abs(S) ** e * (q(3) + o), y, q(2, 0) + Math.sign(K) * Math.abs(K) ** e * (q(4) + o))); }
    }
    for (let r = 0; r <= rings; r++) for (let s = 0; s <= seg; s++) { const w = (k) => (arc ? Math.min(seg, Math.max(0, k)) : (k + seg) % seg), R0 = Math.max(0, r - 1), R1 = Math.min(rings, r + 1); a.subVectors(pts[r * W + w(s + 1)], pts[r * W + w(s - 1)]); b.subVectors(pts[R1 * W + s], pts[R0 * W + s]); nor.push(V().crossVectors(a, b).normalize().multiplyScalar(keys[0][0] > keys.at(-1)[0] ? -1 : 1)); }
    if (m) N3.getNormalMatrix(m);
    for (let r = 0; r <= rings; r++) for (let s = 0; s <= seg; s++) { const k = r * W + s, p = pts[k], y = p.y, [A, B, t] = weights ? weights(y) : [0, 0, 0], sh = tint ? tint(y, lerp(a0, a1, s / seg)) : 1, n = nor[k]; const u = s / seg * 5.6 * keys[r * (keys.length - 1) / rings | 0][3] / TILE; if (n.lengthSq() < 0.5) n.set(0, 1, 0); if (m) { p.applyMatrix4(m); n.applyMatrix3(N3).normalize(); } this.vert(p, n, u, y / TILE + (cloth ? 0 : 100), Array.isArray(sh) ? sh.map((x, j) => x * C[j]) : [C[0] * sh, C[1] * sh, C[2] * sh], rough, A, B, t); }
    const up = keys[0][0] < keys.at(-1)[0]; for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) { const k = base + r * W + s; if (up) this.i.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); else this.i.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
    for (const r of caps ? [0, rings] : []) { const n = V(0, (r === 0) === up ? -1 : 1, 0); if (m) n.applyMatrix3(N3).normalize(); const o = this.p.length / 3; for (let s = 0; s < seg; s++) { const k = (base + r * W + s) * 3; c.fromArray(this.p, k); this.vert(c, n, s / seg, 100, this.c.slice((base + r * W + s) * 4, (base + r * W + s) * 4 + 3), rough, this.si[(base + r * W + s) * 4]); } for (let s = 1; s < seg - 1; s++) if ((r === 0) === up) this.i.push(o, o + s + 1, o + s); else this.i.push(o, o + s, o + s + 1); }
    return this;
  }
  get tris() { return this.i.length / 3; }
  build(skin) {
    const g = new THREE.BufferGeometry(), f = (n, arr, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(arr, k)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.t, 2); f('color', this.c, 4);
    if (skin) { g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.si, 4)); f('skinWeight', this.sw, 4); } g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

function chamfer(sx, sy, sz, k) {
  const h = [sx / 2, sy / 2, sz / 2], p = [], n = [], ix = [], id = (ax, s, u, v) => ((ax * 2 + (s > 0 ? 1 : 0)) * 4 + (u > 0 ? 1 : 0) + (v > 0 ? 2 : 0));
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) for (const v of [-1, 1]) for (const u of [-1, 1]) { const q = [0, 0, 0], m = [0, 0, 0], U = (ax + 1) % 3, W = (ax + 2) % 3; q[ax] = s * h[ax]; q[U] = u * (h[U] - k); q[W] = v * (h[W] - k); m[ax] = s; m[U] = u * 0.12; m[W] = v * 0.12; p.push(...q); n.push(...m); }
  const tri = (i, j, l) => { a.fromArray(p, i * 3); b.fromArray(p, j * 3).sub(a); c.fromArray(p, l * 3).sub(a); if (b.cross(c).dot(a) >= 0) ix.push(i, j, l); else ix.push(i, l, j); }, quad = (i, j, l, m) => { tri(i, j, l); tri(j, m, l); };
  for (let ax = 0; ax < 3; ax++) { const U = (ax + 1) % 3, W = (ax + 2) % 3; for (const s of [-1, 1]) { quad(id(ax, s, -1, -1), id(ax, s, 1, -1), id(ax, s, -1, 1), id(ax, s, 1, 1)); for (const t of [-1, 1]) quad(id(ax, s, t, -1), id(ax, s, t, 1), id(U, t, -1, s), id(U, t, 1, s)); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(id(0, x, y, z), id(1, y, z, x), id(2, z, x, y));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
}

/** camouflage (rgb) + gear grain (a), and a cloth normal map; both tile */
function textures() {
  const S = 512, R = rng(77), H = Array.from({ length: 4096 }, () => R()), noise = (x, y, P, k) => { x *= P; y *= P; const i = Math.floor(x), j = Math.floor(y), f = smooth(x - i), g = smooth(y - j), h = (p, q) => H[(((p + P) % P) * 73 + ((q + P) % P) * 191 + k * 617) & 4095]; return lerp(lerp(h(i, j), h(i + 1, j), f), lerp(h(i, j + 1), h(i + 1, j + 1), f), g); };
  const px = new Uint8Array(S * S * 4), hgt = new Float32Array(S * S), nm = new Uint8Array(S * S * 4), OL = [82, 79, 61], BR = [70, 60, 47], DK = [47, 46, 38], TN = [106, 98, 77];
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
    const u = x / S, v = y / S, e = (noise(u, v, 40, 9) - 0.5) * 0.13 + (noise(u, v, 90, 8) - 0.5) * 0.06, g = noise(u, v, 128, 5), g2 = noise(u, v, 11, 6);
    const n = (P, Q, k) => noise(u, v, P, k) * 0.65 + noise(u, v, Q, k + 1) * 0.35 + e; let q = OL; if (n(6, 13, 1) > 0.575) q = BR; if (n(8, 17, 3) > 0.65) q = TN; if (n(9, 21, 5) > 0.655) q = DK;
    const w = 0.80 + 0.22 * g + 0.2 * (g2 - 0.5); for (let k = 0; k < 3; k++) px[i * 4 + k] = q[k] * w; px[i * 4 + 3] = 255 * Math.min(1, 0.72 + 0.16 * g + 0.24 * (g2 - 0.5) + 0.05);
    const fold = Math.abs(noise(u, v, 7, 10) + 0.5 * noise(u, v, 15, 11) - 0.75); hgt[i] = 5.5 * Math.min(0.3, fold) + 1.3 * noise(u, v, 26, 12) + 0.22 * g + ((x ^ y) & 1) * 0.10;
  }
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) { const dx = hgt[y * S + (x + 1) % S] - hgt[y * S + (x + S - 1) % S], dy = hgt[((y + 1) % S) * S + x] - hgt[((y + S - 1) % S) * S + x], l = 1 / Math.hypot(dx * 1.6, dy * 1.6, 1); nm.set([127.5 - dx * 1.6 * l * 127, 127.5 - dy * 1.6 * l * 127, 127.5 + l * 127, 255], i * 4); }
  return [px, nm].map((d) => { const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; });
}
let mats = null;
/** two materials with one program source: skinned bodies and rigid guns are different variants, so sharing one object would thrash */
/** cover: ctx.map.cover of a map with rooms, or nothing */
export function materials(cover) {
  if (mats) return mats; const [map, normalMap] = textures(); map.colorSpace = THREE.SRGBColorSpace;
  const make = (name, metalness, bump) => { const m = new THREE.MeshStandardMaterial({ name, map, normalMap, vertexColors: true, metalness }); m.normalScale.set(bump, bump); m.envMapIntensity = 1; m.customProgramCacheKey = () => 'avatar';
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 avT = texture2D(map, vMapUv); diffuseColor.rgb *= vMapUv.y > 50. ? vec3(avT.a) : avT.rgb;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.a;'); cover?.patch(s); }; return m; };
  return mats = { body: make('avatar.body', 0, 0.75), gun: make('avatar.gun', 0.25, 0.12) };
}
