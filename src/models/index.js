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
import { buildItem } from './items.js';
import { auraDisc } from './units/parts.js';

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

export function buildUnitModel(unitTypeId, teamColor = 0x2a6fdb) {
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
    ? createRig('mounted', { mount: v.mount, riderBuild: v.riderBuild })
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
  return model;
}

export function buildBuildingModel(buildingTypeId, teamColor = 0x2a6fdb) {
  const v = BUILDING_VISUALS[buildingTypeId];
  if (!v) throw new Error(`buildBuildingModel: unknown building "${buildingTypeId}"`);
  return buildBuilding(buildingTypeId, teamColor, v);
}

/** Ground pickup for an ITEM_VISUALS id (~0.5 m, sits on y = 0). */
export function buildItemModel(itemId) { return buildItem(itemId); }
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
