// Entry point: title menu -> load assets -> start the game.
import { loadAssets, assetStatus, setupModels, savedModelSource, reportGlbFallbacks } from './game/assets.js';
import { loadArt, getArt } from './game/art.js';
import { Overlay } from './game/overlay.js';
import { Game } from './game/game.js';
import { loadPhysics } from './game/physics.js';
import { Sfx } from './game/audio.js';

const q = new URLSearchParams(location.search);
// optional art / vfx modules (dynamic import; the game falls back to plain rendering when missing)
const vfxGlob = import.meta.glob('./vfx/index.js'), fxGlob = import.meta.glob('./art/postfx.js');
async function optional(glob, key, name) {
  const f = glob[key]; if (!f) return null;
  try { return await f(); } catch (e) { console.warn(`[${name}] unavailable`, e); return null; }
}
let savedAtmo = true; try { savedAtmo = localStorage.getItem('bannerfall.atmo') !== '0'; } catch { /* ignore */ }
let savedSpeed = 1.25; try { const v = +localStorage.getItem('bannerfall.speed'); if ([1, 1.25, 1.5].includes(v)) savedSpeed = v; } catch { /* ignore */ }
let savedQ = 'high'; try { savedQ = localStorage.getItem('bannerfall.gfx') || 'high'; } catch { /* ignore */ }
const overlay = new Overlay();
const sfx = new Sfx();   // procedural audio engine (src/audio); the AudioContext starts on the first pointer / key input
sfx.installUnlock(); overlay.sfx = sfx;
const loading = document.getElementById('loading');

async function begin(cfg) {
  loading.style.display = 'flex';
  await loadAssets();
  const qm = q.get('models');
  const src = qm === 'procedural' || qm === 'glb' ? qm : savedModelSource();
  const progress = (t) => { loading.textContent = t; };
  progress('Raising the banners...');
  await setupModels(src, progress);
  await loadArt();
  const mods = q.get('vfx') === '0' ? {} : { vfx: await optional(vfxGlob, './vfx/index.js', 'vfx') };
  if (q.get('postfx') !== '0') mods.postfx = await optional(fxGlob, './art/postfx.js', 'postfx');
  const physics = q.get('physics') !== '0' && (await loadPhysics());
  try { getArt()?.applyUITheme?.(document.documentElement); } catch { /* optional */ }
  await new Promise((r) => setTimeout(r, 30));
  const arena = cfg.mode === 'arena' ? { hero: cfg.hero, size: Math.max(1, Math.min(3, +String(cfg.teams || '1v1')[0] || 1)), enemy: cfg.enemy, aivsai: q.get('aivsai') === '1' } : null;
  const opts = {
    arena, playerFaction: cfg.playerFaction, aiFaction: cfg.aiFaction,
    seed: +(q.get('seed') || 1), aivsai: q.get('aivsai') === '1', speed: q.get('speed') ? +q.get('speed') || 1 : savedSpeed,   // ?speed= overrides the saved menu option (Normal 1 / Fast 1.25 / Faster 1.5) fog: q.get('fog') !== '0', physics, mods, lod: q.get('lod') !== '0', quality: ['high', 'medium', 'low'].includes(q.get('quality')) ? q.get('quality') : savedQ,
    atmo: q.get('atmo') ? q.get('atmo') !== '0' : savedAtmo, ambient: q.get('ambient') !== '0', grade: q.get('grade') || null,
    sfx, time: q.get('time') !== null && q.get('time') !== '' ? +q.get('time') : 0.3, daySpeed: q.get('daySpeed') !== null ? +q.get('daySpeed') : 1,
    cam: q.get('cam') ? q.get('cam').split(',').map(Number) : null,
  };
  const game = new Game(document.getElementById('game'), opts, overlay);
  window.__game = game; window.__assets = assetStatus;
  const secs = +(q.get('seconds') || 0);
  if (secs > 0) game.fastForward(secs);
  document.getElementById('hud').style.display = '';
  loading.style.display = 'none';
  reportGlbFallbacks();
  game.start();
  if (!window.__gameReady) { /* set by the loop after the first frames */ }
}

const auto = q.get('auto');
if (q.get('arena') === '1') {
  // debug / direct start: ?arena=1&hero=orc_hero&teams=1v1&enemy=human&aivsai=1&seconds=N
  const hero = ['human_hero', 'orc_hero', 'undead_hero'].includes(q.get('hero')) ? q.get('hero') : 'human_hero';
  const enemy = ['human', 'orc', 'undead'].includes(q.get('enemy')) ? q.get('enemy') : hero === 'orc_hero' ? 'human' : 'orc';
  begin({ mode: 'arena', hero, teams: q.get('teams') || '1v1', enemy, playerFaction: hero.split('_')[0], aiFaction: enemy });
} else if (auto) {
  const [p, a] = auto.split(',');
  begin({ playerFaction: p || 'human', aiFaction: a || 'orc' });
} else {
  loading.style.display = 'none';
  sfx.setMusic('menu');
  overlay.showTitle(begin);
}
