"""Pixal3D multi-view -> game mesh with baked PBR maps, all inside ComfyUI."""
from comfy import G, run


def views_to_glb(views, prefix, faces=20000, tex=2048, res=1536, seed=42, remesh=768, crop_shared=True, steps=(12, 20, 12, 12), fov=20.0, variants=None, fill=20.0):
    """views: dict front/left/back/right -> file name in IN. Returns the .glb path.
    faces = triangle budget of the output, tex = texture size."""
    g = G()
    unet = g.n('UNETLoader', unet_name='pixal3d_multiview_int8_convrot.safetensors', weight_dtype='default')
    dino = g.n('CLIPVisionLoader', clip_name='dino_v3_L_naf_fp32.safetensors')
    svae = g.n('VAELoader', vae_name='trellis_2_shape_vae_bf16.safetensors')
    tvae = g.n('VAELoader', vae_name='trellis_2_texture_vae_bf16.safetensors')
    kw = {k: g.n('LoadImage', image=name)[0] for k, name in views.items()}   # already framed on black by split.py
    cond = g.n('Pixal3DMultiViewConditioning', clip_vision_model=dino[0], fov=fov, **kw)
    # structure
    m1 = g.n('ModelSamplingSD3', model=g.n('RescaleCFG', model=g.n('CFGOverride', model=unet[0], cfg=1.0, start_percent=0.667, end_percent=1.0)[0], multiplier=0.7)[0], shift=5.0)
    k1 = g.n('KSampler', model=m1[0], seed=seed + 14, steps=steps[0], cfg=7.5, sampler_name='euler', scheduler='normal', positive=cond[0], negative=cond[1], latent_image=g.n('EmptyTrellis2LatentStructure', batch_size=1)[0], denoise=1.0)
    vox = g.n('VaeDecodeStructureTrellis2', samples=k1[0], vae=svae[0], resolution='32')
    # shape
    m2 = g.n('RescaleCFG', model=g.n('CFGOverride', model=unet[0], cfg=1.0, start_percent=0.769, end_percent=1.0)[0], multiplier=0.5)
    s1 = g.n('Trellis2ShapeStage', positive=cond[0], negative=cond[1], voxel=vox[0])
    k2 = g.n('KSampler', model=m2[0], seed=seed, steps=steps[1], cfg=7.5, sampler_name='euler', scheduler='normal', positive=s1[0], negative=s1[1], latent_image=s1[2], denoise=1.0)
    if res > 512:
        up = g.n('Trellis2UpsampleStage', positive=s1[0], negative=s1[1], shape_latent=k2[0], vae=svae[0], target_resolution=res)
        k3 = g.n('KSampler', model=m2[0], seed=seed, steps=steps[2], cfg=7.5, sampler_name='euler', scheduler='simple', positive=up[0], negative=up[1], latent_image=up[2], denoise=1.0)
    else:                                           # small props: the 512 shape is final
        up, k3 = s1, k2
    dec = g.n('VaeDecodeShapeTrellis', samples=k3[0], vae=svae[0])
    # texture
    ts = g.n('Trellis2TextureStage', positive=up[0], negative=up[1], shape_latent=k3[0])
    k4 = g.n('KSampler', model=unet[0], seed=seed + 1, steps=steps[3], cfg=1.0, sampler_name='euler', scheduler='normal', positive=ts[0], negative=ts[1], latent_image=ts[2], denoise=1.0)
    col = g.n('VaeDecodeTextureTrellis', samples=k4[0], vae=tvae[0], shape_subdivides=dec[1])
    # game mesh: one watertight skin (no inner shell), then a feature-preserving reduction
    outs = []
    for tag, sm, dm, *ov in (variants or [('', 'solid', 'qem')]):
        ov = ov[0] if ov else {}
        kw = {'mesh': dec[0], 'resolution': ov.get('remesh', remesh), 'sign_mode': 'solid' if sm.startswith('solid') else sm, 'band': ov.get('band', 1.0), 'project_back': 0.0, 'fix_poles': False, 'smooth_iters': 0, 'drop_small_components': 0.004, 'precluster_max_verts': 20000000}
        kw.update({'solid': {'sign_mode.fill': ov.get('fill', fill), 'sign_mode.qef': False}, 'solidq': {'sign_mode.fill': 20.0, 'sign_mode.qef': True}, 'sdf': {'sign_mode.qef': True, 'sign_mode.manifold': False}, 'udf': {'sign_mode.qef': False, 'sign_mode.drop_inverted_components': True, 'sign_mode.drop_enclosed_components': True}}[sm])
        hi = g.n('RemeshMesh', **kw)
        dk = {'mesh': hi[0], 'target_face_count': faces, 'placement_mode': dm}
        if dm == 'qem': dk.update({'placement_mode.line_quadric_weight': 1.0, 'placement_mode.feature_edge_quadric_weight': 20.0, 'placement_mode.feature_edge_min_dihedral_deg': 35.0, 'placement_mode.clamp_v_to_edge': True})
        lo = g.n('DecimateMesh', **dk)
        lo = g.n('MeshSmoothNormals', mesh=lo[0], crease_angle=180.0)
        uv = g.n('UnwrapMesh', mesh=lo[0], segmenter='pec', resolution=tex, padding=3, weld_distance=0.0002)
        bk = g.n('BakeTextureFromVoxel', mesh=uv[0], voxel_colors=col[0], texture_size=tex, reference_mesh=dec[0])
        nm = g.n('BakeNormalMapFromMesh', low_poly=uv[0], high_poly=hi[0], resolution=tex, cage_distance=0.04, ignore_backfaces=True)
        ao = g.n('BakeAmbientOcclusion', low_poly=uv[0], high_poly=hi[0], resolution=min(1024, tex), samples=64, max_distance=0.6, strength=1.0, bias=0.01)
        out = g.n('ApplyTextureToMesh', mesh=uv[0], base_color=bk[0], metallic=bk[1], roughness=bk[2], occlusion=ao[0], normal_map=nm[0])
        g.n('SaveGLB', mesh=out[0], filename_prefix=prefix + tag)
    return [f for f in run(g, timeout=5400) if f.endswith('.glb')]
