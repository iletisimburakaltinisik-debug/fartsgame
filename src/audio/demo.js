// audio.html test page: buttons per event, ambience, music, volumes, positional demo, offline level report.
import { createAudio, SFX_META, SFX_IDS, MUSIC_IDS } from './index.js';
import { renderEventMix, renderMusicMix, renderAmbienceMix } from './offline.js';

const $ = (id) => document.getElementById(id);
const audio = createAudio();
window.__audio = audio;

// ---- events
const groups = {
  UI: ['ui_click', 'ui_hover', 'ui_error', 'ui_place', 'ui_gold', 'ui_alert', 'ack_human', 'ack_orc', 'ack_undead'],
  Combat: ['sword_hit', 'axe_hit', 'blunt_hit', 'bite', 'bow_fire', 'arrow_hit', 'throw', 'cast', 'fireball', 'explosion', 'lightning', 'shadow', 'heal', 'mana', 'death_human', 'death_orc', 'death_undead', 'death_beast'],
  Economy: ['chop', 'tree_fall', 'mine', 'hammer', 'building_done', 'collapse', 'fire_loop'],
  'Heroes / loot': ['levelup', 'item_drop', 'item_pickup', 'item_rare', 'potion', 'respawn', 'gold_pop', 'ability_rally', 'ability_slam', 'ability_drain', 'ability_aegis', 'ability_roar', 'ability_chill', 'ult_sunlance', 'ult_rampage', 'ult_requiem'],
  'Arena / match': ['horn_wave', 'tower_shot', 'core_hit', 'victory', 'defeat'],
};
const loops = {};
for (const [g, ids] of Object.entries(groups)) {
  const h = document.createElement('div'); h.innerHTML = `<div style="color:#778;margin:6px 0 2px">${g}</div>`;
  const row = document.createElement('div'); row.className = 'btns';
  for (const id of ids) {
    const b = document.createElement('button'); b.textContent = id; b.dataset.id = id;
    b.onclick = () => {
      audio.unlock();
      if (SFX_META[id].loop) { if (loops[id]) { audio.stop(loops[id]); loops[id] = null; b.classList.remove('on'); } else { loops[id] = audio.play(id, { position: { x: 0, y: 0, z: 0 } }); b.classList.add('on'); } return; }
      audio.play(id, { position: { x: 0, y: 0, z: 0 } });
    };
    row.appendChild(b);
  }
  h.appendChild(row); $('events').appendChild(h);
}
const missing = SFX_IDS.filter((id) => !Object.values(groups).flat().includes(id));
if (missing.length) $('log').textContent += 'ids not in button list: ' + missing.join(', ') + '\n';

// ---- volumes
for (const bus of ['master', 'music', 'sfx', 'ambient', 'ui']) {
  const r = document.createElement('div'); r.className = 'row';
  r.innerHTML = `<label>${bus}</label><input type="range" min="0" max="1" step="0.01" value="${audio.getVolume(bus)}"><span>${audio.getVolume(bus).toFixed(2)}</span>`;
  const inp = r.querySelector('input'), sp = r.querySelector('span');
  inp.oninput = () => { audio.setVolume(bus, +inp.value); sp.textContent = (+inp.value).toFixed(2); };
  $('vols').appendChild(r);
}

// ---- ambience
const ambState = { timeOfDay: 0.5, zone: 'meadow', battle: 0 };
const pushAmb = () => audio.setAmbience(ambState);
{
  const t = document.createElement('div'); t.className = 'row';
  t.innerHTML = `<label>timeOfDay</label><input type="range" id="tod" min="0" max="1" step="0.005" value="0.5"><span id="todv">0.50</span>`;
  $('amb').appendChild(t);
  $('tod').oninput = (e) => { ambState.timeOfDay = +e.target.value; $('todv').textContent = ambState.timeOfDay.toFixed(2); audio.unlock(); pushAmb(); };
  const z = document.createElement('div'); z.className = 'row'; z.innerHTML = '<label>zone</label>';
  for (const name of ['meadow', 'forest', 'undead']) {
    const b = document.createElement('button'); b.textContent = name; if (name === 'meadow') b.classList.add('on');
    b.onclick = () => { ambState.zone = name; [...z.querySelectorAll('button')].forEach((x) => x.classList.toggle('on', x === b)); audio.unlock(); pushAmb(); };
    z.appendChild(b);
  }
  $('amb').appendChild(z);
  const bt = document.createElement('div'); bt.className = 'row';
  bt.innerHTML = `<label>battle</label><input type="range" id="bat" min="0" max="1" step="0.01" value="0"><span id="batv">0.00</span>`;
  $('amb').appendChild(bt);
  $('bat').oninput = (e) => { ambState.battle = +e.target.value; $('batv').textContent = ambState.battle.toFixed(2); audio.unlock(); pushAmb(); };
  const pr = document.createElement('div'); pr.className = 'btns';
  [['noon', 0.5, 'meadow', 0], ['dusk', 0.77, 'meadow', 0], ['midnight', 0, 'meadow', 0], ['night forest', 0.02, 'forest', 0], ['undead land', 0.1, 'undead', 0], ['battle', 0.5, 'meadow', 1]].forEach(([n, tod, zone, bat]) => {
    const b = document.createElement('button'); b.textContent = n;
    b.onclick = () => { Object.assign(ambState, { timeOfDay: tod, zone, battle: bat }); $('tod').value = tod; $('todv').textContent = tod.toFixed(2); $('bat').value = bat; $('batv').textContent = bat.toFixed(2);
      [...z.querySelectorAll('button')].forEach((x) => x.classList.toggle('on', x.textContent === zone)); audio.unlock(); pushAmb(); };
    pr.appendChild(b);
  });
  $('amb').appendChild(pr);
}

// ---- music
{
  const mk = (name, mode) => { const b = document.createElement('button'); b.textContent = name; b.onclick = () => { audio.unlock(); audio.setMusic(mode); [...$('music').children].forEach((x) => x.classList.toggle('on', x === b)); }; $('music').appendChild(b); };
  mk('off', null); MUSIC_IDS.forEach((m) => mk(m, m));
}

// ---- positional demo
const cv = $('circle'), cx = cv.getContext('2d');
let orbit = null, ang = 0, lastEv = 0, listenerCam = { position: { x: 0, y: 30, z: 0 } };
SFX_IDS.filter((id) => SFX_META[id].pos).forEach((id) => { const o = document.createElement('option'); o.value = id; o.textContent = id; $('posEvent').appendChild(o); });
$('posEvent').value = 'sword_hit';
$('posR').oninput = () => { $('posRv').textContent = $('posR').value; };
$('posGo').onclick = () => { audio.unlock(); orbit = orbit ? null : true; $('posGo').textContent = orbit ? 'stop orbit' : 'start orbit'; };
function drawCircle(p) {
  const R = +$('posR').value, scale = 140 / Math.max(R, 20);
  cx.clearRect(0, 0, 300, 300);
  cx.strokeStyle = '#2c3a60'; cx.beginPath(); cx.arc(150, 150, R * scale, 0, 7); cx.stroke();
  cx.strokeStyle = '#243'; cx.beginPath(); cx.arc(150, 150, 18 * scale, 0, 7); cx.stroke();
  cx.fillStyle = '#7ad98a'; cx.beginPath(); cx.arc(150, 150, 6, 0, 7); cx.fill();
  cx.fillStyle = '#f0b050'; cx.beginPath(); cx.arc(150 + p.x * scale, 150 + p.z * scale, 6, 0, 7); cx.fill();
  cx.fillStyle = '#889'; cx.fillText('L', 144, 140);
}
// ---- frame loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  audio.setListener(listenerCam, { x: 0, y: 0, z: 0 });
  const R = +$('posR').value;
  if (orbit) {
    ang += dt * 0.9;
    const p = { x: Math.cos(ang) * R, y: 0, z: Math.sin(ang) * R };
    if (now - lastEv > 450) { lastEv = now; audio.play($('posEvent').value, { position: p }); }
    drawCircle(p);
    $('posInfo').textContent = `x ${p.x.toFixed(0)}  z ${p.z.toFixed(0)}`;
  } else drawCircle({ x: Math.cos(ang) * R, z: Math.sin(ang) * R });
  audio.update(dt);
  const s = audio.stats();
  $('stats').textContent = `ctx ${s.state}  sr ${s.sampleRate}\nrendered ${s.rendered}/${s.total}${s.renderedAll ? ' (all takes)' : ''}  voices ${s.voices}\nmusic ${s.music}`;
  requestAnimationFrame(frame);
}
$('unlock').onclick = () => { audio.unlock(); $('unlock').textContent = 'audio unlocked'; };
requestAnimationFrame(frame);

// ---- offline level report
const f = (x, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : 'NaN');
async function runReport({ quiet = false } = {}) {
  const rows = [], t0 = performance.now();
  const hdr = ['name', 'kind', 'dur s', 'raw peak', 'mix peak', 'mix rms', 'stress peak (x8)', 'NaN', 'silent', 'clip', 'flags'];
  for (const id of SFX_IDS) {
    const takes = SFX_META[id].takes, tk = [];
    for (let t = 0; t < takes; t++) tk.push(await renderEventMix(id, { take: t }));
    const st = await renderEventMix(id, { take: 0, stress: 8 });
    const m = tk[0].mix, raw = tk[0].raw;
    const allNaN = tk.reduce((a, x) => a + x.raw.nan + x.mix.nan, 0) + st.mix.nan;
    const silent = Math.max(...tk.map((x) => x.raw.rms)) < 0.003;
    const clip = Math.max(st.mix.peak, ...tk.map((x) => x.mix.peak)) >= 0.99;
    rows.push({ name: id, kind: 'event', dur: SFX_META[id].dur, rawPeak: raw.peak, peak: m.peak, rms: m.rms, stress: st.mix.peak, nan: allNaN, silent, clip, takes, takesRms: tk.map((x) => x.raw.rms) });
  }
  for (const mode of MUSIC_IDS) {
    const r = await renderMusicMix(mode, mode === 'victory' || mode === 'defeat' ? 12 : 16);
    rows.push({ name: 'music:' + mode, kind: 'music', dur: r.mix.duration, rawPeak: r.mix.peak, peak: r.mix.peak, rms: r.mix.rms, stress: NaN, nan: r.mix.nan, silent: r.mix.rms < 0.003, clip: r.mix.peak >= 0.99, bars: r.bars });
  }
  const amb = [['day meadow', { timeOfDay: 0.5, zone: 'meadow', battle: 0 }], ['night meadow', { timeOfDay: 0, zone: 'meadow', battle: 0 }], ['day forest', { timeOfDay: 0.5, zone: 'forest', battle: 0 }], ['night forest', { timeOfDay: 0.02, zone: 'forest', battle: 0 }], ['undead', { timeOfDay: 0.1, zone: 'undead', battle: 0 }], ['battle', { timeOfDay: 0.5, zone: 'meadow', battle: 1 }]];
  for (const [n, p] of amb) {
    const r = await renderAmbienceMix(p, 14);
    rows.push({ name: 'amb:' + n, kind: 'ambience', dur: r.mix.duration, rawPeak: r.mix.peak, peak: r.mix.peak, rms: r.mix.rms, stress: NaN, nan: r.mix.nan, silent: r.mix.rms < 0.003, clip: r.mix.peak >= 0.99 });
  }
  const tbl = document.createElement('table');
  tbl.innerHTML = '<tr>' + hdr.map((h) => `<th>${h}</th>`).join('') + '</tr>' + rows.map((r) => `<tr><td>${r.name}</td><td>${r.kind}</td><td>${f(r.dur, 2)}</td><td>${f(r.rawPeak)}</td><td class="${r.clip ? 'bad' : ''}">${f(r.peak)}</td><td>${f(r.rms, 4)}</td><td>${f(r.stress)}</td><td class="${r.nan ? 'bad' : ''}">${r.nan}</td><td class="${r.silent ? 'bad' : ''}">${r.silent ? 'SILENT' : 'ok'}</td><td>${r.clip ? 'CLIP' : 'ok'}</td><td></td></tr>`).join('');
  $('table').innerHTML = ''; $('table').appendChild(tbl);
  const bad = rows.filter((r) => r.nan || r.silent || r.clip);
  $('reportInfo').textContent = `${rows.length} rows in ${((performance.now() - t0) / 1000).toFixed(1)} s, problems: ${bad.length}`;
  window.__audioReport = rows;
  return rows;
}
$('report').onclick = () => runReport();
window.__runReport = runReport;
window.__audioReady = true;
