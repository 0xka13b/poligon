// Seven lit materials for the whole town. Vertex data: color = tint of the finish, aux = (p, q, sway, ao); p and q mean something else per material, see VARIANTS.
import * as THREE from 'three';
import { makeTextureSet, getMacroNoise } from '../../world/textures.js';
import { SURF } from '../../world/textures-surfaces.js';
import { BAKES } from './look-bakes.js';

import { FLOODS } from './sky.js';
/** what the walls of a site throw back from its flood lamp: without it everything turned away from the one lamp is black */
export const FILL = `uniform float uBzLamp;\nvec3 bFill( vec3 p ) { vec3 a = p - vec3( ${FLOODS[0].map((v) => v.toFixed(2))} ), b = p - vec3( ${FLOODS[1].map((v) => v.toFixed(2))} ); return vec3( 0.062, 0.046, 0.030 ) * uBzLamp * uBzLamp * ( exp( - dot( a, a ) / 170.0 ) + exp( - dot( b, b ) / 170.0 ) ); }\n`;
const VDECL = /* glsl */`
attribute vec4 aux; varying vec3 vBP, vBN; varying vec2 vBU; varying vec4 vBA; uniform float uBzTime;`;
const FDECL = /* glsl */`
varying vec3 vBP, vBN; varying vec2 vBU; varying vec4 vBA; uniform sampler2D tBzMac, tBzMap; uniform vec4 uBzMap; uniform vec3 uBzSun; uniform float uBzTime;
vec3 bC, bG, bWN; vec2 bT; float bR, bM, bAO, bVis, bHg, bWall, bRoof;
float bS( float a, float b, float x ) { return smoothstep( a, b, x ); }
float bH( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
vec2 bSl( vec2 t ) { t = t * 2.0 - 1.0; return t / sqrt( max( 0.05, 1.0 - dot( t, t ) ) ); }
vec4 bMac( vec2 q ) { return texture2D( tBzMac, q ); }
const mat2 bRot = mat2( 0.788, 0.616, -0.616, 0.788 );
` + FILL;
/** two differently turned copies of a tile cross-faded by noise: no repeat shows even along a 40 m wall */
const untile = (n) => `vec4 ${n}c, ${n}o; vec2 ${n}t; { vec2 u1 = vBU / ${n}Size, u2 = bRot * vBU / ${n}Size * 0.83 + 0.37; float k = bS( 0.42, 0.58, bMac( vBU * 0.21 + 0.6 ).a );
  ${n}c = mix( texture2D( ${n}C, u1 ), texture2D( ${n}C, u2 ), k ); ${n}o = mix( texture2D( ${n}O, u1 ), texture2D( ${n}O, u2 ), k ); ${n}t = mix( bSl( texture2D( ${n}N, u1 ).xy ), bSl( texture2D( ${n}N, u2 ).xy ) * bRot, k ); }`;
const plain = (n) => `vec2 ${n}u = vBU / ${n}Size; vec4 ${n}c = texture2D( ${n}C, ${n}u ), ${n}o = texture2D( ${n}O, ${n}u ); vec2 ${n}t = bSl( texture2D( ${n}N, ${n}u ).xy );`;

const VARIANTS = {
  // p = how much render has fallen off (0 none .. 1 most), q = 1: no finish coat at all, bare mudbrick
  wall: { sets: { pl: 'plaster', mb: 'mudbrick' }, dirt: 1, body: `${untile('pl')}${plain('mb')}
    vec4 n1 = bMac( vBU * 0.13 + 0.2 ), n2 = bMac( vBU * vec2( 0.62, 0.7 ) ), n3 = bMac( vBU * 2.9 );
    float f = n1.r * 0.50 + n2.g * 0.41 + n3.r * 0.09 + 0.09 * bS( 1.5, 0.0, bHg ) - 0.03, thr = mix( 0.82, 0.46, vBA.x );
    if ( vBA.x < 0.01 ) thr = 2.0;
    float skin = bS( thr - 0.075, thr - 0.068, f + ( n3.a - 0.5 ) * 0.03 ), gone = max( bS( thr - 0.004, thr + 0.004, f + ( plo.a - 0.5 ) * 0.03 ), vBA.y );
    float near = 1.0 - bS( 0.004, 0.02, fwidth( f ) );
    vec3 coat = plc.rgb / 0.2159 * vColor.rgb; coat *= 1.0 + ( n2.r - 0.5 ) * 0.34 + ( n1.g - 0.5 ) * 0.22;
    // an old repair: greyer, smoother mix trowelled over a hole
    float fix = bS( 0.655, 0.665, n1.b * 0.55 + n1.a * 0.45 + ( n2.b - 0.5 ) * 0.05 ) * step( 0.02, vBA.x ); coat = mix( coat, plc.rgb / 0.2159 * vec3( 0.40, 0.335, 0.26 ), fix * 0.62 );
    vec3 under = plc.rgb / 0.2159 * vec3( 0.36, 0.265, 0.17 ) * ( 0.85 + 0.4 * n3.r ); coat = mix( coat, under, skin * 0.8 );
    coat = mix( coat, coat * 1.22, bS( thr - 0.03, thr - 0.006, f ) * ( 1.0 - gone ) * 0.6 );
    vec3 br = mix( mbc.rgb, vec3( dot( mbc.rgb, vec3( 0.33 ) ) ) * vec3( 1.14, 1.0, 0.80 ), 0.4 ) * ( 1.2 + 0.5 * n2.r ); br *= mix( 1.0, 0.74, ( 1.0 - bS( thr, thr + 0.035, f ) ) * ( 1.0 - vBA.y ) );
    bC = mix( coat, br, gone ); { vec2 fw = fwidth( vBU ); mbt *= 1.0 - 0.85 * bS( 0.006, 0.035, max( fw.x, fw.y ) ); } bT = mix( plt, mbt, gone ); bR = mix( 0.93, 0.98, gone ); bAO = mix( plo.r, mbo.r * 0.9, gone );
    bH1 = ( - gone * 0.016 - skin * 0.0022 * ( 1.0 - gone ) + fix * 0.003 ) * near * ( 1.0 - vBA.y );` },
  // p = extra erosion
  block: { sets: { bl: 'block' }, dirt: 1, body: `${plain('bl')}
    vec2 P = blu * vec2( 4.0, 6.0 ); float row = floor( P.y ); P.x += mod( row, 2.0 ) > 0.5 ? 0.5 : 0.0; vec2 id = vec2( floor( P.x ), row ); float h1 = bH( id + 3.7 ), h2 = bH( id + 91.3 );
    vec4 n1 = bMac( vBU * 0.12 + 0.4 ), n2 = bMac( vBU * 0.9 );
    bC = blc.rgb / vec3( 0.386, 0.319, 0.232 ) * vColor.rgb * mix( vec3( 1.0 ), mix( vec3( 0.74, 0.72, 0.72 ), vec3( 1.18, 1.14, 1.06 ), h1 ), 0.25 + 0.75 * blo.a ); bC *= mix( vec3( 1.0 ), vec3( 1.07, 0.96, 0.82 ), step( 0.78, h2 ) );
    bC *= 1.0 + ( n1.r - 0.5 ) * 0.5 + ( n2.g - 0.5 ) * 0.3; float lime = bS( 0.6, 0.78, n1.g * 0.6 + n2.b * 0.4 ); bC = mix( bC, vColor.rgb * 1.5, lime * 0.3 );
    bT = blt * 1.1; bR = 0.9; bAO = blo.r;` },
  // floors. p = sand cover bias -1 (swept stone) .. 0 (natural) .. 1 (only sand)
  floor: { sets: { co: 'cobble', sa: 'sand' }, dirt: 0, body: `${plain('co')}${untile('sa')}
    vec4 n1 = bMac( vBP.xz * 0.043 + 0.1 ), n2 = bMac( vBP.xz * 0.21 ), n3 = bMac( vBP.xz * 1.3 );
    float cover = ( n1.r - 0.5 ) * 1.5 + ( n2.g - 0.5 ) * 0.9 + ( n3.b - 0.5 ) * 0.35 + 0.62 + 0.75 * bS( 1.5, 0.0, bWall + ( n2.a - 0.5 ) * 1.2 ) + vBA.x * 1.6; cover -= bRoof * 0.12;
    float sk = bS( -0.13, 0.13, cover - coo.a * 0.95 + ( n3.r - 0.5 ) * 0.3 ), film = clamp( cover * 0.5 + 0.42, 0.12, 0.85 );
    vec2 cid = floor( cou * vec2( 11.0, 15.0 ) ); vec3 st = coc.rgb * ( 0.92 + ( n2.r - 0.5 ) * 0.5 ) * mix( 0.88, 1.12, bH( cid ) ); st = mix( st, vec3( 0.42, 0.315, 0.2 ), film * ( 0.45 + 0.4 * ( 1.0 - coo.a ) ) );
    vec3 sd = sac.rgb * vec3( 1.0, 0.985, 0.96 ) * ( 1.0 + ( n1.g - 0.5 ) * 0.5 + ( n2.b - 0.5 ) * 0.3 ); sd = mix( sd, sd * vec3( 0.74, 0.7, 0.66 ), bS( 0.5, 0.72, n1.b * 0.6 + n2.r * 0.4 ) );
    bC = mix( st, sd, sk ) * vColor.rgb; bT = mix( cot, sat_, sk ); bR = mix( mix( coo.g, 0.95, film * 0.8 ), 0.96, sk ); bAO = mix( coo.r, sao.r, sk );`.replace('sat_', 'sat') },
  // p = paint cover 0..1 (0 = bare grey wood)
  wood: { sets: { wd: 'wood' }, dirt: 0.8, body: `${plain('wd').replace('vBU / wdSize', 'vBU * vec2( 1.7, 2.6 ) / wdSize')}
    vec4 n1 = bMac( vBU * vec2( 0.23, 0.9 ) ), n2 = bMac( vBU * vec2( 0.9, 5.0 ) );
    float fl = wdc.a * 0.42 + n2.r * 0.3 + n1.g * 0.28 + 0.1 * bS( 0.7, 0.0, bHg ) * ( n1.b - 0.2 ), pa = vBA.x > 0.01 ? bS( 0.012, -0.012, fl - mix( 0.3, 0.66, vBA.x ) ) : 0.0;
    vec3 base = wdc.rgb / vec3( 0.255, 0.195, 0.13 ), gr = base * vec3( 0.235, 0.205, 0.165 ) * ( 0.8 + 0.5 * n1.r );
    vec3 bare = vBA.x > 0.01 ? gr : base * vColor.rgb * ( 0.86 + 0.34 * n1.r ); vec3 pt = vColor.rgb * ( 0.84 + 0.22 * wdc.a + 0.3 * ( n1.r - 0.3 ) ); pt = mix( pt, vec3( dot( pt, vec3( 0.33 ) ) ) * 1.15 + 0.03, bS( 0.45, 0.8, n1.a ) * 0.45 );
    bC = mix( bare, pt, pa ); bT = wdt * mix( 1.0, 0.7, pa ); bR = mix( 0.92, 0.74, pa ); bAO = wdo.r; bH1 = pa * 0.0006;` },
  // p = rust 0..1, q = 1: bare zinc instead of paint
  metal: { sets: { me: 'metal' }, dirt: 0.7, body: `${plain('me')}
    vec4 n1 = bMac( vBU * 0.5 + 0.3 ), n2 = bMac( vBU * 2.7 ); float ru = bS( mix( 0.86, 0.36, vBA.x ) , mix( 0.86, 0.36, vBA.x ) + 0.07, n1.r * 0.55 + n2.g * 0.45 );
    vec3 rust = mix( vec3( 0.085, 0.04, 0.022 ), vec3( 0.27, 0.125, 0.055 ), clamp( n2.r * 1.3 - 0.15, 0.0, 1.0 ) );
    vec3 pt = mec.rgb * mix( vec3( 1.0 ), vColor.rgb / 0.2159, mec.a ); pt = mix( pt, pt * 1.25 + 0.03, bS( 0.45, 0.75, n1.g ) * 0.4 );
    float zn = vBA.y * ( 1.0 - ru ); pt = mix( pt, vColor.rgb * ( 0.8 + 0.4 * n1.g ) * ( 0.9 + 0.2 * n2.b ), vBA.y );
    bC = mix( pt, rust, ru ); bT = met * ( 1.0 - 0.5 * vBA.y ); bR = mix( mix( meo.g, 0.5 + 0.25 * n1.g, vBA.y ), 0.94, ru ); bM = mix( meo.b, 0.75, zn ) * ( 1.0 - ru ); bAO = meo.r;` },
  // p = stripe width in metres along U (0 = plain), q = tone of the second stripe
  cloth: { sets: { cl: 'cloth' }, dirt: 0.45, body: `${plain('cl')}
    vec4 n1 = bMac( vBU * 0.35 ), n2 = bMac( vBU * 1.6 ); vec3 tint = vColor.rgb; if ( vBA.x > 0.0 ) { float s = abs( fract( vBU.x / vBA.x * 0.5 ) - 0.5 ) * 2.0, w = fwidth( vBU.x / vBA.x ); tint = mix( tint, vec3( 0.58, 0.51, 0.39 ) * vBA.y, bS( 0.5 - w, 0.5 + w, s ) ); }
    bC = clc.rgb / 0.2159 * tint; float fade = bS( 0.3, 0.75, n1.r ); bC = mix( bC, vec3( dot( bC, vec3( 0.33 ) ) ) * vec3( 1.14, 1.05, 0.9 ), 0.18 + 0.3 * fade ); bC *= 0.84 + 0.4 * n1.g; bC = mix( bC, vec3( 0.36, 0.27, 0.17 ), bS( 0.52, 0.8, n2.g * 0.5 + n1.b * 0.5 ) * 0.4 );
    bT = clt; bR = 0.94; bAO = clo.r;` },
};
const SETS = {
  plaster: () => makeTextureSet(BAKES.plaster.src, { ...BAKES.plaster, name: 'bz.plaster' }), mudbrick: () => makeTextureSet(BAKES.mudbrick.src, { ...BAKES.mudbrick, name: 'bz.mudbrick' }), block: () => makeTextureSet(BAKES.block.src, { ...BAKES.block, name: 'bz.block' }),
  cobble: () => makeTextureSet(BAKES.cobble.src, { ...BAKES.cobble, name: 'bz.cobble' }), sand: () => makeTextureSet(BAKES.sand.src, { ...BAKES.sand, name: 'bz.sand' }), wood: () => makeTextureSet(BAKES.wood.src, { ...BAKES.wood, name: 'bz.wood' }),
  metal: () => makeTextureSet(SURF.metalPainted, { size: [1.4, 1.4], res: [1024, 1024], name: 'bz.metal' }), cloth: () => makeTextureSet(SURF.canvas, { size: [0.64, 0.64], res: [512, 512], p: [104, 0, 0, 0], name: 'bz.cloth' }),
};
const HEAD = /* glsl */`
{ bWN = normalize( vBN ) * ( gl_FrontFacing ? 1.0 : -1.0 ); bG = bWN; bT = vec2( 0.0 ); bR = 0.9; bM = 0.0; bAO = 1.0; float bH1 = 0.0;
  vec4 tm = texture2D( tBzMap, ( vBP.xz + bG.xz * 0.35 - uBzMap.xy ) * uBzMap.zw ); bHg = vBP.y - tm.r; bWall = tm.a; bRoof = tm.b < 50.0 && vBP.y < tm.b + 0.32 - 0.1 * step( 0.5, bG.y ) ? 1.0 : 0.0; bVis = tm.b < 50.0 ? mix( 1.0, tm.g, bRoof ) : mix( tm.g, 1.0, clamp( bHg / 8.0, 0.0, 1.0 ) );
  float up = bG.y, side = 1.0 - bS( 0.35, 0.8, abs( up ) );`;
const TAIL = (dirt) => /* glsl */`
  { vec2 q = mix( vBP.xz, vec2( vBP.x + vBP.z, vBP.y ), side ); vec4 a = bMac( q * 0.045 + 0.13 ), b = bMac( q * 0.31 ), e = bMac( q * 1.7 );
    bC *= 1.0 + 0.30 * ( ( a.r - 0.5 ) * 1.2 + ( b.g - 0.5 ) * 0.6 ); bC *= mix( vec3( 1.0 ), vec3( 1.05, 0.99, 0.9 ), clamp( ( a.g - 0.5 ) * 3.0, -1.0, 1.0 ) * 0.5 );
    ${dirt ? `float n = ( b.r - 0.5 ) * 1.0 + ( e.g - 0.5 ) * 0.8, low = clamp( 1.0 - bHg / 0.62 + n, 0.0, 1.0 ) * step( -0.6, bHg ), mid = clamp( 1.0 - bHg / 1.7 + n * 1.1, 0.0, 1.0 );
    bC *= mix( vec3( 1.0 ), vec3( 0.70, 0.63, 0.55 ), clamp( low * low * 0.8 + mid * 0.28, 0.0, 1.0 ) * ${dirt.toFixed(2)} );
    float sandy = bS( 0.16, 0.0, bHg + ( e.r - 0.5 ) * 0.16 ) * 0.6; bC = mix( bC, vec3( 0.40, 0.30, 0.19 ) * ( 0.7 + 0.5 * e.b ), sandy * ${dirt.toFixed(2)} );
    float st = bMac( vec2( q.x * 0.9 + ( b.r - 0.5 ) * 0.012, q.y * 0.02 ) ).b, s2 = bMac( vec2( q.x * 0.33 + 0.4, q.y * 0.035 ) ).b; st = bS( 0.44, 0.86, st ) * bS( 0.4, 0.74, s2 + ( b.a - 0.5 ) * 0.5 ) * side; bC *= 1.0 - vec3( 0.26, 0.31, 0.36 ) * st * ${dirt.toFixed(2)};
    float du = bS( 0.6, 0.95, up ) * bS( 0.3, 0.62, b.r * 0.6 + e.b * 0.4 ) * 0.72; bC = mix( bC, vec3( 0.43, 0.33, 0.215 ) * ( 0.8 + 0.4 * e.g ), du * ${dirt.toFixed(2)} ); bR = mix( bR, 0.95, max( du, low * 0.5 ) ); bM *= 1.0 - max( du, sandy );` : ''}
    // soft contact shade in the last hand's breadth above the ground
    bAO *= mix( 1.0, 0.72 + 0.28 * bS( 0.0, 0.3, bHg ), side ) * vBA.w; }
  vec3 dx = dFdx( vBP ), dy = dFdy( vBP ); vec2 sx = dFdx( vBU ), sy = dFdy( vBU ); vec3 c1 = cross( dy, bWN ), c0 = cross( bWN, dx ), Tg = c1 * sx.x + c0 * sy.x, Bt = c1 * sx.y + c0 * sy.y; float fd = gl_FrontFacing ? 1.0 : -1.0; float mx = max( dot( Tg, Tg ), dot( Bt, Bt ) ), inv = mx > 0.0 ? inversesqrt( mx ) * fd : 0.0;
  bG = bWN + ( Tg * bT.x + Bt * bT.y ) * inv;
  if ( bH1 != 0.0 || dFdx( bH1 ) != 0.0 || dFdy( bH1 ) != 0.0 ) { float dt = dot( dx, c1 ); vec3 g = ( dFdx( bH1 ) * c1 + dFdy( bH1 ) * c0 ) * sign( dt ) / max( abs( dt ), 1e-7 ); float gl = length( g ); bG -= g / max( gl, 1e-4 ) * min( gl, 1.6 ); }
  bG = normalize( bG ); diffuseColor.rgb = max( bC, vec3( 0.0 ) ); }`;
/** light that the town itself takes away or throws back; wants bVis, bAO */
const LIGHT = /* glsl */`#include <lights_fragment_end>
{ float vis = bVis; vec3 bounce = mix( uBzSun, vec3( dot( uBzSun, vec3( 0.33 ) ) ), 0.55 ) * vec3( 0.35, 0.31, 0.25 ) * ( vis * ( 1.0 - vis ) * 1.9 + 0.10 * vis ) * ( 0.75 - 0.35 * bWN.y );
  reflectedLight.indirectDiffuse *= vis + 0.015; reflectedLight.indirectDiffuse += bounce * diffuseColor.rgb * RECIPROCAL_PI + bFill( vBP ) * ( 0.8 - 0.2 * bWN.y ) * diffuseColor.rgb; reflectedLight.indirectDiffuse *= bAO; reflectedLight.indirectSpecular *= bAO * ( vis * vis * 0.9 + 0.02 ); }`;
function hook(m, key, U, decl, body, dirt, extra = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VDECL)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n if ( aux.z > 0.0 ) { float ph = position.x * 0.9 + position.z * 1.1; transformed += vec3( sin( uBzTime * 1.7 + ph ), 0.55 * sin( uBzTime * 2.3 + ph * 1.7 ), cos( uBzTime * 1.3 + ph * 1.3 ) ) * aux.z * ( 0.6 + 0.4 * sin( uBzTime * 0.37 + ph * 0.1 ) ); }`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vBP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vBN = mat3( modelMatrix ) * objectNormal; vBU = uv; vBA = aux;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FDECL + decl).replace('#include <map_fragment>', HEAD + body + TAIL(dirt)).replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( bR, 0.05, 1.0 );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bM;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( bG, 0.0 ) ).xyz );').replace('#include <lights_fragment_end>', LIGHT);
    extra.patch?.(s);
  };
  m.customProgramCacheKey = () => 'bz-' + key; return m;
}
export function createMaterials(town, atlas) {
  const cache = new Map(), sets = {}, set = (n) => (sets[n] ??= SETS[n]()), base = () => ({ ...town.uniforms, tBzMac: { value: getMacroNoise() } });
  const make = {
    print: () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.93, metalness: 0 }); return hook(m, 'print', { ...base(), tAtlas: { value: atlas.tex } }, 'uniform sampler2D tAtlas;', 'vec4 ac = texture2D( tAtlas, vBU ); diffuseColor.a = ac.a; bC = ac.rgb * vColor.rgb; bR = 0.94;', 0.5); },
    decal: () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.93, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); return hook(m, 'decal', { ...base(), tAtlas: { value: atlas.tex } }, 'uniform sampler2D tAtlas;', 'vec4 ac = texture2D( tAtlas, vBU ); diffuseColor.a = ac.a * vBA.x; bC = ac.rgb * vColor.rgb; bR = 0.93;', 0); },
    // sand lying over the street: the edge dissolves grain by grain. p = cover at the vertex
    drift: () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), s = set('sand'); return hook(m, 'drift', { ...base(), saC: { value: s.map }, saN: { value: s.normalMap }, saO: { value: s.ormMap } }, `uniform sampler2D saC, saN, saO; const vec2 saSize = vec2( 2.6, 2.6 );`, `${untile('sa')} vec4 n3 = bMac( vBP.xz * 0.9 ), n4 = bMac( vBP.xz * 4.1 ); float c = vBA.x + ( n3.r - 0.5 ) * 0.7 + ( n4.g - 0.5 ) * 0.4; diffuseColor.a = bS( 0.36, 0.56, c ); if ( diffuseColor.a < 0.01 ) discard; bC = sac.rgb * vColor.rgb * ( 0.9 + 0.3 * n3.g ); bT = sat; bR = 0.96;`, 0); },
    // glass, bulbs. color = bulb colour when lit; p = 1 lamp, 0 = plain dark glass
    glow: () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25 }); return hook(m, 'glow', base(), '', 'bC = mix( vColor.rgb, vec3( 0.55, 0.5, 0.42 ), vBA.x ); { float on = step( 0.01, vBA.x ); bR = mix( 0.55, 0.22, on ); bM = 1.0 - on; } /* window glass over a dark room: no diffuse, or the sky turns it grey */', 0, { patch: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vBA.x * uBzLamp * 5.0;'); } }); },
    // light pools on the wall under a lamp; costs no light source
    halo: () => { const m = new THREE.ShaderMaterial({ uniforms: { ...town.uniforms, tAtlas: { value: atlas.tex } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'attribute vec3 color; varying vec2 vU; varying vec3 vC; void main(){ vU = uv; vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'uniform sampler2D tAtlas; uniform float uBzLamp; varying vec2 vU; varying vec3 vC; void main(){ float a = texture2D( tAtlas, vU ).a; gl_FragColor = vec4( vC * a * sqrt( a ) * uBzLamp * 0.15, 1.0 );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }); return m; },
  };
  return (name) => {
    if (cache.has(name)) return cache.get(name); let m;
    if (make[name]) m = make[name](); else {
      const v = VARIANTS[name]; if (!v) throw new Error(`[bazaar kit] unknown material "${name}"`); const U = base(); let decl = 'uniform sampler2D ' + Object.keys(v.sets).flatMap((k) => [k + 'C', k + 'N', k + 'O']).join(', ') + ';\n';
      for (const k in v.sets) { const s = set(v.sets[k]); U[k + 'C'] = { value: s.map }; U[k + 'N'] = { value: s.normalMap }; U[k + 'O'] = { value: s.ormMap }; decl += `const vec2 ${k}Size = vec2( ${s.size.map((x) => x.toFixed(4)).join(', ')} );\n`; }
      m = hook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: name === 'cloth' ? THREE.DoubleSide : THREE.FrontSide }), name, U, decl, v.body, v.dirt);
      if (name === 'wall' || name === 'block') m.shadowSide = THREE.DoubleSide; // back faces alone sit on the inner side of a room and let a line of sun in at its corners
    }
    m.name = 'bz:' + name; cache.set(name, m); return m;
  };
}
