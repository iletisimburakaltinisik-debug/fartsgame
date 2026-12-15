import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat } from '../materials.js';
import * as G from '../geo.js';
import { C, skullProp, flame } from './common.js';

const GREEN = 0x5dffa8, PURP = 0xb060ff;
const glowG = () => glowMat(GREEN, 1.8), glowP = () => glowMat(PURP, 1.8);

function tattered(g, tc, x, y, z, h = 1.4, w = 0.6, ry = 0) {
  h *= 1.3; w *= 1.15;
  const T = teamMat(tc);
  G.put(g, G.box(w, h, 0.04, 't'), T, x, y, z, [0, ry, 0]);
  for (let i = 0; i < 3; i++) G.put(g, G.cone(w / 6, 0.25 + (i % 2) * 0.15, 3, 'b'), T, x + (i - 1) * w * 0.33, y - h, z, [Math.PI, ry, 0]);
  G.put(g, G.box(w + 0.1, 0.06, 0.06), C.ivory, x, y, z, [0, ry, 0]);
}
function boneArch(g, x, y, z, w, h, ry = 0, tube = 0.07) {
  const t = new THREE.Mesh(G.torus(w / 2, tube, 4, 10, Math.PI), C.ivory);
  t.position.set(x, y + h - w / 2, z); t.rotation.y = ry; t.castShadow = true; g.add(t);
  for (const sx of [1, -1]) G.put(g, G.cyl(tube, tube * 1.2, h - w / 2, 5, 'b'), C.ivory, x + Math.cos(ry) * sx * w / 2, y, z - Math.sin(ry) * sx * w / 2);
}
function spire(g, x, z, r, h, hr, mat = C.obs, glow = true) {
  G.put(g, G.cyl(r, r * 1.2, h, 6, 'b'), mat, x, 0.2, z);
  G.put(g, G.cone(r * 1.3, hr, 6, 'b'), C.purpleRoof, x, h + 0.2, z);
  if (glow) G.put(g, G.box(0.1, 0.5, 0.06), glowG(), x, h * 0.6, z + r * 0.95);
}

function hall(tc, g) {
  G.put(g, G.box(4.5, 0.35, 4.5, 'b'), C.obsD, 0, 0);
  G.put(g, G.box(4.0, 2.6, 4.0, 'b'), C.obs, 0, 0.3);
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) { G.put(g, G.cone(0.14, 0.5, 4, 'b'), C.ivory, s * 2.0, 2.9, -1.6 + i * 0.8); G.put(g, G.cone(0.14, 0.5, 4, 'b'), C.ivory, -1.6 + i * 0.8, 2.9, s * 2.0); }
  G.put(g, G.box(2.4, 2.0, 2.4, 'b'), C.obsL, 0, 2.9);
  G.put(g, G.cyl(0.8, 1.1, 1.3, 6, 'b'), C.obs, 0, 4.9);
  G.put(g, G.cone(1.05, 1.9, 6, 'b'), C.purpleRoof, 0, 6.2);
  for (const [x, z] of [[1.75, 1.75], [-1.75, 1.75], [1.75, -1.75], [-1.75, -1.75]]) spire(g, x, z, 0.42, 3.8 + ((x * z) > 0 ? 0.5 : 0), 1.6);
  // glowing windows
  for (const x of [-1.2, 1.2]) G.put(g, G.box(0.28, 0.9, 0.1, 'b'), glowG(), x, 1.2, 2.02);
  for (const sx of [1, -1]) G.put(g, G.box(0.1, 0.9, 0.28, 'b'), glowG(), sx * 1.22, 3.4, 0.0);
  G.put(g, G.box(0.28, 1.0, 0.1, 'b'), glowG(), 0, 3.4, 1.22);
  G.put(g, G.box(0.28, 0.6, 0.1, 'b'), glowG(), 0, 5.0, 0.92);
  for (const x of [-1.2, 1.2]) G.put(g, G.box(0.28, 0.9, 0.1, 'b'), glowG(), x, 1.2, -2.02);
  for (const sx of [1, -1]) for (const z of [-1.0, 1.0]) G.put(g, G.box(0.1, 0.9, 0.28, 'b'), glowG(), sx * 2.02, 1.2, z);
  G.put(g, G.box(0.28, 1.0, 0.1, 'b'), glowG(), 0, 3.4, -1.22);
  G.put(g, G.box(0.28, 0.6, 0.1, 'b'), glowG(), 0, 5.0, -0.92);
  for (const sx of [1, -1]) G.put(g, G.box(0.1, 0.6, 0.28, 'b'), glowG(), sx * 0.92, 5.0, 0);
  // gate: bone arch + door + skull
  G.put(g, G.box(1.2, 1.7, 0.2, 'b'), getMat(0x201830), 0, 0.3, 2.0);
  boneArch(g, 0, 0.3, 2.12, 1.6, 2.0, 0, 0.09);
  skullProp(g, 0, 2.65, 2.18, 0, 2.2, C.ivory, glowG());
  for (const sx of [1, -1]) { G.put(g, G.cyl(0.12, 0.15, 1.2, 5, 'b'), C.ivory, sx * 1.1, 0.3, 2.3); flame(g, sx * 1.1, 1.5, 2.3, GREEN, 0.8); }
  tattered(g, tc, 1.1, 2.9, 2.08, 1.9, 0.7); tattered(g, tc, -1.1, 2.9, 2.08, 1.9, 0.7);
  tattered(g, tc, 2.04, 3.5, 0.8, 1.4, 0.6, Math.PI / 2); tattered(g, tc, -2.04, 3.5, 0.8, 1.4, 0.6, Math.PI / 2);
  G.put(g, G.ico(0.18, 1), glowG(), 0, 8.4, 0);
  G.put(g, G.cone(0.08, 0.4, 4, 'b'), C.ivory, 0, 8.05, 0);
  return { height: 8.7 };
}

function barracks(tc, g) {
  G.put(g, G.box(3.6, 0.3, 3.5, 'b'), C.obsD, 0, 0, -0.1);
  G.put(g, G.box(3.3, 1.7, 2.8, 'b'), C.obs, 0, 0.25, -0.35);
  G.put(g, G.gable(3.5, 1.2, 3.2), C.purpleRoof, 0, 1.95, -0.35);
  G.put(g, G.cyl(0.07, 0.07, 3.5, 5, 'c'), C.ivory, 0, 3.2, -0.35, [0, 0, Math.PI / 2]);
  // sunken doorway with steps
  G.put(g, G.box(1.3, 1.4, 0.4, 'b'), getMat(0x201830), 0, 0.02, 1.1);
  for (let i = 0; i < 3; i++) G.put(g, G.box(1.5 - i * 0.1, 0.1, 0.25), C.obsL, 0, 0.0 + (2 - i) * 0.1, 1.3 + i * 0.22);
  boneArch(g, 0, 0.1, 1.15, 1.7, 1.7, 0, 0.09);
  for (const x of [-1.0, 1.0]) boneArch(g, x * 1.4, 0.1, 1.15, 1.0, 1.5, 0, 0.07);
  skullProp(g, 0, 1.95, 1.17, 0, 1.6, C.ivory, glowG());
  // bone ribs along the roof, skull pile
  for (let i = 0; i < 4; i++) for (const sx of [1, -1]) G.put(g, G.cyl(0.04, 0.05, 1.5, 4, 'c'), C.ivory, sx * 0.95, 2.45, -1.4 + i * 0.8, [0, 0, -sx * 0.8]);
  for (const [x, z, y] of [[-1.4, 1.6, 0.12], [-1.15, 1.7, 0.1], [-1.3, 1.45, 0.3], [1.4, 1.6, 0.12]]) skullProp(g, x, y + 0.1, z, 0.3, 1.1);
  for (const sx of [-1, 1]) { G.put(g, G.box(0.1, 1.2, 0.1, 'b'), C.ivory, sx * 1.6, 0.1, 0.4); flame(g, sx * 1.6, 1.3, 0.4, GREEN, 0.6); }
  for (const sx of [1, -1]) G.put(g, G.box(0.1, 0.6, 0.3), glowG(), sx * 1.67, 1.1, -0.9);
  tattered(g, tc, 1.45, 2.2, 1.7, 1.2, 0.6, 0); tattered(g, tc, -1.45, 2.2, 1.7, 1.2, 0.6, 0);
  tattered(g, tc, 0, 3.2, -1.9, 1.0, 0.8, 0);
  return { height: 4.0 };
}

function farm(tc, g) {
  G.put(g, G.box(2.9, 0.1, 2.9, 'b'), getMat(0x6a3a9a), 0, 0);
  // mausoleum
  G.put(g, G.box(1.2, 1.1, 1.0, 'b'), C.obsL, -0.5, 0.1, -0.85);
  G.put(g, G.gable(1.5, 0.7, 1.3), C.purpleRoof, -0.5, 1.2, -0.85);
  for (const sx of [1, -1]) G.put(g, G.cyl(0.07, 0.07, 1.1, 5, 'b'), C.ivory, -0.5 + sx * 0.5, 0.1, -0.3);
  G.put(g, G.box(0.5, 0.8, 0.1, 'b'), getMat(0x201830), -0.5, 0.1, -0.33);
  G.put(g, G.box(0.1, 0.2, 0.06), glowG(), -0.5, 0.95, -0.3);
  skullProp(g, -0.5, 1.15, -0.3, 0, 0.9, C.ivory, glowG());
  G.put(g, G.cone(0.08, 0.6, 4, 'b'), C.ivory, -0.5, 1.85, -0.85);
  // gravestones
  const rnd = [[0.7, -0.6, 0.2], [1.1, 0.1, -0.15], [0.5, 0.6, 0.1], [-0.8, 0.5, -0.2], [-0.2, 0.95, 0.15], [-1.2, -0.1, 0.1], [0.1, 0.2, -0.1], [1.1, 1.0, 0.0]];
  rnd.forEach(([x, z, r], i) => {
    const m = i % 2 ? C.stoneD : C.obsL;
    const h = 0.55 + (i % 3) * 0.12;
    G.put(g, G.box(0.38, h, 0.12, 'b'), m, x, 0.05, z, [0, r, 0.05 * (i % 3 - 1)]);
    G.put(g, G.cyl(0.19, 0.19, 0.12, 6, 'c'), m, x, 0.05 + h, z, [Math.PI / 2, 0, r]);
    G.put(g, G.cone(0.08, 0.2, 4, 'b'), C.dirt, x, 0.05, z + 0.3);
  });
  G.put(g, G.box(0.06, 0.7, 0.06, 'b'), C.ivory, 0.2, 0.05, -0.3); G.put(g, G.box(0.35, 0.06, 0.06), C.ivory, 0.2, 0.55, -0.3);
  flame(g, 1.2, 0.05, -1.1, GREEN, 0.5);
  tattered(g, tc, 1.2, 1.6, 0.5, 1.0, 0.45, 0);
  G.put(g, G.cyl(0.04, 0.04, 1.7, 4, 'b'), C.ivory, 1.2, 0.0, 0.5).position.set(1.2, 0, 0.5);
  return { height: 3.0 };
}

function altar(tc, g) {
  const T = teamMat(tc);
  G.put(g, G.cyl(1.95, 2.0, 0.3, 8, 'b'), C.obsD, 0, 0);
  G.put(g, G.cyl(1.6, 1.85, 0.35, 8, 'b'), C.obs, 0, 0.3);
  G.put(g, G.cyl(1.2, 1.4, 0.35, 8, 'b'), C.obsL, 0, 0.65);
  G.put(g, G.cyl(1.0, 1.0, 0.04, 8, 'b'), glowP(), 0, 1.0);
  // central slab
  G.put(g, G.box(1.4, 0.8, 0.8, 'b'), C.obs, 0, 1.0);
  G.put(g, G.box(1.6, 0.14, 1.0, 'b'), C.obsL, 0, 1.8);
  G.put(g, G.box(0.9, 0.04, 0.4), glowP(), 0, 1.95, 0);
  flame(g, 0, 1.98, 0, PURP, 2.2);
  // ring of curved bone pillars with purple flames
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, r = 1.55;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    G.put(g, G.cyl(0.1, 0.17, 2.6, 6, 'b'), C.ivory, x, 0.55, z, [Math.cos(a) * 0.1, 0, -Math.sin(a) * 0.1]);
    G.put(g, G.cone(0.12, 0.5, 5, 'b'), C.ivory, x - Math.sin(a) * 0.2, 3.1, z - Math.cos(a) * 0.2, [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5]);
    G.put(g, G.cyl(0.2, 0.15, 0.16, 6, 'b'), C.obsD, x, 3.05, z);
    flame(g, x, 3.2, z, PURP, 0.9);
    skullProp(g, x + Math.sin(a) * 0.17, 1.8, z + Math.cos(a) * 0.17, a, 1.0, C.ivory, glowP());
  }
  // steps in front + team cloth runner
  G.put(g, G.box(1.2, 0.08, 0.8, 'b'), T, 0, 0.64, 1.5);
  for (const sx of [1, -1]) G.put(g, G.box(0.4, 1.8, 0.04, 't'), T, sx * 0.9, 1.8, -0.6, [0, 0, 0]);
  tattered(g, tc, 0, 3.4, -1.6, 1.6, 0.9, 0);
  G.put(g, G.cyl(0.05, 0.05, 3.5, 4, 'b'), C.ivory, 0, 0.3, -1.6);
  return { height: 4.4 };
}

function tower(tc, g) {
  G.put(g, G.cyl(0.9, 1.0, 0.4, 6, 'b'), C.obsD, 0, 0);
  // twisted stack of tapering rotated boxes
  const n = 8;
  for (let i = 0; i < n; i++) {
    const s = 1.05 - i * 0.09, h = 0.55;
    G.put(g, G.box(s, h + 0.05, s, 'b'), i % 2 ? C.obs : C.obsL, 0, 0.35 + i * h, 0, [0, i * 0.28, 0]);
  }
  G.put(g, G.cone(0.34, 1.4, 4, 'b'), C.purpleRoof, 0, 0.35 + n * 0.55 - 0.1, 0, [0, 0.2, 0]);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    G.put(g, G.cone(0.1, 0.7, 4, 'b'), C.ivory, Math.sin(a) * 0.72, 0.2, Math.cos(a) * 0.72, [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3]);
  }
  for (const [y, a] of [[1.2, 0], [2.2, 1.6], [3.1, 3.1]]) G.put(g, G.box(0.1, 0.35, 0.08, 'b'), glowG(), Math.sin(a) * 0.52, y, Math.cos(a) * 0.52, [0, a, 0]);
  const orbY = 0.35 + n * 0.55 + 1.2;
  G.put(g, G.ico(0.3, 1), glowG(), 0, orbY, 0);
  G.put(g, G.ico(0.5, 1), glowMat(GREEN, 1.0, { opacity: 0.22 }), 0, orbY, 0, null, null, false);
  G.put(g, G.torus(0.5, 0.025, 4, 14), C.ivory, 0, orbY, 0, [Math.PI / 2 - 0.3, 0, 0]);
  tattered(g, tc, 0.5, 2.8, 0.55, 1.1, 0.4, 0.5);
  G.put(g, G.box(0.9, 0.12, 0.9), teamMat(tc), 0, 0.4, 0, [0, 0.4, 0]);
  return { height: orbY + 0.7 };
}

export function buildUndead(id, tc, g) {
  switch (id) {
    case 'undead_hall': return hall(tc, g);
    case 'undead_barracks': return barracks(tc, g);
    case 'undead_farm': return farm(tc, g);
    case 'undead_altar': return altar(tc, g);
    case 'undead_tower': return tower(tc, g);
  }
  throw new Error(`unknown building ${id}`);
}
