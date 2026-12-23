// Procedural plant textures. Drawn twice in Canvas2D (colour on a solid backdrop, coverage in white) and merged on the GPU,
// so there are no dark fringes and mip levels keep a clean colour. Result: RGBA, sRGB values in rgb (materials decode them).
import * as THREE from 'three';
import { rng } from '../core/math.js';
import { fullscreen } from './terrain-surface.js';

const rgb = (c, k = 1) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(',')})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function sheet(w, h) {
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round'; return g; }, C = mk(), A = mk(); A.fillStyle = '#000'; A.fillRect(0, 0, w, h);
  return { C, A, w, h,
    cell(x, y, cw, ch, bg, fn) { for (const g of [C, A]) { g.save(); g.beginPath(); g.rect(x, y, cw, ch); g.clip(); g.translate(x, y); } C.fillStyle = rgb(bg); C.fillRect(0, 0, cw, ch); fn(this, cw, ch); C.restore(); A.restore(); },
    /** tapered stroke through points [x,y], width w0 -> w1 */
    stroke(p, w0, w1, col, dark = 0.78) {
      const n = p.length - 1; for (let i = 0; i < n; i++) { const w = w0 + (w1 - w0) * (i / n), a = p[i], b = p[i + 1]; A.strokeStyle = '#fff'; A.lineWidth = w; A.beginPath(); A.moveTo(...a); A.lineTo(...b); A.stroke(); C.strokeStyle = rgb(col, dark); C.lineWidth = w + 1.6; C.beginPath(); C.moveTo(...a); C.lineTo(...b); C.stroke(); }
      for (let i = 0; i < n; i++) { const w = (w0 + (w1 - w0) * (i / n)) * 0.55, a = p[i], b = p[i + 1]; C.strokeStyle = rgb(col, 1.08); C.lineWidth = w; C.beginPath(); C.moveTo(a[0] - w * 0.3, a[1]); C.lineTo(b[0] - w * 0.3, b[1]); C.stroke(); } },
    leaf(x, y, l, w, a, col, vein = 0.75) { for (const g of [C, A]) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.15, -w * 1.1, l * 0.6, -w * 0.8, l, 0); g.bezierCurveTo(l * 0.6, w * 0.8, l * 0.15, w * 1.1, 0, 0); g.fillStyle = g === A ? '#fff' : rgb(col); g.fill(); if (g === C) { g.strokeStyle = rgb(col); g.lineWidth = 1.2; g.stroke(); if (l > 9) { g.strokeStyle = rgb(col, vein); g.lineWidth = Math.max(0.7, l * 0.025); g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.95, 0); g.stroke(); if (l > 40) for (let i = 1; i < 7; i++) { const t = l * i / 7.6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(t, 0); g.lineTo(t + l * 0.14, s * w * 0.75 * Math.sin(Math.PI * Math.min(1, i / 7 + 0.12))); g.stroke(); } } } } g.restore(); } },
    solid(x, y, cw, ch) { A.fillStyle = '#fff'; A.fillRect(x, y, cw, ch); },
    bake(renderer) {
      const tx = [C, A].map((g) => { const t = new THREE.CanvasTexture(g.canvas); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; });
      const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
      const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { c: { value: tx[0] }, a: { value: tx[1] } }, vertexShader: 'in vec3 position; out vec2 v; void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'precision highp float; in vec2 v; out vec4 o; uniform sampler2D c,a; void main(){o=vec4(texture(c,v).rgb,texture(a,v).r);}' });
      fullscreen(renderer, m)(rt); for (const t of tx) t.dispose(); m.dispose(); rt.texture.name = 'flora'; return rt.texture; } };
}

const STRAW = [[166, 150, 114], [150, 132, 96], [134, 114, 80], [176, 164, 132], [120, 100, 72]], GREEN = [[104, 108, 62], [88, 94, 54], [122, 120, 74]];

/** 2048x1024: four grass tufts on top, below them two dead weeds, a leafless bramble, and the litter cell. */
export function grassAtlas(renderer) {
  const s = sheet(2048, 1024), r = rng(11);
  const tuft = (n, spread, lean, hMin, seeds, green) => (S, w, h) => {
    for (let i = 0; i < n; i++) {
      const back = i / n, x0 = w * (0.5 + r.gauss() * spread * 0.55), a = r.gauss() * lean + (x0 / w - 0.5) * 0.9, len = h * r.range(hMin, 0.93) * (1 - Math.abs(x0 / w - 0.5) * 0.5), curl = r.range(0.2, 1.5) * Math.sign(a || 1) * r.range(-0.2, 1);
      const p = []; let x = x0, y = h + 4, th = a; const st = len / 11, kink = r() < 0.22 ? r.int(4, 9) : -1; for (let k = 0; k <= 11; k++) { if (x < 6 || x > w - 6 || y < 6) break; p.push([x, y]); if (k === kink) th += r.range(0.6, 1.7) * Math.sign(curl || 1); th += curl / 11 * (0.4 + k / 8); x += Math.sin(th) * st; y -= Math.cos(th) * st; }
      if (p.length < 4) continue; const c = r() < green ? r.pick(GREEN) : r.pick(STRAW), shade = 0.5 + 0.5 * back, seed = r() < seeds; S.stroke(p, seed ? 2.6 : r.range(3, 6.2), seed ? 1.6 : 1, mix(c, [70, 58, 40], (1 - shade) * 0.8), 0.72);
      if (seed) { const e = p.at(-1), q = p.at(-3), an = Math.atan2(e[1] - q[1], e[0] - q[0]); for (let k = 0; k < 22; k++) { const t = k / 22, bx = q[0] + (e[0] - q[0]) * t * 1.2, by = q[1] + (e[1] - q[1]) * t * 1.2; S.leaf(bx, by, r.range(9, 17) * (1.1 - t * 0.6), 2.2, an + r.range(-0.7, 0.7), mix(c, [150, 122, 84], 0.5)); } }
    } };
  s.cell(0, 0, 512, 512, [128, 108, 72], tuft(120, 0.24, 0.26, 0.35, 0.05, 0.22));
  s.cell(512, 0, 512, 512, [140, 118, 80], tuft(74, 0.2, 0.17, 0.5, 0.42, 0.08));
  s.cell(1024, 0, 512, 512, [122, 102, 68], tuft(105, 0.27, 0.62, 0.35, 0.04, 0.12));
  s.cell(1536, 0, 512, 512, [116, 104, 66], tuft(84, 0.3, 0.38, 0.22, 0, 0.42));
  // mugwort / tansy: woody stems with side sprays and brown heads
  const weed = (n, umbel) => (S, w, h) => { for (let i = 0; i < n; i++) {
    const c = mix([84, 70, 56], [118, 102, 82], r()), p = []; let x = w * (0.5 + r.range(-0.12, 0.12)), th = r.gauss() * 0.13, y = h + 4; const len = h * r.range(0.7, 0.93), st = len / 12; for (let k = 0; k <= 12; k++) { p.push([x, y]); th += r.gauss() * 0.045; x += Math.sin(th) * st; y -= Math.cos(th) * st; }
    S.stroke(p, 6, 2, c);
    if (umbel) for (const [t, l] of [[12, 1], [9, 0.7], [7, 0.55]]) { const b = p[t], up = t === 12 ? 0 : r.range(0.5, 0.9) * (t % 2 ? 1 : -1), bx = b[0] + Math.sin(up) * h * 0.16, by = b[1] - Math.cos(up) * h * 0.13; if (t !== 12) S.stroke([b, [bx, by]], 3, 2, c); const o = t === 12 ? b : [bx, by]; for (let k = 0; k < 9; k++) { const a = (k / 8 - 0.5) * 2.1, rr = h * 0.12 * l, e = [o[0] + Math.sin(a) * rr, Math.max(8, o[1] - Math.cos(a) * rr * 0.62)]; S.stroke([o, e], 1.8, 1.2, c); for (let j = 0; j < 6; j++) S.leaf(e[0] + r.gauss() * 5, e[1] + r.gauss() * 4, 5, 2.4, r() * 6.28, mix(c, [70, 50, 36], r())); } }
    else for (let k = 3; k < 12; k++) for (let j = 0; j < 2; j++) { const b = p[k], sd = j ? 1 : -1, l = h * 0.17 * (1.15 - k / 14) * r.range(0.6, 1.2), a = sd * r.range(0.45, 0.85), q = [b]; for (let m = 1; m < 6; m++) q.push([b[0] + Math.sin(a) * l * m / 5, b[1] - Math.cos(a) * l * m / 5 - m * m * 0.4]); S.stroke(q, 2.6, 1.3, c); for (let m = 1; m < 24; m++) { const t = m / 24, o = q[Math.floor(t * 5)]; S.leaf(o[0] + r.gauss() * 4, o[1] + r.gauss() * 4, r.range(6, 13), 2.6, -1.57 + a + r.gauss() * 0.8, mix([100, 86, 68], [66, 54, 44], r())); } } } };
  s.cell(0, 512, 512, 512, [84, 71, 57], weed(3, false)); s.cell(512, 512, 512, 512, [84, 71, 57], weed(4, true));
  s.cell(1024, 512, 512, 512, [84, 62, 48], (S, w, h) => { for (let i = 0; i < 26; i++) { let x = w * (0.5 + r.gauss() * 0.1), y = h + 4, th = r.gauss() * 0.5; const p = []; const st = h * r.range(0.05, 0.085); for (let k = 0; k <= 13; k++) { if (x < 6 || x > w - 6 || y < 6) break; p.push([x, y]); th += r.gauss() * 0.13 + th * 0.05; x += Math.sin(th) * st; y -= Math.cos(th) * st; if (k > 3 && r() < 0.5) { const a = th + r.pick([-1, 1]) * r.range(0.4, 0.9), l = h * r.range(0.05, 0.16); S.stroke([[x, y], [x + Math.sin(a) * l * 0.5, y - Math.cos(a) * l * 0.55], [x + Math.sin(a) * l, y - Math.cos(a) * l]], 2, 1.1, [104, 78, 60]); if (r() < 0.35) S.leaf(x + Math.sin(a) * l, y - Math.cos(a) * l, r.range(12, 22), 6, a - 1.57 + r.gauss(), r.pick([[134, 96, 54], [112, 74, 46], [150, 122, 62]])); } } S.stroke(p, 4.2, 1.4, mix([82, 58, 46], [124, 96, 76], r())); } });
  // litter: six leaves, bark strip for twigs, plain stone
  const LC = [[150, 116, 62], [124, 86, 50], [166, 136, 66], [104, 72, 46], [138, 98, 56], [94, 70, 50]];
  for (let i = 0; i < 6; i++) s.cell(1536 + (i % 3) * 128, 512 + Math.floor(i / 3) * 128, 128, 128, LC[i], (S) => { S.leaf(12, 64, 98, i % 2 ? 40 : 34, 0, LC[i], 0.62); S.stroke([[2, 64], [16, 64]], 3, 3, mix(LC[i], [60, 40, 30], 0.5)); for (let k = 0; k < 60; k++) { S.C.fillStyle = `rgba(${r() < 0.5 ? '60,40,24' : '190,160,100'},.22)`; S.C.fillRect(20 + r() * 80, 34 + r() * 60, r.range(1, 5), r.range(1, 4)); } });
  s.cell(1536, 768, 256, 256, [112, 92, 72], (S, w, h) => { S.solid(0, 0, w, h); for (let k = 0; k < 500; k++) { S.C.fillStyle = `rgba(${r() < 0.5 ? '50,38,28' : '170,150,124'},.3)`; S.C.fillRect(r() * w, r() * h, r.range(2, 8), r.range(4, 30)); } });
  s.cell(1792, 768, 256, 256, [150, 146, 136], (S, w, h) => { S.solid(0, 0, w, h); for (let k = 0; k < 1600; k++) { S.C.fillStyle = `rgba(${r() < 0.5 ? '70,66,60' : '200,196,184'},.16)`; S.C.fillRect(r() * w, r() * h, r.range(1, 7), r.range(1, 7)); } });
  return s.bake(renderer);
}

export const TREE_CELLS = { birchBark: [0, 0, 512, 1024], pineBark: [512, 0, 512, 1024], birchA: [1024, 0, 1024, 1024], birchB: [0, 1024, 1024, 1024], pineA: [1024, 1024, 512, 512], pineB: [1536, 1024, 512, 512], pineC: [1024, 1536, 512, 512], shrub: [1536, 1536, 512, 512] };
/** 2048x2048: bark strips (tile vertically) and branch cards. In every card the branch starts at the bottom centre. */
export function treeAtlas(renderer) {
  const s = sheet(2048, 2048), r = rng(29), cell = (k, bg, fn) => s.cell(...TREE_CELLS[k], bg, fn);
  const wrap = (h, y, fn) => { fn(y); fn(y - h); fn(y + h); };
  cell('birchBark', [206, 200, 188], (S, w, h) => { S.solid(0, 0, w, h); const g = S.C;
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r.pick(['232,228,218', '176,168,156', '196,182,162', '150,146,138'])},.16)`; const y = r() * h, x = r() * w, a = r.range(30, 160), b = r.range(4, 26); wrap(h, y, (yy) => { g.beginPath(); g.ellipse(x, yy, a, b, 0, 0, 7); g.fill(); }); }
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(58,50,44,${r.range(0.35, 0.85)})`; g.fillRect(r() * w, r() * h, r.range(10, 74), r.range(1.5, 5)); }
    for (let i = 0; i < 15; i++) { const x = r() * w, y = r() * h, a = r.range(18, 62), b = a * r.range(0.3, 0.62); wrap(h, y, (yy) => { for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(${r.pick(['30,26,23', '44,38,33', '66,56,48'])},.6)`; g.beginPath(); g.ellipse(x + r.gauss() * a * 0.34, yy + r.gauss() * b * 0.4, a * r.range(0.2, 0.55), b * r.range(0.15, 0.5), 0, 0, 7); g.fill(); } }); } });
  cell('pineBark', [112, 92, 76], (S, w, h) => { S.solid(0, 0, w, h); const g = S.C; g.fillStyle = 'rgb(58,46,38)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 620; i++) { const x = r() * w, y = r() * h, a = r.range(14, 36), b = r.range(26, 92), c = r.pick([[124, 102, 84], [142, 112, 88], [106, 90, 78], [150, 122, 98], [118, 88, 66]]), k = r.range(0.75, 1.1), pts = Array.from({ length: 9 }, (_, j) => [Math.cos(j / 9 * 6.283) * a * r.range(0.72, 1.1), Math.sin(j / 9 * 6.283) * b * 0.5 * r.range(0.75, 1.1)]);
      wrap(h, y, (yy) => { for (const [o, q] of [[3, 0.42], [0, 0.82], [-2, 1]]) { g.fillStyle = rgb(c, k * q); g.beginPath(); pts.forEach((p, j) => g[j ? 'lineTo' : 'moveTo'](x + o + p[0] * (q === 1 ? 0.76 : 1), yy + o + p[1] * (q === 1 ? 0.82 : 1))); g.closePath(); g.fill(); } }); } });
  // a birch bough: recursive fine twigs, some last leaves
  const twigs = (S, x, y, th, len, w, depth, leafy, col) => { const n = 9, p = [[x, y]]; const kids = []; for (let k = 0; k < n; k++) { th += r.gauss() * 0.075; x += Math.sin(th) * len / n; y -= Math.cos(th) * len / n; p.push([x, y]); if (depth > 0 && k > 0) for (let j = 0; j < (depth > 1 ? 2 : 1); j++) if (r() < 0.85) kids.push([x, y, th + r.pick([-1, 1]) * r.range(0.35, 0.85), len * r.range(0.32, 0.58) * (1.15 - k / n * 0.7)]); }
    for (const q of kids) twigs(S, q[0], q[1], q[2], q[3], Math.max(2.3, w * 0.5), depth - 1, leafy, col); S.stroke(p, w, Math.max(1.9, w * 0.35), mix(col, [62, 50, 46], depth ? 0 : 0.4));
    if (depth === 0) for (let k = 2; k <= n; k++) if (r() < leafy) S.leaf(p[k][0], p[k][1], r.range(13, 22), r.range(5, 8), Math.PI / 2 + r.gauss() * 0.8, r.pick([[178, 142, 58], [158, 120, 52], [186, 156, 74], [126, 94, 52]])); };
  cell('birchA', [76, 68, 62], (S, w, h) => twigs(S, w / 2, h + 3, 0, h * 0.9, 9, 2, 0.03, [70, 62, 57])); cell('birchB', [128, 104, 62], (S, w, h) => twigs(S, w / 2, h + 3, 0.03, h * 0.88, 9, 2, 0.42, [70, 62, 57]));
  cell('shrub', [82, 70, 58], (S, w, h) => { for (let i = 0; i < 5; i++) twigs(S, w / 2 + r.gauss() * 14, h + 3, r.gauss() * 0.42, h * r.range(0.6, 0.86), 5, 1, 0.06, r.pick([[92, 76, 60], [80, 68, 58], [102, 88, 68]])); });
  // pine spray: needles live only on the last years' shoots, so a bough is a set of separate brushes with air between them
  const pine = (n, dens) => (S, w, h) => { const shoots = [[w / 2, h + 3, r.gauss() * 0.05, h * 0.78, 1]]; for (let i = 0; i < n; i++) { const t = 0.16 + 0.66 * (i + r()) / n, a = (i % 2 ? 1 : -1) * r.range(0.45, 1.0), l = h * r.range(0.24, 0.42) * (1.2 - t * 0.75), x = w / 2, y = h - h * 0.78 * t; shoots.push([x, y, a, l, 0]); for (let k = 0; k < 2; k++) if (r() < 0.75) { const u = r.range(0.35, 0.7); shoots.push([x + Math.sin(a) * l * u, y - Math.cos(a) * l * u, a + r.pick([-1, 1]) * r.range(0.4, 0.8), l * r.range(0.35, 0.6), 0]); } }
    const N = []; for (const [x, y, a, l, main] of shoots) { const e = [x + Math.sin(a) * l, y - Math.cos(a) * l]; S.stroke([[x, y], [(x + e[0]) / 2, (y + e[1]) / 2 + 3], e], main ? 5 : 3.4, 2, [104, 76, 54]); const b = Math.min(0.72, 95 / l), m = Math.round(Math.min(l, 95) * dens); for (let k = 0; k < m; k++) { const t = 1 - b * r() ** 1.25, tip = (t - 1 + b) / b; N.push([x + (e[0] - x) * t, y + (e[1] - y) * t, a + r.pick([-1, 1]) * r.range(0.15, 1.15) * (1.15 - tip * 0.45), r.range(22, 40)]); } }
    for (const [i, [x, y, a, l]] of N.entries()) { const c = mix(r.pick([[56, 70, 44], [70, 84, 52], [44, 58, 40], [86, 96, 60]]), [24, 31, 21], 0.65 * (1 - i / N.length)), b = r() < 0.03 ? [130, 100, 58] : c; S.stroke([[x, y], [x + Math.sin(a) * l * 0.5, y - Math.cos(a) * l * 0.5], [x + Math.sin(a) * l, y - Math.cos(a) * l + 2]], 2, 1.1, b, 0.66); } };
  cell('pineA', [50, 61, 38], pine(7, 1.0)); cell('pineB', [47, 58, 36], pine(9, 0.85)); cell('pineC', [52, 63, 39], pine(5, 1.15));
  return s.bake(renderer);
}
