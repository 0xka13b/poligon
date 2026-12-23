// The sky: single-scattering atmosphere baked to a small LUT per preset + two live cloud decks lit through a tileable noise texture + stars and moon.
import * as THREE from 'three';
import { FOG_GLSL, FOG } from './sky-fog.js';

const QUAD_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
// R: billowy fbm  G: mid-frequency fbm  B: ridged wisps  A: fine detail. Everything periodic.
const NOISE_FS = /* glsl */`
varying vec2 vUv;
vec2 h2( vec2 p, float per, float s ) { p = mod( p, per ) + s * 17.0; p = vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) ); return fract( sin( p ) * 43758.5453 ) * 2.0 - 1.0; }
float gn( vec2 p, float per, float s ) { vec2 i = floor( p ), f = p - i, u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  return mix( mix( dot( h2( i, per, s ), f ), dot( h2( i + vec2( 1, 0 ), per, s ), f - vec2( 1, 0 ) ), u.x ), mix( dot( h2( i + vec2( 0, 1 ), per, s ), f - vec2( 0, 1 ) ), dot( h2( i + 1.0, per, s ), f - 1.0 ), u.x ), u.y ); }
float wo( vec2 p, float per, float s ) { vec2 i = floor( p ), f = p - i; float d = 9.0; for ( int y = -1; y < 2; y ++ ) for ( int x = -1; x < 2; x ++ ) { vec2 g = vec2( x, y ), r = g + h2( i + g, per, s ) * 0.45 + 0.5 - f; d = min( d, dot( r, r ) ); } return sqrt( d ); }
float fb( vec2 p, float per, float s, int n ) { float a = 0.5, v = 0.0; for ( int i = 0; i < n; i ++ ) { v += a * gn( p * per, per, s + float( i ) ); per *= 2.0; a *= 0.52; } return v; }
float bil( vec2 p, float per, float s ) { float a = 0.55, v = 0.0; for ( int i = 0; i < 4; i ++ ) { v += a * ( 1.0 - wo( p * per, per, s + float( i ) ) ); per *= 2.0; a *= 0.5; } return v; }
float rid( vec2 p, float per, float s ) { float a = 0.5, v = 0.0; for ( int i = 0; i < 6; i ++ ) { v += a * ( 1.0 - abs( gn( p * per, per, s + float( i ) ) ) * 2.2 ); per *= 2.0; a *= 0.5; } return v; }
void main() {
  vec2 q = vUv + vec2( fb( vUv, 4.0, 40.0, 4 ), fb( vUv, 4.0, 50.0, 4 ) ) * 0.12;
  gl_FragColor = vec4( clamp( 0.45 * bil( q, 4.0, 1.0 ) + 0.62 * ( fb( q, 3.0, 2.0, 7 ) + 0.42 ), 0.0, 1.0 ), 0.5 + fb( q, 5.0, 11.0, 7 ), rid( vUv + ( q - vUv ) * 1.6, 3.0, 21.0 ), 0.5 + fb( vUv, 24.0, 31.0, 5 ) );
}`;
// Nishita single scattering with ozone; u = angle from the sun's azimuth 0..pi, v = sqrt(elevation)
const LUT_FS = /* glsl */`
#define PI 3.14159265
varying vec2 vUv; uniform vec3 uSunElev; // elevation rad, mie amount, multiple-scattering fill
const float Re = 6360e3, Ra = 6460e3; const vec3 bR = vec3( 5.8e-6, 13.5e-6, 33.1e-6 ), bO = vec3( 0.65e-6, 1.88e-6, 0.085e-6 );
float far( vec3 o, vec3 d, float R ) { float b = dot( o, d ), c = dot( o, o ) - R * R; return - b + sqrt( max( b * b - c, 0.0 ) ); }
vec3 dens( float h ) { return vec3( exp( - h / 8000.0 ), exp( - h / 1200.0 ), max( 0.0, 1.0 - abs( h - 25000.0 ) / 15000.0 ) ); }
vec3 ext( vec3 D, float bM ) { return exp( - ( bR * D.x + bM * 1.1 * D.y + bO * D.z ) ); }
void main() {
  float az = vUv.x * PI, el = vUv.y * vUv.y * PI * 0.5, bM = 4e-6 * uSunElev.y; vec3 d = vec3( cos( el ) * cos( az ), sin( el ), cos( el ) * sin( az ) ), S = vec3( cos( uSunElev.x ), sin( uSunElev.x ), 0.0 ), o = vec3( 0, Re + 200.0, 0 );
  float L = far( o, d, Ra ), mu = dot( d, S ), g = 0.78; vec3 D = vec3( 0 ), sR = vec3( 0 ), sM = vec3( 0 ), fill = vec3( 0 );
  for ( int i = 0; i < 32; i ++ ) { float a = float( i ) / 32.0, b = float( i + 1 ) / 32.0, t = L * ( a * a + b * b ) * 0.5, dt = L * ( b * b - a * a ); vec3 p = o + d * t; float h = length( p ) - Re; vec3 n = dens( h ) * dt; D += n;
    float bb = dot( p, S ), shade = smoothstep( Re - 6000.0, Re + 2000.0, bb > 0.0 ? Ra : length( p - S * bb ) ); vec3 E = vec3( 0 ); float l = far( p, S, Ra ) / 10.0;
    for ( int j = 0; j < 10; j ++ ) E += dens( max( 0.0, length( p + S * l * ( float( j ) + 0.5 ) ) - Re ) ) * l;
    vec3 T = ext( D + E, bM ) * shade; sR += T * n.x; sM += T * n.y; fill += ext( D, bM ) * ( n.x * bR + n.y * bM * 0.6 ); }
  vec3 c = sR * bR * 3.0 / ( 16.0 * PI ) * ( 1.0 + mu * mu ) + sM * bM * 3.0 / ( 8.0 * PI ) * ( ( 1.0 - g * g ) * ( 1.0 + mu * mu ) ) / ( ( 2.0 + g * g ) * pow( 1.0 + g * g - 2.0 * g * mu, 1.5 ) );
  gl_FragColor = vec4( c * 20.0 + fill * uSunElev.z, 1.0 );
}`;
const SKY_FS = /* glsl */`
#define PI 3.14159265
varying vec3 vDir;
uniform sampler2D tNoise, tLut; uniform vec3 uSkySun, uKey, uTint, uLit, uShade, uGlow, uGround, uTree, uCirrus, uFlashDir; uniform vec4 uDeckA, uDeckB; uniform vec2 uScroll; uniform float uSky, uTime, uStars, uMoon, uEnv, uFlash, uPatch, uDisc;
${FOG_GLSL}
float hash( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
vec3 atmosphere( vec3 d ) { vec2 a = normalize( d.xz + 1e-5 ), b = normalize( uSkySun.xz ); return texture2D( tLut, vec2( acos( clamp( dot( a, b ), -1.0, 1.0 ) ) / PI, sqrt( asin( clamp( d.y, 0.0, 1.0 ) ) / ( PI * 0.5 ) ) ) ).rgb; }
// deck: cover, softness, optical thickness, horizontal scale 1/m. Curved shell so clouds sink to the horizon instead of stretching to infinity.
vec2 shell( vec3 d, float h ) { const float R = 420e3; float b = R * d.y; return d.xz * ( sqrt( b * b + 2.0 * R * h ) - b ); }
float deckN( vec2 p, float lod ) { vec2 q = p * uDeckA.w + uScroll; vec4 a = textureLod( tNoise, q, lod ), b = textureLod( tNoise, q * 4.3 + a.g * 0.05 + 0.31, lod + 1.6 ); return a.r * 0.62 + a.g * 0.14 + b.r * 0.2 + ( b.g - 0.5 ) * 0.22; }
float deckC( vec2 p, float lod ) { return textureLod( tNoise, p * uDeckA.w + uScroll, lod ).r * 0.76 + 0.17; }
void main() {
  vec3 d = normalize( vDir ), D = vec3( d.x, max( d.y, 0.0 ), d.z ); float mu = dot( d, uSkySun ), mk = max( dot( d, uKey ), 0.0 );
  vec3 col = atmosphere( normalize( D + vec3( 0, 1e-4, 0 ) ) ) * uTint * uSky;
  if ( uStars > 0.0 && uEnv < 0.5 ) {
    vec3 s = d * 210.0, c = floor( s ), f = fract( s ) - 0.5; float h = hash( c ), r = hash( c + 7.0 ); vec3 o = ( vec3( hash( c + 1.0 ), hash( c + 2.0 ), hash( c + 3.0 ) ) - 0.5 ) * 0.6;
    float mag = pow( r, 9.0 ) * 1.6 + 0.1, px = max( length( fwidth( s ) ) * 0.9, 0.04 ); vec3 e = f - o; e -= d * dot( e, d );
    float band = 0.55 + 0.9 * smoothstep( 0.35, 0.0, abs( dot( d, normalize( vec3( 0.5, 0.42, 0.76 ) ) ) ) );
    col += step( 1.0 - 0.038 * band, h ) * mag * smoothstep( px * 1.5, 0.0, length( e ) ) * min( 1.0, 0.012 / ( px * px ) ) * mix( vec3( 1.0, 0.82, 0.66 ), vec3( 0.72, 0.84, 1.0 ), hash( c + 5.0 ) ) * uStars * ( 0.8 + 0.2 * sin( uTime * ( 3.0 + 6.0 * r ) + h * 900.0 ) );
  }
  if ( uMoon > 0.0 && uEnv < 0.5 ) {
    vec3 mx = normalize( cross( vec3( 0, 1, 0 ), uSkySun ) ), my = cross( uSkySun, mx ); vec2 m = vec2( dot( d, mx ), dot( d, my ) ) / 0.0085; float r2 = dot( m, m );
    if ( mu > 0.0 && r2 < 1.3 ) { vec3 n = vec3( m, sqrt( max( 1.0 - r2, 0.0 ) ) ); float mar = texture2D( tNoise, m * 0.11 + 0.37 ).r, cr = texture2D( tNoise, m * 0.5 + 0.1 ).a;
      col = mix( col, vec3( 1.0, 0.95, 0.86 ) * uMoon * ( 0.45 + 0.75 * smoothstep( 0.42, 0.62, mar ) + 0.5 * ( cr - 0.5 ) ) * smoothstep( -0.15, 0.5, dot( n, normalize( vec3( -0.75, 0.25, 0.75 ) ) ) ), smoothstep( 1.06, 0.94, sqrt( r2 ) ) ); }
    col += vec3( 0.55, 0.7, 1.0 ) * uMoon * ( 0.008 / ( 0.012 + ( 1.0 - mu ) * 90.0 ) * 0.35 );
  }
  // sun disc behind the haze (the directional light owns the highlight in reflections)
  col += uGlow * ( pow( max( mu, 0.0 ), 900.0 ) * 1.6 + pow( max( mu, 0.0 ), 48.0 ) * 0.16 ) + ( uEnv < 0.5 ? uGlow * uDisc * smoothstep( 0.99996, 0.999985, mu ) : vec3( 0 ) );
  float up = smoothstep( 0.0, 0.05, d.y ); vec3 flashC = vec3( 1.0, 0.62, 0.34 ) * uFlash; float fd = max( dot( normalize( vec2( d.x, d.z ) ), uFlashDir.xz ), 0.0 ), fl = pow( fd, 60.0 ) * exp( - max( d.y, 0.0 ) * 11.0 );
  if ( d.y > 0.0 ) {
    // deck B: high streaked alto/cirrus
    vec2 pb = shell( D, 6500.0 ); vec2 qb = pb * uDeckB.w + uScroll * 0.35; vec4 w = texture2D( tNoise, qb * vec2( 1.0, 2.1 ) ), w2 = texture2D( tNoise, qb * vec2( 3.1, 5.3 ) + w.g * 0.12 );
    float cb = smoothstep( 1.0 - uDeckB.x, 1.0 - uDeckB.x + uDeckB.y, w.b * 0.62 + w.r * 0.25 + w2.b * 0.22 ) * uDeckB.z * up;
    col = mix( col, uCirrus * ( 0.75 + 0.5 * w2.g ) + uGlow * pow( mk, 7.0 ) * 0.5, cb );
    // deck A: the low layer, an 8-step march through a 290 m slab so bellies bulge and overlap; one coarse tap toward the key light per step
    vec2 pa = shell( D, 1000.0 ), pb2 = shell( D, 1290.0 ), stp = ( pb2 - pa ) / 8.0; float sl = length( stp ), sk = min( sl, 100.0 ) / sl; stp *= sk; /* near the horizon the slab would be sampled in strides longer than its detail: horizontal ripples */ float lod = clamp( log2( length( fwidth( pa ) ) * uDeckA.w * 1024.0 ), max( log2( sl * sk * uDeckA.w * 1024.0 ) - 1.0, 0.0 ), 5.0 ), trans = 1.0, stepLen = min( 1.0 / max( d.y, 0.16 ), 5.0 ) / 8.0; vec3 acc = vec3( 0 );
    vec2 L = uKey.xz * ( 420.0 / max( uKey.y + 0.3, 0.3 ) ); float dith = 0.25 + 0.5 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), scud = textureLod( tNoise, pa * uDeckA.w * 2.3 + uScroll * 2.6 + 0.7, lod + 1.0 ).r;
    for ( int i = 0; i < 8; i ++ ) {
      float t = ( float( i ) + dith ) / 8.0; vec2 q = pa + stp * ( float( i ) + dith ); float thr = 1.0 - uDeckA.x + 0.34 * ( 1.0 - t ) * ( 1.0 - t ) + 0.16 * t * t, n = deckN( q, lod ), den = smoothstep( thr, thr + uDeckA.y, n ); if ( den < 0.004 ) continue;
      float n2 = deckC( q + L * ( 1.1 - t ), lod + 1.5 ), over = smoothstep( thr - 0.1, thr + uDeckA.y, n2 ), sun = exp( - over * uDeckA.z * ( 1.25 - 0.8 * t ) ) * exp( - den * 0.7 );
      vec3 c = mix( uShade, uLit, clamp( sun * 0.85 + 0.42 * t + ( n - n2 ) * 1.5 - 0.2, 0.0, 1.25 ) ); c = mix( c, uShade * 0.85, smoothstep( 0.5, 0.75, scud ) * 0.45 * ( 1.0 - t ) );
      c += uGlow * ( pow( mk, 5.0 ) * uPatch * ( 0.35 + 0.65 * sun ) + pow( mk, 26.0 ) * 0.7 * exp( - den * 3.0 ) ) + flashC * fl * 2.2;
      float al = 1.0 - exp( - den * uDeckA.z * 3.2 * stepLen ); acc += trans * al * c; trans *= 1.0 - al; if ( trans < 0.02 ) break;
    }
    float hz = smoothstep( 0.0, 0.03, d.y ); col = mix( col, col * trans + acc, hz );
  }
  float amt = envFog[ 3 ].y * ( 1.0 - exp( - envFog[ 0 ].w / ( envFog[ 1 ].w * max( d.y, 0.002 ) ) ) ); col = mix( col, envFogTint( d ), amt );
  col += flashC * fl * 1.3;
  if ( uEnv > 0.5 ) { // what the guns reflect: a dark uneven treeline and wet ground instead of black
    float tree = 0.035 + 0.05 * texture2D( tNoise, vec2( atan( d.x, d.z ) / PI, 0.13 ) ).r; vec3 g = mix( uTree, uGround, smoothstep( 0.0, -0.16, d.y ) ); g = mix( g, envFogTint( d ), 0.35 * exp( d.y * 30.0 ) * step( d.y, 0.0 ) );
    col = mix( g, min( col, vec3( 12.0 ) ), smoothstep( tree - 0.012, tree + 0.012, d.y ) );
  }
  gl_FragColor = vec4( max( col, 0.0 ), 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function createSky(ctx) {
  const r = ctx.renderer, HF = { type: THREE.HalfFloatType, depthBuffer: false };
  const tNoise = new THREE.WebGLRenderTarget(1024, 1024, { ...HF, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), tLut = new THREE.WebGLRenderTarget(96, 192, HF);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const mk = (fs, uniforms = {}) => new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
  const blit = (mat, rt) => { const prev = r.getRenderTarget(), ac = r.autoClear; quad.material = mat; r.autoClear = true; r.setRenderTarget(rt); r.render(qs, qc); r.setRenderTarget(prev); r.autoClear = ac; };
  const lutMat = mk(LUT_FS, { uSunElev: { value: new THREE.Vector3() } }); const nm = mk(NOISE_FS); blit(nm, tNoise); nm.dispose();
  const V3 = () => ({ value: new THREE.Vector3() }), C = () => ({ value: new THREE.Color() }), N = (v = 0) => ({ value: v });
  const u = { tNoise: { value: tNoise.texture }, tLut: { value: tLut.texture }, envFog: { value: FOG }, uSkySun: V3(), uKey: V3(), uTint: C(), uLit: C(), uShade: C(), uGlow: C(), uGround: C(), uTree: C(), uCirrus: C(), uFlashDir: V3(), uDeckA: { value: new THREE.Vector4() }, uDeckB: { value: new THREE.Vector4() }, uScroll: { value: new THREE.Vector2() }, uSky: N(1), uTime: N(), uStars: N(), uMoon: N(), uFlash: N(), uPatch: N(), uDisc: N() };
  const mat = (env) => new THREE.ShaderMaterial({ uniforms: { ...u, uEnv: { value: env } }, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: !env, fragmentShader: SKY_FS,
    vertexShader: `varying vec3 vDir; void main(){ vDir = ( modelMatrix * vec4( position, 0.0 ) ).xyz; gl_Position = projectionMatrix * vec4( ( viewMatrix * vec4( vDir, 0.0 ) ).xyz, 1.0 ); gl_Position.z = gl_Position.w * 0.9999999; }` });
  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(2800, 3), mat(0)); dome.name = 'sky'; dome.frustumCulled = false; dome.renderOrder = 900; dome.userData.sky = true; dome.raycast = () => {}; // drawn after the opaque world, so hidden sky costs nothing
  dome.onBeforeRender = (_, __, cam) => { dome.position.copy(cam.position); }; ctx.scene.add(dome);
  const envScene = new THREE.Scene(), envDome = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 3), mat(1)); envDome.frustumCulled = false; envScene.add(envDome);
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cube = new THREE.CubeCamera(0.1, 100, cubeRT), pmrem = new THREE.PMREMGenerator(r); let envRT = null;
  return { dome, u, noise: tNoise.texture, cubeRT,
    bakeAtmosphere(elev, mie, fill) { lutMat.uniforms.uSunElev.value.set(elev, mie, fill); blit(lutMat, tLut); },
    /** re-render reflections and ambient; the same target is reused, so no material recompiles */
    bakeEnvironment() { const ac = r.autoClear, au = r.shadowMap.autoUpdate; r.autoClear = true; r.shadowMap.autoUpdate = false; cube.update(r, envScene); envRT = pmrem.fromCubemap(cubeRT.texture, envRT); r.autoClear = ac; r.shadowMap.autoUpdate = au; ctx.scene.environment = envRT.texture; } };
}
