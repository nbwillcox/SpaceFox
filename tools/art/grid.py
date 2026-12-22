"""contact sheet: grid.py out.jpg cell cols file..."""
import sys
from PIL import Image, ImageDraw
out, w, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); T = []
for f in sys.argv[4:]:
    try: im = Image.open(f).convert('RGBA'); bg = Image.new('RGBA', im.size, (70, 76, 90, 255)); im = Image.alpha_composite(bg, im).convert('RGB')
    except Exception as e: print(f, e); continue
    im.thumbnail((w, w), Image.LANCZOS); ImageDraw.Draw(im).text((4, 2), f.replace('\\', '/').split('/')[-1], fill=(255, 60, 0)); T.append(im)
h = max(t.height for t in T) + 3; R = (len(T) + cols - 1) // cols; S = Image.new('RGB', (cols * (w + 3), R * h))
for k, t in enumerate(T): S.paste(t, ((k % cols) * (w + 3), (k // cols) * h))
S.save(out, quality=86); print(S.size)
