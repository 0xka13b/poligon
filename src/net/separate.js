// Resolve overlap against the same cylinders in local prediction and on the server.
export function separate(body, others, self, dt) {
  if (body.vaulting || !(dt > 0)) return;
  const P = body.position, v = body.velocity;
  for (const other of others) {
    const q = other.pose;
    if (other.id === self || !q?.alive || Math.abs(q.y - P.y) > 1.5) continue;
    let dx = P.x - q.x, dz = P.z - q.z;
    const len = Math.hypot(dx, dz);
    if (len >= 0.6) continue;
    if (len < 0.01) { dx = self < other.id ? -1 : 1; dz = 0; }
    else { dx /= len; dz /= len; }
    const m = (0.6 - len) * (len < 0.42 ? 1 : 1 - Math.exp(-22 * dt));
    const px = P.x, pz = P.z, vn = v.x * dx + v.z * dz;
    P.x += dx * m;
    P.z += dz * m;
    if (vn < 0) { v.x -= dx * vn; v.z -= dz * vn; }
    body.collision.resolve(P, v, px, pz, P.y + 0.35, P.y + body.eyeHeight + 0.12);
  }
}
