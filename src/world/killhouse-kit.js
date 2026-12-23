// Geometry batching and the decal atlas for the shoot house. Everything static ends up in a handful of merged meshes.
import * as THREE from 'three';
import { fbm2, smooth, invLerp, rng } from '../core/math.js';
import { worldMat } from './textures.js';

/** worldMat that also takes baked vertex colour (UVs in metres, U along the grain). */
export const tinted = (name, props = {}) => worldMat(name, { vertexColors: true, ...props });
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
/** splash-back mud at the foot of everything, streaky wear above: multiplies the texture */
export function grime(x, y, z, out, amt = 1) {
  const n = fbm2((x + z) * 1.7, y * 1.1 + (x - z) * 0.6, 2, 71), line = 0.26 + n * 0.28, mud = (1 - smooth(invLerp(0.02, Math.max(0.1, line), y))) * amt;
  const wear = 1 + fbm2((x - z) * 0.9 + 7, y * 0.35, 2, 12) * 0.26, ao = 0.62 + 0.38 * smooth(invLerp(0, 0.32, y));
  out[0] = wear * ao * (1 - mud * 0.42); out[1] = wear * ao * (1 - mud * 0.5); out[2] = wear * ao * (1 - mud * 0.58); return out;
}
const G = [1, 1, 1], AX = { x: 0, y: 1, z: 2 };
export class Bucket {
  /** board: width of one board in the texture; lumber faces are centred on a board so the gaps never land on them */
  constructor(name, mat, info, board = 0) { this.name = name; this.mat = mat; this.info = info; this.board = board; this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  vert(x, y, z, nx, ny, nz, u, v, tint, shade) {
    if (shade) grime(x, y, z, G, shade); else G[0] = G[1] = G[2] = 1;
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(G[0] * tint[0], G[1] * tint[1], G[2] * tint[2]);
  }
  /** box centred at c, full size s. m: parent matrix; grain: axis that follows the texture's U; uv: [u0, v0, su, sv] at the min corner; seg: subdivisions for baked shading */
  box(c, s, { m = null, tint = [1, 1, 1], grain = null, seg = [1, 1, 1], shade = 1, uv = null } = {}) {
    const g = grain ?? (s[1] >= s[0] && s[1] >= s[2] ? 'y' : s[0] >= s[2] ? 'x' : 'z'), gi = AX[g], bd = this.board, ou = _r() * 7, ov = bd ? bd * (0.5 + Math.floor(_r() * 8)) : _r() * 7;
    if (m) _nm.getNormalMatrix(m);
    for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
      const a = (ax + 1) % 3, b = (ax + 2) % 3, na = seg[a], nb = seg[b], base = this.p.length / 3, U = gi === a ? a : gi === b ? b : a, V = U === a ? b : a;
      for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
        const q = [0, 0, 0]; q[ax] = sg * s[ax] / 2; q[a] = (i / na - 0.5) * s[a]; q[b] = (j / nb - 0.5) * s[b];
        const uu = uv ? uv[0] + (q[U] + s[U] / 2) * uv[2] : q[U] + ou, vv = uv ? uv[1] + (q[V] + s[V] / 2) * uv[3] : q[V] + ov; _v.set(q[0] + c[0], q[1] + c[1], q[2] + c[2]); _n.set(ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0);
        if (m) { _v.applyMatrix4(m); _n.applyMatrix3(_nm).normalize(); } this.vert(_v.x, _v.y, _v.z, _n.x, _n.y, _n.z, uu, vv, tint, shade);
      }
      for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const k = base + j * (na + 1) + i, l = k + na + 1; sg > 0 ? this.i.push(k, k + 1, l + 1, k, l + 1, l) : this.i.push(k, l + 1, k + 1, k, l, l + 1); }
    }
    return this;
  }
  /** any indexed/non-indexed geometry with normals + uv (uv in metres if uvk given) */
  geom(g, m = null, { tint = [1, 1, 1], shade = 1, uvk = [1, 1] } = {}) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = this.p.length / 3; if (m) _nm.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i); _n.fromBufferAttribute(N, i); if (m) { _v.applyMatrix4(m); _n.applyMatrix3(_nm).normalize(); } this.vert(_v.x, _v.y, _v.z, _n.x, _n.y, _n.z, (U ? U.getX(i) : 0) * uvk[0], (U ? U.getY(i) : 0) * uvk[1], tint, shade); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(base + i);
    return this;
  }
  build(world, root, { cast = true, receive = true } = {}) {
    if (!this.i.length) return null; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const mesh = new THREE.Mesh(g, this.mat); mesh.name = 'kh-' + this.name; mesh.castShadow = cast; mesh.receiveShadow = receive; root.add(mesh); if (this.info) world.addShootable(mesh, this.info);
    this.p = this.n = this.u = this.c = this.i = null; return mesh;
  }
}
// deterministic texture offsets, so the house is identical on every load
const _r = rng(4417); 

export const M4 = (x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(s, s, s));

/** Transparent atlas: bullet pocks, screws, stencils, stains. */
export function buildAtlas(S = 2048, SH = 3072) {
  const cv = document.createElement('canvas'); cv.width = S; cv.height = SH; const g = cv.getContext('2d'), R = rng(91), rects = {}; let x = 4, y = 4, row = 0;
  const cell = (name, w, h, draw) => { if (x + w + 8 > S) { x = 4; y += row + 8; row = 0; } if (y + h > SH) console.error('[killhouse] decal atlas overflow', name); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(g, w, h); g.restore(); rects[name] = [x / S, 1 - (y + h) / SH, (x + w) / S, 1 - y / SH, w / h]; x += w + 8; row = Math.max(row, h); };
  const blob = (r, jag, n = 22) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, q = r * (1 + (R() - 0.5) * jag); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); };
  // splintered holes in plywood: pale torn veneer stretched along the grain, black core
  for (let k = 0; k < 8; k++) cell('pock' + k, 96, 96, (g) => {
    g.translate(48, 48); const big = 0.8 + R() * 0.5;
    for (let i = 0; i < 26; i++) { const a = (R() < 0.5 ? 1 : -1) * Math.PI / 2 + (R() - 0.5) * 1.1, l = (14 + R() * 24) * big, w = 1.5 + R() * 4; g.save(); g.rotate(a); g.fillStyle = `rgba(${196 + R() * 40 | 0},${160 + R() * 36 | 0},${108 + R() * 34 | 0},${0.55 + R() * 0.4})`; g.beginPath(); g.moveTo(4, -w); g.lineTo(l, (R() - 0.5) * 3); g.lineTo(4, w); g.fill(); g.restore(); }
    g.fillStyle = 'rgba(206,170,116,.95)'; blob(12 * big, 0.5); g.fill(); g.fillStyle = 'rgba(88,58,30,.9)'; blob(8.6 * big, 0.45); g.fill(); g.fillStyle = '#080604'; blob(6.4 * big, 0.3); g.fill();
  });
  // shot-to-pieces patches: face veneer torn off in long strips, many holes run together
  for (let k = 0; k < 4; k++) cell('chew' + k, 320, 384, (g) => {
    const pts = []; for (let i = 0; i < 46; i++) { const a = R() * 6.28, d = Math.sqrt(-2 * Math.log(1 - R() * 0.98)) * 0.46; pts.push([160 + Math.cos(a) * Math.min(d, 1) * 128, 192 + Math.sin(a) * Math.min(d, 1) * 140]); }
    for (const [a, b] of pts) { const n = 3 + R() * 4; for (let i = 0; i < n; i++) { const l = 9 + R() ** 2 * 30, w = 1.5 + R() * 4.5, ox = a + (R() - 0.5) * 16; g.fillStyle = `rgba(${126 + R() * 56 | 0},${98 + R() * 46 | 0},${62 + R() * 34 | 0},${0.5 + R() * 0.5})`; g.beginPath(); g.moveTo(ox - w, b); g.lineTo(ox + (R() - 0.5) * 6, b - l); g.lineTo(ox + w, b); g.lineTo(ox + (R() - 0.5) * 6, b + l * 0.8); g.fill(); } }
    for (const [a, b] of pts) { g.save(); g.translate(a, b); const q = 4.5 + R() * 5; g.fillStyle = 'rgba(70,44,22,.9)'; blob(q * 1.5, 0.6); g.fill(); g.fillStyle = '#060403'; blob(q, 0.5); g.fill(); g.restore(); }
    for (let i = 0; i < 5; i++) { const [a, b] = pts[i]; g.fillStyle = '#070504'; g.save(); g.translate(a, b); g.scale(0.8, 1.5); blob(12 + R() * 8, 0.7); g.fill(); g.restore(); }
  });
  // holes through painted steel: bare bright rim, chipped paint, rust weep
  for (let k = 0; k < 4; k++) cell('mpock' + k, 96, 128, (g) => {
    g.translate(48, 44); const q = g.createLinearGradient(0, 0, 0, 80); q.addColorStop(0, 'rgba(110,52,22,.75)'); q.addColorStop(1, 'rgba(110,52,22,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.lineTo(3 + R() * 3, 40 + R() * 40); g.lineTo(-3, 40 + R() * 30); g.fill();
    g.fillStyle = 'rgba(92,46,24,.9)'; blob(19, 0.5); g.fill(); g.fillStyle = '#a7a49c'; blob(13, 0.35); g.fill(); g.fillStyle = '#4e4b46'; blob(10, 0.2); g.fill(); g.fillStyle = '#050505'; blob(8, 0.15); g.fill();
  });
  // a stud's worth of screws, 1.15 m of them
  cell('screws', 16, 512, (g) => { for (let i = 0; i < 6; i++) { const yy = 10 + i * 98; g.fillStyle = 'rgba(60,34,16,.5)'; g.fillRect(6, yy, 4, 26 + R() * 40); g.fillStyle = '#2a2521'; g.beginPath(); g.arc(8, yy, 3.2, 0, 7); g.fill(); g.fillStyle = '#6f6a62'; g.fillRect(7, yy - 2, 1.4, 2); } });
  const speck = (g, w, h, n, a) => { g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${R() * a})`; const s = R() ** 3 * 9 + 0.8; g.beginPath(); g.ellipse(R() * w, R() * h, s * (0.5 + R()), s, 0, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over'; };
  const sprayHalo = (g, w, h, col) => { for (let i = 0; i < w * h / 160; i++) { g.fillStyle = col; g.globalAlpha = R() * 0.35; g.fillRect(R() * w, R() * h, 1.4, 1.4); } g.globalAlpha = 1; };
  const font = (px) => `700 ${px}px "Sofia Sans Extra Condensed","Arial Narrow",sans-serif`;
  const stencil = (name, txt, w, h, px, col, frame = false) => cell(name, w, h, (g) => {
    sprayHalo(g, w, h, col); g.fillStyle = col; g.strokeStyle = col; g.font = font(px); g.textAlign = 'center'; g.textBaseline = 'middle'; const L = txt.split('\n'), fit = Math.min(1, (w - 24) / Math.max(...L.map((s) => g.measureText(s).width)));
    L.forEach((s, i) => { g.save(); g.translate(w / 2, h / 2 + (i - (L.length - 1) / 2) * px * 0.92 + px * 0.05); g.scale(fit, 1); g.fillText(s, 0, 0); g.restore(); });
    if (frame) { g.lineWidth = 7; g.strokeRect(9, 9, w - 18, h - 18); }
    // stencil bridges
    g.globalCompositeOperation = 'destination-out'; const per = px * 0.62; if (txt.length === 1) { for (const q of [0.36, 0.66]) g.fillRect(0, h * q, w, px * 0.04); } else for (let i = 0; i < L.length; i++) { const yy = h / 2 + (i - (L.length - 1) / 2) * px * 0.92; for (let xx = w / 2 % per; xx < w; xx += per) g.fillRect(xx - px * 0.02, yy - px * 0.5, px * 0.045, px); } g.globalCompositeOperation = 'source-over'; speck(g, w, h, w * h / 420, 0.85);
  });
  const INK = 'rgba(24,22,20,.92)', RED = 'rgba(158,38,24,.92)', WHT = 'rgba(226,220,202,.9)', ORG = 'rgba(214,84,28,.92)';
  for (let i = 1; i <= 8; i++) stencil('n' + i, String(i), 200, 256, 290, INK);
  const arrow = (name, col) => cell(name, 320, 200, (g, w, h) => { sprayHalo(g, w, h, col); g.fillStyle = col; g.beginPath(); g.moveTo(20, 74); g.lineTo(176, 78); g.lineTo(170, 26); g.lineTo(300, 100); g.lineTo(168, 176); g.lineTo(174, 126); g.lineTo(22, 122); g.fill(); g.fillRect(60, 120, 5, 34 + R() * 30); g.fillRect(120, 122, 4, 22 + R() * 40); g.fillRect(214, 140, 5, 40); speck(g, w, h, 220, 0.8); });
  arrow('arrowO', ORG); arrow('arrowW', WHT); arrow('arrowK', INK);
  stencil('in', 'ВХОД', 420, 170, 190, WHT); stencil('out', 'ВЫХОД', 480, 170, 190, INK); stencil('stop', 'СТОЙ\nПРОВЕРЬ УГОЛ', 420, 230, 118, RED, true);
  stencil('clear', 'ЧИСТО', 360, 140, 150, 'rgba(66,92,50,.9)'); stencil('sector', 'СЕКТОР 3', 420, 130, 130, INK); stencil('noup', 'НА МОСТИКЕ\nНЕ ЗАДЕРЖИВАТЬСЯ', 520, 200, 104, INK, true);
  // signs: opaque painted boards
  const board = (name, w, h, bg, fg, lines) => cell(name, w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '40,26,14' : '255,250,230'},${R() * 0.1})`; g.fillRect(R() * w, R() * h, R() * 40, 1 + R() * 2); } g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24); g.fillStyle = fg; g.textBaseline = 'middle'; g.textAlign = 'center'; for (const [t, px, yy, al] of lines) { g.font = font(px); if (al) { g.textAlign = 'left'; g.fillText(t, 40, yy, w - 70); } else { g.textAlign = 'center'; g.fillText(t, w / 2, yy, w - 60); } }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(92,48,24,${R() * 0.6})`; blobAt(g, R() < 0.5 ? R() * 26 : w - R() * 26, R() * h, 3 + R() * 12); } const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(40,30,18,0)'); q.addColorStop(1, 'rgba(40,30,18,.42)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
  const blobAt = (g, bx, by, r) => { g.save(); g.translate(bx, by); blob(r, 0.7); g.fill(); g.restore(); };
  board('sign', 880, 560, '#d8d2bd', '#1c1b18', [['ТАКТИЧЕСКИЙ ДОМ', 150, 100], ['ОБЪЕКТ № 4 · 8 ПОМЕЩЕНИЙ', 62, 192], ['1. ВХОД ТОЛЬКО ПО КОМАНДЕ РУКОВОДИТЕЛЯ', 52, 276, 1], ['2. ПАЛЕЦ ВНЕ СПУСКОВОЙ СКОБЫ', 52, 334, 1], ['3. ДВА ПОПАДАНИЯ В КРАСНУЮ МИШЕНЬ', 52, 392, 1], ['4. БЕЛАЯ МИШЕНЬ С ЛАДОНЬЮ: НЕ СТРЕЛЯТЬ', 52, 450, 1], ['5. СТЕНЫ ПРОСТРЕЛИВАЮТСЯ', 52, 508, 1]]);
  board('warn', 520, 260, '#9c2b1c', '#e6dfcb', [['ОПАСНАЯ ЗОНА', 118, 92], ['ИДЁТ СТРЕЛЬБА', 88, 184]]);
  // stains
  for (let k = 0; k < 3; k++) cell('drip' + k, 128, 384, (g, w, h) => { for (let i = 0; i < 12; i++) { const xx = 14 + R() * 100, l = 90 + R() * 280, q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, `rgba(34,24,14,${0.16 + R() * 0.26})`); q.addColorStop(1, 'rgba(34,24,14,0)'); g.fillStyle = q; g.fillRect(xx, 0, 2 + R() * 13, l); } });
  for (let k = 0; k < 3; k++) cell('mud' + k, 256, 200, (g, w, h) => { for (let i = 0; i < 210; i++) { const a = R(); g.fillStyle = `rgba(${70 + R() * 24 | 0},${54 + R() * 18 | 0},${34 + R() * 14 | 0},${0.35 + R() * 0.55})`; const d = R() ** 2; g.beginPath(); g.ellipse(w / 2 + (R() + R() - 1) * w * 0.48, h - 6 - d * h * 0.9, 1 + (1 - d) * R() * 9, 1 + (1 - d) * R() * 12, a, 0, 7); g.fill(); } });
  cell('scuff', 256, 128, (g, w, h) => { for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(20,16,12,${0.1 + R() * 0.35})`; g.lineWidth = 1 + R() * 6; g.beginPath(); const xx = R() * w, yy = R() * h; g.moveTo(xx, yy); g.quadraticCurveTo(xx + 30, yy + R() * 20 - 10, xx + 40 + R() * 50, yy + R() * 30 - 15); g.stroke(); } });
  cell('boot', 110, 256, (g) => { g.fillStyle = 'rgba(48,36,24,.62)'; for (let i = 0; i < 13; i++) { const yy = 10 + i * 18, hw = i < 8 ? 34 - Math.abs(i - 3.2) * 4 : i < 9 ? 0 : 25; if (hw) for (const s of [-1, 1]) g.fillRect(55 + (s < 0 ? -hw : 4), yy + R() * 3, hw - 4, 10); } speck(g, 110, 256, 120, 0.9); });
  cell('scorch', 256, 256, (g) => { const q = g.createRadialGradient(128, 128, 8, 128, 128, 126); q.addColorStop(0, 'rgba(10,8,6,.85)'); q.addColorStop(0.45, 'rgba(18,14,10,.5)'); q.addColorStop(1, 'rgba(18,14,10,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); });
  cell('tally', 300, 180, (g) => { g.strokeStyle = 'rgba(20,20,26,.82)'; g.lineWidth = 5; for (let k = 0; k < 7; k++) { const bx = 16 + (k % 4) * 70, by = k < 4 ? 16 : 98; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(bx + i * 12 + R() * 4, by); g.lineTo(bx + i * 12, by + 56 + R() * 8); g.stroke(); } g.beginPath(); g.moveTo(bx - 8, by + 46); g.lineTo(bx + 48, by + 10); g.stroke(); } });
  cell('glow', 128, 128, (g) => { const q = g.createRadialGradient(64, 64, 1, 64, 64, 63); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(255,255,255,.42)'); q.addColorStop(0.6, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return { tex, rects };
}
/** Quads on surfaces. at(): centre, unit normal, unit "up" on the surface, size. */
/** distance rules, metres from the edge of the house (struct-lod.js); the shell itself is always drawn */
export const RULES = { brass: { hide: 10 }, litter: { hide: 10 }, bare: { hide: 14, shadow: 3 }, card: { hide: 24, shadow: 3 }, soft: { hide: 30, shadow: 3 }, plastic: { hide: 30, shadow: 3 }, chem: { hide: 30 }, bags: { hide: 60, shadow: 20 }, steel: { hide: 60, shadow: 10 }, barrels: { shadow: 20 }, decals: { hide: 45 }, glow: { hide: 60 }, net: { shadow: 40 }, target: { hide: 24, shadow: 10 }, canvas: { shadow: 60 }, berm: { shadow: 10 } };
export class Decals {
  constructor(atlas) { this.atlas = atlas; this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  at(name, c, n, up, w, h, { rot = 0, tint = [1, 1, 1], off = 0.0016, flip = false, clip = null } = {}) {
    const r = this.atlas.rects[name], b = this.p.length / 3; _n.set(...n); _b.set(...up); if (rot) _b.applyAxisAngle(_n, rot); _a.crossVectors(_b, _n).normalize(); if (h == null) h = w / r[4];
    for (const [s0, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const s = clip ? (s0 < 0 ? clip[0] : clip[1]) : s0; _v.set(...c).addScaledVector(_a, s * w / 2).addScaledVector(_b, t * h / 2).addScaledVector(_n, off); this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(...tint); this.u.push(clip ? r[0] + (r[2] - r[0]) * (s + 1) / 2 : (s > 0) !== flip ? r[2] : r[0], t > 0 ? r[3] : r[1]); }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); return this;
  }
  build(root, mat, name) { if (!this.i.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); const m = new THREE.Mesh(g, mat); m.name = name; m.receiveShadow = !!mat.isMeshStandardMaterial; m.renderOrder = 1; root.add(m); return m; }
}
