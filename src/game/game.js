// Game: owns renderer, scene, world, camera, input, HUD and the main loop.
import * as THREE from 'three';
import { World } from './world.js';
import { RTSCamera } from './camera.js';
import { createLights, createTerrain, StaticProps } from './scenery.js';
import { Visuals } from './visuals.js';
import { Input } from './input.js';
import { HUD } from './hud.js';
import { Minimap } from './minimap.js';
import { AI } from './ai.js';
import { Sfx } from './audio.js';
import { FACTIONS } from '../contracts.js';
import { getArt } from './art.js';
import { Fog } from './fog.js';
import { Physics } from './physics.js';

export class Game {
  constructor(canvas, opts, overlay) {
    this.canvas = canvas; this.opts = opts; this.physics = null; this.overlay = overlay;
    this.me = 0; this.sel = []; this.groups = {}; this.paused = false; this.menuOpen = false; this.speed = opts.speed || 1;
    this.sfx = new Sfx();
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    r.setSize(innerWidth, innerHeight, false);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    const art = getArt();
    this.stage = null;
    if (art?.setupScene) { try { this.stage = art.setupScene(this.scene, r, { quality: opts.quality || 'high' }); } catch (e) { console.warn('[art] setupScene failed', e); } }
    if (this.stage) this.sun = this.stage.sun;
    else {
      this.scene.background = new THREE.Color(0x9ab6cc);
      this.scene.fog = new THREE.Fog(0x9ab6cc, 90, 170);
      this.sun = createLights(this.scene);
    }
    this.quality = opts.quality || 'high';
    this.world = new World(this.scene, opts);
    this.fog = this.world.fog = new Fog(this.world, this.me, opts.fog !== false);
    this.world.fx.vis = this.fog.enabled ? (x, z) => this.fog.vis(x, z) : null;
    for (const m of this.world.mines) this.fog.patchObject(m.mesh);
    this.terrain = createTerrain(this.scene, this.world.map, art?.TERRAIN, this.fog, art);
    this.props = new StaticProps(this.scene, this.world);
    this.cam = new RTSCamera(innerWidth / innerHeight, this.world.W, this.world.H);
    this.cam.heightAt = (x, z) => this.world.heightAt(x, z);
    this.visuals = new Visuals(this);
    this.bars = document.getElementById('bars'); this.barsCtx = this.bars.getContext('2d');
    // VFX module (dynamic import done in main.js; plain old effects when missing)
    if (opts.mods?.vfx?.createVFX) {
      try { this.vfx = opts.mods.vfx.createVFX(this.scene, { quality: this.quality, seed: opts.seed || 1 }); this.world.fx.setVFX(this.vfx, this.world); }
      catch (e) { console.warn('[vfx] disabled', e); this.vfx = null; }
    }
    // Post-FX (AO + bloom + grade + AA); plain render when unavailable
    if (opts.mods?.postfx?.createPostFX && opts.postfx !== false) {
      try { this.postfx = opts.mods.postfx.createPostFX(r, this.scene, this.cam.cam, { quality: this.quality }); }
      catch (e) { console.warn('[postfx] disabled', e); this.postfx = null; }
    }
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.input = new Input(this);
    this.hud = new HUD(this);
    this.minimap = new Minimap(this);
    this.world.players[1].ai = new AI(this.world, 1);
    if (opts.aivsai) this.world.players[0].ai = new AI(this.world, 0);
    this.world.on((t, d) => this.onWorld(t, d));
    this.jumpToBase();
    if (opts.cam) this.cam.jump(opts.cam[0], opts.cam[1] - 4), opts.cam[2] && (this.cam.dist = opts.cam[2]);
    if (opts.physics) { try { this.physics = this.world.physics = new Physics(this.world); } catch (e) { console.warn('[physics] disabled', e); this.physics = null; } }
    this.fog.settle();
    this.last = performance.now();
    this.frames = 0; this.running = true; this.frameMs = 0;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.postfx?.setSize(w, h);
    if (this.cam) { this.cam.cam.aspect = w / h; this.cam.cam.updateProjectionMatrix(); }
    this.bars.width = w; this.bars.height = h;
  }

  onWorld(type, d) {
    if (type === 'msg' && d.owner === this.me) this.hud.toast(d.text);
    else if (type === 'sound') { if (d.owner === undefined || d.owner === this.me) { if (this.nearCamera(d.x, d.z)) this.sfx.play(d.name); } }
    else if (type === 'underattack' && d.owner === this.me) { this.hud.toast('Your forces are under attack!', true); this.sfx.play('alert'); this.minimap.ping(d.x, d.z); }
    else if (type === 'built') { /* hud refresh */ this.hud.refreshCard(true); }
    else if (type === 'trained' && d.b.owner === this.me) { this.sfx.play('train'); this.hud.refreshCard(true); }
    else if (type === 'gameover') {
      const win = d.winner === this.me;
      this.sfx.play(win ? 'victory' : 'defeat');
      this.overlay.showEnd(win, this.world);
    }
  }
  nearCamera(x, z) { return Math.hypot(x - this.cam.tx, z - this.cam.tz) < 45; }

  msg(t) { this.hud.toast(t); }
  jumpToBase() {
    const b = this.world.buildings.find((b) => b.owner === this.me && !b.dead && b.def.dropoff) || this.world.buildings.find((b) => b.owner === this.me && !b.dead);
    if (b) this.cam.jump(b.x, b.z);
  }
  togglePause() { this.paused = !this.paused; this.overlay.showPause(this.paused, () => this.togglePause(), this); }
  setQuality(q) {
    this.quality = q;
    try { localStorage.setItem('bannerfall.gfx', q); } catch { /* ignore */ }
    this.postfx?.setQuality(q);
    // shadows stay on at every level; only the shadow map size / filter changes
    const sz = q === 'high' ? 2048 : q === 'medium' ? 1536 : 1024;
    if (this.sun && this.sun.shadow.mapSize.x !== sz) {
      this.sun.shadow.mapSize.set(sz, sz);
      this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    }
    this.renderer.shadowMap.type = q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.scene.traverse((o) => { if (o.material) { for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true; } });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'low' ? 1 : 1.5));
    this.resize();
  }

  // ----- selection -----
  setSel(list) {
    for (const e of this.sel) e.selected = false;
    this.sel = list.filter((e) => !e.dead);
    // a mixed selection keeps units only (own buildings alone)
    if (this.sel.length > 1 && this.sel.some((e) => e.kind !== 'unit')) this.sel = this.sel.filter((e) => e.kind === 'unit');
    for (const e of this.sel) e.selected = true;
    this.hud?.setMenu(null); this.hud?.refreshCard(true);
    if (this.input?.mode && this.input.mode.type !== 'build') this.input.setMode(null);
  }
  toggleSel(e) { if (e.selected) this.setSel(this.sel.filter((s) => s !== e)); else this.setSel([...this.sel.filter((s) => s.kind === 'unit'), e]); }
  onScreenUnits(owner) {
    const out = [], v = new THREE.Vector3();
    for (const u of this.world.units) {
      if (u.dead || u.owner !== owner) continue;
      v.set(u.x, u.gy + 1, u.z).project(this.cam.cam);
      if (v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1) out.push(u);
    }
    return out;
  }

  // ----- loop -----
  fastForward(seconds) {
    const n = Math.floor(seconds / 0.05);
    this.world.quiet = true;
    for (let i = 0; i < n && !this.world.over; i++) { this.world.step(0.05); if (i % 20 === 19) this.fog.scan(); }
    this.world.quiet = false;
    this.fog.settle();
  }
  start() { requestAnimationFrame(() => this.frame()); }
  frame() {
    if (!this.running) return;
    const now = performance.now();
    let dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (!this.paused) {
      let sdt = dt * this.speed;
      while (sdt > 1e-4) { const s = Math.min(0.05, sdt); if (!this.world.over || true) this.world.step(s); sdt -= s; }
    }
    this.cam.update(this.paused ? 0 : dt, (l) => !this.hud.hasHotkey(l));
    // shadow light follows the camera target
    const t = this.cam;
    if (this.stage) this.stage.update({ x: t.tx, y: t.ty, z: t.tz });
    else { this.sun.position.set(t.tx + 22, t.ty + 42, t.tz + 14); this.sun.target.position.set(t.tx, t.ty, t.tz); }
    const sc = Math.min(48, 20 + t.dist * 0.6); const c = this.sun.shadow.camera;
    if (c.right !== sc) { c.left = -sc; c.right = sc; c.top = sc; c.bottom = -sc; c.updateProjectionMatrix(); }
    this.fog.update(this.paused ? 0 : dt);
    this.visuals.update(this.paused ? 0 : dt);
    this.physics?.update(this.paused ? 0 : dt * this.speed);
    this.vfx?.update(this.paused ? 0 : dt * this.speed, this.cam.cam);
    if (this.input.ghost && !this.input.ghost.group.visible) this.input.ghost.group.visible = false;
    if (this.postfx) this.postfx.render(dt); else this.renderer.render(this.scene, this.cam.cam);
    this.visuals.drawBars(this.barsCtx, this.bars.width, this.bars.height);
    this.hud.update(dt);
    this.minimap.update(dt);
    this.frameMs += ((performance.now() - now) - this.frameMs) * 0.1;   // smoothed CPU+GL submit time of one frame
    if (++this.frames === 2) window.__gameReady = true;
    requestAnimationFrame(() => this.frame());
  }
}
