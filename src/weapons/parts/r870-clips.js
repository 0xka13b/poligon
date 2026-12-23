import { D } from './r870-dims.js';
const Z = [0, 0, 0], T = D.TRAVEL, HOME = -0.1600, y = D.TUBE_Y;
/** clip times other code needs */
export const TAKE = 0.24, CHAMBER = 0.40;
const add = (a, b) => a.map((v, i) => v + b[i]);
const pump = (keys) => { const p = keys.map(([t, z, e]) => [t, [0, 0, z], e]); return { forend: { p }, bolt: { p }, slideBlock: { p } }; };
const join = (list) => { // concatenate clips into one
  const out = { duration: 0, weapon: { p: [], r: [] }, camera: { r: [] }, parts: {}, handL: { at: [], p: [] }, events: [], shellPath: [], takes: [] };
  for (const c of list) {
    const t0 = out.duration, sh = (k) => (k ?? []).map((e) => [e[0] + t0, ...e.slice(1)]);
    out.weapon.p.push(...sh(c.weapon.p)); out.weapon.r.push(...sh(c.weapon.r)); out.camera.r.push(...sh(c.camera?.r)); out.handL.at.push(...sh(c.handL?.at)); out.handL.p.push(...sh(c.handL?.p)); out.events.push(...sh(c.events)); out.shellPath.push(...sh(c.shellPath)); if (c.shellPath) out.takes.push(t0);
    for (const [k, tr] of Object.entries(c.parts ?? {})) { const o = (out.parts[k] ??= {}); for (const q of ['p', 'r', 'v']) if (tr[q]) (o[q] ??= q === 'v' ? [[0, 0]] : [[0, Z]]).push(...sh(tr[q])); }
    out.duration += c.duration;
  }
  for (const k of ['p']) if (!out.handL[k].length) delete out.handL[k]; return out;
};
/** saddle: shells come from the side carrier, otherwise from the belt pouch */
export function buildClips({ saddle }) {
  const UP = [-0.060, 0.076, -0.014], TILT = [24, 14, -70], from = 'gripPort', back = saddle ? 'gripPort' : 'pouch';
  const cycle = { duration: 0.66,
    weapon: { p: [[0, Z], [0.07, [0, -0.002, 0.004]], [0.20, [-0.003, 0.004, 0.017], 'snap'], [0.26, [-0.003, 0.003, 0.014]], [0.40, [0.002, -0.003, -0.016], 'in'], [0.48, [0, 0.001, -0.004], 'out'], [0.66, Z]], r: [[0, Z], [0.07, [-0.6, 0.2, 0.6]], [0.20, [2.8, 1.0, -4.5], 'snap'], [0.26, [2.2, 1.2, -4.8]], [0.40, [-2.2, -0.6, 1.2], 'in'], [0.48, [0.7, 0.2, -0.4], 'out'], [0.66, Z]] },
    camera: { r: [[0, Z], [0.20, [0.5, 0.15, -0.3]], [0.40, [-0.45, -0.1, 0.2]], [0.60, Z]] },
    parts: { ...pump([[0.07, 0], [0.20, T, 'in'], [0.255, T], [0.40, 0, 'in']]),
      spent: { p: [[0.07, Z], [0.175, [0, 0, T * 0.80], 'in'], [0.195, [0.010, 0.002, T * 0.92], 'lin']], r: [[0.165, Z], [0.195, [0, -34, 6], 'lin']], v: [[0, 1], [0.196, 0]] },
      shell: { p: [[0, [0, y, HOME]], [0.14, [0, y, HOME], 'lin'], [0.225, [0, y - 0.0015, -0.0890], 'out'], [0.265, [0, y - 0.0015, -0.0890]], [0.330, [0, -0.0060, -0.0930], 'out'], [0.40, [0, 0, D.BOLT_FACE + 0.0015], 'in']], r: [[0.265, Z], [0.31, [9, 0, 0]], [0.40, Z]], v: [[0, 0], [0.13, 1], [0.401, 0]] },
      carrier: { r: [[0.262, Z], [0.330, [19, 0, 0], 'out'], [0.39, [19, 0, 0]], [0.45, Z, 'in']] }, slideRelease: { r: [[0, Z], [0.05, [0, 0, 5]], [0.12, Z]] } },
    events: [[0.075, 'pumpBack'], [0.196, 'eject'], [0.385, 'pumpForward']] };

  const shellStart = { duration: 0.44,
    weapon: { p: [[0, Z], [0.10, [0.002, -0.006, 0.003]], [0.44, UP, 'out']], r: [[0, Z], [0.10, [-1.5, -1, 2]], [0.44, TILT, 'out']] }, camera: { r: [[0, Z], [0.44, [-1.6, 0.5, 0.3]]] },
    handL: { at: [[0, 'gripL'], [0.10, 'gripL'], [0.42, back, 'out']], p: [[0.10, Z], [0.26, [-0.030, -0.030, 0]], [0.42, Z]] }, events: [[0.04, 'cloth'], [0.14, 'tap']] };
  const D1 = saddle ? 0.80 : 0.70, a = saddle ? 0.26 : 0.10, b = D1 - 0.30, c = D1 - 0.21, d = D1 - 0.10;
  const path = saddle ? [[0, 'slot'], [a, 'slot'], [a + 0.08, 'out', 'in'], [b, 'under', 'lin'], [c, 'in', 'out'], [d, 'home', 'in']] : [[0, 'bag'], [a, 'bag'], [b, 'under', 'out'], [c, 'in', 'out'], [d, 'home', 'in']];
  const shellInsert = { duration: D1,
    weapon: { p: [[0, UP], [a, add(UP, [-0.001, -0.004, 0.001])], [b, add(UP, [0, 0.002, -0.001])], [c, add(UP, [0.001, 0.007, 0])], [d, add(UP, [0, 0.004, -0.011]), 'snap'], [D1, UP]], r: [[0, TILT], [a, add(TILT, [-1, 1, saddle ? 8 : 1])], [b, add(TILT, [0, 0, -1])], [c, add(TILT, [2.5, 0, -3])], [d, add(TILT, [-2, 0, -1]), 'snap'], [D1, TILT]] }, camera: { r: [[0, [-1.6, 0.5, 0.3]], [c, [-1.9, 0.5, 0.3]], [d, [-1.4, 0.5, 0.2], 'snap'], [D1, [-1.6, 0.5, 0.3]]] },
    parts: { shell: { v: [[0, saddle ? 0 : 1], ...(saddle ? [[a - 0.01, 1]] : []), [d + 0.005, 0]] }, carrier: { r: [[b + 0.03, Z], [c, [18, 0, 0], 'out'], [d, [20, 0, 0]], [D1 - 0.03, Z, 'in']] } },
    handL: { at: saddle ? [[0, from], [a - 0.02, 'gripShell'], [b + 0.05, 'gripShell'], [c, 'gripPort', 'lin'], [D1, 'gripPort']] : [[0, 'pouch'], [a - 0.02, 'gripShell'], [b + 0.05, 'gripShell'], [c, 'gripPort', 'lin'], [d + 0.02, 'gripPort'], [D1, 'pouch', 'in']],
      p: [[0, Z], [a * 0.5, saddle ? [-0.030, 0, 0.004] : Z], [a - 0.02, Z], [c, Z], [d, [0, 0.006, -0.036], 'in'], [d + 0.02, [0, 0.004, -0.034]], [D1, Z]] },
    events: [[a, 'cloth'], [c, 'tap'], [d, 'shellIn']], shellPath: path };
  const shellEnd = { duration: 0.46, weapon: { p: [[0, UP], [0.30, [0.002, -0.006, 0.006]], [0.46, Z]], r: [[0, TILT], [0.30, [-1.8, -1, 2.5]], [0.46, Z]] }, camera: { r: [[0, [-1.6, 0.5, 0.3]], [0.4, Z]] },
    handL: { at: [[0, back], [0.30, 'gripL', 'io']], p: [[0, Z], [0.15, [-0.028, -0.026, 0]], [0.30, Z]] }, events: [[0.03, 'cloth'], [0.30, 'tap']] };

  // empty gun: action open, one shell over the top into the port, slam it shut
  const RP = [-0.050, 0.080, -0.135], RR = [9, -33, 22];
  const emptyBody = { duration: 1.62,
    weapon: { p: [[0, Z], [0.08, [0, -0.004, -0.004]], [0.24, [-0.020, 0.020, 0.010], 'snap'], [0.52, RP], [1.02, add(RP, [-0.002, 0.003, 0])], [1.10, add(RP, [-0.001, -0.004, 0.002]), 'snap'], [1.34, [-0.046, 0.064, -0.060]], [1.47, [-0.040, 0.054, -0.070], 'in'], [1.62, UP, 'out']], r: [[0, Z], [0.08, [-1, 0, 1]], [0.24, [6, -8, 6], 'snap'], [0.52, RR], [1.02, add(RR, [1, -2, 3])], [1.10, add(RR, [-1.5, -2, 2]), 'snap'], [1.34, [12, -18, 12]], [1.47, [7, -10, 2], 'in'], [1.62, TILT, 'out']] },
    camera: { r: [[0, Z], [0.5, [-1.6, -0.6, 0]], [1.10, [-1.9, -0.6, 0]], [1.47, [-1.0, 0, 0], 'snap'], [1.62, [-1.6, 0.5, 0.3]]] },
    parts: { ...pump([[0.09, 0], [0.22, T, 'in'], [1.34, T], [1.47, 0, 'in']]), shell: { v: [[0, 0], [0.58, 1], [1.468, 0]] }, carrier: { r: [[1.30, Z], [1.40, [17, 0, 0]], [1.55, Z]] } },
    handL: { at: [[0, 'gripL'], [0.26, 'gripL'], [0.54, 'pouch', 'io'], [0.64, 'gripShell', 'lin'], [1.10, 'gripShell'], [1.32, 'gripL', 'io'], [1.49, 'gripL'], [1.62, back]], p: [[0.26, Z], [0.38, [-0.030, -0.030, 0]], [0.54, Z], [1.10, Z], [1.20, [0.010, -0.030, 0]], [1.32, Z]] },
    events: [[0.09, 'pumpBack'], [0.60, 'cloth'], [1.08, 'shellIn'], [1.081, 'ammo'], [1.455, 'pumpForward']],
    shellPath: [[0, 'bag'], [0.62, 'bag'], [0.80, 'around', 'in'], [0.91, 'side', 'lin'], [1.00, 'port', 'out'], [1.09, 'tray', 'in'], [1.36, 'tray'], [1.468, 'chamber', 'in']] };
  const reloadEmpty = emptyBody, reload = join([shellStart, shellInsert, shellInsert, shellEnd]); reload.events.push([shellStart.duration + D1 * 2, 'ammo']);

  const OPEN = 0.046;
  const inspect = { duration: 6.4,
    weapon: { p: [[0, Z], [0.14, [0.003, -0.010, 0.006]], [0.75, [-0.030, 0.052, -0.120], 'out'], [1.50, [-0.038, 0.056, -0.126]], [2.10, add(UP, [0, 0.004, -0.020])], [2.75, add(UP, [0, 0.010, -0.022])], [3.40, [-0.050, 0.090, -0.165], 'out'], [3.85, [-0.054, 0.094, -0.168]], [4.02, [-0.052, 0.092, -0.156], 'snap'], [4.85, [-0.057, 0.097, -0.158]], [4.96, [-0.054, 0.092, -0.182], 'snap'], [5.20, [-0.052, 0.094, -0.170]], [5.95, [0.002, -0.006, 0.008]], [6.4, Z]],
      r: [[0, Z], [0.14, [-2.5, -2, 2]], [0.75, [7, 47, -8], 'out'], [1.50, [5, 53, -3]], [2.10, add(TILT, [-2, 4, 6])], [2.75, add(TILT, [4, 1, 12])], [3.40, [7, -38, 17], 'out'], [3.85, [6, -42, 21]], [4.02, [8, -40, 19], 'snap'], [4.85, [7, -45, 27]], [4.96, [3.5, -42, 22], 'snap'], [5.20, [6, -41, 20]], [5.95, [-1.8, 1, -1.5]], [6.4, Z]] },
    camera: { r: [[0, Z], [0.8, [-1.2, 1.4, 0]], [2.3, [-1.8, 0.8, 0]], [3.4, [-1.4, -1.0, 0]], [4.85, [-2.0, -1.4, 0]], [4.96, [-1.5, -1.2, 0], 'snap'], [6.0, Z]] },
    parts: { ...pump([[3.80, 0], [4.02, OPEN, 'out'], [4.80, OPEN + 0.001], [4.93, 0, 'in']]), round: { p: [[3.80, Z], [4.02, [0, 0, OPEN], 'out'], [4.80, [0, 0, OPEN + 0.001]], [4.93, Z, 'in']] }, carrier: { r: [[2.30, Z], [2.44, [15, 0, 0], 'out'], [2.70, [15, 0, 0]], [2.78, Z, 'in']] }, slideRelease: { r: [[3.62, Z], [3.72, [0, 0, 6], 'snap'], [3.95, [0, 0, 6]], [4.05, Z]] } },
    handL: { at: [[0, 'gripL'], [1.60, 'gripL'], [2.20, 'gripPort', 'io'], [2.78, 'gripPort'], [3.36, 'gripL', 'io']], p: [[1.60, Z], [1.90, [-0.026, -0.030, 0]], [2.20, Z], [2.44, [0, 0.014, 0.010], 'out'], [2.70, [0, 0.014, 0.010]], [2.78, Z], [3.06, [-0.020, -0.034, 0]], [3.36, Z]] },
    events: [[0.06, 'cloth'], [1.75, 'cloth'], [2.34, 'tap'], [2.77, 'tap'], [2.95, 'cloth'], [3.80, 'pumpBack'], [4.92, 'pumpForward'], [5.5, 'cloth'], [6.0, 'tap']] };
  const chamberCheck = { duration: 2.1,
    weapon: { p: [[0, Z], [0.45, [-0.050, 0.080, -0.150], 'out'], [0.72, [-0.050, 0.081, -0.138]], [1.28, [-0.052, 0.083, -0.140]], [1.38, [-0.050, 0.079, -0.162], 'snap'], [1.85, [0.001, -0.004, 0.005]], [2.1, Z]], r: [[0, Z], [0.45, [9, -34, 16], 'out'], [0.72, [11, -36, 18]], [1.28, [10, -38, 21]], [1.38, [6, -37, 19], 'snap'], [1.85, [-1.4, 1, -1]], [2.1, Z]] },
    parts: { ...pump([[0.52, 0], [0.70, OPEN, 'out'], [1.24, OPEN], [1.36, 0, 'in']]), round: { p: [[0.52, Z], [0.70, [0, 0, OPEN], 'out'], [1.24, [0, 0, OPEN]], [1.36, Z, 'in']] } }, events: [[0.04, 'cloth'], [0.53, 'pumpBack'], [1.35, 'pumpForward'], [1.85, 'tap']] };
  const magCheck = { duration: 2.0,
    weapon: { p: [[0, Z], [0.44, UP, 'out'], [0.80, add(UP, [0, 0.010, 0])], [1.30, add(UP, [0, 0.011, 0])], [1.74, [0.001, -0.005, 0.005]], [2.0, Z]], r: [[0, Z], [0.44, TILT, 'out'], [0.80, add(TILT, [4, 1, 7])], [1.30, add(TILT, [6, 0, 12])], [1.74, [-1.5, -1, 2]], [2.0, Z]] },
    parts: { carrier: { r: [[0.58, Z], [0.74, [15, 0, 0], 'out'], [1.26, [15, 0, 0]], [1.34, Z, 'in']] } },
    handL: { at: [[0, 'gripL'], [0.08, 'gripL'], [0.58, 'gripPort', 'out'], [1.32, 'gripPort'], [1.74, 'gripL']], p: [[0.08, Z], [0.32, [-0.030, -0.030, 0]], [0.58, Z], [0.74, [0, 0.014, 0.020]], [1.26, [0, 0.014, 0.020]], [1.34, Z], [1.54, [-0.028, -0.026, 0]], [1.74, Z]] }, events: [[0.04, 'cloth'], [0.62, 'tap'], [1.33, 'tap'], [1.72, 'tap']] };
  const draw = { duration: 0.80,
    weapon: { p: [[0, [0.060, -0.320, 0.100]], [0.44, [-0.004, 0.012, -0.014], 'out'], [0.60, [0.001, -0.006, 0.007]], [0.80, Z]], r: [[0, [-44, 24, 24]], [0.30, [-13, 9, 9], 'lin'], [0.46, [3.0, -1.2, -2.6], 'out'], [0.62, [-1.0, 0.4, 0.9]], [0.80, Z]] }, camera: { r: [[0, Z], [0.44, [-0.7, 0, 0.4]], [0.80, Z]] },
    handL: { at: [[0, 'chest'], [0.10, 'chest'], [0.46, 'gripL', 'out']] }, events: [[0.02, 'cloth'], [0.46, 'tap']] };
  const holster = { duration: 0.38, weapon: { p: [[0, Z], [0.07, [0, 0.008, 0.004]], [0.38, [0.060, -0.340, 0.080], 'in']], r: [[0, Z], [0.07, [2, 0, -1]], [0.38, [-40, 20, 18], 'in']] }, handL: { at: [[0, 'gripL'], [0.16, 'gripL'], [0.38, 'chest', 'in']] }, events: [[0.02, 'cloth']] };
  const fireMode = { duration: 0.34, weapon: { p: [[0, Z], [0.09, [0, 0.001, 0.002]], [0.34, Z]], r: [[0, Z], [0.09, [0.5, 0.5, -3.4]], [0.14, [0.1, 0.2, -2.2], 'snap'], [0.34, Z]] }, handR: { p: [[0, Z], [0.08, [0.002, 0.002, 0.004]], [0.13, [-0.001, 0.001, 0.003], 'snap'], [0.30, Z]] }, events: [[0.10, 'selector']] };
  return { draw, holster, cycle, shellStart, shellInsert, shellEnd, reload, reloadEmpty, inspect, chamberCheck, magCheck, fireMode, };
}
