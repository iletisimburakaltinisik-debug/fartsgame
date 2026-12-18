// Menus: title, skirmish / arena setup, settings, credits, pause, end screen. Plain DOM; styles in menu.css.
// Keyboard: arrows move focus, Enter activates, Esc goes back / resumes (see ui/nav.js). The 3D backdrop and the card portraits come
// from ui/backdrop.js (one WebGL renderer, disposed before a match starts).
import { FACTIONS, UNIT_VISUALS } from '../contracts.js';
import { ABILITIES } from './arena/data.js';
import { MenuNav } from './ui/nav.js';
import { mountSettings } from './ui/settingsPanel.js';
import { loadSetup, saveSetup } from './ui/store.js';
import { MenuBackdrop, ACCENT } from './ui/backdrop.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
const REALMS = ['human', 'orc', 'undead'];
const REALM = {
  human: { name: 'Human Kingdom', blurb: 'Disciplined knights, longbowmen and battle mages. Sturdy armour and stone keeps.', tags: ['Balanced', 'Strong defence', 'Mages'] },
  orc: { name: 'Orc Clans', blurb: 'Brutal axemen, spear throwers and storm shamans. Fast wolf riders and raw strength.', tags: ['Aggressive', 'Fast riders', 'Shamans'] },
  undead: { name: 'Undead Legion', blurb: 'Cheap skeleton hordes, bone archers and necromancers who raise the fallen.', tags: ['Swarm', 'Cheap units', 'Raise the dead'] },
};
const HERO = {
  human_hero: { role: 'Guardian', blurb: 'A plated champion who shields allies and stuns whole groups. Steady and protective.' },
  orc_hero: { role: 'Berserker', blurb: 'A huge warlord who hurls enemies back, rallies the pack and grows in fury.' },
  undead_hero: { role: 'Soul reaper', blurb: 'A skeletal king who drains life, freezes the ground and unleashes bone storms.' },
};
const KEY_COLOR = { Q: '#e0c060', W: '#6aa8ff', E: '#7ad08a', R: '#ff9a30' };
const TEAM_DESC = { '1v1': 'Duel in the mid lane.', '2v2': 'Two lanes, one bot ally.', '3v3': 'All three lanes, two bot allies.' };

// the URL that restarts the current match (debug params such as ?quality= stay, ?seconds= is dropped)
export function matchUrl(game, world) {
  const q = new URLSearchParams(location.search), arena = world.arena;
  for (const k of ['seconds', 'auto', 'arena', 'hero', 'teams', 'enemy']) q.delete(k);
  if (arena) { q.set('arena', '1'); q.set('hero', arena.player.type); q.set('teams', `${arena.size}v${arena.size}`); q.set('enemy', world.players[1].faction); }
  else q.set('auto', `${world.players[0].faction},${world.players[1].faction}`);
  if (game?.opts?.seed) q.set('seed', String(game.opts.seed));
  return location.pathname + '?' + q.toString();
}

export class Overlay {
  constructor() {
    this.root = document.getElementById('overlay'); this.sfx = null; this.game = null; this.backdrop = null; this.cfg = loadSetup(); this.waiting = [];
    this.nav = new MenuNav();
  }
  hide() { this.root.className = ''; this.root.innerHTML = ''; this.nav.clear(); }
  screen(cls, html, back, focus = true) {
    const r = this.root; r.className = 'show ' + cls; r.innerHTML = `<div class="scr" data-scr="${cls}">${html}</div>`;
    const el = r.firstChild; this.nav.set(el, back, focus); return el;
  }
  click(name) { this.sfx?.play(name || 'select'); }

  // ---------------------------------------------------------------- 3D backdrop + portraits
  /** call once the models are loaded: creates the backdrop renderer, starts it, then fills portraits */
  async startBackdrop() {
    if (this.backdrop || this.backdropFailed || this.noBackdrop) return;
    try { const b = this.backdrop = new MenuBackdrop(); b.start(); requestAnimationFrame(() => b.canvas.classList.add('on')); }
    catch (e) { console.warn('[menu] 3D backdrop unavailable', e); this.backdrop?.dispose(); this.backdrop = null; this.backdropFailed = true; return; }
    const w = this.waiting; this.waiting = []; w.forEach((f) => f());
  }
  /** drops the backdrop renderer (call before the match creates its own renderer) */
  disposeBackdrop() { this.noBackdrop = true; this.backdrop?.dispose(); this.backdrop = null; this.waiting = []; }
  fillPortraits(root) {
    const imgs = [...root.querySelectorAll('img[data-pf]')]; if (!imgs.length) return;
    if (!this.backdrop) { if (!this.backdropFailed && !this.noBackdrop) this.waiting.push(() => this.fillPortraits(root)); return; }
    const next = () => {
      const img = imgs.shift(); if (!img || !this.backdrop || !root.isConnected) return;
      try { img.src = this.backdrop.portrait(img.dataset.pf, img.dataset.pk); img.classList.add('on'); } catch (e) { console.warn('[menu] portrait failed', e); }
      setTimeout(next, 0);
    };
    setTimeout(next, 0);
  }
  /** idle-time prewarm so the setup screens open with portraits ready */
  prewarmPortraits() {
    const jobs = [['human', 'army'], ['orc', 'army'], ['undead', 'army'], ['human', 'hero'], ['orc', 'hero'], ['undead', 'hero']];
    const go = () => { const j = jobs.shift(); if (!j || !this.backdrop) return; try { this.backdrop.portrait(j[0], j[1]); } catch { return; } setTimeout(go, 30); };
    const start = () => setTimeout(go, 400);
    if (this.backdrop) start(); else if (!this.backdropFailed) this.waiting.push(start);
  }

  // ---------------------------------------------------------------- shared widgets
  volumesPanel(host, game, onBack, startTab) {
    mountSettings(host, { game, sfx: this.sfx, onChange: () => {} }, startTab);
  }

  // ---------------------------------------------------------------- title
  showTitle(onStart) {
    this.onStart = onStart; this.cfg = loadSetup();
    const el = this.screen('title', `<div class="brand"><div class="logo">Bannerfall</div><div class="tagline">Wars of the Three Realms</div></div>
      <nav class="mainmenu" aria-label="Main menu">
        <button class="mbtn primary" data-act="rts" data-default><b>Play Skirmish</b><small>Build a base, raise an army, destroy the enemy</small><kbd>1</kbd></button>
        <button class="mbtn primary" data-act="arena"><b>Play Arena</b><small>One hero, three lanes, towers and creep waves</small><kbd>2</kbd></button>
        <button class="mbtn" data-act="settings"><b>Settings</b><kbd>3</kbd></button>
        <button class="mbtn" data-act="credits"><b>Credits</b><kbd>4</kbd></button>
      </nav><div class="keyhint"><kbd>&uarr;</kbd><kbd>&darr;</kbd> select <kbd>Enter</kbd> confirm <kbd>Esc</kbd> back</div>`, null);
    const go = (a) => { this.click(); if (a === 'rts' || a === 'arena') this.showSetup(a); else if (a === 'settings') this.showSettingsScreen(); else this.showCredits(); };
    el.querySelectorAll('.mbtn').forEach((b) => { b.onclick = () => go(b.dataset.act); });
    el.onkeydown = (e) => { const i = '1234'.indexOf(e.key); if (i >= 0) go(['rts', 'arena', 'settings', 'credits'][i]); };
    this.prewarmPortraits();
  }
  showSettingsScreen() {
    const el = this.screen('page', `<div class="pwrap"><header class="shead"><button class="btn ghost back" data-default>&larr; Back</button><h2>Settings</h2></header><div class="card settings" id="sp"></div></div>`, () => this.showTitle(this.onStart));
    el.querySelector('.back').onclick = () => this.showTitle(this.onStart);
    this.volumesPanel(el.querySelector('#sp'), null, null);
  }
  showCredits() {
    const el = this.screen('page', `<div class="pwrap"><header class="shead"><button class="btn ghost back" data-default>&larr; Back</button><h2>Credits</h2></header>
      <div class="card credits"><h4>Bannerfall</h4><p>An original high-fantasy real-time strategy game: Skirmish and Arena.</p>
      <h4>Technology</h4><p>Three.js rendering, Rapier physics, procedural WebAudio sound and music, plain DOM interface.</p>
      <h4>Art</h4><p>Hand-modelled Blender characters, buildings and props. Painterly lighting, atmosphere and effects are generated in code.</p>
      <h4>Thanks</h4><p>To everyone who tested the early battles.</p></div></div>`, () => this.showTitle(this.onStart));
    el.querySelector('.back').onclick = () => this.showTitle(this.onStart);
  }

  // ---------------------------------------------------------------- setup (one screen per mode)
  showSetup(mode) {
    const cfg = this.cfg; cfg.mode = mode;
    const arena = mode === 'arena';
    const portrait = (f, kind) => `<div class="portrait"><span class="glyph">${esc(REALM[f].name[0])}</span><img data-pf="${f}" data-pk="${kind}" alt="" draggable="false"></div>`;
    const realmCard = (grp, f) => `<div class="fcard" role="radio" tabindex="0" aria-checked="false" data-g="${grp}" data-v="${f}" style="--ac:${hex(ACCENT[f])}">${portrait(f, 'army')}
      <div class="fbody"><h4>${REALM[f].name}</h4><p>${REALM[f].blurb}</p><ul class="tags">${REALM[f].tags.map((t) => `<li>${t}</li>`).join('')}</ul></div></div>`;
    const abil = (id) => ['Q', 'W', 'E', 'R'].map((k) => { const a = ABILITIES[id][k], passive = a.target === 'passive';
      return `<span class="aicon" tabindex="0" style="--c:${KEY_COLOR[k]}" data-tip="${esc(`${a.name} (${k})|${a.desc}|${passive ? 'Passive aura' : `Mana ${a.cost[0]}   Cooldown ${a.cd[0]}s`}`)}"><i>${k}</i><em>${esc(a.name.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase())}</em></span>`; }).join('');
    const heroCard = (id) => { const f = id.split('_')[0]; return `<div class="fcard hero" role="radio" tabindex="0" aria-checked="false" data-g="hero" data-v="${id}" style="--ac:${hex(ACCENT[f])}">${portrait(f, 'hero')}
      <div class="fbody"><h4>${esc(UNIT_VISUALS[id].name)}</h4><div class="role">${HERO[id].role}</div><p>${HERO[id].blurb}</p><div class="abil">${abil(id)}</div></div></div>`; };
    const chip = (grp, f) => `<div class="chip" role="radio" tabindex="0" aria-checked="false" data-g="${grp}" data-v="${f}" style="--ac:${hex(ACCENT[f])}"><span class="av"><img data-pf="${f}" data-pk="hero" alt="" draggable="false"></span><b>${FACTIONS[f].name}</b></div>`;
    const body = arena
      ? `<section><h3>Choose your hero</h3><div class="fgrid">${['human_hero', 'orc_hero', 'undead_hero'].map(heroCard).join('')}</div></section>
         <section class="opts"><div class="opt"><h3>Team size</h3><div class="seg big" role="radiogroup">${['1v1', '2v2', '3v3'].map((t) => `<button type="button" role="radio" class="segb" aria-checked="false" data-g="teams" data-v="${t}">${t}</button>`).join('')}</div><p class="note" id="teamnote"></p></div>
         <div class="opt"><h3>Enemy realm</h3><div class="chips">${REALMS.map((f) => chip('enemy', f)).join('')}</div></div></section>`
      : `<section><h3>Your realm</h3><div class="fgrid">${REALMS.map((f) => realmCard('playerFaction', f)).join('')}</div></section>
         <section class="opts"><div class="opt"><h3>Enemy realm</h3><div class="chips">${REALMS.map((f) => chip('aiFaction', f)).join('')}</div></div>
         <div class="opt"><h3>Map seed</h3><div class="seed"><input type="number" id="seed" min="1" max="99999" step="1" aria-label="Map seed"><button type="button" class="btn" id="dice" data-tip="Random seed|Each seed makes a different forest and mine layout.">Randomise</button></div></div></section>`;
    const el = this.screen('setup', `<header class="shead"><button class="btn ghost back">&larr; Back</button><div><h2>${arena ? 'Arena' : 'Skirmish'}</h2><p>${arena ? 'One hero, three lanes, towers and creep waves. Destroy the enemy core.' : 'Gather gold and lumber, build a base, train an army and destroy every enemy building.'}</p></div></header>
      ${body}<footer class="sfoot"><div class="keyhint"><kbd>&larr;</kbd><kbd>&rarr;</kbd><kbd>&uarr;</kbd><kbd>&darr;</kbd> move <kbd>Enter</kbd> choose <kbd>Esc</kbd> back</div><button class="start" id="start"><b>${arena ? 'Enter the Arena' : 'Begin the War'}</b></button></footer>`, () => this.showTitle(this.onStart), false);
    const sync = () => {
      el.querySelectorAll('[data-g]').forEach((c) => { const on = String(cfg[c.dataset.g]) === c.dataset.v; c.setAttribute('aria-checked', String(on)); c.classList.toggle('on', on); });
      const tn = el.querySelector('#teamnote'); if (tn) tn.textContent = TEAM_DESC[cfg.teams];
      const sd = el.querySelector('#seed'); if (sd && document.activeElement !== sd) sd.value = cfg.seed;
      saveSetup(cfg);
    };
    el.querySelectorAll('[data-g]').forEach((c) => { c.onclick = () => { cfg[c.dataset.g] = c.dataset.v; this.click(); sync(); }; });
    const sd = el.querySelector('#seed');
    if (sd) {
      sd.oninput = () => { const v = Math.floor(+sd.value); if (v >= 1) { cfg.seed = Math.min(99999, v); saveSetup(cfg); } };
      sd.onblur = () => { sd.value = cfg.seed; };
      el.querySelector('#dice').onclick = () => { cfg.seed = 1 + Math.floor(Math.random() * 99999); sd.value = cfg.seed; this.click(); saveSetup(cfg); };
    }
    el.querySelector('.back').onclick = () => { this.click(); this.showTitle(this.onStart); };
    el.querySelector('#start').onclick = () => this.startMatch();
    sync();
    // focus the selected card so Enter / arrows work immediately
    requestAnimationFrame(() => (el.querySelector('.fcard.on') || el.querySelector('#start'))?.focus({ preventScroll: true }));
    this.fillPortraits(el);
  }
  startMatch() {
    const c = this.cfg, arena = c.mode === 'arena';
    saveSetup(c); this.click('train');
    const cfg = { mode: c.mode, playerFaction: arena ? c.hero.split('_')[0] : c.playerFaction, aiFaction: arena ? c.enemy : c.aiFaction, hero: c.hero, teams: c.teams, enemy: c.enemy, seed: c.seed };
    this.disposeBackdrop(); this.hide(); this.onStart(cfg);
  }

  // ---------------------------------------------------------------- pause
  showPause(on, resume, game) {
    if (!on) { this.hide(); return; }
    this.game = game || this.game;
    const home = () => {
      const w = game?.world, s = Math.floor(w?.time || 0);
      const el = this.screen('pause', `<div class="pcard"><h2>Paused</h2><div class="pmeta">${w ? `${mmss(s)} &middot; ${game.arena ? 'Arena' : 'Skirmish'}` : ''}</div>
        <button class="mbtn primary" data-act="resume" data-default><b>Resume</b><kbd>Esc</kbd></button>
        <button class="mbtn" data-act="settings"><b>Settings</b></button>
        <button class="mbtn" data-act="restart"><b>Restart match</b></button>
        <button class="mbtn danger" data-act="quit"><b>Quit to menu</b></button></div>`, resume);
      el.querySelector('[data-act=resume]').onclick = resume;
      el.querySelector('[data-act=settings]').onclick = () => { this.click(); settings(); };
      el.querySelector('[data-act=restart]').onclick = () => confirm('Restart the match?', 'The current game is lost and a new one starts with the same settings.', 'Restart', () => { location.href = matchUrl(game, game.world); }, home);
      el.querySelector('[data-act=quit]').onclick = () => confirm('Quit to the main menu?', 'The current game is lost.', 'Quit to menu', () => { location.href = location.pathname; }, home);
    };
    const settings = () => {
      const el = this.screen('pause page', `<div class="pwrap"><header class="shead"><button class="btn ghost back" data-default>&larr; Back</button><h2>Settings</h2></header><div class="card settings" id="sp"></div></div>`, home);
      el.querySelector('.back').onclick = home;
      this.volumesPanel(el.querySelector('#sp'), game, home);
    };
    const confirm = (title, text, yes, run, back) => {
      const el = this.screen('pause', `<div class="pcard confirm" role="alertdialog" aria-label="${esc(title)}"><h2>${esc(title)}</h2><p>${esc(text)}</p>
        <div class="row"><button class="btn" data-default id="no">Cancel</button><button class="btn danger" id="yes">${esc(yes)}</button></div></div>`, back);
      el.querySelector('#no').onclick = back; el.querySelector('#yes').onclick = run;
    };
    home();
  }

  // ---------------------------------------------------------------- end screen
  showEnd(win, world) {
    const game = this.game || window.__game, arena = world.arena, p = world.players[0], s = Math.floor(world.time), me = arena?.player;
    const g = p.stats.gathered || { gold: 0, lumber: 0 };
    const tile = (label, val, cls = '') => `<div class="stat ${cls}"><b>${val}</b><span>${label}</span></div>`;
    const stats = arena
      ? [tile('Match time', mmss(s)), tile('Hero level', me.level), tile('Kills / Deaths / Assists', `${me.kills} / ${me.deaths} / ${me.assists}`), tile('Last hits', me.lastHits), tile('Gold', Math.floor(me.gold)), tile('Team hero kills', `${arena.teamKills[0]} : ${arena.teamKills[1]}`)]
      : [tile('Match time', mmss(s)), tile('Enemies slain', p.stats.kills), tile('Units & buildings lost', p.stats.lost), tile('Structures built', p.stats.built), tile('Gold gathered', Math.floor(g.gold)), tile('Lumber gathered', Math.floor(g.lumber))];
    const el = this.screen('end ' + (win ? 'win' : 'lose'), `<div class="ecard"><div class="banner ${win ? 'victory' : 'defeat'}"><h1>${win ? 'Victory' : 'Defeat'}</h1><p>${win ? (arena ? 'The enemy core has fallen.' : 'The enemy strongholds lie in ruin.') : (arena ? 'Your core has been destroyed.' : 'Your kingdom has fallen.')}</p></div>
      <div class="estats">${stats.join('')}</div>
      <div class="row"><button class="start" data-default id="again"><b>Play again</b></button><button class="btn" id="menu">Main menu</button></div></div>`, null);
    el.querySelector('#again').onclick = () => { location.href = matchUrl(game, world); };
    el.querySelector('#menu').onclick = () => { location.href = location.pathname; };
  }
}
