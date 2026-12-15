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
