// Per-unit behaviour: orders state machine, movement, combat, gathering, building.
import * as THREE from 'three';
import { SPELLS, GATHER, AGGRO_RANGE, MANA_REGEN, CREEP_AGGRO, CREEP_LEASH } from './data.js';
import { distToRect } from './grid.js';
import { castSpell } from './spells.js';

const tmpV = new THREE.Vector3();

export function face(u, x, z, dt) {
  const want = Math.atan2(x - u.x, z - u.z);
  let d = want - u.facing;
  while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  // angular velocity with limited angular acceleration (no snapping)
  const maxT = u.def?.turn ?? 9, tv = u.turnVel || 0;
  const wantRate = Math.max(-maxT, Math.min(maxT, d * 9));
  const dv = 48 * dt;
  u.turnVel = tv + Math.max(-dv, Math.min(dv, wantRate - tv));
  let step = u.turnVel * dt;
  if (Math.abs(step) >= Math.abs(d)) { step = d; u.turnVel = 0; }
  u.facing += step;
}

const ACCEL = 9, DECEL = 12;   // m/s^2 (steering: ramp up to speed, brake into the last waypoint)

function stepMove(w, u, dt) {
  if (u.pathReq) return 'wait';
  if (u.pathFail) { u.pathFail = false; return 'fail'; }
  if (!u.path) return 'arrived';
  let wp = u.path[u.pi];
  let dx = wp[0] - u.x, dz = wp[1] - u.z, d = Math.hypot(dx, dz);
  const last = u.pi === u.path.length - 1;
  if (d < (last ? 0.12 : 0.35)) {
    u.pi++;
    if (u.pi >= u.path.length) { u.path = null; return 'arrived'; }
    wp = u.path[u.pi]; dx = wp[0] - u.x; dz = wp[1] - u.z; d = Math.hypot(dx, dz);
  }
  let speed = u.speedCap ? Math.min(u.speedCap, u.def.speed) : u.def.speed;
  if (u.slowT > 0) speed *= u.slowF || 0.6;       // arena slows (Blood Roar, Grave Chill)
  // acceleration / deceleration; slow down while the body is still turning towards the waypoint
  let vt = speed;
  if (last) vt = Math.min(vt, Math.max(0.9, Math.sqrt(2 * DECEL * d)));
  let ae = Math.abs(Math.atan2(dx, dz) - u.facing); if (ae > Math.PI) ae = Math.PI * 2 - ae;
  vt *= Math.max(0.3, 1 - Math.max(0, ae - 0.35) / 2.2);
  const v0 = u.vel || 0;
  u.vel = v0 < vt ? Math.min(vt, v0 + ACCEL * dt) : Math.max(vt, v0 - DECEL * dt);
  if (u.vel < 0.5 && vt >= 0.5) u.vel = Math.min(vt, 0.5);
  const step = Math.min(u.vel * dt, d);
  const ox = u.x, oz = u.z;
  const nx = u.x + (dx / d) * step, nz = u.z + (dz / d) * step;
  const g = w.grid;
  if (g.walkableAt(nx, nz)) { u.x = nx; u.z = nz; }
  else if (g.walkableAt(nx, u.z)) u.x = nx;
  else if (g.walkableAt(u.x, nz)) u.z = nz;
  face(u, u.x + dx, u.z + dz, dt);
  u.moving = true;
  const moved = Math.hypot(u.x - ox, u.z - oz);
  if (moved < step * 0.3) u.stuck += dt; else u.stuck = Math.max(0, u.stuck - dt);
  if (u.stuck > 0.8) {
    u.stuck = 0;
    const gl = u.goal, rem = gl ? Math.hypot(gl.x - u.x, gl.z - u.z) : 0;
    if (rem < 3.5 && !gl?.rect) { u.path = null; return 'arrived'; }
    if (++u.repaths > 3) { u.path = null; return 'arrived'; }
    if (gl) w.requestPath(u, gl.x, gl.z, gl.rect);
  }
  return 'moving';
}

function startSwing(w, u, target, spellOrder) {
  const dur = spellOrder ? 1.1 : u.def.cooldown / (1 + (u.auraAS || 0) + (u.xAS || 0) + (u.buffAS || 0));
  const hit = u.animator?.hitTime ? u.animator.hitTime('attack') : 0.5;
  u.atk = { t: 0, dur, hitAt: Math.max(0.05, hit * dur), fired: false, target, spell: spellOrder || null };
  u.atkSerial++;
}

function fireAttack(w, u, a) {
  if (a.spell) { castSpell(w, u, a.spell); return; }
  const t = a.target;
  if (!t || t.dead) return;
  if (u.def.projectile) {
    w.spawnProjectile(u, t, u.def.damage, u.def.projectile, w.projectileOrigin(u, tmpV).clone());
  } else if (w.dist(u, t) <= u.def.range + 1.4) {
    if (w.highGroundMiss(u, t)) { w.floatText(t.x, (t.gy || 0) + t.height * 0.8, t.z, 'miss', '#dddddd'); return; }
    w.damage(t, u.def.damage, u);
    if (u.burnHit && !t.dead && t.kind === 'unit') { t.burnT = 4; t.burnSrc = u; }
    w.emit('sound', { name: 'hit', x: t.x, z: t.z, atk: u.def.faction, snd: u.type === 'orc_wolfrider' ? 'bite' : undefined });
    w.fx.hit(t, u);
  }
}

function advanceSwing(w, u, dt) {
  const a = u.atk;
  a.t += dt;
  if (a.target && !a.target.dead) face(u, a.target.x, a.target.z, dt);
  else if (a.spell) face(u, a.spell.x, a.spell.z, dt);
  if (!a.fired && a.t >= a.hitAt) { a.fired = true; fireAttack(w, u, a); }
  if (a.t >= a.dur) {
    u.atk = null;
    if (a.spell && u.order === a.spell) w.setOrder(u, { type: 'idle' });
  }
}

function attackStep(w, u, t, dt) {
  const rng = u.def.range + (t.kind === 'building' ? 0.4 : 0);
  if (u.atk) return;
  const d = w.dist(u, t);
  if (d <= rng) {
    u.path = null; u.pathReq = false;
    face(u, t.x, t.z, dt);
    startSwing(w, u, t, null);
    return;
  }
  u.repathT -= dt;
  const gl = u.goal;
  const moved = gl && Math.hypot(gl.x - t.x, gl.z - t.z) > 1.5;
  if ((!u.path && !u.pathReq && u.repathT <= 0) || (moved && u.repathT <= 0)) {
    u.repathT = 0.6;
    w.requestPath(u, t.x, t.z, t.kind === 'building' ? t.rect : null);
  }
  const r = stepMove(w, u, dt);
  if (r === 'fail') u.repathT = 1;
}

export function updateUnit(w, u, dt) {
  if (u.hitFlash > 0) u.hitFlash -= dt;
  if (u.dead) return;
  if (u.summonLife) { u.summonLife -= dt; if (u.summonLife <= 0) { if (w.fx.on) w.fx.at('death_soul', u.x, u.z, { color: 0x9dffd0, scale: 0.8 }); else w.fx.burst(u.x, u.gy + 1, u.z, { color: 0x66ffaa, count: 14, speed: 1.5, life: 0.7, up: 2, gravity: 1 }); w.kill(u, null); return; } }
  if (u.maxMana && u.mana < u.maxMana) u.mana = Math.min(u.maxMana, u.mana + MANA_REGEN * dt);
  if (u.spellCd > 0) u.spellCd -= dt;
  if (u.moving) { /* velocity kept from last step */ } else if (u.vel) u.vel = Math.max(0, u.vel - DECEL * 1.5 * dt);
  u.moving = false; u.working = false;
  if (u.isHero && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + dt + (u.itemRegen || 0) * dt);
  if (u.auraRegen && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.auraRegen * dt);
  if (u.levelupT > 0) u.levelupT -= dt;
  if (u.slowT > 0) { u.slowT -= dt; if (u.slowT <= 0) u.slowF = 1; }
  if (u.buffT > 0) { u.buffT -= dt; if (u.buffT <= 0) u.buffAS = 0; }
  if (u.shieldT > 0) { u.shieldT -= dt; if (u.shieldT <= 0) u.shield = 0; }
  if (u.burnT > 0) {
    u.burnT -= dt; u.burnAcc = (u.burnAcc || 0) + dt;
    if (Math.random() < 0.5) w.fx.emit(u.x + (Math.random() - 0.5) * 0.5, u.gy + 0.5 + Math.random() * u.height * 0.6, u.z + (Math.random() - 0.5) * 0.5, 0, 1.2, 0, 0.5, 1, 0.45, 0.1, 0);
    if (u.burnAcc >= 0.5) { u.burnAcc = 0; w.damage(u, 5, u.burnSrc, true); if (u.dead) return; }
  }
  if (u.stunT > 0) {
    u.stunT -= dt; u.atk = null; u.path = null; u.pathReq = false;
    if (u.kb) {
      const k = u.kb, s = Math.min(dt, k.t); k.t -= dt;
      const nx = u.x + k.vx * s, nz = u.z + k.vz * s;
      if (w.grid.walkableAt(nx, nz) && Math.abs(w.heightAt(nx, nz) - u.gy) < 1.2) { u.x = nx; u.z = nz; }
      if (k.t <= 0) u.kb = null;
    }
    if (Math.random() < 0.15) w.fx.emit(u.x + (Math.random() - 0.5) * 0.6, u.gy + u.height + 0.1, u.z + (Math.random() - 0.5) * 0.6, 0, 0.3, 0, 0.5, 1, 0.9, 0.3, 0);
    u.gy = w.heightAt(u.x, u.z);
    return;
  }
  if (u.camp) creepLeash(w, u);
  const o = u.order;
  switch (o.type) {
    case 'idle':
      if (!u.def.worker && !u.atk && !(u.camp && w.campAsleep(u.camp))) {
        u.scanT -= dt;
        if (u.scanT <= 0) {
          u.scanT = 0.3 + Math.random() * 0.1;
          const e = w.findEnemy(u, u.camp ? CREEP_AGGRO : AGGRO_RANGE);
          if (e) w.setOrder(u, { type: 'attack', target: e, auto: true, from: { x: u.x, z: u.z } });
        }
      }
      break;
    case 'move': {
      const r = stepMove(w, u, dt);
      if (r === 'arrived' || r === 'fail') w.setOrder(u, { type: 'idle' });
      break;
    }
    case 'attackmove': {
      if (o.target && !o.target.dead) { attackStep(w, u, o.target, dt); break; }
      if (o.target) { o.target = null; o.pathed = false; }
      if (!u.atk) {
        u.scanT -= dt;
        if (u.scanT <= 0) {
          u.scanT = 0.3 + Math.random() * 0.1;
          const e = w.findEnemy(u, u.camp ? CREEP_AGGRO : AGGRO_RANGE);
          if (e) { o.target = e; u.path = null; u.pathReq = false; u.repathT = 0; break; }
        }
      }
      if (!o.pathed) { o.pathed = true; w.requestPath(u, o.x, o.z, null); }
      if (!u.atk) { const r = stepMove(w, u, dt); if (r === 'arrived' || r === 'fail') w.setOrder(u, { type: 'idle' }); }
      break;
    }
    case 'attack': {
      const t = o.target;
      if (!t || t.dead) {
        const e = o.auto && !u.def.worker ? w.findEnemy(u, u.camp ? CREEP_AGGRO : AGGRO_RANGE) : null;
        if (e) { o.target = e; u.path = null; u.pathReq = false; } else if (!u.atk) w.setOrder(u, { type: 'idle' });
        break;
      }
      if (o.auto && o.from && Math.hypot(u.x - o.from.x, u.z - o.from.z) > 18) { w.setOrder(u, { type: 'move', x: o.from.x, z: o.from.z }); w.requestPath(u, o.from.x, o.from.z, null); break; }
      attackStep(w, u, t, dt);
      break;
    }
    case 'gather': gatherStep(w, u, o, dt); break;
    case 'build': buildStep(w, u, o, dt); break;
    case 'cast': castStep(w, u, o, dt); break;
    case 'pickup': pickupStep(w, u, o, dt); break;
    default: break;
  }
  if (u.atk) advanceSwing(w, u, dt);
  u.gy = w.heightAt(u.x, u.z);
}

// Neutral creeps: chase intruders but go home when dragged too far, healing on the way.
function creepLeash(w, u) {
  const h = u.home, d = Math.hypot(u.x - h.x, u.z - h.z);
  if (u.returning) {
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.12 * 0.05);
    if (d < 1.5 || u.order.type === 'idle') { u.returning = false; if (u.order.type !== 'idle') w.setOrder(u, { type: 'idle' }); }
    return;
  }
  if (d > CREEP_LEASH) { u.returning = true; w.setOrder(u, { type: 'move', x: h.x, z: h.z }); w.requestPath(u, h.x, h.z, null); }
}

function pickupStep(w, u, o, dt) {
  const it = o.item;
  if (!it || it.dead || !u.isHero) { w.setOrder(u, { type: 'idle' }); return; }
  const rect = { x0: Math.floor(it.x), z0: Math.floor(it.z), w: 1, d: 1 };
  if (approach(w, u, o, rect, it.x, it.z, 1.1, dt)) { w.pickupItem(u, it); w.setOrder(u, { type: 'idle' }); }
}

function approach(w, u, o, rect, x, z, near, dt) {
  // walk until within `near` of rect. returns true when close enough
  const d = distToRect(u.x, u.z, rect);
  if (d <= near) { u.path = null; u.pathReq = false; return true; }
  if (!u.path && !u.pathReq) {
    if ((o.retry = (o.retry || 0) + 1) > 6) { w.setOrder(u, { type: 'idle' }); return false; }
    w.requestPath(u, x, z, rect);
  }
  const r = stepMove(w, u, dt);
  if (r === 'fail') { if ((o.retry = (o.retry || 0) + 2) > 6) w.setOrder(u, { type: 'idle' }); }
  return false;
}

function gatherStep(w, u, o, dt) {
  let res = o.res;
  const type = res.kind === 'tree' ? 'lumber' : 'gold';
  const cfg = GATHER[type];
  if (o.phase !== 'return' && u.carry && u.carry.n >= cfg.amount) { o.phase = 'return'; u.path = null; u.pathReq = false; o.retry = 0; }
  if (res.dead && o.phase !== 'return') {
    const nt = res.kind === 'tree' ? w.nearestTree(res.x, res.z, 25) : null;
    if (nt) { o.res = res = nt; o.phase = 'goto'; o.retry = 0; u.path = null; u.pathReq = false; } else { w.setOrder(u, { type: 'idle' }); return; }
  }
  const rect = res.kind === 'tree' ? { x0: res.i, z0: res.j, w: 1, d: 1 } : res.rect;
  if (o.phase === 'goto') {
    if (approach(w, u, o, rect, res.x, res.z, 1.15, dt)) { o.phase = 'work'; o.t = 0; }
  } else if (o.phase === 'work') {
    u.working = true; face(u, res.x, res.z, dt);
    o.t += dt;
    if ((u.sndT = (u.sndT || 0) - dt) <= 0) { u.sndT = 0.8 + Math.random() * 0.3; w.emit('sound', { name: res.kind === 'tree' ? 'chop' : 'mine', x: res.x, z: res.z, owner: u.owner }); }
    if (o.t >= cfg.time) {
      const take = Math.min(cfg.amount, res.amount);
      res.amount -= take; u.carry = { type, n: take };
      if (res.amount <= 0) { if (res.kind === 'tree') w.removeTree(res); else res.dead = true; }
      o.phase = 'return'; o.retry = 0;
    }
  } else if (o.phase === 'return') {
    const hall = w.nearestDropoff(u);
    if (!hall) { w.setOrder(u, { type: 'idle' }); return; }
    if (approach(w, u, o, hall.rect, hall.x, hall.z, 1.3, dt)) {
      if (u.carry) { w.players[u.owner][u.carry.type] += u.carry.n; w.emit('income', { owner: u.owner, type: u.carry.type, n: u.carry.n, x: u.x, z: u.z }); u.carry = null; }
      o.phase = 'goto'; o.retry = 0;
    }
  }
}

function buildStep(w, u, o, dt) {
  const b = o.b;
  if (!b || b.dead || b.built) { w.setOrder(u, { type: 'idle' }); return; }
  if (approach(w, u, o, b.rect, b.x, b.z, 1.5, dt)) {
    u.working = true; face(u, b.x, b.z, dt);
    if ((u.sndT = (u.sndT || 0) - dt) <= 0) { u.sndT = 0.9 + Math.random() * 0.3; w.emit('sound', { name: 'hammer', x: b.x, z: b.z, owner: u.owner }); }
    b.progress = Math.min(1, b.progress + dt / b.def.time);
    b.workedThisStep = (b.workedThisStep || 0) + 1;
  }
}

function castStep(w, u, o, dt) {
  const s = SPELLS[o.spell];
  if (u.atk) return;
  if (u.mana < s.cost) { w.msg(u.owner, 'Not enough mana'); w.setOrder(u, { type: 'idle' }); return; }
  if (u.spellCd > 0) { w.msg(u.owner, 'Spell is not ready'); w.setOrder(u, { type: 'idle' }); return; }
  if (o.target && !o.target.dead) { o.x = o.target.x; o.z = o.target.z; }
  const d = Math.hypot(o.x - u.x, o.z - u.z);
  if (d <= s.range) {
    u.path = null; u.pathReq = false;
    face(u, o.x, o.z, dt);
    startSwing(w, u, o.target, o);
    return;
  }
  if (!u.path && !u.pathReq) { if ((o.retry = (o.retry || 0) + 1) > 6) { w.setOrder(u, { type: 'idle' }); return; } w.requestPath(u, o.x, o.z, null); }
  const r = stepMove(w, u, dt);
  if (r === 'fail') w.setOrder(u, { type: 'idle' });
}

export function processPaths(w, budgetMs) {
  const t0 = performance.now();
  let n = 0;
  while (w.pathQueue.length && (n < 2 || performance.now() - t0 < budgetMs)) {
    const u = w.pathQueue.shift(); u.queued = false; n++;
    if (u.dead || !u.pathReq || !u.goal) { u.pathReq = false; continue; }
    const g = u.goal;
    const p = w.grid.findPath(u.x, u.z, g.x, g.z, g.rect);
    u.pathReq = false;
    if (!p) { u.pathFail = true; u.path = null; } else { u.path = p; u.pi = 0; }
  }
}

const near = [];
export function separateUnits(w, dt) {
  const g = w.grid;
  for (const u of w.units) {
    if (u.dead) continue;
    w.unitsNear(u.x, u.z, 1.4, near);
    for (let k = 0; k < near.length; k++) {
      const n = near[k];
      if (n.id <= u.id || n.dead) continue;
      let dx = n.x - u.x, dz = n.z - u.z;
      const min = u.radius + n.radius, d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      let d = Math.sqrt(d2);
      if (d < 0.001) { dx = Math.random() - 0.5; dz = Math.random() - 0.5; d = Math.hypot(dx, dz); }
      const ov = (min - d), ux = dx / d, uz = dz / d;
      const um = u.moving ? 0.25 : u.working ? 0.5 : 0.6, nm = n.moving ? 0.25 : n.working ? 0.5 : 0.6;
      const tu = um / (um + nm), tn = 1 - tu;
      const lim = 3 * dt + 0.02;
      const pu = Math.min(lim, ov * tu * 0.8), pn = Math.min(lim, ov * tn * 0.8);
      if (g.walkableAt(u.x - ux * pu, u.z - uz * pu)) { u.x -= ux * pu; u.z -= uz * pu; }
      if (g.walkableAt(n.x + ux * pn, n.z + uz * pn)) { n.x += ux * pn; n.z += uz * pn; }
    }
    if (!g.walkableAt(u.x, u.z)) w.nudgeOut(u);
  }
}
