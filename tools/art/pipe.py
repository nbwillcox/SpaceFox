"""Batch pipeline. python pipe.py concept|sheet|mesh [ids...]   Resumable: finished files are skipped."""
import os, sys, time, shutil, json
from comfy import *
from catalog import C, BY, IDS, STYLE, LOOK, NATURE
D = {k: os.path.join(ROOT, k) for k in ('concept', 'sheet', 'views', 'raw')}
for p in D.values(): os.makedirs(p, exist_ok=True)
ART = os.path.join(os.path.dirname(os.path.dirname(ROOT)), 'spaceFoxArt')      # the original paintings, used as design references
sf = os.path.join(ROOT, 'seeds.json'); SEED = json.load(open(sf)) if os.path.exists(sf) else {}
GREY = " Plain solid light grey background, soft even studio lighting, no cast shadow, no text, no watermark."
KEEP = "Keep the exact same design, proportions, colours, markings and level of detail as the reference. "


def move(f, dst):
    if os.path.exists(dst): os.remove(dst)
    shutil.move(f, dst)


def crop_ref(id):
    """cut the object out of the original art so the new model keeps its design"""
    from PIL import Image
    n = 'ref_%s.png' % id; dst = os.path.join(IN, n)
    if os.path.exists(dst): return n
    f, box = {'firebrand': ('ship.png', (0, 0, 1300, 724)), 'firebrand_v': ('ship.png', (1220, 0, 2172, 660)), 'bulwark': ('boss-concept-sprites.png', (0, 0, 800, 724)), 'crown': ('boss-concept-sprites.png', (1450, 0, 2172, 724)), 'crystal': ('enemy-powerup-sprites.png', (1100, 0, 1450, 362)), 'tank': ('enemy-powerup-sprites.png', (1455, 0, 1820, 362)), 'mine': ('enemy-powerup-sprites.png', (1825, 0, 2172, 362))}[id]
    Image.open(os.path.join(ART, f)).convert('RGB').crop(box).save(dst); return n


REF = {
    'crystal': ("Redraw the alien crystal drone from the pixel art reference as a hyper-detailed AAA game asset in an exact straight front view: one tall faceted sapphire blue crystal diamond standing on its point with inner glow, a round dark metal collar around its middle holding a glowing magenta lens, and six separate dark purple armoured petal claws floating out radially around it, three left and three right, joined by short thin mechanical arms. It is a floating object, not a robot, no legs, no humanoid body. " + LOOK),
    'tank': ("Redraw the alien hover gun platform from the pixel art reference as a hyper-detailed AAA game asset in an exact straight front view, perfectly symmetrical: squat wide olive green angular armoured hull with sloped plates, two short thick dark cannon barrels side by side pointing at the camera in a low turret on top, four corner blocks with small orange glowing lamps, a hover skirt with vents at the bottom. No wheels, no tracks, no antenna. " + LOOK),
    'mine': ("Redraw the alien claw mine from the pixel art reference as a hyper-detailed AAA game asset in an exact straight front view, perfectly symmetrical: round bronze orange armoured metal ball with rivets and dark seams, a big glowing red lens in the centre, a short spike on top, six curved mechanical crab claws with glowing orange tips around the sides and the lower half, clearly separated from each other. " + LOOK),
    'bulwark': ("Redraw the giant crab war machine from the reference image as a hyper-detailed AAA game asset in an exact straight front view at eye level, symmetrical: wide rust-red armoured shell with small gothic smokestack towers on top, glowing furnace mouth in the middle with orange fire behind bars, two small glowing eyes, two huge armoured front claws held forward and slightly apart left and right, six armoured pointed legs spread to the sides, clearly separated. " + LOOK),
    'crown': ("Redraw only the round central body of the machine from the reference image as a hyper-detailed AAA game asset in an exact straight front view: big round grey and gold armoured sphere station with panel rings and rivets, large glowing magenta energy core lens in the centre, ornate golden crown tower with spikes on top. Remove all six arms and claws completely, leaving only six short round dark metal sockets around its sides. " + LOOK),
}


def concept(c):
    dst = os.path.join(D['concept'], c['id'] + '.png'); id = c['id']; s = SEED.get(id, 0)
    if c['kind'] == 'stand':
        if os.path.exists(os.path.join(D['concept'], id + '_nose.png')): return False
        from ships import paint; paint(c, s); return True
    if os.path.exists(dst): return False
    if id in REF: move(q21(REF[id] + ' The whole object in frame with margin.' + GREY, 'tmp/c_' + id, [crop_ref(id)], seed=5 + s, w=1280 if c['kind'] == 'boss' else 1024, h=1024)[0], dst); return True
    w, h = (1280, 1024) if c['size'][0] == 'w' and c['kind'] in ('boss', 'nature', 'craft2') else (1024, 1024)
    move(zimage(c['prompt'] + '. ' + (NATURE if c['kind'] == 'nature' else STYLE), 'tmp/c_' + id, w, h, 100 + s * 17)[0], dst); return True


EDIT = {
    'crownclaw': "Redraw this as one single straight robotic arm standing perfectly vertical in an exact straight front view: at the very bottom a round golden brass ball shoulder joint (no feet, no base plate), above it a thick dark steel upper arm with pistons and cables, a golden brass elbow joint in the middle, a dark steel forearm, and at the very top a big golden three-fingered pincer claw pointing straight up, half open. Same materials and wear as the reference.",
    'cliff1': "Show one complete free-standing canyon cliff wall section of this same layered red-orange sandstone, entirely inside the image with empty space on all sides: wide, massive, flat top, strong horizontal strata, deep vertical cracks, rubble at the foot. No ground plane.",
    'cliffsea': "Remove the water and splashes at the foot of the cliff completely. The cliff section ends cleanly at the bottom on an empty light grey background. No ground plane.",
    'outpost': "Remove the ground shadow and the glow on the floor. Exact straight front view of the same cozy habitat module, its two side crates stay close to the legs.",
    'prism': "Remove the robot completely: no torso, no arms, no legs, no head. Leave only the tall faceted ice-blue and violet crystal core, now a complete double-pointed diamond shape, with a heavy dark gunmetal ring clamped around its waist that holds the glowing magenta lens in front, and eight long sharp crystal blades on short metal mounts arranged evenly around it like a star, clearly separated. Exact straight front view, perfectly symmetrical, floating object.",
    'wyrmhead': "Show only the head of this mechanical dragon in an exact straight front view, perfectly symmetrical, looking at the camera with the jaws wide open and the glowing magenta plasma orb visible inside the mouth. Remove the coiled body completely, the neck ends in a short round metal collar right behind the head. Both horns sweep backward.",
}


def edit(c):
    """repair a concept that has the right look but the wrong parts"""
    id = c['id']; src = os.path.join(D['concept'], id + '.png'); old = os.path.join(D['concept'], id + '_0.png')
    if id not in EDIT or os.path.exists(old) or not os.path.exists(src): return False
    n = put_in(src, 'e_' + id + '.png'); f = q21(EDIT[id] + ' ' + LOOK + ' The whole object in frame with margin.' + GREY, 'tmp/e_' + id, [n], seed=3 + SEED.get(id, 0), w=1280 if c['size'][0] == 'w' and c['kind'] in ('nature', 'craft2') else 1024, h=1024)[0]; os.rename(src, old); move(f, src); return True


ROCK = "The same natural rough stone continues around every side and the back: same strata, facets, cracks and colours, irregular outline. The back and the sides have no hatches, no metal panels, no pipes, no machines. Hyper-detailed, painterly, slightly gritty. "


def sheet(c):
    dst = os.path.join(D['sheet'], c['id'] + '.png'); src = os.path.join(D['concept'], c['id'] + '.png'); id = c['id']; s = SEED.get(id, 0)
    if os.path.exists(dst) or not os.path.exists(src) or c['kind'] == 'stand': return False
    n = put_in(src, 'c_' + id + '.png')
    p = ("Turnaround model sheet of the exact same 3D object from the reference image: four complete views side by side in one row, equal size, aligned on the same ground line, clearly separated by empty space. "
         "First: front view. Second: left side view, rotated 90 degrees. Third: back view from directly behind. Fourth: right side view, rotated 90 degrees the other way. "
         "Identical design, colours and proportions in every view, orthographic camera at mid height. " + (ROCK if c['kind'] == 'nature' else LOOK) + "Plain solid light grey background, soft even studio lighting, no shadows, no text, no labels.")
    w, h = (2560, 640) if c['size'][0] in ('w', 'm') else (2048, 768)
    from split import count_views
    best = None
    for k in range(3):
        f = q21(p, 'tmp/s_' + id, [n], seed=7 + s * 13 + k * 101, w=w, h=h)[0]; nv = count_views(f)
        if nv in (3, 4): best = f; break
        print('  ', id, 'try', k, 'gave', nv, 'views', flush=True); best = best or f
    move(best, dst); return True


def top(c):
    from ships import top as t
    return t(c, SEED.get(c['id'], 0)) if c['kind'] == 'stand' else False


def views(c):
    if c['kind'] == 'stand':
        from ships import views as sv; return sv(c)
    from split import split
    src = os.path.join(D['sheet'], c['id'] + '.png'); mk = os.path.join(D['views'], c['id'] + '_mask.png')
    if not os.path.exists(src): return None
    if not os.path.exists(mk): move(mask(put_in(src, 's_' + c['id'] + '.png'), 'tmp/m_' + c['id'])[0], mk)
    v = split(src, IN, 'v_' + c['id'], mk)[0]
    if len(v) == 3:                                             # front, back and one side: the other side is its mirror image
        from PIL import Image
        nose_right = c['id'] not in NOSE_LEFT; a, b = ('right', 'left') if nose_right else ('left', 'right'); im = Image.open(os.path.join(IN, v['left'])).convert('RGB').copy(); v = {k: v[k] for k in ('front', 'back')}
        for k, q in ((a, im), (b, im.transpose(Image.FLIP_LEFT_RIGHT))): v[k] = f"v_{c['id']}_{k}.png"; q.save(os.path.join(IN, v[k]))
    return v


NOSE_LEFT = set()                                              # three-view sheets whose side view faces left (the painter nearly always turns them right)


def tunnels(f):
    import numpy as np
    from process import load
    m = load(f); n = len(m['I']); v = len(np.unique(np.round(m['P'] * 2e4).astype(np.int64), axis=0)); return n, int((n / 2 - v + 2) / 2)


def mesh(c):
    from mesh3d import views_to_glb
    id = c['id']; dst = os.path.join(D['raw'], id + '.glb')
    if os.path.exists(dst): return False
    v = views(c)
    if not v: return False
    k = c['kind']; res = c.get('res') or (512 if k == 'nature' else 1536 if id == 'firebrand' else 1024); faces = int(c['faces'] * (1.3 if res == 512 else 1.12)); best = None
    for fill in (3.0, 1.0):
        f = views_to_glb(v, 'tmp/r_' + id, faces=faces, tex=c['tex'], res=res, seed=42 + SEED.get(id, 0), remesh=640 if k in ('boss', 'stand') else 512, steps={1536: (12, 16, 10, 10), 1024: (12, 14, 10, 10)}.get(res, (12, 16, 0, 12)), fill=fill)[0]
        n, t = tunnels(f)
        if best is None or t < best[1]: best = (f, t)
        if n < faces * 1.35 and t < 700: break
        print('  ', id, 'fill', fill, 'gave', n, 'tris', t, 'tunnels, retrying', flush=True)
    else: move(best[0], dst); seal(c); return True
    move(best[0], dst); return True


BLENDER = r'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'
def seal(c, voxels=230):
    import subprocess
    r = subprocess.run([BLENDER, '-b', '--python', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lowpoly.py'), '--', c['id'], str(int(c['faces'] * 1.2)), str(c['tex']), str(voxels)], capture_output=True, text=True)
    print('  ', next((l for l in r.stdout.splitlines() if l.startswith('LOW')), 'BLENDER FAIL ' + (r.stderr or r.stdout)[-300:]), flush=True)


if __name__ == '__main__':
    st = sys.argv[1]; ids = sys.argv[2:] or IDS; fn = dict(top=top, concept=concept, edit=edit, sheet=sheet, mesh=mesh)[st]
    for i in ids:
        if i not in BY: print('?', i); continue
        t = time.time()
        try: r = fn(BY[i])
        except Exception as e: print('FAIL', st, i, str(e)[:500], flush=True); continue
        if r: print(st, i, round(time.time() - t, 1), flush=True)
    print('DONE', st, flush=True)
