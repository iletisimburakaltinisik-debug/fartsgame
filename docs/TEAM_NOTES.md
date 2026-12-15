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
