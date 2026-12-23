/**
 * Dev bench for guns and attachments.
 *  viewer.html?weapon=ID & view=left|right|top|bottom|front|rear|q|ql|fp|ads  (fp/ads = first person with hands)
 *   &set=optic:holo,muzzle:supp,finish:fde,wear:0.6   loadout overrides
 *   &clip=reload&t=0.8     pose of a clip at time t        &open=1  bolt locked back   &trigger=1   &explode=1
 *   &zoom=2 &at=x,y,z      closer / look at a gun-space point   &hands=0   &bg=dark
 *   &sheet=left,right,top,q              several views in one image (grid)
 *   &strip=reload&n=12&view=fp           a clip as n frames in one image
 *   window.V exposes {model, vm, shoot(view), scene, THREE}
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createViewmodel, DEFAULT_CLIPS } from '../weapons/viewmodel.js';
import { defaultLoadout } from '../data/weapons.js';
import { createBus } from '../core/bus.js';
await document.fonts.ready;
const Q = new URLSearchParams(location.search), num = (k, d) => (Q.has(k) ? +Q.get(k) : d), W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.5; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = false; document.body.append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(Q.get('bg') === 'dark' ? '#23252a' : '#8d9296'); scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.55;
const sun = new THREE.DirectionalLight('#fff3e0', 3.2); sun.position.set(-1.2, 2.4, 1.0); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.0006; Object.assign(sun.shadow.camera, { left: -0.8, right: 0.8, top: 0.8, bottom: -0.8, near: 0.1, far: 6 }); scene.add(sun); const rim = new THREE.DirectionalLight('#bcd2ff', 1.4); rim.position.set(2, 0.6, -1.5); scene.add(rim); for (const l of [sun, rim]) l.layers.enableAll();
const camera = new THREE.PerspectiveCamera(60, W / H, 0.005, 50); camera.layers.enableAll();
const id = Q.get('weapon') || 'm4a1', L = defaultLoadout(id); for (const kv of (Q.get('set') || '').split(',')) { const [k, v] = kv.split(':'); if (v) L[k] = k === 'wear' ? +v : v; }
const ctx = { scene, camera, renderer, bus: createBus(), settings: { data: { quality: 'high' } }, viewer: true, time: 0, state: 'play' }; ctx.viewmodel = createViewmodel(ctx); const vm = ctx.viewmodel, model = await vm.load(id, L);
if (num('open', 0)) vm.setLocked(true); vm.triggerPull = num('trigger', 0); vm.fingerOn = vm.triggerPull > 0; vm.dist = num('explode', 0);
const box = new THREE.Box3(), c = new THREE.Vector3(), sz = new THREE.Vector3();
const DIRS = { left: [-1, 0, 0], right: [1, 0, 0], top: [0, 1, 0.0001], bottom: [0, -1, 0.0001], front: [0, 0, -1], rear: [0, 0, 1], q: [0.75, 0.42, -0.62], ql: [-0.75, 0.42, 0.62], qr: [0.8, 0.35, 0.6], qf: [-0.7, 0.3, -0.75], qb: [0.7, -0.5, 0.5] };
function pose(view, clip, t) {
  const fp = view === 'fp' || view === 'ads', def = clip && (model.clips?.[clip] ?? DEFAULT_CLIPS[clip]);
  camera.position.set(0, 1.6, 0); camera.quaternion.identity(); camera.fov = fp ? num('fov', 60) : 24; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  vm.hands.group.visible = fp || Q.get('hands') === '1'; if (Q.get('hands') === '0') vm.hands.group.visible = false; vm.player.stop(); if (def) { vm.player.play(clip, def); vm.player.evs = []; vm.player.t = t; vm.player.speed = 0; if (def.events) for (const [et, n] of [...def.events].sort((a, b) => a[0] - b[0])) { if (et > t) break; if (n === 'boltForward') { vm.lock = vm.lockTarget = 0; } if (n === 'boltLock') { vm.lock = vm.lockTarget = 1; } } if (clip === 'reloadEmpty' && !def.events?.some(([et, n]) => n === 'boltForward' && et <= t) && model.spec.holdOpen) { vm.lock = vm.lockTarget = 1; } }
  if (fp) { const s = model.spec.sidearm, off = view === 'ads' ? null : new THREE.Vector3(s ? 0.07 : 0.085, s ? -0.12 : -0.13, s ? -0.38 : -0.27); if (off) vm.group.position.set(0, 1.6, 0).add(off); else { vm.group.position.set(0, 0, 0); vm.group.quaternion.identity(); vm.group.updateMatrixWorld(true); model.aim.getWorldPosition(c); vm.group.position.set(0, 1.6, 0).sub(c); } } else vm.group.position.set(0, 1.6, 0);
  vm.group.quaternion.identity(); vm.update(1e-4); scene.updateMatrixWorld(true); if (fp) return;
  box.makeEmpty(); model.root.traverse((o) => { if (o.isMesh && o.visible) box.expandByObject(o); }); box.getCenter(c); box.getSize(sz); const at = Q.get('at')?.split(',').map(Number); if (at) c.set(at[0], 1.6 + at[1], at[2]);
  const d = new THREE.Vector3(...DIRS[view]).normalize(), half = Math.max(view === 'front' || view === 'rear' ? sz.y / 2 : sz.y / 2, (view === 'front' || view === 'rear' ? sz.x : sz.z) / 2 / camera.aspect) * 1.12 / num('zoom', 1);
  camera.position.copy(c).addScaledVector(d, half / Math.tan(camera.fov * Math.PI / 360) + 0.05); if (view === 'top') camera.up.set(-1, 0, 0); else if (view === 'bottom') camera.up.set(1, 0, 0); else camera.up.set(0, 1, 0); camera.lookAt(c); camera.updateMatrixWorld();
  if (view === 'top' || view === 'bottom') { camera.up.set(0, 1, 0); }
}
function draw(x, y, w, h, view, clip, t) { camera.aspect = w / h; renderer.setViewport(x, H - y - h, w, h); renderer.setScissor(x, H - y - h, w, h); renderer.setScissorTest(true); pose(view, clip, t); renderer.clear(); renderer.render(scene, camera); }
const strip = Q.get('strip'), clip = Q.get('clip'), jobs = [];
if (strip) { const n = num('n', 12), D = (model.clips?.[strip] ?? DEFAULT_CLIPS[strip]).duration, t0 = num('t0', 0), t1 = num('t1', D); for (let i = 0; i < n; i++) jobs.push([Q.get('view') || 'fp', strip, t0 + (t1 - t0) * i / (n - 1)]); }
else for (const v of (Q.get('sheet') || Q.get('view') || 'right').split(',')) jobs.push([v, clip, num('t', 0)]);
const cols = jobs.length === 1 ? 1 : jobs.length === 2 ? 1 : Math.ceil(Math.sqrt(jobs.length)), rows = Math.ceil(jobs.length / cols), w = Math.floor(W / cols), h = Math.floor(H / rows);
const all = () => jobs.forEach((j, i) => draw((i % cols) * w, Math.floor(i / cols) * h, w, h, ...j)); all(); all();
let tris = 0, calls = 0; model.root.traverse((o) => { if (o.isMesh) { tris += o.geometry.attributes.position.count / 3; calls++; } }); console.info(`[viewer] ${id}: ${Math.round(tris)} tris, ${calls} meshes, clips: ${Object.keys(model.clips || {})}`);
window.V = { model, vm, scene, camera, renderer, THREE, draw, redraw: all, jobs }; window.__ready = true;
