import { WEAPON_ORDER, slotsOf, computeStats, defaultLoadout } from '../src/data/weapons.js';

export const HP = 100, RESPAWN = 3000, PROTECT = 1500;
const ZONE_K = { head: 4, torso: 1, limb: 0.6 };
export function damage(energy, zone, expand = 0) {
  if (!(energy > 0)) return 0;
  const d = (16 * (1 - Math.exp(-energy / 150)) + 0.0072 * energy + 1.95e-6 * energy * energy)
    * (1 + 0.25 * expand) * ZONE_K[zone];
  return zone === 'head' && energy > 660 ? Math.max(HP, d) : d;
}

// Accept part IDs only. Never use client-supplied damage, RPM, capacity or speed.
const slots = new Map(WEAPON_ORDER.map(id => [id, slotsOf(id)]));
export function statsFor(id, parts) {
  if (!slots.has(id) || !parts || typeof parts !== 'object' || Array.isArray(parts)) return null;
  const loadout = defaultLoadout(id);
  for (const { slot, options } of slots.get(id)) {
    if (!Object.hasOwn(parts, slot)) continue;
    if (!options.some(opt => opt.id === parts[slot])) return null;
    loadout[slot] = parts[slot];
  }
  return computeStats(id, loadout);
}

export function capacity(stats) {
  return stats.magSize + Number(!['belt', 'revolver'].includes(stats.weapon.action));
}
