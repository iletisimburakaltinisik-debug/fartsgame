// World: simulation state (players, entities, grid) + order API. Unit behaviour
// lives in units.js, spells in spells.js, AI in ai.js.
import * as THREE from 'three';
import { Grid, distToRect } from './grid.js';
import { UNITS, BUILDINGS, FACTION_TECH, START_RESOURCES, TREE_LUMBER, MINE_GOLD, SUPPLY_MAX, AGGRO_RANGE, GATHER } from './data.js';
import { FACTIONS, TEAM_COLORS, DAY_CYCLE } from '../contracts.js';
import { generateMap, MAP_W, MAP_H } from './mapgen.js';
import { generateArenaMap } from './arena/mapgen.js';
import { Arena } from './arena/arena.js';
import { sampleHeight, LEVEL_H } from './terrain.js';
import { TEAM_COLORS_VIVID } from './art.js';
import { makeUnitVisual, makeBuildingVisual, makePropVisual, makeProjectileVisual, disposeVisual } from './assets.js';
import { Effects } from './effects.js';
import { updateUnit, separateUnits, processPaths } from './units.js';
import { initHero, onKill, updateAuras, heroTrainInfo, dropItem, useItem, dropFromSlot, pickupItem, spawnCamps, NEUTRAL } from './heroes.js';

const HASH = 4, HW = Math.ceil(MAP_W / HASH);
let NEXT_ID = 1;


import { LATE } from './arena/data.js';
const PROJ_SND = { fireball: 'explosion', spirit: 'cast', shadow: 'shadow' };
const _bb = new THREE.Box3();
const GLB_VISUAL_SCALE = { undead_rider: 0.75 };
export class World {
  constructor(scene, opts) {
    this.scene = scene; this.opts = opts;
    this.W = MAP_W; this.H = MAP_H;
    this.map = opts.arena ? generateArenaMap(opts.seed || 1) : generateMap(opts.seed || 1);
    this.grid = new Grid(this.W, this.H);
    this.terrain = this.map.terrain;
    this.floaters = [];
    this.units = []; this.items = []; this.itemSerial = 0; this.camps = []; this.buildings = []; this.mines = []; this.projectiles = []; this.corpses = [];
    this.treeGrid = new Array(this.W * this.H).fill(null); this.treeCount = 0; this.treeVis = null;
    this.textFxSafe = true;   // false while the post-FX AO pass blacks out VFX text sprites (see game.js AO_TEXT_BUG)
    this.day = { t0: 0.3, speed: 1 }; this.dayT = 0.3; this.night = false;   // day/night clock (game.js overrides t0 / speed)
    this.time = 0; this.over = null; this.listeners = []; this.pathQueue = [];
    this.hash = Array.from({ length: HW * HW }, () => []);
    this.scratch = [];
    this.fx = new Effects(scene, (x, z) => this.heightAt(x, z)); this.fx.w = this;
    this.alerts = [{ t: -99, x: 0, z: 0 }, { t: -99, x: 0, z: 0 }, { t: -99, x: 0, z: 0 }];
    this.players = [0, 1].map((id) => ({
      id, faction: id === 0 ? opts.playerFaction : opts.aiFaction, teamColor: (TEAM_COLORS_VIVID() || TEAM_COLORS)[id], ai: null,
      gold: START_RESOURCES.gold, lumber: START_RESOURCES.lumber, supplyUsed: 0, supplyCap: 0, stats: { kills: 0, lost: 0, built: 0 },
    }));
    // players[2] = neutral creeps (hostile to everybody, no team colour)
    this.players.push({ id: NEUTRAL, faction: 'neutral', teamColor: null, ai: null, gold: 0, lumber: 0, supplyUsed: 0, supplyCap: 0, stats: { kills: 0, lost: 0, built: 0 } });
    this.setupMap();
  }

  // ---------------- terrain ----------------
  heightAt(x, z) { return sampleHeight(this.terrain.vh, this.W, this.H, x, z); }
  levelAt(i, j) { return i < 0 || j < 0 || i >= this.W || j >= this.H ? 0 : this.terrain.level[j * this.W + i]; }
  isCliff(i, j) { return this.terrain.cliff[j * this.W + i] === 1; }
  // all cells flat, at the same height, no ramp/cliff nearby
  flatArea(gx, gz, w, d) {
    const t = this.terrain, W = this.W; let h0 = null;
    for (let j = gz; j < gz + d; j++) for (let i = gx; i < gx + w; i++) {
      if (i < 0 || j < 0 || i >= W || j >= this.H || !t.flat[j * W + i]) return false;
      const h = t.vh[j * (W + 1) + i]; if (h0 === null) h0 = h; else if (Math.abs(h - h0) > 0.01) return false;
    }
    return true;
  }
  floatText(x, y, z, text, color = '#ffffff') { if (text === 'miss' && this.fx.on && this.textFxSafe) { this.fx.sp('miss_text', { position: { x, y, z }, text: 'MISS', color: 0xdddddd, groundY: y - 1 }); return; } if (this.floaters.length < 40) this.floaters.push({ x, y, z, text, color, t: 0 }); }
  // low-to-high attacks miss 25% of the time
  highGroundMiss(src, t) {
    const sh = src.gy ?? this.heightAt(src.x, src.z), th = t.gy ?? this.heightAt(t.x, t.z);
    return sh < th - LEVEL_H * 0.5 && Math.random() < 0.25;
  }

  on(fn) { this.listeners.push(fn); }
  emit(type, data = {}) { for (const l of this.listeners) l(type, data); }
  msg(owner, text) { if (this.quiet) return; if (owner === 0 || this.opts.aivsai) this.emit('msg', { text, owner }); }

  // ---------------- map setup ----------------
  setupMap() {
    const m = this.map;
    for (let k = 0; k < this.W * this.H; k++) if (this.terrain.cliff[k]) this.grid.blocked[k] = 1;
    for (const t of m.trees) {
      const tree = { kind: 'tree', i: t.i, j: t.j, x: t.i + 0.5, z: t.j + 0.5, amount: TREE_LUMBER, variant: t.variant, seed: t.seed, dead: false };
      this.treeGrid[t.j * this.W + t.i] = tree; this.treeCount++;
      this.grid.occupy(t.i, t.j, 1, 1, tree);
    }
    this.treeList = this.treeGrid.filter(Boolean);
    this.rocks = m.rocks;
    for (const r of m.rocks) this.grid.occupy(r.i, r.j, 1, 1, { kind: 'rock' });
    for (const mm of m.mines) {
      const mine = { kind: 'mine', gx: mm.gx, gz: mm.gz, w: 3, d: 3, x: mm.gx + 1.5, z: mm.gz + 1.5, amount: MINE_GOLD, dead: false };
      mine.mesh = makePropVisual('goldmine', 1); mine.gy = this.mineBaseY(mine); mine.mesh.position.set(mine.x, mine.gy, mine.z); this.scene.add(mine.mesh);
      mine.rect = { x0: mine.gx, z0: mine.gz, w: 3, d: 3 };
      this.grid.occupy(mine.gx, mine.gz, 3, 3, mine); this.mines.push(mine);
    }
    if (this.opts.arena) {      // Arena (MOBA) mode: structures, heroes, creeps and camps are set up by the Arena system
      for (const k of m.blockedCells) this.grid.blocked[k] = 1;
      new Arena(this, this.opts.arena);
      this.recalcSupply();
      return;
    }
    for (const p of this.players.slice(0, 2)) {
      const base = m.bases[p.id], tech = FACTION_TECH[p.faction];
      const hall = this.placeBuilding(p.id, tech.hall, base.hall.gx, base.hall.gz, true);
      hall.rally = { res: this.nearestMine(hall.x, hall.z) };
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 0.8 - 0.4;
        const dx = base.workerDir[0], dz = base.workerDir[1];
        const x = hall.x + dx * 4 + Math.cos(a) * 1.2 * dz * 1.4, z = hall.z + dz * 4 + Math.sin(a * 2) * 1.5 * dx;
        const w = this.spawnUnit(tech.worker, p.id, x, z);
        w.facing = Math.atan2(-dx, -dz);
        if (hall.rally?.res) this.orderGather([w], hall.rally.res);
      }
    }
    spawnCamps(this);
    this.recalcSupply();
  }

  nearestMine(x, z) {
    let best = null, bd = Infinity;
    for (const m of this.mines) { if (m.dead) continue; const d = Math.hypot(m.x - x, m.z - z); if (d < bd) { bd = d; best = m; } }
    return best;
  }
  nearestTree(x, z, maxR = 30) {
    const ci = Math.floor(x), cj = Math.floor(z), W = this.W;
    let best = null, bd = Infinity;
    for (let r = 0; r <= maxR; r++) {
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= W || j >= this.H) continue;
        const t = this.treeGrid[j * W + i];
        if (t) { const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; best = t; } }
      }
      if (best && r >= Math.ceil(bd) - 0 && r >= 1) break;
    }
    return best;
  }
  removeTree(t) {
    if (t.dead) return; t.dead = true;
    this.treeGrid[t.j * this.W + t.i] = null; this.grid.release(t.i, t.j, 1, 1); this.treeCount--;
    this.physics?.onTreeFall(t);
    if (this.fx.on) { const a = ((t.seed || 1) * 2.399) % (Math.PI * 2); this.fx.at('tree_fall', t.x, t.z, { target: { x: t.x + Math.cos(a) * 3, y: this.heightAt(t.x, t.z), z: t.z + Math.sin(a) * 3 }, height: 4, fallTime: 0.9 }); }
    this.treeVis?.remove(t); this.mapVersion = (this.mapVersion || 0) + 1;
  }

  // GLB goldmine reaches 2 m below its origin: seat it on the highest terrain under its 3x3 footprint so the buried part never shows
  mineBaseY(m) { let y = this.heightAt(m.x, m.z); for (let a = -1.5; a <= 1.5; a += 0.75) for (let c = -1.5; c <= 1.5; c += 0.75) y = Math.max(y, this.heightAt(m.x + a, m.z + c)); return y; }

  // ---------------- spawning ----------------
  spawnUnit(type, owner, x, z, opts = {}) {
    const def = UNITS[type], p = this.players[owner];
    const vis = makeUnitVisual(type, p.teamColor);
    const model = vis.model;
    // GLB visual scale (gameplay radius untouched): the grave worm of the Dread Rider is ~4.9 m long
    const vs = model.root.userData.source === 'glb' ? GLB_VISUAL_SCALE[type] : 0;
    if (vs) { model.root.scale.setScalar(vs); model.radius = (model.radius || 0.45) * vs; model.height = (model.height || 1.8) * vs; }
    this.scene.add(model.root);
    // selection footprint from the visual: long mounts / worms get an elliptical ring along their facing (rx across, rz along, offset oz)
    let selRX = 0, selRZ = 0, selOZ = 0;
    { model.root.updateMatrixWorld(true); let z0 = 1e9, z1 = -1e9, x0 = 1e9, x1 = -1e9;
      model.root.traverse((o) => { if (o.isMesh && o.geometry && !o.userData.noSel) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb = _bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); z0 = Math.min(z0, bb.min.z); z1 = Math.max(z1, bb.max.z); x0 = Math.min(x0, bb.min.x); x1 = Math.max(x1, bb.max.x); } });
      const hz = (z1 - z0) / 2, hx = (x1 - x0) / 2;
      if (isFinite(hz) && hz > (model.radius || 0.45) * 1.5 && hz > 1.1) { selRZ = hz * 0.92; selRX = Math.max(model.radius || 0.45, hx * 1.05); selOZ = (z0 + z1) / 2; } }
    const u = {
      selRX, selRZ, selOZ,
      kind: 'unit', id: NEXT_ID++, type, def, owner, x, z, facing: opts.facing ?? Math.PI, hp: def.hp, maxHp: def.hp,
      mana: def.mana ? def.mana * 0.5 : 0, maxMana: def.mana || 0, order: { type: 'idle' }, path: null, pi: 0, goal: null, pathReq: false, pathFail: false,
      stuck: 0, repaths: 0, repathT: 0, atk: null, atkCd: 0, atkSerial: 0, scanT: Math.random() * 0.4, carry: null, working: false, moving: false, speedCap: 0,
      radius: def.hero ? 0.7 : def.role === 'worker' ? Math.min(0.45, Math.max(0.3, (model.radius || 0.45) * 0.8)) : 0.45, selRadius: model.radius || 0.45, height: model.height || 1.8,
      gy: this.heightAt(x, z), model, animator: vis.animator, dead: false, dieT: 0, anim: '', animSpeed: 1, animSerial: -1, hitFlash: 0, spellCd: 0, summonLife: opts.life || 0, summoned: !!opts.life, selected: false, bob: Math.random() * 6,
    };
    this.units.push(u);
    if (def.hero) initHero(u, opts.heroState);
    return u;
  }

  canPlace(type, gx, gz) {
    const [w, d] = BUILDINGS[type].footprint;
    if (gx < 2 || gz < 2 || gx + w > this.W - 2 || gz + d > this.H - 2) return false;
    return this.grid.areaFree(gx, gz, w, d) && this.flatArea(gx, gz, w, d);
  }

  placeBuilding(owner, type, gx, gz, built = false) {
    const def = BUILDINGS[type], p = this.players[owner];
    const [w, d] = def.footprint;
    const mesh = makeBuildingVisual(type, p.teamColor);
    const b = {
      kind: 'building', id: NEXT_ID++, type, def, owner, gx, gz, w, d, x: gx + w / 2, z: gz + d / 2, rect: { x0: gx, z0: gz, w, d },
      hp: built ? def.hp : def.hp * 0.1, maxHp: def.hp, built, progress: built ? 1 : 0, queue: [], trainT: 0, rally: null, atkCd: 0, mesh, dead: false, dieT: 0,
      height: mesh.userData?.height || 4, selected: false, visProgress: -1, hitFlash: 0, radius: Math.max(w, d) / 2,
      gy: this.heightAt(gx + w / 2, gz + d / 2),
    };
    mesh.position.set(b.x, b.gy, b.z); this.scene.add(mesh);
    this.grid.occupy(gx, gz, w, d, b);
    this.buildings.push(b);
    // push units out of the footprint
    for (const u of this.units) if (!u.dead && u.x > gx - 0.3 && u.x < gx + w + 0.3 && u.z > gz - 0.3 && u.z < gz + d + 0.3) this.nudgeOut(u);
    if (built) this.recalcSupply();
    return b;
  }
  // Arena structures: a building with its own def and mesh (core, scaled towers)
  placeCustom(owner, def, gx, gz, mesh) {
    const [w, d] = def.footprint;
    const b = {
      kind: 'building', id: NEXT_ID++, type: def.id, def, owner, gx, gz, w, d, x: gx + w / 2, z: gz + d / 2, rect: { x0: gx, z0: gz, w, d },
      hp: def.hp, maxHp: def.hp, built: true, progress: 1, queue: [], trainT: 0, rally: null, atkCd: 0, mesh, dead: false, dieT: 0,
      height: mesh.userData?.height || 4, selected: false, visProgress: 1, hitFlash: 0, radius: Math.max(w, d) / 2, gy: this.heightAt(gx + w / 2, gz + d / 2),
    };
    mesh.position.set(b.x, b.gy, b.z); this.scene.add(mesh);
    this.grid.occupy(gx, gz, w, d, b);
    this.buildings.push(b);
    for (const u of this.units) if (!u.dead && u.x > gx - 0.3 && u.x < gx + w + 0.3 && u.z > gz - 0.3 && u.z < gz + d + 0.3) this.nudgeOut(u);
    return b;
  }
  nudgeOut(u) {
    const c = this.grid.nearestWalkable(u.x, u.z, 12);
    if (c) { u.x = c[0] + 0.5; u.z = c[1] + 0.5; u.path = null; u.gy = this.heightAt(u.x, u.z); }
  }

  // ---------------- economy helpers ----------------
  canAfford(p, cost) { return p.gold >= cost.gold && p.lumber >= cost.lumber; }
  pay(p, cost) { p.gold -= cost.gold; p.lumber -= cost.lumber; }
  refund(p, cost, f = 1) { p.gold += Math.floor(cost.gold * f); p.lumber += Math.floor(cost.lumber * f); }
  recalcSupply() {
    for (const p of this.players) { p.supplyUsed = 0; p.supplyCap = 0; }
    for (const u of this.units) if (!u.dead && !u.summoned) this.players[u.owner].supplyUsed += u.def.supply;
    for (const b of this.buildings) {
      if (b.dead) continue;
      const p = this.players[b.owner];
      if (b.built) p.supplyCap += b.def.supply;
      for (const q of b.queue) p.supplyUsed += UNITS[q.type].supply;
    }
    for (const p of this.players) p.supplyCap = Math.min(SUPPLY_MAX, p.supplyCap);
  }

  // ---------------- training ----------------
  train(b, type) {
    const p = this.players[b.owner], def = UNITS[type];
    if (b.dead) return { ok: false, msg: '' };
    if (!b.built) return { ok: false, msg: 'Still under construction' };
    if (b.queue.length >= 5) return { ok: false, msg: 'Queue is full' };
    let cost = def.cost, time = def.time, revive = false;
    if (def.hero) {
      const hi = heroTrainInfo(this, b.owner, type);
      if (hi.alive) return { ok: false, msg: 'Your hero is already alive' };
      if (hi.queued) return { ok: false, msg: 'Your hero is already being trained' };
      cost = hi.cost; time = hi.time; revive = hi.revive;
    }
    if (!this.canAfford(p, cost)) return { ok: false, msg: p.gold < cost.gold ? 'Not enough gold' : 'Not enough lumber' };
    if (p.supplyUsed + def.supply > p.supplyCap) return { ok: false, msg: 'Not enough supply - build farms' };
    this.pay(p, cost); b.queue.push({ type, t: 0, cost, time, revive }); p.supplyUsed += def.supply;
    return { ok: true };
  }
  cancelTrain(b, idx) {
    const q = b.queue[idx]; if (!q) return;
    this.refund(this.players[b.owner], q.cost || UNITS[q.type].cost, 1);
    b.queue.splice(idx, 1); this.recalcSupply();
  }
  cancelBuilding(b) {
    if (b.built || b.dead) return;
    this.refund(this.players[b.owner], b.def.cost, 0.75);
    this.removeBuilding(b, false);
    for (const u of this.units) if (u.order.b === b) this.setOrder(u, { type: 'idle' });
  }
  spawnPoint(b, tx, tz) {
    let best = null, bd = Infinity;
    const r = b.rect;
    for (let j = r.z0 - 1; j <= r.z0 + r.d; j++) for (let i = r.x0 - 1; i <= r.x0 + r.w; i++) {
      if (i >= r.x0 && i < r.x0 + r.w && j >= r.z0 && j < r.z0 + r.d) continue;
      if (this.grid.isBlocked(i, j)) continue;
      const d = Math.hypot(i + 0.5 - tx, j + 0.5 - tz);
      if (d < bd) { bd = d; best = [i + 0.5, j + 0.5]; }
    }
    return best || [b.x, b.z + b.d / 2 + 1];
  }
  finishTrain(b, type, q) {
    const tx = b.rally ? (b.rally.res ? b.rally.res.x : b.rally.x) : this.W / 2, tz = b.rally ? (b.rally.res ? b.rally.res.z : b.rally.z) : this.H / 2;
    const [sx, sz] = this.spawnPoint(b, tx, tz);
    const hp = this.players[b.owner];
    const u = this.spawnUnit(type, b.owner, sx + (Math.random() - 0.5) * 0.3, sz + (Math.random() - 0.5) * 0.3, { heroState: q?.revive ? hp.heroState : null });
    if (u.isHero) {
      hp.hero = u; hp.heroState = null;
      if (this.fx.on) this.fx.at('levelup', u.x, u.z, { scale: 1.2 }); else { this.fx.pillar(u.x, u.z, 1, 5, 0xffd040, 1); this.fx.ring(u.x, u.z, 3, 0xffd040, 0.9); }
      this.msg(b.owner, q?.revive ? `${u.def.name} has been revived` : `${u.def.name} has joined you`);
    }
    u.facing = Math.atan2(tx - sx, tz - sz);
    if (b.rally) {
      if (b.rally.res && u.def.worker && !b.rally.res.dead) this.orderGather([u], b.rally.res);
      else if (b.rally.res) this.orderMove([u], b.rally.res.x, b.rally.res.z);
      else this.orderMove([u], b.rally.x, b.rally.z);
    }
    this.emit('trained', { u, b });
    return u;
  }

  // ---------------- orders ----------------
  setOrder(u, order) {
    if (u.dead) return;
    if (order.type === 'move' || order.type === 'attackmove' || order.type === 'attack' || order.type === 'hold') u.resume = null;
    u.order = order; u.path = null; u.pathReq = false; u.pathFail = false; u.goal = null; u.repaths = 0; u.stuck = 0; u.speedCap = 0;
    if (order.type !== 'attack' && order.type !== 'cast') u.atk = null;
    if (order.type === 'idle') { u.carryWork = false; if (u.queue?.length) { const next = u.queue.shift(); next(u); } }
  }
  orderStop(units) { for (const u of units) { u.queue = null; this.setOrder(u, { type: 'idle' }); } }
  orderHold(units) { for (const u of units) { if (u.dead) continue; u.queue = null; this.setOrder(u, { type: 'hold' }); } }
  /** plain (non-shift) orders cancel the queue */
  clearQueue(units) { for (const u of units) u.queue = null; }
  /** Shift-order: run `fn(u)` now when the unit is idle, else append it to the unit's order queue (max 12). */
  queueFor(units, fn) {
    for (const u of units) {
      if (u.dead) continue;
      if (u.order.type === 'idle' && !u.queue?.length) fn(u);
      else { (u.queue || (u.queue = [])).push(fn); if (u.queue.length > 12) u.queue.shift(); }
    }
  }
  idleWorkers(owner) { return this.units.filter((u) => !u.dead && u.owner === owner && u.def.worker && u.order.type === 'idle' && !u.atk); }

  formationSlots(units, x, z) {
    const n = units.length;
    if (n === 1) return [[x, z]];
    const cols = Math.ceil(Math.sqrt(n * 1.3)), sp = 1.25;
    const slots = [];
    for (let k = 0; k < n; k++) slots.push([x + ((k % cols) - (cols - 1) / 2) * sp, z + (Math.floor(k / cols) - (Math.ceil(n / cols) - 1) / 2) * sp]);
    // greedy assign nearest unit to slots to avoid crossings
    const cx = units.reduce((s, u) => s + u.x, 0) / n, cz = units.reduce((s, u) => s + u.z, 0) / n;
    const dirx = x - cx, dirz = z - cz, L = Math.hypot(dirx, dirz) || 1;
    const proj = (px, pz) => (px * dirx + pz * dirz) / L, side = (px, pz) => (px * -dirz + pz * dirx) / L;
    const us = [...units].sort((a, b) => proj(b.x, b.z) - proj(a.x, a.z) || side(a.x, a.z) - side(b.x, b.z));
    const ss = [...slots].sort((a, b) => proj(b[0], b[1]) - proj(a[0], a[1]) || side(a[0], a[1]) - side(b[0], b[1]));
    const map = new Map();
    us.forEach((u, k) => map.set(u, ss[k]));
    return units.map((u) => map.get(u));
  }
  orderMove(units, x, z, { attackMove = false } = {}) {
    units = units.filter((u) => !u.dead);
    if (!units.length) return;
    const slots = this.formationSlots(units, x, z);
    const cap = Math.min(...units.map((u) => u.def.speed));
    units.forEach((u, k) => {
      let [sx, sz] = slots[k];
      if (!this.grid.walkableAt(sx, sz)) { const c = this.grid.nearestWalkable(sx, sz, 6); if (c) { sx = c[0] + 0.5; sz = c[1] + 0.5; } }
      this.setOrder(u, attackMove ? { type: 'attackmove', x: sx, z: sz, target: null } : { type: 'move', x: sx, z: sz });
      if (!attackMove && units.length > 1 && u.def.speed - cap < 2.5) u.speedCap = cap;
      this.requestPath(u, sx, sz, null);
    });
  }
  orderAttackMove(units, x, z) { this.orderMove(units, x, z, { attackMove: true }); }
  orderAttack(units, target) {
    for (const u of units) { if (u.dead || !u.def.damage) continue; this.setOrder(u, { type: 'attack', target }); }
  }
  orderGather(units, res) {
    for (const u of units) {
      if (u.dead || !u.def.worker) continue;
      const kept = u.carry && u.carry.type === (res.kind === 'tree' ? 'lumber' : 'gold') ? u.carry : null;
      this.setOrder(u, { type: 'gather', res, phase: kept && kept.n >= GATHER[kept.type].amount - 0.01 ? 'return' : 'goto', t: 0 });
      u.carry = kept;
    }
  }
  orderPickup(u, item) { if (!u.dead && u.isHero) this.setOrder(u, { type: 'pickup', item }); }
  dropItem(id, x, z) { return dropItem(this, id, x, z); }
  useItem(u, slot) { return useItem(this, u, slot); }
  dropFromSlot(u, slot) { return dropFromSlot(this, u, slot); }
  pickupItem(u, it) { return pickupItem(this, u, it); }
  orderBuild(units, b) {
    for (const u of units) { if (u.dead || !u.def.worker) continue; if (u.order.type === 'gather') u.resume = u.order.res; this.setOrder(u, { type: 'build', b }); }
  }
  orderCast(units, spellId, x, z, target) {
    for (const u of units) { if (!u.dead) this.setOrder(u, { type: 'cast', spell: spellId, x, z, target, phase: 'go' }); }
  }
  // Place a new building with a worker. Returns { ok, msg, b }.
  orderPlace(owner, workers, type, gx, gz) {
    const p = this.players[owner], def = BUILDINGS[type];
    if (!this.canPlace(type, gx, gz)) return { ok: false, msg: 'Cannot build there' };
    if (!this.canAfford(p, def.cost)) return { ok: false, msg: p.gold < def.cost.gold ? 'Not enough gold' : 'Not enough lumber' };
    workers = workers.filter((u) => !u.dead && u.def.worker);
    if (!workers.length) return { ok: false, msg: 'No worker' };
    this.pay(p, def.cost);
    const b = this.placeBuilding(owner, type, gx, gz, false);
    workers.sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z));
    this.orderBuild([workers[0]], b);
    this.emit('sound', { name: 'place', x: b.x, z: b.z, owner });
    return { ok: true, b };
  }
  setRally(buildings, x, z, res) { for (const b of buildings) if (b.def.trains.length) b.rally = res ? { res } : { x, z }; }

  // Right-click logic for a selection of own units. `target` may be an entity or null.
  smartOrder(units, x, z, target) {
    const mine = units.filter((u) => !u.dead);
    if (!mine.length) return 'none';
    const owner = mine[0].owner;
    if (target && target.kind === 'item') {
      const heroes = mine.filter((u) => u.isHero).sort((a, c) => Math.hypot(a.x - target.x, a.z - target.z) - Math.hypot(c.x - target.x, c.z - target.z));
      if (heroes.length) { this.orderPickup(heroes[0], target); const rest = mine.filter((u) => u !== heroes[0]); if (rest.length) this.orderMove(rest, x, z); return 'pickup'; }
    }
    if (target && target.kind === 'unit' && target.owner !== owner) { this.orderAttack(mine, target); return 'attack'; }
    if (target && target.kind === 'building' && target.owner !== owner) { this.orderAttack(mine, target); return 'attack'; }
    const workers = mine.filter((u) => u.def.worker), rest = mine.filter((u) => !u.def.worker);
    if (target && (target.kind === 'mine' || target.kind === 'tree') && workers.length) {
      this.orderGather(workers, target);
      if (rest.length) this.orderMove(rest, x, z);
      return 'gather';
    }
    if (target && target.kind === 'building' && target.owner === owner) {
      if (!target.built && workers.length) { this.orderBuild(workers, target); if (rest.length) this.orderMove(rest, x, z); return 'build'; }
    }
    this.orderMove(mine, x, z);
    return 'move';
  }

  // ---------------- pathing ----------------
  requestPath(u, x, z, rect) {
    u.goal = { x, z, rect }; u.pathReq = true;   // keep following the old path until the new one arrives
    if (!u.queued) { u.queued = true; this.pathQueue.push(u); }
  }

  // ---------------- spatial queries ----------------
  rebuildHash() {
    for (const c of this.hash) c.length = 0;
    for (const u of this.units) if (!u.dead) this.hash[Math.min(HW - 1, Math.max(0, Math.floor(u.z / HASH))) * HW + Math.min(HW - 1, Math.max(0, Math.floor(u.x / HASH)))].push(u);
  }
  unitsNear(x, z, r, out) {
    out.length = 0;
    const i0 = Math.max(0, Math.floor((x - r) / HASH)), i1 = Math.min(HW - 1, Math.floor((x + r) / HASH));
    const j0 = Math.max(0, Math.floor((z - r) / HASH)), j1 = Math.min(HW - 1, Math.floor((z + r) / HASH));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = this.hash[j * HW + i]; for (let k = 0; k < c.length; k++) out.push(c[k]); }
    return out;
  }
  dist(u, t) {
    if (t.kind === 'building') return distToRect(u.x, u.z, t.rect);
    return Math.hypot(t.x - u.x, t.z - u.z) - (t.radius || 0);
  }
  findEnemy(u, range) {
    let best = null, bs = Infinity;
    if (u.gy > LEVEL_H * 0.75) range += 2; // +2 sight on high ground
    const near = this.unitsNear(u.x, u.z, range + 1, this.scratch);
    for (let k = 0; k < near.length; k++) {
      const n = near[k];
      if (n.owner === u.owner || n.dead) continue;
      const d = Math.hypot(n.x - u.x, n.z - u.z) - n.radius;
      if (d > range) continue;
      const s = d + (n.def.worker ? 3 : 0);
      if (s < bs) { bs = s; best = n; }
    }
    if (best) return best;
    for (const b of this.buildings) {
      if (b.owner === u.owner || b.dead || b.invuln || (u.camp && this.arena)) continue;   // arena camps leave structures alone
      const d = distToRect(u.x, u.z, b.rect);
      if (d > range) continue;
      const s = d + (b.def.attack ? 0 : 3);
      if (s < bs) { bs = s; best = b; }
    }
    return best;
  }
  // nearest own completed dropoff building
  nearestDropoff(u) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.owner !== u.owner || b.dead || !b.built || !b.def.dropoff) continue;
      const d = distToRect(u.x, u.z, b.rect);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  unitsOf(owner) { return this.units.filter((u) => u.owner === owner && !u.dead); }
  buildingsOf(owner) { return this.buildings.filter((b) => b.owner === owner && !b.dead); }

  // ---------------- combat ----------------
  damage(t, amount, attacker, raw = false) {
    if (t.dead) return;
    if (t.invuln) { if (attacker && (this.time - (t.invT || -9)) > 3) { t.invT = this.time; this.floatText(t.x, (t.gy || 0) + (t.height || 2) + 0.6, t.z, 'Invulnerable', '#ffe9a0'); } return; }
    let dmg = raw ? amount : Math.max(1, amount - (t.def.armor || 0) - (t.auraArmor || 0));
    if (this.arena && t.arena && attacker && !raw) dmg *= attacker.isHero ? 2.4 : attacker.kind === 'unit' ? (1.25 + 3.5 * Math.max(0, Math.min(1, (this.time - 300) / 480))) * (attacker.siege ? LATE.siegeVsBuildings : 1) : 1;   // heroes siege faster; creeps get a siege bonus after 5 minutes
    if (t.shield > 0) { const ab = Math.min(t.shield, dmg); t.shield -= ab; dmg -= ab; t.hitFlash = 0.12; if (dmg <= 0) return; }
    t.hp -= dmg; t.hitFlash = 0.12;
    if (t.camp && attacker) t.camp.awakeT = this.time + 25;
    if (attacker && attacker.lifesteal > 0 && attacker.kind === 'unit' && !attacker.dead && attacker.hp < attacker.maxHp && !raw) attacker.hp = Math.min(attacker.maxHp, attacker.hp + dmg * attacker.lifesteal);
    if (attacker && t.kind === 'unit') { t.hitFrom = attacker; t.hitSerial = (t.hitSerial || 0) + 1; }
    const a = this.alerts[t.owner];
    if (t.hp > 0 && attacker && attacker.owner !== t.owner) {
      if (this.time - a.t > 6 || Math.hypot(a.x - t.x, a.z - t.z) > 20) { a.t = this.time; a.x = t.x; a.z = t.z; if (t.owner === 0 || this.opts.aivsai) this.emit('underattack', { x: t.x, z: t.z, owner: t.owner }); }
      a.t2 = this.time; a.x2 = t.x; a.z2 = t.z;
      if (t.kind === 'unit' && !t.def.worker && t.order.type === 'idle' && attacker.def.damage !== undefined) this.setOrder(t, { type: 'attack', target: attacker, auto: true, from: { x: t.x, z: t.z } });
    }
    if (t.hp <= 0) this.kill(t, attacker);
  }
  kill(t, killer) {
    if (t.dead) return;
    t.dead = true; t.hp = 0;
    const p = this.players[t.owner];
    p.stats.lost++;
    if (killer) this.players[killer.owner].stats.kills++;
    if (this.arena) this.arena.onKill(t, killer); else onKill(this, t, killer);
    if (t.kind === 'unit') {
      t.order = { type: 'idle' }; t.path = null; t.atk = null; t.selected = false;
      if (!t.summoned) this.corpses.push({ x: t.x, z: t.z, t: 0 });
      this.emit('sound', { name: 'death', x: t.x, z: t.z, fac: t.def.faction });
      if (!t.summoned && this.fx.on) this.fx.at('death_soul', t.x, t.z, { color: t.def.faction === 'undead' ? 0x7dffb0 : t.def.faction === 'human' ? 0xfff0c0 : t.def.faction === 'orc' ? 0xffa050 : 0xd8d8e8, scale: t.isHero ? 1.4 : 1 });
      this.physics?.onUnitDeath(t, killer);
      this.recalcSupply();
    } else {
      this.removeBuilding(t, true);
    }
  }
  removeBuilding(b, collapse) {
    b.dead = true; b.selected = false;
    this.grid.release(b.gx, b.gz, b.w, b.d);
    // Re-block tree/mine cells that overlap? (buildings are only placed on free cells so nothing to restore)
    if (collapse) { this.physics?.onBuildingCollapse(b); if (b.fire) { this.fx.vfx?.stop(b.fire); b.fire = null; } if (this.fx.on) this.fx.at('building_collapse', b.x, b.z, { radius: Math.max(b.w, b.d) * 0.6 + 0.5 }); else { this.fx.dust(b.x, b.z, Math.max(b.w, b.d) / 2 + 0.5, 60); this.fx.ring(b.x, b.z, Math.max(b.w, b.d), 0x998877, 0.9); } this.emit('sound', { name: 'collapse', x: b.x, z: b.z }); }
    else { this.scene.remove(b.mesh); b.dieT = 99; }
    this.recalcSupply();
    this.checkVictory();
  }
  checkVictory() {
    if (this.over || this.arena) return;
    const alive = [0, 1].map((o) => this.buildings.some((b) => b.owner === o && !b.dead));
    if (!alive[0] || !alive[1]) { this.over = { winner: alive[0] ? 0 : alive[1] ? 1 : -1 }; this.emit('gameover', this.over); }
  }

  spawnProjectile(src, target, damage, kind, from) {
    const mesh = makeProjectileVisual(kind || 'arrow');
    mesh.position.copy(from); this.scene.add(mesh);
    const magic = kind === 'fireball' || kind === 'spirit' || kind === 'shadow';
    const p = { mesh, target, damage, owner: src.owner, src, speed: magic ? 19.6 : 28, kind, tx: target.x, tz: target.z, pos: from.clone(), d0: 0, arc: magic ? 0.07 : kind === 'bolt' ? 0.1 : 0.2 };
    const aim = this.aimPoint(target, new THREE.Vector3());
    p.d0 = Math.max(1, aim.distanceTo(from));
    p.trail = this.fx.trail(kind || 'arrow', mesh);
    if (!(this.arena && src.kind === 'building')) this.emit('sound', { name: 'shot', kind, x: from.x, z: from.z });
    this.projectiles.push(p);
  }
  projectileOrigin(u, out) {
    const bone = u.model.projectileBone;
    if (bone && u.model.rig?.bones?.[bone]) { u.model.root.position.y = u.gy; u.model.root.updateMatrixWorld(true); u.model.rig.bones[bone].getWorldPosition(out); if (isFinite(out.x)) return out; }
    return out.set(u.x + Math.sin(u.facing) * 0.4, u.gy + u.height * 0.7, u.z + Math.cos(u.facing) * 0.4);
  }
  aimPoint(t, out) { const gy = t.gy ?? this.heightAt(t.x, t.z); return out.set(t.x, gy + (t.kind === 'building' ? Math.min(t.height * 0.5, 2.5) : t.height * 0.55), t.z); }

  updateProjectiles(dt) {
    const tmp = new THREE.Vector3(), aim = new THREE.Vector3();
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.target.dead) { p.tx = p.target.x; p.tz = p.target.z; this.aimPoint(p.target, aim); p.aim = aim.clone(); }
      const a = p.aim || aim.set(p.tx, this.heightAt(p.tx, p.tz) + 1, p.tz);
      tmp.copy(a).sub(p.pos);
      const d = tmp.length(), step = p.speed * dt;
      if (d <= step + 0.1) {
        let missed = false;
        if (!p.target.dead) {
          if (this.highGroundMiss(p.src, p.target)) { missed = true; this.floatText(p.target.x, a.y + 0.8, p.target.z, 'miss', '#dddddd'); }
          else this.damage(p.target, p.damage, p.src);
        }
        this.physics?.onProjectileHit(p, a, missed);
        this.fx.projHit(p, a, missed);
        this.emit('sound', { name: 'hit', x: a.x, z: a.z, snd: PROJ_SND[p.kind] || 'arrow_hit' });
        this.scene.remove(p.mesh); disposeVisual(p.mesh); this.projectiles.splice(i, 1); continue;
      }
      tmp.multiplyScalar(1 / d);
      p.pos.addScaledVector(tmp, step);
      const f = Math.min(1, Math.max(0, 1 - d / p.d0)), h = p.arc * p.d0;
      p.mesh.position.set(p.pos.x, p.pos.y + 4 * h * f * (1 - f), p.pos.z);
      tmp.y += 4 * h * (1 - 2 * f) / p.d0;
      p.mesh.lookAt(p.mesh.position.x + tmp.x, p.mesh.position.y + tmp.y, p.mesh.position.z + tmp.z);
      if (p.kind === 'fireball' && !this.fx.vfx && Math.random() < 0.6) this.fx.emit(p.mesh.position.x, p.mesh.position.y, p.mesh.position.z, 0, 0.3, 0, 0.35, 1, 0.5, 0.1, 0);
    }
  }

  // ---------------- main step ----------------
  step(dt) {
    this.time += dt;
    this.updateDay();
    this.rebuildHash();
    for (const p of this.players) p.ai?.update(dt);
    this.arena?.update(dt);
    for (let i = 0; i < this.units.length; i++) updateUnit(this, this.units[i], dt);
    processPaths(this, 5);
    separateUnits(this, dt);
    // buildings
    for (const b of this.buildings) this.updateBuilding(b, dt);
    this.updateProjectiles(dt);
    this._au = (this._au || 0) + dt; if (this._au > 0.5 && !this.arena) { this._au = 0; updateAuras(this); }
    for (const it of this.items) it.t += dt;
    for (const c of this.corpses) c.t += dt;
    for (let i = this.floaters.length - 1; i >= 0; i--) { this.floaters[i].t += dt; if (this.floaters[i].t > 1) this.floaters.splice(i, 1); }
    if (this.corpses.length && this.corpses[0].t > 30) this.corpses = this.corpses.filter((c) => c.t < 30);
    // cleanup
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.dead) { u.dieT += dt; if (u.dieT > 4.5) { if (!this.physics?.adopt(u)) { this.scene.remove(u.model.root); u.animator?.dispose?.(); disposeVisual(u.model.root); } this.units.splice(i, 1); } }
    }
    for (let i = this.buildings.length - 1; i >= 0; i--) {
      const b = this.buildings[i];
      if (b.dead) { b.dieT += dt; if (b.dieT > 3.2) { this.scene.remove(b.mesh); disposeVisual(b.mesh); this.buildings.splice(i, 1); } }
    }
    this.recalcSupplyThrottled(dt);
  }
  // day clock: 0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk; night = [nightStart, 1) + [0, nightEnd)
  updateDay() {
    const d = this.day, t = (d.t0 + (this.time * d.speed) / DAY_CYCLE.seconds) % 1;
    this.dayT = t < 0 ? t + 1 : t;
    this.night = this.dayT >= DAY_CYCLE.nightStart || this.dayT < DAY_CYCLE.nightEnd;
  }
  /** neutral camps sleep at night until something attacks them (stay awake for 25 s after the last hit). */
  campAsleep(c) { return this.night && !(c.awakeT > this.time); }
  recalcSupplyThrottled(dt) { this._st = (this._st || 0) + dt; if (this._st > 0.25) { this._st = 0; this.recalcSupply(); } }

  updateBuilding(b, dt) {
    if (b.hitFlash > 0) b.hitFlash -= dt;
    if (b.dead) return;
    if (b.arena) { this.arena.updateBuilding(b, dt); return; }
    if (!b.built) {
      if (b.progress >= 1) {
        b.built = true; b.hp = Math.max(b.hp, b.maxHp * 0.9); this.recalcSupply();
        this.emit('built', { b }); this.emit('sound', { name: 'built', x: b.x, z: b.z, owner: b.owner });
        this.msg(b.owner, `${b.def.name} complete`);
        this.players[b.owner].stats.built++;
        if (b.def.dropoff && !b.rally) b.rally = { res: this.nearestMine(b.x, b.z) };
      } else { b.hp = Math.min(b.maxHp, b.hp + (b.maxHp * 0.9 / b.def.time) * (b.workedThisStep || 0) * dt); }
      b.workedThisStep = 0;
      return;
    }
    if (b.queue.length) {
      const q = b.queue[0];
      q.t += dt;
      if (q.t >= (q.time ?? UNITS[q.type].time)) { b.queue.shift(); this.finishTrain(b, q.type, q); this.recalcSupply(); }
    }
    if (b.def.attack) {
      b.atkCd -= dt;
      if (b.atkCd <= 0) {
        b.scanT = (b.scanT || 0) - dt;
        const fake = { x: b.x, z: b.z, owner: b.owner };
        let tgt = null, bd = Infinity;
        const near = this.unitsNear(b.x, b.z, b.def.attack.range + 2, this.scratch);
        for (const n of near) {
          if (n.owner === b.owner || n.dead) continue;
          const d = Math.hypot(n.x - b.x, n.z - b.z) - b.radius;
          if (d <= b.def.attack.range && d < bd) { bd = d; tgt = n; }
        }
        if (tgt) {
          b.atkCd = b.def.attack.cooldown;
          this.spawnProjectile(b, tgt, b.def.attack.damage, b.def.projectile || 'arrow', new THREE.Vector3(b.x, b.gy + b.height * 0.85, b.z));
          void fake;
        } else b.atkCd = 0.2;
      }
    }
  }
}
