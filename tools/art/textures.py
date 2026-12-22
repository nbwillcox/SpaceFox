"""Seamless ground and building textures, painted skies and menu art. python textures.py gen|post [ids...]"""
import os, sys, time, shutil
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from comfy import *
TD = os.path.join(ROOT, 'tex'); os.makedirs(TD, exist_ok=True)
AS = os.path.join(os.path.dirname(ROOT), 'assets'); os.makedirs(os.path.join(AS, 'tex'), exist_ok=True); os.makedirs(os.path.join(AS, 'ui'), exist_ok=True)

S = ("Seamless tileable texture seen exactly from {v}, flat even lighting, no shadows cast from outside, no perspective, no objects, no text, uniform detail across the whole image, "
     "hyper-detailed AAA sci-fi game material, warm lived-in and slightly gritty, painterly colour variation, crisp medium-size details. ")
TOP, WALL = 'directly above', 'straight ahead'
T = {   # id: (view, prompt, normal strength)
    'g_canyon': (WALL, "Layered red-orange desert sandstone cliff face, strong horizontal strata bands in rust, ochre and cream, chunky angular ledges, deep cracks", 2.4),
    'g_sand': (TOP, "Rust-orange canyon ground of packed sand, gravel and small flat sandstone slabs, a few dry tufts", 1.6),
    'g_slate': (WALL, "Cool grey-blue slate coastal cliff face, thin angular stacked layers, wet dark crevices, small patches of moss and lichen", 2.3),
    'g_shore': (TOP, "Wet grey pebble shore with dark sand, small shells and strands of green seaweed", 1.5),
    'g_basalt': (WALL, "Black volcanic basalt cliff with angular columns and facets, thin bright glowing orange lava cracks, soot", 2.4),
    'g_slag': (TOP, "Dark cooled slag and iron cinder ground, crusty plates with glowing orange embers between them", 1.6),
    'g_lava': (TOP, "Molten metal and lava surface, dark cooled crust plates separated by bright glowing orange and yellow molten cracks", 1.4),
    's_hull': (WALL, "Spaceship station interior wall of rectangular blue-grey steel panels with seams, bolts, small vents, stencilled orange stripes, scratches and warm grime", 1.8),
    's_hulldark': (WALL, "Evil fortress wall of dark crimson-black armour plates in rectangular panels with brass trim strips, bolts, grills, soot and scratches", 1.8),
    's_deck': (TOP, "Spaceship floor of dark steel anti-slip deck plates in a square grid with seams, bolts, worn yellow edge paint, oil stains", 1.6),
    's_pipes': (WALL, "Dense wall of parallel horizontal pipes, cables and hoses in dark steel, copper and faded orange, with clamps and small valves", 2.4),
}
SKY = ("Wide matte painting backdrop for a AAA sci-fi video game, ultra detailed, painterly, epic depth, cozy warm mood with a slightly gritty edge. {p} No characters, no spaceships in the foreground, no text, no frame. ")
HZ = " The flat horizon line lies in the lower fifth of the image."
SKIES = {   # id: (prompt, width, height)
    'sky_canyon': ("Sunset over an endless red rock canyon land: a gigantic peach-coloured ringed gas planet low in a purple and orange sky, thin glowing clouds, layered hazy mesas and rock towers far away with tiny warm lights of mining towns." + HZ, 2048, 1024),
    'sky_water': ("Misty turquoise dawn over a calm glassy ocean world: two pale moons, soft pink and mint clouds, far away hazy blue sea stacks and a tiny lighthouse with a warm light." + HZ, 2048, 1024),
    'sky_foundry': ("Smoke-filled night sky over a gigantic volcanic foundry world: orange fire glow at the horizon, black smoke columns, silhouettes of enormous smokestacks, cranes and blast furnaces with tiny warm windows, floating embers." + HZ, 2048, 1024),
    'sky_belt': ("Deep space above an asteroid belt: thousands of distant brown and amber asteroids forming a wide diagonal band, a big banded rust-coloured planet lit from the right, soft teal and amber dust nebula, rich stars.", 2048, 1152),
    'sky_nebula': ("Deep space inside a gigantic colourful nebula: towering violet, magenta and teal gas pillars lit from within by warm young stars, dense star clusters, glowing wisps.", 2048, 1152),
    'sky_fleet': ("Deep space battle front: a dark ocean planet with glowing orange cities at the lower right, cold blue and crimson nebula, dozens of tiny distant silhouettes of armada warships with small lit windows, bright distant star.", 2048, 1152),
    'sky_station': ("Deep space view with a pale blue ice giant planet and its thin rings, silent dark teal nebula, sparse stars, a tiny distant wrecked space station.", 2048, 1152),
}
SHIPREF = "the cream-white and burnt-orange starfighter with amber canopy, two round engine nacelles and orange wing stripes from the first reference image"
FOXREF = "the orange female fox captain in the black pilot vest with orange shoulder pads from the second reference image"
UI = {   # id: (w, h, prompt, reference names in IN or None)
    'title': (1792, 1024, f"Epic cinematic key art for a sci-fi rail shooter video game: {SHIPREF} banking hard toward the viewer through a red rock canyon over turquoise water, blue engine glow and vapour trails, laser bolts and an exploding crimson enemy drone behind it, a gigantic peach-coloured ringed planet at sunset in the sky. Hyper-detailed AAA render, warm and slightly gritty, volumetric light. The ship is in the right half of the image, the left third is calm sky and canyon. No text.", ['ref_firebrand.png']),
    'hangar': (1792, 1024, "Cozy cluttered sci-fi hangar workshop of a frog mechanic inside an old carrier ship: warm hanging lamps, tool walls, workbench with coffee mug, cables, crates, potted plants, string lights, a cream and orange starfighter half visible under maintenance on the right, big bay door open to a starry sky with a ringed planet. Hyper-detailed AAA environment render, warm light, slightly gritty, no characters, no text", None),
    'ending': (1792, 1024, f"Cinematic victory scene for a sci-fi game: {SHIPREF} and two wingmate starfighters, one mint teal and one cobalt blue, flying home toward a warm sunrise behind a green and blue planet, broken dark fortress debris drifting behind them, peaceful golden light. Hyper-detailed AAA render, no text.", ['ref_firebrand.png']),
    'planet_s1': (512, 512, "One single round planet, rusty red canyon desert world with turquoise river lines and a thin tilted ring", None),
    'planet_s2a': (512, 512, "One single dense round cluster of brown and amber asteroids orbiting a tiny molten core", None),
    'planet_s2b': (512, 512, "One single round planet, glassy turquoise ocean world with swirling white clouds and small islands", None),
    'planet_s3a': (512, 512, "One single round planet, black volcanic foundry world covered with glowing orange lava rivers and tiny factory lights", None),
    'planet_s3b': (512, 512, "One single derelict round space station with broken ring segments, dark blue steel, few cold cyan lights", None),
    'planet_s4': (512, 512, "One single round swirling violet and teal nebula orb with bright young stars inside", None),
    'planet_s5': (512, 512, "One single round golden warp gate ring with a swirling magenta and amber wormhole vortex inside", None),
    'planet_s6': (512, 512, "One single huge dark slate-blue armoured carrier warship with golden command tower and magenta lights, three quarter view", None),
    'planet_s7': (512, 512, "One single round evil fortress space station, dark crimson and gold armour, golden crown-like spikes on top, glowing magenta core", None),
}
UI['logo'] = (1536, 768, 'Retro 1990s console space shooter logo that reads exactly "SPACEFOX" in one line of sharp angular italic chrome letters with burnt orange to gold gradient faces, dark navy bevelled 3D extrusion and thin cyan edge light, a swept starfighter wing shape cutting through behind the letters, a stylised fox head emblem in the letter O, crisp clean edges, professional game logo, centered, plain solid light grey background, no other text', 'q')
ICONS = {}


def ztile(prompt, prefix, size=1024, seed=1, steps=9):
    """Z-Image with the latent rolled by half a tile between steps, so the edges are painted as the middle: truly seamless"""
    g = G(); m = g.n('UNETLoader', unet_name='z_image_turbo_bf16.safetensors', weight_dtype='default'); c = g.n('CLIPLoader', clip_name='qwen_3_4b.safetensors', type='lumina2', device='default'); v = g.n('VAELoader', vae_name='ae.safetensors')
    p = g.n('CLIPTextEncode', text=prompt, clip=c[0]); z = g.n('ConditioningZeroOut', conditioning=p[0]); s = g.n('ModelSamplingAuraFlow', model=m[0], shift=3.0); L = g.n('EmptySD3LatentImage', width=size, height=size, batch_size=1); H = size // 2
    def roll(l, dx, dy):
        # wrap-around shift built from crops and pastes
        out = l
        for ax, d in ((0, dx), (1, dy)):
            if not d: continue
            a = g.n('LatentCrop', samples=out[0], width=size - d if ax == 0 else size, height=size if ax == 0 else size - d, x=d if ax == 0 else 0, y=0 if ax == 0 else d)
            b = g.n('LatentCrop', samples=out[0], width=d if ax == 0 else size, height=size if ax == 0 else d, x=0, y=0)
            o = g.n('LatentComposite', samples_to=out[0], samples_from=a[0], x=0, y=0, feather=0); out = g.n('LatentComposite', samples_to=o[0], samples_from=b[0], x=size - d if ax == 0 else 0, y=0 if ax == 0 else size - d, feather=0)
        return out
    l = L
    for i in range(steps):
        l = g.n('KSamplerAdvanced', model=s[0], add_noise='enable' if i == 0 else 'disable', noise_seed=seed, steps=steps, cfg=1.0, sampler_name='euler', scheduler='simple', positive=p[0], negative=z[0], latent_image=l[0], start_at_step=i, end_at_step=i + 1, return_with_leftover_noise='enable' if i < steps - 1 else 'disable')
        if i < steps - 1: l = roll(l, H, 0 if i % 2 else H) if i % 3 != 2 else roll(l, 0, H)
    # decode with a wrapped border, cropped off afterwards
    B = 128; big = g.n('EmptySD3LatentImage', width=size + 2 * B, height=size + 2 * B, batch_size=1); o = big
    for yy in (B - size, B, B + size):
        for xx in (B - size, B, B + size):
            x0, y0 = max(0, -xx), max(0, -yy); w, h = min(size - x0, size + 2 * B - max(0, xx)), min(size - y0, size + 2 * B - max(0, yy))
            o = g.n('LatentComposite', samples_to=o[0], samples_from=g.n('LatentCrop', samples=l[0], width=w, height=h, x=x0, y=y0)[0], x=max(0, xx), y=max(0, yy), feather=0)
    g.n('SaveImage', images=g.n('VAEDecode', samples=o[0], vae=v[0])[0], filename_prefix=prefix); f = run(g)[0]
    im = Image.open(f).convert('RGB').crop((B, B, B + size, B + size)); os.remove(f); return im


def gen(ids):
    for i in ids:
        dst = os.path.join(TD, i + '.png')
        if os.path.exists(dst): continue
        t = time.time()
        try:
            if i in T: v, p, _ = T[i]; ztile(p + '. ' + S.format(v=v), 'tmp/t_' + i, 1024, 31).save(dst)
            elif i in SKIES: shutil.move(zimage(SKY.format(p=SKIES[i][0]), 'tmp/k_' + i, SKIES[i][1], SKIES[i][2], 77)[0], dst)
            elif i in UI:
                w, h, p, ref = UI[i]; shutil.move((q21(p, 'tmp/u_' + i, [] if ref == 'q' else ref, seed=9, w=w, h=h) if ref else zimage(p + (', hyper-detailed AAA game render, centered, whole object in frame, plain solid light grey background, soft light, no text' if i.startswith('planet_') else ''), 'tmp/u_' + i, w * (2 if i.startswith('planet_') else 1), h * (2 if i.startswith('planet_') else 1), 55))[0], dst)
            elif i.startswith('ico_'): shutil.move(zimage("Game UI icon, " + ICONS[i[4:]] + ", glossy 3D render, bold simple silhouette, centered, front view, plain solid light grey background, soft studio light, no text", 'tmp/i_' + i, 768, 768, 5)[0], dst)
        except Exception as e: print('FAIL', i, str(e)[:500], flush=True); continue
        print('tex', i, round(time.time() - t, 1), flush=True)
    print('DONE tex', flush=True)


GRADE = {}
ORGANIC = ['g_canyon', 'g_sand', 'g_slate', 'g_shore', 'g_basalt', 'g_slag', 'g_lava']      # no regular joints, so a patch can go anywhere


def cut(E):
    """cheapest path along axis 0 -> column per row, closed around the wrap"""
    n = len(E); C = np.vstack([E, E, E]).copy(); w = C.shape[1]
    for r in range(1, 3 * n): p = C[r - 1]; C[r] += np.minimum(np.minimum(np.concatenate([[1e9], p[:-1]]), p), np.concatenate([p[1:], [1e9]]))
    k = int(C[-1].argmin()); out = np.zeros(3 * n, int); out[-1] = k
    for r in range(3 * n - 2, -1, -1): lo = max(0, k - 1); k = lo + int(C[r, lo:min(w, k + 2)].argmin()); out[r] = k
    return out[n:2 * n]


def heal(a, half=88, ov=56):
    """hide straight seams (middle and border, both ways) under strips from elsewhere in the picture, joined along the least visible path"""
    for ax in (0, 1):
        b = np.moveaxis(a, ax, 1).copy(); n = b.shape[1]                     # seams now run down the columns 0 and n/2
        for c in (n // 2, 0):
            b = np.roll(b, n // 2 - c, 1); x0, x1 = n // 2 - half, n // 2 + half; dst = b[:, x0:x1]; best = None
            for off in range(half + 20, n // 2 - half - 20, 24):
                for sg in (1, -1):
                    for ry in range(0, n, n // 8):
                        src = np.roll(np.roll(b, sg * off, 1), ry, 0)[:, x0:x1]; e = ((src[::4, :ov:4] - dst[::4, :ov:4]) ** 2).mean() + ((src[::4, -ov::4] - dst[::4, -ov::4]) ** 2).mean()
                        if best is None or e < best[0]: best = (e, src)
            src = best[1]; L = cut(ndi.gaussian_filter(((src[:, :ov] - dst[:, :ov]) ** 2).sum(2), 1)); Rr = cut(ndi.gaussian_filter(((src[:, -ov:] - dst[:, -ov:]) ** 2).sum(2), 1)) + 2 * half - ov
            X = np.arange(2 * half)[None]; m = ((X >= L[:, None]) & (X <= Rr[:, None])).astype(np.float32); m = ndi.gaussian_filter(m, (1.6, 1.6), mode=('wrap', 'nearest'))[..., None]; b[:, x0:x1] = dst * (1 - m) + src * m; b = np.roll(b, c - n // 2, 1)
        a = np.moveaxis(b, 1, ax)
    return a


def normal_from(im, k):
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255; l = a @ np.array([0.35, 0.5, 0.15], np.float32); H = np.zeros_like(l)
    for s, w in ((1.2, 0.5), (3, 0.9), (8, 1.4)): H += w * (ndi.gaussian_filter(l, s * 0.5, mode='wrap') - ndi.gaussian_filter(l, s * 6, mode='wrap'))
    H = np.tanh(H * 2.2) * 0.5; dx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * k * 3.2; dy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * k * 3.2
    n = np.dstack([-dx, dy, np.ones_like(H)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8))


def post(ids):
    from process import manifest, webp
    up = {}
    for i in ids:
        src = os.path.join(TD, i + '.png')
        if not os.path.exists(src): continue
        im = Image.open(src).convert('RGB')
        if i in T:
            a = np.asarray(im).astype(np.float32) / 255; a = heal(a) if i in ORGANIC else a; low = np.dstack([ndi.gaussian_filter(a[..., c], 150, mode='wrap') for c in range(3)]); a = np.clip(a - (low - low.mean((0, 1))) * 0.75, 0, 1)   # even out blotches that would show the repeat
            n = 28                                          # spread any leftover step at the borders over a few pixels
            for ax in (0, 1):
                b = np.moveaxis(a, ax, 0); d = ndi.gaussian_filter1d(b[0] - b[-1], 3, axis=0, mode='wrap') / 2; r = np.linspace(1, 0, n)[:, None, None]; b[:n] -= d[None] * r; b[-n:] += d[None] * r[::-1]
            gsat, gmul = GRADE.get(i, (1, 1)); l = a.mean(2, keepdims=True); a = np.clip((l + (a - l) * gsat) * np.array(gmul), 0, 1)
            im = Image.fromarray((a * 255).astype(np.uint8)); open(os.path.join(AS, 'tex', i + '_c.webp'), 'wb').write(webp(im, 80)); open(os.path.join(AS, 'tex', i + '_n.webp'), 'wb').write(webp(normal_from(im, T[i][2]).resize((512, 512), Image.LANCZOS), 82))
            up[i + '_c'] = {'f': f'tex/{i}_c.webp'}; up[i + '_n'] = {'f': f'tex/{i}_n.webp', 'srgb': 0}
        elif i in SKIES:
            open(os.path.join(AS, 'tex', i + '.webp'), 'wb').write(webp(im.transpose(Image.FLIP_TOP_BOTTOM), 84)); up[i] = {'f': f'tex/{i}.webp', 'clamp': 1}
        elif i.startswith('planet_'):
            m = mask(put_in(src, i + '.png'), 'tmp/mi'); al = Image.open(m[0]).convert('L').resize(im.size); os.remove(m[0]); q = im.convert('RGBA'); q.putalpha(al); q = q.crop(al.point(lambda v: 255 if v > 40 else 0).getbbox()); s = max(q.size); c = Image.new('RGBA', (s, s)); c.paste(q, ((s - q.width) // 2, (s - q.height) // 2)); open(os.path.join(AS, 'ui', i + '.webp'), 'wb').write(webp(c.resize((256, 256), Image.LANCZOS), 86))
        elif i == 'logo':
            m = mask(put_in(src, 'logo.png'), 'tmp/mi'); al = Image.open(m[0]).convert('L').resize(im.size); os.remove(m[0]); q = im.convert('RGBA'); q.putalpha(al); q = q.crop(al.point(lambda v: 255 if v > 40 else 0).getbbox()); q.thumbnail((1100, 700), Image.LANCZOS); open(os.path.join(AS, 'ui', 'logo.webp'), 'wb').write(webp(q, 88))
        elif i in UI: open(os.path.join(AS, 'ui', i + '.webp'), 'wb').write(webp(im, 82))
        elif i.startswith('ico_'):
            m = mask(put_in(src, i + '.png'), 'tmp/mi'); al = Image.open(m[0]).convert('L').resize(im.size); os.remove(m[0]); q = im.convert('RGBA'); q.putalpha(al); q = q.crop(al.point(lambda v: 255 if v > 40 else 0).getbbox()); s = max(q.size); c = Image.new('RGBA', (s, s)); c.paste(q, ((s - q.width) // 2, (s - q.height) // 2)); open(os.path.join(AS, 'ui', i + '.webp'), 'wb').write(webp(c.resize((128, 128), Image.LANCZOS), 88))
    manifest(tex=up); print('posted', len(up))


ALL = list(T) + list(SKIES) + list(UI) + ['ico_' + k for k in ICONS]
if __name__ == '__main__': (gen if sys.argv[1] == 'gen' else post)(sys.argv[2:] or ALL)
