// Ground pickup models for ITEM_VISUALS (~0.4-0.6 m, base on y = 0, emissive glint in the item colour). Smooth Phase 6 geometry.
import * as THREE from 'three';
import { ITEM_VISUALS, ITEM_VISUALS_P8, ITEM_RARITY, RARITY } from '../contracts.js';
import * as D from './buildings/detail.js';
import { getMat, glowMat } from './materials.js';
import * as G from './geo.js';

const { lathe, rbox } = D;
const GOLD = D.M(0xffc83a, 'metal', { roughness: 0.3, metalness: 0.2, emissive: { color: 0x7a5200, intensity: 0.6 } });
const STEEL = D.M(0xd8dce8, 'metal', { roughness: 0.3, metalness: 0.3, emissive: { color: 0x606878, intensity: 0.5 } });
const WHITE = D.S(0xf8f4ea, 'cloth', { repeat: 0.3 });
const glowOf = (c, i = 1.4) => D.M(c, 'glow', { emissive: i });
const glassOf = (c) => D.M(c, 'gem', { emissive: { color: c, intensity: 0.7 } });
const torus = (R, r, a = 12, b = 32) => new THREE.TorusGeometry(R, r, a, b);

function bottle(K, col) {
  const liquid = glowOf(col, 0.9);
  K.add(lathe([[0, 0.0], [0.09, 0.005], [0.16, 0.04], [0.2, 0.12], [0.18, 0.22], [0.11, 0.29], [0.065, 0.36], [0.065, 0.46]], 24, { uvs: 2 }), glowOf(col, 1.0), { wear: 0 });
  K.add(lathe([[0.07, 0.44], [0.085, 0.45], [0.085, 0.49], [0.07, 0.5]], 20), GOLD, { wear: 0 });
  K.add(lathe([[0, 0.46], [0.058, 0.46], [0.07, 0.52], [0.055, 0.58], [0, 0.58]], 16, { uvs: 2 }), D.S(0x9a6a3a, 'wood', { repeat: 0.3 }), { wear: 0 });
  K.add(torus(0.18, 0.014, 8, 28).rotateX(Math.PI / 2), GOLD, { y: 0.14, wear: 0 });
  K.add(D.blob(0.03, { detail: 2, amp: 0.1, squash: [0.6, 1.6, 0.6] }), WHITE, { x: -0.1, y: 0.2, z: 0.13, rz: 0.4, wear: 0 });
}
function ring(K, col) {
  K.add(torus(0.17, 0.05, 14, 36), GOLD, { y: 0.2, rx: 0.2, wear: 0 });
  K.add(lathe([[0.0, 0], [0.08, 0], [0.1, 0.04], [0.06, 0.07], [0, 0.07]], 12), GOLD, { y: 0.34, rx: 0.2, wear: 0 });
  K.add(D.crystal(0.06, 0.14, 8), glowOf(0xff2a3a, 1.5), { y: 0.38, rx: 0.2, wear: 0 });
  for (const s of [-1, 1]) K.add(D.blob(0.04, { detail: 2, amp: 0.1 }), GOLD, { x: s * 0.07, y: 0.33, wear: 0 });
}
function boot(K, x, ang, col) {
  const lea = D.S(col, 'leather', { repeat: 0.08 });
  K.at({ x, ry: ang }, () => {
    K.add(D.blob(0.14, { detail: 3, amp: 0.05, squash: [0.8, 0.55, 1.6], seed: 2 }), lea, { y: 0.09, z: 0.06, wear: 0 });
    K.add(lathe([[0.0, 0], [0.1, 0], [0.12, 0.05], [0.115, 0.3], [0.13, 0.34], [0.13, 0.4], [0, 0.4]], 16, { uvs: 2 }), lea, { y: 0.1, z: -0.07, wear: 0 });
    K.add(lathe([[0.125, 0.33], [0.15, 0.34], [0.15, 0.42], [0.13, 0.43]], 16), GOLD, { y: 0.0, z: -0.07, wear: 0 });
    K.add(D.blob(0.1, { detail: 2, amp: 0.03, squash: [0.95, 0.35, 1.5] }), D.S(0x1c6a50, 'leather', { repeat: 0.08 }), { y: 0.025, z: 0.07, wear: 0 });
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
      const len = 0.2 - i * 0.04;
      K.add(D.clothGrid(4, 3, (u, v) => [s * (0.0 + u * 0.1 * (1 + i * 0.2)), 0.0 + u * 0.08 + v * 0.045, -len * (u * 0.9 + 0.1) + 0]), WHITE, { x: s * 0.13, y: 0.2 + i * 0.04, z: -0.07, rz: 0, uvj: false, wear: 0 });
    }
  });
}
function boots(K, col) { boot(K, 0.14, 0.15, col); boot(K, -0.14, -0.15, col); }
function amulet(K, col) {
  K.add(torus(0.2, 0.012, 6, 40).rotateX(Math.PI / 2), GOLD, { y: 0.02, s: [1, 1, 1.25], wear: 0 });
  for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; K.add(D.blob(0.02, { detail: 1, amp: 0.05, squash: [1.4, 0.7, 0.7] }), GOLD, { x: Math.sin(a) * 0.2, y: 0.02, z: Math.cos(a) * 0.25, ry: a, wear: 0 }); }
  K.add(lathe([[0, 0], [0.1, 0], [0.12, 0.04], [0.1, 0.07], [0, 0.07]], 16).rotateX(Math.PI / 2), GOLD, { y: 0.14, z: 0.26, wear: 0 });
  K.add(D.blob(0.09, { detail: 2, amp: 0.05, squash: [1, 1.25, 0.7] }), glowOf(col, 1.5), { y: 0.14, z: 0.3, wear: 0 });
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.add(lathe([[0, 0], [0.025, 0], [0, 0.07]], 6), GOLD, { x: Math.sin(a) * 0.12, y: 0.14 + Math.cos(a) * 0.12, z: 0.28, rx: Math.PI / 2, rz: -a, wear: 0 }); }
}
function tome(K, col) {
  const cover = D.S(0x8a2a2a, 'leather', { repeat: 0.08 });
  K.add(rbox(0.38, 0.17, 0.48, { r: 0.04, lvl: 2, uvs: 2 }), cover, { wear: 0 });
  K.add(rbox(0.33, 0.12, 0.43, { r: 0.01, lvl: 1, uvs: 2 }), D.S(0xfff6d0, 'cloth', { repeat: 0.3 }), { x: 0.025, y: 0.025, wear: 0 });
  K.add(rbox(0.05, 0.185, 0.49, { r: 0.02, lvl: 2, uvs: 2 }), D.S(0x5a1a1a, 'leather', { repeat: 0.08 }), { x: -0.17, y: -0.005, wear: 0 });
  for (const z of [-0.2, 0.2]) for (const x of [-0.17, 0.17]) K.add(rbox(0.07, 0.19, 0.07, { r: 0.02, lvl: 2, uvs: 3 }), GOLD, { x, y: -0.01, z: z * 1.1, wear: 0 });
  K.add(D.crystal(0.07, 0.13, 8), glowOf(col, 1.6), { y: 0.17, rx: 0, wear: 0 });
  K.add(torus(0.13, 0.012, 6, 28).rotateX(Math.PI / 2), glowOf(col, 1.3), { y: 0.175, wear: 0 });
}
function blade(K, col) {
  const sh = new THREE.Shape(); sh.moveTo(-0.045, 0); sh.lineTo(0.045, 0); sh.lineTo(0.05, 0.36); sh.lineTo(0, 0.48); sh.lineTo(-0.05, 0.36); sh.lineTo(-0.045, 0);
  K.at({ ry: 0.5, rz: 1.15 }, () => {
    K.add(D.extrude(sh, 0.02, 0.008, 4, 3), STEEL, { y: 0.04, wear: 0 });
    K.add(D.extrude((() => { const s = new THREE.Shape(); s.moveTo(-0.012, 0); s.lineTo(0.012, 0); s.lineTo(0.012, 0.42); s.lineTo(0, 0.45); s.lineTo(-0.012, 0.42); return s; })(), 0.034, 0.004, 4, 3), glowOf(col, 1.5), { y: 0.05, wear: 0 });
    K.add(rbox(0.3, 0.05, 0.06, { r: 0.02, lvl: 2, uvs: 3 }), GOLD, { y: 0.02, wear: 0 });
    K.add(lathe([[0, 0], [0.03, 0], [0.03, 0.15], [0, 0.15]], 12, { uvs: 3 }), D.S(0x3a2418, 'leather', { repeat: 0.08 }), { y: -0.14, wear: 0 });
    K.add(D.blob(0.05, { detail: 2, amp: 0.03 }), GOLD, { y: -0.16, wear: 0 });
  });
}
function scroll(K, col) {
  K.at({ y: 0.12 }, () => {
    K.add(lathe([[0, -0.22], [0.1, -0.22], [0.115, -0.2], [0.115, 0.2], [0.1, 0.22], [0, 0.22]], 20, { uvs: 2 }).rotateZ(Math.PI / 2), D.S(col, 'cloth', { repeat: 0.3 }), { wear: 0 });
    K.add(lathe([[0, -0.27], [0.045, -0.27], [0.045, 0.27], [0, 0.27]], 10, { uvs: 2 }).rotateZ(Math.PI / 2), D.S(0x9a6a3a, 'wood', { repeat: 0.3 }), { wear: 0 });
    for (const s of [-1, 1]) K.add(D.blob(0.055, { detail: 2, amp: 0.05 }), D.S(0xb08850, 'wood', { repeat: 0.3 }), { x: s * 0.27, wear: 0 });
    K.add(lathe([[0.118, -0.04], [0.125, -0.035], [0.125, 0.035], [0.118, 0.04]], 20, { uvs: 2 }).rotateZ(Math.PI / 2), D.S(0xff2a3a, 'cloth', { repeat: 0.3 }), { wear: 0 });
    K.add(lathe([[0, 0], [0.06, 0], [0.055, 0.03], [0, 0.035]], 14), glowOf(0xd02030, 0.9), { y: 0.1, wear: 0 });
    K.add(D.clothGrid(2, 4, (u, v) => [-0.045 + u * 0.09, 0.0 - v * 0.14, 0.125 + v * 0.02]), D.S(0xff2a3a, 'cloth', { repeat: 0.3 }), { y: 0.0, uvj: false, wear: 0 });
  });
}

const BUILDERS = { potion_heal: bottle, potion_mana: bottle, ring_might: ring, boots_haste: boots, amulet_ward: amulet, tome_wisdom: tome, blade_ember: blade, scroll_return: scroll };

// ---- Phase 8 items -------------------------------------------------------------------------------------
const IRON = D.M(0x6a6e7c, 'metal', { roughness: 0.4, metalness: 0.5 });
function shieldOak(K, col) {
  K.at({ rx: -1.15, y: 0.2 }, () => {
    K.add(lathe([[0, 0.05], [0.24, 0.0], [0.26, 0.04], [0.2, 0.08], [0, 0.1]], 28, { uvs: 2 }).scale(1, 1, 1), D.S(0xd8a468, 'wood', { repeat: 0.3 }), { wear: 0 });
    K.add(lathe([[0.235, 0.0], [0.28, 0.0], [0.285, 0.09], [0.23, 0.095]], 32, { uvs: 2 }), STEEL, { wear: 0 });
    K.add(lathe([[0, 0.09], [0.07, 0.09], [0.07, 0.14], [0.03, 0.17], [0, 0.17]], 14, { uvs: 2 }), IRON, { wear: 0 });
    const leaf = new THREE.Shape(); leaf.moveTo(0, -0.14); leaf.quadraticCurveTo(0.1, -0.04, 0, 0.14); leaf.quadraticCurveTo(-0.1, -0.04, 0, -0.14);
    K.add(D.extrude(leaf, 0.012, 0.004, 4, 3).rotateX(-Math.PI / 2), glowOf(col, 1.1), { y: 0.1, z: 0.0, wear: 0, s: [0.9, 1, 0.9] });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; K.add(D.blob(0.016, { detail: 1, amp: 0.02 }), GOLD, { x: Math.sin(a) * 0.2, y: 0.095, z: Math.cos(a) * 0.2, wear: 0 }); }
  });
}
function gauntlet(K, x, ry, col) {
  const lea = D.S(col, 'leather', { repeat: 0.08 });
  K.at({ x, ry }, () => {
    K.add(rbox(0.2, 0.12, 0.22, { r: 0.04, lvl: 2, uvs: 2 }), lea, { y: 0.0, z: 0.1, wear: 0 });
    for (let i = 0; i < 4; i++) K.add(lathe([[0, 0], [0.027, 0], [0.027, 0.17], [0, 0.17]], 8, { uvs: 2 }).rotateX(Math.PI / 2), lea, { x: -0.075 + i * 0.05, y: 0.04, z: 0.2, wear: 0 });
    K.add(lathe([[0, 0], [0.03, 0], [0.03, 0.12], [0, 0.12]], 8, { uvs: 2 }).rotateZ(-1.0).rotateY(0.3), lea, { x: 0.1, y: 0.0, z: 0.14, wear: 0 });
    K.add(lathe([[0.1, 0], [0.12, 0.2], [0.14, 0.34], [0.0, 0.34]], 16, { uvs: 2 }).rotateX(-Math.PI / 2), lea, { y: 0.03, z: 0.0, wear: 0 });
    for (let i = 0; i < 4; i++) K.add(D.blob(0.02, { detail: 1, amp: 0.03 }), glowOf(col, 1.2), { x: -0.075 + i * 0.05, y: 0.065, z: 0.22, wear: 0 });
    K.add(torus(0.12, 0.014, 6, 16).rotateY(Math.PI / 2).rotateX(0), IRON, { y: 0.03, z: -0.12, wear: 0 });
  });
}
function gauntlets(K, col) { gauntlet(K, 0.15, 0.1, col); gauntlet(K, -0.15, -0.1, col); }
function cloak(K, col) {
  const cl = D.S(col, 'cloth', { repeat: 0.3, side: THREE.DoubleSide });
  K.add(D.clothGrid(12, 8, (u, v) => { const x = (u - 0.5) * 0.5; return [x, 0.025 + 0.06 * Math.sin(u * 9 + v * 3) * v + 0.09 * Math.pow(Math.sin(u * Math.PI), 0.7) * (1 - Math.abs(v - 0.5)), (v - 0.5) * 0.4]; }, 2), cl, { wear: 0, uvj: false });
  K.add(rbox(0.52, 0.06, 0.42, { r: 0.02, lvl: 2, uvs: 2 }), cl, { y: 0.0, wear: 0 });
  K.add(torus(0.07, 0.014, 6, 18).rotateX(Math.PI / 2), GOLD, { y: 0.13, z: -0.16, wear: 0 });
  K.add(D.blob(0.04, { detail: 2, amp: 0.03 }), glowOf(col, 1.6), { y: 0.14, z: -0.16, wear: 0 });
  for (let i = 0; i < 6; i++) K.add(D.crystal(0.018, 0.03, 4), glowOf(0xe8e8ff, 1.6), { x: -0.18 + (i % 3) * 0.16, y: 0.14, z: -0.08 + Math.floor(i / 3) * 0.17, ry: i, wear: 0 });
}
function staff(K, col) {
  K.at({ rz: Math.PI / 2, y: 0.12 }, () => {
    K.add(lathe([[0, -0.3], [0.028, -0.3], [0.03, 0.2], [0.04, 0.34], [0.0, 0.34]], 12, { uvs: 2, wobble: 0.02 }), D.S(0x8a5a30, 'wood', { repeat: 0.3 }), { wear: 0 });
    K.add(torus(0.046, 0.008, 6, 14).rotateX(Math.PI / 2), GOLD, { y: 0.36, wear: 0 });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; K.add(lathe([[0.01, 0], [0.012, 0.12], [0, 0.2]], 6, { uvs: 2 }), GOLD, { x: Math.sin(a) * 0.05, y: 0.34, z: Math.cos(a) * 0.05, rx: Math.cos(a) * 0.4, rz: -Math.sin(a) * 0.4, wear: 0 }); }
    K.add(D.crystal(0.06, 0.14, 8), glowOf(col, 1.9), { y: 0.44, wear: 0 });
    K.add(D.blob(0.03, { detail: 2, amp: 0.03 }), GOLD, { y: -0.3, wear: 0 });
  });
}
function lantern(K, col) {
  K.add(lathe([[0, 0], [0.12, 0], [0.13, 0.03], [0.1, 0.06], [0, 0.06]], 20, { uvs: 2 }), GOLD, { wear: 0 });
  K.add(lathe([[0.1, 0.06], [0.14, 0.18], [0.13, 0.3], [0.1, 0.34]], 20, { uvs: 2 }), glassOf(col), { wear: 0 });
  K.add(D.blob(0.065, { detail: 2, amp: 0.05, squash: [1, 1.3, 1] }), glowOf(col, 2.2), { y: 0.2, wear: 0 });
  K.add(lathe([[0.14, 0.34], [0.15, 0.36], [0.1, 0.4], [0.02, 0.46], [0, 0.47]], 20, { uvs: 2 }), GOLD, { wear: 0 });
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.add(lathe([[0.012, 0], [0.012, 0.3]], 6, { uvs: 2 }), GOLD, { x: Math.sin(a) * 0.125, y: 0.06, z: Math.cos(a) * 0.125, wear: 0 }); }
  K.add(torus(0.07, 0.01, 6, 20).rotateY(0), GOLD, { y: 0.52, wear: 0 });
}
function charm(K, col) {
  const root = glowOf(col, 0.55);
  const cord = D.S(0x3a2418, 'leather', { repeat: 0.08 });
  K.add(torus(0.2, 0.012, 6, 36).rotateX(Math.PI / 2), cord, { y: 0.015, z: -0.02, s: [1, 1, 1.15], wear: 0 });
  K.add(lathe([[0, 0], [0.05, 0], [0.045, 0.1], [0, 0.1]], 8, { uvs: 2 }), GOLD, { y: 0.02, z: 0.21, wear: 0 });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1;
    K.add(D.blob(0.08, { detail: 2, amp: 0.2, squash: [0.45, 1.6, 0.45], seed: i + 1 }), root, { x: Math.sin(a) * 0.05, y: 0.16, z: 0.28 + Math.cos(a) * 0.05, rz: Math.sin(a) * 0.8, rx: Math.cos(a) * 0.5, wear: 0 });
  }
  K.add(D.blob(0.07, { detail: 2, amp: 0.06 }), glowOf(col, 1.8), { y: 0.14, z: 0.28, wear: 0 });
  K.add(torus(0.07, 0.016, 6, 18).rotateX(0.5), cord, { y: 0.12, z: 0.28, wear: 0 });
  K.add(D.crystal(0.03, 0.06, 6), glowOf(col, 1.8), { y: 0.0, z: 0.1, wear: 0 });
}
function orb(K, col) {
  K.add(lathe([[0, 0], [0.12, 0], [0.14, 0.03], [0.1, 0.07], [0.07, 0.1], [0, 0.1]], 20, { uvs: 2 }), GOLD, { wear: 0 });
  for (let i = 0; i < 3; i++) { const a = i * 2.094; K.add(lathe([[0.02, 0], [0.015, 0.14], [0, 0.2]], 6, { uvs: 2 }), GOLD, { x: Math.sin(a) * 0.1, y: 0.07, z: Math.cos(a) * 0.1, rz: -Math.sin(a) * 0.5, rx: Math.cos(a) * 0.5, wear: 0 }); }
  K.add(D.blob(0.2, { detail: 3, amp: 0.01 }), D.M(col, 'gem', { emissive: { color: col, intensity: 0.5 } }), { y: 0.28, wear: 0 });
  K.add(D.blob(0.085, { detail: 2, amp: 0.05 }), glowOf(0xffffff, 2.5), { y: 0.28, wear: 0 });
  // lightning bolts inside the glass
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.4, sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.03, 0.05); sh.lineTo(-0.01, 0.09); sh.lineTo(0.035, 0.15); sh.lineTo(0.0, 0.14); sh.lineTo(-0.045, 0.08); sh.lineTo(0, 0.05);
    K.add(D.extrude(sh, 0.006, 0.002, 2, 3), glowOf(0xffffff, 3), { x: Math.sin(a) * 0.1, y: 0.24, z: Math.cos(a) * 0.1, ry: a, rz: 0.3 * Math.sin(i), wear: 0 });
  }
}
function crown(K, col) {
  K.add(lathe([[0.16, 0], [0.19, 0.0], [0.2, 0.1], [0.185, 0.14], [0.155, 0.14], [0.16, 0.1]], 32, { uvs: 2 }), GOLD, { wear: 0 });
  K.add(torus(0.19, 0.013, 6, 32).rotateX(Math.PI / 2), GOLD, { y: 0.03, wear: 0 });
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, big = i % 3 === 0, hh = big ? 0.2 : 0.12;
    K.add(lathe([[0.04, 0], [0.025, hh * 0.6], [0, hh]], 8, { uvs: 2 }), GOLD, { x: Math.sin(a) * 0.19, y: 0.12, z: Math.cos(a) * 0.19, rx: Math.cos(a) * 0.12, rz: -Math.sin(a) * 0.12, wear: 0 });
    K.add(D.blob(0.025, { detail: 2, amp: 0.02 }), glowOf(col, 2.0), { x: Math.sin(a) * 0.195, y: 0.12 + hh + 0.02, z: Math.cos(a) * 0.195, wear: 0 });
    K.add(D.blob(0.03, { detail: 2, amp: 0.02 }), glowOf(big ? 0xff4a30 : col, 1.8), { x: Math.sin(a) * 0.205, y: 0.07, z: Math.cos(a) * 0.205, wear: 0 });
  }
  K.add(D.crystal(0.04, 0.08, 6), glowOf(col, 2.2), { y: 0.0, wear: 0 });
  K.add(lathe([[0.14, 0.01], [0.15, 0.04], [0.12, 0.07], [0.0, 0.08]], 24, { uvs: 2 }), D.S(0xb0202a, 'cloth', { repeat: 0.3 }), { wear: 0 });
}

const P8 = { shield_oak: shieldOak, gauntlets_ogre: gauntlets, cloak_dusk: cloak, staff_sapphire: staff, lantern_moon: lantern, charm_bloodroot: charm, orb_storm: orb, crown_dawn: crown };
Object.assign(BUILDERS, P8);

export function buildItem(itemId) {
  const v = ITEM_VISUALS[itemId] ?? ITEM_VISUALS_P8[itemId];
  const fn = BUILDERS[itemId];
  if (!v || !fn) throw new Error(`buildItemModel: unknown item "${itemId}"`);
  const root = new THREE.Group();
  root.name = itemId;
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const K = new D.Kit({ dirt: 0 });
  fn(K, v.color);
  D.instantiate(K.compile(), 0xffffff, body);
  body.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  const box = new THREE.Box3().setFromObject(body);
  if (box.min.y !== 0 && Number.isFinite(box.min.y)) body.position.y -= box.min.y;
  // pickup glow: flat ring + disc on the ground, and a small star glint floating above
  const legend = ITEM_RARITY[itemId] === 'legendary' ? 1.6 : 1;
  const ringM = new THREE.Mesh(G.ring(0.48, 0.6, 28), getMat(v.color, { emissive: v.color, emissiveIntensity: 1.3 * legend, opacity: 0.55, roughness: 1 }));
  const disc = new THREE.Mesh(G.disc(0.48, 28), getMat(v.color, { emissive: v.color, emissiveIntensity: 0.8, opacity: 0.18, roughness: 1 }));
  for (const m of [ringM, disc]) { m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.castShadow = false; root.add(m); }
  const KS = 1.6; body.scale.setScalar(KS); body.position.y *= KS;
  const top = (box.max.y - box.min.y) * KS;
  const glint = new THREE.Group(); glint.position.y = top + 0.3; glint.name = 'glint'; root.add(glint);
  const gm = glowMat(v.color, 2.2 * legend, { opacity: 0.95 });
  for (const rz of [0, Math.PI / 2]) G.put(glint, G.box(0.3, 0.04, 0.04), gm, 0, 0, 0, [0, 0, rz], null, false);
  G.put(glint, G.ico(0.05, 1), glowMat(0xffffff, 2.5), 0, 0, 0, null, null, false);
  root.userData = { itemId, height: top + 0.3, footprint: [1, 1] };
  return root;
}

/** Small cloth pouch with a rarity-coloured tie and glint; optional ground marker (stacks of gold). */
export function buildLootBag(rarity = 'common') {
  const rc = (RARITY[rarity] ?? RARITY.common).color;
  const K = new D.Kit({ dirt: 0 });
  const cloth = D.S(0xd0aa70, 'cloth', { repeat: 0.3 });
  K.add(lathe([[0, 0], [0.12, 0.0], [0.2, 0.05], [0.24, 0.15], [0.2, 0.26], [0.1, 0.33], [0.07, 0.37], [0.1, 0.4], [0, 0.4]], 24, { uvs: 2, wobble: 0.03 }), cloth, { wear: 0 });
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; K.add(D.blob(0.05, { detail: 1, amp: 0.1, squash: [0.6, 1.8, 0.6], seed: i }), cloth, { x: Math.sin(a) * 0.09, y: 0.44, z: Math.cos(a) * 0.09, rx: Math.cos(a) * 0.5, rz: -Math.sin(a) * 0.5, wear: 0 }); }
  K.add(torus(0.085, 0.022, 8, 20).rotateX(Math.PI / 2), D.M(rc, 'glow', { emissive: 0.9 }), { y: 0.36, wear: 0 });
  for (const s of [-1, 1]) K.add(lathe([[0, 0], [0.02, 0], [0.012, 0.12]], 6, { uvs: 2 }), D.M(rc, 'glow', { emissive: 0.9 }), { x: s * 0.07, y: 0.28, z: 0.08, rz: s * 0.5, rx: 0.3, wear: 0 });
  K.add(D.blob(0.06, { detail: 2, amp: 0.04 }), GOLD, { x: 0.2, y: 0.06, z: 0.1, squash: 1, wear: 0 });
  const root = new THREE.Group(); root.name = `lootbag_${rarity}`;
  D.instantiate(K.compile(), 0xffffff, root);
  const glint = new THREE.Mesh(G.ring(0.28, 0.34, 20), getMat(rc, { emissive: rc, emissiveIntensity: 1.2, opacity: 0.5, roughness: 1 }));
  glint.rotation.x = -Math.PI / 2; glint.position.y = 0.02; root.add(glint);
  root.userData = { rarity, height: 0.5, footprint: [1, 1] };
  return root;
}
