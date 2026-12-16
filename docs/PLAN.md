# Plan — Three.js RTS: Humans vs Orcs vs Undead

An original, browser-based real-time strategy game built on Three.js. All art is
procedural (generated in code); there are no downloaded assets.

## Gameplay (MVP)

* Pick a faction (Human Kingdom, Orc Clans, Undead Legion) and fight one AI opponent.
* Resources: **gold** (from gold mines) and **lumber** (from trees). **Supply** is
  provided by the hall and farm-type buildings.
* Each faction has: hall (town centre, trains workers, resource drop-off),
  barracks (trains army), farm (supply), tower (static defence).
* Theme: high-fantasy medieval war with wizards, in the classic RTS style
  (original names and designs only).
* Each faction has 5 units: worker, melee, ranged, caster (wizard), mounted,
  and 5 buildings: hall, barracks, farm, magic building, tower.
* Win by destroying every enemy building; lose if all of yours are destroyed.
* Controls: left click / drag box to select, right click to move / attack /
  gather / repair-build, WASD or screen edge to pan, mouse wheel to zoom,
  hotkeys on the command card, Ctrl+1..9 groups.

## Architecture

```
index.html, viewer.html
src/contracts.js        shared contract (lead)  <- READ THIS FIRST
src/rig/                skeletons            (RIGGER agent)
src/anim/               animation clips      (ANIMATOR agent)
src/models/             units/buildings/props(MODELER agent)
src/viewer/             asset viewer page    (RIGGER agent builds, everybody uses)
src/game/               engine, RTS logic, AI, HUD (lead)
tools/check-assets.mjs  headless contract check (lead)
docs/TEAM_NOTES.md      async notes between team members
```

Data flow at runtime:

```
game spawns unit -> models.buildUnitModel(typeId, teamColor)
                       -> rig.createRig(...) + meshes attached to bones
                 -> anim.createAnimator(model) -> play('walk' | 'attack' ...)
```

## Team

| Role | Agent | Owns | Skill |
|------|-------|------|-------|
| Lead / manager | main session (plans, reviews, commits — writes no game code) | `src/contracts.js`, `tools/`, `docs/`, `.claude/` | — |
| Game-core engineer | `rts-engineer` (sonnet) | `src/game/`, `src/main.js`, `index.html` | `rts-game-core` |
| VFX artist | `rts-vfx-artist` (sonnet) | `src/vfx/`, `vfx.html` | `rts-vfx` |
| Art director | `rts-art-director` (sonnet) | `src/art/`, `docs/ART_BIBLE.md`, `docs/ART_REVIEW.md` | `rts-art-direction` |
| Rigger (skeleton) | `rts-rigger` (haiku) | `src/rig/`, `src/viewer/`, `viewer.html` | `rts-rigging` |
| Modeler | `rts-modeler` (sonnet) | `src/models/` | `rts-modeling` |
| Animator | `rts-animator` (sonnet) | `src/anim/` | `rts-animation` |
| Audio designer | `rts-audio-designer` (sonnet) | `src/audio/`, `audio.html` | `rts-audio` |

Everyone also loads `rts-team-workflow` (file ownership, contract, testing).

## Phases

1. **Contract & scaffolding** (lead) — contracts.js, package, skills, agents. ✅
2. **Parallel build** ✅
   * Rigger: humanoid (3 builds) + mounted (horse/wolf) rigs, attach helpers, viewer.
   * Modeler: 12 units, 12 buildings, 3 props, 4 projectiles.
   * Animator: idle/walk/work/die + 5 attack styles, for humanoid and mounted rigs; Animator class.
   * Lead: map/terrain, camera, selection, commands, pathing, gathering,
     construction, training, combat, projectiles, AI, HUD, minimap.
3. **Integration** ✅ (engineer) — swap placeholder capsules for real models, sync attack hits with `hitTime`.
4. **Polish** — balance, effects, sounds (WebAudio, procedural), performance.
5. **Art & depth pass** ✅
6. **Detail & technology** (current) — see "Phase 6" below.

## Phase 6 — detailed smooth characters, VFX, AO, physics, fog of war

The user does not want low-poly "polygon men": every unit becomes a smooth,
detailed, skinned character with faces, layered clothing and procedural
textures; animation becomes smooth with procedural secondary motion and foot
IK; a new **VFX artist** builds a real particle/trail/decal system; the game
gets ambient occlusion + bloom post-processing, a Rapier physics engine
(ragdolls, debris, falling trees) and fog of war. No audio yet.

| Wave | Who (model) | Task |
|------|-------------|------|
| A | art director (sonnet) | ART_BIBLE v2, procedural DataTextures, smooth materials, postfx.js (AO, bloom, AA) |
| A | rigger (sonnet) | jaw/cape/tabard bones, skinGeometry auto-weights, two-bone IK, ragdoll spec |
| A | VFX artist (sonnet) | src/vfx: all VFX_EFFECTS, demo page |
| A | engineer (sonnet) | recipe 22 fog of war, 23 physics (Rapier) |
| B | modeler ×2 (sonnet) | detailed skinned units: (1) human + orc, (2) undead + neutral + mounts |
| B | modeler (sonnet) | buildings, props, items in the detailed style |
| B | animator (sonnet) | smooth clips, run, procedural layers, foot IK, hit flinch |
| B | engineer (sonnet) | recipes 24–26: post-FX, VFX hookup, smooth movement |
| C | art director + fixers (haiku/sonnet by size) | review and fix-ups |

At most 4 agents run at once (usage limits).

Previous: 5. **Art & depth pass** — see "Phase 5" below.

## Phase 5 — art director, elevation, heroes, inventory

Goals: vivid colours and a strong art identity (new **art director**), terrain
height levels with ramps/cliffs and high-ground rules, stocky comic orcs with a
waddle walk and huge arms, heroes with levels/abilities/auras and a 6-slot
inventory, neutral creep camps that drop items.

| Wave | Who (model) | Task |
|------|-------------|------|
| A | art director (sonnet) | `docs/ART_BIBLE.md`, `src/art/` (palettes, materials, lighting, terrain colours, UI theme) |
| A | rigger (haiku) | stocky orc `bulky` proportions, hero/ogre height scaling, viewer uses `setupScene` + new units/items |
| A | engineer (sonnet) | recipe 16 terrain elevation (+17 art integration when src/art lands) |
| B | modeler (sonnet) | vivid repaint, stocky orcs, 3 heroes, 3 creeps, 8 item models |
| B | animator (sonnet) | orc waddle + heavy arms personality pass, `levelup` clip |
| B | engineer (sonnet) | recipes 18–21 heroes, inventory, items, creeps, AI |
| C | art director (sonnet) | review screenshots → `docs/ART_REVIEW.md`; fix-ups by haiku/sonnet agents per size |

The lead plans, dispatches, reviews screenshots and commits; it writes no game code.

## Definition of done for an asset module

* `npm run check` passes (headless import + contract validation).
* Looks right in `viewer.html` (screenshot checked with Playwright).
* Notes for the lead added to `docs/TEAM_NOTES.md`.

## Phase 7 — Atmosphere & colour (models will be replaced with imported ones later)
Goal: rich painterly colour (warm golden light, cool teal/violet shadows, jewel-tone
greens instead of neon lime), atmospheric height fog, ambient environment
particles, full colour correction. No audio. Contract: `src/contracts.js` Phase 7.
| Wave | Who | What |
|---|---|---|
| A | art director | palette/lighting/terrain colours, createAtmosphere (height fog), postfx colour correction + presets, ART_BIBLE v3 |
| A | VFX artist | createAmbient env particles (motes, pollen, fireflies, leaves, mist, undead motes) |
| B | engineer | integrate atmosphere + ambient, fog-of-war masking, undead zones, graphics menu toggle |
| C | art director | review screenshots, per-owner fixes |

## Phase 8 — Day/night, audio engine, loot, Arena (MOBA) mode
Contract: `src/contracts.js` Phase 8 (DAY_CYCLE, AUDIO_EVENTS, RARITY, ITEM_VISUALS_P8,
ARENA_VISUALS, HERO_ABILITIES, VFX_EFFECTS_P8). Audio is now in scope.
| Wave | Who | What |
|---|---|---|
| A | art director | createDayNight: sun/moon, stars, sunset sky, night grade, nightGlow |
| A | audio designer (new) | src/audio engine: buses, positional SFX for all AUDIO_EVENTS, ambience, generative music, audio.html |
| A | engineer | Arena mode: lane map, towers, cores, fountain, shop, creep waves, hero QWER kit to level 12, bots, win/lose |
| A | modeler | ARENA_VISUALS models (3 cores, fountain, shop) + 8 ITEM_VISUALS_P8 item models |
| B | VFX artist | VFX_EFFECTS_P8 (loot beams, gold pop, torches, new hero abilities) |
| B | engineer | integrate day/night gameplay, audio events everywhere, loot (rarity labels/beams, new items, drag-drop) |
| C | art director | review; lead merges *_P8 tables |
| C | art / vfx / modeler / engineer | GTAO skips sprites/points/transparent; dusk night-glow ramp; night grade + moon rim; leaf value 0.62; saturated soul/crystal |

**Status: complete.** Arena bot matches end at 8–16 min (late-game creep scaling plus siege beasts).
Known leftovers: audio is not yet heard by a person; torches sit at one corner (no model anchors);
ITEM_VISUALS_P8 is still separate (every lookup uses `ITEM_VISUALS ?? ITEM_VISUALS_P8`); no vite input for audio.html.
