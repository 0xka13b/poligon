// Cylinder, ejector, cartridges and speedloader of the Colt Python. The axis runs through y = D.axisY.
import * as THREE from 'three';
import * as K from '../kit.js';
import { D, rodTip } from './python-dims.js';
import { bool } from './python-geo.js';
const mm = (pts) => pts.map((p) => p.map((v) => v / 1000)), m = (v) => v / 1000, memo = {}, once = (k, f) => (memo[k] ??= f()), AX = [0, m(D.axisY), 0], TAU = Math.PI * 2;
/** chamber j at rest: 0 = under the hammer, counting against the clock as the shooter sees it */
export const chamberAngle = (j) => Math.PI / 2 + j * TAU / 6;
const at = (j, r = D.chR, off = 0) => { const a = chamberAngle(j) + off; return [m(Math.cos(a) * r), m(D.axisY + Math.sin(a) * r), 0]; };
const star = (r, g) => { const P = [], n = 240; for (let i = 0; i < n; i++) { const t = i / n * TAU, c = Math.cos(t), s = Math.sin(t); let q = r; for (let j = 0; j < 6; j++) { const a = chamberAngle(j), b = c * Math.cos(a) + s * Math.sin(a), k = D.chamber + g, disc = b * b * D.chR ** 2 - D.chR ** 2 + k * k; if (b > 0 && disc > 0) q = Math.min(q, b * D.chR - Math.sqrt(disc)); } P.push([m(c * q), m(s * q)]); } return P; };
export function cylinder() {
  return once('cyl', () => {
    const F = D.cylFront, B = D.cylRear, R = D.cylR, body = K.lathe(mm([[F, 0], [F, R - 2.3], [F + 0.25, R - 1.75], [F + 1.5, R - 0.28], [F + 2.1, R], [B - 0.8, R], [B - 0.2, R - 0.3], [B, R - 0.9], [B, 0]]), { seg: 144, p: AX });
    const flutes = [], bores = [], notches = [];
    for (let j = 0; j < 6; j++) {
      const f = [[F - 8, 0], [F - 8, 6.3], [-14, 6.3]]; for (let i = 1; i <= 9; i++) { const a = i / 9 * Math.PI / 2; f.push([-14 + Math.sin(a) * 7.4, Math.cos(a) * 6.3]); } flutes.push(K.lathe(mm(f), { seg: 72, p: at(j, R + 3.35, Math.PI / 6), r: [0, 0, 7] }));
      bores.push(K.lathe(mm([[F - 1, 0], [F - 1, 4.62], [-28.6, 4.62], [-29, D.chamber], [B - 0.35, D.chamber], [B + 0.4, D.chamber + 0.6], [B + 0.4, 0]]), { seg: 40, p: at(j) }));
      const a = chamberAngle(j) - 0.2, deg = a * 180 / Math.PI - 90, n = K.front(mm([[-1.8, -1.45], [1.5, -1.45], [4.9, 0.02], [4.9, 1], [-1.8, 1]]), m(-6.8), m(-2.2), { bevel: 0.00005 });
      K.xf(n, { p: [0, m(R), 0] }); K.xf(n, { r: [0, 0, deg] }); notches.push(K.xf(n, { p: AX }));
    }
    let g = bool(body, flutes); g = bool(g, bores); g = bool(g, notches);
    g = bool(g, K.xf(K.front(star(11.5, -0.1), m(B - 2.6), m(B + 1), { bevel: 0 }), { p: AX })); return bool(g, K.cyl(m(4.65), m(F - 1), m(B + 1), { p: AX, seg: 40, ch: 0 }));
  });
}
export function ejector(snub) {
  return once('ej' + snub, () => {
    const B = D.cylRear, t = rodTip(snub), plate = K.front(star(11.35, 0.12), m(B - 2.4), m(B + 0.03), { bevel: 0.0002 }), teeth = [];
    for (let j = 0; j < 6; j++) teeth.push(K.xf(K.xf(K.front(mm([[-1.5, 0], [1.9, 0], [1.5, 2.2], [-0.7, 1.5]]), m(B - 0.5), m(B + 1.35), { bevel: 0.00015 }), { p: [0, m(3.1), 0] }), { r: [0, 0, j * 60 + 12] }));
    const boss = K.cyl(m(3.9), m(B - 0.5), m(B + 0.9), { seg: 36 }), pinHole = K.lathe(mm([[B + 0.85, 0], [B + 0.85, 1.6], [B + 1.5, 1.4], [B + 1.7, 0.9], [B + 1.72, 0]]), { seg: 24 });
    const rod = K.cyl(m(2.35), m(t + 9), m(B), { seg: 28 }), kn = []; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, r = i & 1 ? 3.62 : 3.32; kn.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const head = [K.front(mm(kn), m(t + 1.2), m(t + 8.4), { bevel: 0.00025, crease: 20 }), K.lathe(mm([[t, 0], [t, 2.2], [t + 0.5, 3], [t + 1.6, 3.2], [t + 1.6, 0]]), { seg: 32 }), K.lathe(mm([[t + 8.2, 0], [t + 8.2, 3.1], [t + 9.6, 2.35], [t + 9.6, 0]]), { seg: 32 })];
    return { star: [plate, ...teeth, boss, pinHole].map((g) => K.xf(g, { p: AX })), rod: [rod, ...head].map((g) => K.xf(g, { p: AX })) };
  });
}
/** z of the case heads when seated against the cylinder */
export const headZ = D.cylRear + 1.28;
const shell = () => once('shell', () => K.cartridge('357'));
/** six chambers as instances, so that live, fired and empty cost three meshes in all */
export function roundSet(M, kinds, pivot) {
  const c = shell(), G = new THREE.Group(), mk = (geo, mat, n) => { const g = geo.clone(), o = new THREE.InstancedMesh(g, mat, 6); o.name = n; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; G.add(o); return o; };
  const dent = K.lathe(mm([[0.16, 0], [0.14, 0.75], [0.05, 0.95], [0.05, 0]]), { seg: 16 }), sets = [[mk(c.case, M.brass, 'case'), (k) => k > 0], [mk(c.primer, M.chrome, 'primer'), (k) => k > 0], [mk(c.bullet, M.copper, 'bullet'), (k) => k === 2]];
  if (kinds) sets.push([mk(dent, M.bore, 'dent'), (k) => k === 1]); const T = new THREE.Matrix4();
  const show = (st) => { for (const [o, f] of sets) { let n = 0; st.forEach((k, j) => { if (!f(k)) return; const p = at(j); o.setMatrixAt(n++, T.makeTranslation(p[0] - pivot[0], p[1] - pivot[1], m(headZ) - pivot[2])); }); o.count = n; o.visible = n > 0; o.instanceMatrix.needsUpdate = true; } };
  show([2, 2, 2, 2, 2, 2]); return { group: G, show };
}
/** speedloader standing behind the case heads */
export function loader() {
  return once('loader', () => {
    const z = headZ + 0.1, holes = Array.from({ length: 6 }, (_, j) => ({ c: [m(Math.cos(chamberAngle(j)) * D.chR), m(Math.sin(chamberAngle(j)) * D.chR)], r: m(5.75) })), scallop = []; for (let i = 0; i < 180; i++) { const t = i / 180 * TAU, r = 17.4 + 1.15 * Math.cos(6 * (t - Math.PI / 2)); scallop.push([m(Math.cos(t) * r), m(Math.sin(t) * r)]); }
    const cup = K.front(scallop, m(z - 2.6), m(z + 1.4), { bevel: 0.0005, bseg: 2, holes, seg: 20 }), body = K.front(scallop, m(z + 1.35), m(z + 11), { bevel: 0.0016, bseg: 3 }), neck = K.cyl(m(8.6), m(z + 10.5), m(z + 13.5), { seg: 40 }), core = K.cyl(m(5.6), m(z - 6), m(z + 2), { seg: 30, ch: 0.001 });
    const kn = []; for (let i = 0; i < 64; i++) { const a = i / 64 * TAU, r = i & 1 ? 12.3 : 11.8; kn.push([m(Math.cos(a) * r), m(Math.sin(a) * r)]); }
    const knob = [K.front(kn, m(z + 13.2), m(z + 27), { bevel: 0.0008, bseg: 2, crease: 22 }), K.lathe(mm([[z + 26.8, 0], [z + 26.8, 9.4], [z + 27.5, 8.8], [z + 27.5, 0]]), { seg: 36 })];
    return { body: [cup, body, neck, core].map((g) => K.xf(g, { p: AX })), knob: knob.map((g) => K.xf(g, { p: AX })) };
  });
}
