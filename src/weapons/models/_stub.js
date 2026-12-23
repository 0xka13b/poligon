// Generic placeholder used until a real model file exists. It also shows the minimum a model must return.
import * as THREE from 'three';
export default function build({ M, kit: K, opts, spec, stats }) {
  const root = new THREE.Group(), parts = {}, short = spec.sidearm, L = short ? 0.13 : 0.45;
  const part = (n, o) => { const p = new K.Part(n, o); parts[n] = p.group; return p; };
  const body = part('body'); body.add(K.side([[-0.2, -0.02], [0.08, -0.02], [0.08, 0.025], [-0.2, 0.025]], 0.03), M.receiver); body.add(K.loft([{ p: [0, -0.02, 0.02], w: 0.026, h: 0.04, a: 90 }, { p: [0, -0.11, 0.045], w: 0.028, h: 0.045, a: 90 }]), M.polymer); body.add(K.tube(0.009, 0.003, -L, -0.2), M.steel);
  if (!short) body.add(K.box(0.03, 0.04, 0.2, { p: [0, -0.02, 0.2] }), M.furniture); body.add(K.rail(0.12, { z: -0.05 }), M.alu, { p: [0, 0.031, 0] }); body.build(root);
  const mag = part('magazine', { pivot: [0, -0.02, -0.06] }); mag.add(K.box(0.02, 0.12, 0.05, { p: [0, -0.075, -0.06] }), M.polymer); mag.build(root);
  const bolt = part('bolt', { pivot: [0.016, 0.01, -0.05] }); bolt.add(K.box(0.004, 0.012, 0.05, { p: [0.016, 0.01, -0.05] }), M.bolt); bolt.build(root);
  const trig = part('trigger', { pivot: [0, -0.015, 0] }); trig.add(K.box(0.005, 0.02, 0.004, { p: [0, -0.03, 0] }), M.steel); trig.build(root);
  const a = (n, p, r, u, pt) => K.anchor(root, n, p, r, u, pt);
  return { root, parts,
    anchors: { muzzle: a('muzzle', [0, 0, -L]), optic: a('optic', [0, 0.031, -0.04]), sight: a('sight', [0, 0.045, 0.1]), underbarrel: a('underbarrel', [0, -0.02, -0.25], [0, 0, 180]), tactical: a('tactical', [0.016, 0, -0.25], [0, 0, -90]), ejection: a('ejection', [0.018, 0.01, -0.05]), gripR: a('gripR', [0, -0.06, 0.03], [18, 0, 0], { pose: 'pistolGrip', radius: 0.019 }), gripL: a('gripL', [0, short ? -0.06 : -0.02, short ? 0.02 : -0.26], short ? [18, 0, 0] : [-90, 0, 0], { pose: short ? 'support' : 'handguard', radius: 0.022 }), gripMag: a('gripMag', [0, -0.09, -0.06], [0, 0, 0], { pose: 'mag', radius: 0.02 }, mag) },
    motion: { bolt: { p: [0, 0, 0.06] }, trigger: { r: [18, 0, 0] } }, explode: { magazine: [0, -0.12, 0], bolt: [0.1, 0, 0] }, clips: {} };
}
