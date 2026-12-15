// Mount bodies (horse / wolf / skeletal horse) bound to the quadruped rig bones.
import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat, shade } from '../materials.js';
import * as G from '../geo.js';
import { M, segment } from './parts.js';

function ell(parent, mat, x, y, z, sx, sy, sz, rot) {
  return G.put(parent, G.sphere(1, 8, 6), mat, x, y, z, rot || null, [sx, sy, sz]);
}

function legs(rig, { coat, hoof, upperR, lowerR, skeletal, hind = 1 }) {
  const dm = rig.dims.mount;
  const upperLen = Math.abs(rig.bones.frontLegLower_L.position.y);
  const lowerLen = Math.abs(rig.bones.frontFoot_L.position.y);
  for (const f of ['front', 'back']) for (const s of ['L', 'R']) {
    const up = rig.bones[`${f}LegUpper_${s}`], lo = rig.bones[`${f}LegLower_${s}`], ft = rig.bones[`${f}Foot_${s}`];
    const k = f === 'back' ? hind : 1;
    segment(up, [0, 0.06, 0], [0, -upperLen, 0], upperR * k, upperR * 0.62, coat, 6);
    G.put(up, G.sphere(upperR * 1.05 * k, 6, 4), coat, 0, 0.02, 0, null, f === 'back' ? [1, 1.3, 1.2] : [1, 1, 1]);
    segment(lo, [0, 0, 0], [0, -lowerLen, 0], lowerR, lowerR * 0.8, skeletal ? M.boneD : coat, 5);
    G.put(lo, G.sphere(lowerR * 1.25, 5, 4), coat, 0, 0, 0);
    G.put(ft, G.cyl(lowerR * 1.1, lowerR * 1.45, 0.12, 6, 'c'), hoof, 0, -0.04, 0.01);
  }
}

export function buildHorse(rig, { teamColor, coat = 0xf0ece4, mane = 0x5a4030, caparison = false, skeletal = false, glow = 0x5fd3a0 }) {
  const b = rig.bones;
  const cm = getMat(coat), mm = getMat(mane), dark = getMat(0x3a2a48);
  const bodyM = skeletal ? getMat(0x5a2aa8) : cm;
  const bw = rig.dims.mount.bodyWidth / 2;
  const hv = new THREE.Vector3().copy(b.head.position);
  // barrel
  ell(b.body, bodyM, 0, -0.06, 0.0, bw * 1.1, 0.4, 0.72);
  ell(b.body, bodyM, 0, -0.08, 0.72, bw * 1.1, 0.4, 0.62);
  ell(b.torso, bodyM, 0, -0.05, 0.08, bw * 1.1, 0.46, 0.5);
  if (skeletal) {
    for (let i = 0; i < 5; i++) {
      const par = i < 2 ? b.body : b.torso, z = [0.1, 0.55, -0.45, -0.1, 0.22][i];
      const t = new THREE.Mesh(G.torus(0.37, 0.028, 4, 10, Math.PI * 1.15), M.bone);
      t.rotation.z = Math.PI / 2 - Math.PI * 0.575; t.position.set(0, -0.04, z); t.scale.set(0.85, 1, 1);
      t.castShadow = true; par.add(t);
    }
    G.put(b.body, G.box(0.06, 0.06, 1.5, 'c'), M.bone, 0, 0.3, 0.5);
    ell(b.body, glowMat(glow, 0.8, { opacity: 0.18 }), 0, -0.1, 0.5, bw * 1.5, 0.55, 1.2).castShadow = false;
  }
  // neck + head
  segment(b.neck, [0, -0.12, -0.12], [hv.x, hv.y, hv.z * 0.9], 0.2, 0.12, skeletal ? M.boneD : cm, 6);
  for (let i = 0; i < 5; i++) { // mane
    const t = i / 4;
    const mmM = skeletal ? glowMat(glow, 0.9, { opacity: 0.7 }) : mm;
    G.put(b.neck, G.box(0.06, 0.2, 0.12), mmM, 0, hv.y * t * 0.9 + 0.12, hv.z * 0.9 * t - 0.12, [0.6, 0, 0]);
  }
  const hg = new THREE.Group(); hg.rotation.x = 0.75; b.head.add(hg);
  const hm = skeletal ? M.bone : cm;
  G.put(hg, G.box(0.22, 0.26, 0.36), hm, 0, 0.04, 0.05);
  G.put(hg, G.box(0.15, 0.17, 0.34), hm, 0, 0.02, 0.38);
  G.put(hg, G.box(0.16, 0.1, 0.1), dark, 0, 0.0, 0.58);
  for (const sx of [1, -1]) {
    G.put(hg, G.cone(0.05, 0.16, 4, 'b'), hm, sx * 0.08, 0.16, -0.1, [-0.2, 0, sx * 0.15]);
    if (skeletal) {
      G.put(hg, G.box(0.06, 0.07, 0.04), dark, sx * 0.1, 0.1, 0.2);
      G.put(hg, G.ico(0.03, 0), glowMat(glow, 2.5), sx * 0.1, 0.1, 0.23);
    } else G.put(hg, G.box(0.04, 0.05, 0.05), M.black, sx * 0.112, 0.1, 0.18);
  }
  G.put(b.jaw, G.box(0.12, 0.07, 0.34), skeletal ? M.boneD : cm, 0, -0.05, 0.08, [0.75, 0, 0]);
  if (caparison) { // chamfron plate on the face
    G.put(hg, G.box(0.24, 0.05, 0.55), M.steel, 0, 0.16, 0.22);
    G.put(hg, G.box(0.05, 0.1, 0.1), teamMat(teamColor), 0, 0.2, 0.32);
  }
  // tail
  const tailM = skeletal ? glowMat(glow, 0.9, { opacity: 0.7 }) : mm;
  G.put(b.tail, G.cone(0.1, 0.9, 5, 'b'), tailM, 0, 0.05, -0.1, [Math.PI * 0.9, 0, 0], [1, 1, 1.2]);
  // legs
  legs(rig, { coat: skeletal ? M.bone : cm, hoof: dark, upperR: 0.11, lowerR: 0.055, skeletal, hind: 1.15 });
  // saddle
  G.put(b.saddle, G.box(0.5, 0.08, 0.6), M.leatherD, 0, -0.03, 0);
  G.put(b.saddle, G.box(0.46, 0.14, 0.1), M.leather, 0, 0.04, -0.28);
  if (caparison) {
    const tm = teamMat(teamColor), td = teamDarkMat(teamColor);
    for (const sx of [1, -1]) {
      G.put(b.body, G.box(0.05, 0.62, 1.35, 'c'), tm, sx * (bw * 1.1 + 0.02), -0.4, 0.5, [0, 0, sx * 0.06]);
      G.put(b.body, G.box(0.06, 0.07, 1.38), M.gold, sx * (bw * 1.1 + 0.05), -0.7, 0.5, [0, 0, sx * 0.06]);
      G.put(b.torso, G.box(0.05, 0.5, 0.5, 'c'), tm, sx * (bw * 1.1 + 0.02), -0.3, 0.0, [0, 0, sx * 0.06]);
    }
    G.put(b.torso, G.box(0.5, 0.6, 0.08), tm, 0, -0.3, 0.52, [0.2, 0, 0]);               // chest cloth
    G.put(b.torso, G.box(0.46, 0.18, 0.1), M.steel, 0, 0.15, 0.5);                         // peytral
    G.put(b.body, G.box(0.56, 0.1, 0.8), td, 0, 0.3, 0.2);
  }
  return {};
}

export function buildWolf(rig, { teamColor, coat = 0x8a7a6a, belly = 0xd2c4aa, harness = true }) {
  const b = rig.bones;
  const cm = getMat(coat), bm = getMat(belly), dark = getMat(0x3a2a48);
  const hv = new THREE.Vector3().copy(b.head.position);
  const bw = rig.dims.mount.bodyWidth / 2;
  ell(b.body, cm, 0, -0.04, 0.0, bw * 1.15, 0.34, 0.62);
  ell(b.body, cm, 0, -0.05, 0.6, bw * 1.15, 0.34, 0.55);
  ell(b.body, bm, 0, -0.17, 0.4, bw * 0.95, 0.24, 0.8);
  ell(b.torso, cm, 0, 0.0, 0.05, bw * 1.25, 0.4, 0.45);                       // heavy shoulders
  G.put(b.torso, G.cone(0.14, 0.3, 4, 'b'), getMat(shade(coat, 0.75)), 0, 0.22, -0.05, [-0.5, 0, 0]); // hackles
  G.put(b.body, G.cone(0.11, 0.3, 4, 'b'), getMat(shade(coat, 0.75)), 0, 0.2, 0.2, [-0.5, 0, 0]);
  segment(b.neck, [0, -0.05, -0.2], [0, hv.y, hv.z * 0.8], 0.2, 0.15, cm, 6);
  const hg = new THREE.Group(); hg.rotation.x = 0.1; b.head.add(hg);
  G.put(hg, G.box(0.3, 0.26, 0.3), cm, 0, 0.02, 0.05);
  G.put(hg, G.box(0.17, 0.15, 0.34), bm, 0, -0.03, 0.34);
  G.put(hg, G.box(0.09, 0.07, 0.07), M.black, 0, 0.03, 0.52);
  G.put(b.jaw, G.box(0.14, 0.06, 0.3), bm, 0, -0.03, 0.14);
  for (const sx of [1, -1]) {
    G.put(hg, G.cone(0.07, 0.2, 4, 'b'), cm, sx * 0.11, 0.13, -0.05, [-0.2, 0, sx * 0.1]);
    G.put(hg, G.box(0.06, 0.04, 0.05), glowMat(0xffa020, 1.6), sx * 0.12, 0.08, 0.18);
    G.put(hg, G.cone(0.015, 0.07, 4, 'b'), M.white, sx * 0.05, -0.1, 0.45, [Math.PI, 0, 0]);
    G.put(b.jaw, G.cone(0.012, 0.06, 4, 'b'), M.white, sx * 0.04, 0.0, 0.26);
  }
  G.put(b.tail, G.cone(0.12, 0.7, 5, 'b'), cm, 0, 0.0, -0.12, [Math.PI * 0.62, 0, 0], [1, 1, 1.3]);
  legs(rig, { coat: cm, hoof: dark, upperR: 0.09, lowerR: 0.05, skeletal: false, hind: 1.15 });
  // paws with claws
  for (const f of ['frontFoot', 'backFoot']) for (const s of ['L', 'R']) {
    for (const cx of [-0.025, 0.025]) G.put(b[`${f}_${s}`], G.cone(0.012, 0.07, 3, 'b'), M.bone, cx, -0.05, 0.1, [Math.PI / 2 + 0.2, 0, 0]);
  }
  // saddle blanket in team colour + harness
  const tm = teamMat(teamColor);
  G.put(b.saddle, G.box(0.8, 0.09, 1.05), tm, 0, -0.12, 0);
  G.put(b.saddle, G.box(0.5, 0.06, 0.4), M.leatherD, 0, -0.05, 0);
  for (const sx of [1, -1]) { G.put(b.saddle, G.box(0.06, 0.55, 1.05, 'c'), tm, sx * 0.4, -0.3, 0, [0, 0, sx * 0.1]);
    G.put(b.saddle, G.box(0.07, 0.07, 1.08), M.gold, sx * 0.43, -0.58, 0, [0, 0, sx * 0.1]); }
  if (harness) {
    G.put(b.torso, G.box(0.64, 0.07, 0.07), M.leatherD, 0, 0.05, 0.3);
    for (const sx of [1, -1]) G.put(b.torso, G.cone(0.04, 0.2, 4, 'b'), M.bone, sx * 0.3, 0.12, 0.3, [0, 0, -sx * 0.5]);
  }
  return {};
}
