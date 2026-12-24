/** The proving ground: the map object from its constants, its builders in their order. */
import { LAYOUT } from '../world/layout.js';
import { groundHeight, groundNormal } from '../world/heightfield.js';
import { buildTerrain } from '../world/terrain.js';
import { buildVegetation } from '../world/vegetation.js';
import { buildStructures } from '../world/structures.js';
import { buildBattlefield } from '../world/battlefield.js';
import { buildKillhouse } from '../world/killhouse.js';
import { createTargets } from '../targets/targets.js';
export { createDrills } from '../game/drills.js';

export const createMap = (ctx) => ({
  id: 'range', name: 'Полигон', pvp: false, climb: true, bounds: LAYOUT.bounds, spawn: LAYOUT.spawn, markers: LAYOUT.markers, spawns: [],
  view: { x: -1.7, z: 2.5, yaw: 0.17, pitch: 0.015 }, // the start screen: the range opens to the right of the panel
  isSafe: (x, z) => z > -0.75, // the shed and the whole base behind the firing line
  groundHeight, groundNormal, surfaceAt: (x, z) => ctx.world.surfaceAt?.(x, z) ?? 'dirt',
});
export async function build(ctx, step) {
  await step(0.15, 'Рельеф', () => buildTerrain(ctx));
  await step(0.3, 'Постройки', () => buildStructures(ctx));
  await step(0.45, 'Поле боя', () => buildBattlefield(ctx));
  await step(0.55, 'Тактический дом', () => buildKillhouse(ctx));
  await step(0.62, 'Растительность', () => buildVegetation(ctx));
  ctx.targets = await step(0.7, 'Мишени', () => createTargets(ctx));
}
