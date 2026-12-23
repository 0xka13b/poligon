// Fullscreen-pass plumbing shared by the post chain.
import * as THREE from 'three';
const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.Camera(), VS = 'in vec3 position; out vec2 uv; void main(){ uv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const mesh = new THREE.Mesh(geo); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
/** One fullscreen shader. `u` is a flat uniform-value map: pass.u.name.value */
export class Pass {
  constructor(name, frag, uniforms = {}, defines = {}) {
    this.u = {}; for (const k in uniforms) this.u[k] = uniforms[k]?.isUniformRef ? uniforms[k].ref : { value: uniforms[k] };
    this.material = new THREE.RawShaderMaterial({ name, glslVersion: THREE.GLSL3, uniforms: this.u, defines, vertexShader: VS, fragmentShader: `precision highp float; precision highp int; precision highp sampler2D;\nin vec2 uv;\n${frag}`, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
  }
  define(d) { let ch = false; for (const k in d) if (this.material.defines[k] !== d[k]) { this.material.defines[k] = d[k]; ch = true; } if (ch) this.material.needsUpdate = true; }
  render(r, target) { mesh.material = this.material; r.setRenderTarget(target); r.render(mesh, cam); }
}
/** share one {value} between several passes */
export const ref = (o) => ({ isUniformRef: true, ref: o });
export function target(type, format, filter = THREE.LinearFilter, extra = {}) {
  const t = new THREE.WebGLRenderTarget(1, 1, { type, format, minFilter: filter, magFilter: filter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, ...extra }); t.texture.colorSpace = THREE.NoColorSpace; return t;
}
