// Human units (Phase 6): smooth skinned characters. Faces, layered clothing, plate armour, rigid weapons on bones.
// Everything is built from src/models/units/body.js (Kit, createBody, head, cloth) and gear.js (weapons, plates, helms).
import * as THREE from 'three';
import { PALETTES } from '../materials.js';
import { buildHorse } from './mounts.js';
import {
  DET, Kit, createBody, PROFILES, robe, tabard, belt, hairCap, beard, cape,
  V, sm01, lerp, tube, ellipsoid, bbox, grid, lumpy, xf, prepare, mergeGeos,
} from './body.js';
import {
  COL, addParts, holdParts, hammerSmall, sword, kiteShield, towerShield, warhammer, lance, bow, quiver, crystalStaff,
  openHelm, greatHelm, wizardHat, plateArms, plateLegs, cuirass, flatCap, hood, torusGeo,
} from './gear.js';

const PH = PALETTES.human;
const SKIN = PH.skin;
const MAIL = 0x9fb0d0;

function start(rig, tc, name, o = {}) {
  const kit = new Kit(rig, { teamColor: tc, name, prefix: o.prefix || '' });
  const B = createBody(kit, PROFILES.human, { skin: SKIN, muscle: o.muscle, armK: o.armK, legK: o.legK });
  return { kit, B, sc: B.sc, d: B.d };
}
/** Trousers + boots with cuffs. */
function legsAndBoots(B, { pants, boots = 0x5a3418, cuff = true, off = 0.012, pantsBucket = 'cloth' }) {
  const sc = B.sc;
  for (const s of ['L', 'R']) {
    B.leg(s, { off: off * sc, s0: 0, s1: 0.84, bucket: pantsBucket, color: pants });
    B.foot(s, { kind: 'boot', bucket: 'leather', color: boots, shaft: 0.13 * sc, off: 0.002 });
    B.leg(s, { off: 0.019 * sc, s0: 0.78, s1: 1.0, bucket: 'leather', color: boots, capA: 'rim', bones: ['lowerLeg_' + s, 'foot_' + s] });
    if (cuff) B.leg(s, { off: 0.023 * sc, s0: 0.76, s1: 0.8, bucket: 'leather', color: 0x7a4a24, capA: 'rim', capB: 'rim', bones: ['lowerLeg_' + s] });
  }
}
function neckHead(B, headOpts = {}, skip = false) {
  B.neck(); B.yoke();
  return B.head(headOpts);
}
function manesRing(B, h, col) {   // lion mane around the helm
  const { C, R, hs } = h, n = 18;
  for (let i = 0; i < n; i++) {
    if (i % 2) continue;
    const a = (i / n) * Math.PI * 2 + 0.2, ca = Math.cos(a), sa = Math.sin(a);
    if (sa > 0.55 && Math.abs(ca) < 0.6) continue;   // keep the face open (front = +z => sin)
    const base = [C[0] + ca * R[0] * 0.95, C[1] + R[1] * 0.5, C[2] + sa * R[2] * 0.95 - 0.02];
    const mid = [C[0] + ca * R[0] * 1.35, C[1] + R[1] * 0.2, C[2] + sa * R[2] * 1.3 - 0.03];
    const tip = [C[0] + ca * R[0] * 1.55, C[1] - R[1] * 0.75 - (i % 2) * 0.2 * hs, C[2] + sa * R[2] * 1.3 - 0.06];
    B.kit.add('fur', tube([base, mid, tip], (t) => 0.2 * hs * (1 - 0.85 * t) + 0.004, { radial: 8, step: 0.08, capRings: 2, ref: [0, 1, 0], fwd: [1, 0, 0] }), { color: i % 2 ? 0xffc83a : 0xe08a20, bones: ['head'] });
  }
}

// ---------------------------------------------------------------------------
function worker(rig, tc) {
  const { kit, B, sc, d } = start(rig, tc, 'human_worker');
  B.neck(); B.yoke();
  for (const s of ['L', 'R']) {
    B.arm(s); B.hand(s);
    B.arm(s, { off: 0.012 * sc, s0: 0, s1: 0.62, bucket: 'team', color: 0xffffff, bones: B.armBones(s) });
  }
  legsAndBoots(B, { pants: 0x7a5a38 });
  B.torso({ off: 0.012 * sc, bucket: 'team', color: 0xffffff, noAbs: true, sculptK: 0.4 });
  const wy1 = B.hipsY - 0.3 * sc;
  robe(B, { bucket: 'team', color: 0xffffff, y1: wy1, flare: 0.25, amp: 0.012 });
  belt(B, { pouch: 1 });
  tabard(B, { bucket: 'cloth', color: 0xf0e2b8, y0: B.spineY + 0.2 * sc, len: 0.52 * sc, width: 0.7, gap: 0.02 * sc, robe: { flare: 0.25, amp: 0.012, yTop: B.spineY + 0.04 * sc, yBot: wy1 } });
  const head = B.head({ browThick: 1.1 });
  hairCap(B, head, { color: 0x8a5a2a });
  addParts(kit, flatCap(head, { col: 0x6a4a2a, band: 0x4a3018 }), { bones: ['head'] });
  holdParts(kit, hammerSmall(), 'hand_R', { tilt: 1.0, scale: sc * 1.1 });
  kit.finish();
  return {};
}

function swordsman(rig, tc) {
  const { kit, B, sc, d } = start(rig, tc, 'human_swordsman', { muscle: 1.1 });
  B.neck();
  B.yoke({ off: 0.012 * sc, bucket: 'metal', color: MAIL });
  for (const s of ['L', 'R']) plateArms(B, s, { col: COL.steel, trim: COL.gold, layers: 2, pad: 1.1, mail: MAIL, gauntCol: 0x6a4020 });
  legsAndBoots(B, { pants: 0x2f55b0 });
  for (const s of ['L', 'R']) B.leg(s, { off: 0.026 * sc, s0: 0.62, s1: 0.9, bucket: 'metal', color: COL.steel, capA: 'rim', capB: 'rim', bones: ['lowerLeg_' + s] });
  B.torso({ off: 0.013 * sc, bucket: 'metal', color: MAIL, noAbs: true, sculptK: 0.5 });
  const sy1 = B.hipsY - 0.27 * sc;
  robe(B, { bucket: 'metal', color: MAIL, y1: sy1, flare: 0.3, amp: 0.01 });
  belt(B, { color: 0x4e2e16, off: 0.03 * sc, pouch: -1 });
  tabard(B, { bucket: 'team', color: 0xffffff, y0: B.chestY + 0.17 * sc, len: 0.55 * sc, width: 0.98, gap: 0.02 * sc, trim: true, robe: { flare: 0.3, amp: 0.01, yTop: B.spineY + 0.04 * sc, yBot: sy1 } });
  cape(B, { bucket: 'team', color: 0xffffff, len: 0.7 * sc });
  const head = B.head({});
  hairCap(B, head, { color: 0x6b4a2b, fringe: 1 });
  addParts(kit, openHelm(head, { col: COL.steel, trim: COL.gold, crest: true }), { bones: ['head'] });
  holdParts(kit, sword(0.9), 'hand_R', { tilt: 1.05, scale: sc * 1.1 });
  holdParts(kit, kiteShield(0.6 * sc, 0.88 * sc), 'lowerArm_L', { tilt: 0, scale: 1, pos: [0.12 * sc, -d.lowerArmLength * 0.5, 0.04] });
  kit.finish();
  return {};
}

function archer(rig, tc) {
  const { kit, B, sc, d } = start(rig, tc, 'human_archer');
  const GREEN = 0x3fa040, LEATH = 0x8a5a2a;
  B.neck(); B.yoke();
  for (const s of ['L', 'R']) {
    B.arm(s); B.hand(s, { off: 0.008 * sc, bucket: 'leather', color: 0x5a3418 });
    B.arm(s, { off: 0.011 * sc, s0: 0, s1: 0.93, bucket: 'cloth', color: GREEN, bones: B.armBones(s) });
    B.arm(s, { off: 0.018 * sc, s0: 0.64, s1: 0.95, bucket: 'leather', color: LEATH, capA: 'rim', capB: 'rim', bones: ['lowerArm_' + s] });
  }
  legsAndBoots(B, { pants: 0x7a5a34 });
  B.torso({ off: 0.011 * sc, bucket: 'cloth', color: GREEN, noAbs: true, sculptK: 0.4 });
  const ay1 = B.hipsY - 0.24 * sc;
  robe(B, { bucket: 'cloth', color: GREEN, y1: ay1, flare: 0.3, amp: 0.012 });
  B.torso({ off: 0.02 * sc, y0: B.spineY + 0.0, y1: B.neckY - 0.03 * sc, bucket: 'leather', color: LEATH, capA: 'rim', capB: 'rim', sculptK: 0.5, noAbs: true, bones: ['spine', 'chest'] });
  belt(B, { color: 0x4e2e16, pouch: 1 });
  tabard(B, { bucket: 'team', color: 0xffffff, y0: B.spineY + 0.1 * sc, len: 0.42 * sc, width: 0.5, gap: 0.02 * sc, trim: true, robe: { flare: 0.3, amp: 0.012, yTop: B.spineY + 0.04 * sc, yBot: ay1 } });
  cape(B, { bucket: 'team', color: 0xffffff, len: 0.85 * sc });
  const head = B.head({ browThick: 0.9 });
  addParts(kit, hood(head, { col: GREEN }), { bones: ['head'] });
  // quiver on the back
  const qp = quiver(); const T = B.torsoAt(B.chestY + 0.06 * sc);
  for (const p of qp) { xf(p.geo, { rot: [-0.2, 0, 0.35], pos: [0.05 * sc, B.chestY + 0.1 * sc, T.back - 0.07 * sc], scale: sc }); kit.add(p.bucket, p.geo, { color: p.color, bones: ['chest'] }); }
  holdParts(kit, bow(1.35), 'hand_L', { tilt: Math.PI / 2, scale: sc });
  kit.finish();
  return { projectileBone: 'hand_L' };
}

function mage(rig, tc) {
  const { kit, B, sc, d } = start(rig, tc, 'human_mage', { muscle: 0.8 });
  B.neck(); B.yoke();
  for (const s of ['L', 'R']) {
    B.arm(s); B.hand(s);
    B.arm(s, { off: 0.012 * sc, s0: 0, s1: 0.96, bucket: 'team', color: 0xffffff, rk: (t) => 1 + 1.1 * sm01((t - 0.5) / 0.45), bones: B.armBones(s), capB: 'rim' });
    B.arm(s, { off: 0.016 * sc, s0: 0.92, s1: 0.98, bucket: 'metal', color: COL.gold, rk: (t) => 1 + 1.1 * sm01((t - 0.5) / 0.45), capA: 'rim', capB: 'rim', bones: ['lowerArm_' + s] });
  }
  for (const s of ['L', 'R']) B.foot(s, { kind: 'boot', bucket: 'leather', color: 0x4e2e16, shaft: 0.04 * sc });
  B.torso({ off: 0.012 * sc, bucket: 'team', color: 0xffffff, noAbs: true, sculptK: 0.3 });
  const hem = 0.08 * sc;
  robe(B, { bucket: 'team', color: 0xffffff, y1: hem, flare: 1.0, amp: 0.035 });
  robe(B, { bucket: 'metal', color: COL.gold, y0: hem + 0.07 * sc, y1: hem, yTop: B.spineY + 0.04 * sc, yBot: hem, flare: 1.0, amp: 0.035, extra: 0.006 * sc, rows: 2 });
  belt(B, { color: 0xd9951a, buckle: 0xfff0a0, off: 0.026 * sc, w: 0.07 * sc });
  // gold collar + amulet
  kit.add('metal', tube([[0, B.neckY - 0.03 * sc, 0], [0, B.neckY + 0.025 * sc, 0]], () => [0.075 * sc, 0.075 * sc], { radial: 20, step: 0.012, capA: 'rim', capB: 'rim', thick: 0.01 }), { color: COL.gold, bones: ['chest', 'neck'] });
  kit.add('glow:ffa030', ellipsoid([0, B.chestY + 0.18 * sc, B.torsoAt(B.chestY + 0.18 * sc).front + 0.03 * sc], [0.016 * sc, 0.022 * sc, 0.012 * sc], { w: 10, h: 8 }), { color: 0xffa030, bones: ['chest'] });
  const head = B.head({ eye: 0x4a8ac8, browThick: 1.0, brow: 0xf0f0f4 });
  hairCap(B, head, { color: 0xf4f4f8, fringe: 0 });
  // long white hair at the back
  kit.add('fur', tube([[head.C[0], head.C[1] + 0.05 * head.hs, head.C[2] - head.R[2] * 0.7], [head.C[0], head.C[1] - head.R[1] * 0.9, head.C[2] - head.R[2] * 1.05], [head.C[0], head.C[1] - head.R[1] * 2.1, head.C[2] - head.R[2] * 0.95]], (t) => [head.R[0] * (0.95 - 0.35 * t), 0.05 * head.hs + 0.02 * head.hs * (1 - t)], { radial: 16, step: 0.03, capRings: 4, ref: [1, 0, 0], fwd: [0, 0, 1] }), { color: 0xf4f4f8, bones: ['head', 'neck', 'chest'] });
  beard(B, head, { len: 1.25, width: 1.15, color: 0xf4f4f8, jut: 0.08 });
  addParts(kit, wizardHat(head, { col: 0x2a3f9a, band: COL.gold, tall: 1.35 }), { bones: ['head'] });
  holdParts(kit, crystalStaff({ len: 2.1, orb: PH.glow }), 'hand_R', { tilt: 0.1, scale: sc, pos: [0, -0.02, 0] });
  kit.finish();
  return { projectileBone: 'hand_R', height: d.height * 1.35 };
}

function knight(rig, tc) {
  const pre = 'rider_';
  const { kit, B, sc, d } = start(rig, tc, 'human_knight', { prefix: pre, muscle: 1.15 });
  if (!DET.far) buildHorse(rig, { teamColor: tc, caparison: true });
  B.neck(); B.yoke({ off: 0.012 * sc, bucket: 'metal', color: MAIL });
  for (const s of ['L', 'R']) plateArms(B, s, { col: COL.steel, trim: COL.gold, layers: 3, pad: 1.25, mail: MAIL });
  for (const s of ['L', 'R']) { B.leg(s, { off: 0.011 * sc, s0: 0, s1: 0.96, bucket: 'cloth', color: 0x2a3f9a }); plateLegs(B, s, { col: COL.steel, trim: COL.gold }); }
  B.torso({ off: 0.013 * sc, bucket: 'metal', color: MAIL, noAbs: true, sculptK: 0.5 });
  cuirass(B, { col: COL.steel, trim: COL.gold });
  belt(B, { color: 0x4e2e16, off: 0.034 * sc });
  tabard(B, { bucket: 'team', color: 0xffffff, y0: B.spineY + 0.02 * sc, len: 0.65 * sc, width: 0.82, gap: 0.05 * sc, trim: true });
  const head = B.head({ add: false });
  addParts(kit, greatHelm(head, { col: COL.steel, trim: COL.gold, plume: true }), { bones: ['head'] });
  holdParts(kit, lance(tc), 'hand_R', { tilt: 1.45, scale: sc });
  holdParts(kit, kiteShield(0.56 * sc, 0.8 * sc), 'lowerArm_L', { tilt: 0, scale: 1, pos: [0.12 * sc, -d.lowerArmLength * 0.5, 0.04] });
  kit.finish();
  return { projectileBone: 'rider_hand_R', radius: 0.9 };
}

function hero(rig, tc) {
  const { kit, B, sc, d } = start(rig, tc, 'human_hero', { muscle: 1.25, armK: 1.12, legK: 1.08 });
  const GOLD = COL.gold;
  B.neck(); B.yoke({ off: 0.012 * sc, bucket: 'metal', color: GOLD });
  for (const s of ['L', 'R']) plateArms(B, s, { col: COL.steel, trim: GOLD, layers: 3, pad: 1.45, mail: 0xc8a030, gauntCol: GOLD });
  for (const s of ['L', 'R']) { B.leg(s, { off: 0.011 * sc, s0: 0, s1: 0.96, bucket: 'cloth', color: 0x1f3a90 }); plateLegs(B, s, { col: COL.steel, trim: GOLD }); }
  B.torso({ off: 0.013 * sc, bucket: 'metal', color: 0xc8a030, noAbs: true, sculptK: 0.5 });
  cuirass(B, { col: COL.steel, trim: GOLD });
  kit.add('glow:ffa030', ellipsoid([0, B.chestY + 0.17 * sc, B.torsoAt(B.chestY + 0.17 * sc).front + 0.035 * sc], [0.034 * sc, 0.034 * sc, 0.02 * sc], { w: 12, h: 10 }), { color: 0xffa030, bones: ['chest'] });
  belt(B, { color: 0x4e2e16, off: 0.034 * sc, buckle: 0xfff0a0 });
  tabard(B, { bucket: 'team', color: 0xffffff, y0: B.spineY + 0.03 * sc, len: 0.5 * sc, width: 0.82, gap: 0.05 * sc, trim: true });
  cape(B, { bucket: 'team', color: 0xffffff, len: d.capeLength * 1.12, width: 1.25, flare: 0.7 });
  cape(B, { bucket: 'metal', color: GOLD, y0: B.shoulderY + 0.02 * sc, len: 0.05 * sc, width: 1.3, flare: 0.0, gap: 0.03 * sc });
  const head = B.head({ browThick: 1.2, eye: 0x30a0d0 });
  hairCap(B, head, { color: 0xe0a030 });
  addParts(kit, openHelm(head, { col: GOLD, trim: COL.steel, nasal: true, cheeks: true, rise: 1.02 }), { bones: ['head'] });
  manesRing(B, head, GOLD);
  holdParts(kit, warhammer(), 'hand_R', { tilt: 1.0, scale: sc * 1.04 });
  holdParts(kit, towerShield(0.62 * sc, 1.12 * sc), 'lowerArm_L', { tilt: 0, scale: 1, pos: [0.13 * sc, -d.lowerArmLength * 0.45, 0.04] });
  kit.finish();
  return { height: d.height * 1.08, aura: { color: PH.glow, radius: 1.1 } };
}

export const HUMAN_UNITS = {
  human_worker: worker, human_swordsman: swordsman, human_archer: archer,
  human_mage: mage, human_knight: knight, human_hero: hero,
};
