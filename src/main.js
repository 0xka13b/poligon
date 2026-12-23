import * as THREE from 'three';
import './ui/tokens.css';
import { createBus } from './core/bus.js';
import { createInput } from './core/input.js';
import { createSettings } from './core/settings.js';
import { createWorld } from './world/world.js';
import { createEnvironment } from './world/environment.js';
import { buildTerrain } from './world/terrain.js';
import { buildVegetation } from './world/vegetation.js';
import { buildStructures } from './world/structures.js';
import { buildBattlefield } from './world/battlefield.js';
import { buildKillhouse } from './world/killhouse.js';
import { createTargets } from './targets/targets.js';
import { createPlayer } from './player/controller.js';
import { createViewmodel } from './weapons/viewmodel.js';
import { createHandling } from './weapons/handling.js';
import { createBallistics } from './ballistics/ballistics.js';
import { createMuzzleFx } from './fx/muzzle.js';
import { createTacticalLights } from './fx/tactical-lights.js';
import { createImpactFx } from './fx/impacts.js';
import { createAudioEngine } from './audio/engine.js';
import { createGunshots } from './audio/gunshots.js';
import { createFoley } from './audio/foley.js';
import { createPipeline } from './render/pipeline.js';
import { createScope } from './render/scope.js';
import { createDrills } from './game/drills.js';
import { createHud } from './ui/hud.js';
import { createMenu } from './ui/menu.js';
import { createGunsmith } from './ui/gunsmith.js';
import { createNet } from './net/index.js';

const Q = new URLSearchParams(location.search), AUTO = Q.has('auto'), $ = (id) => document.getElementById(id);
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: AUTO });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
const bus = createBus();
const ctx = { renderer, canvas, bus, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(72, 1, 0.02, 3200), settings: createSettings(bus), time: 0, realDt: 0, timeScale: 1, state: 'boot', test: AUTO, query: Q, THREE };
window.G = ctx;
if (Q.get('time')) ctx.settings.data.time = Q.get('time'); if (Q.get('cam')) ctx.settings.data.cameraMode = Q.get('cam'); if (Q.get('quality')) ctx.settings.data.quality = Q.get('quality');
ctx.input = createInput(canvas, bus);
ctx.audio = createAudioEngine(ctx); ctx.gunshots = createGunshots(ctx, ctx.audio); ctx.foley = createFoley(ctx, ctx.audio);
ctx.menu = createMenu(ctx, $('menu'));
/** play | menu (pause) | gunsmith. The only way to change state. */
ctx.setState = (s, arg) => {
  const prev = ctx.state; if (s === prev) return; ctx.state = s; if (prev === 'gunsmith') ctx.gunsmith.close(); if (s !== 'menu') ctx.audio.start();
  $('gunsmith').hidden = s !== 'gunsmith'; ctx.hud?.show(s === 'play'); ctx.menu.show(s === 'menu', arg);
  if (s === 'play' && !AUTO) ctx.input.lock(); else if (s !== 'play') ctx.input.unlock(); if (s === 'gunsmith') ctx.gunsmith.open(arg); bus.emit('state', { state: s, prev });
};
bus.on('input:lock', ({ locked }) => { if (!locked && ctx.state === 'play' && !AUTO) ctx.setState('menu', 'pause'); });
canvas.addEventListener('mousedown', () => { if (ctx.state === 'play' && !ctx.input.locked) ctx.input.lock(); });

/** let the loading row paint first; rAF never fires in a hidden tab, hence the timer */
const painted = () => new Promise((r) => { const t = setTimeout(r, 80); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); })); });
const step = async (k, text, fn) => { const t0 = performance.now(); ctx.menu.progress?.(k, text); await painted(); try { return await fn(); } catch (e) { console.error(`[boot] ${text}`, e); } finally { (ctx.bootLog ??= []).push([text, Math.round(performance.now() - t0)]); } };
await document.fonts.ready;
ctx.world = createWorld(ctx);
ctx.env = await step(0.05, 'Небо и свет', () => createEnvironment(ctx));
await step(0.15, 'Рельеф', () => buildTerrain(ctx));
await step(0.3, 'Постройки', () => buildStructures(ctx));
await step(0.45, 'Поле боя', () => buildBattlefield(ctx));
await step(0.55, 'Тактический дом', () => buildKillhouse(ctx));
await step(0.62, 'Растительность', () => buildVegetation(ctx));
ctx.targets = await step(0.7, 'Мишени', () => createTargets(ctx));
ctx.player = createPlayer(ctx);
ctx.pipeline = createPipeline(ctx); ctx.scope = createScope(ctx);
ctx.viewmodel = createViewmodel(ctx);
ctx.muzzleFx = createMuzzleFx(ctx); ctx.impactFx = createImpactFx(ctx); ctx.tacticalLights = createTacticalLights(ctx);
ctx.ballistics = createBallistics(ctx); ctx.handling = createHandling(ctx);
ctx.drills = createDrills(ctx); ctx.hud = createHud(ctx, $('hud')); ctx.gunsmith = createGunsmith(ctx, $('gunsmith')); ctx.net = createNet(ctx);
const resize = () => { const w = innerWidth, h = innerHeight; ctx.camera.aspect = w / h; ctx.camera.updateProjectionMatrix(); ctx.pipeline.setSize(w, h); bus.emit('resize', { w, h }); };
addEventListener('resize', resize); resize();
if (Q.get('weapon')) ctx.settings.state.current = Q.get('weapon');
await step(0.85, 'Оружие', () => ctx.handling.equip(ctx.settings.state.current));

const input = ctx.input; let last = performance.now();
function tick(realDt) {
  ctx.realDt = realDt; const entered = ctx.state, live = ctx.state === 'play', dt = live ? realDt * ctx.timeScale : 0; ctx.dt = dt; ctx.time += dt; renderer.info.reset();
  if (live) {
    if (input.pressed('slowmo') && !ctx.net.active) { ctx.timeScale = ctx.timeScale < 1 ? 1 : 0.15; bus.emit('slowmo', { on: ctx.timeScale < 1 }); }
    const S = ctx.settings; if (input.pressed('cameraMode')) S.set('cameraMode', S.get('cameraMode') === 'bodycam' ? 'clean' : 'bodycam');
    if (input.pressed('nvg')) { const on = S.get('cameraMode') !== 'nvg'; if (on) ctx.preNvg = S.get('cameraMode'); S.set('cameraMode', on ? 'nvg' : ctx.preNvg ?? 'bodycam'); }
    if (input.pressed('gunsmith')) ctx.setState('gunsmith');
    else { ctx.player.update(dt); ctx.handling.update(dt); ctx.ballistics.update(dt); ctx.targets.update(dt); ctx.world.update(dt); ctx.drills.update(dt); }
  }
  if (ctx.state === 'gunsmith' && entered === 'gunsmith') { if (input.pressed('gunsmith')) ctx.setState('play'); else ctx.gunsmith.update(realDt); }
  ctx.net.update(realDt); // after the player and the gun, before rendering: poses leave and arrive in the same frame
  ctx.env?.update(dt); ctx.tacticalLights.update(dt); ctx.muzzleFx.update(dt); ctx.impactFx.update(dt); ctx.audio.update(); ctx.gunshots.update(dt); ctx.foley.update(dt); ctx.hud.update(realDt);
  if (ctx.state !== 'gunsmith') { ctx.scope.update(dt); ctx.scope.render(); }
  ctx.pipeline.render(realDt); input.endFrame();
}
/** test hook: advance n frames of dt synchronously */
ctx.step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) tick(dt); };
const errors = new Map(); const loop = (now) => { requestAnimationFrame(loop); if (ctx.manual) { last = now; return; } const dt = Math.max(0, Math.min((now - last) / 1000, 0.05)); /* the first rAF stamp can predate `last` */ last = now; try { tick(dt); } catch (e) { const k = String(e.stack).slice(0, 200); if (!errors.has(k)) { errors.set(k, 1); console.error('[tick]', e); } input.endFrame(); } };
ctx.menu.progress?.(1, 'Готово');
if (AUTO) { input.force(true); ctx.setState('play'); const p = Q.get('pos')?.split(',').map(Number); if (p) ctx.player.teleport(p[0], p[1], (p[2] || 0) * Math.PI / 180, (p[3] || 0) * Math.PI / 180); } else ctx.setState('menu', 'start');
requestAnimationFrame(loop); window.__ready = true;
