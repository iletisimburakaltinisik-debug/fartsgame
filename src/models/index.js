// Models API (modeler). See src/contracts.js "Models".
import * as THREE from 'three';
import { UNIT_VISUALS, BUILDING_VISUALS } from '../contracts.js';
import { createRig } from '../rig/index.js';
import { buildPropModel as buildProp } from './props.js';
import { buildProjectileModel as buildProjectile } from './projectiles.js';
import { buildBuilding } from './buildings/index.js';
import { HUMAN_UNITS } from './units/human.js';
import { ORC_UNITS } from './units/orc.js';
import { UNDEAD_UNITS } from './units/undead.js';

const UNIT_BUILDERS = { ...HUMAN_UNITS, ...ORC_UNITS, ...UNDEAD_UNITS };

export function buildUnitModel(unitTypeId, teamColor = 0x2a6fdb) {
  const v = UNIT_VISUALS[unitTypeId];
  const fn = UNIT_BUILDERS[unitTypeId];
  if (!v || !fn) throw new Error(`buildUnitModel: unknown unit "${unitTypeId}"`);
  const rig = v.rig === 'mounted'
    ? createRig('mounted', { mount: v.mount, riderBuild: v.riderBuild })
    : createRig('humanoid', { build: v.build });
  const extra = fn(rig, teamColor) || {};
  const root = new THREE.Group();
  root.name = unitTypeId;
  root.add(rig.root);
  const model = {
    root, rig, unitTypeId, attackStyle: v.attackStyle,
    height: extra.height ?? rig.dims.height,
    radius: extra.radius ?? Math.max(0.4, (rig.dims.shoulderWidth || 0.8) * 0.6),
    strideSpeed: extra.strideSpeed ?? (v.rig === 'mounted' ? 3.0 : 1.4),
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
