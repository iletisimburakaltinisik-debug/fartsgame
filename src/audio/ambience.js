// Layered ambience: continuous synthesised loops (wind, leaves, crickets, whispers, drone,
// battle clamour) plus randomly scheduled one-shots (birds, owls, frogs, moans, distant clashes).
// Works against any (Offline)AudioContext so it can be rendered offline for tests.
import { noiseBuffer, smooth, clamp, mulberry32 } from './dsp.js';

// map the contract's { timeOfDay, zone, battle } to layer weights
export function ambienceWeights(p, zoneState) {
  const t = clamp(p.timeOfDay ?? 0.5, 0, 1), v = -Math.cos(2 * Math.PI * t); // -1 midnight .. +1 noon
  const day = smooth(-0.35, 0.25, v), night = 1 - smooth(-0.55, 0.1, v);
  const z = zoneState || { forest: p.zone === 'forest' ? 1 : 0, undead: p.zone === 'undead' ? 1 : 0 };
  return { day, night, forest: z.forest, undead: z.undead, battle: clamp(p.battle ?? 0, 0, 1) };
}

function lfo(c, type, rate, depth, target, start) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = rate; g.gain.value = depth;
  o.connect(g); g.connect(target); o.start(start);
  return o;
}
function noiseSrc(c, color, off) {
  const s = c.createBufferSource(); s.buffer = noiseBuffer(c, color); s.loop = true; s.loopStart = 0; s.start(0, off); return s;
}
function filt(c, type, f, q = 1) { const F = c.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = q; return F; }
function gainN(c, v = 0) { const g = c.createGain(); g.gain.value = v; return g; }

export function createAmbience(c, dest, seed = 1) {
  const r = mulberry32(seed * 131 + 7), t0 = c.currentTime || 0;
  const L = {};
  const sources = [];
  const out = gainN(c, 1); out.connect(dest);

  // wind: pink noise through a wandering bandpass
  { const s = noiseSrc(c, 'pink', 0.1), F = filt(c, 'bandpass', 380, 0.7), g = gainN(c, 0); s.connect(F); F.connect(g); g.connect(out);
    lfo(c, 'sine', 0.06, 160, F.frequency, t0); lfo(c, 'sine', 0.11, 0.35, g.gain, t0); L.wind = g; sources.push(s); }
  // low air body
  { const s = noiseSrc(c, 'brown', 0.7), F = filt(c, 'lowpass', 220, 0.5), g = gainN(c, 0); s.connect(F); F.connect(g); g.connect(out); L.air = g; sources.push(s); }
  // leaves / grass rustle (day + forest)
  { const s = noiseSrc(c, 'white', 0.4), F = filt(c, 'highpass', 2600, 0.5), F2 = filt(c, 'bandpass', 4600, 0.5), g = gainN(c, 0), am = gainN(c, 0.5);
    s.connect(F); F.connect(F2); F2.connect(am); am.connect(g); g.connect(out);
    lfo(c, 'sine', 0.27, 0.35, am.gain, t0); lfo(c, 'sine', 0.9, 0.12, am.gain, t0); L.leaves = g; sources.push(s); }
  { const s = noiseSrc(c, 'pink', 1.1), F = filt(c, 'bandpass', 1300, 0.9), g = gainN(c, 0), am = gainN(c, 0.5);
    s.connect(F); F.connect(am); am.connect(g); g.connect(out); lfo(c, 'sine', 0.18, 0.4, am.gain, t0); L.canopy = g; sources.push(s); }
  // crickets: carrier pulsed by a fast square, gated by slow bursts
  { const g = gainN(c, 0); g.connect(out); L.crickets = g;
    [[4300, 31, 0.5], [4700, 27, 0.37], [5100, 35, 0.43]].forEach(([f, rate, burst], i) => {
      const car = c.createOscillator(); car.frequency.value = f; car.type = 'sine';
      const v1 = gainN(c, 0.5), v2 = gainN(c, 0.5), lvl = gainN(c, 0.22);
      lfo(c, 'square', rate, 0.5, v1.gain, t0); lfo(c, 'sine', burst, 0.5, v2.gain, t0);
      car.connect(v1); v1.connect(v2); v2.connect(lvl); lvl.connect(g); car.start(t0 + i * 0.13);
      lfo(c, 'sine', 0.04 + i * 0.013, 12, car.frequency, t0);
    }); }
  // undead whispers: formant-ish bandpass noise drifting in pitch
  { const s = noiseSrc(c, 'white', 0.9), g = gainN(c, 0), trem = gainN(c, 0.5);
    [[900, 9], [2300, 11]].forEach(([f, q], i) => { const F = filt(c, 'bandpass', f, q); s.connect(F); F.connect(trem);
      lfo(c, 'sine', 0.13 + i * 0.09, f * 0.35, F.frequency, t0); });
    lfo(c, 'sine', 0.37, 0.4, trem.gain, t0); trem.connect(g); g.connect(out); L.whispers = g; sources.push(s); }
  // undead drone: detuned low saws, slowly breathing filter
  { const g = gainN(c, 0), F = filt(c, 'lowpass', 190, 1.4);
    [[55, 0], [55.4, 0], [82.4, 5], [41.2, -4]].forEach(([f, d]) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; const og = gainN(c, 0.25); o.connect(og); og.connect(F); o.start(t0); });
    lfo(c, 'sine', 0.08, 90, F.frequency, t0); F.connect(g); g.connect(out); L.drone = g; }
  // battle clamour: band-limited noise with ragged amplitude + low rumble
  { const s = noiseSrc(c, 'pink', 0.5), F = filt(c, 'bandpass', 650, 0.5), am = gainN(c, 0.5), g = gainN(c, 0);
    s.connect(F); F.connect(am); am.connect(g); g.connect(out); lfo(c, 'sine', 3.7, 0.25, am.gain, t0); lfo(c, 'sine', 7.9, 0.15, am.gain, t0);
    const s2 = noiseSrc(c, 'brown', 1.3), F2 = filt(c, 'lowpass', 140, 0.7), g2 = gainN(c, 0.9); s2.connect(F2); F2.connect(g2); g2.connect(g);
    L.battle = g; sources.push(s, s2); }

  const nx = { bird: 0, owl: 2, frog: 1, moan: 3, clash: 0.2, wolf: 4 };
  let W = { day: 0, night: 0, forest: 0, undead: 0, battle: 0 };
  const api = {
    out, layers: L,
    // set layer gains. tc = smoothing time constant (0 -> immediate)
    setWeights(w, t = c.currentTime, tc = 0) {
      W = w;
      const und = 1 - 0.9 * w.undead, set = (node, v) => { if (tc > 0) node.gain.setTargetAtTime(v, t, tc); else node.gain.setValueAtTime(v, t); };
      set(L.wind, 0.2 * (1 - 0.4 * w.undead) * (0.6 + 0.4 * w.day));
      set(L.air, 0.35 * (0.5 + 0.5 * w.night));
      set(L.leaves, 0.2 * w.day * (0.3 + 0.7 * w.forest) * und + 0.06 * w.forest);
      set(L.canopy, 0.1 * w.forest * (0.5 + 0.5 * w.day));
      set(L.crickets, 0.5 * w.night * und * (1 - 0.3 * w.forest) * (1 - 0.8 * w.battle));
      set(L.whispers, 0.2 * w.undead);
      set(L.drone, 0.5 * w.undead + 0.05 * w.night);
      set(L.battle, 0.3 * w.battle);
    },
    // schedule one-shot events in [from, to)
    schedule(from, to) {
      const w = W;
      const rate = { bird: w.day * (0.6 + 0.4 * w.forest) * (1 - w.undead) * (1 - 0.7 * w.battle), owl: w.night * (0.4 + 0.6 * w.forest) * (1 - w.undead), frog: w.night * (0.3 + 0.7 * w.forest) * (1 - w.undead), moan: w.undead, clash: w.battle, wolf: w.night * (0.3 + 0.7 * w.forest) * (1 - w.undead) * 0.5 };
      const gap = { bird: 1.4, owl: 7, frog: 2.4, moan: 6, clash: 0.45, wolf: 30 };
      for (const k of Object.keys(nx)) {
        if (nx[k] < from - 2) nx[k] = from;
        while (nx[k] < to) {
          const t = Math.max(nx[k], from);
          if (rate[k] > 0.05 && r() < clamp(rate[k], 0, 1) * 1.2) EVT[k](c, out, t, r, rate[k]);
          nx[k] += gap[k] * (0.5 + r()) / Math.max(0.25, rate[k]);
        }
      }
    },
    stop() { for (const s of sources) { try { s.stop(); } catch (e) { /* already stopped */ } } try { out.disconnect(); } catch (e) { /* ok */ } },
  };
  return api;
}

const EV = 0.0001;
function pan(c, dest, p) { const n = c.createStereoPanner(); n.pan.value = p; n.connect(dest); return n; }
const EVT = {
  bird(c, dest, t, r, lvl) {
    const d = pan(c, dest, r() * 1.6 - 0.8), base = 2400 + r() * 2400, n = 2 + Math.floor(r() * 4), sp = 0.07 + r() * 0.08, up = r() < 0.5;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(), g = c.createGain(), ts = t + i * sp, f0 = base * (1 + (up ? i : -i) * 0.06), dl = 0.05 + r() * 0.04;
      o.frequency.setValueAtTime(f0, ts); o.frequency.exponentialRampToValueAtTime(f0 * (1.25 + r() * 0.5), ts + dl);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.9, ts + dl * 1.6);
      g.gain.setValueAtTime(EV, ts); g.gain.exponentialRampToValueAtTime(0.05 * (0.5 + lvl * 0.5), ts + 0.012); g.gain.exponentialRampToValueAtTime(EV, ts + dl * 1.7);
      const vb = c.createOscillator(), vg = c.createGain(); vb.frequency.value = 38; vg.gain.value = f0 * 0.05; vb.connect(vg); vg.connect(o.frequency);
      o.connect(g); g.connect(d); o.start(ts); vb.start(ts); o.stop(ts + dl * 1.8); vb.stop(ts + dl * 1.8);
    }
  },
  owl(c, dest, t, r) {
    const d = pan(c, dest, r() * 1.4 - 0.7), f = 330 + r() * 70, F = c.createBiquadFilter(); F.type = 'lowpass'; F.frequency.value = 900; F.connect(d);
    [[0, 0.28, 1], [0.38, 0.6, 0.85]].forEach(([o0, dl, a]) => {
      const o = c.createOscillator(), g = c.createGain(), ts = t + o0;
      o.frequency.setValueAtTime(f * 1.05, ts); o.frequency.exponentialRampToValueAtTime(f * 0.92, ts + dl);
      g.gain.setValueAtTime(EV, ts); g.gain.exponentialRampToValueAtTime(0.1 * a, ts + 0.07); g.gain.exponentialRampToValueAtTime(EV, ts + dl);
      o.connect(g); g.connect(F); o.start(ts); o.stop(ts + dl + 0.05);
    });
    if (r() < 0.5) { const o = c.createOscillator(), g = c.createGain(), ts = t + 1.1; o.frequency.value = f * 0.9; g.gain.setValueAtTime(EV, ts); g.gain.exponentialRampToValueAtTime(0.07, ts + 0.06); g.gain.exponentialRampToValueAtTime(EV, ts + 0.5); o.connect(g); g.connect(F); o.start(ts); o.stop(ts + 0.55); }
  },
  frog(c, dest, t, r) {
    const d = pan(c, dest, r() * 1.8 - 0.9), F = c.createBiquadFilter(); F.type = 'bandpass'; F.frequency.value = 520 + r() * 300; F.Q.value = 4; F.connect(d);
    const n = 2 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const ts = t + i * 0.16, o = c.createOscillator(), g = c.createGain(), am = c.createOscillator(), ag = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(190, ts); o.frequency.exponentialRampToValueAtTime(130, ts + 0.1);
      am.frequency.value = 70; ag.gain.value = 0.5; am.connect(ag); ag.connect(g.gain);
      g.gain.setValueAtTime(0.5, ts); // base for AM; envelope applied by out gain
      const e = c.createGain(); e.gain.setValueAtTime(EV, ts); e.gain.exponentialRampToValueAtTime(0.06, ts + 0.015); e.gain.exponentialRampToValueAtTime(EV, ts + 0.12);
      o.connect(g); g.connect(e); e.connect(F); o.start(ts); am.start(ts); o.stop(ts + 0.14); am.stop(ts + 0.14);
    }
  },
  moan(c, dest, t, r) {
    const d = pan(c, dest, r() * 1.6 - 0.8), f = 110 + r() * 50, dur = 2 + r() * 1.5, F = c.createBiquadFilter(); F.type = 'bandpass'; F.frequency.value = 650; F.Q.value = 3; F.connect(d);
    const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    car.type = 'sawtooth'; car.frequency.setValueAtTime(f, t); car.frequency.exponentialRampToValueAtTime(f * 0.6, t + dur);
    mod.frequency.value = 5; mg.gain.value = 6; mod.connect(mg); mg.connect(car.frequency);
    g.gain.setValueAtTime(EV, t); g.gain.exponentialRampToValueAtTime(0.08, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(EV, t + dur);
    car.connect(g); g.connect(F); car.start(t); mod.start(t); car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
  },
  clash(c, dest, t, r, lvl) {
    const d = pan(c, dest, r() * 1.8 - 0.9), F = c.createBiquadFilter(); F.type = 'lowpass'; F.frequency.value = 2400; F.connect(d);
    const f = 900 + r() * 1400, nz = c.createBufferSource(), ng = c.createGain(), nf = c.createBiquadFilter();
    [1, 2.76, 5.4].forEach((m, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(EV, t); g.gain.exponentialRampToValueAtTime(0.06 / (i + 1), t + 0.002); g.gain.exponentialRampToValueAtTime(EV, t + 0.25 / (i + 1)); o.connect(g); g.connect(F); o.start(t); o.stop(t + 0.3); });
    nz.buffer = noiseBuffer(c, 'white'); nz.loop = true; nf.type = 'bandpass'; nf.frequency.value = 1800; nf.Q.value = 0.8;
    ng.gain.setValueAtTime(EV, t); ng.gain.exponentialRampToValueAtTime(0.08, t + 0.002); ng.gain.exponentialRampToValueAtTime(EV, t + 0.05);
    nz.connect(nf); nf.connect(ng); ng.connect(F); nz.start(t, r()); nz.stop(t + 0.1);
    if (r() < 0.25 * lvl) { // distant shout
      const o = c.createOscillator(), g = c.createGain(), B = c.createBiquadFilter(), ts = t + 0.05; B.type = 'bandpass'; B.frequency.value = 800; B.Q.value = 3;
      o.type = 'sawtooth'; o.frequency.setValueAtTime(150 + r() * 80, ts); o.frequency.exponentialRampToValueAtTime(100, ts + 0.5);
      g.gain.setValueAtTime(EV, ts); g.gain.exponentialRampToValueAtTime(0.05, ts + 0.08); g.gain.exponentialRampToValueAtTime(EV, ts + 0.5);
      o.connect(B); B.connect(g); g.connect(F); o.start(ts); o.stop(ts + 0.55);
    }
  },
  wolf(c, dest, t, r) {
    const d = pan(c, dest, r() * 1.6 - 0.8), F = c.createBiquadFilter(); F.type = 'lowpass'; F.frequency.value = 1400; F.connect(d);
    const o = c.createOscillator(), g = c.createGain(), vb = c.createOscillator(), vg = c.createGain(), f = 380 + r() * 80;
    o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.6, t + 0.9); o.frequency.linearRampToValueAtTime(f * 1.3, t + 2.4);
    vb.frequency.value = 5.5; vg.gain.value = 9; vb.connect(vg); vg.connect(o.frequency);
    g.gain.setValueAtTime(EV, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.7); g.gain.exponentialRampToValueAtTime(EV, t + 2.5);
    o.connect(g); g.connect(F); o.start(t); vb.start(t); o.stop(t + 2.6); vb.stop(t + 2.6);
  },
};
