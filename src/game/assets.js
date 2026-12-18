// Adapter between the game and the asset team's modules. Falls back to simple
// placeholder shapes when a module is missing or throws, so the game always runs.
import * as THREE from 'three';
import { getArt } from './art.js';
import { UNIT_VISUALS, BUILDING_VISUALS, PROP_VISUALS, ITEM_VISUALS, ITEM_VISUALS_P8, FACTIONS, CELL_SIZE } from '../contracts.js';

let Models = null, Anim = null;
export const assetStatus = { models: 'placeholder', anim: 'none', errors: [] };

// import.meta.glob tolerates modules that do not exist yet (empty result).
const modelsGlob = import.meta.glob('../models/index.js');
const animGlob = import.meta.glob('../anim/index.js');

export async function loadAssets() {
  const m = modelsGlob['../models/index.js'], a = animGlob['../anim/index.js'];
  if (m) { try { Models = await m(); assetStatus.models = 'ok'; } catch (e) { assetStatus.errors.push('models: ' + e.message); console.warn('[assets] models unavailable', e); } }
  if (a) { try { Anim = await a(); assetStatus.anim = 'ok'; } catch (e) { assetStatus.errors.push('anim: ' + e.message); console.warn('[assets] anim unavailable', e); } }
}

// Model source: 'glb' (the artist's Blender models, default) or 'procedural'. Set once per match before any model is built.
export const modelInfo = { source: 'procedural', loaded: 0, failed: 0, ms: 0, fallbacks: {} };
export function savedModelSource() { try { return localStorage.getItem('bannerfall.models') === 'procedural' ? 'procedural' : 'glb'; } catch { return 'glb'; } }
export function saveModelSource(v) { try { localStorage.setItem('bannerfall.models', v === 'procedural' ? 'procedural' : 'glb'); } catch { /* ignore */ } }
export async function setupModels(src, onProgress) {
  modelInfo.source = 'procedural';
  if (!Models?.setModelSource) return modelInfo;
  Models.setModelSource(src);
  if (src !== 'glb') return modelInfo;
  modelInfo.source = 'glb';
  try {
    onProgress?.('Loading artist models...', 0);
    const t0 = performance.now();
    // one preload per asset kind, in parallel: the loading bar advances as each group finishes (real progress, no fake timer)
    const kinds = ['unit', 'building', 'prop', 'item', 'arena', 'projectile'];
    let done = 0, loaded = 0; const failed = {};
    const part = (filter, label) => Models.preloadGlbModels(filter).then((r) => {
      loaded += r?.loaded ?? 0; Object.assign(failed, r?.failed || {}); done++;
      onProgress?.(`Loading models: ${label}`, done / (kinds.length + 1));
    });
    await Promise.all([...kinds.map((k) => part((e) => e.kind === k, k + 's')), part((e) => !kinds.includes(e.kind), 'other')]);
    modelInfo.loaded = loaded; modelInfo.failed = failed; modelInfo.ms = Math.round(performance.now() - t0);
    onProgress?.(`Artist models ready (${modelInfo.loaded} files, ${modelInfo.ms} ms)`, 1);
  } catch (e) { console.warn('[assets] GLB preload failed, using procedural models', e); modelInfo.source = 'procedural'; Models.setModelSource('procedural'); }
  return modelInfo;
}
// call after the first models were built: warns once about ids that fell back to procedural
let warnedFallbacks = false;
export function reportGlbFallbacks() {
  if (warnedFallbacks || !Models?.glbFallbacks) return;
  const f = Models.glbFallbacks(); modelInfo.fallbacks = f;
  if (Object.keys(f).length) { warnedFallbacks = true; console.warn('[models] GLB fell back to procedural for:', f); }
}

const matCache = new Map();
function mat(color) {
  if (!matCache.has(color)) {
    let m = null;
    try { m = getArt()?.makeMaterial?.(color, 'matte'); } catch { /* fallback below */ }
    matCache.set(color, m || new THREE.MeshStandardMaterial({ color, flatShading: false, roughness: 0.8 }));
  }
  return matCache.get(color);
}

function placeholderUnit(id, teamColor) {
  const v = UNIT_VISUALS[id];
  const mounted = v.rig === 'mounted';
  const g = new THREE.Group();
  const h = (mounted ? 2.4 : 1.8) * (v.heightScale || 1);
  const wide = v.build === 'bulky' ? 1.25 : 1;
  teamColor = teamColor ?? FACTIONS.neutral.palette.primary;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry((mounted ? 0.5 : 0.35) * wide * Math.sqrt(v.heightScale || 1), h - 0.8, 3, 8), mat(teamColor));
  body.position.y = h / 2; body.castShadow = true; g.add(body);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.4), mat(0x222222));
  nose.position.set(0, h * 0.75, 0.4); g.add(nose);
  if (v.hero) { const crown = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 12), mat(0xffd040)); crown.rotation.x = Math.PI / 2; crown.position.y = h + 0.05; g.add(crown); }
  return { root: g, rig: null, unitTypeId: id, attackStyle: v.attackStyle, height: h, radius: (mounted ? 0.9 : 0.45) * wide, strideSpeed: 1.4, projectileBone: null };
}

export function makeUnitVisual(id, teamColor) {
  let model = null;
  if (Models) {
    try { model = Models.buildUnitModel(id, teamColor); }
    catch (e) { console.warn('[assets] buildUnitModel failed', id, e); }
  }
  if (!model) model = placeholderUnit(id, teamColor);
  let animator = null;
  if (Anim && model.rig) {
    try { animator = Anim.createAnimator(model); }
    catch (e) { console.warn('[assets] createAnimator failed', id, e); }
  }
  return { model, animator };
}

export function makeBuildingVisual(id, teamColor) {
  if (Models) {
    try { return Models.buildBuildingModel(id, teamColor); }
    catch (e) { console.warn('[assets] buildBuildingModel failed', id, e); }
  }
  const [w, d] = BUILDING_VISUALS[id].footprint;
  const role = id.split('_')[1];
  const h = { hall: 6, barracks: 4, farm: 2.5, tower: 6 }[role] || 5;
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(w * CELL_SIZE * 0.9, h, d * CELL_SIZE * 0.9), mat(0x8a7a6a));
  m.position.y = h / 2; m.castShadow = m.receiveShadow = true; g.add(m);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.5, d * 0.5), mat(teamColor));
  flag.position.y = h + 0.25; g.add(flag);
  g.userData = { footprint: [w, d], height: h, buildingTypeId: id };
  return g;
}

// Arena structures (core, fountain, shop). The modeler's `buildArenaModel(id, teamColor)` when present, else
// a clearly labelled FALLBACK: tall faction-coloured obelisk (core), ring basin (fountain), box stall (shop).
export function makeArenaVisual(id, teamColor, size = 4) {
  if (Models?.buildArenaModel) {
    try { const m = Models.buildArenaModel(id, teamColor); if (m) return m; }
    catch (e) { console.warn('[assets] buildArenaModel failed', id, e); }
  }
  const g = new THREE.Group();
  const emis = (c, k) => { const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.4 }); return m; };
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  let height = 4;
  if (id.endsWith('_core')) {            // FALLBACK core: obelisk on a stepped dais
    add(new THREE.CylinderGeometry(3.0, 3.3, 0.5, 8), mat(0x6e6a64), 0, 0.25, 0);
    add(new THREE.CylinderGeometry(2.2, 2.5, 0.5, 8), mat(0x85807a), 0, 0.75, 0);
    add(new THREE.CylinderGeometry(0.55, 1.35, 8.5, 4), mat(teamColor ?? 0x888888), 0, 5.0, 0).rotation.y = Math.PI / 4;
    add(new THREE.OctahedronGeometry(0.9), emis(teamColor ?? 0xffffff, 1.6), 0, 9.8, 0).scale.y = 1.6;
    height = 11;
  } else if (id === 'fountain') {       // FALLBACK fountain: ring basin with glowing water
    add(new THREE.TorusGeometry(2.1, 0.38, 8, 20), mat(0x8a867e), 0, 0.5, 0).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(2.0, 2.0, 0.6, 20), mat(0x6e6a64), 0, 0.2, 0);
    const water = add(new THREE.CylinderGeometry(1.85, 1.85, 0.1, 20), emis(teamColor ?? 0x40a0ff, 1.1), 0, 0.55, 0); water.castShadow = false;
    add(new THREE.CylinderGeometry(0.22, 0.32, 1.7, 8), mat(0x9a968e), 0, 1.3, 0);
    height = 2.4;
  } else {                                // FALLBACK shop: box stall with a striped roof
    add(new THREE.BoxGeometry(2.4, 1.0, 1.7), mat(0x7a5a38), 0, 0.5, 0);
    for (const sx of [-1.1, 1.1]) for (const sz of [-0.75, 0.75]) add(new THREE.CylinderGeometry(0.08, 0.08, 2.3, 5), mat(0x5a3d22), sx, 1.15, sz);
    add(new THREE.BoxGeometry(2.8, 0.14, 2.1), mat(teamColor ?? 0xc8a050), 0, 2.35, 0).rotation.z = 0.06;
    add(new THREE.BoxGeometry(0.5, 0.45, 0.5), mat(0x8a6a40), 1.4, 0.22, 0.6);
    add(new THREE.SphereGeometry(0.16, 8, 6), emis(0xffd070, 1.4), -1.05, 1.9, 0.78);
    height = 2.6;
  }
  g.userData = { footprint: [size, size], height, fallback: true, arenaId: id };
  return g;
}

export function makePropVisual(id, seed) {
  if (Models) {
    try { return Models.buildPropModel(id, seed); }
    catch (e) { console.warn('[assets] buildPropModel failed', id, e); }
  }
  const g = new THREE.Group();
  const [w, d] = PROP_VISUALS[id].footprint;
  if (id === 'tree') {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.6, 2.6, 6), mat(0x2f6b2f)); t.position.y = 1.8; t.castShadow = true; g.add(t);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.6, 5), mat(0x5a3a1a)); s.position.y = 0.3; g.add(s);
  } else if (id === 'goldmine') {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4), mat(0x8a7a50)); m.position.y = 0.6; m.castShadow = true; g.add(m);
    const gold = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), mat(0xffd700)); gold.position.set(0, 1.9, 0); g.add(gold);
  } else {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5), mat(0x777777)); r.position.y = 0.3; g.add(r);
  }
  g.userData = { footprint: [w, d], height: 2 };
  return g;
}

export function makeProjectileVisual(kind) {
  if (Models) {
    try { return Models.buildProjectileModel(kind); }
    catch (e) { console.warn('[assets] buildProjectileModel failed', kind, e); }
  }
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.8), mat(kind === 'bolt' ? 0x66ff99 : 0xdddddd));
  return m;
}

// Ground pickup for an item: the modeler's model, else a glowing gem in the item colour.
export function makeItemVisual(itemId) {
  if (Models?.buildItemModel) {
    try { return Models.buildItemModel(itemId); }
    catch (e) { console.warn('[assets] buildItemModel failed', itemId, e); }
  }
  const c = (ITEM_VISUALS[itemId] || ITEM_VISUALS_P8[itemId])?.color ?? 0xffffff;
  const g = new THREE.Group();
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, flatShading: false, roughness: 0.3 }));
  gem.position.y = 0.3; gem.scale.y = 1.4; gem.castShadow = true; g.add(gem);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.6, depthWrite: false }));
  ring.position.y = 0.04; g.add(ring);
  return g;
}

export function disposeVisual(obj) {
  if (Models?.disposeModel) { try { Models.disposeModel(obj); return; } catch { /* ignore */ } }
}
