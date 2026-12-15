// Neutral creeps (modeler B, Phase 6): bandit, ogre, golem. teamColor is null; NEUTRAL palette only.
import * as THREE from 'three';
import { PALETTES, vcMaterial, makeMaterial } from '../materials.js';
import {
  Kit, createBody, PROFILES, robe, belt, cape, tabard, hairCap, V, lerp, rng, ellipsoid, bbox, grid, mergeGeos, prepare, sculpt, lumpy, smoothNormals,
} from './body.js';
import { tube, spline, finishKit, glowBucket } from './undead_parts.js';
import { COL, addParts, holdParts, sword, hood } from './gear.js';

const PN = PALETTES.neutral;
const fin = (kit) => finishKit(kit, 0xd9822b, makeMaterial, vcMaterial, THREE.DoubleSide);

function bandit(rig) {
  const kit = new Kit(rig, { teamColor: null, name: 'bandit' });
  const B = createBody(kit, PROFILES.human, { skin: PN.skin });
  const sc = B.sc, d = B.d;
  const VEST = 0x7a4a24, SHIRT = 0xe8c890, PANTS = 0x5a3a20, ORANGE = PN.primary, CLOAK = 0x8a5a2a;
  B.neck(); B.yoke();
  for (const s of ['L', 'R']) {
    B.arm(s); B.hand(s);
    B.arm(s, { off: 0.011 * sc, s0: 0, s1: 0.95, bucket: 'cloth', color: SHIRT, bones: B.armBones(s) });
    B.arm(s, { off: 0.018 * sc, s0: 0.72, s1: 0.97, bucket: 'leather', color: 0x4a2e16, capA: 'rim', bones: ['lowerArm_' + s, 'hand_' + s] });   // bracer
    B.leg(s, { off: 0.011 * sc, s0: 0, s1: 0.97, bucket: 'cloth', color: PANTS });
    B.foot(s, { kind: 'boot', bucket: 'leather', color: 0x3a2414, shaft: 0.13 * sc, off: 0.002 });
    B.leg(s, { off: 0.018 * sc, s0: 0.74, s1: 1.0, bucket: 'leather', color: 0x3a2414, capA: 'rim', bones: ['lowerLeg_' + s, 'foot_' + s] });
  }
  B.torso({ off: 0.011 * sc, bucket: 'cloth', color: SHIRT, noAbs: true, sculptK: 0.4 });
  B.torso({ off: 0.02 * sc, bucket: 'leather', color: VEST, noAbs: true, sculptK: 0.3, y0: B.chestY - 0.05 * sc, y1: B.chestY + d.chestLength * 0.85, capA: 'rim', capB: 'rim' });
  robe(B, { bucket: 'cloth', color: PANTS, y1: B.hipsY - 0.22 * sc, flare: 0.2, amp: 0.012 });
  belt(B, { color: 0x3a2414, pouch: 1, buckle: 0xc8a050 });
  tabard(B, { bucket: 'cloth', color: ORANGE, y0: B.spineY + 0.04 * sc, len: 0.34 * sc, width: 0.35, gap: 0.04 * sc });
  // bandolier
  const T = B.torsoAt(B.chestY + 0.1 * sc);
  kit.add('leather', tube([[-T.a * 0.8, B.chestY + 0.2 * sc, T.z + T.b * 0.7], [0, B.chestY + 0.09 * sc, T.z + T.b * 1.05], [T.a * 0.85, B.chestY - 0.02 * sc, T.z + T.b * 0.7]], 0.017 * sc, { radial: 8, step: 0.03, capRings: 2 }), { color: 0x4a2e16, bones: ['chest', 'spine'] });
  for (let i = 0; i < 4; i++) kit.add('metal', ellipsoid([lerp(-T.a * 0.3, T.a * 0.5, i / 3), B.chestY + 0.075 * sc - i * 0.022 * sc, T.z + T.b * 1.1], [0.012, 0.022, 0.012], { w: 8, h: 6 }), { color: 0xc8a050, bones: ['chest'] });
  cape(B, { bucket: 'cloth', color: CLOAK, len: 1.0 * sc, width: 1.1, flare: 0.7 });
  const head = B.head({ browThick: 1.2, mood: 0.35 });
  addParts(kit, hood(head, { col: 0x6a4a2a, trim: ORANGE }), { bones: ['head'] });
  const { C, R, hs } = head;
  kit.add('cloth', ellipsoid([C[0], C[1] - R[1] * 0.38, C[2] + R[2] * 0.4], [R[0] * 0.92, R[1] * 0.46, R[2] * 0.7], { w: 24, h: 12, theta: [0.35, 2.3] }), { color: 0xb83a20, bones: ['head', 'jaw'] });   // red mask
  holdParts(kit, sword(0.58, { w: 0.06, fancy: false, bladeCol: 0xc0c4cc, guard: 0x8a6a40 }), 'hand_R', { tilt: 1.05, scale: sc * 1.1, pos: [0, -0.075 * sc, 0] });
  fin(kit);
  return { radius: 0.5 };
}

function ogre(rig) {
  const kit = new Kit(rig, { teamColor: null, name: 'ogre' });
  const B = createBody(kit, PROFILES.orc, { skin: 0xd8a070, muscle: 0.8 });
  const sc = B.sc, d = B.d;
  const SK = 0xd49a68;
  B.neck(); B.yoke();
  for (const s of ['L', 'R']) {
    B.arm(s, { color: SK }); B.hand(s, { color: SK });
    B.arm(s, { off: 0.012 * sc, s0: 0.62, s1: 0.95, bucket: 'leather', color: 0x6a4020, capA: 'rim', capB: 'rim', bones: ['lowerArm_' + s, 'hand_' + s] });
    B.leg(s, { color: SK }); B.foot(s, { kind: 'bare', toes: true, color: SK });
  }
  B.torso({ color: SK, bellyK: 1.5 });
  robe(B, { bucket: 'fur', color: 0x7a5230, y0: B.spineY + 0.0, y1: B.hipsY - 0.16 * sc, flare: 0.3, amp: 0.02 });
  belt(B, { color: 0x4a2e16, off: 0.05 * sc, buckle: 0xb89040, y: B.spineY + 0.02 * sc, w: 0.06 * sc, pouch: 1 });
  // bone necklace
  const T = B.torsoAt(B.neckY - 0.04 * sc);
  for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.4; kit.add('bone', ellipsoid([Math.sin(a) * T.a * 1.15, B.neckY - 0.04 * sc - Math.cos(a * 0.9) * -0.0 - Math.abs(a) * -0.0 - (1 - Math.cos(a)) * 0.0 - 0.07 * sc * Math.cos(a), T.z + T.b * 1.0 + 0.02 * Math.cos(a)], [0.02 * sc, 0.035 * sc, 0.02 * sc], { w: 8, h: 6 }), { color: 0xf0ead8, bones: ['chest', 'neck'] }); }
  const head = B.head({ kind: 'orc', tusk: 0.55, tuskColor: 0xe8dcb0, skin: SK, skinDark: 0xa87040, ear: 'round', mood: 0.2, eye: 0xc8c040, warts: 9, seed: 11, wK: 1.0 });
  // hair tuft
  kit.add('fur', ellipsoid([head.C[0], head.C[1] + head.R[1] * 0.85, head.C[2] - head.R[2] * 0.2], [head.R[0] * 0.5, head.R[1] * 0.3, head.R[2] * 0.6], { w: 14, h: 8 }), { color: 0x3a2414, bones: ['head'] });
  // club: tree trunk with studs
  const club = [], wood = [];
  const cl = tube([[0, -0.4, 0], [0, 0.4, 0.0], [0, 1.3, 0]], (t) => 0.035 + 0.1 * Math.pow(t, 1.8), { radial: 14, step: 0.06, capRings: 4 });
  lumpy(cl, { amp: 0.03, freq: 10, seed: 2 });
  kit.hold('wood', cl, 'hand_R', { tilt: 0.85, scale: sc * 1.1, pos: [0, -0.12 * sc, 0], color: 0x7a4e2a });
  const rr = rng(4); const spikes = [];
  for (let i = 0; i < 9; i++) { const y = 0.75 + rr() * 0.5, a = rr() * 6.28, r = 0.035 + 0.1 * Math.pow((y + 0.4) / 1.7, 1.8);
    spikes.push(prepare(tube([[Math.cos(a) * r * 0.9, y, Math.sin(a) * r * 0.9], [Math.cos(a) * (r + 0.07), y, Math.sin(a) * (r + 0.07)]], (t) => 0.02 * (1 - 0.85 * t) + 0.003, { radial: 6, step: 0.04, capRings: 2 }))); }
  kit.hold('metal', mergeGeos(spikes), 'hand_R', { tilt: 0.85, scale: sc * 1.1, pos: [0, -0.12 * sc, 0], color: 0x8a8a96 });
  fin(kit);
  return { radius: 0.9 };
}

function golem(rig) {
  const kit = new Kit(rig, { teamColor: null, name: 'golem' });
  const B = createBody(kit, PROFILES.orc, { skin: 0x9a9a8a });
  const d = B.d, sc = B.sc, P = B.P;
  const STONE = [0x9a9a8c, 0x8a8a7e, 0xa8a496, 0x7e7e72], MOSS = 0x62b83a, GLOWC = 0xff6a2a;
  let n = 0;
  const stone = (g, o = {}) => { lumpy(g, { amp: o.amp ?? 0.04, freq: o.freq ?? 9, seed: 3 + n }); kit.add('skin', g, { color: o.color ?? STONE[n++ % 4], bones: o.bones }); return g; };
  const rock = (c, size, o = {}) => stone(bbox(c, size, Math.min(size[0], size[1], size[2]) * 0.3, 4), o);
  const hp = P('hips'), ch = P('chest'), ne = P('neck'), hd = P('head');
  // torso: massive chest block and pelvis
  rock([0, ch.y + d.chestLength * 0.3, 0.0], [d.torsoWidth * 2.0, d.chestLength * 1.25, d.torsoDepth * 2.3], { bones: ['hips', 'spine', 'chest', 'neck'] });
  rock([0, hp.y + 0.05 * sc, 0], [d.torsoWidth * 1.5, 0.3 * sc, d.torsoDepth * 1.8], { bones: ['hips', 'spine'] });
  rock([0, ch.y - 0.05 * sc, 0.0], [d.torsoWidth * 1.4, 0.3 * sc, d.torsoDepth * 1.7], { bones: ['hips', 'spine', 'chest'] });
  // head: small boulder with brow slab, jaw slab and glowing eyes
  const hs = d.headSize;
  const head = ellipsoid([0, hd.y + hs * 0.4, hd.z + 0.05], [hs * 0.8, hs * 0.7, hs * 0.8], { w: 20, h: 14 }); stone(head, { bones: ['head', 'neck'], amp: 0.03 });
  rock([0, hd.y + hs * 0.62, hd.z + hs * 0.6], [hs * 1.4, hs * 0.22, hs * 0.5], { bones: ['head'] });
  rock([0, hd.y + hs * 0.05, hd.z + hs * 0.5], [hs * 0.9, hs * 0.25, hs * 0.5], { bones: ['jaw'] });
  for (const sx of [1, -1]) kit.add(glowBucket(GLOWC), ellipsoid([sx * hs * 0.28, hd.y + hs * 0.45, hd.z + hs * 0.7], [hs * 0.12, hs * 0.07, hs * 0.07], { w: 10, h: 6 }), { color: GLOWC, bones: ['head'] });
  // moss
  const rr = rng(9);
  for (let i = 0; i < 9; i++) { const a = rr() * 6.28; kit.add('skin', ellipsoid([Math.cos(a) * hs * 0.45, hd.y + hs * (1.05 + rr() * 0.1), hd.z + Math.sin(a) * hs * 0.4], [hs * 0.2, hs * 0.09, hs * 0.2], { w: 10, h: 6 }), { color: MOSS, bones: ['head'] }); }
  // crystal core on the chest + back crystals
  const cc = [0, ch.y + d.chestLength * 0.55, d.torsoDepth * 1.18];
  kit.add(glowBucket(GLOWC), ellipsoid(cc, [0.09 * sc, 0.12 * sc, 0.06 * sc], { w: 12, h: 8 }), { color: GLOWC, bones: ['chest'] });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; kit.add(glowBucket(GLOWC), tube([[cc[0] + Math.cos(a) * 0.06 * sc, cc[1] + Math.sin(a) * 0.08 * sc, cc[2] - 0.02], [cc[0] + Math.cos(a) * 0.13 * sc, cc[1] + Math.sin(a) * 0.17 * sc, cc[2] + 0.07]], (t) => 0.03 * sc * (1 - 0.9 * t) + 0.003, { radial: 5, step: 0.05, capRings: 2 }), { color: 0xffa060, bones: ['chest'] }); }
  for (let i = 0; i < 4; i++) kit.add(glowBucket(GLOWC), tube([[(i - 1.5) * 0.12 * sc, ch.y + d.chestLength * (0.5 + 0.1 * (i % 2)), -d.torsoDepth * 1.0], [(i - 1.5) * 0.2 * sc, ch.y + d.chestLength * (1.1 + 0.2 * (i % 2)), -d.torsoDepth * 1.4]], (t) => 0.045 * sc * (1 - 0.9 * t) + 0.004, { radial: 5, step: 0.05, capRings: 2 }), { color: 0xffa060, bones: ['chest'] });
  for (const s of ['L', 'R']) {
    const sx = s === 'L' ? 1 : -1;
    const J = P('upperArm_' + s), E = P('lowerArm_' + s), W = P('hand_' + s), H = P('upperLeg_' + s), K = P('lowerLeg_' + s), A = P('foot_' + s);
    // shoulder boulder with moss
    stone(ellipsoid([J.x + sx * 0.03 * sc, J.y + 0.02 * sc, J.z], [0.2 * sc, 0.16 * sc, 0.18 * sc], { w: 18, h: 12 }), { bones: ['chest', 'shoulder_' + s, 'upperArm_' + s], amp: 0.05 });
    kit.add('skin', ellipsoid([J.x + sx * 0.03 * sc, J.y + 0.14 * sc, J.z], [0.14 * sc, 0.05 * sc, 0.13 * sc], { w: 10, h: 6 }), { color: MOSS, bones: ['chest', 'shoulder_' + s, 'upperArm_' + s] });
    stone(tube([J, E], (t) => 0.115 * sc * (1 - 0.1 * t), { radial: 14, step: 0.08, capRings: 3 }), { bones: ['shoulder_' + s, 'upperArm_' + s, 'lowerArm_' + s], amp: 0.04 });
    stone(tube([E.clone().add(V(0, 0.0, 0)), W.clone().lerp(E, 0.0)], (t) => lerp(0.13, 0.16, t) * sc, { radial: 14, step: 0.08, capRings: 3 }), { bones: ['upperArm_' + s, 'lowerArm_' + s, 'hand_' + s], amp: 0.045 });
    stone(ellipsoid([W.x, W.y - 0.1 * sc, W.z], [0.19 * sc, 0.19 * sc, 0.19 * sc], { w: 16, h: 12 }), { bones: ['lowerArm_' + s, 'hand_' + s], amp: 0.05 });
    stone(tube([H, K], (t) => lerp(0.15, 0.125, t) * sc, { radial: 14, step: 0.08, capRings: 3 }), { bones: ['hips', 'upperLeg_' + s, 'lowerLeg_' + s], amp: 0.04 });
    stone(tube([K, A], (t) => lerp(0.125, 0.115, t) * sc, { radial: 14, step: 0.08, capRings: 3 }), { bones: ['upperLeg_' + s, 'lowerLeg_' + s, 'foot_' + s], amp: 0.04 });
    stone(ellipsoid([K.x, K.y, K.z + 0.03], [0.14 * sc, 0.1 * sc, 0.14 * sc], { w: 12, h: 8 }), { bones: ['upperLeg_' + s, 'lowerLeg_' + s], amp: 0.03 });
    rock([A.x, A.y * 0.45, A.z + 0.07 * sc], [0.24 * sc, A.y * 0.9, 0.42 * sc], { bones: ['lowerLeg_' + s, 'foot_' + s] });
    kit.add(glowBucket(GLOWC), ellipsoid([K.x, K.y + 0.0, K.z + 0.15 * sc], [0.025 * sc, 0.04 * sc, 0.02 * sc], { w: 6, h: 4 }), { color: GLOWC, bones: ['lowerLeg_' + s] });
  }
  const metas = fin(kit);
  for (const m of metas) if (m.userData.bucket === 'skin') m.material = vcMaterial('stone');
  return { radius: 0.9 };
}

export const NEUTRAL_UNITS = { neutral_bandit: bandit, neutral_ogre: ogre, neutral_golem: golem };
