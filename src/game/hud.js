// HUD: resource bar, selection info, command card, tooltips, toasts.
import { UNITS, BUILDINGS, FACTION_TECH, HOTKEYS, SPELLS, SPELL_OF } from './data.js';
import { FACTIONS, RARITY } from '../contracts.js';
import { AURAS, HERO_LEVELS, itemVis, itemDesc, itemRarityOf, ITEMS } from './data.js';
import { slotDrag, clockHtml } from './slotdrag.js';
import { heroTrainInfo, abilityLevel } from './heroes.js';

const ROLE_COLOR = { worker: '#8a7a50', melee: '#7a8aa8', ranged: '#6a9a5a', caster: '#9a6ad0', mounted: '#b0703a', hero: '#e0b040', creep: '#c87a30', hall: '#a08850', barracks: '#8a6a4a', farm: '#8aa050', magic: '#7a5ad0', tower: '#8a8a90' };
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const glyph = (name) => { const p = name.split(/\s+/); return (p.length > 1 ? p.map((w) => w[0]).join('') : name.slice(0, 2)).slice(0, 2); };

export class HUD {
  constructor(game) {
    this.g = game; this.menu = null; this.slots = new Array(12).fill(null); this.cardSig = '';
    this.el = {
      gold: document.getElementById('r-gold'), lumber: document.getElementById('r-lumber'), supply: document.getElementById('r-supply'), clock: document.getElementById('r-clock'),
      info: document.getElementById('info'), card: document.getElementById('card'), toasts: document.getElementById('toasts'), tip: document.getElementById('tip'),
      sound: document.getElementById('btn-sound'), menu: document.getElementById('btn-menu'), faction: document.getElementById('r-faction'),
    };
    this.t = 0; this.infoSig = ''; this.toastList = [];
    this.el.faction.textContent = FACTIONS[game.world.players[game.me].faction].name;
    this.el.sound.textContent = game.sfx.muted ? 'Sound: Off' : 'Sound: On';
    this.el.sound.onclick = () => { const m = game.sfx.toggle(); this.el.sound.textContent = m ? 'Sound: Off' : 'Sound: On'; };
    this.el.menu.onclick = () => game.togglePause();
    this.el.idle = document.getElementById('btn-idle');
    if (this.el.idle) this.el.idle.onclick = () => game.selectIdleWorker();
    this.el.card.addEventListener('mouseleave', () => { this.el.tip.style.display = 'none'; });
    this.el.info.addEventListener('click', (e) => {
      const q = e.target.closest('[data-q]'), s = e.target.closest('[data-s]');
      if (q) { const b = game.sel[0]; if (b?.kind === 'building') { game.world.cancelTrain(b, +q.dataset.q); game.sfx.play('order'); } }
      else if (s) { const u = game.world.units.find((x) => x.id === +s.dataset.s); if (u && !u.dead) game.setSel(e.shiftKey ? game.sel.filter((x) => x !== u) : [u]); }
    });
    // inventory: left click uses, right click / shift drops, dragging a slot out onto the terrain drops it at the hero's feet
    const info = this.el.info;
    info.addEventListener('contextmenu', (e) => e.preventDefault());
    const hero = () => { const h = game.sel[0]; return h?.isHero && h.owner === game.me ? h : null; };
    slotDrag(info, game.canvas, {
      has: (i) => !!hero()?.inv[i], glyph: (i) => { const v = itemVis(hero().inv[i]); return [v.glyph, v.color]; },
      click: (i) => { const h = hero(); if (h) this.slotAction(h, i, false); },
      drop: (i) => { const h = hero(); if (h) this.slotAction(h, i, true); },
      alt: (i) => { const h = hero(); if (h) this.slotAction(h, i, true); },
    });
    info.addEventListener('mouseover', (e) => { const el = e.target.closest('[data-i]'); this.tipSlot = el ? +el.dataset.i : null; if (el) this.showItemTip(el); else this.el.tip.style.display = 'none'; });
    info.addEventListener('mouseleave', () => { this.tipSlot = null; this.el.tip.style.display = 'none'; });
    this.refreshCard(true);
  }

  slotAction(h, i, drop) {
    const g = this.g, w = g.world, id = h.inv[i];
    if (!id) return;
    if (drop) { w.dropFromSlot(h, i); g.sfx.play('ui_place'); }
    else { const r = w.useItem(h, i); if (!r.ok && r.msg) { g.msg(r.msg); g.sfx.play('error'); } else if (r.ok) g.sfx.play('train'); }
    this.tipSlot = null; this.el.tip.style.display = 'none'; this.infoSig = '';
  }
  showItemTip(el) {
    const h = this.g.sel[0]; if (!h?.inv) return;
    const id = h.inv[+el.dataset.i], t = this.el.tip;
    if (!id) { t.style.display = 'none'; return; }
    const v = itemVis(id), ra = itemRarityOf(id);
    t.innerHTML = `<div class="tt" style="color:${hex(RARITY[ra].color)}">${esc(v.name)}</div><div class="tl" style="color:${hex(RARITY[ra].color)}">${ra[0].toUpperCase() + ra.slice(1)}</div><div class="tl">${esc(itemDesc(id))}</div><div class="tl" style="margin-top:3px;color:#9a8a6a">${ITEMS[id]?.use ? 'Click to use. ' : ''}Right-click or drag out to drop. Alt+${+el.dataset.i + 1}</div>`;
    t.style.display = 'block';
    const r = el.getBoundingClientRect();
    t.style.left = Math.max(4, Math.min(innerWidth - t.offsetWidth - 4, r.left - 40)) + 'px'; t.style.top = r.top - t.offsetHeight - 8 + 'px';
  }

  setMenu(m) { if (this.menu !== m) { this.menu = m; this.refreshCard(true); } }
  toast(text, alert = false) {
    const dup = this.toastList.find((t) => t.d.textContent === text);
    if (dup) { dup.t = 3.5; dup.d.style.opacity = 1; return; }
    const d = document.createElement('div'); d.className = 'toast' + (alert ? ' alert' : ''); d.textContent = text;
    this.el.toasts.appendChild(d);
    this.toastList.push({ d, t: 3.5 });
    while (this.toastList.length > 5) this.toastList.shift().d.remove();
  }

  // ---- command card ----
  cost(c, supply) { return `${c.gold ? `<span class="g">${c.gold} gold</span> ` : ''}${c.lumber ? `<span class="l">${c.lumber} lumber</span> ` : ''}${supply ? `<span class="s">${supply} supply</span>` : ''}`; }
  buildCard() {
    const g = this.g, w = g.world, p = w.players[g.me], tech = FACTION_TECH[p.faction], sel = g.sel;
    const slots = new Array(12).fill(null);
    const first = sel[0];
    if (!first || first.owner !== g.me || first.kind === 'tree' || first.kind === 'mine') return slots;
    const orderBtn = (i, label, key, title, desc, run) => { slots[i] = { label, glyph: label.slice(0, 2), key, enabled: true, color: '#8a7a50', tip: { title: `${title} (${key})`, lines: [desc] }, run }; };
    if (first.kind === 'unit') {
      if (this.menu === 'build') {
        tech.buildable.forEach((t, i) => {
          const d = BUILDINGS[t], key = HOTKEYS[d.role];
          const ok = w.canAfford(p, d.cost);
          slots[i] = {
            label: d.name, glyph: glyph(d.name), key, enabled: ok, color: ROLE_COLOR[d.role],
            tip: { title: `${d.name} (${key})`, cost: this.cost(d.cost, 0), lines: [`HP ${d.hp}  Armor ${d.armor}`, d.supply ? `Provides ${d.supply} supply` : '', d.trains.length ? 'Trains: ' + d.trains.map((u) => UNITS[u].name).join(', ') : '', d.attack ? `Attack ${d.attack.damage}  Range ${d.attack.range}` : '', `Build time ${d.time}s`] },
            run: () => { if (!w.canAfford(p, d.cost)) { g.msg(p.gold < d.cost.gold ? 'Not enough gold' : 'Not enough lumber'); g.sfx.play('error'); return; } g.input.setMode({ type: 'build', buildType: t }); this.menu = null; },
          };
        });
        orderBtn(11, 'Cancel', 'Esc', 'Cancel', 'Back to the command card.', () => this.setMenu(null));
        slots[11].keyName = 'Escape';
        return slots;
      }
      const units = sel.filter((s) => s.kind === 'unit');
      orderBtn(0, 'Move', 'M', 'Move', 'Move to a location. Then left-click the ground.', () => g.input.setMode({ type: 'move' }));
      orderBtn(1, 'Stop', 'S', 'Stop', 'Halt all orders.', () => { w.orderStop(units); g.sfx.play('order'); });
      orderBtn(2, 'Attack', 'A', 'Attack', 'Attack-move: fight anything met on the way. Then left-click.', () => g.input.setMode({ type: 'attackmove' }));
      orderBtn(6, 'Hold', 'H', 'Hold position', 'Stand still and fight only what comes into range.', () => { w.orderHold(units); g.sfx.play('order'); });
      if (units.some((u) => u.def.worker)) {
        slots[3] = { label: 'Build', glyph: 'Bd', key: 'B', enabled: true, color: '#a08850', tip: { title: 'Build structure (B)', lines: ['Opens the construction menu.'] }, run: () => this.setMenu('build') };
        const wk = units.filter((u) => u.def.worker);
        slots[4] = { label: 'Repair', glyph: 'Rp', key: 'R', enabled: true, color: '#8a7a50', tip: { title: 'Help build (R)', lines: ['Right-click an unfinished building to help construct it.'] }, run: () => g.msg('Right-click an unfinished building') };
        void wk;
      }
      const casters = units.filter((u) => SPELL_OF[u.type]);
      if (casters.length) {
        const s = SPELLS[SPELL_OF[casters[0].type]];
        const ready = casters.some((u) => u.mana >= s.cost && u.spellCd <= 0);
        slots[5] = { label: s.name, glyph: glyph(s.name), key: s.hotkey, enabled: ready, color: '#9a6ad0', tip: { title: `${s.name} (${s.hotkey})`, cost: `<span class="m">${s.cost} mana</span>`, lines: [s.desc, `Range ${s.range}  Cooldown ${s.cooldown}s`] }, run: () => { if (!ready) { g.msg(casters.some((u) => u.mana < s.cost) ? 'Not enough mana' : 'Spell is not ready'); g.sfx.play('error'); return; } if (s.target === 'self') { const c = casters.find((u) => u.mana >= s.cost && u.spellCd <= 0); w.orderCast([c], s.id, c.x, c.z, null); g.sfx.play('order'); } else g.input.setMode({ type: 'spell', spell: s.id }); } };
      }
      return slots;
    }
    if (first.kind === 'building') {
      const b = first;
      if (!b.built) { slots[11] = { label: 'Cancel', glyph: 'X', key: 'Del', keyName: 'Delete', enabled: true, color: '#a04030', tip: { title: 'Cancel construction (Del)', lines: ['Refunds 75% of the cost.'] }, run: () => { w.cancelBuilding(b); g.setSel([]); } }; return slots; }
      b.def.trains.forEach((t, i) => {
        const d = UNITS[t], key = HOTKEYS[d.role];
        const hi = d.hero ? heroTrainInfo(w, b.owner, t) : null;
        const cost = hi ? hi.cost : d.cost;
        const ok = w.canAfford(p, cost) && p.supplyUsed + d.supply <= p.supplyCap && b.queue.length < 5 && !(hi && hi.blocked);
        const hs = hi ? (hi.alive ? 'Hero is alive' : hi.queued ? 'Hero is in training' : hi.revive ? `Revive (level ${hi.level}, ${hi.time}s)` : '') : '';
        slots[i] = {
          label: hi?.revive ? 'Revive' : d.name, glyph: glyph(d.name), key, enabled: ok, color: ROLE_COLOR[d.role],
          tip: { title: `${hi?.revive ? 'Revive ' : ''}${d.name} (${key})`, cost: this.cost(cost, d.supply), lines: [hs, d.hero ? `A unique hero: levels 1-5, ${SPELLS[SPELL_OF[t]].name}, ${AURAS[t].name}, 6 item slots.` : '',`HP ${d.hp}  Armor ${d.armor}`, d.projectile || d.range > 2 ? `Ranged ${d.damage} dmg, range ${d.range}` : `Damage ${d.damage}`, d.mana ? `Casts ${SPELLS[SPELL_OF[t]].name}` : '', `Train time ${hi ? hi.time : d.time}s`] },
          run: () => { const r = w.train(b, t); if (!r.ok) { g.msg(r.msg); g.sfx.play('error'); } else g.sfx.play('order'); },
        };
      });
      slots[10] = { label: 'Rally', glyph: 'Ry', key: '', enabled: false, color: '#6a6a50', tip: { title: 'Rally point', lines: ['Right-click the ground (or a mine / tree) to set where new units go.'] }, run: () => {} };
      if (!b.def.trains.length) slots[10] = null;
    }
    return slots;
  }

  refreshCard(force) {
    const slots = this.buildCard();
    const sig = JSON.stringify(slots.map((s) => s && [s.label, s.enabled, s.key])) + this.menu + this.g.input?.mode?.type;
    if (!force && sig === this.cardSig) return;
    this.cardSig = sig; this.slots = slots;
    const card = this.el.card; card.innerHTML = '';
    slots.forEach((s, i) => {
      const d = document.createElement('div');
      d.className = 'cbtn' + (s ? (s.enabled ? '' : ' off') : ' empty');
      if (s) {
        d.innerHTML = `<div class="gl" style="background:${s.color}">${esc(s.glyph)}</div><div class="nm">${esc(s.label)}</div>${s.key ? `<div class="hk">${esc(s.key)}</div>` : ''}`;
        d.onclick = () => { s.run(); this.refreshCard(true); };
        d.onmouseenter = () => this.showTip(s, d);
        d.onmouseleave = () => { this.el.tip.style.display = 'none'; };
      }
      card.appendChild(d);
    });
  }
  showTip(s, d) {
    const t = this.el.tip, tip = s.tip;
    t.innerHTML = `<div class="tt">${esc(tip.title)}</div>${tip.cost ? `<div class="tc">${tip.cost}</div>` : ''}${tip.lines.filter(Boolean).map((l) => `<div class="tl">${esc(l)}</div>`).join('')}`;
    t.style.display = 'block';
    const r = d.getBoundingClientRect();
    t.style.left = Math.max(4, Math.min(innerWidth - t.offsetWidth - 4, r.left - 40)) + 'px'; t.style.top = r.top - t.offsetHeight - 8 + 'px';
  }
  hotkey(up) {
    for (const s of this.slots) {
      if (!s) continue;
      if ((s.key && s.key.toUpperCase() === up) || (s.keyName && s.keyName === up) || (up === 'Backspace' && s.keyName === 'Delete')) { s.run(); this.refreshCard(true); return true; }
    }
    return false;
  }
  hasHotkey(l) { return this.slots.some((s) => s && s.key && s.key.toUpperCase() === l); }

  // ---- info panel ----
  infoHtml() {
    const g = this.g, w = g.world, sel = g.sel;
    if (!sel.length) return '<div class="hint"><div class="ht">Nothing selected</div>Left-drag: box select<br>Double-click: select same type<br>Right-click: move / attack / gather<br>Space: jump to base</div>';
    const bar = (cls, v, m, label) => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, (v / m) * 100)).toFixed(1)}%"></i><span>${label}</span></div>`;
    if (sel.length > 1) {
      return `<div class="multi">${sel.slice(0, 28).map((u) => `<div class="tile" data-s="${u.id}" title="${esc(u.def.name)}"><div class="gl" style="background:${ROLE_COLOR[u.def.role] || '#777'}">${esc(glyph(u.def.name))}</div><i style="width:${(u.hp / u.maxHp) * 100}%"></i></div>`).join('')}</div><div class="count">${sel.length} units selected</div>`;
    }
    const e = sel[0];
    if (e.kind === 'tree') return `<div class="nm">Pine Tree</div><div class="sub">Lumber remaining: ${e.amount}</div>`;
    if (e.kind === 'item') { const v = itemVis(e.itemId), rc = hex(RARITY[e.rarity || 'common'].color); return `<div class="head"><div class="slot" style="--c:${rc};width:54px;height:54px"><span>${esc(v.glyph)}</span></div><div><div class="nm" style="color:${rc}">${esc(v.name)}</div><div class="sub">${esc(e.rarity || 'common')} &middot; ${esc(itemDesc(e.itemId))}</div></div></div><div class="stats">Right-click with a hero selected to pick it up.</div>`; }
    if (e.kind === 'mine') return `<div class="nm">Gold Mine</div><div class="sub">Gold remaining: ${e.amount}</div>`;
    const def = e.def, own = e.owner === g.me;
    const fac = FACTIONS[def.faction].name;
    let h = `<div class="head"><div class="gl big" style="background:${ROLE_COLOR[def.role] || '#777'}">${esc(glyph(def.name))}</div><div><div class="nm">${esc(def.name)}</div><div class="sub">${esc(fac)}${own ? '' : ' (enemy)'}</div></div></div>`;
    const hero = e.kind === 'unit' && e.isHero;
    if (hero) h = `<div class="hero"><div class="hl">` + h.replace('<div class="sub">', `<div class="sub">Level ${e.level} &middot; `);
    h += bar('hp', e.hp, e.maxHp, `${Math.ceil(e.hp)} / ${e.maxHp}`);
    if (e.maxMana) h += bar('mp', e.mana, e.maxMana, `${Math.floor(e.mana)} / ${e.maxMana}`);
    if (hero) h += e.level >= 5 ? bar('xp', 1, 1, 'Max level') : bar('xp', e.xp - HERO_LEVELS[e.level - 1], HERO_LEVELS[e.level] - HERO_LEVELS[e.level - 1], `XP ${Math.floor(e.xp)} / ${HERO_LEVELS[e.level]}`);
    if (e.kind === 'unit') h += `<div class="stats">Damage <b>${def.damage}</b> &nbsp; Armor <b>${def.armor}</b> &nbsp; Range <b>${def.range >= 2 ? def.range : 'melee'}</b> &nbsp; Speed <b>${def.speed}</b>${e.carry ? ` &nbsp; Carrying <b>${e.carry.n} ${e.carry.type}</b>` : ''}</div>`;
    if (hero) {
      h += `<div class="stats aura">${esc(AURAS[e.type].name)}: ${esc(AURAS[e.type].desc)}</div></div>`;
      if (own) h += '<div class="inv">' + e.inv.map((id, i) => id ? `<div class="slot" data-i="${i}" style="--c:${hex(RARITY[itemRarityOf(id)].color)}"><span>${esc(itemVis(id).glyph)}</span><em>${i + 1}</em></div>` : `<div class="slot empty" data-i="${i}"><em>${i + 1}</em></div>`).join('') + '</div>';
      h += '</div>';
    } else if (e.kind !== 'unit') {
      h += `<div class="stats">Armor <b>${def.armor}</b>${def.supply ? ` &nbsp; Supply <b>+${def.supply}</b>` : ''}${def.attack ? ` &nbsp; Damage <b>${def.attack.damage}</b>` : ''}</div>`;
      if (!e.built) h += bar('pg', e.progress, 1, `Building ${Math.floor(e.progress * 100)}%`);
      else if (own && e.queue.length) {
        h += '<div class="queue">' + e.queue.map((q, i) => `<div class="qs" data-q="${i}" title="Click to cancel"><div class="gl" style="background:${ROLE_COLOR[UNITS[q.type].role]}">${esc(glyph(UNITS[q.type].name))}</div>${i === 0 ? `<i style="width:${Math.min(100, (q.t / (q.time ?? UNITS[q.type].time)) * 100)}%"></i>` : ''}</div>`).join('') + '</div>';
        h += `<div class="stats">Training ${esc(UNITS[e.queue[0].type].name)}</div>`;
      }
    }
    return h;
  }

  update(dt) {
    this.t += dt;
    for (const t of this.toastList) { t.t -= dt; if (t.t < 0.6) t.d.style.opacity = Math.max(0, t.t / 0.6); }
    while (this.toastList.length && this.toastList[0].t <= 0) this.toastList.shift().d.remove();
    if (this.t < 0.1) return;
    this.t = 0;
    const g = this.g, p = g.world.players[g.me];
    this.el.gold.textContent = Math.floor(p.gold); this.el.lumber.textContent = Math.floor(p.lumber);
    this.el.supply.textContent = `${p.supplyUsed} / ${p.supplyCap}`;
    this.el.supply.parentElement.classList.toggle('warn', p.supplyUsed >= p.supplyCap);
    if (this.el.idle) { const n = g.world.idleWorkers(g.me).length; this.el.idle.style.display = n ? '' : 'none'; if (n !== this.idleN) { this.idleN = n; this.el.idle.textContent = `Idle workers: ${n} (.)`; } }
    const s = Math.floor(g.world.time); this.el.clock.innerHTML = clockHtml(g, s);
    const h = this.infoHtml();
    if (h !== this.infoSig) {
      this.infoSig = h; this.el.info.innerHTML = h;
      if (this.tipSlot != null) { const el = this.el.info.querySelector(`[data-i="${this.tipSlot}"]`); if (el) this.showItemTip(el); }
    }
    this.refreshCard(false);
  }
}
