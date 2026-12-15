import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat } from '../materials.js';
import * as G from '../geo.js';

export const C = {
  stone: getMat(0xb4b0a8), stoneD: getMat(0x8c8a88), stoneL: getMat(0xcfcbc2),
  white: getMat(0xe8e6e0), plaster: getMat(0xdccfae), beam: getMat(0x5a3d22), wood: getMat(0x8a6238), woodD: getMat(0x5a3d22),
  roofBlue: getMat(0x3a62b0), slate: getMat(0x6a4a42), thatch: getMat(0xcaa84e), thatchD: getMat(0xa88a38),
  gold: getMat(0xe8c040, { metalness: 0.6, roughness: 0.35, emissive: 0x6a4a00, emissiveIntensity: 0.25 }),
  door: getMat(0x2a1a10), dark: getMat(0x14121a), iron: getMat(0x5a5e68, { metalness: 0.4 }),
  hide: getMat(0xa88a60), hideD: getMat(0x7a5e3c), hideR: getMat(0x8a4a30), bone: getMat(0xe6e2cc), boneD: getMat(0xb0aa90),
  obs: getMat(0x2e2a3a), obsD: getMat(0x1e1a28), obsL: getMat(0x453e58), purple: getMat(0x3e2f52),
  dirt: getMat(0x6a5238), grass: getMat(0x5a8a3a),
};

export function banner(parent, tc, x, y, z, h = 1.6, w = 0.7, ry = 0) {
  const g = G.group(parent, x, y, z, ry);
  G.put(g, G.box(0.07, h + 0.2, 0.07, 'b'), C.woodD, 0, 0, 0);
  G.put(g, G.box(w + 0.1, 0.07, 0.07), C.gold, 0, h, 0);
  const T = teamMat(tc);
  G.put(g, G.box(w, h * 0.7, 0.04, 't'), T, 0, h - 0.04, 0.05);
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
