// Shared toolkit of steel.js and popups.js: merged static props, sandbags, paint that records hits, chains, paint flakes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, clamp } from '../core/math.js';
import { worldMat } from '../world/textures.js';

const V = THREE.Vector3, M4 = THREE.Matrix4, Q0 = new THREE.Quaternion(), UP = new V(0, 1, 0);
export const mat4 = (p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => new M4().compose(new V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new V(...(Array.isArray(s) ? s : [s, s, s])));

/** Re-project UVs in metres by dominant normal, so shared world textures keep one density on every prop. */
export function metricUV(g) {
  if (g.index) g = g.toNonIndexed(); if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); const a = x > y && x > z ? [p.getZ(i), p.getY(i)] : y > z ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)]; uv[i * 2] = a[0]; uv[i * 2 + 1] = a[1]; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g;
}
/** Collects primitives per material and bakes them into one shootable mesh per material. */
export class Batch {
  constructor(r = rng(7)) { this.sets = new Map(); this.r = r; this.base = new M4(); }
  at(x, y, z, yaw = 0) { this.base.compose(new V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new V(1, 1, 1)); return this; }
  add(mat, g, m = null) { g = metricUV(g); if (m) g.applyMatrix4(m); g.applyMatrix4(this.base); if (!this.sets.has(mat)) this.sets.set(mat, []); this.sets.get(mat).push(g); return this; }
  box(mat, size, pos, rot) { return this.add(mat, new THREE.BoxGeometry(...size), mat4(pos, rot)); }
  /** square or round section between two points */
  bar(mat, a, b, w = 0.05, round = false, h = w) { const A = new V(...a), B = new V(...b), d = B.clone().sub(A), L = d.length(), g = round ? new THREE.CylinderGeometry(w / 2, w / 2, L, 14) : new THREE.BoxGeometry(w, L, h); return this.add(mat, g, new M4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), new V(1, 1, 1))); }
  /** lumpy fillet bead between two points: what makes a joint read as welded */
  weld(a, b, w = 0.007) { const A = new V(...a), B = new V(...b), d = B.clone().sub(A), L = d.length(), n = Math.max(5, Math.round(L / 0.006)), g = new THREE.CylinderGeometry(w, w, L, 6, n), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const row = Math.floor(i / 7), k = 0.72 + 0.3 * Math.abs(Math.sin(row * 1.7)) + 0.12 * Math.sin(row * 5.1); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return this.add('metalBare', g, new M4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), new V(1, 1, 1))); }
  weldBox(c, w, h) { const [x, y, z] = c, a = w / 2, b = h / 2; return this.weld([x - a, y, z - b], [x + a, y, z - b]).weld([x - a, y, z + b], [x + a, y, z + b]).weld([x - a, y, z - b], [x - a, y, z + b]).weld([x + a, y, z - b], [x + a, y, z + b]); }
  bolt(pos, rot = [Math.PI / 2, 0, 0], r = 0.011) { return this.add('metalBare', new THREE.CylinderGeometry(r, r, r * 1.2, 6), mat4(pos, rot)).add('metalBare', new THREE.CylinderGeometry(r * 1.55, r * 1.55, r * 0.3, 14), mat4(pos, rot)); }
  build(ctx, parent, meta = {}) {
    const out = []; for (const [k, gs] of this.sets) { const g = mergeGeometries(gs), mesh = new THREE.Mesh(g, typeof k === 'string' ? worldMat(k) : k); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'stand:' + (k.name || k); parent.add(mesh);
      const m = meta[k] ?? (/ply|plank/.test(k.name || k) ? { surface: 'wood', thickness: 0.018 } : /dirt|mud|grass/.test(k.name || k) ? { surface: 'dirt' } : { surface: 'metal', thickness: 0.006 }); ctx.world.addShootable(mesh, m); out.push(mesh); } return out;
  }
}

/** One filled bag, 0.54 x 0.13 x 0.3 m: pillow with a stitched mouth, sagging on whatever is below it. */
function bagGeometry(seed) {
  const r = rng(seed), g = new THREE.SphereGeometry(1, 34, 26), p = g.attributes.position, f = [r() * 6, r() * 6, r() * 6];
  for (let i = 0; i < p.count; i++) {
    let x = p.getY(i), y = p.getX(i), z = -p.getZ(i); const se = (v, e) => Math.sign(v) * Math.abs(v) ** e; x = se(x, 0.62); y = se(y, 0.72); z = se(z, 0.6);
    const end = Math.abs(x), pinch = 1 - 0.32 * end ** 7; let X = x * 0.27, Y = y * 0.068 * pinch, Z = z * 0.15 * pinch;
    Y += 0.007 * Math.sin(X * 17 + f[0]) * Math.cos(Z * 21 + f[1]) + 0.004 * Math.sin(X * 43 + Z * 31 + f[2]); Z += 0.008 * Math.sin(X * 14 + f[1]); if (Y < -0.045) Y = -0.045 + (Y + 0.045) * 0.3;
    Y += 0.0055 * Math.sin(Z * 92 + f[0]) * end ** 4 + 0.0028 * Math.sin(Z * 55 + X * 24 + f[1]) * (1 - y * y); Z -= 0.006 * Math.sign(z) * Math.exp(-((y * 4) ** 2)) * -1; // gathers at the ends, side seam
    if (x > 0.93) { Z *= 1.12; Y = Y * 0.35 - 0.012; X += 0.02; }
    p.setXYZ(i, X, Y, Z);
  }
  g.computeVertexNormals(); return metricUV(g);
}
let bagGeos;
export class Sandbags {
  constructor(seed = 3) { this.r = rng(seed); this.m = [[], []]; }
  put(x, y, z, yaw = 0, pitch = 0, roll = 0) { const r = this.r; this.m[r.int(0, 1)].push(mat4([x, y + 0.045, z], [pitch + r.range(-0.05, 0.05), yaw + r.range(-0.14, 0.14) + (r() < 0.5 ? Math.PI : 0), roll + r.range(-0.05, 0.05)], [r.range(0.92, 1.06), r.range(0.88, 1.15), r.range(0.93, 1.07)])); return this; }
  /** running-bond wall along local X centred at x,z */
  wall(x, y, z, yaw, n, rows, ground = null) { const c = Math.cos(yaw), s = Math.sin(yaw); for (let j = 0; j < rows; j++) for (let i = 0; i < n - (j % 2); i++) { const u = (i - (n - 1 - (j % 2)) / 2) * 0.5, px = x + u * c, pz = z - u * s; this.put(px, (ground ? ground(px, pz) : y) + j * 0.105, pz, yaw); } return this; }
  build(ctx, parent) { bagGeos ??= [bagGeometry(11), bagGeometry(29)]; this.m.forEach((l, k) => { if (!l.length) return; const im = new THREE.InstancedMesh(bagGeos[k], worldMat('sandbag'), l.length), c = new THREE.Color(), r = this.r; l.forEach((m, i) => { im.setMatrixAt(i, m); const v = r.range(0.72, 1.05); im.setColorAt(i, c.setRGB(v, v * r.range(0.96, 1.01), v * r.range(0.9, 1))); }); im.castShadow = im.receiveShadow = true; im.name = 'sandbags'; im.computeBoundingSphere(); parent.add(im); ctx.world.addShootable(im, { surface: 'sandbag' }); }); }
}

// ---------------------------------------------------------------- paint
let noiseTile; function noise() { if (noiseTile) return noiseTile; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), d = x.createImageData(256, 256), r = rng(5); for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); const b = document.createElement('canvas'); b.width = b.height = 256; const y = b.getContext('2d'); for (const [s, a] of [[1, 0.5], [3, 0.45], [9, 0.4]]) { y.globalAlpha = a; y.imageSmoothingEnabled = true; y.drawImage(c, 0, 0, 256 / s, 256 / s, 0, 0, 256, 256); } return (noiseTile = b); }
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };
export const spotSize = (e) => 0.0016 * Math.cbrt(Math.max(1, e));   // radius of the bared spot, m
function blob(x, cx, cy, r, rnd, j = 0.35, n = 13) { x.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.283, q = r * (1 - j / 2 + j * rnd()); x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); }

/**
 * Painted AR500 plate. Geometry lies in XY, front +Z; one atlas canvas holds [front | back | edge strip].
 * Surface canvas: R = height (bump), G = roughness, B = metalness.
 */
export class Plate {
  constructor({ shape, thick = 0.0095, color = '#d8d4c8', back = null, ppm = 720, seed = 1, wear = 1, art = null }) {
    this.color = color; this.back = back; this.seed = seed; this.wear = wear; this.art = art; this.hits = 0;
    const b = Math.min(0.0012, thick / 5), g0 = new THREE.ExtrudeGeometry(shape, { depth: thick - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 22 }); g0.translate(0, 0, b - thick / 2);
    g0.computeBoundingBox(); const bb = this.bb = g0.boundingBox, w = this.w = bb.max.x - bb.min.x, h = this.h = bb.max.y - bb.min.y; ppm = Math.min(ppm, 620 / Math.max(w, h)); this.ppm = ppm;
    const W = this.W = Math.ceil(w * ppm), H = this.H = Math.ceil(h * ppm), k = this.k = back ? 1 : 0.4, B = this.B = Math.ceil(W * k), E = 10, TW = W + B + E, p = g0.attributes.position, n = g0.attributes.normal, uv = g0.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = (p.getX(i) - bb.min.x) * ppm, y = (p.getY(i) - bb.min.y) * ppm, nz = n.getZ(i); if (nz > 0.5) uv.setXY(i, clamp(x, 1, W - 1) / TW, y / H); else if (nz < -0.5) uv.setXY(i, (W + clamp(x * k, 1, B - 1)) / TW, y / H); else uv.setXY(i, (W + B + 5) / TW, y / H); }
    this.shape = shape; this.pts = shape.getPoints(24); this.c = cv(TW, H); this.s = cv(TW, H); this.TW = TW;
    this.map = new THREE.CanvasTexture(this.c.canvas); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8; this.srf = new THREE.CanvasTexture(this.s.canvas); this.srf.anisotropy = 4;
    this.material = new THREE.MeshStandardMaterial({ map: this.map, roughnessMap: this.srf, metalnessMap: this.srf, bumpMap: this.srf, bumpScale: 1.6, roughness: 1, metalness: 1 }); this.material.name = 'plate';
    this.mesh = new THREE.Mesh(g0, this.material); this.mesh.castShadow = this.mesh.receiveShadow = true; this.repaint();
  }
  px(x) { return (x - this.bb.min.x) * this.ppm; } py(y) { return (this.bb.max.y - y) * this.ppm; }
  face(ox, sx, color, r, old) {
    const { c, s, W, H, ppm } = this, w = W * sx; for (const q of [c, s]) { q.save(); q.beginPath(); q.rect(ox, 0, w, H); q.clip(); q.translate(ox, 0); q.scale(sx, 1); }
    c.fillStyle = color; c.fillRect(0, 0, W, H); s.fillStyle = 'rgb(150,150,0)'; s.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'multiply'; c.globalAlpha = 0.2; c.drawImage(noise(), 0, 0, W * 1.4, H * 1.4); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    // craters and lead of earlier strings showing through the fresh coat
    for (let i = 0; i < old; i++) { const x = W / 2 + r.gauss() * W * 0.2, y = H / 2 + r.gauss() * H * 0.2, q = r.range(0.006, 0.013) * ppm; c.globalAlpha = r.range(0.05, 0.17); c.fillStyle = '#4a4a48'; blob(c, x, y, q * 1.8, r, 0.6); c.fill(); c.globalAlpha = 1; s.fillStyle = 'rgba(118,170,0,0.8)'; blob(s, x, y, q, r); s.fill(); }
    // brush/roller drips, dirt thrown up from the ground
    for (let i = 0; i < 4 * this.wear; i++) { const x = r() * W; c.fillStyle = 'rgba(92,62,38,0.16)'; c.fillRect(x, r() * H * 0.5, 1 + r() * 2, H * r.range(0.1, 0.45)); }
    const gr = c.createLinearGradient(0, H * 0.45, 0, H); gr.addColorStop(0, 'rgba(84,68,46,0)'); gr.addColorStop(1, 'rgba(84,68,46,0.34)'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 46 * this.wear; i++) { c.fillStyle = `rgba(74,58,38,${r.range(0.15, 0.55)})`; const q = r.range(0.4, 2.2); c.beginPath(); c.ellipse(r() * W, H - r() * r() * H * 0.7, q, q * r.range(0.8, 1.8), 0, 0, 7); c.fill(); }
    // chipped edge: steel, then rust creeping under the paint
    const P = this.pts; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = a.distanceTo(b); for (let d = 0; d < L; d += 0.007) { if (r() > 0.42 * this.wear) continue; const t = d / L, x = this.px(a.x + (b.x - a.x) * t), y = this.py(a.y + (b.y - a.y) * t), q = r.range(0.0012, 0.0055) * ppm; c.fillStyle = r() < 0.6 ? 'rgba(96,56,32,0.85)' : 'rgba(92,92,92,0.9)'; blob(c, x, y, q, r, 0.8, 9); c.fill(); s.fillStyle = 'rgba(100,170,90,0.9)'; blob(s, x, y, q, r, 0.8, 9); s.fill(); } }
    this.art?.(c, s, this, r); c.restore(); s.restore();
  }
  repaint() {
    const r = this.rnd = rng(this.seed * 977 + 13); this.hits = 0; this.face(0, 1, this.color, r, 7 * this.wear); this.face(this.W, this.k, this.back || '#55483c', r, this.back ? 6 : 2);
    this.c.fillStyle = '#4d4038'; this.c.fillRect(this.W + this.B, 0, 10, this.H); this.s.fillStyle = 'rgb(128,150,120)'; this.s.fillRect(this.W + this.B, 0, 10, this.H); this.map.needsUpdate = this.srf.needsUpdate = true;
  }
  /** lead splash: bared spot, dark collar, radial streaks, grey haze */
  splash(lx, ly, front, energy, holed = false) {
    const { c, s, W, H, ppm } = this, r = Math.random, sx = front ? 1 : this.k, R = Math.max(spotSize(energy) * ppm, 1.1), x = this.px(lx), y = this.py(ly); this.hits++;
    for (const q of [c, s]) { q.save(); q.beginPath(); q.rect(front ? 0 : W, 0, W * sx, H); q.clip(); q.translate(front ? 0 : W, 0); q.scale(sx, 1); }
    const h = c.createRadialGradient(x, y, R * 0.7, x, y, R * 4); h.addColorStop(0, 'rgba(72,73,76,0.6)'); h.addColorStop(0.18, 'rgba(84,85,88,0.36)'); h.addColorStop(0.45, 'rgba(98,99,101,0.14)'); h.addColorStop(1, 'rgba(110,110,112,0)'); c.fillStyle = h; c.fillRect(x - R * 4, y - R * 4, R * 8, R * 8);
    // radial lead spray: many hair-thin smears fading outwards, uneven lobes instead of an even star
    const n = R < 3 ? 12 : 84, lobe = r() * 6.283; c.lineCap = 'round'; for (let i = 0; i < n; i++) { const a = r() * 6.283, L = R * (1.25 + r() ** 3 * 2.6 * (0.65 + 0.35 * Math.cos(3 * a + lobe)) + r() * 0.6), ca = Math.cos(a), sa = Math.sin(a), v = 70 + r() * 62 | 0, g = c.createLinearGradient(x + ca * R * 0.8, y + sa * R * 0.8, x + ca * L, y + sa * L); g.addColorStop(0, `rgba(${v},${v + 1},${v + 4},${0.3 + r() * 0.4})`); g.addColorStop(1, `rgba(${v},${v},${v + 3},0)`); c.strokeStyle = g; c.lineWidth = Math.max(0.5, R * (0.025 + r() * 0.075)); c.beginPath(); c.moveTo(x + ca * R * 0.8, y + sa * R * 0.8); c.lineTo(x + ca * L, y + sa * L); c.stroke(); }
    // paint flaked off round the spot
    for (let i = 0; i < n / 7; i++) { const a = r() * 6.283, d = R * (0.95 + r() * r() * 1.1), q = R * (0.05 + r() * 0.13), v = 88 + r() * 40 | 0; c.fillStyle = `rgb(${v},${v},${v + 2})`; blob(c, x + Math.cos(a) * d, y + Math.sin(a) * d, q, r, 0.9, 7); c.fill(); }
    c.fillStyle = 'rgba(66,67,70,0.85)'; blob(c, x, y, R * 1.08, r, 0.42, 23); c.fill(); s.fillStyle = 'rgb(126,125,90)'; blob(s, x, y, R * 1.08, r, 0.4, 23); s.fill();
    const g = c.createRadialGradient(x - R * 0.15, y - R * 0.2, 0, x, y, R); g.addColorStop(0, '#d3d5d7'); g.addColorStop(0.5, '#b2b4b6'); g.addColorStop(1, '#85878a'); c.fillStyle = g; blob(c, x, y, R * 0.93, r, 0.3, 23); c.fill(); s.fillStyle = 'rgb(112,96,135)'; blob(s, x, y, R * 0.9, r, 0.3, 19); s.fill();
    for (let i = 0; i < 9; i++) { const a = r() * 6.283; c.strokeStyle = `rgba(${r() < 0.5 ? '235,236,238' : '90,91,94'},0.35)`; c.lineWidth = Math.max(0.4, R * 0.05); c.beginPath(); c.moveTo(x + Math.cos(a) * R * 0.15, y + Math.sin(a) * R * 0.15); c.lineTo(x + Math.cos(a) * R * 0.85, y + Math.sin(a) * R * 0.85); c.stroke(); }
    if (holed) { c.fillStyle = '#0c0b0a'; blob(c, x, y, R * 0.42, r, 0.2, 15); c.fill(); s.fillStyle = 'rgb(0,230,0)'; blob(s, x, y, R * 0.42, r, 0.2, 15); s.fill(); }
    c.restore(); s.restore(); this.map.needsUpdate = this.srf.needsUpdate = true;
  }
}
export const disc = (r) => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2); return s; };
export const poly = (pts) => new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));

// ---------------------------------------------------------------- chains
/** All chain runs of one area in one draw call. set(i, top, bottom) stretches run i between two world points. */
export class Chains {
  constructor(parent, count, len) {
    const gs = [], pitch = 0.036, n = Math.round(len / pitch), torus = new THREE.TorusGeometry(0.0105, 0.0034, 7, 16); torus.scale(1, 1.95, 1);
    for (let i = 0; i < n; i++) gs.push(torus.clone().applyMatrix4(mat4([0, -(i + 0.5) * len / n, 0], [0, (i % 2) * Math.PI / 2 + 0.12, 0]))); this.len = len;
    this.im = new THREE.InstancedMesh(metricUV(mergeGeometries(gs)), worldMat('metalBare'), count); this.im.castShadow = true; this.im.frustumCulled = false; this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(this.im); this.d = new V(); this.q = new THREE.Quaternion(); this.m = new M4(); this.sc = new V(1, 1, 1); this.dn = new V(0, -1, 0);
  }
  set(i, a, b) { this.d.subVectors(b, a); const L = this.d.length(); this.q.setFromUnitVectors(this.dn, this.d.multiplyScalar(1 / L)); this.sc.y = L / this.len; this.im.setMatrixAt(i, this.m.compose(a, this.q, this.sc)); this.im.instanceMatrix.needsUpdate = true; }
}

// ---------------------------------------------------------------- flakes
/** Pooled paint/plastic chips. */
export function createFlakes(ctx, T, parent, N = 260) {
  const g = new THREE.CircleGeometry(1, 5), im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide }), N), P = new Float32Array(N * 3), W = new Float32Array(N * 3), life = new Float32Array(N), size = new Float32Array(N), spin = new Float32Array(N * 3), floor = new Float32Array(N); let head = 0, live = 0;
  const m = new M4(), e = new THREE.Euler(), q = new THREE.Quaternion(), p = new V(), s = new V(), col = new THREE.Color(), zero = new M4().makeScale(0, 0, 0), t = new V();
  im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < N; i++) { im.setMatrixAt(i, zero); im.setColorAt(i, col.set('#fff')); } im.count = N; im.visible = false; parent.add(im); T.warm?.push(im);
  T.onUpdate((dt) => { if (!live || !dt) return; live = 0; const drag = Math.exp(-3.2 * dt); for (let i = 0; i < N; i++) { if (life[i] <= 0) continue; life[i] -= dt; const j = i * 3; if (life[i] <= 0) { im.setMatrixAt(i, zero); live++; continue; } live++;
    if (P[j + 1] > floor[i]) { W[j] *= drag; W[j + 1] = W[j + 1] * drag - 9.8 * dt; W[j + 2] *= drag; for (let k = 0; k < 3; k++) P[j + k] += W[j + k] * dt; e.set(spin[j] * life[i], spin[j + 1] * life[i], spin[j + 2]); } else { P[j + 1] = floor[i]; e.set(-Math.PI / 2, 0, spin[j]); }
    im.setMatrixAt(i, m.compose(p.set(P[j], P[j + 1], P[j + 2]), q.setFromEuler(e), s.setScalar(size[i] * Math.min(1, life[i] * 3)))); } im.instanceMatrix.needsUpdate = true; im.visible = live > 0; });
  return { burst(hit, color, n = 12, scale = 1) { const N_ = hit.normal, far = clamp((hit.travel ?? hit.distance ?? 10) / 60, 1, 3); for (let c = 0; c < n; c++) { const i = head; head = (head + 1) % N; const j = i * 3, v = 1.5 + Math.random() * 5.5; t.set(Math.random() - 0.5, Math.random() - 0.42, Math.random() - 0.5).normalize().addScaledVector(N_, 0.35).multiplyScalar(v); P[j] = hit.point.x + N_.x * 0.01; P[j + 1] = hit.point.y; P[j + 2] = hit.point.z + N_.z * 0.01; W[j] = t.x; W[j + 1] = t.y; W[j + 2] = t.z; for (let k = 0; k < 3; k++) spin[j + k] = (Math.random() - 0.5) * 34; life[i] = 1.6 + Math.random() * 2.4; size[i] = (0.0022 + Math.random() ** 2 * 0.0075) * scale * far; floor[i] = ctx.world.groundHeight(P[j], P[j + 2]) + 0.012; im.setColorAt(i, col.set(Math.random() < 0.78 ? color : '#5c5d60')); } im.instanceColor.needsUpdate = true; live = 1; im.visible = true; } };
}
/** momentum of the projectile along `axis` (N*s); splash off hard steel adds about a third */
export const impulse = (hit) => (hit.stats?.ammo?.mass ?? hit.mass ?? 0.004) * (hit.velocity || 400) * (hit.penetrated ? 0.45 : 1.3);
