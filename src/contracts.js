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
// Style: stylised low-poly, flat shading (MeshStandardMaterial flatShading:true
// or MeshLambertMaterial), simple primitives and custom BufferGeometry.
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

export const PROP_VISUALS = {
  tree:     { footprint: [1, 1], desc: 'stylised pine/oak; vary by seed (height, shape, colour)' },
  goldmine: { footprint: [3, 3], desc: 'rocky mound with a timber-framed entrance and gold nuggets' },
  rock:     { footprint: [1, 1], desc: 'grey boulder; vary by seed' },
};
