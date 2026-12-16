// Arena scene extras: translucent river water over the carved river bed (fog-patched like the terrain).
import * as THREE from 'three';
import { WATER_Y } from './mapgen.js';

export function createWater(scene, map, fog) {
  const W = map.W, t = map.terrain, pos = [], nor = [];
  const quad = (i, j) => {
    const y = WATER_Y;
    pos.push(i, y, j, i, y, j + 1, i + 1, y, j, i + 1, y, j, i, y, j + 1, i + 1, y, j + 1);
    for (let k = 0; k < 6; k++) nor.push(0, 1, 0);
  };
  for (let j = 0; j < map.H; j++) for (let i = 0; i < W; i++) if (t.water[j * W + i]) quad(i, j);
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const m = new THREE.MeshStandardMaterial({ color: 0x2f86b4, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.66, depthWrite: false, emissive: 0x0b3a52, emissiveIntensity: 0.35 });
  fog?.applyTo(m);
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}
