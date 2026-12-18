// Tabbed settings panel (Graphics / Audio / Gameplay / Controls) shared by the title screen and the pause menu.
// Options apply live when a game is running (see store.js); options marked "next match" are stored and read at match start.
import { VOL_LABELS } from '../audio.js';
import { SPEEDS, getSetting, setSetting, resetSettings } from './store.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NEXT = '<span class="badge">Next match</span>';

export const CONTROLS = [
  ['Camera', [['Pan', 'W A S D / arrow keys / screen edge'], ['Zoom', 'Mouse wheel'], ['Drag-pan', 'Middle mouse drag'], ['Jump to alert / base', 'Space'], ['Jump to base', 'Home']]],
  ['Selection', [['Select / box select', 'Left click / drag'], ['Add to selection', 'Shift + click'], ['Same type on screen', 'Double click'], ['Control groups', 'Ctrl + 1..9 (tap twice to centre)'], ['Idle workers', 'Period (.)']]],
  ['Orders', [['Move / attack / gather', 'Right click'], ['Queue an order', 'Hold Shift'], ['Move / Stop / Hold', 'M / S / H'], ['Attack-move', 'A then left click'], ['Build menu / cancel', 'B / Esc'], ['Spell', 'F or the card hotkey']]],
  ['Arena', [['Abilities', 'Q W E R (Ctrl + key learns)'], ['Items', '1 - 6'], ['Shop / scoreboard', 'B / Tab'], ['Lock camera / hero', 'Y / F1']]],
  ['Menus', [['Pause', 'Esc'], ['Navigate menus', 'Arrow keys, Enter, Esc']]],
];

const seg = (id, opts, cur, extra = '') => `<div class="seg" role="radiogroup" id="${id}" ${extra}>${opts.map(([label, v]) => `<button type="button" role="radio" class="segb" data-v="${esc(v)}" aria-checked="${String(v) === String(cur)}">${esc(label)}</button>`).join('')}</div>`;
const row = (label, ctl, note = '', desc = '') => `<div class="srow"><div class="slabel"><b>${label}</b>${note ? ' ' + note : ''}${desc ? `<small>${desc}</small>` : ''}</div><div class="sctl">${ctl}</div></div>`;
const toggle = (id, on) => `<button type="button" role="switch" class="sw" id="${id}" aria-checked="${on}"><i></i></button>`;
const slider = (id, min, max, step, val, out) => `<div class="sl"><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output id="${id}-o">${out}</output></div>`;

/** Fills `host` with the panel. ctx: { game, sfx, onChange } */
export function mountSettings(host, ctx, startTab = 'graphics') {
  const { game, sfx } = ctx;
  const v = sfx?.vol || {};
  const tabs = [['graphics', 'Graphics'], ['audio', 'Audio'], ['gameplay', 'Gameplay'], ['controls', 'Controls']];
  const set = (n, val) => { setSetting(n, val, game); };
  const panes = {
    graphics: () => row('Quality', seg('s-quality', [['High', 'high'], ['Medium', 'medium'], ['Low', 'low']], getSetting('quality')), '', 'Shadow size, ambient occlusion and bloom.')
      + row('Models', seg('s-models', [['Artist (GLB)', 'glb'], ['Procedural', 'procedural']], getSetting('models')), NEXT, 'Which 3D models the match uses.')
      + row('Atmosphere', toggle('s-atmo', getSetting('atmo')), '', 'Height fog and floating particles.')
      + row('Post-processing', toggle('s-postfx', getSetting('postfx')), '', 'Bloom, colour grade and anti-aliasing.')
      + row('Fog of war', toggle('s-fogfx', getSetting('fogfx')), NEXT, 'Hidden and explored areas of the map.'),
    audio: () => `<div class="srow wide"><div class="slabel"><b>Sound</b></div><div class="sctl">${toggle('s-snd', sfx ? !sfx.muted : true)}</div></div>`
      + Object.keys(VOL_LABELS).map((k) => row(VOL_LABELS[k], slider('vol-' + k, 0, 100, 1, Math.round((v[k] ?? 0.8) * 100), Math.round((v[k] ?? 0.8) * 100)))).join(''),
    gameplay: () => row('Game speed', seg('s-speed', SPEEDS.map(([n, x]) => [`${n} ${x}x`, x]), getSetting('speed')), '', 'Simulation speed of the match.')
      + row('Edge scrolling', toggle('s-edge', getSetting('edge')), '', 'Pan when the mouse touches the screen edge.')
      + row('Edge scroll speed', slider('s-edgespeed', 0.4, 2.5, 0.1, getSetting('edgeSpeed'), getSetting('edgeSpeed').toFixed(1) + 'x'))
      + row('Camera pan speed', slider('s-panspeed', 0.4, 2.5, 0.1, getSetting('panSpeed'), getSetting('panSpeed').toFixed(1) + 'x'), '', 'Keyboard and edge panning.'),
    controls: () => `<div class="keys">${CONTROLS.map(([h, l]) => `<h4>${h}</h4>${l.map(([a, b]) => `<div class="krow"><span>${esc(a)}</span><kbd>${esc(b)}</kbd></div>`).join('')}`).join('')}</div>`,
  };
  host.innerHTML = `<div class="tabs" role="tablist">${tabs.map(([id, n]) => `<button type="button" role="tab" class="tab" data-tab="${id}" aria-selected="false">${n}</button>`).join('')}</div>
    <div class="spane" id="spane"></div>
    <div class="sfoot"><button type="button" class="btn ghost" id="s-reset">Reset to defaults</button><span class="hint">Settings save automatically. ${NEXT.replace('badge', 'badge inline')} options apply when the next match starts.</span></div>`;
  const pane = host.querySelector('#spane');
  const bindSeg = (id, name, parse = (x) => x) => {
    const el = pane.querySelector('#' + id); if (!el) return;
    el.onclick = (e) => { const b = e.target.closest('.segb'); if (!b) return; el.querySelectorAll('.segb').forEach((x) => x.setAttribute('aria-checked', String(x === b))); set(name, parse(b.dataset.v)); sfx?.play('select'); };
  };
  const bindToggle = (id, name, after) => {
    const el = pane.querySelector('#' + id); if (!el) return;
    el.onclick = () => { const on = el.getAttribute('aria-checked') !== 'true'; el.setAttribute('aria-checked', String(on)); if (name) set(name, on); after?.(on); sfx?.play('select'); };
  };
  const bindRange = (id, name, fmt) => {
    const el = pane.querySelector('#' + id); if (!el) return;
    el.oninput = () => { pane.querySelector(`#${id}-o`).textContent = fmt(+el.value); set(name, +el.value); };
  };
  const show = (id) => {
    host.querySelectorAll('.tab').forEach((t) => { const on = t.dataset.tab === id; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    pane.innerHTML = panes[id](); pane.dataset.tab = id; ctx.tab = id;
    bindSeg('s-quality', 'quality'); bindSeg('s-models', 'models'); bindSeg('s-speed', 'speed', Number);
    bindToggle('s-atmo', 'atmo'); bindToggle('s-postfx', 'postfx'); bindToggle('s-fogfx', 'fogfx'); bindToggle('s-edge', 'edge');
    bindRange('s-edgespeed', 'edgeSpeed', (x) => x.toFixed(1) + 'x'); bindRange('s-panspeed', 'panSpeed', (x) => x.toFixed(1) + 'x');
    if (sfx) {
      bindToggle('s-snd', null, () => { sfx.toggle(); const bt = document.getElementById('btn-sound'); if (bt) bt.textContent = sfx.muted ? 'Sound: Off' : 'Sound: On'; });
      pane.querySelectorAll('input[data-bus], input[id^="vol-"]').forEach((el) => {
        const bus = el.id.slice(4);
        el.oninput = () => { sfx.setVolume(bus, el.value / 100); pane.querySelector(`#${el.id}-o`).textContent = el.value; };
        // live preview: a short cue on the bus that was just changed (music is already audible in the menu)
        el.onchange = () => { if (bus === 'sfx') sfx.play('sword_hit'); else if (bus === 'ambient') sfx.play('ui_gold'); else if (bus !== 'music') sfx.play('select'); };
      });
    }
  };
  host.querySelectorAll('.tab').forEach((t) => { t.onclick = () => show(t.dataset.tab); });
  host.querySelector('#s-reset').onclick = () => { resetSettings(sfx, game); show(ctx.tab || startTab); const bt = document.getElementById('btn-sound'); if (bt && sfx) bt.textContent = sfx.muted ? 'Sound: Off' : 'Sound: On'; ctx.onChange?.(); };
  // PageUp / PageDown (and Q / E without focus in a field) switch tabs
  host.onkeydown = (e) => { const i = tabs.findIndex((t) => t[0] === ctx.tab); if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); show(tabs[(i + (e.key === 'PageDown' ? 1 : tabs.length - 1)) % tabs.length][0]); host.querySelector('.tab[aria-selected="true"]')?.focus(); } };
  show(startTab);
}
