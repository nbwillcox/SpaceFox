"""Every 3D object in SpaceFox: what it looks like, how big it is, and its mesh / texture budget.
size = (axis, metres): 'h' height, 'w' width (x), 'd' depth (z), 'm' largest dimension. 100 game units = 1 m.
kind 'stand': winged craft. Its four views are top, right side, belly, left side with the nose up, because a level
turntable would only ever show the wings edge-on. process.py lays it down again (nose = +z, up = +y).
"""
LOOK = ("Hyper-detailed AAA sci-fi video game asset, believable hard-surface engineering: crisp panel lines, rivets, vents, hoses, small hatches, hand-stencilled markings, warm lived-in charm, "
        "slightly gritty with chipped paint on the edges, light soot and oil streaks, cozy retro-futuristic mood, physically based materials, chunky readable silhouette. ")
STYLE = LOOK + "Straight front view at eye level, centered, the whole object in frame with margin. Plain solid light grey background, soft even studio lighting, no cast shadow, no text, no watermark. "
NATURE = ("Hyper-detailed AAA sci-fi video game environment asset, richly textured natural stone with many facets, cracks and mineral veins, painterly colour variation, slightly gritty and warm. "
          "Straight front view at eye level, centered, the whole object in frame with margin. Plain solid light grey background, soft even studio lighting, no cast shadow, no text, no watermark. ")

C = []
def add(id, size, faces, tex, prompt, kind='prop', **k):
    C.append(dict(id=id, size=size, faces=faces, tex=tex, prompt=prompt, kind=kind, **k))

# ---------------------------------------------------------------- Cinder Squadron (seen from behind and above)
add('firebrand', ('w', 1.75), 30000, 2048, "", 'stand')            # views come from the original ship painting, see ships.py
add('magpie', ('w', 1.7), 14000, 1024, "scrappy salvaged light starfighter of a raccoon mechanic, mint teal and cream patched hull panels in slightly different shades, two short forward-swept wings, two round engine pods close to the body, a small round amber cockpit bubble, antenna mast, stencilled striped tail fins, riveted repair plates", 'stand')
add('anvil', ('w', 1.85), 14000, 1024, "stocky heavy starfighter of a gruff badger veteran, deep cobalt blue and white armour plates with one broad white stripe down the middle, thick straight wings with heavy gun barrels, two big square engine blocks, armoured amber cockpit slit, reinforced nose bumper", 'stand')

# ---------------------------------------------------------------- the Gloom Armada (seen from the front)
add('fighter', ('w', 1.55), 9000, 1024, "Small evil alien drone fighter seen from the front: tall narrow crimson red diamond-shaped armoured hull with a glowing pink-red eye lens in the centre, two long thin crimson blade wings standing vertically on short dark mechanical arms on the left and right side, exposed dark gunmetal joints and hoses", 'craft')
add('twin', ('w', 2.05), 10000, 1024, "Evil alien twin-pod gunboat seen from the front: two big round violet purple armoured engine pods, each with a glowing magenta lens in front and a small top fin, joined by a dark curved gunmetal bridge with cables and a tiny magenta sensor in the middle", 'craft')
add('gunship', ('w', 2.55), 13000, 1024, "Heavy evil alien gunship seen from the front: blocky rust-red armoured central hull with a red sensor eye, four big round thruster cannons at the corners on thick arms, each with a glowing orange muzzle, grills, armour plates, warning stripes, soot", 'craft')
add('crystal', ('h', 2.0), 9000, 1024, "Evil alien crystal sentinel seen from the front: one tall faceted sapphire blue crystal diamond with inner glow, a round dark metal collar in the middle holding a glowing magenta lens, six dark purple armoured petal claws around it pointing outward, separated from each other", 'craft')
add('tank', ('w', 2.15), 11000, 1024, "Squat evil alien hover gun platform seen from the front: olive green angular armoured hull with sloped plates, twin short thick dark cannon barrels in a low turret on top, four small orange glowing lamps at the corners, hover skirt with vents, stencilled markings, mud and soot", 'craft')
add('mine', ('w', 1.3), 9000, 1024, "Evil alien claw mine seen from the front: round bronze orange armoured metal ball with rivets and a glowing red lens in the centre, short spike on top, six curved mechanical crab claws with glowing orange tips hanging around the lower half, clearly separated", 'craft')
add('turret', ('w', 2.4), 11000, 1024, "Shield generator turret seen from the front: heavy round gunmetal and bronze base ring, a glowing cyan-white energy sphere held in the middle by three thick curved prongs, coils of copper wire, hoses, warning stripes, small amber lamps", 'craft')

# ---------------------------------------------------------------- bosses
add('bulwark', ('w', 8.8), 42000, 2048, "", 'boss', res=1536)       # from the original boss painting
add('rockjaw', ('w', 6.4), 32000, 2048, "Gigantic evil spaceship shaped like an angler fish made from a hollowed asteroid, seen from the front: rough brown-grey rock hull with bolted rust-red armour plates and dark steel ribs, an enormous open mechanical jaw full of drill-like steel teeth with fiery orange glow inside, two small glowing yellow headlight eyes above, four thruster cannons at the corners, cables and scaffolding", 'boss')
add('tidecaller', ('w', 7.2), 28000, 2048, "Gigantic evil mechanical manta ray warship seen from the front: broad flat deep teal and violet armoured body with curved wing fins to the left and right, two huge round glowing magenta orb pods on the front left and front right, small glowing eye slits, barnacles, brass pipes, dripping rust streaks", 'boss')
add('warden', ('w', 7.2), 32000, 2048, "Gigantic evil walking furnace fortress seen from the front: wide blackened iron and olive armoured hull on four thick short mechanical legs, one enormous central cannon barrel with glowing orange muzzle, two tall smokestacks, glowing furnace grills left and right, chains, gears, rivets, heavy soot", 'boss')
add('prism', ('h', 6.0), 20000, 2048, "Gigantic evil crystal guardian seen from the front: huge tall faceted ice-blue and violet crystal core with bright inner light, a heavy dark gunmetal ring around its waist with a big glowing magenta lens, eight long sharp crystal blades floating out radially like a star, dark mechanical clamps", 'boss')
add('talon', ('w', 6.0), 26000, 2048, "elite villain ace starfighter, glossy dark scarlet red and black armour with gold trim, long sharp needle nose, two big forward-swept scythe-shaped wings like bird talons, four narrow engines, narrow glowing red cockpit slit, sharp tail fins, battle scratches", 'stand')
add('queen', ('w', 15.0), 44000, 2048, "Colossal evil space carrier flagship seen from the front, very wide: dark slate-blue armoured wedge hull with layered decks, a crown-like golden command tower in the middle, a row of seven glowing magenta hangar bays across the front, hundreds of tiny lit windows, gun turrets, antennae, pipes, engine blocks at both ends", 'boss')
add('wyrmhead', ('w', 3.4), 24000, 2048, "Head of a gigantic mechanical space serpent dragon seen from the front: deep indigo blue overlapping armour scales with purple metallic sheen, wide open jaws with rows of steel teeth, a glowing magenta plasma orb deep inside the throat, small glowing magenta eyes, swept-back blade horns and spines", 'boss')
add('wyrmseg', ('w', 2.6), 7000, 1024, "One body segment of a mechanical space serpent seen from the front, exactly round like a thick ring drum: deep indigo blue overlapping armour scale plates around it, dark gunmetal core disc with cables, one blade spine on top and small fins left and right, glowing magenta seams", 'craft')
add('crown', ('w', 6.4), 34000, 2048, "", 'boss')                    # body only, from the original boss painting
add('crownclaw', ('h', 4.2), 16000, 1024, "One single giant mechanical claw arm standing upright, seen from the front: thick round gunmetal shoulder joint at the bottom, segmented dark steel forearm with pistons and cables, golden brass elbow, and at the top a big three-fingered pincer claw of worn gold and grey armour plates, open", 'craft')

# ---------------------------------------------------------------- things to fly past
add('rock1', ('m', 2.1), 3800, 1024, "One single asteroid boulder, chunky irregular brown-grey space rock with craters, sharp facets and a few small glinting amber ore veins", 'nature')
add('rock2', ('m', 2.1), 3800, 1024, "One single long potato-shaped asteroid, dark purple-grey space rock with deep craters, cracks and small embedded ice-blue crystals", 'nature')
add('rock3', ('m', 3.9), 5200, 1024, "One single huge asteroid with an old mining outpost bolted on: rust-orange scaffold platform, small cozy lit windows, pipes and a radio dish on chunky brown-grey cratered rock", 'nature')
add('spire1', ('h', 4.6), 7000, 1024, "One tall narrow natural rock pillar of layered red-orange desert sandstone, flat top, strong horizontal strata, chunky facets, a few bolted steel braces and one small warm lamp", 'nature')
add('spire2', ('h', 4.6), 7000, 1024, "One tall narrow dark metal pylon tower, blackened iron with rust, bolted ribs, pipes, glowing orange vents, heavy industrial foundry support column, square cross-section", 'craft2')
add('spire3', ('h', 4.6), 7000, 1024, "One tall narrow sea stack rock pillar, cool grey-blue slate stone, wet dark base with green seaweed and white barnacles, a bolted ladder and one small warm lamp near the top", 'nature')
add('cliff1', ('w', 11.0), 9000, 2048, "One wide massive desert canyon cliff wall section, layered red-orange sandstone mesa with strong horizontal strata, deep vertical cracks, ledges, rubble at the foot, flat top", 'nature')
add('cliff2', ('w', 11.0), 9000, 2048, "One wide massive canyon cliff wall section of red-orange sandstone with a cozy little sci-fi mining outpost built into the ledges: steel balconies, pipes, warm lit round windows, striped awning, small antenna", 'nature')
add('cliffsea', ('w', 11.0), 9000, 2048, "One wide massive coastal cliff section of cool grey-blue slate stone, layered facets, wet dark waterline with moss, patches of green grass on top", 'nature')
add('cliffslag', ('w', 11.0), 9000, 2048, "One wide massive wall section of a volcanic foundry: black basalt rock with thick rusty pipes, riveted iron plates, glowing orange furnace grills and thin glowing lava cracks", 'nature')
add('outpost', ('w', 5.0), 11000, 1024, "Cozy little sci-fi frontier outpost building seen from the front: round-cornered cream and orange habitat modules stacked on steel stilts, warm lit round windows, striped awning, radio dish, water tank, laundry line, pipes and crates", 'craft2')
add('gunplat', ('w', 5.0), 10000, 1024, "Sea fort platform seen from the front: round rusty steel deck on thick concrete legs, small lighthouse tower with warm lamp, two anti-air cannons, ladders, crates, barnacles at the waterline", 'craft2')
add('furnace', ('w', 6.0), 11000, 1024, "Gigantic sci-fi blast furnace tower seen from the front: round riveted black iron body, glowing orange mouth, big pipes curving around, catwalks with railings, two smokestacks, warning stripes", 'craft2')
add('wreck', ('d', 8.0), 11000, 1024, "Broken wreck of a cream and orange space freighter drifting in space, seen from the side: torn open hull, exposed ribs, bent plates, dangling cables, one flickering warm window, scorch marks", 'craft2')
add('cruiser', ('d', 14.0), 13000, 1024, "Evil armada space cruiser seen from the front three quarters: long dark slate-blue armoured hull, layered decks, crimson stripe, rows of tiny lit windows, gun turrets, glowing magenta engine slits", 'craft2')

BY = {c['id']: c for c in C}
IDS = [c['id'] for c in C]
