"""Orchestral score with MiniMax Music 3 (local). python music.py gen|post [names...]
gen makes two takes per tune; post scores them, picks one, finds a beat-matched loop, levels it and writes assets/music/<name>.m4a"""
import json, os, shutil, sys, time
import numpy as np
from comfy import *
MD = os.path.join(ROOT, 'music'); os.makedirs(MD, exist_ok=True)
AS = os.path.join(os.path.dirname(ROOT), 'assets')

COMMON = ("Vocal Details: None. Purely instrumental video game soundtrack, no vocals, no singing, no choir words, no lyrics, no spoken words. "
          "Production: modern AAA re-recording of a 1990s console space shooter score: live brass and string sections together with punchy analog synth bass, FM bells, electric guitar and a tight live drum kit, "
          "clear heroic melody in front, warm slightly gritty analog mix, steady tempo throughout so that it can loop, no long fade out.")
# name: (seconds, bpm, key, mood, arrangement)
M = {
    'title': (130, 112, 'D minor to D major', "Main theme of a cocky fox starfighter captain and her little squadron. Starts lonely and starry, becomes a proud, swaggering heroic march.", "Intro: soft FM bells and warm synth pad over distant snare. Main theme: French horns and trumpets carry a bold memorable singable melody over driving snare march and synth bass. Middle: mellow electric piano and flute variation, cozy. Climax: full brass, strings runs, timpani, guitar power chords."),
    'hangar': (120, 92, 'F major', "Cozy workshop aboard a carrier ship between missions. Relaxed, warm, tinkering, a bit funky.", "Lead: muted trumpet and Rhodes electric piano trade a lazy friendly tune. Bed: round upright bass, brushed drums, soft wah guitar, vibraphone, small tool-like percussion clinks, warm analog pads. Middle: whistling synth lead and clarinet."),
    'canyon': (150, 140, 'E minor', "First mission: racing low through a sunset canyon. Adventurous, daring, catchy, confident.", "Rhythm: galloping snare and tom drum kit, driving octave synth bass, chugging electric guitar. Lead: trumpets and horns bold hook, answered by strings runs and FM synth lead. Middle: half-time spacious section with solo horn over arpeggios, then full return with timpani."),
    'space': (150, 132, 'C minor', "Weaving through an asteroid belt. Tense, cool, floating, rhythmic.", "Rhythm: syncopated drum kit, pulsing sequenced synth bass, shakers. Lead: French horn and lead synth in unison, staccato strings answers. Bed: shimmering arpeggios, bowed metal textures. Middle: sparse sonar-like bells and low brass swells, then builds back."),
    'water': (150, 124, 'A major', "Skimming over a glass-flat alien sea at dawn. Bright, breezy, free, a little melancholic.", "Lead: singing strings and soprano sax-like synth over sparkling FM bells and harp arpeggios. Rhythm: light fast drum kit, slap bass, congas, acoustic guitar. Middle: airy flute solo with soft pads, then uplifting brass reprise."),
    'foundry': (150, 126, 'D minor', "Volcanic weapon foundry. Heavy, industrial, hot, menacing but groovy.", "Rhythm: anvil strikes, metal pipe hits, big distorted drums, grinding synth bass, down-tuned guitar riffs. Lead: trombones and low horns sinister theme, brass stabs. Middle: mechanical breakdown with ticking percussion and tuba, then guitar solo over full brass."),
    'tunnel': (150, 116, 'F sharp minor', "Creeping at speed through a dead space station. Suspenseful, cold, mysterious, pulsing.", "Rhythm: tight electronic beat with gated snare, ticking hi-hats, deep pulsing bass. Lead: eerie theremin-like synth and solo cello melody, muted trumpets. Bed: metallic echoes, minor FM bells, tremolo strings. Middle: near silence with heartbeat drum, then dramatic horns."),
    'arena': (150, 146, 'G minor', "Dogfight against elite aces inside a violet nebula. Aggressive, thrilling, swashbuckling.", "Rhythm: fast rock drum kit with double kick fills, racing bass guitar, staccato strings ostinato. Lead: trumpets fanfare hook, harmonized electric guitars, whirling woodwind runs. Middle: soaring string melody over half-time drums, then full-speed return."),
    'warp': (140, 154, 'B minor', "Hurtling through a golden warp tunnel. Euphoric, dizzying, hypnotic speed.", "Rhythm: four-on-the-floor electronic kick with live drum fills, rolling sixteenth synth bass. Lead: bright supersaw lead with French horns doubling, cascading arpeggios, orchestral hits. Middle: weightless breakdown with choir-like pads and bells, then huge drop with brass."),
    'final': (160, 138, 'C minor', "Assault on the Regent's fortress core. Epic, desperate, determined, the hero theme against darkness.", "Rhythm: war drums, snare march, relentless string ostinato, distorted synth bass. Lead: full brass section plays the hero melody in minor, organ-like synth, tolling bells. Middle: lonely solo horn over soft strings, hope returns, key lifts, then gigantic full orchestra and guitars."),
    'boss': (140, 156, 'E minor', "Boss battle against a colossal war machine. Urgent, menacing, relentless.", "Rhythm: pounding toms and double-time rock drums, alarm-like synth stabs, grinding low brass ostinato in odd accents, chugging guitar. Lead: trombones threatening riff, shrieking strings, trumpets heroic counter-theme. Middle: tense half-time with sirens-like synth and timpani rolls, then faster return."),
}


def gen(names, takes=1):
    for k in range(takes):                                       # one take of everything first, then the alternatives
        for n in names:
            sec, bpm, key, mood, arr = M[n]
            dst = os.path.join(MD, f'{n}_{k}.flac')
            if os.path.exists(dst): continue
            t = time.time(); g = G(); cap = f"Global Metadata: Heroic retro space opera game soundtrack, full-length piece of about {round(sec / 30) / 2} minutes. {bpm} BPM, {key}. {mood}\n\n{COMMON}\n\nArrangement: {arr}"
            # a song-shaped plan: with bare [Instrumental] sections the model stops after about 65 s
            lyr = "\n\n".join(f"[{q}]\n[Instrumental]" for q in "Intro,Verse,Pre-Chorus,Chorus,Verse,Pre-Chorus,Chorus,Bridge,Solo,Chorus,Outro".split(","))
            m = g.n('UNETLoader', unet_name='minimax_music3_dit_fp16.safetensors', weight_dtype='default'); c = g.n('CLIPLoader', clip_name='minimax_music3_text_encoder_pruned_int8_convrot.safetensors', type='minimax', device='default'); v = g.n('VAELoader', vae_name='minimax_music3_dav.safetensors')
            e = g.n('MiniMaxMusic3TextEncode', clip=c[0], caption=cap, lyrics=lyr, seed=500 + k * 37, max_duration=float(sec) + 15, cfg_scale=1.7, top_k=50); z = g.n('ConditioningZeroOut', conditioning=e[0]); l = g.n('EmptyMiniMaxMusic3LatentAudio', seconds=e[1], batch_size=1)
            s = g.n('KSampler', model=m[0], seed=900 + k * 11, steps=30, cfg=1.7, sampler_name='euler', scheduler='simple', positive=e[0], negative=z[0], latent_image=l[0], denoise=1.0)
            g.n('SaveAudio', audio=g.n('VAEDecodeAudioTiled', samples=s[0], vae=v[0], tile_size=1536, overlap=64)[0], filename_prefix='tmp/mus_' + n)
            try: shutil.move(run(g)[0], dst); print('music', n, k, round(time.time() - t, 1), flush=True)
            except Exception as ex: print('FAIL music', n, k, str(ex)[:600], flush=True)
    print('DONE music', flush=True)


def read(fn):
    import av
    c = av.open(fn); st = c.streams.audio[0]; rs = av.AudioResampler(format='fltp', layout='stereo', rate=44100); out = []
    for f in c.decode(st): out += [r.to_ndarray() for r in rs.resample(f)]
    out += [r.to_ndarray() for r in rs.resample(None)]; return np.concatenate(out, 1)


def feats(x, sr=44100):
    """chroma-ish log spectrum frames and onset envelope at 43 fps"""
    m = x.mean(0); n = 2048; hop = 1024; w = np.hanning(n); fr = np.lib.stride_tricks.sliding_window_view(m, n)[::hop] * w; S = np.abs(np.fft.rfft(fr, axis=1)); f = np.fft.rfftfreq(n, 1 / sr)
    B = np.zeros((len(S), 48)); ok = (f > 80) & (f < 5000); b = np.floor(np.log2(f[ok] / 80) * 8).astype(int).clip(0, 47); L = np.log1p(S[:, ok] * 20)
    for i in range(48):
        if (b == i).any(): B[:, i] = L[:, b == i].mean(1)
    on = np.maximum(np.diff(B, axis=0, prepend=B[:1]), 0).sum(1); return B, on, sr / hop


def loop_points(x):
    B, on, fps = feats(x); N = len(B); B = (B - B.mean(0)) / (B.std(0) + 1e-6); w = int(4 * fps); best = (-9, 0, 0)
    a0, a1, e0, e1 = int(4 * fps), int(min(26 * fps, N * 0.25)), int(N * 0.62), N - w - int(2.5 * fps)
    for d in range((e0 - a0) % 4 + (e0 - a1) // 4 * 4 - 4, e1 - a0, 4):         # one gap between start and end at a time: a running sum gives every start at once
        a = np.arange(a0, a1, 4); a = a[(a + d >= e0) & (a + d < e1)]
        if d < 1 or not len(a): continue
        r = np.concatenate([[0], np.cumsum(np.einsum('ij,ij->i', B[:N - d], B[d:]))]); c = (r[a + w] - r[a]) / (w * B.shape[1]); i = int(np.argmax(c))
        if c[i] > best[0]: best = (float(c[i]), int(a[i]), int(a[i]) + d)
    _, a, e = best                                      # refine to one frame, then to the sample
    c = max(((B[a:a + w] * B[e + d:e + d + w]).mean(), d) for d in range(-6, 7)); e += c[1]; sr = 44100; m = x.mean(0); sa, se = int(a / fps * sr), int(e / fps * sr); n = sr
    seg = m[sa:sa + n]; r = 1600; cc = [float(seg @ m[se + d:se + d + n]) for d in range(-r, r, 4)]; se += -r + 4 * int(np.argmax(cc)); return sa / sr, se / sr, float(best[0])


def post(names):
    import av
    from process import manifest
    os.makedirs(os.path.join(AS, 'music'), exist_ok=True); rep = {}
    fn = os.path.join(AS, 'music.json'); J = json.load(open(fn)) if os.path.exists(fn) else {}
    for n in names:
        cand = []
        for k in range(4):
            p = os.path.join(MD, f'{n}_{k}.flac')
            if not os.path.exists(p): continue
            x = read(p); rms = np.sqrt((x ** 2).mean()); q = np.sqrt((x[:, :x.shape[1] // 4410 * 4410].mean(0).reshape(-1, 4410) ** 2).mean(1)); gaps = float((q < rms * 0.08).mean()); clipn = float((np.abs(x) > 0.995).mean()); a, e, c = loop_points(x)
            lv = 20 * np.log10(q / rms + 1e-6); live = np.nonzero(lv > -26)[0]; tail = live[-1] / 10 + 0.1; inner = float((lv[live[0]:live[-1]] < -26).mean())   # where the music really ends
            hole = (lv[int(a * 10):int(e * 10)] < -26).mean() if e > a else 1
            if c < 0.62 or e - a < 60 or hole > 0.03 or e > tail: a, e, c = 1.2, min(tail + 0.9, x.shape[1] / 44100 - 0.05), 0.6   # play to the end, then start again
            gaps = inner; cand.append((c - gaps * 3 - clipn * 40 + min(1, (e - a) / 90) * 0.35, k, x, a, e, c, gaps))
            print(n, k, 'len %.0f loop %.1f-%.1f match %.2f silence %.1f%% clip %.3f%%' % (x.shape[1] / 44100, a, e, c, gaps * 100, clipn * 100), flush=True)
        if not cand: continue
        _, k, x, a, e, c, gaps = max(cand, key=lambda t: t[0]); x = x[:, :int((e + 2.6) * 44100)]
        # level: match loudness of the busiest half, soft limit
        # slow level riding: about half of the dynamic range is kept, so soft passages still carry on TV speakers
        hop = 4410; nb = x.shape[1] // hop + 1; pw = np.array([(x[:, i * hop:(i + 1) * hop] ** 2).mean() if i * hop < x.shape[1] else 0 for i in range(nb)]); ker = np.hanning(61); ker /= ker.sum(); env = np.sqrt(np.convolve(np.pad(pw, 30, mode='edge'), ker, 'valid')) + 1e-5
        rg = np.clip((np.sqrt((x ** 2).mean()) / env) ** 0.5, 0.55, 3.2); x = x * np.interp(np.arange(x.shape[1]), np.arange(nb) * hop + hop / 2, rg).astype(np.float32)
        r = np.sqrt((x ** 2).mean()); g = 0.115 / max(r, 1e-4); x = np.tanh(x * g * 1.05) / 1.05; x[:, :800] *= np.linspace(0, 1, 800); x[:, -60000:] *= np.linspace(1, 0, 60000)
        out = os.path.join(AS, 'music', n + '.m4a'); o = av.open(out, 'w', format='ipod', options={'movflags': 'faststart'}); s = o.add_stream('aac', rate=44100); s.bit_rate = 128000; s.layout = 'stereo'
        for i in range(0, x.shape[1], 1024):
            b = np.ascontiguousarray(x[:, i:i + 1024].astype(np.float32)); f = av.AudioFrame.from_ndarray(b, format='fltp', layout='stereo'); f.sample_rate = 44100; f.pts = i
            for p in s.encode(f): o.mux(p)
        for p in s.encode(None): o.mux(p)
        o.close(); J[n] = {'a': round(a, 4), 'b': round(e, 4), 'take': k, 'kb': os.path.getsize(out) // 1024}; print('->', n, J[n], flush=True)
    json.dump(J, open(fn, 'w'), separators=(',', ':'))


if __name__ == '__main__': (gen if sys.argv[1] == 'gen' else post)(sys.argv[2:] or list(M))
