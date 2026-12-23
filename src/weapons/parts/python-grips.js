// Target walnut and rubber combat stocks for the Colt Python: height-field panels with real cut checkering.
import * as K from '../kit.js';
import { spline, relief, nearest, checker, strip, sstep } from './python-geo.js';
import { screwHead, surfW } from './python-frame.js';
const m = (v) => v / 1000, memo = {}, once = (k, f) => (memo[k] ??= f()), arc = (d, r) => (d >= r ? 1 : Math.sqrt(Math.max(0, 1 - (1 - Math.max(d, 0) / r) ** 2)));
const lerpY = (T, y) => { if (y >= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (y >= T[i][0]) { const [a, u] = T[i - 1], [b, v] = T[i], t = (y - a) / (b - a); return u + (v - u) * t * t * (3 - 2 * t); } return T.at(-1)[1]; };
/** edges of each outline by role: the panel meets the backstrap flush, wraps the front strap and is flat under the butt */
const REAR = [[24.2, -25], [30.6, -20.9], [37, -23], [39.3, -29], [39.5, -36], [43.8, -48], [51.8, -62], [62.9, -78.2], [76, -93.6], [85.2, -103.2, 0.7]];
const SPEC = {
  walnut: {
    line: [...REAR, [88.4, -104.8, 0.8], [91.4, -109.4], [92.2, -114], [88.6, -117.6], [76, -120.8], [60, -123.8], [44.4, -123.2], [39.4, -117.8], [34.6, -106], [29.6, -92], [24.8, -78], [21.8, -67], [20.2, -59], [19.8, -50], [20.7, -39], [21.6, -31]],
    W: [[-18, 8.9], [-32, 11.6], [-50, 15.2], [-74, 16.4], [-98, 17.6], [-124, 20.6]], frontR: 14, rearR: 12, palm: 1.5,
    poly: [[32, -45], [38, -45], [72.5, -98], [46, -107], [38.6, -92], [31.6, -72], [28, -49]], medal: [30.4, -30.4], screw: [44.5, -73],
  },
  rubber: {
    line: [...REAR, [88, -105, 0.8], [91.6, -110], [90.5, -114.5], [82, -116.8], [68, -118.4], [56, -119.2], [50.4, -116], [47.4, -110], [45.2, -104], [46.8, -98.5], [45.6, -93], [40.2, -88.5], [37.2, -83.5], [38.4, -78], [36.6, -73], [30.4, -68.5], [25.4, -63.5], [22.4, -57], [20.6, -48], [20.7, -39], [21.6, -31]],
    W: [[-18, 8.9], [-32, 12], [-50, 15.6], [-74, 16.6], [-98, 16.4], [-120, 17.2]], frontR: 12, rearR: 11.5, palm: 0,
    poly: [[32, -45], [38, -45], [71, -96], [56, -106], [50.5, -92], [42, -72], [31.5, -49]], medal: [30.4, -30.4], screw: [50, -74],
  },
};
export function grips(kind) {
  return once(kind, () => {
    const S = SPEC[kind], L = spline(S.line, 1.5);
    // split the outline by role so each side can have its own rounding
    const roles = { rear: [], front: [], butt: [], top: [] }; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], y = (a[1] + b[1]) / 2, z = (a[0] + b[0]) / 2, axis = 30 + (-20 - y) * 0.46; const r = y > -21.5 && z > 24 ? 'top' : z < axis && y > (kind === 'rubber' ? -114 : -117.5) && z < 60 ? 'front' : y < -104.4 ? 'butt' : 'rear'; roles[r].push([a, b]); }
    const near = Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, nearest(v)])), dr = (k, z, y) => near[k](z, y);
    const shape = (side) => (z, y) => {
      let w = lerpY(S.W, y); if (side < 0) { const q = Math.hypot((z - 24) * 0.8, y + 36.5); w -= Math.max(0, w - 9.4) * (1 - sstep(15, 27, q)); } // speedloader relief on the left panel
      w += S.palm * Math.exp(-(((y + 72) / 17) ** 2)) * sstep(30, 60, z);
      const fr = arc(dr('rear', z, y), S.rearR), ff = arc(dr('front', z, y), S.frontR), fb = arc(dr('butt', z, y), 2.6), ft = arc(dr('top', z, y), 7), lo = Math.max(6.75, (surfW(z, y) + 0.3) * sstep(-46, -34, y));
      let x = w - Math.max(0, w - lo) * (1 - fr); x -= Math.max(0, x - Math.max(8.45, lo)) * (1 - ft); const neck = sstep(-47, -60, y), toe = sstep(-103, -118, y), keep = 8.45 * (1 - neck) + (2.2 + (w - 5) * toe) * neck; x -= Math.max(0, x - keep) * (1 - ff); return x - 2.6 * (1 - fb);
    };
    const panel = (side) => { const f = shape(side); return relief({ loops: [L], h: (z, y) => { const x = f(z, y); return side < 0 ? [-x, -0.03] : [0.03, x]; }, band: [0, 0.12, 0.45, 1.1, 2.1, 3.4], grid: 2.5, wearTo: 0 }); };
    const out = { wood: [], check: [], metal: [], medal: [], dark: [] }, ang = -56;
    for (const s of [-1, 1]) {
      const f = shape(s), [sz, sy] = S.screw, [cz, cy] = S.medal, hl = kind === 'walnut' ? 1.45 : 1.3, hw = kind === 'walnut' ? 0.84 : 0.78, ca = Math.cos(ang * Math.PI / 180), sa = Math.sin(ang * Math.PI / 180), pcz = S.poly.reduce((q, p) => q + p[0], 0) / S.poly.length, pcy = S.poly.reduce((q, p) => q + p[1], 0) / S.poly.length;
      const U = (z, y) => [(z - pcz) * ca + (y - pcy) * sa, -(z - pcz) * sa + (y - pcy) * ca], [u0, v0] = U(sz, sy), iu = Math.round(u0 / hl), iv = Math.round(v0 / hw), uu = (iu + ((iu + iv) & 1)) * hl, vv = iv * hw, n = 7, B = (u, v) => [pcz + u * ca - v * sa, pcy + u * sa + v * ca], scr = B(uu, vv);
      out.wood.push(panel(s)); out.check.push(checker({ surf: (z, y) => f(z, y) - 0.03, poly: S.poly, side: s, ang, hl, hw, rise: kind === 'walnut' ? 0.4 : 0.34, skip: (z, y, u, v) => Math.abs(u - uu) / hl + Math.abs(v - vv) / hw < n }));
      const dense = (P) => P.flatMap((p, i) => { const q = P[(i + 1) % P.length], k = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2); return Array.from({ length: k }, (_, j) => [p[0] + (q[0] - p[0]) * j / k, p[1] + (q[1] - p[1]) * j / k]); });
      out.check.push(strip({ surf: f, path: dense(S.poly), side: s, w: 1.1, lift: -0.06, round: 0.34, closed: true }), strip({ surf: f, path: dense([B(uu + n * hl, vv), B(uu, vv + n * hw), B(uu - n * hl, vv), B(uu, vv - n * hw)]), side: s, w: 0.9, lift: -0.06, round: 0.34, closed: true }));
      const e = 1.5, tilt = (z, y) => [Math.atan2((f(z, y + e) - f(z, y - e)), 2 * e) * 180 / Math.PI, Math.atan2((f(z + e, y) - f(z - e, y)), 2 * e) * 180 / Math.PI];
      const seat = (g, z, y, dx, turned) => { const [ty, tz] = tilt(z, y); if (!turned) K.xf(g, { r: [0, 90 * s, 0] }); K.xf(g, { r: [0, s * tz, 0] }); return K.xf(g, { r: [0, 0, -s * ty], p: [m(s * (f(z, y) + dx)), m(y), m(z)] }); };
      out.metal.push(seat(K.tube(m(4.1), m(2.9), m(-1), m(0.22), { seg: 36, ch: 0.0002 }), ...scr, 0), seat(screwHead(2.7, 0, 0, 0, s, s * 33), ...scr, -0.75, true)); out.dark.push(seat(K.cyl(m(2.95), m(-1), m(-0.45), { seg: 24, ch: 0 }), ...scr, 0));
      const med = [K.lathe([[-0.001, 0], [-0.001, 0.0053], [0.00012, 0.0053], [0.0003, 0.005], [0.0003, 0.0046], [0.00008, 0.0043], [0.00008, 0]], { seg: 48 }), K.front(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i & 1 ? 0.0013 : 0.0032; return [Math.cos(a) * r, Math.sin(a) * r]; }), 0, 0.00032, { bevel: 0.0001 })];
      for (const g of med) out.medal.push(seat(g, cz, cy, 0.05));
    }
    return out;
  });
}
