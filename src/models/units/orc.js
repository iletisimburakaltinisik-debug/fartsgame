// Orc units (Phase 6): stocky comic skinned characters: barrel chest + belly, short bowed legs, HUGE forearms and fists,
// small forward head with brow, underbite and tusks. Built from body.js / gear.js.
import * as THREE from 'three';
import { PALETTES } from '../materials.js';
import { buildWolf } from './mounts.js';
import { DET, Kit, createBody, PROFILES, tabard, cape, belt, robe, V, sm01, lerp, tube, ellipsoid, bbox, grid, xf, taper } from './body.js';
import { COL, addParts, holdParts, axe2h, pickaxe, spear, cleaver, sword, totemStaff, pauldron, horns, torusGeo } from './gear.js';

const PO = PALETTES.orc;
const SKIN = PO.skin;
const LEATHER = 0x7a4a24, LEATHER_L = 0xa06a34;
const BLADE = 0xdde4f0;

function start(rig, tc, name, o = {}) {
  const kit = new Kit(rig, { teamColor: tc, name, prefix: o.prefix || '' });
  const B = createBody(kit, PROFILES.orc, { skin: SKIN, skinDark: PO.skinDark, muscle: o.muscle, armK: o.armK, legK: o.legK });
  return { kit, B, sc: B.sc, d: B.d };
}
/** Bare orc: torso, belly, huge arms, fists, short legs, bare feet with toes (or boots). */
function bareOrc(B, { boots = null, glove = null } = {}) {
  const { sc } = B;
  B.neck(); B.yoke(); B.torso({ noAbs: true });
  for (const s of ['L', 'R']) {
    B.arm(s); B.hand(s, { R: 0.115 * sc, bucket: glove ? 'leather' : 'skin', color: glove ?? B.skin, off: glove ? 0.01 * sc : 0 });
    B.leg(s);
    if (boots) { B.foot(s, { kind: 'boot', bucket: 'leather', color: boots, shaft: 0.07 * sc }); B.leg(s, { off: 0.016 * sc, s0: 0.82, s1: 1, bucket: 'leather', color: boots, capA: 'rim', bones: ['lowerLeg_' + s, 'foot_' + s] }); }
    else B.foot(s, { kind: 'bare', toes: true });
  }
}
function loin(B, trim = 0xffd23a, y = 0.5) {
  const { sc } = B;
  tabard(B, { bucket: 'team', color: 0xffffff, y0: B.spineY + 0.03 * sc, len: y * sc, width: 0.62, gap: 0.05 * sc, trim: true, trimColor: trim });
  cape(B, { bucket: 'team', color: 0xffffff, y0: B.hipsY + 0.06 * sc, len: 0.42 * sc, width: 0.7, flare: 0.2, gap: 0.04 * sc });
}
/** Strap across the chest/belly from one shoulder to the opposite hip, following the torso surface. */
function strap(B, sg, { color = 0x4e2e16, w = 0.028, bucket = 'leather', off = 0.02 } = {}) {
  const { sc, torsoAt } = B, pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, y = lerp(B.neckY - 0.04 * sc, B.spineY + 0.02 * sc, t), T = torsoAt(y), x = sg * T.a * lerp(0.75, -0.6, t);
    const z = T.z + T.b * Math.sqrt(Math.max(0.05, 1 - (x / T.a) ** 2)) + off * sc;
    pts.push([x, y, z]);
  }
  B.kit.add(bucket, tube(pts, () => [w * sc, w * 0.55 * sc], { radial: 8, step: 0.15, capRings: 2, ref: [1, 0, 1], fwd: [0, 1, 0] }), { color, bones: ['chest', 'spine'] });
}
function bandana(B, h, col = 0xffffff, bucket = 'team') {
  const { C, R, hs } = h;
  B.kit.add(bucket, tube([[C[0], C[1] + R[1] * 0.42, C[2]], [C[0], C[1] + R[1] * 0.62, C[2]]], () => [R[0] * 1.05, R[2] * 1.07], { radial: 18, step: 0.03, capA: 'rim', capB: 'rim', thick: 0.01 }), { color: col, bones: ['head'] });
}
function ironCap(B, h, { col = COL.iron, horn = false } = {}) {
  const { C, R, hs } = h, P = [];
  P.push({ bucket: 'metal', geo: ellipsoid([C[0], C[1] + 0.05 * hs, C[2] - 0.03 * hs], [R[0] * 1.07, R[1] * 0.9, R[2] * 1.06], { w: 20, h: 8, theta: [0, 1.5] }), color: col });
  P.push({ bucket: 'metal', geo: torusGeo(R[0] * 1.06, 0.016 * hs / 0.2, [Math.PI / 2, 0, 0], [C[0], C[1] + R[1] * 0.32, C[2] - 0.03 * hs], [1, R[2] / R[0], 1], 20), color: COL.gold });
  addParts(B.kit, P, { bones: ['head'] });
  if (horn) addParts(B.kit, horns(h, { len: 0.9 }), { bones: ['head'] });
}
function spikedPads(B, o = {}) {
  const { kit, sc } = B;
  for (const s of ['L', 'R']) {
    const [J] = B.armEnds(s);
    addParts(kit, pauldron(J, (o.r ?? 0.12) * sc, { side: s === 'L' ? 1 : -1, col: o.col ?? COL.iron, trim: o.trim ?? 0x6a4126, layers: o.layers ?? 2, spikes: o.spikes ?? 5, spike: COL.bone }), { bones: ['upperArm_' + s] });
  }
}
function bracers(B, col = LEATHER_L, trim = null) {
  for (const s of ['L', 'R']) {
    B.arm(s, { off: 0.016 * B.sc, s0: 0.62, s1: 0.93, bucket: 'leather', color: col, capA: 'rim', capB: 'rim', bones: ['lowerArm_' + s] });
    if (trim) B.arm(s, { off: 0.02 * B.sc, s0: 0.9, s1: 0.94, bucket: 'metal', color: trim, capA: 'rim', capB: 'rim', bones: ['lowerArm_' + s] });
  }
}
function bellyBelt(B, color = 0x4e2e16) { belt(B, { color, off: 0.035 * B.sc, y: B.spineY + 0.05 * B.sc, w: 0.07 * B.sc, buckle: COL.gold }); }

function worker(rig, tc) {
  const { kit, B, sc } = start(rig, tc, 'orc_worker', { muscle: 0.9 });
  bareOrc(B);
  loin(B);
  bellyBelt(B);
  strap(B, 1, { color: 0xffffff, bucket: 'team', w: 0.05, off: 0.03 });
  const head = B.head({ kind: 'orc', mood: 0.35 });
  bandana(B, head);
  holdParts(kit, pickaxe(), 'hand_R', { tilt: 0.9, scale: sc * 1.1 });
  kit.finish();
  return {};
}

function brute(rig, tc) {
  const { kit, B, sc, d } = start(rig, tc, 'orc_brute', { muscle: 1.1, armK: 1.05 });
  bareOrc(B, { boots: 0x4e2e16 });
  bracers(B, LEATHER_L, COL.iron);
  loin(B);
  strap(B, 1); strap(B, -1);
  bellyBelt(B);
  spikedPads(B, { r: 0.125, spikes: 5 });
  const head = B.head({ kind: 'orc', tusk: 1.1 });
  ironCap(B, head, { horn: true });
  holdParts(kit, axe2h(1.55, BLADE), 'hand_R', { tilt: 0.8, scale: sc * 1.25 });
  kit.finish();
  return {};
}

function thrower(rig, tc) {
  const { kit, B, sc, d } = start(rig, tc, 'orc_thrower', { muscle: 0.95 });
  bareOrc(B, { boots: 0x6a4020 });
  bracers(B, LEATHER_L);
  loin(B, 0xffd23a, 0.45);
  strap(B, -1, { color: 0xffffff, bucket: 'team', w: 0.05, off: 0.03 });
  bellyBelt(B);
  spikedPads(B, { r: 0.1, spikes: 3, layers: 1, col: LEATHER_L });
  const head = B.head({ kind: 'orc' });
  const { C, R, hs } = head;
  for (let i = 0; i < 7; i++) {   // mohawk fins front to back
    const z = C[2] + R[2] * (0.75 - i * 0.24), y = C[1] + R[1] * (0.85 - Math.abs(i - 2.5) * 0.04);
    const g = taper(0.05 * hs, 0.004, 0.55 * hs * (1 - Math.abs(i - 2.5) * 0.1), 8, 2);
    xf(g, { rot: [-0.25, 0, 0], pos: [C[0], y, z] });
    kit.add('fur', g, { color: PO.primary, bones: ['head'] });
  }
  kit.finish();
  return { projectileBone: 'hand_R' };
}

function shaman(rig, tc) {
  const { kit, B, sc, d } = start(rig, tc, 'orc_shaman', { muscle: 0.75 });
  bareOrc(B);
  robe(B, { bucket: 'cloth', color: 0x8a5a30, y1: 0.14 * sc, flare: 0.6, amp: 0.03, y0: B.spineY + 0.04 * sc });
  robe(B, { bucket: 'team', color: 0xffffff, y0: 0.2 * sc, y1: 0.14 * sc, yTop: B.spineY + 0.04 * sc, yBot: 0.14 * sc, flare: 0.6, amp: 0.03, extra: 0.006 * sc, rows: 2 });
  // fur mantle: overlapping clumps around the shoulders
  const y = B.shoulderY + 0.03 * sc;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    kit.add('fur', ellipsoid([ca * B.W0 * 1.35, y - 0.02 * sc * (i % 2), sa * 0.16 * sc], [0.09 * sc, 0.07 * sc, 0.09 * sc], { w: 8, h: 6 }), { color: i % 2 ? 0xe8dcc0 : 0xa89878, bones: ['chest', 'neck', 'upperArm_L', 'upperArm_R'] });
  }
  strap(B, 1, { color: 0xffffff, bucket: 'team', w: 0.05, off: 0.04 });
  const head = B.head({ kind: 'orc', mood: 0.2, eye: PO.glow, tusk: 0.8 });
  const { C, R, hs } = head;
  // wolf-skull headdress + feathers
  const P = [{ bucket: 'bone', geo: ellipsoid([C[0], C[1] + R[1] * 0.95, C[2] + 0.02 * hs], [R[0] * 0.8, R[1] * 0.45, R[2] * 1.0], { w: 14, h: 8 }), color: COL.bone },
    { bucket: 'bone', geo: ellipsoid([C[0], C[1] + R[1] * 0.85, C[2] + R[2] * 1.05], [R[0] * 0.35, R[1] * 0.25, R[2] * 0.5], { w: 10, h: 6 }), color: COL.bone }];
  for (const s of [1, -1]) P.push({ bucket: 'bone', geo: tube([[C[0] + s * R[0] * 0.5, C[1] + R[1] * 1.2, C[2]], [C[0] + s * R[0] * 0.7, C[1] + R[1] * 1.55, C[2] - 0.05 * hs]], (t) => 0.06 * hs * (1 - t) + 0.005, { radial: 8, step: 0.05, capRings: 2 }), color: COL.bone });
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.4;
    P.push({ bucket: 'cloth', geo: grid(3, 6, (u, v) => [C[0] + Math.sin(a) * R[0] * 1.2 + (u - 0.5) * 0.05 * hs, C[1] + R[1] * 1.1 + Math.cos(a) * v * 0.9 * hs, C[2] - R[2] * 0.6 - v * 0.3 * hs]), color: [0xe05020, 0x45c8ff, 0xffd23a, 0x45c8ff, 0xe05020][i] });
  }
  addParts(kit, P, { bones: ['head'] });
  holdParts(kit, totemStaff({ len: 1.9, orb: PO.glow }), 'hand_R', { tilt: 0.1, scale: sc });
  kit.finish();
  return { projectileBone: 'hand_R', height: d.height * 1.3 };
}

function wolfrider(rig, tc) {
  const pre = 'rider_';
  const { kit, B, sc, d } = start(rig, tc, 'orc_wolfrider', { prefix: pre, muscle: 0.9, armK: 0.78 });
  if (!DET.far) buildWolf(rig, { teamColor: tc });
  bareOrc(B, { boots: 0x4e2e16 });
  bracers(B, LEATHER_L);
  loin(B);
  strap(B, 1, { color: 0xffffff, bucket: 'team', w: 0.05, off: 0.03 });
  bellyBelt(B);
  spikedPads(B, { r: 0.078, spikes: 3, layers: 1 });
  const head = B.head({ kind: 'orc', tusk: 1.15 });
  ironCap(B, head);
  holdParts(kit, sword(0.95, { curved: 0.35, bladeCol: BLADE, guard: COL.bone }), 'hand_R', { tilt: 1.1, scale: sc * 1.25 });
  kit.finish();
  return { projectileBone: 'rider_hand_R', radius: 0.85 };
}

function hero(rig, tc) {
  const { kit, B, sc, d } = start(rig, tc, 'orc_hero', { muscle: 1.3, armK: 1.1 });
  bareOrc(B, { boots: 0x3a2412 });
  bracers(B, 0x5a3a20, COL.gold);
  loin(B, COL.gold, 0.6);
  strap(B, 1); strap(B, -1);
  bellyBelt(B, 0x3a2412);
  spikedPads(B, { r: 0.15, spikes: 6, layers: 3, col: COL.gold, trim: COL.goldD });
  // war banner on the back
  const T = B.torsoAt(B.chestY + 0.1 * sc), bx = 0, bz = T.back - 0.06 * sc;
  kit.add('leather', tube([[bx, B.hipsY, bz], [bx, B.hipsY + 2.2 * sc, bz]], () => 0.03 * sc, { radial: 10, step: 0.1, capRings: 3 }), { color: 0x4e2e16, bones: ['chest'] });
  kit.add('metal', bbox([bx, B.hipsY + 2.1 * sc, bz], [0.9 * sc, 0.05 * sc, 0.05 * sc], 0.02), { color: COL.gold, bones: ['chest'] });
  kit.add('team', grid(8, 10, (u, v) => [bx + (u - 0.5) * 0.8 * sc, B.hipsY + 2.08 * sc - v * 0.95 * sc * (1 - Math.abs(u - 0.5) * 0.5), bz - 0.04 - Math.sin(v * 3 + u * 2) * 0.02]), { color: 0xffffff, bones: ['chest'] });
  const tip = taper(0.05 * sc, 0.003, 0.3 * sc, 8, 2); tip.translate(bx, B.hipsY + 2.2 * sc, bz);
  kit.add('metal', tip, { color: COL.gold, bones: ['chest'] });
  const head = B.head({ kind: 'orc', tusk: 1.35, browK: 1.2 });
  ironCap(B, head, { col: COL.ironD, horn: true });
  holdParts(kit, cleaver(), 'hand_R', { tilt: 0.8, scale: sc * 1.15 });
  kit.finish();
  return { height: d.height * 1.08, aura: { color: PO.glow, radius: 1.1 } };
}

export const ORC_UNITS = {
  orc_worker: worker, orc_brute: brute, orc_thrower: thrower, orc_shaman: shaman, orc_wolfrider: wolfrider, orc_hero: hero,
};
