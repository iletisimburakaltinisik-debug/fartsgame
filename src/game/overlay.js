// Title menu, pause menu and victory / defeat screens.
import { FACTIONS, UNIT_VISUALS } from '../contracts.js';
import { VOL_LABELS } from './audio.js';
import { savedModelSource, saveModelSource } from './assets.js';

const modelsSelect = (note) => `<label style="margin-left:18px">Models: <select id="models" style="font:inherit;padding:2px 8px"><option value="glb">Artist (GLB)</option><option value="procedural">Procedural</option></select></label> <small style="color:#9a8a6a">${note}</small>`;
function bindModels(root, cur) { const m = root.querySelector('#models'); if (!m) return; m.value = cur; m.onchange = () => saveModelSource(m.value); }

const BLURB = {
  human: 'Disciplined knights, longbowmen and battle mages. Sturdy armour and stone keeps.',
  orc: 'Brutal axemen, spear throwers and storm shamans. Fast wolf riders and raw strength.',
  undead: 'Cheap skeleton hordes, bone archers and necromancers who raise the fallen.',
};
const HERO_BLURB = {
  human_hero: 'Q Rallying Strike, W Aegis Ward (absorb shield), R Sunlance (delayed beam). Steady and protective.',
  orc_hero: 'Q Earthshaker Slam, W Blood Roar (haste allies, slow foes), R Rampage (grow, hit hard, heal).',
  undead_hero: 'Q Soul Drain, W Grave Chill (frost nova), R Requiem of Bones (bone storm).',
};
const ARENA_HELP = `<b>Arena</b>: right-click to move or attack, Q W E R cast (Ctrl+Q/W/E/R or the + buttons learn skills), 1-6 use items, B opens the shop at your fountain, Y locks the camera to your hero, F1 selects it, Tab shows the scoreboard, A attack-move.`;
const SPEEDS = [['Normal', 1], ['Fast', 1.25], ['Faster', 1.5]];
export const savedSpeed = () => { try { const v = +localStorage.getItem('bannerfall.speed'); if (SPEEDS.some((x) => x[1] === v)) return v; } catch { /* ignore */ } return 1.25; };
const speedSelect = (cur) => `<label style="margin-left:18px">Game speed: <select id="gspeed" style="font:inherit;padding:2px 8px">${SPEEDS.map(([n, v]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${n} (${v}x)</option>`).join('')}</select></label>`;
function bindSpeed(root, game) { const e = root.querySelector('#gspeed'); if (!e) return; e.onchange = () => { const v = +e.value; try { localStorage.setItem('bannerfall.speed', String(v)); } catch { /* ignore */ } if (game) game.speed = v; }; }
const HELP = `<b>Mouse</b>: left-click / drag to select, double-click selects the same type, right-click to move, attack, gather or build.<br>
<b>Camera</b>: arrow keys, screen edges, middle-drag, mouse wheel to zoom, Space jumps to the last alert (again: your base). WASD also pans when the key is not a command hotkey.<br>
<b>Commands</b>: M move, S stop, H hold, A attack-move, B build, F cast spell, hotkeys shown on each button. Shift queues orders. Ctrl+1..9 sets control groups (tap twice to centre). Period selects idle workers.<br>
<b>Goal</b>: mine gold, chop lumber, build farms for supply, train an army and destroy every enemy building.`;

export class Overlay {
  constructor() { this.root = document.getElementById('overlay'); this.sfx = null; }
  // five volume sliders (master / music / effects / ambience / interface) wired to the audio buses, saved in localStorage
  volumesHtml() {
    const v = this.sfx?.vol; if (!v) return '';
    return `<div class="vols">${Object.keys(VOL_LABELS).map((k) => `<label for="vol-${k}">${VOL_LABELS[k]}</label><input type="range" id="vol-${k}" data-bus="${k}" min="0" max="100" value="${Math.round(v[k] * 100)}"><b id="volv-${k}">${Math.round(v[k] * 100)}</b>`).join('')}</div>
      <div style="margin:4px 0"><label><input type="checkbox" id="snd-on"> Sound on</label></div>`;
  }
  bindVolumes(root) {
    const sfx = this.sfx; if (!sfx) return;
    root.querySelectorAll('input[data-bus]').forEach((el) => {
      el.oninput = () => { sfx.setVolume(el.dataset.bus, el.value / 100); const b = root.querySelector('#volv-' + el.dataset.bus); if (b) b.textContent = el.value; };
      el.onchange = () => sfx.play('select');
    });
    const on = root.querySelector('#snd-on');
    if (on) { on.checked = !sfx.muted; on.onchange = () => { if (sfx.muted === on.checked) sfx.toggle(); const bt = document.getElementById('btn-sound'); if (bt) bt.textContent = sfx.muted ? 'Sound: Off' : 'Sound: On'; }; }
  }
  hide() { this.root.className = ''; this.root.innerHTML = ''; }
  showTitle(onStart) {
    const cfg = { mode: 'rts', playerFaction: 'human', aiFaction: 'orc', hero: 'human_hero', teams: '1v1', enemy: 'orc' };
    const r = this.root; r.className = 'show';
    const card = (kind, f) => `<div class="fcard" data-k="${kind}" data-f="${f}"><b><span class="swatch" style="background:#${FACTIONS[f].palette.primary.toString(16).padStart(6, '0')}"></span>${FACTIONS[f].name}</b><small>${BLURB[f]}</small></div>`;
    const heroCard = (id) => { const f = id.split('_')[0]; return `<div class="fcard" data-k="h" data-f="${id}"><b><span class="swatch" style="background:#${FACTIONS[f].palette.primary.toString(16).padStart(6, '0')}"></span>${UNIT_VISUALS[id].name}</b><small>${HERO_BLURB[id]}</small></div>`; };
    r.innerHTML = `<div class="dialog"><h1>Bannerfall</h1><h2>Wars of the Three Realms</h2>
      <div class="modes"><button class="modebtn" data-m="rts">Skirmish</button><button class="modebtn" data-m="arena">Arena</button></div>
      <div id="m-arena"><div class="mode-desc">Arena: one hero, three lanes, towers and creep waves. Destroy the enemy core.</div>
      <h3>Your Hero</h3><div class="cards">${['human_hero', 'orc_hero', 'undead_hero'].map(heroCard).join('')}</div>
      <h3>Team Size</h3><div class="cards sizes">${['1v1', '2v2', '3v3'].map((t) => `<div class="fcard" data-k="t" data-f="${t}"><b>${t}</b><small>${t === '1v1' ? 'Duel in the mid lane.' : t === '2v2' ? 'Two lanes, one bot ally.' : 'All three lanes, two bot allies.'}</small></div>`).join('')}</div>
      <h3>Enemy Realm</h3><div class="cards">${['human', 'orc', 'undead'].map((f) => card('e', f)).join('')}</div><div class="help" style="columns:1">${ARENA_HELP}</div></div>
      <div id="m-rts"><h3>Your Realm</h3><div class="cards">${['human', 'orc', 'undead'].map((f) => card('p', f)).join('')}</div>
      <h3>Your Enemy</h3><div class="cards">${['human', 'orc', 'undead'].map((f) => card('a', f)).join('')}</div></div>
      <button class="bigbtn" id="start">Begin the War</button><h3>Graphics</h3><div style="margin:6px 0">${modelsSelect('applies to the next match')}${speedSelect(savedSpeed())}</div><h3>Sound</h3>${this.volumesHtml()}<div class="help">${HELP}</div></div>`;
    this.bindVolumes(r); bindModels(r, savedModelSource()); bindSpeed(r, null);
    const KEY = { p: 'playerFaction', a: 'aiFaction', h: 'hero', t: 'teams', e: 'enemy' };
    const sync = () => {
      r.querySelectorAll('.fcard').forEach((c) => c.classList.toggle('on', cfg[KEY[c.dataset.k]] === c.dataset.f));
      r.querySelectorAll('.modebtn').forEach((b) => b.classList.toggle('on', b.dataset.m === cfg.mode));
      r.querySelector('#m-arena').style.display = cfg.mode === 'arena' ? '' : 'none'; r.querySelector('#m-rts').style.display = cfg.mode === 'rts' ? '' : 'none';
      r.querySelector('#start').textContent = cfg.mode === 'arena' ? 'Enter the Arena' : 'Begin the War';
    };
    r.querySelectorAll('.fcard').forEach((c) => { c.onclick = () => { cfg[KEY[c.dataset.k]] = c.dataset.f; sync(); }; });
    r.querySelectorAll('.modebtn').forEach((b) => { b.onclick = () => { cfg.mode = b.dataset.m; sync(); }; });
    sync();
    r.querySelector('#start').onclick = () => { this.hide(); onStart({ ...cfg, playerFaction: cfg.mode === 'arena' ? cfg.hero.split('_')[0] : cfg.playerFaction, aiFaction: cfg.mode === 'arena' ? cfg.enemy : cfg.aiFaction }); };
  }
  showPause(on, resume, game) {
    if (!on) { this.hide(); return; }
    const r = this.root; r.className = 'show clear';
    r.innerHTML = `<div class="dialog" style="width:520px"><h1 style="font-size:40px">Paused</h1><div class="help" style="columns:1">${HELP}</div>
      <div style="margin:10px 0"><label>Graphics: <select id="gfx" style="font:inherit;padding:2px 8px"><option value="high">High (AO, bloom, large shadow map)</option><option value="medium">Medium (smaller shadow map)</option><option value="low">Low (fastest, shadows stay on)</option></select></label>
      <label style="margin-left:18px"><input type="checkbox" id="atmo"> Atmosphere (fog, particles)</label>${modelsSelect('applies from the next match')}${speedSelect(game?.speed ?? 1.25)}</div>
      <h3 style="margin:6px 0 0">Sound</h3>${this.volumesHtml()}
      <button class="bigbtn" id="resume">Resume</button><br><button class="bigbtn" id="quit" style="font-size:16px;padding:5px 20px">Main Menu</button></div>`;
    this.bindVolumes(r); bindModels(r, savedModelSource()); bindSpeed(r, game);
    const gfx = r.querySelector('#gfx'); gfx.value = game?.quality || 'high'; gfx.onchange = () => game?.setQuality(gfx.value);
    const at = r.querySelector('#atmo'); at.checked = game?.atmoOn !== false; at.onchange = () => game?.setAtmosphere(at.checked);
    r.querySelector('#resume').onclick = resume;
    r.querySelector('#quit').onclick = () => { location.href = location.pathname; };
  }
  showEnd(win, world) {
    const r = this.root; r.className = 'show clear';
    const p = world.players[0], s = Math.floor(world.time), arena = world.arena;
    const me = arena?.player;
    r.innerHTML = `<div class="dialog" style="width:560px"><h1 class="endtitle ${win ? 'victory' : 'defeat'}">${win ? 'Victory' : 'Defeat'}</h1>
      <h2>${win ? 'The enemy strongholds lie in ruin.' : 'Your kingdom has fallen.'}</h2>
      <table class="stats-table" style="margin:auto"><tr><td>Time</td><td>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</td></tr>
      ${arena ? `<tr><td>Hero level</td><td>${me.level}</td></tr><tr><td>Kills / deaths / last hits</td><td>${me.kills} / ${me.deaths} / ${me.lastHits}</td></tr><tr><td>Team hero kills</td><td>${arena.teamKills[0]} : ${arena.teamKills[1]}</td></tr>` : `<tr><td>Enemies slain</td><td>${p.stats.kills}</td></tr><tr><td>Units and buildings lost</td><td>${p.stats.lost}</td></tr><tr><td>Structures built</td><td>${p.stats.built}</td></tr>`}</table>
      <button class="bigbtn" id="again">Fight Again</button><br><button class="bigbtn" id="menu" style="font-size:16px;padding:5px 20px">Main Menu</button></div>`;
    r.querySelector('#again').onclick = () => {
      const q = new URLSearchParams(location.search);
      if (arena) { q.set('arena', '1'); q.set('hero', arena.player.type); q.set('teams', `${arena.size}v${arena.size}`); q.set('enemy', world.players[1].faction); }
      else q.set('auto', `${world.players[0].faction},${world.players[1].faction}`);
      q.delete('seconds'); location.search = q.toString();
    };
    r.querySelector('#menu').onclick = () => { location.href = location.pathname; };
  }
}
