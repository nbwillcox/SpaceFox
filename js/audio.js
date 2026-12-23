/* Sound. Effects are layered clips (assets/sfx), voices are garbled syllables (assets/sfx/voice), music is a recorded score
   (assets/music) with the original live chip tunes as a setting and as the fallback. Everything runs through one mixer:
   positioned effects -> stage echo -> compressor -> limiter. ?mute=1 never opens an audio device (used by tests). */
(function (G) {
  'use strict';
  const S = G.settings;
  const MUTED = /[?&]mute=1/.test(location.search);
  const A = { ctx: null, ready: false, sfx: {}, muted: MUTED };
  let master, sfxBus, musicBus, recBus, duckG, verb, verbG, radio, noiseBuf, voices = 0;
  const last = {};

  function gate(name, ms) {
    const now = performance.now();
    if (now - (last[name] || 0) < ms) return false;
    last[name] = now;
    return true;
  }

  A.init = function () {
    if (A.ctx || MUTED) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { A.ctx = new AC(); } catch (e) { return; }
    const ctx = A.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.18;
    master = ctx.createGain(); sfxBus = ctx.createGain(); musicBus = ctx.createGain(); duckG = ctx.createGain(); recBus = ctx.createGain();
    sfxBus.connect(master); musicBus.connect(duckG); recBus.connect(duckG); duckG.connect(master); master.connect(comp);
    /* the place answers back: canyon echo, corridor clang, hardly anything in space */
    verb = ctx.createConvolver(); verbG = ctx.createGain(); verbG.gain.value = 0.12; sfxBus.connect(verb); verb.connect(verbG); verbG.connect(master);
    /* the radio: narrow, slightly overdriven */
    radio = ctx.createBiquadFilter(); radio.type = 'bandpass'; radio.frequency.value = 1500; radio.Q.value = 0.45; const sh = ctx.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = (i - 128) / 128; cv[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); } sh.curve = cv; const rg = ctx.createGain(); rg.gain.value = 1.25; radio.connect(sh); sh.connect(rg); rg.connect(sfxBus);
    /* make-up gain, then a hard limiter so stacked explosions cannot clip */
    const makeup = ctx.createGain(); makeup.gain.value = 1.75;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.08;
    let out = ctx.destination; if (/[?&]silent=1/.test(location.search)) { out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination); }      /* ?silent=1 runs all the sound code at zero volume (tests) */
    comp.connect(makeup); makeup.connect(lim); lim.connect(out);
    A.analyser = ctx.createAnalyser(); A.analyser.fftSize = 2048; lim.connect(A.analyser);      /* a tap for level checks (tests) */
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    A.applyVolumes();
    A.ready = true;
    A.room(A.roomName || 'canyon');
    loadPacks();
    initMusic();
  };
  A.resume = function () {
    A.init();
    if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
  };
  A.applyVolumes = function () {
    if (!A.ctx) return;
    master.gain.value = S.master;
    sfxBus.gain.value = S.sfx;
    musicBus.gain.value = S.music * 0.5; recBus.gain.value = S.music * 0.95;
  };

  /* ---------- primitives ---------- */
  function tone(o) {
    if (!A.ready || voices > 48) return;
    const ctx = A.ctx, t = o.at !== undefined ? o.at : ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol === undefined ? 0.2 : o.vol, t + (o.attack || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    osc.connect(g); g.connect(o.bus || sfxBus);
    osc.start(t); osc.stop(t + o.dur + 0.03);
    voices++;
    osc.onended = () => { voices--; g.disconnect(); };
  }
  function noise(o) {
    if (!A.ready || voices > 48) return;
    const ctx = A.ctx, t = o.at !== undefined ? o.at : ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = o.type || 'lowpass';
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    if (o.q) f.Q.value = o.q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol === undefined ? 0.3 : o.vol, t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
    src.start(t, Math.random() * 1.5, o.dur + 0.05);
    voices++;
    src.onended = () => { voices--; g.disconnect(); };
  }

  const X = A.sfx;

  /* ---------- recorded clips ---------- */
  const clips = {}, tongues = {};
  function loadPacks() {
    const get = (f, how) => fetch('assets/sfx/' + f + '?v=' + (G.V || 1)).then((q) => { if (!q.ok) throw new Error(f + ' ' + q.status); return q[how](); });
    const unpack = (bin, list) => Promise.all(list.map(([o, n]) => A.ctx.decodeAudioData(bin.slice(o, o + n)).catch(() => null))).then((l) => l.filter(Boolean));
    Promise.all([get('sfx.json', 'json'), get('sfx.bin', 'arrayBuffer')]).then(([j, b]) => Object.keys(j).forEach((k) => unpack(b, j[k]).then((l) => { if (l.length) clips[k] = l; }))).catch((e) => console.warn('effects: using the built-in synth', e.message));
    Promise.all([get('voice.json', 'json'), get('voice.bin', 'arrayBuffer')]).then(([j, b]) => Object.keys(j).forEach((w) => { tongues[w] = {}; Object.keys(j[w]).forEach((v) => unpack(b, j[w][v]).then((l) => { tongues[w][v] = l; })); })).catch(() => 0);
  }
  /* where the next sound comes from: set by the game just before it plays one */
  let from = null; A.at = (e) => { from = e; };
  const lastV = {}; let live = 0;
  /* play a clip. o: v variant, g gain, r rate, jit random pitch, bus, pan. Returns a handle, or null when there is no such clip (the synth steps in) */
  function clip(name, o) {
    const L = clips[name]; if (!L) return null; if (live > 40) return {}; o = o || {};
    const ctx = A.ctx, s = ctx.createBufferSource(), g = ctx.createGain(); let v = o.v !== undefined ? Math.min(o.v, L.length - 1) : Math.floor(Math.random() * L.length); if (o.v === undefined && L.length > 1 && v === lastV[name]) v = (v + 1) % L.length; lastV[name] = v;
    s.buffer = L[v]; s.playbackRate.value = (o.r || 1) * (1 + (Math.random() - 0.5) * (o.jit === undefined ? 0.06 : o.jit)); let gain = o.g === undefined ? 1 : o.g, pan = o.pan || 0, out = g; s.connect(g);
    if (from) { const cx = G.game.cam.x, z = Math.max(0, from.z || 0); pan = Math.max(-0.85, Math.min(0.85, (from.x - cx) / (420 + z * 0.45))); gain /= 1 + z / 1900; if (z > 900) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(1500, 15000 - z * 4.2); g.connect(f); out = f; } }
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; out.connect(p); out = p; } g.gain.value = gain; out.connect(o.bus || sfxBus); s.start(); live++; s.onended = () => { live--; g.disconnect(); }; return { s, g };
  }
  A._clip = clip; A._have = () => ({ clips: Object.keys(clips).length, voices: Object.keys(tongues).length });
  A.fadeOut = function (h, t) { if (!h || !h.g) return; const n = A.ctx.currentTime; h.g.gain.setTargetAtTime(0, n, (t || 0.08) / 3); try { h.s.stop(n + (t || 0.08) * 2); } catch (e) { /* already over */ } };
  A.duck = function (depth, hold) { if (!A.ready) return; const g = duckG.gain, t = A.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - depth, t, 0.04); g.setTargetAtTime(1, t + hold, 0.35); };
  /* echo of the place, built from decaying noise */
  const ROOMS = { canyon: [2.2, 0.17, 2400, 0.09], water: [1.8, 0.13, 3000, 0.06], foundry: [1.6, 0.2, 2000, 0.03], space: [0.7, 0.07, 1600, 0.01], arena: [0.9, 0.08, 1800, 0.01], tunnel: [1.5, 0.34, 4200, 0.018], final: [1.7, 0.34, 3400, 0.02], warp: [1.3, 0.2, 5200, 0.012] };
  A.room = function (name) { A.roomName = name; if (!A.ready || !verb) return; const [len, wet, cut, pre] = ROOMS[name] || ROOMS.canyon, sr = A.ctx.sampleRate, n = Math.floor(len * sr), b = A.ctx.createBuffer(2, n, sr), k = Math.exp(-6.2832 * cut / sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0, e = 0; for (let i = Math.floor(pre * sr * (1 + c * 0.3)); i < n; i++) { lp = lp * k + (Math.random() * 2 - 1) * (1 - k); d[i] = lp * Math.pow(1 - i / n, 2) * Math.exp(-4.5 * i / n); e += d[i] * d[i]; } if (name === 'canyon' || name === 'foundry') for (const t of [0.31, 0.47, 0.74]) { const i = Math.floor((t + c * 0.018) * sr); for (let q = 0; q < 900 && i + q < n; q++) d[i + q] += (Math.random() - 0.5) * 0.5 * Math.exp(-q / 240) * (1 - t); } const m = 1 / Math.sqrt(e || 1); for (let i = 0; i < n; i++) d[i] *= m; } verb.normalize = false; verb.buffer = b; verbG.gain.value = wet; };

  /* ---------- radio garble: one syllable of a character's own nonsense tongue. y: { v vowel, p sentence pitch, last, loud } ---------- */
  const CAST = { moss: [1, 0.62, 0.11], vale: [1.02, 0.6, 0.05], juno: [1, 0.55, 0.1], bram: [1, 0.72, 0.06] }, MOOD = { worry: 1.07, nervous: 1.1, gasp: 1.16, shock: 1.16, surprise: 1.12, shout: 1.1, fierce: 1.05, cheer: 1.1, laugh: 1.12, excited: 1.1, happy: 1.05, grump: 0.92, angry: 0.94, annoyed: 0.94, smug: 0.96, cool: 0.97, calm: 0.98 };
  let vEnd = 0; A.voice = function (who, y, mood) {
    if (!A.ready) return; const T = tongues[who], t = A.ctx.currentTime; if (t < vEnd) return; const key = y.v === 'y' ? 'i' : y.v, L = T && T[key]; if (!L || !L.length) { X.babble(who, y.v); return; }
    const c = CAST[who], i = (y.c ? y.c.charCodeAt(0) : 0) % L.length, s = A.ctx.createBufferSource(), g = A.ctx.createGain(); s.buffer = L[i]; const r = c[0] * y.p * (MOOD[mood] || 1) * (1 + (Math.random() - 0.5) * c[2]); s.playbackRate.value = r; if (y.last) s.playbackRate.linearRampToValueAtTime(r * (y.p > 1.1 ? 1.12 : 0.88), t + 0.16);
    g.gain.value = c[1] * y.loud * (0.85 + Math.random() * 0.25); s.connect(g); g.connect(radio); s.start(); vEnd = t + Math.min(0.1, s.buffer.duration / r * 0.62); A.duck(0.3, 0.25);
  };
  A.squelch = function (on) { if (A.ready) clip(on ? 'radioon' : 'radiooff', { g: 0.5, jit: 0 }); };
  let chg = null; A.chargeStop = function () { if (chg) { A.fadeOut(chg, 0.09); chg = null; } };
  X.laser = (tier) => { if (gate('laser', 45)) { if (clip('laser' + Math.min(3, tier || 1), { g: 0.42 })) return; tone({ type: 'sawtooth', f0: 1500 + (tier || 0) * 150, f1: 300, dur: 0.1, vol: 0.06 }); tone({ type: 'square', f0: 900, f1: 200, dur: 0.07, vol: 0.035 }); } };
  X.charge = () => { A.chargeStop(); if ((chg = clip('charge', { g: 0.4, jit: 0 }))) return; tone({ type: 'sine', f0: 220, f1: 880, dur: 1.2, vol: 0.07 }); tone({ type: 'triangle', f0: 440, f1: 1760, dur: 1.2, vol: 0.04 }); };
  X.lock = (n) => { if (clip('lock', { v: (n || 1) - 1, g: 0.6, jit: 0 })) return; tone({ type: 'square', f0: 900 + (n || 0) * 140, dur: 0.07, vol: 0.08 }); tone({ type: 'triangle', f0: 1800 + (n || 0) * 200, dur: 0.05, vol: 0.05, delay: 0.04 }); };
  X.missile = () => { if (clip('missile', { g: 0.75 })) return; noise({ type: 'bandpass', f0: 2200, f1: 500, dur: 0.4, vol: 0.2, q: 1.2 }); tone({ type: 'sawtooth', f0: 700, f1: 200, dur: 0.3, vol: 0.1 }); };
  X.deflect = () => { if (clip('deflect', { g: 0.65 })) return; tone({ type: 'square', f0: 1800, f1: 900, dur: 0.12, vol: 0.09 }); tone({ type: 'triangle', f0: 2600, f1: 1200, dur: 0.1, vol: 0.07 }); };
  X.bomb = () => { if ((A.duck(0.7, 1.1), clip('bomb', { g: 1.05, jit: 0 }))) return; noise({ f0: 1400, f1: 40, dur: 1.4, vol: 0.55 }); tone({ type: 'sine', f0: 200, f1: 24, dur: 1.2, vol: 0.5 }); tone({ type: 'sawtooth', f0: 1600, f1: 80, dur: 0.7, vol: 0.12 }); };
  X.weaponUp = () => { if (clip('weaponup', { g: 0.7, jit: 0 })) return; tone({ type: 'triangle', f0: 260, f1: 1300, dur: 0.3, vol: 0.16 }); [659, 880, 1175, 1568].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.1, vol: 0.08, delay: 0.12 + i * 0.05 })); };
  X.bonus = (n) => { if (gate('bonus', 60) && !clip('bonus', { v: Math.min((n || 2) - 2, 5), g: 0.55, jit: 0 })) tone({ type: 'square', f0: 700 + (n || 0) * 80, dur: 0.08, vol: 0.08 }); };
  X.armor = () => { if (gate('armor', 60)) { if (clip('armor', { g: 0.55, jit: 0.1 })) return; tone({ type: 'square', f0: 1500, f1: 1200, dur: 0.04, vol: 0.05 }); tone({ type: 'triangle', f0: 260, f1: 200, dur: 0.05, vol: 0.07 }); } };
  /* babble voices: one short blip per typed letter, pitch wobbling with the letter */
  X.babble = (who, ch) => {
    if (!gate('babble', 38)) return;
    const n = ch.toLowerCase().charCodeAt(0) % 9;
    if (who === 'moss') { const f = 150 + n * 22; tone({ type: 'sawtooth', f0: f * 1.25, f1: f * 0.8, dur: 0.07, vol: 0.065 }); tone({ type: 'square', f0: f * 2.1, f1: f * 1.4, dur: 0.04, vol: 0.025 }); }
    else if (who === 'vale') { const f = 330 + n * 28; tone({ type: 'triangle', f0: f, f1: f * 1.06, dur: 0.07, vol: 0.085 }); }
    else { const f = 260 + n * 30; tone({ type: 'square', f0: f, f1: f * 0.9, dur: 0.06, vol: 0.04 }); }
  };
  X.rescue = () => { if (clip('rescue', { g: 0.7, jit: 0 })) return; [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.14, vol: 0.12, delay: i * 0.07 })); tone({ type: 'square', f0: 262, dur: 0.5, vol: 0.06, delay: 0.1 }); };
  X.wingLost = () => { if (clip('wingdown', { g: 0.8 })) return; tone({ type: 'sawtooth', f0: 660, f1: 90, dur: 0.9, vol: 0.14 }); noise({ f0: 2600, f1: 120, dur: 0.6, vol: 0.3 }); };
  X.bossIn = () => { if ((A.duck(0.5, 1.6), clip('bossin', { g: 0.95, jit: 0 }))) return; noise({ f0: 900, f1: 60, dur: 1.4, vol: 0.4 }); tone({ type: 'sawtooth', f0: 110, f1: 55, dur: 1.4, vol: 0.2 }); for (let i = 0; i < 4; i++) tone({ type: 'square', f0: i % 2 ? 330 : 440, dur: 0.18, vol: 0.09, delay: 0.5 + i * 0.22 }); };
  X.ring = (n) => { if (clip('ring', { v: Math.min((n || 1) - 1, 7), g: 0.6, jit: 0 })) return; tone({ type: 'triangle', f0: 880 * Math.pow(2, Math.min(n || 0, 7) / 12), dur: 0.14, vol: 0.1 }); tone({ type: 'square', f0: 1760 * Math.pow(2, Math.min(n || 0, 7) / 12), dur: 0.1, vol: 0.05, delay: 0.05 }); };
  X.hit = () => { if (gate('hit', 45) && !clip('hit', { g: 0.5, jit: 0.12 })) tone({ type: 'square', f0: 380, f1: 200, dur: 0.04, vol: 0.06 }); };
  X.boom = (size, kind) => {
    size = size || 1;
    if (size > 1.5) A.duck(0.35, 0.35);
    if (kind === 'rock' ? clip('rockboom', { g: 0.8 }) : kind === 'crystal' ? (clip('boom1', { g: 0.5 }), clip('shatter', { g: 0.75 })) : clip(size > 1.5 ? 'boom2' : 'boom1', { g: size > 1.5 ? 0.95 : 0.8, jit: 0.14 })) return;
    noise({ f0: 3200, f1: 180, dur: 0.18 + size * 0.14, vol: 0.2 + size * 0.07 });
    tone({ type: 'square', f0: 360 - size * 50, f1: 45, dur: 0.2 + size * 0.12, vol: 0.12 });
    if (size > 1.5) tone({ type: 'sine', f0: 120, f1: 28, dur: 0.8, vol: 0.35 });
  };
  X.bossBoom = () => { A.duck(0.9, 2.6); if (!clip('bossboom', { g: 1.1, jit: 0 })) X.bomb(); };
  X.spawn = () => { if (!clip('spawn', { g: 0.6 })) tone({ type: 'sawtooth', f0: 900, f1: 180, dur: 0.4, vol: 0.1 }); };
  X.enemyShot = (big) => { if (gate('eshot', 70) && !clip(big ? 'eshot2' : 'eshot1', { g: big ? 0.55 : 0.5, jit: 0.12 })) tone({ type: 'sawtooth', f0: 620, f1: 260, dur: 0.12, vol: 0.05 }); };
  X.damage = () => { if ((A.duck(0.4, 0.3), clip('damage', { g: 0.85 }))) return;
    noise({ f0: 2400, f1: 120, dur: 0.35, vol: 0.4 });
    tone({ type: 'sawtooth', f0: 220, f1: 60, dur: 0.35, vol: 0.18 });
  };
  X.crash = () => { if ((A.duck(0.5, 0.5), clip('crash', { g: 0.95 }))) return;
    noise({ f0: 1600, f1: 60, dur: 0.7, vol: 0.5 });
    tone({ type: 'sine', f0: 140, f1: 30, dur: 0.6, vol: 0.4 });
  };
  X.roll = () => { if (clip('roll', { g: 0.6 })) return; noise({ type: 'bandpass', f0: 600, f1: 3000, dur: 0.45, vol: 0.14, q: 0.8 }); tone({ type: 'triangle', f0: 300, f1: 900, dur: 0.4, vol: 0.06 }); };
  X.boost = () => { if (clip('boost', { g: 0.75 })) return; noise({ type: 'lowpass', f0: 400, f1: 2500, dur: 0.5, vol: 0.22 }); tone({ type: 'sawtooth', f0: 120, f1: 520, dur: 0.45, vol: 0.1 }); };
  X.brake = () => { if (clip('brake', { g: 0.55 })) return; noise({ type: 'lowpass', f0: 2000, f1: 200, dur: 0.4, vol: 0.14 }); };
  let starN = 0; X.star = () => { if (gate('star', 30)) { if (clip('star', { v: starN++ % 3, g: 0.5, jit: 0 })) return; tone({ type: 'square', f0: 988, dur: 0.06, vol: 0.07 }); tone({ type: 'square', f0: 1319, dur: 0.12, vol: 0.07, delay: 0.06 }); } };
  X.pickup = () => { if (clip('pickup', { g: 0.6, jit: 0 })) return; [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.09, vol: 0.09, delay: i * 0.05 })); };
  X.shield = () => { if (clip('shield', { g: 0.65, jit: 0 })) return; tone({ type: 'sine', f0: 380, f1: 1000, dur: 0.3, vol: 0.2 }); tone({ type: 'triangle', f0: 760, f1: 1500, dur: 0.3, vol: 0.1 }); };
  X.warning = () => { if (!gate('warn', 650)) return; A.duck(0.35, 0.9); if (clip('warning', { g: 0.6, jit: 0 })) return; for (let i = 0; i < 3; i++) tone({ type: 'sawtooth', f0: i % 2 ? 420 : 640, dur: 0.2, vol: 0.1, delay: i * 0.22 }); };
  X.lowShield = () => { if (gate('low', 900) && !clip('low', { g: 0.4, jit: 0 })) tone({ type: 'square', f0: 880, dur: 0.1, vol: 0.07 }); };
  X.death = () => { if ((A.duck(0.8, 1.6), clip('death', { g: 1, jit: 0 }))) return;
    noise({ f0: 4200, f1: 60, dur: 1.4, vol: 0.5 });
    tone({ type: 'sawtooth', f0: 600, f1: 36, dur: 1.2, vol: 0.2 });
  };
  X.respawn = () => { if (clip('respawn', { g: 0.65, jit: 0 })) return; [262, 392, 523, 784].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.14, vol: 0.1, delay: i * 0.08 })); };
  X.stageClear = () => { if ((A.duck(0.85, 3.2), clip('clear', { g: 0.8, jit: 0 }))) return;
    [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.14, vol: 0.1, delay: i * 0.11 }));
    tone({ type: 'triangle', f0: 262, dur: 1.2, vol: 0.14 });
  };
  X.gameOver = () => { if (clip('over', { g: 0.8, jit: 0 })) return; [440, 392, 349, 330, 294, 262, 220].forEach((f, i) => tone({ type: 'sawtooth', f0: f, f1: f * 0.97, dur: 0.22, vol: 0.12, delay: i * 0.18 })); };
  X.extraLife = () => { if (clip('life', { g: 0.7, jit: 0 })) return; [659, 784, 988, 1319, 988, 1319, 1568].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.12, vol: 0.1, delay: i * 0.09 })); };
  X.blip = () => { if (clip('blip', { g: 0.5, jit: 0 })) return; tone({ type: 'square', f0: 700, f1: 800, dur: 0.04, vol: 0.07 }); }
  X.select = () => { if (clip('select', { g: 0.6, jit: 0 })) return; tone({ type: 'square', f0: 500, dur: 0.06, vol: 0.08 }); tone({ type: 'square', f0: 900, dur: 0.1, vol: 0.08, delay: 0.06 }); };
  X.start = () => { if (clip('start', { g: 0.75, jit: 0 })) return; [262, 330, 392, 523, 659, 784, 1047].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.1, vol: 0.09, delay: i * 0.06 })); };
  X.ready = () => { if (clip('ready', { g: 0.55, jit: 0 })) return; [392, 523, 659].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.14, vol: 0.1, delay: i * 0.1 })); };

  /* engine: a turbine under the seat. Two detuned saws for the body, filtered noise for the air, a whine that climbs with boost */
  let eng = null;
  A.engine = function (speed, on) {
    if (!A.ready) return; const ctx = A.ctx, k = Math.max(0, speed - 1) / 0.75, lo = Math.min(speed, 1);
    if (!eng) {
      const o = (t, f, d) => { const q = ctx.createOscillator(), g = ctx.createGain(); q.type = t; q.frequency.value = f; g.gain.value = d; q.connect(g); q.start(); return [q, g]; }; eng = { g: ctx.createGain(), f: ctx.createBiquadFilter(), n: ctx.createBufferSource(), nf: ctx.createBiquadFilter(), ng: ctx.createGain() }; eng.a = o('sawtooth', 55, 0.5); eng.b = o('sawtooth', 55.6, 0.5); eng.c = o('sine', 27.5, 0.9); eng.w = o('triangle', 440, 0.02); const l = o('sine', 6.3, 5); l[1].connect(eng.f.frequency);
      eng.f.type = 'lowpass'; eng.f.Q.value = 1.2; eng.nf.type = 'bandpass'; eng.nf.Q.value = 0.6; eng.n.buffer = noiseBuf; eng.n.loop = true; eng.n.start(); eng.n.connect(eng.nf); eng.nf.connect(eng.ng); eng.g.gain.value = 0; for (const q of [eng.a, eng.b, eng.c]) q[1].connect(eng.f); eng.f.connect(eng.g); eng.w[1].connect(eng.g); eng.ng.connect(eng.g); eng.g.connect(sfxBus);
    }
    const t = ctx.currentTime, f = 42 + lo * 16 + k * 34, T = 0.12; eng.a[0].frequency.setTargetAtTime(f, t, T); eng.b[0].frequency.setTargetAtTime(f * 1.011, t, T); eng.c[0].frequency.setTargetAtTime(f * 0.5, t, T); eng.w[0].frequency.setTargetAtTime(330 + lo * 160 + k * 620, t, T * 2); eng.w[1].gain.setTargetAtTime(0.012 + k * 0.04, t, T); eng.f.frequency.setTargetAtTime(170 + lo * 170 + k * 900, t, T); eng.nf.frequency.setTargetAtTime(420 + lo * 300 + k * 1700, t, T); eng.ng.gain.setTargetAtTime(0.16 + k * 0.7, t, T); eng.g.gain.setTargetAtTime(on ? 0.085 + k * 0.07 : 0, t, 0.15);
  };

  /* ---------- music: eight styles, one per kind of stage ---------- */
  const R = -1;
  const STYLES = {
    canyon: { tempo: 132, root: 4, prog: [0, 0, -4, -2], bass: [0, R, 0, 0, R, 12, R, 0, 0, R, 0, 7, R, 5, R, 3], arp: [0, 7, 12, 7, 15, 12, 7, 12, 0, 7, 12, 7, 14, 12, 7, 10], lead: [12, R, R, 15, R, 14, 12, R, 10, R, R, 12, R, 15, R, 19], bw: 'sawtooth', aw: 'square', lw: 'triangle', arpEvery: 1, snare: [4, 12], hat: 2, kick: 4 },
    water: { tempo: 112, root: 5, prog: [0, -5, -3, -7], bass: [0, R, R, R, R, R, 0, R, 7, R, R, R, 5, R, R, R], arp: [0, 4, 7, 11, 12, 11, 7, 4, 0, 4, 7, 11, 14, 11, 7, 4], lead: [19, R, R, R, 16, R, R, R, 14, R, R, 16, 12, R, R, R], bw: 'sine', aw: 'triangle', lw: 'triangle', arpEvery: 1, snare: [12], hat: 4, kick: 8, soft: true },
    foundry: { tempo: 120, root: 2, prog: [0, 0, 3, 1], bass: [0, 0, R, 0, 0, R, 0, 0, 0, 0, R, 0, 3, R, 1, R], arp: [0, R, 7, R, 0, R, 10, R, 0, R, 7, R, 12, R, 10, R], lead: [12, R, R, R, R, R, 10, R, R, R, R, R, 7, R, R, R], bw: 'sawtooth', aw: 'square', lw: 'sawtooth', arpEvery: 2, snare: [4, 12], hat: 2, kick: 4, heavy: true },
    space: { tempo: 124, root: 3, prog: [0, -2, -5, -7], bass: [0, R, R, 0, R, R, 0, R, R, 0, R, R, 0, R, 7, R], arp: [0, 7, 12, 19, 12, 7, 0, 7, 5, 12, 17, 24, 17, 12, 5, 12], lead: [24, R, R, 22, R, R, 19, R, R, 17, R, R, 19, R, R, R], bw: 'square', aw: 'triangle', lw: 'triangle', arpEvery: 1, snare: [12], hat: 2, kick: 4, soft: true },
    tunnel: { tempo: 108, root: 3, prog: [0, 3, -2, 1], bass: [0, R, 0, R, R, R, 0, R, 0, R, 0, R, R, R, 3, R], arp: [0, R, R, R, 7, R, R, R, 3, R, R, R, 10, R, R, R], lead: [R, R, 24, R, R, R, R, 22, R, R, R, R, 19, R, R, R], bw: 'square', aw: 'square', lw: 'triangle', arpEvery: 1, snare: [12], hat: 4, kick: 8 },
    warp: { tempo: 146, root: 4, prog: [0, 3, -2, 5], bass: [0, 0, 0, 0, 7, 7, 7, 7, 5, 5, 5, 5, 3, 3, 3, 3], arp: [0, 12, 7, 12, 0, 12, 7, 12, 3, 15, 10, 15, 3, 15, 10, 15], lead: [19, R, 22, R, 24, R, 22, R, 19, R, 17, R, 19, R, R, R], bw: 'sawtooth', aw: 'sawtooth', lw: 'square', arpEvery: 1, snare: [4, 12], hat: 2, kick: 4, offHat: true },
    arena: { tempo: 140, root: 3, prog: [0, -3, -5, -1], bass: [0, R, 0, 0, R, 0, 12, R, 0, R, 0, 0, R, 7, R, 10], arp: [0, 3, 7, 10, 12, 10, 7, 3, 0, 3, 7, 10, 15, 12, 10, 7], lead: [15, R, 14, R, 12, R, 10, R, 12, R, 14, R, 15, R, 19, R], bw: 'sawtooth', aw: 'square', lw: 'sawtooth', arpEvery: 1, snare: [4, 12], hat: 1, kick: 4 },
    final: { tempo: 152, root: 3, prog: [0, -4, -2, -7], bass: [0, R, 12, R, 0, R, 12, R, -4, R, 8, R, -2, R, 10, R], arp: [0, 7, 12, 16, 19, 16, 12, 7, 0, 7, 12, 15, 19, 15, 12, 7], lead: [19, R, R, 19, 22, R, 24, R, 22, R, 19, R, 17, R, 19, R], bw: 'sawtooth', aw: 'triangle', lw: 'sawtooth', arpEvery: 1, snare: [4, 12], hat: 2, kick: 4, epic: true },
  };
  const M = { on: false, step: 0, next: 0, tempo: 132, mode: 'play', timer: 0, key: 0, style: STYLES.canyon };
  const L = {};
  function initMusic() { ['bass', 'arp', 'drums', 'lead'].forEach((k) => { L[k] = A.ctx.createGain(); L[k].gain.value = 1; L[k].connect(musicBus); }); }
  const freq = (root, semis) => root * Math.pow(2, semis / 12);
  function schedStep(t, s) {
    const S = M.style, bar = (s >> 4) & 3, st = s & 15, root = freq(55, S.prog[bar] + S.root + M.key), sx = 60 / M.tempo / 4;
    const title = M.mode === 'title', boss = M.mode === 'boss';
    const bv = S.soft ? 0.14 : S.heavy ? 0.17 : 0.14;
    if (S.bass[st] >= 0) {
      tone({ type: S.bw, f0: freq(root, S.bass[st]), dur: sx * (S.soft ? 3 : 1.7), vol: bv, bus: L.bass, at: t });
      if (S.heavy || S.epic) tone({ type: 'sine', f0: freq(root, S.bass[st]) * 0.5, dur: sx * 1.8, vol: 0.12, bus: L.bass, at: t });
    }
    if (st % S.arpEvery === 0 && S.arp[st] >= 0 && (!title || st % 2 === 0)) tone({ type: S.aw, f0: freq(root * 4, S.arp[st]), dur: sx * 0.85, vol: S.soft ? 0.058 : title ? 0.04 : 0.05, bus: L.arp, at: t });
    if (!title && S.lead[st] >= 0 && ((bar & 1) || boss || S.epic)) {
      const f = freq(root * 4, S.lead[st]);
      tone({ type: S.lw, f0: f, dur: sx * 2, vol: S.epic ? 0.085 : 0.075, bus: L.lead, attack: 0.01, at: t });
      if (S.epic || boss) tone({ type: S.lw, f0: f * 2.003, dur: sx * 2, vol: 0.03, bus: L.lead, attack: 0.01, at: t });
    }
    if (st % S.kick === 0) tone({ type: 'sine', f0: 170, f1: 40, dur: 0.14, vol: S.soft ? 0.38 : 0.5, bus: L.drums, at: t });
    if (!title && S.snare.indexOf(st) >= 0) { noise({ type: 'highpass', f0: 1800, dur: 0.12, vol: S.soft ? 0.1 : S.heavy ? 0.24 : 0.17, bus: L.drums, at: t }); if (S.heavy) tone({ type: 'triangle', f0: 190, f1: 90, dur: 0.1, vol: 0.14, bus: L.drums, at: t }); }
    const hatOn = S.offHat ? (st % 4 === 2) : (st % S.hat === 0);
    if (hatOn) noise({ type: 'highpass', f0: 7500, dur: S.offHat ? 0.09 : st % 4 === 2 ? 0.08 : 0.03, vol: S.soft ? 0.04 : S.hat === 1 ? 0.04 : 0.06, bus: L.drums, at: t });
    if (S.epic && st === 0 && bar === 0) noise({ type: 'bandpass', f0: 6000, f1: 1500, dur: 0.6, vol: 0.14, bus: L.drums, at: t, q: 0.6 });
    if (boss && st % 2 === 1 && S.hat !== 1) noise({ type: 'highpass', f0: 8500, dur: 0.025, vol: 0.04, bus: L.drums, at: t });
  }
  function scheduler() {
    if (!M.on || !A.ready) return;
    const ctx = A.ctx;
    if (ctx.state !== 'running') return;
    if (M.next < ctx.currentTime - 0.25) M.next = ctx.currentTime + 0.05;
    while (M.next < ctx.currentTime + 0.14) {
      schedStep(M.next, M.step);
      M.next += 60 / M.tempo / 4;
      M.step = (M.step + 1) & 63;
    }
  }
  /* ---------- the recorded score: two players take turns and cross-fade when a tune comes round ---------- */
  let SCORE = null, rec = null, want = null; const scoreReady = MUTED ? Promise.resolve() : fetch('assets/music.json').then((q) => (q.ok ? q.json() : {})).then((j) => { SCORE = j; }).catch(() => { SCORE = {}; });
  function Player(name, info) {
    const P = this, ctx = A.ctx, bus = ctx.createGain(), XF = 1.1; P.name = name; bus.gain.value = 0; bus.connect(recBus); let k = 0, dead = false;
    const el = () => { const e = new window.Audio(); e.src = 'assets/music/' + name + '.m4a'; e.preload = 'auto'; const q = ctx.createMediaElementSource(e), g = ctx.createGain(); g.gain.value = 0; q.connect(g); g.connect(bus); return { e, g }; }, a = [el(), el()];
    const go = (i, at, fade) => { const q = a[i], t = ctx.currentTime; try { q.e.currentTime = at; } catch (x) { /* not loaded yet: starts at 0 */ } q.g.gain.cancelScheduledValues(t); q.g.gain.setValueAtTime(0, t); q.g.gain.linearRampToValueAtTime(1, t + fade); const p = q.e.play(); if (p) p.catch(() => {}); };
    const t0 = ctx.currentTime; bus.gain.setValueAtTime(0, t0); bus.gain.linearRampToValueAtTime(1, t0 + 0.5); go(0, 0, 0.02);
    const iv = setInterval(() => { if (dead) return; if (document.hidden || ctx.state !== 'running') { a.forEach((q) => q.e.pause()); return; } const q = a[k], e = q.e; if (e.paused && !e.ended) { const p = e.play(); if (p) p.catch(() => {}); }
      if (e.currentTime >= info.b - XF || e.ended) { const over = Math.max(0, e.currentTime - (info.b - XF)), t = ctx.currentTime; q.g.gain.cancelScheduledValues(t); q.g.gain.setValueAtTime(1, t); q.g.gain.linearRampToValueAtTime(0, t + XF); setTimeout(() => e.pause(), XF * 1000 + 120); k ^= 1; go(k, Math.max(0, info.a - XF + over), XF); } }, 90);
    P.stop = (f) => { if (dead) return; dead = true; clearInterval(iv); f = f || 0.9; const t = ctx.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(0, t + f); setTimeout(() => { a.forEach((q) => { q.e.pause(); q.e.removeAttribute('src'); q.e.load(); }); bus.disconnect(); }, f * 1000 + 150); };
  }
  A.rescore = function () { const w = want; if (rec) { rec.stop(0.2); rec = null; } M.on = false; want = null; if (w) A.music(w[0], w[1], w[2]); };
  A.nowPlaying = () => (rec ? rec.name : M.on ? 'chip' : null);
  A.music = function (mode, key, style) {
    if (!A.ready) return; want = mode === 'off' ? null : [mode, key, style]; if (style && mode !== 'title') A.room(style); if (mode === 'title' || mode === 'hangar') A.room('space');
    if (mode !== 'off' && S.score !== 'chip') {
      if (SCORE === null) { scoreReady.then(() => { if (want) A.music(want[0], want[1], want[2]); }); return; }
      const n = mode === 'boss' ? (style === 'final' && SCORE.finalboss ? 'finalboss' : 'boss') : mode === 'play' ? style : mode; if (SCORE[n]) { M.on = false; if (rec && rec.name === n) return; if (rec) rec.stop(mode === 'boss' ? 0.5 : 0.9); rec = new Player(n, SCORE[n]); return; }
    }
    if (rec) { rec.stop(0.5); rec = null; } chipMusic(mode === 'hangar' ? 'title' : mode, key, style);
  };
  /** mode: 'off' | 'title' | 'play' | 'boss'; key transposes; style names a STYLES entry (canyon, water, foundry, space, tunnel, warp, arena, final) */
  function chipMusic(mode, key, style) {
    if (!A.ready) return;
    if (mode === 'off') { M.on = false; return; }
    M.mode = mode; M.key = key || 0;
    M.style = STYLES[style] || (mode === 'title' ? STYLES.canyon : M.style);
    M.tempo = mode === 'title' ? 108 : M.style.tempo + (mode === 'boss' ? 14 : 0);
    if (!M.on) {
      M.on = true; M.step = 0; M.next = A.ctx.currentTime + 0.08;
      if (!M.timer) M.timer = setInterval(scheduler, 30);
    }
  }
  A.STYLES = STYLES;

  G.audio = A;
})((window.SGS = window.SGS || {}));
