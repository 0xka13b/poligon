/**
 * HDR frame: world (layer 0) > gun (layer 1) in its own slice of the depth range > AO/contact shadow > motion blur, near blur > bloom + light meter > camera mode.
 * Scene targets are linear; every camera mode does its own tone mapping and sRGB encoding.
 *   override = {scene, camera, exposure?, ao?}  a studio scene (gunsmith) through the clean path without auto exposure
 *   flash    0..1, set it to pop the exposure; decays by itself
 *   project(v3, out)  world point -> CSS pixels, lens distortion included (for HUD markers)
 */
import * as THREE from 'three';
import { Pass, ref, target } from './post-core.js';
import * as S from './post-shaders.js';
import { createAdaptive } from './post-adaptive.js';
import { clamp, damp, lerp, smooth, noise1 } from '../core/math.js';
const TIERS = {
  // outPx: canvas pixels at most; maxPx: scene pixels at most, the glass-and-sensor passes scale the scene up with a sharp filter
  low: { outPx: 2.3e6, maxPx: 1.4e6, msaa: 2, ao: null, blur: 0, mips: 4 },
  medium: { outPx: 3.7e6, maxPx: 2.4e6, msaa: 2, ao: [1, 4, 0], blur: 6, mips: 5 },
  high: { outPx: 5.6e6, maxPx: 3.7e6, msaa: 4, ao: [2, 4, 10], blur: 9, mips: 6 },
  ultra: { outPx: 8.3e6, maxPx: 6.2e6, msaa: 4, ao: [3, 6, 14], blur: 14, mips: 6 },
};
const SPLIT = 0.1; // depth 0..SPLIT belongs to the gun, SPLIT..1 to the world: one depth buffer, no clear in between, and one multisample resolve per frame instead of two
const WORLD_NEAR = 0.08; // the world pass can afford a farther near plane than the gun: four times the depth precision downrange
const { HalfFloatType: HF, FloatType: F32, UnsignedByteType: U8, RGBAFormat: RGBA, RedFormat: R, RGFormat: RG, NearestFilter: NEAR } = THREE;

export function createPipeline(ctx) {
  const r = ctx.renderer, set = ctx.settings.data; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
  let T = TIERS[set.quality] ?? TIERS.high, cssW = 1, cssH = 1, cw = 1, ch = 1, w = 1, h = 1, flip = 0, codecFlip = 0, frame = 0, reset = 2, codecReset = true, shotT = 9, shotK = 0, motion = 0, time = 0, scene = null, samples = 0;
  const zFull = target(F32, R, NEAR), zHalf = target(F32, R, NEAR), aoA = target(U8, RG, NEAR), aoB = target(U8, RG, NEAR), hdr = target(HF, RGBA), ldr = target(U8, RGBA), codec = [target(U8, RGBA), target(U8, RGBA)], ev = [target(F32, RG, NEAR), target(F32, RG, NEAR)];
  const down = [], up = []; for (let i = 0; i < 6; i++) { down.push(target(HF, RGBA)); up.push(target(HF, RGBA)); } for (const t of ev) t.setSize(1, 1);
  const dirt = target(U8, RGBA); dirt.setSize(1024, 576);
  const uEV = { value: ev[0].texture }, uBase = { value: 1 }, uRes = { value: new THREE.Vector2() }, uCanvas = { value: new THREE.Vector2() }, uTan = { value: new THREE.Vector2() }, uNF = { value: new THREE.Vector2() }, uTime = { value: 0 }, uFlash = { value: 0 }, uAspect = { value: 1 }, uPx = { value: 1 }, uDepth = { value: null }, uSplit = { value: SPLIT };
  const V2 = () => new THREE.Vector2(), P = {
    z: new Pass('post.z', S.LINEAR_Z, { tDepth: ref(uDepth), uSplit: ref(uSplit), uNF: V2() }),
    half: new Pass('post.half', S.HALF_Z, { tDepth: ref(uDepth), uSplit: ref(uSplit), tZ: zFull.texture, uNF: ref(uNF), uSolo: 0 }),
    ao: new Pass('post.ao', S.AO, { tHalf: zHalf.texture, uTan: ref(uTan), uR: new THREE.Vector2(0.55, 0.035), uPx: 1, uMaxPx: 64, uSun: new THREE.Vector3(), uContact: 1 }, { SLICES: 2, STEPS: 4, CONTACT: 10 }),
    aoBlur: new Pass('post.aoBlur', S.AO_BLUR, { tAO: null, tHalf: zHalf.texture, uDir: V2() }),
    resolve: new Pass('post.resolve', S.RESOLVE, { tColor: null, tZ: zFull.texture, tDepth: ref(uDepth), uSplit: ref(uSplit), tAO: aoA.texture, tHalf: zHalf.texture, uNF: ref(uNF), uTan: ref(uTan), uRes: ref(uRes), uReproj: new THREE.Matrix4(), uShutter: 0, uAO: 1, uShadow: 0, uDof: 0, uSolo: 0, uGunVel: V2() }),
    bloomIn: new Pass('post.bloomIn', S.BLOOM_IN, { tSrc: hdr.texture, tEV: ref(uEV), uTexel: V2(), uBase: ref(uBase), uThreshold: 2.2 }),
    down: new Pass('post.down', S.DOWN, { tSrc: null, uTexel: V2() }), up: new Pass('post.up', S.UP, { tSrc: null, tAdd: null, uTexel: V2(), uMix: 0.8 }),
    adapt: new Pass('post.adapt', S.ADAPT, { tLum: null, tPrev: null, uBase: ref(uBase), uKey: 0.18, uStrength: 0.7, uDt: 0, uReset: 1, uRange: V2(), uSpring: V2() }),
    clean: new Pass('post.clean', S.CLEAN, { tSrc: hdr.texture, tBloom: up[0].texture, tEV: ref(uEV), uRes: ref(uCanvas), uSrc: ref(uRes), uBase: ref(uBase), uAuto: 1, uTime: ref(uTime), uBloom: 0.1, uFlash: ref(uFlash), uGrain: 0.02, uVig: 0.25, uContrast: 1.2, uAspect: ref(uAspect) }),
    lens: new Pass('post.lens', S.LENS, { tSrc: hdr.texture, tBloom: up[0].texture, tEV: ref(uEV), tDirt: dirt.texture, tZ: zFull.texture, uK: V2(), uSkew: V2(), uRes: ref(uCanvas), uSrc: ref(uRes), uWob: new THREE.Vector4(0, 7, 0, 0), uSunUV: new THREE.Vector3(), uBase: ref(uBase), uTime: ref(uTime), uBloom: 0.16, uFlash: ref(uFlash), uAspect: ref(uAspect), uScale: 1, uLens: 1, uCA: 0.01, uBreath: 1 }),
    codec: new Pass('post.codec', S.CODEC, { tSrc: ldr.texture, tPrev: null, uRes: V2(), uMotion: 0, uTime: ref(uTime), uReset: 1 }),
    sensor: new Pass('post.sensor', S.SENSOR, { tSrc: ldr.texture, tCodec: null, tEV: ref(uEV), uRes: ref(uCanvas), uTime: ref(uTime), uMotion: 0, uPx: ref(uPx), uLens: 1, uNoise: 1, uBase: ref(uBase), uSharp: 0.8 }),
    nvg: new Pass('post.nvg', S.NVG, { tSrc: hdr.texture, tBloom: up[0].texture, tWide: up[2].texture, tEV: ref(uEV), uRes: ref(uCanvas), uBase: ref(uBase), uTime: ref(uTime), uFlash: ref(uFlash), uAspect: ref(uAspect), uPx: ref(uPx), uGreen: 0 }),
    dirt: new Pass('post.dirt', S.DIRT, { uAspect: 16 / 9 }),
  };
  const prevWorld = new THREE.Matrix4(), rel = new THREE.Matrix4(), proj = new THREE.Matrix4(), savedP = new THREE.Matrix4(), savedPI = new THREE.Matrix4(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), clear = new THREE.Color(), lens = { k1: 0, k2: 0, scale: 1 }, view = { yaw: 0, pitch: 0 };
  let baked = false, warmed = false, dyn = 1, range = null;
  // The sun's shadow maps are drawn inside renderer.render(): they need the whole depth range. After them only the world's own draws follow, so its resolve can be skipped:
  // the gun goes into the same multisampled buffer right after, and that resolve covers both.
  const gl = r.getContext(), sm = r.shadowMap, drawShadows = sm.render; sm.render = (a, b, c) => { if (!range) return drawShadows.call(sm, a, b, c); gl.depthRange(0, 1); drawShadows.call(sm, a, b, c); gl.depthRange(range[0], range[1]); if (range === WORLD) scene.samples = 0; };
  const WORLD = [SPLIT, 1], GUN = [0, SPLIT];

  function allocate() {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2), ratio = Math.min(dpr, Math.sqrt(T.outPx / Math.max(1, cssW * cssH)));
    r.setPixelRatio(ratio); r.setSize(cssW, cssH); r.getDrawingBufferSize(uCanvas.value); cw = uCanvas.value.x; ch = uCanvas.value.y;
    uAspect.value = cssW / cssH; uPx.value = ch / 1080; ldr.setSize(cw, ch); dyn = 1; adapt.reset(); allocateScene();
    const bh = 270, bw = Math.round(bh * cssW / cssH); for (const t of codec) t.setSize(bw, bh); P.codec.u.uRes.value.set(bw, bh);
    if (T.ao) P.ao.define({ SLICES: T.ao[0], STEPS: T.ao[1], CONTACT: T.ao[2] }); const d = P.resolve.material.defines; delete d.MBLUR; delete d.USE_AO; if (T.blur) d.MBLUR = T.blur; if (T.ao) d.USE_AO = 1; P.resolve.material.needsUpdate = true;
    reset = 2; codecReset = true;
  }
  /** everything whose size follows the scene resolution; the exposure and the encoder state survive a change */
  function allocateScene() {
    const k = Math.min(1, Math.sqrt(T.maxPx / (cw * ch))) * dyn; w = Math.max(16, Math.round(cw * k)); h = Math.max(16, Math.round(ch * k)); uRes.value.set(w, h);
    scene?.depthTexture?.dispose(); scene?.dispose(); samples = Math.min(T.msaa, r.capabilities.maxSamples);
    scene = target(HF, RGBA, THREE.LinearFilter, { depthBuffer: true, samples }); scene.depthTexture = new THREE.DepthTexture(w, h, F32); scene.depthTexture.minFilter = scene.depthTexture.magFilter = NEAR; scene.setSize(w, h);
    uDepth.value = scene.depthTexture; P.resolve.u.tColor.value = scene.texture;
    zFull.setSize(w, h); hdr.setSize(w, h); const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2); for (const t of [zHalf, aoA, aoB]) t.setSize(hw, hh);
    let a = hw, b = hh; for (let i = 0; i < 6; i++) { down[i].setSize(a, b); up[i].setSize(a, b); a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); }
  }
  const adapt = createAdaptive(r, (k) => { dyn = k; allocateScene(); }), adaptive = !ctx.test || ctx.query?.has('drs');
  ctx.bus.on('settings:change', ({ key }) => { if (key === 'quality') { T = TIERS[set.quality] ?? TIERS.high; allocate(); } if (key === 'cameraMode' || key === 'time') { reset = 2; codecReset = true; } });
  ctx.bus.on('weapon:fire', ({ stats }) => { shotT = 0; shotK = clamp((stats?.recoil?.pitch ?? 1) / 2, 0.35, 1.6); });

  /** replace near/far and widen the frustum by `over`, without touching the camera's own parameters */
  function project(cam, near, far, over) { const e = cam.projectionMatrix.elements; e[0] = savedP.elements[0] / over; e[5] = savedP.elements[5] / over; e[8] = savedP.elements[8] / over; e[9] = savedP.elements[9] / over; e[10] = -(far + near) / (far - near); e[14] = -2 * far * near / (far - near); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }

  function bloomAndMeter(dt, auto, nvg) {
    const n = T.mips, B = P.bloomIn.u; B.uTexel.value.set(0.5 / w, 0.5 / h); B.uThreshold.value = nvg ? 1.1 : 2.2; P.bloomIn.render(r, down[0]);
    for (let i = 1; i < n; i++) { P.down.u.tSrc.value = down[i - 1].texture; P.down.u.uTexel.value.set(1 / down[i - 1].width, 1 / down[i - 1].height); P.down.render(r, down[i]); }
    let src = down[n - 1]; for (let i = n - 2; i >= 0; i--) { P.up.u.tSrc.value = src.texture; P.up.u.tAdd.value = down[i].texture; P.up.u.uTexel.value.set(1 / src.width, 1 / src.height); P.up.u.uMix.value = 0.72; P.up.render(r, up[i]); src = up[i]; }
    if (!auto) return;
    const A = P.adapt.u, body = set.cameraMode === 'bodycam', night = ctx.env?.isNight; A.tLum.value = down[n - 1].texture; A.tPrev.value = ev[flip].texture; A.uDt.value = Math.min(dt, 0.05); A.uReset.value = reset > 0 ? 1 : 0;
    A.uKey.value = nvg ? 0.3 : night ? 0.07 : body ? 0.18 : 0.19; A.uStrength.value = nvg ? 0.95 : body ? 0.75 : 0.6; A.uRange.value.set(-4, nvg ? 9 : night ? 2.2 : 2.5); if (nvg) A.uSpring.value.set(60, 14); else if (body) A.uSpring.value.set(13, 3.7); else A.uSpring.value.set(6, 4.9);
    flip ^= 1; P.adapt.render(r, ev[flip]); uEV.value = ev[flip].texture; if (reset > 0) reset--;
  }

  const pipe = {
    override: null, exposure: 1, flash: 0, lens, passes: P, get adaptive() { return { ...adapt.info, size: [w, h, cw, ch] }; },
    /** 0..1 multipliers, for photo mode and tests */
    tune: { ao: 1, contact: 1, blur: 1, dof: 1, bloom: 1, noise: 1 },
    setSize(a, b) { cssW = Math.max(1, a); cssH = Math.max(1, b); allocate(); },
    /** call after cuts the pipeline cannot see */
    reset() { reset = 2; codecReset = true; },
    project(v, out) {
      const c = ctx.camera; va.copy(v).applyMatrix4(c.matrixWorldInverse); out.z = -va.z; const e = c.projectionMatrix.elements, asp = uAspect.value, nr = Math.sqrt(asp * asp + 1), z = Math.max(1e-4, -va.z); let x = va.x / z * e[0], y = va.y / z * e[5];
      const q = Math.hypot(x * asp, y) / nr; let p = q; if (lens.k1) for (let i = 0; i < 5; i++) { const p2 = p * p; p -= (p * (1 + p2 * (lens.k1 + p2 * lens.k2)) - q) / (1 + p2 * (3 * lens.k1 + 5 * p2 * lens.k2)); } const s = q > 1e-6 ? p / q : 1;
      out.x = (x * s * 0.5 + 0.5) * cssW; out.y = (0.5 - y * s * 0.5) * cssH; return out;
    },
    /** Draw everything once, wherever it stands and whatever hides it: programs get compiled and buffers uploaded now and not at first sight. Runs in the first frame. */
    prewarm() {
      const t0 = performance.now(), sc = ctx.scene, c = ctx.camera.clone(false), culled = [], t = target(HF, RGBA, THREE.LinearFilter, { depthBuffer: true, samples }); t.depthTexture = new THREE.DepthTexture(32, 32, F32); t.setSize(32, 32); c.layers.enableAll(); c.matrixWorldAutoUpdate = false; c.matrixWorld.copy(ctx.camera.matrixWorld); c.matrixWorldInverse.copy(ctx.camera.matrixWorldInverse);
      sc.traverse((o) => { if (o.frustumCulled && (o.isMesh || o.isPoints || o.isLine || o.isSprite)) { o.frustumCulled = false; culled.push(o); } });
      const unseen = [], show = (o) => { if (o.isMesh && !o.visible && o.geometry.attributes.position) { o.visible = true; unseen.push(o); } }; sc.children.forEach(show); ctx.viewmodel?.group.traverse(show); // light and laser beams, lamp glows
      try { ctx.env?.shadows?.refresh(); ctx.env?.update(0); r.autoClear = true; r.setRenderTarget(t); r.compile(sc, c); r.render(sc, c); for (const p of [P.clean, P.nvg]) p.render(r, null); } catch (e) { console.error('[prewarm]', e); }
      finally { for (const o of culled) o.frustumCulled = true; for (const o of unseen) o.visible = false; t.depthTexture.dispose(); t.dispose(); ctx.env?.shadows?.refresh(); ctx.env?.update(0); } this.warmMs = Math.round(performance.now() - t0);
    },
    render(dt) {
      if (!scene) this.setSize(innerWidth, innerHeight); frame++; time += dt; uTime.value = frame % 1021;
      const s = { rt: r.getRenderTarget(), ac: r.autoClear, tm: r.toneMapping, sa: r.shadowMap.autoUpdate, sc: r.getScissorTest(), a: r.getClearAlpha() }; r.getClearColor(clear); r.setScissorTest(false); r.toneMapping = THREE.NoToneMapping;
      if (!baked) { r.autoClear = false; P.dirt.render(r, dirt); baked = true; }
      if (!warmed && !this.override) { warmed = true; this.prewarm(); }
      this.flash = Math.max(0, Math.min(1, this.flash)); uFlash.value = this.flash;
      const live = adaptive && !this.override && ctx.state === 'play' && !ctx.manual && !document.hidden; if (live) adapt.begin(); else adapt.pause();
      try { if (this.override) this.studio(dt, this.override); else this.game(dt); } finally { r.autoClear = s.ac; r.toneMapping = s.tm; r.shadowMap.autoUpdate = s.sa; r.setClearColor(clear, s.a); r.setRenderTarget(s.rt); r.setScissorTest(s.sc); if (live) adapt.end(performance.now()); }
      this.flash *= Math.exp(-dt * 26); if (this.flash < 0.004) this.flash = 0;
    },
    studio(dt, o) {
      const c = o.camera, e = c.projectionMatrix.elements; r.autoClear = true; r.setRenderTarget(scene); r.render(o.scene, c); r.autoClear = false;
      uNF.value.set(c.near, c.far); uTan.value.set(1 / e[0], 1 / e[5]); uBase.value = (o.exposure ?? 1) * this.exposure; P.half.u.uSolo.value = P.resolve.u.uSolo.value = uSplit.value = 1; const R = P.resolve.u;
      if (T.ao) this.occlusion(0, o.ao ?? 1); R.uShadow.value = 0; R.uShutter.value = 0; R.uDof.value = 0; R.uGunVel.value.set(0, 0); P.resolve.render(r, hdr); reset = Math.max(reset, 1); codecReset = true;
      // the studio has fixed exposure: feed bloom a neutral EV
      const keep = uEV.value; uEV.value = zero(); bloomAndMeter(dt, false); const C = P.clean.u; C.uAuto.value = 0; C.uBloom.value = 0.09 * this.tune.bloom; C.uGrain.value = 0.008; C.uVig.value = 0.16; C.uContrast.value = 1.08; const f = uFlash.value; uFlash.value = 0; P.clean.render(r, null); uFlash.value = f; uEV.value = keep;
    },
    occlusion(contact, amount) {
      P.half.render(r, zHalf); const A = P.ao.u; A.uPx.value = zHalf.height * 0.5 / uTan.value.y; A.uMaxPx.value = zHalf.height * 0.09; A.uContact.value = contact; P.ao.render(r, aoA);
      P.aoBlur.u.tAO.value = aoA.texture; P.aoBlur.u.uDir.value.set(1, 0); P.aoBlur.render(r, aoB); P.aoBlur.u.tAO.value = aoB.texture; P.aoBlur.u.uDir.value.set(0, 1); P.aoBlur.render(r, aoA); P.resolve.u.uAO.value = amount;
    },
    game(dt) {
      const c = ctx.camera, sc = ctx.scene, H = ctx.handling, env = ctx.env, ads = smooth(H?.ads ?? 0), mode = set.cameraMode, body = mode === 'bodycam', nvg = mode === 'nvg', L = body ? clamp(set.lens) : 0, tune = this.tune, mask = c.layers.mask, bg = sc.background, mwau = sc.matrixWorldAutoUpdate;
      lens.k1 = 0.21 * L * (1 - 0.6 * ads); lens.k2 = -0.035 * L * (1 - 0.6 * ads); lens.scale = 1 + lens.k1 + lens.k2 + 0.012 * L; if (!body) lens.k1 = lens.k2 = 0, lens.scale = 1;
      savedP.copy(c.projectionMatrix); savedPI.copy(c.projectionMatrixInverse); const wn = Math.max(c.near, WORLD_NEAR);
      try {
        // --- world
        project(c, wn, c.far, lens.scale); c.layers.set(0); r.autoClear = true; r.setRenderTarget(scene); range = WORLD; r.render(sc, c); scene.samples = samples;
        const e = c.projectionMatrix.elements; uTan.value.set(1 / e[0], 1 / e[5]); proj.copy(c.projectionMatrix); r.autoClear = false; P.z.u.uNF.value.set(wn, c.far);
        // --- gun: same buffers, nearer slice of the depth range, shadow maps of the world pass
        project(c, c.near, c.far, lens.scale); r.setRenderTarget(scene); range = GUN; r.shadowMap.autoUpdate = false; sc.background = null; sc.matrixWorldAutoUpdate = false; c.layers.set(1); r.render(sc, c); uNF.value.set(c.near, c.far);
      } finally { range = null; gl.depthRange(0, 1); scene.samples = samples; sc.background = bg; sc.matrixWorldAutoUpdate = mwau; c.layers.mask = mask; c.projectionMatrix.copy(savedP); c.projectionMatrixInverse.copy(savedPI); }

      uSplit.value = SPLIT; P.z.render(r, zFull); // distance to the world, 'far' behind the gun; effects of the gun layer read last frame's

      // --- camera motion since the last frame
      c.matrixWorld.decompose(va, qa, vb); prevWorld.decompose(savedV, qb, vb); const jump = va.distanceTo(savedV), turn = qa.angleTo(qb), cut = jump > 3 || turn > 0.9 || frame < 3;
      rel.copy(prevWorld).invert().multiply(c.matrixWorld); prevWorld.copy(c.matrixWorld); if (cut) rel.identity(); if (jump > 3) { reset = Math.max(reset, 2); codecReset = true; }
      const R = P.resolve.u; R.uReproj.value.multiplyMatrices(proj, rel); const idt = dt > 1e-4 ? 1 / dt : 0, el = rel.elements; const yaw = clamp(-el[8] * idt, -12, 12), pitch = clamp(el[9] * idt, -12, 12); view.yaw = damp(view.yaw, yaw, 40, dt); view.pitch = damp(view.pitch, pitch, 40, dt);
      R.uShutter.value = cut || !idt ? 0 : Math.min(1.2, (nvg ? 0.012 : body ? 0.0105 : 0.006) * idt) * (1 - 0.35 * ads) * tune.blur; motion = damp(motion, smooth((Math.hypot(yaw, pitch) - 1.6) / 4), cut ? 0 : 14, dt);
      const V = ctx.viewmodel?.group; if (V) { va.setFromMatrixPosition(V.matrixWorld).applyMatrix4(c.matrixWorldInverse); if (!cut && idt && gunPrev.z < 0) R.uGunVel.value.set((va.x - gunPrev.x) / Math.max(0.12, -va.z) / uTan.value.x, (va.y - gunPrev.y) / Math.max(0.12, -va.z) / uTan.value.y).multiplyScalar(0.5 * Math.min(1, 0.007 * idt) * tune.blur).clampLength(0, 0.012); else R.uGunVel.value.set(0, 0); gunPrev.copy(va); }
      const kind = ctx.viewmodel?.model?.optic?.kind; R.uDof.value = kind === 'scope' ? 0 : ads > 0.05 ? 3.2 * ads * tune.dof : 0;

      // --- occlusion
      P.half.u.uSolo.value = R.uSolo.value = 0; const sun = env?.sun, si = sun ? sun.intensity * (sun.visible === false ? 0 : 1) : 0, hard = clamp(si / 3) * (env?.preset === 'overcast' ? 0.55 : 1) * (env?.isNight ? 0.4 : 1);
      if (T.ao) { if (env?.sunDir) P.ao.u.uSun.value.copy(env.sunDir).transformDirection(c.matrixWorldInverse); this.occlusion(hard * tune.contact, 1 * tune.ao); R.uShadow.value = 0.5 * hard * tune.contact; }
      P.resolve.render(r, hdr);

      // --- exposure, bloom, camera
      uBase.value = Math.max(1e-3, (env?.exposure ?? 1) * this.exposure); bloomAndMeter(dt, true, nvg); shotT += dt;
      if (nvg) { P.nvg.u.uGreen.value = set.nvgTube === 'green' ? 1 : 0; P.nvg.u.tWide.value = up[Math.min(2, T.mips - 2)].texture; P.nvg.render(r, null); return; }
      if (!body) { const C = P.clean.u; C.uAuto.value = 1; C.uBloom.value = 0.10 * tune.bloom; C.uGrain.value = 0.022 * tune.noise; C.uVig.value = 0.28; C.uContrast.value = 1.2; P.clean.render(r, null); return; }
      const Q = P.lens.u, read = 0.011 * (1 - 0.5 * ads); Q.uK.value.set(lens.k1, lens.k2); Q.uScale.value = lens.scale; Q.uLens.value = L; Q.uCA.value = 0.009 * L * (1 - 0.35 * ads); Q.uBloom.value = lerp(0.10, 0.17, L) * tune.bloom;
      Q.uSkew.value.set(clamp(view.yaw * read / uTan.value.x, -0.035, 0.035), clamp(-view.pitch * read / uTan.value.y, -0.03, 0.03)).multiplyScalar(L); Q.uWob.value.set(0.0062 * L * shotK * (1 - 0.45 * ads) * Math.exp(-shotT * 15) * smooth(shotT / 0.012), 6.5, shotT * 105, 0);
      Q.uBreath.value = 1 + L * (0.022 * noise1(time * 0.9, 3) + 0.010 * noise1(time * 7, 5) + 0.004 * noise1(time * 41, 9));
      Q.uSunUV.value.set(0, 0, 0); if (env?.sunDir) { va.copy(env.sunDir).transformDirection(c.matrixWorldInverse); if (va.z < -0.05) { const x = va.x / -va.z / uTan.value.x * 0.5 + 0.5, y = va.y / -va.z / uTan.value.y * 0.5 + 0.5; if (x > -0.25 && x < 1.25 && y > -0.25 && y < 1.35) Q.uSunUV.value.set(x, y, hard * (env.preset === 'overcast' ? 0.3 : 1) * (env.isNight ? 0.1 : 1)); } }
      P.lens.render(r, ldr);
      const m = motion * L * (1 - 0.5 * ads), K = P.codec.u; K.tPrev.value = codec[codecFlip].texture; K.uMotion.value = m; K.uReset.value = codecReset ? 1 : 0; codecReset = false; codecFlip ^= 1; P.codec.render(r, codec[codecFlip]);
      const N = P.sensor.u; N.tCodec.value = codec[codecFlip].texture; N.uMotion.value = m; N.uLens.value = L; N.uNoise.value = lerp(0.35, 1, L) * tune.noise; N.uSharp.value = 0.25 + 0.65 * L; P.sensor.render(r, null);
    },
    /** GPU milliseconds of the chain without scene rendering, by forced readback. Test helper, slow. */
    measure(n = 30) {
      const gl = r.getContext(), px = new Uint8Array(4), sync = () => { r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, real = r.render, time_ = (fn) => { fn(); sync(); const t = performance.now(); for (let i = 0; i < n; i++) fn(); sync(); return +((performance.now() - t) / n).toFixed(2); };
      const all = time_(() => pipe.render(1 / 60)); r.render = function (s, c) { if (!s.isScene) real.call(r, s, c); }; const post = time_(() => pipe.render(1 / 60)); r.render = real; return { size: [w, h, cw, ch], frame: all, post };
    },
  };
  const savedV = new THREE.Vector3(), gunPrev = new THREE.Vector3(0, 0, 1); let zeroTex = null;
  const zero = () => zeroTex ??= Object.assign(new THREE.DataTexture(new Float32Array(4), 1, 1, RGBA, F32), { needsUpdate: true });
  return pipe;
}
