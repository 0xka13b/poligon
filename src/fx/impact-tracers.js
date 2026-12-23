// What a bullet looks like in flight: tracer streaks, the trace of disturbed air, and in slow motion the bullet itself with its shock cone.
import * as THREE from 'three';
import { FOG_GLSL } from '../world/sky-fog.js';
import { CALIBERS } from '../data/calibers.js';
import { clamp, smooth } from '../core/math.js';
import { Pool, U, CAPSULE_V, CAPSULE_F, quad } from './impact-gl.js';
const V = () => new THREE.Vector3(), GREEN = new THREE.Color(0.10, 1, 0.16), RED = new THREE.Color(1.55, 0.15, 0.04);
const isGreen = (cal) => cal === '545' || cal === '762x39' || cal === '762s'; // Soviet compositions burn green, NATO ones red

export function createTracers(ctx, root) {
  // --- streaks, rewritten every frame
  const CAP = 160, streakMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, uniforms: { uRes: U.uRes, envFog: U.envFog },
    vertexShader: `attribute vec4 iA, iB, iC; varying vec4 vC; ${CAPSULE_V} void main() { vC = iC; capsule(iB.xyz, iA.xyz, iA.w, 4.); }`,
    fragmentShader: `${CAPSULE_F} ${FOG_GLSL} varying vec4 vC;
void main() { float d = capDist(); if (d > 1.) discard; float u = clamp(vCap.y / max(vCap.z, 1e-3), 0., 1.), tail = vCap.z < .5 ? 1. : mix(.35, 1., u);
  float core = exp(-d * d * 42.), halo = pow(1. - d, 3.) * .13, I = vC.a * tail; vec3 c = vC.rgb;
  gl_FragColor = vec4((mix(c, vec3(1.), .20) * core * 1.0 + c * (halo + exp(-d * d * 9.) * .30)) * I * (1. - .75 * envFogAmount(vRel, cameraPosition.y)), 1.); }` });
  const streaks = new Pool(quad(), CAP, { iA: 4, iB: 4, iC: 4 }, streakMat, { order: 14, name: 'fx:tracers' });

  // --- trace: segments left behind in the air
  const wakeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime: U.uTime, uRes: U.uRes, uSlow: U.uSlow, envFog: U.envFog },
    vertexShader: `attribute vec4 iA, iB, iC; uniform float uTime, uSlow; varying vec4 vW; varying vec2 vL; ${CAPSULE_V}
void main() { bool end = position.x > 0.; float t0 = uTime - iA.w, t1 = uTime - iB.w, t = max(0., end ? t1 : t0); vec3 w = vec3(iC.x, .10 * iC.w, iC.y); float zoom = projectionMatrix[1][1] / 1.376, see = max(uSlow, smoothstep(2.2, 6., zoom)), life = iC.w > .5 ? .9 : .42;
  float r = iC.w > .5 ? .012 + .05 * sqrt(t) : .010 + .055 * sqrt(t); vL = vec2(end ? iB.w : iA.w, t);
  if (see <= .001 || t1 > life || t0 < 0.) { gl_Position = vec4(2., 2., 2., 1.); vCap = vec3(0.); vThin = 0.; vRel = vec3(0.); vW = vec4(0.); return; }
  capsule(iA.xyz + w * t0, iB.xyz + w * max(0., t1), r, 1.5); vW = vec4(iC.z * see * pow(max(0., 1. - t / life), 1.6), iC.w, dot(iA.xyz, vec3(3.1, 5.3, 1.7)), 0.); }`,
    fragmentShader: `${CAPSULE_F} ${FOG_GLSL} varying vec4 vW; varying vec2 vL; uniform float uTime;
void main() { if (vCap.y < 0. || vCap.y > vCap.z) discard; vec3 f = envFogTint(normalize(vRel)); float x = vCap.x + .28 * sin(vL.x * 900. + vW.z) * smoothstep(0., .25, vL.y) + .16 * sin(vL.x * 2300. + vL.y * 30.);
  float A, S; if (vW.y > .5) { A = exp(-x * x * 4.) * .30; S = 1.; } else { float g = exp(-x * x * 5.); S = clamp(x * 2.2, -1., 1.); A = abs(x) * g * .42 + exp(-x * x * 60.) * .07; }
  A *= vW.x * (.35 + .65 * vThin) * smoothstep(1., .75, abs(vCap.x)) * (1. - envFogAmount(vRel, cameraPosition.y)); vec3 c = vW.y > .5 ? f * 1.15 : S > 0. ? f * 1.9 : f * .22; gl_FragColor = vec4(c * A, A); }` });
  const wake = new Pool(quad(), 900, { iA: 4, iB: 4, iC: 4 }, wakeMat, { order: 9, name: 'fx:trace' });

  // --- bullet and shock cone, slow motion only
  const NB = 24, lathe = (pts, n = 18) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
  const rifle = lathe([[0, -2.6], [0.78, -2.6], [1, -1.7], [1, -0.55], [0.985, -0.5], [0.985, -0.38], [1, -0.33], [1, 0.4], [0.93, 1.3], [0.74, 2.3], [0.45, 3.2], [0.16, 3.85], [0, 3.95]]).rotateX(-Math.PI / 2);
  const round = lathe([[0, -1.3], [0.93, -1.3], [1, -1.15], [1, 0.2], [0.93, 0.75], [0.7, 1.25], [0.35, 1.52], [0, 1.6]]).rotateX(-Math.PI / 2), ball = new THREE.SphereGeometry(1, 14, 10);
  const copper = new THREE.MeshStandardMaterial({ color: '#a4714f', metalness: 1, roughness: 0.3, envMapIntensity: 1.2 }), lead = new THREE.MeshStandardMaterial({ color: '#6d6f73', metalness: 1, roughness: 0.55 });
  const inst = (g, mat) => { const m = new THREE.InstancedMesh(g, mat, NB); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.visible = false; m.frustumCulled = false; m.raycast = () => {}; root.add(m); return m; };
  const meshes = { rifle: inst(rifle, copper), pistol: inst(round, copper), shot: inst(ball, lead) };
  const cone = new THREE.CylinderGeometry(0, 1, 1, 40, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), coneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { envFog: U.envFog, uSlow: U.uSlow },
    vertexShader: 'varying vec3 vN, vR; varying float vZ; void main() { vZ = position.z; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vR = w.xyz - cameraPosition; mat3 m = mat3(modelMatrix) * mat3(instanceMatrix); vec3 s = vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])); vN = m * (normal / s); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${FOG_GLSL} varying vec3 vN, vR; varying float vZ; uniform float uSlow; void main() { float e = 1. - abs(dot(normalize(vN), normalize(vR))), k = pow(e, 7.); vec3 f = envFogTint(normalize(vR)); float A = k * .20 * uSlow * (1. - vZ) * smoothstep(1., .55, vZ); float s = step(.72, fract(e * 9.)); gl_FragColor = vec4(mix(f * 1.9, f * .3, s) * A, A); }` });
  const cones = inst(cone, coneMat); cones.renderOrder = 10; root.add(streaks.mesh, wake.mesh);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), s3 = V(), d = V(), a = V(), b = V(), ax = V(), FWD = new THREE.Vector3(0, 0, -1), w = V(), col = new THREE.Color();

  return {
    streaks, wake, meshes, cones,
    update(dt) {
      const B = ctx.ballistics?.active, slow = ctx.timeScale < 1, now = ctx.time; for (const k in meshes) meshes[k].count = 0; cones.count = 0; streaks.head = streaks.high = 0;
      if (!B || !B.length) { streaks.until = -1; for (const k in meshes) meshes[k].visible = false; cones.visible = false; return; }
      const expo = Math.max(dt, ctx.timeScale / 60), eye = ctx.camera.position, px = 1 / (ctx.camera.projectionMatrix.elements[5] * U.uRes.value.y * 0.5), nightGain = ctx.env?.isNight ? 0.5 : 1; let n = 0;
      for (let i = 0; i < B.length; i++) {
        const p = B[i], pos = p.pos ?? p.position, vel = p.vel ?? p.velocity; if (!pos || !vel?.isVector3) continue; const v = vel.length(), prev = p.prev ?? pos, st = p.stats, am = st?.ammo; if (v < 1) continue;
        d.copy(vel).divideScalar(v); const moved = prev.distanceTo(pos), travel = p.travel ?? 1e3, pellets = am?.pellets ?? 1;
        // --- the trace
        if (dt > 0 && moved > 0.01 && pellets < 20 && (slow || travel > 4)) {
          const o = wake.alloc(now + 1), D = wake.data; ctx.env?.windAt?.(pos, now, w); D[o] = prev.x; D[o + 1] = prev.y; D[o + 2] = prev.z; D[o + 3] = now - dt; D[o + 4] = pos.x; D[o + 5] = pos.y; D[o + 6] = pos.z; D[o + 7] = now; D[o + 8] = w.x; D[o + 9] = w.z; D[o + 10] = clamp((v - 180) / 420, 0.25, 1) * (pellets > 1 ? 0.4 : 1); D[o + 11] = p.tracer && travel > 15 ? 1 : 0;
        }
        // --- the light
        const lit = p.tracer ? smooth((travel - 13) / 14) * (1 - smooth((travel - 730) / 70)) : 0;
        if (lit > 0.004 && n < CAP) {
          col.copy(isGreen(st?.caliber) ? GREEN : RED); const straight = !p.bounced || moved < 0.02, L = Math.min(straight ? v * expo : Math.min(v * expo, Math.max(moved, 0.05)), Math.max(0.1, travel - 12)); a.copy(pos); b.copy(pos).addScaledVector(d, -L); let flick = 0.88 + 0.24 * Math.random();
          if (!p.alive && p.alive !== undefined) flick *= 0.8;
          if (p.bounced) { // tumbling: the base points at the eye only part of the time, and the path corkscrews
            const k = now * 95 + i * 2.1; flick *= 0.35 + 0.9 * Math.abs(Math.sin(k)); ax.set(-d.z, 0, d.x).normalize(); const r = 0.05; a.addScaledVector(ax, Math.cos(k * 0.6) * r).y += Math.sin(k * 0.6) * r; b.addScaledVector(ax, Math.cos(k * 0.6 - 1.2) * r).y += Math.sin(k * 0.6 - 1.2) * r;
          }
          const o = streaks.alloc(Infinity), D = streaks.data; D[o] = a.x; D[o + 1] = a.y; D[o + 2] = a.z; D[o + 3] = 0.085; D[o + 4] = b.x; D[o + 5] = b.y; D[o + 6] = b.z; D[o + 7] = 0; D[o + 8] = col.r; D[o + 9] = col.g; D[o + 10] = col.b; D[o + 11] = 58 * lit * flick * nightGain / Math.max(0.4, ctx.env?.exposure ?? 1); n++;
        }
        // --- the bullet
        if (slow && n < CAP) {
          const id = st?.ammoId, m = pellets > 1 ? meshes.shot : st?.caliber === '9mm' || st?.caliber === '45' || st?.caliber === '357' || id === 'slug' ? meshes.pistol : meshes.rifle; if (m.count >= NB) continue;
          let r = (CALIBERS[st?.caliber]?.dims.br ?? 0.0039) * (id === 'buck' ? 0.45 : id === 'bird' ? 0.15 : 1); const dist = pos.distanceTo(eye); r = Math.max(r, Math.min(r * 4, dist * px * 1.3));
          q.setFromUnitVectors(FWD, d); const spin = now * 900; q2.setFromAxisAngle(FWD, spin); if (p.bounced || (p.touches ?? 0) > 0) { ax.set(Math.sin(i * 7.1), 1, Math.cos(i * 3.3)).normalize(); q.multiply(s_(ax, now * 210)); } q.multiply(q2);
          m.setMatrixAt(m.count++, M.compose(pos, q, s3.setScalar(r)));
          if (v > 345 && pellets === 1 && !p.bounced) { const len = 0.55, h = len * Math.tan(Math.asin(340 / v)); q.setFromUnitVectors(FWD, d); cones.setMatrixAt(cones.count++, M.compose(pos, q, s3.set(h, h, len))); }
        }
      }
      for (const k in meshes) { const m = meshes[k]; m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; } cones.visible = cones.count > 0; if (cones.count) cones.instanceMatrix.needsUpdate = true; streaks.until = n ? Infinity : -1;
    },
    clear() { streaks.clear(); wake.clear(); for (const k in meshes) { meshes[k].count = 0; meshes[k].visible = false; } cones.count = 0; cones.visible = false; },
  };
  function s_(axis, ang) { return qt.setFromAxisAngle(axis, ang); }
}
const qt = new THREE.Quaternion();
