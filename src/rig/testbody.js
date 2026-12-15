// Test body for skinning checks (rigger). Merged capsules along every bone segment of a rig:
// torso, neck, head, arms, legs, feet (and mount body/legs for mounted rigs). Node-safe.
import * as THREE from 'three';
import { getSkinSegments } from './skin.js';

// One capsule from a to b: dense rings along the axis so joints have vertices to bend.
function capsule(a, b, r, ringStep = 0.03, radial = 16, capRings = 6) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const axis = B.clone().sub(A); const len = axis.length();
  axis.divideScalar(len || 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  const rings = []; // [y along axis, radius]
  for (let i = 0; i <= capRings; i++) { const ph = (-Math.PI / 2) + (i / capRings) * (Math.PI / 2); rings.push([Math.sin(ph) * r, Math.cos(ph) * r]); }
  const n = Math.max(1, Math.ceil(len / ringStep));
  for (let i = 1; i < n; i++) rings.push([(i / n) * len, r]);
  for (let i = 0; i <= capRings; i++) { const ph = (i / capRings) * (Math.PI / 2); rings.push([len + Math.sin(ph) * r, Math.cos(ph) * r]); }
  const pos = [], nor = [], idx = [];
  const v = new THREE.Vector3(), nn = new THREE.Vector3();
  rings.forEach(([y, rad], ri) => {
    for (let k = 0; k <= radial; k++) {
      const th = (k / radial) * Math.PI * 2;
      v.set(Math.cos(th) * rad, y, Math.sin(th) * rad);
      const cy = y < 0 ? y : y > len ? y - len : 0;
      nn.set(Math.cos(th) * rad, cy, Math.sin(th) * rad).normalize();
      v.applyQuaternion(q).add(A); nn.applyQuaternion(q);
      pos.push(v.x, v.y, v.z); nor.push(nn.x, nn.y, nn.z);
    }
    if (ri > 0) for (let k = 0; k < radial; k++) {
      const p0 = (ri - 1) * (radial + 1) + k, p1 = ri * (radial + 1) + k;
      idx.push(p0, p0 + 1, p1, p1, p0 + 1, p1 + 1);
    }
  });
  return { pos, nor, idx };
}

/**
 * createTestBodyGeometry(rig, { scale = 0.9 }) -> BufferGeometry (rest pose, rig-root space)
 * A merged capsule body that follows every skinnable bone segment of the rig (cloth bones and jaw
 * excluded). Feed it to skinGeometry() to test skinning.
 */
export function createTestBodyGeometry(rig, { scale = 0.9, ringStep = 0.03 } = {}) {
  const seg = getSkinSegments(rig);
  const pos = [], nor = [], idx = [], owner = [];
  seg.list.forEach((e, si) => {
    if (e.cloth || e.base === 'jaw' || e.len < 0.02) return;
    const c = capsule(e.a, e.b, e.radius * scale, ringStep);
    const off = pos.length / 3;
    pos.push(...c.pos); nor.push(...c.nor); for (const i of c.idx) idx.push(i + off);
    for (let k = 0; k < c.pos.length / 3; k++) owner.push(si);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.userData.owner = owner;   // segment index (getSkinSegments(rig).list) that generated each vertex
  g.userData.scale = scale;
  return g;
}

/**
 * bendRig(rig, { elbow, knee, shoulder, hip, prefix = '' }) -> rig
 * Sets bone rotations in radians (all joints symmetric, positive = bend). Uses the contract
 * conventions: shoulder/hip swing the limb forward (-X rotation), elbow folds forward (-X), knee folds back (+X).
 */
export function bendRig(rig, { elbow = 0, knee = 0, shoulder = 0, hip = 0, prefix = '' } = {}) {
  for (const s of ['L', 'R']) {
    rig.bones[`${prefix}upperArm_${s}`].rotation.x = -shoulder;
    rig.bones[`${prefix}lowerArm_${s}`].rotation.x = -elbow;
    rig.bones[`${prefix}upperLeg_${s}`].rotation.x = -hip;
    rig.bones[`${prefix}lowerLeg_${s}`].rotation.x = knee;
  }
  rig.root.updateMatrixWorld(true);
  return rig;
}
