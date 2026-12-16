// Synthesis kit: building blocks that wire WebAudio nodes into a (Offline)AudioContext.
import { noiseBuffer, distCurve, impulse, mulberry32, pluckBuffer, mtof } from './dsp.js';

const VOWELS = {
  a: [[730, 9], [1090, 10], [2440, 12]],
  o: [[570, 9], [840, 10], [2410, 12]],
  u: [[300, 8], [870, 10], [2240, 12]],
  e: [[530, 9], [1840, 10], [2480, 12]],
  i: [[270, 8], [2290, 10], [3010, 12]],
};
const EPS = 0.0001;
const mx = (v) => Math.max(EPS, v);

export function makeKit(c, out, seed = 1, opts = {}) {
  const r = mulberry32(seed);
  const rr = (a, b) => a + (b - a) * r();
  const T0 = 0.004;
  let dst = out;
  if (opts.reverb) {
    const { wet = 0.3, dur = 1.4, decay = 3, bright = 0.6 } = opts.reverb;
    const inp = c.createGain(), conv = c.createConvolver(), wg = c.createGain();
    conv.buffer = impulse(c, dur, decay, bright);
    wg.gain.value = wet;
    inp.connect(out); inp.connect(conv); conv.connect(wg); wg.connect(out);
    dst = inp;
  }
  const k = { c, r, rr, out, T0, get dst() { return dst; } };

  // gain envelope node: exponential attack/decay
  k.env = (t, a, dur, g, dest) => {
    const e = c.createGain(), p = e.gain;
    t += T0;
    p.setValueAtTime(EPS, t);
    if (a >= dur) { p.exponentialRampToValueAtTime(mx(g), t + dur * 0.9); }
    else { p.exponentialRampToValueAtTime(mx(g), t + Math.max(0.001, a)); p.exponentialRampToValueAtTime(EPS, t + dur); }
    e.connect(dest || dst);
    return e;
  };

  // oscillator with pitch slide, optional lowpass sweep and vibrato
  k.osc = ({ t = 0, type = 'sine', f = 440, f2, dur = 0.3, a = 0.004, g = 0.5, det = 0, lp, lp2, vib, dest } = {}) => {
    const o = c.createOscillator(), e = k.env(t, a, dur, g, dest);
    o.type = type;
    const ts = t + T0;
    o.frequency.setValueAtTime(mx(f), ts);
    if (f2) o.frequency.exponentialRampToValueAtTime(mx(f2), ts + dur);
    if (det) o.detune.value = det;
    let node = o;
    if (lp) {
      const F = c.createBiquadFilter(); F.type = 'lowpass'; F.Q.value = 0.8;
      F.frequency.setValueAtTime(lp, ts);
      if (lp2) F.frequency.exponentialRampToValueAtTime(mx(lp2), ts + dur);
      o.connect(F); node = F;
    }
    node.connect(e);
    if (vib) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = vib.rate || 5; lg.gain.value = vib.depth || 8; // cents
      l.connect(lg); lg.connect(o.detune); l.start(ts); l.stop(ts + dur + 0.05);
    }
    o.start(ts); o.stop(ts + dur + 0.05);
    return e;
  };

  // filtered noise with optional cutoff sweep
  k.noise = ({ t = 0, dur = 0.2, color = 'white', filter = 'bandpass', f = 1000, f2, q = 1, a = 0.003, g = 0.5, dest } = {}) => {
    const s = c.createBufferSource(), F = c.createBiquadFilter(), e = k.env(t, a, dur, g, dest);
    s.buffer = noiseBuffer(c, color); s.loop = true;
    F.type = filter; F.Q.value = q;
    const ts = t + T0;
    F.frequency.setValueAtTime(mx(f), ts);
    if (f2) F.frequency.exponentialRampToValueAtTime(mx(f2), ts + dur);
    s.connect(F); F.connect(e);
    s.start(ts, r() * 1.5); s.stop(ts + dur + 0.05);
    return e;
  };

  // metallic inharmonic partials with individual decays
  k.ring = ({ t = 0, f = 1000, ratios = [1, 2.76, 5.4, 8.93], dec = 0.3, g = 0.3, dest } = {}) => {
    ratios.forEach((q, i) => {
      const fq = f * q * (1 + (r() - 0.5) * 0.01);
      if (fq > 15000) return;
      k.osc({ t, f: fq, dur: dec / (1 + i * 0.55), a: 0.001, g: g / (1 + i * 0.6), dest });
    });
  };

  // 2-op FM voice
  k.fm = ({ t = 0, fc = 440, fc2, ratio = 2, idx = 3, idx2 = 0, dur = 0.5, a = 0.004, g = 0.4, dest } = {}) => {
    const ts = t + T0, e = k.env(t, a, dur, g, dest), car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain();
    car.frequency.setValueAtTime(mx(fc), ts);
    if (fc2) car.frequency.exponentialRampToValueAtTime(mx(fc2), ts + dur);
    mod.frequency.setValueAtTime(mx((fc2 ? (fc + fc2) / 2 : fc) * ratio), ts);
    mg.gain.setValueAtTime(mx(idx * fc * ratio), ts);
    mg.gain.exponentialRampToValueAtTime(mx(Math.max(idx2, 0.001) * fc * ratio), ts + dur);
    mod.connect(mg); mg.connect(car.frequency); car.connect(e);
    car.start(ts); mod.start(ts); car.stop(ts + dur + 0.05); mod.stop(ts + dur + 0.05);
    return e;
  };

  // vocal grunt: glottal saw + breath noise through vowel formants, pitch drop, optional roughness
  k.formant = ({ t = 0, f0 = 150, f1 = 80, dur = 0.5, g = 0.6, vow = 'a', vow2, rough = 0.2, breath = 0.3, a = 0.02, shift = 1, dest } = {}) => {
    const ts = t + T0, e = k.env(t, a, dur, g, dest);
    const mixer = c.createGain(); mixer.connect(e);
    const forms = VOWELS[vow], forms2 = VOWELS[vow2 || vow];
    const src = c.createGain(); src.gain.value = 1;
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'sawtooth';
    for (const o of [o1, o2]) { o.frequency.setValueAtTime(mx(f0), ts); o.frequency.exponentialRampToValueAtTime(mx(f1), ts + dur); }
    o2.detune.value = 12 + rough * 40;
    o1.connect(src); o2.connect(src);
    const nz = c.createBufferSource(), ng = c.createGain();
    nz.buffer = noiseBuffer(c, 'white'); nz.loop = true; ng.gain.value = breath * 1.5;
    nz.connect(ng);
    function bp(inp, fa, fb, q, i) {
      const F = c.createBiquadFilter(), gg = c.createGain();
      F.type = 'bandpass'; F.Q.value = q;
      F.frequency.setValueAtTime(fa, ts); F.frequency.linearRampToValueAtTime(fb * (f1 / f0 < 0.8 ? 0.93 : 1), ts + dur);
      gg.gain.value = i === 0 ? 1.4 : i === 1 ? 0.8 : 0.4;
      inp.connect(F); F.connect(gg); gg.connect(mixer);
    }
    let vsrc = src;
    if (rough > 0) { // amplitude roughness (growl)
      const l = c.createOscillator(), lg = c.createGain(), am = c.createGain();
      l.frequency.value = 28 + rough * 30; lg.gain.value = rough * 0.55;
      am.gain.value = 1 - rough * 0.3;
      l.connect(lg); lg.connect(am.gain); src.connect(am); vsrc = am;
      l.start(ts); l.stop(ts + dur + 0.05);
    }
    forms.forEach(([fq, qq], i) => bp(vsrc, fq * shift, forms2[i][0] * shift, qq, i));
    forms.forEach(([fq, qq], i) => bp(ng, fq * shift, forms2[i][0] * shift, qq, i));
    o1.start(ts); o2.start(ts); nz.start(ts, r()); o1.stop(ts + dur + 0.05); o2.stop(ts + dur + 0.05); nz.stop(ts + dur + 0.05);
    return e;
  };

  // raw sample array -> buffer source
  k.buf = (samples, { t = 0, g = 1, dest, filter, f = 1000, q = 1, f2, dur } = {}) => {
    const b = c.createBuffer(1, samples.length, c.sampleRate);
    b.getChannelData(0).set(samples);
    const s = c.createBufferSource(), e = c.createGain();
    s.buffer = b; e.gain.value = g;
    let n = s;
    if (filter) {
      const F = c.createBiquadFilter(); F.type = filter; F.Q.value = q; F.frequency.setValueAtTime(f, t + T0);
      if (f2 && dur) F.frequency.exponentialRampToValueAtTime(mx(f2), t + T0 + dur);
      s.connect(F); n = F;
    }
    n.connect(e); e.connect(dest || dst);
    s.start(t + T0);
    return e;
  };

  // sparse crackle impulses (fire, debris, sparks)
  k.crackle = ({ t = 0, dur = 1, rate = 40, g = 0.5, f = 3000, q = 0.8, filter = 'bandpass', decayMs = 6, f2, dest, bias = 0.5 } = {}) => {
    const n = Math.floor(c.sampleRate * dur), s = new Float32Array(n), dn = Math.max(8, decayMs * 0.001 * c.sampleRate);
    let i = 0;
    while (i < n) {
      i += Math.floor(-Math.log(1 - r() * 0.999) * c.sampleRate / rate);
      const amp = Math.pow(r(), 1 + bias * 2) * (r() < 0.5 ? -1 : 1), len = Math.floor(dn * (0.4 + r() * 1.6));
      for (let j = 0; j < len * 3 && i + j < n; j++) s[i + j] += amp * Math.exp(-j / len) * (j & 1 ? -0.6 : 1);
    }
    return k.buf(s, { t, g, dest, filter, f, q, f2, dur });
  };

  // bone rattle: clustered clicks of damped resonances
  k.rattle = ({ t = 0, n = 18, spread = 0.5, g = 0.5, f = 2600, dest } = {}) => {
    const len = Math.floor(c.sampleRate * (spread + 0.1)), s = new Float32Array(len);
    for (let i = 0; i < n; i++) {
      const pos = Math.floor(Math.pow(r(), 1.4) * spread * c.sampleRate), fq = f * (0.5 + r() * 1.3), a = (0.3 + r() * 0.7) * (r() < 0.5 ? -1 : 1);
      const dl = 0.002 + r() * 0.006;
      for (let j = 0; j < c.sampleRate * dl * 5 && pos + j < len; j++) s[pos + j] += a * Math.exp(-j / (c.sampleRate * dl)) * Math.sin(2 * Math.PI * fq * j / c.sampleRate);
    }
    return k.buf(s, { t, g, dest, filter: 'highpass', f: 900 });
  };

  k.pluck = ({ t = 0, midi = 60, g = 0.6, bright = 0.5, dur = 2.5, damp, dest } = {}) => {
    const s = c.createBufferSource(), e = c.createGain();
    s.buffer = pluckBuffer(c, midi, bright, 1.6, damp); e.gain.value = g;
    s.connect(e); e.connect(dest || dst);
    s.start(t + T0); s.stop(t + T0 + dur);
    return e;
  };

  // route sources through a saturator: returns the input node
  k.dist = (amt = 6, dest, post = 1) => {
    const w = c.createWaveShaper(), g = c.createGain();
    w.curve = distCurve(c, amt); w.oversample = '2x'; g.gain.value = post;
    w.connect(g); g.connect(dest || dst);
    return w;
  };
  k.mtof = mtof;
  return k;
}
