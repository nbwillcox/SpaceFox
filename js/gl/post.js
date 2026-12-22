// HDR frame: scene -> half-float target -> ambient occlusion, sun shafts, bloom -> tone map, colour grade, vignette.
// Every stage can be switched off by the quality level; with everything off the scene is drawn straight to the screen.
import * as THREE from '../../lib/three.module.min.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
const pass = (frag, uniforms, defines) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, defines: defines || {}, depthTest: false, depthWrite: false, toneMapped: false, fog: false });

const DOWN = `varying vec2 vUv; uniform sampler2D tex; uniform vec2 px; uniform float first; uniform float knee;
vec3 s(vec2 o){ return texture2D(tex, vUv + o * px).rgb; }
vec3 tame(vec3 c){ c = min(c, 14.0); return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.12 * first); }
void main(){
  vec3 a = tame(s(vec2(-1.,-1.))) + tame(s(vec2(1.,-1.))) + tame(s(vec2(-1.,1.))) + tame(s(vec2(1.,1.)));
  vec3 b = tame(s(vec2(0.))) * 4.0 + (tame(s(vec2(-2.,0.))) + tame(s(vec2(2.,0.))) + tame(s(vec2(0.,-2.))) + tame(s(vec2(0.,2.)))) ;
  vec3 c = a * 0.125 + b * 0.0625;
  if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); float k = max(l - knee, 0.0); c *= min(k * k / (k + 0.35), l) / max(l, 1e-4); }
  gl_FragColor = vec4(max(c, 0.0), 1.0);
}`;
const UP = `varying vec2 vUv; uniform sampler2D tex; uniform sampler2D add; uniform vec2 px; uniform float w;
void main(){
  vec3 c = texture2D(tex, vUv).rgb * 4.0;
  c += (texture2D(tex, vUv + vec2(px.x, 0.)).rgb + texture2D(tex, vUv - vec2(px.x, 0.)).rgb + texture2D(tex, vUv + vec2(0., px.y)).rgb + texture2D(tex, vUv - vec2(0., px.y)).rgb) * 2.0;
  c += texture2D(tex, vUv + px).rgb + texture2D(tex, vUv - px).rgb + texture2D(tex, vUv + vec2(px.x, -px.y)).rgb + texture2D(tex, vUv + vec2(-px.x, px.y)).rgb;
  gl_FragColor = vec4(c / 16.0 * w + texture2D(add, vUv).rgb, 1.0);
}`;
// ambient occlusion from depth alone: normals are rebuilt from the depth buffer
const AO = `varying vec2 vUv; uniform sampler2D depth; uniform mat4 invProj; uniform mat4 proj; uniform vec2 px; uniform float radius;
vec3 vp(vec2 uv){ vec4 p = invProj * vec4(vec3(uv, texture2D(depth, uv).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float h(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  float d0 = texture2D(depth, vUv).x; if (d0 > 0.9999) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
  vec3 p = vp(vUv);
  vec3 r = vp(vUv + vec2(px.x, 0.)), l = vp(vUv - vec2(px.x, 0.)), u = vp(vUv + vec2(0., px.y)), b = vp(vUv - vec2(0., px.y));
  vec3 dx = abs(r.z - p.z) < abs(l.z - p.z) ? r - p : p - l, dy = abs(u.z - p.z) < abs(b.z - p.z) ? u - p : p - b;
  vec3 n = normalize(cross(dx, dy));
  float a0 = h(gl_FragCoord.xy) * 6.2831853, occ = 0.0, rs = radius * proj[1][1] * 0.5 / max(-p.z, 0.5);
  rs = min(rs, 0.12);
  for (int i = 0; i < 10; i++) {
    float f = (float(i) + 0.5) / 10.0, a = a0 + f * 15.08;
    vec2 o = vec2(cos(a), sin(a)) * rs * sqrt(f); o.x *= px.x / px.y;
    vec3 v = vp(vUv + o) - p; float d2 = dot(v, v);
    occ += max(dot(v, n) - 0.02 * -p.z * 0.06, 0.0) / (d2 + 0.02) * smoothstep(radius * radius * 1.6, 0.0, d2);
  }
  gl_FragColor = vec4(clamp(1.0 - occ * 0.24 * radius, 0.0, 1.0), min(-p.z / 200.0, 1.0), 0.0, 1.0);
}`;
const AOBLUR = `varying vec2 vUv; uniform sampler2D tex; uniform vec2 dir;
void main(){ vec2 c = texture2D(tex, vUv).rg; float s = c.r, w = 1.0;
  for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = texture2D(tex, vUv + dir * float(i)).rg; float k = exp(-abs(q.g - c.g) * 900.0 / (0.3 + c.g * 12.0)) * (1.0 - abs(float(i)) * 0.18); s += q.r * k; w += k; }
  gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`;
// light shafts: smear the bright sky away from the sun
const RAYS = `varying vec2 vUv; uniform sampler2D tex; uniform sampler2D depth; uniform vec2 sun; uniform float amt;
float h(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){ vec2 st = (sun - vUv) / 22.0 * 0.75, uv = vUv + st * h(gl_FragCoord.xy); vec3 c = vec3(0.0); float w = 1.0, tw = 0.0;
  for (int i = 0; i < 22; i++) { float sky = step(0.9999, texture2D(depth, uv).x); c += min(texture2D(tex, uv).rgb, 4.0) * sky * w; tw += w; w *= 0.945; uv += st; }
  float fall = smoothstep(1.15, 0.1, distance(vUv, sun));
  gl_FragColor = vec4(c / tw * fall * amt, 1.0); }`;
const FINAL = `varying vec2 vUv; uniform sampler2D tex; uniform sampler2D bloom; uniform sampler2D ao; uniform sampler2D rays;
uniform float exposure, bloomAmt, vig, sat, con, time, aoAmt, hurt, speed, flash; uniform vec3 flashCol; uniform vec2 focus; uniform vec4 shock[3]; uniform float aspect; uniform vec3 lift, gain, rayCol; uniform vec2 px;
// Khronos PBR Neutral: keeps the painted colours saturated and only rolls off the highlights, with a soft shoulder of our own
vec3 tone(vec3 c){ float x = min(c.r, min(c.g, c.b)), off = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= off; float p = max(c.r, max(c.g, c.b)); if (p < 0.62) return c; float d = 1.0 - 0.62, np = 1.0 - d * d / (p + d - 0.62); c *= np / p; return mix(c, vec3(np), 1.0 - 1.0 / (0.12 * (p - np) + 1.0)); }
vec3 get(vec2 uv){
#ifdef USE_FXAA
  vec3 m = texture2D(tex, uv).rgb, a = texture2D(tex, uv + vec2(-px.x, -px.y)).rgb, b = texture2D(tex, uv + vec2(px.x, -px.y)).rgb, c = texture2D(tex, uv + vec2(-px.x, px.y)).rgb, d = texture2D(tex, uv + px).rgb;
  const vec3 L = vec3(0.299, 0.587, 0.114); float lm = dot(m, L), la = dot(a, L), lb = dot(b, L), lc = dot(c, L), ld = dot(d, L);
  float mn = min(lm, min(min(la, lb), min(lc, ld))), mx = max(lm, max(max(la, lb), max(lc, ld)));
  if (mx - mn < max(0.04, mx * 0.12)) return m;
  vec2 g = vec2(-((la + lb) - (lc + ld)), (la + lc) - (lb + ld)); float r = max((la + lb + lc + ld) * 0.03, 0.008), i = 1.0 / (min(abs(g.x), abs(g.y)) + r);
  g = clamp(g * i, -6.0, 6.0) * px;
  vec3 p = 0.5 * (texture2D(tex, uv - g * 0.1667).rgb + texture2D(tex, uv + g * 0.1667).rgb), q = p * 0.5 + 0.25 * (texture2D(tex, uv - g * 0.5).rgb + texture2D(tex, uv + g * 0.5).rgb);
  float lq = dot(q, L); return (lq < mn || lq > mx) ? p : q;
#else
  return texture2D(tex, uv).rgb;
#endif
}
void main(){
  vec2 c = vUv - 0.5; float r2 = dot(c, c); vec2 suv = vUv;
  // shock waves bend the picture: xy centre, z radius, w strength
  for (int i = 0; i < 3; i++) { if (shock[i].w <= 0.0) continue; vec2 d = vUv - shock[i].xy; d.x *= aspect; float l = length(d), k = exp(-pow((l - shock[i].z) * 16.0, 2.0)) * shock[i].w; suv -= d / max(l, 1e-3) * k * 0.035 * vec2(1.0 / aspect, 1.0); }
  vec3 col = min(get(suv), 30.0);
  // boost: the picture streams outward from the point the ship is heading for
  if (speed > 0.01) { vec2 q = suv - focus; float fr = smoothstep(0.12, 0.75, length(q * vec2(aspect, 1.0))) * speed; vec3 s = col; float w = 1.0, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); for (int i = 1; i < 7; i++) { float t = (float(i) - j) / 6.0; s += min(texture2D(tex, suv - q * t * 0.085 * fr).rgb, 12.0); w += 1.0; } col = mix(col, s / w, clamp(fr * 1.6, 0.0, 1.0)); }
  if (hurt > 0.01) { vec2 o = c * r2 * 0.05 * hurt; col.r = mix(col.r, texture2D(tex, suv + o).r, 0.8); col.b = mix(col.b, texture2D(tex, suv - o).b, 0.8); }
#ifdef USE_AO
  float a = texture2D(ao, vUv).r; float lum = dot(col, vec3(0.3, 0.6, 0.1)); col *= mix(vec3(1.0), vec3(a, a, mix(a, 1.0, 0.12)), aoAmt * smoothstep(3.0, 0.4, lum));
#endif
#ifdef USE_RAYS
  col += texture2D(rays, vUv).rgb * rayCol;
#endif
#ifdef USE_BLOOM
  col += texture2D(bloom, vUv).rgb * bloomAmt;
#endif
  col *= exposure;
  col = pow(max(tone(max(col, 0.0)), 0.0), vec3(1.0 / 2.2));
  // look: lift / gain per world, then contrast around middle grey and saturation
  col = col * gain + lift * (1.0 - col);
  col = (col - 0.46) * con + 0.46;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(vec3(l), col, sat);
  col *= 1.0 - vig * smoothstep(0.12, 0.62, r2);
  col = mix(col, vec3(0.8, 0.08, 0.04), hurt * smoothstep(0.03, 0.5, r2)); col = mix(col, flashCol, flash);
  col += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export class Post {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(tri, null); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad);
    this.o = { msaa: 4, bloom: true, ao: true, rays: true, fxaa: false };
    const N = null, v2 = () => new THREE.Vector2();
    this.mDown = pass(DOWN, { tex: { value: N }, px: { value: v2() }, first: { value: 0 }, knee: { value: 0.9 } });
    this.mUp = pass(UP, { tex: { value: N }, add: { value: N }, px: { value: v2() }, w: { value: 0.8 } });
    this.mAO = pass(AO, { depth: { value: N }, invProj: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, px: { value: v2() }, radius: { value: 0.75 } });
    this.mBlur = pass(AOBLUR, { tex: { value: N }, dir: { value: v2() } });
    this.mRays = pass(RAYS, { tex: { value: N }, depth: { value: N }, sun: { value: v2() }, amt: { value: 0 } });
    this.mFinal = pass(FINAL, { tex: { value: N }, bloom: { value: N }, ao: { value: N }, rays: { value: N }, exposure: { value: 1 }, bloomAmt: { value: 0.55 }, vig: { value: 0.35 }, sat: { value: 1.1 }, con: { value: 1.08 }, time: { value: 0 }, aoAmt: { value: 0.9 }, hurt: { value: 0 }, speed: { value: 0 }, flash: { value: 0 }, flashCol: { value: new THREE.Vector3(1, 1, 1) }, focus: { value: new THREE.Vector2(0.5, 0.6) }, shock: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, aspect: { value: 1.78 },
      lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) }, rayCol: { value: new THREE.Vector3(1, 0.9, 0.7) }, px: { value: v2() } });
    this.sunDir = new THREE.Vector3(0.5, 0.7, 0.4); this._v = new THREE.Vector3(); this.w = this.h = 0;
  }

  set(o) { Object.assign(this.o, o); this.w = 0; const d = this.mFinal.defines; for (const [k, n] of [['bloom', 'USE_BLOOM'], ['ao', 'USE_AO'], ['rays', 'USE_RAYS'], ['fxaa', 'USE_FXAA']]) { if (this.o[k]) d[n] = 1; else delete d[n]; } this.mFinal.needsUpdate = true; }

  // look: { exposure, bloom, vig, sat, con, lift:[r,g,b], gain:[r,g,b], ray:[r,g,b], rays }
  look(l = {}) {
    const u = this.mFinal.uniforms;
    u.exposure.value = l.exposure === undefined ? 1 : l.exposure; u.bloomAmt.value = l.bloom === undefined ? 0.55 : l.bloom; u.vig.value = l.vig === undefined ? 0.35 : l.vig;
    u.sat.value = l.sat === undefined ? 1.12 : l.sat; u.con.value = l.con === undefined ? 1.08 : l.con;
    u.lift.value.fromArray(l.lift || [0, 0, 0]); u.gain.value.fromArray(l.gain || [1, 1, 1]); u.rayCol.value.fromArray(l.ray || [1, 0.9, 0.7]); this.rayAmt = l.rays === undefined ? 0.5 : l.rays;
    this.mDown.uniforms.knee.value = l.knee === undefined ? 0.9 : l.knee;
  }

  _size(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this._free();
    const H = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    const rt = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), Object.assign({}, H, o));
    this.main = rt(w, h, { depthBuffer: true, samples: this.o.msaa || 0 });
    if (this.o.ao || this.o.rays) { this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); }
    if (this.o.bloom) { this.dn = []; this.up = []; let a = w / 2, b = h / 2; for (let i = 0; i < 6 && b > 6; i++) { this.dn.push(rt(a, b)); if (i) this.up.push(rt(this.dn[i - 1].width, this.dn[i - 1].height)); a /= 2; b /= 2; } }
    if (this.o.ao) { this.ao1 = rt(w / 2, h / 2); this.ao2 = rt(w / 2, h / 2); }
    if (this.o.rays) this.ray = rt(w / 4, h / 4);
  }
  _free() { for (const t of [this.main, this.ao1, this.ao2, this.ray, ...(this.dn || []), ...(this.up || [])]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } this.main = this.ao1 = this.ao2 = this.ray = null; this.dn = this.up = null; }

  _draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.sc, this.cam); }

  render(scene, camera, time = 0) {
    const r = this.r, cv = r.domElement; this._size(cv.width, cv.height);
    const auto = r.autoClear; r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    r.shadowMap.autoUpdate = false; r.autoClear = false;
    const src = this.main.texture, u = this.mFinal.uniforms;
    if (this.o.ao) {
      const a = this.mAO.uniforms; a.depth.value = this.main.depthTexture; a.proj.value.copy(camera.projectionMatrix); a.invProj.value.copy(camera.projectionMatrixInverse); a.px.value.set(1 / this.ao1.width, 1 / this.ao1.height);
      this._draw(this.mAO, this.ao1);
      const b = this.mBlur.uniforms; b.tex.value = this.ao1.texture; b.dir.value.set(1 / this.ao1.width, 0); this._draw(this.mBlur, this.ao2);
      b.tex.value = this.ao2.texture; b.dir.value.set(0, 1 / this.ao1.height); this._draw(this.mBlur, this.ao1);
      u.ao.value = this.ao1.texture;
    }
    if (this.o.rays) {
      const v = this._v.copy(this.sunDir).multiplyScalar(1000).add(camera.position), front = this._v.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) > 0; v.project(camera);
      const q = this.mRays.uniforms, off = Math.max(Math.abs(v.x), Math.abs(v.y)), k = front ? Math.max(0, 1 - Math.max(0, off - 0.7) / 0.9) : 0;
      q.amt.value = k * this.rayAmt; q.sun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); q.tex.value = src; q.depth.value = this.main.depthTexture;
      this._draw(this.mRays, this.ray); u.rays.value = this.ray.texture;
    }
    if (this.o.bloom) {
      const d = this.mDown.uniforms; let t = src, tw = this.w, th = this.h;
      this.dn.forEach((g, i) => { d.tex.value = t; d.px.value.set(1 / tw, 1 / th); d.first.value = i ? 0 : 1; this._draw(this.mDown, g); t = g.texture; tw = g.width; th = g.height; });
      const p = this.mUp.uniforms;
      for (let i = this.dn.length - 1; i > 0; i--) { const g = this.up[i - 1]; p.tex.value = t; p.add.value = this.dn[i - 1].texture; p.px.value.set(1 / this.dn[i].width, 1 / this.dn[i].height); this._draw(this.mUp, g); t = g.texture; }
      u.bloom.value = t;
    }
    u.aspect.value = this.w / this.h; u.tex.value = src; u.time.value = time % 10; u.px.value.set(1 / this.w, 1 / this.h);
    this._draw(this.mFinal, null);
    r.shadowMap.autoUpdate = true; r.autoClear = auto;
  }
}
