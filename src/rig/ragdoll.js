// Ragdoll description (rigger). Node-safe. Consumed by the physics engine (src/game/physics.js).
import * as THREE from 'three';
import { RIDER_PREFIX } from '../contracts.js';

/**
 * getRagdollSpec(rig) -> [{ bone, parent, radius, length, center, axis, mass, limits }]
 *
 * One capsule per main bone, parents first (safe to create bodies/joints in array order).
 *   bone     bone name (the physics body drives this bone)
 *   parent   bone name of the parent ragdoll body, or null for the root body
 *   radius   capsule radius (m)
 *   length   length of the cylindrical part between the two hemisphere centres (m)
 *   center   capsule centre in the BONE'S LOCAL space (rest pose, [x, y, z])
 *   axis     capsule axis in the bone's local space (unit [x, y, z], from the bone origin toward its child)
 *   jointPos the joint anchor in the PARENT ragdoll body's bone frame ([x,y,z], rest pose offset between the two bone origins)
 *   mass     relative mass in kg (sums to roughly a body)
 *   limits   { swing, twist } maximum cone angle / twist in radians for ball joints. Hinges (elbow,
 *            knee) also carry type 'hinge', hingeAxis [1,0,0] and range [min, max] about local X
 *            (contract rotation convention: negative X swings a limb forward).
 * Mounted rigs: mount body/torso/neck/head/legs plus the rider's hips..legs (rider_ prefix), the rider's
 * hips body is parented to the mount's `body`.
 */
export function getRagdollSpec(rig) {
  const spec = [];
  const bone = (n) => rig.bones[n];
  const vlen = (v) => Math.hypot(v.x, v.y, v.z);
  const rest = (n) => { const o = new THREE.Vector3(); for (let b = bone(n); b; b = b.parent && b.parent.isBone ? b.parent : null) o.add(b.position); return o; };

  const add = (name, parent, o) => {
    const b = bone(name);
    if (!b) return;
    const end = o.end ? (typeof o.end === 'string' ? bone(o.end).position.clone() : new THREE.Vector3(...o.end)) : new THREE.Vector3(0, 0.1, 0);
    const L = vlen(end);
    const axis = L > 1e-6 ? end.clone().divideScalar(L) : new THREE.Vector3(0, 1, 0);
    const radius = o.radius;
    const length = Math.max(0.001, L - (o.trim ?? 0) - 2 * radius * (o.capFrac ?? 1));
    const centre = axis.clone().multiplyScalar(L / 2 + (o.shift ?? 0));
    const entry = {
      bone: name, parent, radius, length,
      center: [centre.x, centre.y, centre.z], axis: [axis.x, axis.y, axis.z],
      jointPos: parent ? rest(name).sub(rest(parent)).toArray() : [0, 0, 0],
      mass: o.mass,
      limits: o.hinge ? { swing: Math.max(Math.abs(o.hinge[0]), Math.abs(o.hinge[1])), twist: 0.15 } : { swing: o.swing, twist: o.twist },
    };
    if (o.hinge) { entry.type = 'hinge'; entry.hingeAxis = [1, 0, 0]; entry.range = o.hinge.slice(); }
    else entry.type = parent ? 'ball' : 'free';
    spec.push(entry);
  };

  const humanoid = (pre, D, rootParent) => {
    const n = (s) => pre + s;
    const tw = D.torsoWidth, td = D.torsoDepth, hs = D.headSize, hw = D.hipWidth;
    const torsoR = (tw + td) * 0.25;
    add(n('hips'), rootParent, { end: [0, D.hipHeight * 0.0 + 0.05 * D.height, 0], radius: Math.max(torsoR * 1.05, hw * 0.55), mass: 12, swing: 0, twist: 0, shift: -0.02 * D.height });
    add(n('spine'), n('hips'), { end: n('chest'), radius: torsoR, mass: 10, swing: 0.45, twist: 0.35, capFrac: 0.6 });
    add(n('chest'), n('spine'), { end: n('neck'), radius: torsoR * 1.05, mass: 14, swing: 0.4, twist: 0.35, capFrac: 0.6 });
    add(n('head'), n('chest'), { end: [0, hs, 0], radius: hs * 0.5, mass: 5, swing: 0.7, twist: 0.9, shift: 0 });
    for (const s of ['L', 'R']) {
      add(n('upperArm_' + s), n('chest'), { end: n('lowerArm_' + s), radius: tw * 0.14, mass: 2.4, swing: 1.9, twist: 1.1 });
      add(n('lowerArm_' + s), n('upperArm_' + s), { end: n('hand_' + s), radius: tw * 0.115, mass: 1.6, hinge: [-2.5, 0.05] });
      add(n('upperLeg_' + s), n('hips'), { end: n('lowerLeg_' + s), radius: hw * 0.42, mass: 7, swing: 1.5, twist: 0.5 });
      add(n('lowerLeg_' + s), n('upperLeg_' + s), { end: n('foot_' + s), radius: hw * 0.3, mass: 3.5, hinge: [-0.05, 2.5] });
    }
  };

  if (rig.type === 'humanoid') humanoid('', rig.dims, null);
  else {
    const md = rig.dims.mount, bw = md.bodyWidth, hl = md.headLength;
    add('body', null, { end: 'torso', radius: bw * 0.5, mass: 160, swing: 0, twist: 0, capFrac: 0.9 });
    add('torso', 'body', { end: 'neck', radius: bw * 0.52, mass: 140, swing: 0.25, twist: 0.2, capFrac: 0.7, shift: 0.0 });
    add('neck', 'torso', { end: 'head', radius: bw * 0.24, mass: 30, swing: 0.7, twist: 0.4, capFrac: 0.6 });
    add('head', 'neck', { end: [0, -0.3 * hl, 0.7 * hl], radius: bw * 0.22, mass: 25, swing: 0.7, twist: 0.5, capFrac: 0.6 });
    for (const f of ['front', 'back']) for (const s of ['L', 'R']) {
      const par = f === 'front' ? 'torso' : 'body';
      add(`${f}LegUpper_${s}`, par, { end: `${f}LegLower_${s}`, radius: bw * 0.17, mass: 14, swing: 1.0, twist: 0.3 });
      add(`${f}LegLower_${s}`, `${f}LegUpper_${s}`, { end: `${f}Foot_${s}`, radius: bw * 0.1, mass: 7, hinge: f === 'front' ? [-0.05, 2.2] : [-2.2, 0.05] });
    }
    humanoid(RIDER_PREFIX, rig.dims.rider, 'body');
  }
  return spec;
}
