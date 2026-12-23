// Shared hardware of the optics: rail clamps, knurled rings, turrets, engraved dials, tubes. Local frame: y=0 rail top, -Z forward, +Y up.
import * as THREE from 'three';
import * as K from '../kit.js';
export const UP = [-90, 0, 0], RIGHT = [0, 90, 0], LEFT = [0, -90, 0]; // rotations that send authored +Z to +Y / +X / -X

/** Toothed ring along Z: square-cut teeth of `depth`. hole: inner radius or 0. */
export function gear(r, n, depth, z0, z1, { hole = 0, duty = 0.55, bevel = 0.00025 } = {}) {
  if (depth <= 0.0007 || n >= 30) bevel = 0; // fine knurling: the chamfers are smaller than a pixel
  const pts = [], st = Math.PI * 2 / n; for (let i = 0; i < n; i++) { const a = i * st, w = st * duty / 2, v = st * 0.07; for (const [d, q] of [[-w - v, r - depth], [-w, r], [w, r], [w + v, r - depth]]) pts.push([Math.cos(a + d) * q, Math.sin(a + d) * q]); }
  return K.front(pts, z0, z1, { bevel, seg: 36, holes: hole ? [{ c: [0, 0], r: hole }] : [], crease: 28 });
}
/** Coin-slotted screw or cap facing +Z at z0..z1. */
export function slotCap(r, z0, z1, { slot = 0.0016, depth = 0.0008, seg = 32 } = {}) {
  return K.merge([K.cyl(r, z0, z1 - depth, { ch: 0.0001, seg }), ...[-1, 1].map((s) => { const c = K.shape(half(r, slot / 2, s)); return K.front(c, z1 - depth - 0.0001, z1, { bevel: 0.0002, seg: 16 }); })]);
}
const half = (r, g, s) => { const a0 = Math.asin(Math.min(0.95, g / r)), P = []; for (let i = 0; i <= 14; i++) { const a = a0 + (Math.PI - 2 * a0) * i / 14; P.push([Math.cos(a) * r, Math.sin(a) * r * s]); } return s > 0 ? P : P.reverse(); };
/** Torx/hex socket screw facing +Z. */
export const boltHead = (r, z0, z1) => K.merge([K.front(K.ngon(r, r < 0.0033 ? 16 : 22), z0, z1, { bevel: 0.0003, holes: [K.ngon(r * 0.55, 6)] }), K.cyl(r * 0.8, z0, z0 + (z1 - z0) * 0.3, { ch: 0, seg: 16 })]);
/** Rail grabber cross-section, extruded z0..z1: sits on the rail at y=0, jaws reach under the dovetail. */
export function clamp(z0, z1, { w = 0.0165, top = 0.006, drop = 0.0078, bevel = 0.0006 } = {}) {
  const inner = [[0.01085, 0.0001], [0.01085, -0.0033], [0.0084, -0.0058]], R = [[w, top, 0.0012], [w, -drop * 0.62, 0.001], [w - 0.0028, -drop, 0.0006], [0.0092, -drop + 0.0004, 0.0003], ...inner.slice().reverse()];
  return K.front([...R, ...R.slice().reverse().map(([x, y, r]) => [-x, y, r])], z0, z1, { bevel });
}
/** Throw lever lying along the rail on one side. x: outer face of the clamp. */
export function qdLever(x, y, z, len, side = -1) {
  const out = side > 0 ? RIGHT : LEFT, body = K.side([[z - 0.0065, y - 0.0052, 0.003], [z + len * 0.45, y - 0.0046, 0.004], [z + len, y - 0.0036, 0.002], [z + len, y + 0.0030, 0.002], [z + len * 0.45, y + 0.0036, 0.004], [z - 0.0065, y + 0.0052, 0.003]], 0.0042, { bevel: 0.0008, x: x + side * 0.0024 });
  return { lever: K.merge([body, ...K.ribs(5, 0.0021, (d) => K.box(0.0012, 0.0052, 0.0009, { p: [x + side * 0.0047, y - 0.0002, z + len - 0.0075 + d], bevel: 0.0002 }))]), pin: K.xf(slotCap(0.0043, 0, 0.0018), { r: out, p: [x + side * 0.0040, y, z] }) };
}
/** Cross-bolt nut (big slotted knob) on a side. */
export const crossNut = (x, y, z, side = 1, r = 0.0062) => K.xf(K.merge([gear(r, 18, 0.0007, 0, 0.0048), slotCap(r * 0.82, 0.0046, 0.0066)]), { r: side > 0 ? RIGHT : LEFT, p: [x, y, z] });

/** Engraved scale wrapped round a cylinder about +Z. draw(ctx2d, W, H, pxPerRad) paints in white on transparent. Returns a decal mesh. */
export function dial(r, h, z, draw, { W = 2048, color = '#d9d6cb', rough = 0.6 } = {}) {
  const H = Math.max(32, Math.round(W * h / (2 * Math.PI * r))), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = x.strokeStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; draw(x, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
  const g = new THREE.CylinderGeometry(r + 0.00006, r + 0.00006, h, 64, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, z); g.addEventListener('dispose', () => t.dispose()); // the gun frees geometries only
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: rough, metalness: 0, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.userData.decal = true; m.userData.mark = m.material; m.renderOrder = 1; return m;
}
export const FONT = (px, w = 700) => `${w} ${px}px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif`;
/** Tick ring with numbers: n marks per turn, a number every `every`. */
export const scale = (n, every, label, { tick = 0.34, long = 0.52, size = 0.44, tw = 0.0016 } = {}) => (x, W, H) => {
  const w = Math.max(2, W * tw); for (let i = 0; i < n; i++) { const px = (i + 0.5) / n * W, big = i % every === 0; x.fillRect(px - w / 2, H * (1 - (big ? long : tick)), w * (big ? 1.4 : 1), H); if (big) { x.font = FONT(H * size); x.fillText(label(i / every), px, H * (1 - long) * 0.52); } }
};
/** Flat text decal facing +Z before `t` is applied. */
export const text = (part, s, t, o) => { const m = K.marking(s, o); m.renderOrder = 1; part.mesh(m, t); return m; };

/** Tall tactical turret about local +Z, returned as { geo: [[geometry, matKey]], dial }. */
export function turret(r, h, { teeth = 44, marks = 100, every = 10, label = (i) => i, skirt = 0.0052 } = {}) {
  const g = dull(K.lathe([[0, 0], [0, r * 1.05], [0.0008, r * 1.08], [skirt, r * 1.08], [skirt + 0.0009, r * 1.0], [skirt + 0.0016, r * 0.93], [h - 0.0035, r * 0.93], [h - 0.0012, r * 0.90], [h, r * 0.82], [h, r * 0.42], [h - 0.0006, r * 0.38], [h - 0.0006, 0]], { seg: 56 }), 0.5);
  const grip = gear(r, teeth, 0.0009, skirt + 0.0020, h - 0.0036, { hole: r * 0.8 });
  return { body: K.merge([g, grip]), cap: K.xf(slotCap(r * 0.34, 0, 0.0009), { p: [0, 0, h - 0.0008] }), dial: () => dial(r * 1.08, skirt - 0.0012, skirt / 2 + 0.0004, scale(marks, every, label)) };
}
/** The kit marks every thin triangle as an edge; on small round parts that is all of them. Scale the wear mask down. */
export const dull = (g, k = 0.4) => { const w = g.attributes.wear.array; for (let i = 0; i < w.length; i++) w[i] *= k; return g; };
/** Domed screw-on turret cap about local +Z. */
export const capped = (r, h) => K.merge([dull(K.lathe([[0, 0], [0, r * 1.08], [0.0012, r * 1.08], [0.0016, r * 0.97], [h * 0.62, r * 0.97], [h * 0.9, r * 0.90], [h, r * 0.74], [h, 0]], { seg: 48 }), 0.3), gear(r, 30, 0.0006, h * 0.22, h * 0.60, { hole: r * 0.8 })]);

/** Split 30/34 mm ring round the tube at height y: lower half + cap with four screws. */
export function ring(rt, y, z0, z1, { foot = 0.013, base = 0.006 } = {}) {
  const ro = rt + 0.0034, ear = ro + 0.0052, zc = (z0 + z1) / 2, L = z1 - z0, arc = (a0, a1, r, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [Math.cos(a) * r, y + Math.sin(a) * r]; });
  const up = K.front([[ear, y + 0.0003, 0.0004], [ear, y + 0.0052, 0.0014], [ro + 0.0004, y + 0.0062], ...arc(22, 158, ro), [-ro - 0.0004, y + 0.0062], [-ear, y + 0.0052, 0.0014], [-ear, y + 0.0003, 0.0004], [-rt, y + 0.0003], ...arc(180, 0, rt).slice(1, -1), [rt, y + 0.0003]], z0, z1, { bevel: 0.0005 });
  const lo = K.front([[ear, y - 0.0003, 0.0004], [ear, y - 0.0050, 0.0014], [ro * 0.98, y - 0.0085, 0.003], [foot, base + 0.004, 0.004], [foot, base - 0.0002], [-foot, base - 0.0002], [-foot, base + 0.004, 0.004], [-ro * 0.98, y - 0.0085, 0.003], [-ear, y - 0.0050, 0.0014], [-ear, y - 0.0003, 0.0004], [-rt, y - 0.0003], ...arc(180, 360, rt).slice(1, -1), [rt, y - 0.0003]], z0, z1, { bevel: 0.0005 });
  const screws = []; for (const s of [-1, 1]) for (const d of L > 0.014 ? [-0.25, 0.25] : [0]) screws.push(K.xf(boltHead(0.0021, 0, 0.0016), { r: UP, p: [s * (ear - 0.0026), y + 0.0050, zc + d * L] }));
  return { body: [up, lo], screws };
}
