import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat, shade } from '../materials.js';
import * as G from '../geo.js';
import * as P from './parts.js';
import { buildHorse } from './mounts.js';

const { M } = P;
const GLOW = 0x5fd3a0;
const sc = (d) => d.height / 1.75;
const boneM = getMat(0xe6e2cc), robeM = getMat(0x2a2030), robeL = getMat(0x3e2f52);

function skel(rig, extra = {}) {
  P.buildBody(rig, { skin: 0xe6e2cc, chest: M.boneD, waist: M.boneD, pants: M.bone, boots: M.bone, skeleton: true, thick: 0.55, neck: M.bone, ...extra });
}
function ragged(bone, d, mat, len, w = 1) { // tattered hem
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * d.torsoWidth * 0.36 * w;
    G.put(bone, G.cone(d.torsoWidth * 0.2, 0.22 + (i % 2) * 0.12, 3, 'b'), mat, x, -len, 0, [Math.PI, 0, 0]);
  }
}

function worker(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  skel(rig);
  // tattered hooded robe from the hips, with team colour rope belt
  G.put(rig.bones.hips, G.cyl(d.torsoWidth * 0.8, d.torsoWidth * 1.3, d.hipHeight - 0.2, 7, 't'), robeM, 0, 0.05, 0);
  ragged(rig.bones.hips, d, robeM, d.hipHeight - 0.2, 1.1);
  G.put(rig.bones.chest, G.box(d.torsoWidth * 1.25, d.chestLength * 1.0, d.torsoDepth * 1.3, 'b'), robeM, 0, 0, 0);
  G.put(rig.bones.spine, G.cyl(d.torsoWidth * 0.8, d.torsoWidth * 0.8, 0.1, 7), T, 0, d.spineLength * 0.4, 0);
  for (const sd of ['L', 'R']) G.put(rig.bones['upperArm_' + sd], G.limb(0.08 * s, 0.1 * s, d.upperArmLength * 0.8, 5), robeM);
  const hs = P.skullHead(rig.bones.head, d, { glow: GLOW });
  const h = rig.bones.head;
  G.put(h, G.dome(hs * 0.66, 8, 4), robeL, 0, hs * 0.38, -0.02, null, [1, 1.1, 1.15]);
  G.put(h, G.cone(hs * 0.4, hs * 0.6, 5, 'b'), robeL, 0, hs * 0.45, -hs * 0.6, [-1.35, 0, 0]);
  G.put(h, G.cyl(hs * 0.66, hs * 0.66, hs * 0.1, 8), T, 0, hs * 0.42, 0);   // team band on the hood
  P.hold(rig.bones.hand_R, P.shovel(), 0.9, s * 1.15);
  return { strideSpeed: 1.4 };
}

function skeleton(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  skel(rig, { pad: { mat: getMat(0x6a5a4a), r: 0.1 } });
  P.skullHead(rig.bones.head, d, { glow: GLOW });
  const h = rig.bones.head;
  // rusty helm rim
  G.put(h, G.dome(d.headSize * 0.7, 8, 3), getMat(0x8a5a3a, { metalness: 0.4 }), 0, d.headSize * 0.75, 0);
  // tattered team-colour loincloth and sash
  P.tabard(rig.bones.chest, d, T, null, 0.75, 0.4);
  G.put(rig.bones.chest, G.box(d.torsoWidth * 1.4, 0.12, d.torsoDepth * 1.5), T, 0, d.chestLength * 0.55, 0, [0, 0, 0.5]);
  P.hold(rig.bones.hand_R, P.sword(0.85, { blade: getMat(0x9a7a5a, { metalness: 0.4, roughness: 0.8 }), guard: M.rust, grip: M.leatherD }), 1.05, s * 1.1);
  const sh = new THREE.Group();
  const wood = getMat(0x6a5238);
  G.put(sh, G.cyl(0.32 * s, 0.32 * s, 0.05, 9), wood, 0, 0, 0, [0, 0, Math.PI / 2]);
  G.put(sh, G.cyl(0.28 * s, 0.28 * s, 0.06, 9), T, 0.01, 0, 0, [0, 0, Math.PI / 2]);
  G.put(sh, G.cyl(0.35 * s, 0.35 * s, 0.03, 9), M.rust, -0.0, 0, 0, [0, 0, Math.PI / 2]);
  G.put(sh, G.sphere(0.07 * s, 5, 4), M.rust, 0.05, 0, 0);
  G.put(sh, G.box(0.08, 0.12 * s, 0.06), M.black, 0.05, 0.2 * s, 0.1 * s, [0, 0, 0.4]);  // crack
  sh.position.set(0.15, -d.lowerArmLength * 0.5, 0.02); rig.bones.lowerArm_L.add(sh);
  return { strideSpeed: 1.45 };
}

function archer(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  skel(rig);
  P.skullHead(rig.bones.head, d, { glow: GLOW });
  P.cape(rig.bones.chest, d, T, 1.1, 1.3, null);
  // hood shadow
  const h = rig.bones.head, hs = d.headSize * 1.25;
  G.put(h, G.dome(hs * 0.62, 8, 4), robeL, 0, hs * 0.55, -hs * 0.12, null, [1, 0.9, 1.05]);
  G.put(h, G.cone(hs * 0.38, hs * 0.5, 5, 'b'), robeL, 0, hs * 0.5, -hs * 0.55, [-1.3, 0, 0]);
  const bone = getMat(0xcfc9b0);
  P.hold(rig.bones.hand_L, P.bow(1.35, bone, getMat(GLOW, { emissive: GLOW, emissiveIntensity: 0.8 })), Math.PI / 2, s);
  const q = P.quiver(tc);
  q.position.set(0.05, d.chestLength * 0.45, -d.torsoDepth * 0.9); q.rotation.set(-0.15, 0, 0.3); rig.bones.chest.add(q);
  return { strideSpeed: 1.5, projectileBone: 'hand_L' };
}

function necromancer(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  skel(rig, { robe: { mat: robeM, trim: T, flare: 1.15, sash: T }, chest: robeM, waist: robeM, sleeve: robeM, forearm: robeM, glove: M.bone });
  for (const sd of ['L', 'R']) {
    G.put(rig.bones['lowerArm_' + sd], G.cyl(0.1 * s, 0.14 * s, 0.14, 6), robeL, 0, -d.lowerArmLength + 0.05, 0);
  }
  const ch = rig.bones.chest;
  G.put(ch, G.box(d.torsoWidth * 1.4, d.chestLength * 1.0, d.torsoDepth * 1.35, 'b'), robeM, 0, 0, 0);
  G.put(ch, G.box(d.torsoWidth * 1.45, 0.07, d.torsoDepth * 1.5), T, 0, d.chestLength * 0.95, 0);
  // high collar: tall plates behind and beside the head
  for (const [x, z, ry] of [[0, -0.14, 0], [0.16, -0.06, 0.7], [-0.16, -0.06, -0.7]]) {
    G.put(ch, G.box(0.28, 0.45, 0.04, 'b'), robeL, x, d.chestLength * 0.9, z, [-0.15, ry, 0]);
    G.put(ch, G.box(0.28, 0.05, 0.05), glowMat(0xb060ff, 0.5), x, d.chestLength * 0.9 + 0.44, z - 0.02, [-0.15, ry, 0]);
  }
  const hs = P.skullHead(rig.bones.head, d, { glow: 0xb060ff });
  const h = rig.bones.head;
  // bone crown
  G.put(h, G.cyl(hs * 0.54, hs * 0.54, 0.05, 8), M.boneD, 0, hs * 0.88, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    G.put(h, G.cone(hs * 0.07, hs * (i % 2 ? 0.4 : 0.6), 4, 'b'), M.bone, Math.cos(a) * hs * 0.5, hs * 0.9, Math.sin(a) * hs * 0.5, [Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2]);
  }
  G.put(h, G.ico(hs * 0.1, 0), glowMat(0xb060ff, 2.0), 0, hs * 0.98, hs * 0.5);
  P.hold(rig.bones.hand_R, P.scytheStaff({ orb: 0xb060ff, len: 2.1 }), 0.1, s);
  return { strideSpeed: 1.3, projectileBone: 'hand_R', height: d.height * 1.25 };
}

function rider(rig, tc) {
  const pre = 'rider_', d = rig.dims.rider, s = sc(d), T = teamMat(tc);
  buildHorse(rig, { teamColor: tc, skeletal: true, glow: GLOW });
  const armor = getMat(0x3a3548, { metalness: 0.5, roughness: 0.5 });
  P.buildBody(rig, { prefix: pre, dims: d, skin: 0xe6e2cc, chest: armor, waist: armor, sleeve: M.bone, pants: M.bone, boots: M.bone, skeleton: false, thick: 0.75,
    pad: { mat: armor, r: 0.15 }, forearm: armor });
  const B = (n) => rig.bones[pre + n];
  P.tabard(B('chest'), d, T, getMat(GLOW, { emissive: GLOW, emissiveIntensity: 0.6 }), 0.55, 0.8);
  P.cape(B('chest'), d, T, 0.9, 1.1, null);
  for (const sd of ['L', 'R']) { // pauldron spikes
    const ua = B('upperArm_' + sd), sx = sd === 'L' ? 1 : -1;
    G.put(ua, G.cone(0.05, 0.28, 4, 'b'), M.bone, sx * 0.1, 0.1, 0, [0, 0, -sx * 0.7]);
  }
  P.skullHead(B('head'), d, { glow: GLOW });
  const h = B('head'), hs = d.headSize * 1.25;
  G.put(h, G.dome(hs * 0.62, 8, 4), armor, 0, hs * 0.6, 0, null, [1, 1, 1.05]);
  G.put(h, G.box(hs * 0.1, hs * 0.5, hs * 0.6), armor, 0, hs * 1.05, -hs * 0.05);
  P.hold(B('hand_R'), P.lance(tc), 1.45, s);
  return { strideSpeed: 3.0, projectileBone: 'rider_hand_R', radius: 0.9 };
}

export const UNDEAD_UNITS = {
  undead_worker: worker, undead_skeleton: skeleton, undead_archer: archer, undead_necromancer: necromancer, undead_rider: rider,
};
