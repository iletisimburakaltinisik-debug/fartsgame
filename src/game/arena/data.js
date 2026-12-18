// Arena (MOBA) mode: balance tables. Original numbers, generic genre conventions.
import { ITEM_RARITY, ITEM_VISUALS, ITEM_VISUALS_P8, HERO_ABILITIES } from '../../contracts.js';

export const MAX_LEVEL = 12;
export const MOVE_BOOST = 1.18;           // arena units walk a little faster than in the RTS (long lanes)
// cumulative xp needed to reach level 1..12
export const XP_TABLE = [0, 80, 200, 370, 590, 860, 1180, 1550, 1970, 2440, 2960, 3530];
export const HERO_GROWTH = { hp: 82, mana: 26, damage: 3.8, armor: 0.32 };
export const XP_RADIUS = 15;
export const START_GOLD = 650;
export const PASSIVE_GOLD = 3.4;            // per second per hero
export const SKILL_MAX = { Q: 4, W: 4, E: 3, R: 3 };
export const skillReq = (key, rank) => (key === 'R' ? 6 + 3 * (rank - 1) : 2 * rank - 1);   // hero level needed for the next rank
export const respawnTime = (level) => +((4 + 2 * level) * 0.8).toFixed(1);   // feel pass: x0.8

export const WAVE = { first: 14, interval: 25, melee: 3, ranged: 1, casterEvery: 3 };
export const CREEP_BOUNTY = { melee: 36, ranged: 42, caster: 56, siege: 90 };
export const CREEP_XP = { melee: 62, ranged: 62, caster: 88, siege: 130 };
// late-game breaker (stalemates): from 10:00 creeps gain `perMin` extra HP / damage per minute and every 3rd wave adds a siege beast
// (a heavy mounted creep with extra hit points that smashes buildings); bots that lead in towers push harder.
export const LATE = { start: 600, perMin: 0.14, siegeEvery: 3, siegeHp: 3.2, siegeDmg: 1.1, siegeVsBuildings: 2.4, size: 1.22, leadBonus: 0.1 };
export const CAMP_RESPAWN = 80;
export const CAMP_BOUNTY = { neutral_bandit: 34, neutral_ogre: 70, neutral_golem: 95 };

export const TOWER_TIERS = {
  1: { hp: 750, armor: 4, damage: 56, range: 10, cooldown: 1.15, scale: 1.0, gold: 260, name: 'Outer' },
  2: { hp: 900, armor: 5, damage: 72, range: 10, cooldown: 1.1, scale: 1.08, gold: 340, name: 'Inner' },
  3: { hp: 1050, armor: 6, damage: 90, range: 10.5, cooldown: 1.05, scale: 1.15, gold: 420, name: 'Keep' },
  4: { hp: 1200, armor: 7, damage: 95, range: 10.5, cooldown: 1.0, scale: 1.15, gold: 300, name: 'Core' },
};
export const CORE_DEF = { hp: 2300, armor: 7, sight: 14 };
export const TOWER_FRACTIONS = { 1: 0.38, 2: 0.26, 3: 0.14 };   // along a lane, from the owner's base
export const FOUNTAIN = { radius: 8.5, dmgRadius: 5.4, heal: 0.16, mana: 0.12, damage: 150, tick: 0.6, shopRange: 13.5 };

// ---------------------------------------------------------------- items
// price roughly follows ITEM_RARITY: common 50-160, magic 280-360, rare 600-760, legendary 1250-1400.
// stats: damage armor hp mana speed (fraction) hpRegen manaRegen lifesteal atkSpeed spellAmp sight
export const ARENA_ITEMS = {
  potion_heal:     { price: 60,   use: 'heal', amount: 260, desc: 'Consumable: restores 260 health.' },
  potion_mana:     { price: 50,   use: 'mana', amount: 160, desc: 'Consumable: restores 160 mana.' },
  scroll_return:   { price: 90,   use: 'return', desc: 'Consumable: teleports you to your fountain.' },
  shield_oak:      { price: 160,  armor: 2, hp: 70, desc: '+2 armor, +70 health.' },
  boots_haste:     { price: 300,  speed: 0.18, desc: '+18% movement speed.' },
  ring_might:      { price: 320,  damage: 9, desc: '+9 damage.' },
  amulet_ward:     { price: 290,  armor: 3, hpRegen: 1.5, desc: '+3 armor, +1.5 health regeneration.' },
  gauntlets_ogre:  { price: 350,  damage: 6, atkSpeed: 0.15, hp: 80, desc: '+6 damage, +15% attack speed, +80 health.' },
  cloak_dusk:      { price: 330,  mana: 120, manaRegen: 1.2, armor: 1, desc: '+120 mana, +1.2 mana regeneration, +1 armor.' },
  tome_wisdom:     { price: 460,  use: 'xp', desc: 'Consumable: grants experience worth a level.' },
  blade_ember:     { price: 740,  damage: 17, burn: true, desc: '+17 damage, attacks set enemies ablaze.' },
  staff_sapphire:  { price: 680,  mana: 220, manaRegen: 2, spellAmp: 0.2, desc: '+220 mana, +2 mana regeneration, spells deal 20% more damage.' },
  lantern_moon:    { price: 620,  hpRegen: 3, manaRegen: 1.5, sight: 3, hp: 120, desc: '+120 health, +3 health and +1.5 mana regeneration, +3 sight.' },
  charm_bloodroot: { price: 720,  lifesteal: 0.16, damage: 11, desc: '+11 damage, 16% lifesteal.' },
  orb_storm:       { price: 1280, damage: 20, atkSpeed: 0.22, speed: 0.06, desc: '+20 damage, +22% attack speed, +6% movement speed.' },
  crown_dawn:      { price: 1380, hp: 280, armor: 4, hpRegen: 4, mana: 100, desc: '+280 health, +4 armor, +4 health regeneration, +100 mana.' },
};
export const itemVisual = (id) => ITEM_VISUALS[id] || ITEM_VISUALS_P8[id] || { name: id, color: 0xcccccc, glyph: '?' };
export const SHOP_ORDER = Object.keys(ARENA_ITEMS).sort((a, b) => ARENA_ITEMS[a].price - ARENA_ITEMS[b].price);
export const SELL_RATE = 0.6;
export const itemRarity = (id) => ITEM_RARITY[id] || 'common';

// bot shopping lists, per hero
export const BOT_BUILDS = {
  human_hero: ['potion_heal', 'shield_oak', 'boots_haste', 'amulet_ward', 'ring_might', 'gauntlets_ogre', 'crown_dawn', 'orb_storm'],
  orc_hero: ['potion_heal', 'ring_might', 'boots_haste', 'gauntlets_ogre', 'charm_bloodroot', 'blade_ember', 'orb_storm', 'crown_dawn'],
  undead_hero: ['potion_mana', 'cloak_dusk', 'boots_haste', 'staff_sapphire', 'lantern_moon', 'amulet_ward', 'charm_bloodroot', 'crown_dawn'],
};

// ---------------------------------------------------------------- abilities
// Q: the hero's existing ability (scaled by rank), E: the aura, W/R: new.
// per-rank arrays are indexed rank-1.
export const ABILITIES = {
  human_hero: {
    Q: { id: 'rallying_strike', name: 'Rallying Strike', target: 'self', cost: [60, 66, 72, 78], cd: [11, 10.5, 10, 9.5], radius: [4.6, 5, 5.4, 5.8], damage: [55, 90, 125, 160], stun: [1.4, 1.6, 1.8, 2.0], desc: 'Slams the ground: damages and stuns all enemies around the hero.' },
    W: { id: 'aegis_ward', name: 'Aegis Ward', target: 'ally', range: 11, cost: [70, 75, 80, 85], cd: [16, 15, 14, 13], shield: [140, 220, 300, 380], dur: [6, 6.5, 7, 7.5], desc: 'Wraps an ally (or yourself) in a golden ward that absorbs damage.' },
    E: { id: 'aura_resolve', name: 'Aura of Resolve', target: 'passive', armor: [2, 3, 4], desc: 'Allies within 8 m gain armor.' },
    R: { id: 'sunlance', name: 'Sunlance', target: 'point', range: 15, cost: [140, 170, 200], cd: [55, 50, 45], radius: [3.6, 4.0, 4.4], damage: [260, 420, 600], delay: 1.3, desc: 'Marks the ground; after a short delay a beam of light scorches everything inside.' },
  },
  orc_hero: {
    Q: { id: 'earthshaker_slam', name: 'Earthshaker Slam', target: 'self', cost: [70, 76, 82, 88], cd: [13, 12.5, 12, 11.5], radius: [5, 5.4, 5.8, 6.2], damage: [60, 95, 130, 165], stun: [0.6, 0.7, 0.8, 0.9], knock: [4, 4.5, 5, 5.5], desc: 'A shattering blow that damages enemies around the hero and hurls them back.' },
    W: { id: 'blood_roar', name: 'Blood Roar', target: 'self', cost: [75, 80, 85, 90], cd: [18, 17, 16, 15], radius: [8, 8.5, 9, 9.5], atkSpeed: [0.3, 0.38, 0.46, 0.54], slow: [0.28, 0.34, 0.4, 0.46], dur: [6, 6.5, 7, 7.5], desc: 'A war cry: allies attack faster, enemies are slowed.' },
    E: { id: 'aura_warcry', name: 'Warcry', target: 'passive', atkSpeed: [0.16, 0.24, 0.32], desc: 'Allies within 8 m attack faster.' },
    R: { id: 'rampage', name: 'Rampage', target: 'self', cost: [110, 120, 130], cd: [60, 56, 52], dur: [12, 14, 16], size: [1.3, 1.35, 1.4], damage: [0.35, 0.5, 0.65], lifesteal: [0.22, 0.3, 0.38], desc: 'Swells with fury: bigger, harder hitting, and heals from every blow.' },
  },
  undead_hero: {
    Q: { id: 'soul_drain', name: 'Soul Drain', target: 'unit', range: 8.5, cost: [75, 82, 89, 96], cd: [10, 9.5, 9, 8.5], damage: [105, 165, 225, 285], desc: 'Rips life from an enemy unit and gives it to the hero.' },
    W: { id: 'grave_chill', name: 'Grave Chill', target: 'self', cost: [80, 86, 92, 98], cd: [14, 13.5, 13, 12.5], radius: [6.5, 7, 7.5, 8], damage: [50, 85, 120, 155], slow: [0.35, 0.42, 0.49, 0.56], dur: [4, 4.5, 5, 5.5], desc: 'A frost nova that damages and slows every enemy around the hero.' },
    E: { id: 'aura_vigor', name: 'Grave Vigor', target: 'passive', regen: [2.5, 4, 5.5], desc: 'Allies within 8 m regenerate health.' },
    R: { id: 'requiem_of_bones', name: 'Requiem of Bones', target: 'self', cost: [150, 180, 210], cd: [60, 55, 50], radius: [7.5, 8.5, 9.5], damage: [38, 60, 82], dur: [5, 5.5, 6], tick: 0.5, desc: 'A storm of bone shards rages around the hero, shredding all enemies nearby.' },
  },
};
// sanity: the contract names match
export const abilityNames = (type) => HERO_ABILITIES[type];
export const KEYS = ['Q', 'W', 'E', 'R'];
export const AURA_R = 8;

export const HERO_NAMES = {
  human_hero: ['Aldric', 'Seren', 'Marwen', 'Tavian', 'Isolde', 'Corwin'],
  orc_hero: ['Grukk', 'Ushara', 'Bazgul', 'Mogra', 'Thrakk', 'Durga'],
  undead_hero: ['Velkhan', 'Morwyn', 'Sethis', 'Nyx-Ra', 'Orrin', 'Malzahr'],
};
export const LANES_BY_SIZE = { 1: ['mid'], 2: ['bot', 'top'], 3: ['mid', 'top', 'bot'] };
