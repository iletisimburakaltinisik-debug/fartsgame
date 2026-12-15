// Ground pickup models for ITEM_VISUALS (~0.4-0.6 m, base on y = 0, emissive glint in the item colour). Smooth Phase 6 geometry.
import * as THREE from 'three';
import { ITEM_VISUALS } from '../contracts.js';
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

export function buildItem(itemId) {
  const v = ITEM_VISUALS[itemId];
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
  const ringM = new THREE.Mesh(G.ring(0.48, 0.6, 28), getMat(v.color, { emissive: v.color, emissiveIntensity: 1.3, opacity: 0.55, roughness: 1 }));
  const disc = new THREE.Mesh(G.disc(0.48, 28), getMat(v.color, { emissive: v.color, emissiveIntensity: 0.8, opacity: 0.18, roughness: 1 }));
  for (const m of [ringM, disc]) { m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.castShadow = false; root.add(m); }
  const KS = 1.6; body.scale.setScalar(KS); body.position.y *= KS;
  const top = (box.max.y - box.min.y) * KS;
  const glint = new THREE.Group(); glint.position.y = top + 0.3; glint.name = 'glint'; root.add(glint);
  const gm = glowMat(v.color, 2.2, { opacity: 0.95 });
  for (const rz of [0, Math.PI / 2]) G.put(glint, G.box(0.3, 0.04, 0.04), gm, 0, 0, 0, [0, 0, rz], null, false);
  G.put(glint, G.ico(0.05, 1), glowMat(0xffffff, 2.5), 0, 0, 0, null, null, false);
  root.userData = { itemId, height: top + 0.3, footprint: [1, 1] };
  return root;
}
