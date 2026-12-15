import * as THREE from 'three';
import * as D from './buildings/detail.js';

// All projectiles point along +Z, centred near the origin. Smooth lathe/blob geometry, merged per material.
const wood = D.S(0x8a6a3a, 'wood', { repeat: 0.2 }), steel = D.M(0xd0d4dc, 'metal', { roughness: 0.3, metalness: 0.3, emissive: { color: 0x606878, intensity: 0.4 } });
const bone = D.S(0xe6e2cc, 'bone', { repeat: 0.3 });
const G = (c, i = 1.4, o = {}) => D.M(c, 'glow', { emissive: i, ...(o.opacity !== undefined ? { transparent: true, opacity: o.opacity } : {}) });
const L = (prof, seg = 8) => D.lathe(prof, seg, { uvs: 2 }).rotateX(Math.PI / 2); // lathe axis Y -> +Z
const trail = (r, len, seg = 10) => L([[0, 0], [r * 0.6, -len * 0.15], [r, -len * 0.4], [r * 0.5, -len * 0.75], [0, -len]], seg);

export function buildProjectileModel(kind) {
  const K = new D.Kit({ dirt: 0 }), o = { wear: 0 };
  switch (kind) {
    case 'arrow':
      K.add(L([[0, -0.4], [0.014, -0.39], [0.014, 0.4]], 8), wood, o);
      K.add(L([[0, 0.55], [0.03, 0.46], [0.014, 0.4]], 8), steel, o);
      K.add(L([[0.03, 0.46], [0.012, 0.4]], 8), steel, o);
      for (let i = 0; i < 3; i++) K.add(D.clothGrid(2, 3, (u, v) => [0, 0.05 * u, -0.4 + v * 0.14]), D.S(i ? 0xeeeeee : 0xcc3333, 'cloth', { repeat: 0.3 }), { rz: i * 2.09, uvj: false, wear: 0 });
      break;
    case 'spear':
      K.add(L([[0, -0.55], [0.024, -0.54], [0.024, 0.5]], 8), D.S(0x6b4a2b, 'wood', { repeat: 0.2 }), o);
      K.add(L([[0, 0.8], [0.05, 0.68], [0.065, 0.6], [0.024, 0.5]], 8), D.M(0x9a9aa0, 'metal', { roughness: 0.4, metalness: 0.3, emissive: { color: 0x505058, intensity: 0.4 } }), o);
      K.add(L([[0.04, 0.5], [0.04, 0.42], [0.03, 0.4]], 8), D.S(0xb03020, 'cloth', { repeat: 0.3 }), o);
      for (const rz of [0, 1.57]) K.add(D.clothGrid(3, 3, (u, v) => [0.0, (u - 0.5) * 0.14, -0.55 + v * 0.14]), D.S(0xb03020, 'cloth', { repeat: 0.3 }), { rz, uvj: false, wear: 0 });
      break;
    case 'bone':
      K.add(D.boneGeo(0.6, 0.028, 8).rotateX(Math.PI / 2).translate(0, 0, -0.3), bone, o);
      K.add(L([[0, 0.45], [0.035, 0.36], [0, 0.3]], 6), G(0x5fd3a0, 1.0), o);
      break;
    case 'bolt':
      K.add(D.blob(0.17, { detail: 2, amp: 0.04 }), G(0x5fd3a0, 1.5), o);
      K.add(D.blob(0.1, { detail: 2, amp: 0.02 }), G(0xd8ffe8, 2.2), { z: 0.03, ...o });
      K.add(trail(0.13, 0.6), G(0x5fd3a0, 0.9), o);
      break;
    case 'fireball':
      K.add(D.blob(0.2, { detail: 2, amp: 0.12, freq: 2.5 }), G(0xff7a18, 1.6), { z: 0.05, ...o });
      K.add(D.blob(0.12, { detail: 2, amp: 0.05 }), G(0xfff0a0, 2.4), { z: 0.08, ...o });
      K.add(trail(0.17, 0.65, 10), G(0xff5a10, 1.2), o);
      K.add(trail(0.1, 0.85, 8), G(0xffc040, 1.4), { y: 0.02, ...o });
      break;
    case 'spirit':
      K.add(D.blob(0.16, { detail: 2, amp: 0.05 }), G(0x7ad0ff, 1.8), o);
      K.add(D.blob(0.09, { detail: 2, amp: 0.02 }), G(0xffffff, 2.6), o);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; K.add(D.lathe([[0, 0], [0.025, 0], [0, 0.28]], 5), G(0xc0f0ff, 2.2), { x: Math.cos(a) * 0.1, y: Math.sin(a) * 0.1, rx: Math.sin(a) * 1.3, rz: -Math.cos(a) * 1.3 + (i % 2 ? 0.4 : -0.4), ...o }); }
      K.add(trail(0.1, 0.55, 8), G(0x60b0ff, 1.0), o);
      break;
    case 'shadow':
      K.add(D.blob(0.15, { detail: 2, amp: 0.03, squash: [1, 1, 1.05] }), D.M(0x2a1a44, 'glow', { emissive: 0.8 }), { z: 0.04, ...o });
      K.add(D.rbox(0.1, 0.06, 0.1, { r: 0.025, lvl: 2, anchor: 'c', uvs: 2 }), D.M(0x2a1a44, 'glow', { emissive: 0.8 }), { y: -0.1, z: 0.1, ...o });
      for (const s of [-1, 1]) K.add(D.blob(0.03, { detail: 1 }), G(0xd8a0ff, 3), { x: s * 0.055, y: 0.02, z: 0.15, ...o });
      K.add(trail(0.15, 0.8, 10), G(0x5a1aa0, 0.9), o);
      K.add(trail(0.08, 0.5, 8), G(0x2a0a50, 0.6), { x: 0.04, y: 0.06, ...o });
      break;
    default: throw new Error(`unknown projectile ${kind}`);
  }
  const g = new THREE.Group();
  for (const s of K.compile()) { const m = new THREE.Mesh(s.geo, D.resolveMat(s.mat, 0xffffff)); m.castShadow = false; g.add(m); }
  g.userData = { kind };
  return g;
}
