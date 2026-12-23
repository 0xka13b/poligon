import * as THREE from 'three';
import { D } from '../parts/m249-dims.js';
import { decalSheet } from '../parts/m4a1-decals.js';
import { buildBarrel, buildFore } from '../parts/m249-front.js';
import { buildReceiver, buildCover, buildAction } from '../parts/m249-receiver.js';
import { buildStock, buildBox } from '../parts/m249-rear.js';
import { buildBelt } from '../parts/m249-belt.js';
import { buildClips, beltPose, FRESH, LID } from '../parts/m249-clips.js';
import { soft } from '../parts/m249-geo.js';

export default function build({ M, kit: K, opts: O, stats }) {
  const root = new THREE.Group(), P = {}, marks = decalSheet(), part = (n, o) => (P[n] = new K.Part(n, o)), B = { K, M, O, part, marks };
  buildReceiver(B); buildCover(B); buildAction(B); const { shoulder } = buildBarrel(B); buildFore(B); buildStock(B); const box = buildBox(B), belt = buildBelt(B);
  // sheet pressings polish on the high spots only: calmer edge wear than machined parts
  for (const [n, k] of [['body', 0.42], ['barrel', 0.6], ['grip', 0.5], ['feedCover', 0.8], ['feedTray', 0.5], ['stock', 0.6]]) for (const m of [M.receiver, M.steel]) for (const g of P[n].items.get(m) ?? []) soft(g, k);
  for (const p of Object.values(P)) p.build(root); marks.build();
  const parts = Object.fromEntries(Object.entries(P).map(([k, p]) => [k, p.group])), a = (n, p, r, u, on) => K.anchor(root, n, p, r, u, on), bipod = O.underbarrel === 'bipod';
  const anchors = {
    muzzle: a('muzzle', [0, 0, shoulder], [0, 0, 0], { boreR: 0.00285, threadR: 0.0063 }, P.barrel),
    optic: a('optic', [0, D.RAIL, -0.098], [0, 0, 0], {}, P.feedCover),
    sight: a('sight', [0, D.SIGHT, D.REAR_Z + 0.074]),
    underbarrel: a('underbarrel', bipod ? [0, -0.0460, -0.4675] : [0, -0.0668, -0.352], [0, 0, 180], {}, bipod ? P.gasTube : P.handguard),
    tactical: a('tactical', [0.0352, -0.030, -0.386], [0, 0, -90], {}, P.handguard),
    ejection: a('ejection', [0.0245, -0.030, -0.134], [0, -8, -20]),
    gripR: a('gripR', [0, -0.1060, 0.0470], [18, 0, 0], { pose: 'pistolGrip', radius: 0.0200 }),
    gripL: a('gripL', [0, -0.0340, -0.345], [-90, 0, 0], { pose: 'handguard', radius: 0.0270 }, P.handguard),
    gripMag: a('gripMag', box.grip, [90, 0, 150], { pose: 'flat', radius: box.radius }, P.magazine),
    gripCover: a('gripCover', [0, 0.0210, -0.0400], [90, -90, 35], { pose: 'mag', radius: 0.0280 }, P.feedCover),
    gripFlip: a('gripFlip', [-0.0290, 0.0240, -0.0900], [0, 0, 0], { pose: 'mag', radius: 0.0200 }, P.feedCover),
    gripTray: a('gripTray', [-0.030, D.ROUND_Y, -0.155], [0, 0, 0], { pose: 'pinch', radius: 0.0058 }, P.feedTray),
    gripCharge: a('gripCharge', [0.0490, -0.0098, -0.1930], [35, 0, -90], { pose: 'charge', radius: 0.0080, hand: 'R' }, P.chargingHandle),
    gripBelt: a('gripBelt', [0, 0, 0], [0, 0, 0], { pose: 'pinch', radius: 0.0058 }, P.belt),
  };
  // the lid is held by its left edge while it stands open, with the forearm coming from below as in gripCover
  anchors.gripFlip.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -LID * Math.PI / 180).multiply(anchors.gripCover.quaternion); anchors.gripTray.quaternion.copy(belt.HOLD);
  const st = belt.st, boltZ = parts.bolt.position.z; let ammo = belt.N, last = belt.N, cap = stats?.magSize ?? 200;
  const spring = parts.recoilSpring, sz = spring.position.z;
  const boxP = parts.magazine.position.clone(), boxQ = parts.magazine.quaternion.clone(); belt.place(boxP, boxQ, anchors.gripBelt);
  return {
    root, parts, anchors, openBolt: true, lockOpen: 1,
    motion: { bolt: { p: [0, 0, D.TRAVEL] }, trigger: { r: [-14, 0, 0] }, selector: { axis: [0, 0, 1], modes: { safe: -0.33, auto: 0.14 } }, chargingHandle: { manual: true }, feedCover: { manual: true }, belt: { manual: true } },
    explode: {
      feedCover: [0, 0.120, 0], feedTray: [0, 0.062, 0], bolt: [0, 0.215, -0.02], recoilSpring: [0, 0.215, 0.075], guideRod: [0, 0.215, 0.135], barrel: [0, 0.040, -0.130], gasTube: [0, 0, -0.130], handguard: [0, -0.060, -0.130],
      magazine: [-0.02, -0.090, 0], belt: [-0.090, 0.030, 0], grip: [0, -0.050, 0.030], selector: [0.060, -0.050, 0.030], trigger: [0, -0.078, -0.070], stock: [0, 0, 0.150], chargingHandle: [0.075, 0, 0],
    },
    clips: buildClips(),
    setAmmo(n, max) { cap = max || cap; if (n === last - 1) st.feed = Math.min(st.feed + 1, 1.2); last = ammo = n; },
    update(dt, vm) {
      const name = vm.player.name, t = vm.player.t, fresh = FRESH[name], pose = beltPose(name, t);
      const on = fresh != null && t >= fresh ? belt.N : name === 'reloadEmpty' ? 0 : ammo; st.on = Math.min(on, belt.N); belt.paint(fresh != null && t >= fresh ? cap : ammo); parts.belt.visible = st.on > 0;
      if (vm.cyc) { if (!st.kick) { st.kick = 1; st.vel += 0.55 + Math.sin(vm.cyc.dur * 1e3 + ammo * 2.4) * 0.35; } } else st.kick = 0;
      st.feed = Math.max(0, st.feed - dt / 0.034); const h = Math.min(dt, 0.02) / 3; for (let i = 0; i < 3; i++) { st.vel += (-st.wob * 2600 - st.vel * 26) * h; st.wob += st.vel * h; } st.wob = Math.max(-0.007, Math.min(0.007, st.wob));
      st.w = pose.w; st.lift = pose.lift; if (vm.dist) st.on = Math.min(st.on, 12); belt.place(vm.dist ? boxP : parts.magazine.position, vm.dist ? boxQ : parts.magazine.quaternion, anchors.gripBelt); // the stripped view shows the belt as one loose piece
      const travel = vm.dist ? 0 : parts.bolt.position.z - boltZ; spring.scale.z = 1 - Math.max(0, travel) / 0.125; if (!vm.dist) spring.position.z = sz;
    },
  };
}
