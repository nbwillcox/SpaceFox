/* Comms: portrait + typed text + babble voice, like a radio call in the corner of the screen. Speakers use the cut portrait sheets (frog = Moss, fox = Vale). */
(function (G) {
  'use strict';
  const U = G.U, S = G.settings, SP = G.sprites;
  const CM = { queue: [], cur: null, gap: 0, slide: 0, said: {} };

  /* expression name -> frame index on the 6x2 portrait sheets */
  const FROG = { calm: 0, happy: 1, shock: 2, grump: 3, cheer: 4, angry: 5, gasp: 6, nervous: 7, laugh: 8, worry: 9, grin: 10, smirk: 11 };
  const FOX = { cool: 0, smug: 1, excited: 2, shout: 3, surprise: 4, fierce: 5, smirk: 6, warm: 7, laugh: 8, annoyed: 9, worry: 10, happy: 11 };
  const WHO = {
    moss: { name: 'MOSS', atlas: 'frog', map: FROG, color: '#7dff9a', def: 'calm' },
    vale: { name: 'CAPT. VALE', atlas: 'fox', map: FOX, color: '#ff9a3d', def: 'cool' },
  };
  /* Juno (raccoon) and Bram (badger) have no painted sheets: their portraits are drawn in code */
  function face(ctx, expr, talk, mouthY) {
    const open = talk || expr === 'shout', worry = expr === 'worry', happy = expr === 'cheer' || expr === 'happy', smug = expr === 'smug';
    ctx.lineCap = 'round';
    if (open) { ctx.fillStyle = '#2a0c14'; ctx.beginPath(); ctx.ellipse(0, mouthY, 7, expr === 'shout' ? 7 : 4, 0, 0, 6.3); ctx.fill(); ctx.fillStyle = '#ff7a8a'; ctx.beginPath(); ctx.ellipse(0, mouthY + 2.5, 4.5, 2, 0, 0, 6.3); ctx.fill(); }
    else if (happy) { ctx.strokeStyle = '#2a0c14'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, mouthY - 4, 8, 0.2, Math.PI - 0.2); ctx.stroke(); }
    else if (worry) { ctx.strokeStyle = '#2a0c14'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-6, mouthY + 2); ctx.quadraticCurveTo(-2, mouthY - 2, 0, mouthY + 1); ctx.quadraticCurveTo(2, mouthY + 4, 6, mouthY); ctx.stroke(); }
    else { ctx.strokeStyle = '#2a0c14'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-6, mouthY); ctx.quadraticCurveTo(0, mouthY + (smug ? 1 : 3), 6, mouthY - (smug ? 3 : 0)); ctx.stroke(); }
  }
  function eyes(ctx, ex, ey, expr, rim, pupil) {
    const happy = expr === 'cheer' || expr === 'happy', worry = expr === 'worry', shout = expr === 'shout', smug = expr === 'smug';
    for (const sx of [-1, 1]) {
      const x = sx * ex;
      if (happy) { ctx.strokeStyle = '#10142a'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(x, ey + 1, 5, Math.PI + 0.3, -0.3); ctx.stroke(); continue; }
      ctx.fillStyle = rim; ctx.beginPath(); ctx.ellipse(x, ey, 6.5, smug ? 4 : 6.5, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = pupil; ctx.beginPath(); ctx.arc(x + (smug ? sx * 1 : 0), ey + (worry ? 1 : 0), 2.8, 0, 6.3); ctx.fill();
      ctx.strokeStyle = '#10142a'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      if (shout) { ctx.moveTo(x - sx * 8, ey - 11); ctx.lineTo(x + sx * 5, ey - 6); }
      else if (worry) { ctx.moveTo(x + sx * 8, ey - 11); ctx.lineTo(x - sx * 5, ey - 6); }
      else { ctx.moveTo(x - 7, ey - 9); ctx.lineTo(x + 7, ey - 9 - (smug ? sx * 2 : 0)); }
      ctx.stroke();
    }
  }
  function raccoon(ctx, cx, cy, sz, expr, talk) {
    ctx.save(); ctx.translate(cx, cy + 4); ctx.scale(sz / 84, sz / 84);
    ctx.fillStyle = '#17604f'; ctx.beginPath(); ctx.moveTo(-40, 42); ctx.quadraticCurveTo(0, 20, 40, 42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8ae6c2'; ctx.beginPath(); ctx.moveTo(-14, 30); ctx.lineTo(0, 40); ctx.lineTo(14, 30); ctx.lineTo(8, 24); ctx.lineTo(-8, 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6c7280'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 25, -24, 11, 0, 6.3); ctx.fill(); }
    ctx.fillStyle = '#1b1e2a'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 25, -24, 5.5, 0, 6.3); ctx.fill(); }
    const hg = ctx.createRadialGradient(-8, -10, 4, 0, 4, 38); hg.addColorStop(0, '#b4bac6'); hg.addColorStop(1, '#6c7280');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(0, 2, 32, 28, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#1b1e2a'; ctx.beginPath(); ctx.moveTo(-31, -3); ctx.quadraticCurveTo(0, -17, 31, -3); ctx.lineTo(28, 12); ctx.quadraticCurveTo(0, 4, -28, 12); ctx.closePath(); ctx.fill();
    eyes(ctx, 13, 0, expr, '#ffffff', '#10142a');
    ctx.fillStyle = '#e8ecf4'; ctx.beginPath(); ctx.ellipse(0, 16, 15, 11, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#10142a'; ctx.beginPath(); ctx.ellipse(0, 9, 4.5, 3, 0, 0, 6.3); ctx.fill();
    face(ctx, expr, talk, 19);
    ctx.restore();
  }
  function badger(ctx, cx, cy, sz, expr, talk) {
    ctx.save(); ctx.translate(cx, cy + 4); ctx.scale(sz / 84, sz / 84);
    ctx.fillStyle = '#2d4f9a'; ctx.beginPath(); ctx.moveTo(-42, 42); ctx.quadraticCurveTo(0, 18, 42, 42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7da8ff'; ctx.fillRect(-9, 26, 18, 14);
    ctx.fillStyle = '#3a3e4a'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 26, -22, 10, 0, 6.3); ctx.fill(); }
    ctx.fillStyle = '#e8ecf4'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 26, -26, 4.5, 0, 6.3); ctx.fill(); }
    const hg = ctx.createRadialGradient(-8, -10, 4, 0, 4, 40); hg.addColorStop(0, '#5a5f6c'); hg.addColorStop(1, '#2e323d');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(0, 2, 33, 28, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#f1f4fa';                                    /* the white blaze and cheek stripes */
    ctx.beginPath(); ctx.moveTo(-5, -28); ctx.lineTo(5, -28); ctx.lineTo(7, 12); ctx.lineTo(-7, 12); ctx.closePath(); ctx.fill();
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 10, -24); ctx.quadraticCurveTo(sx * 30, -14, sx * 26, 14); ctx.lineTo(sx * 17, 16); ctx.quadraticCurveTo(sx * 20, -6, sx * 10, -16); ctx.closePath(); ctx.fill(); }
    eyes(ctx, 14, -2, expr, '#f6f8ff', '#10142a');
    ctx.fillStyle = '#10142a'; ctx.beginPath(); ctx.ellipse(0, 12, 6, 4, 0, 0, 6.3); ctx.fill();
    face(ctx, expr, talk, 21);
    ctx.restore();
  }
  WHO.juno = { name: 'JUNO', color: '#8ae6c2', draw: raccoon };
  WHO.bram = { name: 'BRAM', color: '#7da8ff', draw: badger };
  CM.WHO = WHO;
  const CPS = 40;
  /* where each syllable of a line starts, which vowel it carries and how the sentence bends there: questions rise, shouts jump, full stops fall */
  function syllables(text) {
    const out = [], ends = []; for (let i = 0; i < text.length; i++) if (/[.!?]/.test(text[i]) && !/[.!?]/.test(text[i + 1] || '')) ends.push(i);
    if (!ends.length || ends[ends.length - 1] < text.length - 2) ends.push(text.length);
    let from = 0;
    for (const end of ends) {
      const mark = text[end] || '.', part = text.slice(from, end), re = /[a-z']+/gi; let w;
      while ((w = re.exec(part))) {
        const vow = /[aeiouy]+/gi; let m, first = true;
        while ((m = vow.exec(w[0]))) {
          if (!first && /^e$/i.test(m[0]) && m.index === w[0].length - 1) continue;                    /* silent e */
          const k = (w.index + m.index) / Math.max(1, part.length), up = mark === '?' ? Math.max(0, k - 0.55) * 1.1 : mark === '!' ? 0.16 : 0;
          out.push({ i: from + w.index + m.index, v: m[0][0].toLowerCase(), c: (w[0][m.index - 1] || w[0][0]).toLowerCase(), p: 1.07 - 0.2 * k + up + (first ? 0.05 : 0), last: k > 0.84, loud: mark === '!' ? 1.15 : 1 }); first = false;
        }
      }
      from = end + 1;
    }
    return out;
  }
  CM.syllables = syllables;

  /** say(who, expr, text, opts): opts.pri 0 normal, 1 important (jumps the queue), 2 urgent (cuts in); opts.key = only once per run */
  CM.say = function (who, expr, text, opts) {
    opts = opts || {};
    if (!WHO[who] || S.comms === 'off') return;
    if (S.comms === 'minimal' && !(opts.pri >= 1)) return;
    if (opts.key) { if (CM.said[opts.key]) return; CM.said[opts.key] = true; }
    const m = { who, expr, text, syl: syllables(text), si: 0, mouth: 0, t: 0, dur: Math.max(2.4, text.length / 15 + 0.9), pri: opts.pri || 0 };
    if (m.pri >= 2) { CM.queue.length = 0; CM.cur = m; CM.slide = 0; if (!G.game.demo) G.audio.squelch(true); return; }
    if (m.pri === 1) CM.queue.unshift(m); else if (CM.queue.length < 4) CM.queue.push(m);
  };
  CM.clear = function (keepSaid) { CM.queue.length = 0; CM.cur = null; CM.gap = 0; CM.slide = 0; if (!keepSaid) CM.said = {}; };

  CM.update = function (dt) {
    CM.clock = (CM.clock || 0) + dt; if (CM.outT > 0) CM.outT -= dt;
    if (!CM.cur) {
      CM.slide = Math.max(0, CM.slide - dt * 4);
      CM.gap -= dt;
      if (CM.gap <= 0 && CM.queue.length) { CM.cur = CM.queue.shift(); CM.slide = 0; if (!G.game.demo) G.audio.squelch(true); }
      return;
    }
    const m = CM.cur, prev = Math.floor(m.t * CPS);
    m.t += dt;
    CM.slide = Math.min(1, CM.slide + dt * 5);
    const now = Math.min(m.text.length, Math.floor(m.t * CPS));
    void prev; m.mouth = Math.max(0, m.mouth - dt * 7.5);
    while (m.si < m.syl.length && m.syl[m.si].i <= m.t * CPS - 3) { const y = m.syl[m.si++]; m.mouth = 1; if (!G.game.demo) G.audio.voice(m.who, y, m.expr); }
    if (m.t > m.dur) { CM.last = m; CM.outT = 0.22; CM.cur = null; CM.gap = 0.35; if (!G.game.demo) G.audio.squelch(false); }
  };

  function wrap(ctx, text, maxW) {
    const words = text.split(' '), lines = []; let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }

  /* a scrap of television noise, redrawn a few times a second */
  const nz = document.createElement('canvas'); nz.width = nz.height = 48; let nzT = 0;
  function noise() { const now = performance.now(); if (now - nzT < 45) return nz; nzT = now; const x = nz.getContext('2d'), d = x.createImageData(48, 48); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = v * 0.75; d.data[i + 1] = v; d.data[i + 2] = v * 0.95; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return nz; }

  CM.draw = function (ctx, x, y) {
    let m = CM.cur, open = Math.min(1, CM.slide * 1.25), shut = false;
    if (!m) { if (!(CM.outT > 0) || !CM.last) return; m = CM.last; open = CM.outT / 0.22; shut = true; }
    const HD = G.hud, W = WHO[m.who], w = 384, h = 92, PW = 86, t = CM.clock || 0, k = U.smooth(open), cy = y + h / 2, hh = Math.max(1.5, h / 2 * k);
    ctx.save();
    /* the screen snaps open from a bright line, and collapses back into one */
    ctx.beginPath(); ctx.rect(x - 4, cy - hh - 3, w + 8, hh * 2 + 6); ctx.clip();
    HD.plate(ctx, x, y, w, h, 12, 'rgba(6,12,36,0.8)', null);
    /* faint grid behind the words */
    ctx.save(); HD.plate(ctx, x, y, w, h, 12, null, null); ctx.clip(); ctx.strokeStyle = 'rgba(90,150,230,0.1)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 1; i < 16; i++) { ctx.moveTo(x + PW + 12 + i * 20, y); ctx.lineTo(x + PW + 12 + i * 20, y + h); } for (let i = 1; i < 5; i++) { ctx.moveTo(x + PW + 12, y + i * 20); ctx.lineTo(x + w, y + i * 20); } ctx.stroke(); ctx.fillStyle = W.color; ctx.globalAlpha = 0.16; ctx.fillRect(x + PW + 10, y, w, 21); ctx.restore();
    /* the face */
    const px = x + 6, py = y + 6, ph = h - 12, talk = m.mouth > 0.35, bob = m.mouth * 1.4, inT = CM.slide < 0.75 || shut;
    ctx.save(); ctx.beginPath(); ctx.moveTo(px + 8, py); ctx.lineTo(px + PW, py); ctx.lineTo(px + PW, py + ph); ctx.lineTo(px, py + ph); ctx.lineTo(px, py + 8); ctx.closePath(); ctx.clip(); ctx.fillStyle = '#13264a'; ctx.fillRect(px, py, PW, ph);
    if (!G.portraits.draw(ctx, m.who, m.expr, talk, px - 2, py - 2 - bob, PW + 4, ph + 5)) {
      if (W.draw) W.draw(ctx, px + PW / 2, py + ph / 2 + bob, 78, m.expr, talk); else { const fi = W.map[m.expr] !== undefined ? W.map[m.expr] : W.map[W.def], sz = SP.data[W.atlas] ? SP.size(W.atlas, fi) : null; if (sz) { const sc = 84 / Math.max(sz.w * 0.82, sz.h * 0.8); SP.draw(ctx, W.atlas, fi, px + PW / 2, y + h - sz.h * sc / 2 + bob, sc); } }
    }
    ctx.fillStyle = 'rgba(4,10,30,0.24)'; for (let i = 0; i < ph; i += 3) ctx.fillRect(px, py + i, PW, 1); const roll = (t * 34) % (ph + 30) - 20; ctx.fillStyle = 'rgba(170,220,255,0.09)'; ctx.fillRect(px, py + roll, PW, 14);
    if (inT) { ctx.globalAlpha = shut ? 0.8 : Math.max(0, 1 - CM.slide / 0.75); ctx.imageSmoothingEnabled = false; ctx.drawImage(noise(), px, py, PW, ph); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 1; } ctx.restore();
    ctx.lineWidth = 2; ctx.strokeStyle = W.color; ctx.beginPath(); ctx.moveTo(px + 8, py); ctx.lineTo(px + PW, py); ctx.lineTo(px + PW, py + ph); ctx.lineTo(px, py + ph); ctx.lineTo(px, py + 8); ctx.closePath(); ctx.stroke();
    /* name, voice meter, typed words */
    const tx = x + PW + 18; HD.txt(ctx, W.name, tx, y + 15.5, 12, W.color, 'left', 800, 0); for (let i = 0; i < 9; i++) { const v = m.mouth * (0.35 + 0.65 * Math.abs(Math.sin(t * 31 + i * 1.9))) * (1 - Math.abs(i - 4) / 7), bh = 2 + v * 10; ctx.fillStyle = v > 0.1 ? W.color : 'rgba(120,170,230,0.35)'; ctx.fillRect(x + w - 58 + i * 5, y + 10.5 - bh / 2, 3, bh); }
    ctx.font = '400 15px ' + HD.TEXT; const nch = Math.min(m.text.length, Math.floor(m.t * CPS)), lines = m.lines || (m.lines = wrap(ctx, m.text, w - PW - 34)); let used = 0; const lh = lines.length > 3 ? 16 : 19, y0 = y + (lines.length > 3 ? 36 : lines.length > 2 ? 39 : lines.length > 1 ? 47 : 56);
    lines.slice(0, 4).forEach((ln, i) => { const take = Math.max(0, Math.min(ln.length, nch - used)); if (take) HD.txt(ctx, ln.slice(0, take), tx, y0 + i * lh, 15, '#f2f6ff', 'left', 400, 0); used += ln.length + 1; if (!shut && take > 0 && take < ln.length) { ctx.font = '400 15px ' + HD.TEXT; ctx.fillStyle = W.color; ctx.fillRect(tx + ctx.measureText(ln.slice(0, take)).width + 2, y0 + i * lh - 10, 6, 11); } });
    HD.plate(ctx, x, y, w, h, 12, null, W.color, 2); ctx.restore();
    if (open < 0.6) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - open / 0.6; ctx.fillStyle = '#d8f4ff'; ctx.fillRect(x, cy - 1.5, w, 3); ctx.restore(); }
  };
  G.comms = CM;
})((window.SGS = window.SGS || {}));
