// Heroes (levels, XP, auras), the 6-slot inventory, ground items and neutral camps.
// Pure simulation helpers: world.js / units.js / ai.js call into here.
import * as THREE from 'three';
import { UNITS, HERO_LEVELS, HERO_GAIN, HERO_XP_RANGE, ABILITY_SCALE, AURAS, AURA_RADIUS, ITEMS, INV_SLOTS, reviveCost, reviveTime, itemVis, itemRarityOf, rollItem } from './data.js';
import { RARITY } from '../contracts.js';
import { makeItemVisual, disposeVisual } from './assets.js';

const scratch = [];
export const NEUTRAL = 2;

// ---------------------------------------------------------------- hero stats
export function initHero(u, state) {
  u.def = { ...UNITS[u.type] };            // private copy: levels and items change the stats
  u.base = UNITS[u.type];
  u.isHero = true;
  u.level = state?.level || 1; u.xp = state?.xp || 0;
  u.inv = new Array(INV_SLOTS).fill(null);
  u.maxHp = 0; u.maxMana = 0;
  recalcHero(u);
  u.hp = u.maxHp; u.mana = u.maxMana;
}

export function recalcHero(u) {
  const b = u.base, L = u.level - 1;
  let dmg = b.damage + HERO_GAIN.damage * L, armor = b.armor + (u.level >= 3 ? 1 : 0) + (u.level >= 5 ? 1 : 0), haste = 0, burn = false;
  let hpAdd = 0, manaAdd = 0, regen = 0, ls = 0, as = 0, sight = 0;
  for (const id of u.inv) {
    const it = id && ITEMS[id]; if (!it) continue;
    dmg += it.damage || 0; armor += it.armor || 0; haste += it.speed || 0; if (it.burn) burn = true;
    hpAdd += it.hp || 0; manaAdd += it.mana || 0; regen += it.hpRegen || 0; ls += it.lifesteal || 0; as += it.atkSpeed || 0; sight += it.sight || 0;
  }
  u.def.damage = dmg; u.def.armor = armor; u.def.speed = +(b.speed * (1 + haste)).toFixed(2); u.burnHit = burn;
  u.def.sight = (b.sight || 9) + sight;
  u.xAS = as; u.lifesteal = ls; u.itemRegen = regen;
  const hp = b.hp + HERO_GAIN.hp * L + hpAdd, mana = b.mana + HERO_GAIN.mana * L + manaAdd;
  u.hp = (u.hp || 0) + (hp - u.maxHp); u.mana = (u.mana || 0) + (mana - u.maxMana);
  u.maxHp = hp; u.maxMana = mana; u.def.hp = hp; u.def.mana = mana;
  if (u.hp > hp) u.hp = hp; if (u.mana > mana) u.mana = mana;
}

export const abilityScale = (u) => ABILITY_SCALE[Math.min(4, (u.level || 1) - 1)] || 1;
export const abilityLevel = (u) => (u.level >= 5 ? 3 : u.level >= 3 ? 2 : 1);
export const xpToNext = (u) => (u.level >= 5 ? 0 : HERO_LEVELS[u.level]);

export function giveXp(w, u, n) {
  if (!u.isHero || u.dead) return;
  u.xp += n;
  while (u.level < 5 && u.xp >= HERO_LEVELS[u.level]) levelUp(w, u);
}

export function levelUp(w, u) {
  u.level++;
  recalcHero(u);
  u.levelupT = 1.4; u.levelupSerial = (u.levelupSerial || 0) + 1;
  const fx = w.fx;
  if (fx.on) fx.at('levelup', u.x, u.z, { follow: u.model.root, scale: 1.4 });
  else {
    fx.ring(u.x, u.z, 3.2, 0xffd040, 1.1); fx.ring(u.x, u.z, 1.8, 0xfff0a0, 0.8);
    fx.pillar(u.x, u.z, 0.9, 5, 0xffd040, 1.2);
    fx.burst(u.x, u.gy + 1, u.z, { color: 0xffe070, count: 60, speed: 2.5, life: 1.2, up: 5, gravity: -1 });
  }
  w.floatText(u.x, u.gy + u.height + 0.6, u.z, `Level ${u.level}!`, '#ffd84a');
  w.msg(u.owner, `${u.def.name} reached level ${u.level}`);
  w.emit('sound', { name: 'levelup', x: u.x, z: u.z, owner: u.owner });
  w.emit('levelup', { u });
}

export function xpValue(t) {
  if (t.kind === 'building') return t.def.attack ? 30 : 0;
  if (t.def.hero) return 60 + 40 * (t.level || 1);
  if (t.def.xp) return t.def.xp;
  return { worker: 8, melee: 25, ranged: 25, caster: 35, mounted: 45 }[t.def.role] || 15;
}

// called from world.kill
export function onKill(w, t, killer) {
  if (killer && !t.summoned) {
    const xp = xpValue(t);
    if (xp) for (const h of w.units) if (h.isHero && !h.dead && h.owner === killer.owner && h !== t && Math.hypot(h.x - t.x, h.z - t.z) <= HERO_XP_RANGE) giveXp(w, h, xp);
  }
  if (t.isHero) {
    const p = w.players[t.owner];
    p.heroState = { type: t.type, level: t.level, xp: t.xp }; p.hero = null;
    for (let i = 0; i < INV_SLOTS; i++) if (t.inv[i]) { w.dropItem(t.inv[i], t.x + (Math.random() - 0.5) * 2.2, t.z + (Math.random() - 0.5) * 2.2); t.inv[i] = null; }
    w.msg(t.owner, `${t.def.name} has fallen - revive at the hall`);
  }
  if (t.camp) {
    const c = t.camp;
    if (!c.dropped && c.units.every((m) => m.dead)) {
      c.dropped = true; c.cleared = true;
      const n = 1 + (Math.random() < 0.5 ? 1 : 0);
      for (let k = 0; k < n; k++) { const a = (k / n) * 6.28 + Math.random(); w.dropItem(rollItem(), c.x + Math.cos(a) * 1.2, c.z + Math.sin(a) * 1.2); }
      w.msg(killer ? killer.owner : 0, `${c.name} cleared`);
    }
  }
}

// ---------------------------------------------------------------- hero training state
// What the hall button should show for a hero type of `owner`.
export function heroTrainInfo(w, owner, type) {
  const p = w.players[owner], def = UNITS[type];
  const alive = !!(p.hero && !p.hero.dead);
  const queued = w.buildings.some((b) => !b.dead && b.owner === owner && b.queue.some((q) => UNITS[q.type].hero));
  const st = p.heroState && p.heroState.type === type ? p.heroState : null;
  const cost = st ? reviveCost(st.level) : def.cost, time = st ? reviveTime(st.level) : def.time;
  return { alive, queued, revive: !!st, level: st?.level || 1, cost, time, blocked: alive || queued };
}

// ---------------------------------------------------------------- auras
export function updateAuras(w) {
  for (const u of w.units) { u.auraArmor = 0; u.auraAS = 0; u.auraRegen = 0; }
  for (const h of w.units) {
    if (!h.isHero || h.dead) continue;
    const a = AURAS[h.type]; if (!a) continue;
    for (const n of w.unitsNear(h.x, h.z, AURA_RADIUS + 1, scratch)) {
      if (n.owner !== h.owner || n.dead || Math.hypot(n.x - h.x, n.z - h.z) > AURA_RADIUS) continue;
      if (a.armor) n.auraArmor = Math.max(n.auraArmor, a.armor);
      if (a.attackSpeed) n.auraAS = Math.max(n.auraAS, a.attackSpeed);
      if (a.regen) n.auraRegen = Math.max(n.auraRegen, a.regen);
    }
  }
}

// ---------------------------------------------------------------- ground items
export function dropItem(w, itemId, x, z) {
  const c = w.grid.nearestWalkable(x, z, 6);
  if (c && w.grid.isBlocked(Math.floor(x), Math.floor(z))) { x = c[0] + 0.5; z = c[1] + 0.5; }
  const holder = new THREE.Group();
  const model = makeItemVisual(itemId); holder.add(model);
  const gy = w.heightAt(x, z);
  holder.position.set(x, gy, z); w.scene.add(holder);
  const it = { kind: 'item', owner: -1, id: -(++w.itemSerial), itemId, x, z, gy, mesh: holder, model, dead: false, radius: 0.5, height: 0.9, t: Math.random() * 6, selected: false, def: { name: itemVis(itemId).name, faction: 'neutral', role: 'item' }, rarity: itemRarityOf(itemId), color: RARITY[itemRarityOf(itemId)].color };
  w.items.push(it);
  w.physics?.onItemDrop(it);
  if (w.fx.on) { it.glint = w.fx.sp('item_glint', { position: { x, y: gy + 0.4, z }, follow: holder, groundY: gy, color: itemVis(itemId).color }); spawnBeam(w, it); }
  else w.fx.burst(x, gy + 0.4, z, { color: itemVis(itemId).color, count: 10, speed: 1, life: 0.6, up: 2, gravity: 2 });
  if (!w.quiet) w.emit('sound', { name: 'item_drop', x, z });
  return it;
}

/** loot_beam pillar for magic+ items (stopped on pickup, hidden while the item is out of view). */
export function spawnBeam(w, it) {
  if (it.beam || !RARITY[it.rarity]?.beam || !w.fx.on) return;
  it.beam = w.fx.sp('loot_beam', { position: { x: it.x, y: it.gy, z: it.z }, color: RARITY[it.rarity].color, height: 9, groundY: it.gy });
}

export function pickupItem(w, u, item) {
  if (!u.isHero || item.dead) return false;
  const slot = u.inv.indexOf(null);
  if (slot < 0) { w.msg(u.owner, 'Inventory is full'); w.emit('sound', { name: 'error', x: u.x, z: u.z, owner: u.owner }); return false; }
  u.inv[slot] = item.itemId;
  removeItem(w, item);
  if (w.arena) w.arena.recalc(u); else recalcHero(u);
  w.floatText(u.x, u.gy + u.height + 0.4, u.z, itemVis(item.itemId).name, '#' + RARITY[item.rarity].color.toString(16).padStart(6, '0'));
  w.emit('sound', { name: 'pickup', x: u.x, z: u.z, owner: u.owner, rarity: item.rarity });
  w.emit('inventory', { u });
  return true;
}

export function removeItem(w, item) {
  item.dead = true; item.selected = false;
  if (item.glint) { w.fx.vfx?.stop(item.glint); item.glint = null; }
  if (item.beam) { w.fx.vfx?.stop(item.beam); item.beam = null; }
  w.fx.at('item_pickup', item.x, item.z, { color: itemVis(item.itemId).color });
  w.scene.remove(item.mesh); disposeVisual(item.mesh);
  const i = w.items.indexOf(item); if (i >= 0) w.items.splice(i, 1);
}

export function dropFromSlot(w, u, slot) {
  const id = u.inv?.[slot]; if (!id) return false;
  u.inv[slot] = null; if (w.arena) w.arena.recalc(u); else recalcHero(u);
  const a = u.facing + Math.PI * (0.6 + Math.random() * 0.8);   // at the hero's feet, behind him
  w.dropItem(id, u.x + Math.sin(a) * 0.9, u.z + Math.cos(a) * 0.9);
  w.emit('inventory', { u });
  return true;
}

// Consumables only; passive items are always active while carried.
export function useItem(w, u, slot) {
  const id = u.inv?.[slot], it = id && ITEMS[id];
  if (!it || u.dead) return { ok: false, msg: '' };
  const vis = itemVis(id);
  if (!it.use) return { ok: false, msg: `${vis.name} is a passive item (right-click to drop)` };
  const fx = w.fx;
  if (it.use === 'heal') {
    if (u.hp >= u.maxHp) return { ok: false, msg: 'Already at full health' };
    u.hp = Math.min(u.maxHp, u.hp + it.amount);
    if (fx.on) fx.at('heal', u.x, u.z); else fx.burst(u.x, u.gy + 1, u.z, { color: 0xff5060, count: 24, speed: 1, life: 0.9, up: 3, gravity: -1 });
    w.floatText(u.x, u.gy + u.height + 0.4, u.z, `+${it.amount}`, '#ff8090');
  } else if (it.use === 'mana') {
    if (u.mana >= u.maxMana) return { ok: false, msg: 'Mana is full' };
    u.mana = Math.min(u.maxMana, u.mana + it.amount);
    if (fx.on) fx.at('mana', u.x, u.z); else fx.burst(u.x, u.gy + 1, u.z, { color: 0x50a0ff, count: 24, speed: 1, life: 0.9, up: 3, gravity: -1 });
    w.floatText(u.x, u.gy + u.height + 0.4, u.z, `+${it.amount}`, '#70b0ff');
  } else if (it.use === 'xp') {
    if (u.level >= 5) return { ok: false, msg: 'Already at the highest level' };
    const need = HERO_LEVELS[u.level] - HERO_LEVELS[u.level - 1];
    giveXp(w, u, Math.max(need, HERO_LEVELS[u.level] - u.xp));
  } else if (it.use === 'return') {
    const hall = w.nearestDropoff(u);
    if (!hall) return { ok: false, msg: 'No hall to return to' };
    fx.ring(u.x, u.z, 2.5, 0xe8dcc0, 0.8); fx.pillar(u.x, u.z, 0.8, 4, 0xe8dcc0, 0.8);
    const [sx, sz] = w.spawnPoint(hall, u.x, u.z);
    u.x = sx; u.z = sz; u.gy = w.heightAt(sx, sz); w.setOrder(u, { type: 'idle' });
    fx.ring(u.x, u.z, 2.5, 0xe8dcc0, 0.8); fx.pillar(u.x, u.z, 0.8, 4, 0xe8dcc0, 0.8);
    w.emit('sound', { name: 'zap', x: u.x, z: u.z, owner: u.owner });
  }
  u.inv[slot] = null; recalcHero(u);
  w.emit('inventory', { u });
  return { ok: true };
}

// ---------------------------------------------------------------- neutral camps
export function spawnCamps(w) {
  w.camps = [];
  for (const d of w.map.camps) {
    const camp = { id: d.id, name: d.name, x: d.x, z: d.z, units: [], dropped: false, cleared: false };
    d.units.forEach((type, k) => {
      const a = (k / d.units.length) * Math.PI * 2 + 0.6, r = d.units.length > 1 ? 1.7 : 0;
      let x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
      const c = w.grid.nearestWalkable(x, z, 4); if (c) { x = c[0] + 0.5; z = c[1] + 0.5; }
      const u = w.spawnUnit(type, NEUTRAL, x, z, { facing: Math.random() * 6.28 });
      u.camp = camp; u.home = { x, z };
      camp.units.push(u);
    });
    w.camps.push(camp);
  }
}
export const campAlive = (c) => c.units.filter((u) => !u.dead);
