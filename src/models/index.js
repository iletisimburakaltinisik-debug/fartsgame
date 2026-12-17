// Models API (modeler). See src/contracts.js "Models".
import * as THREE from 'three';
import { UNIT_VISUALS, BUILDING_VISUALS } from '../contracts.js';
import * as RIG from '../rig/index.js';
const { createRig } = RIG;
import { strideSpeed as animStrideSpeed } from '../anim/index.js';
import { buildPropModel as buildProp } from './props.js';
import { buildProjectileModel as buildProjectile } from './projectiles.js';
import { buildBuilding } from './buildings/index.js';
import { HUMAN_UNITS } from './units/human.js';
import { ORC_UNITS } from './units/orc.js';
import { UNDEAD_UNITS } from './units/undead.js';
import { NEUTRAL_UNITS } from './units/neutral.js';
import { buildItem, buildLootBag as buildLoot } from './items.js';
import { buildArena } from './arena.js';
import { auraDisc } from './units/parts.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { setDetail } from './units/sculpt.js';

const UNIT_BUILDERS = { ...HUMAN_UNITS, ...ORC_UNITS, ...UNDEAD_UNITS, ...NEUTRAL_UNITS };

// Fallback ground speeds (m/s at speed 1) matching the walk clips in src/anim,
// used only if animStrideSpeed() throws or returns a bad value.
const FALLBACK_STRIDE = {
  'humanoid:normal': 1.68, 'humanoid:bulky': 1.72, 'humanoid:thin': 1.66,
  'mounted:horse': 5.9, 'mounted:wolf': 4.25,
};

// Art bible heights for non-hero orcs (the stocky bulky rig defaults to 1.8 m).
const ORC_HEIGHT = { orc_worker: 1.7, orc_thrower: 1.85, orc_brute: 2.0, orc_shaman: 2.0 };

function strideFor(rig, v) {
  try {
    const s = animStrideSpeed(rig, v.attackStyle);
    if (Number.isFinite(s) && s > 0) return s;
  } catch (e) { /* fall through to table */ }
  return v.rig === 'mounted' ? FALLBACK_STRIDE[`mounted:${v.mount}`] : FALLBACK_STRIDE[`humanoid:${v.build}`];
}

const LOD_IDS = new Set([...Object.keys(HUMAN_UNITS), ...Object.keys(ORC_UNITS), ...Object.keys(UNDEAD_UNITS), ...Object.keys(NEUTRAL_UNITS)]);

function buildTemplate(unitTypeId, teamColor) {
  const v = UNIT_VISUALS[unitTypeId];
  const fn = UNIT_BUILDERS[unitTypeId];
  if (!v || !fn) throw new Error(`buildUnitModel: unknown unit "${unitTypeId}"`);
  const opts = { build: v.build };
  if (ORC_HEIGHT[unitTypeId]) opts.height = ORC_HEIGHT[unitTypeId];
  if (v.heightScale) {
    const base = typeof RIG.baseHeight === 'function' ? RIG.baseHeight(v.build) : 1.8;
    opts.height = base * v.heightScale;
  }
  const rig = v.rig === 'mounted'
    ? createRig('mounted', {
      mount: v.mount, riderBuild: v.riderBuild,
      ...(unitTypeId === 'undead_rider' ? { riderHeight: RIG.baseHeight(v.riderBuild) * 1.1 } : {}),
    })
    : createRig('humanoid', opts);
  const extra = fn(rig, v.faction === 'neutral' ? null : teamColor) || {};
  const root = new THREE.Group();
  root.name = unitTypeId;
  root.add(rig.root);
  if (extra.aura) root.add(auraDisc(extra.aura.color, extra.aura.radius));
  const model = {
    root, rig, unitTypeId, attackStyle: v.attackStyle,
    height: extra.height ?? rig.dims.height,
    radius: extra.radius ?? Math.max(0.4, (rig.dims.shoulderWidth || 0.8) * 0.6),
    strideSpeed: strideFor(rig, v),
  };
  if (extra.projectileBone) model.projectileBone = extra.projectileBone;
  else if (v.projectile) model.projectileBone = 'hand_R';
  root.userData.unitTypeId = unitTypeId;
  if (LOD_IDS.has(unitTypeId)) buildFarLod(model, fn, v.faction === 'neutral' ? null : teamColor);
  root.traverse((o) => { if (o.geometry) o.geometry.userData.shared = true; });   // cached template: never disposed per instance
  return model;
}

// ---- far LOD: the same builder run at low detail on the same skeleton (hidden skinned meshes) ------------
function buildFarLod(model, fn, tc) {
  const near = [];
  model.rig.root.traverse((o) => { if (o.isSkinnedMesh && o.userData.lod === 'near') near.push(o); });
  setDetail('far');
  try { fn(model.rig, tc); } finally { setDetail('near'); }
  const far = new THREE.Group(); far.name = 'lod_far';
  const meshes = [];
  model.rig.root.traverse((o) => { if (o.isSkinnedMesh && o.userData.lod === 'far') meshes.push(o); });
  for (const m of meshes) { m.visible = true; far.add(m); }
  far.visible = false;
  model.root.add(far);
  model.lod = { far };
  attachLodApi(model);
}
function attachLodApi(model) {
  const nearMeshes = [];
  model.root.traverse((o) => { if (o.isSkinnedMesh && o.userData.lod === 'near') nearMeshes.push(o); });
  /** model.setLOD('near' | 'far'): swaps the detailed skinned meshes for the light ones (same skeleton, same animation). */
  model.setLOD = (level) => {
    const far = level === 'far';
    for (const m of nearMeshes) m.visible = !far;
    model.lod.far.visible = far;
    model.lodLevel = far ? 'far' : 'near';
  };
  model.lodLevel = 'near';
}

const TEMPLATES = new Map();
function instantiate(t) {
  const root = cloneSkinned(t.root);
  const bones = {}; let rigRoot = null; const skinned = [];
  root.traverse((o) => { if (o.isBone) { bones[o.name] = o; if (!rigRoot && o.name === 'root') rigRoot = o; } if (o.isSkinnedMesh) skinned.push(o); });
  let skeleton = skinned.length ? skinned[0].skeleton : new THREE.Skeleton(t.rig.skeleton.bones.map((b) => bones[b.name]));
  for (const m of skinned) if (m.skeleton !== skeleton) m.bind(skeleton, m.bindMatrix);
  root.updateMatrixWorld(true);
  const rig = { type: t.rig.type, options: t.rig.options, root: rigRoot, bones, skeleton, dims: t.rig.dims };
  const model = { root, rig, unitTypeId: t.unitTypeId, attackStyle: t.attackStyle, height: t.height, radius: t.radius, strideSpeed: t.strideSpeed };
  if (t.projectileBone) model.projectileBone = t.projectileBone;
  if (t.lod) {
    root.traverse((o) => { if (o.name === 'lod_far') model.lod = { far: o }; });
    attachLodApi(model);
  }
  return model;
}

/** Cached per (unit type, team colour): the first call builds a template, every call returns a cheap skeleton clone. */
export function buildUnitModel(unitTypeId, teamColor = 0x2a6fdb) {
  const key = `${unitTypeId}|${teamColor}`;
  let t = TEMPLATES.get(key);
  if (!t) { t = buildTemplate(unitTypeId, teamColor); TEMPLATES.set(key, t); }
  return instantiate(t);
}

export function buildBuildingModel(buildingTypeId, teamColor = 0x2a6fdb) {
  const v = BUILDING_VISUALS[buildingTypeId];
  if (!v) throw new Error(`buildBuildingModel: unknown building "${buildingTypeId}"`);
  return buildBuilding(buildingTypeId, teamColor, v);
}

/** Ground pickup for an ITEM_VISUALS id (~0.5 m, sits on y = 0). */
export function buildItemModel(itemId) { return buildItem(itemId); }
/** Arena landmarks: human_core | orc_core | undead_core | fountain | shop. userData.update(dt) animates, setProgress(t) grows/collapses. */
export function buildArenaModel(id, teamColor = 0x2a6fdb) { return buildArena(id, teamColor); }
/** Small cloth pouch with a rarity-coloured tie (ground marker for gold stacks). */
export function buildLootBag(rarity = 'common') { return buildLoot(rarity); }
export function buildPropModel(propId, seed = 0) { return buildProp(propId, seed); }
export function buildProjectileModel(kind) { return buildProjectile(kind); }

/** Frees only non-shared geometry/materials (cached ones carry userData.shared). */
export function disposeModel(object3D) {
  object3D.traverse((o) => {
    if (o.isMesh || o.isLine || o.isPoints) {
      if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m && !m.userData?.shared) m.dispose();
    }
  });
}

// External CC0 (KayKit-derived) characters. Browser-only builders; nothing loads at import time.
export { loadKayKit, buildOrcWarrior, makeOrcTexture, KAYKIT_NAMES } from './external.js';
