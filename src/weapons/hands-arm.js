/** Combat-shirt sleeve (tube with cloth folds, camo print) and the wrist watch, both in the hand's bind space: the arm runs along -X. */
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { BONE, FORE, UPPER } from './hands-rig.js';
import { rng } from '../core/math.js';
const { min, max, abs, hypot, floor, PI, cos, sin } = Math, cl = (x, a = 0, b = 1) => min(b, max(a, x)), sm = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
const G = new Float32Array(4096 * 3), PM = new Uint16Array(8192); { const r = rng(21); for (let i = 0; i < 4096; i++) { const z = r() * 2 - 1, a = r() * PI * 2, s = Math.sqrt(1 - z * z); G[i * 3] = s * cos(a); G[i * 3 + 1] = s * sin(a); G[i * 3 + 2] = z; PM[i] = i; } for (let i = 4095; i > 0; i--) { const j = floor(r() * (i + 1)), t = PM[i]; PM[i] = PM[j]; PM[j] = t; } for (let i = 0; i < 4096; i++) PM[i + 4096] = PM[i]; }
/** gradient noise, about -1..1 */
function noise(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z), a = x - i, b = y - j, c = z - k, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10), w = c * c * c * (c * (c * 6 - 15) + 10);
  const g = (p, q, r) => { const h = PM[PM[PM[(i + p) & 4095] + ((j + q) & 4095)] + ((k + r) & 4095)] * 3; return G[h] * (a - p) + G[h + 1] * (b - q) + G[h + 2] * (c - r); }, L = (s, t, f) => s + (t - s) * f;
  return 1.6 * L(L(L(g(0, 0, 0), g(1, 0, 0), u), L(g(0, 1, 0), g(1, 1, 0), u), v), L(L(g(0, 0, 1), g(1, 0, 1), u), L(g(0, 1, 1), g(1, 1, 1), u), v), w);
}
export const CUFF = 0.040, WATCH = 0.0625; // metres up the arm from the wrist joint
const LEN = 0.565, TW = 1024, TH = 1792, FW = 256, FH = 896;
const PROF = [[0.030, 0.0330, 0.0262], [0.040, 0.0338, 0.0268], [0.058, 0.0342, 0.0275], [0.085, 0.0365, 0.0310], [0.130, 0.0425, 0.0395], [0.180, 0.0485, 0.0470], [0.225, 0.0510, 0.0505], [0.262, 0.0500, 0.0530], [0.310, 0.0520, 0.0545], [0.420, 0.0580, 0.0600], [0.600, 0.0680, 0.0700]];
const prof = (s, k) => { let i = 0; while (i < PROF.length - 2 && s > PROF[i + 1][0]) i++; const a = PROF[i], b = PROF[i + 1]; return a[k] + (b[k] - a[k]) * cl((s - a[0]) / (b[0] - a[0])); };
/** fold relief in metres at s (from the cuff), th */
function fold(s, th) {
  const c = cos(th), d = sin(th), S = s + CUFF, wx = noise(c * 1.1 + 7, d * 1.1, s * 14) * 0.5, crease = (n, p) => { const t = max(0, 1 - Math.sqrt(n * n * 5.5 + 0.012) + 0.11); return t ** p; }; // round-backed folds
  const bunch = 1 - sm((s - 0.030) / 0.09), elbow = Math.exp(-(((S - FORE) / 0.055) ** 2));
  let h = 0.0052 * bunch * crease(noise(c * 0.75, d * 0.75 + 3, s * 30 + wx * 1.8), 1.15); // cloth pushed up behind the cuff
  h += 0.0062 * (1 - 0.45 * bunch) * crease(noise(c * 0.95 + s * 7, d * 0.95 - s * 5, s * 10 + wx), 1.35); // long slanting folds
  h += 0.0018 * crease(noise(c * 1.7 - s * 12, d * 1.7 + 9 + s * 6, s * 19), 1.5) + 0.0050 * elbow * crease(noise(c * 0.9, d * 0.9 + 5, s * 30), 1.2) + 0.0022 * noise(c * 1.3, d * 1.3, s * 9 + 4);
  h *= sm((s - 0.024) / 0.03); return h + 0.00025 * noise(c * 5, d * 5, s * 70);
}
export function sleeveAtlas() {
  const R = new Float32Array(FW * FH), C = new Float32Array(FW * FH * 3), pal = [[104, 100, 80], [70, 75, 59], [84, 71, 57], [131, 123, 99], [48, 49, 41]];
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const s = y / (FH - 1) * LEN, th = x / FW * PI * 2; R[y * FW + x] = fold(s, th) * 1000; }
  // print: big patches, broken edges, twig-like small shapes. Drawn in the flat cloth, so folds bend it
  const CW = TW, CH = TH, id = new Uint8Array(CW * CH); for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const s = y / CH * LEN, th = x / CW * PI * 2, c = cos(th) * 0.045, d = sin(th) * 0.045, n = (f, o, st = 1) => noise(c * f + o, d * f, s * f * st), e = n(120, 40) * 0.20; let k = 0; if (n(26, 0, 0.7) + e > 0.13) k = 1; if (n(31, 10, 0.6) + e > 0.30) k = 2; if (n(38, 20, 0.7) + e > 0.42) k = 3; if (n(52, 30, 0.55) + e * 1.2 > 0.50) k = 4; id[y * CW + x] = k; }
  const A = new Uint8Array(TW * TH * 4), B = new Uint8Array(TW * TH * 4), H = new Float32Array(TW * TH), px = TW / 235, py = TH / (LEN * 1000); // texels per mm
  for (let y = 0; y < TH; y++) { const v = min(y / TH * FH, FH - 1.001), j = floor(v), b = v - j, mm = y / py; for (let x = 0; x < TW; x++) {
    const u = x / TW * FW, i = floor(u), a = u - i, i2 = (i + 1) % FW; let h = (R[j * FW + i] * (1 - a) + R[j * FW + i2] * a) * (1 - b) + (R[(j + 1) * FW + i] * (1 - a) + R[(j + 1) * FW + i2] * a) * b;
    h += 0.9 * sm((21 - mm) / 0.8) - 0.5 * Math.exp(-(((mm - 21.4) / 0.7) ** 2)); // turned cuff
    for (const e of [2.2, 18.6, 20.0]) { h -= 0.3 * Math.exp(-(((mm - e) / 0.6) ** 2)); if (abs(mm - e) < 0.32 && (x / px) % 3 < 2) h += 0.45; }
    const seam = min(abs(x - TW * 0.70), TW) / px; h += 0.7 * sm((3.2 - seam) / 0.7) * (mm > 21 ? 1 : 0.4); if (abs(seam - 2.2) < 0.32 && mm % 3 < 2) h += 0.35; // felled seam on the little-finger side
    H[y * TW + x] = h;
  } }
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const o = (y * TW + x) * 4, xm = (x + TW - 1) % TW, xp = (x + 1) % TW, dx = (H[y * TW + xp] - H[y * TW + xm]) * px / 2, dy = (H[min(y + 1, TH - 1) * TW + x] - H[max(y - 1, 0) * TW + x]) * py / 2, l = 1 / hypot(dx, dy, 1), q = 14, cav = H[y * TW + x] - (H[max(y - q, 0) * TW + x] + H[min(y + q, TH - 1) * TW + x] + H[y * TW + (x + q) % TW] + H[y * TW + (x + TW - q) % TW]) / 4;
    const mm = y / py, p = pal[id[y * CW + x]], cuff = mm < 21, k = cl(1 + cav * 0.22, 0.62, 1.16) * (cuff ? 0.86 : 1) * (0.93 + 0.14 * ((x * 7919 + y * 104729) % 97) / 97), dust = cl(cav * 0.10, 0, 0.18); for (let c = 0; c < 3; c++) A[o + c] = cl(p[c] * k * (1 - dust) + [128, 118, 96][c] * dust, 0, 255); A[o + 3] = 238; B[o] = (0.5 - dx * l * 0.5) * 255; B[o + 1] = (0.5 - dy * l * 0.5) * 255; B[o + 2] = 255; B[o + 3] = 0;
  }
  const t = (d, srgb) => { const t = new THREE.DataTexture(d, TW, TH, THREE.RGBAFormat); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }; return { map: t(A, true), normal: t(B) };
}
/** weights of the arm bones at s metres above the wrist */
export function armWeights(s, W = new Map()) {
  const put = (b, w) => { if (w > 1e-4) W.set(b, (W.get(b) ?? 0) + w); }, e = sm((s - (FORE - 0.048)) / 0.096), lo = 1 - (e < 0.5 ? 2 * e : 1); if (e < 0.5) put(BONE.elbow, 2 * e); else { put(BONE.elbow, 2 - 2 * e); put(BONE.upper, 2 * e - 1); }
  const t = cl((s - 0.055) / 0.155); if (t < 0.5) { put(BONE.fore2, lo * (1 - 2 * t)); put(BONE.fore1, lo * 2 * t); } else { put(BONE.fore1, lo * (2 - 2 * t)); put(BONE.fore0, lo * (2 * t - 1)); } return W;
}
export function sleeveGeometry(flip) {
  const S = 38, rows = [], turn = flip ? 0 : 0.41, pos = [], nor = [], uv = [], col = [], ws = [], idx = [], sg = flip ? -1 : 1; rows.push([-0.020, -0.0030], [-0.006, -0.0026], [0.0008, -0.0022], [0, -0.0008]); // the cuff has an inside
  for (let s = 0.0012; s < 0.225; s += s < 0.024 ? 0.0042 : 0.0040) rows.push([s, 0]); for (let s = 0.232; s < LEN; s += 0.014) rows.push([s, 0]);
  rows.forEach(([s, off], r) => { const lip = r < 3, st = max(s, 0), S0 = CUFF + (lip ? -s : s); for (let i = 0; i <= S; i++) { const th = i / S * PI * 2, c = cos(th), d = sin(th), a = prof(S0, 1), b = prof(S0, 2), h = lip ? off : off + fold(st, th + turn * PI * 2) + 0.0009 * sm((0.021 - s) / 0.001), nx = c / a, nz = d / b, l = hypot(nx, nz), x = -S0, g = lip ? -1 : 1; pos.push(x, sg * (c * a + nx / l * h), d * b + nz / l * h); nor.push(0, sg * g * nx / l, g * nz / l); uv.push(i / S + turn, st / LEN); const ao = lip ? 0.25 : 1; col.push(ao, ao, ao); ws.push(armWeights(CUFF + st)); } });
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < S; i++) { const a = r * (S + 1) + i, b = a + 1, c = a + S + 1, d = c + 1; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); } return { pos, nor, uv, col, ws, idx };
}
/* ---------- watch, built for the LEFT arm (x = fingers, -y = thumb, z = back of the hand) ---------- */
export function watch(angle = -50) {
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, N, N); c.fillStyle = '#0d0f0e'; c.fillRect(0, 0, 400, 400); // printed bezel, LCD
  c.fillStyle = '#6f7667'; c.beginPath(); c.roundRect(58, 104, 284, 200, 26); c.fill(); c.fillStyle = '#161a16'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 104px "Martian Mono", monospace'; c.fillText('06:47', 200, 206, 262); c.font = '700 34px "Martian Mono", monospace'; c.fillText('СР 23', 128, 134, 110); c.fillText('12', 290, 134); c.fillRect(74, 156, 252, 4); c.fillRect(74, 256, 252, 4); for (let i = 0; i < 22; i++) c.fillRect(78 + i * 11.3, 270, 6, i < 14 ? 20 : 8);
  c.fillStyle = '#b9b8a6'; c.font = '700 26px "Martian Mono", monospace'; c.fillText('ШТУРМ', 200, 66); c.font = '600 19px "Martian Mono", monospace'; c.fillText('20 ATM', 200, 342); c.strokeStyle = '#c0602a'; c.lineWidth = 5; c.beginPath(); c.roundRect(44, 90, 312, 228, 34); c.stroke();
  const im = c.getImageData(0, 0, N, N), d = im.data; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d[(y * N + x) * 4 + 3] = x < 400 && y < 400 ? 24 : 255; const map = new THREE.DataTexture(new Uint8Array(d.buffer), N, N, THREE.RGBAFormat); map.colorSpace = THREE.SRGBColorSpace; map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true;
  const parts = [], WHITE = [0.95, 0.95], add = (g, color, uvs) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, k = new THREE.Color(color), C = new Float32Array(n * 3), U = new Float32Array(n * 2); for (let i = 0; i < n; i++) { C.set([k.r, k.g, k.b], i * 3); U.set(uvs ? uvs(i, g.attributes.position) : WHITE, i * 2); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (!g.attributes.normal) g = toCreasedNormals(g, 0.55); parts.push(g); return g; };
  // case: rounded octagon rings [height, half x, half y, corner cut]
  const ring = (h, a, b, k) => { const P = []; const cor = [[a, b - k], [a - k, b], [-(a - k), b], [-a, b - k], [-a, -(b - k)], [-(a - k), -b], [a - k, -b], [a, -(b - k)]]; for (let i = 0; i < 8; i++) { const p = cor[i], q = cor[(i + 1) % 8], o = cor[(i + 7) % 8]; for (const t of [0.12, 0.04]) P.push([p[0] + (o[0] - p[0]) * t, p[1] + (o[1] - p[1]) * t, h]); for (const t of [0.04, 0.12]) P.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, h]); } return P; };
  const loft = (rings, cap) => { const v = [], n = rings[0].length; for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) { const a = rings[r][i], b = rings[r][(i + 1) % n], c2 = rings[r + 1][i], d2 = rings[r + 1][(i + 1) % n]; v.push(...a, ...b, ...c2, ...b, ...d2, ...c2); } if (cap) { const R = rings.at(-1); for (let i = 1; i + 1 < n; i++) v.push(...R[0], ...R[i], ...R[i + 1]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g; };
  add(loft([ring(-0.002, 0.0195, 0.0200, 0.0060), ring(0.002, 0.0212, 0.0222, 0.0066), ring(0.0078, 0.0212, 0.0222, 0.0066), ring(0.0090, 0.0203, 0.0213, 0.0064), ring(0.0091, 0.0196, 0.0206, 0.0062)]), '#23241f'); add(loft([ring(0.0088, 0.0196, 0.0206, 0.0062), ring(0.0112, 0.0188, 0.0198, 0.0060), ring(0.0118, 0.0180, 0.0190, 0.0058), ring(0.0118, 0.0160, 0.0168, 0.0052), ring(0.0106, 0.0156, 0.0164, 0.0051)]), '#34352e');
  add(loft([ring(0.0107, 0.0157, 0.0165, 0.0051)], true), '#ffffff', (i, p) => [(p.getX(i) / 0.0157 * 0.5 + 0.5) * 400 / N, (0.5 - p.getY(i) / 0.0165 * 0.5) * 400 / N]);
  for (const x of [-1, 1]) for (const y of [-1, 1]) { const s = new THREE.CylinderGeometry(0.0013, 0.0013, 0.0008, 12).rotateX(PI / 2).translate(x * 0.0150, y * 0.0160, 0.0119); add(s, '#8a8a84'); const b = new THREE.CylinderGeometry(0.0021, 0.0023, 0.0034, 14).rotateZ(PI / 2).translate(x * 0.0218, y * 0.0105, 0.0046); add(b, '#55564f'); }
  const A = prof(WATCH, 1) + 0.0012, Bz = prof(WATCH, 2) + 0.0012, a0 = angle * PI / 180, on = (t, h) => { const y = -cos(t) * A, z = sin(t) * Bz; let ny = -cos(t) / A, nz = sin(t) / Bz; const l = hypot(ny, nz); ny /= l; nz /= l; return [y + ny * h, z + nz * h, ny, nz]; };
  const base = on(a0, 0.0012), n = new THREE.Vector3(0, base[2], base[3]), r = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3().crossVectors(n, r), M = new THREE.Matrix4().makeBasis(r, up, n).setPosition(-WATCH, base[0], base[1]); for (const g of parts) g.applyMatrix4(M);
  // strap: a ribbed band round the cuff, then the keeper and buckle opposite the case
  const sec = [[-0.0112, 0], [-0.0112, 0.0024], [-0.0104, 0.0030], [-0.0060, 0.0030], [-0.0052, 0.0024], [0.0052, 0.0024], [0.0060, 0.0030], [0.0104, 0.0030], [0.0112, 0.0024], [0.0112, 0]], rings = [], K = 60; for (let i = 0; i <= K; i++) { const t = a0 + i / K * PI * 2, near = min(i, K - i) / K, w = 1 + 0.55 * (1 - sm((near - 0.03) / 0.09)), lift = 0.0026 * (1 - sm((near - 0.03) / 0.07)), rib = (i % 4 === 0 ? -0.0006 : 0); rings.push(sec.map(([x, h]) => { const p = on(t, h + lift * (h > 0 ? 1 : 0) + (h > 0.002 ? rib : 0)); return [-WATCH + x * w, p[0], p[1]]; })); }
  { const v = []; for (let i = 0; i < K; i++) for (let j = 0; j + 1 < sec.length; j++) { const a = rings[i][j], b = rings[i][j + 1], c2 = rings[i + 1][j], d2 = rings[i + 1][j + 1]; v.push(...a, ...b, ...c2, ...b, ...d2, ...c2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); add(g, '#1f201c'); }
  // keeper, then a pin buckle: a wire frame, the tongue and the loose end of the strap under it
  const bk = (off, w, h, color, x = 0, lift = 0.0027, t = 0.0018) => { const p = on(a0 + PI + off, lift), nn = new THREE.Vector3(0, p[2], p[3]), M2 = new THREE.Matrix4().makeBasis(r, new THREE.Vector3().crossVectors(nn, r), nn).setPosition(-WATCH + x, p[0], p[1]); add(new THREE.BoxGeometry(w, h, t), color).applyMatrix4(M2); };
  const ME = '#4a4a45'; bk(0.17, 0.0262, 0.0020, ME, 0, 0.0034); bk(-0.17, 0.0262, 0.0020, ME, 0, 0.0034); for (const x of [-0.0122, 0.0122]) for (const o of [-0.085, 0, 0.085]) bk(o, 0.0018, 0.0042, ME, x, 0.0034); bk(0.03, 0.0022, 0.0095, '#5a5a54', 0, 0.0040, 0.0012); bk(0.62, 0.0244, 0.0060, '#1a1b18', 0, 0.0030, 0.0024);
  const geo = mergeGeometries(parts.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; })); const n2 = geo.attributes.position.count; geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(n2 * 4).map((_, i) => (i % 4 ? 0 : BONE.fore2)), 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n2 * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
  const mat = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.62, metalness: 0.0 }); mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * mix(0.12, 1.0, step(0.5, texture2D(map, vMapUv).a));'); }; mat.customProgramCacheKey = () => 'hands-watch'; return { geo, mat };
}
export { UPPER };
