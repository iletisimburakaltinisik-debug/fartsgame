import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat, shade } from '../materials.js';
import * as G from '../geo.js';
import * as P from './parts.js';
import { buildHorse } from './mounts.js';

const { M } = P;
const SKIN = 0xe0b48c;
const sc = (d) => d.height / 1.8;

function worker(rig, tc) {
  const d = rig.dims, s = sc(d);
  const tunic = getMat(0xc8a46c), pants = getMat(0x6a5238);
  P.buildBody(rig, { skin: SKIN, chest: tunic, waist: tunic, sleeve: tunic, pants, boots: M.leatherD, forearm: getMat(SKIN) });
  P.belt(rig.bones.spine, d, M.leather);
  P.tabard(rig.bones.chest, d, teamMat(tc), null, 0.28, 0.7);  // team apron
  const hs = P.humanHead(rig.bones.head, d, { skin: SKIN, hair: 0x7a5230 });
  G.put(rig.bones.head, G.dome(hs * 0.58, 8, 4), getMat(0x8a6a44), 0, hs * 0.62, 0, null, [1, 0.8, 1.08]);
  G.put(rig.bones.head, G.cyl(hs * 0.62, hs * 0.62, 0.025, 8), teamMat(tc), 0, hs * 0.66, 0.03);
  P.hold(rig.bones.hand_R, P.hammer(), 1.0, s * 1.15);
  return { strideSpeed: 1.4 };
}

function swordsman(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  const mail = getMat(0x8d94a2, { metalness: 0.45, roughness: 0.5 });
  P.buildBody(rig, { skin: SKIN, chest: mail, waist: mail, sleeve: mail, pants: getMat(0x4a4a58), boots: M.leatherD, glove: M.leatherD, thick: 1.1, pad: { mat: M.steel, r: 0.13 } });
  P.belt(rig.bones.spine, d, M.leather);
  P.tabard(rig.bones.chest, d, T, M.gold, 0.8, 0.85);
  const hs = P.humanHead(rig.bones.head, d, { skin: SKIN, hair: null });
  const h = rig.bones.head;
  G.put(h, G.dome(hs * 0.6, 8, 4), M.steel, 0, hs * 0.5, 0, null, [1, 0.95, 1.05]);
  G.put(h, G.cyl(hs * 0.61, hs * 0.61, 0.05, 8), M.steelD, 0, hs * 0.66, 0);
  G.put(h, G.box(hs * 0.09, hs * 0.5, hs * 0.07), M.steel, 0, hs * 0.45, hs * 0.55);      // nasal bar
  G.put(h, G.box(hs * 0.12, hs * 0.12, hs * 0.5), T, 0, hs * 1.12, -hs * 0.02);              // crest in team colour
  P.hold(rig.bones.hand_R, P.sword(0.9), 1.05, s * 1.1);
  const sh = P.kiteShield(tc, 0.55 * s, 0.8 * s);
  const la = rig.bones.lowerArm_L;
  sh.position.set(0.17, -d.lowerArmLength * 0.55, 0.05); la.add(sh);
  return { strideSpeed: 1.4 };
}

function archer(rig, tc) {
  const d = rig.dims, s = sc(d);
  const green = getMat(0x4a8040), leath = getMat(0x7a5a38);
  P.buildBody(rig, { skin: SKIN, chest: leath, waist: green, sleeve: green, pants: getMat(0x5a4a34), boots: M.leatherD, glove: M.leatherD, forearm: M.leather });
  P.belt(rig.bones.spine, d, M.leatherD);
  P.cape(rig.bones.chest, d, teamMat(tc), 0.95, 0.95, M.gold);
  const hs = P.humanHead(rig.bones.head, d, { skin: SKIN, hair: null });
  const h = rig.bones.head;
  G.put(h, G.dome(hs * 0.6, 8, 4), green, 0, hs * 0.48, -0.01, null, [1, 1.05, 1.1]);
  G.put(h, G.cone(hs * 0.42, hs * 0.9, 6, 'b'), green, 0, hs * 0.52, -hs * 0.45, [-1.2, 0, 0]);   // hood tip
  G.put(h, G.box(hs * 1.1, hs * 0.12, hs * 0.3), green, 0, hs * 0.62, hs * 0.38);                   // hood brim
  G.put(h, G.box(hs * 0.3, hs * 0.1, hs * 0.1), teamMat(tc), 0, hs * 0.7, hs * 0.42);               // team feather band
  const q = P.quiver(tc);
  q.position.set(0.05, d.chestLength * 0.45, -d.torsoDepth * 0.9); q.rotation.set(-0.15, 0, 0.3); rig.bones.chest.add(q);
  P.hold(rig.bones.hand_L, P.bow(1.35), Math.PI / 2, s);
  return { strideSpeed: 1.45, projectileBone: 'hand_L' };
}

function mage(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc), TD = teamDarkMat(tc);
  P.buildBody(rig, { skin: SKIN, chest: T, waist: T, sleeve: T, pants: TD, boots: M.leatherD, thick: 1.0,
    robe: { mat: T, trim: M.gold, flare: 1.2, sash: M.gold } });
  // long sleeves with gold cuffs
  for (const sd of ['L', 'R']) {
    const la = rig.bones['lowerArm_' + sd];
    G.put(la, G.cyl(0.1 * s, 0.13 * s, 0.1, 6), M.gold, 0, -d.lowerArmLength + 0.03, 0);
  }
  G.put(rig.bones.chest, G.box(d.torsoWidth * 1.3, 0.08, d.torsoDepth * 1.4), M.gold, 0, d.chestLength * 0.95, 0);   // collar
  const hs = P.humanHead(rig.bones.head, d, { skin: SKIN, hair: 0xeeeeee, beard: 0xf0f0f0 });
  P.wizardHat(rig.bones.head, hs, TD, M.gold, 1.15);
  const staff = P.crystalStaff({ orb: 0xff8a20, len: 2.0 });
  P.hold(rig.bones.hand_R, staff, 0.12, s);
  return { strideSpeed: 1.3, projectileBone: 'hand_R', height: d.height * 1.35 };
}

function knight(rig, tc) {
  const d = rig.dims.rider, pre = 'rider_', s = sc(d), T = teamMat(tc);
  buildHorse(rig, { teamColor: tc, coat: 0xe4e0d8, mane: 0x403830, caparison: true });
  const plate = getMat(0xb8bcc8, { metalness: 0.55, roughness: 0.35 });
  P.buildBody(rig, { prefix: pre, dims: d, skin: SKIN, chest: plate, waist: plate, sleeve: plate, pants: M.steelD, boots: M.steelD, glove: M.steelD, thick: 1.15, pad: { mat: M.steel, r: 0.16 } });
  const B = (n) => rig.bones[pre + n];
  P.tabard(B('chest'), d, T, M.gold, 0.5, 0.8);
  P.belt(B('spine'), d, M.leatherD);
  const head = B('head'), hs = d.headSize * 1.25;
  G.put(head, G.cyl(hs * 0.58, hs * 0.6, hs * 0.95, 8, 'b'), M.steel, 0, -hs * 0.02, 0);   // great helm
  G.put(head, G.dome(hs * 0.6, 8, 3), M.steel, 0, hs * 0.93, 0);
  G.put(head, G.box(hs * 0.9, hs * 0.07, hs * 0.1), M.black, 0, hs * 0.58, hs * 0.58);        // visor slit
  G.put(head, G.box(hs * 0.07, hs * 0.5, hs * 0.1), M.black, 0, hs * 0.3, hs * 0.6);
  G.put(head, G.box(hs * 0.1, hs * 0.1, hs * 0.1), M.gold, 0, hs * 1.5, 0);
  for (let i = 0; i < 4; i++) G.put(head, G.box(hs * 0.14, hs * 0.18, hs * 0.32), T, 0, hs * (1.05 + i * 0.02), -hs * (0.1 + i * 0.28), [0.3 + i * 0.25, 0, 0]); // plume
  P.hold(B('hand_R'), P.lance(tc), 1.45, s);
  const sh = P.kiteShield(tc, 0.5 * s, 0.7 * s);
  sh.position.set(0.17, -d.lowerArmLength * 0.55, 0.05); B('lowerArm_L').add(sh);
  return { strideSpeed: 3.0, projectileBone: 'rider_hand_R', radius: 0.9 };
}

export const HUMAN_UNITS = {
  human_worker: worker, human_swordsman: swordsman, human_archer: archer,
  human_mage: mage, human_knight: knight,
};
