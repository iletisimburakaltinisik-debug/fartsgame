// Art direction module (owner: art director). See docs/ART_BIBLE.md.
// Node-safe: no DOM access at import time or inside setupScene.
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Palettes (vivid). All colours are 0xRRGGBB numbers.
// ---------------------------------------------------------------------------
export const PALETTES = {
  human: {
    primary: 0xe8eef8,   // white-silver tabards / stone
    secondary: 0x2f6fe0, // royal blue cloth
    accent: 0xffc83a,    // gold trim
    skin: 0xf2b88a,
    metal: 0xc9d4e6,     // bright steel
    wood: 0x9a6a3a,
    cloth: 0x3a78e8,
    glow: 0xffa030,      // fire magic orange
    leather: 0x9b5f2c,
    roof: 0x2b6fd8,      // blue slate roofs
    stone: 0xdcd6c8,
    hair: 0xe0a030,
  },
  orc: {
    primary: 0xc8421f,   // war-paint red-orange
    secondary: 0x6a4126, // leather brown
    accent: 0xffd23a,    // yellow bone/teeth/gold
    skin: 0x5fc02a,      // bright orc green
    skinDark: 0x3f8f1c,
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
    accent: 0x58ffb0,    // ghost green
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
    moss: 0x62b83a,
    hair: 0x3a2412,
  },
};

// Saturated team colours: blue, red, green, yellow (replace contract TEAM_COLORS).
export const TEAM_COLORS_VIVID = [0x1f6bff, 0xff2a2a, 0x22d040, 0xffd014, 0xb040ff, 0x20e0e0, 0xff7a10, 0xff5ac8];

// ---------------------------------------------------------------------------
// Terrain: colours per elevation band. Level 0 low, 1 mid plateau, 2 high.
// ---------------------------------------------------------------------------
export const TERRAIN = {
  grassLow: 0x4fc23a,     // level 0 lush green
  grassMid: 0x7ad838,     // level 1 bright lime
  grassHigh: 0x90dc3c,    // level 2 sunlit spring green (never beige)
  grassDark: 0x2f9a30,    // patches / shaded low areas
  levels: [
    { grass: 0x3fb83a, grassAlt: 0x2fa034, cliff: 0x70483a, rim: 0x9cdc5a },
    { grass: 0x7ad838, grassAlt: 0x62c434, cliff: 0x6a4432, rim: 0xc8f070 },
    { grass: 0x90dc3c, grassAlt: 0x8ed036, cliff: 0x5e3c30, rim: 0xd4f878 },
  ],
  dirt: 0x8fa23a,         // trampled meadow yard (olive-lime), NOT tan: bases stay green
  dirtDark: 0x6a7a28,
  road: 0xd2a45a,
  sand: 0xf0d080,
  cliff: 0x5a3a30,        // dark warm rock face
  cliffDark: 0x3f2a28,    // base of cliff (shadowed)
  cliffTop: 0xa88a60,     // lighter rim stone
  ramp: 0x7a3e1e,         // worn earthy path: warm brown; the 25% grass lerp adds the green, sun warms it (was c8944a pale sand)
  water: 0x22a8ff,
  waterDeep: 0x1560c8,
  waterFoam: 0xd8f4ff,
  snow: 0xf4faff,
  forestFloor: 0x24742c,
  treeLeaf: [0x2faa3a, 0x1f8a38, 0x6ac83a, 0x3a9a50],
  treeTrunk: 0x7a4a24,
  rock: 0x9a96a8,
  goldOre: 0xffcc20,
  blight: 0x6a3a9a,       // undead corrupted ground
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
// Materials
// ---------------------------------------------------------------------------
const KINDS = {
  matte: { roughness: 0.85, metalness: 0.0 },
  metal: { roughness: 0.32, metalness: 0.75 },
  cloth: { roughness: 0.95, metalness: 0.0 },
  skin:  { roughness: 0.7,  metalness: 0.0 },
  glow:  { roughness: 0.4,  metalness: 0.0, emissive: 1.0 },
  bone:  { roughness: 0.6,  metalness: 0.0, emissive: 0.12 },
  stone: { roughness: 0.95, metalness: 0.0 },
  wood:  { roughness: 0.9,  metalness: 0.0 },
};
const matCache = new Map();

export function makeMaterial(color, kind = 'matte') {
  const key = `${color}|${kind}`;
  let m = matCache.get(key);
  if (m) return m;
  const k = KINDS[kind] || KINDS.matte;
  m = new THREE.MeshStandardMaterial({ color, roughness: k.roughness, metalness: k.metalness, flatShading: true });
  if (k.emissive) { m.emissive = new THREE.Color(color); m.emissiveIntensity = k.emissive; }
  m.userData.shared = true;
  m.userData.kind = kind;
  matCache.set(key, m);
  return m;
}

// ---------------------------------------------------------------------------
// Lighting values (also documented in ART_BIBLE.md)
// ---------------------------------------------------------------------------
export const LIGHTING = {
  exposure: 1.0,
  sun: { color: 0xffe2a8, intensity: 2.8, dir: [-0.55, 1.0, 0.45] },  // warm, from front-left
  hemi: { sky: 0x8cc8ff, ground: 0xd8a860, intensity: 1.15 },
  fog: { color: 0xbfe2ff, near: 90, far: 330 },
  shadowTint: 0x5a50a0,
  sky: { top: 0x2f86ee, mid: 0x7cc4ff, horizon: 0xdff2ff, ground: 0xb8d8a0 },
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
  if (renderer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LIGHTING.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    if (renderer.shadowMap) {
      renderer.shadowMap.enabled = high;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
  const range = opts.shadowRange ?? 48;
  sun.castShadow = high;
  const size = opts.shadowSize ?? (high ? 2048 : 1024);
  sun.shadow.mapSize.set(size, size);
  const sc = sun.shadow.camera;
  sc.left = -range; sc.right = range; sc.top = range; sc.bottom = -range; sc.near = 1; sc.far = dist * 2.6;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  sun.position.copy(dir).multiplyScalar(dist);
  scene.add(sun); scene.add(sun.target);

  // Warm bounce from the opposite side, no shadows: lifts shaded faces towards purple-blue.
  const fill = new THREE.DirectionalLight(L.shadowTint, 0.55);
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
  return { sun, hemi, fill, sky, update };
}
