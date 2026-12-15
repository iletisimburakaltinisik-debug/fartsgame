// Cached materials. Everything returned here is shared: disposeModel never frees it.
import * as THREE from 'three';

const cache = new Map();

/** getMat(0xrrggbb, { emissive, emissiveIntensity, roughness, metalness, opacity, doubleSide }) */
export function getMat(color, o = {}) {
  const key = [color, o.emissive ?? '', o.emissiveIntensity ?? '', o.roughness ?? '', o.metalness ?? '', o.opacity ?? '', o.doubleSide ? 1 : 0].join('|');
  let m = cache.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: o.roughness ?? 0.85,
    metalness: o.metalness ?? 0.0,
  });
  if (o.emissive !== undefined) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 1; }
  if (o.opacity !== undefined && o.opacity < 1) { m.transparent = true; m.opacity = o.opacity; m.depthWrite = false; }
  if (o.doubleSide) m.side = THREE.DoubleSide;
  m.userData.shared = true;
  cache.set(key, m);
  return m;
}

/** Glowing material (self-lit): colour + same emissive. */
export function glowMat(color, intensity = 1.2, o = {}) {
  return getMat(color, { emissive: color, emissiveIntensity: intensity, roughness: 0.4, ...o });
}

/** One cached material per team colour. */
export function teamMat(teamColor) {
  return getMat(teamColor, { roughness: 0.7, emissive: teamColor, emissiveIntensity: 0.12 });
}

/** Slightly darker version of the team colour (trim / shadows). */
export function teamDarkMat(teamColor) {
  const c = new THREE.Color(teamColor).multiplyScalar(0.6);
  return getMat(c.getHex(), { roughness: 0.8 });
}

export function shade(color, f) {
  const c = new THREE.Color(color);
  if (f >= 1) c.lerp(new THREE.Color(0xffffff), Math.min(1, f - 1)); else c.multiplyScalar(f);
  return c.getHex();
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
