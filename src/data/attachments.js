// Modifiers multiply unless named add*. Keys: ads (ADS time), recoil, kickH (horizontal), sway, ergo, mv, moa, flash, loud, mass (kg, added)
export const ATTACHMENTS = {
  optic: {
    iron:   { name: 'Механика', desc: 'Штатные прицельные приспособления.', mods: {} },
    t2:     { name: 'Micro T-2', desc: 'Микроколлиматор, точка 2 MOA.', mods: { ads: 0.97, mass: 0.13 } },
    holo:   { name: 'EXPS3 Holo', desc: 'Голографический: кольцо 68 MOA и точка 1 MOA.', mods: { mass: 0.32 } },
    holo3x: { name: 'EXPS3 + G33', desc: 'Голограф с откидным увеличителем 3×. Колесо мыши откидывает.', zoom: [1, 3], mods: { ads: 1.12, mass: 0.6 } },
    acog:   { name: 'ACOG 4×32', desc: 'Призматика 4×, шеврон с баллистической шкалой.', zoom: [4, 4], mods: { ads: 1.12, mass: 0.43 } },
    lpvo:   { name: 'LPVO 1–6×24', desc: 'Переменная кратность, сетка MIL. Колесо мыши меняет зум.', zoom: [1, 6], mods: { ads: 1.18, mass: 0.6 } },
    sniper: { name: 'PST 5–25×56', desc: 'Дальнобойный, сетка FFP MIL с сеткой упреждений.', zoom: [5, 25], mods: { ads: 1.35, mass: 0.95 } },
    rmr:    { name: 'RMR', desc: 'Открытый мини-коллиматор 3.25 MOA.', mods: { mass: 0.04 } },
  },
  muzzle: {
    none:  { name: 'Без ДТК', desc: 'Голая резьба с защитной гайкой.', mods: { flash: 1.5 } },
    flash: { name: 'Пламегаситель', desc: 'Рассеивает вспышку.', mods: { flash: 0.45, mass: 0.06 } },
    comp:  { name: 'Компенсатор', desc: 'Прижимает ствол, вспышка вверх.', mods: { recoil: 0.86, kickH: 0.9, flash: 1.2, loud: 1.1, mass: 0.08 } },
    brake: { name: 'Дульный тормоз', desc: 'Сильно режет отдачу, громкий и пыльный.', mods: { recoil: 0.74, kickH: 1.05, flash: 1.5, loud: 1.25, mass: 0.12 } },
    supp:  { name: 'Глушитель', desc: 'Гасит вспышку и звук, даёт газ в лицо.', suppressed: true, mods: { recoil: 0.88, flash: 0.04, loud: 0.3, ads: 1.1, mv: 1.01, mass: 0.45 } },
    suppk: { name: 'Глушитель K', desc: 'Короткий: громче, но манёвренней.', suppressed: true, mods: { recoil: 0.93, flash: 0.12, loud: 0.45, ads: 1.04, mass: 0.28 } },
  },
  underbarrel: {
    none:   { name: 'Нет', desc: '', mods: {} },
    vgrip:  { name: 'Вертикальная', desc: 'Лучший контроль вертикальной отдачи.', mods: { recoil: 0.9, ads: 1.03, mass: 0.1 } },
    agrip:  { name: 'Угловая AFG', desc: 'Быстрее вскидка, меньше увод вбок.', mods: { ads: 0.93, kickH: 0.9, mass: 0.07 } },
    stop:   { name: 'Hand stop', desc: 'Минималистичный упор.', mods: { ads: 0.96, sway: 0.95, mass: 0.03 } },
    bipod:  { name: 'Сошки', desc: 'Раскладываются лёжа или сидя: почти убирают отдачу.', mods: { ads: 1.08, mass: 0.35 }, bipod: true },
  },
  tactical: {
    none:  { name: 'Нет', desc: '', mods: {} },
    light: { name: 'Фонарь 1000 лм', desc: 'L включает.', light: true, mods: { mass: 0.12 } },
    laser: { name: 'ЛЦУ зелёный', desc: 'P включает.', laser: '#35ff4a', mods: { mass: 0.09 } },
    peq:   { name: 'PEQ-15', desc: 'Лазер и подсветка. Лазер виден только в ПНВ, если выбран ИК.', light: true, laser: '#35ff4a', mods: { mass: 0.21 } },
  },
};
export const FINISHES = {
  black:  { name: 'Чёрный анод', receiver: '#1b1c1e', furniture: '#17181a' },
  fde:    { name: 'FDE', receiver: '#8a7456', furniture: '#7d6d50' },
  od:     { name: 'Olive Drab', receiver: '#454a35', furniture: '#4d523b' },
  grey:   { name: 'Tungsten', receiver: '#595b5c', furniture: '#2a2b2d' },
  sand:   { name: 'Desert spray', receiver: '#a8946f', furniture: '#a08c68', camo: 'spray' },
  multi:  { name: 'Multicam', receiver: '#7b7258', furniture: '#7b7258', camo: 'multi' },
  winter: { name: 'Winter wash', receiver: '#c6c8c6', furniture: '#bfc1be', camo: 'wash' },
  classic:{ name: 'Классика', receiver: '#202124', furniture: 'wood' },
};
