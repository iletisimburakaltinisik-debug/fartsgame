// Generative modal score: Karplus-Strong harp, soft pads, breathy flute, frame drums, low brass.
// scheduleMusic() is pure scheduling against any (Offline)AudioContext, so the same code runs
// live (look-ahead from Audio.update) and offline (tests).
import { noiseBuffer, pluckBuffer, mtof, mulberry32 } from './dsp.js';

const SCALES = {
  dorian: [0, 2, 3, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  ionian: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
};
const degMidi = (root, scale, idx) => root + SCALES[scale][((idx % 7) + 7) % 7] + 12 * Math.floor(idx / 7);

// original progressions (scale degrees, 0 = tonic)
export const MUSIC_MODES = {
  menu:    { root: 50, scale: 'dorian',   bpm: 66,  prog: [0, 6, 3, 0, 0, 2, 6, 4], pad: 0.9, harp: 0.55, harpPat: 'arp', flute: 0.45, bass: 1, drums: 0, bright: 0.55 },
  peace:   { root: 55, scale: 'dorian',   bpm: 78,  prog: [0, 3, 6, 0, 4, 3, 6, 0], pad: 0.7, harp: 0.65, harpPat: 'roll', flute: 0.3, bass: 1, drums: 0, bright: 0.6 },
  night:   { root: 52, scale: 'aeolian',  bpm: 52,  prog: [0, 5, 0, 6, 3, 0], pad: 1.0, harp: 0.2, harpPat: 'sparse', flute: 0.2, bass: 1, drums: 0, bright: 0.4, bells: 0.3 },
  battle:  { root: 50, scale: 'phrygian', bpm: 122, prog: [0, 0, 5, 6, 0, 0, 3, 1], pad: 0.55, harp: 0.8, harpPat: 'drive', flute: 0.18, bass: 2, drums: 2, brass: true, bright: 0.8 },
  victory: { root: 62, scale: 'ionian',   bpm: 96,  prog: [0, 3, 4, 0], pad: 0.9, harp: 0.9, harpPat: 'roll', flute: 0, bass: 1, drums: 1, brass: true, bright: 0.8, finite: 4,
    motif: [[[0, 0, 1], [1, 2, 1], [2, 4, 1], [3, 7, 1]], [[0, 7, 1.5], [1.5, 5, .5], [2, 3, 1], [3, 5, 1]], [[0, 4, 1], [1, 6, 1], [2, 8, 1], [3, 9, 1]], [[0, 7, 4]]] },
  defeat:  { root: 50, scale: 'aeolian',  bpm: 56,  prog: [0, 5, 3, 0], pad: 1.0, harp: 0.3, harpPat: 'sparse', flute: 0, bass: 1, drums: 1, brass: true, bright: 0.35, finite: 4, slowDrums: true,
    motif: [[[0, 7, 2], [2, 6, 2]], [[0, 5, 2], [2, 4, 2]], [[0, 3, 2], [2, 2, 2]], [[0, 0, 4]]] },
};
export const MUSIC_IDS = Object.keys(MUSIC_MODES);

// ------------------------------------------------------------------ instruments
const EPS = 0.0001;
function panNode(c, dest, pan) {
  const p = c.createStereoPanner(); p.pan.value = pan; p.connect(dest); return p;
}
export function harp(c, dest, t, midi, v = 0.4, pan = 0, bright = 0.55) {
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = pluckBuffer(c, midi, bright, 2.4, 0.9975);
  g.gain.value = v;
  s.connect(g); g.connect(panNode(c, dest, pan));
  s.start(t); s.stop(t + 2.4);
}
export function pad(c, dest, t, midi, dur, v = 0.1, pan = 0, bright = 700) {
  const g = c.createGain(), F = c.createBiquadFilter(), p = panNode(c, dest, pan), f = mtof(midi);
  F.type = 'lowpass'; F.Q.value = 0.5;
  F.frequency.setValueAtTime(bright * 0.5, t); F.frequency.linearRampToValueAtTime(bright * 1.4, t + dur * 0.5); F.frequency.linearRampToValueAtTime(bright * 0.6, t + dur);
  g.gain.setValueAtTime(EPS, t);
  g.gain.linearRampToValueAtTime(v, t + dur * 0.4);
  g.gain.linearRampToValueAtTime(v * 0.8, t + dur * 0.7);
  g.gain.linearRampToValueAtTime(EPS, t + dur);
  [[-9, 'sawtooth', 1], [8, 'sawtooth', 1], [0, 'sine', 1.3]].forEach(([det, type, m]) => {
    const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det;
    const og = c.createGain(); og.gain.value = m * 0.5; o.connect(og); og.connect(F);
    o.start(t); o.stop(t + dur + 0.05);
  });
  F.connect(g); g.connect(p);
}
export function flute(c, dest, t, midi, dur, v = 0.22, pan = 0.2) {
  const f = mtof(midi), p = panNode(c, dest, pan), env = c.createGain(), end = t + dur;
  env.gain.setValueAtTime(EPS, t);
  env.gain.linearRampToValueAtTime(v, t + 0.09);
  env.gain.setValueAtTime(v * 0.9, Math.max(t + 0.1, end - 0.14));
  env.gain.linearRampToValueAtTime(EPS, end + 0.1);
  env.connect(p);
  const vib = c.createOscillator(), vg = c.createGain();
  vib.frequency.value = 5.1; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(14, t + Math.min(0.5, dur)); vib.connect(vg);
  const o1 = c.createOscillator(), o2 = c.createOscillator(), g2 = c.createGain();
  o1.type = 'sine'; o2.type = 'triangle'; g2.gain.value = 0.16;
  o1.frequency.setValueAtTime(f * 0.972, t); o1.frequency.exponentialRampToValueAtTime(f, t + 0.07);
  o2.frequency.setValueAtTime(f * 2 * 0.972, t); o2.frequency.exponentialRampToValueAtTime(f * 2, t + 0.07);
  vg.connect(o1.detune); vg.connect(o2.detune);
  o1.connect(env); o2.connect(g2); g2.connect(env);
  const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain();
  n.buffer = noiseBuffer(c, 'white'); n.loop = true; nf.type = 'bandpass'; nf.frequency.value = Math.min(9000, f * 2.2); nf.Q.value = 2.5;
  ng.gain.setValueAtTime(0.5, t); ng.gain.exponentialRampToValueAtTime(0.18, t + 0.12);
  n.connect(nf); nf.connect(ng); ng.connect(env);
  for (const o of [o1, o2, vib]) { o.start(t); o.stop(end + 0.2); }
  n.start(t, 0.3); n.stop(end + 0.2);
}
export function brass(c, dest, t, midi, dur, v = 0.14, pan = 0) {
  const f = mtof(midi), g = c.createGain(), F = c.createBiquadFilter(), p = panNode(c, dest, pan);
  F.type = 'lowpass'; F.Q.value = 1;
  F.frequency.setValueAtTime(300, t); F.frequency.exponentialRampToValueAtTime(1800, t + Math.min(0.3, dur * 0.5));
  F.frequency.exponentialRampToValueAtTime(700, t + dur);
  g.gain.setValueAtTime(EPS, t); g.gain.linearRampToValueAtTime(v, t + 0.12); g.gain.setValueAtTime(v * 0.85, t + Math.max(0.13, dur - 0.15)); g.gain.linearRampToValueAtTime(EPS, t + dur + 0.1);
  [-6, 7].forEach((det) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(F); o.start(t); o.stop(t + dur + 0.15); });
  F.connect(g); g.connect(p);
}
export function bell(c, dest, t, midi, v = 0.1, pan = 0) {
  const f = mtof(midi), car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
  car.frequency.value = f; mod.frequency.value = f * 3.5;
  mg.gain.setValueAtTime(f * 3, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 2.2);
  g.gain.setValueAtTime(EPS, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(EPS, t + 2.6);
  mod.connect(mg); mg.connect(car.frequency); car.connect(g); g.connect(panNode(c, dest, pan));
  car.start(t); mod.start(t); car.stop(t + 2.7); mod.stop(t + 2.7);
}
export function drum(c, dest, t, kind = 'low', v = 0.6, pan = 0) {
  const p = panNode(c, dest, pan), g = c.createGain();
  g.connect(p);
  const f0 = kind === 'low' ? 118 : kind === 'mid' ? 170 : 220, f1 = kind === 'low' ? 52 : kind === 'mid' ? 88 : 130;
  const o = c.createOscillator(), og = c.createGain();
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.16);
  og.gain.setValueAtTime(EPS, t); og.gain.exponentialRampToValueAtTime(v, t + 0.004); og.gain.exponentialRampToValueAtTime(EPS, t + (kind === 'low' ? 0.42 : 0.25));
  o.connect(og); og.connect(g); o.start(t); o.stop(t + 0.5);
  // skin slap + body resonance
  const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain();
  n.buffer = noiseBuffer(c, 'pink'); n.loop = true; nf.type = 'bandpass'; nf.frequency.value = kind === 'slap' ? 1700 : 420; nf.Q.value = kind === 'slap' ? 0.9 : 1.4;
  ng.gain.setValueAtTime(EPS, t); ng.gain.exponentialRampToValueAtTime(v * (kind === 'slap' ? 0.9 : 0.5), t + 0.003); ng.gain.exponentialRampToValueAtTime(EPS, t + (kind === 'slap' ? 0.1 : 0.2));
  n.connect(nf); nf.connect(ng); ng.connect(g); n.start(t, (t * 7.3) % 1.5); n.stop(t + 0.3);
}

// ------------------------------------------------------------------ the composer
export function createMusicState(mode, seed = 1) {
  return { mode, bar: 0, t: null, r: mulberry32(seed * 7919 + 13), last: 7, done: false, tail: 0 };
}

function chordOf(cfg, deg) {
  return [degMidi(cfg.root, cfg.scale, deg), degMidi(cfg.root, cfg.scale, deg + 2), degMidi(cfg.root, cfg.scale, deg + 4), degMidi(cfg.root, cfg.scale, deg + 7)];
}

function scheduleBar(c, dest, cfg, st, t) {
  const r = st.r, spb = 60 / cfg.bpm, barDur = spb * 4, deg = cfg.prog[st.bar % cfg.prog.length], chord = chordOf(cfg, deg);
  const last = cfg.finite && st.bar === cfg.finite - 1;
  // pads (root, third, fifth), long and overlapping
  if (cfg.pad) {
    const d = last ? barDur * 2.2 : barDur * 1.25;
    chord.slice(0, 3).forEach((m, i) => pad(c, dest, t, m, d, 0.075 * cfg.pad, (i - 1) * 0.5, cfg.brass ? 900 : 650));
  }
  // bass: soft low sine note(s)
  if (cfg.bass) {
    const bm = chord[0] - 12;
    harp(c, dest, t, bm, 0.55, -0.1, 0.3);
    if (cfg.bass > 1) { harp(c, dest, t + spb * 2, bm, 0.45, -0.1, 0.3); harp(c, dest, t + spb * 3.5, chord[2] - 12, 0.35, -0.1, 0.3); }
  }
  // harp figures on eighths
  const steps = 8, sd = barDur / steps;
  const pool = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[3] + 12, chord[1] + 24, chord[2] + 24];
  let idx = 0;
  for (let s = 0; s < steps; s++) {
    let play = false, note;
    const pat = cfg.harpPat;
    if (pat === 'arp') { play = r() < cfg.harp || s % 4 === 0; const seq = [0, 1, 2, 3, 2, 1, 2, 4]; note = pool[seq[s]]; }
    else if (pat === 'roll') { play = r() < cfg.harp; const seq = [0, 2, 1, 3, 2, 4, 3, 5]; note = pool[seq[s]]; }
    else if (pat === 'drive') { play = s % 2 === 0 || r() < cfg.harp * 0.4; note = s % 4 === 0 ? chord[0] + 12 : pool[(idx++ + 1) % 4]; }
    else { play = s === 0 ? true : r() < cfg.harp * 0.35; note = pool[Math.floor(r() * 5)]; }
    if (!play) continue;
    const accent = s % 4 === 0 ? 1 : 0.75;
    harp(c, dest, t + s * sd + (r() - 0.5) * 0.012, note, (cfg.harpPat === 'sparse' ? 0.4 : 0.34) * accent * (0.85 + r() * 0.3), ((note % 12) / 12 - 0.5) * 0.9, cfg.bright);
  }
  if (cfg.bells && r() < cfg.bells) bell(c, dest, t + spb * (1 + Math.floor(r() * 3)), chord[2 + Math.floor(r() * 2)] + 24, 0.07, r() - 0.5);
  // flute phrase
  if (cfg.flute && r() < cfg.flute && !cfg.motif) {
    const n = 3 + Math.floor(r() * 3), lens = [1, 1.5, 0.5, 2, 1];
    let b = r() < 0.5 ? 0 : 1, idxS = st.last + Math.floor(r() * 5) - 2;
    for (let i = 0; i < n && b < 3.6; i++) {
      idxS = Math.max(3, Math.min(11, idxS + (r() < 0.5 ? 1 : -1) * (r() < 0.7 ? 1 : 2)));
      const bl = lens[Math.floor(r() * lens.length)] * (i === n - 1 ? 1.6 : 1);
      flute(c, dest, t + b * spb, degMidi(cfg.root, cfg.scale, idxS) + 12, bl * spb * 0.95, 0.2, 0.25);
      st.last = idxS; b += bl;
    }
  }
  // brass lead/stabs
  if (cfg.motif) {
    (cfg.motif[st.bar % cfg.motif.length]).forEach(([b, dg, len]) => {
      brass(c, dest, t + b * spb, degMidi(cfg.root, cfg.scale, dg) + 12, len * spb * 0.95, 0.12, 0);
      brass(c, dest, t + b * spb, degMidi(cfg.root, cfg.scale, dg + 2) + 12, len * spb * 0.95, 0.07, 0);
    });
    if (cfg.mode !== 'defeat') (cfg.motif[st.bar % cfg.motif.length]).forEach(([b, dg]) => bell(c, dest, t + b * spb, degMidi(cfg.root, cfg.scale, dg) + 24, 0.05, 0.3));
  } else if (cfg.brass && st.mode === 'battle') {
    // low brass stabs on the downbeats of every other bar
    if (st.bar % 2 === 0) {
      brass(c, dest, t, chord[0], spb * 1.6, 0.13, -0.2); brass(c, dest, t, chord[2] - 12, spb * 1.6, 0.09, 0.2);
      brass(c, dest, t + spb * 2.5, chord[0] + 7, spb * 0.8, 0.1, 0);
    }
  }
  // frame drums
  if (cfg.drums === 2) {
    const pat = [['low', 1], null, ['slap', 0.5], ['low', 0.55], ['low', 0.9], null, ['slap', 0.5], ['mid', 0.6]];
    pat.forEach((h, s) => { if (h) drum(c, dest, t + s * sd, h[0], h[1] * 0.75, h[0] === 'slap' ? 0.3 : -0.1); });
    if (st.bar % 4 === 3) for (let i = 0; i < 8; i++) drum(c, dest, t + barDur * 0.5 + i * sd * 0.5, i % 2 ? 'mid' : 'low', 0.35 + i * 0.07, (i % 2) * 0.4 - 0.2);
  } else if (cfg.drums === 1) {
    if (cfg.slowDrums) { drum(c, dest, t, 'low', 0.6, 0); drum(c, dest, t + spb * 2, 'low', 0.45, 0); }
    else if (st.bar === 0) for (let i = 0; i < 8; i++) drum(c, dest, t + i * spb * 0.5, i % 2 ? 'mid' : 'low', 0.3 + i * 0.05, (i % 2) * 0.3);
    else { drum(c, dest, t, 'low', 0.65, 0); drum(c, dest, t + spb * 2, 'low', 0.5, 0); drum(c, dest, t + spb * 3, 'slap', 0.3, 0.3); }
  }
  return barDur;
}

// Schedule whole bars until `until`. state.t is the start time of the next bar.
export function scheduleMusic(c, dest, mode, st, until) {
  const cfg = MUSIC_MODES[mode];
  if (!cfg || st.done) return;
  cfg.mode = mode;
  if (st.t == null) st.t = c.currentTime + 0.12;
  while (st.t < until && !st.done) {
    const dur = scheduleBar(c, dest, cfg, st, st.t);
    st.t += dur; st.bar++;
    if (cfg.finite && st.bar >= cfg.finite) { st.done = true; st.endsAt = st.t + dur * 1.2; }
  }
}
