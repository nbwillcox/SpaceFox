// Pillars, arches, barriers, bulkhead gates and warp rings come straight from the stage's event list, so they stand in the
// distance long before the game switches their collision boxes on. Sizes follow those boxes exactly.
import * as THREE from '../../lib/three.module.min.js';
import { model, has, tex } from './assets.js';
import { pbr, solo, tiled } from './mat.js';
import { RingGate } from './actors.js';

const K = 0.01, FLOOR = -210, CEIL = 430, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), KIND = { pillar: 1, arch: 1, bar: 1, gate: 1, ring: 1 };
class Build {
  constructor(S, look) { this.S = S; this.look = look; this.root = new THREE.Group(); this.mats = new Map(); this.meshes = []; S.group.add(this.root); }
  // place a model so that it fills a box given in game units (centre x, base y, start z)
  fill(id, cx, y0, z0, w, h, d, o = {}) {
    const M = model(id); if (!M) return this.box(cx, y0, z0, w, h, d); const s = M.meta.size, g = new THREE.Group(); g.position.set(cx * K, y0 * K, -(z0 + d / 2) * K); g.scale.set(w * K / s[0], h * K / s[1], d * K / s[2]); if (o.ry) g.rotation.y = o.ry;
    for (const p of M.parts) { if (/^lod/.test(p.name || '')) continue; const key = p.mat; let m = this.mats.get(key); if (!m) { m = solo(pbr(p.mat, { glow: 2.4, glowC: 0xffffff, tint: o.tint === undefined ? 0xffffff : o.tint, metal: 0.55 })); this.mats.set(key, m); } const q = new THREE.Mesh(p.geo, m); q.castShadow = q.receiveShadow = true; g.add(q); } this.root.add(g); return g;
  }
  box(cx, y0, z0, w, h, d) { const m = this.mats.get('box') || new THREE.MeshStandardMaterial({ color: 0x7a7470, roughness: 0.8 }); this.mats.set('box', m); const q = new THREE.Mesh(new THREE.BoxGeometry(w * K, h * K, d * K), m); q.position.set(cx * K, (y0 + h / 2) * K, -(z0 + d / 2) * K); this.root.add(q); return q; }
  // many copies of one part become a single instanced draw
  pack() {
    const sets = new Map(); this.root.updateMatrixWorld(true); const inv = this.root.matrixWorld.clone().invert();
    this.root.traverse((q) => { if (!q.isMesh) return; const k = q.geometry.uuid + q.material.uuid; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(q); });
    for (const L of sets.values()) { if (L.length < 3) continue; const m = new THREE.InstancedMesh(L[0].geometry, L[0].material, L.length); L.forEach((q, i) => { m.setMatrixAt(i, inv.clone().multiply(q.matrixWorld)); q.removeFromParent(); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.root.add(m); this.meshes.push(m); }
    return this;
  }
  fade(v) { for (const m of this.mats.values()) if (m.userData.u && m.userData.u.uFade) m.userData.u.uFade.value = v; }
  dispose() { this.S.group.remove(this.root); for (const m of this.mats.values()) m.dispose(); for (const m of this.meshes) m.dispose(); }
}
const make = {
  pillar(S, L, e) { const b = new Build(S, L); b.fill(L.pillar, e.x, FLOOR - 30, -e.w * 0.15, e.w * 1.35, e.h + 34, e.w * 1.6, { ry: (e.d % 7) > 3 ? Math.PI : 0 }); return b; },
  arch(S, L, e) { const b = new Build(S, L), g = e.gap, t = L.steel; b.fill('column', e.x - g / 2 - 55, FLOOR - 20, 0, 110, 400, 130, { tint: t }); b.fill('column', e.x + g / 2 + 55, FLOOR - 20, 0, 110, 400, 130, { tint: t }); b.fill('lintel', e.x, FLOOR + 380, 0, g + 220, 90, 130, { tint: t }); return b; },
  bar(S, L, e) { const b = new Build(S, L), g = e.gap, h = e.h + 20; for (const [a, c] of [[-1100, e.x - g / 2], [e.x + g / 2, 1100]]) { const n = Math.max(1, Math.round((c - a) / 220)), w = (c - a) / n; for (let i = 0; i < n; i++) { const x = a + w * (i + 0.5); if (Math.abs(x) < 1000) b.fill('barrier', x, FLOOR - 20, 0, w, h, 90, { tint: L.steel }); } } return b; },
  gate(S, L, e) {
    const b = new Build(S, L), x0 = e.x - e.w / 2, x1 = e.x + e.w / 2, y0 = e.y - e.h / 2, y1 = e.y + e.h / 2, X = 740, bot = FLOOR - 20, t = L.steel;
    const tile = (a, c, p, q) => { const n = Math.max(1, Math.round((c - a) / 190)), m = Math.max(1, Math.round((q - p) / 190)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) b.fill('gatepanel', a + (c - a) * (i + 0.5) / n, p + (q - p) * j / m, 8, (c - a) / n, (q - p) / m, 96, { tint: L.hullTint }); };
    tile(-X, x0, bot, CEIL); tile(x1, X, bot, CEIL); tile(x0, x1, bot, y0); tile(x0, x1, y1, CEIL);
    const edge = (cx, cy, len, rot) => { const n = Math.max(1, Math.round(len / 100)), M = model('gatelamp'); if (!M) return; for (let i = 0; i < n; i++) { const g = b.fill('gatelamp', 0, 0, 0, len / n, 34, 128, { tint: t }), o = (i + 0.5) / n * len - len / 2; g.rotation.z = rot; g.position.set((cx + Math.cos(rot) * o) * K, (cy + Math.sin(rot) * o) * K, -56 * K); } };
    edge(e.x, y0 - 32, e.w + 60, 0); edge(e.x, y1 + 32, e.w + 60, Math.PI); edge(x0 - 32, e.y, e.h + 4, -Math.PI / 2); edge(x1 + 32, e.y, e.h + 4, Math.PI / 2); return b.pack();
  },
};
export class Obstacles {
  constructor(S, stage, look) { this.S = S; this.st = stage; this.look = look; this.live = new Map(); this.i0 = 0; }
  update(g, dt, t) {
    const ev = this.st.events, d = g.dist, L = this.look, far = L.kind === 'tunnel' ? 6200 : 9500; if (d < this.last) this.i0 = 0; this.last = d; while (this.i0 < ev.length && ev[this.i0].d < d - 900) this.i0++;
    for (let i = this.i0; i < ev.length && ev[i].d < d + far; i++) { const e = ev[i]; if (!KIND[e.e] || this.live.has(i)) continue; if (g.clearA !== undefined && e.d > g.clearA && e.d < g.clearB) continue; this.live.set(i, { e, o: e.e === 'ring' ? new RingGate(this.S, e.r || 170) : make[e.e](this.S, L, e) }); }
    const st = new Map(); for (const r of g.ents) if (r.t === 'ring' && r.ev !== undefined) st.set(r.ev, r.state);
    for (const [i, v] of this.live) { const z = v.e.d - d; if (z < -640 || z > far + 200 || (g.clearA !== undefined && v.e.d > g.clearA && v.e.d < g.clearB)) { v.o.dispose(); this.live.delete(i); continue; } if (v.e.e === 'ring') { if (st.has(i)) v.s = st.get(i); v.o.update(z, v.e.x, v.e.y, v.s || 0, dt, t); } else { v.o.root.position.z = -z * K; v.o.fade(clamp((far - z) / 900, 0, 1)); } }
  }
  dispose() { for (const v of this.live.values()) v.o.dispose(); this.live.clear(); }
}
