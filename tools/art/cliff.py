import shutil, os
from comfy import *
from pipe import D, NATURE, GREY, move
c = os.path.join(D['concept'], 'cliff1.png')
f = q21("Show this same natural canyon cliff wall section without any building: remove the outpost, stairs, pipes and awning completely and continue the layered red-orange sandstone there with ledges, deep vertical cracks and rubble. Keep the irregular rocky outline and the style. No ground plane. " + GREY, 'tmp/cl', [put_in(os.path.join(D['concept'], 'cliff2.png'), 'c_cliff2.png')], seed=8, w=1280, h=1024)[0]
move(f, c); s = os.path.join(D['sheet'], 'cliff1.png'); os.path.exists(s) and os.remove(s); print('cliff ok')
