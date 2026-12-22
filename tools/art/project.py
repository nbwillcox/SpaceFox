"""Sharpen a baked texture by projecting the four painted views back onto the model (perspective rig of the generator)."""
import os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
F = 0.5 / np.tan(np.radians(10)); D = 1.1 * F
AZ = {'front': 0.0, 'left': 90.0, 'back': 180.0, 'right': 270.0}


def _spans(U, I, size, grow):
    """every (triangle, pixel) pair inside the triangles' boxes, in chunks"""
    T = U[I]; x0 = np.maximum(np.floor(T[..., 0].min(1)).astype(int) - grow, 0); y0 = np.maximum(np.floor(T[..., 1].min(1)).astype(int) - grow, 0); x1 = np.minimum(np.ceil(T[..., 0].max(1)).astype(int) + grow, size - 1); y1 = np.minimum(np.ceil(T[..., 1].max(1)).astype(int) + grow, size - 1)
    w, h = np.maximum(x1 - x0 + 1, 0), np.maximum(y1 - y0 + 1, 0); n = w * h; c = np.cumsum(n); i = 0
    while i < len(I):
        j = max(i + 1, int(np.searchsorted(c, (c[i - 1] if i else 0) + 4000000))); k = np.repeat(np.arange(i, j), n[i:j]); o = np.arange(len(k)) - np.repeat(c[i:j] - n[i:j] - (c[i - 1] if i else 0), n[i:j]); yield k, x0[k] + o % np.maximum(w[k], 1), y0[k] + o // np.maximum(w[k], 1); i = j


def _bary(T, X, Y):
    a, b, c = T[:, 0], T[:, 1], T[:, 2]; d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1]); d = np.where(np.abs(d) < 1e-9, np.inf, d)
    w1 = ((X - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (Y - a[:, 1])) / d; w2 = ((b[:, 0] - a[:, 0]) * (Y - a[:, 1]) - (X - a[:, 0]) * (b[:, 1] - a[:, 1])) / d; return 1 - w1 - w2, w1, w2, d


def raster(uv, I, attrs, size):
    """interpolate vertex attributes over the uv atlas. attrs: (n,k). returns (size,size,k), mask"""
    out = np.zeros((size, size, attrs.shape[1]), np.float32); mk = np.zeros((size, size), bool); U = uv * size - 0.5
    for k, X, Y in _spans(U, I, size, 1):
        w0, w1, w2, d = _bary(U[I[k]], X, Y); e = 0.6 / np.maximum(np.sqrt(np.abs(d)), 1); ok = np.isfinite(d) & (w0 >= -e) & (w1 >= -e) & (w2 >= -e); t = I[k[ok]]
        out[Y[ok], X[ok]] = w0[ok][:, None] * attrs[t[:, 0]] + w1[ok][:, None] * attrs[t[:, 1]] + w2[ok][:, None] * attrs[t[:, 2]]; mk[Y[ok], X[ok]] = True
    return out, mk


def cam(P, az):
    """image x,y in 0..1 and depth for points P (y up, front +z)"""
    a = np.radians(az); c, s = np.cos(a), np.sin(a); x = P[:, 0] * c - P[:, 2] * s; z = P[:, 0] * s + P[:, 2] * c
    return 0.5 + x * F / (D - z), 0.5 - P[:, 1] * F / (D - z), D - z


def depth_map(P, I, az, n=512):
    u, v, d = cam(P, az); Z = np.full((n, n), 1e9, np.float32); uvw = np.stack([u, v], 1); z, m = raster_min(uvw, I, d, n, Z); return z


def raster_min(uv, I, d, size, Z):
    U = uv * size - 0.5
    for k, X, Y in _spans(U, I, size, 0):
        w0, w1, w2, q = _bary(U[I[k]], X, Y); ok = np.isfinite(q) & (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02); t = I[k[ok]]; np.minimum.at(Z, (Y[ok], X[ok]), (w0[ok] * d[t[:, 0]] + w1[ok] * d[t[:, 1]] + w2[ok] * d[t[:, 2]]).astype(np.float32))
    return Z, None


def fit_shift(im_mask, P, I, az):
    """small image-space scale / shift so the model's outline matches the painted outline"""
    u, v, _ = cam(P, az); ys, xs = np.where(im_mask); n = im_mask.shape[0]; bx = (xs.min() / n, (xs.max() + 1) / n, ys.min() / n, (ys.max() + 1) / n); mx = (u.min(), u.max(), v.min(), v.max()); sx = (bx[1] - bx[0]) / (mx[1] - mx[0]); sy = (bx[3] - bx[2]) / (mx[3] - mx[2])
    if not (0.85 < sx < 1.18 and 0.85 < sy < 1.18): return None
    return sx, bx[0] - mx[0] * sx, sy, bx[2] - mx[2] * sy


def project(P, uv, I, N, col, viewdir, id, strength=1.0, views=('front', 'left', 'back', 'right'), adjust=True, lo=.35, need=.72):
    size = col.size[0]; base = np.asarray(col.convert('RGB')).astype(np.float32) / 255; pn, mk = raster(uv, I, np.hstack([P, N]).astype(np.float32), size); ys, xs = np.where(mk); Q = pn[ys, xs, :3].astype(np.float64); n = pn[ys, xs, 3:].astype(np.float64); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    acc = np.zeros((len(ys), 3)); ws = np.zeros(len(ys)); b0 = base[ys, xs]
    for vw in views:
        fn = os.path.join(viewdir, f'v_{id}_{vw}.png')
        if not os.path.exists(fn): continue
        im = np.asarray(Image.open(fn).convert('RGB')).astype(np.float32) / 255; m = ndi.binary_opening(im.max(2) > 0.03, iterations=2); m = ndi.binary_fill_holes(m); fs = fit_shift(m, P, I, AZ[vw])
        if fs is None: continue
        a = np.radians(AZ[vw]); u, v, d = cam(Q, AZ[vw]); Z = depth_map(P, I, AZ[vw]); k = Z.shape[0]
        # does this painting really show the model from here? (some sheets repeat the front view as a side view)
        gv, gu = np.mgrid[0:k, 0:k]; gu, gv = (gu + .5) / k, (gv + .5) / k; H_ = im.shape[0]; ms = m[((gv * fs[2] + fs[3]) * H_).astype(int).clip(0, H_ - 1), ((gu * fs[0] + fs[1]) * H_).astype(int).clip(0, H_ - 1)]; zs = Z < 1e8; iou = (ms & zs).sum() / max(1, (ms | zs).sum())
        sq = max(fs[0] / fs[2], fs[2] / fs[0]) if fs[0] > 0 and fs[2] > 0 else 9
        if iou < need or sq > 1.35: print('  ', id, vw, 'view skipped, overlap', round(float(iou), 2), 'stretch', round(float(sq), 2)); continue
        iu, iv = (u * k).astype(int).clip(0, k - 1), (v * k).astype(int).clip(0, k - 1); Zm = ndi.maximum_filter(Z * (Z < 1e8), 3); vis = d < Zm[iv, iu] + 0.012
        # stay off the painted outline and off depth steps in the model
        edge = ndi.distance_transform_edt(m) / im.shape[0]; Zs = np.where(Z > 1e8, 9, Z); step = ndi.maximum_filter(Zs, 5) - ndi.minimum_filter(Zs, 5); st = ndi.gaussian_filter((step > 0.05).astype(np.float32), 1.2)
        uu, vv = u * fs[0] + fs[1], v * fs[2] + fs[3]; H = im.shape[0]; cx, cy = uu * H - 0.5, vv * H - 0.5; smp = np.stack([ndi.map_coordinates(im[..., c], [cy, cx], order=1, mode='nearest') for c in range(3)], 1); ed = ndi.map_coordinates(edge, [cy, cx], order=1, mode='nearest')
        dirv = np.stack([np.sin(a) * D - Q[:, 0], -Q[:, 1], np.cos(a) * D - Q[:, 2]], 1); dirv /= np.linalg.norm(dirv, axis=1, keepdims=True); f = (n * dirv).sum(1); w = np.clip((f - lo) / 0.45, 0, 1) ** 1.5 * vis * np.clip((ed - 0.004) / 0.014, 0, 1) * (1 - np.clip(st[iv, iu] * 1.6, 0, 1)); acc += smp * w[:, None]; ws += w
    good = ws > 0.6
    if good.sum() < 500: return col
    # bring the voxel colours of the unseen parts to the painted palette (per-channel gain and offset, robust)
    pv = acc[good] / ws[good][:, None]; bb = b0[good]; adj = b0.copy()
    for c in range(3 if adjust else 0): s = np.clip(pv[:, c].std() / max(bb[:, c].std(), 1e-3), 0.75, 1.35); adj[:, c] = (b0[:, c] - np.median(bb[:, c])) * s + np.median(pv[:, c])
    a = np.clip(ws, 0, 1)[:, None] * strength; res = adj * (1 - a) + (acc / np.maximum(ws, 1e-6)[:, None]) * a; out = np.zeros_like(base); out[ys, xs] = np.clip(res, 0, 1)
    # bleed outward so filtering never picks up black
    idx = ndi.distance_transform_edt(~mk, return_distances=False, return_indices=True); out = out[idx[0], idx[1]]; return Image.fromarray((out * 255).astype(np.uint8))
