import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat, shade } from '../materials.js';
import * as G from '../geo.js';
import * as P from './parts.js';
import { buildWolf } from './mounts.js';

const { M } = P;
const SKIN = 0x5e8a3a;
const sc = (d) => d.height / 2.0;

function spikes(bone, n, r, mat, sx = 1, up = 0.1) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    G.put(bone, G.cone(0.035, 0.17, 4, 'b'), mat, Math.cos(a) * r + sx * 0.04, up + 0.02, Math.sin(a) * r, [Math.sin(a) * 1.0, 0, -Math.cos(a) * 1.0]);
  }
}

function loin(d, bone, tc, mat) {
  P.tabard(bone, d, mat, teamMat(tc), 0.5, 0.45);
}

function worker(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  P.buildBody(rig, { skin: SKIN, chest: getMat(SKIN), waist: getMat(SKIN), pants: getMat(shade(SKIN, 0.85)), boots: M.leatherD, thick: 1.0, glove: getMat(SKIN) });
  P.belt(rig.bones.spine, d, M.leatherD, M.bone);
  const cl = getMat(0x6b4a2b);
  G.put(rig.bones.hips, G.box(d.torsoWidth * 1.05, 0.38, 0.03, 't'), cl, 0, -0.04, d.torsoDepth * 0.55);
  G.put(rig.bones.hips, G.box(d.torsoWidth * 1.05, 0.38, 0.03, 't'), cl, 0, -0.04, -d.torsoDepth * 0.55);
  G.put(rig.bones.chest, G.box(d.torsoWidth * 1.35, 0.1, d.torsoDepth * 1.45), T, 0, d.chestLength * 0.55, 0, [0, 0, 0.5]);   // team sash
  const hs = P.orcHead(rig.bones.head, d, { skin: SKIN });
  G.put(rig.bones.head, G.box(hs * 1.0, hs * 0.14, hs * 0.96), T, 0, hs * 0.86, 0);   // bandana
  P.hold(rig.bones.hand_R, P.pickaxe(), 0.9, s * 1.1);
  return { strideSpeed: 1.3 };
}

function brute(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  const lea = getMat(0x6b4a2b), pad = getMat(0x4a3320);
  P.buildBody(rig, { skin: SKIN, chest: getMat(SKIN), waist: getMat(SKIN), pants: getMat(0x4a3320), boots: M.leatherD, thick: 1.25, glove: M.leatherD, forearm: M.leatherD });
  P.belt(rig.bones.spine, d, M.leatherD, M.bone);
  // chest harness + team war-apron
  for (const sg of [1, -1]) G.put(rig.bones.chest, G.box(0.1, d.chestLength * 1.1, d.torsoDepth * 1.35), lea, sg * d.torsoWidth * 0.3, 0.0, 0, [0, 0, -sg * 0.25]).position.y += d.chestLength * 0.5;
  P.tabard(rig.bones.chest, d, T, M.bone, 0.6, 0.5);
  // big spiked shoulder pads (team coloured left, leather right)
  for (const [sd, m, sx] of [['L', T, 1], ['R', pad, -1]]) {
    const ua = rig.bones['upperArm_' + sd];
    G.put(ua, G.sphere(0.24 * s, 6, 4), m, sx * 0.04, 0.05, 0, null, [1.2, 0.8, 1.15]);
    spikes(ua, 5, 0.17 * s, M.bone, sx, 0.15);
    G.put(ua, G.cyl(0.14 * s, 0.14 * s, 0.07, 6), M.iron, sx * 0.05, -0.15, 0, [0, 0, Math.PI / 2]);
  }
  const hs = P.orcHead(rig.bones.head, d, { skin: SKIN });
  const h = rig.bones.head;
  G.put(h, G.box(hs * 1.02, hs * 0.18, hs * 0.96), M.iron, 0, hs * 0.92, 0);                // iron brow band
  for (const sx of [1, -1]) G.put(h, G.cone(hs * 0.1, hs * 0.5, 4, 'b'), M.bone, sx * hs * 0.5, hs * 0.95, 0, [0, 0, -sx * 0.5]);  // horns
  P.hold(rig.bones.hand_R, P.axe2h(M.steelD, M.woodD), 0.8, s * 1.15, 0, 0, 0.0);
  return { strideSpeed: 1.25 };
}

function thrower(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  P.buildBody(rig, { skin: SKIN, chest: getMat(SKIN), waist: getMat(0x7a5a30), pants: getMat(0x6b4a2b), boots: M.leatherD, thick: 0.9, glove: getMat(SKIN), forearm: M.leatherD });
  P.belt(rig.bones.spine, d, M.leatherD, M.bone);
  G.put(rig.bones.chest, G.box(d.torsoWidth * 1.35, 0.12, d.torsoDepth * 1.45), T, 0, d.chestLength * 0.5, 0, [0, 0, -0.5]); // team bandolier
  P.tabard(rig.bones.chest, d, getMat(0x7a5a30), T, 0.4, 0.45);
  const hs = P.orcHead(rig.bones.head, d, { skin: SKIN, mohawk: 0xb03020 });
  // spear bundle on back
  const bk = new THREE.Group(); bk.position.set(0.0, d.chestLength * 0.4, -d.torsoDepth * 0.9); bk.rotation.set(-0.15, 0, 0.35);
  for (let i = 0; i < 4; i++) {
    const sp = P.spear(1.5); sp.position.set((i - 1.5) * 0.06, 0.2, (i % 2) * 0.05); sp.rotation.z = (i - 1.5) * 0.06; bk.add(sp);
  }
  G.put(bk, G.cyl(0.07, 0.07, 0.1, 6), M.leatherD, 0, 0.0, 0);
  rig.bones.chest.add(bk);
  P.hold(rig.bones.hand_R, P.spear(1.5), 1.2, s);
  return { strideSpeed: 1.35, projectileBone: 'hand_R' };
}

function shaman(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc), TD = teamDarkMat(tc);
  const rag = getMat(0x5a4a32), fur = getMat(0x8a8478), furD = getMat(0x5e5a50);
  P.buildBody(rig, { skin: SKIN, chest: rag, waist: rag, sleeve: getMat(SKIN), pants: rag, boots: M.leatherD, thick: 0.85,
    robe: { mat: rag, trim: T, flare: 0.8, sash: T } });
  // fur mantle
  const ch = rig.bones.chest;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    G.put(ch, G.ico(0.15 * s, 0), i % 2 ? fur : furD, Math.cos(a) * d.shoulderWidth * 0.5, d.chestLength * 0.92, Math.sin(a) * d.torsoDepth * 0.9, [a, 0, 0], [1.1, 0.8, 1.1]);
  }
  G.put(ch, G.box(d.shoulderWidth * 1.05, 0.12, d.torsoDepth * 1.7), T, 0, d.chestLength * 0.82, 0);   // team trim under the fur
  const hs = P.orcHead(rig.bones.head, d, { skin: SKIN, eyeGlow: 0x60c8ff });
  const h = rig.bones.head;
  // war paint
  for (const sx of [1, -1]) G.put(h, G.box(hs * 0.08, hs * 0.5, hs * 0.04), getMat(0x60c8ff, { emissive: 0x2080c0, emissiveIntensity: 0.6 }), sx * hs * 0.32, hs * 0.5, hs * 0.46);
  // wolf-skull headdress + feathers
  G.put(h, G.box(hs * 0.8, hs * 0.4, hs * 0.9), M.bone, 0, hs * 1.05, 0.02);
  G.put(h, G.box(hs * 0.35, hs * 0.25, hs * 0.6), M.bone, 0, hs * 1.02, hs * 0.65);
  for (const sx of [1, -1]) {
    G.put(h, G.cone(hs * 0.1, hs * 0.3, 4, 'b'), M.bone, sx * hs * 0.3, hs * 1.25, hs * 0.1);
    G.put(h, G.box(hs * 0.1, hs * 0.1, hs * 0.04), glowMat(0x60c8ff, 2), sx * hs * 0.2, hs * 1.1, hs * 0.5);
  }
  const fcol = [T, getMat(0x3aa0d0), getMat(0xd04030), T, getMat(0x3aa0d0)];
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.38;
    G.put(h, G.box(hs * 0.1, hs * 1.1, hs * 0.03, 'b'), fcol[i], Math.sin(a) * hs * 0.6, hs * 1.15, -hs * 0.3, [-0.35, 0, -a]);
  }
  P.hold(rig.bones.hand_R, P.totemStaff({ orb: 0x60b8ff, len: 1.9 }), 0.1, s);
  return { strideSpeed: 1.2, projectileBone: 'hand_R', height: d.height * 1.3 };
}

function wolfrider(rig, tc) {
  const pre = 'rider_', d = rig.dims.rider, s = sc(d), T = teamMat(tc);
  buildWolf(rig, { teamColor: tc });
  P.buildBody(rig, { prefix: pre, dims: d, skin: SKIN, chest: getMat(SKIN), waist: getMat(0x6b4a2b), pants: getMat(0x4a3320), boots: M.leatherD, thick: 1.1, glove: M.leatherD });
  const B = (n) => rig.bones[pre + n];
  P.belt(B('spine'), d, M.leatherD, M.bone);
  for (const [sd, m, sx] of [['L', T, 1], ['R', getMat(0x4a3320), -1]]) {
    const ua = B('upperArm_' + sd);
    G.put(ua, G.sphere(0.2 * s, 6, 4), m, sx * 0.04, 0.05, 0, null, [1.2, 0.8, 1.1]);
    spikes(ua, 4, 0.14 * s, M.bone, sx, 0.12);
  }
  P.tabard(B('chest'), d, T, M.bone, 0.4, 0.5);
  const hs = P.orcHead(B('head') && rig.bones[pre + 'head'], d, { skin: SKIN, mohawk: 0x222222 });
  const h = B('head');
  G.put(h, G.box(hs * 1.02, hs * 0.16, hs * 0.96), M.iron, 0, hs * 0.9, 0);
  P.hold(B('hand_R'), P.sword(0.95, { curved: true, blade: M.steelD, guard: M.bone }), 1.1, s * 1.15);
  return { strideSpeed: 3.2, projectileBone: 'rider_hand_R', radius: 0.85 };
}

export const ORC_UNITS = {
  orc_worker: worker, orc_brute: brute, orc_thrower: thrower, orc_shaman: shaman, orc_wolfrider: wolfrider,
};
