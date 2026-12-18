// Settings store: every persisted option, its localStorage key, default, and how it is applied to a running game.
// Pure data + localStorage (no DOM), so it imports cleanly in Node. Existing keys keep working:
//   bannerfall.gfx (alias bannerfall.quality), .atmo, .vol (written by Sfx), .models, .speed
// New keys: .postfx .fogfx .edge .edgespeed .panspeed .setup (last match choices)
export const SPEEDS = [['Normal', 1], ['Fast', 1.25], ['Faster', 1.5]];

export const DEFS = {
  quality:   { key: 'bannerfall.gfx', alias: 'bannerfall.quality', def: 'high', when: 'live', parse: (v) => (['high', 'medium', 'low'].includes(v) ? v : null) },
  atmo:      { key: 'bannerfall.atmo', def: true, when: 'live', bool: true },
  postfx:    { key: 'bannerfall.postfx', def: true, when: 'live', bool: true },
  fogfx:     { key: 'bannerfall.fogfx', def: true, when: 'next', bool: true },
  models:    { key: 'bannerfall.models', def: 'glb', when: 'next', parse: (v) => (v === 'procedural' || v === 'glb' ? v : null) },
  speed:     { key: 'bannerfall.speed', def: 1.25, when: 'live', parse: (v) => (SPEEDS.some((s) => s[1] === +v) ? +v : null) },
  edge:      { key: 'bannerfall.edge', def: true, when: 'live', bool: true },
  edgeSpeed: { key: 'bannerfall.edgespeed', def: 1, when: 'live', parse: (v) => (+v >= 0.4 && +v <= 2.5 ? +v : null) },
  panSpeed:  { key: 'bannerfall.panspeed', def: 1, when: 'live', parse: (v) => (+v >= 0.4 && +v <= 2.5 ? +v : null) },
};
const ls = () => { try { return globalThis.localStorage || null; } catch { return null; } };

export function getSetting(name) {
  const d = DEFS[name], s = ls(); if (!d || !s) return d?.def;
  try {
    let raw = s.getItem(d.key); if (raw === null && d.alias) raw = s.getItem(d.alias);
    if (raw === null) return d.def;
    if (d.bool) return raw !== '0';
    const v = d.parse ? d.parse(raw) : raw;
    return v === null || v === undefined ? d.def : v;
  } catch { return d.def; }
}
export function setSetting(name, value, game) {
  const d = DEFS[name], s = ls(); if (!d) return;
  try {
    const raw = d.bool ? (value ? '1' : '0') : String(value);
    s?.setItem(d.key, raw); if (d.alias) s?.setItem(d.alias, raw);
  } catch { /* ignore */ }
  if (game) applyToGame(name, value, game);
}
/** live application; options marked `next` only take effect when a match starts */
export function applyToGame(name, v, g) {
  switch (name) {
    case 'quality': g.setQuality(v); break;
    case 'atmo': g.setAtmosphere(v); break;
    case 'postfx': g.postfxOn = !!v; break;
    case 'speed': g.speed = +v; break;
    case 'edge': g.cam.edgePan = !!v; break;
    case 'edgeSpeed': g.cam.edgeSpeed = +v; break;
    case 'panSpeed': g.cam.panSpeed = +v; break;
    default: break;
  }
}
/** restore every option (and the volume sliders) to its default */
export function resetSettings(sfx, game) {
  const s = ls();
  for (const [name, d] of Object.entries(DEFS)) {
    try { s?.removeItem(d.key); if (d.alias) s?.removeItem(d.alias); } catch { /* ignore */ }
    if (game) applyToGame(name, d.def, game);
  }
  if (sfx) {
    try { s?.removeItem('bannerfall.vol'); } catch { /* ignore */ }
    for (const k of Object.keys(sfx.vol)) sfx.setVolume(k, DEFAULT_VOL[k]);
    if (sfx.muted) sfx.toggle();
  }
}
export const DEFAULT_VOL = { master: 0.8, music: 0.7, sfx: 0.9, ambient: 0.6, ui: 0.8 };

// last setup choices (skirmish / arena)
export const DEFAULT_SETUP = { mode: 'rts', playerFaction: 'human', aiFaction: 'orc', hero: 'human_hero', teams: '1v1', enemy: 'orc', seed: 1 };
export function loadSetup() {
  const out = { ...DEFAULT_SETUP };
  try {
    const j = JSON.parse(ls()?.getItem('bannerfall.setup') || 'null');
    if (j && typeof j === 'object') {
      const F = ['human', 'orc', 'undead'];
      if (['rts', 'arena'].includes(j.mode)) out.mode = j.mode;
      if (F.includes(j.playerFaction)) out.playerFaction = j.playerFaction;
      if (F.includes(j.aiFaction)) out.aiFaction = j.aiFaction;
      if (F.includes(j.enemy)) out.enemy = j.enemy;
      if (F.map((f) => f + '_hero').includes(j.hero)) out.hero = j.hero;
      if (['1v1', '2v2', '3v3'].includes(j.teams)) out.teams = j.teams;
      if (Number.isFinite(+j.seed) && +j.seed >= 1) out.seed = Math.floor(+j.seed);
    }
  } catch { /* ignore */ }
  return out;
}
export function saveSetup(cfg) { try { ls()?.setItem('bannerfall.setup', JSON.stringify(cfg)); } catch { /* ignore */ } }
