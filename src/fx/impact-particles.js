// Dust and smoke sprites, solid debris, sparks: three pools, three draw calls.
import * as THREE from 'three';
import { FOG_GLSL } from '../world/sky-fog.js';
import { Pool, U, MOTION, CAPSULE_V, CAPSULE_F, puffAtlas, quad } from './impact-gl.js';

// ---------------------------------------------------------------- dust
/** Lit sprites. Billboards, or (aspect > 0) jets anchored at their foot and pointing along the birth velocity.
 *  Softness is analytic: the sprite fades where it meets the plane it came from, so no depth texture is needed. */
export function createDust(cap) {
  const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), tAtlas = { value: puffAtlas() };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, tPuff: tAtlas, uRes: U.uRes });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 iA, iB, iC, iD, iE, iF, iG; uniform float uTime; uniform vec2 uRes; varying vec2 vP; varying vec4 vCol; varying vec3 vK; varying vec4 vPl; varying vec2 vLit; varying vec2 vRot; varying vec3 vVw;
${MOTION}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 0., 1.);')
      // kicked-up dust has to read through half a kilometre of haze: it takes only part of the fog
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n vFogRel *= .55;')
      .replace('#include <project_vertex>', `
float t = uTime - iA.w, life = iB.w, a = t / max(life, 1e-3); vec4 mvPosition = vec4(0., 0., 10., 1.); gl_Position = vec4(2., 2., 2., 1.); vP = vec2(0.); vCol = vec4(0.); vK = vec3(0.); vPl = vec4(1.); vLit = vec2(0.); vRot = vec2(1., 0.); vVw = vec3(0.);
if (a >= 0. && a < 1.) {
  float gr = 1. - exp(-7. * a), sz = mix(iC.x, iC.y, .86 * gr + .14 * a); vec3 c, off; vec2 q = position.xy; float fade = 1.;
  if (iC.w > 0.) { // jet: shoots up, hangs, sinks back into the plane it left
    vec3 ax = normalize(iB.xyz), w = vec3(iG.x, 0., iG.y); float sp = length(iB.xyz), rise = 1. - exp(-iE.x * t); c = iA.xyz + w * t * .5 - vec3(0., .5 * iE.y * t * t, 0.); vec3 V = normalize(cameraPosition - c), side = cross(ax, V); float sl = length(side); side /= max(sl, 1e-3);
    float len = iC.y * rise; off = ax * (q.y * .5 + .5) * len + side * q.x * iC.y * iC.w * (.35 + .65 * rise); fade = smoothstep(.12, .55, sl); vRot = vec2(1., 0.);
  } else {
    c = iA.xyz + fxMove(iB.xyz, vec3(iG.x, 0., iG.y), iE.x, iE.y, t); float an = iC.z + (fract(iC.z * 7.31) - .5) * 1.1 * gr, cs = cos(an), sn = sin(an); vRot = vec2(cs, sn);
    float px = -(viewMatrix * vec4(c, 1.)).z / (projectionMatrix[1][1] * uRes.y * .5); sz = max(sz, px * 1.4 * min(1., iD.w * 3.)); vec2 r = mat2(cs, sn, -sn, cs) * q * sz;
    off = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * r.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * r.y;
  }
  vec3 W = c + off; mvPosition = viewMatrix * vec4(W, 1.); gl_Position = projectionMatrix * mvPosition; vVw = mvPosition.xyz; vP = q; float cell = iE.z; vK = vec3(cell, a, t); vCol = vec4(iD.rgb, iD.w * fade * smoothstep(.25, 1.1, -mvPosition.z)); vPl = vec4(iF.xyz, dot(iF.xyz, W) - iF.w); vPl.w /= max(.02, (iC.w > 0. ? .05 : .30) * sz); vLit = iG.zw;
}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tPuff; varying vec2 vP; varying vec4 vCol; varying vec3 vK; varying vec4 vPl; varying vec2 vLit; varying vec2 vRot; varying vec3 vVw; float gThin;`)
      .replace('#include <color_fragment>', `
vec2 cuv = vP * .5 + .5; float cl = floor(vK.x + .5); vec4 T = texture2D(tPuff, (vec2(mod(cl, 4.), floor(cl / 4.)) + clamp(cuv, .004, .996)) * .25);
float dn = mix(T.b, T.a, smoothstep(0., .7, vK.y)), th = .34 * pow(vK.y, 1.3), cov = smoothstep(th, th + mix(.55, .85, vK.y), dn); gThin = 1. - cov;
diffuseColor.rgb = vCol.rgb * (.82 + .3 * dn); diffuseColor.a = min(1., cov * vCol.a) * smoothstep(0., 1., vPl.w) * (1. - smoothstep(.55, 1., vK.y)); if (diffuseColor.a < .003) discard;`)
      .replace('#include <normal_fragment_begin>', 'vec2 nn = T.rg * 2. - 1.; nn = mat2(vRot.x, vRot.y, -vRot.y, vRot.x) * nn; vec3 normal = normalize(vec3(nn, sqrt(max(.05, 1. - dot(nn, nn))))); normal = normalize(normal + viewMatrix[1].xyz * .35); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS > 0
{ vec3 L = directionalLights[0].direction, C = directionalLights[0].color * BRDF_Lambert(diffuseColor.rgb); float nl = dot(normal, L), fwd = pow(max(dot(normalize(vVw), L), 0.), 5.);
  // replace the hard terminator by a wrapped one, let thin dust glow against the light, and honour the burst's own shadow probe
  reflectedLight.directDiffuse += C * (vLit.x * (max(0., (nl + .55) / 1.55) * .8 + fwd * (.5 + 1.6 * gThin)) - max(nl, 0.)); }
#endif
{ // lamps, muzzle flash and weapon light shine through the cloud as well
  IncidentLight pL; float thru = .16 + .30 * gThin; vec3 ray = normalize(vVw);
#if NUM_POINT_LIGHTS > 0
  for (int i = 0; i < NUM_POINT_LIGHTS; i ++) { getPointLightInfo(pointLights[i], geometryPosition, pL); reflectedLight.directDiffuse += pL.color * BRDF_Lambert(diffuseColor.rgb) * thru * (1. + 3. * pow(max(dot(ray, pL.direction), 0.), 4.)); }
#endif
#if NUM_SPOT_LIGHTS > 0
  for (int i = 0; i < NUM_SPOT_LIGHTS; i ++) { getSpotLightInfo(spotLights[i], geometryPosition, pL); reflectedLight.directDiffuse += pL.color * BRDF_Lambert(diffuseColor.rgb) * thru * (1. + 3. * pow(max(dot(ray, pL.direction), 0.), 4.)); }
#endif
}`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= vLit.y * (.72 + .28 * dn);');
  };
  return new Pool(quad(), cap, { iA: 4, iB: 4, iC: 4, iD: 4, iE: 4, iF: 4, iG: 4 }, m, { order: 8, name: 'fx:dust' });
}

// ---------------------------------------------------------------- debris
/** Clods, chips, splinters, shards: one jittered solid, scaled per instance. Lands once (time solved at birth), hops, rests, shrinks away. */
export function createDebris(cap) {
  const g = new THREE.BoxGeometry(1.5, 1.5, 1.5); g.deleteAttribute('uv'); // a jittered brick breaks up into chips, splinters and clods alike, depending on its proportions
  const m = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uExpo: U.uExpo, uRes: U.uRes });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 iA, iB, iC, iD, iE, iF; uniform float uTime, uExpo; uniform vec2 uRes; varying vec3 vC; varying vec2 vMt; ${MOTION}
vec3 spin(vec3 p, vec3 k, float a) { float c = cos(a), s = sin(a); return p * c + cross(k, p) * s + k * dot(k, p) * (1. - c); }`)
      .replace('#include <begin_vertex>', `
vec3 transformed = vec3(0., -1e4, 0.); float t = uTime - iA.w; vC = iD.rgb; vMt = vec2(abs(iD.w), iD.w < 0. ? 1. : 0.);
if (t >= 0. && t < iB.w) {
  float tl = iF.y, tf = min(t, tl), k = iF.x; vec3 p = iA.xyz + fxMove(iB.xyz, vec3(0.), k, 9.81, tf), v = fxVel(iB.xyz, vec3(0.), k, 9.81, tf); float an = iE.w * tf;
  if (t > tl) { float up = -v.y * iF.z, th = 2. * up / 9.81, t2 = min(t - tl, th); p += vec3(v.x * .35 * t2, max(0., up * t2 - 4.905 * t2 * t2), v.z * .35 * t2); an += iE.w * .5 * t2; v = t - tl < th ? vec3(v.x * .35, up - 9.81 * t2, v.z * .35) : vec3(0.); }
  vec3 h = fract(sin(vec3(dot(position, vec3(12.9, 78.2, 37.7)), dot(position, vec3(39.3, 11.1, 83.1)), dot(position, vec3(73.1, 52.2, 9.1))) + iC.w * 6.28) * 43758.5);
  vec3 o = spin(position * (.38 + .95 * h) * iC.xyz, iE.xyz, an + iC.w * 9.); float px = distance(p, cameraPosition) / (projectionMatrix[1][1] * uRes.y * .5), r = max(iC.x, max(iC.y, iC.z)); o *= clamp(px * .55 / r, 1., 3.5) * smoothstep(iB.w, iB.w * .88, t);
  float sp = length(v); if (sp > .5) o += v * uExpo * .5 * clamp(dot(o, v) / (sp * r), -1., 1.); transformed = p + o;
}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC; varying vec2 vMt;').replace('#include <color_fragment>', 'diffuseColor.rgb = vC;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMt.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMt.y;');
  };
  const p = new Pool(g, cap, { iA: 4, iB: 4, iC: 4, iD: 4, iE: 4, iF: 4 }, m, { name: 'fx:debris' }); p.mesh.receiveShadow = true; return p;
}

// ---------------------------------------------------------------- sparks
/** Additive exposure streaks, plus round glows (iC.w > 0 = radius). They skip off the floor once. */
export function createSparks(cap) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, uniforms: { uTime: U.uTime, uExpo: U.uExpo, uRes: U.uRes, envFog: U.envFog },
    vertexShader: `attribute vec4 iA, iB, iC, iD; uniform float uTime, uExpo; varying vec4 vS; ${CAPSULE_V} ${MOTION}
vec3 at(float t, out vec3 v) { float k = iD.x, G = 9.81, tl = iD.y; float tf = min(t, tl); vec3 p = iA.xyz + fxMove(iB.xyz, vec3(0.), k, G, tf); v = fxVel(iB.xyz, vec3(0.), k, G, tf); if (t > tl) { float d = t - tl; v = vec3(v.x * .6, -v.y * .38, v.z * .6); p += v * d - vec3(0., .5 * G * d * d, 0.); } return p; }
void main() { float t = uTime - iA.w, a = t / max(iB.w, 1e-3); vS = vec4(0.); if (a < 0. || a >= 1.) { gl_Position = vec4(2., 2., 2., 1.); vCap = vec3(0.); vThin = 0.; vRel = vec3(0.); return; }
  if (iC.w > 0.) { vec3 g = iA.xyz + normalize(cameraPosition - iA.xyz) * iC.w; capsule(g, g + vec3(1e-4), iC.w, 1.); vS = vec4(a, iC.x, iC.y, 1.); return; }
  vec3 v; vec3 A = at(t, v), B = at(max(0., t - uExpo * 1.7), v); capsule(A, B, iC.z, .8); vS = vec4(a, iC.x, iC.y, 0.); }`,
    fragmentShader: `${CAPSULE_F} ${FOG_GLSL} varying vec4 vS;
vec3 hot(float k) { return vec3(1., .10 + .52 * k * k, .012 + .24 * k * k * k) * (.08 + k * k * 1.6); }
void main() { float d = capDist(); if (d > 1.) discard; float a = vS.x, k = clamp(vS.y * (1. - a * .85), 0., 1.), I;
  if (vS.w > .5) { float f = 1. - d; I = f * f * f * 1.2 * (1. - a) * (1. - a); } else I = exp(-d * d * 2.6) * (1. - smoothstep(.6, 1., a)) * vThin;
  gl_FragColor = vec4(hot(k) * vS.z * I * (1. - envFogAmount(vRel, cameraPosition.y)), 1.); }` });
  return new Pool(quad(), cap, { iA: 4, iB: 4, iC: 4, iD: 4 }, m, { order: 12, name: 'fx:sparks' });
}
