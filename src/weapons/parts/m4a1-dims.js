export const D = {
  DECK: -0.0147, RAIL: 0.0305, SIGHT: 0.066,
  FACE: -0.126, REAR: 0.0645, BOLT_FACE: -0.106,
  PORT: [-0.104, -0.0455, -0.0066, 0.0089],
  PIVOT: [-0.11, -0.0215], TAKEDOWN: [0.052, -0.0215], TRIG: [0.004, -0.0285], HAMMER: [-0.0175, -0.0205], SEL: [0.0225, -0.0245],
  GAS_Y: 0.0175, CAP: -0.299, FSB: -0.3015, POST_Z: -0.3235,
  SHOULDER: { std: -0.4585, cqb: -0.352, long: -0.548 },
  THREAD: 0.0145, TRAVEL: 0.092, BUTT: 0.336,
  MAG_Z: [-0.0998, -0.0402], REAR_SIGHT_Z: 0.038,
};
export const half = (pts) => [...pts, ...pts.slice().reverse().map(([x, y, r]) => [-x, y, r])];
export const arc = (cx, cy, r, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
/** z of the middle of lug i of a kit rail (counted from the muzzle end), so numbers sit on metal and not in a slot */
export const lugZ = (length, z, i) => { const pitch = 0.01001, gap = 0.00523, N = Math.max(1, Math.floor((length + gap) / pitch)); return z - (N * pitch - gap) / 2 + (pitch - gap) / 2 + i * pitch; };
/** scale the edge-wear mask of a geometry: pressed or recessed detail rubs less than outer corners */
export const soft = (g, k = 0.4) => { for (const q of [g].flat(9)) { const w = q.attributes.wear.array; for (let i = 0; i < w.length; i++) w[i] *= k; } return g; };
