// Millimetre front-ends to the kit for the M249 files, plus a few shapes only this gun needs.
import * as K from '../kit.js';
import { rivet as rv, soft, arcWall, fil, mirror } from './ak74m-geo.js';
export { soft, arcWall, fil, mirror };
const k = 0.001, S = (pts) => pts.map((p) => [p[0] * k, p[1] * k, (p[2] ?? 0) * k]), H = (h = []) => h.map((q) => (q.c ? { c: [q.c[0] * k, q.c[1] * k], r: q.r * k } : S(q)));
const O = (o) => { const r = { ...o }; if (o.bevel != null) r.bevel = o.bevel * k; if (o.x != null) r.x = o.x * k; if (o.holes) r.holes = H(o.holes); return r; };
export const v3 = (p) => p.map((n) => n * k);
/** [z,y] profile, thickness across x, all in mm */
export const side = (pts, w, o = {}) => K.side(S(pts), w * k, O({ bevel: 0.6, ...o }));
export const front = (pts, z0, z1, o = {}) => K.front(S(pts), z0 * k, z1 * k, O({ bevel: 0.4, ...o }));
export const top = (pts, y0, y1, o = {}) => K.top(S(pts), y0 * k, y1 * k, O({ bevel: 0.4, ...o }));
/** box from its corners */
export const bx = (x0, x1, y0, y1, z0, z1, bevel = 0.5, r) => K.xf(K.front(K.rect(-(x1 - x0) / 2 * k, -(y1 - y0) / 2 * k, (x1 - x0) / 2 * k, (y1 - y0) / 2 * k), -(z1 - z0) / 2 * k, (z1 - z0) / 2 * k, { bevel: bevel * k }), { r, p: v3([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]) });
export const cyl = (r, z0, z1, x = 0, y = 0, o = {}) => K.cyl(r * k, z0 * k, z1 * k, { seg: 28, ...o, ch: (o.ch ?? 0.4) * k, p: v3([x, y, 0]) });
export const tube = (ro, ri, z0, z1, x = 0, y = 0, o = {}) => K.tube(ro * k, ri * k, z0 * k, z1 * k, { seg: 32, ...o, ch: (o.ch ?? 0.4) * k, p: v3([x, y, 0]) });
export const lathe = (prof, o = {}) => K.lathe(prof.map(([z, r]) => [z * k, r * k]), { ...o, p: v3(o.p ?? [0, 0, 0]) });
/** cross pin along x */
export const pinX = (r, x0, x1, y, z, o = {}) => K.pin(r * k, (x1 - x0) * k, y * k, z * k, { seg: 20, ...o, ch: (o.ch ?? 0.3) * k, x: (x0 + x1) / 2 * k });
export const pinY = (r, y0, y1, x, z, o = {}) => K.xf(K.cyl(r * k, -(y1 - y0) / 2 * k, (y1 - y0) / 2 * k, { seg: 20, ...o, ch: (o.ch ?? 0.3) * k }), { r: [90, 0, 0], p: v3([x, (y0 + y1) / 2, z]) });
export const rivet = (sgn, x, y, z, r = 2.6, h = 0.9) => rv(sgn, x * k, y * k, z * k, r * k, h * k);
export const screw = (sgn, r, x, y, z, hex = false) => K.screw(r * k, x * k, y * k, z * k, { sideSign: sgn, h: 0.0011, hex });
/** hex or slotted head pointing up */
export const screwUp = (r, x, y, z, hex = true) => K.xf(K.screw(r * k, 0, 0, 0, { h: 0.0011, hex }), { r: [0, 0, 90], p: v3([x, y, z]) });
export const pipe = (pts, r, o) => K.pipe(pts.map(v3), r * k, o);
/** drum with a straight knurl, axis z, from z0 to z1 */
export function knurl(r, z0, z1, n = 36, d = 0.5, p = [0, 0, 0], r3) { const P = []; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, q = r - (i & 1 ? d : 0); P.push([Math.cos(a) * q, Math.sin(a) * q]); } return K.xf(front(P, z0, z1, { bevel: 0.35, crease: 30 }), { p: v3(p), r: r3 ?? [0, 0, 0] }); }
/** annulus whose bore carries n lands */
export function rifled(ro, rb, z0, z1, n = 6, p = [0, 0]) { const hole = []; for (let i = 0; i < n * 8; i++) { const a = -i / (n * 8) * Math.PI * 2, q = (i % 8) < 4 ? rb : rb + 0.16; hole.push([p[0] + Math.cos(a) * q, p[1] + Math.sin(a) * q]); } const out = Array.from({ length: 36 }, (_, i) => [p[0] + Math.cos(i / 36 * 2 * Math.PI) * ro, p[1] + Math.sin(i / 36 * 2 * Math.PI) * ro]); return front(out, z0, z1, { holes: [hole], bevel: 0.15 }); }
export const arc = (cx, cy, r, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
export const slot = (a, b, l, w) => [[a - l / 2, b - w / 2, w / 2.05], [a + l / 2, b - w / 2, w / 2.05], [a + l / 2, b + w / 2, w / 2.05], [a - l / 2, b + w / 2, w / 2.05]];
export const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const both = (g) => [g, K.mirrorX(g)];
