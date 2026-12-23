// Printed targets, drawn in millimetres with the origin at the sheet centre and Y pointing down. score(x, y, r) uses the same frame.
import { rng } from '../core/math.js';
const SANS = '"Sofia Sans Extra Condensed", "Arial Narrow", Arial, sans-serif', NUM = 'Arial, Helvetica, sans-serif', MONO = '"Martian Mono Variable", Menlo, monospace';
const INK = '#191815';
const text = (c, s, x, y, size, { font = SANS, w = 700, color = INK, align = 'center', base = 'middle' } = {}) => { c.font = `${w} ${size}px ${font}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y); };
const ring = (c, x, y, r, stroke, lw, fill) => { c.beginPath(); c.arc(x, y, r, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } };
let noise; const grain = () => { if (noise) return noise; noise = document.createElement('canvas'); noise.width = noise.height = 256; const g = noise.getContext('2d'), d = g.createImageData(256, 256), r = rng(4); for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return noise; };
function stock(c, w, h, color, r, kind) {
  c.fillStyle = color; c.fillRect(-w / 2, -h / 2, w, h);
  c.save(); c.globalCompositeOperation = 'multiply';
  c.globalAlpha = kind === 'card' ? 0.13 : 0.06; for (let i = 0; i < 2; i++) { c.save(); c.scale(i ? 1.9 : 0.42, i ? 0.6 : 0.42); c.fillStyle = c.createPattern(grain(), 'repeat'); c.fillRect(-w * 1.3, -h * 1.3, w * 2.6, h * 2.6); c.restore(); }
  c.globalAlpha = 1;
  // damp tide marks and handling dirt
  for (let i = 0; i < 5; i++) { const x = r.range(-w / 2, w / 2), y = r() < 0.6 ? h / 2 * r.range(0.6, 1.1) : r.range(-h / 2, h / 2), R = r.range(40, 170), g = c.createRadialGradient(x, y, R * 0.3, x, y, R), a = r.range(0.04, 0.11); g.addColorStop(0, `rgba(120,96,58,${a * 0.5})`); g.addColorStop(0.9, `rgba(120,96,58,${a})`); g.addColorStop(1, 'rgba(120,96,58,0)'); c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h); }
  if (kind === 'card') { c.strokeStyle = 'rgba(92,60,24,.06)'; c.lineWidth = 1.6; for (let y = -h / 2; y < h / 2; y += 6.2) { c.beginPath(); c.moveTo(-w / 2, y); c.lineTo(w / 2, y); c.stroke(); } }
  const e = c.createLinearGradient(0, -h / 2, 0, h / 2); e.addColorStop(0, 'rgba(90,76,50,.10)'); e.addColorStop(0.05, 'rgba(90,76,50,0)'); e.addColorStop(0.9, 'rgba(90,76,50,0)'); e.addColorStop(1, 'rgba(90,70,40,.22)'); c.fillStyle = e; c.fillRect(-w / 2, -h / 2, w, h); c.restore();
}
/** uneven ink: speckle of the stock showing through big solid areas */
function wearInk(c, w, h, r, n = 260, color = 'rgba(226,218,196,.35)') { c.fillStyle = color; for (let i = 0; i < n; i++) { const s = r.range(0.2, 0.75); c.fillRect(r.range(-w / 2, w / 2), r.range(-h / 2, h / 2), s * r.range(1, 3), s); } }
function creases(c, w, h) { for (const [x0, y0, x1, y1] of [[-w / 2, 0, w / 2, 0], [0, -h / 2, 0, h / 2]]) { c.lineWidth = 0.9; c.strokeStyle = 'rgba(70,60,40,.13)'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.lineWidth = 0.6; c.strokeStyle = 'rgba(255,252,240,.35)'; c.beginPath(); c.moveTo(x0 + 0.8, y0 + 0.8); c.lineTo(x1 + 0.8, y1 + 0.8); c.stroke(); } }
function footer(c, w, h, name, extra = '') { const y = h / 2 - 13; text(c, name, -w / 2 + 16, y, 11, { align: 'left' }); text(c, extra, w / 2 - 16, y, 9, { align: 'right', w: 500 }); }

const precision = { id: 'issf25', name: 'Пистолетная 25/50 м', w: 550, h: 590,
  draw(c, r) {
    const { w, h } = this; stock(c, w, h, '#e6dfca', r); creases(c, w, h); c.save(); c.translate(0, -12); ring(c, 0, 0, 100, null, 0, '#161513');
    for (let i = 1; i <= 10; i++) { const R = 25 * (11 - i); ring(c, 0, 0, R, i >= 7 ? '#e4dcc6' : INK, 0.55); } ring(c, 0, 0, 12.5, '#e4dcc6', 0.55);
    for (let i = 1; i <= 9; i++) { const d = 25 * (10.5 - i), col = i >= 7 ? '#e4dcc6' : INK; for (const [x, y] of [[d, 0], [-d, 0], [0, d], [0, -d]]) text(c, i, x, y + 0.6, 10, { font: NUM, w: 400, color: col }); }
    c.restore(); wearInk(c, 200, 200, r, 160); footer(c, w, h, 'МИШЕНЬ № 4', 'ПИСТОЛЕТ 25/50 М · 10 = Ø50 ММ'); },
  score(x, y, br) { const d = Math.max(0, Math.hypot(x, y + 12) - br); if (d <= 12.5) return ['X', 10]; const s = 10 - Math.floor(d / 25); return s > 0 ? [String(s), s] : ['вне', 0]; } };

const rapid = { id: 'rapid', name: 'Скоростная 25 м', w: 550, h: 560,
  draw(c, r) { const { w, h } = this; stock(c, w, h, '#e3dcc8', r); creases(c, w, h); c.save(); c.translate(0, -12); ring(c, 0, 0, 250, null, 0, '#171614'); wearInk(c, 420, 420, r, 420);
    for (let i = 5; i <= 10; i++) ring(c, 0, 0, 50 + 40 * (10 - i), '#e4dcc6', 0.9); ring(c, 0, 0, 25, '#e4dcc6', 0.7); c.fillStyle = '#e4dcc6'; c.fillRect(-250, -2.5, 125, 5); c.fillRect(125, -2.5, 125, 5);
    for (let i = 5; i <= 9; i++) for (const s of [-1, 1]) text(c, i, 0, s * (30 + 40 * (10 - i)), 11, { font: NUM, w: 400, color: '#e4dcc6' });
    c.restore(); footer(c, w, h, 'СКОРОСТНАЯ СТРЕЛЬБА', '5 ВЫСТРЕЛОВ: 8 / 6 / 4 С'); },
  score(x, y, br) { const d = Math.max(0, Math.hypot(x, y + 12) - br); if (d <= 25) return ['X', 10]; if (d <= 50) return ['10', 10]; const s = 9 - Math.floor((d - 50) / 40); return s >= 5 ? [String(s), s] : ['вне', 0]; } };

// 18 x 30 inch action-shooting cardboard
const B = [[-76, -381], [76, -381], [76, -229], [152, -229], [229, -152], [229, 152], [114, 381], [-114, 381], [-229, 152], [-229, -152], [-152, -229], [-76, -229]];
const poly = (c, P) => { c.beginPath(); P.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
const cardboard = { id: 'ipsc', name: 'IPSC картон', w: 458, h: 762, stiff: true, outline: B,
  draw(c, r) { const { w, h } = this; c.save(); poly(c, B); c.clip(); stock(c, w, h, '#b08a58', r, 'card'); c.restore(); c.save();
    // perforation: punched slits, drawn one by one (dashed strokes vanish on some GPU canvases)
    const line = (P) => P.forEach((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 5.4); for (let k = 0; k < n; k++) { const t0 = k / n, t1 = t0 + 0.6 / n, X = (t) => a[0] + (b[0] - a[0]) * t, Y = (t) => a[1] + (b[1] - a[1]) * t; for (const [o, col] of [[0.8, 'rgba(240,212,166,.5)'], [0, 'rgba(54,33,13,.85)']]) { c.strokeStyle = col; c.lineWidth = 1.1; c.beginPath(); c.moveTo(X(t0) + o, Y(t0) + o); c.lineTo(X(t1) + o, Y(t1) + o); c.stroke(); } } });
    line([[-75, -200], [75, -200], [75, 79], [-75, 79]]); line([[-152, -229], [152, -229], [152, 120], [76, 254], [-76, 254], [-152, 120]]); line([[-51, -330], [51, -330], [51, -279], [-51, -279]]);
    for (const [s, x, y] of [['A', 0, -60], ['A', 0, -304], ['C', 114, -60], ['C', -114, -60], ['D', 192, -60], ['D', -192, -60]]) text(c, s, x, y, 13, { font: NUM, w: 400, color: 'rgba(66,42,18,.6)' });
    poly(c, B); c.lineWidth = 4; c.strokeStyle = 'rgba(70,44,18,.4)'; c.stroke(); c.restore(); },
  score(x, y, r) { const a = Math.abs(x) - r; if (a <= 75 && y + r >= -200 && y - r <= 79) return ['A', 5]; if (a <= 51 && y + r >= -330 && y - r <= -279) return ['A', 5]; if (y < -229) return ['C', 3]; const lim = y <= 120 ? 152 : 152 - (y - 120) * 76 / 134; return a <= lim && y - r <= 254 ? ['C', 3] : ['D', 1]; } };

let hitCtx; const inside = (p, x, y) => (hitCtx ??= document.createElement('canvas').getContext('2d')).isPointInPath(p, x, y);
const TORSO = 'M-52 -152 C-60 -176 -62 -196 -58 -214 C-52 -246 -30 -262 0 -262 C30 -262 52 -246 58 -214 C62 -196 60 -176 52 -152 C50 -138 54 -130 70 -124 L150 -98 C196 -84 214 -58 222 -14 L238 250 L-238 250 L-222 -14 C-214 -58 -196 -84 -150 -98 L-70 -124 C-54 -130 -50 -138 -52 -152 Z';
const chest = { id: 'chest', name: 'Грудная фигура', w: 540, h: 620, cy: 40,
  draw(c, r) { const { w, h, cy } = this; stock(c, w, h, '#ddd5bd', r); creases(c, w, h); const p = (this.path ??= new Path2D(TORSO)); c.fillStyle = '#2f3527'; c.fill(p); c.save(); c.clip(p);
    c.fillStyle = 'rgba(12,14,9,.28)'; for (let i = 0; i < 26; i++) { c.beginPath(); c.ellipse(r.range(-230, 230), r.range(-250, 250), r.range(20, 60), r.range(8, 26), r.range(-0.7, 0.7), 0, 7); c.fill(); } wearInk(c, 480, 520, r, 800);
    for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(0, cy, 40 + 42 * i, 52 + 48 * i, 0, 0, 7); c.lineWidth = 1.5; c.strokeStyle = '#d5cdb4'; c.stroke(); } ring(c, 0, -206, 26, '#d5cdb4', 1.5);
    c.restore(); text(c, '10', 0, cy, 28, { color: '#d5cdb4' }); text(c, '9', 0, -206, 24, { color: '#d5cdb4' });
    for (let i = 1; i < 5; i++) { const x = 19 + 42 * i; for (const s of [-1, 1]) text(c, 10 - i, s * x, cy, 22, { color: '#d5cdb4' }); } text(c, '5', 0, -150, 20, { color: '#d5cdb4' });
    footer(c, w, h, 'ГРУДНАЯ ФИГУРА С ЗОНАМИ', 'МИШЕНЬ № 7 · 50 × 50 СМ'); },
  score(x, y, br) { this.path ??= new Path2D(TORSO); if (!inside(this.path, x, y) && !inside(this.path, x * (1 - br / 200), y + br * 0.7)) return ['вне', 0]; if (Math.hypot(x, y + 206) - br <= 26) return ['9', 9]; for (let i = 0; i < 5; i++) if (Math.hypot(x / (40 + 42 * i + br), (y - this.cy) / (52 + 48 * i + br)) <= 1) return [String(10 - i), 10 - i]; return ['5', 5]; } };

const zero = { id: 'zero', name: 'Пристрелочная сетка', w: 440, h: 580,
  draw(c, r) { const { w, h } = this; stock(c, w, h, '#e9e4d3', r); c.save(); c.translate(0, -15);
    for (let i = -19; i <= 19; i++) { const b = i % 5 === 0; c.lineWidth = b ? 0.7 : 0.28; c.strokeStyle = b ? '#7d3a24' : 'rgba(150,84,58,.75)'; c.beginPath(); c.moveTo(i * 10, -230); c.lineTo(i * 10, 230); c.stroke(); }
    for (let j = -23; j <= 23; j++) { const b = j % 5 === 0; c.lineWidth = b ? 0.7 : 0.28; c.strokeStyle = b ? '#7d3a24' : 'rgba(150,84,58,.75)'; c.beginPath(); c.moveTo(-190, j * 10); c.lineTo(190, j * 10); c.stroke(); }
    c.fillStyle = INK; c.fillRect(-190, -1, 380, 2); c.fillRect(-1, -230, 2, 460);
    const dia = (x, y, s) => { c.fillStyle = INK; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x, y + s); c.lineTo(x - s, y); c.fill(); c.fillStyle = '#e9e4d3'; const k = s * 0.36; c.beginPath(); c.moveTo(x, y - k); c.lineTo(x + k, y); c.lineTo(x, y + k); c.lineTo(x - k, y); c.fill(); };
    dia(0, 0, 40); for (const x of [-120, 120]) for (const y of [-150, 150]) dia(x, y, 22);
    for (let i = -15; i <= 15; i += 5) if (i) { const lab = (x, y) => { c.fillStyle = '#e9e4d3'; c.fillRect(x - 7, y - 5, 14, 10); text(c, Math.abs(i), x, y + 0.5, 9.5, { font: NUM }); }; lab(i * 10, 10); lab(12, i * 10); } c.restore();
    text(c, 'ПРИСТРЕЛКА', -w / 2 + 25, -h / 2 + 22, 24, { align: 'left' }); text(c, '1 КЛЕТКА = 1 СМ', w / 2 - 25, -h / 2 + 22, 15, { align: 'right' });
    text(c, '25 М: 1 КЛЕТКА = 1.4 MOA', -w / 2 + 25, h / 2 - 32, 12, { align: 'left' }); text(c, '50 М: 0.7 MOA      100 М: 0.34 MOA', -w / 2 + 25, h / 2 - 17, 12, { align: 'left', w: 500 }); text(c, 'ОРУЖИЕ ____________  ПАТРОН ____________', w / 2 - 25, h / 2 - 17, 10, { align: 'right', w: 500 }); text(c, 'ДАТА ____________', w / 2 - 25, h / 2 - 32, 10, { align: 'right', w: 500 }); },
  score(x, y) { const dx = x / 10, dy = -(y + 15) / 10, d = Math.hypot(dx, dy); return [`${Math.abs(dx).toFixed(1)}${dx < 0 ? '←' : '→'} ${Math.abs(dy).toFixed(1)}${dy < 0 ? '↓' : '↑'}`, Math.max(0, 10 - Math.floor(d))]; } };

const DOTS = [[-140, -190], [0, -190], [140, -190], [-140, -70], [140, -70], [-140, 50], [140, 50], [-140, 170], [0, 170], [140, 170]], TASK = ['5 МЕДЛЕННО', '1 С ВЫХВАТА ×5', 'ПО 1 С № 4', 'ПО 1 С № 3', '5 СИЛЬНОЙ РУКОЙ', 'ПО 2 С № 7', 'ПО 2 С № 6', '5 СЛАБОЙ РУКОЙ', 'ПО 1 С № 10', 'ПО 1 С № 9'];
const dots = { id: 'dots', name: 'Десять точек', w: 460, h: 600, dotHits: null,
  draw(c, r) { const { w, h } = this; stock(c, w, h, '#ebe5d4', r); creases(c, w, h); c.strokeStyle = INK; c.lineWidth = 1.2; c.strokeRect(-w / 2 + 14, -h / 2 + 14, w - 28, h - 28);
    text(c, 'ДЕСЯТЬ ТОЧЕК', 0, -h / 2 + 34, 25); DOTS.forEach(([x, y], i) => { ring(c, x, y, 25.4, INK, 2.4); ring(c, x, y, 8.5, 'rgba(25,24,21,.35)', 0.5); text(c, i + 1, x - 40, y - 24, 21, { color: '#a5401c' }); text(c, TASK[i], x, y + 38, 12.5); });
    text(c, '50 ВЫСТРЕЛОВ', 0, -34, 23); text(c, 'БЕЗ УЧЁТА ВРЕМЕНИ', 0, -13, 15, { w: 500 }); text(c, 'ЛЮБОЙ ПРОМАХ:', 0, 16, 15, { w: 500 }); text(c, 'НАЧНИ ЗАНОВО', 0, 34, 19, { color: '#a5401c' }); text(c, 'РЕЗУЛЬТАТ ____ / 50     ДИСТАНЦИЯ ____ М', 0, h / 2 - 34, 13, { w: 500 }); },
  score(x, y, br) { for (let i = 0; i < 10; i++) if (Math.hypot(x - DOTS[i][0], y - DOTS[i][1]) - br <= 25.4) return [`№${i + 1}`, 1]; return ['мимо', 0]; } };

const SUIT = { S: ['#1a1917', (c, s) => { c.beginPath(); c.moveTo(0, -s); c.bezierCurveTo(s * 0.35, -s * 0.45, s, -s * 0.1, s * 0.9, s * 0.35); c.bezierCurveTo(s * 0.8, s * 0.8, s * 0.2, s * 0.7, s * 0.08, s * 0.38); c.lineTo(s * 0.3, s); c.lineTo(-s * 0.3, s); c.lineTo(-s * 0.08, s * 0.38); c.bezierCurveTo(-s * 0.2, s * 0.7, -s * 0.8, s * 0.8, -s * 0.9, s * 0.35); c.bezierCurveTo(-s, -s * 0.1, -s * 0.35, -s * 0.45, 0, -s); c.fill(); }],
  H: ['#9c2a1e', (c, s) => { c.beginPath(); c.moveTo(0, s); c.bezierCurveTo(-s * 0.4, s * 0.4, -s, 0, -s * 0.95, -s * 0.45); c.bezierCurveTo(-s * 0.85, -s, -s * 0.2, -s, 0, -s * 0.45); c.bezierCurveTo(s * 0.2, -s, s * 0.85, -s, s * 0.95, -s * 0.45); c.bezierCurveTo(s, 0, s * 0.4, s * 0.4, 0, s); c.fill(); }],
  D: ['#9c2a1e', (c, s) => { c.beginPath(); c.moveTo(0, -s); c.quadraticCurveTo(s * 0.3, -s * 0.35, s * 0.75, 0); c.quadraticCurveTo(s * 0.3, s * 0.35, 0, s); c.quadraticCurveTo(-s * 0.3, s * 0.35, -s * 0.75, 0); c.quadraticCurveTo(-s * 0.3, -s * 0.35, 0, -s); c.fill(); }],
  C: ['#1a1917', (c, s) => { for (const [x, y] of [[0, -s * 0.5], [-s * 0.5, s * 0.15], [s * 0.5, s * 0.15]]) { c.beginPath(); c.arc(x, y, s * 0.44, 0, 7); c.fill(); } c.beginPath(); c.moveTo(-s * 0.1, -s * 0.2); c.lineTo(-s * 0.3, s); c.lineTo(s * 0.3, s); c.lineTo(s * 0.1, -s * 0.2); c.fill(); }] };
const CARDS = ['7S', 'KD', '10H', 'AC', 'JS', 'QS', 'AH', '9D', 'KC', '10S', 'AD', 'KS', 'JH', '8C', 'AS', 'QH', '9S', 'QD', '10C', 'KH'], CW = 96, CH = 134;
const GL = { S: '♠', H: '♥', D: '♦', C: '♣' }, PIPX = 20, PIPS = { 7: [[-1, -3], [1, -3], [0, -1.5], [-1, 0], [1, 0], [-1, 3], [1, 3]], 8: [[-1, -3], [1, -3], [0, -1.5], [-1, 0], [1, 0], [0, 1.5], [-1, 3], [1, 3]], 9: [[-1, -3], [1, -3], [-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1], [-1, 3], [1, 3]], 10: [[-1, -3], [1, -3], [0, -2], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 2], [-1, 3], [1, 3]] };
const cardXY = (i) => [((i % 5) - 2) * (CW + 9), (Math.floor(i / 5) - 1.5) * (CH + 9) + 12];
const cards = { id: 'cards', name: 'Покер', w: 560, h: 640, cards: CARDS,
  draw(c, r) { const { w, h } = this; stock(c, w, h, '#4a5a48', r); wearInk(c, w, h, r, 900, 'rgba(210,204,180,.25)'); text(c, 'СТРЕЛКОВЫЙ ПОКЕР', -w / 2 + 22, -h / 2 + 23, 26, { align: 'left', color: '#ddd5bd' }); text(c, 'ПЯТЬ ВЫСТРЕЛОВ — ЛУЧШАЯ РУКА', w / 2 - 22, -h / 2 + 24, 16, { align: 'right', color: '#ddd5bd', w: 500 });
    CARDS.forEach((k, i) => { const s = k.slice(-1), n = k.slice(0, -1), [col, pip] = SUIT[s], [x, y] = cardXY(i); c.save(); c.translate(x, y); c.beginPath(); c.roundRect(-CW / 2, -CH / 2, CW, CH, 6); c.fillStyle = '#e9e3d1'; c.fill(); c.lineWidth = 0.6; c.strokeStyle = 'rgba(20,20,16,.55)'; c.stroke();
      for (const f of [1, -1]) { c.save(); c.scale(f, f); text(c, n, -CW / 2 + 9.5, -CH / 2 + 13, 18, { color: col }); c.translate(-CW / 2 + 9.5, -CH / 2 + 27); c.fillStyle = col; pip(c, 5); c.restore(); }
      c.fillStyle = col; const P = PIPS[n]; if (P) for (const [px, py] of P) { c.save(); c.translate(px * PIPX, py * 14.5); if (py > 0) c.scale(1, -1); pip(c, 8.4); c.restore(); }
      else if (n === 'A') { pip(c, 26); if (s === 'S') { c.fillStyle = '#e9e3d1'; c.translate(0, 4); pip(c, 11); } }
      else { c.strokeStyle = col; c.lineWidth = 1; c.strokeRect(-27, -47, 54, 94); for (const f of [1, -1]) { c.save(); c.scale(f, f); c.beginPath(); c.rect(-27, -47, 54, 47); c.clip(); c.fillStyle = col; // court figure reduced to heraldry: crown, collar, suit
        c.beginPath(); c.moveTo(-14, -24); c.lineTo(-17, -40); c.lineTo(-8, -32); c.lineTo(0, -43); c.lineTo(8, -32); c.lineTo(17, -40); c.lineTo(14, -24); c.fill(); if (n === 'J') { c.fillStyle = '#e9e3d1'; c.fillRect(-20, -45, 40, 10); c.fillStyle = col; } if (n === 'Q') ring(c, 0, -38, 3, null, 0, '#b98a2c');
        c.fillStyle = '#b98a2c'; c.fillRect(-14, -24, 28, 3.4); c.strokeStyle = col; c.lineWidth = 2.2; for (let q = 0; q < 6; q++) { c.beginPath(); c.moveTo(-34 + q * 9, 0); c.lineTo(0, -20 + Math.abs(q - 2.5) * 2); c.lineTo(34 - q * 9, 0); c.stroke(); } c.fillStyle = '#e9e3d1'; c.beginPath(); c.arc(0, -8, 9.5, 0, 7); c.fill(); c.fillStyle = col; c.translate(0, -8); pip(c, 6.4); c.restore(); } }
      c.restore(); }); },
  score(x, y) { for (let i = 0; i < CARDS.length; i++) { const [cx, cy] = cardXY(i); if (Math.abs(x - cx) < CW / 2 && Math.abs(y - cy) < CH / 2) { const k = CARDS[i], n = k.slice(0, -1); return [n + GL[k.slice(-1)], ({ A: 11, K: 10, Q: 10, J: 10 })[n] ?? +n, k]; } } return ['мимо', 0]; } };
/** Best poker hand name for 5 card codes */
export function pokerHand(h) {
  const V = { J: 11, Q: 12, K: 13, A: 14 }, v = h.map((k) => V[k.slice(0, -1)] ?? +k.slice(0, -1)).sort((a, b) => a - b), flush = h.every((k) => k.slice(-1) === h[0].slice(-1)), str = v.every((x, i) => !i || x === v[i - 1] + 1);
  const n = Object.values(v.reduce((o, x) => ((o[x] = (o[x] || 0) + 1), o), {})).sort((a, b) => b - a);
  if (flush && str) return v[4] === 14 ? 'роял-флеш' : 'стрит-флеш'; if (n[0] === 4) return 'каре'; if (n[0] === 3 && n[1] === 2) return 'фулл-хаус'; if (flush) return 'флеш'; if (str) return 'стрит'; if (n[0] === 3) return 'тройка'; if (n[0] === 2) return n[1] === 2 ? 'две пары' : 'пара'; return 'старшая карта';
}
export const PRINTS = { precision, rapid, cardboard, chest, zero, dots, cards };
/** Bullet hole with canvas units = mm. */
export function punch(c, x, y, r, card, rand) {
  const N = 18, blob = (R, j) => { c.beginPath(); for (let i = 0; i < N; i++) { const a = i / N * 6.2832, q = R * (1 + (rand() - 0.5) * j); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); };
  c.save(); c.translate(x, y); c.rotate(rand() * 6.28);
  if (card) { // fibres burst outwards: pale lifted rim with a lit and a shaded side
    c.fillStyle = 'rgba(58,36,14,.55)'; c.save(); c.translate(0.5, 0.7); blob(r * 1.5 + 0.6, 0.35); c.fill(); c.restore(); c.fillStyle = '#d3b283'; blob(r * 1.38 + 0.5, 0.4); c.fill(); c.strokeStyle = '#e6cca2'; c.lineWidth = 0.35; for (let i = 0; i < 16; i++) { const a = rand() * 6.28, q = r * (1.2 + rand() * 0.7); c.beginPath(); c.moveTo(Math.cos(a) * r, Math.sin(a) * r); c.lineTo(Math.cos(a + 0.2) * q, Math.sin(a + 0.2) * q); c.stroke(); }
    const g = c.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.2); g.addColorStop(0, 'rgba(24,18,12,.95)'); g.addColorStop(1, 'rgba(60,44,28,0)'); c.fillStyle = g; blob(r * 1.2, 0.1); c.fill();
  } else { // torn flaps, then the grey lead wipe ring
    c.fillStyle = 'rgba(250,246,234,.9)'; for (let i = 0; i < 6; i++) { const a = i * 1.05 + rand() * 0.8, q = r * (1.35 + rand() * 0.65), d = 0.16 + rand() * 0.14; c.beginPath(); c.moveTo(Math.cos(a - d) * r * 0.9, Math.sin(a - d) * r * 0.9); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); c.lineTo(Math.cos(a + d) * r * 0.9, Math.sin(a + d) * r * 0.9); c.fill(); c.strokeStyle = 'rgba(40,36,28,.45)'; c.lineWidth = 0.16; c.stroke(); }
    const g = c.createRadialGradient(0, 0, r * 0.75, 0, 0, r * 1.42); g.addColorStop(0, 'rgba(22,21,20,.96)'); g.addColorStop(0.45, 'rgba(48,46,43,.8)'); g.addColorStop(0.75, 'rgba(86,82,76,.42)'); g.addColorStop(1, 'rgba(90,86,80,0)'); c.fillStyle = g; blob(r * 1.42, 0.06); c.fill();
  }
  c.fillStyle = '#0c0b0a'; blob(r * 0.98, 0.12); c.fill(); c.globalCompositeOperation = 'destination-out'; blob(r * 0.86, 0.2); c.fill(); c.restore();
}
