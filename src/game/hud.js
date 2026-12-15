// HUD: resource bar, selection info, command card, tooltips, toasts.
import { UNITS, BUILDINGS, FACTION_TECH, HOTKEYS, SPELLS, SPELL_OF } from './data.js';
import { FACTIONS } from '../contracts.js';

const ROLE_COLOR = { worker: '#8a7a50', melee: '#7a8aa8', ranged: '#6a9a5a', caster: '#9a6ad0', mounted: '#b0703a', hall: '#a08850', barracks: '#8a6a4a', farm: '#8aa050', magic: '#7a5ad0', tower: '#8a8a90' };
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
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
    this.el.sound.onclick = () => { const m = game.sfx.toggle(); this.el.sound.textContent = m ? 'Sound: Off' : 'Sound: On'; };
    this.el.menu.onclick = () => game.togglePause();
    this.el.card.addEventListener('mouseleave', () => { this.el.tip.style.display = 'none'; });
    this.el.info.addEventListener('click', (e) => {
      const q = e.target.closest('[data-q]'), s = e.target.closest('[data-s]');
      if (q) { const b = game.sel[0]; if (b?.kind === 'building') { game.world.cancelTrain(b, +q.dataset.q); game.sfx.play('order'); } }
      else if (s) { const u = game.world.units.find((x) => x.id === +s.dataset.s); if (u && !u.dead) game.setSel(e.shiftKey ? game.sel.filter((x) => x !== u) : [u]); }
    });
    this.refreshCard(true);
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
        slots[5] = { label: s.name, glyph: glyph(s.name), key: s.hotkey, enabled: ready, color: '#9a6ad0', tip: { title: `${s.name} (${s.hotkey})`, cost: `<span class="m">${s.cost} mana</span>`, lines: [s.desc, `Range ${s.range}  Cooldown ${s.cooldown}s`] }, run: () => { if (!ready) { g.msg(casters.some((u) => u.mana < s.cost) ? 'Not enough mana' : 'Spell is not ready'); g.sfx.play('error'); return; } g.input.setMode({ type: 'spell', spell: s.id }); } };
      }
      return slots;
    }
    if (first.kind === 'building') {
      const b = first;
      if (!b.built) { slots[11] = { label: 'Cancel', glyph: 'X', key: 'Del', keyName: 'Delete', enabled: true, color: '#a04030', tip: { title: 'Cancel construction (Del)', lines: ['Refunds 75% of the cost.'] }, run: () => { w.cancelBuilding(b); g.setSel([]); } }; return slots; }
      b.def.trains.forEach((t, i) => {
        const d = UNITS[t], key = HOTKEYS[d.role];
        const ok = w.canAfford(p, d.cost) && p.supplyUsed + d.supply <= p.supplyCap && b.queue.length < 5;
        slots[i] = {
          label: d.name, glyph: glyph(d.name), key, enabled: ok, color: ROLE_COLOR[d.role],
          tip: { title: `${d.name} (${key})`, cost: this.cost(d.cost, d.supply), lines: [`HP ${d.hp}  Armor ${d.armor}`, d.projectile || d.range > 2 ? `Ranged ${d.damage} dmg, range ${d.range}` : `Damage ${d.damage}`, d.mana ? `Casts ${SPELLS[SPELL_OF[t]].name}` : '', `Train time ${d.time}s`] },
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
    if (!sel.length) return '<div class="hint">Select units or buildings.<br>Left-drag: box select. Right-click: order.</div>';
    const bar = (cls, v, m, label) => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, (v / m) * 100)).toFixed(1)}%"></i><span>${label}</span></div>`;
    if (sel.length > 1) {
      return `<div class="multi">${sel.slice(0, 28).map((u) => `<div class="tile" data-s="${u.id}" title="${esc(u.def.name)}"><div class="gl" style="background:${ROLE_COLOR[u.def.role] || '#777'}">${esc(glyph(u.def.name))}</div><i style="width:${(u.hp / u.maxHp) * 100}%"></i></div>`).join('')}</div><div class="count">${sel.length} units selected</div>`;
    }
    const e = sel[0];
    if (e.kind === 'tree') return `<div class="nm">Pine Tree</div><div class="sub">Lumber remaining: ${e.amount}</div>`;
    if (e.kind === 'mine') return `<div class="nm">Gold Mine</div><div class="sub">Gold remaining: ${e.amount}</div>`;
    const def = e.def, own = e.owner === g.me;
    const fac = FACTIONS[def.faction].name;
    let h = `<div class="head"><div class="gl big" style="background:${ROLE_COLOR[def.role] || '#777'}">${esc(glyph(def.name))}</div><div><div class="nm">${esc(def.name)}</div><div class="sub">${esc(fac)}${own ? '' : ' (enemy)'}</div></div></div>`;
    h += bar('hp', e.hp, e.maxHp, `${Math.ceil(e.hp)} / ${e.maxHp}`);
    if (e.maxMana) h += bar('mp', e.mana, e.maxMana, `${Math.floor(e.mana)} / ${e.maxMana}`);
    if (e.kind === 'unit') h += `<div class="stats">Damage <b>${def.damage}</b> &nbsp; Armor <b>${def.armor}</b> &nbsp; Range <b>${def.range >= 2 ? def.range : 'melee'}</b> &nbsp; Speed <b>${def.speed}</b>${e.carry ? ` &nbsp; Carrying <b>${e.carry.n} ${e.carry.type}</b>` : ''}</div>`;
    else {
      h += `<div class="stats">Armor <b>${def.armor}</b>${def.supply ? ` &nbsp; Supply <b>+${def.supply}</b>` : ''}${def.attack ? ` &nbsp; Damage <b>${def.attack.damage}</b>` : ''}</div>`;
      if (!e.built) h += bar('pg', e.progress, 1, `Building ${Math.floor(e.progress * 100)}%`);
      else if (own && e.queue.length) {
        h += '<div class="queue">' + e.queue.map((q, i) => `<div class="qs" data-q="${i}" title="Click to cancel"><div class="gl" style="background:${ROLE_COLOR[UNITS[q.type].role]}">${esc(glyph(UNITS[q.type].name))}</div>${i === 0 ? `<i style="width:${Math.min(100, (q.t / UNITS[q.type].time) * 100)}%"></i>` : ''}</div>`).join('') + '</div>';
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
    const s = Math.floor(g.world.time); this.el.clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const h = this.infoHtml();
    if (h !== this.infoSig) { this.infoSig = h; this.el.info.innerHTML = h; }
    this.refreshCard(false);
  }
}
