/**
 * Desert sky for the bazaar, read by src/world/environment.js (see the comment on `desertSky` there).
 * presets.noon is a fifth look, clear midday: hard shadows, pale blue sky. overcast is a day of blown dust.
 */
import * as THREE from 'three';
import { rng, noise1 } from '../../core/math.js';
import { lathe } from '../../world/struct-kit.js';

const SMOKE = [[0, 0, 0], [0, 0, 0]], DAY = { fire: 0, smoke: SMOKE, flash: 0, roof: 0 };
export const PRESETS = {
  noon: { ...DAY,
    light: { az: 142, el: 51, color: [1.0, 0.93, 0.80], power: 4.4, soft: [0.0012, 0.009] }, sky: { az: 142, el: 51 }, atmo: [5, 0, 0.5], skyGain: 0.92, tint: [1.0, 0.97, 0.93], disc: 14,
    lit: [1.5, 1.46, 1.38], shade: [0.62, 0.64, 0.68], glow: [1.0, 0.92, 0.76], patch: 0.3, cirrus: [1.05, 1.04, 1.02], deckA: [0.30, 0.3, 0.8, 0.00016], deckB: [0.52, 0.55, 0.34, 0.00003],
    fog: { base: [0.80, 0.74, 0.62], sun: [1.05, 0.93, 0.72], density: 0.0011, falloff: 1 / 140, exp: 5, near: 25 },
    ground: [0.30, 0.225, 0.14], tree: [0.32, 0.245, 0.16], env: 0.82, exposure: 0.72, lamps: 0, drift: 0.35, breathe: 0, gunEnv: 0.75 },
  overcast: { ...DAY,
    light: { az: 128, el: 44, color: [1.0, 0.92, 0.79], power: 1.9, soft: [0.006, 0.06] }, sky: { az: 128, el: 38 }, atmo: [16, 0, 0.8], skyGain: 0.8, tint: [1.02, 0.97, 0.90],
    lit: [0.95, 0.89, 0.79], shade: [0.39, 0.37, 0.335], glow: [1.15, 0.92, 0.62], patch: 0.6, cirrus: [0.86, 0.75, 0.57], deckA: [0.72, 0.5, 1.1, 0.00013], deckB: [0.8, 0.6, 0.9, 0.00004],
    fog: { base: [0.63, 0.585, 0.51], sun: [0.92, 0.82, 0.66], density: 0.0026, falloff: 1 / 90, exp: 4, near: 14 },
    ground: [0.20, 0.15, 0.095], tree: [0.24, 0.185, 0.12], env: 1.05, exposure: 1.0, lamps: 0, drift: 1.3, breathe: 0.14, gunEnv: 0.6 },
  golden: { ...DAY,
    light: { az: 112, el: 17, color: [1.0, 0.62, 0.32], power: 4.6, soft: [0.0016, 0.012] }, sky: { az: 112, el: 11 }, atmo: [13, 0, 0.9], skyGain: 1.15, tint: [1.05, 0.96, 0.86],
    lit: [1.6, 1.04, 0.66], shade: [0.36, 0.31, 0.34], glow: [1.8, 1.0, 0.45], patch: 0.4, disc: 16, cirrus: [1.25, 0.86, 0.6], deckA: [0.36, 0.25, 1.0, 0.00017], deckB: [0.66, 0.45, 0.6, 0.000035],
    fog: { base: [0.56, 0.45, 0.38], sun: [1.6, 0.92, 0.45], density: 0.0021, falloff: 1 / 110, exp: 6, near: 12 },
    ground: [0.22, 0.14, 0.075], tree: [0.18, 0.115, 0.07], env: 0.85, exposure: 0.92, lamps: 0.1, drift: 0.5, breathe: 0, gunEnv: 0.8 },
  dusk: { ...DAY,
    light: { az: 60, el: 32, color: [0.60, 0.66, 1.0], power: 0.2, soft: [0.012, 0.09] }, sky: { az: 104, el: -4.6 }, atmo: [10, 0, 0.008], skyGain: 9, tint: [0.78, 0.86, 1.15],
    lit: [0.11, 0.082, 0.098], shade: [0.022, 0.026, 0.044], glow: [0.2, 0.075, 0.03], patch: 0.5, cirrus: [0.12, 0.085, 0.11], deckA: [0.3, 0.2, 1.0, 0.00017], deckB: [0.66, 0.5, 0.5, 0.00004],
    fog: { base: [0.062, 0.066, 0.098], sun: [0.26, 0.12, 0.065], density: 0.0016, falloff: 1 / 130, exp: 6, near: 15 },
    ground: [0.022, 0.019, 0.019], tree: [0.018, 0.016, 0.018], env: 1.5, exposure: 0.66, lamps: 0.85, drift: 0.4, breathe: 0 },
  night: { ...DAY,
    light: { az: 148, el: 44, color: [0.56, 0.70, 1.0], power: 0.1, soft: [0.0018, 0.012] }, sky: { az: 148, el: 30 }, atmo: [3, 0, 0.35], skyGain: 0.010,
    lit: [0.030, 0.038, 0.052], shade: [0.0032, 0.0042, 0.0068], glow: [0.040, 0.050, 0.068], patch: 0.3, cirrus: [0.013, 0.017, 0.025], deckA: [0.22, 0.2, 1.0, 0.0002], deckB: [0.42, 0.5, 0.4, 0.00004], stars: 0.75, moon: 0.7,
    fog: { base: [0.0080, 0.0098, 0.0140], sun: [0.016, 0.021, 0.030], density: 0.0014, falloff: 1 / 110, exp: 6, near: 10 },
    ground: [0.0040, 0.0038, 0.0038], tree: [0.0026, 0.0026, 0.0030], env: 1.85, exposure: 2.2, lamps: 1, drift: 0.3, breathe: 0 },
};

// ------------------------------------------------------------------ skyline
const X = [-50, 49], Z = [-57, 52]; // outer edge of the town walls
/** boxes of the next streets, a water tower without any sign on it, palms, then dunes to the horizon: one mesh, one material, no shadows of its own beyond the first row */
export function createSkyline(ctx) {
  const R = rng(4242), P = [], N = [], C = [], W = [], I = [], col = new THREE.Color(), TONES = ['#c8ad83', '#bb9762', '#cfbd98', '#b8937a', '#ab8b66', '#d2c6ae'].map((c) => new THREE.Color(c));
  const quad = (a, b, c, d, n, t, w = [0, 0, 0, 0]) => { const o = P.length / 3; for (const [i, q] of [a, b, c, d].entries()) { P.push(...q); N.push(...n); C.push(t.r, t.g, t.b); W.push(...(w[i]?.length ? w[i] : [0, 0])); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const box = (x, z, w, d, y0, y1, yaw, t, win = 1) => { const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, y, v) => [x + u * c + v * s, y, z - u * s + v * c], a = w / 2, b = d / 2, V = (y) => y / y1 * Math.max(1, Math.floor(y1 / 3.1)) * 3.1; // whole rows of windows up to the roof
    for (const [u0, v0, u1, v1, nx, nz, L] of [[-a, b, a, b, 0, 1, w], [a, b, a, -b, 1, 0, d], [a, -b, -a, -b, 0, -1, w], [-a, -b, -a, b, -1, 0, d]]) quad(at(u0, y0, v0), at(u1, y0, v1), at(u1, y1, v1), at(u0, y1, v0), [nx * c + nz * s, 0, -nx * s + nz * c], t, win ? [[0.001, V(y0)], [L, V(y0)], [L, V(y1)], [0.001, V(y1)]] : undefined); quad(at(-a, y1, b), at(a, y1, b), at(a, y1, -b), at(-a, y1, -b), [0, 1, 0], t); };
  const geo = (g, x, y, z, c, s = 1) => { const p = g.attributes.position, n = g.attributes.normal, o = P.length / 3; col.set(c); for (let i = 0; i < p.count; i++) { P.push(p.getX(i) * s + x, p.getY(i) * s + y, p.getZ(i) * s + z); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(col.r, col.g, col.b); W.push(0, 0); } for (const i of g.index.array) I.push(o + i); };
  const roofStuff = (x, z, w, d, y) => { const t = R(); if (t < 0.4) geo(lathe([[0, 0], [0, 0.6], [1.2, 0.6], [1.4, 0.2], [1.4, 0]], 10), x + (R() - 0.5) * w * 0.6, y + 0.3, z + (R() - 0.5) * d * 0.6, R() < 0.5 ? '#3a3a3a' : '#9a968a'); if (R() < 0.5) box(x + (R() - 0.5) * w * 0.4, z + (R() - 0.5) * d * 0.4, 2.6, 2.6, y, y + 2.3, 0, TONES[R() * 6 | 0]); if (R() < 0.4) { const X0 = x + (R() - 0.5) * w * 0.7, Z0 = z + (R() - 0.5) * d * 0.7; const a = R() * 3, t = col.set('#4a453d').clone(); box(X0, Z0, 0.06, 0.06, y, y + 2.9, 0, t, 0); box(X0, Z0, 1.7, 0.04, y + 2.9, y + 2.94, a, t, 0); /* a comb of rods on top of the mast: it must read as an aerial from every side */ [1.1, 0.86, 0.7, 0.56, 0.44].forEach((l, i) => { const u = -0.78 + i * 0.38; box(X0 + u * Math.cos(a), Z0 - u * Math.sin(a), 0.03, l, y + 2.94, y + 2.97, a, t, 0); }); } };
  const palm = (x, z, h) => { box(x, z, 0.36, 0.36, 0, h, R() * 3, col.set('#6e5c48').clone(), 0); for (let i = 0; i < 13; i++) { const a = i * 2.4, el = 1.1 - i * 0.12, L = 2.5 + R() * 0.7, c = Math.cos(a), s = Math.sin(a), t = col.set(i % 3 ? '#566038' : '#6c7045').clone(); let u = 0, y = h, e = el; for (let k = 0; k < 4; k++) { const u1 = u + Math.cos(e) * L / 4, y1 = y + Math.sin(e) * L / 4, w0 = [0.1, 0.5, 0.46, 0.3][k], w1 = [0.5, 0.46, 0.3, 0][k], q = (r, yy, w, dn) => [x + c * r - s * w, yy - dn, z + s * r + c * w]; quad(q(u, y, 0, 0), q(u1, y1, 0, 0), q(u1, y1, w1, w1 * 0.5), q(u, y, w0, w0 * 0.5), [s * 0.4, 0.9, c * 0.4], t); quad(q(u1, y1, 0, 0), q(u, y, 0, 0), q(u, y, -w0, w0 * 0.5), q(u1, y1, -w1, w1 * 0.5), [-s * 0.4, 0.9, -c * 0.4], t); u = u1; y = y1; e -= 0.5; } } };
  // the next rows of houses, denser and taller near the walls
  for (let ring = 0; ring < 5; ring++) { const off = [9, 24, 44, 74, 118][ring], step = [11, 14, 19, 26, 38][ring], x0 = X[0] - off, x1 = X[1] + off, z0 = Z[0] - off, z1 = Z[1] + off;
    const put = (x, z) => { if (R() < [0.12, 0.2, 0.25, 0.32, 0.45][ring]) { if (R() < 0.6) palm(x, z, 7 + R() * 5); return; } const w = step * (0.6 + R() * 0.3), d = 9 + R() * 6, h = 5.5 + R() * 5 + (R() < 0.2 ? 3.5 : 0) + ring * 0.6, X0 = x + (R() - 0.5) * 3, Z0 = z + (R() - 0.5) * 3, t = TONES[R() * 6 | 0]; box(X0, Z0, w, d, -4, h, (R() - 0.5) * 0.12, t); roofStuff(X0, Z0, w, d, h); };
    for (let x = x0; x <= x1; x += step) { put(x, z0); put(x, z1); } for (let z = z0 + step; z < z1; z += step) { put(x0, z); put(x1, z); } }
  for (const [x, z, h] of [[-60, -30, 11], [-57, 14, 10], [56, -8, 11.5], [58, 24, 10], [-14, 60, 10.5], [16, -66, 11.5], [38, -68, 10], [-34, -66, 11], [10, 62, 9.5]]) palm(x, z, h);
  // plain water tower: square shaft, gallery, tank house
  { const t = TONES[2], x = 13, z = -96; box(x, z, 5.2, 5.2, -2, 21, 0.1, t); box(x, z, 6.4, 6.4, 21, 21.7, 0.1, TONES[0], 0); box(x, z, 4.4, 4.4, 21.7, 26, 0.1, t); box(x, z, 5, 5, 26, 26.4, 0.1, TONES[0], 0); }
  { const x = -84, z = 34; for (const a of [-1, 1]) for (const b of [-1, 1]) box(x + a * 1.7, z + b * 1.7, 0.3, 0.3, -2, 13, 0, TONES[4], 0); geo(lathe([[0, 0], [0, 2.8], [3.6, 2.8], [4.8, 0.3], [4.8, 0]], 18), x, 13, z, '#8f8a7c'); }
  // sand all round, then dunes; heights from a few sines, denser rings near the town
  { const S = 96, RR = [70, 110, 170, 250, 340, 460, 620, 850, 1150, 1500, 1900, 2400], H = (r, a) => { const x = Math.cos(a) * r, z = Math.sin(a) * r, k = Math.min(1, Math.max(0, (r - 190) / 500)); return -1.2 + k * (14 * noise1(x * 0.006 + z * 0.0022, 3) + 26 * Math.max(0, noise1(x * 0.0021 - z * 0.0031 + 40, 5)) + 38 * Math.max(0, noise1(a * 2.3 + 9, 7)) * Math.min(1, r / 1500) + 10 * k); }, o = P.length / 3, n = new THREE.Vector3(), c = new THREE.Color('#c6a676');
    for (const r of RR) for (let i = 0; i <= S; i++) { const a = i / S * Math.PI * 2, e = 12, dr = (H(r + e, a) - H(r - e, a)) / (2 * e), dt = (H(r, a + e / r) - H(r, a - e / r)) / (2 * e); n.set(-dr * Math.cos(a) + dt * Math.sin(a), 1, -dr * Math.sin(a) - dt * Math.cos(a)).normalize(); P.push(Math.cos(a) * r, H(r, a), Math.sin(a) * r); N.push(n.x, n.y, n.z); C.push(c.r, c.g, c.b); W.push(0, 0); }
    for (let k = 0; k < RR.length - 1; k++) for (let i = 0; i < S; i++) { const a = o + k * (S + 1) + i, b = a + S + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I);
  const lit = { value: 0 }, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  m.onBeforeCompile = (s) => { s.uniforms.uLit = lit; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSk; varying vec3 vSp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSk = uv; vSp = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vSk; varying vec3 vSp; uniform float uLit; float skW; float skH;
      float skR( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float skN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( skR( i ), skR( i + vec2( 1, 0 ) ), f.x ), mix( skR( i + vec2( 0, 1 ) ), skR( i + 1.0 ), f.x ), f.y ); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vec2( vSp.x + vSp.z, vSp.y ); diffuseColor.rgb *= 0.78 + 0.26 * skN( q * 0.35 ) + 0.18 * skN( q * 1.9 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.27, 0.19, 0.12 ), smoothstep( 0.62, 0.8, skN( q * 0.55 + 9.0 ) ) * step( 0.0005, vSk.x ) * 0.45 );
        skW = 0.0; if ( vSk.x > 0.0005 ) { vec2 c = vec2( vSk.x / 2.7, vSk.y / 3.1 ), i = floor( c ), f = fract( c ) - vec2( 0.5, 0.52 ); skH = skR( i + floor( vSp.xz * 0.05 ) ); vec2 a = fwidth( c ), d = smoothstep( a, -a, abs( f ) - vec2( 0.17, 0.2 ) ); skW = d.x * d.y * step( 0.42, skH ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.05, 0.045, 0.04 ), skW * 0.9 ); } }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3( 1.0, 0.56, 0.22 ) * skW * step( 0.86, skH ) * uLit * 0.55;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= 0.6; reflectedLight.indirectSpecular *= 0.3;'); };
  const mesh = new THREE.Mesh(g, m); mesh.name = 'bz:skyline'; mesh.receiveShadow = false; mesh.castShadow = false; mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; ctx.scene.add(mesh); mesh.userData.lit = lit; return mesh;
}
export const FLOODS = [[-33.5, 4.6, -46], [29, 6.4, -41]];
const c3 = () => ({ value: new THREE.Color() });
export const desertSky = {
  presets: PRESETS,
  horizon(ctx) { const mesh = createSkyline(ctx); return { mesh, u: { uFire: { value: 0 }, uWind: { value: 0 }, uSmokeLit: c3(), uSmokeDark: c3(), uKeySide: { value: new THREE.Vector3() } }, level: 0, gain: 0, trigger() {}, update() {} }; },
  // two of the three existing lamps light the sites after dark, the third the big room of the upper tunnels
  floods: FLOODS, lamp: [-38.5, 3.2, -4],
  onTime(name, preset, env) { if (env.horizon?.mesh) env.horizon.mesh.userData.lit.value = preset.lamps; },
};
