import * as THREE from 'three';
import { getMat, glowMat } from './materials.js';
import * as G from './geo.js';

// All projectiles point along +Z, centred near the origin.
export function buildProjectileModel(kind) {
  const g = new THREE.Group();
  const wood = getMat(0x8a6a3a), steel = getMat(0xc8ccd4, { metalness: 0.5, roughness: 0.4 });
  switch (kind) {
    case 'arrow': { // ~0.9 m
      G.put(g, G.zcyl(0.015, 0.015, 0.8, 4), wood, 0, 0, 0, null, null, false);
      G.put(g, G.zcyl(0.0, 0.035, 0.12, 4), steel, 0, 0, 0.46, null, null, false);
      G.put(g, G.box(0.1, 0.005, 0.14), getMat(0xeeeeee), 0, 0, -0.36, null, null, false);
      G.put(g, G.box(0.005, 0.1, 0.14), getMat(0xcc3333), 0, 0, -0.36, null, null, false);
      break;
    }
    case 'spear': { // ~1.2 m, orc javelin
      G.put(g, G.zcyl(0.025, 0.025, 1.1, 5), getMat(0x6b4a2b), 0, 0, -0.05, null, null, false);
      G.put(g, G.zcyl(0.0, 0.07, 0.22, 4), getMat(0x9a9aa0, { metalness: 0.3 }), 0, 0, 0.61, null, null, false);
      G.put(g, G.zcyl(0.04, 0.04, 0.08, 5), getMat(0xb03020), 0, 0, 0.45, null, null, false);
      G.put(g, G.box(0.02, 0.12, 0.12), getMat(0xb03020), 0, 0, -0.55, null, null, false);
      break;
    }
    case 'bone': { // ~0.7 m thrown/shot bone shard
      const bone = getMat(0xe6e2cc);
      G.put(g, G.zcyl(0.03, 0.03, 0.55, 5), bone, 0, 0, 0, null, null, false);
      G.put(g, G.sphere(0.06, 5, 4), bone, 0.03, 0, 0.3, null, null, false);
      G.put(g, G.sphere(0.06, 5, 4), bone, -0.03, 0, 0.3, null, null, false);
      G.put(g, G.sphere(0.06, 5, 4), bone, 0.03, 0, -0.3, null, null, false);
      G.put(g, G.sphere(0.06, 5, 4), bone, -0.03, 0, -0.3, null, null, false);
      G.put(g, G.zcyl(0.0, 0.05, 0.14, 5), glowMat(0x5fd3a0, 0.8), 0, 0, 0.4, null, null, false);
      break;
    }
    case 'bolt': { // glowing green orb with a tail
      G.put(g, G.ico(0.17, 1), glowMat(0x5fd3a0, 1.6), 0, 0, 0, null, null, false);
      G.put(g, G.ico(0.1, 0), glowMat(0xd8ffe8, 2.0), 0, 0, 0.02, null, null, false);
      G.put(g, G.zcyl(0.12, 0.0, 0.6, 6), glowMat(0x5fd3a0, 1.0, { opacity: 0.55 }), 0, 0, -0.38, null, null, false);
      break;
    }
    default: throw new Error(`unknown projectile ${kind}`);
  }
  g.userData = { kind };
  return g;
}
