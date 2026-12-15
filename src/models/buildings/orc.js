import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat } from '../materials.js';
import * as G from '../geo.js';
import { C, banner, skullProp, flame } from './common.js';

const LOG = getMat(0x8a5528), LOGD = getMat(0x5a3418), LOGL = getMat(0xb07838), SPIKE = getMat(0x5a3418);

function spikePost(g, x, z, h, r = 0.11, s = 1) {
  G.put(g, G.cyl(r * 0.9, r, h, 6, 'b'), LOG, x, 0, z);
  G.put(g, G.cone(r * 0.95, 0.3 * s, 6, 'b'), SPIKE, x, h, z);
}
function strip(g, tc, x, y, z, h = 1.3, w = 0.45, ry = 0) {
  h *= 1.3; w *= 1.3;
  const T = teamMat(tc);
  G.put(g, G.box(w, h, 0.04, 't'), T, x, y, z, [0, ry, 0]);
  G.put(g, G.box(w * 0.7, w * 0.7, 0.04), T, x, y - h, z, [0, ry, Math.PI / 4]);
  G.put(g, G.box(w + 0.1, 0.07, 0.07), LOGD, x, y, z, [0, ry, 0]);
}

function hall(tc, g) {
  const T = teamMat(tc);
  G.put(g, G.box(4.4, 0.3, 4.2, 'b'), getMat(0x7a5a38), 0, 0, 0);
  // log walls
  for (let i = 0; i < 6; i++) { G.put(g, G.cyl(0.3, 0.3, 4.0, 6, 'c'), i % 2 ? LOG : LOGD, 0, 0.5 + i * 0.5, 1.7, [0, 0, Math.PI / 2]); G.put(g, G.cyl(0.3, 0.3, 4.0, 6, 'c'), i % 2 ? LOG : LOGD, 0, 0.5 + i * 0.5, -1.7, [0, 0, Math.PI / 2]); }
  for (let i = 0; i < 6; i++) for (const sx of [1, -1]) G.put(g, G.cyl(0.3, 0.3, 3.2, 6, 'c'), i % 2 ? LOGD : LOG, sx * 1.9, 0.5 + i * 0.5, 0, [Math.PI / 2, 0, 0]);
  // big hide roof (steep gable) with crossed gable beams
  G.put(g, G.gable(4.4, 2.6, 4.3), C.orcRoof, 0, 3.4, 0);
  G.put(g, G.gable(4.45, 0.3, 4.4), C.hide, 0, 5.75, 0);
  for (let i = 0; i < 7; i++) G.put(g, G.cone(0.13, 0.7, 4, 'b'), C.boneY, -1.8 + i * 0.6, 5.9, 0);
  for (const sz of [1, -1]) for (let i = 0; i < 4; i++) G.put(g, G.cone(0.1, 0.45, 4, 'b'), C.bone, -1.4 + i * 0.95, 4.2 + 0.0, sz * 1.95, [sz * 1.0, 0, 0]);
  for (const sz of [1, -1]) for (const s2 of [1, -1]) G.put(g, G.cyl(0.07, 0.09, 2.1, 5, 'c'), LOGL, 0, 5.2, sz * 2.18, [0, 0, s2 * 0.5]);
  G.put(g, G.cyl(0.12, 0.12, 4.4, 5), LOGD, 0, 6.05, 0, [0, 0, Math.PI / 2]);
  for (const sx of [1, -1]) G.put(g, G.cone(0.14, 0.45, 5, 'b'), SPIKE, sx * 1.95, 5.95, 0, [0, 0, -sx * Math.PI / 2]);
  // hide patches in red
  for (const [x, y] of [[-1.2, 4.0], [1.0, 4.4], [0.0, 4.9]]) G.put(g, G.box(1.0, 0.7, 0.05), C.hideR, x, y, 1.15, [-0.78 + 0.0, 0, 0]);
  // entrance
  G.put(g, G.box(1.3, 1.9, 0.2, 'b'), C.door, 0, 0.3, 1.78);
  for (const sx of [1, -1]) { spikePost(g, sx * 0.85, 2.0, 2.6, 0.13); skullProp(g, sx * 0.85, 2.4, 2.15, 0, 1.4); }
  // corner spiked posts with team strips
  for (const [x, z] of [[2.05, 1.9], [-2.05, 1.9], [2.05, -1.9], [-2.05, -1.9]]) spikePost(g, x, z, 3.8, 0.17, 1.3);
  strip(g, tc, 2.1, 3.7, 1.9, 1.8, 0.7, Math.PI / 2); strip(g, tc, -2.1, 3.7, 1.9, 1.8, 0.7, Math.PI / 2);
  strip(g, tc, 0, 3.3, 2.05, 1.6, 0.9, 0);
  skullProp(g, 0, 3.55, 2.1, 0, 2.0);
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) G.put(g, G.cone(0.08, 0.4, 4, 'b'), C.bone, sx * 2.1, 1.0 + i * 0.6, 0.8 + (i % 2) * 0.5, [0, 0, -sx * 1.2]);
  flame(g, 0, 0.05, 2.35, 0xff7a20, 0.8);
  return { height: 6.8 };
}

function barracks(tc, g) {
  const T = teamMat(tc);
  G.put(g, G.cyl(1.85, 1.85, 0.12, 14, 'b'), getMat(0xe0b870), 0, 0);       // sand floor
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI / 2) < 0.42) continue; // gate gap at +Z
    const x = Math.cos(a) * 1.75, z = Math.sin(a) * 1.75, h = 2.0 + (i % 3) * 0.3;
    G.put(g, G.cyl(0.14, 0.18, h, 6, 'b'), i % 2 ? LOG : LOGD, x, 0, z);
    G.put(g, G.cone(0.16, 0.45, 6, 'b'), SPIKE, x, h, z);
  }
  G.put(g, G.torus(1.75, 0.07, 4, 24), LOGD, 0, 1.0, 0, [Math.PI / 2, 0, 0]);
  // gate posts with skulls
  for (const sx of [1, -1]) { G.put(g, G.cyl(0.18, 0.22, 3.0, 6, 'b'), LOGL, sx * 0.62, 0, 1.7); G.put(g, G.cone(0.2, 0.5, 6, 'b'), SPIKE, sx * 0.62, 3.0, 1.7); skullProp(g, sx * 0.62, 2.3, 1.86, 0, 1.4); }
  G.put(g, G.box(1.6, 0.2, 0.2), LOGD, 0, 2.6, 1.7);
  strip(g, tc, 0, 2.6, 1.78, 1.1, 0.7, 0);
  // war drum + stand
  G.put(g, G.cyl(0.55, 0.45, 0.7, 10, 'b'), LOGD, -0.7, 0.12, -0.2);
  G.put(g, G.cyl(0.52, 0.52, 0.08, 10, 'b'), getMat(0xd8c8a0), -0.7, 0.82, -0.2);
  G.put(g, G.torus(0.52, 0.04, 4, 10), T, -0.7, 0.62, -0.2, [Math.PI / 2, 0, 0], [1, 1, 3]);
  G.put(g, G.cyl(0.53, 0.53, 0.12, 10, 'b'), T, -0.7, 0.45, -0.2);
  // central banner pole + weapon rack
  G.put(g, G.cyl(0.1, 0.12, 3.6, 6, 'b'), LOG, 0.3, 0, 0.0);
  strip(g, tc, 0.3, 3.5, 0.0, 1.5, 0.9, 0.6);
  skullProp(g, 0.3, 3.7, 0, 0, 1.2);
  G.put(g, G.box(1.0, 0.06, 0.06), LOGD, 0.9, 0.9, -1.1); G.put(g, G.box(0.08, 1.0, 0.08, 'b'), LOGD, 0.4, 0, -1.1); G.put(g, G.box(0.08, 1.0, 0.08, 'b'), LOGD, 1.4, 0, -1.1);
  for (let i = 0; i < 4; i++) { G.put(g, G.box(0.06, 0.7, 0.2, 'b'), C.iron, 0.55 + i * 0.25, 0.9, -1.1, [0, 0, 0.1]); }
  return { height: 4.2 };
}

function farm(tc, g) {
  const T = teamMat(tc);
  G.put(g, G.cyl(1.35, 1.4, 0.15, 10, 'b'), getMat(0xb07838), 0, 0);
  G.put(g, G.cyl(1.2, 1.3, 1.0, 10, 'b'), C.hide, 0, 0.1);
  G.put(g, G.cone(1.5, 2.0, 10, 'b'), C.orcRoof, 0, 1.0);
  // crossing poles at the peak
  for (const a of [0.3, 2.4]) G.put(g, G.cyl(0.05, 0.06, 1.8, 5, 'c'), LOGL, 0, 3.0, 0, [0.35, a, 0.35]);
  G.put(g, G.cyl(1.32, 1.4, 0.3, 10, 'b'), T, 0, 0.9);              // team band
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; G.putY(g, G.box(0.4, 1.4, 0.04, 'b'), C.hideR, Math.sin(a) * 1.42, 1.04, Math.cos(a) * 1.42, a, -0.64); }
  G.put(g, G.box(0.7, 1.0, 0.1, 'b'), C.door, 0, 0.1, 1.28);
  skullProp(g, 0.0, 1.4, 1.35, 0, 1.0);
  G.put(g, G.cyl(0.04, 0.04, 0.9, 4, 'b'), LOGD, 1.1, 0, 1.0); G.put(g, G.box(0.5, 0.3, 0.05), T, 1.1, 0.9, 1.0).position.x = 1.1;
  return { height: 3.6 };
}

function spiritlodge(tc, g) {
  const T = teamMat(tc), blue = glowMat(0x60b8ff, 2.0);
  G.put(g, G.cyl(1.9, 1.95, 0.15, 12, 'b'), getMat(0xb07838), 0, 0);
  G.put(g, G.cyl(1.55, 1.7, 0.9, 12, 'b'), C.hide, 0, 0.1);
  G.put(g, G.cone(1.8, 2.6, 12, 'b'), C.orcRoof, 0, 1.0);
  G.put(g, G.cyl(1.66, 1.75, 0.25, 12, 'b'), T, 0, 0.9);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.26; G.putY(g, G.box(0.2, 2.5, 0.05, 'b'), C.hideR, Math.sin(a) * 1.68, 1.04, Math.cos(a) * 1.68, a, -0.62); }
  // totem pole through the roof
  G.put(g, G.cyl(0.3, 0.34, 5.8, 8, 'b'), LOG, 0, 0.1, 0);
  const faces = [1.0, 2.1, 3.2, 4.3];
  faces.forEach((y, i) => {
    G.put(g, G.box(0.62, 0.8, 0.62), i % 2 ? LOGL : LOGD, 0, y + 1.3, 0, [0, i * 0.5, 0]);
    G.put(g, G.box(0.2, 0.12, 0.1), blue, 0.14, y + 1.5, 0.3, [0, i * 0.5, 0]).position.set(Math.sin(i * 0.5 + 0.4) * 0.3, y + 1.5, Math.cos(i * 0.5 + 0.4) * 0.3);
    G.put(g, G.box(0.2, 0.12, 0.1), blue, 0, y + 1.5, 0).position.set(Math.sin(i * 0.5 - 0.4) * 0.3, y + 1.5, Math.cos(i * 0.5 - 0.4) * 0.3);
    G.put(g, G.box(0.35, 0.1, 0.1), C.dark, Math.sin(i * 0.5) * 0.32, y + 1.2, Math.cos(i * 0.5) * 0.32, [0, i * 0.5, 0]);
  });
  // wings / top
  for (const sx of [1, -1]) G.put(g, G.box(0.9, 0.12, 0.1), LOGD, sx * 0.5, 5.5, 0, [0, 0, sx * 0.35]);
  G.put(g, G.cone(0.3, 0.6, 5, 'b'), C.bone, 0, 5.9, 0);
  G.put(g, G.ico(0.22, 1), blue, 0, 6.7, 0);
  G.put(g, G.ico(0.4, 1), glowMat(0x60b8ff, 1.0, { opacity: 0.25 }), 0, 6.7, 0, null, null, false);
  // bone chimes
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; G.put(g, G.cyl(0.03, 0.03, 0.4 + (i % 3) * 0.12, 4, 't'), C.bone, Math.sin(a) * 0.9, 4.4, Math.cos(a) * 0.9); }
  G.put(g, G.torus(0.9, 0.04, 4, 14), LOGD, 0, 4.4, 0, [Math.PI / 2, 0, 0]);
  // door + blue orbs + team banners
  G.put(g, G.box(0.8, 1.2, 0.1, 'b'), C.door, 0, 0.1, 1.55, [0, 0, 0]);
  for (const sx of [1, -1]) { G.put(g, G.cyl(0.08, 0.1, 1.5, 5, 'b'), LOG, sx * 1.0, 0, 1.8); G.put(g, G.ico(0.14, 0), blue, sx * 1.0, 1.7, 1.8); }
  strip(g, tc, 1.5, 2.2, 1.0, 1.2, 0.5, 0.6); strip(g, tc, -1.5, 2.2, 1.0, 1.2, 0.5, -0.6);
  return { height: 7.2 };
}

function tower(tc, g) {
  const T = teamMat(tc);
  for (const [x, z] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
    G.put(g, G.cyl(0.1, 0.13, 3.6, 6, 'b'), LOG, x * 0.82, 0, z * 0.82, [-z * 0.07, 0, x * 0.07]);
  }
  for (const y of [1.0, 2.1]) for (const [ax, az, w, ry] of [[0, 0.62, 1.5, 0], [0, -0.62, 1.5, 0], [0.62, 0, 1.5, Math.PI / 2], [-0.62, 0, 1.5, Math.PI / 2]]) {
    G.put(g, G.box(w, 0.07, 0.07), LOGD, ax, y, az, [0, ry, 0]);
  }
  G.put(g, G.box(1.85, 0.16, 1.85, 'b'), LOGL, 0, 3.4, 0);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const x = Math.max(-0.9, Math.min(0.9, Math.cos(a) * 1.3)), z = Math.max(-0.9, Math.min(0.9, Math.sin(a) * 1.3));
    G.put(g, G.cyl(0.05, 0.07, 0.7, 5, 'b'), LOG, x, 3.55, z);
    G.put(g, G.cone(0.07, 0.25, 5, 'b'), C.bone, x, 4.25, z);
  }
  G.put(g, G.box(1.9, 0.3, 0.06), T, 0, 3.8, 0.94);
  G.put(g, G.cyl(0.06, 0.08, 1.2, 5, 'b'), LOGD, 0.85, 3.5, -0.85);
  G.put(g, G.cone(0.96, 1.0, 6, 'b'), C.orcRoof, 0, 4.6);
  for (const s of [1, -1]) G.put(g, G.cyl(0.05, 0.05, 1.2, 5), LOGD, s * 0.7, 4.3, 0, [0, 0, 0]);
  G.put(g, G.cone(0.05, 0.3, 4, 'b'), C.bone, 0, 5.5);
  skullProp(g, 0, 3.7, 0.86, 0, 1.2);
  // ladder
  for (const sx of [0.14, -0.14]) G.put(g, G.box(0.05, 3.3, 0.05, 'b'), LOGD, sx + 0.3, 0.0, 0.92, [-0.13, 0, 0]);
  for (let i = 0; i < 8; i++) G.put(g, G.box(0.36, 0.04, 0.05), LOGD, 0.3, 0.3 + i * 0.4, 0.92 - i * 0.052);
  strip(g, tc, -0.7, 3.4, -0.78, 0.9, 0.35, 0);
  return { height: 5.6 };
}

export function buildOrc(id, tc, g) {
  switch (id) {
    case 'orc_hall': return hall(tc, g);
    case 'orc_barracks': return barracks(tc, g);
    case 'orc_farm': return farm(tc, g);
    case 'orc_spiritlodge': return spiritlodge(tc, g);
    case 'orc_tower': return tower(tc, g);
  }
  throw new Error(`unknown building ${id}`);
}
