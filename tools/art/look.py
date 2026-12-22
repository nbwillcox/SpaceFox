# blender -b --python look.py -- out.png file.glb [...] : one row per model, five angles, our glow masks shown
import bpy, sys, math, mathutils, os
a = sys.argv[sys.argv.index('--') + 1:]; out = os.path.abspath(a[0]); files = a[1:]; N = int(os.environ.get('RES', '360'))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
for e in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try: sc.render.engine = e; break
    except Exception: pass
sc.render.resolution_x = sc.render.resolution_y = N; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6
try: sc.eevee.taa_render_samples = 8
except Exception: pass
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.32, .37, .47, 1); b.inputs[1].default_value = 1.1
s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); s.data.energy = 3.6; s.rotation_euler = (.7, .25, .5); sc.collection.objects.link(s); c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); c.data.type = 'ORTHO'; sc.collection.objects.link(c); sc.camera = c; sc.view_settings.view_transform = 'Standard'; k = 0
for f in files:
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f); new = [o for o in bpy.data.objects if o not in old]; bpy.context.view_layer.update(); me = [o for o in new if o.type == 'MESH']
    for m in {s_.material for o in me for s_ in o.material_slots if s_.material}:
        nt = m.node_tree; bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); nm = next((n for n in nt.nodes if n.type == 'NORMAL_MAP'), None); src = nm.inputs['Color'].links[0].from_node if nm and nm.inputs['Color'].links else None
        if src and bs.inputs['Base Color'].links:
            sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(src.outputs[0], sp.inputs[0]); nt.links.new(bs.inputs['Base Color'].links[0].from_socket, bs.inputs['Emission Color']); mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 3; nt.links.new(sp.outputs[2], mu.inputs[0]); nt.links.new(mu.outputs[0], bs.inputs['Emission Strength']); nm.mute = True
    P = [o.matrix_world @ mathutils.Vector(v) for o in me for v in o.bound_box]; lo = mathutils.Vector([min(p[i] for p in P) for i in range(3)]); hi = mathutils.Vector([max(p[i] for p in P) for i in range(3)]); m = (lo + hi) / 2; r = (hi - lo).length; c.data.ortho_scale = max(hi - lo) * 1.2
    for az, el in ((0, 5), (35, 25), (90, 5), (180, 12), (0, 88)):
        A, E = math.radians(az), math.radians(el); d = mathutils.Vector((math.sin(A) * math.cos(E), -math.cos(A) * math.cos(E), math.sin(E))); c.location = m + d * r * 2; c.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); c.data.clip_end = r * 6; sc.render.filepath = f'{out[:-4]}_{k:03d}.png'; bpy.ops.render.render(write_still=True); k += 1
    for o in new: bpy.data.objects.remove(o, do_unlink=True)
