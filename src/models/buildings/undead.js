// Undead buildings: dark obsidian, bone, tattered purple cloth, ghost-green glow.
import * as THREE from 'three';
import * as D from './detail.js';
import { U } from './common.js';

const { rbox, lathe, beam, TEAM, TEAM_M } = D;
const BM = { team: TEAM, gold: U.bone, wood: U.bone, goldM: U.bone };
const DM = { frame: U.obsL, door: U.dark, iron: U.iron, dark: U.dark, glow: U.green, wood: U.wood };
const face = (K, d, ry, fn) => K.at({ x: Math.sin(ry) * d, z: Math.cos(ry) * d, ry }, fn);

/** Tattered banner: swallow-tail with jagged lower edge. */
function tattered(K, x, y, z, w, h, ry = 0, ph = 0) { K.at({ x, y, z, ry }, () => D.banner(K, BM, { w, h, amp: 0.06, notch: 0.35, phase: ph, freq: 2 })); }
function spire(K, x, z, r, h, rh, glow = true, mat = U.obs) {
  K.at({ x, z }, () => {
    D.towerBody(K, mat, r, h, { rTop: r * 0.8, seg: 8, bands: Math.max(2, Math.round(h / 1.2)), bump: 0.012 });
    K.add(D.coneRoof(r * 1.3, rh, 8, { rows: 6, lip: 0.05, curve: 0.3 }), U.roof, { y: h });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; K.add(lathe([[0, 0], [0.05, 0], [0, 0.4]], 5), U.bone, { x: Math.sin(a) * r * 1.2, y: h + 0.05, z: Math.cos(a) * r * 1.2, rx: Math.cos(a) * 0.5, rz: -Math.sin(a) * 0.5 }); }
    if (glow) for (const a of [0, Math.PI]) face(K, r * 0.85, a, () => K.at({ y: h * 0.6 }, () => D.slit(K, U.green, 0.6, 0.1)));
  });
}
/** Pointed bone arch: two ribs meeting at a point + skull keystone. */
function boneArch(K, w, h, tube = 0.08) {
  const pts = []; const hh = h - w * 0.45;
  for (const s of [-1, 1]) {
    D.post(K, U.bone, s * w / 2, 0, 0, hh, tube, { seg: 8, wobble: 0.02, bump: 0.01 });
    K.add(new THREE.TorusGeometry(w * 0.55, tube * 0.9, 6, 14, Math.PI * 0.42).rotateZ(s > 0 ? Math.PI * 0.5 - Math.PI * 0.42 + Math.PI * 0.0 : Math.PI * 0.5), U.bone, { x: s * w / 2 - s * w * 0.55 * 1.0 * 0 + 0, y: hh });
  }
}
const tomb = (K, x, z, ry, s, i) => {
  const sh = D.archShape(0.42 * s, 0.7 * s);
  K.add(D.extrude(sh, 0.12 * s, 0.014, 8), i % 2 ? U.obsL : U.obs, { x, y: 0.04, z, ry, rz: 0.04 * ((i % 3) - 1) });
  K.add(D.blob(0.2 * s, { detail: 1, amp: 0.2, squash: [1, 0.35, 1.5], base: 0.0, seed: i }), U.soil, { x: x - Math.sin(ry) * 0.35 * s, y: 0.0, z: z - Math.cos(ry) * 0.35 * s });
};

function hall(K) {
  K.add(rbox(4.6, 0.38, 4.6, { r: 0.07, sub: 0.7, bump: 0.02 }), U.obsD);
  K.add(rbox(4.1, 2.8, 4.1, { r: 0.05, sub: 0.7, bump: 0.02 }), U.obs, { y: 0.3 });
  K.add(rbox(4.3, 0.16, 4.3, { r: 0.04 }), U.obsL, { y: 3.0 });
  // bone spikes on the parapet
  for (let i = 0; i < 6; i++) for (const s of [1, -1]) { const t = -1.85 + i * 0.74; K.add(lathe([[0, 0], [0.1, 0], [0.06, 0.25], [0, 0.6]], 6), U.bone, { x: s * 2.05, y: 3.1, z: t }); K.add(lathe([[0, 0], [0.1, 0], [0.06, 0.25], [0, 0.6]], 6), U.bone, { x: t, y: 3.1, z: s * 2.05 }); }
  K.add(rbox(2.6, 2.2, 2.6, { r: 0.05, sub: 0.7, bump: 0.02 }), U.obsL, { y: 3.1 });
  K.add(rbox(2.8, 0.15, 2.8, { r: 0.04 }), U.obs, { y: 5.25 });
  D.towerBody(K, U.obs, 1.0, 1.4, { rTop: 0.75, seg: 8, bands: 1, y: 5.35 });
  K.add(D.coneRoof(1.12, 2.3, 8, { rows: 8, lip: 0.05, curve: 0.45 }), U.roof, { y: 6.75 });
  K.add(lathe([[0, 0], [0.07, 0], [0.03, 0.3], [0, 0.6]], 6), U.bone, { y: 9.0 });
  K.add(D.crystal(0.18, 0.5, 6), U.gem, { y: 9.35, wear: 0 });
  for (const [x, z, hh] of [[1.8, 1.8, 4.4], [-1.8, 1.8, 3.9], [1.8, -1.8, 3.9], [-1.8, -1.8, 4.4]]) spire(K, x, z, 0.45, hh, 1.7);
  // gate: pointed bone arch, glowing doorway, skull
  face(K, 2.05, 0, () => {
    K.add(D.extrude(D.archShape(1.2, 1.8), 0.1, 0, 10), U.dark, { z: 0.0 });
    K.add(D.extrude(D.archShape(0.9, 1.6), 0.05, 0, 10), U.green, { z: 0.03, wear: 0, y: 0.02 });
    K.add(D.archRing(1.2, 1.8, 0.16, 0.22, 0.02), U.bone, { z: 0.05 });
    D.skull(K, U.bone, U.green, 0, 2.2, 0.2, 0, 2.2, { socket: U.green });
    for (const s of [-1, 1]) { K.add(D.boneGeo(1.2, 0.08), U.bone, { x: s * 1.15, z: 0.3 }); D.flame(K, U.green, s * 1.15, 1.25, 0.3, 1.0); }
    D.stoneSteps(K, U.obsL, 1.7, 2, 0.1, 0.2, 0, 0, 0.12);
    tattered(K, -1.6, 2.95, 0.08, 0.9, 1.9, 0, 1); tattered(K, 1.6, 2.95, 0.08, 0.9, 1.9, 0, 3);
  });
  // glowing gothic windows on all sides
  for (const ry of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    face(K, 2.05, ry, () => { if (ry !== 0) for (const x of [-1.0, 1.0]) K.at({ x, y: 1.1 }, () => D.arcWindow(K, DM, { w: 0.28, h: 0.9 })); else for (const x of [-1.3, 1.3]) K.at({ x, y: 1.1 }, () => D.arcWindow(K, DM, { w: 0.28, h: 0.9 })); });
    face(K, 1.3, ry, () => { for (const x of ry === 0 ? [-0.8, 0.8] : [-0.5, 0.5]) K.at({ x, y: 3.7 }, () => D.arcWindow(K, DM, { w: 0.3, h: 1.0 })); K.at({ y: 5.7 }, () => D.slit(K, U.green, 0.5, 0.14)); });
  }
  face(K, 1.3, 0, () => tattered(K, 0, 5.15, 0.08, 0.9, 1.9, 0, 2));
  tattered(K, 2.1, 3.4, 0.5, 0.8, 1.4, Math.PI / 2, 0); tattered(K, -2.1, 3.4, 0.5, 0.8, 1.4, -Math.PI / 2, 2);
  return { height: 9.7 };
}

function barracks(K) {
  K.add(rbox(3.7, 0.3, 3.6, { r: 0.06, sub: 0.7, bump: 0.02 }), U.obsD, { z: -0.1 });
  K.add(rbox(3.3, 1.75, 2.8, { r: 0.05, sub: 0.7, bump: 0.02 }), U.obs, { y: 0.25, z: -0.35 });
  K.at({ y: 2.0, z: -0.35 }, () => D.gableRoof(K, { L: 3.5, W: 3.2, H: 1.3, over: 0.25, mat: U.roof, wallMat: U.obs, capMat: U.bone, trimMat: U.bone, rows: 9, lip: 0.06 }));
  for (let i = 0; i < 4; i++) for (const sx of [1, -1]) K.add(D.boneGeo(0.8, 0.035), U.bone, { x: sx * 0.75, y: 3.0, z: -1.3 + i * 0.85, rz: sx * 1.0 });
  // sunken doorway
  face(K, 1.05, 0, () => {
    K.add(D.extrude(D.archShape(1.1, 1.5), 0.3, 0, 10), U.dark, { z: -0.05 });
    K.add(D.archRing(1.1, 1.5, 0.15, 0.2, 0.02), U.bone, { z: 0.08 });
    D.skull(K, U.bone, U.green, 0, 1.95, 0.15, 0, 1.7, { socket: U.green });
    D.stoneSteps(K, U.obsL, 1.5, 3, 0.1, 0.2, 0, 0, 0.1);
    for (const s of [-1, 1]) { K.add(D.boneGeo(1.2, 0.06), U.bone, { x: s * 1.0, z: 0.35 }); D.flame(K, U.green, s * 1.0, 1.2, 0.35, 0.8); }
  });
  for (const [x, z, y] of [[-1.5, 1.7, 0.1], [-1.2, 1.75, 0.1], [-1.35, 1.55, 0.3], [1.4, 1.7, 0.1], [1.2, 1.55, 0.1]]) D.skull(K, U.bone, U.green, x, y + 0.12, z, x * 2, 1.1, { socket: U.green });
  for (const sx of [-1, 1]) face(K, 1.0, sx * Math.PI / 2 + 0.0, () => { /* side glow slits */ });
  for (const sx of [-1, 1]) K.at({ x: sx * 1.66, y: 0.9, z: -0.35, ry: sx * Math.PI / 2 }, () => { for (const z of [-0.7, 0.7]) K.at({ x: z }, () => D.arcWindow(K, DM, { w: 0.24, h: 0.6 })); });
  tattered(K, 1.5, 2.2, 1.12, 0.7, 1.3, 0, 1); tattered(K, -1.5, 2.2, 1.12, 0.7, 1.3, 0, 3); tattered(K, 0, 3.15, -1.9, 1.1, 1.0, 0, 2);
  return { height: 4.0 };
}

function farm(K) {
  K.add(rbox(2.9, 0.12, 2.9, { r: 0.05, sub: 0.8, bump: 0.03 }), U.ground);
  // mausoleum
  K.add(rbox(1.3, 1.1, 1.05, { r: 0.04, sub: 0.5, bump: 0.015 }), U.obsL, { x: -0.5, y: 0.1, z: -0.85 });
  K.at({ x: -0.5, y: 1.2, z: -0.85 }, () => D.gableRoof(K, { L: 1.5, W: 1.3, H: 0.7, over: 0.15, mat: U.roof, wallMat: U.obsL, capMat: U.bone, trimMat: U.bone, rows: 6, lip: 0.05 }));
  K.at({ x: -0.5, z: -0.33 }, () => {
    K.add(D.extrude(D.archShape(0.5, 0.8), 0.1, 0, 8), U.dark, { z: 0.0, y: 0.1 });
    K.add(D.archRing(0.5, 0.8, 0.08, 0.15, 0.015), U.bone, { y: 0.1, z: 0.03 });
    for (const s of [-1, 1]) K.add(D.boneGeo(1.1, 0.05), U.bone, { x: s * 0.5, y: 0.1, z: 0.12 });
  });
  D.skull(K, U.bone, U.green, -0.5, 1.2, -0.28, 0, 1.0, { socket: U.green });
  K.add(lathe([[0, 0], [0.06, 0], [0, 0.6]], 5), U.bone, { x: -0.5, y: 1.88, z: -0.85 });
  const gs = [[0.75, -0.6, 0.2], [1.1, 0.15, -0.15], [0.5, 0.65, 0.1], [-0.85, 0.5, -0.2], [-0.2, 0.95, 0.15], [-1.2, -0.1, 0.1], [0.15, 0.2, -0.1], [1.05, 1.0, 0.0]];
  gs.forEach(([x, z, r], i) => tomb(K, x, z, r, 0.9 + (i % 3) * 0.12, i));
  K.add(D.boneGeo(0.7, 0.035), U.bone, { x: 0.2, y: 0.05, z: -0.3 }); K.add(D.boneGeo(0.35, 0.035), U.bone, { x: 0.2, y: 0.5, z: -0.3, rz: Math.PI / 2 });
  D.flame(K, U.green, 1.2, 0.05, -1.1, 0.6);
  K.add(lathe([[0.0, 0], [0.12, 0], [0.1, 0.3], [0.0, 0.34]], 8), U.obsD, { x: 1.2, z: -1.1 });
  K.add(D.boneGeo(1.8, 0.035), U.bone, { x: 1.2, z: 0.5 });
  tattered(K, 1.2, 1.75, 0.5, 0.6, 1.0, 0.0, 1);
  return { height: 3.0 };
}

function altar(K) {
  K.add(lathe([[0, 0], [1.97, 0], [2.0, 0.1], [1.95, 0.3], [0, 0.3]], 24, { bump: 0.015, uvs: 0.5 }), U.obsD);
  K.add(lathe([[0, 0.3], [1.82, 0.3], [1.85, 0.4], [1.8, 0.65], [0, 0.65]], 24, { bump: 0.015, uvs: 0.5 }), U.obs);
  K.add(lathe([[0, 0.65], [1.38, 0.65], [1.4, 0.75], [1.3, 1.0], [0, 1.0]], 24, { uvs: 0.5 }), U.obsL);
  K.add(lathe([[0, 1.0], [1.1, 1.0], [1.1, 1.03], [0, 1.04]], 24, { uvs: 0.5 }), U.runeG, { wear: 0 });
  K.add(rbox(1.5, 0.8, 0.85, { r: 0.05, sub: 0.6, bump: 0.01 }), U.obs, { y: 1.0 });
  K.add(rbox(1.7, 0.16, 1.05, { r: 0.05 }), U.obsL, { y: 1.78 });
  K.add(rbox(1.0, 0.03, 0.4, { lvl: 0 }), U.runeG, { y: 1.95, wear: 0 });
  for (let i = 0; i < 3; i++) K.add(D.crystal(0.08, 0.3, 5), U.purpleG, { x: -0.3 + i * 0.3, y: 1.94, rz: (i - 1) * 0.3, wear: 0 });
  D.flame(K, U.purpleG, 0, 1.95, 0, 2.2);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, r = 1.55, x = Math.sin(a) * r, z = Math.cos(a) * r;
    K.add(D.boneGeo(2.7, 0.12), U.bone, { x, y: 0.65, z, rx: Math.cos(a) * 0.08, rz: -Math.sin(a) * 0.08 });
    K.add(lathe([[0.18, 0], [0.2, 0.08], [0.12, 0.16], [0.0, 0.16]], 8), U.obsD, { x, y: 3.3, z });
    K.add(lathe([[0, 0], [0.1, 0], [0, 0.5]], 6), U.bone, { x: x - Math.sin(a) * 0.15, y: 3.3, z: z - Math.cos(a) * 0.15, rx: Math.cos(a) * 0.4, rz: -Math.sin(a) * 0.4 });
    D.flame(K, U.purpleG, x, 3.44, z, 0.9);
    D.skull(K, U.bone, U.purpleG, x + Math.sin(a) * 0.18, 2.0, z + Math.cos(a) * 0.18, a, 1.0, { socket: U.purpleG });
  }
  K.add(rbox(1.2, 0.08, 0.8, { r: 0.02, uvs: 0.9 }), TEAM_M, { y: 0.98, z: 1.35 });
  for (const sx of [1, -1]) K.at({ x: sx * 1.0, y: 2.3, z: -0.8 }, () => D.banner(K, BM, { w: 0.5, h: 1.4, notch: 0.3 }));
  tattered(K, 0, 3.6, -1.7, 1.1, 1.7, 0, 2);
  K.add(D.boneGeo(3.7, 0.06), U.bone, { x: 0, y: 0.3, z: -1.7 });
  return { height: 4.4 };
}

function tower(K) {
  K.add(lathe([[0, 0], [1.0, 0], [1.02, 0.1], [0.95, 0.4], [0, 0.4]], 6, { bump: 0.02, uvs: 0.5 }), U.obsD);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const s = 1.05 - i * 0.085, h = 0.57;
    K.add(rbox(s, h + 0.05, s, { r: 0.05, sub: 0.6, bump: 0.01 }), i % 2 ? U.obs : U.obsL, { y: 0.35 + i * h, ry: i * 0.28 });
  }
  K.add(D.coneRoof(0.42, 1.6, 4, { rows: 5, lip: 0.04, curve: 0.4 }), U.roof, { y: 0.35 + n * 0.57 - 0.05, ry: 0.2 });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; K.add(lathe([[0, 0], [0.12, 0], [0.06, 0.4], [0, 0.9]], 6), U.bone, { x: Math.sin(a) * 0.78, y: 0.2, z: Math.cos(a) * 0.78, rx: Math.cos(a) * 0.35, rz: -Math.sin(a) * 0.35 }); }
  for (const [y, a] of [[1.2, 0], [2.2, 1.6], [3.1, 3.1]]) face(K, 0.5, a, () => K.at({ y }, () => D.slit(K, U.green, 0.35, 0.09)));
  const orbY = 0.35 + n * 0.57 + 1.3;
  K.add(D.crystal(0.26, 0.5, 10).rotateX(0), U.gem, { y: orbY - 0.25, wear: 0 });
  K.add(new THREE.TorusGeometry(0.5, 0.025, 6, 24).rotateX(Math.PI / 2 - 0.3), U.bone, { y: orbY });
  K.add(new THREE.TorusGeometry(0.42, 0.02, 6, 24).rotateX(Math.PI / 2 + 0.4), U.bone, { y: orbY });
  K.add(rbox(1.0, 0.12, 1.0, { r: 0.03 }), TEAM_M, { y: 0.4, ry: 0.4 });
  tattered(K, 0.5, 2.9, 0.55, 0.5, 1.1, 0.5, 1);
  return { height: orbY + 0.7 };
}

export function buildUndead(id, K) {
  switch (id) {
    case 'undead_hall': return hall(K);
    case 'undead_barracks': return barracks(K);
    case 'undead_farm': return farm(K);
    case 'undead_altar': return altar(K);
    case 'undead_tower': return tower(K);
  }
  throw new Error(`unknown building ${id}`);
}
