import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat, PALETTES, makeMaterial } from '../materials.js';
import * as G from '../geo.js';

const PH = PALETTES.human, PO = PALETTES.orc, PU = PALETTES.undead;
export const C = {
  // human
  stone: makeMaterial(PH.stone, 'stone'), stoneD: makeMaterial(0xb4aea0, 'stone'), stoneL: makeMaterial(0xf0ece0, 'stone'),
  white: makeMaterial(PH.primary, 'stone'), plaster: makeMaterial(0xf0e2bc, 'matte'), beam: makeMaterial(0x7a4a26, 'wood'), wood: makeMaterial(PH.wood, 'wood'), woodD: makeMaterial(0x6a4426, 'wood'),
  roofBlue: makeMaterial(PH.roof, 'matte'), slate: makeMaterial(PH.roof, 'matte'), thatch: makeMaterial(0xf0c850, 'matte'), thatchD: makeMaterial(0xd0a030, 'matte'),
  gold: getMat(PH.accent, { metalness: 0.6, roughness: 0.3, emissive: 0x8a5a00, emissiveIntensity: 0.3 }),
  door: makeMaterial(0x3a2418, 'wood'), dark: makeMaterial(0x201830, 'matte'), iron: makeMaterial(PO.metal, 'metal'),
  // orc
  hide: makeMaterial(0xd8b070, 'cloth'), hideD: makeMaterial(0xa87a46, 'cloth'), hideR: makeMaterial(PO.primary, 'cloth'), bone: makeMaterial(PO.tusk, 'bone'), boneD: makeMaterial(PU.boneDark, 'bone'),
  boneY: makeMaterial(PO.accent, 'bone'), orcRoof: makeMaterial(PO.roof, 'cloth'),
  // undead
  obs: makeMaterial(0x5a5478, 'stone'), obsD: makeMaterial(0x453c70, 'stone'), obsL: makeMaterial(0x8a84b4, 'stone'), purple: makeMaterial(PU.cloth, 'cloth'), purpleRoof: makeMaterial(PU.primary, 'matte'), purpleD: makeMaterial(PU.roof, 'matte'), ivory: makeMaterial(PU.skin, 'bone'),
  dirt: makeMaterial(0xb07838, 'matte'), grass: makeMaterial(0x4fc23a, 'matte'),
};

export function banner(parent, tc, x, y, z, h = 1.6, w = 0.7, ry = 0) {
  const g = G.group(parent, x, y, z, ry);
  G.put(g, G.box(0.08, h + 0.2, 0.08, 'b'), C.woodD, 0, 0, 0);
  G.put(g, G.box(w + 0.1, 0.07, 0.07), C.gold, 0, h, 0);
  const T = teamMat(tc);
  G.put(g, G.box(w * 1.15, h * 0.8, 0.04, 't'), T, 0, h - 0.04, 0.05);
  G.put(g, G.box(w * 0.7, w * 0.7, 0.04), T, 0, h - 0.04 - h * 0.7, 0.05, [0, 0, Math.PI / 4]);
  return g;
}
export function crenel(parent, r, y, n, mat, w = 0.3, h = 0.3) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    G.put(parent, G.box(w, h, w * 0.7, 'b'), mat, Math.cos(a) * r, y, Math.sin(a) * r, [0, -a + Math.PI / 2, 0]);
  }
}
export function crenelBox(parent, w, d, y, mat, step = 0.5, h = 0.3) {
  const nx = Math.round(w / step / 2) * 2, nz = Math.round(d / step / 2) * 2;
  for (let i = 0; i <= nx; i += 2) for (const z of [d / 2, -d / 2]) G.put(parent, G.box(step * 0.8, h, 0.25, 'b'), mat, -w / 2 + i * w / nx, y, z);
  for (let i = 2; i < nz; i += 2) for (const x of [w / 2, -w / 2]) G.put(parent, G.box(0.25, h, step * 0.8, 'b'), mat, x, y, -d / 2 + i * d / nz);
}
export function roundTower(parent, x, z, r, h, wall, roof, roofH, tc, opts = {}) {
  const g = G.group(parent, x, 0, z);
  G.put(g, G.cyl(r * 1.1, r * 1.2, 0.5, 8, 'b'), C.stoneD, 0, 0);
  G.put(g, G.cyl(r, r * 1.06, h, 8, 'b'), wall, 0, 0.3);
  G.put(g, G.cyl(r * 1.12, r * 1.0, 0.25, 8, 'b'), C.stoneL, 0, h + 0.2);
  if (roof) {
    G.put(g, G.cone(r * 1.25, roofH, 8, 'b'), roof, 0, h + 0.4);
    G.put(g, G.cone(0.1, 0.35, 4, 'b'), C.gold, 0, h + 0.4 + roofH - 0.05);
  } else crenel(g, r * 0.92, h + 0.45, 8, wall, 0.3, 0.3);
  if (opts.slits !== false) for (const a of [0, 2.1, 4.2]) G.put(g, G.box(0.08, 0.35, 0.05), C.dark, Math.sin(a) * r * 1.0, h * 0.6, Math.cos(a) * r * 1.0, [0, a, 0]);
  return g;
}
export function skullProp(parent, x, y, z, ry = 0, s = 1, mat = C.bone, glow = null) {
  const g = G.group(parent, x, y, z, ry);
  G.put(g, G.sphere(0.12 * s, 6, 4), mat, 0, 0, 0);
  G.put(g, G.box(0.1 * s, 0.07 * s, 0.1 * s), mat, 0, -0.1 * s, 0.04 * s);
  for (const sx of [1, -1]) G.put(g, G.box(0.05 * s, 0.05 * s, 0.03 * s), glow ?? C.dark, sx * 0.05 * s, 0.01 * s, 0.11 * s);
  return g;
}
export function flame(parent, x, y, z, color, s = 1) {
  const g = G.group(parent, x, y, z);
  G.put(g, G.cone(0.14 * s, 0.5 * s, 5, 'b'), glowMat(color, 1.6), 0, 0, 0, null, null, false);
  G.put(g, G.cone(0.08 * s, 0.35 * s, 4, 'b'), glowMat(0xffffff, 2.2, { opacity: 0.9 }), 0, 0.02, 0, null, null, false);
  G.put(g, G.cone(0.1 * s, 0.4 * s, 4, 'b'), glowMat(color, 1.4), 0.1 * s, 0, 0.04 * s, [0, 0, -0.3], null, false);
  return g;
}
