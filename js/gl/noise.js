// one small tiling noise picture shared by fire, smoke, clouds, water and plumes
import * as THREE from '../../lib/three.module.min.js';
let _n = null;
export function noiseTex() {
  if (_n) return _n; const N = 256, H = THREE.DataUtils.toHalfFloat, d = new Uint16Array(N * N * 4), one = H(1), h = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const field = (seed) => {
    const a = new Float32Array(N * N); let amp = 0.5;
    for (const p of [4, 8, 16, 32]) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * p, v = y / N * p, i = Math.floor(u), j = Math.floor(v); let f = u - i, g = v - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const q = (s, t) => h((i + s) % p, (j + t) % p, p + seed); a[y * N + x] += amp * ((q(0, 0) * (1 - f) + q(1, 0) * f) * (1 - g) + (q(0, 1) * (1 - f) + q(1, 1) * f) * g); } amp *= 0.55; }
    let lo = 9, hi = -9; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) / (hi - lo); return a;
  };
  const A = field(0), B = field(50), C = field(90); for (let i = 0; i < N * N; i++) { d[i * 4] = H(A[i]); d[i * 4 + 1] = H(B[i]); d[i * 4 + 2] = H(C[i]); d[i * 4 + 3] = one; }
  _n = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType); _n.wrapS = _n.wrapT = THREE.RepeatWrapping; _n.magFilter = THREE.LinearFilter; _n.minFilter = THREE.LinearMipmapLinearFilter; _n.generateMipmaps = true; _n.needsUpdate = true; return _n;
}
