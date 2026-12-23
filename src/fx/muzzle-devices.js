/**
 * How each muzzle device shapes gas. jets: directions in the frame of the device's front face (-Z forward):
 *   ang  around the bore, rad (0 = right, PI/2 = up)   tilt  away from straight ahead, rad   r, z  where the port is, m (z > 0 = behind the front face)
 *   l, w, k  relative length, width/length, brightness   p  chance to burn on a given shot   gas  how much smoke takes this way
 */
const D = Math.PI / 180, j = (ang, tilt, l, w, k, z = 0.02, p = 1, gas = 0.5, r = 0.010) => ({ ang: ang * D, tilt: tilt * D, l, w, k, z, p, gas, r });
const fwd = (l, w, k, gas = 0.8, p = 1) => j(90, 0, l, w, k, 0, p, gas, 0), sides = (...a) => [j(0, ...a), j(180, ...a)];
const SHAPES = {
  // open threads: one fat plume and a ball
  bare: [fwd(1.0, 0.42, 0.9), j(35, 24, 0.55, 0.45, 0.5, 0, 0.6, 0.3, 0), j(150, 26, 0.55, 0.45, 0.5, 0, 0.6, 0.3, 0), j(265, 24, 0.5, 0.45, 0.45, 0, 0.6, 0.3, 0)],
  // A2 cage: five slots, closed below, so the star has no bottom ray
  cage: [fwd(0.75, 0.24, 0.8), ...[-4, 43, 90, 137, 184].map((a) => j(a, 48, 0.85, 0.20, 0.8, 0.022, 0.8, 0.32))],
  cage6: [fwd(0.8, 0.24, 0.8), ...[30, 90, 150, 210, 270, 330].map((a) => j(a, 46, 0.85, 0.22, 0.8, 0.025, 0.85, 0.3))],
  cageHK: [fwd(0.8, 0.24, 0.8), ...[90, 162, 234, 306, 18].map((a) => j(a, 44, 0.75, 0.18, 0.7, 0.028, 0.75, 0.3))],
  prongs: [fwd(0.9, 0.22, 0.8), ...[45, 135, 225, 315].map((a) => j(a, 34, 1.0, 0.20, 0.85, 0.03, 0.9, 0.3))],
  // AK-74: each side window throws a fork, plus a short dart ahead and the staggered vents up right
  ak74: [fwd(0.62, 0.26, 0.75, 0.5), ...[14, -16, 166, 196].map((a) => j(a, 78, 1.0, 0.24, 1, 0.014, 1, 0.75, 0.012)), j(62, 86, 0.38, 0.3, 0.6, 0.046, 0.7, 0.25), j(38, 86, 0.32, 0.3, 0.6, 0.050, 0.6, 0.2)],
  krink: [fwd(1.15, 0.52, 1, 1), ...[25, 95, 160, 230, 310].map((a) => j(a, 38, 0.95, 0.42, 0.85, 0, 0.9, 0.5, 0.004))],
  brakeAR: [fwd(0.55, 0.26, 0.7, 0.5), ...sides(96, 0.95, 0.22, 1, 0.012, 1, 0.7), ...sides(98, 0.8, 0.22, 0.9, 0.026, 1, 0.5), ...sides(100, 0.62, 0.22, 0.75, 0.040, 0.9, 0.3), j(78, 88, 0.42, 0.2, 0.7, 0.030, 0.8, 0.3), j(102, 88, 0.42, 0.2, 0.7, 0.030, 0.8, 0.3)],
  pws: [...[90, 210, 330].map((a) => j(a, 26, 0.8, 0.22, 0.8, 0, 0.95, 0.4)), ...sides(82, 0.95, 0.26, 1, 0.029, 1, 0.7), ...sides(84, 0.8, 0.26, 0.9, 0.046, 1, 0.5), j(66, 84, 0.5, 0.2, 0.8, 0.045, 0.9, 0.3), j(90, 84, 0.55, 0.2, 0.8, 0.045, 0.9, 0.3), j(114, 84, 0.5, 0.2, 0.8, 0.045, 0.9, 0.3)],
  magnum: [fwd(0.5, 0.3, 0.7, 0.6), ...[0.015, 0.032, 0.049, 0.066].flatMap((z, i) => sides(112, 1.05 - i * 0.14, 0.24, 1 - i * 0.1, z, 1, 1 - i * 0.15, 0.018))],
  breach: [fwd(1.0, 0.4, 0.9, 1), ...Array.from({ length: 8 }, (_, i) => j(i * 45 + 22.5, 52, 0.5, 0.26, 0.7, 0.002, 0.75, 0.2)), ...[30, 90, 150].map((a) => j(a, 82, 0.45, 0.26, 0.7, 0.04, 0.8, 0.3))],
  comp: [fwd(0.55, 0.28, 0.75, 0.5), j(90, 82, 1.05, 0.20, 1, 0.017, 1, 0.8), j(58, 82, 0.8, 0.19, 0.9, 0.030, 0.9, 0.4), j(122, 82, 0.8, 0.19, 0.9, 0.030, 0.9, 0.4), ...sides(78, 0.7, 0.24, 0.8, 0.018, 0.9, 0.4)],
  compP: [fwd(0.7, 0.34, 0.8, 0.6), j(90, 72, 1.1, 0.26, 1, 0.008, 1, 0.8, 0.011), j(90, 76, 0.9, 0.26, 0.9, 0.018, 1, 0.6, 0.011), ...sides(80, 0.4, 0.3, 0.6, 0.010, 0.6, 0.2)],
  can: [fwd(1.0, 0.36, 0.8, 0.7, 0.8)],
};
export const jetsOf = (d) => SHAPES[d.shape];
/** flash length m, smoke amount, share of shots that hardly flash, by cartridge */
const CAL = { '556': [0.150, 1, 0.8], '545': [0.140, 0.95, 0.9], '762n': [0.185, 1.5, 1], '338': [0.30, 2.6, 1.3], '9mm': [0.062, 0.55, 0.35], '45': [0.070, 0.75, 0.45], '357': [0.135, 1.1, 1.3], '12ga': [0.23, 2.5, 1.6] };
export function deviceOf(stats) {
  const L = stats.loadout, act = stats.weapon.action, m = stats.weapon.parts.barrel?.[L.barrel]?.noMuzzle ? 'supp' : L.muzzle ?? 'none', sup = !!stats.suppressed, c = CAL[stats.caliber] ?? CAL['556'], short = L.barrel === 'krink', small = act === 'pistol' || act === 'roller' && m === 'none';
  const shape = sup ? 'can' : m === 'flash' ? (act === 'ak' ? 'prongs' : act === 'belt' ? 'cage6' : act === 'roller' ? 'cageHK' : 'cage') : m === 'comp' ? (stats.weapon.sidearm ? 'compP' : 'comp') : m === 'brake' ? (act === 'ak' ? 'ak74' : act === 'scar' ? 'pws' : act === 'bolt' ? 'magnum' : act === 'pump' ? 'breach' : 'brakeAR') : short ? 'krink' : 'bare';
  const F = stats.flash ?? 1, len = c[0] * Math.pow(Math.max(F, 0.004), sup ? 0.62 : 0.5);
  return { shape, action: act, suppressed: sup, auto: act !== 'bolt' && act !== 'pump', len, gas: c[1] * (sup ? 0.55 : 1), power: c[1], bright: sup ? 0.5 : 1, ball: shape === 'bare' || short ? 1.7 : 1.15, lum: Math.min(2, Math.pow(F, 0.7) * Math.sqrt(c[1])) * (sup ? 0.45 : 1),
    quiet: sup ? 0.5 : m === 'flash' ? 0.55 : small ? 0.35 : 0.14, second: sup ? 0 : clamp01((F - 0.7) * 0.42) * (m === 'flash' ? 0.2 : 1), life: 0.0042 * (0.7 + 0.3 * Math.sqrt(c[1])), sparks: sup ? 0.4 : c[2] * 5 * Math.sqrt(F), blast: sup ? 0 : ['ak74', 'brakeAR', 'pws', 'magnum', 'breach'].includes(shape) ? 1.45 : shape === 'cage' ? 0.8 : 1 };
}
const clamp01 = (x) => Math.min(1, Math.max(0, x));
