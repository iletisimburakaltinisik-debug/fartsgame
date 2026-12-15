---
name: rts-vfx
description: VFX artist role for the Three.js RTS (Bannerfall) — the particle/effects module in src/vfx: impacts, blood/bone/dust, projectile trails, spell effects, level-up, auras, building fire/collapse, death souls, with soft particles, trails, shockwaves, lights and decals. Use when creating or changing visual effects.
---

# VFX — src/vfx/

Load `rts-team-workflow` too. The effect list and API are in
`src/contracts.js` (`VFX_EFFECTS`, VFX API). The engineer calls
`vfx.spawn(id, params)` from gameplay; you make every effect look rich and
polished — this replaces the old square-point particles in src/game/effects.js.

## Rules

* Node-safe: importing `src/vfx/index.js` and calling `createVFX(new Scene())`,
  `spawn`, `update` must work in Node (the check does it). Textures only as
  `THREE.DataTexture` (soft round sprite, smoke puff, spark streak, ring,
  rune circle, lightning noise) — generate them from math, cache them.
* Performance: GPU-friendly — one `InstancedMesh`/`Points` (custom
  ShaderMaterial with size attenuation and soft edges) per particle type,
  pooled; no per-particle meshes; cap ~4000 live particles; `quality` low
  halves counts. Additive blending for glows, normal blending for smoke/dust.
* Building blocks: particle emitters (burst/continuous, gravity, drag,
  curl-noise drift, colour & size over life), ribbon trails following a
  moving object, shockwave rings / ground decals (fading quads aligned to
  the ground at params.position.y), short-lived point lights for big flashes
  (max 4 at once), lightning arcs (jagged polyline ribbons, re-randomised
  each frame), floating text sprites (`miss_text`).
* Look: follow `docs/ART_BIBLE.md` and src/art palettes — Human fire is
  orange-gold, Orc lightning blue-white, Undead shadow purple + ghost green.
  Effects must read at RTS zoom but not hide units. Every effect fades out
  smoothly; nothing pops.
* `params.follow` makes effects (auras, trails, building fire) stick to an
  Object3D; `stop(handle)` ends continuous ones.

## Deliverables

`src/vfx/index.js` exporting `createVFX`, all `VFX_EFFECTS` implemented; a
demo page `vfx.html` + `src/vfx/demo.js` (grid of effect buttons, auto-cycles
with `?effect=<id>&t=<seconds>` for screenshots, sets `window.__viewerReady`).

## Checks

`npm run check` — vfx section all PASS. Port 5206: screenshot every effect
at a mid-life time, read the PNGs, iterate until they look polished.
