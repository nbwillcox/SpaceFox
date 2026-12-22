// The place a stage flies through. The camera never travels: everything is placed at (its rail distance - distance flown).
// Scenery is a pure function of the distance, so nothing is stored or spawned and any stage can start anywhere.
import * as THREE from '../../lib/three.module.min.js';
import { model, has, tex } from './assets.js';
import { pbr, tiled, U, FOG_FN, solo } from './mat.js';
import { noiseTex } from './noise.js';
import { Q } from './quality.js';
import { GLOW, SMOKE, FIRE, EMBER, STAR } from './fx3d.js';

const K = 0.01, FLOOR = -210, CEIL = 430, TAU = 6.2831853, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mixN = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
export const hash = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const h = (a, b) => hash(a * 1.37 + b * 57.31); return mixN(mixN(h(i, j), h(i + 1, j), f), mixN(h(i, j + 1), h(i + 1, j + 1), f), g); };
// the river's half width at a rail distance; the same formula runs in the water shader
export const wallAt = (base, d) => Math.max(660, base + 230 * Math.sin(d * 0.00035) + 130 * Math.sin(d * 0.0011 + 1.3));
const WALL_GLSL = 'float wallAt(float d){ return max(6.6, uWall + 2.3 * sin(d * 0.035) + 1.3 * sin(d * 0.11 + 1.3)); }';

// ---------------------------------------------------------------- backdrop: a painting fixed to the view angle, so a wide window shows more of it
const SKY_FN = `uniform sampler2D tSky; uniform vec4 uSky; uniform vec2 uPar; uniform float uSkyH;
vec2 skyUv(vec3 d){ float az = atan(d.x, -d.z), el = atan(d.y, length(d.xz)); vec2 uv = vec2(0.5 + az / uSky.x, uSky.y + el / uSky.x * uSky.z) + uPar; return uv; }
vec3 skyCol(vec3 d, float lod){ vec2 uv = skyUv(d); uv.y = clamp(uv.y, 0.004, 0.996); return textureLod(tSky, uv, lod).rgb * uSky.w; }`;
export class Backdrop {
  constructor(look) {
    const t = tex(look.sky); this.u = { tSky: { value: t }, uSky: { value: new THREE.Vector4(look.span * Math.PI / 180, look.hz, t ? t.image.width / t.image.height : 2, look.gain || 1) }, uPar: { value: new THREE.Vector2() }, uTime: U.uTime, uInv: { value: new THREE.Matrix4() }, uRot: { value: new THREE.Matrix3() }, uFogCol: U.uFogCol, uFogSun: U.uFogSun, uSunDir: U.uSunDir, uSunCol: { value: new THREE.Color(look.sun) }, uLand: { value: look.kind === 'land' ? 1 : 0 }, uStars: { value: look.stars || 0 }, uHas: { value: t ? 1 : 0 } };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const m = new THREE.ShaderMaterial({ depthWrite: false, depthTest: true, uniforms: this.u, vertexShader: 'varying vec3 vD; uniform mat4 uInv; uniform mat3 uRot; void main(){ vec4 a = uInv * vec4(position.xy, 1.0, 1.0); vD = uRot * (a.xyz / a.w); gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: `varying vec3 vD; uniform float uTime, uLand, uStars, uHas; uniform vec3 uFogCol, uFogSun, uSunDir, uSunCol; ${SKY_FN}
      float h3(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ vec3 d = normalize(vD); vec3 c = uHas > 0.5 ? skyCol(d, 0.0) : mix(uFogCol, uFogCol * 0.3, clamp(d.y * 2.0, 0.0, 1.0)); float s = max(dot(d, uSunDir), 0.0);
        if (uStars > 0.0) { vec2 a = vec2(atan(d.x, -d.z), d.y) * 95.0; vec2 i = floor(a), f = fract(a) - 0.5; float h = h3(i); f += (vec2(h3(i + 7.0), h3(i + 13.0)) - 0.5) * 0.7; float tw = 0.65 + 0.35 * sin(uTime * (1.5 + h * 3.0) + h * 60.0); c += mix(vec3(0.7, 0.85, 1.2), vec3(1.2, 0.9, 0.7), h3(i + 3.0)) * smoothstep(0.09, 0.0, length(f)) * step(0.88, h) * tw * uStars * 1.3 * smoothstep(0.09, 0.015, dot(c, vec3(0.33))); }
        if (uLand > 0.5) { c += uSunCol * (pow(s, 24.0) * 0.28 + pow(s, 5.0) * 0.1); c = mix(mix(uFogCol, uFogSun, pow(s, 4.0) * 0.7), c, smoothstep(-0.03, 0.085, d.y) * 0.85 + 0.15 * step(0.0, d.y)); }
        gl_FragColor = vec4(c, 1.0); }` });
    m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'backdrop'; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
  }
  view(cam, g) { this.u.uInv.value.copy(cam.projectionMatrixInverse); this.u.uRot.value.setFromMatrix4(cam.matrixWorld); this.u.uPar.value.set(g.cam.x * 0.00004, g.cam.y * 0.00005); }
}

// ---------------------------------------------------------------- canyon ground: banks, scree, stepped cliffs and mesas behind them
const OFF = [-300, -150, -40, 20, 80, 150, 175, 200, 225, 250, 330, 440, 540, 565, 590, 620, 720, 1050, 1600, 2150, 2210, 2280, 2800, 4400, 8000], CH = 2400, NZ = 24;
class Ground {
  constructor(group, look) {
    this.look = look; const [a, b] = look.rock, sc = 0.16; this.mat = tiled(tex(a + '_c'), tex(a + '_n'), { c2: tex(b + '_c'), n2: tex(b + '_n'), scale: sc, rough: 0.92, glow: look.rockGlow || 0, tint: look.rockTint }); this.pool = []; this.live = new Map(); this.g = group;
    this.idx = []; const M = OFF.length; for (let i = 0; i < NZ; i++) for (let j = 0; j < M - 1; j++) { const p = i * M + j, q = p + M; this.idx.push(p, p + 1, q, p + 1, q + 1, q); }
  }
  // height profile across the bank; every step wobbles with the distance so no two cliffs match
  pt(d, j, side, out) {
    const s = side * 91.7, o = OFF[j], n1 = vn(d * 0.0011 + s, 3.1), n2 = vn(d * 0.0023 + s, 9.7), n3 = vn(d * 0.0032 + s, j * 0.55); let y;
    const h1 = 260 + 420 * n1, h2 = 200 + 480 * n2, far = 420 * sm(0.45, 0.7, vn(d * 0.0007 + s, 21));
    if (o < 0) y = o * 0.32; else if (o <= 150) y = o * 0.62; else if (o <= 250) y = mixN(93, 93 + h1, (o - 150) / 100); else if (o <= 540) y = 93 + h1 + (o - 250) * 0.07; else if (o <= 620) y = mixN(113 + h1, 113 + h1 + h2, (o - 540) / 80); else if (o <= 2150) y = 113 + h1 + h2 + (o - 620) * 0.03; else if (o <= 2280) y = 160 + h1 + h2 + far * (o - 2150) / 130; else y = 160 + h1 + h2 + far;
    const rough = o > 100 && o < 700 ? 20 : 14; out[0] = side * (wallAt(this.look.wall, d) + 70 + o + (n3 - 0.5) * rough * 2 + (n2 - 0.5) * (o > 200 ? 170 : 40)); out[1] = FLOOR + y + (vn(d * 0.005 + s, j * 0.8) - 0.5) * (o > 20 ? 26 : 10); return out;
  }
  build(ci, side) {
    const M = OFF.length, N = (NZ + 1) * M; let o = this.pool.pop(); if (!o) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); o = new THREE.Mesh(g, this.mat); o.frustumCulled = false; o.receiveShadow = true; o.castShadow = true; this.g.add(o); }
    const P = o.geometry.attributes.position, Nn = o.geometry.attributes.normal, a = [0, 0], b = [0, 0], D0 = ci * CH, st = CH / NZ, X = [], Y = [];
    for (let i = -1; i <= NZ + 1; i++) { const rx = [], ry = []; for (let j = 0; j < M; j++) { this.pt(D0 + i * st, j, side, a); rx.push(a[0]); ry.push(a[1]); } X.push(rx); Y.push(ry); }
    for (let i = 0; i <= NZ; i++) for (let j = 0; j < M; j++) {
      const k = i * M + j, r = i + 1; P.setXYZ(k, X[r][j] * K, Y[r][j] * K, -i * st * K); const j0 = Math.max(0, j - 1), j1 = Math.min(M - 1, j + 1); const ux = X[r][j1] - X[r][j0], uy = Y[r][j1] - Y[r][j0], vx = X[r + 1][j] - X[r - 1][j], vy = Y[r + 1][j] - Y[r - 1][j], vz = 2 * st;     // across and along
      let nx = uy * vz, ny = -ux * vz, nz = -(ux * vy - uy * vx); if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } const l = Math.hypot(nx, ny, nz) || 1; Nn.setXYZ(k, nx / l, ny / l, nz / l);
    }
    o.geometry.setIndex(side > 0 ? (this.iR = this.iR || new THREE.BufferAttribute(new Uint16Array(this.idx), 1)) : (this.iL = this.iL || new THREE.BufferAttribute(new Uint16Array(this.idx.map((v, n) => this.idx[n - n % 3 + (n % 3 === 1 ? 2 : n % 3 === 2 ? 1 : 0)])), 1)));
    P.needsUpdate = Nn.needsUpdate = true; o.visible = true; return o;
  }
  update(dist) {
    const c0 = Math.floor((dist - 700) / CH), n = Math.ceil((15500 * Q.far) / CH), want = new Set(); let built = 0;
    for (let c = c0; c <= c0 + n; c++) for (const s of [-1, 1]) { const k = c * 2 + (s > 0 ? 1 : 0); want.add(k); if (!this.live.has(k) && (built < 2 || c < c0 + 3)) { this.live.set(k, { o: this.build(c, s), d: c * CH }); built++; } }
    for (const [k, v] of this.live) { if (!want.has(k)) { v.o.visible = false; this.pool.push(v.o); this.live.delete(k); } else v.o.position.z = -(v.d - dist) * K; }
  }
}

// ---------------------------------------------------------------- repeated scenery: item i sits at i * step, everything else comes from hash(i)
class Scatter {
  constructor(group, ids, step, range, place, opts = {}) {
    this.step = step; this.range = range * (opts.keepRange ? 1 : Q.far); this.place = place; this.o = new THREE.Object3D(); this.sets = []; this.spin = opts.spin; this.back = opts.back || 900; this.ids = ids.filter(has); const n = Math.ceil((this.range + this.back) / step) + 2;
    const mk = (p, cast) => { const m = new THREE.InstancedMesh(p.geo, pbr(p.mat, opts.mat || {}), n); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.count = 0; group.add(m); return m; };
    for (const id of this.ids) { const M = model(id), full = M.parts.filter((p) => !/^lod/.test(p.name || '')), low = M.parts.filter((p) => p.name === 'lod1'), sh = opts.shadow !== false; this.sets.push({ near: full.map((p) => mk(p, sh)), far: low.map((p) => mk(p, false)), n: 0, f: 0 }); } this.lod = (opts.lod || 4200) * Q.far;
  }
  update(dist, t) {
    if (!this.sets.length) return; const i0 = Math.ceil((dist - this.back) / this.step), i1 = Math.floor((dist + this.range) / this.step), o = this.o; for (const s of this.sets) s.n = s.f = 0;
    for (let i = i0; i <= i1; i++) {
      const k = this.place(i, o, t); if (k === false || k === undefined) continue; const s = this.sets[k % this.sets.length], z = o.userData.d - dist; o.position.z = -z * K; o.updateMatrix();
      const L = s.far.length && z > this.lod ? s.far : s.near, c = L === s.far ? s.f++ : s.n++; for (const m of L) if (c < m.instanceMatrix.count) m.setMatrixAt(c, o.matrix);
    }
    for (const s of this.sets) for (const [L, c] of [[s.near, s.n], [s.far, s.f]]) for (const m of L) { m.count = Math.min(c, m.instanceMatrix.count); m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------- water and lava
const WV = 'varying vec3 vW; uniform float uDist; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const WF = `varying vec3 vW; uniform sampler2D tN, tMir; uniform float uTime, uDist, uWall, uMir, uGlass, uMurk; uniform vec3 uDeep, uShal, uFoam, uSunCol; uniform vec4 uShip; uniform vec2 uRes; ${FOG_FN} ${SKY_FN} ${WALL_GLSL}
float hN(vec2 p){ return texture2D(tN, p * 0.055 + vec2(uTime * 0.012, uTime * 0.02)).r * 0.55 + texture2D(tN, p * 0.17 - vec2(uTime * 0.03, uTime * 0.017)).g * 0.3 + texture2D(tN, p * 0.46 + vec2(uTime * 0.05, -uTime * 0.04)).b * 0.15; }
void main(){ float d = uDist - vW.z, wl = wallAt(d), shore = wl - abs(vW.x); vec2 p = vec2(vW.x, -d); vec3 rel = vW - cameraPosition; float dist = length(rel); vec3 V = rel / dist; float e = 0.12; float h0 = hN(p); float amp = mix(1.0, 0.5, uGlass) * mix(1.0, 0.16, smoothstep(6.0, 70.0, dist)); vec2 gr = vec2(hN(p + vec2(e, 0.0)) - h0, hN(p + vec2(0.0, e)) - h0) / e * amp;
  // the ship presses a wake into the surface when it skims low
  vec2 s = vec2(vW.x - uShip.x, vW.z - uShip.z); float low = uShip.w; if (low > 0.0 && s.y > -1.5) { float w = 0.35 + max(s.y, 0.0) * 0.36, k = abs(s.x) - w; float v = exp(-k * k * 5.0) * exp(-max(s.y, 0.0) * 0.16) * low; gr += vec2(sign(s.x) * -k * 2.4, 0.5) * v; h0 += v * 0.45; }
  vec3 N = normalize(vec3(-gr.x * 0.85, 1.0, -gr.y * 0.85)), R = reflect(V, N); R.y = abs(R.y); float fr = 0.03 + 0.97 * pow(1.0 - max(dot(-V, N), 0.0), 4.6); fr = min(fr, 0.94);
  vec3 sky = skyCol(normalize(vec3(R.x, max(R.y, 0.02), R.z)), 2.5); vec3 refl = sky; if (uMir > 0.5) { vec2 suv = gl_FragCoord.xy / uRes + N.xz * vec2(0.055, 0.09) * smoothstep(0.0, 9.0, dist); vec4 m = texture2D(tMir, suv); refl = sky * (1.0 - m.a) + m.rgb; }
  float depth = smoothstep(0.1, 4.2, shore + (h0 - 0.5) * 0.7); vec3 body = mix(uShal, uDeep, depth) * (0.72 + 0.35 * h0); body += uShal * pow(max(dot(V, -uSunDir) * 0.5 + 0.5, 0.0), 3.0) * 0.16;
  vec3 c = mix(body, refl, fr); c += uSunCol * (pow(max(dot(R, uSunDir), 0.0), 320.0) * 5.0 + pow(max(dot(R, uSunDir), 0.0), 40.0) * 0.16);
  float fn = texture2D(tN, p * 0.33 + vec2(0.0, uTime * 0.05)).g, band = smoothstep(0.75, 0.0, shore - 0.15 + sin(uTime * 1.1 + d * 0.9) * 0.12) + smoothstep(0.16, 0.0, abs(shore - 1.15 - sin(uTime * 0.7 + d * 0.5) * 0.3)) * 0.55; float foam = clamp(band * smoothstep(0.32, 0.66, fn + 0.12), 0.0, 1.0); foam = max(foam, smoothstep(0.72, 0.9, h0) * 0.5 * (1.0 - uGlass * 0.6)); c = mix(c, uFoam * 0.92, foam * 0.85);
  vec4 fg = fogAt(rel); c = mix(c, fg.rgb, fg.a); gl_FragColor = vec4(c, 1.0); }`;
const LF = `varying vec3 vW; uniform sampler2D tC, tN; uniform float uTime, uDist, uWall; uniform vec4 uShip; ${FOG_FN} ${WALL_GLSL}
void main(){ float d = uDist - vW.z, shore = wallAt(d) - abs(vW.x); vec2 p = vec2(vW.x, -d); vec3 rel = vW - cameraPosition; vec2 fl = vec2(sin(d * 0.21) * 0.4, uTime * 0.35); float n = texture2D(tN, p * 0.06 + uTime * 0.01).r; vec2 uv = p * 0.085 + (vec2(n, texture2D(tN, p * 0.05 - uTime * 0.012).g) - 0.5) * 0.42 + fl * 0.085;
  vec3 a = texture2D(tC, uv).rgb, b = texture2D(tC, uv * 0.43 + 0.3).rgb; vec3 q = mix(a, b, 0.4); q *= q; float hot = smoothstep(0.16, 0.8, q.r); hot = max(hot, smoothstep(1.5, 0.1, shore + (n - 0.5) * 1.8) * (0.3 + 0.5 * smoothstep(0.04, 0.3, q.r))); float pulse = 0.82 + 0.18 * sin(uTime * 1.3 + d * 0.4 + n * 8.0);
  vec3 c = mix(vec3(0.022, 0.014, 0.014) + q * 0.35, mix(vec3(1.7, 0.24, 0.03), vec3(3.8, 1.5, 0.28), smoothstep(0.45, 1.0, hot)), hot) * mix(1.0, pulse, hot); c *= mix(1.0, 0.72, smoothstep(4.0, 40.0, length(rel)));
  vec2 s = vec2(vW.x - uShip.x, vW.z - uShip.z); c *= 1.0 - 0.55 * exp(-dot(s, s) * 1.1) * uShip.w; vec4 fg = fogAt(rel); c = mix(c, fg.rgb, fg.a); gl_FragColor = vec4(c, 1.0); }`;
export class Water {
  constructor(look, back) {
    const w = look.water, g = new THREE.PlaneGeometry(110, 190, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -86), col = (h) => new THREE.Color(h);
    this.u = Object.assign({ tN: { value: noiseTex() }, uTime: U.uTime, uDist: U.uDist, uWall: { value: look.wall * K }, uShip: { value: new THREE.Vector4() }, uSunCol: { value: col(look.sun).multiplyScalar(look.sunI * 0.35) }, uSunDir: U.uSunDir, uFogCol: U.uFogCol, uFogSun: U.uFogSun, uFogH: U.uFogH, uFog: U.uFog, uMirror: U.uMirror },
      look.lava ? { tC: { value: tex('g_lava_c') } } : Object.assign({ tMir: { value: null }, uMir: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uDeep: { value: col(w.deep) }, uShal: { value: col(w.shallow) }, uFoam: { value: col(w.foam) }, uGlass: { value: w.glass || 0 }, uMurk: { value: w.murk } }, { tSky: back.u.tSky, uSky: back.u.uSky, uPar: back.u.uPar }));
    const m = new THREE.ShaderMaterial({ vertexShader: WV, fragmentShader: look.lava ? LF : WF, uniforms: this.u }); m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => (look.lava ? 'lava' : 'water'); this.mesh = new THREE.Mesh(g, m); this.mesh.position.y = FLOOR * K; this.mesh.frustumCulled = false; this.mesh.userData.noMirror = true; this.lava = !!look.lava;
  }
}

// ---------------------------------------------------------------- warp lane: walls of streaming light
const TV = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const TF = `varying vec3 vP; uniform sampler2D tN; uniform float uTime, uDist; void main(){ float an = atan(vP.y, vP.x) / 6.2831853, z = -vP.z, d = z + uDist; float tw = an + d * 0.0016;
  float a = texture2D(tN, vec2(tw * 3.0, d * 0.011)).r, b = texture2D(tN, vec2(tw * 7.0 + 0.3, d * 0.026 + uTime * 0.05)).g, c = texture2D(tN, vec2(tw * 22.0, d * 0.012 + uTime * 0.1)).b; float f = smoothstep(0.35, 0.95, a * 0.6 + b * 0.5), st = smoothstep(0.74, 0.95, c);
  vec3 col = mix(vec3(0.1, 0.012, 0.14), vec3(0.72, 0.09, 0.42), f) + vec3(1.6, 0.62, 0.14) * pow(f, 3.0) * 0.8 + vec3(1.7, 1.0, 0.6) * st * (0.3 + f) * 0.6; float ring = smoothstep(0.02, 0.0, abs(fract(d / 24.0) - 0.5)) * 0.25; col += vec3(1.4, 0.5, 0.9) * ring;
  float far = smoothstep(30.0, 175.0, z); col = mix(col, vec3(2.6, 1.55, 1.1), far * far); gl_FragColor = vec4(col * 0.8, 1.0); }`;

export class World {
  constructor(root, stage, look, fx) {
    this.root = root; this.look = look; this.fx = fx; this.stage = stage; this.layers = []; this.g = new THREE.Group(); root.add(this.g); this.own = []; const g = this.g, L = look;
    if (L.kind !== 'warp' && L.sky) { this.back = new Backdrop(L); g.add(this.back.mesh); }
    if (L.kind === 'land') this.land(); else if (L.kind === 'space') this.space(); else if (L.kind === 'tunnel') this.tunnel(); else this.warp();
    this.motes = []; for (let i = 0; i < 46 * Q.parts; i++) this.motes.push({ x: (Math.random() - 0.5) * 2200, y: -200 + Math.random() * 900, z: Math.random() * 2600, s: 0.6 + Math.random(), p: Math.random() * 9 }); this.mc = new THREE.Color(L.motes || 0xffffff); this.nextB = 0;
  }
  land() {
    const L = this.look, g = this.g; this.ground = new Ground(g, L); this.water = new Water(L, this.back); g.add(this.water.mesh); const W = (d) => wallAt(L.wall, d), put = (o, d, side, off, y, s, ry) => { o.userData.d = d; o.position.set(side * (W(d) + off) * K, y * K, 0); o.scale.setScalar(s); o.rotation.set(0, ry, 0); };
    // cliffs: both banks, shoulder to shoulder, each a little different in size and turn
    this.layers.push(new Scatter(g, L.cliffs, 430, 15000, (i, o) => { const side = i & 1 ? 1 : -1, h = hash(i), h2 = hash(i + 0.37), d = i * 430 + (h2 - 0.5) * 160, s = 0.95 + h * 0.85; put(o, d, side, s * (L.cliffD || 480) + 25 + h2 * 110, FLOOR - 30 - h2 * 40, s, -side * (Math.PI / 2) + (h2 - 0.5) * 0.7); return L.cliffs.length > 1 && h2 > 0.68 ? 1 : 0; }, { mat: { tint: L.cliffTint, glow: 3.2, metal: 0.4 } }));
    const P = L.props;
    if (P === 'canyon' || P === 'water') this.layers.push(new Scatter(g, ['outpost'], 5200, 13000, (i, o) => { const s = hash(i * 3.1) > 0.5 ? 1 : -1; put(o, i * 5200 + 900, s, -30, FLOOR + 6, 0.62 + hash(i) * 0.25, -s * 0.95); return 0; }, { mat: { glow: 4.5 } }));
    if (P === 'canyon' || P === 'foundry') this.layers.push(new Scatter(g, [P === 'canyon' ? 'crystals' : 'embercrystals'], 620, 9000, (i, o) => { const s = hash(i * 1.7) > 0.5 ? 1 : -1; put(o, i * 620, s, 10 + hash(i + 0.2) * 190, FLOOR + 6 + hash(i + 0.2) * 95, 0.7 + hash(i + 0.6) * 1.5, hash(i) * 6.28); return hash(i + 0.9) > 0.35 ? 0 : false; }, { mat: { glow: P === 'canyon' ? 1.7 : 0.9, rough: 0.35 } }), new Scatter(g, ['rock1'], 260, 8000, (i, o) => { const s = i & 1 ? 1 : -1; put(o, i * 260, s, -40 + hash(i + 0.4) * 150, FLOOR + 4, 0.18 + hash(i) * 0.5, hash(i) * 6.28); o.rotation.x = hash(i + 0.3) * 6; return 0; }, { mat: { tint: P === 'canyon' ? 0xffb890 : 0x6a5c5a } }));
    if (P === 'water') this.layers.push(new Scatter(g, ['spire3'], 1100, 14000, (i, o) => { const s = i & 1 ? 1 : -1; put(o, i * 1100, s, -170 - hash(i) * 190, FLOOR - 30, 0.8 + hash(i + 0.4) * 1.1, hash(i) * 6.28); return Math.abs(o.position.x) > 6.9 ? 0 : false; }, { mat: { glow: 4 } }), new Scatter(g, ['gunplat'], 6400, 13000, (i, o) => { const s = i & 1 ? 1 : -1; put(o, i * 6400 + 2800, s, -330, FLOOR - 10, 0.62, -s * 0.6); if (Math.abs(o.position.x) < 7.6) o.position.x = s * 7.6; return 0; }, { mat: { glow: 5 } }));
    if (P === 'foundry') this.layers.push(new Scatter(g, ['furnace'], 2900, 14000, (i, o) => { const s = i & 1 ? 1 : -1; put(o, i * 2900 + 500, s, 40 + hash(i) * 120, FLOOR - 10, 0.85 + hash(i + 0.5) * 0.5, -s * 1.1); return 0; }, { mat: { glow: 5 } }));
    this.layers.push(new Scatter(g, ['bridge'], 13000, 14500, (i, o) => { const d = i * 13000 + 7000; o.userData.d = d; o.position.set(0, (FLOOR + 690) * K, 0); o.rotation.set(0, (hash(i) - 0.5) * 0.3, 0); o.scale.set((W(d) + 330) / 1000, 1, 1); return 0; }, { mat: { tint: L.steel, glow: 3.4 }, back: 600 }));
  }
  space() {
    const L = this.look, g = this.g, seed = this.stage.seed || this.stage.n * 77;
    if (L.rocks) { const st = 46 / (L.rocks * Q.scatter); this.layers.push(new Scatter(g, ['rock1', 'rock2', 'rock3'], st, 7800, (i, o, t) => { const h = hash(i + seed), a = hash(i + seed + 0.3) * TAU, big = h > 0.965, sz = big ? 1.4 + hash(i) * 2.2 : 0.2 + h * h * 1.5, r = 760 + sz * 330 + Math.pow(hash(i + seed + 0.6), 1.6) * 5200; o.userData.d = i * st; o.position.set(Math.cos(a) * r * K, (Math.sin(a) * r * 0.72 + 80) * K, 0); o.scale.setScalar(sz); const w = (h - 0.5) * 0.7; if (big) o.rotation.set(0.14 + Math.sin(t * 0.21 + h * 90) * 0.14, (hash(i + seed + 0.8) - 0.5) * 1.5 + Math.sin(t * 0.13 + a) * 0.25, (hash(i + seed + 0.9) - 0.5) * 0.6); else o.rotation.set(t * w + h * 9, t * w * 0.7 + a, h * 6); return big ? 2 : h > 0.5 ? 1 : 0; }, { shadow: false, mat: { glow: 4 } })); }
    if (L.wrecks) this.layers.push(new Scatter(g, ['wreck'], 9000, 12000, (i, o, t) => { const s = i & 1 ? 1 : -1; o.userData.d = i * 9000 + 4200; o.position.set(s * (13 + hash(i) * 8), (hash(i + 0.5) - 0.35) * 9, 0); o.scale.setScalar(1.3 + hash(i) * 0.8); o.rotation.set(0.3 + t * 0.02, hash(i) * 6 + t * 0.03, 0.4 * s); return 0; }, { shadow: false, mat: { glow: 5 } }));
    if (L.fleet) this.layers.push(new Scatter(g, ['cruiser'], 1500, 15000, (i, o, t) => { const s = i & 1 ? 1 : -1, h = hash(i + 4), lane = hash(i + 0.7); o.userData.d = i * 1500 + t * 60 * (h - 0.3); o.position.set(s * (19 + lane * 42), (hash(i + 0.2) - 0.42) * 26, 0); o.scale.setScalar(1.3 + h * 2.4); o.rotation.set(0, s * (-0.35 - h * 0.6), Math.sin(t * 0.3 + i) * 0.02); return 0; }, { shadow: false, mat: { glow: 6 } }));
  }
  tunnel() {
    const L = this.look; this.layers.push(new Scatter(this.g, L.mod, 600, 12600, (i, o) => { o.userData.d = i * 600; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(hash(i + 0.1) > 0.5 ? 1 : 1, 1, 1); return hash(i * 1.3 + 0.2) > 0.6 ? 1 : 0; }, { back: 1200, mat: { glow: 3.2, env: 0.8 } }));
    this.g.add(this.end = new THREE.Mesh(new THREE.CircleGeometry(9, 40), new THREE.MeshBasicMaterial({ color: L.fog, fog: false }))); this.end.position.z = -124; this.end.visible = false;
  }
  warp() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: TV, fragmentShader: TF, uniforms: { tN: { value: noiseTex() }, uTime: U.uTime, uDist: U.uDist } }); m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'warp'; const t = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 190, 48, 1, true).rotateX(Math.PI / 2).translate(0, 0, -86), m); t.frustumCulled = false; t.renderOrder = -9; t.position.y = 0.7; this.g.add(t); const e = new THREE.Mesh(new THREE.CircleGeometry(17.2, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.24, 0.88), fog: false })); e.position.set(0, 0.7, -180); this.g.add(e);
    this.layers.push(new Scatter(this.g, ['ringgate'], 4200, 15000, (i, o, t2) => { o.userData.d = i * 4200; o.position.set(0, 0.7, 0); o.rotation.set(0, 0, t2 * 0.25 * (i & 1 ? 1 : -1) + i); o.scale.setScalar(8.6); return 0; }, { shadow: false, mat: { glow: 1.9 } }));
  }

  update(g, dt, t) {
    const d = g.dist, fx = this.fx, L = this.look, v = g.scroll * 0.01, C = this.mc; if (this.ground) this.ground.update(d); for (const l of this.layers) l.update(d, t);
    if (this.water) { const s = g.ship; this.water.u.uShip.value.set(s.x * K, 0, -60 * K, s.dead ? 0 : clamp(1 - (s.y - FLOOR) / 260, 0, 1)); if (!this.water.lava && !s.dead && s.y < -95 && Math.random() < dt * 26) for (const q of [-55, 55]) fx.splash(s.x + q, FLOOR + 6, 50, 0.6 * (1 + (-95 - s.y) / 60)); }
    // dust, spray, embers or stars streaming past
    const c = [C.r, C.g, C.b], sp = L.stars ? 2.6 : 1; for (const m of this.motes) { m.z -= g.scroll * dt * 1.0; if (m.z < -500) { m.z += 3100; m.x = (Math.random() - 0.5) * 2400 + g.cam.x; m.y = L.kind === 'land' ? FLOOR + 10 + Math.random() * 900 : -700 + Math.random() * 1500; } const wx = m.x + Math.sin(t * 0.7 + m.p) * 26, near = clamp((m.z + 420) / 260, 0, 1) * clamp((2600 - m.z) / 900, 0, 1); fx.beam(wx, m.y, m.z + 14 + v * 5.5 * sp, wx, m.y, m.z, 1.1 * m.s, c, (0.5 + 0.4 * m.s) * near, 3); }
    if (L.stars) for (let i = 0; i < 44 * L.stars * Q.parts; i++) { const h = hash(i * 1.9), a = h * TAU, r = 520 + hash(i + 0.4) * 2600, z = ((hash(i + 0.8) * 9000 - d * 1.0) % 9000 + 9000) % 9000 - 400; fx.beam(Math.cos(a) * r, Math.sin(a) * r * 0.8, z + 60 + v * 16, Math.cos(a) * r, Math.sin(a) * r * 0.8, z, 1.8, [0.7, 0.85, 1], clamp((8600 - z) / 3000, 0, 1) * 0.55, 3); }
    if (L.puff) { const n = L.puffs || 8, span = 9000; for (let i = 0; i < n; i++) { const z = ((hash(i + 5) * span - d * 0.8) % span + span) % span - 300, a = hash(i + 1.1) * TAU, r = 1500 + hash(i + 2.2) * 2300, q = L.puff[i % L.puff.length], al = clamp((z + 300) / 1400, 0, 1) * clamp((span - 700 - z) / 2500, 0, 1); fx.sprite(GLOW, Math.cos(a) * r, Math.sin(a) * r * 0.7, z, 1500 + hash(i) * 900, q, 0.16 * al, 0); } }
    if (L.lava && Math.random() < dt * 34 * Q.parts) fx.add({ k: EMBER, x: (Math.random() - 0.5) * 2400 + g.cam.x, y: FLOOR + 10, z: 300 + Math.random() * 3200, vx: -40 + Math.random() * 80, vy: 90 + Math.random() * 240, life: 1.4 + Math.random() * 1.6, s0: 2.6 + Math.random() * 4, s1: 1, c: [1, 0.42, 0.1] });
    if (L.lava && Math.random() < dt * 1.1) { const x = (Math.random() - 0.5) * 1500, z = 900 + Math.random() * 2600; for (let i = 0; i < 6; i++) fx.add({ k: FIRE, x, y: FLOOR + 10, z, vx: -50 + Math.random() * 100, vy: 180 + Math.random() * 280, life: 0.8 + Math.random() * 0.5, s0: 26, s1: 62, g: -340 }); fx.light(x, FLOOR + 60, z, [1, 0.4, 0.1], 60, 0.7); }
    // the armada shoots at someone else out there
    if (L.fleet) { this.nextB -= dt; if (this.nextB <= 0) { this.nextB = 0.25 + Math.random() * 0.7; const s = Math.random() < 0.5 ? -1 : 1, x = s * (1900 + Math.random() * 3000), y = -900 + Math.random() * 2200, z = 2600 + Math.random() * 6000; if (Math.random() < 0.4) { fx.add({ k: FIRE, x, y, z, life: 0.9, s0: 90, s1: 260 }); fx.add({ k: GLOW, x, y, z, life: 0.3, s0: 500, s1: 700, c: [1, 0.6, 0.3], a: 0.8 }); } else (this.bolts = this.bolts || []).push({ x, y, z, vx: -s * (2600 + Math.random() * 1800), vy: (Math.random() - 0.5) * 1500, t: 0, c: Math.random() < 0.6 ? [1, 0.25, 0.6] : [0.3, 0.8, 1] }); }
      if (this.bolts) this.bolts = this.bolts.filter((b) => { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z -= g.scroll * dt; fx.beam(b.x - b.vx * 0.07, b.y - b.vy * 0.07, b.z, b.x, b.y, b.z, 9, b.c, 1, 0); return b.t < 1.3; }); }
    if (L.flick) { const m = this.layers[0].sets; const f = (Math.sin(t * 2.1) + Math.sin(t * 5.3) > 1.45 ? 0.35 : 1) * (hash(Math.floor(t * 14)) > 0.96 ? 0.4 : 1); for (const s of m) for (const q of s.near) q.material.userData.u.uGlow.value = 3.2 * f; }
  }
  dispose() { this.root.remove(this.g); this.g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); }); }
}
