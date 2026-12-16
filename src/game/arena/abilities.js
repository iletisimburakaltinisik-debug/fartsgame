// Arena hero abilities Q W E R. Q = the hero's RTS ability, E = aura, W / R are new.
import * as THREE from 'three';
import { ABILITIES, KEYS, AURA_R } from './data.js';
import { distToRect } from '../grid.js';
import { trySp, groundFx, followFx } from './fx.js';

const tmp = [];

export const rankOf = (slot, key) => slot.skill[key] || 0;
export const abilityDef = (slot, key) => ABILITIES[slot.type][key];
export const valueAt = (arr, rank) => (Array.isArray(arr) ? arr[Math.max(0, Math.min(arr.length - 1, rank - 1))] : arr);
export const costOf = (slot, key) => { const d = abilityDef(slot, key); return d.target === 'passive' ? 0 : valueAt(d.cost, rankOf(slot, key)); };
export const cooldownOf = (slot, key) => valueAt(abilityDef(slot, key).cd, rankOf(slot, key));
export const rangeOf = (slot, key) => abilityDef(slot, key).range || 0;

function enemiesIn(w, owner, x, z, r) {
  const out = [];
  for (const n of w.unitsNear(x, z, r + 1.5, tmp)) {
    if (n.owner === owner || n.dead) continue;
    if (Math.hypot(n.x - x, n.z - z) <= r + n.radius) out.push(n);
  }
  return out;
}
function alliesIn(w, owner, x, z, r) {
  const out = [];
  for (const n of w.unitsNear(x, z, r + 1.5, tmp)) if (n.owner === owner && !n.dead && Math.hypot(n.x - x, n.z - z) <= r) out.push(n);
  return out;
}
function hitBuildings(w, u, x, z, r, amount) {
  for (const b of w.buildings) if (b.owner !== u.owner && !b.dead && !b.invuln && distToRect(x, z, b.rect) <= r) w.damage(b, amount, u);
}
export function stopFx(w, u, key) { if (u[key]) { w.fx.vfx?.stop(u[key]); u[key] = null; } }
const swing = (u, dur = 0.5) => { u.atk = { t: 0, dur, hitAt: 99, fired: true, target: null, spell: null }; u.atkSerial++; u.path = null; };

// why (if at all) the key cannot be cast right now
export function canCast(arena, slot, key) {
  const u = slot.unit;
  if (!u || u.dead) return { ok: false, msg: 'Your hero is dead' };
  const d = abilityDef(slot, key), rank = rankOf(slot, key);
  if (d.target === 'passive') return { ok: false, msg: 'Passive ability' };
  if (!rank) return { ok: false, msg: 'Ability not learned' };
  if (u.stunT > 0) return { ok: false, msg: 'Stunned' };
  if (slot.cd[key] > 0) return { ok: false, msg: `Not ready (${Math.ceil(slot.cd[key])}s)` };
  if (u.mana < costOf(slot, key)) return { ok: false, msg: 'Not enough mana' };
  return { ok: true };
}

// tgt: { x, z, unit? }. Returns { ok, msg, far? }
export function castAbility(arena, slot, key, tgt = {}) {
  const w = arena.w, u = slot.unit, fx = w.fx;
  const c = canCast(arena, slot, key); if (!c.ok) return c;
  const d = abilityDef(slot, key), r = rankOf(slot, key);
  const amp = 1 + (u.spellAmp || 0);
  const cost = costOf(slot, key), v = (a) => valueAt(a, r);
  const faceTo = (x, z) => { if (x !== undefined) u.facing = Math.atan2(x - u.x, z - u.z); };
  const aimUnit = tgt.unit && !tgt.unit.dead ? tgt.unit : null;
  const go = () => { u.mana -= cost; slot.cd[key] = v(d.cd); };

  switch (d.id) {
    case 'rallying_strike': case 'earthshaker_slam': {
      go(); swing(u);
      const x = u.x, z = u.z, R = v(d.radius), gold = d.id === 'rallying_strike';
      groundFx(w, d.id, x, z, { radius: R }, () => { fx.ring(x, z, R * 2, gold ? 0xffd860 : 0xc88a50, 0.7); fx.ring(x, z, R * 1.2, gold ? 0xffffff : 0xffb060, 0.5); fx.pillar(x, z, R * 0.5, 3, gold ? 0xffd040 : 0xaa7a40, 0.5); fx.burst(x, u.gy + 0.4, z, { color: gold ? 0xffe890 : 0xb08a58, count: 50, speed: 5, life: 0.9, up: 4, gravity: 6 }); });
      if (fx.on) fx.at('aura_pulse', x, z, { radius: R, color: gold ? 0xffd860 : 0xc88a50 });
      w.emit('sound', { name: gold ? 'ability_rally' : 'ability_slam', x, z });
      for (const n of enemiesIn(w, u.owner, x, z, R)) {
        w.damage(n, v(d.damage) * amp, u);
        if (n.dead) continue;
        n.stunT = Math.max(n.stunT || 0, v(d.stun)); n.atk = null;
        if (d.knock) { const dd = Math.hypot(n.x - x, n.z - z) || 1, kk = v(d.knock); n.kb = { vx: ((n.x - x) / dd) * kk / 0.3, vz: ((n.z - z) / dd) * kk / 0.3, t: 0.3 }; }
      }
      hitBuildings(w, u, x, z, R, v(d.damage) * 0.3);
      return { ok: true };
    }
    case 'soul_drain': {
      if (!aimUnit || aimUnit.owner === u.owner) return { ok: false, msg: 'Target an enemy unit' };
      if (Math.hypot(aimUnit.x - u.x, aimUnit.z - u.z) > d.range + aimUnit.radius) return { ok: false, msg: 'Out of range', far: true };
      go(); swing(u); faceTo(aimUnit.x, aimUnit.z);
      const before = aimUnit.hp; w.damage(aimUnit, v(d.damage) * amp, u);
      const got = Math.max(0, before - Math.max(0, aimUnit.hp));
      u.hp = Math.min(u.maxHp, u.hp + got * 0.9);
      if (fx.on) { fx.sp('soul_drain', { position: { x: u.x, y: u.gy + u.height * 0.7, z: u.z }, target: { x: aimUnit.x, y: aimUnit.gy + aimUnit.height * 0.6, z: aimUnit.z }, duration: 0.9, groundY: u.gy }); fx.sp('heal', { position: { x: u.x, y: u.gy, z: u.z }, scale: 0.8 }); }
      else fx.lightning([new THREE.Vector3(u.x, u.gy + u.height * 0.7, u.z), new THREE.Vector3(aimUnit.x, aimUnit.gy + aimUnit.height * 0.6, aimUnit.z)], 0x66ff99, 0.6);
      w.floatText(u.x, u.gy + u.height + 0.4, u.z, `+${Math.round(got * 0.9)}`, '#7affb0');
      w.emit('sound', { name: 'ability_drain', x: u.x, z: u.z });
      return { ok: true };
    }
    case 'aegis_ward': {
      const a = aimUnit && aimUnit.owner === u.owner ? aimUnit : u;
      if (Math.hypot(a.x - u.x, a.z - u.z) > d.range) return { ok: false, msg: 'Out of range', far: true };
      go(); swing(u, 0.4);
      a.shield = Math.max(a.shield || 0, v(d.shield) * amp); a.shieldT = v(d.dur);
      followFx(w, 'aegis_ward', a, { duration: v(d.dur) }, () => { fx.ring(a.x, a.z, 2.4, 0xffe070, 0.9); fx.pillar(a.x, a.z, 0.9, 3.2, 0xffd860, 0.8); fx.burst(a.x, a.gy + 1, a.z, { color: 0xffe890, count: 28, speed: 1.6, life: 0.9, up: 3, gravity: -1 }); });
      w.floatText(a.x, a.gy + a.height + 0.5, a.z, `Ward ${Math.round(a.shield)}`, '#ffe070');
      w.emit('sound', { name: 'ability_aegis', x: a.x, z: a.z });
      return { ok: true };
    }
    case 'blood_roar': {
      go(); swing(u);
      const R = v(d.radius), x = u.x, z = u.z;
      groundFx(w, 'blood_roar', x, z, { radius: R }, () => { fx.ring(x, z, R * 2, 0xff3020, 0.8); fx.ring(x, z, R * 1.2, 0xff8060, 0.6); fx.burst(x, u.gy + 1, z, { color: 0xff4020, count: 60, speed: 5, life: 1.0, up: 3, gravity: 1 }); });
      for (const a of alliesIn(w, u.owner, x, z, R)) { a.buffAS = Math.max(a.buffAS || 0, v(d.atkSpeed)); a.buffT = v(d.dur); }
      for (const n of enemiesIn(w, u.owner, x, z, R)) { n.slowF = Math.min(n.slowT > 0 ? n.slowF : 1, 1 - v(d.slow)); n.slowT = v(d.dur) * 0.6; }
      w.emit('sound', { name: 'ability_roar', x, z });
      return { ok: true };
    }
    case 'grave_chill': {
      go(); swing(u);
      const R = v(d.radius), x = u.x, z = u.z; let marks = 0;
      groundFx(w, 'grave_chill', x, z, { radius: R }, () => { fx.ring(x, z, R * 2, 0x80e0ff, 0.8); fx.ring(x, z, R * 1.3, 0xc8f4ff, 0.6); fx.pillar(x, z, R * 0.4, 2.5, 0x80d8ff, 0.6); fx.burst(x, u.gy + 0.6, z, { color: 0xa8ecff, count: 60, speed: 5, life: 1.0, up: 2, gravity: 0 }); });
      for (const n of enemiesIn(w, u.owner, x, z, R)) {
        w.damage(n, v(d.damage) * amp, u);
        if (!n.dead) {
          n.slowF = Math.min(n.slowT > 0 ? n.slowF : 1, 1 - v(d.slow)); n.slowT = v(d.dur);
          if (fx.on && marks++ < 8) followFx(w, 'grave_chill', n, { slow: true, duration: v(d.dur) }, null);   // frost motes on slowed units
        }
      }
      hitBuildings(w, u, x, z, R, v(d.damage) * 0.3);
      w.emit('sound', { name: 'ability_chill', x, z });
      return { ok: true };
    }
    case 'rampage': {
      go(); swing(u, 0.6);
      u.rampage = { t: v(d.dur), size: v(d.size), dmg: v(d.damage), ls: v(d.lifesteal) };
      arena.recalc(u);
      stopFx(w, u, 'rampageFx');
      u.rampageFx = followFx(w, 'rampage', u, { duration: v(d.dur), scale: u.sizeScale || 1 }, () => { fx.ring(u.x, u.z, 3, 0xff5020, 0.9); fx.pillar(u.x, u.z, 1.1, 4, 0xff7a30, 0.8); fx.burst(u.x, u.gy + 1, u.z, { color: 0xff6030, count: 40, speed: 2.5, life: 1.1, up: 4, gravity: -1 }); });
      w.emit('sound', { name: 'ult_rampage', x: u.x, z: u.z });
      return { ok: true };
    }
    case 'sunlance': {
      let x = tgt.x, z = tgt.z;
      if (aimUnit) { x = aimUnit.x; z = aimUnit.z; }
      if (x === undefined) return { ok: false, msg: 'Choose a target area' };
      if (Math.hypot(x - u.x, z - u.z) > d.range) return { ok: false, msg: 'Out of range', far: true };
      go(); swing(u, 0.6); faceTo(x, z);
      const R = v(d.radius), dmg = v(d.damage) * amp, delay = d.delay;
      const h = groundFx(w, 'sunlance', x, z, { radius: R, delay }, null);
      if (!h) { fx.ring(x, z, R * 2, 0xffe070, delay); fx.ring(x, z, R * 1.2, 0xffffff, delay * 0.8); }   // fallback: warning ring now, beam at impact
      arena.delayed.push({ t: delay, fn: () => {
        if (!h) { fx.pillar(x, z, R * 0.55, 14, 0xfff0a0, 0.9); fx.ring(x, z, R * 2.4, 0xffd860, 0.7); fx.burst(x, w.heightAt(x, z) + 0.5, z, { color: 0xffe890, count: 90, speed: 5, life: 1.1, up: 7, gravity: 4 }); }
        for (const n of enemiesIn(w, u.owner, x, z, R)) w.damage(n, dmg, u);
        hitBuildings(w, u, x, z, R, dmg * 0.4);
        w.emit('sound', { name: 'ult_sunlance', x, z });
      } });
      w.emit('sound', { name: 'ability_rally', x: u.x, z: u.z });
      return { ok: true };
    }
    case 'requiem_of_bones': {
      go(); swing(u, 0.6);
      const dur = v(d.dur), R = v(d.radius);
      const hh = followFx(w, 'bone_storm', u, { duration: dur }, null);
      arena.effects.push({ kind: 'requiem', fx: hh, u, owner: u.owner, t: dur, acc: 0, tick: d.tick, r: R, dmg: v(d.damage) * amp, ring: 0, hasVfx: !!hh });
      w.emit('sound', { name: 'ult_requiem', x: u.x, z: u.z });
      return { ok: true };
    }
    default: return { ok: false, msg: 'Unknown ability' };
  }
}

// per-tick effects (requiem storms, delayed beams)
export function updateEffects(arena, dt) {
  const w = arena.w;
  for (let i = arena.effects.length - 1; i >= 0; i--) {
    const e = arena.effects[i];
    e.t -= dt; e.acc += dt; e.ring -= dt;
    if (e.u.dead || e.t <= 0) { if (e.fx) w.fx.vfx?.stop(e.fx); arena.effects.splice(i, 1); continue; }
    if (e.ring <= 0) { e.ring = 0.9; if (!w.fx.on || !e.hasVfx) w.fx.ring(e.u.x, e.u.z, e.r * 1.6, 0xd8f0c0, 0.7); }
    while (e.acc >= e.tick) {
      e.acc -= e.tick;
      for (const n of enemiesIn(w, e.owner, e.u.x, e.u.z, e.r)) {
        w.damage(n, e.dmg, e.u);
        if (!n.dead && Math.random() < 0.3) w.fx.burst(n.x, n.gy + 1, n.z, { color: 0xe8f0d0, count: 4, speed: 1.5, life: 0.4, up: 2, gravity: 3 });
      }
      hitBuildings(w, e.u, e.u.x, e.u.z, e.r, e.dmg * 0.25);
    }
  }
  for (let i = arena.delayed.length - 1; i >= 0; i--) {
    const e = arena.delayed[i]; e.t -= dt;
    if (e.t <= 0) { arena.delayed.splice(i, 1); try { e.fn(); } catch (err) { console.warn('[arena] delayed effect failed', err); } }
  }
}

export function auraValues(slot) {
  const d = ABILITIES[slot.type].E, rank = slot.skill.E;
  if (!rank) return null;
  return { armor: d.armor ? valueAt(d.armor, rank) : 0, atkSpeed: d.atkSpeed ? valueAt(d.atkSpeed, rank) : 0, regen: d.regen ? valueAt(d.regen, rank) : 0 };
}
export { KEYS, AURA_R, trySp };
