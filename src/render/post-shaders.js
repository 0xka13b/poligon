// GLSL of the post chain. Depth convention: linear view distance in metres; in the half-res buffer the gun is stored negative (sign = layer mask).
export const LINEAR_Z = /* glsl */`
uniform sampler2D tDepth; uniform vec2 uNF; uniform float uSplit; out vec4 o;
void main(){ float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r; bool none = d >= 1.0 || d < uSplit; d = (d - uSplit) / (1.0 - uSplit); o = vec4(none ? 1e5 : uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x))); }`;

export const HALF_Z = /* glsl */`
uniform sampler2D tDepth, tZ; uniform vec2 uNF; uniform float uSolo, uSplit; out vec4 o;
void main(){ ivec2 p = min(ivec2(gl_FragCoord.xy) * 2, textureSize(tDepth, 0) - 1); float d = texelFetch(tDepth, p, 0).r / uSplit;
  o = vec4(d < 1.0 ? -uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)) : uSolo > 0.5 ? 1e5 : texelFetch(tZ, p, 0).r); }`;

// GTAO (r) + screen-space contact shadow toward the sun (g). One pass serves both scales: metres for the world, centimetres for the gun.
export const AO = /* glsl */`
uniform sampler2D tHalf; uniform vec2 uTan, uR; uniform float uPx, uMaxPx; uniform vec3 uSun; uniform float uContact; out vec4 o;
const float PI = 3.14159265;
ivec2 sz;
float zAt(ivec2 p){ return texelFetch(tHalf, clamp(p, ivec2(0), sz - 1), 0).r; }
vec3 posAt(ivec2 p, float z){ vec2 q = (vec2(clamp(p, ivec2(0), sz - 1)) + 0.5) / vec2(sz) * 2.0 - 1.0; return vec3(q * uTan * z, -z); }
vec3 posAt(ivec2 p){ return posAt(p, abs(zAt(p))); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  sz = textureSize(tHalf, 0); ivec2 p = ivec2(gl_FragCoord.xy); float s = zAt(p), z = abs(s); bool gun = s < 0.0;
  o = vec4(1.0); if (z > 160.0) return;
  vec3 P = posAt(p, z), l = posAt(p - ivec2(1,0)), r = posAt(p + ivec2(1,0)), b = posAt(p - ivec2(0,1)), t = posAt(p + ivec2(0,1));
  vec3 dx = p.x > 0 && (p.x == sz.x - 1 || abs(l.z - P.z) < abs(r.z - P.z)) ? P - l : r - P, dy = p.y > 0 && (p.y == sz.y - 1 || abs(b.z - P.z) < abs(t.z - P.z)) ? P - b : t - P;
  vec3 N = normalize(cross(dx, dy)), V = normalize(-P);
  float R = gun ? uR.y : uR.x * (1.0 + z * 0.03), rpx = min(R / z * uPx, uMaxPx), n1 = ign(gl_FragCoord.xy), n2 = fract(ign(gl_FragCoord.yx + 17.3) + 0.5 * float((p.x + p.y) & 1));
  P += V * z * 0.0012;
  float vis = 0.0;
  if (rpx > 1.2) {
    for (int i = 0; i < SLICES; i++) {
      float a = (float(i) + n1) * PI / float(SLICES); vec2 w = vec2(cos(a), sin(a)); vec3 D = vec3(w, 0.0), od = D - dot(D, V) * V, ax = normalize(cross(od, V)), pn = N - ax * dot(N, ax);
      float pl = max(length(pn), 1e-4), cn = clamp(dot(pn, V) / pl, 0.0, 1.0), n = sign(dot(od, pn)) * acos(cn);
      float lo0 = cos(n + PI * 0.5), lo1 = cos(n - PI * 0.5), h0 = lo0, h1 = lo1;
      for (int j = 0; j < STEPS; j++) {
        float k = (float(j) + n2) / float(STEPS); vec2 off = w * max(k * k * rpx, float(j) + 1.0); ivec2 io = ivec2(round(off));
        vec3 d0 = posAt(p + io) - P, d1 = posAt(p - io) - P; float l0 = length(d0), l1 = length(d1);
        h0 = max(h0, mix(lo0, dot(d0 / l0, V), clamp(1.6 - 1.6 * l0 / R, 0.0, 1.0))); h1 = max(h1, mix(lo1, dot(d1 / l1, V), clamp(1.6 - 1.6 * l1 / R, 0.0, 1.0)));
      }
      float a0 = -acos(clamp(h1, -1.0, 1.0)), a1 = acos(clamp(h0, -1.0, 1.0)), sn = sin(n);
      vis += pl * (cn + 2.0 * a0 * sn - cos(2.0 * a0 - n) + cn + 2.0 * a1 * sn - cos(2.0 * a1 - n)) * 0.25;
    }
    vis = clamp(vis / float(SLICES), 0.0, 1.0);
  } else vis = 1.0;
  o.r = mix(vis, 1.0, smoothstep(45.0, 150.0, z));
#if CONTACT > 0
  float nl = dot(N, uSun);
  if (uContact > 0.0 && nl > 0.02 && z < 40.0) {
    float len = gun ? 0.09 : min(0.45, 0.12 + z * 0.03), thick = gun ? 0.035 : 0.25; vec3 q = P + N * (gun ? 0.0012 : 0.004 + z * 0.002); float occ = 0.0;
    for (int j = 0; j < CONTACT; j++) {
      float k = (float(j) + 0.25 + n2 * 0.75) / float(CONTACT); vec3 c = q + uSun * len * k * k; if (c.z > -0.02) break;
      vec2 su = c.xy / (-c.z * uTan) * 0.5 + 0.5; if (any(lessThan(su, vec2(0.0))) || any(greaterThan(su, vec2(1.0)))) break;
      float sz_ = zAt(ivec2(su * vec2(sz))); if ((sz_ < 0.0) != gun) continue; float dz = -c.z - abs(sz_);
      if (dz > (gun ? 0.0008 : 0.004 + z * 0.0015) && dz < thick) { occ = 1.0 - k * k * 0.7; break; }
    }
    o.g = 1.0 - occ * smoothstep(0.02, 0.2, nl) * (1.0 - smoothstep(20.0, 40.0, z));
  }
#endif
}`;

export const AO_BLUR = /* glsl */`
uniform sampler2D tAO, tHalf; uniform vec2 uDir; out vec4 o;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(tHalf, 0) - 1, dir = ivec2(uDir); float z = texelFetch(tHalf, p, 0).r, w = 1.0; vec2 a = texelFetch(tAO, p, 0).rg;
  if (abs(z) > 160.0) { o = vec4(1.0); return; }
  float zl = texelFetch(tHalf, clamp(p - dir, ivec2(0), m), 0).r, zr = texelFetch(tHalf, clamp(p + dir, ivec2(0), m), 0).r, g = abs(zl - z) < abs(zr - z) ? z - zl : zr - z; g = clamp(g, -abs(z) * 0.08, abs(z) * 0.08);
  for (int i = -3; i <= 3; i++) { if (i == 0) continue; ivec2 q = clamp(p + dir * i, ivec2(0), m); float zi = texelFetch(tHalf, q, 0).r, k = exp(-float(i * i) * 0.13) * max(0.0, 1.0 - abs(zi - z - g * float(i)) / (abs(z) * 0.02 + 0.0015)); a += texelFetch(tAO, q, 0).rg * k; w += k; }
  o = vec4(a / w, 0.0, 1.0); }`;

// AO + camera motion blur (world only) + near blur of the gun in ADS. Alpha = gun mask.
export const RESOLVE = /* glsl */`
uniform sampler2D tColor, tZ, tDepth, tAO, tHalf; uniform vec2 uNF, uTan, uRes; uniform mat4 uReproj; uniform float uShutter, uAO, uShadow, uDof, uSolo, uSplit; uniform vec2 uGunVel; out vec4 o;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float gz(ivec2 p){ float d = texelFetch(tDepth, p, 0).r / uSplit; return d < 1.0 ? uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)) : 0.0; }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), m = ivec2(uRes) - 1; float g = gz(p); bool gun = g > 0.0; float z = gun ? g : uSolo > 0.5 ? 1e5 : texelFetch(tZ, p, 0).r;
  vec3 c = texelFetch(tColor, p, 0).rgb; float n = ign(gl_FragCoord.xy);
#ifdef MBLUR
  if (!gun && uShutter > 0.0) {
    vec4 h = uReproj * vec4((uv * 2.0 - 1.0) * uTan * z, -z, 1.0); vec2 v = (uv - (h.xy / h.w * 0.5 + 0.5)) * uShutter; v *= min(1.0, 0.045 / max(length(v), 1e-6));
    if (h.w > 0.0 && length(v * uRes) > 1.0) { vec3 s = c; float w = 1.0;
      for (int i = 0; i < MBLUR; i++) { vec2 q = clamp(uv + v * ((float(i) + n) / float(MBLUR) - 0.5), vec2(0.001), vec2(0.999)); if (texelFetch(tDepth, ivec2(q * uRes), 0).r < uSplit) continue; s += textureLod(tColor, q, 0.0).rgb; w += 1.0; }
      c = s / w; }
  } else if (gun && length(uGunVel * uRes) > 1.0) { vec3 s = c; float w = 1.0; for (int i = 0; i < 5; i++) { ivec2 q = clamp(p + ivec2(uGunVel * uRes * ((float(i) + n) / 5.0 - 0.5)), ivec2(0), m); if (texelFetch(tDepth, q, 0).r < uSplit) { s += texelFetch(tColor, q, 0).rgb; w += 1.0; } } c = s / w; }
#endif
  if (uDof > 0.0) { // focus is on the target and the front sight: what sits close to the eye melts, and bleeds over the background
    float R = uDof * uRes.y / 1440.0, a = n * 6.2831853, keep = smoothstep(0.02, 0.07, length((uv - 0.5) * vec2(uRes.x / uRes.y, 1.0))); vec3 s = c; float w = 1.0;
    if (R * keep > 0.6) { float me = gun ? clamp(0.26 / z - 1.0, 0.0, 1.6) * R * keep : 0.0;
      for (int i = 0; i < 22; i++) { float r = sqrt((float(i) + 0.5) / 22.0) * 1.6 * R; vec2 d = vec2(cos(a), sin(a)) * r; a += 2.3999632; ivec2 q = clamp(p + ivec2(round(d)), ivec2(0), m); float zq = gz(q), cq = zq > 0.0 ? clamp(0.26 / zq - 1.0, 0.0, 1.6) * R * keep : (gun ? me : 0.0); float k = clamp(cq - r + 1.0, 0.0, 1.0); s += texelFetch(tColor, q, 0).rgb * k; w += k; }
      c = s / w; } }
#ifdef USE_AO
  { vec2 hp = gl_FragCoord.xy * 0.5 - 0.25; hp -= 0.25; ivec2 b = ivec2(floor(hp)), hm = textureSize(tHalf, 0) - 1; vec2 f = hp - vec2(b), a = vec2(0.0); float w = 0.0;
    for (int i = 0; i < 4; i++) { ivec2 q = ivec2(i & 1, i >> 1), t = clamp(b + q, ivec2(0), hm); float zi = texelFetch(tHalf, t, 0).r, k = (q.x == 1 ? f.x : 1.0 - f.x) * (q.y == 1 ? f.y : 1.0 - f.y) + 0.02; k *= (zi < 0.0) == gun ? 1.0 / (0.004 + abs(abs(zi) - z) / z) : 1e-4; a += texelFetch(tAO, t, 0).rg * k; w += k; }
    a /= w; if (!gun) { a.r = max(a.r, 0.4); a.g = max(a.g, 0.15); } /* thin grass at half resolution would turn into black specks */ float ao = mix(1.0, a.r, uAO); vec3 alb = clamp(c * 0.7, 0.02, 0.5); c *= max(vec3(ao), ((ao * (2.0404 * alb - 0.3324) + (-4.7951 * alb + 0.6417)) * ao + (2.7552 * alb + 0.6903)) * ao) * mix(1.0, a.g, uShadow); }
#endif
  o = vec4(min(max(c, vec3(0.0)), vec3(400.0)), gun ? 1.0 : 0.0);
}`;

// rgb = what is brighter than the sensor's white, a = log2 luminance for the light meter
export const BLOOM_IN = /* glsl */`
uniform sampler2D tSrc, tEV; uniform vec2 uTexel; uniform float uBase, uThreshold; out vec4 o;
void main(){ float gain = uBase * exp2(texelFetch(tEV, ivec2(0), 0).r); vec3 s = vec3(0.0); float w = 0.0, lg = 0.0;
  for (int i = 0; i < 4; i++) { vec3 c = textureLod(tSrc, uv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uTexel, 0.0).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); lg += log2(clamp(l, 1e-4, 64.0)); c *= gain; l *= gain; float e = max(l - uThreshold, 0.0); c *= e * e / ((e + 1.5) * max(l, 1e-4)); float k = 1.0 / (1.0 + l * 0.25); s += c * k; w += k; }
  o = vec4(s / w, lg * 0.25); }`;
export const DOWN = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; out vec4 o;
#define T(x, y) textureLod(tSrc, uv + vec2(x, y) * uTexel, 0.0)
void main(){ o = (T(-1., -1.) + T(1., -1.) + T(-1., 1.) + T(1., 1.)) * 0.125 + (T(-2., -2.) + T(2., -2.) + T(-2., 2.) + T(2., 2.)) * 0.03125 + (T(0., -2.) + T(-2., 0.) + T(2., 0.) + T(0., 2.)) * 0.0625 + T(0., 0.) * 0.125; }`;
export const UP = /* glsl */`
uniform sampler2D tSrc, tAdd; uniform vec2 uTexel; uniform float uMix; out vec4 o;
#define T(x, y) textureLod(tSrc, uv + vec2(x, y) * uTexel, 0.0).rgb
void main(){ vec3 c = T(0., 0.) * 0.25 + (T(-1., 0.) + T(1., 0.) + T(0., -1.) + T(0., 1.)) * 0.125 + (T(-1., -1.) + T(1., -1.) + T(-1., 1.) + T(1., 1.)) * 0.0625; o = vec4(textureLod(tAdd, uv, 0.0).rgb + c * uMix, 1.0); }`;

// 1x1: (EV correction, its velocity). An underdamped spring gives the hunting auto-exposure of a small camera.
export const ADAPT = /* glsl */`
uniform sampler2D tLum, tPrev; uniform float uBase, uKey, uStrength, uDt, uReset; uniform vec2 uRange, uSpring; out vec4 o;
void main(){ float s = 0.0, w = 0.0; for (int y = 0; y < 9; y++) for (int x = 0; x < 16; x++) { vec2 q = (vec2(x, y) + 0.5) / vec2(16.0, 9.0), d = (q - vec2(0.5, 0.48)) * vec2(1.5, 1.7); float k = 0.25 + exp(-dot(d, d) * 2.5); s += textureLod(tLum, q, 0.0).a * k; w += k; }
  float ev = clamp(uStrength * (log2(uKey) - s / w - log2(uBase)), uRange.x, uRange.y); vec2 e = texelFetch(tPrev, ivec2(0), 0).rg;
  if (uReset > 0.5 || !(abs(e.x) < 50.0)) e = vec2(ev, 0.0); else { float h = uDt * 0.25; for (int i = 0; i < 4; i++) { e.y += (uSpring.x * (ev - e.x) - uSpring.y * e.y) * h; e.x += e.y * h; } }
  o = vec4(e, 0.0, 1.0); }`;

const TONE = /* glsl */`
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
vec3 agx(vec3 c, float contrast, float sat){
  const mat3 TO = mat3(0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956), FROM = mat3(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187);
  const mat3 IN = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859), OUT = mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405);
  c = IN * (TO * c); c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0); vec3 x2 = c * c, x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  c = 0.42 * pow(max(c, 0.0) / 0.42, vec3(contrast)); c = mix(c, 0.78 + 0.24 * (1.0 - exp(-(c - 0.78) / 0.24)), step(0.78, c)); float l = dot(c, LUMA); c = max(l + (c - l) * sat, 0.0);
  c = FROM * pow(max(OUT * c, 0.0), vec3(2.2)); return clamp(c, 0.0, 1.0); }
vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
/** display-referred grade: cold green shadows, bone highlights, olive greens kept, blues held back */
vec3 grade(vec3 c, float k){ float l = dot(c, LUMA); c += k * mix(vec3(-0.010, 0.002, 0.004), vec3(0.012, 0.004, -0.014), smoothstep(0.1, 0.85, l)); float b = max(c.b - max(c.r, c.g), 0.0); c.b -= b * 0.35 * k; return clamp(c, 0.0, 1.0); }
float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`;

const SHARP = /* glsl */`
// Catmull-Rom in 5 bilinear taps: scaling and lens distortion without the blur of a bilinear fetch. Clamped, so bright edges do not ring.
vec3 sharp(vec2 q){
  vec2 p = q * uSrc, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
  vec2 a = (c - 1.0) / uSrc, b = (c + w2 / w12) / uSrc, d = (c + 2.0) / uSrc; vec3 m = textureLod(tSrc, b, 0.0).rgb, n0 = textureLod(tSrc, vec2(b.x, a.y), 0.0).rgb, n1 = textureLod(tSrc, vec2(a.x, b.y), 0.0).rgb, n2 = textureLod(tSrc, vec2(d.x, b.y), 0.0).rgb, n3 = textureLod(tSrc, vec2(b.x, d.y), 0.0).rgb;
  vec4 k = vec4(w12.x * w0.y, w0.x * w12.y, w3.x * w12.y, w12.x * w3.y); float km = w12.x * w12.y; vec3 r = (m * km + n0 * k.x + n1 * k.y + n2 * k.z + n3 * k.w) / (km + k.x + k.y + k.z + k.w);
  return clamp(r, min(m, min(min(n0, n1), min(n2, n3))), max(m, max(max(n0, n1), max(n2, n3)))); }`;

export const CLEAN = /* glsl */`
uniform sampler2D tSrc, tBloom, tEV; uniform vec2 uRes, uSrc; uniform float uBase, uAuto, uTime, uBloom, uFlash, uGrain, uVig, uAspect, uContrast; out vec4 o; ${TONE}${SHARP}
void main(){ float gain = uBase * exp2(uAuto * texelFetch(tEV, ivec2(0), 0).r) * (1.0 + uFlash * 0.7); vec3 c = sharp(uv) * gain + textureLod(tBloom, uv, 0.0).rgb * uBloom * (1.0 + uFlash);
  vec2 q = (uv - 0.5) * vec2(uAspect, 1.0); c *= 1.0 - uVig * smoothstep(0.35, 1.05, length(q)); c = grade(srgb(agx(c, uContrast, 1.12)), 0.7);
  vec3 n = h33(vec3(floor(gl_FragCoord.xy), uTime)); float l = dot(c, LUMA); c += (n.x + n.y - 1.0) * uGrain * (0.35 + sqrt(l) * (1.0 - l)) + (n.z - 0.5) / 255.0; o = vec4(c, 1.0); }`;

// Glass and sensor of the body camera: rolling shutter, barrel, lateral CA, soft corners, cover dirt, vignette, exposure, clipping. Output is display-referred.
export const LENS = /* glsl */`
uniform sampler2D tSrc, tBloom, tEV, tDirt, tZ; uniform vec2 uK, uSkew, uRes, uSrc; uniform vec4 uWob; uniform vec3 uSunUV; uniform float uBase, uTime, uBloom, uFlash, uAspect, uScale, uLens, uCA, uBreath; out vec4 o; ${TONE}${SHARP}
void main(){
  float asp2 = uAspect * uAspect + 1.0; vec2 p = (uv - 0.5) * 2.0, q = p * vec2(uAspect, 1.0); float r2 = dot(q, q) / asp2;
  vec4 dirt = textureLod(tDirt, uv, 0.0); vec2 s = p * (1.0 + r2 * (uK.x + r2 * uK.y)) / uScale;
  s += uSkew * p.y + vec2(sin(p.y * uWob.y + uWob.z), 0.6 * cos(p.y * uWob.y * 0.8 + uWob.z * 1.3)) * uWob.x * abs(p.y);
  s += (dirt.ba - 0.5) * 0.035 * uLens; vec2 u = s * 0.5 + 0.5;
  // lateral CA and corner softness share one spectral smear along the radius
  float amt = uCA * r2 * (0.35 + 0.65 * r2); vec3 c;
  if (amt * uRes.x < 0.6) c = sharp(u);
  else { vec2 d = s * amt, t = vec2(-d.y, d.x) * 0.55; float j = h13(vec3(gl_FragCoord.xy, 3.0)) - 0.5; c = vec3(0.0); vec3 w = vec3(0.0); for (int i = 0; i < 8; i++) { float k = (float(i) + 0.5 + j) / 8.0; vec3 ww = clamp(1.6 - abs(k - vec3(0.82, 0.5, 0.18)) * 4.2, 0.0, 1.0) + 0.02; c += textureLod(tSrc, u + d * (0.5 - k) + t * (float((i * 5) & 7) / 7.0 - 0.5 + j * 0.14) * r2, 0.0).rgb * ww; w += ww; } c /= w; }
  float gain = uBase * exp2(texelFetch(tEV, ivec2(0), 0).r) * uBreath * (1.0 + uFlash * 1.1);
  vec3 b = textureLod(tBloom, u, 0.0).rgb; c = c * gain + b * uBloom * (1.0 + uFlash * 1.5);
  // specks and water on the cover: far out of focus, they only show when something bright stands behind them or the sun rakes the glass
  vec2 sd = (uv - uSunUV.xy) * vec2(uAspect, 1.0); float rake = 0.0;
  if (uSunUV.z > 0.0) { float seen = 0.0; for (int i = 0; i < 5; i++) { vec2 t = clamp(uSunUV.xy, 0.002, 0.998) + vec2(cos(float(i) * 2.4), sin(float(i) * 2.4)) * 0.006 * float(i); seen += step(5e4, texelFetch(tZ, ivec2(clamp(t, 0.0, 0.999) * vec2(textureSize(tZ, 0))), 0).r); } rake = uSunUV.z * seen * 0.2 * (exp(-dot(sd, sd) * 2.2) + 0.12); }
  c *= 1.0 - dirt.r * 0.07 * uLens; c += (dirt.r * 0.5 + dirt.g * 0.3) * uLens * (b * 0.7 + vec3(1.0, 0.86, 0.66) * rake * 0.16) + vec3(1.0, 0.86, 0.68) * rake * 0.05 * uLens;
  float r = sqrt(r2); c *= 1.0 - uLens * 0.62 * smoothstep(0.42, 1.05, r); 
  float rim = smoothstep(0.93, 1.045, r + 0.012 * uv.y); c *= 1.0 - uLens * rim * 0.94; // barrel of the housing just bites the corners
  c = min(c, vec3(9.0)); c = agx(c, 1.3, 1.0); c = srgb(c);
  c = grade(c, 1.0); c = min((c - 0.004) * 1.05, 1.0); c = mix(c, c * vec3(1.0, 1.006, 0.985), uLens);
  o = vec4(max(c, 0.0), step(textureLod(tZ, u, 0.0).r, 5e4)); }`; // alpha 0 = sky: the encoder has nothing to smear there

// Low-res reference frame of the encoder: blocks refresh late when the picture moves fast.
export const CODEC = /* glsl */`
uniform sampler2D tSrc, tPrev; uniform vec2 uRes; uniform float uMotion, uTime, uReset; out vec4 o; ${TONE}
void main(){ vec2 t = 1.0 / uRes; vec3 c = (textureLod(tSrc, uv + t * vec2(-0.25, -0.25), 0.0).rgb + textureLod(tSrc, uv + t * vec2(0.25, -0.25), 0.0).rgb + textureLod(tSrc, uv + t * vec2(-0.25, 0.25), 0.0).rgb + textureLod(tSrc, uv + t * vec2(0.25, 0.25), 0.0).rgb) * 0.25;
  float k = uReset > 0.5 ? 1.0 : 1.0 - uMotion * (0.35 + 0.45 * h13(vec3(floor(gl_FragCoord.xy / 4.0), uTime))); o = vec4(mix(texelFetch(tPrev, ivec2(gl_FragCoord.xy), 0).rgb, c, k), 1.0); }`;

// In-camera processing: noise, noise reduction in chroma, over-sharpening, compression.
export const SENSOR = /* glsl */`
uniform sampler2D tSrc, tCodec, tEV; uniform vec2 uRes; uniform float uTime, uMotion, uPx, uLens, uNoise, uBase, uSharp; out vec4 o; ${TONE}
const mat3 YCC = mat3(0.2126, -0.1146, 0.5, 0.7152, -0.3854, -0.4542, 0.0722, 0.5, -0.0458), RGB = mat3(1.0, 1.0, 1.0, 0.0, -0.1873, 1.8556, 1.5748, -0.4681, 0.0);
#define S(x, y) textureLod(tSrc, uv + vec2(x, y) * t, 0.0).rgb
void main(){
  vec2 t = uPx * 1.15 / uRes; vec4 src = textureLod(tSrc, uv, 0.0); vec3 c = src.rgb; vec3 y = YCC * c; float n4 = dot(S(1., 0.) + S(-1., 0.) + S(0., 1.) + S(0., -1.), LUMA) * 0.25, d = y.x - n4;
  y.x += clamp(d * uSharp, -0.07, 0.09);
  vec3 lo = YCC * textureLod(tCodec, uv, 0.0).rgb; y.yz = mix(y.yz, lo.yz, uLens * (0.30 + 0.45 * uMotion * src.a));
  if (uMotion > 0.01 && src.a > 0.5) { vec2 cr = vec2(textureSize(tCodec, 0)), bl = floor(uv * cr / 4.0); float b = h13(vec3(bl, floor(uTime * 0.5))), k = uMotion * uLens * smoothstep(0.35, 0.95, b) * 0.5 * smoothstep(0.004, 0.02, abs(d)) * (1.0 - smoothstep(0.03, 0.16, abs(d))); vec3 q = YCC * texelFetch(tCodec, ivec2(uv * cr), 0).rgb; y.x += clamp(mix(lo.x, q.x, 0.45) - y.x, -0.07, 0.07) * k; }
  // grain is a little larger than a pixel, as after demosaic; shadows and high gain are the noisy end
  float gain = uBase * exp2(texelFetch(tEV, ivec2(0), 0).r), iso = clamp(0.55 + 0.35 * log2(max(gain, 0.25)), 0.35, 2.6); vec2 g = gl_FragCoord.xy / max(uPx * 1.25, 1.0), gi = floor(g), gf = fract(g);
  vec3 a = h33(vec3(gi, uTime)), b = h33(vec3(gi + vec2(1.0, 0.0), uTime)), e = h33(vec3(gi + vec2(0.0, 1.0), uTime)); vec3 n = a + (b - 0.5) * gf.x * 0.6 + (e - 0.5) * gf.y * 0.6 - 0.5; vec3 n2 = h33(vec3(floor(g / 3.0), uTime + 7.0)) - 0.5;
  float sh = 0.25 + 1.0 * pow(1.0 - clamp(y.x, 0.0, 1.0), 2.0); y.x += (n.x + n.y) * 0.052 * uNoise * iso * sh * smoothstep(-0.05, 0.12, y.x); y.yz += (n2.xy * 0.022 + n.yz * 0.010) * uNoise * iso * sh;
  c = RGB * y; c = c * (1.0 - 0.028 * uLens) + vec3(0.017, 0.020, 0.021) * uLens; o = vec4(c + (n.z) / 255.0, 1.0); }`;

export const NVG = /* glsl */`
uniform sampler2D tSrc, tBloom, tWide, tEV; uniform vec2 uRes; uniform float uBase, uTime, uFlash, uAspect, uPx, uGreen; out vec4 o; ${TONE}
float L(vec2 q){ return dot(textureLod(tSrc, q, 0.0).rgb, vec3(0.42, 0.44, 0.14)); }
void main(){
  vec2 p = (uv - 0.5) * 2.0 * vec2(uAspect, 1.0); float sep = max(uAspect - 1.2, 0.0);
  // two overlapping tubes
  float r1 = length(p - vec2(sep, 0.0)), r2 = length(p + vec2(sep, 0.0)), rad = 1.14, e = min(r1, r2); float edge = smoothstep(rad, rad - 0.06, e), fall = min(1.0, 0.45 + 0.55 * (smoothstep(rad, 0.5, r1) + smoothstep(rad, 0.5, r2)));
  float gain = uBase * exp2(texelFetch(tEV, ivec2(0), 0).r) * (1.0 + uFlash * 1.5); vec2 t = 1.1 * uPx * (1.0 + smoothstep(0.6, 1.05, e) * 2.0) / uRes;
  float l = (L(uv) * 2.0 + L(uv + vec2(t.x, 0.0)) + L(uv - vec2(t.x, 0.0)) + L(uv + vec2(0.0, t.y)) + L(uv - vec2(0.0, t.y))) / 6.0 * gain;
  float halo = dot(textureLod(tBloom, uv, 0.0).rgb, vec3(0.33)) * 0.16 + dot(textureLod(tWide, uv, 0.0).rgb, vec3(0.33)) * 0.16; l = l / (1.0 + 0.22 * l) + 1.6 * halo / (1.0 + 0.9 * halo);
  // photon scintillation: fewer photons, stronger relative noise, plus rare ion sparks
  vec2 g = gl_FragCoord.xy / max(uPx * 1.35, 1.0); vec3 n = h33(vec3(floor(g), uTime)), m = h33(vec3(floor(g * 0.5 + 0.5), uTime + 3.0)); float hi = clamp(log2(max(gain, 1.0)) * 0.16, 0.12, 1.0);
  l *= 1.0 + (n.x + n.y - 1.0 + (m.x - 0.5) * 0.8) * mix(0.35, 0.95, hi) / (1.0 + l * 2.2); l += 0.010 + 0.016 * hi * n.z; l += step(0.9993 - 0.0009 * hi, n.z) * (0.18 + 0.5 * m.y);
  float v = 1.0 - exp(-l * 1.45); v = pow(v, 0.86); v = v * 0.94 + 0.018;
  // faint fibre-optic honeycomb
  vec2 h = gl_FragCoord.xy / (uPx * 9.0); h.y *= 1.1547; h.x += 0.5 * mod(floor(h.y), 2.0); v *= 1.0 - 0.03 * smoothstep(0.38, 0.5, max(abs(fract(h.x) - 0.5), abs(fract(h.y) - 0.5)));
  v *= fall; vec3 w = mix(vec3(0.015, 0.045, 0.055), vec3(0.80, 1.0, 0.94), v), gr = mix(vec3(0.004, 0.035, 0.008), vec3(0.62, 1.0, 0.45), v); w *= pow(v, 0.35); gr *= pow(v, 0.35);
  vec3 c = mix(w, gr, uGreen) * edge; float ring = smoothstep(rad + 0.05, rad, e) * smoothstep(rad - 0.06, rad - 0.01, e); c += mix(vec3(0.05, 0.07, 0.07), vec3(0.03, 0.08, 0.03), uGreen) * ring * (0.4 + v * 0.6);
  o = vec4(c + (n.y - 0.5) / 255.0, 1.0); }`;

// Baked once. r dust and smears, g droplet rims, ba refraction offset inside droplets (0.5 = none)
export const DIRT = /* glsl */`
uniform float uAspect; out vec4 o;
vec3 h3(float n){ return fract(sin(vec3(n, n + 1.7, n + 4.1) * 12.9898) * vec3(43758.5453, 22578.1459, 19642.3490)); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
void main(){ vec2 p = (uv - 0.5) * vec2(uAspect, 1.0) * 2.0; float dust = 0.0, rim = 0.0; vec2 off = vec2(0.0); float warp = vn(p * 9.0) - 0.5;
  for (int i = 0; i < 46; i++) { vec3 h = h3(float(i) * 3.17 + 2.0), k = h3(float(i) * 7.31 + 40.0); vec2 c = (h.xy * 2.0 - 1.0) * vec2(uAspect, 1.0); float r = mix(0.006, 0.03, k.x * k.x * k.x), a = 0.12 + 0.4 * k.y; a *= smoothstep(0.12, 0.55, length(c)); float d = length((p - c) * vec2(1.0, 0.75 + 0.5 * k.z)) + warp * r * 0.5; dust += a * smoothstep(r * 1.25, 0.0, d); }
  for (int i = 0; i < 5; i++) { vec3 h = h3(float(i) * 5.37 + 11.0), k = h3(float(i) * 2.93 + 71.0); float an = h.x * 6.2831853; vec2 c = vec2(cos(an) * uAspect, sin(an)) * mix(0.72, 1.0, h.y); float r = mix(0.022, 0.06, k.x * k.x); vec2 d = p - c; d.y *= 0.88; float l = length(d) + warp * r * 0.35, m = smoothstep(r * 1.15, r * 0.35, l); off = mix(off, -d / r, m * 0.35); rim += smoothstep(r * 1.2, r * 0.8, l) * smoothstep(r * 0.2, r * 0.85, l) * 0.6 * (0.35 + 0.65 * smoothstep(-r, r, d.y)); }
  float sm = vn(p * vec2(1.2, 5.0) + vec2(p.y * 1.5, 0.0)) * vn(p * 2.1 + 9.0); dust += smoothstep(0.35, 0.75, sm) * 0.16 * smoothstep(0.2, 1.0, length(p));
  o = vec4(clamp(dust, 0.0, 1.0), clamp(rim, 0.0, 1.0), clamp(off * 0.5 + 0.5, 0.0, 1.0)); }`;
