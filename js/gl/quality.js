// Graphics levels. 'auto' starts high on a strong GPU and steps down on its own when frames get slow (see pace.js).
const KEY = 'spacefox.autoq';
export const LEVELS_Q = {
  high: { name: 'high', msaa: 4, fxaa: false, bloom: true, ao: true, rays: true, shadow: 2048, lights: 3, mirror: 0.5, pr: 1.5, far: 1, parts: 1, scatter: 1, aniso: 8 },
  medium: { name: 'medium', msaa: 0, fxaa: true, bloom: true, ao: false, rays: true, shadow: 1024, lights: 2, mirror: 0, pr: 1.25, far: 0.8, parts: 0.75, scatter: 0.75, aniso: 4 },
  low: { name: 'low', msaa: 0, fxaa: true, bloom: true, ao: false, rays: false, shadow: 0, lights: 1, mirror: 0, pr: 1, far: 0.6, parts: 0.45, scatter: 0.5, aniso: 2 },
};
export const Q = Object.assign({ mode: 'auto' }, LEVELS_Q.high);
let before = null;
export function setQuality(mode, renderer) {
  Q.mode = LEVELS_Q[mode] ? mode : 'auto'; before = null; let n = Q.mode;
  if (n === 'auto') { n = 'high'; try { const s = localStorage.getItem(KEY); if (s && LEVELS_Q[s]) n = s; else if (renderer && weakGpu(renderer)) n = 'medium'; } catch (e) { /* storage blocked */ } }
  Object.assign(Q, LEVELS_Q[n]); return Q;
}
export function stepDown() { if (Q.mode !== 'auto') return false; const n = Q.name === 'high' ? 'medium' : Q.name === 'medium' ? 'low' : null; if (!n) return false; before = before || Q.name; Object.assign(Q, LEVELS_Q[n]); return true; }
export function keepStep() { if (Q.mode !== 'auto') return; before = null; try { localStorage.setItem(KEY, Q.name); } catch (e) { /* storage blocked */ } }
export function stepBack() { if (Q.mode === 'auto' && before) Object.assign(Q, LEVELS_Q[before]); before = null; }
function weakGpu(r) {
  const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), s = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : '';
  return /intel|uhd|iris|mali|adreno|apple gpu|swiftshader|llvmpipe|microsoft basic|radeon\(tm\) graphics|vega \d+ graphics/i.test(s) && !/arc\(tm\) [ab]\d/i.test(s);
}
