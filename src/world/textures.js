/**
 * Procedural PBR materials for the world, baked on the GPU on first use (a few ms each), shared and cached.
 *   worldMat('concrete')                          UVs are in METRES (1 uv = 1 m); U = along boards/courses, V = up
 *   worldMat('planks', { rot: 90 })               turn the pattern
 *   worldMat('rust', { triplanar: true })         no UVs needed: projected from world space (static props, InstancedMesh, BatchedMesh)
 *   worldMat('metalPainted', { triplanar: 'local', color: '#7a2b20' })   projected in object space (moving props); colour repaints the paint, rust and primer stay
 *   opts: triplanar | rot (deg) | scale (pattern size x) | macro (false or 0..1) | normalScale (number) | offset [u,v] + any MeshStandardMaterial property
 * color = the look you want on average, roughness = the average you want; both are optional.
 * worldWeather.wet.value (0..1) wets every outdoor material at once.
 */
import * as THREE from 'three';
import { NOISE_GLSL, SURF_HEAD, PACK_FRAG } from './textures-lib.js';
import { SURF } from './textures-surfaces.js';
import { groundHeight } from './heightfield.js';
import { LAYOUT } from './layout.js';
export { NOISE_GLSL };

// ---------------------------------------------------------------- catalogue
// size: metres per tile. res: [w,h]. avg: mean sRGB colour, rough: mean roughness (both let callers pass absolute values).
// macro: [tint drift, damp patches, ground grime, streaks]. h: relief range in mm stored in ormMap.a. k: [cavity tint, AO, normal gain, saturation]
const D = (src, size, res, avg, rough, macro, o = {}) => ({ src, size: Array.isArray(size) ? size : [size, size], res: Array.isArray(res) ? res : [res, res], avg, rough, macro, p: [0, 0, 0, 0], h: [-15, 15], k: [0.45, 1, 1], ...o });
const GROUND = [0.5, 0.7, 0, 0], WALL = [0.4, 0.45, 1, 0.8], METAL = [0.35, 0.3, 0.9, 0.6], SMALL = [0.3, 0.2, 0.8, 0.2], NONE = [0, 0, 0, 0];
export const CATALOG = {
  dirt: D('dirt', 2.4, 1024, '#584d40', 0.85, GROUND, { ground: true, h: [-18, 26] }),
  gravel: D('gravel', 2, 1024, '#665f55', 0.8, GROUND, { ground: true, h: [-12, 34] }),
  gravelWet: D('gravel', 2, 1024, '#48433b', 0.4, GROUND, { ground: true, h: [-12, 34], p: [1, 0, 0, 0] }),
  grass: D('grass', 2, 1024, '#4f4936', 0.85, GROUND, { ground: true, h: [-8, 40] }),
  mud: D('mud', 2.8, 1024, '#3e352a', 0.45, GROUND, { ground: true, h: [-16, 32] }),
  rock: D('rock', 3, 1024, '#6f6a60', 0.86, GROUND, { ground: true, h: [-20, 130] }),
  sand: D('sand', 2, 1024, '#8e826c', 0.95, GROUND, { ground: true, h: [-14, 18] }),
  dirtRoad: D('dirtRoad', 3.2, 1024, '#584e42', 0.8, GROUND, { ground: true, h: [-32, 26] }),
  snowDirt: D('snowDirt', 2.4, 1024, '#898a89', 0.7, GROUND, { ground: true, h: [-15, 30] }),
  concrete: D('concrete', 2.4, 1024, '#88857d', 0.86, WALL, { p: [1, 0, 0, 0] }),
  concreteDirty: D('concrete', 2.4, 1024, '#7f7a71', 0.86, WALL, { p: [0, 1, 0, 0] }),
  asphalt: D('asphalt', 2.4, 1024, '#3f3d39', 0.88, [0.4, 0.8, 0, 0]),
  plywood: D('plywood', [2.44, 1.22], [2048, 1024], '#867762', 0.84, WALL),
  osb: D('osb', [2.44, 1.22], [2048, 1024], '#8d7b62', 0.78, WALL),
  planks: D('planks', [2.4, 1.2], [2048, 1024], '#695f51', 0.86, WALL),
  timber: D('planks', [2.4, 1.2], [2048, 1024], '#716556', 0.86, WALL, { p: [1, 0, 0, 0] }), // planks without gaps, joints and nails: beams, posts, rails, single boards
  bark: D('bark', 1, 512, '#645b52', 0.93, [0.4, 0.3, 0.3, 0], { h: [-5, 30] }),
  barkBirch: D('bark', 1, 512, '#aca89f', 0.75, [0.3, 0.2, 0.3, 0], { p: [1, 0, 0, 0] }),
  corrugated: D('corrugated', 1.92, 1024, '#6c7a70', 0.65, METAL, { p: [1, 0, 0, 0], tint: '#808080', h: [-14, 14] }),
  containerRed: D('corrugated', 2.224, 1024, '#74392e', 0.65, METAL, { tint: '#808080', h: [-6, 42], k: [0.15, 0.6, 1] }),
  containerBlue: D('corrugated', 2.224, 1024, '#364a5a', 0.65, METAL, { tint: '#808080', h: [-6, 42], k: [0.15, 0.6, 1] }),
  containerGreen: D('corrugated', 2.224, 1024, '#464f3d', 0.65, METAL, { tint: '#808080', h: [-6, 42], k: [0.15, 0.6, 1] }),
  metalPainted: D('metalPainted', 1.4, 1024, '#59604f', 0.65, METAL, { tint: '#808080' }),
  metalBare: D('metalBare', 1.2, 512, '#8f9191', 0.55, METAL),
  rust: D('rust', 1.8, 1024, '#523729', 0.95, METAL, { k: [0.45, 1, 1, 0.74] }),
  steelPlate: D('steelPlate', 0.6, 1024, '#767572', 0.5, [0.25, 0.1, 0.5, 0.3], { h: [-2, 2] }),
  sandbag: D('sandbag', 0.5, 1024, '#817760', 0.95, SMALL, { p: [128, 0, 0, 0] }),
  hesco: D('hesco', 0.912, 1024, '#7e7461', 0.93, WALL, { h: [-10, 25] }),
  canvas: D('canvas', 0.64, 1024, '#5b5a42', 0.9, SMALL, { p: [104, 0, 0, 0], tint: '#7e7e7e' }),
  rubber: D('rubber', 0.8, 512, '#2d2a27', 0.86, SMALL),
  tyreTread: D('rubber', [1.2, 0.3], [1024, 256], '#322e2a', 0.88, SMALL, { p: [1, 0, 0, 0] }),
  brick: D('brick', [2.08, 0.9], [2048, 1024], '#735c51', 0.92, WALL),
  plaster: D('plaster', 2.4, 1024, '#b3aa98', 0.9, WALL, { tint: '#7c7c7c' }),
  tile: D('tile', 1.2, 1024, '#b0ada3', 0.35, WALL),
  glass: D('glass', 1.2, 512, '#7e8278', 0.3, NONE, { mode: 'glass' }),
  charred: D('charred', 2.2, 1024, '#29221e', 0.93, [0.3, 0.1, 0.7, 0.2]),
  camoNet: D('camoNet', 1.6, 1024, '#54503e', 0.93, [0.3, 0, 0, 0], { mode: 'cutout' }),
  paper: D('paper', 0.6, 512, '#d7d1c0', 0.9, NONE),
  cardboard: D('cardboard', 0.8, 512, '#967855', 0.88, [0.2, 0.2, 0.8, 0]),
  plastic: D('plastic', 0.8, 512, '#33475c', 0.6, SMALL, { tint: '#808080' }),
};

// ---------------------------------------------------------------- GPU baker
let R = null; const queue = []; export const bakeLog = {};
const renderer = () => R || (R = globalThis.G?.renderer || null);
/** Only needed when window.G.renderer does not exist (dev pages). */
export function bindRenderer(r) { R = r; warmTextures(); while (queue.length) queue.shift()(); }
const VERT = 'in vec3 position; out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }';
const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); quad.frustumCulled = false;
const qScene = new THREE.Scene(), qCam = new THREE.Camera(); qScene.add(quad); qScene.matrixWorldAutoUpdate = false;
const raw = (fragmentShader, uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
const tmpTargets = new Map(), programs = new Map(); let pack = null, stampTex = null;
function draw(r, mat, target) {
  const old = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel(), ac = r.autoClear, xr = r.xr.enabled, sa = r.shadowMap.autoUpdate; r.autoClear = false; r.xr.enabled = false; r.shadowMap.autoUpdate = false;
  quad.material = mat; r.setRenderTarget(target); r.render(qScene, qCam); r.setRenderTarget(old, face, mip); r.autoClear = ac; r.xr.enabled = xr; r.shadowMap.autoUpdate = sa;
}
const maxAniso = () => Math.min(8, renderer()?.capabilities.getMaxAnisotropy() ?? 8);
function outTarget(w, h, kinds) {
  const t = new THREE.WebGLRenderTarget(w, h, { count: kinds.length, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: maxAniso() });
  kinds.forEach((k, i) => { const x = t.textures[i]; if (k === 'srgb') x.colorSpace = THREE.SRGBColorSpace; if (k === 'rg') x.format = THREE.RGFormat; }); return t;
}
/** Black-on-paper prints used by the board and carton surfaces: rows of a 1024x512 sheet, bottom row = v 0. */
function stamps() {
  if (stampTex) return stampTex; const c = document.createElement('canvas'); c.width = 1024; c.height = 512; paintStamps(c.getContext('2d')); stampTex = new THREE.CanvasTexture(c);
  document.fonts?.load('700 40px "Sofia Sans Extra Condensed"', 'ФOSB').then(() => { paintStamps(c.getContext('2d')); stampTex.needsUpdate = true; }).catch(() => {}); return stampTex;
}
function paintStamps(g) {
  g.textAlign = 'left'; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.fillStyle = g.strokeStyle = '#fff'; g.textBaseline = 'middle';
  const f = (px, w = 700) => { g.font = `${w} ${px}px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif`; };
  g.lineWidth = 5; g.strokeRect(8, 8, 1008, 112); f(58); g.fillText('ФСФ  4/4  Ш2  E1', 30, 42); f(40); g.fillText('2440×1220×18   ГОСТ 3916.1-2018', 30, 92); g.beginPath(); g.arc(940, 64, 42, 0, 7); g.stroke(); f(46); g.textAlign = 'center'; g.fillText('ОТК', 940, 67); g.textAlign = 'left';
  f(66); g.fillText('OSB-3', 20, 168); f(38); g.fillText('2440×1220×12  E1  ГОСТ Р 56309', 210, 158); f(30); g.fillText('ЭТОЙ СТОРОНОЙ ВНИЗ   →  ГЛАВНАЯ ОСЬ  →', 210, 200); g.fillRect(20, 214, 984, 5);
  f(72); g.fillText('НЕ БРОСАТЬ', 20, 296); f(34); g.fillText('МАССА БРУТТО 26 КГ   ПАРТИЯ 14-83', 20, 350); g.strokeRect(760, 266, 96, 106); for (const x of [790, 826]) { g.fillRect(x - 5, 294, 10, 60); g.beginPath(); g.moveTo(x - 16, 298); g.lineTo(x + 16, 298); g.lineTo(x, 276); g.fill(); } g.strokeRect(880, 266, 96, 106); g.beginPath(); g.moveTo(908, 282); g.lineTo(948, 282); g.lineTo(940, 322); g.lineTo(916, 322); g.fill(); g.fillRect(925, 320, 6, 32); g.fillRect(910, 350, 36, 6);
}
const surfMat = (surf) => { let m = programs.get(surf); if (!m) programs.set(surf, m = raw(NOISE_GLSL + SURF_HEAD + surf, { uSize: { value: new THREE.Vector2() }, uP: { value: new THREE.Vector4() }, tStamp: { value: stamps() } })); return m; };
const packMat = () => (pack ??= raw(PACK_FRAG, { t0: { value: null }, t1: { value: null }, uSize: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2() }, uK: { value: new THREE.Vector4() }, uH: { value: new THREE.Vector2() } }));
let warmed = false;
/** Hand every bake shader to the driver at once: it compiles them on its own threads while the page goes on, so the later bakes barely wait. Skipped for ?auto pages, which use a handful of materials and care about CPU. */
export function warmTextures(names = Object.keys(CATALOG)) {
  const r = renderer(); if (!r || warmed) return; warmed = true; const s = new THREE.Scene(), g = quad.geometry;
  for (const src of new Set(names.map((n) => CATALOG[n].src))) s.add(new THREE.Mesh(g, surfMat(SURF[src]))); s.add(new THREE.Mesh(g, packMat())); r.compile(s, qCam);
}
// the renderer appears after this module is evaluated but long before the first worldMat call
{ let n = 0; const poll = () => { if (R || renderer()) { if (!globalThis.G?.test) warmTextures(); } else if (++n < 400) setTimeout(poll, 5); }; setTimeout(poll, 0); }
function bakeInto(target, surf, def) {
  const run = () => {
    const r = renderer(), t0 = performance.now(), [w, h] = [target.width, target.height], key = w + 'x' + h;
    if (!tmpTargets.has(key)) tmpTargets.set(key, new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }));
    const tmp = tmpTargets.get(key), m = surfMat(surf); packMat();
    m.uniforms.uSize.value.fromArray(def.size); m.uniforms.uP.value.fromArray(def.p || [0, 0, 0, 0]); draw(r, m, tmp);
    const u = pack.uniforms; u.t0.value = tmp.textures[0]; u.t1.value = tmp.textures[1]; u.uSize.value.fromArray(def.size); u.uRes.value.set(w, h); u.uK.value.set(def.k[0], def.k[1], def.k[2], def.k[3] ?? 0.86); u.uH.value.fromArray(def.h); draw(r, pack, target);
    bakeLog[def.name || def.src] = +(performance.now() - t0).toFixed(1);
  };
  if (renderer()) run(); else queue.push(run);
}
const quality = () => globalThis.G?.settings?.data.quality ?? 'high';
/**
 * Bake a tileable PBR set from a GLSL surface: `void surf(vec2 uv, inout S s)` with S {vec3 c (linear); float h (metres), r, m, a, ao}. Helpers: NOISE_GLSL and SURF_HEAD.
 * -> { map (sRGB), normalMap (OpenGL, RG unless rgbNormal), ormMap (R=AO G=roughness B=metalness A=height 0..1), size:[m,m] }; texture.repeat is already 1/size.
 */
export function makeTextureSet(surf, { size = [1, 1], res = [1024, 1024], p = [0, 0, 0, 0], h = [-15, 15], k = [0.45, 1, 1], rgbNormal = false, name = 'custom' } = {}) {
  if (!Array.isArray(size)) size = [size, size]; if (!Array.isArray(res)) res = [res, res]; const t = outTarget(res[0], res[1], ['srgb', rgbNormal ? 'rgba' : 'rg', 'rgba']);
  const [map, normalMap, ormMap] = t.textures; map.name = name; normalMap.name = name + '.n'; ormMap.name = name + '.orm'; for (const x of t.textures) x.repeat.set(1 / size[0], 1 / size[1]);
  bakeInto(t, surf, { size, p, h, k, name }); return { map, normalMap, ormMap, size, target: t };
}
/** One tileable texture from GLSL: `vec4 tex(vec2 uv)`, NOISE_GLSL available. srgb: treat rgb as linear colour and store it sRGB-encoded. */
export function makeTexture(glsl, { res = 512, srgb = false, uniforms = {}, mipmaps = true } = {}) {
  const t = outTarget(...(Array.isArray(res) ? res : [res, res]), [srgb ? 'srgb' : 'rgba']); if (!mipmaps) { t.texture.generateMipmaps = false; t.texture.minFilter = THREE.LinearFilter; }
  const run = () => { const m = raw(NOISE_GLSL + 'in vec2 vUv; out vec4 o;\n' + glsl + '\nvoid main(){o=tex(vUv);}', uniforms); draw(renderer(), m, t); m.dispose(); }; if (renderer()) run(); else queue.push(run); return t.texture;
}
const setCache = new Map();
function textureSet(name) {
  const d = CATALOG[name], key = d.src + d.p + d.size; if (setCache.has(key)) return setCache.get(key);
  const f = quality() === 'low' ? 0.5 : quality() === 'ultra' && d.ground ? 2 : 1; const s = makeTextureSet(SURF[d.src], { ...d, res: d.res.map((x) => x * f), rgbNormal: !!d.ground, name }); setCache.set(key, s); return s;
}
/** Plain texture sets for the terrain splat shader. ormMap: R=AO G=roughness A=height (0..1, use it for height blending). normalMap is plain RGB. size in metres. */
export function getGroundSet() { const o = {}; for (const n of ['dirt', 'gravel', 'grass', 'mud', 'rock', 'sand', 'gravelWet', 'dirtRoad', 'snowDirt']) Object.defineProperty(o, n, { enumerable: true, get: () => { const s = textureSet(n); return { map: s.map, normalMap: s.normalMap, ormMap: s.ormMap, size: s.size[0], heightRange: CATALOG[n].h.map((x) => x / 1000) }; } }); return o; }

// ---------------------------------------------------------------- CPU helpers for other world modules
/** Canvas -> texture. draw(ctx2d, w, h) */
export function canvasTexture(w, h, paint, { srgb = true, repeat = true } = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso(); return t; }
/** Periodic value noise on the CPU, 0..1; per = whole cells across the tile, x and y in cells. */
export function tileNoise(x, y, per, seed = 0) { const H = (a, b) => { a = ((a % per) + per) % per; b = ((b % per) + per) % per; let n = Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263) + Math.imul(seed + 1, 974634777); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }; const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); const a = H(i, j), b = H(i + 1, j), c = H(i, j + 1), d = H(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
export function tileFbm(u, v, freq = 4, oct = 4, seed = 0) { let a = 0.5, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * tileNoise(u * freq, v * freq, freq, seed + i); n += a; a *= 0.5; freq *= 2; } return s / n; }
/** Float32Array of heights in metres -> tangent-space normal map. size = metres across the tile. */
export function heightToNormal(H, w, h, size = 1, gain = 1) { const o = new Uint8Array(w * h * 4), kx = gain * w / (2 * size), ky = gain * h / (2 * size); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w]) * kx, dy = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * ky, l = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4; o[i] = (-dx * l * 0.5 + 0.5) * 255; o[i + 1] = (-dy * l * 0.5 + 0.5) * 255; o[i + 2] = (l * 0.5 + 0.5) * 255; o[i + 3] = 255; } const t = new THREE.DataTexture(o, w, h); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = maxAniso(); t.needsUpdate = true; return t; }

// ---------------------------------------------------------------- world-space layer
export const worldWeather = { wet: { value: 0.35 } };
const GB = { x0: LAYOUT.bounds.x[0] - 20, x1: LAYOUT.bounds.x[1] + 12, z0: -340, z1: LAYOUT.bounds.z[1] + 8, step: 2, height: groundHeight }; let macroTex = null, groundTex = null;
/** Heights the dirt band at the foot of every wall is measured from. Another map sets its own { x0, x1, z0, z1, step, height } before the first worldMat(). */
export function setGround(o) { Object.assign(GB, o); }
/** R,G,B,A = four independent tileable noise fields, centred on 0.5. Handy for any world-space breakup. */
export function getMacroNoise() { return macroTex ??= makeTexture('vec4 tex(vec2 uv){return vec4(fb(uv,4,4,6,1),fb(uv,4,4,6,2),fb(uv,16,16,4,3),fb(uv,4,4,5,4))*.95+.5;}', { res: 512 }); }
function getGroundTex() {
  if (groundTex) return groundTex; const w = Math.round((GB.x1 - GB.x0) / GB.step) + 1, h = Math.round((GB.z1 - GB.z0) / GB.step) + 1, d = new Uint16Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[j * w + i] = THREE.DataUtils.toHalfFloat(GB.height(GB.x0 + i * GB.step, GB.z0 + j * GB.step));
  groundTex = new THREE.DataTexture(d, w, h, THREE.RedFormat, THREE.HalfFloatType); groundTex.magFilter = groundTex.minFilter = THREE.LinearFilter; groundTex.needsUpdate = true; groundTex.userData = { w, h }; return groundTex;
}
const VPARS = /* glsl */`
varying vec3 vWmP; uniform vec4 uWmUv;
#ifdef WM_TRI
varying vec3 vWmQ, vWmN;
#ifdef WM_LOCAL
varying mat3 vWmR;
#endif
#endif
`;
const VMAIN = /* glsl */`
{ mat4 wmM = modelMatrix;
#ifdef USE_BATCHING
  wmM = wmM * batchingMatrix;
#endif
#ifdef USE_INSTANCING
  wmM = wmM * instanceMatrix;
#endif
  vec4 wmW = wmM * vec4( transformed, 1.0 ); vWmP = wmW.xyz;
#ifdef WM_TRI
#ifdef WM_LOCAL
  vec3 wmS = vec3( length( wmM[0].xyz ), length( wmM[1].xyz ), length( wmM[2].xyz ) );
  // every object starts at its own place in the pattern, so repeated props do not look stamped
  vWmQ = transformed * wmS + fract( wmM[3].xyz * vec3( 0.37, 0.0, 0.53 ) + wmM[3].zxy * vec3( 0.71, 0.0, 0.19 ) ) * 7.0; vWmN = objectNormal;
  vWmR = mat3( viewMatrix ) * mat3( wmM[0].xyz / wmS.x, wmM[1].xyz / wmS.y, wmM[2].xyz / wmS.z );
#else
  vWmQ = vWmP; vWmN = transpose( mat3( viewMatrix ) ) * normalize( transformedNormal );
#endif
#else
  vec2 wmT = mat2( uWmUv.x, uWmUv.y, -uWmUv.y, uWmUv.x ) * uv;
  vMapUv = vNormalMapUv = vAoMapUv = vRoughnessMapUv = vMetalnessMapUv = wmT * vec2( WM_SX, WM_SY ) + uWmUv.zw;
#endif
}
`;
const FPARS = /* glsl */`
varying vec3 vWmP; uniform vec4 uWmUv, uWmMac, uWmBase; uniform sampler2D tWmMacro, tWmGround; uniform vec4 uWmGB; uniform float uWmWet; vec4 wmA, wmO; vec3 wmD;
#ifdef WM_TRI
varying vec3 vWmQ, vWmN;
#ifdef WM_LOCAL
varying mat3 vWmR;
#endif
vec2 wmRot( vec2 p ) { return mat2( uWmUv.x, uWmUv.y, -uWmUv.y, uWmUv.x ) * p * vec2( WM_SX, WM_SY ) + uWmUv.zw; }
void wmTap( vec2 p, vec2 dx, vec2 dy, float w, vec3 T, vec3 B ) {
  if ( w < 0.02 ) return; vec2 q = wmRot( p ); dx = wmRot( dx ) - uWmUv.zw; dy = wmRot( dy ) - uWmUv.zw;
  wmA += w * textureGrad( map, q, dx, dy ); wmO += w * textureGrad( roughnessMap, q, dx, dy );
  vec2 n = ( textureGrad( normalMap, q, dx, dy ).xy * 2.0 - 1.0 ); vec2 s = n / sqrt( max( 0.04, 1.0 - dot( n, n ) ) ); s = vec2( uWmUv.x * s.x + uWmUv.y * s.y, -uWmUv.y * s.x + uWmUv.x * s.y );
  wmD += w * ( T * s.x + B * s.y );
}
#endif
`;
const FMAP = /* glsl */`
#ifdef WM_TRI
{ vec3 n = normalize( vWmN ), w = pow( abs( n ), vec3( 10.0 ) ); w = max( w / ( w.x + w.y + w.z ) - 0.02, 0.0 ); w /= w.x + w.y + w.z; vec3 s = vec3( n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0, n.z < 0.0 ? -1.0 : 1.0 ), dx = dFdx( vWmQ ), dy = dFdy( vWmQ );
  wmA = vec4( 0.0 ); wmO = vec4( 0.0 ); wmD = vec3( 0.0 ); vec2 f;
  f = vec2( -s.x, 1.0 ); wmTap( vWmQ.zy * f, dx.zy * f, dy.zy * f, w.x, vec3( 0.0, 0.0, -s.x ), vec3( 0.0, 1.0, 0.0 ) );
  f = vec2( 1.0, -s.y ); wmTap( vWmQ.xz * f, dx.xz * f, dy.xz * f, w.y, vec3( 1.0, 0.0, 0.0 ), vec3( 0.0, 0.0, -s.y ) );
  f = vec2( s.z, 1.0 ); wmTap( vWmQ.xy * f, dx.xy * f, dy.xy * f, w.z, vec3( s.z, 0.0, 0.0 ), vec3( 0.0, 1.0, 0.0 ) ); }
#else
wmA = texture2D( map, vMapUv ); wmO = texture2D( roughnessMap, vRoughnessMapUv );
#endif
#ifdef WM_ALPHA
diffuseColor = vec4( wmA.rgb * diffuse / uWmBase.rgb, wmA.a * opacity );
#else
diffuseColor.rgb = wmA.rgb * mix( vec3( 1.0 ), diffuse / uWmBase.rgb, wmA.a );
#endif
`;
const FNORMAL = /* glsl */`
#ifdef WM_TRI
#ifdef WM_LOCAL
normal = normalize( normal + vWmR * wmD * faceDirection * normalScale.x );
#else
normal = normalize( normal + mat3( viewMatrix ) * wmD * normalScale.x );
#endif
#else
#include <normal_fragment_maps>
#endif
#ifdef WM_MACRO
{ vec3 gN = inverseTransformDirection( nonPerturbedNormal, viewMatrix ); float up = gN.y, side = 1.0 - smoothstep( 0.35, 0.75, abs( up ) );
  vec2 q = mix( vWmP.xz, vec2( vWmP.x + vWmP.z, vWmP.y ), step( 0.5, side ) ); vec4 a = texture2D( tWmMacro, q * 0.045 + 0.13 ), b = texture2D( tWmMacro, q * 0.31 );
  float k = ( a.r - 0.5 ) * 1.4 + ( b.g - 0.5 ) * 0.5; diffuseColor.rgb *= 1.0 + uWmMac.x * k; diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 1.05, 1.0, 0.92 ), clamp( ( a.g - 0.5 ) * 3.0, -1.0, 1.0 ) * uWmMac.x );
  // rain streaks under every horizontal edge: long in Y, broken up by the fine field
  float st = texture2D( tWmMacro, vec2( q.x * 0.9 + ( b.r - 0.5 ) * 0.012, q.y * 0.02 ) ).b, st2 = texture2D( tWmMacro, vec2( q.x * 0.33 + 0.4, q.y * 0.035 ) ).b;
  st = smoothstep( 0.42, 0.86, st ) * smoothstep( 0.34, 0.72, st2 + ( b.a - 0.5 ) * 0.5 ) * side * uWmMac.w; diffuseColor.rgb *= 1.0 - 0.36 * st;
  float damp = smoothstep( 0.62, 0.36, a.b * 0.35 + a.a * 0.65 + ( b.r - 0.5 ) * 0.3 + ( 0.35 - uWmWet ) * 0.4 ) * uWmMac.y * mix( 0.45, 1.0, clamp( up, 0.0, 1.0 ) );
  if ( uWmMac.z > 0.0 ) { vec2 g = ( vWmP.xz - uWmGB.xy ) * uWmGB.zw; float in_ = step( 0.0, g.x ) * step( g.x, 1.0 ) * step( 0.0, g.y ) * step( g.y, 1.0 );
    float hg = vWmP.y - texture2D( tWmGround, g ).r; vec4 e = texture2D( tWmMacro, q * 1.7 ); float n = ( b.r - 0.5 ) * 0.9 + ( e.g - 0.5 ) * 0.8;
    float low = clamp( 1.0 - hg / 0.55 + n, 0.0, 1.0 ); low = low * low * in_ * uWmMac.z; float band = clamp( 1.0 - hg / 1.1 + n * 0.8, 0.0, 1.0 ) * in_ * uWmMac.z; damp = max( damp, band * 0.55 );
    float dust = smoothstep( 0.6, 0.95, up ) * uWmMac.z * smoothstep( 0.42, 0.7, b.r * 0.6 + a.b * 0.4 ) * 0.55; float dirt = max( low * 0.85, dust ) * clamp( 0.78 + ( e.b - 0.5 ) * 0.5 + ( 0.55 - wmO.a ) * 0.5, 0.3, 1.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.083, 0.062, 0.04 ) * ( 0.75 + b.g * 0.7 ), dirt ); roughnessFactor = mix( roughnessFactor, 0.93, dirt ); metalnessFactor *= 1.0 - dirt; }
  damp = clamp( damp, 0.0, 1.0 ); diffuseColor.rgb *= 1.0 - 0.4 * damp; roughnessFactor *= 1.0 - 0.38 * damp; }
#endif
roughnessFactor = clamp( roughnessFactor, 0.04, 1.0 );
`;
const lin = (c) => new THREE.Color(c), OWN = new Set(['triplanar', 'rot', 'scale', 'macro', 'offset', 'normalScale', 'color', 'roughness', 'metalness']);
function create(name, opts = {}) {
  let d = CATALOG[name]; if (!d) { console.warn(`[worldMat] unknown material "${name}"`); d = CATALOG.concrete; name = 'concrete'; }
  const s = textureSet(name), tri = opts.triplanar, rest = {}; for (const k in opts) if (!OWN.has(k)) rest[k] = opts[k];
  const m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.ormMap, metalnessMap: s.ormMap, aoMap: s.ormMap, color: opts.color ?? d.avg, roughness: opts.roughness === undefined ? 1 : opts.roughness / d.rough, metalness: opts.metalness ?? 1 });
  if (d.mode === 'cutout') { m.alphaTest = 0.45; m.side = THREE.DoubleSide; } if (d.mode === 'glass') { m.transparent = true; m.depthWrite = false; } m.setValues(rest); m.name = name; m.normalScale.setScalar(opts.normalScale ?? 1);
  const a = (opts.rot || 0) * Math.PI / 180, sc = opts.scale || 1, mac = opts.macro === false ? 0 : opts.macro === undefined || opts.macro === true ? 1 : opts.macro, on = mac > 0 && d.macro.some((x) => x > 0);
  // tintable bakes are neutral grey, so the wanted colour is divided by that grey; the others by their own mean
  const base = lin(d.tint || d.avg), gt = getGroundTex();
  const U = { uWmUv: { value: new THREE.Vector4(Math.cos(a) / sc, Math.sin(a) / sc, ...(opts.offset || [0, 0])) }, uWmMac: { value: new THREE.Vector4(...d.macro).multiplyScalar(mac) }, uWmBase: { value: new THREE.Vector4(Math.max(base.r, 0.004), Math.max(base.g, 0.004), Math.max(base.b, 0.004), 1) }, tWmMacro: { value: getMacroNoise() }, tWmGround: { value: gt }, uWmGB: { value: new THREE.Vector4(GB.x0 - GB.step / 2, GB.z0 - GB.step / 2, 1 / (gt.userData.w * GB.step), 1 / (gt.userData.h * GB.step)) }, uWmWet: worldWeather.wet };
  const defs = { WM_SX: (1 / s.size[0]).toFixed(6), WM_SY: (1 / s.size[1]).toFixed(6) }; if (tri) defs.WM_TRI = ''; if (tri === 'local') defs.WM_LOCAL = ''; if (on) defs.WM_MACRO = ''; if (d.mode) defs.WM_ALPHA = ''; Object.assign(m.defines, defs);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS).replace('#include <project_vertex>', '#include <project_vertex>\n' + VMAIN);
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + FPARS).replace('#include <map_fragment>', FMAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * wmO.g;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * wmO.b;').replace('#include <normal_fragment_maps>', FNORMAL)
      .replace('#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv ).r', 'wmO.r'));
  };
  m.customProgramCacheKey = () => 'worldMat1'; // defines are already part of three's key
  m.userData.worldMat = { name, opts }; m.clone = () => { const c = create(name, opts); c.color.copy(m.color); c.roughness = m.roughness; c.metalness = m.metalness; c.opacity = m.opacity; c.transparent = m.transparent; c.side = m.side; c.envMapIntensity = m.envMapIntensity; c.emissive.copy(m.emissive); return c; };
  return m;
}
const cache = new Map();
/** Shared material: do not mutate it, pass opts or .clone() instead. */
export function worldMat(name, opts = {}) { const key = name + JSON.stringify(opts); if (!cache.has(key)) cache.set(key, create(name, opts)); return cache.get(key); }
