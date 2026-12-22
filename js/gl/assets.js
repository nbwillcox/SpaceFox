// Loads textures and .glb models on demand and keeps them for the whole session. No third-party loader: the files are
// written by our own exporter (standard glTF 2.0 with KHR_mesh_quantization and WebP images), so this reads just that subset.
// If a file is missing the game falls back to its built-in procedural art for that object.
import * as THREE from '../../lib/three.module.min.js';
import { Q } from './quality.js';

const BASE = new URL('../../assets/', import.meta.url).href;
let man = null;                       // assets/manifest.json: { v, models: { id: {...} }, tex: { id: file } }
const models = new Map(), textures = new Map(), busy = new Map();
export const failed = new Set();

export async function manifest() {
  if (man) return man;
  try { const r = await fetch(BASE + 'manifest.json'); man = r.ok ? await r.json() : { v: 0, models: {}, tex: {} }; } catch (e) { man = { v: 0, models: {}, tex: {} }; }
  return man;
}
export const info = (id) => (man && man.models[id]) || null;
export const has = (id) => models.has(id);
export const model = (id) => models.get(id);
export const tex = (id) => textures.get(id) || null;

async function bitmap(blob) { return createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
function mkTex(bmp, srgb, repeat = true) {
  const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = Q.aniso; t.needsUpdate = true; t.userData.keep = true;
  return t;
}

const once = (key, fn) => { let p = busy.get(key); if (!p) { p = fn().catch((e) => { failed.add(key); console.warn('asset', key, e.message || e); }).finally(() => busy.delete(key)); busy.set(key, p); } return p; };

export function loadTex(id) {
  if (textures.has(id)) return Promise.resolve();
  const f = man && man.tex[id]; if (!f) return Promise.resolve();
  return once('t:' + id, async () => {
    const r = await fetch(BASE + f.f + '?v=' + man.v); if (!r.ok) throw new Error(r.status);
    const t = mkTex(await bitmap(await r.blob()), f.srgb !== 0, !f.clamp); if (f.clampY) t.wrapT = THREE.ClampToEdgeWrapping; textures.set(id, t);
  });
}

const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function loadModel(id) {
  if (models.has(id)) return Promise.resolve();
  const m = info(id); if (!m) return Promise.resolve();
  return once('m:' + id, async () => {
    const r = await fetch(BASE + m.f + '?v=' + man.v); if (!r.ok) throw new Error(r.status);
    models.set(id, await parse(await r.arrayBuffer(), m, id));
  });
}

async function parse(buf, meta, id) {
  const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb');
  const jl = dv.getUint32(12, true), js = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), bin = 20 + jl + 8;
  const acc = (i) => {
    const a = js.accessors[i], v = js.bufferViews[a.bufferView], T = CT[a.componentType], n = NC[a.type], off = bin + (v.byteOffset || 0) + (a.byteOffset || 0), st = v.byteStride;
    const el = T.BYTES_PER_ELEMENT * n;
    if (st && st !== el) { const ib = new THREE.InterleavedBuffer(new T(buf.slice(off, off + a.count * st)), st / T.BYTES_PER_ELEMENT); return new THREE.InterleavedBufferAttribute(ib, n, 0, !!a.normalized); }
    return new THREE.BufferAttribute(new T(buf.slice(off, off + a.count * el)), n, !!a.normalized);
  };
  const imgs = await Promise.all((js.images || []).map((im) => { const v = js.bufferViews[im.bufferView]; return bitmap(new Blob([new Uint8Array(buf, bin + (v.byteOffset || 0), v.byteLength)], { type: im.mimeType })); }));
  const mats = (js.materials || []).map((mm) => {
    const p = mm.pbrMetallicRoughness || {}, o = {};
    const get = (t, srgb) => (t ? mkTex(imgs[js.textures[t.index].source], srgb, false) : null);
    o.map = get(p.baseColorTexture, true); o.orm = get(p.metallicRoughnessTexture, false); o.normal = get(mm.normalTexture, false); o.emissive = get(mm.emissiveTexture, true); o.name = mm.name;
    return o;
  });
  // geometry per node; quantised positions are unpacked by the node transform, which is baked into `scale` / `offset` here
  const parts = [];
  js.nodes.forEach((nd) => {
    if (nd.mesh === undefined) return;
    for (const pr of js.meshes[nd.mesh].primitives) {
      const g = new THREE.BufferGeometry(), A = pr.attributes;
      const q = acc(A.POSITION), t = nd.translation || [0, 0, 0], s = nd.scale || [1, 1, 1], P = new Float32Array(q.count * 3);
      for (let i = 0; i < q.count; i++) { P[i * 3] = q.getX(i) * s[0] + t[0]; P[i * 3 + 1] = q.getY(i) * s[1] + t[1]; P[i * 3 + 2] = q.getZ(i) * s[2] + t[2]; }
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      if (A.NORMAL !== undefined) g.setAttribute('normal', acc(A.NORMAL));
      if (A.TEXCOORD_0 !== undefined) g.setAttribute('uv', acc(A.TEXCOORD_0));
      if (A.JOINTS_0 !== undefined) { g.setAttribute('skinIndex', acc(A.JOINTS_0)); g.setAttribute('skinWeight', acc(A.WEIGHTS_0)); }
      if (pr.indices !== undefined) g.setIndex(acc(pr.indices));
      g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.keep = true;
      parts.push({ name: nd.name, geo: g, mat: mats[pr.material] || null });
    }
  });
  return { id, meta, parts, joints: (js.extras && js.extras.joints) || null, extras: js.extras || {} };
}

// load everything a level needs; onProgress(0..1)
export async function preload(ids, texs, onProgress) {
  await manifest();
  const jobs = [...new Set(texs)].filter((t) => man.tex[t] && !textures.has(t)).map((t) => () => loadTex(t)).concat([...new Set(ids)].filter((i) => man.models[i] && !models.has(i)).map((i) => () => loadModel(i)));
  let done = 0; const n = jobs.length; if (!n) { onProgress && onProgress(1); return 0; }
  const run = async () => { while (jobs.length) { await jobs.shift()(); done++; onProgress && onProgress(done / n); } };
  await Promise.all([run(), run(), run(), run(), run(), run()]);
  return n;
}
// shared assets outlive a level: sessions must not dispose them
export const keep = (o) => !!(o && o.userData && o.userData.keep);
