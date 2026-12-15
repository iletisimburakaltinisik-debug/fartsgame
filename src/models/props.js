import * as THREE from 'three';
import { getMat, glowMat, mulberry32, shade } from './materials.js';
import * as G from './geo.js';

const GREENS = [0x2f6b34, 0x3a7a3a, 0x2a5e3a, 0x4a8a3a, 0x356b2c];

function tree(seed) {
  const rnd = mulberry32(seed * 7919 + 13);
  const g = new THREE.Group();
  const kind = rnd() < 0.6 ? 'pine' : 'oak';
  const s = 0.85 + rnd() * 0.5;
  const trunkH = (kind === 'pine' ? 1.1 : 1.3) * s;
  const trunkMat = getMat(shade(0x6b4a2b, 0.85 + rnd() * 0.3));
  G.put(g, G.cyl(0.1 * s, 0.17 * s, trunkH, 5, 'b'), trunkMat);
  const green = GREENS[Math.floor(rnd() * GREENS.length)];
  if (kind === 'pine') {
    const layers = 2 + Math.floor(rnd() * 3); // 2..4
    let y = trunkH * 0.7;
    let r = 0.62 * s;
    for (let i = 0; i < layers; i++) {
      const h = (0.95 - i * 0.1) * s;
      G.put(g, G.cone(r, h, 6, 'b'), getMat(shade(green, 0.85 + i * 0.1)), 0, y, 0, [0, rnd() * 3, 0]);
      y += h * 0.55; r *= 0.76;
    }
  } else {
    const blobs = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < blobs; i++) {
      const a = rnd() * Math.PI * 2, d = i === 0 ? 0 : 0.28 * s;
      const rad = (0.5 + rnd() * 0.2) * s * (i === 0 ? 1.15 : 0.9);
      G.put(g, G.ico(rad, 0), getMat(shade(green, 0.9 + rnd() * 0.25)),
        Math.cos(a) * d, trunkH + 0.35 * s + i * 0.18 * s, Math.sin(a) * d, [rnd(), rnd() * 3, 0]);
    }
  }
  g.rotation.y = rnd() * Math.PI * 2;
  g.userData = { footprint: [1, 1], height: 3 * s };
  return g;
}

function rock(seed) {
  const rnd = mulberry32(seed * 104729 + 5);
  const g = new THREE.Group();
  const v = seed % 12;
  const r = 0.4 + rnd() * 0.25;
  G.put(g, G.rock(r, v, 1), getMat(shade(0x8a8a90, 0.85 + rnd() * 0.25)), 0, 0, 0, [0, rnd() * 6, 0], [1 + rnd() * 0.3, 0.8 + rnd() * 0.5, 1 + rnd() * 0.3]);
  if (rnd() < 0.6) G.put(g, G.rock(r * 0.45, (v + 3) % 12, 0), getMat(0x7a7a82), (rnd() - 0.5) * 0.9, 0, (rnd() - 0.5) * 0.9, [0, rnd() * 6, 0]);
  g.userData = { footprint: [1, 1], height: r * 1.3 };
  return g;
}

function goldmine(seed) {
  const rnd = mulberry32(seed * 31337 + 1);
  const g = new THREE.Group();
  const rockMat = getMat(0x6e6a64), rockMat2 = getMat(0x58544e), dirt = getMat(0x5a4632);
  // mound: big rocks ringed around, open to +Z
  G.put(g, G.rock(1.5, 2, 1), rockMat, 0, 0, -0.3, [0, 0.4, 0], [1.05, 1.15, 0.95]);
  G.put(g, G.rock(1.0, 5, 1), rockMat2, -0.95, 0, -0.3, [0, 1.2, 0], [1, 1, 1]);
  G.put(g, G.rock(1.0, 7, 1), rockMat2, 0.95, 0, -0.45, [0, 2.2, 0]);
  G.put(g, G.rock(0.8, 9, 1), rockMat, -0.5, 0, -1.1, [0, 0.2, 0]);
  G.put(g, G.rock(0.75, 3, 1), rockMat, 0.6, 0, -1.1, [0, 3.1, 0]);
  G.put(g, G.rock(0.5, 4, 0), rockMat2, 1.15, 0, 0.7, [0, 1, 0]);
  G.put(g, G.rock(0.45, 6, 0), rockMat2, -1.2, 0, 0.8, [0, 2, 0]);
  // timber-framed entrance
  const wood = getMat(0x6b4a2b), woodD = getMat(0x4a3320);
  G.put(g, G.box(1.1, 1.0, 0.1, 'b'), getMat(0x120e0a), 0, 0.02, 0.62);
  G.put(g, G.box(0.14, 1.25, 0.14, 'b'), wood, -0.62, 0, 0.7);
  G.put(g, G.box(0.14, 1.25, 0.14, 'b'), wood, 0.62, 0, 0.7);
  G.put(g, G.box(1.5, 0.16, 0.18, 'b'), woodD, 0, 1.18, 0.7);
  G.put(g, G.box(0.1, 0.1, 0.5), woodD, -0.62, 1.2, 0.45, [-0.4, 0, 0]);
  G.put(g, G.box(0.1, 0.1, 0.5), woodD, 0.62, 1.2, 0.45, [-0.4, 0, 0]);
  // cart track + dirt
  G.put(g, G.box(1.2, 0.04, 1.0, 'b'), dirt, 0, 0, 1.1);
  // gold nuggets (emissive-ish)
  const gold = getMat(0xffcc33, { emissive: 0xaa7a00, emissiveIntensity: 0.6, roughness: 0.4, metalness: 0.5 });
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2, d = 0.9 + rnd() * 0.5;
    const x = Math.cos(a) * d, z = Math.sin(a) * d * 0.8 - 0.1;
    if (z > 0.3 && Math.abs(x) < 0.8) continue;
    G.put(g, G.ico(0.1 + rnd() * 0.08, 0), gold, x, 0.55 + rnd() * 0.9 - (z > 0 ? 0.3 : 0), z, [rnd(), rnd(), 0]);
  }
  G.put(g, G.ico(0.18, 0), gold, 0.3, 0.08, 1.05);
  G.put(g, G.ico(0.14, 0), gold, 0.5, 0.06, 1.2);
  g.userData = { footprint: [3, 3], height: 2.2 };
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
