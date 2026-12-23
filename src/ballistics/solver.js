import { rk4, dragTable, dragFactor } from './drag.js';
// Solver frame: +x along the sight line, +y up, +z to the right. The muzzle sits sightHeight below the origin.
const s = new Float64Array(6), H = 1 / 240, calm = { x: 0, y: 0, z: 0 };
/** Height above the sight line at distance D for a launch angle, or NaN when the bullet never gets there. */
function heightAt(stats, angle, D, sh, T, K) {
  s[0] = 0; s[1] = -sh; s[2] = 0; s[3] = stats.mv * Math.cos(angle); s[4] = stats.mv * Math.sin(angle); s[5] = 0;
  for (let i = 0; i < 2400; i++) { const x = s[0], y = s[1]; rk4(s, H, calm, T, K); if (s[0] >= D) return y + (s[1] - y) * (D - x) / (s[0] - x); if (s[3] < 12) break; }
  return NaN;
}
const memo = new Map();
/** Bore elevation in radians above the sight line that puts the bullet on it at zeroM. NaN if out of reach. */
export function solveZero(stats, zeroM = 100, sightHeightM = 0.05) {
  const D = Math.max(1, zeroM), a = stats.ammo, key = `${stats.mv.toFixed(2)}|${a.bc}|${a.drag}|${D}|${sightHeightM.toFixed(5)}`; let v = memo.get(key); if (v !== undefined) return v;
  const T = dragTable(a), K = dragFactor(a); v = Math.atan2(sightHeightM, D);
  for (let i = 0; i < 12; i++) { const y = heightAt(stats, v, D, sightHeightM, T, K); if (!Number.isFinite(y)) { v = i ? NaN : 0.12; if (i) break; continue; } v -= y / D; if (Math.abs(y) < 1e-6) break; }
  if (memo.size > 400) memo.clear(); memo.set(key, v); return v;
}
/**
 * Table along the sight line. drop: metres relative to the line of sight, negative = below; windage: metres, + = right.
 * wind: crosswind in m/s (+ blows to the right) or {cross, tail}. angle overrides the zero solution.
 */
export function trajectory(stats, { zero = stats.zero ?? 100, sightHeight = 0.05, wind = 0, max = 800, step = 25, angle } = {}) {
  const T = dragTable(stats.ammo), K = dragFactor(stats.ammo), el = angle ?? solveZero(stats, zero, sightHeight), m = stats.ammo.mass, out = [];
  if (!Number.isFinite(el)) return out;
  const w = typeof wind === 'number' ? { x: 0, y: 0, z: wind } : { x: wind.tail ?? 0, y: 0, z: wind.cross ?? 0 };
  s[0] = 0; s[1] = -sightHeight; s[2] = 0; s[3] = stats.mv * Math.cos(el); s[4] = stats.mv * Math.sin(el); s[5] = 0;
  const put = (d, y, z, v, t) => out.push({ d, drop: y, windage: z, v, energy: 0.5 * m * v * v, t }); put(0, -sightHeight, 0, stats.mv, 0);
  let t = 0, v = stats.mv, next = step;
  for (let i = 0; i < 4800 && next <= max + 1e-6; i++) {
    const x0 = s[0], y0 = s[1], z0 = s[2], v0 = v; rk4(s, H, w, T, K); v = Math.hypot(s[3], s[4], s[5]);
    while (next <= max + 1e-6 && s[0] >= next) { const f = (next - x0) / (s[0] - x0); put(next, y0 + (s[1] - y0) * f, z0 + (s[2] - z0) * f, v0 + (v - v0) * f, t + H * f); next += step; }
    t += H; if (s[3] < 12) break;
  }
  return out;
}
