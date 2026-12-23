import { D } from './r870-dims.js';
import { span } from './r870-geo.js';
export function buildBarrel({ K, M, O, part }) {
  const kind = O.barrel, long = kind === 'long', breach = kind === 'breach', end = D.BOLT_FACE - D.BARREL[kind], shoulder = end + (long ? 0.0100 : 0.0110), p = part('barrel'), y = D.TUBE_Y, od = D.OD;
  const skinM = O.stock === 'wood' || long || O.finish === 'classic' ? M.blued : O.finish === 'black' ? M.receiver : M.alu; // polished blue on field guns, dull phosphate on the tactical ones
  const rAt = (z) => { const k = [[-0.172, 0.0127], [-0.186, 0.0125], [-0.235, 0.01165], [-0.330, 0.01105], [-0.460, od], [-1, od]]; for (let i = 1; i < k.length; i++) if (z >= k[i][0]) { const t = (z - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * t; } return od; };
  const outer = [-0.186, -0.205, -0.235, -0.330, -0.460].filter((z) => z > shoulder + 0.01).map((z) => [z, rAt(z)]);
  const threads = []; for (let z = shoulder - 0.0012; z > end + 0.0014; z -= 0.0012) threads.push([z, D.THREAD - 0.0004], [z - 0.0006, D.THREAD]);
  p.add(K.lathe([[D.BOLT_FACE, 0.0104], [D.BOLT_FACE, 0.0122], [D.BOLT_FACE - 0.0006, 0.0128], [-0.1700, 0.0128], [-0.1760, 0.01275], ...outer, [shoulder + 0.0008, rAt(shoulder)], [shoulder, od - 0.0007], [shoulder, D.THREAD - 0.0003], ...threads, [end + 0.0004, D.THREAD - 0.0003], [end, D.THREAD - 0.0005], [end, 0.0095], [-0.2300, 0.0095], [-0.2200, 0.0104], [D.BOLT_FACE, 0.0104]], { seg: 56, crease: 30 }), skinM);
  p.add(K.tube(0.00965, D.BORE - 0.0002, end + 0.0005, -0.2260, { ch: 0, seg: 48 }), M.bore);
  // guide ring brazed under the barrel: the magazine cap pulls it against the tube shoulder
  const R = D.TUBE_R + 0.0024, ring = [[-0.0062, -0.0102], ...span(Math.PI * 0.80, Math.PI * 2.20, 26).map((a) => [Math.cos(a) * R, y + Math.sin(a) * R]), [0.0062, -0.0102]];
  p.add(K.front(ring, -0.4470, -0.4385, { bevel: 0.0008, holes: [{ c: [0, y], r: D.TUBE_R + 0.0001 }], seg: 20 }), skinM);
  p.add(K.side([[-0.4470, -0.0100], [-0.4385, -0.0100], [-0.4240, -0.0108], [-0.4470, -0.0145]], 0.0080, { bevel: 0.0008 }), skinM);

  const sightZ = shoulder + 0.0190, S = part('frontSight');
  if (long) {
    const T = D.RIB_TOP, prof = []; for (let i = 0; i < 13; i++) { const x = -0.0036 + i * 0.0006; prof.push([x - 0.0003, T - 0.0002], [x, T + 0.0001]); }
    p.add(K.front([[-0.0040, T - 0.0022], [0.0040, T - 0.0022], [0.0040, T - 0.0002], ...prof.reverse(), [-0.0040, T - 0.0002]], D.FRONT - 0.0006, shoulder + 0.0015, { bevel: 0.0002 }), skinM);
    const n = 24; for (let i = 0; i <= n; i++) { const z = D.FRONT - 0.0090 + (shoulder + 0.0070 - D.FRONT + 0.0090) * i / n, y0 = rAt(z) - 0.0012, w = 0.0062; p.add(K.side([[z - w / 2 - 0.0016, y0], [z + w / 2 + 0.0016, y0], [z + w / 2, y0 + 0.0030, 0.002], [z + w / 2 + 0.0010, T - 0.0021], [z - w / 2 - 0.0010, T - 0.0021], [z - w / 2, y0 + 0.0030, 0.002]], 0.0044, { bevel: 0.0004, seg: 4 }), skinM); }
    S.add(K.lathe(span(0, Math.PI, 14).map((a) => [Math.cos(a) * 0.0017, Math.sin(a) * 0.0017]), { seg: 24, p: [0, T + 0.0015, shoulder + 0.0060] }), M.ivory); S.add(K.cyl(0.0010, -0.0016, 0, { seg: 12, r: [90, 0, 0], p: [0, T + 0.0012, shoulder + 0.0060] }), M.brass);
    S.add(K.lathe(span(0, Math.PI, 10).map((a) => [Math.cos(a) * 0.0009, Math.sin(a) * 0.0009]), { seg: 16, p: [0, T + 0.0006, -0.5200] }), M.brass);
  } else {
    const y1 = D.SIGHT, z = sightZ, r = rAt(z);
    S.add(K.tube(r + 0.0020, r - 0.0001, z - 0.0140, z + 0.0140, { ch: 0.0005, seg: 48 }), M.steel);
    S.add(K.side([[z - 0.0135, r + 0.0010], [z + 0.0135, r + 0.0010], [z + 0.0115, r + 0.0060, 0.002], [z + 0.0070, 0.0245, 0.003], [z - 0.0100, 0.0245, 0.002]], 0.0146, { bevel: 0.0007 }), M.steel);
    S.add(K.side([[z - 0.0080, 0.0235], [z + 0.0064, 0.0235], [z + 0.0012, y1], [z - 0.0050, y1, 0.0006]], 0.0042, { bevel: 0.0002 }), M.steel);
    for (const s of [-1, 1]) S.add(K.side([[z - 0.0095, 0.0220], [z + 0.0062, 0.0220], [z + 0.0036, y1 + 0.0006, 0.003], [z - 0.0070, y1 + 0.0006, 0.003]], 0.0018, { x: s * 0.0072, bevel: 0.0005, bseg: 2, holes: [{ c: [z - 0.0020, 0.0312], r: 0.0024 }] }), M.steel);
    // white ring and fibre insert on the slope that faces the eye
    const dy = y1 - 0.0235, slope = Math.atan2(0.0052, dy) * 180 / Math.PI, dot = [0, y1 - 0.0025, z + 0.0012 + 0.0025 * 0.0052 / dy];
    S.add(K.cyl(0.00190, -0.0010, 0.00018, { seg: 28, ch: 0.0001, r: [-slope, 0, 0], p: dot }), M.paintWhite); S.add(K.cyl(0.00135, -0.0010, 0.00040, { seg: 20, ch: 0.0001, r: [-slope, 0, 0], p: dot }), M.fiber);
    S.add(K.pin(0.0012, 0.0150, 0.0165, z - 0.0040), M.steel);
  }
  if (breach && O.muzzle === 'none') { // stand-off crown
    const b = shoulder - 0.0400, a = shoulder + 0.0045, cuts = []; for (let i = 0; i < 8; i++) { const w = i * 45 * Math.PI / 180; cuts.push(K.xf(K.top([[-0.0036, 0.006], [0, -0.0060], [0.0036, 0.006]].map(([u, v]) => [u, -v]), 0.006, 0.024, { bevel: 0 }), { p: [0, 0, b + 0.0038], r: [0, 0, i * 45] })); if (i % 2) cuts.push(K.xf(K.top(K.slotHole(0, 0, 0.0055, 0.0055).map(([u, v, r]) => [u, v * 2.6, r]), 0.006, 0.024, { bevel: 0 }), { p: [0, 0, b + 0.0190], r: [0, 0, i * 45] })); }
    p.add(K.csg(K.tube(0.0172, 0.0143, b, a, { ch: 0.0008, seg: 56 }), cuts), skinM); p.add(K.tube(0.0168, od - 0.0002, shoulder + 0.0006, a - 0.0003, { ch: 0.0005, seg: 48 }), skinM);
    for (const s of [-1, 1]) p.add(K.screw(0.0020, s * 0.0166, 0, shoulder + 0.0024, { sideSign: s, h: 0.0010 }), skinM);
  }

  // ---- magazine tube
  const ext = O.magazine === 'std', m = part('magazine'), tubeEnd = ext ? Math.max(-0.6030, shoulder + (breach ? 0.0060 : 0.0040)) : D.TUBE_END, at = { p: [0, y, 0] };
  m.add(K.tube(D.TUBE_R, 0.0112, -0.4400, -0.1585, { ch: 0.0004, seg: 48 }), skinM, at);
  const knurl = (z1, z0, r) => { const n = 30, o = []; for (let i = 0; i < n; i++) for (const [u, d] of [[0, 0], [0.55, 0], [0.70, 0.0008], [0.85, 0.0008]]) { const t = (i + u) / n * Math.PI * 2; o.push([Math.cos(t) * (r - d), Math.sin(t) * (r - d) + y]); } return K.front(o, z1, z0, { bevel: 0.0007 }); };
  if (ext) {
    m.add(knurl(-0.4472, -0.4585, 0.0156), skinM); m.add(K.cyl(0.0145, -0.4660, -0.4580, { ch: 0.0012, seg: 48 }), skinM, at);
    m.add(K.lathe([[-0.4650, 0], [-0.4650, 0.0131], [tubeEnd + 0.0115, 0.0131], [tubeEnd + 0.0112, 0.0138], [tubeEnd + 0.0010, 0.0138], [tubeEnd, 0.0128], [tubeEnd, 0.0086], [tubeEnd + 0.0014, 0.0080], [tubeEnd + 0.0014, 0]], { seg: 48, crease: 30 }), skinM, at);
    m.add(K.xf(K.front(K.ngon(0.0040, 6), -0.0006, 0.0006, { bevel: 0.0002 }), { p: [0, y, tubeEnd + 0.0012] }), skinM);
  } else {
    m.add(knurl(-0.4472, -0.4575, 0.0156), skinM); m.add(K.cyl(0.0142, -0.4640, -0.4570, { ch: 0.0016, seg: 48 }), skinM, at);
    m.add(K.front([...span(0, 11, 11).map((i) => { const a = i / 12 * 2 * Math.PI; return [Math.cos(a) * 0.0072, Math.sin(a) * 0.0072 + y]; })], -0.4668, -0.4636, { bevel: 0.0008 }), skinM);
    m.add(K.side([[-0.4640, y - 0.0125], [-0.4500, y - 0.0125], [-0.4530, y - 0.0205, 0.003], [-0.4610, y - 0.0205, 0.003]], 0.0040, { bevel: 0.0006, holes: [{ c: [-0.4570, y - 0.0172], r: 0.0016 }] }), skinM); // sling stud
  }
  const mz = ext && !breach && !long ? (O.tactical !== 'none' ? -0.5520 : -0.5560) : ext && long ? -0.5700 : breach ? shoulder + 0.0230 : -0.5300, double = ext, light = O.tactical !== 'none';
  let mount = null;
  if (double || light) { // two-piece clamp; with a light it grows a side rail
    const c = part('clamp'), r = rAt(mz) + 0.0032, q = 0.0131 + 0.0032, a0 = 0.36, out = double && !(breach && mz > -0.47 - 0.0001 && !ext) ? [...span(-a0, Math.PI + a0, 26).map((a) => [Math.cos(a) * r, Math.sin(a) * r]), ...span(Math.PI - a0, Math.PI * 2 + a0, 30).map((a) => [Math.cos(a) * q, y + Math.sin(a) * q])] : span(0, Math.PI * 2 - 0.16, 40).map((a) => [Math.cos(a) * r, Math.sin(a) * r]);
    for (const [z, l] of light ? [[mz + 0.0165, 0.0110], [mz - 0.0165, 0.0110]] : [[mz, 0.0170]]) {
      c.add(K.front(out, z - l / 2, z + l / 2, { bevel: 0.0008, seg: 20, holes: [{ c: [0, 0], r: r - 0.0034 }, ...(double ? [{ c: [0, y], r: 0.0129 }] : [])] }), M.alu);
      const h = double ? y / 2 : -0.0020; for (const s of light && !double ? [-1] : [-1, 1]) c.add(K.screw(0.0028, s * (double ? 0.0128 : r - 0.0004), h, z, { sideSign: s, h: 0.0024 }), M.alu);
      if (double) for (const s of [-1, 1]) c.add(K.box(0.0050, 0.0066, l - 0.0016, { bevel: 0.0008, p: [s * 0.0106, h, z] }), M.alu);
    }
    if (light) { c.add(K.box(0.0100, 0.0157, 0.0480, { bevel: 0.0008, p: [0.0135, 0, mz] }), M.alu); c.add(K.rail(0.0500, { h: 0.0062 }), M.alu, { r: [0, 0, -90], p: [0.0236, 0, mz] }); mount = { p: [0.0236, 0, mz], part: c }; }
  }
  // what the loading port shows at the mouth of the tube
  const f = part('follower'); f.add(K.lathe([[-0.1605, 0], [-0.1605, 0.0060], [-0.1612, 0.0104], [-0.1800, 0.0106], [-0.1800, 0]], { seg: 32 }), M.paintRed, at);
  const sp = part('magSpring'); sp.add(K.spring(0.0094, 0.0007, -0.1810, D.TUBE_END + 0.008, 17), M.steel, at);
  return { skinM, shoulder, mount, tubeEnd, rAt };
}
