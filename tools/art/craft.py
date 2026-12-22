"""blender -b --python craft.py -- id [tex]     exact hard-surface props built and baked in Blender -> raw/<id>.glb  (metres, Blender z up, front = -y)"""
import bpy, bmesh, sys, os, math, random, time, json, numpy as np
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]; ID = a[0]; TEX = int(a[1]) if len(a) > 1 else 1024
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); W = os.path.join(R, 'craft'); os.makedirs(W, exist_ok=True); t0 = time.time(); random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6; sc.cycles.use_denoising = False
MATS = {}; OBJ = []; pi = math.pi; PARTS = ['main']; EX = {}   # moving parts are baked 10 m apart and put back together by process.py


def srgb(h): c = [(h >> s & 255) / 255 for s in (16, 8, 0)]; return [x / 12.92 if x < .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]


def mat(name, dark, light, edge, rough=.7, metal=0., scale=3., cells=0., bump=.25, wear=.6, ao=.55, bev=.018, streak=0., crack=None, glow=0.):
    """painted look: two tones by noise, optional chipped cells, light worn edges, dark creases. Sockets are kept for baking."""
    if name in MATS: return MATS[name][0]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = lambda t, **k: (lambda n: ([setattr(n, x, y) for x, y in k.items()], n)[1])(nt.nodes.new(t)); L = nt.links.new
    def mix(f, A, B, mode='MIX'):
        n = N('ShaderNodeMix', data_type='RGBA', blend_type=mode); f_, a_, b_ = n.inputs[0], n.inputs[6], n.inputs[7]
        for s, v in ((f_, f), (a_, A), (b_, B)):
            if hasattr(v, 'links'): L(v, s)
            else: s.default_value = v
        return n.outputs[2]
    def rng(v, a0, a1, b0=0., b1=1.):
        n = N('ShaderNodeMapRange'); n.clamp = True; L(v, n.inputs[0])
        for i, x in enumerate((a0, a1, b0, b1)): n.inputs[i + 1].default_value = x
        return n.outputs[0]
    at = N('ShaderNodeAttribute', attribute_name='gc'); co = at.outputs['Vector']      # own coordinates per piece, long side = z, so wood grain follows every beam
    if streak: mp = N('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, streak); L(co, mp.inputs[0]); co = mp.outputs[0]
    n1 = N('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = scale; n1.inputs['Detail'].default_value = 5; L(co, n1.inputs['Vector'])
    n2 = N('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = scale * 9; n2.inputs['Detail'].default_value = 4; L(co, n2.inputs['Vector'])
    col = mix(rng(n1.outputs[0], .36, .64), srgb(dark), srgb(light)); h = rng(n2.outputs[0], .3, .7)
    if cells:
        v = N('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); v.inputs['Scale'].default_value = cells; L(co, v.inputs['Vector']); vc = N('ShaderNodeTexVoronoi'); vc.inputs['Scale'].default_value = cells; L(co, vc.inputs['Vector'])
        sep = N('ShaderNodeSeparateColor'); L(vc.outputs['Color'], sep.inputs[0]); col = mix(rng(sep.outputs[0], 0, 1, 0, .38), col, srgb(edge)); col = mix(rng(v.outputs[0], 0, .035, .35, 0), col, srgb(edge)); ad = N('ShaderNodeMath', operation='ADD'); L(rng(v.outputs[0], 0, .1), ad.inputs[0]); ml = N('ShaderNodeMath', operation='MULTIPLY'); L(h, ml.inputs[0]); ml.inputs[1].default_value = .4; L(ml.outputs[0], ad.inputs[1]); h = ad.outputs[0]
    # worn edges: where the rounded normal leaves the flat one
    bv = N('ShaderNodeBevel', samples=6); bv.inputs[0].default_value = bev; ge = N('ShaderNodeNewGeometry'); dt = N('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(bv.outputs[0], dt.inputs[0]); L(ge.outputs['True Normal'], dt.inputs[1])
    e = N('ShaderNodeMath', operation='MULTIPLY'); L(rng(dt.outputs['Value'], .995, .8), e.inputs[0]); L(rng(n2.outputs[0], .35, .6, .35, 1), e.inputs[1]); ew = N('ShaderNodeMath', operation='MULTIPLY'); L(e.outputs[0], ew.inputs[0]); ew.inputs[1].default_value = wear; col = mix(ew.outputs[0], col, srgb(edge))
    ac = N('ShaderNodeAmbientOcclusion', samples=8); ac.inputs['Distance'].default_value = .16; k = rng(ac.outputs['AO'], .1, .85, 1 - ao, 1); cc = N('ShaderNodeCombineColor'); [L(k, cc.inputs[i]) for i in range(3)]; col = mix(1., col, cc.outputs[0], 'MULTIPLY')
    if crack:                                                   # (scale, width, dark colour, bright colour): glowing veins between plates
        cv = N('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); cv.inputs['Scale'].default_value = crack[0]; L(co, cv.inputs['Vector']); wm = N('ShaderNodeMath', operation='MULTIPLY'); L(rng(cv.outputs[0], crack[1], crack[1] * .35), wm.inputs[0]); L(rng(n1.outputs[0], .42, .56), wm.inputs[1]); col = mix(wm.outputs[0], col, mix(rng(cv.outputs[0], crack[1] * .6, 0), srgb(crack[2]), srgb(crack[3])))
    ro = N('ShaderNodeCombineColor'); ro.inputs[0].default_value = 1; L(rng(n2.outputs[0], .3, .7, max(.05, rough - .09), min(1, rough + .09)), ro.inputs[1]); ro.inputs[2].default_value = metal
    bp = N('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .012; L(h, bp.inputs['Height']); L(bv.outputs[0], bp.inputs['Normal'])
    df = N('ShaderNodeBsdfDiffuse'); L(bp.outputs[0], df.inputs['Normal']); em = N('ShaderNodeEmission'); im = N('ShaderNodeTexImage'); out = N('ShaderNodeOutputMaterial'); nt.nodes.active = im
    gv = N('ShaderNodeRGB'); gv.outputs[0].default_value = (glow, glow, glow, 1)
    MATS[name] = (m, dict(glow=gv.outputs[0], nt=nt, col=col, orm=ro.outputs[0], diff=df.outputs[0], em=em, im=im, out=out)); return m


def obj(bm, m, bevel=0., seg=1, loc=(0, 0, 0), rot=(0, 0, 0)):
    me = bpy.data.meshes.new('o'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('o', me); sc.collection.objects.link(o); me.materials.append(m); o.location = loc; o.rotation_euler = rot; o['pi'] = len(PARTS) - 1
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = .6
    OBJ.append(o); return o


def lathe(pts, m, n=32, bevel=0., **k):
    """pts: (radius, z) profile, closed on itself when the first radius is not 0"""
    bm = bmesh.new(); rings = []
    for r, z in pts: rings.append([bm.verts.new((0, 0, z))] if r < 1e-6 else [bm.verts.new((r * math.cos(2 * pi * i / n), r * math.sin(2 * pi * i / n), z)) for i in range(n)])
    closed = pts[0][0] > 1e-6
    for A, B in zip(rings, rings[1:] + (rings[:1] if closed else [])):
        for i in range(n):
            j = (i + 1) % n; f = [A[i % len(A)], A[j % len(A)], B[j % len(B)], B[i % len(B)]]; f = list(dict.fromkeys(f))
            if len(f) > 2: bm.faces.new(f)
    return obj(bm, m, bevel, **k)


def box(sx, sy, sz, m, bevel=.01, loc=(0, 0, 0), rot=(0, 0, 0), jit=0.):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz)) + Vector([random.uniform(-jit, jit) for _ in range(3)])
    return obj(bm, m, bevel, loc=loc, rot=rot)


def tube(P, r, m, sides=8, closed=False, flat=None):
    """tube along points; flat = outward direction function for half-buried relief"""
    bm = bmesh.new(); P = [Vector(p) for p in P]; n = len(P); rings = []; up = None
    for i, p in enumerate(P):
        t = (P[(i + 1) % n] - P[i - 1] if closed else P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized()
        if flat: up = flat(p)
        elif up is None: up = t.orthogonal()
        up = (up - t * up.dot(t)).normalized(); s = t.cross(up); rr = r(i / (n - 1)) if callable(r) else r; rings.append([bm.verts.new(p + (up * math.cos(2 * pi * j / sides) + s * math.sin(2 * pi * j / sides)) * rr) for j in range(sides)])
    for A, B in zip(rings, rings[1:] + (rings[:1] if closed else [])):
        for j in range(sides): bm.faces.new([A[j], A[(j + 1) % sides], B[(j + 1) % sides], B[j]])
    if not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return obj(bm, m)


def wedge(r0, r1, z0, z1, a0, a1, m, n=3, bevel=.03, seg=1, jit=0., top=0.):
    """one stone of a ring"""
    bm = bmesh.new(); V = {}
    for i in range(n + 1):
        an = a0 + (a1 - a0) * i / n; dz = random.uniform(-jit, jit) if i in (0, n) else 0
        for r, z, k in ((r0, z0, 'a'), (r1, z0, 'b'), (r1, z1 - top + dz, 'c'), (r0, z1 + dz, 'd')): V[i, k] = bm.verts.new((r * math.cos(an), r * math.sin(an), z))
    for i in range(n):
        for p, q in ('ab', 'bc', 'cd', 'da'): bm.faces.new([V[i, p], V[i, q], V[i + 1, q], V[i + 1, p]])
    bm.faces.new([V[0, k] for k in 'dcba']); bm.faces.new([V[n, k] for k in 'abcd']); return obj(bm, m, bevel, seg)


def finish(ao_dist=.35):
    dg = bpy.context.evaluated_depsgraph_get(); bpy.ops.object.select_all(action='DESELECT')
    for o in OBJ:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me; o.select_set(True); q = np.array([v.co[:] for v in me.vertices]); e = np.ptp(q, axis=0); k = int(np.argmax(e)); q = q[:, [(k + 1) % 3, (k + 2) % 3, k]] + [random.uniform(-9, 9) for _ in range(3)]
        at = me.attributes.new('gc', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', q.astype(np.float32).ravel()); o.location.x += 10 * o['pi']
    bpy.context.view_layer.objects.active = OBJ[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); me = o.data
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.003, area_weight=.3); bpy.ops.uv.pack_islands(margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
    # same area-weighted normals as process.py so the baked bumps fit
    vn = np.zeros((len(me.vertices), 3)); co = np.array([v.co[:] for v in me.vertices]); T = np.array([p.vertices[:] for p in me.polygons]); fn = np.cross(co[T[:, 1]] - co[T[:, 0]], co[T[:, 2]] - co[T[:, 0]]); [np.add.at(vn, T[:, k], fn) for k in range(3)]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.normals_split_custom_set_from_vertices(vn.tolist()); used = {s.material.name for s in o.material_slots}
    bk = sc.render.bake; bk.margin = 8; ims = {}; o.select_set(True)
    def bake(k, typ, sp, noncol, size=TEX):
        im = bpy.data.images.new(k, size, size); im.colorspace_settings.name = 'Non-Color' if noncol else 'sRGB'; sc.cycles.samples = sp
        for n, (m, s) in MATS.items():
            s['im'].image = im; s['nt'].nodes.active = s['im']
            if typ == 'EMIT': s['nt'].links.new(s[k], s['em'].inputs[0]); s['nt'].links.new(s['em'].outputs[0], s['out'].inputs[0])
            else: s['nt'].links.new(s['diff'], s['out'].inputs[0])
        bpy.ops.object.bake(type=typ); im.filepath_raw = os.path.join(W, f'{ID}_{k}.png'); im.file_format = 'PNG'; im.save(); ims[k] = im
    bake('col', 'EMIT', 12, False); bake('orm', 'EMIT', 2, True, TEX // 2); bake('nrm', 'NORMAL', 16, True); bake('glow', 'EMIT', 1, True, TEX // 2)
    w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = ao_dist; bake('ao', 'AO', 32, True, TEX // 2)
    px = np.array(ims['orm'].pixels[:]).reshape(-1, 4); ap = np.array(ims['ao'].pixels[:]).reshape(-1, 4); px[:, 0] = ap[:, 0]; ims['orm'].pixels = px.ravel().tolist(); ims['orm'].save()
    # one plain material for the export
    me.materials.clear(); m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); T_ = {}
    for k in ('col', 'orm', 'nrm'): T_[k] = nt.nodes.new('ShaderNodeTexImage'); T_[k].image = ims[k]
    nt.links.new(T_['col'].outputs[0], b.inputs['Base Color']); s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(T_['orm'].outputs[0], s.inputs[0]); nt.links.new(s.outputs[1], b.inputs['Roughness']); nt.links.new(s.outputs[2], b.inputs['Metallic']); nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(T_['nrm'].outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
    g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); gn = nt.nodes.new('ShaderNodeGroup'); gn.node_tree = g; nt.links.new(s.outputs[0], gn.inputs['Occlusion'])
    me.materials.append(m); me.polygons.foreach_set('material_index', [0] * len(me.polygons)); bpy.ops.export_scene.gltf(filepath=os.path.join(R, 'raw', ID + '.glb'), export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_apply=False); json.dump(dict(parts=PARTS, extras=EX), open(os.path.join(W, ID + '.json'), 'w')); print('CRAFT', ID, 'tris', len(me.polygons), [round(x, 3) for x in o.dimensions], round(time.time() - t0), 's')


# ---------------------------------------------------------------- shared materials
stone = lambda: mat('stone', 0x3d526f, 0x6782a2, 0xb4c8dc, rough=.82, scale=2.2, cells=9, bump=.5, wear=.75, bev=.03)
dstone = lambda: mat('dstone', 0x46454c, 0x6b6a72, 0xa9a8b2, rough=.85, scale=4, cells=13, bump=.45, wear=.6, bev=.02)
iron = lambda: mat('iron', 0x4a4a54, 0x6e6e78, 0xc4c4cc, rough=.42, metal=.9, scale=5, bump=.12, wear=.8, bev=.01)
steel = lambda: mat('steel', 0x8a8e98, 0xb6bac4, 0xf0f2f8, rough=.24, metal=1., scale=6, bump=.04, wear=.3, ao=.5)
gold = lambda: mat('gold', 0xd9982a, 0xf2c14e, 0xffe9a8, rough=.27, metal=1., scale=4, bump=.05, wear=.7, ao=.4, bev=.012)

bsteel = lambda: mat('bsteel', 0x5a6e90, 0x8298bc, 0xd4e2f6, rough=.42, metal=.8, scale=3, bump=.14, wear=.85, bev=.016)
dsteel = lambda: mat('dsteel', 0x40495f, 0x606d88, 0xb4c2da, rough=.48, metal=.8, scale=4, bump=.16, wear=.75, bev=.014)
wood = lambda: mat('wood', 0x6b3f20, 0xa46c3c, 0xe6b87e, rough=.8, scale=7, bump=.55, wear=.75, ao=.6, bev=.022, streak=.1)
rope = lambda: mat('rope', 0xa8824a, 0xdcbc7e, 0xf6e6b8, rough=.95, scale=26, bump=.5, wear=.3, ao=.6)
cyan = lambda: mat('cyan', 0x22c8e6, 0x62eeff, 0xd8ffff, rough=.3, scale=5, bump=0, wear=.1, ao=.12)


def part(name): PARTS.append(name)
def poly(pts, th, m, bevel=0., loc=(0, 0, 0), rot=(pi / 2, 0, 0), seg=1):
    """flat shape in x,y pushed out by th; the default turn makes it face the front"""
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, -th / 2)) for x, y in pts]); e = bmesh.ops.extrude_face_region(bm, geom=[f]); [setattr(v.co, 'z', th / 2) for v in e['geom'] if isinstance(v, bmesh.types.BMVert)]; return obj(bm, m, bevel, seg, loc=loc, rot=rot)
def chev(k, loc, rot=(pi / 2, 0, 0), th=.03):
    for dy in (.17, -.17): poly([(-.5 * k, (.3 + dy) * k), (0, (-.02 + dy) * k), (.5 * k, (.3 + dy) * k), (.5 * k, (.08 + dy) * k), (0, (-.24 + dy) * k), (-.5 * k, (.08 + dy) * k)], th, cyan(), .006, loc, rot)
def beam(p0, p1, w, d, m, bevel=.02, jit=0.):
    a, b = Vector(p0), Vector(p1); q = (b - a).to_track_quat('Z', 'Y'); return box(w, d, (b - a).length, m, bevel, loc=(a + b) / 2, rot=q.to_euler(), jit=jit)
def cyl(p0, p1, r, m, n=16, bevel=.01, r1=None):
    a, b = Vector(p0), Vector(p1); L = (b - a).length; return lathe([(0, 0), (r, 0), (r if r1 is None else r1, L), (0, L)], m, n, bevel, loc=a, rot=(b - a).to_track_quat('Z', 'Y').to_euler())
def rivet(p, d, r=.03, m=None):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=r, radius2=r * .55, depth=r * .8); return obj(bm, m or bsteel(), 0, loc=Vector(p) + Vector(d).normalized() * r * .3, rot=Vector(d).to_track_quat('Z', 'Y').to_euler())
def wrap(c, R, r, n, axis='z', sq=None, m=None):
    """n turns of rope round a post; sq = (half x, half y) for square posts"""
    for i in range(n):
        o = (i - (n - 1) / 2) * r * 1.9; P = []
        for j in range(16):
            t = 2 * pi * j / 16; x, y = R * math.cos(t), R * math.sin(t)
            if sq: k = 1 / (abs(math.cos(t)) ** 5 + abs(math.sin(t)) ** 5) ** .2; x, y = sq[0] * math.cos(t) * k, sq[1] * math.sin(t) * k
            P.append(Vector(c) + Vector({'z': (x, y, o), 'x': (o, x, y), 'y': (x, o, y)}[axis]))
        tube(P, r, m or rope(), 6, closed=True)
def ring(r0, r1, z0, z1, m, n=32, b=.01, **k): return lathe([(r0, z0), (r1, z0), (r1, z1), (r0, z1)], m, n, b, **k)
UPR = (pi / 2, 0, 0)
def gemmat(name, dark, light, edge):
    """facets: each one a slightly different shade, brighter towards the edges"""
    return mat(name, dark, light, edge, rough=.14, metal=0., scale=1.1, cells=2.6, bump=.05, wear=.95, ao=.3, bev=.02)
def crystal(p, d, L, r, m, seed):
    """six-sided pointed crystal growing from p along d"""
    rn = random.Random(seed); bm = bmesh.new(); t0 = rn.uniform(0, 1); an = [2 * pi * k / 6 + rn.uniform(-.16, .16) for k in range(6)]; R_ = [r * rn.uniform(.86, 1.1) for _ in range(6)]; rings = []
    for z, k in ((0, .78), (L * .16, .95), (L * rn.uniform(.68, .76), 1.0)): rings.append([bm.verts.new((R_[j] * k * math.cos(an[j] + t0), R_[j] * k * math.sin(an[j] + t0), z + (rn.uniform(-.05, .05) * L if z > L * .5 else 0))) for j in range(6)])
    tip = bm.verts.new((rn.uniform(-.2, .2) * r, rn.uniform(-.2, .2) * r, L))
    for A, B in zip(rings, rings[1:]): [bm.faces.new([A[j], A[(j + 1) % 6], B[(j + 1) % 6], B[j]]) for j in range(6)]
    [bm.faces.new([rings[-1][j], rings[-1][(j + 1) % 6], tip]) for j in range(6)]; bm.faces.new(rings[0][::-1]); return obj(bm, m, r * .07, 1, loc=p, rot=Vector(d).to_track_quat('Z', 'Y').to_euler())
def rock(p, r, m, sq=.62, seed=0):
    rn = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    for v in bm.verts: v.co *= rn.uniform(.8, 1.16); v.co.z *= sq
    return obj(bm, m, r * .1, 1, loc=p, rot=(0, 0, rn.uniform(0, 6)))
def leaf(p, a_, L, w, m, up=.75):
    c, s_ = math.cos(a_), math.sin(a_); n = Vector((-s_, c, 0)); bm = bmesh.new(); P = [Vector((0, 0, 0)), Vector((c * L * .35, s_ * L * .35, L * up * .5)), Vector((c * L * .75, s_ * L * .75, L * up * .62)), Vector((c * L, s_ * L, L * up * .42))]; W_ = [w * .35, w, w * .75, 0]; V = []
    for q, ww in zip(P, W_): V.append([bm.verts.new(q + n * ww * k + Vector((0, 0, -abs(k) * ww * -.35))) for k in ((-1, 0, 1) if ww else (0,))])
    for A, B in zip(V, V[1:]):
        for j in range(2): bm.faces.new([A[j], A[j + 1], B[j + 1], B[j]] if len(B) > 1 else [A[j], A[j + 1], B[0]])
    g = bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.012); return obj(bm, m, 0, loc=p)
def cluster(mains, small, rockm, leafm, n_leaf, base):
    for k, (x, y, dx, dy, L, r, m) in enumerate(mains): crystal((x, y, .05), (dx, dy, 1), L, r, m, k + 1)
    rn = random.Random(5)
    for k in range(small[0]): a_ = 2 * pi * k / small[0] + rn.uniform(-.2, .2); q = rn.uniform(.62, .95) * base; L = rn.uniform(.2, .42) * small[1]; crystal((q * math.cos(a_), q * math.sin(a_), .03), (.55 * math.cos(a_), .55 * math.sin(a_), 1), L, L * .2, small[2][k % len(small[2])], 40 + k)
    for k in range(11): a_ = 2 * pi * k / 11 + rn.uniform(-.12, .12); q = base * rn.uniform(.92, 1.12); rock((q * math.cos(a_), q * math.sin(a_), .05), base * rn.uniform(.24, .36), rockm, .62, k)
    rock((0, 0, .02), base * .95, rockm, .22, 77)
    for k in range(n_leaf): a_ = 2 * pi * k / n_leaf + rn.uniform(-.2, .2); q = base * rn.uniform(.86, 1.1); leaf((q * math.cos(a_), q * math.sin(a_), .06), a_ + rn.uniform(-.4, .4), base * rn.uniform(.42, .66), base * .11, leafm)


def crystals():
    A, B = gemmat('aqua', 0x1f9fc0, 0x6fe6ec, 0xe6ffff), gemmat('violet', 0x7038c8, 0xb07af0, 0xf0dcff); R0 = mat('crock', 0x444c62, 0x6a7490, 0xb8c4dc, rough=.85, scale=3, cells=4, bump=.4, wear=.7, bev=.03); LF = mat('leaf', 0x1f7a50, 0x4cb878, 0xb8f0c0, rough=.7, scale=6, bump=.1, wear=.4, ao=.5)
    cluster([(0, 0, .02, .03, 1.42, .2, A), (-.22, .02, -.34, .08, .98, .145, A), (.24, .05, .36, .1, .84, .13, B), (.03, .22, .06, .4, .9, .13, A), (.07, -.23, .1, -.42, .7, .115, B), (-.13, -.2, -.26, -.4, .58, .1, A)], (9, 1.0, (A, B, A)), R0, LF, 9, .42)


def embercrystals():
    A, B = gemmat('ember', 0xd8480c, 0xff9c2c, 0xffecb0), gemmat('flame', 0xb82410, 0xf46a20, 0xffd890); R0 = mat('erock', 0x2e2628, 0x53464a, 0xa08c90, rough=.88, scale=3, cells=4, bump=.45, wear=.7, bev=.03); LF = mat('eleaf', 0x5a3018, 0x9a5c2a, 0xe0a868, rough=.8, scale=6, bump=.15, wear=.4, ao=.5)
    cluster([(0, 0, -.03, .02, 1.3, .19, A), (.22, .03, .4, .05, .95, .14, A), (-.23, -.02, -.42, .02, .78, .125, B), (-.04, .22, -.1, .42, .86, .125, B), (.08, -.22, .16, -.4, .66, .11, A), (-.13, -.19, -.3, -.42, .52, .095, B)], (9, .95, (A, B)), R0, LF, 7, .42)


# ---------------------------------------------------------------- SpaceFox materials: painted metal with chipped edges, soot in the creases
cream = lambda: mat('cream', 0xb9a688, 0xe2d4b8, 0xf6f0e4, rough=.55, metal=.15, scale=2.2, bump=.1, wear=.7, ao=.65, bev=.012)
orange = lambda: mat('orange', 0xa8451a, 0xd8672a, 0xf0c8a0, rough=.5, metal=.2, scale=2.6, bump=.1, wear=.8, ao=.65, bev=.012)
gun = lambda: mat('gun', 0x2c3038, 0x4c525e, 0xa8b0bc, rough=.42, metal=.85, scale=3.4, bump=.14, wear=.85, ao=.7, bev=.012)
black = lambda: mat('black', 0x121418, 0x23262d, 0x5c626c, rough=.6, metal=.5, scale=5, bump=.12, wear=.6, ao=.7, bev=.01)
plate = lambda: mat('plate', 0x5c6470, 0x828c9a, 0xdde4ec, rough=.45, metal=.6, scale=1.6, bump=.12, wear=.75, ao=.7, bev=.014)
conc = lambda: mat('conc', 0x8a8078, 0xb4a99c, 0xe4dccc, rough=.9, scale=2.2, cells=2.6, bump=.4, wear=.55, ao=.65, bev=.03)
brass = lambda: mat('brass', 0x8a5e24, 0xc08c3c, 0xf4d898, rough=.35, metal=.95, scale=4, bump=.08, wear=.75, ao=.6, bev=.01)
copper = lambda: mat('copper', 0x84401e, 0xb8683a, 0xf0b890, rough=.38, metal=.95, scale=5, bump=.08, wear=.7, ao=.6, bev=.008)
goldp = lambda: mat('goldp', 0xc88a1c, 0xf0b83c, 0xfff0b8, rough=.28, metal=1., scale=3, bump=.05, wear=.8, ao=.55, bev=.014)
crim = lambda: mat('crim', 0x3a1016, 0x661c22, 0xb87868, rough=.45, metal=.55, scale=2, bump=.12, wear=.8, ao=.72, bev=.014)
coal = lambda: mat('coal', 0x1c1618, 0x342a2e, 0x8a7470, rough=.5, metal=.7, scale=2.6, bump=.14, wear=.8, ao=.72, bev=.012)
def lamp(n, a, b): return mat('L' + n, a, b, b, rough=.35, scale=4, bump=0, wear=0, ao=.08, glow=1.)
amber = lambda: lamp('amb', 0xffa63a, 0xffd890)
cyl_ = lambda: lamp('cy', 0x3cc8ff, 0xb0f0ff)
redl = lambda: lamp('red', 0xff3c22, 0xff9a70)
greenl = lambda: lamp('gr', 0x3cff7a, 0xb8ffc8)
magl = lambda: lamp('mag', 0xff40b0, 0xffa8e0)
blul = lambda: lamp('blu', 0x3a7cff, 0xa8ccff)
white = lambda: lamp('wh', 0xfff0d8, 0xffffff)


def ball(r, m, loc, seg=20, sq=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg * 2 // 3, radius=r)
    for v in bm.verts: v.co = Vector((v.co.x * sq[0], v.co.y * sq[1], v.co.z * sq[2]))
    return obj(bm, m, loc=loc)
def hexa(r, th, m, b=.01, loc=(0, 0, 0), rot=UPR, n=6, a0=0.): return poly([(r * math.cos(a0 + 2 * pi * i / n), r * math.sin(a0 + 2 * pi * i / n)) for i in range(n)], th, m, b, loc, rot)
def frame(r0, r1, th, m, b=.01, loc=(0, 0, 0), n=6, a0=0., rot=UPR):
    """flat ring with n corners"""
    bm = bmesh.new(); V = [[bm.verts.new((r * math.cos(a0 + 2 * pi * i / n), r * math.sin(a0 + 2 * pi * i / n), z)) for i in range(n)] for r, z in ((r0, -th / 2), (r1, -th / 2), (r1, th / 2), (r0, th / 2))]
    for A, B in ((0, 1), (1, 2), (2, 3), (3, 0)):
        for i in range(n): j = (i + 1) % n; bm.faces.new([V[A][i], V[A][j], V[B][j], V[B][i]])
    return obj(bm, m, b, loc=loc, rot=rot)
def stripes(x0, x1, z0, z1, y, n, a=orange, b=black, th=.02, ax='y'):
    """hazard stripes on a face"""
    w = (x1 - x0) / n; s = (z1 - z0) * .5
    for i in range(n):
        p = [(x0 + i * w, z0), (x0 + (i + 1) * w, z0), (min(x0 + (i + 1) * w + s, x1), z1), (min(x0 + i * w + s, x1), z1)]
        poly(p, th, (a if i % 2 else b)(), .003, loc=(0, y, 0))
def bolts(pts, d, r=.03, m=None): [rivet(p, d, r, m or gun()) for p in pts]


def nozzle():
    PARTS[0] = 'main'; G_, B = gun(), black(); r = .12
    lathe([(r * .9, -.05), (r * 1.2, -.05), (r * 1.24, 0), (r * 1.2, .1), (r * 1.08, .13), (r * .9, .13)], G_, 32, .004, rot=(-pi / 2, 0, 0)); lathe([(r * 1.16, .02), (r * 1.3, .03), (r * 1.3, .055), (r * 1.16, .065)], copper(), 32, .003, rot=(-pi / 2, 0, 0))
    lathe([(0, .015), (r * .92, .015), (r * .92, .0), (0, .0)], B, 28, rot=(-pi / 2, 0, 0))
    for i in range(12): a_ = 2 * pi * i / 12; box(r * .62, .02, .016, cyl_(), .002, loc=(math.cos(a_) * r * .5, .03, math.sin(a_) * r * .5), rot=(.5, -a_, 0))
    lathe([(0, .085), (r * .1, .075), (r * .24, .03), (0, .03)], G_, 16, .002, rot=(-pi / 2, 0, 0))
    for i in range(8): a_ = 2 * pi * (i + .5) / 8; box(.022, .05, .03, G_, .003, loc=(math.cos(a_) * r * 1.2, .1, math.sin(a_) * r * 1.2), rot=(0, -a_, 0))
    part('petal'); w = r * .8; bm = bmesh.new(); pr = [(-w / 2, 0), (w / 2, 0), (w * .36, .15), (-w * .36, .15)]
    V = [[bm.verts.new((x, y, z + (.012 * (1 - abs(x) / (w / 2)) ))) for x, y in pr] for z in (0, .014)]
    bm.faces.new(V[0][::-1]); bm.faces.new(V[1])
    for i in range(4): j = (i + 1) % 4; bm.faces.new([V[0][i], V[0][j], V[1][j], V[1][i]])
    obj(bm, G_, .003); box(w * .5, .05, .008, copper(), .002, loc=(0, .06, .026)); cyl((-w * .4, 0, .008), (w * .4, 0, .008), .009, B, 8, .001)


def p_star():
    G_ = goldp(); R1, R0 = .37, .165; P = [((R1 if i % 2 == 0 else R0) * math.sin(i * pi / 5), (R1 if i % 2 == 0 else R0) * math.cos(i * pi / 5)) for i in range(10)]; bm = bmesh.new(); v = [bm.verts.new((x, y, 0)) for x, y in P]; f, k = bm.verts.new((0, 0, .13)), bm.verts.new((0, 0, -.13))
    for i in range(10): j = (i + 1) % 10; bm.faces.new([v[i], v[j], f]); bm.faces.new([v[j], v[i], k])
    obj(bm, G_, .012, 2, rot=UPR)
    for s in (-1, 1): hexa(.085, .05, brass(), .01, loc=(0, s * .1, 0), n=5, a0=pi / 2); ball(.052, amber(), (0, s * .125, 0), 14)
def p_shield():
    frame(.33, .42, .16, plate(), .012, a0=pi / 6); frame(.29, .33, .1, blul(), .004, a0=pi / 6); hexa(.3, .05, black(), .004, a0=pi / 6)
    S = [(-.15, .15), (0, .2), (.15, .15), (.14, -.02), (.08, -.14), (0, -.2), (-.08, -.14), (-.14, -.02)]; poly(S, .13, blul(), .012, rot=UPR); poly([(x * .62, y * .62) for x, y in S], .16, white(), .01, rot=UPR)
    for i in range(6): a_ = pi / 6 + i * pi / 3; x, z = .385 * math.cos(a_), .385 * math.sin(a_); box(.12, .2, .12, gun(), .02, loc=(x, 0, z), rot=(0, -a_, 0)); [rivet((x, s * .1, z), (0, s, 0), .026, brass()) for s in (-1, 1)]
def can(L, core):
    lathe([(0, -.4), (.2, -.4), (.25, -.36), (.25, -.27), (.2, -.24), (0, -.24)], plate(), 24, .01); lathe([(0, .4), (.2, .4), (.25, .36), (.25, .27), (.2, .24), (0, .24)], plate(), 24, .01); lathe([(0, -.26), (.185, -.26), (.185, .26), (0, .26)], core, 24, .004)
    for z in (-.4, .4): ring(.1, .17, z - .012, z + .012, L, 20, .003)
    for i in range(4): a_ = pi / 4 + i * pi / 2; x, y = .225 * math.cos(a_), .225 * math.sin(a_); cyl((x, y, -.3), (x, y, .3), .034, gun(), 10, .004); [ring(.03, .048, z, z + .03, brass(), 12, .003, loc=(x, y, 0)) for z in (-.14, .11)]
def p_boost():
    can(amber(), black())
    for s in (-1, 1):
        for dz in (-.13, .0, .13): poly([(-.12, dz - .06), (0, dz + .03), (.12, dz - .06), (.12, dz - .01), (0, dz + .085), (-.12, dz - .01)], .03, amber(), .004, loc=(0, s * .185, 0))
def p_repair():
    can(greenl(), black())
    for s in (-1, 1): box(.075, .03, .27, greenl(), .006, loc=(0, s * .186, 0)); box(.24, .03, .075, greenl(), .006, loc=(0, s * .186, 0))
def p_bomb():
    ball(.25, orange(), (0, 0, 0), 26); [ring(.243, .268, -.03, .03, gun(), 36, .005, rot=r) for r in ((0, 0, 0), UPR, (0, pi / 2, 0))]
    for s in (-1, 1): ring(.05, .12, .22, .27, brass(), 22, .005, rot=(s * pi / 2, 0, 0)); ball(.07, redl(), (0, -s * .235, 0), 14)
    lathe([(0, .24), (.09, .24), (.09, .31), (.05, .33), (.05, .37), (0, .37)], gun(), 16, .006); ball(.036, amber(), (0, 0, .4), 10); frame(.33, .39, .09, plate(), .01, a0=pi / 6)
    for i in range(6): a_ = pi / 6 + i * pi / 3; box(.1, .1, .05, gun(), .008, loc=(.31 * math.cos(a_), 0, .31 * math.sin(a_)), rot=(0, -a_, 0))
def p_laser():
    for x in (-.1, .1): cyl((x, 0, -.27), (x, 0, .27), .052, cyl_(), 16, .008); [ring(.05, .085, z, z + .045, copper(), 18, .004, loc=(x, 0, 0)) for z in (-.28, -.1, .06, .235)]
    for z in (-.33, .33): box(.42, .2, .1, plate(), .025, loc=(0, 0, z)); box(.16, .22, .05, cyl_(), .01, loc=(0, 0, z)); bolts([(x, s * .1, z) for x in (-.16, .16) for s in (-1, 1)], (0, 1, 0), .02, brass())
    for x in (-.225, .225): box(.05, .1, .62, gun(), .012, loc=(x, 0, 0))
def p_life():
    ring(.35, .42, -.05, .05, goldp(), 44, .012, rot=UPR); ring(.325, .35, -.03, .03, amber(), 44, .003, rot=UPR)
    for i in range(8): a_ = i * pi / 4 + pi / 8; rivet((.385 * math.cos(a_), -.05, .385 * math.sin(a_)), (0, -1, 0), .024, gun()); rivet((.385 * math.cos(a_), .05, .385 * math.sin(a_)), (0, 1, 0), .024, gun())
    poly([(0, .27), (.05, .08), (.24, -.08), (.27, -.18), (.08, -.12), (.05, -.2), (-.05, -.2), (-.08, -.12), (-.27, -.18), (-.24, -.08), (-.05, .08)], .09, cream(), .014, rot=UPR); poly([(.17, -.07), (.24, -.1), (.265, -.175), (.17, -.145)], .1, orange(), .006, rot=UPR); poly([(-.17, -.07), (-.17, -.145), (-.265, -.175), (-.24, -.1)], .1, orange(), .006, rot=UPR); poly([(0, .17), (.03, .06), (.022, -.04), (-.022, -.04), (-.03, .06)], .13, amber(), .008, rot=UPR)


def ringgate():
    n = 10; R0 = 1.7
    for i in range(n):
        a0, a1 = 2 * pi * i / n + .05, 2 * pi * (i + 1) / n - .05; k = 5
        for r0, r1, y0, y1, m, b in ((1.6, 1.86, -.16, .16, goldp(), .025), (1.84, 1.93, -.1, .1, gun(), .012), (1.55, 1.62, -.09, .09, amber(), .006)):
            bm = bmesh.new(); V = {}
            for j in range(k + 1):
                a_ = a0 + (a1 - a0) * j / k
                for q, (r, y) in enumerate(((r0, y0), (r1, y0), (r1, y1), (r0, y1))): V[j, q] = bm.verts.new((r * math.cos(a_), y, r * math.sin(a_)))
            for j in range(k):
                for q in range(4): bm.faces.new([V[j, q], V[j, (q + 1) % 4], V[j + 1, (q + 1) % 4], V[j + 1, q]])
            bm.faces.new([V[0, q] for q in (3, 2, 1, 0)]); bm.faces.new([V[k, q] for q in range(4)]); obj(bm, m, b)
        a_ = 2 * pi * i / n; x, z = math.cos(a_), math.sin(a_); box(.34, .46, .2, gun(), .03, loc=(1.76 * x, 0, 1.76 * z), rot=(0, -a_, 0)); box(.12, .5, .1, amber(), .012, loc=(1.76 * x, 0, 1.76 * z), rot=(0, -a_, 0)); am = (a0 + a1) / 2
        for s in (-1, 1): [rivet((r * math.cos(am + o), s * .16, r * math.sin(am + o)), (0, s, 0), .024, gun()) for o in (-.2, .2) for r in (1.66, 1.8)]; box(.1, .03, .3, orange(), .006, loc=(1.73 * math.cos(am), s * .165, 1.73 * math.sin(am)), rot=(0, -am, 0))


def column():
    C_, S, D = conc(), plate(), gun(); box(1.1, 1.3, .34, S, .04, loc=(0, 0, .17)); box(.86, 1.06, 3.4, C_, .05, loc=(0, 0, 2.0), jit=.0); box(1.1, 1.3, .3, S, .04, loc=(0, 0, 3.85)); box(.98, 1.18, .14, D, .02, loc=(0, 0, 3.63))
    for z in (.95, 1.95, 2.95): box(.96, 1.16, .16, D, .02, loc=(0, 0, z)); [bolts([(x, s * .58, z) for x in (-.36, -.12, .12, .36)], (0, s, 0), .032, brass()) for s in (-1, 1)]
    for s in (-1, 1):
        stripes(-.5, .5, .06, .28, s * .655, 8); box(.16, .04, .56, amber(), .01, loc=(.0, s * .545, 2.45)); box(.24, .05, .66, D, .015, loc=(0, s * .53, 2.45)); box(.3, .05, .42, S, .015, loc=(-.02, s * .545, 1.45)); [box(.24, .03, .03, D, .004, loc=(-.02, s * .58, 1.32 + k * .08)) for k in range(4)]
        cyl((s * .47, -.3, .3), (s * .47, -.3, 3.7), .055, copper(), 12, .0); cyl((s * .47, .1, .3), (s * .47, .1, 3.7), .04, D, 10, .0); [box(.09, .6, .06, S, .01, loc=(s * .47, -.1, z)) for z in (.7, 1.45, 2.45, 3.3)]; box(.05, .3, .12, amber(), .01, loc=(s * .535, .4, 3.2)); box(.06, .38, .2, D, .015, loc=(s * .515, .4, 3.2))
def lintel():
    S, D = plate(), gun(); box(5.0, 1.3, .16, S, .03, loc=(0, 0, .08)); box(5.0, 1.3, .16, S, .03, loc=(0, 0, .82))
    for s in (-1, 1):
        for i in range(10): x = -2.5 + i * .5; beam((x, s * .56, .14), (x + .5, s * .56, .76) if i % 2 else (x + .5, s * .56, .76), .09, .08, D) if i % 2 else beam((x, s * .56, .76), (x + .5, s * .56, .14), .09, .08, D)
        for i in range(6): box(.12, .12, .62, S, .015, loc=(-2.4 + i * .96, s * .58, .45))
        bolts([(-2.4 + i * .48, s * .65, z) for i in range(11) for z in (.08, .82)], (0, s, 0), .034, brass()); box(1.3, .08, .44, cream(), .02, loc=(0, s * .6, .45)); stripes(-.6, .6, .3, .6, s * .645, 7); [box(.3, .1, .12, amber(), .015, loc=(x, s * .62, .45)) for x in (-1.5, 1.5)]
    box(4.8, .8, .5, C_ if False else black(), .02, loc=(0, 0, .45)); [cyl((x, 0, .02), (x, 0, -.06), .13, D, 14, .01) for x in (-1.6, 0, 1.6)]; [ball(.09, amber(), (x, 0, -.07), 12) for x in (-1.6, 0, 1.6)]
def barrier():
    S, D, C_ = plate(), gun(), conc(); box(2.2, .9, .3, C_, .03, loc=(0, 0, .15)); box(2.14, .5, 1.6, D, .02, loc=(0, 0, 1.05)); box(2.2, .8, .22, S, .03, loc=(0, 0, 1.99))
    for s in (-1, 1):
        for x in (-.54, .54): box(.96, .1, 1.28, S, .035, loc=(x, s * .27, 1.03)); box(.62, .06, .5, cream(), .02, loc=(x, s * .33, 1.24)); [box(.6, .05, .04, D, .006, loc=(x, s * .335, .62 + k * .09)) for k in range(4)]; bolts([(x + a_, s * .32, z) for a_ in (-.41, .41) for z in (.48, 1.58)], (0, s, 0), .034, brass())
        for x in (-1.04, 0, 1.04): box(.14, .74, 1.72, D, .02, loc=(x, 0, 1.04)); box(.06, .03, .5, amber(), .006, loc=(x, s * .38, 1.2))
        stripes(-1.08, 1.08, 1.9, 2.08, s * .405, 14); box(.28, .05, .16, orange(), .012, loc=(-.54, s * .37, 1.24))
def gatepanel():
    S, D = plate(), gun(); box(1.9, .7, 1.9, D, .02, loc=(0, 0, .95))
    for s in (-1, 1):
        box(1.78, .12, 1.78, S, .05, loc=(0, s * .37, .95)); box(1.3, .08, 1.3, D, .04, loc=(0, s * .42, .95)); box(1.06, .1, .5, S, .04, loc=(0, s * .44, 1.25)); box(.5, .1, .56, S, .04, loc=(-.28, s * .44, .6)); [box(.42, .06, .045, D, .006, loc=(.3, s * .45, .4 + k * .1)) for k in range(5)]
        bolts([(x, s * .43, z) for x in (-.78, 0, .78) for z in (.17, 1.73)] + [(x, s * .43, .95) for x in (-.78, .78)], (0, s, 0), .042, brass()); box(.5, .05, .08, amber(), .01, loc=(0, s * .48, 1.25)); cyl((-.82, s * .43, .2), (-.82, s * .43, 1.7), .035, copper(), 8, 0); box(.2, .04, .2, orange(), .012, loc=(-.28, s * .49, .6))
def gatelamp():
    S, D = plate(), gun(); box(1.0, 1.28, .22, D, .025, loc=(0, 0, .11)); box(.98, .7, .08, S, .02, loc=(0, 0, .25)); box(.9, .16, .06, amber(), .01, loc=(0, 0, .3)); 
    for s in (-1, 1): stripes(-.5, .5, .02, .2, s * .65, 6); box(.2, .1, .1, amber(), .014, loc=(0, s * .5, .25)); bolts([(x, s * .45, .22) for x in (-.36, .36)], (0, 0, 1), .034, brass())


def bridge():
    S, D, C_ = plate(), gun(), cream(); L = 20.
    box(L, 1.7, .14, D, .02, loc=(0, 0, 0)); [box(1.94, 1.5, .06, S, .02, loc=(-9 + 2 * i, 0, .1)) for i in range(10)]
    for s in (-1, 1):
        y = s * .82; box(L, .16, .18, S, .02, loc=(0, y, 0)); box(L, .14, .14, S, .02, loc=(0, y, 1.5))
        for i in range(10): x = -10 + 2 * i; beam((x, y, .05), (x + 1, y, 1.45), .1, .09, D); beam((x + 1, y, 1.45), (x + 2, y, .05), .1, .09, D); box(.12, .12, 1.5, S, .012, loc=(x + 1, y, .75)); bolts([(x + 1, y + s * .08, z) for z in (.02, 1.5)], (0, s, 0), .06, brass())
        for i in range(8): x = -8.75 + 2.5 * i; cyl((x, y, -.05), (x, y, -.42), .016, D, 6, 0); lathe([(0, -.42), (.05, -.42), (.14, -.52), (.14, -.55), (0, -.55)], orange(), 14, .004, loc=(x, y, 0)); ball(.085, amber(), (x, y, -.58), 12)
        tube([(-10 + 20 * k / 24, y + s * .1, .55 + .3 * math.cos(k * pi / 3)) for k in range(25)], .03, black(), 6); tube([(-10 + 20 * k / 24, y + s * .13, .4 + .22 * math.cos(k * pi / 4 + 1)) for k in range(25)], .02, copper(), 6)
    [box(.1, 1.6, .1, D, .012, loc=(-9 + 2 * i, 0, 1.5)) for i in range(10)]
    box(2.4, 1.5, 1.25, C_, .1, loc=(2.6, 0, .8)); box(2.5, 1.6, .12, orange(), .04, loc=(2.6, 0, 1.46)); [box(.5, .04, .4, amber(), .03, loc=(2.6 + x, s * .76, .95)) for x in (-.7, 0, .7) for s in (-1, 1)]; [frame(.24, .31, .06, D, .008, loc=(2.6 + x, s * .77, .95), n=8, a0=pi / 8) for x in (-.7, 0, .7) for s in (-1, 1)]; cyl((3.4, .3, 1.5), (3.4, .3, 2.5), .03, D, 6, 0); ball(.06, redl(), (3.4, .3, 2.52), 10); cyl((1.9, 0, 1.5), (1.9, 0, 1.75), .05, D, 8, 0); lathe([(0, 0), (.1, .02), (.3, .14), (.32, .16), (0, .06)], S, 18, .004, loc=(1.9, 0, 1.75), rot=(.7, 0, 0)); stripes(-9.6, -7.6, -.06, .06, -.91, 12); stripes(7.6, 9.6, -.06, .06, -.91, 12)


def hall(P, Tr, D, M, L1, L2, win=False, fort=False):
    """one corridor length: x -7.2..7.2, y 0..6 away from the viewer, z -2.1..4.3. P plates, Tr trim, D dark, M pipes, L1 L2 lamps"""
    X, F, C_, Y = 7.2, -2.1, 4.3, 6.
    box(4.6, Y, .3, D, .02, loc=(0, Y / 2, F - .17)); [box(2.2, 1.44, .1, P, .03, loc=(s * 1.14, .75 + 1.5 * i, F - .02)) for s in (-1, 1) for i in range(4)]
    for s in (-1, 1):
        [box(2.5, 2.92, .16, P, .04, loc=(s * 3.62, 1.5 + 3 * i, F + .02)) for i in range(2)]; box(.12, Y, .1, L1, .01, loc=(s * 2.33, Y / 2, F + .0)); [box(2.1, .1, .05, D, .01, loc=(s * 3.62, .5 + .5 * i, F + .115)) for i in range(11)]
        beam((s * 4.9, Y / 2, F + .0), (s * 7.05, Y / 2, F + 1.35), Y, .2, D, .02) if False else None
        # sloped skirt, wall, sloped cornice
        for a_, b_, m in (((4.85, F + .02), (6.9, F + 1.3), P), ((6.9, C_ - 1.1), (5.2, C_ - .02), P)):
            p0, p1 = Vector((s * a_[0], 0, a_[1])), Vector((s * b_[0], 0, b_[1])); d = p1 - p0; an = math.atan2(d.z, d.x); [box(d.length - .06, 1.94, .16, m, .04, loc=((p0 + p1) / 2 + Vector((0, 1.0 + 2 * i, 0))), rot=(0, -an, 0)) for i in range(3)]
        if not win:
            for i in range(2):
                y = 1.6 + 2.85 * i; box(.2, 2.6, 2.7, D, .03, loc=(s * 7.12, y, 1.05)); box(.16, 2.3, 1.0, P, .05, loc=(s * 7.0, y, 1.75)); box(.16, 1.05, 1.1, P, .05, loc=(s * 7.0, y - .62, .5)); box(.16, 1.05, 1.1, Tr, .05, loc=(s * 7.0, y + .62, .5)); box(.06, 1.7, .16, L2 if i else L1, .012, loc=(s * 6.9, y, 1.9)); [box(.05, .8, .05, D, .006, loc=(s * 6.9, y - .62, .2 + .13 * k)) for k in range(5)]; bolts([(s * 6.91, y + q, z) for q in (-1.05, 1.05) for z in (1.35, 2.15)], (-s, 0, 0), .05, brass())
        else:
            box(.3, Y, .3, D, .03, loc=(s * 7.05, Y / 2, -.35)); box(.3, Y, .3, D, .03, loc=(s * 7.05, Y / 2, 2.65)); [box(.22, .14, 3.0, Tr, .02, loc=(s * 7.02, y, 1.15)) for y in (2.05, 4.0)]; box(.08, Y, .07, L1, .008, loc=(s * 6.88, Y / 2, -.17)); box(.08, Y, .07, L1, .008, loc=(s * 6.88, Y / 2, 2.47))
        for k, (dx, dz, r, m) in enumerate(((.0, .0, .16, M), (.36, .16, .11, D), (.62, .36, .08, Tr), (.18, .4, .06, M))): cyl((s * (6.35 - dx), 0, C_ - .75 + dz), (s * (6.35 - dx), Y, C_ - .75 + dz), r, m, 12, 0); [ring(r, r + .05, y, y + .1, D, 14, .005, loc=(s * (6.35 - dx), 0, C_ - .75 + dz), rot=(-pi / 2, 0, 0)) for y in (1.4, 4.4)] if k < 2 else None
        cyl((s * 6.55, 0, F + 1.42), (s * 6.55, Y, F + 1.42), .1, M, 10, 0)
    # ceiling
    box(10.6, Y, .3, D, .02, loc=(0, Y / 2, C_ + .16)); [box(2.3, 2.9, .12, P, .04, loc=(s * 3.5, 1.5 + 3 * i, C_ - .02)) for s in (-1, 1) for i in range(2)]; box(2.4, .9, .3, D, .04, loc=(0, 1.6, C_ - .1)); box(2.0, .5, .1, L1, .02, loc=(0, 1.6, C_ - .27)); box(2.4, .9, .3, D, .04, loc=(0, 4.6, C_ - .1)); box(2.0, .5, .1, L1, .02, loc=(0, 4.6, C_ - .27)); [cyl((x, 0, C_ - .12), (x, Y, C_ - .12), .07, M, 8, 0) for x in (-1.7, -1.5, 1.6)]
    # the rib: a big portal frame that marks every module
    w = .42; R_ = [(4.7, F - .05), (6.75, F + 1.25), (6.75, C_ - 1.15), (5.05, C_ - .05)]
    for s in (-1, 1):
        for a_, b_ in zip(R_, R_[1:]): beam((s * a_[0], .24, a_[1]), (s * b_[0], .24, b_[1]), .5, w, Tr, .05); beam((s * a_[0] * .985, .24, a_[1]), (s * b_[0] * .985, .24, b_[1]), .2, w * .3, D, .02)
        for x, z in R_[1:3]: box(.62, .56, .62, D, .06, loc=(s * x, .24, z)); bolts([(s * x, -.05, z + q) for q in (-.18, .18)], (0, -1, 0), .06, brass()); box(.16, .05, .3, L2, .012, loc=(s * x, -.05, z))
        box(.08, .1, 1.5, L2, .012, loc=(s * 6.5, .02, 1.1))
    beam((-5.05, .24, C_ - .05), (5.05, .24, C_ - .05), .5, w, Tr, .05); beam((-4.7, .24, F + .02), (4.7, .24, F + .02), .16, w, Tr, .03); stripes(-1.2, 1.2, C_ - .3, C_ - .08, -.02, 10)
    if fort:
        for s in (-1, 1):
            poly([(s * 6.4, F + 1.3), (s * 5.3, 1.1), (s * 6.4, C_ - 1.2)], .3, D, .04, loc=(0, .24, 0)); poly([(s * 6.2, .2), (s * 5.62, 1.1), (s * 6.2, 2.0)], .34, L2, .02, loc=(0, .24, 0)); [box(.1, .16, .9, L2, .015, loc=(s * 6.86, 1.2 + .5 * i, 1.1)) for i in range(8)] if not win else None
        poly([(-1.5, C_ - .1), (0, C_ - 1.25), (1.5, C_ - .1)], .3, D, .04, loc=(0, .24, 0)); poly([(-.6, C_ - .3), (0, C_ - .8), (.6, C_ - .3)], .36, L2, .02, loc=(0, .24, 0))
def hallA(): hall(plate(), cream(), gun(), copper(), cyl_(), amber())
def hallB(): hall(plate(), orange(), gun(), copper(), cyl_(), amber(), win=True)
def fortA(): hall(crim(), brass(), coal(), copper(), redl(), amber(), fort=True)
def fortB(): hall(coal(), brass(), crim(), copper(), redl(), amber(), win=True, fort=True)


globals()[ID](); finish(float(os.environ.get('AOD', '.35')))
