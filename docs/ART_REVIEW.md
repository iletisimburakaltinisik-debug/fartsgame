# Art Review 3 (final wave C, art director)

Screenshots: game (orc/undead AI 200 s, human/orc 60 s, low cam over cliffs), viewer galleries units/buildings/items, orc_hero and orc_brute walk close-ups.

## Fixed since Review 1 (done, do not redo)
Scene uses setupScene + sky/fog (1); viewer ground and lights (2); bright vivid grass bands (4); softer shadows (6); team colour area on units (7); orc/undead/human palettes (8); stocky orc rig + arms (9, 10); waddle (11); wolf rider (12); caster orbs (13); heroes with aura/gold (14); undead/human/orc buildings, foot rings (15-17); tree tints, selection rings, gold hero ring (20); elevation bands, rims, ramps (22); HUD theme applied (5).
Wave C [art] changes: plateau colours (see below), cliff/dirt/forest-floor colours, exposure 1.1 -> 1.0, sun 3.1 -> 2.8, heightTint 0.12 -> 0.04, HUD text-dim/line/panel brighter.

## Decision: pale-sand base plateaus
Not right. Cause: level-2 grass was c8d44a (golden) and then lerped up to 85% toward dirt b07838 across a 5-11 cell zone, then ACES lightened it to beige. Fix (done in src/art): level colours are now all green (L0 3fb83a, L1 7ad838, L2 90dc3c), TERRAIN.dirt is an olive-lime yard 8fa23a (reads as trampled meadow, not sand), exposure lowered. Bases stay clearly green and still lighter than the lowlands. Remaining engineer part is item 2.

## Fixed in wave D (art, verified by screenshot)
- [art][done] Ramps were pale sand: TERRAIN.ramp c8944a -> 7a3e1e (warm brown). In the cam=60,60,18 shot the ramp samples now sit at #5a5810 to #574f0f (dark olive-brown, was beige). Residual olive cast comes from scenery.js lerping ramp 75% over green; if it still reads yellow in-engine, the engineer can lower that lerp to 0.6.
- [art][done] Level-2 plateau green checked: samples in the cam shot are #1c9823 and #269e27 (shaded green), and the normal view shows lime-green plateau. No beige on level 2. Closed.

## Still hurts the look (priority order)
1. [engineer][S] Cliff walls smear: wall vertices share colours with the grass rim above, so a tan/yellow gradient runs down every cliff (very visible at cam=60,60,18). Paint the wall triangles per face (non-indexed, already) with flat `levels[n].cliff` (5a3a30..70483a) multiplied 0.8..1.0 by a height ramp, and only the top 0.35 m with `rim`. Do not blend across the wall.
2. [engineer][S] Dirt zone too big and strong: cap `dirtAmt` at 0.45 (was 0.85) and shrink the falloff radius 5..11 -> 4..8 cells, keeping the yard around the hall and mine only.
3. [engineer][S] Map-edge skirt is a flat forestFloor plane with a hard edge, reads as a flat green void (cam 100,100,40). Use 0x1c5a26 darker, extend the tree border to 3 rows, or fade with fog near 60..200 on the skirt material.
4. [rigger][S] orc_hero in the viewer shows two overlapping models/heads (doubled shoulder pads and helmets at `?unit=orc_hero`). Check the viewer adds the model twice or the hero is built with a duplicate rig; the game shows a single hero.
5. [modeler][M] Orc hero/brute readability at RTS zoom: team colour is only the loincloth and one shoulder; add a 0.5 x 0.6 m team banner/tabard front panel or paint both shoulder pads in team colour (area to >=25%). Weapon blades are near-black navy 1a1f3a; use steel c8d0e0 with a team-colour edge so the silhouette pops against dark forest.
6. [modeler][M] Undead buildings and units are dark and low value against dark green forest at distance (undead_hall dark body 3a3550). Raise stone to 5a5478 and add a glow window emissive 5dffa8 on all four sides; undead_farm and barracks purple is good, keep.
7. [modeler][S] Human footmen/workers: team blue 2f6fe0 is OK but the humans' white tabard barely visible; scale worker/swordsman tabard +30% width. Neutral golem is grey-beige (b8b09a) and blends with rocks: tint toward moss 7a9a5a with orange glow eyes.
8. [engineer][M] Unit cluster blobs: orc blobs of 6+ units overlap into one green mass (g1). Separation radius to 0.9 m for infantry and 1.4 m for heroes, plus selection ring outline 2 px dark under the team ring.
9. [engineer][S] Info panel empty state is large flat brown; add a subtle top inner highlight (--line c08a3a 1 px) and use `--text-dim` efc0b4 (now brighter); minimap grass is now green but forests are near-black (use forestFloor 24742c lightened 15% on the minimap only).
10. [animator][S] Orc waddle looks good in the walk close-up; idle weapon (brute axe) clips through the shoulder pad: lower hand_R by 4 cm in idle and rotate tilt 0.1 rad outward.
11. [rigger][S] Viewer unit gallery labels still overlap in the human cluster (human_archer/human_mage): spread to 3.2 m spacing or alternate label offsets.
12. [modeler][S] Items are tiny in the iso gallery (0.5 m); at RTS zoom scale ground items x1.6 and make the glint star 0.3 m so loot is findable.
13. [art][done-in-code, verify visually in engine] Tree leaf palette is fine; if forests still read too dark after the exposure change, raise TERRAIN.treeLeaf[1] 1f8a38 -> 2a9a40.
