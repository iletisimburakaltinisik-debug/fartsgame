// Loading screen: a progress bar driven by real loading steps plus a rotating gameplay tip. Browser only.
export const TIPS = [
  'Workers carry 12 gold or lumber per trip. Build the hall next to a mine to shorten the walk.',
  'Hold Shift while giving orders to queue them: move, attack, gather and attack-move all chain.',
  'Ctrl + 1..9 saves a control group. Tap the number twice to centre the camera on it.',
  'Space jumps to the last alert, again to your base. Period selects the next idle worker.',
  'Units on high ground see further and enemies shooting uphill miss a quarter of the time.',
  'Heroes level up from kills and neutral camps. Clear a camp early for items and experience.',
  'Farms raise your supply cap. Build one before you hit the limit, not after.',
  'Casters keep their mana between fights. Fireballs, sparks and raised bones win skirmishes.',
  'Arena: last hits give gold. Stay near allied creeps and let the towers pull aggro.',
  'Press Esc at any time to pause, change settings or restart the match.',
  'Dusk and night shorten your sight, but torches on buildings light the base.',
];

export class LoadingScreen {
  /** steps: [[id, label, weight], ...] */
  constructor(el, steps, title = 'Raising the banners') {
    this.el = el; this.steps = steps.map(([id, label, w]) => ({ id, label, w, done: 0 })); this.total = this.steps.reduce((a, s) => a + s.w, 0);
    el.className = 'ld'; el.style.display = 'flex'; el.setAttribute('role', 'status');
    el.innerHTML = `<div class="ld-box"><div class="ld-logo">Bannerfall</div><div class="ld-title">${title}</div>
      <div class="ld-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div>
      <div class="ld-line"><span id="ld-step"></span><b id="ld-pct">0%</b></div>
      <ul class="ld-steps">${this.steps.map((s) => `<li data-s="${s.id}"><i></i>${s.label}</li>`).join('')}</ul>
      <p class="ld-tip" id="ld-tip"></p></div>`;
    this.bar = el.querySelector('.ld-bar'); this.fill = el.querySelector('.ld-bar i'); this.stepEl = el.querySelector('#ld-step'); this.pctEl = el.querySelector('#ld-pct'); this.tipEl = el.querySelector('#ld-tip');
    this.tipI = Math.floor(Math.random() * TIPS.length); this.nextTip();
    this.timer = setInterval(() => this.nextTip(), 3500);
    this.set(this.steps[0].id, 0);
  }
  nextTip() { this.tipEl.classList.remove('in'); this.tipEl.textContent = 'Tip: ' + TIPS[this.tipI++ % TIPS.length]; void this.tipEl.offsetWidth; this.tipEl.classList.add('in'); }
  /** report progress `f` (0..1) inside the step `id`; earlier steps count as finished */
  set(id, f, text) {
    let acc = 0, seen = false;
    for (const s of this.steps) {
      if (s.id === id) { seen = true; s.done = Math.max(0, Math.min(1, f)); acc += s.w * s.done; this.stepEl.textContent = text || s.label; }
      else if (!seen) { s.done = 1; acc += s.w; } else s.done = 0;
      const li = this.el.querySelector(`li[data-s="${s.id}"]`); if (li) li.className = s.done >= 1 ? 'done' : s.id === id ? 'now' : '';
    }
    const pct = Math.round((acc / this.total) * 100);
    this.fill.style.width = pct + '%'; this.pctEl.textContent = pct + '%'; this.bar.setAttribute('aria-valuenow', pct);
  }
  finish() {
    this.set(this.steps[this.steps.length - 1].id, 1, 'Ready');
    clearInterval(this.timer);
    this.el.classList.add('out'); setTimeout(() => { this.el.style.display = 'none'; this.el.classList.remove('out'); this.el.innerHTML = ''; }, 260);
  }
}
