// Asset viewer (rigger). Works even when src/models or src/anim are missing/broken.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { UNIT_VISUALS, BUILDING_VISUALS, PROP_VISUALS, ITEM_VISUALS, TEAM_COLORS, HUMANOID_BUILDS, MOUNT_KINDS } from '../contracts.js';
import { createRig, createSkeletonHelper, baseHeight } from '../rig/index.js';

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
  addPlaceholders(rig);
  const g = new THREE.Group(); g.add(rig.root);
  const defLabel = type === 'mounted' ? `${opts.mount}+${opts.riderBuild}` : `${opts.build}${opts.heightScale && opts.heightScale !== 1 ? ` x${opts.heightScale}` : ''}`;
  const it = { obj: g, height: rig.dims.height, width: type === 'mounted' ? 2.4 : Math.max(1.4, rig.dims.shoulderWidth * 2.2), rig, label: label ?? defLabel };
  await setupAnim(it, null, rig);
  if (showSkel) { const h = createSkeletonHelper(rig); scene.add(h); }
  return it;
}

// Neutral creeps have no team colour (null -> FACTIONS.neutral palette inside the models).
function colorFor(id) { return UNIT_VISUALS[id]?.faction === 'neutral' ? null : teamColor; }

async function makeUnitItem(id) {
  if (!models) throw new Error('src/models not loaded');
  const m = models.buildUnitModel(id, colorFor(id));
  const it = { obj: m.root, height: m.height || m.rig.dims.height, width: m.rig.type === 'mounted' ? 2.4 : 1.4, rig: m.rig, model: m, label: id };
  await setupAnim(it, m, m.rig);
  if (showSkel) scene.add(createSkeletonHelper(m.rig));
  return it;
}

// Items need models.buildItemModel (modeler). Missing -> throws, shown in the error box.
async function makeItemItem(id) {
  if (!models) throw new Error('src/models not loaded');
  if (typeof models.buildItemModel !== 'function') throw new Error('src/models/index.js has no buildItemModel yet');
  const o = models.buildItemModel(id);
  o.traverse((c) => { if (c.isMesh) c.castShadow = true; });
  return { obj: o, height: 0.6, width: 0.6, label: id };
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

function layout(list, spacing) {
  const n = list.length;
  list.forEach((it, i) => {
    it.obj.position.x = (i - (n - 1) / 2) * spacing;
    scene.add(it.obj);
    addLabel(it.label, it.obj, it.height + 0.25);
  });
}
function addAllShadows(o) { o.traverse((c) => { if (c.isMesh) c.castShadow = true; }); }

// ---------------------------------------------------------------- build
const unitIds = Object.keys(UNIT_VISUALS), buildingIds = Object.keys(BUILDING_VISUALS), propIds = Object.keys(PROP_VISUALS);
const itemIds = Object.keys(ITEM_VISUALS);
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
  if (gallery === 'rigs') {
    for (const b of Object.values(HUMANOID_BUILDS)) await tryAdd(() => makeRigItem('humanoid', { build: b }));
    for (const s of scaledRigs) await tryAdd(() => makeRigItem('humanoid', s));
    for (const m of Object.values(MOUNT_KINDS)) await tryAdd(() => makeRigItem('mounted', { mount: m, riderBuild: 'normal' }));
    spacing = 3;
  } else if (gallery === 'units') {
    // all units: 3 factions + heroes + neutral creeps, two rows
    for (const id of unitIds) await tryAdd(() => makeUnitItem(id));
    const perRow = Math.ceil(list.length / 2);
    spacing = 3.2;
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
    } else for (const id of itemIds) await tryAdd(() => makeItemItem(id));
    spacing = 1.6;
  } else if (gallery === 'buildings') {
    if (!models) showError('buildings', 'src/models not loaded');
    for (const id of buildingIds) await tryAdd(async () => {
      const o = models.buildBuildingModel(id, teamColor);
      o.traverse((c) => { if (c.isMesh) c.castShadow = true; });
      const fp = BUILDING_VISUALS[id].footprint;
      return { obj: o, height: o.userData?.height || 4, width: fp[0], label: id, fp };
    });
    list.sort(() => 0);
    // row layout by footprint
    let x = 0;
    for (const it of list) { x += it.fp[0] / 2; it.obj.position.x = x; x += it.fp[0] / 2 + 1; }
    const total = x; list.forEach((it) => { it.obj.position.x -= total / 2; scene.add(it.obj); addLabel(it.label, it.obj, it.height + 0.3); });
    current = list; frame(list, total); return;
  } else if (gallery === 'props') {
    if (!models) showError('props', 'src/models not loaded');
    const seeds = [0, 1, 2, 3];
    for (const id of propIds) for (const s of (id === 'goldmine' ? [0] : seeds)) await tryAdd(async () => {
      const o = models.buildPropModel(id, s);
      o.traverse((c) => { if (c.isMesh) c.castShadow = true; });
      return { obj: o, height: o.userData?.height || 3, width: PROP_VISUALS[id].footprint[0], label: `${id} #${s}` };
    });
    spacing = 4;
  } else if (P('item')) {
    await tryAdd(() => makeItemItem(P('item')));
  } else if (P('unit')) {
    await tryAdd(() => makeUnitItem(P('unit')));
  } else if (P('building')) {
    await tryAdd(async () => {
      const o = models.buildBuildingModel(P('building'), teamColor);
      o.traverse((c) => { if (c.isMesh) c.castShadow = true; });
      if (P('progress') && o.userData.setProgress) o.userData.setProgress(parseFloat(P('progress')));
      return { obj: o, height: o.userData?.height || 4, width: BUILDING_VISUALS[P('building')]?.footprint?.[0] || 4, label: P('building') };
    });
  } else if (P('prop')) {
    await tryAdd(async () => {
      const o = models.buildPropModel(P('prop'), parseInt(P('seed', '0')) || 0);
      o.traverse((c) => { if (c.isMesh) c.castShadow = true; });
      return { obj: o, height: o.userData?.height || 3, width: PROP_VISUALS[P('prop')]?.footprint?.[0] || 2, label: P('prop') };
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
  setCam(P('cam', 'iso'), list.length > 1 ? ext : ext, maxH, list.length > 1);
}
function setCam(preset, ext, h, wide) {
  const c = new THREE.Vector3(0, h * 0.45, 0);
  const fov = camera.fov * Math.PI / 180;
  const hf = 2 * Math.atan(Math.tan(fov / 2) * camera.aspect);
  const d = Math.max(wide ? ext / 2 / Math.tan(hf / 2) * 1.1 : 0, h * 1.6 / Math.tan(fov / 2), 4.5) + (wide ? 2 : 0);
  const dirs = { front: [0, 0.05, 1], side: [1, 0.05, 0], top: [0, 1, 0.001], iso: [0.8, 0.7, 1] };
  const v = new THREE.Vector3(...(dirs[preset] || dirs.iso)).normalize();
  camera.position.copy(c).addScaledVector(v, d);
  controls.target.copy(c); controls.update();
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
  const goMode = (k, v) => { const u = new URLSearchParams(location.search); for (const x of ['unit', 'building', 'prop', 'item', 'rig', 'gallery']) u.delete(x); u.set(k, v); location.search = u.toString(); };
  sel('gallery', ['', 'units', 'buildings', 'props', 'rigs', 'items'], P('gallery') || '', (v) => (v ? goMode('gallery', v) : go('gallery', '')));
  sel('unit', ['', ...unitIds], P('unit') || '', (v) => v && goMode('unit', v));
  sel('building', ['', ...buildingIds], P('building') || '', (v) => v && goMode('building', v));
  sel('prop', ['', ...propIds], P('prop') || '', (v) => v && goMode('prop', v));
  sel('item', ['', ...itemIds], P('item') || '', (v) => v && goMode('item', v));
  sel('anim', ['', 'idle', 'walk', 'attack', 'work', 'die'], animName || '', (v) => go('anim', v));
  sel('team', TEAM.map((_, i) => String(i)), String(teamIdx), (v) => go('team', v));
  sel('cam', ['iso', 'front', 'side', 'top'], P('cam', 'iso'), (v) => go('cam', v));
  sel('skeleton', ['0', '1'], showSkel ? '1' : '0', (v) => go('skeleton', v));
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

buildPanel();
await settle(build);
tick();
