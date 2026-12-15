// Analytic two-bone IK (rigger). Node-safe.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _t = new THREE.Vector3(), _ax = new THREE.Vector3(), _n = new THREE.Vector3();
const _b2 = new THREE.Vector3(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _wq = new THREE.Quaternion();
const _rq = new THREE.Quaternion(), _sU = new THREE.Quaternion(), _sL = new THREE.Quaternion();

// Rotate `bone` so its world-space direction `from` becomes `to` (both unit vectors),
// keeping its twist (pre-multiplies a shortest-arc world rotation).
function rotateBoneWorld(bone, from, to) {
  _q.setFromUnitVectors(from, to);
  bone.parent.getWorldQuaternion(_pq);
  bone.getWorldQuaternion(_wq);
  _wq.premultiply(_q);
  bone.quaternion.copy(_pq.invert().multiply(_wq)).normalize();
  bone.updateMatrixWorld(true);
}

/**
 * solveTwoBoneIK(rig, upperName, lowerName, endName, targetWorld, poleWorld?, weight?) -> info
 *
 * Rotates `upper` and `lower` (local quaternions) so the origin of `end` reaches `targetWorld`
 * (a THREE.Vector3 in world space). Works on the CURRENT pose (call after the animation mixer
 * has updated, then it only overrides the two bones). Analytic law-of-cosines solution.
 *
 *  poleWorld  optional world point the joint (knee/elbow) bends towards. Without it the bend
 *             direction of the current pose is kept; if the limb is straight the REST bend
 *             direction is used: knees forward (+Z of the rig), elbows back (-Z).
 *  weight     0..1 blend between the animated pose (0) and the IK pose (1), default 1.
 *
 * The target is clamped to the reachable range, so a far target stretches nothing: the limb
 * simply points at it fully extended. Returns { reached, stretch, weight } where `stretch` is
 * targetDistance / maxReach (>1 means out of reach).
 * The end bone's own rotation is untouched (orient the foot/hand yourself afterwards).
 */
export function solveTwoBoneIK(rig, upperName, lowerName, endName, targetWorld, poleWorld = null, weight = 1) {
  const upper = rig.bones[upperName], lower = rig.bones[lowerName], end = rig.bones[endName];
  for (const [n, b] of [[upperName, upper], [lowerName, lower], [endName, end]]) {
    if (!b) throw new Error(`solveTwoBoneIK: unknown bone "${n}". Valid bones: ${Object.keys(rig.bones).join(', ')}`);
  }
  if (lower.parent !== upper || end.parent !== lower) throw new Error(`solveTwoBoneIK: ${upperName} -> ${lowerName} -> ${endName} is not a parent/child chain`);
  if (typeof poleWorld === 'number') { weight = poleWorld; poleWorld = null; }
  weight = Math.max(0, Math.min(1, weight ?? 1));
  const info = { reached: true, stretch: 0, weight };
  if (weight <= 0) return info;

  rig.root.updateMatrixWorld(true);
  upper.getWorldPosition(_a); lower.getWorldPosition(_b); end.getWorldPosition(_c);
  const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c);
  if (l1 < 1e-6 || l2 < 1e-6) return info;
  const origUpper = upper.quaternion.clone(), origLower = lower.quaternion.clone();

  _t.copy(targetWorld).sub(_a);
  const dist = _t.length();
  if (dist < 1e-6) return info;
  _ax.copy(_t).divideScalar(dist);
  const maxReach = l1 + l2, minReach = Math.abs(l1 - l2);
  info.stretch = dist / maxReach;
  info.reached = dist <= maxReach;
  const d = Math.min(Math.max(dist, minReach + 1e-4), maxReach - 1e-4);

  // bend direction: perpendicular (to the shoulder->target axis) component of the pole / current knee
  rig.root.getWorldQuaternion(_rq);
  if (poleWorld) _n.copy(poleWorld).sub(_a);
  else {
    // current bend: knee offset from the line hip->ankle
    _n.copy(_b).sub(_a);
    const acx = _v1.copy(_c).sub(_a);
    const lenAC = acx.length();
    if (lenAC > 1e-6) { acx.divideScalar(lenAC); _n.addScaledVector(acx, -_n.dot(acx)); }
  }
  _n.addScaledVector(_ax, -_n.dot(_ax));
  if (_n.lengthSq() < (poleWorld ? 1e-10 : 1e-6 * l1 * l1)) {
    // straight limb and no pole: rest bend (knee +Z, elbow -Z in rig space)
    const isLeg = /leg|foot|knee/i.test(upperName + lowerName);
    _n.set(0, 0, isLeg ? 1 : -1).applyQuaternion(_rq);
    _n.addScaledVector(_ax, -_n.dot(_ax));
    if (_n.lengthSq() < 1e-8) { _n.set(1, 0, 0).applyQuaternion(_rq); _n.addScaledVector(_ax, -_n.dot(_ax)); }
  }
  _n.normalize();

  // law of cosines
  const cosA = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const sinA = Math.sqrt(1 - cosA * cosA);
  _b2.copy(_a).addScaledVector(_ax, l1 * cosA).addScaledVector(_n, l1 * sinA);

  // rotate upper so a->b points at the new knee, then lower so b->c points at the target
  rotateBoneWorld(upper, _v1.copy(_b).sub(_a).normalize(), _v2.copy(_b2).sub(_a).normalize());
  lower.getWorldPosition(_b); end.getWorldPosition(_c);
  const tClamped = _v1.copy(_a).addScaledVector(_ax, d);
  rotateBoneWorld(lower, _v2.copy(_c).sub(_b).normalize(), tClamped.sub(_b).normalize());

  if (weight < 1) {
    // slerp from the animated pose (orig) to the solved pose (solved), per bone.
    // Save the solved quaternions first: copying orig into the bone before slerping
    // used to slerp orig against itself, so the bones never left the animated pose.
    _sU.copy(upper.quaternion); _sL.copy(lower.quaternion);
    upper.quaternion.copy(origUpper).slerp(_sU, weight);
    lower.quaternion.copy(origLower).slerp(_sL, weight);
    upper.updateMatrixWorld(true);
  }
  return info;
}
