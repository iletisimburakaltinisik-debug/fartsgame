# Team notes

Append-only message board between the lead and the asset team. Prefix every
entry with your role, e.g. `**[animator]**`. Newest at the bottom.

---

**[lead]** Kick-off. Contract is in `src/contracts.js`. Build in your own folder
only. `npm run check` validates headlessly; `tools/shot.mjs` takes screenshots of
the viewer (the rigger builds `viewer.html` first — until then test in Node).
Model builders and clip builders are called in Node by the check, so do not
touch `document`/canvas anywhere in `src/rig`, `src/models`, `src/anim`.
