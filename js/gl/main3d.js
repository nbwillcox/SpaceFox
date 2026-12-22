// The 3D picture of SpaceFox. It reads G.game every frame and never changes the rules. Coordinates: x right, y up and z ahead
// in game units become metres (1:100) with -z ahead, and the camera's lens matches Game.proj, so the 2D overlay lines up.
import * as THREE from '../../lib/three.module.min.js';
import { manifest, preload, model, has, info, failed } from './assets.js';
import { patchMaterials, U, solo, pbr } from './mat.js';
import { Q, setQuality, stepDown, keepStep, stepBack } from './quality.js';
import { Post } from './post.js';
import { Pace } from './pace.js';
import { FX3D, GLOW, PLASMA, RING, STAR, FIRE, SMOKE, SPARK, rgb } from './fx3d.js';
import { World } from './world.js';
import { Obstacles } from './obstacles.js';
import { Hero, make } from './actors.js';
import { lookFor, needs } from './looks.js';

const G = window.SGS, C = G.C, K = 0.01, sin = Math.sin, cos = Math.cos, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const CYAN = [0.2, 0.7, 1], PINK = [1, 0.12, 0.55], HOT = [1, 0.5, 0.14];

class Renderer3D {
  constructor(canvas) {
    patchMaterials(); const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setClearColor(0x000000, 0); r.info.autoReset = false;
    setQuality(G.settings.gfx || 'auto', r); this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog(0x888888, 10, 100); this.group = new THREE.Group(); this.scene.add(this.group); this.cam = new THREE.PerspectiveCamera(50, 1.78, 0.3, 260);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); this.sun = new THREE.DirectionalLight(0xffffff, 3); this.fill = new THREE.DirectionalLight(0xffffff, 0.8); this.fill.position.set(-3, 5, 10); this.scene.add(this.hemi, this.sun, this.sun.target, this.fill); const s = this.sun.shadow; Object.assign(s.camera, { left: -17, right: 17, top: 22, bottom: -34, near: 1, far: 120 }); s.bias = -0.0008; s.normalBias = 0.06; s.radius = 2.4;
    this.fx = new FX3D(this.scene); this.post = new Post(r); this.pace = new Pace(); this.act = new Map(); this.envs = new Map(); this.t = 0; this.pr = 1; this.focus = new THREE.Vector2(0.5, 0.6); this.bosses = G.game._.BOSSES; this.view = { w: 960, h: 540, ox: 0, oy: 0, s: 1 }; this.speed = 0; this.rgb = rgb; this.applyQ();
    const lm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uA: { value: 0 }, uDist: U.uDist }, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 v; uniform float uTime, uA; void main(){ float s = fract((v.z * 0.5 + abs(v.x) * 0.35 + uTime * 3.0)); float c = smoothstep(0.4, 0.5, s) * smoothstep(1.0, 0.9, s), e = smoothstep(0.35, 0.0, abs(v.x)) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.1, 0.05) * (0.22 + c * 0.55 + e) * uA * (0.75 + 0.25 * sin(uTime * 16.0)) * smoothstep(-19.0, -8.0, v.z), 1.0); }' });
    lm.onBeforeCompile = () => {}; lm.customProgramCacheKey = () => 'lane'; this.lane = new THREE.Mesh(new THREE.PlaneGeometry(12, 20, 1, 1).rotateX(-Math.PI / 2).translate(6, 0, -9), lm); this.lane.visible = false; this.lane.frustumCulled = false; this.lane.renderOrder = 5; this.scene.add(this.lane);
    const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uK: { value: 0 } }, vertexShader: 'varying vec3 n, w; varying vec3 o; void main(){ o = position; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); w = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 n, w, o; uniform float uTime, uK; void main(){ float f = pow(1.0 - abs(dot(n, w)), 2.0), b = sin(o.y * 9.0 + sin(o.x * 7.0 + uTime * 6.0) * 1.5 - uTime * 22.0) * 0.5 + 0.5; vec3 c = mix(vec3(3.0, 2.3, 1.3), vec3(2.4, 0.55, 0.08), clamp(uK * 1.4, 0.0, 1.0)); gl_FragColor = vec4(c * (f * 1.5 + b * 0.35 * (1.0 - uK)) * pow(1.0 - uK, 1.3), 1.0); }' });
    bm.onBeforeCompile = () => {}; bm.customProgramCacheKey = () => 'bomb'; this.bomb = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), bm); this.bomb.visible = false; this.bomb.renderOrder = 18; this.scene.add(this.bomb);
  }
  applyQ() {
    const q = Q; this.post.set({ msaa: q.msaa, fxaa: q.fxaa, bloom: q.bloom && G.settings.bloom !== false, ao: q.ao, rays: q.rays }); this.sun.castShadow = q.shadow > 0; if (q.shadow) { this.sun.shadow.mapSize.set(q.shadow, q.shadow); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } } this.fx.setLights(q.lights); this.pr = Math.min(window.devicePixelRatio || 1, q.pr); if (this.look) this.setLook(this.look, true); if (this.mir) { this.mir.dispose(); this.mir = null; } this.resize(this.view);
  }
  setQ(mode) { setQuality(mode, this.r); this.applyQ(); }
  resize(v) { this.view = v; const w = Math.max(64, v.w), h = Math.max(64, v.h); this.r.setPixelRatio(this.pr); this.r.setSize(w, h, false); }
  lens(sx = 0, sy = 0) {                                         // an off-centre frustum: the vanishing point is where Game.proj puts it, wide windows just see more
    const v = this.view, c = this.cam, n = c.near, F = C.F, x0 = -v.ox / v.s - C.VX + sx, x1 = (v.w - v.ox) / v.s - C.VX + sx, y0 = C.VY + v.oy / v.s + sy, y1 = C.VY - (v.h - v.oy) / v.s + sy; c.projectionMatrix.makePerspective(x0 / F * n, x1 / F * n, y0 / F * n, y1 / F * n, n, c.far); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); this.focus.set((v.ox + C.VX * v.s) / v.w, 1 - (v.oy + (C.VY - 20) * v.s) / v.h);
  }

  // ---------------------------------------------------------------- stages
  async load(id, onP) { const st = G.stages[id] || G.stages.s1, n = needs(st); await manifest(); await preload(n.models, n.tex, onP); return true; }
  loaded(id) { const st = G.stages[id]; if (!st) return false; const n = needs(st); return n.models.every((m) => has(m) || !info(m) || failed.has('m:' + m)); }
  setLook(L, keep) {
    this.look = L; const col = (h) => new THREE.Color(h); this.hemi.color.set(L.hemiSky); this.hemi.groundColor.set(L.hemiGround); this.hemi.intensity = L.hemi; this.sun.color.set(L.sun); this.sun.intensity = L.sunI; this.fill.color.set(L.hemiSky).lerp(new THREE.Color(0xffffff), 0.5); this.fill.intensity = L.fill === undefined ? 2.4 : L.fill; const d = new THREE.Vector3(...L.sunDir).normalize(); this.sun.position.copy(d).multiplyScalar(60).add(new THREE.Vector3(0, 0, -16)); this.sun.target.position.set(0, 0, -16); this.sun.shadow.intensity = L.kind === 'space' ? 1 : 0.88;
    U.uSunDir.value.copy(d); U.uFogCol.value.set(L.fog); U.uFogSun.value.set(L.fogSun); U.uFog.value.set(L.fogD[0], L.fogD[1], L.fogD[2], 1); U.uFogH.value.set(-2.1, L.fogLow || 0, 6); U.uRim.value.set(L.rim); this.fx.uSmoke.value.set(L.smoke || 0x302a2a); { const c = this.fx.uSmoke.value; this.fx.smoke = [c.r * 3 + 0.05, c.g * 3 + 0.05, c.b * 3 + 0.05]; } this.fx.uFloor.value = L.kind === 'land' || L.kind === 'tunnel' ? -2.1 : -999; this.post.look(L.post); this.post.sunDir.copy(d); if (!keep || !this.scene.environment) this.scene.environment = this.envFor(L); this.scene.environmentIntensity = L.envI;
  }
  envFor(L) {                                                    // soft studio light in the stage's colours, so metal always has something to reflect
    const key = L.env.join() + L.sunDir.join(); let e = this.envs.get(key); if (e) return e; const s = new THREE.Scene(), c = L.env.map((h) => new THREE.Color(h)), d = new THREE.Vector3(...L.sunDir).normalize();
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: c[1] }, b: { value: c[0] }, g: { value: c[2] }, s: { value: d }, sc: { value: new THREE.Color(L.sun) } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 d; uniform vec3 a, b, g, s, sc; void main(){ vec3 v = normalize(d); vec3 c = mix(b, a, smoothstep(0.0, 0.75, v.y)); c = mix(g * 0.55, c, smoothstep(-0.12, 0.08, v.y)); float k = max(dot(v, s), 0.0); c += sc * (pow(k, 60.0) * 14.0 + pow(k, 6.0) * 0.7); c += vec3(0.9, 0.95, 1.1) * smoothstep(0.9, 0.97, v.y) * 1.6; c += b * smoothstep(0.04, 0.0, abs(v.y - 0.32)) * 0.9; gl_FragColor = vec4(c, 1.0); }' });
    m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'env'; const o = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), m); s.add(o); const p = new THREE.PMREMGenerator(this.r); e = p.fromScene(s, 0.02).texture; p.dispose(); o.geometry.dispose(); m.dispose(); this.envs.set(key, e); return e;
  }
  build(stage) {
    this.clear(); this.stage = stage; const L = lookFor(stage.id); this.setLook(L); this.world = new World(this.group, stage, L, this.fx); this.obst = new Obstacles(this, stage, L); this.hero = new Hero(this); this.warm(stage);
  }
  clear() { for (const a of this.act.values()) a.dispose(); this.act.clear(); if (this.world) this.world.dispose(); if (this.obst) this.obst.dispose(); if (this.hero) this.hero.dispose(); this.world = this.obst = this.hero = null; this.fx.reset(); }
  // draw one of everything once, tiny, so no shader is compiled and no texture uploaded in the middle of a fight
  warm(stage) {
    const L = [], E = G.game.EN, seen = new Set(); const mk = (e) => { try { const a = make(this, e); if (a) { a.root.position.set((Math.random() - 0.5) * 4, 0, -14); L.push(a); } } catch (x) { console.warn('warm', e.kind, x); } };
    for (const e of stage.events) { if (E[e.e] && !seen.has(e.e)) { seen.add(e.e); mk({ t: 'enemy', kind: e.e, ph: 1, var: seen.size, hp: 5 }); } if (e.e === 'pickup' && !seen.has('p' + e.kind)) { seen.add('p' + e.kind); mk({ t: 'pickup', kind: e.kind }); } if (e.e === 'rescue' && !seen.has(e.who)) { seen.add(e.who); mk({ t: 'wing', who: e.who, ph: 0 }); } }
    mk({ t: 'enemy', boss: true, kind: 'boss', def: this.bosses[stage.boss], hp: 9 }); const g = G.game, fake = { dist: g.dist, scroll: 0, ship: g.ship || { x: 0, y: 0 }, cam: { x: 0, y: 0 }, ents: [] }; this.obst.update(fake, 0, 0); this.world.update(fake, 0.001, 0); this.fx.sprite(GLOW, 0, 0, 900, 50, CYAN); this.fx.beam(0, 0, 500, 0, 0, 900, 5, CYAN); this.bomb.visible = this.lane.visible = true; this.fx.flush(0); this.lens(); this.place(fake, 0); const w = this.r.domElement.width, h = this.r.domElement.height; void w; void h; this.draw(0); for (const a of L) a.dispose(); this.bomb.visible = this.lane.visible = false;
  }

  // ---------------------------------------------------------------- one frame
  place(g) { const c = this.cam; c.position.set(g.cam.x * K, (C.EYE + g.cam.y) * K, C.F * K); c.rotation.set(0, 0, g.cam.roll || 0); c.updateMatrixWorld(); }
  // behind the title menu nobody aims, so the camera is free: a slow chase shot with the Firebrand large on the right
  showcase(g, t) {
    const c = this.cam, v = this.view, s = g.ship, a = v.w / v.h, k = this.showK = Math.min(1, (this.showK || 0) + 0.012), e = k * k * (3 - 2 * k), side = a > 1.2 ? 1 : 0.35, sw = sin(t * 0.13), x = s.x * K, y = s.y * K, f = 0.7 / Math.max(1, 1.5 / a), n = c.near;
    c.position.set(x - (1.2 + 0.6 * sw) * side, y + 0.95 + 0.3 * sin(t * 0.17), 2.9 + 0.5 * cos(t * 0.11) + (1 - e) * 3); c.rotation.set(-0.2 - 0.06 * sin(t * 0.17), -0.16 * sw * side, -s.bank * 0.06 + 0.02 * sin(t * 0.21), 'YXZ'); const cx = -0.16 * side * a * f; c.projectionMatrix.makePerspective((-a * f + cx) * n, (a * f + cx) * n, f * n, -f * n, n, c.far); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(); this.focus.set(0.66, 0.55);
  }
  render(g, dt) {
    if (!g.ship || !g.stage) return; if (this.stage !== g.stage || this.run !== g.runNo) { this.run = g.runNo; if (this.stage !== g.stage) this.build(g.stage); else { for (const a of this.act.values()) a.dispose(); this.act.clear(); this.fx.reset(); } }
    const paused = dt <= 0; this.t += dt; const t = this.t, fx = this.fx, s = g.ship; U.uTime.value = t % 1000; U.uDist.value = g.dist * K; const sh = G.fx.shake; this.lens((Math.random() - 0.5) * sh * 1.4, (Math.random() - 0.5) * sh * 1.4); if (g.demo && G.main.mode === 'title' && !G.settings.reduced) this.showcase(g, t); else { this.showK = 0; this.cam.rotation.order = 'XYZ'; this.place(g); }
    this.world.update(g, dt, t); if (this.world.back) this.world.back.view(this.cam, g); this.obst.update(g, dt, t); this.hero.update(g, dt, t);
    const live = new Set(); for (const e of g.ents) { if (e.t === 'box' || e.t === 'ring' || e.dead) continue; let a = this.act.get(e); if (!a) { a = make(this, e); if (!a) continue; this.act.set(e, a); if (e.t === 'enemy' && !e.boss && e.z > 2400 && e.kind !== 'rock' && e.kind !== 'boulder') fx.add({ k: STAR, x: e.x, y: e.y, z: e.z - 60, life: 0.4, s0: 30, s1: 240, c: PINK, a: 0.9 }); } live.add(e); a.update(e, g, dt, t); }
    for (const [e, a] of this.act) if (!live.has(e)) { a.dispose(); this.act.delete(e); }
    this.shots(g, dt, t); this.telegraph(g); this.bombFx(g); if (!paused) fx.update(dt, g.scroll); fx.flush(g.scroll);
    // speed, damage and shock waves in the final picture
    const u = this.post.mFinal.uniforms; this.speed += ((s.boosting ? 1 : g.phase === 'intro' ? 0.7 : g.phase === 'clear' && g.phaseT > 1.6 ? 0.6 : 0) - this.speed) * (1 - Math.exp(-5 * dt)); u.speed.value = G.settings.reduced ? 0 : this.speed; u.hurt.value = G.settings.reduced ? g.hurtT * 0.6 : g.hurtT * 1.3; u.focus.value.copy(this.focus); const f = G.fx.flash; u.flash.value = Math.min(0.6, f * 0.5); if (f > 0) { const q = (G.fx.flashColor || '255,255,255').split(','); u.flashCol.value.set(q[0] / 255, q[1] / 255, q[2] / 255); }
    for (let i = 0; i < 3; i++) { const q = fx.shocks[i], w = u.shock.value[i]; if (!q || q.z < -200 || G.settings.reduced) { w.w = 0; continue; } const p = new THREE.Vector3(q.x * K, q.y * K, -q.z * K).project(this.cam), k = q.t / q.life; w.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, k * q.s * K / Math.max(1, C.F * K + q.z * K) * 0.9, q.p * (1 - k)); }
    this.draw(t); if (!paused) this.adapt(dt);
  }
  draw(t) { const w = this.world && this.world.water; if (w && !w.lava && Q.mirror) this.mirror(w); else if (w && w.u.uMir) w.u.uMir.value = 0; this.r.info.reset(); this.post.render(this.scene, this.cam, t); }
  // the water's mirror: the same scene, upside down about the surface, at half size
  mirror(w) {
    const r = this.r, cw = Math.max(8, r.domElement.width * Q.mirror | 0), ch = Math.max(8, r.domElement.height * Q.mirror | 0); if (!this.mir || this.mir.width !== cw || this.mir.height !== ch) { if (this.mir) this.mir.dispose(); this.mir = new THREE.WebGLRenderTarget(cw, ch, { type: THREE.HalfFloatType }); }
    const g = this.group, h = -2.1, hid = [w.mesh, this.world.back.mesh, this.fx.mesh, this.fx.beams, this.lane], was = hid.map((o) => o.visible), sun = this.sun.position.y; hid.forEach((o) => { o.visible = false; }); g.scale.y = -1; g.position.y = 2 * h; this.sun.position.y = -sun; const cs = this.sun.castShadow, sa = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; U.uMirror.value = 1; const hs = this.hemi.color.clone(); this.hemi.color.copy(this.hemi.groundColor); this.hemi.groundColor.copy(hs);
    r.setRenderTarget(this.mir); r.clear(); r.render(this.scene, this.cam); r.setRenderTarget(null); hid.forEach((o, i) => { o.visible = was[i]; }); g.scale.y = 1; g.position.y = 0; this.sun.position.y = sun; r.shadowMap.autoUpdate = sa; void cs; U.uMirror.value = 0; this.hemi.groundColor.copy(this.hemi.color); this.hemi.color.copy(hs); g.updateMatrixWorld(true); w.u.tMir.value = this.mir.texture; w.u.uMir.value = 1; w.u.uRes.value.set(r.domElement.width, r.domElement.height);
  }
  shots(g, dt, t) {
    const fx = this.fx, s = g.ship;
    for (const q of g.shots) { if (q.big) { fx.sprite(PLASMA, q.x, q.y, q.z, 74, CYAN, 1, t * 9); fx.sprite(GLOW, q.x, q.y, q.z, 210, CYAN, 0.9); fx.beam(q.x, q.y, Math.max(q.z - 520, 60), q.x, q.y, q.z, 46, CYAN, 0.8, 1); if (Math.random() < 0.5) fx.add({ k: SPARK, x: q.x, y: q.y, z: q.z, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, vz: 300, life: 0.3, s0: 3, s1: 1, c: CYAN, st: 0.04 }); continue; } const c = q.dmg > 1 ? HOT : CYAN, k = clamp((q.z - 80) / 500, 0, 1); for (const o of g.tier === 1 ? [-11, 11] : [-4, 4]) fx.beam(q.x + o * (1 - k * 0.6), q.y, Math.max(q.z - 260, 70), q.x + o * (1 - k * 0.6), q.y, q.z, q.dmg > 1 ? 9 : 6.5, c, 1.15, 0); fx.sprite(GLOW, q.x, q.y, q.z, 34, c, 0.6); }
    for (const q of g.eshots) { const R = q.r * 2.7, z = q.z, near = clamp(1 - (z - 60) / 900, 0, 1), dz = 0.1; fx.sprite(GLOW, q.x, q.y, z + 4, R * 2.1, PINK, 0.42); fx.sprite(PLASMA, q.x, q.y, z, R * (1 + 0.06 * sin(t * 26 + q.x)), PINK, 1, t * 5 + q.y); fx.beam(q.x - q.vx * dz, q.y - q.vy * dz, z - q.vz * dz, q.x, q.y, z, R * 0.55, PINK, 0.9, 1); if (z > 60 && near > 0.45 && Math.abs(q.x - s.x) < 170 && Math.abs(q.y - s.y) < 150) fx.sprite(RING, q.x, q.y, z - 6, R * (2.6 - 1.5 * near), [1, 0.6, 0.8], 1.6 * near, 0, 0.86); }
    for (const m of g.missiles) { if (m.age < 0) continue; fx.sprite(STAR, m.x, m.y, m.z, 62, HOT, 1, t * 8); fx.sprite(GLOW, m.x, m.y, m.z, 74, HOT, 0.9); fx.beam(m.x, m.y, Math.max(m.z - 420, 40), m.x, m.y, m.z, 13, HOT, 1, 1); if (Math.random() < dt * 90) fx.add({ k: SMOKE, x: m.x, y: m.y, z: m.z - 30, life: 0.7, s0: 9, s1: 36, c: [0.3, 0.27, 0.25], a: 0.4 }); if (Math.random() < dt * 60) fx.add({ k: FIRE, x: m.x, y: m.y, z: m.z - 20, vz: 500, life: 0.25, s0: 9, s1: 18 }); }
    for (const q of g.refl) { fx.sprite(PLASMA, q.x, q.y, q.z, 48 * q.size, CYAN, 1, t * 8); fx.sprite(GLOW, q.x, q.y, q.z, 110 * q.size, CYAN, 0.8); fx.beam(q.x, q.y, q.z - 380, q.x, q.y, q.z, 26, CYAN, 0.9, 1); }
    for (const e of g.ents) if (e.t === 'enemy' && e.chase && e.chase.state === 'chased' && !e.dead) { if (sin(t * 21 + e.ph * 9) > -0.2) fx.beam(e.x, e.y, e.z + 60, e.chase.x + e.offx * 0.12, e.chase.y, e.chase.z - 50, 7, PINK, 0.9, 0); }
    if (s.charging) for (const e of s.locks) if (!e.dead) fx.beam(s.x, s.y, 170, e.x, e.y, e.z - 40, 3.2, HOT, 0.7, 2);
  }
  telegraph(g) { const b = g.boss, l = this.lane, on = b && b.tele; l.visible = !!on; if (!on) return; const s = b.tele.side; l.scale.x = s; l.position.set(s < 0 ? 0.6 : -0.6, -1.98, 0); l.material.uniforms.uA.value = clamp(b.tele.t * 3, 0, 1) * (b.atk && b.atk.t > 1.6 ? 0.3 : 1); }
  bombFx(g) { const b = g.bombFx, m = this.bomb; m.visible = !!b; if (!b) { this.bombOn = 0; return; } const k = b.t / 0.7; m.position.set(b.x * K, b.y * K, -(200 + k * 900) * K); m.scale.setScalar(0.6 + 22 * (1 - Math.pow(1 - k, 2.4))); m.material.uniforms.uK.value = k; if (!this.bombOn) { this.bombOn = 1; this.fx.shock(b.x, b.y, 300, 900, 1.4, 0.8); this.fx.light(b.x, b.y, 500, [1, 0.7, 0.35], 900, 0.7, 60); for (let i = 0; i < 26 * Q.parts; i++) { const a = Math.random() * 6.28, v = 500 + Math.random() * 900; this.fx.add({ k: FIRE, x: b.x + cos(a) * 60, y: b.y + sin(a) * 40, z: 260 + Math.random() * 500, vx: cos(a) * v, vy: sin(a) * v * 0.6, vz: 500 + Math.random() * 900, life: 0.5 + Math.random() * 0.5, s0: 60, s1: 210, drag: 2 }); } } }
  adapt(dt) {
    if (this.fixed) return;                                          // tests pin the resolution
    const max = Math.min(window.devicePixelRatio || 1, Q.pr), a = this.pace.tick(dt, this.pr, max, Q.mode === 'auto', Q.name === 'low'); if (!a) return; if (a.pr) { this.pr = a.pr; this.resize(this.view); } else if (a === 'down') { if (stepDown()) this.applyQ(); } else if (a === 'keep') keepStep(); else if (a === 'undo') { stepBack(); this.applyQ(); }
  }
  stats() { return { q: Q.name, pr: this.pr, calls: this.r.info.render.calls, tris: this.r.info.render.triangles, ms: +this.pace.ms.toFixed(1), parts: this.fx.p.length, actors: this.act.size }; }
}

// ---------------------------------------------------------------- switch the game over to this picture
G.start3d = async function (canvas, onP) {
  const R = new Renderer3D(canvas); let on = true, t0 = 0; const beat = (t) => { if (!on) return; if (t0) R.pace.rest((t - t0) / 1000); t0 = t; requestAnimationFrame(beat); }; requestAnimationFrame(beat); await R.load('s1', onP); on = false; if (!model('firebrand') && !/[?&]dev=1/.test(location.search)) throw new Error('models missing'); G.r3d = R; return R;
};
window.dispatchEvent(new Event('sf3d'));
