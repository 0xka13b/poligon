import * as THREE from 'three';
import { D } from '../parts/awm-dims.js';
import { buildReceiver, buildBarrel, buildBolt, buildTrigger, buildMagazine } from '../parts/awm-action.js';
import { buildStock } from '../parts/awm-stock.js';
import { buildClips, FRESH_MAG, FEED } from '../parts/awm-clips.js';

export default function build({ M, kit: K, opts: O, stats }) {
  const root = new THREE.Group(), all = [];
  const part = (name, { host = null, nested = false, ...o } = {}) => { const p = new K.Part(name, o); p.host = host; p.nested = nested; all.push(p); return p; };
  const B = { K, M, O, part };
  buildReceiver(B); const S = buildStock(B), { part: barrel, shoulder } = buildBarrel(B), bolt = buildBolt(B); buildTrigger(B); const mag = buildMagazine(B);
  const at = { p: [0, 0, D.BOLT_FACE + 0.0010] }, live = K.cartridge('338'), shot = K.cartridge('338', { fired: true });
  const round = part('round', { pivot: [0, 0, D.BOLT_FACE] }), spent = part('spent', { pivot: [0, 0, D.BOLT_FACE] });
  round.add([live.case, live.primer], M.brass, at); round.add(live.bullet, M.copper, at); spent.add([shot.case, shot.primer], M.brass, at);
  for (const p of all) { const h = p.host ?? p.attach; p.build(h?.group ?? root); if (h) p.group.position.set(...p.pivot.map((v, i) => v - h.pivot[i])); }
  const parts = Object.fromEntries(all.filter((p) => !p.nested).map((p) => [p.name, p.group]));

  const a = (n, p, r, u, on) => K.anchor(root, n, p, r, u, on), byName = (n) => all.find((p) => p.name === n);
  const anchors = {
    muzzle: a('muzzle', [0, 0, shoulder], [0, 0, 0], { boreR: D.BORE_R, threadR: D.THREAD_R }, barrel),
    optic: a('optic', [0, D.RAIL, -0.070]),
    sight: a('sight', [0, 0.0660, 0.190]),
    underbarrel: a('underbarrel', S.under, [0, 0, 180], {}, byName('stock')),
    tactical: a('tactical', S.tac, [0, 0, -90], {}, byName('stock')),
    ejection: a('ejection', [0.0130, 0.0030, -0.0850], [0, 0, 10]),
    gripR: a('gripR', [0, -0.0880, 0.0480], [14, 0, 0], { pose: 'pistolGrip', radius: 0.0205 }),
    gripL: a('gripL', [0, -0.0330, -0.2450], [-90, 0, 0], { pose: 'handguard', radius: 0.0300 }),
    gripMag: a('gripMag', [0, mag.bot + 0.0160, -0.0960], [-90, 0, 0], { pose: 'handguard', radius: 0.0165 }, mag.part),
    gripBolt: a('gripBolt', bolt.knob, [0, 0, D.HANDLE_A + 90], { pose: 'pinch', radius: 0.0124 }, bolt.part),
  };

  const show = (g, on) => { for (const c of g.children) c.visible = on; };
  let ammo = stats.magSize, chamber = null, name = '', fired = true, fed = true, key = '';
  return {
    root, parts, anchors,
    motion: { bolt: { manual: true }, trigger: { r: [-7, 0, 0] }, selector: { axis: [0, 1, 0], modes: { safe: -90, semi: 0 } }, round: { manual: true }, spent: { manual: true } },
    explode: {
      stock: [0, -0.110, 0], butt: [0, -0.110, 0.090], cheek: O.stock === 'folding' ? [0, 0.060, 0] : [0, -0.055, 0.030], pad: O.stock === 'folding' ? [0, 0, 0.060] : [0, -0.110, 0.070], spike: O.stock === 'folding' ? [0, -0.070, 0] : [0, -0.190, 0], magRelease: [0, -0.160, 0.030], magazine: [0, -0.240, 0],
      barrel: [0, 0, -0.130], bolt: [0, 0.035, 0.290], striker: [0, 0.060, 0.020], selector: [0, 0.030, 0], round: [0, 0.110, 0.020], spent: [0, 0.110, 0.020], trigger: [0, -0.060, 0.0], triggerBox: [0, -0.040, 0],
    },
    clips: buildClips(),
    setAmmo(n, max, chambered) { ammo = n; chamber = !!chambered; key = ''; },
    update(dt, vm) {
      const n = vm.player.name, t = vm.player.t;
      if (n !== name) { name = n; if (n) { fired = chamber == null || !!vm.hammerDown; fed = ammo > 0; } }
      const fresh = FRESH_MAG[n], count = fresh == null ? ammo : t >= fresh ? stats.magSize : n === 'reloadEmpty' ? 0 : ammo, f = FEED[n], feeding = f != null && t >= f;
      const inMag = n === 'cycle' && chamber === false && feeding && fed ? ammo - 1 : n === 'reloadEmpty' && feeding && chamber !== true ? count - 1 : count, ex = vm.dist > 0;
      const live = ex || (f != null ? feeding && (n !== 'cycle' || fed) : chamber !== false), brass = !ex && n === 'cycle' && fired, k = `${inMag}|${live}|${brass}`; if (k === key) return; key = k;
      mag.rounds.forEach((r, i) => show(r.group, inMag > i)); show(mag.follower.group, inMag < 2); show(round.group, live); show(spent.group, brass);
    },
  };
}
