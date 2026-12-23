// Dev only, never imported by the game: traces every gun into the vector silhouettes of menu-silhouettes.js.
//   node tools/shot.mjs shots/menu-bake.png index.html --eval "return (await import('/src/ui/menu-bake.js')).bake(G)"
import * as THREE from 'three';
import { assembleWeapon } from '../weapons/assemble.js';
import { WEAPON_ORDER, defaultLoadout } from '../data/weapons.js';
const PX = 1500; // pixels per metre

export async function bake(ctx, ids = WEAPON_ORDER) {
  const r = ctx.renderer, out = {}, white = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide }); ctx.manual = true;
  for (const id of ids) {
    try {
      const m = await assembleWeapon(id, defaultLoadout(id)), scene = new THREE.Scene(), box = new THREE.Box3(); scene.add(m.root); scene.updateMatrixWorld(true);
      m.root.traverse((o) => { if (o.isMesh) { if (o.userData.decal || o.material?.transparent) o.visible = false; o.material = white; } });
      m.root.traverseVisible((o) => { if (o.isMesh) box.expandByObject(o, true); });
      const w = Math.ceil((box.max.z - box.min.z) * PX) + 6, h = Math.ceil((box.max.y - box.min.y) * PX) + 6, cz = (box.max.z + box.min.z) / 2, cy = (box.max.y + box.min.y) / 2;
      const cam = new THREE.OrthographicCamera(-w / 2 / PX, w / 2 / PX, h / 2 / PX, -h / 2 / PX, 0.01, 5); cam.layers.enableAll(); cam.position.set(2, cy, cz); cam.lookAt(0, cy, cz);
      const rt = new THREE.WebGLRenderTarget(w, h), buf = new Uint8Array(w * h * 4), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setClearColor('#000', 1); r.setRenderTarget(rt); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, w, h, buf); r.setRenderTarget(null); r.setClearColor(cc, ca); rt.dispose();
      out[id] = { w, h, d: trace((x, y) => x >= 0 && y >= 0 && x < w && y < h && buf[((h - 1 - y) * w + x) * 4] > 127, w, h) }; m.dispose();
    } catch (e) { out[id] = { error: String(e) }; }
  }
  return out;
}
/** pixel-edge contours (filled side on the right), simplified */
function trace(on, w, h) {
  const next = new Map(), K = (x, y) => y * (w + 1) + x, add = (a, b) => { const l = next.get(a); l ? l.push(b) : next.set(a, [b]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) { if (!on(x, y - 1)) add(K(x, y), K(x + 1, y)); if (!on(x + 1, y)) add(K(x + 1, y), K(x + 1, y + 1)); if (!on(x, y + 1)) add(K(x + 1, y + 1), K(x, y + 1)); if (!on(x - 1, y)) add(K(x, y + 1), K(x, y)); }
  let d = '';
  for (const start of [...next.keys()]) while (next.get(start)?.length) {
    const loop = []; let k = start; do { loop.push([k % (w + 1), Math.floor(k / (w + 1))]); const l = next.get(k); k = l.pop(); if (!l.length) next.delete(l); } while (k !== start && next.get(k)?.length);
    let area = 0; loop.forEach((p, i) => { const q = loop[(i + 1) % loop.length]; area += p[0] * q[1] - q[0] * p[1]; }); if (Math.abs(area) < 60) continue;
    const half = loop.length >> 1, pts = [...dp(loop.slice(0, half + 1)).slice(0, -1), ...dp([...loop.slice(half), loop[0]]).slice(0, -1)];
    d += 'M' + pts.map((p) => p.join(' ')).join('L') + 'Z';
  }
  return d;
}
function dp(p, e = 1.3) {
  if (p.length < 3) return p; const [ax, ay] = p[0], [bx, by] = p.at(-1), L = Math.hypot(bx - ax, by - ay) || 1; let m = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const q = Math.abs((bx - ax) * (p[i][1] - ay) - (by - ay) * (p[i][0] - ax)) / L; if (q > m) { m = q; at = i; } }
  return m <= e ? [p[0], p.at(-1)] : [...dp(p.slice(0, at + 1), e).slice(0, -1), ...dp(p.slice(at), e)];
}
