---
name: rts-modeling
description: Modeler role for the Three.js RTS — builds procedural low-poly 3D models for the 15 units, 15 buildings, props and projectiles of the Human, Orc and Undead factions, bound to the rigger's skeletons. Use when creating or changing anything in src/models/.
---

# Modeling — src/models/

Load `rts-team-workflow` too. What to build is listed in `src/contracts.js`:
`UNIT_VISUALS`, `BUILDING_VISUALS`, `PROP_VISUALS`, `PROJECTILES`, `FACTIONS`
palettes, and the Models API section. Everything is generated in code.

## Deliverables

`src/models/index.js` exporting exactly: `buildUnitModel`, `buildBuildingModel`,
`buildPropModel`, `buildProjectileModel`, `disposeModel`. Suggested layout:

```
src/models/index.js
src/models/materials.js     cached materials: getMat(color, opts), team material cache
src/models/geo.js           primitive helpers (box, tapered limb, cone, lathe, low-poly rock)
src/models/units/human.js   units/orc.js   units/undead.js   units/parts.js (heads, weapons, shields)
src/models/buildings/*.js   src/models/props.js   src/models/projectiles.js
```

## Units

* Always start from the rig: `createRig(visual.rig, {build} | {mount, riderBuild})`
  from `src/rig/index.js`, then attach meshes to bones with `attachToBone`.
  This is **rigid skinning**: each body part is a mesh parented to the bone it
  moves with (upper arm mesh on `upperArm_L`, etc.). A limb mesh hangs from
  its bone origin downward along -Y by the bone length from `rig.dims`.
* Use `rig.dims` for every size (limb lengths, shoulder width…). Do not
  hard-code a height; the same code must work for normal/bulky/thin builds.
  If the rig module is not there yet, write against the contract and test once
  it appears.
* `UnitModel.root` is a Group containing `rig.root`. Fill `height`, `radius`
  (≈ half the shoulder width for infantry, ~0.9 for mounted), `strideSpeed`
  (talk to the animator via TEAM_NOTES; default 1.4 humanoid, 3.0 mounted),
  `attackStyle`, `projectileBone` ('hand_R' for throw, 'hand_L' for bows,
  `rider_hand_R` for riders).
* Weapons: in `hand_R` (pointing forward/down as held, blade up when arm
  hangs means blade along -Y… choose and document in TEAM_NOTES so the
  animator's swing reads well). Shields on `hand_L` or `lowerArm_L`. Bows in
  `hand_L`. Workers carry their `tool` in `hand_R`.
* Readable silhouettes at RTS zoom (camera ~25 m away, looking down 50°):
  exaggerate heads, weapons, shoulder pads, helmets. Team colour on a large
  visible area (tabard, cloak, caparison, banner, shoulder pad).
* Theme: high-fantasy medieval with wizards, classic-RTS mood (chunky
  proportions, big hands/shoulders/weapons, bright readable colours). Casters
  (Battle Mage, Storm Shaman, Necromancer) need a glowing staff tip
  (emissive) and a magical silhouette (hat/headdress/crown).
* Faction look: Humans — steel, blue/gold, tidy. Orcs — green skin, brown
  leather, red, bone spikes, chunky. Undead — bone white, dark purple/black
  cloth, glowing green (`emissive`) eyes and details.
* Original designs only — no recreation of any existing game's characters.

## Buildings / props / projectiles

* Fit inside the footprint (`footprint[i] * CELL_SIZE` metres), origin at the
  footprint centre, base at y = 0. Halls ~6–8 m tall, barracks ~4–5 m, farms
  ~3 m, towers ~6 m.
* `userData = { footprint, height, buildingTypeId }`. Implement
  `userData.setProgress(t)` (0 = foundation/scaffold, 1 = complete) if you
  can — e.g. reveal parts by height.
* Team colour on banners/flags/roof trim.
* Props: `tree` (varies by seed — trunk + 2–4 foliage cones/icosahedrons),
  `goldmine`, `rock`. Use a seeded RNG (mulberry32) so seeds are stable.
* Projectiles point along +Z, ~0.6–1.2 m long; `bolt` is a glowing green orb; `fireball`, `spirit`, `shadow` are emissive spell orbs (orange / blue-white / purple) with a small trail.

## Performance

* Cache geometry per part key and material per colour; share across instances.
* `castShadow = true` on unit/building meshes; `receiveShadow` on big buildings.
* Keep a unit under ~40 meshes and ~3k triangles.
* `disposeModel` must not dispose shared cached resources.

## Checks

* `npm run check` — models section all PASS.
* Screenshots: `viewer.html?gallery=units`, `?gallery=buildings`,
  `?gallery=props`, and close-ups like `?unit=human_knight&cam=side`.
  Check each faction reads differently and team colour is visible.

## Phase 5 additions (art pass, heroes, creeps, items)

* **Use the art module**: colours from `PALETTES` / `TEAM_COLORS_VIVID` and
  materials from `makeMaterial(color, kind)` in `src/art/index.js`. Follow
  `docs/ART_BIBLE.md` and fix every `[modeler]` item in `docs/ART_REVIEW.md`.
* **Vivid colour pass** on every unit and building (saturated, strong
  faction identity, team colour on big areas).
* **Stocky comic orcs**: wide barrel torso, short bowed legs, HUGE forearms
  and fists (forearm radius ≈ 1.8× upper arm), shoulder pads, small head
  jutting forward, big tusks and ears. All orc units incl. rider and hero.
* **Heroes** (`hero: true`): build the rig with `height: base × heightScale`,
  gold trims, a cape/banner in team colour, and a faint glowing ring/aura
  disc at the feet (emissive, thin, attached to `root`'s Group not a bone).
* **Neutral creeps** (`faction: 'neutral'`, `teamColor` may be null):
  bandit, ogre, golem using the NEUTRAL palette.
* **Items**: `buildItemModel(itemId)` for every `ITEM_VISUALS` entry — small
  (~0.4–0.6 m) readable pickup on y = 0 with emissive glint in the item colour.

## Phase 6 — detailed, smooth, skinned characters (REPLACES low-poly style)

The user does NOT want blocky "polygon men". Rebuild every unit:

* **Smooth**: `flatShading: false` everywhere, round silhouettes (≥ 16 radial
  segments on limbs/torso, ≥ 24 on heads), no visible facets.
* **Organic body**: build ONE continuous body per character in rest pose
  (torso, limbs, neck, head merged; use capsules/lathes + sculpting helpers
  that push/pull vertices: bulge muscles, taper wrists/ankles, pecs, belly,
  shoulder caps, knuckles), then `skinGeometry(rig, geo)` → SkinnedMesh.
* **Face**: brow ridge, eye sockets with eyes (whites + iris, or glowing for
  undead), nose, mouth line / jaw on the `jaw` bone, ears; orcs: underbite
  with tusks, heavy brows; humans: beards/hair volumes; undead: skull detail.
* **Clothing & armour layers**: tabards, robes, capes skinned to the cloth
  chains (`opts.cloth`), belts with buckles, bevelled armour plates (rigid on
  bones), rivets, trims, straps, pouches. Hands as mitts with a thumb (fists).
* **Materials**: `makeMaterial(color, kind)` from src/art now carries
  procedural detail/normal maps — use the right kind (skin, leather, metal,
  fabric, fur, bone, wood, stone).
* **Budget**: ~6–12k tris per infantry unit (heroes up to 18k, mounts +8k),
  ≤ 6 draw calls per unit (merge geometry per material before skinning).
  Optional LOD: `model.lod = { far: Object3D }` for distant rendering.
* **Buildings & props**: same smooth, detailed language — bevelled stone
  blocks, shingles/thatch volumes, timber beams with end-grain, carved
  details, stairs, doors with hinges; trees with layered foliage clusters;
  use textures from src/art.
* `npm run check` WARN lines for SkinnedMesh / flatShading must disappear.
