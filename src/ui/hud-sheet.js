// The target sheet through a spotting scope: a close-up around the group with this string's holes ringed.
import { el, text, flag, num, plural } from './hud-util.js';
import { clamp, damp } from '../core/math.js';
const HOLD = 4, W0 = 232, H0 = 250;
export function createSheet(ctx, parent) {
  const box = el('hud-sheet plate', parent), on = flag(box, 'on', false), head = el('head', box), name = text(el('', head, 'span')), dist = text(el('dim', head, 'span')), cv = el('pic', box, 'canvas'), g = cv.getContext('2d');
  const foot = el('foot', box), cell = (k) => { const c = el('', foot); const b = text(el('', c, 'b')), u = text(el('dim', c, 'span', k)); return [b, u]; }, [shots, unit] = cell('пробоин'), [size] = cell('разброс, мм'), [moa] = cell('MOA');
  let t = null, from = 0, rev = -1, left = 0, k = 1, W = W0, H = H0, view = { x: 0, y: 0, s: 400 }, goal = { x: 0, y: 0, s: 400 }, moving = false;
  function hit(target, distance) {
    if (!target.canvas || !target.hits) return; if (target !== t || left <= 0) { const first = t !== target; t = target; from = Math.max(0, t.hits.length - 1); rev = -1; if (first) name(t.name ?? 'Мишень'); view.x = view.y = 0; view.s = t.sizeM[1] * 1000; } left = HOLD; dist(`${num(distance)} м`);
    if (from >= t.hits.length) from = Math.max(0, t.hits.length - 1); // the sheet was changed in between
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of t.hits) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const [w, h] = [t.sizeM[0] * 1000, t.sizeM[1] * 1000], a = W / H, s = clamp(Math.max(y1 - y0, (x1 - x0) / a) * 1.3 + 50, 170, Math.max(h, w / a)), hw = Math.max(0, (w - s * a) / 2), hh = Math.max(0, (h - s) / 2); goal.s = s; goal.x = clamp((x0 + x1) / 2, -hw, hw); goal.y = clamp((y0 + y1) / 2, -hh, hh); moving = true;
    const G = t.group; if (G) { shots(num(G.shots)); unit(plural(G.shots, 'пробоина', 'пробоины', 'пробоин')); size(G.shots > 1 ? num(G.extremeSpreadMm) : '—'); moa(G.shots > 1 ? num(G.moa, 1) : '—'); }
  }
  function draw() {
    const c = t.canvas, ppm = c.width / (t.sizeM[0] * 1000), z = H / view.s, X = (x) => W / 2 + (x - view.x) * z, Y = (y) => H / 2 - (y - view.y) * z, sw = c.width / ppm * z, sh = c.height / ppm * z;
    g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = '#2b2c26'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(c, X(0) - sw / 2, Y(0) - sh / 2, sw, sh);
    const n = t.hits.length, G = t.group; for (let i = Math.max(from, n - 40); i < n; i++) { const p = t.hits[i], r = Math.max(5.5, p.r * z + 3), newest = i === n - 1; for (const [st, lw] of [['rgba(13,14,12,.75)', newest ? 4 : 3], ['#ff5a1f', newest ? 2 : 1.2]]) { g.strokeStyle = st; g.lineWidth = lw; g.beginPath(); g.arc(X(p.x), Y(p.y), r, 0, 7); g.stroke(); } if (newest) { g.fillStyle = '#ff5a1f'; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillRect(X(p.x) + a * (r + 4) - (a ? 3 : 1), Y(p.y) + b * (r + 4) - (b ? 3 : 1), a ? 6 : 2, b ? 6 : 2); } }
    if (G?.shots > 1) { const x = X(G.centre.x), y = Y(G.centre.y); for (const [st, lw] of [['rgba(13,14,12,.8)', 3], ['#e4e0d2', 1]]) { g.strokeStyle = st; g.lineWidth = lw; g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x + 7, y); g.moveTo(x, y - 7); g.lineTo(x, y + 7); g.stroke(); } }
    // 50 mm bar
    const L = 50 * z, bx = W - 10 - L, by = H - 11; g.fillStyle = 'rgba(13,14,12,.72)'; g.fillRect(bx - 6, by - 14, L + 12, 21); g.fillStyle = '#e4e0d2'; g.fillRect(bx, by, L, 1.5); g.fillRect(bx, by - 4, 1.5, 5); g.fillRect(bx + L - 1.5, by - 4, 1.5, 5); g.font = `500 ${Math.round(11 * W / W0)}px "Sofia Sans Extra Condensed"`; g.textAlign = 'center'; g.fillText('5 см', bx + L / 2, by - 3);
  }
  return {
    hit, get open() { return left > 0; },
    size(u, dpr) { W = Math.round(W0 * u); H = Math.round(H0 * u); k = dpr; cv.width = W * dpr; cv.height = H * dpr; rev = -1; },
    update(dt, visible) {
      if (left > 0) left -= dt; const show = visible && left > 0 && !!t; on(show); if (!show) return;
      if (moving) { view.x = damp(view.x, goal.x, 9, dt); view.y = damp(view.y, goal.y, 9, dt); view.s = damp(view.s, goal.s, 9, dt); if (Math.abs(view.s - goal.s) + Math.abs(view.x - goal.x) + Math.abs(view.y - goal.y) < 0.4) { Object.assign(view, goal); moving = false; } rev = -1; }
      if (rev !== t.rev) { rev = t.rev; draw(); }
    },
  };
}
