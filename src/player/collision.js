/** Body against the oriented boxes of ctx.world.colliders. The body is an upright cylinder; every query reads one grid cell. */
export const RADIUS = 0.28;
const CELL = 3, MARGIN = 0.5, EPS = 1e-4; // boxes are registered with MARGIN, so a query radius must stay below it

export function createCollision(world) {
  const list = world.colliders, grid = new Map(), NONE = [], seen = []; let count = -1, tail = null, cursor = 0;
  const key = (i, j) => (i + 512) * 1024 + j + 512, cell = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? NONE;
  function rebuild() {
    for (const a of grid.values()) a.length = 0; count = list.length; tail = list[count - 1]; seen.length = count * 3;
    for (let n = 0; n < count; n++) {
      const c = list[n], C = Math.abs(c.cos), S = Math.abs(c.sin), ex = c.half[0] * C + c.half[2] * S + MARGIN, ez = c.half[0] * S + c.half[2] * C + MARGIN, x = c.center[0], z = c.center[2]; seen[n * 3] = x; seen[n * 3 + 1] = z; seen[n * 3 + 2] = c.sin;
      for (let i = Math.floor((x - ex) / CELL); i <= Math.floor((x + ex) / CELL); i++) for (let j = Math.floor((z - ez) / CELL); j <= Math.floor((z + ez) / CELL); j++) { const k = key(i, j); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(c); }
    }
  }
  // local offset of a point from the box, and its distance to the footprint
  let lx = 0, lz = 0, qx = 0, qz = 0;
  function dist2(c, x, z) {
    const dx = x - c.center[0], dz = z - c.center[2]; lx = dx * c.cos - dz * c.sin; lz = dx * c.sin + dz * c.cos;
    qx = lx - Math.min(c.half[0], Math.max(-c.half[0], lx)); qz = lz - Math.min(c.half[2], Math.max(-c.half[2], lz)); return qx * qx + qz * qz;
  }
  const spans = (c, y0, y1) => !c.off && c.center[1] + c.half[1] > y0 + EPS && c.center[1] - c.half[1] < y1 - EPS;
  const surf = new WeakMap();
  const api = {
    last: null,
    /** Cheap per-frame check for added, removed or moved boxes (32 a frame). */
    sync() {
      if (list.length !== count || list[count - 1] !== tail) return rebuild();
      for (let k = 0; k < 32 && k < count; k++) { const n = cursor = (cursor + 1) % count, c = list[n]; if (seen[n * 3] !== c.center[0] || seen[n * 3 + 1] !== c.center[2] || seen[n * 3 + 2] !== c.sin) return rebuild(); }
    },
    /** Highest top not above `max` under a disc; -Infinity if none. The box is left in `last`. */
    top(x, z, max, r) { let t = -Infinity; api.last = null; for (const c of cell(x, z)) { const h = c.center[1] + c.half[1]; if (!c.off && h <= max + EPS && h > t && dist2(c, x, z) < r * r) { t = h; api.last = c; } } return t; },
    at(x, z, y) { for (const c of cell(x, z)) if (!c.off && Math.abs(c.center[1] + c.half[1] - y) < 0.06 && dist2(c, x, z) < 0.16) return c; return null; },
    ceiling(x, z, from, r) { let t = Infinity; for (const c of cell(x, z)) { const b = c.center[1] - c.half[1]; if (!c.off && b >= from - 0.06 && b < t && dist2(c, x, z) < r * r) t = b; } return t; },
    hits(x, z, y0, y1, r) { for (const c of cell(x, z)) if (spans(c, y0, y1) && dist2(c, x, z) < r * r) return c; return null; },
    clear: (x, z, y0, y1, r) => !api.hits(x, z, y0, y1, r),
    /** Free distance (<= len) for a disc moving along the unit vector (dx,dz). */
    sweep(x, z, dx, dz, len, y0, y1, r) { for (let d = 0; d <= len; d += 0.02) if (api.hits(x + dx * d, z + dz * d, y0, y1, r)) return Math.max(0, d - 0.02); return len; },
    /** Pushes the body out of everything between y0 and y1, removing the speed into each face. Falls back to (px,pz) when wedged. */
    resolve(P, v, px, pz, y0, y1) {
      let hit = false;
      for (let pass = 0; pass < 5; pass++) {
        hit = false;
        for (const c of cell(P.x, P.z)) {
          if (!spans(c, y0, y1)) continue; const d2 = dist2(c, P.x, P.z); if (d2 >= (RADIUS - EPS) ** 2) continue; let nx, nz, push; hit = true;
          if (d2 > 1e-10) { const d = Math.sqrt(d2); nx = qx / d; nz = qz / d; push = RADIUS - d; }
          else { const ex = c.half[0] - Math.abs(lx), ez = c.half[2] - Math.abs(lz); if (ex < ez) { nx = Math.sign(lx) || 1; nz = 0; push = ex + RADIUS; } else { nx = 0; nz = Math.sign(lz) || 1; push = ez + RADIUS; } }
          const wx = nx * c.cos + nz * c.sin, wz = -nx * c.sin + nz * c.cos; P.x += wx * push; P.z += wz * push; const vn = v.x * wx + v.z * wz; if (vn < 0) { v.x -= wx * vn; v.z -= wz * vn; }
        }
        if (!hit) return;
      }
      const c = api.hits(P.x, P.z, y0, y1, RADIUS - 0.01); if (c && api.clear(px, pz, y0, y1, RADIUS - 0.01)) { P.x = px; P.z = pz; v.x = v.z = 0; }
    },
    /** What a box is made of: its own `surface`, else what a ray straight down finds. Cached, because few boxes carry the tag. */
    surfaceOf(c, pos) {
      if (c.surface) return c.surface; let s = surf.get(c); if (s) return s;
      s = world.raycast(pos.clone().setY(c.center[1] + c.half[1] + 0.4), pos.clone().set(0, -1, 0), 0.9)?.surface ?? 'concrete'; surf.set(c, s); return s;
    },
  };
  return api;
}
