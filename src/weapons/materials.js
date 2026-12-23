/**
 * Firearm surfaces. One procedural "gun surface" shader drives every opaque body material; the differences are uniforms, so the
 * whole gun costs four programs: solid, solid + anisotropy, solid + camo, organic (wood, bakelite, ivory).
 * Patterns live in GUN SPACE (rest pose), so grain, camo and grime flow across parts and stay glued to them when they move.
 *   vWear (attribute 'wear')  1 on bevels        uWear  0..1 how used the gun is
 *   uVol    64^3 tiling noise: R broad fbm, G finer fbm, B smooth blobs, A speckle (all roughly uniform in 0..1)
 *   uMarks  sparse handling marks, 160 mm tile: R scratches, G fingerprints, B smears and runs
 *   uDetail tiling micro surface: RG normal, B height
 */
import * as THREE from 'three';
import { FINISHES } from '../data/attachments.js';

/* ---------- shared textures, generated once ---------- */
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** squash to an approximately uniform 0..1 distribution, so a threshold in the shader is a coverage fraction */
function uniformise(a) { let m = 0, s = 0; const n = a.length; for (let i = 0; i < n; i++) m += a[i]; m /= n; for (let i = 0; i < n; i++) s += (a[i] - m) ** 2; s = Math.sqrt(s / n) || 1; for (let i = 0; i < n; i++) a[i] = 1 / (1 + Math.exp(-1.7 * (a[i] - m) / s)); return a; }
function volume(N = 64) {
  const lattice = (f, seed) => { const r = rng(seed), d = new Float32Array(f * f * f); for (let i = 0; i < d.length; i++) d[i] = r(); return d; };
  const add = (out, f, amp, seed) => {
    const L = lattice(f, seed), i0 = new Int32Array(N), i1 = new Int32Array(N), w = new Float32Array(N);
    for (let i = 0; i < N; i++) { const u = i / N * f, k = Math.floor(u), t = u - k; i0[i] = k; i1[i] = (k + 1) % f; w[i] = t * t * (3 - 2 * t); }
    for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) {
      const a = (i0[z] * f + i0[y]) * f, b = (i0[z] * f + i1[y]) * f, c = (i1[z] * f + i0[y]) * f, d = (i1[z] * f + i1[y]) * f, wy = w[y], wz = w[z];
      for (let x = 0; x < N; x++, o++) { const p = i0[x], q = i1[x], t = w[x], A = L[a + p] + (L[a + q] - L[a + p]) * t, B = L[b + p] + (L[b + q] - L[b + p]) * t, C = L[c + p] + (L[c + q] - L[c + p]) * t, D = L[d + p] + (L[d + q] - L[d + p]) * t, E = A + (B - A) * wy; out[o] += amp * (E + (C + (D - C) * wy - E) * wz); }
    }
  };
  const ch = [[[4, 1], [8, 0.55], [16, 0.32], [32, 0.2]], [[8, 1], [16, 0.7], [32, 0.45]], [[4, 1], [8, 0.35]], [[32, 1]]].map((oct, c) => { const a = new Float32Array(N ** 3); oct.forEach(([f, amp], i) => add(a, f, amp, 101 + c * 17 + i * 5)); return uniformise(a); });
  const d = new Uint8Array(N ** 3 * 4); for (let i = 0; i < N ** 3; i++) for (let c = 0; c < 4; c++) d[i * 4 + c] = ch[c][i] * 255;
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const S = 512;
function noise2(seed) { const r = rng(seed), a = new Float32Array(S * S); for (let i = 0; i < a.length; i++) a[i] = r() - 0.5; return a; }
/** wrapped box blur, two passes per axis (close to a gaussian), then normalised to unit deviation */
function blur(a, rx, ry = rx) {
  const pass = (src, R, sx, sy) => { if (R < 1) return src; const o = new Float32Array(S * S), k = 1 / (2 * R + 1); for (let j = 0; j < S; j++) { let s = 0; for (let i = -R; i <= R; i++) s += src[j * sy + ((i + S) % S) * sx]; for (let i = 0; i < S; i++) { o[j * sy + i * sx] = s * k; s += src[j * sy + ((i + R + 1) % S) * sx] - src[j * sy + ((i - R + S) % S) * sx]; } } return o; };
  for (let n = 0; n < 2; n++) { a = pass(a, rx, 1, S); a = pass(a, ry, S, 1); }
  let s = 0; for (const v of a) s += v * v; s = Math.sqrt(s / a.length) || 1; for (let i = 0; i < a.length; i++) a[i] /= s; return a;
}
function microTexture(height, slope) {
  const d = new Uint8Array(S * S * 4), u = uniformise(Float32Array.from(height));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, dx = height[y * S + (x + 1) % S] - height[y * S + (x + S - 1) % S], dy = height[((y + 1) % S) * S + x] - height[((y + S - 1) % S) * S + x], nx = -dx * slope, ny = -dy * slope, l = Math.hypot(nx, ny, 1);
    d[i * 4] = 127.5 + nx / l * 127.5; d[i * 4 + 1] = 127.5 + ny / l * 127.5; d[i * 4 + 2] = u[i] * 255; d[i * 4 + 3] = 255;
  }
  return tile(new THREE.DataTexture(d, S, S, THREE.RGBAFormat));
}
const tile = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; };
const mix2 = (a, ka, b, kb) => { const o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] * ka + b[i] * kb; return o; };
const MICRO = {
  /** bead-blasted metal: fine isotropic peening */
  grain: () => microTexture(mix2(blur(noise2(1), 2), 0.95, blur(noise2(2), 5), 0.28), 0.35),
  /** spark-eroded mould texture: flat-topped islands with soft valleys */
  mould: () => { const a = blur(noise2(3), 4), f = blur(noise2(4), 1), o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(a[i] * 1.7) + f[i] * 0.12; return microTexture(o, 0.8); },
  /** ground / drawn steel: long lines along U */
  brush: () => { const a = blur(noise2(5), 60, 0), b = blur(noise2(6), 24, 1), c = blur(noise2(7), 9, 0), o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] * 0.75 + b[i] * 0.3 + Math.max(c[i] - 1.1, 0) * 0.7; return microTexture(o, 0.26); },
  /** plain weave, 32 threads per tile */
  weave: () => { const f = blur(noise2(8), 1), o = new Float32Array(S * S), P = S / 32; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const cx = Math.floor(x / P), cy = Math.floor(y / P), u = (x / P - cx - 0.5) * 2, v = (y / P - cy - 0.5) * 2, warp = (cx + cy) & 1, across = warp ? u : v, along = warp ? v : u; o[y * S + x] = Math.sqrt(Math.max(0, 1 - across * across * 0.95)) * (1 - along * along * 0.55) * 2.2 + f[y * S + x] * 0.12 + Math.sin((along * 2.2 + across * 1.6) * 5) * 0.1; } return microTexture(o, 0.7); },
};
function marksTexture(N = 1024) {
  const r = rng(77), layer = (draw) => { const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, N, N); x.lineCap = 'round'; draw(x); return x.getImageData(0, 0, N, N).data; };
  const wrap = (x, px, py, fn, R = 125) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (px + ox < -R || px + ox > N + R || py + oy < -R || py + oy > N + R) continue; x.save(); x.translate(px + ox, py + oy); fn(x); x.restore(); } };
  const scratches = layer((x) => {
    for (let i = 0; i < 150; i++) { const a = (r() < 0.7 ? (r() - 0.5) * 0.7 : r() * 6.28), l = 8 + r() ** 3 * 230, bow = (r() - 0.5) * l * 0.12, al = 0.15 + r() * 0.75, w = 0.5 + r() ** 4 * 1.8; wrap(x, r() * N, r() * N, (c) => { c.rotate(a); const g = c.createLinearGradient(-l / 2, 0, l / 2, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.25, `rgba(255,255,255,${al})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.strokeStyle = g; c.lineWidth = w; c.beginPath(); c.moveTo(-l / 2, 0); c.quadraticCurveTo(0, bow, l / 2, 0); c.stroke(); }); }
    for (let i = 0; i < 90; i++) wrap(x, r() * N, r() * N, (c) => { c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; c.beginPath(); c.ellipse(0, 0, 0.6 + r() * 2.2, 0.5 + r(), r() * 3, 0, 7); c.fill(); }, 4); // dings
  });
  const prints = layer((x) => {
    for (let i = 0; i < 11; i++) { const a = r() * 6.28, sx = 34 + r() * 10, sy = sx * 1.35, al = 0.35 + r() * 0.5, cut = r() * 0.5, ph = r() * 9; wrap(x, r() * N, r() * N, (c) => { c.rotate(a); c.beginPath(); c.ellipse(0, 0, sx, sy, 0, 0, 7); c.clip(); c.lineWidth = 1.7; for (let k = 1; k < 32; k++) { c.strokeStyle = `rgba(255,255,255,${al * (0.55 + 0.45 * Math.sin(k * 1.9 + ph)) * (k > 24 ? 0.4 : 1)})`; c.beginPath(); c.ellipse(Math.sin(k * 0.5 + ph) * 2, 14 + k * cut, k * 2.6, k * 3.6, 0.15 * Math.sin(k * 0.3), 0, 7); c.stroke(); } }, 62); }
  });
  const smears = layer((x) => {
    for (let i = 0; i < 34; i++) { // feathered by stacking strokes: a canvas blur filter costs half a second on the CPU path
      const a = (r() - 0.5) * 1.2, l = 40 + r() * 130, w = 10 + r() * 34, al = 0.12 + r() * 0.35;
      wrap(x, r() * N, r() * N, (c) => { c.rotate(a); c.strokeStyle = `rgba(255,255,255,${al / 6})`; for (let k = 1; k <= 7; k++) { c.lineWidth = w * k / 7 + 3; c.beginPath(); c.moveTo(-l / 2, 0); c.lineTo(l / 2, 0); c.stroke(); } });
    }
  });
  const d = new Uint8Array(N * N * 4); for (let i = 0; i < N * N * 4; i += 4) { d[i] = scratches[i]; d[i + 1] = prints[i]; d[i + 2] = smears[i]; d[i + 3] = 255; }
  return tile(new THREE.DataTexture(d, N, N, THREE.RGBAFormat));
}
const cache = {};
const shared = (k) => (cache[k] ??= k === 'vol' ? volume() : k === 'marks' ? marksTexture() : MICRO[k]());

/* ---------- shader ---------- */
const VERT_PARS = /* glsl */`
attribute float wear; uniform mat4 uGun; varying float vWear; varying vec3 vGun; varying vec3 vGunN;
#include <common>`;
const VERT = /* glsl */`
#include <begin_vertex>
vWear = wear; vGun = ( uGun * vec4( position, 1.0 ) ).xyz; vGunN = mat3( uGun ) * normal;`;
const FRAG_PARS = /* glsl */`
#include <common>
precision highp sampler3D;
uniform sampler3D uVol; uniform sampler2D uMarks, uDetail;
uniform float uWear, uHeat; uniform vec3 uBare, uUnder;
uniform vec4 uSurf;  // detail scale 1/m, normal strength, roughness variation, colour variation
uniform vec4 uCoat;  // bare roughness, bare metalness, scratch strength, edge strength
uniform vec4 uFilm;  // dust, fingerprints, temper tint, layered paint (0/1)
varying float vWear; varying vec3 vGun; varying vec3 vGunN;
mat3 gunFrame( vec3 N, vec2 uv ) {
  vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 a = dFdx( uv ), b = dFdy( uv );
  vec3 u = cross( q1, N ), v = cross( N, q0 ), T = u * a.x + v * b.x, B = u * a.y + v * b.y; float d = max( dot( T, T ), dot( B, B ) );
  return mat3( T * ( d == 0.0 ? 0.0 : inversesqrt( d ) ), B * ( d == 0.0 ? 0.0 : inversesqrt( d ) ), N );
}
float band( float x, float t, float s ) { return smoothstep( t - s, t + s, x ); }
#ifdef GUN_CAMO
  uniform int uCamo;
  /** paint colour in rgb, coverage in a */
  vec4 camoPaint( vec3 p, vec3 n, vec3 base, vec4 v2, float px ) {
    float aa = clamp( px * 9.0, 0.006, 0.25 ), ragged = ( v2.g - 0.5 ) * 0.10 + ( v2.a - 0.5 ) * 0.03;
    if ( uCamo == 2 ) {                                                            // woodland-desert transitional, seven tones
      vec3 q = p * vec3( 5.2, 7.4, 3.6 );
      vec4 a = texture( uVol, q ), b = texture( uVol, q.yxz * 1.45 + vec3( 0.31, 0.62, 0.17 ) ), c = texture( uVol, q * 2.1 + vec3( 0.7, 0.1, 0.45 ) );
      vec3 tan_ = vec3( 0.352, 0.275, 0.165 ), green = vec3( 0.112, 0.122, 0.066 ), olive = vec3( 0.190, 0.182, 0.092 ), brown = vec3( 0.115, 0.068, 0.036 ), dark = vec3( 0.041, 0.028, 0.019 ), pale = vec3( 0.480, 0.405, 0.275 );
      vec3 k = mix( tan_, olive, smoothstep( 0.35, 0.75, a.b ) );
      k = mix( k, green, band( b.b + ragged, 0.66, aa ) );
      k = mix( k, mix( tan_, brown, 0.55 ), band( c.b + ragged, 0.74, aa ) );
      k = mix( k, brown, band( a.r * 0.6 + c.b * 0.4 + ragged, 0.70, aa ) );
      k = mix( k, dark, band( c.r * 0.55 + b.b * 0.45 + ragged, 0.735, aa ) );
      k = mix( k, pale, band( c.g * 0.5 + ( 1.0 - b.b ) * 0.5 + ragged, 0.80, aa ) );
      return vec4( k, 1.0 );
    }
    if ( uCamo == 1 ) {                                                            // rattle can: soft passes, then a laundry-net stencil
      vec4 a = texture( uVol, p * vec3( 4.0, 4.5, 3.0 ) ), b = texture( uVol, p.zxy * 5.5 + 0.4 );
      float mist = ( v2.a - 0.5 ) * 0.34 + ( v2.g - 0.5 ) * 0.12, s = sin( ( p.z * 0.85 + p.y * 0.75 ) * 62.0 + ( a.b - 0.5 ) * 7.0 );
      vec3 k = base * ( 0.93 + 0.14 * b.g );
      k = mix( k, vec3( 0.122, 0.118, 0.066 ), 0.86 * smoothstep( 0.25, 0.85, s * 0.7 + b.b * 0.5 + mist ) );
      k = mix( k, vec3( 0.135, 0.082, 0.045 ), 0.80 * smoothstep( 0.30, 0.80, - s * 0.75 + ( a.r - 0.5 ) * 1.1 + mist ) );
      vec3 w = abs( n ); vec2 h = ( w.y > max( w.x, w.z ) ? p.zx : w.z > w.x ? p.xy : p.zy ) + ( vec2( a.g, b.g ) - 0.5 ) * 0.004; h /= 0.0085;
      vec2 r = vec2( 1.0, 1.732 ), u = mod( h, r ) - r * 0.5, v = mod( h - r * 0.5, r ) - r * 0.5, g = abs( dot( u, u ) < dot( v, v ) ? u : v );
      float net = 0.5 - max( g.x, dot( g, vec2( 0.5, 0.866 ) ) ), line = 1.0 - smoothstep( 0.05, 0.13 + px * 120.0, net );
      k = mix( k, base * 1.18, line * 0.75 * smoothstep( 0.30, 0.55, a.b + ( v2.g - 0.5 ) * 0.2 ) );
      return vec4( k, 1.0 );
    }
    vec4 a = texture( uVol, p * vec3( 6.0, 5.0, 3.2 ) ), b = texture( uVol, p * vec3( 34.0, 42.0, 3.4 ) );  // lime wash: brushed on, coming off
    float lay = b.g * 0.55 + b.r * 0.45, thin = a.r * 0.5 + v2.r * 0.22 + lay * 0.28;
    vec3 k = base * ( 0.80 + 0.26 * lay ) * mix( vec3( 1.0 ), vec3( 0.86, 0.83, 0.74 ), smoothstep( 0.5, 0.95, a.g ) * 0.7 );
    return vec4( k, smoothstep( 0.05 + uWear * 0.33, 0.19 + uWear * 0.40, thin + ( v2.a - 0.5 ) * 0.10 ) * 0.97 );
  }
#endif
#ifdef GUN_ORGANIC
  uniform int uKind; uniform vec3 uTone;
  vec3 organic( vec3 p, vec3 base, vec4 v1, vec4 v2, float px, inout float ro, inout float relief ) {
    if ( uKind <= 1 ) {                                                            // timber, sawn lengthwise: rings about an axis under the gun
      vec3 q = p + vec3( 0.0, 0.004, 0.0 ); if ( uKind == 1 ) q.y *= 0.55;
      vec4 w = texture( uVol, q * vec3( 5.0, 5.0, 1.6 ) + 0.2 ), f = texture( uVol, vec3( p.xy * 62.0, p.z * 3.1 ) ), h = texture( uVol, vec3( p.yx * 150.0, p.z * 9.0 ) );
      float ply = 0.0, glue = 0.0, side = 0.0;
      if ( uKind == 1 ) { float l = p.x / 0.00145 + 0.5, k = floor( l ); side = mod( k, 2.0 ); float e = abs( fract( l ) - 0.5 ); glue = smoothstep( 0.40, 0.49, e ) * ( 1.0 - smoothstep( 0.0004, 0.0018, px ) ); ply = fract( sin( k * 12.99 ) * 43758.5 ); q += vec3( ply * 0.06, ply * 0.04, ply * 0.3 ); }
      float rad = length( q.xy - vec2( 0.019, -0.105 ) ) + ( w.b - 0.5 ) * 0.020 + ( w.r - 0.5 ) * 0.006 + q.z * 0.035, ring = rad / ( uKind == 1 ? 0.0036 : 0.0026 ), t = fract( ring ), late = smoothstep( 0.35, 0.93, t ) * ( 1.0 - smoothstep( 0.93, 1.0, t ) );
      late = mix( late, 0.42, smoothstep( 0.0012, 0.004, px ) );
      float tone = 0.62 + 0.55 * w.g * f.r + 0.35 * ( f.g - 0.5 ), pores = smoothstep( 0.80, 0.97, h.g * 0.6 + f.a * 0.4 ) * ( 1.0 - smoothstep( 0.0002, 0.0009, px ) );
      vec3 k = mix( base * 1.55, uTone, clamp( late * ( uKind == 1 ? 0.46 : 0.42 ) + 0.12 + ( 0.5 - f.r ) * 0.55 + ( 0.5 - f.g ) * 0.22 + ( w.b - 0.5 ) * 0.60, 0.0, 1.0 ) ) * ( tone + 0.15 );
      if ( uKind == 1 ) k *= mix( 0.80 + 0.35 * ply, 1.18, side * 0.5 ) * ( 1.0 - glue * 0.55 );
      k *= 1.0 - pores * 0.55; k *= 1.0 + ( sin( p.z * 260.0 + w.r * 14.0 ) * 0.07 ) * smoothstep( 0.45, 0.8, w.b ); // a little fiddleback
      ro += pores * 0.25 + ( f.r - 0.5 ) * 0.10; relief = pores; return k;
    }
    if ( uKind == 2 ) {                                                            // filled phenolic: flakes folded by the press flow
      vec4 a = texture( uVol, p * 7.0 ), b = texture( uVol, p * vec3( 13.0, 13.0, 8.0 ) + ( a.rgb - 0.5 ) * 0.9 ), c = texture( uVol, p.yzx * 30.0 + ( b.rgb - 0.5 ) * 0.7 );
      float s = 0.5 + 0.5 * sin( ( b.b + c.r * 0.30 ) * 11.0 );
      vec3 k = mix( base, uTone, s * s * 0.42 ); k = mix( k, base * 0.45, smoothstep( 0.50, 0.95, b.r * 0.6 + c.g * 0.4 ) * 0.7 ); k = mix( k, uTone * 1.35, smoothstep( 0.72, 0.95, c.g * 0.7 + v2.a * 0.3 ) * 0.35 ); k *= 0.85 + 0.3 * a.b;
      ro += ( c.r - 0.5 ) * 0.06; return k;
    }
    vec4 a = texture( uVol, p * vec3( 9.0, 6.0, 6.0 ) ), g = texture( uVol, vec3( p.x * 90.0, p.y * 6.0, p.z * 90.0 ) );  // ivory: lengthwise grain, amber age in the lines
    float grain = sin( ( p.z + p.x * 0.6 ) * 2600.0 + a.b * 16.0 ) * 0.5 + 0.5; grain = mix( grain, 0.5, smoothstep( 0.0002, 0.0007, px ) );
    vec3 k = mix( base, uTone, 0.08 + 0.16 * grain * a.r + 0.34 * smoothstep( 0.45, 1.0, a.r * 0.7 + g.r * 0.3 ) ); ro += ( a.g - 0.5 ) * 0.12; return k;
  }
#endif`;
const FRAG_SURFACE = /* glsl */`
#include <metalnessmap_fragment>
float gPx = length( fwidth( vGun ) ), gW = clamp( vWear, 0.0, 1.0 ), gRelief = 0.0;
vec3 gN = normalize( vGunN );
vec4 gA = texture( uVol, vGun * 8.3 ), gB = texture( uVol, vGun.yzx * 41.0 + 0.37 ), gD = texture2D( uDetail, vUv * uSurf.x ), gM = texture2D( uMarks, vUv * 6.25 );
float gUse = 1.0 - pow( 1.0 - uWear, 2.4 ), gTh = mix( 1.08, 0.2, pow( uWear, 1.05 ) );  // 0.35: a cared-for rifle, metal shows on about a tenth of the edges, in clusters; 1.0: nearly all of them
float gE = gA.r * 0.62 + gB.r * 0.16 + gB.g * 0.22 + ( gD.b - 0.5 ) * 0.22 - ( 1.0 - gW ) * 0.6; // a fractional wear attribute means less coverage, not a paler patch
float gEdge = gW * band( gE, gTh + 0.05, 0.05 ) * uCoat.w, gRub = gW * smoothstep( gTh - 0.38, gTh + 0.05, gE );
float gScr = gM.r * smoothstep( 0.62 - 0.5 * uWear, 1.0 - 0.4 * uWear, gA.g ) * smoothstep( 0.02, 0.5, uWear ) * uCoat.z;
float gFlat = band( gA.r * 0.55 + gB.g * 0.30 + gB.a * 0.15, 1.26 - 0.40 * uWear, 0.05 ) * uCoat.z * step( 0.5, uWear );
float gBare = clamp( max( gEdge, max( gScr, gFlat * 0.8 ) ), 0.0, 1.0 );
#ifdef GUN_ORGANIC
  diffuseColor.rgb = organic( vGun, diffuseColor.rgb, gA, gB, gPx, roughnessFactor, gRelief );
  diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 0.45, 0.55 * gUse * smoothstep( 0.45, 0.95, gA.g * 0.5 + gB.r * 0.5 ) );   // hand grime soaked in
#elif defined( GUN_CAMO )
  vec4 gPaint = camoPaint( vGun, gN, diffuseColor.rgb, gB, gPx );
  gPaint.a *= 1.0 - clamp( max( gRub * smoothstep( 0.0, 0.25, uWear ), gScr * 1.6 ), 0.0, 1.0 );
  diffuseColor.rgb = mix( uUnder, gPaint.rgb, gPaint.a ); roughnessFactor = mix( 0.52, roughnessFactor, gPaint.a );
#else
  diffuseColor.rgb = mix( diffuseColor.rgb, uUnder, uFilm.w * gRub * 0.8 );
#endif
diffuseColor.rgb *= 1.0 + ( gA.g - 0.5 ) * uSurf.w + ( gB.g - 0.5 ) * uSurf.w * 0.6 + ( gD.b - 0.5 ) * uSurf.w;
roughnessFactor += ( gD.b - 0.5 ) * uSurf.z + ( gA.r - 0.5 ) * 0.10 - gRub * 0.10;
#ifndef GUN_ORGANIC
  if ( uFilm.z > 0.0 ) {                                                           // straw to blue temper colours, soft patches biased to the front of the part
    float h = clamp( gA.b * 0.8 + gB.r * 0.25 - 0.15, 0.0, 1.0 );
    vec3 temper = h < 0.5 ? mix( vec3( 1.0 ), vec3( 1.02, 0.80, 0.50 ), h * 2.0 ) : mix( vec3( 1.02, 0.80, 0.50 ), vec3( 0.55, 0.52, 0.78 ), h * 2.0 - 1.0 );
    diffuseColor.rgb *= mix( vec3( 1.0 ), temper, uFilm.z );
  }
#endif
diffuseColor.rgb = mix( diffuseColor.rgb, uBare * ( 0.82 + 0.36 * gD.b ), gBare );
roughnessFactor = mix( roughnessFactor, uCoat.x, gBare ); metalnessFactor = mix( metalnessFactor, uCoat.y, gBare );
float gOil = ( gM.g * 0.75 + gM.b * 0.6 ) * uFilm.y * smoothstep( 0.25, 0.7, gA.g ); // skin oil: glossier on matt coats, duller on polish
roughnessFactor = mix( roughnessFactor, 0.36, gOil );
float gSoot = smoothstep( 0.50, 0.95, gA.r * 0.6 + gB.g * 0.4 ) * ( 1.0 - gW ) * uFilm.x * ( 0.25 + gUse );
float gDust = smoothstep( 0.40, 1.15, gA.r * 0.28 + gB.r * 0.22 + gB.g * 0.25 + gN.y * 0.26 + ( gB.a - 0.5 ) * 0.42 ) * ( 1.0 - gW * 0.85 ) * uFilm.x * uWear * 0.40;
diffuseColor.rgb *= 1.0 - gSoot * 0.35; roughnessFactor += gSoot * 0.10;
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.175, 0.150, 0.118 ), gDust ); roughnessFactor = clamp( mix( roughnessFactor, 0.95, gDust ), 0.05, 1.0 ); metalnessFactor *= 1.0 - gDust;`;
const FRAG_NORMAL = /* glsl */`
#include <normal_fragment_maps>
vec2 gT = ( gD.xy * 2.0 - 1.0 ) * uSurf.y * ( 1.0 - 0.7 * gBare );
normal = normalize( gunFrame( normal, vUv ) * vec3( gT, 1.0 ) );`;
const FRAG_EMISSIVE = /* glsl */`
#include <emissivemap_fragment>
if ( uHeat > 0.0 ) {
  float g = smoothstep( 0.62, 1.0, uHeat ) * ( 1.0 - smoothstep( 0.012, 0.022, length( vGun.xy ) ) ) * smoothstep( -0.06, -0.16, vGun.z ) * ( 0.75 + 0.5 * gA.b );
  totalEmissiveRadiance += vec3( 0.055, 0.0035, 0.0003 ) * g * g;
}`;
function patch(shader) {
  Object.assign(shader.uniforms, this.userData.u);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <begin_vertex>', VERT);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAG_PARS).replace('#include <metalnessmap_fragment>', FRAG_SURFACE).replace('#include <normal_fragment_maps>', FRAG_NORMAL).replace('#include <emissivemap_fragment>', FRAG_EMISSIVE);
}

/* ---------- gun-space transform per mesh ---------- */
const rest = new WeakMap(), IDENT = new THREE.Matrix4();
function restMatrix(object) {
  const m = new THREE.Matrix4(); let o = object;
  for (; o && !o.name.startsWith('gun:'); o = o.parent) { o.updateMatrix(); m.premultiply(o.matrix); }
  const r = o ? m : IDENT; rest.set(object, r); return r; // loose brass and mags have no gun above them: local space
}
/** Three uploads material uniforms only when the material changes; two parts in a row with one material need the matrix pushed by hand. */
function bindGun(renderer, scene, camera, geometry, object) {
  const m = rest.get(object) ?? restMatrix(object), u = this.userData.u.uGun; if (u.value === m) return; u.value = m;
  const p = renderer.properties.get(this).currentProgram, gl = renderer.getContext(); if (p?.program && gl.getParameter(gl.CURRENT_PROGRAM) === p.program) p.getUniforms().setValue(gl, 'uGun', m);
}

/* ---------- the library ---------- */
const lin = (c) => new THREE.Color(c), v4 = (a) => new THREE.Vector4(...a);
const ALU = '#a2a4a6', STEEL = '#96938e';
/**
 * c colour, m metalness, r roughness, ior | tex detail map, d [scale 1/m, normal, roughness var, colour var]
 * bare [colour, roughness, metalness, scratches, edge] | film [dust, prints, temper] | under: coat seen round chipped paint
 */
const B = {
  anod:   { m: 0.42, r: 0.43, ior: 1.75, tex: 'grain', d: [92, 0.26, 0.16, 0.07], bare: [ALU, 0.38, 1, 0.7, 0.85], film: [0.40, 0.7, 0] },
  paint:  { m: 0.0, r: 0.64, ior: 1.5, tex: 'grain', d: [76, 0.26, 0.12, 0.06], bare: [ALU, 0.38, 1, 0.8, 0.9], film: [0.7, 0.35, 0], under: '#333231' },
  poly:   { m: 0, r: 0.70, ior: 1.46, tex: 'mould', d: [84, 0.32, 0.12, 0.06], film: [0.70, 0.45, 0] },
};
const DEF = {
  polymer:     { ...B.poly, c: '#2d2c2b', bare: ['#4a4948', 0.46, 0, 0.5, 0.6] },
  polymerFine: { ...B.poly, c: '#302f2e', r: 0.56, d: [130, 0.18, 0.10, 0.05], bare: ['#4d4c4a', 0.42, 0, 0.5, 0.6] },
  steel:       { c: '#434344', m: 0.62, r: 0.47, ior: 1.6, tex: 'grain', d: [96, 0.36, 0.18, 0.12], bare: [STEEL, 0.34, 1, 0.75, 0.9], film: [0.40, 0.7, 0] }, // manganese phosphate, oiled
  blued:       { c: '#494c55', m: 0.94, r: 0.28, tex: 'brush', d: [44, 0.20, 0.10, 0.12], bare: ['#aaa6a0', 0.26, 1, 0.75, 1], film: [0.35, 0.7, 0.35] },
  stainless:   { c: '#aeaca8', m: 1, r: 0.32, tex: 'brush', d: [40, 0.30, 0.14, 0.07], bare: ['#c9c7c3', 0.22, 1, 0.35, 0.7], film: [0.35, 0.7, 0], aniso: 0.45 },
  bolt:        { c: '#908d88', m: 1, r: 0.31, tex: 'brush', d: [42, 0.32, 0.16, 0.11], bare: ['#c4c1bc', 0.2, 1, 0.45, 0.8], film: [0.8, 0.5, 0.26], aniso: 0.5 },
  chrome:      { c: '#cbccce', m: 1, r: 0.10, tex: 'brush', d: [30, 0.04, 0.04, 0.03], bare: ['#b9a98c', 0.3, 1, 0.12, 0.3], film: [0.25, 0.7, 0] },
  alu:         { ...B.anod, c: '#29292b' },
  rubber:      { c: '#282726', m: 0, r: 0.86, ior: 1.45, tex: 'mould', d: [70, 0.30, 0.10, 0.12], bare: ['#3b3a38', 0.7, 0, 0.3, 0.8], film: [1.0, 0.35, 0] },
  fabric:      { c: '#4d4a3a', m: 0, r: 0.96, ior: 1.35, tex: 'weave', d: [70, 0.75, 0.10, 0.5], bare: ['#77725c', 0.95, 0, 0, 0.7], film: [0.8, 0, 0] },
  brass:       { c: '#c29a4e', m: 1, r: 0.25, tex: 'brush', d: [60, 0.10, 0.10, 0.08], bare: ['#dcb868', 0.2, 1, 0.5, 0.5], film: [0.45, 1, 0.12] },
  copper:      { c: '#b8734a', m: 1, r: 0.29, tex: 'brush', d: [60, 0.10, 0.10, 0.10], bare: ['#d08d62', 0.22, 1, 0.5, 0.5], film: [0.45, 0.9, 0.2] },
  steelCase:   { c: '#6d7060', m: 0.55, r: 0.42, ior: 1.55, tex: 'grain', d: [60, 0.18, 0.16, 0.22], bare: ['#8d8a82', 0.34, 1, 0.6, 0.8], film: [0.4, 0.8, 0] },
  lead:        { c: '#77787b', m: 0.75, r: 0.56, tex: 'grain', d: [40, 0.40, 0.22, 0.25], bare: ['#9a9b9e', 0.36, 1, 0.9, 1], film: [0.5, 0.4, 0] },
  hull:        { c: '#8d1f1b', m: 0, r: 0.42, ior: 1.5, tex: 'brush', d: [30, 0.22, 0.12, 0.10], bare: ['#b04a40', 0.4, 0, 0.5, 0.5], film: [0.4, 0.5, 0] },
  paintWhite:  { c: '#c2beb0', m: 0, r: 0.55, tex: 'grain', d: [50, 0.15, 0.10, 0.08], bare: ['#8a877e', 0.5, 0.3, 0.5, 0.6], film: [0.5, 0.3, 0] },
  paintRed:    { c: '#a8231c', m: 0, r: 0.52, tex: 'grain', d: [50, 0.15, 0.10, 0.08], bare: ['#5b1a15', 0.5, 0.2, 0.5, 0.6], film: [0.5, 0.3, 0] },
  tritium:     { c: '#9dffb0', m: 0, r: 0.35, tex: 'grain', d: [50, 0, 0, 0], bare: ['#9dffb0', 0.4, 0, 0, 0], film: [0, 0, 0], three: { emissive: '#39ff6a', emissiveIntensity: 1.5 } },
  fiber:       { c: '#ff4a2a', m: 0, r: 0.25, tex: 'grain', d: [50, 0, 0, 0], bare: ['#ff4a2a', 0.3, 0, 0, 0], film: [0, 0, 0], three: { emissive: '#ff3010', emissiveIntensity: 1.2 } },
  bore:        { c: '#0b0a0a', m: 0.2, r: 0.9, tex: 'grain', d: [50, 0.1, 0.1, 0.2], bare: ['#0b0a0a', 0.8, 0.2, 0, 0], film: [0, 0, 0] },
  wood:        { kind: 0, c: '#5e3a22', tone: '#29160c', r: 0.46, tex: 'brush', d: [18, 0.14, 0.06, 0.08], bare: ['#8d6238', 0.62, 0, 0.35, 0.55], film: [0.5, 0.4, 0], coat: [0.30, 0.34] },
  woodDark:    { kind: 0, c: '#46271a', tone: '#1c0e09', r: 0.42, tex: 'brush', d: [18, 0.12, 0.06, 0.08], bare: ['#6b4428', 0.6, 0, 0.35, 0.5], film: [0.45, 0.4, 0], coat: [0.35, 0.30] },
  laminate:    { kind: 1, c: '#6d3d20', tone: '#36190d', r: 0.40, tex: 'brush', d: [18, 0.10, 0.06, 0.08], bare: ['#a87545', 0.62, 0, 0.45, 0.65], film: [0.5, 0.4, 0], coat: [0.55, 0.24] },
  ivory:       { kind: 3, c: '#d9cfb6', tone: '#a97f45', r: 0.36, tex: 'grain', d: [30, 0.04, 0.05, 0.04], bare: ['#e4dcc6', 0.3, 0, 0.2, 0.4], film: [0.35, 0.4, 0], coat: [0.35, 0.22] },
  bakelite:    { kind: 2, c: '#5f2b14', tone: '#96501f', r: 0.36, tex: 'mould', d: [60, 0.07, 0.06, 0.05], bare: ['#a0602f', 0.5, 0, 0.45, 0.6], film: [0.4, 0.6, 0], coat: [0.45, 0.22] },
};
const CAMO = { spray: 1, multi: 2, wash: 3 };
function gunMaterial(name, D, wear) {
  const organic = D.kind != null, camo = D.camo != null, variant = organic ? 'organic' : camo ? 'camo' : D.aniso ? 'aniso' : 'solid';
  const m = new THREE.MeshPhysicalMaterial({ color: D.c, metalness: D.m ?? 0, roughness: D.r, ior: D.ior ?? 1.5, ...D.three }); m.name = name;
  if (D.aniso) { m.anisotropy = D.aniso; m.anisotropyRotation = Math.PI / 2; } // lines run along U, the highlight smears across them
  if (D.coat) { m.clearcoat = D.coat[0]; m.clearcoatRoughness = D.coat[1]; }
  const [bc, br, bm, scr, edge] = D.bare;
  const u = { uVol: { value: shared('vol') }, uMarks: { value: shared('marks') }, uDetail: { value: shared(D.tex) }, uGun: { value: IDENT }, uWear: { value: wear }, uHeat: { value: 0 }, uBare: { value: lin(bc) }, uUnder: { value: lin(D.under ?? D.c) }, uSurf: { value: v4(D.d) }, uCoat: { value: v4([br, bm, scr, edge]) }, uFilm: { value: v4([...D.film, D.under && !camo ? 1 : 0]) } };
  m.defines.USE_UV = '';
  if (organic) { m.defines.GUN_ORGANIC = ''; u.uKind = { value: D.kind }; u.uTone = { value: lin(D.tone) }; }
  if (camo) { m.defines.GUN_CAMO = ''; u.uCamo = { value: D.camo }; }
  // non-enumerable: Material.clone() round-trips userData through JSON, which must not see textures
  Object.defineProperty(m.userData, 'u', { value: u }); m.onBeforeCompile = patch; m.onBeforeRender = bindGun; m.customProgramCacheKey = () => `gun-${variant}`;
  m.clone = () => { const c = gunMaterial(name, D, wear); c.color.copy(m.color); c.metalness = m.metalness; c.roughness = m.roughness; return c; }; // Material.copy would drop the shader
  return m;
}
/** A black finish hex is what the eye reads in daylight, not the albedo: lift very dark coats a little so form survives in overcast light. Metal leans cool, moulded plastic warm. */
function lift(hex, floor = 0.026, warm = 0) { const c = lin(hex), l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; if (l < floor) { c.multiplyScalar(floor / Math.max(l, 0.002)); c.r *= 1 + warm * 0.08; c.b *= 1 - warm * 0.10; } return c; }

export function createMaterials({ finish = 'black', wear = 0.35 } = {}) {
  wear = Math.min(1, Math.max(0, +wear || 0));
  const F = FINISHES[finish] ?? FINISHES.black, camo = CAMO[F.camo], M = {};
  for (const [k, D] of Object.entries(DEF)) M[k] = gunMaterial(k, D, wear);
  const receiver = finish === 'black' ? { ...B.anod, c: lift(F.receiver) } : finish === 'classic' ? { ...DEF.blued, c: '#43454b', r: 0.36 } : { ...B.paint, c: lift(F.receiver), camo };
  const furniture = F.furniture === 'wood' ? DEF.laminate : camo ? { ...B.paint, c: F.furniture, camo, bare: ['#474645', 0.45, 0, 0.7, 0.9] } : { ...B.poly, c: lift(F.furniture, 0.017, 0.6), bare: [lift(F.furniture, 0.017, 0.6).lerp(lin('#ffffff'), 0.07), 0.46, 0, 0.5, 0.6] };
  M.receiver = gunMaterial('receiver', receiver, wear); M.furniture = gunMaterial('furniture', furniture, wear);
  M.glass = new THREE.MeshPhysicalMaterial({ color: '#223', metalness: 0, roughness: 0.02, transparent: true, opacity: 0.25 }); M.glass.name = 'glass';
  return M;
}
/** heat 0..1. Only steel close to the bore axis ahead of the chamber glows, dull red as it nears 1. */
export function setBarrelHeat(M, heat) { if (!M) return; const h = Math.min(1, Math.max(0, heat || 0)); for (const k of ['steel', 'blued', 'stainless']) { const u = M[k]?.userData.u; if (u) u.uHeat.value = h; } }
