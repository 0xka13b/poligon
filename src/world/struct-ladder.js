// Ladders: walk into one looking at it and hold forward to climb; look away and walk off the top edge (or hold back) to go down; jump lets go.
const LADDERS = [], GAP = 0.36, SPEED = 1.75, RUNG = 0.31;
/** pen frame: foot [x, y, z], head [x, y, z] of the ladder; out = local direction [x, z] in which the climber hangs off it; floor = height of the landing. */
export function ladder(p, foot, head, out, floor) {
  const a = p.world(...foot), b = p.world(...head), o = p.world(out[0], 0, out[1]).sub(p.world(0, 0, 0)).normalize();
  LADDERS.push({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, ox: o.x, oz: o.z, top: p.world(0, floor, 0).y });
}
export function createLadders(ctx, list = LADDERS) {
  let on = null, y = 0, rung = 0;
  const at = (L, h) => { const t = Math.min(1, Math.max(0, (h - L.ay) / (L.by - L.ay))); return [L.ax + (L.bx - L.ax) * t + L.ox * GAP, L.az + (L.bz - L.az) * t + L.oz * GAP]; };
  return { list, get active() { return !!on; }, update(dt) {
    const p = ctx.player, I = ctx.input; if (!p || ctx.state !== 'play' || !(dt > 0)) return; if (p.vaulting) { on = null; return; }
    const P = p.position, f = (I.held('forward') ? 1 : 0) - (I.held('back') ? 1 : 0), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    if (!on) { if (!f || p.stance === 'prone') return;
      for (const L of list) {
        const [x, z] = at(L, P.y), dx = P.x - x, dz = P.z - z, side = Math.abs(dx * L.oz - dz * L.ox), along = dx * L.ox + dz * L.oz, face = -(fx * L.ox + fz * L.oz); if (side > 0.34) continue;
        if (P.y < L.top - 0.3 && P.y > L.ay - 0.3) { if (along < 0.22 && along > -0.3 && face * f > 0.45) { on = L; y = Math.max(P.y, L.ay); } } // from below, or caught in passing
        else if (Math.abs(P.y - L.top) < 0.45 && along > -0.32 && along < 0.5 && face * f < -0.45) { on = L; y = L.top - 0.05; } // over the edge
        if (on) { rung = Math.floor(y / RUNG); break; }
      } if (!on) return; }
    { const [x, z] = at(on, y); if (Math.hypot(P.x - x, P.z - z) > 1 || Math.abs(P.y - y) > 1) { on = null; return; } } // teleported
    if (I.pressed('jump')) { p.velocity.set(on.ox * 1.4, 0.4, on.oz * 1.4); on = null; return; }
    const L = on, dir = f * (-(fx * L.ox + fz * L.oz) > -0.2 ? 1 : -1); y += dir * SPEED * (p.stance === 'crouch' ? 0.6 : 1) * dt;
    if (y >= L.top && dir > 0) { P.set(L.bx - L.ox * 0.42, L.top + 0.01, L.bz - L.oz * 0.42); p.velocity.set(-L.ox * 1.2, 0, -L.oz * 1.2); p.grounded = true; on = null; return; }
    if (y <= L.ay && dir < 0) { P.y = Math.max(ctx.world.groundHeight(P.x, P.z), L.ay); p.velocity.set(0, 0, 0); on = null; return; }
    const [x, z] = at(L, y), k = 1 - Math.exp(-14 * dt); P.x += (x - P.x) * k; P.z += (z - P.z) * k; P.y = y; p.velocity.set(0, 0, 0); p.grounded = false;
    const r = Math.floor(y / RUNG); if (r !== rung) { rung = r; ctx.bus.emit('player:step', { surface: L.surface ?? 'wood', sprint: false, pos: P.clone(), foot: r % 2 ? 1 : -1, speed: 1.2, stance: 'stand' }); }
  } };
}
