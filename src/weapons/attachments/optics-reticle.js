/**
 * Collimated reticles. The mark is not a texture on the glass: every fragment asks "is my eye ray parallel to the optical axis?", so the dot
 * hangs at infinity, does not move against the target when the eye moves, and is cut off by the window edge like in a real sight.
 */
import * as THREE from 'three';
const MOA = Math.PI / 10800, inv = new THREE.Matrix4();
/** Display-referred brightness: 1/gain of the camera, read from the exposure meter of the pipeline so a dot looks the same at noon and at night. */
const ONE = Object.assign(new THREE.DataTexture(new Float32Array([0, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType), { needsUpdate: true });
export const GAIN = /* glsl */`uniform sampler2D tEV; uniform float uBase, uLevel; float unexpose() { return uLevel / max( 1e-4, uBase * exp2( texelFetch( tEV, ivec2( 0 ), 0 ).r ) ); }`;
export const gainUniforms = () => ({ tEV: { value: ONE }, uBase: { value: 1.2 }, uLevel: { value: 6 } });
export function bindGain(u, level = 1, day = 7, night = 2.6) {
  const G = globalThis.G, P = G?.pipeline?.passes?.clean?.u, live = P?.tEV?.value && G.state !== 'gunsmith' && !G.pipeline.override; u.tEV.value = live ? P.tEV.value : ONE; u.uBase.value = live ? P.uBase.value : 1.2;
  const p = G?.env?.preset, nvg = G?.settings?.data.cameraMode === 'nvg'; u.uLevel.value = level * (!live ? 4 : nvg ? 4.0 : p === 'night' ? night : p === 'dusk' ? (day + night) / 2 : day);
}
export const RAY_VERT = /* glsl */`uniform mat4 uView2Optic; varying vec3 vRay; void main() { vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vRay = mat3( uView2Optic ) * mv.xyz; gl_Position = projectionMatrix * mv; }`;
/** view space -> frame of the optical axis, computed in double precision on the CPU */
export function bindAxis(u, axis, camera) { u.uView2Optic.value.multiplyMatrices(inv.copy(axis.matrixWorld).invert(), camera.matrixWorld); }

const FRAG = /* glsl */`
varying vec3 vRay; uniform vec3 uColor; uniform float uDot; ${GAIN}
float cov( float d, float hw, float px ) { hw = max( hw, 0.62 * px ); return clamp( ( hw - d ) / px + 0.5, 0.0, 1.0 ); }
void main() {
  vec2 a = vRay.xy / - vRay.z; float px = max( 0.5 * ( length( dFdx( a ) ) + length( dFdy( a ) ) ), 1e-6 ), r = length( a );
  float core = cov( r, max( uDot, 0.95 * px ), px ), glow = 0.0;
  #ifdef HOLO
    float R = 34.0 * ${MOA}, ring = cov( abs( r - R ), 0.9 * ${MOA}, px );                                      // 68 MOA circle
    vec2 q = abs( a ); float t = max( cov( q.x, 0.9 * ${MOA}, px ) * step( abs( q.y - R ), 5.0 * ${MOA} ), cov( q.y, 0.9 * ${MOA}, px ) * step( abs( q.x - R ), 5.0 * ${MOA} ) );
    float grain = 0.80 + 0.20 * sin( a.x * 9000.0 + sin( a.y * 7300.0 ) * 2.0 ) * sin( a.y * 8200.0 );          // laser speckle
    core = max( core, max( ring, t ) * 0.72 ) * grain; glow = 0.030 * exp( - abs( r - R ) / 0.0016 ) + 0.05 * exp( - r / 0.0014 );
  #else
    // slight astigmatism: a soft disc and two unequal streaks
    vec2 s = mat2( 0.91, 0.41, - 0.41, 0.91 ) * a; float w = 0.00034 + px * 0.35;
    glow = 0.10 * exp( - r / ( uDot * 1.5 + 0.0007 ) ) + 0.10 * exp( - abs( s.y ) / w - abs( s.x ) / 0.0021 ) + 0.05 * exp( - abs( s.x ) / w - abs( s.y ) / 0.0013 );
  #endif
  float L = unexpose(); vec3 c = ( uColor * ( core + glow ) + vec3( 0.02, 0.012, 0.006 ) * core * core ) * L;
  gl_FragColor = vec4( c, clamp( core, 0.0, 1.0 ) * 0.88 ); // the mark also covers what is behind it: added to a bright sky alone it bleaches to pink
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** geometry: the window pane; axis: Object3D whose -Z is the optical axis. moa: dot diameter */
export function reflex(geometry, axis, { moa = 2, holo = false, color = [1, 0.022, 0.008], state }) {
  const u = { uView2Optic: { value: new THREE.Matrix4() }, uColor: { value: new THREE.Vector3(...color) }, uDot: { value: moa * MOA / 2 }, ...gainUniforms() };
  const mat = new THREE.ShaderMaterial({ name: 'reticle', uniforms: u, vertexShader: RAY_VERT, fragmentShader: FRAG, defines: holo ? { HOLO: '' } : {}, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide, fog: false });
  const m = new THREE.Mesh(geometry, mat); m.userData.decal = true; m.renderOrder = 12; m.name = 'reticle';
  m.onBeforeRender = (_, __, camera) => { bindAxis(u, axis, camera); bindGain(u, state.reticleBrightness, holo ? 2.0 : 4.0, holo ? 0.8 : 1.5); mat.uniformsNeedUpdate = true; }; return m;
}
