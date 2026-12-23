// Linked belt: every round is an instance placed on a path from the container mouth to the feed tray.
import * as THREE from 'three';
import { D } from './m249-dims.js';
import * as G from './m249-geo.js';
import { CALIBERS } from '../../data/calibers.js';
const N = 17, P = D.PITCH, clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), smooth = (t) => t * t * (3 - 2 * t);
/** polyline -> arc-length lookup writing [x, y, angle] */
function track(pts) {
  const S = [0]; for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const f = (s, out) => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const a = pts[i - 1], b = pts[i], k = (s - S[i - 1]) / (S[i] - S[i - 1]); out[0] = a[0] + (b[0] - a[0]) * k; out[1] = a[1] + (b[1] - a[1]) * k; }; return f;
}
export function buildBelt({ K, M, part }) {
  const p = part('belt'), r = K.cartridge('556'), ring = (z, w, a0, a1) => K.front([...G.arc(0, 0, 5.55, a0, a1, 20), ...G.arc(0, 0, 4.86, a1, a0, 20)].map(([x, y]) => [x / 1000, y / 1000]), z - w / 2, z + w / 2, { bevel: 0.00012 });
  // M27 link: two loops round its own round, a tongue with one loop round the previous one
  const link = K.merge([ring(-0.0115, 0.0046, -62, 242), ring(-0.0275, 0.0046, -62, 242), ring(-0.0195, 0.0068, -118, 180), G.bx(-7.2, -4.6, -1.7, 1.1, -23, -16, 0.2), G.bx(4.6, 7.2, -1.7, 1.1, -29.8, -9.2, 0.2)]);
  const make = (g, m) => { const o = new THREE.InstancedMesh(g, m, N); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.name = `belt:${m.name}`; p.group.add(o); return o; };
  const meshes = [make(K.merge([r.case, r.primer]), M.brass), make(r.bullet, M.copper), make(link, M.steel)];
  // painted tips: four green M855 to one orange M856 tracer
  const dm = CALIBERS['556'].dims, og = dm.L - dm.cl, tip = []; for (let i = 0; i <= 5; i++) { const t = 0.56 + i * 0.088; tip.push([-(dm.cl + og * (0.12 + 0.88 * t)), dm.br * (1 - t ** 1.9 * 0.86) + 0.00005]); }
  const tips = make(G.soft(K.lathe([[tip[0][0], 0], ...tip, [-dm.L - 0.0003, 0]].reverse(), { seg: 20 }), 0), M.paintWhite), GREEN = new THREE.Color(0.055, 0.17, 0.06), ORANGE = new THREE.Color(1, 0.17, 0.02); meshes.push(tips); let painted = null;
  const paint = (n) => { if (n === painted) return; painted = n; for (let i = 0; i < N; i++) tips.setColorAt(i, (((n - i) % 5) + 5) % 5 === 0 ? ORANGE : GREEN); tips.instanceColor.needsUpdate = true; }; paint(200);
  const [mx, my] = D.MOUTH, ry = D.ROUND_Y;
  const laid = track([[0.02, ry], [-0.044, ry], ...bez([-0.044, ry], [-0.0665, ry + 0.0015], [mx - 0.001, 0.002], [mx, -0.022], 14), [mx, my], [mx, my - 0.12]]);
  // free end: up out of the mouth, over the lip, hanging down the outside
  const free = track([[mx, my - 0.12], [mx, my + 0.006], ...bez([mx, my + 0.006], [mx, my + 0.030], [mx - 0.034, my + 0.030], [mx - 0.034, my + 0.002], 14), [mx - 0.036, my - 0.2]]);
  const st = { on: N, w: 1, lift: 0, feed: 0, wob: 0, vel: 0 }, A = [0, 0], B = [0, 0], m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), Zp = new THREE.Vector3(0, 0, 1), hide = new THREE.Matrix4().makeScale(0, 0, 0), X = new Float32Array(N + 1), Y = new Float32Array(N + 1), Zc = new Float32Array(N + 1);
  const free0 = 0.12 + 0.006 + 0.062 + 0.050; // arc length of the first round when the tail hangs
  const box = new THREE.Vector3(), rest = new THREE.Vector3(0, D.BOX.y1, -0.160), bq = new THREE.Quaternion();
  function place(boxPos, boxQuat, grip) {
    bq.copy(boxQuat);
    for (let i = 0; i <= N; i++) {
      const s = (i + st.feed) * P; laid(0.02 + s, A); free(free0 - i * P, B);
      box.set(B[0], B[1], D.HEAD_Z).sub(rest).applyQuaternion(bq).add(boxPos);
      const own = clamp((s - 0.105) / 0.03); v.set(A[0], A[1], D.HEAD_Z).sub(rest).applyQuaternion(bq).add(boxPos); // deep rounds always ride with the container
      const ax = A[0] + (v.x - A[0]) * own, ay = A[1] + (v.y - A[1]) * own, az = D.HEAD_Z + (v.z - D.HEAD_Z) * own, k = smooth(clamp(st.w * 1.5 - 0.5 * clamp(i / 11))), up = Math.sin(k * Math.PI) * 0.020 + st.lift * clamp(1 - i / 9);
      const env = Math.sin(clamp((s - 0.030) / 0.095) * Math.PI) * st.wob;
      X[i] = box.x + (ax - box.x) * k - Math.abs(env) * 0.4 + env * 0.6; Y[i] = box.y + (ay - box.y) * k + up + env * 0.5 * Math.cos(i * 1.9); Zc[i] = box.z + (az - box.z) * k;
    }
    for (let i = 0; i < N; i++) {
      if (i >= st.on) { for (const o of meshes) o.setMatrixAt(i, hide); continue; }
      const a = i ? i - 1 : 0, ang = Math.atan2(Y[a] - Y[i + 1], X[a] - X[i + 1]); q.setFromAxisAngle(Zp, ang); if (own0(i) || st.w < 1) q.slerp(bq2.copy(bq).multiply(q), i > 8 ? 1 : (1 - st.w)); m.compose(v.set(X[i], Y[i], Zc[i]), q, one); for (const o of meshes) o.setMatrixAt(i, m);
    }
    for (const o of meshes) o.instanceMatrix.needsUpdate = true;
    if (grip) { grip.position.set((X[4] + X[5]) / 2, (Y[4] + Y[5]) / 2, Zc[4] - 0.026); grip.quaternion.setFromAxisAngle(Zp, Math.atan2(Y[2] - Y[6], X[2] - X[6]) * 0.6).multiply(HOLD); }
  }
  const HOLD = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, -1.13, 0, 'YXZ')), bq2 = new THREE.Quaternion(), own0 = (i) => i > 8;
  return { part: p, st, place, paint, HOLD, N, meshes };
}
function bez(a, b, c, d, n) { return Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t; return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); }); }
