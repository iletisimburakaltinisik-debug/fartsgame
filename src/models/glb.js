// GLB model loader (modeler). Loads the Blender-built assets in assets/models (see manifest.json) and turns them
// into the same objects the procedural builders return.
//
// FORMAT (verified against all 75 files, see docs/TEAM_NOTES.md):
//  * glTF 2.0, Y-up, metres, +Z forward, origin on the ground at the model centre; same frame as src/rig.
//  * No skins, no animations, no node transforms: every mesh is a flat top-level node in WORLD REST POSE.
//  * Node extras describe each mesh: { bones: "upperArm_L,lowerArm_L", cloth: ''|'tabard'|'cape', group: ''|'rider'|'mount',
//    lod: 'near'|'far', node: '', spin: '', bob: '' }. These are exactly the arguments of rig `skinGeometry(rig, geo, opts)`
//    the game used when it built the original: `bones` = opts.bones (rider bones are WITHOUT the `rider_` prefix, `group`
//    says which skeleton half), `cloth` = opts.cloth, `lod` = near mesh or its low-poly far twin.
//  * The `.001`/`.002` suffixes on node and material names are Blender uniqueness suffixes only (a second mesh of the same
//    bucket on the same bones, or the far-LOD twin). The meaning is in the extras, never in the name.
//  * Materials are surface BUCKETS (extras.bucket: skin, team, leather, metal, bone, wood, cloth, fur, eyes, stone, bark,
//    rock, grass, dirt, gem, glow_RRGGBB[_night]). All colour is baked into COLOR_0 (linear, includes ambient occlusion);
//    `team` meshes carry grey AO only (so they are tinted by the material colour). Texture detail comes from src/art.
//  * Spin/bob extras animate a named node group (arena rings, items, undead farm wisps...).
//
// Everything is async only for I/O: preloadGlb*() fetch + parse, buildGlb*() are synchronous and cached.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { UNIT_VISUALS, BUILDING_VISUALS, ARENA_VISUALS, ITEM_VISUALS, ITEM_VISUALS_P8, CELL_SIZE } from '../contracts.js';
import { skinGeometry } from '../rig/index.js';
import { PALETTES, MATERIAL_KINDS, makeMaterial, registerNightGlow } from '../art/index.js';
import { vcMaterial } from './materials.js';
import { auraDisc } from './units/parts.js';
import { makeUnitRig } from './unitrig.js';
import { MANIFEST_URL, GLB_URLS } from './glb_urls.js';

// ---------------------------------------------------------------------------------------------- I/O
async function readBuffer(url) {
  if (typeof window === 'undefined' && typeof process !== 'undefined' && url.startsWith('file:')) {
    const fsName = 'node:fs/promises', urlName = 'node:url';   // via variables so bundlers do not try to resolve them
    const { readFile } = await import(/* @vite-ignore */ fsName);
    const { fileURLToPath } = await import(/* @vite-ignore */ urlName);
    const b = await readFile(fileURLToPath(url));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`GLB fetch ${url}: HTTP ${r.status}`);
  return r.arrayBuffer();
}

let manifestPromise = null;
let manifest = null;
const byKey = new Map();   // 'kind:id' -> [entries] (props have several variants)

/** Loads assets/models/manifest.json once (never at import time). */
export function loadGlbManifest() {
  if (!manifestPromise) {
    manifestPromise = readBuffer(MANIFEST_URL).then((buf) => {
      manifest = JSON.parse(new TextDecoder().decode(buf));
      for (const e of manifest.entries) {
        const k = `${e.kind}:${e.id}`;
        if (!byKey.has(k)) byKey.set(k, []);
        byKey.get(k).push(e);
      }
      for (const l of byKey.values()) l.sort((a, b) => (a.variant ?? 0) - (b.variant ?? 0));
      return manifest;
    });
    manifestPromise.catch(() => { manifestPromise = null; });
  }
  return manifestPromise;
}
/** Manifest entries for a (kind, id); [] before the manifest is loaded or when there is none. */
export function glbEntries(kind, id) { return byKey.get(`${kind}:${id}`) || []; }

const KIND_ALIAS = { unit: 'unit', building: 'building', arena: 'arena', item: 'item', projectile: 'projectile', prop: 'prop' };

// ---------------------------------------------------------------------------------------------- parsing
const loader = new GLTFLoader();
const parsedCache = new Map();   // file -> Promise<ParsedGlb>
const parsedValue = new Map();   // file -> ParsedGlb once resolved (synchronous access for the builders)
const status = { ok: new Set(), failed: {} };

function normalizeAttrs(geo) {
  for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(n)) geo.deleteAttribute(n);
  const count = geo.attributes.position.count;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  // float32 everywhere so mergeGeometries accepts any mix (COLOR_0 arrives as normalised uint16 RGBA)
  const toF32 = (a, size) => {
    if (a.array instanceof Float32Array && a.itemSize === size && !a.normalized) return a;
    const out = new Float32Array(count * size);
    for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) out[i * size + k] = k < a.itemSize ? a.getComponent(i, k) : 1;
    return new THREE.BufferAttribute(out, size);
  };
  geo.setAttribute('position', toF32(geo.attributes.position, 3));
  geo.setAttribute('normal', toF32(geo.attributes.normal, 3));
  geo.setAttribute('uv', toF32(geo.attributes.uv, 2));
  if (geo.attributes.color) geo.setAttribute('color', toF32(geo.attributes.color, 3));
  else geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  if (!geo.index) { const idx = new Uint32Array(count); for (let i = 0; i < count; i++) idx[i] = i; geo.setIndex(new THREE.BufferAttribute(idx, 1)); }
  return geo;
}

function parseBuffer(buf) {
  return new Promise((res, rej) => loader.parse(buf, '', res, rej));
}

/** -> { meshes: [{ geo, ud (node extras), bucket, col }] } cached per file. */
function parseFile(file) {
  let p = parsedCache.get(file);
  if (p) return p;
  const url = GLB_URLS[file];
  if (!url) return Promise.reject(new Error(`no GLB url for ${file}`));
  p = readBuffer(url).then(parseBuffer).then((gltf) => {
    gltf.scene.updateMatrixWorld(true);
    const meshes = [];
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
      normalizeAttrs(geo);
      const mu = o.material?.userData || {};
      const bucket = mu.bucket || (o.material?.name || 'matte').replace(/\.\d+$/, '');
      meshes.push({ geo, ud: o.userData || {}, bucket, col: mu.col });
    });
    const out = { file, meshes };
    parsedValue.set(file, out);
    return out;
  });
  parsedCache.set(file, p);
  p.catch(() => parsedCache.delete(file));
  return p;
}

// ---------------------------------------------------------------------------------------------- materials
const matCache = new Map();
const GLOW_RE = /^glow_([0-9a-fA-F]{6})(_night)?$/;
const setShared = (m) => { m.userData.shared = true; return m; };

function teamMaterial(teamColor) {
  const tc = teamColor ?? 0xd9822b;
  const key = `team|${tc}`;
  let m = matCache.get(key);
  if (!m) {
    m = vcMaterial('cloth').clone();
    m.color.set(tc);
    m.emissive = new THREE.Color(tc); m.emissiveIntensity = 0.14;   // same self-light as the procedural teamMat
    m.side = THREE.DoubleSide;
    matCache.set(key, setShared(m));
  }
  return m;
}

/** Material for a GLB bucket name. Shared + cached; team materials are per colour. */
export function glbMaterial(bucket, teamColor = null, col = null) {
  if (bucket === 'team') return teamMaterial(teamColor);
  const g = GLOW_RE.exec(bucket);
  if (g) {
    const key = bucket;
    let m = matCache.get(key);
    if (!m) {
      const c = parseInt(g[1], 16);
      if (g[2]) {   // `_night` glows (windows, lanterns): dim by day, lit by night
        m = makeMaterial(c, 'glow').clone();
        m.color.multiplyScalar(0.4);
        m.emissiveIntensity = 0.15;
        registerNightGlow(m, { day: 0.15, night: 2.2 });
      } else {
        m = makeMaterial(c, 'glow').clone();
        registerNightGlow(m);
      }
      matCache.set(key, setShared(m));
    }
    return m;
  }
  if (bucket === 'gem') {
    const key = `gem|${col}`;
    let m = matCache.get(key);
    if (!m) {
      m = vcMaterial('gem').clone();
      if (col != null) m.emissive = new THREE.Color(col);
      matCache.set(key, setShared(m));
    }
    return m;
  }
  const kind = MATERIAL_KINDS.includes(bucket) || bucket === 'eyes' ? bucket : 'matte';
  const key = `vc|${kind}`;
  let m = matCache.get(key);
  if (!m) {
    m = kind === 'cloth' ? vcMaterial('cloth').clone() : vcMaterial(kind);
    if (kind === 'cloth') { m.side = THREE.DoubleSide; setShared(m); }
    matCache.set(key, m);
  }
  return m;
}
const isGlow = (b) => GLOW_RE.test(b);

// ---------------------------------------------------------------------------------------------- merging
/** Groups parsed meshes by a key and merges each group into one geometry. fn(meshInfo) -> key | null (skip). */
function mergeBy(list, keyFn) {
  const groups = new Map();
  for (const m of list) {
    const k = keyFn(m);
    if (k == null) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(m);
  }
  const out = [];
  for (const [key, ms] of groups) {
    const geo = ms.length === 1 ? ms[0].geo : mergeGeometries(ms.map((m) => m.geo), false);
    if (!geo) continue;
    const first = ms[0];
    out.push({ key, geo, bucket: first.bucket, col: first.col, ud: first.ud });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- units
// Unit metadata the procedural builders return alongside the rig (UnitModel height / radius / projectileBone).
const UNIT_META = {
  human_worker: { height: 1.80, radius: 0.40 }, human_swordsman: { height: 1.80, radius: 0.40 },
  human_archer: { height: 1.80, radius: 0.40, projectileBone: 'hand_L' },
  human_mage: { height: 2.43, radius: 0.40, projectileBone: 'hand_R' },
  human_knight: { height: 2.56, radius: 0.90, projectileBone: 'rider_hand_R' },
  orc_worker: { height: 1.70, radius: 0.40 }, orc_brute: { height: 2.00, radius: 0.43 },
  orc_thrower: { height: 1.85, radius: 0.40, projectileBone: 'hand_R' },
  orc_shaman: { height: 2.60, radius: 0.43, projectileBone: 'hand_R' },
  orc_wolfrider: { height: 2.24, radius: 0.85, projectileBone: 'rider_hand_R' },
  undead_worker: { height: 1.75, radius: 0.50 }, undead_skeleton: { height: 1.75, radius: 0.50 },
  undead_archer: { height: 1.75, radius: 0.50, projectileBone: 'hand_L' },
  undead_necromancer: { height: 2.19, radius: 0.50, projectileBone: 'hand_R' },
  undead_rider: { height: 2.54, radius: 0.90, projectileBone: 'rider_hand_R' },
  human_hero: { height: 2.24, radius: 0.40, aura: PALETTES.human.glow },
  orc_hero: { height: 2.24, radius: 0.45, aura: PALETTES.orc.glow },
  undead_hero: { height: 2.21, radius: 0.40, aura: PALETTES.undead.glow },
  neutral_bandit: { height: 1.80, radius: 0.50 }, neutral_ogre: { height: 2.70, radius: 0.90 }, neutral_golem: { height: 2.34, radius: 0.90 },
};

const unitGeoCache = new Map();   // unitTypeId -> { near: parts[], far: parts[], skinned: stats } (skin weights computed once)

function boneIndexOf(rig, name) {
  const i = rig.skeleton.bones.findIndex((b) => b.name === name);
  if (i < 0) throw new Error(`rig has no bone "${name}"`);
  return i;
}

/** Skin weights for one GLB mesh against OUR rig. Single bone: rigid (weight 1). Several: rig skinGeometry solver. */
function skinPart(rig, m) {
  const ud = m.ud;
  const names = String(ud.bones || '').split(',').map((s) => s.trim()).filter(Boolean);
  const group = ud.group || '';
  const cloth = ud.cloth || '';
  const prefix = rig.type === 'mounted' && group === 'rider' ? 'rider_' : '';
  const full = names.map((n) => prefix + n);
  const geo = m.geo;
  if (full.length === 1 && !cloth) {
    const n = geo.attributes.position.count;
    const idx = new Uint16Array(n * 4), w = new Float32Array(n * 4);
    const bi = boneIndexOf(rig, full[0]);
    for (let i = 0; i < n; i++) { idx[i * 4] = bi; w[i * 4] = 1; }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
    return geo;
  }
  const opts = {};
  if (full.length) opts.bones = full;
  if (group && !full.length) opts.group = group;
  if (cloth) opts.cloth = cloth;
  const sm = skinGeometry(rig, geo, opts);   // adds skinIndex / skinWeight to geo in place
  return sm.geometry;
}

function buildUnitGeos(unitTypeId, parsed, rig) {
  const t0 = performance.now();
  const skinned = parsed.meshes.map((m) => ({ ...m, geo: skinPart(rig, { ...m, geo: m.geo.clone() }) }));
  const lodOf = (m) => (m.ud.lod === 'far' ? 'far' : 'near');
  const merge = (lod) => mergeBy(skinned, (m) => (lodOf(m) === lod ? (m.bucket === 'gem' || isGlow(m.bucket) ? `${m.bucket}|${m.col}` : m.bucket === 'team' ? 'team' : (MATERIAL_KINDS.includes(m.bucket) || m.bucket === 'eyes' ? m.bucket : 'matte')) : null));
  const near = merge('near'), far = merge('far');
  const tris = (l) => l.reduce((a, p) => a + p.geo.index.count / 3, 0);
  for (const p of [...near, ...far]) p.geo.userData.shared = true;
  return { near, far, nearTris: tris(near), farTris: tris(far), skinMs: performance.now() - t0 };
}

function skinnedGroup(parts, rig, teamColor, lod) {
  const meshes = [];
  for (const p of parts) {
    const mat = glbMaterial(p.bucket, teamColor, p.col);
    const m = new THREE.SkinnedMesh(p.geo, mat);
    m.name = `glb_${p.key}`;
    m.bind(rig.skeleton, new THREE.Matrix4());
    m.castShadow = !isGlow(p.bucket);
    m.frustumCulled = false;
    m.userData.lod = lod;
    meshes.push(m);
  }
  return meshes;
}

const unitFiles = (id) => glbEntries('unit', id)[0]?.file;

/** True when the GLB for this unit is parsed and ready for buildGlbUnit. */
export function isGlbReady(kind, id) {
  const es = glbEntries(kind, id);
  return es.length > 0 && es.every((e) => parsedValue.has(e.file));
}

/** Fills a fresh rig of unit `unitTypeId` with the GLB meshes. Returns { rig, near[], far[], meta, stats }. */
export function fillRigFromGlb(unitTypeId, teamColor) {
  const file = unitFiles(unitTypeId);
  const parsed = file && parsedValue.get(file);
  if (!parsed) throw new Error(`GLB for unit "${unitTypeId}" is not loaded (call preloadGlbModels first)`);
  const rig = makeUnitRig(unitTypeId);
  let geos = unitGeoCache.get(unitTypeId);
  if (!geos) { geos = buildUnitGeos(unitTypeId, parsed, rig); unitGeoCache.set(unitTypeId, geos); }
  const near = skinnedGroup(geos.near, rig, UNIT_VISUALS[unitTypeId].faction === 'neutral' ? null : teamColor, 'near');
  const far = skinnedGroup(geos.far, rig, UNIT_VISUALS[unitTypeId].faction === 'neutral' ? null : teamColor, 'far');
  for (const m of near) rig.root.add(m);
  const farGroup = new THREE.Group(); farGroup.name = 'lod_far';
  for (const m of far) { m.visible = true; farGroup.add(m); }
  farGroup.visible = false;
  const meta = UNIT_META[unitTypeId] || {};
  const extra = { height: meta.height, radius: meta.radius, projectileBone: meta.projectileBone };
  const aura = meta.aura ? auraDisc(meta.aura, 1.1) : null;
  return { rig, farGroup, aura, extra, stats: { nearTris: geos.nearTris, farTris: geos.farTris, nearDraw: near.length, farDraw: far.length, skinMs: geos.skinMs } };
}

// ---------------------------------------------------------------------------------------------- static models
const staticCache = new Map();   // file -> template

function principalAxis(geo, c) {
  // covariance of the vertices; returns the axis of least variance when the cloud is flat (a ring/disc), else null
  const p = geo.attributes.position;
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - c.x, y = p.getY(i) - c.y, z = p.getZ(i) - c.z;
    xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z;
  }
  const n = p.count; xx /= n; xy /= n; xz /= n; yy /= n; yz /= n; zz /= n;
  // power iteration for the largest eigenvector, deflate, then the second; the third is the cross product
  const mul = (v) => [xx * v[0] + xy * v[1] + xz * v[2], xy * v[0] + yy * v[1] + yz * v[2], xz * v[0] + yz * v[1] + zz * v[2]];
  const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((a) => a / l); };
  const eig = (v0, ortho) => {
    let v = norm(v0);
    for (let i = 0; i < 40; i++) {
      v = mul(v);
      if (ortho) { const d = v[0] * ortho[0] + v[1] * ortho[1] + v[2] * ortho[2]; v = [v[0] - d * ortho[0], v[1] - d * ortho[1], v[2] - d * ortho[2]]; }
      v = norm(v);
    }
    const mv = mul(v); return { v, l: v[0] * mv[0] + v[1] * mv[1] + v[2] * mv[2] };
  };
  const e1 = eig([1, 0.3, 0.2]); const e2 = eig([0.2, 1, 0.3], e1.v);
  const e3v = norm([e1.v[1] * e2.v[2] - e1.v[2] * e2.v[1], e1.v[2] * e2.v[0] - e1.v[0] * e2.v[2], e1.v[0] * e2.v[1] - e1.v[1] * e2.v[0]]);
  const tr = xx + yy + zz; const l3 = Math.max(0, tr - e1.l - e2.l);
  return l3 < 0.2 * e2.l ? e3v : null;
}

function buildStaticTemplate(parsed) {
  const nodeNames = new Set(parsed.meshes.map((m) => m.ud.node || ''));
  const parts = [];
  for (const nn of nodeNames) {
    const list = parsed.meshes.filter((m) => (m.ud.node || '') === nn && m.ud.lod !== 'far');
    const merged = mergeBy(list, (m) => (m.bucket === 'gem' || isGlow(m.bucket) ? `${m.bucket}|${m.col}` : m.bucket === 'team' ? 'team' : (MATERIAL_KINDS.includes(m.bucket) ? m.bucket : 'matte')));
    const animated = nn && (list[0]?.ud.spin !== '' && list[0]?.ud.spin != null || list[0]?.ud.bob !== '' && list[0]?.ud.bob != null);
    let group = null;
    if (animated) {
      const u = list[0].ud;
      const box = new THREE.Box3();
      for (const p of merged) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
      const centre = box.getCenter(new THREE.Vector3());
      const axis = u.spin ? principalAxis(merged.length === 1 ? merged[0].geo : mergeGeometries(merged.map((p) => p.geo.clone())), centre) : null;
      // spin about the vertical axis through the node centre (flat rings: about their own normal)
      group = { name: nn, pivot: centre.clone(), spin: Number(u.spin) || 0, bob: Number(u.bob) || 0, axis: axis ? new THREE.Vector3(...axis) : new THREE.Vector3(0, 1, 0) };
      for (const p of merged) p.geo.translate(-centre.x, -centre.y, -centre.z);
    }
    for (const p of merged) { p.geo.userData.shared = true; p.geo.computeBoundingBox(); parts.push({ ...p, group }); }
  }
  const box = new THREE.Box3();
  for (const m of parsed.meshes) { if (m.ud.lod === 'far') continue; m.geo.computeBoundingBox(); box.union(m.geo.boundingBox); }
  const tris = parts.reduce((a, p) => a + p.geo.index.count / 3, 0);
  return { parts, box, tris };
}

function getStaticTemplate(file) {
  let t = staticCache.get(file);
  if (!t) {
    const parsed = parsedValue.get(file);
    if (!parsed) throw new Error(`GLB ${file} is not loaded (call preloadGlbModels first)`);
    t = buildStaticTemplate(parsed);
    staticCache.set(file, t);
  }
  return t;
}

/** Instantiates one static GLB (building, arena, prop, item, projectile) with shared geometry. */
function instantiateStatic(t, teamColor, id) {
  const root = new THREE.Group();
  root.name = id;
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const groups = new Map();
  const anim = [];
  for (const p of t.parts) {
    const mesh = new THREE.Mesh(p.geo, glbMaterial(p.bucket, teamColor, p.col));
    mesh.name = `glb_${p.key}`;
    mesh.castShadow = !isGlow(p.bucket);
    mesh.receiveShadow = true;
    if (p.group) {
      let g = groups.get(p.group);
      if (!g) {
        g = new THREE.Group(); g.name = p.group.name; g.position.copy(p.group.pivot);
        g.userData = { spin: p.group.spin, bob: p.group.bob, axis: p.group.axis, base: p.group.pivot.clone() };
        groups.set(p.group, g); body.add(g); anim.push(g);
      }
      g.add(mesh);
    } else body.add(mesh);
  }
  let time = 0;
  const q = new THREE.Quaternion();
  root.userData.update = (dt) => {
    time += dt;
    for (const g of anim) {
      const u = g.userData;
      if (u.spin) g.quaternion.setFromAxisAngle(u.axis, time * u.spin);
      if (u.bob) g.position.y = u.base.y + Math.sin(time * 2 + u.base.x) * u.bob;
    }
  };
  root.userData.animated = anim.length > 0;
  return { root, body, q };
}

// ---------------------------------------------------------------------------------------------- public: preload
/**
 * Loads (and parses) GLB files. filter: undefined = everything; or ({kind, id, file}) => boolean; or array of 'kind:id'.
 * Resolves to { loaded, failed: { 'kind:id': message }, ms }. Never rejects for a single bad file.
 */
export async function preloadGlbModels(filter) {
  const t0 = performance.now();
  await loadGlbManifest();
  const pass = !filter ? () => true : Array.isArray(filter) ? (e) => filter.includes(`${e.kind}:${e.id}`) || filter.includes(e.id) : filter;
  const failed = {};
  let loaded = 0;
  await Promise.all(manifest.entries.filter(pass).map(async (e) => {
    try {
      await parseFile(e.file);
      loaded++; status.ok.add(`${e.kind}:${e.id}`);
    } catch (err) {
      failed[`${e.kind}:${e.id}`] = String(err && err.message || err);
      status.failed[`${e.kind}:${e.id}`] = failed[`${e.kind}:${e.id}`];
    }
  }));
  return { loaded, failed, ms: performance.now() - t0 };
}

/** { ok: [...'kind:id'], failed: { 'kind:id': message } } so the lead can see which GLBs fell back to procedural. */
export function glbStatus() { return { ok: [...status.ok], failed: { ...status.failed } }; }

// ---------------------------------------------------------------------------------------------- public: build
const FIT_MARGIN = 0.04;

function footprintFor(kind, id, entry) {
  if (kind === 'building') return BUILDING_VISUALS[id]?.footprint;
  if (kind === 'arena') return ARENA_VISUALS[id]?.footprint;
  return entry?.footprint;
}

/** Synchronous build of a static GLB. opts: { teamColor, variant, seed, fit }. Throws when not preloaded. */
export function buildGlbStatic(kind, id, opts = {}) {
  const es = glbEntries(kind, id);
  if (!es.length) throw new Error(`no GLB for ${kind} "${id}"`);
  const entry = kind === 'prop' && es.length > 1 ? es[(((opts.variant ?? opts.seed ?? 0) % es.length) + es.length) % es.length] : es[0];
  const t = getStaticTemplate(entry.file);
  const teamColor = opts.teamColor ?? 0x2a6fdb;
  const { root, body } = instantiateStatic(t, teamColor, id);
  const fp = footprintFor(kind, id, entry);
  const bb = t.box;
  let height = bb.max.y;
  if ((kind === 'building' || kind === 'arena') && fp && opts.fit !== false) {
    const hw = (fp[0] * CELL_SIZE) / 2 - FIT_MARGIN, hd = (fp[1] * CELL_SIZE) / 2 - FIT_MARGIN;
    const ex = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x)), ez = Math.max(Math.abs(bb.min.z), Math.abs(bb.max.z));
    const s = Math.min(1, hw / ex, hd / ez);
    if (s < 1) body.scale.setScalar(s);
    height *= s;
    root.userData.fitScale = s;
  }
  root.userData.height = height;
  root.userData.glb = { file: entry.file, tris: t.tris, kind };
  if (kind === 'building' || kind === 'arena') {
    root.userData.footprint = fp ? [...fp] : [1, 1];
    root.userData.buildingTypeId = id;
    // GLBs have no scaffold: construction shows the finished model growing out of the ground.
    root.userData.setProgress = (p) => {
      const k = Math.min(1, Math.max(0, p));
      const s = root.userData.fitScale ?? 1;
      body.scale.set(s, s * (0.08 + 0.92 * k * k * (3 - 2 * k)), s);
      body.visible = k > 0.01;
      root.userData.progress = k;
    };
    root.userData.progress = 1;
  } else if (kind === 'prop') {
    root.userData.footprint = entry.footprint ? [...entry.footprint] : [1, 1];
  } else if (kind === 'item') {
    root.userData.itemId = id;
    root.userData.footprint = [1, 1];
    const v = ITEM_VISUALS[id] || ITEM_VISUALS_P8[id];
    if (v) {   // same rarity-coloured ground ring the procedural pickup has
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.6, 28), new THREE.MeshBasicMaterial({ color: v.color, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; ring.renderOrder = 1; ring.name = 'glb_ring';
      ring.geometry.userData.shared = true; ring.material.userData.shared = true;
      root.add(ring);
    }
  } else if (kind === 'projectile') {
    root.userData.kind = id;
  }
  return root;
}

let unitBuilder = null;
/** src/models/index.js registers the function that wraps fillRigFromGlb into a full UnitModel (stride, LOD...). */
export function setGlbUnitBuilder(fn) { unitBuilder = fn; }

/** All-purpose async loader: loadGlbModel('unit' | 'building' | 'arena' | 'prop' | 'item' | 'projectile', id, opts).
 *  Units resolve to model.root with the full UnitModel on root.userData.unitModel. */
export async function loadGlbModel(kind, id, opts = {}) {
  kind = KIND_ALIAS[kind] || kind;
  await preloadGlbModels((e) => e.kind === kind && e.id === id);
  if (!isGlbReady(kind, id)) throw new Error(`GLB ${kind}:${id} failed: ${status.failed[`${kind}:${id}`] || 'missing from manifest'}`);
  if (kind === 'unit') {
    if (!unitBuilder) throw new Error('loadGlbModel(unit): no unit builder registered (import src/models/index.js)');
    const m = unitBuilder(id, opts.teamColor);
    m.root.userData.unitModel = m;
    return m.root;
  }
  return buildGlbStatic(kind, id, opts);
}

/** Stats for the report: triangles per file as loaded. */
export function glbStats(kind, id) {
  const es = glbEntries(kind, id);
  const e = es[0];
  if (!e) return null;
  if (kind === 'unit') { const g = unitGeoCache.get(id); return g ? { nearTris: g.nearTris, farTris: g.farTris, draw: g.near.length } : null; }
  const t = staticCache.get(e.file);
  return t ? { tris: t.tris, draw: t.parts.length } : null;
}
