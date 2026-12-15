import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat } from '../materials.js';
import * as G from '../geo.js';
import { C, banner, crenel, crenelBox, roundTower } from './common.js';

function hall(tc, g) {
  const T = teamMat(tc);
  // curtain base + central keep + 4 corner towers
  G.put(g, G.box(4.2, 0.4, 4.2, 'b'), C.stoneD, 0, 0, 0);
  G.put(g, G.box(3.9, 2.8, 3.9, 'b'), C.stone, 0, 0.3, 0);
  crenelBox(g, 3.9, 3.9, 3.1, C.stoneL, 0.5, 0.35);
  G.put(g, G.box(2.5, 2.6, 2.5, 'b'), C.stoneL, 0, 3.1, 0);
  crenelBox(g, 2.5, 2.5, 5.7, C.stone, 0.5, 0.35);
  // keep roof: blue pyramid with gold finial
  G.put(g, G.pyramid(2.2, 1.5, 2.2), C.roofBlue, 0, 5.7);
  G.put(g, G.cone(0.08, 0.5, 4, 'b'), C.gold, 0, 7.15);
  for (const [x, z] of [[1.7, 1.7], [-1.7, 1.7], [1.7, -1.7], [-1.7, -1.7]]) roundTower(g, x, z, 0.62, 4.0, C.stone, C.roofBlue, 1.5, tc);
  // gate + steps
  G.put(g, G.box(1.2, 1.7, 0.2, 'b'), C.door, 0, 0.3, 1.97);
  G.put(g, G.cyl(0.6, 0.6, 0.2, 8, 'c'), C.door, 0, 2.0, 1.97, [Math.PI / 2, 0, 0], [1, 1, 1]);
  G.put(g, G.box(1.5, 0.15, 0.3), C.gold, 0, 2.15, 1.98);
  G.put(g, G.box(1.8, 0.2, 0.5, 'b'), C.stoneD, 0, 0, 2.2);
  // windows
  for (const x of [-1.2, 1.2]) G.put(g, G.box(0.35, 0.7, 0.1, 'b'), C.dark, x, 1.5, 1.96);
  for (const sx of [-1, 1]) G.put(g, G.box(0.1, 0.8, 0.4, 'b'), C.dark, sx * 1.26, 3.9, 0.0);
  // team banners over the gate and on the keep
  const fl = (x, y, z, ry) => {
    G.put(g, G.box(1.1, 2.0, 0.05, 't'), T, x, y, z, [0, ry, 0]);
    G.put(g, G.box(1.1, 0.1, 0.08), C.gold, x, y, z, [0, ry, 0]);
  };
  fl(-1.35, 2.9, 2.05, 0); fl(1.35, 2.9, 2.05, 0);
  banner(g, tc, 0, 6.9, 0, 1.3, 1.0, 0);
  for (const [x, z] of [[1.7, 1.7], [-1.7, 1.7], [1.7, -1.7], [-1.7, -1.7]]) G.put(g, G.box(0.5, 0.9, 0.04, 't'), T, x, 4.0, z + (z > 0 ? 0.62 : -0.62));
  return { height: 8.0 };
}

function barracks(tc, g) {
  const T = teamMat(tc);
  G.put(g, G.box(3.6, 1.1, 2.9, 'b'), C.stone, 0, 0, -0.3);
  G.put(g, G.box(3.5, 1.4, 2.8, 'b'), C.plaster, 0, 1.1, -0.3);
  // timber frame
  for (const x of [-1.7, -0.85, 0, 0.85, 1.7]) G.put(g, G.box(0.12, 1.4, 0.12, 'b'), C.beam, x, 1.1, 1.12);
  for (const z of [-1.5, -0.3, 0.8]) for (const sx of [1, -1]) G.put(g, G.box(0.12, 1.4, 0.12, 'b'), C.beam, sx * 1.75, 1.1, z);
  G.put(g, G.box(3.6, 0.12, 0.14), C.beam, 0, 2.45, 1.12);
  G.put(g, G.box(3.6, 0.12, 0.14), C.beam, 0, 1.15, 1.12);
  for (const x of [-0.425, 0.425]) { G.put(g, G.box(0.08, 1.6, 0.06), C.beam, x * 2, 1.8, 1.13, [0, 0, 0.6]); }
  G.put(g, G.gable(3.9, 1.4, 3.4), C.slate, 0, 2.5, -0.3);
  G.put(g, G.box(3.95, 0.1, 0.1), C.beam, 0, 3.9, -0.3);
  // door + windows
  G.put(g, G.box(0.9, 1.2, 0.12, 'b'), C.door, 0, 0.05, 1.13);
  G.put(g, G.box(1.1, 0.12, 0.2), C.woodD, 0, 1.28, 1.13);
  for (const x of [-1.2, 1.2]) G.put(g, G.box(0.5, 0.45, 0.1), glowMat(0xf0c860, 0.6), x, 1.4, 1.13);
  // chimney
  G.put(g, G.box(0.4, 1.2, 0.4, 'b'), C.stoneD, 1.2, 2.6, -1.1);
  // weapon rack in front, team shield on the wall, banner
  G.put(g, G.box(1.3, 0.06, 0.06), C.woodD, 0, 0.9, 1.6); G.put(g, G.box(1.3, 0.06, 0.06), C.woodD, 0, 0.45, 1.6);
  for (const x of [-0.65, 0.65]) G.put(g, G.box(0.08, 1.1, 0.08, 'b'), C.woodD, x, 0, 1.6);
  for (let i = 0; i < 5; i++) {
    G.put(g, G.cyl(0.015, 0.015, 1.3, 4, 'b'), C.wood, -0.5 + i * 0.25, 0.1, 1.55, [0.2, 0, 0]);
    G.put(g, G.pyramid(0.07, 0.15, 0.03), C.iron, -0.5 + i * 0.25, 1.38, 1.62);
  }
  G.put(g, G.box(1.1, 1.0, 0.06, 'b'), T, -1.2, 0.4, 1.17);
  G.put(g, G.box(3.4, 0.5, 0.05, 'b'), T, 0, 2.55, 1.16);
  banner(g, tc, 1.5, 3.8, 0.9, 1.1, 0.6, 0);
  return { height: 4.6 };
}

function farm(tc, g) {
  const T = teamMat(tc);
  // fenced field (left/front) with crop rows
  G.put(g, G.box(2.7, 0.08, 1.2, 'b'), C.dirt, 0, 0, 0.85);
  for (let i = 0; i < 6; i++) {
    G.put(g, G.box(2.4, 0.18 + (i % 2) * 0.05, 0.14, 'b'), getMat(i % 2 ? 0xf0c030 : 0x7ad030), 0, 0.06, 0.4 + i * 0.19);
  }
  for (let i = 0; i < 8; i++) { const x = -1.4 + i * 0.4; G.put(g, G.box(0.07, 0.5, 0.07, 'b'), C.woodD, x, 0, 1.45); }
  G.put(g, G.box(2.9, 0.06, 0.05), C.wood, 0, 0.35, 1.45); G.put(g, G.box(2.9, 0.06, 0.05), C.wood, 0, 0.2, 1.45);
  for (const sx of [1, -1]) for (let i = 0; i < 3; i++) G.put(g, G.box(0.07, 0.5, 0.07, 'b'), C.woodD, sx * 1.4, 0, 0.45 + i * 0.5);
  // cottage
  G.put(g, G.box(1.9, 0.35, 1.5, 'b'), C.stoneD, 0, 0, -0.75);
  G.put(g, G.box(1.8, 1.1, 1.4, 'b'), C.plaster, 0, 0.35, -0.75);
  for (const x of [-0.85, 0.85]) for (const z of [-1.4, -0.1]) G.put(g, G.box(0.1, 1.1, 0.1, 'b'), C.beam, x, 0.35, z);
  G.put(g, G.gable(2.3, 1.1, 1.65), C.thatch, 0, 1.4, -0.7);
  G.put(g, G.gable(2.35, 0.2, 1.7), C.thatchD, 0, 2.4, -0.7);
  G.put(g, G.box(0.5, 0.85, 0.1, 'b'), C.door, 0, 0.35, -0.04);
  G.put(g, G.box(0.4, 0.35, 0.08), glowMat(0xf0c860, 0.6), 0.6, 0.85, -0.04);
  G.put(g, G.box(0.3, 0.8, 0.3, 'b'), C.stoneD, 0.55, 1.9, -1.1);
  // team: flag on the roof + cloth awning
  banner(g, tc, -0.9, 1.9, -0.5, 0.8, 0.5, 0);
  G.put(g, G.box(0.9, 0.06, 0.4), T, -0.5, 1.0, 0.05, [0.4, 0, 0]);
  // hay bales
  G.put(g, G.cyl(0.25, 0.25, 0.4, 7, 'b'), C.thatch, 1.0, 0, 0.1, [0, 0, Math.PI / 2]);
  return { height: 3.1 };
}

function sanctum(tc, g) {
  const T = teamMat(tc), W = C.white, WD = C.stoneL;
  G.put(g, G.cyl(1.85, 1.95, 0.35, 8, 'b'), C.stoneD, 0, 0);
  G.put(g, G.cyl(1.55, 1.7, 3.2, 8, 'b'), W, 0, 0.3);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; G.put(g, G.box(0.18, 3.3, 0.18, 'b'), WD, Math.sin(a) * 1.62, 0.3, Math.cos(a) * 1.62, [0, a, 0]); }
  G.put(g, G.cyl(1.7, 1.55, 0.2, 8, 'b'), C.gold, 0, 3.4);
  G.put(g, G.cyl(1.05, 1.15, 2.3, 8, 'b'), W, 0, 3.6);
  G.put(g, G.cyl(1.2, 1.1, 0.18, 8, 'b'), C.gold, 0, 5.8);
  G.put(g, G.cone(1.45, 2.4, 8, 'b'), C.roofBlue, 0, 5.9);
  G.put(g, G.ico(0.14, 0), glowMat(0x7ac0ff, 2.5), 0, 8.4, 0);
  // arched door + windows + rune glow
  G.put(g, G.box(0.9, 1.5, 0.2, 'b'), C.door, 0, 0.35, 1.62);
  G.put(g, G.cyl(0.45, 0.45, 0.2, 8, 'c'), C.door, 0, 1.85, 1.62, [Math.PI / 2, 0, 0]);
  for (const a of [Math.PI * 0.5, Math.PI * 1.0, Math.PI * 0.0]) G.put(g, G.box(0.3, 0.8, 0.1), glowMat(0x7ac0ff, 1.0), Math.sin(a) * 1.5, 2.3, Math.cos(a) * 1.5 + (a === Math.PI * 0.5 ? 0 : 0), [0, a, 0]);
  for (const a of [0.8, 2.4, 3.9, 5.5]) G.put(g, G.box(0.25, 0.7, 0.1), glowMat(0x7ac0ff, 1.0), Math.sin(a) * 1.03, 4.6, Math.cos(a) * 1.03, [0, a, 0]);
  // floating crystals orbiting the tower
  const crys = [];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.4, r = 1.75, y = 3.2 + (i % 2) * 1.2 + i * 0.25;
    G.put(g, G.ico(0.2 + (i % 2) * 0.06, 0), glowMat(i % 2 ? 0x7ac0ff : 0x9ad8ff, 1.6), Math.sin(a) * r, y, Math.cos(a) * r, [i, i * 2, 0], [0.7, 1.3, 0.7]);
  }
  // team: pennants at the gate and a flag
  for (const sx of [-1, 1]) G.put(g, G.box(0.6, 1.4, 0.05, 't'), T, sx * 0.95, 2.6, 1.7);
  G.put(g, G.box(2.4, 0.12, 0.05), C.gold, 0, 2.62, 1.72);
  banner(g, tc, 1.45, 3.6, 0.0, 1.0, 0.6, Math.PI / 2);
  return { height: 8.6 };
}

function tower(tc, g) {
  const r = 0.8;
  G.put(g, G.cyl(0.95, 1.0, 0.5, 8, 'b'), C.stoneD, 0, 0);
  G.put(g, G.cyl(0.78, 0.85, 4.0, 8, 'b'), C.stone, 0, 0.4);
  G.put(g, G.cyl(0.98, 0.85, 0.5, 8, 'b'), C.stoneL, 0, 4.3);
  G.put(g, G.cyl(0.98, 0.98, 0.18, 8, 'b'), C.stoneL, 0, 4.8);
  crenel(g, 0.88, 4.95, 8, C.stoneL, 0.34, 0.36);
  // archer slits + door + gold band
  for (const a of [0, 1.57, 3.14, 4.7]) G.put(g, G.box(0.1, 0.5, 0.06), C.dark, Math.sin(a) * 0.82, 2.8, Math.cos(a) * 0.82, [0, a, 0]);
  G.put(g, G.box(0.5, 0.9, 0.1, 'b'), C.door, 0, 0.4, 0.84);
  G.put(g, G.cyl(0.83, 0.83, 0.1, 8, 'b'), C.gold, 0, 1.9);
  // team banner hanging below the parapet + flag on top
  G.put(g, G.box(0.8, 1.7, 0.05, 't'), teamMat(tc), 0, 4.3, 0.92);
  banner(g, tc, 0, 4.9, 0, 1.3, 0.8, 0);
  return { height: 6.4 };
}

export function buildHuman(id, tc, g) {
  switch (id) {
    case 'human_hall': return hall(tc, g);
    case 'human_barracks': return barracks(tc, g);
    case 'human_farm': return farm(tc, g);
    case 'human_sanctum': return sanctum(tc, g);
    case 'human_tower': return tower(tc, g);
  }
  throw new Error(`unknown building ${id}`);
}
