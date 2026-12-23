// Tree and shrub geometry: real trunk and limbs, branch cards for the fine twigs. All species share one atlas, one material.
import * as THREE from 'three';
import { rng, clamp, lerp } from '../core/math.js';
import { TREE_CELLS } from './vegetation-atlas.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const cellUv = (k) => { const c = TREE_CELLS[k]; return [c[0] / 2048, 1 - (c[1] + c[3]) / 2048, c[2] / 2048, c[3] / 2048]; };

class Mesh3 {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; } // c = tint rgb + flex (0 stiff bark .. 1 twig tip; foliage > 0.25)
  v(p, n, u, v, c, f) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.c.push(c[0], c[1], c[2], f); return this.p.length / 3 - 1; }
  /** tube through path [{p,r}] with the bark tiling lengthwise */
  tube(path, sides, bark, tint = () => [1, 1, 1], flex = () => 0) {
    const [u0, v0, us, vs] = cellUv(bark), t = V(), a = V(), b = V(), n = V(), q = V(); let prev = null;
    for (let i = 0; i < path.length; i++) {
      t.copy(path[Math.min(i + 1, path.length - 1)].p).sub(path[Math.max(i - 1, 0)].p).normalize(); a.crossVectors(t, Math.abs(t.z) < 0.9 ? V(0, 0, 1) : V(1, 0, 0)).normalize(); b.crossVectors(t, a);
      const ring = (v) => { const s = this.p.length / 3; for (let k = 0; k <= sides; k++) { const an = k / sides * Math.PI * 2; n.copy(a).multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an)); q.copy(path[i].p).addScaledVector(n, path[i].r); this.v(q, n, u0 + us * (0.01 + 0.98 * k / sides), v0 + vs * v, tint(path[i].p, i), flex(path[i].p, i)); } return s; };
      if (prev !== null) { const cur = ring(((i - 1) % 2) * 0.5 + 0.5); for (let k = 0; k < sides; k++) this.i.push(prev + k, prev + k + 1, cur + k, prev + k + 1, cur + k + 1, cur + k); }
      if (i < path.length - 1) prev = ring((i % 2) * 0.5);
    } }
  /** branch card from base p along dir; nrm = lighting normal */
  card(cell, p, dir, w, l, roll, nrm, tint, f0 = 0.4, f1 = 1) {
    const [u0, v0, us, vs] = cellUv(cell), s = V().crossVectors(dir, Math.abs(dir.y) < 0.95 ? UP : V(1, 0, 0)).normalize().applyAxisAngle(dir, roll), q = V(), m = 0.004, k = this.p.length / 3;
    for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { q.copy(p).addScaledVector(s, a * w).addScaledVector(dir, b * l); this.v(q, nrm, u0 + us * clamp(a + 0.5, m, 1 - m), v0 + vs * clamp(b, m, 1 - m), tint, b ? f1 : f0); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4)); g.setIndex(this.i); return g; }
}
const lerp3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const limb = (r, p, dir, len, r0, segs, bend, r1 = 0.012) => { const path = [], q = p.clone(), d = dir.clone(); for (let i = 0; i <= segs; i++) { path.push({ p: q.clone(), r: lerp(r0, r1, i / segs), d: d.clone() }); d.addScaledVector(bend, 1 / segs).add(V(r.gauss(), r.gauss(), r.gauss()).multiplyScalar(0.07)).normalize(); q.addScaledVector(d, len / segs); } return path; };
const on = (path, t) => { const f = clamp(t) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)), k = f - i; return { p: path[i].p.clone().lerp(path[i + 1].p, k), r: lerp(path[i].r, path[i + 1].r, k), d: path[i + 1].p.clone().sub(path[i].p).normalize() }; };
const trunk = (r, H, r0, segs, lean, topR = 0.02) => { const path = [], a = r() * 6.28, b = r() * 6.28; for (let i = 0; i <= segs; i++) { const t = i / segs; path.push({ p: V(Math.cos(a) * lean * t * t + Math.sin(t * 5 + b) * 0.012 * H * t, t * H - (i ? 0 : 0.35), Math.sin(a) * lean * t * t + Math.cos(t * 4.2 + b) * 0.012 * H * t), r: (i ? 1 : 1.5) * Math.max(topR, r0 * Math.pow(1 - t, 0.8)) }); } return path; };

function birch(seed, H, leafy) {
  const r = rng(seed), m = new Mesh3(), r0 = H * 0.0098, tr = trunk(r, H, r0, 11, H * 0.05), c0 = V(0, H * 0.62, 0), fl = (p) => clamp((p.y / H - 0.35) * 0.35, 0, 0.24);
  m.tube(tr, 8, 'birchBark', (p) => { const k = clamp(p.y / 1.3), d = clamp((p.y / H - 0.72) * 3); return [lerp(0.42, 1, k) * lerp(1, 0.55, d), lerp(0.38, 1, k) * lerp(1, 0.5, d), lerp(0.34, 1, k) * lerp(1, 0.48, d)]; }, fl);
  const n = Math.round(H * 2.2); for (let i = 0; i < n; i++) {
    const t = lerp(0.26, 0.97, Math.pow((i + r()) / n, 0.8)), b = on(tr, t), a = i * 2.4 + r.gauss() * 0.4, L = H * 0.27 * Math.pow(1.04 - t, 0.62) * r.range(0.6, 1.15) * clamp((t - 0.12) * 3.4), dir = V(Math.cos(a), r.range(1, 1.9), Math.sin(a)).normalize(), path = limb(r, b.p, dir, L, Math.min(b.r * 0.55, 0.012 + L * 0.012), 4, V(0, -0.75, 0), 0.008);
    m.tube(path, 4, 'birchBark', () => [0.34, 0.315, 0.3], () => 0.2);
    const k = Math.max(3, Math.round(L * 2.3)); for (let j = 0; j < k; j++) { const u = lerp(0.22, 1, (j + r() * 0.6) / k), o = on(path, u), d = o.d.clone().multiplyScalar(j === k - 1 ? 1 : 0.55).add(V(r.gauss() * 0.55, r.range(-0.55, 0.35), r.gauss() * 0.55)).normalize(), l = r.range(1.1, 1.9) * (0.62 + H * 0.028), nr = o.p.clone().sub(c0).multiplyScalar(0.18).add(V(0, 0.75, 0)).normalize(), s = r.range(0.75, 1.1); m.card(r() < leafy ? 'birchB' : 'birchA', o.p, d, l * 0.95, l, r() * 3.14, nr, [s, s, s]); }
  } return { geometry: m.geometry(), H: H * 1.04, r0, name: 'birch' };
}
/** Scots pine grown in a stand: a bare trunk, orange above; dead snags below the crown; short, irregular, flat-topped crown of separate foliage pads. wide > 1 = old, spreading */
function pine(seed, H, base = 0.56, wide = 1) {
  const r = rng(seed), m = new Mesh3(), r0 = H * 0.0108 * Math.sqrt(wide), tr = trunk(r, H * 0.97, r0, 13, H * 0.03, 0.035), fl = (p) => clamp((p.y / H - 0.4) * 0.3, 0, 0.2), pads = ['pineA', 'pineB', 'pineC'], cx = tr[9].p.x, cz = tr[9].p.z, side = r() * 6.28;
  m.tube(tr, 9, 'pineBark', (p) => { const k = clamp((p.y / H - 0.3) * 4 + Math.sin(p.y * 1.7 + seed) * 0.12); return [lerp(0.86, 1.95, k), lerp(0.86, 1.2, k), lerp(0.88, 0.74, k)]; }, fl);
  const R = H * 0.165 * wide, y0 = H * base, pad = (p, d, l, up) => { const rad = Math.hypot(p.x - cx, p.z - cz) / R, h = clamp((p.y - y0) / (H - y0)); for (let c = 0; c < 3; c++) {
    const dd = d.clone().add(V(r.gauss() * 0.3, c === 2 ? 0.75 : r.range(-0.05, 0.3) + up, r.gauss() * 0.3)).normalize(), len = l * r.range(0.8, 1.15) * (c === 2 ? 0.8 : 1), roll = c === 0 ? r.gauss() * 0.3 : c === 1 ? r.pick([-1, 1]) * r.range(0.7, 1.2) : r() * 3.14, s = clamp(0.28 + rad * 0.34 + h * 0.46 + (c === 2 ? 0.1 : -0.05), 0.34, 1.12) * r.range(0.82, 1.14), nr = V((p.x - cx) / R * 0.7 + dd.x * 0.25, 0.55 + h * 0.55, (p.z - cz) / R * 0.7 + dd.z * 0.25).normalize();
    m.card(r.pick(pads), p.clone().addScaledVector(dd, -0.12 * len), dd, len * 0.95, len, roll, nr, [s, s, s * 0.97]); } };
  const nw = Math.round((1 - base) * H * 1.15) + 2; for (let w = 0; w < nw; w++) { const u = (w + r.range(0.1, 0.6)) / nw, t = lerp(base, 0.965, u), arms = r.int(2, 4), a0 = r() * 6.28; if (u < 0.75 && r() < 0.1) continue;
    const env = (u < 0.3 ? lerp(0.6, 1, u / 0.3) : u < 0.7 ? 1 : lerp(1, 0.5, (u - 0.7) / 0.3)); for (let k = 0; k < arms; k++) {
      const a = a0 + k / arms * 6.28 + r.gauss() * 0.35, b = on(tr, t + r.gauss() * 0.008), L = Math.max(0.6, R * env * r.range(0.45, 1.22) * (1 + 0.22 * Math.cos(a - side))), path = limb(r, b.p, V(Math.cos(a), lerp(r.range(-0.12, 0.25), r.range(0.8, 1.7), u * u), Math.sin(a)).normalize(), L, Math.min(b.r * 0.6, 0.014 + L * 0.016), 3, V(0, 0.4, 0), 0.012);
      m.tube(path, 4, 'pineBark', () => lerp3([1.5, 0.98, 0.7], [0.75, 0.7, 0.62], 0.45), () => 0.16); const l = r.range(0.95, 1.4) * (0.72 + H * 0.018); pad(on(path, 1).p, path.at(-1).d, l, 0.1);
      const n = Math.min(4, Math.max(1, Math.round(L * 1.35))); for (let j = 0; j < n; j++) { const o = on(path, lerp(0.42, 0.92, (j + r() * 0.7) / n)), sd = j % 2 ? 1 : -1, d = V(-o.d.z * sd, 0, o.d.x * sd).multiplyScalar(r.range(0.6, 1.1)).add(o.d).add(V(0, r.range(0, 0.35), 0)).normalize(), q = o.p.clone().addScaledVector(d, L * r.range(0.12, 0.3)); m.tube([{ p: o.p, r: 0.016 }, { p: q, r: 0.008 }], 3, 'pineBark', () => [0.8, 0.68, 0.56], () => 0.2); pad(q, d, l * r.range(0.75, 1), 0.05); } } }
  pad(tr.at(-1).p, V(0, 1, 0), 1.1, 0); pad(on(tr, 0.96).p, V(0.5, 1, 0.3).normalize(), 1.2, 0);
  const nd = Math.round(H * 0.8); for (let i = 0; i < nd; i++) { const t = lerp(0.14, base + 0.02, Math.sqrt((i + r()) / nd)), b = on(tr, t), a = i * 2.4 + r.gauss() * 0.6, L = r() < 0.4 ? r.range(1, 2.3) : r.range(0.2, 0.7), path = limb(r, b.p, V(Math.cos(a), r.range(-0.3, 0.15), Math.sin(a)).normalize(), L, 0.02 + L * 0.004, 2, V(0, -0.25, 0), 0.005), g = r.range(0.62, 0.82);
    m.tube(path, 3, 'pineBark', () => [g, g * 0.97, g * 0.95], () => 0.1); if (L > 1) for (const c of [0.45, 0.8]) { const o = on(path, c), k = r.range(0.62, 0.85); m.card('birchA', o.p, o.d.clone().add(V(r.gauss() * 0.4, -0.15, r.gauss() * 0.4)).normalize(), 0.75, 0.95, r() * 3.14, V(o.d.x, 0.4, o.d.z).normalize(), [k * 1.1, k * 1.05, k]); } }
  return { geometry: m.geometry(), H: H * 1.03, r0, name: 'pine' };
}
/** open-grown young pine: green to the ground */
function youngPine(seed, H, low = 1) {
  const r = rng(seed), m = new Mesh3(), r0 = H * 0.0125, tr = trunk(r, H, r0, 11, H * 0.03), c0 = V(tr[8].p.x, H * lerp(0.8, 0.5, low), tr[8].p.z), fl = (p) => clamp((p.y / H - 0.4) * 0.3, 0, 0.2);
  m.tube(tr, 8, 'pineBark', (p) => { const k = clamp((p.y / H - 0.3) * 2.6) * (1 - low * 0.7); return [lerp(0.9, 1.5, k), lerp(0.9, 1.02, k), lerp(0.92, 0.72, k)]; }, fl);
  const t0 = lerp(0.52, 0.06, low), n = Math.round(lerp(26, 40, low)); for (let i = 0; i < n; i++) {
    const t = lerp(t0, 0.985, (i + r()) / n), b = on(tr, t), a = i * 2.4 + r.gauss() * 0.5, env = low ? 1.02 - t : Math.sin(clamp((t - t0) / (1 - t0) * 0.8 + 0.2) * Math.PI) * 0.75 + 0.16, L = Math.max(0.35, H * lerp(0.2, 0.3, low) * env * r.range(0.65, 1.15)), dir = V(Math.cos(a), r.range(0.05, 0.55) + t * 0.5, Math.sin(a)).normalize(), path = limb(r, b.p, dir, L, Math.min(b.r * 0.5, 0.014 + L * 0.014), 3, V(0, 0.45, 0), 0.01);
    m.tube(path, 4, 'pineBark', () => [0.7, 0.66, 0.62], () => 0.16);
    const k = Math.max(3, Math.round(L * lerp(5, 4.4, low))); for (let j = 0; j < k; j++) { const u = lerp(low ? 0.2 : 0.42, 1, (j + r()) / k), o = on(path, u), d = o.d.clone().add(V(r.gauss() * 0.6, r.range(-0.1, 0.75), r.gauss() * 0.6)).normalize(), l = r.range(0.6, 1.35) * lerp(0.75 + H * 0.028, 0.5 + H * 0.07, low), out = o.p.clone().sub(c0), nr = out.clone().multiplyScalar(0.22).add(V(0, 1.1, 0)).normalize(), s = clamp(0.5 + out.length() / (H * 0.17) * 0.35 + out.y / H * 0.9, 0.55, 1.15) * r.range(0.78, 1.15); m.card(r.pick(['pineA', 'pineB', 'pineC']), o.p, d, l, l, r() * 3.14, nr, [s, s, s * 0.96]); }
  }
  return { geometry: m.geometry(), H: H * 1.05, r0, name: 'pine' };
}
/** shell-shattered trunk */
function snag(seed, H) {
  const r = rng(seed), m = new Mesh3(), r0 = 0.15, tr = trunk(r, H, r0, 5, H * 0.05, r0 * 0.72), top = tr.at(-1), dark = (p) => { const k = clamp(p.y / H); return [lerp(0.62, 0.8, k), lerp(0.56, 0.72, k), lerp(0.5, 0.62, k)]; };
  m.tube(tr, 8, 'birchBark', dark); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.28, p = top.p.clone().add(V(Math.cos(a) * r0 * 0.55, -0.05, Math.sin(a) * r0 * 0.55)); m.tube(limb(r, p, V(Math.cos(a) * 0.16, 1, Math.sin(a) * 0.16).normalize(), r.range(0.12, 0.75), 0.035, 2, V(0, 0, 0), 0.002), 3, 'pineBark', () => [1.55, 1.42, 1.16]); }
  for (let i = 0; i < 4; i++) { const b = on(tr, r.range(0.45, 0.95)), a = r() * 6.28; m.tube(limb(r, b.p, V(Math.cos(a), r.range(0.2, 1), Math.sin(a)).normalize(), r.range(0.3, 1.4), 0.035, 3, V(0, -0.3, 0), 0.008), 4, 'birchBark', () => [0.42, 0.36, 0.32]); }
  return { geometry: m.geometry(), H, r0, name: 'snag' };
}
function shrub(seed, H) {
  const r = rng(seed), m = new Mesh3(), n = 11; for (let i = 0; i < n; i++) { const a = i / n * 6.28 + r.gauss() * 0.3, sp = r.range(0.25, 0.9), path = limb(r, V(Math.cos(a) * 0.12, -0.1, Math.sin(a) * 0.12), V(Math.cos(a) * sp, 1, Math.sin(a) * sp).normalize(), H * r.range(0.55, 0.9), 0.016, 3, V(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3), 0.005);
    m.tube(path, 3, 'birchBark', () => [0.34, 0.3, 0.27], (p) => clamp(p.y / H * 0.24, 0, 0.24)); for (let j = 0; j < 4; j++) { const o = on(path, 0.25 + j * 0.24), d = o.d.clone().add(V(r.gauss() * 0.35, 0.1, r.gauss() * 0.35)).normalize(), l = H * r.range(0.4, 0.6), s = r.range(0.75, 1.1); m.card('shrub', o.p, d, l, l, r() * 3.14, V(o.p.x * 0.5, 1, o.p.z * 0.5).normalize(), [s, s, s]); } }
  return { geometry: m.geometry(), H: H * 1.2, r0: 0, name: 'shrub' };
}
/** Order matters: placement in vegetation.js picks species by index. */
export const buildTrees = () => [birch(3, 16.5, 0.22), birch(14, 13, 0.62), birch(25, 18.5, 0.06), pine(8, 19, 0.58), pine(19, 22.5, 0.62), pine(31, 16.5, 0.45, 1.3), youngPine(42, 6.5), birch(57, 8, 0.7), snag(5, 3.1), snag(6, 5.4), shrub(7, 1.7), shrub(12, 2.5), pine(77, 20.5, 0.52, 1.12)];
