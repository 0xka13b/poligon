/** Pieces only the east of the bazaar has: set-back storeys, balconies, a lattice bay and the clock tower. */
import * as THREE from 'three';

const SIDE = { s: (x, z) => [[x[0], z[1]], [x[1], z[1]]], e: (x, z) => [[x[1], z[1]], [x[1], z[0]]], n: (x, z) => [[x[1], z[0]], [x[0], z[0]]], w: (x, z) => [[x[0], z[0]], [x[0], z[1]]] };

/** a room on a flat roof; windows on the one side the street can see */
export function storey(b, kit, { x, z, y, h, tint, face, win = [], shutter = 'teal' }) {
  for (const s of 'senw') { const [from, to] = SIDE[s](x, z), mine = s === face; kit.wall(b, { from, to, y0: y - 3, y1: y + h, t: 0.3, tint, chip: 0.35, back: false, square: [true, true] }); if (!mine) continue; const w = { from, to, t: 0.3 }; win.forEach((at, i) => farWindow(b, kit, kit.onWall(w, at, y + 0.95), { tint: shutter, shutters: ['closed', 'open', 'one'][i % 3] })); kit.cornice(b, { from, to, t: 0.3, y: y + h - 0.3 }); }
  b.at((x[0] + x[1]) / 2, y + h - 0.12, (z[0] + z[1]) / 2).box('wall', x[1] - x[0], 0.1, z[1] - z[0], 0, 0, 0, { tint: '#a5835c', p: 0.1 });
}

/** window for places nobody can stand near: flat, a fifth of the triangles of the kit's one */
export function farWindow(b, kit, at, { w = 0.95, h = 1.3, tint = 'teal', shutters = 'open' }) {
  const p = b.at(at.x, at.y, at.z, at.yaw), k = 0.9 + b.R() * 0.2, c = new THREE.Color(kit.TINTS[tint] ?? tint).multiplyScalar(k), o = { tint: [c.r, c.g, c.b], p: 0.66 }; p.box('wood', w, h, 0.02, 0, h / 2, -0.004, { tint: [0.05, 0.047, 0.044] });
  for (const s of [-1, 1]) p.box('wood', 0.07, h, 0.05, s * (w / 2 - 0.03), h / 2, 0.02, o); for (const y of [0.03, h * 0.62, h - 0.03]) p.box('wood', w - 0.13, 0.06, 0.045, 0, y, 0.018, o); p.box('wood', 0.05, h, 0.035, 0, h / 2, 0.016, o);
  p.box('wood', w + 0.34, 0.12, 0.08, 0, h + 0.06, 0.01, { tint: '#6b543a' }); p.box('block', w + 0.2, 0.07, 0.14, 0, -0.035, 0.05, { tint: '#b9a88a' });
  const leaf = (x, z) => { p.box('wood', w / 2 - 0.01, h - 0.02, 0.03, x, h / 2, z, o); for (const y of [0.15, h - 0.17]) p.box('wood', w / 2 - 0.05, 0.1, 0.025, x, y, z + 0.022, o); };
  for (const s of [-1, 1]) if (shutters === 'closed') leaf(s * w / 4, 0.055); else if (shutters === 'open' || s < 0) leaf(s * w * 0.76, 0.02); else leaf(s * w / 4, 0.055);
}
/** the kit's toothed cornice with plain unbevelled teeth */
export function dentil(b, kit, from, to, y) { kit.cornice(b, { from, to, t: 0, y }); const L = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.round(L / 0.36), p = b.at(from[0], y, from[1], Math.atan2(-(to[1] - from[1]), to[0] - from[0]) * 180 / Math.PI); for (let i = 0; i < n; i++) p.box('block', 0.17, 0.12, 0.09, (i + 0.5) * L / n, 0.045, 0.045, { tint: '#b9a88a' }); }

/** site letter, painted through a stencil: legs and bar with bridges. at.y = bottom of the letter */
export function bigA(b, at, h, { flat = false, a = 0.95 } = {}) {
  const r = b.kit.atlas.rects.arrow, sx = r[2] - r[0], sy = r[3] - r[1], pos = [], uv = [], nor = [], idx = [], u0 = r[0] + sx * 0.06, u1 = r[0] + sx * 0.56, v0 = r[1] + sy * 0.41, v1 = r[1] + sy * 0.6; let n = 0; // the plain shaft of the painted arrow is a patch of worn red
  const quad = (A, B, C, D) => { const o = pos.length / 3, k = (n++ % 3) * 0.25; for (const [q, u, v] of [[A, k, 0], [B, k + 0.5, 0], [C, k + 0.5, 1], [D, k, 1]]) { pos.push(q[0] * h, q[1] * h, 0); nor.push(0, 0, 1); uv.push(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const leg = (s, y0, y1) => { const X = (y) => 0.36 - 0.285 * y, t = 0.085, A = [s * (X(y0) + t), y0], B = [s * (X(y0) - t), y0], C = [s * (X(y1) - t), y1], D = [s * (X(y1) + t), y1]; s < 0 ? quad(A, B, C, D) : quad(B, A, D, C); };
  for (const s of [-1, 1]) { leg(s, 0, 0.23); leg(s, 0.26, 0.6); leg(s, 0.63, 1); } quad([-0.17, 0.25], [0.17, 0.25], [0.15, 0.39], [-0.15, 0.39]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const p = b.at(at.x, at.y, at.z, at.yaw); (flat ? p.sub(0, 0, 0, 0, -90) : p).geo('decal', g, 0, 0, 0, { p: a, uvo: false });
}

/** painted frame round a site letter of height h, the same for both sites */
export function panel(b, at, h, w = h * 1.35) {
  const r = b.kit.atlas.rects.arrow, sx = r[2] - r[0], sy = r[3] - r[1], q = [r[0] + sx * 0.06, r[1] + sy * 0.41, r[0] + sx * 0.56, r[1] + sy * 0.6], p = b.at(at.x, at.y, at.z, at.yaw), t = h * 0.045, H = h * 1.36, m = h * 0.5;
  for (const s of [-1, 1]) { p.quad('decal', q, w - t * 3, t, 0, m + s * H / 2, 0, { p: 0.9 }); p.quad('decal', q, t, H - t * 3, s * w / 2, m, 0, { p: 0.9 }); }
}

/** crown of a palm behind the houses: feathered fronds without gaps, about 700 triangles */
export function palm(b, x, z, h) {
  const R = b.R, p = b.at(x, 0, z, R() * 360), pos = [], idx = [], col = [], uv = [], D = Math.PI / 180, lean = 0.5 + R() * 0.5; const tri = (A, B, C, k, dead) => { const o = pos.length / 3; pos.push(...A, ...B, ...C); for (let i = 0; i < 3; i++) { const c = dead ? [0.26, 0.18, 0.09] : [0.13 * k, 0.16 * k, 0.06 * k]; col.push(c[0] * (i === 2 ? 1.3 : 1), c[1] * (i === 2 ? 1.25 : 1), c[2]); uv.push(i * 0.02, i * 0.1); } idx.push(o, o + 1, o + 2); };
  const N = 20; for (let i = 0; i < N + 5; i++) { const dead = i >= N, az = i * 137.5 * D, L = dead ? 1.5 : 2.5 + R() * 0.7, n = dead ? 4 : 7, c = Math.cos(az), s = Math.sin(az); let e = dead ? -55 : 74 - 82 * (i / N) + (R() - 0.5) * 10, u = 0.05, y = h; const at = (U, Y, V) => [lean + U * c - V * s, Y, U * s + V * c];
    for (let k = 0; k < n; k++) { const du = Math.cos(e * D) * L / n, dy = Math.sin(e * D) * L / n, f = (k + 0.5) / n, l = L * 0.2 * Math.sin(Math.PI * (0.16 + 0.8 * f)) + 0.05; for (const q of [-1, 1]) for (let j = 0; j < 2; j++) { const a = j / 2, w = a + 0.5, m = l * (0.85 + R() * 0.3); tri(at(u + du * a, y + dy * a, 0), at(u + du * w, y + dy * w, 0), at(u + du * (w + 0.7), y + dy * (w + 0.5) - m * (0.35 + R() * 0.25), q * m * 0.9), 0.8 + R() * 0.5, dead); } u += du; y += dy; e -= (dead ? 14 : 92) / n * (0.5 + f); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); p.geo('cloth', g, 0, 0, 0, { uvo: false, sway: 0.02 });
  p.box('wood', 0.34, h - 5, 0.34, lean * 0.7, (h + 5) / 2, 0, { tint: '#84705a', r: [0, 20, -lean * 6] });
}

/** at: place on a wall, y = floor of the balcony */
export function balcony(b, kit, at, { w = 3, d = 0.9, tint = 'wood' }) {
  const p = b.at(at.x, at.y, at.z, at.yaw), c = kit.TINTS[tint] ?? tint, o = { tint: c, p: tint === 'wood' ? 0 : 0.6, b: 0.008 };
  p.box('wood', w, 0.07, d, 0, -0.035, d / 2, { tint: '#7d6850' }); const n = Math.max(2, Math.round(w / 1.1));
  for (let i = 0; i <= n; i++) { const x = -w / 2 + 0.08 + (w - 0.16) * i / n; p.box('wood', 0.1, 0.12, d + 0.06, x, -0.13, d / 2 - 0.02, { tint: '#5e4832', b: 0.012 }); p.box('wood', 0.08, 0.08, 0.95, x, -0.42, 0.32, { tint: '#5e4832', r: [-42, 0, 0], b: 0.008 }); p.box('wood', 0.07, 1, 0.07, x, 0.5, d - 0.05, o); }
  for (const y of [0.12, 0.97]) p.box('wood', w, 0.07, 0.08, 0, y, d - 0.05, o); for (const s of [-1, 1]) for (const y of [0.12, 0.97]) p.box('wood', 0.07, 0.07, d, s * (w / 2 - 0.035), y, d / 2, o);
  const m = Math.round(w / 0.14); for (let i = 1; i < m; i++) p.box('wood', 0.03, 0.82, 0.03, -w / 2 + w * i / m, 0.54, d - 0.05, o);
}

/** closed wooden bay with lattices, y = its floor */
export function bay(b, kit, at, { w = 2.2, h = 2.3, d = 0.75, tint = 'blue' }) {
  const p = b.at(at.x, at.y, at.z, at.yaw), c = kit.TINTS[tint] ?? tint, o = { tint: c, p: 0.65, b: 0.01 }, dark = { tint: [0.02, 0.018, 0.016] };
  p.box('wood', w - 0.12, h - 0.1, d - 0.1, 0, h / 2, d / 2 - 0.05, dark); p.box('wood', w + 0.1, 0.12, d + 0.08, 0, 0, d / 2, o); p.box('wood', w + 0.24, 0.12, d + 0.2, 0, h + 0.02, d / 2, { ...o, r: [5, 0, 0] });
  for (const s of [-1, 1]) { p.box('wood', 0.14, 0.14, 0.85, s * (w / 2 - 0.2), -0.36, 0.3, { tint: '#5e4832', r: [-42, 0, 0], b: 0.012 }); for (const z of [0.05, d - 0.05]) p.box('wood', 0.1, h, 0.1, s * (w / 2 - 0.05), h / 2, z, o); }
  const pane = (q, W) => { const y0 = 0.85, H = h - y0 - 0.1; q.box('wood', W, y0 - 0.08, 0.05, 0, y0 / 2 + 0.02, 0, o); q.box('wood', W - 0.25, y0 - 0.34, 0.03, 0, y0 / 2 + 0.02, 0.03, { ...o, b: 0.015 }); q.box('wood', W, 0.07, 0.08, 0, y0, 0, o); const n = Math.round(W / 0.11), m = Math.round(H / 0.11); for (let i = 1; i < n; i++) q.box('wood', 0.022, H, 0.02, -W / 2 + W * i / n, y0 + H / 2, 0, o); for (let i = 1; i < m; i++) q.box('wood', W, 0.022, 0.02, 0, y0 + H * i / m, 0.012, o); };
  pane(p.sub(0, 0, d - 0.03), w - 0.2); p.box('wood', 0.09, h, 0.1, 0, h / 2, d - 0.04, o); for (const s of [-1, 1]) pane(p.sub(s * (w / 2 - 0.03), 0, d / 2, s * 90), d - 0.15);
}

/** the mark of the whole east side: a square town clock that stopped long ago. x, z = centre, y = where it leaves the roof */
export function clockTower(b, kit, { x, z, y, w = 4.4 }) {
  const a = w / 2, q = (m) => [[x - m, x + m], [z - m, z + m]], ring = (m, y0, y1, o) => { for (const s of 'senw') { const [from, to] = SIDE[s](...q(m - 0.2)); kit.wall(b, { from, to, y0, y1, t: 0.4, back: false, top: 'flat', ...o }); } }, belt = (m, yy, kind, h, depth) => { for (const s of 'senw') { const [from, to] = SIDE[s](...q(m)); kit.cornice(b, { from, to, t: 0, y: yy, kind, h, depth }); } };
  ring(a, y - 0.4, y + 3.2, { mat: 'block', tint: 'stone' }); belt(a, y + 3.05, 'plain', 0.26, 0.16); ring(a, y + 3.2, y + 7, { tint: 'white', chip: 0.3 }); belt(a, y + 6.75, 'dentil', 0.45, 0.3);
  for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) b.at(x + i * (a - 0.16), y + 3.2, z + j * (a - 0.16)).box('block', 0.5, 3.6, 0.5, 0, 1.8, 0, { tint: '#b9a88a', b: 0.03 });
  // clock room: four open arches under a flat roof
  const m = a - 0.35; for (const s of 'senw') { const [from, to] = SIDE[s](...q(m - 0.2)), L = Math.hypot(to[0] - from[0], to[1] - from[1]); kit.wall(b, { from, to, y0: y + 7, y1: y + 9.8, t: 0.4, tint: 'white', chip: 0.3, top: 'flat', openings: [L * 0.27, L * 0.73].map((at) => ({ at, w: 0.95, h: 1.9, sill: 0.35, arch: 'round' })) }); }
  b.at(x, y + 7, z).box('block', w - 0.2, 0.1, w - 0.2, 0, 0.03, 0, { tint: '#a08e72' }); belt(m, y + 9.55, 'plain', 0.3, 0.28); b.at(x, y + 9.9, z).box('block', w - 0.3, 0.16, w - 0.3, 0, 0, 0, { tint: '#b9a88a', b: 0.03 }); b.at(x, y + 9.95, z).geo('metal', new THREE.CylinderGeometry(0.03, 0.05, 3, 8), 0.9, 1.5, 0.9, { tint: '#6a6458', p: 0.6 });
  for (const [dx, dz, yaw] of [[0, a, 0], [-a, 0, -90], [a, 0, 90]]) face(b.at(x + dx, y + 5, z + dz, yaw), 1.38);
}
function face(p, r) {
  const disc = (R, d, z, tint, key = 'wall', o = {}) => p.geo(key, new THREE.CylinderGeometry(R, R, d, 40), 0, 0, z, { r: [90, 0, 0], tint, ...o }); disc(r + 0.14, 0.12, 0.05, '#8a7a5f', 'block'); disc(r, 0.1, 0.08, '#e0d6bd', 'wall', { p: 0.12 });
  const ink = { tint: '#2e2a26', p: 0.35 }; for (let i = 0; i < 12; i++) { const a = i * 30, k = i % 3 ? 0.2 : 0.36; p.sub(0, 0, 0.14, 0, 0, a).box('metal', i % 3 ? 0.07 : 0.12, k, 0.03, 0, r - 0.1 - k / 2, 0, ink); }
  p.sub(0, 0, 0.17, 0, 0, 118).box('metal', 0.12, r * 0.72, 0.03, 0, r * 0.27, 0, ink); p.sub(0, 0, 0.2, 0, 0, -42).box('metal', 0.08, r * 1.02, 0.03, 0, r * 0.4, 0, ink); disc(0.11, 0.06, 0.2, '#2e2a26', 'metal', { p: 0.35 });
}
/** index.js loads every zone-*.js: nothing to build here on its own */
export default () => {};
