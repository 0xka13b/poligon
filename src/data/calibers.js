// SI units. bc = G7 (rifle) or G1 (pistol/shot) ballistic coefficient in lb/in^2, as published; `drag` names the model.
// case/bullet dims in metres: L overall, cl case length, cr case rim radius, sr shoulder/mouth radius (bottleneck), br bullet radius
export const CALIBERS = {
  '556':  { name: '5.56×45 мм',  brass: 'brass', dims: { L: 0.0574, cl: 0.0447, cr: 0.0048, sr: 0.0032, br: 0.00285, shoulder: 0.0365 } },
  '545':  { name: '5.45×39 мм',  brass: 'steel', dims: { L: 0.0570, cl: 0.0398, cr: 0.0050, sr: 0.0031, br: 0.0028, shoulder: 0.0312 } },
  '762n': { name: '7.62×51 мм',  brass: 'brass', dims: { L: 0.0711, cl: 0.0512, cr: 0.0060, sr: 0.0044, br: 0.0039, shoulder: 0.0400 } },
  '338':  { name: '.338 Lapua Magnum', brass: 'brass', dims: { L: 0.0935, cl: 0.0692, cr: 0.0075, sr: 0.0047, br: 0.0043, shoulder: 0.0555 } },
  '9mm':  { name: '9×19 мм',     brass: 'brass', dims: { L: 0.0297, cl: 0.0191, cr: 0.0050, sr: 0.0048, br: 0.0045 } },
  '45':   { name: '.45 ACP',     brass: 'brass', dims: { L: 0.0324, cl: 0.0228, cr: 0.0061, sr: 0.0060, br: 0.0057 } },
  '357':  { name: '.357 Magnum', brass: 'brass', dims: { L: 0.0400, cl: 0.0330, cr: 0.0056, sr: 0.0048, br: 0.0045 } },
  '12ga': { name: '12 калибр',   brass: 'shell', dims: { L: 0.0650, cl: 0.0650, cr: 0.0112, sr: 0.0102, br: 0.0093 } },
};
// mv = multiplier on the weapon's muzzle velocity; pen = metres of mild steel at the muzzle; frag/expand 0..1
const rifle = (g, bc, pen) => ({
  fmj:    { name: 'FMJ',        mass: g, bc, mv: 1, pen, recoil: 1, desc: 'Цельнометаллическая оболочка, стандарт.' },
  ap:     { name: 'AP',         mass: g * 1.04, bc: bc * 1.03, mv: 0.98, pen: pen * 2.4, recoil: 1.04, desc: 'Бронебойный сердечник: пробивает сталь, легче рикошетит.' },
  match:  { name: 'Match',      mass: g * 1.22, bc: bc * 1.24, mv: 0.91, pen: pen * 0.8, recoil: 1.06, moa: 0.55, desc: 'Тяжёлая матчевая пуля, лучшая кучность.' },
  tracer: { name: 'Трассер',    mass: g * 0.97, bc: bc * 0.94, mv: 1, pen: pen * 0.8, recoil: 1, tracer: true, desc: 'Горит до 800 м: траектория видна целиком.' },
  sub:    { name: 'Дозвуковой', mass: g * 1.9, bc: bc * 1.35, mv: null, v: 315, pen: pen * 0.12, recoil: 0.6, desc: 'Без баллистической волны. Крутая траектория.' },
});
const pistol = (g, bc, pen, sub) => ({
  fmj:    { name: 'FMJ',        mass: g, bc, drag: 'G1', mv: 1, pen, recoil: 1, desc: 'Цельнометаллическая оболочка, стандарт.' },
  hp:     { name: 'JHP',        mass: g, bc: bc * 0.95, drag: 'G1', mv: 1.02, pen: pen * 0.4, expand: 1, recoil: 1.02, desc: 'Экспансивная: раскрывается, почти не пробивает.' },
  ap:     { name: '+P AP',      mass: g * 0.9, bc: bc * 0.95, drag: 'G1', mv: 1.12, pen: pen * 2.5, recoil: 1.18, desc: 'Усиленный бронебойный патрон.' },
  tracer: { name: 'Трассер',    mass: g, bc, drag: 'G1', mv: 1, pen: pen * 0.8, tracer: true, recoil: 1, desc: 'Видимая траектория.' },
  ...(sub ? { sub: { name: 'Дозвуковой', mass: g * 1.27, bc: bc * 1.25, drag: 'G1', mv: null, v: 295, pen: pen * 0.8, recoil: 0.95, desc: 'Тихий с глушителем.' } } : {}),
});
export const AMMO = {
  '556': rifle(0.0040, 0.151, 0.0095), '545': rifle(0.0034, 0.168, 0.010), '762n': rifle(0.0095, 0.200, 0.014), '338': rifle(0.0162, 0.322, 0.022),
  '9mm': pistol(0.0080, 0.145, 0.0030, true), '45': pistol(0.0149, 0.195, 0.0024, false), '357': pistol(0.0102, 0.206, 0.0042, false),
  '12ga': {
    buck: { name: 'Картечь 00', mass: 0.0035, bc: 0.050, drag: 'G1', mv: 1, pellets: 9, spreadMoa: 62, pen: 0.0016, recoil: 1, desc: '9 картечин 8.4 мм.' },
    slug: { name: 'Пуля',       mass: 0.0283, bc: 0.110, drag: 'G1', mv: 1.18, pellets: 1, spreadMoa: 0, pen: 0.004, recoil: 1.12, desc: 'Тяжёлая свинцовая пуля, до 100 м.' },
    bird: { name: 'Дробь №6',   mass: 0.00012, bc: 0.018, drag: 'G1', mv: 0.95, pellets: 48, spreadMoa: 120, pen: 0.0002, recoil: 0.72, desc: 'Облако мелкой дроби.' },
  },
};
