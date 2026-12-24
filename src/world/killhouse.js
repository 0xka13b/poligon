// Tactical shoot house: roofless maze of plywood on studs, tyre stacks and corrugated sheet, with a catwalk overhead.
import * as THREE from 'three';
import { rng, smooth, invLerp, clamp, damp, fbm2 } from '../core/math.js';
import { Bucket, Decals, M4, RULES, buildAtlas, tinted } from './killhouse-kit.js';
import { lodOf } from './struct-lod.js';
import { createHouseTargets } from './killhouse-targets.js';

const H = 2.5, SD = 0.089, ST = 0.038, PLY = 0.018, FACE = SD / 2 + PLY, SHEET = 1.22, DOOR = 1.16, DH = 2.1;
const D = (c, extra) => ({ c, w: DOOR, y0: 0, y1: DH, ...extra }), W = (c, w, y0, y1) => ({ c, w, y0, y1 });
const PALE = [1.7, 1.86, 2.0], GREY = [0.8, 0.83, 0.86], RAW = [1, 0.98, 0.94], DARK = [0.68, 0.66, 0.62];
// ax: the axis the wall runs along; at: the other coordinate; a / b: cladding on the + / - side (null = bare studs)
const WALLS = [
  { id: 'east', ax: 'z', at: -32, from: -41, to: -29.2, a: 'corr', b: 'ply', open: [D(-32), W(-38, 1.1, 1.0, 1.7)], tb: RAW },
  { id: 'north', ax: 'x', at: -41, from: -55, to: -32, a: 'ply', b: 'corr', open: [W(-50.2, 1.3, 1.05, 1.75)], ta: GREY },
  { id: 'west', ax: 'z', at: -55, from: -41, to: -22, a: 'ply', b: 'corr', open: [], ta: RAW },
  { id: 'south', ax: 'x', at: -22, from: -55, to: -42, a: null, b: 'ply', open: [W(-46, 1.1, 1.0, 1.65)], tb: GREY },
  { id: 'yard', ax: 'z', at: -42, from: -29.2, to: -22, a: 'corr', b: 'osb', open: [D(-25.6)], tb: RAW },
  { id: 'front', ax: 'x', at: -29.2, from: -42, to: -32, a: null, b: 'ply', open: [], tb: RAW },
  { id: 'hallS', ax: 'x', at: -29.2, from: -55, to: -42, a: 'ply', b: 'ply', open: [D(-52.9), W(-45.9, 0.9, 1.05, 1.6)], ta: RAW, tb: PALE },
  { id: 'corrE', ax: 'z', at: -36.9, from: -41, to: -29.2, a: 'ply', b: 'osb', open: [D(-30.5), D(-39.3)], ta: RAW, tb: GREY },
  { id: 'r1r2', ax: 'x', at: -35, from: -36.9, to: -32, a: 'ply', b: 'ply', open: [D(-33.1)], ta: RAW, tb: DARK },
  { id: 'corrW', ax: 'z', at: -38.5, from: -41, to: -29.2, a: 'ply', b: 'ply', open: [D(-37.6, { closed: true }), D(-31.2)], ta: GREY, tb: PALE },
  { id: 'r3hall', ax: 'z', at: -45, from: -41, to: -35.3, a: 'ply', b: 'ply', open: [D(-38.9)], ta: PALE, tb: RAW },
  { id: 'hallW', ax: 'z', at: -47, from: -41, to: -31.2, a: 'ply', b: 'osb', open: [D(-37.35)], ta: RAW, tb: GREY },
  { id: 'r5r6', ax: 'x', at: -36.2, from: -55, to: -47, a: 'ply', b: 'osb', open: [D(-53.6), W(-49.6, 0.9, 1.1, 1.6)], ta: RAW, tb: GREY },
  { id: 'r6hall', ax: 'x', at: -31.2, from: -55, to: -47, a: 'osb', b: null, open: [D(-49)], ta: PALE },
  { id: 'r7r8', ax: 'z', at: -48.4, from: -29.2, to: -22, a: 'osb', b: 'osb', open: [D(-26.9)], ta: GREY, tb: DARK },
  { id: 'stub5', ax: 'z', at: -51.2, from: -41, to: -38.9, a: 'ply', b: null, open: [], ta: RAW, free: true },
  { id: 'stub6', ax: 'z', at: -51.1, from: -33.7, to: -31.2, a: 'ply', b: 'ply', open: [], ta: DARK, tb: GREY, free: true, tip: 'from' },
  { id: 'stub7', ax: 'x', at: -25.7, from: -52.6, to: -48.4, a: 'ply', b: 'ply', open: [W(-50.4, 0.8, 1.1, 1.55)], ta: PALE, tb: RAW, free: true, tip: 'from' },
  { id: 'stub8b', ax: 'z', at: -44.5, from: -29.2, to: -27.2, a: 'ply', b: 'ply', open: [], ta: RAW, tb: GREY, free: true },
  { id: 'stub8', ax: 'x', at: -25.0, from: -48.4, to: -46.1, a: 'osb', b: 'osb', open: [], ta: RAW, tb: RAW, free: true },
];
const TYRES = [ // stacks from -> to, with the gaps already cut out
  [-44.72, -35.3, -38.86, -35.3, 12], [-45, -35.0, -45, -34.35, 12], [-45, -33.0, -45, -29.55, 12], [-42.4, -32.6, -41.15, -32.6, 6],
  [-51.5, -27.55, -50.35, -27.55, 6],
];
const ROOMS = [
  { id: 1, name: 'Вход', x: [-36.9, -32], z: [-35, -29.2] }, { id: 2, name: 'Склад', x: [-36.9, -32], z: [-41, -35] }, { id: 'corridor', name: 'Коридор', x: [-38.5, -36.9], z: [-41, -29.2] },
  { id: 3, name: 'Жилая', x: [-45, -38.5], z: [-41, -35.3] }, { id: 4, name: 'Шины', x: [-45, -38.5], z: [-35.3, -29.2] }, { id: 'hallN', name: 'Г-образный холл', x: [-47, -45], z: [-41, -29.2] }, { id: 'hallW', name: 'Г-образный холл', x: [-55, -47], z: [-31.2, -29.2] },
  { id: 5, name: 'Класс', x: [-55, -47], z: [-41, -36.2] }, { id: 6, name: 'Мастерская', x: [-55, -47], z: [-36.2, -31.2] }, { id: 7, name: 'Казарма', x: [-55, -48.4], z: [-29.2, -22] }, { id: 8, name: 'Выход', x: [-48.4, -42], z: [-29.2, -22] },
];
const TARGETS = [
  { x: -36.05, z: -33.75, yaw: 72, room: 1 }, { x: -35.5, z: -34.2, yaw: 72, threat: false, room: 1 },
  { x: -35.1, z: -39.0, yaw: 13, room: 2, mode: 'pop', delay: 0.35 }, { x: -32.8, z: -40.35, yaw: -4, threat: false, room: 2 },
  { x: -37.75, z: -40.55, yaw: 2, room: 'corridor' },
  { x: -44.35, z: -36.75, yaw: 98, room: 3, mode: 'swing', side: -1, delay: 0.3 }, { x: -41.1, z: -40.3, yaw: 48, threat: false, room: 3 },
  { x: -42.6, z: -30.6, yaw: 92, room: 4, mode: 'pop', delay: 0.5 }, { x: -44.2, z: -34.55, yaw: 62, room: 4, mode: 'swing', side: 1, delay: 0.15 },
  { x: -46.05, z: -40.45, yaw: 0, room: 'hallN' }, { x: -54.3, z: -30.15, yaw: 90, room: 'hallW' },
  { x: -53.0, z: -39.95, yaw: 62, room: 5, mode: 'swing', side: -1, delay: 0.2 }, { x: -49.0, z: -40.35, yaw: 24, threat: false, room: 5 },
  { x: -48.0, z: -33.2, yaw: -118, room: 6, mode: 'swing', side: 1, delay: 0.3 },
  { x: -49.4, z: -22.75, yaw: -152, room: 7 }, { x: -54.1, z: -22.7, yaw: 172, threat: false, room: 7 },
  { x: -43.2, z: -23.0, yaw: -124, room: 8, mode: 'swing', side: -1, delay: 0.25 }, { x: -43.0, z: -28.4, yaw: -72, room: 8 },
];
export async function buildKillhouse(ctx) {
  const world = ctx.world, R = rng(20), root = new THREE.Group(); root.name = 'killhouse'; world.root.add(root);
  await Promise.allSettled([document.fonts?.load('700 40px "Sofia Sans Extra Condensed"', 'ВХОД1')]);
  const atlas = buildAtlas(), decal = new Decals(atlas), glow = new Decals(atlas);
  const mats = { ply: tinted('plywood'), stud: tinted('timber'), corr: tinted('metalPainted', { side: THREE.DoubleSide }), paint: tinted('metalPainted'), rust: tinted('rust'), canvas: tinted('canvas', { side: THREE.DoubleSide }), dirt: tinted('dirt'), card: tinted('cardboard'), plastic: tinted('plastic'), bag: tinted('sandbag'), bare: tinted('metalBare') };
  const wood = (t) => ({ surface: 'wood', thickness: t }), metal = (t) => ({ surface: 'metal', thickness: t });
  const B = { ply: new Bucket('ply', mats.ply, wood(PLY)), osb: new Bucket('osb', tinted('osb'), wood(PLY)), net: new Bucket('net', tinted('camoNet', { side: THREE.DoubleSide }), null), stud: new Bucket('studs', mats.stud, wood(0.07), 0.15), corr: new Bucket('corrugated', mats.corr, metal(0.0008)), barrel: new Bucket('barrels', mats.paint, metal(0.0012)), rust: new Bucket('steel', mats.rust, metal(0.003)), canvas: new Bucket('canvas', mats.canvas, { surface: 'fabric', thickness: 0.002 }), soft: new Bucket('soft', mats.canvas, { surface: 'fabric', thickness: 0.08 }), card: new Bucket('card', mats.card, { surface: 'paper', thickness: 0.004 }), litter: new Bucket('litter', mats.card, null), plastic: new Bucket('plastic', mats.plastic, { surface: 'plastic', thickness: 0.004 }), bag: new Bucket('bags', mats.bag, { surface: 'sandbag' }), berm: new Bucket('berm', mats.dirt, { surface: 'dirt' }), bare: new Bucket('bare', mats.bare, metal(0.002)) };
  const wear = (t, k = 0.13) => { const q = 1 + (R() - 0.5) * 2 * k, w = (R() - 0.5) * 0.08; return [t[0] * q * (1 + w), t[1] * q, t[2] * q * (1 - w)]; };
  const col = (x, y, z, hx, hy, hz, yaw = 0) => world.addCollider({ center: [x, y, z], half: [hx, hy, hz], yaw });

  // ---------------------------------------------------------------- walls
  const faces = [], byId = {};
  const wp = (w, u, y, n) => w.ax === 'x' ? [u, y, w.at + n] : [w.at + n, y, u], ws = (w, lu, ly, ln) => w.ax === 'x' ? [lu, ly, ln] : [ln, ly, lu], wn = (w, s) => w.ax === 'x' ? [0, 0, s] : [s, 0, 0];
  const corrPanel = (w, u0, u1, y0, y1, n, tint) => { // real 100 mm trapezoid profile, so it reads at grazing light
    const b = B.corr, seg = Math.max(2, Math.round((u1 - u0) / 0.0125)), k = Math.PI * 2 / 0.1, rows = 5, base = b.p.length / 3, flip = w.ax === 'z', s = Math.sign(n), ov = R() * 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) { const u = u0 + (u1 - u0) * i / seg, y = y0 + (y1 - y0) * (j / rows) ** 1.6, q = n + 0.012 * Math.tanh(1.8 * Math.sin(u * k)), d = 0.012 * k * 1.8 * Math.cos(u * k) / Math.cosh(1.8 * Math.sin(u * k)) ** 2, l = Math.hypot(1, d), [x, , z] = wp(w, u, y, q), nu = -d / l * s, nn = s / l; b.vert(x, y, z, flip ? nn : nu, 0, flip ? nu : nn, u, y + ov, tint, 1); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, c = a + seg + 1; (s > 0) !== flip ? b.i.push(a, a + 1, c + 1, a, c + 1, c) : b.i.push(a, c + 1, a + 1, a, c, c + 1); }
  };
  const CORR = [[1, 1.03, 0.94], [0.86, 0.9, 0.8], [1.22, 1.2, 1.12], [1.25, 0.72, 0.5], [0.95, 1, 0.94], [1.05, 0.62, 0.42]];
  const clad = (w, side) => {
    const s = side === 'a' ? 1 : -1, kind = w[side]; if (!kind) return; const tint = w['t' + side] ?? RAW, mod = kind !== 'corr' ? SHEET : 0.9, cuts = new Set([w.from, w.to]); for (let u = w.from + (kind !== 'corr' ? 0 : 0.4); u < w.to; u += mod) cuts.add(+u.toFixed(3)); for (const o of w.open) { cuts.add(o.c - o.w / 2); cuts.add(o.c + o.w / 2); }
    const C = [...cuts].sort((p, q) => p - q), sheetT = new Map();
    for (let i = 0; i + 1 < C.length; i++) { const u0 = C[i], u1 = C[i + 1], m = (u0 + u1) / 2; if (u1 - u0 < 0.012) continue; const o = w.open.find((q) => Math.abs(m - q.c) < q.w / 2), id = Math.floor((m - w.from) / mod + 1e-4), t = sheetT.get(id) ?? sheetT.set(id, { t: wear(kind !== 'corr' ? (R() < 0.12 ? [1.18, 1.1, 0.98] : tint) : R.pick(CORR), 0.12), dy: (R() - 0.5) * 0.014, fu: R() < 0.5 ? 1 : -1, fv: R() < 0.5 ? 1 : -1 }).get(id);
      const rows = o ? [[0.03, o.y0], [o.y1, H - 0.03]] : [[0.03, H - 0.03]];
      for (const [y0, y1] of rows) { if (y1 - y0 < 0.05) continue; const hy = y1 - y0;
        if (kind !== 'corr') B[kind].box(wp(w, m, y0 + hy / 2 + (o ? 0 : t.dy), s * (SD / 2 + PLY / 2)), ws(w, u1 - u0 - 0.003, hy, PLY), { tint: t.t, seg: w.ax === 'x' ? [2, hy > 1 ? 9 : 2, 1] : [1, hy > 1 ? 9 : 2, 2], grain: 'y', uv: [t.fu * y0, t.fv * (u0 - w.from - id * SHEET), t.fu, t.fv] });
        else corrPanel(w, u0 - 0.03, u1 + 0.03, y0, y1 + t.dy, s * (SD / 2 + 0.013 + (id % 2) * 0.002), t.t);
        faces.push({ w, s, kind, u0, u1, y0, y1 }); }
    }
  };
  const stud = (c, s, t = [1.25, 1.12, 0.92]) => B.stud.box(c, s, { tint: wear(t, 0.2), seg: s[1] > 1 ? [1, 4, 1] : [1, 1, 1] });
  for (const w of WALLS) {
    byId[w.id] = w; const L = w.to - w.from, e = 0.044; clad(w, 'a'); clad(w, 'b');
    const inOpen = (u, pad = 0) => w.open.find((o) => Math.abs(u - o.c) < o.w / 2 + pad), us = [w.from + (w.free ? 0.02 : 0), w.to - (w.free ? 0.02 : 0)]; for (let u = w.from + 0.61; u < w.to - 0.2; u += 0.61) us.push(u);
    for (const u of us) { const o = inOpen(u, 0.045); if (!o) stud(wp(w, u, H / 2, 0), ws(w, ST, H - 0.1, SD)); else if (o.y0 > 0) { stud(wp(w, u, o.y0 / 2, 0), ws(w, ST, o.y0 - 0.06, SD)); } }
    for (const o of w.open) { for (const s of [-1, 1]) { stud(wp(w, o.c + s * (o.w / 2 + ST / 2), H / 2, 0), ws(w, ST, H - 0.1, SD)); // lining, scuffed and sprayed
        B.stud.box(wp(w, o.c + s * (o.w / 2 - 0.006), (o.y0 + o.y1) / 2, 0), ws(w, 0.014, o.y1 - o.y0, FACE * 2 + 0.012), { tint: wear(o.y0 ? [1, 0.95, 0.85] : [1.5, 0.95, 0.62], 0.14), seg: [1, 4, 1] }); }
      stud(wp(w, o.c, o.y1 + 0.045, 0), ws(w, o.w, 0.089, SD)); B.stud.box(wp(w, o.c, o.y1 - 0.006, 0), ws(w, o.w, 0.014, FACE * 2 + 0.012), { tint: [1.2, 0.95, 0.75] }); if (o.y0) { stud(wp(w, o.c, o.y0 - 0.02, 0), ws(w, o.w, ST, SD)); B.stud.box(wp(w, o.c, o.y0 + 0.006, 0), ws(w, o.w + 0.06, 0.016, FACE * 2 + 0.06), { tint: [1.1, 1, 0.85] }); } }
    // plates; the bottom one is cut at the doors
    const cut = [w.from - e]; for (const o of [...w.open].sort((p, q) => p.c - q.c)) if (!o.y0) cut.push(o.c - o.w / 2, o.c + o.w / 2); cut.push(w.to + e);
    for (let i = 0; i < cut.length; i += 2) stud(wp(w, (cut[i] + cut[i + 1]) / 2, 0.02, 0), ws(w, cut[i + 1] - cut[i], ST, SD), [0.8, 0.72, 0.6]);
    stud(wp(w, (w.from + w.to) / 2, H - 0.012, 0), ws(w, L + e * 2, ST, SD));
    if (w.free) { const tip = w.tip === 'from' ? -1 : 1, u = w[w.tip ?? 'to']; B.stud.box(wp(w, u + 0.01 * tip, H / 2, 0), ws(w, 0.018, H, FACE * 2), { tint: [1.5, 0.9, 0.55], seg: [1, 4, 1] }); }
    // colliders: solid runs, parapets and headers
    const n1 = w.a ? FACE : SD / 2, n0 = w.b ? -FACE : -SD / 2, cn = (n1 + n0) / 2, hn = (n1 - n0) / 2, block = (u0, u1, y0, y1) => { if (u1 - u0 < 0.01 || y1 - y0 < 0.02) return; const c = wp(w, (u0 + u1) / 2, (y0 + y1) / 2, cn), h = ws(w, (u1 - u0) / 2, (y1 - y0) / 2, hn); col(...c, ...h); };
    let u = w.from; for (const o of [...w.open].sort((p, q) => p.c - q.c)) { block(u, o.c - o.w / 2, 0, H); block(o.c - o.w / 2, o.c + o.w / 2, 0, o.y0); block(o.c - o.w / 2, o.c + o.w / 2, o.y1, H); u = o.c + o.w / 2; } block(u, w.to, 0, H);
    // screws along the studs
    for (const [side, s] of [['a', 1], ['b', -1]]) if (w[side] && w[side] !== 'corr') for (const q of us) if (!inOpen(q, 0.12)) for (const y of [0.66, 1.84]) decal.at('screws', wp(w, q, y, s * FACE), wn(w, s), [0, 1, 0], 0.036, 1.16);
  }
  // ---------------------------------------------------------------- wear on the walls
  const onWall = (w, u, y, r = 0) => { if (typeof w === 'string') w = byId[w]; return u > w.from + r && u < w.to - r && y > 0.05 && y < H - 0.05 && !w.open.some((o) => Math.abs(u - o.c) < o.w / 2 + r + 0.01 && y > o.y0 - r && y < o.y1 + r); };
  const put = (id, s, name, u, y, wid, h, o) => { const w = typeof id === 'string' ? byId[id] : id; decal.at(name, wp(w, u, y, s * FACE), wn(w, s), [0, 1, 0], wid, h, o); };
  const pock = (w, s, u, y, k = 1) => { const kind = s > 0 ? w.a : w.b, m = 0.03 * k; if (!kind || !onWall(w, u, y, 0.02)) return; if (kind !== 'corr') decal.at('pock' + R.int(0, 7), wp(w, u, y, s * FACE), wn(w, s), [0, 1, 0], m * (1.6 + R() ** 2 * 2.2), null, { rot: (R() - 0.5) * 0.4, flip: R() < 0.5, off: 0.0022 }); else decal.at('mpock' + R.int(0, 3), wp(w, u, y - 0.006, s * (SD / 2 + 0.026)), wn(w, s), [0, 1, 0], m * (1.3 + R() * 0.6), null, { off: 0.003 }); };
  const chew = (w, s, u, y, k) => { const kind = s > 0 ? w.a : w.b; if (kind && kind !== 'corr' && onWall(w, u, y, 0.3 * k)) decal.at('chew' + R.int(0, 3), wp(w, u, y, s * FACE), wn(w, s), [0, 1, 0], 0.78 * k, null, { flip: R() < 0.5, rot: (R() - 0.5) * 0.12, off: 0.0019 }); };
  /** burst through a wall: holes on the struck face and blown-out ones behind */
  const burst = (id, s, u, y, n, su = 0.2, sy = 0.22) => { const w = byId[id]; if (n > 16) { chew(w, s, u, y, 0.8 + R() * 0.4); chew(w, -s, u + (R() - 0.5) * 0.06, y, 0.9 + R() * 0.4); } for (let i = 0; i < n; i++) { const a = u + R.gauss() * su, b = y + R.gauss() * sy; pock(w, s, a, b, 0.85 + R() * 0.3); if (R() < 0.8) pock(w, -s, a + (R() - 0.5) * 0.05, b, 1.15 + R() * 0.5); } };
  for (const [id, s, u, y, n] of [['corrE', 1, -33.8, 1.35, 34], ['corrE', 1, -34.4, 1.45, 9], ['north', 1, -36.0, 1.35, 30], ['north', 1, -32.7, 1.4, 5], ['north', 1, -37.7, 1.35, 26], ['r3hall', 1, -36.9, 1.4, 34], ['r3hall', 1, -40.3, 1.3, 12], ['north', 1, -41.8, 1.4, 8], ['north', 1, -46.0, 1.4, 30], ['west', 1, -30.1, 1.4, 36], ['west', 1, -40.0, 1.4, 22], ['north', 1, -53.4, 1.35, 24], ['hallW', -1, -33.0, 1.4, 26], ['south', -1, -49.2, 1.4, 26], ['south', -1, -54.1, 1.3, 6], ['south', -1, -43.0, 1.4, 20], ['yard', -1, -23.2, 1.4, 22], ['yard', -1, -28.4, 1.35, 28], ['stub5', 1, -39.8, 1.4, 14], ['r5r6', -1, -51, 1.3, 9], ['hallS', 1, -50.3, 1.2, 8], ['r1r2', 1, -35.3, 1.3, 10], ['corrW', 1, -34.4, 1.2, 9], ['corrW', -1, -39.9, 1.5, 7], ['stub8', 1, -47.0, 1.3, 20], ['stub6', -1, -32.6, 1.35, 24], ['stub6', 1, -33.0, 1.2, 10], ['stub7', -1, -51.6, 1.35, 20], ['stub8b', -1, -28.1, 1.4, 22], ['hallS', -1, -47.6, 1.4, 12]]) burst(id, s, u, y, n);
  for (let i = 0; i < 420; i++) { const f = R.pick(faces), u = R.range(f.u0, f.u1), y = R.range(Math.max(f.y0, 0.5), f.y1); if (y > f.y0) pock(f.w, f.s, u, y); }
  // door jambs and edges eat the most rounds
  for (const w of WALLS) for (const o of w.open) if (!o.y0) for (let i = 0; i < 9; i++) { const s = R() < 0.5 ? 1 : -1; pock(w, R() < 0.5 ? 1 : -1, o.c + s * (o.w / 2 + 0.05 + Math.abs(R.gauss()) * 0.12), 0.9 + R() * 0.9, 1.1); }
  // fresh plywood patches screwed over shot-out areas
  for (const [id, s, u, y, a, b] of [['corrE', 1, -33.35, 1.1, 0.44, 0.62], ['west', 1, -30.45, 1.62, 0.5, 0.4], ['r3hall', 1, -36.5, 1.05, 0.38, 0.5], ['north', 1, -46.35, 1.0, 0.5, 0.42], ['north', 1, -37.95, 0.98, 0.4, 0.55], ['south', -1, -49.7, 1.55, 0.42, 0.42], ['corrW', 1, -33.4, 1.5, 0.6, 0.45], ['hallW', -1, -32.4, 1.12, 0.36, 0.6], ['yard', -1, -28.7, 1.0, 0.5, 0.5]]) { const w = byId[id], rz = (R() - 0.5) * 0.09, m = w.ax === 'x' ? M4(...wp(w, u, y, s * (FACE + 0.005)), 0, 0, rz) : M4(...wp(w, u, y, s * (FACE + 0.005)), 0, rz, 0); B.ply.box([0, 0, 0], ws(w, a, b, 0.0095), { m, tint: wear([1.42, 1.3, 1.08], 0.08), shade: 0.4 }); for (const p of [-1, 1]) for (const q of [-1, 1]) decal.at('pock' + R.int(0, 7), wp(w, u + p * (a / 2 - 0.05) * R(), y + q * b * 0.3 * R(), s * (FACE + 0.0098)), wn(w, s), [0, 1, 0], 0.036); }
  for (const f of faces) if (f.kind !== 'corr' && f.y0 < 0.1 && f.u1 - f.u0 > 0.5) { const u = (f.u0 + f.u1) / 2; if (R() < 0.9) put(f.w, f.s, 'mud' + R.int(0, 2), u, 0.03 + 0.21, Math.min(1.15, f.u1 - f.u0), 0.44, { flip: R() < 0.5, off: 0.0012 }); if (f.y1 > 2.3 && R() < 0.7) put(f.w, f.s, 'drip' + R.int(0, 2), u + (R() - 0.5) * 0.3, H - 0.06 - 0.7, 0.55, 1.4, { flip: R() < 0.5, off: 0.0012 }); if (R() < 0.4) put(f.w, f.s, 'scuff', u, 0.55 + R() * 0.6, 0.7, 0.35, { flip: R() < 0.5 }); if (R() < 0.12) put(f.w, f.s, 'boot', u + R() * 0.2, 0.34 + R() * 0.35, 0.11, null, { rot: (R() - 0.5) * 0.7 }); }
  // stencils: number beside every door you go in through, arrows along the route
  const N = (id, s, u, n) => put(id, s, 'n' + n, u, 1.7, 0.42, null, { rot: (R() - 0.5) * 0.03, off: 0.0019 }), A = (id, s, u, y, name, left, r = 0) => put(id, s, name, u, y, 0.62, null, { flip: left, rot: r + (R() - 0.5) * 0.05, off: 0.0019 });
  N('corrE', 1, -31.5, 1); N('r1r2', 1, -34.15, 2); N('corrW', 1, -36.65, 3); N('corrW', 1, -32.2, 4); N('hallW', 1, -36.4, 5); N('r5r6', -1, -52.6, 6); N('hallS', -1, -51.9, 7); N('r7r8', -1, -27.85, 8);
  A('corrE', 1, -32.25, 1.3, 'arrowO', true); A('corrE', -1, -34.6, 1.25, 'arrowO', true); A('corrW', 1, -35.4, 1.3, 'arrowO', false); A('r3hall', 1, -37.75, 1.35, 'arrowW', false); A('hallW', 1, -34.6, 1.45, 'arrowO', true); A('hallS', -1, -49.9, 1.5, 'arrowK', false); A('north', 1, -52.3, 1.4, 'arrowW', true); A('r5r6', 1, -51.9, 1.4, 'arrowO', false); A('r7r8', -1, -28.35, 1.15, 'arrowK', false); A('yard', -1, -26.65, 1.4, 'arrowO', false);
  put('stub8', -1, 'stop', -47.2, 1.65, 0.9, null); put('r3hall', -1, 'stop', -36.7, 1.6, 0.85, null); put('yard', -1, 'out', -24.45, 1.95, 0.72, null); put('west', 1, 'sector', -34.0, 1.8, 0.8, null); put('hallS', -1, 'clear', -44.0, 1.9, 0.6, null); put('west', 1, 'tally', -26.2, 1.5, 0.42, null); put('corrE', -1, 'tally', -36.8, 1.55, 0.36, null, { tint: [1, 1, 1] }); put('hallW', -1, 'scorch', -39.6, 0.7, 1.3, 1.3); put('corrE', 1, 'scorch', -36.6, 0.5, 1.1, 1.0);

  // ---------------------------------------------------------------- tyre walls
  const stacks = []; for (const [x0, z0, x1, z1, n] of TYRES) { const L = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.round(L / 0.585)), dx = (x1 - x0) / Math.max(1, k), dz = (z1 - z0) / Math.max(1, k); for (let i = 0; i <= k; i++) stacks.push([x0 + dx * i + (i % 2 ? 0.05 : -0.05) * Math.abs(dz) / 0.585, z0 + dz * i + (i % 2 ? 0.05 : -0.05) * Math.abs(dx) / 0.585, n - (R() < 0.18 && n > 8 ? 1 : 0)]); const yaw = Math.atan2(-(z1 - z0), x1 - x0); col((x0 + x1) / 2, n * 0.1, (z0 + z1) / 2, L / 2 + 0.3, n * 0.1, 0.3, yaw); }
  const loose = [[-41.9, -34.5, 0.1], [-31.0, -28.2, 0.1], [-30.9, -28.25, 0.3], [-31.1, -28.2, 0.5], [-43.4, -21.3, 0.1], [-43.3, -21.2, 0.3], [-54.2, -35.4, 0.1], [-54.2, -35.45, 0.3]], count = stacks.reduce((s, q) => s + q[2], 0) + loose.length + 38;
  const tyre = new THREE.InstancedMesh(tyreGeo(), tyreMat(), count), tm = new THREE.Matrix4(), tc = new THREE.Color(); let ti = 0; const addTyre = (x, y, z, rx = 0, s = 1) => { tyre.setMatrixAt(ti, tm.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx + (R() - 0.5) * 0.03, R() * 6.28, (R() - 0.5) * 0.03, 'XYZ')), new THREE.Vector3(s, 1, s))); const v = 0.7 + R() * 0.55, d = clamp(1 - y / 0.7) * 0.8; tyre.setColorAt(ti++, tc.setRGB(v * (1 + d * 0.9), v * (1 + d * 0.62), v * (1 + d * 0.3))); };
  for (const [x, z, n] of stacks) { for (let i = 0; i < n; i++) addTyre(x + (R() - 0.5) * 0.045, 0.1 + i * 0.2, z + (R() - 0.5) * 0.035, 0, 0.965 + R() * 0.07); B.berm.geom(new THREE.CylinderGeometry(0.2, 0.2, n * 0.2 - 0.07, 10), M4(x, n * 0.1 - 0.035, z), { tint: [0.8, 0.8, 0.8], uvk: [1.2, 2.4], shade: 0 }); }
  for (const [x, z, y] of loose) addTyre(x, y, z);

  // ---------------------------------------------------------------- furniture
  const MB = (m, bucket, c, s, tint, o = {}) => bucket.box(c, s, { m, tint: wear(tint, 0.14), ...o });
  const PINE = [1.2, 1.08, 0.9], OLD = [0.86, 0.82, 0.76];
  const pallet = (m) => { for (let i = 0; i < 6; i++) MB(m, B.stud, [0, 0.133, -0.35 + i * 0.14], [1.2, 0.02, 0.098], OLD); for (const z of [-0.35, 0, 0.35]) { for (const x of [-0.53, 0, 0.53]) MB(m, B.stud, [x, 0.07, z], [0.14, 0.078, 0.1], OLD); MB(m, B.stud, [0, 0.02, z], [1.2, 0.02, 0.1], OLD); } for (const x of [-0.53, 0, 0.53]) MB(m, B.stud, [x, 0.115, 0], [0.1, 0.018, 0.8], OLD); };
  const child = (m, ...a) => m.clone().multiply(M4(...a));
  const table = (x, z, yaw, w = 1.4, d = 0.75, flipped = false) => { const m = flipped ? M4(x, d / 2 + 0.02, z, yaw).multiply(M4(0, 0, 0, 0, Math.PI / 2)).multiply(M4(0, -0.74, 0)) : M4(x, 0, z, yaw); MB(m, B.ply, [0, 0.75, 0], [w, 0.018, d], [0.86, 0.84, 0.8]); for (const a of [-1, 1]) { for (const b of [-1, 1]) MB(m, B.stud, [a * (w / 2 - 0.08), 0.37, b * (d / 2 - 0.08)], [0.06, 0.74, 0.04], PINE); MB(m, B.stud, [0, 0.69, a * (d / 2 - 0.06)], [w - 0.1, 0.09, 0.03], PINE); } flipped ? col(x, 0.4, z, w / 2, 0.4, 0.3, yaw) : col(x, 0.38, z, w / 2, 0.38, d / 2, yaw); };
  const barrel = (() => { const P = [[0.001, 0.012], [0.27, 0.012], [0.285, 0], [0.292, 0.012], [0.286, 0.03], [0.286, 0.27], [0.297, 0.285], [0.297, 0.3], [0.286, 0.315], [0.286, 0.56], [0.297, 0.575], [0.297, 0.59], [0.286, 0.605], [0.286, 0.85], [0.292, 0.868], [0.285, 0.88], [0.272, 0.866], [0.001, 0.866]].map((p) => new THREE.Vector2(...p)), g = new THREE.LatheGeometry(P, 26); return (x, z, tint, m = null) => { (tint ? B.barrel : B.rust).geom(g, m ?? M4(x, 0, z, R() * 6), { tint: wear(tint ?? [1.1, 1, 0.95], 0.1), uvk: [1.8, 1.6] }); if (!m) col(x, 0.44, z, 0.26, 0.44, 0.26); }; })();
  const OLIVE = [0.72, 0.74, 0.62], BLUE = [0.4, 0.62, 0.95], RUSTY = null, ORNG = [1.7, 0.56, 0.2];
  const shelf = (x, z, yaw, w = 1.5) => { const m = M4(x, 0, z, yaw); for (const a of [-1, 1]) for (const b of [-0.17, 0.17]) MB(m, B.stud, [a * (w / 2 - 0.02), 0.95, b], [0.038, 1.9, 0.06], PINE, { seg: [1, 3, 1] }); for (const y of [0.25, 0.8, 1.35, 1.86]) { MB(m, B.ply, [0, y, 0], [w, 0.018, 0.4], OLD); let u = -w / 2 + 0.16; while (u < w / 2 - 0.16 && y < 1.8) { const q = R(); if (q < 0.45) { const s = 0.18 + R() * 0.16, h = 0.12 + R() * 0.2; MB(child(m, u, y + 0.01 + h / 2, 0, (R() - 0.5) * 0.5), B.card, [0, 0, 0], [s, h, 0.26], [1, 0.95, 0.88]); u += s + 0.06; } else if (q < 0.75) { B.bare.geom(can, child(m, u, y + 0.075, (R() - 0.5) * 0.14), { tint: wear(R() < 0.5 ? [0.55, 0.6, 0.45] : [1, 0.55, 0.4], 0.3), shade: 0 }); u += 0.16; } else u += 0.24; } } col(x, 0.95, z, w / 2, 0.95, 0.2, yaw); };
  const can = new THREE.CylinderGeometry(0.052, 0.052, 0.13, 12);
  const ammoBox = (m, t = [0.72, 0.8, 0.55]) => { MB(m, B.barrel, [0, 0.09, 0], [0.29, 0.18, 0.15], t); MB(m, B.barrel, [0, 0.186, 0], [0.3, 0.022, 0.16], t); MB(m, B.bare, [0, 0.21, 0], [0.12, 0.012, 0.02], [0.5, 0.5, 0.45]); };
  const crate = (x, z, yaw, w = 0.9, h = 0.42, d = 0.5, y = 0) => { const m = M4(x, y, z, yaw); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { MB(m, B.stud, [0, h * (i + 0.5) / 3, s * d / 2], [w, h / 3 - 0.008, 0.02], [0.72, 0.8, 0.56]); MB(m, B.stud, [s * w / 2, h * (i + 0.5) / 3, 0], [0.02, h / 3 - 0.008, d - 0.02], [0.72, 0.8, 0.56]); } MB(m, B.stud, [0, h + 0.01, 0], [w + 0.03, 0.02, d + 0.03], [0.78, 0.86, 0.62]); for (const a of [-0.32, 0.32]) { MB(m, B.stud, [a * w, h / 2, d / 2 + 0.018], [0.07, h, 0.018], [0.7, 0.76, 0.54]); MB(m, B.stud, [a * w, h / 2, -d / 2 - 0.018], [0.07, h, 0.018], [0.7, 0.76, 0.54]); } col(x, y + h / 2, z, w / 2, h / 2, d / 2, yaw); };
  const cushion = new THREE.BoxGeometry(1, 1, 1, 12, 4, 10); { const p = cushion.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i).multiplyScalar(2), k = 1 / (Math.abs(v.x) ** 7 + Math.abs(v.y) ** 4 + Math.abs(v.z) ** 7) ** (1 / 6); p.setXYZ(i, v.x * k * 0.5, v.y * k * 0.5, v.z * k * 0.5); } cushion.computeVertexNormals(); }
  const pad = (m, x, y, z, w, h, d, tint, r = 0, b = B.soft) => b.geom(cushion, m.clone().multiply(M4(x, y, z, 0, r, (R() - 0.5) * 0.04)).multiply(new THREE.Matrix4().makeScale(w, h, d)), { tint: wear(tint, 0.12), uvk: [w * 2, d * 2] });
  const sofa = (x, z, yaw) => { const m = M4(x, 0, z, yaw); for (const a of [-0.61, 0.61]) { pallet(child(m, a, 0, 0, (R() - 0.5) * 0.03)); pallet(child(m, a, 0.146, 0, (R() - 0.5) * 0.04)); pallet(child(m, a, 0.36, -0.36, 0, -1.32).multiply(M4(0, 0, -0.34))); pad(m, a, 0.36, 0.05, 1.14, 0.13, 0.76, [0.55, 0.56, 0.5]); } pad(m, -0.55, 0.6, -0.2, 0.95, 0.46, 0.15, [0.5, 0.52, 0.46], -0.22); col(x, 0.22, z, 1.22, 0.22, 0.42, yaw); const b = [x - Math.sin(yaw) * 0.42, z - Math.cos(yaw) * 0.42]; col(b[0], 0.55, b[1], 1.22, 0.55, 0.1, yaw); };
  const bags = (x, z, yaw, n, rows) => { const m = M4(x, 0, z, yaw); for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2); i++) pad(m, (i - (n - 1 - (r % 2)) / 2) * 0.5, 0.075 + r * 0.125, (R() - 0.5) * 0.04, 0.54, 0.17, 0.31, [1, 0.97, 0.9], 0, B.bag); col(x, rows * 0.065, z, n * 0.25, rows * 0.065, 0.15, yaw); };
  const mattress = (x, y, z, yaw, pitch = 0) => pad(M4(x, y, z, yaw, pitch), 0, 0, 0, 1.85, 0.13, 0.78, [1.2, 1.1, 0.92]);
  const chair = (x, z, yaw, fallen) => { const m = fallen ? M4(x, 0.22, z, yaw, 0, Math.PI / 2 - 0.06).multiply(M4(0, -0.3, 0)) : M4(x, 0, z, yaw); MB(m, B.ply, [0, 0.45, 0], [0.42, 0.018, 0.4], [0.8, 0.72, 0.62]); MB(m, B.ply, [0, 0.76, -0.2], [0.4, 0.2, 0.014], [0.8, 0.72, 0.62]); for (const a of [-0.19, 0.19]) { MB(m, B.rust, [a, 0.22, 0.17], [0.024, 0.44, 0.024], [0.6, 0.62, 0.62]); MB(m, B.rust, [a, 0.43, -0.19], [0.024, 0.86, 0.024], [0.6, 0.62, 0.62]); } };
  // 1: entry
  barrel(-32.55, -29.75, OLIVE); barrel(-33.15, -29.68, RUSTY); crate(-34.9, -29.62, 0.04); ammoBox(M4(-34.7, 0.44, -29.6, 0.3)); ammoBox(M4(-35.05, 0.44, -29.62, -0.12), [0.6, 0.62, 0.48]);
  // 2: store
  shelf(-36.55, -36.6, Math.PI / 2, 1.7); table(-35.3, -38.15, 0.1, 1.5, 0.75, true); barrel(-32.6, -37.0, BLUE); barrel(-32.55, -37.62, OLIVE); crate(-34.1, -40.62, -0.05); crate(-34.05, -40.6, 0.09, 0.8, 0.36, 0.46, 0.44); for (let i = 0; i < 5; i++) pallet(M4(-36.2, i * 0.146, -40.45, (R() - 0.5) * 0.1).multiply(M4(0, 0, 0, 0))); col(-36.2, 0.36, -40.45, 0.6, 0.36, 0.4);
  // 3: living room
  sofa(-42.4, -35.98 - 0.35, Math.PI); table(-41.6, -38.05, 0.35, 1.1, 0.6); mattress(-43.5, 0.4, -40.74, 0, 1.38); fridge(-39.0, -40.55);
  function fridge(x, z) { const m = M4(x, 0, z, 0.03); MB(m, B.barrel, [0, 0.72, 0], [0.6, 1.4, 0.58], [1.75, 1.8, 1.72], { seg: [2, 6, 2] }); MB(m, B.barrel, [0, 0.5, 0.31], [0.59, 0.94, 0.05], [1.85, 1.88, 1.78], { seg: [1, 4, 1] }); MB(m, B.barrel, [0, 1.2, 0.31], [0.59, 0.42, 0.05], [1.85, 1.88, 1.78]); MB(m, B.bare, [0.22, 0.78, 0.35], [0.02, 0.24, 0.02], [1, 1, 1]); MB(m, B.bare, [0.22, 1.12, 0.35], [0.02, 0.16, 0.02], [1, 1, 1]); col(x, 0.72, z, 0.3, 0.72, 0.31); for (let i = 0; i < 26; i++) decal.at('mpock' + R.int(0, 3), [x + (R() - 0.5) * 0.5, 0.35 + R() * 1, z + 0.336], [0, 0, 1], [0, 1, 0], 0.03 + R() * 0.02, null, { off: 0.004 }); }
  // 4: tyre room
  barrel(-41.0, -29.75, RUSTY); barrel(-40.38, -29.7, ORNG); barrel(-41.55, -30.2, OLIVE); bags(-40.2, -34.55, 0.02, 4, 5);
  // hall
  barrel(-54.55, -29.65, OLIVE); bags(-45.35, -29.62 + 0.15, 0, 1, 1); ammoBox(M4(-46.7, 0, -36.0, 1.5)); mattress(-46.76, 0.4, -33.0, Math.PI / 2, 1.4);
  // 5: classroom
  table(-49.4, -38.6, 1.5, 1.2, 0.6); table(-48.0, -40.45, 0.02, 1.2, 0.6); chair(-50.3, -38.3, 1.9, true); chair(-54.3, -37.7, 1.3); chair(-52.4, -36.9, 0.5, true); shelf(-54.72, -38.9, Math.PI / 2, 1.4);
  // 6: workshop
  table(-51.0, -35.75, 0, 1.9, 0.62); barrel(-54.5, -32.1, BLUE); barrel(-54.55, -32.75, RUSTY); crate(-54.5, -34.3, 1.57, 1.0, 0.5, 0.55); crate(-52.0, -31.62, 0.03, 1.1, 0.46, 0.5); ammoBox(M4(-51.6, 0.77, -35.7, 0.2)); ammoBox(M4(-50.4, 0.77, -35.75, -0.4), [0.9, 0.52, 0.36]);
  // 7: barracks: bunk frames
  const bunk = (x, z, yaw) => { const m = M4(x, 0, z, yaw); for (const a of [-0.96, 0.96]) for (const b of [-0.4, 0.4]) MB(m, B.rust, [a, 0.85, b], [0.04, 1.7, 0.04], [0.62, 0.72, 0.6], { seg: [1, 3, 1] }); for (const y of [0.42, 1.25]) { for (const b of [-0.4, 0.4]) MB(m, B.rust, [0, y, b], [1.92, 0.045, 0.03], [0.62, 0.72, 0.6]); for (const a of [-0.96, 0.96]) MB(m, B.rust, [a, y, 0], [0.03, 0.045, 0.8], [0.62, 0.72, 0.6]); MB(m, B.ply, [0, y + 0.02, 0], [1.88, 0.01, 0.76], OLD); pad(m, 0, y + 0.1, 0, 1.86, 0.17, 0.76, y > 1 ? [0.6, 0.62, 0.54] : [1.15, 1.06, 0.9]); } col(x, 0.85, z, 0.98, 0.85, 0.42, yaw); };
  bunk(-54.4, -24.6, Math.PI / 2); bunk(-51.6, -22.55, 0); chair(-49.6, -24.9, 2.2, true); crate(-54.6, -27.6, 1.55, 0.9, 0.42, 0.5);
  // 8: exit
  barrel(-47.95, -22.5, ORNG); barrel(-47.3, -22.45, OLIVE); bags(-45.55, -28.85, 0, 3, 6); crate(-44.6, -22.55, 0.02, 1.0, 0.5, 0.55);

  // ---------------------------------------------------------------- overhead: joists, tarp, sheet roof, catwalk
  const joist = (x0, x1, z) => stud([(x0 + x1) / 2, H + 0.05, z], [x1 - x0 + 0.2, 0.089, ST], [0.95, 0.86, 0.72]);
  for (const z of [-33.8, -32.6, -31.4, -30.2]) joist(-36.9, -32, z); for (const z of [-40, -38.8, -37.6, -36.4]) joist(-36.9, -32, z); for (const z of [-39.6, -37.9, -36.5]) joist(-45, -38.5, z); for (const z of [-40.2, -38.6, -37.2, -35.2, -33.8, -32.4, -31.0, -29.9]) joist(-47, -45, z); for (const z of [-39.9, -38.2]) joist(-55, -47, z);
  const sheet = (x0, x1, z0, z1, y, sag, tint, holes = 0, b = B.canvas) => { const nx = 14, nz = 14, base = b.p.length / 3, f = (s, t) => y - sag * (1 - (2 * ((s * 4) % 1) - 1) ** 2) * 0.5 - sag * Math.sin(Math.PI * s) * Math.sin(Math.PI * t) + fbm2(s * 5, t * 5, 2, 8) * 0.05; const e = 0.01; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const s = i / nx, t = j / nz, dx = (f(s + e, t) - f(s - e, t)) / (2 * e * (x1 - x0)), dz = (f(s, t + e) - f(s, t - e)) / (2 * e * (z1 - z0)), l = Math.hypot(dx, 1, dz); b.vert(x0 + (x1 - x0) * s, f(s, t), z0 + (z1 - z0) * t, -dx / l, 1 / l, -dz / l, s * (x1 - x0), t * (z1 - z0), tint, 0); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if ((i * 7 + j * 13) % 97 < holes) continue; const a = base + j * (nx + 1) + i, c = a + nx + 1; b.i.push(a, c, a + 1, a + 1, c, c + 1); } };
  sheet(-37.0, -33.6, -41.1, -36.0, H + 0.14, 0.12, [0.8, 0.84, 0.7], 3); sheet(-45.2, -38.4, -34.7, -31.4, H + 0.3, 0.5, [1, 1, 1], 0, B.net); sheet(-48.6, -45.4, -29.3, -21.9, H + 0.16, 0.22, [0.7, 0.72, 0.6], 4); sheet(-55.2, -51.1, -41.1, -36.0, H + 0.13, 0.18, [0.82, 0.8, 0.7], 3); sheet(-52.7, -48.3, -25.8, -21.9, H + 0.12, 0.2, [0.75, 0.76, 0.64], 2); sheet(-55.1, -51.3, -36.3, -31.1, H + 0.12, 0.2, [0.92, 0.9, 0.78], 2);
  { // loose sheets over the short leg of the hall
    const roofW = (x0, x1, t, tilt) => { const seg = Math.round((x1 - x0) / 0.0125), k = Math.PI * 2 / 0.1, b = B.corr, base = b.p.length / 3; for (let j = 0; j <= 2; j++) for (let i = 0; i <= seg; i++) { const x = x0 + (x1 - x0) * i / seg, z = -31.45 + j * 1.25, d = 0.009 * k * Math.cos(x * k), l = Math.hypot(1, d); b.vert(x, H + 0.05 + tilt * j * 0.02 + 0.009 * Math.sin(x * k), z, -d / l, 1 / l, 0, x, z, t, 0); } for (let j = 0; j < 2; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, c = a + seg + 1; b.i.push(a, c, a + 1, a + 1, c, c + 1); } };
    roofW(-55.1, -54.2, CORR[3], 1); roofW(-54.25, -53.35, CORR[0], 0); roofW(-53.4, -52.5, CORR[1], 2); roofW(-50.6, -49.7, CORR[5], 0); roofW(-49.75, -48.85, CORR[2], 1);
  }
  const DK = 2.86, plank = (c, s, t = [0.9, 0.84, 0.74]) => B.stud.box(c, s, { tint: wear(t, 0.2), shade: 0 });
  const deck = (x0, x1, z0, z1) => { const alongX = x1 - x0 > z1 - z0, L = alongX ? x1 - x0 : z1 - z0, W2 = alongX ? z1 - z0 : x1 - x0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, n = Math.round(L / 0.235); for (let i = 0; i < n; i++) { if (R() < 0.045) continue; const u = (i + 0.5) / n * L, j = (R() - 0.5) * 0.03, w = L / n - 0.014; plank(alongX ? [x0 + u, DK - 0.019, cz + j] : [cx + j, DK - 0.019, z0 + u], alongX ? [w, 0.038, W2 + 0.04] : [W2 + 0.04, 0.038, w]); }
    for (const s of [-1, 1]) plank(alongX ? [cx, DK - 0.11, cz + s * (W2 / 2 - 0.05)] : [cx + s * (W2 / 2 - 0.05), DK - 0.11, cz], alongX ? [L, 0.14, 0.045] : [0.045, 0.14, L]); col(cx, DK - 0.09, cz, (x1 - x0) / 2, 0.09, (z1 - z0) / 2); };
  const rail = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0), m = M4((x0 + x1) / 2, DK, (z0 + z1) / 2, yaw), n = Math.max(1, Math.round(L / 1.5)); for (let i = 0; i <= n; i++) MB(m, B.stud, [-L / 2 + L * i / n, 0.45, 0], [0.045, 1.22, 0.07], PINE, { shade: 0 }); for (const y of [0.55, 1.05]) MB(m, B.stud, [0, y, 0.045], [L + 0.1, 0.09, 0.022], PINE, { shade: 0 }); MB(m, B.stud, [0, 0.07, 0.045], [L + 0.1, 0.12, 0.022], OLD, { shade: 0 }); col((x0 + x1) / 2, DK + 0.55, (z0 + z1) / 2, L / 2, 0.55, 0.04, yaw); };
  const X0 = -38.27, X1 = -37.13; deck(X0, X1, -41.0, -28.0); deck(-51.0, X0, -35.85, -34.75);
  rail(X1, -41.0, X1, -29.05); rail(X0, -41.0, X0, -35.9); rail(X0, -34.7, X0, -28.0); rail(X0, -41.0, X1, -41.0); rail(X0, -35.85, -51.0, -35.85); rail(X0, -34.75, -51.0, -34.75); rail(-51.0, -35.85, -51.0, -34.75);
  const post = (x, z) => { stud([x, (DK - 0.04) / 2, z], [0.089, DK - 0.04, 0.089], [0.95, 0.86, 0.72]); };
  for (const z of [-28.1]) { post(X0 + 0.05, z); post(X1 - 0.05, z); col(X0 + 0.05, 1.4, z, 0.05, 1.4, 0.05); col(X1 - 0.05, 1.4, z, 0.05, 1.4, 0.05); } for (const z of [-40.85, -36.1, -34.1, -29.4]) { stud([X0 - 0.13, 2.66, z], [0.089, 0.3, 0.089]); stud([X1 + 0.17, 2.66, z], [0.089, 0.3, 0.089]); stud([(X0 + X1) / 2, 2.6, z], [1.7, 0.12, 0.045]); } for (const x of [-45, -47, -50.9]) for (const z of [-35.75, -34.85]) { if (x === -50.9) { post(x, z); col(x, 1.4, z, 0.05, 1.4, 0.05); } else stud([x, 2.66, z], [0.089, 0.3, 0.089]); }
  { // stairs up the outside of the front wall, climbing west
    const n = 15, rise = DK / n, run = 0.27, xb = X1 + (n - 1) * run; for (let i = 0; i < n - 1; i++) { const x = xb - (i + 0.5) * run, y = rise * (i + 1); plank([x, y - 0.02, -28.55], [run + 0.02, 0.04, 0.98], [1, 0.92, 0.8]); col(x, y / 2, -28.55, run / 2, y / 2, 0.5); col(x, (y + 1.05) / 2, -28.0, run / 2, (y + 1.05) / 2, 0.03); }
    const L = Math.hypot(xb - X1, DK), a = Math.atan2(DK, xb - X1), mx = (xb + X1) / 2; for (const z of [-29.06, -28.04]) { const m = new THREE.Matrix4().makeRotationZ(-a).setPosition(mx + 0.12, DK / 2 - 0.09, z); MB(m, B.stud, [0, 0, 0], [L + 0.1, 0.24, 0.04], [0.9, 0.84, 0.72], { shade: 0.6 }); } const m = new THREE.Matrix4().makeRotationZ(-a).setPosition(mx, DK / 2 + 1.02, -28.0); MB(m, B.stud, [0, 0, 0], [L, 0.09, 0.03], PINE, { shade: 0 }); for (let i = 0; i < 4; i++) { const x = xb - 0.2 - i * 1.15, y = (xb - x) / (xb - X1) * DK; stud([x, y + 0.45, -28.0], [0.045, 1.15, 0.07]); }
  }
  B.ply.box([-37.7, DK + 0.72, -27.95], [1.0, 0.42, 0.012], { tint: [1.25, 1.2, 1.1], shade: 0 }); decal.at('noup', [-37.7, DK + 0.72, -27.944], [0, 0, 1], [0, 1, 0], 0.94, 0.37);
  // ragged canvas hung from the mostik
  { const b = B.canvas, drop = (x0, x1, z, h, t) => { const n = 26, base = b.p.length / 3; for (let j = 0; j <= 6; j++) for (let i = 0; i <= n; i++) { const s = i / n, q = j / 6, x = x0 + (x1 - x0) * s, w = Math.sin(s * 21 + Math.sin(s * 9)) * 0.05 * (0.25 + q), dw = Math.cos(s * 21 + Math.sin(s * 9)) * 21 * 0.05 * (0.25 + q) / (x1 - x0), l = Math.hypot(1, dw), hh = h * (0.9 + 0.12 * Math.sin(s * 47)); b.vert(x, DK + 1.02 - q * hh, z + w, -dw / l, 0, 1 / l, x, q * h, t, 0); } for (let j = 0; j < 6; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, c = a + n + 1; b.i.push(a, c, a + 1, a + 1, c, c + 1); } }; drop(-44.6, -41.2, -34.69, 1.0, [0.95, 0.95, 0.8]); drop(-50.8, -48.7, -34.69, 0.95, [0.7, 0.75, 0.62]); }

  // ---------------------------------------------------------------- outside: sign, start box, spares
  { const sx = -30.9, sz = -34.6; for (const z of [sz - 0.75, sz + 0.75]) { stud([sx, 1.1, z], [0.07, 2.2, 0.07]); } B.ply.box([sx + 0.05, 1.55, sz], [0.018, 1.06, 1.64], { tint: [1.2, 1.15, 1.05], shade: 0.3 }); decal.at('sign', [sx + 0.06, 1.55, sz], [1, 0, 0], [0, 1, 0], 1.6, 1.018); col(sx, 1, sz, 0.06, 1, 0.8);
    decal.at('in', [-31.92, 2.29, -32], [1, 0, 0], [0, 1, 0], 0.62, 0.25, { off: 0.006 }); B.ply.box([-31.915, 1.75, -30.35], [0.012, 0.44, 0.86], { tint: [1, 1, 1] }); decal.at('warn', [-31.909, 1.75, -30.35], [1, 0, 0], [0, 1, 0], 0.84, 0.42); }
  table(-31.3, -36.6, Math.PI / 2, 1.5, 0.65); ammoBox(M4(-31.3, 0.77, -36.2, 1.4)); ammoBox(M4(-31.25, 0.77, -36.75, 1.7), [0.6, 0.62, 0.48]);
  for (let i = 0; i < 7; i++) B.ply.box([-40.2 + (R() - 0.5) * 0.05, 0.16 + i * 0.019, -26.6 + (R() - 0.5) * 0.05], [1.22, 0.018, 2.44], { tint: wear([1.35, 1.24, 1.04], 0.06), shade: 0.2 }); pallet(M4(-40.2, 0, -26.1)); pallet(M4(-40.2, 0, -27.1)); col(-40.2, 0.15, -26.6, 0.61, 0.15, 1.22); for (let i = 0; i < 7; i++) pallet(M4(-40.4, i * 0.146, -23.6, (R() - 0.5) * 0.12)); col(-40.4, 0.51, -23.6, 0.6, 0.51, 0.4); barrel(-41.3, -24.1, RUSTY); barrel(-31.2, -29.0, ORNG); for (let i = 0; i < 9; i++) B.stud.box([-38.2 + (i % 5) * 0.12, 0.06 + Math.floor(i / 5) * 0.05, -24.4], [0.089, 0.038, 3.2], { tint: wear(PINE) });
  // spent boards leaning by the exit
  for (let i = 0; i < 5; i++) B.card.box([0, 0.38, 0], [0.46, 0.76, 0.005], { m: M4(-41.72 + i * 0.035, 0, -23.2 + i * 0.09, Math.PI / 2 + 0.05 * i, -0.24), tint: wear([1, 0.95, 0.85]) });
  // ---------------------------------------------------------------- earth: bullet-catching berm on the west and north
  const bermH = (x, z) => { const a = Math.hypot(x + 60.2, Math.max(0, z + 17.5, -46.2 - z)), b = Math.hypot(z + 46.2, Math.max(0, x + 33.5, -60.2 - x)), d = Math.min(a, b) + fbm2(x * 0.4, z * 0.4, 2, 6) * 0.9; return 2.75 * smooth(1 - d / 3.5) * (1 + fbm2(x * 0.8, z * 0.8, 3, 40) * 0.2) - 0.07; };
  { const b = B.berm, x0 = -64, z0 = -50, s = 0.4, nx = 88, nz = 90, id = new Map(), vert = (i, j) => { const k = i * 1000 + j; if (!id.has(k)) { const x = x0 + i * s, z = z0 + j * s, h = bermH(x, z), e = 0.2, dx = (bermH(x + e, z) - bermH(x - e, z)) / (2 * e), dz = (bermH(x, z + e) - bermH(x, z - e)) / (2 * e), l = Math.hypot(dx, 1, dz), t = 0.86 + fbm2(x * 0.7, z * 0.7, 3, 14) * 0.5; id.set(k, b.p.length / 3); b.vert(x, world.groundHeight(x, z) + h, z, -dx / l, 1 / l, -dz / l, x, z, [t, t * 0.97, t * 0.92], 0); } return id.get(k); };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * s, z = z0 + j * s; if (Math.max(bermH(x, z), bermH(x + s, z), bermH(x, z + s), bermH(x + s, z + s)) < 0) continue; const a = vert(i, j), c = vert(i, j + 1), d = vert(i + 1, j + 1), e = vert(i + 1, j); b.i.push(a, c, d, a, d, e); }
    col(-60.2, 1, -31.8, 1.9, 1, 15); col(-46.8, 1, -46.2, 14.5, 1, 1.9); for (const [q, h] of [[2.4, 0.32], [2.15, 0.62]]) { col(-60.2, h / 2, -31.8, q, h / 2, 15.3); col(-46.8, h / 2, -46.2, 14.8, h / 2, q); } /* the foot of the berm is a slope: two steps */ for (let i = 0; i < 19; i++) { addTyre(-57.35 + (R() - 0.5) * 0.1, 0.2 + R() * 0.05, -19 - i * 1.15, Math.PI / 2 - 0.4 + R() * 0.2); addTyre(-54.5 + i * 1.15, 0.2, -43.45 + (R() - 0.5) * 0.1, Math.PI / 2 - 0.35); } }
  tyre.count = ti; tyre.castShadow = tyre.receiveShadow = true; tyre.name = 'kh-tyres'; root.add(tyre); tyre.computeBoundingSphere(); world.addShootable(tyre, { surface: 'rubber', thickness: 0.25 });

  // ---------------------------------------------------------------- floor
  { const x0 = -56.2, x1 = -29.4, z0 = -42.2, z1 = -20.8, s = 0.24, nx = Math.round((x1 - x0) / s), nz = Math.round((z1 - z0) / s), p = [], n = [], u = [], c = [], idx = [], nrm = new THREE.Vector3();
    const wallD = (x, z) => { let d = 9; for (const w of WALLS) { const a = w.ax === 'x' ? x : z, b = w.ax === 'x' ? z : x; if (w.open.some((o) => !o.y0 && Math.abs(a - o.c) < o.w / 2)) continue; d = Math.min(d, Math.hypot(Math.max(0, w.from - a, a - w.to), b - w.at)); } return d; }, hf = (x, z) => world.groundHeight(x, z) + 0.018 + fbm2(x * 0.9, z * 0.9, 3, 51) * 0.02;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, d = wallD(x, z), e = 0.1, y = hf(x, z), edge = Math.min(x - x0, x1 - x, z - z0, z1 - z) + fbm2(x, z, 2, 3) * 0.5, ao = 0.5 + 0.5 * smooth(invLerp(0.02, 0.7, d)), wet = smooth(invLerp(0.02, 0.3, fbm2(x * 0.35, z * 0.35, 3, 61))), dust = 1 + fbm2(x * 1.4, z * 1.4, 3, 9) * 0.28, t = ao * dust * (1.12 - wet * 0.36);
      nrm.set(hf(x - e, z) - hf(x + e, z), 2 * e, hf(x, z - e) - hf(x, z + e)).normalize(); p.push(x, y, z); n.push(nrm.x, nrm.y, nrm.z); u.push(x, z); c.push(t * 1.02, t * 0.98, t * 0.92, smooth(invLerp(0.02, 0.8, edge))); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, tinted('dirt', { transparent: true, polygonOffset: true, polygonOffsetFactor: -1 })); m.receiveShadow = true; m.renderOrder = -1; m.name = 'kh-floor'; root.add(m); world.addShootable(m, { surface: 'dirt' });
    const gy = (x, z) => hf(x, z), flat = (x, z, w, d, yaw, tint, b = B.stud, h = 0.02) => b.box([0, 0, 0], [w, h, d], { m: M4(x, gy(x, z) + h * 0.3, z, yaw, (R() - 0.5) * 0.02), tint: wear(tint, 0.2), shade: 0 });
    // duckboards where the mud is worst
    for (const [x, z, yaw, k] of [[-32.6, -32, 0, 3], [-37.7, -33.6, Math.PI / 2, 4], [-46, -34.0, Math.PI / 2, 4], [-51.4, -30.2, 0, 3], [-41.5, -25.6, 0, 3]]) for (let i = 0; i < k; i++) { const o = (i - (k - 1) / 2) * 1.02, cx = x + Math.cos(yaw) * o, cz = z - Math.sin(yaw) * o, m = M4(cx, gy(cx, cz) - 0.004, cz, yaw + (R() - 0.5) * 0.06); for (let q = 0; q < 8; q++) if (R() > 0.06) MB(m, B.stud, [-0.44 + q * 0.125, 0.032, 0], [0.1, 0.02, 0.8], [0.66, 0.6, 0.52], { shade: 0 }); }
    // cardboard, splinters, tape
    for (let i = 0; i < 420; i++) { const r = R.pick(ROOMS), x = R.range(r.x[0] + 0.15, r.x[1] - 0.15), z = R.range(r.z[0] + 0.15, r.z[1] - 0.15), q = R(); if (q < 0.14) flat(x, z, 0.1 + R() * 0.24, 0.08 + R() * 0.2, R() * 6, [0.95, 0.88, 0.76], B.litter, 0.005); else flat(x, z, 0.012 + R() * 0.014, 0.05 + R() * 0.17, R() * 6, [1.7, 1.55, 1.2], B.stud, 0.006); }
    for (let i = 0; i < 46; i++) { const r = R.pick(ROOMS), x = R.range(r.x[0] + 0.3, r.x[1] - 0.3), z = R.range(r.z[0] + 0.3, r.z[1] - 0.3), a = R() * 6.28; for (const s of [-1, 1]) decal.at('boot', [x + Math.cos(a) * 0.1 * s + Math.sin(a) * 0.3 * s, gy(x, z) + 0.004, z + Math.sin(a) * 0.1 * s - Math.cos(a) * 0.3 * s], [0, 1, 0], [Math.sin(a), 0, -Math.cos(a)], 0.11, null, { off: 0.004 }); }
    // brass: thick by the doorways, thin elsewhere
    const cg = new THREE.CylinderGeometry(0.0047, 0.0049, 0.034, 8, 1, false); cg.rotateX(Math.PI / 2); const cm = new THREE.MeshStandardMaterial({ color: '#a8843c', metalness: 0.9, roughness: 0.42 }), cn = 2400, cs = new THREE.InstancedMesh(cg, cm, cn), doors = WALLS.flatMap((w) => w.open.filter((o) => !o.y0).map((o) => wp(w, o.c, 0, 0))), cc = new THREE.Color();
    for (let i = 0; i < cn; i++) { let x, z; if (i < 1900) { const q = R.pick(doors); x = q[0] + R.gauss() * 0.75; z = q[2] + R.gauss() * 0.75; } else { const r = R.pick(ROOMS); x = R.range(...r.x); z = R.range(...r.z); } const v = 0.45 + R() * 0.7; cs.setMatrixAt(i, M4(x, gy(x, z) + 0.004, z, R() * 6.28, (R() - 0.5) * 0.2, 0, R() < 0.35 ? 0.72 : 1)); cs.setColorAt(i, cc.setRGB(v, v * 0.92, v * 0.8)); } cs.receiveShadow = true; cs.name = 'kh-brass'; root.add(cs);
  }

  // ---------------------------------------------------------------- light: chem sticks and two work lamps
  const chem = { g: '#6dff3a', o: '#ff7a1c', r: '#ff2a1a' }, sticks = [['g', -31.88, 1.35, -31.3], ['g', -36.82, 1.2, -31.25], ['o', -34.0, 0.03, -34.6, 1], ['g', -38.42, 1.5, -36.9], ['r', -37.2, 0.03, -40.2, 1], ['g', -38.42, 1.3, -31.9], ['o', -43.9, 0.03, -31.6, 1], ['g', -45.08, 1.45, -39.65], ['g', -46.92, 1.4, -36.65], ['r', -46.5, 0.03, -40.2, 1], ['o', -51.0, 0.03, -38.3, 1], ['g', -52.85, 1.4, -36.28], ['g', -48.3, 1.4, -31.28], ['r', -54.2, 0.03, -29.9, 1], ['g', -52.15, 1.4, -29.28], ['o', -51.9, 0.03, -25.2, 1], ['g', -48.48, 1.45, -27.65], ['g', -42.08, 1.45, -26.35], ['o', -45.8, 0.03, -24.6, 1]];
  const emis = {}, stickGeo = new THREE.CapsuleGeometry(0.0085, 0.125, 4, 8), nrmOf = (x, z) => { for (const w of WALLS) { const a = w.ax === 'x' ? x : z, b = w.ax === 'x' ? z : x; if (a > w.from && a < w.to && Math.abs(Math.abs(b - w.at) - 0.08) < 0.03) return [w, Math.sign(b - w.at)]; } return null; };
  for (const [k, c] of Object.entries(chem)) { const L = sticks.filter((s) => s[0] === k), m = new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(0.55), emissive: c, emissiveIntensity: 0.4, roughness: 0.35 }); emis[k] = m; const im = new THREE.InstancedMesh(stickGeo, m, L.length); L.forEach(([, x, y, z, f], i) => { const cl = new THREE.Color(c), t = [cl.r, cl.g, cl.b]; im.setMatrixAt(i, M4(x, y, z, R() * 6, f ? Math.PI / 2 : (R() - 0.5) * 0.16, 0)); if (f) glow.at('glow', [x, 0.05, z], [0, 1, 0], [0, 0, 1], 1.7, 1.7, { tint: t }); else { const q = nrmOf(x, z); if (q) { const u = q[0].ax === 'x' ? x : z, dir = q[0].ax === 'x' ? q[1] : -q[1], reach = (g) => { let l = 0; while (l < 0.55 && onWall(q[0], u + g * dir * l, y)) l += 0.01; return l / 0.55; }; glow.at('glow', wp(q[0], q[0].ax === 'x' ? x : z, y, q[1] * (FACE + 0.003)), wn(q[0], q[1]), [0, 1, 0], 1.1, 1.3, { tint: t, clip: [-reach(-1), reach(1)] }); } B.bare.box([x, y + 0.13, z], [0.002, 0.13, 0.002], { tint: [0.3, 0.3, 0.3], shade: 0 }); } }); im.name = 'kh-chem-' + k; root.add(im); }
  const lampMat = new THREE.MeshStandardMaterial({ color: '#d8d4c4', emissive: '#ffd9a0', emissiveIntensity: 0, roughness: 0.4 }), lamps = [];
  const workLamp = (x, y, z, yaw, tripod) => { const m = M4(x, y, z, yaw, 0.22), h = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.006), lampMat); h.applyMatrix4(m.clone().multiply(M4(0, 0, 0.036))); root.add(h); MB(m, B.barrel, [0, 0, 0], [0.25, 0.18, 0.06], [2.4, 1.7, 0.4], { shade: 0 }); for (let i = 0; i < 5; i++) MB(m, B.bare, [0, 0, -0.04], [0.22 - i * 0.004, 0.012, 0.03 + i * 0.001], [0.4, 0.4, 0.4], { shade: 0 }); for (const s of [-1, 1]) MB(m, B.bare, [s * 0.135, -0.05, 0], [0.012, 0.14, 0.02], [0.5, 0.5, 0.5], { shade: 0 });
    if (tripod) { MB(M4(x, 0, z), B.rust, [0, y / 2 + 0.05, -0.0], [0.028, y - 0.1, 0.028], [0.7, 0.7, 0.4]); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; MB(M4(x + Math.cos(a) * 0.19, 0.3, z + Math.sin(a) * 0.19, -a, 0, 0.6), B.rust, [0, 0, 0], [0.022, 0.72, 0.022], [0.7, 0.7, 0.4]); } col(x, 0.8, z, 0.15, 0.8, 0.15); }
    const l = new THREE.PointLight('#ffd3a0', 0, 7.5, 2); l.position.set(x + Math.sin(yaw) * 0.25, y - 0.02, z + Math.cos(yaw) * 0.25); l.layers.enable(1); root.add(l); lamps.push(l); };
  workLamp(-39.75, 1.72, -40.5, -0.65, true); workLamp(-46.86, 2.08, -31.45, 1.25, false);

  // ---------------------------------------------------------------- target stands, meshes
  const stand = (m, mode, side) => { if (mode === 'static') { for (const x of [-0.14, 0.14]) { MB(m, B.stud, [x, 0.03, 0], [0.045, 0.06, 0.62], PINE); MB(m, B.stud, [x + 0.034, 0.1, -0.012], [0.02, 0.16, 0.07], PINE); } MB(m, B.stud, [0, 0.03, 0.2], [0.34, 0.04, 0.045], PINE); pad(m, 0, 0.11, -0.2, 0.42, 0.13, 0.22, [1, 0.97, 0.9], 0, B.bag); } else { MB(m, B.rust, [0, 0.02, -0.02], [0.52, 0.03, 0.34], [0.7, 0.72, 0.62]); MB(m, B.barrel, [mode === 'swing' ? 0.25 * side : 0, 0.09, -0.1], [0.16, 0.12, 0.14], [0.6, 0.64, 0.5]); if (mode === 'swing') MB(m, B.rust, [0.27 * side, 0.6, -0.02], [0.03, 1.2, 0.03], [0.7, 0.72, 0.62], { seg: [1, 3, 1] }); else for (const s of [-1, 1]) MB(m, B.rust, [s * 0.2, 0.09, 0], [0.02, 0.12, 0.05], [0.7, 0.72, 0.62]); pad(m, -0.1, 0.1, -0.2, 0.4, 0.13, 0.2, [1, 0.97, 0.9], 0, B.bag); } };
  const sounds = makeSounds(ctx), targets = createHouseTargets(ctx, TARGETS, { root, stand }, { sound: sounds.play });

  for (const [k, b] of Object.entries(B)) { b.build(world, root, { cast: k !== 'litter' }); if (k === 'berm' || k === 'ply') await new Promise((r) => setTimeout(r)); }
  const dmat = new THREE.MeshStandardMaterial({ map: atlas.tex, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); decal.build(root, dmat, 'kh-decals');
  const gmat = new THREE.MeshBasicMaterial({ map: atlas.tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3, fog: false }), glowMesh = glow.build(root, gmat, 'kh-glow'); glowMesh.visible = false;

  // a neutralised board topples until it lies down or leans on whatever is behind it
  { const o = new THREE.Vector3(), d = new THREE.Vector3(); for (const t of targets) { let m = 2; d.copy(t.facing).negate(); for (const y of [0.5, 1.0, 1.45]) for (const s of [-0.2, 0.2]) { o.set(t.position.x - d.z * s, y, t.position.z + d.x * s); const h = world.raycast(o, d, 2, (q) => q.name.startsWith('kh-') && !q.name.startsWith('kh-target')); if (h) m = Math.min(m, h.distance * 1.5 / Math.max(y, 1)); } t.fallMax = Math.asin(clamp((m - 0.05) / 1.55, 0.12, 1)) - (m > 1.6 ? 0.04 : 0); } }

  // ---------------------------------------------------------------- the door into room 3
  const door = makeDoor(ctx, root, byId.corrW, atlas, sounds);

  // ---------------------------------------------------------------- what is drawn from afar: the shell; the rooms appear as you come up to them
  { const lod = lodOf(ctx), box = new THREE.Box3().setFromObject(root.getObjectByName('kh-ply')), list = []; root.traverse((o) => { if (o.isMesh && !o.parent.name.startsWith('kh-target')) list.push(o); });
    for (const m of list) { const k = m.name.split('-')[1]; if (k === 'tyres') lod.add(m, { box, low: tyreGeo(9), lowAt: 6, shadow: 40 }); else lod.add(m, { box, ...(RULES[k] ?? (/^kh-door$|^$/.test(m.name) ? RULES.target : {})) }); } }

  // ---------------------------------------------------------------- runtime
  const house = {
    rooms: ROOMS, start: { x: -30.3, z: -32, yaw: Math.PI / 2 }, targets, door, active: false, room: null,
    roomAt(x, z) { for (const r of ROOMS) if (x > r.x[0] && x < r.x[1] && z > r.z[0] && z < r.z[1]) return r; return null; },
    reset() { for (const t of targets) t.reset(); if (!ctx.net?.active) door.reset(); },
    begin() { house.reset(); house.active = true; }, end() { house.active = false; },
  };
  ctx.killhouse = house; let registered = false, look = null;
  world.onUpdate((dt) => {
    if (!registered && ctx.targets) { registered = true; registerKillhouseTargets(ctx, ctx.targets); }
    const p = ctx.player?.position; if (p) { const r = p.y < 1.5 ? house.roomAt(p.x, p.z) : null; if (r !== house.room) { house.room = r; ctx.bus.emit('killhouse:room', { room: r }); } }
    const id = house.room?.id; for (const t of targets) t.update(dt, t.room === id); door.update(dt);
    const key = ctx.env?.preset; if (key !== look) { look = key; const k = { night: 1, dusk: 0.75, golden: 0.12 }[key] ?? 0, d = Math.max(k, 0.0); for (const l of lamps) l.intensity = 6 * d; lampMat.emissiveIntensity = 3.5 * d; for (const m of Object.values(emis)) m.emissiveIntensity = 0.45 + 0.5 * d; gmat.opacity = 0.055 * d; glowMesh.visible = d > 0; }
  });
  return house;
}
/** Adds the house targets to the shared registry. Safe to call more than once. */
export function registerKillhouseTargets(ctx, T) { if (!T || !ctx.killhouse) return []; for (const t of ctx.killhouse.targets) if (!T.list.includes(t)) T.add(t); return ctx.killhouse.targets; }

function makeDoor(ctx, root, w, atlas, sounds) {
  const o = w.open.find((q) => q.closed), W0 = o.w - 0.05, hz = o.c - o.w / 2 + 0.022, pivot = new THREE.Group(); pivot.position.set(w.at, 0, hz);
  const b = new Bucket('door', tinted('plywood'), null); b.box([0, 1.055, W0 / 2], [0.036, 2.05, W0], { tint: [0.74, 0.86, 0.72], seg: [1, 7, 2], grain: 'y' }); for (const y of [0.32, 1.05, 1.78]) for (const s of [-1, 1]) b.box([s * 0.025, y, W0 / 2], [0.014, 0.12, W0 - 0.04], { tint: [0.62, 0.7, 0.58] });
  const mesh = b.build(ctx.world, root); root.remove(mesh); pivot.add(mesh); root.add(pivot); ctx.world.addShootable(mesh, { surface: 'wood', thickness: 0.036 });
  const d = new Decals(atlas), R = rng(8); for (let i = 0; i < 34; i++) for (const s of [-1, 1]) d.at('pock' + R.int(0, 7), [s * 0.018, 0.75 + R() * 1.0, W0 * (0.3 + R() * 0.6)], [s, 0, 0], [0, 1, 0], 0.04 + R() * 0.025, null, { off: 0.0165 * +(R() < 0) + 0.002 }); d.at('boot', [0.018, 0.86, W0 * 0.72], [1, 0, 0], [0, 1, 0], 0.115, null, { rot: 0.25, off: 0.0024 }); d.at('boot', [0.018, 0.78, W0 * 0.6], [1, 0, 0], [0, 1, 0], 0.115, null, { rot: -0.3, off: 0.0024 });
  d.build(pivot, new THREE.MeshStandardMaterial({ map: atlas.tex, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2 }), 'kh-door-decals');
  const steel = new THREE.MeshStandardMaterial({ color: '#4b4a46', metalness: 0.75, roughness: 0.5 }); for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 8, 18, Math.PI), steel); h.rotation.set(0, s > 0 ? 0 : Math.PI, -Math.PI / 2); h.position.set(s * 0.03, 1.02, W0 - 0.1); h.castShadow = true; pivot.add(h); } for (const y of [0.32, 1.78]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.11, 10), steel); h.position.set(0.026, y, 0.0); pivot.add(h); }
  const collider = ctx.world.addCollider({ door: true, center: [w.at, 1.05, o.c], half: [0.05, 1.05, o.w / 2], yaw: 0 }), pos = new THREE.Vector3(w.at, 1.1, o.c); let a = 0, v = 0, goal = 0, hinted = false;
  const door = { position: pos, get open() { return Math.abs(goal) > 0.1; }, set(dir, kick = 0, remote = false) {
      if (remote && dir === Math.sign(goal)) return;
      if (!remote && ctx.net?.active) ctx.bus.emit('door:request', { open: !!dir });
      goal = dir * 1.72; v += dir * (2.2 + kick); sounds.play(kick > 1 ? 'kick' : dir ? 'creak' : 'shut', pos); ctx.bus.emit('killhouse:door', { open: dir !== 0, pos }); }, reset() { a = v = goal = 0; pivot.rotation.y = 0; collider.off = false; },
    update(dt) {
      const p = ctx.player; if (p && p.position.y < 1.5) { const dx = p.position.x - w.at, dz = p.position.z - o.c, near = Math.abs(dz) < 0.75 && Math.abs(dx) < 1.9, dir = dx > 0 ? 1 : -1;
        if (near && !door.open) { const fx = -Math.sin(p.yaw), facing = fx * -dir > 0.35; if (facing && !hinted) { hinted = true; ctx.bus.emit('toast', { text: 'G: открыть дверь. Или просто толкните её', kind: 'hint' }); } if (facing && ctx.input.pressed('interact')) door.set(dir); else if (Math.abs(dx) < 0.62 && facing && ctx.input.held('forward')) door.set(dir, p.sprinting ? 5 : 1); }
        else if (near && door.open && Math.abs(dx) > 0.7 && ctx.input.pressed('interact')) door.set(0); }
      if (Math.abs(a - goal) + Math.abs(v) < 1e-4) return; const n = Math.ceil(dt * 200) || 1, h = dt / n; for (let i = 0; i < n; i++) { v += ((goal - a) * 26 - v * (goal ? 5.2 : 9)) * h; a += v * h; if (Math.abs(a) > 1.95) { a = Math.sign(a) * 1.95; v *= -0.3; } if (!goal && Math.abs(a) < 0.004 && Math.abs(v) < 0.05) { a = v = 0; } } pivot.rotation.y = -a; collider.off = Math.abs(a) > 0.35 || goal !== 0; } };
  ctx.bus.on('bullet:impact', (h) => { if (h.object === mesh && door.open && h.dir) v += Math.sign(h.dir.x) * -0.35; });
  return door;
}
function makeSounds(ctx) {
  const buf = {}; ctx.audio?.onReady?.(() => { const E = ctx.audio, no = () => Math.random() * 2 - 1; let lp = 0;
    buf.pop = E.render(0.28, (t) => { lp += (no() - lp) * 0.32; return (lp * Math.exp(-t * 26) * 0.9 + Math.sin(6.283 * 178 * t) * Math.exp(-t * 34) * 0.6 + (t > 0.12 ? no() * Math.exp(-(t - 0.12) * 90) * 0.5 : 0)) * 0.7; });
    buf.fall = E.render(0.35, (t) => { lp += (no() - lp) * 0.14; return (lp * 2.2 * Math.exp(-t * 20) + Math.sin(6.283 * (118 - t * 90) * t) * Math.exp(-t * 17) * 0.6) * 0.8; });
    buf.kick = E.render(0.5, (t) => { lp += (no() - lp) * 0.2; return (lp * 2.6 * Math.exp(-t * 16) + Math.sin(6.283 * (86 - t * 40) * t) * Math.exp(-t * 10)) * 0.8; });
    buf.shut = E.render(0.3, (t) => { lp += (no() - lp) * 0.16; return (lp * 2 * Math.exp(-t * 28) + Math.sin(6.283 * 104 * t) * Math.exp(-t * 20)) * 0.7; });
    let ph = 0; buf.creak = E.render(0.7, (t, i, sr) => { const f = 36 + 60 * Math.sin(t * 4.2) + 8 * Math.sin(t * 31); ph += f / sr; const s = Math.exp(-((ph % 1) * 9)) * Math.sin(6.283 * (ph % 1) * 9.3); return s * 0.3 * Math.sin(Math.PI * t / 0.7) + (t < 0.05 ? no() * Math.exp(-t * 80) * 0.4 : 0); }); });
  return { play(kind, pos) { ctx.audio?.play?.(buf[kind], { pos, gain: { pop: 0.7, fall: 0.6, kick: 1, shut: 0.7, creak: 0.55 }[kind] ?? 0.6, rate: 0.93 + Math.random() * 0.14, send: 0.12, ref: 2 }); } };
}
function tyreGeo(seg = 20) { // lying flat, axis +Y; v runs across the section so the bump texture can carry tread and sidewall ribs
  const P = [[0.196, -0.068], [0.205, -0.086], [0.245, -0.099], [0.285, -0.09], [0.306, -0.073], [0.313, -0.03], [0.313, 0.03], [0.306, 0.073], [0.285, 0.09], [0.245, 0.099], [0.205, 0.086], [0.196, 0.068], [0.215, 0.05], [0.215, -0.05], [0.196, -0.068]]; return new THREE.LatheGeometry(P.map((p) => new THREE.Vector2(...p)), seg);
}
function tyreMat() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const g = cv.getContext('2d'), R = rng(3), Y = (v) => 256 * (1 - v); g.fillStyle = '#777'; g.fillRect(0, 0, 1024, 256);
  const v0 = 4 / 14, v1 = 7 / 14; g.fillStyle = '#141414'; g.fillRect(0, Y(v1), 1024, Y(v0) - Y(v1)); g.fillStyle = '#d8d8d8'; const h = (Y(v0) - Y(v1)) / 4; for (let r = 0; r < 4; r++) for (let x = -20; x < 1024; x += 16) { g.save(); g.translate(x + (r % 2) * 8, Y(v1) + r * h + 2); g.transform(1, 0, r % 2 ? 0.35 : -0.35, 1, 0, 0); g.fillRect(0, 0, 11, h - 4); g.restore(); }
  for (const v of [2 / 14, 2.6 / 14, 3.2 / 14, 8.2 / 14, 8.8 / 14, 9.6 / 14]) { g.fillStyle = '#b8b8b8'; g.fillRect(0, Y(v), 1024, 2); } g.fillStyle = '#c4c4c4'; g.font = '700 17px sans-serif'; for (const v of [8.35 / 14, 2.75 / 14]) for (let x = 30; x < 1024; x += 256) g.fillText('ШИНА  175/70 R13', x, Y(v) - 3);
  const bump = new THREE.CanvasTexture(cv); bump.wrapS = THREE.RepeatWrapping; bump.anisotropy = 4;
  const c2 = document.createElement('canvas'); c2.width = 512; c2.height = 128; const q = c2.getContext('2d'); q.fillStyle = '#35332f'; q.fillRect(0, 0, 512, 128); for (let i = 0; i < 1500; i++) { q.fillStyle = `rgba(${R() < 0.6 ? '112,96,74' : '14,14,14'},${R() * 0.22})`; q.beginPath(); q.ellipse(R() * 512, R() * 128, R() * 16, R() * 5, 0, 0, 7); q.fill(); } const map = new THREE.CanvasTexture(c2); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, roughness: 0.88 });
}
