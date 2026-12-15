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
| Art director | `rts-art-director` (sonnet) | `src/art/`, `docs/ART_BIBLE.md`, `docs/ART_REVIEW.md` | `rts-art-direction` |
| Rigger (skeleton) | `rts-rigger` (haiku) | `src/rig/`, `src/viewer/`, `viewer.html` | `rts-rigging` |
| Modeler | `rts-modeler` (sonnet) | `src/models/` | `rts-modeling` |
| Animator | `rts-animator` (sonnet) | `src/anim/` | `rts-animation` |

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
5. **Art & depth pass** (current) — see "Phase 5" below.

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
