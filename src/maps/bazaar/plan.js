/**
 * The bazaar as data: the only source for physics, greybox and dressing. Metres, north = -Z, west = -X, y absolute.
 * Authored: FLOORS, ROOFS, TOPS, MASSES, PROPS, SPAWNS, ZONES. Everything else (walls, faces, ground height) is derived on a 0.5 m grid, so a wall can never have a hole.
 */
export const CELL = 0.5, X0 = -52, Z0 = -60, NX = 212, NZ = 224;
const STEP = 0.35, DEEP = 2; // walls are DEEP cells thick where nothing is behind them

// ------------------------------------------------------------------ zones
export const ZONES = {
  south: { name: 'Южный двор', at: [-15, 41] }, outTunnels: { name: 'Двор у тоннелей', at: [-34, 27] }, outLong: { name: 'Гаражный двор', at: [9, 29] },
  topMid: { name: 'Верх центра', at: [-5, 11] }, mid: { name: 'Центр', at: [-4.5, -10] }, midDoors: { name: 'Центральные ворота', at: [-6, -26.7] }, catwalk: { name: 'Галерея', at: [5, -8] }, short: { name: 'Короткая лестница', at: [12, -27.5] },
  longDoors: { name: 'Ворота длинной', at: [20, 7.6] }, long: { name: 'Длинная улица', at: [39, -6] }, pit: { name: 'Яма', at: [40, 23], part: 'long' }, siteA: { name: 'Площадка А', at: [28, -39] },
  upper: { name: 'Верхние тоннели', at: [-38.5, -4] }, lower: { name: 'Нижние тоннели', at: [-20, -9.7] }, siteB: { name: 'Площадка Б', at: [-34, -40] }, bDoors: { name: 'Ворота Б', at: [-15, -40] }, ct: { name: 'Северный двор', at: [-1, -40] },
};

// ------------------------------------------------------------------ floors. x, z: [min, max]. y: number | { axis, a, b } height at the min and max end | { axis, a, b, steps } stairs of equal steps
const F = (id, zone, x, z, y = 0, surface = 'sand') => ({ id, zone, x, z, y, surface });
/** later ones win where they overlap */
export const FLOORS = [
  F('south', 'south', [-26, -4], [34, 47]), F('south-east', 'south', [-4, 0], [34, 40]),
  // the straight line down the middle: up a ramp, then a ledge a man can drop from and climb back onto
  F('drop-ramp', 'south', [-9, -3], [29, 34], { axis: 'z', a: 0.9, b: 0 }), F('drop-top', 'south', [-9, -3], [25, 29], 0.9, 'concrete'), F('drop-foot', 'topMid', [-9, -3], [18, 25]),
  F('garage-yard', 'outLong', [0, 18], [16, 40]), F('garage-arm', 'outLong', [11, 18], [9, 16]),
  F('tunnel-yard', 'outTunnels', [-44, -26], [20, 40]), F('tunnel-yard-north', 'outTunnels', [-44, -33], [8, 20]),
  F('top-mid', 'topMid', [-12, 4], [4, 18]),
  F('mid-upper', 'mid', [-10.5, 1.5], [-7, 4], { axis: 'z', a: -1.4, b: 0 }), F('mid-landing', 'mid', [-10.5, 1.5], [-12, -7], -1.4), F('mid-lower', 'mid', [-10.5, 1.5], [-26.5, -12], { axis: 'z', a: -3.2, b: -1.4 }),
  F('mid-gate', 'midDoors', [-7.5, -4.5], [-27, -26.5], -3.2, 'concrete'),
  F('catwalk', 'catwalk', [2, 8.5], [-20, 8], 0, 'concrete'), F('short-corner', 'short', [2, 10], [-30.5, -20], 0, 'concrete'),
  F('short-stairs', 'short', [10, 16], [-30.5, -24.5], { axis: 'x', a: 0, b: 2.4, steps: 8 }, 'concrete'), F('short-top', 'short', [16, 25.5], [-30.5, -24.5], 2.4, 'concrete'), F('short-link', 'short', [21.5, 25.5], [-32, -30.5], 2.4, 'concrete'),
  F('long-gate-1', 'longDoors', [18, 18.5], [11, 13.5], 0, 'concrete'), F('long-room', 'longDoors', [18.5, 24], [4.5, 14], 0, 'concrete'), F('long-gate-2', 'longDoors', [24, 24.5], [5, 7.5], 0, 'concrete'),
  F('long-mouth', 'long', [24.5, 32], [0, 11]), F('long', 'long', [32, 46], [-22, 14]), F('long-niche', 'long', [29.5, 32], [-10, -6]),
  F('pit-ramp', 'pit', [34, 46], [14, 20], { axis: 'z', a: 0, b: -2 }), F('pit', 'pit', [34, 46], [20, 26], -2), F('pit-alcove', 'pit', [31.5, 34], [21, 25], -2),
  F('long-ramp', 'long', [36, 46], [-33, -22], { axis: 'z', a: 2.4, b: 0 }, 'concrete'), F('cross', 'siteA', [36, 46], [-42, -33], 2.4, 'concrete'),
  F('site-a', 'siteA', [21.5, 36], [-46, -32], 2.4, 'concrete'), F('goose', 'siteA', [32, 37], [-50, -46], 2.4, 'concrete'),
  F('ct-ramp', 'ct', [7.5, 21.5], [-46.5, -41], { axis: 'x', a: -3.2, b: 2.4 }, 'concrete'),
  F('ct', 'ct', [-10, 7.5], [-50, -31], -3.2), F('ct-east', 'ct', [7.5, 21], [-40.5, -31], -3.2), F('ct-gate', 'ct', [-10, 1.5], [-31, -27], -3.2),
  F('b-slope', 'bDoors', [-20.5, -10], [-43, -37], { axis: 'x', a: 0, b: -3.2 }, 'concrete'), F('b-landing', 'bDoors', [-23.5, -20.5], [-47, -37], 0, 'concrete'), F('b-gate', 'bDoors', [-24, -23.5], [-41.5, -38.5], 0, 'concrete'), F('b-window', 'bDoors', [-24, -23.5], [-45.5, -43.5], 0, 'concrete'),
  F('site-b', 'siteB', [-46, -24], [-54, -28]), F('b-back-west', 'siteB', [-46, -42], [-54, -36], 0.6, 'concrete'), F('b-back-north', 'siteB', [-42, -28], [-54, -50], 0.6, 'concrete'), F('b-step-south', 'siteB', [-46, -42], [-36, -35.5], 0.3, 'concrete'), F('b-step-east', 'siteB', [-28, -27.5], [-54, -50], 0.3, 'concrete'),
  F('tunnel-stairs', 'upper', [-40.5, -36.5], [4, 6], { axis: 'z', a: 0.6, b: 0, steps: 2 }, 'concrete'), F('tunnel-porch', 'upper', [-40.5, -36.5], [6, 8], 0, 'concrete'),
  F('upper-room', 'upper', [-43, -34], [-12, 4], 0.6, 'concrete'), F('upper-bend', 'upper', [-45.5, -41], [-20, -12], { axis: 'z', a: 0, b: 0.6 }, 'concrete'), F('upper-hall', 'upper', [-45.5, -37.5], [-24.5, -20], 0, 'concrete'), F('upper-exit', 'upper', [-42, -38], [-28, -24.5], 0, 'concrete'),
  F('lower-stairs', 'lower', [-34, -27], [-11.5, -8], { axis: 'x', a: 0.6, b: -2.4, steps: 10 }, 'concrete'), F('lower-tunnel', 'lower', [-27, -16], [-11.5, -8], -2.4, 'concrete'), F('lower-ramp', 'lower', [-16, -10.5], [-11.5, -8], { axis: 'x', a: -2.4, b: -1.4 }, 'concrete'),
  // doorways bricked up at arm's length: a man appears in one of these without being seen from the next
  F('n-south-1', 'south', [-23.5, -21], [47, 49]), F('n-south-2', 'south', [-9.5, -7], [47, 49]), F('n-yard-w1', 'outTunnels', [-46, -44], [34, 36.5]), F('n-yard-w2', 'outTunnels', [-46, -44], [24, 26.5]), F('n-garage-1', 'outLong', [2, 4.5], [40, 42]), F('n-garage-2', 'outLong', [18, 20], [28, 30.5]),
  F('n-top-mid', 'topMid', [-14, -12], [12, 14.5]), F('n-catwalk', 'catwalk', [8.5, 10.5], [-6, -3.5], 0, 'concrete'), F('n-ct', 'ct', [-4, -1.5], [-52, -50], -3.2), F('n-b-east', 'siteB', [-24, -22], [-53, -50.5]), F('n-b-west', 'siteB', [-48, -46], [-33, -30.5]),
];
const stairY = (y, k) => { const n = y.steps, up = y.b > y.a, r = Math.abs(y.b - y.a) / n, i = Math.min(n - 1, Math.floor(k * n + 1e-6)); return up ? y.a + r * (i + 1) : y.a - r * i; };
/** height of one floor at a point (clamped to its rectangle) */
export function floorY(f, x, z) { const y = f.y; if (typeof y === 'number') return y; const r = y.axis === 'x' ? f.x : f.z, k = Math.min(1, Math.max(0, ((y.axis === 'x' ? x : z) - r[0]) / (r[1] - r[0]))); return y.steps ? stairY(y, k) : y.a + (y.b - y.a) * k; }

// ------------------------------------------------------------------ what is over the floors: y = underside, top = roof surface. lintel: the solid above a gate
export const ROOFS = [
  { id: 'r-porch', zone: 'upper', x: [-40.5, -36.5], z: [4, 8], y: 3.3, top: 6 }, { id: 'r-room', zone: 'upper', x: [-43, -34], z: [-12, 4], y: 3.8, top: 6 }, { id: 'r-bend', zone: 'upper', x: [-45.5, -41], z: [-20, -12], y: 3.4, top: 6 },
  { id: 'r-hall', zone: 'upper', x: [-45.5, -37.5], z: [-24.5, -20], y: 3.2, top: 6 }, { id: 'r-exit', zone: 'upper', x: [-42, -38], z: [-28, -24.5], y: 2.8, top: 6 },
  { id: 'r-lower-stairs', zone: 'lower', x: [-34, -30.5], z: [-11.5, -8], y: 3.0, top: 6 }, { id: 'r-lower-stairs-2', zone: 'lower', x: [-30.5, -27], z: [-11.5, -8], y: 1.4, top: 6 }, { id: 'r-lower', zone: 'lower', x: [-27, -10.5], z: [-11.5, -8], y: 0.9, top: 7 },
  { id: 'r-long-room', zone: 'longDoors', x: [18.5, 24], z: [4.5, 14], y: 3.6, top: 7 }, { id: 'l-long-1', zone: 'longDoors', x: [18, 18.5], z: [11, 13.5], y: 2.7, top: 7, lintel: true }, { id: 'l-long-2', zone: 'longDoors', x: [24, 24.5], z: [5, 7.5], y: 2.7, top: 7, lintel: true },
  { id: 'l-mid', zone: 'midDoors', x: [-7.5, -4.5], z: [-27, -26.5], y: -0.5, top: 4, lintel: true },
  { id: 'l-b-gate', zone: 'bDoors', x: [-24, -23.5], z: [-41.5, -38.5], y: 2.8, top: 6, lintel: true }, { id: 'l-b-window', zone: 'bDoors', x: [-24, -23.5], z: [-45.5, -43.5], y: 2.9, top: 6, lintel: true },
];

/** Tops of the walls that are not buildings: parapets and open edges, over the wall cells in the rectangle. y: number or a slope like a floor's. kind: parapet (chest high) | edge (nothing above the floor behind it) */
export const TOPS = [
  { id: 'p-catwalk-1', x: [1.5, 2], z: [-14, -3], y: 1.0, kind: 'parapet' }, { id: 'p-catwalk-gap', x: [1.5, 2], z: [-17, -14], y: 0, kind: 'edge' }, { id: 'p-catwalk-2', x: [1.5, 2], z: [-20, -17], y: 1.0, kind: 'parapet' },
  { id: 'p-short', x: [2, 8], z: [-31, -30.5], y: 0.9, kind: 'parapet' }, { id: 'p-short-top', x: [16, 21], z: [-31, -30.5], y: 3.3, kind: 'parapet' },
  { id: 'p-a-west', x: [21, 21.5], z: [-40.5, -30.5], y: 3.3, kind: 'parapet' }, { id: 'p-ramp', x: [7.5, 21.5], z: [-41, -40.5], y: { axis: 'x', a: -2.3, b: 3.3 }, kind: 'parapet' },
];
/** heights of the buildings; the last match wins, 7 where nothing is said */
export const MASSES = [
  { x: [-52, 54], z: [-60, 52], y: 7 }, { x: [-52, -24], z: [-60, -24], y: 7.5 }, { x: [-52, -30], z: [-60, -54], y: 9 }, { x: [-52, -10.5], z: [-24, 8], y: 6 }, { x: [-24, -10], z: [-37, -11.5], y: 6.5 }, { x: [-23.5, -10], z: [-60, -43], y: 6 },
  { x: [-11, 2], z: [-27, -26.5], y: 4 }, { x: [-10, 22], z: [-60, -46], y: 6.5 }, { x: [1.5, 2], z: [-31, -20], y: 4.5 }, { x: [8, 21], z: [-31, -30.5], y: 5.5 }, { x: [8.5, 36], z: [-32, 0], y: 7.5 }, { x: [20, 54], z: [-60, -32], y: 9.5 }, { x: [46, 54], z: [-32, 30], y: 9 }, { x: [26, 54], z: [14, 34], y: 6.5 },
  { x: [-4, 0], z: [16, 34], y: 6 }, { x: [-26, -4], z: [47, 52], y: 8.5 }, { x: [-52, -44], z: [8, 44], y: 8 }, { x: [-33, -9], z: [8, 34], y: 6.5 },
];

// ------------------------------------------------------------------ solid things standing on the floors. at: centre x,z; size [w,h,d]; yaw degrees; y: base (default: the lowest ground under it)
const P = (id, zone, kind, at, size, yaw = 0, o = {}) => ({ id, zone, kind, at, size, yaw, surface: kind === 'crate' || kind === 'leaf' ? 'wood' : kind === 'car' || kind === 'container' || kind === 'barrel' ? 'metal' : 'concrete', ...o });
export const PROPS = [
  P('mid-box', 'mid', 'crate', [0.45, -15.5], [2, 1, 2], 0, { y: -1.9, note: 'first hop from Mid to the catwalk' }),
  P('mid-leaf-w', 'midDoors', 'leaf', [-7.015, -27.54], [1.45, 2.6, 0.08], 48), P('mid-leaf-e', 'midDoors', 'leaf', [-4.985, -27.54], [1.45, 2.6, 0.08], -48),
  P('topmid-box', 'topMid', 'crate', [-10.6, 6.2], [1.6, 1.4, 1.6], 8), P('mid-box-w', 'mid', 'crate', [-9.5, -20.6], [1.5, 1.4, 1.5], -6),
  P('south-truck', 'south', 'car', [-20, 38.4], [2.2, 2.2, 5.4], 82), P('south-box', 'south', 'crate', [-4.9, 44.6], [1.6, 1.5, 1.6], 14),
  P('yard-w-box', 'outTunnels', 'crate', [-37, 24.5], [1.6, 1.4, 1.6], -12), P('yard-w-box2', 'outTunnels', 'crate', [-35.2, 24.8], [1.3, 1.0, 1.3], 20), P('yard-w-car', 'outTunnels', 'car', [-29.6, 32.6], [1.9, 1.45, 4.3], 24), P('yard-w-wall', 'outTunnels', 'block', [-41.6, 14.6], [3, 1.1, 0.5], 0),
  P('yard-e-car', 'outLong', 'car', [5.4, 24.4], [1.9, 1.45, 4.4], -62), P('yard-e-box', 'outLong', 'crate', [12.6, 33], [1.6, 1.5, 1.6], 10), P('yard-e-box2', 'outLong', 'crate', [14.3, 32.2], [1.2, 0.9, 1.2], -18), P('yard-e-block', 'outLong', 'block', [14.6, 20.6], [2.6, 1.1, 0.6], 0),
  P('long-screen', 'longDoors', 'block', [21.25, 9.25], [0.5, 4, 3.7], 0, { full: true, note: 'solid screen to the ceiling: no line through both gates' }), P('long-room-box', 'longDoors', 'crate', [23.1, 13.0], [1.4, 1.3, 1.4], 0),
  P('long-container', 'long', 'container', [33.2, 9.2], [2.4, 2.5, 4.4], 6), P('long-box', 'long', 'crate', [44.8, 1.6], [1.7, 1.5, 1.7], 0), P('long-box2', 'long', 'crate', [33.2, -14.2], [1.6, 1.4, 1.6], 5), P('long-car', 'long', 'car', [44.4, -19.2], [1.9, 1.5, 4.4], 8), P('pit-block', 'pit', 'block', [38, 14.0], [3.4, 1.0, 0.5], 0),
  P('a-box-1', 'siteA', 'crate', [28.6, -39.6], [2, 2, 2], 0), P('a-box-2', 'siteA', 'crate', [30.5, -39.3], [1.6, 1.3, 1.6], 6), P('a-box-3', 'siteA', 'crate', [28.2, -41.5], [1.5, 1.2, 1.5], -4), P('a-box-4', 'siteA', 'crate', [34.6, -33.4], [1.6, 1.4, 1.6], 0), P('cross-car', 'siteA', 'car', [44.6, -38.6], [1.9, 1.5, 4.4], -4), P('a-block', 'siteA', 'block', [24.6, -44.6], [2.6, 1.05, 0.6], 0),
  P('ct-box', 'ct', 'crate', [3.4, -35.2], [1.8, 1.6, 1.8], 10), P('ct-car', 'ct', 'car', [15.4, -33.2], [1.9, 1.5, 4.4], 84), P('ct-block', 'ct', 'block', [-4.6, -46.6], [2.8, 1.1, 0.6], 0),
  P('b-sill', 'bDoors', 'block', [-23.75, -44.5], [0.5, 1.2, 2], 0), P('b-win-box', 'bDoors', 'crate', [-22.95, -44.5], [1.0, 0.6, 1.3], 0), P('b-win-rubble', 'siteB', 'crate', [-24.6, -44.5], [1.1, 0.6, 1.4], 0),
  P('b-leaf-s', 'bDoors', 'leaf', [-24.62, -38.15], [1.3, 2.6, 0.08], 12), P('b-leaf-n', 'bDoors', 'leaf', [-24.44, -40.98], [1.3, 2.6, 0.08], 53),
  P('b-box-1', 'siteB', 'crate', [-35.4, -42.2], [2, 2, 2], 0), P('b-box-2', 'siteB', 'crate', [-37.3, -42.0], [1.5, 1.2, 1.5], 8), P('b-box-3', 'siteB', 'crate', [-35.6, -40.3], [1.5, 1.3, 1.5], -7), P('b-box-4', 'siteB', 'crate', [-29, -48.4], [1.6, 1.4, 1.6], 12), P('b-box-6', 'siteB', 'crate', [-36.4, -52], [1.6, 1.6, 1.6], 0), P('b-car', 'siteB', 'car', [-29.4, -30.2], [1.9, 1.5, 4.4], 72), P('b-box-5', 'siteB', 'crate', [-44.9, -41], [1.4, 1.3, 1.4], 0),
  P('room-box', 'upper', 'crate', [-35.1, -1.2], [1.4, 1.2, 1.4], 0), P('hall-box', 'upper', 'crate', [-44.6, -23.6], [1.3, 1.2, 1.3], 0),
];

// ------------------------------------------------------------------ spawns: yaw in degrees here (0 = north, 90 = west), radians in SPAWNS
const S = (zone, x, z, yaw) => ({ x, z, yaw: yaw * Math.PI / 180, zone });
export const SPAWNS = [
  S('south', -22.2, 48.2, 0), S('south', -8.2, 48.2, 0), S('outTunnels', -45.2, 35.2, -90), S('outTunnels', -45.2, 25.2, -90), S('outTunnels', -34.4, 10, 130), S('outLong', 3.2, 41.2, 0), S('outLong', 19.2, 29.2, 90),
  S('topMid', -13.2, 13.2, -90), S('catwalk', 9.7, -4.8, 90), S('short', 9, -21.4, 90), S('upper', -35.2, 2.6, 60), S('lower', -21, -9.7, -90), S('long', 26, 1.4, -100), S('long', 30.4, -8.8, -90), S('long', 33.2, -20.8, -150), S('pit', 32.6, 23, -90),
  S('siteA', 34.4, -48.6, 180), S('siteA', 23, -33.6, -60), S('siteA', 44.8, -34.4, 60), S('ct', -2.8, -51.2, 180), S('ct', 19.6, -39, 100), S('bDoors', -22.9, -46.4, 180),
  S('siteB', -44.6, -52.6, 180), S('siteB', -22.8, -51.8, 90), S('siteB', -47.2, -31.8, -90), S('siteB', -25, -29.2, 45),
];
export const HOME = { ...SPAWNS[1] }, VIEW = { x: -3.6, z: 15.5, yaw: 0.24, pitch: -0.03 }, BOUNDS = { x: [-49, 47], z: [-55, 50] };

// ================================================================== derived
const N = NX * NZ, idx = (i, j) => j * NX + i, inside = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ, cx = (i) => X0 + (i + 0.5) * CELL, cz = (j) => Z0 + (j + 0.5) * CELL;
const cellRect = (r) => [Math.round((r.x[0] - X0) / CELL), Math.round((r.x[1] - X0) / CELL), Math.round((r.z[0] - Z0) / CELL), Math.round((r.z[1] - Z0) / CELL)];
const has = (r, x, z) => x > r.x[0] && x < r.x[1] && z > r.z[0] && z < r.z[1];
/** floor index per cell, -1 = built up */
const cell = new Int16Array(N).fill(-1); FLOORS.forEach((f, n) => { const [a, b, c, d] = cellRect(f); for (let j = c; j < d; j++) cell.fill(n, idx(a, j), idx(b, j)); });
/** the floor that answers for a built-up cell: the nearest one, the higher of two equally near */
const near = new Int16Array(cell); { let front = []; for (let c = 0; c < N; c++) if (cell[c] >= 0) front.push(c);
  while (front.length) { const next = new Set(); for (const c of front) { const i = c % NX, j = (c - i) / NX; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!inside(i + di, j + dj)) continue; const k = idx(i + di, j + dj); if (near[k] >= 0 && !next.has(k)) continue; const y = (n) => floorY(FLOORS[n], cx(i + di), cz(j + dj)); if (near[k] < 0 || y(near[c]) > y(near[k])) near[k] = near[c]; next.add(k); } } front = [...next]; } }

const at = (x, z, map) => { const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL); return map[idx(Math.min(NX - 1, Math.max(0, i)), Math.min(NZ - 1, Math.max(0, j)))]; };
/** the floor under a point, null inside a wall */
export const floorAt = (x, z) => FLOORS[at(x, z, cell)] ?? null;
export const zoneAt = (x, z) => FLOORS[at(x, z, near)].zone;
export const groundHeight = (x, z) => floorY(FLOORS[at(x, z, near)], x, z);
/** of the plane itself, never across an edge or a step */
export function groundNormal(x, z, out) { const f = FLOORS[at(x, z, near)], y = f.y; if (typeof y === 'number' || y.steps) return out.set(0, 1, 0); const r = y.axis === 'x' ? f.x : f.z, g = (y.b - y.a) / (r[1] - r[0]); return (y.axis === 'x' ? out.set(-g, 1, 0) : out.set(0, 1, -g)).normalize(); }
export const surfaceAt = (x, z) => FLOORS[at(x, z, near)].surface;

const topOf = (x, z) => { for (const t of TOPS) if (has(t, x, z)) { const y = t.y; if (typeof y === 'number') return { y, kind: t.kind, id: t.id }; const r = y.axis === 'x' ? t.x : t.z, v = y.axis === 'x' ? x : z, q = Math.min(r[1], Math.ceil(v)); return { y: y.a + (y.b - y.a) * (q - r[0]) / (r[1] - r[0]), kind: t.kind, id: t.id }; } let y = 7; for (const m of MASSES) if (has(m, x, z)) y = m.y; return { y, kind: 'wall', id: null }; };
const rnd = (v) => Math.round(v * 1000) / 1000;

/** Collider rectangles of all walls: { x, z, y0, y1, kind }. */
export const WALLS = []; {
  const attr = new Array(N).fill(null);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { if (cell[idx(i, j)] >= 0) continue; let lo = Infinity;
    for (let b = -DEEP; b <= DEEP; b++) for (let a = -DEEP; a <= DEEP; a++) if (inside(i + a, j + b)) { const n = cell[idx(i + a, j + b)]; if (n >= 0) lo = Math.min(lo, floorY(FLOORS[n], cx(i + a), cz(j + b))); }
    if (lo < Infinity) { const t = topOf(cx(i), cz(j)); attr[idx(i, j)] = { key: `${t.y.toFixed(3)}|${t.kind}|${t.id}`, lo, t }; } }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const s = attr[idx(i, j)]; if (!s) continue; let w = 1, d = 1; const same = (a, b) => inside(a, b) && attr[idx(a, b)]?.key === s.key;
    while (same(i + w, j)) w++; for (;;) { let ok = true; for (let a = 0; a < w && ok; a++) ok = same(i + a, j + d); if (!ok) break; d++; }
    let lo = Infinity; for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) { const k = idx(i + a, j + b); lo = Math.min(lo, attr[k].lo); attr[k] = null; }
    WALLS.push({ x: [X0 + i * CELL, X0 + (i + w) * CELL], z: [Z0 + j * CELL, Z0 + (j + d) * CELL], y0: rnd(lo - 1), y1: rnd(s.t.y), kind: s.t.kind, top: s.t.id }); }
  // a platform that touches a lower floor without a wall between them: a box under its edge, flush with it
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const n = cell[idx(i, j)]; if (n < 0 || !inside(i + di, j + dj)) continue; const m = cell[idx(i + di, j + dj)]; if (m < 0 || m === n) continue;
    const x = cx(i) + di * CELL / 2, z = cz(j) + dj * CELL / 2, h = floorY(FLOORS[n], x - di * 0.01, z - dj * 0.01), l = floorY(FLOORS[m], x + di * 0.01, z + dj * 0.01); if (h - l <= STEP) continue;
    const last = WALLS.at(-1), r = { x: [cx(i) - CELL / 2, cx(i) + CELL / 2], z: [cz(j) - CELL / 2, cz(j) + CELL / 2], y0: rnd(l - 1), y1: rnd(h), kind: 'edge', top: FLOORS[n].id };
    const near_ = WALLS.find((w) => w.kind === 'edge' && w.top === r.top && w.y1 === r.y1 && (di ? w.x[0] === r.x[0] && w.x[1] === r.x[1] && w.z[1] === r.z[0] : w.z[0] === r.z[0] && w.z[1] === r.z[1] && w.x[1] === r.x[0])); if (near_ && last) { if (di) near_.z[1] = r.z[1]; else near_.x[1] = r.x[1]; near_.y0 = Math.min(near_.y0, r.y0); } else WALLS.push(r); }
}

/** Visible wall faces, one per straight run seen from one floor:
 *  { id, zone, floor, a:[x,z], b:[x,z] (the floor is on the right hand walking a -> b, so [a foot, b foot, b top] winds towards the room), n:[nx,nz] into the room, y0:[at a, at b] foot, y1 top, thick (solid depth, m), kind: wall | parapet | edge, top: id in TOPS or null, roof: underside of the roof over this floor or null, ends:[a, b] true where the next wall turns into the room side corner } */
export const FACES = []; {
  const roofAt = (x, z) => ROOFS.find((r) => has(r, x, z)) ?? null;
  for (const [di, dj] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { const along = di ? [0, 1] : [1, 0], L = di ? NX : NZ, M = di ? NZ : NX;
    for (let l = 0; l < L; l++) { let run = null; const flush = () => { if (run) FACES.push(run.f); run = null; };
      for (let m = 0; m < M; m++) {
        const i = di ? l : m, j = di ? m : l, n = cell[idx(i, j)], o = inside(i + di, j + dj) ? cell[idx(i + di, j + dj)] : -1; if (n < 0) { flush(); continue; }
        const f = FLOORS[n], x = cx(i) + di * CELL / 2, z = cz(j) + dj * CELL / 2; let y1, kind, top = null, thick = 0;
        if (o >= 0) { const h = floorY(FLOORS[o], x + di * 0.01, z + dj * 0.01), here = floorY(f, x - di * 0.01, z - dj * 0.01); if (h - here < 0.02 || (typeof f.y === 'object' && f.y.steps && o === n)) { flush(); continue; } y1 = h; kind = 'edge'; top = FLOORS[o].id; thick = 0.5; }
        else { const t = topOf(cx(i + di), cz(j + dj)); y1 = t.y; kind = t.kind; top = t.id; for (thick = CELL; thick < 1.5 && inside(i + di * (thick / CELL + 1), j + dj * (thick / CELL + 1)) && cell[idx(i + di * (thick / CELL + 1), j + dj * (thick / CELL + 1))] < 0; thick += CELL); }
        const roof = roofAt(cx(i), cz(j))?.y ?? null, key = `${n}|${y1.toFixed(3)}|${kind}|${top}|${roof}|${thick}`, s = CELL / 2, p = [x - along[0] * s, z - along[1] * s], q = [x + along[0] * s, z + along[1] * s];
        const foot = (e) => rnd(floorY(f, e[0] - di * 0.01, e[1] - dj * 0.01)); if (run?.key === key) { run.f.b = q; run.f.y0[1] = foot(q); } else { flush(); run = { key, f: { id: '', zone: f.zone, floor: f.id, a: p, b: q, n: [-di, -dj], y0: [foot(p), foot(q)], y1: rnd(y1), thick, kind, top, roof } }; }
      } flush(); } }
  const count = {}; for (const f of FACES) { const side = f.n[1] > 0 ? 'n' : f.n[1] < 0 ? 's' : f.n[0] > 0 ? 'w' : 'e'; const k = `${f.floor}:${side}`; count[k] = (count[k] ?? 0) + 1; f.id = `${k}${count[k]}`; f.side = side;
    const flip = f.side === 's' || f.side === 'w'; if (flip) { [f.a, f.b] = [f.b, f.a]; f.y0.reverse(); }
    // where a wall goes on round the corner of the room, a box behind this face must be longer by its own depth, or the corner is open to the light
    const d = [(f.b[0] - f.a[0]), (f.b[1] - f.a[1])], len = Math.hypot(...d); d[0] /= len; d[1] /= len; f.ends = [[f.a, -1], [f.b, 1]].map(([e, k]) => floorAt(e[0] + d[0] * k * 0.25 + f.n[0] * 0.25, e[1] + d[1] * k * 0.25 + f.n[1] * 0.25) === null); }
}

/** lowest ground under a prop; its box goes 5 cm deeper */
export function propBase(p) { if (p.y !== undefined) return p.y; const c = Math.cos(p.yaw * Math.PI / 180), s = Math.sin(p.yaw * Math.PI / 180); let y = Infinity; for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const a = u * p.size[0] / 2, b = v * p.size[2] / 2; y = Math.min(y, groundHeight(p.at[0] + a * c + b * s, p.at[1] - a * s + b * c)); } return y; }
/** Every solid box of the map in the form world.addCollider takes, with `piece`: wall | roof | prop and the id of what it belongs to. */
/** [z from, z to, height] along a prop: a car is lower over the bonnet (+Z) and the boot than over the roof */
function steps({ kind, size: [, h, d] }) {
  if (kind !== 'car') return [[-d / 2, d / 2, h]]; const k = d / 4.35;
  return h > 1.9 ? [[-d / 2, 1.3 * k, h], [1.3 * k, d / 2, h * 0.52]] : [[-d / 2, -1.32 * k, h * 0.61], [-1.32 * k, 0.45 * k, h], [0.45 * k, d / 2, h * 0.6]];
}
export function colliders() {
  const box = (x, z, y0, y1, o) => ({ center: [(x[0] + x[1]) / 2, (y0 + y1) / 2, (z[0] + z[1]) / 2], half: [(x[1] - x[0]) / 2, (y1 - y0) / 2, (z[1] - z[0]) / 2], ...o }), out = [];
  for (const w of WALLS) out.push(box(w.x, w.z, w.y0, w.y1, { surface: 'concrete', piece: 'wall', id: w.top }));
  for (const r of ROOFS) out.push(box(r.x, r.z, r.y, r.top, { surface: 'concrete', piece: 'roof', id: r.id }));
  for (const p of PROPS) { const y = propBase(p), a = p.yaw * Math.PI / 180; for (const [z0, z1, h] of steps(p)) { const m = (z0 + z1) / 2; out.push({ center: [p.at[0] + Math.sin(a) * m, y + (h - 0.05) / 2, p.at[1] + Math.cos(a) * m], half: [p.size[0] / 2, (h + 0.05) / 2, (z1 - z0) / 2], yaw: a, surface: p.surface, piece: 'prop', id: p.id }); } }
  return out;
}
/** what a zone author asks for first */
export const ofZone = (zone) => ({ floors: FLOORS.filter((f) => f.zone === zone), faces: FACES.filter((f) => f.zone === zone), roofs: ROOFS.filter((r) => r.zone === zone), props: PROPS.filter((p) => p.zone === zone) });
