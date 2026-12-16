// Fog of war (recipe 22): per-player visibility grid (1 m cells), soft-edged DataTexture
// sampled by patched materials, enemy buildings remembered as ghosts.
// Presentation only: the simulation (and the AI) never reads this.
import * as THREE from 'three';
import { LEVEL_H } from './terrain.js';

export const UNEXPLORED = 0, EXPLORED = 1, VISIBLE = 2;
const T_EXPLORED = 0.45;          // target brightness of explored-but-not-visible cells
const SCAN_DT = 0.2;              // vision recomputed 5x/s
const TEX_DT = 1 / 20;            // texture refresh rate

const ghostMat = new THREE.MeshLambertMaterial({ color: 0x8e99b8, transparent: true, opacity: 0.55, depthWrite: false });

const NIGHT_SIGHT = 0.7;
export class Fog {
  constructor(world, owner = 0, enabled = true) {
    this.w = world; this.owner = owner; this.enabled = enabled;
    const W = this.W = world.W, H = this.H = world.H;
    this.state = new Uint8Array(W * H);
    this.disp = new Float32Array(W * H);          // smoothed 0..1 brightness
    this.tmp = new Float32Array(W * H); this.tmp2 = new Float32Array(W * H);
    this.data = new Uint8Array(W * H).fill(255);
    this.tex = new THREE.DataTexture(this.data, W, H, THREE.RedFormat, THREE.UnsignedByteType);
    this.tex.magFilter = THREE.LinearFilter; this.tex.minFilter = THREE.LinearFilter;
    this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping; this.tex.needsUpdate = true;
    this.uniforms = { fogTex: { value: this.tex }, fogInv: { value: new THREE.Vector2(1 / W, 1 / H) } };
    this.ghosts = new Map();                      // building id -> { b, obj }
    this.tScan = SCAN_DT; this.tTex = 0; this.dirty = true;
    this.ver = 0;                                 // bumps when the explored/visible grid changes (minimap)
    if (enabled) this.scan();
  }

  // ---- queries (cell lookups; everything is visible/explored when the fog is off) ----
  cell(x, z) { const i = Math.floor(x), j = Math.floor(z); return i < 0 || j < 0 || i >= this.W || j >= this.H ? -1 : j * this.W + i; }
  vis(x, z) { if (!this.enabled) return true; const k = this.cell(x, z); return k >= 0 && this.state[k] === VISIBLE; }
  explored(x, z) { if (!this.enabled) return true; const k = this.cell(x, z); return k >= 0 && this.state[k] >= EXPLORED; }
  rectVisible(r) {
    if (!this.enabled) return true;
    for (let j = r.z0; j < r.z0 + r.d; j++) for (let i = r.x0; i < r.x0 + r.w; i++) if (i >= 0 && j >= 0 && i < this.W && j < this.H && this.state[j * this.W + i] === VISIBLE) return true;
    return false;
  }
  // entity helpers: own entities (and everything with the fog off) are always visible
  unitVisible(u) { return !this.enabled || u.owner === this.owner || this.vis(u.x, u.z); }

  // ---- patch a lit material so it samples the fog texture (terrain, trees, rocks, mines) ----
  applyTo(mat) {
    if (!this.enabled || !mat || mat.userData?.fogPatched) return mat;
    const uni = this.uniforms;
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
      prev?.call(mat, shader, renderer);
      shader.uniforms.fogTex = uni.fogTex; shader.uniforms.fogInv = uni.fogInv;
      shader.vertexShader = 'varying vec3 vFogWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 fogW4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fogW4 = instanceMatrix * fogW4;
        #endif
        vFogWorld = (modelMatrix * fogW4).xyz;`);
      shader.fragmentShader = 'varying vec3 vFogWorld;\nuniform sampler2D fogTex;\nuniform vec2 fogInv;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
        {
          float fv = texture2D(fogTex, vFogWorld.xz * fogInv).r;
          float lum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
          vec3 dimmed = mix(vec3(lum), outgoingLight, 0.4) * 0.5;
          vec3 fogged = mix(vec3(0.012, 0.022, 0.046), dimmed, smoothstep(0.0, ${T_EXPLORED.toFixed(2)}, fv));
          outgoingLight = mix(fogged, outgoingLight, smoothstep(${(T_EXPLORED + 0.02).toFixed(2)}, 0.97, fv));
        }
        #include <opaque_fragment>`);
    };
    const key = mat.customProgramCacheKey?.bind(mat);
    mat.customProgramCacheKey = () => (key ? key() : '') + '|fog';
    mat.userData.fogPatched = true; mat.needsUpdate = true;
    return mat;
  }
  // give an Object3D its own fog-patched material copies (so shared cached materials stay untouched)
  patchObject(obj) {
    if (!this.enabled) return;
    obj.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => this.applyTo(m.clone())) : this.applyTo(o.material.clone());
    });
  }

  // ---- update ----
  update(dt) {
    if (!this.enabled) return;
    this.tScan += dt; this.tTex += dt;
    if (this.tScan >= SCAN_DT) { this.tScan = 0; this.scan(); }
    if (this.tTex >= TEX_DT) { this.smooth(this.tTex); this.tTex = 0; }
  }

  stamp(x, z, r) {
    const W = this.W, H = this.H, st = this.state, r2 = r * r;
    const i0 = Math.max(0, Math.floor(x - r)), i1 = Math.min(W - 1, Math.ceil(x + r));
    const j0 = Math.max(0, Math.floor(z - r)), j1 = Math.min(H - 1, Math.ceil(z + r));
    for (let j = j0; j <= j1; j++) {
      const dz = j + 0.5 - z;
      for (let i = i0; i <= i1; i++) { const dx = i + 0.5 - x; if (dx * dx + dz * dz <= r2) st[j * W + i] = VISIBLE; }
    }
  }

  scan() {
    if (!this.enabled) return;
    const w = this.w, st = this.state, o = this.owner;
    for (let k = 0; k < st.length; k++) if (st[k] === VISIBLE) st[k] = EXPLORED;
    const night = !!w.night;   // night: sight x0.7 (undead x1.0, a Moonlit Lantern keeps its bearer's sight)
    for (const u of w.units) {
      if (u.dead || u.owner !== o) continue;
      const k = night && u.def.faction !== 'undead' && !u.inv?.includes('lantern_moon') ? NIGHT_SIGHT : 1;
      this.stamp(u.x, u.z, (u.def.sight || 9) * k + ((u.gy ?? 0) > LEVEL_H * 0.75 ? 2 : 0));
    }
    for (const b of w.buildings) {
      if (b.dead || b.owner !== o) continue;
      const k = night && b.def.faction !== 'undead' ? NIGHT_SIGHT : 1;
      this.stamp(b.x, b.z, b.built ? (b.def.sight || (b.def.dropoff ? 12 : b.def.attack ? 11 : 9)) * k : 5);
    }
    this.ver++; this.dirty = true;
    this.syncBuildings();
  }

  // enemy buildings: real mesh while visible, a translucent ghost of the last seen state otherwise
  syncBuildings() {
    const w = this.w;
    for (const b of w.buildings) {
      if (b.owner === this.owner) continue;
      if (w.arena) { b.fogVis = true; b.mesh.visible = !b.dead || b.dieT < 3; continue; }   // arena structures are always known
      const v = this.rectVisible(b.rect);
      if (v) {
        b.fogSeen = true; this.dropGhost(b.id);
        b.mesh.visible = true;
      } else {
        if (b.fogVis && !b.dead) this.makeGhost(b);        // just lost sight: remember how it looked
        b.mesh.visible = false;
      }
      b.fogVis = v;
    }
    for (const [id, g] of this.ghosts) {
      if (this.rectVisible(g.rect)) {        // revisited: the real state is on screen (or the building is gone)
        this.dropGhost(id);
      }
    }
  }
  makeGhost(b) {
    if (this.ghosts.has(b.id)) return;
    const obj = b.mesh.clone(true);
    obj.visible = true;
    obj.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; o.receiveShadow = false; } });
    this.w.scene.add(obj);
    this.ghosts.set(b.id, { b, obj, rect: b.rect });
  }
  dropGhost(id) {
    const g = this.ghosts.get(id); if (!g) return;
    this.w.scene.remove(g.obj); this.ghosts.delete(id);
  }
  // buildings known to the player (visible, or remembered): for the minimap / picking
  buildingKnown(b) { return !this.enabled || b.owner === this.owner || b.fogVis || this.ghosts.has(b.id); }

  smooth(dt) {
    const n = this.W * this.H, st = this.state, d = this.disp, k = Math.min(1, dt * 7);
    let moving = false;
    for (let i = 0; i < n; i++) {
      const t = st[i] === VISIBLE ? 1 : st[i] === EXPLORED ? T_EXPLORED : 0;
      const dv = t - d[i];
      if (dv > 0.002 || dv < -0.002) { d[i] += dv * k; moving = true; } else d[i] = t;
    }
    if (!moving && !this.dirty) return;
    this.dirty = false;
    // 3x3 binomial blur -> soft edges beyond the bilinear filter
    const W = this.W, H = this.H, tmp = this.tmp, d2 = this.tmp2, out = this.data;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = d[j * W + Math.max(0, i - 1)], b = d[j * W + i], c = d[j * W + Math.min(W - 1, i + 1)];
      tmp[j * W + i] = a * 0.25 + b * 0.5 + c * 0.25;
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = tmp[Math.max(0, j - 1) * W + i], b = tmp[j * W + i], c = tmp[Math.min(H - 1, j + 1) * W + i];
      d2[j * W + i] = a * 0.25 + b * 0.5 + c * 0.25;
    }
    // second pass: ~1.5 cell total blur radius so the explored/unexplored edge is a smooth gradient, not a jagged blob
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = d2[j * W + Math.max(0, i - 1)], b = d2[j * W + i], c = d2[j * W + Math.min(W - 1, i + 1)];
      tmp[j * W + i] = a * 0.25 + b * 0.5 + c * 0.25;
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = tmp[Math.max(0, j - 1) * W + i], b = tmp[j * W + i], c = tmp[Math.min(H - 1, j + 1) * W + i];
      out[j * W + i] = Math.max(0, Math.min(255, (a * 0.25 + b * 0.5 + c * 0.25) * 255));
    }
    this.tex.needsUpdate = true;
  }
  // instant, for screenshots / fast-forward
  settle() { if (!this.enabled) return; this.scan(); this.dirty = true; this.smooth(10); this.smooth(10); }
}
