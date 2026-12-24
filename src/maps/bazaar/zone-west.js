/**
 * The dyers' quarter: the yard before the tunnels, the storehouse passages, the cellar way to the middle and the drying yard of site Б.
 * Names of places by eye: yard = ochre with green doors, upper = cream with an indigo band, lower = red-brown stone, site = pale stone under lines of dyed cloth.
 */
import { surf } from '../../world/struct-kit.js';
import { panel } from './zone-east-parts.js';
import { litKit, createShafts, lean } from './zone-west-light.js';
export const takes = ['outTunnels', 'upper', 'lower', 'siteB', 'bDoors'];
const WARM = [1.55, 1.0, 0.54], DAY = [0.36, 0.35, 0.33], CRATE = '#8a6f50', INDIGO = '#4a5a68', MADDER = '#8c4a3a', SAFFRON = '#b98a3e';
// wall lamps: [x, y, z, yaw]; yaw = the way the lamp faces
const LAMPS = [[-34, 3.0, -4.6, -90], [-39.6, 3.0, -12, 0], [-41, 2.55, -14.2, -90], [-37.5, 2.45, -22.2, -90], [-32.6, 2.2, -11.5, 0], [-27.6, 0.35, -8, 180], [-20.2, 0.1, -11.5, 0], [-14.2, 0.35, -8, 180]];
// iron grates in the ceilings: [x, y, z, half size x, half size z, floor]
const GRATES = [[-43.4, 3.4, -17.6, 0.7, 0.7, 0.18], [-38.6, 3.8, -8.2, 0.8, 0.8, 0.6], [-23.6, 0.9, -9.75, 0.75, 0.6, -2.4]];
// barred openings high in the west wall of the storehouse: z
const HIGH = [1.6, -2.6, -6.8];

export default function build(ctx, plan, kit) {
  const b = kit.batch('west'), t = kit.batch('west-in'), K = b.kit, shafts = createShafts(K);
  const out = (l, k) => { const a = l[3] * Math.PI / 180; return [l[0] + Math.sin(a) * k, l[1] - 0.05, l[2] + Math.cos(a) * k]; };
  lean(b, plan.groundHeight, (z) => (z > 0 ? 'yard' : 'site')); lean(t, plan.groundHeight, () => 'in');
  t.kit = litKit(K, ctx, [...LAMPS.map((l) => [...out(l, 0.45), 6.6, WARM]), ...GRATES.map((g) => [g[0], g[1] - 1.6, g[2], 6.5, DAY, true]), ...HIGH.map((z) => [-41.6, 2.6, z, 6, DAY, true]), [-38.5, 1.7, 7.4, 6, DAY, true], [-40, 1.5, -27.4, 6, DAY, true], [-11, 0, -9.75, 5, DAY, true]]);
  const faces = new Map(plan.FACES.map((f) => [f.id, f])), F = (id) => faces.get(id);
  /** one wall over several faces of the plan: the room is on the right hand from -> to, `ends` = the wall turns into the room there */
  const run = (q, from, to, y1, o = {}, ends = [true, true]) => { const T = o.t ?? 0.5, L = Math.hypot(to[0] - from[0], to[1] - from[1]), dx = (to[0] - from[0]) / L, dz = (to[1] - from[1]) / L, e = ends.map((v) => (v ? T : 0)), k = T / 2, nx = -dz, nz = dx;
    const w = { from: [from[0] - dx * e[0] - nx * k, from[1] - dz * e[0] - nz * k], to: [to[0] + dx * e[1] - nx * k, to[1] + dz * e[1] - nz * k], y0: 0, y1, t: T, back: false, square: ends.map((v) => !v), ...o, openings: (o.openings ?? []).map((v) => ({ ...v, at: v.at + e[0] })) }; kit.wall(q, w);
    return { a: from, b: to, n: [nx, nz], y0: [w.y0, w.y0], y1, L }; };
  const on = kit.onFace, win = (at, sill, o = {}) => ({ at, w: 0.95, h: 1.35, sill, blind: 0.26, window: { tint: 'green', shutters: 'ajar', stain: false, ...(o.window?.shutters === 'closed' ? { grille: false } : {}), ...o.window }, ...o.hole });
  const shut = (at, w, h, tint, o = {}) => ({ at, w, h, blind: 0.1, door: { tint, paint: 0.7 }, trim: { stones: 'wood', both: false }, ...o });

  // -------------------------------------------------------------- floors, props
  for (const f of plan.FLOORS) { if (f.zone === 'outTunnels') kit.ground(b, f, plan, { sand: f.id === 'tunnel-yard' ? 0.3 : 0.12 }); if (f.zone === 'siteB') kit.ground(b, f, plan, { sand: f.surface === 'sand' ? 0.16 : -0.3 }); if (f.zone === 'upper' || f.zone === 'lower') kit.ground(t, f, plan, { sand: -0.25 }); if (f.zone === 'bDoors' && f.id !== 'b-window') kit.ground(b, f, plan, { sand: -0.12 }); }
  const looks = { 'yard-w-car': { tint: 'teal', rust: 0.5 }, 'b-car': { tint: 'ochre', rust: 0.55 }, 'yard-w-wall': { tint: 'stone' }, 'b-box-1': { mark: 'fragile' }, 'b-box-2': { kind: 'ply', tint: '#6d7468' }, 'b-box-5': { kind: 'ply', tint: '#75563f' }, 'b-box-4': { kind: 'slat' }, 'b-box-6': { mark: 'kg' }, 'hall-box': { kind: 'slat' } };
  for (const p of plan.PROPS) { const o = { ...(p.kind === 'crate' ? { tint: CRATE } : {}), ...looks[p.id] }; if (['outTunnels', 'siteB'].includes(p.zone)) kit.prop(b, p, plan, o); if (p.zone === 'upper' || p.zone === 'lower') kit.prop(t, p, plan, o); }
  kit.prop(b, plan.PROPS.find((p) => p.id === 'b-leaf-s'), plan, { tint: INDIGO, side: 1 }); kit.prop(b, plan.PROPS.find((p) => p.id === 'b-leaf-n'), plan, { tint: INDIGO, side: -1 });
  for (const f of plan.FACES) if ((f.zone === 'siteB' || f.zone === 'bDoors') && f.kind === 'edge') kit.face(b, f, { mat: 'block', y1: f.y1 - 0.012, tint: 'stoneDark' });
  // a pale worn kerb: the edge of the platform has to be seen from on top of it
  for (const f of plan.FACES) if (f.zone === 'siteB' && f.kind === 'edge' && f.y1 > 0.5) { const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), n = Math.max(1, Math.round(L / 0.9)), q = kit.onFace(f, L / 2, f.y1); for (let i = 0; i < n; i++) b.at(q.x, q.y, q.z, q.yaw).box('block', L / n - 0.012, 0.1, 0.36, (i + 0.5) * L / n - L / 2, -0.03, -0.165, { tint: ['#d2c4a6', '#c7b897', '#d9ccb0'][i % 3], b: 0.018 }); }
  /** an open end stops a hair before the plane of the street wall */
  const back = (f, keep = false) => { const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), e = 0.006 / L, at = (k) => [f.a[0] + (f.b[0] - f.a[0]) * k, f.a[1] + (f.b[1] - f.a[1]) * k]; return { ...f, ends: keep ? plan.FACES.find((q) => q.id === f.id).ends : f.ends, a: at(f.ends[0] ? 0 : e), b: at(f.ends[1] ? 1 : 1 - e) }; };
  /** a niche of the plan: low walls, a ceiling over it (nobody reaches it, but a bullet and the eye do) */
  const niche = (floor, h, x, z, tint) => { for (const f of plan.FACES) if (f.floor === floor) kit.face(b, back(f), { y1: h + 0.25, tint, mat: 'brick' }); kit.roof(b, { x, z, y: h, t: 0.25, beams: false, edge: false }); b.at((x[0] + x[1]) / 2, h, (z[0] + z[1]) / 2).collide(x[1] - x[0], 1, z[1] - z[0], 0, 0.5, 0); };
  const gap = (at, w, h, tint = 'stone') => ({ at, w: w + 0.02, h: h - 0.015, trim: { stones: 'block', both: false, tint } });

  // -------------------------------------------------------------- the yard
  const yw = run(b, [-44, 40], [-44, 8], 8, { tint: 'ochre', chip: 0.42, dado: { h: 1.0, tint: 'clay' }, openings: [gap(4.75, 2.5, 2.7), gap(14.75, 2.5, 2.7), win(8.2, 4.6, { window: { shutters: 'open' } }), win(11, 4.6, { window: { shutters: 'closed' } }), win(18.6, 4.6), shut(20.6, 1.15, 2.2, 'green'), win(27.2, 4.4, { window: { grille: 'lattice', shutters: false } })] });
  niche('n-yard-w1', 2.7, [-46, -44], [34, 36.5], 'clay'); niche('n-yard-w2', 2.7, [-46, -44], [24, 26.5], 'clay');
  const yn = run(b, [-44, 8], [-33, 8], 6, { tint: 'cream', chip: 0.3, dado: { h: 1.1, tint: INDIGO }, openings: [{ at: 5.5, w: 4.02, h: 3.262 }, { at: 5.5, w: 2.6, h: 1.62, sill: 3.95, arch: 'pointed', blind: 0.14 }, win(1.6, 3.5, { window: { grille: 'lattice', shutters: false } }), win(9.6, 3.5, { window: { grille: 'lattice', shutters: false } })] });
  const ye = run(b, [-33, 8], [-33, 20], 6.5, { tint: 'sand', chip: 0.5, openings: [win(3, 3.9, { window: { shutters: 'closed' } }), win(8.6, 3.9), shut(6, 1.1, 2.15, 'teal')] }, [true, false]);
  const yk = run(b, [-33, 20], [-26, 20], 6.5, { tint: 'sand', chip: 0.4, openings: [win(2, 3.9), win(4.8, 3.9, { window: { shutters: 'open' } })] }, [false, true]);
  const yf = run(b, [-26, 20], [-26, 33.994], 6.5, { tint: 'rose', chip: 0.36, dado: { h: 1.0, tint: 'clay' }, openings: [win(2.6, 3.8, { window: { shutters: 'open' } }), win(6, 3.8), win(9.6, 3.8, { window: { shutters: 'closed' } }), shut(5.2, 1.2, 2.25, 'green'), { at: 11.4, w: 2.2, h: 2.3, blind: 0.1, door: { tint: 'rust', paint: 0.6, leaves: 2 }, trim: { stones: 'wood', both: false } }] }, [true, false]);
  const ys = run(b, [-26.006, 40], [-44, 40], 7, { tint: 'sand', chip: 0.45, openings: [win(2.6, 4.2), win(6.2, 4.2, { window: { shutters: 'open' } }), win(12, 4.2, { window: { shutters: 'closed' } }), shut(8.9, 1.3, 2.3, 'green', { arch: 'round', trim: { stones: 'block', both: false } })] }, [false, true]);
  for (const [w, y, kind] of [[yw, 7.6, 'plain'], [yn, 5.62, 'dentil'], [ye, 6.12, 'plain'], [yk, 6.12, 'plain'], [yf, 6.12, 'plain'], [ys, 6.6, 'plain']]) kit.cornice(b, { from: w.a, to: w.b, t: 0, y, kind });
  kit.cornice(b, { from: yf.a, to: yf.b, t: 0, y: 3.35, h: 0.16, depth: 0.08 }); kit.cornice(b, { from: yw.a, to: yw.b, t: 0, y: 3.95, h: 0.18, depth: 0.09 });
  // portal: stone jambs, a warm lamp either side and a letter that tells the way
  kit.doorway(b, { x: -38.5, y: 0, z: 7.75, yaw: 0, w: 4.02, h: 3.262, t: 0.5, both: false });
  for (const s of [2.65, 8.35]) kit.lamp(b, on(yn, s, 3.05));
  kit.sign(b, { ...on(yn, 9.75, 2.35, 0.012), name: 'Б', w: 0.85 }); kit.sign(b, { ...on(yn, 1.5, 2.35, 0.012), name: 'store', w: 1.6 });
  kit.awning(b, { ...on(yf, 11.4, 3.15), w: 3, depth: 1.5, tint: MADDER, poles: false }); kit.awning(b, { ...on(yw, 20.6, 3.1), w: 2.6, depth: 1.3, tint: INDIGO, poles: false }); kit.awning(b, { ...on(ys, 8.9, 3.3), w: 3, depth: 1.5, tint: SAFFRON, poles: false });
  for (const [w, s, y, n] of [[yf, 2.6, 3.86, 1], [yw, 8.2, 4.66, 0], [ys, 6.2, 4.26, 1]]) kit.carpet(b, { ...on(w, s, y, 0.03), w: 1.0, drop: 1.25, back: 0.05, t: 0.16, n });
  kit.ac(b, on(yw, 23.6, 5.0)); kit.dish(b, on(ye, 10.6, 5.4)); kit.spout(b, on(ys, 4.4, 6.4)); kit.spout(b, on(yw, 16.6, 7.3)); kit.sign(b, { ...on(yf, 5.2, 2.85), name: 'tea', w: 1.1 });
  kit.lamp(b, on(yf, 3.7, 3.1)); kit.lamp(b, on(yw, 17.6, 3.2)); kit.lamp(b, on(ys, 10.9, 3.1));
  kit.palm(b, { x: -26.75, z: 20.8, h: 7.2, lean: 4, yaw: 150 });
  kit.sacks(b, { x: -43.55, z: 9.0, yaw: 0, n: 5 }); kit.pot(b, { x: -33.45, z: 8.5, h: 0.75, tint: '#8d5f45' }); kit.pot(b, { x: -34.1, z: 8.45, h: 0.52, kind: 'tall' });
  kit.cable(b, { from: [-43.9, 5.7, 21], to: [-26.1, 5.4, 23.5], sag: 0.9, n: 2 }); kit.cable(b, { from: [-43.9, 6.2, 31], to: [-26.1, 5.6, 29], sag: 0.8, bulbs: 12 }); kit.cable(b, { from: [-43.9, 5.2, 13.5], to: [-33.1, 5.2, 12], sag: 0.4, n: 2 });
  for (const w of [yw, yn, ye, yk, yf, ys]) sandFoot(w);

  // -------------------------------------------------------------- storehouse passages: cream over an indigo band, oak-dark poles
  /** where cellar and storehouse walls meet, each end hides 12 mm behind the other's face */
  const NUDGE = { 'lower-stairs:n1': { a: [-33.988, -11.5] }, 'lower-stairs:s1': { b: [-33.988, -8] }, 'upper-room:e1': { b: [-34, -11.512] }, 'upper-room:e2': { a: [-34, -7.988] } }, nudge = (f) => (NUDGE[f.id] ? { ...f, ...NUDGE[f.id] } : f);
  const upper = { tint: 'cream', chip: 0.26, dado: { h: 1.15, tint: INDIGO } }, holesOf = { 'upper-room:w1': HIGH.map((z) => ({ at: 4 - z, w: 1.1, h: 0.75, sill: 2.2, blind: 0.3 })), 'upper-room:e2': [shut(6.4, 1.1, 2.1, 'green')], 'upper-hall:w2': [{ at: 2, w: 1.5, h: 1.7, sill: 0.75, blind: 0.028, arch: 'round' }] };
  for (const f of plan.FACES) { if (f.zone === 'upper') { if (f.kind === 'edge') continue; const mouth = (p) => p[1] === 8 || p[1] === -28; kit.face(t, mouth(f.a) || mouth(f.b) ? back({ ...f, ends: [!mouth(f.a), !mouth(f.b)] }, true) : nudge(f), { ...upper, y1: f.roof + 0.3, openings: holesOf[f.id] ?? [] }); kit.cornice(t, { from: f.a, to: f.b, t: 0, y: f.roof - 0.3, h: 0.14, depth: 0.05, mat: 'plaster', tint: 'cream' }); }
    if (f.zone === 'lower' && f.kind !== 'edge') { kit.face(t, nudge(f), { mat: 'block', tint: '#a08a70', y1: f.roof + 0.3 }); if (f.floor !== 'lower-stairs') kit.cornice(t, { from: f.a, to: f.b, t: 0, y: f.roof - 0.26, h: 0.26, depth: 0.16, kind: 'round', tint: '#94806a' }); } }
  const beams = { 'r-room': 'x', 'r-porch': 'x', 'r-hall': 'z', 'r-bend': 'x' };
  for (const r of plan.ROOFS) if (r.zone === 'upper' || r.zone === 'lower') {
    const free = (x, z) => plan.floorAt(x, z) === null, mx = (r.x[0] + r.x[1]) / 2, mz = (r.z[0] + r.z[1]) / 2, e = 0.2; // goes into the walls, or their bevels let the sky in
    kit.roof(t, { x: [r.x[0] - (free(r.x[0] - 0.1, mz) ? e : 0), r.x[1] + (free(r.x[1] + 0.1, mz) ? e : 0)], z: [r.z[0] - (free(mx, r.z[0] - 0.1) ? e : r.id === 'r-exit' ? -0.3 : 0), r.z[1] + (free(mx, r.z[1] + 0.1) ? e : r.id === 'r-porch' ? -0.3 : 0)], y: r.y, t: r.top - r.y, beams: beams[r.id] ?? false, step: 0.8, tint: r.zone === 'lower' ? '#8c7862' : 'cream', edge: false }); }
  for (const l of LAMPS) kit.lamp(t, { x: l[0], y: l[1], z: l[2], yaw: l[3], kind: 'box', pool: l[2] === -22.2 ? 1.7 : 2.6 });
  for (const [x, y, z, w, d, foot] of GRATES) { const p = t.at(x, y, z), I = { tint: '#3d3831', p: 0.6, thickness: 0.012 }, h = -0.17;
    for (const s of [-1, 1]) { p.box('wood', w * 2 + 0.24, 0.2, 0.12, 0, h + 0.09, s * (d + 0.06), { tint: '#4a3828', b: 0.01 }); p.box('wood', 0.12, 0.2, d * 2, s * (w + 0.06), h + 0.09, 0, { tint: '#4a3828', b: 0.01 }); }
    for (let i = 1; i < 6; i++) p.box('metal', 0.022, 0.022, d * 2, (i / 6 - 0.5) * 2 * w, h + 0.02, 0, I); p.box('metal', w * 2, 0.016, 0.04, 0, h + 0.035, 0, I);
    const q = y - 0.1; shafts.quad([[x - w, q, z - d], [x + w, q, z - d], [x + w, q, z + d], [x - w, q, z + d]], 0, 0.55); shafts.shaft([x, y + h, z], [w, 0, 0], [0, 0, d], [0.12, -1, 0.08], foot, { a: 0.022, bars: 6, patch: 0.3 }); }
  for (const z of HIGH) { const p = t.at(-43, 2.8, z, 90), I = { tint: '#3d3831', p: 0.6, thickness: 0.012 }; for (let i = 1; i < 7; i++) p.box('metal', 0.02, 0.75, 0.02, (i / 7 - 0.5) * 1.1, 0.375, -0.06, I); p.box('metal', 1.1, 0.03, 0.01, 0, 0.375, -0.05, I); p.box('block', 1.3, 0.08, 0.2, 0, -0.04, -0.02, { tint: '#b9a88a', b: 0.012 });
    shafts.quad([[-43.27, 2.82, z + 0.54], [-43.27, 2.82, z - 0.54], [-43.27, 3.54, z - 0.54], [-43.27, 3.54, z + 0.54]], 0, 0.6); shafts.shaft([-42.98, 3.18, z], [0, 0, 0.52], [0, 0.34, 0], [0.86, -1, -0.12], 0.6, { a: 0.026, bars: 7, patch: 0.34 }); }
  kit.sign(t, { ...on(F('upper-bend:e1'), 3.4, 1.95, 0.012), name: 'arrow', w: 0.8 }); kit.sign(t, { ...on(F('upper-hall:s1'), 1.7, 2.1, 0.012), name: 'Б', w: 0.8 });
  t.at(-38.5, 0.44, 3.98).box('block', 4, 0.28, 0.3, 0, 0, 0, { tint: '#b9a88a' }); // closes the joint behind the top step
  for (const [x, y, z, w, yaw] of [[-30.5, 1.4, -9.75, 3.5, -90], [-34, 3.0, -9.75, 3.5, -90], [-42, 3.4, -12, 2, 0], [-40, 2.8, -24.5, 4, 0]]) t.at(x, y - 0.012, z, yaw).box('wood', w, 0.22, 0.1, 0, 0.11, -0.02, { tint: '#5a4632', b: 0.012 }); // a beam under every step of the ceiling
  kit.cable(t, { from: [-34.05, 3.45, 3.6], to: [-34.05, 3.45, -7.7], sag: 0.05, n: 2 }); kit.cable(t, { from: [-26.8, 0.5, -11.42], to: [-10.8, 0.5, -11.42], sag: 0.03, n: 2 });
  for (const [id, s, y, n, w] of [['upper-room:e2', 3.2, 2.1, 'crack0', 1.1], ['upper-room:n1', 1.2, 2.3, 'drip0', 0.7], ['upper-bend:w1', 5, 1.8, 'crack1', 1.2], ['upper-hall:e2', 1, 1.5, 'poster1', 0.6], ['upper-room:w1', 12.6, 1.9, 'poster0', 0.6], ['lower-tunnel:n2', 3, -0.9, 'drip1', 0.7], ['lower-tunnel:s1', 5, -0.7, 'soot', 0.9]]) kit.decal(t, n, { ...on(F(id), s, y, 0.008), w });
  kit.sacks(t, { x: -42.55, z: -11.3, y: 0.6, yaw: 0, n: 4 }); kit.pot(t, { x: -34.5, z: 3.45, y: 0.6, h: 0.7, tint: '#8d5f45' });

  // -------------------------------------------------------------- site Б
  const STONE = { mat: 'block', tint: 'stone' };
  const bn = run(b, [-46, -54], [-30, -54], 9, { tint: 'cream', chip: 0.36, dado: { h: 1.75, tint: 'clay' }, openings: [win(2.2, 5.2, { window: { tint: 'blue' } }), win(6.1, 6.2, { window: { tint: 'blue', shutters: 'open' } }), win(11.6, 6.2, { window: { tint: 'blue', shutters: 'closed' } }), win(14.3, 5.2, { window: { tint: 'blue' } })] }, [true, false]);
  const bm = run(b, [-30, -54], [-24, -54], 7.5, { tint: 'rose', chip: 0.42, openings: [win(3.4, 4.3, { window: { tint: 'blue', shutters: 'open' } })] }, [false, true]);
  const bw = run(b, [-46, -28], [-46, -54], 7.5, { ...STONE, openings: [gap(3.75, 2.5, 2.7), win(7, 4.5, { window: { tint: 'blue', shutters: 'open' } }), win(10.6, 4.5, { window: { tint: 'blue' } }), win(14.2, 4.5, { window: { tint: 'blue', shutters: 'closed' } }), shut(16.6, 1.15, 2.75, 'blue'), win(20.4, 4.5, { window: { tint: 'blue' } })] });
  const bs = run(b, [-24, -28], [-46, -28], 7.5, { tint: 'ochre', chip: 0.4, openings: [{ at: 16, w: 4.02, h: 2.78 }, win(3, 4.2, { window: { tint: 'blue' } }), win(7.2, 4.2, { window: { tint: 'blue', shutters: 'open' } }), win(11, 4.2, { window: { tint: 'blue', shutters: 'closed' } }), shut(9.2, 1.2, 2.2, 'blue')] });
  const be = run(b, [-24, -54], [-24, -47], 7, { ...STONE, openings: [gap(2.25, 2.5, 2.7), ] }, [true, false]);
  const bf = run(b, [-24, -37], [-24, -28], 6.5, { ...STONE, openings: [win(2.4, 3.9, { window: { tint: 'blue', shutters: 'open' } }), win(6.2, 3.9, { window: { tint: 'blue' } })] }, [false, true]);
  // the wall both sides share: gate and window go right through
  kit.wall(b, { from: [-23.75, -47], to: [-23.75, -37], y0: 0, y1: 7, t: 0.524, ...STONE, square: [true, true], openings: [{ at: 2.5, w: 2.01, h: 1.7, sill: 1.2 }, { at: 7, w: 3.01, h: 2.8, trim: { stones: 'block', tint: 'stone' } }] });
  const bd = { a: [-24, -47], b: [-24, -37], n: [-1, 0] };
  // the way up from the north yard to the gate: pale lime over a madder band
  const GATE = { tint: 'white', chip: 0.42, dado: { h: 1.05, tint: '#8a5a48' } };
  const gs = run(b, [-10.012, -37], [-23.5, -37], 6.5, { ...GATE, y0: -3.2, dado: null, openings: [win(3.4, 6.6, { window: { tint: 'blue', shutters: 'open' } }), win(7.4, 6.6, { window: { tint: 'blue', shutters: 'closed' } }), win(11.4, 6.6, { window: { tint: 'blue' } })] }, [false, false]);
  const gn = run(b, [-20.5, -43], [-10.012, -43], 6, { ...GATE, y0: -3.2, dado: null, openings: [win(3.2, 6.3, { window: { tint: 'blue', shutters: 'closed' } }), win(7.6, 6.3, { window: { tint: 'blue' } })] }, [false, false]);
  const gl = run(b, [-23.5, -47], [-20.5, -47], 6, { ...GATE, openings: [] }, [false, true]), ge = run(b, [-20.5, -47], [-20.5, -43.012], 6, { ...GATE, openings: [win(2, 3.4, { window: { tint: 'blue', shutters: 'closed' } })] }, [true, false]);
  for (const [w, y] of [[gs, 6.1], [gn, 5.6], [gl, 5.6], [ge, 5.6]]) kit.cornice(b, { from: w.a, to: w.b, t: 0, y });
  kit.prop(b, plan.PROPS.find((p) => p.id === 'b-win-box'), plan, { tint: CRATE, kind: 'ply' });
  kit.sign(b, { ...on(gs, 9.6, 2.0, 0.012), name: 'Б', w: 1.2 }); kit.lamp(b, on(gs, 11.9, 3.1)); kit.lamp(b, on(gn, 2, 3.1)); kit.awning(b, { ...on(gs, 5.6, 2.2), w: 3.2, depth: 1.4, tint: INDIGO, poles: false });
  for (const w of [gs, gn, ge]) sandFoot(w); kit.cable(b, { from: [-14, 5.2, -37.1], to: [-16.5, 5, -42.9], sag: 0.5, n: 2 });
  for (const s of [-1, 1]) kit.doorway(b, { x: -23.75 + s * 0.2, y: 1.2, z: -44.5, yaw: s * 90, w: 2.02, h: 1.7, t: 0.1, both: false, stones: 'wood' });
  niche('n-b-west', 2.7, [-48, -46], [-33, -30.5], 'clay'); niche('n-b-east', 2.7, [-24, -22], [-53, -50.5], 'clay');
  kit.doorway(b, { x: -40, y: 0, z: -27.75, yaw: 180, w: 4.02, h: 2.78, t: 0.5, both: false });
  for (const [w, y, kind] of [[bn, 8.6, 'plain'], [bm, 7.1, 'plain'], [bw, 7.1, 'plain'], [bs, 7.1, 'plain'], [be, 6.62, 'plain'], [bf, 6.12, 'plain'], [bd, 6.62, 'plain']]) kit.cornice(b, { from: w.a, to: w.b, t: 0, y, kind });
  kit.cornice(b, { from: bn.a, to: bn.b, t: 0, y: 4.75, h: 0.2, depth: 0.1 }); kit.cornice(b, { from: bw.a, to: bw.b, t: 0, y: 3.9, h: 0.18, depth: 0.09 });
  kit.sign(b, { ...on(bn, 7.4, 2.85, 0.012), name: 'Б', w: 3.4 }); panel(b, on(bn, 7.4, 1.4, 0.014), 2.9); kit.sign(b, { ...on(bd, 4.7, 4.75, 0.02), name: 'Б', w: 2.2 });
  kit.awning(b, { ...on(bn, 2.9, 4.5), w: 4.6, depth: 2.2, tint: INDIGO, poles: false }); kit.awning(b, { ...on(bn, 13.8, 4.5), w: 4, depth: 2.2, tint: SAFFRON, poles: false }); kit.awning(b, { ...on(bs, 9.2, 3.2), w: 2.8, depth: 1.3, tint: MADDER, poles: false });
  kit.ac(b, on(bw, 12.4, 5.0)); kit.dish(b, on(bm, 1.4, 6.0)); kit.spout(b, on(bw, 17.4, 6.9)); kit.spout(b, on(bs, 13, 6.9));
  kit.lamp(b, on(bn, 8.8, 5.9)); kit.lamp(b, on(bw, 5.9, 3.2)); kit.lamp(b, on(bs, 12.9, 3.2)); kit.lamp(b, on(bd, 9.2, 3.4));
  kit.pot(b, { x: -45.45, z: -28.55, h: 0.8, tint: '#8d5f45' }); kit.pot(b, { x: -44.65, z: -28.5, h: 0.55, tint: INDIGO });
  // lines of cloth hung out to dry, well above a jumping man
  const lines = [[[-45.9, 6.5, -35], [-24.1, 6.0, -33.4]], [[-45.9, 6.5, -39.2], [-24.1, 6.2, -36.4]], [[-45.9, 6.4, -46.2], [-24.1, 6.2, -48.2]]], dyes = [INDIGO, MADDER, SAFFRON, '#5f7d78', INDIGO, '#b7a785', MADDER];
  lines.forEach(([p, q], k) => { const sag = 0.7; kit.cable(b, { from: p, to: q, sag, r: 0.012 }); const at = (u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u - sag * 4 * u * (1 - u), p[2] + (q[2] - p[2]) * u];
    for (let i = 0, u = 0.08 + 0.05 * k; u < 0.9; i++) { const w = 1.1 + b.R() * 0.9, d = 1.1 + b.R() * 0.5, L = Math.hypot(q[0] - p[0], q[2] - p[2]), v = u + w / L, ph = b.R() * 6; if (v > 0.94) break;
      const g = surf((s, r) => { const c = at(u + (v - u) * s); return [c[0] + 0.05 * r * Math.sin(ph + s * 5), c[1] - d * r * (1 + 0.04 * Math.sin(s * 9 + ph)), c[2] + 0.09 * r * Math.sin(s * w * 7 + ph) + 0.04]; }, 9, 4, w, d);
      b.at().geo('cloth', g, 0, 0, 0, { tint: dyes[(i * 2 + k * 3) % dyes.length], sway: 0.02 }); u = v + (b.R() < 0.3 ? 2.4 : 0.35) / L; } });
  for (const w of [bw, bs, bf, bm]) sandFoot(w);
  for (const [w, s, y, n, z] of [[bs, 4.4, 2.1, 'crack0', 1.2], [bs, 13.4, 1.6, 'poster0', 0.6], [bn, 5.6, 2.9, 'crack1', 1.3], [yw, 7, 2.2, 'crack0', 1.2], [yw, 30.2, 1.7, 'poster1', 0.6], [yf, 8.2, 1.7, 'poster2', 0.6], [ye, 2, 2.0, 'crack2', 1.0], [ys, 14, 2.4, 'patch0', 1.2]]) kit.decal(b, n, { ...on(w, s, y, 0.008), w: z });

  // -------------------------------------------------------------- roofs behind the wall tops
  for (const [x, y, z, kind] of [[-46, 7.5, -48, 'steel'], [-36, 9, -55.6, 'plastic'], [-46, 8, 29, 'steel'], [-24.2, 6.5, 26, 'plastic']]) kit.tank(b, { x, y: y - 0.04, z, kind });
  for (const [x, y, z, w, h, d, tint] of [[-47, 8, 19, 3, 2.4, 4, 'cream'], [-22.4, 6.5, 30.4, 3.4, 2.3, 3.4, 'sand'], [-28, 7.5, -56, 3.4, 2.6, 2.6, 'sand'], [-33, 7.5, -25.6, 3.6, 2.5, 3, 'cream'], [-48, 7.5, -40, 3, 2.6, 4, 'rose'], [-34.5, 7, 42, 4, 2.4, 2.6, 'cream']]) { const p = b.at(x, y - 0.1, z); p.box('wall', w, h, d, 0, h / 2, 0, { tint: { cream: '#d3c29d', sand: '#c9ad82', rose: '#c0a084' }[tint], p: 0.35, b: 0.03 }); p.box('wall', w + 0.2, 0.14, d + 0.2, 0, h, 0, { tint: '#a5835c', b: 0.03 }); }
  b.build(); t.build(); shafts.build(ctx);

  function sandFoot(w) { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); kit.drift(b, { from: w.a, to: w.b, w: 0.8 + L * 0.02, h: 0.07 }); }
}
