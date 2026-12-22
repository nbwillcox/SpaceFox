/* The squadron's faces on the radio: painted busts with a resting and a talking mouth for every mood (assets/ui/face_*.webp, two rows per sheet). */
(function (G) {
  'use strict';
  const P = { img: {}, ok: {} };
  /* mood -> column. A mood a character has no painting for falls back to a near one */
  P.MAP = {
    moss: ['calm', 'happy', 'shock', 'grump', 'cheer', 'angry', 'gasp', 'nervous', 'laugh', 'worry', 'grin', 'smirk'],
    vale: ['cool', 'smug', 'excited', 'shout', 'surprise', 'fierce', 'smirk', 'warm', 'laugh', 'annoyed', 'worry', 'happy'],
    juno: ['cool', 'cheer', 'worry', 'shout', 'smug'],
    bram: ['cool', 'cheer', 'worry', 'shout', 'smug'],
  };
  const NEAR = { calm: 'cool', happy: 'cheer', laugh: 'cheer', gasp: 'shout', shock: 'shout', fierce: 'shout', smirk: 'smug', grin: 'cheer', nervous: 'worry', warm: 'cheer', cool: 'calm', cheer: 'happy', smug: 'smirk' };
  P.load = function () {
    return Promise.all(Object.keys(P.MAP).map((w) => new Promise((res) => { const im = new Image(); im.onload = () => { P.ok[w] = true; res(); }; im.onerror = () => res(); im.src = 'assets/ui/face_' + w + '.webp?v=' + (G.V || 1); P.img[w] = im; })));
  };
  /* paint one bust to fill a box; talk switches to the second row */
  P.draw = function (ctx, who, mood, talk, x, y, w, h) {
    if (!P.ok[who]) return false;
    const L = P.MAP[who]; let i = L.indexOf(mood); if (i < 0) i = Math.max(0, L.indexOf(NEAR[mood]));
    const im = P.img[who], c = im.naturalWidth / L.length, r = im.naturalHeight / 2, s = Math.max(w / c, h / r), sw = w / s, sh = h / s;
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(im, i * c + (c - sw) / 2, (talk ? r : 0) + (r - sh) * 0.35, sw, sh, x, y, w, h); return true;
  };
  G.portraits = P;
})((window.SGS = window.SGS || {}));
