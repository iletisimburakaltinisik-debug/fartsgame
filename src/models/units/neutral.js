// Neutral creeps: bandit, ogre, golem. teamColor is null; NEUTRAL palette only.
import * as THREE from 'three';
import { getMat, glowMat, shade, PALETTES, makeMaterial } from '../materials.js';
import * as G from '../geo.js';
import * as P from './parts.js';

const { M } = P;
const PN = PALETTES.neutral;

function bandit(rig) {
  const d = rig.dims, s = d.height / 1.8;
  const vest = makeMaterial(PN.leather, 'matte'), cloak = makeMaterial(PN.cloth, 'cloth'), cloakD = makeMaterial(PN.secondary, 'cloth');
  const shirt = makeMaterial(0xe8c890, 'cloth'), pants = makeMaterial(0x5a3a20, 'matte'), orange = makeMaterial(PN.primary, 'cloth');
  P.buildBody(rig, { skin: PN.skin, chest: vest, waist: shirt, sleeve: shirt, pants, boots: M.leatherD, glove: M.leatherD, thick: 1.0, forearm: M.leather });
  const ch = rig.bones.chest;
  P.belt(rig.bones.spine, d, M.leatherD, M.gold);
  G.put(ch, G.box(d.torsoWidth * 0.35, d.chestLength * 1.05, 0.04, 'b'), orange, 0, 0, d.torsoDepth * 0.62);   // sash stripe
  G.put(ch, G.box(d.torsoWidth * 1.45, 0.14, d.torsoDepth * 1.5), orange, 0, d.chestLength * 0.6, 0, [0, 0, -0.5]);  // bandolier
  P.cape(ch, d, cloak, 1.15, 1.25, orange);
  const hs = P.humanHead(rig.bones.head, d, { skin: PN.skin, hair: null });
  const h = rig.bones.head;
  G.put(h, G.dome(hs * 0.62, 8, 4), cloakD, 0, hs * 0.5, -0.01, null, [1, 1.05, 1.12]);          // hood
  G.put(h, G.cone(hs * 0.42, hs * 0.8, 6, 'b'), cloakD, 0, hs * 0.55, -hs * 0.5, [-1.25, 0, 0]);
  G.put(h, G.box(hs * 0.28, hs * 0.28, 0.02), orange, hs * 0.3, hs * 0.85, hs * 0.1, [0, 0.3, 0.1]);  // patch
  G.put(h, G.box(hs * 0.95, hs * 0.42, hs * 0.5), makeMaterial(0xb83a20, 'cloth'), 0, hs * 0.22, hs * 0.25);  // red mask over the lower face
  P.hold(rig.bones.hand_R, P.sword(0.62, { blade: M.steel, guard: M.rust }), 1.05, s * 1.15);
  return { radius: 0.5 };
}

function ogre(rig) {
  const d = rig.dims, s = d.height / 2.0;
  const skin = makeMaterial(0xc88a55, 'skin'), skinD = makeMaterial(0xa86a3a, 'skin');
  const hide = makeMaterial(PN.leather, 'matte'), fur = makeMaterial(PN.cloth, 'cloth');
  P.buildBody(rig, { skin: 0xc88a55, chest: skin, waist: skin, pants: hide, boots: M.leatherD, thick: 1.3, glove: skin, forearm: skin });
  const sp = rig.bones.spine, ch = rig.bones.chest;
  // pot belly: forward-pushed ellipsoid, x1.6
  G.put(sp, G.sphere(1, 8, 6), skin, 0, d.spineLength * 0.45, d.torsoDepth * 0.65, null, [d.torsoWidth * 0.75, d.spineLength * 0.85, d.torsoDepth * 1.6]);
  G.put(sp, G.cyl(d.torsoWidth * 0.6, d.torsoWidth * 0.62, 0.1, 8), M.leatherD, 0, d.spineLength * 0.05, d.torsoDepth * 0.2, null, [1.0, 1, 1.3]);
  G.put(sp, G.sphere(0.07 * s, 5, 4), skinD, 0, d.spineLength * 0.45, d.torsoDepth * 1.45);   // belly button
  // fur mantle across the shoulders + loincloth
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    G.put(ch, G.ico(0.17 * s, 0), i % 2 ? fur : makeMaterial(0xd9822b, 'cloth'), Math.cos(a) * d.shoulderWidth * 0.55, d.chestLength * 0.95, Math.sin(a) * d.torsoDepth * 1.0, [a, 0, 0], [1.2, 0.8, 1.2]);
  }
  P.tabard(rig.bones.hips ? rig.bones.hips : sp, { chestLength: 0, torsoWidth: d.torsoWidth, torsoDepth: d.torsoDepth * 1.1 }, hide, M.bone, 0.45, 0.6);
  const head = rig.bones.head, hs = d.headSize * 1.5;
  G.put(head, G.box(hs * 1.0, hs * 0.7, hs * 0.9), skin, 0, hs * 0.55, hs * 0.05);
  G.put(head, G.box(hs * 1.1, hs * 0.45, hs * 0.85), skin, 0, hs * 0.15, hs * 0.12);                // jaw
  G.put(head, G.box(hs * 1.05, hs * 0.16, hs * 0.3), skinD, 0, hs * 0.82, hs * 0.38);               // brow
  // eyes: one 1.5x bigger
  G.put(head, G.sphere(hs * 0.16, 6, 4), M.white, hs * 0.22, hs * 0.66, hs * 0.44);
  G.put(head, G.sphere(hs * 0.24, 6, 4), M.white, -hs * 0.24, hs * 0.66, hs * 0.44);
  G.put(head, G.sphere(hs * 0.07, 5, 4), M.black, hs * 0.22, hs * 0.65, hs * 0.58);
  G.put(head, G.sphere(hs * 0.11, 5, 4), M.black, -hs * 0.24, hs * 0.65, hs * 0.66);
  G.put(head, G.box(hs * 0.26, hs * 0.22, hs * 0.22), skinD, 0, hs * 0.42, hs * 0.55);               // big nose
  for (const sx of [1, -1]) {
    G.put(head, G.cone(hs * 0.08, hs * 0.3, 4, 'b'), M.bone, sx * hs * 0.32, hs * 0.18, hs * 0.5, [-0.2, 0, 0]);   // lower tusks
    G.put(head, G.cone(hs * 0.12, hs * 0.3, 4, 'b'), skin, sx * hs * 0.56, hs * 0.55, 0, [0, 0, -sx * 1.3]);        // ears
  }
  G.put(head, G.box(hs * 1.05, hs * 0.16, hs * 0.5), makeMaterial(0x3a2412, 'matte'), 0, hs * 0.93, -hs * 0.1, [0.2, 0, 0]);   // tuft of hair
  P.hold(rig.bones.hand_R, P.club(1.7), 0.8, s * 1.15);
  return { radius: 0.9 };
}

function golem(rig) {
  const d = rig.dims, s = d.height / 2.0;
  const stone = makeMaterial(0x7a9a5a, 'stone'), stoneD = makeMaterial(0x58744a, 'stone'), stoneL = makeMaterial(0x96b070, 'stone');
  const moss = makeMaterial(PN.moss, 'matte'), crystal = glowMat(0xff8a1a, 2.2), crystalH = glowMat(0xff8a1a, 0.9, { opacity: 0.25 });
  P.buildBody(rig, { skin: PN.stone, chest: stone, waist: stoneD, pants: stoneD, boots: stoneD, thick: 1.5, glove: stone, forearm: stone, neck: stoneD });
  const ch = rig.bones.chest, sp = rig.bones.spine;
  // boulder chest and shoulders
  G.put(ch, G.rock(d.torsoWidth * 0.8, 3, 1), stoneL, 0, d.chestLength * 0.5, d.torsoDepth * 0.2, null, [1.1, 0.9, 0.9]);
  G.put(sp, G.rock(d.torsoWidth * 0.6, 7, 1), stoneD, 0, d.spineLength * 0.4, 0);
  for (const [sd, sx] of [['L', 1], ['R', -1]]) {
    const ua = rig.bones['upperArm_' + sd], la = rig.bones['lowerArm_' + sd], hd = rig.bones['hand_' + sd];
    G.put(ua, G.rock(0.26 * s, 11 + sx, 1), stoneL, sx * 0.04, 0.03, 0, null, [1.1, 0.9, 1.1]);
    G.put(ua, G.rock(0.15 * s, 5 + sx, 0), moss, sx * 0.06, 0.2 * s, 0.05, null, [1.2, 0.5, 1.2]);
    G.put(la, G.rock(0.2 * s, 21 + sx, 1), stone, 0, -d.lowerArmLength * 0.5, 0, null, [1.1, 1.3, 1.1]);
    G.put(hd, G.rock(0.3 * s, 31 + sx, 1), stoneL, 0, -0.1 * s, 0);                                  // boulder fist
    G.put(hd, G.rock(0.1 * s, 2, 0), moss, 0, 0.0, 0.17 * s, null, [1.3, 0.5, 1.3]);
    for (let i = 0; i < 3; i++) G.put(ua, G.cone(0.05 * s, 0.26 * s, 4, 'b'), crystal, sx * (0.05 + i * 0.05), 0.2 * s, (i - 1) * 0.1, [(i - 1) * 0.5, 0, -sx * (0.4 + i * 0.2)]);
  }
  // glowing crystal core in the chest + moss patches
  G.put(ch, G.ico(0.17 * s, 0), crystal, 0, d.chestLength * 0.5, d.torsoDepth * 0.72, null, [1, 1.4, 1]);
  G.put(ch, G.ico(0.3 * s, 1), crystalH, 0, d.chestLength * 0.5, d.torsoDepth * 0.72, null, null, false);
  for (const [x, y, z, r] of [[0.15, 0.7, 0.12, 0.13], [-0.18, 0.3, -0.2, 0.15], [0.2, 0.2, -0.15, 0.12], [-0.1, 0.9, 0.2, 0.1]]) {
    G.put(ch, G.rock(r * s, Math.round(x * 50), 0), moss, x * d.torsoWidth * 2, d.chestLength * y, z * d.torsoDepth * 3, null, [1.3, 0.45, 1.3]);
  }
  G.put(sp, G.rock(0.15 * s, 9, 0), moss, -d.torsoWidth * 0.3, d.spineLength * 0.7, d.torsoDepth * 0.6, null, [1.3, 0.5, 1.2]);
  // head: blocky stone with glowing eye slits and moss hair
  const head = rig.bones.head, hs = d.headSize * 1.5;
  G.put(head, G.rock(hs * 0.62, 17, 1), stoneL, 0, hs * 0.5, 0, null, [1.1, 0.9, 1]);
  G.put(head, G.box(hs * 0.28, hs * 0.1, hs * 0.1), crystal, hs * 0.2, hs * 0.55, hs * 0.55);
  G.put(head, G.box(hs * 0.28, hs * 0.1, hs * 0.1), crystal, -hs * 0.2, hs * 0.55, hs * 0.55);
  G.put(head, G.rock(hs * 0.4, 3, 0), moss, 0, hs * 1.0, -hs * 0.05, null, [1.3, 0.6, 1.2]);
  for (let i = 0; i < 3; i++) G.put(head, G.cone(hs * 0.1, hs * 0.5, 4, 'b'), crystal, (i - 1) * hs * 0.3, hs * 1.0, -hs * 0.25, [-0.4, 0, (i - 1) * 0.3]);
  return { radius: 0.85 };
}

export const NEUTRAL_UNITS = { neutral_bandit: bandit, neutral_ogre: ogre, neutral_golem: golem };
