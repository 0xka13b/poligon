// node src/audio/gun-analyze.mjs OUTDIR [ids|all] [--mech] [--wav]: numbers per weapon (dry report, action, full mix with the outdoor tail) and raw float files for spectrograms.
import fs from 'node:fs';
import { computeStats, WEAPON_ORDER } from '../data/weapons.js';
import { voiceOf, renderShot, renderAction } from './gun-voices.js';
import { mechOf, renderMech, MECH } from './gun-mech.js';
import { outdoorIR } from './gun-ir.js';
import { convolve, fft, peak } from './gun-dsp.js';
const sr = 48000, a = process.argv.slice(2), dir = a[0], ids = !a[1] || a[1] === 'all' || a[1][0] === '-' ? WEAPON_ORDER : a[1].split(','); fs.mkdirSync(dir, { recursive: true });
export function measure(x) {
  const pk = peak(x), i0 = x.findIndex((v) => Math.abs(v) > pk * 0.1), win = (t0, t1) => { let s = 0, c = 0; for (let i = i0 + ((t0 * sr) | 0); i < Math.min(x.length, i0 + t1 * sr); i++) { s += x[i] * x[i]; c++; } return Math.sqrt(s / Math.max(1, c)); }, dB = (v) => 20 * Math.log10(v + 1e-9);
  const N = 32768, re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N && i0 + i < x.length; i++) re[i] = x[Math.max(0, i0 - 40 + i)]; fft(re, im); let num = 0, den = 0; const bands = new Array(8).fill(0); for (let k = 1; k < N / 2; k++) { const f = k * sr / N, p = re[k] ** 2 + im[k] ** 2, m = Math.sqrt(p); num += f * m; den += m; const b = Math.round(Math.log2(f / 63)); if (b >= 0 && b < 8) bands[b] += p; } const tot = bands.reduce((s, v) => s + v, 0);
  const h = 0.008, E = []; for (let t = 0; t < (x.length - i0) / sr - h; t += h / 2) E.push(dB(win(t, t + h))); const e0 = Math.max(...E), T = (d) => { for (let i = E.length - 1; i >= 0; i--) if (E[i] > e0 - d) return Math.round((i + 1) * h / 2 * 1000); return 0; }; let clip = 0; for (let i = i0; i < i0 + 0.05 * sr && i < x.length; i++) if (Math.abs(x[i]) > pk * 0.9) clip++;
  return { peak: +pk.toFixed(2), crest100: +(dB(pk) - dB(win(0, 0.1))).toFixed(1), rms100: +dB(win(0, 0.1)).toFixed(1), rms400: +dB(win(0, 0.4)).toFixed(1), centroid: Math.round(num / den), T10: T(10), T20: T(20), T40: T(40), clipMs: +(clip / sr * 1000).toFixed(1), bands: bands.map((b) => Math.round(10 * Math.log10(b / tot + 1e-9))).join(' ') };
}
const save = (name, x) => fs.writeFileSync(`${dir}/${name}.f32`, Buffer.from(x.buffer, x.byteOffset, x.byteLength)), mono = ([l, r]) => l.map((v, i) => (v + r[i]) / 2), rows = {}, ir = mono(outdoorIR(sr)); let e = 0; for (const v of ir) e += v * v; const irk = 1 / Math.sqrt(e);
if (a.includes('--mech')) for (const id of ids) { const m = mechOf(computeStats(id, {})); const all = []; for (const t of Object.keys(MECH)) { const x = renderMech(m, t, 1, sr); rows[`${id}.${t}`] = measure(x); all.push(...x, ...new Float32Array(4800)); } save(`${id}.mech`, Float32Array.from(all)); }
else for (const id of ids) for (const [tag, L] of [['', {}], ['.supp', id === 'mp5' ? { barrel: 'sd' } : { muzzle: 'supp' }], ...(id === 'm4a1' ? [['.cqbbrake', { barrel: 'cqb', muzzle: 'brake' }], ['.suppsub', { muzzle: 'supp', ammo: 'sub' }], ['.supp2', { muzzle: 'suppk' }]] : [])]) {
  const s = computeStats(id, L), v = voiceOf(s); if (tag && !v.sup && !v.brake) continue; let t = performance.now(); for (let i = 1; i < 4; i++) renderShot(v, i, sr); t = (performance.now() - t) / 3; const x = mono(renderShot(v, 1, sr)), act = renderAction(v, 1, sr); rows[id + tag] = { ...measure(x), ms: Math.round(t) }; save(id + tag, x);
  if (!tag) { rows[id + '.act'] = measure(act); } const mix = convolve(x, ir), k = irk * 0.3; const full = new Float32Array(x.length + ir.length); for (let i = 0; i < full.length; i++) full[i] = (x[i] ?? 0) + (act[i] ?? 0) * (v.sup ? 0.5 : 0.16) + mix[i] * k; save(id + tag + '.mix', full);
}
console.table(rows);
