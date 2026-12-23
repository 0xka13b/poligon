import * as THREE from 'three';
import { frameSkin, frameLiner, gripStuds, halfW } from '../parts/g17-frame.js';
import * as T from '../parts/g17-top.js';
import * as G from '../parts/g17-mag.js';
import { buildClips, FRESH } from '../parts/g17-clips.js';
const S = T.S, INK = { fde: '#3b3428' };
const both = [1, -1], MM = 0.001;

export default function build({ M, kit: K, opts, spec, stats }) {
  const root = new THREE.Group(), parts = {}, optic = !!opts.optic && opts.optic !== 'iron', muzzle = opts.muzzle ?? 'none', thread = opts.barrel === 'thread' || muzzle !== 'none', windows = opts.slide === 'cut', ext = opts.magazine === 'ext', cap = stats?.magSize ?? 17;
  const part = (n, o) => { const p = new K.Part(n, o); parts[n] = p.group; return p; };
  const under = (p, parent) => { p.build(parent.group); p.group.position.sub(new THREE.Vector3(...parent.pivot)); return p; };
  const text = (p, s, h, at, r, o) => p.mesh(K.marking(s, { h, ...o }), { p: at, r }), L = [0, -90, 0], R = [0, 90, 0], ink = INK[opts.finish] ?? '#a9a9a4'; // engraving reads light on dark finishes, dark on tan

  /* ---------- frame ---------- */
  const body = part('body');
  body.add([frameSkin(), gripStuds()], M.furniture); body.add(frameLiner(), M.polymer);
  const peg = (z, y, r) => { const a = halfW(z, y, 1) * MM, b = halfW(z, y, -1) * MM; return K.pin(r, a + b + 0.0002, y * MM, z * MM, { x: (a - b) / 2, ch: 0.00035 }); };
  body.add([peg(-1.6, -21.4, 0.0021), peg(-9.0, -16.6, 0.0016), peg(50.0, -26.4, 0.0016)], M.steel);
  body.add([[-0.0540, -0.0420], [0.0520, 0.0600]].flatMap(([a, b]) => both.map((s) => K.side([[a, -0.0150], [b, -0.0150], [b, -0.0102, 0.0004], [a, -0.0102, 0.0004]], 0.0010, { x: s * (a < 0 ? 0.0085 : 0.0108), bevel: 0.0002 }))), M.steel); // slide rails
  body.add(K.front(K.rect(-0.0036, -0.03078, 0.0036, -0.0300, 0.0003), -0.0735, -0.0545, { bevel: 0.0002 }), M.steel); // serial plate
  for (let i = 0; i < 9; i++) body.add(K.box(0.0092, 0.00055, 0.0007, { p: [0, -0.0485 + i * 0.00125 - 0.0052, -0.0474 - (i < 5 ? (5 - i) * 0.00012 : 0)], bevel: 0.0002 }), M.furniture); // ridges on the guard hook
  text(body, 'BKH417', 0.0026, [0, -0.03082, -0.0640], [90, 0, 90], { color: '#d9d7cf' });
  text(body, 'MADE IN AUSTRIA', 0.0017, [0.01322, -0.0232, -0.0330], R, { color: INK[opts.finish] ?? '#8b8b88', opacity: 0.5 });
  body.build(root);

  const block = part('lockBlock'); // locking block with the cam shelf
  block.add([K.csg(K.side([[-0.0345, -0.0145], [-0.0290, -0.0145], [-0.0262, -0.0185, 0.001], [-0.0150, -0.0185, 0.001], [-0.0118, -0.0136, 0.001], [0.0000, -0.0136, 0.001], [0.0000, -0.0236, 0.001], [-0.0345, -0.0236, 0.001]], 0.0156, { bevel: 0.0005 }), [K.box(0.0100, 0.02, 0.0140, { p: [0, -0.0140, -0.0060], bevel: 0 })]), K.pin(0.0016, 0.0150, -0.0160, -0.0310)], M.steel);
  block.build(root);
  const mech = part('mech'); // trigger housing, connector, trigger bar, ejector
  mech.add(K.csg(K.side([[0.0440, -0.0245, 0.001], [0.0590, -0.0245, 0.001], [0.0590, -0.0112, 0.0012], [0.0440, -0.0112, 0.0012]], 0.0150, { bevel: 0.0006 }), [K.box(0.0070, 0.0110, 0.0100, { p: [0, -0.0110, 0.0510], bevel: 0 })]), M.polymer);
  mech.add([K.side([[-0.0020, -0.0205], [0.0060, -0.0200], [0.0200, -0.0145, 0.003], [0.0470, -0.0145, 0.002], [0.0560, -0.0165], [0.0560, -0.0195, 0.001], [0.0450, -0.0178, 0.002], [0.0210, -0.0178, 0.003], [0.0060, -0.0232, 0.002], [-0.0020, -0.0232, 0.001]], 0.0013, { x: 0.0104, bevel: 0.0003 }), K.box(0.0155, 0.0060, 0.0013, { p: [0.0035, -0.0160, 0.0552], bevel: 0.0003 }), K.side([[0.0470, -0.0140], [0.0470, -0.0072, 0.001], [0.0390, -0.0060, 0.001], [0.0390, -0.0086, 0.001], [0.0520, -0.0140]], 0.0014, { x: -0.0052, bevel: 0.0003 }), K.side([[0.0590, -0.0230], [0.0602, -0.0230], [0.0602, -0.0098, 0.0005], [0.0530, -0.0092, 0.0005], [0.0530, -0.0103], [0.0590, -0.0110]], 0.0040, { x: 0.0050, bevel: 0.0002 })], M.bolt);
  mech.build(root);

  /* ---------- controls ---------- */
  const TP = [0, -0.0214, -0.0016], trig = part('trigger', { pivot: TP }), blade = part('triggerBlade', { pivot: [0, -0.0262, -0.0010] });
  const face = [[-0.0050, -0.0185, 0.001], [-0.0042, -0.0265, 0.006], [0, -0.0350, 0.016], [-0.0016, -0.0430, 0.010], [-0.0050, -0.0487, 0.0010]], shoe = K.side([...face, [-0.0018, -0.0498, 0.0010], [0.0040, -0.0430, 0.012], [0.0068, -0.0340, 0.012], [0.0080, -0.0250, 0.004], [0.0076, -0.0185, 0.002]], 0.0078, { bevel: 0.0011, bseg: 3, seg: 8 });
  trig.add(K.csg(shoe, K.side([[-0.0100, -0.0270], [0.0030, -0.0270, 0.001], [0.0036, -0.0350, 0.008], [0.0018, -0.0430, 0.004], [-0.0014, -0.0464, 0.001], [-0.0100, -0.0464]], 0.0032, { bevel: 0 })), M.polymerFine);
  blade.add(K.side([[-0.0036, -0.0276, 0.0006], [-0.0008, -0.0350, 0.016], [-0.0024, -0.0425, 0.010], [-0.0041, -0.0462, 0.0005], [-0.0016, -0.0462, 0.0005], [0.0010, -0.0425, 0.008], [0.0028, -0.0350, 0.010], [0.0020, -0.0276, 0.0006]], 0.0026, { bevel: 0.0006, bseg: 2, seg: 8 }), M.polymerFine);
  trig.build(root); under(blade, trig);

  const stopP = part('slideStop', { pivot: [-0.0120, -0.0190, -0.0020] }), sx = -0.0120;
  stopP.add([K.side([[-0.0046, -0.0178, 0.001], [-0.0046, -0.0150, 0.0012], [0.0040, -0.0140, 0.003], [0.0140, -0.0128, 0.002], [0.0292, -0.0128, 0.0010], [0.0292, -0.0156, 0.0014], [0.0180, -0.0160, 0.003], [0.0100, -0.0178, 0.003]], 0.0012, { x: sx, bevel: 0.0003 }),
    K.csg(K.front([[-0.0118, -0.0128], [-0.0150, -0.0128, 0.0007], [-0.0150, -0.0144, 0.0007], [-0.0126, -0.0157, 0.0008], [-0.0118, -0.0157]], 0.0188, 0.0290, { bevel: 0.0005 }), K.ribs(6, 0.0014, (d) => K.xf(K.box(0.0060, 0.0009, 0.0006, { bevel: 0 }), { p: [-0.0140, -0.0127, 0.0239 + d] })))], M.steel);
  stopP.build(root);
  const down = part('takedown');
  for (const s of both) down.add(K.csg(K.side([[-0.0384, -0.0187, 0.0008], [-0.0274, -0.0187, 0.0008], [-0.0274, -0.0140, 0.0008], [-0.0384, -0.0140, 0.0008]], 0.0024, { x: s * 0.0120, bevel: 0.0004 }), K.ribs(3, 0.0013, (d) => K.box(0.0010, 0.0006, 0.0088, { p: [s * 0.0133, -0.01635 + d, -0.0329], bevel: 0 }))), M.steel);
  down.build(root);
  const rel = part('magRelease'), relZ = 0.0236, relY = -0.0442, btn = (x0, x1, a, b) => K.csg(K.side([[relZ - a, relY - b, 0.0014], [relZ + a, relY - b, 0.0014], [relZ + a, relY + b, 0.0014], [relZ - a, relY + b, 0.0014]], x1 - x0, { x: (x0 + x1) / 2, bevel: 0.0006, bseg: 2 }), K.ribs(4, 0.0015, (d) => K.box(0.0008, 0.0006, a * 2 - 0.0022, { p: [x0, relY + d, relZ], bevel: 0 })));
  rel.add([btn(-0.0143, -0.0060, 0.0049, 0.0036), K.side(K.rect(relZ - 0.0036, relY - 0.0028, relZ + 0.0036, relY + 0.0028, 0.0012), 0.0060, { x: 0.0100, bevel: 0.0005 })], M.polymer);
  rel.build(root);

  /* ---------- slide group ---------- */
  const slide = part('slide'), irons = T.sights(optic ? 0.0038 : 0);
  slide.add(T.slideShell({ windows, rmr: optic }), M.receiver); slide.add(irons.poly, M.polymerFine); slide.add(irons.white, M.paintWhite);
  text(slide, '17  Gen4', 0.0052, [-S.w - 0.00004, -0.0010, windows ? -0.0430 : -0.0920], L, { color: ink, opacity: 0.7 });
  text(slide, 'AUSTRIA   9x19', 0.0038, [-S.w - 0.00004, -0.0008, windows ? -0.0170 : -0.0600], L, { color: ink, opacity: 0.7 });
  text(slide, 'BKH417', 0.0032, [S.w + 0.00004, -0.0066, -0.0230], R, { color: ink, opacity: 0.7 });
  const plate = part('coverPlate'); plate.add(T.coverPlate(), M.polymer); under(plate, slide);
  const claw = part('extractor'); claw.add(T.extractor(), M.steel); under(claw, slide);
  const strk = part('striker'); strk.add(T.striker(), M.bolt); strk.add(T.strikerSpring(), M.steel); under(strk, slide);

  /* ---------- barrel, spring ---------- */
  const barrel = part('barrel', { pivot: [0, 0, -0.0850] }), rod = part('guideRod'), coil = part('recoilSpring', { pivot: [0, 0, -0.0335] });
  const tube = T.barrel({ thread }); barrel.add(tube.steel, windows ? M.brass : M.steel); barrel.add(tube.dark, M.bore);
  text(slide, 'NPv  18 13', 0.0019, [S.w + 0.00004, -0.0072, 0.0010], R, { color: ink, opacity: 0.6 });
  slide.build(root);
  text(barrel, '9x19\nBKH417', 0.0024, [0.00834, 0.0044, -0.0270], R, { color: '#c9c7bd', opacity: 0.6 });
  barrel.build(root); rod.add(T.guideRod(), M.polymerFine); rod.build(root); coil.add(T.recoilSpring(), M.steel); coil.build(root);
  const round = part('round'), cart = K.cartridge('9mm'); round.add([cart.case, cart.primer], M.brass, { p: [0, 0, S.breech + 0.0005] }); round.add(cart.bullet, M.copper, { p: [0, 0, S.breech + 0.0005] }); under(round, barrel);

  /* ---------- magazine ---------- */
  const mag = part('magazine'), extra = ext ? 0.0880 : 0, m = G.magazine({ rounds: cap, extra }), st = G.stack(cap), bb = new THREE.Mesh(st.brass, M.brass), bl = new THREE.Mesh(st.lead, M.copper), fol = new THREE.Group(), fm = new THREE.Mesh(K.merge(G.follower()), M.polymerFine);
  mag.add(m.poly, M.polymer); mag.add(m.steel, M.bolt); mag.build(root); mag.group.add(G.numbers(m.holes), bb, bl, fol); fol.add(fm);

  /* ---------- anchors ---------- */
  const anchors = {}, a = (n, p, r, u, pt) => (anchors[n] = K.anchor(root, n, p, r, u, pt));
  a('muzzle', [0, 0, thread ? -0.1195 : -0.1190], [0, 0, 0], { boreR: 0.0046, threadR: 0.0067, len: 0.0135 }, barrel);
  a('optic', [0, optic ? S.deck : S.top, (S.rmr[0] + S.rmr[1]) / 2], [0, 0, 0], {}, slide);
  a('sight', [0, S.sightY + (optic ? 0.0038 : 0), S.rearSight + 0.33], [0, 0, 0], {}, slide);
  a('tactical', [0, -0.0305, -0.0870], [0, 0, 180], { rail: 'glock' }); a('underbarrel', [0, -0.0305, -0.0830], [0, 0, 180]);
  a('ejection', [0.0095, 0.0060, -0.0220], [0, 12, 24]);
  a('gripR', [0, -0.0560, 0.0480], [-22, 0, 0], { pose: 'pistolGrip', radius: 0.0190 });
  a('gripL', [0, -0.0560, 0.0440], [-22, 0, 0], { pose: 'support', radius: 0.0215 });
  a('gripMag', [0, m.gripY, m.gripZ], [-22, 0, 0], { pose: 'mag', radius: 0.0165 }, mag);
  a('gripOver', [0, 0.0010, 0.0680], [-90, 0, 180], { pose: 'bolt', radius: 0.0140 }, slide);

  let count = cap, shown = -1;
  const show = (n) => { n = Math.max(0, Math.min(cap, n | 0)); if (n === shown) return; shown = n; st.brass.setDrawRange(0, st.cut.b[n]); st.lead.setDrawRange(0, st.cut.l[n]); bb.visible = bl.visible = n > 0; fol.position.set(...G.followerDrop(n)); };
  const model = {
    root, parts, anchors, clips: buildClips({ ext }), lockOpen: 0.92,
    motion: { slide: { p: [0, 0, S.travel] }, barrel: { p: [0, 0, 0.0030], r: [2.0, 0, 0], from: 0.03, to: 0.16 }, trigger: { r: [-17, 0, 0] }, triggerBlade: { r: [-7, 0, 0], drive: 'trigger', from: 0, to: 0.25 } },
    explode: { slide: [0, 0.092, 0], barrel: [0, 0.056, 0], guideRod: [0, 0.032, 0], recoilSpring: [0, 0.032, -0.088], lockBlock: [0, 0.016, 0], mech: [0, 0.040, 0.020], magazine: [0, -0.075, -0.030], striker: [0, 0, 0.105], coverPlate: [0, 0, 0.150], extractor: [0.030, 0, 0], slideStop: [-0.035, 0, 0], takedown: [0, 0.006, -0.030], trigger: [0, 0.040, 0.020], magRelease: [-0.030, 0, 0], round: [0, 0, 0.040] },
    setAmmo(n, max, chambered = true) { count = n; show(n); round.group.children.forEach((c) => (c.visible = !!chambered)); },
    update(dt, vm) {
      const fresh = vm.player.clip && FRESH[vm.player.name]; show(fresh && vm.player.t > fresh ? cap : count);
      const back = parts.slide.position.z - model.rest.slide.p.z; parts.recoilSpring.scale.z = vm.dist ? 1.25 : Math.max(0.2, 1 - back / 0.0800); // the coil is squeezed by the slide nose
      if (vm.lock > 0.5) parts.slideStop.rotateX(-0.075);
      if (vm.cyc) parts.round.visible = false; // the spent case has left with the slide
    },
    onOptic() { // a plain barrel has no thread to protect
      if (thread) return; const A = anchors.muzzle; for (const c of A.children) { c.visible = false; c.traverse((o) => { if (o.name === '@tip') o.position.set(0, 0, 0); }); }
    },
  };
  model.setAmmo(cap, cap, true);
  return model;
}
