// Procedural sound effects: one recipe per AUDIO_EVENTS id.
// Each recipe wires nodes into an (Offline)AudioContext through the kit; the engine
// pre-renders several takes per id into AudioBuffers and plays those at runtime.
import { makeKit } from './kit.js';
import { mulberry32, sanitize, makeOffline, offlineAvailable, hashStr } from './dsp.js';

// meta: dur (s), takes, voices (per-id limit), cd (cooldown s), bus, level (render peak),
// pv (pitch variation +-), reverb, loop, prio (lower renders first), pos (positional by default)
const M = (o) => Object.assign({ takes: 2, voices: 4, cd: 0.04, bus: 'sfx', level: 0.8, pv: 0.05, prio: 5, pos: true }, o);
export const SFX_META = {
  ui_click: M({ dur: 0.12, takes: 1, voices: 3, cd: 0.03, bus: 'ui', level: 0.45, pv: 0.02, prio: 0, pos: false }),
  ui_hover: M({ dur: 0.1, takes: 1, voices: 2, cd: 0.05, bus: 'ui', level: 0.22, pv: 0.03, prio: 0, pos: false }),
  ui_error: M({ dur: 0.4, takes: 1, voices: 2, cd: 0.15, bus: 'ui', level: 0.5, pv: 0.01, prio: 0, pos: false }),
  ui_place: M({ dur: 0.45, takes: 2, voices: 3, cd: 0.08, bus: 'ui', level: 0.7, prio: 0, pos: false }),
  ui_gold: M({ dur: 0.8, takes: 1, voices: 3, cd: 0.06, bus: 'ui', level: 0.5, pv: 0.02, reverb: { wet: 0.15, dur: 0.6 }, prio: 0, pos: false }),
  ui_alert: M({ dur: 0.8, takes: 1, voices: 1, cd: 0.8, bus: 'ui', level: 0.65, pv: 0, prio: 0, pos: false }),
  ack_human: M({ dur: 0.7, takes: 2, voices: 3, cd: 0.08, bus: 'ui', level: 0.55, pv: 0.01, prio: 1, pos: false }),
  ack_orc: M({ dur: 0.7, takes: 1, voices: 3, cd: 0.08, bus: 'ui', level: 0.7, pv: 0.04, prio: 1, pos: false }),
  ack_undead: M({ dur: 0.9, takes: 1, voices: 3, cd: 0.08, bus: 'ui', level: 0.55, pv: 0.03, reverb: { wet: 0.25, dur: 0.9 }, prio: 1, pos: false }),
  sword_hit: M({ dur: 0.55, takes: 4, voices: 6, cd: 0.035, level: 0.75, pv: 0.07, prio: 1 }),
  axe_hit: M({ dur: 0.6, takes: 3, voices: 6, cd: 0.035, level: 0.8, pv: 0.07, prio: 1 }),
  blunt_hit: M({ dur: 0.5, takes: 3, voices: 6, cd: 0.035, level: 0.8, pv: 0.07, prio: 1 }),
  bite: M({ dur: 0.45, takes: 3, voices: 4, cd: 0.05, level: 0.7, pv: 0.07, prio: 2 }),
  bow_fire: M({ dur: 0.5, takes: 3, voices: 6, cd: 0.04, level: 0.6, pv: 0.06, prio: 2 }),
  arrow_hit: M({ dur: 0.35, takes: 3, voices: 6, cd: 0.03, level: 0.6, pv: 0.07, prio: 2 }),
  throw: M({ dur: 0.5, takes: 2, voices: 4, cd: 0.05, level: 0.55, pv: 0.07, prio: 3 }),
  cast: M({ dur: 1.1, takes: 2, voices: 4, cd: 0.08, level: 0.65, pv: 0.05, reverb: { wet: 0.35, dur: 1.2 }, prio: 2 }),
  fireball: M({ dur: 1.2, takes: 2, voices: 3, cd: 0.1, level: 0.8, pv: 0.05, prio: 3 }),
  explosion: M({ dur: 2.0, takes: 2, voices: 3, cd: 0.1, level: 0.9, pv: 0.06, reverb: { wet: 0.2, dur: 1.4, decay: 2.5, bright: 0.35 }, prio: 3 }),
  lightning: M({ dur: 1.5, takes: 2, voices: 3, cd: 0.1, level: 0.85, pv: 0.05, reverb: { wet: 0.25, dur: 1.2 }, prio: 3 }),
  shadow: M({ dur: 1.4, takes: 1, voices: 3, cd: 0.1, level: 0.7, pv: 0.05, reverb: { wet: 0.35, dur: 1.4 }, prio: 3 }),
  heal: M({ dur: 1.4, takes: 1, voices: 3, cd: 0.1, level: 0.6, pv: 0.02, reverb: { wet: 0.4, dur: 1.5 }, prio: 3 }),
  mana: M({ dur: 0.9, takes: 1, voices: 3, cd: 0.1, level: 0.55, pv: 0.03, reverb: { wet: 0.3, dur: 1.0 }, prio: 4 }),
  death_human: M({ dur: 1.2, takes: 4, voices: 4, cd: 0.06, level: 0.8, pv: 0.08, prio: 1 }),
  death_orc: M({ dur: 1.4, takes: 4, voices: 4, cd: 0.06, level: 0.85, pv: 0.08, prio: 1 }),
  death_undead: M({ dur: 1.4, takes: 4, voices: 4, cd: 0.06, level: 0.75, pv: 0.07, prio: 1 }),
  death_beast: M({ dur: 1.3, takes: 3, voices: 4, cd: 0.06, level: 0.8, pv: 0.08, prio: 2 }),
  chop: M({ dur: 0.45, takes: 3, voices: 5, cd: 0.05, level: 0.7, pv: 0.07, prio: 2 }),
  tree_fall: M({ dur: 2.6, takes: 2, voices: 2, cd: 0.2, level: 0.8, pv: 0.05, prio: 4 }),
  mine: M({ dur: 0.5, takes: 3, voices: 5, cd: 0.05, level: 0.7, pv: 0.07, prio: 3 }),
  hammer: M({ dur: 0.6, takes: 3, voices: 5, cd: 0.05, level: 0.7, pv: 0.06, prio: 3 }),
  building_done: M({ dur: 2.0, takes: 1, voices: 2, cd: 0.3, level: 0.7, pv: 0.0, reverb: { wet: 0.3, dur: 1.4 }, prio: 4 }),
  collapse: M({ dur: 3.2, takes: 2, voices: 2, cd: 0.3, level: 0.9, pv: 0.05, reverb: { wet: 0.2, dur: 1.2, bright: 0.3 }, prio: 4 }),
  fire_loop: M({ dur: 2.4, takes: 1, voices: 6, cd: 0.1, level: 0.55, pv: 0.03, loop: true, prio: 5 }),
  levelup: M({ dur: 2.2, takes: 1, voices: 2, cd: 0.3, level: 0.7, pv: 0, reverb: { wet: 0.4, dur: 1.6 }, prio: 4 }),
  item_drop: M({ dur: 0.7, takes: 2, voices: 4, cd: 0.05, level: 0.65, pv: 0.05, prio: 4 }),
  item_pickup: M({ dur: 0.4, takes: 2, voices: 4, cd: 0.05, level: 0.6, pv: 0.04, prio: 4 }),
  item_rare: M({ dur: 1.6, takes: 1, voices: 2, cd: 0.2, level: 0.65, pv: 0.0, reverb: { wet: 0.4, dur: 1.6 }, prio: 4 }),
  potion: M({ dur: 0.9, takes: 2, voices: 3, cd: 0.1, level: 0.6, pv: 0.05, prio: 4 }),
  respawn: M({ dur: 2.0, takes: 1, voices: 2, cd: 0.3, level: 0.65, pv: 0, reverb: { wet: 0.45, dur: 1.8 }, prio: 4 }),
  gold_pop: M({ dur: 0.7, takes: 3, voices: 5, cd: 0.04, level: 0.55, pv: 0.04, reverb: { wet: 0.12, dur: 0.5 }, prio: 4 }),
  ability_rally: M({ dur: 1.5, takes: 1, voices: 2, cd: 0.2, level: 0.8, pv: 0.0, reverb: { wet: 0.3, dur: 1.2 }, prio: 4 }),
  ability_slam: M({ dur: 1.4, takes: 2, voices: 2, cd: 0.2, level: 0.9, pv: 0.05, prio: 4 }),
  ability_drain: M({ dur: 1.5, takes: 1, voices: 2, cd: 0.2, level: 0.7, pv: 0.03, reverb: { wet: 0.3, dur: 1.2 }, prio: 4 }),
  ability_aegis: M({ dur: 1.4, takes: 1, voices: 2, cd: 0.2, level: 0.7, pv: 0.0, reverb: { wet: 0.35, dur: 1.3 }, prio: 4 }),
  ability_roar: M({ dur: 1.7, takes: 2, voices: 2, cd: 0.2, level: 0.9, pv: 0.05, prio: 4 }),
  ability_chill: M({ dur: 1.5, takes: 1, voices: 2, cd: 0.2, level: 0.65, pv: 0.03, reverb: { wet: 0.35, dur: 1.3 }, prio: 4 }),
  ult_sunlance: M({ dur: 3.0, takes: 1, voices: 1, cd: 0.5, level: 0.95, pv: 0.0, reverb: { wet: 0.3, dur: 1.6 }, prio: 4 }),
  ult_rampage: M({ dur: 2.6, takes: 1, voices: 1, cd: 0.5, level: 0.95, pv: 0.0, prio: 4 }),
  ult_requiem: M({ dur: 3.4, takes: 1, voices: 1, cd: 0.5, level: 0.9, pv: 0.0, reverb: { wet: 0.4, dur: 2.0 }, prio: 4 }),
  horn_wave: M({ dur: 3.0, takes: 1, voices: 1, cd: 1.0, bus: 'ui', level: 0.85, pv: 0.0, reverb: { wet: 0.35, dur: 1.8 }, prio: 2, pos: false }),
  tower_shot: M({ dur: 0.7, takes: 2, voices: 4, cd: 0.1, level: 0.75, pv: 0.05, prio: 3 }),
  core_hit: M({ dur: 1.3, takes: 2, voices: 2, cd: 0.1, level: 0.9, pv: 0.04, reverb: { wet: 0.2, dur: 1.0 }, prio: 3 }),
  victory: M({ dur: 4.0, takes: 1, voices: 1, cd: 1.0, bus: 'ui', level: 0.85, pv: 0, reverb: { wet: 0.35, dur: 1.8 }, prio: 6, pos: false }),
  defeat: M({ dur: 4.0, takes: 1, voices: 1, cd: 1.0, bus: 'ui', level: 0.8, pv: 0, reverb: { wet: 0.4, dur: 2.0 }, prio: 6, pos: false }),
};

const R = {};
// ------------------------------------------------------------------ UI
R.ui_click = (k) => {
  k.noise({ dur: 0.025, filter: 'highpass', f: 3500, g: 0.5 });
  k.osc({ type: 'triangle', f: 1150, f2: 720, dur: 0.06, g: 0.5 });
  k.osc({ f: 2300, f2: 1500, dur: 0.03, g: 0.2 });
};
R.ui_hover = (k) => { k.osc({ f: 1500, f2: 1760, dur: 0.07, a: 0.015, g: 0.3 }); k.osc({ f: 3000, dur: 0.05, a: 0.012, g: 0.08 }); };
R.ui_error = (k) => {
  k.osc({ type: 'sawtooth', f: 170, f2: 108, dur: 0.3, g: 0.5, lp: 900, lp2: 300 });
  k.osc({ type: 'square', f: 178, f2: 112, dur: 0.3, g: 0.25, lp: 700 });
  k.osc({ type: 'sawtooth', f: 160, f2: 100, dur: 0.18, t: 0.17, g: 0.3, lp: 600 });
};
R.ui_place = (k) => {
  k.osc({ f: 175, f2: 62, dur: 0.22, g: 0.9 });
  k.noise({ dur: 0.08, f: 900, q: 0.9, g: 0.55 });
  k.noise({ dur: 0.03, filter: 'highpass', f: 2500, g: 0.25 });
  k.ring({ f: 520, ratios: [1, 2.3, 3.7], dec: 0.15, g: 0.12, t: 0.01 });
};
R.ui_gold = (k) => {
  k.fm({ fc: 2093, ratio: 3.5, idx: 1.6, idx2: 0.02, dur: 0.55, g: 0.35 });
  k.fm({ fc: 3136, ratio: 3.5, idx: 1.4, idx2: 0.02, dur: 0.6, t: 0.085, g: 0.35 });
  k.noise({ dur: 0.05, filter: 'highpass', f: 7000, g: 0.12 });
};
R.ui_alert = (k) => {
  for (let i = 0; i < 2; i++) {
    const t = i * 0.3;
    k.osc({ type: 'sawtooth', f: 330, dur: 0.26, a: 0.02, g: 0.45, lp: 1300, lp2: 700, t });
    k.osc({ type: 'sawtooth', f: 495, dur: 0.26, a: 0.02, g: 0.25, lp: 1300, lp2: 700, t, det: 6 });
    k.osc({ f: 82, f2: 60, dur: 0.2, g: 0.5, t });
  }
};
R.ack_human = (k) => {
  const base = k.rr(0, 1) < 0.5 ? [62, 69] : [64, 71];
  k.pluck({ midi: base[0], g: 0.8, bright: 0.65, dur: 0.6 });
  k.pluck({ midi: base[1], g: 0.7, bright: 0.65, t: 0.12, dur: 0.6 });
  k.fm({ fc: mtofx(base[1] + 12), ratio: 2, idx: 0.6, idx2: 0.01, dur: 0.4, t: 0.12, g: 0.1 });
};
R.ack_orc = (k) => {
  k.osc({ type: 'sawtooth', f: 98, f2: 92, dur: 0.4, a: 0.03, g: 0.5, lp: 600, lp2: 1000 });
  k.osc({ type: 'sawtooth', f: 98.8, f2: 90, dur: 0.4, a: 0.03, g: 0.4, lp: 600, lp2: 1000 });
  k.osc({ f: 100, f2: 45, dur: 0.3, g: 0.9 });
  k.noise({ dur: 0.12, f: 300, q: 0.7, g: 0.5 });
  k.osc({ f: 85, f2: 40, dur: 0.3, g: 0.8, t: 0.2 });
  k.noise({ dur: 0.1, f: 260, q: 0.7, g: 0.4, t: 0.2 });
};
R.ack_undead = (k) => {
  k.fm({ fc: 196, ratio: 1.41, idx: 3, idx2: 0.4, dur: 0.75, a: 0.08, g: 0.45 });
  k.fm({ fc: 98, ratio: 1.5, idx: 2, idx2: 0.3, dur: 0.8, a: 0.1, g: 0.35 });
  k.noise({ dur: 0.7, a: 0.2, filter: 'bandpass', f: 1800, f2: 900, q: 4, g: 0.12 });
  k.formant({ f0: 140, f1: 110, dur: 0.7, a: 0.15, g: 0.2, vow: 'u', vow2: 'o', rough: 0, breath: 0.6 });
};
function mtofx(m) { return 440 * Math.pow(2, (m - 69) / 12); }

// ------------------------------------------------------------------ combat
R.sword_hit = (k) => {
  const f = k.rr(2000, 2900);
  k.noise({ dur: 0.04, f: 3800, q: 0.7, g: 0.9 });
  k.noise({ dur: 0.1, filter: 'highpass', f: 5000, g: 0.35 });
  k.ring({ f, ratios: [1, 2.76, 5.4, 8.93], dec: 0.45, g: 0.38 });
  k.ring({ f: f * 0.62, ratios: [1, 2.32, 4.1], dec: 0.3, g: 0.2 });
  k.osc({ f: 140, f2: 60, dur: 0.14, g: 0.7 });
};
R.axe_hit = (k) => {
  k.noise({ dur: 0.07, filter: 'lowpass', f: 2200, f2: 500, g: 0.9 });
  k.noise({ dur: 0.03, filter: 'highpass', f: 3500, g: 0.4 });
  k.osc({ f: 100, f2: 42, dur: 0.22, g: 1.0 });
  k.ring({ f: k.rr(1100, 1500), ratios: [1, 2.76, 5.4], dec: 0.35, g: 0.25 });
  k.noise({ dur: 0.12, f: 700, q: 2, g: 0.35, t: 0.02 });
};
R.blunt_hit = (k) => {
  k.osc({ f: 95, f2: 36, dur: 0.28, g: 1.0 });
  k.noise({ dur: 0.1, filter: 'lowpass', f: 900, f2: 250, g: 0.9 });
  k.noise({ dur: 0.02, filter: 'highpass', f: 2500, g: 0.3 });
  k.osc({ f: 240, f2: 110, dur: 0.12, g: 0.4 });
};
R.bite = (k) => {
  k.noise({ dur: 0.03, f: 2800, q: 1.2, g: 0.7 });
  k.noise({ dur: 0.05, f: 1700, q: 2, g: 0.5, t: 0.045 });
  k.formant({ f0: 120, f1: 80, dur: 0.3, g: 0.4, vow: 'a', rough: 0.8, breath: 0.4 });
  k.osc({ f: 150, f2: 70, dur: 0.1, g: 0.4, t: 0.03 });
};
R.bow_fire = (k) => {
  const f = k.rr(150, 190);
  k.osc({ type: 'triangle', f, f2: f * 0.98, dur: 0.28, g: 0.7, vib: { rate: 38, depth: 14 } });
  k.pluck({ midi: 43 + Math.round(k.rr(0, 2)), g: 0.4, bright: 0.9, dur: 0.3 });
  k.noise({ dur: 0.04, filter: 'highpass', f: 3000, g: 0.5 });
  k.noise({ dur: 0.3, f: 2500, f2: 700, q: 1.5, g: 0.25, t: 0.03 });
};
R.arrow_hit = (k) => {
  k.noise({ dur: 0.03, filter: 'highpass', f: 2500, g: 0.5 });
  k.osc({ f: 210, f2: 95, dur: 0.12, g: 0.8 });
  k.noise({ dur: 0.1, f: 600, q: 1.2, g: 0.4 });
  k.osc({ type: 'triangle', f: 880, dur: 0.22, g: 0.18, vib: { rate: 45, depth: 20 }, t: 0.01 });
};
R.throw = (k) => {
  k.noise({ dur: 0.38, f: 400, f2: 1900, q: 1.2, g: 0.6, a: 0.12 });
  k.noise({ dur: 0.2, f: 1900, f2: 500, q: 1.2, g: 0.4, t: 0.25, a: 0.02 });
};

// ------------------------------------------------------------------ magic
R.cast = (k) => {
  const f = k.rr(560, 700);
  k.fm({ fc: f, fc2: f * 1.5, ratio: 2.01, idx: 2.5, idx2: 0.1, dur: 0.9, a: 0.12, g: 0.4 });
  k.fm({ fc: f * 2, fc2: f * 3, ratio: 3.01, idx: 1.5, idx2: 0.05, dur: 0.8, a: 0.08, g: 0.22, t: 0.05 });
  k.noise({ dur: 0.6, filter: 'highpass', f: 5500, a: 0.2, g: 0.1 });
  k.osc({ f: f * 4, f2: f * 5, dur: 0.5, a: 0.1, g: 0.08, vib: { rate: 9, depth: 25 } });
};
R.fireball = (k) => {
  k.noise({ dur: 0.9, filter: 'lowpass', f: 400, f2: 2600, a: 0.25, g: 0.9, color: 'pink' });
  k.noise({ dur: 0.8, filter: 'lowpass', f: 2600, f2: 500, a: 0.01, t: 0.5, g: 0.5, color: 'pink' });
  k.crackle({ dur: 1.1, rate: 90, g: 0.7, f: 2800, decayMs: 4 });
  k.osc({ type: 'sawtooth', f: 90, f2: 55, dur: 1.0, a: 0.2, g: 0.35, lp: 400 });
  k.osc({ f: 120, f2: 38, dur: 0.5, g: 0.6, t: 0.55 });
};
R.explosion = (k) => {
  const d = k.dist(5);
  k.osc({ f: 85, f2: 22, dur: 1.2, a: 0.006, g: 1.1, dest: d });
  k.noise({ dur: 1.3, filter: 'lowpass', f: 5000, f2: 150, a: 0.003, g: 1.0, color: 'pink', dest: d });
  k.noise({ dur: 0.08, filter: 'highpass', f: 2000, g: 0.9 });
  k.crackle({ dur: 1.8, rate: 55, g: 0.6, f: 1400, decayMs: 8, t: 0.12 });
  k.noise({ dur: 1.5, filter: 'lowpass', f: 180, a: 0.1, g: 0.8, color: 'brown', t: 0.1 });
};
R.lightning = (k) => {
  k.noise({ dur: 0.06, filter: 'highpass', f: 3000, g: 1.0 });
  k.crackle({ dur: 0.5, rate: 220, g: 0.8, f: 4500, filter: 'highpass', decayMs: 2 });
  k.osc({ type: 'sawtooth', f: 3200, f2: 180, dur: 0.35, g: 0.35, lp: 5000, lp2: 600 });
  k.osc({ type: 'square', f: 60, dur: 0.3, g: 0.3, lp: 300 });
  k.noise({ dur: 1.1, filter: 'lowpass', f: 500, f2: 100, a: 0.15, t: 0.15, g: 0.8, color: 'brown' });
  k.osc({ f: 70, f2: 30, dur: 0.9, g: 0.6, t: 0.12 });
};
R.shadow = (k) => {
  k.fm({ fc: 110, fc2: 70, ratio: 1.414, idx: 3, idx2: 0.4, dur: 1.2, a: 0.25, g: 0.5 });
  k.noise({ dur: 1.0, filter: 'bandpass', f: 300, f2: 2400, q: 3, a: 0.5, g: 0.18 });
  k.formant({ f0: 160, f1: 100, dur: 1.0, a: 0.3, g: 0.22, vow: 'u', vow2: 'o', rough: 0.2, breath: 0.9 });
  k.osc({ f: 55, f2: 40, dur: 1.2, a: 0.15, g: 0.6 });
  k.noise({ dur: 0.3, filter: 'highpass', f: 6000, a: 0.25, t: 0.5, g: 0.08 });
};
R.heal = (k) => {
  const notes = [76, 81, 85, 88];
  notes.forEach((m, i) => {
    const t = i * 0.1;
    k.fm({ fc: mtofx(m), ratio: 3.5, idx: 1.2, idx2: 0.02, dur: 0.9, g: 0.3, t });
    k.osc({ f: mtofx(m), dur: 0.8, g: 0.12, t, a: 0.02 });
  });
  k.noise({ dur: 0.9, filter: 'highpass', f: 7500, a: 0.3, g: 0.08 });
};
R.mana = (k) => {
  const f = k.rr(700, 800);
  k.osc({ f, f2: f * 2, dur: 0.6, a: 0.15, g: 0.3, vib: { rate: 7, depth: 10 } });
  k.osc({ f: f * 1.005, f2: f * 2.01, dur: 0.6, a: 0.15, g: 0.25 });
  k.fm({ fc: f * 3, fc2: f * 4, ratio: 2, idx: 1, idx2: 0.1, dur: 0.6, a: 0.1, g: 0.14 });
  k.noise({ dur: 0.5, filter: 'highpass', f: 6500, a: 0.2, g: 0.07 });
};

// ------------------------------------------------------------------ deaths
R.death_human = (k) => {
  const f0 = k.rr(170, 230);
  k.formant({ f0, f1: f0 * 0.42, dur: 0.55, g: 0.75, vow: 'a', vow2: 'o', rough: 0.25, breath: 0.35, a: 0.03 });
  k.noise({ dur: 0.35, filter: 'bandpass', f: 1400, q: 1, g: 0.15, a: 0.05 });
  k.osc({ f: 90, f2: 40, dur: 0.3, g: 0.7, t: 0.52 });
  k.noise({ dur: 0.25, filter: 'lowpass', f: 700, f2: 200, g: 0.5, t: 0.5 });
  k.noise({ dur: 0.5, filter: 'highpass', f: 3500, g: 0.08, t: 0.55, a: 0.1 });
};
R.death_orc = (k) => {
  const f0 = k.rr(105, 135);
  const d = k.dist(3);
  k.formant({ f0, f1: f0 * 0.4, dur: 0.85, g: 0.8, vow: 'o', vow2: 'u', rough: 0.7, breath: 0.35, a: 0.04, dest: d });
  k.noise({ dur: 0.3, filter: 'bandpass', f: 600, q: 1, g: 0.3, a: 0.04 });
  k.osc({ f: 70, f2: 30, dur: 0.4, g: 0.9, t: 0.75 });
  k.noise({ dur: 0.35, filter: 'lowpass', f: 600, f2: 120, g: 0.6, t: 0.72 });
};
R.death_undead = (k) => {
  k.rattle({ n: 22, spread: 0.55, g: 0.7, f: k.rr(2200, 3200) });
  k.noise({ dur: 0.7, filter: 'bandpass', f: 3200, f2: 1500, q: 5, a: 0.04, g: 0.2 });
  k.formant({ f0: 120, f1: 70, dur: 0.8, a: 0.1, g: 0.3, vow: 'u', vow2: 'o', rough: 0.5, breath: 0.9 });
  k.rattle({ n: 14, spread: 0.3, g: 0.5, f: k.rr(2000, 3000), t: 0.8 });
  k.osc({ f: 80, f2: 40, dur: 0.3, g: 0.45, t: 0.78 });
};
R.death_beast = (k) => {
  const f0 = k.rr(75, 95);
  const d = k.dist(2.5);
  k.formant({ f0, f1: f0 * 0.5, dur: 0.9, g: 0.85, vow: 'a', vow2: 'o', rough: 1.0, breath: 0.5, a: 0.05, dest: d });
  k.osc({ type: 'sawtooth', f: 340, f2: 120, dur: 0.6, a: 0.04, g: 0.18, lp: 1400, lp2: 400, vib: { rate: 8, depth: 40 } });
  k.noise({ dur: 0.6, filter: 'bandpass', f: 800, q: 1.2, g: 0.3, a: 0.05 });
  k.osc({ f: 70, f2: 32, dur: 0.3, g: 0.6, t: 0.85 });
};

// ------------------------------------------------------------------ economy / buildings
R.chop = (k) => {
  k.osc({ f: 190, f2: 75, dur: 0.16, g: 0.9 });
  k.noise({ dur: 0.07, f: 1300, q: 1.5, g: 0.7 });
  k.noise({ dur: 0.02, filter: 'highpass', f: 3500, g: 0.4 });
  k.osc({ type: 'triangle', f: k.rr(480, 640), dur: 0.2, g: 0.18, t: 0.005 });
  k.noise({ dur: 0.18, filter: 'highpass', f: 2800, g: 0.12, t: 0.06, a: 0.04 });
};
R.tree_fall = (k) => {
  k.noise({ dur: 1.0, filter: 'bandpass', f: 220, f2: 520, q: 7, a: 0.2, g: 0.5, color: 'pink' });
  k.osc({ type: 'sawtooth', f: 90, f2: 150, dur: 0.9, a: 0.3, g: 0.12, lp: 500 });
  k.crackle({ dur: 1.4, rate: 38, g: 0.7, f: 1800, decayMs: 5 });
  k.noise({ dur: 0.9, filter: 'highpass', f: 2500, a: 0.5, t: 0.9, g: 0.22, color: 'pink' });
  k.osc({ f: 75, f2: 28, dur: 0.8, g: 1.0, t: 1.15 });
  k.noise({ dur: 0.8, filter: 'lowpass', f: 900, f2: 150, g: 0.8, t: 1.15, color: 'brown' });
  k.crackle({ dur: 1.0, rate: 50, g: 0.4, f: 1500, decayMs: 4, t: 1.15 });
};
R.mine = (k) => {
  k.noise({ dur: 0.03, filter: 'highpass', f: 3500, g: 0.8 });
  k.ring({ f: k.rr(2600, 3500), ratios: [1, 1.5, 2.4, 3.9], dec: 0.3, g: 0.35 });
  k.osc({ f: 150, f2: 65, dur: 0.12, g: 0.7 });
  k.crackle({ dur: 0.3, rate: 80, g: 0.3, f: 3000, decayMs: 3, t: 0.03 });
};
R.hammer = (k) => {
  k.noise({ dur: 0.03, filter: 'highpass', f: 3000, g: 0.6 });
  k.ring({ f: k.rr(780, 960), ratios: [1, 2.4, 4.1, 6.3], dec: 0.55, g: 0.4 });
  k.osc({ f: 130, f2: 60, dur: 0.15, g: 0.7 });
  k.noise({ dur: 0.08, f: 1500, q: 1, g: 0.3 });
};
R.building_done = (k) => {
  const ch = [[50, 57, 62], [53, 60, 65], [57, 64, 69]];
  [0, 0.22, 0.44].forEach((t, i) => ch[i].forEach((m, j) => {
    k.osc({ type: 'sawtooth', f: mtofx(m), dur: i === 2 ? 1.5 : 0.35, a: 0.03, g: i === 2 ? 0.2 : 0.16, t, lp: 1500, lp2: 600, det: j * 5 - 5 });
  }));
  [74, 81, 86].forEach((m, i) => k.fm({ fc: mtofx(m), ratio: 3.5, idx: 1.0, idx2: 0.02, dur: 1.2, t: 0.5 + i * 0.07, g: 0.2 }));
  k.pluck({ midi: 62, g: 0.5, t: 0.0, dur: 1.2 }); k.pluck({ midi: 69, g: 0.5, t: 0.22, dur: 1.2 }); k.pluck({ midi: 74, g: 0.5, t: 0.44, dur: 1.4 });
  k.osc({ f: 80, f2: 50, dur: 0.3, g: 0.6, t: 0.44 });
};
R.collapse = (k) => {
  const d = k.dist(3);
  k.noise({ dur: 2.6, filter: 'lowpass', f: 1200, f2: 90, a: 0.15, g: 1.0, color: 'brown', dest: d });
  k.osc({ f: 60, f2: 24, dur: 1.8, a: 0.05, g: 0.9 });
  k.crackle({ dur: 2.8, rate: 60, g: 0.7, f: 1200, decayMs: 9 });
  k.crackle({ dur: 2.8, rate: 40, g: 0.5, f: 3500, decayMs: 3, t: 0.2 });
  [0.05, 0.5, 0.95, 1.5].forEach((t, i) => {
    k.osc({ f: 100 - i * 12, f2: 30, dur: 0.4, g: 0.7, t });
    k.noise({ dur: 0.3, filter: 'lowpass', f: 1000, f2: 150, g: 0.6, t });
  });
  k.noise({ dur: 1.5, filter: 'highpass', f: 3500, a: 0.2, t: 0.5, g: 0.15, color: 'pink' });
};
// seamless fire loop: roar (smoothed brown noise) + crackles, crossfaded at the seam
export function fireLoopSamples(sr, dur, seed) {
  const r = mulberry32(seed), n = Math.floor(sr * dur), X = Math.floor(sr * 0.25), L = n + X, s = new Float32Array(L);
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < L; i++) {
    const w = r() * 2 - 1;
    a += 0.02 * (w - a); b += 0.05 * (w - b); c += 0.4 * (w - c); // layered one-pole lowpass noise
    const flick = 0.75 + 0.25 * Math.sin(i / sr * 7.3) * Math.sin(i / sr * 3.1 + 1);
    s[i] = (a * 7 + (b - a) * 1.8 + (c - b) * 0.35) * flick * 0.6;
  }
  let i = 0;
  while (i < L) {
    i += Math.floor(-Math.log(1 - r() * 0.999) * sr / 38);
    const amp = Math.pow(r(), 1.8) * (r() < 0.5 ? -1 : 1) * 0.9, len = Math.floor(sr * (0.0008 + r() * 0.004));
    for (let j = 0; j < len * 4 && i + j < L; j++) s[i + j] += amp * Math.exp(-j / len) * (j & 1 ? -0.5 : 1);
  }
  const out = new Float32Array(n);
  for (let j = 0; j < n; j++) out[j] = s[j];
  for (let j = 0; j < X; j++) { // fold the tail over the head
    const w = j / X;
    out[j] = s[j] * Math.sin(w * Math.PI / 2) + s[n + j] * Math.cos(w * Math.PI / 2);
  }
  return out;
}
R.fire_loop = (k) => {
  k.buf(fireLoopSamples(k.c.sampleRate, 2.4, 77), { g: 1, t: -k.T0 });
};

// ------------------------------------------------------------------ heroes / loot
R.levelup = (k) => {
  const sc = [62, 66, 69, 74, 78, 81, 86];
  sc.forEach((m, i) => {
    k.fm({ fc: mtofx(m), ratio: 3.5, idx: 1.1, idx2: 0.02, dur: 1.1, t: i * 0.085, g: 0.27 });
    k.pluck({ midi: m - 12, g: 0.3, t: i * 0.085, bright: 0.8, dur: 1.0 });
  });
  k.osc({ type: 'sawtooth', f: mtofx(50), dur: 1.8, a: 0.4, g: 0.1, lp: 800, lp2: 1800 });
  k.osc({ type: 'sawtooth', f: mtofx(57), dur: 1.8, a: 0.4, g: 0.1, lp: 800, lp2: 1800, det: 6 });
  k.noise({ dur: 1.5, filter: 'highpass', f: 7000, a: 0.2, t: 0.3, g: 0.1 });
};
R.item_drop = (k) => {
  k.ring({ f: k.rr(1800, 2400), ratios: [1, 2.1, 3.3], dec: 0.25, g: 0.35 });
  k.osc({ f: 200, f2: 80, dur: 0.12, g: 0.7 });
  k.noise({ dur: 0.03, filter: 'highpass', f: 3000, g: 0.4 });
  k.ring({ f: k.rr(2000, 2600), ratios: [1, 2.1, 3.3], dec: 0.2, g: 0.18, t: 0.17 });
  k.osc({ f: 160, f2: 80, dur: 0.08, g: 0.3, t: 0.17 });
};
R.item_pickup = (k) => {
  k.osc({ f: 620, f2: 1300, dur: 0.12, g: 0.4, a: 0.01 });
  k.fm({ fc: 2400, ratio: 3.5, idx: 1.0, idx2: 0.02, dur: 0.3, g: 0.22, t: 0.07 });
  k.noise({ dur: 0.04, filter: 'highpass', f: 5000, g: 0.15 });
};
R.item_rare = (k) => {
  [81, 85, 88, 93].forEach((m, i) => k.fm({ fc: mtofx(m), ratio: 3.5, idx: 1.4, idx2: 0.02, dur: 1.3, t: i * 0.12, g: 0.28 }));
  k.osc({ f: 440, f2: 1760, dur: 1.0, a: 0.5, g: 0.1, vib: { rate: 8, depth: 15 } });
  k.noise({ dur: 1.2, filter: 'highpass', f: 6500, a: 0.4, g: 0.1 });
  k.osc({ f: 110, dur: 1.0, a: 0.2, g: 0.18 });
};
R.potion = (k) => {
  for (let i = 0; i < 6; i++) {
    const t = i * 0.095 + k.rr(0, 0.02), f = k.rr(350, 520) * (1 + i * 0.12);
    k.osc({ f, f2: f * 1.9, dur: 0.07, a: 0.008, g: 0.35, t });
  }
  k.noise({ dur: 0.7, filter: 'bandpass', f: 900, f2: 1600, q: 3, a: 0.15, g: 0.15 });
  k.osc({ f: 160, f2: 100, dur: 0.12, g: 0.3, t: 0.62 });
};
R.respawn = (k) => {
  [57, 64, 69, 76].forEach((m, i) => {
    k.formant({ f0: mtofx(m), f1: mtofx(m) * 1.003, dur: 1.6, a: 0.7, g: 0.12, vow: 'o', vow2: 'a', rough: 0, breath: 0.1 });
  });
  k.fm({ fc: 880, fc2: 1760, ratio: 2, idx: 1, idx2: 0.05, dur: 1.2, a: 0.6, g: 0.18 });
  k.noise({ dur: 1.2, filter: 'highpass', f: 6000, a: 0.8, g: 0.12 });
  k.fm({ fc: mtofx(93), ratio: 3.5, idx: 1.0, idx2: 0.02, dur: 1.0, t: 1.0, g: 0.25 });
};
R.gold_pop = (k) => {
  const n = 3 + Math.floor(k.rr(0, 3));
  for (let i = 0; i < n; i++) {
    const t = i * k.rr(0.04, 0.07), f = k.rr(1900, 3000);
    k.ring({ f, ratios: [1, 2.5, 4.1], dec: 0.25, g: 0.3, t });
    k.noise({ dur: 0.02, filter: 'highpass', f: 6000, g: 0.15, t });
  }
};

// ------------------------------------------------------------------ hero abilities
R.ability_rally = (k) => {
  [[0, 0.35, 0], [0.3, 0.9, 7]].forEach(([t, d, ex]) => {
    [146.8, 220 * 1.0 * (ex ? 1.335 : 1)].forEach((f, j) => {
      k.osc({ type: 'sawtooth', f, dur: d, a: 0.06, g: 0.3, lp: 700, lp2: 2200, t, det: j * 4 });
      k.osc({ type: 'sawtooth', f: f * 1.005, dur: d, a: 0.06, g: 0.25, lp: 700, lp2: 2200, t });
    });
  });
  k.osc({ f: 90, f2: 45, dur: 0.3, g: 0.8 }); k.noise({ dur: 0.1, f: 250, q: 0.7, g: 0.5 });
  k.osc({ f: 90, f2: 45, dur: 0.3, g: 0.8, t: 0.3 });
};
R.ability_slam = (k) => {
  const d = k.dist(3);
  k.osc({ f: 75, f2: 24, dur: 0.9, g: 1.1, dest: d });
  k.noise({ dur: 0.04, filter: 'highpass', f: 2000, g: 0.9 });
  k.noise({ dur: 0.9, filter: 'lowpass', f: 2500, f2: 120, g: 0.9, color: 'pink' });
  k.crackle({ dur: 1.2, rate: 70, g: 0.55, f: 1200, decayMs: 7, t: 0.05 });
  k.ring({ f: 300, ratios: [1, 2.3, 4.7], dec: 0.5, g: 0.18, t: 0.01 });
};
R.ability_drain = (k) => {
  k.fm({ fc: 440, fc2: 90, ratio: 1.41, idx: 2, idx2: 0.3, dur: 1.3, a: 0.05, g: 0.4 });
  k.noise({ dur: 1.3, filter: 'bandpass', f: 3000, f2: 300, q: 4, a: 0.6, g: 0.25 });
  k.osc({ type: 'sawtooth', f: 70, f2: 50, dur: 1.2, a: 0.1, g: 0.2, lp: 300, vib: { rate: 6, depth: 30 } });
  k.formant({ f0: 200, f1: 100, dur: 1.2, a: 0.3, g: 0.14, vow: 'u', vow2: 'a', rough: 0.3, breath: 0.8 });
};
R.ability_aegis = (k) => {
  [67, 74, 79, 83].forEach((m, i) => k.fm({ fc: mtofx(m), ratio: 3.5, idx: 1, idx2: 0.02, dur: 1.2, t: i * 0.04, g: 0.25 }));
  k.ring({ f: 1200, ratios: [1, 2.76, 5.4, 8.9], dec: 0.9, g: 0.3 });
  k.noise({ dur: 0.5, filter: 'bandpass', f: 600, f2: 3500, q: 2, a: 0.2, g: 0.25 });
  k.osc({ f: 120, f2: 80, dur: 0.3, g: 0.5 });
};
R.ability_roar = (k) => {
  const d = k.dist(4);
  k.formant({ f0: 125, f1: 70, dur: 1.4, g: 0.9, vow: 'a', vow2: 'o', rough: 0.9, breath: 0.5, a: 0.12, dest: d });
  k.formant({ f0: 62, f1: 40, dur: 1.4, g: 0.5, vow: 'o', rough: 0.9, breath: 0.2, a: 0.12, dest: d });
  k.noise({ dur: 1.3, filter: 'bandpass', f: 700, f2: 450, q: 1, a: 0.1, g: 0.35 });
  k.noise({ dur: 1.3, filter: 'highpass', f: 3500, a: 0.15, g: 0.06 });
};
R.ability_chill = (k) => {
  for (let i = 0; i < 9; i++) k.ring({ f: k.rr(2800, 5200), ratios: [1, 2.2, 3.4], dec: 0.35, g: 0.16, t: i * 0.07 + k.rr(0, 0.04) });
  k.fm({ fc: 1760, fc2: 880, ratio: 2.7, idx: 2, idx2: 0.1, dur: 1.2, a: 0.05, g: 0.28 });
  k.noise({ dur: 1.2, filter: 'highpass', f: 6000, f2: 9000, a: 0.2, g: 0.15 });
  k.noise({ dur: 0.8, filter: 'bandpass', f: 2000, f2: 500, q: 2, a: 0.1, g: 0.25 });
};
R.ult_sunlance = (k) => {
  k.osc({ type: 'sawtooth', f: 100, f2: 900, dur: 1.2, a: 0.9, g: 0.25, lp: 600, lp2: 4000 });
  k.fm({ fc: 440, fc2: 1760, ratio: 2, idx: 1, idx2: 0.1, dur: 1.2, a: 0.9, g: 0.25 });
  k.noise({ dur: 1.2, filter: 'bandpass', f: 500, f2: 6000, q: 1.5, a: 1.0, g: 0.35 });
  const t = 1.25, d = k.dist(4);
  k.osc({ f: 70, f2: 28, dur: 1.2, g: 1.0, t, dest: d });
  k.noise({ dur: 0.05, filter: 'highpass', f: 3000, g: 0.9, t });
  k.noise({ dur: 1.5, filter: 'lowpass', f: 4000, f2: 300, g: 0.8, color: 'pink', t });
  [0, 0.5, 0.74, 1.12].forEach((o, i) => k.fm({ fc: mtofx(69 + [0, 7, 12, 16][i]), ratio: 1.01, idx: 1.4, idx2: 0.2, dur: 1.4, t: t + 0.05, g: 0.1 }));
  k.noise({ dur: 1.4, filter: 'highpass', f: 5000, a: 0.1, g: 0.18, t });
};
R.ult_rampage = (k) => {
  const d = k.dist(4);
  k.formant({ f0: 118, f1: 60, dur: 1.3, g: 0.9, vow: 'a', vow2: 'o', rough: 1, breath: 0.5, a: 0.08, dest: d });
  k.noise({ dur: 1.2, f: 600, q: 1, g: 0.3, a: 0.1 });
  for (let i = 0; i < 8; i++) {
    const t = 1.0 + i * 0.18, g = 0.5 + i * 0.07;
    k.osc({ f: 90, f2: 45, dur: 0.22, g, t });
    k.noise({ dur: 0.1, f: 300, q: 0.8, g: g * 0.6, t });
  }
  k.osc({ type: 'sawtooth', f: 70, f2: 110, dur: 2.4, a: 1.0, g: 0.25, lp: 300, lp2: 900 });
  k.formant({ f0: 100, f1: 45, dur: 0.9, g: 0.9, vow: 'o', rough: 1, breath: 0.4, a: 0.03, t: 1.65, dest: d });
};
R.ult_requiem = (k) => {
  [38, 45, 50, 53].forEach((m, i) => k.formant({ f0: mtofx(m), f1: mtofx(m) * 0.995, dur: 2.8, a: 1.0, g: 0.14, vow: i % 2 ? 'o' : 'u', vow2: 'a', rough: 0, breath: 0.05 }));
  k.rattle({ n: 30, spread: 1.4, g: 0.5, f: 2400, t: 0.4 });
  k.rattle({ n: 20, spread: 0.8, g: 0.4, f: 2800, t: 1.6 });
  for (let i = 0; i < 3; i++) k.ring({ f: 196, ratios: [1, 2.0, 2.76, 5.4], dec: 1.8, g: 0.3, t: 0.2 + i * 1.0 });
  k.osc({ f: 55, f2: 40, dur: 3, a: 0.5, g: 0.5 });
  k.fm({ fc: 98, ratio: 1.41, idx: 3, idx2: 0.2, dur: 3, a: 0.9, g: 0.25 });
  k.noise({ dur: 3, filter: 'bandpass', f: 1500, f2: 800, q: 4, a: 1.2, g: 0.12 });
};

// ------------------------------------------------------------------ arena / match
R.horn_wave = (k) => {
  const f = 98;
  [[f, 0.0], [f * 1.5, 0.0], [f * 2, 0.0]].forEach(([fr], j) => {
    k.osc({ type: 'sawtooth', f: fr * 0.98, f2: fr, dur: 2.5, a: 0.45, g: 0.28 / (j + 1), lp: 500, lp2: 1400, det: -5 });
    k.osc({ type: 'sawtooth', f: fr * 0.99, f2: fr * 1.003, dur: 2.5, a: 0.45, g: 0.28 / (j + 1), lp: 500, lp2: 1400, det: 6 });
  });
  k.noise({ dur: 2.2, f: 400, q: 1, a: 0.5, g: 0.06 });
  k.osc({ f: 49, dur: 2.4, a: 0.4, g: 0.3 });
};
R.tower_shot = (k) => {
  k.osc({ f: 130, f2: 50, dur: 0.2, g: 0.8 });
  k.osc({ type: 'triangle', f: 110, f2: 105, dur: 0.4, g: 0.35, vib: { rate: 30, depth: 20 } });
  k.noise({ dur: 0.05, filter: 'highpass', f: 2500, g: 0.5 });
  k.noise({ dur: 0.4, f: 3200, f2: 600, q: 1.5, g: 0.3, t: 0.04 });
};
R.core_hit = (k) => {
  const d = k.dist(3);
  k.osc({ f: 62, f2: 26, dur: 1.0, g: 1.0, dest: d });
  k.noise({ dur: 0.04, filter: 'highpass', f: 2500, g: 0.8 });
  k.ring({ f: k.rr(520, 640), ratios: [1, 2.32, 4.1, 6.9], dec: 1.2, g: 0.35 });
  k.fm({ fc: 1100, ratio: 3.1, idx: 2, idx2: 0.05, dur: 0.9, g: 0.15 });
  k.noise({ dur: 0.6, filter: 'lowpass', f: 1500, f2: 150, g: 0.6, color: 'pink' });
};
R.victory = (k) => {
  const notes = [[62, 0], [69, 0.18], [74, 0.36], [78, 0.54], [81, 0.8]];
  notes.forEach(([m, t], i) => {
    k.osc({ type: 'sawtooth', f: mtofx(m), dur: i === 4 ? 2.6 : 0.5, a: 0.03, g: 0.18, t, lp: 1800, lp2: 800 });
    k.osc({ type: 'sawtooth', f: mtofx(m) * 1.004, dur: i === 4 ? 2.6 : 0.5, a: 0.03, g: 0.15, t, lp: 1800, lp2: 800 });
    k.pluck({ midi: m + 12, g: 0.4, t, bright: 0.8, dur: 1.6 });
  });
  [50, 57, 62, 66].forEach((m) => k.osc({ type: 'sawtooth', f: mtofx(m), dur: 3.0, a: 0.5, t: 0.8, g: 0.1, lp: 900 }));
  [86, 90, 93, 98].forEach((m, i) => k.fm({ fc: mtofx(m), ratio: 3.5, idx: 1, idx2: 0.02, dur: 1.5, t: 0.85 + i * 0.1, g: 0.2 }));
  for (let i = 0; i < 4; i++) { k.osc({ f: 90, f2: 45, dur: 0.25, g: 0.7, t: i * 0.18 }); k.noise({ dur: 0.1, f: 300, q: 0.8, g: 0.35, t: i * 0.18 }); }
  k.osc({ f: 70, f2: 40, dur: 0.6, g: 0.8, t: 0.8 });
};
R.defeat = (k) => {
  const notes = [[62, 0], [60, 0.6], [57, 1.2], [50, 1.9]];
  notes.forEach(([m, t], i) => {
    k.osc({ type: 'sawtooth', f: mtofx(m), dur: i === 3 ? 2.6 : 0.8, a: 0.1, g: 0.2, t, lp: 900, lp2: 300 });
    k.osc({ type: 'sawtooth', f: mtofx(m) * 0.995, dur: i === 3 ? 2.6 : 0.8, a: 0.1, g: 0.15, t, lp: 900, lp2: 300 });
    k.pluck({ midi: m, g: 0.4, t, bright: 0.35, dur: 1.8 });
  });
  [38, 45, 53].forEach((m) => k.osc({ type: 'sawtooth', f: mtofx(m), dur: 3.5, a: 0.8, t: 0.5, g: 0.1, lp: 300 }));
  k.osc({ f: 60, f2: 35, dur: 0.7, g: 0.9 });
  k.osc({ f: 55, f2: 30, dur: 1.2, g: 0.9, t: 1.9 });
  k.noise({ dur: 0.1, f: 250, q: 0.7, g: 0.4 });
  k.noise({ dur: 3, filter: 'lowpass', f: 400, f2: 100, a: 1.0, g: 0.12, color: 'brown', t: 0.5 });
};

export const SFX_IDS = Object.keys(R);

// Render one take of an event into an AudioBuffer (needs OfflineAudioContext).
export async function renderSfx(id, take = 0, sampleRate = 32000, { normalize = true } = {}) {
  const meta = SFX_META[id], recipe = R[id];
  if (!meta || !recipe || !offlineAvailable()) return null;
  const len = meta.loop ? Math.round(meta.dur * sampleRate) : Math.ceil((meta.dur + 0.05) * sampleRate);
  const c = makeOffline(2, len, sampleRate);
  const out = c.createGain(); out.gain.value = 1; out.connect(c.destination);
  const k = makeKit(c, out, hashStr(id) + take * 1013 + 1, { reverb: meta.reverb });
  recipe(k);
  const buf = await c.startRendering();
  // fade the last 30 ms to avoid clicks at the end of a take
  const fade = Math.floor(sampleRate * (meta.loop ? 0 : 0.03));
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
  }
  sanitize(buf, normalize ? meta.level : 0);
  return buf;
}
