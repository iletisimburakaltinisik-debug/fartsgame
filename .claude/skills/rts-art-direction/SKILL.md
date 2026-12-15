---
name: rts-art-direction
description: Art director role for the Three.js RTS (Bannerfall) — owns the visual identity: the art bible, vivid faction palettes, materials, lighting/sky/fog/tone mapping, terrain colours and HUD theme in src/art, plus screenshot reviews with concrete feedback for the modeler, animator and engineer. Use when deciding or changing how anything looks.
---

# Art direction — src/art/, docs/ART_BIBLE.md

Load `rts-team-workflow` too. You decide how the game LOOKS; the modeler,
animator and engineer implement shapes, motion and gameplay. You write code
only in `src/art/` and documents in `docs/ART_BIBLE.md`, `docs/ART_REVIEW.md`.

## Visual target

Stylised, cheerful, high-fantasy RTS look in the classic genre mood —
saturated colours, chunky exaggerated proportions, readable silhouettes at
RTS zoom, hand-painted feel faked with vertex colours/gradients and warm light.
Everything original; never imitate a specific game's art.

* **Vivid colour**: high saturation, strong hue separation between factions
  and teams, warm golden sunlight + cool sky fill, no muddy greys. Shadows
  tinted (blue/purple), not black.
* **Shape language**: Humans = upright, clean, rectangles and shields, blue/
  white/gold. Orcs = STOCKY and comic — very wide torso, short bowed legs,
  HUGE forearms and fists, small head jutting forward, tusks; earthy reds and
  bright greens. Undead = thin, spiky, sharp angles, bone ivory + deep purple +
  ghost green glow. Neutrals = browns/oranges, wild.
* **Readability**: team colour on a large area of every unit/building; heroes
  1.15× bigger with a glow/aura colour and gold accents; heights (terrain
  elevation) shown by colour bands and dark cliff faces with lighter rims.

## Deliverables

1. `docs/ART_BIBLE.md` — palettes (hex), material kinds, proportions per
   faction (numbers the rigger/modeler can use: e.g. orc arm thickness ×1.8,
   leg length ×0.75), animation personality notes (orc waddle: wide stance,
   side-to-side sway, heavy arm swing, bouncy; undead: jerky; human:
   disciplined), terrain bands, lighting, UI theme, do/don't list.
2. `src/art/index.js` exporting exactly the contract's Art API:
   `PALETTES`, `TEAM_COLORS_VIVID`, `TERRAIN`, `UI_THEME`, `setupScene`,
   `makeMaterial`. Rules:
   * Node-safe (the check calls `setupScene` with a fake renderer — only set
     renderer properties, never call DOM APIs).
   * `makeMaterial(color, kind)` returns a CACHED `MeshStandardMaterial` (or
     Lambert) per (color, kind), `flatShading: true`, with kind-specific
     roughness/metalness/emissive (`glow` is emissive). Mark materials
     `userData.shared = true` so `disposeModel` keeps them.
   * `setupScene`: ACESFilmic tone mapping, sRGB output, warm directional sun
     with soft shadows (shadow camera re-centred by `update(target)`),
     hemisphere fill (sky blue / ground warm), gradient sky background (a
     large back-faced sphere with vertex colours is fine), light distance fog.
3. Reviews: take screenshots of the viewer galleries and the game
   (`index.html?auto=orc,human&seconds=120&aivsai=1`), write `docs/ART_REVIEW.md`
   with numbered, concrete issues per owner ("[modeler] orc_brute forearms
   too thin — make lowerArm radius 0.16 → 0.24"). Be specific with numbers.

## Checks

* `npm run check` — art section all PASS.
* Your dev-server port is 5205. Screenshot before/after with
  `VITE_PORT=5205 node tools/shot.mjs ...` and read the PNGs.

## Phase 6 — detailed smooth look, textures, ambient occlusion

* Update `docs/ART_BIBLE.md` to v2: the user does not want low-poly
  "polygon men" — the target is detailed, smooth, stylised high fantasy
  (hand-painted feel, soft gradients, rich materials). Write the new rules
  (segment counts, material kinds and maps, face detail, layering, wear).
* `getTexture(kind)` — Node-safe procedural `DataTexture`s (256–512 px,
  RepeatWrapping, mipmaps, sRGB for colour maps): fBm/value noise, fabric
  weave, leather grain, brushed metal with scratches, stone blocks/cobbles,
  wood grain, skin pores/variation, bone, fur strands, bark, grass, dirt,
  rock; and `<kind>_normal` maps derived from the height fields. Cache them.
* `makeMaterial(color, kind, opts)` → smooth `MeshStandardMaterial` (or
  `MeshPhysicalMaterial` for metal/gems with clearcoat) using those maps,
  sensible roughness/metalness, `opts.repeat`, `opts.emissive`.
* `src/art/postfx.js` — `createPostFX(renderer, scene, camera, {quality})`
  using `three/examples/jsm/postprocessing` (EffectComposer, RenderPass,
  GTAOPass (or SAOPass), UnrealBloomPass tuned only for emissive, a colour
  grade / vignette ShaderPass, SMAAPass or FXAA, OutputPass). Quality levels
  high/medium/low (low = no AO, no bloom). Not imported by index.js.
* Terrain: textured grass/dirt/rock blend (the engineer uses your
  textures + `TERRAIN`), richer foliage colours.
