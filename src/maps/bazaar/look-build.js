// Architecture of the town: walls and what grows out of them. b = Batch, all options in metres and degrees; see kit.js for the documented API.
import { THREE, M4, D, panel, archCurve, archRise, mesh, rgb, mul, box } from './look-geo.js';
import { cyl, rod, ext } from '../../world/struct-kit.js';
export const TINTS = { sand: '#c9ad82', ochre: '#c0a174', cream: '#d3c29d', rose: '#c0a084', clay: '#a5835c', white: '#d8cfb9', stone: '#b9a88a', stoneDark: '#a08e72', blue: '#66797f', teal: '#637a72', green: '#68735a', red: '#7d4433', rust: '#7a5238', wood: '#ad9470', woodDark: '#5e4832', grey: '#8f8778' };
const MATS = { plaster: 'wall', brick: 'wall', block: 'block', wood: 'wood', metal: 'metal' };
export const tint = (t) => TINTS[t] ?? t;
const jit = (b, c, a = 0.1) => mul(tint(c), 1 + (b.R() - 0.5) * 2 * a);
export const seg = (from, to) => { const dx = to[0] - from[0], dz = to[1] - from[1], L = Math.hypot(dx, dz); return { L, dx: dx / L, dz: dz / L, yaw: Math.atan2(-dz, dx) / D }; };
const stoneOf = (mat) => (mat === 'plaster' || mat === 'brick' ? 'wall' : MATS[mat] ?? 'wall');

export function wall(b, { from, to, y0 = 0, y1, t = 0.4, mat = 'plaster', tint: c, chip, openings = [], back = true, top = 'worn', dado = null, solid = false, square = null, sink = Math.abs(y0) < 0.01 || openings.some((o) => o.blind && (o.sill ?? 0) < 0.06) ? 0.08 : 0 }) {
  const { L, dx, dz, yaw } = seg(from, to), key = MATS[mat], col = tint(c ?? (mat === 'block' ? 'stone' : 'sand')), R = b.R, u0 = from[0] * dx + from[1] * dz + (Math.abs(dx) > 0.5 ? from[1] * 0.37 : from[0] * 0.37), pen = b.at(from[0], 0, from[1], yaw);
  const yb = y0 - sink; // goes into the ground: hides the bevelled foot, and a niche at floor level needs wall under it to be cut from
  const holes = [], pts = [[0, yb]], ops = [...openings].sort((p, q) => p.at - q.at), worn = top === 'worn' && mat !== 'block' ? 0.022 : top === 'worn' ? 0.008 : 0;
  for (const o of ops) {
    const sill = y0 + (o.sill ?? 0), curve = archCurve(o.arch ?? 'flat', o.w, sill + o.h - archRise(o.arch ?? 'flat', o.w)).map(([x, y]) => [o.at + x, y]), a = o.at - o.w / 2, e = o.at + o.w / 2;
    if ((o.sill ?? 0) < 0.02 && !o.blind) pts.push([a, yb], ...curve.reverse(), [e, yb]);
    else holes.push({ pts: [[a, sill], ...curve.reverse(), [e, sill]].filter((q, i, A) => i === 0 || Math.hypot(q[0] - A[i - 1][0], q[1] - A[i - 1][1]) > 1e-4), blind: o.blind });
  }
  pts.push([L, yb]); const n = Math.max(1, Math.round(L / 0.7)); for (let i = 0; i <= n; i++) pts.push([L * (1 - i / n), y1 + (worn && i && i < n ? (R() - 0.65) * 2 * worn : 0)]);
  const clean = pts.filter((q, i) => { const r = pts[(i + 1) % pts.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-4; });
  pen.geo(key, panel(clean, holes, t, { b: mat === 'block' ? 0.016 : 0.024, u0, back, square, edge: 0.12, p: mat === 'plaster' ? chip ?? 0.3 : 0, q: mat === 'brick' ? 1 : 0 }), 0, 0, 0, { tint: col, uvo: false });
  if (dado) { // painted band, 6 mm proud of the front face, cut at the openings
    const P0 = pen.sub(0, 0, t / 2); let s = 0; const put = (a, e) => { if (e - a > 0.03) P0.geo('wall', panel([[a, y0], [e, y0], [e, y0 + dado.h], [a, y0 + dado.h]], [], 0.012, { b: 0.004, u0, back: false, p: Math.min(1, (chip ?? 0.3) + 0.12) }), 0, 0, 0, { tint: tint(dado.tint), uvo: false }); };
    for (const o of ops) if ((o.sill ?? 0) < dado.h) { put(s, o.at - o.w / 2); s = o.at + o.w / 2; } put(s, L);
  }
  for (const o of ops) {
    const f = { x: from[0] + dx * o.at, z: from[1] + dz * o.at, yaw, w: o.w, h: o.h, arch: o.arch }; const nx = -dz * t / 2, nz = dx * t / 2;
    if (o.window) windowBay(b, { ...f, x: f.x + nx, z: f.z + nz, y: y0 + (o.sill ?? 0), depth: o.blind ?? Math.min(t, 0.3), see: !o.blind, ...(o.window === true ? {} : o.window) });
    if (o.door) door(b, { ...f, ...(o.blind ? { x: f.x + nx * (1 - 2 * (o.blind - 0.07) / t), z: f.z + nz * (1 - 2 * (o.blind - 0.07) / t), solid: false } : {}), y: y0 + (o.sill ?? 0), ...(o.door === true ? {} : o.door) });
    if (o.trim) doorway(b, { ...f, y: y0 + (o.sill ?? 0), t, ...(o.trim === true ? {} : o.trim) });
  }
  b.kit.town.wall(from[0], from[1], to[0], to[1], t / 2, y0, y1);
  if (solid) solidWall(b, { from, to, y0, y1, t, openings: ops });
}
function solidWall(b, { from, to, y0, y1, t, openings }) {
  const { L, yaw } = seg(from, to), p = b.at(from[0], 0, from[1], yaw), put = (a, e, lo, hi) => { if (e - a > 0.02 && hi - lo > 0.02) p.collide(e - a, hi - lo, t, (a + e) / 2, (lo + hi) / 2, 0); }; let s = 0;
  for (const o of openings) { if (o.blind) continue; const a = o.at - o.w / 2, e = o.at + o.w / 2; put(s, a, y0, y1); put(a, e, y0 + (o.sill ?? 0) + o.h, y1); put(a, e, y0, y0 + (o.sill ?? 0)); s = e; } put(s, L, y0, y1);
}
/** a face of plan.js as a wall: same options as wall(), `at` of an opening counts from f.a, front = the room side */
export function face(b, f, { t, y1 = f.y1, openings = [], back = f.kind === 'parapet', ...o } = {}) {
  t ??= Math.min(f.thick, f.kind === 'wall' ? 0.5 : 0.5); const { L, dx, dz } = seg(f.a, f.b), e = f.ends.map((q) => (q ? t : 0)), k = t / 2, at = (p, s) => [p[0] + dx * s - f.n[0] * k, p[1] + dz * s - f.n[1] * k], w = { from: at(f.a, -e[0]), to: at(f.b, e[1]), t };
  wall(b, { ...w, y0: Math.min(...f.y0), y1, back, sink: 0.3, square: f.ends.map((q) => !q), openings: openings.map((q) => ({ ...q, at: q.at + e[0] })), top: f.kind === 'wall' ? 'worn' : 'flat', ...o });
  if (f.kind === 'parapet' && o.coping !== false) { const { yaw } = seg(f.a, f.b), n = Math.max(1, Math.round(L / 0.75)), p = b.at(f.a[0] - f.n[0] * k, y1 - 0.02, f.a[1] - f.n[1] * k, yaw); for (let i = 0; i < n; i++) p.box('block', L / n - 0.01, 0.075, t + 0.08, (i + 0.5) * L / n, 0.03, (b.R() - 0.5) * 0.012, { tint: jit(b, 'stone', 0.13), b: 0.018 }); }
}
/** place on a face of plan.js: s along it from f.a, y absolute; into the room */
export const onFace = (f, s, y, off = 0) => { const { dx, dz, yaw } = seg(f.a, f.b); return { x: f.a[0] + dx * s + f.n[0] * off, y, z: f.a[1] + dz * s + f.n[1] * off, yaw }; };
/** a floor of plan.js: flat, sloped or stairs; only the cells it owns. sand: see floor() */
export function ground(b, f, plan, { sand = f.surface === 'sand' ? 0.35 : -0.1, tint: c = [1, 1, 1] } = {}) {
  const y = f.y; if (y.steps) { const X = y.axis === 'x', up = y.b > y.a, w = X ? f.z[1] - f.z[0] : f.x[1] - f.x[0], run = X ? f.x[1] - f.x[0] : f.z[1] - f.z[0], cx = (f.x[0] + f.x[1]) / 2, cz = (f.z[0] + f.z[1]) / 2; return stairs(b, { x: X ? (up ? f.x[0] : f.x[1]) : cx, z: X ? cz : up ? f.z[0] : f.z[1], yaw: X ? (up ? -90 : 90) : up ? 180 : 0, y0: Math.min(y.a, y.b), y1: Math.max(y.a, y.b), w, run, n: y.steps }); }
  // the plan's floors are planes: big quads where a whole tile is owned, half-metre ones along the rims. 3 mm of overlap closes the T-junctions
  const C = 0.5, B = 4, own = (x, z) => plan.floorAt(x + C / 2, z + C / 2) === f, pos = [], uv = [], nor = [], idx = [], e = 0.003, H = (x, z) => plan.floorY(f, x, z), xm = (f.x[0] + f.x[1]) / 2, zm = (f.z[0] + f.z[1]) / 2, n = new THREE.Vector3(H(xm - 0.1, zm) - H(xm + 0.1, zm), 0.2, H(xm, zm - 0.1) - H(xm, zm + 0.1)).normalize(), sx = n.x / n.y, sz = n.z / n.y;
  const quad = (x0, x1, z0, z1) => { const o = pos.length / 3; for (const [x, z, i, j] of [[x0, z0, -e, -e], [x0, z1, -e, e], [x1, z0, e, -e], [x1, z1, e, e]]) { pos.push(x + i, H(x, z) - sx * i - sz * j, z + j); uv.push(x + i, -z - j); nor.push(n.x, n.y, n.z); } idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); };
  for (let z = f.z[0]; z < f.z[1]; z += B) for (let x = f.x[0]; x < f.x[1]; x += B) { const x1 = Math.min(f.x[1], x + B), z1 = Math.min(f.z[1], z + B); let all = true; for (let q = z; q < z1 && all; q += C) for (let p = x; p < x1; p += C) if (!own(p, q)) { all = false; break; }
    if (all) { quad(x, x1, z, z1); continue; } for (let q = z; q < z1; q += C) for (let p = x, s = null; p <= x1; p += C) { const on = p < x1 && own(p, q); if (on && s === null) s = p; if (!on && s !== null) { quad(s, p, q, q + C); s = null; } } }
  if (idx.length) b.push('floor', mesh(pos, uv, idx, nor), new M4(), { tint: tint(c), p: sand, surface: f.surface });
}
/** flat roofs of the solid blocks between the streets; without them the sun falls into the hollow behind the faces and leaks out at their feet */
export function tops(b, plan, { tint: c = 'clay' } = {}) {
  const pos = [], nor = [], uv = [], idx = []; for (const w of plan.WALLS) { if (w.kind !== 'wall') continue; const o = pos.length / 3, y = w.y1 - 0.04; for (const [x, z] of [[w.x[0], w.z[0]], [w.x[0], w.z[1]], [w.x[1], w.z[0]], [w.x[1], w.z[1]]]) { pos.push(x, y, z); nor.push(0, 1, 0); uv.push(x, -z); } idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  if (idx.length) b.push('wall', mesh(pos, uv, idx, nor), new M4(), { tint: tint(c), p: 0.1 });
}
/** place on a wall: s along it from `from`, y absolute, side 1 = front (on your right when walking from -> to), -1 = back */
export function onWall(w, s, y, side = 1, off = 0) { const { dx, dz, yaw } = seg(w.from, w.to), k = side * ((w.t ?? 0.4) / 2 + off); return { x: w.from[0] + dx * s - dz * k, y, z: w.from[1] + dz * s + dx * k, yaw: yaw + (side < 0 ? 180 : 0) }; }

export function arch(b, { from, to, y0 = 0, y1, t = 0.6, w, h, kind = 'round', mat = 'block', tint: c, chip, ring = true, solid = false }) {
  const { L } = seg(from, to); wall(b, { from, to, y0, y1, t, mat, tint: c, chip, solid, openings: [{ at: L / 2, w, h, arch: kind, trim: ring ? { stones: 'block', tint: 'stone' } : null }] });
}

export function doorway(b, { x, y = 0, z, yaw = 0, w, h, t = 0.4, arch: kind = 'flat', stones = 'block', tint: c = 'stone', both = true, jambs = true, proud = 0.03 }) {
  const rise = archRise(kind, w), spring = h - rise;
  for (const s of both ? [1, -1] : [1]) {
    const p = b.at(x, y, z, yaw).sub(0, 0, 0, s < 0 ? 180 : 0).sub(0, 0, t / 2 - 0.05), d = 0.05 + proud;
    if (stones === 'wood') { for (const q of [-1, 1]) p.box('wood', 0.12, h, d, q * (w / 2 + 0.06), h / 2, d / 2, { tint: jit(b, 'wood'), b: 0.008 }); p.box('wood', w + 0.5, 0.17, d + 0.02, 0, h + 0.085, d / 2, { tint: jit(b, 'woodDark'), b: 0.012 }); continue; }
    if (jambs) for (const q of [-1, 1]) { let yy = 0, i = 0; while (yy < spring - 0.05) { const hh = Math.min(spring - yy, 0.3 + (b.R() - 0.5) * 0.04), ww = i++ % 2 ? 0.2 : 0.32; p.box(stones, ww, hh - 0.008, d, q * (w / 2 + ww / 2 - 0.004), yy + hh / 2, d / 2, { tint: jit(b, c, 0.12), b: 0.014 }); yy += hh; } }
    if (kind === 'flat') { const n = 5, ww = (w + 0.5) / n; for (let i = 0; i < n; i++) p.box(stones, ww - 0.008, 0.3 + (i === 2 ? 0.05 : 0), d + (i === 2 ? 0.015 : 0), (i - 2) * ww, h + 0.15 + (i === 2 ? 0.02 : 0), d / 2, { tint: jit(b, c, 0.12), b: 0.014 }); continue; }
    const C = archCurve(kind, w, spring, 14), O = C.map((q, i) => { const a = C[Math.max(0, i - 1)], e = C[Math.min(C.length - 1, i + 1)], x = e[1] - a[1], y = a[0] - e[0], l = Math.hypot(x, y), k = 0.29 / Math.max(0.6, i && i < C.length - 1 ? (x * (q[1] - a[1]) + y * (a[0] - q[0])) / l / Math.hypot(q[0] - a[0], q[1] - a[1]) : 1); return i === 0 ? [q[0] + 0.29, q[1]] : i === C.length - 1 ? [q[0] - 0.29, q[1]] : [q[0] + x / l * k, q[1] + y / l * k]; }); 
    for (let i = 0; i < C.length - 1; i += 1) { const g = 0.004, l = (P, Q, k) => [P[0] + (Q[0] - P[0]) * k, P[1] + (Q[1] - P[1]) * k], q = [l(C[i], C[i + 1], g), l(C[i], C[i + 1], 1 - g), l(O[i], O[i + 1], 1 - g), l(O[i], O[i + 1], g)]; for (const [k, m] of [[0, 3], [1, 2]]) { const n = Math.hypot(q[k][0] - q[m][0], q[k][1] - q[m][1]) || 1; q[k] = [q[k][0] + (q[k][0] - q[m][0]) / n * 0.01, q[k][1] + (q[k][1] - q[m][1]) / n * 0.01]; } /* over the lip of the hole, or it shines through as notches */ q.reverse(); let A = 0; q.forEach((a, k) => { const e = q[(k + 1) % 4]; A += a[0] * e[1] - e[0] * a[1]; }); if (A < 0) q.reverse(); p.geo(stones, panel(q, [], d, { b: 0.01, back: false }), 0, 0, d / 2, { tint: jit(b, c, 0.13) }); }
  }
}

/** flush planks + ledges; origin at the hinge, leaf grows to +X, thickness centred on z = 0 */
function leaf(p, b, w, h, th, col, paint, { brace = true, iron = true, gap = 0.004, top = null, zs = 1 } = {}) {
  const n = Math.max(3, Math.round(w / 0.16)), pw = w / n, o = { surface: 'wood', thickness: 0.05, p: paint };
  for (let i = 0; i < n; i++) { const hh = top ? top((i + 0.5) * pw) : h - b.R() * 0.012; p.box('wood', pw - gap, hh, th * 0.55, (i + 0.5) * pw, hh / 2, 0, { ...o, tint: mul(col, 0.88 + b.R() * 0.24) }); }
  for (const y of h > 1.4 ? [0.22, h * 0.52, h - 0.26] : [0.12, h - 0.14]) { p.box('wood', w - 0.04, 0.13, th * 0.5, w / 2, y, zs * th * 0.5, { ...o, tint: mul(col, 0.94), b: 0.006 }); if (iron) { p.box('metal', w * 0.8, 0.045, 0.006, w * 0.4, y, -zs * (th * 0.3 + 0.002), { tint: '#4a443c', p: 0.75, thickness: 0.004 }); } }
  if (brace && h > 1.4) for (const [a, e] of [[0.28, h * 0.52 - 0.07], [h * 0.52 + 0.07, h - 0.33]]) { const l = Math.hypot(w - 0.16, e - a), an = Math.atan2(e - a, w - 0.16); p.geo('wood', box(l, 0.11, th * 0.42, 0.005), w / 2, (a + e) / 2, zs * th * 0.48, { ...o, tint: mul(col, 0.9), r: [0, 0, an / D] }); }
}
export function door(b, { x, y = 0, z, yaw = 0, w = 1, h = 2.1, leaves = w > 1.3 ? 2 : 1, open = 0, tint: c = 'blue', paint = 0.72, th = 0.06, frame = true, arch: kind = 'flat', solid = true }) {
  const p = b.at(x, y, z, yaw), op = Array.isArray(open) ? open : [open, open], lw = w / leaves - 0.012, col = rgb(tint(c)), fr = frame ? 0.07 : 0, H = h - 0.02 - fr;
  if (frame) { for (const s of [-1, 1]) p.box('wood', fr, h, 0.12, s * (w / 2 - fr / 2), h / 2, 0, { tint: mul(col, 0.85), p: paint * 0.9, b: 0.006 }); if (kind === 'flat') p.box('wood', w, fr, 0.12, 0, h - fr / 2, 0, { tint: mul(col, 0.85), p: paint * 0.9, b: 0.006 }); }
  const W = lw - fr / (leaves > 1 ? 1 : 0.5), C = kind === 'flat' ? null : archCurve(kind, w - 2 * fr, H - archRise(kind, w - 2 * fr)), topAt = (X) => { let m = H; for (let i = 0; i < C.length - 1; i++) { const a = C[i], e = C[i + 1]; if ((a[0] - X) * (e[0] - X) <= 0 && Math.abs(a[0] - e[0]) > 1e-5) m = a[1] + (e[1] - a[1]) * (X - a[0]) / (e[0] - a[0]); } return m - 0.01; };
  for (let i = 0; i < leaves; i++) {
    const s = i ? -1 : 1, q = p.sub(s * -(w / 2 - fr), 0.015, 0, i ? 180 + op[i] : -op[i]); // both leaves swing toward +Z for a positive angle
    leaf(q, b, W, H, th, col, paint, { zs: s, top: C ? (u) => topAt(s * (-(w / 2 - fr) + u)) : null });
    for (const zz of [-1, 1]) q.geo('metal', new THREE.TorusGeometry(0.045, 0.007, 5, 12), W - 0.1, 1.02, zz * (th * 0.8), { tint: '#3d3a35', p: 0.6, thickness: 0.004 });
    if (solid) q.collide(W, H, 0.08, W / 2, H / 2, 0);
  }
}

export function windowBay(b, { x, y = 1.2, z, yaw = 0, w = 0.9, h = 1.2, depth = 0.25, shutters = 'open', grille = 'bars', tint: c = 'blue', paint = 0.65, sill = true, lintel = true, applied = false, see = false, arch: kind = 'flat', stain = true }) {
  const p = b.at(x, y, z, yaw), R = b.R, col = rgb(tint(c)), zb = applied ? 0.012 : -depth, fr = 0.055, flat = kind === 'flat', spring = h - archRise(kind, w);
  if (!see) p.box('glow', w - 0.02, spring - 0.01, 0.01, 0, spring / 2, zb + 0.012, { tint: [0.018, 0.017, 0.016], thickness: 0.004 });
  if (!see && !flat) { const C = archCurve(kind, w - 0.02, spring); p.geo('glow', panel([[-w / 2 + 0.01, spring - 0.01], [w / 2 - 0.01, spring - 0.01], ...C.slice(1, -1)], [], 0.01, { b: 0, back: false }), 0, 0, zb + 0.012, { tint: [0.018, 0.017, 0.016] }); }
  const zf = zb + 0.05, W = (o) => ({ tint: mul(col, 0.86 + R() * 0.2), p: paint, b: 0.005, ...o });
  for (const s of [-1, 1]) p.box('wood', fr, spring, 0.07, s * (w / 2 - fr / 2), spring / 2, zf, W()); p.box('wood', w - 2 * fr, fr, 0.07, 0, fr / 2, zf, W()); if (flat) p.box('wood', w - 2 * fr, fr, 0.07, 0, h - fr / 2, zf, W()); p.box('wood', 0.045, spring - 2 * fr, 0.05, 0, spring / 2, zf, W()); p.box('wood', w - 2 * fr, 0.04, 0.045, 0, spring * 0.64, zf, W());
  const zg = applied ? 0.09 : -0.07, iron = { tint: '#4b463e', p: 0.55, thickness: 0.012 };
  if (grille === 'bars') { const n = Math.max(3, Math.round(w / 0.13)); for (let i = 1; i < n; i++) p.box('metal', 0.014, spring, 0.014, (i / n - 0.5) * w, spring / 2, zg, iron); for (const k of [0.18, 0.5, 0.82]) p.box('metal', w, 0.03, 0.007, 0, spring * k, zg + 0.009, iron); }
  if (grille === 'lattice') { const s = 0.11, n = Math.ceil((w + spring) / s); for (let k = 0; k < 2; k++) for (let i = 1; i < n; i++) { const o = i * s, a = [Math.max(0, o - spring), Math.min(spring, o)], e = [Math.min(w, o), Math.max(0, o - w)], l = Math.hypot(e[0] - a[0], e[1] - a[1]); if (l < 0.05) continue; const mx = (a[0] + e[0]) / 2 - w / 2; p.geo('wood', box(l, 0.02, 0.012), k ? -mx : mx, (a[1] + e[1]) / 2, zg + k * 0.012, { tint: mul(col, 0.95), p: paint, r: [0, 0, k ? 45 : -45], thickness: 0.012 }); } for (const s2 of [-1, 1]) p.box('wood', 0.045, spring, 0.05, s2 * (w / 2 - 0.022), spring / 2, zg, W()); for (const s2 of [0.022, spring - 0.022]) p.box('wood', w, 0.045, 0.05, 0, s2, zg, W()); }
  if (applied) { for (const s of [-1, 1]) p.box('wood', 0.09, h + 0.06, 0.09, s * (w / 2 + 0.03), h / 2, 0.045, W()); p.box('wood', w + 0.24, 0.1, 0.11, 0, h + 0.05, 0.05, W()); }
  if (shutters) { const lw = w / 2, A = { open: [168, 172], closed: [2, 3], ajar: [35 + R() * 40, 110 + R() * 40], one: [170, -1] }[shutters]; for (let i = 0; i < 2; i++) { if (A[i] < 0) continue; const q = p.sub((i ? 1 : -1) * w / 2, 0.01, 0.035 + (applied ? 0.09 : 0), i ? 180 + A[i] : -A[i]); leaf(q, b, lw - 0.006, spring - 0.02, 0.034, col, paint, { brace: false, iron: false, zs: i ? -1 : 1 }); } }
  if (lintel && !applied && flat) p.box('wood', w + 0.34, 0.13, 0.1, 0, h + 0.063, -0.028, { tint: jit(b, 'woodDark'), b: 0.012 });
  if (sill) p.box('block', w + 0.22, 0.075, 0.2, 0, -0.038, 0.0, { tint: jit(b, 'stone'), b: 0.014 });
  if (stain) for (const s of [-1, 1]) decal(b, 'drip' + (R() * 3 | 0), { frame: p, x: s * (w / 2 + 0.02), y: -0.075 - 0.45, z: 0.004, w: 0.34, h: 0.9, flip: R() < 0.5 });
}

export function parapet(b, { from, to, y0 = 0, h = 1, t = 0.3, mat = 'plaster', tint: c, chip = 0.35, coping = true, solid = false }) {
  const { L, yaw } = seg(from, to); wall(b, { from, to, y0, y1: y0 + h - (coping ? 0.07 : 0), t, mat, tint: c, chip, top: coping ? 'flat' : 'worn' });
  if (coping) { const p = b.at(from[0], y0 + h - 0.07, from[1], yaw), n = Math.max(1, Math.round(L / 0.75)), l = L / n; for (let i = 0; i < n; i++) p.box('block', l - 0.01, 0.085, t + 0.09, (i + 0.5) * l, 0.0425 + (b.R() - 0.5) * 0.008, (b.R() - 0.5) * 0.012, { tint: jit(b, 'stone', 0.13), b: 0.018 }); }
  if (solid) solidWall(b, { from, to, y0, y1: y0 + h, t, openings: [] });
}
export function stairs(b, { x, z, yaw = 0, y0 = 0, y1, w = 1.6, run, n: count, mat = 'block', tint: c = 'stone', cheeks = 0 }) {
  const rise = y1 - y0, n = count ?? Math.max(1, Math.round(rise / 0.18)), hh = rise / n, d = (run ?? n * 0.3) / n, p = b.at(x, y0, z, yaw), key = stoneOf(mat);
  for (let i = 0; i < n; i++) { const m = Math.max(1, Math.round(w / 1.1)), k = (i % 2) * 0.12; let a = -w / 2; for (let j = 0; j < m; j++) { const e = j === m - 1 ? w / 2 : -w / 2 + w * (j + 1) / m + k - 0.06; p.box(key, e - a - 0.006, hh + 0.05, d + 0.04, (a + e) / 2, (i + 1) * hh - (hh + 0.05) / 2 + (b.R() - 0.5) * 0.006, -(i + 0.5) * d, { tint: jit(b, c, 0.1), b: 0.02 }); a = e; } if (i) p.box(key, w - 0.02, i * hh, d, 0, i * hh / 2 - 0.02, -(i + 0.5) * d, { tint: tint(c) }); }
  if (cheeks) for (const s of [-1, 1]) for (let i = 0; i < n; i++) p.box(key, 0.22, (i + 1) * hh + cheeks, d + 0.002, s * (w / 2 + 0.11), ((i + 1) * hh + cheeks) / 2, -(i + 0.5) * d, { tint: tint(c) });
}
export function roof(b, { x, z, y, t = 0.22, beams = 'x', step = 0.65, tint: c = 'clay', edge = true, mat = 'plaster', shade = true }) {
  const w = x[1] - x[0], d = z[1] - z[0], p = b.at((x[0] + x[1]) / 2, y, (z[0] + z[1]) / 2), hole = { tint: tint(c), p: 0.12, b: 0.03 };
  p.geo(stoneOf(mat), box(w, t, d, 0.004), 0, t / 2, 0, hole);
  if (beams) { // poles carrying a mat of split palm ribs
    const alongX = beams === 'x', L = alongX ? w : d, S = alongX ? d : w, n = Math.max(1, Math.round(S / step)); p.box('wood', w, 0.02, d, 0, -0.01, 0, { tint: '#8a7048' });
    for (let i = 0; i <= n; i++) { const r = 0.062 + b.R() * 0.02, s = -S / 2 + 0.12 + (S - 0.24) * i / n, g = cyl(r, L, 7, 0, r * 0.88), u = g.attributes.uv; for (let k = 0; k < u.count; k++) { const a = u.getX(k); u.setXY(k, u.getY(k), a); } p.geo('wood', g, alongX ? 0 : s, -r - 0.012, alongX ? s : 0, { r: alongX ? [0, 0, 90] : [90, 0, 0], tint: jit(b, 'woodDark', 0.2) }); }
  }
  if (edge) for (const [a, e] of [[[x[0], z[0]], [x[1], z[0]]], [[x[1], z[0]], [x[1], z[1]]], [[x[1], z[1]], [x[0], z[1]]], [[x[0], z[1]], [x[0], z[0]]]]) { const q = seg(a, e); b.at(a[0], y + t, a[1], q.yaw).box(stoneOf(mat), q.L + 0.16, 0.12, 0.2, q.L / 2, 0.05, 0.03, { tint: tint(c), b: 0.035, p: 0.35 }); }
  if (shade) b.kit.town.roof(x[0], x[1], z[0], z[1], y);
}
export function beam(b, { from, to, size = [0.14, 0.16], round = 0, tint: c = 'woodDark', paint = 0 }) {
  const a = new THREE.Vector3(...from), e = new THREE.Vector3(...to), l = a.distanceTo(e), m = new M4().lookAt(a, e, Math.abs(e.y - a.y) > l * 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).setPosition(a.add(e).multiplyScalar(0.5)), g = round ? cyl(round, l, 8, 0, round * 0.92).rotateX(Math.PI / 2) : box(size[0], size[1], l, 0.012);
  if (round) { const u = g.attributes.uv; for (let k = 0; k < u.count; k++) { const q = u.getX(k); u.setXY(k, u.getY(k), q); } } b.push('wood', g, m, { tint: jit(b, c), p: paint, thickness: 0.12 });
}
export function cornice(b, { from, to, t = 0.4, y, side = 1, h = 0.26, depth = 0.14, kind = 'plain', mat = 'block', tint: c }) {
  const w = side > 0 ? { from, to } : { from: to, to: from }, { L, yaw } = seg(w.from, w.to), p = b.at(w.from[0], y, w.from[1], yaw).sub(0, 0, t / 2), key = stoneOf(mat), o = { tint: tint(c ?? (mat === 'block' ? 'stone' : 'cream')), p: mat === 'plaster' ? 0.25 : 0 };
  const prof = kind === 'round' ? [[-0.03, 0], [depth * 0.3, 0], [depth * 0.45, h * 0.3], [depth * 0.8, h * 0.55], [depth, h * 0.62], [depth, h * 0.94], [depth * 0.96, h], [-0.03, h]] : [[-0.03, 0], [depth * 0.36, 0], [depth * 0.36, h * 0.34], [depth * 0.62, h * 0.42], [depth * 0.62, h * 0.6], [depth, h * 0.68], [depth, h * 0.97], [depth * 0.95, h], [-0.03, h]];
  const g = ext(prof.map(([a, e]) => [a, e]), L + 0.02), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; // profile in (z, y), run along x
  for (let i = 0; i < P.count; i++) { const [X, Y, Z] = [P.getX(i), P.getY(i), P.getZ(i)], [a, e, f] = [N.getX(i), N.getY(i), N.getZ(i)]; P.setXYZ(i, -Z + L / 2, Y, X); N.setXYZ(i, -f, e, a); U.setXY(i, -Z, Y + X); } p.geo(key, g, 0, 0, 0, o);
  if (kind === 'dentil') { const n = Math.round(L / 0.3); for (let i = 0; i < n; i++) p.box(key, 0.15, h * 0.42, depth * 0.62, (i + 0.5) * L / n, h * 0.18, depth * 0.31, { ...o, b: 0.01 }); }
}
export function pilaster(b, { x, y = 0, z, yaw = 0, w = 0.5, h = 3, d = 0.14, mat = 'block', tint: c }) {
  const p = b.at(x, y, z, yaw), key = stoneOf(mat), o = { tint: tint(c ?? (mat === 'block' ? 'stone' : 'cream')), p: mat === 'plaster' ? 0.3 : 0, b: 0.02 };
  p.box(key, w, h, d + 0.04, 0, h / 2, d / 2 - 0.02, o); p.box(key, w + 0.12, 0.34, d + 0.1, 0, 0.17, d / 2, o); p.box(key, w + 0.1, 0.12, d + 0.09, 0, h - 0.24, d / 2, o); p.box(key, w + 0.18, 0.18, d + 0.14, 0, h - 0.09, d / 2, o);
}
/** heightfield floor: y = number or (x, z) => y */
export function floor(b, { x, z, y = 0, step = 1, sand = 0, tint: c = [1, 1, 1], surface = 'concrete', holes = null }) {
  const f = typeof y === 'function' ? y : () => y, nx = Math.max(1, Math.round((x[1] - x[0]) / step)), nz = Math.max(1, Math.round((z[1] - z[0]) / step)), pos = [], uv = [], idx = [], nor = [], e = 0.05, n = new THREE.Vector3(), X = (i) => x[0] + (x[1] - x[0]) * i / nx, Z = (j) => z[0] + (z[1] - z[0]) * j / nz;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const a = X(i), d = Z(j); pos.push(a, f(a, d), d); n.set(f(a - e, d) - f(a + e, d), 2 * e, f(a, d - e) - f(a, d + e)).normalize(); nor.push(n.x, n.y, n.z); uv.push(a, -d); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (holes?.(X(i + 0.5), Z(j + 0.5))) continue; const a = j * (nx + 1) + i, d = a + nx + 1; idx.push(a, d, a + 1, d, d + 1, a + 1); }
  b.push('floor', mesh(pos, uv, idx, nor), new M4(), { tint: tint(c), p: sand, surface });
}
/** flat print on a wall (or on the ground with flat:true) */
export function decal(b, name, { frame = null, x = 0, y = 0, z = 0, yaw = 0, w = 0.5, h, rot = 0, flat = false, flip = false, tint: c = [1, 1, 1], a = 1 }) {
  const r = b.kit.atlas.rects[name]; if (!r) { console.warn(`[bazaar kit] no decal "${name}"`); return; } const p = frame ? frame.sub(x, y, z) : b.at(x, y, z, yaw); (flat ? p.sub(0, 0.012, 0, 0, -90) : p.sub(0, 0, 0.003)).sub(0, 0, 0, 0, 0, rot).quad('decal', r, w, h ?? w / r[4], 0, 0, 0, { tint: tint(c), p: a, flip });
}
export { MATS, stoneOf, jit, rod, leaf };
