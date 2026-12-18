// Entry point: title menu -> load assets -> start the game.
import { loadAssets, assetStatus, setupModels, savedModelSource, reportGlbFallbacks } from './game/assets.js';
import { loadArt, getArt } from './game/art.js';
import { Overlay } from './game/overlay.js';
import { Game } from './game/game.js';
import { loadPhysics } from './game/physics.js';
import { Sfx } from './game/audio.js';
import { LoadingScreen } from './game/ui/loading.js';
import { getSetting } from './game/ui/store.js';

const q = new URLSearchParams(location.search);
// optional art / vfx modules (dynamic import; the game falls back to plain rendering when missing)
const vfxGlob = import.meta.glob('./vfx/index.js'), fxGlob = import.meta.glob('./art/postfx.js');
async function optional(glob, key, name) {
  const f = glob[key]; if (!f) return null;
  try { return await f(); } catch (e) { console.warn(`[${name}] unavailable`, e); return null; }
}
const overlay = new Overlay();
const sfx = new Sfx();   // procedural audio engine (src/audio); the AudioContext starts on the first pointer / key input
sfx.installUnlock(); overlay.sfx = sfx;
const loading = document.getElementById('loading');
const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));   // let the loading bar paint between heavy steps
const modelSource = () => { const qm = q.get('models'); return qm === 'procedural' || qm === 'glb' ? qm : savedModelSource(); };

// title screen: load the model code and (GLB) files in the background, then start the 3D backdrop and portraits
async function prepareMenu() {
  try {
    await loadAssets(); await loadArt();
    try { getArt()?.applyUITheme?.(document.documentElement); } catch { /* optional */ }
    await setupModels(modelSource());
    await overlay.startBackdrop();
  } catch (e) { console.warn('[menu] backdrop setup failed', e); }
}

let menuPrep = null;
async function begin(cfg) {
  overlay.disposeBackdrop();   // only one WebGL renderer may exist: the menu backdrop is gone before the match renderer is created
  const ld = new LoadingScreen(loading, [['engine', 'Engine and art', 1], ['physics', 'Physics', 2], ['models', 'Models', 4], ['fx', 'Effects', 1.5], ['map', 'Map and armies', 3], ['ready', 'Ready', 0.3]], cfg.mode === 'arena' ? 'Entering the arena' : 'Raising the banners');
  await frame();
  if (menuPrep) await menuPrep;   // never preload twice at the same time
  ld.set('engine', 0); await loadAssets(); await loadArt();
  try { getArt()?.applyUITheme?.(document.documentElement); } catch { /* optional */ }
  ld.set('engine', 1);
  ld.set('physics', 0, 'Starting physics...');
  const physics = q.get('physics') !== '0' && (await loadPhysics());
  ld.set('models', 0, 'Loading models...');
  await setupModels(modelSource(), (text, f) => ld.set('models', f ?? 0, text));
  ld.set('fx', 0, 'Loading effects...');
  const mods = q.get('vfx') === '0' ? {} : { vfx: await optional(vfxGlob, './vfx/index.js', 'vfx') };
  if (q.get('postfx') !== '0') mods.postfx = await optional(fxGlob, './art/postfx.js', 'postfx');
  ld.set('map', 0, cfg.mode === 'arena' ? 'Building the arena...' : 'Generating the map...');
  await frame();
  const arena = cfg.mode === 'arena' ? { hero: cfg.hero, size: Math.max(1, Math.min(3, +String(cfg.teams || '1v1')[0] || 1)), enemy: cfg.enemy, aivsai: q.get('aivsai') === '1' } : null;
  const opts = {
    arena, playerFaction: cfg.playerFaction, aiFaction: cfg.aiFaction,
    seed: +(q.get('seed') || cfg.seed || 1), aivsai: q.get('aivsai') === '1', speed: q.get('speed') ? +q.get('speed') || 1 : getSetting('speed'),   // ?speed= overrides the saved option (Normal 1 / Fast 1.25 / Faster 1.5)
    fog: q.get('fog') !== null ? q.get('fog') !== '0' : getSetting('fogfx'), physics, mods, lod: q.get('lod') !== '0', quality: ['high', 'medium', 'low'].includes(q.get('quality')) ? q.get('quality') : getSetting('quality'),
    atmo: q.get('atmo') ? q.get('atmo') !== '0' : getSetting('atmo'), ambient: q.get('ambient') !== '0', grade: q.get('grade') || null,
    sfx, time: q.get('time') !== null && q.get('time') !== '' ? +q.get('time') : 0.3, daySpeed: q.get('daySpeed') !== null ? +q.get('daySpeed') : 1,
    cam: q.get('cam') ? q.get('cam').split(',').map(Number) : null,
  };
  const game = new Game(document.getElementById('game'), opts, overlay);
  game.postfxOn = q.get('postfx') ? q.get('postfx') !== '0' : getSetting('postfx');
  game.cam.edgePan = getSetting('edge'); game.cam.edgeSpeed = getSetting('edgeSpeed'); game.cam.panSpeed = getSetting('panSpeed');
  window.__game = game; window.__assets = assetStatus;
  ld.set('map', 0.7, 'Placing armies...'); await frame();
  const secs = +(q.get('seconds') || 0);
  if (secs > 0) game.fastForward(secs);
  document.getElementById('hud').style.display = '';
  reportGlbFallbacks();
  game.start();
  ld.finish();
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
  try { getArt()?.applyUITheme?.(document.documentElement); } catch { /* optional */ }
  overlay.showTitle(begin);
  menuPrep = prepareMenu();
}
