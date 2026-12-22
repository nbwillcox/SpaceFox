# blender -b --python lowpoly.py -- id target_tris tex [voxels]   raw/<id>.glb -> low/<id>.npz + low/<id>_{col,orm,nrm,ao}.png
import bpy, sys, os, numpy as np, time
a = sys.argv[sys.argv.index('--') + 1:]; id, target, tex = a[0], int(a[1]), int(a[2]); VX = int(a[3]) if len(a) > 3 else 200; keep = '--keepall' in a
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); O = os.path.join(R, 'low'); os.makedirs(O, exist_ok=True); t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; bpy.ops.import_scene.gltf(filepath=os.path.join(R, 'raw', id + '.glb')); hi = next(o for o in bpy.data.objects if o.type == 'MESH'); bpy.context.view_layer.objects.active = hi
for o in bpy.data.objects: o.select_set(o == hi)
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
dim = max(hi.dimensions); vs = dim / VX
lo = hi.copy(); lo.data = hi.data.copy(); lo.name = 'low'; sc.collection.objects.link(lo); lo.data.materials.clear()
for o in bpy.data.objects: o.select_set(o == lo)
bpy.context.view_layer.objects.active = lo
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=dim * 1e-5); bpy.ops.object.mode_set(mode='OBJECT')
m = lo.modifiers.new('v', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = vs; m.use_smooth_shade = True; bpy.ops.object.modifier_apply(modifier='v')
# outer skin only: the largest shell
import bmesh
def shells():
    bm = bmesh.new(); bm.from_mesh(lo.data); bm.verts.ensure_lookup_table(); seen = set(); out = []
    for v in bm.verts:
        if v.index in seen: continue
        st = [v]; seen.add(v.index); c = []
        while st:
            q = st.pop(); c.append(q)
            for e in q.link_edges:
                w = e.other_vert(q)
                if w.index not in seen: seen.add(w.index); st.append(w)
        out.append(c)
    out.sort(key=len, reverse=True); n0 = len(out[0]); dead = [v for c in out[1:] for v in c if len(c) < n0 * (0.0 if not keep else 0.01) or not keep]; bmesh.ops.delete(bm, geom=dead, context='VERTS'); bm.to_mesh(lo.data); bm.free(); return len(out)
n = shells(); f0 = len(lo.data.polygons)
s = lo.modifiers.new('s', 'SMOOTH'); s.factor = 0.4; s.iterations = 2; bpy.ops.object.modifier_apply(modifier='s')
sw = lo.modifiers.new('w', 'SHRINKWRAP'); sw.target = hi; sw.wrap_method = 'NEAREST_SURFACEPOINT'; bpy.ops.object.modifier_apply(modifier='w')
d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, target / (2 * f0)); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.shade_smooth(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.2, island_margin=0.0025, area_weight=0.2); bpy.ops.uv.pack_islands(margin=0.003) ; bpy.ops.object.mode_set(mode='OBJECT')
# bake
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6; sc.cycles.samples = 1; sc.cycles.use_denoising = False
mat = hi.data.materials[0]; nt = mat.node_tree; bs = next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED'); outn = next(q for q in nt.nodes if q.type == 'OUTPUT_MATERIAL')
def src(sock):
    while sock.links:
        q = sock.links[0].from_node
        if q.type == 'TEX_IMAGE': return q
        sock = next((i for i in q.inputs if i.links), None)
        if sock is None: return None
    return None
nc, no = src(bs.inputs['Base Color']), src(bs.inputs['Roughness']); em = nt.nodes.new('ShaderNodeEmission')
lm = bpy.data.materials.new('low'); lm.use_nodes = True; lo.data.materials.append(lm); tn = lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active = tn
for o in bpy.data.objects: o.select_set(o in (hi, lo))
bpy.context.view_layer.objects.active = lo; bk = sc.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = vs * 1.6; bk.max_ray_distance = vs * 5; bk.margin = 6
def bake(name, typ, noncol, link=None, size=tex, **k):
    im = bpy.data.images.new(name, size, size); im.colorspace_settings.name = 'Non-Color' if noncol else 'sRGB'; tn.image = im
    if link is not None: nt.links.new(link.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], outn.inputs['Surface'])
    elif typ == 'NORMAL': nt.links.new(bs.outputs[0], outn.inputs['Surface'])
    bpy.ops.object.bake(type=typ, **k); im.filepath_raw = os.path.join(O, f'{id}_{name}.png'); im.file_format = 'PNG'; im.save()
bake('col', 'EMIT', False, nc); 
if no: bake('orm', 'EMIT', True, no, size=max(256, tex // 2))
bake('nrm', 'NORMAL', True)
hi.hide_render = True; hi.select_set(False); bk.use_selected_to_active = False; sc.cycles.samples = 24; w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = dim * 0.25; bake('ao', 'AO', True, size=512)
me = lo.data; me.calc_loop_triangles(); T = np.array([t.loops[:] for t in me.loop_triangles]); co = np.array([v.co[:] for v in me.vertices]); vi = np.array([l.vertex_index for l in me.loops]); uv = np.array([u.uv[:] for u in me.uv_layers.active.data]); k = np.concatenate([vi[:, None], np.round(uv * 8192)], 1); _, f, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); p = co[vi[f]]
np.savez(os.path.join(O, id + '.npz'), P=np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1), uv=np.stack([uv[f][:, 0], 1 - uv[f][:, 1]], 1), I=inv.ravel()[T]); print('LOW', id, 'shells', n, 'tris', len(hi.data.polygons), '->', len(T), round(time.time() - t0), 's')
