// Shared plumbing of the impact effects: ring-buffered instance pools (motion is closed-form in the vertex shader, so the CPU only writes at birth),
// common uniforms and GLSL, and the two procedural atlases (puffs, bullet holes).
import * as THREE from 'three';
import { FOG } from '../world/sky-fog.js';
import { makeTexture } from '../world/textures.js';

export const U = { uTime: { value: 0 }, uExpo: { value: 1 / 120 }, uRes: { value: new THREE.Vector2(1600, 900) }, uSlow: { value: 0 }, envFog: { value: FOG } };

/** One interleaved instance buffer used as a ring. `layout`: {attribute: size}. Writes go to `data` at the offset returned by alloc(). */
export class Pool {
  constructor(base, cap, layout, material, { order = 0, name = 'fx' } = {}) {
    this.cap = cap; this.off = {}; let s = 0; for (const k in layout) { this.off[k] = s; s += layout[k]; } this.stride = s;
    this.data = new Float32Array(cap * s); this.buf = new THREE.InstancedInterleavedBuffer(this.data, s, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    for (const k in layout) g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, layout[k], this.off[k])); g.instanceCount = 0;
    const m = this.mesh = new THREE.Mesh(g, material); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; m.visible = false; m.raycast = () => {};
    this.head = 0; this.high = 0; this.until = -1; this.lo = Infinity; this.hi = -1; this.range = { start: 0, count: 0 };
  }
  /** float offset of a fresh slot, alive until `end` (game time) */
  alloc(end) {
    const i = this.head; this.head = (i + 1) % this.cap; if (i >= this.high) this.high = i + 1; if (end > this.until) this.until = end; this.touch(i); return i * this.stride;
  }
  touch(i) { if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; }
  flush(now) {
    if (now > this.until) { if (this.mesh.visible) { this.mesh.visible = false; this.head = this.high = 0; } } else this.mesh.visible = this.high > 0;
    this.geo.instanceCount = this.high; if (this.hi < 0) return;
    // ranges written while nothing was drawn are still pending: widen, never drop them
    const R = this.buf.updateRanges, r = this.range; let a = this.lo * this.stride, b = (this.hi + 1) * this.stride; if (R.length) { a = Math.min(a, r.start); b = Math.max(b, r.start + r.count); R.length = 0; }
    r.start = a; r.count = b - a; R.push(r); this.buf.needsUpdate = true; this.lo = Infinity; this.hi = -1;
  }
  clear() { this.data.fill(0); this.lo = 0; this.hi = this.cap - 1; this.until = -1; this.head = this.high = 0; this.mesh.visible = false; }
}

/**
 * Draws one real frame with the given meshes switched on. The GPU builds a pipeline at the first draw call, not at compile time, and an empty pool issues none:
 * each empty pool lends one zero-size instance. Shadow maps are redrawn in the same frame for the casters.
 */
const NIL = new THREE.Matrix4().makeScale(0, 0, 0), KEEP = new THREE.Matrix4();
export function warmDraw(ctx, meshes) {
  if (!ctx.pipeline?.render) return; const undo = [];
  for (const m of meshes) {
    const g = m.geometry, v = m.visible, f = m.frustumCulled; undo.push(() => { m.visible = v; m.frustumCulled = f; }); m.visible = true; m.frustumCulled = false;
    if (m.isBatchedMesh) { if (!m.getVisibleAt(0)) { const old = m.getMatrixAt(0, new THREE.Matrix4()); m.setMatrixAt(0, NIL); m.setVisibleAt(0, true); undo.push(() => { m.setVisibleAt(0, false); m.setMatrixAt(0, old); }); } }
    else if (m.isInstancedMesh && m.count === 0) { m.getMatrixAt(0, KEEP); const old = KEEP.clone(); m.setMatrixAt(0, NIL); m.instanceMatrix.needsUpdate = true; m.count = 1; undo.push(() => { m.count = 0; m.setMatrixAt(0, old); m.instanceMatrix.needsUpdate = true; }); }
    if (g.isInstancedBufferGeometry && g.instanceCount === 0) { g.instanceCount = 1; undo.push(() => { g.instanceCount = 0; }); }
  }
  ctx.renderer.shadowMap.needsUpdate = true; const suns = []; ctx.scene.traverse((o) => { if (o.isLight && o.castShadow && !o.shadow.autoUpdate) suns.push(o.shadow); }); for (const x of suns) x.needsUpdate = true;
  try { ctx.pipeline.render(0); } catch (e) { console.warn('[fx] warm-up', e); } finally { for (let i = undo.length; i--;) undo[i](); }
}

/** closed-form flight with linear drag k and gravity G; wind drags the particle along */
export const MOTION = /* glsl */`
vec3 fxMove(vec3 v, vec3 w, float k, float G, float t) { float e = (1. - exp(-k * t)) / k; return v * e + w * (t - e) - vec3(0., G * (t - e) / k, 0.); }
vec3 fxVel(vec3 v, vec3 w, float k, float G, float t) { float e = exp(-k * t); return v * e + w * (1. - e) - vec3(0., G * (1. - e) / k, 0.); }`;

/** Screen-space capsule between two world points: quad `position.xy` in -1..1, half width `rad` metres, never thinner than `px` pixels. */
export const CAPSULE_V = /* glsl */`
uniform vec2 uRes; varying vec3 vCap; varying float vThin; varying vec3 vRel;
void capsule(vec3 A, vec3 B, float rad, float px) {
  vec4 a = viewMatrix * vec4(A, 1.), b = viewMatrix * vec4(B, 1.); float n = -.12;
  if (a.z > n && b.z > n) { gl_Position = vec4(2., 2., 2., 1.); vCap = vec3(0.); vThin = 0.; vRel = vec3(0.); return; }
  if (a.z > n) a = mix(b, a, (n - b.z) / (a.z - b.z)); else if (b.z > n) b = mix(a, b, (n - a.z) / (b.z - a.z));
  vec4 ca = projectionMatrix * a, cb = projectionMatrix * b; vec2 h = uRes * .5, sa = ca.xy / ca.w * h, sb = cb.xy / cb.w * h, d = sb - sa; float L = length(d); vec2 u = L > 1e-3 ? d / L : vec2(1., 0.), v = vec2(-u.y, u.x);
  float f = projectionMatrix[1][1] * h.y, ra = f * rad / ca.w, rb = f * rad / cb.w, wa = max(ra, px), wb = max(rb, px); bool end = position.x > 0.; float w = end ? wb : wa; vec4 c = end ? cb : ca;
  vec2 s = (end ? sb : sa) + u * position.x * w + v * position.y * w; gl_Position = vec4(s / h * c.w, c.z, c.w);
  vCap = vec3(position.y, (position.x > 0. ? L + w : -w) / w, L / w); vThin = min(1., (end ? rb : ra) / w); vRel = (end ? B : A) - cameraPosition;
}`;
export const CAPSULE_F = /* glsl */`
varying vec3 vCap; varying float vThin; varying vec3 vRel;
/** 0 on the spine, 1 at the rim */
float capDist() { return length(vec2(vCap.x, vCap.y - clamp(vCap.y, 0., max(vCap.z, 0.)))); }`;

export const quad = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

// ---------------------------------------------------------------- puffs: 4x4 cells, rg = normal, b = density young, a = density old
// 0-3 billow | 4-7 jet of soil (origin at the bottom edge) | 8,9 water spray (same) | 10,11 torn wisps | 12 fibres | 13 flat ring | 14 fine dust jet | 15 glass glitter
export const puffAtlas = () => makeTexture(/* glsl */`
float hsh(float n){return fract(sin(n*91.345)*47453.5453);}
float blobs(vec2 p,vec2 q,int s){float h=0.;for(int i=0;i<11;i++){float a=float(i)*2.4+hsh(float(i+s))*2.,d=.10+.46*hsh(float(i*3+s));vec2 c=vec2(cos(a),sin(a))*d;float R=.20+.22*hsh(float(i*7+s)),l=length(p+q-c)/R;h=1.-(1.-h)*(1.-.62*exp(-l*l*1.5));}return h;}
float billow(vec2 p,vec2 uv,int s,float ero){ vec2 w=vec2(fb(uv,4,4,4,s+3),fb(uv,4,4,4,s+31)); float r=length(p+w*.25),b=blobs(p,w*(.30+.25*ero),s),n=fb(uv+w*.10,7,7,5,s+7),m=rdg(uv+w*.14,5,5,4,s+60);
  float d=b*(.92+n*(.55+.5*ero)); d=mix(d,d*(.35+1.05*m),.30+.55*ero); return max(0.,d)*smoothstep(.97,.30,r); }
float jet(vec2 p,vec2 uv,int s,float ero,int kind){ vec2 q=vec2(p.x,p.y*.5+.5); float a=atan(q.x,q.y+.03),r=length(vec2(q.x*1.25,q.y)); float d=0.;
  float fan=kind==0?.40:kind==1?.34:.17; float nA=fb(vec2(a*.35+.5,r*.22),22,3,3,s),env=smoothstep(fan*1.35,fan*.35,abs(a+nA*.22));
  float reach=.46+.44*hsh(floor((a+3.)*13.)+float(s))+.35*nA; float body=smoothstep(reach+.05,reach*.35,r)*env;
  float gr=fb(uv,18,12,4,s+4),gg=fb(vec2(a*.5+.5,r*.5),46,7,3,s+12); d=body*(.75+gr*1.1+gg*.9); d*=mix(1.,smoothstep(.05,.5,r)*1.1,ero);
  vec3 id;vec4 w=wor(uv+.01*gr,kind==1?34:26,kind==1?34:26,s+5,id); float keep=step(id.x,env*smoothstep(1.02,.35,r)*(kind==1?.95:.7)); float dot_=smoothstep(.36*(.4+id.y),.12,w.x)*keep; if(kind!=2)d=max(d*(kind==1?.62:1.),dot_*(.55+.5*id.z)*smoothstep(.02,.2,r));
  return max(0.,d)*smoothstep(1.,.86,q.y)*smoothstep(1.,.85,abs(p.x)); }
float cellD(int c,vec2 p,vec2 uv,float ero){ int s=c*17+5; float r=length(p);
  if(c<4) return billow(p,uv,s,ero); if(c<8) return jet(p,uv,s,ero,0); if(c<10) return jet(p,uv,s,ero,1); if(c==14) return jet(p,uv,s,ero,2);
  if(c<12){vec2 q=uv+.12*vec2(fb(uv,3,3,3,s),fb(uv,3,3,3,s+9));float h=rdg(q,3,3,5,s+3);return max(0.,(h-.36)*1.25+fb(q,7,7,3,s+5)*.3)*smoothstep(1.,.1,r+.25*fb(uv,3,3,3,s+20));}
  if(c==12){float f=0.;vec3 id;for(int i=0;i<3;i++){vec3 b=blades(uv,5+i*3,.7,1.1,.035,float(i),1.,s+i*7,id);f=max(f,b.x);}return f*smoothstep(1.,.3,r)+max(0.,.5-r)*.35;}
  if(c==13){float a=atan(p.y,p.x)/TAU+.5;float n=fb(vec2(a,.3),9,5,4,s);float m=fb(uv,9,9,4,s+4);return max(0.,smoothstep(.34,.72,r+n*.22)*smoothstep(1.,.7,r+n*.18)*(.8+m*1.4));}
  vec3 id;vec4 w=wor(uv,17,17,s,id);return smoothstep(.2*id.y+.05,.02,w.x)*step(id.x,smoothstep(1.,.2,r)); }
vec4 tex(vec2 uv){ vec2 g=uv*4.; ivec2 i=ivec2(floor(g)); int c=i.x+i.y*4; vec2 f=fract(g),p=f*2.-1.; float e=1./128.;
  float d=cellD(c,p,f,0.),dx=cellD(c,p+vec2(e*2.,0),f+vec2(e,0),0.),dy=cellD(c,p+vec2(0,e*2.),f+vec2(0,e),0.),o=cellD(c,p,f,1.);
  vec2 n; if(c<4){vec2 w=vec2(fb(f,4,4,3,c*17+8),fb(f,4,4,3,c*17+36))*.3;int s=c*17+5;float b0=blobs(p,w,s);n=-vec2(blobs(p+vec2(.03,0),w,s)-b0,blobs(p+vec2(0,.03),w,s)-b0)/.03*.30+p*.62-vec2(dx-d,dy-d)/e*.012;} else n=vec2(p.x*.7,0)-vec2(dx-d,dy-d)/e*.022; n/=sqrt(1.+dot(n,n)); return vec4(n*.5+.5,sat(d),sat(o)); }`, { res: 1024 });

// ---------------------------------------------------------------- bullet holes: 4x4 cells. Texture A = colour + coverage, B = normal, height (0.5 = surface), roughness | metal flag
export const CELL = { concrete: 0, concrete2: 1, brick: 2, plaster: 3, wood: 4, woodExit: 5, metal: 6, metalExit: 7, splash: 8, steelHole: 9, dirt: 10, sandbag: 11, rubber: 12, glass: 13, cloth: 14, ripple: 15 };
const HOLES = /* glsl */`
struct D{vec3 c;float a;float h;float r;float m;};
float hs(float n){return fract(sin(n*127.31)*43758.5453);}
void over(inout D s,vec3 c,float k){s.c=mix(s.c,c,k/max(k+s.a*(1.-k),.001));s.a=max(s.a,k);}
float ray(float a,float n,float seed,float jit){float k=floor(a*n+.5);return (a*n-k+(hs(k+seed)-.5)*jit);} // signed distance (in ray spacings) to the nearest of n jittered rays
D hole(int c,vec2 p,vec2 uv){ D s=D(vec3(.3),0.,.5,.9,0.); int S=c*23+3; float r=length(p),a=atan(p.y,p.x)/TAU+.5,n5=fb(uv,5,5,4,S),n12=fb(uv,12,12,4,S+5),n40=fb(uv,44,44,3,S+9); vec2 pol=vec2(a,.5+r*.13);
 if(c<4){ // concrete, brick, plaster: spalled crater, crushed core, cracks, dust
  float rim=(c==3?.47:.37)+.20*n5+.10*n12+.05*fb(pol,17,3,2,S+2); vec3 id;vec4 w=wor(uv+.02*vec2(n12,n5),c==3?7:11,c==3?7:11,S+1,id); float q=sat(1.-r/rim),edge=smoothstep(0.,.10,rim-r);
  float bowl=pow(q,.62)*(c==3?.17:.30)+edge*(c==3?.10:.05); bowl+=edge*(id.x-.5)*.10*smoothstep(0.,.4,q+.15)+edge*n40*.035; float core=smoothstep(.115+.03*n12,.045,r); s.h=.5-bowl-core*.2;
  vec3 st=stoneCol2(id); vec3 fresh=c==2?mix(hx(0x8a5745),hx(0xa27862),id.y+n12*.5):c==3?mix(hx(0x8f8879),hx(0xaaa190),id.y):mix(hx(0xaaa69b),st,step(.62,id.z)*.85);
  fresh*=.80+.55*n12+.5*n40+.18*id.x; fresh*=mix(.45,1.,smoothstep(.0,.30,r)); fresh=mix(fresh,c==3?hx(0xdad5c8):hx(0xcfcabd),smoothstep(.10,.0,rim-r)*.6);
  float halo=smoothstep(1.,.25,r+n5*.55)*.42*(.7+n12); over(s,c==2?hx(0xa58d80):hx(0xbab4a6),halo*step(rim,r)); 
  float cr=0.; for(int i=0;i<6;i++){float t=(float(i)+hs(float(i+S)))/6.*TAU,L=mix(.45,1.,hs(float(i*5+S+1)));vec2 u=vec2(cos(t),sin(t));float al=dot(p,u),pe=dot(p,vec2(-u.y,u.x))+.055*sin(al*9.+t*7.)+.07*n12;cr=max(cr,step(0.,al)*smoothstep(.020*(1.-al/L)+.004,.002,abs(pe))*smoothstep(L,L*.8,al));}
  cr*=step(rim-.04,r); over(s,hx(0x2a2723),cr*.85); s.h-=cr*.12; if(edge>0.){s.c=mix(s.c,fresh,edge);s.a=max(s.a,edge);} s.c=mix(s.c,hx(0x1b1a19),core*.96); s.c=mix(s.c,hx(0x55534f),smoothstep(.19,.10,r)*(1.-core)*.7); s.r=.93; }
 else if(c<6){ bool ex=c==5; // wood: grain along x
  float g1=fb(vec2(uv.x*.5,uv.y),3,56,4,S),g2=fb(vec2(uv.x,uv.y),5,30,3,S+4); float R=ex?.17:.13; float hr=r*(1.+.35*n12+.35*g2); float core=smoothstep(R,R*.62,hr);
  float yy=abs(p.y)/(ex?.40:.21),reach=(ex?.80:.42)*max(0.,1.-yy*yy)*(.28+.95*pow(hs(floor((uv.y+.004*n12)*(ex?52.:60.))+float(S)+step(0.,p.x)*37.),1.5)),band=smoothstep(1.,.55,yy+.12*g2); float sp=band*smoothstep(reach,reach*.72,abs(p.x)*(p.x>0.?1.:1.2)); sp=max(sp,smoothstep(R*1.7,R*1.25,hr));
  over(s,hx(0x55432f),smoothstep(ex?.75:.4,.1,r+n5*.3)*.28); vec3 raw=mix(hx(0x9a7a4e),hx(0xd9bd8b),sat(.5+g1*1.5)); raw*=.82+.4*g2; over(s,raw,sp); s.h=.5+(ex?.32:.12)*sp*(.4+g1*1.6)*smoothstep(R*.8,R*1.8,r)-(ex?.16:.09)*sp*step(.5,fract(hs(floor(uv.y*30.))*7.)); s.h-=core*.44; s.c=mix(s.c,hx(0x120e0a),core*.97); s.c*=mix(1.,.55,smoothstep(R*1.6,R,hr)*(1.-core)); s.a=max(s.a,core); s.r=.88; }
 else if(c<8||c==9){ bool ex=c==7,ap=c==9; float R=ex?.19:.17,lob=ex?.09*abs(sin(a*PI*5.+n5*3.)):.012*n12+.012*sin(a*TAU*3.); float hr=r-lob-.02*n12*(ex?1.:.4); float core=smoothstep(R,R-.022,hr);
  float bareR=(ap?.33:ex?.42:.28)+.16*fb(pol,9,3,4,S)+.15*n5+.09*n12,bare=smoothstep(bareR,bareR-.03,r),prim=smoothstep(bareR+.05+.20*max(0.,n5+n12*.6),bareR+.02+.15*max(0.,n5+n12*.6),r); 
  float lip=smoothstep(R+(ex?.27:.085),R,hr)*(1.-core); s.h=.5+(ex?.46:.30)*pow(lip,ex?1.1:1.6)-(ex?0.:.16)*smoothstep(.5,R+.06,r)*(1.-lip); 
  over(s,hx(0x16130f),smoothstep(.95,.2,r+n5*.45)*(ex?.18:.34)); over(s,mix(hx(0x4c3b31),hx(0x5e5a52),step(.02,n12)),prim*(.85+n40)); vec3 br=mix(hx(0x55585a),hx(0x9c9fa1),sat(.42+n12+.5*fb(pol,40,5,2,S+7))); br=mix(br,hx(0x9a7350),smoothstep(R+.05,R,hr)*.35); s.c=mix(s.c,br,bare); s.a=max(s.a,bare); s.m=bare*(1.-core); s.r=mix(.85,.34+.25*n12,bare);
  s.c=mix(s.c,vec3(.006),core); s.h=mix(s.h,.03,core); s.a=max(s.a,core); if(core>.5)s.r=1.; }
 else if(c==8){ // lead splash on hard steel
  float ry=fb(pol,40,3,3,S),str=smoothstep(.02,.55,ry+.30-.55*r)*smoothstep(1.,.3,r+n5*.25); over(s,hx(0x54565a),str*.8); over(s,hx(0x2c2b2a),smoothstep(.52,.2,r+n12*.25)*.55); float ring=smoothstep(.30,.24,r+n12*.05)*smoothstep(.17,.21,r+n12*.03); float ctr=smoothstep(.22,.17,r+n12*.05);
  s.c=mix(s.c,hx(0xb9bcbf)*(.8+n40),ctr); s.c=mix(s.c,hx(0x3a3c3f),ring*.8); s.a=max(s.a,max(ctr,ring)); s.m=max(ctr,.6*str); s.r=mix(.5,.27,ctr); s.h=.5-.22*smoothstep(.22,.03,r)+.16*ring*(1.+n40)+.05*str; }
 else if(c==10){ // soil: torn pit with thrown-out rim
  float rim=.40+.17*n5+.10*n12; vec3 id;vec4 w=wor(uv+.03*vec2(n12,n5),17,17,S,id); float q=sat(1.-r/rim),lip=smoothstep(rim+.26,rim+.03,r)*smoothstep(rim-.12,rim+.02,r); float cr=(.10+.34*id.y*id.y)*(1.+.9*n40+.7*n12),cl=smoothstep(cr,cr*.6,w.x)*step(id.x,smoothstep(1.0,.36,r)*.75)*step(rim*.7,r);
  s.h=.5-.44*pow(q,.75)+lip*.26*(.7+n12)+cl*(1.-w.x/cr)*.10+n40*.05; vec3 dk=mix(hx(0x2b221a),hx(0x4d3f30),sat(.5+n12+.3*n40)); over(s,hx(0x77674f),smoothstep(1.,.35,r+n5*.6)*.30); over(s,dk*(1.1+.9*id.z),cl); float body=smoothstep(rim+.15,rim+.02,r+n12*.08); s.c=mix(s.c,dk*(1.15+.6*lip)*mix(.38,1.,smoothstep(0.,.34,r)),body); s.a=max(s.a,body); s.r=.94; }
 else if(c==11){ float hr=r*(1.+.5*n12)+.05*sin(a*TAU*4.+n5*6.); float core=smoothstep(.17,.11,hr); vec3 th=weave(uv,46,46,S); float fr=smoothstep(.36+.2*n12,.17,hr)*step(.35,hs(floor(a*40.)+3.)+(.3-r)); // sandbag: torn weave, sand showing
  float sp=smoothstep(.75,.1,length(vec2(p.x*1.7,p.y*.9+.32))+n5*.4); over(s,hx(0x938a74)*(.85+n40),sp*.55); over(s,hx(0xa39a84)*(.55+.6*th.x),fr*.9); s.h=.5+fr*.22*th.x-.4*core; s.c=mix(s.c,hx(0x3d372c)*(.7+n40),core); s.a=max(s.a,core); s.r=.96; }
 else if(c==12){ float w=.055*sqrt(sat(1.-p.x*p.x*9.)),sl=smoothstep(w+.012,w-.02,abs(p.y+.03*sin(p.x*17.)))*step(abs(p.x),.33); float sk=smoothstep(.42,.12,length(p*vec2(.8,1.5))+n12*.2); over(s,hx(0x4b4946),sk*.55); s.h=.5+.2*smoothstep(.17,.05,abs(p.y))*step(abs(p.x),.36)-.55*sl; s.c=mix(s.c,vec3(.004),sl); s.a=max(s.a,sl); s.r=.8; }
 else if(c==13){ float core=smoothstep(.055,.04,r+.012*n12),cr=smoothstep(.17+.07*n12,.08,r); float k=0.; float rd=abs(ray(a+.012*n5,13.,1.,.75)); k=max(k,smoothstep(.030/max(r,.05)*.16,0.,rd*.55)*smoothstep(1.,.75,r+.35*hs(floor(a*13.+.5)))); // glass: rays and arcs
  float br=abs(ray(a+.03*n5+r*.03,29.,5.,.9)); k=max(k,smoothstep(.10,0.,br)*smoothstep(.5,.2,r)*.8); for(int i=0;i<5;i++){float sc=floor(a*13.+.5),la=(a*13.-sc)*TAU/13.,R=(.15+.15*float(i)+.075*(hs(sc+float(i)*3.)-.5))*.97/cos(la+.35*(hs(sc*3.+float(i))-.5));k=max(k,.6*smoothstep(.007,.001,abs(r-R))*step(.42,hs(sc*5.+float(i)))*(1.-.12*float(i)));}
  over(s,hx(0xdfe6e2),k*.78); over(s,hx(0xeef2ef)*(.75+n40),cr*.92); over(s,hx(0xcdd6d2),smoothstep(.75,.1,r)*.06); s.h=.5+k*.12+cr*n40*.3-core*.4; s.c=mix(s.c,vec3(.012),core); s.a=max(s.a,core); s.r=.22; }
 else if(c==14){ float hr=length(p*vec2(1.,1.18))+.22*n5+.16*n12+.05*fb(pol,11,3,2,S+3),core=smoothstep(.24,.20,hr),fr=smoothstep(.42,.24,hr)*(.6+.8*fb(pol,60,3,2,S)); over(s,hx(0x3c3a35),smoothstep(.5,.25,r)*.35); over(s,hx(0xcfc9ba),fr*.8); s.h=mix(.5+fr*.25,.05,core); s.c=mix(s.c,vec3(.008,.007,.006),core); s.a=max(s.a,core); }
 else { float d=r*3.2,ri=0.; for(int i=0;i<3;i++){float R=.88-.22*float(i);ri+=sin(sat((r-R+.10)/.2)*TAU)*(1.-.25*float(i));} s.h=.5+ri*.20; s.c=hx(0x4a4d4c); s.a=.55*smoothstep(1.,.93,r)*smoothstep(.12,.3,r); s.r=.06; }
 float bd=max(abs(p.x),abs(p.y)); s.a*=smoothstep(1.,.93,bd); s.a=sat(s.a); s.h=clamp(s.h,0.,1.); s.r=clamp(s.r,.05,1.); return s; }
void loc(vec2 uv,out int c,out vec2 p,out vec2 f){vec2 g=uv*4.;ivec2 i=ivec2(floor(g));c=i.x+i.y*4;f=fract(g);p=f*2.-1.;}`;
const STONE = 'vec3 stoneCol2(vec3 id){return mix(hx(0x6a665f),hx(0xa39a89),id.y);}\n';
export const holeAtlas = () => [
  makeTexture(STONE + HOLES + 'vec4 tex(vec2 uv){int c;vec2 p,f;loc(uv,c,p,f);D d=hole(c,p,f);return vec4(sqrt(sat(d.c)),d.a);}', { res: 1536 }),
  makeTexture(STONE + HOLES + `vec4 tex(vec2 uv){int c;vec2 p,f;loc(uv,c,p,f);float e=1./384.;D d=hole(c,p,f);float x=hole(c,p+vec2(2.*e,0),f+vec2(e,0)).h,y=hole(c,p+vec2(0,2.*e),f+vec2(0,e)).h;
    vec2 n=-vec2(x-d.h,y-d.h)/e*.42;n/=sqrt(1.+dot(n,n));return vec4(n*.5+.5,d.h,d.m>.5?.5+.5*d.r:.48*d.r);}`, { res: 1536 }),
];
