// World-scale modelling helpers for the battlefield: metric UVs, vertex tint, batches that merge per (material, surface, thickness).
import * as THREE from 'three';
import { worldMat } from './textures.js';
import { rng } from '../core/math.js';
import { lodOf } from './struct-lod.js';
const V = THREE.Vector3, D = Math.PI / 180;
export const mat4 = (p = [0, 0, 0], r = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(new V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D, 'YXZ')), Array.isArray(s) ? new V(...s) : new V(s, s, s));
export const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

/* ---------- geometry: non-indexed {position, normal, uv(m)} ---------- */
export function prep(g0, { smooth = false } = {}) {
  const g = g0.index ? g0.toNonIndexed() : g0; for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  g.clearGroups(); if (!smooth || !g.attributes.normal) { g.deleteAttribute('normal'); g.computeVertexNormals(); } return uvBox(g);
}
export function uvBox(g) {
  const p = g.attributes.position.array, n = p.length / 3, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i += 3) {
    const o = i * 3, ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2], bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2];
    const nx = Math.abs(ay * bz - az * by), ny = Math.abs(az * bx - ax * bz), nz = Math.abs(ax * by - ay * bx), m = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2;
    for (let k = 0; k < 3; k++) { const j = o + k * 3; uv[(i + k) * 2] = m === 0 ? p[j + 2] : p[j]; uv[(i + k) * 2 + 1] = m === 1 ? p[j + 2] : p[j + 1]; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
export const tf = (g, p, r, s) => { g.applyMatrix4(mat4(p, r, s)); return g; };
/** Box w(x) h(y) l(z). grain: metres of UV offset so repeated boards differ; long: put the texture's V axis along the longest side. */
export function box(w, h, l, p, r, { jit = 0, seed = 1 } = {}) {
  const g = new THREE.BoxGeometry(w, h, l); if (jit) jitter(g, jit, seed); const q = prep(g), u = hash3(p?.[0] ?? 0, p?.[1] ?? seed, p?.[2] ?? 0) * 7, a = q.attributes.uv.array;
  // faces in order +-x (z,y), +-y (x,z), +-z (x,y), 6 vertices each: U follows the longer side (boards run along U)
  for (let i = 0; i < 36; i++) { const f = Math.floor(i / 12), sw = f === 0 ? h > l : f === 1 ? l > w : h > w, x = a[i * 2], y = a[i * 2 + 1]; a[i * 2] = (sw ? y : x) + u; a[i * 2 + 1] = (sw ? x : y) + u * 1.7; }
  return p || r ? tf(q, p, r) : q;
}
export function jitter(g, a, seed = 1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (o) => (hash3(Math.round(x * 500) + seed * 3.1 + o, Math.round(y * 500) + o, Math.round(z * 500) - seed) - 0.5) * 2 * a; p.setXYZ(i, x + k(0), y + k(17), z + k(31)); } return g; }
/** Cylinder along an axis ('x'|'y'|'z'), centred. */
export function cyl(r0, r1, len, { seg = 16, axis = 'y', p, r, open = false, smooth = true } = {}) { const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open); if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); const q = prep(g, { smooth }), u = q.attributes.uv.array; if (axis === 'x') for (let i = 0; i < u.length; i += 2) { const t = u[i]; u[i] = u[i + 1]; u[i + 1] = t; } /* grain (V) runs along the axis */ return p || r ? tf(q, p, r) : q; }
/** Lathe about X (wheels) or Y. prof [[r, along]...] */
export function lathe(prof, { seg = 24, axis = 'y', crease = 40, p, r } = {}) {
  const g = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), seg).toNonIndexed(), d = g.attributes.position.array; let v = 0;
  for (let i = 0; i < d.length; i += 9) v += d[i] * (d[i + 4] * d[i + 8] - d[i + 5] * d[i + 7]) - d[i + 1] * (d[i + 3] * d[i + 8] - d[i + 5] * d[i + 6]) + d[i + 2] * (d[i + 3] * d[i + 7] - d[i + 4] * d[i + 6]);
  if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); let q = prep(g); if (v < 0) q = flipWind(q); smoothN(q, crease); return p || r ? tf(q, p, r) : q;
}
const toShape = (pts, holes = []) => { const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))); for (const h of holes) s.holes.push(new THREE.Path(h.map(([a, b]) => new THREE.Vector2(a, b)))); return s; };
/** Shape in XY extruded along Z, centred. */
export function extr(pts, depth, { holes, bevel = 0, p, r } = {}) {
  const b = Math.min(bevel, depth * 0.45), g = new THREE.ExtrudeGeometry(toShape(pts, holes), { depth: depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 8 }); g.translate(0, 0, b - depth / 2);
  const q = prep(g); return p || r ? tf(q, p, r) : q;
}
/** Side profile [z,y] extruded across X, centred on x. */
export function side(pts, width, { x = 0, holes, bevel = 0 } = {}) { const g = extr(pts, width, { holes, bevel }); g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, x, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1).premultiply(new THREE.Matrix4().makeScale(1, 1, -1))); return flipWind(g); }
/** Top profile [x,z] extruded in Y from y0 to y1. */
export function slab(pts, y0, y1, { holes, bevel = 0 } = {}) { const g = extr(pts, y1 - y0, { holes, bevel }); g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, (y0 + y1) / 2, 0, 1, 0, 0, 0, 0, 0, 1)); return flipWind(g); }
function flipWind(g) { for (const k of ['position', 'normal', 'uv']) { const A = g.attributes[k], n = A.itemSize, d = A.array; for (let i = 0; i < A.count; i += 3) for (let c = 0; c < n; c++) { const t = d[(i + 1) * n + c]; d[(i + 1) * n + c] = d[(i + 2) * n + c]; d[(i + 2) * n + c] = t; } } g.deleteAttribute('normal'); g.computeVertexNormals(); return uvBox(g); }
/** Skin over rings of equal point count: rings [[ [x,y,z]... ]...]; closed cross sections, end caps as fans. */
export function skin(rings, { smooth = false, caps = true, closed = true } = {}) {
  const d = [], n = rings[0].length, T = (a, b, c) => d.push(...a, ...b, ...c), last = closed ? n : n - 1;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < last; j++) { const k = (j + 1) % n, A = rings[i], B = rings[i + 1]; T(A[j], A[k], B[k]); T(A[j], B[k], B[j]); }
  if (caps && closed) for (const [R, rev] of [[rings[0], 1], [rings.at(-1), 0]]) { const c = R.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n, s[2] + q[2] / n], [0, 0, 0]); for (let j = 0; j < n; j++) { const k = (j + 1) % n; rev ? T(c, R[k], R[j]) : T(c, R[j], R[k]); } }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d), 3));
  if (closed && caps) { let v = 0; for (let i = 0; i < d.length; i += 9) v += d[i] * (d[i + 4] * d[i + 8] - d[i + 5] * d[i + 7]) - d[i + 1] * (d[i + 3] * d[i + 8] - d[i + 5] * d[i + 6]) + d[i + 2] * (d[i + 3] * d[i + 7] - d[i + 4] * d[i + 6]); if (v < 0) { const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 9) for (let c = 0; c < 3; c++) { const t = p[i + 3 + c]; p[i + 3 + c] = p[i + 6 + c]; p[i + 6 + c] = t; } } }
  g.computeVertexNormals(); if (smooth) smoothN(g, 60); return uvBox(g);
}
export function smoothN(g, crease = 60) {
  const p = g.attributes.position.array, m = new Map(), cc = Math.cos(crease * D), n = p.length / 3, fn = new Float32Array(n), out = new Float32Array(p.length);
  for (let i = 0; i < n; i += 3) { const o = i * 3, ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2], bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2]; fn[i] = ay * bz - az * by; fn[i + 1] = az * bx - ax * bz; fn[i + 2] = ax * by - ay * bx; for (let k = 0; k < 3; k++) { const j = o + k * 3, h = Math.round(p[j] * 2e3) + ',' + Math.round(p[j + 1] * 2e3) + ',' + Math.round(p[j + 2] * 2e3); (m.get(h) ?? m.set(h, []).get(h)).push(i, i + k); } }
  for (const L of m.values()) for (let a = 0; a < L.length; a += 2) { const f = L[a], v = L[a + 1], fl = Math.hypot(fn[f], fn[f + 1], fn[f + 2]) || 1; let x = 0, y = 0, z = 0; for (let b = 0; b < L.length; b += 2) { const q = L[b], ql = Math.hypot(fn[q], fn[q + 1], fn[q + 2]) || 1; if ((fn[q] * fn[f] + fn[q + 1] * fn[f + 1] + fn[q + 2] * fn[f + 2]) / (fl * ql) >= cc) { x += fn[q]; y += fn[q + 1]; z += fn[q + 2]; } } const l = Math.hypot(x, y, z) || 1; out[v * 3] = x / l; out[v * 3 + 1] = y / l; out[v * 3 + 2] = z / l; }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
/** Tube along points [[x,y,z]...]. */
export const pipe = (pts, r, { rad = 6, seg, tension = 0.5, curve = true } = {}) => { const P = pts.map((q) => new V(...q)); let c; if (curve) c = new THREE.CatmullRomCurve3(P, false, 'catmullrom', tension); else { c = new THREE.CurvePath(); for (let i = 1; i < P.length; i++) c.add(new THREE.LineCurve3(P[i - 1], P[i])); } return prep(new THREE.TubeGeometry(c, seg ?? pts.length * 4, r, rad), { smooth: true }); };
/** Irregular rock/concrete chunk. */
export function chunk(r, seed, flat = 0.6) { const g = new THREE.IcosahedronGeometry(r, 1); g.scale(1, flat, 0.8); jitter(g, r * 0.28, seed); return prep(g); }
/** Lumpy heap following the ground. h(q) profile. */
export function heap(ctx, x, z, rx, rz, h, { yaw = 0, seg = 18, rings = 6, seed = 1, rough = 0.12 } = {}) {
  const R = [], c = Math.cos(yaw), s = Math.sin(yaw), G = ctx.world.groundHeight;
  for (let i = 0; i <= rings; i++) { const q = i / rings, ring = []; for (let j = 0; j < seg; j++) { const a = j / seg * 6.2832, w = 1 + (hash3(j, seed, 3) - 0.5) * 0.3 * q, lx = Math.cos(a) * rx * q * w, lz = Math.sin(a) * rz * q * w, X = x + lx * c + lz * s, Z = z - lx * s + lz * c; ring.push([X, G(X, Z) - 0.12 * q + h * (1 - q * q) ** 1.3 + (i ? (hash3(i, j, seed) - 0.5) * rough * (1 - q * 0.6) : 0), Z]); } R.push(ring); }
  const g = skin(R, { caps: false }); const p = g.attributes.normal; let up = 0; for (let i = 0; i < p.count; i++) up += p.getY(i); return smoothN(up < 0 ? flipWind(g) : g, 50);
}

/* ---------- materials ---------- */
const NOISE = /* glsl */`
float bfH(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float bfN(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(bfH(i),bfH(i+vec3(1,0,0)),f.x),mix(bfH(i+vec3(0,1,0)),bfH(i+vec3(1,1,0)),f.x),f.y),mix(mix(bfH(i+vec3(0,0,1)),bfH(i+vec3(1,0,1)),f.x),mix(bfH(i+vec3(0,1,1)),bfH(i+vec3(1,1,1)),f.x),f.y),f.z);}
float bfF(vec3 p){return bfN(p)*.5+bfN(p*2.03+7.)*.27+bfN(p*4.1+3.)*.15+bfN(p*8.3)*.08;}
vec3 bfBump(vec3 n,vec3 vp,float h,float k){vec3 sx=dFdx(vp),sy=dFdy(vp),a=cross(sy,n),b=cross(n,sx);float d=dot(sx,a);vec3 g=sign(d)*(dFdx(h)*a+dFdy(h)*b);return normalize(abs(d)*n-k*g);}`;
const cache = new Map();
/** Extend a material with world-position noise. `wk` = the geometry's color attribute, meaning depends on the material. */
export function patch(m, key, { decl = '', color = '', rough = '', metal = '', normal = '' }) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 color; varying vec3 bfP; varying vec3 bfW; varying vec3 bfO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nbfP=(modelMatrix*vec4(position,1.)).xyz; bfW=color; bfO=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 bfP; varying vec3 bfW; varying vec3 bfO;${NOISE}${decl}`).replace('#include <color_fragment>', `#include <color_fragment>\n${color}`).replace('#include <clearcoat_normal_fragment_begin>', `${rough}\n${metal}\n${normal}\n#include <clearcoat_normal_fragment_begin>`); // worldMat replaces the map chunks, so hook in after them
  };
  m.customProgramCacheKey = () => key + (prevKey ? prevKey() : ''); return m;
}
/** Burnt vehicle steel. color attribute = (paint left, soot, mud). */
export function wreckMat(paint = '#4a5038', key = paint) {
  if (cache.has(key)) return cache.get(key); const c = new THREE.Color(paint), m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.9, metalness: 0 }); m.name = 'metalPainted';
  patch(m, 'bf-wreck' + paint, {
    decl: 'float bfPa,bfSo,bfHt,bfAs;',
    color: `{ vec3 p=bfP; float a=bfF(p*1.7),b=bfF(p*6.3+9.),f=bfN(p*70.),s=bfF(vec3(p.x*9.,p.y*.9,p.z*9.));
      bfPa=smoothstep(.47,.53,a*.55+b*.45+(bfW.x-.5)*.75); float edge=bfPa*(1.-smoothstep(.53,.6,a*.55+b*.45+(bfW.x-.5)*.75));
      vec3 rust=mix(vec3(.07,.036,.022),vec3(.205,.098,.048),smoothstep(.3,.72,b)); rust=mix(rust,vec3(.2,.155,.125),smoothstep(.5,.72,a)*.75); rust*=.72+.5*f;
      rust=mix(rust,vec3(.075,.035,.024),smoothstep(.52,.75,s)*.6);
      vec3 pt=vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})*(.75+.45*a)*(.92+.16*f); pt=mix(pt,vec3(.17,.085,.04),smoothstep(.56,.74,s)*.7); pt=mix(pt,vec3(.24,.11,.05),edge*.6);
      float g2=bfN(p*170.),fine=bfF(p*19.+5.); rust*=.78+.34*fine+.16*g2; rust=mix(rust,rust*vec3(.42,.4,.42),smoothstep(.6,.68,fine)*.6); pt*=.9+.2*fine; pt=mix(pt,rust,smoothstep(.62,.66,fine+(1.-bfW.x)*.12)); vec3 col=mix(rust,pt,bfPa); bfSo=clamp(smoothstep(.62,.4,bfF(p*1.1+20.)*.62+fine*.24+b*.14+.32-bfW.y*.85)*bfW.y*1.3,0.,1.); col=mix(col,vec3(.014,.013,.0125)*(.6+.7*f+.5*g2),bfSo*.93);
      float up=clamp(bfO.y,0.,1.); float ash=smoothstep(.55,.7,bfF(p*3.1+40.)*.7+fine*.3+up*.08)*(1.-bfPa)*smoothstep(.55,.9,up); col=mix(col,vec3(.17,.16,.148),ash*.5);
      col=mix(col,vec3(.13,.098,.062)*(.8+.4*b),clamp(smoothstep(.35,.65,b*.6+a*.2+bfW.z*.6-.1)*bfW.z*1.3,0.,1.));
      bfHt=bfPa*.4+(1.-bfPa)*(fine*.5+f*.12)+b*.25; diffuseColor.rgb=col; }`,
    rough: 'roughnessFactor=mix(mix(.93,.62,bfPa*(1.-bfSo)),.98,bfSo*.8);', metal: 'metalnessFactor=0.;', normal: 'normal=bfBump(normal,-vViewPosition,bfHt,.012);',
  }); cache.set(key, m); return m;
}
/** Brick with plaster remains and shrapnel pocks. color attribute = (plaster amount, soot, tint). */
export function wallMat() {
  if (cache.has('wall')) return cache.get('wall'); const m = worldMat('brick', { userData: { battle: true } }); // unique opts = a private instance
  patch(m, 'bf-wall', {
    decl: `float bfPl,bfPk; float bfPock(vec2 q,float dens){vec2 i=floor(q);float o=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=i+vec2(x,y);float h=bfH(vec3(g,3.));if(h<dens){vec2 c=g+vec2(bfH(vec3(g,5.)),bfH(vec3(g,9.)));float r=.12+.3*bfH(vec3(g,11.));o=max(o,1.-smoothstep(r*.55,r,distance(q,c)+(bfN(vec3(q*9.,1.))-.5)*.14));}}return o;}`,
    color: `{ vec3 p=bfP; vec3 an=abs(bfO); vec2 q=an.x>an.z?p.zy:p.xy; float a=bfF(p*.9+3.),b=bfF(p*5.),f=bfN(p*60.); float k=a*.8+b*.2+(bfW.x-.5)*.8; if(bfW.x<.02||an.y>.5)k=0.;
      bfPk=max(bfPock(q*2.1,.02+.3*smoothstep(.48,.66,bfF(p*.55+11.))),bfPock(q*5.5,.3*smoothstep(.5,.7,bfF(p*.7+2.)))); bfPl=smoothstep(.495,.51,k)*(1.-smoothstep(.2,.5,bfPk)); float rim=smoothstep(.44,.5,k)*(1.-bfPl);
      vec3 pl=mix(vec3(.36,.335,.285),vec3(.21,.195,.165),smoothstep(.38,.7,bfF(vec3(p.x*1.1,p.y*.45,p.z*1.1)*1.5))); pl*=.86+.2*f; pl=mix(pl,vec3(.12,.1,.075),smoothstep(1.,.0,p.y-bfW.z)*.6*b*1.6);
      diffuseColor.rgb*=.8+.5*b; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.27,.23),rim*.55); diffuseColor.rgb*=1.-.45*bfPk*(1.-bfPl); diffuseColor.rgb=mix(diffuseColor.rgb,pl,bfPl);
      float so=clamp((bfW.y*1.5-.25+(a-.5)*1.4)*step(.01,bfW.y),0.,1.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.017,.016),so*.9); }`,
    rough: 'roughnessFactor=mix(roughnessFactor,.95,bfPl);', normal: 'normal=normalize(mix(normal,nonPerturbedNormal,bfPl)); wmO.r=mix(wmO.r,1.,bfPl); normal=bfBump(normal,-vViewPosition,bfPl*.6-bfPk*.9+bfN(bfP*30.)*.08,.02);',
  }); cache.set('wall', m); return m;
}
const tinted = new Map();
/** worldMat with vertex tint. */
export function vmat(name) {
  if (tinted.has(name)) return tinted.get(name); const m = worldMat(name, { vertexColors: true }); tinted.set(name, m); return m;
}
const STEPS = [0.002, 0.012, 0.03, 0.12, 0.35, 0.8], snap = (t) => (t === Infinity ? t : STEPS.reduce((a, b) => (Math.abs(Math.log(b / t)) < Math.abs(Math.log(a / t)) ? b : a))); // few thickness classes = few meshes
const SURF = { concrete: ['concrete', 0.35], concreteDirty: ['concrete', 0.3], planks: ['wood', 0.03], timber: ['wood', 0.03], plywood: ['wood', 0.018], bark: ['wood', 0.25], charred: ['wood', 0.05], rust: ['metal', 0.004], metalBare: ['metal', 0.004], metalPainted: ['metal', 0.0015], steelPlate: ['steel', 0.02], rubber: ['rubber', 0.03], canvas: ['fabric', 0.002], camoNet: ['fabric', 0.002], sandbag: ['sandbag', Infinity], brick: ['concrete', 0.12], plaster: ['concrete', 0.03], mud: ['dirt', Infinity], dirt: ['dirt', Infinity], gravel: ['gravel', Infinity], glass: ['glass', 0.004], plastic: ['plastic', 0.003] };

/** small stuff: how far it is drawn / casts a shadow, metres from the edge of the battlefield */
const RULE = { metalBare: { hide: 40, shadow: 5 }, plastic: { hide: 25, shadow: 5 }, cardboard: { hide: 15, shadow: 5 }, plywood: { hide: 25, shadow: 5 }, rubber: { shadow: 25 }, canvas: { hide: 60, shadow: 20 }, gravel: { shadow: 5 }, mud: { shadow: 5 }, dirt: { shadow: 40 }, plaster: { shadow: 15 } };

/* ---------- batch ---------- */
export class Batch {
  constructor(ctx, name) { this.ctx = ctx; this.name = name; this.map = new Map(); this.stack = [new THREE.Matrix4()]; }
  get m() { return this.stack.at(-1); }
  push(p, r, s) { this.stack.push(this.m.clone().multiply(p?.isMatrix4 ? p : mat4(p, r, s))); return this; }
  pop() { this.stack.pop(); return this; }
  with(p, r, fn) { this.push(p, r); fn(); return this.pop(); }
  /** tint: [r,g,b] | number | (x,y,z,nx,ny,nz)=>[r,g,b] in WORLD space */
  add(geo, mat, { surface, thickness, tint = 1 } = {}) {
    const M = mat.isMaterial ? mat : vmat(mat), S = SURF[M.name] ?? ['metal', 0.002]; surface ??= S[0]; thickness = snap(thickness ?? S[1]);
    const key = `${M.uuid}|${surface}${thickness}`, B = this.map.get(key) ?? this.map.set(key, { M, surface, thickness, list: [] }).get(key);
    for (const g of [geo].flat(9)) { if (!g) continue; g.applyMatrix4(this.m); const p = g.attributes.position.array, n = g.attributes.normal.array, c = new Float32Array(p.length), f = typeof tint === 'function', t = f ? null : Array.isArray(tint) ? tint : [tint, tint, tint];
      for (let i = 0; i < p.length; i += 3) { const q = f ? tint(p[i], p[i + 1], p[i + 2], n[i], n[i + 1], n[i + 2]) : t; c[i] = q[0]; c[i + 1] = q[1]; c[i + 2] = q[2]; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); B.list.push(g); }
    return this;
  }
  /** Oriented box in the current local frame (only yaw is honoured). */
  col(c, h, yaw = 0) { const v = new V(...c).applyMatrix4(this.m), e = new THREE.Euler().setFromRotationMatrix(this.m, 'YXZ'); return this.ctx.world.addCollider({ center: [v.x, v.y, v.z], half: h, yaw: e.y + yaw }); }
  build() {
    const out = []; for (const { M, surface, thickness, list } of this.map.values()) {
      const n = list.reduce((s, g) => s + g.attributes.position.count, 0), G = new THREE.BufferGeometry(); for (const [k, z] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const d = new Float32Array(n * z); let o = 0; for (const g of list) { d.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } G.setAttribute(k, new THREE.BufferAttribute(d, z)); }
      const mesh = new THREE.Mesh(G, M); mesh.name = `bf:${this.name}:${M.name}`; mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.ctx.world.root.add(mesh); this.ctx.world.addShootable(mesh, { surface, thickness }); lodOf(this.ctx).add(mesh, RULE[M.name]); out.push(mesh);
    } this.map.clear(); return out;
  }
}
/** Instances collected during building, one InstancedMesh each. */
export class Inst {
  constructor(ctx, name, geo, mat, opts = {}) { Object.assign(this, { ctx, name, geo, mat, opts, list: [], cols: [] }); }
  add(m, c = 1) { this.list.push(m); this.cols.push(c); return this; }
  /** opts.cells(x, z): index of the spatial group, one mesh each; opts.lod: distance rule (see struct-lod.js) */
  build() {
    const { cells = () => 0, lod, shadow = true, surface, thickness = Infinity } = this.opts, groups = new Map(), c = new THREE.Color(), mat = typeof this.mat === 'string' ? worldMat(this.mat) : this.mat;
    this.list.forEach((q, i) => { const k = cells(q.elements[12], q.elements[14]); (groups.get(k) ?? groups.set(k, []).get(k)).push(i); });
    return [...groups.values()].map((L) => {
      const m = new THREE.InstancedMesh(this.geo, mat, L.length); L.forEach((n, i) => { m.setMatrixAt(i, this.list[n]); const t = this.cols[n]; Array.isArray(t) ? c.setRGB(...t) : c.setRGB(t, t, t); m.setColorAt(i, c); });
      m.name = `bf:${this.name}`; m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); m.matrixAutoUpdate = false; this.ctx.world.root.add(m); if (surface) this.ctx.world.addShootable(m, { surface, thickness }); if (lod) lodOf(this.ctx).add(m, lod); return m;
    });
  }
}
/** Filled sandbag, 0.56 x 0.15 x 0.30, sagging, with a tied end. */
export function sandbagGeo(nu = 14, nv = 8) {
  const g = new THREE.SphereGeometry(1, nu, nv); const p = g.attributes.position, P = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const X = P(x, 0.55), Z = P(z, 0.6), Y = P(y, 0.75), e = Math.abs(X); const t = 1 - 0.32 * e ** 5; p.setXYZ(i, X * 0.285 + (hash3(X * 9, Y * 9, 1) - 0.5) * 0.012, Y * 0.078 * t - (1 - X * X) * 0.004 + (hash3(X * 7, Z * 7, 5) - 0.5) * 0.012, Z * 0.155 * (1 - 0.12 * e ** 4)); }
  const q = prep(g); smoothN(q, 75); return q;
}
export { THREE, rng, worldMat };
