// Light of the covered passages without light sources: the kit's own materials plus a fixed table of warm lamps and grates, and one additive mesh for shafts and panes.
import * as THREE from 'three';
const MAX = 20;
/** kit whose lit materials also receive the lamps of `list`: [x, y, z, radius, [r, g, b]] */
export function litKit(K, ctx, list) {
  (ctx.map.lamps ??= []).push(...list); // cover.js lights the players by the same table
  if (list.length > MAX) console.warn('[bazaar west] too many lamps', list.length);
  const pos = Array.from({ length: MAX }, (_, i) => new THREE.Vector4(...(list[i]?.slice(0, 4) ?? [0, -99, 0, 0.01]))), base = Array.from({ length: MAX }, (_, i) => new THREE.Vector3(...(list[i]?.[4] ?? [0, 0, 0])));
  const sun = list.map((l) => !!l[5]), col = base.map((v) => v.clone()), U = { uWl: { value: pos }, uWc: { value: col }, uWa: { value: new THREE.Vector3() } }, lampOn = { value: 1 }, cache = new Map();
  const follow = () => { const s = K.town.uniforms.uBzSun.value, dark = ctx.env?.lampLevel ?? 0, k = 1 - 0.55 * dark; lampOn.value = 0.75 - 0.35 * dark; for (let i = 0; i < list.length; i++) { if (sun[i]) col[i].set(s.r, s.g, s.b).multiply(base[i]); else col[i].copy(base[i]).multiplyScalar(k); } U.uWa.value.set(0.095, 0.088, 0.08).multiplyScalar(1 - 0.7 * dark); };
  const make = (key) => {
    const src = K.material(key); let m;
    if (key === 'halo') { m = new THREE.ShaderMaterial({ uniforms: { ...src.uniforms, uBzLamp: lampOn }, vertexShader: src.vertexShader, fragmentShader: src.fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); return m; }
    m = src.clone(); m.shadowSide = src.shadowSide;
    m.onBeforeCompile = (s, r) => { src.onBeforeCompile(s, r); if (key === 'glow') { s.uniforms.uBzLamp = lampOn; return; } Object.assign(s.uniforms, U);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uWl[${MAX}]; uniform vec3 uWc[${MAX}], uWa;`).replace('#include <aomap_fragment>', /* glsl */`
        { vec3 w = uWa * ( 0.75 + 0.25 * bG.y ) * bRoof; for ( int i = 0; i < ${list.length}; i ++ ) { vec3 d = uWl[i].xyz - vBP; float r = length( d ), a = max( 0.0, 1.0 - r / uWl[i].w ); w += uWc[i] * a * a * ( 0.22 + 0.78 * max( 0.0, dot( bG, d / max( r, 0.01 ) ) ) ) / ( 0.6 + 0.3 * r * r ); }
          w *= 1.0 - 0.5 * smoothstep( 0.3, 0.9, - bWN.y ); reflectedLight.indirectDiffuse += w * diffuseColor.rgb * bAO; }
        #include <aomap_fragment>`); };
    m.customProgramCacheKey = () => `bz-west-${key}-${list.length}`; m.name = 'bz:west:' + key; return m;
  };
  ctx.world.onUpdate(follow); follow();
  return Object.assign(Object.create(K), { material: (k) => cache.get(k) ?? cache.set(k, make(k)).get(k) });
}
/** collects panes, shafts and floor patches; colour is that of the sun of the moment */
export function createShafts(K) {
  const pos = [], uv = [], dat = [], idx = [];
  const quad = (P, kind, a, bars = 0) => { const o = pos.length / 3; P.forEach((p, i) => { pos.push(...p); uv.push(i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0); dat.push(kind, a, bars); }); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  return { quad,
    /** thin at body height, or it hides whoever stands behind it; a prism of dusty air from the rectangle at o (half vectors u, v) along d; its foot lies on the floor at y */
    shaft(o, u, v, d, y, { a = 0.1, bars = 5, patch = 1 } = {}) {
      const at = (p, q, k) => [0, 1, 2].map((i) => o[i] + u[i] * p + v[i] * q + d[i] * k), foot = (p, q) => { const s = at(p, q, 0); return at(p, q, (y - s[1]) / d[1]); };
      for (const q of [-0.8, -0.27, 0.27, 0.8]) quad([at(-1, q, 0), at(1, q, 0), foot(1, q), foot(-1, q)], 1, a, bars);
      for (const p of [-0.7, 0, 0.7]) quad([at(p, -1, 0), at(p, 1, 0), foot(p, 1), foot(p, -1)], 1, a * 0.7);
      quad([foot(-1, -1), foot(1, -1), foot(1, 1), foot(-1, 1)].map(([x, yy, z]) => [x, yy + 0.018, z]), 2, patch, bars);
    },
    build(ctx) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('dat', new THREE.Float32BufferAttribute(dat, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uBzSun: K.town.uniforms.uBzSun, uBzTime: K.town.uniforms.uBzTime },
        vertexShader: 'attribute vec3 dat; varying vec2 vU; varying vec3 vD, vP; void main(){ vU = uv; vD = dat; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: /* glsl */`uniform vec3 uBzSun; uniform float uBzTime; varying vec2 vU; varying vec3 vD, vP;
          void main() { float e = smoothstep( 0.0, 0.16, vU.x ) * ( 1.0 - smoothstep( 0.84, 1.0, vU.x ) ), b = vD.z > 0.5 ? smoothstep( 0.06, 0.2, abs( fract( vU.x * vD.z ) - 0.5 ) ) : 1.0; vec3 c;
            if ( vD.x < 0.5 ) c = uBzSun * vec3( 0.95, 1.0, 1.08 ) * vD.y;
            else if ( vD.x < 1.5 ) { float n = 0.75 + 0.25 * sin( vP.x * 3.1 + vP.y * 2.3 + uBzTime * 0.31 ) * sin( vP.z * 2.7 - vP.y * 1.7 + uBzTime * 0.23 ); c = uBzSun * vD.y * e * mix( b, 1.0, 0.6 ) * n * pow( clamp( 1.0 - vU.y, 0.0, 1.0 ), 2.4 ) * smoothstep( 0.4, 1.8, distance( vP, cameraPosition ) ); }
            else c = uBzSun * vec3( 0.40, 0.33, 0.24 ) * vD.y * e * b * smoothstep( 0.0, 0.12, vU.y ) * ( 1.0 - smoothstep( 0.88, 1.0, vU.y ) );
            gl_FragColor = vec4( c, 1.0 ); }` }));
      m.name = 'bz:west:shafts'; m.renderOrder = 4; m.raycast = () => {}; m.matrixAutoUpdate = false; ctx.world.root.add(m); return m;
    } };
}
/** a batch that spends less: boxes that are thin or hang overhead keep no chamfer, and meshes are cut by place(z) instead of by the kit's grid */
export function lean(b, ground, place) {
  const push = b.push.bind(b), build = b.build.bind(b), c = new THREE.Vector3(), ax = ['X', 'Y', 'Z'];
  b.push = (key, g, m, o) => {
    if (g.index?.count === 132 && g.attributes.position.count === 24) { // the kit's chamfered box: its first 12 triangles are the six sides
      g.computeBoundingBox(); const { min, max } = g.boundingBox, P = g.attributes.position, size = max.clone().sub(min); c.copy(min).add(max).multiplyScalar(0.5); const mid = c.clone(), square = g.attributes.normal.array.every((n) => Math.abs(n) < 1e-3 || Math.abs(n) > 0.999); c.applyMatrix4(m);
      if (square && (Math.min(size.x, size.y, size.z) < 0.075 || c.y > ground(c.x, c.z) + 2.6)) { for (let i = 0; i < 24; i++) for (const a of ax) { const k = a.toLowerCase(); P[`set${a}`](i, P[`get${a}`](i) > mid[k] ? max[k] : min[k]); } g.setIndex([...g.index.array.slice(0, 36)]); }
    }
    push(key, g, m, o);
  };
  b.build = () => { const all = [...b.map.values()]; b.map.clear();
    for (const e of all) for (const g of e.list) { const s = e.key === 'cloth' && e.s !== 'sandbag' ? 'fabric' : e.s, th = s === 'sandbag' ? Infinity : e.key === 'wood' ? (e.th > 0.1 ? 0.12 : 0.045) : e.key === 'metal' ? (e.th > 0.008 ? 0.012 : 0.003) : e.key === 'wall' ? Infinity : e.th, id = `${e.key}|${s}|${th}|${place(g.attributes.position.getZ(0))}`; (b.map.get(id) ?? b.map.set(id, { key: e.key, s, th, list: [] }).get(id)).list.push(g); }
    return build(); };
  return b;
}
/** index.js treats every zone-*.js as a zone; this one is only a helper */
export default function build() {}
