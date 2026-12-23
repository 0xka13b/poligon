import * as THREE from 'three';
import { D } from '../parts/scarh-dims.js';
import { decalSheet } from '../parts/scarh-decals.js';
import { buildUpper, buildLower, buildInternals } from '../parts/scarh-receiver.js';
import { buildBarrel, buildSights, buildHandguard, buildGrip, buildStock, buildMagazine } from '../parts/scarh-furniture.js';
import { buildClips, FRESH_MAG } from '../parts/scarh-clips.js';

export default function build({ M, kit: K, opts: O, stats }) {
  const root = new THREE.Group(), P = {}, order = [], marks = decalSheet();
  const part = (name, { parent, ...o } = {}) => { const p = new K.Part(name, o); p.host = parent; P[name] = p; order.push(p); return p; };
  const B = { K, M, O, part, marks, stats };
  buildUpper(B); buildLower(B); buildInternals(B);
  const { shoulder } = buildBarrel(B), H = buildHandguard(B); buildSights({ ...B, part: (n, o) => (n === 'barrel2' ? P.barrel : part(n, o)) });
  buildGrip({ ...B, part: () => P.lower }); buildStock({ ...B, part: (n, o) => (n === 'hinge' ? P.upper : part(n, o)) });
  const mag = buildMagazine(B);
  const rd = K.cartridge('762n'), round = part('round', { pivot: [0, 0, D.BOLT_FACE] }), at = { p: [0, 0, D.BOLT_FACE + 0.0014] }; round.add([rd.case, rd.primer], M.brass, at); round.add(rd.bullet, M.copper, at);
  for (const p of order) { p.build(p.host?.group ?? root); if (p.host) p.group.position.set(...p.pivot.map((v, i) => v - p.host.pivot[i])); }
  marks.build();
  const parts = Object.fromEntries(order.filter((p) => !p.host).map((p) => [p.name, p.group]));

  const a = (n, p, r, u, on) => K.anchor(root, n, p, r, u, on);
  const anchors = {
    muzzle: a('muzzle', [0, 0, shoulder], [0, 0, 0], { boreR: 0.0039, threadR: 0.0084 }, P.barrel),
    optic: a('optic', [0, D.RAIL, -0.0350], [0, 0, 0], {}, P.upper),
    sight: a('sight', [0, D.SIGHT, D.REAR_Z + 0.0800]),
    underbarrel: a('underbarrel', [0, H.under, -0.2750], [0, 0, 180], {}, P.forend),
    tactical: a('tactical', [D.HW + 0.0082, 0.0035, -0.3080], [0, 0, -90], {}, P.upper),
    ejection: a('ejection', [0.0225, 0.0050, -0.0950], [0, -16, 14]),
    gripR: a('gripR', [0, -0.1080, 0.0550], [27, 0, 0], { pose: 'pistolGrip', radius: 0.0200 }),
    gripL: a('gripL', [0, -0.0060, -0.2650], [-90, 0, 0], { pose: 'handguard', radius: 0.0250 }, P.forend),
    gripMag: a('gripMag', [0, mag.gripY, mag.gripZ], [8, -55, 0], { pose: 'mag', radius: 0.0230 }, P.magazine),
    gripCharge: a('gripCharge', [-0.0410, 0.0060, -0.1465], [0, 0, -90], { pose: 'charge', radius: 0.0060 }, P.chargingHandle),
    gripCatch: a('gripCatch', [-0.0060, -0.0360, -0.0700], [6, -62, 0], { pose: 'mag', radius: 0.0210 }, P.lower),
  };

  let ammo = 20, shown = -1; const rest = parts.bolt.position.z, small = ['iron', 't2', 'holo', 'rmr'].includes(O.optic);
  const show = (g, on) => { for (const c of g.children) c.visible = on; }, loaded = (n) => { show(mag.rounds.group, n > 0); show(mag.follower.group, n < 1); };
  return {
    root, parts, anchors,
    motion: {
      bolt: { p: [0, 0, D.TRAVEL] }, chargingHandle: { p: [0, 0, D.TRAVEL] }, trigger: { r: [-12, 0, 0] }, hammer: { r: [62, 0, 0] }, round: { manual: true },
      selector: { axis: [1, 0, 0], modes: { safe: 0, semi: -90, auto: -180 } },
    },
    explode: {
      upper: [0, 0.085, 0], rearBase: [0, 0.125, 0], rearSight: [0, 0.150, 0], chargingHandle: [-0.090, 0.085, 0], bolt: [0, 0.225, 0.060], guideRod: [0, 0.225, 0.120], recoilSpring: [0, 0.225, 0.120], round: [0, 0.225, 0.000],
      barrel: [0, 0.020, -0.190], frontSight: [0, 0.045, -0.190], forend: [0, -0.045, -0.080], stock: [0, 0.040, 0.130],
      magazine: [0, -0.110, 0], trigger: [0, 0.062, 0.030], hammer: [0, 0.058, -0.020], selector: [-0.070, 0, 0], boltCatch: [-0.055, 0.010, 0], magRelease: [-0.055, -0.020, 0],
    },
    clips: buildClips(mag),
    setAmmo(n, max, chambered) { ammo = n; loaded(n); show(parts.round, chambered !== 0 && chambered !== false); },
    onOptic(on) { if (!on) return; parts.frontSight.rotation.x = 78 * Math.PI / 180; if (small) parts.rearSight.rotation.x = 86 * Math.PI / 180; else { show(parts.rearSight, false); show(parts.rearBase, false); } },
    update(dt, vm) {
      const back = vm.dist > 0.01 ? 0 : Math.max(0, parts.bolt.position.z - rest); parts.recoilSpring.scale.z = 1 - back / 0.1145;
      const n = vm.player.name, f = FRESH_MAG[n], want = f == null ? -1 : vm.player.t >= f ? stats.magSize : n === 'reloadEmpty' ? 0 : -1; if (want !== shown) { shown = want; loaded(want < 0 ? ammo : want); }
    },
  };
}
