// Tiny procedural WebAudio cues.
export class Sfx {
  constructor() { this.ctx = null; this.muted = false; this.last = {}; this.vol = 0.25; }
  ensure() {
    if (this.ctx) return this.ctx;
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    return this.ctx;
  }
  toggle() { this.muted = !this.muted; return this.muted; }
  tone(freq, dur, type = 'sine', gain = 1, slide = 0, delay = 0) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(this.vol * gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, gain = 1, freq = 800) {
    const c = this.ctx; if (!c) return;
    const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = this.vol * gain;
    s.buffer = buf; s.connect(f); f.connect(g); g.connect(c.destination); s.start();
  }
  play(name) {
    if (this.muted || !this.ensure()) return;
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < 70) return;
    this.last[name] = now;
    switch (name) {
      case 'select': this.tone(520, 0.07, 'triangle', 0.6); break;
      case 'order': this.tone(330, 0.06, 'square', 0.35); this.tone(440, 0.07, 'square', 0.3, 0, 0.05); break;
      case 'hit': this.noise(0.09, 0.5, 1800); break;
      case 'death': this.tone(180, 0.3, 'sawtooth', 0.35, -120); break;
      case 'built': this.tone(392, 0.12, 'triangle', 0.7); this.tone(523, 0.12, 'triangle', 0.7, 0, 0.12); this.tone(659, 0.2, 'triangle', 0.7, 0, 0.24); break;
      case 'place': this.noise(0.15, 0.6, 500); this.tone(150, 0.12, 'square', 0.4); break;
      case 'error': this.tone(140, 0.18, 'sawtooth', 0.5); break;
      case 'train': this.tone(440, 0.08, 'triangle', 0.6); this.tone(587, 0.14, 'triangle', 0.6, 0, 0.09); break;
      case 'fire': this.noise(0.5, 1, 900); this.tone(110, 0.4, 'sawtooth', 0.4, -50); break;
      case 'zap': this.tone(1200, 0.25, 'sawtooth', 0.4, -900); this.noise(0.15, 0.4, 4000); break;
      case 'raise': this.tone(90, 0.7, 'sine', 0.8, 120); break;
      case 'collapse': this.noise(0.8, 1, 400); break;
      case 'alert': this.tone(300, 0.15, 'square', 0.5); this.tone(250, 0.2, 'square', 0.5, 0, 0.16); break;
      case 'coin': this.tone(1320, 0.06, 'triangle', 0.3); break;
      case 'victory': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.8, 0, i * 0.18)); break;
      case 'defeat': [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.35, 'sawtooth', 0.5, 0, i * 0.25)); break;
      default: break;
    }
  }
}
