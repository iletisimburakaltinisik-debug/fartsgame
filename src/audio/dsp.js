// Low-level DSP helpers for the Bannerfall audio engine. Node-safe: nothing here
// touches window/AudioContext at import time.

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function webAudioAvailable() {
  return typeof globalThis.AudioContext !== 'undefined' || typeof globalThis.webkitAudioContext !== 'undefined';
}
export function offlineAvailable() {
  return typeof globalThis.OfflineAudioContext !== 'undefined' || typeof globalThis.webkitOfflineAudioContext !== 'undefined';
}
export function makeOffline(channels, length, sampleRate) {
  const O = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  return new O(channels, Math.max(1, Math.ceil(length)), sampleRate);
}

// ---- per-context caches ---------------------------------------------------
const caches = new WeakMap();
function cacheOf(ctx) {
  let c = caches.get(ctx);
  if (!c) { c = { noise: {}, curves: {}, impulses: {}, plucks: {} }; caches.set(ctx, c); }
  return c;
}

// 2 s mono noise loops: 'white' | 'pink' | 'brown'
export function noiseBuffer(ctx, color = 'white') {
  const c = cacheOf(ctx);
  if (c.noise[color]) return c.noise[color];
  const n = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const r = mulberry32(color === 'white' ? 11 : color === 'pink' ? 22 : 33);
  if (color === 'white') {
    for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
  } else if (color === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = r() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
  } else {
    let last = 0;
    for (let i = 0; i < n; i++) { last = (last + 0.02 * (r() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  }
  // seamless loop: crossfade the last 2000 samples with the first ones
  const X = Math.min(2000, n >> 2);
  for (let i = 0; i < X; i++) { const w = i / X; d[n - X + i] = d[n - X + i] * (1 - w) + d[i] * w; }
  c.noise[color] = buf;
  return buf;
}

// waveshaper curve: soft saturation, k = drive
export function distCurve(ctx, k = 8) {
  const c = cacheOf(ctx), key = 'd' + k;
  if (c.curves[key]) return c.curves[key];
  const n = 1024, a = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; a[i] = Math.tanh(x * k) / Math.tanh(k); }
  c.curves[key] = a;
  return a;
}
// final safety clip: linear to 0.75, smooth knee to 0.93 (never exceeds)
export function limiterCurve(ctx) {
  const c = cacheOf(ctx);
  if (c.curves.lim) return c.curves.lim;
  const n = 4097, a = new Float32Array(n), knee = 0.75, top = 0.93;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, ax = Math.abs(x);
    let y = ax;
    if (ax > knee) y = knee + (top - knee) * Math.tanh((ax - knee) / (top - knee));
    a[i] = Math.sign(x) * y;
  }
  c.curves.lim = a;
  return a;
}

// generated stereo impulse response (dark exponential tail)
export function impulse(ctx, dur = 1.6, decay = 3.2, bright = 0.6, seed = 5) {
  const c = cacheOf(ctx), key = `${dur}|${decay}|${bright}|${seed}`;
  if (c.impulses[key]) return c.impulses[key];
  const n = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch), r = mulberry32(seed + ch * 101);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const a = clamp(bright * (1 - t * 0.85), 0.03, 1); // tail gets darker
      lp += a * ((r() * 2 - 1) - lp);
      d[i] = lp * Math.pow(1 - t, decay) * (i < 90 ? i / 90 : 1);
    }
  }
  c.impulses[key] = buf;
  return buf;
}

// Karplus-Strong plucked string, cached Float32Array per (midi, brightness, sr)
export function pluckSamples(midi, sr, bright = 0.5, dur = 3, damp = 0.9965) {
  const f = mtof(midi), D = sr / f - 0.5;
  const N = Math.max(2, Math.floor(D - 0.5)), d = D - N, C = (1 - d) / (1 + d);
  const dl = new Float32Array(N), r = mulberry32((midi * 7919 + Math.floor(bright * 100)) | 0);
  let lp = 0;
  for (let i = 0; i < N; i++) { lp += (0.15 + bright * 0.85) * ((r() * 2 - 1) - lp); dl[i] = lp * 2; }
  const n = Math.floor(sr * dur), out = new Float32Array(n);
  let p = 0, prev = dl[N - 1], oPrev = 0, vPrev = 0, peak = 0;
  const g = Math.min(damp, 0.9992 - 0.00002 * f / 10);
  for (let i = 0; i < n; i++) {
    const cur = dl[p];
    const v = g * 0.5 * (cur + prev);
    prev = cur;
    const o = C * (v - oPrev) + vPrev;
    vPrev = v; oPrev = o;
    dl[p] = o; p = p + 1 === N ? 0 : p + 1;
    out[i] = o; const a = Math.abs(o); if (a > peak) peak = a;
  }
  const norm = peak > 0 ? 0.9 / peak : 1, fade = Math.floor(sr * 0.25);
  for (let i = 0; i < n; i++) { let m = norm; if (i > n - fade) m *= (n - i) / fade; out[i] *= m; }
  return out;
}
export function pluckBuffer(ctx, midi, bright = 0.5, dur = 3, damp = 0.9965) {
  const c = cacheOf(ctx), key = `${midi}|${bright}|${dur}|${damp}`;
  if (c.plucks[key]) return c.plucks[key];
  const s = pluckSamples(midi, ctx.sampleRate, bright, dur, damp);
  const buf = ctx.createBuffer(1, s.length, ctx.sampleRate);
  buf.getChannelData(0).set(s);
  c.plucks[key] = buf;
  return buf;
}

export function sanitize(buf, targetPeak) {
  let peak = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) { const v = d[i]; if (!(v === v) || !isFinite(v)) d[i] = 0; else if (Math.abs(v) > peak) peak = Math.abs(v); }
  }
  if (targetPeak && peak > 1e-6) {
    const m = targetPeak / peak;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] *= m; }
  }
  return peak;
}
export function measure(buf) {
  let peak = 0, sum = 0, n = 0, nan = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) { const v = d[i]; if (v !== v || !isFinite(v)) { nan++; continue; } const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; n++; }
  }
  return { peak, rms: n ? Math.sqrt(sum / n) : 0, nan, duration: buf.length / buf.sampleRate };
}
