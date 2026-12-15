// Spell effects (called when a caster's cast animation reaches its release point).
import * as THREE from 'three';
import { SPELLS } from './data.js';
import { distToRect } from './grid.js';
import { abilityScale } from './heroes.js';

export function nearestCorpse(w, x, z, r) {
  let best = null, bd = r;
  for (const c of w.corpses) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = c; } }
  return best;
}
export function nearestEnemyUnit(w, owner, x, z, r, exclude) {
  let best = null, bd = r;
  for (const n of w.unitsNear(x, z, r + 1, [])) {
    if (n.owner === owner || n.dead || (exclude && exclude.includes(n))) continue;
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

// returns true when the spell actually fired (mana spent)
export function castSpell(w, u, o) {
  const s = SPELLS[o.spell];
  if (!s || u.mana < s.cost) return false;
  const fx = w.fx;
  if (s.id === 'flame_burst') {
    u.mana -= s.cost; u.spellCd = s.cooldown;
    const x = o.x, z = o.z, gy = w.heightAt(x, z);
    if (fx.on) fx.at('flame_burst', x, z, { radius: s.radius });
    else {
      fx.pillar(x, z, s.radius * 0.8, 6, 0xff6a10, 0.8);
      fx.ring(x, z, s.radius * 2, 0xffaa33, 0.7);
      fx.burst(x, gy + 0.5, z, { color: 0xff7a22, count: 70, speed: 4, life: 1.1, up: 6, gravity: 5 });
      fx.burst(x, gy + 0.5, z, { color: 0xffdd66, count: 30, speed: 2.5, life: 0.8, up: 8, gravity: 6 });
    }
    w.emit('sound', { name: 'fire', x, z });
    for (const n of w.unitsNear(x, z, s.radius + 1, [])) if (n.owner !== u.owner && !n.dead && Math.hypot(n.x - x, n.z - z) <= s.radius + n.radius) w.damage(n, s.damage, u);
    for (const b of w.buildings) if (b.owner !== u.owner && !b.dead && distToRect(x, z, b.rect) <= s.radius) w.damage(b, s.damage * 0.5, u);
    return true;
  }
  if (s.id === 'chain_spark') {
    let t = o.target && !o.target.dead ? o.target : nearestEnemyUnit(w, u.owner, o.x, o.z, 3);
    if (!t) { w.msg(u.owner, 'No target'); return false; }
    u.mana -= s.cost; u.spellCd = s.cooldown;
    const hit = [t], pts = [new THREE.Vector3(u.x + Math.sin(u.facing) * 0.4, u.gy + u.height * 0.8, u.z + Math.cos(u.facing) * 0.4), new THREE.Vector3(t.x, t.gy + t.height * 0.6, t.z)];
    let dmg = s.damage;
    w.damage(t, dmg, u);
    for (let j = 0; j < s.jumps; j++) {
      const last = hit[hit.length - 1];
      const nx = nearestEnemyUnit(w, u.owner, last.x, last.z, s.jumpRange, hit);
      if (!nx) break;
      hit.push(nx); pts.push(new THREE.Vector3(nx.x, nx.gy + nx.height * 0.6, nx.z));
      dmg *= 0.8; w.damage(nx, dmg, u);
    }
    if (fx.on) fx.sp('chain_spark_arc', { position: pts[0], points: pts, groundY: u.gy }); else fx.lightning(pts, 0xaad8ff, 0.4);
    w.emit('sound', { name: 'zap', x: t.x, z: t.z });
    return true;
  }
  if (s.id === 'raise_bones') {
    const c = nearestCorpse(w, o.x, o.z, 5);
    if (!c) { w.msg(u.owner, 'No corpse there'); return false; }
    u.mana -= s.cost; u.spellCd = s.cooldown;
    w.corpses.splice(w.corpses.indexOf(c), 1);
    if (fx.on) fx.at('raise_bones', c.x, c.z, { radius: 2 });
    else {
      fx.pillar(c.x, c.z, 1.1, 3.5, 0x66ffaa, 0.9);
      fx.ring(c.x, c.z, 4, 0x66ffaa, 0.9);
      fx.burst(c.x, w.heightAt(c.x, c.z) + 0.3, c.z, { color: 0x55ffaa, count: 40, speed: 2.5, life: 1.0, up: 4, gravity: 2 });
    }
    w.emit('sound', { name: 'raise', x: c.x, z: c.z });
    for (let k = 0; k < s.count; k++) {
      const a = Math.random() * Math.PI * 2;
      const sk = w.spawnUnit('undead_skeleton', u.owner, c.x + Math.cos(a) * 0.9, c.z + Math.sin(a) * 0.9, { life: s.life });
      w.nudgeOut(sk);
    }
    return true;
  }
  if (s.id === 'rallying_strike' || s.id === 'earthshaker_slam') {
    u.mana -= s.cost; u.spellCd = s.cooldown;
    const k = abilityScale(u), x = u.x, z = u.z, R = s.radius * (0.85 + 0.15 * k);
    const gold = s.id === 'rallying_strike';
    if (fx.on) { fx.at(gold ? 'rallying_strike' : 'earthshaker_slam', x, z, { radius: R }); fx.at('aura_pulse', x, z, { radius: R, color: gold ? 0xffd860 : 0xc88a50 }); }
    else {
      fx.ring(x, z, R * 2, gold ? 0xffd860 : 0xc88a50, 0.7); fx.ring(x, z, R * 1.2, gold ? 0xffffff : 0xffb060, 0.5);
      fx.pillar(x, z, R * 0.5, 3, gold ? 0xffd040 : 0xaa7a40, 0.5);
      fx.burst(x, u.gy + 0.4, z, { color: gold ? 0xffe890 : 0xb08a58, count: 60, speed: 5, life: 0.9, up: 4, gravity: 6 });
    }
    w.emit('sound', { name: gold ? 'zap' : 'collapse', x, z });
    for (const n of w.unitsNear(x, z, R + 1, [])) {
      if (n.owner === u.owner || n.dead) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d > R + n.radius) continue;
      w.damage(n, s.damage * k, u);
      if (n.dead) continue;
      n.stunT = (s.stun || 0.5) * (gold ? k : 1); n.atk = null;
      if (s.knock) { const L = d || 1, kk = s.knock * (0.8 + 0.2 * k); n.kb = { vx: d < 0.01 ? kk / 0.3 : ((n.x - x) / L) * kk / 0.3, vz: d < 0.01 ? 0 : ((n.z - z) / L) * kk / 0.3, t: 0.3 }; }
    }
    for (const b of w.buildings) if (b.owner !== u.owner && !b.dead && distToRect(x, z, b.rect) <= R) w.damage(b, s.damage * k * 0.4, u);
    return true;
  }
  if (s.id === 'soul_drain') {
    const t = o.target && !o.target.dead ? o.target : nearestEnemyUnit(w, u.owner, o.x, o.z, 3);
    if (!t) { w.msg(u.owner, 'No target'); return false; }
    u.mana -= s.cost; u.spellCd = s.cooldown;
    const dmg = s.damage * abilityScale(u), before = t.hp;
    w.damage(t, dmg, u);
    const got = Math.max(0, before - Math.max(0, t.hp));
    u.hp = Math.min(u.maxHp, u.hp + got);
    if (fx.on) { fx.sp('soul_drain', { position: { x: u.x, y: u.gy + u.height * 0.7, z: u.z }, target: { x: t.x, y: t.gy + t.height * 0.6, z: t.z }, duration: 0.9, groundY: u.gy }); fx.sp('heal', { position: { x: u.x, y: u.gy, z: u.z }, scale: 0.8 }); }
    else {
      fx.lightning([new THREE.Vector3(u.x, u.gy + u.height * 0.7, u.z), new THREE.Vector3(t.x, t.gy + t.height * 0.6, t.z)], 0x66ff99, 0.6);
      fx.burst(u.x, u.gy + 1, u.z, { color: 0x66ff99, count: 24, speed: 1, life: 0.9, up: 3, gravity: -1 });
    }
    w.floatText(u.x, u.gy + u.height + 0.4, u.z, `+${Math.round(got)}`, '#7affb0');
    w.emit('sound', { name: 'raise', x: t.x, z: t.z });
    return true;
  }
  return false;
}
