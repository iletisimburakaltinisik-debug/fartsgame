---
name: rts-team-workflow
description: Shared workflow for the Three.js RTS asset team (rigger, modeler, animator) in this repo. Use whenever working on src/rig, src/models, src/anim or src/viewer, or when coordinating with the lead through docs/TEAM_NOTES.md — covers the shared contract, file ownership, headless checks and viewer screenshots.
---

# RTS team workflow

You are part of a small team building an original high-fantasy medieval
Three.js RTS (Humans, Orcs, Undead, with wizards). The lead manages and
reviews; the engineer writes the game in `src/game/`. You build assets in
code. Read these first, every time:

0. `docs/ART_BIBLE.md` (once it exists) — the art director's rules for colours,
   proportions and motion. Use `src/art/index.js` (PALETTES, makeMaterial,
   setupScene) instead of inventing colours or lights.
1. `src/contracts.js` — names, conventions, APIs. **It is the law.** Never rename
   anything defined there. Never edit it (lead owns it).
2. `docs/PLAN.md` — architecture and who owns what.
3. `docs/TEAM_NOTES.md` — messages from the lead and other team members.

## File ownership

| Folder | Owner |
|--------|-------|
| `src/art/`, `docs/ART_BIBLE.md`, `docs/ART_REVIEW.md` | art director |
| `src/vfx/`, `vfx.html` | VFX artist |
| `src/audio/`, `audio.html` | audio designer |
| `src/rig/`, `src/viewer/`, `viewer.html` | rigger |
| `src/models/` | modeler |
| `src/anim/` | animator |
| `src/game/`, `src/main.js`, `index.html` | engineer |
| `src/contracts.js`, `tools/`, `docs/PLAN.md`, `.claude/` | lead (manager, writes no game code) |

Only write inside your own folders. If you need something from another
member's module that is not there yet, code against the contract and write a
short entry in `docs/TEAM_NOTES.md` (append only, prefix with your role).

## Code rules

* Plain ES modules, `import * as THREE from 'three'`. No other dependencies.
* Every module must import cleanly in Node (no `window`/`document` at import
  time) so `npm run check` can run headlessly. Touch the DOM only inside
  functions that the viewer/game call in the browser.
* Each folder exposes its public API from `index.js` exactly as the contract
  says. Extra helpers are fine.
* Procedural only: no textures/assets from the internet, no canvas textures
  (procedural `THREE.DataTexture`s are fine — they are Node-safe).
  Builders (`createRig`, `buildUnitModel`, `getClips`…) are called in Node by
  the check, so they must never touch `document`/`window`. Use vertex colours,
  materials and geometry for detail.
* Keep it performant: cache and share geometries/materials; ~200 units on screen.

## Checking your work

* `npm run check` — imports every module in Node and validates the contract
  (bone names, clips, model fields). Missing modules from other members are
  reported as SKIP, not failures. Fix every FAIL in your area.
* Visual check: `viewer.html` (built by the rigger). Each member has its own
  dev-server port so servers do not clash: lead 5199, rigger 5201, modeler
  5202, animator 5203, engineer 5204, art director 5205, VFX artist 5206, audio designer 5209. Start `npx vite --port <yours> --strictPort &` once, then screenshot with Playwright (Chromium is
  pre-installed; `require('playwright')` works, never run `playwright install`):

  ```js
  // VITE_PORT=<yours> node tools/shot.mjs "viewer.html?unit=orc_brute&anim=attack&t=0.4" out.png
  ```

  `tools/shot.mjs` takes a URL path and an output file. Look at the PNG with
  your Read tool. Put screenshots under `/tmp/claude-0/s/398089460195/scratchpad/`
  or another temp dir — never commit them.
* Kill the vite server you started when you are done (by its PID).

## Git

Several members edit the same working tree at the same time. NEVER run
`git stash`, `git reset`, `git checkout -- <file>`, `git restore` or any other
command that rewrites files — it silently rolls back other members' work. For
before/after comparisons copy single files to your scratchpad instead.

Do not commit or push — the lead reviews and commits. Leave your files in the
working tree. Finish with a short report: what you built, what you checked,
open issues, anything the lead must wire up.
