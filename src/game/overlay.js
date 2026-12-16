// Title menu, pause menu and victory / defeat screens.
import { FACTIONS } from '../contracts.js';

const BLURB = {
  human: 'Disciplined knights, longbowmen and battle mages. Sturdy armour and stone keeps.',
  orc: 'Brutal axemen, spear throwers and storm shamans. Fast wolf riders and raw strength.',
  undead: 'Cheap skeleton hordes, bone archers and necromancers who raise the fallen.',
};
const HELP = `<b>Mouse</b>: left-click / drag to select, double-click selects the same type, right-click to move, attack, gather or build.<br>
<b>Camera</b>: arrow keys, screen edges, mouse wheel to zoom, Space jumps to your base. WASD also pans when the key is not a command hotkey.<br>
<b>Commands</b>: M move, S stop, A attack-move, B build, F cast spell, hotkeys shown on each button. Ctrl+1..9 sets control groups.<br>
<b>Goal</b>: mine gold, chop lumber, build farms for supply, train an army and destroy every enemy building.`;

export class Overlay {
  constructor() { this.root = document.getElementById('overlay'); }
  hide() { this.root.className = ''; this.root.innerHTML = ''; }
  showTitle(onStart) {
    const cfg = { playerFaction: 'human', aiFaction: 'orc' };
    const r = this.root; r.className = 'show';
    const card = (kind, f) => `<div class="fcard" data-k="${kind}" data-f="${f}"><b><span class="swatch" style="background:#${FACTIONS[f].palette.primary.toString(16).padStart(6, '0')}"></span>${FACTIONS[f].name}</b><small>${BLURB[f]}</small></div>`;
    r.innerHTML = `<div class="dialog"><h1>Bannerfall</h1><h2>Wars of the Three Realms</h2>
      <h3>Your Realm</h3><div class="cards">${['human', 'orc', 'undead'].map((f) => card('p', f)).join('')}</div>
      <h3>Your Enemy</h3><div class="cards">${['human', 'orc', 'undead'].map((f) => card('a', f)).join('')}</div>
      <button class="bigbtn" id="start">Begin the War</button><div class="help">${HELP}</div></div>`;
    const sync = () => r.querySelectorAll('.fcard').forEach((c) => c.classList.toggle('on', cfg[c.dataset.k === 'p' ? 'playerFaction' : 'aiFaction'] === c.dataset.f));
    r.querySelectorAll('.fcard').forEach((c) => { c.onclick = () => { cfg[c.dataset.k === 'p' ? 'playerFaction' : 'aiFaction'] = c.dataset.f; sync(); }; });
    sync();
    r.querySelector('#start').onclick = () => { this.hide(); onStart({ ...cfg }); };
  }
  showPause(on, resume, game) {
    if (!on) { this.hide(); return; }
    const r = this.root; r.className = 'show clear';
    r.innerHTML = `<div class="dialog" style="width:520px"><h1 style="font-size:40px">Paused</h1><div class="help" style="columns:1">${HELP}</div>
      <div style="margin:10px 0"><label>Graphics: <select id="gfx" style="font:inherit;padding:2px 8px"><option value="high">High (AO, bloom, large shadow map)</option><option value="medium">Medium (smaller shadow map)</option><option value="low">Low (fastest, shadows stay on)</option></select></label>
      <label style="margin-left:18px"><input type="checkbox" id="atmo"> Atmosphere (fog, particles)</label></div>
      <button class="bigbtn" id="resume">Resume</button><br><button class="bigbtn" id="quit" style="font-size:16px;padding:5px 20px">Main Menu</button></div>`;
    const gfx = r.querySelector('#gfx'); gfx.value = game?.quality || 'high'; gfx.onchange = () => game?.setQuality(gfx.value);
    const at = r.querySelector('#atmo'); at.checked = game?.atmoOn !== false; at.onchange = () => game?.setAtmosphere(at.checked);
    r.querySelector('#resume').onclick = resume;
    r.querySelector('#quit').onclick = () => { location.href = location.pathname; };
  }
  showEnd(win, world) {
    const r = this.root; r.className = 'show clear';
    const p = world.players[0], s = Math.floor(world.time);
    r.innerHTML = `<div class="dialog" style="width:560px"><h1 class="endtitle ${win ? 'victory' : 'defeat'}">${win ? 'Victory' : 'Defeat'}</h1>
      <h2>${win ? 'The enemy strongholds lie in ruin.' : 'Your kingdom has fallen.'}</h2>
      <table class="stats-table" style="margin:auto"><tr><td>Time</td><td>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</td></tr>
      <tr><td>Enemies slain</td><td>${p.stats.kills}</td></tr><tr><td>Units and buildings lost</td><td>${p.stats.lost}</td></tr><tr><td>Structures built</td><td>${p.stats.built}</td></tr></table>
      <button class="bigbtn" id="again">Fight Again</button><br><button class="bigbtn" id="menu" style="font-size:16px;padding:5px 20px">Main Menu</button></div>`;
    r.querySelector('#again').onclick = () => { const q = new URLSearchParams(location.search); q.set('auto', `${world.players[0].faction},${world.players[1].faction}`); q.delete('seconds'); location.search = q.toString(); };
    r.querySelector('#menu').onclick = () => { location.href = location.pathname; };
  }
}
