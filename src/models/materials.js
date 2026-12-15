// Cached materials. Everything returned here is shared: disposeModel never frees it.
import * as THREE from 'three';
import { PALETTES, TEAM_COLORS_VIVID, makeMaterial } from '../art/index.js';

export { PALETTES, TEAM_COLORS_VIVID, makeMaterial };

const cache = new Map();

/** getMat(0xrrggbb, { emissive, emissiveIntensity, roughness, metalness, opacity, doubleSide }) */
export function getMat(color, o = {}) {
  const key = [color, o.emissive ?? '', o.emissiveIntensity ?? '', o.roughness ?? '', o.metalness ?? '', o.opacity ?? '', o.doubleSide ? 1 : 0].join('|');
  let m = cache.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({
    color,
    flatShading: false,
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
  return getMat(teamColor ?? 0xd9822b, { roughness: 0.8, emissive: teamColor ?? 0xd9822b, emissiveIntensity: 0.2 });
}

/** Slightly darker version of the team colour (trim / shadows). */
export function teamDarkMat(teamColor) {
  const c = new THREE.Color(teamColor ?? 0xd9822b).multiplyScalar(0.68);
  return getMat(c.getHex(), { roughness: 0.85 });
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

// ---------------------------------------------------------------------------
// Phase 6: vertex-coloured, textured, shared materials. The skinned character meshes bake their colours into the
// vertices, so ONE material per surface kind serves every unit and every colour (<= 6 draw calls per unit).
// ---------------------------------------------------------------------------
const vcCache = new Map();
/** vcMaterial('skin' | 'cloth' | 'leather' | 'metal' | 'bone' | 'wood' | 'fur' | 'matte' | 'eyes', opts) */
export function vcMaterial(kind, opts = {}) {
  if (kind === 'skin' && opts.normalScale === undefined) opts = { ...opts, normalScale: 0.1, repeat: 0.6 };
  if (kind === 'cloth' && opts.normalScale === undefined) opts = { ...opts, normalScale: 0.3, repeat: 3.2 };
  if (kind === 'leather' && opts.normalScale === undefined) opts = { ...opts, normalScale: 0.35, repeat: 2.2 };
  if (kind === 'metal' && opts.normalScale === undefined) opts = { ...opts, normalScale: 0.25, repeat: 1.5, metalness: 0.5, roughness: 0.38 };
  if (kind === 'fur' && opts.normalScale === undefined) opts = { ...opts, normalScale: 0.5, repeat: 3 };
  const key = kind + JSON.stringify(opts);
  let m = vcCache.get(key);
  if (m) return m;
  if (kind === 'skin' && opts.normalScale === undefined) opts = { ...opts, normalScale: 0.1, repeat: 0.6 };
  const base = kind === 'eyes'
    ? makeMaterial(0xffffff, 'matte', { roughness: 0.18, textured: false })
    : makeMaterial(0xffffff, kind, opts);
  m = base.clone();
  m.vertexColors = true;
  m.flatShading = false;
  if (kind === 'eyes') { m.roughness = 0.18; m.metalness = 0; }
  m.userData.shared = true;
  m.userData.vc = kind;
  vcCache.set(key, m);
  return m;
}
