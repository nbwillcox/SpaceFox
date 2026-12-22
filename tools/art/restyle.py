"""Second pass on the winged craft. Wingmates: the Firebrand's five views in another livery, silhouettes untouched, so they fit
its mesh. Talon: side, front and rear repainted to agree with its top view."""
import os, sys, shutil, time
from comfy import *
from ships import CD, VD, GREY, LOOK, _mv
KEEP = " Keep the camera, position, size, outline and proportions of the craft exactly as in the reference image, pixel for pixel; only the paint, markings and small surface details change."
LIVERY = {
    'magpie': "Repaint this starfighter as the salvaged ship of a raccoon mechanic: mint teal and cream hull panels in slightly different shades like a patchwork, a few bare metal and one odd orange replacement plate, riveted repair patches, teal wing stripes instead of the orange ones, teal wing tips and tail tips, amber canopy, hand-painted paw print stencil on one wing, taped cables, warm mint engine glow, more scratches and wear.",
    'anvil': "Repaint this starfighter as the heavy ship of an old badger veteran: deep cobalt blue armour plates bolted over the hull, one broad white stripe running along the middle of the fuselage from nose to tail, white wing stripes instead of the orange ones, dark steel wing tips and tail tips, thick rivets, extra gunmetal reinforcement plates on nose and nacelles, amber canopy, blue engine glow, scorched and battle-worn.",
}
TALON = {
    '_side': (1280, 640, "Show exactly this craft in a side profile view: level flight, nose to the right edge. In front of the fuselage runs the near scythe wing, one very long slim curved red blade with gold edges parallel to the body, as long as the ship itself, attached at its middle by a round mechanical hub. Behind and above it the slim red fuselage with the long needle nose, black canopy with red glow, one tail fin."),
    '_rear': (1280, 640, "Show exactly this craft from directly behind: slim round red fuselage in the centre with four glowing red engine nozzles, short straight stub wings to the left and right, and at each end a round gold and gunmetal hub carrying the scythe wing blade, seen end-on as a tall narrow vertical red blade edge. Two small tail fins. Perfectly symmetrical."),
    '_nose': (1280, 640, "Show exactly this craft from directly ahead at nose height, flying at the camera: sharp needle nose and black canopy with a red glow in the centre, short straight stub wings to the left and right with gold edges, and at each end a round gold and gunmetal hub carrying the scythe wing blade, seen end-on as a tall narrow vertical red blade with a sharp tip pointing at the camera. Two small red gun lamps. Perfectly symmetrical, menacing."),
}
if __name__ == '__main__':
    for id, t in LIVERY.items():
        for k in ('', '_belly', '_side', '_rear', '_nose'):
            d = os.path.join(CD, f'{id}{k}.png'); mk = os.path.join(CD, f'.{id}{k}')
            if os.path.exists(mk): continue
            w, h = (1024, 1024) if k in ('', '_belly') else (1280, 640); T = time.time(); refs = [put_in(os.path.join(CD, f'firebrand{k}.png'), f'fb{k}.png')] + ([put_in(os.path.join(CD, id + '.png'), f'lv_{id}.png')] if k in ('_side', '_nose') else [])
            _mv(q21(t + (" Use the same livery as on the second reference image." if k in ('_side', '_nose') else ' This is the belly seen from below: plain underside plates, vents and dark mechanics, no cockpit, no canopy, no glass.' if k == '_belly' else ' This is the rear view from directly behind: the two round engine nozzles glow at the camera, the nose is hidden.' if k == '_rear' else '') + KEEP + ' ' + LOOK + GREY, 'tmp/rs_' + id + k, refs, seed=12, w=w, h=h)[0], d); open(mk, 'w').close(); print('restyle', id + k, round(time.time() - T, 1), flush=True)
    for k, (w, h, t) in TALON.items():
        d = os.path.join(CD, f'talon{k}.png'); mk = os.path.join(CD, f'.talon{k}')
        if os.path.exists(mk): continue
        T = time.time(); _mv(q21("The starfighter from the reference images, seen from above in the first and from below in the second. " + t + " Same colours, materials and wear. " + LOOK + GREY, 'tmp/rs_talon' + k, [put_in(os.path.join(CD, 'talon.png'), 'c_talon.png'), put_in(os.path.join(CD, 'talon_belly.png'), 'c_talon_b.png')], seed=31, w=w, h=h)[0], d); open(mk, 'w').close(); print('restyle talon' + k, round(time.time() - T, 1), flush=True)
    print('RESTYLE_DONE', flush=True)
