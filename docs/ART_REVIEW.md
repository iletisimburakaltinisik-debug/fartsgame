# Art Review 4 (Phase 6 wave C, art director)

Screens: game (orc/undead, human/orc, undead/human; high + low; fog=0 cliff cams), viewer close-ups (human_knight, orc_wolfrider, undead_rider, undead_hero, human_hero; walk/run), vfx.html (heal, mana, fireball impact). Sizes: S < 1 h, M < half day, L > half day.

## Fixed by [art] in this pass (verified by screenshot, check 168/0)
- Low quality no longer kills shadows: `setupScene` keeps shadows on every level (high 2048 PCFSoft range 48, medium 1536, low 1024 PCF range 36). Pass `{shadows:false}` to opt out. The engineer should stop treating low as "no shadows" in the pause-menu text.
- Grass texture read as combed fur (110x40 blade streaks, +-30% brightness): blades now 25% weight, tufts 75%, brightness swing +-14%, grass normal bump 2.5 -> 1.2. Meadow is calm and clean at RTS zoom.
- Fur bump 2.8 -> 1.6, fabric bump 3.2 -> 1.8, KINDS bump grass 0.4 / fur 0.5 / cloth 0.55.
- `glow` kind: pale glow colours (lightness > 0.55) get emissive x0.8 / x0.55 so bloom no longer burns them to white.

## Top issues, prioritised

1. [modeler B][M] undead_rider / orc_wolfrider / human_knight: rider foot is not tied to the stirrup. Knight: the grey boot sits 0.25 m BELOW the caparison hem; wolfrider: a detached brown boot block hangs 0.5 m under the wolf belly (z behind the shoulder). Place the rider foot at the mount's flank: foot y = saddle y - 0.55 (horse) / -0.38 (wolf), x = +-0.30 / +-0.26, boot length 0.28 so it ends 0.08 above the caparison hem; tuck knee 25 deg forward. Shorten rider shin 15%.
2. [engineer][S] Cliff wall UVs smear: scenery.js `putC` uses u=(x+z)/M*0.7 (diagonal sum stretches on both axis walls) and v=y/M*1.4. Use u = (wall runs along x ? x : z)/M, v = y/M (equal scale, 1 repeat per 4 m), plus a per-wall random offset; or triplanar. Also the cliff face reads brown-red 5a2a20 with a yellow rim stripe; set rim to a lighter rock 9a8a78, not the yellow-green.
3. [engineer][S] Black rectangle over the enemy tower (g1 top right, orc view): not reproducible with a plain camera, likely the tower's health-bar/selection quad or a shadow-camera far plane clipping (sun.shadow.camera far = 234 but range +-48 clips at map edge). Check `visible=false` fog quads and bar sprites for depthTest; ensure bars use dark #1a1a1a only behind a filled bar, never alone.
4. [engineer][S] Fog of war with `fog=0` is fine, but with fog on the explored/unexplored edge is a hard black jagged blob (g2). Blur the mask edge 1.5 cells and use unexplored colour #101a2a (dark blue) not #000 so cliffs and forests still read.
5. [vfx][S] Pale-green heal/mana vanish on grass (hue same as ground, additive). heal: core #ffe9a0 (warm gold-white) with crosses #ff7ab8-tinted rim, add a normal-blended dark ring #0c5a2a at 35% under the additive ring. mana: #3a8aff saturated blue core, ring #1a3cff at 60%, sparkle white. Alpha floor 0.55 for ground rings; size x1.3.
6. [modeler B][S] undead_hero eye flames are 3 pale spikes per eye (0.8*hs tall, radius 0.075*hs, colour near white e8fff0). Make them 2 teardrops 0.38*hs tall, max radius 0.11*hs at t=0.3, colour 3aff8a with core 9affc0 (not white), plus a 0.05*hs lean. The crown spikes (9, 0.5-0.8*hs, the same ivory as skin) also fight the flames; keep 7 spikes max 0.55*hs.
7. [modeler A][M] orc_wolfrider rider reads as a mess: arms are two vertical green pillars ending in spiked pauldrons above the head line. Pauldron size 0.34 -> 0.24 m, rest the forearms forward on the wolf neck (elbow angle 70 deg, hands at y = wolf withers + 0.05), reduce arm thickness x1.8 -> x1.4 for riders, otherwise it looks like three heads.
8. [modeler B][M] Fur and horse skin read as cobble/pebbles at RTS-close zoom (wolf, knight horse, cloth caparison moire). In models `vcMaterial('fur')` use repeat 3 -> 1.2 for horse/wolf body and normalScale 0.35; caparison cloth repeat 6 -> 2.5, normalScale 0.3 (weave aliasing). Horse white 'e8e0d0' should be warmer with grey dapples via vertex colour.
9. [modeler B][S] undead_rider is dark and tiny: rider torso 0b0a1e on a bone horse, only the ghost-green mane gives colour. Raise armour to 3a2f66 purple, add team-colour barding covering 40% of the horse side (currently ragged blue strips), scale rider 1.1.
10. [animator][S] Riders: undead_rider run has the horse legs scissoring through the ribcage; keep rib bones at y >= 0.9 m, limit foreleg lift to 0.35 m. Wolf run: front paws clip the ground plane (y -0.05) at touchdown; raise root 0.04 m in run.
11. [buildings][M] Orc buildings (g1) are 100% red thatch + brown base: hut roof 8a3a22 vs ground has no value separation from the red/brown dirt yard. Raise thatch to c4562a, add a team banner 0.7 x 1.1 m on each hut front, and a stone footing ring 0.15 m high 7a7468.
12. [buildings][S] Human tower/hall (g2) are strong. Farm thatch is pure yellow f2c230 and flat; shade the roof tiles 0.85/1.0 alternating rows and add a darker ridge 0.1 m.
13. [engineer][S] Trees: the leaf texture shows fur-like fuzz at cam dist 16 (c1). Use `makeMaterial(.., 'bark')` for trunks only and leaf material with `textured:false`, roughness 0.8, or raise leaf repeat to 0.5 so clumps stay big.
14. [engineer][M] Terrain skirt/edge: grass blends to darker flat green at the right of c2; the dirt yard patch has a hard rectangle edge (top of c2). Blend dirt with smoothstep over 3 cells and add noise.
15. [rigger][S] Viewer default cam is too far for close-ups (units fill 15% of frame); add `cam=close` preset (dist 5 for 1.8 m units, 8 for mounted) and `bg=grey` so grass colour does not mask green units.
16. [vfx][S] fireball_impact at t=0.5 is almost invisible (a few specks). Hold the flash 0.2 s, add an orange #ff8a1a ring decal radius 1.2 m, and keep a 0.5 s ember tail.
17. [art][S, next] Add `makeMaterial(..., {triplanar:true})` helper for terrain walls once the engineer switches (needs the engineer's material clone to preserve onBeforeCompile).

## Verdict
Characters read well in silhouette and detail (human hero, undead hero, knight armour are the best). The weakest areas are the mounts and riders (1, 7, 8, 9, 10), cliff texture (2) and ground VFX contrast (5, 16).
