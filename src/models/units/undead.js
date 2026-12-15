import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat, shade, PALETTES, makeMaterial } from '../materials.js';
import * as G from '../geo.js';
import * as P from './parts.js';
import { buildHorse } from './mounts.js';

const { M } = P;
const PU = PALETTES.undead;
const GLOW = PU.glow;
const sc = (d) => d.height / 1.75;
const robeM = makeMaterial(PU.cloth, 'cloth'), robeL = makeMaterial(PU.primary, 'cloth'), robeD = makeMaterial(PU.secondary, 'cloth');
const glowG = (i = 0.8) => glowMat(GLOW, i);
const armor = makeMaterial(PU.metal, 'metal');

function skel(rig, extra = {}) {
  P.buildBody(rig, { skin: PU.skin, chest: M.boneD, waist: M.boneD, pants: M.bone, boots: M.bone, skeleton: true, thick: 0.6, neck: M.bone, ...extra });
}
function ragged(bone, d, mat, len, w = 1) {
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * d.torsoWidth * 0.36 * w;
    G.put(bone, G.cone(d.torsoWidth * 0.2, 0.22 + (i % 2) * 0.12, 3, 'b'), mat, x, -len, 0, [Math.PI, 0, 0]);
  }
}

function worker(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  skel(rig);
  G.put(rig.bones.hips, G.cyl(d.torsoWidth * 0.8, d.torsoWidth * 1.3, d.hipHeight - 0.2, 7, 't'), robeM, 0, 0.05, 0);
  ragged(rig.bones.hips, d, robeM, d.hipHeight - 0.2, 1.1);
  G.put(rig.bones.chest, G.box(d.torsoWidth * 1.25, d.chestLength * 1.0, d.torsoDepth * 1.3, 'b'), robeM, 0, 0, 0);
  G.put(rig.bones.spine, G.cyl(d.torsoWidth * 0.82, d.torsoWidth * 0.82, 0.14, 7), T, 0, d.spineLength * 0.4, 0);   // team sash
  P.cape(rig.bones.chest, d, T, 0.95, 1.15, null);
  P.tabard(rig.bones.chest, d, T, null, 0.5, 0.35);
  for (const sd of ['L', 'R']) G.put(rig.bones['upperArm_' + sd], G.limb(0.08 * s, 0.1 * s, d.upperArmLength * 0.8, 5), robeM);
  const hs = P.skullHead(rig.bones.head, d, { glow: GLOW });
  const h = rig.bones.head;
  G.put(h, G.dome(hs * 0.66, 8, 4), robeL, 0, hs * 0.38, -0.02, null, [1, 1.1, 1.15]);
  G.put(h, G.cone(hs * 0.4, hs * 0.6, 5, 'b'), robeL, 0, hs * 0.45, -hs * 0.6, [-1.35, 0, 0]);
  G.put(h, G.cyl(hs * 0.66, hs * 0.66, hs * 0.12, 8), T, 0, hs * 0.42, 0);
  P.hold(rig.bones.hand_R, P.shovel(), 0.9, s * 1.15);
  return {};
}

function skeleton(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  skel(rig, { pad: { mat: M.rust, r: 0.11 } });
  P.skullHead(rig.bones.head, d, { glow: GLOW });
  const h = rig.bones.head;
  G.put(h, G.dome(d.headSize * 0.7, 8, 3), M.rust, 0, d.headSize * 0.75, 0);
  P.tabard(rig.bones.chest, d, T, null, 0.85, 0.55);
  G.put(rig.bones.chest, G.box(d.torsoWidth * 1.5, 0.16, d.torsoDepth * 1.6), T, 0, d.chestLength * 0.55, 0, [0, 0, 0.5]);
  P.hold(rig.bones.hand_R, P.sword(0.85, { blade: getMat(0xb08a6a, { metalness: 0.4, roughness: 0.7 }), guard: M.rust, grip: M.leatherD }), 1.05, s * 1.1);
  const sh = new THREE.Group();
  G.put(sh, G.cyl(0.34 * s, 0.34 * s, 0.05, 9), M.woodD, 0, 0, 0, [0, 0, Math.PI / 2]);
  G.put(sh, G.cyl(0.3 * s, 0.3 * s, 0.07, 9), T, 0.01, 0, 0, [0, 0, Math.PI / 2]);
  G.put(sh, G.cyl(0.37 * s, 0.37 * s, 0.03, 9), M.rust, 0, 0, 0, [0, 0, Math.PI / 2]);
  G.put(sh, G.sphere(0.07 * s, 5, 4), M.rust, 0.06, 0, 0);
  G.put(sh, G.box(0.08, 0.12 * s, 0.06), M.black, 0.06, 0.2 * s, 0.1 * s, [0, 0, 0.4]);
  sh.position.set(0.15, -d.lowerArmLength * 0.5, 0.02); rig.bones.lowerArm_L.add(sh);
  return {};
}

function archer(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  skel(rig);
  P.skullHead(rig.bones.head, d, { glow: GLOW });
  P.cape(rig.bones.chest, d, T, 1.2, 1.5, null);
  P.tabard(rig.bones.chest, d, robeM, glowG(0.6), 0.55, 0.4);
  const h = rig.bones.head, hs = d.headSize * 1.25;
  G.put(h, G.dome(hs * 0.62, 8, 4), robeL, 0, hs * 0.55, -hs * 0.12, null, [1, 0.9, 1.05]);
  G.put(h, G.cone(hs * 0.38, hs * 0.5, 5, 'b'), robeL, 0, hs * 0.5, -hs * 0.55, [-1.3, 0, 0]);
  G.put(h, G.box(hs * 0.9, hs * 0.1, hs * 0.1), T, 0, hs * 0.86, hs * 0.2);
  P.hold(rig.bones.hand_L, P.bow(1.35, M.bone, glowMat(GLOW, 0.8)), Math.PI / 2, s);
  const q = P.quiver(tc);
  q.position.set(0.05, d.chestLength * 0.45, -d.torsoDepth * 0.9); q.rotation.set(-0.15, 0, 0.3); rig.bones.chest.add(q);
  return { projectileBone: 'hand_L' };
}

function necromancer(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  const PURP = 0xb060ff;
  skel(rig, { robe: { mat: robeM, trim: T, flare: 1.15, sash: T }, chest: robeM, waist: robeM, sleeve: robeM, forearm: robeM, glove: M.bone });
  for (const sd of ['L', 'R']) G.put(rig.bones['lowerArm_' + sd], G.cyl(0.1 * s, 0.14 * s, 0.14, 6), robeL, 0, -d.lowerArmLength + 0.05, 0);
  const ch = rig.bones.chest;
  G.put(ch, G.box(d.torsoWidth * 1.4, d.chestLength * 1.0, d.torsoDepth * 1.35, 'b'), robeM, 0, 0, 0);
  G.put(ch, G.box(d.torsoWidth * 1.45, 0.07, d.torsoDepth * 1.5), T, 0, d.chestLength * 0.95, 0);
  P.tabard(ch, d, T, glowG(0.6), 0.9, 0.5);   // team stole front and back
  for (const [x, z, ry] of [[0, -0.14, 0], [0.16, -0.06, 0.7], [-0.16, -0.06, -0.7]]) {
    G.put(ch, G.box(0.28, 0.45, 0.04, 'b'), robeL, x, d.chestLength * 0.9, z, [-0.15, ry, 0]);
    G.put(ch, G.box(0.28, 0.05, 0.05), glowMat(PURP, 0.8), x, d.chestLength * 0.9 + 0.44, z - 0.02, [-0.15, ry, 0]);
  }
  const hs = P.skullHead(rig.bones.head, d, { glow: PURP });
  const h = rig.bones.head;
  P.boneCrown(h, hs, { tines: 7, rim: M.boneD });
  G.put(h, G.ico(hs * 0.12, 0), glowMat(PURP, 2.0), 0, hs * 0.98, hs * 0.5);
  P.hold(rig.bones.hand_R, P.scytheStaff({ orb: PURP, len: 2.1 }), 0.1, s);
  return { projectileBone: 'hand_R', height: d.height * 1.25 };
}

function rider(rig, tc) {
  const pre = 'rider_', d = rig.dims.rider, s = sc(d), T = teamMat(tc);
  buildHorse(rig, { teamColor: tc, skeletal: true, glow: GLOW });
  P.buildBody(rig, { prefix: pre, dims: d, skin: PU.skin, chest: armor, waist: armor, sleeve: M.bone, pants: M.bone, boots: M.bone, skeleton: false, thick: 0.8,
    pad: { mat: robeL, r: 0.16 }, forearm: armor });
  const B = (n) => rig.bones[pre + n];
  P.tabard(B('chest'), d, T, glowG(0.6), 0.65, 0.9);
  P.cape(B('chest'), d, T, 1.1, 1.3, null);
  for (const sd of ['L', 'R']) {
    const ua = B('upperArm_' + sd), sx = sd === 'L' ? 1 : -1;
    G.put(ua, G.cone(0.05, 0.3, 4, 'b'), M.bone, sx * 0.1, 0.1, 0, [0, 0, -sx * 0.7]);
  }
  P.skullHead(B('head'), d, { glow: GLOW });
  const h = B('head'), hs = d.headSize * 1.25;
  G.put(h, G.dome(hs * 0.62, 8, 4), armor, 0, hs * 0.6, 0, null, [1, 1, 1.05]);
  G.put(h, G.box(hs * 0.1, hs * 0.5, hs * 0.6), robeL, 0, hs * 1.05, -hs * 0.05);
  P.hold(B('hand_R'), P.lance(tc), 1.45, s);
  return { projectileBone: 'rider_hand_R', radius: 0.9 };
}

function hero(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc), gold = M.gold;
  skel(rig, { thick: 0.75, pad: { mat: gold, r: 0.16 }, chest: M.boneD });
  const ch = rig.bones.chest, hips = rig.bones.hips;
  // tattered royal robe: purple skirt with gold hem, team cape
  G.put(hips, G.cyl(d.torsoWidth * 0.85, d.torsoWidth * 1.4, d.hipHeight - 0.15, 8, 't'), robeM, 0, 0.05, 0);
  ragged(hips, d, robeM, d.hipHeight - 0.15, 1.2);
  G.put(hips, G.cyl(d.torsoWidth * 1.42, d.torsoWidth * 1.46, 0.07, 8), gold, 0, -(d.hipHeight - 0.15) + 0.08, 0);
  G.put(ch, G.box(d.torsoWidth * 1.35, d.chestLength * 1.0, d.torsoDepth * 1.35, 'b'), robeL, 0, 0, 0);
  P.tabard(ch, d, T, gold, 1.0, 0.55);
  P.cape(ch, d, T, 1.7, 1.6, gold);
  G.put(ch, G.box(d.torsoWidth * 1.5, 0.08, d.torsoWidth * 1.4), gold, 0, d.chestLength * 0.95, 0);
  P.belt(rig.bones.spine, d, M.black, gold);
  for (const sd of ['L', 'R']) { // pauldron bone spurs with gold tips
    const ua = rig.bones['upperArm_' + sd], sx = sd === 'L' ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      G.put(ua, G.cone(0.05 * s, 0.3 * s, 4, 'b'), M.bone, sx * (0.1 + i * 0.03), 0.12 + i * 0.05, (i - 1) * 0.1, [(i - 1) * 0.5, 0, -sx * (0.9 - i * 0.25)]);
    }
    for (const sx2 of [sx]) G.put(rig.bones['lowerArm_' + sd], G.cyl(0.1 * s, 0.13 * s, 0.1, 6), gold, 0, -d.lowerArmLength + 0.04, 0);
  }
  const hs = P.skullHead(rig.bones.head, d, { glow: GLOW });
  const h = rig.bones.head;
  P.boneCrown(h, hs, { tines: 9, rim: gold });
  // ghost-green eye flames
  for (const sx of [1, -1]) {
    G.put(h, G.cone(hs * 0.1, hs * 0.55, 4, 'b'), glowMat(GLOW, 1.8, { opacity: 0.85 }), sx * hs * 0.2, hs * 0.66, hs * 0.44, [-0.5, 0, sx * 0.12], null, false);
    G.put(h, G.cone(hs * 0.05, hs * 0.3, 4, 'b'), glowMat(0xffffff, 2.2, { opacity: 0.9 }), sx * hs * 0.2, hs * 0.66, hs * 0.45, [-0.5, 0, sx * 0.12], null, false);
  }
  P.hold(rig.bones.hand_R, P.runeSword(1.15, GLOW), 1.0, s * 1.25);
  return { height: d.height * 1.1, aura: { color: GLOW, radius: 1.1 } };
}

export const UNDEAD_UNITS = {
  undead_worker: worker, undead_skeleton: skeleton, undead_archer: archer, undead_necromancer: necromancer, undead_rider: rider,
  undead_hero: hero,
};
