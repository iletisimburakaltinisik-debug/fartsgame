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
    case 'fireball': { // orange orb with flame trail
      G.put(g, G.ico(0.2, 1), glowMat(0xff7a18, 1.8), 0, 0, 0.05, null, null, false);
      G.put(g, G.ico(0.12, 0), glowMat(0xfff0a0, 2.5), 0, 0, 0.08, null, null, false);
      G.put(g, G.ico(0.3, 1), glowMat(0xff5a00, 1.0, { opacity: 0.25 }), 0, 0, 0.05, null, null, false);
      G.put(g, G.zcyl(0.16, 0.0, 0.6, 6), glowMat(0xff5a10, 1.2, { opacity: 0.7 }), 0, 0, -0.35, null, null, false);
      G.put(g, G.zcyl(0.09, 0.0, 0.8, 5), glowMat(0xffc040, 1.4, { opacity: 0.8 }), 0, 0.02, -0.45, null, null, false);
      break;
    }
    case 'spirit': { // crackling blue-white orb
      G.put(g, G.ico(0.16, 1), glowMat(0x7ad0ff, 2.0), 0, 0, 0, null, null, false);
      G.put(g, G.ico(0.09, 0), glowMat(0xffffff, 3.0), 0, 0, 0, null, null, false);
      G.put(g, G.ico(0.27, 1), glowMat(0x4090ff, 1.0, { opacity: 0.25 }), 0, 0, 0, null, null, false);
      for (let i = 0; i < 6; i++) { // lightning spikes
        const a = (i / 6) * Math.PI * 2;
        G.put(g, G.cone(0.025, 0.28, 3, 'b'), glowMat(0xc0f0ff, 2.5), Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.0, [Math.sin(a) * 1.4, 0, -Math.cos(a) * 1.4 + (i % 2 ? 0.4 : -0.4)], null, false);
      }
      G.put(g, G.zcyl(0.1, 0.0, 0.55, 5), glowMat(0x60b0ff, 1.2, { opacity: 0.5 }), 0, 0, -0.36, null, null, false);
      break;
    }
    case 'shadow': { // purple-black skull wisp
      G.put(g, G.sphere(0.15, 6, 5), getMat(0x1a1024, { emissive: 0x4a1a90, emissiveIntensity: 0.8 }), 0, 0, 0.04, null, [1, 1, 1], false);
      G.put(g, G.box(0.12, 0.08, 0.1), getMat(0x1a1024, { emissive: 0x4a1a90, emissiveIntensity: 0.8 }), 0, -0.1, 0.1, null, null, false);
      G.put(g, G.box(0.05, 0.05, 0.04), glowMat(0xd8a0ff, 3), 0.055, 0.02, 0.17, null, null, false);
      G.put(g, G.box(0.05, 0.05, 0.04), glowMat(0xd8a0ff, 3), -0.055, 0.02, 0.17, null, null, false);
      G.put(g, G.ico(0.26, 1), glowMat(0x7a30d0, 0.9, { opacity: 0.25 }), 0, 0, 0.04, null, null, false);
      G.put(g, G.zcyl(0.15, 0.0, 0.8, 6), glowMat(0x5a1aa0, 0.9, { opacity: 0.55 }), 0, 0, -0.42, null, null, false);
      G.put(g, G.zcyl(0.08, 0.0, 0.5, 5), glowMat(0x1a0830, 0.6, { opacity: 0.8 }), 0.04, 0.06, -0.55, [0, 0.2, 0], null, false);
      break;
    }
    default: throw new Error(`unknown projectile ${kind}`);
  }
  g.userData = { kind };
  return g;
}
