// Rig factory shared by the procedural builders and the GLB loader: the exact createRig() options
// buildUnitModel uses for each UNIT_VISUALS id (same heights, so a GLB authored on that rig lines up).
import { UNIT_VISUALS } from '../contracts.js';
import * as RIG from '../rig/index.js';

// Art bible heights for non-hero orcs (the stocky bulky rig defaults to 1.8 m).
export const ORC_HEIGHT = { orc_worker: 1.7, orc_thrower: 1.85, orc_brute: 2.0, orc_shaman: 2.0 };

export function makeUnitRig(unitTypeId) {
  const v = UNIT_VISUALS[unitTypeId];
  if (!v) throw new Error(`makeUnitRig: unknown unit "${unitTypeId}"`);
  const opts = { build: v.build };
  if (ORC_HEIGHT[unitTypeId]) opts.height = ORC_HEIGHT[unitTypeId];
  if (v.heightScale) {
    const base = typeof RIG.baseHeight === 'function' ? RIG.baseHeight(v.build) : 1.8;
    opts.height = base * v.heightScale;
  }
  return v.rig === 'mounted'
    ? RIG.createRig('mounted', {
      mount: v.mount, riderBuild: v.riderBuild,
      ...(unitTypeId === 'undead_rider' ? { riderHeight: RIG.baseHeight(v.riderBuild) * 1.1 } : {}),
    })
    : RIG.createRig('humanoid', opts);
}
