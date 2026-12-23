// Smoke columns, one small fire, drifting ash and crows. All motion is on the GPU; the CPU only feeds time, wind and light.
import { THREE, rng } from './battle-kit.js';
import { damp, noise1 } from '../core/math.js';
const uTime = { value: 0 }, uWind = { value: new THREE.Vector2(1, 0) }, uAmb = { value: new THREE.Color() }, uSun = { value: new THREE.Color() }, uSunDir = { value: new THREE.Vector3(0, 1, 0) };
const mat = (o, u) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, ...o, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime, uWind, uAmb, uSun, uSunDir, ...u } });
const TAIL = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>';
/** RG = density noise, two octave sets, tileable */
function noiseTex(n = 128) {
  const d = new Uint8Array(n * n * 4), r = rng(9), lat = (p) => { const g = Array.from({ length: p * p }, () => r()); return (u, v) => { const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h), q = (m, k) => g[(k % p) * p + (m % p)]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }; };
  const A = [4, 8, 16, 32].map(lat), B = [5, 10, 20, 40].map(lat), w = [0.5, 0.26, 0.15, 0.09]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; d[o] = 255 * A.reduce((s, f, i) => s + f(x / n, y / n) * w[i], 0); d[o + 1] = 255 * B.reduce((s, f, i) => s + f(x / n, y / n) * w[i], 0); d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const quad = (extra, count, centre, radius) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const [k, [a, n]] of Object.entries(extra)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), n)); g.instanceCount = count; g.boundingSphere = new THREE.Sphere(centre, radius); return g; };

/** sources: [{p:[x,y,z], h height m, w width m, dark 0..1, n}] ; fire: [x,y,z] */
export function buildAir(ctx, { sources, fire, crows }) {
  const r = rng(33), root = ctx.world.root, tN = { value: noiseTex() }, add = (g, m, name, order) => { const o = new THREE.Mesh(g, m); o.name = name; o.renderOrder = order; o.matrixAutoUpdate = false; root.add(o); return o; };
  for (const [si, s] of sources.entries()) { // one draw per column so each is sorted and culled on its own; particles are listed old to young = far up to near the source
    const A = [], B = []; for (let i = 0; i < s.n; i++) { A.push(...s.p, i / s.n + r() * 0.4 / s.n); B.push(r(), r(), r(), r()); }
    const g = quad({ aP: [A, 4], aR: [B, 4] }, s.n, new THREE.Vector3(s.p[0], s.p[1] + s.h / 2, s.p[2]), s.h * 1.3);
    add(g, mat({ vertexShader: /* glsl */`
      attribute vec4 aP, aR; uniform float uTime, uH, uW, uDark; uniform vec2 uWind; varying vec2 vQ; varying vec4 vS; varying vec3 vL; 
      #include <fog_pars_vertex>
      void main(){ float life=uH*1.05, t=fract(uTime/life+aP.w), h=uH*(1.-pow(1.-t,1.35)); float T=t*life;
        vec3 c=aP.xyz; c.y+=h; vec2 lean=uWind*(T*.42*smoothstep(0.,.35,t)+T*.12); c.xz+=lean; float a=T*.55+aR.x*6.28; c.xz+=vec2(sin(a),cos(a*.8))*uW*(.12+t*1.1)*(aR.y-.3); 
        float sz=uW*(.75+5.2*pow(t,.8))*(.75+.5*aR.z); float an=aR.w*6.28+(aR.x-.5)*T*.12; vec2 q=mat2(cos(an),sin(an),-sin(an),cos(an))*position.xy*sz;
        vec4 mvPosition=viewMatrix*vec4(c,1.); float dist=length(mvPosition.xyz); mvPosition.xy+=q; gl_Position=projectionMatrix*mvPosition;
        vQ=position.xy*2.; vS=vec4(t,smoothstep(0.,.05,t)*pow(1.-t,1.25)*smoothstep(2.,7.,dist),aR.x*9.,uDark); mat3 V=mat3(viewMatrix); vec3 l=V*vec3(0.); vL=l; vec3 sd=mat3(viewMatrix)*uSunDirV(); vL=vec3(mat2(cos(an),-sin(an),sin(an),cos(an))*sd.xy,sd.z);
        #include <fog_vertex>
      }`.replace('uSunDirV()', 'uSunDir').replace('uniform vec2 uWind;', 'uniform vec2 uWind; uniform vec3 uSunDir;'), fragmentShader: /* glsl */`
      uniform sampler2D tN; uniform vec3 uAmb, uSun; uniform float uTime; varying vec2 vQ; varying vec4 vS; varying vec3 vL;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ float r=length(vQ); if(r>1.) discard; vec2 u=vQ*.23+vS.z; float n1=texture2D(tN,u+vec2(0.,-uTime*.006)).r, n2=texture2D(tN,u*2.3+n1*.35).g; float d=(1.-r*r)*1.25+(n1-.5)*1.9+(n2-.5)*1.1-.32; float a=smoothstep(0.,.85,d)*vS.y;
        if(a<.004) discard; vec3 n=normalize(vec3(vQ*.9+vec2(n1-.5,n2-.5)*1.7,.75)); float li=clamp(dot(n,vL)*.5+.5,0.,1.); vec3 alb=mix(vec3(mix(.12,.028,vS.w)),vec3(mix(.42,.2,vS.w)),smoothstep(.0,.65,vS.x+n1*.25-.1));
        vec3 c=alb*(uAmb*(.75+.6*n.y*.5+.35*n2)+uSun*li*li*.42); gl_FragColor=vec4(c,a*mix(.5,.8,vS.w));
        ${TAIL}
      }` }, { tN, uH: { value: s.h }, uW: { value: s.w }, uDark: { value: s.dark } }), `bf:smoke${si}`, 6);
  }
  // fire: tongues on camera-facing cards plus ember sparks in the same draw (aR.w > .5 = ember)
  const nF = 13, nE = 26, FA = [], FB = []; for (let i = 0; i < nF + nE; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * (i < nF ? 0.55 : 0.4); FA.push(fire[0] + Math.cos(a) * q, fire[1] + r.range(-0.05, 0.12), fire[2] + Math.sin(a) * q * 1.5, r()); FB.push(r(), r(), r(), i < nF ? 0 : 1); }
  const fg = quad({ aP: [FA, 4], aR: [FB, 4] }, nF + nE, new THREE.Vector3(...fire), 6);
  add(fg, mat({ blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: /* glsl */`
    attribute vec4 aP, aR; uniform float uTime; uniform vec2 uWind; varying vec2 vQ; varying vec4 vS;
    #include <fog_pars_vertex>
    void main(){ vec3 c=aP.xyz; vec4 mvPosition; vQ=position.xy+.5; if(aR.w<.5){ float fl=.8+.25*sin(uTime*(5.+aR.x*4.)+aR.y*9.); float h=(.45+.75*aR.z)*fl; vec3 R=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); c+=R*position.x*(.42+.3*aR.y)+vec3(uWind.x,0.,uWind.y)*.07*vQ.y*vQ.y; c.y+=vQ.y*h; vS=vec4(aR.x*7.,1.,0.,0.); mvPosition=viewMatrix*vec4(c,1.); }
      else { float t=fract(uTime*(.22+.2*aR.x)+aP.w); c.y+=t*(2.2+2.5*aR.y); c.xz+=uWind*t*t*1.5+vec2(sin(t*9.+aR.z*6.),cos(t*7.+aR.x*6.))*.22*t; mvPosition=viewMatrix*vec4(c,1.); mvPosition.xy+=position.xy*(.018+.0011*-mvPosition.z); vS=vec4(0.,(1.-t)*step(.0,t),1.,.55+.45*sin(uTime*19.+aR.x*40.)); }
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`, fragmentShader: /* glsl */`
    uniform sampler2D tN; uniform float uTime; varying vec2 vQ; varying vec4 vS;
    #include <common>
    #include <fog_pars_fragment>
    void main(){ if(vS.z>.5){ float d=1.-length(vQ*2.-1.); if(d<0.)discard; gl_FragColor=vec4(vec3(2.6,.62,.09)*vS.y*vS.w*smoothstep(0.,.6,d),0.); }
      else { vec2 u=vec2(vQ.x*.35+vS.x,vQ.y*.3-uTime*.42); float n=texture2D(tN,u).r*.65+texture2D(tN,u*2.2+.3).g*.45; float x=abs(vQ.x*2.-1.); float d=(1.-x*1.15)-vQ.y*.95+(n-.55)*1.5*(0.3+vQ.y); d*=smoothstep(0.,.12,vQ.y); float a=smoothstep(.02,.38,d); if(a<.01)discard; float hot=smoothstep(.15,.85,d);
        vec3 c=mix(vec3(.8,.1,.01),vec3(2.1,.62,.09),hot); c=mix(c,vec3(3.,1.5,.42),smoothstep(.7,1.1,d)); gl_FragColor=vec4(c*a*.8,a*.25); }
      ${TAIL}
    }` }, { tN }), 'bf:fire', 7);
  const light = new THREE.PointLight('#ff8a3a', 0, 16, 1.8); light.position.set(fire[0], fire[1] + 0.7, fire[2]); light.layers.enable(1); ctx.scene.add(light);
  // ash and dust near the eye: a wrapped box of points that follows the camera
  const nM = 260, P = new Float32Array(nM * 3), S = new Float32Array(nM * 2); for (let i = 0; i < nM; i++) { P[i * 3] = r(); P[i * 3 + 1] = r(); P[i * 3 + 2] = r(); S[i * 2] = r(); S[i * 2 + 1] = r(); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(P, 3)); mg.setAttribute('aS', new THREE.BufferAttribute(S, 2)); mg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const uDrift = { value: new THREE.Vector3() }, uPx = { value: 900 }, uAsh = { value: 1 };
  const motes = new THREE.Points(mg, mat({ vertexShader: /* glsl */`
    attribute vec2 aS; uniform float uTime, uPx, uAsh; uniform vec3 uDrift; varying vec2 vA;
    #include <fog_pars_vertex>
    void main(){ vec3 B=vec3(16.,7.,16.); vec3 w=position*B+uDrift*(.6+.8*aS.x)+vec3(sin(uTime*.7+aS.y*40.),sin(uTime*.5+aS.x*30.)*.6,cos(uTime*.6+aS.y*20.))*.28; vec3 p=mod(w-cameraPosition,B)-B*.5; vec4 mvPosition=viewMatrix*vec4(cameraPosition+p,1.); gl_Position=projectionMatrix*mvPosition; float d=-mvPosition.z;
      float ash=step(aS.y,.35); float sz=mix(.0035,.011,ash*aS.x); gl_PointSize=clamp(sz*uPx/max(d,.3),1.,7.); vA=vec2(smoothstep(.5,1.4,d)*(1.-smoothstep(5.5,8.,length(p)))*uAsh*mix(.3,.62,ash)*min(1.,sz*uPx/max(d,.3)),ash);
      #include <fog_vertex>
    }`, fragmentShader: /* glsl */`
    uniform vec3 uAmb, uSun; varying vec2 vA;
    #include <common>
    #include <fog_pars_fragment>
    void main(){ float d=length(gl_PointCoord-.5); if(d>.5||vA.x<.01)discard; gl_FragColor=vec4(mix(uAmb*1.1+uSun*.2,uAmb*.22,vA.y),vA.x*smoothstep(.5,.2,d));
      ${TAIL}
    }` }, { uDrift, uPx, uAsh })); motes.name = 'bf:motes'; motes.renderOrder = 8; motes.matrixAutoUpdate = false; root.add(motes);
  // crows wheeling over the wrecks
  const cg = new THREE.InstancedBufferGeometry(), nC = 7, CA = []; cg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.2, 0.09, 0, 0.02, -0.09, 0, 0.02, 0.09, 0, 0.02, 0.05, 0, 0.27, -0.09, 0, 0.02, -0.05, 0, 0.27, -0.09, 0, 0.02, 0.05, 0, 0.27, 0.05, 0, -0.08, 0.27, 0, -0.1, 0.05, 0, 0.09, 0.27, 0, -0.1, 0.25, 0, 0.08, 0.05, 0, 0.09, 0.27, 0, -0.1, 0.52, 0, 0.06, 0.25, 0, 0.08, -0.05, 0, -0.08, -0.05, 0, 0.09, -0.27, 0, -0.1, -0.27, 0, -0.1, -0.05, 0, 0.09, -0.25, 0, 0.08, -0.27, 0, -0.1, -0.25, 0, 0.08, -0.52, 0, 0.06], 3));
  for (let i = 0; i < nC; i++) CA.push(r.range(7, 19), r.range(14, 25), r() * 6.28, r.range(0.75, 1.25)); cg.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(CA), 4)); cg.instanceCount = nC; cg.boundingSphere = new THREE.Sphere(new THREE.Vector3(crows[0], crows[1] + 20, crows[2]), 34);
  add(cg, mat({ transparent: false, depthWrite: true, side: THREE.DoubleSide, vertexShader: /* glsl */`
    attribute vec4 aC; uniform float uTime; uniform vec3 uC;
    #include <fog_pars_vertex>
    void main(){ float w=(.42*aC.w)*(10./aC.x), a=uTime*w+aC.z, k=sin(uTime*.23+aC.z*3.); float flap=sin(uTime*(8.5*aC.w)+aC.z*7.)*smoothstep(-.2,.5,k)*.75+.12; vec3 p=position; float s=abs(p.x); p.y+=s*flap-max(s-.25,0.)*flap*.7; float b=-.32; p.xy=mat2(cos(b),sin(b),-sin(b),cos(b))*p.xy; 
      vec3 f=vec3(-sin(a),0.,cos(a)), rt=vec3(cos(a),0.,sin(a)); vec3 c=uC+vec3(cos(a)*aC.x*1.4,aC.y+1.6*sin(uTime*.31+aC.z),sin(a)*aC.x); vec4 mvPosition=viewMatrix*vec4(c+rt*p.x*1.15+vec3(0.,p.y,0.)*1.15-f*p.z*1.15,1.); gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`, fragmentShader: `uniform vec3 uAmb;\n#include <common>\n#include <fog_pars_fragment>\nvoid main(){ gl_FragColor=vec4(uAmb*.035,1.);\n${TAIL}\n}` }, { uC: { value: new THREE.Vector3(...crows) } }), 'bf:crows', 5);

  const w = new THREE.Vector3(), at = new THREE.Vector3(fire[0], fire[1] + 9, fire[2]);
  ctx.world.onUpdate((dt) => {
    uTime.value += dt; const t = uTime.value, e = ctx.env; const v = e?.windAt?.(at, ctx.time, w) ?? w; // columns lean slowly, they do not whip with every gust
    uWind.value.x = damp(uWind.value.x, v.x, 0.25, dt); uWind.value.y = damp(uWind.value.y, v.z, 0.25, dt); uDrift.value.x += v.x * 0.35 * dt; uDrift.value.z += v.z * 0.35 * dt; uDrift.value.y -= 0.13 * dt;
    if (e) { uAmb.value.copy(e.fogColor); uSun.value.copy(e.sun.color).multiplyScalar(e.sun.intensity * 0.32); uSunDir.value.copy(e.sunDir); }
    light.intensity = 9 * (1 + 0.28 * noise1(t * 9, 1) + 0.2 * noise1(t * 23, 2)); light.position.x = fire[0] + 0.06 * noise1(t * 11, 5);
    uPx.value = (ctx.renderer.domElement.height || 900) / (2 * Math.tan(ctx.camera.fov * Math.PI / 360)); const c = ctx.camera.position, dx = Math.max(24 - c.x, 0), dz = Math.max(c.z - 8, 0); uAsh.value = damp(uAsh.value, Math.max(0.3, 1 - Math.hypot(dx, dz) / 45), 2, dt);
  });
}
