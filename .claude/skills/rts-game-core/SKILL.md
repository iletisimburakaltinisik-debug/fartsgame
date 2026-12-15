---
name: rts-game-core
description: Game-core engineer role for the Three.js RTS (Humans, Orcs, Undead with wizards) — the engine and gameplay recipes in src/game and src/main.js: map, camera, selection, orders, pathfinding, gathering, construction, training, combat, spells/projectiles, AI opponent, HUD, minimap, menus. Use when creating or changing src/game/, src/main.js or index.html.
---

# Game core — src/game/, src/main.js, index.html

Load `rts-team-workflow` too. Theme: high-fantasy medieval war in the classic
RTS style (base building, workers, gold + lumber, supply, armies, wizards).
Genre-like only: all names/designs are original (see `src/contracts.js`).

## Existing starting points (keep, extend or rewrite)

* `src/game/data.js` — balance tables (UNITS, BUILDINGS, FACTION_TECH). Extend
  for the new caster units (`*_mage/_shaman/_necromancer`, role `caster`) and
  magic buildings (`*_sanctum/_spiritlodge/_altar`, role `magic`, trains caster).
* `src/game/grid.js` — walkability grid + A* with string pulling.
* `src/game/assets.js` — adapter to src/models + src/anim with placeholder
  fallbacks. ALWAYS go through it; the game must run with placeholders.

## Recipes (gameplay to implement)

1. **Boot** `index.html` + `src/main.js`: title menu — choose your faction and
   the AI's faction, Start. Then `await loadAssets()` and start the game.
   Set `window.__gameReady = true` after the first rendered frame.
2. **Map** ~112×112 cells: flat ground with vertex-colour variation, forest
   clusters and border trees (`prop tree`, 60 lumber each), rocks, one gold
   mine per base + 2 contested mines. Two bases in opposite corners; each starts
   with a hall + 5 workers. Deterministic by seed.
3. **Camera** perspective, ~55° down, WASD/arrows/screen-edge pan, wheel zoom
   (clamped), Space = jump to base. Shadow light follows the camera target.
4. **Selection**: click, shift-click add, drag box (own units only), double-click
   selects same type on screen, Ctrl+1..9 groups. Selection rings under units,
   green own / red enemy. Health bars on a 2D canvas overlay (damaged or selected).
5. **Orders** (right click): ground = move; enemy = attack; mine/tree with
   workers = gather; own unfinished building with workers = help build; with a
   building selected = rally point. Command card: Move (M), Stop (S),
   Attack-move (A + click), Build (B → submenu with hotkeys), train buttons.
6. **Movement**: A* per order, follow waypoints, separation between nearby
   units (spatial hash), units stop when blocked by friends at the goal,
   formation offsets for group moves. Turn smoothly to face movement.
7. **Gathering**: worker walks to mine/tree, plays `work`, gets 10 gold (1.6 s)
   or 10 lumber (2.8 s), carries it (small visual sack/log if easy) to the
   nearest own hall, deposits, returns. Depleted tree → find nearest tree.
8. **Construction**: Build menu → ghost footprint follows the mouse (green/red
   by grid availability), left click places, cost paid, worker walks there and
   builds (`work` anim); building rises with `userData.setProgress(t)` if
   present, else scale-Y. Cancel refunds 75 %.
9. **Training**: queue up to 5 per building, progress bar on the card, supply
   check, units spawn at the building edge and walk to the rally point.
10. **Combat**: auto-acquire enemies in aggro range when idle/attack-moving;
    chase; `attack` anim stretched to the cooldown via `animator.play('attack',
    {duration})`; damage lands at `animator.hitTime()`; ranged/caster units
    spawn homing projectiles from `model.projectileBone` (`buildProjectileModel`).
    Damage = max(1, dmg − armor). Towers shoot. Death → `die` anim, fade/sink,
    remove; buildings collapse (sink + dust).
11. **Spells** (casters, mana 200, +1/s): each caster has an auto attack
    (fireball / spirit bolt / shadow bolt) plus one active ability on the card:
    Mage = **Flame Burst** (AoE fire at target point), Shaman =
    **Chain Spark** (lightning jumps to 3 enemies), Necromancer = **Raise
    Bones** (summons 2 temporary skeleton warriors from a corpse). Simple
    particle-ish effects with Points/sprites/emissive meshes, no textures.
12. **AI opponent**: economy (workers to ~14, split gold/lumber), farms before
    supply-capped, barracks → magic building → tower, mixed army, attacks in
    growing waves with attack-move, defends its base, rebuilds the hall if lost.
13. **HUD** (HTML/CSS over the canvas, fantasy look: dark wood/stone panels,
    gold text, serif font): top bar gold / lumber / supply; bottom: minimap
    (canvas, click to move camera, right click to order), selection info
    (portrait-like name, HP/mana bars, stats, multi-select grid), 4×3 command
    card with hotkeys and tooltips showing costs. Messages ("Not enough gold").
14. **Win/lose**: all enemy buildings destroyed → Victory overlay; all yours →
    Defeat. Restart button.
15. **Audio**: tiny procedural WebAudio cues (select, order, hit, build done),
    muted toggle. Optional, last.

## Rules

* 60 fps with ~150 units: fixed simulation step (e.g. 20 Hz logic, interpolated
  render or simple per-frame update with dt clamp), avoid per-frame allocations
  in hot loops, spatial hash for neighbour queries.
* Keep modules small: `game.js` (world + loop), `entities.js`, `orders.js`,
  `input.js`, `camera.js`, `hud.js`, `minimap.js`, `overlay.js`, `ai.js`,
  `effects.js`, `spells.js`, `mapgen.js`, `audio.js`.
* Never edit `src/rig`, `src/models`, `src/anim`. If you need something from
  them, write in docs/TEAM_NOTES.md (prefix **[engineer]**).
* Verify by playing headlessly: `VITE_PORT=5204 node tools/shot.mjs
  "index.html?auto=human,orc&seconds=60" out.png` — support a debug URL mode
  `?auto=<you>,<ai>` that skips the menu, `&seconds=N` fast-forwards the sim N
  seconds, `&aivsai=1` lets a second AI play your side. Check screenshots.
