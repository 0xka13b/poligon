/**
 * East of the bazaar: garage yard, long gates, the long street with the pit, cross and site А.
 * Reachable walls stay within 3 cm of the plan: niches deeper than that, frames, boxes and pipes start above 2.4 m or sit in inner corners.
 */
import { litKit } from './zone-west-light.js';
import { panel, storey, clockTower, bay, balcony, farWindow, dentil, palm, bigA } from './zone-east-parts.js';

const OWN = ['outLong', 'longDoors', 'long', 'pit', 'siteA'];
export const takes = OWN;

export default function build(ctx, plan, kit) {
  let b = kit.batch('east'); const F = Object.fromEntries(plan.FACES.map((f) => [f.id, f])), on = kit.onFace, done = new Set(), at = (f, s, y) => { const q = kit.onFace(f, s, y, 0.45); return [q.x, q.y, q.z]; };
  const len = (f) => Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
  // boards and plates of nearly the same thickness share a mesh: a third fewer draw calls, no difference to a bullet
  const thrift = (b) => { const push = b.push; b.push = (key, g, m, o = {}) => push.call(b, key, g, m, { ...o, thickness: key === 'wood' ? (o.thickness > 0.15 ? 0.3 : 0.045) : key === 'metal' && o.surface !== 'rubber' ? 0.002 : o.thickness, surface: o.surface === 'plastic' ? undefined : o.surface }); return b; }, street = thrift(b), room = thrift(kit.batch('east-in'));
  // the store room is a compulsory way: its lamps really light it, by day too
  const STORE = [[...at(F['long-room:e3'], 0.6, 2.75), 6.5], [...at(F['long-room:n1'], 2.7, 2.65), 6.5]].map((l) => [...l, [1.75, 1.12, 0.6]]); room.kit = litKit(street.kit, ctx, STORE);

  // ---------------------------------------------------------------- helpers
  /** part of a face between s0 and s1 as a face of its own */
  const part = (f, s0, s1) => { const L = len(f), at = (s) => [f.a[0] + (f.b[0] - f.a[0]) * s / L, f.a[1] + (f.b[1] - f.a[1]) * s / L], y = (s) => f.y0[0] + (f.y0[1] - f.y0[0]) * s / L; return { ...f, a: at(s0), b: at(s1), y0: [y(s0), y(s1)], ends: [s0 < 0.01 && f.ends[0], s1 > L - 0.01 && f.ends[1]] }; };
  /** on an outer corner both walls would share two planes: each stops 3 mm short and keeps its worn edge */
  const outer = (f) => { const L = len(f), d = [(f.b[0] - f.a[0]) / L, (f.b[1] - f.a[1]) / L]; return [[f.a, -1], [f.b, 1]].map(([p, k], i) => !f.ends[i] && plan.floorAt(p[0] + d[0] * k * 0.25 - f.n[0] * 0.25, p[1] + d[1] * k * 0.25 - f.n[1] * 0.25) !== null); };
  const draw = (f, o) => { const c = outer(f), L = len(f), q = part(f, c[0] ? 0.003 : 0, c[1] ? L - 0.003 : L), foot = Math.min(...f.y0); q.ends = f.ends; const far = [], near = []; for (const w of o.openings ?? []) (w.window && !w.arch && w.sill + foot - (o.floor ?? foot) > 4.2 ? far : near).push(w.window?.shutters === 'closed' ? { ...w, window: { ...w.window, grille: false } } : w);
    // walls between the street and the sun need a second skin behind, or light creeps in under their foot
    kit.face(b, q, { back: f.thick >= 1 && (f.side === 'e' || f.side === 's'), square: f.ends.map((v, i) => !v && !c[i]), ...o, openings: near }); for (const w of far) farWindow(b, kit, on(f, w.at, foot + w.sill), { w: w.w, h: w.h, tint: w.window.tint, shutters: w.window.shutters }); };
  const wall = (f, o = {}) => { done.add(f.id); draw(f, { chip: 0.22, ...o }); return f; };
  /** ashlar below y, render above, a string course over the joint */
  const stack = (f, y, low, high) => { done.add(f.id); draw(f, { mat: 'block', ...low, y1: y }); draw({ ...f, y0: [y, y] }, { chip: 0.22, sink: 0, floor: Math.min(...f.y0), ...high }); kit.cornice(b, { from: f.a, to: f.b, t: 0, y: y - 0.06, h: 0.13, depth: 0.03, tint: low?.tint ?? 'stone' }); };
  const crown = (f, y = f.y1 - 0.34, kind = 'plain', o = {}) => (kind === 'dentil' ? dentil(b, kit, f.a, f.b, y) : kit.cornice(b, { from: f.a, to: f.b, t: 0, y, kind, ...o }));
  const drift = (id, w = 0.9, h = 0.07) => { const f = F[id]; kit.drift(b, { from: f.a, to: f.b, w, h }); };
  const win = (at, sill, tint, shutters = 'open', o = {}) => ({ at, w: 0.95, h: 1.3, sill, blind: 0.24, window: { tint, shutters, ...o.window }, ...o.hole });
  const gate = (at, w, h, tint, o = {}) => ({ at, w, h, blind: 0.1, door: { tint, paint: 0.8 }, ...o });
  const lintel = (f, s, w, y) => { const q = on(f, s, y); b.at(q.x, q.y, q.z, q.yaw).box('wood', w + 0.4, 0.16, 0.1, 0, 0.08, -0.025, { tint: '#6b543a', b: 0.012 }); };

  for (const z of OWN) for (const f of plan.ofZone(z).floors) kit.ground(z === 'longDoors' ? room : b, f, plan, FLOOR[f.id] ?? {});

  // ---------------------------------------------------------------- garage yard: ochre walls, a row of green garage doors with numbers
  { const w1 = wall(F['garage-yard:w1'], { tint: 'rose', openings: [win(3.2, 3.1, 'blue'), gate(6.6, 1.15, 2.2, 'blue'), win(8.6, 3.1, 'blue', 'one'), win(13, 3.1, 'blue', 'closed')] }); lintel(w1, 6.6, 1.15, 2.2); crown(w1);
    kit.ac(b, on(w1, 10.9, 3.5)); kit.lamp(b, on(w1, 6.6, 2.95)); kit.spout(b, on(w1, 15, 5.2)); kit.decal(b, 'crack0', { ...on(w1, 11.4, 1.9), w: 0.9 });
    const s2 = wall(F['garage-yard:s2'], { tint: 'ochre', openings: [gate(3.6, 2.7, 2.6, 'green'), win(7.4, 3.5, 'teal', 'closed'), win(10.6, 3.5, 'teal', 'open'), win(3.6, 4.1, 'teal', 'one')] }); wall(F['garage-yard:s1'], { tint: 'ochre' }); lintel(s2, 3.6, 2.7, 2.6); crown(s2);
    kit.decal(b, '4', { ...on(s2, 1.7, 2.2), w: 0.5 }); kit.decal(b, 'patch0', { ...on(s2, 9, 1.4), w: 1.7 });
    const e1 = wall(F['garage-yard:e1'], { tint: 'ochre', chip: 0.3, openings: [gate(2.7, 2.7, 2.6, 'green'), gate(6.7, 2.7, 2.6, 'green', { door: { tint: 'green', paint: 0.55 } }), win(2.7, 4.5, 'teal', 'closed'), win(6.7, 4.5, 'teal', 'open'), win(10.2, 4.5, 'teal', 'one')] });
    for (const [s, n] of [[2.7, '1'], [6.7, '2']]) { lintel(e1, s, 2.7, 2.6); kit.decal(b, n, { ...on(e1, s, 3.35), w: 0.55 }); kit.decal(b, 'oil', { ...flat(17.1, 16 + s), w: 1.8, flat: true }); }
    crown(e1, 3.85, 'plain', { h: 0.18, depth: 0.1 }); crown(e1); kit.ac(b, on(e1, 8.6, 4.8)); kit.lamp(b, on(e1, 4.7, 3.2));
    const e2 = wall(F['garage-yard:e2'], { tint: 'ochre', openings: [gate(4.6, 2.7, 2.6, 'green'), win(4.6, 4.5, 'teal', 'open'), win(7.8, 4.5, 'teal', 'closed')] }); lintel(e2, 4.6, 2.7, 2.6); kit.decal(b, '3', { ...on(e2, 4.6, 3.35), w: 0.55 }); crown(e2, 3.85, 'plain', { h: 0.18, depth: 0.1 }); crown(e2); kit.spout(b, on(e2, 1.2, 6.2));
    for (const id of ['n-garage-1:s1', 'n-garage-1:w1', 'n-garage-1:e1', 'n-garage-2:n1', 'n-garage-2:s1', 'n-garage-2:e1']) wall(F[id], { mat: 'brick', tint: 'clay' });
    const n1 = wall(F['garage-yard:n1'], { tint: 'cream', chip: 0.5, openings: [win(1.7, 3.4, 'blue', 'closed'), win(5.2, 3.4, 'blue', 'open')] }); crown(n1); kit.decal(b, 'market', { ...on(n1, 3.4, 2.75), w: 1.5, tint: '#7a4a34' }); kit.decal(b, 'arrow', { ...on(n1, 1.4, 2.75), w: 1, flip: true, a: 0.85 });
    const aw = wall(F['garage-arm:w1'], { tint: 'cream', openings: [win(3.4, 3.6, 'blue', 'ajar')] }); crown(aw); const an = wall({ ...F['garage-arm:n1'], ends: [true, false] }, { tint: 'cream', openings: [gate(2, 1.1, 2.15, 'blue'), win(4.9, 3.6, 'blue', 'closed')] }); lintel(an, 2, 1.1, 2.15); crown(an); kit.dish(b, on(an, 2.9, 5.2));
    wall(F['garage-arm:e3'], { mat: 'block', tint: 'stone' });
    for (const id of ['garage-yard:w1', 'garage-yard:s2', 'garage-yard:e2', 'garage-yard:n1', 'garage-arm:w1', 'garage-arm:n1']) drift(id); }

  // ---------------------------------------------------------------- the long gates: a sandstone gatehouse, blue leaves folded back, a dark store room between
  { const g1 = { from: [18.25, 9], to: [18.25, 14], y1: 7, t: 0.5, mat: 'block', openings: [{ at: 3.25, w: 2.5, h: 2.7, trim: { stones: 'block', tint: 'cream', both: false } }] }, g2 = { from: [24.25, 11], to: [24.25, 4.5], y1: 7, t: 0.5, mat: 'block', openings: [{ at: 4.75, w: 2.5, h: 2.7, trim: { stones: 'block', tint: 'cream', both: false } }] };
    for (const w of [g1, g2]) kit.wall(room, { ...w, sink: 0.08, square: [true, true] });
    for (const id of ['garage-arm:e1', 'garage-arm:e2', 'long-room:w2', 'long-room:w3', 'long-gate-1:n1', 'long-gate-1:s1', 'long-room:e1', 'long-room:e2', 'long-gate-2:n1', 'long-gate-2:s1', 'long-mouth:w2', 'long-mouth:w3']) done.add(id);
    kit.door(b, { x: 17.92, z: 12.25, yaw: -90, w: 2.5, h: 2.66, open: [176, 176], tint: 'blue', frame: false }); kit.door(b, { x: 24.58, z: 6.25, yaw: 90, w: 2.5, h: 2.66, open: [176, 176], tint: 'blue', frame: false });
    crown({ a: g1.from.map((v, i) => (i ? v : 18)), b: g1.to.map((v, i) => (i ? v : 18)), y1: 7 }, 6.5, 'dentil'); crown({ a: [24.5, 11], b: [24.5, 4.5], y1: 7 }, 6.5, 'dentil');
    kit.decal(b, 'store', { ...kit.onWall(g1, 3.25, 3.75, 1, 0.004), w: 1.9 }); kit.lamp(b, kit.onWall(g1, 1.2, 3.3)); kit.lamp(b, kit.onWall(g2, 2.6, 3.4));
    kit.decal(b, 'arrow', { ...on(F['garage-arm:e3'], 1.1, 2.2, 0.004), w: 1.2, flip: true }); bigA(b, on(F['garage-arm:e3'], 1.15, 3.15, 0.006), 0.95);
    b = room; for (const id of ['long-room:n1', 'long-room:s1', 'long-room:w1', 'long-room:e3']) wall(id === 'long-room:s1' || id === 'long-room:n1' ? { ...F[id], ends: [true, false] } : F[id], { tint: 'cream', dado: { h: 1.15, tint: 'teal' } });
    kit.roof(b, { x: [18.3, 24.2], z: [4.3, 14.2], y: 3.6, beams: 'x', edge: false });
    kit.lamp(b, { ...on(F['long-room:e3'], 0.6, 2.9), kind: 'box' }); kit.lamp(b, { ...on(F['long-room:n1'], 2.7, 2.8), kind: 'box' });
    kit.sacks(b, { x: 19.05, z: 5.4, yaw: 0, n: 5 }); kit.pot(b, { x: 20.1, z: 4.95, h: 0.62 }); kit.drift(b, { x: 18.9, z: 12.2, r: 1.5, h: 0.03 }); kit.drift(b, { x: 23.7, z: 6.2, r: 1.5, h: 0.03 }); b = street; }

  // ---------------------------------------------------------------- mouth of the long street: a teahouse
  { const T = { tint: 'white', dado: { h: 1.15, tint: 'teal' }, chip: 0.2 }, n1 = wall(F['long-mouth:n1'], { ...T, openings: [gate(5.3, 1.3, 2.3, 'teal'), win(2, 3.7, 'teal', 'open'), win(5.3, 3.9, 'teal', 'open')] }); lintel(n1, 5.3, 1.3, 2.3); crown(n1, undefined, 'round', { mat: 'plaster', tint: 'white' });
    kit.awning(b, { ...on(n1, 2.6, 3.3), w: 3.6, depth: 1.5, fall: 0.4, tint: 'red', poles: false }); kit.sign(b, { ...on(n1, 6.9, 3.0), name: 'tea', w: 1.1, bracket: true }); kit.stall(b, { x: 26.2, z: 0.5, yaw: 0, w: 1.9, d: 0.75, skirt: 'ochre' });
    wall(F['long-mouth:w1'], { ...T, openings: [win(2.3, 3.7, 'teal', 'closed')] }); const m1 = F['long-mouth:s1'], s1 = wall({ ...m1, ends: [m1.a, m1.b].map((p, i) => m1.ends[i] && p[0] > 25) }, /* its end would lie in the wall of the store room */ { tint: 'ochre', openings: [win(2, 3.4, 'green', 'closed'), win(5.2, 3.4, 'green', 'ajar')] }); crown(s1); kit.ac(b, on(s1, 3.6, 3.6));
    const w3 = wall(F['long:w3'], { tint: 'ochre' }); wall(F['long:s1'], { tint: 'ochre' }); crown(w3); kit.decal(b, 'poster1', { ...on(w3, 1.3, 1.7), w: 0.55 });
    const w2 = wall(F['long:w2'], { ...T, openings: [win(1.8, 3.7, 'teal', 'open'), win(4.2, 3.7, 'teal', 'one')] }); crown(w2, undefined, 'round', { mat: 'plaster', tint: 'white' }); kit.sign(b, { ...on(w2, 3, 2.85), name: 'tea', w: 1.7 }); drift('long-mouth:s1'); drift('long:w2'); drift('long-mouth:n1', 0.7); }

  // ---------------------------------------------------------------- the long street
  { for (const id of ['long-niche:n1', 'long-niche:s1', 'long-niche:w1']) wall(F[id], { mat: 'brick', tint: 'sand' }); bigA(b, on(F['long-niche:w1'], 2, 2.95, 0.006), 1.25); kit.decal(b, 'arrow', { ...on(F['long-niche:w1'], 2, 2.05), w: 1.2 });
    const w1 = wall(F['long:w1'], { tint: 'sand', openings: [win(1.8, 3.2, 'green', 'open'), gate(4.6, 1.2, 2.25, 'green'), win(7.2, 3.2, 'green', 'closed'), win(9.8, 3.2, 'green', 'open'), win(4.6, 5.1, 'green', 'one')] }); lintel(w1, 4.6, 1.2, 2.25); crown(w1, undefined, 'dentil'); const n1 = wall(F['long:n1'], { tint: 'sand', openings: [win(2, 3.4, 'green', 'open')] }); crown(n1, undefined, 'dentil');
    balcony(b, kit, on(w1, 9.8, 2.75), { w: 2.6, d: 0.85, tint: 'green' }); kit.carpet(b, { ...on(w1, 9.3, 3.72, 0.83), w: 0.9, drop: 0.85, back: 0.4, t: 0.09, n: 0 }); kit.lamp(b, on(w1, 3.3, 3)); kit.spout(b, on(w1, 6, 6.8));
    const E = F['long:e1'], a = wall(part(E, 0, 11), { tint: 'rose', y1: 9.35, openings: [gate(3, 1.2, 2.25, 'blue'), win(6.2, 3.3, 'blue', 'closed'), win(3, 3.4, 'blue', 'open'), win(9.2, 3.3, 'blue', 'open'), win(3, 6.2, 'blue', 'closed'), win(9.2, 6.2, 'blue', 'one')] });
    lintel(a, 3, 1.2, 2.25); bay(b, kit, on(a, 6.2, 5.3), { w: 2.3, h: 2.3, d: 0.75, tint: 'blue' }); crown(a, 8.95); crown(a, 4.95, 'plain', { h: 0.16, depth: 0.08 });
    // an old warehouse with walled-up arches in the middle of the street
    const arcs = [2.3, 6.5, 10.7].map((at) => ({ at, w: 2.7, h: 4.3, arch: 'pointed', blind: 0.03, trim: { stones: 'block', tint: 'stone', both: false } })), c = wall(part(E, 11, 24), { tint: 'cream', y1: 9, chip: 0.3, openings: [...arcs, ...[2.3, 6.5, 10.7].map((at) => ({ at, w: 1.1, h: 1.7, sill: 5.6, arch: 'pointed', blind: 0.28, window: { tint: 'woodDark', shutters: false, grille: 'lattice', arch: 'pointed' } }))] });
    crown(c, 8.5, 'dentil'); crown(c, 5.15, 'plain', { h: 0.18, depth: 0.1 }); kit.decal(b, 'store', { ...on(c, 6.5, 3.05, -0.024), w: 1.9 });
    const d = wall(part(E, 24, 36), { tint: 'ochre', y1: 9.2, openings: [win(2, 3.4, 'teal', 'open'), gate(5.8, 1.6, 2.35, 'teal'), win(9.8, 3.4, 'teal', 'closed'), win(2, 6.3, 'teal', 'one'), win(5.8, 6.3, 'teal', 'closed'), win(9.8, 6.3, 'teal', 'open')] }); lintel(d, 5.8, 1.6, 2.35); crown(d); balcony(b, kit, on(d, 5.8, 5.25), { w: 4, d: 0.9, tint: 'wood' }); kit.carpet(b, { ...on(d, 4.9, 6.22, 0.88), w: 1.1, drop: 1, back: 0.4, t: 0.09, n: 1 }); kit.carpet(b, { ...on(d, 6.6, 6.22, 0.88), w: 0.9, drop: 0.8, back: 0.4, t: 0.09, n: 2 });
    kit.awning(b, { ...on(d, 5.8, 3.2), w: 3, depth: 1.4, fall: 0.35, tint: 'ochre', poles: false }); kit.ac(b, on(d, 11, 5.4)); kit.ac(b, on(a, 1.3, 5.6)); kit.dish(b, on(a, 10.3, 5.6));
    drift('long:e1', 1.3, 0.09); drift('long:w1', 1); drift('long:n1');
    kit.cable(b, { from: [32, 6.4, -13], to: [46, 7.4, -9], sag: 0.8, n: 2 }); kit.cable(b, { from: [32, 6.2, -3], to: [46, 6.6, 1], sag: 0.9, bulbs: 16 }); kit.cable(b, { from: [32, 6, 12], to: [46, 7, 7], sag: 0.7, n: 2 }); kit.cable(b, { from: [36, 6.6, -24], to: [46, 7.4, -20], sag: 0.6 });
    kit.decal(b, 'crack1', { ...on(a, 8, 2), w: 1 }); kit.decal(b, 'pock1', { ...on(w1, 7.6, 1.7), w: 1.1 }); }

  // ---------------------------------------------------------------- the pit: dark ashlar, cool and low
  { const P = (id, high) => stack(F[id], 1.1, { tint: '#b5a68a' }, { tint: '#c2a680', ...high });
    P('pit-ramp:e1'); P('pit:e1', { openings: [win(3, 1.9, 'teal', 'closed')] }); P('pit:s1', { openings: [win(2.4, 1.9, 'teal', 'open'), win(6, 1.9, 'teal', 'closed'), win(9.6, 1.9, 'teal', 'one')] }); P('pit-ramp:w1', { openings: [win(3, 1.7, 'teal', 'open')] }); for (const id of ['pit:w1', 'pit:w2', 'pit-alcove:n1', 'pit-alcove:s1', 'pit-alcove:w1']) P(id);
    for (const id of ['pit:s1', 'pit:e1', 'pit-ramp:e1', 'pit-ramp:w1', 'pit:w1', 'pit:w2', 'pit-alcove:n1', 'pit-alcove:s1', 'pit-alcove:w1']) crown(F[id]); kit.sign(b, { ...on(F['pit:s1'], 6, 0.35), name: 'water', w: 1.6 }); kit.lamp(b, { ...on(F['pit:s1'], 9.6, 1.35), pool: 1.8 });
    kit.pipe(b, { x: 46, z: 25.93, yaw: -90, y0: -2, y1: 5.8 }); kit.rubble(b, { x: 45.1, z: 25.1, y: -2, r: 0.7, h: 0.2, n: 14, mat: 'block' }); kit.decal(b, 'drip0', { ...on(F['pit:e1'], 1.4, -0.2), w: 0.9, h: 2 }); drift('pit:s1', 1.1); drift('pit:e1', 0.9); drift('pit-alcove:w1', 0.7); }

  // ---------------------------------------------------------------- ramp and cross: the clock tower closes the street
  { const w2 = F['long-ramp:w2']; stack(w2, 3.4, { tint: 'stone' }, { tint: 'sand', openings: [win(2.4, 0.9, 'green', 'closed'), win(7.8, 0.9, 'green', 'open')] }); crown(w2, undefined, 'dentil'); bigA(b, on(w2, 5, 4.85, 0.006), 1.25); kit.decal(b, 'arrow', { ...on(w2, 5, 3.92, 0.006), w: 1.1 }); wall(F['long-ramp:w1'], { mat: 'block', back: false, y1: F['long-ramp:w1'].y1 - 0.012 });
    const R = { tint: 'rose' }; const e2 = F['long-ramp:e2'], e1 = F['long-ramp:e1'], x1 = F['cross:e1']; stack(e2, 3.4, { tint: 'stone' }, { ...R, openings: [win(2.6, 1, 'blue', 'closed'), win(6.6, 1, 'blue', 'open')] }); stack(e1, 3.4, { tint: 'stone' }, R); crown(e2); crown(e1); { const q = on(e2, 9.66, -0.2); for (let i = 0; i < 9; i++) b.at(q.x, -0.2 + i * 0.41, q.z, q.yaw).box('block', i % 2 ? 0.5 : 0.7, 0.4, 0.08, 0, 0.2, -0.012, { tint: ['#b9a88a', '#c2b192', '#ad9c7f'][i % 3], b: 0.012 }); }
    stack(x1, 3.7, { tint: 'stone' }, { ...R, openings: [win(2.4, 1.6, 'blue', 'open'), win(6.4, 1.6, 'blue', 'closed')] }); crown(x1); kit.awning(b, { ...on(x1, 4.4, 5.3), w: 3.4, depth: 1.6, fall: 0.4, tint: 'blue', poles: false });
    const n = wall(F['cross:n1'], { mat: 'block', tint: 'stone', openings: [{ at: 4.6, w: 3, h: 4.4, arch: 'pointed', blind: 0.1, trim: { stones: 'block', tint: 'cream', both: false } }] }); kit.door(b, { ...on(n, 4.6, 2.4, -0.03), w: 2.9, h: 2.6, tint: '#c9b994', paint: 0.8, solid: false }); { const q = on(n, 4.6, 5); b.at(q.x, q.y, q.z, q.yaw).box('block', 2.96, 0.2, 0.12, 0, 0.1, -0.04, { tint: '#c2b192', b: 0.015 }); } crown(n, 8.9, 'dentil'); kit.lamp(b, on(n, 2.1, 5.4)); kit.lamp(b, on(n, 6.45, 5.4));
    clockTower(b, kit, { x: 40.6, z: -45.4, y: 9.3 }); drift('cross:e1', 0.9); drift('cross:n1', 0.8); drift('long-ramp:e2', 0.8); }

  // ---------------------------------------------------------------- site А
  { const n = F['site-a:n1']; stack(n, 3.55, { tint: 'stone' }, { tint: 'cream', openings: [win(1.6, 3.2, 'teal', 'closed'), win(8.9, 3.2, 'teal', 'open')] }); crown(n, undefined, 'dentil'); bigA(b, on(n, 5.2, 4.95, 0.006), 2.4); panel(b, on(n, 5.2, 4.95, 0.006), 2.4);
    kit.lamp(b, on(n, 2.7, 5)); kit.lamp(b, on(n, 7.7, 5)); for (const id of ['goose:w1', 'goose:n1', 'goose:e1', 'goose:s1', 'site-a:e1']) stack(F[id], 3.55, { tint: 'stone' }, { tint: id === 'site-a:e1' ? 'cream' : '#8b9c98' });
    const s = wall(F['site-a:s1'], { tint: 'sand', openings: [gate(3.4, 1.2, 2.25, 'teal'), win(6.4, 2.7, 'teal', 'closed'), win(9, 2.7, 'teal', 'open')] }); lintel(s, 3.4, 1.2, 4.65); crown(s, undefined, 'dentil'); kit.awning(b, { ...on(s, 7.6, 5.0), w: 4, depth: 1.6, fall: 0.35, tint: 'red', poles: false }); kit.ac(b, on(s, 1.4, 5.8));
    done.add('site-a:w1'); done.add('site-a:w2'); kit.wall(b, { from: [21.37, -32], to: [21.37, -40.5], y0: 2.4, y1: 3.24, t: 0.26, mat: 'block', tint: 'stone', back: false, top: 'flat', square: [true, true], sink: 0.2 });
    for (let i = 0; i < 11; i++) { const L = 8.5 / 11; b.at(21.25, 3.26, -32 - (i + 0.5) * L, 90).box('block', L - 0.008, 0.08, 0.55, 0, -0.002, 0, { tint: ['#b9a88a', '#c2b192', '#ad9c7f'][i % 3], b: 0.018 }); }
    kit.pallet(b, { x: 31.6, y: 2.4, z: -41.6, yaw: 14, solid: true }); kit.cable(b, { from: [27, 7.2, -32], to: [30, 8.6, -46], sag: 0.8, n: 2 }); kit.cable(b, { from: [36, 7, -33], to: [40, 9, -42], sag: 0.5, bulbs: 10 });
    bigA(b, { x: 25, y: 2.414, z: -36.6, yaw: 0 }, 2.6, { flat: true, a: 0.8 }); drift('site-a:n1', 0.8); drift('goose:n1', 0.9); drift('site-a:s1', 0.7); drift('site-a:w2', 0.6, 0.05); }

  // ---------------------------------------------------------------- what the plan stands on the ground
  for (const z of OWN) for (const e of plan.ofZone(z).props) kit.prop(z === 'longDoors' ? room : b, e, plan, PROP[e.id] ?? {});

  // ---------------------------------------------------------------- roofs, upper storeys, crowns of palms over the walls
  const U = (o) => storey(b, kit, o);
  U({ x: [19.4, 23.4], z: [17, 26], y: 7, h: 3, tint: 'rose', face: 'w', win: [2.2, 6.4], shutter: 'blue' }); U({ x: [6, 15], z: [41.4, 45], y: 7, h: 2.8, tint: 'cream', face: 'n', win: [2.5, 6.2], shutter: 'teal' });
  U({ x: [25, 30.6], z: [-19, -12], y: 7.5, h: 3, tint: 'clay', face: 'e', win: [2, 5], shutter: 'green' }); U({ x: [47.2, 51], z: [-20, -11.5], y: 9.3, h: 3, tint: 'cream', face: 'w', win: [2.2, 6], shutter: 'blue' }); U({ x: [46.5, 51], z: [4, 14], y: 9.2, h: 2.8, tint: 'rose', face: 'w', win: [2, 5.6], shutter: 'teal' });
  U({ x: [36, 44], z: [27.4, 31], y: 6.5, h: 3.4, tint: 'ochre', face: 'n', win: [2, 6], shutter: 'teal' }); U({ x: [22, 30.4], z: [-51, -47.4], y: 9.5, h: 2.8, tint: 'rose', face: 's', win: [2, 6.2], shutter: 'teal' }); U({ x: [27, 34.4], z: [-30.8, -26], y: 7.5, h: 2.9, tint: 'cream', face: 'n', win: [2, 5.4], shutter: 'teal' });
  kit.tank(b, { x: 18.8, z: 33, y: 7, kind: 'steel', r: 0.7, h: 1.5 }); kit.tank(b, { x: 46.7, z: -3, y: 9, kind: 'plastic' }); kit.tank(b, { x: 31.4, z: -21, y: 7.5, kind: 'plastic' }); kit.tank(b, { x: 45, z: 27, y: 6.5, kind: 'steel' }); kit.tank(b, { x: 25, z: -46.7, y: 9.5, kind: 'plastic' });
  for (const [x, z, h] of [[21.5, 29.5, 10.4], [28, 14, 10.5], [49.5, -5.5, 12.4], [49, 16, 12], [29, -3.2, 10.6], [48.5, -31, 12.6]]) palm(b, x, z, h);

  for (const z of OWN) for (const f of plan.ofZone(z).faces) if (!done.has(f.id)) { console.warn('[bazaar] east: face left plain', f.id); wall(f, { tint: 'sand' }); }
  b.build(); room.build();
}

const flat = (x, z) => ({ x, z, y: 0 });
const FLOOR = {
  'garage-yard': { sand: 0.3 }, 'garage-arm': { sand: 0.15 }, 'long-room': { sand: 0.05 }, 'long-gate-1': { sand: 0.3 }, 'long-gate-2': { sand: 0.3 }, long: { sand: 0.22 }, 'long-mouth': { sand: 0.2 }, pit: { sand: 0.5 }, 'pit-ramp': { sand: 0.4 }, 'pit-alcove': { sand: 0.5 },
  'long-ramp': { sand: -0.05, tint: [1.05, 0.98, 0.9] }, cross: { sand: 0, tint: [1.08, 1, 0.9] }, 'site-a': { sand: -0.08, tint: [1.12, 1.02, 0.9] }, goose: { sand: 0.1, tint: [1.12, 1.02, 0.9] },
};
const PROP = {
  'yard-e-car': { tint: '#6f8288', rust: 0.6 }, 'yard-e-block': { tint: 'stone' }, 'yard-e-box': { kind: 'frame', mark: 'kg' }, 'yard-e-box2': { kind: 'slat', mark: null },
  'long-screen': { mat: 'plaster', tint: 'cream' }, 'long-room-box': { kind: 'slat' }, 'long-container': { tint: '#5f7a80', rust: 0.55 }, 'long-box': { kind: 'frame', mark: 'fragile' }, 'long-box2': { kind: 'ply', mark: 'kg' }, 'long-car': { tint: '#a08f70', rust: 0.7 }, 'pit-block': { tint: 'stone' },
  'a-box-1': { kind: 'frame', mark: 'fragile' }, 'a-box-2': { kind: 'ply', mark: 'kg' }, 'a-box-3': { kind: 'frame', mark: null }, 'a-box-4': { kind: 'slat', mark: null }, 'cross-car': { tint: '#7d4a3c', rust: 0.6 }, 'a-block': { tint: 'stone' },
};
