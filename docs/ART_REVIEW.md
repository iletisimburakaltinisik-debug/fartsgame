# Art Review 1 (art director)

Screenshots: viewer units/buildings galleries and `index.html?auto=orc,human&seconds=120&aivsai=1`. Neither viewer nor game use `src/art` yet, so colours below are judged against the Bible. No elevation is visible yet in the game (flat map).

## Scene / lighting (setupScene fixes)
1. [engineer][rigger] Replace the ad-hoc lights and background in both game and viewer with `setupScene(scene, renderer, { quality })` and call `update(cameraTarget)` each frame. Current look is a flat desaturated olive (about #4a5a35) grass with a navy-grey sky and black-ish shadows; setupScene gives ACES tone mapping at exposure 1.1, warm sun ffe2a8 at 3.1, sky/ground hemisphere 8cc8ff/d8a860, violet fill and a gradient sky. Set camera far >= 700 (sky dome radius 600).
2. [rigger] Viewer ground and grid: grid lines too faint/dark and ground colour is dim olive; use TERRAIN.grassLow 4fc23a and `PALETTES` backdrop; the viewer sky is a dark navy slab. Viewer must use setupScene so models are judged under the real light.
3. [rigger] Viewer errors at the bottom: `buildUnitModel: unknown unit` for human_hero, orc_hero, undead_hero, neutral_bandit/ogre/golem (modeler wave B, expected). Make the gallery skip them gracefully and keep labels readable (labels overlap: human_archer/human_mage; increase unit spacing to 3 m or stagger rows).
4. [engineer] Terrain colour: game grass is washed yellow-grey (about #9aa878). Use TERRAIN.levels[level].grass (4fc23a / 8ad03a / c8d44a) with per-vertex +/-6% noise, dirt patches b07838 around buildings, and height tint. Add the cliff-face colour ramp (6b4a3a to 3f2a28) and 0.35 m rim in `levels[n].rim`.
5. [engineer] HUD: brown panel works but is dull; apply `applyUITheme` and swap gold to ffd54a, panel gradient 5a3f24 to 2c1d10, text fff3d0. Minimap grass should use the band colours and show cliffs as dark lines. Info panel empty state is fine but text colour d8c8a0 is too dim.
6. [engineer] Shadows are heavy black blobs and hard; setupScene gives soft PCF with violet fill, so shadow darkness reads at about 65% instead of 90%.

## Units (viewer)
7. [modeler] All units read too small and low-contrast at iso zoom: team colour (blue patch) is only a small belt/cape piece. Make team colour cover at least 30% of each humanoid's visible surface: tabard/robe/cape, shoulder cloth, shield face; orcs: big loincloth + shoulder banner + stripes.
8. [modeler] Palette: orc skin is a muddy olive green; use PALETTES.orc.skin 5fc02a (shade 3f8f1c), red-orange cloth c8421f/d2552a, bone/tusks fff0c8. Undead are almost black (3a3a4a); lift to skin f2eed6 bone, robes 7a2fd0 on 2a1850, glow 5dffa8. Humans: tabard 2f6fe0 + white e8eef8 + gold ffc83a trim.
9. [rigger] orc_brute and other `bulky` orcs look like normal humans with a green tint. Apply the Bible stocky multipliers in RIG_PROPORTIONS.humanoid.bulky: torsoWidth 0.25 to 0.39 (x1.55), torsoDepth 0.15 to 0.20, shoulderWidth 0.31 to 0.46, upperLeg 0.205 to 0.15, lowerLeg 0.19 to 0.133, hipWidth 0.13 to 0.195, neckLength 0.03 to 0.015, headSize 0.135 to 0.105 (re-normalised to 2.0 m total; legs become short, torso dominant), upperArm 0.19, lowerArm 0.17 to 0.21 (the rig will normalise, so keep arm radius in models).
10. [modeler] Orc arms: forearm radius to about 0.20 m (x2.1), fist 0.22 m, upper arm radius 0.15 m; arms reach the knees. Head small (0.78x) with forward jut 0.08 m and tusks 0.10 m long, ivory fff0c8. Add spiked shoulder pad on brute, hunch.
11. [animator] Orcs walk like humans. Implement the waddle: pelvis roll +/-9 deg, counter-roll +/-6 deg, bounce 0.05 m at double stride frequency, feet 0.18 m wider, arm swing +/-45 deg, stride 0.85 s, head bob. Undead: jerky (stepped timing, head twitch). See Bible section 4.
12. [modeler] Wolf rider: grey wolf blanket blue only; make wolf warmer brown-grey 8a7a6a with a bright team saddle cloth. Human knight caparison is good (large team area) - keep as the benchmark.
13. [modeler] Casters need brighter glow: crystal/orb materials via makeMaterial(c,'glow'), orb 0.14 m radius minimum so it reads from RTS camera. Orc shaman orb currently small.
14. [modeler] Heroes (not built yet): 1.15x height, gold trim on all pieces, coloured aura ring (faction glow, radius 1.1 m), shoulders x1.1, weapon x1.3.

## Buildings (viewer)
15. [modeler] Undead buildings are near-black purple (about #1c1830) with tiny blue banners: lighten stone to 4a4560 with vivid purple 7a2fd0 roofs, bone ivory f2eed6 trims and green glow windows 5dffa8; team colour banners at least 15% area.
16. [modeler] Human hall is grey stone with small blue accents; use stone dcd6c8, roofs 2b6fd8, gold ffc83a finials, bigger team banners. Orc buildings: all brown; add red-orange c8421f hide panels, yellow bone/skull accents ffd23a and green flags; make orc_hall roof a visible slab with spikes (currently a flat brown box).
17. [modeler] Buildings sit flat and blend with the ground in colour (brown on olive). Add a darker or lighter foot ring (dirt b07838 patch, 0.4 m larger than footprint) so every building has a clear base; keep within the footprint per engineer note.
18. [modeler] Farm/tower/farm silhouettes are tiny against the hall: scale heights per footprint (hall 8.7 m is right; tower 2x2 should be at least 5 m, farm 3 m).

## Game
19. [engineer] Selection and health bars: green bar is fine; add team-colour ground ring under selected units (bright, 2.5 px), gold ring for heroes. Units overlap into a green/blue blob (right-hand cluster): enforce separation radius.
20. [engineer] Trees: leaves are grey-green low-poly (about #5a7a58 facets). Use TERRAIN.treeLeaf (2faa3a 1f8a38 6ac83a 3a9a50), trunk 7a4a24, per-instance tint +/-5%, sunlit top faces. Rocks 9a96a8 with warm rim. Gold mine highlight ffcc20 with a glow.
21. [engineer] Map edge shows a flat black void at left; fill with fog colour bfe2ff beyond the map or a darker cliff border ring (cliffDark 3f2a28) with trees.
22. [engineer] Elevation: when plateaus land, shade each band with TERRAIN.levels, add the rim line and dark cliff faces, and ramps ramp c8944a so heights read at iso zoom; check at camera distance max.
