// Shared uniforms, fog and the one physically based material family of the game.
//   normal map: RG = normal, B = glow mask (lamps, lenses, engines), so glow costs no extra texture
//   orm map: R = occlusion, G = roughness, B = metalness
// Every actor owns a clone of its material, so it can flash, heat up, char and fade on its own while sharing textures and program.
import * as THREE from '../../lib/three.module.min.js';

export const U = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4) },
  uFogCol: { value: new THREE.Color(0.6, 0.4, 0.5) }, uFogSun: { value: new THREE.Color(1, 0.8, 0.5) },
  uFog: { value: new THREE.Vector4(18, 90, 0.4, 1) },          // start, distance scale, sun glow, strength
  uFogH: { value: new THREE.Vector3(-2.1, 0, 6) },             // base height, extra density near it, fall-off
  uRim: { value: new THREE.Color(0.35, 0.45, 0.6) }, uMirror: { value: 0 }, uDist: { value: 0 },
};
export const share = (sh) => { for (const k in U) sh.uniforms[k] = U[k]; };

const FOG_FN = `
#ifndef SF_COMMON
#define SF_COMMON
uniform vec3 uSunDir, uFogCol, uFogSun, uFogH; uniform vec4 uFog; uniform float uMirror;
vec4 fogAt(vec3 rel){ float d = length(rel); vec3 v = rel / max(d, 1e-3); float wy = cameraPosition.y + rel.y; if (uMirror > 0.5) { wy = 2.0 * uFogH.x - wy; v.y = -v.y; }
  float x = max(d - uFog.x, 0.0) / uFog.y; float f = 1.0 - exp(-x * x * 1.6 - x * 0.35);
  float low = uFogH.y * clamp((uFogH.x + uFogH.z - wy) / uFogH.z, 0.0, 1.0) * (1.0 - exp(-d * 0.03)); f = 1.0 - (1.0 - f) * (1.0 - low);
  vec3 c = mix(uFogCol, uFogSun, uFog.z * pow(max(dot(v, uSunDir), 0.0), 5.0)); return vec4(c, clamp(f * uFog.w, 0.0, 1.0)); }
#endif
`;
export { FOG_FN };

let patched = false;
export function patchMaterials() {
  if (patched) return; patched = true; const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogV;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogV = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\n varying vec3 vFogV;\n' + FOG_FN + '\n#endif';
  // the mirrored pass draws the world upside down for the water: whatever is below the surface must not show in it
  C.fog_fragment = '#ifdef USE_FOG\n if (uMirror > 0.5 && cameraPosition.y + vFogV.y > uFogH.x + 0.02) discard;\n vec4 fg_ = fogAt(vFogV); gl_FragColor.rgb = mix(gl_FragColor.rgb, fg_.rgb, fg_.a);\n#endif';
  THREE.Material.prototype.onBeforeCompile = function (sh) { share(sh); };
  THREE.Material.prototype.customProgramCacheKey = function () { return this.onBeforeCompile === THREE.Material.prototype.onBeforeCompile ? 'sf' : this.onBeforeCompile.toString(); };
}

const NOISE = `
float sfH(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float sfN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sfH(i), sfH(i + vec3(1,0,0)), f.x), mix(sfH(i + vec3(0,1,0)), sfH(i + vec3(1,1,0)), f.x), f.y), mix(mix(sfH(i + vec3(0,0,1)), sfH(i + vec3(1,0,1)), f.x), mix(sfH(i + vec3(0,1,1)), sfH(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
export { NOISE };

const cache = new Map(); let seq = 0;
// opts: { tint, glow, glowC, rough, metal, rim, env }
export function pbr(src, opts = {}) {
  const key = (src ? src.uid || (src.uid = 'm' + ++seq) : 'none') + JSON.stringify(opts); let m = cache.get(key); if (m) return m;
  const o = { color: opts.tint === undefined ? 0xffffff : opts.tint, roughness: opts.rough === undefined ? 1 : opts.rough, metalness: opts.metal === undefined ? 0.7 : opts.metal, envMapIntensity: opts.env === undefined ? 1 : opts.env };
  if (src && src.map) o.map = src.map;
  if (src && src.orm) { o.roughnessMap = src.orm; o.metalnessMap = src.orm; o.aoMap = src.orm; } else { if (opts.metal === undefined) o.metalness = 0.1; if (opts.rough === undefined) o.roughness = 0.75; }
  if (src && src.normal) { o.normalMap = src.normal; o.normalScale = new THREE.Vector2(1, -1); }
  m = new THREE.MeshStandardMaterial(o); m.userData.opts = opts; m.userData.keep = true; dress(m, opts, !!(src && src.normal)); cache.set(key, m); return m;
}

export function dress(m, opts, hasN) {
  const own = { uGlow: { value: opts.glow === undefined ? 2.6 : opts.glow }, uGlowC: { value: new THREE.Color(opts.glowC === undefined ? 0xffffff : opts.glowC) }, uFlash: { value: 0 }, uFade: { value: 1 }, uChar: { value: 0 }, uTeam: { value: new THREE.Vector4(0, 0, 0, 0) } };
  m.userData.u = own;
  m.onBeforeCompile = (sh) => {
    share(sh); Object.assign(sh.uniforms, own); let f = sh.fragmentShader;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vObj = position;');
    f = f.replace('#include <common>', `#include <common>
uniform float uTime, uGlow, uFlash, uFade, uChar; uniform vec3 uGlowC, uRim; varying vec3 vObj; float glowMask = 0.0;${NOISE}`);
    // far things fade in through a fine dot pattern: no sorting, no popping
    f = f.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uFade < 0.999 && uFade < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) + 0.004) discard;`);
    if (hasN) f = f.replace('#include <normal_fragment_maps>', `{ vec3 nt = texture2D(normalMap, vNormalMapUv).xyz; glowMask = nt.z; vec2 nxy = (nt.xy * 2.0 - 1.0) * normalScale; normal = normalize(tbn * vec3(nxy, sqrt(max(1.0 - dot(nxy, nxy), 0.05)))); }`);
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * uGlowC * glowMask * uGlow;
      if (uChar > 0.0) { float n = sfN(vObj * 5.0) * 0.6 + sfN(vObj * 14.0) * 0.4, e = uChar * 1.2 - n; float k = smoothstep(-0.1, 0.12, e);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.014, 0.013), k * 0.85); totalEmissiveRadiance *= 1.0 - k * 0.6;
        totalEmissiveRadiance += vec3(3.4, 0.85, 0.1) * smoothstep(0.1, 0.0, abs(e)) * (0.7 + 0.3 * sin(uTime * 9.0 + n * 20.0)); }
      totalEmissiveRadiance += (diffuseColor.rgb * 1.6 + vec3(0.9, 0.95, 1.0)) * uFlash;`);
    f = f.replace('#include <opaque_fragment>', `{ vec3 V = normalize(vViewPosition); float fr = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 3.0);
        outgoingLight += uRim * fr * ${(opts.rim === undefined ? 0.5 : opts.rim).toFixed(3)} * (0.3 + diffuseColor.rgb) * smoothstep(-0.5, 0.7, (vec4(normal, 0.0) * viewMatrix).y + 0.2); }
      #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  const ck = 'pbr|' + (opts.rim === undefined ? 'r' : opts.rim) + '|' + hasN; m.customProgramCacheKey = () => ck; return m;
}
// a private copy: same textures and program, own flash / fade / burn values
export function solo(m) { const c = m.clone(); c.userData = { opts: m.userData.opts }; dress(c, m.userData.opts || {}, !!m.normalMap); return c; }

// surfaces with tiling textures: triplanar rock and ground, or uv-mapped hull plates
export function tiled(tc, tn, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ color: opts.tint === undefined ? 0xffffff : opts.tint, roughness: opts.rough === undefined ? 0.88 : opts.rough, metalness: opts.metal || 0, envMapIntensity: opts.env === undefined ? 0.7 : opts.env });
  const own = { tC: { value: tc }, tN: { value: tn }, tC2: { value: opts.c2 || tc }, tN2: { value: opts.n2 || tn }, uScale: { value: opts.scale || 0.25 }, uGlow: { value: opts.glow || 0 }, uFade: { value: 1 } }; m.userData.u = own;
  m.onBeforeCompile = (sh) => {
    share(sh); Object.assign(sh.uniforms, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp, vTn; uniform float uDist, uMirror; uniform vec3 uFogH;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 wp_ = vec4(position, 1.0); vec3 wn_ = normal;
      #ifdef USE_INSTANCING
        wp_ = instanceMatrix * wp_; wn_ = mat3(instanceMatrix) * wn_;
      #endif
        ${opts.world === false ? 'vTp = wp_.xyz; vTn = wn_;' : 'vTp = (modelMatrix * wp_).xyz; if (uMirror > 0.5) vTp.y = 2.0 * uFogH.x - vTp.y; vTp.z -= uDist; vTn = wn_;'} }`);
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tC, tN, tC2, tN2; uniform float uScale, uGlow, uTime, uFade; varying vec3 vTp, vTn;
vec3 tw_; vec3 triC(sampler2D t, float s){ return texture2D(t, vTp.zy * s).rgb * tw_.x + texture2D(t, vTp.xz * s).rgb * tw_.y + texture2D(t, vTp.xy * s).rgb * tw_.z; }`);
    f = f.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uFade < 0.999 && uFade < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) + 0.004) discard;`);
    f = f.replace('#include <map_fragment>', `vec3 gn_ = normalize(vTn); tw_ = pow(abs(gn_), vec3(5.0)); tw_ /= tw_.x + tw_.y + tw_.z; float up_ = smoothstep(0.62, 0.86, gn_.y);
      vec3 c1_ = triC(tC, uScale); c1_ = mix(c1_, triC(tC, uScale * 0.23), 0.35); vec3 c2_ = texture2D(tC2, vTp.xz * uScale * 1.3).rgb; c2_ = mix(c2_, texture2D(tC2, vTp.xz * uScale * 0.31).rgb, 0.35);
      diffuseColor.rgb *= mix(c1_, c2_, up_);`);
    f = f.replace('#include <normal_fragment_maps>', `{ vec2 a = texture2D(tN, vTp.zy * uScale).xy * 2.0 - 1.0, b = mix(texture2D(tN, vTp.xz * uScale).xy, texture2D(tN2, vTp.xz * uScale * 1.3).xy, up_) * 2.0 - 1.0, c = texture2D(tN, vTp.xy * uScale).xy * 2.0 - 1.0;
      vec3 wn = normalize(gn_ + vec3(0.0, a.y, a.x) * tw_.x + vec3(b.x, 0.0, b.y) * tw_.y + vec3(c.x, c.y, 0.0) * tw_.z); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); if (uMirror > 0.5) normal = normalize((viewMatrix * vec4(wn * vec3(1.0, -1.0, 1.0), 0.0)).xyz); }`);
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uGlow > 0.0) { vec3 q = diffuseColor.rgb; float hot = smoothstep(0.18, 0.5, q.r - q.b) * smoothstep(0.25, 0.7, q.r); totalEmissiveRadiance += q * hot * uGlow * (0.85 + 0.15 * sin(uTime * 1.7 + vTp.z * 0.7)); }`);
    sh.fragmentShader = f;
  };
  const ck = 'tiled|' + (opts.world === false); m.customProgramCacheKey = () => ck; return m;
}
export const setFade = (mats, v) => { for (const m of mats) m.userData.u.uFade.value = v; };
