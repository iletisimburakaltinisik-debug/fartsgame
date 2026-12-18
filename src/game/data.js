// Game balance data (lead). Visual data lives in src/contracts.js.
import { UNIT_VISUALS, BUILDING_VISUALS, ITEM_VISUALS, ITEM_VISUALS_P8, ITEM_RARITY } from '../contracts.js';

export const START_RESOURCES = { gold: 500, lumber: 250 };
export const SUPPLY_MAX = 80;
// Feel pass: gather trip ~x0.6 (faster harvest, a bit more carried; unit speeds are +35 % on top)
export const GATHER = {
  gold: { amount: 12, time: 1.15 },
  lumber: { amount: 12, time: 2.0 },
};
export const MINE_GOLD = 12000;
export const TREE_LUMBER = 60;
export const AGGRO_RANGE = 9;

// role templates
const ROLE = {
  worker:  { hp: 220, armor: 0, damage: 6,  range: 0.6, cooldown: 1.4, speed: 3.0, sight: 9,  cost: { gold: 75, lumber: 0 },   supply: 1, time: 12, worker: true },
  melee:   { hp: 420, armor: 2, damage: 13, range: 0.7, cooldown: 1.2, speed: 3.1, sight: 10, cost: { gold: 135, lumber: 0 },  supply: 2, time: 18 },
  ranged:  { hp: 260, armor: 0, damage: 15, range: 7.5, cooldown: 1.6, speed: 3.1, sight: 11, cost: { gold: 120, lumber: 40 }, supply: 2, time: 20 },
  caster:  { hp: 240, armor: 0, damage: 18, range: 8.5, cooldown: 1.8, speed: 3.0, sight: 11, cost: { gold: 150, lumber: 50 }, supply: 2, time: 24, mana: 200 },
  mounted: { hp: 700, armor: 3, damage: 24, range: 0.9, cooldown: 1.5, speed: 5.0, sight: 11, cost: { gold: 240, lumber: 60 }, supply: 4, time: 28 },
  hero:    { hp: 600, armor: 3, damage: 26, range: 0.8, cooldown: 1.3, speed: 3.4, sight: 12, cost: { gold: 300, lumber: 100 }, supply: 4, time: 45, mana: 150, hero: true },
  creep:   { hp: 400, armor: 1, damage: 14, range: 0.8, cooldown: 1.4, speed: 3.0, sight: 9, cost: { gold: 0, lumber: 0 }, supply: 0, time: 0, creep: true, xp: 25 },
};

const OVERRIDES = {
  human_worker: {}, human_swordsman: { armor: 3 }, human_archer: { range: 8.5 }, human_knight: { hp: 780, armor: 4, speed: 4.8 },
  orc_worker: { hp: 250 }, orc_brute: { hp: 500, damage: 17, cooldown: 1.45, armor: 1 }, orc_thrower: { damage: 19, range: 6.5, hp: 300 }, orc_wolfrider: { speed: 5.6, hp: 640, damage: 22 },
  undead_worker: { cost: { gold: 60, lumber: 0 }, hp: 200 }, undead_skeleton: { hp: 340, cost: { gold: 105, lumber: 0 }, time: 15 }, undead_archer: { damage: 13, cooldown: 1.4 }, undead_rider: { hp: 680, damage: 26 },
  human_mage: { damage: 20 }, orc_shaman: { hp: 280, damage: 17 }, undead_necromancer: { hp: 230, damage: 19 },
  human_hero: { hp: 640, armor: 4, damage: 26, mana: 160 },
  orc_hero: { hp: 720, armor: 3, damage: 30, cooldown: 1.45, speed: 3.3, mana: 130 },
  undead_hero: { hp: 560, armor: 2, damage: 25, mana: 200, speed: 3.5 },
  neutral_bandit: { hp: 340, armor: 1, damage: 14, cooldown: 1.3, xp: 25 },
  neutral_ogre: { hp: 820, armor: 2, damage: 26, cooldown: 1.9, speed: 2.8, xp: 60 },
  neutral_golem: { hp: 1000, armor: 4, damage: 22, cooldown: 2.0, speed: 2.6, xp: 80 },
};

const ROLE_OF = {
  human_worker: 'worker', human_swordsman: 'melee', human_archer: 'ranged', human_knight: 'mounted', human_mage: 'caster', orc_shaman: 'caster', undead_necromancer: 'caster',
  orc_worker: 'worker', orc_brute: 'melee', orc_thrower: 'ranged', orc_wolfrider: 'mounted',
  undead_worker: 'worker', undead_skeleton: 'melee', undead_archer: 'ranged', undead_rider: 'mounted',
  human_hero: 'hero', orc_hero: 'hero', undead_hero: 'hero',
  neutral_bandit: 'creep', neutral_ogre: 'creep', neutral_golem: 'creep',
};

export const UNITS = {};
for (const [id, vis] of Object.entries(UNIT_VISUALS)) {
  const role = ROLE_OF[id];
  UNITS[id] = { id, role, name: vis.name, faction: vis.faction, projectile: vis.projectile, ...structuredClone(ROLE[role]), ...structuredClone(OVERRIDES[id] || {}) };
}

// ---- feel pass: global tuning multipliers (originals: infantry 3.0-3.1, mounted 4.8-5.6, heroes 3.3-3.5 m/s) ----
export const TUNE = { infantry: 1.35, mounted: 1.25, hero: 1.3, cooldown: 0.8, train: 0.6, build: 0.6, research: 0.7 };
for (const u of Object.values(UNITS)) {
  u.speed = +(u.speed * (u.role === 'mounted' ? TUNE.mounted : u.role === 'hero' ? TUNE.hero : TUNE.infantry)).toFixed(2);
  u.cooldown = +(u.cooldown * TUNE.cooldown).toFixed(2);
  if (u.time) u.time = Math.max(4, Math.round(u.time * TUNE.train));
  u.turn = 13;            // rad/s (745 deg/s)
}

const BROLE = {
  hall:     { hp: 2200, armor: 5, cost: { gold: 400, lumber: 200 }, time: 60, supply: 10, dropoff: true, trains: ['worker'] },
  barracks: { hp: 1300, armor: 3, cost: { gold: 180, lumber: 60 },  time: 35, supply: 0, trains: ['melee', 'ranged', 'mounted'] },
  farm:     { hp: 500,  armor: 1, cost: { gold: 80, lumber: 20 },   time: 20, supply: 8 },
  magic:    { hp: 1100, armor: 3, cost: { gold: 200, lumber: 100 }, time: 40, supply: 0, trains: ['caster'] },
  tower:    { hp: 800,  armor: 4, cost: { gold: 110, lumber: 80 },  time: 30, supply: 0, attack: { damage: 17, range: 9, cooldown: 1.3 } },
};

const MAGIC = ['sanctum', 'spiritlodge', 'altar'];
export const BUILDINGS = {};
for (const [id, vis] of Object.entries(BUILDING_VISUALS)) {
  const role = MAGIC.includes(id.split('_')[1]) ? 'magic' : id.split('_')[1];
  const b = { id, role, name: vis.name, faction: vis.faction, footprint: vis.footprint, projectile: vis.projectile, ...structuredClone(BROLE[role]) };
  b.trains = (b.trains || []).map((r) => Object.keys(ROLE_OF).find((u) => ROLE_OF[u] === r && UNITS[u].faction === vis.faction));
  b.time = Math.round(b.time * TUNE.build);
  if (b.attack) b.attack.cooldown = +(b.attack.cooldown * TUNE.cooldown).toFixed(2);
  BUILDINGS[id] = b;
}

// heroes are trained at the hall (one per faction, unique)
for (const f of ['human', 'orc', 'undead']) BUILDINGS[`${f}_hall`].trains.push(`${f}_hero`);

export const FACTION_TECH = {};
for (const f of ['human', 'orc', 'undead']) {
  FACTION_TECH[f] = {
    hall: `${f}_hall`, barracks: `${f}_barracks`, farm: `${f}_farm`, tower: `${f}_tower`,
    worker: `${f}_worker`,
    units: Object.keys(UNITS).filter((u) => UNITS[u].faction === f),
    hero: `${f}_hero`,
    magic: { human: 'human_sanctum', orc: 'orc_spiritlodge', undead: 'undead_altar' }[f],
    buildable: ['barracks', 'farm', 'magic', 'tower', 'hall'].map((r) => (r === 'magic' ? { human: 'human_sanctum', orc: 'orc_spiritlodge', undead: 'undead_altar' }[f] : `${f}_${r}`)),
  };
}

export const HOTKEYS = { hall: 'H', barracks: 'B', farm: 'F', magic: 'C', tower: 'T', worker: 'W', melee: 'Q', ranged: 'R', mounted: 'E', caster: 'C', hero: 'G' };

export const SPELLS = {
  flame_burst: { id: 'flame_burst', name: 'Flame Burst', caster: 'human_mage', hotkey: 'F', cost: 75, range: 10, radius: 3.5, damage: 70, cooldown: 8, target: 'point', desc: 'Calls a burst of fire on the target area, scorching all enemies there.' },
  chain_spark: { id: 'chain_spark', name: 'Chain Spark', caster: 'orc_shaman', hotkey: 'F', cost: 60, range: 9, damage: 55, jumps: 3, jumpRange: 6, cooldown: 6, target: 'unit', desc: 'Lightning leaps between up to 3 enemies.' },
  raise_bones: { id: 'raise_bones', name: 'Raise Bones', caster: 'undead_necromancer', hotkey: 'F', cost: 100, range: 10, count: 2, life: 45, cooldown: 10, target: 'corpse', desc: 'Raises 2 temporary skeleton warriors from a fallen body.' },
};
export const SPELL_OF = { human_mage: 'flame_burst', orc_shaman: 'chain_spark', undead_necromancer: 'raise_bones' };
export const MANA_REGEN = 1;

// ---------------------------------------------------------------- heroes
export const HERO_LEVELS = [0, 80, 220, 420, 700];   // xp needed to reach level 1..5
export const HERO_GAIN = { hp: 90, damage: 5, mana: 40 };   // per level above 1 (+1 armor at levels 3 and 5)
export const HERO_XP_RANGE = 12;
export const ABILITY_SCALE = [1, 1, 1.35, 1.35, 1.75];       // by hero level (lv3 / lv5 stronger)
export const AURA_RADIUS = 8;
export const AURAS = {
  human_hero: { name: 'Aura of Resolve', armor: 2, desc: 'Allies within 8 m gain +2 armor.' },
  orc_hero: { name: 'Warcry', attackSpeed: 0.2, desc: 'Allies within 8 m attack 20% faster.' },
  undead_hero: { name: 'Grave Vigor', regen: 2.5, desc: 'Allies within 8 m regenerate 2.5 HP per second.' },
};
export const reviveCost = (level) => ({ gold: 150 + 100 * level, lumber: 50 + 10 * level });
export const reviveTime = (level) => Math.round((20 + 6 * level) * TUNE.train);

SPELLS.rallying_strike = { id: 'rallying_strike', name: 'Rallying Strike', caster: 'human_hero', hotkey: 'F', cost: 60, range: 1, radius: 4.5, damage: 55, stun: 1.8, cooldown: 12, target: 'self', desc: 'Slams the ground, damaging and stunning every enemy around the hero. Stronger at levels 3 and 5.' };
SPELLS.earthshaker_slam = { id: 'earthshaker_slam', name: 'Earthshaker Slam', caster: 'orc_hero', hotkey: 'F', cost: 70, range: 1, radius: 5, damage: 60, knock: 4, stun: 0.6, cooldown: 14, target: 'self', desc: 'A shattering blow that damages enemies around the hero and hurls them back. Stronger at levels 3 and 5.' };
SPELLS.soul_drain = { id: 'soul_drain', name: 'Soul Drain', caster: 'undead_hero', hotkey: 'F', cost: 75, range: 8, damage: 110, cooldown: 12, target: 'unit', desc: 'Rips life from an enemy unit and gives it to the hero. Stronger at levels 3 and 5.' };
SPELL_OF.human_hero = 'rallying_strike'; SPELL_OF.orc_hero = 'earthshaker_slam'; SPELL_OF.undead_hero = 'soul_drain';

// ---------------------------------------------------------------- items
// Names, glyphs and colours live in ITEM_VISUALS (contracts); these are the effects.
export const ITEMS = {
  potion_heal:   { use: 'heal', amount: 300, desc: 'Restores 300 health. Consumed on use.' },
  potion_mana:   { use: 'mana', amount: 150, desc: 'Restores 150 mana. Consumed on use.' },
  ring_might:    { damage: 6, desc: 'Passive: +6 damage.' },
  boots_haste:   { speed: 0.15, desc: 'Passive: +15% movement speed.' },
  amulet_ward:   { armor: 3, desc: 'Passive: +3 armor.' },
  tome_wisdom:   { use: 'xp', desc: 'Grants one level worth of experience. Consumed on use.' },
  blade_ember:   { damage: 10, burn: true, desc: 'Passive: +10 damage, attacks set enemies ablaze.' },
  scroll_return: { use: 'return', desc: 'Teleports the hero back to the hall. Consumed on use.' },
};
// Phase 8 items (names/glyphs in ITEM_VISUALS_P8). hp/mana add to the maxima, hpRegen per second, atkSpeed/lifesteal are fractions.
Object.assign(ITEMS, {
  shield_oak:      { armor: 2, hp: 70, desc: 'Passive: +2 armor, +70 health.' },
  gauntlets_ogre:  { damage: 6, atkSpeed: 0.15, hp: 80, desc: 'Passive: +6 damage, +15% attack speed, +80 health.' },
  cloak_dusk:      { mana: 120, armor: 1, desc: 'Passive: +120 mana, +1 armor.' },
  staff_sapphire:  { mana: 220, damage: 4, desc: 'Passive: +220 mana, +4 damage.' },
  lantern_moon:    { hp: 120, hpRegen: 3, sight: 3, desc: 'Passive: +120 health, +3 health regeneration, +3 sight.' },
  charm_bloodroot: { damage: 11, lifesteal: 0.16, desc: 'Passive: +11 damage, 16% lifesteal.' },
  orb_storm:       { damage: 20, atkSpeed: 0.22, speed: 0.06, desc: 'Passive: +20 damage, +22% attack speed, +6% movement speed.' },
  crown_dawn:      { hp: 280, armor: 4, hpRegen: 4, mana: 100, desc: 'Passive: +280 health, +4 armor, +4 health regeneration, +100 mana.' },
});
// drop weights: commons often, magic sometimes, rares rarely, legendaries very rarely
export const DROP_WEIGHTS = {
  potion_heal: 5, potion_mana: 3, scroll_return: 2, shield_oak: 2.5,
  ring_might: 2, boots_haste: 2, amulet_ward: 2, gauntlets_ogre: 1.8, cloak_dusk: 1.8,
  tome_wisdom: 1, blade_ember: 0.9, staff_sapphire: 0.9, lantern_moon: 0.8, charm_bloodroot: 0.8,
  orb_storm: 0.2, crown_dawn: 0.2,
};
/** visuals for any item id (ITEM_VISUALS or ITEM_VISUALS_P8); never undefined. */
export const itemVis = (id) => ITEM_VISUALS[id] || ITEM_VISUALS_P8[id] || { name: String(id), color: 0xcccccc, glyph: '?', desc: '' };
export const itemRarityOf = (id) => ITEM_RARITY[id] || 'common';
export const itemDesc = (id) => ITEMS[id]?.desc || itemVis(id).desc || '';
/** weighted random item id (optionally restricted to `ids`). */
export function rollItem(ids, rnd = Math.random) {
  const keys = ids || Object.keys(DROP_WEIGHTS);
  let tot = 0; for (const k of keys) tot += DROP_WEIGHTS[k] ?? 1;
  let r = rnd() * tot;
  for (const k of keys) { r -= DROP_WEIGHTS[k] ?? 1; if (r <= 0) return k; }
  return keys[0];
}
export const INV_SLOTS = 6;

// ---------------------------------------------------------------- neutral camps
export const CREEP_AGGRO = 7;
export const CREEP_LEASH = 14;
