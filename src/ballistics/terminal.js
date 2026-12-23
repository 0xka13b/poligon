// What happens when a projectile meets a surface. Game-tuned, driven by ammo.pen (metres of mild steel at the muzzle).
import { clamp, smooth } from '../core/math.js';
// k: metres of the material worth one metre of mild steel. crit: steepest grazing angle (deg) that can still skip. keep: speed kept by a skip.
// lift: outgoing / incoming grazing angle (soft ground kicks up, steel sheds the bullet along the plate). rough: scatter (rad)
const S = {
  steel:    { k: 1,   crit: 27, keep: 0.72, lift: 0.35, rough: 0.05 },
  ar500:    { k: 0.27, crit: 27, keep: 0.72, lift: 0.35, rough: 0.05 }, // hardened target plate: only a .338 core gets through, and only while it is fast
  metal:    { k: 1,   crit: 20, keep: 0.74, lift: 0.5,  rough: 0.06 },
  concrete: { k: 5,   crit: 21, keep: 0.62, lift: 0.7,  rough: 0.09 },
  gravel:   { k: 8,   crit: 15, keep: 0.52, lift: 1.2,  rough: 0.16 },
  dirt:     { k: 16,  crit: 10, keep: 0.55, lift: 1.35, rough: 0.10 },
  grass:    { k: 18,  crit: 9,  keep: 0.52, lift: 1.35, rough: 0.10 },
  sand:     { k: 14,  crit: 7,  keep: 0.45, lift: 1.3,  rough: 0.09 },
  sandbag:  { k: 14,  crit: 5,  keep: 0.4,  lift: 1.2,  rough: 0.10 },
  water:    { k: 70,  crit: 7,  keep: 0.7,  lift: 1.1,  rough: 0.05 },
  wood:     { k: 40,  crit: 7,  keep: 0.6,  lift: 0.9,  rough: 0.08 },
  rubber:   { k: 25,  crit: 9,  keep: 0.5,  lift: 1.0,  rough: 0.10 },
  plastic:  { k: 45,  crit: 6,  keep: 0.7,  lift: 0.8,  rough: 0.06 },
  glass:    { k: 14,  crit: 9,  keep: 0.75, lift: 0.7,  rough: 0.05 },
  paper:    { k: 250, crit: 0 }, fabric: { k: 160, crit: 0 }, flesh: { k: 70, crit: 0 },
};
export const surfaceOf = (name) => S[name] ?? S.concrete;
const EXP = 1.4; // penetrated depth grows with v^1.4
// depth in gelatin at the muzzle; tuned by bullet type, it does not follow the steel figure
const GEL = { hp: 0.33, bird: 0.15, buck: 0.46, slug: 0.6 };
/** Depth of `surface` (m) this round can get through at speed v. `wear` 0..1 is what earlier obstacles left of the bullet. */
export function penetrationDepth(stats, surface, v, wear = 1) {
  const r = Math.max(0, v / stats.mv) ** EXP * wear; return surface === 'flesh' ? (GEL[stats.ammoId] ?? 0.63) * r : (stats.ammo.pen ?? 0.003) * surfaceOf(surface).k * r;
}
export const residualSpeed = (v, path, depth) => (path >= depth ? 0 : v * (1 - path / depth) ** (1 / EXP));
/** Steepest grazing angle (rad) at which this round can skip. A hard core skips more readily, soft lead smears. */
export function criticalAngle(stats, surface, v) {
  const id = stats.ammoId, a = stats.ammo; return surfaceOf(surface).crit * Math.PI / 180 * (id === 'ap' ? 1.25 : a.expand ? 0.75 : a.pellets || id === 'slug' ? 0.8 : 1) * clamp(1.12 - v / 5000, 0.85, 1.12);
}
export const skipChance = (graze, crit) => (crit <= 0 ? 0 : 1 - smooth((graze / crit - 0.45) / 0.65));
