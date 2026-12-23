import * as THREE from 'three';
/** All roll marks and engraved numbers of the gun share one atlas; every moving part gets one merged mesh. */
export function decalSheet() {
  const jobs = [], S = 1024;
  return {
    add(part, text, p, r, h, o = {}) { jobs.push({ part, text, p, r, h, ...o }); },
    build() {
      const c = document.createElement('canvas'), x = c.getContext('2d'), uv = new Map(), F = 46; c.width = c.height = S; x.textBaseline = 'middle'; x.fillStyle = '#d2cfc4'; let cx = 4, cy = 0;
      for (const j of jobs) {
        const k = j.text + (j.weight ?? 600); if (uv.has(k)) continue; x.font = `${j.weight ?? 600} ${F}px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif`; const w = Math.ceil(x.measureText(j.text).width) + 6; if (cx + w > S - 4) { cx = 4; cy += F + 10; }
        x.fillText(j.text, cx + 3, cy + F / 2 + 4); uv.set(k, [cx, cy, w, F + 6]); cx += w + 8;
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
      const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.62, roughness: 0.55, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }), by = new Map();
      for (const j of jobs) (by.get(j.part) ?? by.set(j.part, []).get(j.part)).push(j);
      for (const [part, list] of by) {
        const P = [], N = [], U = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), n = new THREE.Vector3();
        for (const j of list) {
          const [a, b, w, h] = uv.get(j.text + (j.weight ?? 600)), W = j.h * 1.35 * w / h / 2, H = j.h * 1.35 / 2; q.setFromEuler(new THREE.Euler(...j.r.map((d) => d * Math.PI / 180))); n.set(0, 0, 1).applyQuaternion(q);
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(sx * W, sy * H, 0).applyQuaternion(q); P.push(v.x + j.p[0] - part.pivot[0], v.y + j.p[1] - part.pivot[1], v.z + j.p[2] - part.pivot[2]); N.push(n.x, n.y, n.z); U.push((a + (sx + 1) / 2 * w) / S, 1 - (b + (1 - sy) / 2 * h) / S); }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
        const m = new THREE.Mesh(g, mat); m.userData.decal = true; m.name = `${part.name}:marks`; part.group.add(m);
      }
    },
  };
}
