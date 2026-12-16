// Arena (MOBA) mode: structures, creep waves, heroes (levels, gold, items, respawn), towers, fountain,
// camps, win condition. Owned by the engineer. World calls update(dt), onKill(), updateBuilding().
import * as THREE from 'three';
import { UNITS, BUILDINGS, MANA_REGEN } from '../data.js';
import { ARENA_VISUALS, HERO_ABILITIES } from '../../contracts.js';
import { NEUTRAL, spawnCamps } from '../heroes.js';
import { rollItem } from '../data.js';
import { makeBuildingVisual, makeArenaVisual } from '../assets.js';
import { distToRect } from '../grid.js';
import {
  XP_TABLE, MAX_LEVEL, MOVE_BOOST, HERO_GROWTH, XP_RADIUS, START_GOLD, PASSIVE_GOLD, SKILL_MAX, skillReq, respawnTime, WAVE, CREEP_BOUNTY, CREEP_XP,
  CAMP_RESPAWN, CAMP_BOUNTY, LATE, TOWER_TIERS, CORE_DEF, FOUNTAIN, ARENA_ITEMS, SELL_RATE, HERO_NAMES, LANES_BY_SIZE, KEYS, AURA_R, itemVisual,
} from './data.js';
import { LANES, pointAt, distToPoly, progressOn, mirrorPt } from './mapgen.js';
import { castAbility, canCast, updateEffects, auraValues, rankOf, abilityDef, rangeOf, stopFx } from './abilities.js';
import { Bot } from './bots.js';
import { trySp, groundFx } from './fx.js';

const HERO_ORDER = ['human_hero', 'orc_hero', 'undead_hero'];
const CREEPS = {
  human: { melee: 'human_swordsman', ranged: 'human_archer', caster: 'human_mage', siege: 'human_knight' },
  orc: { melee: 'orc_brute', ranged: 'orc_thrower', caster: 'orc_shaman', siege: 'orc_wolfrider' },
  undead: { melee: 'undead_skeleton', ranged: 'undead_archer', caster: 'undead_necromancer', siege: 'undead_rider' },
};
const tmpList = [];

export class Arena {
  constructor(w, cfg = {}) {
    this.w = w; w.arena = this; this.cfg = cfg;
    this.time = 0; this.wave = 0; this.waveT = WAVE.first;
    this.creeps = []; this.effects = []; this.delayed = []; this.slots = []; this.bots = [];
    this.teamKills = [0, 0]; this.gateT = 0; this.auraT = 0; this.cleanT = 0; this.firstBlood = false;
    this.info = w.map.arenaInfo;
    this.polys = [{}, {}];
    for (const [lane, p] of Object.entries(LANES)) { this.polys[0][lane] = p; this.polys[1][lane] = p.slice().reverse(); }   // same physical lane, walked from the other base
    this.size = Math.max(1, Math.min(3, cfg.size || 1));
    w.players[0].faction = (cfg.hero || 'human_hero').split('_')[0]; w.players[1].faction = cfg.enemy || 'orc';
    this.buildStructures();
    this.makeSlots();
    spawnCamps(w);
    for (const c of w.camps) { c.team = w.map.camps[c.id]?.team; c.respT = 0; c.types = w.map.camps[c.id].units; for (const u of c.units) { u.def = { ...u.def }; } }
  }

  // ------------------------------------------------------------------ setup
  buildStructures() {
    const w = this.w, info = this.info;
    this.cores = []; this.laneTowers = [{}, {}]; this.coreTowers = [[], []]; this.fountains = []; this.shops = [];
    for (const team of [0, 1]) {
      const p = w.players[team], f = p.faction, B = info.bases[team];
      const base = BUILDINGS[`${f}_tower`];
      const coreDef = { id: `arena_core_${f}`, role: 'core', name: ARENA_VISUALS[`${f}_core`]?.name || 'Core', faction: f, footprint: [6, 6], hp: CORE_DEF.hp, armor: CORE_DEF.armor, trains: [], supply: 0, cost: { gold: 0, lumber: 0 }, sight: CORE_DEF.sight };
      const core = w.placeCustom(team, coreDef, B.core.gx, B.core.gz, makeArenaVisual(`${f}_core`, p.teamColor, 6));
      core.arena = true; core.isCore = true; core.team = team; this.cores[team] = core;
      const mkTower = (r, tier, lane) => {
        const T = TOWER_TIERS[tier];
        const def = { id: `arena_tower_${f}_${tier}`, role: 'tower', name: `${T.name} ${base.name}`, faction: f, footprint: [2, 2], hp: T.hp, armor: T.armor, trains: [], supply: 0, cost: { gold: 0, lumber: 0 }, sight: 11.5, projectile: base.projectile, attack: { damage: T.damage, range: T.range, cooldown: T.cooldown } };
        const mesh = makeBuildingVisual(`${f}_tower`, p.teamColor); mesh.scale.multiplyScalar(T.scale);
        const b = w.placeCustom(team, def, r.gx, r.gz, mesh);
        b.height *= T.scale; b.arena = true; b.team = team; b.tier = tier; b.lane = lane; b.atkCd = Math.random() * 0.8; b.lastHp = b.hp;
        return b;
      };
      for (const t of info.towers) if (t.team === team) { (this.laneTowers[team][t.lane] ||= {})[t.tier] = mkTower(t, t.tier, t.lane); }
      for (const r of B.coreTowers) this.coreTowers[team].push(mkTower(r, 4, 'core'));
      // gates: a structure is attackable once the previous one is down
      for (const lane of Object.keys(LANES)) {
        const lt = this.laneTowers[team][lane];
        lt[1].gate = () => true; lt[2].gate = () => lt[1].dead; lt[3].gate = () => lt[2].dead;
      }
      const anyT3 = () => Object.values(this.laneTowers[team]).some((lt) => lt[3].dead);
      for (const ct of this.coreTowers[team]) ct.gate = anyT3;
      core.gate = () => this.coreTowers[team].every((ct) => ct.dead);
      // fountain and shop (not damageable, block the grid)
      const mk = (id, r, size) => {
        const mesh = makeArenaVisual(id, p.teamColor, size);
        const gy = w.heightAt(r.x, r.z); mesh.position.set(r.x, gy, r.z); w.scene.add(mesh);
        w.grid.occupy(r.gx, r.gz, r.w, r.d, { kind: 'rock' });
        return { team, x: r.x, z: r.z, gx: r.gx, gz: r.gz, w: r.w, d: r.d, mesh, gy };
      };
      const fo = mk('fountain', B.fountain, 5); fo.r = FOUNTAIN.radius; fo.acc = 0; this.fountains[team] = fo;
      this.shops[team] = mk('shop', B.shop, 3);
    }
    this.updateGates(true);
  }
  updateGates(force) {
    for (const b of this.w.buildings) { if (b.arena && b.gate) b.invuln = !b.dead && !b.gate(); }
    void force;
  }

  makeSlots() {
    const w = this.w, cfg = this.cfg, n = this.size, lanes = LANES_BY_SIZE[n];
    const playerType = cfg.hero || 'human_hero', enemyType = `${cfg.enemy || 'orc'}_hero`;
    for (const team of [0, 1]) {
      const t0 = team === 0 ? playerType : enemyType, i0 = HERO_ORDER.indexOf(t0);
      for (let i = 0; i < n; i++) {
        const type = i === 0 ? t0 : HERO_ORDER[(i0 + i + (team ? 1 : 0)) % 3];
        const slot = {
          id: this.slots.length, team, idx: i, type, lane: lanes[i], isPlayer: team === 0 && i === 0, bot: !(team === 0 && i === 0) || !!cfg.aivsai,
          name: team === 0 && i === 0 ? 'You' : HERO_NAMES[type][(i + team * 3) % 6],
          level: 1, xp: 0, points: 1, skill: { Q: 0, W: 0, E: 0, R: 0 }, cd: { Q: 0, W: 0, E: 0, R: 0 },
          gold: START_GOLD, items: new Array(6).fill(null), kills: 0, deaths: 0, assists: 0, lastHits: 0, unit: null, respawnT: 0, pending: null,
        };
        this.slots.push(slot);
        // the real hero faction of team 0/1 is the faction of its first hero
        if (i === 0) w.players[team].faction = type.split('_')[0];
      }
    }
    this.player = this.slots[0];
    for (const s of this.slots) { this.spawnHero(s, true); if (s.bot) this.bots.push(new Bot(this, s)); }
    this.slots.forEach((s) => { if (s.bot) this.autoLearn(s); });
  }
  playerUnit() { return this.player.unit; }

  fountainSpawn(team, idx) {
    const f = this.fountains[team], s = team === 0 ? 1 : -1;
    const x = f.x - s * 4.2 + (idx - (this.size - 1) / 2) * 1.5 * -s, z = f.z - s * 3.2;
    const c = this.w.grid.nearestWalkable(x, z, 6);
    return c ? [c[0] + 0.5, c[1] + 0.5] : [x, z];
  }

  spawnHero(slot, first = false) {
    const w = this.w, [x, z] = this.fountainSpawn(slot.team, slot.idx);
    const u = w.spawnUnit(slot.type, slot.team, x, z, { facing: slot.team === 0 ? 0.8 : 0.8 + Math.PI });
    u.slot = slot; u.level = slot.level; u.xp = slot.xp; u.inv = slot.items; u.base = UNITS[slot.type];
    u.def = { ...u.base }; u.maxHp = 0; u.maxMana = 0; u.hp = 0; u.mana = 0; u.heroName = slot.name;
    slot.unit = u; slot.pending = null;
    this.recalc(u); u.hp = u.maxHp; u.mana = u.maxMana;
    if (!first) {
      groundFx(w, 'respawn', x, z, { scale: 1.2 }, () => { w.fx.pillar(x, z, 1.2, 8, 0xfff0a0, 1.0); w.fx.ring(x, z, 3.5, 0xffe070, 0.9); });
      w.emit('sound', { name: 'respawn', x, z });
    }
    w.emit('arena', { type: 'spawn', slot, unit: u });
    return u;
  }

  // ------------------------------------------------------------------ hero stats
  sumItems(items) {
    const s = { damage: 0, armor: 0, hp: 0, mana: 0, speed: 0, hpRegen: 0, manaRegen: 0, lifesteal: 0, atkSpeed: 0, spellAmp: 0, sight: 0, burn: false };
    for (const id of items) { const it = id && ARENA_ITEMS[id]; if (!it) continue; for (const k in s) { if (k === 'burn') { if (it.burn) s.burn = true; } else s[k] += it[k] || 0; } }
    return s;
  }
  recalc(u) {
    const slot = u.slot; if (!slot) return;
    const b = u.base, L = slot.level - 1, S = this.sumItems(slot.items), g = HERO_GROWTH, rg = u.rampage;
    const oldHp = u.maxHp, oldMana = u.maxMana;
    u.def.damage = Math.round((b.damage + g.damage * L + S.damage) * (1 + (rg ? rg.dmg : 0)));
    u.def.armor = +(b.armor + g.armor * L + S.armor + (rg ? 3 : 0)).toFixed(2);
    u.def.speed = +(b.speed * MOVE_BOOST * (1 + Math.min(0.7, S.speed))).toFixed(2);
    u.def.sight = b.sight + S.sight;
    u.maxHp = Math.round(b.hp + g.hp * L + S.hp); u.maxMana = Math.round(b.mana + g.mana * L + S.mana);
    u.def.hp = u.maxHp; u.def.mana = u.maxMana;
    u.hp = Math.min(u.maxHp, (u.hp || 0) + Math.max(0, u.maxHp - oldHp)); u.mana = Math.min(u.maxMana, (u.mana || 0) + Math.max(0, u.maxMana - oldMana));
    u.xAS = S.atkSpeed; u.lifesteal = S.lifesteal + (rg ? rg.ls : 0); u.burnHit = S.burn; u.spellAmp = S.spellAmp;
    u.hpRegen = 1 + 0.1 * L + S.hpRegen; u.manaRegen = 1.3 + 0.1 * L + S.manaRegen;
    u.level = slot.level;
    const sc = rg ? rg.size : 1;
    if (u.model?.root && u.sizeScale !== sc) { u.sizeScale = sc; u.model.root.scale.setScalar(sc); }
  }

  giveXp(slot, n) {
    if (slot.level >= MAX_LEVEL) return;
    slot.xp += n;
    while (slot.level < MAX_LEVEL && slot.xp >= XP_TABLE[slot.level]) this.levelUp(slot);
    if (slot.unit) slot.unit.xp = slot.xp;
  }
  levelUp(slot) {
    const w = this.w, u = slot.unit;
    slot.level++; slot.points++;
    if (u && !u.dead) {
      const before = u.maxHp; this.recalc(u); u.hp = Math.min(u.maxHp, u.hp + (u.maxHp - before) * 0.4);
      if (w.fx.on) w.fx.at('levelup', u.x, u.z, { follow: u.model.root, scale: 1.2 }); else { w.fx.ring(u.x, u.z, 3.2, 0xffd040, 1.0); w.fx.pillar(u.x, u.z, 0.9, 5, 0xffd040, 1.0); }
      w.floatText(u.x, u.gy + u.height + 0.6, u.z, `Level ${slot.level}!`, '#ffd84a');
      w.emit('sound', { name: 'levelup', x: u.x, z: u.z });
    }
    if (slot.bot) this.autoLearn(slot);
    w.emit('arena', { type: 'levelup', slot });
  }
  canLearn(slot, key) {
    const rank = slot.skill[key];
    return slot.points > 0 && rank < SKILL_MAX[key] && slot.level >= skillReq(key, rank + 1);
  }
  learn(slot, key) {
    if (!this.canLearn(slot, key)) return false;
    slot.skill[key]++; slot.points--;
    this.w.emit('arena', { type: 'learn', slot, key });
    return true;
  }
  autoLearn(slot) {
    let guard = 6;
    while (slot.points > 0 && guard-- > 0) {
      const order = slot.skill.Q === 0 ? ['Q'] : ['R', 'W', 'Q', 'E'].sort((a, b) => (a === 'R' ? -9 : 0) - (b === 'R' ? -9 : 0) || slot.skill[a] - slot.skill[b]);
      const key = order.find((k) => this.canLearn(slot, k)) || KEYS.find((k) => this.canLearn(slot, k));
      if (!key || !this.learn(slot, key)) break;
    }
  }

  // ------------------------------------------------------------------ abilities
  cast(slot, key, tgt) { return castAbility(this, slot, key, tgt || {}); }
  // human-controlled cast: walks into range first when needed
  requestCast(slot, key, tgt = {}) {
    const w = this.w, u = slot.unit;
    const c = canCast(this, slot, key); if (!c.ok) return c;
    const d = abilityDef(slot, key);
    const range = rangeOf(slot, key);
    const aim = tgt.unit && !tgt.unit.dead ? tgt.unit : tgt;
    if (range && aim.x !== undefined && Math.hypot(aim.x - u.x, aim.z - u.z) > range) {
      const dx = aim.x - u.x, dz = aim.z - u.z, L = Math.hypot(dx, dz) || 1, k = (L - range * 0.85) / L;
      w.orderMove([u], u.x + dx * k, u.z + dz * k);
      slot.pending = { key, tgt, order: u.order, range };
      return { ok: true, walking: true };
    }
    void d;
    slot.pending = null;
    return this.cast(slot, key, tgt);
  }
  updatePending(slot) {
    const p = slot.pending, u = slot.unit;
    if (!p) return;
    if (!u || u.dead || u.order !== p.order) { slot.pending = null; return; }
    const a = p.tgt.unit && !p.tgt.unit.dead ? p.tgt.unit : p.tgt;
    if (Math.hypot(a.x - u.x, a.z - u.z) <= p.range) {
      slot.pending = null; const r = this.cast(slot, p.key, p.tgt);
      if (!r.ok && r.msg) this.w.msg(slot.team, r.msg);
    }
  }

  // ------------------------------------------------------------------ shop / inventory
  nearShop(slot) {
    const u = slot.unit; if (!u || u.dead) return false;
    const f = this.fountains[slot.team], s = this.shops[slot.team], R = FOUNTAIN.shopRange;
    return Math.hypot(u.x - f.x, u.z - f.z) <= R || Math.hypot(u.x - s.x, u.z - s.z) <= R;
  }
  buy(slot, id) {
    const it = ARENA_ITEMS[id];
    if (!it) return { ok: false, msg: 'Unknown item' };
    if (!this.nearShop(slot)) return { ok: false, msg: 'Too far from your fountain or shop' };
    if (slot.gold < it.price) return { ok: false, msg: 'Not enough gold' };
    const i = slot.items.indexOf(null);
    if (i < 0) return { ok: false, msg: 'Inventory is full' };
    slot.gold -= it.price; slot.items[i] = id;
    if (slot.unit) this.recalc(slot.unit);
    this.w.emit('sound', { name: 'item_pickup', x: slot.unit.x, z: slot.unit.z });
    return { ok: true };
  }
  sell(slot, i) {
    const id = slot.items[i]; if (!id) return { ok: false, msg: '' };
    if (!this.nearShop(slot)) return { ok: false, msg: 'Too far from your fountain or shop' };
    slot.gold += Math.floor(ARENA_ITEMS[id].price * SELL_RATE); slot.items[i] = null;
    if (slot.unit) this.recalc(slot.unit);
    return { ok: true };
  }
  dropFromSlot(slot, i) {
    const u = slot.unit, id = slot.items[i]; if (!id || !u || u.dead) return false;
    slot.items[i] = null; this.recalc(u);
    const a = u.facing + Math.PI * (0.6 + Math.random() * 0.8);
    this.w.dropItem(id, u.x + Math.sin(a) * 0.9, u.z + Math.cos(a) * 0.9);
    return true;
  }
  useItem(slot, i) {
    const w = this.w, u = slot.unit, id = slot.items[i], it = id && ARENA_ITEMS[id];
    if (!it || !u || u.dead) return { ok: false, msg: '' };
    if (!it.use) return { ok: false, msg: `${itemVisual(id).name} is a passive item` };
    const fx = w.fx;
    if (it.use === 'heal') {
      if (u.hp >= u.maxHp) return { ok: false, msg: 'Already at full health' };
      u.hp = Math.min(u.maxHp, u.hp + it.amount);
      if (fx.on) fx.at('heal', u.x, u.z); w.floatText(u.x, u.gy + u.height + 0.4, u.z, `+${it.amount}`, '#ff8090');
      w.emit('sound', { name: 'potion', x: u.x, z: u.z });
    } else if (it.use === 'mana') {
      if (u.mana >= u.maxMana) return { ok: false, msg: 'Mana is full' };
      u.mana = Math.min(u.maxMana, u.mana + it.amount);
      if (fx.on) fx.at('mana', u.x, u.z); w.floatText(u.x, u.gy + u.height + 0.4, u.z, `+${it.amount}`, '#70b0ff');
      w.emit('sound', { name: 'potion', x: u.x, z: u.z });
    } else if (it.use === 'xp') {
      if (slot.level >= MAX_LEVEL) return { ok: false, msg: 'Already at the highest level' };
      this.giveXp(slot, XP_TABLE[slot.level] - slot.xp);
    } else if (it.use === 'return') {
      const f = this.fountains[slot.team];
      fx.ring(u.x, u.z, 2.5, 0xe8dcc0, 0.8); fx.pillar(u.x, u.z, 0.8, 4, 0xe8dcc0, 0.8);
      const [sx, sz] = this.fountainSpawn(slot.team, slot.idx);
      u.x = sx; u.z = sz; u.gy = w.heightAt(sx, sz); w.setOrder(u, { type: 'idle' }); void f;
      fx.ring(u.x, u.z, 2.5, 0xe8dcc0, 0.8); fx.pillar(u.x, u.z, 0.8, 4, 0xe8dcc0, 0.8);
    }
    slot.items[i] = null; this.recalc(u);
    return { ok: true };
  }

  // ------------------------------------------------------------------ rewards
  heroesNear(team, x, z, r, alive = true) {
    return this.slots.filter((s) => s.team === team && s.unit && (!alive || !s.unit.dead) && Math.hypot(s.unit.x - x, s.unit.z - z) <= r);
  }
  shareXp(team, x, z, xp) {
    const hs = this.heroesNear(team, x, z, XP_RADIUS);
    if (!hs.length) return;
    const each = xp / Math.sqrt(hs.length) * (hs.length > 1 ? 0.95 : 1);
    for (const s of hs) this.giveXp(s, each);
  }
  addGold(slot, n, x, z, show = true) {
    slot.gold += n;
    if (show && slot.isPlayer && slot.unit && !slot.unit.dead) {
      const px = x ?? slot.unit.x, pz = z ?? slot.unit.z, gy = this.w.heightAt(px, pz);
      if (!(this.w.textFxSafe && trySp(this.w, 'gold_pop', { position: { x: px, y: gy + 1.2, z: pz }, amount: Math.round(n), groundY: gy }))) this.w.floatText(px, (slot.unit.gy || 0) + 2.4, pz, `+${Math.round(n)}`, '#ffd84a');
      this.w.emit('sound', { name: 'gold_pop', x: slot.unit.x, z: slot.unit.z });
    }
  }
  onKill(t, killer) {
    const w = this.w;
    if (t.kind === 'building') { this.onBuildingDown(t, killer); return; }
    if (t.isHero && t.slot) { this.heroDeath(t, killer); return; }
    const kteam = killer ? killer.owner : -1;
    const ks = killer && killer.isHero ? killer.slot : null;
    if (t.arenaCreep) {
      const ac = t.arenaCreep;
      if (kteam === 0 || kteam === 1) {
        if (kteam !== t.owner) {
          this.shareXp(kteam, t.x, t.z, CREEP_XP[ac.role] * (1 + 0.03 * ac.wave));
          if (ks) { this.addGold(ks, CREEP_BOUNTY[ac.role] * (1 + 0.02 * ac.wave), t.x, t.z); ks.lastHits++; }
        } else if (ks) { /* deny: no reward */ }
      }
      return;
    }
    if (t.camp) {
      const xp = t.def.xp || 30;
      if (kteam === 0 || kteam === 1) {
        this.shareXp(kteam, t.x, t.z, xp);
        if (ks) { this.addGold(ks, CAMP_BOUNTY[t.type] || 40, t.x, t.z); ks.lastHits++; }
        else for (const s of this.heroesNear(kteam, t.x, t.z, 10)) this.addGold(s, (CAMP_BOUNTY[t.type] || 40) * 0.5, t.x, t.z);
      }
      const c = t.camp;
      if (c.units.every((m) => m.dead) && !c.cleared) {
        c.cleared = true; c.respT = this.time + CAMP_RESPAWN; w.msg(kteam < 0 ? 0 : kteam, `${c.name} cleared`);
        // loot: one item on the ground (mostly common / magic, rarely rare; legendaries only from later respawns)
        const pool = Object.keys(ARENA_ITEMS).filter((id) => id !== 'tome_wisdom' || this.time > 120);
        const id = rollItem(pool);
        w.dropItem(id, c.x + Math.cos(this.time) * 1.1, c.z + Math.sin(this.time) * 1.1);
      }
    }
  }
  heroDeath(u, killer) {
    const w = this.w, slot = u.slot, vt = u.owner, et = 1 - vt;
    slot.deaths++; slot.respawnT = respawnTime(slot.level); slot.pending = null;
    if (u.rampage) { u.rampage = null; stopFx(w, u, 'rampageFx'); }
    const ks = killer && killer.isHero && killer.slot ? killer.slot : null;
    const gold = 140 + 26 * slot.level, xp = 70 + 38 * slot.level;
    const near = this.heroesNear(et, u.x, u.z, XP_RADIUS + 3);
    if (killer && killer.owner === et) {
      this.teamKills[et]++;
      if (ks) { ks.kills++; this.addGold(ks, gold * (this.firstBlood ? 1 : 1.25), u.x, u.z); }
      for (const s of near) if (s !== ks) { s.assists++; this.addGold(s, ks ? gold * 0.35 : gold * 0.6, u.x, u.z); }
      this.shareXp(et, u.x, u.z, xp);
      const kn = ks ? ks.name : killer.kind === 'building' ? 'a tower' : 'the enemy wave';
      const text = `${slot.name} was slain by ${kn}`;
      if (!this.firstBlood) { this.firstBlood = true; w.msg(0, `First blood! ${text}`); } else w.msg(0, text);
    } else w.msg(0, `${slot.name} has fallen`);
    w.emit('sound', { name: vt === 0 ? 'death_human' : 'death_orc', x: u.x, z: u.z });
    w.emit('arena', { type: 'death', slot, killer: ks });
  }
  onBuildingDown(b, killer) {
    const w = this.w;
    if (!b.arena) return;
    const et = 1 - b.owner;
    if (b.isCore) {
      if (!w.over) { w.over = { winner: et, time: w.time }; this.winner = et; w.msg(0, b.owner === 0 ? 'Your core has fallen!' : 'The enemy core has fallen!'); w.emit('gameover', w.over); w.emit('sound', { name: et === 0 ? 'victory' : 'defeat', x: b.x, z: b.z }); }
      return;
    }
    const T = TOWER_TIERS[b.tier], ks = killer && killer.isHero && killer.slot ? killer.slot : null;
    for (const s of this.slots) if (s.team === et) this.addGold(s, T.gold + (s === ks ? 110 : 0), b.x, b.z, s === ks);
    this.shareXp(et, b.x, b.z, 60 + 25 * b.tier);
    w.msg(0, `${b.owner === 0 ? 'Your' : 'Enemy'} ${b.lane === 'core' ? 'core' : b.lane} tower (${T.name}) destroyed`);
    w.emit('sound', { name: 'core_hit', x: b.x, z: b.z });
    w.emit('arena', { type: 'tower', team: b.owner, b });
    this.updateGates();
  }
  checkVictory() { /* decided by the cores (onBuildingDown) */ }

  // ------------------------------------------------------------------ creeps
  spawnWave() {
    const w = this.w; this.wave++;
    const n = this.wave, late = Math.max(0, (this.time - LATE.start) / 60), lk = 1 + LATE.perMin * late;
    const sc = Math.min(1.9, 1 + 0.035 * (n - 1)) * lk, dsc = Math.min(1.9, 1 + 0.04 * (n - 1)) * lk;
    const siegeWave = late > 0 && n % LATE.siegeEvery === 0;
    if (siegeWave && !this.siegeWarned) { this.siegeWarned = true; w.msg(0, 'Siege beasts now join the creep waves!'); }
    for (const team of [0, 1]) {
      const types = CREEPS[w.players[team].faction];
      // the team that leads in towers gets stronger waves (snowball: a lead is converted into a win instead of a standoff)
      const tk = late > 0 ? 1 + LATE.leadBonus * Math.max(0, Math.min(6, this.towerLead(team))) : 1;
      for (const lane of Object.keys(LANES)) {
        const poly = this.polys[team][lane];
        const list = [];
        for (let k = 0; k < Math.min(5, WAVE.melee + Math.floor(n / 10)); k++) list.push('melee');
        for (let k = 0; k < WAVE.ranged + Math.floor(n / 16); k++) list.push('ranged');
        if (n % WAVE.casterEvery === 0) list.push('caster');
        if (siegeWave) { list.push('siege'); if (this.towerLead(team) >= 2) list.push('siege'); }
        list.forEach((role, k) => {
          const p = pointAt(poly, 0.012 + k * 0.012), side = ((k % 2) - 0.5) * 1.6;
          let x = p.x - p.dz * side, z = p.z + p.dx * side;
          const c = w.grid.nearestWalkable(x, z, 4); if (c) { x = c[0] + 0.5; z = c[1] + 0.5; }
          const u = w.spawnUnit(types[role], team, x, z, { facing: Math.atan2(p.dx, p.dz) });
          u.def = { ...u.def }; u.def.hp = u.maxHp = u.hp = Math.round(u.def.hp * sc * tk * (role === 'siege' ? LATE.siegeHp : 1)); u.def.damage = Math.round(u.def.damage * dsc * tk * (role === 'siege' ? LATE.siegeDmg : 1)); u.def.speed = +(u.def.speed * MOVE_BOOST * (role === 'siege' ? 0.85 : 1)).toFixed(2);
          if (role === 'siege') { u.siege = true; u.sizeScale = LATE.size; u.model.root.scale.setScalar(LATE.size); }
          u.arenaCreep = { lane, poly, role, wave: n, t: Math.random() * 0.3, tgt: null };
          this.creeps.push(u);
        });
      }
    }
    w.emit('sound', { name: 'horn_wave', x: this.fountains[0].x, z: this.fountains[0].z });
  }
  onLane(poly, x, z) { return distToPoly(poly, x, z) <= 14; }
  attackable(b, team) { return b.owner !== team && !b.dead && !b.invuln; }
  creepTarget(c) {
    const w = this.w, ac = c.arenaCreep, AGGRO = 9;
    let best = null, bd = Infinity, hero = null, hd = Infinity;
    for (const n of w.unitsNear(c.x, c.z, AGGRO + 1.5, tmpList)) {
      if (n.owner === c.owner || n.dead || n.owner === NEUTRAL) continue;
      const d = Math.hypot(n.x - c.x, n.z - c.z) - n.radius;
      if (d > AGGRO || !this.onLane(ac.poly, n.x, n.z)) continue;
      if (n.isHero) { if (d < hd && d < AGGRO - 1.5) { hd = d; hero = n; } } else if (d < bd) { bd = d; best = n; }
    }
    if (best) return best;
    let tb = null, td = Infinity;
    for (const b of w.buildings) {
      if (!this.attackable(b, c.owner)) continue;
      const d = distToRect(c.x, c.z, b.rect);
      if (d > AGGRO + 1 || d >= td) continue;
      td = d; tb = b;
    }
    return tb || hero;
  }
  creepThink(c, dt) {
    const w = this.w, ac = c.arenaCreep;
    ac.t -= dt; if (ac.t > 0 || c.stunT > 0) return;
    ac.t = 0.3 + Math.random() * 0.1;
    const o = c.order;
    const tgt = this.creepTarget(c);
    if (tgt) {
      const cur = o.type === 'attack' ? o.target : null;
      if (cur && !cur.dead && cur !== tgt && cur.kind === 'unit' && !cur.isHero && w.dist(c, cur) < 9) return;   // stick to the current creep
      if (cur !== tgt) w.setOrder(c, { type: 'attack', target: tgt });
      return;
    }
    const p = progressOn(ac.poly, c.x, c.z);
    if (p > 0.93) {
      let tb = null, td = Infinity;
      for (const b of w.buildings) { if (!this.attackable(b, c.owner)) continue; const d = distToRect(c.x, c.z, b.rect); if (d < td) { td = d; tb = b; } }
      if (tb && td < 45) { if (!(o.type === 'attack' && o.target === tb)) w.setOrder(c, { type: 'attack', target: tb }); return; }
    }
    const g = pointAt(ac.poly, Math.min(1, p + 0.08));
    if (o.type === 'move' && Math.hypot(o.x - g.x, o.z - g.z) < 5 && !c.pathFail) return;
    if (o.type === 'attack' && o.target && !o.target.dead) return;
    w.setOrder(c, { type: 'move', x: g.x, z: g.z }); w.requestPath(c, g.x, g.z, null);
  }

  // ------------------------------------------------------------------ towers / fountain
  updateBuilding(b, dt) {
    const w = this.w;
    if (b.hitFlash > 0) b.hitFlash -= dt;
    if (b.dead) return;
    if (b.hp < b.lastHp - 1 && b.owner === 0 && w.time - (b.alertT ?? -99) > 12) { b.alertT = w.time; w.msg(0, `Your ${b.isCore ? 'core' : b.lane + ' tower'} is under attack!`); }
    b.lastHp = b.hp;
    if (!b.def.attack) return;
    b.atkCd -= dt; if (b.atkCd > 0) return;
    const R = b.def.attack.range;
    let pick = null, bp = 9, bd = Infinity;
    for (const n of w.unitsNear(b.x, b.z, R + 2, tmpList)) {
      if (n.owner === b.owner || n.dead || n.owner === NEUTRAL) continue;
      const d = Math.hypot(n.x - b.x, n.z - b.z) - b.radius - n.radius * 0.5;
      if (d > R) continue;
      const atkT = n.order?.type === 'attack' ? n.order.target : n.atk?.target;
      const prio = atkT && atkT.isHero && atkT.owner === b.owner ? 0 : n.isHero ? 2 : 1;
      if (prio < bp || (prio === bp && d < bd)) { bp = prio; bd = d; pick = n; }
    }
    if (!pick) { b.atkCd = 0.25; return; }
    b.atkCd = b.def.attack.cooldown;
    w.spawnProjectile(b, pick, b.def.attack.damage, b.def.projectile || 'arrow', new THREE.Vector3(b.x, b.gy + b.height * 0.85, b.z));
    w.emit('sound', { name: 'tower_shot', x: b.x, z: b.z });
  }
  updateFountain(f, dt) {
    const w = this.w;
    f.acc += dt;
    for (const n of w.unitsNear(f.x, f.z, f.r + 1.5, tmpList)) {
      if (n.dead || Math.hypot(n.x - f.x, n.z - f.z) > f.r) continue;
      if (n.owner === f.team) {
        if (n.hp < n.maxHp) n.hp = Math.min(n.maxHp, n.hp + n.maxHp * FOUNTAIN.heal * dt);
        if (n.maxMana && n.mana < n.maxMana) n.mana = Math.min(n.maxMana, n.mana + n.maxMana * FOUNTAIN.mana * dt);
      }
    }
    if (f.acc >= FOUNTAIN.tick) {
      f.acc -= FOUNTAIN.tick;
      for (const n of w.unitsNear(f.x, f.z, f.r + 1.5, []).slice()) {
        if (n.dead || n.owner === f.team || n.owner === NEUTRAL || Math.hypot(n.x - f.x, n.z - f.z) > FOUNTAIN.dmgRadius) continue;
        w.damage(n, FOUNTAIN.damage, null, true);
        if (w.fx.on) w.fx.sp('hit_spark', { position: { x: n.x, y: n.gy + n.height * 0.6, z: n.z }, groundY: n.gy, color: 0x80d0ff }); else w.fx.burst(n.x, n.gy + 1, n.z, { color: 0x80d0ff, count: 6, speed: 1.5, life: 0.4, up: 2, gravity: 2 });
      }
    }
    if (!f.vfxTried && w.fx.on) { f.vfxTried = true; f.aura = trySp(w, 'fountain_aura', { position: { x: f.x, y: f.gy, z: f.z }, radius: 1.8, color: w.players[f.team].teamColor, groundY: f.gy }); }
  }

  // ------------------------------------------------------------------ camps
  respawnCamp(c) {
    const w = this.w;
    c.units = []; c.dropped = false; c.cleared = false;
    c.types.forEach((type, k) => {
      const a = (k / c.types.length) * Math.PI * 2 + 0.6, r = c.types.length > 1 ? 1.7 : 0;
      let x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      const cell = w.grid.nearestWalkable(x, z, 4); if (cell) { x = cell[0] + 0.5; z = cell[1] + 0.5; }
      const u = w.spawnUnit(type, NEUTRAL, x, z, { facing: Math.random() * 6.28 });
      u.def = { ...u.def }; u.camp = c; u.home = { x, z }; c.units.push(u);
    });
    if (w.fx.on) w.fx.at('selection_pulse', c.x, c.z, { color: 0xff9a20, radius: 2.5 });
  }

  // alive tower structures of `team` minus the enemy's (positive: `team` is ahead); cached for the bots
  towerLead(team) {
    const c = this.leadCache ||= { t: -99, n: [0, 0] };
    if (this.time - c.t > 2) { c.t = this.time; c.n = [0, 0]; for (const b of this.w.buildings) if (b.arena && !b.dead && !b.isCore) c.n[b.owner]++; }
    return c.n[team] - c.n[1 - team];
  }

  // the lane a team's veteran heroes group up in: the one where the enemy has the fewest towers left
  pushLane(team) {
    const c = this.pushCache ||= [{ t: -99 }, { t: -99 }];
    if (this.time - c[team].t > 4) {
      let best = 'mid', bn = 99;
      for (const lane of ['mid', 'top', 'bot']) {
        const lt = this.laneTowers[1 - team][lane]; const n = Object.values(lt).filter((b) => !b.dead).length;
        if (n < bn) { bn = n; best = lane; }
      }
      c[team] = { t: this.time, lane: best };
    }
    return c[team].lane;
  }

  // ------------------------------------------------------------------ main update
  update(dt) {
    const w = this.w;
    if (w.over) { /* keep simulating visuals but stop the economy */ }
    this.time += dt;
    this.gateT -= dt; if (this.gateT <= 0) { this.gateT = 0.25; this.updateGates(); }
    this.waveT -= dt;
    if (this.waveT <= 0 && !w.over) { this.waveT += WAVE.interval; this.spawnWave(); }
    for (let i = 0; i < this.creeps.length; i++) { const c = this.creeps[i]; if (!c.dead) this.creepThink(c, dt); }
    this.cleanT -= dt;
    if (this.cleanT <= 0) { this.cleanT = 2; this.creeps = this.creeps.filter((c) => !c.dead); }
    // heroes
    for (const s of this.slots) {
      const u = s.unit;
      if (!w.over) s.gold += PASSIVE_GOLD * dt;
      for (const k of KEYS) if (s.cd[k] > 0) s.cd[k] = Math.max(0, s.cd[k] - dt);
      if (u && !u.dead) {
        if (u.hpRegen > 1 && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + (u.hpRegen - 1) * dt);
        if (u.manaRegen > MANA_REGEN && u.mana < u.maxMana) u.mana = Math.min(u.maxMana, u.mana + (u.manaRegen - MANA_REGEN) * dt);
        if (u.rampage) {
          u.rampage.t -= dt;
          if (u.rampage.t <= 0) { u.rampage = null; this.recalc(u); stopFx(w, u, 'rampageFx'); }
          else if (u.rampageFx) u.rampageFx.scale = u.sizeScale || 1;   // the effect reads handle.scale live
        }
        if (s.pending) this.updatePending(s);
        if (u.dead) continue;
      } else if (u && u.dead && !w.over) {
        s.respawnT -= dt;
        if (s.respawnT <= 0) { this.spawnHero(s); }
      }
    }
    for (const b of this.bots) b.update(dt);
    for (const f of this.fountains) this.updateFountain(f, dt);
    updateEffects(this, dt);
    // camps
    for (const c of w.camps) if (c.cleared && c.respT > 0 && this.time >= c.respT && !w.over) { c.respT = 0; this.respawnCamp(c); }
    // auras
    this.auraT -= dt;
    if (this.auraT <= 0) { this.auraT = 0.5; this.updateAuras(); }
  }
  updateAuras() {
    const w = this.w;
    for (const u of w.units) { u.auraArmor = 0; u.auraAS = 0; u.auraRegen = 0; }
    for (const s of this.slots) {
      const h = s.unit; if (!h || h.dead) continue;
      const a = auraValues(s); if (!a) continue;
      for (const n of w.unitsNear(h.x, h.z, AURA_R + 1, tmpList)) {
        if (n.owner !== h.owner || n.dead || Math.hypot(n.x - h.x, n.z - h.z) > AURA_R) continue;
        if (a.armor) n.auraArmor = Math.max(n.auraArmor, a.armor);
        if (a.atkSpeed) n.auraAS = Math.max(n.auraAS, a.atkSpeed);
        if (a.regen) n.auraRegen = Math.max(n.auraRegen, a.regen);
      }
    }
  }

  // ------------------------------------------------------------------ queries for HUD / tests
  scoreboard() {
    return this.slots.map((s) => ({ id: s.id, team: s.team, name: s.name, type: s.type, level: s.level, kills: s.kills, deaths: s.deaths, assists: s.assists, lastHits: s.lastHits, gold: Math.floor(s.gold), alive: !!(s.unit && !s.unit.dead), isPlayer: s.isPlayer, lane: s.lane }));
  }
  summary() {
    const w = this.w, alive = (team) => w.buildings.filter((b) => b.arena && b.owner === team && !b.dead && !b.isCore).length;
    return { t: Math.round(w.time), wave: this.wave, towersLeft: [alive(0), alive(1)], coreHp: this.cores.map((c) => Math.round(c.hp)), kills: this.teamKills.slice(), heroLevels: this.slots.map((s) => s.level), over: w.over ? w.over.winner : null };
  }
}
export { HERO_ABILITIES, rankOf };
