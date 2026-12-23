// Shell-damaged two-storey brick house. The -Z and -X walls stand; the opposite corner is blown out. Upper floor reached by a concrete flight.
import { THREE, rng, box, cyl, slab, pipe, heap, wallMat, hash3, tf, mat4 } from './battle-kit.js';
import { fbm2, noise1, clamp } from '../core/math.js';
const CW = 0.125, CH = 0.075, TH = 0.38; // half brick, one course
/** Wall from a brick grid. solid(u,v) decides whole bricks, so every broken edge is toothed. frame: mat4 mapping (u, v, depth) -> local. */
function brickWall(b, L, H, solid, frame, tint, colH = true) {
  const nx = Math.round(L / CW), ny = Math.round(H / CH), S = new Uint8Array(nx * ny), at = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && S[j * nx + i];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const br = Math.floor((i + (j & 1)) / 2) * 2 - (j & 1) + 1; S[j * nx + i] = solid(clamp(br * CW, 0.01, L - 0.01) + (hash3(br, j, L) - 0.5) * 0.34, (j + 0.5) * CH, i * CW + CW / 2) ? 1 : 0; }
  for (let k = 0; k < 2; k++) for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) if (S[j * nx + i] && !at(i, j - 1) && (!at(i, j + 1) || !at(i + 1, j) || !at(i - 1, j))) S[j * nx + i] = 0; // nothing hangs in the air by one course
  const d = [], q = (a, b2, c, e) => d.push(...a, ...b2, ...c, ...a, ...c, ...e), t = TH / 2, used = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!S[j * nx + i]) continue;
    const x0 = i * CW, x1 = x0 + CW, y0 = j * CH, y1 = y0 + CH;
    if (!at(i - 1, j)) q([x0, y0, -t], [x0, y0, t], [x0, y1, t], [x0, y1, -t]); if (!at(i + 1, j)) q([x1, y0, t], [x1, y0, -t], [x1, y1, -t], [x1, y1, t]);
    if (!at(i, j + 1)) q([x0, y1, t], [x1, y1, t], [x1, y1, -t], [x0, y1, -t]); if (j && !at(i, j - 1)) q([x0, y0, -t], [x1, y0, -t], [x1, y0, t], [x0, y0, t]);
    if (used[j * nx + i]) continue; let w = 1, h = 1; const free = (a, c) => at(a, c) && !used[c * nx + a]; while (w < 16 && free(i + w, j)) w++; for (; h < 16; h++) { let ok = 1; for (let k = 0; k < w; k++) if (!free(i + k, j + h)) { ok = 0; break; } if (!ok) break; }
    for (let c = 0; c < h; c++) for (let k = 0; k < w; k++) used[(j + c) * nx + i + k] = 1; const X1 = x0 + w * CW, Y1 = y0 + h * CH;
    q([x0, y0, t], [X1, y0, t], [X1, Y1, t], [x0, Y1, t]); q([X1, y0, -t], [x0, y0, -t], [x0, Y1, -t], [X1, Y1, -t]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d), 3)); g.computeVertexNormals();
  const p = g.attributes.position.array, n = g.attributes.normal.array, uv = new Float32Array(p.length / 3 * 2); for (let i = 0; i < p.length / 3; i++) { const ax = Math.abs(n[i * 3]), ay = Math.abs(n[i * 3 + 1]); uv[i * 2] = ax > 0.5 ? p[i * 3 + 2] : p[i * 3]; uv[i * 2 + 1] = ay > 0.5 ? p[i * 3 + 2] : p[i * 3 + 1]; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  b.push(frame); b.add(g, wallMat(), { surface: 'concrete', thickness: 0.12, tint });
  if (colH) { // colliders: vertical runs in 0.5 m columns, equal neighbours fused
    const runs = [], cw = 4; for (let i = 0; i < nx; i += cw) { let s = -1; for (let j = 0; j <= ny; j++) { let k = 0; for (let c = 0; c < cw; c++) k += at(i + c, j) ? 1 : 0; const on = k >= 2; if (on && s < 0) s = j; if (!on && s >= 0) { if (j - s > 3) { const y0 = s * CH, y1 = j * CH, pr = runs.find((r) => Math.abs(r.x1 - i * CW) < 1e-3 && Math.abs(r.y0 - y0) < 0.3 && Math.abs(r.y1 - y1) < 0.45); if (pr) pr.x1 = (i + cw) * CW; else runs.push({ x0: i * CW, x1: (i + cw) * CW, y0, y1 }); } s = -1; } } }
    for (const r of runs) b.col([(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0], [(r.x1 - r.x0) / 2, (r.y1 - r.y0) / 2, TH / 2]);
  }
  b.pop();
}
export function buildHouse(ctx, b, cx, cz, { bricks, chunks }) {
  const G = ctx.world.groundHeight, r = rng(1943), W = 10, L = 8, F2 = 3.05; let y0 = -99; for (let x = -W / 2; x <= W / 2; x++) for (let z = -L / 2; z <= L / 2; z++) y0 = Math.max(y0, G(cx + x, cz + z)); y0 += 0.06;
  b.push([cx, y0, cz]);
  let cu = 0; // exact cell centre: window reveals are cut straight, only broken edges are toothed
  const win = (u, v, u0, w, v0, h, k = 0) => Math.abs(cu - u0) < w / 2 + (k && v > v0 + h ? rag(v * 2, 8, 0.5) : 0) && v > v0 && v < v0 + h + k; // k: lintel blown out
  const rag = (u, s, a = 0.55) => (noise1(u * 1.3, s) * 0.6 + noise1(u * 3.7, s + 3) * 0.3 + noise1(u * 9, s + 5) * 0.12) * a;
  const hole = (u, v, cu, cv, R, s) => { const a = Math.atan2(v - cv, u - cu); return Math.hypot(u - cu, (v - cv) * 1.1) < R * (1 + 0.28 * noise1(a * 1.7 + 9, s) + 0.16 * noise1(a * 5, s + 2)); };
  const tint = (pl, soot) => (x, y, z) => { const v = y - y0; let s = 0; for (const [sx, sz, sv] of soot) s = Math.max(s, clamp(1 - Math.hypot((x - cx - sx) * 1.4, (z - cz - sz) * 1.4, Math.max(0, sv - v) * 2.2, Math.max(0, v - sv) * 0.62) / 1.5)); return [pl, s, y0]; };
  // -Z facade: whole at the west end, ripped down towards the east
  brickWall(b, W, 7.1, (u, v, c) => (cu = c, v < 6.35 - Math.max(0, u - 5.6) ** 1.35 * 0.72 + rag(u, 4) && !win(u, v, 1.75, 1.1, 0.95, 1.4) && !win(u, v, 4.6, 1.1, 0.95, 1.4) && !win(u, v, 7.6, 1.1, 0.95, 1.4, 0.4) && !win(u, v, 1.75, 1.1, F2 + 0.95, 1.4) && !win(u, v, 4.6, 1.1, F2 + 0.95, 1.4, 0.3) && !win(u, v, 7.6, 1.1, F2 + 0.95, 1.4, 3) && !hole(u, v, 3.2, 2.45, 0.42, 7)), mat4([-W / 2, 0, -L / 2 + TH / 2]), tint(0.62, [[-3.25, -4, 2.4], [-0.4, -4, 5.6]]));
  // -X gable side, facing the range: shell hole through the upper storey
  brickWall(b, L - TH, 8.4, (u, v, c) => { cu = c; const g = 6.35 + Math.max(0, 1.9 - Math.abs(u - 3.8) * 0.55); return v < g - Math.max(0, 1.5 - u) * 1.3 - Math.max(0, u - 5.1) * 0.35 + rag(u, 11, 0.8) && !win(u, v, 2.1, 1.05, 0.95, 1.4) && !win(u, v, 5.6, 1.05, 0.95, 1.4) && !win(u, v, 5.6, 1.05, F2 + 0.95, 1.4) && !hole(u, v, 2.35, 4.75, 1.05, 21) && !hole(u, v, 3.9, 0.7, 0.35, 5); }, mat4([-W / 2 + TH / 2, 0, L / 2], [0, 90, 0]), tint(0.66, [[-5, -1.6, 5.6], [-5, 1.6, 6]]));
  // +Z rear wall: door, stump of the rest. +X wall: ankle-high remains and one pier
  brickWall(b, W - TH, 5.6, (u, v, c) => (cu = c, v < (u < 2.3 ? 4.9 - u * 0.5 : u < 4.3 ? 2.95 - (u - 2.3) * 0.25 : 1.6 - (u - 4.3) * 0.28) + rag(u, 31, 0.9) && !win(u, v, 2.55, 1.15, -1, 3.12)), mat4([-W / 2 + TH, 0, L / 2 - TH / 2]), tint(0.5, []));
  brickWall(b, L - TH, 4.4, (u, v, c) => (cu = c, v < (u > 6.3 ? 3.6 - (7.6 - u) * 0.6 : 0.55 + 0.4 * Math.max(0, u - 4.5)) + rag(u, 41, 0.9)), mat4([W / 2 - TH / 2, 0, L / 2], [0, 90, 0]), tint(0.42, []));
  // foundation, ground floor
  b.add(box(W + 0.12, 1.2, L + 0.12, [0, -0.585, 0]), 'concreteDirty', { tint: 0.78 }); b.col([0, -0.58, 0], [W / 2, 0.6, L / 2]);
  for (const [z, h] of [[L / 2 + 0.35, 0.18]]) { b.add(box(1.5, 0.5, 0.7, [-2.05, h - 0.25 - 0.17, z]), 'concreteDirty', { tint: 0.8 }); b.col([-2.05, h - 0.42, z], [0.75, 0.25, 0.35]); }
  // upper slab: hollow-core panels, broken along a ragged diagonal, rebar combing out of the edge
  const edge = []; for (let i = 0; i <= 16; i++) { const t = i / 16; edge.push([3.9 - t * 4.7 + (hash3(i, 1, 1) - 0.5) * 0.5, -3.62 + t * 4.15 + (hash3(i, 2, 1) - 0.5) * 0.45]); }
  const poly = [[-4.62, -3.62], ...edge, [-0.95, 0.75], [-3.15, 0.75], [-3.15, -1.72], [-4.62, -1.72]]; b.add(slab(poly, F2 - 0.24, F2), 'concreteDirty', { tint: (x, y, z, nx, ny) => { const k = ny < -0.5 ? 0.62 : 0.85; return [k, k, k]; } });
  for (let i = 0; i < 5; i++) b.add(box(0.03, 0.012, 4, [-4.62 + 1.2 * (i + 1) - 0.4, F2 - 0.243, -1.55 - i * 0.12]), 'charred', { shoot: false, tint: 0.7 });
  for (let i = 0; i < 26; i++) { const t = r(), k = Math.min(15, Math.floor(t * 16)), [ex, ez] = edge[k], n = [0.66, 0.75], l = r.range(0.3, 1.1), dr = r.range(0.15, 0.7), sw = r.range(-0.3, 0.3); b.add(pipe([[ex - n[0] * 0.2, F2 - 0.16, ez - n[1] * 0.2], [ex + n[0] * l * 0.4, F2 - 0.16 + r.range(-0.03, 0.05), ez + n[1] * l * 0.4], [ex + n[0] * l * 0.8 + sw * 0.4, F2 - 0.16 - dr * 0.35, ez + n[1] * l * 0.8], [ex + n[0] * l + sw, F2 - 0.16 - dr, ez + n[1] * l]], 0.007, { rad: 4, seg: 6 }), 'rust', { shoot: false, tint: 0.7 }); }
  // slab colliders: strips in x, clipped to the broken edge
  for (let x = -4.6; x < 3.6; x += 0.8) { const m = x + 0.4, z1 = m < -3.15 ? -1.72 : Math.min(0.75, -3.62 + clamp((3.9 - m) / 4.7) * 4.15 - 0.1); if (z1 > -3.4) b.col([m, F2 - 0.12, (-3.62 + z1) / 2], [0.4, 0.12, (z1 + 3.62) / 2]); }
  // hanging slab fragment
  b.add(tf(slab([[0, -1.3], [1.7, -1.1], [1.5, 0.4], [0.9, 1.0], [0, 0.8]], -0.11, 0.11), [1.75, F2 - 0.55, 0.35], [14, -42, -56]), 'concreteDirty', { tint: 0.72 });
  // stairs along the west wall, rising to -Z
  const N = 16, rise = F2 / N, run = 0.27, sz = 2.65; for (let i = 0; i < N; i++) { const z = sz - i * run - run / 2, y = (i + 1) * rise; b.add(box(1.35, rise, run + 0.01, [-3.92, y - rise / 2, z], undefined, { jit: 0.008, seed: i }), 'concrete', { tint: 0.8 }); b.col([-3.92, y - 0.12, z], [0.68, 0.12, run / 2 + 0.02]); }
  { const len = N * run, a = Math.atan2(rise, run) * 180 / Math.PI; b.add(box(1.2, 0.16, Math.hypot(len, F2) - 0.2, [-3.92, F2 / 2 - 0.14, sz - len / 2], [a, 0, 0]), 'concreteDirty', { tint: 0.7 }); b.add(pipe([[-3.2, 0.1, 2.5], [-3.2, 1.0, 2.48], [-3.18, 2.1, 0.95], [-3.1, 2.95, -0.2], [-2.9, 3.05, -0.7], [-2.4, 3.3, -1.0]], 0.02, { rad: 5 }), 'rust', { tint: 0.8 }); for (let i = 0; i < 6; i++) b.add(cyl(0.009, 0.009, 0.95, { seg: 5, p: [-3.2, 0.55 + i * 0.4, 2.4 - i * 0.53], r: [r.range(-7, 7), 0, r.range(-9, 9)] }), 'rust', { shoot: false, tint: 0.8 }); }
  b.col([-3.2, F2 / 2 - 0.4, -0.2], [0.03, 0.9, 1.1]);
  // window lintels, sills, splintered frames
  for (const [u, v, ax] of [[1.75, 0.95, 0], [4.6, 0.95, 0], [7.6, 0.95, 0], [1.75, F2 + 0.95, 0], [4.6, F2 + 0.95, 0], [2.1, 0.95, 1], [5.6, 0.95, 1], [5.6, F2 + 0.95, 1]]) {
    b.with(ax ? [-W / 2 + TH / 2, 0, L / 2 - u] : [-W / 2 + u, 0, -L / 2 + TH / 2], [0, ax ? 90 : 0, 0], () => {
      if (!(ax === 0 && u === 7.6) && !(ax === 0 && u === 4.6 && v > 3)) b.add(box(1.5, 0.14, TH + 0.015, [0, v + 1.47, 0]), 'concrete', { tint: 0.75 }); b.add(box(1.25, 0.055, TH + 0.12, [0, v + 0.0, ax ? -0.03 : -0.03], [0, 0, r.range(-1, 1)]), 'concrete', { tint: 0.7 });
      const o = { tint: [0.95, 0.92, 0.85], thickness: 0.02 }; b.add(box(0.06, 1.36, 0.07, [-0.5, v + 0.72, 0]), 'timber', o); if (r() < 0.7) b.add(box(0.06, 1.3, 0.07, [0.5, v + 0.7, 0.02], [0, 0, r.range(-3, 3)]), 'timber', o); if (r() < 0.6) b.add(box(0.045, 1.1, 0.05, [0.06, v + 0.6, 0.02], [r.range(-8, 8), 0, r.range(-24, 24)]), 'timber', o); if (r() < 0.6) b.add(box(1.0, 0.06, 0.06, [0, v + 1.33, 0], [0, 0, r.range(-7, 1)]), 'timber', o);
    }); }
  // roof: burnt rafters, wall plate, collapsed purlins, a flap of tin sheet
  const ch = { tint: (x, y, z) => { const k = 0.7 + 0.6 * fbm2(x * 5, (y + z) * 5); return [k, k, k]; }, thickness: 0.08 }; b.add(box(5.6, 0.13, 0.15, [-2.05, 6.42, -3.82], [0, 0, -0.6]), 'charred', ch);
  for (let i = 0; i < 6; i++) { const x = -4.55 + i * 0.95, l = [4.6, 4.7, 3.1, 4.0, 1.9, 1.2][i], a = 27; b.add(tf(box(0.075, 0.16, l, [0, 0, l / 2 - 0.45], undefined, { jit: 0.012, seed: i }), [x, 6.45, -3.75], [-a + r.range(-2, 2), r.range(-3, 3), r.range(-3, 3)]), 'charred', ch); }
  b.add(box(3.1, 0.1, 0.09, [-3.1, 7.35, -1.95], [0, 2, -2]), 'charred', ch); b.add([tf(box(0.09, 0.15, 5.2, [0, 0, 0]), [1.1, 1.75, -0.9], [36, 28, 6]), tf(box(0.09, 0.15, 4.4), [2.5, 1.05, 1.2], [-21, 65, 4]), tf(box(0.08, 0.14, 3.6), [-1.2, 4.2, -1.6], [28, 74, 8])], 'charred', ch);
  { const g = new THREE.PlaneGeometry(2.3, 1.5, 32, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * 44) * 0.018 + 0.2 * Math.sin(x * 1.2 + y) * y + 0.1 * x * x); } const q = g.toNonIndexed(); q.computeVertexNormals(); q.applyMatrix4(mat4([-3.6, 6.95, -2.95], [-117, 4, 0])); const back = q.clone(), bp = back.attributes.position.array, sw = (A, n) => { for (let i = 0; i < A.length; i += n * 3) for (let c = 0; c < n; c++) { const t = A[i + n + c]; A[i + n + c] = A[i + 2 * n + c]; A[i + 2 * n + c] = t; } }; sw(bp, 3); sw(back.attributes.uv.array, 2); const N0 = back.attributes.normal.array; for (let i = 0; i < N0.length; i++) N0[i] *= -1; b.add([q, back], 'rust', { thickness: 0.0008, tint: 0.95 }); }
  // interior: radiator, stove, table, upstairs sandbags are placed by the caller
  for (let i = 0; i < 9; i++) b.add(box(0.05, 0.55, 0.14, [-3.68 + i * 0.075, 0.42, -3.52]), 'metalPainted', { thickness: 0.01, tint: [1.5, 1.5, 1.45] }); b.add([box(1.2, 0.04, 0.7, [-0.4, 0.42, -2.6], [4, 24, 17]), box(0.05, 0.7, 0.05, [-0.9, 0.35, -2.7], [0, 0, 10])], 'timber', { tint: 0.8 });
  b.pop();
  // rubble: heaps where the corner fell, bricks and chunks scattered on them
  const RB = [[cx + 3.4, cz + 2.2, 3.4, 3.0, 1.35, 0.4], [cx + 5.6, cz - 1.0, 2.4, 3.4, 0.75, 0.1], [cx + 1.0, cz - 5.0, 3.6, 1.5, 0.5, 0], [cx - 6.0, cz - 0.7, 1.4, 2.4, 0.5, 0], [cx + 1.2, cz + 4.9, 2.6, 1.5, 0.55, 0]];
  RB.forEach(([x, z, rx, rz, h, yaw], i) => {
    const inside = Math.abs(x - cx) < 4.5 && Math.abs(z - cz) < 3.6, base = inside ? y0 + 0.02 : 0, ctx2 = inside ? { world: { groundHeight: () => base } } : ctx, g = heap(ctx2, x, z, rx, rz, h, { yaw, seed: i + 3, seg: 22, rings: 7, rough: 0.26 }); b.add(g, 'gravel', { surface: 'gravel', tint: (X, Y, Z) => { const k = 0.75 + 0.5 * fbm2(X * 2.2, Z * 2.2, 3); return [k * 1.12, k * 0.93, k * 0.82]; } });
    const yAt = (X, Z) => { const dx = X - x, dz = Z - z, c = Math.cos(yaw), s = Math.sin(yaw), q = Math.min(1, Math.hypot((dx * c - dz * s) / rx, (dx * s + dz * c) / rz)); return (inside && q < 1 ? base : G(X, Z)) + h * (1 - q * q) ** 1.3; };
    const n = Math.round(rx * rz * (h > 0.6 ? 85 : 50)); for (let k = 0; k < n; k++) { const a = r() * 6.28, q = r() ** 0.6 * 1.2, X = x + Math.cos(a) * rx * q, Z = z + Math.sin(a) * rz * q, y = Math.max(yAt(X, Z), G(X, Z)), t = r.range(0.7, 1.15), f = r() < 0.4 ? r.range(0.4, 0.7) : 1; bricks.add(mat4([X, y + 0.02, Z], [r.range(-50, 50), r.range(0, 360), r.range(-50, 50)], [f, 1, 1]), r() < 0.2 ? [t * 1.5, t * 1.7, t * 1.7] : [t, t * r.range(0.85, 1), t * 0.95]); if (k % 5 === 0) chunks.add(mat4([X + r.range(-0.3, 0.3), y + 0.04, Z + r.range(-0.3, 0.3)], [r() * 360, r() * 360, r() * 360], r.range(0.08, 0.3) * (1.1 - q * 0.5)), r.range(0.65, 0.95)); }
    if (h > 0.6) for (let k = 0; k < 7; k++) { const a = r() * 6.28, X = x + Math.cos(a) * rx * 0.5 * r(), Z = z + Math.sin(a) * rz * 0.5 * r(); b.add(box(r.range(0.6, 1.3), 0.18, r.range(0.5, 1.0), [X, yAt(X, Z) + 0.05, Z], [r.range(-35, 35), r.range(0, 360), r.range(-28, 28)], { jit: 0.06, seed: k + i * 9 }), 'concreteDirty', { tint: r.range(0.7, 0.9) }); const l = r.range(0.5, 1.2); b.add(pipe([[X, yAt(X, Z), Z], [X + 0.1, yAt(X, Z) + l * 0.5, Z + 0.05], [X + r.range(-0.5, 0.5), yAt(X, Z) + l, Z + r.range(-0.5, 0.5)]], 0.007, { rad: 4, seg: 5 }), 'rust', { shoot: false, tint: 0.7 }); }
    for (const [f, k] of [[0.72, 0.42], [0.42, 0.8]]) ctx.world.addCollider({ center: [x, (inside ? base : G(x, z)) + h * k / 2 - 0.1, z], half: [rx * f, h * k / 2 + 0.1, rz * f], yaw });
  });
  return { y0, floor2: y0 + F2 };
}
