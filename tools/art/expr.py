"""Second pass on the portraits: strong, clearly different expressions, each edited straight from the character's calm base picture.
python expr.py [who_mood ...]"""
import sys, time, os, shutil
from comfy import *
from face import WHO, FD
E = {      # concrete face shapes; the word for a mood alone changes almost nothing
    'happy': "a big happy smile: mouth open in a wide joyful smile, cheeks pushed up, eyes bright and slightly squeezed from smiling, eyebrows raised",
    'shock': "total shock: eyes stretched wide open with tiny pupils and lots of white around them, eyebrows shot up high, mouth hanging wide open in a round O shape",
    'grump': "very grumpy: heavy lowered eyelids, eyebrows pressed down together, eyes looking sideways, mouth turned down in a strong frown, chin pushed up",
    'cheer': "wild cheering: mouth open wide in a loud joyful shout, eyes closed into happy upward arcs, both fists raised next to the face",
    'angry': "furious: eyebrows slammed down into a steep V, eyes narrowed to slits, teeth bared and clenched in a snarl, nose wrinkled",
    'gasp': "gasping in fright: huge round frightened eyes with small pupils, eyebrows up and tilted, mouth open small and round, head pulled back, both hands on the cheeks",
    'nervous': "very nervous: strained crooked grin with clenched teeth, eyes glancing sideways, inner eyebrows raised, big sweat drops on the forehead",
    'laugh': "laughing out loud: head tilted back, eyes squeezed shut in arcs, mouth wide open with tongue showing",
    'worry': "deeply worried: inner ends of the eyebrows raised high into a sad slant, big anxious eyes looking up, mouth small and turned down, ears drooping if there are ears",
    'grin': "a huge cheeky grin showing two rows of teeth from cheek to cheek, one eye winking closed",
    'smirk': "a sly smirk: one eyebrow raised high and the other lowered, half-closed eyes, only one corner of the mouth pulled up",
    'smug': "very smug: eyes half closed, chin lifted, eyebrows raised lazily, satisfied closed-mouth smile on one side",
    'excited': "excited: sparkling wide open eyes, eyebrows high, mouth open in an eager smile",
    'shout': "shouting an order at full volume: mouth wide open showing teeth and tongue, eyebrows slammed down into a V, eyes fierce, head leaning forward",
    'surprise': "surprised: eyes wide open and round, both eyebrows raised high, mouth open in a small O, ears straight up",
    'fierce': "fierce battle glare: eyebrows down in a steep V, eyes narrowed and burning, teeth clenched and bared",
    'warm': "a warm gentle smile: soft relaxed half-closed eyes, eyebrows softly raised, tender closed-mouth smile, head tilted a little",
    'annoyed': "annoyed: one eyebrow raised, eyes rolled up to the side, mouth pressed into a flat line pulled to one side, ears turned back",
}
CLOSE = {'happy', 'shock', 'cheer', 'laugh', 'shout', 'surprise', 'excited', 'gasp', 'angry', 'fierce', 'grin'}
KEEP = " Same character, same clothes, same colours, same head size and place in the picture, same background and lighting, same clean soft painted finish as the reference."
if __name__ == '__main__':
    pick = sys.argv[1:]
    for w, (d, L) in WHO.items():
        for m in L[1:]:
            k = f'{w}_{m}'
            if pick and k not in pick: continue
            a, b, ok = os.path.join(FD, k + '.png'), os.path.join(FD, k + '_t.png'), os.path.join(FD, '.x_' + k)
            if os.path.exists(ok): continue
            t = time.time(); base = put_in(os.path.join(FD, f'{w}_{L[0]}.png'), f'f_{w}_base.png')
            f = q21(f"Change the facial expression of the character in the reference image to {E[m]}. The new expression is strong, exaggerated and readable at a small size, like a cartoon film still." + KEEP, 'tmp/x_' + k, [base], seed=33, w=768, h=768)[0]; shutil.move(f, a)
            q = "Close the mouth halfway, as if between two words." if m in CLOSE else "Open the mouth clearly, as if in the middle of saying a word, showing a bit of tongue and teeth."
            f = q21(f"Edit only the mouth of the character in the reference image. {q} Keep everything else exactly the same: eyes, eyebrows, head position, hands, lighting, clothes, background.", 'tmp/y_' + k, [put_in(a, 'g_' + k + '.png')], seed=22, w=768, h=768)[0]; shutil.move(f, b)
            open(ok, 'w').close(); print('expr', k, round(time.time() - t, 1), flush=True)
    print('DONE expr', flush=True)
