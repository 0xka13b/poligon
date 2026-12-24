import * as THREE from 'three';
import { clamp, lerp, damp, smooth, smoother, invLerp, noise1, DEG } from '../core/math.js';
import { createCollision, RADIUS } from './collision.js';

const G = 9.81, MAX_SLOPE = Math.cos(50 * DEG), STEP = 0.35, STEP_AIR = 0.12, SNAP = 0.4;
const SPEED = { walk: 1.7, jog: 3.2, sprint: 5.8, crouch: 1.5, prone: 0.6 };
const EYE = { stand: 1.68, crouch: 1.05, prone: 0.32 }, CROWN = 0.12; // body height = eye + crown
const PITCH_MAX = 86 * DEG, LAG = 0.35;
/** Seconds between two stances; getting down on the belly and back up is slow in armour. */
const stanceTime = (a, b) => (a === 'prone' || b === 'prone' ? (a === 'stand' || b === 'stand' ? 0.95 : 0.68) : 0.36);

/** Exact step of a damped oscillator {x,v} toward `to`: identical at any frame rate, never explodes. w rad/s, z damping < 1. */
function osc(o, w, z, dt, to = 0) {
  const wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt), a = o.x - to, b = (o.v + z * w * a) / wd, x = e * (a * c + b * s);
  o.v = -z * w * x + e * wd * (b * c - a * s); o.x = to + x; return o.x;
}
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export function createPlayer(ctx) {
  const { input, bus, camera, world } = ctx, S = ctx.settings.data, col = createCollision(world), ground = world.groundHeight, B = ctx.map.bounds, HOME = ctx.map.spawn;
  const osc0 = () => ({ x: 0, v: 0 }), n = new THREE.Vector3();
  const lagY = osc0(), lagP = osc0(), stepY = osc0(), dip = osc0(), shockY = osc0(), shockP = osc0(), shockR = osc0(), tiltP = osc0(), tiltR = osc0(), leanO = osc0(), springs = [lagY, lagP, stepY, dip, shockY, shockP, shockR, tiltP, tiltR, leanO];
  const eye = { from: EYE.stand, to: EYE.stand, t: 1, T: 1, kind: '' }, vault = { on: false, t: 0, T: 1, H: 0, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, top: 0, speed: 0, side: 1, hand: false };
  let phase = 0.4, amp = 0, sprintK = 0, breathPh = 0, clock = 0, yawLp = 0, fov = 0, jumpBuf = 0, contact = 1, crouchT = 0, strainBreath = 0, breathWait = 0, breathLock = false, tired = false, standOn = null, foot = 1, wishX = 0, wishZ = 0, wishV = 0, lambda = 8;

  const p = {
    position: new THREE.Vector3(HOME.x, ground(HOME.x, HOME.z), HOME.z), velocity: new THREE.Vector3(),
    yaw: HOME.yaw || 0, pitch: 0, roll: 0, lean: 0, stance: 'stand', eyeHeight: EYE.stand, sprinting: false, moving: 0, grounded: true,
    breath: 1, holdingBreath: false, kick: { pitch: 0, yaw: 0, roll: 0 },
    /** 0..1. strain = how hard the chest is heaving; vaulting = both hands are busy */
    stamina: 1, strain: 0, vaulting: false, bodyYaw: HOME.yaw || 0,
    /** x,y: camera offset in metres (view space); phase: stride angle, 2*PI = two steps; speed: m/s over ground; amount 0..1 */
    headBob: { x: 0, y: 0, phase: 0, speed: 0, amount: 0 },
    collision: col,
    teleport(x, z, yaw = 0, pitch = 0, y = null) {
      p.position.set(x, y ?? ground(x, z), z); p.velocity.set(0, 0, 0); p.yaw = p.bodyYaw = yaw; p.pitch = clamp(pitch, -PITCH_MAX, PITCH_MAX);
      for (const o of springs) o.x = o.v = 0; vault.on = p.vaulting = false; p.grounded = true; p.lean = 0; amp = yawLp = 0; standOn = null;
    },
    setStance, update,
  };

  const height = () => p.eyeHeight + CROWN;
  function setStance(want, force) {
    if (want === p.stance) return true;
    if (!force && EYE[want] > EYE[p.stance] && !col.clear(p.position.x, p.position.z, p.position.y + STEP, p.position.y + EYE[want] + CROWN, RADIUS - 0.02)) {
      if (want === 'stand' && p.stance === 'prone') return setStance('crouch'); return false;
    }
    eye.from = p.eyeHeight; eye.to = EYE[want]; eye.t = 0; eye.T = stanceTime(p.stance, want) * lerp(1, massK(), 0.5); eye.kind = want === 'prone' ? 'down' : p.stance === 'prone' ? 'up' : ''; p.stance = want; bus.emit('player:stance', { stance: want }); return true;
  }
  /** 1 for a carbine, ~1.1 for a belt-fed gun, a little under 1 for a pistol */
  const massK = () => 1 + clamp(((ctx.handling?.stats?.mass ?? 3.3) - 3.3) * 0.024, -0.06, 0.16);

  function surface() {
    if (!standOn) return world.surfaceAt?.(p.position.x, p.position.z) ?? 'dirt';
    return col.surfaceOf(standOn, p.position);
  }
  function step(speed, extra) {
    foot = -foot; bus.emit('player:step', { surface: surface(), sprint: p.sprinting, pos: p.position.clone(), foot, speed, stance: p.stance, ...extra });
  }
  function land(speed) {
    const k = clamp(speed / 7); dip.v -= 0.35 + 2.1 * k; shockP.v -= (2 + 9 * k) * DEG * 14; shockR.v += foot * (0.6 + 3 * k) * DEG * 14;
    const keep = 1 - 0.6 * clamp((speed - 2.5) / 5); p.velocity.x *= keep; p.velocity.z *= keep; bus.emit('player:land', { speed }); if (speed < 1.6) step(speed);
  }

  // ------------------------------------------------------------------ intent
  function look(rdt, ads) {
    const zoom = Math.max(1, ctx.handling?.zoom || 1), s = 0.0022 * S.sensitivity * lerp(1, S.adsSensitivity / zoom, ads);
    const dy = -input.look.x * s, before = p.pitch; p.yaw += dy; p.pitch = clamp(p.pitch - input.look.y * s * (S.invertY ? -1 : 1), -PITCH_MAX, PITCH_MAX);
    // the aim moves at once and so does most of the head; the rest arrives a couple of hundredths later and settles with a slight overshoot
    lagY.x -= dy * LAG; lagP.x -= (p.pitch - before) * LAG; osc(lagY, 74, 0.64, rdt); osc(lagP, 74, 0.68, rdt);
    if (rdt > 0) yawLp = damp(yawLp, dy / rdt, 9, rdt);
  }
  function intent(dt, aiming, ads) {
    const f = (input.held('forward') ? 1 : 0) - (input.held('back') ? 1 : 0), r = (input.held('right') ? 1 : 0) - (input.held('left') ? 1 : 0), any = f || r;
    if (input.pressed('crouch')) { setStance(p.stance === 'crouch' ? 'stand' : 'crouch'); crouchT = 0; } else if (input.held('crouch')) crouchT += dt;
    if (input.released('crouch') && crouchT > 0.45 && p.stance === 'crouch') setStance('stand'); // a long press works as "hold to crouch"
    if (input.pressed('prone')) setStance(p.stance === 'prone' ? 'stand' : 'prone');
    if (input.pressed('sprint') && f > 0 && !aiming && p.stance === 'crouch') setStance('stand');
    jumpBuf = Math.max(0, jumpBuf - dt); if (input.pressed('jump')) { if (p.stance === 'prone') setStance('stand'); else jumpBuf = 0.18; }

    const sprint = input.held('sprint') && f > 0 && !aiming && !input.held('fire') && p.stance === 'stand' && !vault.on;
    if (p.stamina <= 0.01) tired = true; else if (p.stamina > 0.3) tired = false;
    let v = p.stance === 'prone' ? SPEED.prone : p.stance === 'crouch' ? SPEED.crouch : sprint ? (tired ? 4.1 : SPEED.sprint) : aiming || input.held('walk') ? SPEED.walk : SPEED.jog;
    if (p.stance === 'crouch' && aiming) v *= 0.75; if (p.stance === 'prone' && ads > 0.5) v *= 0.6;
    if (any) { const l = Math.hypot(f, r), fa = f / l, ra = r / l; v *= 1 - 0.3 * Math.max(0, -fa) - (sprint ? 0.2 : 0.14) * Math.abs(ra); const s = Math.sin(p.yaw), c = Math.cos(p.yaw); wishX = -s * fa + c * ra; wishZ = -c * fa - s * ra; } else v = 0;
    wishV = v / massK(); lambda = (v ? (sprint ? 3.4 : 6.5) : p.sprinting || amp > 1.2 ? 5.5 : 9) / massK();
    if (p.stance === 'prone' && v) wishV *= 0.35 + 1.3 * Math.sin(Math.PI * phase) ** 2; // elbows pull, body follows
    const speed = Math.hypot(p.velocity.x, p.velocity.z); p.sprinting = sprint && speed > 1.2 && (p.grounded || p.sprinting);
    p.stamina = clamp(p.stamina + dt * (p.sprinting && !tired ? -1 / 16 * massK() : speed > 2.4 ? 0.03 : 0.085));

    // breath: Shift while aiming
    const hold = aiming && ads > 0.55 && input.held('sprint'); if (!input.held('sprint')) breathLock = false;
    if (p.breath <= 0) { breathLock = true; strainBreath = 1; }
    p.holdingBreath = hold && !breathLock && p.breath > 0 && (p.holdingBreath || p.breath > 0.12);
    if (p.holdingBreath) { p.breath = Math.max(0, p.breath - dt / (5 - 2 * p.strain)); breathWait = 0.5; } else if ((breathWait -= dt) < 0) p.breath = Math.min(1, p.breath + dt / 4.5);
    strainBreath = Math.max(0, strainBreath - dt / 4); p.strain = damp(p.strain, Math.max(1 - p.stamina, strainBreath), 3, dt);

    // lean: stop where the head would touch a wall
    let L = (input.held('leanR') ? 1 : 0) - (input.held('leanL') ? 1 : 0); if (p.sprinting || vault.on) L = 0;
    const cr = Math.cos(p.yaw), sr = -Math.sin(p.yaw), y = p.position.y + p.eyeHeight, room = (d) => clamp((col.sweep(p.position.x, p.position.z, cr * d, sr * d, 0.34, y - 0.2, y + 0.1, 0.17) - 0.02) / 0.3);
    if (L) L *= room(L); osc(leanO, 11, 0.86, dt, L); const cap = Math.abs(leanO.x) > 0.02 ? room(Math.sign(leanO.x)) : 1; if (Math.abs(leanO.x) > cap) { leanO.x = Math.sign(leanO.x) * cap; leanO.v = 0; } p.lean = clamp(leanO.x, -1, 1);
  }

  // ------------------------------------------------------------------ vault and climb
  /** Looks along the wished direction for something to get over or onto. With map.climb terrain walls (the trench) may be higher than a man-made edge. */
  function tryVault() {
    if (!wishV || p.stance === 'prone') return false; const P = p.position, y = P.y; let d0 = -1, H = 0, limit = 1.15, edge = 0;
    if (ctx.map.climb) for (let d = 0.3; d < 1.5; d += 0.15) if (ground(P.x + wishX * d, P.z + wishZ * d) - y > 0.9) limit = 2.75;
    for (let d = 0.15; d < 2; d += 0.05) {
      if (d0 < 0 && d > RADIUS + 0.5) return false; if (d0 >= 0 && d > d0 + 0.75) break;
      const x = P.x + wishX * d, z = P.z + wishZ * d, g = ground(x, z);
      const t = Math.max(g, col.top(x, z, y + limit, 0.02)); if (col.hits(x, z, t + 0.06, t + 0.85, 0.02)) { if (d0 < 0) return false; break; }
      if (d0 < 0) { if (t - y > STEP + 0.02) { d0 = d; H = t - y; edge = d; } } else if (t - y > H - 0.3) { H = Math.max(H, t - y); edge = d; } else if (limit < 2) break;
    }
    if (d0 < 0 || H > limit) return false;
    const fit = (d) => { const x = P.x + wishX * d, z = P.z + wishZ * d; if (x < B.x[0] || x > B.x[1] || z < B.z[0] || z > B.z[1]) return null; const s = Math.max(ground(x, z), col.top(x, z, y + H + 0.08, RADIUS - 0.02)); return col.clear(x, z, s + 0.05, s + EYE.crouch + CROWN, RADIUS) && flatEnough(x, z, s) ? s : null; };
    let to = -1, s = null;
    if (limit < 2 && edge - d0 < 0.7) for (let d = edge + RADIUS + 0.03; d < edge + 0.8; d += 0.06) { s = fit(d); if (s !== null && s < y + H - 0.28) { to = d; break; } }
    if (to < 0) for (let d = d0 + 0.3; d < d0 + 1.15; d += 0.06) { s = fit(d); if (s !== null && s > y + H - 0.4) { to = d; break; } }
    if (to < 0 || col.sweep(P.x, P.z, wishX, wishZ, to, y + H + 0.05, y + H + 0.85, 0.2) < to - 0.01) return false;
    const over = !ctx.map.climb && y + H - s > 1.4; if (over) s = y + H; // a high edge is only climbed over: the way down is a real fall
    Object.assign(vault, { on: true, over, t: 0, T: (0.44 + 0.36 * H) * massK() * (1 + 0.25 * p.strain), H, x0: P.x, y0: y, z0: P.z, x1: P.x + wishX * to, y1: s, z1: P.z + wishZ * to, top: y + H, speed: Math.min(2.4, Math.max(1.2, Math.hypot(p.velocity.x, p.velocity.z))), side: -vault.side, hand: false });
    p.vaulting = true; p.grounded = false; standOn = null; p.stamina = Math.max(0, p.stamina - 0.05 - 0.05 * H); jumpBuf = 0; return true;
  }
  const flatEnough = (x, z, s) => s > ground(x, z) + 0.05 || world.groundNormal(x, z, n).y > MAX_SLOPE;
  function vaultMove(h) {
    const V = vault, P = p.position; V.t += h; const u = clamp(V.t / V.T), a = V.H > 1.2 ? 0.42 : 0.26, k = smooth(invLerp(a, 1, u)), px = P.x, pz = P.z;
    P.x = lerp(V.x0, V.x1, k); P.z = lerp(V.z0, V.z1, k); const up = lerp(V.y0, V.top, smoother(u / 0.62)); P.y = u < 0.62 ? up : lerp(V.top, V.y1, smooth((u - 0.62) / 0.38)); p.velocity.set((P.x - px) / h, 0, (P.z - pz) / h);
    if (!V.hand && u > 0.16) { V.hand = true; const s = col.at(P.x + (V.x1 - V.x0) * 0.5, P.z + (V.z1 - V.z0) * 0.5, V.top); bus.emit('player:step', { surface: s ? col.surfaceOf(s, P) : world.surfaceAt?.(P.x, P.z) ?? 'dirt', sprint: false, pos: P.clone(), foot, speed: 1, stance: p.stance, vault: true }); }
    if (u >= 1) { const d = Math.hypot(V.x1 - V.x0, V.z1 - V.z0) || 1, sx = (V.x1 - V.x0) / d, sz = (V.z1 - V.z0) / d, sp = wishV ? V.speed : 0.6; V.on = p.vaulting = false; p.velocity.set(sx * sp, 0, sz * sp); if (V.over) return; p.grounded = true;
      const t = col.top(P.x, P.z, P.y + 0.02, RADIUS - 0.02); standOn = t > ground(P.x, P.z) + 0.02 ? col.last : null; // the first step is heard on what lies here
      if (p.stance === 'stand' && !col.clear(P.x, P.z, P.y + STEP, P.y + EYE.stand + CROWN, RADIUS - 0.02)) setStance('crouch', true); land(1.2 + 1.4 * Math.max(0, V.top - V.y1)); }
  }

  // ------------------------------------------------------------------ physics substep
  /** Lazily classified 1.5 m tiles: only near trench walls and crater rims is it worth asking for slopes at every substep. */
  const tiles = new Map();
  function rough(x, z) {
    const i = Math.floor(x / 1.5), j = Math.floor(z / 1.5), k = (i + 512) * 1024 + j + 512; let r = tiles.get(k); if (r !== undefined) return r; r = false; const D = 0.25, N = 10, row = new Float32Array(N);
    for (let b = 0; b < N && !r; b++) for (let a = 0, prev = 0; a < N; a++) { const g = ground(i * 1.5 - 0.375 + a * D, j * 1.5 - 0.375 + b * D); if ((a && Math.abs(g - prev) > D * 0.75) || (b && Math.abs(g - row[a]) > D * 0.75)) { r = true; break; } prev = row[a] = g; }
    tiles.set(k, r); return r;
  }
  function move(h) {
    const P = p.position, v = p.velocity, px = P.x, py = P.y, pz = P.z, tall = height(), wild = rough(px, pz);
    if (p.grounded) {
      // slope: slower uphill, a touch faster down
      let tv = wishV; if (tv && !standOn) { world.groundNormal(px, pz, n); tv *= clamp(1 + (n.x * wishX + n.z * wishZ) / n.y * 0.55, 0.5, 1.06); }
      const e = Math.exp(-lambda * h), i = (1 - e) / lambda, tx = wishX * tv, tz = wishZ * tv; P.x += tx * h + (v.x - tx) * i; P.z += tz * h + (v.z - tz) * i; v.x = tx + (v.x - tx) * e; v.z = tz + (v.z - tz) * e;
    } else {
      if (wishV) { const e = Math.exp(-0.9 * h), m = Math.max(1.2, Math.hypot(v.x, v.z)); v.x = wishX * m + (v.x - wishX * m) * e; v.z = wishZ * m + (v.z - wishZ * m) * e; }
      P.x += v.x * h; P.z += v.z * h; P.y += v.y * h - 0.5 * G * h * h; v.y -= G * h;
      if (v.y > 0) { const c = Math.min(col.ceiling(P.x, P.z, py + tall, RADIUS - 0.03), col.ceiling(px, pz, py + EYE.crouch + CROWN, RADIUS - 0.03)); /* what was overhead stays overhead, it is no side wall */ if (P.y + tall > c) { P.y = c - tall; v.y = 0; } }
    }
    // terrain too steep to walk up acts as a wall you can slide along
    if (wild && p.grounded && ground(P.x, P.z) > P.y + 1e-4 && world.groundNormal(P.x, P.z, n).y < MAX_SLOPE) {
      const l = Math.hypot(n.x, n.z), ux = n.x / l, uz = n.z / l, d = (P.x - px) * ux + (P.z - pz) * uz; if (d < 0) { P.x -= ux * d; P.z -= uz * d; const vn = v.x * ux + v.z * uz; if (vn < 0) { v.x -= ux * vn; v.z -= uz * vn; } }
    }
    if (wild) for (let i = 0; i < 8; i++) { // keep shoulders and the lens out of trench walls
      const c = Math.cos(i * Math.PI / 4), s = Math.sin(i * Math.PI / 4), lim = P.y + 0.6; if (ground(P.x + c * RADIUS, P.z + s * RADIUS) <= lim) continue;
      let a = 0, b = RADIUS; for (let k = 0; k < 4; k++) { const m = (a + b) / 2; if (ground(P.x + c * m, P.z + s * m) > lim) b = m; else a = m; }
      P.x -= c * (RADIUS - a) * 0.5; P.z -= s * (RADIUS - a) * 0.5; const vn = v.x * c + v.z * s; if (vn > 0) { v.x -= c * vn; v.z -= s * vn; }
    }
    const lift = p.grounded ? STEP : STEP_AIR; col.resolve(P, v, px, pz, P.y + lift, P.y + tall);
    P.x = clamp(P.x, B.x[0], B.x[1]); P.z = clamp(P.z, B.z[0], B.z[1]);

    const g = ground(P.x, P.z); let t = col.top(P.x, P.z, Math.max(py, P.y) + lift, RADIUS - 0.02), s = Math.max(g, t);
    if (p.grounded && s > py + 0.05 && t > g && !col.clear(P.x, P.z, s + 0.05, s + tall, RADIUS - 0.03)) { P.x = px; P.z = pz; v.x = v.z = 0; t = col.top(px, pz, py + 0.02, RADIUS - 0.02); s = Math.max(ground(px, pz), t); } // no headroom on that step
    const steep = wild && t <= g && world.groundNormal(P.x, P.z, n).y < MAX_SLOPE; standOn = t > g ? col.last : null;
    if (p.grounded) {
      contact = 0; const drop = P.y - s;
      if (steep || drop > SNAP) { p.grounded = false; v.y = 0; if (drop < 0) P.y = s; }
      else { if (Math.abs(drop) > 0.035) stepY.x += drop; P.y = s; }
    } else if (P.y <= s) {
      const hit = -v.y; contact = 0;
      if (steep) { P.y = s; const vn = v.dot(n); if (vn < 0) v.addScaledVector(n, -vn); const f = Math.exp(-1.6 * h); v.multiplyScalar(f); }
      else { if (s - P.y > 0.035) stepY.x += P.y - s; P.y = s; v.y = 0; p.grounded = true; land(Math.max(0, hit)); }
    } else contact += h;
  }

  // ------------------------------------------------------------------ gait
  function gait(dist, speed, dt) {
    const stride = p.stance === 'prone' ? 0.5 : (0.42 + 0.215 * speed) * (p.stance === 'crouch' ? 0.8 : 1), on = p.grounded && !vault.on; amp = damp(amp, on ? speed / 3.2 : 0, on ? 7 : 5, dt);
    if (on && speed > 0.12) {
      const was = Math.floor(phase); phase += dist / stride;
      if (Math.floor(phase) !== was) {
        const k = clamp(speed / SPEED.sprint, 0, 1.1), hard = (p.stance === 'stand' ? 1 : 0.45) * (0.85 + 0.3 * Math.random()); step(speed);
        shockY.v -= (0.05 + 0.62 * k * k) * hard; shockP.v -= (1.5 + 26 * k * k) * DEG * hard; shockR.v += foot * (2 + 22 * k * k) * DEG * hard;
      }
    } else if (amp < 0.03) phase = Math.floor(phase) + 0.4; // the next walk starts half way into a step
    if (phase > 4096) phase -= 4096;
    // feet follow the hips: turning on the spot shuffles
    const off = wrap(p.yaw - p.bodyYaw); if (speed > 0.4) p.bodyYaw += off * (1 - Math.exp(-7 * dt)); else if (Math.abs(off) > 50 * DEG && on) { p.bodyYaw += off * 0.85; step(0.4, { turn: true }); }
  }

  // ------------------------------------------------------------------ camera
  function view(dt, rdt, ads) {
    const P = p.position, hb = S.headBob, free = 1 - ads, zoom = lerp(1, Math.max(1, ctx.handling?.zoom || 1), ads), rotK = hb * (0.1 + 0.9 * free * free) / zoom, posK = hb * (0.35 + 0.65 * free);
    const jig = 1 + 0.22 * noise1(phase * 0.5, 3), a = Math.min(amp, 1.85) * jig, run = clamp((amp - 0.9) / 0.8), low = p.stance === 'crouch' ? 1.15 : p.stance === 'prone' ? 2.4 : 1, w = phase * Math.PI, w2 = w * 2;
    // vertical twice per stride (lowest just after the heel), sideways once
    const by = -(0.03 * a + 0.004 * run) * (Math.cos(w2 - 0.75) - 0.22 * Math.cos(w2 * 2 - 0.6)) / (p.stance === 'prone' ? 1.2 : 1), bx = (0.021 * a + 0.006 * run) * Math.sin(w) * low;
    let rp = (0.5 * a + 0.35 * run) * Math.sin(w2 + 0.9), ry = (0.36 * a + 0.3 * run) * Math.sin(w + 1.1) * low, rr = -(0.62 * a + 0.5 * run) * Math.sin(w + 0.45) * low; // degrees
    // chest: slow at rest, heaving after a sprint; gone while the breath is held
    const calm = p.holdingBreath ? 0.12 : 1; breathPh += dt * Math.PI * 2 * lerp(0.24, 0.62, p.strain) * (p.holdingBreath ? 0.1 : 1); if (breathPh > 1e4) breathPh = 0; const inh = Math.sin(breathPh) + 0.25 * Math.sin(breathPh * 2 - 0.8);
    const idle = calm * (0.1 + 0.55 * p.strain) * free, still = calm * free * 0.09, yb = inh * calm * (0.003 + 0.011 * p.strain);
    rp += idle * inh; rr += idle * 0.35 * Math.sin(breathPh * 0.5 + 1); rp += still * noise1(clock * 1.3, 11); ry += still * 1.3 * noise1(clock * 1.1, 17); rr += still * 1.2 * noise1(clock * 0.8, 23);
    osc(shockY, 58, 0.36, dt); osc(shockP, 52, 0.32, dt); osc(shockR, 44, 0.34, dt); osc(dip, 13, 0.62, dt); osc(stepY, 13, 0.97, dt);
    // weight shift: leaning into a start, nodding on a stop, banking into turns
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), vf = -s * p.velocity.x - c * p.velocity.z, vr = c * p.velocity.x - s * p.velocity.z;
    const ax = wishV && p.grounded ? wishV * (-s * wishX - c * wishZ) - vf : p.grounded ? -vf : 0; osc(tiltP, 9, 0.7, dt, clamp(ax, -4, 4) * -0.42 * DEG); osc(tiltR, 8, 0.75, dt, (clamp(vr, -3, 3) * -0.34 + clamp(yawLp, -5, 5) * 0.3) * DEG);

    if (eye.t < 1) { eye.t = Math.min(1, eye.t + dt / eye.T); const t = eye.t, q = eye.kind === 'down' ? lerp(smoother(t / 0.58) * 0.74, 1, smoother((t - 0.5) / 0.5)) : smoother(t); p.eyeHeight = lerp(eye.from, eye.to, q); }
    let ep = 0, er = 0, fwd = 0; if (eye.t < 1 && eye.kind) { const b = Math.sin(Math.PI * eye.t); ep = -(eye.kind === 'down' ? 11 : 7) * b * b; er = (eye.kind === 'down' ? 3.5 : -2.5) * Math.sin(Math.PI * eye.t * 2) * b; fwd = 0.1 * b; } // hands reach the ground first, the lens looks at them
    if (vault.on) { const u = vault.t / vault.T, b = Math.sin(Math.PI * clamp(u)); ep -= 9 * b * b; er += vault.side * 6 * b * Math.sin(Math.PI * clamp(u * 1.15)); }
    const vd = vault.on ? (vault.H > 1.2 ? 0.85 : 0.42) * smooth(vault.t / vault.T / 0.3) * (1 - smooth((vault.t / vault.T - 0.6) / 0.4)) : 0, prone = p.stance === 'prone' ? 0.6 : 1;

    const lx = 0.3 * p.lean * prone + bx * posK, sp = Math.sin(p.pitch), nod = 0.09 * sp * smooth(p.eyeHeight - 0.3), ly = (by * posK + (shockY.x + yb) * posK) - 0.045 * p.lean * p.lean * prone + dip.x * lerp(1, 0.5, ads);
    // the eye sits ahead of the neck: looking down carries it forward
    const fz = fwd - nod, hY = Math.max(0.14, p.eyeHeight + ly - vd + Math.min(0, nod) * 0.5); let y = P.y + stepY.x + hY;
    const x = P.x + c * lx - s * fz, z = P.z - s * lx - c * fz; y = Math.max(y, ground(x, z) + 0.12);
    camera.position.set(x, y, z);
    const K = p.kick, lag = free * free; p.roll = -14 * DEG * p.lean * prone + (rr * DEG + shockR.x) * rotK + (tiltR.x * hb + er * DEG) * (0.15 + 0.85 * free) + K.roll;
    camera.rotation.set(clamp(p.pitch + lagP.x * lag + (rp * DEG + shockP.x) * rotK + (tiltP.x * hb + ep * DEG) * (0.1 + 0.9 * free) + K.pitch, -89 * DEG, 89 * DEG), p.yaw + lagY.x * lag + ry * DEG * rotK + K.yaw, p.roll, 'YXZ');
    const H = p.headBob; H.x = lx - 0.3 * p.lean * prone; H.y = by * posK + shockY.x * posK; H.phase = w; H.speed = Math.hypot(p.velocity.x, p.velocity.z); H.amount = clamp(amp / 1.6);

    sprintK = damp(sprintK, p.sprinting ? 1 : 0, 5, rdt); const want = lerp(S.fov + 4 * sprintK, S.fov * 0.88, smooth(ads)); fov = Math.abs(want - fov) < 0.004 && fov ? fov : want;
    if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }

  function update(dt) {
    if (!(dt >= 0)) return;
    const h = ctx.handling, ads = clamp(h?.ads ?? 0), rdt = ctx.realDt || dt, aiming = (!S.toggleAds && input.held('ads')) || !!h?.adsHeld || ads > 0.3; clock += dt; col.sync();
    look(rdt, ads); intent(dt, aiming, ads);
    if (!vault.on && (jumpBuf > 0 || (input.held('jump') && !p.grounded && p.velocity.y > -3)) && p.stance !== 'prone' && (p.grounded || contact < 0.25 || p.velocity.y > -3) && !tryVault() && jumpBuf > 0 && p.grounded) {
      if (p.stance === 'crouch') setStance('stand'); else if (col.clear(p.position.x, p.position.z, p.position.y + STEP, p.position.y + EYE.stand + CROWN + 0.1, RADIUS - 0.03)) { p.grounded = false; p.velocity.y = 2.95 / massK() * (1 - 0.18 * p.strain); p.stamina = Math.max(0, p.stamina - 0.06); step(3); }
      jumpBuf = 0;
    }
    if (dt > 0) {
      const k = Math.max(1, Math.ceil(dt * 120 - 1e-6)), hs = dt / k, x = p.position.x, z = p.position.z; let dist = 0;
      for (let i = 0; i < k; i++) { const ox = p.position.x, oz = p.position.z; if (vault.on) vaultMove(hs); else move(hs); dist += Math.hypot(p.position.x - ox, p.position.z - oz); }
      const speed = Math.min(dist / dt, 8); p.moving = clamp(Math.hypot(p.position.x - x, p.position.z - z) / dt / SPEED.jog); gait(dist, speed, dt);
      if (p.stance !== 'prone' && eye.t >= 1 && !vault.on && p.grounded && !col.clear(p.position.x, p.position.z, p.position.y + STEP, p.position.y + height() - 0.02, 0.1)) setStance(p.stance === 'stand' ? 'crouch' : 'prone', true);
    }
    view(dt, rdt, ads);
  }
  return p;
}
