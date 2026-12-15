// Rig module (rigger). Builds THREE.Bone trees for humanoids and mounted units.
// Imports cleanly in Node: no DOM access anywhere.
import * as THREE from 'three';
import {
  HUMANOID_BONES, QUADRUPED_BONES, RIDER_PREFIX, RIG_TYPES, HUMANOID_BUILDS, MOUNT_KINDS,
} from '../contracts.js';

// ---------------------------------------------------------------------------
// Proportion tables
// ---------------------------------------------------------------------------
// Humanoid: vertical entries are fractions of the (unnormalised) standing height;
// they are rescaled so the skeleton is exactly `height` tall. Widths are
// fractions of the same height unit. Rest pose: standing, arms down, face +Z.
export const RIG_PROPORTIONS = {
  humanoid: {
    normal: { height: 1.8,  ankle: 0.08, upperLeg: 0.230, lowerLeg: 0.210, spineOff: 0.030, spineLength: 0.120, chestLength: 0.150, neckLength: 0.040, headSize: 0.140,
              upperArm: 0.170, lowerArm: 0.150, hand: 0.100, foot: 0.140, shoulderWidth: 0.240, hipWidth: 0.110, torsoWidth: 0.190, torsoDepth: 0.110 },
    // STOCKY ORC (~1.8 m): short thick legs (upper+lower = 0.75x normal), wide hip
    // stance, very wide shoulders and barrel chest, short neck, long heavy arms
    // (hands reach about knee height at rest). Vertical fractions sum to 1.0.
    bulky:  { height: 1.8,  ankle: 0.08, upperLeg: 0.172, lowerLeg: 0.158, spineOff: 0.030, spineLength: 0.165, chestLength: 0.255, neckLength: 0.020, headSize: 0.120,
              upperArm: 0.255, lowerArm: 0.233, hand: 0.120, foot: 0.150, shoulderWidth: 0.360, hipWidth: 0.165, torsoWidth: 0.290, torsoDepth: 0.150 },
    thin:   { height: 1.75, ankle: 0.08, upperLeg: 0.250, lowerLeg: 0.240, spineOff: 0.025, spineLength: 0.110, chestLength: 0.130, neckLength: 0.050, headSize: 0.130,
              upperArm: 0.180, lowerArm: 0.170, hand: 0.100, foot: 0.135, shoulderWidth: 0.205, hipWidth: 0.090, torsoWidth: 0.135, torsoDepth: 0.085 },
  },
  // Quadrupeds in metres. Faces +Z. body = hind quarters (back line), torso = shoulders.
  mount: {
    horse: { backHeight: 1.6, ankle: 0.10, upperLeg: 0.50, lowerLeg: 0.50, bodyLength: 2.0, bodyWidth: 0.62, torsoDist: 1.15, hindZ: -0.15, frontZ: 0.0,
             legSpread: 0.20, neck: [0, 0.10, 0.28], head: [0, 0.52, 0.50], headLength: 0.62, jaw: [0, -0.16, 0.14], tail: [0, 0.02, -0.28], saddleZ: 0.55, saddleY: 0.0, riderLift: 0.10 },
    wolf:  { backHeight: 1.1, ankle: 0.10, upperLeg: 0.32, lowerLeg: 0.36, bodyLength: 1.7, bodyWidth: 0.45, torsoDist: 1.05, hindZ: -0.10, frontZ: 0.0,
             legSpread: 0.16, neck: [0, 0.02, 0.22], head: [0, 0.10, 0.38], headLength: 0.50, jaw: [0, -0.10, 0.10], tail: [0, 0.0, -0.25], saddleZ: 0.50, saddleY: 0.0, riderLift: 0.08 },
  },
};

// Base (unscaled) standing height of a humanoid build in metres. The modeler uses
// createRig('humanoid', { build, height: baseHeight(build) * heightScale }).
export function baseHeight(build = HUMANOID_BUILDS.NORMAL) {
  const p = RIG_PROPORTIONS.humanoid[build];
  if (!p) throw new Error(`Unknown humanoid build "${build}". Valid: ${Object.keys(RIG_PROPORTIONS.humanoid).join(', ')}`);
  return p.height;
}

// Validates an optional height override (metres). undefined/null means "use the build default".
function checkHeight(h, what = 'height') {
  if (h === undefined || h === null) return undefined;
  if (typeof h !== 'number' || !Number.isFinite(h) || h <= 0) {
    throw new Error(`createRig: ${what} must be a positive number of metres, got ${h}`);
  }
  return h;
}

// Multiplies every number in a dims object (recursively) by f.
function scaleDims(d, f) {
  const o = {};
  for (const [k, v] of Object.entries(d)) {
    o[k] = v && typeof v === 'object' ? scaleDims(v, f) : typeof v === 'number' ? v * f : v;
  }
  return o;
}

// Compute humanoid local offsets + dims for a build. Pure maths (no THREE objects).
// Every length (bones, widths, dims) is a fraction of H, so `height` scales all of them.
function humanoidSpec(build = 'normal', height) {
  const p = RIG_PROPORTIONS.humanoid[build];
  if (!p) throw new Error(`Unknown humanoid build "${build}". Valid: ${Object.keys(RIG_PROPORTIONS.humanoid).join(', ')}`);
  const H = checkHeight(height) ?? p.height;
  const raw = p.ankle + p.upperLeg + p.lowerLeg + p.spineOff + p.spineLength + p.chestLength + p.neckLength + p.headSize;
  const s = H / raw;
  const d = {};
  for (const k of Object.keys(p)) if (k !== 'height') d[k] = p[k] * s;
  const hipHeight = d.ankle + d.upperLeg + d.lowerLeg;
  const link = 0.25 * H / 1.8;
  const sw = d.shoulderWidth / 2;
  const off = {
    root: [0, 0, 0],
    hips: [0, hipHeight, 0],
    spine: [0, d.spineOff, 0],
    chest: [0, d.spineLength, 0],
    neck: [0, d.chestLength, 0],
    head: [0, d.neckLength, 0],
    shoulder_L: [d.torsoWidth * 0.25, d.chestLength * 0.88, 0],
    shoulder_R: [-d.torsoWidth * 0.25, d.chestLength * 0.88, 0],
    upperArm_L: [sw - d.torsoWidth * 0.25, 0, 0],
    upperArm_R: [-(sw - d.torsoWidth * 0.25), 0, 0],
    lowerArm_L: [0, -d.upperArm, 0], lowerArm_R: [0, -d.upperArm, 0],
    hand_L: [0, -d.lowerArm, 0], hand_R: [0, -d.lowerArm, 0],
    upperLeg_L: [d.hipWidth / 2, 0, 0], upperLeg_R: [-d.hipWidth / 2, 0, 0],
    lowerLeg_L: [0, -d.upperLeg, 0], lowerLeg_R: [0, -d.upperLeg, 0],
    foot_L: [0, -d.lowerLeg, 0], foot_R: [0, -d.lowerLeg, 0],
    // Phase 6 secondary bones. jaw hinge sits at ear height just behind the face centre;
    // cape starts between the shoulder blades and hangs straight down in rest pose;
    // tabard starts at the belt front. Each cloth link is 0.25 m at 1.8 m height.
    jaw: [0, d.headSize * 0.30, -d.headSize * 0.04],
    cape_0: [0, d.chestLength * 0.88, -d.torsoDepth * 0.55],
    cape_1: [0, -link, 0], cape_2: [0, -link, 0],
    tabard_0: [0, d.spineOff + d.spineLength * 0.15, d.torsoDepth * 0.55],
    tabard_1: [0, -link, 0],
  };
  const dims = {
    height: H, hipHeight, spineLength: d.spineLength, chestLength: d.chestLength, neckLength: d.neckLength,
    headSize: d.headSize, shoulderWidth: d.shoulderWidth, upperArmLength: d.upperArm, lowerArmLength: d.lowerArm,
    handLength: d.hand, hipWidth: d.hipWidth, upperLegLength: d.upperLeg, lowerLegLength: d.lowerLeg,
    footLength: d.foot, torsoWidth: d.torsoWidth, torsoDepth: d.torsoDepth, ankleHeight: d.ankle,
    capeLink: link, capeLength: link * 3, tabardLength: link * 2,
  };
  return { off, dims };
}

function quadrupedSpec(mount) {
  const p = RIG_PROPORTIONS.mount[mount];
  if (!p) throw new Error(`Unknown mount "${mount}". Valid: ${Object.keys(RIG_PROPORTIONS.mount).join(', ')}`);
  const hipY = p.ankle + p.upperLeg + p.lowerLeg;      // height of leg joints above ground
  const drop = p.backHeight - hipY;                    // joints sit below the back line
  const lx = p.legSpread;
  const off = {
    root: [0, 0, 0],
    body: [0, p.backHeight, p.hindZ - 0.35],           // hind quarters, back line
    torso: [0, 0, p.torsoDist],
    neck: [0, p.neck[1], p.neck[2]],
    head: p.head.slice(),
    jaw: p.jaw.slice(),
    tail: p.tail.slice(),
    saddle: [0, p.saddleY, p.saddleZ],
    frontLegUpper_L: [lx, -drop, p.frontZ], frontLegUpper_R: [-lx, -drop, p.frontZ],
    backLegUpper_L: [lx, -drop, 0], backLegUpper_R: [-lx, -drop, 0],
  };
  for (const f of ['front', 'back']) for (const s of ['L', 'R']) {
    off[`${f}LegLower_${s}`] = [0, -p.upperLeg, 0];
    off[`${f}Foot_${s}`] = [0, -p.lowerLeg, 0];
  }
  const headTop = p.backHeight + p.neck[1] + p.head[1] + 0.25;
  const dims = {
    backHeight: p.backHeight, bodyLength: p.bodyLength, bodyWidth: p.bodyWidth, legLength: p.upperLeg + p.lowerLeg,
    neckLength: Math.hypot(p.head[1], p.head[2]), headLength: p.headLength, headTop, ankleHeight: p.ankle,
    legJointHeight: hipY, saddleHeight: p.backHeight + p.saddleY,
  };
  return { off, dims, p };
}

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------
function makeBones(boneList, offsets, nameFn = (n) => n, parentFn = (p) => p, overrideParent = {}) {
  const bones = {};
  const ordered = [];
  for (const [name, parent] of boneList) {
    const bn = nameFn(name);
    const b = new THREE.Bone();
    b.name = bn;
    const o = offsets[name] || [0, 0, 0];
    b.position.set(o[0], o[1], o[2]);
    bones[bn] = b;
    ordered.push(b);
    const parentName = overrideParent[bn] ?? (parent ? parentFn(parent) : null);
    if (parentName) bones[parentName].add(b);
  }
  return { bones, ordered };
}

export function createRig(type, options = {}) {
  if (type === RIG_TYPES.HUMANOID || type === 'humanoid') {
    const build = options.build || HUMANOID_BUILDS.NORMAL;
    const { off, dims } = humanoidSpec(build, options.height);
    const { bones, ordered } = makeBones(HUMANOID_BONES, off);
    return finish('humanoid', options, bones, ordered, dims);
  }
  if (type === RIG_TYPES.MOUNTED || type === 'mounted') {
    const mount = options.mount || MOUNT_KINDS.HORSE;
    const riderBuild = options.riderBuild || HUMANOID_BUILDS.NORMAL;
    const q = quadrupedSpec(mount);
    const r = humanoidSpec(riderBuild, options.riderHeight);
    const list = [
      ...QUADRUPED_BONES,
      ...HUMANOID_BONES.filter(([n]) => n !== 'root').map(([n, par]) => [RIDER_PREFIX + n, par === 'root' ? 'saddle' : RIDER_PREFIX + par]),
    ];
    const offsets = { ...q.off };
    for (const [n, o] of Object.entries(r.off)) {
      if (n === 'root') continue;
      offsets[RIDER_PREFIX + n] = o.slice();
    }
    // rider pelvis sits on the saddle: hips offset from saddle is just a small lift
    offsets[RIDER_PREFIX + 'hips'] = [0, q.p.riderLift, 0];
    let dims = {
      ...r.dims,
      height: Math.max(q.dims.headTop, q.dims.saddleHeight + q.p.riderLift + r.dims.height - r.dims.hipHeight),
      mount: q.dims,
      rider: { ...r.dims, height: r.dims.height },
    };
    // options.height (optional) scales the WHOLE mounted rig uniformly: mount, rider and every dim.
    const H = checkHeight(options.height);
    if (H !== undefined) {
      const f = H / dims.height;
      for (const k of Object.keys(offsets)) offsets[k] = offsets[k].map((v) => v * f);
      dims = scaleDims(dims, f);
      dims.height = H;
    }
    const { bones, ordered } = makeBones(list, offsets);
    return finish('mounted', options, bones, ordered, dims);
  }
  throw new Error(`Unknown rig type "${type}". Valid: humanoid, mounted`);
}

function finish(type, options, bones, ordered, dims) {
  const root = bones.root;
  root.updateMatrixWorld(true);
  // Bones must be at their final rest positions BEFORE the skeleton computes its bone inverses,
  // otherwise skinned meshes bind against identity matrices.
  const skeleton = new THREE.Skeleton(ordered);
  return { type, options: { ...options }, root, bones, skeleton, dims };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
export function listBones(type) {
  if (type === 'humanoid') return HUMANOID_BONES.map(([n]) => n);
  if (type === 'mounted') return [
    ...QUADRUPED_BONES.map(([n]) => n),
    ...HUMANOID_BONES.filter(([n]) => n !== 'root').map(([n]) => RIDER_PREFIX + n),
  ];
  throw new Error(`Unknown rig type "${type}". Valid: humanoid, mounted`);
}

export function attachToBone(rig, boneName, object3D) {
  const bone = rig.bones[boneName];
  if (!bone) throw new Error(`attachToBone: unknown bone "${boneName}". Valid bones: ${Object.keys(rig.bones).join(', ')}`);
  bone.add(object3D);
  return object3D;
}

const _tmp = new THREE.Vector3();
export function boneWorldPosition(rig, boneName, target = new THREE.Vector3()) {
  const bone = rig.bones[boneName];
  if (!bone) throw new Error(`boneWorldPosition: unknown bone "${boneName}". Valid bones: ${Object.keys(rig.bones).join(', ')}`);
  bone.updateWorldMatrix(true, false);
  return target.setFromMatrixPosition(bone.matrixWorld);
}

export function createSkeletonHelper(rig) {
  const helper = new THREE.SkeletonHelper(rig.root);
  helper.material.depthTest = false;
  helper.material.toneMapped = false;
  helper.renderOrder = 999;
  return helper;
}

// Phase 6 tools (implemented in sibling files, re-exported so the contract API stays in index.js).
export { skinGeometry, getSkinSegments, SKIN_DEFAULTS } from './skin.js';
export { solveTwoBoneIK } from './ik.js';
export { getRagdollSpec } from './ragdoll.js';
export { createTestBodyGeometry, bendRig } from './testbody.js';
