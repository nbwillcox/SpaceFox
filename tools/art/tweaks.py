"""Per-object fixes: orientation, cuts, colour grade, extra points. Filled in after looking at the turntables."""
import numpy as np
def hsv(a):
    mx, mn = a.max(2), a.min(2); d = mx - mn + 1e-6; r, g, b = a[..., 0], a[..., 1], a[..., 2]; h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6; return h, d / (mx + 1e-6), mx
def soft(m, k=1.5):
    from scipy import ndimage as ndi
    return np.clip(ndi.gaussian_filter(ndi.binary_dilation(m, iterations=2).astype(np.float32), k), 0, 1)[..., None]
def no_teal(to=(.62, .58, .52), lo=.4, hi=.58, smin=.3):
    """unseen metal sometimes comes back turquoise: give it a worn painted grey"""
    def f(a, p): h, s, v = hsv(a); k = soft((h > lo) & (h < hi) & (s > smin)); return a * (1 - k) + np.array(to) * (.35 + .75 * v[..., None]) * k
    return f
def no_pale(vmin=.6, smax=.42):
    """bright studio backdrop caught on rock edges: replace it with the rock's own colour"""
    def f(a, p): h, s, v = hsv(a); m = (v > vmin) & (s < smax); k = soft(m, 2); c = np.median(a[~m & (v > .1)], axis=0); return a * (1 - k) + c * (.6 + .5 * (a.mean(2, keepdims=True) - .5)) * 1.15 * k
    return f


HULL = dict(eng=[(-.354, .353, -.6), (.354, .353, -.6)], guns=[(-.074, .263, 1), (.074, .263, 1)], tips=[(-.985, .41, -.24), (.985, .41, -.24)])
TWEAK = {
    'firebrand': dict(pts=HULL, extras={'er': .084}), 'magpie': dict(mesh='firebrand', pts=HULL, extras={'er': .082}), 'anvil': dict(mesh='firebrand', pts=HULL, extras={'er': .09}),
    'cliff1': dict(paint=no_pale()), 'cliff2': dict(paint=no_teal()), 'spire1': dict(paint=no_pale(.72, .3)),
    'tidecaller': dict(yaw=-10, pts={'pod': [(.36, .2, .62), (0, .22, 1)]}), 'cliffsea': dict(paint=no_pale(.74, .25)),
    'talon': dict(pts={'eng': [(-.09, .4, -.94), (.09, .4, -.94)]}),
}
