import * as THREE from 'three';
/** All roll marks share one atlas: dark stamped strokes with a lit lower lip, so they read as engraving on any finish. */
export function markSheet() {
  const jobs = [], S = 1024;
  return {
    add(part, text, p, r, h, o = {}) { if (text) jobs.push({ part, text, p, r, h, ...o }); },
    build() {
      const c = document.createElement('canvas'), x = c.getContext('2d'), uv = new Map(), F = 54; c.width = c.height = S; x.textBaseline = 'middle'; let cx = 4, cy = 0;
      for (const j of jobs) {
        x.font = `${j.weight ?? 600} ${F}px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif`; const w = Math.ceil(x.measureText(j.text).width) + 10; if (cx + w > S - 4) { cx = 4; cy += F + 14; }
        x.fillStyle = 'rgba(196,194,186,0.75)'; x.fillText(j.text, cx + 6, cy + F / 2 + 7); x.fillStyle = '#060606'; x.fillText(j.text, cx + 4, cy + F / 2 + 4); uv.set(j, [cx, cy, w, F + 10]); cx += w + 8;
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
      const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.8, roughness: 0.6, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }), by = new Map(); mat.name = 'marks';
      for (const j of jobs) (by.get(j.part) ?? by.set(j.part, []).get(j.part)).push(j);
      for (const [part, list] of by) {
        const P = [], N = [], U = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), n = new THREE.Vector3();
        for (const j of list) {
          const [a, b, w, h] = uv.get(j), H = j.h * 0.75, W = H * w / h; q.setFromEuler(new THREE.Euler(...j.r.map((d) => d * Math.PI / 180))); n.set(0, 0, 1).applyQuaternion(q);
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(sx * W, sy * H, 0).applyQuaternion(q); P.push(...['x', 'y', 'z'].map((k, i) => v[k] + j.p[i] - part.pivot[i])); N.push(n.x, n.y, n.z); U.push((a + (sx + 1) / 2 * w) / S, 1 - (b + (1 - sy) / 2 * h) / S); }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
        const m = new THREE.Mesh(g, mat); m.userData.decal = true; m.name = `${part.name}:marks`; part.group.add(m);
      }
    },
  };
}
