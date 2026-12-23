// Grass, weeds and ground litter. The walkable map is cut into 8 m patches; each frame the visible ones are listed per LOD and
// every tuft places itself in the vertex shader from the control maps, so one patch mesh covers the whole range.
import * as THREE from 'three';
import { rng, clamp } from '../core/math.js';
import { groundUniforms, CTRL_GLSL } from './terrain.js';
import { NEAR, NOISE_GLSL } from './terrain-surface.js';
const CELL = 8, NP = NEAR.size / CELL, N0 = 1000, N1 = 380, N2 = 130, R0 = 15, R1 = 44, RL = 20;

const COMMON = /* glsl */`
${CTRL_GLSL}
${NOISE_GLSL}
uniform highp sampler2D tH; uniform sampler2D tMask; uniform float uTime; uniform vec3 uWind;
float gH(vec2 p){vec2 g=clamp((p-WN.xy)*2.,vec2(0.),vec2(${NEAR.size * 2 - 1}.));ivec2 i=ivec2(floor(g));vec2 f=g-vec2(i);
 return mix(mix(texelFetch(tH,i,0).r,texelFetch(tH,i+ivec2(1,0),0).r,f.x),mix(texelFetch(tH,i+ivec2(0,1),0).r,texelFetch(tH,i+ivec2(1,1),0).r,f.x),f.y);}
vec2 windAt(vec2 p,float ph){float s=length(uWind.xz);vec2 d=s>.01?uWind.xz/s:vec2(1.,0.);float g=tN((p-d*uTime*(1.5+s))*.11);g=g*g*1.7;
 float f=sin(uTime*(2.1+ph)+ph*17.+dot(p,d)*.9)*.35+sin(uTime*(4.7+ph*2.)+ph*31.)*.14;vec2 c=vec2(-d.y,d.x);return min(s*.055,.55)*((g+.25+f*(.3+g))*d+c*f*.45);}
vec2 rot4(vec2 v,float k){v-=${CELL / 2}.;v=k<.5?v:k<1.5?vec2(-v.y,v.x):k<2.5?-v:vec2(v.y,-v.x);return v+${CELL / 2}.;}
`;
export const ALPHA_GLSL = /* glsl */`
float covA(float a,vec2 uv,vec2 sz,float g){vec2 x=dFdx(uv*sz),y=dFdy(uv*sz);float l=max(0.,.5*log2(max(dot(x,x),dot(y,y))));return a*(1.+l*g);}`;

function tuftGeometry(n, quads, seg) {
  const r = rng(5), pos = [], root = [], idx = []; // the same random stream for every LOD: LOD1 is a prefix of LOD0
  for (let i = 0; i < n; i++) { const x = r() * CELL, z = r() * CELL, a0 = r() * 3.14, rank = i / N0; const bends = [r(), r(), r()];
    for (let q = 0; q < quads; q++) { const a = a0 + q * Math.PI / quads, k = pos.length / 3; for (let s = 0; s <= seg; s++) for (const sx of [-0.5, 0.5]) { pos.push(sx, s / seg, a); root.push(x, z, rank, bends[q] - 0.5); } for (let s = 0; s < seg; s++) { const o = k + s * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 4)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(pos.length), 3)); g.setIndex(idx); return g;
}
function litterGeometry() {
  const r = rng(77), pos = [], root = [], nor = [], uv = [], idx = [], add = (x, z, rank, kind, P, N, T, I) => { const k = pos.length / 3; for (let i = 0; i < P.length; i++) { pos.push(...P[i]); nor.push(...N[i]); uv.push(...T[i]); root.push(x, z, rank, kind); } for (const i of I) idx.push(k + i); };
  const cell = (cx, cy, w, h, u, v) => [(cx + 3 + u * (w - 6)) / 2048, 1 - (cy + 3 + (1 - v) * (h - 6)) / 1024];
  for (let i = 0; i < 130; i++) { // leaves, folded along the midrib and tipped
    const a = r() * 6.28, l = r.range(0.038, 0.062), fold = r.range(0, 0.5), tip = r.range(-0.1, 0.5), c = Math.cos(a), s = Math.sin(a), k = r.int(0, 5), P = [], N = [], T = [];
    for (const [u, v] of [[0, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [1, 1]]) { const x = (u - 0.5) * l, w = (v - 0.5) * l, y = 0.006 + Math.abs(w) * fold * 1.6 + u * l * tip + (u - 0.5) ** 2 * l * 0.6; P.push([x * c - w * s, y, x * s + w * c]); N.push([-tip * c * 0.6, 1, -tip * s * 0.6]); T.push(cell(1536 + (k % 3) * 128, 512 + Math.floor(k / 3) * 128, 128, 128, u, v)); }
    add(r() * CELL, r() * CELL, i / 130, 0, P, N, T, [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]); }
  for (let i = 0; i < 16; i++) { const a = r() * 6.28, l = r.range(0.12, 0.55), rad = l * r.range(0.008, 0.016), kink = r.gauss() * 0.12, P = [], N = [], T = [], I = [], d = [Math.cos(a), Math.sin(a)]; for (let s = 0; s < 3; s++) for (let k = 0; k < 4; k++) { const an = k / 4 * 6.28, side = Math.cos(an) * rad * (1 - s * 0.3) + (s === 1 ? kink * l : 0), t = (s / 2 - 0.5) * l; P.push([d[0] * t - d[1] * side, rad + Math.sin(an) * rad * (1 - s * 0.3) + (s === 2 ? 0.015 : 0), d[1] * t + d[0] * side]); N.push([-d[1] * Math.cos(an), Math.sin(an), d[0] * Math.cos(an)]); T.push(cell(1536, 768, 256, 256, k / 4, s / 2)); } for (let s = 0; s < 2; s++) for (let k = 0; k < 4; k++) { const p = s * 4 + k, q = s * 4 + (k + 1) % 4; I.push(p, p + 4, q, q, p + 4, q + 4); } add(r() * CELL, r() * CELL, i / 16, 1, P, N, T, I); }
  const ico = new THREE.IcosahedronGeometry(1, 1), ip = ico.attributes.position, key = new Map(), verts = [], tri = []; for (let i = 0; i < ip.count; i++) { const k = [ip.getX(i), ip.getY(i), ip.getZ(i)].map((v) => v.toFixed(3)).join(); if (!key.has(k)) { key.set(k, verts.length); verts.push(new THREE.Vector3().fromBufferAttribute(ip, i)); } tri.push(key.get(k)); }
  for (let i = 0; i < 100; i++) { const big = i < 5, sz = big ? r.range(0.03, 0.062) : r.range(0.007, 0.026), sx = r.range(0.7, 1.3), sy = r.range(0.45, 0.8), cut = [r.range(0.55, 0.9), r.range(0.55, 0.95), r.range(0.6, 0.95)], a = r() * 6.28, c = Math.cos(a), s = Math.sin(a), P = [], N = [], T = []; for (const v of verts) { const x = clamp(v.x * (0.9 + 0.2 * r()), -cut[0], cut[1]) * sx, y = Math.min(v.y, cut[2]) * sy, z = clamp(v.z, -cut[1], cut[0]); P.push([(x * c - z * s) * sz, y * sz + sz * (big ? 0.02 : 0.15), (x * s + z * c) * sz]); N.push([v.x * c - v.z * s, v.y, v.x * s + v.z * c]); T.push(cell(1792, 768, 256, 256, 0.5 + v.x * 0.4 * (big ? 1 : 0.4), 0.5 + v.z * 0.4 * (big ? 1 : 0.4))); } add(r() * CELL, r() * CELL, big ? 0.42 + i * 0.1 : i / 100, 2, P, N, T, tri); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 4)); g.setIndex(idx); return g;
}

const GRASS_VERT = /* glsl */`
 vec2 rt=aPatch.xy;vec4 h;float D=1.,cov,gh,gy,mask=0.,litter;
 #ifdef FAR_CLUMP
  h=tH4(rt*3.1);vec2 uf=(rt-WF.xy)/WF.z;cov=1.;gh=aPatch.w;gy=aPatch.z;litter=0.;
 #else
  rt+=rot4(aRoot.xy,aPatch.z);h=tH4(floor(rt*64.));rt+=(h.zw-.5)*.5;vec2 un=(rt-WN.xy)/WN.z;vec4 cA=textureLod(tA,un,0.),cB=textureLod(tB,un,0.);cov=cA.b*(1.-cA.a*.75)*(1.-smoothstep(.35,.6,cA.g));gh=cB.b;gy=gH(rt);mask=textureLod(tMask,un,0.).r;litter=cB.a;
 #endif
 float dist=distance(cameraPosition.xz,rt);
 #ifndef FAR_CLUMP
  D=mix(1.,${(N1 / N0).toFixed(3)},smoothstep(${R0 - 9}.,${R0}.,dist));D=mix(D,${(N2 / N0).toFixed(3)},smoothstep(${R1 - 20}.,${R1}.,dist));
 #endif
 float clump=tN(rt*.9)*.6+tN(rt*2.7)*.4;
 float keep=smoothstep(0.,.05,D-aRoot.z)*step(h.x*.9+.05,cov*1.1*smoothstep(.12,.5,clump+cov*.35))*step(mask,.5);
 // tall weeds gather where the meadow is high
 float wn=tN(rt*.21+70.)*tN(rt*.052+11.);bool weed=gh>.27&&h.y<smoothstep(.2,.5,wn)*.085+.004;
 float kind=weed?(h.x<.45?4.:h.x<.85?5.:6.):floor(fract(h.z*7.3+clump*1.5)*4.);if(!weed&&gh<.25&&kind==1.)kind=2.;
 float H=gh*(.62+.75*h.y)*(.72+.5*clump)*1.25;if(weed)H=max(H*1.5,.5+h.z*.62);H*=keep;H*=smoothstep(.25,.95,dist);
 #ifdef FAR_CLUMP
  H=gh*(.6+.8*h.y);
 #endif
 float W=max(H*(weed?.95:1.3),keep*.13)*mix(1.45,1.,smoothstep(.12,.6,D))*(h.w<.5?-1.:1.);
 float an=position.z+h.z*6.283;vec2 ax=vec2(cos(an),sin(an)),nn=vec2(-ax.y,ax.x);float t=position.y;
 vec2 off=ax*position.x*W+nn*(aRoot.w*H*.7*t*t+(aRoot.w>0.?.03:-.03))+windAt(rt,h.y)*H*t*t*(weed?.8:1.5);
 vec3 transformed=vec3(rt.x+off.x,gy-.025*step(.001,H)+H*t*(1.-.12*dot(off,off)/max(H*H,.01)*.3),rt.y+off.y);if(H<.001)transformed=vec3(0.,-400.,0.);
 float cx=mod(kind,4.),cy=floor(kind/4.);vGuv=vec2((cx+.01+.98*(position.x+.5))*.25,1.-(cy+1.-.012-.98*t)*.5);
 vec3 tint=tGrassTint(rt)*vec3(3.75,4.5,7.9);vTint=vec4(weed?vec3(.8,.78,.76)*(.8+.4*h.z):tint*(.8+.42*h.z),mix(.30,1.,smoothstep(0.,.75,t))*mix(1.,.78,litter));
 vTint.a=mix(vTint.a,.82,smoothstep(20.,90.,dist)*.6);`;
const LITTER_VERT = /* glsl */`
 vec2 rt=aPatch.xy+rot4(aRoot.xy,aPatch.z);vec4 h=tH4(floor(rt*64.));rt+=(h.zw-.5)*.6;vec2 un=(rt-WN.xy)/WN.z;vec4 cA=textureLod(tA,un,0.),cB=textureLod(tB,un,0.);
 float dist=distance(cameraPosition.xz,rt),nL=tN(rt*.16+5.)*.6+tN(rt*.9)*.4,den;
 if(aRoot.w<.5)den=smoothstep(.42,.8,nL)*.85+cB.a*.9;else if(aRoot.w<1.5)den=.25+cB.a;else den=.16+.7*cA.r+.35*cA.a+.2*smoothstep(.5,.8,nL);
 den*=(1.-smoothstep(.45,.62,cA.g)*(aRoot.w>1.5?1.:.6))*(1.-smoothstep(9.,${RL - 2}.,dist)*(aRoot.w>1.5?.8:1.));
 float k=step(aRoot.z,den)*step(textureLod(tMask,un,0.).r,.5)*(.75+.5*h.x);
 float e=.12;vec3 gn=normalize(vec3(gH(rt-vec2(e,0.))-gH(rt+vec2(e,0.)),2.*e,gH(rt-vec2(0.,e))-gH(rt+vec2(0.,e))));
 vec3 q=position*k;q.y-=dot(gn.xz,q.xz)/max(gn.y,.3);vec3 transformed=vec3(rt.x+q.x,gH(rt)+q.y+(aRoot.w<.5?cA.b*.02*h.y:0.),rt.y+q.z);if(k<.001)transformed=vec3(0.,-400.,0.);
 vGuv=uv;vec3 st=mix(vec3(.62,.60,.56),vec3(.86,.72,.56),step(.62,h.y));vTint=vec4(aRoot.w>1.5?st*(.62+.5*h.z):vec3(.7+.5*h.z),aRoot.w>1.5?mix(.5,1.,smoothstep(-.2,.7,normal.y)):.92);`;

function material(tex, kind) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true }); m.name = 'grass-' + kind;
  if (kind === 'far') m.defines = { ...m.defines, FAR_CLUMP: 1 };
  m.customProgramCacheKey = () => 'veg-' + kind;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, groundUniforms, { gTex: { value: tex } }); const lit = kind === 'litter';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aRoot; attribute vec4 aPatch; varying vec2 vGuv; varying vec4 vTint;\n${COMMON}`)
      .replace('#include <beginnormal_vertex>', (lit ? LITTER_VERT : GRASS_VERT) + (lit ? '\nvec3 objectNormal=normal;' : '\nvec3 objectNormal=normalize(vec3(nn.x*sign(aRoot.w)*.35+off.x*.4,1.,nn.y*sign(aRoot.w)*.35+off.y*.4));'))
      .replace('#include <begin_vertex>', '');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D gTex; varying vec2 vGuv; varying vec4 vTint;\n${ALPHA_GLSL}`)
      .replace('#include <map_fragment>', 'vec4 tx=texture2D(gTex,vGuv);diffuseColor=vec4(pow(tx.rgb,vec3(2.2))*vTint.rgb,covA(tx.a,vGuv,vec2(2048.,1024.),.26));')
      .replace('#include <normal_fragment_maps>', lit ? '' : 'normal=normalize(vNormal);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vTint.a;reflectedLight.directDiffuse*=mix(.35,1.,vTint.a);reflectedLight.indirectSpecular*=vTint.a*.5;');
  };
  return m;
}

export function buildGrass(ctx, tex, root, clumps) {
  const lods = [tuftGeometry(N0, 3, 2), tuftGeometry(N1, 2, 1), tuftGeometry(N2, 2, 1), litterGeometry()], mats = [material(tex, 'near'), null, null, material(tex, 'litter')]; mats[1] = mats[2] = mats[0];
  const P = lods.map((g, i) => { const a = new THREE.InstancedBufferAttribute(new Float32Array((i === 2 ? NP * NP : 200) * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aPatch', a); g.instanceCount = 0; const m = new THREE.Mesh(g, mats[i]); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'grass' + i; root.add(m); return a; });
  { const g = tuftGeometry(1, 2, 1); g.setAttribute('aPatch', new THREE.InstancedBufferAttribute(clumps, 4)); g.instanceCount = clumps.length / 4; const m = new THREE.Mesh(g, material(tex, 'far')); m.frustumCulled = false; m.receiveShadow = true; m.name = 'grass-far'; root.add(m); }
  const y0 = new Float32Array(NP * NP), y1 = new Float32Array(NP * NP), empty = new Uint8Array(NP * NP), s = []; for (let j = 0; j < NP; j++) for (let i = 0; i < NP; i++) { let a = 1e9, b = -1e9, c = 0; for (let v = 0; v <= 4; v++) for (let u = 0; u <= 4; u++) { const x = NEAR.x + (i + u / 4) * CELL, z = NEAR.z + (j + v / 4) * CELL, H = groundUniforms.tH.value.image, h = H.data[Math.min(H.width - 1, (z - NEAR.z) * 2) * H.width + Math.min(H.width - 1, (x - NEAR.x) * 2)]; a = Math.min(a, h); b = Math.max(b, h); c = Math.max(c, ctx.world.groundSample(x, z, s)[2]); } y0[j * NP + i] = a - 0.6; y1[j * NP + i] = b + 1.4; empty[j * NP + i] = c < 0.04 ? 1 : 0; }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3(), cam = new THREE.PerspectiveCamera(); const n = [0, 0, 0, 0];
  const put = (k, x, z, r) => { const a = P[k].array, o = n[k] * 4; if (o >= a.length) return; a[o] = x; a[o + 1] = z; a[o + 2] = r; n[k]++; };
  return { patches: n, update(low) {
    const c = ctx.camera, p = c.position; cam.position.copy(p); cam.quaternion.copy(c.quaternion); cam.fov = Math.min(140, c.fov * 1.12 + 6); cam.aspect = c.aspect; cam.near = 0.05; cam.far = 400; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); n.fill(0);
    for (let j = 0; j < NP; j++) for (let i = 0; i < NP; i++) { const x = NEAR.x + i * CELL, z = NEAR.z + j * CELL, k = j * NP + i; box.min.set(x - 0.8, y0[k], z - 0.8); box.max.set(x + CELL + 0.8, y1[k], z + CELL + 0.8); if (!fr.intersectsBox(box)) continue;
      const d = Math.hypot(Math.max(x - p.x, p.x - x - CELL, 0), Math.max(z - p.z, p.z - z - CELL, 0)), r = (i * 7 + j * 13 + (i * j) % 5) % 4; if (d < RL && !low) put(3, x, z, r); if (!empty[k]) put(d < R0 && !low ? 0 : d < R1 ? 1 : 2, x, z, r); }
    for (let k = 0; k < 4; k++) { lods[k].instanceCount = n[k]; P[k].clearUpdateRanges(); P[k].addUpdateRange(0, n[k] * 4); P[k].needsUpdate = true; } } };
}
