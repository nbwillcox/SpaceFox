"""Hearth: the game's own typeface, drawn as strokes on a small grid (swept corners top-left and bottom-right, like a
starfighter wing). Writes assets/ui/hearth-{bold,text}.woff. Run with a Python that has fontTools."""
import math, os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'assets', 'ui')
G = {
 'A': '0,0 0,5 1,6 4,6 4,0|0,2.5 4,2.5', 'B': '0,3 3.2,3 3.8,3.6 3.8,5.4 3.2,6 0,6 0,0 3.2,0 4,.8 4,2.2 3.2,3', 'C': '4,6 1,6 0,5 0,0 4,0', 'D': '0,0 0,6 2.8,6 4,4.8 4,1.2 2.8,0 z', 'E': '4,6 0,6 0,0 4,0|0,3 3.3,3', 'F': '4,6 0,6 0,0|0,3 3.3,3', 'G': '4,6 1,6 0,5 0,0 3,0 4,1 4,3 2,3', 'H': '0,0 0,6|4,0 4,6|0,3 4,3', 'I': '0,0 0,6', 'J': '3.4,6 3.4,1 2.4,0 0,0 0,1.5', 'K': '0,0 0,6|0,3 1.4,3 4,6|1.4,3 4,0', 'L': '0,6 0,0 3.8,0', 'M': '0,0 0,6 2.4,2.8 4.8,6 4.8,0', 'N': '0,0 0,6 4,0 4,6', 'O': '0,0 0,5 1,6 4,6 4,1 3,0 z', 'P': '0,0 0,6 3,6 4,5 4,3.7 3.1,2.7 0,2.7', 'Q': '0,0 0,5 1,6 4,6 4,1 3,0 z|2.3,1.7 4.1,-.3', 'R': '0,0 0,6 3,6 4,5 4,3.7 3.1,2.7 0,2.7|1.9,2.7 4,0', 'S': '4,6 1,6 0,5 0,4 1,3 3,3 4,2 4,1 3,0 0,0', 'T': '0,6 4.2,6|2.1,6 2.1,0', 'U': '0,6 0,0 3,0 4,1 4,6', 'V': '0,6 2.1,0 4.2,6', 'W': '0,6 1,0 2.6,4.2 4.2,0 5.2,6', 'X': '0,0 4,6|0,6 4,0', 'Y': '0,6 2,2.9 4,6|2,2.9 2,0', 'Z': '0,6 4,6 0,0 4,0',
 '0': '0,0 0,5 1,6 3.8,6 3.8,1 2.8,0 z|1.9,2.5 1.9,3.5', '1': '0,4.8 1.2,6 1.2,0', '2': '0,6 3,6 3.9,5.1 3.9,3.9 3,3 1,3 0,2 0,0 3.9,0', '3': '0,6 3,6 3.9,5.1 3.9,3.8 3.1,3 1,3|3.1,3 3.9,2.2 3.9,.9 3,0 0,0', '4': '3,0 3,6 0,3 0,1.8 4,1.8', '5': '3.9,6 0,6 0,3.4 3,3.4 3.9,2.5 3.9,.9 3,0 0,0', '6': '3.6,6 1,6 0,5 0,0 3,0 3.9,.9 3.9,2.4 3,3.3 0,3.3', '7': '0,6 3.9,6 1.4,0', '8': '1,3 .2,3.8 .2,5.2 1,6 2.9,6 3.7,5.2 3.7,3.8 2.9,3 3.9,2.1 3.9,.9 3,0 .9,0 0,.9 0,2.1 z|1,3 2.9,3', '9': '.3,0 2.9,0 3.9,1 3.9,6 .9,6 0,5.1 0,3.6 .9,2.7 3.9,2.7',
 'a': '.2,4 2.4,4 3.2,3.2 3.2,0 .8,0 0,.7 0,1.6 .8,2.3 3.2,2.3', 'b': '0,6 0,0 2.4,0 3.2,.8 3.2,3.2 2.4,4 0,4', 'c': '2.9,4 .8,4 0,3.2 0,.8 .8,0 2.9,0', 'd': '3.2,6 3.2,0 .8,0 0,.8 0,3.2 .8,4 3.2,4', 'e': '0,2 3.2,2 3.2,3.2 2.4,4 .8,4 0,3.2 0,.8 .8,0 3,0', 'f': '2.3,6 1.4,6 .7,5.3 .7,0|0,4 2.1,4', 'g': '3.2,0 .8,0 0,.8 0,3.2 .8,4 3.2,4 3.2,-1 2.4,-1.8 .3,-1.8', 'h': '0,6 0,0|0,4 2.4,4 3.2,3.2 3.2,0', 'i': '0,0 0,4|@0,5.6', 'j': '.9,4 .9,-1.2 .3,-1.8 -.1,-1.8|@.9,5.6', 'k': '0,6 0,0|0,1.9 1,1.9 3,4|1,1.9 3.1,0', 'l': '0,6 0,.7 .7,0 1.1,0', 'm': '0,0 0,4 1.8,4 2.4,3.4 2.4,0|2.4,3.4 3,4 4.1,4 4.8,3.3 4.8,0', 'n': '0,0 0,4 2.4,4 3.2,3.2 3.2,0', 'o': '.8,0 0,.8 0,3.2 .8,4 2.4,4 3.2,3.2 3.2,.8 2.4,0 z', 'p': '0,-1.8 0,4 2.4,4 3.2,3.2 3.2,.8 2.4,0 0,0', 'q': '3.2,-1.8 3.2,4 .8,4 0,3.2 0,.8 .8,0 3.2,0', 'r': '0,0 0,4|0,3 1,4 2.1,4', 's': '3,4 .7,4 0,3.4 0,2.6 .6,2 2.5,2 3.1,1.4 3.1,.6 2.5,0 0,0', 't': '.7,5.5 .7,.7 1.4,0 2.2,0|0,4 2.1,4', 'u': '0,4 0,.8 .8,0 3.2,0|3.2,4 3.2,0', 'v': '0,4 1.6,0 3.2,4', 'w': '0,4 .9,0 2.3,3 3.7,0 4.6,4', 'x': '0,0 3.1,4|0,4 3.1,0', 'y': '0,4 0,.8 .8,0 3.2,0|3.2,4 3.2,-1 2.4,-1.8 .3,-1.8', 'z': '0,4 3,4 0,0 3,0',
 '.': '@0,0', ',': '.5,.4 0,-1.3', '!': '0,6 0,1.9|@0,0', '?': '0,6 2.6,6 3.4,5.2 3.4,3.9 2.6,3.1 1.5,3.1 1.5,1.9|@1.5,0', ':': '@0,.6|@0,3.4', ';': '.3,.6 0,-.8|@.3,3.4', "'": '0,6 0,4.7', '"': '0,6 0,4.7|1.5,6 1.5,4.7', '-': '0,2.6 2.2,2.6', '+': '0,2.7 3,2.7|1.5,1.2 1.5,4.2', '/': '0,-.6 2.8,6.6', '(': '1.1,6.6 0,5.3 0,.7 1.1,-.6', ')': '0,6.6 1.1,5.3 1.1,.7 0,-.6', '[': '1.2,6.6 0,6.6 0,-.6 1.2,-.6', ']': '0,6.6 1.2,6.6 1.2,-.6 0,-.6', '%': '0,0 4,6|@.4,5.4|@3.6,.6', '&': '4,0 .7,4.4 .7,5.3 1.4,6 2.3,6 3,5.3 3,4.6 0,2 0,.9 .9,0 2.4,0 4,2.2', '=': '0,3.6 3,3.6|0,1.8 3,1.8', '_': '0,-1 4,-1', '*': '0,3.4 2.6,5.4|0,5.4 2.6,3.4|1.3,2.9 1.3,5.9', '#': '.8,0 1.4,6|2.6,0 3.2,6|0,2 3.8,2|.2,4 4,4', '<': '2.6,5 0,2.7 2.6,.4', '>': '0,5 2.6,2.7 0,.4', '|': '0,-1 0,7', '\u00b7': '@0,2.7', '\u00d7': '0,1.2 3,4.2|0,4.2 3,1.2', '\u2013': '0,2.6 3.2,2.6', '\u2014': '0,2.6 4.6,2.6', '\u2019': '.3,6 0,4.7', '\u2018': '0,6 .3,4.7', '\u201c': '0,6 .3,4.7|1.5,6 1.8,4.7', '\u201d': '.3,6 0,4.7|1.8,6 1.5,4.7', '\u2026': '@0,0|@1.9,0|@3.8,0', '\u2713': '0,2.6 1.5,.6 4.2,5.4',
}
STAR = [(2.2 + 2.6 * (1 if i % 2 == 0 else .42) * math.sin(i * math.pi / 5), 3 + 2.8 * (1 if i % 2 == 0 else .42) * math.cos(i * math.pi / 5)) for i in range(10)]


def offset(P, w, closed):
    """left and right outlines of a stroke with mitred (or, when sharp, bevelled) corners"""
    n = len(P); L, R = [], []
    def nrm(a, b): dx, dy = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dy) or 1; return -dy / l, dx / l
    for i in range(n):
        p = P[i]; a = nrm(P[i - 1], p) if closed or i > 0 else None; b = nrm(p, P[(i + 1) % n]) if closed or i < n - 1 else None
        if a is None or b is None: m = a or b; L.append((p[0] + m[0] * w, p[1] + m[1] * w)); R.append((p[0] - m[0] * w, p[1] - m[1] * w)); continue
        mx, my = a[0] + b[0], a[1] + b[1]; d = (mx * mx + my * my) / 2
        if d > .42: k = w / d; L.append((p[0] + mx * k, p[1] + my * k)); R.append((p[0] - mx * k, p[1] - my * k))
        else:                                                    # sharp turn: cut the outside flat, keep the inside corner short
            left = a[0] * b[1] - a[1] * b[0] > 0; k = w / max(d, .3)
            for S, s in ((L, 1), (R, -1)):
                if (s > 0) != left: S += [(p[0] + s * a[0] * w, p[1] + s * a[1] * w), (p[0] + s * b[0] * w, p[1] + s * b[1] * w)]
                else: S.append((p[0] + s * mx * k * .8, p[1] + s * my * k * .8))
    return L, R


def area(P): return sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P))) / 2


def glyph(spec, w, cw, H, sb):
    subs = []; xm = 0
    for s in spec.split('|'):
        if s[0] == '@': x, y = map(float, s[1:].split(',')); subs.append(('dot', (x, y))); xm = max(xm, x); continue
        cl = s.endswith(' z'); P = [tuple(map(float, q.split(','))) for q in (s[:-2] if cl else s).split()]; subs.append(('z' if cl else 'o', P)); xm = max([xm] + [p[0] for p in P])
    sx, sy = (cw - w) / 4, (H - w) / 6; X = lambda p: (sb + w / 2 + p[0] * sx, w / 2 + p[1] * sy); C = []
    for k, P in subs:
        if k == 'dot': x, y = X(P); r = w * .56; C.append(([(x - r, y - r), (x - r, y + r), (x + r, y + r), (x + r, y - r)], 1)); continue
        L, R = offset([X(p) for p in P], w / 2, k == 'z')
        if k == 'z': a, b = (L, R) if abs(area(L)) > abs(area(R)) else (R, L); C += [(a, 1), (b, -1)]
        else: C.append((L + R[::-1], 1))
    pen = TTGlyphPen(None)
    for P, d in C:
        P = [(round(x), round(y)) for x, y in P]; P = [p for i, p in enumerate(P) if p != P[i - 1]]
        if (area(P) < 0) != (d > 0): P = P[::-1]                 # solid parts run clockwise, holes the other way
        pen.moveTo(P[0]); [pen.lineTo(p) for p in P[1:]]; pen.closePath()
    return pen.glyph(), round(sb * 2 + w + xm * sx)


def build(name, style, w, cw, sb, file):
    H = 700; glyphs, adv, cmap = {}, {}, {}
    p = TTGlyphPen(None); p.moveTo((50, 0)); p.lineTo((50, 700)); p.lineTo((400, 700)); p.lineTo((400, 0)); p.closePath(); glyphs['.notdef'] = p.glyph(); adv['.notdef'] = 450; glyphs['space'] = TTGlyphPen(None).glyph(); adv['space'] = 250; cmap[32] = cmap[160] = 'space'
    for ch, s in G.items(): n = 'u%04X' % ord(ch); glyphs[n], adv[n] = glyph(s, w, cw, H, sb); cmap[ord(ch)] = n
    p = TTGlyphPen(None); P = [(round(sb + x * 105), round(40 + y * 105)) for x, y in STAR]; P = P if area(P) < 0 else P[::-1]; p.moveTo(P[0]); [p.lineTo(q) for q in P[1:]]; p.closePath(); glyphs['star'] = p.glyph(); adv['star'] = round(sb * 2 + 4.7 * 105); cmap[0x2605] = 'star'
    for a, b in ((0x2212, 0x2d), (0x2011, 0x2d)): cmap[a] = cmap[b]
    fb = FontBuilder(1000, isTTF=True); order = list(glyphs); fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs); gt = fb.font['glyf']; fb.setupHorizontalMetrics({n: (adv[n], getattr(gt[n], 'xMin', 0) if gt[n].numberOfContours else 0) for n in order}); fb.setupHorizontalHeader(ascent=860, descent=-260); fb.setupNameTable({'familyName': name, 'styleName': style, 'copyright': 'Drawn for SpaceFox, CC BY-NC 4.0'}); fb.setupOS2(sTypoAscender=860, sTypoDescender=-260, usWinAscent=900, usWinDescent=300, sxHeight=490, sCapHeight=700, usWeightClass=800 if 'Bold' in style else 500); fb.setupPost()
    fb.font.save(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tex', file + '.ttf')); fb.font.flavor = 'woff'; fb.save(os.path.join(OUT, file + '.woff')); print(file, len(order), os.path.getsize(os.path.join(OUT, file + '.woff')))


build('Hearth', 'Bold', 118, 500, 44, 'hearth-bold'); build('Hearth', 'Regular', 88, 462, 44, 'hearth-text')
from PIL import Image, ImageDraw, ImageFont
T = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tex'); im = Image.new('RGB', (1500, 640), (8, 12, 30)); d = ImageDraw.Draw(im); y = 14
for f, z, t in (('hearth-bold', 62, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), ('hearth-bold', 62, '0123456789 SHIELD 12,480 x3!'), ('hearth-bold', 34, 'WARNING: BULWARK APPROACHING  STAGE 1  EMBER CANYON'), ('hearth-text', 40, 'abcdefghijklmnopqrstuvwxyz 0123456789'), ('hearth-text', 30, 'All systems green, Captain! The Firebrand is purring like a space-kitten.'), ('hearth-text', 30, "Regent's own war machine - six claws & a shield ring (75%)? \u2605 \u00b7 \u2713"), ('hearth-text', 20, 'Tap fire to shoot. Hold it to charge and lock on. Roll with Q / E, or double-tap a side.'), ('hearth-bold', 20, 'RETRIES  LASER II  BOMBS 3  CREDITS 1,250')): d.text((20, y), t, font=ImageFont.truetype(os.path.join(T, f + '.ttf'), z), fill=(230, 244, 255)); y += int(z * 1.35)
im.save(os.path.join(os.path.dirname(T), 'log', 'font.png'))
