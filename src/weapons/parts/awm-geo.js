import * as THREE from 'three';
import * as K from '../kit.js';
export const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const bell = (x, c, s) => Math.exp(-(((x - c) / s) ** 2));
/** smooth curve through [x, y] keys */
export const curve = (keys) => (x) => { if (x <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (x <= keys[i][0]) return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * sm(keys[i - 1][0], keys[i][0], x); return keys.at(-1)[1]; };
/**
 * Bisect every edge longer than `max`, then move the vertices with fn([x,y,z]) in place.
 * The split only looks at the edge itself, so neighbours always agree and the mesh stays closed.
 */
export function sculpt(geo, max, fn, crease = 40, edge = 0.18) {
  const p = geo.attributes.position, w = geo.attributes.wear, out = [], wear = [], m2 = max * max, st = [], d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const at = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e7) / 1e7);
  for (let i = 0; i < p.count; i += 3) {
    st.push([at(i), at(i + 1), at(i + 2)]); const wi = w ? w.getX(i) * edge : 0;
    while (st.length) {
      const [a, b, c] = st.pop(), ab = d2(a, b), bc = d2(b, c), ca = d2(c, a), L = Math.max(ab, bc, ca);
      if (L <= m2) { for (const q of [a, b, c]) { const r = [...q]; fn(r); out.push(...r); wear.push(wi); } }
      else if (L === ab) { const m = mid(a, b); st.push([a, m, c], [m, b, c]); } else if (L === bc) { const m = mid(b, c); st.push([a, b, m], [a, m, c]); } else { const m = mid(c, a); st.push([a, b, m], [m, b, c]); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out), 3)); g.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(wear), 1));
  return K.prep(g, { crease });
}
/** outline moved inwards by d; pts as for kit.shape */
export function inset(pts, d, div = 6) {
  const P = K.shape(pts).getPoints(div), Q = []; for (const q of P) if (!Q.length || Q.at(-1).distanceTo(q) > 2e-5) Q.push(q); if (Q[0].distanceTo(Q.at(-1)) < 2e-5) Q.pop();
  const s = THREE.ShapeUtils.area(Q) > 0 ? 1 : -1, n = Q.length;
  return Q.map((q, i) => { const a = Q[(i + n - 1) % n], b = Q[(i + 1) % n]; let ux = q.x - a.x, uy = q.y - a.y, vx = b.x - q.x, vy = b.y - q.y; const l = Math.hypot(ux, uy), m = Math.hypot(vx, vy); ux /= l; uy /= l; vx /= m; vy /= m; const nx = -(uy + vy), ny = ux + vx, k = d * s / Math.max(0.5, 1 + ux * vx + uy * vy); return [q.x + nx * k, q.y + ny * k]; });
}
/**
 * Fluted barrel skin. R(z) outer radius; flutes: count, depth, half angle (deg), z range with ball-end run-outs of length `run`.
 */
export function fluted(R, z0, z1, { n = 6, depth = 0.0026, half = 15, f0, f1, run = 0.012, arc = 7, land = 3 }) {
  const zs = new Set([z0, z1, f0, f1]); for (let i = 1; i <= 6; i++) { const t = 1 - Math.cos(i / 6 * Math.PI / 2); zs.add(f0 + run * t); zs.add(f1 - run * t); } for (let i = 1; i < 6; i++) zs.add(f0 + run + (f1 - f0 - 2 * run) * i / 6);
  const Z = [...zs].filter((z) => z >= z0 && z <= z1).sort((a, b) => a - b), D = Math.PI / 180, step = 360 / n, pos = [], wear = [];
  const ring = (z) => {
    const e = Math.min(1, Math.max(0, Math.min(z - f0, f1 - z) / run)), k = Math.sqrt(Math.max(0, 1 - (1 - e) ** 2)), h = half * Math.max(k, 0.02), r = R(z), o = [];
    for (let i = 0; i < n; i++) { const c = i * step; for (let j = 0; j <= arc; j++) { const u = -1 + 2 * j / arc; const a = (c + u * h) * D, q = r - depth * k * (1 - u * u); o.push([Math.sin(a) * q, Math.cos(a) * q, z, 0]); } o.push([Math.sin((c + h + 1.6) * D) * r, Math.cos((c + h + 1.6) * D) * r, z, 1]); for (let j = 1; j < land; j++) { const a = (c + h + 1.6 + (step - 2 * h - 3.2) * j / land) * D; o.push([Math.sin(a) * r, Math.cos(a) * r, z, 0]); } o.push([Math.sin((c + step - h - 1.6) * D) * r, Math.cos((c + step - h - 1.6) * D) * r, z, 0]); }
    return o;
  };
  const rs = Z.map(ring), N = rs[0].length, per = N / n, tri = (a, b, c, w) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); wear.push(w, w, w); };
  for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < N; j++) { const m = (j + 1) % N, q = j % per, w = (q === arc || q === per - 1) && Z[i] >= f0 && Z[i + 1] <= f1 ? 1 : 0; tri(rs[i][j], rs[i + 1][m], rs[i][m], w); tri(rs[i][j], rs[i + 1][j], rs[i + 1][m], w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(wear), 1));
  if (K.signedVolume(g) < 0) { const P = g.attributes.position.array; for (let i = 0; i < P.length; i += 9) for (let c = 0; c < 3; c++) { const t = P[i + 3 + c]; P[i + 3 + c] = P[i + 6 + c]; P[i + 6 + c] = t; } }
  return K.prep(g, { crease: 28 });
}
/** ring sector [x,y] polygon between two radii, degrees from +X */
export const sector = (r0, r1, a0, a1, n = 6) => { const o = [], D = Math.PI / 180; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * D; o.push([Math.cos(a) * r1, Math.sin(a) * r1]); } for (let i = n; i >= 0; i--) { const a = (a0 + (a1 - a0) * i / n) * D; o.push([Math.cos(a) * r0, Math.sin(a) * r0]); } return o; };
/** knurled band along Z */
export const knurl = (r, z0, z1, n = 40, d = 0.0004) => K.front(Array.from({ length: n * 2 }, (_, i) => { const a = i / n * Math.PI, q = i % 2 ? r : r - d; return [Math.cos(a) * q, Math.sin(a) * q]; }), z0, z1, { bevel: 0.0004 });
/** Delaunay edge flips on the flat side faces (normal along X) of a side() extrusion: earcut leaves fans of needles that shade badly once bent. */
export function relax(geo) {
  const P = geo.attributes.position, V = [], ids = new Map(), T = [[], []], where = [[], []];
  const id = (i) => { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 1e6)).join(); if (!ids.has(k)) { ids.set(k, V.length); V.push([P.getX(i), P.getY(i), P.getZ(i)]); } return ids.get(k); };
  const cross = (a, b, c) => (V[b][2] - V[a][2]) * (V[c][1] - V[a][1]) - (V[b][1] - V[a][1]) * (V[c][2] - V[a][2]), cot = (a, b, o) => { const ux = V[a][2] - V[o][2], uy = V[a][1] - V[o][1], vx = V[b][2] - V[o][2], vy = V[b][1] - V[o][1]; return Math.atan2(Math.abs(ux * vy - uy * vx), ux * vx + uy * vy); };
  for (let i = 0; i < P.count; i += 3) { const n = new THREE.Vector3(), a = new THREE.Vector3().fromBufferAttribute(P, i), b = new THREE.Vector3().fromBufferAttribute(P, i + 1).sub(a), c = new THREE.Vector3().fromBufferAttribute(P, i + 2).sub(a); n.crossVectors(b, c).normalize(); if (Math.abs(n.x) > 0.9999) { const s = n.x > 0 ? 0 : 1; T[s].push([id(i), id(i + 1), id(i + 2)]); where[s].push(i); } }
  T.forEach((tri, s) => {
    for (let pass = 0; pass < 60; pass++) {
      const E = new Map(); let n = 0; const used = new Set(); tri.forEach((t, k) => { for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`; (E.get(key) ?? E.set(key, []).get(key)).push([k, j]); } });
      for (const l of E.values()) { if (l.length !== 2) continue; const [[k, j], [m, h]] = l; if (used.has(k) || used.has(m)) continue; const a = tri[k][j], b = tri[k][(j + 1) % 3], c = tri[k][(j + 2) % 3], d = tri[m][(h + 2) % 3];
        if (cot(a, b, c) + cot(a, b, d) <= Math.PI + 1e-4) continue; const sg = Math.sign(cross(a, b, c)); if (sg * cross(a, d, c) <= 1e-10 || sg * cross(d, b, c) <= 1e-10) continue; tri[k] = [a, d, c]; tri[m] = [d, b, c]; used.add(k); used.add(m); n++; }
      if (!n) break;
    }
    tri.forEach((t, k) => t.forEach((v, j) => P.setXYZ(where[s][k] + j, ...V[v])));
  }); return geo;
}
/** scales the edge-wear mask in place: cutters and small lathe rings get a full mask from the kit and would show as bare metal */
export const worn = (geo, k = 0) => { for (const g of [geo].flat(9)) { const w = g.attributes.wear.array; for (let i = 0; i < w.length; i++) w[i] *= k; } return geo; };
