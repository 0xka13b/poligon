import * as THREE from 'three';
import * as R from '../parts/mp5-receiver.js';
import * as F from '../parts/mp5-furniture.js';
import { frame, pinHead, soft, DEG } from '../parts/mp5-geo.js';
import { makeClips } from '../parts/mp5-clips.js';

const TRAVEL = 0.0780, SPRING = [0.0080, 0.0985];
const VAR = {
  std: { name: 'MP5 A3', fs: -0.2970, shoulder: -0.3240, end: -0.3360, hg: [-0.2835, -0.1290], hz: -0.2620, stroke: 0.0850, barrelRing: true },
  k: { name: 'MP5 K', short: true, fs: -0.2130, shoulder: -0.2240, end: -0.2350, hg: [-0.1995, -0.1290], hz: -0.1880, stroke: 0.0660, barrelRing: true },
  sd: { name: 'MP5 SD3', sd: true, fs: -0.2970, end: -0.4400, shoulder: -0.4400, sdBarrel: -0.2560, hg: [-0.2835, -0.1290], hz: -0.2620, stroke: 0.0850 },
};

export default function build({ M, kit: K, opts, spec, stats }) {
  const root = new THREE.Group(), parts = {}, list = [], sides = [1, -1];
  const part = (n, o) => { const p = new K.Part(n, o); parts[n] = p.group; list.push(p); return p; };
  const vk = VAR[opts.barrel] ? opts.barrel : 'std', V = VAR[vk], rail = opts.handguard === 'rail', on = (k) => opts[k] && opts[k] !== 'none', glass = opts.optic && opts.optic !== 'iron', T = V.stroke;

  /* static */
  const body = part('body'); R.receiver(body, M, V); R.markings(body, V.short ? 'MP5 K' : `MP5 ${V.sd ? 'SD' : 'A'}${opts.stock === 'a2' ? 2 : 3}`); R.rearSight(body, M); R.frontSight(body, M, V); R.cockingTube(body, M, V);
  const brl = part('barrel', { pivot: [0, 0, R.BREECH] }); R.barrel(brl, M, V);
  if (V.sd) { const s = part('suppressor'); R.suppressor(s, M, V); }
  const hg = part('forend'), kind = rail ? (V.sd ? 'railsd' : 'rail') : V.sd ? 'sd' : V.short ? 'k' : 'tropical', surf = F.handguard(kind, hg, M, V), mid = (V.hg[0] + V.hg[1]) / 2;
  const uz = mid + (V.short ? 0 : -0.012), tz = V.hg[0] + (V.short ? 0.030 : 0.036);
  const uy = surf.under == null ? null : on('underbarrel') && !surf.railed ? F.railStub(hg, M, 'under', uz, 0.056, surf) : surf.under, tx = on('tactical') && !surf.railed ? F.railStub(hg, M, 'side', tz, 0.046, surf) : surf.side;
  const low = part('lower'); F.lower(low, M);
  const stk = part('stock'); F.stock(opts.stock ?? 'a3', stk, M);

  /* claw mount, only when an optic is fitted */
  const OPT = { y: 0.0490, z: -0.0230 };
  if (glass) {
    const m = part('mount'), z = OPT.z; m.add(K.rail(0.0850, { h: 0.0058, z }), M.alu, { p: [0, OPT.y, 0] });
    m.add(K.front([[-0.0092, OPT.y - 0.0052], [0.0092, OPT.y - 0.0052], [0.0140, 0.0395, 0.002], [0.0172, 0.0340, 0.002], [0.0172, 0.0268, 0.001], [0.0156, 0.0268], [0.0152, 0.0310, 0.004], [0.0096, 0.0372, 0.006], [0, 0.0390, 0.006], [-0.0096, 0.0372, 0.006], [-0.0152, 0.0310, 0.004], [-0.0156, 0.0268], [-0.0172, 0.0268, 0.001], [-0.0172, 0.0340, 0.002], [-0.0140, 0.0395, 0.002]], z - 0.0400, z + 0.0400, { bevel: 0.0008, bseg: 2 }), M.alu);
    for (const q of [-0.0240, 0.0340]) for (const s of sides) m.add(K.screw(0.0034, s * 0.0170, 0.0305, z + q, { sideSign: s, h: 0.0022 }), M.steel);
    m.add([K.side([[z - 0.0100, 0.0275, 0.002], [z + 0.0200, 0.0275, 0.002], [z + 0.0200, 0.0330, 0.002], [z - 0.0100, 0.0345, 0.002]], 0.0030, { x: -0.0186, bevel: 0.0008, bseg: 2 }), K.pin(0.0024, 0.0050, 0.0310, z - 0.0050, { x: -0.0190 })], M.steel);
  }

  /* moving parts */
  const chg = part('chargingHandle', { pivot: [0, R.TUBE_Y, V.hz] }); R.handle(chg, M, V);
  const bolt = part('bolt', { pivot: [0, 0.0100, -0.0400] }), head = part('boltHead', { pivot: [0, 0, R.BREECH] }); R.boltGroup(bolt, head, M, V);
  const lp = part('lockingPiece', { pivot: [0, 0, -0.0800] }); R.lockingPiece(lp, M);
  const cart = K.cartridge(spec.caliber), round = part('round', { pivot: [0, 0, R.BREECH] }); round.add(cart.case, M.brass, { p: [0, 0, R.BREECH - 0.0002] }); round.add(cart.bullet, M.copper, { p: [0, 0, R.BREECH - 0.0002] }); round.add(cart.primer, M.brass, { p: [0, 0, R.BREECH - 0.0002] });
  const spr = part('recoilSpring', { pivot: [0, 0.0245, SPRING[1]] }), rod = part('guideRod', { pivot: [0, 0.0245, SPRING[1]] });
  spr.add(K.spring(0.0046, 0.00055, SPRING[1], -0.0560, 13).translate(0, 0.0245, 0), M.stainless);
  rod.add([K.cyl(0.0028, -0.0500, SPRING[1], { p: [0, 0.0245, 0], seg: 20 }), K.lathe([[SPRING[1] - 0.004, 0], [SPRING[1] - 0.004, 0.0068], [SPRING[1] + 0.0010, 0.0068], [SPRING[1] + 0.0010, 0]], { p: [0, 0.0245, 0], seg: 28 })], M.steel);
  const trig = part('trigger', { pivot: [0, -0.0285, 0.0070] });
  trig.add(K.side([[0.0035, -0.0250, 0.002], [0.0115, -0.0250, 0.002], [0.0108, -0.0340, 0.004], [0.0066, -0.0440, 0.010], [0.0040, -0.0610, 0.003], [-0.0016, -0.0622, 0.0015], [0.0004, -0.0480, 0.012], [0.0020, -0.0360, 0.008]], 0.0072, { bevel: 0.0014, bseg: 3 }), M.steel);
  const ham = part('hammer', { pivot: [0, -0.0270, 0.0330] });
  ham.add([K.side([[0.0290, -0.0300, 0.003], [0.0370, -0.0300, 0.003], [0.0370, -0.0220], [0.0290, -0.0080, 0.003], [0.0180, -0.0060, 0.002], [0.0170, -0.0120, 0.002], [0.0260, -0.0170, 0.004]], 0.0078, { bevel: 0.0008 }), K.pin(0.0022, 0.0220, -0.0270, 0.0330)], M.steel);
  const sel = part('selector', { pivot: [0, F.SEL[0 + 1], F.SEL[0]] });
  for (const s of sides) {
    const x = s * 0.0163, a = F.ARC[0] * DEG, pt = (l, q) => [F.SEL[0] - Math.cos(a) * l + Math.sin(a) * q, F.SEL[1] + Math.sin(a) * l + Math.cos(a) * q];
    sel.add([K.xf(K.cyl(0.0078, -0.0014, 0.0012, { ch: 0.0004, seg: 36 }), { r: [0, 90 * s, 0], p: [x, F.SEL[1], F.SEL[0]] }), K.side([[...pt(-0.0040, -0.0036), 0.002], [...pt(0.0150, -0.0021), 0.0012], [...pt(0.0180, 0), 0.0012], [...pt(0.0150, 0.0021), 0.0012], [...pt(-0.0040, 0.0036), 0.002]], 0.0032, { x: x + s * 0.0022, bevel: 0.0009, bseg: 2 })], M.polymerFine);
    sel.add(K.xf(K.cyl(0.0024, 0, 0.0022, { ch: 0.0004, seg: 20 }), { r: [0, 90 * s, 0], p: [x + s * 0.0022, F.SEL[1], F.SEL[0]] }), M.polymerFine);
  }
  const rel = part('magRelease', { pivot: [0, -0.0310, -0.0605] });
  rel.add([K.side([[-0.0630, -0.0290, 0.001], [-0.0585, -0.0290, 0.001], [-0.0578, -0.0420, 0.004], [-0.0545, -0.0540, 0.006], [-0.0560, -0.0590, 0.001], [-0.0590, -0.0585, 0.001], [-0.0612, -0.0430, 0.006]], 0.0165, { bevel: 0.0009, bseg: 2 }), ...K.ribs(4, 0.0026, (d) => K.box(0.0125, 0.0010, 0.0014, { p: [0, -0.0525 + d, -0.0552 - d * 0.22], bevel: 0.0004 }))], M.steel);
  rel.add(K.xf(K.lathe([[-0.0040, 0], [-0.0040, 0.0036], [0.0014, 0.0036], [0.0020, 0.0030], [0.0016, 0.0014], [0.0014, 0]], { seg: 24 }), { r: [0, 90, 0], p: [0.0162, -0.0125, -0.0555] }), M.steel);

  /* magazines: two loose rounds under the lips are their own groups */
  const counts = [], mags = {};
  const mag = (name) => {
    const p = part(name, { pivot: [0, -0.0400, F.MAGZ] }), info = F.magazine(opts.magazine ?? 'std', p, M), rs = info.rounds.map(([x, y]) => { const r = new K.Part('mround', { pivot: p.pivot }); for (const [g, m] of [['case', M.brass], ['bullet', M.copper]]) r.add(cart[g], m, { r: [2.5, 0, 0], p: [x, y, F.MAGZ + 0.0148] }); return r; });
    mags[name] = { p, info, rs }; return p;
  };
  const m1 = mag('magazine');
  for (const p of list) p.build(root); for (const m of Object.values(mags)) for (const r of m.rs) { r.build(m.p.group); r.group.position.set(0, 0, 0); }
  const show = (m, n) => m.rs.forEach((r, i) => (r.group.visible = n > i));

  /* anchors */
  const an = (n, p, r, u, pt) => K.anchor(root, n, p, r, u, pt), info = mags.magazine.info, hold = (opts.magazine === 'short' ? 0.088 : 0.118), mp = info.F(hold, 0.001, 0), tilt = -Math.max(0, hold - 0.052) / 0.355 / DEG * (opts.magazine === 'short' ? 0 : 1);
  const d = PHId(28), kx = (q, dir) => [dir[0] * q, R.TUBE_Y + dir[1] * q, V.hz - 0.0040], d0 = PHId(0), magU = { pose: 'mag', radius: 0.0185 };
  const anchors = {
    muzzle: an('muzzle', [0, 0, V.shoulder], [0, 0, 0], { boreR: 0.0045, threadR: 0.0063 }), optic: an('optic', [0, OPT.y, OPT.z]), sight: an('sight', [0, R.SIGHT, R.REAR + 0.0820]),
    tactical: an('tactical', [tx, surf.sideY, tz], [0, 0, -90]), ejection: an('ejection', [0.0175, 0.0020, -0.0850], [0, -18, 14]),
    gripR: an('gripR', [0, -0.0770, 0.0485], [16, 0, 0], { pose: 'pistolGrip', radius: 0.0190 }),
    gripL: surf.grip ? an('gripL', surf.grip, [3, 0, 0], { pose: 'verticalGrip', radius: 0.0165 }) : an('gripL', [0, V.sd ? 0.000 : -0.0050, V.short ? mid : mid - 0.008], [-90, 0, 0], { pose: 'handguard', radius: rail ? 0.0275 : 0.0262 }),
    gripMag: an('gripMag', mp, [tilt, 0, 0], magU, m1),
    gripCharge: an('gripCharge', kx(0.0290, d0), frame([-d0[0], -d0[1], 0], [0, 0, 1]), { pose: 'charge', radius: 0.0062 }, chg),
    gripSlap: an('gripSlap', [d[0] * 0.032, R.TUBE_Y + d[1] * 0.032, V.hz + T - 0.002], frame([0.60, 0.74, 0.30], [-0.78, 0.62, 0.05]), { pose: 'flat', radius: 0.012 }),
    gripSel: an('gripSel', [0.004, -0.0700, 0.0465], [16, 0, -6], { pose: 'pistolGrip', radius: 0.0190 }),
  };
  if (uy != null) anchors.underbarrel = an('underbarrel', [0, uy, uz], [0, 0, 180]);
  function PHId(up) { const a = (R.PHI - up) * DEG; return [Math.cos(a), Math.sin(a)]; }

  let left = stats?.magSize ?? 30, chambered = true; show(mags.magazine, left);
  const follow = { p: [0, 0, TRAVEL] };
  return {
    root, parts, anchors, lockOpen: 0.95,
    motion: { bolt: follow, boltHead: follow, lockingPiece: follow, round: follow, trigger: { r: [15, 0, 0] }, hammer: { r: [62, 0, 0] }, selector: { axis: [1, 0, 0], modes: { safe: 0, semi: F.ARC[1] - F.ARC[0], burst: F.ARC[2] - F.ARC[0], auto: F.ARC[3] - F.ARC[0] } }, chargingHandle: { manual: true }, magRelease: { manual: true } },
    explode: {
      magazine: [0, -0.120, -0.010], lower: [0, -0.070, 0.030], trigger: [0, -0.100, 0.020], hammer: [0, -0.034, 0.012], selector: [0, -0.070, 0.030], stock: [0, 0, 0.170], bolt: [0, 0.095, 0.030], lockingPiece: [0, 0.095, -0.036], boltHead: [0, 0.095, -0.070], round: [0, 0.095, -0.112],
      recoilSpring: [0, 0.080, 0.170], guideRod: [0, 0.110, 0.170], barrel: [0, 0, -0.300], suppressor: [0, 0, -0.140], forend: [0, -0.075, -0.040], chargingHandle: [-0.060, 0.035, 0], mount: [0, 0.050, 0], magRelease: [0, -0.030, 0.012],
    },
    clips: makeClips({ T, k: !!V.short, short: opts.magazine === 'short' }),
    setAmmo(n, max, ch) { left = n; chambered = ch == null ? n > 0 : !!ch; show(mags.magazine, n); },
    update(dt, vm) {
      const back = parts.bolt.position.z + 0.0400 - (vm.dist ? 0.030 * vm.dist : 0); parts.recoilSpring.scale.z = Math.max(0.2, 1 - Math.max(0, back) / 0.1545);
      const c = vm.player?.clip; show(mags.magazine, c?.fresh != null && vm.player.t > c.fresh ? 30 : left); // the new magazine is full before the counter says so
      const cyc = vm.cyc, vis = cyc ? cyc.t / cyc.dur < 0.28 : chambered; for (const c of parts.round.children) c.visible = vis;
    },
  };
}
