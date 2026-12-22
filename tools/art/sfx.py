"""Every sound effect, built from layers: body, transient, grit, air, room. Writes assets/sfx/sfx.bin (FLAC clips back to back)
and sfx.json {name: [[offset, bytes], ...variants]}. python sfx.py [names...] renders to _artsrc/sfx/*.wav as well."""
import io, json, os, sys, zlib
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(os.path.dirname(R), 'assets', 'sfx'); WAV = os.path.join(R, 'sfx'); os.makedirs(OUT, exist_ok=True); SR = 32000; pi2 = 2 * np.pi
rng = np.random.default_rng(1)
T = lambda d: np.arange(int(d * SR)) / SR
def sweep(d, f0, f1, k=4.0): t = T(d); return f1 + (f0 - f1) * np.exp(-k * t / d)
def osc(f, shape='sine', d=None, ph=0.):
    f = np.broadcast_to(np.asarray(f, float), (int(d * SR),)) if d else np.asarray(f, float); p = np.cumsum(f) / SR + ph; q = p % 1
    if shape == 'sine': return np.sin(pi2 * p)
    if shape == 'tri': return 4 * np.abs(q - .5) - 1
    dt = np.maximum(f / SR, 1e-6); bl = lambda x: np.where(x < dt, 2 * x / dt - (x / dt) ** 2 - 1, np.where(x > 1 - dt, ((x - 1) / dt) ** 2 + 2 * (x - 1) / dt + 1, 0))
    if shape == 'saw': return 2 * q - 1 - bl(q)
    return np.where(q < .5, 1., -1.) + bl(q) - bl((q + .5) % 1)
def fm(d, fc, ratio, ix, k=3.): t = T(d); fc = np.broadcast_to(fc, t.shape); m = np.sin(pi2 * np.cumsum(fc * ratio) / SR) * ix * np.exp(-k * t / d); return np.sin(pi2 * np.cumsum(fc) / SR + m)
def nz(d): return rng.uniform(-1, 1, int(d * SR))
def pink(d): x = np.fft.rfft(rng.normal(size=int(d * SR))); f = np.maximum(np.fft.rfftfreq(int(d * SR), 1 / SR), 20); y = np.fft.irfft(x / np.sqrt(f), int(d * SR)); return y / np.abs(y).max()
def flt(x, kind, f, o=2): return sosfilt(butter(o, np.clip(np.array(f) / (SR / 2), 1e-4, .98), kind, output='sos'), x)
def svf(x, f, q=.7, mode='lp'):
    """filter whose cutoff moves, block by block"""
    f = np.broadcast_to(f, x.shape); g = np.tan(np.pi * np.clip(f, 20, SR * .45) / SR); k = 1 / q; a = b = 0.; y = np.empty_like(x)
    for i in range(len(x)): gi = g[i]; h = 1 / (1 + gi * (gi + k)); hp = (x[i] - (gi + k) * a - b) * h; bp = gi * hp + a; a = gi * hp + bp; lp = gi * bp + b; b = gi * bp + lp; y[i] = lp if mode == 'lp' else bp * k if mode == 'bp' else hp
    return y
def ad(d, a=.003, k=5., hold=0.): t = T(d); return np.minimum(t / max(a, 1e-5), 1) * np.exp(-k * np.maximum(t - a - hold, 0) / d) * np.minimum((d - t) / .006, 1).clip(0, 1)
def drive(x, g): return np.tanh(x * g) / np.tanh(g)
def crush(x, bits=6, hold=3): y = np.repeat(x[::hold], hold)[:len(x)]; s = 2 ** (bits - 1); return np.round(y * s) / s
def mix(*L):
    n = max(int(at * SR) + len(x) for x, g, at in L); o = np.zeros(n)
    for x, g, at in L: i = int(at * SR); o[i:i + len(x)] += x * g
    return o
def room(x, d=.5, wet=.2, hp=300, pre=.012): ir = nz(d) * np.exp(-6.9 * T(d) / d); ir = flt(flt(ir, 'high', hp), 'low', 6500); ir[:int(pre * SR)] = 0; ir /= np.sqrt((ir ** 2).sum()); n = len(x) + len(ir); w = fftconvolve(x, ir)[:n]; o = np.zeros(n); o[:len(x)] = x; o[:len(w)] += w * wet; return o
def debris(d, n, f=(900, 5200), k=3.): 
    o = np.zeros(int(d * SR)); t0 = np.sort(rng.beta(1, 2.4, n)) * d * .85
    for t in t0: l = rng.uniform(.012, .06); f0 = rng.uniform(*f); c = (np.sin(pi2 * f0 * T(l)) * .6 + np.sin(pi2 * f0 * 1.51 * T(l)) * .4 + nz(l) * .35) * ad(l, .0008, 6); i = int(t * SR); e = min(len(c), len(o) - i); o[i:i + e] += c[:e] * rng.uniform(.25, 1) * np.exp(-k * t / d)
    return o
def bell(f, d, k=5., parts=((1, 1), (2.01, .5), (3.02, .28), (4.7, .16), (6.3, .08))): return sum(g * np.sin(pi2 * f * r * T(d)) * np.exp(-k * (1 + .5 * i) * T(d) / d) for i, (r, g) in enumerate(parts)) * np.minimum(T(d) / .002, 1)
def arp(notes, step, d, f): return mix(*[(f(n), 1, i * step) for i, n in enumerate(notes)])
N = lambda m: 440 * 2 ** ((m - 69) / 12)

S = {}
def snd(name, n=1, peak=.9):
    def dec(fn): S[name] = (fn, n, peak); return fn
    return dec

# ---------------------------------------------------------------- the Firebrand's guns
@snd('laser1', 4, .62)
def _(v): d = .2; f = sweep(d, 2300 + v * 130, 340, 7); return room(mix((drive(osc(f, 'saw') * .6 + osc(f * .502, 'square') * .5, 1.8) * ad(d, .001, 6.5), .8, 0), (osc(sweep(.05, 5200, 1500, 6)) * ad(.05, .0005, 5), .5, 0), (flt(nz(.03), 'high', 3500) * ad(.03, .0005, 5), .35, 0), (osc(sweep(.12, 210, 70, 5)) * ad(.12, .001, 5), .55, 0)), .22, .16)
@snd('laser2', 4, .68)
def _(v): d = .22; f = sweep(d, 2000 + v * 110, 300, 6.5); a = osc(f, 'saw') + osc(f * 1.012, 'saw', ph=.3); return room(mix((drive(a * .5 + osc(f * .5, 'square') * .4, 2.2) * ad(d, .001, 6), .8, 0), (fm(.09, 1500, 2.7, 5) * ad(.09, .0005, 6), .4, 0), (osc(sweep(.14, 190, 60, 5)) * ad(.14, .001, 4.5), .7, 0)), .24, .18)
@snd('laser3', 4, .78)
def _(v): d = .24; f = sweep(d, 1500 + v * 90, 170, 5.5); return room(mix((drive(osc(f, 'square') * .6 + osc(f * 1.5, 'saw') * .5 + pink(d) * .35, 3) * ad(d, .001, 5.5), .8, 0), (fm(.12, 900, 1.41, 7) * ad(.12, .0005, 5), .5, 0), (osc(sweep(.18, 160, 45, 5)) * ad(.18, .001, 4), .9, 0)), .26, .2)
@snd('charge', 1, .55)
def _(v): d = 1.4; t = T(d); f = 150 * 2 ** (t / d * 2.6); w = .5 + .5 * np.sin(pi2 * np.cumsum(7 + 26 * (t / d) ** 2) / SR); x = osc(f, 'saw') * .35 + osc(f * 1.498, 'saw') * .25 + osc(f * 2.003) * .5; return svf(x * (.55 + .45 * w) + pink(d) * .12 * (t / d), 500 + 4200 * (t / d) ** 2, 2.2) * np.minimum(t / .08, 1) * (.35 + .65 * t / d) * np.minimum((d - t) / .03, 1)
@snd('lock', 3, .5)
def _(v): f = 1180 * 2 ** (v * 3 / 12); return mix((osc(f, 'square', .045) * ad(.045, .001, 2), .5, 0), (osc(f * 1.5, 'square', .09) * ad(.09, .001, 4), .55, .05), (bell(f * 3, .16), .25, .05))
@snd('missile', 2, .8)
def _(v): d = .85; t = T(d); n = svf(pink(d), 600 + 3800 * np.exp(-((t - .12) / .16) ** 2) + 500, 1.1, 'bp'); return room(mix((n * ad(d, .02, 3.6, .1), 1.6, 0), (drive(osc(sweep(d, 150, 460, -1.2) * (1 + .02 * np.sin(pi2 * 31 * t)), 'saw'), 2) * ad(d, .02, 5), .35, 0), (osc(sweep(.18, 240, 50, 5)) * ad(.18, .001, 4), .9, 0)), .4, .2)
@snd('deflect', 3, .7)
def _(v): f = 1500 + v * 170; return room(mix((bell(f, .5, 6, ((1, 1), (1.47, .7), (2.09, .6), (2.76, .5), (3.9, .3))), .7, 0), (fm(.14, sweep(.14, 3400, 900, 4), .5, 6) * ad(.14, .0005, 5), .6, 0), (flt(nz(.02), 'high', 2500) * ad(.02, .0003, 4), .7, 0)), .4, .25)
@snd('bomb', 1, .97)
def _(v): d = 2.6; t = T(d); s = svf(pink(.5)[::-1] * T(.5) * 2, 300 + 5200 * T(.5) * 2, 1.2, 'bp'); b = svf(pink(d), 5200 * np.exp(-3.2 * t) + 90, .8); return room(mix((s, .9, 0), (drive(b * 3, 2) * ad(d, .004, 4.4), 1, .46), (osc(sweep(d, 130, 24, 4)) * ad(d, .003, 4, .15), 1.5, .46), (fm(.7, sweep(.7, 700, 90, 5), 1.7, 9) * ad(.7, .001, 5), .4, .46), (debris(1.6, 40), .25, .7)), 1.4, .35)
# ---------------------------------------------------------------- hits and explosions
@snd('hit', 5, .55)
def _(v): f = 420 + v * 95; return mix((bell(f, .11, 6, ((1, 1), (2.32, .8), (3.7, .5), (5.2, .4))), .5, 0), (flt(nz(.035), 'band', (900, 5200)) * ad(.035, .0004, 4), .9, 0), (osc(sweep(.05, 300, 120, 4)) * ad(.05, .0005, 4), .5, 0))
@snd('armor', 4, .5)
def _(v): f = 1900 + v * 230; return room(mix((bell(f, .22, 7, ((1, 1), (1.34, .8), (1.83, .7), (2.71, .5), (4.1, .3))), .7, 0), (flt(nz(.015), 'high', 3000) * ad(.015, .0003, 4), .8, 0)), .25, .2)
def boom(size, v):
    d = .55 + .5 * size; t = T(d); w = svf(pink(d), (3800 - 700 * size) * np.exp(-(5.5 - size) * t / d * 1.4) + 110, .75); k = osc(sweep(d, 170 - 26 * size, 30, 6)) * ad(d, .002, 6.4 - size); cr = flt(nz(.05), 'band', (700, 6500)) * ad(.05, .0004, 5)
    return room(mix((drive(w * 3.4, 2.4) * ad(d, .002, 5.2), .9, 0), (k, 1.1 + .25 * size, 0), (cr, .9, 0), (crush(drive(w * 2, 2) * ad(d, .002, 7), 5, 5), .25, 0), (debris(d * .9, int(9 + 13 * size)), .3, .05)), .4 + .35 * size, .18 + .06 * size)
S['boom1'] = (lambda v: boom(.7, v), 4, .82); S['boom2'] = (lambda v: boom(1.8, v), 3, .95)
@snd('rockboom', 3, .85)
def _(v): d = .8; t = T(d); w = svf(pink(d), 1500 * np.exp(-4 * t / d) + 120, .8); return room(mix((drive(w * 3, 2) * ad(d, .002, 5.4), 1, 0), (osc(sweep(.4, 120, 38, 5)) * ad(.4, .002, 5), 1, 0), (debris(.75, 34, (260, 1700), 2), .75, .01)), .4, .2)
@snd('shatter', 3, .75)
def _(v): return room(mix((debris(.9, 60, (2400, 9500), 2.2), .8, 0), (bell(1750 + 200 * v, .7, 6, ((1, 1), (1.52, .7), (2.63, .6), (3.41, .5), (5.1, .3))), .45, 0), (flt(nz(.05), 'high', 3500) * ad(.05, .0004, 5), .8, 0), (osc(sweep(.2, 260, 60, 5)) * ad(.2, .001, 5), .6, 0)), .6, .3)
@snd('bossboom', 1, .97)
def _(v): L = [(boom(1.4 + .3 * (i % 3), i), .55, t) for i, t in enumerate((0, .17, .31, .52, .66))]; d = 3.4; t = T(d); w = svf(pink(d), 4200 * np.exp(-2.1 * t) + 70, .8); return room(mix(*L, (drive(w * 3.5, 2.5) * ad(d, .004, 4.2), 1.1, .9), (osc(sweep(d, 110, 20, 4.4)) * ad(d, .004, 3.6, .3), 1.7, .9), (debris(2.4, 90, (300, 4200), 1.5), .4, 1.1)), 1.8, .4)
@snd('damage', 2, .9)
def _(v): d = .5; t = T(d); return room(mix((drive(svf(pink(d), 2600 * np.exp(-6 * t) + 160, .9) * 3, 2.4) * ad(d, .001, 5.5), .9, 0), (drive(osc(sweep(d, 240, 60, 4), 'saw'), 3) * ad(d, .001, 6), .45, 0), (fm(.3, 620, 1.37, 8) * ad(.3, .0005, 6), .45, 0), (osc(sweep(.22, 150, 42, 5)) * ad(.22, .001, 4), 1, 0)), .3, .16)
@snd('crash', 2, .95)
def _(v): d = .8; t = T(d); return room(mix((drive(svf(pink(d), 3200 * np.exp(-5 * t) + 120, .8) * 3.4, 3) * ad(d, .001, 5), .9, 0), (osc(sweep(.4, 140, 32, 5)) * ad(.4, .001, 4.2), 1.3, 0), (bell(196, .7, 5, ((1, 1), (1.41, .8), (2.23, .7), (3.13, .5), (4.6, .4))), .45, .01), (debris(.7, 26, (500, 3600)), .5, .03)), .5, .22)
@snd('death', 1, .97)
def _(v): d = 1.5; t = T(d); return room(mix((boom(2.0, 0), .8, 0), (drive(osc(sweep(d, 760, 44, 3.2) * (1 + .05 * np.sin(pi2 * 13 * t)), 'saw'), 2) * ad(d, .003, 3.4), .33, .02), (boom(1.6, 1), .65, .34), (debris(1.5, 50, (400, 4800), 1.6), .4, .3)), 1., .3)
@snd('eshot1', 4, .42)
def _(v): d = .26; f = sweep(d, 900 + v * 60, 230, 4); return room(mix((svf(osc(f, 'saw') + osc(f * .75, 'square') * .6, 2600 * np.exp(-6 * T(d)) + 400, 2.5) * ad(d, .003, 5), .6, 0), (fm(d, f * .5, 3.02, 4) * ad(d, .002, 6), .5, 0)), .25, .2)
@snd('eshot2', 3, .6)
def _(v): d = .4; f = sweep(d, 420 + v * 30, 80, 4); return room(mix((drive(osc(f, 'saw') + osc(f * 1.007, 'saw', ph=.4), 2.4) * ad(d, .003, 5), .5, 0), (svf(pink(d), 1800 * np.exp(-5 * T(d)) + 200, 1) * ad(d, .002, 5), 1.2, 0), (osc(sweep(.25, 130, 40, 5)) * ad(.25, .001, 4), .8, 0)), .35, .25)
# ---------------------------------------------------------------- flying
@snd('roll', 2, .7)
def _(v): d = .72; t = T(d); m = np.sin(np.pi * np.minimum(t / d, 1)); w = .6 + .4 * np.sin(pi2 * 5.6 * t - 1.2); return mix((svf(pink(d), 380 + 3300 * m * w, 1.6, 'bp') * m * w, 2.2, 0), (osc(220 + 420 * m, 'tri') * m * .5 * w, .35, 0), (bell(1320, .5, 5), .14, .04))
@snd('boost', 1, .85)
def _(v): d = 1.0; t = T(d); return room(mix((svf(pink(d), 260 + 5200 * np.exp(-((t - .2) / .2) ** 2) + 900, .9) * ad(d, .03, 3.4, .12), 1.7, 0), (drive(osc(70 + 330 * (1 - np.exp(-5 * t)), 'saw'), 2.2) * ad(d, .02, 4), .4, 0), (osc(sweep(.35, 190, 38, 5)) * ad(.35, .002, 3.6), 1.2, 0)), .5, .18)
@snd('brake', 1, .6)
def _(v): d = .55; t = T(d); return mix((svf(pink(d), 2600 * np.exp(-6 * t) + 260, 1.3) * ad(d, .008, 4), 1.4, 0), (osc(sweep(d, 420, 110, 3), 'tri') * ad(d, .01, 5), .3, 0), (flt(nz(.12), 'high', 4200) * ad(.12, .002, 5), .35, .02))
# ---------------------------------------------------------------- good things
@snd('star', 3, .55)
def _(v): n = 88 + (0, 2, 4)[v]; return room(mix((bell(N(n), .28, 6), .6, 0), (bell(N(n + 5), .5, 6), .7, .06), (osc(N(n), 'square', .05) * ad(.05, .001, 3), .16, 0), (osc(N(n + 5), 'square', .08) * ad(.08, .001, 3), .16, .06)), .5, .22)
def chip(m, d=.16, g=.5): f = N(m); return mix((osc(f, 'square', d) * ad(d, .002, 4), .28 * g, 0), (bell(f * 2, d * 2.4, 6), .5 * g, 0), (osc(f, 'tri', d) * ad(d, .002, 3.5), .5 * g, 0))
S['pickup'] = (lambda v: room(arp([72, 76, 79, 84], .055, .2, lambda m: chip(m)), .5, .22), 1, .65)
S['shield'] = (lambda v: room(mix((arp([67, 74, 79, 86], .06, .3, lambda m: chip(m, .3)), .7, 0), (svf(osc(np.linspace(180, 760, int(.7 * SR)), 'saw'), np.linspace(300, 3600, int(.7 * SR)), 2) * ad(.7, .05, 3.4), .35, 0)), .7, .28), 1, .7)
S['weaponup'] = (lambda v: room(mix((arp([64, 71, 76, 83, 88], .06, .2, lambda m: chip(m, .22)), .8, .1), (fm(.35, np.linspace(200, 1500, int(.35 * SR)), 2, 5, -1) * ad(.35, .02, 2.6), .3, 0), (bell(N(95), .7, 5), .3, .36)), .7, .28), 1, .75)
S['bonus'] = (lambda v: room(mix((chip(79 + v * 2, .1), .7, 0), (chip(86 + v * 2, .16), .7, .055)), .4, .2), 6, .5)
S['ring'] = (lambda v: room(mix((bell(N(76 + [0, 2, 4, 5, 7, 9, 11, 12][v]), .8, 6), .7, 0), (bell(N(83 + [0, 2, 4, 5, 7, 9, 11, 12][v]), .9, 6), .5, .05), (svf(pink(.35), np.linspace(900, 5200, int(.35 * SR)), 1.4, 'bp') * ad(.35, .03, 4), .5, 0)), .7, .28), 8, .62)
S['life'] = (lambda v: room(arp([76, 79, 88, 84, 86, 91], .09, .2, lambda m: chip(m, .2)), .7, .26), 1, .75)
S['rescue'] = (lambda v: room(mix((arp([67, 71, 74, 79, 83], .08, .3, lambda m: chip(m, .3)), .8, 0), *[(chip(m, .8), .4, .42) for m in (67, 71, 74, 79)]), .8, .3), 1, .75)
def brassy(m, d, g=1.): f = N(m); t = T(d); v = 1 + .004 * np.sin(pi2 * 5.2 * t) * np.minimum(t / .25, 1); x = sum(osc(f * v * (1 + c), 'saw', ph=p) for c, p in ((-.004, 0), (.003, .3), (.0, .6))); return svf(x / 3, 500 + 3600 * np.minimum(t / .05, 1) * np.exp(-1.6 * t / d), .9) * np.minimum(t / .02, 1) * np.minimum((d - t) / .06, 1).clip(0, 1) * g
def tim(m, d=.8): return osc(sweep(d, N(m) * 1.5, N(m), 14)) * ad(d, .002, 4.5) + flt(nz(d), 'low', 500) * ad(d, .001, 12) * .6
def fan(seq, bass, tail): 
    L = [(brassy(m, d), .5, t) for t, d, *ms in seq for m in ms] + [(tim(m), .9, t) for t, m in bass]; return room(mix(*L), tail, .3)
S['clear'] = (lambda v: fan([(0, .16, 67, 71), (.17, .16, 67, 71), (.34, .16, 67, 71), (.51, .34, 74, 79), (.87, .16, 72, 76), (1.04, .16, 74, 78), (1.21, 1.7, 79, 83, 86, 91)], [(0, 43), (.51, 50), (1.21, 43), (1.45, 43)], 1.5), 1, .85)
S['over'] = (lambda v: fan([(0, .4, 69, 72), (.42, .4, 67, 71), (.84, .4, 65, 69), (1.26, 1.9, 57, 60, 64)], [(0, 45), (1.26, 33)], 1.6), 1, .8)
S['start'] = (lambda v: room(mix((fan([(0, .12, 67, 74), (.13, .12, 67, 74), (.26, .8, 74, 79, 83)], [(0, 43), (.26, 38)], .8), .9, 0), (svf(pink(1.1), np.linspace(300, 6000, int(1.1 * SR)), 1) * ad(1.1, .5, 3), .6, 0)), .6, .2), 1, .8)
S['ready'] = (lambda v: room(mix(*[(chip(m, .2), .8, i * .11) for i, m in enumerate((67, 72, 79))], (bell(N(91), .8, 5), .25, .33)), .6, .24), 1, .6)
S['respawn'] = (lambda v: room(mix((svf(osc(np.linspace(80, 520, int(.9 * SR)), 'saw'), np.linspace(200, 4200, int(.9 * SR)), 1.8) * ad(.9, .3, 3), .45, 0), (arp([60, 67, 72, 79], .1, .2, lambda m: chip(m, .22)), .7, .2)), .7, .28), 1, .7)
# ---------------------------------------------------------------- warnings
@snd('warning', 1, .7)
def _(v): h = lambda f: svf(osc(np.full(int(.26 * SR), f), 'saw') + osc(np.full(int(.26 * SR), f * 1.5), 'square') * .4, 2300, 1.4) * ad(.26, .006, 1.2); return room(mix(*[(h(f), .6, i * .27) for i, f in enumerate((622, 466, 622, 466))]), .5, .25)
@snd('low', 1, .42)
def _(v): return mix((osc(1244, 'square', .07) * ad(.07, .002, 2), .4, 0), (osc(1244, 'square', .07) * ad(.07, .002, 2), .4, .11))
@snd('bossin', 1, .95)
def _(v):
    d = 3.0; t = T(d); g = drive(osc(52 * (1 + .12 * np.sin(pi2 * .7 * t)) * (1 + .3 * np.exp(-2 * t)), 'saw') + osc(53.1 * (1 + .1 * np.sin(pi2 * .6 * t + 1)), 'saw'), 3); f = 280 + 900 * np.exp(-((t - .8) / .5) ** 2); r = svf(g + pink(d) * .8, f, 3, 'bp') * np.minimum(t / .2, 1) * np.minimum((d - t) / 1.2, 1); return room(mix((r, 1.4, 0), (osc(sweep(d, 70, 30, 2)) * ad(d, .1, 2.6), 1.1, 0), (tim(31, 1.2), 1.2, .0), (tim(31, 1.4), 1.2, 1.1), (brassy(38, 1.6), .5, 1.1), (brassy(44, 1.6), .4, 1.1)), 1.4, .35)
S['wingdown'] = (lambda v: room(mix((drive(osc(sweep(1.1, 880, 90, 2.4) * (1 + .04 * np.sin(pi2 * 11 * T(1.1))), 'saw'), 2) * ad(1.1, .003, 3), .35, 0), (boom(1.3, 0), .8, .55)), .7, .25), 1, .8)
S['spawn'] = (lambda v: room(mix((svf(osc(np.linspace(1400, 180, int(.5 * SR)), 'saw'), np.linspace(4000, 500, int(.5 * SR)), 2.5) * ad(.5, .01, 3.4), .5, 0), (fm(.4, 240, 1.5, 6) * ad(.4, .002, 5), .5, .05)), .5, .3), 2, .6)
# ---------------------------------------------------------------- menus and radio
S['blip'] = (lambda v: mix((osc(1568, 'square', .028) * ad(.028, .001, 3), .3, 0), (bell(3136, .07), .3, 0)), 1, .4)
S['select'] = (lambda v: room(mix((chip(76, .06), .8, 0), (chip(83, .14), .9, .055), (flt(nz(.02), 'high', 4000) * ad(.02, .0005, 4), .3, 0)), .3, .16), 1, .55)
S['back'] = (lambda v: room(mix((chip(79, .06), .8, 0), (chip(72, .12), .8, .055)), .3, .16), 1, .5)
S['radioon'] = (lambda v: mix((flt(nz(.09), 'band', (900, 3600)) * ad(.09, .002, 2.5), .7, 0), (osc(1900, 'square', .03) * ad(.03, .001, 2), .3, .07), (osc(2500, 'square', .035) * ad(.035, .001, 3), .3, .105)), 1, .4)
S['radiooff'] = (lambda v: mix((osc(2100, 'square', .03) * ad(.03, .001, 2), .3, 0), (flt(nz(.14), 'band', (700, 3000)) * ad(.14, .001, 5), .7, .03)), 1, .36)


if __name__ == '__main__':
    pick = sys.argv[1:]; B = bytearray(); J = {}; tot = 0
    for n, (fn, k, pk) in S.items():
        if pick and n not in pick: continue
        J[n] = []
        for v in range(k):
            rng = np.random.default_rng(zlib.crc32(f'{n}{v}'.encode())); x = np.asarray(fn(v), float); x = flt(x, 'high', 24); x /= np.abs(x).max(); x = np.tanh(x * 1.25) / np.tanh(1.25) * pk; e = np.sqrt(np.convolve(x * x, np.ones(256) / 256, 'same')); L = np.flatnonzero(e > .0016); x = x[:min(len(x), L[-1] + 400)]; x[-300:] *= np.linspace(1, 0, 300)
            f = io.BytesIO(); sf.write(f, x.astype(np.float32), SR, format='FLAC', subtype='PCM_16'); b = f.getvalue(); J[n].append([len(B), len(b)]); B += b; tot += len(x) / SR
            if v == 0: sf.write(os.path.join(WAV, n + '.wav'), x.astype(np.float32), SR)
    if not pick: open(os.path.join(OUT, 'sfx.bin'), 'wb').write(bytes(B)); json.dump(J, open(os.path.join(OUT, 'sfx.json'), 'w'), separators=(',', ':'))
    print(len(J), 'sounds', sum(map(len, J.values())), 'clips', round(tot, 1), 's', len(B) // 1024, 'KB')
