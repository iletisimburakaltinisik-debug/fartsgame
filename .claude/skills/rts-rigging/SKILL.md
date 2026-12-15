---
name: rts-rigging
description: Rigger role for the Three.js RTS — builds the bone skeletons (humanoid normal/bulky/thin, mounted horse/wolf with rider), bone attach helpers and the asset viewer page. Use when creating or changing src/rig/ or src/viewer/, or when a bone, rest pose or proportion question comes up.
---

# Rigging (skeletons) — src/rig/

Load `rts-team-workflow` too. Bone names, hierarchy, axis and rotation
conventions are fixed in `src/contracts.js` (HUMANOID_BONES, QUADRUPED_BONES,
RIDER_PREFIX). Your job is to turn them into real `THREE.Bone` trees with good
proportions, and to give the modeler and animator the tools to use them.

## Deliverables

1. `src/rig/index.js` exporting exactly the contract API:
   * `createRig(type, options) -> Rig` (see the Rig shape in the contract)
   * `attachToBone(rig, boneName, object3D)`
   * `boneWorldPosition(rig, boneName, target?)`
   * `createSkeletonHelper(rig)`
   * also export `RIG_PROPORTIONS` (your data table) and `listBones(type)`.
2. `src/viewer/main.js` + `viewer.html` — the asset viewer everybody uses.

## Rig rules

* Rest pose: every bone's local quaternion is identity. Shape comes only from
  bone positions (offset from the parent). Humanoid: standing, arms hanging
  straight down beside the torso, legs straight down, face +Z.
* Bone origins are joints: `upperArm_L` sits at the shoulder joint, `lowerArm_L`
  at the elbow, `hand_L` at the wrist, `foot_L` at the ankle, `head` at the
  base of the skull, `hips` at the pelvis centre.
* Left = +X. `shoulder_L` is at +X of the chest.
* `root` is at the origin. `hips.position.y` = hip height. Feet bottoms touch
  y = 0 in rest pose (ankle height ≈ 0.08 × height).
* Builds (humanoid): `normal` ≈ 1.8 m human; `bulky` = STOCKY ORC ≈ 1.8 m —
  very wide shoulders/torso, short thick legs (≈0.75× normal leg length,
  wide hip stance), LONG heavy arms (hands reach about knee height), small
  neck; forward hunch is done by the animator (rest stays identity). `thin`
  ≈ 1.75 m skeleton — narrow, long limbs. Follow the numbers in
  docs/ART_BIBLE.md when it exists. `options.height` rescales uniformly.
* Mounted: quadruped (`horse` ≈ 1.6 m at the back, long legs; `wolf` ≈ 1.1 m at
  the back, longer body, shorter legs) + rider bones (`rider_` prefix, all
  humanoid bones except `root`). `rider_hips` is a child of `saddle`, placed so
  that the rider sits on the back. Rider rest pose is still identity (legs
  straight down, hanging beside the mount — the animator bends them into a
  riding pose). Quadruped faces +Z: the head/neck/torso are toward +Z, tail toward -Z.
* Fill `rig.dims` completely (all fields in the contract), in metres, so the
  modeler can size meshes without guessing. For mounted rigs, `dims.mount` and
  `dims.rider`.
* Build a fresh bone tree per `createRig` call (units animate independently),
  but keep the proportion maths in a data table.
* `skeleton = new THREE.Skeleton(allBonesInHierarchyOrder)`; call
  `root.updateMatrixWorld(true)` before returning.
* `attachToBone` = `rig.bones[name].add(obj)`; throw a clear error for an
  unknown bone name (list valid names).

## Viewer (`viewer.html` → `src/viewer/main.js`)

A full-window Three.js page for checking assets. It must work even when
`src/models` or `src/anim` are missing or broken — load them with dynamic
`import()` inside try/catch and show the error text on screen.

URL parameters (all optional):

| Param | Meaning |
|-------|---------|
| `rig=humanoid&build=bulky` / `rig=mounted&mount=wolf&riderBuild=bulky` | bare rig with simple bone-box placeholder meshes |
| `unit=<UNIT_VISUALS id>` | unit model from `src/models` |
| `building=<BUILDING_VISUALS id>` | building model |
| `prop=<id>&seed=<n>` | prop model |
| `gallery=units|buildings|props|rigs` | everything of that kind in a row with labels |
| `anim=<idle|walk|attack|work|die>` | play a clip via `src/anim` |
| `t=<seconds>` | freeze the animation at this time (for screenshots) |
| `team=<0..3>` | team colour index (TEAM_COLORS) |
| `skeleton=1` | show the SkeletonHelper |
| `cam=front|side|top|iso` | camera preset (default iso) |

Also: OrbitControls (from `three/examples/jsm/controls/OrbitControls.js`), a
ground grid with 1 m cells, a directional light with shadows plus hemisphere
light, and a small HTML panel with dropdowns for unit/anim/team. When the first
frame is rendered set `window.__viewerReady = true` (screenshot tool waits for it).

## Checks

* `npm run check` — rig section must be all PASS.
* Screenshot `viewer.html?gallery=rigs&skeleton=1&cam=front` and
  `viewer.html?rig=mounted&mount=horse&cam=side&skeleton=1`; verify the
  proportions look like a person / a horse with rider, feet on the ground.
