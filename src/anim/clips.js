// getClips(rig, attackStyle): builds (and caches) { idle, walk, attack, work, die } for a rig.
import { buildClip, restState, poseRig, worldPos, solveBlades } from './keys.js';
import { keysFrom, idleSpecs, walkSpecs, workSpecs, attackSpecs, dieSpecs, WEAPON_TILT } from './humanoid.js';
import { buildMountedClips } from './mounted.js';

const cache = new Map();

function humanoidClips(rig, style) {
  const build = rig.options.build || 'normal';
  const rest = restState(rig);
  const feet = ['foot_L', 'foot_R'];
  poseRig(rig, rest, {}, {});
  const restMin = Math.min(...feet.map((f) => worldPos(rig, f).y));
  const ground = { bones: feet, posBone: 'hips', restMin };
  const clips = {};

  clips.idle = buildClip(rig, rest, 'idle', build === 'thin' ? 2.2 : 2.6, keysFrom(idleSpecs(style, build), build), { loop: true, ground, densify: 4 });

  const walk = buildClip(rig, rest, 'walk', 1.0, keysFrom(walkSpecs(style, build), build), { loop: true, ground, densify: 4 });
  // stride: foot travel (relative to hips) over a stance phase (half a cycle)
  let zmin = Infinity, zmax = -Infinity;
  for (const k of walk.userData.keys) {
    poseRig(rig, rest, k.p, {});
    const z = worldPos(rig, 'foot_L').z - worldPos(rig, 'hips').z;
    zmin = Math.min(zmin, z); zmax = Math.max(zmax, z);
  }
  walk.userData.strideSpeed = (zmax - zmin) / 0.5;
  clips.walk = walk;

  clips.work = buildClip(rig, rest, 'work', 1.0, keysFrom(workSpecs(), build), { loop: true, ground, densify: 4, pre: (ks) => solveBlades(rig, rest, ks, WEAPON_TILT.work) });

  const a = attackSpecs(style);
  clips.attack = buildClip(rig, rest, 'attack', a.dur, keysFrom(a.specs, build), { ground, densify: 4, pre: (ks) => solveBlades(rig, rest, ks, WEAPON_TILT[style] || 0) });
  clips.attack.userData.hitTime = a.hit;

  const hipLie = Math.max(0.1, rig.dims.torsoDepth * 0.5 + 0.03) - rig.dims.hipHeight;
  clips.die = buildClip(rig, rest, 'die', 1.2, keysFrom(dieSpecs(build, hipLie), build), { ground: { ...ground, liftOnly: true }, densify: 4, pre: WEAPON_TILT[style] ? (ks) => solveBlades(rig, rest, ks, WEAPON_TILT[style]) : null });
  poseRig(rig, rest, {}, {});
  return clips;
}

export function getClips(rig, attackStyle = 'sword') {
  const o = rig.options || {};
  const key = [rig.type, o.build, o.mount, o.riderBuild, o.height, o.riderHeight, attackStyle].join('|');
  let c = cache.get(key);
  if (!c) {
    c = rig.type === 'mounted'
      ? buildMountedClips(rig, restState(rig), attackStyle)
      : humanoidClips(rig, attackStyle);
    // leave the rig in its rest pose
    poseRig(rig, restState(rig), {}, {});
    cache.set(key, c);
  }
  return c;
}
