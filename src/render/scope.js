/**
 * Picture-in-picture for magnified optics: draws the world (layer 0 only) along the optical axis into a linear HDR target that the ocular shader
 * (weapons/attachments/optics-lens.js) shows at the true angular magnification. Runs before the main frame, so the sun cascades it refreshes are
 * reused by the main pass instead of being drawn twice.
 *   ctx.scope.active, .target, .camera   for HUD and tests
 */
import * as THREE from 'three';
import { clamp, damp, smooth } from '../core/math.js';
import { dropAngle } from '../weapons/handling-math.js';
import { BARREL } from '../weapons/attachments/optics-lens.js';
const SIZE = { low: [512, 2], medium: [768, 2], high: [768, 4], ultra: [1024, 4] };

export function createScope(ctx) {
  const r = ctx.renderer, cam = new THREE.PerspectiveCamera(5, 1, 0.3, 3200), pos = new THREE.Vector3(), dir = new THREE.Vector3(), scl = new THREE.Vector3(), clear = new THREE.Color(), wind = new THREE.Vector3();
  cam.layers.set(0); cam.matrixAutoUpdate = false;
  let target = null, size = 0, time = 0, drift = 0, range = 100, tick = 0, bdcKey = '';
  function allocate() {
    const [n, msaa] = SIZE[ctx.settings.data.quality] ?? SIZE.high, samples = Math.min(msaa, r.capabilities.maxSamples); if (target && size === n && target.samples === samples) return;
    target?.dispose(); size = n; target = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples, depthBuffer: true, stencilBuffer: false, generateMipmaps: false }); target.texture.colorSpace = THREE.NoColorSpace; target.texture.name = 'scope';
  }
  /** hold-over marks: how far the bullet has fallen below the sight line at 400..800 m, in mil, for the round in the gun */
  function ladder(L, h, o) {
    const s = h.stats, z = Math.min(h.zero || 100, 200), solver = ctx.ballistics?.solveZero, key = `${s.id}|${s.ammoId}|${Math.round(s.mv)}|${z}|${!!solver}`; if (key === bdcKey) return; bdcKey = key;
    const sh = o.height + 0.031, up = (D) => { const v = solver?.call(ctx.ballistics, s, D, sh); return Number.isFinite(v) && Math.abs(v) < 0.35 ? v : dropAngle(s, D) + sh / D; }, u0 = up(z), m = [400, 500, 600, 700, 800].map((D) => clamp((up(D) - u0) * 1000, 0, 60));
    S.ladder = m; L.u.uBdc.value.set(m[0], m[1], m[2], m[3]); L.u.uBdc2.value.x = m[4];
  }
  const S = {
    active: false, camera: cam, ladder: null, get target() { return target; }, get range() { return range; },
    update(dt) {
      time += dt; const h = ctx.handling, o = ctx.viewmodel?.model?.optic; S.active = false; if (!o || !h?.stats) return; o.zoomNow = h.zoom ?? 1; o.zeroNow = h.zero ?? 100;
      const L = o.lens; if (!L) return; const U = L.u, live = h.ads > 0.05 && L.on(); S.active = live; U.uOpt.value.w = live ? smooth((h.ads - 0.05) / 0.2) : 0; if (!live) { U.uPip.value = L.blank; return; }
      const mag = L.mag(), env = ctx.env, p = env?.preset; U.uOpt.value.y = mag; U.uOpt.value.z = L.exit(mag); if (o.id === 'acog') ladder(L, h, o);
      L.axis.updateWorldMatrix(true, false); L.axis.matrixWorld.decompose(pos, cam.quaternion, scl); dir.set(0, 0, -1).applyQuaternion(cam.quaternion);
      // warm ground against cold air: strongest in the low sun, none at night; a real angle, so only magnification makes it visible
      const heat = p === 'golden' ? 1 : p === 'overcast' ? 0.55 : p === 'dusk' ? 0.25 : 0, yaw = ctx.player?.yaw ?? 0; if (env?.windAt) { env.windAt(pos, ctx.time, wind); drift += (wind.x * Math.cos(yaw) - wind.z * Math.sin(yaw)) * dt * 0.5; }
      U.uAir.value.set(heat * L.mirage * 0.000075 * smooth((mag - 2.5) / 6) * clamp(range / 250, 0.12, 1.5), time, drift, 0);
      // parallax: the reticle plane is focused at one distance; at others it floats against the target when the eye leaves the axis
      if ((tick = (tick + 1) % 8) === 0 && ctx.world?.raycast) { const hit = ctx.world.raycast(pos, dir, 1200); range = damp(range, hit ? Math.max(5, hit.distance) : 800, 6, dt * 8); }
      const focus = L.parallaxFree ?? clamp(h.zero ?? 100, 50, 800), e = U.uEye.value, k = Math.hypot(e.x, e.y) > 0.012 ? 0 : clamp(mag * (1 / range - 1 / focus), -0.12, 0.12) * 0.5; U.uShift.value.set(e.x * k, e.y * k);
      cam.position.copy(pos).addScaledVector(dir, L.reach); cam.matrix.compose(cam.position, cam.quaternion, scl.set(1, 1, 1));
      cam.fov = 2 * Math.atan(L.tanField * (1 + BARREL) / mag) * 180 / Math.PI; cam.near = 0.12 * Math.pow(mag, 0.75); cam.far = ctx.camera.far; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    },
    render() {
      if (!S.active) return; allocate();
      const rt = r.getRenderTarget(), ac = r.autoClear, tm = r.toneMapping, sa = r.shadowMap.autoUpdate, st = r.getScissorTest(), al = r.getClearAlpha(); r.getClearColor(clear);
      try { // env flags the sun map once per frame: drawing it here clears the flag. With any other setup the PiP keeps last frame's maps.
        r.shadowMap.autoUpdate = ctx.env?.sun?.shadow.autoUpdate === false; r.setScissorTest(false); r.toneMapping = THREE.NoToneMapping; r.autoClear = true; r.setRenderTarget(target); r.render(ctx.scene, cam);
      } finally { r.setRenderTarget(rt); r.autoClear = ac; r.toneMapping = tm; r.shadowMap.autoUpdate = sa; r.setScissorTest(st); r.setClearColor(clear, al); }
      ctx.viewmodel.model.optic.lens.u.uPip.value = target.texture;
    },
  };
  ctx.bus.on('weapon:model', ({ model }) => model?.fuse?.());
  ctx.bus.on('settings:change', ({ key }) => { if (key === 'quality' && target) allocate(); });
  return S;
}
