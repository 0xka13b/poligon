// Geometry, batching, materials and lettering shared by the struct-* builders. Metres; +Y up.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shape, weightedNormals, boxUV } from '../weapons/kit.js';
import { worldMat } from './textures.js';
import { rng } from '../core/math.js';
const V = THREE.Vector3, M4 = THREE.Matrix4;
export const R = rng(4711);

/* ---------- geometry ---------- */
function geo(pos, uv, idx, nor) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals(); return g;
}
/** Box with one-segment rounded edges (44 tris; b=0 gives 12). uvs in metres, grain (u) along the longest side of every face. */
export function box(w, h, d, b = 0) {
  const H = [w / 2, h / 2, d / 2]; b = Math.min(b, Math.min(...H) * 0.45);
  const pos = [], nor = [], uv = [], idx = [], id = {};
  const vid = (ax, s) => `${ax}|${s[0]},${s[1]},${s[2]}`;
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, swap = H[v] > H[u], base = pos.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0], n = [0, 0, 0], s = [0, 0, 0]; p[ax] = sg * H[ax]; p[u] = su * (H[u] - b); p[v] = sv * (H[v] - b); n[ax] = sg; s[ax] = sg; s[u] = su; s[v] = sv;
      id[vid(ax, s)] = pos.length / 3; pos.push(...p); nor.push(...n); uv.push(...(swap ? [p[v], p[u]] : [p[u], p[v]]));
    }
    sg > 0 ? idx.push(base, base + 1, base + 2, base, base + 2, base + 3) : idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  if (b > 0) {
    const P = (i) => new V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const tri = (a, c, e) => { const A = P(a), n = P(c).sub(A).cross(P(e).sub(A)), m = A.clone().add(P(c)).add(P(e)); n.dot(m) > 0 ? idx.push(a, c, e) : idx.push(a, e, c); };
    for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const su of [-1, 1]) for (const sv of [-1, 1]) { const s0 = [0, 0, 0], s1 = [0, 0, 0]; s0[a] = -1; s1[a] = 1; s0[u] = s1[u] = su; s0[v] = s1[v] = sv; const q = [id[vid(u, s0)], id[vid(u, s1)], id[vid(v, s1)], id[vid(v, s0)]]; tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); } }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const s = [x, y, z]; tri(id[vid(0, s)], id[vid(1, s)], id[vid(2, s)]); }
  }
  return geo(pos, uv, idx, nor);
}
/** Lathe round Y. profile [[y, r], ...] bottom to top on the outside; creases between segments steeper than 40 deg. */
export function lathe(profile, seg = 20, phi0 = 0, phi = Math.PI * 2) {
  const pos = [], uv = [], idx = [], nor = []; const n = profile.length, segN = [];
  for (let i = 0; i < n - 1; i++) { const dy = profile[i + 1][0] - profile[i][0], dr = profile[i + 1][1] - profile[i][1], l = Math.hypot(dy, dr) || 1; segN.push([-dr / l, dy / l]); }
  let len = 0;
  for (let i = 0; i < n - 1; i++) {
    const [y0, r0] = profile[i], [y1, r1] = profile[i + 1], L = Math.hypot(y1 - y0, r1 - r0); if (L < 1e-7) continue;
    const avg = (a, b) => { if (!a || !b || a[0] * b[0] + a[1] * b[1] < 0.76) return b ?? a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
    const nA = avg(segN[i - 1], segN[i]), nB0 = avg(segN[i + 1], segN[i]), base = pos.length / 3, rm = Math.max(r0, r1);
    for (let k = 0; k <= seg; k++) { const a = phi0 + phi * k / seg, c = Math.sin(a), s = Math.cos(a); pos.push(c * r0, y0, s * r0, c * r1, y1, s * r1); nor.push(c * nA[1], nA[0], s * nA[1], c * nB0[1], nB0[0], s * nB0[1]); uv.push(a * rm, len, a * rm, len + L); }
    for (let k = 0; k < seg; k++) { const a = base + k * 2; if (r0 > 1e-6) idx.push(a, a + 2, a + 1); if (r1 > 1e-6) idx.push(a + 1, a + 2, a + 3); }
    len += L;
  }
  return geo(pos, uv, idx, nor);
}
export const cyl = (r, h, seg = 16, ch = 0, r2 = r) => lathe(ch ? [[-h / 2, 0], [-h / 2, r - ch], [-h / 2 + ch, r], [h / 2 - ch, r2], [h / 2, r2 - ch], [h / 2, 0]] : [[-h / 2, 0], [-h / 2, r], [h / 2, r2], [h / 2, 0]], seg);
/** Profile [x,y,(fillet)] extruded along Z, centred; holes as in weapons/kit shape(). */
export function ext(pts, depth, { b = 0, holes = [], seg = 6, crease = 35 } = {}) {
  let g = new THREE.ExtrudeGeometry(shape(pts, holes), { depth: depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: seg }); g.translate(0, 0, b - depth / 2);
  if (g.index) g = g.toNonIndexed(); g.clearGroups(); weightedNormals(g, crease); return boxUV(g);
}
/** Tube through points. */
export const pipe = (pts, r, seg = 0, rad = 6, curved = false) => {
  const P = pts.map((p) => new V(...p)); if (curved) return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), seg || pts.length * 5, r, rad, false);
  const out = []; for (let i = 1; i < P.length; i++) out.push(rod(P[i - 1], P[i], r, rad)); return join(out);
};
const _q = new THREE.Quaternion(), _y = new V(0, 1, 0);
export function rod(a, b, r, seg = 6) { a = a.isVector3 ? a : new V(...a); b = b.isVector3 ? b : new V(...b); const d = b.clone().sub(a), l = d.length(), g = cyl(r, l, seg); g.applyQuaternion(_q.setFromUnitVectors(_y, d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g; }
/** Parametric surface f(u,v)->[x,y,z]; uv in metres through su, sv. */
export function surf(f, nu, nv, su = 1, sv = 1) {
  const pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...f(i / nu, j / nv)); uv.push(i / nu * su, j / nv * sv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } return geo(pos, uv, idx);
}
/** Profiled sheet in the XZ plane: waves across X, ridges along Z. prof: [[x 0..1, y 0..1], ...] over one pitch. */
// Phase and pitch follow the relief baked into worldMat('corrugated') (sine, 80 mm) and worldMat('container*') (trapezoid, 278 mm).
export const SINE = Array.from({ length: 8 }, (_, i) => [i / 8, 0.5 + 0.5 * Math.cos(i / 8 * 2 * Math.PI)]);
export const TRAP = [[0, 1], [0.245, 1], [0.37, 0], [0.63, 0], [0.755, 1]];
export function sheet(w, len, pitch, amp, prof = SINE, flatNormals = prof === TRAP) {
  const xs = []; for (let k = 0; k * pitch < w - 1e-6; k++) for (const [t, y] of prof) { const x = (k + t) * pitch; if (x <= w) xs.push([x - w / 2, y * amp]); } if (w / 2 - xs.at(-1)[0] > 1e-5) xs.push([w / 2, prof[0][1] * amp]);
  const pos = [], uv = [], idx = [], nor = []; let L = 0;
  const N = xs.map((p, i) => { const a = xs[Math.max(0, i - 1)], b = xs[Math.min(xs.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  for (let i = 0; i < xs.length - 1; i++) {
    const [x0, y0] = xs[i], [x1, y1] = xs[i + 1], l = Math.hypot(x1 - x0, y1 - y0), fn = [-(y1 - y0) / l, (x1 - x0) / l], a = flatNormals ? fn : N[i], b = flatNormals ? fn : N[i + 1], o = pos.length / 3;
    pos.push(x0, y0, -len / 2, x1, y1, -len / 2, x1, y1, len / 2, x0, y0, len / 2); nor.push(a[0], a[1], 0, b[0], b[1], 0, b[0], b[1], 0, a[0], a[1], 0); uv.push(x0 + w / 2, 0, x1 + w / 2, 0, x1 + w / 2, len, x0 + w / 2, len); idx.push(o, o + 2, o + 1, o, o + 3, o + 2); L += l;
  }
  return geo(pos, uv, idx, nor);
}
export const plane = (w, h) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w, u.getY(i) * h); return g; };
/** Transform in place: p metres, r degrees. */
export function xf(g, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) { const D = Math.PI / 180; g.applyMatrix4(new M4().compose(new V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D)), new V(...s))); if (s[0] * s[1] * s[2] < 0) { const i = idxOf(g); for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } g.setIndex([...i]); } return g; }
const idxOf = (g) => (g.index ? g.index.array : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i));
function clean(g) { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); if (!g.index) g.setIndex(new THREE.BufferAttribute(idxOf(g), 1)); g.morphAttributes = {}; return g; }
export const join = (list) => mergeGeometries(list.flat(9).filter(Boolean).map(clean));

/* ---------- materials ---------- */
/** The baked materials already carry their own colour; tints are authored as the wanted look, this brings the product back to it. */
const GAIN = { metalPainted: 2.6, planks: 3.2, timber: 3, plywood: 2.4, concreteDirty: 1.7, canvas: 2.5, corrugated: 2.8, metalBare: 3.5, rubber: 2.5, cardboard: 3 };
/** surface + bullet thickness per material */
const SURF = {
  concrete: ['concrete', Infinity], concreteDirty: ['concrete', Infinity], corrugated: ['metal', 0.0008], translucent: ['plastic', 0.0015], containerRed: ['metal', 0.002], containerBlue: ['metal', 0.002], containerGreen: ['metal', 0.002],
  metalPainted: ['metal', 0.003], metalBare: ['metal', 0.004], rust: ['metal', 0.004], steelPlate: ['steel', 0.01], plywood: ['wood', 0.018], planks: ['wood', 0.045], timber: ['wood', 0.045], bark: ['wood', 0.24], sandbag: ['sandbag', Infinity], hesco: ['sandbag', Infinity],
  canvas: ['fabric', 0.001], rubber: ['rubber', 0.02], glass: ['glass', 0.005], plastic: ['plastic', 0.004], cardboard: ['paper', 0.004], sign: ['metal', 0.0015], gunmetal: ['steel', 0.02], paint: ['metal', 0.0015], dirt: ['dirt', Infinity], gravel: ['gravel', Infinity],
};
const SHED = { x: 16.35, z0: -1.05, z1: 7.35 };
export const uniforms = { uTime: { value: 0 }, uStLamp: { value: 0.5 } };
const GLSL_NOISE = `
float stH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float stN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(stH(i),stH(i+vec3(1,0,0)),f.x),mix(stH(i+vec3(0,1,0)),stH(i+vec3(1,1,0)),f.x),f.y),mix(mix(stH(i+vec3(0,0,1)),stH(i+vec3(1,0,1)),f.x),mix(stH(i+vec3(0,1,1)),stH(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
/** World-space grime (mud splash near the ground, rain streaks, dust on tops) and analytic sky occlusion under the shed roof. */
export function grime(m, { amount = 1, own = true, chips = 0, wetEdge = false } = {}) {
  const prev = m.onBeforeCompile, pk = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = function (s, r) {
    prev?.call(this, s, r); s.uniforms.uStLamp = uniforms.uStLamp;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStP; varying vec3 vStW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 stw = vec4(transformed,1.);\n#ifdef USE_INSTANCING\nstw = instanceMatrix*stw;\n#endif\nvStP=(modelMatrix*stw).xyz; vStW=inverseTransformDirection(transformedNormal,viewMatrix); }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vStP; varying vec3 vStW; uniform float uStLamp; float stMud; ${own || wetEdge ? GLSL_NOISE : ''}`)
      .replace('vec3 totalDiffuse =', `if (vStP.z < 8. && vStP.z > -1.2 && abs(vStP.x) < 17.) { vec3 stN0 = normalize(vStW)*(gl_FrontFacing?1.:-1.); float ix = 1.-smoothstep(${(SHED.x - 0.1).toFixed(2)},${(SHED.x + 0.25).toFixed(2)},abs(vStP.x));
        float inz = smoothstep(${SHED.z0.toFixed(2)},2.6,vStP.z)*(1.-smoothstep(5.6,${(SHED.z1 + 0.2).toFixed(2)},vStP.z)*.7), below = 1.-smoothstep(3.15-.05*vStP.z,3.18-.05*vStP.z,vStP.y+max(stN0.y,0.)*.06);
        float occ = ix*inz*below, panel = .5+.5*cos(6.28318*(vStP.x-1.8)/3.6);
        float ao = 1.-occ*(.62-.16*panel*step(.2,stN0.y)); ao *= mix(1., .72, occ*smoothstep(.3,-.6,stN0.y));
        reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao*ao;
        // two shaded lamps over the armoury table: analytic, so no extra scene light
        if (vStP.z > 2.6 && abs(vStP.x) < 4.) for (int k=0;k<2;k++) { vec3 lv = vec3(k==0?-1.24:1.24, 2.12, 5.78)-vStP; float d2 = dot(lv,lv); lv *= inversesqrt(d2); float li = uStLamp*max(dot(stN0,lv)*.85+.15,0.)*smoothstep(-.1,.45,lv.y)/(d2+.22)*smoothstep(9.,1.,d2);
          reflectedLight.directDiffuse += diffuseColor.rgb*(1.-metalnessFactor*.6)*vec3(1.,.74,.45)*li; vec3 hv = normalize(lv+inverseTransformDirection(normalize(vViewPosition),viewMatrix)); reflectedLight.directSpecular += vec3(1.,.74,.45)*li*pow(max(dot(stN0,hv),0.),24.)*(1.-roughnessFactor)*.5; } }
      vec3 totalDiffuse =`);
    // rain blows in under the eaves: the front strip of the slab is wet, with a ragged drying line
    if (wetEdge) s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>', `if (vStP.z < 1.4 && vStP.z > -1. && abs(vStP.x) < 16.6 && vStP.y < .06) {
        float wn = stN(vec3(vStP.x*1.3,0.,vStP.z*1.9))*.6+stN(vec3(vStP.x*5.1,3.,vStP.z*5.7))*.28+stN(vec3(vStP.x*21.,7.,vStP.z*21.))*.12, wd = 1.-smoothstep(-.12,.62,vStP.z+(wn-.5)*1.7), wp = wd*smoothstep(.4,.62,1.-wn);
        diffuseColor.rgb *= 1.-.42*wd; roughnessFactor = mix(roughnessFactor, mix(.42,.1,wp), wd*.9); normal = normalize(mix(normal, nonPerturbedNormal, wp*.85)); }
      #include <clearcoat_normal_fragment_begin>`);
    if (own) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 stNm = normalize(vStW)*(gl_FrontFacing?1.:-1.); float stLo = stN(vStP*2.3), stHi = stN(vStP*19.), stSide = 1.-smoothstep(.55,.9,abs(stNm.y));
      ${chips ? `float stCh = stN(vStP*17.)*.5+stN(vStP*53.)*.32+stN(vStP*140.)*.18; float stC = smoothstep(.715,.73,stCh); diffuseColor.rgb = mix(diffuseColor.rgb*(.86+.28*stLo), mix(vec3(.17,.075,.04),vec3(.09,.045,.025),stHi), stC*${chips.toFixed(2)}); diffuseColor.rgb *= 1.+.35*smoothstep(.66,.715,stCh)*(1.-stC);` : ''}
      stMud = (1.-smoothstep(.02,.14+.36*stLo, vStP.y+stHi*.09))*step(-.4,vStP.y)*(.35+.65*stSide)*.75;
      float stStreak = stN(vec3(vStP.x*9.+vStP.z*9., vStP.y*.7, 3.))*stN(vec3(vStP.x*2.1-vStP.z*2.1, vStP.y*.25, 9.));
      diffuseColor.rgb *= 1.-stSide*smoothstep(.22,.62,stStreak)*.36*${amount.toFixed(2)}; stMud = max(stMud, smoothstep(.6,.95,stNm.y)*(.08+.3*stLo*stHi))*${amount.toFixed(2)};
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105,.082,.055)*(.65+.6*stHi), stMud);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, stMud);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.-stMud;');
  };
  m.customProgramCacheKey = () => `${pk ? pk() : ''}|st${own}${amount}${chips}${wetEdge}`; return m;
}
const mats = new Map();
export function mat(name) {
  if (mats.has(name)) return mats.get(name);
  const S = (o) => new THREE.MeshStandardMaterial(o); let m;
  const own = {
    translucent: () => S({ color: '#b3ae98', roughness: 0.55, emissive: '#c4bea6', emissiveIntensity: 0.4, side: THREE.DoubleSide }),
    gunmetal: () => S({ color: '#303234', roughness: 0.44, metalness: 0.6 }), brass: () => S({ color: '#b08a3e', roughness: 0.34, metalness: 1 }),
    paint: () => S({ color: '#ffffff', roughness: 0.62, metalness: 0.05 }), lens: () => S({ color: '#0d1216', roughness: 0.08, metalness: 0.2 }),
    lamp: () => S({ color: '#d8d4c4', roughness: 0.3, emissive: '#ffd9a0', emissiveIntensity: 0.2 }), wire: () => S({ color: '#5b5a55', roughness: 0.55, metalness: 0.6 }),
  };
  const sheetMetal = /^(corrugated|container)/.test(name); // relief is real geometry there: keep only a little of the baked one
  if (own[name]) m = own[name](); else m = worldMat(name, sheetMetal ? { normalScale: 0.12 } : {}).clone();
  m.name = `st:${name}`; m.vertexColors = true; if (sheetMetal || name === 'canvas' || name === 'camoNet' || name === 'wire') m.side = THREE.DoubleSide;
  if (!['lamp', 'lens', 'translucent'].includes(name)) grime(m, { own: !!own[name], amount: name === 'gunmetal' || name === 'brass' ? 0.35 : 0.7, chips: name === 'paint' ? 0.85 : 0, wetEdge: name === 'concreteDirty' });
  if (name === 'translucent') m.onBeforeCompile = (s) => { // old GRP: dirt settled in the troughs, algae, every wave shades differently
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStP;').replace('#include <project_vertex>', '#include <project_vertex>\nvStP=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vStP;${GLSL_NOISE}`).replace('#include <emissivemap_fragment>', `
      float gd = stN(vStP*vec3(1.6,1.,.55))*.6+stN(vStP*vec3(7.,1.,2.3))*.3+stN(vStP*vec3(30.,1.,9.))*.1, wv = vStP.y-(3.12-.05*vStP.z), pl = abs(fract((vStP.z+.86)/1.0187+.5)-.5);
      vec3 gt = mix(vec3(1.05,1.03,.9), vec3(.42,.41,.3), smoothstep(.3,.72,gd)); gt *= mix(.62,1.08,smoothstep(.0,.018,wv)) * (.55+.45*smoothstep(.03,.075,pl));
      totalEmissiveRadiance *= gt; diffuseColor.rgb *= gt;`); };
  mats.set(name, m); return m;
}

/* ---------- lettering atlas ---------- */
export const FONT = '"Sofia Sans Extra Condensed", "Arial Narrow", sans-serif', MONO = '"Martian Mono Variable", monospace';
export class Atlas {
  constructor(w, h) { this.c = document.createElement('canvas'); this.c.width = this.W = w; this.c.height = this.H = h; this.x = this.c.getContext('2d', { willReadFrequently: false }); this.cx = this.cy = this.row = 0; this.map = new Map(); }
  /** draw(ctx2d, w, h) into a w*h px cell; returns uv rect [u0,v0,u1,v1] */
  cell(key, w, h, draw) {
    if (this.map.has(key)) return this.map.get(key); const pad = 6; if (this.cx + w + pad > this.W) { this.cx = 0; this.cy += this.row; this.row = 0; } if (this.cy + h + pad > this.H) console.error('[structures] atlas full', key);
    const x = this.x; x.save(); x.translate(this.cx + pad / 2, this.cy + pad / 2); x.beginPath(); x.rect(0, 0, w, h); x.clip(); draw(x, w, h); x.restore();
    const W = this.W, H = this.H, r = [(this.cx + pad / 2) / W, 1 - (this.cy + pad / 2 + h) / H, (this.cx + pad / 2 + w) / W, 1 - (this.cy + pad / 2) / H]; this.cx += w + pad; this.row = Math.max(this.row, h + pad); this.map.set(key, r); return r;
  }
  texture(aniso = 8) { const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; }
}
/** Text fitted into a box, centred on (cx, cy). */
export function text(x, s, cx, cy, h, { w = 1e9, font = FONT, weight = 700, color = '#14140f', align = 'center' } = {}) { x.font = `${weight} ${h}px ${font}`; x.textAlign = align; x.textBaseline = 'middle'; x.fillStyle = color; const m = x.measureText(s).width, k = Math.min(1, w / m); x.save(); x.translate(cx, cy + h * 0.05); x.scale(k, 1); x.fillText(s, 0, 0); x.restore(); }
/** Knock paint off: random chips and scratches (alpha) */
export function wearOut(x, w, h, n, seed = 1) { const r = rng(seed); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { x.globalAlpha = 0.25 + r() * 0.75; x.beginPath(); x.ellipse(r() * w, r() * h, 0.5 + r() ** 3 * w * 0.03, 0.5 + r() ** 3 * h * 0.03, r() * 3, 0, 7); x.fill(); } x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }

/* ---------- batching ---------- */
// decals, see-through sheets, and fittings too small to be missed in the shadow map (each caster is redrawn in every cascade)
const NOSHADOW = new Set(['stencil', 'contact', 'mesh', 'translucent', 'wire', 'lens', 'glass', 'lamp', 'brass', 'metalBare', 'cardboard', 'rust']);
export class Batch {
  constructor(ctx, name, { shadows = true } = {}) { this.ctx = ctx; this.name = name; this.shadows = shadows; this.map = new Map(); this.meshes = []; this.box = new THREE.Box3(); }
  push(key, g, m, tint, uvo) {
    if (!g.attributes.normal) g.computeVertexNormals(); g = clean(g); g.applyMatrix4(m); const n = g.attributes.position.count;
    if (!g.attributes.color) { const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = tint.r; c[i * 3 + 1] = tint.g; c[i * 3 + 2] = tint.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    if (uvo) { const u = g.attributes.uv; for (let i = 0; i < n; i++) u.setXY(i, u.getX(i) + uvo[0], u.getY(i) + uvo[1]); }
    (this.map.get(key) ?? this.map.set(key, []).get(key)).push(g);
  }
  pen(x = 0, y = 0, z = 0, yaw = 0, tint) { return new Pen(this, new M4().makeRotationY(yaw * Math.PI / 180).setPosition(x, y, z), tint ?? new THREE.Color(1, 1, 1)); }
  build(parent, materials = {}) {
    for (const [key, list] of this.map) {
      const g = mergeGeometries(list), m = new THREE.Mesh(g, materials[key] ?? mat(key)); g.computeBoundingSphere(); m.name = `${this.name}:${key}`; m.matrixAutoUpdate = false;
      const decal = NOSHADOW.has(key); m.castShadow = this.shadows && !decal; m.receiveShadow = key !== 'contact'; if (key === 'contact') m.renderOrder = -1; if (key === 'stencil') m.renderOrder = 1;
      parent.add(m); this.meshes.push(m); g.computeBoundingBox(); this.box.union(g.boundingBox);
      const s = SURF[key]; if (s) this.ctx.world.addShootable(m, { surface: s[0], thickness: s[1] });
    }
    this.map.clear(); return this;
  }
}
const _c = new THREE.Color(), _t = new THREE.Color();
export class Pen {
  constructor(b, m, tint, painted = false) { this.b = b; this.m = m; this.t = tint; this.g = painted; }
  /** nested frame: position, rotation in degrees */
  sub(x, y, z, ry = 0, rx = 0, rz = 0) { const D = Math.PI / 180; return new Pen(this.b, this.m.clone().multiply(new M4().makeRotationFromEuler(new THREE.Euler(rx * D, ry * D, rz * D, 'YXZ')).setPosition(x, y, z)), this.t, this.g); }
  tint(c, k = 1) { return new Pen(this.b, this.m, (c.isColor ? c.clone() : new THREE.Color(c)).multiplyScalar(k), true); }
  /** same frame, brightness jittered */
  vary(a = 0.12) { return new Pen(this.b, this.m, this.t.clone().multiplyScalar(1 + (R() - 0.5) * 2 * a), this.g); }
  geo(key, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, { uvo = true } = {}) {
    if (Array.isArray(g)) g = join(g); if (x || y || z || rx || ry || rz) xf(g, [x, y, z], [rx, ry, rz]);
    const pitch = key === 'corrugated' ? 0.08 : key.startsWith('container') ? 0.278 : 0; // sheets keep their phase
    this.b.push(key, g, this.m, this.g && GAIN[key] ? _t.copy(this.t).multiplyScalar(GAIN[key]) : this.t, uvo ? [pitch ? Math.floor(R() * 24) * pitch : R() * 3, R() * 3] : null); return this;
  }
  box(key, w, h, d, x = 0, y = 0, z = 0, b = 0, r = [0, 0, 0]) { return this.geo(key, box(w, h, d, b), x, y, z, ...r); }
  cyl(key, r, h, x, y, z, { seg = 14, ch = 0, r2 = r, rot = [0, 0, 0] } = {}) { return this.geo(key, cyl(r, h, seg, ch, r2), x, y, z, ...rot); }
  rod(key, a, b, r, seg = 6) { return this.geo(key, rod(a, b, r, seg)); }
  pipe(key, pts, r, o = {}) { return this.geo(key, pipe(pts, r, o.seg, o.rad ?? 6, o.curved)); }
  /** textured quad facing local +Z. rect = atlas uv rect */
  label(key, rect, w, h, x, y, z, r = [0, 0, 0]) { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, rect[0] + (rect[2] - rect[0]) * u.getX(i), rect[1] + (rect[3] - rect[1]) * u.getY(i)); return this.geo(key, g, x, y, z, ...r, { uvo: false }); }
  /** soft dark contact patch on the ground */
  contact(w, d, x = 0, z = 0, k = 1, y = 0.012) { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const t = new Pen(this.b, this.m, _c.clone().setRGB(k, k, k)); t.geo('contact', g, x, y, z, 0, 0, 0, { uvo: false }); return this; }
  world(x, y, z) { return new V(x, y, z).applyMatrix4(this.m); }
  collide(w, h, d, x = 0, y = h / 2, z = 0, extra) { const c = this.world(x, y, z), e = this.m.elements; return this.b.ctx.world.addCollider({ center: [c.x, c.y, c.z], half: [w / 2, h / 2, d / 2], yaw: Math.atan2(-e[2], e[0]), ...extra }); }
}
