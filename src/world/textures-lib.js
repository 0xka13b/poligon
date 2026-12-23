/** GLSL shared by every baked texture: periodic noise and shape helpers. All functions tile on uv 0..1 as long as frequencies are integers. */
export const NOISE_GLSL = /* glsl */`
precision highp float; precision highp int;
const float PI=3.14159265, TAU=6.2831853;
float sat(float x){return clamp(x,0.,1.);} vec3 sat(vec3 x){return clamp(x,0.,1.);}
float ss(float a,float b,float x){return smoothstep(a,b,x);}
/** authored sRGB hex -> linear */
vec3 hx(int c){return pow(vec3(float((c>>16)&255),float((c>>8)&255),float(c&255))/255.,vec3(2.2));}
vec3 h3(ivec2 c,ivec2 per,int s){c=((c%per)+per)%per;uvec3 v=uvec3(uint(c.x),uint(c.y),uint(s+7));v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return vec3(v)*(1./4294967295.);}
float h1(int a,int s){return h3(ivec2(a,17),ivec2(1<<20),s).x;}
/** gradient noise, about -1..1 */
float gn(vec2 p,ivec2 per,int s){ivec2 i=ivec2(floor(p));vec2 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  vec2 a=h3(i,per,s).xy*2.-1.,b=h3(i+ivec2(1,0),per,s).xy*2.-1.,c=h3(i+ivec2(0,1),per,s).xy*2.-1.,d=h3(i+ivec2(1,1),per,s).xy*2.-1.;
  return 1.55*mix(mix(dot(a,f),dot(b,f-vec2(1,0)),u.x),mix(dot(c,f-vec2(0,1)),dot(d,f-vec2(1,1)),u.x),u.y);}
/** fbm, about -0.7..0.7. fx,fy = cells across the tile */
float fb(vec2 uv,int fx,int fy,int oct,int s){ivec2 f=ivec2(fx,fy);float a=.5,t=0.;for(int i=0;i<oct;i++){t+=a*gn(uv*vec2(f),f,s+i*13);f*=2;a*=.5;}return t;}
/** ridged fbm 0..1, sharp crests at 1 */
float rdg(vec2 uv,int fx,int fy,int oct,int s){ivec2 f=ivec2(fx,fy);float a=.5,t=0.,n=0.;for(int i=0;i<oct;i++){float r=1.-abs(gn(uv*vec2(f),f,s+i*13));t+=a*r*r;n+=a;f*=2;a*=.5;}return t/n;}
/** white noise per texel-ish cell */
float wn(vec2 uv,int f,int s){return h3(ivec2(floor(uv*float(f))),ivec2(f),s).x;}
/** worley: x=F1, y=F2, zw=vector to nearest */
vec4 wor(vec2 uv,int fx,int fy,int s,out vec3 id){ivec2 f=ivec2(fx,fy);vec2 p=uv*vec2(f);ivec2 i=ivec2(floor(p));vec2 q=fract(p);float a=9.,b=9.;vec2 v=vec2(0);id=vec3(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 h=h3(i+ivec2(x,y),f,s);vec2 d=vec2(x,y)+.1+.8*h.xy-q;float l=length(d);if(l<a){b=a;a=l;v=d;id=h3(i+ivec2(x,y),f,s+91);}else if(l<b)b=l;}return vec4(a,b,v);}
/** crushed-stone layer. returns x=height (cell units, 0=none) y=radius z=0..1 centre->rim */
vec3 stones(vec2 uv,int n,float dens,float r0,float r1,float ang,int s,out vec3 id){vec2 p=uv*float(n);ivec2 i=ivec2(floor(p)),per=ivec2(n);vec2 q=fract(p);vec3 best=vec3(0);id=vec3(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 c=i+ivec2(x,y);vec3 a=h3(c,per,s),b=h3(c,per,s+5);if(b.x>dens)continue;
    vec2 d=q-vec2(x,y)-(.5+(a.xy-.5)*.8);float r=mix(r0,r1,a.z*a.z),t=b.y*TAU;d=mat2(cos(t),-sin(t),sin(t),cos(t))*d;d.y/=mix(.55,.95,b.z);
    float th=b.z*3.,poly=max(max(abs(dot(d,vec2(cos(th),sin(th)))),abs(dot(d,vec2(cos(th+1.2),sin(th+1.2))))),abs(dot(d,vec2(cos(th+2.2),sin(th+2.2)))));
    float l=mix(length(d),poly*1.08,ang)/r;if(l>=1.)continue;
    float facet=dot(d,vec2(cos(b.x*40.),sin(b.x*40.)))/r*.28*ang;float h=r*(pow(1.-pow(l,2.6),.6)*.8+facet*(1.-l));
    if(h>best.x){best=vec3(h,r,l);id=h3(c,per,s+9);}}return best;}
/** scattered blades / straws / needles. returns x=mask y=across profile z=0..1 along. len in cells (<1.4) */
vec3 blades(vec2 uv,int n,float dens,float len,float wid,float dir,float spread,int s,out vec3 id){vec2 p=uv*float(n);ivec2 i=ivec2(floor(p)),per=ivec2(n);vec2 q=fract(p);vec3 best=vec3(0);float top=-1.;id=vec3(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 c=i+ivec2(x,y);vec3 a=h3(c,per,s),b=h3(c,per,s+5);if(b.x>dens)continue;
    vec2 d=q-vec2(x,y)-a.xy;float t=dir+(a.z-.5)*spread*TAU;d=mat2(cos(t),-sin(t),sin(t),cos(t))*d;float L=len*mix(.5,1.,b.y)*.5;d.y+=(b.z-.5)*.9*(d.x*d.x)/len;
    float u=d.x/L*.5+.5;if(u<0.||u>1.)continue;float w=wid*mix(.6,1.,b.z)*sqrt(sat((1.-u)*3.))*ss(0.,.08,u);float m=1.-abs(d.y)/max(w,1e-4);if(m<=0.)continue;
    float pr=b.x+u*.2;if(pr>top){top=pr;best=vec3(ss(0.,.35,m),m,u);id=h3(c,per,s+9);}}return best;}
/** long thin scratches; w in uv units */
float scr(vec2 uv,int n,float dens,float w,float dir,float spread,int s){float r=0.;vec2 p=uv*float(n);ivec2 i=ivec2(floor(p)),per=ivec2(n);vec2 q=fract(p);w*=float(n);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 c=i+ivec2(x,y);vec3 a=h3(c,per,s),b=h3(c,per,s+5);if(b.x>dens)continue;vec2 d=q-vec2(x,y)-a.xy;float t=dir+(a.z-.5)*spread*TAU;d=mat2(cos(t),-sin(t),sin(t),cos(t))*d;
    d.y+=(b.z-.5)*.25*d.x*d.x;float L=mix(.12,.85,b.y*b.y);float u=1.-abs(d.x)/L;if(u<0.)continue;r=max(r,(1.-ss(w*.35,w,abs(d.y)))*sat(u*4.)*mix(.35,1.,b.z));}return r;}
/** stains running down (-v) from random points. nx columns, ny rows, len in cells */
float drips(vec2 uv,int nx,int ny,float dens,float len,int s){vec2 p=uv*vec2(nx,ny);p.x+=.12*gn(vec2(uv.x*float(nx)*2.,uv.y*float(ny)*2.),ivec2(nx*2,ny*2),s+3);ivec2 i=ivec2(floor(p)),per=ivec2(nx,ny);vec2 q=fract(p);float r=0.;
  for(int y=0;y<=3;y++)for(int x=-1;x<=1;x++){ivec2 c=i+ivec2(x,y);vec3 a=h3(c,per,s),b=h3(c,per,s+5);if(b.x>dens)continue;vec2 d=q-vec2(x,y)-a.xy;float dn=-d.y;if(dn<0.)continue;
    float L=len*mix(.3,1.,b.y);float w=mix(.03,.2,b.z*b.z)*(1.-.5*sat(dn/L))*(1.+.35*sin(dn*23.+a.z*30.)*sin(dn*9.+a.x*20.));r=max(r,mix(.45,1.,b.z)*(1.-ss(w*.15,w,abs(d.x)))*exp(-2.6*dn/L)*ss(0.,.06,dn)*(1.-ss(2.4,3.,dn)));}return r;}
/** hairline network: thin where only parts of the web show */
float cracks(vec2 uv,int n,float wid,float keep,int s){vec2 w=uv+.35/float(n)*vec2(fb(uv,n*2,n*2,4,s),fb(uv,n*2,n*2,4,s+50));vec3 id;vec4 v=wor(w,n,n,s,id);float e=v.y-v.x;float m=ss(keep-.12,keep+.12,fb(uv,n,n,3,s+77)+.5);return (1.-ss(wid*.3,wid,e))*m;}
/** plain weave: x=height 0..1, y=1 on warp thread, z=thread id hash */
vec3 weave(vec2 uv,int nx,int ny,int s){vec2 p=uv*vec2(nx,ny);ivec2 i=ivec2(floor(p));vec2 f=fract(p)-.5;float ck=float((i.x+i.y)&1);
  float tw=.75+.5*h3(ivec2(i.x,3),ivec2(nx,9),s).x,th=.75+.5*h3(ivec2(3,i.y),ivec2(9,ny),s+1).x;
  float a=sqrt(sat(1.-pow(abs(f.x)*2./min(tw,1.),2.)))*(.55+.45*cos(PI*f.y)*(ck>.5?1.:-1.)),b=sqrt(sat(1.-pow(abs(f.y)*2./min(th,1.),2.)))*(.55+.45*cos(PI*f.x)*(ck>.5?-1.:1.));
  return a>b?vec3(a,1.,h3(ivec2(i.x,3),ivec2(nx,9),s+2).x):vec3(b,0.,h3(ivec2(3,i.y),ivec2(9,ny),s+3).x);}
`;

/** Pass 1 wrapper. A surface writes: c linear colour, h height in METRES, r roughness, m metalness, a paint/tint mask (or coverage), ao extra occlusion. */
export const SURF_HEAD = /* glsl */`
in vec2 vUv; uniform vec2 uSize; uniform vec4 uP; uniform sampler2D tStamp; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
struct S{vec3 c;float h;float r;float m;float a;float ao;};
#define N(f,s) gn(uv*float(f),ivec2(f),s)
#define F(fx,fy,o,s) fb(uv,fx,fy,o,s)
/** printed ink; q = 0..1 inside the print, r = atlas rect */
float ink(vec2 q,vec4 r){if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 0.;return texture(tStamp,r.xy+q*r.zw).r;}
vec3 stoneCol(vec3 id){vec3 c=mix(hx(0x6a665f),hx(0x928c81),id.x);c=mix(c,hx(0x8c7357),ss(.72,.8,id.y));c=mix(c,hx(0xb9b2a4),ss(.93,.95,id.y));return mix(c,hx(0x47453f),ss(.2,.1,id.y));}
/** half-buried pebbles added to the current surface */
void peb(inout S s,vec2 uv,int n,float dens,float r0,float r1,float bury,float dust,int sd){vec3 id;vec3 q=stones(uv,n,dens,r0,r1,.55,sd,id);float cell=uSize.x/float(n),sh=(q.x-bury*q.y)*cell;float k=ss(0.,.0011,sh);
  float g=F(200,200,2,sd+40);vec3 c=stoneCol(id)*(1.+.35*g);c=mix(c,s.c,sat(dust*(.35+.9*q.z*q.z+g*.5)));s.c=mix(s.c*(1.-.35*ss(-.003,0.,sh)*step(.0001,q.x)),c,k);s.h+=max(sh,0.)*1.05+g*.0003*k;s.r=mix(s.r,mix(.62,.8,id.z),k);}
void surf(vec2 uv,inout S s);
// four jittered samples per texel: thin blades, scratches and wires stay smooth
void main(){o0=o1=vec4(0);vec2 dx=dFdx(vUv),dy=dFdy(vUv);for(int i=0;i<4;i++){vec2 j=i==0?vec2(-.125,-.375):i==1?vec2(.375,-.125):i==2?vec2(-.375,.125):vec2(.125,.375);S s=S(vec3(.5),0.,.9,0.,1.,1.);surf(vUv+dx*j.x+dy*j.y,s);o0+=vec4(max(s.c,0.),s.a)*.25;o1+=vec4(s.h*1000.,s.r,s.m,s.ao)*.25;}}
`;
/** Pass 2: relief -> normal (true slope), cavity AO, cavity tint, packing. */
export const PACK_FRAG = /* glsl */`
precision highp float; in vec2 vUv; uniform sampler2D t0,t1; uniform vec2 uSize,uRes; uniform vec4 uK; uniform vec2 uH; // uK: cavity tint, AO strength, normal gain, saturation
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; layout(location=2) out vec4 oR;
float H(vec2 o){return texture(t1,vUv+o/uRes).r;}
void main(){vec2 tx=uSize*1000./uRes;vec4 c=texture(t0,vUv),d=texture(t1,vUv);float h=d.r;
  vec2 g=vec2((H(vec2(1,0))-H(vec2(-1,0)))*2.+H(vec2(1,1))-H(vec2(-1,1))+H(vec2(1,-1))-H(vec2(-1,-1)),(H(vec2(0,1))-H(vec2(0,-1)))*2.+H(vec2(1,1))-H(vec2(1,-1))+H(vec2(-1,1))-H(vec2(-1,-1)))/8./tx;
  vec3 n=normalize(vec3(-g*uK.z,1.));float oc=0.,cv=0.;
  for(int k=0;k<3;k++){float R=k==0?2.:k==1?6.:18.;for(int i=0;i<8;i++){float a=(float(i)+.4*float(k))*.7853982;vec2 o=vec2(cos(a),sin(a))*R;float e=(H(o)-h)/(R*(tx.x+tx.y)*.5);oc+=max(e,0.)/(1.+max(e,0.));if(k<2)cv+=clamp(e,-1.,1.);}}
  float ao=clamp(1.-oc/24.*2.6*uK.y,.12,1.)*d.a;cv/=16.;
  vec3 col=c.rgb*mix(1.,ao,uK.x)*(1.-uK.x*clamp(cv*1.4,-.35,.5));
  col=max(mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,uK.w),0.);oC=vec4(col,c.a);oN=vec4(n*.5+.5,1.);oR=vec4(ao,clamp(d.g+max(cv,0.)*.25,.04,1.),d.b,clamp((h-uH.x)/(uH.y-uH.x),0.,1.));}
`;
