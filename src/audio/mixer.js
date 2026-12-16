// Mixer buses: sfx / music / ambient / ui -> master -> soft-knee brickwall limiter (WaveShaper, peak <= ~0.94).
// (Chrome's DynamicsCompressor was measured to crush short transients by ~10 dB, so the limiter is a static
// soft-knee shaper at 2x oversampling; level discipline comes from per-id normalisation, bus gains and voice caps.)
import { impulse, limiterCurve } from './dsp.js';

export const BUS_NAMES = ['master', 'music', 'sfx', 'ambient', 'ui'];
export const DEFAULT_VOLUMES = { master: 0.8, music: 0.7, sfx: 0.9, ambient: 0.6, ui: 0.8 };

export function createMixer(c, volumes = DEFAULT_VOLUMES) {
  const m = { c, buses: {} };
  const mk = (name) => { const g = c.createGain(); g.gain.value = volumes[name] ?? 1; m.buses[name] = g; return g; };
  const master = mk('master'), sfx = mk('sfx'), music = mk('music'), ambient = mk('ambient'), ui = mk('ui');

  const clip = c.createWaveShaper(); clip.curve = limiterCurve(c); clip.oversample = '2x';
  const out = c.createGain(); out.gain.value = 1;
  sfx.connect(master); ui.connect(master); ambient.connect(master); music.connect(master);
  master.connect(clip); clip.connect(out); out.connect(c.destination);

  // music reverb send (hall)
  const musicIn = c.createGain(), conv = c.createConvolver(), wet = c.createGain();
  conv.buffer = impulse(c, 2.4, 2.6, 0.5, 21); wet.gain.value = 0.38;
  musicIn.connect(music); musicIn.connect(conv); conv.connect(wet); wet.connect(music);
  m.musicIn = musicIn; m.master = master; m.clip = clip; m.out = out;
  return m;
}
