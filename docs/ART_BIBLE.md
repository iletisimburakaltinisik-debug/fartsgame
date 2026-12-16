# Bannerfall Art Bible v3 (art director)

> v3 (Phase 7) adds section 9 (painterly colour, fog, grade) which OVERRIDES the colours in sections 2, 5 and 6 and the grade/fog numbers anywhere else. v2 (Phase 6) replaces the low-poly rules: see section 0. Sections 1-8 (palettes, proportions, animation, terrain, lighting, UI) remain valid except where section 0 overrides them (flat shading, no textures, polygon budgets).

Code lives in `src/art/index.js` (PALETTES, TEAM_COLORS_VIVID, TERRAIN, UI_THEME, LIGHTING, setupScene, makeMaterial, applyUITheme). Hex values below match the code; import them, do not retype.

## 0. Phase 6 style: detailed, smooth, stylised high fantasy
No polygon men. Hand-painted-feeling, rounded, richly layered characters lit with soft AO. Palettes stay vivid; the surface gets detail.

**Geometry**
* No visible facets: `flatShading: false`, smooth normals everywhere, hard edges only via bevels (armour plates, blades, crenellations).
* Segment counts: limb/torso lathe or capsule 16-24 radial x 8-12 rings per bone span; head sphere 32x24; hands 12x8 per finger-block (mitten + thumb); weapon shafts 10-12 radial; blades have a 0.01 m bevel; round shields 32 radial; buildings: towers 24 radial, arches 16 segments, roof tiles as displaced strips, not boxes.
* Budgets: unit 6-12k tris (hero 14k, mount 10k), <= 6 draw calls (merge per material); building 15-30k tris, <= 12 draw calls; prop (tree/rock) <= 1.5k tris, one mesh per part (instanced by the game). Ground-level LODs are the engineer's call.
* Silhouette first: proportions of sections 3 stay (orc x1.55 torso etc.), but add secondary forms: brow ridge, cheek, jaw, shoulder pads, belt, bracers, boots with cuffs, cloth folds as sculpted bumps (displace 0.01-0.03 m).

**Faces** (every humanoid, readable at close zoom): eyes = white sclera sphere r 0.018 + coloured iris + black pupil + tiny specular (glow kind for undead/casters); brows = 2 bevelled capsules angled by mood (orc 25 deg angry, human 8 deg, undead none/sunken sockets); nose wedge or snout; mouth line with lip ridge; orc lower tusks 0.10 m + teeth row; undead skull with jaw (`jaw` bone), exposed teeth, empty sockets with ghost-green glow r 0.02. Eye distance = 0.38 x head width. Ears: human round, orc long pointed 0.12 m.

**Layering** (inner to outer, each its own thin shell 0.01-0.03 m off the one below, skinned): skin -> undercloth (tunic/loincloth) -> armour/leather -> belt, straps, pouches -> tabard/cape/robe (team colour, uses cape_/tabard_ bones) -> trim and gold accents -> worn props. Team colour only on the outermost cloth layer (>= 20% of visible surface).

**Material kinds and maps** (`makeMaterial(color, kind, opts)`, textures from `getTexture(kind)`; every map is a procedural 256-512 px tileable DataTexture, with `_normal` and `_rough`):
| kind | maps | roughness / metalness | use |
|---|---|---|---|
| matte | noise | 0.85 / 0 | generic painted surfaces |
| cloth | fabric (28 threads per tile) + sheen | 0.95 / 0 | tabards, robes, capes, banners |
| leather | leather grain | 0.62 / 0 | belts, boots, straps, jerkins |
| metal | brushed + scratches, clearcoat 0.35 | 0.34 / 0.85 | armour, blades (physical) |
| skin | pores + blotches, sheen | 0.62 / 0 | faces, hands, orc/neutral skin |
| bone | cracked ivory, emissive 0.1 | 0.6 / 0 | skeletons, tusks, skulls |
| fur | strands | 0.92 / 0 | wolves, pelts, beards |
| stone | staggered blocks | 0.92 / 0 | walls, towers |
| wood | planks with rings | 0.82 / 0 | beams, shields, staffs, crates |
| bark | ridged furrows | 0.95 / 0 | tree trunks |
| grass / dirt / rock | blades / pebbles / strata + cracks | 0.9-0.96 / 0 | terrain, cliffs, rock props |
| glow | none, emissive 2.2 (above bloom threshold) | 0.4 / 0 | eyes, crystals, runes, orbs |
| gem | clearcoat 1.0, emissive 0.6 | 0.12 / 0 | jewels, potions (physical) |
`opts.repeat` sets tiling: 1-2 on units (UV 0..1 over a limb), 3-6 on buildings, 8+ on terrain. Colour maps are near-neutral luminance multipliers, so the palette colour stays true; never tint colours to fake detail. Keep UVs on custom geometry (cylindrical/box mapped); parts without UVs just look slightly flatter.

**Wear and storytelling**: metal gets darker vertex-colour edges (-15% in crevices) and rust/orange on orc and undead metal; cloth fades toward the hem (-12%) and gets dirt on the lower 20%; leather darkens at straps; stone gets moss (62b83a) on the lowest and top faces of neutral/orc buildings; wood is weathered at the ends. Faction wear: human clean and polished, orc battered and patched, undead corroded and torn. Every unit has >= 3 distinct materials.

**Lighting and post** (src/art/postfx.js): sun + hemi + fill as section 6, then ambient occlusion (GTAO, radius 1.3 m) grounds feet, armour layers and wall bases; bloom (threshold 1.35, strength 0.7) only fires on emissive `glow` and gems, so keep ordinary surfaces below 1.2 linear and give magic >= 2.0 emissive; colour grade: saturation x1.12, contrast x1.06, cool shadows / warm highlights, 28% vignette; SMAA. Quality: high = AO 16 samples + bloom + SMAA; medium = AO 8 samples + bloom + SMAA; low = none of them, 4x MSAA only.

**Do / Don't (v2)**: Do round every silhouette, add a face, layer cloth over armour over skin, use roughness variation, keep AO-friendly gaps (arms 0.02 m off the torso). Don't: use flat shading, leave a unit single-material, put emissive >1 on anything that is not magic (it will bloom), use thin 1-pixel details that shimmer at RTS zoom (min feature 0.02 m), or exceed the budgets.


## 1. Identity
Cheerful, saturated, hand-painted-feeling high fantasy. Chunky exaggerated shapes, flat-shaded low poly, warm gold sun + cool sky fill, tinted (violet-blue) shadows, never black or grey mud. Readable at RTS zoom: silhouette first, then team colour, then detail.

Palette rule: each faction owns one hue family. Human = blue/white/gold. Orc = green skin + red-orange + brown leather + yellow bone. Undead = ivory bone + vivid purple + ghost green. Neutral = orange/brown/moss.

## 2. Faction palettes (PALETTES.<f>)
| key | human | orc | undead | neutral |
|---|---|---|---|---|
| primary | e8eef8 | c8421f | 7a2fd0 | d9822b |
| secondary | 2f6fe0 | 6a4126 | 2a1850 | 7a4a2a |
| accent | ffc83a | ffd23a | 58ffb0 | ffe14a |
| skin | f2b88a | 5fc02a (skinDark 3f8f1c, tusk fff0c8) | f2eed6 (boneDark c8c0a0) | d8a070 |
| metal | c9d4e6 | 8e8a96 | 7d8296 | 9a9aa6 |
| wood | 9a6a3a | 8a5528 | 4a3a52 | 80522a |
| cloth | 3a78e8 | d2552a | 5a2aa8 | b8742e |
| glow | ffa030 | 45c8ff | 5dffa8 | ff6a2a |
| leather | 9b5f2c | 7a4a24 | 3a2a48 | 6a4020 |
| roof | 2b6fd8 | 9a3a1c | 3a1c70 | 7a4a2a |
| stone | dcd6c8 | 9b8a72 | 4a4560 | 8a8f86 |

Team colours (TEAM_COLORS_VIVID): 1f6bff blue, ff2a2a red, 22d040 green, ffd014 yellow, then b040ff, 20e0e0, ff7a10, ff5ac8. Team colour must cover a LARGE area: tabard/robe/cape/caparison, banners, roof strips, wolf-rider blanket, shield face. Never tint the whole unit; keep skin and metal true. Avoid team green on orcs: put orc team colour on a big loincloth/shoulder banner plus war-paint stripes; orcs keep green skin only.

Material kinds (makeMaterial): matte r.85; metal r.32 m.75; cloth r.95; skin r.7; glow emissive 1.0 (use for eyes, crystals, runes, magic orbs); bone r.6 + faint emissive 0.12 (keeps bone bright in shade); stone r.95; wood r.9. All flat-shaded and shared (userData.shared). Use vertex-colour gradients: lighten top faces ~+12% and darken bottoms ~-15% toward violet (not grey) for painted look.

## 3. Proportions (multipliers on the rigger's `normal` build unless stated)
Human `normal`: baseline. Upright, shoulders square, head 1.0, hands 1.0.

Orc `bulky` (STOCKY + COMIC, apply to RIG_PROPORTIONS.humanoid.bulky then re-normalise to height 2.0 m; the rig scales to total height so keep ratios):
* torso width x1.55 and depth x1.35 vs normal; chest barrel-shaped, belly slightly forward
* legs: upperLeg x0.72, lowerLeg x0.70 (short), hipWidth x1.5 so legs stand wide and bowed (rest knees ~6 deg out)
* neck: x0.5 (almost none); head small: headSize x0.78, jutting forward 0.08 m, lower jaw + tusks (tusk length 0.10 m, thickness 0.03)
* upperArm length x1.0 but radius x1.8; lowerArm length x1.25 and radius x2.1 (HUGE forearms); hand/fist x1.9 (about 0.22 m fist). Arms hang to the knees.
* shoulderWidth x1.5; shoulder pads/spikes extra +0.1 m
* posture: spine tilted forward ~10 deg at rest (hunch), brute 5 deg, shaman 18 deg.
* heights: worker 1.7 m, thrower 1.85 m, brute/shaman 2.0 m, hero 2.3 m (1.15x). Orc silhouette must be as wide as it is tall at the shoulders (width : height about 0.55).
Undead `thin`: limbs radius x0.6, ribcage visible, skull x1.1, spikes (shoulder spurs 0.18 m, crown tines), rusty edges. Pointy, angular, narrow.
Heroes: height x1.15 (contract), PLUS shoulders x1.1, weapon x1.3, gold accent trim on all, a coloured ground ring (hero aura) radius 1.1 m in faction glow colour at 35% opacity, emissive eyes. Hero names glow: human ffe070, orc ff7a30, undead 5dffa8.
Neutral creeps: ogre 1.5x (pot belly x1.6 forward, one eye 1.5x bigger), golem 1.3x with moss 62b83a patches and glowing crystal core ff6a2a, bandit like human with brown/orange only, no blue.
Buildings: roof colour from palette roof, team colour on banners/trim (>=15% of visible surface), height variation mandatory; chunky exaggerated rooflines, slight random lean on orc buildings, symmetric on human, spikes on undead.

## 4. Animation personality
* Human: disciplined. Upright torso, symmetric 1.0 s stride, minimal sway (2 deg), sharp attack with brief anticipation, shield up on idle.
* Orc: comic waddle. Wide stance (feet +0.18 m outside hips), pelvis roll +/-9 deg side to side per step, upper body counter-roll +/-6 deg, bounce +0.05 m per footfall (double frequency of stride), head bobbing forward-back 4 deg, arms swing HEAVILY (+/-45 deg) with knuckles nearly dragging, slight toe-out. Stride 0.85 s (shorter, quicker steps than human). Attacks: big windup (lean back 20 deg, hold 0.15 s) then slam with squash on landing; idle: breathing belly heave, arms swing slowly, occasional scratch/chest-thump. Death: dramatic flop.
* Undead: jerky. Stepped/snappy interpolation, 6-8 deg random-looking head twitch, stiff knees, arms barely swing, shuffle with drag; idle sway slowly and lag-behind jaw. Casters hover glow pulse.
* Heroes: calmer, bigger movement amplitude x1.15, level-up clip: raise weapon, golden burst (engineer spawns particle ring), 1.2 s.
* Mounts: horse elegant gallop, wolf low scrambling with ears back.

## 5. Terrain bands (TERRAIN)
Level height ~2 m. Each level has its own grass tint and a lighter rim along cliff tops so heights read in a top-down RTS view.
| level | grass | alt patch | cliff face | rim |
|---|---|---|---|---|
| 0 low | 4fc23a | 3aa832 | 6b4a3a | 9cdc5a |
| 1 mid | 8ad03a | 72bc34 | 7a5238 | d4e868 |
| 2 high | c8d44a | b4c240 | 8a5a3a | fff0a0 |
Cliff face: vertical dark warm rock, lerp 6b4a3a at the top to 3f2a28 at the base (cliffDark), banded with horizontal strata (alternate 8% lightness). Cliff top rim 0.35 m wide in `rim` colour (cliffTop a88a60 on rock props). Ramps: ramp c8944a (warm dirt path) with grass blended at the edges. Also dirt b07838, road d2a45a, sand f0d080, water 22a8ff (deep 1560c8, foam d8f4ff), forest floor 2f8a2a, blight (undead ground) 6a3a9a. Add height tint: +12% lightness per 2 m. Vertex colour noise +/-6% hue-preserving so no flat fields. Trees: leaf 2faa3a 1f8a38 6ac83a 3a9a50, trunk 7a4a24. Rocks 9a96a8. Gold ore ffcc20 with glow.

## 6. Lighting (LIGHTING, setupScene)
* Tone mapping ACESFilmic, exposure 1.1, sRGB output.
* Sun ffe2a8, intensity 3.1, direction (-0.55, 1.0, 0.45) normalised, distance 90 m, soft PCF shadows 2048 (1024 low), ortho half-extent 48 m, bias -0.0004, normalBias 0.04, re-centred on camera target each frame (snapped to 4 m grid).
* Hemisphere sky 8cc8ff / ground d8a860, intensity 1.15.
* Fill directional 5a50a0 (violet) 0.55 from the opposite side, no shadows: keeps shadows blue-purple.
* Fog linear bfe2ff, near 90 far 330 (engineer: camera far must be >= 700 for the sky dome radius 600; sky follows the target).
* Sky gradient dome: top 2f86ee, mid 7cc4ff, horizon dff2ff.
* Magic lights: glow materials only; at most 6 point lights alive (hero auras, spells), warm for human, cyan for orc, green for undead.

## 7. UI theme (UI_THEME CSS variables; call applyUITheme(document.documentElement))
Carved warm wood panels (5a3f24 to 2c1d10) with gold (ffd54a, edge d8982a) borders, cream text fff3d0. Bars: hp 3cdc3c / ffd020 / ff3030, mana 3a9aff, xp c060ff. Resources: wood 6ad040, gold ffd54a, food ff9a3a. Faction accents: human 3a7aff, orc ff5a20, undead 9a4aff, neutral e0902a. Hero frame glows ffe070. Font Trebuchet MS stack. Rounded 4 px corners, 2 px borders, inner dark shadow; icons coloured, never grey. Selection rings use the team colour (2.5 px, bright), hero rings gold.

## 8. Do / Don't
Do: use makeMaterial + PALETTES; saturated mid-tones; strong value contrast between unit and terrain (units lighter or more saturated than grass); big team-colour areas; exaggerate hands, heads, weapons; rim-light via emissive on bone/glow; vary colour per instance by +/-5%.
Don't: pure black or grey (min value 0x201830 violet-black); desaturated browns for everything; thin weapons (min 0.06 m); team colour identical to grass green on a green orc (use red/blue/yellow first for orcs); copy any existing game's designs; textures; point-light spam; scale units non-uniformly at runtime.


## 9. Phase 7: painterly colour, atmosphere, grade (v3)

Look reference: a big painterly fantasy MOBA (warm golden key, cool teal/violet shadows, jewel-tone foliage, earthy saturated dirt, soft highlights, gentle sky-to-horizon haze). Everything original. Rule of thumb: warm light removes blue, so albedos are authored BLUER than they should look (grass hue 140-150 deg renders as hue ~125).

**Terrain colours (TERRAIN, hex sRGB)**: grass L0 `1a6642` / alt `145440`, L1 `288042` / `20703c`, L2 `3e8c40` / `347c3c`, grassDark `124c38` (was lime `4fc23a`/`7ad838`/`90dc3c`: forbidden now; never hue < 110 deg on grass). Cliff face L0 `7a4a36`, L1 `74432f`, L2 `683e2e`; cliff rim (golden stone) `d2b46c` / `e0c47a` / `ecd28a`; cliffDark `3c2430` (violet shadow), cliffTop `c09a62`. dirt `9a7038`, dirtDark `6e4a24`, road `c89050`, ramp `8a4c24`, forestFloor `1a5a32`, water `1fa4c8` / deep `14609e`, blight `5c3490`. treeLeaf `2a8a4a 1a6e46 44a050 2c8a5e` (teal-leaning; the engine mixes 45 % white into the normalised tint, so keep them saturated), trunk `7a4426`.

**Faction tweaks** (identity unchanged): human blue `2c66d4` / gold `f5be34` / roof `2860c4`; orc skin `58b030` (was neon `5fc02a`), skinDark `3a8222`, primary `c03c1c`; undead accent `4cf0b0`; neutral moss `4a9a3a`. Team colours (TEAM_COLORS_VIVID) unchanged so readability holds.

**Lighting (LIGHTING)**: sun `ffe0aa` x2.7 from (-0.55, 1.0, 0.45); hemisphere sky `86acea` / ground `c09a68` x1.2; violet-teal fill `5a5ab8` x0.7 (no shadows); exposure 1.0, ACES. Sky: top `3a76cc`, mid `82b0de`, horizon `c6d6de` (= fog colour), ground `a8b8a0`. scene.fog `c6d6de`, near 110 / far 360 (replaced by the atmosphere chunk when active).

**Atmosphere (createAtmosphere, src/art/atmosphere.js)**: a shared GLSL block replaces `fog_fragment` in every lit mesh material (Standard/Physical/Lambert/Phong/Toon, fog:true) through a chained `onBeforeCompile`; one set of shared uniforms, nothing global in THREE. Three terms:
1. distance fog: smoothstep(60 m, 280 m), eased, max opacity 0.88;
2. exponential height fog: density 0.026 /m at the base (10th percentile terrain height - 0.3 m), falls off with k = 4/12 m (about 2 % at 12 m above the base), integrated analytically along the view ray, opacity cap 0.48, +/-8 % slow breathing; low ground haze is multiplied by (0.86, 0.96, 1.10) = teal;
3. sun in-scatter: fog colour x (1.55, 1.12, 0.62) weighted by pow(dot(viewDir, sunDir), 5) * sunScatter 0.75 (golden glow toward the sun).
'low' quality = no patch (plain scene.fog). dispose() restores every material.

**Colour grade (postfx GRADES, linear HDR before tone mapping)**, order: exposure, gain/lift, gamma, split toning, contrast curve (pow around 0.18), saturation x vibrance, tinted vignette.
| key | default | undead_dusk | battle |
|---|---|---|---|
| lift (rgb) | .004 .008 .016 | .010 .010 .028 | .003 .005 .012 |
| gamma | 1 1 1.02 | .96 1 1.06 | 1 .99 1 |
| gain | 1.04 1 .95 | .92 .98 1.06 | 1.07 1 .92 |
| shadowTint | .90 1 1.14 | .86 .94 1.22 | .92 .98 1.10 |
| highlightTint | 1.10 1.03 .90 | .96 1.06 1.02 | 1.14 1.02 .84 |
| splitBalance | 0 | -0.2 | +0.15 |
| contrast (pivot .18) | 1.12 | 1.18 | 1.22 |
| saturation / vibrance | 1.10 / .30 | .92 / .25 | 1.18 / .35 |
| vignette (softness) | .30 (.65) | .48 (.60) | .40 (.60) |
| vignetteTint | .80 .86 1 | .70 .70 .95 | .82 .78 .92 |
| exposure | 1.0 | 0.92 | 1.02 |
Use: 'default' always; 'undead_dusk' inside undead blight zones (blend 2 s); 'battle' while a fight is on screen (blend 1.5 s in, 3 s out).

**Do (v3)**: keep grass jewel green and slightly darker than the buildings' stone so structures pop; warm only the highlights; let valleys and the map edge go teal. **Don't**: lime/yellow grass, black shadows, fog thicker than 0.5 on the play area at RTS zoom, additive VFX under heavy height fog without bloom headroom.

## Phase 7b addendum
- Canopy: `TERRAIN.treeLeaf` = jewel emerald, jade, teal-blue-green; autumn gold only as a rare accent (1 in 8). Canopy must read darker and bluer than the grass. The shipped lime comes from `src/models/props.js` GREENS and the scenery tint gate; see the requests in `docs/TEAM_NOTES.md`.
- `undead_dusk` grade: violet-teal shadows (shadowTint blue 1.36), sickly mids, saturation 0.80, vignette 0.72. Units stay readable at exposure 0.94.

## 10. Phase 8: day / night cycle (`createDayNight`, src/art/daynight.js)
Clock `t`: 0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk. `DAY_CYCLE` = 480 s, night 0.79 .. 0.21. Keys at t = 0, 0.17 night; 0.25 dawn; 0.34 .. 0.66 day; 0.75 dusk; 0.84, 1.0 night. Segments are smoothstep-eased; everything is a continuous function of t (no popping).

| key | sky top / mid / horizon | fog | hemi sky / ground x I | key light x I | look |
|---|---|---|---|---|---|
| day (= Phase 7) | 3a76cc / 82b0de / c6d6de | c6d6de | 86acea / c09a68 x 1.2 | sun ffe0aa x 2.7 | unchanged golden |
| dawn | 4a5ca8 / d890a8 / ffc088 | e8b4a0 | b4a8e0 / e0a47c x 1.15 | sun ffa860 x 3.2 | pink-gold, lavender shadows, low sun |
| dusk | 2c2a78 / a8407c / ff7a3a | c8786c | 8c80cc / b07044 x 1.1 | sun ff8438 x 3.4 | deep orange-magenta, plum shadows |
| night | 0b1440 / 18306e / 2e4c8e | 1e305e | 6a88e0 / 2c4078 x 1.15 | moon b8d0ff x 1.7 | cool blue, readable (about 35 % of day brightness) |

- **Sun path**: elevation = 8 deg + 47 deg * sin(2 pi (t - 0.25)) (noon 55 deg = the Phase 7 sun, dawn/dusk 8 deg, long shadows); azimuth turns 360 deg per cycle. Moon = antipode of the sun (rises as the sun sets, peak 39 deg at midnight). One DirectionalLight does both: the swap happens at sun elevation -3 deg where both intensities are exactly 0. Shadow light elevation is clamped to >= 11 deg (sun) / 16 deg (moon) so shadows stay inside the shadow camera. Moon shadows are softer (radius 3 -> 6, intensity 0.82).
- **Sky**: shader gradient (same as Phase 7 at noon), a sunrise/sunset band toward the sun (dawn ff a0 70, dusk ff5a30), HDR sun disc (r 1.6 deg, blooms), moon disc (r 2.6 deg, pale e6eeff with maria), stars = Points (1400 high, 700 medium, none on low), fade in below sun elevation +2 deg, full at -10 deg, twinkle.
- **Fog / atmosphere**: fog colour follows the key's `fog`; height-fog density 0.026 day, 0.028 dawn, 0.026 dusk, 0.030 night; the sun in-scatter tint is gold at dawn, deep orange at dusk, cool blue at night (the moon is the scatter source).
- **Grades** (`GRADES.dawn / dusk / night` in postfx.js): night = lift (0.010,0.018,0.046), gain (0.84,0.97,1.22), shadow tint blue 1.34, saturation 0.92, exposure 1.30, vignette 0.50. They are blended with the clock and applied as a LAYER (`postfx.setGradeMod`) on top of the situational grade, so `battle` and `undead_dusk` still work at night.
- **nightGlow** (0 by day, 1 at night): `1 - smoothstep(-6 deg, 10 deg, sun elevation)`, about 0.04 at the dusk peak, 0.75 at sunset. Windows, lanterns and braziers raise `emissiveIntensity` day -> night (x1.6 default, bloom threshold 1.35 makes them halo).
- **Do**: keep night readable (units and terrain separate at RTS zoom), keep shadows tinted (never black), keep team colours distinguishable under blue light. **Don't**: pitch black corners, pure-magenta terrain at dusk, grass shifting to grey at dawn.
