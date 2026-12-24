// Terrain: an adaptive crack-free mesh over groundHeight() and one splat shader for the whole map.
import * as THREE from 'three';
import { MeshBVH, CENTER } from 'three-mesh-bvh';
import { LAYOUT as L } from './layout.js';
import { groundHeight, trenchDist } from './heightfield.js';
import { bakeSurface, NEAR, FAR, NOISE_GLSL } from './terrain-surface.js';
import { bakeGround, layerScale } from './terrain-ground.js';

const U = 0.25, ROOT = 128, X0 = -1024, Z0 = -1920, NX = 16, NZ = 19; // lattice unit, root tile, extents
const rect = (x, z, r) => Math.hypot(Math.max(r[0] - x, x - r[1], 0), Math.max(r[2] - z, z - r[3], 0));
/** Wanted edge length at a point, given how far (s) the cell reaches. */
function wanted(x, z, s) {
  const half = s * 0.71; let w = 1 + Math.max(0, rect(x, z, [-84, 102, -134, 66]) - half) * 0.05;
  if (z < 0) w = Math.min(w, 1 + Math.max(0, rect(x, z, [-33, 33, -340, -45]) - half) * 0.08);
  w = Math.min(w, 0.5 + Math.max(0, rect(x, z, [30, 96, -112, -12]) - half) * 0.12);
  const t = z > -100 && z < 10 && x > 10 && x < 110 ? trenchDist(x, z) : 99; if (t < 99) w = Math.min(w, 0.25 + Math.max(0, t - half - 1.4) * 0.5);
  for (const c of L.craters) w = Math.min(w, 0.25 + Math.max(0, Math.hypot(x - c[0], z - c[1]) - half - c[2] * 1.7) * 0.5);
  return w;
}

export function buildMesh() {
  const W = NX * ROOT / U + 1, map = new Map(), pos = [], leaves = [];
  const vert = (i, j) => { const k = j * W + i; let v = map.get(k); if (v === undefined) { v = pos.length / 3; const x = X0 + i * U, z = Z0 + j * U; pos.push(x, groundHeight(x, z), z); map.set(k, v); } return v; };
  const split = (i, j, n, tile) => { const s = n * U; if (n > 1 && s > wanted(X0 + (i + n / 2) * U, Z0 + (j + n / 2) * U, s)) { const h = n / 2; split(i, j, h, tile); split(i + h, j, h, tile); split(i, j + h, h, tile); split(i + h, j + h, h, tile); } else { leaves.push(i, j, n, tile); vert(i, j); vert(i + n, j); vert(i, j + n); vert(i + n, j + n); } };
  const R = ROOT / U; for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) split(a * R, b * R, R, b * NX + a);
  // near tiles stay separate for culling, the rest is grouped into broad sectors
  const group = (t) => { const a = t % NX, b = Math.floor(t / NX), x = X0 + (a + 0.5) * ROOT, z = Z0 + (b + 0.5) * ROOT; if (Math.abs(x) < 128 && z > -384 && z < 128) return `n${a},${b}`; return z < -1150 ? (x < 0 ? 'rl' : 'rr') : z > 128 ? 'back' : Math.abs(x) < 192 ? 'lane' : (x < 0 ? 'l' : 'r') + (z > -500 ? 0 : 1); };
  const idx = {}, edge = [], walk = (i0, j0, i1, j1) => { const n = Math.abs(i1 - i0) + Math.abs(j1 - j0); if (n > 1) { const im = (i0 + i1) / 2, jm = (j0 + j1) / 2, v = map.get(jm * W + im); if (v !== undefined) { walk(i0, j0, im, jm); edge.push(v); walk(im, jm, i1, j1); } } };
  for (let k = 0; k < leaves.length; k += 4) {
    const i = leaves[k], j = leaves[k + 1], n = leaves[k + 2], out = idx[group(leaves[k + 3])] ??= [];
    const a = vert(i, j), b = vert(i, j + n), c = vert(i + n, j + n), d = vert(i + n, j);
    edge.length = 0; edge.push(a); walk(i, j, i, j + n); edge.push(b); walk(i, j + n, i + n, j + n); edge.push(c); walk(i + n, j + n, i + n, j); edge.push(d); walk(i + n, j, i, j);
    if (edge.length === 4) { if ((i / n + j / n) & 1) out.push(a, b, d, b, c, d); else out.push(a, b, c, a, c, d); }
    else { const m = vert(i + n / 2, j + n / 2); for (let e = 0; e < edge.length; e++) out.push(m, edge[e], edge[(e + 1) % edge.length]); }
  }
  const P = new Float32Array(pos), N = new Float32Array(P.length);
  for (const key in idx) { const I = idx[key]; for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  // height lattice (0.5 m) of the walkable window: the grass stands exactly on the mesh, and occlusion comes from it
  const S = NEAR.size * 2 + 1, H = new Float32Array(S * S), i0 = (NEAR.x - X0) / U, j0 = (NEAR.z - Z0) / U;
  for (let k = 0; k < leaves.length; k += 4) {
    const i = leaves[k] - i0, j = leaves[k + 1] - j0, n = leaves[k + 2]; if (i + n < 0 || j + n < 0 || i > (S - 1) * 2 || j > (S - 1) * 2) continue;
    const y = (a, b) => P[map.get((leaves[k + 1] + b) * W + leaves[k] + a) * 3 + 1], h00 = y(0, 0), h10 = y(n, 0), h01 = y(0, n), h11 = y(n, n);
    for (let b = Math.max(0, Math.ceil(j / 2)); b * 2 <= j + n && b < S; b++) for (let a = Math.max(0, Math.ceil(i / 2)); a * 2 <= i + n && a < S; a++) { const u = (a * 2 - i) / n, v = (b * 2 - j) / n; H[b * S + a] = (h00 * (1 - u) + h10 * u) * (1 - v) + (h01 * (1 - u) + h11 * u) * v; }
  }
  const ao = new Float32Array(P.length / 3).fill(1), hAt = (x, z) => { const a = (x - NEAR.x) * 2, b = (z - NEAR.z) * 2, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; return (H[j * S + i] * (1 - u) + H[j * S + i + 1] * u) * (1 - v) + (H[(j + 1) * S + i] * (1 - u) + H[(j + 1) * S + i + 1] * u) * v; };
  for (let i = 0; i < ao.length; i++) { const x = P[i * 3], z = P[i * 3 + 2], y = P[i * 3 + 1]; if (x < 28 || x > 98 || z < -112 || z > -10) continue; let s = 0; for (let k = 0; k < 12; k++) { const r = k < 6 ? 0.8 : 1.9, a = k * 1.047 + (k < 6 ? 0 : 0.5); s += Math.max(0, Math.atan2(hAt(x + Math.cos(a) * r, z + Math.sin(a) * r) - y, r)) / 1.571; } ao[i] = Math.max(0.12, 1 - s / 12 * 1.45); }
  return { P, N, ao, idx, H, S };
}

/** Everything that wants to read the ground in a shader (terrain, grass) shares these uniforms. */
export const groundUniforms = { tA: { value: null }, tB: { value: null }, tAf: { value: null }, tBf: { value: null }, tH: { value: null }, tMask: { value: null }, uTime: { value: 0 }, uWind: { value: new THREE.Vector3(2, 0, 0) }, uWet: { value: 0.35 } };
export const CTRL_GLSL = /* glsl */`
uniform sampler2D tA,tB,tAf,tBf; const vec3 WN=vec3(${NEAR.x}.,${NEAR.z}.,${NEAR.size}.), WF=vec3(${FAR.x}.,${FAR.z}.,${FAR.size}.);
float nearW(vec2 p){vec2 e=min(p-WN.xy,WN.xy+WN.z-p);return smoothstep(0.,6.,min(e.x,e.y));}`;

const FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
varying vec3 vW; varying vec3 vWN; varying float vAo; varying float vZoom;
uniform sampler2DArray gAlb,gNrm; uniform float uTime,uWet;
${CTRL_GLSL}
${NOISE_GLSL}
const vec3 GAVG=vec3(.114,.093,.054);
vec3 gN; float gR,gAO,gWater;
uniform float SC[8];
// one layer at the two detail scales that suit the pixel footprint
void lay(int i,vec2 p,vec2 dx,vec2 dy,float l0,float lf,out vec4 a,out vec4 n){
 float s0=SC[i]*pow(.31,l0);float fi=float(i);
 vec2 o=vec2(fi*.37,fi*.71)+l0*vec2(.13,.41);
 a=textureGrad(gAlb,vec3(p*s0+o,fi),dx*s0,dy*s0);n=textureGrad(gNrm,vec3(p*s0+o,fi),dx*s0,dy*s0);n.xy=n.xy*2.-1.;
 if(lf>.01){float s1=s0*.31;mat2 r=mat2(.8,.6,-.6,.8);vec2 q=r*p*s1+o.yx+.5;vec4 a1=textureGrad(gAlb,vec3(q,fi),r*dx*s1,r*dy*s1),n1=textureGrad(gNrm,vec3(q,fi),r*dx*s1,r*dy*s1);n1.xy=(n1.xy*2.-1.)*r;a=mix(a,a1,lf);n=mix(n,n1,lf);}
}
void tri(int i,vec3 p,vec3 dx,vec3 dy,vec3 N,float side,float l0,float lf,out vec4 a,out vec3 n,out vec2 ra){
 vec4 t; lay(i,p.xz,dx.xz,dy.xz,l0,lf,a,t); n=vec3(t.x,0.,t.y); ra=t.zw;
 if(side>.01){vec4 a2,t2;if(abs(N.x)>abs(N.z)){lay(i,p.zy,dx.zy,dy.zy,l0,lf,a2,t2);t2=vec4(0.,t2.y,t2.x,0.)+vec4(0,0,0,0);}else{lay(i,p.xy,dx.xy,dy.xy,l0,lf,a2,t2);t2=vec4(t2.x,t2.y,0.,0.);}a=mix(a,a2,side);n=mix(n,t2.xyz,side);}
}
void ground(inout vec3 col){
 vec3 N=normalize(vWN),p=vW,dx=dFdx(p),dy=dFdy(p);vec2 x=p.xz;float dist=length(cameraPosition-p)/vZoom;
 float nw=nearW(x);vec4 A,B;vec2 uf=(x-WF.xy)/WF.z,un=(x-WN.xy)/WN.z;vec2 fx=dx.xz,fy=dy.xz;
 A=textureGrad(tAf,uf,fx/WF.z,fy/WF.z);B=textureGrad(tBf,uf,fx/WF.z,fy/WF.z);
 if(nw>0.){A=mix(A,textureGrad(tA,un,fx/WN.z,fy/WN.z),nw);B=mix(B,textureGrad(tB,un,fx/WN.z,fy/WN.z),nw);}
 float mA=tF(x*.31),mB=tF(x*.071+13.),mC=tN(x*1.9);
 float slope=1.-N.y, steep=smoothstep(.16,.34,slope+(mA-.5)*.12);
 float side=smoothstep(.22,.5,slope);
 float far=smoothstep(60.,420.,dist);
 // raw weights
 float w[7];
 float gr=smoothstep(.12,.62,A.b*.86+(mC-.5)*.22), so=A.a, gv=A.r, we=A.g, li=max(B.a,.9*smoothstep(880.,960.,-x.y))*(1.-gv); // the maps end at z=-900
 w[1]=gv; w[5]=so*(1.-gv*.6); w[3]=smoothstep(.34,.72,we)*(1.-gv*.5);
 float rk=steep*smoothstep(330.,520.,-x.y+abs(x.x)*1.2)*smoothstep(.42,.62,mB*.6+mA*.4+steep*.25);
 w[4]=rk; w[6]=li*smoothstep(.35,.6,mA*.6+mB*.5)*.95; w[2]=gr*(1.-w[1])*(1.-w[5])*(1.-w[3]*.8)*(1.-w[6]*.75)*(1.-rk);
 w[0]=max(.02,1.-w[1]-w[2]-w[3]-w[4]-w[5]-w[6]);
 // three strongest layers
 int i0=0,i1=1,i2=2;float m0=-1.,m1=-1.,m2=-1.;
 for(int i=0;i<7;i++){float v=w[i];if(v>m0){m2=m1;i2=i1;m1=m0;i1=i0;m0=v;i0=i;}else if(v>m1){m2=m1;i2=i1;m1=v;i1=i;}else if(v>m2){m2=v;i2=i;}}
 float ld=max(0.,log2(max(dist,1.)/9.))/1.69,l0=min(floor(ld),3.),lf=smoothstep(.35,1.,min(ld-l0,1.));
 vec4 a0,a1=vec4(0),a2=vec4(0);vec3 n0,n1=vec3(0),n2=vec3(0);vec2 r0,r1=vec2(1),r2=vec2(1);
 tri(i0,p,dx,dy,N,side,l0,lf,a0,n0,r0); if(m1>.04)tri(i1,p,dx,dy,N,side,l0,lf,a1,n1,r1); if(m2>.04)tri(i2,p,dx,dy,N,side,l0,lf,a2,n2,r2);
 float h0=a0.a*.7+m0,h1=m1>.04?a1.a*.7+m1:-1.,h2=m2>.04?a2.a*.7+m2:-1.;float hm=max(h0,max(h1,h2))-mix(.16,.5,min(1.,dist/60.));
 vec3 b=max(vec3(h0,h1,h2)-hm,0.);b*=smoothstep(vec3(.0),vec3(.1),vec3(m0,m1-.04,m2-.04));b/=max(b.x+b.y+b.z,1e-4);
 vec4 a=a0*b.x+a1*b.y+a2*b.z;vec3 dn=n0*b.x+n1*b.y+n2*b.z;vec2 ra=r0*b.x+r1*b.y+r2*b.z;
 col=a.rgb*a.rgb;
 float gw=(i0==2?b.x:0.)+(i1==2?b.y:0.)+(i2==2?b.z:0.);
 // meadow colour by place; far away the standing grass is not drawn, so the ground takes over its tone
 vec3 gt=tGrassTint(x);col=mix(col,col*gt/GAVG,gw*.85);col=mix(col,gt*(.36+.4*a.a),gw*smoothstep(25.,110.,dist)*.6);
 col*=mix(1.,.74+.52*mB,.8)*mix(1.,.86+.28*mA,.7);
 col=mix(col,col*vec3(1.05,.98,.9),smoothstep(.4,.7,mB)*.4);
 // water: fills the lows of wet places
 float wetN=clamp(we*1.15+uWet*.45*(1.-gw*.5),0.,1.);float lv=we*1.35-.62-a.a*.42+(mA-.5)*.22;{float fw=max(fwidth(lv)*1.3,.035);lv-=.02;gWater=smoothstep(-fw,fw,lv);}gWater*=smoothstep(.10,.02,slope);
 float damp=clamp(wetN*(1.15-a.a*.5)+smoothstep(-.12,.0,lv)*.5,0.,1.);
 col*=mix(1.,.5,damp);col=mix(col,vec3(.028,.024,.018),gWater*.72);
 gR=mix(clamp(ra.x+(dist>30.?.04:0.),0.,1.),.34,damp*.75);gR=mix(gR,.035,gWater);
 float ns=mix(1.,.55,far)*(1.-gWater);
 vec2 rel=(B.rg*2.-1.)*(1.-smoothstep(25.,90.,dist))*(1.-gWater);
 vec3 rip=vec3(tN(x*7.+uTime*.9)-.5,0.,tN(x*7.+31.-uTime*.8)-.5)*.018*gWater;
 gN=normalize(mix(N,vec3(0,1,0),gWater)+dn*1.15*ns+vec3(-rel.x,0.,-rel.y)*1.5+rip);
 gAO=mix(ra.y,1.,gWater)*vAo;gAO*=1.-.38*gw*(1.-smoothstep(10.,60.,dist))*A.b;
 col*=mix(1.,vAo,.35);col*=1.-.42*li*smoothstep(0.,40.,dist);
}`;

function groundMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.name = 'terrain';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, groundUniforms, { gAlb: { value: tex.alb }, gNrm: { value: tex.nrm }, SC: { value: layerScale() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAo; varying vec3 vW; varying vec3 vWN; varying float vAo; varying float vZoom;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;vWN=normal;vAo=aAo;vZoom=max(1.,projectionMatrix[1][1]/1.376);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', 'ground(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
      // the sky probe has no forest in it: at low angles water must mirror the dark tree line, not the bright horizon
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAO;reflectedLight.indirectSpecular*=mix(gAO,1.,gWater);reflectedLight.directDiffuse*=mix(1.,gAO,.35);\n{vec3 vd=cameraPosition-vW;float vl=length(vd),tl=.10+.13*tN(vec2(atan(vd.x,vd.z)*34.,3.))+.05*tN(vec2(atan(vd.x,vd.z)*150.,9.));reflectedLight.indirectSpecular*=mix(vec3(1.),mix(vec3(.30,.32,.32),vec3(1.),smoothstep(tl-.03,tl+.04,vd.y/vl)),gWater);}');
  };
  return m;
}

export async function buildTerrain(ctx) {
  const T = (ctx.terrainLog = {}); let t0 = performance.now(); const lap = (k) => { const t = performance.now(); T[k] = Math.round(t - t0); t0 = t; };
  const surf = bakeSurface(ctx.renderer); lap('surface');
  const tex = bakeGround(ctx.renderer); lap('ground');
  const { P, N, ao, idx, H, S } = buildMesh(); lap('mesh');
  const tH = new THREE.DataTexture(H, S, S, THREE.RedFormat, THREE.FloatType); tH.needsUpdate = true;
  const U_ = groundUniforms; U_.tA.value = surf.A; U_.tB.value = surf.B; U_.tAf.value = surf.Af; U_.tBf.value = surf.Bf; U_.tH.value = tH;
  const mat = groundMaterial(tex), group = new THREE.Group(); group.name = 'terrain'; ctx.world.root.add(group);
  const pa = new THREE.BufferAttribute(P, 3), na = new THREE.BufferAttribute(N, 3), aa = new THREE.BufferAttribute(ao, 1), base = THREE.Mesh.prototype.raycast;
  ctx.world.surfaceZones = []; // {x0,x1,z0,z1,surface}: builders may declare slabs and floors here
  ctx.world.surfaceAt = (x, z) => { for (const r of ctx.world.surfaceZones) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return r.surface; return surf.surfaceAt(x, z); };
  ctx.world.groundSample = surf.sample; let tris = 0; const idle = [];
  for (const key in idx) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('aAo', aa); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx[key]), 1)); tris += idx[key].length / 3;
    const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of idx[key]) b.expandByPoint(v.fromArray(P, i * 3)); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
    // near tiles get their BVH now, the far sectors when idle (or on the first ray that needs them)
    const bvh = () => { if (g.boundsTree?.lazy) g.boundsTree = new MeshBVH(g, { strategy: CENTER, maxLeafSize: 8, setBoundingBox: false }); }; g.boundsTree = { lazy: true }; if (key[0] === 'n') bvh(); else idle.push(bvh);
    const m = new THREE.Mesh(g, mat); m.name = 'terrain:' + key; m.receiveShadow = true; m.matrixAutoUpdate = false;
    // the registry reads userData.surface right after the hit, so it is refreshed for the point that was struck
    m.raycast = function (rc, hits) { if (g.boundsTree.lazy) { if (!rc.ray.intersectsBox(b)) return; bvh(); } const n = hits.length; base.call(this, rc, hits); if (hits.length > n) { let h = hits[n]; for (let i = n + 1; i < hits.length; i++) if (hits[i].distance < h.distance) h = hits[i]; this.userData.surface = surf.surfaceAt(h.point.x, h.point.z); } };
    group.add(m); ctx.world.addShootable(m, { surface: 'dirt' });
  }
  // only what can shade something casts: berms, trench, craters (a caster-only layer, see sky-shadow.js)
  let casters = 0; const castMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), casts = new THREE.Group(); casts.name = 'terrain-caster'; group.add(casts);
  const bins = new Map(); for (const key in idx) { if (key[0] !== 'n') continue; const I = idx[key]; for (let k = 0; k < I.length; k += 3) { const x = P[I[k] * 3], z = P[I[k] * 3 + 2]; if ((z < -52 && z > -200 && Math.abs(Math.abs(x) - L.sideBerms.x) < 8) || trenchDist(x, z) < 3.6 || L.craters.some((c) => Math.abs(x - c[0]) < c[2] * 1.6 && Math.abs(z - c[1]) < c[2] * 1.6)) { const q = Math.floor(x / 48) * 1000 + Math.floor(z / 48); let l = bins.get(q); if (!l) bins.set(q, (l = [])); l.push(I[k], I[k + 1], I[k + 2]); } } }
  // small tiles with their own bounds, so every cascade draws only what falls into it
  for (const I of bins.values()) { const g = new THREE.BufferGeometry(), b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of I) b.expandByPoint(v.fromArray(P, i * 3)); g.setAttribute('position', pa); g.setIndex(I); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, castMat); m.castShadow = true; m.matrixAutoUpdate = false; m.layers.set(5); m.raycast = () => {}; casts.add(m); casters += I.length / 3; } T.cast = casters;
  const later = globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 60)), next = () => { idle.shift()?.(); if (idle.length) later(next); }; setTimeout(() => later(next), 3000);
  lap('bvh'); T.tris = tris; T.verts = P.length / 3; T.chunks = group.children.length;
  ctx.world.onUpdate(() => { U_.uTime.value = ctx.time; const w = ctx.env?.windAt?.(ctx.camera.position, ctx.time); if (w) U_.uWind.value.copy(w); });
}
