/** Bullet drop against distance, 0-800 m. The line of sight is the zero line. */
import { num } from './hud-util.js';
const W = 268, H = 112, X0 = 30, X1 = 262, Y0 = 9, Y1 = 94, FAR = 800, STEPS = [0.5, 1, 2, 3, 5, 10, 20, 40, 80];
/** flat-fire approximation, used only until the ballistics system is there */
function fallback(s, { max, step }) { const out = [], k = 0.00055 / Math.max(0.05, s.ammo.bc) * 0.35, z = s.zero ?? 100, y = (d) => { const t = (Math.exp(k * d) - 1) / (k * s.mv); return -4.905 * t * t; }, a = (0.05 - y(z)) / z; for (let d = 0; d <= max; d += step) { const v = s.mv * Math.exp(-k * d); out.push({ d, drop: y(d) + a * d - 0.05, v, energy: 0.5 * s.ammo.mass * v * v }); } return out; }
export function createPlot(ctx, root) {
  root.innerHTML = `<div class="gs-row"><span class="gs-k">Траектория</span><b class="gs-num" aria-live="off"></b></div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Падение пули на дистанции до 800 метров"><defs><clipPath id="gs-clip"><rect x="${X0}" y="${Y0 - 6}" width="${X1 - X0}" height="${Y1 - Y0 + 6}"/></clipPath></defs><g class="grid"></g><g clip-path="url(#gs-clip)"><path class="gh"/><path class="cu"/></g><g class="mk"></g><g class="cur" hidden><line y1="${Y0 - 4}" y2="${Y1}"/><circle r="2.6"/></g></svg>`;
  const $ = (s) => root.querySelector(s), out = $('b'), svg = $('svg'), grid = $('.grid'), cu = $('.cu'), gh = $('.gh'), mk = $('.mk'), cur = $('.cur'); let A = [], stats = null, lo = -10, hi = 0.5;
  const table = (s) => { try { const t = ctx.ballistics?.trajectory?.(s, { max: FAR, step: 20 }); if (t?.length > 2) return t; } catch (e) { console.warn('[gunsmith] trajectory', e); } return fallback(s, { max: FAR, step: 20 }); };
  const X = (d) => X0 + d / FAR * (X1 - X0), Y = (m) => Y0 + (hi - m) / (hi - lo) * (Y1 - Y0), path = (t) => 'M' + t.map((p) => `${X(p.d).toFixed(1)} ${Math.min(400, Y(p.drop)).toFixed(1)}`).join('L');
  const line = (p) => `${num(p.d)} м  ${Math.abs(p.drop) < 1 ? `${num(p.drop * 100)} см` : `${num(p.drop, 1)} м`}  ${num(p.v)} м/с`;
  function rest() { cur.setAttribute('hidden', ''); const p = A.find((q) => q.d >= 300) ?? A.at(-1); if (p) out.textContent = line(p); }
  function set(s) {
    stats = s; A = table(s); gh.setAttribute('d', ''); const min = Math.min(...A.map((p) => p.drop)), reach = -min * 1.02; const n = STEPS.find((x) => x >= Math.min(reach, 40)) ?? 40; lo = -n; hi = n * 0.09; let g = ''; // past 40 m the curve simply leaves the sheet
    for (let d = 0; d <= FAR; d += 100) g += `<line x1="${X(d)}" x2="${X(d)}" y1="${d % 200 ? Y1 - 3 : Y0 - 4}" y2="${Y1}"${d % 200 ? '' : ' class="v"'}/>${d % 200 ? '' : `<text x="${X(d)}" y="${H - 6}" text-anchor="${d === FAR ? 'end' : d ? 'middle' : 'start'}">${d}${d === FAR ? ' м' : ''}</text>`}`;
    for (const m of [0, lo / 2, lo]) g += `<line x1="${X0}" x2="${X1}" y1="${Y(m)}" y2="${Y(m)}"${m ? '' : ' class="z"'}/><text x="${X0 - 4}" y="${Y(m) + 3}" text-anchor="end">${num(m, m % 1 ? (m * 10 % 1 ? 2 : 1) : 0)}</text>`; grid.innerHTML = g; cu.setAttribute('d', path(A));
    const k = A.findIndex((p) => p.v < 340), q = A[k]; mk.innerHTML = k > 0 && q.drop > lo ? `<line x1="${X(q.d)}" x2="${X(q.d)}" y1="${Y(q.drop) - 5}" y2="${Y(q.drop) + 5}"/><text x="${X(q.d) + (q.d > 400 ? -3 : 0)}" y="${Math.min(Y1 - 4, Y(q.drop) + 21)}" text-anchor="${q.d > 400 ? 'end' : 'start'}">дозвук с ${q.d} м</text>` : ''; rest();
  }
  svg.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(), d = Math.round(((e.clientX - r.left) / r.width * W - X0) / (X1 - X0) * FAR / 20), p = A[Math.max(0, Math.min(A.length - 1, d))]; if (!p) return; cur.removeAttribute('hidden'); cur.children[0].setAttribute('x1', X(p.d)); cur.children[0].setAttribute('x2', X(p.d)); cur.children[1].setAttribute('cx', X(p.d)); cur.children[1].setAttribute('cy', Math.min(Y1, Y(p.drop))); out.textContent = line(p); });
  svg.addEventListener('pointerleave', rest);
  return { set, ghost(s) { if (!s || (s.mv === stats.mv && s.ammoId === stats.ammoId)) { gh.setAttribute('d', ''); return; } gh.setAttribute('d', path(table(s))); } };
}
