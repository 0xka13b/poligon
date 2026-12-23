import { LAYOUT as L } from './layout.js';
import { fbm2, smooth, invLerp } from '../core/math.js';
function segDist(px, pz, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); }
export function trenchDist(x, z) { if (x < 30 || x > 92 || z > -14 || z < -82) return 99; let d = 99; const P = L.trench.path; for (let i = 1; i < P.length; i++) d = Math.min(d, segDist(x, z, P[i - 1], P[i])); return d; }
const PADS = [[-26, 26, -60, 8], [-66, -28, -52, -12], [-46, 50, 8, 62]]; // x0,x1,z0,z1: graded flat (within 1 cm of y=0)
/** Analytic ground height in metres: the single source of truth for terrain mesh, physics and prop placement. */
export function groundHeight(x, z) {
  const d = -z, ax = Math.abs(x);
  // graded pads stay flat: firing line, base, near range, kill house
  let out = Infinity; for (const R of PADS) out = Math.min(out, Math.hypot(Math.max(R[0] - x, x - R[1], 0), Math.max(R[2] - z, z - R[3], 0)));
  const flat = 1 - smooth(invLerp(0, 30, out));
  let h = fbm2(x * 0.045, z * 0.045, 4, 3) * 0.55 * (1 - flat) + fbm2(x * 0.31, z * 0.31, 2, 9) * 0.05 * (1 - flat * 0.8);
  h += 40 * smooth(invLerp(330, 960, d));                                                 // long-range slope
  h += (90 + 70 * fbm2(x * 0.0032, z * 0.0032, 4, 21)) * smooth(invLerp(900, 1700, d));   // ridge
  const side = invLerp(115, 460, ax) + invLerp(75, 380, z); h += (34 + 46 * fbm2(x * 0.006, z * 0.006, 4, 33)) * smooth(Math.min(1, side));
  const B = L.sideBerms, bz = smooth(invLerp(-B.z[1], -B.z[1] + 14, d)) * (1 - smooth(invLerp(-B.z[0] - 20, -B.z[0], d)));
  if (bz > 0) { const k = 1 - Math.min(1, Math.abs(ax - B.x) / B.halfWidth); h += B.height * bz * smooth(k) * (1 + 0.18 * fbm2(x * 0.2, z * 0.12, 2, 5)); }
  for (const [cx, cz, r, dep] of L.craters) { const q = Math.hypot(x - cx, z - cz) / r; if (q < 1.7) h += q < 1 ? -dep * (1 - q * q) + dep * 0.22 * q ** 4 : dep * 0.22 * (1 - smooth((q - 1) / 0.7)); }
  const t = trenchDist(x, z), w = L.trench.width / 2;
  if (t < w + 2.4) h += t < w ? -L.trench.depth : t < w + 0.45 ? -L.trench.depth * (1 - smooth((t - w) / 0.45)) : 0.42 * (1 - smooth((t - w - 0.45) / 1.95));
  return h;
}
export function groundNormal(x, z, out, e = 0.25) { out.set(groundHeight(x - e, z) - groundHeight(x + e, z), 2 * e, groundHeight(x, z - e) - groundHeight(x, z + e)); return out.normalize(); }
