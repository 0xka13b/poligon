/**
 * Material bench: matviewer.html
 *   ?sheet=1[&m=a,b,c]      every material: 2 m plane + sphere, labelled      &page=0 &per=12
 *   ?m=concrete&view=wall   3 m wall standing on the ground, seen from 2.2 m  (view=wall|floor|close|flat|props|metre)
 *   &tri=1|local  &color=7a2b20  &rot=90  &macro=0  &light=overcast|sun  &map=map|normalMap|roughnessMap  raw texture  &time=1 -> bake timings in console
 */
import * as THREE from 'three';
import '@fontsource/sofia-sans-extra-condensed/600.css';
import '@fontsource/sofia-sans-extra-condensed/700.css';
await Promise.all([document.fonts.load('700 40px "Sofia Sans Extra Condensed"', 'ФГ'), document.fonts.load('700 40px "Sofia Sans Extra Condensed"', 'OSB')]);
const Q = new URLSearchParams(location.search), W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(W, H); renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = +(Q.get('exp') || 1.25); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.body.append(renderer.domElement);
const TX = await import('../world/textures.js'); TX.bindRenderer(renderer); const { worldMat, CATALOG, bakeLog } = TX;
const t0 = performance.now(), sunny = Q.get('light') === 'sun';
const scene = new THREE.Scene(); { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){vec3 d=normalize(p);float y=d.y;vec3 sky=mix(vec3(.62,.66,.7),vec3(.95,1.,1.08),smoothstep(-.05,.9,y))*1.05;sky+=vec3(1.5,1.4,1.2)*pow(max(dot(d,normalize(vec3(-.5,.75,.45))),0.),6.);vec3 g=vec3(.13,.11,.085);gl_FragColor=vec4(mix(g,sky,smoothstep(-.04,.03,y)),1.);}' }))); scene.environment = new THREE.PMREMGenerator(renderer).fromScene(s, 0.02).texture; scene.background = new THREE.Color('#8f989e'); }
const sun = new THREE.DirectionalLight('#fff0dc', sunny ? 4 : 1.3); sun.position.set(-5, 7.5, 4.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4; sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, far: 30 }); scene.add(sun);
const cam = new THREE.PerspectiveCamera(40, W / H, 0.02, 100), o = {}; if (Q.get('tri')) o.triplanar = Q.get('tri') === 'local' ? 'local' : true; if (Q.get('color')) o.color = '#' + Q.get('color'); if (Q.get('rot')) o.rot = +Q.get('rot'); if (Q.get('macro')) o.macro = +Q.get('macro');
const names = (Q.get('m') || Object.keys(CATALOG).join()).split(','), group = new THREE.Group(); scene.add(group);
/** plane with metre UVs */
const plane = (w, h, su = 0, sv = 0) => { const g = new THREE.PlaneGeometry(w, h); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w + su, u.getY(i) * h + sv); return g; };
const add = (g, m, x, y, z, rx = 0, ry = 0) => { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); k.rotation.set(rx, ry, 0); k.castShadow = k.receiveShadow = true; group.add(k); return k; };
const sphere = (r) => { const g = new THREE.SphereGeometry(r, 64, 48), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * TAU * r, u.getY(i) * Math.PI * r); return g; }, TAU = Math.PI * 2;
const label = (t, x, y) => { const e = document.createElement('div'); e.className = 'l'; e.textContent = t; e.style.left = x + 'px'; e.style.top = y + 'px'; document.body.append(e); };
const cell = (i, n, fn) => { const c = Math.ceil(Math.sqrt(n * W / H / 1.5)), r = Math.ceil(n / c), w = Math.floor(W / c), h = Math.floor(H / r), x = (i % c) * w, y = Math.floor(i / c) * h; renderer.setViewport(x, H - y - h, w - 2, h - 2); renderer.setScissor(x, H - y - h, w - 2, h - 2); renderer.setScissorTest(true); cam.aspect = w / h; group.clear(); fn(w, h); cam.updateProjectionMatrix(); renderer.render(scene, cam); label(names[i], x + 4, y + 4); };
const ground = () => add(plane(30, 30), worldMat('dirt'), 0, 0, 0, -Math.PI / 2);
const VIEWS = {
  sheet(m) { add(plane(3, 2), m, 0, 1, 0); add(plane(3, 2, 0, -2), m, 0, 0, 1, -Math.PI / 2); add(sphere(0.35), m, 0.75, 0.36, 0.75); cam.fov = 34; cam.position.set(0.1, 1.5, 3.5); cam.lookAt(0, 0.85, 0); },
  wall(m) { ground(); add(plane(8, 3), m, 0, 1.5, 0); cam.fov = 60; cam.position.set(0.8, 1.6, 2.6); cam.lookAt(-0.3, 1.15, 0); },
  floor(m) { add(plane(30, 30), m, 0, 0, 0, -Math.PI / 2); cam.fov = 60; cam.position.set(0, 1.65, 4); cam.lookAt(0, 0.2, 1.2); },
  close(m) { const X = +(Q.get('x') || 0), Y = +(Q.get('y') || 2), D = +(Q.get('d') || 0.62); add(plane(6, 6), m, 0, 3, 0); cam.fov = 45; cam.position.set(X + 0.4 * D, Y + 0.2 * D, D); cam.lookAt(X, Y, 0); },
  flat(m) { add(plane(5, 5), m, 0, 0, 0); cam.fov = 40; cam.position.set(0, 0, 3.6); cam.lookAt(0, 0, 0); },
  props(m) { ground(); add(new THREE.BoxGeometry(1.2, 1.2, 1.2), m, -0.9, 0.6, -0.4, 0, 0.5); add(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 48), m, 0.4, 0.44, 0.2); add(new THREE.TorusGeometry(0.32, 0.13, 24, 64), m, 1.3, 0.13, 0.5, -Math.PI / 2); add(new THREE.SphereGeometry(0.4, 48, 32), m, 1.2, 0.4, -0.8);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, 5), M = new THREE.Matrix4(); for (let i = 0; i < 5; i++) im.setMatrixAt(i, M.compose(new THREE.Vector3(-2 + i * 1, 1.5 + 0.1 * i, -1.6), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 0.4, 0.1 * i)), new THREE.Vector3(0.6, 0.35, 0.3))); im.castShadow = true; group.add(im); cam.fov = 50; cam.position.set(0.3, 1.7, 3.3); cam.lookAt(0, 0.6, 0); },
};
const view = Q.get('sheet') ? 'sheet' : Q.get('view') || 'wall', per = +(Q.get('per') || 12), page = +(Q.get('page') || 0); if (names.length > per) { const s = names.slice(page * per, page * per + per); names.length = 0; names.push(...s); }
const all = () => { document.querySelectorAll('.l').forEach((e) => e.remove()); names.forEach((n, i) => cell(i, names.length, () => { let m = worldMat(n, o); if (Q.get('map')) m = new THREE.MeshBasicMaterial({ map: m[Q.get('map')], toneMapped: false }); VIEWS[view](m); })); }; all(); all();
renderer.getContext().finish();
/** mean colour/roughness of each bake, read back from the smallest mip; keeps CATALOG.avg honest */
function averages(list = Object.keys(CATALOG)) {
  const out = {}, rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType }), s = new THREE.Scene(), px = new Float32Array(4), mt = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D t;void main(){gl_FragColor=textureLod(t,vec2(.5),20.);}', blending: THREE.NoBlending }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mt); q.frustumCulled = false; s.add(q);
  const rd = (t) => { mt.uniforms.t.value = t; renderer.setRenderTarget(rt); renderer.render(s, cam); renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px); renderer.setRenderTarget(null); return [...px]; }; renderer.setScissorTest(false);
  for (const n of list) { const m = worldMat(n), a = rd(m.map), b = rd(m.roughnessMap); out[n] = ['#' + new THREE.Color(a[0], a[1], a[2]).getHexString(), +a[3].toFixed(2), 'ao' + b[0].toFixed(2), 'r' + b[1].toFixed(2), 'm' + b[2].toFixed(2), 'h' + b[3].toFixed(2)].join(' '); } return out;
}
window.MV = { scene, cam, renderer, TX, all, averages, bakeLog, ms: performance.now() - t0 }; window.__ready = true;
