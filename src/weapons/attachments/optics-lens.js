/**
 * The ocular of a magnified optic, as an afocal telescope. For every fragment the eye ray gives
 *   its ANGLE to the axis   -> where in the magnified picture it looks (angle / magnification), and the field stop that makes the round image
 *   its FOOTPRINT on the exit pupil plane -> whether light gets through at all: eye out of the box = the black crescent slides in from the correct side
 * The picture itself (linear HDR, world only) is drawn by render/scope.js into `uPip`. Reticles live in the first focal plane, in milliradians.
 */
import * as THREE from 'three';
import { GAIN, RAY_VERT, bindAxis, bindGain, gainUniforms } from './optics-reticle.js';
export const BARREL = 0.035; // slight barrel curvature; the picture camera is widened by the same factor so the centre keeps the exact magnification
const LABELS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '12', '14', '16', '18', '20']; let atlas = null;
function digits() {
  if (atlas) return atlas; const S = 64, c = document.createElement('canvas'); c.width = S * 16; c.height = S; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, S); x.fillStyle = '#fff'; x.font = '600 58px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  LABELS.forEach((s, i) => x.fillText(s, (i + 0.5) * S, S * 0.54, S - 6)); atlas = new THREE.CanvasTexture(c); atlas.colorSpace = THREE.NoColorSpace; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.anisotropy = 4; return atlas;
}
const COMMON = /* glsl */`
varying vec3 vRay; uniform sampler2D uPip, uDigits; uniform vec3 uEye; uniform vec4 uOpt; // tan of the half field, magnification, exit pupil radius, live 0..1
uniform vec4 uAir;  // mirage amplitude (rad), time, drift, -
uniform vec2 uShift; uniform vec3 uColor, uTint; uniform float uNight; uniform vec4 uBdc; uniform vec2 uBdc2; ${GAIN}
float px; // milliradians per pixel
float cov( float d, float hw ) { float w = max( hw, 0.52 * px ); return clamp( ( w - abs( d ) ) / px + 0.5, 0.0, 1.0 ) * mix( 1.0, hw / w, 0.35 ); }
float seg( float along, float a, float b ) { return clamp( ( along - a ) / px + 0.5, 0.0, 1.0 ) * clamp( ( b - along ) / px + 0.5, 0.0, 1.0 ); }
/** ticks every \`st\` from a to b on a line running along \`u\`; h = half length across */
float ticks( float u, float v, float st, float a, float b, float h, float hw ) { float n = clamp( round( u / st ) * st, a, b ); return st < px * 3.0 ? 0.0 : cov( u - n, hw ) * seg( v, - h, h ); }
float glyph( vec2 p, float i, float size ) {
  vec2 q = p / size + 0.5; if ( min( q.x, q.y ) < 0.0 || max( q.x, q.y ) > 1.0 ) return 0.0;
  float lod = max( 0.0, log2( 64.0 * px / size ) - 0.4 ), v = textureLod( uDigits, vec2( ( q.x + i ) / 16.0, q.y ), lod ).r; return smoothstep( 0.12, 0.72, v ) * clamp( size / px / 6.0 - 0.4, 0.0, 1.0 );
}
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + 1.0 ), f.x ), f.y ) - 0.5; }
`;
// each returns vec2( etched black, illuminated )
const RETICLES = {
  /* chevron: the tip is the 100 m zero; the bars are 19 inches (shoulder width) wide at their distance */
  acog: /* glsl */`vec2 reticle( vec2 m ) {
    float k = 1.75, s = inversesqrt( 1.0 + k * k ), e = - k * abs( m.x ) - m.y; // > 0 below the tip edge
    float chev = clamp( e * s / px + 0.5, 0.0, 1.0 ) * clamp( ( 1.05 - e ) * s / px + 0.5, 0.0, 1.0 ) * clamp( ( m.y + 2.35 ) / px + 0.5, 0.0, 1.0 );
    float ow = max( 0.16, 1.3 * px ), rim = clamp( ( e * s + ow ) / px + 0.5, 0.0, 1.0 ) * clamp( ( ( 1.05 - e ) * s + ow ) / px + 0.5, 0.0, 1.0 ) * clamp( ( m.y + 2.35 + ow ) / px + 0.5, 0.0, 1.0 ); // thin dark outline: red on an orange target
    float ink = max( rim * 0.8, cov( m.x, 0.045 ) * seg( - m.y, max( 2.6, uBdc.x - 0.9 ), uBdc2.x ) );
    for ( int i = 0; i < 5; i ++ ) { float d = i < 4 ? uBdc[ i ] : uBdc2.x, D = 400.0 + 100.0 * float( i ), w = 241.3 / D; ink = max( ink, cov( m.y + d, 0.055 ) * seg( abs( m.x ), - 1.0, w ) );
      if ( ( i & 1 ) == 0 ) ink = max( ink, glyph( m - vec2( w + 1.25, - d ), float( 4 + i ), 2.3 ) ); }
    return vec2( ink, chev ); }`,
  lpvo: /* glsl */`vec2 reticle( vec2 m ) {
    vec2 a = abs( m ); float H = cov( m.y, 0.032 ) * seg( a.x, 0.75, 14.2 ), V = cov( m.x, 0.032 ) * seg( - m.y, 0.75, 16.2 ), ink = max( H, V );
    ink = max( ink, ticks( a.x, m.y, 1.0, 1.0, 10.0, 0.30, 0.030 ) ); ink = max( ink, ticks( - m.y, m.x, 1.0, 1.0, 14.0, 0.30, 0.030 ) );
    ink = max( ink, ticks( a.x, m.y, 5.0, 5.0, 10.0, 0.62, 0.034 ) ); ink = max( ink, ticks( - m.y, m.x, 5.0, 5.0, 10.0, 0.62, 0.034 ) );
    ink = max( ink, max( cov( m.y, 0.75 ) * step( 14.0, a.x ), cov( m.x, 0.75 ) * step( 16.0, - m.y ) ) );
    for ( int i = 1; i < 6; i ++ ) { float n = float( i ) * 2.0; ink = max( ink, glyph( m - vec2( 1.25, - n ), i < 5 ? n : 10.0, 1.5 ) ); }
    float r = length( m ), ring = cov( r - 8.0, 0.42 ) * smoothstep( 1.5, 1.5 + px, min( a.x, a.y ) );
    return vec2( ink, max( cov( r, 0.16 ), ring ) ); }`,
  sniper: /* glsl */`vec2 reticle( vec2 m ) {
    vec2 a = abs( m ); float d = - m.y, H = cov( m.y, 0.016 ) * seg( a.x, 0.30, 12.1 ), V = cov( m.x, 0.016 ) * max( seg( d, 0.30, 12.1 ), seg( m.y, 0.30, 6.1 ) ), ink = max( H, V );
    ink = max( ink, ticks( a.x, m.y, 0.2, 0.4, 12.0, 0.07, 0.012 ) ); ink = max( ink, ticks( a.x, m.y, 1.0, 1.0, 12.0, 0.18, 0.016 ) );
    ink = max( ink, ticks( d, m.x, 0.2, 0.4, 12.0, 0.07, 0.012 ) ); ink = max( ink, ticks( d, m.x, 1.0, 1.0, 12.0, 0.18, 0.016 ) ); ink = max( ink, ticks( m.y, m.x, 1.0, 1.0, 6.0, 0.18, 0.016 ) );
    float n = round( d ); if ( n >= 2.0 && n <= 10.0 && px < 0.28 ) { float w = floor( 1.0 + n * 0.5 ); // wind holds: a tree of dots, a small cross on every whole mil
      float c = clamp( round( a.x ), 1.0, w ), hf = clamp( round( a.x * 5.0 ) / 5.0, 0.4, w ); vec2 q = vec2( a.x - c, d - n );
      ink = max( ink, max( cov( q.x, 0.014 ) * seg( q.y, - 0.09, 0.09 ), cov( q.y, 0.014 ) * seg( q.x, - 0.09, 0.09 ) ) ); ink = max( ink, cov( length( vec2( a.x - hf, d - n ) ), 0.018 ) );
      if ( mod( n, 2.0 ) < 0.5 ) ink = max( ink, glyph( vec2( a.x - w - 0.55, m.y + n ) * vec2( sign( m.x ), 1.0 ), n, 0.66 ) ); }
    float e = round( a.x / 2.0 ) * 2.0; if ( e >= 2.0 && e <= 10.0 ) ink = max( ink, glyph( vec2( ( a.x - e ) * sign( m.x ), m.y - 0.60 ), e, 0.66 ) );
    ink = max( ink, max( cov( m.y, 0.45 ) * step( 12.0, a.x ), cov( m.x, 0.45 ) * max( step( 12.0, d ), step( 12.0, m.y ) ) ) );
    float dotc = cov( length( m ), 0.026 ), cross_ = max( cov( m.y, 0.014 ) * seg( a.x, 0.10, 0.24 ), cov( m.x, 0.014 ) * seg( a.y, 0.10, 0.24 ) );
    return vec2( max( ink, max( dotc, cross_ ) ), max( dotc, cross_ ) ); }`,
  /* the holographic mark seen through the magnifier: same angles as on its own window, magnified with the world */
  holo: /* glsl */`vec2 reticle( vec2 m ) { const float M = 0.2908882; float R = 34.0 * M, r = length( m ); vec2 q = abs( m );
    float t = max( cov( q.x, 0.9 * M ) * seg( q.y, R - 5.0 * M, R + 5.0 * M ), cov( q.y, 0.9 * M ) * seg( q.x, R - 5.0 * M, R + 5.0 * M ) );
    return vec2( 0.0, max( cov( r, 0.5 * M ), 0.72 * max( cov( r - R, 0.9 * M ), t ) ) * ( 0.82 + 0.18 * sin( m.x * 9.0 + sin( m.y * 7.3 ) * 2.0 ) * sin( m.y * 8.2 ) ) ); }`,
};
const MAIN = /* glsl */`
void main() {
  vec2 a = vRay.xy / - vRay.z; float tanF = uOpt.x, mag = uOpt.y; vec2 p = a / tanF; float r = length( p ), fr = fwidth( r );
  float field = 1.0 - smoothstep( 1.0 - fr * 1.5 - 0.004, 1.0 + 0.002, r );
  vec2 foot = uEye.xy * 0.62 + a * uEye.z; /* the shooter's head follows the scope: sway moves the shadow less than it moves the gun */ float pupil = 0.0017, blur = pupil + abs( uEye.z ) * 0.02, thru = 1.0 - smoothstep( uOpt.z - blur * 0.75, uOpt.z + blur, length( foot ) );
  vec3 c = vec3( 0.0 );
  if ( field * thru * uOpt.w > 0.0005 ) {
    vec2 t = a * ( 1.0 + ${BARREL} * r * r ) / mag, m = t * 1000.0; px = max( 0.5 * ( length( dFdx( m ) ) + length( dFdy( m ) ) ), 1e-5 );
    vec2 h = vec2( 0.0 ); if ( uAir.x > 0.0 ) { vec2 q = m * 1.25; float T = uAir.y; // heat shimmer: cells rising and leaning with the wind
      h = vec2( vn( q + vec2( - uAir.z, - T * 1.5 ) ) + 0.6 * vn( q * 2.3 + vec2( - uAir.z * 2.0, - T * 3.1 ) ), vn( q * 0.9 + vec2( 41.0 - uAir.z, - T * 1.9 ) ) + 0.6 * vn( q * 2.1 + vec2( 17.0, - T * 2.7 ) ) ) * uAir.x; }
    float edge = 0.5 * mag / ( tanF * ( 1.0 + ${BARREL} ) ), ca = 0.0042 * r * r * r; vec2 uv = ( t + h ) * edge;
    c = vec3( texture2D( uPip, 0.5 + uv * ( 1.0 - ca ) ).r, texture2D( uPip, 0.5 + uv ).g, texture2D( uPip, 0.5 + uv * ( 1.0 + ca * 1.3 ) ).b ) * uTint;
    float soft = smoothstep( 0.55, 1.0, r ); c *= ( 1.0 - 0.42 * soft * soft );
    vec2 R = reticle( m + uShift * 1000.0 ); float L = unexpose();
    c = mix( c, c * 0.02, max( R.x, R.y ) ) + uColor * L * ( R.y + R.x * uNight * 0.10 ); 
    c *= field * thru * uOpt.w; float rim = smoothstep( 0.0, 1.0, thru ) * ( 1.0 - thru ); c *= mix( vec3( 1.0 ), vec3( 1.10, 0.98, 0.90 ), rim * 2.0 );
  }
  gl_FragColor = vec4( c, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
let black = null; const BLACK = () => (black ??= Object.assign(new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType), { needsUpdate: true }));
/**
 * r: glass radius, z: its place on `axis` (Object3D: origin = the designed eye point, -Z = optical axis). reach: metres from the eye point to the objective.
 * tanField: half of the apparent field. exit(mag): exit pupil radius in metres.
 */
export function ocular({ r, z, axis, reach, reticle, tanField, exit, state, level = 1, day = 5, night = 2, tint = [0.93, 0.93, 0.91], color = [1, 0.03, 0.01], mag, on = () => true, mirage = 1, parallaxFree = null }) {
  const u = { uView2Optic: { value: new THREE.Matrix4() }, uPip: { value: BLACK() }, uDigits: { value: digits() }, uEye: { value: new THREE.Vector3() }, uOpt: { value: new THREE.Vector4(tanField, 1, 0.004, 0) }, uAir: { value: new THREE.Vector4() }, uShift: { value: new THREE.Vector2() }, uColor: { value: new THREE.Vector3(...color) }, uTint: { value: new THREE.Vector3(...tint) }, uNight: { value: 0 }, uBdc: { value: new THREE.Vector4(2.4, 3.8, 5.4, 7.4) }, uBdc2: { value: new THREE.Vector2(9.9, 0) }, ...gainUniforms() };
  const mat = new THREE.ShaderMaterial({ name: `ocular:${reticle}`, uniforms: u, vertexShader: RAY_VERT, fragmentShader: COMMON + RETICLES[reticle] + MAIN, fog: false }), mesh = new THREE.Mesh(new THREE.CircleGeometry(r, 64).translate(0, 0, z), mat); mesh.userData.decal = true; mesh.name = 'ocular'; axis.add(mesh);
  mesh.onBeforeRender = (_, __, camera) => { bindAxis(u, axis, camera); u.uEye.value.setFromMatrixPosition(u.uView2Optic.value); bindGain(u, state.reticleBrightness * level, day, night); const p = globalThis.G?.env?.preset; u.uNight.value = globalThis.G?.settings?.data.cameraMode === 'nvg' ? 0 : p === 'night' ? 1 : p === 'dusk' ? 0.4 : 0; mat.uniformsNeedUpdate = true; };
  return { mesh, u, axis, reach, tanField, exit, mag, on, mirage, parallaxFree, blank: BLACK() };
}
