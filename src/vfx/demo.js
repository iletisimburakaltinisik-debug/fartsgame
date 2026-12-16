// VFX demo page. ?effect=<id>&t=<seconds> freezes the effect at time t (for screenshots) and sets window.__viewerReady.
// Without t it loops the effect live. Other params: zoom=<n> (camera distance), loop=0, quality=high|medium|low, props=0.
import * as THREE from 'three';
import { VFX_EFFECTS as VFX_BASE, VFX_EFFECTS_P8, RARITY } from '../contracts.js';
const VFX_EFFECTS = [...VFX_BASE, ...VFX_EFFECTS_P8.filter((e) => !VFX_BASE.includes(e))];
import { createVFX } from './index.js';

const q = new URLSearchParams(location.search);
const P = (k, d = null) => (q.has(k) ? q.get(k) : d);
const errBox = document.getElementById('errors');
const showError = (e) => { const m = (e && e.stack) || String(e); console.error(m); errBox.textContent += m + '\n'; };
window.addEventListener('error', (e) => showError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => showError(e.reason));

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
let art = null;
try { art = await import('../art/index.js'); art.setupScene(scene, renderer, { quality: 'low' }); }
catch (e) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping; scene.background = new THREE.Color(0x9fc4e8);
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x887755, 1.2)); const sun = new THREE.DirectionalLight(0xfff0d8, 2.5); sun.position.set(-5, 10, 4); scene.add(sun);
}
scene.background = new THREE.Color(0x3a4658); scene.fog = null;
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 800);

// ground + a little scale reference (units are 1.8 m)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: art?.TERRAIN?.grassLow ?? 0x4f8a3a, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; scene.add(ground);
const grid = new THREE.GridHelper(40, 40, 0x000000, 0x000000); grid.material.transparent = true; grid.material.opacity = 0.12; grid.position.y = 0.01; scene.add(grid);
const props = new THREE.Group(); scene.add(props);
const unitMat = new THREE.MeshStandardMaterial({ color: 0x5f7fc8, roughness: 0.7 });
function dummy(x, z, col) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.1, 12), new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 })); body.position.y = 0.75; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshStandardMaterial({ color: 0xe0b890 })); head.position.y = 1.5; g.add(head);
  g.position.set(x, 0, z); props.add(g); return g;
}
void unitMat;

const vfx = createVFX(scene, { quality: P('quality', 'high'), seed: +P('seed', 7) });

// per-effect demo set-up: position / target / extra params / props
const BIG = new THREE.Vector3(0, 0, 0);
const DEMO = {
  hit_spark: { y: 1.1, target: [-3, 1.1, 0] }, hit_blood: { y: 1.1, target: [-3, 1.1, 0] }, hit_bone: { y: 1.1, target: [-3, 1.1, 0] },
  arrow_trail: { pos: [-6, 1.4, 0], target: [6, 1.4, 0] }, spear_trail: { pos: [-6, 1.4, 0], target: [6, 1.4, 0] }, fireball_trail: { pos: [-6, 1.4, 0], target: [6, 1.4, 0] },
  spirit_bolt: { pos: [-6, 1.4, 0], target: [6, 1.4, 0] }, shadow_bolt: { pos: [-6, 1.4, 0], target: [6, 1.4, 0] },
  fireball_explode: { y: 0.8 }, shadow_burst: { y: 0.8 }, chain_spark_arc: { pos: [-4, 1.4, 0], points: [[-4, 1.4, 0], [0, 1.2, 1.8], [3, 1.3, -0.8], [5, 1.2, 2]] },
  soul_drain: { pos: [-2.5, 1.4, 0], target: [2.5, 1.2, 0] }, miss_text: { y: 2.1 }, item_glint: { y: 0.1 }, item_pickup: { y: 0.1 },
  building_fire: { box: [4, 2.2, 4], params: { radius: 1.8, height: 2.2 } }, building_collapse: { box: [0.01, 0.01, 0.01], params: { radius: 3 } },
  construction_dust: {}, tree_fall: { target: [4, 0, 0] }, rally_flag: {}, death_soul: {},
  heal: {}, mana: {}, levelup: {}, aura_pulse: { params: { radius: 4 } }, flame_burst: { params: { radius: 3.5 } }, raise_bones: {}, rallying_strike: {}, earthshaker_slam: {},
  selection_pulse: { params: { color: 0x3a8bff } },
  loot_beam: { params: { color: RARITY.legendary.color } }, gold_pop: { y: 1.3, params: { amount: 35 } }, respawn: {},
  torch_flame: { y: 2.0, params: { groundY: 0 }, follow: true, off: [3, 2.0, 0] }, fountain_aura: { params: { radius: 2.2, color: 0x6fd6ff } },
  aegis_ward: { follow: true }, blood_roar: {}, rampage: { follow: true }, sunlance: { params: { delay: 1 } },
  grave_chill: { params: { radius: 5, points: [new THREE.Vector3(-2.2, 0, 2.4), new THREE.Vector3(2.4, 0, 2.6)] } }, bone_storm: { follow: true },
};
const MID = { loot_beam: 1.2, torch_flame: 1.2, fountain_aura: 1.5, aegis_ward: 1.5, rampage: 1.5, bone_storm: 1.5, sunlance: 1.3, respawn: 0.8, gold_pop: 0.5, blood_roar: 0.45, grave_chill: 0.6, fireball_trail: 0.5, arrow_trail: 0.15, spear_trail: 0.25, spirit_bolt: 0.45, shadow_bolt: 0.5, soul_drain: 0.4, chain_spark_arc: 0.25, building_fire: 2.0, rally_flag: 1.0, item_glint: 1.5 };
const LEN = (id) => ({ loot_beam: 4, torch_flame: 3, fountain_aura: 4, aegis_ward: 5, rampage: 5, bone_storm: 5, sunlance: 3, respawn: 2, building_fire: 4, item_glint: 3, rally_flag: 3, arrow_trail: 1.2, spear_trail: 1.4, fireball_trail: 1.2, spirit_bolt: 1.2, shadow_bolt: 1.4, tree_fall: 2.5, death_soul: 3, building_collapse: 4 }[id] || 2.5);

const followObj = new THREE.Object3D(); scene.add(followObj);
let cur = null, handle = null, boxMesh = null, t0 = 0, frozen = false, camDist = +P('zoom', 17);
function placeCamera() {
  camera.position.set(0, camDist * 0.78, camDist * 0.72); camera.lookAt(0, 0.8, 0.3);
}
function setupEffect(id) {
  cur = id;
  vfx.dispose && 0;
  props.clear();
  if (P('props', '1') !== '0') { dummy(-2.2, 2.4, 0x3a6fe0); dummy(2.4, 2.6, 0xd2552a); dummy(1.2, -2.6, 0x7a2fd0); }
  const d = DEMO[id] || {};
  if (d.box) { const b = new THREE.Mesh(new THREE.BoxGeometry(...d.box), new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: 0.9 })); b.position.y = d.box[1] / 2; props.add(b); }
  document.querySelectorAll('#panel button').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
  document.getElementById('info').textContent = id;
}
function spawn() {
  const d = DEMO[cur] || {};
  const pos = d.pos ? new THREE.Vector3(...d.pos) : new THREE.Vector3(0, d.y ?? 0, 0);
  const params = { position: pos, ...(d.params || {}) };
  if (d.target) params.target = new THREE.Vector3(...d.target);
  if (d.points) params.points = d.points.map((p) => new THREE.Vector3(...p));
  if (cur === 'building_fire') params.position = new THREE.Vector3(0, 0, 0);
  if (d.follow) { followObj.position.set(...(d.off || [0, 0, 0])); followObj.updateMatrixWorld(); params.follow = followObj; delete params.position; params.position = followObj.position.clone(); }
  handle = vfx.spawn(cur, params);
  t0 = 0;
}

const panel = document.getElementById('panel');
for (const id of VFX_EFFECTS) {
  const b = document.createElement('button'); b.textContent = id; b.dataset.id = id;
  b.onclick = () => { frozen = false; setupEffect(id); vfx.dispose; spawn(); history.replaceState(null, '', `?effect=${id}`); };
  panel.appendChild(b);
}

const effect = P('effect', VFX_EFFECTS[0]);
const tFreeze = P('t');
setupEffect(VFX_EFFECTS.includes(effect) ? effect : VFX_EFFECTS[0]);
placeCamera();
spawn();
window.vfx = vfx;
if (tFreeze !== null) {
  document.body.classList.add('shot');
  const target = +tFreeze, step = 1 / 60;
  camera.updateMatrixWorld();
  for (let t = 0; t < target - 1e-6; t += step) vfx.update(step, camera);
  frozen = true;
  renderer.render(scene, camera);
  window.__viewerReady = true;
} else {
  window.__viewerReady = true;
}

addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!frozen) {
    t0 += dt;
    camera.updateMatrixWorld();
    vfx.update(dt, camera);
    if (P('loop', '1') !== '0' && t0 > LEN(cur) + 0.8) { for (const h of vfx.handles.slice()) vfx.stop(h); spawn(); }
  }
  renderer.render(scene, camera);
}
camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
requestAnimationFrame(frame);
void BIG; void MID; void boxMesh;
