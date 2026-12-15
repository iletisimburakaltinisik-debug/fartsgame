// Undead units (modeler B, Phase 6): detailed skeletal anatomy + tattered cloth, skinned to the humanoid / mounted rig.
import * as THREE from 'three';
import { PALETTES, vcMaterial, makeMaterial } from '../materials.js';
import {
  Kit, createBody, PROFILES, V, lerp, clamp, rng, ellipsoid, grid, bbox, lathe, mergeGeos, prepare, sculpt, lumpy, xf, rotAbout, subsetTris, smoothNormals,
  tabard as bodyTabard, cape as bodyCape, robe as bodyRobe, belt as bodyBelt,
} from './body.js';
import { tube, finishKit, skeleton, skull, spline, swordParts, holdParts, scytheStaffParts, shovelParts, lanceParts, roundShieldGeo, glowBucket } from './undead_parts.js';
import { buildHorse } from './mounts.js';
import { auraDisc } from './parts.js';

const PU = PALETTES.undead;
const GLOW = PU.glow;
const PURP = 0xb060ff;
const ROBE = 0x5a2fa0, ROBE_D = 0x34205e, ROBE_L = 0x7a44cc, RAG = 0x3a2a4a, RUST = 0xb07a50, IRON = 0x6f6c80;

function setup(rig, tc, name, o = {}) {
  const pre = o.prefix ?? '';
  const kit = new Kit(rig, { teamColor: tc, prefix: pre, name });
  const B = createBody(kit, PROFILES.human, { skin: 0xeee6c6 });
  skeleton(kit, { thick: o.thick ?? 1, seed: o.seed ?? 3, quality: o.quality ?? 1, armoured: o.armoured });
  const sk = skull(kit, { glow: o.glow ?? GLOW, size: o.size ?? 1.12, lite: (o.quality ?? 1) < 0.6 });
  const d = B.d, s = d.height / 1.75;
  return { kit, B, sk, d, s, pre };
}

// ---- cloth pieces -------------------------------------------------------------------------------------------------
/** Sleeve over an arm with a wide ragged cuff. */
function sleeve(U, S, color, { r = 0.038, cuff = 0.045, len = 1.0 } = {}) {
  const { kit, s } = U;
  const J = kit.pos('upperArm_' + S), E = kit.pos('lowerArm_' + S), W = kit.pos('hand_' + S);
  const end = E.clone().lerp(W, len);
  const pts = spline([J.clone().add(V(0, 0.01 * s, 0)), E, end], 14);
  const g = tube(pts, (t) => (lerp(r, r * 0.8, Math.min(1, t * 1.6)) + cuff * s * Math.pow(Math.max(0, t - 0.62) / 0.38, 2)) * s, { radial: 12, step: 0.04, capA: 'sphere', capB: 'none', thick: 0.01 });
  const p = g.attributes.position, rr = rng(5);
  for (let i = 0; i < p.count; i++) { if (p.getY(i) < end.y + 0.05 * s) p.setY(i, p.getY(i) + Math.sin(Math.atan2(p.getZ(i) - end.z, p.getX(i) - end.x) * 3) * 0.02 * s * (end.y + 0.05 * s - p.getY(i)) * 10 - rr() * 0.01); }
  smoothNormals(g);
  kit.add('cloth', g, { color, bones: ['chest', 'shoulder_' + S, 'upperArm_' + S, 'lowerArm_' + S, 'hand_' + S] });
}
/** Hanging ragged strips around the waist (front/sides), skinned to hips + legs. */
function rags(U, color, { n = 9, y0, len = 0.5, spread = 1.0, rx = 0.13, rz = 0.1, w = 0.075, seed = 3, bucket = 'cloth', cloth = null, angle0 = -1.2, angle1 = 1.2, front = 1 } = {}) {
  const { kit, s } = U;
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = lerp(angle0, angle1, n === 1 ? 0.5 : i / (n - 1)) * spread, L = len * s * (0.65 + r() * 0.5);
    const cx = Math.sin(a) * rx * s, cz = front * Math.cos(a) * rz * s;
    const ca = Math.cos(a), sa = Math.sin(a);
    const g = grid(2, 6, (u, v) => {
      const wv = w * s * (1 - 0.5 * v * v) * (u - 0.5), out = 0.02 * s * v + 0.05 * s * v * v * spread;
      return [cx + ca * wv + sa * out, y0 - v * L, cx === 0 && false ? 0 : cz + (-sa * wv) * front + ca * out * front + Math.sin(v * 4 + i) * 0.01 * s];
    }, { uvRep: [1, 2] });
    kit.add(bucket, g, { color: typeof color === 'function' ? color(i) : color, bones: cloth ? undefined : ['hips', 'spine', 'upperLeg_L', 'upperLeg_R', 'lowerLeg_L', 'lowerLeg_R'], cloth, lateral: 1.4, topology: 0 });
  }
}
/** Hood shell over the skull with the face opening cut out. */
function hood(U, color, { back = 0.28, open = 1 } = {}) {
  const { kit, sk, s } = U;
  const { hs, C, R, hp } = sk;
  const g = ellipsoid([C[0], C[1] + 0.02 * hs, C[2] - 0.12 * hs], [R[0] * 1.32, R[1] * 1.22, R[2] * 1.3], { w: 36, h: 24 });
  sculpt(g, [{ c: [C[0], C[1] + 0.35 * hs, C[2] - 0.7 * hs], r: [0.5 * hs, 0.5 * hs, 0.45 * hs], k: back * hs, dir: [0, 0.7, -0.7] }]);
  const sub = subsetTris(prepare(g), (x, y, z) => !(z > C[2] + 0.12 * hs && y < hp.y + 0.98 * hs && Math.abs(x - C[0]) < 0.36 * hs * open) && y > hp.y - 0.02 * hs);
  sub.translate(0, 0, 0);
  kit.add('cloth', sub, { color, bones: ['head', 'neck'] });
  // cowl draping to the shoulders
  const cowl = tube([[0, hp.y + 0.2 * hs, -0.02], [0, kit.pos('neck').y - 0.03 * s, -0.02 * s]], (t) => [lerp(0.55 * hs, 0.16 * s + 0.0, t) * 1.0, lerp(0.5 * hs, 0.12 * s, t), 0, -0.03 * s * t], { radial: 22, step: 0.03, capA: 'none', capB: 'rim', ref: [1, 0, 0], fwd: [0, 0, 1] });
  kit.add('cloth', cowl, { color, bones: ['head', 'neck', 'chest'] });
}
/** Iron cap (rusty) with nose guard. */
function ironCap(U, color = RUST, { cheeks = true, crest = null } = {}) {
  const { kit, sk } = U;
  const { hs, C, R } = sk;
  const dome = ellipsoid([C[0], C[1] + 0.01 * hs, C[2] - 0.01 * hs], [R[0] * 1.07, R[1] * 1.07, R[2] * 1.08], { w: 20, h: 8, theta: [0, 1.0] });
  kit.add('metal', dome, { color, bones: ['head'] });
  const ry = C[1] + R[1] * 1.07 * Math.cos(1.0);
  const rimr = Math.sin(1.0);
  const rim = tube(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI * 2; return [C[0] + Math.cos(a) * R[0] * 1.08 * rimr, ry, C[2] - 0.01 * hs + Math.sin(a) * R[2] * 1.09 * rimr]; }), 0.034 * hs, { radial: 6, step: 0.05, capRings: 1 });
  kit.add('metal', rim, { color: 0x4a4458, bones: ['head'] });
  kit.add('metal', tube([[C[0], ry - 0.02 * hs, C[2] + R[2] * 1.0], [C[0], C[1] - 0.13 * hs, C[2] + R[2] * 1.02]], (t) => 0.038 * hs * (1 + 0.5 * t), { radial: 8, step: 0.02, capRings: 3 }), { color, bones: ['head'] });
  if (cheeks) for (const sx of [1, -1]) kit.add('metal', ellipsoid([C[0] + sx * R[0] * 0.95, C[1] - R[1] * 0.12, C[2] + R[2] * 0.08], [0.04 * hs, 0.2 * hs, 0.17 * hs], { w: 12, h: 10 }), { color, bones: ['head'] });
  if (crest) kit.add('cloth', ellipsoid([C[0], C[1] + R[1] * 1.05, C[2] - 0.05 * hs], [0.05 * hs, 0.2 * hs, 0.4 * hs], { w: 12, h: 10 }), { color: crest, bones: ['head'] });
}
function pouchAndRope(U, color = 0x5a4026) {
  const { kit, B } = U;
  bodyBelt(B, { color, buckle: 0x9a8a60, pouch: 1 });
}

// ---- units ---------------------------------------------------------------------------------------------------------
function worker(rig, tc) {
  const U = setup(rig, tc, 'ud_worker', { thick: 0.95, seed: 11 });
  const { kit, B, d, s } = U;
  const ROBEW = 0x5b4a6a;
  B.torso({ off: 0.028 * s, bucket: 'cloth', color: ROBEW, ops: [], capA: 'rim', capB: 'rim', y0: B.hipsY - 0.01, y1: B.chestY + d.chestLength * 0.95, bones: B.SK.torso });
  bodyRobe(B, { color: ROBEW, y0: B.hipsY + 0.02, y1: 0.16 * s, flare: 0.5, amp: 0.045 });
  rags(U, (i) => (i % 2 ? 0x4a3a5a : 0x6a5878), { n: 6, y0: 0.2 * s + 0.0, len: 0.2, spread: 1.6, rx: 0.2, rz: 0.19, w: 0.1, angle0: -2.9, angle1: 2.9, front: 1, seed: 8 });
  for (const S of ['L', 'R']) sleeve(U, S, ROBEW, { r: 0.036, cuff: 0.04, len: 0.92 });
  hood(U, 0x6a5890);
  bodyBelt(B, { color: 0x5a4026, buckle: 0x9a8a60, pouch: 1 });
  bodyTabard(B, { bucket: 'team', len: 0.5, width: 0.5, flare: 0.1, y0: B.spineY + 0.03 });
  bodyCape(B, { bucket: 'team', len: 0.55, width: 0.75 });
  holdParts(kit, 'hand_R', shovelParts(), { tilt: 0.9, scale: s * 1.1, pos: [0, -0.08 * s, 0] });
  finishKit(kit, tc, makeMaterial, vcMaterial, THREE.DoubleSide);
  return { radius: 0.5 };
}

function skeletonWarrior(rig, tc) {
  const U = setup(rig, tc, 'ud_skel', { thick: 1.12, seed: 4 });
  const { kit, B, d, s } = U;
  ironCap(U, RUST);
  rags(U, (i) => (i % 2 ? 0x6a3a30 : 0x4a2e30), { n: 7, y0: B.hipsY + 0.02 * s, len: 0.3, spread: 0.8, rx: 0.12, rz: 0.1, w: 0.07, angle0: -1.3, angle1: 1.3 });
  bodyTabard(B, { bucket: 'team', len: 0.5, width: 0.55, flare: 0.2, y0: B.spineY + 0.04 * s });
  bodyBelt(B, { color: 0x4a3018, buckle: 0x8a7a50, pouch: -1 });
  // rusty pauldron + chest strap
  const J = kit.pos('upperArm_L');
  kit.add('metal', ellipsoid([J.x + 0.01 * s, J.y + 0.01 * s, J.z], [0.07 * s, 0.05 * s, 0.07 * s], { w: 20, h: 12, theta: [0, 1.7] }), { color: RUST, bones: ['shoulder_L', 'upperArm_L', 'chest'] });
  kit.add('leather', tube([[-0.11 * s, B.chestY + 0.2 * s, 0.07 * s], [0.0, B.chestY + 0.1 * s, 0.085 * s], [0.12 * s, B.chestY - 0.02 * s, 0.07 * s]], 0.014 * s, { radial: 8, step: 0.03, capRings: 2 }), { color: 0x4a3018, bones: ['chest', 'spine'] });
  // round shield on the left forearm
  const sh = roundShieldGeo(0.24 * s, [0.075 * s, -0.12 * s, 0]);
  for (const [g, b, c] of [[sh.face, 'wood', tc], [sh.rim, 'metal', RUST], [sh.boss, 'metal', RUST]]) kit.add(b, g, { color: c, bones: ['lowerArm_L'], localTo: 'lowerArm_L' });
  holdParts(kit, 'hand_R', swordParts(0.82, { w: 0.04 }), { tilt: 1.05, scale: s * 1.05, pos: [0, -0.085 * s, 0], metalColor: 0xc4a888, woodColor: 0x5a4028 });
  finishKit(kit, tc, makeMaterial, vcMaterial, THREE.DoubleSide);
  return { radius: 0.5 };
}

function archer(rig, tc) {
  const U = setup(rig, tc, 'ud_archer', { thick: 0.95, seed: 6 });
  const { kit, B, d, s } = U;
  hood(U, 0x4a3a6a, { back: 0.22 });
  bodyCape(B, { bucket: 'team', len: 0.85, width: 1.15, flare: 0.8 });
  rags(U, (i) => (i % 2 ? 0x4a3a5a : 0x362a48), { n: 8, y0: B.hipsY + 0.02 * s, len: 0.38, spread: 1.1, rx: 0.12, rz: 0.1, w: 0.075, angle0: -1.5, angle1: 1.5 });
  bodyBelt(B, { color: 0x3a2a1a, buckle: 0x9a8a60, pouch: 1 });
  // quiver on the back with bone arrows
  const qy = B.chestY + 0.16 * s;
  const qv = ellipsoid([0.05 * s, qy, -0.115 * s], [0.045 * s, 0.2 * s, 0.045 * s], { w: 14, h: 10 });
  rotAbout(qv, [0.05 * s, qy, -0.115 * s], [0.0, 0, -0.35]); smoothNormals(qv);
  kit.add('leather', qv, { color: 0x4a3018, bones: ['chest'] });
  for (let i = 0; i < 4; i++) kit.add('bone', tube([[0.07 * s + i * 0.012 * s, qy + 0.18 * s, -0.115 * s + (i % 2) * 0.02 * s], [0.12 * s + i * 0.012 * s, qy + 0.32 * s, -0.12 * s]], 0.004 * s, { radial: 5, step: 0.05, capRings: 2 }), { color: 0xe6dcb8, bones: ['chest'] });
  // bone bow (limbs bend forward) in hand_L
  const bowPts = spline([[0, -0.62, 0.1], [0, -0.3, 0.01], [0, 0, -0.02], [0, 0.3, 0.01], [0, 0.62, 0.1]], 24);
  const bowGeo = tube(bowPts, (t) => 0.02 * (1 - 0.55 * Math.abs(t - 0.5) * 2) + 0.005, { radial: 10, step: 0.03, capRings: 3 });
  const string = tube([[0, -0.62, 0.1], [0, 0.62, 0.1]], 0.0035, { radial: 5, step: 0.2, capRings: 1 });
  const gripG = ellipsoid([0, 0, -0.02], [0.026, 0.07, 0.026], { w: 10, h: 8 });
  holdParts(kit, 'hand_L', { bone: [bowGeo, ellipsoid([0, 0.63, 0.1], [0.012, 0.03, 0.012], { w: 8, h: 6 }), ellipsoid([0, -0.63, 0.1], [0.012, 0.03, 0.012], { w: 8, h: 6 })], leather: [gripG, string], leatherColor: 0x4a3018 }, { tilt: Math.PI / 2, scale: s * 1.1, pos: [0, -0.085 * s, 0], boneColor: 0xe6dcb8 });
  finishKit(kit, tc, makeMaterial, vcMaterial, THREE.DoubleSide);
  return { projectileBone: 'hand_L', radius: 0.5 };
}

function necromancer(rig, tc) {
  const U = setup(rig, tc, 'ud_necro', { thick: 0.95, seed: 9, glow: PURP });
  const { kit, B, d, s, sk } = U;
  // layered robe: inner dark robe, outer long robe, stole in team colour
  B.torso({ off: 0.03 * s, bucket: 'cloth', color: ROBE_D, ops: [], capA: 'rim', capB: 'rim', y0: B.hipsY - 0.01, y1: B.chestY + d.chestLength * 1.0, bones: B.SK.torso });
  bodyRobe(B, { color: ROBE, y0: B.hipsY + 0.03, y1: 0.06 * s, flare: 1.15, amp: 0.05, folds: 11 });
  rags(U, (i) => (i % 2 ? ROBE_L : ROBE_D), { n: 6, y0: 0.16 * s, len: 0.26, spread: 1.7, rx: 0.2, rz: 0.19, w: 0.1, angle0: -3.0, angle1: 3.0, seed: 4 });
  for (const S of ['L', 'R']) sleeve(U, S, ROBE, { r: 0.04, cuff: 0.08, len: 0.86 });
  // shaped, layered high collar: two flared shells, raised at the back, open at the front, glowing trim
  {
    const nk = kit.pos('neck');
    for (let j = 0; j < 2; j++) {
      const y0 = nk.y - 0.03 * s + j * 0.05 * s, hgt = (0.15 + j * 0.05) * s;
      const rxf = (t) => lerp(0.1, 0.17 + 0.03 * j, t) * s, rzf = (t) => lerp(0.085, 0.12 + 0.02 * j, t) * s;
      const g = tube([[0, y0, 0], [0, y0 + hgt, 0]], (t) => [rxf(t), rzf(t), 0, -0.015 * s * t], { radial: 24, step: 0.03, capA: 'none', capB: 'none', ref: [1, 0, 0], fwd: [0, 0, 1] });
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const z = p.getZ(i), t = (p.getY(i) - y0) / hgt; if (z < 0) p.setY(i, p.getY(i) + Math.pow(-z / (0.13 * s), 1.3) * 0.1 * s * t * (1 + j * 0.5)); else p.setY(i, p.getY(i) - Math.min(1, z / (0.08 * s)) * 0.045 * s * t); }
      smoothNormals(g);
      kit.add('cloth', g, { color: j ? ROBE_L : ROBE_D, bones: ['chest', 'neck', 'head'] });
      const rim = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, x = Math.cos(a) * rxf(1), z = Math.sin(a) * rzf(1) - 0.015 * s; rim.push([x, y0 + hgt + (z < 0 ? Math.pow(-(z + 0.015 * s) / (0.13 * s), 1.3) * 0.1 * s * (1 + j * 0.5) : -Math.min(1, z / (0.08 * s)) * 0.045 * s), z]); }
      kit.add(glowBucket(PURP), tube(rim, 0.006 * s, { radial: 5, step: 0.04, capRings: 1 }), { color: PURP, bones: ['chest', 'neck', 'head'] });
    }
  }
  bodyTabard(B, { bucket: 'team', len: 0.95, width: 0.42, flare: 0.15, y0: B.chestY + d.chestLength * 0.85, trim: true, trimColor: 0xb8a0e0 });
  bodyCape(B, { bucket: 'team', len: 0.95, width: 0.9, flare: 0.9 });
  bodyBelt(B, { color: 0x2a1a3a, buckle: 0xc8b8f0, pouch: 0 });
  // bone crown: ring of tines with a purple gem
  const { hs, C, R, hp } = sk;
  const cy = hp.y + 0.86 * hs;
  const ring = tube(Array.from({ length: 33 }, (_, i) => { const a = i / 32 * Math.PI * 2; return [C[0] + Math.cos(a) * R[0] * 1.0, cy, C[2] + Math.sin(a) * R[2] * 0.98]; }), 0.04 * hs, { radial: 8, step: 0.02, capRings: 2 });
  kit.add('bone', ring, { color: 0xe6dcb8, bones: ['head'] });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.2, h = (i % 2 ? 0.34 : 0.5) * hs;
    kit.add('bone', tube([[C[0] + Math.cos(a) * R[0], cy, C[2] + Math.sin(a) * R[2]], [C[0] + Math.cos(a) * R[0] * 0.95, cy + h, C[2] + Math.sin(a) * R[2] * 0.95]], (t) => 0.05 * hs * (1 - 0.9 * t) + 0.004, { radial: 8, step: 0.02, capRings: 3, capA: 'flat' }), { color: 0xeee6c6, bones: ['head'] }); }
  kit.add(glowBucket(PURP), ellipsoid([C[0], cy + 0.02 * hs, C[2] + R[2] * 1.0], [0.07 * hs, 0.09 * hs, 0.05 * hs], { w: 12, h: 8 }), { color: PURP, bones: ['head'] });
  const st = scytheStaffParts(2.1, PURP);
  holdParts(kit, 'hand_R', st, { tilt: 0.12, scale: s, pos: [0, -0.09 * s, 0], glowColor: PURP, boneColor: 0xeee6c6, woodColor: 0x3a2a4a });
  finishKit(kit, tc, makeMaterial, vcMaterial, THREE.DoubleSide);
  return { projectileBone: 'hand_R', height: d.height * 1.25, radius: 0.5 };
}

function rider(rig, tc) {
  const mount = buildHorse(rig, { teamColor: tc, skeletal: true, glow: GLOW });
  const U = setup(rig, tc, 'ud_rider', { prefix: 'rider_', thick: 1.3, seed: 12, quality: 0.5, armoured: true, size: 1.3 });
  const { kit, B, d, s, sk } = U;
  const ARM = 0x9478e0, ARMD = 0x6a50b8;
  ironCap(U, ARM, { crest: 0x5a2fa0 });
  // cuirass over the ribcage, pauldrons, bracers
  B.torso({ off: 0.03 * s, bucket: 'leather', color: ARM, y0: B.chestY - 0.02 * s, y1: B.chestY + d.chestLength * 0.92, bones: B.SK.torso, capA: 'rim', capB: 'rim' });
  B.torso({ off: 0.03 * s, bucket: 'leather', color: ARMD, y0: B.hipsY, y1: B.chestY + 0.0, bones: B.SK.torso, capA: 'rim', capB: 'rim', noAbs: true });
  for (const S of ['L', 'R']) {
    const J = kit.pos('upperArm_' + S), sx = S === 'L' ? 1 : -1;
    kit.add('leather', ellipsoid([J.x + sx * 0.012 * s, J.y + 0.012 * s, J.z], [0.085 * s, 0.065 * s, 0.085 * s], { w: 22, h: 14, theta: [0, 1.75] }), { color: ARM, bones: ['shoulder_' + S, 'upperArm_' + S, 'chest'] });
    kit.add('leather', ellipsoid([J.x + sx * 0.02 * s, J.y + 0.07 * s, J.z], [0.012 * s, 0.07 * s, 0.012 * s], { w: 8, h: 6 }), { color: 0xeee6c6, bones: ['shoulder_' + S, 'upperArm_' + S, 'chest'] });
    const E = kit.pos('lowerArm_' + S), W = kit.pos('hand_' + S);
    kit.add('leather', tube([E.clone().lerp(W, 0.12), E.clone().lerp(W, 0.9)], (t) => 0.034 * s * (1 - 0.1 * t), { radial: 14, step: 0.03, capA: 'rim', capB: 'rim', thick: 0.012 }), { color: ARMD, bones: ['lowerArm_' + S, 'hand_' + S] });
  }
  bodyTabard(B, { bucket: 'team', len: 0.55, width: 0.6, flare: 0.3, y0: B.spineY + 0.04 * s });
  bodyCape(B, { bucket: 'team', len: 1.0, width: 1.0, flare: 0.9 });
  rags(U, (i) => (i % 2 ? 0x5a42a0 : 0x3a2f66), { n: 7, y0: B.hipsY + 0.02 * s, len: 0.3, spread: 0.9, rx: 0.12, rz: 0.1, w: 0.07, angle0: -1.4, angle1: 1.4 });
  bodyBelt(B, { color: 0x3a2a5a, buckle: 0xc8b8f0 });
  const ln = lanceParts(2.5);
  holdParts(kit, 'hand_R', ln, { tilt: 1.45, scale: s, pos: [0, -0.08 * s, 0], metalColor: 0x8a88a0, woodColor: 0x3a2a48 });
  finishKit(kit, tc, makeMaterial, vcMaterial, THREE.DoubleSide);
  return { projectileBone: 'rider_hand_R', radius: 0.9 };
}

function hero(rig, tc) {
  const U = setup(rig, tc, 'ud_hero', { thick: 1.2, seed: 13, size: 1.14 });
  const { kit, B, d, s, sk } = U;
  const GOLD = 0xffc83a, ARM = 0x4a3a70;
  // royal robe: layered dark purple, gold hem
  B.torso({ off: 0.03 * s, bucket: 'cloth', color: ROBE_D, ops: [], capA: 'rim', capB: 'rim', y0: B.hipsY - 0.01, y1: B.chestY + d.chestLength * 1.0, bones: B.SK.torso });
  bodyRobe(B, { color: ROBE, y0: B.hipsY + 0.03, y1: 0.08 * s, flare: 1.0, amp: 0.05, folds: 13 });
  rags(U, (i) => (i % 2 ? ROBE_L : 0x2a1e44), { n: 8, y0: 0.18 * s, len: 0.24, spread: 1.7, rx: 0.2, rz: 0.19, w: 0.1, angle0: -3.0, angle1: 3.0, seed: 14 });
  // gorget and plate pauldrons with gold edges and bone spikes
  kit.add('metal', tube([[0, B.neckY - 0.01 * s, 0], [0, B.neckY + 0.07 * s, 0]], (t) => [0.14 * s * (1 - 0.35 * t), 0.1 * s * (1 - 0.3 * t)], { radial: 24, step: 0.02, capA: 'rim', capB: 'rim', thick: 0.01, ref: [1, 0, 0], fwd: [0, 0, 1] }), { color: ARM, bones: ['chest', 'neck'] });
  for (const S of ['L', 'R']) {
    const J = kit.pos('upperArm_' + S), sx = S === 'L' ? 1 : -1;
    const pd = ellipsoid([J.x + sx * 0.015 * s, J.y + 0.015 * s, J.z], [0.1 * s, 0.075 * s, 0.1 * s], { w: 24, h: 14, theta: [0, 1.8] });
    kit.add('metal', pd, { color: ARM, bones: ['shoulder_' + S, 'upperArm_' + S, 'chest'] });
    kit.add('metal', tube(Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI * 2; return [J.x + sx * 0.015 * s + Math.cos(a) * 0.1 * s * Math.sin(1.8), J.y + 0.015 * s + 0.075 * s * Math.cos(1.8), J.z + Math.sin(a) * 0.1 * s * Math.sin(1.8)]; }), 0.011 * s, { radial: 6, step: 0.03, capRings: 2 }), { color: GOLD, bones: ['shoulder_' + S, 'upperArm_' + S, 'chest'] });
    for (let i = 0; i < 3; i++) kit.add('bone', tube([[J.x + sx * (0.04 + i * 0.02) * s, J.y + 0.07 * s, J.z + (i - 1) * 0.045 * s], [J.x + sx * (0.1 + i * 0.045) * s, J.y + (0.15 + i * 0.04) * s, J.z + (i - 1) * 0.07 * s]], (t) => 0.02 * s * (1 - 0.9 * t) + 0.002, { radial: 8, step: 0.02, capRings: 2 }), { color: 0xeee6c6, bones: ['shoulder_' + S, 'upperArm_' + S, 'chest'] });
    const E = kit.pos('lowerArm_' + S), W = kit.pos('hand_' + S);
    kit.add('metal', tube([E.clone().lerp(W, 0.55), E.clone().lerp(W, 0.92)], (t) => 0.036 * s, { radial: 14, step: 0.03, capA: 'rim', capB: 'rim', thick: 0.012 }), { color: GOLD, bones: ['lowerArm_' + S, 'hand_' + S] });
  }
  sleeve(U, 'L', ROBE, { r: 0.04, cuff: 0.0, len: 0.52 }); sleeve(U, 'R', ROBE, { r: 0.04, cuff: 0.0, len: 0.52 });
  bodyTabard(B, { bucket: 'team', len: 1.0, width: 0.55, flare: 0.1, y0: B.chestY + d.chestLength * 0.8, trim: true, trimColor: GOLD });
  bodyCape(B, { bucket: 'team', len: 1.5, width: 1.1, flare: 1.0 });
  bodyBelt(B, { color: 0x1a1224, buckle: GOLD, pouch: 0 });
  // jagged bone crown with gold band and green flames at the eyes
  const { hs, C, R, hp } = sk;
  const cy = hp.y + 0.84 * hs;
  const crownRing = Array.from({ length: 33 }, (_, i) => { const a = i / 32 * Math.PI * 2; return [C[0] + Math.cos(a) * R[0] * 1.03, cy, C[2] + Math.sin(a) * R[2] * 1.02]; });
  kit.add('metal', tube(crownRing, 0.055 * hs, { radial: 10, step: 0.02, capRings: 2 }), { color: GOLD, bones: ['head'] });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.1, h = (i % 3 === 0 ? 0.55 : i % 3 === 1 ? 0.4 : 0.48) * hs;
    kit.add('bone', tube([[C[0] + Math.cos(a) * R[0] * 1.02, cy, C[2] + Math.sin(a) * R[2] * 1.0], [C[0] + Math.cos(a) * R[0] * 0.97 + Math.sin(i) * 0.02 * hs, cy + h, C[2] + Math.sin(a) * R[2] * 0.95]], (t) => 0.07 * hs * (1 - 0.92 * t) + 0.005, { radial: 8, step: 0.02, capRings: 3, capA: 'flat' }), { color: 0xf0e9cc, bones: ['head'] }); }
  kit.add(glowBucket(GLOW), ellipsoid([C[0], cy, C[2] + R[2] * 1.05], [0.07 * hs, 0.08 * hs, 0.04 * hs], { w: 12, h: 8 }), { color: GLOW, bones: ['head'] });
  for (const sx of [1, -1]) {   // ghost-green eye flames: two small teardrops per eye (max radius at t=0.3), pale-green core
    for (let k = 0; k < 2; k++) {
      const hh = (k === 0 ? 0.38 : 0.3) * hs, ox = (k === 0 ? -0.02 : 0.03) * hs, lean = 0.05 * hs * (k === 0 ? 1 : -1);
      const fp = [[sx * (0.18 * hs + ox), 0.58 * hs, 0.38 * hs], [sx * (0.18 * hs + ox) + lean * 0.5 * sx, 0.58 * hs + hh * 0.5, 0.4 * hs], [sx * (0.18 * hs + ox) + lean * sx, 0.58 * hs + hh, 0.37 * hs]].map((p) => [hp.x + p[0], hp.y + p[1], hp.z + p[2]]);
      const tear = (t) => 0.11 * hs * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.62))), 1) * (k ? 0.8 : 1) + 0.003;
      kit.add(glowBucket(0x3aff8a), tube(spline(fp, 8), tear, { radial: 10, step: 0.025, capRings: 3, capA: 'sphere' }), { color: 0x3aff8a, bones: ['head'] });
    }
    kit.add(glowBucket(0x9affc0), ellipsoid([hp.x + sx * 0.18 * hs, hp.y + 0.6 * hs, hp.z + 0.4 * hs], [0.045 * hs, 0.07 * hs, 0.04 * hs], { w: 10, h: 8 }), { color: 0x9affc0, bones: ['head'] });
  }
  const sw = swordParts(1.2, { w: 0.065, rune: GLOW });
  holdParts(kit, 'hand_R', sw, { tilt: 1.0, scale: s * 1.15, pos: [0, -0.09 * s, 0], metalColor: 0x9a9ac0, woodColor: 0x2a1e30, glowColor: GLOW });
  finishKit(kit, tc, makeMaterial, vcMaterial, THREE.DoubleSide);
  return { height: d.height * 1.1, aura: { color: GLOW, radius: 1.1 } };
}

export const UNDEAD_UNITS = {
  undead_worker: worker, undead_skeleton: skeletonWarrior, undead_archer: archer, undead_necromancer: necromancer, undead_rider: rider,
  undead_hero: hero,
};
