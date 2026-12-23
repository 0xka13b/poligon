// Thin overlays for muzzle devices: curved engraving, heat tint, carbon. All share a few textures; geometry sits 0.03 mm off the metal.
import * as THREE from 'three';
import * as K from '../kit.js';
const s = 1e-3, std = (o) => new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...o });
const decal = (g, m, order = 1) => { const o = new THREE.Mesh(g, m); o.userData.decal = true; o.renderOrder = order; o.receiveShadow = true; return o; };
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** kit.marking() bent round a cylinder of radius r (metres) about Z. ang: 0 right, 90 top, 180 left. Reads along the bore. */
export function wrap(text, r, z, ang, { h = 0.003, opacity = 0.7, color } = {}) {
  const m = K.marking(text, { h, opacity, ...(color ? { color } : {}) }), { width: w, height: H } = m.geometry.parameters, dir = Math.abs(ang) > 90 ? -1 : 1, g = new THREE.PlaneGeometry(w, H, 1, 10), P = g.attributes.position, N = g.attributes.normal, a0 = ang * Math.PI / 180;
  for (let i = 0; i < P.count; i++) { const a = a0 + dir * P.getY(i) / r, x = Math.cos(a), y = Math.sin(a); P.setXYZ(i, x * (r + 3e-5), y * (r + 3e-5), z - dir * P.getX(i)); N.setXYZ(i, x, y, 0); }
  m.geometry.dispose(); m.geometry = g; m.renderOrder = 2; m.receiveShadow = true; return m;
}

let heatMap = null, heatMat = null;
/** oxide colours of steel that has been shot hot: strongest at the first profile point, fading along [[z, r], ...] (mm) */
export function temper(profile, amount = 0.6) {
  heatMap ??= canvas(256, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); [[0, 'rgba(62,68,80,.72)'], [0.16, 'rgba(66,63,80,.72)'], [0.3, 'rgba(84,62,66,.62)'], [0.46, 'rgba(112,84,58,.5)'], [0.68, 'rgba(124,106,74,.28)'], [1, 'rgba(142,120,84,0)']].forEach(([k, c]) => g.addColorStop(k, c)); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 240; i++) { const u = rnd() * w, v = rnd() * h, r = 6 + rnd() * 26, q = x.createRadialGradient(u, v, 0, u, v, r), a = 0.05 + rnd() * 0.12; q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; for (const o of [-w, 0, w]) { x.setTransform(1, 0, 0, 1, o, 0); x.fillRect(u - r, v - r, 2 * r, 2 * r); } x.setTransform(1, 0, 0, 1, 0, 0); }
  });
  heatMat ??= std({ map: heatMap, metalness: 0.9, roughness: 0.34, vertexColors: true }); // strength in the vertex alpha, so that several bands share a draw call
  const P = profile, l = [0]; for (let i = 1; i < P.length; i++) l.push(l[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const n = 40, pos = [], nor = [], uv = [], col = [], idx = []; P.forEach(([z, r], i) => { for (let j = 0; j <= n; j++) { const a = j / n * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); pos.push(x * (r + 0.03) * s, y * (r + 0.03) * s, z * s); nor.push(x, y, 0); uv.push(j / n, 1 - l[i] / l.at(-1)); col.push(1, 1, 1, amount); } });
  const back = P[1][0] < P[0][0]; for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; back ? idx.push(a, b, b + 1, a, b + 1, a + 1) : idx.push(a, b + 1, b, a, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); return decal(g, heatMat);
}
/** all temper bands of a device in one mesh */
export function joinBands(group) {
  const list = group.children.filter((o) => o.isMesh && o.material === heatMat); if (list.length < 2) return; const g = new THREE.BufferGeometry(), idx = []; let base = 0; for (const o of list) { for (const i of o.geometry.index.array) idx.push(i + base); base += o.geometry.attributes.position.count; }
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(list.flatMap((o) => Array.from(o.geometry.attributes[k].array)), n)); g.setIndex(idx); group.remove(...list); group.add(decal(g, heatMat));
}

let sootMat = null;
/** carbon fan on a front face: annulus r1..r0 (mm) at z, facing the muzzle */
export function soot(r1, r0, z, amount = 1, squash = 1) {
  sootMat ??= std({ metalness: 0, roughness: 0.95, color: '#0d0c0b', map: null, alphaMap: null, vertexColors: true });
  const n = 48, m = 6, pos = [], nor = [], col = [], idx = []; for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const q = i / m, a = j / n * Math.PI * 2, r = (r0 + (r1 - r0) * q) * s, ray = 0.75 + 0.25 * Math.sin(a * 7 + 1) * Math.sin(a * 3 + 2); pos.push(Math.cos(a) * r, Math.sin(a) * r * squash, z * s); nor.push(0, 0, -1); col.push(1, 1, 1, amount * 0.92 * ray * (1 - q) ** 1.3); }
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; idx.push(a, b + 1, b, a, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); return decal(g, sootMat);
}
