// getClips(rig, attackStyle): builds (and caches) { idle, walk, attack, work, die } for a rig.
import { buildClip, restState, poseRig, worldPos, solveBlades } from './keys.js';
import { keysFrom, idleSpecs, levelupSpecs, BULKY_WALK_DUR, walkSpecs, runSpecs, RUN_DUR, workSpecs, attackSpecs, dieSpecs, WEAPON_TILT, jawFn, lagFor } from './humanoid.js';
import { buildMountedClips } from './mounted.js';

const cache = new Map();

function humanoidClips(rig, style, rest) {
  const build = rig.options.build || 'normal';
  const feet = ['foot_L', 'foot_R'];
  poseRig(rig, rest, {}, {});
  const restMin = Math.min(...feet.map((f) => worldPos(rig, f).y));
  const ground = { bones: feet, posBone: 'hips', restMin };
  const tension = build === 'thin' ? 0.72 : 1;       // undead: snappier stop-and-go interpolation
  const clips = {};
  const jaw = (kind, hit) => ({ bone: 'jaw', fn: jawFn(kind, build, hit) });
  const base = (kind, hit) => ({ tension, lag: lagFor(kind, build), jaw: jaw(kind, hit) });

  // casters carry the staff upright while idling / walking (wrist solved per key)
  const staff = style === 'cast';
  const upright = (specs) => (staff ? specs.map((s) => ({ ...s, bl: [0, 1, 0.12] })) : specs);
  const preStaff = staff ? (ks) => solveBlades(rig, rest, ks, WEAPON_TILT.cast) : null;
  clips.idle = buildClip(rig, rest, 'idle', build === 'thin' ? 2.2 : 2.6, keysFrom(upright(idleSpecs(style, build)), build), { loop: true, ground, pre: preStaff, ...base('idle') });

  const strideOf = (clip, dur, duty) => {
    let zmin = Infinity, zmax = -Infinity;
    for (const k of clip.userData.keys) {
      poseRig(rig, rest, k.p, {});
      const z = worldPos(rig, 'foot_L').z - worldPos(rig, 'hips').z;
      zmin = Math.min(zmin, z); zmax = Math.max(zmax, z);
    }
    return (zmax - zmin) / (duty * dur);
  };
  const wdur = build === 'bulky' ? BULKY_WALK_DUR : 1.0;
  const walk = buildClip(rig, rest, 'walk', wdur, keysFrom(upright(walkSpecs(style, build)), build), { loop: true, ground, pre: preStaff, ...base('walk') });
  walk.userData.strideSpeed = strideOf(walk, wdur, 0.5);   // foot travel over a stance phase (half a cycle)
  clips.walk = walk;

  const rdur = RUN_DUR[build];
  const hop = 0.035 * (rig.dims.height / 1.8);
  const run = buildClip(rig, rest, 'run', rdur, keysFrom(upright(runSpecs(style, build)), build), {
    loop: true, ground, pre: preStaff, ...base('run'),
    post: (k) => { const h = k.pos.hips; h[1] += hop * 0.5 * (1 + Math.cos(4 * Math.PI * (k.t - 0.25))); },
  });
  run.userData.strideSpeed = strideOf(run, rdur, 0.38);    // shorter ground contact in a run
  clips.run = run;

  clips.work = buildClip(rig, rest, 'work', 1.0, keysFrom(workSpecs(), build), { loop: true, ground, pre: (ks) => solveBlades(rig, rest, ks, WEAPON_TILT.work), ...base('work') });

  const a = attackSpecs(style, build);
  clips.attack = buildClip(rig, rest, 'attack', a.dur, keysFrom(a.specs, build), { ground, pre: (ks) => solveBlades(rig, rest, ks, WEAPON_TILT[style] || 0), ...base('attack', a.hit) });
  clips.attack.userData.hitTime = a.hit;

  clips.levelup = buildClip(rig, rest, 'levelup', 1.3, keysFrom(levelupSpecs(style), build), { ground: { ...ground, liftOnly: true }, pre: WEAPON_TILT[style] ? (ks) => solveBlades(rig, rest, ks, WEAPON_TILT[style]) : null, ...base('levelup') });

  const hipLie = Math.max(0.1, rig.dims.torsoDepth * 0.5 + 0.03) - rig.dims.hipHeight;
  clips.die = buildClip(rig, rest, 'die', 1.2, keysFrom(dieSpecs(build, hipLie), build), { ground: { ...ground, liftOnly: true }, pre: WEAPON_TILT[style] ? (ks) => solveBlades(rig, rest, ks, WEAPON_TILT[style]) : null, ...base('die'), tension: 1 });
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
