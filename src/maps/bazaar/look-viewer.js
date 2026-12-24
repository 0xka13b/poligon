/**
 * Bench for the desert kit: a street with every piece, in the real sky and post pipeline.
 *   maps-kit.html?time=noon|overcast|golden|dusk|night & at=x,y,z,yaw,pitch[,fov]
 *   window.V: { shot(x,y,z,yawDeg,pitchDeg,fov), time(name), kit, stats() }; window.G is the usual ctx
 */
import * as THREE from 'three';
import { createBus } from '../../core/bus.js';
import { createWorld } from '../../world/world.js';
import { createEnvironment } from '../../world/environment.js?bench';
import { createPipeline } from '../../render/pipeline.js';
import { desertSky } from './sky.js';
import * as kit from './kit.js';
import { bench } from './look-bench.js';
const Q = new URLSearchParams(location.search), renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); document.body.append(renderer.domElement);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
const bus = createBus(), flat = () => 0, ctx = window.G = { renderer, bus, canvas: renderer.domElement, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(62, 1, 0.02, 3200), settings: { data: { time: 'overcast', cameraMode: Q.get('cam') ?? 'clean', quality: 'high', wind: 2, fov: 62 }, get(k) { return this.data[k]; } }, time: 0, realDt: 1 / 60, timeScale: 1, state: 'play', test: true, query: Q, THREE, player: null,
  map: { id: 'bazaar', bounds: { x: [-30, 30], z: [-50, 50] }, groundHeight: flat, groundNormal: (x, z, o) => o.set(0, 1, 0) } };
await document.fonts.ready; ctx.world = createWorld(ctx);
const want = Q.get('time') ?? 'noon'; if (want === 'noon') desertSky.presets.overcast = desertSky.presets.noon; // the settings know four names; the bench swaps the first one for whatever is asked
ctx.env = await createEnvironment(ctx); const t0 = performance.now(); await kit.init(ctx); bench(ctx, kit); const t1 = performance.now(); ctx.world.update(0.016); const t2 = performance.now();
ctx.pipeline = createPipeline(ctx); const size = () => { ctx.camera.aspect = innerWidth / innerHeight; ctx.camera.updateProjectionMatrix(); ctx.pipeline.setSize(innerWidth, innerHeight); }; size(); addEventListener('resize', size);
const frame = (n = 1) => { for (let i = 0; i < n; i++) { ctx.time += 1 / 60; renderer.info.reset(); ctx.world.update(1 / 60); ctx.env.update(1 / 60); ctx.pipeline.render(1 / 60); } };
window.V = { kit, stats: () => ({ ...kit.stats(), build: Math.round(t1 - t0), bake: Math.round(t2 - t1), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }), time(n) { ctx.env.setTime(n); frame(40); }, frame,
  shot(x, y, z, yaw = 0, pitch = 0, fov = 62) { const c = ctx.camera; c.position.set(x, y, z); c.rotation.set(pitch * Math.PI / 180, yaw * Math.PI / 180, 0, 'YXZ'); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); frame(14); return this.stats(); } };
V.time(want === 'noon' ? 'overcast' : want); const a = (Q.get('at') ?? '0,1.7,12,0,0').split(',').map(Number); V.shot(...a); window.__ready = true;
