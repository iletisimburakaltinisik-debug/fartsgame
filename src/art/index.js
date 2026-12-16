// Art direction module (owner: art director). See docs/ART_BIBLE.md.
// Node-safe: no DOM access at import time or inside setupScene.
import * as THREE from 'three';
import { getTexture } from './textures.js';
export { getTexture, TEXTURE_KINDS } from './textures.js';
export { createAtmosphere, ATMOSPHERE } from './atmosphere.js';
export { createDayNight, registerNightGlow, applyNightGlow, DAYNIGHT_KEYS } from './daynight.js';

// ---------------------------------------------------------------------------
// Palettes (vivid). All colours are 0xRRGGBB numbers.
// ---------------------------------------------------------------------------
export const PALETTES = {
  human: {
    primary: 0xe8eef8,   // white-silver tabards / stone
    secondary: 0x2c66d4, // royal blue cloth
    accent: 0xf5be34,    // gold trim
    skin: 0xf2b88a,
    metal: 0xc9d4e6,     // bright steel
    wood: 0x9a6a3a,
    cloth: 0x346fdc,
    glow: 0xffa030,      // fire magic orange
    leather: 0x9b5f2c,
    roof: 0x2860c4,      // blue slate roofs
    stone: 0xd8d0be,
    hair: 0xdc9a2c,
  },
  orc: {
    primary: 0xc03c1c,   // war-paint red-orange
    secondary: 0x6a4126, // leather brown
    accent: 0xffd23a,    // yellow bone/teeth/gold
    skin: 0x58b030,      // orc green (a touch deeper, less neon)
    skinDark: 0x3a8222,
    metal: 0x8e8a96,     // dull iron
    wood: 0x8a5528,
    cloth: 0xd2552a,
    glow: 0x45c8ff,      // shaman spirit blue
    leather: 0x7a4a24,
    roof: 0x9a3a1c,
    stone: 0x9b8a72,
    hair: 0x24180f,
    tusk: 0xfff0c8,
  },
  undead: {
    primary: 0x7a2fd0,   // deep vivid purple
    secondary: 0x2a1850, // midnight violet
    accent: 0x4cf0b0,    // ghost green
    skin: 0xf2eed6,      // bone ivory
    metal: 0x7d8296,
    wood: 0x4a3a52,
    cloth: 0x5a2aa8,
    glow: 0x5dffa8,
    leather: 0x3a2a48,
    roof: 0x3a1c70,
    stone: 0x4a4560,
    hair: 0x1a1030,
    boneDark: 0xc8c0a0,
  },
  neutral: {
    primary: 0xd9822b,   // wild orange
    secondary: 0x7a4a2a, // earthy brown
    accent: 0xffe14a,
    skin: 0xd8a070,
    metal: 0x9a9aa6,
    wood: 0x80522a,
    cloth: 0xb8742e,
    glow: 0xff6a2a,
    leather: 0x6a4020,
    roof: 0x7a4a2a,
    stone: 0x8a8f86,
    moss: 0x4a9a3a,
    hair: 0x3a2412,
  },
};

// Saturated team colours: blue, red, green, yellow (replace contract TEAM_COLORS).
export const TEAM_COLORS_VIVID = [0x1f6bff, 0xff2a2a, 0x22d040, 0xffd014, 0xb040ff, 0x20e0e0, 0xff7a10, 0xff5ac8];

// ---------------------------------------------------------------------------
// Terrain: colours per elevation band. Level 0 low, 1 mid plateau, 2 high.
// ---------------------------------------------------------------------------
export const TERRAIN = {
  // Phase 7: deep jewel-tone foliage (hue 120-100 deg, lightness 0.25-0.40), never neon lime.
  grassLow: 0x1a6642,     // level 0 emerald meadow
  grassMid: 0x288042,     // level 1 warm leaf green
  grassHigh: 0x3e8c40,    // level 2 sunlit olive-gold green (never beige, never lime)
  grassDark: 0x124c38,    // patches / shaded low areas (teal-leaning)
  levels: [
    { grass: 0x1a6642, grassAlt: 0x145440, cliff: 0x7a4a36, rim: 0xd2b46c },
    { grass: 0x288042, grassAlt: 0x20703c, cliff: 0x74432f, rim: 0xe0c47a },
    { grass: 0x3e8c40, grassAlt: 0x347c3c, cliff: 0x683e2e, rim: 0xecd28a },
  ],
  dirt: 0x9a7038,         // trampled yard: earthy saturated ochre-brown, bases read as worn ground
  dirtDark: 0x6e4a24,
  road: 0xc89050,
  sand: 0xf0d08a,
  cliff: 0x6a4030,        // saturated warm rock face
  cliffDark: 0x3c2430,    // base of cliff (violet-leaning shadow)
  cliffTop: 0xc09a62,     // lighter golden rim stone
  ramp: 0x8a4c24,         // worn earthy path
  water: 0x1fa4c8,
  waterDeep: 0x14609e,
  waterFoam: 0xd8f4ff,
  snow: 0xf4faff,
  forestFloor: 0x1a5a32,
  // Phase 7b canopy: jewel greens + teal-blue-greens, a few autumn-gold accents (<= 1 in 8).
  // scenery.js normalises each entry to max channel 1 and lerps 0.8 to white, so red stays >= 0.2:
  // the entries below are chosen with R near 0 to keep the canopy saturated, not mint.
  treeLeaf: [
    0x0e7a46, // emerald jewel
    0x0a7060, // deep teal-jade
    0x12843e, // jewel green
    0x0b6e78, // teal-blue-green
    0x178a52, // bright emerald
    0x0d6a5a, // dark spruce teal
    0xc8962a, // autumn-gold accent (rare)
    0x16783c, // forest emerald
  ],
  treeLeafShadow: 0x0a3a34,   // canopy underside / inner shade (deep teal, for art-side material tints)
  treeTrunk: 0x7a4426,
  rock: 0x9c94a4,
  goldOre: 0xffcc20,
  blight: 0x5c3490,       // undead corrupted ground
  heightTint: 0.04,       // vertex-colour lightening per metre of height (0..1 scale per 2 m)
  rimWidth: 0.35,         // metres of light rim along cliff top edge
};

// ---------------------------------------------------------------------------
// HUD theme: CSS variables (apply with applyUITheme in the browser).
// ---------------------------------------------------------------------------
export const UI_THEME = {
  '--gold': '#ffd54a',
  '--gold2': '#d8982a',
  '--wood1': '#3a2412',
  '--wood2': '#5a3a1e',
  '--stone': '#34323c',
  '--line': '#c08a3a',
  '--panel-top': '#6a4a2a',
  '--panel-bottom': '#2c1d10',
  '--text': '#fff3d0',
  '--text-dim': '#efe0b4',
  '--hp-high': '#3cdc3c',
  '--hp-mid': '#ffd020',
  '--hp-low': '#ff3030',
  '--mana': '#3a9aff',
  '--xp': '#c060ff',
  '--good': '#4cff6a',
  '--bad': '#ff4a4a',
  '--wood-res': '#6ad040',
  '--gold-res': '#ffd54a',
  '--food-res': '#ff9a3a',
  '--human': '#3a7aff',
  '--orc': '#ff5a20',
  '--undead': '#9a4aff',
  '--neutral': '#e0902a',
  '--hero-glow': '#ffe070',
  '--font': "'Trebuchet MS', 'Segoe UI', Georgia, serif",
};

export function applyUITheme(root) {   // browser only
  for (const [k, v] of Object.entries(UI_THEME)) root.style.setProperty(k, v);
}

// ---------------------------------------------------------------------------
// Materials (Phase 6: smooth, textured)
// ---------------------------------------------------------------------------
// map: texture kind used for colour/normal/roughness (null = untextured).
// physical: MeshPhysicalMaterial with clearcoat (metal, gems, polished armour).
const KINDS = {
  matte:   { roughness: 0.85, metalness: 0.0,  map: 'noise',   bump: 0.35 },
  metal:   { roughness: 0.34, metalness: 0.85, map: 'metal',   bump: 0.5, physical: { clearcoat: 0.35, clearcoatRoughness: 0.28 } },
  cloth:   { roughness: 0.95, metalness: 0.0,  map: 'fabric',  bump: 0.55, sheen: 0.4 },
  leather: { roughness: 0.62, metalness: 0.0,  map: 'leather', bump: 0.9 },
  skin:    { roughness: 0.62, metalness: 0.0,  map: 'skin',    bump: 0.5, sheen: 0.25 },
  glow:    { roughness: 0.4,  metalness: 0.0,  map: null,      emissive: 2.2 },   // >1 so bloom (threshold ~1.35) catches it
  bone:    { roughness: 0.6,  metalness: 0.0,  map: 'bone',    bump: 0.7, emissive: 0.1 },
  stone:   { roughness: 0.92, metalness: 0.0,  map: 'stone',   bump: 1.0 },
  wood:    { roughness: 0.82, metalness: 0.0,  map: 'wood',    bump: 0.8 },
  fur:     { roughness: 0.92, metalness: 0.0,  map: 'fur',     bump: 0.2 },   // soft short fur: normalScale capped below (FUR_NORMAL_MAX)
  bark:    { roughness: 0.95, metalness: 0.0,  map: 'bark',    bump: 1.1 },
  grass:   { roughness: 0.9,  metalness: 0.0,  map: 'grass',   bump: 0.4 },
  dirt:    { roughness: 0.96, metalness: 0.0,  map: 'dirt',    bump: 0.8 },
  rock:    { roughness: 0.9,  metalness: 0.0,  map: 'rock',    bump: 1.2 },
  gem:     { roughness: 0.12, metalness: 0.0,  map: null,      emissive: 0.6, physical: { clearcoat: 1.0, clearcoatRoughness: 0.05 } },
};
const matCache = new Map();
const FUR_NORMAL_MAX = 0.25;   // fur normalScale ceiling (art bible: 0.15-0.25)

/**
 * makeMaterial(color, kind = 'matte', opts?) -> cached smooth material.
 * opts: { repeat: n | [u, v] (texture tiling; world-scale detail), emissive: intensity (colour = base colour)
 *         or { color, intensity }, roughness, metalness, normalScale, textured: false, side, transparent, opacity }
 * Models without UVs still work (the maps are near-neutral multipliers).
 */
export function makeMaterial(color, kind = 'matte', opts = {}) {
  const key = `${color}|${kind}|${Object.keys(opts).length ? JSON.stringify(opts) : ''}`;
  let m = matCache.get(key);
  if (m) return m;
  const k = KINDS[kind] || KINDS.matte;
  const params = {
    color,
    roughness: opts.roughness ?? k.roughness,
    metalness: opts.metalness ?? k.metalness,
    flatShading: false,
  };
  if (opts.side !== undefined) params.side = opts.side;
  if (opts.transparent) { params.transparent = true; params.opacity = opts.opacity ?? 1; }
  const physical = !!k.physical;
  if (physical) Object.assign(params, k.physical);
  if (k.sheen && !physical) { /* sheen only exists on Physical: use it for cloth/skin */ }
  const usePhysical = physical || !!k.sheen;
  m = usePhysical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
  if (k.sheen) { m.sheen = k.sheen; m.sheenRoughness = 0.7; m.sheenColor = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.5); }
  if (k.map && opts.textured !== false) {
    const t = { repeat: opts.repeat };
    m.map = getTexture(k.map, t);
    m.normalMap = getTexture(k.map + '_normal', t);
    let ns = opts.normalScale ?? k.bump ?? 0.6;
    if (kind === 'fur') ns = Math.min(ns, FUR_NORMAL_MAX);   // callers pass 0.3-0.5: fur must stay soft, never pebbly
    m.normalScale = new THREE.Vector2(1, 1).multiplyScalar(ns);
    m.roughnessMap = getTexture(k.map + '_rough', t);
  }
  let em = opts.emissive ?? k.emissive;
  if (em && kind === 'glow' && opts.emissive === undefined) {
    // Pale glow colours blow out to white spikes under bloom: cap intensity by lightness so the hue survives.
    const hsl = {}; new THREE.Color(color).getHSL(hsl);
    em = k.emissive * (hsl.l > 0.7 ? 0.55 : hsl.l > 0.55 ? 0.8 : 1);
  }
  if (em) {
    const ec = typeof em === 'object' ? em.color : color;
    m.emissive = new THREE.Color(ec);
    m.emissiveIntensity = typeof em === 'object' ? (em.intensity ?? 1) : em;
  }
  m.userData.shared = true;
  m.userData.kind = kind;
  matCache.set(key, m);
  return m;
}

export const MATERIAL_KINDS = Object.keys(KINDS);

// ---------------------------------------------------------------------------
// Lighting values (also documented in ART_BIBLE.md)
// ---------------------------------------------------------------------------
export const LIGHTING = {
  exposure: 1.0,
  sun: { color: 0xffe0aa, intensity: 2.7, dir: [-0.55, 1.0, 0.45] },  // warm golden key, from front-left
  hemi: { sky: 0x86acea, ground: 0xc09a68, intensity: 1.2 },          // cool sky fill, warm earth bounce
  fog: { color: 0xc6d6de, near: 110, far: 360 },                      // pale teal haze (matches sky horizon)
  shadowTint: 0x5a5ab8,                                                // violet-teal fill: shadows are never black
  fillIntensity: 0.7,
  sky: { top: 0x3a76cc, mid: 0x82b0de, horizon: 0xc6d6de, ground: 0xa8b8a0 },
};

function makeSky(radius) {
  const geo = new THREE.SphereGeometry(radius, 24, 16);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const S = LIGHTING.sky, c = new THREE.Color(), a = new THREE.Color(), b = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / radius;       // -1..1
    if (h >= 0) {
      const t = Math.pow(h, 0.6);
      if (t < 0.45) { a.setHex(S.horizon); b.setHex(S.mid); c.lerpColors(a, b, t / 0.45); }
      else { a.setHex(S.mid); b.setHex(S.top); c.lerpColors(a, b, (t - 0.45) / 0.55); }
    } else { a.setHex(S.horizon); b.setHex(S.ground); c.lerpColors(a, b, Math.min(1, -h * 4)); }
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sky'; mesh.renderOrder = -10; mesh.frustumCulled = false;
  return mesh;
}

/**
 * setupScene(scene, renderer, { quality: 'high'|'low', shadowSize, shadowRange })
 * -> { sun, hemi, sky, update(target) }
 */
export function setupScene(scene, renderer, opts = {}) {
  const quality = opts.quality || 'high';
  const high = quality === 'high';
  const shadows = opts.shadows !== false;   // Review 4: every quality level keeps shadows (low = smaller, harder map)
  if (renderer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LIGHTING.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    if (renderer.shadowMap) {
      renderer.shadowMap.enabled = shadows;
      renderer.shadowMap.type = high ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    }
  }
  const L = LIGHTING;
  scene.background = new THREE.Color(L.fog.color);
  scene.fog = new THREE.Fog(L.fog.color, L.fog.near, L.fog.far);

  const hemi = new THREE.HemisphereLight(L.hemi.sky, L.hemi.ground, L.hemi.intensity);
  hemi.name = 'hemi';
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(L.sun.color, L.sun.intensity);
  sun.name = 'sun';
  const dir = new THREE.Vector3(...L.sun.dir).normalize();
  const dist = 90;
  const range = opts.shadowRange ?? (high ? 48 : 36);
  sun.castShadow = shadows;
  const size = opts.shadowSize ?? (high ? 2048 : quality === 'medium' ? 1536 : 1024);
  sun.shadow.mapSize.set(size, size);
  const sc = sun.shadow.camera;
  sc.left = -range; sc.right = range; sc.top = range; sc.bottom = -range; sc.near = 1; sc.far = dist * 2.6;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  sun.position.copy(dir).multiplyScalar(dist);
  scene.add(sun); scene.add(sun.target);

  // Warm bounce from the opposite side, no shadows: lifts shaded faces towards purple-blue.
  const fill = new THREE.DirectionalLight(L.shadowTint, L.fillIntensity);
  fill.name = 'fill'; fill.position.set(-dir.x, 0.4, -dir.z).multiplyScalar(60);
  scene.add(fill);

  const sky = makeSky(600);
  scene.add(sky);

  const snap = 4; // snap shadow camera to texel-ish grid to avoid shimmering
  function update(target) {
    if (!target) return;
    const tx = Math.round(target.x / snap) * snap, tz = Math.round(target.z / snap) * snap, ty = target.y || 0;
    sun.target.position.set(tx, ty, tz);
    sun.position.set(tx + dir.x * dist, ty + dir.y * dist, tz + dir.z * dist);
    sun.target.updateMatrixWorld();
    sky.position.set(target.x, 0, target.z);
  }
  update({ x: 0, y: 0, z: 0 });
  // `dir` (unit vector target -> light) and `dist` are shared with createDayNight, which rewrites `dir` every frame.
  return { sun, hemi, fill, sky, update, dir, dist, quality };
}
