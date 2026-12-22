"""Tiny ComfyUI client and the graphs used by the SpaceFox art pipeline. One job at a time."""
import json, os, shutil, time, urllib.request, urllib.error, uuid

HOST = 'http://127.0.0.1:8188'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # _artsrc
IN, OUT = os.path.join(ROOT, 'in'), os.path.join(ROOT, 'out')


def _req(path, data=None):
    r = urllib.request.Request(HOST + path, data=json.dumps(data).encode() if data is not None else None, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(r, timeout=60) as f:
        b = f.read()
    return json.loads(b) if b else {}


class G:
    """graph builder: g.n('Type', a=1, b=other[0]) returns a handle; handle[i] is output i"""
    def __init__(self): self.d = {}
    def n(self, typ, **inp):
        i = str(len(self.d) + 1)
        self.d[i] = {'class_type': typ, 'inputs': {k: (list(v) if isinstance(v, tuple) else v) for k, v in inp.items()}}
        class H:
            def __getitem__(s, k): return (i, k)
        return H()


def run(g, timeout=3600, poll=1.0):
    """queue, wait, return the list of output files (absolute paths). Raises on error."""
    try:
        r = _req('/prompt', {'prompt': g.d, 'client_id': uuid.uuid4().hex})
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode()[:3000])
    pid, t0 = r['prompt_id'], time.time()
    while time.time() - t0 < timeout:
        try:
            h = _req('/history/' + pid)
        except (OSError, urllib.error.URLError):
            time.sleep(3); continue
        if pid in h:
            st = h[pid].get('status', {})
            if st.get('status_str') == 'error':
                msg = [m for m in st.get('messages', []) if m[0] == 'execution_error']
                raise RuntimeError(json.dumps(msg)[:2500])
            files = []
            for o in h[pid]['outputs'].values():
                for v in o.values():
                    if isinstance(v, list):
                        for q in v:
                            if isinstance(q, dict) and q.get('filename') and q.get('type', 'output') == 'output':
                                files.append(os.path.join(OUT, q.get('subfolder', ''), q['filename']))
            return files
        time.sleep(poll)
    raise TimeoutError(pid)


def put_in(path, name=None):
    name = name or os.path.basename(path)
    dst = os.path.join(IN, name)
    if os.path.abspath(path) != os.path.abspath(dst):
        shutil.copyfile(path, dst)
    return name


# ---------------------------------------------------------------- images
def zimage(prompt, prefix, w=1024, h=1024, seed=1, steps=9):
    g = G()
    m = g.n('UNETLoader', unet_name='z_image_turbo_bf16.safetensors', weight_dtype='default')
    c = g.n('CLIPLoader', clip_name='qwen_3_4b.safetensors', type='lumina2', device='default')
    v = g.n('VAELoader', vae_name='ae.safetensors')
    p = g.n('CLIPTextEncode', text=prompt, clip=c[0])
    z = g.n('ConditioningZeroOut', conditioning=p[0])
    s = g.n('ModelSamplingAuraFlow', model=m[0], shift=3.0)
    l = g.n('EmptySD3LatentImage', width=w, height=h, batch_size=1)
    k = g.n('KSampler', model=s[0], seed=seed, steps=steps, cfg=1.0, sampler_name='res_multistep', scheduler='simple', positive=p[0], negative=z[0], latent_image=l[0], denoise=1.0)
    d = g.n('VAEDecode', samples=k[0], vae=v[0])
    g.n('SaveImage', images=d[0], filename_prefix=prefix)
    return run(g)


def qedit(images, prompt, prefix, seed=1, w=None, h=None, steps=4):
    """Qwen Image Edit 2509 with the 4-step Lightning LoRA. images: 1..3 file names in IN"""
    g = G()
    m = g.n('UNETLoader', unet_name='qwen_image_edit_2509_fp8_e4m3fn.safetensors', weight_dtype='default')
    lo = g.n('LoraLoaderModelOnly', model=m[0], lora_name='Qwen-Image-Edit-2509-Lightning-4steps-V1.0-bf16.safetensors', strength_model=1.0)
    s = g.n('ModelSamplingAuraFlow', model=lo[0], shift=3.0)
    cn = g.n('CFGNorm', model=s[0], strength=1.0)
    c = g.n('CLIPLoader', clip_name='qwen_2.5_vl_7b_fp8_scaled.safetensors', type='qwen_image', device='default')
    v = g.n('VAELoader', vae_name='qwen_image_vae.safetensors')
    kw = {}
    for i, im in enumerate(images):
        kw['image%d' % (i + 1)] = g.n('LoadImage', image=im)[0]
    p = g.n('TextEncodeQwenImageEditPlus', clip=c[0], vae=v[0], prompt=prompt, **kw)
    ng = g.n('ConditioningZeroOut', conditioning=p[0])
    lat = g.n('EmptySD3LatentImage', width=w or 1024, height=h or 1024, batch_size=1)
    k = g.n('KSampler', model=cn[0], seed=seed, steps=steps, cfg=1.0, sampler_name='euler', scheduler='simple', positive=p[0], negative=ng[0], latent_image=lat[0], denoise=1.0)
    d = g.n('VAEDecode', samples=k[0], vae=v[0])
    g.n('SaveImage', images=d[0], filename_prefix=prefix)
    return run(g)


def q21(prompt, prefix, images=(), seed=1, w=1024, h=1024, neg='', res=1024):
    """Qwen Image 2.1 Turbo: text to image, or an edit of up to ten reference images (file names in IN)"""
    g = G()
    m = g.n('QwenImage21Cache', model=g.n('UNETLoader', unet_name='qwen_image_2.1_turbo_int8_convrot.safetensors', weight_dtype='default')[0], device='auto', dtype='default')
    c = g.n('CLIPLoader', clip_name='qwen3vl_8b_int8_convrot.safetensors', type='qwen_image', device='default')
    v = g.n('VAELoader', vae_name='qwen_image_2.1_vae_bf16.safetensors')
    kw = {'images.image_%d' % (i + 1): g.n('LoadImage', image=im)[0] for i, im in enumerate(images)}
    if images: kw['vae'] = v[0]
    t = g.n('TextEncodeQwenImage21', **{'clip': c[0], 'prompt': prompt, 'negative_prompt': neg, 'resolution': res, **kw})
    lat = g.n('EmptyLatentImage', width=w, height=h, batch_size=1)
    gd = g.n('CFGGuider', model=m[0], positive=t[0], negative=t[1], cfg=1.0)
    s = g.n('SamplerCustomAdvanced', noise=g.n('RandomNoise', noise_seed=seed)[0], guider=gd[0], sampler=g.n('KSamplerSelect', sampler_name='euler')[0],
            sigmas=g.n('ManualSigmas', sigmas='1.0, 0.978453, 0.95418, 0.926626, 0.89508, 0.845148, 0.704534, 0.414568, 0')[0], latent_image=lat[0])
    d = g.n('VAEDecode', samples=s[0], vae=v[0])
    g.n('SaveImage', images=d[0], filename_prefix=prefix)
    return run(g)


def mask(name, prefix):
    """BiRefNet foreground mask of an input image, saved as a greyscale png"""
    g = G()
    im = g.n('LoadImage', image=name)
    b = g.n('LoadBackgroundRemovalModel', bg_removal_name='birefnet.safetensors')
    mk = g.n('RemoveBackground', bg_removal_model=b[0], image=im[0])
    g.n('SaveImage', images=g.n('MaskToImage', mask=mk[0])[0], filename_prefix=prefix)
    return run(g)


if __name__ == '__main__':
    print(_req('/system_stats'))
