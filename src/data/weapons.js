import { ATTACHMENTS, FINISHES } from './attachments.js';
import { AMMO } from './calibers.js';
const RAIL_OPTICS = ['iron', 't2', 'holo', 'holo3x', 'acog', 'lpvo'];
const opt = (name, desc = '', mods = {}, extra = {}) => ({ name, desc, mods, ...extra });
/**
 * action: ar | ak | scar | roller | pistol | revolver | pump | bolt | belt   (mechanism family)
 * recoil: pitch/yaw deg per shot (free recoil at the muzzle), back metres, roll deg, recover 1/s
 * slots:  options built BY THE WEAPON MODEL (barrel, stock, handguard, grip, magazine); universal slots list ids from attachments.js
 */
export const WEAPONS = {
  m4a1: { name: 'M4A1', type: 'Карабин', origin: 'США, 1994', caliber: '556', action: 'ar', mass: 3.0, rpm: 850, modes: ['safe', 'semi', 'auto'], mv: 905, moa: 2.0, adsTime: 0.26, zero: 50, magSize: 30, holdOpen: true,
    desc: 'Газоотводная автоматика с прямым отводом газов. Плоские ресиверы, плавающее цевьё, широкий выбор модулей.',
    recoil: { pitch: 0.85, yaw: 0.3, back: 0.020, roll: 0.5, recover: 9 },
    parts: {
      barrel: { std: opt('14.5″ Government'), cqb: opt('10.3″ CQBR', 'Короче и быстрее, вспышка больше.', { mv: 0.88, ads: 0.9, flash: 1.6, recoil: 1.08, mass: -0.3 }), long: opt('18″ SPR', 'Матчевый ствол.', { mv: 1.05, moa: 0.55, ads: 1.12, recoil: 0.95, mass: 0.4 }) },
      handguard: { ris: opt('KAC RIS'), mlok: opt('M-LOK 13″', '', { ads: 0.97, mass: -0.1 }), classic: opt('Круглое A2', '', { mass: -0.15 }) },
      stock: { crane: opt('Телескопический LMT'), light: opt('Скелетный CTR', '', { ads: 0.96, recoil: 1.04 }), prs: opt('Снайперский PRS', '', { ads: 1.12, recoil: 0.88, sway: 0.85, mass: 0.4 }) },
      magazine: { std: opt('STANAG 30', '', {}, { size: 30 }), pmag: opt('PMAG 30', '', {}, { size: 30 }), drum: opt('Барабан D-60', '', { ads: 1.15, mass: 0.6 }, { size: 60 }) } },
    optics: RAIL_OPTICS, muzzles: ['none', 'flash', 'comp', 'brake', 'supp', 'suppk'], underbarrels: ['none', 'vgrip', 'agrip', 'stop', 'bipod'], tacticals: ['none', 'light', 'laser', 'peq'],
    finishes: ['black', 'fde', 'od', 'grey', 'sand', 'multi', 'winter'], def: { optic: 'holo', muzzle: 'flash', underbarrel: 'vgrip', tactical: 'peq', handguard: 'ris' } },
  ak74m: { name: 'АК-74М', type: 'Автомат', origin: 'СССР / Россия, 1991', caliber: '545', action: 'ak', mass: 3.4, rpm: 650, modes: ['safe', 'auto', 'semi'], mv: 900, moa: 2.8, adsTime: 0.28, zero: 100, magSize: 30, holdOpen: false,
    desc: 'Длинный ход газового поршня, поворотный затвор. Затвор не встаёт на задержку: пустой автомат узнаёшь по щелчку.',
    recoil: { pitch: 0.95, yaw: 0.42, back: 0.024, roll: 0.8, recover: 8 },
    parts: {
      barrel: { std: opt('415 мм'), krink: opt('АКС-74У 206 мм', 'Укорот: раструб и огромная вспышка.', { mv: 0.81, ads: 0.86, flash: 2.2, recoil: 1.15, moa: 1.4, mass: -0.6 }) },
      handguard: { std: opt('Полимерное'), rail: opt('Zenitco Б-10', '', { ads: 1.03, mass: 0.15 }), wood: opt('Деревянное АК-74') },
      stock: { fold: opt('Складной полимерный'), wood: opt('Деревянный'), zenit: opt('Zenitco ПТ-1', '', { recoil: 0.94, mass: 0.1 }) },
      magazine: { std: opt('6Л23 на 30', '', {}, { size: 30 }), ext: opt('РПК-74 на 45', '', { ads: 1.08, mass: 0.25 }, { size: 45 }), quad: opt('Четырёхрядный 60', '', { ads: 1.14, mass: 0.5 }, { size: 60 }) } },
    optics: ['iron', 't2', 'holo', 'acog', 'lpvo'], muzzles: ['none', 'flash', 'brake', 'supp'], underbarrels: ['none', 'vgrip', 'agrip', 'stop'], tacticals: ['none', 'light', 'laser', 'peq'],
    finishes: ['black', 'classic', 'od', 'fde', 'sand', 'winter'], def: { muzzle: 'brake' } },
  scarh: { name: 'SCAR-H', type: 'Боевая винтовка', origin: 'Бельгия, 2009', caliber: '762n', action: 'scar', mass: 3.6, rpm: 600, modes: ['safe', 'semi', 'auto'], mv: 790, moa: 1.4, adsTime: 0.31, zero: 100, magSize: 20, holdOpen: true,
    desc: 'Короткий ход поршня, монолитный верхний ресивер. Рукоятка взведения ходит вместе с рамой.',
    recoil: { pitch: 1.7, yaw: 0.5, back: 0.034, roll: 0.9, recover: 7 },
    parts: { barrel: { std: opt('16″ STD'), cqc: opt('13″ CQC', '', { mv: 0.93, ads: 0.93, flash: 1.4, recoil: 1.07, mass: -0.2 }), lb: opt('20″ LB', '', { mv: 1.06, moa: 0.65, ads: 1.12, mass: 0.4 }) },
      stock: { std: opt('Складной «ботинок»'), prec: opt('Precision SSR', '', { recoil: 0.9, sway: 0.85, ads: 1.1, mass: 0.6 }) }, magazine: { std: opt('Магазин 20', '', {}, { size: 20 }), ext: opt('Магазин 25', '', { ads: 1.03 }, { size: 25 }) } },
    optics: [...RAIL_OPTICS, 'sniper'], muzzles: ['none', 'flash', 'comp', 'brake', 'supp'], underbarrels: ['none', 'vgrip', 'agrip', 'stop', 'bipod'], tacticals: ['none', 'light', 'laser', 'peq'],
    finishes: ['fde', 'black', 'od', 'grey', 'multi'], def: { optic: 'acog', muzzle: 'brake', underbarrel: 'agrip' } },
  mp5: { name: 'MP5A3', type: 'Пистолет-пулемёт', origin: 'ФРГ, 1966', caliber: '9mm', action: 'roller', mass: 2.9, rpm: 800, modes: ['safe', 'semi', 'burst', 'auto'], mv: 400, moa: 3.0, adsTime: 0.21, zero: 25, magSize: 30, holdOpen: false,
    desc: 'Полусвободный затвор с роликовым замедлением. Досылание «HK slap» ладонью по рукоятке.',
    recoil: { pitch: 0.42, yaw: 0.2, back: 0.012, roll: 0.3, recover: 11 },
    parts: { barrel: { std: opt('225 мм'), k: opt('MP5K 115 мм', '', { mv: 0.93, ads: 0.86, recoil: 1.2, mass: -0.6 }), sd: opt('MP5SD', 'Интегрированный глушитель.', { mv: 0.8, loud: 0.22, flash: 0.02, mass: 0.5 }, { suppressed: true, noMuzzle: true }) },
      handguard: { std: opt('Широкое тропическое'), rail: opt('Тройной рейл', '', { mass: 0.1 }) }, stock: { a3: opt('Выдвижной A3'), a2: opt('Фиксированный A2', '', { recoil: 0.92, ads: 1.05 }) },
      magazine: { std: opt('Изогнутый 30', '', {}, { size: 30 }), short: opt('Прямой 15', '', { ads: 0.96 }, { size: 15 }) } },
    optics: ['iron', 't2', 'holo'], muzzles: ['none', 'flash', 'supp'], underbarrels: ['none', 'vgrip', 'stop'], tacticals: ['none', 'light', 'laser'],
    finishes: ['black', 'grey', 'fde', 'od'], def: {} },
  g17: { name: 'Glock 17', type: 'Пистолет', origin: 'Австрия, 1982', caliber: '9mm', action: 'pistol', mass: 0.71, rpm: 1100, modes: ['semi'], mv: 375, moa: 4.0, adsTime: 0.16, zero: 25, magSize: 17, holdOpen: true, sidearm: true,
    desc: 'Полимерная рамка, ударник, предохранитель на спуске. Перекос ствола виден в замедлении.',
    recoil: { pitch: 2.2, yaw: 0.55, back: 0.022, roll: 1.4, recover: 10 },
    parts: { barrel: { std: opt('114 мм'), thread: opt('Резьбовой', 'Нужен для ДТК и глушителя.') }, slide: { std: opt('Штатный затвор'), cut: opt('Облегчённый с окнами', '', { recoil: 0.95 }) },
      magazine: { std: opt('17 патронов', '', {}, { size: 17 }), ext: opt('33 патрона', '', { ads: 1.06, mass: 0.2 }, { size: 33 }) } },
    optics: ['iron', 'rmr'], muzzles: ['none', 'comp', 'supp'], underbarrels: ['none'], tacticals: ['none', 'light', 'laser'], finishes: ['black', 'fde', 'od', 'grey'], def: {} },
  m1911: { name: 'M1911A1', type: 'Пистолет', origin: 'США, 1911', caliber: '45', action: 'pistol', mass: 1.1, rpm: 700, modes: ['safe', 'semi'], mv: 253, moa: 4.0, adsTime: 0.18, zero: 25, magSize: 7, holdOpen: true, sidearm: true,
    desc: 'Одинарное действие, качающаяся серьга, стальная рамка. Внешний курок взводится затвором.',
    recoil: { pitch: 2.9, yaw: 0.6, back: 0.026, roll: 1.7, recover: 8 },
    parts: { grip: { walnut: opt('Орех'), g10: opt('G10 чёрный'), pearl: opt('Слоновая кость') }, magazine: { std: opt('7 патронов', '', {}, { size: 7 }), ext: opt('10 патронов', '', { ads: 1.02 }, { size: 10 }) } },
    optics: ['iron', 'rmr'], muzzles: ['none', 'comp', 'supp'], underbarrels: ['none'], tacticals: ['none', 'light'], finishes: ['classic', 'black', 'grey', 'fde'], def: {} },
  python: { name: 'Python .357', type: 'Револьвер', origin: 'США, 1955', caliber: '357', action: 'revolver', mass: 1.2, rpm: 180, modes: ['semi'], mv: 440, moa: 2.5, adsTime: 0.2, zero: 25, magSize: 6, holdOpen: false, sidearm: true,
    desc: 'Двойное действие, вентилируемая планка, полный подствольный кожух. Самовзвод медленный, зато надёжный.',
    recoil: { pitch: 4.4, yaw: 0.8, back: 0.030, roll: 2.4, recover: 6.5 },
    parts: { barrel: { std: opt('6″', '', {}, { noMuzzle: true }), snub: opt('2.5″', '', { mv: 0.82, ads: 0.88, recoil: 1.2, flash: 1.6, moa: 1.5, mass: -0.2 }, { noMuzzle: true }) }, grip: { walnut: opt('Орех'), rubber: opt('Резина', '', { recoil: 0.92 }) }, magazine: { std: opt('Барабан 6', '', {}, { size: 6 }) } },
    optics: ['iron', 'rmr'], muzzles: ['none'], underbarrels: ['none'], tacticals: ['none'], finishes: ['black', 'grey'], def: { finish: 'grey' } },
  r870: { name: 'Remington 870', type: 'Помповое ружьё', origin: 'США, 1950', caliber: '12ga', action: 'pump', mass: 3.2, rpm: 75, modes: ['safe', 'semi'], mv: 400, moa: 6, adsTime: 0.25, zero: 25, magSize: 7, holdOpen: false,
    desc: 'Подствольный трубчатый магазин, перезарядка цевьём. Патроны досылаются по одному, в любой момент.',
    recoil: { pitch: 5.2, yaw: 1.0, back: 0.055, roll: 2.2, recover: 5.5 },
    parts: { barrel: { std: opt('18.5″'), long: opt('28″', '', { ads: 1.12, moa: 0.8, mass: 0.35 }), breach: opt('14″ Breacher', '', { ads: 0.87, moa: 1.4, flash: 1.5 }) },
      stock: { poly: opt('Полимерный'), wood: opt('Орех'), pistol: opt('Пистолетная рукоять', '', { recoil: 1.35, ads: 0.88, mass: -0.5 }), mag: opt('Magpul SGA', '', { recoil: 0.92 }) }, magazine: { std: opt('Трубка 7', '', {}, { size: 7 }), short: opt('Трубка 4', '', { ads: 0.96 }, { size: 4 }) } },
    optics: ['iron', 't2', 'holo'], muzzles: ['none', 'brake'], underbarrels: ['none'], tacticals: ['none', 'light'], finishes: ['black', 'classic', 'fde', 'od', 'grey'], def: { ammo: 'buck' } },
  awm: { name: 'AWM', type: 'Снайперская винтовка', origin: 'Великобритания, 1996', caliber: '338', action: 'bolt', mass: 6.5, rpm: 40, modes: ['safe', 'semi'], mv: 936, moa: 0.4, adsTime: 0.45, zero: 100, magSize: 5, holdOpen: false,
    desc: 'Продольно-скользящий затвор на шести упорах, алюминиевое шасси. Стальные цели на 800 м — её дистанция.',
    recoil: { pitch: 4.6, yaw: 0.7, back: 0.060, roll: 1.6, recover: 4.5 },
    parts: { barrel: { std: opt('27″ с долами'), short: opt('20″', '', { mv: 0.93, ads: 0.88, mass: -0.6 }) }, stock: { thumb: opt('AICS с отверстием'), folding: opt('Складной AT', '', { ads: 0.96 }) }, magazine: { std: opt('5 патронов', '', {}, { size: 5 }), ext: opt('10 патронов', '', { ads: 1.04 }, { size: 10 }) } },
    optics: ['sniper', 'lpvo', 'acog'], muzzles: ['none', 'brake', 'supp'], underbarrels: ['none', 'bipod'], tacticals: ['none', 'laser'], finishes: ['od', 'black', 'fde', 'sand', 'winter'], def: { optic: 'sniper', muzzle: 'brake', underbarrel: 'bipod', finish: 'od', ammo: 'match' } },
  m249: { name: 'M249 SAW', type: 'Ручной пулемёт', origin: 'США / Бельгия, 1984', caliber: '556', action: 'belt', mass: 7.5, rpm: 800, modes: ['safe', 'auto'], mv: 915, moa: 3.5, adsTime: 0.5, zero: 100, magSize: 200, holdOpen: true, openBolt: true,
    desc: 'Ленточное питание, стрельба с открытого затвора. Лента укорачивается по мере расхода.',
    recoil: { pitch: 0.7, yaw: 0.55, back: 0.022, roll: 0.7, recover: 7 },
    parts: { barrel: { std: opt('465 мм'), para: opt('Para 349 мм', '', { mv: 0.94, ads: 0.88, flash: 1.5, mass: -0.6 }) }, stock: { std: opt('Фиксированный'), para: opt('Телескопический Para', '', { ads: 0.95, recoil: 1.06 }) }, magazine: { std: opt('Короб 200', '', {}, { size: 200 }), nut: opt('Мягкий короб 100', '', { ads: 0.93, mass: -1.2 }, { size: 100 }) } },
    optics: ['iron', 't2', 'holo', 'acog'], muzzles: ['none', 'flash', 'supp'], underbarrels: ['bipod', 'none', 'vgrip'], tacticals: ['none', 'light', 'laser', 'peq'], finishes: ['black', 'fde', 'od'], def: { muzzle: 'flash', underbarrel: 'bipod' } },
};
export const WEAPON_ORDER = ['m4a1', 'ak74m', 'scarh', 'mp5', 'g17', 'm1911', 'python', 'r870', 'awm', 'm249'];
export const UNIVERSAL = { optic: 'optics', muzzle: 'muzzles', underbarrel: 'underbarrels', tactical: 'tacticals' };
export const SLOT_NAMES = { optic: 'Прицел', muzzle: 'Дуло', barrel: 'Ствол', slide: 'Затвор', handguard: 'Цевьё', underbarrel: 'Подствол', tactical: 'Тактика', grip: 'Рукоять', stock: 'Приклад', magazine: 'Магазин', ammo: 'Патрон', finish: 'Покрытие' };

export function defaultLoadout(id) {
  const w = WEAPONS[id], out = { finish: w.finishes[0], wear: 0.35, ammo: Object.keys(AMMO[w.caliber])[0] };
  for (const [slot, list] of Object.entries(UNIVERSAL)) out[slot] = w[list][0];
  for (const [slot, o] of Object.entries(w.parts)) out[slot] = Object.keys(o)[0];
  return { ...out, ...w.def };
}
/** All customisation slots of a weapon, in UI order: [{slot, name, options:[{id,name,desc,mods}]}] */
export function slotsOf(id) {
  const w = WEAPONS[id], out = [];
  for (const slot of Object.keys(SLOT_NAMES)) {
    let options;
    if (UNIVERSAL[slot]) options = w[UNIVERSAL[slot]].map((k) => ({ id: k, ...ATTACHMENTS[slot][k] }));
    else if (slot === 'ammo') options = Object.entries(AMMO[w.caliber]).map(([k, v]) => ({ id: k, ...v, mods: {} }));
    else if (slot === 'finish') options = w.finishes.map((k) => ({ id: k, ...FINISHES[k], desc: '', mods: {} }));
    else if (w.parts[slot]) options = Object.entries(w.parts[slot]).map(([k, v]) => ({ id: k, ...v }));
    if (options && options.length > 1) out.push({ slot, name: SLOT_NAMES[slot], options });
  }
  return out;
}
/** Final numbers for a weapon with a loadout. Everything gameplay reads comes from here. */
export function computeStats(id, loadout) {
  const w = WEAPONS[id], L = { ...defaultLoadout(id), ...loadout };
  const ammo = AMMO[w.caliber][L.ammo] ?? Object.values(AMMO[w.caliber])[0];
  const m = { ads: 1, recoil: 1, kickH: 1, sway: 1, mv: 1, moa: 1, flash: 1, loud: 1, mass: 0 }; let suppressed = false, bipod = false, magSize = w.magSize;
  const barrelOpt = w.parts.barrel?.[L.barrel];
  const add = (o) => { if (!o) return; for (const k in o.mods || {}) k === 'mass' ? (m.mass += o.mods.mass) : (m[k] = (m[k] ?? 1) * o.mods[k]); suppressed ||= !!o.suppressed; bipod ||= !!o.bipod; if (o.size) magSize = o.size; };
  for (const slot of Object.keys(UNIVERSAL)) if (!(slot === 'muzzle' && barrelOpt?.noMuzzle)) add(ATTACHMENTS[slot][L[slot]]);
  for (const slot of Object.keys(w.parts)) add(w.parts[slot][L[slot]]);
  const mv = ammo.v ?? w.mv * m.mv * (ammo.mv ?? 1), mass = w.mass + m.mass;
  const rk = m.recoil * ammo.recoil * Math.sqrt(w.mass / mass);
  return {
    id, weapon: w, loadout: L, ammo, ammoId: L.ammo, caliber: w.caliber, magSize, mass, mv, suppressed, bipod, rpm: w.rpm, modes: w.modes, zero: w.zero,
    moa: w.moa * m.moa * (ammo.moa ?? 1), adsTime: w.adsTime * m.ads * Math.sqrt(mass / w.mass), sway: m.sway * (0.7 + mass * 0.06), flash: m.flash, loud: m.loud,
    energy: 0.5 * ammo.mass * (ammo.pellets ?? 1) * mv * mv, optic: ATTACHMENTS.optic[L.optic], zoom: ATTACHMENTS.optic[L.optic]?.zoom ?? null,
    recoil: { pitch: w.recoil.pitch * rk, yaw: w.recoil.yaw * rk * m.kickH, back: w.recoil.back * rk, roll: w.recoil.roll * rk, recover: w.recoil.recover },
  };
}
