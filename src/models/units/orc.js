// Stocky comic orcs: barrel torso, short legs, HUGE forearms + fists, shoulder pads, small forward head, big tusks.
import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat, shade, PALETTES, makeMaterial } from '../materials.js';
import * as G from '../geo.js';
import * as P from './parts.js';
import { buildWolf } from './mounts.js';

const { M } = P;
const PO = PALETTES.orc;
const SKIN = PO.skin;
const skinM = makeMaterial(SKIN, 'skin'), skinD = makeMaterial(PO.skinDark, 'skin');
const leather = makeMaterial(PO.leather, 'matte'), leatherL = makeMaterial(0xa06a34, 'matte'), hideRed = makeMaterial(PO.primary, 'cloth');
const sc = (d) => d.height / 1.8;
const BLADE = getMat(0xdde4f0, { metalness: 0.1, roughness: 0.45, emissive: 0x606a7a, emissiveIntensity: 0.4 });
/** Big team-colour front + back panel on the chest/belly (readability at RTS zoom). */
function panel(rig, d, T, trim, prefix = '', k = 1) {
  const ch = rig.bones[prefix + 'chest'], s = sc(d);
  const w = d.torsoWidth * 1.15 * k, h = d.chestLength * 1.35 * k;
  G.put(ch, G.box(w, h, 0.05, 't'), T, 0, d.chestLength * 0.85, d.torsoDepth * 0.98, [-0.08, 0, 0]);
  G.put(ch, G.box(w * 1.05, 0.07 * s, 0.07), trim, 0, d.chestLength * 0.85 - h, d.torsoDepth * 1.0);
  G.put(ch, G.box(w * 0.9, h * 0.8, 0.05, 't'), T, 0, d.chestLength * 0.8, -d.torsoDepth * 0.98);
}

function spikes(bone, n, r, mat, sx = 1, up = 0.1, size = 1) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    G.put(bone, G.cone(0.045 * size, 0.2 * size, 4, 'b'), mat, Math.cos(a) * r + sx * 0.04, up + 0.02, Math.sin(a) * r, [Math.sin(a) * 1.0, 0, -Math.cos(a) * 1.0]);
  }
}

/** Body for any orc: huge forearms (radius ~2x upper arm), barrel chest, belly, big fists. */
function orcBody(rig, { prefix = '', dims, pants = leather, boots = M.leatherD, chest = skinM, glove = skinM, forearm = skinM, thick = 1, belt = true } = {}) {
  const d = dims || rig.dims, s = sc(d), B = (n) => rig.bones[prefix + n];
  P.buildBody(rig, { prefix, dims: d, skin: SKIN, chest, waist: skinM, pants, boots, thick, glove, forearm,
    upperR: 0.095 * s * thick, foreR: 0.19 * s * thick, fist: 0.17 * s * thick, legR: 0.115 * s * thick });
  const ch = B('chest'), sp = B('spine');
  G.put(ch, G.sphere(1, 8, 6), chest, 0, d.chestLength * 0.5, 0.0, null, [d.torsoWidth * 0.82 * thick, d.chestLength * 0.68, d.torsoDepth * 1.0]);  // barrel chest
  G.put(sp, G.sphere(1, 8, 6), skinM, 0, d.spineLength * 0.35, d.torsoDepth * 0.18, null, [d.torsoWidth * 0.6, d.spineLength * 0.6, d.torsoDepth * 0.8]);     // belly
  if (belt) {
    G.put(sp, G.box(d.torsoWidth * 1.2, 0.1 * s, d.torsoDepth * 1.9), M.leatherD, 0, d.spineLength * 0.12, d.torsoDepth * 0.15);
    G.put(sp, G.box(0.12 * s, 0.12 * s, 0.05), M.gold, 0, d.spineLength * 0.12, d.torsoDepth * 1.1);
  }
  return s;
}
/** Shoulder pad: big flattened dome + spikes, on the upper-arm bone. */
function pad(bone, s, sx, mat, { n = 5, spike = M.tusk, size = 1 } = {}) {
  G.put(bone, G.sphere(0.22 * s * size, 7, 4), mat, sx * 0.05, 0.05 * s, 0, null, [1.25, 0.75, 1.2]);
  G.put(bone, G.cyl(0.25 * s * size, 0.25 * s * size, 0.05, 7), M.iron, sx * 0.05, -0.02 * s, 0, [0, 0, 0.0]);
  spikes(bone, n, 0.2 * s * size, spike, sx, 0.17 * s, size * s);
}
/** Team loincloth: wide front + back panels with a red trim. */
function loin(rig, d, T, trim = M.tusk, prefix = '') {
  const hips = rig.bones[prefix + 'hips'];
  for (const z of [d.torsoDepth * 0.7, -d.torsoDepth * 0.7]) {
    G.put(hips, G.box(d.torsoWidth * 0.95, 0.5 * sc(d), 0.04, 't'), T, 0, 0.0, z);
    G.put(hips, G.box(d.torsoWidth * 0.95, 0.07, 0.05, 't'), trim, 0, -0.5 * sc(d), z);
  }
}
/** War-paint stripes in team colour on the cheeks. */
function paint(head, hs, T, J) {
  for (const sx of [1, -1]) for (let i = 0; i < 2; i++) G.put(head, G.box(hs * 0.05, hs * 0.38, hs * 0.04), T, sx * (hs * 0.3 + i * hs * 0.14), hs * 0.58, J + hs * 0.62 - i * 0.02, [0, 0, sx * 0.3]);
}

function worker(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  orcBody(rig, { pants: makeMaterial(0x8a5a30, 'matte') });
  loin(rig, d, T);
  panel(rig, d, T, M.tusk, '', 0.85);
  const ch = rig.bones.chest;
  G.put(ch, G.box(d.torsoWidth * 1.5, 0.15 * s, d.torsoDepth * 1.9), T, 0, d.chestLength * 0.62, 0, [0, 0, 0.55]);     // team sash
  const hs = P.orcHead(rig.bones.head, d, { skin: SKIN });
  G.put(rig.bones.head, G.box(hs * 1.0, hs * 0.16, hs * 0.95), T, 0, hs * 0.92, 0.08 * s);                    // bandana
  paint(rig.bones.head, hs, T, 0.08 * s);
  P.hold(rig.bones.hand_R, P.pickaxe(), 0.9, s * 1.1);
  return {};
}

function brute(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  orcBody(rig, { thick: 1.1, forearm: leatherL });
  loin(rig, d, T, M.tusk);
  const ch = rig.bones.chest;
  for (const sg of [1, -1]) G.put(ch, G.box(0.12 * s, d.chestLength * 1.15, d.torsoDepth * 1.6, 'b'), M.leatherD, sg * d.torsoWidth * 0.28, 0, 0, [0, 0, -sg * 0.25]);   // harness
  panel(rig, d, T, M.tusk, '', 1.0);
  pad(rig.bones.upperArm_L, s, 1, T, { size: 1.1 });
  pad(rig.bones.upperArm_R, s, -1, T, { size: 1.1 });
  const hs = P.orcHead(rig.bones.head, d, { skin: SKIN });
  const h = rig.bones.head, J = 0.08 * s;
  G.put(h, G.box(hs * 1.02, hs * 0.2, hs * 0.9), M.iron, 0, hs * 0.98, J, [0.1, 0, 0]);
  for (const sx of [1, -1]) G.put(h, G.cone(hs * 0.12, hs * 0.55, 4, 'b'), M.tusk, sx * hs * 0.5, hs * 1.0, J, [0, 0, -sx * 0.55]);
  P.hold(rig.bones.hand_R, P.axe2h(BLADE, M.woodD), 0.8, s * 1.25);
  return {};
}

function thrower(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  orcBody(rig, { pants: makeMaterial(0x8a5a30, 'matte'), forearm: leatherL });
  loin(rig, d, makeMaterial(PO.cloth, 'cloth'), T);
  const ch = rig.bones.chest;
  G.put(ch, G.box(d.torsoWidth * 1.5, 0.2 * s, d.torsoDepth * 1.9), T, 0, d.chestLength * 0.55, 0, [0, 0, -0.55]);   // team bandolier
  panel(rig, d, T, M.tusk, '', 0.8);
  pad(rig.bones.upperArm_L, s, 1, T, { n: 3, size: 0.8 });
  pad(rig.bones.upperArm_R, s, -1, T, { n: 3, size: 0.8 });
  const hs = P.orcHead(rig.bones.head, d, { skin: SKIN, mohawk: PO.primary });
  paint(rig.bones.head, hs, T, 0.08 * s);
  const bk = new THREE.Group(); bk.position.set(0.0, d.chestLength * 0.4, -d.torsoDepth * 1.1); bk.rotation.set(-0.15, 0, 0.35);
  for (let i = 0; i < 4; i++) {
    const sp = P.spear(1.5); sp.position.set((i - 1.5) * 0.07, 0.2, (i % 2) * 0.05); sp.rotation.z = (i - 1.5) * 0.06; bk.add(sp);
  }
  G.put(bk, G.cyl(0.08, 0.08, 0.12, 6), M.leatherD, 0, 0.0, 0);
  rig.bones.chest.add(bk);
  P.hold(rig.bones.hand_R, P.spear(1.5, BLADE), 1.2, s * 1.05);
  return { projectileBone: 'hand_R' };
}

function shaman(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc);
  const rag = makeMaterial(0x8a5a30, 'cloth'), fur = makeMaterial(0xe8dcc0, 'cloth'), furD = makeMaterial(0xa89878, 'cloth');
  orcBody(rig, { pants: rag, thick: 0.95, forearm: skinM, belt: false });
  G.put(rig.bones.hips, G.cyl(d.torsoWidth * 0.72, d.torsoWidth * 1.15, d.hipHeight - 0.15, 8, 't'), rag, 0, 0.05, 0);   // skirt
  G.put(rig.bones.hips, G.cyl(d.torsoWidth * 1.17, d.torsoWidth * 1.2, 0.12, 8, 'c'), T, 0, -(d.hipHeight - 0.15) + 0.06, 0);
  const ch = rig.bones.chest;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    G.put(ch, G.ico(0.17 * s, 0), i % 2 ? fur : furD, Math.cos(a) * d.shoulderWidth * 0.58, d.chestLength * 0.92, Math.sin(a) * d.torsoDepth * 1.2, [a, 0, 0], [1.2, 0.85, 1.2]);
  }
  G.put(ch, G.box(d.shoulderWidth * 1.2, 0.16 * s, d.torsoDepth * 2.2), T, 0, d.chestLength * 0.78, 0);   // team stole under the fur
  P.tabard(ch, d, T, null, 0.8, 0.9);
  const hs = P.orcHead(rig.bones.head, d, { skin: SKIN, eyeGlow: PO.glow });
  const h = rig.bones.head, J = 0.08 * s;
  paint(h, hs, glowMat(PO.glow, 0.9), J);
  G.put(h, G.box(hs * 0.9, hs * 0.4, hs * 0.95), M.bone, 0, hs * 1.12, J);
  G.put(h, G.box(hs * 0.4, hs * 0.26, hs * 0.6), M.bone, 0, hs * 1.08, J + hs * 0.7);
  for (const sx of [1, -1]) {
    G.put(h, G.cone(hs * 0.12, hs * 0.35, 4, 'b'), M.bone, sx * hs * 0.34, hs * 1.3, J + hs * 0.1);
    G.put(h, G.box(hs * 0.12, hs * 0.12, hs * 0.05), glowMat(PO.glow, 2), sx * hs * 0.2, hs * 1.15, J + hs * 0.98);
  }
  const fcol = [T, getMat(0x45c8ff), hideRed, T, getMat(0x45c8ff)];
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.38;
    G.put(h, G.box(hs * 0.12, hs * 1.15, hs * 0.03, 'b'), fcol[i], Math.sin(a) * hs * 0.6, hs * 1.15, -hs * 0.2, [-0.35, 0, -a]);
  }
  P.hold(rig.bones.hand_R, P.totemStaff({ orb: PO.glow, len: 1.9 }), 0.1, s);
  return { projectileBone: 'hand_R', height: d.height * 1.3 };
}

function wolfrider(rig, tc) {
  const pre = 'rider_', d = rig.dims.rider, s = sc(d), T = teamMat(tc);
  buildWolf(rig, { teamColor: tc });
  orcBody(rig, { prefix: pre, dims: d, pants: leather, forearm: leatherL, thick: 1.0 });
  const B = (n) => rig.bones[pre + n];
  pad(B('upperArm_L'), s, 1, T, { n: 4, size: 0.85 });
  pad(B('upperArm_R'), s, -1, T, { n: 4, size: 0.85 });
  G.put(B('chest'), G.box(d.torsoWidth * 1.5, 0.2 * s, d.torsoDepth * 1.9), T, 0, d.chestLength * 0.55, 0, [0, 0, 0.55]);
  panel(rig, d, T, M.tusk, pre, 0.8);
  P.tabard(B('chest'), d, T, M.tusk, 0.4, 0.6);
  const hs = P.orcHead(B('head'), d, { skin: SKIN, mohawk: 0x24180f });
  const h = B('head');
  G.put(h, G.box(hs * 1.02, hs * 0.18, hs * 0.92), M.iron, 0, hs * 0.98, 0.08 * s, [0.1, 0, 0]);
  paint(h, hs, T, 0.08 * s);
  P.hold(B('hand_R'), P.sword(0.95, { curved: true, blade: BLADE, guard: M.tusk }), 1.1, s * 1.25);
  return { projectileBone: 'rider_hand_R', radius: 0.85 };
}

function hero(rig, tc) {
  const d = rig.dims, s = sc(d), T = teamMat(tc), gold = M.gold;
  orcBody(rig, { thick: 1.15, forearm: makeMaterial(0xa06a34, 'matte'), pants: makeMaterial(0x5a3a20, 'matte') });
  loin(rig, d, T, gold);
  const ch = rig.bones.chest;
  for (const sg of [1, -1]) G.put(ch, G.box(0.14 * s, d.chestLength * 1.15, d.torsoDepth * 1.7, 'b'), M.leatherD, sg * d.torsoWidth * 0.28, 0, 0, [0, 0, -sg * 0.25]);
  panel(rig, d, T, gold, '', 1.1);
  pad(rig.bones.upperArm_L, s, 1, gold, { size: 1.3, n: 6 });
  pad(rig.bones.upperArm_R, s, -1, gold, { size: 1.3, n: 6 });
  for (const sd of ['L', 'R']) G.put(rig.bones['lowerArm_' + sd], G.cyl(0.24 * s, 0.26 * s, 0.1, 7), gold, 0, -d.lowerArmLength * 0.45, 0);   // gold bracers
  // war banner on the back
  const bk = new THREE.Group(); bk.position.set(0, d.chestLength * 0.1, -d.torsoDepth * 1.0); ch.add(bk);
  G.put(bk, G.cyl(0.04, 0.045, 2.2 * s, 5, 'b'), M.woodD, 0, 0, 0);
  G.put(bk, G.box(0.9 * s, 0.07, 0.07), gold, 0, 2.1 * s, 0);
  G.put(bk, G.box(0.8 * s, 1.0 * s, 0.05, 't'), T, 0, 2.08 * s, -0.03);
  G.put(bk, G.box(0.55 * s, 0.55 * s, 0.05), T, 0, 1.1 * s, -0.03, [0, 0, Math.PI / 4]);
  G.put(bk, G.cone(0.07, 0.3, 4, 'b'), gold, 0, 2.2 * s, 0);
  const hs = P.orcHead(rig.bones.head, d, { skin: SKIN, tusk: 1.3 });
  const h = rig.bones.head, J = 0.08 * s;
  // Helm: a dome hugging the existing skull (top at ~0.97 hs), not a second head box.
  G.put(h, G.sphere(hs * 0.56, 10, 6), M.iron, 0, hs * 0.66, J - hs * 0.02, null, [0.92, 0.6, 0.9]);
  G.put(h, G.box(hs * 1.0, hs * 0.07, hs * 0.92), gold, 0, hs * 0.7, J, [0.1, 0, 0]);   // gold band at the helm rim
  for (const sx of [1, -1]) {
    G.put(h, G.cone(hs * 0.16, hs * 0.8, 5, 'b'), M.tusk, sx * hs * 0.44, hs * 0.92, J, [0, 0, -sx * 0.7]);   // horns rising out of the helm sides
    G.put(h, G.cone(hs * 0.06, hs * 0.2, 4, 'b'), gold, sx * hs * 0.72, hs * 1.22, J, [0, 0, -sx * 0.7]);   // gold horn tips
  }
  paint(h, hs, T, J);
  // massive cleaver
  const cl = new THREE.Group();
  G.put(cl, G.cyl(0.05, 0.055, 1.3, 6), M.woodD, 0, 0.25, 0);
  G.put(cl, G.box(0.06, 0.7, 0.4, 'b'), BLADE, 0, 0.8, 0.15);
  G.put(cl, G.box(0.04, 0.7, 0.06, 'b'), T, 0, 0.8, 0.36);
  G.put(cl, G.box(0.08, 0.08, 0.45), gold, 0, 0.8, 0.15);
  G.put(cl, G.cone(0.06, 0.25, 4, 'b'), M.tusk, 0, 1.5, 0);
  P.hold(rig.bones.hand_R, cl, 0.8, s * 1.15);
  return { height: d.height * 1.08, aura: { color: PO.glow, radius: 1.1 } };
}

export const ORC_UNITS = {
  orc_worker: worker, orc_brute: brute, orc_thrower: thrower, orc_shaman: shaman, orc_wolfrider: wolfrider, orc_hero: hero,
};
