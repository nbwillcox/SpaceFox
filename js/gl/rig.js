// Turns a loaded model into scene objects. Every actor gets its own material copies (flash, char, fade) and, when the
// model carries joints, a small axis-aligned skeleton (x right, y up, z forward) the game poses by hand every frame.
import * as THREE from '../../lib/three.module.min.js';
import { model } from './assets.js';
import { pbr, solo } from './mat.js';
const NONE = new THREE.Object3D();

export class Body {
  constructor(id, opts = {}) {
    const M = model(id); this.id = id; this.ok = !!M; this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.mats = []; this.bones = {}; this.parts = {}; this.x = M ? M.extras : {}; this.size = M ? M.meta.size : [1, 1, 1]; if (!M) return;
    // grounded models hang from their middle, because the game's positions are centres
    this.hull = new THREE.Group(); this.root.add(this.hull); let y0 = 1e9, y1 = -1e9; for (const p of M.parts) { const b = p.geo.boundingBox; y0 = Math.min(y0, b.min.y); y1 = Math.max(y1, b.max.y); } this.mid = opts.mid !== undefined ? opts.mid : y0 > -0.02 ? (y0 + y1) / 2 : 0; this.hull.position.y = -this.mid;
    const mat = new Map(), own = (m) => { let c = mat.get(m); if (!c) { c = solo(pbr(m, opts)); mat.set(m, c); this.mats.push(c); } return c; };
    let sk = null; if (M.joints) {
      const list = [], rest = {}; for (const j of M.joints) { const h = new THREE.Object3D(), b = new THREE.Bone(); b.rotation.order = 'YXZ'; b.name = j[0]; const P = j[1] ? rest[j[1]] : null; h.position.set(j[2] - (P ? P[0] : 0), j[3] - (P ? P[1] : 0), j[4] - (P ? P[2] : 0)); h.add(b); (j[1] ? this.bones[j[1]] : this.hull).add(h); this.bones[j[0]] = b; rest[j[0]] = [j[2], j[3], j[4]]; list.push(b); }
      sk = new THREE.Skeleton(list, M.inv || (M.inv = M.joints.map((j) => new THREE.Matrix4().makeTranslation(-j[2], -j[3], -j[4])))); this.rest = rest; this.sk = sk;
    }
    for (const p of M.parts) { if (/^lod/.test(p.name || '')) continue; let m; if (sk && p.geo.attributes.skinIndex) { m = new THREE.SkinnedMesh(p.geo, own(p.mat)); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.boundingSphere = p.geo.boundingSphere.clone(); m.boundingSphere.radius *= 1.6; } else m = new THREE.Mesh(p.geo, own(p.mat)); m.castShadow = opts.shadow !== false; m.receiveShadow = true; this.parts[p.name] = m; this.hull.add(m); }
    this.glow0 = opts.glow === undefined ? 2.6 : opts.glow;
  }
  b(n) { return this.bones[n] || NONE; }
  set(k, v) { for (const m of this.mats) m.userData.u[k].value = v; }
  dispose() { for (const m of this.mats) m.dispose(); if (this.sk) this.sk.dispose(); }
}
