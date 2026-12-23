// What the ground is made of, everywhere. One GPU bake produces the control maps used by the terrain shader and by the
// grass shader; a small read-back of the same bake answers surfaceAt() on the CPU, so feet, bullets and eyes always agree.
import * as THREE from 'three';
import { LAYOUT as L } from './layout.js';
import { fbm2, smooth, invLerp } from '../core/math.js';

/** Windows of the control maps: near = everything you can walk on (12.5 cm/px), far = the long lane and the hills (1 m/px). */
export const NEAR = { x: -112, z: -160, size: 256 }, FAR = { x: -512, z: -900, size: 1024 };

/** Centre lines. type 0 = two-rut dirt road, 1 = faint vehicle track, 2 = foot path. */
export const PATHS = [
  { type: 0, pts: [[22, 40], [27, 30], [28.5, 18], [29.5, 6], [34, -3], [43, -8], [54, -9.5], [64, -10], [74, -11.5], [80, -18], [81, -28], [77, -37], [75.5, -46], [76, -56], [81, -63], [92, -66]] },
  { type: 0, pts: [[-44, 33], [-28, 31], [-8, 33], [10, 36], [22, 40], [40, 45], [60, 58], [74, 84], [82, 130]] },
  { type: 0, pts: [[28.5, 14], [23, 5], [20.6, -8], [19.6, -28], [17.6, -52], [16.6, -90], [17, -140], [16.4, -200], [16.8, -262], [15.5, -330], [11, -400], [13, -470], [6, -560], [9, -640], [1, -730], [-4, -812]] },
  { type: 1, pts: [[-21, 9], [-21.5, -8], [-20, -30], [-17.4, -58], [-16.6, -110], [-17, -180], [-15.8, -250], [-16.6, -312], [-9, -392], [-14, -450]] },
  { type: 1, pts: [[-17, -122], [-6, -129], [8, -125], [16.6, -128]] },
  { type: 1, pts: [[74, -11.5], [86, -8], [94, 4], [90, 22], [72, 30], [48, 34], [22, 40]] },
  { type: 1, pts: [[40, -78], [55, -76], [68, -82], [78, -80], [92, -84]] },
  { type: 1, pts: [[-44, 33], [-58, 24], [-68, 6], [-70, -20], [-68, -54], [-52, -62], [-30, -58], [-20, -46]] },
  { type: 2, pts: [[-12, 6], [-20, 1], [-24, -12], [-27, -26], [-29, -32], [-32, -32]] },
  { type: 2, pts: [[14, 6], [26, -4], [33, -14], [35.5, -21]] },
  { type: 2, pts: [[-14, -8], [-4, -10.5], [6, -9.8], [15, -10.5]] },
  { type: 2, pts: [[-15, -26], [-6, -25.2], [5, -27], [14, -31]] },
  { type: 2, pts: [[-11, 1], [-10.6, -12], [-11.5, -26]] }, { type: 2, pts: [[0, 1], [0.6, -14], [-0.6, -30], [1, -50]] }, { type: 2, pts: [[10.8, 1], [10.6, -10], [12, -18], [12, -33]] },
  { type: 2, pts: [[47, -9], [50, -20], [56, -32], [60, -48], [58, -56]] },
  { type: 2, pts: [[84, -72], [87, -80], [80, -92], [66, -96], [52, -92], [40, -84], [34, -70], [37, -50], [36, -24]] },
  { type: 2, pts: [[0, 8], [-3, 18], [-8, 32]] }, { type: 2, pts: [[-32, -46], [-27, -40], [-29, -32]] },
];
/** Spots where bullets keep landing: x, z, half-size x, half-size z, strength. */
const CHEWED = [
  [-10.7, -9.2, 4, 1.2, 0.6], [-10.7, -13, 4.4, 1.6, 0.6], [-10.7, -18, 4.6, 2, 0.75], [-10.7, -29.5, 5.4, 3.4, 1], [0, -14, 4.5, 2, 0.5], [0, -27, 5.6, 4, 0.7], [0, -46, 6, 7, 0.75], [11, -19, 4.6, 3.6, 0.8], [12, -39, 6, 3.5, 0.75],
  [0, -53, 15, 2.6, 0.75], [0, -78, 15, 2.8, 0.75], [0, -103.5, 15, 3, 0.8], [0, -154, 15, 3.4, 0.8], [0, -204.5, 15, 4, 0.85], [0, -255, 15, 4.5, 0.85], [0, -306, 15, 6, 0.9],
  [-10, -406, 18, 6, 0.8], [10, -407, 18, 6, 0.8], [0, -508, 26, 7, 0.9], [0, -609, 28, 8, 0.9], [0, -810, 30, 10, 0.95],
];

/** 0..1: how much this place wants to be forest. Hills to the sides, the slope behind the base, the closed forest of the ridge behind the last gongs. */
export function forestDensity(x, z) {
  const ax = Math.abs(x), edge = fbm2(x * 0.021, z * 0.021, 3, 51) * 26, lane = smooth(invLerp(46, 88, ax + edge * 0.7));
  let d = smooth(invLerp(112, 150, ax + edge)); d = Math.max(d, smooth(invLerp(74, 104, z + edge * 0.6)));
  d = Math.max(d, 0.75 * lane * smooth(invLerp(345, 440, -z + edge)));
  d = Math.max(d, 0.96 * smooth(invLerp(885, 985, -z + edge)));
  const glade = smooth(invLerp(0.24, 0.42, fbm2(x * 0.013 + 7, z * 0.013, 3, 77)));
  if (-z > 830 && -z < 925 && ax < 40) d = Math.min(d, 0.22); else if (ax < 44 && z < 70 && -z <= 830) d = 0;
  return d * (1 - glade * 0.85);
}

export const NOISE_GLSL = /* glsl */`
float tH1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 tH2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec4 tH4(vec2 p){vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
float tN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(tH1(i),tH1(i+vec2(1,0)),f.x),mix(tH1(i+vec2(0,1)),tH1(i+vec2(1,1)),f.x),f.y);}
float tF(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*tN(p);p=mat2(1.62,1.17,-1.17,1.62)*p+17.3;a*=.5;}return s/.9375;}
// Autumn grass colour by place (linear). The terrain and the blades share it, so far ground and near grass are one meadow.
vec3 tGrassTint(vec2 p){float a=tN(p*.043+3.1),b=tN(p*.017+40.),c=tN(p*.31);
 vec3 straw=vec3(.262,.212,.128),olive=vec3(.136,.140,.070),russet=vec3(.196,.140,.082);
 return mix(mix(straw,olive,smoothstep(.42,.86,a*.7+c*.3)),russet,smoothstep(.6,.9,b*.75+c*.25)*.6)*(.78+.44*tN(p*.13+9.));}
`;

const segs = []; {
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  for (const { type, pts } of PATHS) {
    const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))], out = []; let len = 0;
    for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(P(i + 1)[0] - P(i)[0], P(i + 1)[1] - P(i)[1]), n = Math.max(1, Math.min(5, Math.round(l / 6))); for (let k = 0; k < n; k++) out.push([0, 1].map((c) => cr(P(i - 1)[c], P(i)[c], P(i + 1)[c], P(i + 2)[c], k / n))); }
    out.push(pts.at(-1));
    for (let i = 1; i < out.length; i++) { const [a, b] = [out[i - 1], out[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push([a[0], a[1], b[0], b[1], type, len, l, 0]); len += l; }
  }
}

const BAKE = /* glsl */`
precision highp float; precision highp sampler2D;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; in vec2 vUv;
uniform vec4 win; uniform sampler2D segT; uniform vec4 craters[${L.craters.length}]; uniform vec2 trench[${L.trench.path.length}]; uniform vec4 chewA[${CHEWED.length}]; uniform float chewK[${CHEWED.length}]; uniform float px;
${NOISE_GLSL}
float box(vec2 p,vec4 r){vec2 d=max(r.xz-p,p-r.yw);return length(max(d,0.))+min(max(d.x,d.y),0.);}
float ss(float a,float b,float x){return smoothstep(a,b,x);}
float rut(float d,float w,float g){float a=(d-g)/w;return exp(-a*a);}
void main(){
 vec2 p=win.xy+vUv*win.zw, q=p+(vec2(tF(p*.23),tF(p*.23+31.))-.5)*1.5, q2=p+(vec2(tF(p*.09+5.),tF(p*.09+71.))-.5)*7.;
 float n1=tF(p*.12),n2=tF(p*.55+11.),n3=tF(p*2.1+5.),n4=tF(p*.035+20.); float ax=abs(p.x),d=-p.y;
 vec3 D=vec3(99.); vec2 dir0=vec2(0),dir1=vec2(0); float s0=0.,s1=0.;
 vec2 qp=p+(vec2(tN(p*.35),tN(p*.35+9.))-.5)*.5;
 for(int i=0;i<${segs.length};i++){vec4 s=texelFetch(segT,ivec2(i,0),0);vec2 e=s.zw-s.xy,r=qp-s.xy;if(any(greaterThan(abs(qp-(s.xy+s.zw)*.5),abs(e)*.5+6.)))continue;vec4 m=texelFetch(segT,ivec2(i,1),0);float t=clamp(dot(r,e)/dot(e,e),0.,1.);vec2 v=r-e*t;float l=length(v);
  if(m.x<.5){if(l<D.x){D.x=l;dir0=v/max(l,1e-4);s0=m.y+t*m.z;}}else if(m.x<1.5){if(l<D.y){D.y=l;dir1=v/max(l,1e-4);s1=m.y+t*m.z;}}else D.z=min(D.z,l);}
 float dirt=0.,gravel=0.,wet=0.,fresh=0.,cover=1.,gh=.5,litter=0.;
 // meadow
 cover=mix(.72,1.,ss(.3,.6,n1)); gh=mix(.3,.74,ss(.3,.75,n4*.6+n1*.4));
 wet=ss(.62,.8,n4)*.35;
 // the firing range floor: mown, thin, trodden near the line
 float inR=1.-ss(17.5,22.,ax+(n2-.5)*2.), nearR=(1.-ss(20.,75.,d))*inR;
 gh=mix(gh,mix(.10,.2,ss(20.,260.,d))*(.7+.6*n1),inR*(1.-ss(360.,470.,d)));
 cover=mix(cover,ss(.30,.52,n1*.5+n2*.5)*.95,inR); cover=mix(cover,cover*ss(.30,.56,n2*.7+n3*.3),nearR);
 // side berms: grassed tops, raw soil on the inner faces
 float bz=ss(50.,66.,d)*(1.-ss(322.,340.,d)), inner=ss(18.6,20.5,ax)*(1.-ss(23.2,25.,ax+(n2-.5)*2.))*bz, bermT=ss(23.,25.,ax)*(1.-ss(29.,33.,ax))*bz;
 fresh=max(fresh,inner*ss(.38,.62,n1*.5+n2*.5)*.9); cover*=1.-inner*.72; gh=mix(gh,.42,bermT);
 // battlefield: churned
 float bf=1.-ss(-3.,9.,box(q2,vec4(${L.battlefield.x[0]}.,${L.battlefield.x[1]}.,${L.battlefield.z[0]}.,-14.)));
 float churn=bf*ss(.45,.62,n1*.6+n2*.4); cover*=1.-churn*.95; cover*=1.-bf*.2; gh=mix(gh,gh*.75,bf); wet=max(wet,churn*ss(.46,.66,n4*.5+n2*.5)*.76); fresh=max(fresh,churn*ss(.5,.7,n3*.5+n2*.5)*.5);
 for(int i=0;i<${L.craters.length};i++){vec4 c=craters[i];float r=length(p-c.xy)*(1.+(n2-.5)*.35)/c.z;if(r>3.)continue;float k=1.-ss(1.25,2.1,r+(n3-.5)*.9);cover*=1.-k;fresh=max(fresh,k*(.75+.25*n3));float b=1.-ss(.3,.62,r);wet=max(wet,b*1.05);fresh*=1.-b*.6;}
 float td=99.;for(int i=1;i<${L.trench.path.length};i++){vec2 a=trench[i-1],e=trench[i]-a,r=p-a;td=min(td,length(r-e*clamp(dot(r,e)/dot(e,e),0.,1.)));}
 {float k=1.-ss(2.4,4.2,td+(n2-.5)*2.4);cover*=1.-k;fresh=max(fresh,k*ss(.8,1.4,td));float b=1.-ss(.55,1.,td);wet=max(wet,b*mix(.5,.95,ss(.42,.6,n2)));}
 // chewed ground behind the targets
 for(int i=0;i<${CHEWED.length};i++){vec4 c=chewA[i];vec2 r=(p-c.xy)/c.zw;float m=dot(r,r);if(m>5.)continue;float g=exp(-m*1.1)*chewK[i];
  vec2 cell=floor(p*1.7),h=tH2(cell+float(i));float sp=1.-ss(.1,.42,length(fract(p*1.7)-.25-h*.5)*(1.+.8*n3));float k=clamp(sp*step(tH1(cell+7.),g*1.15)+ss(.5,.95,g*(.55+.9*n2)),0.,1.);fresh=max(fresh,k*.95);cover*=1.-min(1.,k+g*.45);}
 // graded pads
 float pad=1.-ss(-.8,1.2,box(q,vec4(-19.,19.,-1.6,9.5))); float base=1.-ss(-3.,2.5,box(q2,vec4(${L.base.x[0]}.,${L.base.x[1]}.,8.,${L.base.z[1]}.))); float kh=1.-ss(-.8,2.2,box(q,vec4(${L.killhouse.x[0]-3}.,${L.killhouse.x[1]+4}.,${L.killhouse.z[0]-3}.,${L.killhouse.z[1]+3}.)));
 float bg=base*ss(.32,.5,n1*.6+n2*.4); gravel=max(max(pad*mix(.8,1.,n2),bg),kh*ss(.36,.56,n1*.45+n2*.55)); cover*=(1.-pad)*(1.-base*.97)*(1.-kh*.97);
 wet=max(wet*(1.-max(pad,kh)),(base*(1.-bg)*.52+base*ss(.64,.76,n1)*.74)*(1.-pad)); fresh*=1.-max(pad,max(base,kh));
 // feet: along the shooting lanes and the paths
 float wear=1.-ss(.22,.75,D.z+(n3-.5)*.5); for(int i=0;i<8;i++){float lx=-12.6+3.6*float(i);wear=max(wear,(1.-ss(.25,.95,abs(p.x-lx+(n1-.5)*.8)+(n3-.5)*.5))*(1.-ss(9.,30.,d+(n2-.5)*14.))*ss(-2.,1.,d)*.9);}
 wear=max(wear,(1.-ss(2.,5.5,d+(n2-.5)*3.))*ss(-1.,1.,d)*inR); cover*=1.-wear; wet=max(wet,wear*ss(.5,.68,n2)*.62*(1.-pad)); gravel*=1.-wear*.35*(1.-pad);
 // wheels
 float relief=0.; vec2 rn=vec2(0);
 {float w=1.-ss(1.7,2.7,D.x+(n2-.5)*1.3), r=rut(D.x,.24,.86), g=(1.-ss(.15,.45,abs(D.x)+(n3-.5)*.4))*ss(.4,.6,n2);
  cover*=1.-w*(1.-g*.8); gh=mix(gh,.12,w); fresh*=1.-w*.8; gravel=max(gravel*(1.-r*.7),w*(1.-r)*ss(.36,.58,n1*.5+n2*.5)*.85); wet=max(wet*(1.-w*(1.-r)*.6),r*mix(.42,1.04,ss(.46,.62,tF(p*.16+vec2(3.,8.)))));
  float e=.05; relief=(rut(D.x+e,.2,.86)-rut(D.x-e,.2,.86))-.55*(rut(D.x+e,.13,1.25)-rut(D.x-e,.13,1.25))-.55*(rut(D.x+e,.13,.47)-rut(D.x-e,.13,.47)); rn+=dir0*relief*.9*(1.-ss(40.,300.,px*0.));}
 {float r=rut(D.y,.2,.84)*ss(.25,.5,n1*.5+n2*.5); cover*=1.-r*.92; gh=mix(gh,gh*.5,1.-ss(1.2,1.8,D.y)); wet=max(wet,r*mix(.35,.95,ss(.45,.62,tF(p*.14+50.)))); float e=.05;rn+=dir1*(rut(D.y+e,.18,.84)-rut(D.y-e,.18,.84))*.6*ss(.25,.5,n1*.5+n2*.5);}
 // forest floor
 {float e=(tF(p*.021)-.5)*40.; litter=max(ss(108.,140.,ax+e),ss(72.,96.,p.y+e*.6)); litter=max(litter,ss(50.,90.,ax+e*.6)*ss(345.,420.,d)); litter=max(litter,.9*ss(870.,960.,d)); litter*=1.-ss(.62,.8,n4)*.6;
  cover*=1.-litter*.6; gh=mix(gh,.45,litter);}
 cover*=mix(1.,.9,n3);
 oA=vec4(gravel,wet,cover,fresh); oB=vec4(rn*.5+.5,clamp(gh,0.,1.),litter);
}`;

/** Bakes the maps. Returns {A,B,Af,Bf} textures (near and far) and surfaceAt(x,z). */
export function bakeSurface(renderer) {
  const n = segs.length, d = new Float32Array(n * 8); segs.forEach((s, i) => { d.set(s.slice(0, 4), i * 4); d.set(s.slice(4), (n + i) * 4); });
  const segT = new THREE.DataTexture(d, n, 2, THREE.RGBAFormat, THREE.FloatType); segT.needsUpdate = true;
  const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'in vec3 position; out vec2 vUv; void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: BAKE,
    uniforms: { win: { value: new THREE.Vector4() }, px: { value: 0 }, segT: { value: segT }, craters: { value: L.craters.map((c) => new THREE.Vector4(...c)) }, trench: { value: L.trench.path.map((c) => new THREE.Vector2(...c)) }, chewA: { value: CHEWED.map((c) => new THREE.Vector4(c[0], c[1], c[2], c[3])) }, chewK: { value: CHEWED.map((c) => c[4]) } } });
  const run = fullscreen(renderer, mat);
  const pass = (w, size, mips) => { const rt = new THREE.WebGLRenderTarget(size, size, { count: 2, depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter, magFilter: mips ? THREE.LinearFilter : THREE.NearestFilter, anisotropy: 8 }); mat.uniforms.win.value.set(w.x, w.z, w.size, w.size); run(rt); return rt; };
  const near = pass(NEAR, 2048, true), far = pass(FAR, 1024, true);
  const R = 512, read = (w) => { const rt = pass(w, R, false), a = new Uint8Array(R * R * 4); renderer.readRenderTargetPixels(rt, 0, 0, R, R, a); const b = new Uint8Array(R * R * 4); renderer.readRenderTargetPixels(rt, 0, 0, R, R, b, undefined, 1); rt.dispose(); return { a, b, w }; };
  const cn = read(NEAR), cf = read(FAR);
  mat.dispose(); segT.dispose();
  const at = (x, z) => { const c = x > NEAR.x && x < NEAR.x + NEAR.size && z > NEAR.z && z < NEAR.z + NEAR.size ? cn : cf, i = Math.max(0, Math.min(R - 1, Math.floor((x - c.w.x) / c.w.size * R))), j = Math.max(0, Math.min(R - 1, Math.floor((z - c.w.z) / c.w.size * R))); return [c, (j * R + i) * 4]; };
  return { A: near.textures[0], B: near.textures[1], Af: far.textures[0], Bf: far.textures[1],
    surfaceAt(x, z) { const [c, k] = at(x, z), a = c.a; return a[k + 1] > 150 ? 'mud' : a[k] > 120 ? 'gravel' : a[k + 3] > 110 ? 'dirt' : a[k + 2] > 115 ? 'grass' : 'dirt'; },
    /** [gravel, wet, grass cover, fresh soil, grass height, forest litter], 0..1 */
    sample(x, z, out = []) { const [c, k] = at(x, z); out[0] = c.a[k] / 255; out[1] = c.a[k + 1] / 255; out[2] = c.a[k + 2] / 255; out[3] = c.a[k + 3] / 255; out[4] = c.b[k + 2] / 255; out[5] = c.b[k + 3] / 255; return out; } };
}

/** One fullscreen-triangle pass helper for the bakes; leaves the renderer state as it was. */
export function fullscreen(renderer, mat) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); const cam = new THREE.Camera();
  return (rt, layer = 0) => { const prev = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(rt, layer); renderer.render(s, cam); renderer.setRenderTarget(prev); renderer.autoClear = ac; };
}
