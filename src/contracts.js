// =============================================================================
// SHARED CONTRACT — the single source of truth for the whole team.
//
// Owned by the lead (game core). The rigger, modeler and animator code AGAINST
// this file; they must not change names here. If something is missing, add it
// in your own module and note it in docs/TEAM_NOTES.md for the lead.
//
// World conventions
//   * 1 world unit = 1 metre. Y is up.
//   * Every model faces +Z. The character's LEFT side is +X, RIGHT side is -X.
//   * Unit origin = between the feet on the ground (y = 0).
//   * Building origin = centre of its footprint on the ground (y = 0).
//   * The map grid cell is CELL_SIZE units. Building footprints are in cells.
// =============================================================================

export const CELL_SIZE = 1;

// ---------------------------------------------------------------------------
// Factions
// ---------------------------------------------------------------------------
export const FACTIONS = {
  neutral: { id: 'neutral', name: 'Wildlands', palette: { primary: 0x8a6a4a, secondary: 0x5a4a3a, accent: 0xe08a30, skin: 0xc89a70 } },
  human:  { id: 'human',  name: 'Human Kingdom', palette: { primary: 0xb8b8c8, secondary: 0x7a5a3a, accent: 0xd4af37, skin: 0xe0b48c } },
  orc:    { id: 'orc',    name: 'Orc Clans',     palette: { primary: 0x6b4a2b, secondary: 0x3d3d3d, accent: 0xb03020, skin: 0x5e8a3a } },
  undead: { id: 'undead', name: 'Undead Legion', palette: { primary: 0x3a3a4a, secondary: 0x2a2030, accent: 0x5fd3a0, skin: 0xd8d4c0 } },
};

// Team colours (passed as `teamColor` to the model builders).
export const TEAM_COLORS = [0x2a6fdb, 0xd22b2b, 0x2bb24c, 0xe0c020];

// ---------------------------------------------------------------------------
// Rigs (owned by the RIGGER, src/rig/)
// ---------------------------------------------------------------------------
// Two rig types. Bone NAMES below are fixed: animations target them by name.
//
// Rest pose for every rig: ALL bone local rotations are identity (quaternion
// 0,0,0,1). Only bone positions define the shape. Humanoid rest pose = standing
// straight, arms hanging straight down beside the body, legs straight down.
//
// Rotation conventions (right-handed, character faces +Z):
//   * rotation about local X: NEGATIVE swings a downward-hanging limb FORWARD
//     (toward +Z), positive swings it backward. For the spine/neck/head a
//     POSITIVE X rotation bends forward (nods down).
//   * rotation about local Z: positive rotates a downward limb toward +X
//     (i.e. the left arm raises sideways with positive Z, the right arm raises
//     sideways with negative Z).
//   * rotation about local Y: twist; positive turns the face toward +X (left).
export const RIG_TYPES = { HUMANOID: 'humanoid', MOUNTED: 'mounted' };

// Humanoid build variants (same bones, different proportions).
export const HUMANOID_BUILDS = { NORMAL: 'normal', BULKY: 'bulky', THIN: 'thin' };
// Mount variants for the mounted rig.
export const MOUNT_KINDS = { HORSE: 'horse', WOLF: 'wolf' };

// Humanoid bone hierarchy: [name, parent]
export const HUMANOID_BONES = [
  ['root', null],          // at the origin, never rotated by clips (game rotates the model)
  ['hips', 'root'],        // pelvis, at hip height
  ['spine', 'hips'],
  ['chest', 'spine'],
  ['neck', 'chest'],
  ['head', 'neck'],
  ['shoulder_L', 'chest'], ['upperArm_L', 'shoulder_L'], ['lowerArm_L', 'upperArm_L'], ['hand_L', 'lowerArm_L'],
  ['shoulder_R', 'chest'], ['upperArm_R', 'shoulder_R'], ['lowerArm_R', 'upperArm_R'], ['hand_R', 'lowerArm_R'],
  ['upperLeg_L', 'hips'], ['lowerLeg_L', 'upperLeg_L'], ['foot_L', 'lowerLeg_L'],
  ['upperLeg_R', 'hips'], ['lowerLeg_R', 'upperLeg_R'], ['foot_R', 'lowerLeg_R'],
  // Phase 6: secondary-motion and face bones (rest identity like all others)
  ['jaw', 'head'],                                   // mouth open / roar
  ['cape_0', 'chest'], ['cape_1', 'cape_0'], ['cape_2', 'cape_1'],   // cape/cloak/tabard-back chain, hangs down the back
  ['tabard_0', 'hips'], ['tabard_1', 'tabard_0'],    // front cloth/loincloth/robe-front chain
];

// Quadruped (mount) bone hierarchy. Rest: standing, legs straight down.
export const QUADRUPED_BONES = [
  ['root', null],
  ['body', 'root'],          // pelvis/back end of the torso, at back height
  ['torso', 'body'],         // front half of the torso (shoulders)
  ['neck', 'torso'],
  ['head', 'neck'],
  ['jaw', 'head'],
  ['tail', 'body'],
  ['saddle', 'body'],        // rider attaches here (rider_hips is its child)
  ['frontLegUpper_L', 'torso'], ['frontLegLower_L', 'frontLegUpper_L'], ['frontFoot_L', 'frontLegLower_L'],
  ['frontLegUpper_R', 'torso'], ['frontLegLower_R', 'frontLegUpper_R'], ['frontFoot_R', 'frontLegLower_R'],
  ['backLegUpper_L', 'body'],  ['backLegLower_L', 'backLegUpper_L'],   ['backFoot_L', 'backLegLower_L'],
  ['backLegUpper_R', 'body'],  ['backLegLower_R', 'backLegUpper_R'],   ['backFoot_R', 'backLegLower_R'],
];

// The mounted rig = QUADRUPED_BONES + every humanoid bone except 'root',
// renamed with the RIDER_PREFIX ('rider_hips', 'rider_spine', ...).
// 'rider_hips' is a child of 'saddle'.
export const RIDER_PREFIX = 'rider_';

// Rig object returned by createRig() (src/rig/index.js):
// {
//   type: 'humanoid' | 'mounted',
//   options: {...},                       // what was passed in
//   root: THREE.Bone,                     // bone named 'root'
//   bones: { [name]: THREE.Bone },        // every bone by name
//   skeleton: THREE.Skeleton,
//   dims: {                               // measurements in metres (for the modeler)
//     height,                             // total standing height (to top of head / mount head)
//     // humanoid (or rider_* equivalents on mounted rigs are under dims.rider):
//     hipHeight, spineLength, chestLength, neckLength, headSize,
//     shoulderWidth, upperArmLength, lowerArmLength, handLength,
//     hipWidth, upperLegLength, lowerLegLength, footLength,
//     torsoWidth, torsoDepth,
//     // mounted only:
//     mount: { backHeight, bodyLength, bodyWidth, legLength, neckLength, headLength },
//     rider: { ...humanoid dims of the rider... },
//   },
// }
// Rig API (src/rig/index.js) — implemented by the RIGGER:
//   createRig(type, options) -> Rig
//       humanoid options: { build: 'normal'|'bulky'|'thin', height?: number }
//       mounted  options: { mount: 'horse'|'wolf', riderBuild: 'normal'|'bulky'|'thin' }
//   attachToBone(rig, boneName, object3D) -> object3D   (rigid binding; keeps object's local transform)
//   boneWorldPosition(rig, boneName, target?: THREE.Vector3) -> THREE.Vector3
//   createSkeletonHelper(rig) -> THREE.SkeletonHelper    (debug)

// ---------------------------------------------------------------------------
// Animations (owned by the ANIMATOR, src/anim/)
// ---------------------------------------------------------------------------
export const ANIMS = {
  IDLE: 'idle',     // loop
  WALK: 'walk',     // loop, played at a speed matching unit.speed (see animator API)
  ATTACK: 'attack', // one-shot; variant chosen by the unit's attackStyle
  WORK: 'work',     // loop; worker chopping / mining / building (hammer-like swing)
  DIE: 'die',       // one-shot, clamps on the last frame (lying on the ground)
  RUN: 'run',       // Phase 6: loop, fast movement (mounted gallop / sprint)
  LEVELUP: 'levelup', // one-shot, hero level-up celebration (every rig); play idle afterwards
};

export const ATTACK_STYLES = {
  SWORD: 'sword',   // one-handed horizontal/diagonal slash with hand_R
  AXE2H: 'axe2h',   // two-handed overhead chop
  BOW: 'bow',       // draw and release (hand_L holds bow forward, hand_R pulls)
  THROW: 'throw',   // overhand throw with hand_R
  LANCE: 'lance',   // mounted thrust (rider)
  CAST: 'cast',     // spellcaster: staff (hand_R) raised, both arms thrust forward, release a spell
  BITE: 'bite',     // creature/mount bite (unused by units now, reserved)
};

// Animator API (src/anim/index.js) — implemented by the ANIMATOR:
//   createAnimator(model) -> Animator         // model = object from buildUnitModel()
//   Animator:
//     play(name, { fade = 0.15, duration?: number, speed?: number })
//         duration: stretch/shrink a one-shot to exactly this many seconds (attacks).
//         speed: timeScale for loops (walk uses speed = unitSpeed / model.strideSpeed).
//     update(dt)                              // call every frame
//     current -> string                       // name of the active clip
//     hitTime(name='attack') -> number        // 0..1 fraction where the blow lands / missile releases
//     dispose()
//   getClips(rig, attackStyle) -> { idle, walk, attack, work, die } THREE.AnimationClip
//
// Clips animate `.quaternion` tracks on named bones, plus at most `.position`
// on 'hips' / 'body' / 'rider_hips' (computed from the rig's rest positions so
// they work for every build). NEVER animate 'root' — the game moves the unit.

// ---------------------------------------------------------------------------
// Models (owned by the MODELER, src/models/)
// ---------------------------------------------------------------------------
// Models API (src/models/index.js) — implemented by the MODELER:
//   buildUnitModel(unitTypeId, teamColor) -> UnitModel
//     UnitModel = {
//       root: THREE.Object3D,        // add to scene; contains the rig root bone + meshes
//       rig: Rig,                    // from createRig()
//       unitTypeId, attackStyle,     // copied from UNIT_VISUALS
//       height: number,              // for health-bar placement
//       radius: number,              // selection circle radius
//       strideSpeed: number,         // ground speed (m/s) the walk clip looks right at, speed 1
//       projectileBone?: string,     // bone where missiles spawn (ranged units)
//     }
//   buildBuildingModel(buildingTypeId, teamColor) -> THREE.Object3D
//       userData: { footprint: [w, d] (cells), height, buildingTypeId }
//       Optional: userData.setProgress(t: 0..1) to show construction stages.
//   buildPropModel(propId, seed = 0) -> THREE.Object3D   // tree, goldmine, rock
//       userData: { footprint: [w, d], height }
//   buildProjectileModel(kind) -> THREE.Object3D          // points along +Z
//   disposeModel(object3D)                                // only frees non-shared resources
//
// Style (Phase 6 — REPLACES the old low-poly rule): detailed, smooth,
// stylised high-fantasy. NO visible polygon facets: smooth shading
// (flatShading: false), enough segments for round silhouettes, organic shapes
// (lathe/capsule/sculpted deformed spheres, bevelled armour plates), faces with
// eyes/brows/nose/mouth/teeth, layered clothing and armour. Characters are
// SKINNED: body + clothing are SkinnedMesh bound to the rig with smooth
// weights across joints (via the rig's skinGeometry); only hard props
// (weapons, shields, helmets, staffs) are rigid on bones. Detail comes from the
// art module's procedural DataTextures (colour/normal/roughness) + geometry.
// Budget per unit ~6–12k triangles, ≤ 6 draw calls (merge per material).
// No external textures or downloaded assets. Cache geometries/materials per
// type and share them between instances; team-coloured parts use one cached
// material per (teamColor). Cast shadows on meshes (castShadow = true).

export const PROJECTILES = {
  ARROW: 'arrow', SPEAR: 'spear', BONE: 'bone', BOLT: 'bolt',
  FIREBALL: 'fireball',   // human mage: glowing orange orb with a short flame trail
  SPIRIT: 'spirit',       // orc shaman: crackling blue-white lightning orb
  SHADOW: 'shadow',       // undead necromancer: purple-black skull wisp
};

// Theme: high-fantasy medieval war — knights, wizards, orc shamans and
// necromancers. Warcraft-like in GENRE and mood only: every name, character and
// design here is original. Never copy another game's units, names or art.

// Unit visuals: what the modeler builds and which rig/attack style it uses.
export const UNIT_VISUALS = {
  // Human Kingdom
  human_worker:    { faction: 'human',  name: 'Serf',            rig: 'humanoid', build: 'normal', attackStyle: 'sword', tool: 'hammer',   desc: 'peasant in a tunic and cap, carries a hammer' },
  human_swordsman: { faction: 'human',  name: 'Swordsman',       rig: 'humanoid', build: 'normal', attackStyle: 'sword', desc: 'chainmail, tabard in team colour, kite shield on hand_L, sword in hand_R, open helmet' },
  human_archer:    { faction: 'human',  name: 'Longbowman',      rig: 'humanoid', build: 'normal', attackStyle: 'bow',   projectile: 'arrow', desc: 'green hood, leather jerkin, quiver, longbow in hand_L' },
  human_mage:      { faction: 'human',  name: 'Battle Mage',     rig: 'humanoid', build: 'normal', attackStyle: 'cast',  projectile: 'fireball', caster: true, desc: 'tall pointed wizard hat, flowing robe in team colour with gold trim, long beard, wooden staff with glowing orange crystal in hand_R' },
  human_knight:    { faction: 'human',  name: 'Knight',          rig: 'mounted',  mount: 'horse', riderBuild: 'normal', attackStyle: 'lance', desc: 'plate armour, great helm with plume, lance, barded horse with team-colour caparison' },
  // Orc Clans
  orc_worker:      { faction: 'orc',    name: 'Drudge',          rig: 'humanoid', build: 'bulky',  attackStyle: 'sword', tool: 'pickaxe',  desc: 'hunched green orc, loincloth, pickaxe' },
  orc_brute:       { faction: 'orc',    name: 'Brute',           rig: 'humanoid', build: 'bulky',  attackStyle: 'axe2h', desc: 'big orc, tusks, spiked shoulder pad, huge two-handed axe' },
  orc_thrower:     { faction: 'orc',    name: 'Spear Thrower',   rig: 'humanoid', build: 'bulky',  attackStyle: 'throw', projectile: 'spear', desc: 'lean-ish orc, mohawk, bundle of spears on back' },
  orc_shaman:      { faction: 'orc',    name: 'Storm Shaman',    rig: 'humanoid', build: 'bulky',  attackStyle: 'cast',  projectile: 'spirit', caster: true, desc: 'old hunched orc, wolf-skull headdress with feathers, fur mantle, totem staff with crackling blue orb, war paint' },
  orc_wolfrider:   { faction: 'orc',    name: 'Wolf Rider',      rig: 'mounted',  mount: 'wolf', riderBuild: 'bulky', attackStyle: 'sword', desc: 'orc on a big grey wolf, wields a curved blade' },
  // Undead Legion
  undead_worker:   { faction: 'undead', name: 'Gravedigger',     rig: 'humanoid', build: 'thin',   attackStyle: 'sword', tool: 'shovel',   desc: 'hooded skeletal figure in tattered robe, shovel' },
  undead_skeleton: { faction: 'undead', name: 'Skeleton Warrior',rig: 'humanoid', build: 'thin',   attackStyle: 'sword', desc: 'bare bones skeleton, rusty sword, round broken shield, glowing eyes' },
  undead_archer:   { faction: 'undead', name: 'Bone Archer',     rig: 'humanoid', build: 'thin',   attackStyle: 'bow',   projectile: 'bone', desc: 'skeleton with tattered cloak and a bone bow' },
  undead_necromancer:{ faction: 'undead', name: 'Necromancer',   rig: 'humanoid', build: 'thin',   attackStyle: 'cast',  projectile: 'shadow', caster: true, desc: 'gaunt skeletal sorcerer in a high-collared black-purple robe, bone crown, scythe-staff topped with a glowing purple skull' },
  undead_rider:    { faction: 'undead', name: 'Dread Rider',     rig: 'mounted',  mount: 'horse', riderBuild: 'thin', attackStyle: 'lance', desc: 'armoured skeleton on a skeletal horse with ghostly green glow' },
  // Heroes (one per faction, unique, level 1–5, carry a 6-slot inventory).
  // heightScale is passed to createRig as options.height = base height * heightScale.
  human_hero:      { faction: 'human',  name: 'Lionheart Champion', hero: true, rig: 'humanoid', build: 'normal', heightScale: 1.15, attackStyle: 'sword', desc: 'gleaming gold-trimmed plate, lion-mane helm, long team-colour cape, big warhammer in hand_R, tower shield with a sun emblem' },
  orc_hero:        { faction: 'orc',    name: 'Bloodtusk Warlord',  hero: true, rig: 'humanoid', build: 'bulky',  heightScale: 1.15, attackStyle: 'axe2h', desc: 'enormous stocky orc, giant forearms and fists, horned iron helm, huge tusks, war-banner on the back, massive cleaver' },
  undead_hero:     { faction: 'undead', name: 'Grave Sovereign',    hero: true, rig: 'humanoid', build: 'thin',   heightScale: 1.15, attackStyle: 'sword', desc: 'tall skeletal king, jagged bone crown, tattered royal robe and cape, glowing rune greatsword, ghost-green eye flames' },
  // Neutral creeps guarding mines and item drops (faction 'neutral', no team colour — use NEUTRAL palette).
  neutral_bandit:  { faction: 'neutral', name: 'Road Bandit',  rig: 'humanoid', build: 'normal', attackStyle: 'sword', desc: 'masked brigand, patched hood, leather vest, short sword and torch-brown cloak' },
  neutral_ogre:    { faction: 'neutral', name: 'Hill Ogre',    rig: 'humanoid', build: 'bulky',  heightScale: 1.5, attackStyle: 'axe2h', desc: 'huge dim-witted ogre, pot belly, one eye bigger than the other, tree-trunk club' },
  neutral_golem:   { faction: 'neutral', name: 'Moss Golem',   rig: 'humanoid', build: 'bulky',  heightScale: 1.3, attackStyle: 'axe2h', desc: 'chunky stone body with moss and glowing crystal core, boulder fists (no weapon)' },
};

// Building visuals. Footprints in cells (CELL_SIZE). Model must fit inside.
export const BUILDING_VISUALS = {
  human_hall:      { faction: 'human',  name: 'Keep',            footprint: [5, 5], desc: 'stone keep with towers, banners in team colour' },
  human_barracks:  { faction: 'human',  name: 'Barracks',        footprint: [4, 4], desc: 'timber-framed hall with stone base, weapon rack' },
  human_farm:      { faction: 'human',  name: 'Farm',            footprint: [3, 3], desc: 'thatched cottage with a small fenced field' },
  human_sanctum:   { faction: 'human',  name: 'Arcane Sanctum',  footprint: [4, 4], desc: 'white-stone wizard tower with a blue conical roof, floating runes/crystals, trains Battle Mages' },
  human_tower:     { faction: 'human',  name: 'Guard Tower',     footprint: [2, 2], desc: 'round stone tower with crenellations', projectile: 'arrow' },
  orc_hall:        { faction: 'orc',    name: 'War Lodge',       footprint: [5, 5], desc: 'huge hide-and-timber lodge with spikes and skulls' },
  orc_barracks:    { faction: 'orc',    name: 'Fighting Pit',    footprint: [4, 4], desc: 'palisade ring with spiked logs, war drums' },
  orc_farm:        { faction: 'orc',    name: 'Hide Hut',        footprint: [3, 3], desc: 'round hut of hides on bent poles' },
  orc_spiritlodge: { faction: 'orc',    name: 'Spirit Lodge',    footprint: [4, 4], desc: 'hide tent around a great totem pole with glowing blue eyes, bone chimes, trains Storm Shamans' },
  orc_tower:       { faction: 'orc',    name: 'Lookout',         footprint: [2, 2], desc: 'rickety wooden lookout platform with spikes', projectile: 'spear' },
  undead_hall:     { faction: 'undead', name: 'Bone Citadel',    footprint: [5, 5], desc: 'dark spired citadel of bone and black stone, green glow' },
  undead_barracks: { faction: 'undead', name: 'Ossuary',         footprint: [4, 4], desc: 'crypt with bone arches and a sunken doorway' },
  undead_farm:     { faction: 'undead', name: 'Tombstone Field', footprint: [3, 3], desc: 'cluster of graves and a small mausoleum' },
  undead_altar:    { faction: 'undead', name: 'Altar of Shadows',footprint: [4, 4], desc: 'black stone altar ringed by bone pillars, purple flames, trains Necromancers' },
  undead_tower:    { faction: 'undead', name: 'Spirit Spire',    footprint: [2, 2], desc: 'twisted obelisk with a floating green orb', projectile: 'bolt' },
};

// Items: dropped by neutral creeps, carried by heroes (6 slots). Stats live in
// src/game/data.js (engineer). The modeler builds a small ground model per item
// (buildItemModel); the HUD draws icons from `glyph` + `color`.
export const ITEM_VISUALS = {
  potion_heal:   { name: 'Healing Draught',   color: 0xff3b4a, glyph: '♥', desc: 'red potion bottle' },
  potion_mana:   { name: 'Mana Phial',        color: 0x3b8bff, glyph: '✦', desc: 'blue potion bottle' },
  ring_might:    { name: 'Ring of Might',     color: 0xffb020, glyph: '◎', desc: 'chunky gold ring with a red gem' },
  boots_haste:   { name: 'Windstep Boots',    color: 0x40d0a0, glyph: '➹', desc: 'pair of green winged boots' },
  amulet_ward:   { name: 'Warding Amulet',    color: 0xb070ff, glyph: '✧', desc: 'purple gem pendant on a chain' },
  tome_wisdom:   { name: 'Tome of Wisdom',    color: 0xf0e070, glyph: '❖', desc: 'thick glowing book' },
  blade_ember:   { name: 'Emberforged Blade', color: 0xff6a20, glyph: '⚔', desc: 'short sword with a glowing orange edge' },
  scroll_return: { name: 'Scroll of Return',  color: 0xe8dcc0, glyph: '✉', desc: 'rolled parchment with a wax seal' },
};

export const PROP_VISUALS = {
  tree:     { footprint: [1, 1], desc: 'stylised pine/oak; vary by seed (height, shape, colour)' },
  goldmine: { footprint: [3, 3], desc: 'rocky mound with a timber-framed entrance and gold nuggets' },
  rock:     { footprint: [1, 1], desc: 'grey boulder; vary by seed' },
};

// ---------------------------------------------------------------------------
// Models API additions (MODELER)
//   buildItemModel(itemId) -> THREE.Object3D   // ~0.5 m ground pickup, sits on y = 0, slight emissive glow
// Units with `hero: true` / `heightScale` build their rig with
//   createRig(rig, { build, height: baseHeight(build) * heightScale })
// Neutral units get teamColor = null -> use FACTIONS.neutral palette.

// ---------------------------------------------------------------------------
// Art direction (owned by the ART DIRECTOR, src/art/index.js)
//   PALETTES: { human, orc, undead, neutral } -> { primary, secondary, accent, skin, metal, wood, cloth, glow, ... } (vivid)
//   TEAM_COLORS_VIVID: number[]            // saturated team colours (replace TEAM_COLORS usage)
//   TERRAIN: { grassLow, grassHigh, dirt, cliff, cliffTop, sand, water, ... } colours per elevation band
//   UI_THEME: { css variables for the HUD }
//   setupScene(scene, renderer, { quality: 'high'|'low' }) -> { sun, hemi, update(cameraTarget) }
//       lights, sky gradient/background, fog, tone mapping, shadow settings. Used by the game and the viewer.
//   makeMaterial(color, kind = 'matte'|'metal'|'cloth'|'skin'|'glow'|'bone'|'stone'|'wood') -> cached material
// Models use PALETTES/makeMaterial; the game uses TERRAIN/UI_THEME/setupScene.

// ---------------------------------------------------------------------------
// Terrain elevation (owned by the ENGINEER, src/game/)
// The map has height levels (0, 1, 2 plateaus, ~2 m per level) joined by ramps,
// with steep rocky cliffs between levels. Models are always built with their
// origin at y = 0; the game places them at world.heightAt(x, z). Buildings
// need flat ground under their whole footprint. Cliffs block movement; ramps
// do not. High-ground rule: attacks from lower ground on a higher target have
// a 25% miss chance; units on higher ground get +2 sight.

// ===========================================================================
// PHASE 6 — detail & technology (smooth skinned characters, AO, VFX, physics,
// fog of war, smooth animation)
// ===========================================================================

// Rig API additions (RIGGER, src/rig/index.js)
//   skinGeometry(rig, geometry, opts?) -> THREE.SkinnedMesh
//       geometry is authored in REST pose in rig-root space; computes
//       skinIndex/skinWeight automatically (up to 4 influences, smooth falloff
//       across joints, cloth vertices follow cape_/tabard_ chains), binds to
//       rig.skeleton. opts: { material, bones?: [names] to restrict, falloff }.
//   solveTwoBoneIK(rig, upperName, lowerName, endName, targetWorld, poleWorld?)
//       rotates the two bones so the end bone reaches the target (foot on
//       terrain, hand on weapon). Works after the mixer has posed the rig.
//   getRagdollSpec(rig) -> [{ bone, parent, radius, length, limits: { swing, twist } }]
//       capsule per main bone + joint limits, used by the physics engine.
// Mounted rigs also get rider_jaw, rider_cape_*, rider_tabard_*.

// Art API additions (ART DIRECTOR, src/art/)
//   getTexture(kind, opts?) -> cached THREE.DataTexture (Node-safe, no canvas)
//       kinds: 'noise', 'fabric', 'leather', 'metal', 'stone', 'wood', 'skin',
//       'bone', 'fur', 'bark', 'grass', 'dirt', 'rock', plus '<kind>_normal'.
//   makeMaterial(color, kind, opts?) now returns SMOOTH materials with the
//       matching detail/normal/roughness maps (flatShading false).
//   src/art/postfx.js (browser only, NOT imported by index.js):
//   createPostFX(renderer, scene, camera, { quality: 'high'|'medium'|'low' })
//       -> { render(dt), setSize(w, h), setQuality(q), dispose() }
//       ambient occlusion (GTAO/SAO), bloom for emissive glows, colour grade,
//       anti-aliasing (SMAA/FXAA). 'low' = no AO.

// VFX API (VFX ARTIST, src/vfx/index.js) — Node-safe to import & construct
//   createVFX(scene, { quality }) -> VFX
//   VFX.spawn(effectId, params) -> handle   params: { position, target?, color?, scale?, follow?: Object3D, duration? }
//   VFX.update(dt, camera?)   VFX.stop(handle)   VFX.dispose()
export const VFX_EFFECTS = [
  'hit_spark', 'hit_blood', 'hit_bone', 'dust_puff', 'footstep_dust',
  'arrow_trail', 'spear_trail', 'fireball_trail', 'fireball_explode',
  'spirit_bolt', 'chain_spark_arc', 'shadow_bolt', 'shadow_burst',
  'flame_burst', 'raise_bones', 'rallying_strike', 'earthshaker_slam', 'soul_drain',
  'levelup', 'heal', 'mana', 'aura_pulse', 'item_glint', 'item_pickup',
  'building_fire', 'building_collapse', 'construction_dust', 'tree_fall',
  'death_soul', 'selection_pulse', 'rally_flag', 'miss_text',
];

// Animator API additions (ANIMATOR, src/anim/)
//   animator.update(dt, ctx?)  ctx: { groundAt?(x, z) -> y, worldMatrix?, velocity?: Vector3, turnRate? }
//       smooth crossfades, procedural layers: breathing, cloth spring chains
//       (cape_/tabard_), head look, foot IK to terrain via the rig's IK,
//       lean into turns, speed-blended walk/run.
//   animator.hit(direction: Vector3, strength = 1)   // additive flinch
//   animator.setMoveSpeed(metresPerSecond)           // blends idle/walk/run
//   ANIMS gains 'run' (loop) for fast units.

// Physics (ENGINEER, src/game/physics.js) — cosmetic only, never changes
// gameplay results. Engine: @dimforge/rapier3d-compat (WASM inlined).
//   ragdolls on death (from getRagdollSpec), building collapse debris,
//   chopped trees falling, dropped items bouncing, projectiles sticking,
//   corpses settling on slopes. Terrain = heightfield collider.
// Fog of war (ENGINEER): per-player explored/visible grid from unit/building
//   sight, terrain darkening shader, enemy units/buildings hidden outside
//   vision (buildings remembered as last seen), minimap fog.

// ---------------------------------------------------------------------------
// Phase 7 — Atmosphere & colour (look reference: painterly, saturated-but-rich
// MOBA/RTS fantasy grading; warm golden key light, cool teal/violet shadows,
// deep jewel-tone foliage instead of neon lime. ORIGINAL — no copied assets).
// ---------------------------------------------------------------------------
// Art (ART DIRECTOR, src/art/):
//   LIGHTING / PALETTES / TERRAIN retuned to the new look.
//   createAtmosphere(scene, { quality, mapSize, getHeight? }) -> Atmosphere
//     height fog + distance fog with sun-tinted in-scatter, patched into
//     standard materials (incl. terrain) via a shared shader chunk;
//     Atmosphere.update(dt, camera)   .setQuality(q)   .dispose()
//     Atmosphere.params: { heightFogDensity, heightFogTop, distNear, distFar, sunScatter }
//   postfx GRADE becomes a full colour-correction stage:
//     lift/gamma/gain, split toning (shadows/highlights), contrast curve,
//     saturation + vibrance, vignette; GRADE presets by name
//     ('default', 'undead_dusk', 'battle'); postfx.setGrade(nameOrObject, blendSeconds?)
// VFX (VFX ARTIST, src/vfx/):
//   createAmbient(scene, { quality, seed, bounds:{minX,maxX,minZ,maxZ}, getHeight?(x,z) }) -> Ambient
//     camera-centred pooled environment particles: drifting dust motes / pollen
//     in sunlight, fireflies near trees at low height, falling leaves, ground
//     mist wisps, faint ash/green spirit motes in undead areas
//     (Ambient.setZone(x, z, radius, 'undead'|'forest'|'meadow')).
//   Ambient.update(dt, camera, isVisible?(x, z) -> bool)   // hidden in fog of war
//   Ambient.setDensity(0..1)   .dispose()
// Engineer integrates both: quality levels, graphics menu toggle
//   "Atmosphere", fog-of-war masking, undead zones around undead bases.
