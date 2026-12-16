// Headless contract check for the asset modules. Run: npm run check
// Imports src/rig, src/anim, src/models in Node and validates them against
// src/contracts.js. Missing modules are SKIP (not yet written), errors are FAIL.
import * as THREE from 'three';
import * as C from '../src/contracts.js';

let pass = 0, fail = 0, skip = 0, warnN = 0;
const out = (tag, msg) => console.log(`${tag.padEnd(4)} ${msg}`);
const ok = (m) => { pass++; out('PASS', m); };
const bad = (m) => { fail++; out('FAIL', m); };
const skp = (m) => { skip++; out('SKIP', m); };
const warn = (m) => { warnN++; out('WARN', m); };
const SOFT_ANIMS = ['run']; // phase 6 targets: WARN until built

async function load(path) {
  try { return await import(path); }
  catch (e) {
    if (e.code === 'ERR_MODULE_NOT_FOUND' && e.message.includes(path.replace('../', '')))
      return null;
    if (e.code === 'ERR_MODULE_NOT_FOUND') { bad(`${path}: ${e.message}`); return undefined; }
    bad(`${path} import threw: ${e.stack?.split('\n').slice(0, 3).join(' | ')}`);
    return undefined;
  }
}

function tryRun(label, fn) {
  try { return fn(); }
  catch (e) { bad(`${label}: ${e.message}`); return undefined; }
}

const humanoidNames = C.HUMANOID_BONES.map(([n]) => n);
const mountedNames = [
  ...C.QUADRUPED_BONES.map(([n]) => n),
  ...C.HUMANOID_BONES.filter(([n]) => n !== 'root').map(([n]) => C.RIDER_PREFIX + n),
];
const DIM_KEYS = ['height', 'hipHeight', 'spineLength', 'chestLength', 'neckLength', 'headSize',
  'shoulderWidth', 'upperArmLength', 'lowerArmLength', 'handLength', 'hipWidth',
  'upperLegLength', 'lowerLegLength', 'footLength', 'torsoWidth', 'torsoDepth'];

const rigCases = [
  ['humanoid', { build: 'normal' }], ['humanoid', { build: 'bulky' }], ['humanoid', { build: 'thin' }],
  ['mounted', { mount: 'horse', riderBuild: 'normal' }], ['mounted', { mount: 'wolf', riderBuild: 'bulky' }],
];

// ---------------- rig ----------------
console.log('\n== rig (src/rig/index.js) ==');
const rigMod = await load('../src/rig/index.js');
if (rigMod === null) skp('src/rig/index.js not written yet');
else if (rigMod) {
  for (const f of ['createRig', 'attachToBone', 'boneWorldPosition', 'createSkeletonHelper'])
    typeof rigMod[f] === 'function' ? ok(`exports ${f}`) : bad(`missing export ${f}`);
  if (typeof rigMod.createRig === 'function') {
    for (const [type, opts] of rigCases) {
      const label = `${type} ${JSON.stringify(opts)}`;
      const rig = tryRun(`createRig ${label}`, () => rigMod.createRig(type, opts));
      if (!rig) continue;
      const expected = type === 'humanoid' ? humanoidNames : mountedNames;
      const missing = expected.filter((n) => !(rig.bones?.[n] instanceof THREE.Bone));
      missing.length ? bad(`${label} missing bones: ${missing.join(', ')}`) : ok(`${label} has all ${expected.length} bones`);
      const nonIdentity = Object.values(rig.bones || {}).filter((b) => Math.abs(b.quaternion.w - 1) > 1e-6);
      nonIdentity.length ? bad(`${label} rest rotations not identity: ${nonIdentity.map((b) => b.name).join(',')}`) : ok(`${label} rest pose identity`);
      const named = Object.entries(rig.bones || {}).filter(([k, b]) => b.name !== k);
      named.length ? bad(`${label} bone.name mismatch: ${named.map(([k]) => k).join(',')}`) : ok(`${label} bone names set`);
      if (!(rig.skeleton instanceof THREE.Skeleton)) bad(`${label} rig.skeleton is not a THREE.Skeleton`);
      const dims = type === 'humanoid' ? rig.dims : rig.dims?.rider;
      const missingDims = DIM_KEYS.filter((k) => !(typeof dims?.[k] === 'number' && dims[k] > 0));
      missingDims.length ? bad(`${label} dims missing: ${missingDims.join(', ')}`) : ok(`${label} dims complete (height ${dims.height.toFixed(2)})`);
      if (type === 'mounted') {
        const mk = ['backHeight', 'bodyLength', 'bodyWidth', 'legLength', 'neckLength', 'headLength'];
        const mm = mk.filter((k) => !(rig.dims?.mount?.[k] > 0));
        mm.length ? bad(`${label} dims.mount missing: ${mm.join(', ')}`) : ok(`${label} dims.mount complete`);
        rig.bones?.rider_hips?.parent === rig.bones?.saddle ? ok(`${label} rider_hips under saddle`) : bad(`${label} rider_hips must be a child of saddle`);
      }
      // feet on the ground
      rig.root.updateMatrixWorld(true);
      const footNames = type === 'humanoid' ? ['foot_L', 'foot_R'] : ['frontFoot_L', 'backFoot_R'];
      const ys = footNames.map((n) => rig.bones[n] && new THREE.Vector3().setFromMatrixPosition(rig.bones[n].matrixWorld).y);
      ys.every((y) => y !== undefined && y >= -0.01 && y < 0.3) ? ok(`${label} ankles near ground (${ys.map((y) => y.toFixed(2)).join(', ')})`) : bad(`${label} ankle heights odd: ${ys}`);
    }
  }
}

// ---------------- anim ----------------
console.log('\n== anim (src/anim/index.js) ==');
const animMod = await load('../src/anim/index.js');
const softMissing = new Set();
if (animMod === null) skp('src/anim/index.js not written yet');
else if (animMod) {
  for (const f of ['createAnimator', 'getClips'])
    typeof animMod[f] === 'function' ? ok(`exports ${f}`) : bad(`missing export ${f}`);
  if (rigMod?.createRig && typeof animMod.getClips === 'function') {
    const styles = Object.values(C.ATTACK_STYLES).filter((s) => s !== 'bite');
    for (const [type, opts] of rigCases) {
      for (const style of styles) {
        const label = `${type} ${opts.build || opts.mount} ${style}`;
        const rig = rigMod.createRig(type, opts);
        const clips = tryRun(`getClips ${label}`, () => animMod.getClips(rig, style));
        if (!clips) continue;
        const problems = [];
        for (const name of Object.values(C.ANIMS)) {
          const clip = clips[name];
          if (!(clip instanceof THREE.AnimationClip)) { if (SOFT_ANIMS.includes(name)) softMissing.add(name); else problems.push(`no ${name}`); continue; }
          if (!(clip.duration > 0)) problems.push(`${name} duration ${clip.duration}`);
          for (const tr of clip.tracks) {
            const [node, prop] = tr.name.split('.');
            if (!rig.bones[node]) problems.push(`${name}: unknown bone ${node}`);
            if (node === 'root') problems.push(`${name}: animates root`);
            if (prop === 'position' && !['hips', 'body', 'rider_hips'].includes(node)) problems.push(`${name}: position on ${node}`);
            if (tr.values.some((v) => !Number.isFinite(v))) problems.push(`${name}: NaN in ${tr.name}`);
          }
        }
        problems.length ? bad(`${label}: ${[...new Set(problems)].slice(0, 6).join('; ')}`) : ok(`${label} clips valid`);
      }
    }
  }
}

if (softMissing.size) warn(`anim clips not built yet (phase 6): ${[...softMissing].join(', ')}`);

// ---------------- models ----------------
console.log('\n== models (src/models/index.js) ==');
const modMod = await load('../src/models/index.js');
const skinnedMissing = [], flatUnits = [];
if (modMod === null) skp('src/models/index.js not written yet');
else if (modMod) {
  for (const f of ['buildUnitModel', 'buildBuildingModel', 'buildPropModel', 'buildProjectileModel', 'disposeModel'])
    typeof modMod[f] === 'function' ? ok(`exports ${f}`) : bad(`missing export ${f}`);
  const countTris = (o) => { let t = 0, m = 0; o.traverse((c) => { if (c.isMesh) { m++; const g = c.geometry; t += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return [m, Math.round(t)]; };
  for (const id of Object.keys(C.UNIT_VISUALS)) {
    const m = tryRun(`buildUnitModel ${id}`, () => modMod.buildUnitModel(id, C.TEAM_COLORS[0]));
    if (!m) continue;
    const errs = [];
    if (!(m.root instanceof THREE.Object3D)) errs.push('root');
    if (!m.rig?.bones) errs.push('rig');
    for (const k of ['height', 'radius', 'strideSpeed']) if (!(m[k] > 0)) errs.push(k);
    if (m.attackStyle !== C.UNIT_VISUALS[id].attackStyle) errs.push('attackStyle');
    if (C.UNIT_VISUALS[id].projectile && !m.rig?.bones?.[m.projectileBone]) errs.push('projectileBone');
    let rigInside = false; m.root?.traverse((c) => { if (c === m.rig?.root) rigInside = true; });
    if (!rigInside) errs.push('rig.root not inside root');
    const [meshes, tris] = m.root ? countTris(m.root) : [0, 0];
    if (meshes === 0) errs.push('no meshes');
    errs.length ? bad(`unit ${id}: bad ${errs.join(', ')}`) : ok(`unit ${id} (${meshes} meshes, ${tris} tris)`);
    if (m.root) {
      let skinned = 0, flat = 0; m.root.traverse((c) => { if (c.isSkinnedMesh) skinned++; const mats = c.material ? [].concat(c.material) : []; if (mats.some((x) => x.flatShading)) flat++; });
      if (!skinned) skinnedMissing.push(id);
      if (flat) flatUnits.push(id);
    }
    if (animMod?.createAnimator && m.root) {
      const a = tryRun(`createAnimator ${id}`, () => animMod.createAnimator(m));
      if (a) {
        tryRun(`animator ${id}`, () => {
          for (const n of Object.values(C.ANIMS)) { a.play(n, { duration: 0.8 }); a.update(0.3); }
          const h = a.hitTime('attack'); if (!(h > 0 && h < 1)) throw new Error(`hitTime ${h}`);
          return true;
        }) && ok(`animator plays all clips on ${id}`);
      }
    }
  }
  if (skinnedMissing.length) warn(`phase 6: units without SkinnedMesh: ${skinnedMissing.length}/${Object.keys(C.UNIT_VISUALS).length}`);
  if (flatUnits.length) warn(`phase 6: units still using flatShading materials: ${flatUnits.length}`);
  for (const [id, v] of Object.entries(C.BUILDING_VISUALS)) {
    const b = tryRun(`buildBuildingModel ${id}`, () => modMod.buildBuildingModel(id, C.TEAM_COLORS[1]));
    if (!b) continue;
    const box = new THREE.Box3().setFromObject(b);
    const size = box.getSize(new THREE.Vector3());
    const [fw, fd] = v.footprint;
    const fits = size.x <= fw * C.CELL_SIZE + 0.05 && size.z <= fd * C.CELL_SIZE + 0.05 && box.min.y > -0.3;
    const ud = b.userData || {};
    const errs = [];
    if (!fits) errs.push(`size ${size.x.toFixed(1)}x${size.z.toFixed(1)} exceeds footprint ${fw}x${fd} or below ground`);
    if (!(ud.height > 0)) errs.push('userData.height');
    if (!Array.isArray(ud.footprint)) errs.push('userData.footprint');
    errs.length ? bad(`building ${id}: ${errs.join(', ')}`) : ok(`building ${id} (${countTris(b)[1]} tris, ${size.y.toFixed(1)} m tall)`);
  }
  for (const id of Object.keys(C.PROP_VISUALS)) {
    const p = tryRun(`buildPropModel ${id}`, () => modMod.buildPropModel(id, 3));
    if (p) p instanceof THREE.Object3D && p.userData?.footprint ? ok(`prop ${id}`) : bad(`prop ${id} missing userData.footprint`);
  }
  for (const k of Object.values(C.PROJECTILES)) {
    const p = tryRun(`buildProjectileModel ${k}`, () => modMod.buildProjectileModel(k));
    if (p) ok(`projectile ${k}`);
  }
}

// ---------------- items ----------------
if (modMod) {
  if (typeof modMod.buildItemModel !== 'function') skp('buildItemModel not written yet');
  else for (const id of Object.keys(C.ITEM_VISUALS)) {
    const it = tryRun(`buildItemModel ${id}`, () => modMod.buildItemModel(id));
    if (it) it instanceof THREE.Object3D ? ok(`item ${id}`) : bad(`item ${id} not an Object3D`);
  }
}

// ---------------- art ----------------
console.log('\n== art (src/art/index.js) ==');
const artMod = await load('../src/art/index.js');
if (artMod === null) skp('src/art/index.js not written yet');
else if (artMod) {
  for (const k of ['PALETTES', 'TEAM_COLORS_VIVID', 'TERRAIN', 'UI_THEME', 'setupScene', 'makeMaterial'])
    k in artMod ? ok(`exports ${k}`) : bad(`missing export ${k}`);
  for (const f of ['human', 'orc', 'undead', 'neutral'])
    artMod.PALETTES?.[f] ? ok(`palette ${f}`) : bad(`PALETTES.${f} missing`);
  if (typeof artMod.makeMaterial === 'function') {
    const a = tryRun('makeMaterial', () => artMod.makeMaterial(0xff0000, 'metal'));
    const b = tryRun('makeMaterial', () => artMod.makeMaterial(0xff0000, 'metal'));
    a && a === b ? ok('makeMaterial caches') : bad('makeMaterial must return a cached material');
  }
  if (typeof artMod.setupScene === 'function') {
    const scene = new THREE.Scene();
    const fakeRenderer = { shadowMap: {}, toneMapping: 0, toneMappingExposure: 1, outputColorSpace: '' };
    const r = tryRun('setupScene(scene, fakeRenderer) in Node', () => artMod.setupScene(scene, fakeRenderer, { quality: 'low' }));
    if (r) r.sun && typeof r.update === 'function' ? ok('setupScene returns { sun, update }') : bad('setupScene result shape');
  }
}

// ---------------- phase 6: rig/art/vfx additions ----------------
console.log('\n== phase 6 additions ==');
if (rigMod) for (const f of ['skinGeometry', 'solveTwoBoneIK', 'getRagdollSpec'])
  typeof rigMod[f] === 'function' ? ok(`rig exports ${f}`) : warn(`rig ${f} not written yet`);
if (artMod) {
  if (typeof artMod.getTexture !== 'function') warn('art getTexture not written yet');
  else for (const k of ['noise', 'fabric', 'metal', 'stone', 'skin', 'stone_normal']) {
    const t = tryRun(`getTexture ${k}`, () => artMod.getTexture(k));
    if (t) t.isDataTexture && t === artMod.getTexture(k) ? ok(`texture ${k} (cached DataTexture)`) : bad(`getTexture ${k} must return a cached DataTexture`);
  }
}
const vfxMod = await load('../src/vfx/index.js');
if (vfxMod === null) warn('src/vfx/index.js not written yet');
else if (vfxMod) {
  if (typeof vfxMod.createVFX !== 'function') bad('vfx missing createVFX');
  else {
    const scene = new THREE.Scene();
    const vfx = tryRun('createVFX in Node', () => vfxMod.createVFX(scene, { quality: 'low' }));
    if (vfx) {
      const missing = [];
      for (const id of C.VFX_EFFECTS) {
        const r = tryRun(`vfx.spawn ${id}`, () => { vfx.spawn(id, { position: new THREE.Vector3(1, 0, 1), target: new THREE.Vector3(4, 0, 4) }); return true; });
        if (!r) missing.push(id);
      }
      tryRun('vfx.update', () => { for (let i = 0; i < 30; i++) vfx.update(1 / 30); return true; }) && ok('vfx update 1 s');
      missing.length ? bad(`vfx effects failing: ${missing.join(', ')}`) : ok(`vfx spawns all ${C.VFX_EFFECTS.length} effects`);
    }
  }
  // Phase 7: ambient environment particles
  if (typeof vfxMod.createAmbient !== 'function') warn('vfx missing createAmbient (phase 7)');
  else {
    const bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
    const cam = new THREE.PerspectiveCamera(45, 1.6, 0.5, 500); cam.position.set(0, 30, 25); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    for (const q of ['low', 'high']) {
      const amb = tryRun(`createAmbient ${q}`, () => vfxMod.createAmbient(new THREE.Scene(), { quality: q, seed: 3, bounds, getHeight: () => 0 }));
      if (!amb) continue;
      const ran = tryRun(`ambient ${q} update`, () => { amb.setZone?.(0, 0, 10, 'undead'); for (let i = 0; i < 60; i++) amb.update(1 / 30, cam, () => true); return true; });
      if (!ran) continue;
      let nan = false, draws = 0;
      (amb.group || amb.object)?.traverse?.((o) => {
        if (o.isMesh || o.isPoints) { draws++; const p = o.geometry?.attributes?.position?.array; if (p) for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) { nan = true; break; } }
      });
      nan ? bad(`ambient ${q}: NaN positions`) : ok(`ambient ${q}: positions finite`);
      draws <= 4 ? ok(`ambient ${q}: ${draws} draw calls`) : bad(`ambient ${q}: ${draws} draw calls (max 4)`);
      if (typeof amb.N === 'number') amb.N <= 1500 ? ok(`ambient ${q}: ${amb.N} particles`) : bad(`ambient ${q}: ${amb.N} particles (max 1500)`);
      tryRun(`ambient ${q} dispose`, () => { amb.dispose(); return true; });
    }
  }
}

// Phase 8: audio engine (Node-safe no-op, covers every AUDIO_EVENTS id)
if (C.AUDIO_EVENTS) {
  const audioMod = await load('../src/audio/index.js');
  if (audioMod === null) warn('src/audio/index.js not written yet');
  else if (audioMod) {
    if (typeof audioMod.createAudio !== 'function') bad('audio missing createAudio');
    else {
      const a = tryRun('createAudio in Node', () => audioMod.createAudio());
      if (a && tryRun('audio API no-ops in Node', () => { a.unlock?.(); a.play('sword_hit', { position: { x: 1, y: 0, z: 1 } }); a.setAmbience({ timeOfDay: 0.5, zone: 'forest', battle: 0 }); a.setMusic('peace'); a.setVolume('master', 0.5); a.update(0.016); return true; })) ok('audio API safe in Node');
      if (audioMod.SFX_IDS) {
        const ids = new Set(audioMod.SFX_IDS), missing = C.AUDIO_EVENTS.filter((id) => !ids.has(id));
        missing.length ? bad(`audio events without a sound: ${missing.join(', ')}`) : ok(`audio covers all ${C.AUDIO_EVENTS.length} events`);
      }
    }
  }
}

console.log(`\n${pass} pass, ${fail} fail, ${skip} skip, ${warnN} warn`);
process.exit(fail ? 1 : 0);
