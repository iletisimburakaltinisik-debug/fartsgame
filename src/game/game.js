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
import { ArenaHUD } from './arena/hud.js';
import { createWater } from './arena/scene.js';

// Known post-FX bug (reported to lead): with the GTAO pass on (quality high / medium) VFX text sprites (gold_pop, miss_text) render as
// black quads. While true, text VFX are replaced by the canvas floaters at those qualities; set false once the AO pass skips sprites.
const AO_TEXT_BUG = false;

export class Game {
  constructor(canvas, opts, overlay) {
    this.canvas = canvas; this.opts = opts; this.physics = null; this.overlay = overlay; overlay.game = this; this.postfxOn = true;
    this.me = 0; this.sel = []; this.groups = {}; this.paused = false; this.menuOpen = false; this.speed = opts.speed || 1; this.lastAlert = null; this.alertToggle = false;
    this.sfx = opts.sfx || new Sfx(); this.sfx.attach(this); this.torches = []; this.torchOn = false; this.torchT = 0; this.goldPopT = 0;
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
    this.world.day.t0 = opts.time ?? 0.3; this.world.day.speed = opts.daySpeed ?? 1; this.world.updateDay();
    this.fog = this.world.fog = new Fog(this.world, this.me, opts.fog !== false);
    this.arena = this.world.arena || null; this.camLock = !!this.arena;
    if (this.arena && this.fog.enabled) { this.fog.state.fill(1); this.fog.scan(); }   // the arena layout is known from the start (dimmed), only vision is hidden
    this.world.fx.vis = this.fog.enabled ? (x, z) => this.fog.vis(x, z) : null;
    for (const m of this.world.mines) this.fog.patchObject(m.mesh);
    this.terrain = createTerrain(this.scene, this.world.map, art?.TERRAIN, this.fog, art);
    this.props = new StaticProps(this.scene, this.world);
    if (this.arena) this.water = createWater(this.scene, this.world.map, this.fog);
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
    this.initAtmosphere(art, opts);
    // day / night: daynight owns sun, moon, sky, fog colours and the time-of-day grade; the world clock is the master (fast-forward, pause)
    this.dayNight = null;
    if (this.stage && art?.createDayNight) {
      try {
        this.dayNight = art.createDayNight(this.stage, { quality: this.quality, atmosphere: this.atmo, postfx: this.postfx });
        this.dayNight.speed = opts.daySpeed ?? 1; this.dayNight.setTime(this.world.dayT);
      } catch (e) { console.warn('[daynight] disabled', e); this.dayNight = null; }
    }
    this.updateTextFx();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.input = new Input(this);
    this.hud = this.arena ? new ArenaHUD(this) : new HUD(this);
    this.minimap = new Minimap(this);
    if (!this.arena) {
      this.world.players[1].ai = new AI(this.world, 1);
      if (opts.aivsai) this.world.players[0].ai = new AI(this.world, 0);
    }
    this.world.on((t, d) => this.onWorld(t, d));
    this.jumpToBase();
    if (this.arena) this.selectHero(false);
    if (opts.cam) { this.camLock = false; this.cam.jump(opts.cam[0], opts.cam[1] - 4); if (opts.cam[2]) this.cam.dist = this.cam.distT = opts.cam[2]; }
    if (opts.physics) { try { this.physics = this.world.physics = new Physics(this.world); } catch (e) { console.warn('[physics] disabled', e); this.physics = null; } }
    this.fog.settle();
    this.last = performance.now();
    this.frames = 0; this.running = true; this.frameMs = 0;
  }

  // Phase 7: height fog (art), ambient particles (vfx), colour-grade switching (postfx)
  initAtmosphere(art, opts) {
    const w = this.world;
    this.atmoOn = opts.atmo !== false; this.ambientOn = opts.ambient !== false && this.atmoOn;
    this.forceGrade = opts.grade || null; this.gradeName = null; this.gradeT = 0; this.combatT = -99; this.zones = []; this.forests = [];
    this.atmoMs = 0; this.ambMs = 0;
    if (art?.createAtmosphere) {
      try { this.atmo = art.createAtmosphere(this.scene, { quality: this.atmoOn ? this.quality : 'low', mapSize: { x: w.W, z: w.H }, getHeight: (x, z) => w.heightAt(x, z) }); }
      catch (e) { console.warn('[atmo] disabled', e); this.atmo = null; }
    }
    const amb = opts.mods?.vfx?.createAmbient;
    if (amb) {
      try {
        this.ambient = amb(this.scene, { quality: this.quality, seed: opts.seed || 1, bounds: { minX: 0, maxX: w.W, minZ: 0, maxZ: w.H }, getHeight: (x, z) => w.heightAt(x, z) });
        this.ambient.setDensity?.(this.ambientOn ? 1 : 0);
        for (const b of w.buildings) {
          if (b.def.dropoff && w.players[b.owner]?.faction === 'undead') { this.ambient.setZone(b.x, b.z, 25, 'undead'); this.zones.push({ x: b.x, z: b.z, r: 25 }); }
        }
        // forest zones at the densest tree clusters (12 m bins)
        const bins = new Map();
        for (const t of w.treeList) { const k = Math.floor(t.x / 12) + ',' + Math.floor(t.z / 12); const e = bins.get(k) || { n: 0, x: 0, z: 0 }; e.n++; e.x += t.x; e.z += t.z; bins.set(k, e); }
        const top = [...bins.values()].sort((a, b) => b.n - a.n || a.x - b.x).slice(0, 6);
        for (const e of top) { this.ambient.setZone(e.x / e.n, e.z / e.n, 12, 'forest'); this.forests.push({ x: e.x / e.n, z: e.z / e.n, r: 12 }); }
      } catch (e) { console.warn('[ambient] disabled', e); this.ambient = null; }
    }
  }
  setAtmosphere(on) {
    this.atmoOn = this.ambientOn = on;
    try { localStorage.setItem('bannerfall.atmo', on ? '1' : '0'); } catch { /* ignore */ }
    this.atmo?.setQuality(on ? this.quality : 'low');
    this.ambient?.setDensity?.(on ? 1 : 0);
  }
  updateGrade(dt) {
    if (!this.postfx?.setGrade) return;
    this.gradeT -= dt; if (this.gradeT > 0) return; this.gradeT = 0.3;
    let g = this.forceGrade;
    if (!g) {
      const c = this.cam, t = this.world.time;
      const was = this.gradeName;
      const inZone = (m) => this.zones.some((z) => Math.hypot(c.tx - z.x, c.tz - z.z) < z.r + m);
      const battle = t - this.combatT < (was === 'battle' ? 6 : 3);
      g = battle ? 'battle' : inZone(was === 'undead_dusk' ? 4 : 0) ? 'undead_dusk' : 'default';
      if (g === was) return;
      this.postfx.setGrade(g, g === 'battle' ? 1.5 : 2); this.gradeName = g; return;
    }
    if (this.gradeName !== g) { this.postfx.setGrade(g, 0); this.gradeName = g; }
  }

  /** ambience zone at the camera: undead lands, forest clusters, else meadow */
  audioZone() {
    const c = this.cam;
    if (this.zones.some((z) => Math.hypot(c.tx - z.x, c.tz - z.z) < z.r)) return 'undead';
    if (this.forests.some((z) => Math.hypot(c.tx - z.x, c.tz - z.z) < z.r + 4)) return 'forest';
    return 'meadow';
  }
  // night torches: flames on completed buildings / towers once it is dark (hysteresis 0.6 on / 0.3 off), nearest to the camera first
  updateTorches(dt) {
    this.torchT -= dt; if (this.torchT > 0) return; this.torchT = 0.5;
    const dn = this.dayNight, vfx = this.world.fx.vfx, w = this.world;
    if (dn.nightGlow > 0.6) this.torchOn = true; else if (dn.nightGlow < 0.3) this.torchOn = false;
    if (!vfx || !w.fx.on) return;
    const want = new Set();
    if (this.torchOn) {
      const c = this.cam, cand = [];
      for (const b of w.buildings) {
        if (b.dead || !b.built || !b.mesh) continue;
        if (this.fog.enabled && b.owner !== this.me && !b.fogVis && !this.fog.vis(b.x, b.z)) continue;
        cand.push([Math.hypot(b.x - c.tx, b.z - c.tz), b]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      const cap = this.quality === 'low' ? 12 : 24;
      for (let i = 0; i < Math.min(cap, cand.length); i++) want.add(cand[i][1]);
    }
    for (const b of want) {
      if (b.torch) continue;
      const big = Math.max(b.w, b.d) >= 4;
      b.torch = vfx.spawn('torch_flame', { position: { x: b.x, y: b.gy + 1.4, z: b.z }, follow: b.mesh, offset: new THREE.Vector3(b.w * 0.5 + 0.35, 1.4, b.d * 0.5 + 0.35), scale: big ? 1.2 : 0.9, groundY: b.gy });
      this.torches.push(b);
    }
    for (let i = this.torches.length - 1; i >= 0; i--) {
      const b = this.torches[i];
      if (!want.has(b) || b.dead) { vfx.stop(b.torch); b.torch = null; this.torches.splice(i, 1); }
    }
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.postfx?.setSize(w, h);
    if (this.cam) { this.cam.cam.aspect = w / h; this.cam.cam.updateProjectionMatrix(); }
    this.bars.width = w; this.bars.height = h;
  }

  onWorld(type, d) {
    if (type === 'sound' && (d.name === 'hit' || d.name === 'death') && !this.world.quiet && Math.hypot(d.x - this.cam.tx, d.z - this.cam.tz) < 40) this.combatT = this.world.time;
    if (type === 'msg' && d.owner === this.me) this.hud.toast(d.text);
    else if (type === 'sound') { if ((d.owner === undefined || d.owner === this.me) && !(this.arena && (d.name === 'victory' || d.name === 'defeat')) && Math.hypot(d.x - this.cam.tx, d.z - this.cam.tz) < 110) this.sfx.onSound(d, this); }
    else if (type === 'income') { if (d.owner === this.me && d.type === 'gold' && this.world.fx.on && this.world.textFxSafe && this.world.time - this.goldPopT > 0.35 && this.nearCamera(d.x, d.z)) { this.goldPopT = this.world.time; const gy = this.world.heightAt(d.x, d.z); this.world.fx.sp('gold_pop', { position: { x: d.x, y: gy + 1.6, z: d.z }, amount: d.n, groundY: gy }); } }
    else if (type === 'arena') this.onArena(d);
    else if (type === 'underattack' && d.owner === this.me && !this.arena) { this.lastAlert = { x: d.x, z: d.z, t: this.world.time };  this.hud.toast('Your forces are under attack!', true); this.sfx.play('alert'); this.minimap.ping(d.x, d.z); }
    else if (type === 'built') { /* hud refresh */ this.hud.refreshCard(true); }
    else if (type === 'trained' && d.b.owner === this.me) { this.sfx.play('train'); this.hud.refreshCard(true); }
    else if (type === 'gameover') {
      const win = d.winner === this.me;
      this.sfx.play(win ? 'victory' : 'defeat');
      this.overlay.showEnd(win, this.world);
    }
  }
  onArena(d) {
    if (d.type === 'spawn' && d.slot.isPlayer) { this.selectHero(!!this.camLock || d.unit.dead === false); }
    else if (d.type === 'levelup' && d.slot.isPlayer && !this.world.quiet) this.hud.toast(`Level ${d.slot.level}! ${d.slot.points > 0 ? 'Skill point available (Ctrl+Q/W/E/R)' : ''}`);
    else if (d.type === 'death' && d.slot.isPlayer) this.sfx.play('defeat');
  }
  // arena: Y toggles the camera lock to the hero, F1 selects the hero (and centres the camera)
  toggleCamLock() { this.camLock = !this.camLock; this.hud.toast(this.camLock ? 'Camera locked to hero (Y)' : 'Camera free (Y)'); }
  selectHero(jump) {
    const u = this.arena?.playerUnit(); if (!u) return;
    this.setSel([u]);
    if (jump) this.cam.jump(u.x, u.z);
  }
  nearCamera(x, z) { return Math.hypot(x - this.cam.tx, z - this.cam.tz) < 45; }

  msg(t) { this.hud.toast(t); }
  /** Space: the last alert (if any, within 40 s), pressing again returns to the base */
  jumpToAlert() {
    const a = this.lastAlert;
    if (!this.arena && a && !this.alertToggle && this.world.time - a.t < 60) { this.cam.jump(a.x, a.z); this.alertToggle = true; return; }
    this.alertToggle = false; this.jumpToBase();
  }
  /** period key / HUD button: select the next idle worker and centre on it */
  selectIdleWorker() {
    const l = this.world.idleWorkers(this.me);
    if (!l.length) { this.msg('No idle workers'); return; }
    this.idleIdx = ((this.idleIdx ?? -1) + 1) % l.length;
    const u = l[this.idleIdx]; this.setSel([u]); this.cam.jump(u.x, u.z);
  }
  jumpToBase() {
    if (this.arena) { const u = this.arena.playerUnit(); if (u) { this.cam.jump(u.x, u.z); return; } }
    const b = this.world.buildings.find((b) => b.owner === this.me && !b.dead && b.def.dropoff) || this.world.buildings.find((b) => b.owner === this.me && !b.dead);
    if (b) this.cam.jump(b.x, b.z);
  }
  togglePause() { this.paused = !this.paused; this.overlay.showPause(this.paused, () => this.togglePause(), this); }
  updateTextFx() { this.world.textFxSafe = !(AO_TEXT_BUG && this.postfx && this.quality !== 'low'); }
  setQuality(q) {
    this.quality = q; this.updateTextFx();
    try { localStorage.setItem('bannerfall.gfx', q); } catch { /* ignore */ }
    this.postfx?.setQuality(q); this.dayNight?.setQuality?.(q);
    this.atmo?.setQuality(this.atmoOn ? q : 'low');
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
    if (this.arena) list = list.map((e) => (e.kind === 'unit' && e.owner === this.me && !e.isHero ? this.arena.playerUnit() : e)).filter(Boolean);   // arena: you only command your hero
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
    if (this.camLock && this.arena && !this.paused) {
      const h = this.arena.playerUnit();
      if (h) { const k = Math.min(1, dt * 9); this.cam.tx += (h.x - this.cam.tx) * k; this.cam.tz += (h.z + 4 - this.cam.tz) * k; this.cam.clamp(); this.cam.apply(false, dt); }
    }
    // shadow light follows the camera target
    const t = this.cam;
    if (this.stage) this.stage.update({ x: t.tx, y: t.ty, z: t.tz });
    const gdt = this.paused ? 0 : dt * this.speed;
    if (this.dayNight) {
      const dn = this.dayNight, dd = Math.abs((((dn.time - this.world.dayT) % 1) + 1.5) % 1 - 0.5);
      if (dd > 0.0015) dn.setTime(this.world.dayT);   // the world clock is the master (fast-forward)
      dn.update(gdt, this.cam.cam);
      this.updateTorches(dt);
    }
    if (!this.stage) { this.sun.position.set(t.tx + 22, t.ty + 42, t.tz + 14); this.sun.target.position.set(t.tx, t.ty, t.tz); }
    const sc = Math.min(48, 20 + t.dist * 0.6); const c = this.sun.shadow.camera;
    if (c.right !== sc) { c.left = -sc; c.right = sc; c.top = sc; c.bottom = -sc; c.updateProjectionMatrix(); }
    this.lodT = (this.lodT || 0) - dt;
    if (this.lodT <= 0) { this.lodT = 0.2; this.props.update(t.tx, t.tz, this.opts.lod === false ? 1e9 : 14 + t.dist * 0.35); }   // far LOD (clustered trees) beyond ~40 m of the camera target
    this.fog.update(this.paused ? 0 : dt);
    this.visuals.update(this.paused ? 0 : dt);
    this.physics?.update(this.paused ? 0 : dt * this.speed);
    { const a0 = performance.now();
      this.atmo?.update(dt, this.cam.cam);
      const a1 = performance.now();
      if (this.ambient && this.ambientOn && !this.paused) this.ambient.update(dt, this.cam.cam, this.fog.enabled ? (x, z) => this.fog.vis(x, z) : undefined);
      const a2 = performance.now();
      this.updateGrade(this.paused ? 0 : dt);
      this.atmoMs += (a1 - a0 - this.atmoMs) * 0.05; this.ambMs += (a2 - a1 - this.ambMs) * 0.05; }
    this.vfx?.update(this.paused ? 0 : dt * this.speed, this.cam.cam);
    if (this.input.ghost && !this.input.ghost.group.visible) this.input.ghost.group.visible = false;
    if (this.postfx && this.postfxOn !== false) this.postfx.render(dt); else this.renderer.render(this.scene, this.cam.cam);
    this.visuals.drawBars(this.barsCtx, this.bars.width, this.bars.height);
    this.sfx.update(dt, this);
    this.hud.update(dt);
    this.minimap.update(dt);
    this.frameMs += ((performance.now() - now) - this.frameMs) * 0.1;   // smoothed CPU+GL submit time of one frame
    if (++this.frames === 2) window.__gameReady = true;
    requestAnimationFrame(() => this.frame());
  }
}
