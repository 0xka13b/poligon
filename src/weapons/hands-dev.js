/** Bench helpers for viewer.html --eval: `const D = await import('/src/weapons/hands-dev.js'); D.sheet(V, [...])`. Not used by the game. */
import * as THREE from 'three';
import { BONE, pose, POSE_N } from './hands-rig.js';
/** jobs: {hold:'hip'|'ads', clip, t, on, eye:[x,y,z] (camera, relative to the player's eye; omit = first person), look:[x,y,z] (gun space), fov, flat:'back'|'palm'|'side', v} */
export function sheet(V, jobs, cols = Math.ceil(Math.sqrt(jobs.length))) {
  const { vm, model, scene, camera, renderer } = V, W = innerWidth, H = innerHeight, rows = Math.ceil(jobs.length / cols), w = Math.floor(W / cols), h = Math.floor(H / rows), c = new THREE.Vector3(); vm.hands.group.visible = true;
  jobs.forEach((j, i) => {
    const x = (i % cols) * w, y = H - (Math.floor(i / cols) + 1) * h; renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.setScissorTest(true); camera.aspect = w / h; camera.up.set(0, 1, 0);
    camera.position.set(0, 1.6, 0); camera.quaternion.identity(); camera.fov = j.fov ?? 72; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); vm.player.stop(); const cl = j.clip && model.clips?.[j.clip]; if (cl) { vm.player.play(j.clip, cl); vm.player.evs = []; vm.player.t = j.t ?? 0; vm.player.speed = 0; }
    vm.hands.group.visible = true; vm.fingerOn = !!j.on; vm.triggerPull = j.on > 1 ? 1 : 0; const s = model.spec.sidearm, R = Math.PI / 180; vm.group.rotation.set(0, 0, 0);
    if (j.hold === 'ads') { vm.group.position.set(0, 0, 0); vm.group.updateMatrixWorld(true); model.aim.getWorldPosition(c); vm.group.position.set(0, 1.6, 0).sub(c); } else { vm.group.position.set(s ? 0.03 : 0.074, 1.6 - 0.117, s ? -0.41 : -0.325); vm.group.rotation.set(0.6 * R, 0.3 * R, (s ? 4 : 8) * R); }
    vm.update(1e-4); scene.updateMatrixWorld(true); model.root.visible = !j.flat && !j.nogun; vm.hands.group.visible = !j.nohands;
    if (j.flat) { const v = j.v ?? new Float32Array(POSE_N).map((_, k) => (k > 0 && k < 17 && (k - 1) % 4 === 0 ? [8, 1, -7, -16][(k - 1) / 4] : 0)); for (const a of vm.hands.arms) { const off = new THREE.Matrix4().makeTranslation(0, a.left ? 0.13 : -0.13, 0), base = new THREE.Matrix4().makeRotationZ(Math.PI / 2).multiply(off); if (j.flat === 'palm') base.premultiply(new THREE.Matrix4().makeRotationY(Math.PI)); if (j.flat === 'side') base.premultiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 * 0.8)); base.setPosition(base.elements[12], base.elements[13], -0.6 + base.elements[14]); pose(v, a.K); a.bones.forEach((b, k) => { b.matrixWorld.copy(a.K[k] ?? base).identity(); if (k >= BONE.hand) { pose(v, a.K); b.matrixWorld.copy(a.K[k]); if (a.left) { const e = b.matrixWorld.elements; for (const q of [1, 4, 6, 9, 13]) e[q] *= -1; } } b.matrixWorld.premultiply(base); }); } camera.fov = j.fov ?? 32; camera.updateProjectionMatrix(); }
    else if (j.eye) { camera.position.set(j.eye[0], 1.6 + j.eye[1], j.eye[2]); c.set(...(j.look ?? [0, -0.03, 0])).applyMatrix4(vm.group.matrixWorld); camera.lookAt(c); camera.fov = j.fov ?? 35; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
    renderer.clear(); renderer.render(scene, camera);
  }); model.root.visible = true; return vm.hands.arms.map((a) => ({ side: a.side, v: [...a.v].map(Math.round), twist: Math.round((a.tw ?? 0) * 57) }));
}
