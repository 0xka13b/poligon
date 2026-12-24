/**
 * Every sound that is not the gun: feet, kit, brass, bullets arriving, breakables, target machinery, the air, the body, the interface. All synthesised.
 * Recipes: foley-bank.js (rendered in foley-worker.js), playback and limits: foley-voices.js, wind and distance: foley-ambience.js.
 * ctx.foley: update(dt) · ui(name, {gain, delay, rate}) name = hover|click|equip|back|drillStart|beep|success|fail · door(kind, pos) kind = creak|shut|kick · play(name, opts) any sample of the bank
 */
import * as THREE from 'three';
import { createVoices } from './foley-voices.js';
import { createAmbience } from './foley-ambience.js';
import { PLATES } from './foley-plates.js';
import { clamp, lerp } from '../core/math.js';

const rnd = (a, b) => a + Math.random() * (b - a), chance = (p) => Math.random() < p;
const FEET = { dirt: 'dirt', gravel: 'gravel', grass: 'grass', mud: 'mud', water: 'mud', concrete: 'concrete', wood: 'wood', metal: 'metal', steel: 'metal', tile: 'tile', glass: 'tile', sand: 'dirt', sandbag: 'dirt', fabric: 'dirt', rubber: 'dirt' };
const FEET_GAIN = { dirt: 0.85, gravel: 1.15, grass: 0.8, mud: 1, concrete: 0.95, wood: 1.35, metal: 1.1, tile: 0.95 };
// surface: [sample, gain, reference distance, reverb]
const HIT = { dirt: ['dirt', 0.62, 4, 0.05], grass: ['dirt', 0.55, 4, 0.05], sand: ['sandbag', 0.55, 4, 0.03], gravel: ['gravel', 0.6, 4, 0.06], mud: ['mud', 0.55, 4, 0.03], concrete: ['concrete', 0.72, 5, 0.14], wood: ['wood', 0.66, 4.5, 0.1], metal: ['metal', 0.7, 6, 0.14], steel: ['thick', 0.7, 6, 0.14], sandbag: ['sandbag', 0.6, 4, 0.03], plastic: ['plastic', 0.72, 6, 0.06], rubber: ['rubber', 0.62, 4, 0.03], fabric: ['fabric', 0.32, 3, 0.02], paper: ['paper', 0.07, 2.5, 0], flesh: ['flesh', 0.7, 4, 0.03], water: ['water', 0.6, 4, 0.05], glass: ['glass', 0.5, 4, 0.06] };
const HARD = new Set(['concrete', 'metal', 'steel', 'tile', 'glass']);
const SIZES = Object.keys(PLATES).map(Number).sort((a, b) => a - b), nearest = (s) => SIZES.reduce((a, b) => (Math.abs(Math.log(b / s)) < Math.abs(Math.log(a / s)) ? b : a));
const UI = { hover: 0.07, click: 0.16, back: 0.14, equip: 0.24, drillStart: 0.3, beep: 0.55, success: 0.3, fail: 0.24 };

export function createFoley(ctx, engine) {
  const { bus } = ctx, V = createVoices(ctx, engine), A = (ctx.map?.createAmbience ?? createAmbience)(ctx, engine, V), to = new THREE.Vector3(), q0 = new THREE.Quaternion(); let eq = null, ground = 'concrete', first = true;
  const play = V.play, at = (p) => p.clone();

  engine.onReady((ac) => {
    // everything here is heard through the same chest camera as the gun
    const f = (type, freq, q) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = freq; n.Q.value = q; return n; }; eq = { hp: f('highpass', 60, 0.6), pk: f('peaking', 2700, 0.8), lp: f('lowpass', 7000, 0.5) }; const sum = ac.createGain(); sum.connect(eq.hp).connect(eq.pk).connect(eq.lp).connect(engine.dry); V.out = sum; V.start(ac); lens(); A.start(ac);
  });
  const lens = () => { if (!eq) return; const cam = ctx.settings.data.cameraMode !== 'clean'; eq.hp.frequency.value = cam ? 60 : 25; eq.pk.gain.value = cam ? 2.5 : 0; eq.lp.frequency.value = V.cut(cam ? 11000 : 19000); }, bodycam = () => ctx.settings.data.cameraMode !== 'clean';
  bus.on('settings:change', ({ key }) => key === 'cameraMode' && lens()); bus.on('slowmo', () => V.retune());

  // ------------------------------------------------------------------ feet and kit
  // the foot is under the camera: a panner 1.7 m below would only smear it, so feet stay head-locked with a slight left/right
  const surfaceAt = (p) => FEET[ctx.world?.surfaceAt?.(p.x, p.z)] ?? 'dirt';
  bus.on('player:step', ({ surface, sprint, foot = 1, speed = 2, stance = 'stand', vault }) => {
    const s = (ground = FEET[surface] ?? 'dirt');
    if (vault) { play('handbump', { gain: 0.16, cat: 'gear' }); play(`step.${s}`, { gain: 0.07, rate: 1.2, cat: 'step' }); play('gear.run', { gain: 0.1 }); return; }
    if (stance === 'prone') { play('crawl', { gain: 0.075, cat: 'step', pan: foot * 0.2 }); return; }
    const run = sprint || speed > 4.2, k = (stance === 'crouch' ? 0.55 : 1) * lerp(0.62, 1.12, clamp((speed - 1) / 2.6)), g = (run ? 0.17 : 0.115 * k) * FEET_GAIN[s] * rnd(0.85, 1.12);
    play(`${run ? 'run' : 'step'}.${s}`, { gain: g, rate: run ? 1 : lerp(0.96, 1.08, clamp((speed - 1) / 2.5)), vary: 0.05, cat: 'step', pan: foot * 0.13, send: 0.05 + 0.2 * A.enclosed });
    if (run) play('gear.run', { gain: 0.07 * rnd(0.7, 1.25), pan: -foot * 0.1 }); else if (speed > 1.2) play('gear.walk', { gain: 0.024 * k * rnd(0.6, 1.3), pan: -foot * 0.1 });
  });
  bus.on('player:land', ({ speed = 2 }) => {
    const p = ctx.player?.position; if (!p) return; const s = p.y - (ctx.world?.groundHeight?.(p.x, p.z) ?? 0) > 0.12 ? ground : surfaceAt(p), k = clamp((speed - 0.8) / 5); if (speed < 1.2) return;
    play(`land.${s}`, { gain: 0.08 + 0.2 * k, cat: 'step', send: 0.1 + 0.2 * A.enclosed }); play('gear.land', { gain: 0.05 + 0.13 * k }); if (k > 0.5) play('breath.release', { gain: 0.09 * k, rate: 1.5, cat: 'body' });
  });
  bus.on('player:stance', ({ stance }) => (stance === 'prone' ? play('stance.prone', { gain: 0.13, cat: 'gear' }) : play('stance.crouch', { gain: 0.075, rate: stance === 'crouch' ? 1 : 1.08 })));

  // ------------------------------------------------------------------ brass on the ground
  bus.on('casing:land', ({ pos, surface, caliber, speed = 1, n = 1, link }) => {
    const g = clamp(speed / 3.2, 0.07, 1) ** 0.8, o = { pos: at(pos), cat: 'case', ref: 1.1, rolloff: 1.1, send: 0.04 + 0.14 * A.enclosed }; if (V.crowd('case', 5, 0.02)) return;
    if (link) { play('link', { ...o, gain: 0.14 * g * (HARD.has(surface) ? 1 : 0.4) }); return; }
    const c = `case.${(caliber ?? '556').replace('*', '')}`; if (HARD.has(surface)) play(speed < 0.7 && n > 1 && chance(0.6) ? `${c}.roll` : `${c}.hard`, { ...o, gain: 0.4 * g });
    else if (surface === 'wood') { play(`${c}.hard`, { ...o, gain: 0.1 * g, lowpass: 7000 }); play('step.wood', { ...o, gain: 0.03 * g, rate: 2.6 }); }
    else { play(`${c}.soft`, { ...o, gain: 0.15 * g }); if (surface === 'gravel') play(`${c}.hard`, { ...o, gain: 0.05 * g, lowpass: 6500 }); }
  });

  // ------------------------------------------------------------------ bullets arriving
  bus.on('bullet:impact', (h) => {
    if (h.exit) return; const d = h.point.distanceTo(ctx.camera.position), e = h.energy ?? 1500, k = clamp((e / 1500) ** 0.3, 0.3, 1.2), t = h.target, plate = t && (t.kind === 'steel' || t.kind === 'plate'), surf = HIT[h.surface] ? h.surface : 'concrete';
    if (V.crowd(plate ? `p${t.id}` : surf, 3)) return;
    if (plate) {
      const size = t.size ?? 0.3, s = nearest(size), hangs = /^(gong|ipsc|spinner)/.test(t.id ?? ''), o = { pos: at(h.point), travel: true, cat: 'steel', rate: clamp((s / size) ** 2, 0.7, 1.4), vary: 0.012, ref: 11, rolloff: 0.6, send: 0.22, haze: 0.45 }, reach = lerp(0.72, 1, clamp((d - 12) / 30)) * (1 + 1.3 * clamp((d - 60) / 60) + 2.9 * clamp((d - 120) / 680)); // far gongs are the whole point of the long lanes: keep them audible
      if (hangs) play(`gong.${s}`, { ...o, gain: 1.6 * k * reach }); else { play(`clank.${s}`, { ...o, gain: 1 * k * reach }); play(`gong.${s}`, { ...o, gain: 0.45 * k * reach }); }
    } else {
      let [name, g, ref, send] = HIT[surf]; if ((surf === 'metal' || surf === 'steel') && h.thickness !== undefined) name = h.thickness < 0.0055 ? 'metal' : 'thick'; if (t?.kind === 'breakable' && surf === 'glass') g *= 0.5; if (surf === 'dirt' && ctx.world?.surfaceAt?.(h.point.x, h.point.z) === 'mud') name = 'mud';
      play(`hit.${name}`, { pos: at(h.point), travel: true, gain: 1.2 * g * k * (h.through && surf !== 'glass' ? 0.8 : 1), ref, rolloff: 0.8, send, vary: 0.09, cat: 'impact' });
    }
    if (h.ricochet && h.out && e > 40 && chance(0.72) && !V.crowd('rico', 1, 0.08)) play('ricochet', { pos: at(h.point), to: to.copy(h.out).multiplyScalar(clamp((h.outVelocity ?? 200) * 0.3, 20, 110)).add(h.point), dur: 1.1, travel: true, gain: 0.5 * clamp((h.outVelocity ?? 200) / 450, 0.35, 1), rate: rnd(0.8, 1.25), ref: 7, rolloff: 0.6, send: 0.2, cat: 'air' });
  });
  bus.on('bullet:flyby', ({ pos, velocity = 400 }) => { const o = { pos: at(pos), cat: 'air', ref: 1.6 }; if (velocity > 343) { play('snap', { ...o, gain: 0.7, send: 0.2 }); play('whizz', { ...o, gain: 0.25, rate: 1.25 }); } else play('whizz', { ...o, gain: 0.6, rate: lerp(0.7, 1.15, velocity / 343), send: 0.06 }); });

  // ------------------------------------------------------------------ things that break
  const BREAK = { bottle: ['shatter.bottle', 0.85], can: ['can', 0.62], melon: ['melon', 0.8], clay: ['clay', 0.75], jug: ['jug', 0.7] };
  bus.on('breakable:break', ({ kind, pos, soft }) => { const o = { pos: at(pos), travel: true, ref: 4.5, rolloff: 0.85, cat: 'debris', vary: 0.08, send: 0.07 }; if (soft !== undefined) { play('can.drop', { ...o, gain: 0.1 + 0.4 * soft }); return; } const b = BREAK[kind]; if (b) play(b[0], { ...o, gain: b[1] }); }); // the barrel speaks through 'explosion'
  bus.on('breakable:shard', ({ pos, speed = 2 }) => play('shard', { pos: at(pos), travel: true, gain: 0.3 * clamp(speed / 5, 0.15, 1), ref: 2.5, cat: 'debris', vary: 0.2 }));
  bus.on('explosion', ({ pos, power = 3 }) => {
    const p = at(pos), d = p.distanceTo(ctx.camera.position), k = clamp(power / 3.5, 0.7, 1.15); play('explosion', { pos: p, travel: true, gain: 1.7 * k, ref: 13, rolloff: 0.7, rate: rnd(0.92, 1.04) / k ** 0.5, send: 0.55, cat: 'boom' });
    A.after(0.75 + d / 343, () => play('artillery', { gain: 0.3 * k, rate: 1.5, lowpass: 420, cat: 'boom', bus: V.out })); A.after(1.9 + d / 343, () => A.far('artillery', 0.5, { gain: 0.25 * k, rate: 1.15 })); // the valley hands it back, then the far ridge
  });
  bus.on('target:thud', ({ pos }) => play('steel.fall', { pos: at(pos), travel: true, gain: 0.8, ref: 4.5, rolloff: 0.85, cat: 'mech', send: 0.05 }));
  bus.on('target:servo', ({ up, pos }) => play(up ? 'servo.up' : 'servo.down', { pos: at(pos), travel: true, gain: up ? 0.34 : 0.45, ref: 6, rolloff: 0.85, cat: 'mech', vary: 0.07 }));
  const DOOR = { creak: [['door.latch', 0.2, 1], ['door.creak', 0.14, 1]], shut: [['door.latch', 0.3, 0.9], ['step.wood', 0.4, 0.6]], kick: [['hit.wood', 0.6, 0.6], ['land.wood', 0.8, 0.7], ['door.latch', 0.5, 0.8]] };
  let own = -1; // frame in which someone asked for the full set
  const door = (kind, pos) => { own = ctx.time; for (const [s, gain, rate] of DOOR[kind] ?? []) play(s, { pos: at(pos), gain, rate, ref: 1.8, cat: 'mech', send: 0.15 }); };
  bus.on('killhouse:door', ({ pos }) => own !== ctx.time && play('door.latch', { pos: at(pos), gain: 0.2, ref: 1.8, cat: 'mech', send: 0.12 })); // the house plays its own leaf; the latch is ours

  // ------------------------------------------------------------------ the body behind the camera
  let phase = 0, inhale = true, heart = 0, held = false, turn = 0, rest = 0, ads = 0, vy = 0, hiss = null, vessels = null;
  function body(dt, rdt) {
    const p = ctx.player; if (!p) return; const strain = clamp(p.strain ?? 1 - (p.stamina ?? 1)), hold = !!p.holdingBreath;
    if (hold !== held) { held = hold; if (hold) { play('breath.gasp', { gain: 0.085 + 0.08 * strain, cat: 'body' }); heart = 0.35; } else { play('breath.release', { gain: 0.08 + 0.13 * (1 - (p.breath ?? 1)), cat: 'body' }); phase = 0.1; inhale = true; } }
    if (!hold && (phase += dt / lerp(2.1, 0.52, clamp(strain * 1.15))) > 1) { phase = 0; if (strain > 0.1) play(inhale ? 'breath.in' : 'breath.out', { gain: (inhale ? 0.1 : 0.15) * clamp((strain - 0.06) * 1.25) ** 0.8, rate: lerp(0.9, 1.22, strain), cat: 'body', vary: 0.06 }); inhale = !inhale; }
    if (hold && (ctx.handling?.ads ?? 1) > 0.4) { if ((heart -= dt) < 0) { const low = 1 - (p.breath ?? 1); heart = 60 / lerp(66, 98, Math.max(low, strain)); play('heart', { gain: 0.03 + 0.07 * low, cat: 'body', vary: 0.02 }); } }
    // the camera swings on its strap when the shooter snaps round
    const c = ctx.camera.quaternion, w = first || rdt <= 0 ? 0 : 2 * Math.acos(Math.min(1, Math.abs(q0.dot(c)))) / rdt; q0.copy(c); first = false; rest -= rdt; turn = Math.max(0, turn + (w > 1.4 ? w * rdt : -rdt * 1.5));
    if (w < 60 && turn > 0.75 && rest < 0) { const k = clamp((w - 1.2) / 9); play(chance(0.5) ? 'cloth' : 'gear.walk', { gain: 0.022 + 0.07 * k, rate: 0.95 + 0.25 * k }); if (bodycam() && k > 0.32) play('handbump', { gain: 0.03 + 0.12 * k }); turn = 0; rest = lerp(0.34, 0.16, k); }
    const a = ctx.handling?.ads ?? 0; if (ads < 0.04 && a >= 0.04) play('cloth', { gain: 0.04, rate: 1.2 }); else if (ads > 0.96 && a <= 0.96) play('cloth', { gain: 0.03, rate: 1.05 }); ads = a;
    const v = p.velocity?.y ?? 0; if (vy < 0.8 && v > 2 && !p.vaulting) { play('gear.run', { gain: 0.09 }); play('breath.gasp', { gain: 0.05, rate: 1.2, cat: 'body' }); } vy = v; // jump
  }
  /** gas jet from a holed bottle until it goes up */
  function gas() {
    if (!ctx.targets?.byKind || !engine.ac) return; vessels ??= ctx.targets.byKind('breakable').filter((b) => b.breakable === 'barrel'); if (!vessels.length) { vessels = null; return; } let b = null; for (const o of vessels) if (o.jet && o.fuse > 0) b = o;
    if (b) { hiss ??= V.loop('hiss', { pos: at(b.position), ref: 3, rolloff: 0.9, bus: 'out', send: 0.05 }); hiss.at(b.position); hiss.set(b.jet.lit ? 0.75 : 0.45, b.jet.lit ? 0.72 : 1.1); } else if (hiss?.want) hiss.set(0);
  }

  const F = {
    voices: V, ambience: A, play, door,
    /** interface sounds: not slowed down, not spatial, work in menus */
    ui(name, { gain = 1, rate = 1, delay = 0 } = {}) { if (name === 'hover' && V.crowd('hover', 0, 0.045)) return null; return play(`ui.${name}`, { gain: (UI[name] ?? 0.2) * gain, rate, delay, vary: name === 'hover' || name === 'click' ? 0.05 : 0, cat: 'ui', bus: engine.dry, real: true }); },
    update(dt) { if (!engine.ac) return; const rdt = ctx.realDt ?? dt; V.pump(); A.update(rdt); if (dt > 0) { body(dt, rdt); gas(); } else { first = true; if (hiss?.want) hiss.set(0); } },
  };
  return F;
}
