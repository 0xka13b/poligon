import * as THREE from 'three';
import { ClipPlayer, sample, sampleAt, stepped } from './clip.js';
import { assembleWeapon } from './assemble.js';
import { createHands } from './hands.js';
import { DEG, clamp, damp, smooth } from '../core/math.js';
const v = [0, 0, 0], q = new THREE.Quaternion(), e = new THREE.Euler(), V = new THREE.Vector3(), m1 = new THREE.Matrix4();
const P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S1 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const KEEP = 12, BLEND = 0.15; // built guns kept in memory; seconds to blend over a cut between two clips
/**
 * Owns the visible gun: part animation (fire cycle, bolt lock, clips), hand targets. WHERE the gun is held is decided by handling.js, which writes `group`.
 * group (world pose of gun space, set by handling) > clipNode (clip offset, pivots at the pistol grip) > model.root
 */
export function createViewmodel(ctx) {
  const group = new THREE.Group(), clipNode = new THREE.Group(), inner = new THREE.Group(), PIVOT = [0, -0.05, 0.03];
  group.name = 'viewmodel'; clipNode.position.set(...PIVOT); inner.position.set(-PIVOT[0], -PIVOT[1], -PIVOT[2]); clipNode.add(inner); group.add(clipNode); ctx.scene.add(group);
  const hands = createHands(ctx); ctx.scene.add(hands.group);
  // camera-space rest spots for hands that leave the gun (also legal clip `at` names)
  const FREE = { pouch: { p: [-0.10, -0.46, -0.12], r: [-60, 20, 30] }, pouchR: { p: [0.16, -0.46, -0.10], r: [-60, -20, -30] }, offscreen: { p: [-0.25, -0.6, -0.1], r: [-40, 0, 0] }, offscreenR: { p: [0.28, -0.6, -0.1], r: [-40, 0, 0] }, chest: { p: [-0.06, -0.3, -0.2], r: [-50, 30, 20] } };
  const cache = new Map(), hold = (side) => ({ side, matrix: new THREE.Matrix4(), q: new THREE.Quaternion(), at: { from: '', to: '', k: 1 }, pose: '', radius: 0.02, trigger: 0, onTrigger: false, data: null, blend: 1, from: '', to: '', cut: false }), HL = hold('L'), HR = hold('R'), FREEHOLD = { pose: 'open', radius: 0.03 };
  const rawP = new THREE.Vector3(), rawQ = new THREE.Quaternion(), offP = new THREE.Vector3(), offQ = new THREE.Quaternion(), Q0 = new THREE.Quaternion(); let serial = -1, off = 0;
  const drop = (m) => { m.dispose(); for (const x of Object.values(m.M)) x?.dispose?.(); m.root.traverse((o) => { if (o.isMesh && o.userData.decal) { o.material.map?.dispose(); o.material.dispose(); } }); };
  /** Building a gun blocks for up to seconds, so finished ones stay: switching back costs nothing. */
  async function built(id, loadout) {
    const key = id + JSON.stringify(loadout); let p = cache.get(key); if (p) cache.delete(key); else p = assembleWeapon(id, loadout); cache.set(key, p); let m; try { m = await p; } catch (err) { if (cache.get(key) === p) cache.delete(key); throw err; }
    for (const [k, o] of cache) { if (cache.size <= KEEP) break; if (o === p) continue; const old = await o.catch(() => null); if (old && old === vm.model) continue; if (cache.get(k) === o) { cache.delete(k); if (old) drop(old); } }
    return m;
  }
  /** plain anchor pose in the world; returns what the hand has to know about it */
  function spot(n, dflt, p, qq) {
    const f = FREE[n]; if (f) { m1.compose(p.set(f.p[0], f.p[1], f.p[2]), Q2.setFromEuler(e.set(f.r[0] * DEG, f.r[1] * DEG, f.r[2] * DEG, 'XYZ')), ONE).premultiply(ctx.camera.matrixWorld).decompose(p, qq, S1); return FREEHOLD; }
    const M = vm.model, o = n === 'gripL' ? M.gripL : M.anchors[n] ?? M.anchors[dflt]; o.matrixWorld.decompose(p, qq, S1); return o.userData;
  }
  function holdOf(h, c, t) {
    const L = h.side === 'L', tr = L ? c?.handL : c?.handR, dflt = L ? 'gripL' : 'gripR', { from, to, k } = sampleAt(tr?.at, t, dflt, h.at);
    const ua = spot(from, dflt, P1, h.q); let ub = ua; if (to !== from) { ub = spot(to, dflt, P2, Q1); P1.lerp(P2, k); h.q.slerp(Q1, k); }
    if (tr?.p) { sample(tr.p, t, v); P1.add(V.set(v[0], v[1], v[2]).applyQuaternion(clipNode.getWorldQuaternion(Q2))); } if (tr?.r) { sample(tr.r, t, v); h.q.multiply(q.setFromEuler(e.set(v[0] * DEG, v[1] * DEG, v[2] * DEG, 'XYZ'))); }
    const u = k < 0.5 ? ua : ub; h.matrix.compose(P1, h.q, ONE); h.pose = stepped(tr?.pose, t, null) ?? u.pose ?? 'handguard'; h.radius = u.radius ?? 0.02; h.trigger = L ? 0 : vm.triggerPull; h.onTrigger = !L && !!vm.fingerOn; h.data = u; h.blend = k; h.from = from; h.to = to; h.cut = vm.cut; return h;
  }
  const vm = {
    group, clipNode, hands, model: null, cameraKick: new THREE.Vector3(), clips: null,
    cyc: null, lock: 0, lockTarget: 0, triggerPull: 0, hammerDown: false, dist: 0,
    player: null, FREE,
    async load(id, loadout) {
      const token = (vm.token = Symbol()), model = await built(id, loadout); if (vm.token !== token) return null;
      if (vm.model !== model) vm.model?.root.removeFromParent(); vm.player.stop(); serial = -1; off = 0; vm.cyc = null; vm.lock = vm.lockTarget = 0; vm.model = model; inner.add(model.root); ctx.bus.emit('weapon:model', { model }); return model;
    },
    /** builds a gun ahead of time */
    async warm(id, loadout) { const m = await built(id, loadout); m.fuse?.(); hands.prepare(m); },
    play(name, opts = {}) { const c = vm.model?.clips?.[name] ?? DEFAULT_CLIPS[name]; if (!c) { opts.onDone?.(); return false; } vm.player.play(name, c, opts); return c; },
    /** visual action cycle. last=true: hold open if the weapon does. dur: seconds for the full stroke */
    fire({ last = false } = {}) { const w = vm.model.spec; vm.cyc = { t: 0, last: last && w.holdOpen, dur: Math.min(60 / w.rpm * 0.8, w.sidearm ? 0.085 : 0.075) }; vm.hammerDown = true; },
    setLocked(b) { vm.lockTarget = b ? 1 : 0; if (b) vm.lock = 1; },
    /** world transform of a named anchor ('muzzleTip' | 'ejection' | 'aim' | ...) */
    world(name, pos, quat) { const o = name === 'muzzleTip' ? vm.model.muzzleTip : name === 'aim' ? vm.model.aim : vm.model.anchors[name]; o.updateWorldMatrix(true, false); o.matrixWorld.decompose(pos ?? P1, quat ?? Q1, V); return o; },
    update(dt) {
      const M = vm.model; if (!M) return; vm.player.update(dt); const c = vm.player.clip, t = vm.player.t;
      sample(c?.weapon?.p, t, v); clipNode.position.set(PIVOT[0] + v[0], PIVOT[1] + v[1], PIVOT[2] + v[2]); sample(c?.weapon?.r, t, v); clipNode.quaternion.setFromEuler(e.set(v[0] * DEG, v[1] * DEG, v[2] * DEG, 'YXZ'));
      // a clip that starts away from where the last one stopped is eased in, never popped
      const cut = (vm.cut = serial >= 0 && vm.player.serial !== serial); serial = vm.player.serial; if (cut) { offP.subVectors(rawP, clipNode.position); offQ.copy(rawQ).multiply(q.copy(clipNode.quaternion).invert()); off = offP.lengthSq() > 1e-8 || Math.abs(offQ.w) < 0.999999 ? 1 : 0; }
      if (off > 0) { off = Math.max(0, off - dt / BLEND); const k = smooth(off); clipNode.position.addScaledVector(offP, k); clipNode.quaternion.premultiply(q.copy(Q0).slerp(offQ, k)); } rawP.copy(clipNode.position); rawQ.copy(clipNode.quaternion);
      sample(c?.camera?.r, t, v); vm.cameraKick.set(v[0] * DEG, v[1] * DEG, v[2] * DEG);
      // --- fire cycle: 0 closed .. 1 fully open
      let open = 0; if (vm.cyc) { const k = (vm.cyc.t += dt) / vm.cyc.dur; open = k < 0.4 ? Math.sin(k / 0.4 * Math.PI / 2) : 1 - ((k - 0.4) / 0.6) ** 1.6; if (vm.cyc.last && k >= 0.4) { vm.lock = vm.lockTarget = 1; vm.cyc = null; } else if (k >= 1) { vm.cyc = null; open = 0; vm.hammerDown = false; } }
      vm.lock = vm.lockTarget ? 1 : Math.max(0, vm.lock - dt / 0.022); open = Math.max(open, vm.lock * (M.lockOpen ?? 0.92)); vm.open = open;
      if (M.openBolt) open = vm.cyc ? 1 - open : 1 - vm.lock; // belt guns rest open and slam forward
      for (const k in M.parts) {
        const g = M.parts[k];
        const r = M.rest[k], mo = M.motion?.[k]; g.position.copy(r.p); g.quaternion.copy(r.q); let a = 0;
        if (mo) { a = mo.drive === 'trigger' || k === 'trigger' ? vm.triggerPull : k === 'hammer' ? (vm.hammerDown && open < 0.1 ? 0 : 1) : k === 'selector' ? 0 : mo.manual ? 0 : open; if (mo.from != null) a = clamp((a - mo.from) / ((mo.to ?? 1) - mo.from));
          if (k === 'selector') { const s = mo.modes?.[vm.mode] ?? 0; vm.sel = damp(vm.sel ?? s, s, 30, dt); g.quaternion.multiply(q.setFromAxisAngle(V.set(mo.axis?.[0] ?? 1, mo.axis?.[1] ?? 0, mo.axis?.[2] ?? 0), vm.sel * DEG)); }
          else { if (mo.p) g.position.addScaledVector(V.set(mo.p[0], mo.p[1], mo.p[2]), a); if (mo.r) g.quaternion.multiply(q.setFromEuler(e.set(mo.r[0] * DEG * a, mo.r[1] * DEG * a, mo.r[2] * DEG * a, 'XYZ'))); } }
        const tr = c?.parts?.[k]; if (tr) { sample(tr.p, t, v); g.position.x += v[0]; g.position.y += v[1]; g.position.z += v[2]; sample(tr.r, t, v); g.quaternion.premultiply(q.setFromEuler(e.set(v[0] * DEG, v[1] * DEG, v[2] * DEG, 'XYZ'))); }
        g.visible = !!stepped(tr?.v, t, 1); if (vm.dist && M.explode?.[k]) g.position.addScaledVector(V.set(...M.explode[k]), vm.dist);
      }
      M.update?.(dt, vm); M.optic?.update?.(dt, vm); M.tactical?.update?.(dt, vm); M.under?.update?.(dt, vm);
      group.updateMatrixWorld(true); this.updateHands(dt, c, t);
    },
    updateHands(dt, c, t) {
      if (hands.group.visible) hands.update(dt, holdOf(HL, c, t), holdOf(HR, c, t));
    },
  };
  vm.player = new ClipPlayer((name, clip) => { if (name === 'boltForward') vm.setLocked(false); if (name === 'boltLock') vm.setLocked(true); ctx.bus.emit('weapon:mech', { type: name, clip, weapon: vm.model.id, model: vm.model }); });
  return vm;
}
// Fallbacks so that every weapon always has every clip; a weapon file overrides them with its own.
export const DEFAULT_CLIPS = {
  draw: { duration: 0.55, weapon: { p: [[0, [0.05, -0.28, 0.08]], [0.5, [0, 0, 0], 'out']], r: [[0, [-38, 18, 14]], [0.5, [0, 0, 0], 'out']] }, events: [[0.02, 'cloth'], [0.4, 'tap']] },
  holster: { duration: 0.3, weapon: { p: [[0, [0, 0, 0]], [0.3, [0.05, -0.3, 0.06], 'in']], r: [[0, [0, 0, 0]], [0.3, [-35, 15, 10], 'in']] }, events: [[0, 'cloth']] },
  fireMode: { duration: 0.28, weapon: { r: [[0, [0, 0, 0]], [0.1, [0, 0, -3]], [0.28, [0, 0, 0]]] }, events: [[0.08, 'selector']] },
  magCheck: { duration: 1.9, weapon: { p: [[0, [0, 0, 0]], [0.35, [-0.03, 0.03, 0.05]], [1.5, [-0.03, 0.03, 0.05]], [1.9, [0, 0, 0]]], r: [[0, [0, 0, 0]], [0.35, [18, 12, -28]], [1.5, [20, 14, -30]], [1.9, [0, 0, 0]]] }, parts: { magazine: { p: [[0.4, [0, 0, 0]], [0.6, [0, -0.09, 0.01]], [1.2, [0, -0.09, 0.01]], [1.4, [0, 0, 0], 'in']] } }, handL: { at: [[0, 'gripL'], [0.35, 'gripMag'], [1.45, 'gripMag'], [1.85, 'gripL']] }, events: [[0.42, 'magOut'], [1.4, 'magIn']] },
  reload: { duration: 2.3, weapon: { p: [[0, [0, 0, 0]], [0.3, [-0.01, 0.02, 0.03]], [1.8, [-0.01, 0.02, 0.03]], [2.3, [0, 0, 0]]], r: [[0, [0, 0, 0]], [0.3, [14, 8, -20]], [1.4, [12, 8, -22]], [1.5, [16, 8, -20], 'snap'], [2.3, [0, 0, 0]]] }, parts: { magazine: { p: [[0.45, [0, 0, 0]], [0.75, [0, -0.35, 0.05], 'in'], [0.9, [-0.05, -0.4, 0.1]], [1.4, [0, 0, 0], 'in']] } }, handL: { at: [[0, 'gripL'], [0.4, 'gripMag'], [1.6, 'gripMag'], [2.1, 'gripL']] }, events: [[0.45, 'magOut'], [0.8, 'cloth'], [1.4, 'magIn'], [1.4, 'ammo']] },
  reloadEmpty: { duration: 2.7, weapon: { p: [[0, [0, 0, 0]], [0.3, [-0.01, 0.02, 0.03]], [2.2, [-0.01, 0.02, 0.03]], [2.7, [0, 0, 0]]], r: [[0, [0, 0, 0]], [0.3, [14, 8, -20]], [1.4, [12, 8, -22]], [1.5, [16, 8, -20], 'snap'], [2.7, [0, 0, 0]]] }, parts: { magazine: { p: [[0.45, [0, 0, 0]], [0.75, [0, -0.35, 0.05], 'in'], [0.9, [-0.05, -0.4, 0.1]], [1.4, [0, 0, 0], 'in']] } }, handL: { at: [[0, 'gripL'], [0.4, 'gripMag'], [1.6, 'gripMag'], [2.5, 'gripL']] }, events: [[0.45, 'magOut'], [0.8, 'cloth'], [1.4, 'magIn'], [1.4, 'ammo'], [2.0, 'boltForward']] },
  inspect: { duration: 4.6, weapon: { p: [[0, [0, 0, 0]], [0.6, [-0.05, 0.05, 0.02]], [2.0, [-0.05, 0.05, 0.02]], [2.6, [-0.04, 0.05, 0.0]], [4.0, [-0.04, 0.05, 0]], [4.6, [0, 0, 0]]], r: [[0, [0, 0, 0]], [0.6, [8, 52, 14]], [2.0, [6, 58, 18]], [2.6, [10, -48, -30]], [4.0, [8, -54, -34]], [4.6, [0, 0, 0]]] }, events: [[0.1, 'cloth'], [2.2, 'cloth']] },
  cycle: { duration: 0.7, weapon: { r: [[0, [0, 0, 0]], [0.25, [4, 0, -5]], [0.7, [0, 0, 0]]] }, events: [[0.2, 'boltBack'], [0.22, 'eject'], [0.45, 'boltForward']] },
};
