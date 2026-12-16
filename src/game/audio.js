// Game audio front end: wraps the procedural engine in src/audio (createAudio) and maps the game's
// cue names / world 'sound' events to AUDIO_EVENTS ids. Also owns the music state machine, the ambience
// feed and the persisted volume sliders (localStorage `bannerfall.vol`).
import { createAudio } from '../audio/index.js';

export const VOL_DEFAULTS = { master: 0.8, music: 0.7, sfx: 0.9, ambient: 0.6, ui: 0.8 };
export const VOL_LABELS = { master: 'Master', music: 'Music', sfx: 'Effects', ambient: 'Ambience', ui: 'Interface' };
const KEY = 'bannerfall.vol';

// old cue name -> AUDIO_EVENTS id (positional when the event has x/z)
const CUE = {
  select: 'ui_click', place: 'ui_place', error: 'ui_error', alert: 'ui_alert', coin: 'ui_gold', train: 'ui_click',
  built: 'building_done', fire: 'fireball', raise: 'shadow', zap: 'lightning', collapse: 'collapse', pickup: 'item_pickup',
  victory: 'victory', defeat: 'defeat',
};
const HIT_BY_FACTION = { human: 'sword_hit', orc: 'axe_hit', undead: 'blunt_hit', neutral: 'blunt_hit' };
const DEATH_BY_FACTION = { human: 'death_human', orc: 'death_orc', undead: 'death_undead', neutral: 'death_beast' };
const SHOT = { arrow: 'bow_fire', bone: 'bow_fire', bolt: 'bow_fire', spear: 'throw', fireball: 'fireball', spirit: 'cast', shadow: 'shadow' };

export class Sfx {
  constructor() {
    this.au = null; this.muted = false; this.game = null;
    try { this.au = createAudio(); } catch (e) { console.warn('[audio] disabled', e); }
    this.vol = { ...VOL_DEFAULTS };
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s) { for (const k in VOL_DEFAULTS) if (typeof s[k] === 'number') this.vol[k] = Math.max(0, Math.min(1, s[k])); this.muted = !!s.muted; }
    } catch { /* ignore */ }
    for (const k in this.vol) this.au?.setVolume(k, this.vol[k]);
    this.au?.setMuted(this.muted);
    this.music = null; this.bScore = 0; this.battleT = 0; this.ambT = 0; this.fireT = 0; this.fires = new Map(); this.overMusic = null;
    this.unlockHandler = () => this.ensure();
  }
  // ---- engine access ----
  ensure() { return this.au ? this.au.unlock() : false; }
  /** call from main: first pointer / key input unlocks the AudioContext. */
  installUnlock() {
    for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, this.unlockHandler, { passive: true });
  }
  attach(game) { this.game = game; }
  toggle() { this.muted = !this.muted; this.au?.setMuted(this.muted); this.save(); return this.muted; }
  setVolume(bus, v) { this.vol[bus] = v; this.au?.setVolume(bus, v); this.save(); }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ ...this.vol, muted: this.muted })); } catch { /* ignore */ } }
  setMusic(m) { if (this.music !== m) { this.music = m; this.au?.setMusic(m); } }

  // ---- playing ----
  raw(id, o) { return this.au ? this.au.play(id, o) : null; }
  /** faction of the thing the player commands (for the acknowledgement motif). */
  ackFaction() {
    const g = this.game;
    const e = g?.sel?.find((s) => s.kind === 'unit') || g?.sel?.[0];
    return (e?.def?.faction && e.def.faction !== 'neutral' ? e.def.faction : null) || g?.world?.players?.[g.me]?.faction || 'human';
  }
  /** play an old cue name or an AUDIO_EVENTS id. `o`: { x, z, y?, atk, fac, rarity, kind } for positional / variant info. */
  play(name, o = {}) {
    if (!this.au) return null;
    let id = CUE[name] || name, pos = null;
    if (o.x !== undefined) pos = { x: o.x, y: o.y ?? (this.game?.world?.heightAt(o.x, o.z) ?? 0) + 1, z: o.z };
    if (name === 'order') id = 'ack_' + this.ackFaction();
    else if (name === 'hit') id = o.snd || HIT_BY_FACTION[o.atk] || 'sword_hit';
    else if (name === 'death') id = DEATH_BY_FACTION[o.fac] || 'death_human';
    else if (name === 'pickup') id = o.rarity && o.rarity !== 'common' ? 'item_rare' : 'item_pickup';
    else if (name === 'shot') id = SHOT[o.kind] || 'bow_fire';
    return this.raw(id, pos ? { position: pos, volume: o.volume } : { volume: o.volume });
  }

  // ---- per frame ----
  update(dt, g) {
    const au = this.au; if (!au) return;
    const c = g.cam;
    au.setListener(c.cam, { x: c.tx, y: c.ty ?? 0, z: c.tz });
    au.update(dt);
    // battle score: decays; enter battle music on sustained fighting near the camera, leave after 8 s of calm
    this.bScore *= Math.exp(-dt / 4);
    if (this.bScore > 3) this.battleT = 8;
    else if (this.battleT > 0) this.battleT -= dt;
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 0.5;
      const battle = Math.min(1, this.bScore / 6);
      au.setAmbience({ timeOfDay: g.dayNight?.time ?? 0.5, zone: g.audioZone(), battle });
      this.syncFires(g);
    }
    const w = g.world;
    let m;
    if (w.over) m = w.over.winner === g.me ? 'victory' : 'defeat';
    else if (this.battleT > 0) m = 'battle';
    else if (g.dayNight?.isNight) m = 'night';
    else m = 'peace';
    this.setMusic(m);
  }
  /** positional fire_loop on burning buildings near the camera (max 3). */
  syncFires(g) {
    const au = this.au, w = g.world, want = new Set();
    let n = 0;
    for (const b of w.buildings) {
      if (!b.fire || b.dead || n >= 3) continue;
      if (Math.hypot(b.x - g.cam.tx, b.z - g.cam.tz) > 40) continue;
      want.add(b); n++;
      if (!this.fires.has(b)) this.fires.set(b, au.play('fire_loop', { position: { x: b.x, y: b.gy + 1, z: b.z }, volume: 0.7 }));
    }
    for (const [b, h] of this.fires) if (!want.has(b)) { au.stop(h); this.fires.delete(b); }
  }
  /** world 'sound' events */
  onSound(d, g) {
    if (g.world.quiet) return;
    if (d.name === 'hit' || d.name === 'death') {
      if (Math.hypot(d.x - g.cam.tx, d.z - g.cam.tz) < 40) this.bScore += d.name === 'death' ? 1.5 : 0.6;
    }
    this.play(d.name, d);
  }
}
