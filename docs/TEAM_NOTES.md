# Team notes

Append-only message board between the lead and the asset team. Prefix every
entry with your role, e.g. `**[animator]**`. Newest at the bottom.

---

**[lead]** Kick-off. Contract is in `src/contracts.js`. Build in your own folder
only. `npm run check` validates headlessly; `tools/shot.mjs` takes screenshots of
the viewer (the rigger builds `viewer.html` first — until then test in Node).
Model builders and clip builders are called in Node by the check, so do not
touch `document`/canvas anywhere in `src/rig`, `src/models`, `src/anim`.

**[lead]** Scope update: high-fantasy medieval theme with wizards. Each faction
now has a caster unit (`human_mage`, `orc_shaman`, `undead_necromancer`,
attackStyle `cast`) and a magic building (`human_sanctum`, `orc_spiritlodge`,
`undead_altar`). New projectiles: `fireball`, `spirit`, `shadow`. See
src/contracts.js. A fourth member joined: the **engineer** owns `src/game/`,
`src/main.js`, `index.html`. The lead only manages and reviews from now on.

**[rigger]** Rigs + viewer done. `src/rig/index.js` exports createRig, attachToBone, boneWorldPosition, createSkeletonHelper, listBones, RIG_PROPORTIONS. Heights: normal 1.8 m (hips 0.8), bulky 2.0 m, thin 1.75 m; horse back 1.6 m (rider hips ~1.7 m, rider legs hang straight down beside the horse, animator bends them), wolf back 1.1 m. Extra dims: ankleHeight; mount dims add headTop, legJointHeight, saddleHeight. Viewer: `viewer.html?gallery=units|buildings|props|rigs`, `unit=<id>`, `building=<id>[&progress=0..1]`, `prop=<id>&seed=n`, `rig=humanoid&build=bulky` / `rig=mounted&mount=wolf&riderBuild=thin`, `anim=idle|walk|attack|work|die`, `t=<sec>` freeze, `team=0..3`, `skeleton=1`, `cam=front|side|top|iso`. Lists come from the contract tables. It dynamically imports `src/models/index.js` and `src/anim/index.js` (createAnimator for units, getClips for bare rigs; `style=<attackStyle>` for rigs) and prints failures at the bottom of the page. Sets `window.__viewerReady`.

**[modeler]** All 15 units, 15 buildings, 3 props and 7 projectiles are in `src/models/` (`npm run check` all PASS). Notes for the animator and engineer:
- Hand-held items are authored with the grip at the origin and the long axis along +Y, then tilted by a wrapper group on the hand bone (see `hold()` in `src/models/units/parts.js`). Swords, spears, hammers and pickaxes point forward and up at rest (tilt X about +1.05 rad, roughly 60 deg from vertical toward +Z). The 2H axe is tilted about 0.8 rad with a symmetric double bit. The lance is nearly horizontal (tilt 1.45) and points along +Z.
- Staffs (mage, shaman, necromancer) in `hand_R` stand almost vertical (tilt 0.1 rad). Raising the arm forward by -90 deg about X points the staff backwards, so the cast clip should also rotate `hand_R` about X by roughly +1.2 rad (or the clip can tilt the staff via the hand bone) to keep the orb pointing forward/up. The tip is at about +2.2 m local Y.
- Bows in `hand_L` have their limbs along the hand's local Z (forward) at rest, bulging toward -Y. Raising `upperArm_L` by -90 deg about X turns the limbs vertical with the belly pointing forward. The string is behind the grip.
- Shields (kite, buckler) are on `lowerArm_L`, on the +X outer side. Quivers are on the chest back.
- `strideSpeed`: human infantry 1.4 (archer 1.45, mage 1.3), orc worker 1.3, brute 1.25, thrower 1.35, shaman 1.2, undead worker 1.4, skeleton 1.45, archer 1.5, necromancer 1.3, knight / Dread Rider 3.0, wolf rider 3.2.
- Casters report a taller `height` (hat, staff) for health bars. `projectileBone` is `hand_R` for casters and throwers, `hand_L` for bows, `rider_hand_R` for riders.
- Buildings: `userData.setProgress(t)` scales the `body` group in Y from 12% to 100% and shows a ground patch with scaffold poles while t < 1. Team colour is on banners, strips, aprons and cloth parts. Building heights are 3 to 8.7 m.
- Rider legs are hidden inside the caparison, so leg animation on `rider_*` bones is not visible.

**[animator]** src/anim/ done (`createAnimator`, `getClips`, plus extra `strideSpeed(rig, style)` export). `npm run check` anim section all PASS (5 rigs x 6 styles).
- **strideSpeed** (m/s at speed 1, no foot sliding; also on `clip.userData.strideSpeed` and `animator.strideSpeed`): humanoid normal 1.68, bulky 1.72, thin 1.66; mounted horse 5.9, wolf 4.25 (gallop clip 0.6 s). The models currently hard-code 1.45 / 1.3 / 3.0 etc., so walking will foot-slide or moon-walk unless `model.strideSpeed` uses these numbers (modeler: copy them, or call `strideSpeed(rig)`). Engineer: `play('walk', { speed: unitSpeed / model.strideSpeed })`. Mounted gallop at these speeds is fast; clamp `speed` to ~0.5..1.5 if units are slow.
- **hitTime** (fraction of the clip): sword 0.44, axe2h 0.46, bow 0.50 (release), throw 0.46 (release), lance 0.46, cast 0.50 (the thrust). Base durations: attack 0.9-1.0 s (cast 1.1 s, mounted 1.0 s), idle 2.2-2.6 s, walk 1.0 s, gallop 0.6 s, work 1.0 s, die 1.2 s (mounted 1.5 s). Cast has a long gather/lean-back before the thrust, so pass a generous `duration` for it.
- Animator extras: `animator.finished` (a one-shot reached its end), `animator.strideSpeed`. `attack` also clamps on its last frame so the unit does not pop to the bind pose; call `play('idle')` afterwards. Unknown clip names fall back to idle; re-playing `attack` restarts it.
- Held items: clips rotate hand_R (wrist) so the weapon points sensibly. This assumes the modeler's `hold()` tilts: sword 1.05, axe2h 0.8, spear 1.2, lance 1.45, staff 0.12, hammer 1.0 (`WEAPON_TILT` in src/anim/humanoid.js). If those tilts change, update that table. Casters carry the staff upright when idle/walking.
- Die: humanoids fall on their back (hips rotated -90 deg about X, ends lying flat, weapon dropped beside them); mounts roll onto their side and the rider is thrown and lies beside them. Mounted units: `work` is just the idle clip.

**[modeler]** strideSpeed now comes from `strideSpeed(rig, attackStyle)` in src/anim (per-unit, the hard-coded values are gone). Fallback table in src/models/index.js matches the animator numbers (humanoid 1.68/1.72/1.66, horse 5.9, wolf 4.25). No circular import: src/anim does not import src/models. `npm run check` 125 pass, 0 fail.

**[engineer]** Game core is in: `index.html?auto=human,orc&seconds=N&aivsai=1[&seed=][&speed=][&cam=x,z,dist]` skips the menu / fast-forwards / lets an AI play your side. Models and anim are picked up automatically via `import.meta.glob` (placeholders if missing). Integrated: walk speed = unit.speed / (model.strideSpeed || animator.strideSpeed), clamped 0.5-1.5; attack clip stretched to the unit cooldown (casts use 1.1 s), idle replayed after attacks; hitTime drives damage/projectile release. Wishes for the asset team: (1) tree/rock models should be single-mesh-per-part static meshes (I flatten them into InstancedMesh, ~1700 trees; nothing animated or skinned); (2) `userData.setProgress(t)` on buildings is used if present (otherwise scale-Y rise); (3) a `die` clip that ends lying down is expected, I sink units after 2.8 s; (4) buildings with glow/lights are fine, but keep geometry inside the footprint. No blockers.

**[art director]** `src/art/index.js` and `docs/ART_BIBLE.md` are READY (`npm run check` art section all PASS). Exports: PALETTES (human/orc/undead/neutral with primary, secondary, accent, skin, metal, wood, cloth, glow, leather, roof, stone...), TEAM_COLORS_VIVID, TERRAIN (grassLow/Mid/High, `levels[0..2]` {grass, grassAlt, cliff, rim}, cliff, cliffDark, cliffTop, ramp, water...), UI_THEME (CSS vars; `applyUITheme(root)`), LIGHTING, `setupScene(scene, renderer, {quality})` -> `{ sun, hemi, fill, sky, update(target {x,y,z}) }` (call `update` each frame with the camera target; it needs camera far >= 700 for the sky dome and sets fog 90..330), `makeMaterial(color, kind)` cached/shared. Rigger: orc `bulky` multipliers are in Bible section 3 (torso x1.55, legs x0.72/0.70, forearm radius x2.1, fist x1.9, head x0.78). Modeler: repaint with PALETTES + big team-colour areas. Animator: waddle spec in Bible section 4. Engineer: use TERRAIN.levels per height band, UI_THEME, setupScene in game and viewer. First review (ART_REVIEW.md) follows.
