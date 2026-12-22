"""raw .glb (from Pixal3D) -> game .glb: scaled, grounded, rigged, split into parts, glow mask packed, WebP textures, quantised.
usage: process.py [ids...]      writes ../assets/models/<id>.glb and updates ../assets/manifest.json"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix, diags
from catalog import BY, IDS
CRAFTED = 'nozzle p_star p_shield p_boost p_repair p_bomb p_laser p_life ringgate column lintel barrier gatepanel gatelamp bridge hallA hallB fortA fortB'.split()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW, OUT = os.path.join(ROOT, 'raw'), os.path.join(os.path.dirname(ROOT), 'assets')
os.makedirs(os.path.join(OUT, 'models'), exist_ok=True)
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def load(path):
    b = open(path, 'rb').read(); jl = struct.unpack_from('<I', b, 12)[0]; js = json.loads(b[20:20 + jl]); bo = 20 + jl + 8
    def acc(i):
        a = js['accessors'][i]; v = js['bufferViews'][a['bufferView']]; T = CT[a['componentType']]; n = NC[a['type']]; off = bo + v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride')
        if st and st != n * T().itemsize: raise ValueError('interleaved')
        return np.frombuffer(b, T, a['count'] * n, off).reshape(-1, n)
    def img(t):
        if t is None: return None
        s = js['images'][js['textures'][t['index']]['source']]; v = js['bufferViews'][s['bufferView']]; o = bo + v.get('byteOffset', 0); return Image.open(io.BytesIO(b[o:o + v['byteLength']]))
    pr = js['meshes'][0]['primitives'][0]; A = pr['attributes']; m = js['materials'][pr['material']]; p = m.get('pbrMetallicRoughness', {})
    P = acc(A['POSITION']).astype(np.float64).copy()
    nd = next(n for n in js['nodes'] if 'mesh' in n)
    if 'matrix' in nd: M = np.array(nd['matrix']).reshape(4, 4).T; P = P @ M[:3, :3].T + M[:3, 3]
    if 'scale' in nd: P = P * np.array(nd['scale'])
    if 'translation' in nd: P = P + np.array(nd['translation'])
    if 'rotation' in nd and abs(nd['rotation'][3]) < 0.9999: raise ValueError('node rotation')
    return dict(P=P, uv=acc(A['TEXCOORD_0']).astype(np.float64).copy(), I=acc(pr['indices']).reshape(-1, 3).astype(np.int64).copy(), col=img(p.get('baseColorTexture')), orm=img(p.get('metallicRoughnessTexture')), nrm=img(m.get('normalTexture')), occ=img(m.get('occlusionTexture')))


def normals(P, I):
    # area + angle weighted, shared by welded position so UV seams stay smooth
    key = np.round(P * 2e4).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); W = inv[I]; q = np.zeros((inv.max() + 1, 3)); np.add.at(q, inv, 0)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    for k in range(3): np.add.at(q, W[:, k], fn)
    n = q[inv]
    # thin leaves: front and back share an edge and cancel out there, so each side keeps its own direction
    A = np.linalg.norm(fn, axis=1); tot = np.zeros(len(q)); own = np.zeros((len(P), 3))
    for k in range(3): np.add.at(tot, W[:, k], A); np.add.at(own, I[:, k], fn)
    weak = np.linalg.norm(n, axis=1) < 0.3 * tot[inv]; n = np.where(weak[:, None], own, n); l = np.linalg.norm(n, axis=1, keepdims=True); return np.where(l > 1e-12, n / np.maximum(l, 1e-12), [0., 1., 0.])


# ---------------------------------------------------------------- what shines by itself: hue ranges in turns, min saturation, min value
CY, OR, YE, MA, RE = (0.44, 0.56), (0.02, 0.10), (0.09, 0.18), (0.80, 0.97), (0.96, 1.03)
GLOW = {      # tuned per object after looking at the baked colours
    'firebrand': [], 'magpie': [], 'anvil': [], 'fighter': [(0.86, 1.02, 0.35, 0.86)], 'twin': [(0.78, 0.93, 0.5, 0.75)], 'gunship': [(0.02, 0.16, 0.6, 0.86), (0.96, 1.02, 0.8, 0.75)], 'crystal': [(0.8, 0.95, 0.5, 0.7), (0.5, 0.64, 0.3, 0.86)], 'tank': [(0.03, 0.15, 0.6, 0.86)], 'mine': [(0.97, 1.03, 0.75, 0.66), (0.03, 0.12, 0.8, 0.93)], 'turret': [(0.44, 0.56, 0.2, 0.78)],
    'bulwark': [(0.06, 0.15, 0.6, 0.78)], 'rockjaw': [(0.04, 0.16, 0.62, 0.84)], 'tidecaller': [(0.8, 0.93, 0.5, 0.75)], 'warden': [(0.02, 0.15, 0.62, 0.82)], 'prism': [(0.8, 0.93, 0.5, 0.75), (0.5, 0.72, 0.25, 0.9)], 'talon': [(0.96, 1.03, 0.75, 0.82)], 'queen': [(0.8, 0.95, 0.45, 0.72), (0.08, 0.17, 0.45, 0.9)], 'wyrmhead': [(0.8, 0.94, 0.5, 0.75)], 'wyrmseg': [(0.8, 0.94, 0.5, 0.7)], 'crown': [(0.8, 0.94, 0.5, 0.7), (0.1, 0.17, 0.5, 0.95)], 'crownclaw': [],
    'rock3': [(0.08, 0.17, 0.4, 0.9)], 'spire1': [(0.09, 0.17, 0.4, 0.93)], 'spire2': [(0.02, 0.14, 0.7, 0.8)], 'spire3': [(0.08, 0.17, 0.4, 0.9)], 'cliff2': [(0.1, 0.17, 0.4, 0.92)], 'cliffslag': [(0.02, 0.14, 0.75, 0.75)], 'outpost': [(0.09, 0.17, 0.4, 0.93)], 'gunplat': [(0.08, 0.17, 0.4, 0.92)], 'furnace': [(0.02, 0.15, 0.68, 0.8)], 'wreck': [(0.09, 0.17, 0.4, 0.94)], 'cruiser': [(0.8, 0.95, 0.45, 0.72), (0.08, 0.17, 0.4, 0.92)],
}


def glow_mask(col, spec):
    a = np.asarray(col.convert('RGB')).astype(np.float32) / 255; mx = a.max(2); mn = a.min(2); d = mx - mn; r, g, b = a[..., 0], a[..., 1], a[..., 2]
    with np.errstate(all='ignore'):
        h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6; s = np.where(mx > 0, d / mx, 0)
    h = np.nan_to_num(h); m = np.zeros(h.shape, np.float32)
    for q in spec:
        lo, hi, smin, vmin = (list(q) + [0.55, 0.7])[:4] if len(q) == 2 else q
        hh = np.where(h < lo - 0.5, h + 1, h); hh = np.where((hi > 1) & (h < 0.5), h + 1, hh)
        k = ((hh >= lo) & (hh <= hi)).astype(np.float32) * np.clip((s - smin) / 0.15 + 0.5, 0, 1) * np.clip((mx - vmin) / 0.15 + 0.5, 0, 1); m = np.maximum(m, k)
    m = ndi.median_filter(m, 3); return ndi.gaussian_filter(m, 0.8)


# ---------------------------------------------------------------- rigs. joints: name: (parent, x, y, z) as fractions of the bounding box:
# x, z in -1..1 of the half size about the centre, y in 0..1 of the height. 'end' marks a bone tip used only for weights.
def biped(hx=0.45, leg=0.2, body=0.3, head=0.68, ax=0.55, ay=0.5, arm=True, tail=None, foot=0.04, fa=None, az=0.0):
    J = {'body': (None, 0, leg, 0)}
    if head: J['head'] = ('body', 0, head, 0)
    for s, n in ((1, 'L'), (-1, 'R')):
        J['leg' + n] = (None, hx * s, leg, 0)
        if arm: J['arm' + n] = ('body', ax * s, ay, az)
        if fa: J['fore' + n] = ('arm' + n, fa[0] * s, fa[1], fa[2] if len(fa) > 2 else az)
    if tail: J['tail'] = ('body',) + tail
    return J


RIG = {}
try:
    from rigs import RIG as _R; RIG.update(_R)
except ImportError:
    pass


def seg_dist(P, a, b):
    ab = b - a; l2 = (ab @ ab) or 1e-9; t = np.clip(((P - a) @ ab) / l2, 0, 1); return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)


def skin(P, I, J, tips, radius, smooth=10, power=5.0, limits=None):
    """capsule-distance weights, smoothed over the surface. radius: per-bone thickness; limits: per-bone boxes the bone may influence"""
    names = list(J); pos = {n: np.array(J[n][1:4]) for n in names}; W = np.zeros((len(P), len(names)))
    for i, n in enumerate(names):
        kids = [pos[k] for k in names if J[k][0] == n and k not in (tips.get('_noseg') or ())]; ends = tips.get(n); ends = [np.array(e) for e in ends] if ends else kids or [pos[n]]
        if tips.get('_flat'): W[:, i] = limits[n](P); continue
        d = np.min([seg_dist(P, pos[n], e) for e in ends], axis=0); r = radius.get(n, 0.0); d = np.maximum(d - r, 0.012 * np.ptp(P[:, 1])); W[:, i] = d ** -power
        if limits and n in limits: W[:, i] *= limits[n](P)
    if W.shape[1] < 4: W = np.hstack([W, np.zeros((len(W), 4 - W.shape[1]))])      # glTF always stores four joints per vertex
    W /= W.sum(1, keepdims=True)
    key = np.round(P * 2e4).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); m = inv.max() + 1; Q = np.zeros((m, W.shape[1])); c = np.bincount(inv, minlength=m)[:, None]; np.add.at(Q, inv, W); Q /= c
    e = np.vstack([inv[I[:, [0, 1]]], inv[I[:, [1, 2]]], inv[I[:, [2, 0]]]]); e = np.vstack([e, e[:, ::-1]]); A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(m, m)).tocsr(); A.data[:] = 1; D = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)); L = D @ A
    for _ in range(smooth): Q = 0.5 * Q + 0.5 * (L @ Q)
    W = Q[inv]; top = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, top, 1); w[w < 0.02] = 0; w /= w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); top[q == 0] = 0
    return top.astype(np.uint8), q.astype(np.uint8)


# ---------------------------------------------------------------- cutting: clip triangles by a plane, keeping interpolated uv
def clip(P, uv, I, n, d):
    """returns the part with P.n >= d"""
    s = P @ np.asarray(n, float) - d; Pn, Un, F = list(P), list(uv), []; cache = {}
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache: t = s[a] / (s[a] - s[b]); cache[k] = len(Pn); Pn.append(P[a] + (P[b] - P[a]) * t); Un.append(uv[a] + (uv[b] - uv[a]) * t)
        return cache[k]
    for t in I:
        ins = s[t] >= 0; c = ins.sum()
        if c == 3: F.append(tuple(t))
        elif c:
            poly = []
            for i in range(3):
                a, b = t[i], t[(i + 1) % 3]
                if s[a] >= 0: poly.append(a)
                if (s[a] >= 0) != (s[b] >= 0): poly.append(cut(a, b))
            for i in range(1, len(poly) - 1): F.append((poly[0], poly[i], poly[i + 1]))
    F = np.array(F, np.int64).reshape(-1, 3); P2, U2 = np.array(Pn), np.array(Un); used, inv = np.unique(F, return_inverse=True); return P2[used], U2[used], inv.reshape(-1, 3)


# ---------------------------------------------------------------- writer
def webp(im, q): f = io.BytesIO(); im.save(f, 'WEBP', quality=q, method=6); return f.getvalue()


def write(path, parts, texs, extras, sheen=None):
    """parts: [{name, P, N, uv, I, J?, W?}] texs: {col, orm, nrm} -> bytes"""
    bin_, views, accs, meshes, nodes = bytearray(), [], [], [], []
    def view(b):
        while len(bin_) % 4: bin_.append(0)
        views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(b)}); bin_.extend(b); return len(views) - 1
    def acc(a, typ, ct, norm=False, mm=False):
        d = {'bufferView': view(a.tobytes()), 'componentType': ct, 'count': len(a) if typ != 'SCALAR' else a.size, 'type': typ}
        if norm: d['normalized'] = True
        if mm: d['min'] = [int(v) for v in a.min(0)]; d['max'] = [int(v) for v in a.max(0)]
        accs.append(d); return len(accs) - 1
    for p in parts:
        lo, hi = p['P'].min(0), p['P'].max(0); s = np.maximum((hi - lo) / 65535.0, 1e-9); q = np.round((p['P'] - lo) / s).astype(np.uint16); q4 = np.zeros((len(q), 4), np.uint16); q4[:, :3] = q
        nq = np.zeros((len(q), 4), np.int8); nq[:, :3] = np.round(p['N'] * 127)
        i = p['I'].ravel(); A = {}
        # vec3 shorts/bytes need 4-byte stride: written as tightly packed vec3 would misalign, so a stride is declared
        views.append({'buffer': 0, 'byteOffset': (len(bin_) + 3) // 4 * 4, 'byteLength': q4.nbytes, 'byteStride': 8})
        while len(bin_) % 4: bin_.append(0)
        bin_.extend(q4.tobytes()); accs.append({'bufferView': len(views) - 1, 'componentType': 5123, 'count': len(q), 'type': 'VEC3', 'min': [int(v) for v in q.min(0)], 'max': [int(v) for v in q.max(0)]}); A['POSITION'] = len(accs) - 1
        views.append({'buffer': 0, 'byteOffset': (len(bin_) + 3) // 4 * 4, 'byteLength': nq.nbytes, 'byteStride': 4})
        while len(bin_) % 4: bin_.append(0)
        bin_.extend(nq.tobytes()); accs.append({'bufferView': len(views) - 1, 'componentType': 5120, 'count': len(q), 'type': 'VEC3', 'normalized': True}); A['NORMAL'] = len(accs) - 1
        A['TEXCOORD_0'] = acc(np.round(np.clip(p['uv'], 0, 1) * 65535).astype(np.uint16), 'VEC2', 5123, True)
        if 'J' in p: A['JOINTS_0'] = acc(p['J'], 'VEC4', 5121); A['WEIGHTS_0'] = acc(p['W'], 'VEC4', 5121, True)
        ix = acc(i.astype(np.uint16) if len(q) < 65536 else i.astype(np.uint32), 'SCALAR', 5123 if len(q) < 65536 else 5125)
        meshes.append({'primitives': [{'attributes': A, 'indices': ix, 'material': 0}]}); nodes.append({'name': p['name'], 'mesh': len(meshes) - 1, 'translation': [float(v) for v in lo], 'scale': [float(v) for v in s]})
    imgs, tx = [], []
    for k in ('col', 'orm', 'nrm'): imgs.append({'bufferView': view(texs[k]), 'mimeType': 'image/webp'}); tx.append({'source': len(imgs) - 1, 'extensions': {'EXT_texture_webp': {'source': len(imgs) - 1}}})
    js = {'asset': {'version': '2.0', 'generator': 'SpaceFox'}, 'extensionsUsed': ['KHR_mesh_quantization', 'EXT_texture_webp'], 'extensionsRequired': ['KHR_mesh_quantization', 'EXT_texture_webp'], 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'accessors': accs, 'bufferViews': views, 'images': imgs, 'textures': tx,
          'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 1}}, 'normalTexture': {'index': 2}}], 'extras': extras, 'buffers': [{'byteLength': 0}]}
    while len(bin_) % 4: bin_.append(0)
    js['buffers'][0]['byteLength'] = len(bin_); j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(bin_)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_))
    return 28 + len(j) + len(bin_)


# ---------------------------------------------------------------- per-object settings
try: from tweaks import TWEAK
except ImportError: TWEAK = {}


def rot_y(P, deg): a = np.radians(deg); c, s = np.cos(a), np.sin(a); return P @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])


def process(id):
    c = BY.get(id) or {}; T = TWEAK.get(id, {}); src = os.path.join(RAW, T.get('mesh', id) + '.glb')
    if not os.path.exists(src) or os.path.getsize(src) < 999: return None
    m = load(src); mid = T.get('mesh', id); lf = os.path.join(ROOT, 'low', mid + '.npz')
    if os.path.exists(lf) and os.path.getmtime(lf) > os.path.getmtime(src):   # rebuilt light version with everything baked across (lowpoly.py)
        z = np.load(lf); g_ = lambda k: Image.open(os.path.join(ROOT, 'low', f'{mid}_{k}.png')).convert('RGB') if os.path.exists(os.path.join(ROOT, 'low', f'{mid}_{k}.png')) else None
        m = dict(P=z['P'].astype(np.float64), uv=z['uv'].astype(np.float64), I=z['I'].astype(np.int64), col=g_('col'), orm=g_('orm') or Image.new('RGB', (8, 8), (255, 200, 0)), nrm=g_('nrm'), occ=g_('ao'))
    if T.get('mesh'): import ships; ships.views(c)
    P, uv, I = m['P'], m['uv'], m['I']; cj = os.path.join(ROOT, 'craft', id + '.json'); CR = json.load(open(cj)) if os.path.exists(cj) else None     # built in Blender by craft.py: true size, parts laid out 10 m apart
    if not CR and not T.get('noproj') and os.path.exists(os.path.join(ROOT, 'in', f'v_{id}_front.png')):
        from project import project
        m['col'] = project(P, uv, I, normals(P, I), m['col'], os.path.join(ROOT, 'in'), id, T.get('proj', 1.0), T.get('views', ('front', 'left', 'back', 'right')))
    if c.get('kind') == 'stand':                                # winged craft were meshed standing on their tail: lay them down, then paint what only shows from behind and ahead
        P = np.stack([-P[:, 0], P[:, 2], P[:, 1]], 1)
        from project import project; import ships
        for k, sg in (('_rear', -1), ('_nose', 1)):
            if not os.path.exists(os.path.join(ROOT, 'concept', id + k + '.png')): continue
            top = ships.cut(id, ''); q = ships.cut(id, k); L = max(top.height, top.width) * 1.12; r = 1024 / L * top.width / q.width; ships.put(q, f'v_{id}{k}_front.png', 1024, (r, r)); D = np.array([sg, 1, sg]); Pr = P * D
            m['col'] = project(Pr, uv, I, normals(P, I) * D, m['col'], os.path.join(ROOT, 'in'), id + k, 1.0, ('front',), adjust=False, lo=.45, need=.6)
    if T.get('yaw'): P = rot_y(P, T['yaw'])
    if T.get('mirror'):  # keep the cleaner half (+1: keeps x>0) and mirror it
        s = T['mirror']; P -= [(P[:, 0].min() + P[:, 0].max()) / 2 + T.get('mx', 0) * np.ptp(P[:, 0]), 0, 0]; P1, U1, I1 = clip(P, uv, I, (s, 0, 0), 0.0); P2 = P1 * [-1, 1, 1]; k = len(P1); P = np.vstack([P1, P2]); uv = np.vstack([U1, U1]); I = np.vstack([I1, I1[:, ::-1] + k])
    ax, mt = c.get('size', ('h', 1)); ext = np.ptp(P, axis=0); k = mt / {'h': ext[1], 'w': ext[0], 'd': ext[2], 'm': ext.max()}[ax]; P = P * (1 if CR else k)
    if T.get('stretch'): P = P * np.array(T['stretch'])
    if T.get('crop'): n, d = T['crop']; P, uv, I = clip(P, uv, I, n, d)
    lo, hi = P.min(0), P.max(0); cx, cz = T.get('center', ((lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2)); P = P - ([0, 0, 0] if CR else [cx, lo[1] + T.get('sink', 0), cz])
    N = normals(P, I); extras = dict(T.get('extras', {})); parts = []
    if CR:
        extras.update(CR['extras']); own = np.round(P[I[:, 0], 0] / 10).astype(int) * (len(CR['parts']) > 1)
        for k, nm in enumerate(CR['parts']): t = I[own == k]; u, j = np.unique(t, return_inverse=True); parts.append(dict(name=nm, P=P[u] - [10. * k, 0, 0], N=N[u], uv=uv[u], I=j.reshape(-1, 3)))
        P = np.vstack([q['P'] for q in parts])
    elif T.get('cut'):                                         # [(name, [planes])...]: each part = intersection of half spaces (n, d) in metres
        for nm, planes in T['cut']:
            p, u, i = P, uv, I
            for n, d in planes: p, u, i = clip(p, u, i, n, d)
            # normals carried over from the whole object by nearest original vertex
            from scipy.spatial import cKDTree
            if not len(i): continue
            nn = N[cKDTree(P).query(p)[1]]; old = next((q for q in parts if q['name'] == nm), None)
            if old: k = len(old['P']); old.update(P=np.vstack([old['P'], p]), N=np.vstack([old['N'], nn]), uv=np.vstack([old['uv'], u]), I=np.vstack([old['I'], i + k]))
            else: parts.append(dict(name=nm, P=p, N=nn, uv=u, I=i))
    else: parts.append(dict(name='main', P=P, N=N, uv=uv, I=I))
    R = RIG.get(T.get('mesh', id))
    if R:
        lo, hi = P.min(0), P.max(0); ctr, half = (lo + hi) / 2, (hi - lo) / 2
        def W(v): return [ctr[0] + v[0] * half[0], lo[1] + v[1] * (hi[1] - lo[1]), ctr[2] + v[2] * half[2]]
        J = {n: (q[0],) + tuple(W(q[1:4])) for n, q in R['joints'].items()}; tips = {n: ([W(e) for e in v] if n != '_noseg' else v) for n, v in R.get('tips', {}).items()}; tips.update({'_flat': 1} if R.get('flat') else {}); H = hi[1] - lo[1]
        lim = {n: (lambda f: (lambda q: f(((q - ctr) / half)[:, 0], (q[:, 1] - lo[1]) / H, ((q - ctr) / half)[:, 2])))(f) for n, f in R.get('limits', {}).items()}
        for p in parts: p['J'], p['W'] = skin(p['P'], p['I'], J, tips, {n: r * H for n, r in R.get('radius', {}).items()}, R.get('smooth', 10), R.get('power', 5.0), lim)
        extras['joints'] = [[n, q[0]] + [round(float(v), 4) for v in q[1:4]] for n, q in J.items()]
        for kx, v in R.get('points', {}).items(): extras[kx] = [round(float(q), 3) for q in W(v)]
    if T.get('pts'):                                          # named points (engines, guns, wing tips) as fractions of the box
        lo, hi = P.min(0), P.max(0); ctr, half = (lo + hi) / 2, (hi - lo) / 2
        for kx, v in T['pts'].items(): extras[kx] = [[round(float(ctr[0] + q[0] * half[0]), 3), round(float(lo[1] + q[1] * (hi[1] - lo[1])), 3), round(float(ctr[2] + q[2] * half[2]), 3)] for q in v]
    if c.get('kind') == 'nature' or id in ('cruiser', 'outpost', 'furnace', 'gunplat', 'wreck'): os.makedirs(os.path.join(ROOT, 'lod'), exist_ok=True); np.savez(os.path.join(ROOT, 'lod', id + '_src.npz'), P=P, uv=uv, I=I)
    # level-of-detail versions made by lod.py (Blender)
    lodf = os.path.join(ROOT, 'lod', id + '.npz')
    if os.path.exists(lodf):
        z = np.load(lodf); q = z['P'].astype(float); parts.append(dict(name='lod1', P=q, N=normals(q, z['I'].astype(np.int64)), uv=z['uv'].astype(float), I=z['I'].astype(np.int64)))
    # textures
    tex = T.get('tex', c.get('tex', 1024)); col = m['col'].convert('RGB');
    ca = np.asarray(col).astype(np.float32) / 255
    if T.get('paint'):                                        # recolour by hand: gets the texture and, per texel, where it sits on the body (x,z -1..1, y 0..1)
        from project import raster as ras_
        a0, a1 = P.min(0), P.max(0); fr = (P - (a0 + a1) / 2) / ((a1 - a0) / 2); fr[:, 1] = (P[:, 1] - a0[1]) / (a1[1] - a0[1]); ps, _ = ras_(uv, I, fr.astype(np.float32), col.size[0])
        ca = np.clip(T['paint'](ca, ps), 0, 1)
    g = T.get('grade', {});
    if g.get('gamma'): ca = ca ** g['gamma']
    if g.get('sat'): l = ca.mean(2, keepdims=True); ca = l + (ca - l) * g['sat']
    if g.get('mul') is not None: ca = ca * np.array(g['mul'])
    col = Image.fromarray((np.clip(ca, 0, 1) * 255).astype(np.uint8)); full = col.size[0]
    gm = glow_mask(col, GLOW.get(id, [])) if GLOW.get(id) else np.zeros((full, full), np.float32)
    gf = os.path.join(ROOT, 'craft', id + '_glow.png')
    if CR and os.path.exists(gf): gm = np.asarray(Image.open(gf).convert('L').resize((full, full), Image.BILINEAR)).astype(np.float32) / 255
    if T.get('glowbox'):                                      # glass and lamps: pale texels between two heights
        from project import raster
        y0, y1, smax, vmin = T['glowbox']; pq, mk = raster(uv, I, P[:, 1:2].astype(np.float32), full); q = np.asarray(col).astype(np.float32) / 255; v = q.max(2); st = 1 - q.min(2) / np.maximum(v, 1e-3)
        gm = np.maximum(gm, ndi.gaussian_filter(((pq[..., 0] > y0) & (pq[..., 0] < y1) & mk & (st < smax) & (v > vmin)).astype(np.float32), 1.0))
    orm = np.asarray(m['orm'].convert('RGB').resize((full, full), Image.BILINEAR)).copy(); occ = np.asarray((m['occ'] or Image.new('L', (8, 8), 255)).convert('L').resize((full, full), Image.BILINEAR))
    orm[..., 0] = occ
    if 'rough' in T: orm[..., 1] = np.clip(orm[..., 1].astype(float) * T['rough'][0] + T['rough'][1] * 255, 0, 255)
    if 'metal' in T: orm[..., 2] = np.clip(orm[..., 2].astype(float) * T['metal'], 0, 255)
    nr = np.asarray(m['nrm'].convert('RGB').resize((full, full), Image.BILINEAR)).copy(); nr[..., 2] = (gm * 255).astype(np.uint8)
    rs = lambda a, s: (a if isinstance(a, Image.Image) else Image.fromarray(a)).resize((s, s), Image.LANCZOS)
    ts = dict(col=webp(rs(col, tex), T.get('q', 84)), orm=webp(rs(orm, max(256, tex // 2)), 78), nrm=webp(rs(nr, tex if tex <= 1024 else 1024), 86))
    f = 'models/' + id + '.glb'; size = write(os.path.join(OUT, f), parts, ts, extras)
    allP = np.vstack([p['P'] for p in parts if not p['name'].startswith('lod')]); return dict(f=f, kb=size // 1024, tris=int(sum(len(p['I']) for p in parts if not p['name'].startswith('lod'))), size=[round(float(v), 3) for v in np.ptp(allP, axis=0)])


def manifest(upd=None, tex=None):
    fn = os.path.join(OUT, 'manifest.json'); M = json.load(open(fn)) if os.path.exists(fn) else {'v': 0, 'models': {}, 'tex': {}}
    if upd: M['models'].update(upd)
    if tex: M['tex'].update(tex)
    M['v'] += 1; json.dump(M, open(fn, 'w'), separators=(',', ':'), sort_keys=True); return M


def dump(id, path):
    """projected texture on the raw mesh, as a plain glb for previews"""
    return process(id)


if __name__ == '__main__':
    ids = sys.argv[1:] or [i for i in IDS + CRAFTED if os.path.exists(os.path.join(RAW, i + '.glb'))]; up = {}
    for i in ids:
        try: r = process(i)
        except Exception as e: import traceback; traceback.print_exc(); print('FAIL', i, e); continue
        if r and 'low' not in sys.argv and r['tris'] > 1.5 * BY.get(i, {}).get('faces', 1e9) * 1.6: print('  heavy:', i, r['tris'], '- run lowpoly')
        if r: up[i] = r; print(i, r['kb'], 'KB', r['tris'], 'tris', r['size'])
    M = manifest(up); print('models', len(M['models']), 'total MB', round(sum(v['kb'] for v in M['models'].values()) / 1024, 1))
