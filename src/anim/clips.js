// getClips(rig, attackStyle): builds (and caches) { idle, walk, attack, work, die } for a rig.
import { buildClip, restState, poseRig, worldPos, solveBlades } from './keys.js';
import { keysFrom, idleSpecs, levelupSpecs, BULKY_WALK_DUR, walkSpecs, workSpecs, attackSpecs, dieSpecs, WEAPON_TILT } from './humanoid.js';
import { buildMountedClips } from './mounted.js';

const cache = new Map();

function humanoidClips(rig, style, rest) {
  const build = rig.options.build || 'normal';
  const feet = ['foot_L', 'foot_R'];
  poseRig(rig, rest, {}, {});
  const restMin = Math.min(...feet.map((f) => worldPos(rig, f).y));
  const ground = { bones: feet, posBone: 'hips', restMin };
  const clips = {};

  // casters carry the staff upright while idling / walking (wrist solved per key)
  const staff = style === 'cast';
  const upright = (specs) => (staff ? specs.map((s) => ({ ...s, bl: [0, 1, 0.12] })) : specs);
  const preStaff = staff ? (ks) => solveBlades(rig, rest, ks, WEAPON_TILT.cast) : null;
  clips.idle = buildClip(rig, rest, 'idle', build === 'thin' ? 2.2 : 2.6, keysFrom(upright(idleSpecs(style, build)), build), { loop: true, ground, densify: 4, pre: preStaff });

  const wdur = build === 'bulky' ? BULKY_WALK_DUR : 1.0;
  const walk = buildClip(rig, rest, 'walk', wdur, keysFrom(upright(walkSpecs(style, build)), build), { loop: true, ground, densify: 4, pre: preStaff });
  // stride: foot travel (relative to hips) over a stance phase (half a cycle)
  let zmin = Infinity, zmax = -Infinity;
  for (const k of walk.userData.keys) {
    poseRig(rig, rest, k.p, {});
    const z = worldPos(rig, 'foot_L').z - worldPos(rig, 'hips').z;
    zmin = Math.min(zmin, z); zmax = Math.max(zmax, z);
  }
  walk.userData.strideSpeed = (zmax - zmin) / (0.5 * wdur);
  clips.walk = walk;

  clips.work = buildClip(rig, rest, 'work', 1.0, keysFrom(workSpecs(), build), { loop: true, ground, densify: 4, pre: (ks) => solveBlades(rig, rest, ks, WEAPON_TILT.work) });

  const a = attackSpecs(style, build);
  clips.attack = buildClip(rig, rest, 'attack', a.dur, keysFrom(a.specs, build), { ground, densify: 4, pre: (ks) => solveBlades(rig, rest, ks, WEAPON_TILT[style] || 0) });
  clips.attack.userData.hitTime = a.hit;

  clips.levelup = buildClip(rig, rest, 'levelup', 1.3, keysFrom(levelupSpecs(style), build), { ground: { ...ground, liftOnly: true }, densify: 4, pre: WEAPON_TILT[style] ? (ks) => solveBlades(rig, rest, ks, WEAPON_TILT[style]) : null });

  const hipLie = Math.max(0.1, rig.dims.torsoDepth * 0.5 + 0.03) - rig.dims.hipHeight;
  clips.die = buildClip(rig, rest, 'die', 1.2, keysFrom(dieSpecs(build, hipLie), build), { ground: { ...ground, liftOnly: true }, densify: 4, pre: WEAPON_TILT[style] ? (ks) => solveBlades(rig, rest, ks, WEAPON_TILT[style]) : null });
  return clips;
}

export function getClips(rig, attackStyle = 'sword') {
  const o = rig.options || {};
  const key = [rig.type, o.build, o.mount, o.riderBuild, o.height, o.riderHeight, attackStyle].join('|');
  let c = cache.get(key);
  if (!c) {
    const rest = restState(rig);   // captured before any posing
    c = rig.type === 'mounted' ? buildMountedClips(rig, rest, attackStyle) : humanoidClips(rig, attackStyle, rest);
    poseRig(rig, rest, {}, {});    // leave the rig in its rest pose
    cache.set(key, c);
  }
  return c;
}
