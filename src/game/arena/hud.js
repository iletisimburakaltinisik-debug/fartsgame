// Arena HUD: gold / level / K-D-LH top bar, hero panel with XP bar and 6 item slots, Q W E R ability bar with
// cooldowns, skill-point buttons, shop panel (B), respawn countdown, scoreboard (Tab). Replaces the RTS HUD in Arena mode.
import { ABILITIES, KEYS, ARENA_ITEMS, SHOP_ORDER, XP_TABLE, MAX_LEVEL, SKILL_MAX, skillReq, itemVisual, itemRarity } from './data.js';
import { RARITY, UNIT_VISUALS } from '../../contracts.js';
import { valueAt, cooldownOf, costOf } from './abilities.js';
import { slotDrag, clockHtml } from '../slotdrag.js';

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
const LANE_NAME = { top: 'Top lane', mid: 'Mid lane', bot: 'Bottom lane' };

export class ArenaHUD {
  constructor(game) {
    this.g = game; this.arena = game.world.arena; this.menu = null; this.slots = []; this.t = 0; this.toastList = []; this.shopOpen = false; this.score = false; this.tipFn = null;
    const $ = (id) => document.getElementById(id);
    this.el = { toasts: $('toasts'), tip: $('tip'), info: $('info'), card: $('card'), sound: $('btn-sound'), menu: $('btn-menu'), top: $('topbar'), hud: $('hud') };
    document.body.classList.add('arena');
    // top bar: resources of the RTS are replaced by gold / level / score
    for (const id of ['r-lumber', 'r-supply']) $(id).parentElement.style.display = 'none';
    $('r-gold').parentElement.dataset.tip = 'Gold|Earned from last hits, kills and passive income. Spend it at the shop (B).';
    this.elGold = $('r-gold'); this.elFaction = $('r-faction'); this.elClock = $('r-clock');
    const stats = document.createElement('div'); stats.className = 'res'; stats.id = 'a-stats'; stats.style.gap = '18px';
    this.el.top.insertBefore(stats, this.el.top.querySelector('.spacer')); this.elStats = stats;
    this.el.sound.textContent = game.sfx.muted ? 'Sound: Off' : 'Sound: On';
    this.el.sound.onclick = () => { const m = game.sfx.toggle(); this.el.sound.textContent = m ? 'Sound: Off' : 'Sound: On'; };
    this.el.menu.onclick = () => game.togglePause();
    this.buildPanels();
    this.buildShop(); this.buildOverlays();
    this.refreshCard(true);
  }
  get slot() { return this.arena.player; }

  // ---------------------------------------------------------------- build
  buildPanels() {
    const slot = this.slot, abil = ABILITIES[slot.type];
    // hero panel
    this.el.info.innerHTML = `<div class="ahero">
      <div class="ahl"><div class="gl big" id="ah-gl"></div><div><div class="nm" id="ah-nm"></div><div class="sub" id="ah-sub"></div></div></div>
      <div class="bar hp"><i id="ah-hp"></i><span id="ah-hpt"></span></div>
      <div class="bar mp"><i id="ah-mp"></i><span id="ah-mpt"></span></div>
      <div class="bar xp"><i id="ah-xp"></i><span id="ah-xpt"></span></div>
      <div class="stats" id="ah-stats"></div></div>
      <div class="inv" id="ah-inv">${[0, 1, 2, 3, 4, 5].map((i) => `<div class="slot empty" data-i="${i}"><span></span><em>${i + 1}</em></div>`).join('')}</div>`;
    const g = (id) => document.getElementById(id);
    this.ah = { gl: g('ah-gl'), nm: g('ah-nm'), sub: g('ah-sub'), hp: g('ah-hp'), hpt: g('ah-hpt'), mp: g('ah-mp'), mpt: g('ah-mpt'), xp: g('ah-xp'), xpt: g('ah-xpt'), stats: g('ah-stats'), inv: g('ah-inv') };
    this.ah.nm.textContent = `${UNIT_VISUALS[slot.type].name}`;
    this.ah.gl.textContent = UNIT_VISUALS[slot.type].name.split(/\s+/).map((x) => x[0]).join('').slice(0, 2);
    this.ah.gl.style.background = '#e0b040';
    this.ah.inv.addEventListener('contextmenu', (e) => e.preventDefault());
    slotDrag(this.ah.inv, game.canvas, {
      has: (i) => !!slot.items[i], glyph: (i) => { const v = itemVisual(slot.items[i]); return [v.glyph, v.color]; },
      click: (i) => { this.useSlot(i); this.tipHide(); },
      drop: (i) => { this.arena.dropFromSlot(slot, i); this.g.sfx.play('ui_place'); this.tipHide(); },
      alt: (i) => { const r = this.arena.sell(slot, i); if (!r.ok && r.msg) this.toast(r.msg); else if (r.ok) this.g.sfx.play('coin'); this.tipHide(); },
    });
    this.ah.inv.addEventListener('mouseover', (e) => { const el = e.target.closest('[data-i]'); if (el && slot.items[+el.dataset.i]) this.tipItem(slot.items[+el.dataset.i], el, 'Click to use. Right-click to sell (near the fountain or shop). Drag out to drop.'); else this.tipHide(); });
    this.ah.inv.addEventListener('mouseleave', () => this.tipHide());
    // ability card
    const card = this.el.card; card.classList.add('acard');
    card.innerHTML = `<div class="arow">${KEYS.map((k) => `<div class="abtn" data-k="${k}"><div class="ag" style="--c:${k === 'R' ? '#ff9a30' : k === 'E' ? '#80c0ff' : '#e0c060'}">${esc(abil[k].name.split(/\s+/).map((x) => x[0]).join('').slice(0, 2))}</div>
        <div class="an">${esc(abil[k].name)}</div><div class="ak">${k}</div><div class="apips"></div><div class="acd"><i></i><b></b></div><div class="alock"></div><button class="aplus" data-p="${k}" title="Learn (Ctrl+${k})">+</button></div>`).join('')}</div>
      <div class="asp" id="a-sp"></div>
      <div class="abar"><button class="tbtn" id="a-shop" title="B">Shop (B)</button><button class="tbtn" id="a-lock" title="Y">Lock cam (Y)</button><button class="tbtn" id="a-hero" title="F1">Hero (F1)</button><button class="tbtn" id="a-score" title="Tab">Scores (Tab)</button></div>`;
    this.abtns = [...card.querySelectorAll('.abtn')];
    for (const b of this.abtns) {
      const k = b.dataset.k;
      b.addEventListener('mousedown', (e) => { if (e.target.closest('.aplus')) return; e.preventDefault(); this.castKey(k); });
      b.addEventListener('mouseenter', () => this.tipAbility(k, b)); b.addEventListener('mouseleave', () => this.tipHide());
    }
    card.querySelectorAll('.aplus').forEach((b) => b.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); this.learn(b.dataset.p); }));
    card.querySelector('#a-shop').onclick = () => this.toggleShop();
    card.querySelector('#a-lock').onclick = () => this.g.toggleCamLock();
    card.querySelector('#a-hero').onclick = () => this.g.selectHero(true);
    card.querySelector('#a-score').onmousedown = () => this.setScore(!this.score);
    this.elSp = card.querySelector('#a-sp'); this.elLock = card.querySelector('#a-lock');
  }
  buildShop() {
    const d = document.createElement('div'); d.id = 'shop'; d.className = 'panel'; d.style.display = 'none';
    d.innerHTML = `<div class="sh-h"><b>Wandering Merchant</b><span id="sh-gold"></span><button class="tbtn" id="sh-x">Close (B)</button></div><div class="sh-note" id="sh-note"></div>
      <div class="sh-grid">${SHOP_ORDER.map((id) => { const v = itemVisual(id), it = ARENA_ITEMS[id]; return `<div class="sh-item r-${itemRarity(id)}" data-id="${id}" style="--c:${hex(v.color)}"><div class="slot"><span>${esc(v.glyph)}</span></div><div class="sh-n">${esc(v.name)}</div><div class="sh-p">${it.price}</div></div>`; }).join('')}</div>`;
    this.el.hud.appendChild(d); this.shop = d;
    d.querySelector('#sh-x').onclick = () => this.toggleShop(false);
    d.addEventListener('mousedown', (e) => {
      const it = e.target.closest('.sh-item'); if (!it) return; e.preventDefault();
      const r = this.arena.buy(this.slot, it.dataset.id);
      if (!r.ok) { this.toast(r.msg); this.g.sfx.play('error'); } else this.g.sfx.play('coin');
    });
    d.addEventListener('mouseover', (e) => { const it = e.target.closest('.sh-item'); if (it) this.tipItem(it.dataset.id, it, `Buy for ${ARENA_ITEMS[it.dataset.id].price} gold.`); else this.tipHide(); });
    d.addEventListener('mouseleave', () => this.tipHide());
    this.shGold = d.querySelector('#sh-gold'); this.shNote = d.querySelector('#sh-note');
  }
  buildOverlays() {
    const r = document.createElement('div'); r.id = 'a-respawn'; r.style.display = 'none'; this.el.hud.appendChild(r); this.respawn = r;
    const s = document.createElement('div'); s.id = 'a-score-panel'; s.className = 'panel'; s.style.display = 'none'; this.el.hud.appendChild(s); this.scorePanel = s;
  }

  // ---------------------------------------------------------------- actions
  toast(text, alert = false) {
    const dup = this.toastList.find((t) => t.d.textContent === text);
    if (dup) { dup.t = 3.5; dup.d.style.opacity = 1; return; }
    const d = document.createElement('div'); d.className = 'toast' + (alert ? ' alert' : ''); d.textContent = text;
    this.el.toasts.appendChild(d); this.toastList.push({ d, t: 3.5 });
    while (this.toastList.length > 5) this.toastList.shift().d.remove();
  }
  learn(key) {
    const a = this.arena, s = this.slot;
    if (!a.learn(s, key)) { const rank = s.skill[key]; this.toast(rank >= SKILL_MAX[key] ? 'Already at maximum rank' : s.points < 1 ? 'No skill points' : `Needs hero level ${skillReq(key, rank + 1)}`); this.g.sfx.play('error'); }
    else this.g.sfx.play('train');
    this.tipHide();
  }
  useSlot(i) {
    const r = this.arena.useItem(this.slot, i);
    if (!r.ok && r.msg) { this.toast(r.msg); this.g.sfx.play('error'); } else if (r.ok) this.g.sfx.play('train');
  }
  castKey(key) {
    const a = this.arena, s = this.slot, d = ABILITIES[s.type][key], g = this.g;
    if (d.target === 'passive') { this.toast(`${d.name}: passive aura (learn with Ctrl+${key})`); return; }
    if (!s.skill[key]) { this.toast('Learn the ability first (Ctrl+' + key + ')'); g.sfx.play('error'); return; }
    if (d.target === 'self') { const r = a.requestCast(s, key); this.report(r); return; }
    // targeted: second press casts at the cursor, first press enters targeting mode
    if (g.input.mode?.type === 'abil' && g.input.mode.key === key) { this.castAtCursor(key); g.input.setMode(null); return; }
    g.input.setMode({ type: 'abil', key });
  }
  castAtCursor(key) {
    const g = this.g, [nx, ny] = [(g.cam.mouse.x / innerWidth) * 2 - 1, -(g.cam.mouse.y / innerHeight) * 2 + 1];
    this.castAt(key, g.input.groundPoint(nx, ny), g.input.pick(nx, ny));
  }
  castAt(key, p, ent) {
    const a = this.arena, s = this.slot, w = this.g.world, d = ABILITIES[s.type][key], me = s.team;
    const tgt = { x: p.x, z: p.z };
    const near = (own) => { let best = null, bd = 3.2; for (const n of w.unitsNear(p.x, p.z, 4, [])) { if (n.dead || n.owner === 2 || (n.owner === me) !== own) continue; const dd = Math.hypot(n.x - p.x, n.z - p.z); if (dd < bd) { bd = dd; best = n; } } return best; };
    if (d.target === 'unit') { tgt.unit = ent && ent.kind === 'unit' && ent.owner !== me ? ent : near(false); if (!tgt.unit) { this.toast('Target an enemy unit'); this.g.sfx.play('error'); return; } }
    else if (d.target === 'ally') tgt.unit = ent && ent.kind === 'unit' && ent.owner === me ? ent : near(true) || s.unit;
    else if (d.target === 'point') { const e2 = ent && ent.kind === 'unit' && ent.owner !== me ? ent : null; if (e2) tgt.unit = e2; }
    this.report(a.requestCast(s, key, tgt));
  }
  report(r) { if (r && !r.ok && r.msg) { this.toast(r.msg); this.g.sfx.play('error'); } else if (r?.ok) this.g.sfx.play('order'); }
  toggleShop(on) {
    this.shopOpen = on === undefined ? !this.shopOpen : on;
    this.shop.style.display = this.shopOpen ? '' : 'none';
    if (!this.shopOpen) this.tipHide();
  }
  setScore(on) { this.score = on; this.scorePanel.style.display = on ? '' : 'none'; if (on) this.renderScore(); }

  // hotkeys (called by Input after camera / mode keys)
  hotkey(up) {
    if (up === 'Q' || up === 'W' || up === 'E' || up === 'R') { this.castKey(up); return true; }
    if (up === 'B') { this.toggleShop(); return true; }
    if (up === 'A') { this.g.input.setMode({ type: 'attackmove' }); return true; }
    if (up === 'S') { const u = this.slot.unit; if (u && !u.dead) this.g.world.orderStop([u]); return true; }
    if (up === 'D') return true;
    return false;
  }
  hasHotkey(l) { return 'QWERBASD'.includes(l); }
  refreshCard() { /* the ability bar is persistent */ }
  setMenu() { /* no menus */ }

  // ---------------------------------------------------------------- tooltips
  tipShow(html, el) {
    const t = this.el.tip; t.innerHTML = html; t.style.display = 'block';
    const r = el.getBoundingClientRect();
    t.style.left = Math.max(4, Math.min(innerWidth - t.offsetWidth - 4, r.left - 40)) + 'px'; t.style.top = Math.max(40, r.top - t.offsetHeight - 8) + 'px';
  }
  tipHide() { this.el.tip.style.display = 'none'; }
  tipItem(id, el, foot) {
    const v = itemVisual(id), it = ARENA_ITEMS[id], rc = RARITY[itemRarity(id)];
    this.tipShow(`<div class="tt" style="color:${hex(rc ? rc.color : v.color)}">${esc(v.name)}</div><div class="tc"><span class="g">${it.price} gold</span> <span class="s">(${itemRarity(id)})</span></div><div class="tl">${esc(it.desc)}</div><div class="tl" style="margin-top:3px;color:#9a8a6a">${esc(foot)}</div>`, el);
  }
  tipAbility(k, el) {
    const s = this.slot, d = ABILITIES[s.type][k], rank = s.skill[k], rr = Math.max(1, rank);
    const lines = [d.desc];
    if (d.target !== 'passive') {
      lines.push(`Mana ${valueAt(d.cost, rr)}   Cooldown ${valueAt(d.cd, rr)}s${d.range ? `   Range ${d.range}` : ''}`);
      if (d.damage) lines.push(`Damage ${valueAt(d.damage, rr)}`);
      if (d.shield) lines.push(`Absorbs ${valueAt(d.shield, rr)} damage`);
      if (d.slow) lines.push(`Slow ${Math.round(valueAt(d.slow, rr) * 100)}%`);
      if (d.atkSpeed) lines.push(`Attack speed +${Math.round(valueAt(d.atkSpeed, rr) * 100)}%`);
      if (d.lifesteal) lines.push(`Lifesteal ${Math.round(valueAt(d.lifesteal, rr) * 100)}%, +${Math.round(valueAt(d.damage, rr) * 100)}% damage`);
    } else {
      lines.push(d.armor ? `+${valueAt(d.armor, rr)} armor` : d.atkSpeed ? `+${Math.round(valueAt(d.atkSpeed, rr) * 100)}% attack speed` : `+${valueAt(d.regen, rr)} HP/s`);
    }
    lines.push(`Rank ${rank}/${SKILL_MAX[k]}${rank < SKILL_MAX[k] ? `. Next rank needs level ${skillReq(k, rank + 1)}` : ''}`);
    this.tipShow(`<div class="tt">${esc(d.name)} (${k})</div>${lines.map((l) => `<div class="tl">${esc(l)}</div>`).join('')}`, el);
  }

  // ---------------------------------------------------------------- per-frame
  renderScore() {
    const a = this.arena, rows = a.scoreboard();
    const team = (t) => rows.filter((r) => r.team === t).map((r) => `<tr class="${r.isPlayer ? 'me' : ''}${r.alive ? '' : ' dead'}"><td>${esc(r.name)}</td><td>${esc(UNIT_VISUALS[r.type].name)}</td><td>${r.level}</td><td>${r.kills}/${r.deaths}/${r.assists}</td><td>${r.lastHits}</td><td>${t === 0 ? r.gold : '?'}</td></tr>`).join('');
    const tw = (t) => this.g.world.buildings.filter((b) => b.arena && b.owner === t && !b.dead && !b.isCore).length;
    this.scorePanel.innerHTML = `<h3>Scoreboard</h3><div class="sub">Time ${mmss(this.g.world.time)} &middot; wave ${a.wave}</div>
      <table><tr class="th"><td colspan="6">Your team &middot; ${a.teamKills[0]} kills &middot; ${tw(0)} towers standing</td></tr><tr class="hd"><td>Hero</td><td>Class</td><td>Lv</td><td>K/D/A</td><td>LH</td><td>Gold</td></tr>${team(0)}
      <tr class="th en"><td colspan="6">Enemy team &middot; ${a.teamKills[1]} kills &middot; ${tw(1)} towers standing</td></tr><tr class="hd"><td>Hero</td><td>Class</td><td>Lv</td><td>K/D/A</td><td>LH</td><td></td></tr>${team(1)}</table>`;
  }
  update(dt) {
    this.t += dt;
    for (const t of this.toastList) { t.t -= dt; if (t.t < 0.6) t.d.style.opacity = Math.max(0, t.t / 0.6); }
    while (this.toastList.length && this.toastList[0].t <= 0) this.toastList.shift().d.remove();
    if (this.t < 0.08) return;
    this.t = 0;
    const g = this.g, a = this.arena, s = this.slot, u = s.unit, w = g.world;
    this.elGold.textContent = Math.floor(s.gold);
    this.elFaction.textContent = LANE_NAME[s.lane] || '';
    const nextWave = Math.max(0, a.waveT);
    const tw = (t) => w.buildings.filter((b) => b.arena && b.owner === t && !b.dead && !b.isCore).length;
    this.elStats.innerHTML = `<span>Level <b>${s.level}</b></span><span>K/D/LH <b>${s.kills}/${s.deaths}/${s.lastHits}</b></span><span>Towers <b style="color:#7ad0ff">${tw(0)}</b>:<b style="color:#ff8a6a">${tw(1)}</b></span><span>Wave ${a.wave} &middot; next <b>${Math.ceil(nextWave)}s</b></span>`;
    this.elClock.innerHTML = clockHtml(g, Math.floor(w.time));
    // hero panel
    const alive = u && !u.dead;
    if (u) {
      const A = this.ah;
      A.sub.textContent = `Level ${s.level}${s.points > 0 ? ` - ${s.points} skill point${s.points > 1 ? 's' : ''}` : ''}`;
      A.hp.style.width = `${Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100))}%`; A.hpt.textContent = `${Math.ceil(Math.max(0, u.hp))} / ${u.maxHp}`;
      A.mp.style.width = `${Math.max(0, Math.min(100, (u.mana / (u.maxMana || 1)) * 100))}%`; A.mpt.textContent = `${Math.floor(u.mana)} / ${u.maxMana}`;
      if (s.level >= MAX_LEVEL) { A.xp.style.width = '100%'; A.xpt.textContent = 'Max level'; }
      else { const lo = XP_TABLE[s.level - 1], hi = XP_TABLE[s.level]; A.xp.style.width = `${((s.xp - lo) / (hi - lo)) * 100}%`; A.xpt.textContent = `XP ${Math.floor(s.xp)} / ${hi}`; }
      const d = u.def;
      A.stats.innerHTML = `Damage <b>${d.damage}</b> &nbsp; Armor <b>${(+d.armor).toFixed(1)}</b> &nbsp; Speed <b>${d.speed}</b> &nbsp; Regen <b>${(u.hpRegen || 1).toFixed(1)}</b><br>${esc(g.arena.nearShop(s) ? 'At the fountain: shop open (B)' : 'Fountain heals and restores mana')}`;
      [...A.inv.children].forEach((el, i) => {
        const id = s.items[i], sig = id || '';
        if (el.dataset.sig === sig) return;
        el.dataset.sig = sig;
        if (!id) { el.className = 'slot empty'; el.style.removeProperty('--c'); el.firstChild.textContent = ''; }
        else { const v = itemVisual(id); el.className = 'slot'; el.style.setProperty('--c', hex(v.color)); el.firstChild.textContent = v.glyph; }
      });
    }
    // abilities
    for (const b of this.abtns) {
      const k = b.dataset.k, d = ABILITIES[s.type][k], rank = s.skill[k], cd = s.cd[k] || 0;
      const total = rank && d.target !== 'passive' ? cooldownOf(s, k) : 1;
      b.classList.toggle('unlearned', !rank);
      b.classList.toggle('nomana', !!rank && d.target !== 'passive' && !!u && u.mana < costOf(s, k));
      b.querySelector('.apips').innerHTML = Array.from({ length: SKILL_MAX[k] }, (_, i) => `<i class="${i < rank ? 'on' : ''}"></i>`).join('');
      const cdi = b.querySelector('.acd i'), cdt = b.querySelector('.acd b');
      cdi.style.height = cd > 0 ? `${Math.min(100, (cd / total) * 100)}%` : '0'; cdt.textContent = cd > 0 ? Math.ceil(cd) : '';
      const plus = b.querySelector('.aplus'); plus.style.display = a.canLearn(s, k) ? '' : 'none';
      b.classList.toggle('active', g.input.mode?.type === 'abil' && g.input.mode.key === k);
    }
    this.elSp.textContent = s.points > 0 ? `${s.points} skill point${s.points > 1 ? 's' : ''}: Ctrl+Q / W / E / R or click +` : '';
    this.elLock.classList.toggle('on', !!g.camLock);
    // respawn
    if (u && u.dead && !w.over) { this.respawn.style.display = ''; this.respawn.innerHTML = `You have fallen<br><b>${Math.ceil(Math.max(0, s.respawnT))}</b><small>Respawn at the fountain</small>`; }
    else this.respawn.style.display = 'none';
    if (this.shopOpen) {
      const near = a.nearShop(s);
      this.shGold.textContent = `${Math.floor(s.gold)} gold`;
      this.shNote.textContent = near ? 'Click an item to buy. Right-click an item in your pack to sell it.' : 'Too far away: return to your fountain or shop to buy and sell.';
      this.shop.classList.toggle('far', !near);
      this.shop.querySelectorAll('.sh-item').forEach((el) => el.classList.toggle('poor', s.gold < ARENA_ITEMS[el.dataset.id].price));
    }
    if (this.score) this.renderScore();
    void alive;
  }
}
