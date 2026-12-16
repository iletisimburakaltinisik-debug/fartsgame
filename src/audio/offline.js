// Offline rendering through the real mixer (limiter included) for tests and the audio.html report.
import { makeOffline, measure, offlineAvailable } from './dsp.js';
import { createMixer } from './mixer.js';
import { renderSfx, SFX_META } from './sfx.js';
import { createMusicState, scheduleMusic } from './music.js';
import { createAmbience, ambienceWeights } from './ambience.js';

const SR = 44100;

// one event (take) through sfx/ui bus + master chain. stress = N overlapping copies (limiter test)
export async function renderEventMix(id, { take = 0, stress = 1, sampleRate = SR } = {}) {
  if (!offlineAvailable()) return null;
  const meta = SFX_META[id], buf = await renderSfx(id, take, sampleRate);
  const tail = 0.3, len = (meta.dur + tail + (stress - 1) * 0.04) * sampleRate;
  const c = makeOffline(2, len, sampleRate), m = createMixer(c);
  for (let i = 0; i < stress; i++) {
    const s = c.createBufferSource(); s.buffer = buf; s.connect(m.buses[meta.bus]); s.start(i * 0.04);
  }
  const out = await c.startRendering();
  return { raw: measure(buf), mix: measure(out), buffer: out };
}
export async function renderMusicMix(mode, seconds = 14, sampleRate = SR) {
  const c = makeOffline(2, seconds * sampleRate, sampleRate), m = createMixer(c);
  const layer = c.createGain(); layer.connect(m.musicIn);
  const st = createMusicState(mode, 5);
  scheduleMusic(c, layer, mode, st, seconds);
  const out = await c.startRendering();
  return { mix: measure(out), buffer: out, bars: st.bar };
}
export async function renderAmbienceMix(params, seconds = 12, sampleRate = SR) {
  const c = makeOffline(2, seconds * sampleRate, sampleRate), m = createMixer(c);
  const amb = createAmbience(c, m.buses.ambient, 3);
  amb.setWeights(ambienceWeights(params), 0, 0);
  amb.schedule(0, seconds);
  const out = await c.startRendering();
  return { mix: measure(out), buffer: out };
}
