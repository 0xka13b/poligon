// One GLSL surface per bake (helpers: world/textures-lib.js). h in metres, colours linear. U = along the course/grain, V = up.
export const BAKES = {
/** neutral grey render coat: the shader tints it */
plaster: { size: [3, 3], res: [1024, 1024], h: [-6, 6], k: [0.4, 1, 1.15, 1], src: /* glsl */`
void surf(vec2 uv,inout S s){
  vec2 w=uv+.05*vec2(F(4,4,3,1),F(4,4,3,2));float tr=fb(w,7,11,4,3),sw=rdg(w+.02*F(9,9,2,4),6,9,3,5),g=F(300,300,2,6),md=F(38,38,4,7);
  s.h=tr*.0042+(sw-.55)*.0022+md*.0009+g*.00022+F(2,2,3,8)*.004;
  s.c=hx(0x808080)*mix(.84,1.13,sat(.5+F(5,5,5,9)*.9+md*.35))*(1.+.16*g);s.r=.92;
  // straw and grit in the coat, small pits, hairlines
  vec3 id;vec3 p=stones(uv,95,.16,.06,.24,0.,10,id);s.h-=p.x*.012;s.c*=1.-.3*step(.001,p.x);
  for(int i=0;i<2;i++){vec3 b=blades(uv,34+i*13,.22,.8,.012,0.,1.,12+i,id);s.h+=b.x*.0004*(id.x-.4);s.c*=1.+.16*b.x*(id.y-.5);}
  float ck=max(cracks(uv,3,.007,.52,20)*.9,cracks(uv,8,.013,.7,21)*.7);s.h-=ck*.0016;s.c*=1.-.5*ck;
  float sc=scr(uv,6,.4,.0011,0.,1.,22);s.c*=1.+.14*sc;s.h-=sc*.0003;
}`},
/** sun-dried brick 330 x 110 mm with mud joints: 6 x 8 per tile */
mudbrick: { size: [2.1, 0.96], res: [1024, 512], h: [-20, 10], k: [0.5, 1, 1, 1], src: /* glsl */`
void surf(vec2 uv,inout S s){
  vec2 P=uv*vec2(6,8);int row=int(floor(P.y));P.x+=(row&1)==1?.5:0.;ivec2 bi=ivec2(((int(floor(P.x))%6)+6)%6,row);vec2 f=fract(P)-.5;vec3 a=h3(bi,ivec2(6,8),1),b=h3(bi,ivec2(6,8),2);
  vec2 c=vec2(.35,.12),q=abs(f+vec2(a.x-.5,a.y-.5)*vec2(.03,.05))*c+.006*vec2(F(40,20,3,3),F(40,20,3,4)),hs=vec2(.166,.049)-.004*b.xy;float cr=.016;vec2 e=q-hs+cr;float sd=length(max(e,0.))+min(max(e.x,e.y),0.)-cr;
  float br=1.-ss(-.006,.003,sd),g=F(200,100,3,6),lo=F(24,12,4,7);
  vec3 bc=mix(hx(0x8a6847),hx(0xb08f66),a.z);bc=mix(bc,hx(0x9c6a48),step(.8,b.x)*.6);bc*=1.+.4*g+.35*lo;vec3 mc=mix(hx(0x9c805a),hx(0xb79a72),sat(.5+F(60,30,3,8)))*(1.+.35*g);
  s.c=mix(mc*.86,bc,br);s.h=mix(-.014+F(60,30,3,9)*.004,(b.z-.5)*.008+lo*.005+dot(f,b.xy-.5)*.008,br)+g*.0009;s.r=.95;
  vec3 id;for(int i=0;i<2;i++){vec3 q2=blades(uv,30+i*11,.4,.7,.018,0.,1.,20+i,id);s.c=mix(s.c,hx(0xc9ae7c),q2.x*.45);s.h+=q2.x*.0006;}
  vec3 st=stones(uv*vec2(1.,1.),46,.18,.08,.3,.3,30,id);s.h-=st.x*.01;s.c*=1.-.25*step(.001,st.x);
}`},
/** dressed sandstone, courses of 300 mm, blocks of 600 mm in running bond; the shader varies the tone block by block */
block: { size: [2.4, 1.8], res: [1024, 768], h: [-16, 8], k: [0.45, 1, 1, 1], src: /* glsl */`
void surf(vec2 uv,inout S s){
  vec2 P=uv*vec2(4,6);int row=int(floor(P.y));P.x+=(row&1)==1?.5:0.;ivec2 bi=ivec2(((int(floor(P.x))%4)+4)%4,row);vec2 f=fract(P)-.5;vec3 a=h3(bi,ivec2(4,6),1),b=h3(bi,ivec2(4,6),2);
  float ero=F(9,7,5,3),fine=F(26,20,4,4);vec2 q=abs(f)*vec2(.6,.3)+.004*vec2(F(30,22,3,5),F(30,22,3,6)),hs=vec2(.2955,.1455);float cr=.012+.03*ss(.1,.5,ero+a.x*.3-.1);vec2 e=q-hs+cr;float sd=length(max(e,0.))+min(max(e.x,e.y),0.)-cr;
  float br=1.-ss(-.007,.0015,sd),g=F(260,200,2,7);
  // chisel strokes, each block dressed at its own angle
  float an=(a.y-.5)*1.6,tl=sin(dot(f*vec2(.6,.3),vec2(cos(an),sin(an)))*420.+4.*fine);float bed=F(3,40,3,8);
  s.c=mix(hx(0x9d8f78),hx(0xb5a68c),sat(.5+ero*.6+fine*.35+bed*.35))*(1.+.22*g);s.h=mix(-.012+fine*.003,(b.y-.5)*.005+ero*.004+fine*.0022+tl*.0006*ss(.15,-.1,ero)+dot(f,b.xy-.5)*.004,br)+g*.0003;s.r=.9;
  vec3 mc=mix(hx(0xa8946f),hx(0xc0aa84),sat(.5+F(70,50,3,9)))*(1.+.25*g);s.c=mix(mc*.8,s.c,br);
  vec3 id;vec3 p=stones(uv,60,.3,.06,.34,.2,10,id);float pk=step(.001,p.x)*br*ss(-.15,.15,ero);s.h-=p.x*.018*pk;s.c*=1.-.32*pk;
  float ck=cracks(uv,3,.007,.72,14);s.h-=ck*.002;s.c*=1.-.5*ck;s.a=br;
}`},
/** worn street setts in uneven rows */
cobble: { size: [2.4, 2.4], res: [1024, 1024], h: [-26, 12], k: [0.5, 1, 1, 1], src: /* glsl */`
void surf(vec2 uv,inout S s){
  vec2 w=uv+.006*vec2(F(5,5,3,1),F(5,5,3,2));float ry=w.y*15.;ry+=.0;int row=int(floor(ry));int r15=((row%15)+15)%15;float fy=fract(ry);float n=11.,px=w.x*n+h3(ivec2(r15,3),ivec2(15,9),4).x;
  float best=9.;ivec2 id0=ivec2(0);vec2 lc=vec2(0);float hw=0.;int c0=int(floor(px));for(int k=-1;k<=1;k++){int c=c0+k;float l=float(c)+(h3(ivec2(c,r15),ivec2(11,15),5).x-.5)*.55,r=float(c+1)+(h3(ivec2(c+1,r15),ivec2(11,15),5).x-.5)*.55;if(px>=l&&px<r){id0=ivec2(c,r15);lc=vec2((px-(l+r)*.5)/n*2.4,(fy-.5)*.16);hw=(r-l)*.5/n*2.4;}}
  vec3 a=h3(id0,ivec2(11,15),6),b=h3(id0,ivec2(11,15),7);vec2 hs=vec2(hw-.006,.0735-.006*a.x);float cr=.022+.016*b.x;vec2 e=abs(lc)+.004*vec2(F(40,40,3,8),F(40,40,3,9))-hs+cr;float sd=length(max(e,0.))+min(max(e.x,e.y),0.)-cr;
  float br=1.-ss(-.005,.002,sd),dome=sat(-sd/.05);dome=1.-(1.-dome)*(1.-dome);float g=F(260,260,2,10),lo=F(20,20,4,11);
  s.c=mix(hx(0x8d806c),hx(0xa99a80),a.z);s.c=mix(s.c,hx(0x7f7566),step(.8,b.y)*.8);s.c=mix(s.c,hx(0xb7a07c),step(.86,b.z)*.7);s.c*=1.+.25*g+.3*lo;s.r=mix(.9,.66,dome*sat(.6+lo));
  s.h=mix(-.02,dome*.011+(b.x-.5)*.007+lo*.0022+dot(lc,b.yz-.5)*.06,br)+g*.0003;vec3 sd2=mix(hx(0xa88d65),hx(0xbfa27a),sat(.5+F(70,70,3,12)))*(1.+.35*g);s.c=mix(sd2*.72,s.c,br);s.r=mix(.96,s.r,br);
}`},
sand: { size: [2.6, 2.6], res: [1024, 1024], h: [-10, 14], k: [0.4, 1, 1, 1], src: /* glsl */`
void surf(vec2 uv,inout S s){
  float lo=F(3,3,4,1),md=F(17,17,4,2),g=wn(uv,1024,6),f2=F(130,130,2,3);vec2 w=uv+.02*vec2(F(5,5,3,20),F(5,5,3,21));
  s.h=lo*.011+md*.0042+f2*.0009+g*.0005+.0013*sin((w.y*26.+1.4*F(4,4,3,4))*TAU)*ss(-.05,.35,F(2,2,2,5));
  s.c=mix(hx(0xa98d66),hx(0xc8ac82),sat(.5+F(5,5,5,7)*.8+md*.5));s.c*=.84+.32*g;s.r=.96;vec3 id;
  // trodden dimples
  vec3 d=stones(w,9,.5,.2,.5,0.,9,id);s.h-=d.x*.018*ss(-.1,.3,lo+.1);
  peb(s,uv,100,.2,.1,.36,.4,.75,61);peb(s,uv,48,.09,.1,.34,.45,.7,62);peb(s,uv,24,.03,.12,.3,.5,.6,63);
  for(int i=0;i<2;i++){vec3 b=blades(uv,20+i*9,.1,.8,.014,0.,1.,70+i,id);s.c=mix(s.c,hx(0x9a8052)*(.6+.5*b.y),b.x*.7);s.h+=b.x*.0011;}
}`},
/** one solid timber, grain along U; a = how well paint holds (weathered ridges lose it first) */
wood: { size: [2.4, 0.9], res: [2048, 768], h: [-4, 3], k: [0.45, 1, 1, 1], src: /* glsl */`
void surf(vec2 uv,inout S s){
  vec2 w=uv+vec2(0.,.016*fb(uv,2,5,3,3));float kn=0.,kd=0.;vec2 kp=uv*vec2(5,5);ivec2 ki=ivec2(floor(kp));
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 a=h3(ki+ivec2(x,y),ivec2(5,5),4);if(a.z>.36)continue;vec2 d=(fract(kp)-vec2(x,y)-a.xy)*uSize/vec2(5,5);float r=length(d*vec2(.55,1.)),R=.006+.016*a.z;w.y+=.03*exp(-r*r/(R*R*3.5))*sign(d.y);kn=max(kn,1.-ss(R*.8,R*1.05,r+.001*F(50,50,2,5)));kd=max(kd,exp(-r*r/(R*R*3.)));}
  float g=fb(w,2,44,3,6),ring=pow(abs(fract(g*3.4)-.5)*2.,2.),fib=F(14,380,3,7);
  s.c=mix(hx(0x9c8a70),hx(0x6d5c47),ring*.8)*(1.+.42*fib)*mix(.84,1.12,sat(.5+F(2,6,4,8)));s.h=-ring*.0011+fib*.0006+F(4,9,3,9)*.0012;s.r=.88;
  s.c=mix(s.c,hx(0x3a2818),kn*.75);s.c*=1.-.3*kd*(1.-kn);float ck=ss(.34,.41,F(4,150,3,10)+.12*F(3,8,2,11));s.h-=ck*.0026;s.c*=1.-.62*ck;
  s.a=sat(.5+.55*fib-.25*ring-.5*ck+.4*F(9,26,4,12));
}`},
};
