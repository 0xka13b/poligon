/** South yard, the middle, the gallery with the short stairs, the north yard. Same coordinates as plan.js; the plan's colliders stay, `solid` is only for what is added here. */
import { palm } from './zone-east-parts.js';
export const takes = ['south', 'topMid', 'mid', 'midDoors', 'catwalk', 'short', 'ct'];

export default function build(ctx, plan, kit) {
  const b = kit.batch('mid'), G = plan.groundHeight, FACE = new Map(plan.FACES.map((f) => [f.id, f])), left = new Map(takes.flatMap((z) => plan.ofZone(z).faces.map((f) => [f.id, f]))), R = b.R, DROP = []; thrift(b, G);
  const solid = (x0, x1, y0, y1, z0, z1) => ctx.world.addCollider({ center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], half: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], surface: 'concrete' });
  const gone = (...ids) => ids.forEach((i) => { if (!left.delete(i)) console.warn('[zone-mid] face', i); });

  // ---------------------------------------------------------------- walls
  /** One wall over several faces in a row. Openings: c = world x or z of the centre, y = absolute sill (default: the ground there). A gap between the faces needs an opening without `blind`. Returns a place for things: on(c, y). */
  function run(ids, { t = 0.5, off = 0, ops = [], y0, y1, sand = 0.9, ...o } = {}) {
    const F = ids.map((i) => FACE.get(i)); gone(...ids); const A = F[0], Z = F.at(-1), n = A.n, L = Math.hypot(Z.b[0] - A.a[0], Z.b[1] - A.a[1]), d = [(Z.b[0] - A.a[0]) / L, (Z.b[1] - A.a[1]) / L], k = Math.abs(d[0]) > 0.5 ? 0 : 1, foot = y0 ?? Math.min(...F.flatMap((f) => f.y0)), top = y1 ?? Math.max(...F.map((f) => f.y1));
    const q = Math.min(t, 0.4), e0 = A.ends[0] ? q : -0.005, e1 = Z.ends[1] ? q : -0.005, h = t / 2 - off, at = (p, s) => [p[0] + d[0] * s - n[0] * h, p[1] + d[1] * s - n[1] * h], s = (c) => (c - A.a[k]) * d[k];
    const gy = (c) => { const p = [A.a[0] + n[0] * 0.1, A.a[1] + n[1] * 0.1]; p[k] = c; return G(...p); };
    kit.wall(b, { from: at(A.a, -e0), to: at(Z.b, e1), t, y0: foot, y1: top, sink: 0.3, back: false, square: [!A.ends[0], !Z.ends[1]], ...o, openings: ops.map(({ c, y, ...q }) => { const v = (y ?? gy(c)) - foot; return { ...q, at: s(c) + e0, sill: v < 0.06 ? 0 : v, h: v < 0.06 ? q.h + v : q.h }; }) });
    const on = (c, y, f = 0) => kit.onFace({ a: A.a, b: Z.b, n }, s(c), y, f + off); on.g = gy; on.a = A.a; on.b = Z.b; on.top = top; on.foot = foot;
    if (sand) { const cuts = ops.filter((q) => !q.blind).map((q) => [s(q.c) - q.w / 2, s(q.c) + q.w / 2]).sort((p, q) => p[0] - q[0]); let u = 0; for (const [p, q] of [...cuts, [L, L]]) { if (p - u > 1) DROP.push([[A.a[0] + d[0] * u, A.a[1] + d[1] * u], [A.a[0] + d[0] * p, A.a[1] + d[1] * p], sand]); u = q; } }
    return on;
  }
  const cornice = (w, o) => kit.cornice(b, { from: w.a, to: w.b, t: 0, ...o });
  /** thin stone strip at a seam or a corner */
  const quoin = (p, y0, y1, w = 0.42, tint = 'stone') => { const q = b.at(p.x, 0, p.z, p.yaw), col = kit.TINTS[tint]; let y = y0, i = 0; while (y < y1 - 0.05) { const h = Math.min(y1 - y, 0.36 + R() * 0.05); q.box('block', i++ % 2 ? w : w * 0.72, h - 0.008, 0.06, 0, y + h / 2, -0.004, { tint: col, b: y < y0 + 2.4 ? 0.012 : 0 }); y += h; } };
  /** half-metre wall seen from both sides: masonry up to `mid`, plaster above, flat stones on top flush with the collider */
  function low(ax, az, bx, bz, y0, y1, { mid = null, tint = 'white', chip = 0.4, stone = 'stone', cope = true, mat = 'plaster' } = {}) {
    const L = Math.hypot(bx - ax, bz - az), from = [ax, az], to = [bx, bz], T = y1 - (cope ? 0.05 : 0); if (mid !== null) kit.wall(b, { from, to, y0, y1: mid, t: 0.5, mat: 'block', tint: stone, sink: 0.3, square: [true, true], top: 'flat' });
    if (mid === null || T - mid > 0.05) kit.wall(b, { from, to, y0: mid ?? y0, y1: T, t: 0.49, mat, tint, chip, sink: mid === null ? 0.3 : 0.02, square: [true, true], top: 'flat' });
    if (cope) { const n = Math.max(1, Math.round(L / 0.8)), p = b.at(ax, y1, az, Math.atan2(-(bz - az), bx - ax) * 180 / Math.PI); for (let i = 0; i < n; i++) p.box('block', L / n - 0.008, 0.08, 0.55, (i + 0.5) * L / n, -0.036 + R() * 0.006, (R() - 0.5) * 0.008, { tint: ['#b9a88a', '#c2b192', '#ad9c7f'][R() * 3 | 0], b: 0.016 }); }
  }
  /** an upper storey standing back from the street wall; out of reach, so no collider */
  function storey(x0, x1, z0, z1, y0, y1, tint, wins = {}) {
    for (const [s, from, to] of [['n', [x1, z0], [x0, z0]], ['s', [x0, z1], [x1, z1]], ['e', [x1, z1], [x1, z0]], ['w', [x0, z0], [x0, z1]]]) { if (!wins[s]) { kit.wall(b, { from, to, y0, y1, t: 0.3, tint, back: false }); continue; } const L = Math.hypot(to[0] - from[0], to[1] - from[1]), n = wins[s]; kit.wall(b, { from, to, y0, y1, t: 0.4, tint, chip: 0.4, back: false, openings: Array.from({ length: n }, (_, i) => ({ at: L * (i + 0.5) / n, w: 0.85, h: 1.15, sill: 1.1, blind: 0.2, window: { tint: wins.tint ?? 'blue', grille: false, sill: false, stain: false, shutters: ['closed', 'one', 'open'][(i + n) % 3] } })) }); }
    kit.roof(b, { x: [x0 - 0.1, x1 + 0.1], z: [z0 - 0.1, z1 + 0.1], y: y1, t: 0.2, beams: false, tint, shade: false });
  }
  /** an open end stops a hair before the plane of the street wall */
  function back(f) { const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), e = 0.006 / L, at = (k) => [f.a[0] + (f.b[0] - f.a[0]) * k, f.a[1] + (f.b[1] - f.a[1]) * k]; return { ...f, a: at(f.ends[0] ? 0 : e), b: at(f.ends[1] ? 1 : 1 - e) }; }
  /** the bricked-up doorway behind a spawn: brick inside, a slab over it so that no sky shows between the walls */
  function niche(ids, x, z, y) { for (const i of ids) { const f = FACE.get(i); gone(i); kit.face(b, back(f), { mat: 'brick', tint: 'clay', y1: y + 3.5, back: false, top: 'flat' }); } kit.roof(b, { x: [x[0] - 0.4, x[1] + 0.4], z: [z[0] - 0.4, z[1] + 0.4], y: y + 3.3, t: 0.2, beams: false, edge: false, tint: 'clay' }); solid(...x, y + 3.3, y + 3.5, ...z); }
  const gate = (c, y, o = {}) => ({ c, y, w: 2.46, h: 3.25, arch: 'segment', trim: { both: false, stones: 'block', tint: 'stone', proud: 0.025 }, ...o });
  const win = (c, y, tint, o = {}) => ({ c, y, w: 0.95, h: 1.3, blind: 0.24, window: { tint, ...o } });
  const shut = (c, tint, o = {}) => ({ c, w: 1.15, h: 2.2, blind: 0.1, door: { tint, paint: 0.6 }, trim: { both: false, stones: 'block', proud: 0.02 }, ...o });
  const wear = (w, list) => { for (const [name, c, y, W, o] of list) kit.decal(b, name, { ...w(c, y), w: W, ...o }); };

  // ---------------------------------------------------------------- ground
  for (const z of takes) for (const f of plan.ofZone(z).floors) kit.ground(b, f, plan, { sand: { south: 0.45, 'south-east': 0.45, 'drop-ramp': 0.3, 'drop-top': -0.2, 'drop-foot': 0.35, 'top-mid': 0.2, 'mid-upper': 0.05, 'mid-landing': 0.1, 'mid-lower': 0.05, catwalk: -0.35, 'short-corner': -0.3, 'short-top': -0.3, ct: 0.15, 'ct-east': 0.3, 'ct-gate': 0.1, 'ct-ramp': -0.2 }[f.id] ?? 0.1 });

  // ================================================================ south yard: ochre, arcade, palm
  {
    const S = run(['south:s3', 'south:s2', 'south:s1'], { tint: 'ochre', chip: 0.35, ops: [gate(-8.25), gate(-22.25), ...[-12.2, -15.25, -18.3].map((c, i) => ({ c, y: 3.9, w: 1.5, h: 2.6, arch: 'round', blind: 0.26, window: { tint: 'teal', arch: 'round', grille: 'lattice', shutters: false, stain: i !== 1 }, trim: { both: false, jambs: false } })), win(-5.4, 4.3, 'teal'), win(-24.9, 4.3, 'teal', { shutters: 'closed' })] });
    niche(['n-south-1:s1', 'n-south-1:w1', 'n-south-1:e1'], [-23.5, -21], [47.45, 49], 0); niche(['n-south-2:s1', 'n-south-2:w1', 'n-south-2:e1'], [-9.5, -7], [47.45, 49], 0);
    cornice(S, { y: 7.9, kind: 'dentil', mat: 'plaster', tint: 'cream' }); cornice(S, { y: 3.55, h: 0.18, depth: 0.09, mat: 'block' });
    kit.stall(b, { x: -15.4, z: 46.45, yaw: 180, w: 2.6, goods: 'sacks', skirt: 'red' }); kit.awning(b, { ...S(-15.4, 3.3), w: 4, depth: 1.9, tint: 'red', poles: false }); kit.sign(b, { ...S(-12.5, 2.75), name: 'bread', w: 1.5 }); kit.sacks(b, { x: -17.6, z: 46.55, n: 4, yaw: 90 }); kit.lamp(b, S(-10.4, 3.1)); kit.lamp(b, S(-20.1, 3.1)); kit.ac(b, S(-20.4, 5.2)); kit.pipe(b, { ...S(-10.1, 0), y0: 0, y1: 7.9 });
    const W = run(['south:w1'], { tint: 'rose', chip: 0.5, ops: [win(43.4, 3.6, 'blue', { shutters: 'closed' }), win(41.4, 3.6, 'blue')] }); cornice(W, { y: 6.6, mat: 'plaster', tint: 'cream' }); wear(W, [['crack0', 42.3, 2.4, 0.9], ['drip1', 45.6, 5.6, 1.1, { h: 2 }]]);
    const E = run(['south:e1'], { tint: 'rose', chip: 0.45, ops: [shut(43.2, 'blue'), win(41.4, 3.7, 'blue'), win(45, 3.7, 'blue', { shutters: 'one' })] }); cornice(E, { y: 6.6, mat: 'plaster', tint: 'cream' }); kit.lamp(b, E(44.5, 3.1)); kit.dish(b, E(43.2, 5.4));
    const SE = run(['south-east:s1'], { tint: 'sand', chip: 0.5, ops: [win(-2, 3.6, 'green', { shutters: 'closed' })] }); quoin(SE(-0.22, 0), 0, 7);
    const N = run(['south:n1'], { tint: 'cream', chip: 0.35, dado: { h: 0.9, tint: 'clay' }, ops: [shut(-13.2, 'teal', { w: 1.3 }), shut(-21.8, 'teal', { w: 2.2, h: 2.7, arch: 'segment' }), ...[-11.2, -15.6, -18.4, -24.4].map((c, i) => win(c, 3.4, 'teal', { shutters: ['open', 'closed', 'one', 'ajar'][i] }))] });
    cornice(N, { y: 6.1, mat: 'plaster', tint: 'white' }); kit.awning(b, { ...N(-13.2, 3.25), w: 2.2, depth: 1.3, tint: 'teal', poles: false }); kit.sign(b, { ...N(-18.6, 2.75), name: 'store', w: 1.5 }); kit.ac(b, N(-16.9, 4)); kit.pipe(b, { ...N(-25.6, 0), y0: 0, y1: 6.1 }); wear(N, [['crack1', -24.6, 1.8, 0.8], ['poster1', -11.4, 1.7, 0.45, { rot: 3 }], ['poster0', -10.85, 1.75, 0.45, { rot: -2 }]]);
    run(['south-east:n1'], { tint: 'cream', chip: 0.6, ops: [win(-1.5, 3.4, 'green')] });
    kit.palm(b, { x: -25, z: 46.1, h: 7.4, lean: 6, yaw: 60 });
    // the alley to the middle: bare brick, washing lines
    const A = run(['drop-ramp:w1', 'drop-top:w1', 'drop-foot:w1'], { tint: 'rose', chip: 0.55, ops: [win(31.4, 3.6, 'green'), win(27, 3.8, 'green', { shutters: 'closed' }), win(21.4, 3.3, 'green')] }), B = run(['drop-foot:e1', 'drop-top:e1', 'drop-ramp:e1'], { tint: 'cream', chip: 0.6, ops: [win(29.4, 3.7, 'blue', { shutters: 'closed' }), win(23, 3.3, 'blue')] });
    cornice(A, { y: 6.1, mat: 'plaster', tint: 'cream' }); quoin(A(33.75, 0), 0, 6.4); quoin(B(33.75, 0), 0, 5.9); quoin(A(18.25, 0), 0, 6.4); quoin(B(18.25, 0), 0, 5.9); kit.ac(b, B(26, 4)); kit.pipe(b, { ...B(20.4, 0), y0: 0, y1: 5.9 }); kit.spout(b, A(24.2, 5.7)); wear(A, [['crack2', 24.4, 2.3, 0.9]]);
    gone('drop-foot:s1'); low(-9, 25.25, -3, 25.25, 0, 0.9, { mat: 'block', mid: 0.84, stone: 'stoneDark' }); b.at(-6, 0.899, 25.27).box('block', 6, 0.02, 0.5, 0, -0.006, 0, { tint: '#b9a88a' });
    for (const [z, y, s] of [[31.6, 5.3, 0.5], [28.4, 5.1, 0.35], [20.4, 5.2, 0.45]]) kit.cable(b, { from: [-9, y, z], to: [-3, y - 0.2, z + 0.7], sag: s, n: 1 });
    cloths(-9, 5.1, 28.4, -3, 4.9, 29.1, 0.35);
    storey(-23, -12, 22.5, 32.2, 6.4, 9.4, 'sand', { s: 4, e: 3, tint: 'blue' }); kit.tank(b, { x: -14, y: 9.6, z: 29.6, kind: 'plastic' }); storey(-19, -10.5, 49.6, 55, 8.4, 11, 'rose', { n: 3, tint: 'green' }); kit.dish(b, { x: -12.6, y: 11.4, z: 50.2, yaw: 180 });
  }
  /** washing on a line: flat cloths hanging from the same curve as kit.cable */
  function cloths(x0, y0, z0, x1, y1, z1, sag) { const yaw = Math.atan2(-(z1 - z0), x1 - x0) * 180 / Math.PI, C = ['#b9b09a', '#7c8f94', '#a8674f', '#c4b48e', '#6f7f6a']; for (const [u, w, h, c] of [[0.2, 0.6, 0.75, 0], [0.33, 0.45, 0.6, 1], [0.5, 0.9, 1.0, 2], [0.66, 0.5, 0.65, 3], [0.8, 0.7, 0.55, 4]]) b.at(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - sag * 4 * u * (1 - u), z0 + (z1 - z0) * u, yaw).box('cloth', w, h, 0.012, 0, -h / 2, 0, { tint: C[c], sway: 0.02, r: [R() * 6 - 3, 0, 0] }); }

  // ================================================================ top mid: the tea house, blue and white
  {
    const W = run(['top-mid:w3', 'top-mid:w2', 'top-mid:w1'], { tint: 'white', chip: 0.35, dado: { h: 1.0, tint: 'blue' }, ops: [gate(13.25), shut(9.4, 'blue', { w: 1.3, h: 2.3, arch: 'round' }), win(9.4, 3.9, 'blue'), win(16.4, 3.9, 'blue', { shutters: 'closed' }), win(5.6, 3.7, 'blue', { shutters: 'one' })] });
    niche(['n-top-mid:n1', 'n-top-mid:s1', 'n-top-mid:w1'], [-14, -12.45], [12, 14.5], 0);
    cornice(W, { y: 6.0, kind: 'dentil', mat: 'plaster', tint: 'white' }); kit.awning(b, { ...W(9.4, 3.35), w: 2.6, depth: 1.5, tint: 'blue', poles: false }); kit.sign(b, { ...W(11, 2.85), name: 'tea', w: 1.0, bracket: true }); kit.lamp(b, W(15.2, 3.1)); kit.pipe(b, { ...W(17.7, 0), y0: 0, y1: 6 }); kit.sacks(b, { x: -11.55, z: 17.5, n: 3 }); kit.pot(b, { x: -11.7, z: 10.6, h: 0.62 }); kit.pot(b, { x: -11.68, z: 11.25, h: 0.4, kind: 'bowl' });
    run(['top-mid:n1'], { tint: 'white', dado: { h: 1.0, tint: 'blue' } }); run(['top-mid:s1'], { tint: 'white', chip: 0.4, dado: { h: 1.0, tint: 'blue' }, ops: [win(-10.6, 3.4, 'blue')] }); const s2 = run(['top-mid:s2'], { tint: 'cream', chip: 0.6, ops: [win(-1.5, 3.4, 'green', { shutters: 'closed' })] }); quoin(s2(-0.22, 0), 0, 5.9);
    const E = run(['top-mid:e1'], { tint: 'sand', chip: 0.45, ops: [shut(12.2, 'green', { w: 2.3, h: 2.6 }), win(9.6, 3.6, 'green'), win(12.2, 4.2, 'green', { shutters: 'closed' }), win(14.8, 3.6, 'green', { shutters: 'one' })] }); cornice(E, { y: 6.6, mat: 'plaster', tint: 'cream' }); kit.sign(b, { ...E(9.7, 2.5), name: 'market', w: 1.6 }); kit.lamp(b, E(14.2, 3.1)); kit.ac(b, E(10.9, 4.3)); quoin(E(8.25, 0), 0, 6.6); quoin(E(15.75, 0), 0, 6.6);
    palm(b, 7.2, 12.2, 9.2); palm(b, -15.5, 17, 8.8);
    // a closed footbridge over the head of the slope: the frame of the whole view
    const z0 = 0.3, z1 = 2.7, u = 3.95, t = 6.5, lat = (at) => ({ at, w: 1.25, h: 1.45, sill: 0.62, arch: 'round', blind: 0.2 });
    kit.wall(b, { from: [-10.55, z1 - 0.15], to: [1.55, z1 - 0.15], y0: u, y1: t, t: 0.3, tint: 'cream', chip: 0.35, back: false, openings: [1.7, 3.9, 6.05, 8.2, 10.4].map(lat) }); kit.wall(b, { from: [1.55, z0 + 0.15], to: [-10.55, z0 + 0.15], y0: u, y1: t, t: 0.3, tint: 'cream', chip: 0.45, back: false, openings: [1.7, 4.6, 7.5, 10.4].map(lat) });
    for (const a of [1.7, 3.9, 6.05, 8.2, 10.4]) grille(-10.55 + a, u + 0.62, z1 - 0.06, 0, 1.25, 1.45, 'round', '#5b7680'); for (const a of [1.7, 4.6, 7.5, 10.4]) grille(1.55 - a, u + 0.62, z0 + 0.06, 180, 1.25, 1.45, 'round', '#5b7680');
    kit.roof(b, { x: [-10.6, 1.6], z: [z0 - 0.1, z1 + 0.1], y: t, t: 0.18, beams: false, tint: 'clay', shade: false }); kit.roof(b, { x: [-10.5, 1.5], z: [z0 + 0.02, z1 - 0.02], y: u, t: 0.1, beams: 'z', step: 0.8, edge: false });
    for (const z of [z0 + 0.16, z1 - 0.16]) { kit.beam(b, { from: [-10.5, u - 0.1, z], to: [1.5, u - 0.1, z], size: [0.24, 0.3] }); for (const [x, s] of [[-10.5, 1], [1.5, -1]]) kit.beam(b, { from: [x, u - 1.15, z], to: [x + s * 1.3, u - 0.2, z], size: [0.16, 0.18] }); }
    kit.cornice(b, { from: [-10.5, z1], to: [1.5, z1], t: 0, y: 6.2, mat: 'plaster', tint: 'white' }); solid(-10.5, 1.5, u - 0.25, t + 0.2, z0, z1);
    kit.cable(b, { from: [-12, 4.6, 16], to: [4, 4.8, 9.2], sag: 0.7, bulbs: 12 }); kit.cable(b, { from: [-12, 5.7, 6.5], to: [4, 5.9, 14.5], sag: 0.6, n: 2 });
  }

  // ================================================================ mid: sandstone below, the gate at the bottom
  {
    const tint = 'sand', W1 = run(['mid-upper:w1'], { off: 0.012, tint, chip: 0.4, ops: [shut(-2.6, 'red', { w: 1.2 }), win(-5.4, 2.7, 'blue', { shutters: 'closed' }), win(-2.6, 3.0, 'blue')] });
    const hole = { c: -9.75, y: -1.4, w: 3.47, h: 2.285 } /* a little into the opening: the cellar's own stone ends in the same planes */, W2 = run(['mid-landing:w2', 'mid-landing:w1', 'mid-lower:w1'], { off: 0.012, tint: 'rose', chip: 0.45, ops: [hole, win(-14.6, 1.7, 'blue'), win(-18.4, 1.7, 'blue', { shutters: 'closed' }), win(-23.4, 1.5, 'blue', { shutters: 'one' }), win(-16.5, 4.4, 'blue', { shutters: 'closed' }), win(-20.9, 4.4, 'blue'), { c: -18.2, y: -2.2, w: 1.4, h: 2.4, arch: 'pointed', blind: 0.04, trim: { both: false, proud: 0.015 } }] });
    portal(-10.5, -9.75, -1.4, 3.5, 2.3); kit.lamp(b, W2(-7.4, 1.5)); cornice(W2, { y: 5.9, mat: 'plaster', tint: 'cream' }); cornice(W1, { y: 5.6, mat: 'plaster', tint: 'cream' }); kit.ac(b, W1(-6.5, 4.3)); kit.pipe(b, { ...W2(-12.7, 0), y0: -1.5, y1: 5.8 }); kit.ac(b, W2(-21.9, 2.2)); kit.lamp(b, W2(-25.4, 0.1)); wear(W2, [['crack0', -14.6, 0.5, 0.9], ['drip2', -23.4, 0.8, 1.2, { h: 2 }]]); wear(W1, [['crack1', -4.3, 1.6, 0.9], ['crack2', 0.6, 1.6, 0.8]]);
    kit.sign(b, { ...W1(-4.9, 0.95), name: 'Б', w: 0.7 }); kit.decal(b, 'arrow', { ...W1(-6.05, 0.9), w: 0.8 });
    // retaining wall of the gallery: stone to its floor, white parapet above
    for (const i of ['mid-lower:e2', 'mid-lower:e3', 'mid-lower:e4', 'mid-landing:e1', 'mid-upper:e1', 'catwalk:w1', 'catwalk:w2', 'catwalk:w3']) gone(i);
    low(1.75, -3, 1.75, -14, -1.65, 1, { mid: -0.12 }); low(1.75, -14, 1.75, -17, -2.1, 0, { mid: -0.05, cope: true }); low(1.75, -17, 1.75, -20, -2.4, 1, { mid: -0.12 }); kit.floor(b, { x: [1.5, 2.02], z: [-17, -14], y: 0.004, step: 0.5, sand: -0.2 });
    kit.cornice(b, { from: [1.5, -14], to: [1.5, -3], t: 0, y: -0.24, h: 0.16, depth: 0.03 }); 
    for (const [z, n] of [[-6.2, 0], [-11.4, 2], [-18.6, 1]]) kit.carpet(b, { x: 1.75, y: 1.005, z, yaw: -90, w: 1.15, drop: 1.25, back: 0.55, t: 0.55, n });
    const E1 = run(['mid-upper:e2'], { t: 0.25, tint: 'rose', chip: 0.4, ops: [win(-0.9, 3.0, 'blue', { grille: 'lattice', shutters: false })].map((q) => ({ ...q, blind: 0.16 })) }), E2 = run(['mid-lower:e1'], { t: 0.25, tint: 'rose', chip: 0.5, ops: [win(-23.2, 1.4, 'blue', { shutters: 'closed' })].map((q) => ({ ...q, blind: 0.16 })) }); quoin(E1(-2.75, 0), -1, 6.9); quoin(E2(-20.25, 0), -2.5, 4.4); kit.pipe(b, { ...E2(-25.6, 0), y0: -3.2, y1: 4.4 });
    gate2(); mast();
    storey(-20, -12.4, -6.4, 3, 5.9, 8.7, 'cream', { e: 3, s: 2, tint: 'green' }); storey(-20, -12.2, -25.5, -14, 6.4, 9.6, 'sand', { e: 4, n: 2, tint: 'blue' }); kit.tank(b, { x: -14.4, y: 9.8, z: -17, kind: 'steel' }); kit.dish(b, { x: -12.6, y: 9.2, z: -20, yaw: 90 }); kit.cable(b, { from: [-10.4, 5.4, -13], to: [8.4, 5.9, -9], sag: 0.8, n: 2 }); kit.cable(b, { from: [-10.4, 4.9, -20], to: [1.6, 4.2, -22], sag: 0.6 }); cloths(-10.4, 4.9, -20, 1.6, 4.2, -22, 0.6);
    kit.sacks(b, { x: -10.05, z: -25.4, y: G(-10, -25.4), n: 2, yaw: 0 });
  }
  /** stone surround of the tunnel mouth */
  function portal(x, z, y, w, h) { const p = b.at(x + 0.015, y, z, 90); for (const s of [-1, 1]) { let yy = 0, i = 0; while (yy < h - 0.02) { const hh = Math.min(0.38, h - yy), ww = i++ % 2 ? 0.34 : 0.52; p.box('block', ww, hh - 0.008, 0.07, s * (w / 2 + ww / 2), yy + hh / 2, -0.025, { tint: ['#b9a88a', '#a89777', '#c0af8f'][i % 3], b: 0.012 }); yy += hh; } } const n = 9; for (let i = 0; i < n; i++) p.box('block', (w + 1) / n - 0.01, 0.46 + (i === 4 ? 0.1 : 0), 0.075, (i - 4) * (w + 1) / n, h + 0.23, -0.025, { tint: ['#b9a88a', '#a89777', '#c0af8f'][i * 2 % 3], b: 0.014 }); }
  function gate2() {
    gone('mid-lower:n1', 'mid-lower:n2', 'mid-lower:n3', 'mid-gate:w1', 'mid-gate:e1', 'ct-gate:s1', 'ct-gate:s2'); const at = (x) => x + 11;
    kit.wall(b, { from: [-11, -26.75], to: [1.9, -26.75], y0: -3.2, y1: 4, t: 0.5, mat: 'block', tint: 'stone', sink: 0.2, openings: [{ at: at(-6), w: 3, h: 2.7 }, { at: at(-6), w: 2.6, h: 2.1, sill: 3.35, arch: 'pointed', blind: 0.3, trim: { both: false, jambs: false } }, { at: at(-1.4), w: 1.0, h: 1.5, sill: 4.3, arch: 'round', blind: 0.2, window: { tint: 'blue', arch: 'round', shutters: false } }] });
    grille(-6, 0.15, -26.6, 0, 2.6, 2.1, 'pointed', '#4f7583'); grille(-6, 0.15, -26.9, 180, 2.6, 2.1, 'pointed', '#4f7583');
    for (const s of [1, -1]) { const p = b.at(-6, -3.2, -26.75, s > 0 ? 0 : 180); for (const q of [-1, 1]) p.box('block', 0.42, 2.7, 0.06, q * 1.71, 1.35, 0.245, { tint: '#8f7d60', b: 0.012 }); p.box('wood', 4.3, 0.34, 0.07, 0, 2.7 + 0.18, 0.245, { tint: '#54412d', b: 0.014 }); }
    kit.cornice(b, { from: [-10.5, -26.5], to: [1.5, -26.5], t: 0, y: 3.7, kind: 'dentil' }); kit.cornice(b, { from: [1.5, -27], to: [-10, -27], t: 0, y: 3.7, kind: 'dentil' }); kit.lamp(b, { x: -8.6, y: 0.0, z: -26.5, yaw: 0 }); kit.lamp(b, { x: -3.4, y: 0.0, z: -26.5, yaw: 0 }); kit.lamp(b, { x: -3.4, y: 0.0, z: -27, yaw: 180 });
    DROP.push([[-10.5, -26.5], [-7.6, -26.5], 1], [[-4.4, -26.5], [1.5, -26.5], 1.1], [[1.5, -27], [-4.4, -27], 0.9]); kit.sign(b, { x: -0.2, y: -1.4, z: -26.5, yaw: 0, name: '2', w: 0.5 });
    const L = plan.PROPS.filter((p) => p.zone === 'midDoors'); L.forEach((e, i) => kit.prop(b, e, plan, { tint: '#4f7583', paint: 0.62, side: 1 }));
  }
  /** wooden bars filling a pointed or round head, dark behind */
  function grille(x, y, z, yaw, w, h, kind, tint) { const p = b.at(x, y, z, yaw), n = Math.round(w / 0.15), r = w / 2, top = (u) => { const a = Math.abs(u); if (kind === 'round') return h - r + Math.sqrt(Math.max(0, r * r - a * a)); const Q = w * 0.72, c = r - Q; return h - Math.sqrt(Q * Q - c * c) + Math.sqrt(Math.max(0, Q * Q - (a - c) ** 2)); };
    for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n - 0.5) * w, H = top(u) - 0.03; p.box('glow', w / n, H, 0.01, u, H / 2, -0.12, { tint: [0.02, 0.018, 0.016] }); p.box('wood', 0.045, H, 0.05, u, H / 2, -0.02, { tint, p: 0.6 }); } for (const v of [0.03, 0.5, 1.0, 1.5]) if (v < h - 0.4) { let e = r; while (e > 0.1 && top(e) < v + 0.05) e -= 0.04; p.box('wood', e * 2, 0.06, 0.06, 0, v, 0, { tint, p: 0.6 }); } }
  /** power line; the arms stand out on one side only: arms on both read as a cross against the sky */
  function mast() { const p = b.at(1.75, 4.5, -25, 0); p.box('wood', 0.12, 3.4, 0.12, 0, 1.7, 0, { tint: '#5e4832' }); for (const [y, l] of [[3.3, 1.3], [2.9, 1.3], [2.5, 1.3]]) { p.box('wood', 0.08, 0.08, l, 0, y, l * 0.46, { tint: '#5e4832' }); for (const q of [-0.42, -0.2, 0.2, 0.42]) p.box('metal', 0.04, 0.09, 0.04, 0, y + 0.08, (q + 0.46) * l, { tint: '#8d9a92' }); } for (const s of [-1, 1]) { kit.cable(b, { from: [1.75, 7.9, -24.4 + s * 0.4], to: [-9.8, 6.3, -36 + s * 0.5], sag: 0.7 }); kit.cable(b, { from: [1.75, 7.9, -24.4 + s * 0.4], to: [8.6, 7.4, -8 + s * 0.5], sag: 0.9 }); } }

  // ================================================================ gallery and the short stairs: rose and white, three arches overhead
  {
    const E = run(['catwalk:e1', 'catwalk:e2', 'catwalk:e3'], { tint: 'cream', chip: 0.4, dado: { h: 0.9, tint: '#8f5b45' }, ops: [gate(-4.75), shut(-14.2, 'red', { w: 1.3, h: 2.4, arch: 'round' }), shut(4, 'red'), win(-10.6, 3.2, 'red', { shutters: 'closed' }), win(-17.4, 3.2, 'red'), win(0.6, 3.4, 'red', { shutters: 'one' }), win(6.4, 3.4, 'red'), win(-14.2, 4.9, 'red', { shutters: 'closed' }), win(-10.6, 5.2, 'red')] });
    niche(['n-catwalk:n1', 'n-catwalk:s1', 'n-catwalk:e1'], [8.95, 10.5], [-6, -3.5], 0); cornice(E, { y: 7.0, kind: 'dentil', mat: 'plaster', tint: 'white' }); kit.lamp(b, E(-8.4, 3.1)); kit.lamp(b, E(-18.8, 3.1)); kit.ac(b, E(-12.3, 4.6)); kit.dish(b, E(-7.6, 5.4)); kit.pipe(b, { ...E(-9.2, 0), y0: 0, y1: 7 }); wear(E, [['crack2', -12.4, 2.1, 0.8], ['poster2', -7.6, 1.7, 0.45, { rot: 2 }]]);
    kit.sign(b, { ...E(6.6, 1.95), name: 'А', w: 0.65 }); kit.decal(b, 'arrow', { ...E(5.4, 1.9), w: 0.75, flip: true });
    const S = run(['catwalk:s1'], { tint: 'cream', chip: 0.35, dado: { h: 0.9, tint: '#8f5b45' }, ops: [win(6.3, 3.3, 'red', { shutters: 'closed' })] }); quoin(S(4.25, 0), 0, 6.8); const W = run(['catwalk:w4'], { t: 0.25, tint: 'white', chip: 0.45, dado: { h: 0.9, tint: '#8f5b45' } }); quoin(W(-2.75, 0), 0, 6.8); run(['top-mid:n2'], { t: 0.3, tint: 'white', sand: 0 });
    kit.pot(b, { x: 8.05, z: 7.5, h: 0.75, kind: 'tall' }); kit.pot(b, { x: 7.5, z: 7.6, h: 0.5 });
    // flying arches between the two walls, springing above a jumping head
    for (const [z, x0, x1, s, y1] of [[3.6, 2, 8.5, 3.15, 5.6], [-2.6, 2, 8.5, 3.15, 5.6], [-20.6, 2, 10, 3.1, 4.5]]) { const w = x1 - x0; kit.wall(b, { from: [x0 - 0.02, z], to: [x1 + 0.02, z], y0: s, y1, t: 0.5, tint: 'white', chip: 0.3, openings: [{ at: w / 2 + 0.02, w: w - 0.1, h: 0.05 + w * 0.158, arch: 'segment' }] }); kit.doorway(b, { x: (x0 + x1) / 2, y: s, z, w: w - 0.1, h: 0.05 + w * 0.158, t: 0.5, arch: 'segment', jambs: false }); solid(x0, x1, s + 1.0, y1, z - 0.25, z + 0.25); }
    const w3 = run(['short-corner:w3', 'short-corner:w2', 'short-corner:w1'], { t: 0.25, tint: 'white', chip: 0.45, ops: [win(-24.4, 2.2, 'blue', { grille: 'lattice', shutters: false })].map((q) => ({ ...q, blind: 0.16 })) }); wear(w3, [['crack0', -28.6, 2.2, 0.8]]);
    gone('short-corner:n1', 'ct:s2', 'ct-east:s1'); low(2, -30.75, 8, -30.75, -3.2, 0.9, { mid: -0.12 }); kit.carpet(b, { x: 4.4, y: 0.905, z: -30.75, yaw: 180, w: 1.2, drop: 1.3, back: 0.5, t: 0.55, n: 1 });
    const N = run(['short-corner:n2', 'short-corner:n3', 'short-stairs:n1'], { sand: 0, t: 0.25, tint: 'rose', chip: 0.4, ops: [] }); quoin(N(8.25, 0), 0, 7.3); quoin(N(15.75, 0), 2.1, 7.3); kit.lamp(b, N(9.4, 3.1)); kit.sign(b, { ...N(9.1, 2.0), name: 'А', w: 0.62 }); kit.decal(b, 'arrow', { ...N(10.2, 1.95), w: 0.7 });
    gone('short-corner:e1');
    const SS = run(['short-top:s1', 'short-stairs:s1'], { sand: 0, tint: 'cream', chip: 0.4, ops: [win(13, 4.9, 'red'), shut(18.8, 'red', { w: 1.4, h: 2.4 }), win(16.4, 5.2, 'red', { shutters: 'closed' }), win(22.6, 5.2, 'red', { shutters: 'one' })] }); cornice(SS, { y: 7.0, mat: 'plaster', tint: 'white' }); kit.awning(b, { ...SS(18.8, 5.6), w: 2.6, depth: 1.3, tint: 'ochre', poles: false }); kit.lamp(b, SS(20.8, 5.4)); kit.ac(b, SS(14.8, 6.1));
    run(['short-corner:e2'], { tint: 'cream', chip: 0.4, dado: { h: 0.9, tint: '#8f5b45' }, ops: [win(-22.3, 3.2, 'red', { shutters: 'closed' })] }); run(['short-corner:s1'], { tint: 'cream', dado: { h: 0.9, tint: '#8f5b45' } }); const SE = run(['short-link:e1', 'short-top:e1'], { tint: 'rose', chip: 0.45, ops: [win(-27.6, 5.0, 'blue')] }); wear(SE, [['crack1', -26, 4.2, 0.9]]); quoin(SE(-31.75, 0), 2.4, 7.3);
    gone('short-top:n1', 'short-top:n2', 'short-link:w1', 'short-link:w2', 'ct-east:s4'); low(16, -30.75, 21.5, -30.75, -3.2, 3.3, { mid: 0 , tint: 'rose' }); low(21.25, -31, 21.25, -32, -3.2, 3.3, { mid: 0, tint: 'rose' });
    kit.sacks(b, { x: 25.05, y: 2.4, z: -25.1, n: 3, yaw: 90 });
    storey(10.6, 19, -17, -7.4, 7.4, 10.4, 'rose', { w: 4, s: 3, n: 3, tint: 'blue' }); kit.tank(b, { x: 13, y: 10.6, z: -10, kind: 'plastic' }); storey(11.6, 20, -22.8, -18, 7.4, 9.4, 'cream', { w: 2, n: 3, tint: 'green' });
    kit.cable(b, { from: [2, 4.9, -6 + 4.6], to: [8.5, 5, -12], sag: 0.6, bulbs: 9 }); kit.cable(b, { from: [8.4, 5.2, -17], to: [2, 4.3, -24], sag: 0.4, n: 2 });
  }

  // ================================================================ north yard: tall, grey stone under pale plaster, green ironwork
  {
    /** stone ground storey, plaster above, a course between: the walls here are ten metres high */
    const tall = (ids, tint, ops, o = {}) => { const m = o.at ?? 0.35, w = run(ids, { tint, chip: 0.4, ops, ...o, at: undefined }), cut = ops.filter((q) => (q.y ?? -9) < m).map((q) => q); const A = w.a, B = w.b, k = Math.abs(B[0] - A[0]) > 0.5 ? 0 : 1, L = Math.abs(B[k] - A[k]), s = Math.sign(B[k] - A[k]); cornice(w, { y: m, h: 0.2, depth: 0.1 }); cornice(w, { y: (o.y1 ?? w.top) - 0.5, kind: 'dentil', mat: 'plaster', tint: 'white' }); return w; };
    const N = tall(['ct:n1', 'ct:n2'], 'cream', [gate(-2.75, -3.2), shut(-7.4, 'green', { w: 1.4, h: 2.5, arch: 'round' }), shut(3.6, 'green', { w: 2.8, h: 3.0, arch: 'segment' }), ...[-8.4, -5.6, -2.75, 0.3, 3.3, 6].map((c, i) => win(c, 1.4, 'green', { shutters: ['open', 'closed', 'one', 'open', 'closed', 'open'][i] })), ...[-7, -2.75, 1.6, 5.2].map((c, i) => win(c, 4.0, 'green', { shutters: i % 2 ? 'open' : 'closed' }))], { dado: { h: 1.1, tint: 'grey' } });
    niche(['n-ct:n1', 'n-ct:w1', 'n-ct:e1'], [-4, -1.5], [-52, -50.45], -3.2); kit.lamp(b, N(-5, -0.1)); kit.lamp(b, N(0.8, -0.1)); kit.sign(b, { ...N(0.9, -1.3), name: 'store', w: 1.4 }); kit.ac(b, N(-4.2, 2)); kit.pipe(b, { ...N(-9.6, 0), y0: -3.2, y1: 6 }); kit.awning(b, { ...N(3.6, 0.3), w: 3.8, depth: 1.7, tint: 'green', poles: false }); balcony(N, -5.6, 1.1, 2.6);
    const N2 = tall(['ct-ramp:n1', 'ct-ramp:n2'], 'sand', [win(10.4, 1.6, 'green', { shutters: 'closed' }), win(14, 2.6, 'green'), win(17.8, 4.0, 'green', { shutters: 'one' })], { at: 4.9, y1: 6.5 }); kit.sign(b, { ...N2(9.4, -0.9), name: 'А', w: 0.9 }); kit.decal(b, 'arrow', { ...N2(10.8, -1), w: 0.9 }); kit.lamp(b, N2(12.2, 1.6)); kit.lamp(b, N2(19.4, 5)); wear(N2, [['crack1', 15.6, 1.8, 1]]);
    run(['ct-ramp:e1'], { tint: 'sand', sand: 0 });
    const W1 = tall(['ct:w1'], 'white', [win(-45, 1.4, 'green'), win(-47.6, 1.4, 'green', { shutters: 'closed' }), win(-46.4, 4, 'green')], { dado: { h: 1.1, tint: 'grey' } }), W2 = tall(['ct-gate:w1', 'ct:w2'], 'white', [shut(-33.6, 'green', { w: 1.3, h: 2.4 }), win(-35.4, 1.3, 'green', { shutters: 'closed' }), win(-32, 1.3, 'green'), win(-29, 1.3, 'green', { shutters: 'one' }), win(-33.6, 3.9, 'green'), win(-30.4, 3.9, 'green', { shutters: 'closed' })], { dado: { h: 1.1, tint: 'grey' } });
    quoin(W2(-36.72, 0), -3.2, 6); quoin(W1(-43.28, 0), -3.2, 5.6); kit.sign(b, { ...W2(-35.1, -1.2), name: 'Б', w: 0.85 }); kit.decal(b, 'arrow', { ...W2(-36.2, -1.25), w: 0.7 }); kit.lamp(b, W2(-34.9, 0.1)); kit.lamp(b, W1(-44, -0.2)); kit.ac(b, W2(-30.6, 1.9)); kit.pipe(b, { ...W2(-27.5, 0), y0: -3.2, y1: 6 });
    run(['ct:e1'], { tint: 'cream', chip: 0.4, dado: { h: 1.1, tint: 'grey' }, ops: [win(-48.2, 1.4, 'green')] });
    const GE = run(['ct-gate:e1', 'ct-gate:e2'], { t: 0.25, mat: 'block', tint: 'stone' }); run(['ct:s1'], { mat: 'block', tint: 'stone', sand: 0 });
    const S3 = run(['ct-east:s3', 'ct-east:s2'], { t: 0.25, tint: 'white', chip: 0.45, dado: { h: 1.1, tint: 'grey' }, ops: [{ ...shut(12.2, 'green', { w: 2.6, h: 2.9 }) }, win(10, 1.6, 'green'), win(14.4, 1.6, 'green', { shutters: 'closed' }), win(12.2, 4.6, 'green')].map((q) => ({ ...q, blind: Math.min(q.blind, 0.16) })) }); cornice(S3, { y: 0.35, h: 0.2, depth: 0.1 }); cornice(S3, { y: 7.0, kind: 'dentil', mat: 'plaster', tint: 'white' }); quoin(S3(15.75, 0), -3.2, 7.2); quoin(S3(8.25, 0), -3.2, 5.4); kit.lamp(b, S3(13.9, 0)); kit.sign(b, { ...S3(9.8, -1), name: 'nostop', w: 1.5 });
    const E = run(['ct-east:e1'], { t: 0.25, mat: 'block', tint: 'stone', y1: 3.27 }); kit.pipe(b, { ...E(-39.6, 0), y0: -3.2, y1: 3.1 }); kit.lamp(b, E(-36, 0));
    // stepped wall of the ramp, one block course per metre
    for (const i of [...left.keys()].filter((i) => /^ct-(east:n|ramp:s)|^ct:e2/.test(i))) gone(i); for (let i = 0, x = 7.5; x < 21; i++) { const e = i ? Math.min(21, x + 1) : 8, top = -2.1 + 0.4 * i; low(x, -40.75, e === 21 ? 21.5 : e, -40.75, -3.2, top, { mat: 'block', mid: top - 0.06, tint: 'stone' }); x = e; }
    kit.barrel(b, { x: 7.1, y: -3.2, z: -49.6, tint: 'blue' }); kit.barrel(b, { x: 6.45, y: -3.2, z: -49.65, tint: 'rust' }); kit.sacks(b, { x: -9.5, y: -3.2, z: -49.5, n: 5, yaw: 90 }); kit.barrel(b, { x: 20.6, y: -3.2, z: -31.4, tint: 'green' }); kit.pallet(b, { x: 19.5, y: -3.2, z: -31.6, yaw: 4 });
    storey(-8.5, 5, -58, -52.6, 6.4, 9.4, 'white', { s: 4, tint: 'green' }); kit.tank(b, { x: 3, y: 9.6, z: -54, kind: 'steel', r: 0.8, h: 1.6 }); kit.dish(b, { x: -6, y: 9.9, z: -53, yaw: 10 }); storey(8.8, 18.6, -57, -48.4, 6.4, 9.0, 'rose', { s: 3, w: 2, tint: 'green' }); palm(b, 6.6, -53, 9.6);
    kit.cable(b, { from: [-9.9, 5.2, -45], to: [7.4, 5.4, -48], sag: 0.9, n: 2 }); kit.cable(b, { from: [-9.9, 3.6, -33], to: [8.6, 3.9, -31.1], sag: 0.9, bulbs: 14 });
  }
  /** iron balcony on a face, above every head */
  function balcony(w, c, y, L) { const p0 = w(c, y), p = b.at(p0.x, y, p0.z, p0.yaw), I = { tint: '#46514a', p: 0.5, thickness: 0.006 }; p.box('block', L, 0.14, 0.95, 0, -0.07, 0.46, { tint: '#a89777', b: 0.02 }); for (const s of [-1, 1]) { p.box('block', 0.2, 0.4, 0.6, s * (L / 2 - 0.3), -0.32, 0.28, { tint: '#a08e72', b: 0.03 }); p.box('metal', 0.03, 0.03, 0.9, s * (L / 2 - 0.04), 0.95, 0.46, I); } p.box('metal', L, 0.035, 0.035, 0, 0.95, 0.9, I); p.box('metal', L, 0.025, 0.025, 0, 0.1, 0.9, I); const n = Math.round(L / 0.13); for (let i = 0; i <= n; i++) p.box('metal', 0.013, 0.86, 0.013, (i / n - 0.5) * (L - 0.06), 0.52, 0.9, I); for (const s of [-1, 1]) for (let i = 1; i < 7; i++) p.box('metal', 0.013, 0.86, 0.013, s * (L / 2 - 0.04), 0.52, i * 0.13, I); }

  DROP.push([[25.5, -24.5], [16.1, -24.5], 0.8]);

  // ---------------------------------------------------------------- crates and cars of the plan
  const LOOK = { 'mid-box': { kind: 'frame', tint: '#8e744f', mark: 'fragile' }, 'mid-box-w': { kind: 'frame', tint: '#94795a', mark: 'kg' }, 'topmid-box': { kind: 'frame', tint: '#8e744f' }, 'south-box': { kind: 'ply', mark: 'nostop' }, 'south-truck': { tint: '#8d9a92' }, 'ct-box': { kind: 'frame', tint: '#8f9a7c' }, 'ct-car': { tint: '#8a5a44' } };
  for (const z of takes) for (const e of plan.ofZone(z).props) if (e.kind !== 'leaf') kit.prop(b, e, plan, LOOK[e.id] ?? {});
  for (const f of left.values()) { console.warn('[zone-mid] plain face', f.id); kit.face(b, f, { tint: 'sand' }); }
  for (const [p, q, w] of DROP) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), at = (u) => [p[0] + (q[0] - p[0]) * u / L, p[1] + (q[1] - p[1]) * u / L], from = at(0.05), to = at(L - 0.05); kit.drift(b, { from, to, w, off: 0.03, h: 0.05 + w * 0.05 }); }
  b.build();
}
/** Fewer triangles and draw calls: what hangs above the heads and what is thin loses its chamfers; meshes are cut into three stretches of the map instead of the kit's cells, with one thickness per material. */
function thrift(b, ground) {
  const push = b.push.bind(b), v = b.at().world(0, 0, 0), THIN = 0.07;
  b.push = (key, g, m, o) => {
    const P = g.attributes.position, N = g.attributes.normal; if (P.count === 24 && g.index?.count === 132 && N.array.every((n) => Math.abs(n) < 1e-3 || Math.abs(n) > 0.999)) {
      g.computeBoundingBox(); const { min, max } = g.boundingBox; v.set((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2).applyMatrix4(m); const thin = Math.min(max.x - min.x, max.y - min.y, max.z - min.z) < THIN;
      if (thin || v.y > ground(v.x, v.z) + 2.7) { for (let i = 0; i < 24; i++) P.setXYZ(i, P.getX(i) * 2 > min.x + max.x ? max.x : min.x, P.getY(i) * 2 > min.y + max.y ? max.y : min.y, P.getZ(i) * 2 > min.z + max.z ? max.z : min.z); g.setIndex([...g.index.array.slice(0, 36)]); } }
    push(key, g, m, o);
  };
  const build = b.build.bind(b), TH = { wall: Infinity, block: Infinity, metal: 0.003, glow: 0.004, print: 0.002 };
  b.build = () => {
    const all = [...b.map.values()]; b.map.clear();
    for (const e of all) for (const g of e.list) { const z = g.attributes.position.getZ(0), th = e.key === 'wood' ? (e.th > 0.1 ? 0.12 : 0.045) : e.key === 'cloth' ? (e.s === 'sandbag' ? Infinity : 0.002) : TH[e.key] ?? e.th, s = e.key === 'metal' ? 'metal' : e.key === 'cloth' && e.s !== 'sandbag' ? 'fabric' : e.s, id = `${e.key}|${s}|${th}|${z > 17 ? 's' : z > -26.75 ? 'm' : 'n'}`; (b.map.get(id) ?? b.map.set(id, { key: e.key, s, th, list: [] }).get(id)).list.push(g); }
    return build();
  };
}
