/**
 * What of the sky and of the lamps reaches a body standing somewhere. Walls know it from their own materials; the gun in the hands and the other
 * players are lit by the sky map, which knows nothing of roofs. One small texture over the plan: r = wall lamps, g = daylight through grates, a = share of the sky.
 */
import * as THREE from 'three';
import { FILL } from './look-mats.js';
const C = 0.5, DEEP = 0.12, FADE = 1.1; // cell, sky left far inside, metres over which it goes
const lum = (v) => v.x * 0.3 + v.y * 0.6 + v.z * 0.1;

export function createCover(ctx, plan, { sun, lamp }) {
  const nx = Math.ceil((plan.NX * plan.CELL) / C), nz = Math.ceil((plan.NZ * plan.CELL) / C), N = nx * nz, X = (i) => plan.X0 + (i + 0.5) * C, Z = (j) => plan.Z0 + (j + 0.5) * C;
  const sky = new Float32Array(N).fill(1), warm = new Float32Array(N), day = new Float32Array(N), dist = new Float32Array(N), open = new Uint8Array(N), queue = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = X(i), z = Z(j); open[k] = plan.floorAt(x, z) ? 1 : 0; const roof = open[k] && plan.ROOFS.some((r) => x > r.x[0] && x < r.x[1] && z > r.z[0] && z < r.z[1]); dist[k] = roof ? 1e9 : 0; if (open[k] && !roof) queue.push(k); }
  // daylight walks in through the openings, never through a wall
  for (let q = 0; q < queue.length; q++) { const k = queue[q], i = k % nx, j = (k - i) / nx; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj, m = b * nx + a; if (a < 0 || b < 0 || a >= nx || b >= nz || !open[m] || dist[m] <= dist[k] + C) continue; dist[m] = dist[k] + C; queue.push(m); } }
  const lamps = ctx.map.lamps ?? [];
  for (let k = 0; k < N; k++) { if (!open[k] || !dist[k]) continue; const x = X(k % nx), z = Z(Math.floor(k / nx)), y = plan.groundHeight(x, z) + 1.2; sky[k] = DEEP + (1 - DEEP) * Math.exp(-dist[k] / FADE);
    for (const l of lamps) { const r = Math.hypot(l[0] - x, l[1] - y, l[2] - z), a = Math.max(0, 1 - r / l[3]), v = a * 0.6 / (0.6 + 0.1 * r * r); /* softer than on the walls: half of it comes back from them */ if (l[5]) day[k] += v; else warm[k] += v; } }
  // cells inside walls take after their neighbours, or a body close to a wall would be blended with nothing
  for (let pass = 0; pass < 2; pass++) { const was = open.slice(); for (let k = 0; k < N; k++) { if (was[k]) continue; const i = k % nx, j = (k - i) / nx; let n = 0, s = 0, w = 0, d = 0; for (let b = Math.max(0, j - 1); b <= Math.min(nz - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) { const m = b * nx + a; if (was[m]) { n++; s += sky[m]; w += warm[m]; d += day[m]; } } if (n) { sky[k] = s / n; warm[k] = w / n; day[k] = d / n; open[k] = 1; } } }
  const px = new Uint8Array(N * 4); for (let k = 0; k < N; k++) px.set([Math.min(255, warm[k] * 127.5), Math.min(255, day[k] * 127.5), 0, sky[k] * 255], k * 4);
  const tex = new THREE.DataTexture(px, nx, nz); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const U = { uBzLamp: lamp, tCover: { value: tex }, uCover: { value: new THREE.Vector4(plan.X0, plan.Z0, 1 / (nx * C), 1 / (nz * C)) }, uCoverWarm: { value: new THREE.Vector3() }, uCoverDay: { value: new THREE.Vector3() }, uCoverBase: { value: new THREE.Vector3() } };
  ctx.world.onUpdate(() => { const dark = ctx.env?.lampLevel ?? 0; U.uCoverWarm.value.set(1.55, 1.0, 0.54).multiplyScalar(1 - 0.55 * dark); U.uCoverDay.value.set(sun.r * 0.36, sun.g * 0.35, sun.b * 0.33); U.uCoverBase.value.set(0.095, 0.088, 0.08).multiplyScalar(1 - 0.7 * dark); });
  const at = (x, z, o) => { const u = Math.min(nx - 1.001, Math.max(0, (x - plan.X0) / C - 0.5)), v = Math.min(nz - 1.001, Math.max(0, (z - plan.Z0) / C - 0.5)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * nx + i; const mix = (a) => (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + nx] * (1 - f) + a[k + nx + 1] * f) * g; o.sky = mix(sky); o.warm = mix(warm); o.day = mix(day); return o; }, S = { sky: 1, warm: 0, day: 0 };
  return {
    uniforms: U, at,
    /** multiplier of the sky light on the gun ; open = brightness of the open sky at this time of day */
    gain(p, open) { const most = 0.55 + 2 * (ctx.env?.lampLevel ?? 0); at(p.x, p.z, S); if (S.sky > 0.995) return 1; return S.sky + (1 - S.sky) * Math.min(most, (lum(U.uCoverBase.value) + 1.6 * S.warm * lum(U.uCoverWarm.value) + S.day * lum(U.uCoverDay.value)) / open); },
    /** lets a standard material of a moving thing take part */
    patch(s) {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tCover; uniform vec4 uCover; varying vec4 vCover; varying vec3 vCoverP;').replace('#include <project_vertex>', '#include <project_vertex>\n vCoverP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vCover = texture2D( tCover, ( vCoverP.xz - uCover.xy ) * uCover.zw );');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCoverWarm, uCoverDay, uCoverBase; varying vec4 vCover; varying vec3 vCoverP;\n' + FILL).replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        { float up = inverseTransformDirection( normal, viewMatrix ).y; vec3 w = uCoverBase + uCoverWarm * vCover.r * 2.0 + uCoverDay * vCover.g * 2.0;
          reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * vCover.a + w * ( 0.7 + 0.3 * up ) * ( 1.0 - vCover.a ) * diffuseColor.rgb; reflectedLight.indirectSpecular *= vCover.a; reflectedLight.indirectDiffuse += bFill( vCoverP ) * vCover.a * diffuseColor.rgb; }`);
    },
  };
}
