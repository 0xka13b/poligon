import * as THREE from 'three';
import { DEG, clamp, lerp, damp, smooth, smoother, noise1 } from '../core/math.js';
import { Osc, restMatrix } from './handling-math.js';
/**
 * Where the gun is, in camera space (metres, degrees, order YXZ; +yaw = muzzle left, +pitch = muzzle up, +roll = top to the left).
 * lift: where the gun moves when both hands work on it, up into the view. tuck: out of the way while climbing.
 * hip.p = the trigger; the bore of the hip pose is turned to meet the view axis at 22 m, so a hip shot goes where the player looks.
 */
export const CLS = {
  rifle: { lift: [-0.038, 0.036, 0.018], tuck: { p: [0.10, -0.27, -0.22], r: [34, 38, 26] }, hip: { p: [0.112, -0.148, -0.355], roll: 6 }, run: { p: [0.07, -0.165, -0.36], r: [-27, 47, 24] }, walk: { p: [0.012, -0.018, 0.012], r: [-3.2, 4.5, 3] }, ready: { p: [0, -0.012, 0.006], r: [-3.2, 1.6, 1.5] }, block: { p: [0.0, -0.075, 0.13], r: [46, 7, 7] }, arc: [0.006, -0.016, 0.012], arcR: [-1.6, 0, 3.2], sway: 1 },
  smg: { lift: [-0.036, 0.032, 0.018], tuck: { p: [0.09, -0.26, -0.22], r: [34, 36, 26] }, hip: { p: [0.104, -0.142, -0.37], roll: 6 }, run: { p: [0.07, -0.155, -0.36], r: [-29, 44, 24] }, walk: { p: [0.010, -0.015, 0.01], r: [-3, 4.5, 3] }, ready: { p: [0, -0.011, 0.006], r: [-3.4, 1.6, 1.5] }, block: { p: [0, -0.07, 0.12], r: [48, 7, 7] }, arc: [0.006, -0.014, 0.010], arcR: [-1.8, 0, 3.4], sway: 1.05 },
  long: { lift: [-0.034, 0.030, -0.025], tuck: { p: [0.11, -0.29, -0.22], r: [32, 40, 26] }, hip: { p: [0.116, -0.158, -0.355], roll: 6 }, run: { p: [0.08, -0.185, -0.35], r: [-25, 50, 25] }, walk: { p: [0.012, -0.02, 0.014], r: [-3.4, 4.5, 3] }, ready: { p: [0, -0.014, 0.008], r: [-3.4, 1.8, 1.5] }, block: { p: [0, -0.085, 0.16], r: [44, 7, 7] }, arc: [0.008, -0.02, 0.016], arcR: [-2, 0, 3.4], sway: 0.95 },
  lmg: { lift: [-0.030, 0.026, 0.015], tuck: { p: [0.11, -0.31, -0.22], r: [28, 36, 22] }, hip: { p: [0.122, -0.186, -0.35], roll: 5 }, run: { p: [0.08, -0.215, -0.34], r: [-20, 44, 20] }, walk: { p: [0.012, -0.022, 0.014], r: [-3, 4, 3] }, ready: { p: [0, -0.016, 0.006], r: [-3, 1.6, 1.5] }, block: { p: [0, -0.09, 0.15], r: [40, 6, 6] }, arc: [0.008, -0.024, 0.016], arcR: [-2.2, 0, 3.4], sway: 1.05 },
  pistol: { lift: [-0.034, 0.046, 0], tuck: { p: [0.09, -0.24, -0.26], r: [48, 24, 14] }, hip: { p: [0.062, -0.128, -0.43], roll: 4 }, run: { p: [0.035, -0.135, -0.35], r: [-30, 30, 16] }, walk: { p: [0.004, -0.018, 0.045], r: [-3, 2, 2] }, ready: { p: [0, -0.018, 0.045], r: [-3.5, 0.8, 1] }, block: { p: [-0.01, -0.03, 0.13], r: [38, 6, 5] }, arc: [0, -0.004, 0.02], arcR: [1.2, 0, 1.5], sway: 1.5 },
};
/** guns that need their own spot at the hip: added to the class pose */
export const HIP = { scarh: { p: [0.008, -0.012, -0.02], roll: 0 } };
export const classOf = (w) => (w.sidearm ? 'pistol' : w.action === 'roller' ? 'smg' : w.action === 'belt' ? 'lmg' : w.action === 'bolt' || w.action === 'pump' ? 'long' : 'rifle');
const E = new THREE.Euler(0, 0, 0, 'YXZ'), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), m1 = new THREE.Matrix4();
const quat = (x, y, z, out) => out.setFromEuler(E.set(x * DEG, y * DEG, z * DEG, 'YXZ'));
const pulse = (t) => Math.exp(-(((t - 0.1) / 0.045) ** 2)) - 0.45 * Math.exp(-(((t - 0.24) / 0.06) ** 2)); // systole and rebound

export function createPose(ctx, recoil) {
  const vm = ctx.viewmodel, inner = vm.clipNode.children[0], P = new THREE.Vector3(), Q = new THREE.Quaternion(), aimM = new THREE.Matrix4(), aimI = new THREE.Matrix4(), tipM = new THREE.Matrix4(), hipQ = new THREE.Quaternion(), hipP = new THREE.Vector3();
  const lag = { pitch: new Osc(16, 0.5), yaw: new Osc(16, 0.5), roll: new Osc(12, 0.5), x: new Osc(13, 0.55), y: new Osc(13, 0.55), z: new Osc(11, 0.7) }, air = new Osc(13, 0.42), airP = new Osc(12, 0.45), settle = new Osc(24, 0.5), sprint = new Osc(11, 0.8), clipQ = new THREE.Quaternion(), clipP = new THREE.Vector3(), took = [0, 0];
  let cls = CLS.rifle, C = 'rifle', tuck = 0, bench = 0, reach = 1, t = 0, frame = 0, wallT = 0, heart = 0, breathPh = 0, vyaw = 0, vpitch = 0, wasAds = 0, low = 0, prone = 0, walk = 0, support = false, supportK = 0, lean = 0, steady = 1;
  const S = {
    aimM, tipM, free: { yaw: 0, pitch: 0 }, block: 0, ready: 0, stow: 0, canted: 0, k: 0, get sprint() { return sprint.x; }, get reach() { return reach; }, get tuck() { return tuck; }, supported: false, deployed: 0,
    /** test hooks: 0 switches a layer off */
    tune: { sway: 1, inertia: 1, bob: 1 },
    setModel(model, stats) {
      C = classOf(stats.weapon); cls = CLS[C]; S.relink(model); tipM.copy(restMatrix(model.muzzleTip, model, inner, m1)); va.setFromMatrixPosition(tipM); reach = -cls.hip.p[2] - va.z;
      vb.set(...cls.hip.p); const own = HIP[stats.id]; if (own) vb.add(va.clone().set(...own.p)); hipP.copy(vb); va.setFromMatrixPosition(tipM); // turn the bore towards a point 22 m down the view axis
      const by = vb.y + va.y; quat(Math.atan2(-by, 22) / DEG, Math.atan2(vb.x, 22) / DEG, 0, hipQ).multiply(quat(0, 0, cls.hip.roll + (own?.roll ?? 0), qa));
      const mk = Math.pow(3.2 / Math.max(stats.mass, 0.6), 0.22); for (const k of ['pitch', 'yaw']) lag[k].w = 16 * mk; for (const k of ['x', 'y', 'z']) lag[k].w = 13 * mk; settle.w = 24 * mk; sprint.w = clamp(11.5 * mk, 8.5, 14);
      for (const o of [...Object.values(lag), air, airP, settle]) o.reset();
    },
    relink(model) { restMatrix(model.aim, model, inner, aimM); aimI.copy(aimM).invert(); },
    /** look: aim change of this frame in rad. Returns the part the gun takes alone, so that the camera trails it. Behind the sights the gun and the view are one: the mouse moves both, at once. */
    freeAim(dt, dyaw, dpitch, ads, zoom, on) {
      const F = S.free, hip = 1 - ads, my = 5.5 * DEG * hip + 1e-6, mp = 3.6 * DEG * hip + 1e-6, w = on ? 0.45 * hip : 0, oy = F.yaw, op = F.pitch;
      const take = (x, d, max) => { const out = x * d > 0 ? 1 - Math.min(1, Math.abs(x) / max) ** 2 : 1; return clamp(x + clamp(d, -max, max) * w * out, -max, max); };
      F.yaw = take(F.yaw, dyaw, my); F.pitch = take(F.pitch, dpitch, mp);
      const back = Math.exp(-(on ? lerp(3.2, 14, ads) : 14) * dt); F.yaw *= back; F.pitch *= back; if (Math.abs(F.yaw) < 1e-7) F.yaw = 0; if (Math.abs(F.pitch) < 1e-7) F.pitch = 0;
      took[0] = F.yaw - oy; took[1] = F.pitch - op; return took;
    },
    probe(dt, h) {
      const cam = ctx.camera, W = ctx.world, pl = ctx.player; frame++;
      if (W?.raycast && frame % 3 === 0) {
        va.set(hipP.x * (1 - S.k), hipP.y * (1 - S.k) * 0.7, 0).applyMatrix4(cam.matrixWorld); vb.set(0, 0, -1).applyQuaternion(cam.quaternion); const hit = W.raycast(va, vb, reach + 0.25); wallT = hit && !(hit.surface === 'grass' || hit.surface === 'paper') ? clamp((reach + 0.07 - hit.distance) / 0.36) : 0;
      }
      if (W?.raycast && frame % 9 === 0) { support = false; if (Math.abs(pl.pitch) < 0.6 && pl.moving < 0.05 && pl.stance !== 'prone') { va.set(0, -0.06, -0.45).applyMatrix4(cam.matrixWorld); vb.set(0, -1, 0); const hit = W.raycast(va, vb, 0.72); support = !!hit && hit.normal.y > 0.7 && hit.point.y - pl.position.y > 0.45; } }
      S.block = damp(S.block, wallT, 13, dt); if (S.block < 1e-4) S.block = 0;
      const still = pl.moving < 0.05 && pl.grounded !== false; S.supported = still && (support || pl.stance === 'prone'); supportK = damp(supportK, S.supported ? 1 : 0, 6, dt);
      const dep = h.stats.bipod && still && (S.supported || pl.stance === 'crouch'); S.deployed = damp(S.deployed, dep ? 1 : 0, 7, dt); if (S.deployed < 1e-3) S.deployed = 0; h.bipodDeployed = !!dep; vm.bipodDeployed = S.deployed;
    },
    /** recoil modifier of the way the gun is held */
    hold(ads) { const pl = ctx.player, st = pl.stance === 'prone' ? 0.7 : pl.stance === 'crouch' ? 0.87 : 1; return st * lerp(1, 0.42, S.deployed) * lerp(1, 0.85, supportK * (1 - S.deployed)) * lerp(1.12, 1, ads) * (1 + 0.14 * Math.min(1, pl.moving) + 0.06 * Math.abs(pl.lean)) * (pl.grounded === false ? 1.25 : 1); },
    kickAds() { settle.v += 0.5; },
    step(dt, h, dyaw, dpitch) {
      const pl = ctx.player, A = h.ads, hipK = 1 - A, zoom = Math.max(1, h.zoom), T = S.tune; t += dt; if (t > 1e4) t = 0;
      const rt = Math.max(dt, ctx.realDt || 0); if (rt > 1e-6) { const f = 1 - Math.exp(-28 * rt); vyaw += (dyaw / rt - vyaw) * f; vpitch += (dpitch / rt - vpitch) * f; } // the mouse lives in real time, also in slow motion
      if (A > 0.86 && wasAds <= 0.86) settle.v -= 0.34; wasAds = A; settle.step(dt);
      low = damp(low, pl.stance === 'crouch' ? 1 : 0, 7, dt); prone = damp(prone, pl.stance === 'prone' ? 1 : 0, 6, dt); lean = damp(lean, pl.lean, 12, dt);
      const work = h.state === 'reload' || h.state === 'shell'; bench = damp(bench, work || h.state === 'inspect' || h.state === 'magCheck' ? 1 : 0, 7, dt); const run = pl.sprinting && !h.wantsGun ? (work ? 0.3 : 1) : 0; tuck = damp(tuck, pl.vaulting ? 1 : 0, pl.vaulting ? 13 : 8, dt); if (tuck < 1e-4) tuck = 0; sprint.step(dt, run); const sp = Math.max(0, sprint.x); walk = damp(walk, clamp(pl.moving * 1.1) * hipK * (h.idleFire > 0.5 ? 1 : 0), 6, dt);
      // --- pose anchors: hip > relaxed > carry > wall
      const k = (S.k = smoother(A)), carry = cls.walk, R = cls.ready, rel = S.ready * (1 - sp);
      P.copy(hipP); Q.copy(hipQ); P.x += carry.p[0] * walk + R.p[0] * rel; P.y += carry.p[1] * walk + R.p[1] * rel - 0.012 * low - 0.02 * prone; P.z += carry.p[2] * walk + R.p[2] * rel + 0.014 * low + 0.02 * prone; if (bench > 1e-4) { const b = smooth(bench); P.x += cls.lift[0] * b; P.y += cls.lift[1] * b; P.z += cls.lift[2] * b; }
      Q.multiply(quat(carry.r[0] * walk + R.r[0] * rel, carry.r[1] * walk + R.r[1] * rel, carry.r[2] * walk + R.r[2] * rel + 2.5 * low + 4 * prone, qa));
      if (sp > 1e-4) { P.lerp(va.set(...cls.run.p), sp); P.y -= 0.03 * Math.sin(Math.PI * clamp(sp)); Q.slerp(quat(...cls.run.r, qa), clamp(sp, 0, 1.06)); }
      if (k > 0) {
        m1.copy(aimI); vb.setFromMatrixPosition(m1); qb.setFromRotationMatrix(m1);
        if (S.canted > 1e-3) { quat(0, 0, 32 * S.canted, qa); vb.applyQuaternion(qa); qb.premultiply(qa); vb.x += 0.03 * S.canted; vb.y -= 0.042 * S.canted; }
        P.lerp(vb, k); Q.slerp(qb, k); const b = Math.sin(Math.PI * k); P.x += cls.arc[0] * b; P.y += cls.arc[1] * b; P.z += cls.arc[2] * b; Q.multiply(quat(cls.arcR[0] * b, cls.arcR[1] * b, cls.arcR[2] * b, qa));
        const o = settle.x; P.z -= o * 0.45 * k; P.y -= o * 0.16 * k; Q.multiply(quat(o * 26 * k / Math.sqrt(zoom), 0, o * 30 * k, qa));
      }
      if (S.block > 0) { const a = smooth(S.block / 0.45), b = smooth((S.block - 0.12) / 0.7), B = cls.block; P.z += B.p[2] * a; P.y += B.p[1] * b; P.x += B.p[0] * b; Q.premultiply(quat(B.r[0] * b, B.r[1] * b, B.r[2] * b, qa)); }
      if (tuck > 0) { P.lerp(va.set(cls.tuck.p[0], cls.tuck.p[1], cls.tuck.p[2]), tuck); Q.slerp(quat(cls.tuck.r[0], cls.tuck.r[1], cls.tuck.r[2], qa), tuck); }
      if (S.stow > 0) { P.y -= 0.5 * S.stow; P.z += 0.1 * S.stow; }
      // --- inertia: the mass trails the hands
      const L = lag, li = T.inertia, rk = lerp(1, 0.10 / Math.sqrt(zoom), A) * li, pk = lerp(1, 0.10, A) * li, ma = clamp(0.75 + h.stats.mass * 0.09, 0.8, 1.45), cy = clamp(vyaw, -7, 7), cp = clamp(vpitch, -6, 6);
      const c = Math.cos(pl.yaw), s = Math.sin(pl.yaw), v = pl.velocity, vr = c * v.x - s * v.z, vf = -s * v.x - c * v.z;
      L.yaw.step(dt, -cy * 1.05 * ma); L.pitch.step(dt, -cp * 0.95 * ma); L.roll.step(dt, cy * 1.5 - vr * 0.75); L.x.step(dt, cy * 0.0062 * ma - vr * 0.0022); L.y.step(dt, -cp * 0.0052 * ma); L.z.step(dt, vf * 0.0028);
      air.step(dt, pl.grounded === false ? clamp(-v.y * 0.0085, -0.03, 0.045) : 0); airP.step(dt, pl.grounded === false ? clamp(v.y * 1.1, -5, 4) : 0);
      P.x += L.x.x * pk + lean * 0.008 * hipK; P.y += L.y.x * pk + air.x * lerp(1, 0.25, A); P.z += L.z.x * pk;
      // --- step: the camera already bobs, the gun answers late and sideways
      const H = pl.headBob, amt = (H?.amount ?? clamp(pl.moving)) * T.bob * (0.35 + 0.65 * (ctx.settings.data.headBob ?? 1)), ph = H?.phase ?? t * 9, bk = amt * lerp(1, 0.09, A) * (1 + 1.3 * clamp(sp)), sn = Math.sin(ph - 0.55), s2 = Math.sin(ph * 2 - 1.5);
      P.x += sn * 0.0085 * bk; P.y += (s2 * 0.0062 - Math.abs(sn) * 0.002) * bk; P.z += Math.sin(ph * 2) * 0.004 * bk;
      // --- the body: breath, tremor, heart
      const strain = pl.strain ?? 0, tired = 1 + 2.2 * strain + (pl.breath < 0.25 && !pl.holdingBreath ? 0.6 : 0), heldTo = pl.holdingBreath ? 0.13 : 1; steady = damp(steady, heldTo, pl.holdingBreath ? 5 : 2.5, dt);
      const stance = pl.stance === 'prone' ? 0.3 : pl.stance === 'crouch' ? 0.62 : 1, base = h.stats.sway * cls.sway * stance * lerp(1, 0.32, supportK * (1 - S.deployed)) * lerp(1, 0.07, S.deployed) * (1 + 1.6 * pl.moving) * T.sway, am = base * tired * steady;
      breathPh += dt * (1.35 + 2.6 * strain) * (0.15 + 0.85 * steady); if (breathPh > 1e4) breathPh = 0; heart += dt * (1.12 + 1.1 * strain); if (heart >= 1) heart -= 1;
      const hb = pulse(heart) * (0.010 + 0.03 * strain) * base * lerp(1, 0.6, S.deployed);
      let sx = am * (0.105 * Math.sin(breathPh * 2 + 0.6) * 0.62 + 0.075 * noise1(t * 0.75, 41) + 0.022 * noise1(t * 3.7, 43)), sy = am * (0.105 * Math.sin(breathPh) + 0.085 * noise1(t * 0.62, 47) + 0.022 * noise1(t * 3.1, 53)); const sw = lerp(2.6, 0.5, A); sx = sx * sw + hb; sy = sy * sw + hb * 0.4;
      P.y += (Math.sin(breathPh) * 0.0016 * tired + 0.0008 * noise1(t * 0.9, 61)) * hipK * T.sway; P.x += 0.0012 * noise1(t * 0.7, 67) * hipK * T.sway;
      // --- free aim, inertia and sway swing the gun about the shoulder at the hip and about the eye behind the sights
      const cosP = Math.cos(pl.pitch); vb.set(0.09 * (1 - k), -0.15 * (1 - k), 0.06 * (1 - k));
      const rx = S.free.pitch / DEG + L.pitch.x * rk + airP.x * lerp(1, 0.2, A) + sx + Math.sin(ph * 2 + 0.4) * 0.55 * bk, ry = S.free.yaw / DEG * cosP + L.yaw.x * rk + sy + sn * 0.9 * bk, rz = L.roll.x * pk + sn * 1.5 * bk - lean * 3 * hipK;
      quat(rx, ry, rz, qa); P.sub(vb).applyQuaternion(qa).add(vb); Q.premultiply(qa);
    },
    /** adds recoil in gun space and writes the world pose */
    compose() {
      const g = recoil.gun, b = recoil.buzz, f = recoil.feel, cam = ctx.camera; E.set(g.pitch.x + b.x.x, g.yaw.x + b.y.x, g.roll.x + b.z.x, 'YXZ'); qa.setFromEuler(E);
      va.set(0, f.piv[0], f.piv[1]); vb.copy(va).applyQuaternion(qa); va.sub(vb); va.z += g.back.x * (1 - 0.38 * S.k); /* cheek weld: the head rides back with the stock */ va.y += g.lift.x; va.applyQuaternion(Q).add(P); qb.copy(Q).multiply(qa);
      vm.group.position.copy(va).applyMatrix4(cam.matrixWorld); vm.group.quaternion.copy(cam.quaternion).multiply(qb); vm.group.updateMatrixWorld(true);
    },
    toWorld(m, out) { return out.multiplyMatrices(inner.matrixWorld, m); },
    land(speed) { air.v -= clamp(speed, 0, 9) * 0.075; airP.v -= clamp(speed, 0, 9) * 9; }, dip(a) { air.v -= a; airP.v -= a * 60; },
    /** the head trails the gun: take the free-aim share of this frame out of the camera that the player just placed */
    turnCamera(dy, dp) { const cam = ctx.camera, yaw = ctx.player.yaw; if (!dy && !dp) return; cam.quaternion.premultiply(qa.setFromAxisAngle(va.set(Math.cos(yaw), 0, -Math.sin(yaw)), -dp)).premultiply(qa.setFromAxisAngle(Y, -dy)); cam.updateMatrixWorld(); },
  };
  return S;
}
