// Hands on the gun: magazines, bolts, pumps, cylinders, belts, clicks. Pure, runs in the worker.
import { biquad, impact, peak, rng, scrape, twang } from './gun-dsp.js';
/** rec: receiver material, p: pitch of its parts, w: weight 0..1.5 of the moving group, spring: strength of its spring, cav: hollow receiver note Hz, mag: [material, weight] */
const PROF = {
  m4a1: { rec: 'alu', bolt: 'steel', p: 1.05, w: 0.7, spring: 0.6, cav: 330, mag: ['alu', 0.55] }, ak74m: { rec: 'sheet', bolt: 'heavy', p: 1, w: 1.05, spring: 0.25, cav: 300, mag: ['poly', 0.75] },
  scarh: { rec: 'alu', bolt: 'heavy', p: 0.82, w: 1.15, spring: 0.25, cav: 250, mag: ['steel', 0.95] }, mp5: { rec: 'sheet', bolt: 'steel', p: 1.15, w: 0.65, spring: 0.25, cav: 420, mag: ['steel', 0.55] },
  g17: { rec: 'poly', bolt: 'steel', p: 1.18, w: 0.45, spring: 0.12, cav: 560, mag: ['poly', 0.35] }, m1911: { rec: 'steel', bolt: 'heavy', p: 1.12, w: 0.65, spring: 0.25, cav: 480, mag: ['steel', 0.45] },
  python: { rec: 'steel', bolt: 'steel', p: 1.0, w: 0.6, spring: 0, cav: 600, mag: ['steel', 0.5] }, r870: { rec: 'heavy', bolt: 'heavy', p: 0.92, w: 1.0, spring: 0, cav: 260, mag: ['hull', 0.4] },
  awm: { rec: 'alu', bolt: 'heavy', p: 1.02, w: 1.1, spring: 0.08, cav: 270, mag: ['steel', 0.8] }, m249: { rec: 'sheet', bolt: 'heavy', p: 0.85, w: 1.45, spring: 0.22, cav: 210, mag: ['poly', 1.25] },
};
const MAGS = { 'm4a1|pmag': ['poly', 0.55], 'm4a1|drum': ['poly', 1.1], 'ak74m|ext': ['poly', 0.95], 'ak74m|quad': ['poly', 1.1], 'g17|ext': ['poly', 0.5], 'm249|nut': ['poly', 0.8], 'awm|ext': ['steel', 0.95], 'scarh|ext': ['steel', 1.05], 'mp5|short': ['steel', 0.4], 'm1911|ext': ['steel', 0.52] };
export function mechOf(stats) { const id = stats.id; return { id, act: stats.weapon.action, ...(PROF[id] ?? PROF.m4a1), mag: MAGS[`${id}|${stats.loadout.magazine}`] ?? (PROF[id] ?? PROF.m4a1).mag }; }
export const mechKey = (m) => `${m.id}|${m.mag.join()}`;
export const MECH_TAKES = 3;
/** event -> [level, pan (hand side), reverb send] */
export const MECH = {
  magOut: [0.4, -0.12, 0.05], magIn: [0.52, -0.1, 0.08], magDropGround: [0.36, -0.1, 0.12], magDropDirt: [0.3, -0.1, 0.03], magDrop: [0.16, -0.1, 0.02], boltBack: [0.5, 0.1, 0.08], boltForward: [0.68, 0.1, 0.14], boltLock: [0.3, 0.05, 0.05], boltUp: [0.42, 0.16, 0.06], boltDown: [0.46, 0.16, 0.07],
  pumpBack: [0.68, -0.05, 0.14], pumpForward: [0.74, -0.05, 0.16], shellIn: [0.4, -0.05, 0.05], cylinderOpen: [0.4, -0.08, 0.05], cylinderClose: [0.52, -0.08, 0.08], casesOut: [0.32, -0.05, 0.05], coverOpen: [0.5, 0, 0.08], coverClose: [0.72, 0, 0.15], beltIn: [0.42, -0.06, 0.05],
  selector: [0.3, -0.03, 0.03], tap: [0.24, -0.08, 0.03], cloth: [0.075, 0, 0], triggerReset: [0.09, 0.03, 0], dry: [0.4, 0.02, 0.05], dead: [0.15, 0.02, 0.01],
};
const LONG = { casesOut: 0.75, beltIn: 0.65, coverClose: 0.55, coverOpen: 0.55, boltBack: 0.5, boltForward: 0.5, pumpBack: 0.42, pumpForward: 0.42, magDropGround: 0.6, magDropDirt: 0.35, cylinderOpen: 0.5 };

export function renderMech(m, type, take, sr = 48000) {
  let h = 7; for (const c of m.id + type) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; const n = Math.ceil((LONG[type] ?? 0.4) * sr), x = new Float32Array(n), R = rng(h + take * 7717 + 1), [mm, mw] = m.mag, W = m.w, big = 1 / (0.75 + 0.35 * W);
  const C = () => rng(h * 3 + 11); // a fresh copy each time: one part keeps one voice across takes
  const hit = (t, mat, g, o = {}) => impact(x, sr, C(), R, t * (0.96 + 0.08 * R()) + 0.001, mat, g * (0.88 + 0.24 * R()), { pitch: m.p, ...o }), rub = (t, d, g, o) => scrape(x, sr, R, t + 0.001, d * (0.92 + 0.16 * R()), g, o), twangs = (t, d, g, f) => twang(x, sr, C(), R, t, d, g, f);
  const body = (t, g) => { hit(t, m.rec, g, { pitch: m.p * 0.8, thud: 0.6, thudF: m.cav * 0.62, bounce: 0.15 }); }; // the whole receiver answering
  const steelMag = mm === 'steel' || mm === 'alu', magP = (mm === 'poly' ? 1.15 : 1) / (0.7 + 0.5 * mw), insert = (t, k = 1) => { rub(t, 0.075, 0.3 * k, { f: steelMag ? 2700 : 1500, shape: 0.6 }); hit(t + 0.02, mm, 0.25 * k, { pitch: magP * 1.2, thud: 0.1 }); hit(t + 0.078, mm, 0.75 * k * (0.7 + 0.4 * mw), { pitch: magP, thud: 0.7, thudF: 150 / (0.7 + 0.4 * mw), bounce: 0.2 }); body(t + 0.079, 0.32 * k); hit(t + 0.084, 'steel', 0.5 * k, { pitch: m.p * 1.25, ring: 0.6, thud: 0 }); };
  switch (type) {
    case 'magOut': if (m.act === 'revolver') { hit(0, 'steel', 0.4); break; }
      if (m.act === 'ak') { hit(0, 'steel', 0.6, { ring: 0.6 }); hit(0.05, mm, 0.6, { pitch: magP, thud: 0.4 }); rub(0.05, 0.12, 0.25, { f: 1300, shape: 0.2 }); hit(0.115, 'sheet', 0.3, { ring: 0.5 }); }
      else { hit(0, 'steel', 0.55, { pitch: m.p * 1.3, ring: 0.5, thud: 0.1 }); hit(0.016, mm, 0.4, { pitch: magP * 1.1, thud: 0.3 }); rub(0.018, 0.11, 0.38, { f: steelMag ? 2900 : 1600, shape: 0.25 }); hit(0.125, mm, 0.22, { pitch: magP, bounce: 0.5, thud: 0.1 }); } break;
    case 'magIn': if (m.act === 'ak') { hit(0, 'sheet', 0.4, { ring: 0.5 }); rub(0.01, 0.07, 0.2, { f: 1400 }); hit(0.085, mm, 0.9, { pitch: magP, thud: 0.7, thudF: 130 }); hit(0.088, 'sheet', 0.8, { pitch: 0.95, ring: 0.7, thud: 0.3, bounce: 0.35 }); hit(0.094, 'steel', 0.6, { ring: 0.6, thud: 0 }); } else insert(0); break;
    case 'magDrop': hit(0, mm, 0.3, { pitch: magP, thud: 0 }); rub(0, 0.09, 0.3, { f: steelMag ? 3000 : 1700, shape: 0.1 }); break;
    case 'magDropGround': { let t = 0.002, g = 0.9; for (let i = 0; i < 5; i++) { hit(t, mm, g, { pitch: magP * (0.9 + 0.35 * R()), ring: 1.3, thud: 0.5, thudF: 190, bounce: 0.4 }); if (mm !== 'poly') hit(t, 'sheet', g * 0.35, { pitch: magP * 1.3, thud: 0 }); t += 0.05 + 0.09 * R() * (1 - i * 0.15); g *= 0.52; } rub(t * 0.7, 0.1, 0.14, { f: 2100 }); break; }
    case 'magDropDirt': hit(0, 'dirt', 1, { thud: 1, thudF: 95 }); rub(0.004, 0.09, 0.3, { f: 1100, grain: 700, shape: 0 }); hit(0.004, mm, 0.18, { pitch: magP, ring: 0.5 }); break;
    case 'boltBack': { if (m.act === 'bolt') { rub(0, 0.15, 0.36, { f: 2100, shape: 0.6 }); hit(0.05, 'steel', 0.16, { ring: 0.5, thud: 0 }); hit(0.155, 'heavy', 0.75, { thud: 0.5, bounce: 0.25 }); body(0.156, 0.25); break; }
      const d = 0.07 + 0.05 * W; hit(0, 'steel', 0.32, { pitch: m.p * 1.15, ring: 0.6, thud: 0.1 }); rub(0.006, d, 0.38, { f: 1900 * big, shape: 0.7 }); if (m.act === 'roller') hit(0.02, 'steel', 0.4, { pitch: 0.9, ring: 0.6 }); twangs(0.03, 0.2, 0.14 * m.spring, 620 * m.p ** 1.6); hit(d + 0.012, m.bolt, 0.8, { thud: 0.5, bounce: 0.3, thudF: 160 }); body(d + 0.013, 0.35); break; }
    case 'boltForward': { if (m.act === 'bolt') { rub(0, 0.13, 0.34, { f: 2400, shape: 0.7 }); hit(0.045, 'brass', 0.22, { pitch: 0.7, ring: 0.35, thud: 0 }); hit(0.075, 'steel', 0.25, { ring: 0.4 }); hit(0.135, 'heavy', 0.8, { thud: 0.45 }); break; }
      const d = 0.018 + 0.014 * W; hit(0, 'steel', 0.42, { pitch: m.p * 1.3, ring: 0.5, thud: 0 }); rub(0.002, d, 0.42, { f: 2700 * big, shape: 1 }); hit(d + 0.002, m.bolt, 1, { thud: 0.55, thudF: 175, bounce: 0.34 }); body(d + 0.003, 0.5); hit(d + 0.0055, 'steel', 0.5, { pitch: m.p * 1.4, ring: 0.8, thud: 0 }); twangs(d, 0.24, 0.17 * m.spring, 720 * m.p ** 1.6); if (m.id === 'ak74m' || m.id === 'm249') hit(d + 0.02, 'sheet', 0.35, { ring: 0.9, bounce: 0.5, thud: 0 }); break; }
    case 'boltLock': hit(0, 'steel', 0.8, { pitch: m.p * 1.25, ring: 0.7, thud: 0.2 }); hit(0.007, m.bolt, 0.4, { thud: 0.3 }); break;
    case 'boltUp': hit(0, 'steel', 0.5, { ring: 0.6, thud: 0.1 }); rub(0.004, 0.06, 0.3, { f: 1700, q: 1.4, shape: 0.3 }); hit(0.064, 'heavy', 0.75, { pitch: 1.1, ring: 0.7, thud: 0.35 }); break;
    case 'boltDown': rub(0, 0.045, 0.3, { f: 1900, q: 1.4, shape: 0.8 }); hit(0.048, 'heavy', 0.85, { pitch: 1.05, ring: 0.6, thud: 0.5 }); hit(0.056, 'steel', 0.45, { pitch: 1.3, ring: 0.5, thud: 0 }); break;
    case 'pumpBack': hit(0, 'steel', 0.45, { ring: 0.5 }); rub(0.004, 0.08, 0.5, { f: 1500, shape: 0.5, grain: 1200 }); hit(0.03, 'hull', 0.3, { thud: 0 }); hit(0.088, 'heavy', 1, { thud: 0.7, thudF: 140, bounce: 0.35 }); body(0.09, 0.45); hit(0.097, 'sheet', 0.3, { ring: 0.7, thud: 0 }); break;
    case 'pumpForward': rub(0, 0.075, 0.5, { f: 1800, shape: 0.8, grain: 1200 }); hit(0.02, 'hull', 0.35, { thud: 0 }); hit(0.045, 'steel', 0.3, { ring: 0.4 }); hit(0.08, 'heavy', 1, { pitch: m.p * 1.12, thud: 0.75, thudF: 165, bounce: 0.3 }); hit(0.086, 'steel', 0.7, { pitch: 1.15, ring: 0.8, thud: 0 }); body(0.082, 0.4); break;
    case 'shellIn': if (m.act === 'revolver') { for (let i = 0; i < 6; i++) hit(0.004 + i * 0.006 * (1 + R()), 'brass', 0.35, { pitch: 0.75, ring: 0.25, thud: 0.15 }); hit(0.05, 'steel', 0.6, { thud: 0.4 }); rub(0.01, 0.05, 0.22, { f: 3200 }); }
      else { hit(0, 'hull', 0.5, { thud: 0.3 }); rub(0.004, 0.09, 0.32, { f: 1200, shape: 0.6 }); twangs(0.05, 0.1, 0.06, 480); hit(0.098, 'steel', 0.8, { pitch: 1.05, ring: 0.6, thud: 0.4 }); } break;
    case 'cylinderOpen': hit(0, 'steel', 0.5, { pitch: 1.3, ring: 0.5, thud: 0 }); hit(0.045, 'heavy', 0.7, { pitch: 1.35, thud: 0.4 }); for (let i = 0; i < 6; i++) hit(0.075 + 0.033 * i * (1 + 0.12 * i), 'steel', 0.17 * (1 - i * 0.12), { pitch: 1.7, ring: 0.35, thud: 0, bounce: 0 }); break;
    case 'cylinderClose': rub(0, 0.03, 0.2, { f: 2100 }); hit(0.032, 'heavy', 1, { pitch: 1.4, thud: 0.6, thudF: 200 }); hit(0.039, 'steel', 0.6, { pitch: 1.25, ring: 0.7, thud: 0 }); break;
    case 'casesOut': hit(0, 'steel', 0.55, { pitch: 1.1, ring: 0.5 }); rub(0, 0.05, 0.25, { f: 3400 }); for (let i = 0; i < 14; i++) impact(x, sr, rng(h + i % 6), R, 0.03 + 0.24 * R() ** 1.4, 'brass', 0.24 * (0.4 + R()), { pitch: 0.75 + 0.35 * R(), ring: 0.55, thud: 0, bounce: 0.3 }); break;
    case 'coverOpen': hit(0, 'steel', 0.55, { ring: 0.5 }); rub(0.02, 0.17, 0.16, { f: 1500, q: 2 }); hit(0.2, 'sheet', 0.8, { pitch: 0.82, ring: 1.1, thud: 0.4, bounce: 0.5 }); break;
    case 'coverClose': rub(0, 0.03, 0.12, { f: 1500 }); hit(0.03, 'sheet', 1, { pitch: 0.75, ring: 1.1, thud: 0.8, thudF: 130, bounce: 0.4 }); hit(0.033, 'heavy', 0.8, { pitch: 0.9, thud: 0.3 }); hit(0.045, 'steel', 0.55, { ring: 0.7, thud: 0 }); break;
    case 'beltIn': for (let i = 0; i < 16; i++) impact(x, sr, rng(h + i % 5), R, 0.36 * R() ** 0.8, R() < 0.6 ? 'brass' : 'steel', 0.2 * (0.4 + R()), { pitch: 0.7 + 0.5 * R(), ring: 0.4, thud: 0, bounce: 0.25 }); hit(0.38, 'steel', 0.6, { thud: 0.3 }); hit(0.42, 'sheet', 0.3, { ring: 0.5 }); break;
    case 'selector': if (m.act === 'ak') { rub(0, 0.05, 0.35, { f: 3000, q: 2, shape: 0.4 }); hit(0.052, 'sheet', 1, { pitch: 1.2, ring: 0.9, thud: 0.2 }); hit(0.004, 'steel', 0.35, { ring: 0.5, thud: 0 }); } else if (m.act === 'revolver') { hit(0, 'steel', 0.35, { pitch: 1.4, ring: 0.4, thud: 0 }); hit(0.035, 'steel', 0.5, { pitch: 1.2, ring: 0.5, thud: 0 }); hit(0.075, 'steel', 1, { ring: 0.7, thud: 0.25 }); }
      else { hit(0, 'steel', 0.35, { pitch: 1.5, ring: 0.3, thud: 0, bounce: 0 }); hit(0.018, m.rec === 'poly' ? 'poly' : 'alu', 0.9, { pitch: 1.5, ring: 0.6, thud: 0.15, bounce: 0.15 }); hit(0.019, 'steel', 0.6, { pitch: 1.5, ring: 0.4, thud: 0 }); } break;
    case 'tap': hit(0, 'hand', 1, { thud: 0.8, thudF: 140 / (0.8 + 0.2 * W), bounce: 0.1, pitch: 1 }); hit(0.001, m.rec, 0.28, { ring: 0.5, thud: 0 }); if (R() < 0.6) hit(0.02 + 0.03 * R(), 'steel', 0.12, { pitch: 1.4, ring: 0.4, thud: 0 }); break;
    case 'cloth': { let t = 0; for (let i = 0; i < 3; i++) { const d = 0.07 + 0.09 * R(); rub(t, d, 0.5 * (0.5 + 0.7 * R()), { f: 900 + 500 * R(), q: 0.6, grain: 5200, shape: 0.1, f2: 1500 }); t += d * (0.5 + 0.5 * R()); } biquad(x, sr, 'lp', 3000, 0.6); const e = t * sr + 0.06 * sr; for (let i = 0; i < n; i++) x[i] *= Math.sin(Math.PI * Math.min(1, i / e)) ** 1.2; break; }
    case 'triggerReset': hit(0, 'steel', 1, { pitch: 1.7, ring: 0.25, thud: 0, bounce: 0.1 }); break;
    case 'dead': hit(0, 'steel', 0.6, { pitch: 1.5, ring: 0.3, thud: 0.1 }); hit(0.012, m.rec, 0.4, { ring: 0.3, thud: 0.2 }); break;
    case 'dry': // sear breaks, then the hammer, striker or open bolt lands
      hit(0, 'steel', 0.25, { pitch: 1.6, ring: 0.3, thud: 0, bounce: 0 });
      if (m.act === 'belt') { rub(0.002, 0.03, 0.4, { f: 1700, shape: 1 }); hit(0.034, 'heavy', 1, { thud: 0.8, thudF: 130 }); body(0.035, 0.6); hit(0.05, 'sheet', 0.4, { ring: 0.9 }); }
      else if (m.act === 'pistol' && m.rec === 'poly') { hit(0.004, 'steel', 0.8, { pitch: 1.35, ring: 0.35, thud: 0.1 }); hit(0.0045, 'poly', 0.6, { pitch: 1.4, thud: 0.3 }); }
      else { hit(0.006, 'steel', 1, { pitch: m.p * 1.1, ring: 0.8, thud: 0.3 }); body(0.007, m.act === 'ak' ? 0.5 : 0.28); if (m.spring > 0.5) twangs(0.007, 0.16, 0.08, 800); } break;
    default: hit(0, m.rec, 0.5);
  }
  biquad(x, sr, 'hp', 70, 0.7); const pk = peak(x) || 1, fade = Math.min(n, 0.03 * sr); for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] / pk * 1.35) / 0.874 * Math.min(1, (n - i) / fade); return x;
}
