// Asset viewer (rigger). Works even when src/models or src/anim are missing/broken.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { UNIT_VISUALS, BUILDING_VISUALS, ARENA_VISUALS, PROP_VISUALS, ITEM_VISUALS, ITEM_VISUALS_P8, TEAM_COLORS, HUMANOID_BUILDS, MOUNT_KINDS } from '../contracts.js';
import { createRig, createSkeletonHelper, baseHeight, skinGeometry, createTestBodyGeometry, solveTwoBoneIK, getSkinSegments } from '../rig/index.js';

const q = new URLSearchParams(location.search);
const P = (k, d = null) => (q.has(k) ? q.get(k) : d);
const errBox = document.getElementById('errors');
function showError(where, e) {
  const msg = `[${where}] ${e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n') : e}`;
  console.error(msg);
  errBox.textContent += msg + '\n';
}
window.addEventListener('error', (e) => showError('error', e.error || e.message));
window.addEventListener('unhandledrejection', (e) => showError('promise', e.reason));

let models = null, anim = null, art = null;
try { models = await import(/* @vite-ignore */ new URL('../models/index.js', import.meta.url).href); } catch (e) { showError('src/models', e); }
try { anim = await import(/* @vite-ignore */ new URL('../anim/index.js', import.meta.url).href); } catch (e) { showError('src/anim', e); }
// src/art is optional (art director). Missing -> default lights and the old team colours.
try { art = await import(/* @vite-ignore */ new URL('../art/index.js', import.meta.url).href); }
catch (e) { console.info('[viewer] src/art not loaded, using default lights:', e && e.message); }
// ?source=glb shows the user's Blender GLBs (bound to our rig) instead of the procedural models; &compare=1 shows both
// side by side (procedural on the left / back row, GLB on the right / front row); &only=a,b filters unit ids.
const SRC = P('source') === 'glb' ? 'glb' : 'procedural';
const CMP = P('compare') === '1';
const SRCS = CMP ? ['procedural', 'glb'] : [SRC];
const ONLY = P('only') ? P('only').split(',') : null;
window.__glbLoad = null;
if ((SRC === 'glb' || CMP) && models?.preloadGlbModels) {
  try { window.__glbLoad = await models.preloadGlbModels(); if (Object.keys(window.__glbLoad.failed).length) showError('glb', JSON.stringify(window.__glbLoad.failed)); }
  catch (e) { showError('glb preload', e); }
}
const TEAM = (art && Array.isArray(art.TEAM_COLORS_VIVID) && art.TEAM_COLORS_VIVID.length) ? art.TEAM_COLORS_VIVID : TEAM_COLORS;

// ---------------------------------------------------------------- scene
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
let artScene = null;   // { sun, hemi, update(target) } when src/art is present
if (art && typeof art.setupScene === 'function') {
  try { artScene = art.setupScene(scene, renderer, { quality: 'high' }); }
  catch (e) { showError('src/art setupScene', e); artScene = null; }
}
let sun = null;
if (!artScene) {
  scene.background = new THREE.Color(0x2a303a);
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x4a4030, 0.9));
  sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
  sun.position.set(8, 14, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 60 });
  scene.add(sun);
}
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 500);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = false;

const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: art?.TERRAIN?.grassLow ?? 0x4a5a3c }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
// bg=grey: neutral backdrop so the grass colour does not mask green units (no sky dome, no fog).
if (P('bg') === 'grey') {
  scene.background = new THREE.Color(0x8a8c92);
  scene.fog = null;
  ground.material.color.set(0x6f7177);
  if (artScene && artScene.sky) artScene.sky.visible = false;
}
const gridHolder = new THREE.Group(); scene.add(gridHolder);
function makeGrid(size) {
  gridHolder.clear();
  const g = new THREE.GridHelper(size, size, 0x000000, 0x000000);
  g.material.transparent = true; g.material.opacity = 0.25; g.position.y = 0.005;
  gridHolder.add(g);
}

const teamIdx = Math.max(0, Math.min(3, parseInt(P('team', '0')) || 0));
let teamColor = TEAM[teamIdx];
const frozenT = P('t') !== null ? parseFloat(P('t')) : null;
const showSkel = P('skeleton') === '1';
let animName = P('anim');
const showSkin = P('skin') === '1';        // weight-colour debug for every SkinnedMesh
const showIK = P('ik') === '1';            // two-bone IK demo (feet on a tilted plane, hand reaching a target)
const skinTest = P('skintest') === '1' || (showSkin && !P('unit') && !P('gallery'));  // skinned capsule test body on bare rigs
// bend=<deg> bends elbows/knees/shoulders/hips together, or bend=elbow:90,knee:45,shoulder:30,hip:60
function bendAngles() {
  const b = P('bend'); if (b === null) return null;
  const o = { elbow: 0, knee: 0, shoulder: 0, hip: 0 };
  if (/^[\d.]+$/.test(b)) for (const k of Object.keys(o)) o[k] = parseFloat(b) * Math.PI / 180;
  else for (const part of b.split(',')) { const [k, v] = part.split(':'); if (k in o) o[k] = parseFloat(v) * Math.PI / 180; }
  return o;
}

// ---------------------------------------------------------------- placeholders
const phMat = new THREE.MeshStandardMaterial({ color: 0xc8b890, flatShading: true });
const phMatR = new THREE.MeshStandardMaterial({ color: 0x90a8c8, flatShading: true });
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
function addPlaceholders(rig) {
  const dims = rig.dims;
  const hd = rig.type === 'mounted' ? dims.rider : dims;
  const isMount = (n) => rig.type === 'mounted' && !n.startsWith('rider_');
  for (const [name, bone] of Object.entries(rig.bones)) {
    const mat = rig.type === 'mounted' && !isMount(name) ? phMatR : phMat;
    const base = name.replace(/^rider_/, '');
    const add = (sx, sy, sz, cx, cy, cz) => {
      const m = new THREE.Mesh(boxGeo, mat);
      m.scale.set(sx, sy, sz); m.position.set(cx, cy, cz); m.castShadow = true; m.name = 'ph';
      bone.add(m);
    };
    if (name === 'root') continue;
    if (isMount(name)) {
      const md = dims.mount;
      if (name === 'body') add(md.bodyWidth, md.bodyWidth * 0.95, md.bodyLength * 0.5, 0, -md.bodyWidth * 0.35, 0.2);
      else if (name === 'torso') add(md.bodyWidth, md.bodyWidth * 1.05, md.bodyLength * 0.5, 0, -md.bodyWidth * 0.35, 0.1);
      else if (name === 'head') add(md.bodyWidth * 0.35, md.bodyWidth * 0.4, md.headLength, 0, -0.05, md.headLength * 0.4);
      else if (name === 'neck') {
        const h = bone.children.find((c) => c.name === 'head'); const L = h.position.length();
        const m = new THREE.Mesh(boxGeo, mat); m.scale.set(md.bodyWidth * 0.4, 0.22, L);
        m.position.copy(h.position).multiplyScalar(0.5); m.lookAt(h.position.clone().add(bone.position.clone().multiplyScalar(0))); m.castShadow = true; bone.add(m);
      }
      else if (name === 'tail') add(0.08, 0.08, 0.5, 0, -0.1, -0.25);
      else if (name === 'saddle') add(0.3, 0.06, 0.4, 0, 0.0, 0);
      else {
        const child = bone.children.find((c) => c.isBone);
        if (child && child.position.length() > 0.01) {
          const L = child.position.length();
          const w = name.includes('Upper') ? 0.14 : 0.08;
          add(w, L, w, 0, child.position.y / 2, 0);
        } else if (/Foot/.test(name)) add(0.1, 0.1, 0.16, 0, 0.05, 0.04);
      }
      continue;
    }
    const D = hd;
    const W = { hips: [D.hipWidth * 1.4, 0.2, D.torsoDepth], spine: [D.torsoWidth * 0.9, D.spineLength, D.torsoDepth * 0.9],
      chest: [D.torsoWidth, D.chestLength * 0.95, D.torsoDepth], head: [D.headSize * 0.8, D.headSize, D.headSize * 0.9] };
    if (W[base]) {
      const [sx, sy, sz] = W[base];
      const cy = base === 'hips' ? -0.02 : base === 'head' ? D.headSize * 0.45 : sy / 2;
      add(sx, sy, sz, 0, cy, 0);
    } else if (base === 'neck') add(0.08, D.neckLength + 0.03, 0.08, 0, D.neckLength / 2, 0);
    else if (base.startsWith('shoulder')) {
      const s = base.endsWith('L') ? 1 : -1;
      add(0.1, 0.1, 0.1, s * 0.03, 0, 0);
    } else if (base.startsWith('foot')) {
      add(0.1, D.ankleHeight, D.footLength, 0, -D.ankleHeight / 2, D.footLength * 0.3);
    } else if (base.startsWith('hand')) {
      add(0.07, D.handLength, 0.05, 0, -D.handLength / 2, 0);
    } else {
      const child = bone.children.find((c) => c.isBone);
      if (child) {
        const L = -child.position.y;
        const w = base.startsWith('upperLeg') ? D.hipWidth * 0.8 : base.startsWith('lowerLeg') ? D.hipWidth * 0.6 : base.startsWith('upperArm') ? 0.1 : 0.08;
        add(w, L, w, 0, -L / 2, 0);
      }
    }
  }
}

// ---------------------------------------------------------------- skinning debug / test body
// Flat cloth panel (cape behind the back or tabard in front) as a dense grid in rest pose.
function clothGeometry(rig, kind) {
  const D = rig.type === 'mounted' ? rig.dims.rider : rig.dims;
  const pre = rig.type === 'mounted' ? 'rider_' : '';
  const b0 = rig.bones[pre + (kind === 'cape' ? 'cape_0' : 'tabard_0')];
  const p = new THREE.Vector3(); let n = b0; while (n && n.isBone) { p.add(n.position); n = n.parent; }
  const w = D.torsoWidth * (kind === 'cape' ? 1.25 : 0.7), h = kind === 'cape' ? D.capeLength + 0.05 : D.tabardLength + 0.05;
  const geo = new THREE.PlaneGeometry(w, h, 14, 30);
  geo.translate(0, -h / 2 + 0.04, 0);
  if (kind === 'cape') geo.rotateY(Math.PI);          // faces backwards (-Z)
  geo.translate(p.x, p.y, p.z + (kind === 'cape' ? -0.03 : 0.03));
  return geo;
}

function addSkinTest(rig, group) {
  const pre = rig.type === 'mounted' ? 'rider_' : '';
  const mat = new THREE.MeshStandardMaterial({ color: 0xd8b890, roughness: 0.7 });
  group.add(skinGeometry(rig, createTestBodyGeometry(rig), { material: mat, name: 'testbody' }));
  rig.bones.root.updateMatrixWorld(true);
  if (P('cloth') === '1') {
    const cm = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, side: THREE.DoubleSide });
    group.add(skinGeometry(rig, clothGeometry(rig, 'cape'), { material: cm(0xa02030), cloth: 'cape', name: 'cape' }));
    group.add(skinGeometry(rig, clothGeometry(rig, 'tabard'), { material: cm(0x2040a0), cloth: 'tabard', name: 'tabard' }));
    // swing the cloth chains so the weights are visible
    for (let i = 0; i < 3; i++) rig.bones[`${pre}cape_${i}`].rotation.x = 0.3;
    for (let i = 0; i < 2; i++) rig.bones[`${pre}tabard_${i}`].rotation.x = -0.3;
  }
  const a = bendAngles();
  if (a) {
    for (const s of ['L', 'R']) {
      rig.bones[`${pre}upperArm_${s}`].rotation.x = -a.shoulder; rig.bones[`${pre}lowerArm_${s}`].rotation.x = -a.elbow;
      rig.bones[`${pre}upperLeg_${s}`].rotation.x = -a.hip; rig.bones[`${pre}lowerLeg_${s}`].rotation.x = a.knee;
    }
  }
  rig.root.updateMatrixWorld(true);
}

// Replace the materials of all SkinnedMeshes under `root` with vertex colours showing the dominant bone.
function applySkinDebug(root, rig) {
  const bones = rig.skeleton.bones;
  const cols = bones.map((b, i) => new THREE.Color().setHSL((i * 0.381966) % 1, 0.85, 0.5));
  let found = 0;
  root.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    found++;
    const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = si.count;
    const col = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(v, k); if (!w) continue;
      const c = cols[si.getComponent(v, k)];
      col[v * 3] += c.r * w; col[v * 3 + 1] += c.g * w; col[v * 3 + 2] += c.b * w;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    m.material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  });
  // legend of the bones that carry weight
  const used = new Set();
  root.traverse((m) => { if (m.isSkinnedMesh) { const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; for (let v = 0; v < si.count; v++) for (let k = 0; k < 4; k++) if (sw.getComponent(v, k) > 0.05) used.add(si.getComponent(v, k)); } });
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;top:8px;right:8px;background:rgba(10,12,18,.8);padding:6px 8px;border-radius:6px;font:11px monospace;z-index:5;columns:2;';
  for (const i of [...used].sort((a, b) => a - b)) el.innerHTML += `<div><span style="display:inline-block;width:10px;height:10px;background:#${cols[i].getHexString()};margin-right:4px"></span>${bones[i].name}</div>`;
  document.body.appendChild(el);
  if (!found) showError('skin', 'no SkinnedMesh in the scene (the modeler has not skinned this asset yet)');
}

// ---------------------------------------------------------------- IK demo
// Feet are planted on a tilted plane (pelvis drops to the lower foot, the other knee bends) and the
// right hand follows an orbiting target with a pulsing blend weight.
function setupIK(it) {
  const rig = it.rig; if (!rig) return;
  const mounted = rig.type === 'mounted';
  const pre = mounted ? 'rider_' : '';
  const D = mounted ? rig.dims.rider : rig.dims;
  const tilt = THREE.MathUtils.degToRad(parseFloat(P('tilt', '22')));
  const slope = Math.tan(tilt);
  const plane = new THREE.Mesh(new THREE.BoxGeometry(3, 0.06, 2.4), new THREE.MeshStandardMaterial({ color: 0x8a7a60 }));
  plane.rotation.z = tilt; plane.position.y = -0.03; plane.receiveShadow = true; plane.castShadow = true;
  it.obj.add(plane);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
  it.obj.add(ball);
  const planeH = (x) => x * slope;
  const normal = new THREE.Vector3(-Math.sin(tilt), Math.cos(tilt), 0);
  const restFoot = {};
  const v = new THREE.Vector3(), tgt = new THREE.Vector3(), pole = new THREE.Vector3(), hip = new THREE.Vector3();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const base = rig.type === 'mounted' ? null : rig.bones.root;
  let t = 0;
  it.post = (dt) => {
    t += dt;
    if (!base) return;
    base.updateMatrixWorld(true);
    for (const s of ['L', 'R']) {
      const foot = rig.bones[`foot_${s}`];
      if (!restFoot[s]) { foot.getWorldPosition(v); restFoot[s] = v.clone(); }
    }
    // pelvis follows the lower foot of the plane (relative to rest, bone positions are in rig space)
    const hL = planeH(restFoot.L.x), hR = planeH(restFoot.R.x);
    const drop = Math.min(hL, hR);
    if (!it.hipsRest) it.hipsRest = rig.bones.hips.position.y;
    rig.bones.hips.position.y = it.hipsRest + drop * 0.999;
    rig.root.updateMatrixWorld(true);
    for (const s of ['L', 'R']) {
      const foot = rig.bones[`foot_${s}`];
      foot.getWorldPosition(v);
      tgt.set(restFoot[s].x, planeH(restFoot[s].x) + D.ankleHeight, restFoot[s].z);
      // keep the foot above the plane while the animation lifts it
      if (animName) tgt.y = Math.max(tgt.y, v.y + planeH(v.x) * 0.0);
      rig.bones[`upperLeg_${s}`].getWorldPosition(hip);
      pole.copy(hip).add(new THREE.Vector3(0, -0.2, 1));
      solveTwoBoneIK(rig, `upperLeg_${s}`, `lowerLeg_${s}`, `foot_${s}`, tgt, pole, 1);
      // flat on the plane: foot up axis = plane normal
      foot.parent.getWorldQuaternion(qa);
      qb.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
      foot.quaternion.copy(qa.invert().multiply(qb));
      foot.updateMatrixWorld(true);
    }
    // right hand reaches an orbiting target; the blend weight pulses between animation and IK
    const arm = rig.bones.upperArm_R; arm.getWorldPosition(hip);
    const reach = (D.upperArmLength + D.lowerArmLength) * 0.85;
    ball.position.set(hip.x - 0.1 + Math.cos(t * 1.3) * 0.25, hip.y - 0.1 + Math.sin(t * 1.3) * 0.35, hip.z + reach * 0.75);
    tgt.copy(ball.position);
    pole.copy(hip).add(new THREE.Vector3(-0.5, -0.3, -0.7));
    const wgt = frozenT !== null ? 1 : 0.5 + 0.5 * Math.sin(t * 0.8);
    solveTwoBoneIK(rig, 'upperArm_R', 'lowerArm_R', 'hand_R', tgt, pole, wgt);
  };
}

// ---------------------------------------------------------------- items
const items = [];   // { obj, mixerUpdate?, label, width }
const labels = [];
function addLabel(text, obj, y) { labels.push({ text, obj, y, el: Object.assign(document.createElement('div'), { className: 'label', textContent: text }) }); document.body.appendChild(labels.at(-1).el); }

// opts: { build, heightScale? } for humanoids (height = baseHeight(build) * heightScale,
// the same rule the models use for heroes/creeps), or { mount, riderBuild } for mounted rigs.
async function makeRigItem(type, opts, label) {
  const o = { ...opts };
  if (type === 'humanoid' && o.heightScale) o.height = baseHeight(o.build || 'normal') * o.heightScale;
  delete o.heightScale;
  const rig = createRig(type, o);
  const g = new THREE.Group(); g.add(rig.root);
  if (skinTest) addSkinTest(rig, g); else addPlaceholders(rig);
  const defLabel = type === 'mounted' ? `${opts.mount}+${opts.riderBuild}` : `${opts.build}${opts.heightScale && opts.heightScale !== 1 ? ` x${opts.heightScale}` : ''}`;
  const it = { obj: g, height: rig.dims.height, width: type === 'mounted' ? 2.4 : Math.max(1.4, rig.dims.shoulderWidth * 2.2), rig, label: label ?? defLabel };
  await setupAnim(it, null, rig);
  if (showSkel) { const h = createSkeletonHelper(rig); scene.add(h); }
  if (showSkin) applySkinDebug(g, rig);
  if (showIK) setupIK(it);
  return it;
}

// Neutral creeps have no team colour (null -> FACTIONS.neutral palette inside the models).
function colorFor(id) { return UNIT_VISUALS[id]?.faction === 'neutral' ? null : teamColor; }

async function makeUnitItem(id, src = SRC) {
  if (!models) throw new Error('src/models not loaded');
  const m = models.buildUnitModel(id, colorFor(id), { source: src });
  const it = { obj: m.root, height: m.height || m.rig.dims.height, width: m.rig.type === 'mounted' ? 2.4 : 1.4, rig: m.rig, model: m, label: CMP ? `${id} [${src === 'glb' ? 'GLB' : 'proc'}]` : (src === 'glb' ? `${id} [GLB]` : id), src };
  await setupAnim(it, m, m.rig);
  if (showSkel) scene.add(createSkeletonHelper(m.rig));
  if (showSkin) applySkinDebug(m.root, m.rig);
  if (showIK) setupIK(it);
  return it;
}

// Items need models.buildItemModel (modeler). Missing -> throws, shown in the error box.
async function makeItemItem(id, src = SRC) {
  if (!models) throw new Error('src/models not loaded');
  if (typeof models.buildItemModel !== 'function') throw new Error('src/models/index.js has no buildItemModel yet');
  const o = models.buildItemModel(id, { source: src });
  o.traverse((c) => { if (c.isMesh) c.castShadow = true; });
  return { obj: o, height: 0.6, width: 0.6, label: tag(id, src), update: o.userData?.update };
}

// ---- External (KayKit-derived) characters: ?external=orc[&clip=Walking_A][&only=orc|barbarian]
let extClips = [];
async function makeExternalItems(list) {
  if (!models?.buildOrcWarrior) throw new Error('src/models has no buildOrcWarrior');
  const clipName = P('clip', '2H_Melee_Idle');
  const only = P('only');
  const orc = await models.buildOrcWarrior({ teamColor, hat: P('hat') === '1' });
  const bar = await models.loadKayKit('Barbarian');
  extClips = Object.keys(orc.clips).sort();
  const mk = (obj, clips, label, height, width) => {
    const it = { obj, height, width, label };
    const clip = clips.find((c) => c.name === clipName) || clips.find((c) => c.name === '2H_Melee_Idle');
    if (clip) {
      const mixer = new THREE.AnimationMixer(obj);
      mixer.clipAction(clip).play();
      it.update = (dt) => mixer.update(dt);
    }
    return it;
  };
  const items = [];
  if (only !== 'barbarian') items.push(mk(orc.root, orc.animations, 'Orc Warrior (KayKit-derived)', orc.height, 2.4));
  if (only !== 'orc') {
    const g = new THREE.Group(); g.add(bar.scene);
    bar.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    items.push(mk(g, bar.animations, 'Barbarian (original)', 1.9, 2.4));
  }
  window.__orcInfo = { triangles: orc.triangles, clips: extClips.length };
  list.push(...items);
  return null;
}

async function setupAnim(it, model, rig) {
  it.play = null;
  if (!animName) return;
  if (!anim) { showError('anim', 'src/anim not available'); return; }
  const style = model ? model.attackStyle : (P('style') || (rig.type === 'mounted' ? 'lance' : 'sword'));
  try {
    if (model && anim.createAnimator) {
      const a = anim.createAnimator(model);
      a.play(animName, { fade: 0 });
      it.update = (dt) => a.update(dt);
      it.duration = 1;
    } else {
      const clips = anim.getClips(rig, style);
      const clip = clips[animName];
      if (!clip) throw new Error(`no clip ${animName}`);
      const mixer = new THREE.AnimationMixer(rig.root);
      const act = mixer.clipAction(clip); act.clampWhenFinished = true; act.play();
      it.update = (dt) => mixer.update(dt);
    }
  } catch (e) { showError('anim', e); }
}

function tag(id, src) { return CMP || src === 'glb' ? `${id} [${src === 'glb' ? 'GLB' : 'proc'}]` : id; }

function layout(list, spacing) {
  const n = list.length;
  list.forEach((it, i) => {
    // side camera looks along X, so a compare pair is spread along Z instead
    if (P('cam') === 'side') it.obj.position.z = (i - (n - 1) / 2) * spacing; else it.obj.position.x = (i - (n - 1) / 2) * spacing;
    scene.add(it.obj);
    addLabel(it.label, it.obj, it.height + 0.25);
  });
}
function addAllShadows(o) { o.traverse((c) => { if (c.isMesh) c.castShadow = true; }); }

// ---------------------------------------------------------------- build
const unitIds = Object.keys(UNIT_VISUALS), buildingIds = Object.keys(BUILDING_VISUALS), propIds = Object.keys(PROP_VISUALS);
const itemIds = [...Object.keys(ITEM_VISUALS), ...Object.keys(ITEM_VISUALS_P8 || {})];
const arenaIds = Object.keys(ARENA_VISUALS);
// Humanoid rig variants that heroes/creeps use: distinct (build, heightScale) pairs from UNIT_VISUALS.
const scaledRigs = [...new Map(Object.values(UNIT_VISUALS).filter((v) => v.rig === 'humanoid' && v.heightScale)
  .map((v) => [`${v.build}x${v.heightScale}`, { build: v.build, heightScale: v.heightScale }])).values()];
let current = [];
async function settle(fn) { try { await fn(); } catch (e) { showError('build', e); } }

async function build() {
  const gallery = P('gallery');
  const list = [];
  let spacing = 3, gridSize = 20;
  const tryAdd = async (fn) => { try { const it = await fn(); if (it) list.push(it); } catch (e) { showError('item', e); } };
  if (P('external')) {
    await tryAdd(() => makeExternalItems(list));
  } else if (gallery === 'rigs') {
    for (const b of Object.values(HUMANOID_BUILDS)) await tryAdd(() => makeRigItem('humanoid', { build: b }));
    for (const s of scaledRigs) await tryAdd(() => makeRigItem('humanoid', s));
    for (const m of Object.values(MOUNT_KINDS)) await tryAdd(() => makeRigItem('mounted', { mount: m, riderBuild: 'normal' }));
    spacing = 3;
  } else if (gallery === 'units') {
    // all units: 3 factions + heroes + neutral creeps, two rows (compare: procedural row behind, GLB row in front)
    const ids = ONLY ? unitIds.filter((u) => ONLY.includes(u)) : unitIds;
    spacing = CMP ? 3.6 : 3.2;
    if (CMP) {
      // pairs side by side: procedural on the left, GLB on the right of each unit
      for (const id of ids) for (const src of SRCS) await tryAdd(() => makeUnitItem(id, src));
      const n = ids.length, pair = 4.6;
      list.forEach((it, i) => {
        const u = Math.floor(i / 2), side = i % 2;
        it.obj.position.set((u - (n - 1) / 2) * pair + (side ? 1.1 : -1.1) * (it.rig?.type === 'mounted' ? 1.15 : 1), 0, 0);
        scene.add(it.obj);
        addLabel(it.label, it.obj, it.height + 0.25 + (side ? 0.45 : 0));
      });
      current = list;
      frame(list, n * pair + 1);
      return;
    }
    for (const id of ids) await tryAdd(() => makeUnitItem(id));
    const perRow = Math.ceil(list.length / 2);
    const rowGap = 3.4;
    list.forEach((it, i) => {
      const r = Math.floor(i / perRow), c = i % perRow;
      const n = Math.min(perRow, list.length - r * perRow);
      it.obj.position.set((c - (n - 1) / 2) * spacing, 0, (r - 0.5) * rowGap);
      scene.add(it.obj);
      // three label levels cycling along the row so neighbouring names never share a line
      addLabel(it.label, it.obj, it.height + 0.25 + (i % 3) * 0.6);
    });
    current = list;
    frame(list, perRow * spacing + 1);
    return;
  } else if (gallery === 'items') {
    if (!models || typeof models.buildItemModel !== 'function') {
      showError('items', 'src/models/index.js has no buildItemModel yet (modeler), so the item gallery is empty');
    } else if (CMP) {
      for (const src of SRCS) for (const id of itemIds) await tryAdd(() => makeItemItem(id, src));
      const n = itemIds.length;
      list.forEach((it, i) => { const r = Math.floor(i / n), c = i % n; it.obj.position.set((c - (n - 1) / 2) * 1.6, 0, (r - 0.5) * 1.8); scene.add(it.obj); addLabel(it.label, it.obj, 1.0); });
      current = list; frame(list, n * 1.6 + 1); return;
    } else for (const id of itemIds) await tryAdd(() => makeItemItem(id));
    spacing = 1.6;
  } else if (gallery === 'buildings' || gallery === 'arena') {
    const isArena = gallery === 'arena';
    if (!models) showError('buildings', 'src/models not loaded');
    const table = isArena ? ARENA_VISUALS : BUILDING_VISUALS;
    const ids = (ONLY ? Object.keys(table).filter((u) => ONLY.includes(u)) : Object.keys(table));
    const rows = [];
    for (const src of SRCS) {
      const row = [];
      for (const id of ids) await tryAdd(async () => {
        const o = isArena ? models.buildArenaModel(id, teamColor, { source: src }) : models.buildBuildingModel(id, teamColor, { source: src });
        o.traverse((c) => { if (c.isMesh) c.castShadow = true; });
        const fp = table[id].footprint;
        const it = { obj: o, height: o.userData?.height || 4, width: fp[0], label: tag(id, src), fp, update: o.userData?.update ? (dt) => o.userData.update(dt) : null };
        row.push(it); list.push(it); return null;
      });
      rows.push(row);
    }
    let total = 0;
    rows.forEach((row, r) => {
      let x = 0;
      for (const it of row) { x += it.fp[0] / 2; it.obj.position.set(x, 0, (r - (rows.length - 1) / 2) * (isArena ? 10 : 8.5)); x += it.fp[0] / 2 + 1; }
      total = Math.max(total, x);
      row.forEach((it) => { it.obj.position.x -= x / 2; scene.add(it.obj); addLabel(it.label, it.obj, it.height + 0.3); });
    });
    current = list; frame(list, total); return;
  } else if (gallery === 'props') {
    if (!models) showError('props', 'src/models not loaded');
    const seeds = [0, 1, 2, 3];
    const lists = [];
    for (const src of SRCS) {
      const row = [];
      for (const id of propIds) for (const s of (id === 'goldmine' ? [0] : seeds)) await tryAdd(async () => {
        const o = models.buildPropModel(id, s, { source: src });
        o.traverse((c) => { if (c.isMesh) c.castShadow = true; });
        const it = { obj: o, height: o.userData?.height || 3, width: PROP_VISUALS[id].footprint[0], label: tag(`${id} #${s}`, src) };
        row.push(it); return CMP ? null : it;
      });
      lists.push(row);
    }
    if (CMP) {
      lists.forEach((row, r) => row.forEach((it, i) => { it.obj.position.set((i - (row.length - 1) / 2) * 4.2, 0, (r - 0.5) * 6); scene.add(it.obj); addLabel(it.label, it.obj, it.height + 0.3); list.push(it); }));
      current = list; frame(list, lists[0].length * 4.2); return;
    }
    spacing = 4;
  } else if (gallery === 'projectiles') {
    const kinds = ['arrow', 'spear', 'bone', 'bolt', 'fireball', 'spirit', 'shadow'];
    for (const src of SRCS) for (const k of kinds) await tryAdd(async () => {
      const o = models.buildProjectileModel(k, { source: src });
      o.rotation.y = -Math.PI / 2;   // +Z forward -> show side-on
      const g = new THREE.Group(); g.add(o); g.position.y = 0.6;
      return { obj: g, height: 1.2, width: 1.4, label: tag(k, src) };
    });
    if (CMP) {
      const n = kinds.length;
      list.forEach((it, i) => { const r = Math.floor(i / n), c = i % n; it.obj.position.set((c - (n - 1) / 2) * 1.8, 0.6, (r - 0.5) * 1.6); scene.add(it.obj); addLabel(it.label, it.obj, 0.8); });
      current = list; frame(list, n * 1.8); return;
    }
    spacing = 1.8;
  } else if (P('item')) {
    for (const src of SRCS) await tryAdd(() => makeItemItem(P('item'), src));
  } else if (P('unit')) {
    for (const src of SRCS) await tryAdd(() => makeUnitItem(P('unit'), src));
  } else if (P('building') || P('arena')) {
    const aid = P('arena');
    for (const src of SRCS) await tryAdd(async () => {
      const o = aid ? models.buildArenaModel(aid, teamColor, { source: src }) : models.buildBuildingModel(P('building'), teamColor, { source: src });
      o.traverse((c) => { if (c.isMesh) c.castShadow = true; });
      if (P('progress') && o.userData.setProgress) o.userData.setProgress(parseFloat(P('progress')));
      const id = aid || P('building');
      return { obj: o, height: o.userData?.height || 4, width: (aid ? ARENA_VISUALS : BUILDING_VISUALS)[id]?.footprint?.[0] || 4, label: tag(id, src), update: o.userData?.update ? (dt) => o.userData.update(dt) : null };
    });
  } else if (P('prop')) {
    for (const src of SRCS) await tryAdd(async () => {
      const o = models.buildPropModel(P('prop'), parseInt(P('seed', '0')) || 0, { source: src });
      o.traverse((c) => { if (c.isMesh) c.castShadow = true; });
      return { obj: o, height: o.userData?.height || 3, width: PROP_VISUALS[P('prop')]?.footprint?.[0] || 2, label: tag(P('prop'), src) };
    });
  } else if (P('rig') === 'mounted') {
    await tryAdd(() => makeRigItem('mounted', { mount: P('mount', 'horse'), riderBuild: P('riderBuild', 'normal') }));
  } else {
    const hs = parseFloat(P('heightScale', '1'));
    await tryAdd(() => makeRigItem('humanoid', { build: P('build', 'normal'), heightScale: hs > 0 ? hs : 1 }));
  }
  if (!['buildings'].includes(gallery)) { spacing = Math.max(spacing, 2); layout(list, spacing); }
  current = list;
  frame(list, list.length * spacing);
}

let lastExtent = 10;
function frame(list, extent) {
  const maxH = Math.max(2, ...list.map((i) => i.height || 2));
  const maxW = Math.max(2, ...list.map((i) => i.width || 2));
  const ext = list.length > 1 ? Math.max(extent, 6) : Math.max(maxW, maxH) * 1.4;
  lastExtent = ext;
  makeGrid(Math.max(20, Math.ceil(ext / 2) * 2 + 10));
  setCam(P('cam', 'iso'), list.length === 1 ? list[0] : null, ext, maxH, list.length > 1);
}
// Single unit: target = bounding-box centre of the model. Default distance fits the model height to
// ~60% of the frame; cam=close uses a fixed close-up (5 m humanoid, 8 m mounted).
function setCam(preset, single, ext, h, wide) {
  const fov = camera.fov * Math.PI / 180;
  const hf = 2 * Math.atan(Math.tan(fov / 2) * camera.aspect);
  const dirs = { front: [0, 0.05, 1], back: [0.3, 0.2, -1], side: [1, 0.05, 0], top: [0, 1, 0.001], iso: [0.8, 0.7, 1], close: [0.8, 0.7, 1] };
  const v = new THREE.Vector3(...(dirs[preset] || dirs.iso)).normalize();
  let c, d;
  if (single && single.obj) {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(single.obj);
    c = box.getCenter(new THREE.Vector3());
    const mounted = single.rig && single.rig.type === 'mounted';
    if (preset === 'close') d = mounted ? 8 : 5;
    else {
      // default: the model's silhouette spans 60% of the frame height. Refine the distance from the
      // flat estimate by projecting sampled mesh vertices (the box corners overstate the silhouette
      // at the iso angle because of depth).
      const pts = [];
      single.obj.traverse((o) => {
        const pos = o.isMesh && o.geometry && o.geometry.attributes.position;
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 4000));
        for (let i = 0; i < pos.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
      });
      const H = Math.max(box.getSize(new THREE.Vector3()).y, 0.5);
      d = H / (0.6 * 2 * Math.tan(fov / 2));
      const p = new THREE.Vector3();
      for (let it = 0; it < 6 && pts.length; it++) {
        camera.position.copy(c).addScaledVector(v, d);
        camera.lookAt(c); camera.updateMatrixWorld(true);
        let lo = Infinity, hi = -Infinity;
        for (const k of pts) { p.copy(k).project(camera); lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); }
        const span = hi - lo; if (span <= 0) break;
        d *= (span / 2) / 0.6;
      }
    }
  } else {
    c = new THREE.Vector3(0, h * 0.45, 0);
    d = Math.max(wide ? ext / 2 / Math.tan(hf / 2) * 1.1 : 0, h * 1.6 / Math.tan(fov / 2), 4.5) + (wide ? 2 : 0);
  }
  if (P('look')) c.y = parseFloat(P('look'));
  camera.position.copy(c).addScaledVector(v, d / (parseFloat(P('zoom', '1')) || 1));
  controls.target.copy(c);
  controls.update();
}

// ---------------------------------------------------------------- panel
function buildPanel() {
  const panel = document.getElementById('panel');
  const sel = (label, opts, value, onchange) => {
    const l = document.createElement('label'); l.textContent = label;
    const s = document.createElement('select');
    for (const o of opts) { const e = document.createElement('option'); e.value = o; e.textContent = o; if (o === value) e.selected = true; s.appendChild(e); }
    s.onchange = () => onchange(s.value); l.appendChild(s); panel.appendChild(l);
  };
  const go = (k, v) => { const u = new URLSearchParams(location.search); if (v === '' || v == null) u.delete(k); else u.set(k, v); location.search = u.toString(); };
  const goMode = (k, v) => { const u = new URLSearchParams(location.search); for (const x of ['unit', 'building', 'arena', 'prop', 'item', 'rig', 'gallery', 'external']) u.delete(x); u.set(k, v); location.search = u.toString(); };
  sel('external', ['', 'orc'], P('external') || '', (v) => (v ? goMode('external', v) : go('external', '')));
  if (extClips.length) sel('clip', extClips, P('clip', '2H_Melee_Idle'), (v) => go('clip', v));
  sel('source', ['procedural', 'glb'], SRC, (v) => go('source', v === 'glb' ? 'glb' : ''));
  sel('compare', ['0', '1'], CMP ? '1' : '0', (v) => go('compare', v === '1' ? '1' : ''));
  sel('gallery', ['', 'units', 'buildings', 'arena', 'props', 'rigs', 'items', 'projectiles'], P('gallery') || '', (v) => (v ? goMode('gallery', v) : go('gallery', '')));
  sel('unit', ['', ...unitIds], P('unit') || '', (v) => v && goMode('unit', v));
  sel('building', ['', ...buildingIds], P('building') || '', (v) => v && goMode('building', v));
  sel('arena', ['', ...arenaIds], P('arena') || '', (v) => v && goMode('arena', v));
  sel('prop', ['', ...propIds], P('prop') || '', (v) => v && goMode('prop', v));
  sel('item', ['', ...itemIds], P('item') || '', (v) => v && goMode('item', v));
  sel('anim', ['', 'idle', 'walk', 'run', 'attack', 'work', 'die', 'levelup'], animName || '', (v) => go('anim', v));
  sel('team', TEAM.map((_, i) => String(i)), String(teamIdx), (v) => go('team', v));
  sel('cam', ['iso', 'front', 'back', 'side', 'top', 'close'], P('cam', 'iso'), (v) => go('cam', v));
  sel('bg', ['default', 'grey'], P('bg') === 'grey' ? 'grey' : 'default', (v) => go('bg', v === 'grey' ? 'grey' : ''));
  sel('skeleton', ['0', '1'], showSkel ? '1' : '0', (v) => go('skeleton', v));
  sel('skin (weights)', ['0', '1'], showSkin ? '1' : '0', (v) => go('skin', v));
  sel('ik demo', ['0', '1'], showIK ? '1' : '0', (v) => go('ik', v));
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
let first = true;
const tmpV = new THREE.Vector3();
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.1);
  for (const it of current) {
    if (!it.update) continue;
    if (frozenT !== null) { if (!it.frozen) { it.update(0); it.update(frozenT); it.frozen = true; } }
    else it.update(dt);
  }
  for (const it of current) if (it.post) it.post(dt);
  if (artScene && artScene.update) artScene.update(controls.target);
  scene.updateMatrixWorld(true);
  renderer.render(scene, camera);
  for (const l of labels) {
    tmpV.setFromMatrixPosition(l.obj.matrixWorld); tmpV.y += l.y; tmpV.project(camera);
    l.el.style.display = tmpV.z < 1 ? '' : 'none';
    l.el.style.left = ((tmpV.x + 1) / 2 * innerWidth) + 'px';
    l.el.style.top = ((1 - tmpV.y) / 2 * innerHeight) + 'px';
  }
  if (first) { first = false; window.__viewerReady = true; }
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

await settle(build);
buildPanel();
if (P('panel') === '0') document.getElementById('panel').style.display = 'none';
tick();
