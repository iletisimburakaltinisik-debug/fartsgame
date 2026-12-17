// External (CC0 KayKit) characters, browser only. Nothing here runs at import time, so Node checks
// can import this module; the loaders touch fetch/canvas only inside the async functions.
//
// buildOrcWarrior() derives the Bannerfall orc from KayKit's Barbarian.glb:
//   1. recoloured palette texture (skin -> orc green, trim/cloth swatches -> team colour), nearest filtered
//   2. stocky proportions by scaling bones in the bind pose with parent-scale compensation (see applyBoneScales)
//   3. ivory tusks on the head bone and the 2-handed prop axe in handslot.r
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { PALETTES } from '../art/index.js';

// Literal new URL(...) calls so vite bundles (and hashes) every file in `vite build`.
const KAYKIT_URLS = {
  Barbarian: new URL('../../assets/models/kaykit/adventurers/Barbarian.glb', import.meta.url).href,
  Knight: new URL('../../assets/models/kaykit/adventurers/Knight.glb', import.meta.url).href,
  Mage: new URL('../../assets/models/kaykit/adventurers/Mage.glb', import.meta.url).href,
  Rogue: new URL('../../assets/models/kaykit/adventurers/Rogue.glb', import.meta.url).href,
  Skeleton_Warrior: new URL('../../assets/models/kaykit/skeletons/Skeleton_Warrior.glb', import.meta.url).href,
  Skeleton_Mage: new URL('../../assets/models/kaykit/skeletons/Skeleton_Mage.glb', import.meta.url).href,
  Skeleton_Minion: new URL('../../assets/models/kaykit/skeletons/Skeleton_Minion.glb', import.meta.url).href,
  Skeleton_Rogue: new URL('../../assets/models/kaykit/skeletons/Skeleton_Rogue.glb', import.meta.url).href,
};
const AXE_URL = new URL('../../assets/models/kaykit/adventurers/props/axe_2handed.gltf', import.meta.url).href;
// Files a .gltf references by relative path; the loader's URL modifier swaps them for bundled URLs.
const GLTF_SIDE_FILES = {
  'axe_2handed.bin': new URL('../../assets/models/kaykit/adventurers/props/axe_2handed.bin', import.meta.url).href,
  'barbarian_texture.png': new URL('../../assets/models/kaykit/adventurers/barbarian_texture.png', import.meta.url).href,
};

export const KAYKIT_NAMES = Object.keys(KAYKIT_URLS);

const gltfCache = new Map();

function loadGLTF(url, manager, resourcePath) {
  const loader = new GLTFLoader(manager);
  if (resourcePath !== undefined) loader.setResourcePath(resourcePath);   // vite may inline the .gltf as a data: URL
  return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
}

/** Loads (once) and returns { scene: SkeletonUtils clone, animations: shared clip array, gltf }. */
export async function loadKayKit(name) {
  const url = KAYKIT_URLS[name];
  if (!url) throw new Error(`loadKayKit: unknown model "${name}" (have ${KAYKIT_NAMES.join(', ')})`);
  if (!gltfCache.has(name)) gltfCache.set(name, loadGLTF(url));
  const gltf = await gltfCache.get(name);
  return { scene: cloneSkinned(gltf.scene), animations: gltf.animations, gltf };
}

async function loadAxeProp() {
  if (!gltfCache.has('prop:axe_2handed')) {
    const mgr = new THREE.LoadingManager();
    mgr.setURLModifier((u) => {
      const base = u.split('?')[0].split('/').pop();
      return GLTF_SIDE_FILES[base] || u;
    });
    gltfCache.set('prop:axe_2handed', loadGLTF(AXE_URL, mgr, '/'));
  }
  return cloneSkinned((await gltfCache.get('prop:axe_2handed')).scene);
}

// ------------------------------------------------------------------ palette texture recolour

// The KayKit palette is an 8 x 4 grid of vertical gradient swatches (each 128 x 256 px).
// Cells used by Barbarian.glb (col,row): skin = 0,0 (face) and 6,0 (torso/arms); hair/beard = 1,0;
// cloth/trim blue = 0,1 and 1,1; white fur = 2,1.
const SWATCH_W = 128, SWATCH_H = 256;
const textureCache = new Map();

function recolourCell(data, size, cx, cy, rgb) {
  const x0 = cx * SWATCH_W, y0 = cy * SWATCH_H;
  let sum = 0, n = 0;
  for (let y = y0; y < y0 + SWATCH_H; y++) for (let x = x0; x < x0 + SWATCH_W; x++) {
    const i = (y * size + x) * 4; sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; n++;
  }
  const mean = sum / n || 1;
  for (let y = y0; y < y0 + SWATCH_H; y++) for (let x = x0; x < x0 + SWATCH_W; x++) {
    const i = (y * size + x) * 4;
    const l = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / mean;  // keeps the swatch gradient/bevel
    data[i] = Math.min(255, rgb[0] * l); data[i + 1] = Math.min(255, rgb[1] * l); data[i + 2] = Math.min(255, rgb[2] * l);
  }
}

const rgbOf = (hex) => { const c = new THREE.Color(hex); return [c.r * 255, c.g * 255, c.b * 255]; };

/** Recoloured copy of the Barbarian palette: skin -> PALETTES.orc skin, trim swatches -> teamColor. */
export function makeOrcTexture(sourceImage, teamColor) {
  const key = new THREE.Color(teamColor).getHex();
  if (textureCache.has(key)) return textureCache.get(key);
  const size = sourceImage.width || 1024;
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(sourceImage, 0, 0, size, size);
  const img = g.getImageData(0, 0, size, size);
  const orc = PALETTES.orc;
  // lit textures read ~35% darker than the swatch value, so lift the greens a little
  const skin = new THREE.Color(orc.skin).multiplyScalar(1.3), dark = new THREE.Color(orc.skinDark).multiplyScalar(1.3);
  const body = skin.clone().lerp(dark, 0.2);
  const team = new THREE.Color(teamColor);
  const trim = team.clone().multiplyScalar(0.8);
  const cells = [
    [0, 0, skin], [6, 0, body],               // skin (face / torso+arms)
    [0, 1, team], [1, 1, trim],               // cloth + trim -> team colour
    [1, 0, dark],                             // beard/brows -> heavy dark-green jaw + brow ridge
    [3, 1, new THREE.Color(0xd2ced6)],        // axe blade: rusty iron
    [2, 1, new THREE.Color(orc.tusk)],        // white fur trim -> bone ivory
    [7, 0, new THREE.Color(orc.leather)], [7, 1, new THREE.Color(orc.secondary)], [7, 2, body],   // 7,2 = gloves -> bare green fists
  ];
  for (const [cx, cy, c] of cells) recolourCell(img.data, size, cx, cy, [c.r * 255, c.g * 255, c.b * 255]);
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false;                          // glTF UV convention
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

// ------------------------------------------------------------------ bone scaling

// Desired scale of each bone, ABSOLUTE (what the bone's mesh ends up scaled by, in the bone's own axes,
// regardless of what its parents are scaled by). Bone +Y runs along the bone. `world` entries are given
// in world axes (x = left/right, z = front/back) and projected into the bone frame.
const BONE_SCALE = {
  hips:        { world: [1.2, 1, 1.2] },
  spine:       { world: [1.22, 1, 1.22] },
  chest:       { world: [1.25, 1, 1.25] },
  head:        0.8,
  upperarm:    [1.4, 1.3, 1.4],
  lowerarm:    [1.5, 1.4, 1.5],
  wrist:       1.45,
  hand:        1.5,
  handslot:    1.25,                           // the axe grows with it
  upperleg:    [1.12, 0.88, 1.12],
  lowerleg:    [1.12, 0.88, 1.12],
  foot:        [1.15, 1, 1.15],
  toes:        [1.15, 1, 1.15],
};

const keyOf = (bone) => bone.name.replace(/[._]?[lr]$/i, '').replace(/\.$/, '');
const m3FromQuat = (q) => new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
const mul3 = (a, b) => new THREE.Matrix3().multiplyMatrices(a, b);
const inv3 = (a) => a.clone().invert();

/**
 * Scales bones in the bind pose. Bone scale is inherited down the chain (chest 1.25 would also fatten the
 * head), so for each bone we solve its local scale S such that the accumulated world matrix is exactly
 *   Lc = Lp * R * S  =  Rw * D        (Rw = scale-free world rotation, D = desired scale above)
 *   =>  S = R^-1 * Lp^-1 * Rp * R * D     (only its diagonal is representable as a bone scale)
 * Local translations are left alone, so parent scale lengthens limbs/shoulders naturally, and every
 * animation (rotations) plays unchanged on top of the new bind pose. Returns the bones' final scales.
 */
function applyBoneScales(rootBone) {
  const walk = (bone, Rp, Lp) => {
    const R = m3FromQuat(bone.quaternion);
    const Rw = mul3(Rp, R);
    const key = keyOf(bone);
    const spec = BONE_SCALE[key];
    let s = [1, 1, 1];
    if (spec) {
      let D;
      if (typeof spec === 'number') D = [spec, spec, spec];
      else if (Array.isArray(spec)) D = spec;
      else {
        const e = Rw.elements, w = spec.world;           // column-major: axis i = e[3i..3i+2]
        D = [0, 1, 2].map((i) => e[3 * i] ** 2 * w[0] + e[3 * i + 1] ** 2 * w[1] + e[3 * i + 2] ** 2 * w[2]);
      }
      const M = mul3(mul3(inv3(R), inv3(Lp)), mul3(Rp, R));
      s = [0, 1, 2].map((i) => M.elements[4 * i] * D[i]);  // diagonal of M * diag(D)
    }
    bone.scale.set(s[0], s[1], s[2]);
    const Lc = mul3(mul3(Lp, R), new THREE.Matrix3().set(s[0], 0, 0, 0, s[1], 0, 0, 0, s[2]));
    for (const c of bone.children) if (c.isBone) walk(c, Rw, Lc);
  };
  walk(rootBone, new THREE.Matrix3(), new THREE.Matrix3());
}

// ------------------------------------------------------------------ orc warrior

const HIDE_BASE = ['Barbarian_Round_Shield', '1H_Axe_Offhand', '1H_Axe', '2H_Axe', 'Mug', 'Barbarian_Cape'];
const sane = (n) => THREE.PropertyBinding.sanitizeNodeName(n);

function makeTusks(headMesh, headBone) {
  // Placement from the head mesh's bind-pose bounds (mesh space == world space at bind): +Z is forward.
  const geo = headMesh.geometry; geo.computeBoundingBox();
  const b = geo.boundingBox, H = b.max.y - b.min.y, W = b.max.x - b.min.x;
  const mat = new THREE.MeshStandardMaterial({ color: PALETTES.orc.tusk, roughness: 0.4, metalness: 0 });
  const coneGeo = new THREE.ConeGeometry(0.034, 0.2, 12); coneGeo.translate(0, 0.1, 0);
  const tusks = [];
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(coneGeo, mat);
    m.name = side < 0 ? 'tusk_l' : 'tusk_r';
    m.position.set(side * W * 0.15, b.min.y + H * 0.2, b.max.z - 0.01);
    m.rotation.set(0.35, 0, -side * 0.28);
    m.castShadow = true;
    headBone.attach(m);                   // keeps the world transform -> becomes a child of the head bone
    tusks.push(m);
  }
  return tusks;
}

/**
 * Orc warrior built from KayKit Barbarian. Returns
 *   { root, animations, clips, mixer-ready: new THREE.AnimationMixer(root) plays any clip,
 *     bones, triangles, height, tusks, axe }
 * Browser only (canvas texture). teamColor: hex or THREE.Color. height: metres (default 2.0, brute size).
 */
export async function buildOrcWarrior({ teamColor = 0xc03c1c, height = 2.0, hat = false } = {}) {
  const { scene, animations, gltf } = await loadKayKit('Barbarian');
  const root = new THREE.Group(); root.name = 'orc_warrior';
  root.add(scene);

  const bones = {}; const skinned = [];
  scene.traverse((o) => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh) skinned.push(o); });
  const B = (n) => bones[sane(n)] || bones[n];
  const HIDE = hat ? HIDE_BASE : [...HIDE_BASE, 'Barbarian_Hat'];
  for (const n of HIDE) { const o = scene.getObjectByName(sane(n)); if (o) o.visible = false; }

  // texture / materials
  let srcImage = null;
  gltf.scene.traverse((o) => { if (o.isMesh && !srcImage && o.material?.map) srcImage = o.material.map.image; });
  const mat = new THREE.MeshStandardMaterial({ map: makeOrcTexture(srcImage, teamColor), roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  scene.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });

  // tusks (before bone scaling so the bind pose is still the Barbarian's)
  scene.updateMatrixWorld(true);
  const headMesh = skinned.find((m) => /Head/.test(m.name));
  const tusks = makeTusks(headMesh, B('head'));

  // axe: prop file, same local transform as the embedded 2H_Axe node of the Barbarian
  const slot = B('handslot.r');
  const embedded = gltf.scene.getObjectByName('2H_Axe');
  const axe = await loadAxeProp();
  axe.name = 'orc_axe';
  if (embedded) { axe.position.copy(embedded.position); axe.quaternion.copy(embedded.quaternion); }
  axe.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = true; o.frustumCulled = false; } });
  slot.add(axe);

  // proportions
  const hips = B('hips'), footL = B('foot.l');
  scene.updateMatrixWorld(true);
  const wp = (o) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  const drop0 = wp(hips).y - wp(footL).y;
  applyBoneScales(B('root'));
  scene.updateMatrixWorld(true);
  const dropDelta = (wp(hips).y - wp(footL).y) - drop0;   // negative: legs got shorter
  hips.position.y += dropDelta;
  scene.updateMatrixWorld(true);
  for (const m of skinned) m.skeleton.update();

  // fit height
  const box = new THREE.Box3();
  for (const m of skinned) if (isVisibleChain(m)) { m.computeBoundingBox(); box.union(m.boundingBox); }
  const k = height / (box.max.y - box.min.y);
  root.scale.setScalar(k);
  root.position.y = -box.min.y * k;                       // feet on y = 0 (bind pose)
  const hipsY = hips.name;

  // animations: drop scale tracks (they would reset the bone scales), lower hips by the leg shortening
  const clips = {};
  const out = animations.map((c) => {
    const nc = c.clone();
    nc.tracks = nc.tracks.filter((t) => !t.name.endsWith('.scale'));
    for (const t of nc.tracks) {
      if (t.name === `${hipsY}.position`) for (let i = 1; i < t.values.length; i += 3) t.values[i] += dropDelta;
    }
    clips[nc.name] = nc;
    return nc;
  });

  let triangles = 0;
  root.traverse((o) => { if (o.isMesh && o.visible && o.parent && isVisibleChain(o)) { const g = o.geometry; triangles += (g.index ? g.index.count : g.attributes.position.count) / 3; } });

  return { root, animations: out, clips, bones, triangles: Math.round(triangles), height, tusks, axe, mixer: () => new THREE.AnimationMixer(root) };
}

function isVisibleChain(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
