// Props (Phase 6): smooth sculpted trees / rocks / goldmine. Trees stay static, unskinned, <= ~1.5k tris, 2 meshes.
import * as THREE from 'three';
import { mulberry32 } from './materials.js';
import * as D from './buildings/detail.js';
import { registerNightGlow } from '../art/index.js';

const BARK = D.S(0xffffff, 'bark', { repeat: 1 }), LEAF = D.S(0xffffff, 'grass', { repeat: 1.5 });
const ROCK = D.S(0xffffff, 'rock', { repeat: 1 }), WOOD = D.S(0x6a4426, 'wood', { repeat: 1.5 }), DIRT = D.S(0x6a4a2c, 'dirt', { repeat: 1 });
const GOLD = D.M(0xffc83a, 'metal', { roughness: 0.3, metalness: 0.6, emissive: { color: 0x9a6a00, intensity: 0.5 } });
const IRON = D.S(0x4c4c58, 'metal', { roughness: 0.4, metalness: 0.5 });
// Lantern glow (night: art director Phase 8). Same cached material as before, now registered for night.
const LANTERN_GLOW = registerNightGlow(D.M(0xffc866, 'matte', { emissive: { color: 0xffb040, intensity: 1.1 }, textured: false }), { night: 2.3 });
const DARK = D.S(0x120e0a, 'matte', { repeat: 1 });
// Jewel greens / teal-blue greens (art director, Phase 7b) with one autumn-gold canopy in eight.
const GREENS = [
  [0.055, 0.478, 0.275], [0.04, 0.44, 0.38], [0.07, 0.52, 0.24], [0.04, 0.43, 0.47],
  [0.06, 0.46, 0.26], [0.03, 0.5, 0.34], [0.05, 0.4, 0.42], [0.78, 0.59, 0.165],
];

function leafPaint(g, base, cy, cr, rnd) {
  const off = rnd() * 50;
  return D.paint(g, (x, y, z, nx, ny) => {
    const up = Math.max(0, Math.min(1, (y - cy) / cr * 0.5 + 0.5)), n = D.fbm(x * 3 + off, y * 3, z * 3, 2);
    const k = 0.58 + up * 0.5 + (n - 0.5) * 0.3 + ny * 0.1;
    return [base[0] * k, base[1] * k, base[2] * k * 0.95];
  });
}
function trunkPaint(g, k = 1) { return D.paint(g, (x, y, z) => { const m = 0.8 + 0.3 * D.fbm(x * 4, y * 2, z * 4, 2); return [0.52 * m * k, 0.36 * m * k, 0.22 * m * k]; }); }

function finishGroup(K, g) {
  const slots = K.compile();
  D.instantiate(slots, 0xffffff, g);
  // instantiate appends one mesh per slot in order; flag the foliage meshes so scenery.js can tint them.
  g.children.forEach((m, i) => { m.receiveShadow = false; if (slots[i].mat === LEAF.base) m.userData.leaf = true; });
}

function tree(seed) {
  const rnd = mulberry32(seed * 7919 + 13);
  const K = new D.Kit({ dirt: 0 });
  const kind = rnd() < 0.6 ? 'pine' : 'oak';
  const s = 0.85 + rnd() * 0.5, green = GREENS[Math.floor(rnd() * GREENS.length)];
  const lean = (rnd() - 0.5) * 0.06;
  let height;
  if (kind === 'pine') {
    const trunkH = 1.3 * s;
    K.add(trunkPaint(D.lathe([[0, 0], [0.2 * s, 0], [0.15 * s, 0.25 * s], [0.1 * s, trunkH], [0.07 * s, trunkH + 1.2 * s], [0, trunkH + 1.5 * s]], 8, { wobble: 0.05, bump: 0.015, uvs: 0.9 })), BARK, { rx: lean, wear: 0 });
    const layers = 4 + (rnd() < 0.5 ? 1 : 0);
    let y = trunkH * 0.55, r = 0.95 * s;
    for (let i = 0; i < layers; i++) {
      const h = (0.9 - i * 0.07) * s;
      const g = D.lathe([[0, y - 0.05], [r * 0.5, y - 0.06], [r, y + 0.0], [r * 0.82, y + h * 0.25], [r * 0.45, y + h * 0.65], [0, y + h]], 12, { bump: 0.05 * s, wobble: 0.1, uvs: 1.3 });
      K.add(leafPaint(g, green, y + h * 0.4, r, rnd), LEAF, { ry: rnd() * 6, wear: 0 });
      y += h * 0.58; r *= 0.78;
    }
    height = y + 0.5 * s;
  } else {
    const trunkH = 1.2 * s;
    K.add(trunkPaint(D.lathe([[0, 0], [0.26 * s, 0], [0.18 * s, 0.25 * s], [0.12 * s, trunkH * 0.6], [0.1 * s, trunkH + 0.4 * s], [0, trunkH + 0.5 * s]], 8, { wobble: 0.08, bump: 0.02, uvs: 0.9 })), BARK, { rx: lean, wear: 0 });
    // branches
    for (let i = 0; i < 3; i++) { const a = rnd() * 6.28; K.add(trunkPaint(D.lathe([[0, 0], [0.06 * s, 0], [0.03 * s, 0.5 * s], [0, 0.6 * s]], 5, { uvs: 1 }), 0.9), BARK, { x: 0, y: trunkH * (0.6 + i * 0.12), z: 0, ry: a, rz: 0.9, wear: 0 }); }
    const blobs = [[0, trunkH + 0.75 * s, 0, 0.95], [0.55, trunkH + 0.35 * s, 0.1, 0.65], [-0.5, trunkH + 0.45 * s, -0.25, 0.7], [0.05, trunkH + 0.5 * s, -0.55, 0.62]];
    blobs.forEach(([x, y, z, r], i) => {
      const rr = r * s, g = D.blob(rr, { detail: i === 0 ? 3 : 2, amp: 0.2, freq: 1.8, seed: seed + i * 3, squash: [1, 0.82, 1], ridged: 0.4, uvs: 1.0 });
      K.add(leafPaint(g, green, 0, rr, rnd), LEAF, { x: x * s, y, z: z * s, ry: rnd() * 6, wear: 0 });
    });
    height = trunkH + 1.7 * s;
  }
  const g = new THREE.Group();
  finishGroup(K, g);
  g.rotation.y = rnd() * Math.PI * 2;
  g.userData = { footprint: [1, 1], height, tris: K.tris };
  return g;
}

function paintRock(g, tint, moss, off) {
  return D.paint(g, (x, y, z, nx, ny) => {
    const n = D.fbm(x * 2 + off, y * 2, z * 2, 3), k = 0.7 + n * 0.45 + Math.sin(y * 9 + n * 3) * 0.04;
    const m = moss ? Math.max(0, ny - 0.55) * 1.6 * (0.5 + n) : 0;
    return [tint[0] * k * (1 - m) + 0.28 * m, tint[1] * k * (1 - m) + 0.5 * m, tint[2] * k * (1 - m) + 0.15 * m];
  });
}

function rock(seed) {
  const rnd = mulberry32(seed * 104729 + 5);
  const K = new D.Kit({ dirt: 0 });
  const r = 0.42 + rnd() * 0.22, tint = [0.62 + rnd() * 0.1, 0.62 + rnd() * 0.08, 0.64 + rnd() * 0.08];
  const g1 = D.blob(r, { detail: 4, amp: 0.3, freq: 1.3, seed: seed + 1, squash: [1.15 + rnd() * 0.3, 0.8 + rnd() * 0.3, 1.0 + rnd() * 0.3], flatBase: -r * 0.3, ridged: 0.5, uvs: 0.35 });
  K.add(paintRock(g1, tint, true, rnd() * 20), ROCK, { y: r * 0.24, ry: rnd() * 6, wear: 0 });
  if (rnd() < 0.7) K.add(paintRock(D.blob(r * 0.45, { detail: 3, amp: 0.3, seed: seed + 9, flatBase: -r * 0.1, ridged: 0.4, uvs: 0.35 }), tint, true, 3), ROCK, { x: (rnd() - 0.5) * 0.9, y: r * 0.1, z: 0.5 + rnd() * 0.2, wear: 0 });
  const g = new THREE.Group(); finishGroup(K, g);
  g.userData = { footprint: [1, 1], height: r * 1.3 };
  return g;
}

function goldmine(seed) {
  const rnd = mulberry32(seed * 31337 + 1);
  const K = new D.Kit({ dirt: 0 });
  const rk = (r, o, x, y, z, ry, t = [0.55, 0.52, 0.5]) => K.add(paintRock(D.blob(r, { detail: 4, amp: 0.3, freq: 1.2, ridged: 0.6, uvs: 0.3, flatBase: -r * 0.35, ...o }), t, false, rnd() * 9), ROCK, { x, y, z, ry, wear: 0 });
  rk(1.45, { seed: 2, squash: [1.15, 1.0, 0.7] }, 0, 0.2, -0.75, 0.0);
  rk(1.0, { seed: 5, squash: [0.9, 0.9, 0.9] }, -1.25, 0.1, -0.15, 1.2, [0.5, 0.47, 0.45]);
  rk(0.95, { seed: 7, squash: [0.9, 0.9, 0.9] }, 1.25, 0.1, -0.2, 2.2, [0.5, 0.47, 0.45]);
  rk(0.85, { seed: 9, detail: 3 }, -0.55, 0.15, -1.15, 0.2);
  rk(0.8, { seed: 3, detail: 3 }, 0.65, 0.15, -1.15, 3.1);
  rk(0.5, { seed: 4, detail: 3 }, 1.25, 0.05, 0.7, 1, [0.5, 0.47, 0.45]);
  rk(0.45, { seed: 6, detail: 3 }, -1.3, 0.05, 0.8, 2, [0.5, 0.47, 0.45]);
  // timber-framed entrance
  K.add(D.extrude(D.archShape(1.1, 1.1), 0.3, 0, 8), DARK, { x: 0, y: 0.05, z: 0.72 });
  for (const s of [-1, 1]) { D.post(K, WOOD, s * 0.66, 0, 0.82, 1.35, 0.09, { seg: 8, tip: 0 }); D.beam(K, WOOD, [s * 0.66, 1.15, 0.55], [s * 0.66, 1.3, 1.1], 0.09, 0.09); }
  D.beam(K, WOOD, [-0.8, 1.3, 0.82], [0.8, 1.3, 0.82], 0.2, 0.18);
  for (const x of [-0.3, 0.3]) D.beam(K, WOOD, [x, 0.0, 0.84], [x * 0.4, 1.28, 0.84], 0.07, 0.07);
  // cart rails + ore cart
  for (const s of [-1, 1]) D.beam(K, IRON, [s * 0.3, 0.05, 0.7], [s * 0.3, 0.05, 2.0], 0.05, 0.06);
  for (let i = 0; i < 6; i++) D.beam(K, WOOD, [-0.5, 0.03, 0.85 + i * 0.22], [0.5, 0.03, 0.85 + i * 0.22], 0.08, 0.1);
  K.at({ x: 0.1, y: 0.12, z: 1.55 }, () => {
    K.add(D.rbox(0.62, 0.32, 0.5, { r: 0.04, uvs: 1 }), WOOD, { y: 0.05 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.add(D.lathe([[0, 0], [0.07, 0], [0.07, 0.03], [0, 0.03]], 10).rotateZ(Math.PI / 2), IRON, { x: sx * 0.32, y: 0.0, z: sz * 0.18 });
    K.add(D.blob(0.26, { detail: 2, amp: 0.25, squash: [1.1, 0.6, 0.9], seed: 4 }), GOLD, { y: 0.34, wear: 0 });
  });
  K.add(D.blob(0.4, { detail: 2, amp: 0.2, squash: [1.2, 0.5, 1], seed: 1 }), DIRT, { x: 0.0, y: 0.0, z: 1.0 });
  // gold veins / nuggets
  for (let i = 0; i < 12; i++) {
    const a = rnd() * Math.PI * 2, d = 0.9 + rnd() * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.8 - 0.3;
    if (z > 0.2 && Math.abs(x) < 0.9) continue;
    const y = 0.5 + rnd() * 1.0 - (z > 0 ? 0.35 : 0), rr = 0.08 + rnd() * 0.08;
    K.add(D.blob(rr, { detail: 1, amp: 0.3, seed: i + 2, uvs: 2 }), GOLD, { x, y, z, ry: rnd() * 6, wear: 0 });
  }
  for (const [x, z, r] of [[0.7, 1.35, 0.15], [-0.6, 1.3, 0.12], [0.35, 1.0, 0.1]]) K.add(D.blob(r, { detail: 1, amp: 0.3, seed: 8, uvs: 2 }), GOLD, { x, y: 0.05, z, wear: 0 });
  K.at({ x: -0.9, y: 0.9, z: 0.85 }, () => { D.lantern(K, IRON, LANTERN_GLOW, 0, 0.0, 0, 1.4); });
  const g = new THREE.Group(); finishGroup(K, g);
  g.userData = { footprint: [3, 3], height: 2.4, tris: K.tris };
  return g;
}

export function buildPropModel(propId, seed = 0) {
  seed = Math.floor(Math.abs(seed)) || 0;
  switch (propId) {
    case 'tree': return tree(seed);
    case 'goldmine': return goldmine(seed);
    case 'rock': return rock(seed);
    default: throw new Error(`unknown prop ${propId}`);
  }
}
