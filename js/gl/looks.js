// The art direction of every stage in numbers. Colours are sRGB hex; light levels feed the HDR pipeline in post.js.
// sky: backdrop picture, span (degrees across), horizon (0..1 from the bottom of the picture), gain
export const LOOKS = {
  // s1: late sun, red rock, turquoise river
  s1: { kind: 'land', wall: 990, sky: 'sky_canyon', span: 104, hz: 0.365, gain: 1.25, sunDir: [-0.42, 0.42, -0.62], sun: 0xffc890, sunI: 4.2, hemiSky: 0xb8a0e0, hemiGround: 0xa86a4a, hemi: 1.15, env: [0xe8a0a0, 0x7a68b8, 0x9a5a3a], envI: 0.75,
    fog: 0xc88a94, fogSun: 0xffc48a, fogD: [26, 120, 0.7], fogLow: 0.12, rim: 0xffb080, smoke: 0x3c3030,
    rock: ['g_canyon', 'g_sand'], cliffs: ['cliff1', 'cliff2'], cliffTint: 0xffffff, water: { deep: 0x0c4a5e, shallow: 0x3fd0c8, foam: 0xfff0e0, murk: 0.75 }, pillar: 'spire1', steel: 0xe8d8c4, lamp: 0xffb45a, props: 'canyon', motes: 0xffd8a0,
    post: { exposure: 1.0, bloom: 0.5, sat: 1.08, con: 1.09, vig: 0.3, gain: [1.03, 1.0, 0.98], lift: [0.006, 0.0, 0.016], ray: [1, 0.72, 0.45], rays: 0.55, knee: 1.05 } },
  // s2b: misty dawn over glass-flat sea
  s2b: { kind: 'land', wall: 1240, sky: 'sky_water', span: 104, hz: 0.312, gain: 1.15, sunDir: [0.5, 0.36, -0.62], sun: 0xffe6c4, sunI: 3.6, hemiSky: 0xb4dcf0, hemiGround: 0x6a8a90, hemi: 1.3, env: [0xf0d0d0, 0x80c8d8, 0x3a7a80], envI: 0.85,
    fog: 0xa8ccd4, fogSun: 0xffdcc4, fogD: [22, 105, 0.7], fogLow: 0.22, rim: 0xa0e0f0, smoke: 0x36404a,
    rock: ['g_slate', 'g_shore'], cliffs: ['cliffsea'], cliffD: 540, cliffTint: 0xffffff, water: { deep: 0x0a4a66, shallow: 0x5ae0d0, foam: 0xffffff, murk: 0.6, glass: 1 }, pillar: 'spire3', steel: 0xd0e0e4, lamp: 0xffc070, props: 'water', motes: 0xe0fff8,
    post: { exposure: 0.98, bloom: 0.5, sat: 1.06, con: 1.08, vig: 0.26, gain: [1.0, 1.01, 1.02], lift: [0.004, 0.008, 0.016], ray: [1, 0.88, 0.75], rays: 0.5, knee: 1.15 } },
  // s3a: furnace night
  s3a: { kind: 'land', wall: 940, sky: 'sky_foundry', span: 104, hz: 0.16, gain: 1.2, sunDir: [0.25, 0.5, -0.7], sun: 0xff9a5a, sunI: 2.6, hemiSky: 0x7a5a78, hemiGround: 0xff6a20, hemi: 1.25, env: [0xff8a40, 0x3a2430, 0xff5a10], envI: 0.8,
    fog: 0x5a2c26, fogSun: 0xff8a40, fogD: [20, 95, 0.75], fogLow: 0.24, rim: 0xff7a30, smoke: 0x1c1616,
    rock: ['g_basalt', 'g_slag'], rockGlow: 2.6, cliffs: ['cliffslag'], cliffTint: 0xffffff, lava: true, pillar: 'spire2', steel: 0x9a8a84, lamp: 0xff7a2a, props: 'foundry', motes: 0xff9a40,
    post: { exposure: 1.12, bloom: 0.72, sat: 1.05, con: 1.12, vig: 0.4, gain: [1.03, 0.98, 0.96], lift: [0.012, 0.002, 0.008], ray: [1, 0.5, 0.25], rays: 0.4, knee: 0.9 } },
  // s2a: warm dust and rock
  s2a: { kind: 'space', sky: 'sky_belt', span: 100, hz: 0.5, gain: 1.15, sunDir: [0.72, 0.42, 0.32], sun: 0xffe0b8, sunI: 4.6, hemiSky: 0x6a7a9a, hemiGround: 0x4a3a34, hemi: 0.75, env: [0xffd0a0, 0x2a3448, 0x54402e], envI: 0.8, fog: 0x2a2024, fogSun: 0x8a5a3a, fogD: [40, 190, 0.5], rim: 0xffb070, smoke: 0x2c2624, stars: 1, rocks: 1, wrecks: 1, puff: [[0.5, 0.3, 0.16], [0.12, 0.3, 0.34]], motes: 0xffd8a8,
    post: { exposure: 1.08, bloom: 0.55, sat: 1.06, con: 1.12, vig: 0.36, lift: [0.004, 0.003, 0.012], ray: [1, 0.8, 0.6], rays: 0, knee: 1.0 } },
  // s4: inside the nebula
  s4: { kind: 'space', sky: 'sky_nebula', span: 100, hz: 0.5, gain: 1.1, sunDir: [-0.5, 0.6, 0.45], sun: 0xffd0e8, sunI: 3.8, hemiSky: 0xa070e0, hemiGround: 0x2a6a8a, hemi: 1.1, env: [0xff90d0, 0x5a3aa0, 0x208a9a], envI: 0.95, fog: 0x3a1c54, fogSun: 0xd05aa0, fogD: [34, 150, 0.6], rim: 0xff80d8, smoke: 0x2a2234, stars: 0.8, rocks: 0.45, puff: [[0.55, 0.12, 0.5], [0.08, 0.35, 0.5], [0.3, 0.12, 0.6]], puffs: 16, motes: 0xffb0f0,
    post: { exposure: 1.05, bloom: 0.65, sat: 1.1, con: 1.1, vig: 0.36, lift: [0.008, 0.002, 0.02], ray: [1, 0.6, 0.9], rays: 0, knee: 0.95 } },
  // s6: the armada
  s6: { kind: 'space', sky: 'sky_fleet', span: 100, hz: 0.5, gain: 1.15, sunDir: [0.55, 0.55, 0.5], sun: 0xe0ecff, sunI: 4.2, hemiSky: 0x5a78b8, hemiGround: 0x5a2a34, hemi: 0.95, env: [0xd0e0ff, 0x24304a, 0x6a2a34], envI: 0.85, fog: 0x141a30, fogSun: 0x5a3a5a, fogD: [44, 210, 0.5], rim: 0x80b0ff, smoke: 0x20222c, stars: 1, rocks: 0.12, fleet: 1, wrecks: 1, puff: [[0.12, 0.2, 0.5], [0.42, 0.1, 0.16]], motes: 0xc0d8ff,
    post: { exposure: 1.12, bloom: 0.6, sat: 1.05, con: 1.13, vig: 0.38, lift: [0.002, 0.003, 0.018], ray: [0.8, 0.9, 1], rays: 0, knee: 0.95 } },
  // s5: warp lane
  s5: { kind: 'warp', sunDir: [0.2, 0.8, 0.4], sun: 0xffd8a0, sunI: 3.4, hemiSky: 0xff80d0, hemiGround: 0xffa040, hemi: 1.3, env: [0xffb060, 0xa030a0, 0xff7030], envI: 1.0, fog: 0x5a1c50, fogSun: 0xffa050, fogD: [30, 120, 0.6], rim: 0xffb060, smoke: 0x2a1c2a, stars: 1.6, motes: 0xffd890,
    post: { exposure: 1.0, bloom: 0.7, sat: 1.1, con: 1.1, vig: 0.4, lift: [0.01, 0.002, 0.016], rays: 0, knee: 0.95 } },
  // s3b: the dead station
  s3b: { kind: 'tunnel', mod: ['hallA', 'hallB'], sky: 'sky_station', span: 100, hz: 0.5, gain: 1.3, sunDir: [0.35, 0.8, 0.3], sun: 0xb8d8ff, sunI: 1.6, hemiSky: 0x6a90c8, hemiGround: 0x4a3a3a, hemi: 1.15, env: [0xa0e0ff, 0x1c2c48, 0xffa050], envI: 0.8, fog: 0x0c1826, fogSun: 0x1c3a54, fogD: [14, 62, 0.3], fogLow: 0.2, rim: 0x70c8ff, smoke: 0x20262e, hull: ['s_hull', 's_deck'], hullTint: 0xffffff, steel: 0xc8d4e4, lamp: 0x6ae4ff, lamp2: 0xffa048, flick: 1, motes: 0xb0d8f0,
    post: { exposure: 1.22, bloom: 0.72, sat: 1.04, con: 1.1, vig: 0.44, lift: [0.002, 0.006, 0.02], rays: 0, knee: 0.85 } },
  // s7: the fortress
  s7: { kind: 'tunnel', mod: ['fortA', 'fortB'], sky: 'sky_fleet', span: 100, hz: 0.5, gain: 1.0, sunDir: [-0.3, 0.8, 0.3], sun: 0xffc090, sunI: 1.8, hemiSky: 0xc05a4a, hemiGround: 0xff7a30, hemi: 1.1, env: [0xff9a50, 0x401820, 0xff4a30], envI: 0.85, fog: 0x280c10, fogSun: 0x8a2a1a, fogD: [15, 66, 0.4], fogLow: 0.22, rim: 0xff8a50, smoke: 0x201616, hull: ['s_hulldark', 's_deck'], hullTint: 0x9a5a50, steel: 0xb09890, lamp: 0xff5a30, lamp2: 0xffc060, motes: 0xff9a60,
    post: { exposure: 1.18, bloom: 0.75, sat: 1.06, con: 1.12, vig: 0.44, lift: [0.012, 0.001, 0.006], rays: 0, knee: 0.88 } },
};
export const lookFor = (id) => LOOKS[id] || LOOKS.s1;
// textures and models each stage needs before it starts (obstacles, scenery); actors are listed in needs()
const SCENERY = { canyon: ['outpost', 'bridge', 'crystals', 'column', 'lintel', 'barrier', 'rock1'], water: ['gunplat', 'outpost', 'bridge', 'column', 'lintel', 'barrier', 'spire3'], foundry: ['furnace', 'bridge', 'embercrystals', 'column', 'lintel', 'barrier', 'rock1'] };
const BOSS_M = { bulwark: ['bulwark'], rockjaw: ['rockjaw'], tidecaller: ['tidecaller'], warden: ['warden'], prism: ['prism'], talon: ['talon'], queen: ['queen', 'turret'], gatewyrm: ['wyrmhead', 'wyrmseg'], crown: ['crown', 'crownclaw', 'ringgate'] };
const FOE_M = { fighter: 'fighter', twin: 'twin', gunship: 'gunship', crystal: 'crystal', tank: 'tank', mine: 'mine', rock: 'rock1', boulder: 'rock3' };
const PICK_M = ['p_star', 'p_shield', 'p_boost', 'p_repair', 'p_bomb', 'p_laser', 'p_life'];
export function needs(stage) {
  const L = lookFor(stage.id), m = new Set(['firebrand', 'nozzle', ...PICK_M]), t = new Set();
  for (const e of stage.events) { if (FOE_M[e.e]) m.add(FOE_M[e.e]); if (e.e === 'ring') m.add('ringgate'); if (e.e === 'rock') m.add('rock2'); if (e.e === 'rescue') { m.add(e.who === 'bram' ? 'anvil' : 'magpie'); m.add('fighter'); } if (e.e === 'gunship' || e.e === 'bar') m.add('fighter'); }
  for (const k of BOSS_M[stage.boss] || []) m.add(k); m.add('fighter'); if (stage.boss === 'warden') m.add('mine'); if (stage.boss === 'prism' || stage.boss === 'crown') m.add('crystal'); if (stage.boss === 'rockjaw' || stage.boss === 'crown') m.add('rock1').add('rock2');
  if (L.sky) t.add(L.sky);
  if (L.rock) for (const k of L.rock) t.add(k + '_c').add(k + '_n'); if (L.hull) for (const k of L.hull) t.add(k + '_c').add(k + '_n'); if (L.lava) t.add('g_lava_c').add('g_lava_n');
  for (const k of L.cliffs || []) m.add(k); if (L.pillar) m.add(L.pillar); for (const k of SCENERY[L.props] || []) m.add(k); for (const k of L.mod || []) m.add(k);
  if (L.rocks) m.add('rock1').add('rock2').add('rock3'); if (L.wrecks) m.add('wreck'); if (L.fleet) m.add('cruiser'); if (L.kind === 'warp') m.add('ringgate'); if (L.kind === 'tunnel') m.add('gatelamp').add('gatepanel');
  return { models: [...m], tex: [...t] };
}
