// Arena hero bots: pick a lane, farm and last-hit creeps, fight with abilities, retreat to the fountain at
// low health, shop, follow the creep wave to siege towers and defend their own structures.
import { distToRect } from '../grid.js';
import { NEUTRAL } from '../heroes.js';
import { BOT_BUILDS, ARENA_ITEMS } from './data.js';
import { pointAt, progressOn } from './mapgen.js';
import { canCast, rangeOf } from './abilities.js';

const tmp = [];
const LATE_PUSH = 540;   // from 9:00 a team that leads in towers marches on the next structure instead of trailing its creeps
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Bot {
  constructor(arena, slot) {
    this.a = arena; this.s = slot; this.t = Math.random() * 0.4; this.state = 'lane'; this.farmCamp = null; this.lastShop = -99;
  }

  goto(x, z, slack = 2.5) {
    const w = this.a.w, u = this.s.unit, o = u.order;
    if (o.type === 'move' && Math.hypot(o.x - x, o.z - z) < slack && !u.pathFail) return;
    if (Math.hypot(u.x - x, u.z - z) < 1.2) { if (o.type !== 'idle') w.setOrder(u, { type: 'idle' }); return; }
    w.orderMove([u], x, z);
  }
  attack(t) {
    const w = this.a.w, u = this.s.unit, o = u.order;
    if (o.type === 'attack' && o.target === t) return;
    w.orderAttack([u], t);
  }

  scan(u) {
    const a = this.a, w = a.w, c = { heroes: [], creeps: [], neutrals: [], allyCreeps: [], allyHeroes: [], towersInRange: [], towers: [] };
    for (const n of w.unitsNear(u.x, u.z, 15, tmp)) {
      if (n.dead || n === u) continue;
      const d = dist(n, u);
      if (n.owner === NEUTRAL) { if (d < 11) c.neutrals.push(n); continue; }
      if (n.owner === u.owner) { if (n.isHero) { if (d < 14) c.allyHeroes.push(n); } else if (d < 11) c.allyCreeps.push(n); continue; }
      if (n.isHero) { if (d < 13) c.heroes.push(n); } else if (d < 11.5) c.creeps.push(n);
    }
    c.heroes.sort((p, q) => p.hp - q.hp); c.creeps.sort((p, q) => dist(p, u) - dist(q, u));
    for (const b of w.buildings) {
      if (!b.arena || b.dead || b.owner === u.owner) continue;
      const d = distToRect(u.x, u.z, b.rect);
      if (b.def.attack && d <= b.def.attack.range + 1.8) c.towersInRange.push(b);
      if (d < 16) c.towers.push(b);
    }
    return c;
  }

  shop() {
    const s = this.s, a = this.a;
    const want = BOT_BUILDS[s.type];
    const potion = s.type === 'undead_hero' ? 'potion_mana' : 'potion_heal';
    for (let guard = 0; guard < 4; guard++) {
      const has = (id) => s.items.includes(id);
      let id = want.find((x) => !has(x));
      const potions = s.items.filter((x) => x === potion).length;
      if (potions < 1 && s.gold >= ARENA_ITEMS[potion].price + 40) id = potion;
      if (!id) break;
      if (s.items.indexOf(null) < 0) {
        // inventory full of cheap stuff: sell the cheapest passive to make room for a pricier item
        let wi = -1, wp = Infinity; s.items.forEach((x, i) => { if (x && !want.includes(x) && ARENA_ITEMS[x].price < wp) { wp = ARENA_ITEMS[x].price; wi = i; } });
        if (wi < 0) break; a.sell(s, wi);
      }
      if (s.gold < ARENA_ITEMS[id].price) break;
      if (!a.buy(s, id).ok) break;
    }
  }

  useConsumables(u, hpR) {
    const s = this.s, a = this.a;
    if (hpR < 0.45) { const i = s.items.indexOf('potion_heal'); if (i >= 0) a.useItem(s, i); }
    if (u.mana < u.maxMana * 0.18) { const i = s.items.indexOf('potion_mana'); if (i >= 0) a.useItem(s, i); }
    const ti = s.items.indexOf('tome_wisdom'); if (ti >= 0) a.useItem(s, ti);
  }

  abilities(u, c, hpR) {
    const s = this.s, a = this.a, can = (k) => canCast(a, s, k).ok;
    if (!c.heroes.length && !c.creeps.length && !c.towers.length) return;
    const near = (r) => c.heroes.filter((h) => dist(h, u) <= r).length, nearU = (r) => near(r) + c.creeps.filter((n) => dist(n, u) <= r).length;
    const hero = c.heroes[0];
    const cast = (k, tgt) => a.cast(s, k, tgt);
    if (s.type === 'human_hero') {
      if (can('Q') && (near(5) >= 1 || nearU(5) >= 3)) cast('Q');
      if (can('W')) {
        if (hpR < 0.6 && (c.heroes.length || c.towersInRange.length)) cast('W', { unit: u });
        else { const al = c.allyHeroes.find((h) => h.hp < h.maxHp * 0.45 && c.heroes.length); if (al) cast('W', { unit: al }); }
      }
      if (can('R') && hero && dist(hero, u) < rangeOf(s, 'R') - 1 && (hero.hp < hero.maxHp * 0.85 || nearU(6) >= 2)) cast('R', { unit: hero, x: hero.x, z: hero.z });
      else if (can('R') && c.creeps.length >= 5) { const m = c.creeps[Math.floor(c.creeps.length / 2)]; cast('R', { x: m.x, z: m.z }); }
    } else if (s.type === 'orc_hero') {
      if (can('Q') && (near(5.2) >= 1 || nearU(5.2) >= 3)) cast('Q');
      if (can('W') && (near(8) >= 1 || nearU(8) >= 4)) cast('W');
      if (can('R') && hpR > 0.4 && (near(8) >= 1 || (c.towers.some((t) => !t.invuln && distToRect(u.x, u.z, t.rect) < 5) && c.allyCreeps.length >= 2))) cast('R');
    } else {
      if (can('Q')) {
        const tgtH = c.heroes.find((h) => dist(h, u) < 8.5);
        const big = hpR < 0.7 ? c.creeps.filter((n) => dist(n, u) < 8.5).sort((p, q) => q.hp - p.hp)[0] : null;
        const t = tgtH || big; if (t) cast('Q', { unit: t });
      }
      if (can('W') && (near(6.5) >= 1 || nearU(6.5) >= 3)) cast('W');
      if (can('R') && ((near(8) >= 1 && hpR > 0.35) || nearU(8) >= 5)) cast('R');
    }
  }

  update(dt) {
    const s = this.s, a = this.a, w = a.w, u = s.unit;
    if (!u || u.dead) { this.state = 'lane'; return; }
    this.t -= dt; if (this.t > 0) return;
    this.t = 0.35 + Math.random() * 0.1;
    if (u.stunT > 0 || w.over) return;
    const hpR = u.hp / u.maxHp, f = a.fountains[s.team];
    const fd = Math.hypot(u.x - f.x, u.z - f.z);
    if (s.points > 0) a.autoLearn(s);
    if (a.nearShop(s)) this.shop();
    this.useConsumables(u, hpR);
    const c = this.scan(u);
    this.abilities(u, c, hpR);

    // ---- retreat ----
    const [hx, hz] = a.fountainSpawn(s.team, s.idx);
    if (this.state === 'retreat') {
      if (fd < 7 && hpR > 0.88 && u.mana > u.maxMana * 0.55) this.state = 'lane';
      else { this.goto(hx, hz, 3); return; }
    } else if (hpR < 0.3 || (hpR < 0.45 && (c.heroes.length >= 2 || c.towersInRange.length))) { this.state = 'retreat'; this.goto(hx, hz, 3); return; }
    // ---- shop trip: spend a pile of gold when it is quiet ----
    if (this.state === 'shop') {
      if (a.nearShop(s)) { this.shop(); this.lastShop = a.time; this.state = hpR < 0.85 ? 'retreat' : 'lane'; }
      else if (c.heroes.length) this.state = 'lane';
      else { this.goto(hx, hz, 3); return; }
    } else if (this.state === 'lane' && !c.heroes.length && !c.towersInRange.length && a.time - this.lastShop > 70 && this.wantsTrip()) { this.state = 'shop'; this.goto(hx, hz, 3); return; }
    if (this.state === 'farm' && (hpR < 0.5 || !this.farmCamp || this.farmCamp.units.every((m) => m.dead) || c.heroes.length || c.creeps.length)) this.state = 'lane';

    // ahead in towers (late): push harder -- group up, siege without waiting for creeps, accept tower fire
    const lead = a.time > 420 ? a.towerLead(s.team) : 0, aheadPush = lead >= 1 && u.level >= 6 && hpR > 0.55;
    const group = (a.time > 150 && u.level >= 4) || aheadPush;
    const lane = group ? a.pushLane(s.team) : s.lane;
    const poly = a.polys[s.team][lane], myProg = progressOn(poly, u.x, u.z);
    const allyFront = this.allyFrontier(poly);
    const dmg = u.def.damage;

    // ---- danger: standing in tower range without creeps to soak the shots ----
    if (c.towersInRange.length && c.allyCreeps.length < 2 && !c.heroes.length && !(aheadPush && (c.allyHeroes.length >= 1 || u.level >= 10))) {
      const back = pointAt(poly, Math.max(0.05, myProg - 0.08));
      this.goto(back.x, back.z, 3); return;
    }

    // ---- defend own structures ----
    const th = this.threatened(u);
    if (th && hpR > 0.5 && !c.heroes.length && c.creeps.length < 2 && dist(u, th) > 10 && dist(u, th) < 75) { this.goto(th.x + (th.team === 0 ? 4 : -4), th.z + (th.team === 0 ? -4 : 4), 4); return; }

    // ---- fight ----
    const hero = c.heroes.find((h) => !(c.towersInRange.length && c.allyCreeps.length < 2)) || null;
    if (hero && (hpR > 0.42 || hero.hp < hero.maxHp * 0.3) && dist(hero, u) < 11) { this.attack(hero); return; }
    // siege first when our wave outnumbers theirs at an attackable tower
    const tw0 = c.towers.filter((t) => !t.invuln && distToRect(u.x, u.z, t.rect) < 11).sort((p, q) => distToRect(u.x, u.z, p.rect) - distToRect(u.x, u.z, q.rect))[0];
    if (tw0 && hpR > 0.45 && (c.allyCreeps.length >= 2 || (aheadPush && (c.allyCreeps.length >= 1 || c.allyHeroes.length >= 1))) && c.allyCreeps.length + 3 * (c.allyHeroes.length + 1) >= c.creeps.length) { this.attack(tw0); return; }
    if (c.creeps.length) {
      const lh = c.creeps.find((n) => n.hp <= dmg * 1.15 - (n.def.armor || 0) && dist(n, u) < u.def.range + 5);
      const low = [...c.creeps].filter((n) => dist(n, u) < 9.5).sort((p, q) => p.hp - q.hp)[0];
      const t = lh || low || c.creeps[0];
      this.attack(t); return;
    }
    // tower siege (needs creeps or a second hero around)
    const tw = c.towers.filter((t) => !t.invuln).sort((p, q) => distToRect(u.x, u.z, p.rect) - distToRect(u.x, u.z, q.rect))[0];
    const brave = (u.level >= 8 && hpR > 0.75 && c.heroes.length === 0) || (aheadPush && lead >= 2);
    if (tw && (c.allyCreeps.length >= 2 || c.allyHeroes.length >= 1 || brave) && hpR > 0.5) { this.attack(tw); return; }
    // neutral camps: farm when the lane is quiet
    if (this.state === 'farm' && this.farmCamp) {
      const m = this.farmCamp.units.filter((x) => !x.dead).sort((p, q) => dist(p, u) - dist(q, u))[0];
      if (m) { if (dist(m, u) < 14) this.attack(m); else this.goto(m.x, m.z, 3); return; }
    }
    if (this.state === 'lane' && hpR > 0.8 && u.level >= 4 && u.level < 9 && !c.allyCreeps.length && !c.heroes.length && allyFront === null && a.waveT > 14) {
      const camp = this.pickCamp(u);
      if (camp) { this.farmCamp = camp; this.state = 'farm'; return; }
    }
    // advance with the wave, or wait at the first tower
    let dest;
    const pushPt = aheadPush ? this.pushTarget(lane) : null;
    if (allyFront !== null && !(pushPt && a.time > LATE_PUSH)) dest = pointAt(poly, Math.max(0.12, Math.min(0.92, allyFront - 0.02)));
    else {
      const pt = (u.level >= 5 && hpR > 0.7) ? this.pushTarget(lane) : null;
      if (pt) { const pp = progressOn(poly, pt.x, pt.z); dest = pt.tier ? pointAt(poly, Math.max(0.05, Math.min(0.95, pp - (pt.team === 0 ? -0.045 : 0.045)))) : { x: pt.x, z: pt.z }; if (!(pt.tier)) { dest = { x: pt.x + (pt.team === 0 ? 5 : -5), z: pt.z + (pt.team === 0 ? -5 : 5) }; } }
      else if (myProg < 0.22) dest = pointAt(poly, 0.24);
      else { if (u.order.type !== 'idle' && u.order.type !== 'attack') w.setOrder(u, { type: 'idle' }); return; }
    }
    this.goto(dest.x, dest.z, 4);
  }

  // the next enemy structure this hero's team should siege: lowest attackable tower in its lane, else a core tower / the core
  pushTarget(lane0) {
    const w = this.a.w, u = this.s.unit; let best = null, bt = 99;
    for (const b of w.buildings) {
      if (!b.arena || b.dead || b.owner === u.owner || b.invuln) continue;
      if (!(b.lane === (lane0 || this.s.lane) || b.lane === 'core' || b.isCore)) continue;
      const key = b.isCore ? 8 : b.lane === 'core' ? 6 : b.tier;
      if (key < bt) { bt = key; best = b; }
    }
    return best;
  }
  wantsTrip() {
    const s = this.s, want = BOT_BUILDS[s.type], next = want.find((x) => !s.items.includes(x));
    if (!next) return false;
    const full = s.items.indexOf(null) < 0;
    return !full && s.gold >= ARENA_ITEMS[next].price + 120 && s.gold >= 350;
  }
  allyFrontier(poly) {
    const a = this.a, u = this.s.unit; let best = null;
    for (const c of a.creeps) {
      if (c.dead || c.owner !== u.owner || c.arenaCreep.poly !== poly) continue;
      const p = progressOn(poly, c.x, c.z);
      if (best === null || p > best) best = p;
    }
    return best;
  }
  threatened(u) {
    const a = this.a, w = a.w; let best = null, bd = Infinity;
    for (const b of w.buildings) {
      if (!b.arena || b.dead || b.owner !== u.owner) continue;
      if (b.tier !== undefined && b.tier < 2 && b.lane !== this.s.lane) continue;
      let hit = false;
      for (const n of w.unitsNear(b.x, b.z, 12, tmp)) if (!n.dead && n.owner !== u.owner && n.owner !== NEUTRAL) { hit = true; break; }
      if (!hit) continue;
      const d = dist(u, b); if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  pickCamp(u) {
    const a = this.a; let best = null, bd = 40;
    for (const c of a.w.camps) {
      if (c.team !== u.owner || c.units.every((m) => m.dead)) continue;
      const d = Math.hypot(c.x - u.x, c.z - u.z); if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
}
