// Every moving thing: reads the game's entities, poses the models. No game rules live here.
import * as THREE from '../../lib/three.module.min.js';
import { Body } from './rig.js';
import { has } from './assets.js';
import { GLOW, FIRE, SMOKE, SPARK, RING, STAR, PLASMA, EMBER, plume, bubble, rgb } from './fx3d.js';
import { hash } from './world.js';
import { U } from './mat.js';
import { Q } from './quality.js';

const K = 0.01, sin = Math.sin, cos = Math.cos, PI = Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, ez = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), R = (a, b) => a + Math.random() * (b - a);
const HOT = [1, 0.5, 0.16], CYAN = [0.22, 0.72, 1], PINK = [1, 0.16, 0.6], GOLD = [1, 0.7, 0.2], RED = [1, 0.14, 0.08], GREEN = [0.3, 1, 0.5], WHITE = [1, 1, 1];
const put = (o, x, y, z) => o.position.set(x * K, y * K, -z * K);
const VEC = new THREE.Vector3();
// a point of the model in game units
const at = (body, x, y, z) => { VEC.set(x, y - (body.mid || 0), z).applyMatrix4(body.root.matrixWorld); return [VEC.x / K, VEC.y / K, -VEC.z / K]; };

class Actor {
  constructor(S, id, opts) { this.S = S; this.fx = S.fx; this.body = new Body(id, opts); this.root = this.body.root; S.group.add(this.root); this.extra = []; this.t = 0; this.jolt = 0; }
  add(o) { this.root.add(o); this.extra.push(o); return o; }
  common(e, dt, far = 3200) {                                    // flash on hits, fade in at the horizon, char when badly hurt
    this.t += dt; this.root.visible = true; put(this.root, e.x, e.y, e.z); const f = e.flash > 0 ? 0.9 : 0; this.fl = Math.max(f, (this.fl || 0) - dt * 9); this.body.set('uFlash', this.fl * (e.boss ? 0.16 : 0.5)); if (f) this.jolt = 1; this.jolt = Math.max(0, this.jolt - dt * 7); this.body.set('uFade', clamp((far - e.z) / 420, 0, 1));
    const m = e.maxHp || (this.hp0 = this.hp0 || e.hp); if (m < 5000 && m > 1) this.body.set('uChar', clamp(0.62 - e.hp / m, 0, 0.5) * 0.9);
  }
  dispose() { this.S.group.remove(this.root); this.body.dispose(); for (const o of this.extra) if (o.material && o.material.isShaderMaterial) o.material.dispose(); }
}

// ================================================================ Cinder Squadron
class Craft extends Actor {
  constructor(S, id, col) {
    super(S, id, { glow: 4, rim: 0.7 }); const X = this.body.x; this.eng = X.eng || [[-0.36, 0, -0.7], [0.36, 0, -0.7]]; this.er = X.er || 0.12; this.in = new THREE.Group(); this.in.rotation.y = PI; this.flames = []; this.noz = [];
    // the model faces +z; the squadron flies away from the camera
    const kids = this.root.children.slice(); for (const k of kids) this.in.add(k); this.root.add(this.in);
    for (const p of this.eng) { const f = plume(col); f.position.set(p[0], p[1] - this.body.mid, p[2]); this.in.add(f); this.extra.push(f); this.flames.push(f); if (has('nozzle')) { const n = new Body('nozzle', { glow: 5 }), pt = n.parts.petal; n.root.position.set(p[0], p[1] - this.body.mid, p[2]); n.root.scale.setScalar(this.er / 0.12); this.in.add(n.root); this.noz.push(n); n.pet = []; if (pt) { n.hull.remove(pt); for (let k = 0; k < 8; k++) { const h = new THREE.Group(), q = new THREE.Mesh(pt.geometry, pt.material); h.rotation.z = k / 8 * 2 * PI; q.position.set(0, 0.132, -0.12); q.castShadow = true; h.add(q); n.root.add(h); n.pet.push(q); } } } }
    this.col = rgb(col); this.pw = 0.4; this.hist = []; this.tips = X.tips || [[-0.85, 0, -0.25], [0.85, 0, -0.25]];
  }
  world(p) { VEC.set(-p[0], p[1] - (this.body.mid || 0), -p[2]).applyMatrix4(this.root.matrixWorld); return [VEC.x / K, VEC.y / K, -VEC.z / K]; }
  engines(pow, dt, t) {
    this.pw = damp(this.pw, pow, 7, dt); const w = this.pw, r = this.er;
    this.flames.forEach((f, i) => { const j = 1 + sin(t * 61 + i * 2) * 0.05 + sin(t * 37 + i) * 0.05; f.scale.set(r * (0.86 + w * 0.12), r * (0.86 + w * 0.12), r * (3.0 + w * 9) * j); f.userData.pow.value = w; });
    for (const n of this.noz) { const o = lerp(0.42, -0.16, w); for (const q of n.pet) q.rotation.x = -o; n.set('uGlow', 3 + w * 7); }
    for (const p of this.eng) { const q = this.world(p); this.fx.sprite(GLOW, q[0], q[1], q[2] - 8, (34 + 34 * w) * r / 0.12, this.col, 0.4 + w * 0.45); this.fx.sprite(GLOW, q[0], q[1], q[2] - 9, (13 + 5 * w) * r / 0.09, [0.75, 0.94, 1], 1.7 + w * 1.4); }
  }
  trail(g, k, scroll, dt) {                                      // vapour from the wing tips when the ship pulls hard
    const H = this.hist; H.unshift({ d: g.dist, a: this.world(this.tips[0]), b: this.world(this.tips[1]), k }); if (H.length > 16) H.pop();
    for (let i = 1; i < H.length; i++) { const p = H[i - 1], q = H[i], u = 1 - i / H.length, al = Math.min(p.k, q.k) * u * 0.6; if (al < 0.02) continue; for (const s of ['a', 'b']) this.fx.beam(q[s][0], q[s][1], q[s][2] - (g.dist - q.d), p[s][0], p[s][1], p[s][2] - (g.dist - p.d), 1.6 + 2 * (1 - u), [0.75, 0.9, 1], al, 5); }
  }
  dispose() { for (const n of this.noz) n.dispose(); super.dispose(); }
}

export class Hero extends Craft {
  constructor(S) { super(S, 'firebrand', '#37b8ff'); this.roll = this.add(bubble(0x66d8ff, 1)); this.over = this.add(bubble(0x4aa8ff, 0)); this.shots = 0; this.kick = 0; this.oz = -500; this.pitch = 0; this.flex = 0; this.fv = 0; this.guns = this.body.x.guns || [[-0.12, -0.02, 0.85], [0.12, -0.02, 0.85]]; }
  update(g, dt, t) {
    const s = g.ship, fx = this.fx, B = this.body; this.t += dt; const dead = s.dead; this.root.visible = !dead; if (dead) { this.hist.length = 0; this.oz = -400; return; }
    // where it sits: swoops in at the start, surges with boost, leaves with a flourish
    let zt = s.boosting ? 46 : s.braking ? -34 : 0, yv = 0, rx = 0, rz = 0; if (g.phase === 'intro') { const k = ez(g.phaseT / 1.35); this.oz = lerp(-470, 0, k); yv = (1 - k) * -90; rz = (1 - k) * 2.6; } else if (g.phase === 'clear' && g.phaseT > 1.4) { const k = g.phaseT - 1.4; zt = k * k * 620; yv = k * k * 46; rx = Math.min(0.35, k * 0.25); rz = ez((g.phaseT - 0.4) / 1.5) * 2 * PI; } this.oz = g.phase === 'clear' ? zt : damp(this.oz, zt, 5, dt);
    const bob = sin(t * 2.3) * 3 + sin(t * 1.3 + 1) * 2, shake = s.boosting ? 1.2 : 0; put(this.root, s.x + (Math.random() - 0.5) * shake, s.y + bob * 0.6 + yv + (Math.random() - 0.5) * shake, 60 + this.oz - this.kick * 5);
    let ang = 0, rk = 0; if (s.rollT > 0) { rk = clamp(1 - s.rollT / (s.rollDur || 0.75), 0, 1); ang = s.rollDir * ez(rk) * PI * 4; }
    this.pitch = damp(this.pitch, clamp(s.vy / 450, -1, 1), 9, dt); this.root.rotation.set(this.pitch * 0.34 + rx + (s.boosting ? -0.03 : 0), -s.bank * 0.34, -s.bank * 0.74 - ang - rz + sin(t * 1.7) * 0.015);
    // wings: a spring pulled by vertical speed and roll; tail fins steer; flaps answer the stick
    const load = -this.pitch * 0.12 + (s.boosting ? -0.05 : 0) + (rk ? 0.16 * sin(rk * PI) : 0); this.fv += ((load - this.flex) * 190 - this.fv * 13) * dt; this.flex += this.fv * dt; const sw = damp(this.sw || 0, s.boosting ? 0.17 : s.braking ? -0.1 : 0, 5, dt); this.sw = sw;
    B.b('wingL').rotation.set(0, sw, this.flex); B.b('wingR').rotation.set(0, -sw, -this.flex); B.b('finL').rotation.set(0, s.bank * 0.35, s.braking ? 0.3 : 0); B.b('finR').rotation.set(0, s.bank * 0.35, s.braking ? -0.3 : 0); B.b('noseL').position.z = B.b('noseR').position.z = -this.kick * 0.03;
    this.root.updateMatrixWorld(true); const pow = g.phase === 'intro' ? 1 : s.boosting ? 1 : s.braking ? 0.08 : 0.4 + clamp(g.speed - 1, 0, 1) * 0.5; this.engines(pow, dt, t); this.trail(g, clamp(Math.abs(s.bank) * 0.9 + (s.rollT > 0 ? 1 : 0) + (s.boosting ? 0.7 : 0) - 0.25, 0, 1), g.scroll, dt);
    if (s.boosting) for (const p of this.eng) { const q = this.world(p); if (Math.random() < dt * 60) fx.add({ k: SPARK, x: q[0], y: q[1], z: q[2] - 40, vx: R(-60, 60), vy: R(-60, 60), vz: -R(200, 500), life: 0.3, s0: 2, s1: 0.6, c: CYAN, st: 0.05 }); }
    // guns
    if (g.stats.shotsFired < this.shots) this.shots = 0; if (g.stats.shotsFired > this.shots) { this.shots = g.stats.shotsFired; this.kick = 1; const c = g.tier === 3 ? HOT : CYAN; for (const p of this.guns) { const q = this.world(p); fx.add({ k: STAR, x: q[0], y: q[1], z: q[2] + 6, life: 0.07, s0: 34, s1: 20, c, a: 1.4, rot: R(0, 3), rail: 0 }); fx.add({ k: GLOW, x: q[0], y: q[1], z: q[2] + 4, life: 0.08, s0: 26, s1: 14, c, a: 1.1, rail: 0 }); } fx.light(s.x, s.y, 150, c, 9, 0.09, 7); } this.kick = Math.max(0, this.kick - dt * 14);
    // charge glow gathers between the nose prongs
    if (s.charging) { const k = s.chargeT / 1.4, q = this.world([0, 0, (this.guns[0][2] || 0.85) + 0.12]), c = k > 0.7 ? GOLD : CYAN; fx.sprite(PLASMA, q[0], q[1], q[2], 12 + 26 * k, c, 0.7 + 0.3 * k, t * 4); fx.sprite(GLOW, q[0], q[1], q[2], 50 + 80 * k, c, 0.5 + 0.5 * k); if (Math.random() < dt * 60) { const a = R(0, 6.28), r = R(60, 110); fx.add({ k: SPARK, x: q[0] + cos(a) * r, y: q[1] + sin(a) * r, z: q[2] + R(-20, 40), vx: -cos(a) * r * 4, vy: -sin(a) * r * 4, life: 0.24, s0: 1.6, s1: 2.4, c, st: 0.04, rail: 0 }); } if (k >= 0.999 && sin(t * 26) > 0.7) fx.sprite(STAR, q[0], q[1], q[2], 120, c, 0.7, 0); }
    // shields
    const rb = this.roll; rb.visible = s.rollT > 0; if (rb.visible) { const f = sin(PI * rk); rb.userData.a.value = f * 0.62; rb.scale.set(1.22, 1.05, 1.22).multiplyScalar(0.8 + 0.3 * ez(rk * 3)); rb.rotation.z = -ang * 0.4; } const ob = this.over; ob.visible = s.over > 0; if (ob.visible) { ob.userData.a.value = 0.42 + 0.14 * sin(t * 6) + (s.over < 15 ? 0.25 * (sin(t * 24) > 0 ? 1 : 0) : 0); ob.scale.set(1.25, 0.95, 1.25); }
    // damage: scorch marks, sparks, a smoking engine
    const hp = g.shield / g.maxShield; B.set('uChar', clamp(0.42 - hp, 0, 0.42) * 0.95); this.fl = Math.max(g.hurtT > 0.38 ? 1 : 0, (this.fl || 0) - dt * 5); B.set('uFlash', this.fl * 0.6); const blink = s.inv > 0 && s.rollT <= 0 && g.phase !== 'intro' && ((t * 15) | 0) % 2; B.set('uFade', blink ? 0.35 : 1);
    if (hp < 0.3 && !g.demo) { const q = this.world(this.eng[1]); if (Math.random() < dt * 26) fx.add({ k: SMOKE, x: q[0] + R(-8, 8), y: q[1] + 6, z: q[2] - 14, vx: R(-12, 12), vy: R(20, 50), vz: 240, life: 0.6, s0: 10, s1: 38, c: [0.1, 0.09, 0.09], a: 0.5 }); if (Math.random() < dt * 9) fx.burst(q[0], q[1], q[2], 4, 190, 'rgba(255,190,90,1)'); }
  }
}

export class Wingman extends Craft {
  constructor(S, who) { super(S, who === 'bram' ? 'anvil' : 'magpie', who === 'bram' ? '#5a8aff' : '#3affc0'); this.who = who; }
  update(w, g, dt, t) {
    const lost = w.state === 'lost', b = cos(w.age * 0.9 + w.ph); this.root.visible = w.z > -300; put(this.root, w.x, w.y + sin(t * 2 + w.ph) * 4, w.z); this.root.rotation.set(sin(w.age * 1.3) * -0.12 + (w.state === 'leave' ? 0.3 : 0), -b * 0.25, -b * 0.6 - (lost ? w.lostT * 6 : 0)); this.body.set('uFade', clamp((3200 - w.z) / 420, 0, 1)); this.body.set('uChar', lost ? 0.9 : clamp(0.5 - w.hp / 100, 0, 0.5)); this.root.updateMatrixWorld(true); this.engines(w.state === 'leave' ? 1 : lost ? 0.05 : 0.6, dt, t); this.trail(g, clamp(Math.abs(b) - 0.4, 0, 0.6), g.scroll, dt);
    if (lost || w.hp < 45 && w.state === 'chased') { if (Math.random() < dt * 30) this.fx.add({ k: lost ? FIRE : SMOKE, x: w.x + R(-15, 15), y: w.y, z: w.z - 40, vy: 60, vz: 420, life: 0.8, s0: 16, s1: 60, c: lost ? WHITE : [0.1, 0.09, 0.09], a: 0.7 }); }
  }
}

// ================================================================ the Gloom Armada
class Foe extends Actor {
  constructor(S, id, o = {}) { super(S, id, Object.assign({ glow: 5 }, o)); this.lastFire = 0; this.rec = 0; }
  fired(e, dt) { if (e.fire > this.lastFire + 0.2) this.rec = 1; this.lastFire = e.fire; this.rec = Math.max(0, this.rec - dt * 3.4); const warm = e.fire < 0.45 && e.z > 500 && e.z < 2300 ? 1 - Math.max(0, e.fire) / 0.45 : 0; this.warm = warm; this.body.set('uGlow', this.body.glow0 * (1 + warm * 1.6 + this.rec)); return this.rec; }
  tail(e, col, off, s = 1) { const fx = this.fx; for (const [x, y] of off) { const q = at(this.body, x, y, -this.body.size[2] * 0.45); fx.sprite(GLOW, q[0], q[1], q[2] + 10, 30 * s, col, 0.8); } }
}
const FOES = {
  fighter: class extends Foe {
    constructor(S) { super(S, 'fighter'); } update(e, g, dt, t) { this.common(e, dt); const a = e.age * 2.2 + e.ph, k = e.amp > 100 ? 1 : 0.45, r = this.root, B = this.body; const rec = this.fired(e, dt); r.rotation.set(sin(e.age * 1.7 + e.ph) * 0.14 - rec * 0.15, cos(a) * 0.3 * k, -cos(a) * 0.55 * k + this.jolt * R(-0.1, 0.1)); const w = 0.1 * sin(t * 3 + e.ph) + rec * 0.35 + (e.chase ? 0.25 : 0); B.b('wl').rotation.set(0, -w, 0); B.b('wr').rotation.set(0, w, 0); r.updateMatrixWorld(); this.fx.beam(e.x, e.y, e.z + 260, e.x, e.y, e.z + 40, 16, PINK, 0.35, 1); if (e.chase) r.rotation.y += PI; }
  },
  twin: class extends Foe {
    constructor(S) { super(S, 'twin'); } update(e, g, dt, t) { this.common(e, dt); const v = cos(e.age * 1.4 + e.ph), rec = this.fired(e, dt), B = this.body; this.root.rotation.set(sin(t * 1.1) * 0.06, v * 0.28, -v * 0.38 + this.jolt * R(-0.06, 0.06)); B.b('podL').rotation.set(sin(t * 1.9) * 0.16 - rec * 0.3, 0, 0.1 * sin(t * 1.3)); B.b('podR').rotation.set(-sin(t * 1.9) * 0.16 - rec * 0.3, 0, -0.1 * sin(t * 1.3)); B.b('podL').position.z = B.b('podR').position.z = -rec * 0.1; }
  },
  gunship: class extends Foe {
    constructor(S) { super(S, 'gunship'); } update(e, g, dt, t) { this.common(e, dt); const v = cos(e.age * 0.8), rec = this.fired(e, dt), B = this.body; this.root.rotation.set(0.05 * sin(t), v * 0.16, -v * 0.2 + this.jolt * R(-0.03, 0.03)); ['tl', 'tr', 'bl', 'br'].forEach((n, i) => { const b = B.b(n), s = i & 1 ? -1 : 1; b.rotation.set(v * 0.22 * (i < 2 ? 1 : -1) + sin(t * 1.4 + i) * 0.06, 0, s * (0.08 * sin(t * 0.9 + i) + this.warm * 0.12)); b.position.z = -rec * 0.14 * (i % 2 ? 0.7 : 1); }); this.root.updateMatrixWorld(); if (this.warm > 0.3) for (const x of [-90, -30, 30, 90]) this.fx.sprite(GLOW, e.x + x, e.y, e.z - 60, 50 * this.warm, HOT, 0.6 * this.warm); }
  },
  crystal: class extends Foe {
    constructor(S) { super(S, 'crystal', { rough: 0.6, glow: 4 }); this.op = 0; } update(e, g, dt, t) { this.common(e, dt); const rec = this.fired(e, dt), B = this.body; this.op = damp(this.op, e.burst > 0 || this.warm > 0.2 ? 1 : 0.12 + 0.12 * sin(t * 2), 8, dt); this.root.rotation.set(sin(t * 0.8) * 0.1, sin(e.rot) * 0.5, sin(e.rot * 0.6) * 0.16); for (let i = 0; i < 6; i++) { const b = B.b('c' + i), s = i < 3 ? 1 : -1, v = (i % 3) - 1; b.position.set(s * this.op * 0.16, -v * this.op * 0.12, 0); b.rotation.set(0, 0, s * (this.op * 0.45 * (v === 0 ? 0 : -v) + 0.06 * sin(t * 2.4 + i))); } this.fx.sprite(GLOW, e.x, e.y, e.z - 30, 120 + 80 * this.op, [0.2, 0.45, 1], 0.35 + 0.4 * this.op); }
  },
  tank: class extends Foe {
    constructor(S) { super(S, 'tank'); } update(e, g, dt, t) { this.common(e, dt); const rec = this.fired(e, dt), B = this.body, s = g.ship, dz = Math.max(200, e.z - 60); this.root.position.y += (sin(t * 2.6 + e.ph) * 5) * K; this.root.rotation.set(sin(t * 1.7 + e.ph) * 0.03, sin(t * 0.7 + e.ph) * 0.1, sin(t * 2.1) * 0.03); const b = B.b('turret'); b.rotation.set(-clamp(Math.atan2(s.y - e.y, dz), -0.2, 0.5) - rec * 0.18, clamp(Math.atan2(s.x - e.x, dz), -0.8, 0.8), 0); b.position.z = -rec * 0.12; if (g.stage.theme !== 'space' && Math.random() < dt * 14 && e.z < 2400) this.fx.splash(e.x + R(-80, 80), -205, e.z, 0.8); }
  },
  mine: class extends Foe {
    constructor(S) { super(S, 'mine'); } update(e, g, dt, t) { this.common(e, dt); const near = clamp((1500 - e.z) / 1200, 0, 1), B = this.body, bl = sin(t * lerp(4, 22, near)) > 0 ? 1 : 0.25; B.set('uGlow', 5 * bl * (1 + near)); this.root.rotation.set(sin(e.rot * 0.7) * 0.3, e.rot * 0.5, sin(e.rot) * 0.4); for (let i = 0; i < 6; i++) { const b = B.b('c' + i), s = i < 3 ? 1 : -1; b.rotation.set(0, 0, s * (lerp(0.05, 0.42, near) + 0.12 * sin(t * (3 + near * 8) + i * 1.1))); } this.fx.sprite(GLOW, e.x, e.y, e.z - 50, 60 + near * 70, RED, 0.5 * bl); }
  },
  rturret: class extends Foe {
    constructor(S) { super(S, 'turret'); } update(e, g, dt, t) { this.common(e, dt); this.fired(e, dt); const B = this.body, h = e.host; this.root.rotation.set(0, sin(t * 0.6 + e.ph) * 0.3, 0); B.set('uGlow', 5 + 3 * sin(t * 7 + e.ph)); this.fx.sprite(PLASMA, e.x, e.y + 26, e.z - 40, 62 + 6 * sin(t * 9 + e.ph), CYAN, 0.9, t); this.fx.sprite(GLOW, e.x, e.y + 26, e.z - 45, 170, CYAN, 0.5); if (h && !h.dead && h.shield && e.z < 3000) this.fx.beam(e.x, e.y + 30, e.z - 30, h.x + e.offx * 0.25, h.y + 60, h.z - 60, 16, CYAN, 0.9, 4); }
  },
  rock: class extends Foe {
    constructor(S, e) { super(S, e.var % 2 && has('rock2') ? 'rock2' : 'rock1', { glow: 2 }); const q = this.q = new THREE.Vector3(hash(e.ph * 3) - 0.5, hash(e.ph * 5) - 0.5, hash(e.ph * 7) - 0.5).normalize(); this.k = 0.94 + hash(e.ph) * 0.14; } update(e, g, dt) { this.common(e, dt); const r = this.root; r.quaternion.setFromAxisAngle(this.q, e.rot * 1.4 + e.ph); r.scale.setScalar(this.k * (this.body.size ? 2.1 / Math.max(...this.body.size) : 1)); }
  },
  boulder: class extends Foe {
    constructor(S, e) { super(S, 'rock3', { glow: 4 }); this.q = new THREE.Vector3(hash(e.ph * 3) - 0.5, 1, hash(e.ph * 7) - 0.5).normalize(); } update(e, g, dt) { this.common(e, dt); this.root.quaternion.setFromAxisAngle(this.q, e.rot * 0.35 + e.ph); }
  },
};

// ================================================================ bosses
class Boss extends Actor {
  constructor(S, id, o) { super(S, id, Object.assign({ glow: 5, rim: 0.7 }, o)); this.swp = 0; this.fireK = 0; this.lastN = 0; this.p2 = 0; }
  base(e, g, dt) {
    this.common(e, dt, 3300); this.body.set('uChar', e.dying ? clamp(0.3 + e.dieT * 0.28, 0, 1) : (e.phase >= 2 ? 0.17 : 0) + clamp(0.5 - e.hp / e.maxHp, 0, 0.5) * 0.12); const a = e.atk; this.kind = a ? a.k : ''; this.at = a ? a.t : 0; if (a && a.n !== this.lastN && a.n > 0) this.fireK = 1; this.lastN = a ? a.n : 0; this.fireK = Math.max(0, this.fireK - dt * 3.2); this.p2 = damp(this.p2, e.phase >= 2 ? 1 : 0, 2, dt);
    // swipe: 0..1 wind-up, then the lunge
    this.side = a ? a.side : 1; this.wind = this.kind === 'swipe' ? (this.at < 1.1 ? ez(this.at / 1.0) : this.at < 1.7 ? 1 - ez((this.at - 1.1) / 0.3) : 0) : 0; this.lunge = this.kind === 'swipe' && this.at > 1.1 ? (this.at < 1.7 ? ez((this.at - 1.1) / 0.3) : 1 - ez((this.at - 1.7) / 0.6)) : 0; this.die = e.dying ? e.dieT : 0; this.body.set('uGlow', this.body.glow0 * (1 + this.fireK * 1.5 + this.p2 * 0.6) * (e.dying ? 0.6 + 0.4 * sin(this.t * 40) : 1)); const sx = e.dying ? 1 : this.jolt * 0.35; this.root.position.x += R(-1, 1) * sx * 0.03 + (e.dying ? R(-0.05, 0.05) : 0);
    if (e.phase >= 2 && Math.random() < dt * 9) this.fx.add({ k: SMOKE, x: e.x + R(-0.7, 0.7) * e.def.rx, y: e.y + R(0, 0.7) * e.def.ry, z: e.z - 60, vy: 130, vx: R(-30, 30), rail: 0, life: 1.3, s0: 30, s1: 130, c: [0.09, 0.08, 0.08], a: 0.45 }); if (e.dying && Math.random() < dt * 26) this.fx.add({ k: FIRE, x: e.x + R(-0.8, 0.8) * e.def.rx, y: e.y + R(-0.7, 0.8) * e.def.ry, z: e.z - R(0, 120), vy: 120, rail: 0, life: 0.9, s0: 50, s1: 150 });
  }
  muzzle(x, y, z, s, c) { const f = this.fx; f.add({ k: GLOW, x, y, z, life: 0.2, s0: 130 * s, s1: 60 * s, c, a: 1.2, rail: 0 }); f.add({ k: STAR, x, y, z, life: 0.16, s0: 190 * s, s1: 80 * s, c, a: 1.2, rot: R(0, 3), rail: 0 }); f.light(x, y, z - 60, c, 90 * s, 0.2, 14); }
}
const legs = (B, names, t, amp, sp) => names.forEach(([n, s, p], i) => { const w = t * sp + p; B.b(n).rotation.set(sin(w) * amp * 0.5, 0, s * Math.max(0, cos(w)) * amp); });
const BOSS = {
  bulwark: class extends Boss {
    constructor(S) { super(S, 'bulwark'); } update(e, g, dt, t) {
      this.base(e, g, dt); const B = this.body, s = this.side, W = this.wind, L = this.lunge, v = cos(e.age * 0.6); this.root.rotation.set(-0.04 + this.fireK * 0.05 + W * 0.1 - L * 0.22, v * 0.1 + (W - L) * s * 0.12, -v * 0.03 + (e.dying ? this.die * 0.06 : 0)); this.root.position.y += (sin(t * 2.1) * 6 - (e.dying ? 0 : 0)) * K; legs(B, [['l0', 1, 0], ['l1', 1, 2.1], ['l2', 1, 4.2], ['r0', -1, 3.1], ['r1', -1, 5.2], ['r2', -1, 1.0]], t, 0.2, e.state === 'enter' ? 7 : 3.6);
      for (const [n, q] of [['L', 1], ['R', -1]]) { const hit = q === s ? 1 : 0, idle = sin(t * 1.4 + q) * 0.07; B.b('arm' + n).rotation.set(-W * hit * 0.95 + L * hit * 0.55 - this.fireK * 0.12 + idle, q * (hit * (W * 0.35 - L * 0.55) + 0.05), q * (0.05 * sin(t * 1.1) + W * hit * 0.3)); B.b('pin' + n).rotation.set(0.12 + 0.12 * sin(t * 2.6 + q) + W * hit * 0.42 - L * hit * 0.25, 0, 0); }
      const [fx_, fy, fz] = this.body.x.core || [0, 3.3, 1.6], q = at(B, fx_, fy, fz), heat = 0.5 + this.p2 * 0.7 + this.fireK; this.fx.sprite(GLOW, q[0], q[1], q[2] - 10, 170 + 60 * heat + sin(t * 13) * 8, HOT, 0.4 + 0.35 * heat); if (Math.random() < dt * (12 + 26 * this.p2 + (this.kind === 'inferno' ? 60 : 0))) this.fx.add({ k: FIRE, x: q[0] + R(-50, 50), y: q[1] + R(-30, 30), z: q[2] - 20, vx: R(-40, 40), vy: R(40, 170), vz: this.kind === 'inferno' ? -900 : -120, rail: 0, life: 0.6, s0: 22, s1: 74 }); if (this.fireK > 0.96) this.muzzle(q[0], q[1], q[2] - 60, 1.4, HOT); if (Math.random() < dt * 8) this.fx.add({ k: SMOKE, x: e.x + R(-130, 130), y: e.y + 290, z: e.z, vy: 160, vx: 30, rail: 0, life: 2, s0: 24, s1: 130, c: [0.07, 0.06, 0.06], a: 0.5 }); }
  },
  rockjaw: class extends Boss {
    constructor(S) { super(S, 'rockjaw'); this.jaw = 0; } update(e, g, dt, t) { this.base(e, g, dt); const B = this.body, open = this.kind === 'fan' || this.kind === 'inferno' || this.kind === 'ring' ? 1 : this.kind === 'swipe' ? this.wind + this.lunge * 0.2 : this.kind === 'spawn' ? 0.9 : 0.25 + 0.15 * sin(t * 1.6); this.jaw = damp(this.jaw, open, 7, dt); const v = cos(e.age * 0.6); this.root.rotation.set(this.jaw * -0.08 + this.wind * 0.18 - this.lunge * 0.2, v * 0.22 + this.lunge * this.side * 0.3, -v * 0.12 + (this.kind === 'rain' ? sin(t * 30) * 0.02 : 0) + this.die * 0.14); B.b('jaw').rotation.set(this.jaw * 0.42, 0, 0); ['tl', 'tr', 'bl', 'br'].forEach((n, i) => B.b(n).rotation.set(v * 0.2, (i > 1 ? 0.35 : 0.05) * sin(t * 3.4 + i), sin(t + i) * 0.08)); B.b('tail').rotation.set(0, sin(t * 2.6) * 0.3 + v * 0.2, 0); const q = at(B, 0, this.body.size[1] * 0.42, this.body.size[2] * 0.3); this.fx.sprite(GLOW, q[0], q[1], q[2], 220 + this.jaw * 160, HOT, 0.3 + this.jaw * 0.6); if (this.jaw > 0.6 && Math.random() < dt * 34) this.fx.add({ k: FIRE, x: q[0] + R(-90, 90), y: q[1] + R(-40, 40), z: q[2] - 40, vz: -260, vy: R(0, 90), rail: 0, life: 0.6, s0: 26, s1: 84 }); if (this.fireK > 0.96) this.muzzle(q[0], q[1], q[2] - 70, 1.5, HOT); }
  },
  tidecaller: class extends Boss {
    constructor(S) { super(S, 'tidecaller'); } update(e, g, dt, t) { this.base(e, g, dt); const B = this.body, v = cos(e.age * 0.6), f = sin(t * 1.7), up = this.wind * 0.6 - this.lunge * 0.5; this.root.rotation.set(-0.12 * cos(t * 1.7) - this.lunge * 0.3, v * 0.2, -v * 0.26 + this.die * 0.1); this.root.position.y += f * 0.12; for (const [n, s] of [['L', 1], ['R', -1]]) { const k = s === this.side ? 1 : 0.4; B.b('w' + n).rotation.set(0.1 * cos(t * 1.7), 0, s * (f * 0.26 + up * k)); B.b('t' + n).rotation.set(0, 0, s * (sin(t * 1.7 - 0.8) * 0.34 + up * k * 0.7)); } for (const s of [-1, 0, 1]) { const o = (this.body.x.pod || [[1.2, 1.3, 1.6], [0, 1.1, 2.1]])[s ? 0 : 1], q = at(B, o[0] * s, o[1], o[2]), c = this.kind === 'orbs' ? 1 : 0.35, big = s ? 0.6 : 1.4; this.fx.sprite(PLASMA, q[0], q[1], q[2] - 20, (66 + 34 * this.fireK + 8 * sin(t * 6 + s)) * big, PINK, 0.35 + 0.5 * c, t * (s || 1)); this.fx.sprite(GLOW, q[0], q[1], q[2] - 30, (200 + 120 * this.fireK) * big, PINK, 0.35 + 0.4 * c); if (this.fireK > 0.96) this.muzzle(q[0], q[1], q[2] - 80, 1.1, PINK); } if (g.stage.theme === 'water' && Math.random() < dt * 22) this.fx.splash(e.x + R(-300, 300), -205, e.z - R(0, 160), 2.2); }
  },
  warden: class extends Boss {
    constructor(S) { super(S, 'warden'); } update(e, g, dt, t) { this.base(e, g, dt); const B = this.body, v = cos(e.age * 0.6), rec = this.kind === 'mortar' || this.kind === 'inferno' || this.kind === 'ring' ? this.fireK : 0; this.root.rotation.set(rec * -0.08 + this.wind * -0.12 + this.lunge * 0.16, v * 0.12, -v * 0.03 + this.die * 0.05); this.root.position.y += (Math.abs(sin(t * 3)) * 5 + this.wind * 60 - this.lunge * 20) * K; B.b('gun').position.z = -rec * 0.5; B.b('gun').rotation.set(-0.05 + 0.05 * sin(t), clamp((g.ship.x - e.x) / 1500, -0.3, 0.3), 0); legs(B, [['l0', 1, 0], ['l1', 1, 3.1], ['r0', -1, 3.1], ['r1', -1, 0]], t, 0.13, 3); const o = this.body.x.muzzle || [0, 2.2, 3], q = at(B, o[0], o[1], o[2]); this.fx.sprite(GLOW, q[0], q[1], q[2] - 10, 150 + 130 * this.fireK + 60 * this.p2, HOT, 0.5 + 0.4 * this.p2); if (rec > 0.96) { this.muzzle(q[0], q[1], q[2] - 40, 1.9, HOT); for (let i = 0; i < 5; i++) this.fx.add({ k: SMOKE, x: q[0], y: q[1], z: q[2] - 50, vx: R(-160, 160), vy: R(-20, 130), vz: -R(60, 260), rail: 0, life: 1.1, s0: 40, s1: 130, c: [0.16, 0.14, 0.13], a: 0.6 }); } for (const s of [-1, 1]) if (Math.random() < dt * 14) { const p = at(B, (this.body.x.stack || [1.8, 5.2, -0.5])[0] * s, (this.body.x.stack || [0, 5.2])[1], -0.4); this.fx.add({ k: Math.random() < 0.3 ? FIRE : SMOKE, x: p[0], y: p[1], z: p[2], vy: 210, vx: R(-20, 40), rail: 0, life: 1.7, s0: 30, s1: 150, c: [0.06, 0.05, 0.05], a: 0.6 }); } }
  },
  prism: class extends Boss {
    constructor(S) { super(S, 'prism', { rough: 0.55, glow: 4 }); this.op = 0; } update(e, g, dt, t) { this.base(e, g, dt); const B = this.body; this.op = damp(this.op, this.kind && this.kind !== 'swipe' ? 1 : this.wind * 1.4 + 0.15, 5, dt); this.root.rotation.set(sin(t * 0.7) * 0.08 - this.lunge * 0.4, sin(t * 0.5) * 0.4 + this.lunge * this.side * 0.6, sin(t * 0.33) * 0.12 + this.die * 0.3); this.root.position.y += sin(t * 1.2) * 0.12; for (let i = 0; i < 8; i++) { const b = B.b('b' + i), q = B.rest ? B.rest['b' + i] : [1, 0, 0], a = Math.atan2(q[1] - B.size[1] * 0.5, q[0]), o = this.op * 0.55 + 0.1 * sin(t * 2 + i) + this.die * 0.5; b.position.set(cos(a) * o, sin(a) * o, this.op * 0.25 * sin(t * 3 + i * 2)); b.rotation.set(0, 0, this.op * 0.22 * sin(t * 1.5 + i)); } const c = this.p2 > 0.5 ? PINK : [0.25, 0.6, 1]; this.fx.sprite(GLOW, e.x, e.y, e.z - 60, 360 + 120 * this.fireK, c, 0.14 + 0.16 * this.op); if (this.fireK > 0.96) { this.muzzle(e.x, e.y, e.z - 160, 1.6, PINK); this.fx.add({ k: RING, x: e.x, y: e.y, z: e.z - 120, life: 0.5, s0: 90, s1: 520, c: PINK, rail: 0 }); } if (Math.random() < dt * 9 * (1 + this.p2 * 2)) this.fx.add({ k: STAR, x: e.x + R(-230, 230), y: e.y + R(-280, 280), z: e.z - 90, life: 0.4, s0: 10, s1: 70, c: [0.6, 0.85, 1], rail: 0 }); }
  },
  talon: class extends Boss {
    constructor(S) { super(S, 'talon', { glow: 7 }); this.fl2 = []; for (const p of this.body.x.eng || [[-0.6, 0, -2], [0.6, 0, -2]]) { const f = plume('#ff4a28'); f.position.set(p[0], p[1] - this.body.mid, p[2]); f.scale.set(0.22, 0.22, 1.4); this.add(f); this.fl2.push(f); } } update(e, g, dt, t) { this.base(e, g, dt); const B = this.body, v = cos(e.age * 0.6), sp = this.kind === 'fan' ? this.at : 0; this.root.rotation.set(0.5 + sin(t * 1.9) * 0.08 + this.wind * 0.35 - this.lunge * 0.45, v * 0.26 - this.lunge * this.side * 0.4, -v * 0.42 + (this.kind === 'swipe' ? this.side * ez(this.at / 1.5) * 2 * PI : 0) + this.die * 2.2 + sin(t * 2.7) * 0.05); const sw = this.lunge * 0.3 + this.wind * -0.25 + 0.05 * sin(t * 2); B.b('wingL').rotation.set(0, sw, -0.06 - this.wind * 0.15); B.b('wingR').rotation.set(0, -sw, 0.06 + this.wind * 0.15); for (const f of this.fl2) { const p = 0.5 + this.lunge + this.p2 * 0.4; f.scale.z = 1.3 + p * 1.6 + R(-0.1, 0.1); f.userData.pow.value = Math.min(1, p); } const q = at(B, 0, this.body.size[1] * 0.35, this.body.size[2] * 0.5); if (this.fireK > 0.96) this.muzzle(q[0], q[1], q[2] - 20, 1.2, RED); this.fx.sprite(GLOW, e.x, e.y, e.z + 60, 420, RED, 0.35); }
  },
  queen: class extends Boss {
    constructor(S) { super(S, 'queen', { glow: 6 }); this.body.hull.position.z = -3.3; this.sh = this.add(bubble(0x58b8ff, 0)); this.sh.position.z = -2.4; this.sa = 0; } update(e, g, dt, t) { this.base(e, g, dt); const B = this.body, v = cos(e.age * 0.6); this.root.rotation.set(0.03 * sin(t * 0.5) - this.lunge * 0.12, v * 0.06, -v * 0.03 + this.die * 0.08); this.sa = damp(this.sa, e.shield ? 1 : 0, 4, dt); this.sh.visible = this.sa > 0.02; this.sh.userData.a.value = this.sa * (0.34 + 0.05 * sin(t * 3) + this.jolt * 0.9); this.sh.scale.set(9.4, 6.3, 9); if (this.fireK > 0.96) for (let i = 0; i < 3; i++) this.muzzle(e.x + R(-520, 520), e.y + R(-80, 60), e.z - 220, 0.9, PINK); if (Math.random() < dt * 5) this.fx.add({ k: SPARK, x: e.x + R(-600, 600), y: e.y - 60, z: e.z - 180, vz: -R(300, 900), vx: R(-60, 60), rail: 0, life: 0.6, s0: 4, s1: 1, c: PINK, st: 0.06 }); }
  },
  gatewyrm: class extends Boss {
    constructor(S) { super(S, 'wyrmhead', { glow: 7 }); this.seg = []; const core = new THREE.CylinderGeometry(0.86, 0.86, 0.98, 18).rotateX(PI / 2), cm = new THREE.MeshStandardMaterial({ color: 0x14161f, roughness: 0.45, metalness: 0.8, emissive: 0xff2a90, emissiveIntensity: 0.12 }); this.core = [core, cm]; for (let i = 0; i < 26; i++) { const b = new Body('wyrmseg', { glow: 5 }), c = new THREE.Mesh(core, cm); c.position.y = -0.06; b.hull.add(c); c.position.y += b.mid; S.group.add(b.root); this.seg.push(b); } this.rings = []; for (let i = 0; i < 3 && has('ringgate'); i++) { const b = new Body('ringgate', { glow: 5 }); S.group.add(b.root); this.rings.push(b); } this.jaw = 0; this.path = []; }
    pos(i, e, t) { const u = i * 0.27, k = this.coil; return [e.x + (sin(t * 1.15 - u) * (90 + i * 34) - sin(t * 1.15) * 90) * k + (cos(u * 0.8 + t * 0.2) - 1) * i * 7, e.y - 95 * Math.exp(-i * 0.5) + (cos(t * 0.95 - u * 1.12) * (60 + i * 22) - cos(t * 0.95) * 60) * k - i * 3, e.z + 110 + i * 88]; }
    update(e, g, dt, t) {
      this.base(e, g, dt); this.coil = damp(this.coil || 1, this.kind === 'swipe' ? 0.35 : 1 + this.p2 * 0.25, 3, dt); const op = this.kind === 'swipe' ? this.wind + this.lunge : this.kind ? 0.55 + this.fireK * 0.45 : 0.18 + 0.12 * sin(t * 2.2); this.jaw = damp(this.jaw, op, 9, dt); const s = g.ship, dz = Math.max(300, e.z - 60), B = this.body; this.root.rotation.set(clamp(-(s.y - e.y) / dz, -0.4, 0.4) - this.jaw * 0.12, clamp((s.x - e.x) / dz, -0.6, 0.6), sin(t * 1.15) * -0.25 + this.die * 0.8); this.root.scale.setScalar(1.22); B.b('jaw').rotation.set((this.jaw - 0.4) * 0.5, 0, 0);
      const fade = clamp((3300 - e.z) / 420, 0, 1); let prev = [e.x, e.y, e.z]; this.at_ = []; this.seg.forEach((b, i) => { let p = this.pos(i, e, t); { const q = i ? prev : [e.x, e.y - 60, e.z + 40], dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], l = Math.hypot(dx, dy, dz) || 1, k = (i ? 84 : 90) / l; p = [q[0] + dx * k, q[1] + dy * k, q[2] + dz * k]; } this.at_[i] = p; const r = b.root, sc = i < 2 ? 0.86 + i * 0.07 : 1.02 * (1 - Math.max(0, i - 8) * 0.043), fall = e.dying ? Math.max(0, e.dieT - i * 0.07) : 0; r.visible = !(e.dying && fall > 0.9); put(r, p[0], p[1] - fall * 120, p[2]); r.lookAt((prev[0]) * K, prev[1] * K, -prev[2] * K); r.rotateZ(sin(t - i * 0.3) * 0.2); r.scale.setScalar(sc); b.set('uFade', fade); b.set('uFlash', this.fl * 0.12); b.set('uChar', e.dying ? clamp(fall, 0, 1) : e.phase >= 2 ? 0.19 : 0); b.set('uGlow', 5 * (1 + 0.8 * Math.max(0, sin(t * 6 - i * 0.7)) + this.fireK)); if (e.dying && fall > 0.85 && !b.gone) { b.gone = 1; this.fx.explosion(p[0], p[1], p[2], 1.2, 'magenta'); } prev = p; });
      this.rings.forEach((b, i) => { const p = this.at_[5 + i * 7]; b.root.scale.setScalar(1.5 - i * 0.18); put(b.root, p[0], p[1], p[2]); b.root.rotation.set(sin(t * 0.7 + i) * 0.3, cos(t * 0.6 + i) * 0.4, t * 0.6); b.set('uFade', fade); });
      const q = at(B, 0, this.body.size[1] * 0.4, this.body.size[2] * 0.2); this.fx.sprite(PLASMA, q[0], q[1], q[2], 40 + 60 * this.jaw + 30 * this.fireK, PINK, 0.4 + 0.6 * this.jaw, t); this.fx.sprite(GLOW, q[0], q[1], q[2] - 20, 150 + 230 * this.jaw, PINK, 0.3 + 0.6 * this.jaw); if (this.fireK > 0.96) this.muzzle(q[0], q[1], q[2] - 90, 1.5, PINK);
    }
    dispose() { for (const b of this.seg.concat(this.rings)) { this.S.group.remove(b.root); b.dispose(); } this.core[0].dispose(); this.core[1].dispose(); super.dispose(); }
  },
  crown: class extends Boss {
    constructor(S) { super(S, 'crown', { glow: 5 }); this.arms = []; for (let i = 0; i < 6; i++) { const b = new Body('crownclaw', { glow: 4 }); S.group.add(b.root); this.arms.push(b); } this.rings = []; for (let i = 0; i < 2 && has('ringgate'); i++) { const b = new Body('ringgate', { glow: 6 }); S.group.add(b.root); this.rings.push(b); } this.br = 0; this.sh = this.add(bubble(0xd070ff, 0)); this.broken = 0; }
    update(e, g, dt, t) {
      this.base(e, g, dt); const B = this.body, v = cos(e.age * 0.6), p3 = e.phase >= 3 ? 1 : 0, cy = 0; this.root.rotation.set(-this.lunge * 0.15, v * 0.14, -v * 0.05 + this.die * 0.25); this.sh.visible = e.phase === 1; this.sh.userData.a.value = 0.13 + this.jolt * 0.6 + 0.04 * sin(t * 4); this.sh.scale.setScalar(3.9); const fade = clamp((3300 - e.z) / 420, 0, 1);
      this.arms.forEach((b, i) => { const s = i % 2 ? -1 : 1, row = Math.floor(i / 2), a = [0.72, 0.02, -0.72][row], r = b.root, hit = s === this.side && row !== 0 ? 1 : 0, rad = 268; put(r, e.x + s * cos(a) * rad, e.y - 20 + sin(a) * rad, e.z - 120 - this.lunge * hit * 260 + this.wind * hit * 60); const idle = sin(t * 1.3 + i * 1.7) * 0.12, bend = this.wind * hit * 0.5 - this.lunge * hit * 0.4; r.rotation.set(-0.2 - this.lunge * hit * 1.15 + this.wind * hit * 0.5 + sin(t * 0.9 + i) * 0.1, 0, -s * (PI / 2 - a + idle + bend * 0.6) + (e.dying ? sin(t * 9 + i) * 0.12 : 0)); r.scale.setScalar(1.34); b.b('elbow').rotation.set(-0.25 - 0.2 * sin(t * 1.1 + i) - this.lunge * hit * 0.5, 0, s * (0.18 + 0.12 * sin(t + i * 2))); for (let k = 0; k < 3; k++) b.b('f' + k).rotation.set(0, 0, (k === 0 ? 1 : k === 1 ? -1 : 0) * (0.12 + 0.14 * sin(t * 2.2 + i) + this.wind * hit * 0.4 - this.lunge * hit * 0.3)); b.set('uFade', fade); b.set('uFlash', this.fl * 0.12); b.set('uChar', e.dying ? clamp(this.die * 0.35, 0, 1) : (e.phase - 1) * 0.1); });
      this.rings.forEach((b, i) => { b.root.visible = e.phase === 1 || this.broken < 1; if (e.phase > 1) this.broken = Math.min(1.01, this.broken + dt * 0.7); const k = this.broken; put(b.root, e.x, e.y - 10, e.z - 60); b.root.rotation.set(t * (0.7 + i * 0.3), t * (0.5 - i * 0.9), 0); b.root.scale.setScalar((2.2 + i * 0.28) * (1 + k * 1.6)); b.set('uFade', fade * (1 - k)); b.set('uGlow', 6 + k * 20); });
      const q = at(B, 0, this.body.size[1] * 0.4, this.body.size[2] * 0.42), c = 0.4 + 0.6 * p3 + this.fireK * 0.5; this.fx.sprite(PLASMA, q[0], q[1], q[2] - 10, 90 + 60 * p3 + 40 * this.fireK, PINK, 0.35 + 0.6 * p3, t); this.fx.sprite(GLOW, q[0], q[1], q[2] - 30, 260 + 200 * c, PINK, 0.16 * (1 + c)); if (this.fireK > 0.96) this.muzzle(q[0], q[1], q[2] - 80, 1.8, PINK); if (p3 && Math.random() < dt * 16) { const a = R(0, 6.28); this.fx.beam(q[0], q[1], q[2] - 20, q[0] + cos(a) * 420, q[1] + sin(a) * 420, q[2] - 60, 12, PINK, 1, 4); }
    }
    dispose() { for (const b of this.arms.concat(this.rings)) { this.S.group.remove(b.root); b.dispose(); } super.dispose(); }
  },
};

// ================================================================ pickups and rings
const PCOL = { star: GOLD, shield: [0.2, 0.55, 1], boost: [1, 0.45, 0.1], repair: GREEN, bomb: [1, 0.32, 0.1], laser: CYAN, life: GOLD };
class Pickup extends Actor {
  constructor(S, e) { super(S, 'p_' + e.kind, { glow: 2.4, rim: 0.8 }); this.c = PCOL[e.kind]; this.star = e.kind === 'star'; }
  update(e, g, dt, t) { this.t += dt; put(this.root, e.x, e.y + sin(e.age * 4) * 6, e.z); this.body.set('uFade', clamp((3200 - e.z) / 420, 0, 1)); this.root.rotation.set(0, this.star ? e.age * 3 : sin(e.age * 1.7) * 0.7, this.star ? 0 : sin(e.age * 2.3) * 0.12); this.fx.sprite(GLOW, e.x, e.y + sin(e.age * 4) * 6, e.z + 20, this.star ? 78 : 105, this.c, 0.55 + 0.15 * sin(t * 5)); if (Math.random() < dt * 3) this.fx.add({ k: STAR, x: e.x + R(-34, 34), y: e.y + R(-34, 34), z: e.z - 20, life: 0.4, s0: 6, s1: 26, c: this.c }); }
}
export class RingGate extends Actor {
  constructor(S, r) { super(S, 'ringgate', { glow: 2.2 }); this.r = r; this.pop = 0; }
  update(z, x, y, state, dt, t) { const b = this.body; this.pop = state === 1 ? Math.min(1, this.pop + dt * 2.6) : 0; put(this.root, x, y, z); this.root.rotation.z = t * 0.5; this.root.scale.setScalar(this.r / 170 * (1 + this.pop * 0.7)); b.set('uFade', clamp((9000 - z) / 900, 0, 1) * (1 - this.pop)); b.set('uGlow', state === 2 ? 0.3 : 2.2 + this.pop * 14 + sin(t * 5) * 0.4); if (state === 0 && z > -100) { this.fx.sprite(RING, x, y, z, this.r * 1.24, GOLD, 0.5, t, 0.45); if (Math.random() < dt * 5) { const a = R(0, 6.28); this.fx.add({ k: STAR, x: x + cos(a) * this.r, y: y + sin(a) * this.r, z: z - 10, life: 0.4, s0: 8, s1: 34, c: GOLD }); } } }
}

export function make(S, e) {
  if (e.t === 'pickup') return new Pickup(S, e); if (e.t === 'wing') return new Wingman(S, e.who); if (e.t !== 'enemy') return null;
  if (e.boss) { const k = Object.keys(S.bosses).find((n) => S.bosses[n] === e.def); return new (BOSS[k] || BOSS.rockjaw)(S); }
  return new (FOES[e.kind] || FOES.fighter)(S, e);
}
export { put, HOT, CYAN, PINK, GOLD, RED };
