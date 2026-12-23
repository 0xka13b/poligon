// G17 magazine: polymer body with steel lips, witness holes, a real double stack that rises on the follower.
import * as THREE from 'three';
import * as K from '../kit.js';
import { TAN } from './g17-frame.js';
export const TOP = -0.0093, PITCH = 0.0049, HEAD = 0.0347, RAKE = 22;
const cz = (y) => 0.0200 + (-0.008 - y) * TAN; // centre of the tube at height y
/** lay geometry drawn along +Z (x across, y rearward) onto the raked axis; z = distance down the tube from y=-0.008 */
const rake = (g) => K.xf(g, { r: [90 - RAKE, 0, 0], p: [0, -0.008, 0.0200] });
const cos = Math.cos(RAKE * Math.PI / 180);

export function magazine({ rounds, extra = 0 }) {
  const D = 0.0164, X = 0.01115, t = 0.0014, len = (0.1062 + extra) / cos, both = [1, -1];
  const ring = (x, d, r) => [[x, -d, r], [x, d, r], [-x, d, r], [-x, -d, r]];
  let body = K.front(ring(X, D, 0.0030), 0.0020, len, { bevel: 0.0004, holes: [ring(X - t, D - t, 0.0018)], seg: 5 });
  const cuts = [K.box(0.06, 0.06, 0.09, { p: [0, -0.0155 + 0.03, 0.02], bevel: 0 })], holes = [];
  for (let i = 4; i <= rounds; i++) { const y = TOP - (i - 0.9) * PITCH; if (y < -0.1030 - extra) break; holes.push([(i % 2 ? 1 : -1) * 0.0044, y, i]); }
  for (const [x, y] of holes) cuts.push(rake(K.cyl(0.00125, -0.004, 0.004, { ch: 0, seg: 12 }).rotateX(Math.PI / 2).translate(x, D, (-0.008 - y) / cos)));
  cuts.push(rake(K.box(0.0018, 0.0060, 0.0078, { p: [-X, -D + 0.0072, 0.0400], bevel: 0 }))); // notch for the catch
  body = K.csg(rake(body), cuts);
  const poly = [body], steel = [], z0 = 0.0048, z1 = 0.0386;
  // shoulders: the tube closes from double stack to single feed
  const wall = (o) => both.map((s) => K.front([[s * 0.01115, -0.0175], [s * 0.01115, -0.0148, 0.002], [s * 0.0078, -0.0092, 0.003], [s * 0.0074, -0.0062, 0.0010], [s * 0.0044, -0.0049, 0.0004], [s * 0.0040, -0.0058], [s * 0.0060, -0.0068, 0.0012], [s * 0.0064, -0.0092, 0.002], [s * 0.0097, -0.0150, 0.002], [s * 0.0097, -0.0175]], o[0], o[1], { bevel: 0.0003, seg: 4 }));
  poly.push(K.csg(K.merge(wall([z0, z1])), K.side([[z0 - 0.002, -0.002], [z0 - 0.002, -0.0132], [z0 + 0.0070, -0.0118, 0.003], [z0 + 0.0130, -0.002]], 0.04, { bevel: 0 })));
  poly.push(K.side([[z1 - 0.0016, -0.0180], [z1, -0.0180], [z1, -0.0090, 0.0004], [z1 - 0.0016, -0.0090, 0.0004]], 0.0160, { bevel: 0.0002 }), K.side([[z0, -0.0180], [z0 + 0.0016, -0.0180], [z0 + 0.0016, -0.0136, 0.0004], [z0, -0.0136, 0.0004]], 0.0190, { bevel: 0.0002 }));
  steel.push(both.map((s) => K.box(0.0030, 0.0006, 0.0225, { p: [s * 0.0055, -0.00485, 0.0258], r: [0, 0, -s * 22], bevel: 0.0002 })));
  // floor plate follows the bottom of the frame
  const f = (z) => -0.1130 + (z - 0.0436) * 0.1315 - 0.0003, s0 = extra * TAN, P = (z, d) => [z + s0, f(z) - extra - d];
  const base = K.side([[...P(0.0374, 0), 0.0008], [...P(0.0874, 0), 0.0008], [...P(0.0880, 0.0040), 0.0016], [...P(0.0862, 0.0066), 0.0016], [...P(0.0400, 0.0088), 0.0025], [...P(0.0350, 0.0062), 0.0016], [...P(0.0346, 0.0030), 0.0012]], 0.0262, { bevel: 0.0016, bseg: 3, seg: 5 });
  const plan = K.top([[-0.0131, 0.0338 + s0, 0.0050], [0.0131, 0.0338 + s0, 0.0050], [0.0131, 0.0884 + s0, 0.0060], [-0.0131, 0.0884 + s0, 0.0060]], -0.135 - extra, -0.100 - extra, { bevel: 0, seg: 6 });
  poly.push(K.csg(K.csg(base, plan, 'int'), [K.xf(K.cyl(0.0022, -0.03, 0.03, { ch: 0, seg: 20 }), { r: [90, 0, 0], p: [0, -0.125 - extra, 0.0640 + s0] }), ...both.map((s) => K.side([P(0.0400, 0.0030), P(0.0840, 0.0030), P(0.0838, 0.0040), P(0.0402, 0.0040)].map((p) => [...p, 0.0004]), 0.0014, { x: s * 0.0131, bevel: 0 })), K.box(0.0120, 0.0012, 0.0016, { p: [0, P(0.0350, 0.0045)[1], 0.0350 + s0], bevel: 0 })]));
  if (extra) for (let i = 0; i < 9; i++) poly.push(rake(K.front(ring(X + 0.0007, D + 0.0007, 0.0034), 0, 0.0030, { bevel: 0.0006, bseg: 1, holes: [ring(X - 0.0006, D - 0.0006, 0.0014)], seg: 2 }).translate(0, 0, 0.1160 + i * 0.0090)));
  return { poly, steel, holes, gripZ: cz(-0.1100 - extra), gripY: -0.1100 - extra };
}

/** numbers next to the witness holes on the back of the tube */
export function numbers(holes) {
  const g = new THREE.Group(); // one canvas for all of them
  const c = document.createElement('canvas'); c.width = 256; c.height = 2048; const x = c.getContext('2d'), y0 = holes[0][1], y1 = holes.at(-1)[1], H = (y0 - y1) / cos + 0.006; x.fillStyle = '#d8d5c8'; x.font = '600 58px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center';
  const W = 0.0180, py = Math.min(1, H * 1000 / 95), kx = 256 / W, ky = 2048 / H; for (const [hx, y, n] of holes) { x.save(); x.translate(128 + (hx > 0 ? 0.0074 : -0.0074) * kx, ((y0 - y) / cos + 0.003) * ky); x.scale(kx / 28000 * 1.0, ky / 28000); x.fillText(String(n), 0, 0); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })); m.userData.decal = true;
  const mid = (y0 + y1) / 2, off = 0.01645; m.position.set(0, mid + off * Math.sin(RAKE * Math.PI / 180), cz(mid) + off * cos); m.rotation.x = -RAKE * Math.PI / 180; g.add(m); return m;
}

/** rounds ordered top to bottom so that a draw range shows the first n */
export function stack(rounds) {
  const full = K.cartridge('9mm'), brass = [], lead = [], cut = { b: [0], l: [0] }, nose = 4;
  const lowC = K.cyl(0.00485, -0.0190, 0, { ch: 0.0004, seg: 10 }), lowB = K.lathe([[-0.0180, 0.0043], [-0.0230, 0.0040], [-0.0270, 0.0026], [-0.0290, 0.0008], [-0.0292, 0]], { seg: 7 });
  for (let i = 0; i < rounds; i++) { const y = TOP - i * PITCH, single = i === 0 ? 0.0010 : 0.0043, x = (i % 2 ? -1 : 1) * single, z = HEAD - 0.0010 + (TOP - y) * TAN, T = { p: [x, y, z], r: [nose, 0, 0] }, hi = i < 3;
    const b = hi ? K.merge([full.case.clone(), full.primer.clone()]) : lowC.clone(), l = hi ? full.bullet.clone() : lowB.clone(); brass.push(K.xf(b, T)); lead.push(K.xf(l, T)); cut.b.push(cut.b.at(-1) + b.attributes.position.count); cut.l.push(cut.l.at(-1) + l.attributes.position.count); }
  return { brass: K.merge(brass), lead: K.merge(lead), cut };
}
export const follower = () => [K.side([[0.0070, TOP + 0.0036, 0.001], [0.0220, TOP + 0.0046, 0.003], [0.0362, TOP + 0.0034, 0.001], [0.0372, TOP - 0.0070, 0.001], [0.0080, TOP - 0.0070, 0.001]], 0.0116, { bevel: 0.0008, bseg: 2 }), K.side([[0.0084, TOP - 0.0040, 0.001], [0.0372, TOP - 0.0040, 0.001], [0.0420, TOP - 0.0170, 0.001], [0.0130, TOP - 0.0170, 0.001]], 0.0186, { bevel: 0.0006 })];
export const followerDrop = (n) => { const y = -n * PITCH; return [0, y, -y * TAN]; };
