// Where the gun is fired: roof and wall slap from short rays, hill echoes from the map, indoor/outdoor reverb. A fixed graph: only gains, delays and filters move.
import * as THREE from 'three';
import { LAYOUT } from '../world/layout.js';
import { clamp } from '../core/math.js';
import { SPLIT } from './gun-ir.js';
const C = 343;
// what answers from far away: [x, y, z, strength, lowpass Hz at the source]. Berms are where the player looks at them from (z is filled in)
const HILLS = [[0, 14, -470, 1.0, 1500], [-190, 16, -120, 0.75, 2100], [205, 16, -70, 0.7, 2000], [-120, 60, -760, 0.7, 800], [30, 18, 235, 0.45, 1700]];
const RAYS = [[0, 1, 0], [0.45, 0.8, 0.4], [-0.45, 0.8, -0.4], ...Array.from({ length: 8 }, (_, i) => [Math.sin(i * Math.PI / 4), 0.04, Math.cos(i * Math.PI / 4)])].map((v) => new THREE.Vector3(...v).normalize());
export function createSpace(ctx, E) {
  const S = { enclosed: 0, roof: 0, dist: new Float32Array(RAYS.length).fill(99), input: null, far: null, sendG: null }, eye = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0); let ac = null, steps = null, ray = 0, tick = 0, outG, inG, boxG, slaps, hills, slow = 1;
  const param = (p, v, tc = 0.12) => p.setTargetAtTime(v, ac.currentTime, tc);
  /** buffers: {out, inn, near, far} AudioBuffers */
  S.build = (audio, buf, done) => {
    // handing a long response to a convolver transforms it on this thread: one per frame
    const load = (c, b) => { c.buffer = b; return c; }, room = audio.createConvolver(), near = audio.createConvolver(), wide = audio.createConvolver(), late = audio.createConvolver(); E.convolver.normalize = late.normalize = false; steps = [() => load(room, buf.inn), () => load(near, buf.near), () => load(wide, buf.far), () => load(E.convolver, buf.out), () => load(late, buf.late), () => { wire(audio, room, near, wide, late); done(); }];
  };
  function wire(audio, room, near, wide, late) {
    ac = audio; const gain = (v) => { const g = ac.createGain(); g.gain.value = v; return g; }; S.input = gain(1); // everything loud passes here
    // shared reverb send: the outdoor convolver of the engine plus our room; the balance follows the place, so footsteps and impacts get it too
    outG = gain(1); inG = gain(0); E.wet.disconnect(); E.wet.connect(outG).connect(E.convolver); const gap = ac.createDelay(2); gap.delayTime.value = SPLIT; outG.connect(gap).connect(late).connect(E.mix); E.wet.connect(inG).connect(room).connect(E.dry);
    S.sendG = gain(0.3); S.input.connect(S.sendG).connect(E.wet); boxG = gain(0); S.input.connect(boxG).connect(room); // between walls the room answers a shot far louder than it answers a boot
    slaps = [0, 1, 2].map(() => { const d = ac.createDelay(0.4), f = ac.createBiquadFilter(), g = gain(0), p = ac.createStereoPanner(); f.type = 'highshelf'; f.frequency.value = 2600; f.gain.value = -5; S.input.connect(d).connect(f).connect(g).connect(p).connect(E.dry); return { d, g, p }; });
    S.far = gain(1); S.input.connect(S.far); S.far.connect(near); S.far.connect(wide);
    hills = HILLS.map((h, i) => { const d = ac.createDelay(9), f = ac.createBiquadFilter(), g = gain(0), p = ac.createStereoPanner(); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = h[4]; (i === 0 || i === 3 ? wide : near).connect(d).connect(f).connect(g).connect(p).connect(E.dry); return { d, f, g, p, h }; });
  }
  function cast(i) { const h = ctx.world?.raycast?.(eye, RAYS[i], i < 3 ? 9 : 14); S.dist[i] = h && !h.target ? h.distance : 99; }
  /** 11 rays, one every few frames; all at once after a jump */
  S.update = () => {
    if (steps) { steps.shift()(); if (!steps.length) steps = null; return; } if (!ac || !ctx.player) return; eye.copy(ctx.camera.position); const jump = eye.distanceToSquared(last) > 25; tick++; if (!jump && tick % 4) return; if (jump) { for (let i = 0; i < RAYS.length; i++) cast(i); last.copy(eye); } else { cast(ray); ray = (ray + 1) % RAYS.length; if (ray) return; last.copy(eye); }
    const D = S.dist; let up = 0, side = 0, best = [99, 0], opp = [99, 0]; for (let i = 0; i < 3; i++) if (D[i] < 8) up += 1 / 3; for (let i = 3; i < 11; i++) { side += clamp((13 - D[i]) / 9) / 8; if (D[i] < best[0]) { opp = best; best = [D[i], i]; } else if (D[i] < opp[0]) opp = [D[i], i]; }
    S.roof = up; S.enclosed = clamp(up * 0.15 + side * 0.5 + up * side * 0.35); param(inG.gain, S.enclosed * 2.1); param(boxG.gain, 3.6 * S.enclosed ** 0.9); param(outG.gain, 1 - 0.72 * clamp((S.enclosed - 0.4) / 0.6));
    const yaw = ctx.player.yaw, rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw), k = 1 / slow;
    const slap = (s, d, i, g) => { const on = d < 14; param(s.d.delayTime, on ? Math.min(0.39, (2 * d + 0.6) / C * k) : 0.05, 0.02); param(s.g.gain, on ? g / (1 + d * 0.33) : 0); param(s.p.pan, i > 2 ? clamp(RAYS[i].x * rx + RAYS[i].z * rz, -0.8, 0.8) : 0); };
    slap(slaps[0], Math.min(D[0], D[1], D[2]), 0, 0.62); slap(slaps[1], best[0], best[1], 0.55); slap(slaps[2], opp[0], opp[1], 0.42);
    for (const t of hills) { const dx = t.h[0] - eye.x, dy = t.h[1] - eye.y, dz = t.h[2] - eye.z, d = Math.hypot(dx, dy, dz), f = (dx * fx + dz * fz) / d; param(t.d.delayTime, Math.min(8.9, 2 * d / C * Math.min(k, 3)), 0.05); param(t.g.gain, t.h[3] * (0.62 + 0.38 * f) * 34 / (60 + d) * (1 - 0.8 * S.enclosed)); param(t.p.pan, clamp((dx * rx + dz * rz) / d * 0.85, -0.85, 0.85)); param(t.f.frequency, t.h[4] * (0.75 + 0.25 * f) * (slow < 1 ? 0.5 : 1)); }
  };
  S.setSlow = (k) => { slow = k; last.x = 1e9; };
  S.onSlab = () => { if (ctx.map?.pvp) return false; const p = ctx.player?.position, F = LAYOUT.firingLine; return !!p && p.x > F.x[0] - 1 && p.x < F.x[1] + 1 && p.z > F.z[0] - 1 && p.z < F.z[1] + 1; };
  return S;
}
