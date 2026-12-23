// The forest beyond the mesh trees. Every tree model is rendered from four sides into one atlas (colour + coverage, and normals + occlusion);
// far hills use wide cards that each carry a whole stand. Quads turn to the camera and are lit with the baked normals.
import * as THREE from 'three';
import { rng } from '../core/math.js';
import { fullscreen } from './terrain-surface.js';

const SIZE = 4096, TW = 372, TH = 744, VIEWS = 4, SW = 1023, SH = 512, STANDS = 8, SS = 3, STAND_H = 23, FADE = 7;
/** model index -> atlas column; snags have none and stay meshes */
export const COLUMN = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 10: 8, 11: 9, 12: 10 };
export const STAND = { count: STANDS, height: STAND_H, width: STAND_H * 2, first: 20 };

/** softA: crisp edges when magnified, true coverage when minified, so crowns thin out with distance instead of closing into blobs */
export const SOFT_GLSL = /* glsl */`
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float softA(float a,vec2 x,vec2 y){float l=.5*log2(max(max(dot(x,x),dot(y,y)),1e-8));return mix(clamp((a-.42)/max(fwidth(a),.02)+.5,0.,1.),smoothstep(.06,.8,a),smoothstep(0.,1.6,l));}
float erode(float a,float k){return k>=1.?a:clamp((a-1.+k)/max(k,.01),0.,1.);} // fade by thinning the crown out, not by halftone
float a2c(float a){if(a<.08)discard;return a;} // the hardware dithers coverage by itself, more noise on top gives a halftone
// handover: the impostor fades in under the mesh first, then the mesh fades out, so nothing turns see-through
float lodFade(float d,float lod){return clamp((lod-d)/${FADE}.,0.,1.);}`;

const tileRect = (i) => (i >= STAND.first ? [((i - 20) % 4) * SW, VIEWS * TH + Math.floor((i - 20) / 4) * SH, SW, SH] : null);

export function bakeForest(renderer, trees, tex) {
  const o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false }, A = new THREE.WebGLRenderTarget(SIZE, SIZE, { ...o, anisotropy: 4 }), N = new THREE.WebGLRenderTarget(SIZE / 2, SIZE / 2, o);
  const tw = SW * SS, th = TH * SS, tmp = new THREE.WebGLRenderTarget(tw, th, { count: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapNearestFilter });
  // stochastic alpha: averaged over the supersamples it gives the true coverage of the needles
  const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { map: { value: tex } }, vertexShader: 'in vec3 position,normal;in vec2 uv;in vec4 aTint;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;out vec4 t;out vec2 u;out vec3 n;void main(){t=aTint;u=uv;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}',
    fragmentShader: 'precision highp float;uniform sampler2D map;in vec4 t;in vec2 u;in vec3 n;layout(location=0) out vec4 o;layout(location=1) out vec4 o1;float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}void main(){vec4 x=texture(map,u);if(t.a>.28&&x.a<max(.03,h(gl_FragCoord.xy+floor(gl_FragCoord.z*4096.))*.92))discard;o=vec4(pow(pow(x.rgb,vec3(2.2))*t.rgb,vec3(1./2.2)),1.);o1=vec4(normalize(n)*.5+.5,clamp(t.r,.35,1.));}' });
  const down = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { c: { value: tmp.textures[0] }, n: { value: tmp.textures[1] }, org: { value: new THREE.Vector2() }, ss: { value: SS }, mode: { value: 0 } }, vertexShader: 'in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `precision highp float;uniform sampler2D c,n;uniform vec2 org;uniform int ss,mode;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy-org)*ss;vec4 C=vec4(0),N=vec4(0);for(int y=0;y<ss;y++)for(int x=0;x<ss;x++){C+=texelFetch(c,p+ivec2(x,y),0);N+=texelFetch(n,p+ivec2(x,y),0);}float cov=C.a/float(ss*ss);
 // bleed the nearest colour outwards: no rims in the mip levels
 if(C.a<.5)for(float l=2.;l<11.;l++){vec2 u=(vec2(p)+float(ss)*.5)/vec2(${tw}.,${th}.);C=textureLod(c,u,l);if(C.a>.02){N=textureLod(n,u,l);break;}}
 C.a=max(C.a,1e-3);o=mode==0?vec4(C.rgb/C.a,cov):N/C.a;}` });
  const sc = new THREE.Scene(), pool = Array.from({ length: 24 }, () => { const m = new THREE.Mesh(trees[0].geometry, mat); m.frustumCulled = false; sc.add(m); return m; }), cam = new THREE.OrthographicCamera(), pass = fullscreen(renderer, down);
  const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), ac = renderer.autoClear, prev = renderer.getRenderTarget(), se = renderer.shadowMap.enabled; renderer.autoClear = false; renderer.shadowMap.enabled = false; renderer.setClearColor(0, 0);
  A.scissorTest = N.scissorTest = true; A.texture.mipmapsAutoUpdate = N.texture.mipmapsAutoUpdate = false; tmp.depthBuffer = true;
  const shoot = (x, y, w, h, F, last) => { // F = height of the frame in metres
    const W = F * w / h; Object.assign(cam, { left: -W / 2, right: W / 2, top: F, bottom: 0, near: -60, far: 60 }); cam.updateProjectionMatrix(); tmp.viewport.set(0, 0, w * SS, h * SS); renderer.setRenderTarget(tmp); renderer.clear(); renderer.render(sc, cam);
    for (const [rt, k] of [[A, 1], [N, 2]]) { rt.viewport.set(x / k, y / k, w / k, h / k); rt.scissor.copy(rt.viewport); down.uniforms.org.value.set(Math.floor(x / k), Math.floor(y / k)); down.uniforms.ss.value = SS * k; down.uniforms.mode.value = k - 1; if (last) rt.texture.mipmapsAutoUpdate = true; pass(rt); } };
  const frame = {}; for (const m of pool) m.visible = false; pool[0].visible = true;
  for (const k in COLUMN) { const g = trees[k].geometry, p = g.attributes.position; let R = 0; for (let i = 0; i < p.count; i++) R = Math.max(R, Math.hypot(p.getX(i), p.getZ(i))); const F = frame[k] = Math.max(trees[k].H, R * 4.06); pool[0].geometry = g; for (let v = 0; v < VIEWS; v++) { pool[0].rotation.y = v * Math.PI / 2; shoot(COLUMN[k] * TW, v * TH, TW, TH, F); } }
  // stands: pine, mixed, birch
  const r = rng(808); for (let i = 0; i < STANDS; i++) {
    const kinds = i < 3 ? [3, 4, 5, 12, 3, 4, 12, 0] : i < 6 ? [3, 4, 12, 0, 1, 2, 5] : [0, 1, 2, 0, 2, 1, 4]; pool.forEach((m, j) => { m.visible = true; const low = j > 16, k = low ? r.pick([6, 7, 11, 6]) : r.pick(kinds), s = low ? r.range(0.7, 1.4) : r.range(0.72, 1.03); m.geometry = trees[k].geometry; m.scale.setScalar(s); m.rotation.y = r() * 6.28; const e = 17.5; m.position.set(low ? r.range(-20, 20) : -e + 2 * e * (j + r.range(-0.3, 1.3)) / 17, low ? -0.2 : r.range(-2.2, -0.1), r.range(-12, 12)); });
    const [x, y, w, h] = tileRect(20 + i); shoot(x, y, w, h, STAND_H, i === STANDS - 1); }
  renderer.setRenderTarget(prev); renderer.setClearColor(cc, ca); renderer.autoClear = ac; renderer.shadowMap.enabled = se; tmp.dispose(); mat.dispose(); down.dispose(); A.texture.name = 'forest'; N.texture.name = 'forest-n';
  return { map: A.texture, nrm: N.texture, frame };
}

/** quad facing f (horizontal unit vector); aVar = column, yaw, lod distance, depth inside the forest */
const QUAD = /* glsl */`
 vec3 rgt=vec3(f.z,0.,-f.x);float st=step(19.5,aVar.x),mir=st>.5&&aVar.y>3.14?-1.:1.;vec3 transformed=aPos.xyz+(rgt*position.x*mix(.5,2.,st)+vec3(0.,position.y,0.))*aPos.w;
 vL=vec2(.5+mir*position.x*.99,position.y*.994+.003);vK=st>.5?0.:(aVar.y-atan(f.x,f.z))/1.570796;
 vR=st>.5?vec4(mod(aVar.x-20.,4.)*${SW}.,${VIEWS * TH}.+floor((aVar.x-20.)*.25)*${SH}.,${SW}.,${SH}.)/${SIZE}.:vec4(aVar.x*${TW}.,0.,${TW}.,${TH}.)/${SIZE}.;`;
const VARY = 'varying vec2 vL; varying vec4 vR; varying float vK;', ATTR = 'attribute vec4 aPos; attribute vec4 aVar;';
const FETCH = /* glsl */`float vw=mod(floor(vK+.5+(ign(gl_FragCoord.yx+11.)-.5)*.3),4.);vec2 iuv=vR.xy+vec2(0.,vw*${TH}./${SIZE}.)+vL*vR.zw,gx=dFdx(vL*vR.zw),gy=dFdy(vL*vR.zw);`;

export function forestMaterial(atlas) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, alphaToCoverage: true }); m.name = 'impostors'; m.customProgramCacheKey = () => 'veg-imp2';
  m.onBeforeCompile = (s) => {
    s.uniforms.iTex = { value: atlas.map }; s.uniforms.iNrm = { value: atlas.nrm };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${ATTR} attribute vec3 aTone; ${VARY} varying vec3 vT; varying vec4 vF; varying float vShade;`)
      .replace('#include <beginnormal_vertex>', `vec3 f=cameraPosition-aPos.xyz;f.y=0.;float dist=length(f);f=normalize(f+vec3(1e-4,0.,0.));vec3 objectNormal=f;${QUAD}
 float keep=clamp((aVar.z-${FADE}.-dist)/${FADE}.,0.,1.);if(keep>=1.)transformed=vec3(0.,-500.,0.);vF=vec4(f.x,f.z,keep,mir);vT=aTone*mix(mix(.95,.5,aVar.w),1.,smoothstep(0.,mix(.2,.62,aVar.w),position.y));
 // neighbours shade the crowns: the mesh trees get this from the shadow map
 vShade=mix(.85,.45,aVar.w)+.35*position.y*aVar.w;`).replace('#include <begin_vertex>', '');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D iTex,iNrm; ${VARY} varying vec3 vT; varying vec4 vF; varying float vShade;\n${SOFT_GLSL}`)
      .replace('#include <map_fragment>', `${FETCH}vec4 tx=textureGrad(iTex,iuv,gx,gy);diffuseColor=vec4(pow(tx.rgb,vec3(2.2))*vT,a2c(erode(softA(tx.a,gx*${SIZE}.,gy*${SIZE}.),1.-vF.z)));`)
      .replace('#include <normal_fragment_maps>', 'vec4 nx=textureGrad(iNrm,iuv,gx,gy);vec3 ln=nx.xyz*2.-1.;ln.x*=vF.w;normal=normalize((viewMatrix*vec4(vec3(vF.y,0.,-vF.x)*ln.x+vec3(0.,ln.y,0.)+vec3(vF.x,0.,vF.y)*ln.z,0.)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=nx.a;reflectedLight.directDiffuse*=nx.a*vShade;reflectedLight.indirectSpecular*=.25*nx.a;reflectedLight.directSpecular*=.4*vShade;');
  };
  return m;
}
const corners = new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3);
/** one draw per list; list items: {x,y,z,size,col,yaw,lod,deep,tone} */
function quads(list, tone) {
  const n = list.length, g = new THREE.InstancedBufferGeometry(), p = new Float32Array(n * 4), v = new Float32Array(n * 4), c = new Float32Array(n * 3), box = new THREE.Box3(), q = new THREE.Vector3();
  list.forEach((t, i) => { p.set([t.x, t.y, t.z, t.size], i * 4); v.set([t.col, t.yaw, t.lod, t.deep], i * 4); c.set(t.tone, i * 3); const w = t.size * (t.col >= 20 ? 1 : 0.25); box.expandByPoint(q.set(t.x - w, t.y, t.z - w)); box.expandByPoint(q.set(t.x + w, t.y + t.size, t.z + w)); });
  g.setAttribute('position', corners); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aPos', new THREE.InstancedBufferAttribute(p, 4)); g.setAttribute('aVar', new THREE.InstancedBufferAttribute(v, 4)); if (tone) g.setAttribute('aTone', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = n; g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return g;
}
/** Sectors round the range, two depths, near trees first in every draw so that depth testing pays off. */
export function buildForest(list, atlas, root, cx, cz) {
  const mat = forestMaterial(atlas), bins = new Map(), SECT = 12; for (const t of list) { t.r = Math.hypot(t.x - cx, t.z - cz); const s = Math.floor((Math.atan2(t.x - cx, t.z - cz) / 6.28319 + 0.5) * SECT * 0.99999), ring = t.col >= 20 ? 2 : t.r < 260 ? 0 : 1, k = ring * SECT + s; if (!bins.has(k)) bins.set(k, []); bins.get(k).push(t); }
  const grp = new THREE.Group(); grp.name = 'forest'; for (const k of [...bins.keys()].sort((a, b) => a - b)) { const l = bins.get(k).sort((a, b) => a.r - b.r), m = new THREE.Mesh(quads(l, true), mat); m.renderOrder = 1; m.matrixAutoUpdate = false; m.raycast = () => {}; m.name = 'forest' + k; grp.add(m); } root.add(grp); return grp;
}
/** Tree shadows: one quad per near tree turned to the sun with the same silhouette; drawn only into the shadow maps (layer 5, see sky-shadow.js). */
export function buildTreeShadows(list, atlas, root, sunDir) {
  const dm = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), uSun = { value: sunDir }; dm.customProgramCacheKey = () => 'veg-treeshadow2';
  dm.onBeforeCompile = (p) => { p.uniforms.uSun = uSun; p.uniforms.iTex = { value: atlas.map }; p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>\n${ATTR} ${VARY} uniform vec3 uSun;`).replace('#include <begin_vertex>', `vec3 f=normalize(vec3(uSun.x+1e-4,0.,uSun.z));${QUAD}`);
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D iTex; ${VARY}\n${SOFT_GLSL}`).replace('#include <map_fragment>', `{${FETCH}if(textureGrad(iTex,iuv,gx,gy).a<.12+.6*ign(gl_FragCoord.xy))discard;}`); };
  const bins = new Map(); for (const t of list) { const k = Math.floor(t.x / 64) + ',' + Math.floor(t.z / 64); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(t); }
  const grp = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); grp.name = 'forest-shadow'; for (const l of bins.values()) { const m = new THREE.Mesh(quads(l, false), mat); m.customDepthMaterial = dm; m.castShadow = true; m.layers.set(5); m.matrixAutoUpdate = false; m.raycast = () => {}; grp.add(m); } root.add(grp); return grp;
}
