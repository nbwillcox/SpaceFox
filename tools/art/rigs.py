"""Joint tables. name: (parent, x, y, z) in bounding-box fractions: x, z -1..1 about the centre, y 0..1 up; nose = +z.
Machines bend at joints, not along their skin, so most bones own a box ('limits') and only a thin seam is shared."""
import numpy as np
E = 1e-7
def box(x0=-9, x1=9, y0=-9, y1=9, z0=-9, z1=9, w=.02):
    """1 inside the box, falling to 0 over a thin seam"""
    r = lambda v, a, b: np.clip((v - a) / w + .5, 0, 1) * np.clip((b - v) / w + .5, 0, 1)
    return lambda x, y, z: r(x, x0, x1) * r(y, y0, y1) * r(z, z0, z1)
def rig(root, parts, smooth=2, points=None):
    """parts: name -> (parent, pivot, region). Every vertex goes to the last region that claims it, the rest to the root bone"""
    J = {'body': (None,) + tuple(root)}; L = {}; names = list(parts)
    for n, (par, piv, _) in parts.items(): J[n] = (par,) + tuple(piv)
    def lim(i): return lambda x, y, z: parts[names[i]][2](x, y, z) * np.prod([1 - parts[names[k]][2](x, y, z) for k in range(i + 1, len(names))], axis=0) + E
    for i, n in enumerate(names): L[n] = lim(i)
    L['body'] = lambda x, y, z: np.prod([1 - p[2](x, y, z) for p in parts.values()], axis=0) + E
    return dict(joints=J, limits=L, flat=True, smooth=smooth, points=points or {})
def mir(f): return lambda x, y, z: f(-x, y, z)
def pair(P, l, r, par, piv, f): P[l] = (par, piv, f); P[r] = (par, (-piv[0],) + tuple(piv[1:]), mir(f))

RIG = {}
P = {}; pair(P, 'wingL', 'wingR', 'body', (.47, .42, -.05), box(x0=.49)); pair(P, 'finL', 'finR', 'body', (.25, .55, -.62), box(x0=.12, x1=.47, y0=.6, z1=-.45)); pair(P, 'noseL', 'noseR', 'body', (.12, .4, .5), box(x0=.055, x1=.4, z0=.62))
RIG['firebrand'] = rig((0, .45, 0), P)
P = {}; pair(P, 'wl', 'wr', 'body', (.55, .5, 0), box(x0=.62)); RIG['fighter'] = rig((0, .5, 0), P)
P = {}; pair(P, 'podL', 'podR', 'body', (.5, .42, 0), box(x0=.17)); RIG['twin'] = rig((0, .42, 0), P)
P = {}; pair(P, 'tl', 'tr', 'body', (.5, .68, 0), box(x0=.5, y0=.52)); pair(P, 'bl', 'br', 'body', (.5, .38, 0), box(x0=.5, y1=.52)); RIG['gunship'] = rig((0, .5, 0), P)
P = {}
for i, (piv, f) in enumerate((((.4, .66, -.3), box(x0=.36, y0=.56, z1=.25)), ((.45, .42, -.3), box(x0=.52, y1=.56, y0=.14, z1=.35)), ((.18, .24, -.3), box(x0=.12, y1=.27, z1=.2)))): pair(P, f'c{i}', f'c{i + 3}', 'body', piv, f)
RIG['crystal'] = rig((0, .5, 0), P)
RIG['tank'] = rig((0, .3, 0), {'turret': ('body', (0, .58, -.05), box(x0=-.34, x1=.34, y0=.56))})
P = {}
for i, (piv, f) in enumerate((((.4, .4, .5), box(x0=.03, y1=.4, z0=.36)), ((.55, .42, .1), box(x0=.12, y1=.42, z0=-.2, z1=.36)), ((.5, .42, -.4), box(x0=.03, y1=.42, z1=-.2)))): pair(P, f'c{i}', f'c{i + 3}', 'body', piv, f)
RIG['mine'] = rig((0, .6, 0), P)

P = {}; pair(P, 'l0', 'r0', 'body', (.72, .72, .1), box(x0=.7, z0=-.05)); pair(P, 'l1', 'r1', 'body', (.7, .7, -.3), box(x0=.66, z1=-.05)); pair(P, 'l2', 'r2', 'body', (.32, .4, -.2), box(x0=.2, x1=.68, y1=.36, z1=.1))
pair(P, 'armL', 'armR', 'body', (.55, .6, .25), box(x0=.2, x1=.72, y1=.66, z0=.2)); pair(P, 'pinL', 'pinR', 'armL', (.45, .3, .62), box(x0=.12, x1=.72, y1=.3, z0=.2))
P['pinR'] = ('armR',) + P['pinR'][1:]; RIG['bulwark'] = rig((0, .5, 0), P, 3, {'core': (0, .6, .55)})
P = {'jaw': ('body', (0, .46, .05), box(y1=.42, z0=.12)), 'tail': ('body', (0, .5, -.5), box(z1=-.56))}; pair(P, 'tl', 'tr', 'body', (.6, .8, -.1), box(x0=.6, y0=.72)); pair(P, 'bl', 'br', 'body', (.6, .3, -.2), box(x0=.66, y1=.45, z1=.12)); RIG['rockjaw'] = rig((0, .5, 0), P, 3)
P = {}; pair(P, 'wL', 'wR', 'body', (.3, .55, -.1), box(x0=.3, y0=.38)); pair(P, 'tL', 'tR', 'wL', (.64, .72, -.2), box(x0=.64, y0=.3)); P['tR'] = ('wR',) + P['tR'][1:]; RIG['tidecaller'] = rig((0, .4, 0), P, 14)
P = {'gun': ('body', (.1, .5, .3), box(x0=-.18, x1=.38, y0=.35, y1=.66, z0=.42))}; pair(P, 'l0', 'r0', 'body', (.6, .5, .1), box(x0=.32, y1=.46, z0=0)); pair(P, 'l1', 'r1', 'body', (.6, .5, -.1), box(x0=.32, y1=.46, z1=0)); RIG['warden'] = rig((0, .5, 0), P, 3, {'muzzle': (.1, .5, 1), 'stack': (.45, 1, -.2)})
def sector(a, half, r0):
    """a blade of the star: everything within a few degrees of its own direction, outside the core"""
    def f(x, y, z): X, Y = x * 3.25, (y - .5) * 6.0; an = np.degrees(np.arctan2(Y, np.abs(X) + 1e-9)); return (np.abs(an - a) < half) * (np.hypot(X, Y) > r0) * (np.abs(X) > .5) * (x > 0) * 1.0
    return f
P = {}
for i, (a, h) in enumerate(((57, 13), (29, 15), (0, 14), (-31, 17))): q = np.radians(a); pair(P, f'b{i}', f'b{i + 4}', 'body', (np.cos(q) * .95 / 3.25, .5 + np.sin(q) * .95 / 6, -.2), sector(a, h, .95))
RIG['prism'] = rig((0, .5, 0), P, 1)
P = {}; pair(P, 'wingL', 'wingR', 'body', (.74, .4, .05), box(x0=.6)); RIG['talon'] = rig((0, .45, 0), P)
RIG['wyrmhead'] = rig((0, .5, -.4), {'jaw': ('body', (0, .42, -.1), box(y1=.42, z0=.05))}, 3)
RIG['crownclaw'] = rig((0, .05, 0), {'elbow': ('body', (0, .42, 0), box(y0=.42)), 'f0': ('elbow', (.3, .82, 0), box(x0=0, y0=.82)), 'f1': ('elbow', (-.3, .82, 0), box(x1=0, y0=.82))}, 1)
