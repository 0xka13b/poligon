// Small helper shared by paper.js and breakables.js: collects prop pieces and merges them per material + ballistic surface.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldMat } from '../world/textures.js';
import { rng, fbm2 } from '../core/math.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
/** UVs in metres, projected along the dominant normal axis, longest side along U so wood grain follows the piece. */
export function boxUV(g, ou = 0, ov = 0, rot = false) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let u, v; if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = (rot ? v : u) + ou; uv[i * 2 + 1] = (rot ? u : v) + ov;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
export function clean(g) { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; }
/** Box with a small chamfer so edges catch light. */
export function chamferBox(w, h, d, c = 0.003) {
  c = Math.min(c, w / 3, h / 3, d / 3); const s = new THREE.Shape(), a = w / 2, b = h / 2;
  s.moveTo(-a + c, -b); s.lineTo(a - c, -b); s.lineTo(a, -b + c); s.lineTo(a, b - c); s.lineTo(a - c, b); s.lineTo(-a + c, b); s.lineTo(-a, b - c); s.lineTo(-a, -b + c); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: 0, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -d / 2 + c);
  // pull the end caps in for a real bevel
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(Math.abs(p.getZ(i)) - d / 2) < 1e-5) { p.setX(i, p.getX(i) * (1 - 2 * c / w)); p.setY(i, p.getY(i) * (1 - 2 * c / h)); }
  g.computeVertexNormals(); return g;
}
/** Filled burlap bag lying flat, y=0 at its underside, long side X. */
export function sandbagGeo(seed = 1, L = 0.48, H = 0.13, D = 0.27) {
  const g = new THREE.SphereGeometry(1, 28, 18), p = g.attributes.position, r = rng(seed), sag = r.range(-0.012, 0.012);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = (v, e) => Math.sign(v) * Math.abs(v) ** e;
    x = f(x, 0.55); z = f(z, 0.62); y = f(y, 0.75); const e = Math.max(Math.abs(x), Math.abs(z) * 0.9);
    y *= 1 - 0.45 * e ** 5; const n = fbm2(x * 2.2 + seed * 7, z * 2.2 + y, 3, seed) * 0.11; const pinch = 1 - 0.1 * Math.abs(x) ** 6;
    p.setXYZ(i, x * L / 2 * (1 + n * 0.25), (y * (1 + n) * 0.5 + 0.5) * H + sag * x * x + Math.abs(fbm2(x * 9, z * 9, 2, seed)) * 0.006, z * D / 2 * pinch * (1 + n * 0.4));
  }
  g.computeVertexNormals(); return boxUV(g, r() * 3, r() * 3);
}
export class Statics {
  constructor(ctx, name) { this.ctx = ctx; this.name = name; this.map = new Map(); this.r = rng(name.length * 977 + 5); }
  /** mat: worldMat name or a Material. o: {rx,ry,rz (rad), surface, thickness, uv:false keeps own UVs, rot} */
  add(mat, g, x, y, z, o = {}) {
    if (o.uv !== false) boxUV(g, this.r() * 4, this.r() * 4, o.rot); g = clean(g);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), _s); g.applyMatrix4(_m); if (o.parent) g.applyMatrix4(o.parent);
    const key = `${mat.uuid ?? mat}|${o.surface ?? 'none'}|${o.thickness ?? ''}`; if (!this.map.has(key)) this.map.set(key, { mat, o, list: [] }); this.map.get(key).list.push(g); return this;
  }
  box(mat, w, h, d, x, y, z, o = {}) { return this.add(mat, chamferBox(w, h, d, o.c ?? 0.003), x, y, z, { rot: h > w && h > d, ...o }); }
  cyl(mat, r, h, x, y, z, o = {}) { return this.add(mat, new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 16, 1), x, y, z, { uv: false, ...o }); }
  /** round bar between two points */
  bar(mat, r, a, b, o = {}) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), o.seg ?? 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); A.add(B).multiplyScalar(0.5); return this.add(mat, g, A.x, A.y, A.z, { uv: false, ...o }); }
  build(parent = this.ctx.world.root) {
    const out = []; for (const { mat, o, list } of this.map.values()) {
      const m = new THREE.Mesh(mergeGeometries(list), typeof mat === 'string' ? worldMat(mat) : mat); m.name = this.name; m.castShadow = m.receiveShadow = true; parent.add(m);
      if (o.surface) this.ctx.world.addShootable(m, { surface: o.surface, thickness: o.thickness ?? Infinity }); out.push(m);
    } this.map.clear(); return out;
  }
}
