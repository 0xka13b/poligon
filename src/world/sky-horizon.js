// Far away things that say "something is going on over there": smoke columns, fires, silent flashes behind the ridge.
import * as THREE from 'three';
import { FOG_GLSL, FOG } from './sky-fog.js';
// x, base height, z, column height, width, fire strength, seed
const COLUMNS = [[-620, 105, -2050, 720, 150, 1, 0.13], [-175, 95, -2380, 560, 105, 0.55, 0.47], [760, 100, -1960, 820, 180, 0.85, 0.71], [1500, 70, -1500, 520, 150, 0.7, 0.29], [-1750, 70, -1050, 560, 160, 0.5, 0.9]];
const VS = /* glsl */`
attribute vec4 aA; attribute vec3 aB; varying vec2 vP; varying vec3 vRel; varying vec2 vS; uniform float uWind;
void main() { vP = vec2( position.x, position.y ); vS = aB.yz; vec3 base = aA.xyz; vec2 to = normalize( base.xz - cameraPosition.xz ), side = vec2( - to.y, to.x );
  float lean = uWind * ( 0.25 * vP.y + 0.75 * vP.y * vP.y ) * aA.w; vec3 w = base; w.xz += side * ( position.x * aB.x * 3.2 + lean ); w.y += position.y * aA.w - 40.0; vRel = w - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 ); }`;
const FS = /* glsl */`
varying vec2 vP, vS; varying vec3 vRel; uniform sampler2D tNoise; uniform float uTime, uFire; uniform vec3 uSmokeLit, uSmokeDark, uKeySide;
${FOG_GLSL}
void main() {
  float y = vP.y, x = vP.x * 3.2, seed = vS.y, t = uTime * 0.0085; vec2 q = vec2( x * 0.16 + seed * 7.0, y * 0.62 - t + seed * 3.0 );
  vec4 a = texture2D( tNoise, q ), b = texture2D( tNoise, q * vec2( 2.6, 2.3 ) + vec2( a.g * 0.10, - t * 0.9 ) ), hi = texture2D( tNoise, q * 5.0 + vec2( 0.0, - t * 2.0 ) );
  float w = 0.10 + 0.72 * pow( y, 0.8 ), cx = ( a.g - 0.5 ) * 0.7 * smoothstep( 0.0, 0.6, y ), r = abs( x - cx ) / w;
  float body = 1.12 - r * r * 0.9 + ( b.r - 0.5 ) * 1.25 + ( hi.g - 0.5 ) * 0.45, den = smoothstep( 0.05, 0.8, body ) * ( 1.0 - smoothstep( 0.9, 1.75, r ) ) * ( 1.0 - smoothstep( 0.18, 0.72, y + ( a.r - 0.5 ) * 0.16 ) ) * ( 1.0 - smoothstep( 1.25, 1.5, abs( x ) ) );
  float lit = clamp( 0.45 + 0.42 * ( x - cx ) / w * uKeySide.x + ( b.r - 0.5 ) * 1.5 + ( hi.g - 0.5 ) * 0.7, 0.0, 1.0 ); vec3 c = mix( uSmokeDark, uSmokeLit, lit * ( 0.35 + 0.5 * y ) );
  float flick = 0.8 + 0.2 * sin( uTime * 7.3 + seed * 40.0 ) * sin( uTime * 4.1 + seed * 9.0 ); c += vec3( 1.0, 0.32, 0.07 ) * uFire * vS.x * flick * ( exp( - y * 11.0 ) * 1.5 + exp( - y * 30.0 ) * 3.0 ) * ( 0.5 + b.r );
  float alpha = den * mix( 0.95, 0.5, smoothstep( 0.05, 0.8, y ) ), halo = uFire * vS.x * flick * 0.34 * max( exp( - ( x * x * 2.2 + y * y * 26.0 ) ) - 0.03, 0.0 );
  float f = envFogAmount( vRel, cameraPosition.y ) * 0.8; c = mix( c, envFogTint( normalize( vRel ) ), f );
  gl_FragColor = vec4( c * alpha + vec3( 1.0, 0.36, 0.1 ) * halo * ( 1.0 - alpha ), alpha ); if ( alpha + halo <= 0.0 ) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function createHorizon(ctx, sky) {
  const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1, 1, 10).translate(0, 0.5, 0); g.index = p.index; g.setAttribute('position', p.attributes.position); g.instanceCount = COLUMNS.length;
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(COLUMNS.flatMap((c) => c.slice(0, 4))), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(COLUMNS.flatMap((c) => c.slice(4))), 3));
  const u = { tNoise: { value: sky.noise }, envFog: { value: FOG }, uTime: sky.u.uTime, uFire: { value: 0 }, uWind: { value: 0.3 }, uSmokeLit: { value: new THREE.Color() }, uSmokeDark: { value: new THREE.Color() }, uKeySide: { value: new THREE.Vector3(1, 0, 0) } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, side: THREE.DoubleSide }));
  m.name = 'horizonSmoke'; m.frustumCulled = false; m.renderOrder = -50; m.raycast = () => {}; ctx.scene.add(m);
  // flashes: a burst of 1-4 flickers, then a long pause. The rumble arrives `delay` seconds later.
  const pulses = new Float32Array(4); let next = 14, age = 99, n = 0, power = 1; const flashDir = sky.u.uFlashDir.value;
  const api = { mesh: m, u, level: 0, gain: 1,
    trigger() { const az = (Math.random() - 0.5) * 2.1, distance = 2300 + Math.random() * 3800; flashDir.set(Math.sin(az), 0, -Math.cos(az)); age = 0; n = 1 + Math.floor(Math.random() * 4); power = 0.6 + Math.random() * 0.6; for (let i = 0; i < n; i++) pulses[i] = i ? pulses[i - 1] + 0.07 + Math.random() * 0.22 : 0; ctx.bus.emit('horizon:flash', { delay: distance / 343, distance, azimuth: az, power }); },
    update(dt) { if ((next -= dt) < 0) { next = 24 + Math.random() * 60; api.trigger(); } age += dt; let v = 0; if (age < 2) for (let i = 0; i < n; i++) { const a = age - pulses[i]; if (a >= 0) v = Math.max(v, Math.exp(-a * 13) * (1 - 0.18 * i)); } api.level = v * power; sky.u.uFlash.value = api.level * api.gain; } };
  return api;
}
