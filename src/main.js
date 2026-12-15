// Entry point: title menu -> load assets -> start the game.
import { loadAssets, assetStatus } from './game/assets.js';
import { loadArt, getArt } from './game/art.js';
import { Overlay } from './game/overlay.js';
import { Game } from './game/game.js';
import { loadPhysics } from './game/physics.js';

const q = new URLSearchParams(location.search);
const overlay = new Overlay();
const loading = document.getElementById('loading');

async function begin(cfg) {
  loading.style.display = 'flex';
  await loadAssets();
  await loadArt();
  const physics = q.get('physics') !== '0' && (await loadPhysics());
  try { getArt()?.applyUITheme?.(document.documentElement); } catch { /* optional */ }
  await new Promise((r) => setTimeout(r, 30));
  const opts = {
    playerFaction: cfg.playerFaction, aiFaction: cfg.aiFaction,
    seed: +(q.get('seed') || 1), aivsai: q.get('aivsai') === '1', speed: +(q.get('speed') || 1), fog: q.get('fog') !== '0', physics,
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
