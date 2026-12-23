export const D = {
  RAIL: 0.0510, SEAM: -0.0095, REAR: 0.0930, FRONT: -0.3600, HW: 0.0205,
  SIGHT: 0.0905, REAR_Z: 0.0700, POST_Z: -0.3850,
  BOLT_FACE: -0.1520, TRAVEL: 0.0920, PORT: [-0.1460, -0.0440, -0.0045, 0.0140], SLOT: [-0.1500, -0.0400, 0.0004, 0.0116], BOAT: -0.2060,
  GAS_Y: 0.0290, GB: [-0.4100, -0.3630],
  SHOULDER: { std: -0.5560, cqc: -0.4800, lb: -0.6580 }, THREAD: 0.0150,
  TRIG: [0.0020, -0.0500], HAMMER: [-0.0240, -0.0360], SEL: [0.0220, -0.0290],
  MAG_Z: [-0.1425, -0.0555], WELL_HW: 0.0186, FCG_HW: 0.0172, BUTT: 0.3570,
  HINGE: [0.0290, 0.1090],
};
export const half = (pts) => [...pts, ...pts.slice().reverse().map(([x, y, r]) => [-x, y, r])];
export const arc = (cx, cy, r, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
export const soft = (g, k = 0.4) => { for (const q of [g].flat(9)) { const w = q.attributes.wear.array; for (let i = 0; i < w.length; i++) w[i] *= k; } return g; };
/** torx button head on a side face */
export const torx = (K, r, x, y, z, s = 1, h = 0.0012) => {
  const star = Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, q = r * (i % 2 ? 0.40 : 0.58); return [Math.cos(a) * q, Math.sin(a) * q]; });
  return K.xf(K.merge([K.front(K.ngon(r, 26), 0, h, { bevel: 0.0003, holes: [star] }), K.cyl(r * 0.8, 0, h * 0.3, { ch: 0, seg: 16 })]), { r: [0, 90 * s, 0], p: [x, y, z] });
};
