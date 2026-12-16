// Entry point: title menu -> load assets -> start the game.
import { loadAssets, assetStatus } from './game/assets.js';
import { loadArt, getArt } from './game/art.js';
import { Overlay } from './game/overlay.js';
import { Game } from './game/game.js';
import { loadPhysics } from './game/physics.js';

const q = new URLSearchParams(location.search);
// optional art / vfx modules (dynamic import; the game falls back to plain rendering when missing)
const vfxGlob = import.meta.glob('./vfx/index.js'), fxGlob = import.meta.glob('./art/postfx.js');
async function optional(glob, key, name) {
  const f = glob[key]; if (!f) return null;
  try { return await f(); } catch (e) { console.warn(`[${name}] unavailable`, e); return null; }
}
let savedAtmo = true; try { savedAtmo = localStorage.getItem('bannerfall.atmo') !== '0'; } catch { /* ignore */ }
let savedQ = 'high'; try { savedQ = localStorage.getItem('bannerfall.gfx') || 'high'; } catch { /* ignore */ }
const overlay = new Overlay();
const loading = document.getElementById('loading');

async function begin(cfg) {
  loading.style.display = 'flex';
  await loadAssets();
  await loadArt();
  const mods = q.get('vfx') === '0' ? {} : { vfx: await optional(vfxGlob, './vfx/index.js', 'vfx') };
  if (q.get('postfx') !== '0') mods.postfx = await optional(fxGlob, './art/postfx.js', 'postfx');
  const physics = q.get('physics') !== '0' && (await loadPhysics());
  try { getArt()?.applyUITheme?.(document.documentElement); } catch { /* optional */ }
  await new Promise((r) => setTimeout(r, 30));
  const opts = {
    playerFaction: cfg.playerFaction, aiFaction: cfg.aiFaction,
    seed: +(q.get('seed') || 1), aivsai: q.get('aivsai') === '1', speed: +(q.get('speed') || 1), fog: q.get('fog') !== '0', physics, mods, quality: ['high', 'medium', 'low'].includes(q.get('quality')) ? q.get('quality') : savedQ,
    atmo: q.get('atmo') ? q.get('atmo') !== '0' : savedAtmo, ambient: q.get('ambient') !== '0', grade: q.get('grade') || null,
    cam: q.get('cam') ? q.get('cam').split(',').map(Number) : null,
  };
  const game = new Game(document.getElementById('game'), opts, overlay);
  window.__game = game; window.__assets = assetStatus;
  const secs = +(q.get('seconds') || 0);
  if (secs > 0) game.fastForward(secs);
  document.getElementById('hud').style.display = '';
  loading.style.display = 'none';
  game.start();
  if (!window.__gameReady) { /* set by the loop after the first frames */ }
}

const auto = q.get('auto');
if (auto) {
  const [p, a] = auto.split(',');
  begin({ playerFaction: p || 'human', aiFaction: a || 'orc' });
} else {
  loading.style.display = 'none';
  overlay.showTitle(begin);
}
