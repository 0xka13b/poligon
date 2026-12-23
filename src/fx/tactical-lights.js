/**
 * Weapon light and laser. createTacticalLights(ctx) -> {update(dt), spot, laser}. Create once at boot, BEFORE the first frame: it adds lights.
 * Call update after handling.update and ctx.viewmodel.update (it reads the anchors of the finished gun pose).
 *   light   one SpotLight with a procedural cookie and shadows, a weak bounce light where the beam lands, in-scattering in the air
 *   laser   camera-facing beam ribbon + speckled dot at the raycast hit
 * Everything optical lives on layer 0 so world geometry hides it and the gun is drawn over it.
 */
import * as THREE from 'three';
import { clamp, damp, smooth, noise1 } from '../core/math.js';
import { ATTACHMENTS } from '../data/attachments.js';

const HALF = 33 * Math.PI / 180, TAN = Math.tan(HALF), RANGE = 160, POWER = 120, SETBACK = 0.12;
/** per time of day: air = scattering of the light beam, beam = laser visibility in the air, dot = laser dot radiance, gain = light power */
const AIR = { overcast: { air: 0.00015, beam: 0.05, dot: 26, gain: 1 }, golden: { air: 0.00025, beam: 0.09, dot: 26, gain: 1 }, dusk: { air: 0.0004, beam: 0.55, dot: 16, gain: 1.3 }, night: { air: 0.00034, beam: 0.5, dot: 9, gain: 1.1 } };
/** angular intensity of the reflector: hotspot, corona, spill with a soft rim (radians) */
const profile = (a) => { const d = a * 180 / Math.PI; return 0.76 * Math.exp(-((d / 3.6) ** 2)) + 0.17 * Math.exp(-((d / 9.5) ** 2)) + 0.045 * (1 - smooth((d - 24) / 6)) + 0.012 * Math.exp(-(((d - 25.5) / 1.6) ** 2)); };
const PROFILE = /* glsl */`float beamProfile( float c ) { float d = degrees( acos( clamp( c, -1.0, 1.0 ) ) ); return 0.76 * exp( - d * d / 13.0 ) + 0.17 * exp( - d * d / 90.0 ) + 0.045 * ( 1.0 - smoothstep( 24.0, 30.0, d ) ); }`;

function cookie(N = 512) {
  const d = new Uint8Array(N * N * 4), enc = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
    const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1, r = Math.hypot(u, v), a = Math.atan(r * TAN), q = Math.atan2(v, u), deg = a * 180 / Math.PI;
    // orange-peel reflector: faint rays and rings, a cooler rim to the spill
    const w = profile(a) * (1 + 0.05 * Math.sin(q * 5 + 0.7) * smooth(deg / 8) + 0.035 * Math.sin(deg * 1.9) * smooth((deg - 4) / 4) + 0.03 * Math.sin(q * 13 + deg * 0.3) * smooth((deg - 8) / 8)), cool = smooth((deg - 3) / 20), dither = Math.random() - 0.5;
    d[i] = clamp(enc(w * (1 - 0.13 * cool)) + dither, 0, 255); d[i + 1] = clamp(enc(w * (1 - 0.04 * cool)) + dither, 0, 255); d[i + 2] = clamp(enc(w * (0.90 + 0.12 * cool)) + dither, 0, 255); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.name = 'light cookie'; t.needsUpdate = true; return t;
}
const NOISE = /* glsl */`
float h31( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float vnoise( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec2 e = vec2( 0.0, 1.0 );
  return mix( mix( mix( h31( i ), h31( i + e.yxx ), f.x ), mix( h31( i + e.xyx ), h31( i + e.yyx ), f.x ), f.y ), mix( mix( h31( i + e.xxy ), h31( i + e.yxy ), f.x ), mix( h31( i + e.xyy ), h31( i + e.yyy ), f.x ), f.y ), f.z ); }`;
const additive = (o) => new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, ...o });

/** light scattered by haze and dust: equi-angular march round the lamp, so twelve samples are enough for a 1/d^2 beam */
function airMaterial() {
  return additive({
    side: THREE.BackSide, depthTest: false, uniforms: { uInv: { value: new THREE.Matrix4() }, uK: { value: 0 }, uTime: { value: 0 }, uLen: { value: 20 }, uPlane: { value: new THREE.Vector4(0, 0, 0, 0) }, uWind: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
uniform mat4 uInv; uniform float uK, uTime, uLen; uniform vec4 uPlane; uniform vec3 uWind; varying vec3 vW;
${NOISE}${PROFILE}
void main() {
  vec3 dw = normalize( vW - cameraPosition ), o = ( uInv * vec4( cameraPosition, 1.0 ) ).xyz, d = ( uInv * vec4( dw, 0.0 ) ).xyz;
  float a = 0.05, b = 40.0, iz = 1.0 / ( abs( d.z ) < 1e-4 ? 1e-4 : d.z ), t0 = ( - 0.02 - o.z ) * iz, t1 = ( - uLen - o.z ) * iz; a = max( a, min( t0, t1 ) ); b = min( b, max( t0, t1 ) );
  float pn = dot( uPlane.xyz, dw ); if ( pn < -1e-3 ) b = min( b, - ( dot( uPlane.xyz, cameraPosition ) + uPlane.w ) / pn ); // the surface the beam lands on
  if ( b <= a ) discard;
  float c = - dot( o, d ), D = max( length( o + d * c ), 0.012 ), A = atan( ( a - c ) / D ), B = atan( ( b - c ) / D ), j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), s = 0.0;
  for ( int i = 0; i < 12; i ++ ) {
    float t = c + D * tan( mix( A, B, ( float( i ) + j ) / 12.0 ) ); vec3 p = o + d * t, w = cameraPosition + dw * t - uWind * uTime; float r = length( p );
    float dust = 0.45 + 0.75 * vnoise( w * 2.1 ) * vnoise( w * 5.3 + 7.0 ) * 2.2; s += beamProfile( - p.z / r ) * dust * exp( - r * 0.05 ) * smoothstep( 0.0, 0.40, r );
  }
  s *= ( B - A ) / ( 12.0 * D );
  gl_FragColor = vec4( vec3( 0.95, 0.98, 1.0 ) * min( s * uK, 1.6 ), 1.0 );
}` });
}
/** ribbon between two world points, at least 1.6 px wide and dimmed by the same factor, so it neither aliases nor grows with distance */
function beamMaterial() {
  return additive({
    side: THREE.DoubleSide, uniforms: { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2(1, 1) }, uK: { value: 0 }, uTime: { value: 0 }, uLen: { value: 1 }, uColor: { value: new THREE.Color(ATTACHMENTS.tactical.laser.laser) } },
    vertexShader: /* glsl */`
uniform vec3 uA, uB; uniform vec2 uRes; varying float vX, vDim, vT;
void main() {
  vec3 a = ( viewMatrix * vec4( uA, 1.0 ) ).xyz, b = ( viewMatrix * vec4( uB, 1.0 ) ).xyz; float ca = 0.0; if ( a.z > -0.12 ) { ca = clamp( ( -0.12 - a.z ) / ( b.z - a.z ), 0.0, 1.0 ); a = mix( a, b, ca ); }
  float k = position.y * position.y * position.y; vec3 p = mix( a, b, k ); vT = mix( ca, 1.0, k ); // vertices packed towards the gun, where perspective changes fastest
  vec4 A = projectionMatrix * vec4( a, 1.0 ), B = projectionMatrix * vec4( b, 1.0 ), P = projectionMatrix * vec4( p, 1.0 ); vec2 dir = ( B.xy / B.w - A.xy / A.w ) * uRes; dir = length( dir ) < 1e-4 ? vec2( 0.0, 1.0 ) : normalize( dir );
  float px = 0.0022 * projectionMatrix[ 1 ][ 1 ] * 0.5 * uRes.y / P.w, w = max( px, 0.8 ); vDim = min( 1.0, px / w * 1.6 + 0.10 ); vX = position.x;
  P.xy += vec2( - dir.y, dir.x ) * position.x * w * 2.6 / uRes * 2.0 * P.w; gl_Position = P;
}`,
    fragmentShader: /* glsl */`
uniform float uK, uTime, uLen; uniform vec3 uColor; varying float vX, vDim, vT;
float h( float n ) { return fract( sin( n * 127.1 ) * 43758.5453 ); }
void main() {
  float s = vT * uLen, x = vX * 2.6, core = exp( - x * x * 1.7 );
  // motes crossing the beam: short sparks that live a fraction of a second, plus slow drifts of thicker air
  float c = floor( s * 26.0 ), e = floor( uTime * 7.0 + h( c ) * 9.0 ), mote = step( 0.93, h( c + e * 3.7 ) ) * exp( - 26.0 * pow( fract( s * 26.0 ) - 0.5, 2.0 ) ) * sin( 3.1416 * fract( uTime * 7.0 + h( c ) * 9.0 ) );
  float haze = 0.62 + 0.25 * sin( s * 1.7 - uTime * 0.6 ) * sin( s * 0.63 + uTime * 0.31 ) + 0.13 * sin( s * 5.1 + uTime );
  gl_FragColor = vec4( uColor * uK * vDim * core * ( haze + 5.0 * mote ) * exp( - s * 0.012 ), 1.0 );
}` });
}
/** laser speckle: grains that boil as the hand trembles, blown-out core, scattered skirt */
function dotMaterial() {
  return additive({
    uniforms: { uP: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3(0, 1, 0) }, uRes: { value: new THREE.Vector2(1, 1) }, uR: { value: 0.004 }, uK: { value: 0 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(ATTACHMENTS.tactical.laser.laser) } },
    vertexShader: /* glsl */`
uniform vec3 uP, uN; uniform vec2 uRes; uniform float uR; varying vec2 vQ; varying float vDim;
void main() {
  vec3 v = ( viewMatrix * vec4( uP, 1.0 ) ).xyz, n = normalize( ( viewMatrix * vec4( uN, 0.0 ) ).xyz ); float pix = - v.z / ( projectionMatrix[ 1 ][ 1 ] * 0.5 * uRes.y ), r = max( uR, pix * 1.5 ); vDim = mix( 1.0, 0.55, smoothstep( 1.0, 4.0, r / uR ) );
  // the spot lies on the surface: squash it along the tilt, but never thinner than a pixel or so
  vec2 t = n.xy; float l = length( t ), f = max( abs( n.z ), 0.30 ); t = l > 1e-3 ? t / l : vec2( 1.0, 0.0 ); vQ = position.xy * 7.0; vec2 q = vQ * r, e = t * dot( q, t ) * f + ( q - t * dot( q, t ) );
  v.xy += e; v *= 1.0 - min( 0.04, 0.012 + 0.02 / max( - v.z, 0.3 ) ); gl_Position = projectionMatrix * vec4( v, 1.0 );
}`,
    fragmentShader: /* glsl */`
uniform float uK, uTime; uniform vec3 uColor; varying vec2 vQ; varying float vDim; ${NOISE}
void main() {
  float r = length( vQ ), core = exp( - r * r * 0.9 ), skirt = 0.030 * exp( - r * 0.75 ) + 0.006 * exp( - r * 0.32 ); float g = vnoise( vec3( vQ * 2.6, uTime * 11.0 ) ), sp = smoothstep( 0.30, 0.85, g ) * 1.9 + 0.25;
  float edge = 1.0 - smoothstep( 5.2, 6.9, r ); vec3 c = uColor * ( core * sp + skirt * ( 0.5 + sp ) ) + vec3( 0.55, 0.6, 0.5 ) * core * core * sp * 0.45; gl_FragColor = vec4( c * uK * vDim * edge, 1.0 );
}` });
}

export function createTacticalLights(ctx) {
  const { scene, bus } = ctx, V = () => new THREE.Vector3(), pos = V(), dir = V(), tip = V(), aim = V(), scl = V(), vp = new THREE.Vector4(), q = new THREE.Quaternion(), wind = V();
  const spot = new THREE.SpotLight('#fffaf0', 0, RANGE, HALF, 0.12, 1.65); spot.name = 'weapon light'; spot.layers.enable(1); spot.map = cookie(); spot.castShadow = true;
  const S = spot.shadow; S.mapSize.set(1024, 1024); S.camera.near = 0.22; S.bias = -0.0006; S.normalBias = 0.012; S.radius = 1.6; S.autoUpdate = false; S.needsUpdate = true; scene.add(spot, spot.target);
  const bounce = new THREE.PointLight('#fff4e2', 0, 9, 1.6); bounce.name = 'weapon light bounce'; bounce.layers.enable(1); scene.add(bounce);
  const mesh = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = order; o.raycast = () => {}; o.castShadow = o.receiveShadow = false; scene.add(o); return o; };
  const coneGeo = new THREE.ConeGeometry(Math.tan(HALF * 0.94), 1, 28, 1); coneGeo.translate(0, -0.5, 0); coneGeo.rotateX(Math.PI / 2); // apex at the origin, opening along -Z
  const ribbon = new THREE.PlaneGeometry(2, 1, 1, 24); ribbon.translate(0, 0.5, 0);
  const air = mesh(coneGeo, airMaterial(), 30), beam = mesh(ribbon, beamMaterial(), 31), dot = mesh(new THREE.PlaneGeometry(2, 2), dotMaterial(), 32); air.name = 'light beam'; beam.name = 'laser beam'; dot.name = 'laser dot';
  for (const o of [beam, dot]) o.onBeforeRender = function (r) { r.getCurrentViewport(vp); this.material.uniforms.uRes.value.set(vp.z, vp.w); this.material.uniformsNeedUpdate = true; };

  let kL = 0, kZ = 0, since = 9, frame = 0, level = 0, near = 0, hitL = null, tame = 1, time = 0, model = null, lit = false, lasing = false; const plane = new THREE.Plane();
  // The gun sits centimetres from its own lamp, where 1/d^2 explodes; the camera would clip. In the gun pass only a trace of the spill is left.
  const before = scene.onBeforeRender; scene.onBeforeRender = function (r, s, cam, ...a) { before?.call(this, r, s, cam, ...a); spot.intensity = cam.layers.mask & 1 ? level : level * 0.0016; bounce.intensity = near; };
  bus.on('light:toggle', ({ on }) => { lit = on; since = 0; hitL = null; }); bus.on('laser:toggle', ({ on }) => { lasing = on; });

  const T = {
    spot, bounce, air, beam, dot, /** last laser hit distance in metres, or null */ laserDistance: null, power: 1,
    update(dt) {
      time += dt; since += dt; frame++; const h = ctx.handling, m = ctx.viewmodel?.model, tac = m?.tactical, live = ctx.state !== 'gunsmith', P = AIR[ctx.env?.preset] ?? AIR.overcast, nvg = ctx.settings?.data?.cameraMode === 'nvg'; if (m !== model) { model = m; hitL = null; }
      lit = h ? h.lightOn : lit; lasing = h ? h.laserOn : lasing; const wantL = lit && live && tac?.light ? 1 : 0, wantZ = lasing && live && tac?.laser ? 1 : 0;
      // LED: instant on with a tiny driver overshoot, short afterglow of the phosphor
      if (!live) kL = kZ = 0; // the gunsmith runs with dt = 0, nothing would fade
      kL = wantL ? 1 + 0.18 * Math.exp(-since * 22) : damp(kL, 0, 45, dt); if (kL < 2e-3) kL = 0; kZ = damp(kZ, wantZ, wantZ ? 60 : 90, dt); if (kZ < 2e-3) kZ = 0; tac?.setOn?.(kL, kZ);
      level = near = 0; air.visible = beam.visible = dot.visible = false; T.laserDistance = null;
      if (kL && tac?.light) {
        tac.light.updateWorldMatrix(true, false); tac.light.matrixWorld.decompose(pos, q, scl); dir.set(0, 0, -1).applyQuaternion(q);
        spot.position.copy(pos).addScaledVector(dir, -SETBACK); spot.target.position.copy(pos).addScaledVector(dir, 10); level = POWER * P.gain * T.power * kL; S.needsUpdate = true;
        if (!hitL || frame % 3 === 0) hitL = ctx.world?.raycast(pos, dir, 60) ?? { distance: 60, normal: null };
        tame = damp(tame, clamp(0.25 + hitL.distance / 9, 0.3, 1), 7, dt); level *= tame; // the eye stops down for a close wall; the exposure meter alone is too slow
        const d = hitL.distance; if (hitL.normal) { bounce.position.copy(hitL.point).addScaledVector(hitL.normal, 0.35 + 0.12 * d); near = 0.05 * level * Math.max(0.15, -hitL.normal.dot(dir)) / (1 + d * d * 0.16); }
        const U = air.material.uniforms, L = clamp(hitL.normal ? d + 1.5 : 26, 1, 26); air.visible = P.air > 0; air.position.copy(pos); air.quaternion.copy(q); air.scale.setScalar(L); air.updateMatrixWorld(); U.uInv.value.compose(pos, q, scl.set(1, 1, 1)).invert(); U.uLen.value = L; U.uK.value = level * P.air * (nvg ? 1.6 : 1); U.uTime.value = time;
        if (hitL.normal) { plane.setFromNormalAndCoplanarPoint(hitL.normal, hitL.point); U.uPlane.value.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); } else U.uPlane.value.set(0, 0, 0, 0);
        if (ctx.env?.windAt) { ctx.env.windAt(pos, 0, wind); U.uWind.value.set(wind.x * 0.12, 0.03, wind.z * 0.12); } // constant drift: a changing speed times a growing clock would jump
      }
      if (kZ && tac?.laser) {
        tac.laser.updateWorldMatrix(true, false); tac.laser.matrixWorld.decompose(tip, q, scl); dir.set(0, 0, -1).applyQuaternion(q); const hit = ctx.world?.raycast(tip, dir, 900) ?? null, d = hit ? hit.distance : 400; aim.copy(tip).addScaledVector(dir, d);
        const flick = 1 + 0.05 * noise1(time * 23, 4), B = beam.material.uniforms; B.uA.value.copy(tip); B.uB.value.copy(aim); B.uLen.value = d; B.uTime.value = time; B.uK.value = P.beam * kZ * flick * (nvg ? 5 : 1); beam.visible = B.uK.value > 0.002; 
        if (hit) { const D = dot.material.uniforms; T.laserDistance = d; D.uP.value.copy(hit.point).addScaledVector(hit.normal, 0.002); D.uN.value.copy(hit.normal); D.uR.value = 0.0028 + 0.00028 * d; D.uTime.value = time; D.uK.value = P.dot * kZ * flick * (1 + 0.10 * noise1(time * 61, 2)) / (1 + d * 0.006) * (hit.surface === 'glass' || hit.surface === 'water' ? 0.35 : 1);  dot.visible = true; }
      }
    },
  };
  return T;
}
