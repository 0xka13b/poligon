import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise1, clamp, lerp, smooth, DEG } from '../core/math.js';
import { patchShaders, FOG, ROOF } from './sky-fog.js';
import { setupCascades, BODY_LAYER } from './sky-shadow.js';
import { createSky } from './sky-dome.js';
import { createHorizon } from './sky-horizon.js';
import { LAYOUT } from './layout.js';

// Angles in degrees. az: 0 = downrange (-Z), + = to the player's right. `light` is the shadow-casting key; `sky` is where the real sun/moon sits (below the horizon at dusk).
// Colours are linear radiance; a white card facing the sky in `overcast` reads about 1.
const PRESETS = {
  overcast: {
    light: { az: -118, el: 47, color: [1.0, 0.955, 0.89], power: 1.2, soft: [0.008, 0.10] }, sky: { az: -64, el: 36 }, atmo: [6, 0, 0.9], skyGain: 0.9,
    lit: [0.80, 0.82, 0.85], shade: [0.165, 0.187, 0.217], glow: [0.95, 0.88, 0.76], patch: 0.75, cirrus: [0.60, 0.64, 0.69], deckA: [0.74, 0.3, 1.5, 0.00017], deckB: [0.7, 0.5, 0.9, 0.00004],
    fog: { base: [0.50, 0.545, 0.59], sun: [0.68, 0.69, 0.68], density: 0.0006, falloff: 1 / 260, exp: 5, near: 25 },
    ground: [0.105, 0.097, 0.078], tree: [0.075, 0.082, 0.075], env: 1.35, exposure: 1.3, lamps: 0, fire: 0.12, smoke: [[0.30, 0.31, 0.33], [0.05, 0.052, 0.057]], drift: 1, breathe: 0.16, flash: 0.35, roof: 0.82, gunEnv: 0.55 },
  golden: {
    light: { az: -57, el: 11.5, color: [1.0, 0.63, 0.33], power: 4.3, soft: [0.0016, 0.012] }, sky: { az: -57, el: 8.5 }, atmo: [14, 0, 1.1], skyGain: 1.25,
    lit: [1.5, 0.98, 0.62], shade: [0.30, 0.27, 0.32], glow: [1.7, 0.95, 0.42], patch: 0.5, disc: 16, cirrus: [1.0, 0.7, 0.5], deckA: [0.62, 0.15, 1.7, 0.00019], deckB: [0.54, 0.42, 0.6, 0.000045],
    fog: { base: [0.40, 0.385, 0.41], sun: [1.5, 0.86, 0.42], density: 0.00072, falloff: 1 / 150, exp: 7, near: 10 },
    ground: [0.12, 0.09, 0.055], tree: [0.075, 0.06, 0.042], env: 0.8, exposure: 1.0, lamps: 0.12, fire: 0.25, smoke: [[0.62, 0.40, 0.26], [0.07, 0.055, 0.06]], drift: 0.6, breathe: 0.05, flash: 0.5, roof: 0.78, gunEnv: 0.8 },
  dusk: {
    light: { az: 38, el: 24, color: [0.62, 0.70, 1.0], power: 0.16, soft: [0.012, 0.09] }, sky: { az: 34, el: -5.2 }, atmo: [9, 0.0, 0.006], skyGain: 9,
    lit: [0.092, 0.078, 0.105], shade: [0.017, 0.024, 0.044], glow: [0.15, 0.058, 0.026], patch: 0.55, tint: [0.62, 0.86, 1.25], cirrus: [0.075, 0.082, 0.13], deckA: [0.61, 0.17, 1.6, 0.00019], deckB: [0.6, 0.5, 0.5, 0.00004],
    fog: { base: [0.040, 0.062, 0.104], sun: [0.20, 0.098, 0.066], density: 0.0009, falloff: 1 / 170, exp: 7, near: 15 },
    ground: [0.013, 0.015, 0.021], tree: [0.010, 0.012, 0.017], env: 1.0, exposure: 0.6, lamps: 0.8, fire: 0.6, smoke: [[0.050, 0.050, 0.068], [0.010, 0.012, 0.019]], drift: 0.6, breathe: 0, flash: 0.25, roof: 0.6 },
  night: {
    light: { az: -52, el: 38, color: [0.56, 0.71, 1.0], power: 0.075, soft: [0.0018, 0.012] }, sky: { az: -27, el: 19 }, atmo: [3, 0, 0.35], skyGain: 0.010,
    lit: [0.030, 0.038, 0.052], shade: [0.0032, 0.0042, 0.0068], glow: [0.040, 0.050, 0.068], patch: 0.35, cirrus: [0.013, 0.017, 0.025], deckA: [0.60, 0.17, 1.6, 0.0002], deckB: [0.5, 0.5, 0.45, 0.00004], stars: 0.5, moon: 0.7,
    fog: { base: [0.0062, 0.0086, 0.0135], sun: [0.014, 0.019, 0.028], density: 0.0011, falloff: 1 / 120, exp: 6, near: 10 },
    ground: [0.0022, 0.0025, 0.0032], tree: [0.0012, 0.0016, 0.0022], env: 1.0, exposure: 2.2, lamps: 1, fire: 0.75, smoke: [[0.012, 0.014, 0.019], [0.002, 0.0026, 0.004]], drift: 0.5, breathe: 0, flash: 0.10, roof: 0.6 },
};
/**
 * Another map may bring its own sky: src/maps/bazaar/sky.js exports `desertSky`, every field optional.
 *   presets  { overcast|golden|dusk|night: partial preset }  laid over PRESETS, one level deep (light, sky, fog are merged by key, arrays replaced); a new name is laid over overcast
 *   horizon  (ctx, sky) => { u, level, gain, update(dt) } | null   instead of the smoke columns behind the ridge; `u` keeps the uniform names of sky-horizon.js; null: nothing, no flashes
 *   floods   [[x,y,z],[x,y,z]], lamp [x,y,z]   places for the three existing lamps (lights are never added at runtime); without them they stay dark on that map
 *   setup    (ctx, env)        once, after the first setTime
 *   onTime   (name, preset, env)   after every change of the time of day, before the sky is baked into the environment map
 *   update   (dt, env)         every frame
 */
async function loadSky(ctx) { if (ctx.map?.id !== 'bazaar') return null; try { return (await import('../maps/bazaar/sky.js')).desertSky ?? {}; } catch (e) { console.error('[env] desert sky', e); return {}; } }
const NO_HORIZON = () => { const c = () => ({ value: new THREE.Color() }); return { u: { uFire: { value: 0 }, uWind: { value: 0 }, uSmokeLit: c(), uSmokeDark: c(), uKeySide: { value: new THREE.Vector3() } }, level: 0, gain: 0, update() {} }; };
const over = (a, b = {}) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? { ...a[k], ...b[k] } : b[k]; return o; };
const dirOf = (az, el, out) => out.set(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG));

/** Shadow-only body, so at a low sun the player sees a person holding the gun and not a flying rifle. */
function createBody(ctx) {
  const g = [], add = (r, len, x, y, z, rx = 0) => g.push(new THREE.CapsuleGeometry(r, len, 3, 8).rotateX(rx).translate(x, y, z));
  add(0.085, 0.68, -0.12, 0.44, 0.03, 0.08); add(0.085, 0.68, 0.13, 0.44, 0.0, -0.08); add(0.17, 0.36, 0, 1.13, 0.02); add(0.19, 0.12, 0, 1.36, 0.02); add(0.115, 0.08, 0, 1.68, -0.01);
  for (const s of [-1, 1]) { add(0.09, 0.1, s * 0.2, 1.42, 0.02); add(0.055, 0.3, s * 0.27, 1.22, -0.04, -0.35); add(0.048, 0.26, s * 0.17, 1.18, -0.26, 1.25); } // shoulders, upper arms, forearms on the gun
  const group = new THREE.Group(), mat = new THREE.MeshBasicMaterial(); group.name = 'bodyShadow'; { const m = new THREE.Mesh(mergeGeometries(g), mat); m.castShadow = true; m.layers.set(BODY_LAYER); m.raycast = () => {}; group.add(m); }
  ctx.scene.add(group); return { group, update() { const p = ctx.player; if (!p) return; group.position.copy(p.position); group.position.y -= 0.02; group.rotation.y = p.yaw; group.scale.y = clamp((p.eyeHeight ?? 1.68) / 1.68, 0.2, 1.1); const b = 0.14; group.position.x += Math.sin(p.yaw) * b; group.position.z += Math.cos(p.yaw) * b; } };
}

export async function createEnvironment(ctx) {
  patchShaders(); const D = await loadSky(ctx), SKY = D?.presets ? Object.fromEntries([...new Set([...Object.keys(PRESETS), ...Object.keys(D.presets)])].map((k) => [k, over(PRESETS[k] ?? PRESETS.overcast, D.presets[k])])) : PRESETS;
  const KEY = ctx.map?.timeKey ?? 'time', { scene, settings } = ctx, light = (l) => { l.layers.enable(1); scene.add(l); return l; };
  // Every light exists from the start and stays; presets only change intensity.
  const sun = light(new THREE.DirectionalLight('#fff', 1)); sun.castShadow = true; scene.add(sun.target);
  const line = LAYOUT.firingLine, floods = [-1, 1].map((s) => { const l = light(new THREE.PointLight('#ffd9a8', 0, 90, 1.35)); l.position.set(s * 7.8, 2.5, 3.4); return l; });
  const lamp = light(new THREE.PointLight('#ffb066', 0, 46, 1.6)); lamp.position.set(2, 5.2, 30);
  if (D) { D.floods?.forEach((p, i) => floods[i]?.position.set(...p)); if (D.lamp) lamp.position.set(...D.lamp); }
  let P = SKY.overcast; scene.background = null; scene.fog = new THREE.Fog('#889', 50, 2500);
  const body = createBody(ctx), sky = createSky(ctx), horizon = !D || D.horizon === undefined ? createHorizon(ctx, sky) : D.horizon?.(ctx, sky) ?? NO_HORIZON(), shadows = setupCascades(ctx.renderer, sun, ctx.camera, () => body.group), U = sky.u;
  ROOF.set([(line.x[0] + line.x[1]) / 2, (line.z[0] + line.z[1]) / 2 - 0.35, (line.x[1] - line.x[0]) / 2 + 0.35, (line.z[1] - line.z[0]) / 2 + 0.7, 3.0, 0.7, 0.88, 0]);
  // Gun pass only (camera without layer 0): the roof hides the sky (the shed's own materials already darken themselves), and the shooter's own body and head hide
  // part of the hemisphere behind the weapon; without that a black rifle under an overcast sky turns milky grey.
  let envKeep = 1, open = 1; // open: rough brightness of the open sky, for what a roof leaves of it
  scene.onBeforeRender = (_, __, cam) => { const gun = !(cam.layers.mask & 1); ROOF[7] = gun && !D ? 1 : 0; envKeep = scene.environmentIntensity; if (gun) scene.environmentIntensity *= (P.gunEnv ?? 1) * (ctx.map?.cover?.gain(ctx.camera.position, open) ?? 1); };
  scene.onAfterRender = () => { scene.environmentIntensity = envKeep; };

  const keyDir = new THREE.Vector3(), windDir = new THREE.Vector3(1, 0, 0), ring = Array.from({ length: 16 }, () => new THREE.Vector3()); let ri = 0, skyClock = 0;
  const env = {
    sun, sunDir: new THREE.Vector3(), preset: '', presets: Object.keys(SKY), exposure: 1, isNight: false, fogColor: new THREE.Color(), lampLevel: 0, floods, lamp, sky, horizon, shadows,
    /** 0..1 brightness of the current flash behind the ridge; see also bus 'horizon:flash' {delay, distance, azimuth, power} */
    get lightning() { return horizon.level; },
    setTime(name) {
      if (!SKY[name]) name = 'overcast'; if (name === env.preset) return; P = SKY[name]; env.preset = name; env.exposure = P.exposure; env.isNight = name === 'night'; env.lampLevel = P.lamps;
      const L = P.light, f = P.fog; dirOf(L.az, L.el, env.sunDir); sun.color.setRGB(...L.color); sun.intensity = L.power; shadows.softness(...L.soft); dirOf(P.sky.az, P.sky.el, U.uSkySun.value); keyDir.copy(U.uSkySun.value); keyDir.y = Math.max(keyDir.y, 0.05); U.uKey.value.copy(keyDir.normalize());
      FOG.set([...f.base, f.density, ...f.sun, f.falloff, ...U.uSkySun.value.toArray(), f.exp, f.near, 0.985, 0, 0]); env.fogColor.setRGB(...f.base); scene.fog.color.copy(env.fogColor);
      U.uTint.value.setRGB(...(P.tint ?? [1, 1, 1])); U.uSky.value = P.skyGain; for (const [k, v] of [['uLit', P.lit], ['uShade', P.shade], ['uGlow', P.glow], ['uCirrus', P.cirrus], ['uGround', P.ground], ['uTree', P.tree]]) U[k].value.setRGB(...v);
      U.uDeckA.value.set(...P.deckA); U.uDeckB.value.set(...P.deckB); U.uPatch.value = P.patch; U.uDisc.value = P.disc ?? 0; U.uStars.value = P.stars ?? 0; U.uMoon.value = P.moon ?? 0;
      horizon.u.uFire.value = P.fire; horizon.u.uSmokeLit.value.setRGB(...P.smoke[0]); horizon.u.uSmokeDark.value.setRGB(...P.smoke[1]); horizon.u.uKeySide.value.set(Math.sign(U.uSkySun.value.x), 0, 0); horizon.gain = P.flash;
      for (const l of floods) l.intensity = 9 * P.lamps * (name === 'golden' || (D && !D.floods) ? 0 : 1); lamp.intensity = D && !D.lamp ? 0 : name === 'night' || name === 'dusk' ? 14 * P.lamps : 0; ROOF[5] = P.roof; D?.onTime?.(name, P, env);
      sky.bakeAtmosphere(P.sky.el * DEG, P.atmo[0], P.atmo[2]); sky.bakeEnvironment(); scene.environmentIntensity = P.env; open = Math.max(0.004, (P.lit[1] * 0.25 + P.shade[1] * 0.75) * P.env); ctx.bus.emit('env:preset', { name, lamps: P.lamps, isNight: env.isNight });
    },
    /** m/s at a world position. Pass `out` to keep the vector: without it a pooled one is returned (valid for the next 15 calls). */
    windAt(pos, t = ctx.time, out = ring[ri++ & 15]) {
      const mean = settings.data.wind ?? 0, x = pos?.x ?? 0, y = pos?.y ?? 1.5, z = pos?.z ?? 0, h = Math.max(0.3, y - ctx.world.groundHeight(x, z));
      // gust fronts travel downwind; the direction wanders over minutes; log profile: calmer at the ground
      const a = 0.35 + 0.9 * noise1(t * 0.011, 3) + 0.22 * noise1(t * 0.13 + x * 0.004, 4), s = t * 0.22 - (x * Math.cos(a) + z * Math.sin(a)) * 0.018, g = 1 + 0.38 * noise1(s, 1) + 0.2 * noise1(s * 3.7, 2) + 0.55 * smooth((noise1(s * 0.35, 5) - 0.35) / 0.5);
      const v = Math.max(0, mean * g) * clamp(Math.log(h / 0.03 + 1) / Math.log(10 / 0.03), 0.3, 1.35); return out.set(Math.cos(a) * v, 0.06 * v * noise1(s * 2.3, 6), Math.sin(a) * v);
    },
    update(dt) {
      skyClock += dt; U.uTime.value = skyClock; const k = (0.0012 + 0.0004 * (settings.data.wind ?? 2)) * P.drift; U.uScroll.value.x -= k * dt; U.uScroll.value.y += k * 0.35 * dt;
      if (P.breathe) sun.intensity = P.light.power * (1 + P.breathe * noise1(skyClock * 0.05, 8) + P.breathe * 0.5 * noise1(skyClock * 0.17, 9));
      horizon.update(dt); env.windAt(null, ctx.time, windDir); horizon.u.uWind.value = lerp(horizon.u.uWind.value, clamp(0.12 + windDir.x * 0.06, -0.6, 0.6), Math.min(1, dt * 0.05));
      D?.update?.(dt, env); body.update(); const c = ctx.camera; sun.target.position.copy(c.position); sun.position.copy(c.position).addScaledVector(env.sunDir, 100); shadows.update(env.sunDir);
    },
  };
  U.uScroll.value.set(0.21, 0.37); shadows.setQuality(settings.data.quality); env.setTime(settings.data[KEY] ?? ctx.map?.time ?? settings.data.time); D?.setup?.(ctx, env); env.update(0);
  // a map with its own hours keeps them under its own key; the picture pipeline only listens to 'time'
  ctx.bus.on('settings:change', ({ key, value }) => { if (key === KEY || key === 'time') env.setTime(value); if (key === KEY && KEY !== 'time') ctx.bus.emit('settings:change', { key: 'time', value }); if (key === 'quality') shadows.setQuality(value); });
  return env;
}
