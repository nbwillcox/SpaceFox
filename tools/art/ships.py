"""Winged craft. A level turntable shows wings edge-on, so these are painted from above, below, the side, behind and in
front, then stood on their tail: top, right side, belly and left side become the four turntable views of the mesher."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from comfy import *
CD = os.path.join(ROOT, 'concept'); VD = os.path.join(ROOT, 'views')
from catalog import LOOK
GREY = " Orthographic, no perspective, the whole craft in frame with margin. Plain solid light grey background, soft even studio lighting, no cast shadow, no text, no watermark."
KEEP = " Keep exactly the same craft as in the reference: same design, proportions, colours, markings and detail."
FB = "the cream-white and burnt-orange starfighter from the reference images, with twin split nose prongs, long amber cockpit canopy, two big round engine nacelles beside the fuselage, broad swept wings with orange tips and three orange stripes, two angled tail fins, exposed dark mechanics"


def _mv(f, d):
    import shutil
    if os.path.exists(d): os.remove(d)
    shutil.move(f, d)


def top(c, s=0):
    """the view from above comes first: every other view is painted from it"""
    from pipe import crop_ref
    id = c['id']; d = os.path.join(CD, id + '.png')
    if os.path.exists(d): return False
    if id == 'firebrand': _mv(q21(f"Exact top view of {FB}: seen from directly above, the nose points straight up to the top edge of the image, perfectly symmetrical, both wings fully visible. " + LOOK + GREY, 'tmp/c_' + id, [crop_ref('firebrand'), crop_ref('firebrand_v')], seed=4 + s, w=1024, h=1024)[0], d)
    else: _mv(zimage(f"Exact top view of a {c['prompt']}. Seen from directly above like a blueprint, the nose points straight up to the top edge of the image, perfectly symmetrical left and right, both wings fully visible. " + LOOK + GREY, 'tmp/c_' + id, 1024, 1024, 100 + s * 17)[0], d)
    return True


def paint(c, s=0):
    from pipe import crop_ref
    id = c['id']; P = lambda k: os.path.join(CD, id + k + '.png'); top(c, s); r2 = [put_in(P(''), 'c_' + id + '.png')] + ([crop_ref('firebrand'), crop_ref('firebrand_v')] if id == 'firebrand' else [])
    def q(t, k, w, h, sd=6):
        if not os.path.exists(P(k)): _mv(q21(t + KEEP + ' ' + LOOK + GREY, 'tmp/c_' + id + k, r2[:3], seed=sd + s, w=w, h=h)[0], P(k))
    q("Show the starfighter from the first reference image in an exact side profile view: level flight, the nose points to the right edge of the image, the top of the craft is up, the wing is seen edge-on as a thin line, tail fins standing up.", '_side', 1280, 640)
    q("Show the starfighter from the first reference image from exactly below: belly view, the nose points straight up to the top edge of the image, perfectly symmetrical, the underside with panel lines, vents, landing gear doors and dark mechanics, no cockpit visible.", '_belly', 1024, 1024)
    q("Show the starfighter from the first reference image in an exact rear view from directly behind at engine height: level flight, the glowing engine nozzles face the camera, both wings spread to the left and right seen edge-on, tail fins standing up, perfectly symmetrical.", '_rear', 1280, 640)
    q("Show the starfighter from the first reference image in an exact front view from directly ahead at nose height: level flight, the nose points at the camera, both wings spread to the left and right seen edge-on, perfectly symmetrical.", '_nose', 1280, 640)


def cut(id, k):
    f = os.path.join(CD, id + k + '.png'); mk = os.path.join(VD, id + k + '_mask.png')
    im = Image.open(f).convert('RGB')
    if os.path.exists(mk): m = np.asarray(Image.open(mk).convert('L').resize(im.size)) > 110
    else:                                                       # flat studio backdrop: cut out here, without waiting for the GPU
        from split import fg_mask
        m = fg_mask(np.asarray(im))
    lb, n = ndi.label(m)
    sz = ndi.sum(m, lb, range(1, n + 1)); m = np.isin(lb, [i + 1 for i in range(n) if sz[i] > sz.max() * .02]); ys, xs = np.where(m)
    a = Image.fromarray(np.dstack([np.asarray(im), (ndi.gaussian_filter(m.astype(np.float32), .8) * 255).astype(np.uint8)])); return a.crop((xs.min() - 1, ys.min() - 1, xs.max() + 2, ys.max() + 2))


def put(crop, name, size, scale):
    w, h = max(1, round(crop.width * scale[0])), max(1, round(crop.height * scale[1])); q = crop.resize((w, h), Image.LANCZOS); cv = Image.new('RGBA', (size, size), (0, 0, 0, 0)); cv.paste(q, ((size - w) // 2, (size - h) // 2))
    b = Image.new('RGB', (size, size), (0, 0, 0)); b.paste(cv, mask=cv.split()[3]); b.save(os.path.join(IN, name)); return name


def views(c, size=1024, pad=1.12):
    """front = top side, left = starboard, back = belly, right = port (all nose up), at one shared scale"""
    id = c['id']
    if not os.path.exists(os.path.join(CD, id + '_side.png')): return None
    T, S, B = cut(id, ''), cut(id, '_side').transpose(Image.ROTATE_90), cut(id, '_belly'); L = T.height; side = max(L, T.width) * pad; k = size / side; o = {}
    o['front'] = put(T, f'v_{id}_front.png', size, (k, k))
    r = L / S.height; o['left'] = put(S, f'v_{id}_left.png', size, (k * r, k * r)); o['right'] = put(S.transpose(Image.FLIP_LEFT_RIGHT), f'v_{id}_right.png', size, (k * r, k * r))
    o['back'] = put(B, f'v_{id}_back.png', size, (k * T.width / B.width, k * L / B.height))
    return o
