// Everything that burns, glows, streaks or flies apart. All positions are game units (x right, y up, z ahead); 100 units = 1 m.
// Sprites and beams are rebuilt into two instanced draws per frame; debris is instanced meshes; a few point lights follow the biggest flashes.
import * as THREE from '../../lib/three.module.min.js';
import { Q } from './quality.js';
import { noiseTex } from './noise.js';
import { U, share } from './mat.js';

const MAXP = 1500, MAXS = 2200, MAXB = 420, K = 0.01, rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const GLOW = 0, FIRE = 1, SMOKE = 2, SPARK = 3, RING = 4, STAR = 5, PLASMA = 6, EMBER = 8, SPLASH = 9;

const VS = `attribute vec4 iP, iC, iQ; attribute vec3 iV; varying vec2 q; varying vec4 vC, vQ; varying vec3 vL; varying vec2 vF; uniform vec3 uSunDir;
void main(){ float wy = 0.0; q = position.xy * 2.0; vC = iC; vQ = iQ; vec4 mv = viewMatrix * vec4(iP.xyz, 1.0);
  if (iQ.w > 0.0) { vec3 ax = (viewMatrix * vec4(iV, 0.0)).xyz; float l = length(ax); ax /= max(l, 1e-4); vec3 pp = normalize(cross(ax, normalize(mv.xyz)) + vec3(1e-5)); mv.xyz += ax * q.x * (iP.w + min(l * iQ.w, 6.0)) + pp * q.y * iP.w; }
  else { float c = cos(iQ.y), s = sin(iQ.y); vec2 o = mat2(c, s, -s, c) * q * iP.w; mv.xy += o; wy = o.y; }
  vL = (viewMatrix * vec4(uSunDir, 0.0)).xyz; vF = vec2(iP.y + wy, iP.w); gl_Position = projectionMatrix * mv; }`;
const FS = `uniform sampler2D tN; uniform float uTime; uniform vec3 uFogCol, uSmoke; varying vec2 q; varying vec4 vC, vQ; varying vec3 vL; varying vec2 vF; uniform float uFloor;
vec3 heat(float t){ return vec3(1.0, 0.97, 0.86) * smoothstep(0.72, 1.0, t) * 5.0 + vec3(1.0, 0.62, 0.16) * smoothstep(0.42, 0.8, t) * 2.8 + vec3(0.95, 0.2, 0.035) * smoothstep(0.14, 0.52, t) * 1.5; }
void main(){ float k = floor(vQ.x + 0.5), age = vQ.z, r2 = dot(q, q), r = sqrt(r2); vec3 c = vec3(0.0); float a = 0.0; if (r > 1.0 && k != 5.0) discard;
  if (k == 0.0) { float g = exp(-r2 * 5.0) + exp(-r2 * 30.0) * 0.8; g *= smoothstep(1.0, 0.7, r); c = vC.rgb * g * vC.a; }
  else if (k == 1.0) { float s = vQ.y * 0.7; vec2 uv = q * 0.23 + s; float n = texture2D(tN, uv + vec2(0.0, -age * 0.22)).r * 0.62 + texture2D(tN, uv * 2.6 + vec2(age * 0.2, s)).g * 0.38;
    float body = 1.0 - r * 0.92 + (n - 0.5) * 1.05, d = smoothstep(0.06 + age * age * 0.62, 0.34 + age * 0.6, body); float t = clamp(body * 1.15 + 0.38 - age * 1.35 + (n - 0.5) * 0.6, 0.0, 1.0);
    vec3 N = normalize(vec3(q + (n - 0.5) * 0.8, 0.7)); float l = 0.42 + 0.58 * clamp(dot(N, vL) * 0.5 + 0.5, 0.0, 1.0); vec3 sm = uSmoke * l * (0.5 + n * 0.7);
    float burn = 1.0 - smoothstep(0.0, 0.62, age); a = d * mix(0.5, 0.86, smoothstep(0.0, 0.4, age)) * (1.0 - smoothstep(0.55, 1.0, age)) * vC.a; c = (heat(t) * vC.rgb * 1.15 * (0.25 + burn)) * d * vC.a * (1.0 - smoothstep(0.7, 1.0, age)) + sm * a * (1.0 - burn * 0.6); }
  else if (k == 2.0) { float s = vQ.y * 0.7; float n = texture2D(tN, q * 0.21 + s + age * 0.05).r * 0.6 + texture2D(tN, q * 0.6 - s + age * 0.09).g * 0.4; float d = smoothstep(0.12 + age * 0.35, 0.72, 1.0 - r + (n - 0.5) * 0.95);
    vec3 N = normalize(vec3(q + (n - 0.5) * 0.9, 0.6)); float l = 0.4 + 0.75 * clamp(dot(N, vL) * 0.5 + 0.5, 0.0, 1.0); a = d * vC.a * smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.35, 1.0, age)); c = vC.rgb * l * a; }
  else if (k == 3.0) { float g = pow(max(1.0 - abs(q.y), 0.0), 2.5) * pow(max(1.0 - abs(q.x), 0.0), 0.7); c = (vC.rgb * 2.4 + vec3(g * g * 1.6)) * g * (1.0 - age * age) * vC.a; }
  else if (k == 4.0) { float w = mix(0.2, 0.05, age), n = texture2D(tN, vec2(atan(q.y, q.x) * 0.32, vQ.y)).r; float g = smoothstep(w, 0.0, abs(r - 0.86 + (n - 0.5) * 0.05)); c = vC.rgb * g * (1.0 - age) * vC.a * 1.8; }
  else if (k == 5.0) { vec2 p = abs(q); float g = exp(-p.y * 26.0) * pow(max(1.0 - p.x, 0.0), 2.0) + exp(-p.x * 26.0) * pow(max(1.0 - p.y, 0.0), 2.0) * 0.6 + exp(-r2 * 22.0); c = vC.rgb * g * vC.a * 1.6; }
  else if (k == 6.0) { float an = atan(q.y, q.x), n = texture2D(tN, vec2(an * 0.32 + uTime * 0.5, r * 0.5 - uTime * 1.6 + vQ.y)).r, m = texture2D(tN, vec2(an * 0.32 - uTime * 0.8, vQ.y)).g;
    float core = smoothstep(0.3, 0.14, r), shell = smoothstep(0.16, 0.0, abs(r - 0.44 - (n - 0.5) * 0.16)), arc = smoothstep(0.1, 0.0, abs(r - 0.68 - (m - 0.5) * 0.34)) * smoothstep(0.45, 0.8, n); float halo = exp(-r2 * 4.2) * smoothstep(1.0, 0.75, r);
    c = (vec3(1.0, 0.9, 0.96) * core * 2.4 + vC.rgb * (shell * 2.3 + arc * 1.9 + halo * 0.5)) * vC.a; a = smoothstep(0.62, 0.3, r) * 0.75 * vC.a; }
  else if (k == 8.0) { float g = smoothstep(1.0, 0.0, r); c = vC.rgb * g * 3.0 * (0.6 + 0.4 * sin(uTime * 22.0 + vQ.y * 40.0)) * (1.0 - age) * vC.a; }
  else { float n = texture2D(tN, q * 0.3 + vQ.y).r; a = smoothstep(0.1 + age * 0.5, 0.6, 1.0 - r + (n - 0.5) * 0.9) * (1.0 - age) * vC.a; c = vC.rgb * a; }
  gl_FragColor = vec4(c, a) * smoothstep(uFloor, uFloor + 0.1 + vF.y * 0.5, vF.x); }`;

const BVS = `attribute vec3 iA, iB; attribute vec4 iC; attribute vec2 iW; varying vec2 q; varying vec4 vC; varying float vK, vLen;
void main(){ q = vec2(position.x + 0.5, position.y * 2.0); vC = iC; vK = iW.y; vec4 a = viewMatrix * vec4(iA, 1.0), b = viewMatrix * vec4(iB, 1.0); a.z = min(a.z, -0.35); b.z = min(b.z, -0.35); vec4 p = mix(a, b, q.x); vec3 ax = b.xyz - a.xyz; vLen = length(ax);
  vec3 n = cross(ax, p.xyz); float l = length(n); n = l > 1e-4 ? n / l : vec3(1.0, 0.0, 0.0); float wm = 0.003 * length(p.xyz), w = max(iW.x, wm); vC.a *= min(1.0, iW.x / wm + 0.06); p.xyz += n * q.y * w; gl_Position = projectionMatrix * p; }`;
const BFS = `uniform float uTime; varying vec2 q; varying vec4 vC; varying float vK, vLen;
void main(){ float y = clamp(abs(q.y), 0.0, 1.0), x = clamp(q.x, 0.0, 1.0), g; vec3 c;
  if (vK < 0.5) { float e = smoothstep(0.0, 0.25, x) * smoothstep(1.0, 0.9, x); g = exp(-y * y * 5.0) * smoothstep(1.0, 0.7, y); float core = smoothstep(0.34, 0.12, y); c = (vC.rgb * g * 2.1 + vec3(1.0, 0.98, 0.95) * core * 3.2) * e; }
  else if (vK < 1.5) { g = pow(1.0 - y, 2.0) * x * x; c = vC.rgb * g * 1.7 + vec3(smoothstep(0.3, 0.0, y) * pow(x, 5.0)); }
  else if (vK < 2.5) { float d = smoothstep(0.42, 0.5, abs(fract(x * vLen * 1.4 - uTime * 3.0) - 0.5)); c = vC.rgb * (1.0 - y) * d * 1.5; }
  else if (vK < 3.5) { c = vC.rgb * pow(1.0 - y, 1.5) * smoothstep(0.0, 0.6, x) * smoothstep(1.0, 0.8, x); }
  else if (vK > 4.5) { c = vC.rgb * pow(1.0 - y, 1.3); }
  else { float w = sin(x * vLen * 5.0 - uTime * 40.0) * 0.35 + sin(x * vLen * 11.0 + uTime * 57.0) * 0.2; float d = abs(q.y - w * 0.8); c = vC.rgb * (exp(-d * 6.0) * 2.0 + exp(-y * 3.0) * 0.5) + vec3(exp(-d * 22.0) * 1.8); }
  gl_FragColor = vec4(c * vC.a, 0.0); }`;

const inst = (attrs, n) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const k in attrs) { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * attrs[k]), attrs[k]); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); } g.instanceCount = 0; return g; };
const premult = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

const colCache = new Map(), tmpC = new THREE.Color();
export function rgb(c) {                                         // 'rgba(255,170,70,1)', '#fa0' or [r, g, b] -> linear [r, g, b]
  if (Array.isArray(c)) return c; let v = colCache.get(c); if (v) return v;
  const m = /rgba?\((\d+)\D+(\d+)\D+(\d+)/.exec(c); if (m) tmpC.setRGB(m[1] / 255, m[2] / 255, m[3] / 255, THREE.SRGBColorSpace); else tmpC.set(c);
  v = [tmpC.r, tmpC.g, tmpC.b]; colCache.set(c, v); return v;
}

export class FX3D {
  constructor(scene) {
    this.p = []; this.free = []; this.spr = []; this.nb = 0; this.lightsQ = []; this.shocks = []; this.t = 0; this.scene = scene; this.smoke = [0.16, 0.14, 0.14];
    this.g = inst({ iP: 4, iC: 4, iQ: 4, iV: 3 }, MAXS); this.uSmoke = { value: new THREE.Color(0.2, 0.17, 0.17) }; this.uFloor = { value: -999 };
    const m = new THREE.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: FS, uniforms: { tN: { value: noiseTex() }, uTime: U.uTime, uSunDir: U.uSunDir, uFogCol: U.uFogCol, uSmoke: this.uSmoke, uFloor: this.uFloor } }, premult));
    m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'fxs'; this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; scene.add(this.mesh);
    this.b = inst({ iA: 3, iB: 3, iC: 4, iW: 2 }, MAXB); const bm = new THREE.ShaderMaterial(Object.assign({ vertexShader: BVS, fragmentShader: BFS, uniforms: { uTime: U.uTime }, side: THREE.DoubleSide }, premult)); bm.onBeforeCompile = () => {}; bm.customProgramCacheKey = () => 'fxb';
    this.beams = new THREE.Mesh(this.b, bm); this.beams.frustumCulled = false; this.beams.renderOrder = 19; scene.add(this.beams);
    this.debris = ['metal', 'rock', 'crystal'].map((k) => new Debris(scene, k)); this.lights = [];
  }
  setLights(n) { while (this.lights.length > n) { const l = this.lights.pop(); this.scene.remove(l); } while (this.lights.length < n) { const l = new THREE.PointLight(0xffffff, 0, 20, 1.8); this.scene.add(l); this.lights.push(l); } }
  reset() { this.p.length = 0; this.lightsQ.length = 0; this.shocks.length = 0; for (const d of this.debris) d.reset(); }

  // a lasting particle. k kind, s0..s1 size (units), life (s), vx.. (units/s), rail: slides with the world
  add(o) {
    if (this.p.length >= MAXP * Q.parts) return null;
    const p = { k: o.k || 0, x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, t: -(o.delay || 0), life: o.life || 0.5, s0: o.s0, s1: o.s1 === undefined ? o.s0 : o.s1, rot: o.rot === undefined ? rnd(6.28) : o.rot, vr: o.vr || 0, c: o.c || [1, 1, 1], a: o.a === undefined ? 1 : o.a, drag: o.drag || 0, g: o.g || 0, st: o.st || 0, rail: o.rail === undefined ? 1 : o.rail };
    this.p.push(p); return p;
  }
  // a sprite for this frame only
  sprite(k, x, y, z, s, c, a = 1, rot = 0, age = 0) { if (this.spr.length < 600) this.spr.push({ k, x, y, z, s, c, a, rot, age }); }
  beam(ax, ay, az, bx, by, bz, w, c, a = 1, kind = 0) {
    if (this.nb >= MAXB) return; const i = this.nb++, A = this.b.attributes; A.iA.setXYZ(i, ax * K, ay * K, -az * K); A.iB.setXYZ(i, bx * K, by * K, -bz * K); A.iC.setXYZW(i, c[0], c[1], c[2], a); A.iW.setXY(i, w * K, kind);
  }
  light(x, y, z, c, power, life, dist = 14) { this.lightsQ.push({ x, y, z, c, p: power, t: 0, life, d: dist }); if (this.lightsQ.length > 24) this.lightsQ.shift(); }
  shock(x, y, z, size, power, life = 0.55) { if (this.shocks.length > 2) this.shocks.shift(); this.shocks.push({ x, y, z, s: size, p: power, t: 0, life }); }

  burst(x, y, z, n, speed, col) {
    const c = rgb(col); n = Math.ceil(n * 1.6 * Q.parts);
    for (let i = 0; i < n; i++) { const a = rnd(6.283), b = Math.asin(rnd(-1, 1)), v = speed * rnd(0.35, 1.6); this.add({ k: SPARK, x, y, z, vx: Math.cos(a) * Math.cos(b) * v, vy: Math.sin(b) * v, vz: Math.sin(a) * Math.cos(b) * v, life: rnd(0.18, 0.55), s0: rnd(1.6, 3.6), s1: 0.6, c, st: 0.045, drag: 2.2, g: -160 }); }
    this.add({ k: GLOW, x, y, z, life: 0.16, s0: 26 + n * 2, s1: 50 + n * 3, c, a: 0.8 });
  }
  explosion(x, y, z, size, kind = 'metal') {
    const n = Math.max(0.4, Q.parts), S = size, hot = kind === 'crystal' ? [0.5, 0.8, 1.9] : [1, 1, 1], tint = kind === 'crystal' ? [0.35, 0.6, 1] : kind === 'magenta' ? [1, 0.25, 0.8] : [1, 0.55, 0.2];
    this.add({ k: GLOW, x, y, z, life: 0.32, s0: 190 * S, s1: 330 * S, c: tint, a: 1.5 }); this.add({ k: STAR, x, y, z, life: 0.2, s0: 250 * S, s1: 90 * S, c: [1, 0.9, 0.7], a: 1.4, rot: rnd(-0.2, 0.2) });
    this.add({ k: RING, x, y, z, life: 0.42, s0: 40 * S, s1: 260 * S, c: tint, a: 1.2 });
    for (let i = 0, m = Math.round((7 + 5 * S) * n); i < m; i++) { const a = rnd(6.283), r = rnd(20, 62) * S, v = rnd(60, 230) * S; this.add({ k: FIRE, x: x + Math.cos(a) * r * 0.6, y: y + Math.sin(a) * r * 0.6, z: z + rnd(-40, 40) * S, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 50, vz: rnd(-120, 200), life: rnd(0.45, 1.0) * (0.75 + S * 0.25), s0: rnd(34, 62) * S, s1: rnd(80, 130) * S, vr: rnd(-1.2, 1.2), c: hot, drag: 3.4, delay: i > m * 0.6 ? rnd(0.12) : 0 }); }
    for (let i = 0, m = Math.round((3 + 3 * S) * n); i < m; i++) this.add({ k: SMOKE, x: x + rnd(-45, 45) * S, y: y + rnd(-30, 45) * S, z: z + rnd(-30, 60), vx: rnd(-60, 60), vy: rnd(30, 110), vz: rnd(0, 160), life: rnd(1.0, 2.0), s0: rnd(40, 70) * S, s1: rnd(130, 210) * S, vr: rnd(-0.6, 0.6), c: this.smoke, a: 0.42, drag: 1.2, delay: rnd(0.05, 0.22) });
    for (let i = 0, m = Math.round((16 + 14 * S) * n); i < m; i++) { const a = rnd(6.283), b = Math.asin(rnd(-1, 1)), v = rnd(260, 900) * (0.6 + S * 0.4); this.add({ k: SPARK, x, y, z, vx: Math.cos(a) * Math.cos(b) * v, vy: Math.sin(b) * v, vz: Math.sin(a) * Math.cos(b) * v, life: rnd(0.3, 0.85), s0: rnd(1.8, 4) * Math.sqrt(S), s1: 0.5, c: tint, st: 0.04, drag: 1.9, g: -260 }); }
    for (let i = 0, m = Math.round(8 * S * n); i < m; i++) this.add({ k: EMBER, x: x + rnd(-60, 60) * S, y: y + rnd(-60, 60) * S, z, vx: rnd(-120, 120), vy: rnd(-20, 160), vz: rnd(-60, 120), life: rnd(0.8, 1.7), s0: rnd(2, 4.5), s1: 1, c: tint, drag: 0.8 });
    const D = this.debris[kind === 'rock' ? 1 : kind === 'crystal' ? 2 : 0]; for (let i = 0, m = Math.round((4 + 4 * S) * n); i < m; i++) D.add(x + rnd(-40, 40) * S, y + rnd(-40, 40) * S, z + rnd(-40, 40), rnd(-420, 420) * S, rnd(-160, 460) * S, rnd(-200, 420), rnd(7, 19) * Math.sqrt(S));
    this.light(x, y, z, tint, 260 * S * S, 0.4, 10 + 8 * S); if (S > 1.2) this.shock(x, y, z, 300 * S, 0.8);
  }
  splash(x, y, z, s) {
    for (let i = 0; i < 3; i++) this.add({ k: SPLASH, x: x + rnd(-14, 14) * s, y, z: z + rnd(-20, 20), vx: rnd(-80, 80) * s, vy: rnd(80, 210) * s, vz: rnd(-80, 0), life: rnd(0.3, 0.6), s0: rnd(5, 11) * s, s1: rnd(20, 36) * s, c: [0.75, 0.88, 0.95], a: 0.5, g: -520 });
  }

  update(dt, scroll) {
    this.t += dt; const P = this.p;
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t >= p.life || p.z < -540) { P[i] = P[P.length - 1]; P.pop(); continue; } if (p.rail) p.z -= scroll * dt; if (p.t < 0) continue; if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; } p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt; }
    for (const d of this.debris) d.update(dt, scroll, this);
    for (const q of [this.lightsQ, this.shocks]) for (let i = q.length - 1; i >= 0; i--) { const l = q[i]; l.t += dt; l.z -= scroll * dt; if (l.t >= l.life) q.splice(i, 1); }
    // biggest flashes win the few real lights
    for (const l of this.lightsQ) l.now = l.p * Math.pow(1 - l.t / l.life, 1.6); const best = this.lightsQ.slice().sort((a, b) => b.now - a.now);
    this.lights.forEach((L, i) => { const l = best[i]; if (!l) { L.intensity = 0; return; } L.position.set(l.x * K, l.y * K, -l.z * K); L.color.setRGB(l.c[0], l.c[1], l.c[2]); L.intensity = l.now; L.distance = l.d; });
  }
  // fill the instance buffers, far to near
  flush(scroll) {
    const P = this.p, S = this.spr, L = []; for (const p of P) if (p.t >= 0) L.push(p); for (const s of S) L.push(s); for (const p of L) p.o = p.k === PLASMA ? p.z - 500 : p.z; L.sort((a, b) => b.o - a.o);                 // danger is never hidden behind smoke
    const n = Math.min(L.length, MAXS), A = this.g.attributes, iP = A.iP.array, iC = A.iC.array, iQ = A.iQ.array, iV = A.iV.array;
    for (let i = 0; i < n; i++) {
      const p = L[i], life = p.life !== undefined, u = life ? p.t / p.life : p.age, e = life ? 1 - (1 - u) * (1 - u) : 0, s = life ? p.s0 + (p.s1 - p.s0) * e : p.s, c = p.c, a = life && (p.k === GLOW || p.k === STAR) ? p.a * (1 - u) * (1 - u) : p.a;
      iP[i * 4] = p.x * K; iP[i * 4 + 1] = p.y * K; iP[i * 4 + 2] = -p.z * K; iP[i * 4 + 3] = s * K; iC[i * 4] = c[0]; iC[i * 4 + 1] = c[1]; iC[i * 4 + 2] = c[2]; iC[i * 4 + 3] = a; iQ[i * 4] = p.k; iQ[i * 4 + 1] = p.rot; iQ[i * 4 + 2] = u; iQ[i * 4 + 3] = p.st || 0;
      iV[i * 3] = (p.vx || 0) * K; iV[i * 3 + 1] = (p.vy || 0) * K; iV[i * 3 + 2] = -((p.vz || 0) - (p.rail ? scroll : 0)) * K;
    }
    this.g.instanceCount = n; for (const k of ['iP', 'iC', 'iQ', 'iV']) { A[k].clearUpdateRanges(); A[k].addUpdateRange(0, n * A[k].itemSize); A[k].needsUpdate = true; } S.length = 0;
    this.b.instanceCount = this.nb; const B = this.b.attributes; for (const k of ['iA', 'iB', 'iC', 'iW']) { B[k].clearUpdateRanges(); B[k].addUpdateRange(0, this.nb * B[k].itemSize); B[k].needsUpdate = true; } this.nb = 0;
  }
}

// tumbling scraps
class Debris {
  constructor(scene, kind) {
    const g = kind === 'metal' ? new THREE.BoxGeometry(1, 0.22, 0.7, 2, 1, 2) : kind === 'rock' ? new THREE.IcosahedronGeometry(0.6, 1) : new THREE.ConeGeometry(0.32, 1.6, 5, 1); const P = g.attributes.position; let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
    const seen = new Map(); for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => v.toFixed(3)).join(); if (!seen.has(k)) seen.set(k, [r() * 0.35, r() * 0.25, r() * 0.35]); const o = seen.get(k); P.setXYZ(i, P.getX(i) + o[0], P.getY(i) + o[1], P.getZ(i) + o[2]); }
    const G2 = g.index ? g.toNonIndexed() : g; G2.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial(kind === 'metal' ? { color: 0x6a6460, roughness: 0.45, metalness: 0.85 } : kind === 'rock' ? { color: 0x8a6a50, roughness: 0.95 } : { color: 0x7fb4ff, roughness: 0.15, metalness: 0.2, emissive: 0x3a6aff, emissiveIntensity: 1.6 });
    this.kind = kind; this.m = new THREE.InstancedMesh(G2, m, 110); this.m.count = 0; this.m.frustumCulled = false; this.m.castShadow = false; scene.add(this.m); this.l = []; this.o = new THREE.Object3D();
  }
  reset() { this.l.length = 0; }
  add(x, y, z, vx, vy, vz, s) { if (this.l.length < 110) this.l.push({ x, y, z, vx, vy, vz, s, rx: rnd(6), ry: rnd(6), wx: rnd(-9, 9), wy: rnd(-9, 9), t: 0, life: rnd(0.9, 1.9), sm: this.kind === 'metal' && Math.random() < 0.4 ? 0 : 1e9 }); }
  update(dt, scroll, fx) {
    const L = this.l, o = this.o; for (let i = L.length - 1; i >= 0; i--) { const d = L[i]; d.t += dt; d.vy -= 420 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += (d.vz - scroll) * dt; d.rx += d.wx * dt; d.ry += d.wy * dt; if (d.t > d.life || d.z < -500) { L[i] = L[L.length - 1]; L.pop(); continue; }
      if (d.t > d.sm) { d.sm = d.t + 0.045; fx.add({ k: FIRE, x: d.x, y: d.y, z: d.z, life: 0.4, s0: d.s * 0.8, s1: d.s * 1.7, a: 0.8, drag: 1 }); } }
    L.forEach((d, i) => { o.position.set(d.x * K, d.y * K, -d.z * K); o.rotation.set(d.rx, d.ry, 0); o.scale.setScalar(d.s * K * Math.min(1, (d.life - d.t) * 4)); o.updateMatrix(); this.m.setMatrixAt(i, o.matrix); }); this.m.count = L.length; this.m.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- engine flame: a noisy cone that stretches with thrust
const PV = 'varying vec2 u; varying vec3 vN, vV; void main(){ u = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }';
const PF = `uniform sampler2D tN; uniform float uTime, uPow, uSeed; uniform vec3 uCol; varying vec2 u; varying vec3 vN, vV;
void main(){ float l = 1.0 - u.y, f = pow(abs(dot(vN, vV)), 1.6); float n = texture2D(tN, vec2(u.x * 2.0 + uSeed, l * 0.8 - uTime * 3.2)).r; float d = f * smoothstep(1.0, 0.0, l + (n - 0.5) * 0.7); d *= d * 1.3; float dia = 0.5 + 0.5 * cos(l * 34.0) ; d *= mix(1.0, 0.55 + 0.9 * dia, uPow * 0.6);
  vec3 c = mix(uCol, vec3(1.0, 0.98, 1.0), smoothstep(0.55, 0.0, l) * 0.8) * d * (1.4 + uPow * 2.0) * (0.85 + 0.3 * n); gl_FragColor = vec4(c, 0.0); }`;
const cone = new THREE.CylinderGeometry(1, 0.12, 1, 20, 6, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);       // from the nozzle (z = 0) back along +z after the turn
export function plume(color) {
  const m = new THREE.ShaderMaterial(Object.assign({ vertexShader: PV, fragmentShader: PF, uniforms: { tN: { value: noiseTex() }, uTime: U.uTime, uPow: { value: 0 }, uSeed: { value: Math.random() }, uCol: { value: new THREE.Color(color) } }, side: THREE.DoubleSide }, premult)); m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'plume';
  const o = new THREE.Mesh(cone, m); o.renderOrder = 15; o.frustumCulled = false; o.userData.pow = m.uniforms.uPow; return o;
}

// ---------------------------------------------------------------- energy bubble: hex cells, bright rim, ripples where it is hit
const SV = 'varying vec3 o, vN, vV; void main(){ o = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }';
const SF = `uniform sampler2D tN; uniform float uTime, uA, uSwirl; uniform vec3 uCol; varying vec3 o, vN, vV;
float hex(vec2 p){ p *= vec2(1.0, 1.1547); p.y += mod(floor(p.x), 2.0) * 0.5; p = abs(mod(p, 1.0) - 0.5); return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0); }
void main(){ float fr = pow(1.0 - abs(dot(vN, vV)), 2.2); vec3 d = normalize(o); vec2 uv = vec2(atan(d.z, d.x) * 2.86, d.y * 6.0); float h = smoothstep(0.12, 0.0, hex(uv)); float an = atan(d.y, d.x), n = texture2D(tN, vec2(an * 0.32 + uTime * 1.3 * uSwirl, d.z * 0.7 + uTime * 0.2)).r;
  float sw = uSwirl > 0.0 ? smoothstep(0.62, 0.85, n) * 1.4 : 0.0; float g = fr * 1.1 + h * (0.12 + fr * 0.5) + sw * (0.3 + fr); gl_FragColor = vec4(uCol * g * uA * 1.7, 0.0); }`;
export function bubble(color, swirl = 0) {
  const m = new THREE.ShaderMaterial(Object.assign({ vertexShader: SV, fragmentShader: SF, uniforms: { tN: { value: noiseTex() }, uTime: U.uTime, uA: { value: 0 }, uSwirl: { value: swirl }, uCol: { value: new THREE.Color(color) } }, side: THREE.DoubleSide }, premult)); m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'bubble';
  const o = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), m); o.renderOrder = 16; o.userData.a = m.uniforms.uA; o.visible = false; return o;
}
