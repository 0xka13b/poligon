// What each gun sounds like to a chest camera one metre behind the muzzle. Pure: stats -> voice (plain numbers, safe to post to a worker) -> samples.
import { biquad, crackWave, db, impact, nwave, peak, rng, scrape, twang, velvet, TAU } from './gun-dsp.js';
export const BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000];
// powder charge (g), muzzle pressure (MPa, reference barrel), bullet radius (mm)
const CAL = { '556': [1.6, 62, 2.85], '545': [1.45, 60, 2.8], '762n': [2.95, 58, 3.9], '338': [6.1, 62, 4.3], '9mm': [0.36, 23, 4.5], '45': [0.36, 12, 5.7], '357': [0.95, 38, 4.5], '12ga': [1.7, 9, 9.3] };
/** eq: report body per octave (dB). len: body length. thump [gain, Hz, decay s]. edge: how much of the blast is hard shock. jets: brake/port shocks. honk [Hz, Q, dB] muzzle colour. drive: how far into the microphone's clipping */
const GUN = {
  m4a1:  { eq: [-7, -3, -1, 0, 1, 2, 0, -6], len: 0.8, thump: [0.75, 92, 0.05], edge: 1.1, honk: [1250, 1.4, 4], drive: 3.4, lvl: 0.92 },
  ak74m: { eq: [-7, -3, -2, 1, 3, 3, 1, -5], len: 0.88, thump: [0.72, 84, 0.056], edge: 1.2, honk: [1900, 1.7, 6], drive: 3.7, lvl: 0.94 },
  scarh: { eq: [1, 3, 3, 2, 0, -1, -3, -10], len: 1.05, thump: [1.25, 68, 0.085], edge: 1.05, honk: [820, 1.3, 4], drive: 3.9, lvl: 0.97 },
  mp5:   { eq: [-15, -8, -3, 1, 2, 0, -4, -11], len: 0.46, thump: [0.4, 128, 0.03], edge: 0.75, honk: [980, 1.6, 4], drive: 2.0, lvl: 0.72 },
  g17:   { eq: [-15, -8, -3, 0, 2, 3, 0, -7], len: 0.4, thump: [0.4, 140, 0.026], edge: 1.0, honk: [1600, 1.5, 4], drive: 2.3, lvl: 0.77 },
  m1911: { eq: [-8, -2, 3, 3, 0, -2, -6, -13], len: 0.56, thump: [0.8, 104, 0.044], edge: 0.7, honk: [560, 1.4, 5], drive: 2.5, lvl: 0.8 },
  python: { eq: [-7, -3, 0, 1, 2, 4, 3, -2], len: 0.66, thump: [0.75, 98, 0.045], edge: 1.5, honk: [2300, 1.4, 5], drive: 3.8, lvl: 0.95 },
  r870:  { eq: [3, 5, 5, 3, -1, -4, -8, -15], len: 0.98, thump: [1.45, 60, 0.095], edge: 0.7, honk: [430, 1.1, 4], drive: 4.1, lvl: 0.97 },
  awm:   { eq: [5, 6, 4, 1, -1, -1, -3, -9], len: 1.5, thump: [1.7, 50, 0.14], edge: 1.35, honk: [650, 1.2, 4], drive: 4.6, lvl: 1 },
  m249:  { eq: [-4, 0, 1, 1, 0, 1, -2, -9], len: 0.78, thump: [0.9, 82, 0.055], edge: 1.0, honk: [900, 1.3, 4], drive: 3.6, lvl: 0.95 },
};
// the action running by itself: rear stop and return to battery (s after the shot), what hits what, spring, extra rattle
const ACT = {
  m4a1:  { rear: 0.024, home: 0.052, mat: 'alu', home2: 'steel', g: 0.75, spring: [0.4, 700, 0.17], pitch: 1.1 },
  ak74m: { rear: 0.030, home: 0.066, mat: 'heavy', home2: 'sheet', g: 1.1, spring: [0.13, 900, 0.09], pitch: 1.02, rattle: 0.5 },
  scarh: { rear: 0.032, home: 0.072, mat: 'heavy', home2: 'heavy', g: 1.15, spring: [0.12, 640, 0.1], pitch: 0.82 },
  mp5:   { rear: 0.021, home: 0.052, mat: 'sheet', home2: 'steel', g: 0.72, spring: [0.12, 1100, 0.08], pitch: 1.18 },
  g17:   { rear: 0.016, home: 0.038, mat: 'steel', home2: 'steel', g: 0.55, spring: [0.05, 1300, 0.05], pitch: 1.15, thud: 0.1 },
  m1911: { rear: 0.021, home: 0.051, mat: 'steel', home2: 'heavy', g: 0.8, spring: [0.1, 980, 0.07], pitch: 0.86 },
  m249:  { rear: 0.027, home: 0.056, mat: 'heavy', home2: 'heavy', g: 1.0, spring: [0.12, 580, 0.1], pitch: 0.92, belt: 1 },
};
/** Everything the synthesiser needs, as plain data */
export function voiceOf(stats) {
  const id = stats.id, L = stats.loadout, w = stats.weapon, G = GUN[id] ?? GUN.m4a1, [W0, P0, rad] = CAL[stats.caliber] ?? CAL['556'], bar = w.parts?.barrel?.[L.barrel]?.mods?.mv ?? 1, sub = L.ammo === 'sub', short = bar ** -4.5, W = W0 * (sub ? 0.5 : 1) * Math.min(1.35, Math.sqrt(stats.ammo.recoil ?? 1));
  const own = id === 'mp5' && L.barrel === 'sd', brake = stats.suppressed ? 0 : { brake: 1, comp: 0.55 }[L.muzzle] ?? 0, flash = L.muzzle === 'flash';
  return { id, cal: stats.caliber, W, P: P0 * short, rad, short, mv: stats.mv, sup: !!stats.suppressed, own, k: L.muzzle === 'suppk', loud: stats.loud, brake, flash, sub, pellets: stats.ammo.pellets ?? 1, rpm: stats.rpm, energy: stats.energy, open: !!w.openBolt };
}
export const voiceKey = (v) => [v.id, v.cal, v.W.toFixed(2), v.short.toFixed(2), v.mv > 343 ? Math.round(v.mv / 40) : 's', v.sup ? (v.own ? 'o' : v.k ? 'k' : 'S') : '', v.brake, v.flash ? 'f' : '', v.pellets].join('|');
export const hasAction = (v) => !!ACT[v.id];

/** An overloaded body-camera microphone: gain riding, then the capsule clips. The first milliseconds flatten, the ground roll swells back up as the gain recovers. */
function mic(x, sr, { drive, thr = 0.5, rel = 0.16, ratio = 0.62, hp = 48, floor = 0.16 }) {
  biquad(x, sr, 'hp', hp, 0.6); const at = 1 - Math.exp(-1 / (0.005 * sr)), rl = 1 - Math.exp(-1 / (rel * sr)); let env = 0;
  for (let i = 0; i < x.length; i++) { const s = x[i] * drive, a = Math.abs(s); env += (a - env) * (a > env ? at : rl); const g = env > thr ? Math.max(floor, (thr / env) ** ratio) : 1, y = s * g; x[i] = y > 0 ? Math.tanh(y) : Math.tanh(y * 1.18) / 1.06; }
  return x;
}
/** A supersonic bullet drags its shock along the range: everything it passes answers in turn (retarded time z/v + r/c). */
function downrange(L, Rr, sr, v, R, t0, gain, reach) {
  const c = 343, dur = 0.00013 + v.rad * 0.00003, n = L.length, A = new Float32Array(n), B = new Float32Array(n), N = 900; if (v.mv <= c * 1.02 || v.cal === '12ga') return;
  crackWave(A, sr, t0 + 0.0135, dur, gain * 1.1); crackWave(B, sr, t0 + 0.0137, dur, gain * 1.1); // the ground right in front of the muzzle
  for (let i = 0; i < N; i++) {
    const z = 3 + reach * R() ** 1.5, side = R() < 0.5 ? -1 : 1, off = 2 + 20 * R(), t = t0 + z / v.mv + Math.hypot(z, off) / c, d = dur * (1 + z / 26) * (0.45 + 1.3 * R()), pan = side * 0.6 * Math.min(1, off / z), g = gain * (R() < 0.5 ? -1 : 1) * (0.3 + R()) * 0.6 / (1 + z * 0.11 + off * 0.09) * Math.exp(-z / 38);
    if (t > n / sr - 0.02) continue; crackWave(A, sr, t, d, g * (1 - pan)); crackWave(B, sr, t + 0.0003 * pan, d, g * (1 + pan));
  }
  for (let i = 0; i < n; i++) { L[i] += A[i]; Rr[i] += B[i]; }
}
/** One take of the report. -> [left, right] */
export function renderShot(v, seed, sr = 48000) {
  const G = GUN[v.id] ?? GUN.m4a1, R = rng(seed * 7919 + v.id.length * 31 + 5), S = v.sup, vary = (k) => 1 + (R() * 2 - 1) * k;
  const size = Math.cbrt(v.W / 1.6 * Math.min(2.2, v.P / 60)), loudDb = 20 * Math.log10(Math.max(0.05, v.loud)), power = v.W * v.short / CAL[v.cal][0];
  const len = (S ? 0.3 + 0.13 * Math.min(2, Math.cbrt(v.W)) : G.len) * vary(0.06), dur = Math.min(1.7, (S ? (v.mv > 343 ? 0.72 : 0.42) : 0.34 + 0.62 * G.len)), n = Math.ceil(dur * sr), t0 = 0.0012;
  const M = new Float32Array(n), D = new Float32Array(n), out = [new Float32Array(n), new Float32Array(n)];
  // ---- muzzle blast
  const tp = 0.00027 * size * (G.edge < 0.8 ? 1.5 : 1) * vary(0.07), shock = S ? (v.k ? 0.1 : 0.05) : G.edge;
  if (!S) {
    nwave(M, sr, t0, tp, 2.6 * shock, { b: 0.85, neg: 1.25 }); nwave(M, sr, t0 + tp * (2.1 + R() * 0.5), tp * 1.7, 0.7 * shock, { b: 1.1 });
    for (let j = 0; j < (v.brake ? 5 : 2); j++) nwave(j & 1 ? D : M, sr, t0 + 0.00012 + (0.0002 + 0.0011 * R()) * (j + 1) * 0.6, tp * (0.35 + 0.3 * R()), (v.brake ? 1.5 * v.brake + 0.3 : 0.35) * shock * (R() < 0.3 ? -1 : 1) * (0.6 + 0.6 * R()), { b: 1.2 });
    const tg = t0 + 0.0066 * vary(0.12); nwave(M, sr, tg, tp * 1.9, 1.05 * shock, { b: 0.9, rise: 0.0001 }); nwave(M, sr, tg + 0.0052 * vary(0.3), tp * 2.6, 0.45 * shock, { b: 1, rise: 0.0002 }); // hard ground, then the shooter and the bench
  } else { nwave(M, sr, t0, tp * 1.6, shock * 4, { b: 1, rise: 0.00025 }); nwave(M, sr, t0 + 0.0068, tp * 2.4, shock * 1.4, { b: 1, rise: 0.0004 }); }
  // ---- gas and its reflections: grainy noise, each octave with its own decay
  const src = velvet(n, sr, R, S ? 5200 : 2300, 5200, S ? 0.8 : 0.4), sid = velvet(n, sr, R, 2600, 5200, 0.4), tmp = new Float32Array(n), supEq = v.own ? [-22, -14, -6, -1, 1, -1, -6, -13] : [-19, -11, -5, -2, 0, 1, -1, -6];
  const slow = []; { let a = 1; for (let i = 0; i < 40; i++) { a = 0.55 + 0.9 * R(); slow.push(a); } } const bin = 0.022 * sr;
  for (let b = 0; b < BANDS.length; b++) {
    const f = BANDS[b], oct = b - 4, e = S ? supEq[b] : G.eq[b] + (b >= 5 ? v.brake * 2.2 - (v.flash ? 0.6 : 0) : 0) + (v.short > 1.05 ? (b > 3 ? 1.2 : 1.8) : 0), g = db(e + 1.2 * (R() - 0.5)) * 0.5 * Math.min(2.2, Math.sqrt(1000 / f));
    const fast = (S ? 0.011 : 0.0125) * len / 0.8 * (2 ** (-oct * 0.33)) * (S ? 1.4 : 1), late = (S ? 0.045 : 0.082) * len / 0.8 * 2 ** (-oct * 0.3), k2 = S ? 0.085 : 0.15, stop = Math.min(n, ((fast + late) * 9 * sr) | 0);
    for (const [from, to, w] of [[src, M, 1], [sid, D, f < 200 ? 0.15 : 0.55]]) {
      if (to === D && b === 0) continue; tmp.set(from); biquad(tmp, sr, 'bp', f * vary(0.04), 0.95, 0, 0, stop); const ka = Math.exp(-1 / (fast * sr)), kb = Math.exp(-1 / (late * sr)), i0 = (t0 * sr) | 0, atk = (S ? 0.0011 : 0.00025 + 0.12 / f) * sr; let ea = 1, eb = k2;
      for (let i = i0; i < stop; i++) { const u = i - i0, q = u / bin, j = q | 0, am = j < 38 ? slow[j] + (slow[j + 1] - slow[j]) * (q - j) : 1; to[i] += tmp[i - i0] * g * w * (ea + eb * am) * Math.min(1, u / atk); ea *= ka; eb *= kb; }
    }
  }
  // ---- pressure thump: a falling low note, longer with more powder
  { const [tg, tf, td] = G.thump, a = tg * (S ? 0.16 : 1) * Math.min(1.5, Math.sqrt(power)) * 0.62, f = tf * vary(0.05), tau = td * (S ? 0.4 : 0.52); let ph = 0; for (let i = (t0 * sr) | 0; i < n; i++) { const s = i / sr - t0; ph += TAU * f * (0.72 + 1.25 * Math.exp(-s / 0.012)) / sr; M[i] += Math.sin(ph) * a * Math.exp(-s / tau) * Math.min(1, s / 0.0014); if (s > tau * 9) break; } }
  // ---- colour of the tube, the brake and the receiver
  if (!S) { const [f, q, g] = G.honk; biquad(M, sr, 'pk', f * vary(0.03), q, g + v.brake * 1.5); if (v.brake) biquad(M, sr, 'pk', 3300 * vary(0.05), 1.1, 3.5 * v.brake); }
  else { const C = rng(v.id.length * 77 + (v.k ? 3 : 1)); const f = v.own ? 880 : v.k ? 1750 : 1320; biquad(M, sr, 'pk', f * (0.9 + 0.2 * C()), 1.8, 5); impact(M, sr, C, R, t0 + 0.0006, 'steel', v.own ? 0.08 : 0.17, { pitch: 1.5, ring: 1.9, thud: 0, bounce: 0 }); }
  for (let i = 0; i < n; i++) { out[0][i] = M[i] + D[i]; out[1][i] = M[i] - D[i]; }
  downrange(out[0], out[1], sr, v, R, t0, S ? 1.6 : 0.7, 175);
  // ---- microphone
  const drive = (S ? (v.own ? 0.5 : 0.62) * (v.sub ? 0.7 : 1) * Math.min(1.7, Math.cbrt(v.W / 0.8)) * db((loudDb + 10.5) * 0.7) : G.drive * db(loudDb * 0.7) * Math.min(1.3, power ** 0.35)) * vary(0.05), lvl = S ? Math.min(0.5, 0.33 * Math.min(1.7, Math.cbrt(v.W / 0.8)) * (v.k ? 1.3 : 1) * (v.sub ? 0.75 : 1) * (v.own ? 0.8 : 1)) : Math.min(1, G.lvl * (0.94 + 0.06 * power));
  for (const c of out) { mic(c, sr, { drive, rel: 0.1 + 0.1 * Math.min(1.6, G.len), hp: S ? 70 : 38 }); biquad(c, sr, 'lp', S ? 11500 : 13500, 0.6); }
  const pk = Math.max(peak(out[0]), peak(out[1])), fade = 0.18 * n; for (const c of out) for (let i = 0; i < n; i++) c[i] *= lvl / pk * (n - i < fade ? ((n - i) / fade) ** 1.5 : 1);
  return out;
}
/** The mechanism cycling after the shot. last: the bolt stays back on the catch. -> mono */
export function renderAction(v, seed, sr = 48000, last = false) {
  const A = ACT[v.id]; if (!A) return new Float32Array(16); const C = rng(v.id.charCodeAt(0) * 131 + v.id.length), R = rng(seed * 104729 + 17), n = Math.ceil((last ? 0.2 : 0.3) * sr), x = new Float32Array(n), j = () => 1 + 0.05 * (R() - 0.5), rear = 0.001 + A.rear * j(), home = 0.001 + A.home * j(), th = A.thud ?? 0.35;
  scrape(x, sr, R, 0.004, rear - 0.005, 0.22 * A.g, { f: 1900 * A.pitch, shape: 0.9 }); impact(x, sr, C, R, 0.003, 'steel', 0.25 * A.g, { pitch: A.pitch * 1.2, ring: 0.5, thud: 0, bounce: 0.2 }); // unlocking
  impact(x, sr, C, R, rear, A.mat, 0.8 * A.g, { pitch: A.pitch, thud: th, bounce: 0.3, thudF: 150 }); twang(x, sr, C, R, rear, A.spring[2], A.spring[0] * 0.42, A.spring[1]);
  if (last) impact(x, sr, C, R, rear + 0.006, 'steel', 0.6 * A.g, { pitch: A.pitch * 1.3, thud: th * 0.5, bounce: 0.5 });
  else { scrape(x, sr, R, rear + 0.004, home - rear - 0.005, 0.2 * A.g, { f: 2500 * A.pitch, shape: 0.8 }); impact(x, sr, C, R, home, A.home2, A.g, { pitch: A.pitch * 1.06, thud: th, bounce: 0.38, thudF: 185 }); impact(x, sr, C, R, home + 0.0022, 'steel', 0.4 * A.g, { pitch: A.pitch * 1.35, thud: 0, bounce: 0.2 }); }
  if (A.rattle) for (let k = 0; k < 5; k++) impact(x, sr, C, R, 0.012 + R() * 0.1, 'sheet', A.rattle * 0.22 * (0.4 + R()), { pitch: 1.25, ring: 0.6, thud: 0, bounce: 0 });
  if (A.belt) for (let k = 0; k < 9; k++) impact(x, sr, C, R, 0.006 + R() * 0.12, R() < 0.55 ? 'brass' : 'steel', 0.13 * (0.4 + R()), { pitch: 0.8 + 0.5 * R(), ring: 0.45, thud: 0, bounce: 0.2 });
  biquad(x, sr, 'hp', 110, 0.7); for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] * 1.1) * Math.min(1, (n - i) / (0.02 * sr)); return x;
}
