// AI opponent: economy, build order, army production, attack waves, defence, spells.
import { UNITS, BUILDINGS, FACTION_TECH, SPELLS, SPELL_OF } from './data.js';
import { nearestCorpse } from './spells.js';
import { heroTrainInfo, campAlive } from './heroes.js';

const WORKER_TARGET = 16;

export class AI {
  constructor(world, owner) {
    this.w = world; this.o = owner; this.p = world.players[owner]; this.tech = FACTION_TECH[this.p.faction];
    this.acc = 0; this.waveSize = 8; this.lastWave = -999; this.attacking = false; this.waveUnits = 0; this.mix = 0;
    this.army = []; this.goalRally = null; this.campDone = false; this.campTarget = null; this.campStart = 0;
  }
  update(dt) {
    this.acc += dt;
    if (this.acc < 0.5) return;
    this.acc = 0;
    if (this.w.over) return;
    this.tick();
  }

  tick() {
    const w = this.w, o = this.o, p = this.p, tech = this.tech;
    const units = w.unitsOf(o), blds = w.buildingsOf(o);
    const workers = units.filter((u) => u.def.worker);
    const army = units.filter((u) => !u.def.worker);
    const halls = blds.filter((b) => b.def.dropoff && b.built), anyHall = halls[0] || blds.find((b) => b.def.dropoff);
    const count = (type, built) => blds.filter((b) => b.type === type && (!built || b.built)).length;
    const base = anyHall || blds[0] || { x: 20, z: 90 };
    const enemy = w.players[1 - o];
    const eb = w.buildings.filter((b) => b.owner !== o && !b.dead);
    const enemyHall = eb.find((b) => b.def.dropoff) || eb[0];
    const toward = enemyHall ? Math.atan2(enemyHall.z - base.z, enemyHall.x - base.x) : 0;

    // ---- economy ----
    const queued = blds.reduce((s, b) => s + b.queue.filter((q) => UNITS[q.type].worker).length, 0);
    for (const h of halls) {
      if (workers.length + queued < WORKER_TARGET && h.queue.length < 2) { const r = w.train(h, tech.worker); if (!r.ok) break; }
    }
    const gatherers = { gold: 0, lumber: 0 };
    for (const u of workers) if (u.order.type === 'gather') gatherers[u.order.res.kind === 'tree' ? 'lumber' : 'gold']++;
    // gold / lumber split follows the stockpile (feel pass: gathering is much faster, lumber is the usual bottleneck)
    const lumberShare = p.lumber < 160 && p.gold > 250 ? 0.7 : p.gold < 120 && p.lumber > 300 ? 0.2 : 0.45;
    const wantGold = Math.ceil(workers.length * (1 - lumberShare));
    if (workers.length >= 6) {
      const fromKind = gatherers.gold > wantGold + 1 ? 'mine' : gatherers.lumber > workers.length - wantGold + 1 ? 'tree' : null;
      if (fromKind) {
        const mover = workers.find((u) => u.order.type === 'gather' && u.order.res.kind === fromKind && !u.carry && u.order.phase === 'goto');
        const res = mover && (fromKind === 'mine' ? w.nearestTree(base.x, base.z, 40) : nearestMineFor(w, base));
        if (mover && res) { w.orderGather([mover], res); gatherers[fromKind === 'mine' ? 'gold' : 'lumber']--; gatherers[res.kind === 'tree' ? 'lumber' : 'gold']++; }
      }
    }
    const unfinished = blds.filter((b) => !b.built && !workers.some((u) => u.order.type === 'build' && u.order.b === b));
    for (const u of workers) {
      if (u.order.type !== 'idle') continue;
      if (unfinished.length) { w.orderBuild([u], unfinished.pop()); continue; }
      if (!halls.length) continue;
      const needGold = gatherers.gold < wantGold;
      let res = null;
      if (needGold) res = nearestMineFor(w, base);
      if (!res) res = w.nearestTree(base.x, base.z, 40);
      if (!res) res = nearestMineFor(w, base);
      if (res) { w.orderGather([u], res); gatherers[res.kind === 'tree' ? 'lumber' : 'gold']++; }
    }

    // ---- expansion: a completed second hall gets its own miners ----
    if (halls.length > 1 && !this.expanded) {
      const h2 = halls[1], m2 = nearestMineFor(w, h2);
      if (m2) { this.expanded = true; const mv = workers.filter((u) => u.order.type === 'gather' && u.order.res.kind === 'mine' && !u.carry).slice(0, 6); if (mv.length) w.orderGather(mv, m2); }
    }

    // ---- construction ----
    const constructing = blds.filter((b) => !b.built).length;
    const buildingNow = workers.filter((u) => u.order.type === 'build').length;
    const gotBarracks = count(tech.barracks), gotMagic = count(tech.magic), farms = count(tech.farm), towers = count(tech.tower);
    const supplyLeft = p.supplyCap - p.supplyUsed;
    let want = null;
    if (!halls.length && !count(tech.hall)) want = tech.hall;
    else if (supplyLeft <= 4 && p.supplyCap < 80 && farms < 9 && !blds.some((b) => b.type === tech.farm && !b.built)) want = tech.farm;
    else if (!gotBarracks && workers.length >= 6) want = tech.barracks;
    else if (gotBarracks && !gotMagic && workers.length >= 8 && count(tech.barracks, true)) want = tech.magic;
    else if (gotMagic && farms >= 2 && towers < 2 && w.time > 150) want = tech.tower;
    else if (count(tech.hall) < 2 && w.time > 240 && p.gold > 450 && p.lumber > 230 && gotBarracks >= 2 && this.expandMine(base)) want = tech.hall;
    else if (gotBarracks < 3 && w.time > 170 && p.gold > 450) want = tech.barracks;
    else if (gotMagic < 2 && w.time > 300 && p.gold > 700) want = tech.magic;
    else if (w.time > 420 && towers < 3 && p.gold > 600) want = tech.tower;
    if (want && buildingNow < 2 && constructing < 2 && w.canAfford(p, BUILDINGS[want].cost)) {
      const cand = workers.filter((u) => u.order.type !== 'build' && !(u.carry && u.carry.n)).sort((a, b) => Math.hypot(a.x - base.x, a.z - base.z) - Math.hypot(b.x - base.x, b.z - base.z));
      const builder = cand[0] || workers[0];
      if (builder) {
        const role = BUILDINGS[want].role;
        const dist = role === 'tower' ? 11 : role === 'farm' ? 0 : 8;
        const ang = role === 'farm' ? toward + Math.PI : toward;
        const em = role === 'hall' && count(tech.hall) ? this.expandMine(base) : null;
        const spot = em ? this.findSpot(want, em.x, em.z, 6, 16) : this.findSpot(want, base.x + Math.cos(ang) * dist, base.z + Math.sin(ang) * dist, role === 'hall' ? 0 : 3, 18);
        if (spot) w.orderPlace(o, [builder], want, spot[0], spot[1]);
      }
    }

    // ---- hero (after the barracks) ----
    const hall0 = halls[0];
    const heroType = tech.hero;
    let wantHero = false;
    if (hall0 && count(tech.barracks, true)) {
      const hi = heroTrainInfo(w, o, heroType);
      if (!hi.blocked) { wantHero = true; if (hall0.queue.length < 2 || true) w.train(hall0, heroType); }
    }
    const reserve = wantHero ? 300 : 0;

    // ---- army production ----
    const types = tech.units.filter((t) => !UNITS[t].worker);
    for (const b of blds) {
      if (!b.built || !b.def.trains.length || b.def.dropoff || b.queue.length >= 2) continue;
      const opts = b.def.trains;
      const t = opts[(this.mix++) % opts.length];
      if (w.canAfford(p, UNITS[t].cost) && p.gold - UNITS[t].cost.gold >= reserve) w.train(b, t);
      else if (b.def.role === 'magic') continue;
    }
    void types;

    // ---- army control ----
    const fighters = army.filter((u) => !u.summoned || true);
    const rally = this.rallyPoint(base, toward);
    const al = w.alerts[o];
    const underAttack = w.time - (al.t2 ?? -99) < 6 && Math.hypot((al.x2 ?? 0) - base.x, (al.z2 ?? 0) - base.z) < 28;
    const launched = fighters.filter((u) => u.order.type === 'attackmove' || u.order.type === 'attack').length;
    if (this.attacking && launched < Math.max(2, this.waveUnits * 0.25) && !underAttack) this.attacking = false;
    const idleArmy = fighters.filter((u) => u.order.type === 'idle' && !u.atk);
    const mil = fighters.filter((u) => !SPELL_OF[u.type] || true).length;
    const hero = p.hero && !p.hero.dead ? p.hero : null;
    // clear one creep camp before the first wave
    let campBusy = false;
    if (!this.campDone && !this.attacking && enemyHall) {
      if (!this.campTarget && mil >= 5 && (hero || w.time > 360)) {
        let best = null, bs = Infinity;
        for (const c of w.camps) { const al = campAlive(c); if (!al.length) continue; const sc = Math.hypot(c.x - base.x, c.z - base.z) + al.reduce((a, u) => a + u.hp, 0) * 0.02; if (sc < bs) { bs = sc; best = c; } }
        if (best) { this.campTarget = best; this.campStart = w.time; w.orderAttackMove(fighters, best.x, best.z); } else this.campDone = true;
      }
      if (this.campTarget) {
        const c = this.campTarget, al = campAlive(c);
        if (!al.length || w.time - this.campStart > 140 || underAttack) { this.campDone = !underAttack || !al.length; this.campTarget = null; }
        else {
          campBusy = true;
          const idle = fighters.filter((u) => u.order.type === 'idle' && !u.atk && !(u.isHero && this.itemNear(u)));
          if (idle.length) w.orderAttackMove(idle, al[0].x, al[0].z);
        }
      }
    }
    if (!this.campDone && !this.attacking && w.time < 420 && !campBusy && mil >= this.waveSize) { /* hold the first wave until a camp is cleared */ }
    if (!this.attacking && !campBusy && (this.campDone || w.time > 420) && mil >= this.waveSize && w.time - this.lastWave > 25 && enemyHall) {
      this.attacking = true; this.lastWave = w.time; this.waveUnits = mil; this.waveSize = Math.min(45, this.waveSize + 4);
      const tgt = this.pickTarget(eb, base);
      if (tgt) w.orderAttackMove(fighters, tgt.x, tgt.z);
    }
    if (campBusy) { /* army is busy at the camp */ }
    else if (underAttack && !this.attacking) {
      const near = fighters.filter((u) => u.order.type === 'idle' || (u.order.type === 'move'));
      if (near.length) w.orderAttackMove(near, al.x2, al.z2);
    } else if (this.attacking && idleArmy.length && eb.length) {
      const tgt = this.pickTarget(eb, base);
      if (tgt) w.orderAttackMove(idleArmy, tgt.x, tgt.z);
    } else if (idleArmy.length) {
      const far = idleArmy.filter((u) => Math.hypot(u.x - rally.x, u.z - rally.z) > 7);
      if (far.length) w.orderMove(far, rally.x, rally.z);
    }

    // ---- spells ----
    for (const u of army) if (SPELL_OF[u.type]) this.autoCast(u);
    if (hero) this.heroLogic(hero);
  }

  /** nearest gold mine that is far from our hall and has no hall of ours next to it (expansion target) */
  expandMine(base) {
    const w = this.w; let best = null, bd = Infinity;
    for (const m of w.mines) {
      if (m.dead || m.amount < 2000) continue;
      const d = Math.hypot(m.x - base.x, m.z - base.z);
      if (d < 22 || w.buildings.some((b) => !b.dead && b.def.dropoff && Math.hypot(b.x - m.x, b.z - m.z) < 16)) continue;
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }

  itemNear(h) {
    let best = null, bd = 24;
    for (const it of this.w.items) { const d = Math.hypot(it.x - h.x, it.z - h.z); if (d < bd) { bd = d; best = it; } }
    return best;
  }
  // potions under 35% HP, scroll as a last resort, tome at once, pick up loot when not fighting
  heroLogic(h) {
    const w = this.w, inv = h.inv;
    const enemiesNear = w.unitsNear(h.x, h.z, 10, []).some((n) => n.owner !== h.owner && !n.dead);
    const slot = (id) => inv.indexOf(id);
    if (h.hp < h.maxHp * 0.35) {
      if (slot('potion_heal') >= 0) w.useItem(h, slot('potion_heal'));
      else if (slot('scroll_return') >= 0 && enemiesNear && h.hp < h.maxHp * 0.25) w.useItem(h, slot('scroll_return'));
    }
    if (h.mana < h.maxMana * 0.25 && slot('potion_mana') >= 0) w.useItem(h, slot('potion_mana'));
    if (slot('tome_wisdom') >= 0 && h.level < 5) w.useItem(h, slot('tome_wisdom'));
    if (h.order.type === 'pickup') return;
    if (!enemiesNear && !h.atk && inv.includes(null)) {
      const it = this.itemNear(h);
      if (it) w.orderPickup(h, it);
    }
  }
  rallyPoint(base, toward) {
    if (!this.goalRally) {
      const r = 12; let best = null, bs = -1;
      for (const da of [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5]) {
        const x = base.x + Math.cos(toward + da) * r, z = base.z + Math.sin(toward + da) * r;
        if (!this.w.grid.walkableAt(x, z)) continue;
        const md = Math.min(...this.w.mines.map((m) => Math.hypot(m.x - x, m.z - z)), 30) - Math.abs(da) * 2;
        if (md > bs) { bs = md; best = [x, z]; }
      }
      let [x, z] = best || [base.x + 8, base.z - 8];
      const c = this.w.grid.nearestWalkable(x, z, 10); if (c) { x = c[0] + 0.5; z = c[1] + 0.5; }
      this.goalRally = { x, z };
    }
    return this.goalRally;
  }
  pickTarget(eb, base) {
    let best = null, bd = Infinity;
    for (const b of eb) { const d = Math.hypot(b.x - base.x, b.z - base.z) * (b.def.dropoff ? 0.8 : 1); if (d < bd) { bd = d; best = b; } }
    return best;
  }

  findSpot(type, cx, cz, rMin, rMax) {
    const w = this.w, [fw, fd] = BUILDINGS[type].footprint;
    for (let r = rMin; r <= rMax; r += 1) {
      const n = Math.max(8, Math.floor(r * 5));
      const off = Math.random() * Math.PI * 2;
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * Math.PI * 2;
        const gx = Math.round(cx + Math.cos(a) * r - fw / 2), gz = Math.round(cz + Math.sin(a) * r - fd / 2);
        if (!w.canPlace(type, gx, gz)) continue;
        if (!w.grid.areaFree(gx - 1, gz - 1, fw + 2, fd + 2)) continue;
        if (w.mines.some((m) => gx + fw > m.gx - 4 && gx < m.gx + 7 && gz + fd > m.gz - 4 && gz < m.gz + 7)) continue;
        return [gx, gz];
      }
    }
    return null;
  }

  autoCast(u) {
    if (u.dead || (u.atk && !u.isHero) || u.order.type === 'cast') return;
    const s = SPELLS[SPELL_OF[u.type]], w = this.w;
    if (u.mana < s.cost || u.spellCd > 0) return;
    const near = w.unitsNear(u.x, u.z, s.range + 2, []).filter((n) => n.owner !== u.owner && !n.dead);
    if (s.id === 'raise_bones') {
      const c = nearestCorpse(w, u.x, u.z, s.range);
      if (c && (near.length || u.order.type !== 'idle')) w.orderCast([u], s.id, c.x, c.z, null);
      return;
    }
    if (s.id === 'rallying_strike' || s.id === 'earthshaker_slam') {
      const close = near.filter((n) => Math.hypot(n.x - u.x, n.z - u.z) < s.radius);
      if (close.length >= 2 || (close.length && u.hp < u.maxHp * 0.6)) w.orderCast([u], s.id, u.x, u.z, null);
      return;
    }
    if (s.id === 'soul_drain') {
      let best = null, bd = Infinity;
      for (const n of near) { const d = Math.hypot(n.x - u.x, n.z - u.z); if (d < s.range && d < bd) { bd = d; best = n; } }
      if (best && (u.atk || u.order.type === 'attack' || u.order.type === 'attackmove')) w.orderCast([u], s.id, best.x, best.z, best);
      return;
    }
    if (near.length < 2) return;
    if (s.id === 'flame_burst') {
      let best = null, bc = 1;
      for (const n of near) {
        if (Math.hypot(n.x - u.x, n.z - u.z) > s.range) continue;
        const c = near.filter((m) => Math.hypot(m.x - n.x, m.z - n.z) < s.radius).length;
        if (c > bc) { bc = c; best = n; }
      }
      if (best) w.orderCast([u], s.id, best.x, best.z, null);
    } else if (s.id === 'chain_spark') {
      let best = null, bd = Infinity;
      for (const n of near) { const d = Math.hypot(n.x - u.x, n.z - u.z); if (d < s.range && d < bd) { bd = d; best = n; } }
      if (best) w.orderCast([u], s.id, best.x, best.z, best);
    }
  }
}

function nearestMineFor(w, base) {
  let best = null, bd = Infinity;
  for (const m of w.mines) { if (m.dead) continue; const d = Math.hypot(m.x - base.x, m.z - base.z); if (d < bd) { bd = d; best = m; } }
  return best;
}
