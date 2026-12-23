// One GLSL surface per bake. h is in metres, colours are linear (hx() converts sRGB hex). U = along the grain/board/course, V = up.
const DIRT = /* glsl */`
vec3 dirtCol(vec2 uv,float h,float dry){float a=F(4,4,5,31),b=F(60,60,3,32);vec3 c=mix(hx(0x453a2e),hx(0x5f5243),sat(.5+a*.8+b*.45));c=mix(c,hx(0x7d705c),dry*sat(.35+b*.8));return c*(1.+.35*F(300,300,2,33));}
`;
export const SURF = {
dirt: DIRT + /* glsl */`
void surf(vec2 uv,inout S s){
  vec2 w=uv+.01*vec2(F(6,6,3,1),F(6,6,3,2));float lo=F(3,3,4,3),comp=ss(-.18,.2,F(2,2,4,7)+.35*lo),cr=F(42,42,5,11),fine=F(230,230,2,17);
  s.h=lo*.016+cr*.0085*mix(1.,.3,comp)+fine*.0011;vec3 id;
  vec3 cl=stones(w,30,.6,.14,.46,.25,21,id);float ch=max(cl.x-.35*cl.y,0.)*uSize.x/30.*(1.-comp*.9)*(1.+.8*F(90,90,2,5));s.h+=ch*.75;
  s.c=dirtCol(uv,s.h,comp);s.c*=mix(.86,1.08,sat(.5+s.h*40.));s.r=mix(.93,.8,comp*sat(.5+lo));
  // hairline shrinkage cracks only on the trodden crust
  float ck=cracks(uv,11,.05,.62,41)*comp;s.h-=ck*.0022;s.c*=1.-.45*ck;
  float wet=ss(.12,.42,F(3,3,3,51)-lo*.8);s.c*=mix(1.,.62,wet);s.r=mix(s.r,.5,wet*.8);
  peb(s,w,120,.4,.12,.42,.45,.95,61);peb(s,w,58,.3,.12,.42,.55,.95,62);peb(s,w,26,.16,.14,.36,.62,.9,63);
  for(int i=0;i<3;i++){vec3 b=blades(uv,18+i*7,.2,1.1,.022,0.,1.,70+i,id);s.c=mix(s.c,mix(hx(0x7d6a48),hx(0x9c8a62),id.x)*(.55+.45*b.y),b.x*.85);s.h+=b.x*b.y*.0016;}
}`,
gravel: DIRT + /* glsl */`
void surf(vec2 uv,inout S s){
  float lo=F(3,3,4,3);s.h=lo*.012+F(60,60,4,4)*.004+F(256,256,1,9)*.001;s.c=mix(hx(0x4c463b),hx(0x6f675a),sat(.5+F(80,80,3,5)))*(1.+.5*F(256,256,1,8));s.r=.92;vec2 w=uv+.004*vec2(F(16,16,2,1),F(16,16,2,2));
  float th=ss(-.42,.05,F(3,3,4,15)+.18);vec3 id;
  peb(s,w,170,.85,.2,.5,.2,.55,21);peb(s,w,104,.7*th+.12,.2,.5,.18,.42,22);peb(s,w,70,.62*th+.06,.2,.52,.16,.36,23);peb(s,w,46,.42*th,.2,.52,.2,.3,24);peb(s,w,31,.2*th,.24,.46,.3,.3,25);
  float mud=ss(.1,.4,F(4,4,4,27)-lo*.4);s.c=mix(s.c,dirtCol(uv,0.,.3),mud*.55);
  // uP.x wetness: dark stones, water standing in the lows
  float wet=uP.x*ss(-.5,.0,F(4,4,3,28)+.25);s.c*=mix(1.,.5,wet);s.r=mix(s.r,.24,wet);
  float lvl=-.0035+.006*F(2,2,3,29),pud=uP.x*ss(.0025,-.0005,s.h-lvl);s.h=mix(s.h,max(s.h,lvl),uP.x);s.c=mix(s.c,s.c*.45+hx(0x2c251b)*.3,pud);s.r=mix(s.r,.05,pud);
  s.r=max(s.r,.05);
}`,
grass: DIRT + /* glsl */`
void surf(vec2 uv,inout S s){
  float lo=F(4,4,4,3),cl=F(12,12,3,4);s.r=.93;float dens=sat(.86+cl*.8+lo*.4);vec3 id;vec2 w=uv+.012*vec2(F(6,6,3,1),F(6,6,3,2));
  // matted thatch under the standing blades
  float t1=rdg(w+.02*F(9,9,2,20),70,26,3,21),t2=rdg(w+.02*F(9,9,2,22),24,74,3,23),th=mix(t1,t2,ss(-.12,.12,F(7,7,2,24)));s.c=mix(hx(0x2f271c),mix(hx(0x5c5039),hx(0x857852),sat(.5+F(9,9,3,25))),th*th)*1.05;s.h=lo*.012+th*.006;
  s.c=mix(s.c,dirtCol(uv,0.,0.)*.8,ss(.75,.45,dens));float dir=F(3,3,2,9)*6.;
  for(int i=0;i<24;i++){float k=float(i)/23.;vec3 b=blades(w,24+(i*5)%19,dens*(.98-.35*k),1.4,.036,dir+float(i)*1.7,.5,70+i*3,id);if(b.x<=0.)continue;
    float live=ss(.16,-.16,F(5,5,3,14)+(id.y-.5)*.6);vec3 dead=mix(hx(0x635a42),hx(0x9e9370),id.x*id.x),gr=mix(hx(0x41452b),hx(0x656a43),id.x);vec3 c=mix(dead,gr,live*.7);
    c*=mix(.5,1.05,k)*(.6+.45*b.y)*mix(.7,1.12,b.z);s.c=mix(s.c,c,b.x);s.h=mix(s.h,lo*.012+.007+k*.012+b.y*.0014+b.z*.004,b.x);s.r=mix(s.r,.8,b.x);}
  vec3 lf=stones(uv+.01*vec2(F(30,30,2,96),F(30,30,2,97)),15,.045,.08,.17,.5,95,id);float lm=step(.001,lf.x);s.c=mix(s.c,mix(hx(0x65543a),hx(0x42362a),id.x)*(.75+.4*abs(fract(lf.z*4.)-.5)),lm*.9);s.h=mix(s.h,.026+lf.x*.01,lm);
}`,
mud: DIRT + /* glsl */`
void surf(vec2 uv,inout S s){
  vec2 w=uv+.03*vec2(F(4,4,4,1),F(4,4,4,2));float lo=fb(w,3,3,5,3),mid=fb(w,14,14,4,4);s.h=lo*.035+mid*.011*(1.+lo)+(rdg(w,8,8,3,6)-.5)*.01;s.h+=F(90,90,3,5)*.0016;
  // lugs of boot prints: two staggered ovals per cell
  vec3 id;vec2 p=uv*4.;ivec2 ic=ivec2(floor(p));for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 a=h3(ic+ivec2(x,y),ivec2(4),81),b=h3(ic+ivec2(x,y),ivec2(4),82);if(b.x>.38)continue;vec2 d=(fract(p)-vec2(x,y)-a.xy)*uSize.x/4.+.014*vec2(F(14,14,3,83),F(14,14,3,84));float t=a.z*TAU;d=mat2(cos(t),-sin(t),sin(t),cos(t))*d;
    float wd=.046-.012*ss(.02,-.06,d.y)*ss(-.13,-.02,d.y);float e=length(vec2(d.x/wd,max(abs(d.y)-.09,0.)/wd));float in_=(1.-ss(.8,1.1,e))*ss(-.3,.1,F(9,9,3,85)+b.y*.4-.1);float lug=step(.45,fract(d.y*48.+abs(d.x)*22.))*step(.006,abs(d.x));s.h=mix(s.h,s.h*.6-.011+lug*.0045,in_)+.005*exp(-pow((e-1.25)*3.,2.))*b.z;}
  s.c=mix(hx(0x30281f),hx(0x4e4334),sat(.5+s.h*16.+F(20,20,4,9)*.5));s.c*=1.+.25*F(200,200,2,33);s.r=mix(.36,.68,sat(.5+s.h*22.+F(30,30,3,19)));
  peb(s,w,70,.16,.12,.4,.5,.9,61);
  for(int i=0;i<2;i++){vec3 b=blades(uv,15+i*8,.22,1.1,.02,0.,1.,70+i,id);s.c=mix(s.c,mix(hx(0x55472e),hx(0x857450),id.x)*(.5+.5*b.y),b.x*.7);s.h+=b.x*.0012;}
  float lvl=-.0085,pud=ss(.0022,-.0008,s.h-lvl);s.c=mix(s.c,hx(0x2a2319)*(.8+.6*sat((lvl-s.h)*-30.+.5)),pud*.85);s.h=max(s.h,lvl);s.r=mix(s.r,.035,pud);
}`,
rock: /* glsl */`
void surf(vec2 uv,inout S s){ // weathered limestone: eroded ridges, bedding ledges, a few open joints
  vec2 w=uv+.05*vec2(F(3,3,5,1),F(3,3,5,2));float big=rdg(w,2,3,6,3),md=rdg(w+.02*F(9,9,3,4),6,9,5,5);float bed=w.y*7.+F(2,2,4,6)*1.7+big*1.2,bf=fract(bed),bi=floor(bed);float ledge=(ss(0.,.16,bf)-bf)*(.5+.8*ss(-.2,.25,F(3,3,3,7)));
  s.h=big*.075+md*.022+ledge*.034+F(26,26,5,8)*.009+F(200,200,2,12)*.0009;float j=ss(.93,.985,rdg(w,3,2,2,13))*ss(-.05,.2,F(3,3,3,14));s.h-=j*.02;float pit=ss(.16,.42,F(44,44,4,15));s.h-=pit*.0028;
  s.c=mix(hx(0x5b5851),hx(0x8c877c),sat(.42+F(4,5,6,21)*.8+(big-.6)*.7+(h1(int(mod(bi,7.)),4)-.5)*.3));s.c=mix(s.c,hx(0x74644f),ss(-.05,.4,F(6,7,5,22)+ledge*.3)*.5);s.c*=1.+.35*F(180,180,2,23);s.c*=1.-.45*j-.22*pit;s.r=.88;
  float li=ss(.16,.24,F(8,8,5,31)+.2*F(60,60,2,32));s.c=mix(s.c,mix(hx(0x87877a),hx(0x55573f),sat(F(20,20,3,33)*1.3+.5)),li*.6);
}`,
sand: /* glsl */`
void surf(vec2 uv,inout S s){
  float lo=F(3,3,4,1);s.h=lo*.014+F(24,24,4,2)*.006+F(250,250,1,3)*.0011+.0016*sin((uv.y*34.+1.1*F(4,4,3,4))*TAU)*ss(-.1,.3,F(2,2,2,5));
  float g=wn(uv,1000,6);s.c=mix(hx(0x7f7058),hx(0xa39579),sat(.5+F(6,6,5,7)*.9));s.c=mix(s.c,hx(0x61553f),ss(.1,.4,F(5,5,4,8))*.55);s.c*=.78+.44*g;s.r=.95;
  peb(s,uv,90,.12,.12,.4,.4,.6,61);peb(s,uv,40,.05,.12,.3,.4,.6,62);
}`,
concrete: /* glsl */`
void surf(vec2 uv,inout S s){
  vec2 P=uv*uSize;float a=F(3,3,6,1),b=F(22,22,4,2);s.c=mix(hx(0x77746c),hx(0xa29e94),sat(.5+a*.85+b*.25));s.c*=1.+.22*F(260,260,2,3);s.h=F(5,5,3,4)*.0022+b*.0006+F(260,260,1,5)*.00022;s.r=.84+.1*b;
  if(uP.x>.5){ // cast wall: 1.2 x 0.6 m shutter panels, each poured a little different
    vec2 g=P/vec2(1.2,.6);vec2 gi=floor(g),gf=(fract(g)-.5)*vec2(1.2,.6);vec3 pid=h3(ivec2(gi),ivec2(2,4),9);s.c*=mix(.86,1.1,pid.x);s.h+=(pid.y-.5)*.0032;
    vec2 e=vec2(.6,.3)-abs(gf);float ed=min(e.x,e.y)+.0016*F(50,50,3,10);float seam=1.-ss(.0015,.0045,ed);float lip=exp(-pow((ed-.006)/.004,2.));s.h+=lip*.0014-seam*.0028;s.c*=1.-.42*seam;s.c=mix(s.c,s.c*1.12,lip*.6);
    s.c*=1.-.1*(1.-ss(0.,.07,ed));
    vec2 t=abs(gf)-vec2(.42,0.);float r=length(t),rr=r+.0012*F(60,60,2,12);float hole=1.-ss(.0105,.013,rr);s.h-=hole*.02;s.c=mix(s.c,hx(0x2b2823),hole*.85);s.h-=.0012*(1.-ss(.024,.027,rr))*(1.-hole);s.c*=1.-.13*(1.-ss(.024,.028,rr));
    vec2 q=P/vec2(1.2,.6);float dy=gf.y<0.?-gf.y:.6-gf.y;float wob=.006*F(12,12,3,14)*8.*dy;float rs=(1.-ss(.004,.02+.03*dy,abs(abs(gf.x)-.42+wob*.4)))*exp(-dy*5.)*step(.35,h3(ivec2(gi.x*2.+step(0.,gf.x),gi.y+(gf.y<0.?0.:1.)),ivec2(4,4),15).x);s.c=mix(s.c,hx(0x6d4a2e),rs*.55*(1.-hole));
  }
  vec3 id;vec3 bh=stones(uv,70,.22,.04,.17,0.,16,id);s.h-=bh.x*.02;s.c*=1.-.45*step(.001,bh.x);bh=stones(uv,150,.2,.06,.2,0.,17,id);s.h-=bh.x*.012;s.c*=1.-.35*step(.001,bh.x);
  float ck=cracks(uv,3,.007,.66,21),ck2=cracks(uv,7,.013,.8,22);ck=max(ck,ck2*.8);s.h-=ck*.0018;s.c*=1.-.6*ck;
  float dirt=uP.y;// 0 = wall, 1 = trodden slab
  float ch=ss(.33,.36,F(4,4,6,23)+.12*F(30,30,2,24)+dirt*.07);if(ch>0.){float dp=ch*.006;s.h-=dp;vec3 c0=s.c;s.c=mix(s.c,mix(hx(0x7a7364),hx(0x958e7e),sat(.5+F(90,90,2,25))),ch);peb(s,uv,90,.75*ch,.2,.46,.35,.12,26);peb(s,uv,150,.7*ch,.2,.46,.35,.12,27);s.r=mix(s.r,.93,ch);}
  float st=drips(uv,14,2,.55,1.6,28)*(1.-dirt);s.c*=1.-.32*st;float ef=drips(uv,9,3,.18,1.2,29)*(1.-dirt);s.c=mix(s.c,hx(0xb7b3a8),ef*.4);
  float bl=ss(-.05,.35,F(3,3,5,30));s.c*=mix(1.,.8,bl);
  if(dirt>0.){float g=ss(-.25,.3,F(4,4,5,31)+.2*F(40,40,3,32));s.c=mix(s.c,hx(0x5c4d39)*(1.+.4*F(120,120,2,33)),g*.62*dirt);s.r=mix(s.r,.92,g);
    float oil=ss(.24,.42,F(5,5,4,34));s.c*=1.-.55*oil*dirt;s.r=mix(s.r,.42,oil*.7*dirt);float sc=scr(uv,5,.6,.0009,0.,1.,35);s.c=mix(s.c,s.c*1.35,sc*.5);s.h-=sc*.0004;peb(s,uv,110,.12,.12,.38,.15,.5,36);}
  float al=ss(.2,.45,F(6,6,5,37))*(1.-dirt);s.c=mix(s.c,s.c*hx(0xa9b089)*1.6,al*.4);
}`,
asphalt: /* glsl */`
void surf(vec2 uv,inout S s){
  s.c=hx(0x33322f)*(1.+.4*F(200,200,2,1));s.h=F(5,5,4,2)*.005+F(200,200,2,3)*.001;s.r=.9;vec3 id;
  for(int i=0;i<3;i++){int n=i==0?230:i==1?140:86;vec3 q=stones(uv,n,.72-.14*float(i),.22,.5,.5,10+i,id);float k=ss(.02,.12,q.x);s.c=mix(s.c,mix(hx(0x3a3936),hx(0x7d7a73),id.x*id.x)*(.85+.3*id.z),k*mix(.5,.9,sat(.5+F(4,4,4,15))));s.h+=q.x*uSize.x/float(n)*.34;}
  float ck=max(cracks(uv,2,.014,.45,21),cracks(uv,8,.05,.72,22));s.h-=ck*.006;s.c*=1.-.75*ck;
  float seal=(1.-ss(.012,.016,abs(uv.x*uSize.x-1.1-.12*F(2,3,4,25))))*ss(-.1,.0,F(1,3,2,26)+.1);s.c=mix(s.c,hx(0x141414),seal);s.h=mix(s.h,.004,seal);s.r=mix(s.r,.5,seal);
  float d=ss(-.05,.4,F(3,3,5,31));s.c=mix(s.c,hx(0x5e564a)*(1.+.3*F(150,150,2,32)),d*.5*ss(.003,-.003,s.h-.003+d*-.003));
}`,
plywood: /* glsl */`
void surf(vec2 uv,inout S s){ // one 2.44 x 1.22 sheet per tile, face grain along U
  vec2 P=uv*uSize;float wr=F(3,3,3,1);vec2 w=uv+vec2(0.,.05*fb(uv,1,3,3,2));float cath=fb(w,1,9,2,3)*1.2+wr*.1;float ring=abs(fract(cath*9.)-.5)*2.;ring=pow(ring,1.7);
  float fib=F(12,420,3,5),pore=ss(.28,.5,F(26,512,2,6));s.c=mix(hx(0x9b8464),hx(0x786249),ring*.75);s.c*=1.+.3*fib;s.c*=1.-.35*pore;s.h=ring*.00022+fib*.00028-pore*.0003;s.r=.82;
  vec3 id;vec2 kp=uv*vec2(5,4);ivec2 ki=ivec2(floor(kp));for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 a=h3(ki+ivec2(x,y),ivec2(5,4),7),b=h3(ki+ivec2(x,y),ivec2(5,4),8);if(b.x>.42)continue;vec2 d=(fract(kp)-vec2(x,y)-a.xy)*uSize/vec2(5,4);
    if(b.x<.2){float e=length(d/vec2(.045,.02*sat(1.-pow(abs(d.x)/.05,2.))+1e-3));vec2 q=d/vec2(.05,.022);e=length(vec2(q.x,q.y*(1.+q.x*q.x*.8)));float in_=1.-ss(.94,1.,e),ln=in_*ss(.86,.95,e);vec3 pc=mix(hx(0xb29467),hx(0x8d6d45),a.z)*(1.+.25*F(9,300,3,30));s.c=mix(s.c,pc,in_);s.c*=1.-.5*ln;s.h-=ln*.0004;} // football patch
    else{float r=length(d*vec2(.75,1.))+.0025*F(40,40,2,9);float k=1.-ss(.008+.007*b.y,.012+.008*b.y,r);float hal=exp(-r*r*900.);s.c=mix(s.c,hx(0x3d2614),k*.85);s.c*=1.-.35*hal*(1.-k);s.h-=k*.0005;}}
  float ed=min(min(P.x,uSize.x-P.x),min(P.y,uSize.y-P.y))+.02*F(9,9,4,11);
  // edges drink water: they swell, go grey-black and the veneer splits
  float sw=exp(-max(ed,0.)*32.);s.h+=sw*.0045*(.7+F(20,20,3,12));float real=min(min(P.x,uSize.x-P.x),min(P.y,uSize.y-P.y));float gap=1.-ss(.0015,.004,real);s.h-=gap*.012;s.c*=1.-.8*gap;
  float gr=sat(ss(-.3,.35,F(3,4,5,13))*.75+sw*.7);s.c=mix(s.c,hx(0x7b746a)*(1.+.45*fib)*(1.-.25*ring),gr*.7);s.c*=1.-.55*sat(sw*1.1)*sat(.6+F(14,14,4,14));
  float chk=ss(.32,.4,F(10,260,2,15)+.25*sw);s.h-=chk*.0006;s.c*=1.-.45*chk;
  vec2 g=P-vec2(uSize.x*.5,.0);float sx=P.x-floor(P.x/.305+.5)*.305;float sy=min(P.y,uSize.y-P.y)-.03;float sr=length(vec2(sx,sy));float hd=1.-ss(.0036,.0044,sr);s.c=mix(s.c,hx(0x55483b),hd);s.h=mix(s.h,-.0008,hd);s.m=hd*.7;s.r=mix(s.r,.55,hd);s.c=mix(s.c,hx(0x4a2c18),(1.-hd)*exp(-sr*170.)*.8);
  float dr=drips(uv,26,3,.35,1.1,16);s.c*=1.-.34*dr;float blk=ss(.22,.4,F(8,8,5,17)+.1*F(80,80,2,18));s.c=mix(s.c,hx(0x2f2a24),blk*.4);
  float pr=ink((P-vec2(1.42,.66))/vec2(.62,.155),vec4(0.,.75,1.,.25))*ss(-.35,.05,F(30,30,3,19)+fib*.6+.05);s.c=mix(s.c,hx(0x27303a),pr*.72);
  float sc=scr(uv,6,.4,.0006,0.,1.,20);s.c=mix(s.c,s.c*1.35,sc*.6);s.h-=sc*.0003;
}`,
osb: /* glsl */`
void surf(vec2 uv,inout S s){
  vec2 P=uv*uSize;vec3 col=hx(0x5e4b34);float top=-1.,ht=0.;float fibre=0.;
  for(int L=0;L<7;L++){int nx=17+L*3,ny=15+L*2;vec2 p=uv*vec2(nx,ny);ivec2 i=ivec2(floor(p));for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 c=i+ivec2(x,y);vec3 a=h3(c,ivec2(nx,ny),L*7+1),b=h3(c,ivec2(nx,ny),L*7+2),e=h3(c,ivec2(nx,ny),L*7+3);
    vec2 d=(fract(p)-vec2(x,y)-a.xy)*uSize/vec2(nx,ny);float t=(a.z-.5)*2.2;d=mat2(cos(t),-sin(t),sin(t),cos(t))*d;vec2 hs=vec2(mix(.03,.075,b.x),mix(.009,.024,b.y));vec2 q=abs(d+vec2(d.y*(e.x-.5),0.))-hs;float m=max(q.x+.0035*sin(d.y*330.+e.y*9.)+.0012*sin(d.y*1300.+e.x*30.)+d.y*(e.z-.5)*1.4,q.y+.0012*sin(d.x*120.+e.x*20.));
    if(m<0.&&b.z>top){top=b.z;float f=sin(d.y*mix(2600.,4200.,e.x)+sin(d.x*40.+e.y*9.)*1.4)*.5+.5;fibre=f;col=mix(mix(hx(0x86704f),hx(0xb0966c),e.z),hx(0x674e36),step(.86,e.y)*.8)*(.9+.14*f);ht=b.z*.0011+f*.00012+(d.x*(e.x-.5)+d.y*(e.y-.5))*.014-ss(-.0012,0.,m)*.0005;}}}
  s.c=col;s.h=ht;s.r=.7;float real=min(min(P.x,uSize.x-P.x),min(P.y,uSize.y-P.y)),sw=exp(-max(real+.03*F(7,7,4,40),0.)*24.);s.h+=sw*.006*(.8+F(24,24,3,41));float gap=1.-ss(.0015,.004,real);s.h-=gap*.012;
  float gr=sat(ss(-.25,.4,F(3,4,5,42))*.65+sw*.75);s.c=mix(s.c,mix(hx(0x8c8478),hx(0x5a544b),1.-dot(col,vec3(1.1))),gr*.75);s.r=mix(s.r,.9,gr);s.c*=1.-.8*gap;s.c*=1.-.35*sw;s.c*=1.-.3*drips(uv,24,3,.35,1.1,43);
  float pr=ink((P-vec2(.3,.42))/vec2(.8,.2),vec4(0.,.5,1.,.25))*ss(-.3,0.,F(50,50,3,44)+.12);s.c=mix(s.c,hx(0x3a2016),pr*.7);
  float sx=P.x-floor(P.x/.305+.5)*.305,sr=length(vec2(sx,min(P.y,uSize.y-P.y)-.03)),hd=1.-ss(.0036,.0044,sr);s.c=mix(s.c,hx(0x55483b),hd);s.m=hd*.7;
}`,
planks: /* glsl */`
void surf(vec2 uv,inout S s){ // 8 boards of 150 mm along U, butt joints staggered; uP.x = 1: one solid timber, no gaps, joints or nails
  float solid=1.-uP.x;
  float by=uv.y*8.;int bi=int(floor(by));vec3 b=h3(ivec2(0,uP.x>.5?1:bi),ivec2(1,8),1);float jx=fract(uv.x-b.x);vec3 b2=h3(ivec2(3,uP.x>.5?2:bi),ivec2(5,8),2);float v=fract(by)-.5;
  vec2 q=vec2(uv.x+b.x,(uv.y+b2.y*3.));vec2 w=q+vec2(0.,.012*fb(uv+b.y,2,6,3,3));float kn=0.,kd=0.;vec3 id;
  // knots bend the grain around them
  vec2 kp=vec2(uv.x*5.,by);int kx=int(floor(kp.x));for(int x=-1;x<=1;x++){vec3 a=h3(ivec2(kx+x,bi),ivec2(5,8),4);if(a.z>.45)continue;vec2 d=vec2((fract(kp.x)-float(x)-a.x)*uSize.x/5.,(v-(a.y-.5)*.6)*.15);float r=length(d*vec2(.6,1.)),R=.006+.012*a.z;w.y+=.028*exp(-r*r/(R*R*3.5))*sign(d.y);kn=max(kn,1.-ss(R*.8,R*1.05,r+.001*F(50,50,2,5)));kd=max(kd,exp(-r*r/(R*R*3.)));}
  float g=fb(w,2,56,3,6),ring=pow(abs(fract(g*3.2+b2.z)-.5)*2.,2.2),fib=F(18,520,3,7);
  vec3 fresh=mix(hx(0x786044),hx(0x54402d),ring*.8),grey=mix(hx(0x7f7769),hx(0x4d463c),ring*.75);float we=sat(.62+b2.x*.4-.2+F(3,8,4,8)*.9);s.c=mix(fresh,grey,we)*(1.+.38*fib)*mix(.75,1.15,b2.y);s.h=-ring*.0009*we+fib*.0006-v*v*.007*solid;s.r=.86;
  s.c=mix(s.c,hx(0x2f1f13),kn*.8);s.c*=1.-.3*kd*(1.-kn);s.h+=kn*.0008;
  float ck=ss(.36,.42,F(5,190,3,9)+.1*F(3,8,2,10));s.h-=ck*.0022;s.c*=1.-.62*ck;
  float gp=.5-abs(v)-.012*F(12,40,2,11);gp=mix(1.,gp,solid);float gap=1.-ss(.012,.032,gp);s.h-=gap*.014;s.c*=1.-.85*gap;s.h-=(1.-ss(.0,.09,gp))*.0018;s.c=mix(s.c,s.c*1.25,(1.-ss(.03,.07,gp))*(1.-gap)*.5);
  float jd=min(jx,1.-jx)*uSize.x+uP.x*9.;float jn=1.-ss(.0012,.0035,jd+.001*F(20,90,2,12));s.h-=jn*.012;s.c*=1.-.8*jn;s.c*=1.-.3*exp(-jd*24.);
  vec2 nd=vec2(min(abs(jd-.03),1.),(abs(v)-.27)*.15);float mid=abs(jx-.5)*uSize.x;nd.x=min(nd.x,mid);float nr=length(nd),nl=(1.-ss(.0038,.0046,nr))*solid;nr+=uP.x;s.c=mix(s.c,hx(0x3e2618),nl);s.m=nl*.4;s.h=mix(s.h,-.0014,nl);float dy=max(0.,-(nd.y));s.c=mix(s.c,hx(0x241a13),(1.-nl)*exp(-nr*110.)*.7);
  s.c*=1.-.4*ss(.05,.45,F(6,10,5,13));
}`,
bark: /* glsl */`
void surf(vec2 uv,inout S s){ // pine; uP.x = birch
  vec3 id;if(uP.x<.5){vec2 w=uv+vec2(.03*F(5,3,4,1),.05*F(5,3,4,2));float f1=rdg(w,8,2,2,3),f2=rdg(w+.01*F(20,20,2,6),17,6,2,4),fis=max(ss(.62,.93,f1),ss(.72,.98,f2)*.65);
    float lay=F(26,34,4,5),stp=ss(-.02,.02,lay)*.5+ss(.18,.21,lay)*.5;s.h=(1.-fis)*.013+stp*.0026+F(60,40,3,7)*.002+F(180,140,2,8)*.0007;
    s.c=mix(mix(hx(0x5c5046),hx(0x81756a),sat(.5+F(9,6,4,9))),hx(0x86695a),stp*.4*sat(.5+F(7,5,3,10)*2.));s.c=mix(s.c,hx(0x2e2620),fis*.85)*(1.+.45*F(120,60,3,11));float li=ss(.16,.28,F(8,8,5,12)+.2*F(70,70,2,13));s.c=mix(s.c,hx(0x7b7f6e),li*.5*(1.-fis));s.r=.94;}
  else{float lo=F(3,5,5,1);s.c=mix(hx(0xa39d92),hx(0xc9c4ba),sat(.6+lo))*(1.+.12*F(8,160,3,2));s.h=F(4,60,3,3)*.0009;s.r=.72;s.c=mix(s.c,hx(0xb08c72),ss(.15,.45,F(4,9,4,4))*.45);
    vec2 p=uv*vec2(9,46);ivec2 i=ivec2(floor(p));for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 a=h3(i+ivec2(x,y),ivec2(9,46),5),b=h3(i+ivec2(x,y),ivec2(9,46),6);if(b.x>.45)continue;vec2 d=fract(p)-vec2(x,y)-a.xy;d.y+=.1*F(40,40,2,7);float k=(1.-ss(.6,1.,length(d/vec2(.1+.55*b.y*b.y,.1+.16*b.z))));s.c=mix(s.c,hx(0x3a332d),k*.85);s.h+=k*.0012;}
    float rough=ss(.2,.34,F(4,5,5,8)+.2*rdg(uv,9,5,3,9)-.08);s.c=mix(s.c,mix(hx(0x211c18),hx(0x5a5149),sat(.5+F(40,20,3,10))),rough);s.h+=rough*(.004+.012*rdg(uv,14,7,3,11));s.r=mix(s.r,.94,rough);float pe=scr(uv,5,.5,.002,0.,.04,12);s.c*=1.-.4*pe;s.h+=pe*.0015;}
  
}`,
corrugated: /* glsl */`
void surf(vec2 uv,inout S s){ // uP.x 0 = container trapezoid (278 mm pitch, 36 mm deep), 1 = roofing sheet (sine 80 mm)
  float edge;if(uP.x<.5){float t=abs(fract(uv.x*8.)-.5)*2.;float k=sat((t-.26)/.25);k=mix(k,k*k*(3.-2.*k),.35);s.h=k*.036;edge=max(exp(-pow((t-.26)*22.,2.)),exp(-pow((t-.51)*22.,2.)));}
  else{s.h=.0085*cos(uv.x*TAU*24.);edge=.35*sat(cos(uv.x*TAU*24.));}
  s.h+=F(6,4,3,1)*.004;float a=F(4,4,5,2);vec3 paint=hx(0x808080);
  // the tint multiplies this grey; mask keeps rust and primer their own colour
  float fade=sat(.5+a*.9);s.c=paint*mix(.82,1.16,fade)*(1.+.08*F(120,120,3,3));s.r=mix(.5,.74,fade);s.m=0.;s.a=1.;
  s.c*=1.-.2*drips(uv,40,2,.7,1.5,4);float ch=sat(drips(uv,22,3,.25,1.3,5));s.c=mix(s.c,s.c*1.25+.02,ch*.35);
  float n=F(9,9,6,6)+.18*F(70,70,3,7)+edge*.17+(uP.x>.5?.02:0.);float pr=ss(.385,.4,n),st=ss(.43,.455,n),hal=ss(.25,.42,n);
  s.c=mix(s.c,s.c*hx(0xb5a085)*1.6,hal*.3);
  vec3 ru=mix(hx(0x3b2c23),hx(0x745638),sat(.5+F(50,50,4,8)*1.1))*(1.+.35*F(180,180,2,9));if(uP.x>.5)ru=mix(ru,hx(0x8f9290),.12);
  s.c=mix(s.c,hx(0x574a40),pr);s.c=mix(s.c,ru,st);s.a=1.-pr;s.r=mix(s.r,.92,max(pr*.7,st));s.h-=pr*.0003;s.h+=st*(.0004+.0011*F(60,60,4,10));
  float bl=0.;for(int i=1;i<10;i++){float d=float(i)*.011*(1.+.09*float(i));vec2 u=uv+vec2(.0015*F(20,8,2,11),d);float nn=fb(u,9,9,4,6)+.1;float t=uP.x<.5?abs(fract(u.x*8.)-.5)*2.:0.;nn+=.17*max(exp(-pow((t-.26)*22.,2.)),exp(-pow((t-.51)*22.,2.)));bl=max(bl,ss(.44,.52,nn)*(1.-float(i)/10.));}
  bl*=.45+.55*sat(.5+F(130,3,3,12)*1.6);s.c=mix(s.c,hx(0x68492f),bl*.6*(1.-st));s.a*=1.-bl*.6;s.r=mix(s.r,.88,bl*.7);
  float sc=scr(uv,5,.45,.0008,0.,.35,13);s.c=mix(s.c,hx(0xa9a59c),sc*.5*(1.-st));s.a*=1.-sc*.5;s.h-=sc*.0003;
  float gv=drips(uv,60,1,.5,1.6,14);s.c*=1.-.16*gv;
}`,
metalPainted: /* glsl */`
void surf(vec2 uv,inout S s){
  float a=F(3,3,5,1),op=F(90,90,3,2);s.c=hx(0x808080)*mix(.86,1.13,sat(.5+a*.9))*(1.+.06*op);s.h=F(4,4,3,3)*.0016+op*.00007;s.r=mix(.52,.72,sat(.5+a));s.a=1.;
  vec2 wp=uv+.035*vec2(F(5,5,3,30),F(5,5,3,31));float n=fb(wp,7,7,6,6)+.3*F(48,48,4,7)+.02;float w=max(scr(uv,7,.75,.0013,0.,1.,8),scr(uv,11,.6,.0009,.3,.4,19)*.8),w2=scr(uv,17,.8,.0008,.2,.5,9),w3=scr(uv,4,.5,.0024,.1,.35,10);
  float pr=max(ss(.33,.342,n),max(ss(.35,.6,w),ss(.6,.9,w3))),st=max(ss(.385,.4,n),max(ss(.72,.95,w),0.));
  float hal=ss(.2,.38,n);s.c=mix(s.c,s.c*hx(0xb5a085)*1.6,hal*.28);s.c=mix(s.c,s.c*1.3,w2*.45);
  s.c=mix(s.c,hx(0x57493f)*(1.+.2*op),pr);vec3 ru=mix(hx(0x3a2c23),hx(0x72583f),sat(.5+F(60,60,4,11)*1.2)),bare=hx(0x85837d)*(1.+.2*F(8,200,3,12));float rs=sat(ss(.4,.43,n)+.35+F(30,30,3,13));
  s.c=mix(s.c,mix(bare,ru,rs),st);s.m=st*(1.-rs)*.9;s.r=mix(s.r,.75,pr);s.r=mix(s.r,mix(.42,.93,rs),st);s.a=1.-pr;s.h-=pr*.00022+st*.00012;s.h+=st*rs*.0007*(.5+F(70,70,3,14));
  float bl=0.;for(int i=1;i<8;i++){vec2 u=uv+vec2(.003*F(16,8,2,15),float(i)*.012);bl=max(bl,ss(.36,.44,fb(u+wp-uv,7,7,4,6)+.02)*(1.-float(i)/8.));}bl*=.4+.6*sat(.5+F(110,3,3,16)*1.6);s.c=mix(s.c,hx(0x64492f),bl*.45*(1.-pr));s.a*=1.-bl*.45;
  float du=ss(-.05,.4,F(4,4,5,17));s.c=mix(s.c,hx(0x7d705c),du*.2);s.a*=1.-.12*du;s.r=mix(s.r,.86,du*.6);s.c*=1.-.16*drips(uv,22,2,.6,1.4,18);
}`,
metalBare: /* glsl */`
void surf(vec2 uv,inout S s){ // hot-dip galvanised sheet gone dull
  vec3 id,i2;vec4 a=wor(uv+.02*vec2(F(12,12,3,1),F(12,12,3,2)),24,24,3,id);float sp=.5+.5*sin(dot(a.zw,vec2(cos(id.x*TAU),sin(id.x*TAU)))*9.+id.y*6.);s.c=mix(hx(0x7c7f80),hx(0xa0a3a3),id.x*.22+sp*.14+.2);s.c*=1.+.16*F(5,5,5,4);s.h=F(4,4,3,5)*.0011+id.y*.00002;s.m=.92;s.r=mix(.36,.56,id.z*.25+sat(.5+F(6,6,4,6))*.6);
  float ox=ss(-.05,.35,F(5,5,5,7));s.c=mix(s.c,hx(0x94938c),ox*.65);s.r=mix(s.r,.8,ox*.8);s.m*=1.-.6*ox;float wr=drips(uv,26,2,.5,1.5,8);s.c=mix(s.c,hx(0xa9a8a1),wr*.2);s.m*=1.-wr*.4;s.r=mix(s.r,.85,wr*.5);
  float sc=max(scr(uv,9,.6,.0008,0.,1.,9),scr(uv,16,.5,.0006,.1,.3,10)*.6);s.c=mix(s.c,hx(0xb9b9b6),sc*.55);s.r=mix(s.r,.3,sc*.7);s.h-=sc*.00012;
  float n=F(7,7,6,11)+.15*F(80,80,2,12),ru=ss(.36,.46,n);s.c=mix(s.c,mix(hx(0x4c2d1c),hx(0x8c5732),sat(.5+F(60,60,3,13)*1.2)),ru*.9);s.m*=1.-ru;s.r=mix(s.r,.94,ru);s.h+=ru*.0004*F(80,80,3,14);s.c=mix(s.c,hx(0x7a5136),ss(.22,.42,n)*.3);
}`,
rust: /* glsl */`
void surf(vec2 uv,inout S s){
  float a=F(4,4,6,1),b=F(26,26,5,2),c=F(150,150,3,3);s.c=mix(hx(0x3b2920),hx(0x6d4833),sat(.5+a*.7+b*.8));s.c=mix(s.c,hx(0x8d6240),ss(.12,.42,b+c*.4)*.6);s.c=mix(s.c,hx(0x2a1d19),ss(.0,.5,F(7,7,5,4))*.7);s.c*=1.+.42*c;
  vec2 w=uv+.02*vec2(F(9,9,4,5),F(9,9,4,6));float fl=fb(w,6,6,5,7);float t1=ss(.02,.03,fl),t2=ss(.16,.17,fl),t3=ss(.28,.29,fl);s.h=(t1+t2+t3)*.0009+b*.0016+c*.0007;float e=ss(.03,.0,abs(fl-.025))+ss(.02,.0,abs(fl-.165));s.c*=1.-.25*e;s.c=mix(s.c,s.c*hx(0xc9a184)*1.5,t2*.4);
  vec3 id;vec3 p=stones(uv,60,.35,.12,.42,0.,8,id);s.h-=p.x*.008;s.c*=1.-.3*step(.001,p.x);s.m=.12;s.r=.95;s.c=mix(s.c,hx(0x7a5438),drips(uv,20,3,.5,1.3,9)*.45);
}`,
steelPlate: /* glsl */`
void surf(vec2 uv,inout S s){ // shot-up AR500: mill scale, ground patches, lead splash with shallow craters
  float a=F(3,3,5,1);s.c=mix(hx(0x6b6a68),hx(0x8d8b86),sat(.5+a));s.r=.5+.15*F(20,20,4,2);s.m=.9;s.h=F(4,4,3,3)*.0006+F(120,120,2,4)*.00005;float br=F(4,240,3,5);s.c*=1.+.22*br;s.r+=br*.08;
  float ru=ss(.12,.38,F(6,6,6,6)+.15*F(70,70,2,7));s.c=mix(s.c,mix(hx(0x5d3a24),hx(0x8b5a35),sat(.5+F(50,50,3,8))),ru*.7);s.m*=1.-.75*ru;s.r=mix(s.r,.88,ru);
  for(int L=0;L<3;L++){int n=5+L*3;vec2 p=uv*float(n);ivec2 i=ivec2(floor(p));for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 A=h3(i+ivec2(x,y),ivec2(n),20+L),B=h3(i+ivec2(x,y),ivec2(n),30+L);if(B.x>.8)continue;vec2 d=(fract(p)-vec2(x,y)-A.xy)*uSize.x/float(n);float r=length(d)*1000.,an=atan(d.y,d.x);
    float R=mix(3.,6.5,B.y),ray=.6*gn(vec2(an/TAU*11.,A.z*9.),ivec2(11,97),60+L)+.45*gn(vec2(an/TAU*31.,A.x*9.),ivec2(31,97),61+L)+.42;float reach=R*mix(2.6,7.,B.z)*(.45+.75*ray);
    float lead=(1.-ss(reach*.45,reach,r+2.5*F(60,60,3,9)));float cr=1.-ss(R*.75,R,r);float rim=exp(-pow((r-R*1.08)/(R*.16),2.));vec3 lc=mix(hx(0x5a5b5d),hx(0xa8a9a8),sat(.35+ray*.6-r/reach*.4));s.c=mix(s.c,lc,lead*.92);s.m=mix(s.m,.75,lead);s.r=mix(s.r,.5,lead*.8);s.h+=lead*.00016*ray;
    float dish=sat(1.-r*r/(R*R));s.h+=-dish*.0011+rim*.00045;s.c=mix(s.c,hx(0x8f9090)*(.6+.6*sat(r/R)),cr*.8);s.r=mix(s.r,.42,cr);s.c=mix(s.c,hx(0xacaeae),rim*.4);
    float hz=exp(-r/(R*4.));s.c=mix(s.c,hx(0x2f2d2b),hz*.25*(1.-lead));}}
  float sc=scr(uv,8,.5,.0011,0.,1.,40);s.c=mix(s.c,hx(0xb4b2ad),sc*.4);s.h-=sc*.0001;
}`,
charred: /* glsl */`
void surf(vec2 uv,inout S s){
  float a=F(3,3,6,1),b=F(24,24,5,2),c=F(160,160,2,3);s.c=mix(hx(0x0f0e0d),hx(0x2b2623),sat(.5+a+b*.4));s.h=b*.0014+c*.0004+F(5,5,3,4)*.003;s.r=.93;s.m=.1;
  vec3 id;vec4 w=wor(uv+.02*F(14,14,3,5),34,34,6,id);float bl=ss(.05,.3,F(6,6,4,7));s.h+=bl*(ss(.0,.35,w.y-w.x)*.0012);s.c*=1.-.35*bl*(1.-ss(0.,.12,w.y-w.x));
  float ox=ss(.06,.4,F(5,5,6,8)+.1*c);s.c=mix(s.c,mix(hx(0x3a271f),hx(0x6e4a36),sat(.5+b*1.3)),ox*.8);s.m*=1.-ox;float ash=ss(.12,.5,F(6,6,6,9)+.15*c);s.c=mix(s.c,hx(0x7d7871)*(1.+.4*c),ash*.42);s.r=.95;
  float bare=ss(.36,.42,F(9,9,5,10));s.c=mix(s.c,hx(0x504f4e),bare*.7);s.m=mix(s.m,.8,bare);s.r=mix(s.r,.55,bare);s.c=mix(s.c,hx(0x55392a),drips(uv,18,2,.35,1.3,11)*.3);
}`,
sandbag: /* glsl */`
void surf(vec2 uv,inout S s){
  vec2 w=uv+.0035*vec2(F(9,9,3,1),F(9,9,3,2));vec3 t=weave(w,int(uP.x),int(uP.x),3);float fz=F(170,170,2,4);float yarn=t.y>.5?F(256,40,2,5):F(40,256,2,6);
  float gapy=ss(.12,.42,t.x);s.h=t.x*.0011+yarn*.0002+F(4,4,4,7)*.004+(rdg(uv,3,4,2,8)-.5)*.003;s.c=mix(hx(0x75694f),hx(0x968a6d),sat(t.z*.75+t.x*.35))*(1.+.4*yarn);s.c*=mix(.34,1.,gapy);s.c*=1.+.2*fz;s.r=.95;
  float d=ss(-.1,.4,F(4,4,5,9));s.c=mix(s.c,hx(0x5a4d3c),d*.28);float da=ss(.0,.45,F(3,3,4,10));s.c*=1.-.08*da;float mo=ss(.24,.42,F(6,6,5,11));s.c=mix(s.c,hx(0x555636)*(.5+.5*gapy),mo*.2);
  vec3 id;for(int i=0;i<2;i++){vec3 b=blades(uv,14+i*9,.3,.9,.012,0.,1.,20+i,id);s.c=mix(s.c,hx(0xa3936e),b.x*.7);s.h+=b.x*.0005;}
}`,
hesco: /* glsl */`
void surf(vec2 uv,inout S s){ // 76 mm welded mesh pressed into needle-felt
  vec2 g=uv*12.,f=fract(g)-.5;float bulge=cos(f.x*PI)*cos(f.y*PI);float lo=F(3,3,3,1);float fel=F(200,200,3,2);float hair=0.;vec3 id;for(int i=0;i<3;i++){vec3 b=blades(uv,52+i*11,.8,1.2,.03,0.,1.,5+i,id);hair=max(hair,b.x*id.x);}
  s.h=bulge*.0075*(1.+lo)+fel*.0006+F(20,20,3,3)*.0025+hair*.0002;s.c=mix(hx(0x7a6c52),hx(0x9c8d6f),sat(.5+F(5,5,5,4)))*(1.+.28*fel)*(1.+.14*hair);s.c=mix(s.c,hx(0x57493a),ss(0.,.45,F(4,4,5,6))*.6);s.c*=1.-.3*drips(uv,24,2,.6,1.5,7);s.r=.96;s.c*=mix(.85,1.,ss(0.,.3,bulge));s.a=1.;
  // vertical wires in front of horizontal ones, spot-welded at crossings
  vec2 d=(.5-abs(f))*.076;float jx=.0012*F(12,24,2,8),R=.0021;float hw=1.-ss(R*.86,R,d.y+jx),vw=1.-ss(R*.86,R,d.x+jx);float hh=sqrt(sat(1.-pow(d.y/R,2.)))*R,vh=sqrt(sat(1.-pow(d.x/R,2.)))*R;
  float sh=max(exp(-pow(max(d.y-R,0.)/.004,2.)),exp(-pow(max(d.x-R,0.)/.004,2.)));s.c*=1.-.4*sh;float wire=max(hw,vw);vec3 wc=mix(hx(0x83857f),hx(0x9d9e98),sat(.5+F(60,60,2,9)));float ru=ss(.1,.3,F(9,9,4,10)+.35*exp(-dot(d,d)*30000.));wc=mix(wc,hx(0x70452a),ru*.8);
  s.c=mix(s.c,wc,wire);s.m=wire*(1.-ru)*.75;s.r=mix(s.r,mix(.5,.9,ru),wire);s.a=1.-wire;if(wire>0.)s.h=mix(s.h,0.0105+max(hw>0.?hh:0.,vw>0.?vh+R*1.2:0.),wire);
}`,
canvas: /* glsl */`
void surf(vec2 uv,inout S s){ // ripstop: fine plain weave with doubled yarns every 6 mm
  vec2 w=uv+.002*vec2(F(5,5,3,1),F(5,5,3,2));vec3 t=weave(w,180,180,3);vec2 r=abs(fract(w*uP.x)-.5);float rip=max(ss(.42,.46,r.x),ss(.42,.46,r.y));float fold=rdg(uv+.05*F(2,2,3,4),3,2,4,5);
  s.h=t.x*.00028+rip*.00035+(fold-.4)*.006+F(5,5,3,6)*.003;s.c=hx(0x808080)*(.72+.34*t.x+.18*(t.z-.5))*(1.+.14*rip);s.c*=mix(.82,1.14,sat(.5+F(4,4,5,7)));s.r=.9;s.a=1.;
  float fa=ss(.55,.9,fold);s.c=mix(s.c,s.c*1.22+.012,fa*.5);float da=ss(.1,.38,F(3,3,5,8));s.c*=1.-.14*da;float wm=exp(-pow(abs(da-.5)*9.,2.));s.c*=1.-.1*wm;float mu=ss(.2,.42,F(7,7,5,9)+.1*F(60,60,2,10));s.c=mix(s.c,hx(0x5e503d),mu*.28);s.a=1.-mu*.2;
}`,
rubber: /* glsl */`
void surf(vec2 uv,inout S s){ // uP.x 1 = tyre tread: U runs round the wheel, V across a 0.3 m tread
  s.c=mix(hx(0x1c1b1b),hx(0x302e2c),sat(.5+F(4,4,5,1)))*(1.+.25*F(180,180,2,2));s.h=F(160,160,2,3)*.00025;s.r=.84;float low=0.;
  if(uP.x>.5){float v=uv.y,c=abs(v-.5)*2.;float zz=.03*sin(uv.x*TAU*10.);float g1=1.-ss(.022,.03,abs(c-.36+zz)),g2=1.-ss(.03,.038,abs(fract(uv.x*10.+c*.55)-.5)*2.*.22);g2*=ss(.12,.16,c);float g0=1.-ss(.012,.018,abs(v-.5+zz*.5)*2.);float g=max(max(g1,g2),g0);float sipe=(1.-ss(.05,.09,abs(fract(uv.x*40.+c*2.)-.5)))*(1.-g);s.h+=-g*.011-sipe*.002-ss(.86,1.,c)*.006;low=g;s.c*=1.-.3*g;}
  float ck=cracks(uv,26,.09,.62,4);s.h-=ck*.0005;s.c*=1.-.3*ck;float d=ss(-.3,.35,F(5,5,5,5)+.2*F(60,60,3,6)+low*.35);s.c=mix(s.c,hx(0x655b4c)*(1.+.3*F(140,140,2,7)),d*(.2+.5*low));s.r=mix(s.r,.95,d);float sc=scr(uv,8,.5,.0014,0.,1.,8);s.c=mix(s.c,hx(0x4b4845),sc*.5);s.h-=sc*.0002;
}`,
brick: /* glsl */`
void surf(vec2 uv,inout S s){ // 250x65 stretcher bond, 10 mm joints: 8 x 12 per tile
  vec2 P=uv*vec2(8,12);int row=int(floor(P.y));P.x+=(row&1)==1?.5:0.;ivec2 bi=ivec2(int(floor(P.x))%8,row);vec2 f=fract(P)-.5;vec3 a=h3(bi,ivec2(8,12),1),b=h3(bi,ivec2(8,12),2);vec2 c=vec2(.26,.075);
  vec2 q=abs(f)*c+vec2(.0012*F(60,30,3,3),.0012*F(60,30,3,4))+vec2((a.x-.5)*.003,(a.y-.5)*.002)*sign(f);vec2 hs=vec2(.125,.0325);float cr=.0035;vec2 e=q-hs+cr;float sd=length(max(e,0.))+min(max(e.x,e.y),0.)-cr;float dm=ss(.3,.5,F(32,16,4,5)+step(.87,b.z)*.35);sd+=dm*.012;
  float br=1.-ss(-.0016,.0008,sd);float g=F(280,140,3,6),lo=F(40,20,4,7);vec3 bc=mix(hx(0x64443a),hx(0x86604f),a.z);bc=mix(bc,hx(0x4a3630),step(.86,b.x)*.6);bc=mix(bc,hx(0x94775c),step(.9,b.y)*.45);bc*=1.+.45*g+.35*lo;
  vec3 mc=mix(hx(0x7b766b),hx(0x9a9486),sat(.5+F(100,50,3,8)))*(1.+.35*g);s.c=mix(mc,bc,br);s.h=mix(-.0055+F(120,60,3,9)*.002+g*.0006,(a.x-.5)*.0025+lo*.0014+g*.0005+dot(f,b.xy-.5)*.004,br);s.r=.92;
  float pt=ss(.42,.6,F(220,110,2,10));s.h-=pt*.0016*br;s.c*=1.-.35*pt*br;s.c=mix(s.c,hx(0xb6afa2),ss(.12,.42,F(10,5,5,11)+.1*g)*.28);s.c*=1.-.3*ss(.05,.42,F(6,4,5,12));s.c*=1.-.25*drips(uv,36,2,.5,1.5,13);
}`,
plaster: /* glsl */`
void surf(vec2 uv,inout S s){
  float tr=fb(uv+.03*F(4,4,2,1),9,14,4,2),g=F(220,220,2,3);s.h=tr*.0022+g*.0002+F(3,3,3,4)*.004;s.c=hx(0x808080)*mix(.86,1.1,sat(.5+F(3,3,5,5)))*(1.+.1*g);s.r=.9;s.a=1.;
  float n=F(4,4,6,6)+.1*F(50,50,3,7),pk=ss(.23,.236,n),dp=ss(.36,.37,n);// paint skin, then the render coat falls off
  s.c=mix(s.c,mix(hx(0x868176),hx(0x9d978a),sat(.5+F(40,40,3,8)))*(1.+.3*g),pk);s.h-=pk*.0016;s.a=1.-pk;
  if(dp>0.){vec2 P=uv*uSize/vec2(.26,.075);int row=int(floor(P.y));P.x+=(row&1)==1?.5:0.;vec2 f=abs(fract(P)-.5)*vec2(.26,.075);float sd=max(f.x-.125,f.y-.0325)+.002*F(60,60,3,9);float br=1.-ss(-.002,.002,sd);s.c=mix(s.c,mix(hx(0x817b6f),hx(0x84503a)*(1.+.4*F(50,50,3,10)),br),dp);s.h-=dp*(.012-br*.004)-g*.0008*dp;}
  float ck=max(cracks(uv,3,.012,.5,11),cracks(uv,9,.03,.72,12));s.h-=ck*.0014;s.c*=1.-.5*ck;float da=ss(.0,.4,F(3,3,5,13));s.c=mix(s.c,s.c*hx(0xc2b592)*1.45,da*.6);s.c*=1.-.3*drips(uv,18,2,.6,1.6,14);
  float sc=scr(uv,7,.5,.0011,0.,1.,15);s.c*=1.-.25*sc;
}`,
tile: /* glsl */`
void surf(vec2 uv,inout S s){
  vec2 p=uv*8.;ivec2 i=ivec2(floor(p));vec2 f=fract(p)-.5;vec3 a=h3(i,ivec2(8),1),b=h3(i,ivec2(8),2);vec2 q=.5-abs(f);float e=min(q.x,q.y)*.15+.0003*F(60,60,2,3);float t=ss(.0015,.0022,e);float miss=step(.975,b.x);
  s.c=mix(hx(0xb4b2a6),hx(0xc9c6b9),a.x);s.c*=1.+.06*F(20,20,3,4);s.h=.0035*t-.0012*exp(-max(e-.002,0.)*700.)*t+dot(f,a.yz-.5)*.0014*t+F(18,18,2,5)*.0002;s.r=mix(.95,.16+.12*sat(.5+F(6,6,4,6)),t);
  vec3 gr=mix(hx(0x4a4439),hx(0x7a7468),sat(.5+F(50,50,3,7)));s.c=mix(gr,s.c,t);float cz=(1.-ss(.0,.035,abs(dot(f,vec2(cos(b.y*TAU),sin(b.y*TAU)))-(b.z-.5)*.4+.03*F(16,16,3,8))-.0))*step(.78,a.z);cz=ss(.75,1.,cz);s.c*=1.-.7*cz*t;s.h-=cz*.0008*t;
  float ch=ss(.3,.33,F(11,11,5,9)+.12*(1.-ss(0.,.03,e)))*t;s.c=mix(s.c,hx(0x8a7d70),ch);s.h-=ch*.0015;s.r=mix(s.r,.9,ch);
  s.c=mix(s.c,gr*(1.+.2*F(140,140,2,10)),miss);s.h=mix(s.h,-.004+.0012*F(20,60,3,11),miss);s.r=mix(s.r,.95,miss);float d=ss(-.1,.45,F(4,4,5,12)+.12*(1.-ss(.0,.02,e)));s.c=mix(s.c,hx(0x6b6150),d*.55);s.r=mix(s.r,.75,d*.75);s.c*=1.-.25*drips(uv,24,2,.5,1.5,13);
}`,
glass: /* glsl */`
void surf(vec2 uv,inout S s){ // alpha = how much dirt hides what is behind
  float d=ss(-.2,.5,F(3,3,6,1)),dr=drips(uv,34,3,.5,1.4,2);vec3 id;vec3 sp=stones(uv,46,.5,.08,.4,0.,3,id);float rim=ss(.6,.95,sp.z)*step(.001,sp.x);float f=sat(d*.32+dr*.22+rim*.16+.05*F(200,200,2,4));s.c=mix(hx(0x6f7a72),hx(0x9c937f),d);s.a=.12+f;s.r=mix(.05,.6,sat(f*1.4));s.h=F(3,3,2,5)*.0006;float sc=scr(uv,9,.4,.0007,0.,1.,6);s.a+=sc*.2;
}`,
camoNet: /* glsl */`
void surf(vec2 uv,inout S s){ // cloth strips knotted into a string net; alpha = coverage
  vec3 id;float a=0.,ht=0.;vec3 c=vec3(0);vec2 w=uv+.012*vec2(F(9,9,3,1),F(9,9,3,2));
  vec2 n=abs(fract(w*20.)-.5);float net=max(1.-ss(.02,.032,min(n.x,n.y)),1.-ss(.05,.07,length(n)));if(net>.4){a=1.;c=hx(0x47433a)*(.8+.4*wn(uv,400,42));ht=-.004;}
  float z=F(3,3,4,31)+.1*F(14,14,2,33);vec3 k0=z>.08?hx(0x4f5339):z>-.14?hx(0x777156):hx(0x5c4f41);
  for(int i=0;i<9;i++){vec3 b=blades(w,11+(i*5)%7,.72,1.3,.24,float(i)*1.3,.7,50+i*3,id);if(b.y<.12+.1*sin(b.z*22.+id.x*9.))continue;float k=float(i)/8.;vec3 k1=id.z>.8?hx(0x6a654b):k0;
    float fold=sin(b.y*5.+id.x*6.)*.5+.5;a=1.;c=k1*mix(.7,1.2,id.x)*(.62+.38*k)*(.7+.4*fold)*(1.+.25*F(140,140,2,32));ht=.002+k*.012+fold*.0035;}
  s.c=a>.5?c:hx(0x4a4736);s.h=ht;s.a=a;s.r=.93;
}`,
paper: /* glsl */`
void surf(vec2 uv,inout S s){
  float f=F(120,120,3,1),c=rdg(uv+.04*F(3,3,2,2),2,3,3,3);s.c=hx(0xd8d1be)*(1.+.06*f)*mix(.95,1.03,sat(.5+F(3,3,4,4)));s.h=f*.00004+(c-.4)*.0016+F(6,6,3,5)*.0011;float cr=ss(.93,.985,c);s.c*=1.-.09*cr;vec3 id;vec3 b=blades(uv,60,.35,1.,.02,0.,1.,6,id);s.c*=1.-.08*b.x;
  s.c=mix(s.c,hx(0x9b8a6a),ss(.15,.42,F(4,4,5,7))*.3);s.r=.9;
}`,
cardboard: /* glsl */`
void surf(vec2 uv,inout S s){ // B-flute telegraphs through as faint vertical lines
  float fl=cos(uv.x*TAU*120.);float f=F(150,150,3,1);s.c=mix(hx(0x8d6c45),hx(0xa98558),sat(.5+F(4,4,5,2)*.8))*(1.+.12*f)*(1.+.035*fl);s.h=fl*.00008+F(4,4,3,3)*.0022+f*.00006;s.r=.88;vec3 id;for(int i=0;i<2;i++){vec3 b=blades(uv,60+i*23,.5,1.,.016,0.,1.,6+i,id);s.c*=1.+(id.x-.5)*.35*b.x;}
  float cr=scr(uv,3,.6,.004,0.,1.,9);s.h-=cr*.0008;s.c=mix(s.c,s.c*1.18,cr*.6);float wet=ss(.12,.3,F(3,3,5,10));s.c*=1.-.2*wet;s.c*=1.-.15*exp(-pow((wet-.4)*7.,2.));
  float sc=ss(.4,.8,scr(uv,8,.4,.0022,0.,1.,11));s.c=mix(s.c,hx(0xb69a72),sc*.6);s.h-=sc*.0003;float pr=ink((uv*uSize-vec2(.12,.2))/vec2(.56,.14),vec4(0.,.25,1.,.25))*ss(-.35,0.,f+.12);s.c=mix(s.c,hx(0x2a211b),pr*.78);
}`,
plastic: /* glsl */`
void surf(vec2 uv,inout S s){ // moulded HDPE: orange peel, chalking, scuffs
  float op=F(130,130,2,1);s.c=hx(0x808080)*mix(.86,1.12,sat(.5+F(3,3,5,2)));s.h=op*.00012+F(5,5,3,3)*.0016;s.r=.46+.08*op;s.a=1.;float ch=ss(-.1,.4,F(4,4,5,4));s.c=mix(s.c,s.c*1.3+.03,ch*.4);s.r=mix(s.r,.72,ch*.7);
  float sc=max(scr(uv,9,.7,.0012,0.,1.,5),scr(uv,18,.6,.0008,0.,.4,6)*.7);s.c=mix(s.c,s.c*1.6+.05,sc*.55);s.r=mix(s.r,.8,sc);s.h-=sc*.00012;float sf=ss(.28,.36,F(12,12,5,7)+.15*F(90,90,2,8));s.c=mix(s.c,s.c*1.45+.04,sf*.4);s.r=mix(s.r,.85,sf);
  float d=ss(.0,.45,F(5,5,5,9));s.c=mix(s.c,hx(0x6b5d48),d*.24);s.a=1.-d*.3;s.r=mix(s.r,.9,d*.7);s.c*=1.-.2*drips(uv,22,2,.5,1.5,10);
}`,
dirtRoad: DIRT + /* glsl */`
void surf(vec2 uv,inout S s){ // V runs along the road; one 3.2 m lane per tile with two ruts
  float x=uv.x*uSize.x+.05*F(1,2,3,1);float r=min(abs(x-.72),abs(x-2.48));float rut=1.-ss(.1,.24,r);float cen=1.-rut,lo=F(4,4,5,3);
  s.h=lo*.014*cen+F(60,60,4,4)*.005*cen-rut*.03+.013*exp(-pow((r-.25)/.06,2.));s.c=dirtCol(uv,0.,.35+.5*rut);s.r=.9;vec2 w=uv+.006*vec2(F(9,9,3,8),F(9,9,3,9));
  peb(s,w,190,.6*cen+.15,.15,.46,.35,.8,21);peb(s,w,110,.5*cen+.05,.15,.46,.35,.7,22);peb(s,w,64,.35*cen,.15,.46,.4,.6,23);
  float sx=x-(abs(x-.72)<abs(x-2.48)?.72:2.48);float tr=step(.5,fract(uv.y*52.+abs(sx)*7.))*step(.012,abs(sx))*(1.-ss(.1,.12,abs(sx)))*ss(-.2,.12,F(3,5,4,10)+.1);s.h+=tr*.0065;s.c*=1.-.14*(1.-tr)*rut;
  float wet=rut*ss(-.1,.25,F(3,4,4,11));s.c*=mix(1.,.6,wet);s.r=mix(s.r,.4,wet);float pud=wet*ss(-.021,-.026,s.h+.004*F(3,3,2,12));s.c=mix(s.c,hx(0x2b241a),pud*.8);s.r=mix(s.r,.04,pud);s.h=mix(s.h,-.025,pud);
  vec3 id;float gd=ss(.28,.0,abs(x-1.6))*sat(.5+F(5,9,3,13)*2.);for(int i=0;i<6;i++){vec3 b=blades(uv,40+i*5,.8*gd,1.3,.035,float(i)*1.9,.6,70+i*3,id);s.c=mix(s.c,mix(hx(0x5d5a34),hx(0x95865c),id.x)*(.6+.45*b.y)*(.7+.07*float(i)),b.x);s.h+=b.x*.002;}
}`,
snowDirt: DIRT + /* glsl */`
void surf(vec2 uv,inout S s){
  float lo=F(4,4,5,3);s.h=lo*.014+F(50,50,4,4)*.006;s.c=dirtCol(uv,0.,0.)*.75;s.r=.85;peb(s,uv,110,.4,.12,.42,.4,.8,61);peb(s,uv,50,.2,.12,.42,.5,.8,62);vec3 id;for(int i=0;i<5;i++){vec3 b=blades(uv,26+i*4,.5,1.3,.03,float(i),1.,70+i*3,id);s.c=mix(s.c,mix(hx(0x6e6040),hx(0x9c8d62),id.x)*(.6+.45*b.y),b.x);s.h+=b.x*.003;}
  float n=F(4,4,6,21)+.1*F(60,60,3,22)-s.h*14.,k=ss(-.06,.05,n),t=ss(.0,.35,n);vec3 sn=mix(hx(0x9aa0a4),hx(0xd8dcde),t)*(1.+.08*F(200,200,2,23));s.c=mix(s.c,sn,k);s.c=mix(s.c,s.c*.6,ss(.08,.0,abs(n+.07))*.6);s.h=mix(s.h,.006+t*.012+F(70,70,3,24)*.002,k);s.r=mix(s.r,.62,k);
}`,
};
