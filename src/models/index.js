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
import { makeUnitRig } from './unitrig.js';
import * as GLB from './glb.js';

const UNIT_BUILDERS = { ...HUMAN_UNITS, ...ORC_UNITS, ...UNDEAD_UNITS, ...NEUTRAL_UNITS };

// Fallback ground speeds (m/s at speed 1) matching the walk clips in src/anim,
// used only if animStrideSpeed() throws or returns a bad value.
const FALLBACK_STRIDE = {
  'humanoid:normal': 1.68, 'humanoid:bulky': 1.72, 'humanoid:thin': 1.66,
  'mounted:horse': 5.9, 'mounted:wolf': 4.25,
};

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
  const rig = makeUnitRig(unitTypeId);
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

// ---- GLB source: the user's Blender models bound to OUR rig (see glb.js) ----------------------------------
function buildGlbTemplate(unitTypeId, teamColor) {
  const v = UNIT_VISUALS[unitTypeId];
  const g = GLB.fillRigFromGlb(unitTypeId, teamColor);
  const { rig } = g;
  const root = new THREE.Group();
  root.name = unitTypeId;
  root.add(rig.root);
  if (g.aura) root.add(g.aura);
  const model = {
    root, rig, unitTypeId, attackStyle: v.attackStyle,
    height: g.extra.height ?? rig.dims.height,
    radius: g.extra.radius ?? Math.max(0.4, (rig.dims.shoulderWidth || 0.8) * 0.6),
    strideSpeed: strideFor(rig, v),
  };
  if (g.extra.projectileBone) model.projectileBone = g.extra.projectileBone;
  else if (v.projectile) model.projectileBone = 'hand_R';
  root.userData.unitTypeId = unitTypeId;
  root.userData.source = 'glb';
  root.userData.glbStats = g.stats;
  if (g.farGroup.children.length) { root.add(g.farGroup); model.lod = { far: g.farGroup }; attachLodApi(model); }
  root.traverse((o) => { if (o.geometry) o.geometry.userData.shared = true; });
  return model;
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

// ---- model source toggle ---------------------------------------------------------------------------------
// 'procedural' (default) = the code-built models in this folder; 'glb' = the Blender GLBs in assets/models.
// With 'glb', every builder falls back PER ID to procedural when the GLB is not preloaded or fails to build
// (reason kept in glbFallbacks()). Every builder also accepts { source } in its last argument to force one.
let SOURCE = 'procedural';
const FALLBACKS = {};
export function setModelSource(source) {
  if (source !== 'glb' && source !== 'procedural') throw new Error(`setModelSource: "${source}" (use 'glb' or 'procedural')`);
  SOURCE = source;
}
export function getModelSource() { return SOURCE; }
/** { 'kind:id': reason } for every id that fell back to procedural while the source was 'glb'. */
export function glbFallbacks() { return { ...FALLBACKS }; }
/** Fetch + parse the GLBs (async, call once at start-up after setModelSource('glb')). Resolves { loaded, failed, ms }. */
export function preloadGlbModels(filter) { return GLB.preloadGlbModels(filter); }
export { loadGlbModel, glbStatus, glbStats, loadGlbManifest } from './glb.js';

const useGlb = (o, kind, id) => {
  if ((o?.source ?? SOURCE) !== 'glb') return false;
  if (GLB.isGlbReady(kind, id)) return true;
  FALLBACKS[`${kind}:${id}`] = GLB.glbStatus().failed[`${kind}:${id}`] || 'not preloaded or not in manifest';
  return false;
};
function tryGlb(kind, id, fn) {
  try { return fn(); } catch (e) { FALLBACKS[`${kind}:${id}`] = String(e && e.message || e); console.warn(`[models] GLB ${kind}:${id} failed, using procedural:`, e); return null; }
}

/** Cached per (unit type, team colour): the first call builds a template, every call returns a cheap skeleton clone. */
export function buildUnitModel(unitTypeId, teamColor = 0x2a6fdb, opts) {
  const glb = useGlb(opts, 'unit', unitTypeId);
  const key = `${glb ? 'glb:' : ''}${unitTypeId}|${teamColor}`;
  let t = TEMPLATES.get(key);
  if (!t && glb) { t = tryGlb('unit', unitTypeId, () => buildGlbTemplate(unitTypeId, teamColor)); if (t) TEMPLATES.set(key, t); }
  if (!t) {
    const pk = `${unitTypeId}|${teamColor}`;
    t = TEMPLATES.get(pk);
    if (!t) { t = buildTemplate(unitTypeId, teamColor); TEMPLATES.set(pk, t); }
  }
  return instantiate(t);
}
GLB.setGlbUnitBuilder((id, tc) => buildUnitModel(id, tc, { source: 'glb' }));

export function buildBuildingModel(buildingTypeId, teamColor = 0x2a6fdb, opts) {
  const v = BUILDING_VISUALS[buildingTypeId];
  if (!v) throw new Error(`buildBuildingModel: unknown building "${buildingTypeId}"`);
  if (useGlb(opts, 'building', buildingTypeId)) {
    const m = tryGlb('building', buildingTypeId, () => GLB.buildGlbStatic('building', buildingTypeId, { teamColor }));
    if (m) return m;
  }
  return buildBuilding(buildingTypeId, teamColor, v);
}

/** Ground pickup for an ITEM_VISUALS id (~0.5 m, sits on y = 0). */
export function buildItemModel(itemId, opts) {
  if (useGlb(opts, 'item', itemId)) { const m = tryGlb('item', itemId, () => GLB.buildGlbStatic('item', itemId)); if (m) return m; }
  return buildItem(itemId);
}
/** Arena landmarks: human_core | orc_core | undead_core | fountain | shop. userData.update(dt) animates, setProgress(t) grows/collapses. */
export function buildArenaModel(id, teamColor = 0x2a6fdb, opts) {
  if (useGlb(opts, 'arena', id)) { const m = tryGlb('arena', id, () => GLB.buildGlbStatic('arena', id, { teamColor })); if (m) return m; }
  return buildArena(id, teamColor);
}
/** Small cloth pouch with a rarity-coloured tie (ground marker for gold stacks). */
export function buildLootBag(rarity = 'common') { return buildLoot(rarity); }
export function buildPropModel(propId, seed = 0, opts) {
  if (useGlb(opts, 'prop', propId)) { const m = tryGlb('prop', propId, () => GLB.buildGlbStatic('prop', propId, { seed })); if (m) return m; }
  return buildProp(propId, seed);
}
export function buildProjectileModel(kind, opts) {
  if (useGlb(opts, 'projectile', kind)) { const m = tryGlb('projectile', kind, () => GLB.buildGlbStatic('projectile', kind)); if (m) return m; }
  return buildProjectile(kind);
}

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
