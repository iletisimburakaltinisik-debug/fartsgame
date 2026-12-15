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
