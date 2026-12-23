// Pooled effects for breakables: liquid droplets, wet splats, water streams, fire/smoke/gas puffs, one shared flash light.
import * as THREE from 'three';
import { splatTexture } from './breakables-geo.js';
const V = () => new THREE.Vector3(), rnd = (a, b) => a + (b - a) * Math.random(), UP = V().set(0, 1, 0);

export function createFx(ctx, S, region, warm = []) {
  const root = new THREE.Group(); root.name = 'breakablesFx'; ctx.world.root.add(root); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(), p = V(), n = V(), t = V(), col = new THREE.Color();
  const inst = (g, mat, cap, shadow = false) => { const o = new THREE.InstancedMesh(g, mat, cap); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.boundingSphere = region.clone(); o.castShadow = shadow; o.count = 0; root.add(o); warm.push(o); return o; };
  const setColor = (o, i, c) => { o.setColorAt(i, c); o.instanceColor.needsUpdate = true; };

  // --- splats: wet marks that dry out
  const SP = 260, spGeo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), cell = new THREE.InstancedBufferAttribute(new Float32Array(SP * 3), 3); spGeo.setAttribute('iCell', cell);
  const spMat = new THREE.MeshStandardMaterial({ alphaMap: splatTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 0.16 });
  spMat.onBeforeCompile = (h) => { h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iCell; varying float vWet;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vAlphaMapUv = uv * .5 + iCell.xy; vWet = iCell.z;'); h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWet;').replace('#include <alphamap_fragment>', 'diffuseColor.a *= texture2D(alphaMap, vAlphaMapUv).a * vWet;'); };
  const splats = inst(spGeo, spMat, SP), spLife = new Float32Array(SP); splats.receiveShadow = true; splats.renderOrder = 1; let spi = 0;
  setColor(splats, 0, col.set('#fff')); const fx = { root };
  fx.splat = (pos, nor, size, color, alpha = 0.6) => { const i = spi; spi = (spi + 1) % SP; splats.count = Math.max(splats.count, i + 1); q.setFromUnitVectors(t.set(0, 0, 1), nor); q.multiply(new THREE.Quaternion().setFromAxisAngle(t, Math.random() * 6.28)); m.compose(p.copy(pos).addScaledVector(nor, 0.0015 + (i % 13) * 0.00012), q, s.set(size * rnd(0.8, 1.3), size, 1)); splats.setMatrixAt(i, m); splats.instanceMatrix.needsUpdate = true; setColor(splats, i, col.copy(color).multiplyScalar(0.42)); cell.setXYZ(i, (Math.random() * 2 | 0) / 2, (Math.random() * 2 | 0) / 2, alpha); cell.needsUpdate = true; spLife[i] = 40; };

  // --- droplets
  const DR = 520, drMat = new THREE.MeshStandardMaterial({ roughness: 0.08, metalness: 0, transparent: true, opacity: 0.7 }), drops = inst(new THREE.IcosahedronGeometry(1, 1), drMat, DR), D = Array.from({ length: DR }, () => ({ on: false, p: V(), v: V(), r: 0, c: new THREE.Color(), a: 0.6, life: 0 })); setColor(drops, 0, col); drops.count = DR; let di = 0, dLive = 0; m.makeScale(0, 0, 0); for (let i = 0; i < DR; i++) drops.setMatrixAt(i, m); drops.visible = false;
  fx.drop = (pos, vel, r, color, wet = 0.6) => { const o = D[di]; di = (di + 1) % DR; if (!o.on) dLive++; o.on = true; o.p.copy(pos); o.v.copy(vel); o.r = r; o.c.copy(color); o.a = wet; o.life = 2.5; o.dirty = true; };
  /** burst of liquid: cone along dir mixed with a sphere */
  const bv = V(); fx.splash = (pos, dir, color, count, speed, { r = 0.004, wet = 0.6, spread = 0.7, rad = 0.02 } = {}) => { for (let i = 0; i < count; i++) { bv.set(rnd(-1, 1), rnd(-0.6, 1.2), rnd(-1, 1)).normalize(); p.copy(pos).addScaledVector(bv, rad * Math.random()); bv.multiplyScalar(spread).addScaledVector(dir, 1 - spread * 0.5).multiplyScalar(speed * rnd(0.25, 1.25)); fx.drop(p, bv, r * rnd(0.35, 1.5) ** 1.4, color, wet); } };
  function updateDrops(dt) {
    drops.visible = dLive > 0; if (!dLive || dt <= 0) return;
    for (let i = 0; i < DR; i++) { const o = D[i]; if (!o.on) continue; if (o.dirty) { o.dirty = false; setColor(drops, i, o.c); } o.v.y -= 9.81 * dt; o.v.multiplyScalar(1 - Math.min(0.9, 0.012 * dt / o.r)); o.p.addScaledVector(o.v, dt); o.life -= dt; let end = o.life <= 0; const d = S.probe(o.p, 0.001, n);
      if (d > 0) { end = true; if (o.r > 0.0022 && Math.random() < 0.55) { o.p.addScaledVector(n, d - 0.001); fx.splat(o.p, n, o.r * rnd(9, 20), o.c, o.a); } }
      if (end) { o.on = false; dLive--; m.makeScale(0, 0, 0); } else { const v = o.v.length(), st = 1 + Math.min(3.5, v * 0.45); q.setFromUnitVectors(UP, t.copy(o.v).divideScalar(v || 1)); m.compose(o.p, q, s.set(o.r / Math.sqrt(st), o.r * st, o.r / Math.sqrt(st))); } drops.setMatrixAt(i, m); }
    drops.instanceMatrix.needsUpdate = true;
  }

  // --- streams: one tube bent along its ballistic arc in the vertex shader
  const ST = 28, stGeo = new THREE.InstancedBufferGeometry().copy(new THREE.CylinderGeometry(1, 1, 1, 7, 22, true)), aP = new THREE.InstancedBufferAttribute(new Float32Array(ST * 4), 4), aV = new THREE.InstancedBufferAttribute(new Float32Array(ST * 4), 4), uT = { value: 0 }; stGeo.setAttribute('iP', aP); stGeo.setAttribute('iV', aV);
  const stMat = new THREE.MeshStandardMaterial({ color: '#93a3a8', roughness: 0.05, transparent: true, opacity: 0.5, depthWrite: false });
  stMat.onBeforeCompile = (h) => { h.uniforms.uT = uT; h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iP, iV; uniform float uT;')
    .replace('#include <beginnormal_vertex>', `float sk = position.y + .5, st = sk * iV.w; vec3 tg = normalize(iV.xyz + vec3(0., -9.81 * st, 0.)); vec3 sx = normalize(cross(tg, vec3(.13, .2, .97))), sz = cross(sx, tg); vec3 objectNormal = normalize(sx * normal.x + sz * normal.z);`)
    .replace('#include <begin_vertex>', `float wob = 1. + (.18 + .5 * sk) * sin(st * 95. - uT * 60. + iP.x * 40.) * (.4 + .6 * sin(st * 41. - uT * 27.)); vec3 transformed = iP.xyz + iV.xyz * st + vec3(0., -4.905 * st * st, 0.) + (sx * position.x + sz * position.z) * iP.w * wob * (1. - .25 * sk);`); };
  const streams = inst(stGeo, stMat, ST); m.identity(); for (let i = 0; i < ST; i++) streams.setMatrixAt(i, m); streams.instanceMatrix.needsUpdate = true; streams.renderOrder = 3; let stn = 0;
  fx.beginStreams = () => { stn = 0; }; const jp = V();
  fx.stream = (pos, vel, r) => { if (stn >= ST) return; let T = 0.02; for (; T < 1.2; T += 0.02) { jp.copy(pos).addScaledVector(vel, T); jp.y -= 4.905 * T * T; if (S.probe(jp, 0, n) > 0) break; } aP.setXYZW(stn, pos.x, pos.y, pos.z, r); aV.setXYZW(stn, vel.x, vel.y, vel.z, T); stn++; if (Math.random() < 0.35) { bv.set(rnd(-0.7, 0.7), rnd(0.5, 1.5), rnd(-0.7, 0.7)); fx.drop(jp.addScaledVector(n, 0.004), bv, rnd(0.0012, 0.003), WATER, 0.35); } if (Math.random() < 0.04) fx.splat(jp, n, rnd(0.08, 0.2), WATER, 0.3); };
  fx.endStreams = () => { streams.count = stn; streams.visible = stn > 0; if (stn) aP.needsUpdate = aV.needsUpdate = true; };
  const WATER = fx.WATER = new THREE.Color('#8f9b9c');

  // --- puffs: lit billboards; kind 0 smoke, 1 fire, 2 cold gas/dust
  const PF = 130, pfGeo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2)), aA = new THREE.InstancedBufferAttribute(new Float32Array(PF * 4), 4); pfGeo.setAttribute('iA', aA);
  const pfMat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
  pfMat.onBeforeCompile = (h) => {
    h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA; varying vec4 vA; varying vec2 vP; varying float vG;')
      .replace('#include <beginnormal_vertex>', 'vA = iA; vP = position.xy; vec3 objectNormal = vec3(0., 1., 0.);').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz * .7 + vec3(position.xy * .5, .45));')
      .replace('#include <project_vertex>', 'vec3 cW = instanceMatrix[3].xyz; float sz = length(instanceMatrix[0].xyz), an = iA.z * 6.28 + iA.x * (iA.z - .5) * 1.4; vec2 rq = mat2(cos(an), sin(an), -sin(an), cos(an)) * position.xy * sz; vec4 mvPosition = viewMatrix * modelMatrix * vec4(cW, 1.); mvPosition.xy += rq; vG = (cW.y + viewMatrix[1][0] * rq.x + viewMatrix[1][1] * rq.y) / (.45 * sz + .02); gl_Position = projectionMatrix * mvPosition;');
    h.fragmentShader = h.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vA; varying vec2 vP; varying float vG;
float h2(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
float fb(vec2 p){ return n2(p) * .5 + n2(p * 2.1 + 3.) * .28 + n2(p * 4.3 + 7.) * .15 + n2(p * 9.1) * .07; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float age = vA.x, r = length(vP), sd = vA.z * 37.; float no = fb(vP * (1.5 + vA.y * .3) + sd + vec2(0., -age * .8)); float body = smoothstep(1., .2, r * 1.12 + (no - .5) * 1.7) * smoothstep(1., .7, r);
  float hot = 0.; if (vA.y > .5 && vA.y < 1.5) { hot = clamp(1.25 - age * 2.1 + (no - .5) * 1.7 - r * .55, 0., 1.); diffuseColor.rgb = mix(vec3(.05, .045, .04), vec3(.11, .1, .09), no); }
  diffuseColor.a = body * vA.w * smoothstep(0., 1., vG) * smoothstep(0., .06, age) * (1. - smoothstep(.45, 1., age));  if (diffuseColor.a < .004) discard;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += (vec3(1., .16, .02) * pow(hot, 1.3) * 5. + vec3(1., .52, .14) * pow(hot, 3.) * 13. + vec3(1., .85, .6) * pow(hot, 8.) * 16.);');
  };
  const puffs = inst(pfGeo, pfMat, PF), F = Array.from({ length: PF }, () => ({ on: false, p: V(), v: V(), c: new THREE.Color(), s0: 0.1, s1: 1, life: 1, t: 0, a: 1, kind: 0, seed: 0, rise: 0 })); setColor(puffs, 0, col); puffs.renderOrder = 6; let pi = 0, pLive = 0;
  fx.puff = (pos, vel, { s0 = 0.1, s1 = 0.6, life = 1, a = 0.6, kind = 0, color = '#8a857c', rise = 0.3, delay = 0 } = {}) => { const o = F[pi]; pi = (pi + 1) % PF; if (!o.on) pLive++; o.on = true; o.p.copy(pos); o.v.copy(vel); o.c.set(color); Object.assign(o, { s0, s1, life, a, kind, rise, t: -delay, seed: Math.random() }); };
  function updatePuffs(dt) {
    puffs.visible = pLive > 0; if (!pLive) return; let k = 0; const w = ctx.env?.windAt?.(region.center, ctx.time);
    for (const o of F) { if (!o.on) continue; o.t += dt; if (o.t >= o.life) { o.on = false; pLive--; continue; } if (o.t < 0) continue; const a = o.t / o.life; o.v.multiplyScalar(Math.exp(-(o.kind === 2 ? 3 : 2.6) * dt)); o.v.y += o.rise * dt * 2.6; if (w) { o.v.x += w.x * dt * 0.9; o.v.z += w.z * dt * 0.9; } o.p.addScaledVector(o.v, dt); const sz = o.s0 + (o.s1 - o.s0) * (1 - (1 - a) ** 2.6); m.makeScale(sz, sz, sz); m.setPosition(o.p); puffs.setMatrixAt(k, m); puffs.setColorAt(k, o.c); aA.setXYZW(k, a, o.kind, o.seed, o.a); k++; }
    puffs.count = k; puffs.instanceMatrix.needsUpdate = aA.needsUpdate = puffs.instanceColor.needsUpdate = true;
  }
  const light = new THREE.PointLight('#ff9a4a', 0, 26, 1.8); light.layers.enable(1); light.position.copy(region.center); ctx.scene.add(light); let flash = 0; fx.glow = 0; fx.glowPos = V();
  const v = V();
  fx.explosion = (pos, k = 1) => {
    flash = 1; light.position.copy(pos).y += 0.5;
    for (let i = 0; i < 26; i++) { v.set(rnd(-1, 1), rnd(-0.15, 1.3), rnd(-1, 1)).normalize().multiplyScalar(rnd(2, 8.5) * k); fx.puff(p.copy(pos).addScaledVector(v, 0.03), v, { s0: 0.22 * k, s1: rnd(0.8, 1.7) * k, life: rnd(0.7, 1.5), a: 1, kind: 1, rise: 2.4 }); }
    for (let i = 0; i < 16; i++) { v.set(rnd(-1, 1), rnd(0.2, 1.6), rnd(-1, 1)).multiplyScalar(2.4 * k); fx.puff(p.copy(pos), v, { s0: 0.5 * k, s1: rnd(1.6, 3) * k, life: rnd(3, 6.5), a: 0.62, kind: 0, color: '#2c2926', rise: 1.1, delay: rnd(0.12, 0.4) }); }
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; v.set(Math.cos(a), 0.05, Math.sin(a)).multiplyScalar(rnd(5, 8) * k); fx.puff(p.copy(pos).setY(S.ground(pos.x, pos.z) + 0.15), v, { s0: 0.2, s1: rnd(0.9, 1.5) * k, life: rnd(1.2, 2.4), a: 0.4, kind: 2, color: '#8d7c62', rise: 0.12 }); }
  };
  fx.update = (dt) => { uT.value = ctx.time; updateDrops(dt); updatePuffs(dt); flash = Math.max(0, flash - dt / 0.55); if (flash <= 0 && fx.glow > 0) light.position.copy(fx.glowPos); light.intensity = flash * flash * 900 + fx.glow * (22 + 8 * Math.sin(ctx.time * 41) + 6 * Math.sin(ctx.time * 67)); for (let i = 0; i < SP; i++) if (spLife[i] > 0 && dt > 0) { const b = spLife[i]; spLife[i] -= dt; if (b < 10 && (b * 4 | 0) !== (spLife[i] * 4 | 0)) { cell.setZ(i, Math.max(0, cell.getZ(i) * 0.93)); cell.needsUpdate = true; if (spLife[i] <= 0) cell.setZ(i, 0); } } };
  fx.clear = () => { for (let i = 0; i < SP; i++) { spLife[i] = 0; cell.setZ(i, 0); } cell.needsUpdate = true; };
  return fx;
}
