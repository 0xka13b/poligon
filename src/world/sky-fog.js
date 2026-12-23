// Shared aerial perspective + cascaded sun shadows + firing-shed ambient occlusion, injected into three's shader chunks once.
// The uniforms are Float32Arrays on purpose: UniformsUtils.clone keeps them by reference, so ONE write per frame reaches every material.
import * as THREE from 'three';

export const FOG = new Float32Array(16);      // [0] rgb away from the sun, density at y=0 | [1] rgb toward the sun, height falloff 1/m | [2] sun dir, phase exponent | [3] near clear zone m, max opacity, -, -
export const CASCADE = new Float32Array(16);  // per cascade: uv scale relative to cascade 0, uv offset x, y, texel size m (0 = unused)
export const CASCADE_Z = new Float32Array(4);     // per cascade: depth offset to cascade 0 (far ones are redrawn only now and then, from another origin)
export const CASCADE_INFO = new Float32Array(4); // depth range m, penumbra radius m on the gun, penumbra radius m in the world, uv margin
export const ROOF = new Float32Array(8);      // cx, cz, half x, half z | height, how much sky it blocks 0..1, specular darkening, enabled

/** GLSL shared with the sky dome, so ridges fade into exactly the colour the sky has behind them. */
export const FOG_GLSL = /* glsl */`
uniform vec4 envFog[ 4 ];
vec3 envFogTint( vec3 dir ) {
  float m = max( dot( dir, envFog[ 2 ].xyz ), 0.0 );
  return mix( envFog[ 0 ].rgb, envFog[ 1 ].rgb, 0.22 * m * m + 0.78 * pow( m, envFog[ 2 ].w ) );
}
float envFogAmount( vec3 rel, float camY ) {
  float d = length( rel ), k = envFog[ 1 ].w, x = k * rel.y;
  float slab = abs( x ) < 1e-3 ? 1.0 - 0.5 * x : ( 1.0 - exp( - x ) ) / x;
  return envFog[ 3 ].y * ( 1.0 - exp( - envFog[ 0 ].w * exp( - k * max( camY, -20.0 ) ) * slab * max( d - envFog[ 3 ].x, 0.0 ) ) );
}`;

let done = false;
export function patchShaders() {
  if (done) return; done = true; const C = THREE.ShaderChunk;
  C.fog_pars_vertex = `#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogRel;\n#endif`;
  C.fog_vertex = `#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogRel = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;\n#endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogRel;
#ifdef FOG_EXP2
 uniform float fogDensity;
#else
 uniform float fogNear; uniform float fogFar;
#endif
${FOG_GLSL}
#endif`;
  // fog_fragment runs after tone mapping / colour space, so the fog colour goes through the same two steps when drawing straight to the canvas
  C.fog_fragment = `#ifdef USE_FOG
{ vec3 fogC = envFogTint( normalize( vFogRel ) );
#ifdef TONE_MAPPING
 fogC = toneMapping( fogC );
#endif
 fogC = linearToOutputTexel( vec4( fogC, 1.0 ) ).rgb;
 float fogFactor = envFogAmount( vFogRel, cameraPosition.y );
 gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor ); }
#endif`;

  // --- cascades: the atlas lives in ONE directional shadow map (one sampler). A negative shadow radius marks that light; every other light keeps the stock path.
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(/#endif\s*$/, `
#if NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
uniform vec4 envCascade[ 4 ]; uniform vec4 envCascadeInfo, envCascadeZ;
float envCascadeShadow( sampler2DShadow map, float intensity, vec3 c, float NoL ) {
  float slope = min( sqrt( max( 1.0 - NoL * NoL, 0.0 ) ) / max( NoL, 0.05 ), 5.0 ), jitter = interleavedGradientNoise( gl_FragCoord.xy );
  for ( int k = 0; k < 4; k ++ ) {
    vec4 K = envCascade[ k ]; if ( K.w <= 0.0 ) continue;
    vec2 uv = c.xy * K.x + K.yz; float edge = max( abs( uv.x - 0.5 ), abs( uv.y - 0.5 ) );
    // cascade 0 is the gun box: also bounded in depth. The others cross-fade by dithering their border.
    if ( k == 0 ? ( edge > 0.49 || abs( c.z - 0.5 ) * envCascadeInfo.x > 1.25 ) : edge > 0.5 - envCascadeInfo.w - 0.05 * jitter ) continue;
    float radius = max( k == 0 ? envCascadeInfo.y : envCascadeInfo.z, K.w * 1.3 );
    float texelUv = radius / ( K.w * float( textureSize( map, 0 ).x ) );
    vec2 base = ( vec2( float( k & 1 ), float( k >> 1 ) ) + uv ) * 0.5;
    float z = c.z + envCascadeZ[ k ] - ( K.w * 0.7 + ( radius + K.w ) * slope * 0.75 ) / envCascadeInfo.x, s = 0.0, phi = jitter * PI2;
    // four taps on the rim decide most pixels: only a real penumbra pays for the full disc
    for ( int j = 10; j < 14; j ++ ) s += texture( map, vec3( base + vogelDiskSample( j, 14, phi ) * texelUv, z ) );
    if ( s > 0.001 && s < 3.999 ) { for ( int j = 0; j < 10; j ++ ) s += texture( map, vec3( base + vogelDiskSample( j, 14, phi ) * texelUv, z ) ); s /= 14.0; } else s *= 0.25; if ( k == 3 || envCascade[ min( k + 1, 3 ) ].w <= 0.0 ) s = mix( s, 1.0, smoothstep( 0.36, 0.46, edge ) );
    return mix( 1.0, s, intensity );
  }
  return 1.0;
}
#endif
#endif
`);
  C.lights_fragment_begin = C.lights_fragment_begin.replace(/getShadow\( directionalShadowMap\[ i \][^?]*?vDirectionalShadowCoord\[ i \] \)/, (m) => `ENV_DIR_SHADOW( directionalShadowMap[ i ], vDirectionalShadowCoord[ i ], ( ${m} ) )`);
  C.lights_fragment_begin = `#if defined( SHADOWMAP_TYPE_PCF )
#define ENV_DIR_SHADOW( M, V, STOCK ) ( directionalLightShadow.shadowRadius < 0.0 ? envCascadeShadow( M, directionalLightShadow.shadowIntensity, V.xyz, dot( ENV_GEO_N, directLight.direction ) ) : STOCK )
#else
#define ENV_DIR_SHADOW( M, V, STOCK ) STOCK
#endif
#if defined( FLAT_SHADED ) || ! defined( USE_FOG )
#define ENV_GEO_N normal
#else
#define ENV_GEO_N ( normalize( vNormal ) * ( dot( vNormal, normal ) < 0.0 ? - 1.0 : 1.0 ) )
#endif
` + C.lights_fragment_begin
    // a light that is off, out of range, behind the surface or fully shadowed skips its BRDF: eleven lights exist all the time, one or two shine
    .replaceAll('( directLight.visible && receiveShadow )', '( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 )')
    .replaceAll('RE_Direct( directLight', 'if ( directLight.color.r + directLight.color.g + directLight.color.b > 0.0 ) RE_Direct( directLight');
  C.shadowmask_pars_fragment = C.shadowmask_pars_fragment.replace(/getShadow\( directionalShadowMap\[ i \][^?]*?vDirectionalShadowCoord\[ i \] \)/, (m) => `( directionalLight.shadowRadius < 0.0 ? envCascadeShadow( directionalShadowMap[ i ], directionalLight.shadowIntensity, vDirectionalShadowCoord[ i ].xyz, 0.7 ) : ${m} )`);

  // --- the shed roof hides most of the sky: analytic form factor of a rectangle for diffuse, ray vs rectangle for reflections. Only in fogged scenes (= the world).
  C.envmap_physical_pars_fragment += `
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM ) && defined( USE_FOG )
uniform vec4 envRoof[ 2 ];
float envCorner( float a, float b ) { float p = sqrt( 1.0 + a * a ), q = sqrt( 1.0 + b * b ); return ( a / p * atan( b / p ) + b / q * atan( a / q ) ) * 0.15915494; }
void envRoofOcclusion( vec3 P, vec3 N, vec3 R, float rough, inout vec3 irr, inout vec3 rad ) {
  float h = envRoof[ 1 ].x - P.y; if ( envRoof[ 1 ].w <= 0.0 || h < 0.05 || h > 12.0 ) return;
  vec2 q = P.xz + N.xz * h * 0.7 - envRoof[ 0 ].xy, a = ( envRoof[ 0 ].zw - q ) / h, b = ( envRoof[ 0 ].zw + q ) / h;
  float F = clamp( envCorner( a.x, a.y ) + envCorner( a.x, b.y ) + envCorner( b.x, a.y ) + envCorner( b.x, b.y ), 0.0, 1.0 );
  irr *= 1.0 - envRoof[ 1 ].y * F * ( 0.62 + 0.38 * N.y );
  float ry = max( R.y, 1e-3 ), soft = 0.15 + rough * 1.2; vec2 e = ( envRoof[ 0 ].zw - abs( P.xz + R.xz / ry * h - envRoof[ 0 ].xy ) ) * ry / h;
  rad *= 1.0 - envRoof[ 1 ].z * smoothstep( - soft, soft, min( e.x, e.y ) ) * smoothstep( - 0.35 * rough, 0.1 + 0.4 * rough, R.y );
}
#endif`;
  C.lights_fragment_maps += `
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM ) && defined( USE_FOG ) && defined( STANDARD ) && defined( RE_IndirectSpecular )
{ vec3 wp = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz + cameraPosition;
  envRoofOcclusion( wp, ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz, ( vec4( reflect( - geometryViewDir, geometryNormal ), 0.0 ) * viewMatrix ).xyz, material.roughness, iblIrradiance, radiance ); }
#endif`;

  const U = { envFog: { value: FOG }, envCascade: { value: CASCADE }, envCascadeInfo: { value: CASCADE_INFO }, envCascadeZ: { value: CASCADE_Z }, envRoof: { value: ROOF } };
  Object.assign(THREE.UniformsLib.fog, { envFog: U.envFog }); Object.assign(THREE.UniformsLib.lights, { envCascade: U.envCascade, envCascadeInfo: U.envCascadeInfo, envCascadeZ: U.envCascadeZ });
  for (const k in THREE.ShaderLib) Object.assign(THREE.ShaderLib[k].uniforms, U);
}
