// Game balance data (lead). Visual data lives in src/contracts.js.
import { UNIT_VISUALS, BUILDING_VISUALS } from '../contracts.js';

export const START_RESOURCES = { gold: 500, lumber: 250 };
export const SUPPLY_MAX = 80;
export const GATHER = {
  gold: { amount: 10, time: 1.6 },
  lumber: { amount: 10, time: 2.8 },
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
};

const OVERRIDES = {
  human_worker: {}, human_swordsman: { armor: 3 }, human_archer: { range: 8.5 }, human_knight: { hp: 780, armor: 4, speed: 4.8 },
  orc_worker: { hp: 250 }, orc_brute: { hp: 500, damage: 17, cooldown: 1.45, armor: 1 }, orc_thrower: { damage: 19, range: 6.5, hp: 300 }, orc_wolfrider: { speed: 5.6, hp: 640, damage: 22 },
  undead_worker: { cost: { gold: 60, lumber: 0 }, hp: 200 }, undead_skeleton: { hp: 340, cost: { gold: 105, lumber: 0 }, time: 15 }, undead_archer: { damage: 13, cooldown: 1.4 }, undead_rider: { hp: 680, damage: 26 },
  human_mage: { damage: 20 }, orc_shaman: { hp: 280, damage: 17 }, undead_necromancer: { hp: 230, damage: 19 },
};

const ROLE_OF = {
  human_worker: 'worker', human_swordsman: 'melee', human_archer: 'ranged', human_knight: 'mounted', human_mage: 'caster', orc_shaman: 'caster', undead_necromancer: 'caster',
  orc_worker: 'worker', orc_brute: 'melee', orc_thrower: 'ranged', orc_wolfrider: 'mounted',
  undead_worker: 'worker', undead_skeleton: 'melee', undead_archer: 'ranged', undead_rider: 'mounted',
};

export const UNITS = {};
for (const [id, vis] of Object.entries(UNIT_VISUALS)) {
  const role = ROLE_OF[id];
  UNITS[id] = { id, role, name: vis.name, faction: vis.faction, projectile: vis.projectile, ...structuredClone(ROLE[role]), ...structuredClone(OVERRIDES[id] || {}) };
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
  BUILDINGS[id] = b;
}

export const FACTION_TECH = {};
for (const f of ['human', 'orc', 'undead']) {
  FACTION_TECH[f] = {
    hall: `${f}_hall`, barracks: `${f}_barracks`, farm: `${f}_farm`, tower: `${f}_tower`,
    worker: `${f}_worker`,
    units: Object.keys(UNITS).filter((u) => UNITS[u].faction === f),
    magic: { human: 'human_sanctum', orc: 'orc_spiritlodge', undead: 'undead_altar' }[f],
    buildable: ['barracks', 'farm', 'magic', 'tower', 'hall'].map((r) => (r === 'magic' ? { human: 'human_sanctum', orc: 'orc_spiritlodge', undead: 'undead_altar' }[f] : `${f}_${r}`)),
  };
}

export const HOTKEYS = { hall: 'H', barracks: 'B', farm: 'F', magic: 'C', tower: 'T', worker: 'W', melee: 'Q', ranged: 'R', mounted: 'E', caster: 'C' };

export const SPELLS = {
  flame_burst: { id: 'flame_burst', name: 'Flame Burst', caster: 'human_mage', hotkey: 'F', cost: 75, range: 10, radius: 3.5, damage: 70, cooldown: 8, target: 'point', desc: 'Calls a burst of fire on the target area, scorching all enemies there.' },
  chain_spark: { id: 'chain_spark', name: 'Chain Spark', caster: 'orc_shaman', hotkey: 'F', cost: 60, range: 9, damage: 55, jumps: 3, jumpRange: 6, cooldown: 6, target: 'unit', desc: 'Lightning leaps between up to 3 enemies.' },
  raise_bones: { id: 'raise_bones', name: 'Raise Bones', caster: 'undead_necromancer', hotkey: 'F', cost: 100, range: 10, count: 2, life: 45, cooldown: 10, target: 'corpse', desc: 'Raises 2 temporary skeleton warriors from a fallen body.' },
};
export const SPELL_OF = { human_mage: 'flame_burst', orc_shaman: 'chain_spark', undead_necromancer: 'raise_bones' };
export const MANA_REGEN = 1;
