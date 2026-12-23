import { D } from './awm-dims.js';
import { fluted, sector, sculpt, worn } from './awm-geo.js';
const DEG = Math.PI / 180, tone = '#d4d1c4';

export function buildReceiver({ K, M, part }) {
  const p = part('body'), w = D.REC_W / 2, t = D.REC_TOP, b = D.REC_BOT, [pz0, pz1, py0, py1] = D.PORT;
  const cross = [[-w, b, 0.001], [w, b, 0.001], [w, 0.0095, 0.002], [0.0105, t, 0.002], [-0.0105, t, 0.002], [-w, 0.0095, 0.002]];
  const cuts = [
    K.cyl(D.RACE, D.REC_F + 0.034, D.REC_R + 0.01, { ch: 0, seg: 48 }),
    K.side(K.rect(pz0, py0, pz1, py1, 0.0045), 0.024, { x: 0.0135, bevel: 0 }),
    K.side([[pz0 - 0.0016, py0 - 0.0016, 0.006], [pz1 + 0.0016, py0 - 0.0016, 0.006], [pz1 + 0.0016, py1 + 0.0014, 0.006], [pz0 - 0.0016, py1 + 0.0014, 0.006]], 0.004, { x: w + 0.0013, bevel: 0 }),
    K.box(0.0272, 0.020, 0.1000, { bevel: 0, p: [0, -0.0160, (D.MAG.z0 + D.MAG.z1) / 2] }),
    K.side(K.rect(D.REC_R - 0.0100, -0.0240, D.REC_R + 0.01, 0.0300, 0.0025), 0.022, { x: 0.0135, bevel: 0 }), K.side(K.rect(D.REC_R - 0.0100, 0.0088, D.REC_R + 0.01, 0.0300, 0.0025), 0.060, { bevel: 0 }),
    K.box(0.010, 0.022, 0.060, { bevel: 0, p: [0, -0.018, 0.0] }),
    ...[-1, 1].map((s) => K.side(K.rect(-0.198, -0.0040, -0.166, 0.0052, 0.0045), 0.0024, { x: s * w, bevel: 0 })),
    ...[-1, 1].map((s) => K.side(K.rect(-0.040, -0.0040, 0.006, 0.0052, 0.0045), 0.0024, { x: s * w, bevel: 0 })),
    K.side(K.rect(-0.152, -0.0040, -0.054, 0.0052, 0.0045), 0.0024, { x: -w, bevel: 0 }),
  ];
  p.add(K.csg(K.front(cross, D.REC_F, D.REC_R, { bevel: 0.0009, seg: 5, bseg: 2 }), cuts), M.steel);
  p.add(K.tube(0.0168, 0.0150, D.REC_F - 0.0055, D.REC_F + 0.001, { ch: 0.0009, seg: 56 }), M.steel);
  p.add(K.tube(D.RACE + 0.0003, 0.0080, -0.1775, -0.1690, { ch: 0.0004, seg: 48 }), M.steel);
  p.add(K.tube(0.0080, 0.0077, -0.215, -0.1765, { ch: 0, seg: 32 }), M.bore);
  p.add(K.cyl(0.0079, -0.2160, -0.2150, { ch: 0, seg: 24 }), M.bore);
  const rl = D.RAIL_R - D.RAIL_F, rz = (D.RAIL_R + D.RAIL_F) / 2, h = D.RAIL - D.REC_TOP + 0.0003;
  p.add(K.rail(rl, { h, z: rz }), M.alu, { p: [0, D.RAIL, 0] });
  const N = Math.floor((rl + 0.00523) / 0.01001), s0 = rz - (N * 0.01001 - 0.00523) / 2;
  for (const i of [1, 6, 15, 20]) { const z = s0 + i * 0.01001 + 0.00478 + 0.00523 / 2; p.add(K.lathe([[0, 0.0], [0.0004, 0.0010], [0.0012, 0.0012], [0.0012, 0.0019], [0.0009, 0.0022], [-0.001, 0.0022]], { seg: 18 }), M.steel, { p: [0, D.RAIL - 0.0030, z], r: [-90, 0, 0] }); }
  for (const [z, y] of [[-0.012, -0.0115], [-0.028, -0.0115]]) for (const s of [-1, 1]) p.add(K.pin(0.0018, 0.0006, y, z, { x: s * (w + 0.0001) }), M.steel);
  // bolt stop: a sprung lever lying in the left rear pocket, thumb pad at its tail
  p.add(K.side([[-0.0365, -0.0024, 0.0016], [-0.0100, -0.0030, 0.003], [0.0044, -0.0030, 0.0016], [0.0044, 0.0042, 0.0016], [-0.0100, 0.0042, 0.003], [-0.0365, 0.0036, 0.0016]], 0.0034, { bevel: 0.0005, bseg: 2, x: -w + 0.0002 }), M.steel);
  p.add(K.side(K.rect(-0.0092, -0.0026, 0.0040, 0.0038, 0.0014), 0.0034, { bevel: 0.0006, bseg: 2, x: -w - 0.0024 }), M.steel);
  for (let i = 0; i < 6; i++) p.add(worn(K.box(0.0010, 0.0052, 0.0009, { bevel: 0.0003, p: [-w - 0.0042, 0.0006, -0.0074 + i * 0.0019] }), 0.4), M.steel);
  p.add(K.screw(0.0022, -w - 0.0013, 0.0006, -0.0310, { sideSign: -1, h: 0.0009, hex: false }), M.steel);
  const dec = (txt, o, z, y, s = -1) => p.mesh(K.marking(txt, { color: tone, opacity: 0.72, ...o }), { p: [s * (w + 0.00012), y, z], r: [0, 90 * s, 0] });
  dec('AWM   .338 LAPUA MAG   No 98AW2047', { h: 0.0040 }, -0.112, 0.0076); dec('MADE IN ENGLAND', { h: 0.0026 }, -0.181, 0.0076, 1);
  return p;
}

export function buildBarrel({ K, M, O, part }) {
  const p = part('barrel'), L = D.BARREL[O.barrel] ?? D.BARREL.std, end = D.BOLT_FACE - L, sh = end + D.THREAD, z1 = D.REC_F + 0.012;
  const keys = [[sh, D.MUZZLE_R], [-0.300, 0.0143], [-0.262, D.BREECH_R], [z1, D.BREECH_R]];
  const R = (z) => { for (let i = 1; i < keys.length; i++) if (z <= keys[i][0]) { const a = keys[i - 1], b = keys[i]; return a[1] + (b[1] - a[1]) * Math.max(0, (z - a[0]) / (b[0] - a[0])); } return D.BREECH_R; };
  p.add(K.lathe([[-0.300, R(-0.300)], [-0.262, D.BREECH_R], [z1, D.BREECH_R]], { seg: 72 }), M.steel);
  // breech face and chamber walls; the middle sleeve is never seen, it keeps the barrel solid for whatever probes it (the hand solver)
  p.add(K.lathe([[z1, D.BREECH_R], [z1, D.BREECH_R - 0.0002], [z1 + 0.0004, D.BREECH_R - 0.0008], [z1 + 0.0004, 0.0092], [z1 - 0.0020, 0.0080], [z1 - 0.075, 0.0076], [z1 - 0.080, 0.0050], [-0.345, 0.0048]], { seg: 32 }), M.steel);
  p.add(K.tube(0.0125, 0.0115, -0.345, z1 - 0.002, { ch: 0, seg: 16 }), M.steel);
  p.add(fluted(R, sh + 0.0010, -0.300, { n: 6, depth: 0.0030, half: 16, f0: sh + 0.052, f1: -0.322, run: 0.014 }), M.steel);
  p.add(K.lathe([[sh, D.THREAD_R - 0.001], [sh, D.MUZZLE_R - 0.0010], [sh + 0.0010, R(sh + 0.001)]], { seg: 72 }), M.steel);
  const th = [[sh + 0.0006, D.THREAD_R - 0.0012], [sh - 0.0020, D.THREAD_R - 0.0012]]; for (let z = sh - 0.0024; z > end + 0.0022; z -= 0.0012) th.push([z, D.THREAD_R - 0.0008], [z - 0.0005, D.THREAD_R - 0.0001], [z - 0.0007, D.THREAD_R - 0.0001]);
  th.push([end + 0.0014, D.THREAD_R - 0.0009], [end, D.THREAD_R - 0.0020], [end, 0.0062], [end + 0.0010, 0.0052], [end + 0.0012, D.BORE_R], [end + 0.0030, D.BORE_R]);
  p.add(K.lathe(th, { seg: 40 }), M.steel);
  p.add(K.tube(D.BORE_R + 0.0006, D.BORE_R, end + 0.0028, end + 0.090, { ch: 0, seg: 36 }), M.bore); p.add(K.cyl(D.BORE_R + 0.0004, end + 0.089, end + 0.0895, { ch: 0, seg: 20 }), M.bore);
  for (let i = 0; i < 6; i++) p.add(sculpt(K.front(sector(D.BORE_R - 0.0002, D.BORE_R + 0.0002, i * 60, i * 60 + 27, 2), end + 0.0016, end + 0.050, { bevel: 0 }), 0.0130, (v) => { const t = (v[2] - end) * 21, c = Math.cos(t), q = Math.sin(t), x = v[0]; v[0] = x * c - v[1] * q; v[1] = x * q + v[1] * c; }), M.steel);
  p.mesh(K.marking('.338 LM   1:11', { h: 0.0030, color: tone, opacity: 0.6 }), { p: [-D.BREECH_R - 0.0001, 0.002, -0.236], r: [0, -90, 0] });
  return { part: p, shoulder: sh };
}

export function buildBolt({ K, M, part }) {
  const p = part('bolt'), f = D.BOLT_FACE, r = D.BOLT_R, hz = D.HANDLE_Z, a = D.HANDLE_A * DEG;
  const skin = K.lathe([[f + 0.0030, 0], [f + 0.0030, 0.0078], [f, 0.0078], [f, r - 0.0008], [f + 0.0008, r], [hz - 0.004, r], [hz - 0.004, 0]], { seg: 56 });
  const slots = [90, 150, 210, 270, 330].map((g) => { const q = r + 0.0030, e = 0.004, c = K.lathe([[-0.122, 0], [-0.122, 0.0012], [-0.122 + e, 0.0042], [-0.010 - e, 0.0042], [-0.010, 0.0012], [-0.010, 0]], { seg: 24, p: [Math.cos(g * DEG) * q, Math.sin(g * DEG) * q, 0] }); return worn(c, 0); });
  p.add(K.csg(skin, [...slots, K.box(0.0052, 0.004, 0.030, { bevel: 0, p: [Math.cos(20 * DEG) * r, Math.sin(20 * DEG) * r, f + 0.013], r: [0, 0, -70] })]), M.bolt);
  p.add(K.box(0.0046, 0.0026, 0.029, { bevel: 0.0004, p: [Math.cos(20 * DEG) * (r - 0.0005), Math.sin(20 * DEG) * (r - 0.0005), f + 0.0130], r: [0, 0, -70] }), M.steel);
  p.add(K.cyl(0.0014, f + 0.001, f + 0.004, { p: [-0.0045, -0.002, 0], seg: 14 }), M.steel); p.add(K.cyl(0.0010, f + 0.002, f + 0.004, { ch: 0.0004, seg: 12 }), M.steel);
  for (const g of [90, 210, 330]) for (const z of [f + 0.0016, f + 0.0150]) p.add(K.front(sector(r - 0.001, D.LUG_R, g - 26, g + 26, 8), z, z + 0.0092, { bevel: 0.0006 }), M.bolt);
  p.add(K.lathe([[hz - 0.0048, 0.004], [hz - 0.0048, D.LUG_R - 0.0008], [hz - 0.0040, D.LUG_R], [hz + 0.0056, D.LUG_R], [hz + 0.0060, D.LUG_R - 0.0008], [hz + 0.0060, 0.004]], { seg: 56 }), M.bolt);
  // handle: a tapered bar leaving the collar, leaning a little to the rear
  const L = D.HANDLE_L, back = 9, bar = K.csg(K.lathe([[0.004, 0], [0.004, 0.0062], [0.018, 0.0060], [0.024, 0.0052], [L - 0.018, 0.0041], [L - 0.0125, 0.0043], [L - 0.0115, 0.0060], [L - 0.0098, 0.0060], [L - 0.0098, 0]], { seg: 32 }), [1, -1].map((s) => K.box(0.004, 0.020, 0.024, { bevel: 0, p: [s * 0.0069, 0, 0.012] })));
  const aim = (g) => { g.rotateX(back * DEG); g.rotateY(Math.PI / 2); return K.xf(K.prep(g), { r: [0, 0, D.HANDLE_A], p: [0, 0, hz] }); };
  p.add(aim(bar), M.bolt);
  const R = D.KNOB_R, ball = []; for (let i = 0; i <= 22; i++) { const q = i / 22 * Math.PI; ball.push([L - Math.cos(q) * R * 0.96, Math.sin(q) * R]); } ball[0][1] = 0.0045;
  const knob = K.csg(K.lathe(ball, { seg: 48 }), [K.tube(R + 0.002, R - 0.0004, L - 0.0006, L + 0.0002, { ch: 0, seg: 48 })]);
  p.add(worn(aim(knob), 0), M.polymerFine); p.add(aim(K.cyl(0.0032, L + R * 0.90, L + R * 0.965, { seg: 20 })), M.bolt);
  // shroud, cocking piece
  const S = D.SHROUD_R, e = D.SHROUD_END, z0 = hz + 0.0062;
  p.add(worn(K.csg(K.lathe([[z0, 0.004], [z0, S - 0.0006], [z0 + 0.0008, S], [e - 0.0075, S], [e - 0.0024, S - 0.0014], [e, S - 0.0042], [e, 0.0048], [e - 0.0025, 0.0044], [e - 0.0025, 0]], { seg: 56 }), [
    K.box(0.030, 0.006, 0.0185, { bevel: 0, p: [0, S + 0.0014, z0 + 0.0135] }), ...[-1, 1].map((s) => K.box(0.0030, 0.0085, 0.014, { bevel: 0, p: [s * (S + 0.0002), 0, z0 + 0.0135] })), ...[0, 1, 2].map((i) => K.tube(S + 0.002, S - 0.0005, e - 0.0105 + i * 0.0014, e - 0.0098 + i * 0.0014, { ch: 0, seg: 48 }))]), 0.22), M.steel);
  p.add(K.lathe([[e - 0.004, 0.0036], [e + 0.0016, 0.0036], [e + 0.0024, 0.0028], [e + 0.0024, 0.0012], [e + 0.0014, 0]], { seg: 28 }), M.bolt); p.add(K.tube(0.00375, 0.0030, e - 0.0003, e + 0.0003, { ch: 0.0001, seg: 28 }), M.paintRed);
  const kp = [Math.cos(a) * Math.cos(back * DEG) * L, Math.sin(a) * Math.cos(back * DEG) * L, hz + Math.sin(back * DEG) * L];
  const sel = part('selector', { pivot: [0, S - 0.0016, z0 + 0.0135], host: p }), y = S - 0.0017, zc = z0 + 0.0135;
  sel.add(K.cyl(0.0048, 0, 0.0021, { seg: 32 }), M.steel, { p: [0, y, zc], r: [-90, 0, 0] });
  sel.add(K.side([[zc + 0.0034, y + 0.0004, 0.001], [zc + 0.0034, y + 0.0032, 0.0012], [zc - 0.0056, y + 0.0036, 0.004], [zc - 0.0092, y + 0.0074, 0.0016], [zc - 0.0140, y + 0.0066, 0.0016], [zc - 0.0118, y + 0.0004, 0.002]], 0.0056, { bevel: 0.0008, bseg: 2 }), M.steel);
  for (let i = 0; i < 4; i++) sel.add(worn(K.box(0.0046, 0.0007, 0.0006, { bevel: 0.0002, p: [0, y + 0.0074 - i * 0.00015, zc - 0.0098 - i * 0.0011] }), 0.4), M.steel);
  p.add(K.cyl(0.0011, 0, 0.0004, { ch: 0.0001, seg: 14, p: [0.0068, S - 0.0026, zc], r: [-90, 0, 0] }), M.paintRed);
  const st = part('striker', { host: p });
  st.add(K.lathe([[f + 0.004, 0], [f + 0.004, 0.0010], [f + 0.009, 0.0011], [f + 0.012, 0.0034], [f + 0.016, 0.0056], [f + 0.020, 0.0056], [f + 0.021, 0.0030], [0.012, 0.0030], [0.0125, 0.0044], [0.020, 0.0044], [0.020, 0]], { seg: 24 }), M.bolt);
  st.add(K.spring(0.0046, 0.0008, f + 0.021, 0.012, 13), M.bolt);
  return { part: p, knob: kp };
}

export function buildTrigger({ K, M, part }) {
  const h = part('triggerBox');
  h.add(K.csg(K.side([[-0.034, -0.0200], [0.0130, -0.0200], [0.0130, -0.0290, 0.003], [-0.004, -0.0330, 0.002], [-0.034, -0.0330, 0.003]], 0.0094, { bevel: 0.0005 }), [K.box(0.0056, 0.030, 0.026, { bevel: 0, p: [0, -0.030, 0.000] })]), M.steel);
  for (const [z, y] of [[-0.028, -0.024], [-0.018, -0.029], [0.0105, -0.0245]]) h.add(K.pin(0.0014, 0.0102, y, z), M.steel);
  const p = part('trigger', { pivot: [0, -0.0250, -0.0030] });
  const N = 14, arc = (o) => Array.from({ length: N + 1 }, (_, i) => { const t = i / N, y = -0.0245 - t * 0.0345, z = 0.0026 * Math.sin(t * 2.6) - 0.0062 * t * t; return [z + o * (1 - 0.35 * t), y]; });
  p.add(K.side([[-0.0070, -0.0215, 0.001], [0.0038, -0.0215, 0.001], ...arc(0.0046), ...arc(-0.0012).reverse()], 0.0066, { bevel: 0.0012, bseg: 3 }), M.steel);
  for (const x of [-0.0016, 0, 0.0016]) { const f = arc(-0.0014).slice(4, 12); p.add(K.side([...f, ...arc(0.0006).slice(4, 12).reverse()], 0.0007, { bevel: 0.0001, x }), M.steel); }
}

/** magazine with its visible top rounds; rounds[i] is hidden when fewer than i+1 are left */
export function buildMagazine({ K, M, O, part }) {
  const m = D.MAG, bot = m[O.magazine] ?? m.std, p = part('magazine', { pivot: [0, -0.040, -0.0975] }), w = m.w / 2, ext = bot < -0.1, zc = (m.z0 + m.z1) / 2, lipT = m.top, H = bot + 0.0040;
  const ribZ = ext ? [-0.128, -0.0975, -0.067] : [-0.122, -0.073];
  const outer = K.side([[m.z0, H], [m.z1, H], [m.z1, lipT - 0.004, 0.002], [m.z1 - 0.012, lipT, 0.002], [m.z1 - 0.052, lipT, 0.004], [m.z1 - 0.062, lipT - 0.0090, 0.004], [m.z0, lipT - 0.0100, 0.002]], m.w, { bevel: 0.0022, bseg: 3 }); worn(outer, 0.45);
  p.add(K.csg(outer, [K.box(m.w - 0.0024, 0.2, m.z1 - m.z0 - 0.0024, { bevel: 0, p: [0, H + 0.0015 + 0.1, zc] }), ...[-1, 1].flatMap((s) => ribZ.map((z) => K.side(K.rect(z - 0.0055, H + 0.008, z + 0.0055, -0.0300, 0.005), 0.0014, { x: s * w, bevel: 0 })))]), M.steel);
  for (const s of [-1, 1]) for (const z of ribZ) p.add(K.side(K.rect(z - 0.0055, H + 0.008, z + 0.0055, -0.0300, 0.005), 0.0010, { x: s * (w - 0.0010), bevel: 0.0002 }), M.steel);
  for (const s of [-1, 1]) p.add(K.box(0.0052, 0.0011, 0.040, { bevel: 0.0004, p: [s * (w - 0.0032), lipT - 0.0003, m.z1 - 0.030], r: [0, 0, -s * 14] }), M.steel);
  p.add(K.csg(K.side([[m.z0 - 0.0018, bot + 0.0010, 0.003], [m.z1 + 0.0016, bot + 0.0010, 0.003], [m.z1 + 0.0016, H + 0.0024, 0.001], [m.z0 - 0.0018, H + 0.0024, 0.001]], m.w + 0.0030, { bevel: 0.0011, bseg: 3 }), [K.top(K.rect(-0.006, zc - 0.030, 0.006, zc + 0.030, 0.004), bot - 0.001, bot + 0.0020, { bevel: 0 })]), M.polymer);
  p.add(K.box(0.0100, 0.0040, 0.0040, { p: [0, -0.0440, m.z1 + 0.0014], bevel: 0.0008 }), M.steel);
  if (ext) p.mesh(K.marking('.338 LM  10', { h: 0.0040, opacity: 0.6 }), { p: [-w - 0.0002, H + 0.024, -0.0825], r: [0, -90, 0] });
  const rd = K.cartridge('338'), rounds = [[[0, 0]], [[0.0046, 0.0125], [-0.0046, 0.0210]]].map((list, i) => { const q = part('round_' + i, { host: p, nested: true }); for (const [x, dy] of list) { const at = { p: [x, D.ROUND_Y - dy, D.ROUND_Z] }; q.add([rd.case, rd.primer], M.brass, at); q.add(rd.bullet, M.copper, at); } return q; });
  const fo = part('follower', { host: p, nested: true, pivot: [0, 0, 0] });
  fo.add(K.side([[m.z0 + 0.004, -0.030, 0.003], [m.z1 - 0.004, -0.028, 0.003], [m.z1 - 0.004, -0.021, 0.003], [m.z0 + 0.012, -0.024, 0.003]], 0.0190, { bevel: 0.0022, bseg: 3 }), M.polymerFine);
  return { part: p, rounds, follower: fo, bot };
}
