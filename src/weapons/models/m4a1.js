import * as THREE from 'three';
import { D } from '../parts/m4a1-dims.js';
import { decalSheet } from '../parts/m4a1-decals.js';
import { buildUpper, buildLower, buildInternals } from '../parts/m4a1-receiver.js';
import { buildBarrel, buildHandguard, buildSights, buildGrip, buildStock, buildMagazine } from '../parts/m4a1-furniture.js';
import { buildClips, FRESH_MAG } from '../parts/m4a1-clips.js';

export default function build({ M, kit: K, opts: O, stats }) {
  const root = new THREE.Group(), P = {}, order = [], marks = decalSheet();
  const part = (name, { parent, ...o } = {}) => { const p = new K.Part(name, o); p.host = parent; P[name] = p; order.push(p); return p; };
  const B = { K, M, O, part, marks, stats };
  buildUpper(B); buildLower(B); buildInternals(B); buildGrip(B); buildStock(B);
  const { shoulder } = buildBarrel(B), H = buildHandguard({ ...B, shoulder });
  const longOptic = !['iron', 't2', 'holo', 'rmr'].includes(O.optic), irons = longOptic ? null : buildSights({ ...B, front: H.front != null ? H.front + 0.0140 : null });
  const mag = buildMagazine(B);
  const rd = K.cartridge('556'), round = part('round', { pivot: [0, 0, D.BOLT_FACE] }), at = { p: [0, 0, D.BOLT_FACE + 0.0012] }; round.add([rd.case, rd.primer], M.brass, at); round.add(rd.bullet, M.copper, at);
  for (const p of order) { p.build(p.host?.group ?? root); if (p.host) p.group.position.set(...p.pivot.map((v, i) => v - p.host.pivot[i])); }
  marks.build();
  const parts = Object.fromEntries(order.filter((p) => !p.host).map((p) => [p.name, p.group]));

  const a = (n, p, r, u, on) => K.anchor(root, n, p, r, u, on);
  const anchors = {
    muzzle: a('muzzle', [0, 0, shoulder], [0, 0, 0], { boreR: 0.00285, threadR: 0.00635 }, P.barrel),
    optic: a('optic', [0, D.RAIL, -0.040], [0, 0, 0], {}, P.upper),
    sight: a('sight', [0, D.SIGHT, D.REAR_SIGHT_Z + 0.072]),
    underbarrel: a('underbarrel', H.under, [0, 0, 180], {}, P.handguard),
    tactical: a('tactical', H.tac.p, H.tac.r, {}, P.handguard),
    ejection: a('ejection', [0.0175, 0.002, -0.078], [0, -14, 12]),
    gripR: a('gripR', [0, -0.0830, 0.0580], [21.5, 0, 0], { pose: 'pistolGrip', radius: 0.0190 }),
    gripL: a('gripL', [0, H.gripL.y, H.gripL.z], [-90, 0, 0], { pose: 'handguard', radius: H.gripL.radius }, P.handguard),
    gripMag: a('gripMag', [0, mag.gripY, mag.gripZ], [10, -55, 0], { pose: 'mag', radius: mag.gripR }, P.magazine),
    gripCharge: a('gripCharge', [-0.0170, 0.0216, D.REAR + 0.0070], [0, 0, -90], { pose: 'charge', radius: 0.0060 }, P.chargingHandle),
    gripCatch: a('gripCatch', [-0.0183, -0.0180, -0.0460], [0, -90, -40], { pose: 'flat', radius: 0.0010 }, P.lower),
  };

  // the dust cover is shut until the bolt first moves, then stays open
  const cover = parts.dustCover, coverRest = cover.quaternion.clone(), axis = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), boltZ = parts.bolt.position.z, bounce = { x: 0, v: 0 };
  let opened = false, ammo = 30, shown = -1;
  const show = (g, on) => { for (const c of g.children) c.visible = on; };
  const loaded = (n) => { show(mag.rounds.group, n > 0); show(mag.follower.group, n < 1); };
  return {
    root, parts, anchors,
    motion: {
      bolt: { p: [0, 0, D.TRAVEL] }, buffer: { p: [0, 0, D.TRAVEL] }, trigger: { r: [-11, 0, 0] }, hammer: { r: [72, 0, 0] }, round: { manual: true }, chargingHandle: { manual: true },
      selector: { axis: [1, 0, 0], modes: { safe: 0, semi: -90, auto: -180 } }, boltCatch: { r: [0, 0, 0] },
    },
    explode: {
      upper: [0, 0.100, 0], dustCover: [0.045, 0.100, 0], rearSight: [0, 0.140, 0], rearBase: [0, 0.118, 0], chargingHandle: [0, 0.235, 0.075], bolt: [0, 0.300, 0.020], round: [0, 0.300, -0.075],
      barrel: [0, 0.100, -0.115], handguard: [0, -0.030, -0.150], frontSight: [0, -0.005, -0.150], frontBase: [0, -0.018, -0.150],
      magazine: [0, -0.110, -0.020], grip: [0, -0.070, 0.035], stock: [0, 0, 0.190], buffer: [0, 0.110, 0.140], bufferSpring: [0, 0.152, 0.120],
      trigger: [0, 0.052, 0.012], hammer: [0, 0.040, -0.040], selector: [-0.060, 0, 0.012], boltCatch: [-0.050, 0.012, -0.012], magRelease: [0.050, 0, 0],
    },
    clips: buildClips(),
    setAmmo(n, max, chambered) { ammo = n; loaded(n); show(parts.round, chambered !== 0 && chambered !== false); },
    onOptic(on) { if (!on || !irons) return; parts.rearSight.rotation.x = -Math.PI / 2; if (parts.frontSight) parts.frontSight.rotation.x = Math.PI / 2; },
    update(dt, vm) {
      const travel = parts.bolt.position.z - boltZ, ex = vm.dist > 0; if (travel > 0.003) opened = true;
      const goal = opened || ex ? 1 : 0; bounce.v += ((goal - bounce.x) * 5200 - bounce.v * 62) * Math.min(dt, 0.004); bounce.x += bounce.v * Math.min(dt, 0.004); if (dt < 5e-4 || ex) { bounce.x = goal; bounce.v = 0; } if (bounce.x > 1.0) { bounce.x = 1; bounce.v *= -0.35; }
      cover.quaternion.copy(coverRest).multiply(q.setFromAxisAngle(axis, -bounce.x * 157 * Math.PI / 180));
      if (vm.dist < 0.01) parts.bufferSpring.scale.z = 1 - Math.max(0, travel) / 0.182; else parts.bufferSpring.scale.z = 1;
      if (vm.dist < 0.01) parts.bufferSpring.position.z = 0.08 + Math.max(0, travel);
      const n = vm.player.name, f = FRESH_MAG[n], want = f == null ? -1 : vm.player.t >= f ? 30 : n === 'reloadEmpty' ? 0 : -1; if (want !== shown) { shown = want; loaded(want < 0 ? ammo : want); } // the spent magazine falls empty, the fresh one comes up full
    },
  };
}
