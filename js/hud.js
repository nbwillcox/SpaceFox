/* The cockpit instruments: hard edges, slanted segments and the game's own typeface, like a 16-bit console drawn at full resolution. */
(function (G) {
  'use strict';
  const U = G.U, C = G.C, TAU = U.TAU, W = C.W, H = C.H, clamp = U.clamp;
  const HUD = {}, BOLD = 'Hearth, "Segoe UI", system-ui, sans-serif', TEXT = '"Hearth Text", "Segoe UI", system-ui, sans-serif';
  HUD.BOLD = BOLD; HUD.TEXT = TEXT;
  const INK = '#050a1e', LINE = '#6fc8ff', CREAM = '#f6eeda', AMB = '#ffb53a', ORG = '#ff6b2c', GRN = '#58f090', RED = '#ff4030', DIM = '#31507e';

  /* text with a hard dark edge: readable on snow, lava or stars without any blur */
  function txt(ctx, s, x, y, size, color, align, weight, edge) {
    ctx.font = (weight === 400 ? '400 ' + size + 'px ' + TEXT : '800 ' + size + 'px ' + BOLD); ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
    if (edge !== 0) { ctx.lineJoin = 'miter'; ctx.miterLimit = 2; ctx.lineWidth = Math.max(2.4, size * 0.2); ctx.strokeStyle = edge || INK; ctx.strokeText(s, x, y); }
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  HUD.txt = txt;
  HUD.sides = function () { /* the 3D view fills the whole window */ };
  const poly = (ctx, p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); };
  /* a plate with one cut corner top left and one bottom right, the shape every panel in the game shares */
  function plate(ctx, x, y, w, h, c, fill, line, lw) { poly(ctx, [x + c, y, x + w, y, x + w, y + h - c, x + w - c, y + h, x, y + h, x, y + c]); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (line) { ctx.strokeStyle = line; ctx.lineWidth = lw || 1.5; ctx.stroke(); } }
  HUD.plate = plate;

  /* slanted segments; lost shield drains away as a pale ghost before it is gone */
  function segs(ctx, x, y, n, sw, sh, gap, slant, val, ghost, col, off) {
    for (let i = 0; i < n; i++) { const px = x + i * (sw + gap), on = clamp(val * n - i, 0, 1), g = clamp(ghost * n - i, 0, 1); poly(ctx, [px + slant, y, px + sw + slant, y, px + sw, y + sh, px, y + sh]); ctx.fillStyle = off; ctx.fill(); if (g > 0.02) { poly(ctx, [px + slant, y, px + sw * g + slant, y, px + sw * g, y + sh, px, y + sh]); ctx.fillStyle = '#fff3d0'; ctx.fill(); } if (on > 0.02) { poly(ctx, [px + slant, y, px + sw * on + slant, y, px + sw * on, y + sh, px, y + sh]); ctx.fillStyle = typeof col === 'function' ? col(i / (n - 1)) : col; ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; poly(ctx, [px + slant, y, px + sw * on + slant, y, px + sw * on + slant * 0.72, y + sh * 0.28, px + slant * 0.72, y + sh * 0.28]); ctx.fill(); } }
  }
  function shipIcon(ctx, x, y, k, col, trim) { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); poly(ctx, [0, -9, 2.4, -2, 11, 3.4, 11.6, 6.6, 3.4, 4.6, 2, 7.4, -2, 7.4, -3.4, 4.6, -11.6, 6.6, -11, 3.4, -2.4, -2]); ctx.lineWidth = 3.4; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = col; ctx.fill(); ctx.fillStyle = trim; poly(ctx, [7.6, 1.4, 11, 3.4, 11.6, 6.6, 7.6, 5.6]); ctx.fill(); poly(ctx, [-7.6, 1.4, -11, 3.4, -11.6, 6.6, -7.6, 5.6]); ctx.fill(); ctx.fillStyle = '#ffc24a'; poly(ctx, [0, -5, 1.3, -1, 0.9, 1.6, -0.9, 1.6, -1.3, -1]); ctx.fill(); ctx.restore(); }
  HUD.shipIcon = shipIcon;
  function bombIcon(ctx, x, y, on) { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; ctx.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); } ctx.closePath(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = on ? ORG : 'rgba(12,24,58,0.85)'; ctx.fill(); if (on) { ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(x - 1.6, y - 1.8, 2, 0, TAU); ctx.fill(); } else { ctx.lineWidth = 1.2; ctx.strokeStyle = DIM; ctx.stroke(); } }

  const st = { sh: 1, bo: 1, boss: 1, score: 0, hits: 0, hitT: 0, run: -1, t: 0, last: 0 };
  HUD.draw = function (ctx, g) {
    if (g.demo || !g.ship) return;
    const now = performance.now() / 1000, dt = clamp(now - st.last, 0, 0.05), s = g.ship, tk = window.TK && window.TK.on; st.last = now; st.t += dt;
    if (st.run !== g.runNo) { st.run = g.runNo; st.sh = 1; st.boss = 1; st.score = g.score; st.hits = 0; }
    const sf = clamp(g.shield / g.maxShield, 0, 1); st.sh = st.sh > sf ? Math.max(sf, st.sh - dt * 0.55) : sf; st.score += (g.score - st.score) * Math.min(1, dt * 10); if (g.score - st.score < 1) st.score = g.score; if (g.hits !== st.hits) { st.hits = g.hits; st.hitT = 1; } st.hitT = Math.max(0, st.hitT - dt * 4);
    const intro = g.phase === 'intro' ? 1 - U.easeOutCubic(clamp(g.phaseT / 1.2, 0, 1)) : 0;
    /* ---- shield and boost, top left ---- */
    const vw = G.view || { ox: 0, s: 1 }, lx = Math.max(0, (50 - vw.ox) / vw.s - 14);                 /* clear of the full screen button in the corner */
    ctx.save(); ctx.translate(lx - intro * 300, 0);
    const low = sf < 0.3, blink = low && Math.sin(st.t * 14) > 0; plate(ctx, 14, 12, 262, 50, 10, 'rgba(6,12,36,0.62)', blink ? RED : 'rgba(111,200,255,0.5)', 1.5);
    ctx.fillStyle = blink ? RED : ORG; poly(ctx, [14, 22, 24, 12, 76, 12, 70, 26, 14, 26]); ctx.fill(); txt(ctx, 'SHIELD', 21, 23.6, 11, blink ? '#fff' : '#1c0a02', 'left', 800, 0);
    const n = 20; segs(ctx, 24, 31, n, 9.4, 14, 2, 5, sf, st.sh, (k) => (low ? RED : k < 0.3 ? '#ff8a3a' : k < 0.55 ? '#ffd24a' : GRN), 'rgba(40,66,112,0.55)');
    if (s.over > 0) { ctx.save(); ctx.globalAlpha = 0.75 + 0.25 * Math.sin(st.t * 9); segs(ctx, 24.8, 27.4, n, 9.4, 2.6, 2, 1, s.over / 50, 0, '#7fd8ff', 'rgba(0,0,0,0)'); ctx.restore(); }
    txt(ctx, 'BOOST', 24, 57.4, 8.5, g.boostLock ? RED : AMB, 'left', 800, 0); segs(ctx, 64, 50.6, 12, 12.2, 6, 2, 2.4, g.boost / 100, 0, g.boostLock ? RED : s.boosting ? '#fff0b0' : AMB, 'rgba(40,66,112,0.55)'); ctx.restore();
    /* ---- score and hits, top centre ---- */
    ctx.save(); ctx.translate(0, -intro * 90); txt(ctx, String(Math.round(st.score)).padStart(7, '0'), W / 2, 34, 25, CREAM, 'center');
    const hs = 13 + st.hitT * 5; txt(ctx, 'HIT ' + String(g.hits).padStart(3, '0'), W / 2 - 8, 53, hs, st.hitT > 0.2 ? '#fff' : AMB, 'right'); txt(ctx, '\u2605 ' + g.stars, W / 2 + 10, 53, 13, '#ffe08a', 'left'); ctx.restore();
    /* ---- ships, laser and bombs, top right ---- */
    ctx.save(); ctx.translate(intro * 300, 0); const rx = W - 14 - (tk ? 56 : 0); plate(ctx, rx - 196, 12, 196, 50, 10, 'rgba(6,12,36,0.62)', 'rgba(111,200,255,0.5)', 1.5);
    const lives = Math.max(0, g.retries); if (lives <= 5) for (let i = 0; i < lives; i++) shipIcon(ctx, rx - 20 - i * 26, 28, 0.92, CREAM, ORG); else { shipIcon(ctx, rx - 58, 28, 0.92, CREAM, ORG); txt(ctx, 'x' + lives, rx - 12, 34, 16, CREAM, 'right'); } if (!lives) txt(ctx, 'LAST SHIP', rx - 12, 32, 12, blink ? '#fff' : RED, 'right');
    for (let i = 0; i < g.bombCap; i++) bombIcon(ctx, rx - 18 - i * 17, 50, i < g.bombs);
    const tier = g.tier; for (let i = 0; i < 3; i++) { const x = rx - 180 + i * 13; poly(ctx, [x, 55, x + 5, 45, x + 10, 55, x + 5, 52]); ctx.fillStyle = i < tier ? (tier === 3 ? AMB : '#5ad8ff') : 'rgba(40,66,112,0.7)'; ctx.fill(); } txt(ctx, 'LASER', rx - 182, 27, 8.5, '#9fd8ff', 'left', 800, 0); txt(ctx, ['SINGLE', 'TWIN', 'HYPER'][tier - 1], rx - 182, 39, 11, tier === 3 ? AMB : CREAM, 'left', 800, 0); ctx.restore();
    /* ---- the route: how far to the boss, bottom centre ---- */
    if (!g.boss) { const L = 280, x0 = W / 2 - L / 2, y = H - 18 + intro * 60, end = g.stage.bossAt || g.stage.length, f = clamp(g.dist / end, 0, 1); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + L, y); ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = DIM; ctx.stroke(); ctx.strokeStyle = AMB; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + L * f, y); ctx.stroke(); for (let i = 1; i < 8; i++) { ctx.fillStyle = i / 8 < f ? AMB : DIM; ctx.fillRect(x0 + L * i / 8 - 1, y - 4, 2, 8); } poly(ctx, [x0 + L, y - 8, x0 + L + 8, y, x0 + L, y + 8, x0 + L - 8, y]); ctx.fillStyle = INK; ctx.fill(); poly(ctx, [x0 + L, y - 5.5, x0 + L + 5.5, y, x0 + L, y + 5.5, x0 + L - 5.5, y]); ctx.fillStyle = f > 0.93 && Math.sin(st.t * 12) > 0 ? '#fff' : RED; ctx.fill(); ctx.save(); ctx.translate(x0 + L * f, y); ctx.rotate(Math.PI / 2); shipIcon(ctx, 0, 0, 0.66, CREAM, ORG); ctx.restore(); }
    boss(ctx, g, dt); wing(ctx, g); G.comms.draw(ctx, 14, 74); banner(ctx, g);
    if (g.hurtT > 0 && !G.r3d) { ctx.fillStyle = 'rgba(255,40,30,' + (g.hurtT * 0.45).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
    if (g.phase === 'dead' && !g.over) { txt(ctx, 'SHIP LOST', W / 2, 262, 40, ORG, 'center'); txt(ctx, 'BACKUP FIREBRAND INBOUND', W / 2, 286, 14, CREAM, 'center'); }
  };

  function boss(ctx, g, dt) {
    const b = g.boss; if (!b) return; const bw = 430, x = W / 2 - bw / 2, y = H - 34, f = clamp(b.hp / b.maxHp, 0, 1), inn = b.state === 'enter' ? clamp((3200 - b.baseZ) / 1500, 0, 1) : 1; st.boss = st.boss > f ? Math.max(f, st.boss - dt * 0.22) : f;
    ctx.save(); ctx.translate(0, (1 - inn) * 70); plate(ctx, x - 10, y - 21, bw + 20, 43, 10, 'rgba(28,6,12,0.7)', 'rgba(255,110,80,0.7)', 1.5); ctx.fillStyle = RED; poly(ctx, [x - 10, y - 11, x, y - 21, x + 24, y - 21, x + 14, y - 6, x - 10, y - 6]); ctx.fill(); txt(ctx, b.name, x + 32, y - 7, 13, CREAM, 'left', 800, 0);
    const arm = b.phase === 1 && b.def.armor; let note = ''; if (b.shield) note = 'SHIELDED: DESTROY ' + (b.gens || 0) + (b.gens === 1 ? ' TURRET' : ' TURRETS'); else if (arm && !b.dying) note = 'ARMORED: LOCK-ON OR DEFLECT'; if (note) txt(ctx, note, x + bw, y - 7.5, 10, Math.sin(st.t * 7) > -0.4 ? '#9fd8ff' : '#4a7aa8', 'right', 800, 0);
    segs(ctx, x, y + 1, 36, (bw - 35 * 2 - 6) / 36, 14, 2, 5, f, st.boss, b.shield ? '#5ab8ff' : arm ? '#c4d0e0' : (k) => (k < 0.34 ? '#ff3a2a' : k < 0.67 ? '#ff7a2c' : '#ffb53a'), 'rgba(90,30,34,0.55)'); const ph = b.def.phases || 2; for (let i = 1; i < ph; i++) { ctx.fillStyle = '#fff'; const px = x + (bw - 6) * i / ph; poly(ctx, [px + 6, y - 2, px + 9, y - 2, px + 3, y + 18, px, y + 18]); ctx.fill(); } ctx.restore();
  }
  function wing(ctx, g) {
    for (const w of g.ents) { if (w.t !== 'wing' || (w.state !== 'chased' && w.state !== 'enter')) continue; const x = 684, y = 74, c = w.who === 'juno' ? '#6af0c0' : '#7aa8ff', low = w.hp < 35, on = Math.sin(st.t * 12) > 0; plate(ctx, x, y, 262, 32, 8, 'rgba(6,12,36,0.66)', low && on ? RED : c, 1.5); txt(ctx, w.who.toUpperCase(), x + 12, y + 14, 12, c, 'left', 800, 0); txt(ctx, 'UNDER FIRE', x + 250, y + 13, 9.5, on ? RED : '#ffb0a0', 'right', 800, 0); segs(ctx, x + 12, y + 18, 20, 9.6, 7, 2, 2.6, w.hp / 100, 0, low ? RED : c, 'rgba(40,66,112,0.55)'); break; }
  }
  /* stage name, warnings and clears: words slide in between two hazard rails */
  function banner(ctx, g) {
    const m = g.msg; if (!m) return; const k = m.t / m.dur, a = k < 0.12 ? U.easeOutCubic(k / 0.12) : k > 0.86 ? 1 - U.easeOutCubic((k - 0.86) / 0.14) : 1, warn = m.title === 'WARNING', cy = 206, hh = 46 * a, col = warn ? RED : m.title === 'STAGE CLEAR' ? GRN : ORG;
    ctx.save(); ctx.fillStyle = warn ? 'rgba(40,2,4,0.72)' : 'rgba(5,10,32,0.66)'; ctx.fillRect(-900, cy - hh, 2760, hh * 2); ctx.beginPath(); ctx.rect(-900, cy - hh - 9, 2760, hh * 2 + 18); ctx.clip();
    for (const sy of [-1, 1]) { const y = cy + sy * hh - (sy > 0 ? 0 : 7); ctx.fillStyle = INK; ctx.fillRect(-900, y, 2760, 7); ctx.fillStyle = col; const o = ((st.t * 70 * sy) % 28 + 28) % 28; for (let x = -920 + o; x < 1880; x += 28) { poly(ctx, [x + 6, y, x + 20, y, x + 14, y + 7, x, y + 7]); ctx.fill(); } }
    if (a > 0.3) { ctx.globalAlpha = clamp((a - 0.3) / 0.5, 0, 1); const dx = (1 - a) * 160 * (k < 0.5 ? -1 : 1), bl = warn ? 0.72 + 0.28 * Math.sin(m.t * 16) : 1; ctx.save(); ctx.translate(W / 2 + dx, cy + 8); ctx.transform(1, 0, -0.2, 1, 0, 0); txt(ctx, m.title, 0, 0, 46, warn ? 'rgb(255,' + Math.round(70 + 120 * (1 - bl)) + ',50)' : CREAM, 'center'); ctx.restore(); if (m.sub) txt(ctx, m.sub, W / 2 - dx * 1.6, cy + 33, 17, warn ? '#ffd0b0' : AMB, 'center'); } ctx.restore();
  }
  G.hud = HUD;
})((window.SGS = window.SGS || {}));
