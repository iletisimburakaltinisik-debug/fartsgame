// Ambient particle demo: vfx.html?ambient=1  (params: t=<seconds> freeze, postfx=1, quality=, density=, dusk=0..1, zoom=, cam=low)
import * as THREE from 'three';
import { createAmbient } from './index.js';

const q = new URLSearchParams(location.search);
const P = (k, d = null) => (q.has(k) ? q.get(k) : d);
const errBox = document.getElementById('errors');
const showError = (e) => { const m = (e && e.stack) || String(e); console.error(m); errBox.textContent += m + '\n'; };
window.addEventListener('error', (e) => showError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => showError(e.reason));
document.getElementById('panel').style.display = 'none';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
let art = null;
try { art = await import('../art/index.js'); art.setupScene(scene, renderer, { quality: 'low' }); }
catch (e) { renderer.toneMapping = THREE.ACESFilmicToneMapping; scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x887755, 1.4)); const s = new THREE.DirectionalLight(0xfff0d8, 2.5); s.position.set(-5, 10, 4); scene.add(s); }
scene.background = new THREE.Color(0x6f8aa0);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 800);

// fake rolling ground
const H = (x, z) => Math.sin(x * 0.09) * 1.2 + Math.cos(z * 0.07 + 1) * 1.0 + Math.sin((x + z) * 0.2) * 0.25;
const geo = new THREE.PlaneGeometry(160, 160, 160, 160); geo.rotateX(-Math.PI / 2);
const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), z = pos.getZ(i); pos.setY(i, H(x, z));
  const undead = Math.hypot(x - 22, z + 6) < 14 ? 1 : 0;
  col[i * 3] = 0.16 + undead * 0.06; col[i * 3 + 1] = 0.36 - undead * 0.12; col[i * 3 + 2] = 0.15 + undead * 0.05;
}
geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
// tree stand-ins
const trunkM = new THREE.MeshStandardMaterial({ color: 0x5a3f2a, roughness: 1 }), leafM = new THREE.MeshStandardMaterial({ color: 0x2f6a3a, roughness: 1 });
const trees = [];
for (let i = 0; i < 36; i++) { const a = i * 2.4, r = 7 + (i % 6) * 2.3; trees.push([-14 + Math.cos(a) * r * 0.9, -4 + Math.sin(a) * r * 0.6]); }
for (const [x, z] of trees) {
  const t = new THREE.Group();
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 3, 8), trunkM); tr.position.y = 1.5; t.add(tr);
  const c = new THREE.Mesh(new THREE.ConeGeometry(1.9, 5.5, 9), leafM); c.position.y = 5; t.add(c);
  t.position.set(x, H(x, z), z); scene.add(t);
}
for (let i = 0; i < 6; i++) { // a few unit stand-ins
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.7, 10), new THREE.MeshStandardMaterial({ color: i < 3 ? 0x3a6fe0 : 0x7a8a7a }));
  const x = i < 3 ? 2 + i * 1.5 : 20 + i, z = i < 3 ? 6 : -4 + i; m.position.set(x, H(x, z) + 0.85, z); scene.add(m);
}

const ambient = createAmbient(scene, { quality: P('quality', 'high'), seed: +P('seed', 11), bounds: { minX: -80, maxX: 80, minZ: -80, maxZ: 80 }, getHeight: H });
ambient.setZone(22, -6, 14, 'undead');
ambient.setZone(-14, -4, 14, 'forest');
if (P('density')) ambient.setDensity(+P('density'));
if (P('dusk')) ambient.params.fireflies = +P('dusk');
// fog of war stand-in: hide x > 30
const isVisible = (x, z) => x < 30;

const zoom = +P('zoom', 50);
camera.position.set(0, H(0, 0) + zoom * (P('cam') === 'low' ? 0.25 : 0.75), zoom * (P('cam') === 'low' ? 0.9 : 0.62) + 8);
camera.lookAt(5, 1, 0);
camera.updateMatrixWorld();

let post = null;
if (P('postfx') === '1') {
  try { const m = await import('../art/postfx.js'); post = m.createPostFX(renderer, scene, camera, { quality: 'high' }); } catch (e) { showError(e); }
}
const render = (dt) => { if (post) post.render(dt); else renderer.render(scene, camera); };
const tFreeze = P('t');
if (tFreeze !== null) {
  for (let t = 0; t < +tFreeze; t += 1 / 30) ambient.update(1 / 30, camera, isVisible);
  render(0.016); render(0.016);
  document.getElementById('info').textContent = 'ambient t=' + tFreeze;
  window.__viewerReady = true;
} else {
  let last = performance.now();
  const frame = (now) => { requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; ambient.update(dt, camera, isVisible); render(dt); };
  requestAnimationFrame(frame); window.__viewerReady = true;
}
window.ambient = ambient;
