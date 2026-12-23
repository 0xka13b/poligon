// Ground layers packed into two texture arrays (two samplers in the terrain shader): alb = colour (gamma 2) + height, nrm = normal.xy, roughness, occlusion.
// Dirt, gravel, grass, mud, rock and road come from the shared ground set; fresh soil and the forest floor are baked here.
import * as THREE from 'three';
import { fullscreen } from './terrain-surface.js';
import { getGroundSet } from './textures.js';
export const LAYERS = { dirt: 0, gravel: 1, grass: 2, mud: 3, rock: 4, fresh: 5, litter: 6, road: 7 };
const SHARED = { 0: 'dirt', 1: 'gravel', 2: 'grass', 3: 'mud', 4: 'rock', 7: 'dirtRoad' };
/** tiles per metre of every layer */
export const layerScale = () => { const g = getGroundSet(); return [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (SHARED[i] ? 1 / g[SHARED[i]].size : [0.72, 0.62][i - 5])); };

const LIB = /* glsl */`
precision highp float; precision highp int;
in vec2 vUv; uniform int layer;

vec4 h4(ivec2 c,int per,int s){c=((c%per)+per)%per;uvec3 v=uvec3(c,s)*uvec3(1u)+uvec3(17u,59u,83u);v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return vec4(v&65535u,(v.x>>16u))/65535.;}
float n(vec2 u,int per,int s){u*=float(per);ivec2 i=ivec2(floor(u));vec2 f=fract(u);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h4(i,per,s).x,h4(i+ivec2(1,0),per,s).x,f.x),mix(h4(i+ivec2(0,1),per,s).x,h4(i+ivec2(1,1),per,s).x,f.x),f.y);}
float fb(vec2 u,int per,int s){float a=.5,r=0.;for(int i=0;i<6;i++){r+=a*n(u,per,s+i);per*=2;a*=.5;}return r/.984;}
// stones: returns height profile 0..1, id hash in o
float stones(vec2 u,int per,int s,float fill,float rmin,float rmax,out vec4 o){vec2 p=u*float(per);ivec2 c=ivec2(floor(p));float best=0.;o=vec4(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 k=c+ivec2(x,y);vec4 h=h4(k,per,s),g=h4(k,per,s+91);if(h.z>fill)continue;vec2 d=p-vec2(k)-.2-h.xy*.6;float a=g.x*6.283,r=mix(rmin,rmax,g.y*g.y);d=mat2(cos(a),sin(a),-sin(a),cos(a))*d;d.x*=mix(.62,1.,g.z);
  float q=max(length(d),max(max(dot(d,normalize(vec2(1,.4+g.w))),dot(d,normalize(vec2(-.7,1)))),max(dot(d,vec2(-.96,-.28)),dot(d,normalize(vec2(.3,-1)))))*mix(1.02,1.16,g.w))/r;
  float v=q<1.?sqrt(1.-q*q)*mix(.55,1.,h.w)*min(1.,r*2.2):0.;if(v>best){best=v;o=vec4(g.w,h.w,g.z,q);}}return best;}
// one stroke per cell: straw, stems, needles
vec4 straws(vec2 u,int per,int s,float fill,float len,float w,float bend){vec2 p=u*float(per);ivec2 c=ivec2(floor(p));vec4 b=vec4(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 k=c+ivec2(x,y);vec4 h=h4(k,per,s),g=h4(k,per,s+57);if(g.x>fill)continue;vec2 d=p-vec2(k)-h.xy;float a=h.z*6.283;d=mat2(cos(a),sin(a),-sin(a),cos(a))*d;float t=d.x/(len*mix(.5,1.,g.y));if(abs(t)>1.)continue;d.y+=(g.z-.5)*bend*(t*t-.3);float ww=w*mix(.5,1.2,h.w)*(1.-.75*smoothstep(-.2,1.,t));float q=abs(d.y)/ww;if(q<1.){float z=sqrt(1.-q*q)*(.6+.4*g.w)+g.w*.5-t*t*.2;if(z>b.x)b=vec4(z,g.w,h.w,t);}}return b;}
vec4 leaves(vec2 u,int per,int s,float fill){vec2 p=u*float(per);ivec2 c=ivec2(floor(p));vec4 b=vec4(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 k=c+ivec2(x,y);vec4 h=h4(k,per,s),g=h4(k,per,s+33);if(g.x>fill)continue;vec2 d=p-vec2(k)-h.xy;float a=h.z*6.283;d=mat2(cos(a),sin(a),-sin(a),cos(a))*d/mix(.34,.56,h.w);float t=d.x*.5+.5;if(t<0.||t>1.)continue;
  float w=.62*sqrt(t)*pow(1.-t,.62)*1.6*(1.+.07*sin(t*70.));float q=abs(d.y)/w;if(q<1.){float vein=smoothstep(.05,.0,abs(d.y))+.45*smoothstep(.16,.0,abs(fract((t-abs(d.y)*.7)*8.)-.5)*.6);float z=.45+.5*g.y+.28*(d.y*(g.z-.5)*2.+(g.w-.5)*d.x)+.1*q-vein*.07;if(z>b.x)b=vec4(z,g.y,vein,g.w);}}return b;}
vec3 S(float r,float g,float b){return pow(vec3(r,g,b)/255.,vec3(2.2));}
vec4 surf(vec2 u,out float ro){
 vec2 w=u+(vec2(fb(u,5,1),fb(u,5,2))-.5)*.05;float a=fb(w,4,11),b=fb(w,13,21),c=fb(u,47,31),f=fb(u,150,41);vec4 id;
 vec3 clay=mix(S(92.,78.,60.),S(120.,103.,80.),smoothstep(.3,.7,a*.5+b*.5));clay*=.72+.56*c;ro=.93;
 if(layer==5){ // fresh soil: clods and crumbs
  float h=.2+.24*b+.12*(c-.5);vec3 k=S(80.,63.,46.)*(.65+.6*c);float s;
  for(int i=0;i<4;i++){int per=i==0?64:i==1?34:i==2?19:13;s=stones(w+float(i)*.31,per,140+i*9,i==3?.3:i==2?.5:.85,.22,i==3?.4:.55,id);float z=h*.62+s*(i==0?.16:i==1?.26:i==2?.38:.5)*(.84+.32*c);if(s>0.&&z>h){h=z;k=mix(S(74.,60.,45.),S(100.,84.,65.),id.x*.6+c*.5-.1)*(.7+.5*f);}}
  ro=.96;return vec4(k,h);}
 { // forest floor: birch leaves over needles
  float h=.1+.16*b;vec3 k=S(58.,46.,34.)*(.6+.7*c);
  for(int i=0;i<5;i++){vec4 t=straws(w+float(i)*vec2(.19,.083),20,200+i*5,.9,1.,.028,.25);if(t.x>0.){float z=.14+.05*float(i)+.09*t.x;if(z>h){h=z;k=mix(S(96.,66.,40.),S(140.,104.,66.),t.y)*(.6+.5*c);}}}
  for(int i=0;i<7;i++){vec4 t=leaves(u+float(i)*vec2(.173,.311),i<4?22:17,240+i*5,.55);if(t.x>0.){float z=.2+.055*float(i)+.24*t.x;if(z>h){h=z;vec3 g=mix(S(104.,74.,46.),S(158.,120.,70.),t.y);g=mix(g,S(170.,140.,62.),step(.84,t.w)*.8);g=mix(g,S(78.,58.,44.),step(t.w,.3)*.7);k=g*(.74+.4*c)*(1.-.22*t.z);}}}
  ro=.88;return vec4(k,h);}
}`;
const HEIGHT = LIB + `layout(location=0) out vec4 o; layout(location=1) out vec4 o1; void main(){float r;vec4 s=surf(vUv,r);o=s;o1=vec4(r);}`;
const PACK = /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D src,src1; uniform int mode; uniform float bump;
void main(){vec4 s=texture(src,vUv);if(mode==0){o=vec4(sqrt(s.rgb),clamp(s.a,0.,1.));return;}
 vec2 e=1./vec2(textureSize(src,0));
 #define H(x,y) texture(src,vUv+vec2(x,y)*e).a
 float dx=(H(1,0)-H(-1,0))*2.+H(1,1)-H(-1,1)+H(1,-1)-H(-1,-1),dy=(H(0,1)-H(0,-1))*2.+H(1,1)-H(1,-1)+H(-1,1)-H(-1,-1);
 float av=0.;for(int i=0;i<16;i++){float a=float(i)*2.4,r=1.5+float(i)*1.1;av+=max(0.,H(cos(a)*r,sin(a)*r)-s.a);}
 vec3 n=normalize(vec3(-dx*bump,-dy*bump,1.));o=vec4(n.xy*.5+.5,texture(src1,vUv).r,1.-clamp(av/16.*4.2,0.,.85));}`;

const COPY = /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D m,n,r; uniform int mode; void main(){vec4 q=texture(r,vUv);o=mode==0?vec4(sqrt(texture(m,vUv).rgb),q.a):vec4(texture(n,vUv).xy,q.g,q.r);}`;

export function bakeGround(renderer, size = 1024) {
  const N = Object.keys(LAYERS).length, vs = 'in vec3 position; out vec2 vUv; void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', base = { glslVersion: THREE.GLSL3, vertexShader: vs, depthTest: false, depthWrite: false, blending: THREE.NoBlending };
  const tmp = new THREE.WebGLRenderTarget(size, size, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  const o = { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 };
  const alb = new THREE.WebGLArrayRenderTarget(size, size, N, o), nrm = new THREE.WebGLArrayRenderTarget(size, size, N, o);
  const mh = new THREE.RawShaderMaterial({ ...base, fragmentShader: HEIGHT, uniforms: { layer: { value: 0 } } }), mp = new THREE.RawShaderMaterial({ ...base, fragmentShader: PACK, uniforms: { src: { value: tmp.textures[0] }, src1: { value: tmp.textures[1] }, mode: { value: 0 }, bump: { value: 4 } } });
  const mc = new THREE.RawShaderMaterial({ ...base, fragmentShader: COPY, uniforms: { m: { value: null }, n: { value: null }, r: { value: null }, mode: { value: 0 } } }), set = getGroundSet();
  const rh = fullscreen(renderer, mh), rp = fullscreen(renderer, mp), rc = fullscreen(renderer, mc);
  for (const t of [alb, nrm]) t.texture.mipmapsAutoUpdate = false;
  for (let i = 0; i < N; i++) {
    const g = SHARED[i] && set[SHARED[i]], m = g ? mc : mp, run = g ? rc : rp, U = m.uniforms; alb.texture.mipmapsAutoUpdate = nrm.texture.mipmapsAutoUpdate = i === N - 1;
    if (g) { U.m.value = g.map; U.n.value = g.normalMap; U.r.value = g.ormMap; } else { mh.uniforms.layer.value = i; rh(tmp); }
    U.mode.value = 0; run(alb, i); U.mode.value = 1; run(nrm, i);
  }
  tmp.dispose(); mh.dispose(); mp.dispose(); mc.dispose(); return { alb: alb.texture, nrm: nrm.texture };
}
