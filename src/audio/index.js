// Bannerfall audio engine (AUDIO DESIGNER). All sound is synthesised in WebAudio; no files.
// Node-safe: importing / calling anything without AudioContext is a silent no-op.
import { webAudioAvailable, offlineAvailable, clamp, smooth, hashStr } from './dsp.js';
import { SFX_META, SFX_IDS, renderSfx } from './sfx.js';
import { createMixer, BUS_NAMES, DEFAULT_VOLUMES } from './mixer.js';
import { createMusicState, scheduleMusic, MUSIC_IDS } from './music.js';
import { createAmbience, ambienceWeights } from './ambience.js';

export { SFX_META, SFX_IDS, MUSIC_IDS, BUS_NAMES };
export { renderSfx } from './sfx.js';

const MAX_VOICES = 40;
const REF = 18, MAXD = 140; // full volume inside REF world units, culled beyond MAXD

export function createAudio(opts = {}) {
  const sfxRate = opts.sfxRate || 32000;
  const A = {
    ctx: null, mixer: null, unlocked: false, available: webAudioAvailable(),
    volumes: { ...DEFAULT_VOLUMES, ...(opts.volumes || {}) },
  };
  const buffers = {};                // id -> AudioBuffer[]
  const inflight = {};               // id -> Promise
  const voices = [];                 // active handles
  const lastPlay = {};               // id -> ctx time
  const L = { x: 0, y: 0, z: 0, rx: 1, rz: 0, has: false };
  let rngState = (opts.seed || 12345) >>> 0;
  const rnd = () => { rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0; return rngState / 4294967296; };

  // music / ambience state
  let music = null, retiring = [], musicMode = null;
  let amb = null, ambTarget = { timeOfDay: 0.5, zone: 'meadow', battle: 0 }, zoneW = { forest: 0, undead: 0 };
  let ambClock = 0, ambSched = 0, ambLast = null;
  let timer = null, renderQueue = null, renderedAll = false, muted = false;

  // ------------------------------------------------------------------ setup
  function ensureCtx() {
    if (A.ctx || !A.available) return A.ctx;
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      A.ctx = new AC({ latencyHint: 'interactive' });
      A.mixer = createMixer(A.ctx, A.volumes);
      amb = createAmbience(A.ctx, A.mixer.buses.ambient, opts.seed || 3);
    } catch (e) { A.ctx = null; A.available = false; }
    return A.ctx;
  }

  A.unlock = function unlock() {
    if (!A.available) return false;
    const c = ensureCtx();
    if (!c) return false;
    if (c.state !== 'running') { try { c.resume(); } catch (e) { /* ignore */ } }
    if (!A.unlocked) {
      A.unlocked = true;
      startPrerender();
      if (!timer && typeof setInterval === 'function') timer = setInterval(() => A.update(0.1), 120);
      if (ambTarget) A.setAmbience(ambTarget);
      if (musicMode) { const m = musicMode; musicMode = null; A.setMusic(m); }
    }
    return true;
  };

  function renderTake(id, take) {
    const key = id + '#' + take;
    if (inflight[key]) return inflight[key];
    inflight[key] = renderSfx(id, take, sfxRate).then((b) => { (buffers[id] || (buffers[id] = []))[take] = b; return b; }).catch(() => null);
    return inflight[key];
  }
  function startPrerender() {
    if (!offlineAvailable() || renderQueue) return;
    const jobs = [];
    const ids = SFX_IDS.slice().sort((a, b) => SFX_META[a].prio - SFX_META[b].prio);
    ids.forEach((id) => jobs.push([id, 0]));
    for (let t = 1; t < 4; t++) ids.forEach((id) => { if (SFX_META[id].takes > t) jobs.push([id, t]); });
    renderQueue = (async () => {
      for (const [id, t] of jobs) { await renderTake(id, t); await new Promise((r) => setTimeout(r, 0)); }
      renderedAll = true;
    })();
  }

  // ------------------------------------------------------------------ listener / spatial
  A.setListener = function setListener(camera, target) {
    const p = target || (camera && camera.position);
    if (p) { L.x = p.x || 0; L.y = p.y || 0; L.z = p.z || 0; L.has = true; }
    const e = camera && camera.matrixWorld && camera.matrixWorld.elements;
    if (e) {
      const x = e[0], z = e[2], n = Math.hypot(x, z);
      if (n > 1e-4) { L.rx = x / n; L.rz = z / n; }
    }
  };
  function spatial(h) {
    const p = h.pos;
    const dx = p.x - L.x, dy = ((p.y || 0) - L.y) * 0.3, dz = p.z - L.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    let g = 1;
    if (d > REF) g = Math.pow(REF / (REF + (d - REF) * 0.9), 1.3);
    g *= 1 - smooth(MAXD * 0.75, MAXD, d);
    h.sg = g; h.sp = clamp((dx * L.rx + dz * L.rz) / Math.max(d, 1), -1, 1) * Math.min(1, d / 8) * 0.9;
    h.sl = 1800 + 16000 * Math.pow(1 - smooth(REF, MAXD, d), 2);
  }
  function applySpatial(h, t, tc) {
    spatial(h);
    if (tc) {
      h.gain.gain.setTargetAtTime(h.vol * h.sg, t, tc); h.pan.pan.setTargetAtTime(h.sp, t, tc); h.lp.frequency.setTargetAtTime(h.sl * h.lpMul, t, tc);
    } else { h.gain.gain.setValueAtTime(h.vol * h.sg, t); h.pan.pan.setValueAtTime(h.sp, t); h.lp.frequency.setValueAtTime(h.sl * h.lpMul, t); }
  }

  // ------------------------------------------------------------------ one-shots
  function stub(id) { return { id, stopped: true, stub: true }; }

  function startVoice(h, buf) {
    const c = A.ctx, meta = SFX_META[h.id], t = c.currentTime + 0.005;
    const src = c.createBufferSource(), lp = c.createBiquadFilter(), gain = c.createGain(), pan = c.createStereoPanner();
    src.buffer = buf; src.playbackRate.value = h.rate; src.loop = !!meta.loop;
    lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = 20000;
    h.src = src; h.lp = lp; h.gain = gain; h.pan = pan; h.lpMul = h.spatial ? 1 : 1; h.start = t;
    h.dur = buf.duration / h.rate; h.end = meta.loop ? Infinity : t + h.dur;
    if (h.spatial) applySpatial(h, t, 0); else { gain.gain.value = h.vol; pan.pan.value = 0; lp.frequency.value = 18000 * (0.85 + rnd() * 0.15); }
    src.connect(lp); lp.connect(gain); gain.connect(pan); pan.connect(A.mixer.buses[meta.bus] || A.mixer.buses.sfx);
    src.onended = () => finish(h);
    src.start(t, 0);
    h.stopped = false; voices.push(h); lastPlay[h.id] = t;
  }
  function finish(h) {
    const i = voices.indexOf(h); if (i >= 0) voices.splice(i, 1);
    h.stopped = true;
    try { h.src.disconnect(); h.lp.disconnect(); h.gain.disconnect(); h.pan.disconnect(); } catch (e) { /* ok */ }
  }
  function steal(h, fade = 0.03) {
    if (h.stopped) return;
    const c = A.ctx, t = c.currentTime;
    h.stopped = true;
    try { h.gain.gain.cancelScheduledValues(t); h.gain.gain.setTargetAtTime(0, t, fade / 3); h.src.stop(t + fade * 2); } catch (e) { /* ok */ }
  }

  A.play = function play(id, o = {}) {
    const meta = SFX_META[id];
    if (!meta) return null;
    if (!A.ctx || !A.unlocked || muted) return stub(id);
    const c = A.ctx, now = c.currentTime;
    if (now - (lastPlay[id] ?? -9) < meta.cd) return stub(id);
    const h = { id, vol: (o.volume ?? 1), rate: 1, spatial: false, pos: null, stopped: true, loopH: !!meta.loop };
    if (o.position && meta.pos !== false || (o.position && o.force)) { h.pos = o.position; h.spatial = true; }
    if (h.spatial) { spatial(h); if (h.sg < 0.015) return stub(id); }
    h.rate = (o.pitch ?? 1) * (1 + (rnd() * 2 - 1) * meta.pv);
    // per-id limit: steal the oldest of this id
    let n = 0, oldest = null;
    for (const v of voices) if (v.id === id && !v.stopped) { n++; if (!oldest || v.start < oldest.start) oldest = v; }
    if (n >= meta.voices && oldest) steal(oldest);
    if (voices.length >= MAX_VOICES) { const v = voices.find((x) => !x.stopped && !SFX_META[x.id].loop); if (v) steal(v, 0.02); }
    const takes = buffers[id];
    let pool = takes ? takes.filter(Boolean) : [];
    if (pool.length) { startVoice(h, pool[Math.floor(rnd() * pool.length)]); return h; }
    // not rendered yet: render now and play if it arrives soon enough
    const req = now;
    h.pending = true;
    renderTake(id, 0).then((b) => { if (b && !h.cancelled && A.ctx.currentTime - req < 0.8) { h.pending = false; startVoice(h, b); } });
    return h;
  };
  A.stop = function stop(h) {
    if (!h || h.stub) return;
    h.cancelled = true;
    if (A.ctx && !h.stopped) steal(h, 0.05);
  };
  // move a positional / looping voice (e.g. fire_loop on a building)
  A.setPosition = function setPosition(h, pos) { if (h && !h.stub) { h.pos = pos; h.spatial = true; } };

  // ------------------------------------------------------------------ buses
  A.setVolume = function setVolume(bus, v) {
    if (!(bus in A.volumes)) return;
    A.volumes[bus] = clamp(+v || 0, 0, 1);
    if (A.mixer) A.mixer.buses[bus].gain.setTargetAtTime(A.volumes[bus], A.ctx.currentTime, 0.02);
  };
  A.getVolume = (bus) => A.volumes[bus];
  A.setMuted = function setMuted(m) {
    muted = !!m;
    if (A.mixer) A.mixer.out.gain.setTargetAtTime(muted ? 0 : 1, A.ctx.currentTime, 0.03);
  };

  // ------------------------------------------------------------------ ambience
  A.setAmbience = function setAmbience(p = {}) {
    ambTarget = { timeOfDay: p.timeOfDay ?? ambTarget.timeOfDay, zone: p.zone ?? ambTarget.zone, battle: p.battle ?? ambTarget.battle };
    if (!A.ctx || !A.unlocked) return;
    updateAmbience(0, true);
  };
  function updateAmbience(dt, force) {
    if (!amb) return;
    const k = 1 - Math.exp(-dt / 2.5);
    const tf = ambTarget.zone === 'forest' ? 1 : 0, tu = ambTarget.zone === 'undead' ? 1 : 0;
    zoneW.forest += (tf - zoneW.forest) * (force && !ambLast ? 1 : k);
    zoneW.undead += (tu - zoneW.undead) * (force && !ambLast ? 1 : k);
    ambClock += dt;
    const w = ambienceWeights(ambTarget, zoneW);
    if (force || ambClock > 0.25) {
      ambClock = 0;
      amb.setWeights(w, A.ctx.currentTime, ambLast ? 0.7 : 0.05);
      ambLast = w;
    }
    const now = A.ctx.currentTime;
    if (now + 1.0 > ambSched + 0.3) { amb.schedule(Math.max(ambSched, now), now + 1.0); ambSched = now + 1.0; }
  }

  // ------------------------------------------------------------------ music
  A.setMusic = function setMusic(mode) {
    if (mode === musicMode && !(music && music.st.done)) return;
    musicMode = mode || null;
    if (!A.ctx || !A.unlocked) return;
    const c = A.ctx, now = c.currentTime;
    if (music) {
      music.layer.gain.cancelScheduledValues(now);
      music.layer.gain.setTargetAtTime(0, now, 0.9);
      retiring.push({ layer: music.layer, until: now + 5 });
      music = null;
    }
    if (!mode || !MUSIC_IDS.includes(mode)) return;
    const layer = c.createGain(), fast = mode === 'victory' || mode === 'defeat';
    layer.gain.setValueAtTime(0.0001, now);
    layer.gain.linearRampToValueAtTime(1, now + (fast ? 0.3 : 2.8));
    layer.connect(A.mixer.musicIn);
    music = { mode, layer, st: createMusicState(mode, hashStr(mode) + Math.floor(now * 1000)) };
  };

  // ------------------------------------------------------------------ frame update
  A.update = function update(dt = 0.016) {
    if (!A.ctx || !A.unlocked) return;
    const c = A.ctx, now = c.currentTime;
    if (c.state === 'suspended') return;
    for (let i = voices.length - 1; i >= 0; i--) {
      const h = voices[i];
      if (h.spatial && !h.stopped) applySpatial(h, now, 0.05);
    }
    updateAmbience(dt, false);
    if (music) {
      scheduleMusic(c, music.layer, music.mode, music.st, now + 1.6);
      if (music.st.done && music.st.endsAt && now > music.st.endsAt) { retiring.push({ layer: music.layer, until: now + 3 }); music.layer.gain.setTargetAtTime(0, now, 0.7); music = null; }
    }
    for (let i = retiring.length - 1; i >= 0; i--) {
      if (now > retiring[i].until) { try { retiring[i].layer.disconnect(); } catch (e) { /* ok */ } retiring.splice(i, 1); }
    }
  };

  A.stats = () => ({
    available: A.available, unlocked: A.unlocked, state: A.ctx ? A.ctx.state : 'none', voices: voices.length,
    rendered: Object.keys(buffers).length, total: SFX_IDS.length, renderedAll, music: musicMode, sampleRate: A.ctx ? A.ctx.sampleRate : 0,
  });
  A.whenRendered = () => renderQueue || Promise.resolve();
  A.dispose = function dispose() { if (timer) clearInterval(timer); timer = null; if (A.ctx) { try { A.ctx.close(); } catch (e) { /* ok */ } } A.ctx = null; A.unlocked = false; };
  return A;
}

export default createAudio;
