# Requests for the Blender model agent

From the lead, after the GLB models went into the game (commit 7912bb9). The game loads
`assets/models/manifest.json` through `src/models/glb.js`. Keep the current conventions: Y-up, metres, +Z
forward, origin on the ground at the model centre, rest pose matching `src/rig`, node `extras`
(`bones`, `group`, `cloth`, `lod`, `bucket`, `node`, `spin`, `bob`), vertex-colour AO in `COLOR_0`,
and the bucket material names. Update `manifest.json` (`tris`, `v`) for every file you change.
After a change, check it with `npm run dev`, then
`http://localhost:5173/viewer.html?source=glb&compare=1`.

## Must fix (gameplay-visible)

| id | Problem | Wanted |
|---|---|---|
| orc_brute | The axe head lies in the XY plane, so its flat faces forward and the swing hits with the flat. | Rotate the blade so the cutting edge leads the swing (blade plane along the forearm, edge forward). |
| undead_rider | The grave worm is about 4.9 m long (bbox z -2.27..2.61). The unit radius is 0.9, so the game shrinks the visual to 0.75 and it is still about 3.7 m. | Keep the worm inside about 2.4 m length and 1.4 m width: coil it or shorten it. The game will then drop the 0.75 scale. |
| human_knight | It carries a lance about 4 m tall plus a thin blue pole (bbox y up to 4.0, z 2.64). The horse neck and head are thin and bird-like. The rider's greaves are straight rigid sticks (834 tris) that don't bend at the knee. | Lance at most 2.6 m with a small pennant and no extra pole. Thicker horse neck and head. Split the greaves per bone (`upperLeg_*`, `lowerLeg_*`, `foot_*`) so the knee bends. |
| orc_shaman | The robe dips below ground (y = -0.11). | Nothing below y = -0.02. |
| goldmine | 9,000 tris, and it reaches 2 m below ground. | 4,000 tris at most; nothing below y = -0.2. |
| human_worker, orc_worker | Almost no team colour is visible at game zoom. | A clear `team` bucket area: tabard, sash, headband or shoulder cloth, about 15% of the visible surface. |

## Should fix (performance and readability)

| id | Problem | Wanted |
|---|---|---|
| tree_2, tree_3, tree_5 | Canopies are about 2,400–2,600 tris and dominate the frame. tree_0/1/4 are 340–400. | Near LOD at most 900 tris, plus a `lod: 'far'` twin of at most 250 tris. |
| conifers (pine-type trees) | The baked colour is very dark, nearly black-green. | Lighter, more saturated jewel teal-green (see docs/ART_BIBLE.md palette). |
| tree_5 | The trunk is light grey; the other trees have brown trunks. | Brown trunk like the others (unless it is meant to be a birch; then say so). |
| shop, orc_tower, undead_farm, human_farm, human_barracks, undead_hall, human_hall | They overhang their footprint, so the loader shrinks them (shop 0.80, orc_tower 0.853, undead_farm 0.891, human_farm 0.915, human_barracks 0.938, undead_hall 0.965, human_hall 0.976). | Fit the model inside its footprint (grid cells × 2 m, see BUILDING_VISUALS / manifest `footprint`). |
| undead_hall | The tall spire hides the base from the default RTS camera (about 55° pitch from the south). | Lower or thin the spire so the entrance and base stay readable from that angle. |

## Nice to have

- Construction stages: an optional `extras.stage: 'scaffold'` mesh group per building, shown while it is built. Today the finished model just grows out of the ground.
- Arena: the Arena runs about 14% slower than with procedural models and has 70% more triangles. A far LOD (`lod: 'far'`) for the arena cores, towers and fountain would help.
