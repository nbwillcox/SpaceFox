"""The squadron's radio garble. Real voices (Kokoro, local) speak loose syllables; each is cut tight, bent into an animal and
run through a small radio. Writes assets/sfx/voice.bin (FLAC clips back to back) + voice.json {who: {vowel: [[offset, bytes], ...]}}.
Run with StickDoosh/tools/.venv (kokoro_onnx, soundfile, numpy)."""
import io, json, os, sys, time
import numpy as np, soundfile as sf
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); G = os.path.dirname(R); M = os.path.join(os.path.dirname(G), 'StickDoosh', 'tools', 'models'); OUT = os.path.join(G, 'assets', 'sfx'); os.makedirs(OUT, exist_ok=True)
RAW = os.path.join(R, 'voice', 'raw.npz'); SR = 24000; rng = np.random.default_rng(5)
# who: voice, speaking speed, pitch (resample), and the animal in it
WHO = {
    'vale': dict(v='af_bella', sp=1.25, p=1.06, len=.17), 'moss': dict(v='am_puck', sp=1.2, p=.93, len=.17, croak=(31, .75), drive=1.8),
    'juno': dict(v='af_nova', sp=1.45, p=1.34, len=.135, trill=(24, .45)), 'bram': dict(v='am_onyx', sp=1.15, p=.8, len=.2, drive=2.6, croak=(52, .3)),
}
VOW = {'a': 'ɑ', 'e': 'ɛ', 'i': 'i', 'o': 'oʊ', 'u': 'u'}; CON = {'vale': ['v', 'l', 'f', 'm', 's', 'ɹ'], 'moss': ['b', 'ɡ', 'w', 'm', 'ɹ', 'p'], 'juno': ['k', 't', 'n', 'j', 'ʧ', 'd'], 'bram': ['ɡ', 'b', 'd', 'ɹ', 'h', 'm']}


def say():
    if os.path.exists(RAW): return dict(np.load(RAW))
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(M, 'kokoro-v1.0.onnx'), os.path.join(M, 'voices-v1.0.bin')); o = {}; t = time.time()
    for w, c in WHO.items():
        for vn, v in VOW.items():
            # one breath per vowel: six syllables with gaps, so they carry natural attack and melody
            x, sr = k.create(', '.join(f'{q}ˈ{v}' for q in CON[w]) + '.', voice=c['v'], speed=c['sp'], lang='en-us', is_phonemes=True); o[w + '_' + vn] = np.asarray(x, np.float32)
        print(w, round(time.time() - t, 1), 's', flush=True)
    np.savez(RAW, **o); return o


def env(x, ms=6): n = max(1, int(SR * ms / 1000)); return np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same') + 1e-12)
def cut(x, want=6):
    e = env(x, 12); th = e.max() * .13; on = e > th; ed = np.flatnonzero(np.diff(np.concatenate([[0], on.astype(int), [0]]))); S = [(a, b) for a, b in zip(ed[::2], ed[1::2]) if b - a > SR * .045]; J = []
    for a, b in S:
        if J and a - J[-1][1] < SR * .03: J[-1] = (J[-1][0], b)
        else: J.append((a, b))
    return [x[max(0, a - int(.006 * SR)):b] for a, b in J][:want]
def resample(x, r): n = int(len(x) / r); return np.interp(np.arange(n) * r, np.arange(len(x)), x).astype(np.float32)
def biquad(x, f, q, kind):
    from math import sin, cos, pi
    w = 2 * pi * f / SR; a = sin(w) / (2 * q); c = cos(w); b = {'hp': ((1 + c) / 2, -(1 + c), (1 + c) / 2), 'lp': ((1 - c) / 2, 1 - c, (1 - c) / 2), 'bp': (a, 0, -a)}[kind]; A = (1 + a, -2 * c, 1 - a); y = np.zeros_like(x); x1 = x2 = y1 = y2 = 0.
    b0, b1, b2 = (v / A[0] for v in b); a1, a2 = A[1] / A[0], A[2] / A[0]
    for i, v in enumerate(x.tolist()): o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2, x1, y2, y1 = x1, v, y1, o; y[i] = o
    return y


def clip(x, c):
    x = resample(x, c['p']); n = int(c['len'] * SR); x = x[:n] if len(x) > n else x; t = np.arange(len(x)) / SR
    if 'croak' in c: f, d = c['croak']; ph = 2 * np.pi * np.cumsum(f * (1 + .25 * np.sin(2 * np.pi * 5 * t))) / SR; g = (np.maximum(0, np.cos(ph)) ** 2.2); x = x * (1 - d + d * 1.9 * g)              # vocal sacs flutter
    if 'trill' in c: f, d = c['trill']; x = x * (1 - d + d * (.5 + .5 * np.sign(np.sin(2 * np.pi * f * t))) * 1.5)
    x = x / (np.abs(x).max() + 1e-6)
    if 'drive' in c: x = np.tanh(x * c['drive']) / np.tanh(c['drive'])
    # radio: narrow band, a little nasal ring, and a dash of 8-bit grit
    y = biquad(biquad(x, 260, .7, 'hp'), 4300, .7, 'lp') + .55 * biquad(x, 1500, 1.4, 'bp'); h = np.repeat(y[::2], 2)[:len(y)]; h = np.round(h * 28) / 28; y = .72 * y + .28 * h
    a, r = int(.004 * SR), int(.035 * SR); e = np.ones(len(y)); e[:a] = np.linspace(0, 1, a); e[-r:] *= np.linspace(1, 0, r) ** 1.4; y = y * e; lv = np.sqrt((y ** 2).mean()); return np.clip(y * (.2 / max(lv, 1e-4)), -.98, .98).astype(np.float32)


o = say(); B = bytearray(); J = {}; tot = 0
for w, c in WHO.items():
    J[w] = {}
    for vn in VOW:
        J[w][vn] = []
        for s in cut(o[w + '_' + vn]): y = clip(s, c); f = io.BytesIO(); sf.write(f, y, SR, format='FLAC', subtype='PCM_16'); b = f.getvalue(); J[w][vn].append([len(B), len(b)]); B += b; tot += len(y) / SR
    print(w, {k: len(v) for k, v in J[w].items()})
open(os.path.join(OUT, 'voice.bin'), 'wb').write(bytes(B)); json.dump(J, open(os.path.join(OUT, 'voice.json'), 'w'), separators=(',', ':')); print('KB', len(B) // 1024, 'seconds', round(tot, 1))
