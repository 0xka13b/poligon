// Coated optical glass. Premultiplied output: what the glass reflects is ADDED, what it absorbs is a small alpha, so the view stays clear.
import * as THREE from 'three';
const COATS = { // reflection colour face-on, at a glancing angle, strength; veil = light the glass eats
  reflex:   { a: [0.95, 0.42, 0.16], b: [0.35, 0.55, 1.0], gain: 2.4, tint: [0.10, 0.02], dust: 0.030 }, // dichroic mirror: throws red-amber back to the front
  reflexIn: { a: [0.16, 0.42, 0.62], b: [0.55, 0.45, 0.85], gain: 0.55, tint: [0.05, 0.02], dust: 0.022 },
  holo:     { a: [0.38, 0.62, 0.78], b: [0.80, 0.52, 0.40], gain: 0.70, tint: [0.08, 0.02], dust: 0.030 },
  green:    { a: [0.18, 0.85, 0.42], b: [0.62, 0.30, 0.95], gain: 1.7, tint: [0.30, 0.0], dust: 0.030 },
  amber:    { a: [1.0, 0.52, 0.14], b: [0.28, 0.50, 1.0], gain: 1.9, tint: [0.30, 0.0], dust: 0.030 },
  violet:   { a: [0.52, 0.30, 1.0], b: [0.95, 0.60, 0.20], gain: 1.7, tint: [0.30, 0.0], dust: 0.030 },
  ocular:   { a: [0.20, 0.55, 0.50], b: [0.55, 0.32, 0.75], gain: 0.55, tint: [0.0, 0.0], dust: 0.004 },
};
const FRAG = /* glsl */`
{ float nv = abs( dot( normalize( vViewPosition ), normal ) ), e = 1.0 - nv;
  vec3 coat = mix( uCoatA.rgb, uCoatB, smoothstep( 0.12, 0.62, e ) ) * uCoatA.a; coat = mix( coat, vec3( 1.0 ), pow( e, 5.0 ) );
  float away = clamp( smoothstep( 0.20, 0.45, length( vViewPosition ) ) + smoothstep( 0.05, 0.45, e ), 0.0, 1.0 );
  vec3 spec = ( reflectedLight.directSpecular * mix( 0.004, 1.0, smoothstep( 0.20, 0.45, length( vViewPosition ) ) ) + reflectedLight.indirectSpecular ) * coat; // at the eye the head is in the way of any lamp behind: no second "dot" in the tube
  vec2 q = vGl * 5200.0, c = floor( q ), f = fract( q ) - 0.5; float h = fract( sin( dot( c, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ), h2 = fract( h * 91.7 );
  float speck = step( 0.955, h ) * smoothstep( 0.42 * h2 + 0.08, 0.0, length( f + ( vec2( h2, fract( h * 37.0 ) ) - 0.5 ) * 0.4 ) );
  float film = 0.5 + 0.5 * sin( vGl.x * 310.0 + sin( vGl.y * 420.0 ) * 1.7 ) * sin( vGl.y * 260.0 + vGl.x * 190.0 );
  float dust = clamp( speck * 2.2 * uVeil.z + ( 0.25 + 0.75 * film * film ) * uVeil.z * 0.30, 0.0, 0.6 );
  vec3 lit = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * vec3( 0.62, 0.57, 0.50 );
  float head = mix( 0.10, 1.0, away ); // up close the glass mirrors the shooter's own dark face
  gl_FragColor = vec4( ( spec * head + lit * dust ) * uShow, clamp( uVeil.x + dust, 0.0, 1.0 ) * uShow ); }`;
function patch(s) {
  Object.assign(s.uniforms, this.userData.u);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGl = position.xy;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGl; uniform vec4 uCoatA; uniform vec3 uCoatB; uniform vec3 uVeil; uniform float uShow;').replace('#include <opaque_fragment>', FRAG);
}
export function coated(kind) {
  const C = COATS[kind], m = new THREE.MeshPhysicalMaterial({ color: '#fff', metalness: 0, roughness: 0.035, ior: 1.52, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
  const u = { uCoatA: { value: new THREE.Vector4(...C.a, C.gain) }, uCoatB: { value: new THREE.Vector3(...C.b).multiplyScalar(C.gain) }, uVeil: { value: new THREE.Vector3(C.tint[0], C.tint[1], C.dust) }, uShow: { value: 1 } };
  Object.defineProperty(m.userData, 'u', { value: u }); m.name = `glass:${kind}`; m.onBeforeCompile = patch; m.customProgramCacheKey = () => 'optic-glass'; return m;
}
const asGlass = (g, kind, order) => { const m = new THREE.Mesh(g, coated(kind)); m.userData.decal = true; m.renderOrder = order; return m; };
/** Round element at z, bulging by `sag` towards +Z (positive) or -Z (negative). */
export function lens(r, z, sag, kind, { y = 0, order = 3 } = {}) {
  const n = 8, P = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push(new THREE.Vector2(Math.max(r * t, 1e-6), 0)); }
  const g = new THREE.LatheGeometry(P, 48); g.rotateX(Math.PI / 2); const p = g.attributes.position, N = g.attributes.normal, s = Math.sign(sag) || 1;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), q = p.getY(i), k = (x * x + q * q) / (r * r); p.setZ(i, sag * (1 - k)); const l = Math.hypot(2 * Math.abs(sag) * x / (r * r), 2 * Math.abs(sag) * q / (r * r), 1); N.setXYZ(i, 2 * Math.abs(sag) * x / (r * r) / l, 2 * Math.abs(sag) * q / (r * r) / l, s / l); }
  g.translate(0, y, z); return asGlass(g, kind, order);
}
/** Flat pane from a 2D shape [x,y] at z, tilted by `tilt` degrees about X. */
export function pane(shape, z, kind, { tilt = 0, order = 3, seg = 16 } = {}) {
  const g = new THREE.ShapeGeometry(shape, seg); if (tilt) g.rotateX(tilt * Math.PI / 180); g.translate(0, 0, z); return asGlass(g, kind, order);
}
