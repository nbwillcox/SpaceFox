"""Radio portraits: every mood of the squadron repainted large, once with a resting and once with a talking mouth.
python face.py gen | post"""
import os, sys, time, shutil
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from comfy import *
FD = os.path.join(ROOT, 'face'); os.makedirs(FD, exist_ok=True); ART = os.path.join(os.path.dirname(os.path.dirname(ROOT)), 'spaceFoxArt'); UIO = os.path.join(os.path.dirname(ROOT), 'assets', 'ui')
LOOK = " Painted AAA sci-fi game character portrait, hyper-detailed fur, skin and fabric texture, warm rim light, cozy and slightly gritty, bust from the chest up, head large and centered, facing slightly to the left like the reference, inside a dim starfighter cockpit with softly blurred warm lamps and teal screens behind. Square image, no text, no frame."
WHO = {
    'moss': ("the friendly green frog mechanic with amber eyes, brown leather cap with brass goggles and orange utility vest", ['calm', 'happy', 'shock', 'grump', 'cheer', 'angry', 'gasp', 'nervous', 'laugh', 'worry', 'grin', 'smirk']),
    'vale': ("the confident orange female fox pilot captain with teal eyes, tousled orange hair, black flight vest with orange shoulder pads and a small cyan badge", ['cool', 'smug', 'excited', 'shout', 'surprise', 'fierce', 'smirk', 'warm', 'laugh', 'annoyed', 'worry', 'happy']),
    'juno': ("a cheeky young female raccoon mechanic pilot with a dark eye mask, round ears, bright green eyes, mint teal flight jacket with cream patches, headset with a small antenna and a grease smudge on her cheek", ['cool', 'cheer', 'worry', 'shout', 'smug']),
    'bram': ("a gruff old male badger veteran pilot with a white-striped black face, one torn ear, heavy grey eyebrows, blue eyes, cobalt blue armoured flight coat with a white stripe and a brass collar", ['cool', 'cheer', 'worry', 'shout', 'smug']),
}
MOOD = {'calm': 'calm friendly closed-mouth smile', 'happy': 'happy bright smile', 'shock': 'shocked, eyes wide, brows high', 'grump': 'grumpy sideways glare, mouth pulled down', 'cheer': 'cheering with joy, sparkling eyes', 'angry': 'angry frown', 'gasp': 'gasping in fright, huge eyes', 'nervous': 'nervous crooked grin, sweating a little', 'laugh': 'laughing with eyes squeezed shut', 'worry': 'worried, inner brows raised', 'grin': 'wide cheeky grin', 'smirk': 'sly half smirk, one brow up',
    'cool': 'cool confident look, slight smile', 'smug': 'smug half-lidded smile', 'excited': 'excited, bright eyes', 'shout': 'shouting an order, brows down, intense', 'surprise': 'surprised, brows up', 'fierce': 'fierce determined glare, teeth clenched', 'warm': 'warm gentle smile, soft eyes', 'annoyed': 'annoyed side look, flat mouth'}
OPEN = {'shock', 'gasp', 'laugh', 'shout', 'cheer', 'surprise', 'excited'}          # these rest with an open mouth, so their second picture closes it a little


def gen():
    late()
    for n, f in (('moss', 'frog-copilot-bust-sprites.png'), ('vale', 'starfox-bust-sprites.png')):
        im = Image.open(os.path.join(ART, f)).convert('RGB')
        for i in range(12): p = os.path.join(IN, f'f_{n}_{i}.png'); w = im.width / 6; h = im.height / 2; im.crop((int(i % 6 * w), int(i // 6 * h), int((i % 6 + 1) * w), int((i // 6 + 1) * h))).resize((724, 724), Image.LANCZOS).save(p)
    for w, (d, L) in WHO.items():
        for i, m in enumerate(L):
            a, b = os.path.join(FD, f'{w}_{m}.png'), os.path.join(FD, f'{w}_{m}_t.png'); t = time.time()
            try:
                if not os.path.exists(a):
                    refs = [f'f_{w}_{i}.png'] if w in ('moss', 'vale') else ([put_in(os.path.join(FD, f'{w}_cool.png'), f'f_{w}_cool.png')] if i else [])
                    if w in ('moss', 'vale') and i: refs.append(put_in(os.path.join(FD, f'{w}_{L[0]}.png'), f'f_{w}_base.png'))      # keep lighting, framing and outfit of the first one
                    p = (f"Repaint {d}, the character from the first reference image, with exactly that facial expression: {MOOD[m]}." if refs else f"Portrait of {d}. Expression: {MOOD[m]}.") + (" Match the framing, lighting, background and outfit of the " + ('second' if len(refs) > 1 else 'first') + " reference image exactly." if i else '') + LOOK
                    shutil.move(q21(p, f'tmp/f_{w}_{m}', refs, seed=21, w=768, h=768)[0], a)
                if not os.path.exists(b):
                    q = "Close the mouth to a small half-open shape as if between two words." if m in OPEN else "Open the mouth clearly as if in the middle of saying a word, showing a bit of tongue and teeth."
                    shutil.move(q21(f"Edit only the mouth of the character in the reference image. {q} Keep everything else pixel-identical: eyes, expression, head position, lighting, clothes, background.", f'tmp/g_{w}_{m}', [put_in(a, f'g_{w}_{m}.png')], seed=5, w=768, h=768)[0], b)
                print('face', w, m, round(time.time() - t, 1), flush=True)
            except Exception as e: print('FAIL face', w, m, str(e)[:300], flush=True)
    print('DONE face', flush=True)


LATE = {      # second tries, painted by the same model as the portraits
    'sky_nebula': (2048, 1152, "Wide matte painting backdrop for a AAA sci-fi video game: deep space inside a gigantic colourful nebula, soft towering clouds of violet, magenta and teal gas lit from within by a few warm young stars, fine glowing wisps, dense tiny stars, darker calm area in the lower half. Only gas and stars: no planets, no ships, no objects, no silhouettes, no creatures, no text. Ultra detailed, painterly, epic depth."),
    'sky_fleet': (2048, 1152, "Wide matte painting backdrop for a AAA sci-fi video game: high orbit above a huge dark ocean planet that fills the lower third as a curved horizon with a thin blue atmosphere glow and scattered glowing orange city lights, cold blue and crimson nebula clouds above, a bright distant star, far away a few tiny dark warship silhouettes in formation with lit windows. No foreground objects, no towers, no buildings, no text. Ultra detailed, painterly, epic depth."),
    'planet_s2b': (1024, 1024, "One single round alien ocean planet, glassy turquoise water with swirling white cloud bands, a few tiny round emerald islands and two small pale moons beside it, no continents, not Earth. Hyper-detailed AAA game render, centered, whole object in frame, plain solid light grey background, soft light, no text"),
}


def late():
    TD = os.path.join(ROOT, 'tex')
    for i, (w, h, p) in LATE.items():
        mk = os.path.join(TD, '.late_' + i)
        if os.path.exists(mk): continue
        t = time.time(); shutil.move(q21(p, 'tmp/l_' + i, [], seed=44, w=w, h=h)[0], os.path.join(TD, i + '.png')); open(mk, 'w').close(); print('late', i, round(time.time() - t, 1), flush=True)
    for i, c in (('planet_s6', 'queen'), ('planet_s7', 'crown')): shutil.copyfile(os.path.join(ROOT, 'concept', c + '.png'), os.path.join(TD, i + '.png'))


def post(C=256):
    from process import webp
    for w, (d, L) in WHO.items():
        S = Image.new('RGB', (C * len(L), C * 2)); ok = 0
        for i, m in enumerate(L):
            fa, fb = os.path.join(FD, f'{w}_{m}.png'), os.path.join(FD, f'{w}_{m}_t.png')
            if not os.path.exists(fa): print('missing', w, m); fa = fb = os.path.join(FD, f'{w}_{L[0]}.png')
            A = np.asarray(Image.open(fa).convert('RGB').resize((512, 512), Image.LANCZOS)).astype(np.float32); B = np.asarray(Image.open(fb if os.path.exists(fb) else fa).convert('RGB').resize((512, 512), Image.LANCZOS)).astype(np.float32)
            ga, gb = A.mean(2), B.mean(2); F = np.fft.fft2(ga - ga.mean()) * np.conj(np.fft.fft2(gb - gb.mean())); c = np.fft.ifft2(F / (np.abs(F) + 1e-6)).real; dy, dx = np.unravel_index(c.argmax(), c.shape); dy, dx = (dy + 256) % 512 - 256, (dx + 256) % 512 - 256
            if max(abs(dx), abs(dy)) <= 14: B = np.roll(B, (dy, dx), (0, 1))
            # only the part around the mouth may change, so the head never jumps while talking
            D = ndi.gaussian_filter(np.abs(A - B).mean(2), 5); Y, X = np.mgrid[0:512, 0:512]; zone = np.exp(-(((X - 256) / 215) ** 4 + ((Y - 330) / 165) ** 4)); k = np.clip(ndi.gaussian_filter(((D * zone) > 9).astype(np.float32), 9) * 1.7, 0, 1)[..., None]; T = A * (1 - k) + B * k
            for r, q in enumerate((A, T)): S.paste(Image.fromarray(q.clip(0, 255).astype(np.uint8)).resize((C, C), Image.LANCZOS), (i * C, r * C))
            ok += 1
        b = webp(S, 84); open(os.path.join(UIO, f'face_{w}.webp'), 'wb').write(b); print(w, ok, len(b) // 1024, 'KB')


if __name__ == '__main__': (gen if sys.argv[1] == 'gen' else post)()
