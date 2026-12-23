// Range flags. Cloth is solved in the vertex shader from one wind vector per flag: the angle from the pole is the usual range rule
// (degrees = 4 x wind in mph), so the flags can be read for a wind call.
import * as THREE from 'three';
import { LAYOUT } from './layout.js';
import { Batch, uniforms, lathe } from './struct-kit.js';
const SPOTS = [[-16.9, -1.4, 4.6, 1], [16.9, -1.4, 4.6, 1], [-19.5, -50, 3.6, 1], [19.5, -100, 3.8, 1.15], [-19.5, -150, 4, 1.3], [19.5, -200, 4.2, 1.4], [-20, -300, 5, 1.8], [21, -400, 5.5, 2.2], [-22, -500, 6, 2.5], [24, -600, 6.5, 2.8], [-26, -800, 8, 3.6], [1.2, 41, 6.4, 1.3]];
const L = 1.25, H = 0.62;
const CLOTH = /* glsl */`
  attribute vec4 aWind; uniform float uTime;
  vec3 stFlag(vec2 c, vec4 w){ // c.x 0..1 from the hoist, c.y 0..1 down the hoist
    float v = length(w.xz), a = clamp(v*8.95*.01745, .05, 1.46); vec2 d = v>.01 ? w.xz/v : vec2(1.,0.); float s = sin(a), k = 1.-s, ph = w.w;
    float t = uTime*(2.+v*1.15)+ph, amp = (.035+.11*k+.014*min(v,9.))*c.x;
    float bend = a + sin(c.x*3.2-t*.6)*.14*c.x - c.x*c.x*.18*k; // the fly end droops
    float al = c.x*${L.toFixed(3)}; vec3 p; p.y = -c.y*${H.toFixed(3)}*(1.-.35*k*c.x) - cos(bend)*al; float out_ = sin(bend)*al + k*c.y*c.x*.22;
    float side = sin(c.x*(7.+2.*k)-t*2.1+c.y*1.7)*amp + sin(c.x*13.-t*3.4+c.y*4.)*amp*.32 + k*sin(c.y*7.+ph)*.09*c.x; p.xz = d*out_ + vec2(-d.y,d.x)*side; return p; }`;
export function createFlags(ctx, root, groundHeight, materials) {
  const n = SPOTS.length, plane = new THREE.PlaneGeometry(1, 1, 26, 10), g = new THREE.InstancedBufferGeometry(); g.index = plane.index; g.attributes.position = plane.attributes.position; g.attributes.uv = plane.attributes.uv; g.attributes.normal = plane.attributes.normal;
  const wind = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage), at = new Float32Array(n * 4); g.setAttribute('aWind', wind); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = n;
  const poles = new Batch(ctx, 'flags'), pen = poles.pen(), pos = [];
  SPOTS.forEach(([x, z, h, s], i) => { const y = groundHeight(x, z), q = pen.sub(x, y, z); at.set([x, y + h - 0.06, z, s], i * 4); pos.push(new THREE.Vector3(x, y + h, z)); q.tint('#c9c6ba').geo('metalPainted', lathe([[-0.2, 0.024 * s], [h, 0.016 * s], [h + 0.02, 0.03 * s], [h + 0.05, 0.03 * s], [h + 0.07, 0]], 10)); q.tint('#8d8a80').box('concreteDirty', 0.3 * s, 0.14, 0.3 * s, 0, 0.03, 0, 0.012); if (z > -120) q.contact(0.7 * s, 0.7 * s); });
  const inject = (m, lit) => { m.onBeforeCompile = (s) => { s.uniforms.uTime = uniforms.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aAt;${CLOTH}`)
    .replace('#include <begin_vertex>', 'vec3 transformed = stFlag(vec2(position.x+.5,.5-position.y), aWind)*aAt.w + aAt.xyz;');
    if (lit) { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `vec2 fc = vec2(position.x+.5,.5-position.y); vec3 f0 = stFlag(fc,aWind); vec3 objectNormal = normalize(cross(stFlag(fc+vec2(.01,0.),aWind)-f0, stFlag(fc-vec2(0.,.01),aWind)-f0));`);
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n vec2 fu=vUv; float hem = step(fu.x,.045)+step(.975,fu.x)+step(fu.y,.03)+step(.97,fu.y); diffuseColor.rgb *= 1.-.22*min(hem,1.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.32,.17,.09), .35*smoothstep(.5,1.,fu.x)*fract(sin(dot(floor(fu*vec2(90.,45.)),vec2(12.99,78.2)))*43758.5));`); } }; return m; };
  const cloth = new THREE.MeshStandardMaterial({ color: '#d4490f', roughness: 0.82, side: THREE.DoubleSide, emissive: '#d4490f', emissiveIntensity: 0.0 }); cloth.defines = { USE_UV: '' }; inject(cloth, true);
  const mesh = new THREE.Mesh(g, cloth); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = inject(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), false); mesh.name = 'flags:cloth'; root.add(mesh); poles.build(root, materials); for (const m of poles.meshes) m.castShadow = false;
  const st = SPOTS.map((_, i) => ({ x: 0, z: 0, ph: i * 2.7 })), a = wind.array;
  return { positions: pos, update() {
    const dt = ctx.dt || 0; uniforms.uTime.value += dt; const k = 1 - Math.exp(-dt * 2.2); // cloth lags the gusts
    for (let i = 0; i < n; i++) { const w = ctx.env?.windAt?.(pos[i], ctx.time), s = st[i]; if (w) { s.x += (w.x - s.x) * k; s.z += (w.z - s.z) * k; } a[i * 4] = s.x; a[i * 4 + 1] = 0; a[i * 4 + 2] = s.z; a[i * 4 + 3] = s.ph; } wind.needsUpdate = true;
  } };
}
