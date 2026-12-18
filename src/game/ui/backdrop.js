// 3D menu backdrop and portrait renderer. ONE WebGL renderer (own canvas #menu3d) draws the slow-orbiting hero lineup with a looping
// day / night cycle behind the title and setup screens, and also renders the card portraits (to 2D canvases / data URLs).
// dispose() stops the loop, frees the skeletons / render targets, forces the GL context loss and removes the canvas, so the match's own
// renderer is the only one left. Browser only: nothing here runs at import time.
import * as THREE from 'three';
import { makeUnitVisual } from '../assets.js';

export const ACCENT = { human: 0x3a7aff, orc: 0xff5a20, undead: 0x9a4aff };
export const FACTION_UNITS = {
  human: { melee: 'human_swordsman', caster: 'human_mage', hero: 'human_hero' },
  orc: { melee: 'orc_brute', caster: 'orc_shaman', hero: 'orc_hero' },
  undead: { melee: 'undead_skeleton', caster: 'undead_necromancer', hero: 'undead_hero' },
};
// day / night keyframes over one loop: sky colour, sun colour, sun intensity, hemisphere intensity, stars
const KEYS = [
  { t: 0.00, sky: 0xf0a878, sun: 0xffb070, si: 1.6, hi: 0.7, stars: 0.15 },   // dawn
  { t: 0.25, sky: 0x7fb4ea, sun: 0xfff0d0, si: 2.8, hi: 1.1, stars: 0 },       // noon
  { t: 0.50, sky: 0xe0805a, sun: 0xff8a50, si: 1.7, hi: 0.7, stars: 0.2 },     // dusk
  { t: 0.75, sky: 0x0e1430, sun: 0x7a90ff, si: 0.7, hi: 0.45, stars: 1 },      // night
];

function makeRenderer(canvas, alpha) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'default' });
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  return r;
}
function idle(v) { try { v.animator?.play('idle'); v.animator?.update(0.6); } catch { /* optional */ } }
function fitCamera(cam, group, aspect, yaw = 0.42) {
  const box = new THREE.Box3().setFromObject(group), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
  const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const dist = Math.max((size.y * 0.54) / t, (Math.max(size.x, size.z) * 0.54) / (t * aspect)) + size.z * 0.25;
  cam.aspect = aspect; cam.position.set(ctr.x + Math.sin(yaw) * dist, ctr.y + size.y * 0.06, ctr.z + Math.cos(yaw) * dist); cam.lookAt(ctr.x, ctr.y - size.y * 0.02, ctr.z); cam.updateProjectionMatrix();
}

export class MenuBackdrop {
  constructor() {
    this.canvas = document.createElement('canvas'); this.canvas.id = 'menu3d'; document.body.insertBefore(this.canvas, document.getElementById('overlay'));
    this.r = makeRenderer(this.canvas, true);
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.25));
    this.visuals = []; this.running = false; this.t = 0; this.raf = 0; this.cache = new Map(); this.disposed = false;
    this.onResize = () => this.resize(); window.addEventListener('resize', this.onResize);
    this.resize();
  }
  resize() {
    if (this.disposed) return;
    this.r.setSize(innerWidth, innerHeight, false);
    if (this.cam) { this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); }
  }
  // ------------------------------------------------------------------ portraits
  /** one portrait as a data URL, cached by key. kind 'hero' = the hero alone, 'army' = hero between a fighter and a caster */
  portrait(faction, kind) {
    const key = faction + ':' + kind; if (this.cache.has(key)) return this.cache.get(key);
    const W = kind === 'army' ? 640 : 330, H = kind === 'army' ? 312 : 440, r = this.r, prevPR = r.getPixelRatio();
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 200), u = FACTION_UNITS[faction], team = ACCENT[faction];
    scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x6a5a48, 1.25));
    const key1 = new THREE.DirectionalLight(0xfff0d8, 3.0); key1.position.set(3, 5, 6); scene.add(key1);
    const rim = new THREE.DirectionalLight(team, 3.2); rim.position.set(-5, 3, -4); scene.add(rim);
    const vis = [], g = new THREE.Group(); scene.add(g);
    const add = (id, x, z, ry, s = 1) => { const v = makeUnitVisual(id, team); v.model.root.position.set(x, 0, z); v.model.root.rotation.y = ry; v.model.root.scale.multiplyScalar(s); idle(v); g.add(v.model.root); vis.push(v); };
    if (kind === 'army') { add(u.hero, 0, -0.5, 0.0); add(u.melee, -1.55, 0.45, 0.35); add(u.caster, 1.55, 0.45, -0.35); }
    else add(u.hero, 0, 0, 0.0);
    g.updateMatrixWorld(true);
    fitCamera(cam, g, W / H, kind === 'army' ? 0.12 : 0.45);
    r.setPixelRatio(1); r.setSize(W, H, false); r.setClearColor(0x000000, 0);
    r.render(scene, cam);
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(this.canvas, 0, 0);
    const url = c.toDataURL('image/png');
    r.setPixelRatio(prevPR); this.resize();
    for (const v of vis) this.freeVisual(v);
    this.cache.set(key, url);
    return url;
  }
  freeVisual(v) { v.model.root.traverse((o) => { if (o.isSkinnedMesh) o.skeleton?.dispose?.(); }); v.model.root.removeFromParent(); }

  // ------------------------------------------------------------------ live backdrop
  build() {
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x7fb4ea); scene.fog = new THREE.Fog(0x7fb4ea, 26, 90);
    this.cam = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 400);
    this.hemi = new THREE.HemisphereLight(0xcfe0ff, 0x5a4a38, 1); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2); this.sun.position.set(-8, 10, 6); scene.add(this.sun);
    // ground: a meadow disc with a stone dais, a few distant hills and stars
    const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2c6a3c, roughness: 1 })); ground.position.y = -0.02; scene.add(ground);
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 8.2, 0.5, 40), new THREE.MeshStandardMaterial({ color: 0x777080, roughness: 0.9 })); dais.position.y = -0.25; scene.add(dais);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.08, 6, 64).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe6c35a, emissive: 0xe6c35a, emissiveIntensity: 0.6 })); ring.position.y = 0.02; scene.add(ring);
    const hillM = new THREE.MeshStandardMaterial({ color: 0x24543a, roughness: 1, flatShading: false });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.3, d = 46 + (i % 3) * 10, s = 9 + ((i * 7) % 5) * 3;
      const h = new THREE.Mesh(new THREE.SphereGeometry(s, 14, 8), hillM); h.scale.y = 0.42 + (i % 4) * 0.08; h.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); h.rotation.y = i; scene.add(h);
    }
    const sp = new Float32Array(240 * 3);
    for (let i = 0; i < 240; i++) { const a = Math.random() * Math.PI * 2, e = 0.15 + Math.random() * 1.2; sp.set([Math.cos(a) * Math.cos(e) * 300, Math.sin(e) * 300, Math.sin(a) * Math.cos(e) * 300], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); scene.add(this.stars);
    // the hero lineup
    const spots = [['human', -3.7, 0.5, 0.35], ['orc', 0, -0.6, 0], ['undead', 3.7, 0.5, -0.35]];
    for (const [f, x, z, ry] of spots) {
      const v = makeUnitVisual(FACTION_UNITS[f].hero, ACCENT[f]); const root = v.model.root;
      root.position.set(x, 0, z); root.rotation.y = ry; root.scale.multiplyScalar(f === 'orc' ? 1.05 : 1); idle(v); scene.add(root); this.visuals.push(v);
      const l = new THREE.PointLight(ACCENT[f], 22, 11, 2); l.position.set(x + (x > 0 ? 1.2 : -1.2), 2.4, z - 1.6); scene.add(l);
    }
    this.camTarget = new THREE.Vector3(-1.5, 1.5, 0);   // the lineup sits right of centre, clear of the menu column
    this.sky = new THREE.Color();
  }
  grade() {
    const p = (this.t / 150) % 1;   // 150 s per day
    let a = KEYS[3], b = KEYS[0], ta = 0.75, tb = 1.0;
    for (let i = 0; i < 4; i++) { const k = KEYS[i], n = KEYS[(i + 1) % 4]; const t0 = k.t, t1 = i === 3 ? 1 : n.t; if (p >= t0 && p < t1) { a = k; b = n; ta = t0; tb = t1; break; } }
    const f = (p - ta) / (tb - ta), e = f * f * (3 - 2 * f), c = new THREE.Color();
    this.sky.set(a.sky).lerp(c.set(b.sky), e); this.scene.background.copy(this.sky); this.scene.fog.color.copy(this.sky);
    this.sun.color.set(a.sun).lerp(c.set(b.sun), e); this.sun.intensity = a.si + (b.si - a.si) * e; this.hemi.intensity = a.hi + (b.hi - a.hi) * e;
    this.stars.material.opacity = a.stars + (b.stars - a.stars) * e;
    const ang = p * Math.PI * 2; this.sun.position.set(Math.cos(ang) * 12 - 2, 6 + Math.sin(ang + 0.6) * 5, 7);
  }
  start() {
    if (this.running || this.disposed) return;
    if (!this.scene) this.build();
    this.running = true; this.last = performance.now();
    const reduce = matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const loop = () => {
      if (!this.running) return; this.raf = requestAnimationFrame(loop);
      const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
      this.t += reduce ? 0 : dt;
      for (const v of this.visuals) { try { v.animator?.update(reduce ? 0 : dt); } catch { /* ignore */ } }
      const a = Math.sin(this.t * 0.11) * 0.4, d = 13.5 + Math.sin(this.t * 0.07) * 1.0;   // slow sway around the lineup
      this.cam.position.set(Math.sin(a) * d, 3.0 + Math.sin(this.t * 0.09) * 0.45, Math.cos(a) * d);
      this.cam.lookAt(this.camTarget);
      this.grade();
      this.r.setClearColor(this.sky, 1);
      this.r.render(this.scene, this.cam);
    };
    loop();
  }
  dispose() {
    if (this.disposed) return; this.disposed = true; this.running = false; cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    for (const v of this.visuals) this.freeVisual(v);
    this.visuals = [];
    this.scene?.traverse((o) => { if (o.geometry && !o.userData.shared) { /* model geometry is shared with the match: only dispose our own primitives */ if (o.isMesh && !o.isSkinnedMesh && o.geometry.type !== 'BufferGeometry') o.geometry.dispose(); } });
    this.scene?.clear();
    this.r.dispose(); this.r.forceContextLoss(); this.canvas.remove();
    this.cache.clear();
  }
}
