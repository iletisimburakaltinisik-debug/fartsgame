import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat, shade, PALETTES, makeMaterial } from '../materials.js';
import * as G from '../geo.js';
import * as P from './parts.js';
import { buildHorse } from './mounts.js';

const { M } = P;
const PH = PALETTES.human;
const SKIN = PH.skin;
const sc = (d) => d.height / 1.8;
const white = makeMaterial(PH.primary, 'cloth'), blue = makeMaterial(PH.secondary, 'cloth');
const plateM = makeMaterial(0xd4deef, 'metal');
const mailM = getMat(0xa0b0d0, { metalness: 0.5, roughness: 0.45 });

function worker(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  const pants = makeMaterial(0x7a5a38, 'matte');
  // team-colour tunic and sleeves, cream apron
  P.buildBody(rig, { skin: SKIN, chest: T, waist: T, sleeve: T, pants, boots: M.leatherD, forearm: makeMaterial(SKIN, 'skin'), glove: makeMaterial(SKIN, 'skin') });
  P.belt(rig.bones.spine, d, M.leather);
  P.tabard(rig.bones.chest, d, M.cloth, null, 0.32, 0.78);   // cream apron
  const hs = P.humanHead(rig.bones.head, d, { skin: SKIN, hair: 0xb07830 });
  G.put(rig.bones.head, G.dome(hs * 0.58, 8, 4), T, 0, hs * 0.62, 0, null, [1, 0.8, 1.08]);
  G.put(rig.bones.head, G.cyl(hs * 0.62, hs * 0.62, 0.03, 8), M.cloth, 0, hs * 0.66, 0.03);
  P.hold(rig.bones.hand_R, P.hammer(), 1.0, s * 1.15);
  return {};
}

function swordsman(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  P.buildBody(rig, { skin: SKIN, chest: mailM, waist: white, sleeve: mailM, pants: blue, boots: M.leatherD, glove: M.leatherD, thick: 1.1, pad: { mat: M.gold, r: 0.14 } });
  P.belt(rig.bones.spine, d, M.leather);
  P.tabard(rig.bones.chest, d, T, M.gold, 0.85, 1.3);
  P.cape(rig.bones.chest, d, T, 0.9, 0.9, M.gold);
  const hs = P.humanHead(rig.bones.head, d, { skin: SKIN, hair: null });
  const h = rig.bones.head;
  G.put(h, G.dome(hs * 0.6, 8, 4), M.steel, 0, hs * 0.5, 0, null, [1, 0.95, 1.05]);
  G.put(h, G.cyl(hs * 0.61, hs * 0.61, 0.05, 8), M.gold, 0, hs * 0.66, 0);
  G.put(h, G.box(hs * 0.09, hs * 0.5, hs * 0.07), M.steel, 0, hs * 0.45, hs * 0.55);
  G.put(h, G.box(hs * 0.16, hs * 0.2, hs * 0.7), T, 0, hs * 1.14, -hs * 0.02);              // big crest
  P.hold(rig.bones.hand_R, P.sword(0.9), 1.05, s * 1.1);
  const sh = P.kiteShield(tc, 0.6 * s, 0.85 * s);
  sh.position.set(0.17, -d.lowerArmLength * 0.55, 0.05); rig.bones.lowerArm_L.add(sh);
  return {};
}

function archer(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  const green = makeMaterial(0x3fa040, 'cloth'), leath = makeMaterial(PH.leather, 'matte');
  P.buildBody(rig, { skin: SKIN, chest: leath, waist: green, sleeve: green, pants: makeMaterial(0x7a5a34, 'matte'), boots: M.leatherD, glove: M.leatherD, forearm: M.leather });
  P.belt(rig.bones.spine, d, M.leatherD);
  P.tabard(rig.bones.chest, d, T, M.gold, 0.5, 0.98);
  P.cape(rig.bones.chest, d, T, 1.05, 1.1, M.gold);
  const hs = P.humanHead(rig.bones.head, d, { skin: SKIN, hair: null });
  const h = rig.bones.head;
  G.put(h, G.dome(hs * 0.6, 8, 4), green, 0, hs * 0.48, -0.01, null, [1, 1.05, 1.1]);
  G.put(h, G.cone(hs * 0.42, hs * 0.9, 6, 'b'), green, 0, hs * 0.52, -hs * 0.45, [-1.2, 0, 0]);
  G.put(h, G.box(hs * 1.1, hs * 0.12, hs * 0.3), green, 0, hs * 0.62, hs * 0.38);
  G.put(h, G.box(hs * 0.4, hs * 0.14, hs * 0.14), T, 0, hs * 0.72, hs * 0.42);
  const q = P.quiver(tc);
  q.position.set(0.05, d.chestLength * 0.45, -d.torsoDepth * 0.9); q.rotation.set(-0.15, 0, 0.3); rig.bones.chest.add(q);
  P.hold(rig.bones.hand_L, P.bow(1.35), Math.PI / 2, s);
  return { projectileBone: 'hand_L' };
}

function mage(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc), TD = teamDarkMat(tc);
  P.buildBody(rig, { skin: SKIN, chest: T, waist: T, sleeve: T, pants: TD, boots: M.leatherD, thick: 1.0,
    robe: { mat: T, trim: M.gold, flare: 1.2, sash: M.gold } });
  for (const sd of ['L', 'R']) {
    const la = rig.bones['lowerArm_' + sd];
    G.put(la, G.cyl(0.1 * s, 0.13 * s, 0.1, 6), M.gold, 0, -d.lowerArmLength + 0.03, 0);
  }
  G.put(rig.bones.chest, G.box(d.torsoWidth * 1.3, 0.08, d.torsoDepth * 1.4), M.gold, 0, d.chestLength * 0.95, 0);
  G.put(rig.bones.chest, G.box(d.torsoWidth * 0.5, d.chestLength * 0.9, 0.03, 'b'), white, 0, 0, d.torsoDepth * 0.62);   // white front panel
  const hs = P.humanHead(rig.bones.head, d, { skin: SKIN, hair: 0xf4f4f8, beard: 0xf4f4f8 });
  P.wizardHat(rig.bones.head, hs, TD, M.gold, 1.15);
  const staff = P.crystalStaff({ orb: PH.glow, len: 2.0 });
  P.hold(rig.bones.hand_R, staff, 0.12, s);
  return { projectileBone: 'hand_R', height: d.height * 1.35 };
}

function knight(rig, tc) {
  const d = rig.dims.rider, pre = 'rider_', s = sc(d), T = teamMat(tc);
  buildHorse(rig, { teamColor: tc, caparison: true });
  P.buildBody(rig, { prefix: pre, dims: d, skin: SKIN, chest: plateM, waist: plateM, sleeve: plateM, pants: M.steelD, boots: M.steelD, glove: M.steelD, thick: 1.15, pad: { mat: M.gold, r: 0.17 } });
  const B = (n) => rig.bones[pre + n];
  P.tabard(B('chest'), d, T, M.gold, 0.5, 1.04);
  P.belt(B('spine'), d, M.leatherD);
  const head = B('head'), hs = d.headSize * 1.25;
  G.put(head, G.cyl(hs * 0.58, hs * 0.6, hs * 0.95, 8, 'b'), plateM, 0, -hs * 0.02, 0);
  G.put(head, G.dome(hs * 0.6, 8, 3), plateM, 0, hs * 0.93, 0);
  G.put(head, G.box(hs * 0.9, hs * 0.07, hs * 0.1), M.black, 0, hs * 0.58, hs * 0.58);
  G.put(head, G.box(hs * 0.07, hs * 0.5, hs * 0.1), M.black, 0, hs * 0.3, hs * 0.6);
  G.put(head, G.box(hs * 0.1, hs * 0.1, hs * 0.1), M.gold, 0, hs * 1.5, 0);
  for (let i = 0; i < 4; i++) G.put(head, G.box(hs * 0.16, hs * 0.2, hs * 0.34), T, 0, hs * (1.05 + i * 0.02), -hs * (0.1 + i * 0.28), [0.3 + i * 0.25, 0, 0]);
  P.hold(B('hand_R'), P.lance(tc), 1.45, s);
  const sh = P.kiteShield(tc, 0.55 * s, 0.75 * s);
  sh.position.set(0.17, -d.lowerArmLength * 0.55, 0.05); B('lowerArm_L').add(sh);
  return { projectileBone: 'rider_hand_R', radius: 0.9 };
}

function hero(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc), gold = M.gold;
  P.buildBody(rig, { skin: SKIN, chest: plateM, waist: plateM, sleeve: plateM, pants: M.steelD, boots: gold, glove: gold, thick: 1.3,
    pad: { mat: gold, r: 0.22 }, forearm: plateM });
  const ch = rig.bones.chest;
  P.belt(rig.bones.spine, d, M.leatherD, gold);
  P.tabard(ch, d, T, gold, 0.95, 1.3);
  P.cape(ch, d, T, 1.55, 1.5, gold);
  // gold breastplate with a team gem
  G.put(ch, G.box(d.torsoWidth * 0.8, d.chestLength * 0.7, 0.05, 'b'), gold, 0, d.chestLength * 0.2, d.torsoDepth * 0.66);
  G.put(ch, G.ico(0.07 * s, 0), glowMat(PH.glow, 1.6), 0, d.chestLength * 0.55, d.torsoDepth * 0.72);
  G.put(ch, G.box(d.torsoWidth * 1.5, 0.09, d.torsoDepth * 1.5), gold, 0, d.chestLength * 0.95, 0);   // gorget
  for (const sd of ['L', 'R']) { // gold cuffs
    G.put(rig.bones['lowerArm_' + sd], G.cyl(0.11 * s, 0.13 * s, 0.1, 6), gold, 0, -d.lowerArmLength + 0.04, 0);
  }
  const hs = P.humanHead(rig.bones.head, d, { skin: SKIN, hair: null });
  const h = rig.bones.head;
  // lion-mane helm: steel dome, gold brim + nasal, golden mane ring of cones
  G.put(h, G.dome(hs * 0.62, 8, 4), plateM, 0, hs * 0.5, 0, null, [1, 0.95, 1.05]);
  G.put(h, G.cyl(hs * 0.63, hs * 0.63, 0.06, 8), gold, 0, hs * 0.64, 0);
  G.put(h, G.box(hs * 0.1, hs * 0.55, hs * 0.08), gold, 0, hs * 0.45, hs * 0.56);
  const mane = makeMaterial(PH.accent, 'matte'), maneD = getMat(0xe08a20);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const front = Math.cos(a) > 0.6;   // keep the face open
    if (front && Math.sin(a) > -2) { if (Math.cos(a) > 0.75) continue; }
    G.put(h, G.cone(hs * 0.17, hs * 0.65, 4, 'b'), i % 2 ? mane : maneD, Math.sin(a) * hs * 0.55, hs * (0.62 + 0.14 * (i % 2)), -Math.cos(a) * hs * 0.5 - hs * 0.1, [-Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9]);
  }
  G.put(h, G.cone(hs * 0.2, hs * 0.7, 4, 'b'), mane, 0, hs * 1.0, -hs * 0.1, [-0.2, 0, 0]);   // crest
  P.hold(rig.bones.hand_R, P.warhammer(), 1.0, s * 1.3);
  const sh = P.towerShield(tc, 0.62 * s, 1.15 * s);
  sh.position.set(0.2, -d.lowerArmLength * 0.5, 0.0); rig.bones.lowerArm_L.add(sh);
  return { height: d.height * 1.08, aura: { color: PH.glow, radius: 1.1 } };
}

export const HUMAN_UNITS = {
  human_worker: worker, human_swordsman: swordsman, human_archer: archer,
  human_mage: mage, human_knight: knight, human_hero: hero,
};
