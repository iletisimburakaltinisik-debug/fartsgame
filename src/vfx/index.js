// VFX module (owner: VFX artist). See docs/TEAM_NOTES.md [vfx] for usage per effect.
// createVFX(scene, { quality }) -> { spawn, update, stop, dispose }.  Node-safe (no DOM).
import * as THREE from 'three';
import { QuadLayer, rgb } from './particles.js';
import { RibbonPool, Trail, fillBolt } from './ribbons.js';
import { getTextTexture } from './text.js';
import { EFFECTS } from './effects.js';
import './effects_p8.js';

export { TILE } from './textures.js';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const QUALITY = { high: 1, medium: 0.75, low: 0.5 };
const _v = new THREE.Vector3();

class VFX {
  constructor(scene, { quality = 'high', seed = 1337 } = {}) {
    this.scene = scene;
    this.quality = QUALITY[quality] ? quality : 'high';
    this.q = QUALITY[this.quality];
    this.rng = mulberry(seed);
    this.time = 0;
    this.handles = [];
    this.camera = null;
    this.group = new THREE.Group(); this.group.name = 'vfx'; scene.add(this.group);
    const q = this.q, rng = () => this.rng();
    this.layers = {
      gnorm: new QuadLayer({ cap: Math.round(160 * q) + 40, additive: false, ground: true, order: 1, rng }),
      gadd: new QuadLayer({ cap: Math.round(160 * q) + 40, additive: true, ground: true, order: 2, rng }),
      norm: new QuadLayer({ cap: Math.round(1400 * q), additive: false, ground: false, order: 3, rng }),
      add: new QuadLayer({ cap: Math.round(2600 * q), additive: true, ground: false, order: 4, rng }),
    };
    for (const k in this.layers) this.group.add(this.layers[k].mesh);
    this.ribbons = new RibbonPool(this.group, Math.round(40 * q));
    // short-lived flash lights (max 4); always in the scene at intensity 0 so shaders never recompile
    this.lights = [];
    const nl = this.quality === 'low' ? 0 : 4;
    for (let i = 0; i < nl; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 12, 2); l.visible = true; l.userData = { life: 0, age: 0, i0: 0, key: null };
      this.group.add(l); this.lights.push(l);
    }
    // floating text sprites
    this.texts = [];
    for (let i = 0; i < 12; i++) {
      const m = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false });
      const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 10; s.frustumCulled = false;
      s.userData = { busy: false, age: 0, life: 1, base: new THREE.Vector3(), h: 1, rise: 1.4 };
      this.group.add(s); this.texts.push(s);
    }
    this.nextId = 1;
  }

  // ------------------------------------------------------------ helpers used by effects
  rnd() { return this.rng(); }
  rr(a, b) { return a + (b - a) * this.rng(); }
  /** scale a count by quality */
  n(count) { return Math.max(1, Math.round(count * this.q)); }
  add(o) { this.layers.add.emit(o); }
  norm(o) { this.layers.norm.emit(o); }
  gadd(o) { this.layers.gadd.emit(o); }
  gnorm(o) { this.layers.gnorm.emit(o); }
  trail(opts) { return new Trail(this.ribbons, opts); }
  ribbon() { return this.ribbons.acquire(); }
  bolt(r, a, b, opts) { fillBolt(r, a, b, () => this.rng(), opts); }
  /** unit vector, uniformly random on a sphere (into out). */
  dir(out) { const z = this.rng() * 2 - 1, a = this.rng() * 6.2832, s = Math.sqrt(1 - z * z); return out.set(Math.cos(a) * s, z, Math.sin(a) * s); }
  /** brief point light; `key` (any object) re-uses the same slot so continuous effects can flicker one light. */
  light(x, y, z, color, intensity, dist, life, key = null) {
    if (!this.lights.length) return;
    let best = null;
    if (key) best = this.lights.find((l) => l.userData.key === key) || null;
    if (!best) for (const l of this.lights) if (l.userData.life <= l.userData.age) { best = l; break; }
    if (!best) { let oldest = -1; for (const l of this.lights) { const f = l.userData.age / l.userData.life; if (f > oldest) { oldest = f; best = l; } } }
    const u = best.userData;
    best.position.set(x, y, z); best.color.setHex(color); best.distance = dist; best.decay = 2;
    u.i0 = intensity; u.life = life; u.age = 0; u.key = key;
    best.intensity = intensity;
  }
  /** floating text sprite (rises and fades). */
  text(str, x, y, z, color, height = 0.7, life = 1.1, rise = 1.4) {
    let s = this.texts.find((t) => !t.userData.busy);
    if (!s) return;
    const e = getTextTexture(str);
    s.material.map = e.texture; s.material.color.setHex(color); s.material.opacity = 0; s.material.needsUpdate = true;
    Object.assign(s.userData, { busy: true, age: 0, life, h: height, rise, aspect: e.aspect });
    s.userData.base.set(x, y, z); s.position.set(x, y, z); s.scale.set(height * e.aspect, height, 1); s.visible = true;
  }

  // ------------------------------------------------------------ public API
  /** spawn(effectId, { position, target?, color?, scale?, follow?, duration?, ...extra }) -> handle */
  spawn(id, params = {}) {
    const def = EFFECTS[id];
    if (!def) { if (typeof console !== 'undefined') console.warn(`[vfx] unknown effect '${id}'`); return null; }
    const p = params || {};
    const h = {
      id, vfxId: this.nextId++, p, def, age: 0, stopped: false, arrived: false, alive: true,
      pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(), target: null, hasTarget: false,
      follow: p.follow || null, offset: p.offset ? new THREE.Vector3().copy(p.offset) : new THREE.Vector3(),
      scale: p.scale ?? 1, color: p.color === undefined ? undefined : new THREE.Color(p.color).getHex(),
      duration: p.duration ?? def.duration ?? Infinity, gy: 0, update: null,
    };
    if (p.position) h.pos.set(p.position.x, p.position.y, p.position.z);
    if (h.follow) { h.follow.getWorldPosition(_v); h.pos.copy(_v).add(h.offset); }
    if (p.target) { h.target = new THREE.Vector3(p.target.x, p.target.y, p.target.z); h.hasTarget = true; }
    h.prev.copy(h.pos);
    h.gy = p.groundY ?? (def.air ? Math.max(0, h.pos.y - 1) : h.pos.y);
    h.speed = p.speed ?? def.speed ?? 0;
    if (def.speed && !h.follow && h.hasTarget && p.duration === undefined) h.duration = h.pos.distanceTo(h.target) / h.speed + (def.tail ?? 0.5);
    h.update = def.fn(this, h);
    this.handles.push(h);
    return h;
  }

  stop(handle) { if (handle) handle.stopped = true; }

  update(dt, camera) {
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    this.time += dt;
    if (camera) { this.camera = camera; camera.getWorldPosition(this.camPos || (this.camPos = new THREE.Vector3())); }
    for (let i = this.handles.length - 1; i >= 0; i--) {
      const h = this.handles[i];
      h.prev.copy(h.pos);
      if (h.follow && !h.stopped) { h.follow.getWorldPosition(_v); h.pos.copy(_v).add(h.offset); }
      else if (h.def.speed && h.hasTarget && !h.arrived && !h.stopped) {
        const d = _v.copy(h.target).sub(h.pos), L = d.length(), step = h.speed * dt;
        if (L <= step) { h.pos.copy(h.target); h.arrived = true; } else h.pos.addScaledVector(d, step / L);
      }
      if (dt > 0) h.vel.copy(h.pos).sub(h.prev).multiplyScalar(1 / dt);
      if (h.vel.lengthSq() < 1e-6 && h.hasTarget) h.vel.copy(h.target).sub(h.pos).normalize().multiplyScalar(0.01);
      h.age += dt;
      if (h.age >= h.duration && !h.stopped) h.stopped = true;
      let alive = true;
      try { alive = h.update(dt); } catch (e) { alive = false; if (typeof console !== 'undefined') console.warn('[vfx] effect failed', h.id, e && e.message); }
      if (!alive) { h.alive = false; if (h.cleanup) h.cleanup(); this.handles.splice(i, 1); }
    }
    for (const k in this.layers) this.layers[k].update(dt, this.time);
    this.ribbons.flush(this.camera ? this.camPos : null);
    for (const l of this.lights) {
      const u = l.userData;
      if (u.life > u.age) { u.age += dt; const f = Math.max(0, 1 - u.age / u.life); l.intensity = u.i0 * f * f; if (u.age >= u.life) { l.intensity = 0; u.key = null; } }
    }
    for (const s of this.texts) {
      const u = s.userData;
      if (!u.busy) continue;
      u.age += dt;
      const t = u.age / u.life;
      if (t >= 1) { u.busy = false; s.visible = false; continue; }
      const e = 1 - (1 - t) * (1 - t) * (1 - t);
      const pop = t < 0.12 ? 0.6 + (t / 0.12) * 0.55 : t < 0.25 ? 1.15 - ((t - 0.12) / 0.13) * 0.15 : 1;
      s.position.set(u.base.x, u.base.y + u.rise * e, u.base.z);
      s.scale.set(u.h * u.aspect * pop, u.h * pop, 1);
      s.material.opacity = Math.min(1, t / 0.08) * (t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1);
    }
  }

  /** number of live particles (diagnostics) */
  get particleCount() { return this.layers.add.n + this.layers.norm.n; }

  dispose() {
    for (const h of this.handles) if (h.cleanup) h.cleanup();
    this.handles.length = 0;
    this.scene.remove(this.group);
    for (const k in this.layers) this.layers[k].dispose();
    this.ribbons.dispose();
    for (const l of this.lights) l.dispose && l.dispose();
    for (const s of this.texts) s.material.dispose();
  }
}

export function createVFX(scene, opts = {}) { return new VFX(scene, opts); }
export { VFX };
void rgb;
export { createAmbient, Ambient } from './ambient.js';
