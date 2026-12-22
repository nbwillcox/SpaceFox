"""Cut a 4-view turnaround sheet into front/left/back/right images, all at one shared scale and ground line."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

NAMES = ['front', 'left', 'back', 'right']


def fg_mask(a):
    """subject mask from the flat backdrop: distance from a fitted backdrop, shadows ignored"""
    a = a.astype(np.float32)
    H, W, _ = a.shape
    # backdrop model: smooth image fitted to the border rows (top strip) and lower corners
    top = np.median(a[:max(6, H // 40)], axis=0)
    top = ndi.gaussian_filter1d(top, W / 20, axis=0, mode='nearest')
    bot = np.median(a[-max(4, H // 60):], axis=0)
    bot = ndi.gaussian_filter1d(bot, W / 20, axis=0, mode='nearest')
    t = np.linspace(0, 1, H)[:, None, None]
    bg = top[None] * (1 - t) + bot[None] * t
    d = a - bg
    chroma = np.abs((a - a.mean(2, keepdims=True)) - (bg - bg.mean(2, keepdims=True))).max(2)
    lum = d.mean(2)
    # cast shadows are darker but colourless and smooth: need strong darkness or local contrast
    g = a.mean(2)
    edge = np.hypot(ndi.sobel(g, 0), ndi.sobel(g, 1))
    m = (chroma > 9) | (lum > 16) | (lum < -70) | (edge > 60)
    m = ndi.binary_closing(m, iterations=3)
    m = ndi.binary_fill_holes(m)
    m = ndi.binary_opening(m, iterations=2)
    return m


def count_views(sheet):
    """how many separate subjects stand side by side"""
    im = Image.open(sheet).convert('RGB'); a = np.asarray(im.resize((im.width // 2, im.height // 2))); m = fg_mask(a); col = m.sum(0) > a.shape[0] * 0.012; lab, n = ndi.label(col)
    if not n: return 0
    w = ndi.sum(col, lab, range(1, n + 1)); return int((w > a.shape[1] * 0.02).sum())


def widest(m):
    """width of the widest subject: two views that touch count as one, and then there are really four"""
    lab, n = ndi.label(m.sum(0) > m.shape[0] * 0.004); return max(ndi.sum(m.sum(0) > m.shape[0] * 0.004, lab, range(1, n + 1))) if n else 0


def split(sheet, outdir, id, mask=None, size=1024, pad=1.12):
    im = Image.open(sheet).convert('RGB'); a = np.asarray(im)
    m = fg_mask(a) if mask is None else (np.asarray(Image.open(mask).convert('L').resize(im.size)) > 110)
    H, W = m.shape
    # column ranges: cut where the occupancy is lowest near each boundary. Three-view sheets are front, back, side.
    col = m.sum(0).astype(np.float32); nv = 3 if count_views(sheet) == 3 and widest(m) < W * 0.4 else 4; names = NAMES if nv == 4 else ['front', 'back', 'left']
    if nv == 3:                                             # uneven spacing is common here: cut in the widest empty gaps
        lab, n = ndi.label(col <= H * 0.004); g = sorted(((lab == k).sum(), int(np.where(lab == k)[0].mean())) for k in range(1, n + 1) if np.where(lab == k)[0].min() > 0 and np.where(lab == k)[0].max() < W - 1)[-2:]; cuts = [0] + sorted(x for _, x in g) + [W]
    else:
        cuts = [0]
        for q in (1, 2, 3):
            c0 = int(W * q / 4); r = int(W * 0.09); seg = col[c0 - r:c0 + r] + np.abs(np.arange(-r, r)) * 0.02; cuts.append(c0 - r + int(np.argmin(seg)))
        cuts.append(W)
    parts = []; whole = None
    if nv == 4 and widest(m) > W * 0.28:
        lb, k = ndi.label(m); bx = ndi.find_objects(lb); own = [[] for _ in range(4)]
        if all(b[1].stop - b[1].start < W * 0.3 for b in bx):
            whole = lb
            for j, b in enumerate(bx): own[min(3, int((b[1].start + b[1].stop) / 2 / (W / 4)))].append(j + 1)
    for i in range(nv):
        if whole is not None: mm = np.isin(whole, own[i])             # views may overlap sideways as long as they do not touch
        else: mm = np.zeros_like(m); mm[:, cuts[i]:cuts[i + 1]] = m[:, cuts[i]:cuts[i + 1]]
        lb, k = ndi.label(mm)
        if not k: raise ValueError('empty view ' + names[i])
        sz = ndi.sum(mm, lb, range(1, k + 1)); keep = [j + 1 for j in range(k) if sz[j] > sz.max() * 0.012]
        mm = np.isin(lb, keep)
        ys, xs = np.where(mm)
        parts.append((mm, xs.min(), xs.max(), ys.min(), ys.max()))
    hs = [p[4] - p[3] for p in parts]; ws = [p[2] - p[1] for p in parts]
    hmed = float(np.median(hs))
    # views are resized so that every one has the same height, then share one square frame
    side = max(max(w * hmed / h for w, h in zip(ws, hs)), hmed) * pad
    out = {}
    for nm in NAMES:
        p = os.path.join(outdir, '%s_%s.png' % (id, nm))
        if os.path.exists(p): os.remove(p)
    for nm, (mm, x0, x1, y0, y1), h in zip(names, parts, hs):
        s = (hmed / h) if 0.86 < h / hmed < 1.16 else 1.0
        rgba = np.dstack([a, (ndi.gaussian_filter(mm.astype(np.float32), 0.8) * 255).astype(np.uint8)])
        crop = Image.fromarray(rgba).crop((x0 - 2, y0 - 2, x1 + 3, y1 + 3))
        f = size / side * s
        crop = crop.resize((max(1, round(crop.width * f)), max(1, round(crop.height * f))), Image.LANCZOS)
        cv = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        cv.paste(crop, ((size - crop.width) // 2, (size - crop.height) // 2))
        black = Image.new('RGB', (size, size), (0, 0, 0)); black.paste(cv, mask=cv.split()[3])
        fn = os.path.join(outdir, '%s_%s.png' % (id, nm)); black.save(fn); out[nm] = os.path.basename(fn)
    return out, dict(h=hs, w=ws)


if __name__ == '__main__':
    print(split(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else None))
