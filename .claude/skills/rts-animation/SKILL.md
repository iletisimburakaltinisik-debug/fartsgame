---
name: rts-animation
description: Animator role for the Three.js RTS — authors procedural keyframe AnimationClips (idle, walk, attack styles, work, die) for the humanoid and mounted rigs and the Animator playback class with crossfades. Use when creating or changing anything in src/anim/.
---

# Animation — src/anim/

Load `rts-team-workflow` too. Clip names (`ANIMS`), attack styles
(`ATTACK_STYLES`), bone names and rotation conventions are in
`src/contracts.js`. Read the "Rotation conventions" comment carefully — sign
mistakes make arms bend backwards.

## Deliverables

`src/anim/index.js` exporting exactly `createAnimator(model)` and
`getClips(rig, attackStyle)`, behaving as in the contract. Suggested layout:

```
src/anim/index.js
src/anim/keys.js        helpers: euler-degrees keyframes -> QuaternionKeyframeTrack, loop closing
src/anim/humanoid.js    idle, walk, work, die, attacks: sword, axe2h, bow, throw
src/anim/mounted.js     mount idle/gallop/die + rider seated pose layered with rider attack (lance, sword, bow, throw)
src/anim/animator.js    Animator class around THREE.AnimationMixer
```

## Clip rules

* Author poses as Euler angles in degrees per bone per key time, convert to
  `QuaternionKeyframeTrack('<bone>.quaternion', times, values)`. Rest =
  identity, so a pose is the rotation away from standing straight.
* Never animate `root`. Position tracks only on `hips` (humanoid),
  `body` and `rider_hips` (mounted): compute them as rest position + offset
  (read `rig.bones.hips.position`), so the same clip works on every build.
  Cache clips per (rig.type, build/mount, attackStyle).
* Loops (idle, walk, work) must have the first and last key identical.
* Durations: idle 2–3 s, walk ≈ 1.0 s per full cycle (two steps) for humanoids,
  gallop ≈ 0.6 s, work ≈ 1.0 s, die ≈ 1.2 s (ends lying flat on the ground —
  rotate `hips` ~90° and lower it to the ground), attack ≈ 0.8–1.0 s (the game
  stretches it with `duration`).
* `hitTime(name)` returns the 0..1 fraction where the blow lands (melee) or the
  projectile is released (bow/throw). Choose it from your keys.
* Walk: legs swing opposite to arms, slight hips bob (2–4 cm) and a little
  chest counter-twist. Report `strideSpeed` (metres travelled per second at
  speed 1 without foot sliding) in `docs/TEAM_NOTES.md` so the modeler can put
  it on the model; the Animator falls back to computing it from leg length.
* Builds: the `bulky` (orc) build gets a slight forward hunch in every clip
  (+chest/neck X); `thin` (undead) gets a jerkier, stiffer feel (slightly
  sharper interpolation is fine via more keys).
* Mounted: the mount gallops/idles; the rider holds a seated pose (upper legs
  X ≈ -80° (forward), lower legs X ≈ +70° (back), spread with ±Z) throughout,
  plus the attack on arms/torso. All in one clip per name.
* Attack styles: `sword` (wind-up back, diagonal slash across), `axe2h`
  (both arms overhead, chop down, torso follows), `bow` (hand_L forward
  holding bow, hand_R draws back to the chin, release), `throw` (arm back,
  step, overhand release), `lance` (couch and thrust forward), `cast`
  (wizard: staff raised overhead in hand_R, lean back gathering power, then
  both arms thrust forward to release — hitTime at the thrust).

## Animator class

* One `THREE.AnimationMixer(model.root)` per unit; actions cached per clip.
* `play(name, {fade, duration, speed})`: crossfade from the current action;
  one-shots (`attack`, `die`) use `LoopOnce`; `die` sets `clampWhenFinished`.
  Re-playing `attack` while attacking restarts it. Unknown name → fall back to idle.
* `duration` sets `timeScale = clip.duration / duration`.
* Small random phase offset for idle so a crowd does not move in lockstep.

## Checks

* `npm run check` — anim section all PASS (track names must resolve to bones).
* Screenshots with frozen time, e.g. `viewer.html?unit=orc_brute&anim=attack&t=0.45&cam=side`
  and `viewer.html?rig=humanoid&anim=walk&t=0.25&cam=side&skeleton=1`.
  If models are not ready, test on bare rigs (`rig=` param). Check that elbows
  and knees bend the natural way and feet don't sink into the ground.

## Phase 5 additions (personality pass)

Follow `docs/ART_BIBLE.md` animation notes and fix every `[animator]` item in
`docs/ART_REVIEW.md`.

* **Orc (`bulky`) comic waddle walk**: wide stance, strong side-to-side hip
  sway (hips Z roll ±8–10°, hips X shift via position ±5 cm), bouncy bob,
  short quick steps, torso hunched forward, HEAVY arm swing with big fists
  (shoulders roll, elbows bent ~30°). Idle: breathing chest heave, knuckle
  crack / fist clench, occasional shoulder roll. Attacks: big wind-ups,
  overshoot and settle. Keep it readable and fun, not realistic.
* **Humans**: disciplined, upright, crisp. **Undead**: jerky, stiff, head tilts.
* **Heroes**: same rigs; add an extra one-shot clip `victory` / `levelup`
  (arms raised, weapon up) — expose it via getClips and the Animator (the
  engineer plays it on level-up). Optional `cast` for heroes reuses the style.
* The terrain now has slopes: walk clips stay the same (the game tilts nothing),
  but avoid feet going below y = 0 in rest-space.

## Phase 6 — smooth, alive animation

* Smoothness: more keys with eased timing (anticipation, follow-through,
  overlapping action), `InterpolateSmooth` on quaternion-friendly sampling
  (bake smooth curves into dense keys if needed), crossfades 0.2–0.3 s,
  no pops when an attack is interrupted.
* New clip `run` (loop) for every rig; `setMoveSpeed(v)` blends idle → walk →
  run weights continuously (synchronised phase).
* Procedural layers inside the Animator (applied after the mixer each
  frame): breathing on spine/chest, spring-damper secondary motion on
  `cape_*`, `tabard_*` (and mount `tail`), reacting to velocity and turns;
  lean into turns (`ctx.turnRate`); head look-at towards the current target;
  additive `hit(direction)` flinch that decays; foot IK on slopes using
  `ctx.groundAt` + the rig's `solveTwoBoneIK` (plant feet, lower hips to the
  lower foot).
* Jaw: orcs roar on attack/levelup, undead clack; keep it subtle in idle.
* Everything must stay cheap: procedural layers ≤ 0.05 ms per unit.
