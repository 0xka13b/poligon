// Top-down light map of the town: ground height, how much sky a spot sees, roofs, distance to the nearest wall. Every kit material reads it, so feet of walls
// get dirty, alleys and tunnels get dark and sand gathers in corners without anyone authoring it.
import * as THREE from 'three';
const STEP = 0.25, NONE = 60;
export function createTownMap() {
  const uniforms = { tBzMap: { value: null }, uBzMap: { value: new THREE.Vector4(0, 0, 0, 0) }, uBzLamp: { value: 0 }, uBzSun: { value: new THREE.Color(1, 0.9, 0.75) }, uBzTime: { value: 0 } };
  const walls = [], roofs = [], rects = [];
  const set = (d, w, h, x0, z0) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; uniforms.tBzMap.value?.dispose(); uniforms.tBzMap.value = t; uniforms.uBzMap.value.set(x0, z0, 1 / (w * STEP), 1 / (h * STEP)); };
  const H = THREE.DataUtils.toHalfFloat; set(new Uint16Array([H(0), H(1), H(NONE), H(2)]), 1, 1, 0, 0);
  return { uniforms,
    /** solid block of the plan: x, z ranges and top */
    rect(x0, x1, z0, z1, y1) { rects.push([x0, x1, z0, z1, y1]); }, reset() { walls.length = roofs.length = rects.length = 0; },
    /** wall footprint: segment a-b, half thickness, top height */
    wall(ax, az, bx, bz, r, y0, y1) { walls.push([ax, az, bx, bz, r, y0, y1]); },
    roof(x0, x1, z0, z1, y) { roofs.push([x0, x1, z0, z1, y]); },
    bake(bounds, ground) {
      const x0 = bounds.x[0] - 6, z0 = bounds.z[0] - 6, W = Math.ceil((bounds.x[1] - bounds.x[0] + 12) / STEP), D = Math.ceil((bounds.z[1] - bounds.z[0] + 12) / STEP), n = W * D, G = new Float32Array(n), T = new Float32Array(n).fill(-99), F = new Float32Array(n).fill(NONE), dist = new Float32Array(n).fill(2);
      for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) G[j * W + i] = ground(x0 + (i + 0.5) * STEP, z0 + (j + 0.5) * STEP);
      for (const [ax, az, bx, bz, r, y0, y1] of walls) {
        const R = r + 2, dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-6, i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - x0) / STEP)), i1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx) + R - x0) / STEP)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - R - z0) / STEP)), j1 = Math.min(D - 1, Math.ceil((Math.max(az, bz) + R - z0) / STEP));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + (i + 0.5) * STEP - ax, z = z0 + (j + 0.5) * STEP - az, t = Math.min(1, Math.max(0, (x * dx + z * dz) / L)), d = Math.hypot(x - dx * t, z - dz * t) - r, k = j * W + i; if (y0 > G[k] + 1.2) continue; if (d < dist[k]) dist[k] = Math.max(0, d); if (d < 0.05) T[k] = Math.max(T[k], y1); }
      }
      const R2 = 2 / STEP; for (const [a, b, c, d, y] of rects) { const i0 = Math.round((a - x0) / STEP), i1 = Math.round((b - x0) / STEP), j0 = Math.round((c - z0) / STEP), j1 = Math.round((d - z0) / STEP);
        for (let j = Math.max(0, j0 - R2); j < Math.min(D, j1 + R2); j++) for (let i = Math.max(0, i0 - R2); i < Math.min(W, i1 + R2); i++) { const k = j * W + i, e = Math.max(i0 - i, i - i1 + 1, 0), f = Math.max(j0 - j, j - j1 + 1, 0); if (!e && !f) T[k] = Math.max(T[k], y); if (y > G[k] + 0.35 || (!e && !f)) dist[k] = Math.min(dist[k], Math.hypot(e, f) * STEP); } }
      for (const [a, b, c, d, y] of roofs) for (let j = Math.max(0, Math.round((c - z0) / STEP)); j < Math.min(D, Math.round((d - z0) / STEP)); j++) for (let i = Math.max(0, Math.round((a - x0) / STEP)); i < Math.min(W, Math.round((b - x0) / STEP)); i++) { const k = j * W + i; if (y > G[k] + 1) F[k] = Math.min(F[k], y); }
      // sky visibility on a 1 m grid, 16 azimuths, cosine weighted
      const S = 4, w = Math.ceil(W / S), h = Math.ceil(D / S), V = new Float32Array(w * h), solid = new Uint8Array(w * h), AZ = Array.from({ length: 16 }, (_, i) => [Math.cos((i + 0.5) * Math.PI / 8), Math.sin((i + 0.5) * Math.PI / 8)]), ST = [0.5, 1, 1.5, 2, 2.7, 3.5, 4.5, 6, 8, 10.5, 13.5, 17];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const ci = Math.min(W - 1, i * S + 2), cj = Math.min(D - 1, j * S + 2), k = cj * W + ci, y = G[k] + 0.6; if (T[k] > y) { solid[j * w + i] = 1; continue; } let sum = 0;
        for (const [ax, az] of AZ) { let lo = 0, hi = 1e6, under = F[k] < NONE, d0 = 0.25; for (const d of ST) { const a = ci + Math.round(ax * d / STEP), b = cj + Math.round(az * d / STEP); if (a < 0 || b < 0 || a >= W || b >= D) break; const q = b * W + a; if (under) { if (F[q] < NONE) d0 = d; else { under = false; hi = (F[k] - y) / d0; } } lo = Math.max(lo, (Math.max(T[q], G[q]) - y) / d); } if (under) hi = 0; const s = (t) => t * t / (1 + t * t); sum += Math.max(0, s(hi) - s(lo)); }
        V[j * w + i] = sum / 16;
      }
      for (let pass = 0; pass < 3; pass++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (solid[j * w + i] === 1) { let s = 0, c = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const p = i + a, q = j + b; if (p >= 0 && q >= 0 && p < w && q < h && solid[q * w + p] !== 1) { s += V[q * w + p]; c++; } } if (c) { V[j * w + i] = s / c; solid[j * w + i] = 2; } }
      const out = new Uint16Array(n * 4); for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
        const k = j * W + i, u = Math.max(0, Math.min(w - 1.001, (i - 1.5) / S)), v = Math.max(0, Math.min(h - 1.001, (j - 1.5) / S)), a = u | 0, b = v | 0, f = u - a, g = v - b, q = b * w + a, q1 = Math.min(b + 1, h - 1) * w + a; // a covered cell must not borrow light from the street next door through the wall
        out[k * 4] = H(G[k]); out[k * 4 + 1] = H((V[q] * (1 - f) + V[q + 1] * f) * (1 - g) + (V[q1] * (1 - f) + V[q1 + 1] * f) * g); out[k * 4 + 2] = H(F[k]); out[k * 4 + 3] = H(dist[k]);
      } set(out, W, D, x0, z0);
    } };
}
