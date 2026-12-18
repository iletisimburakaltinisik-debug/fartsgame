// Keyboard navigation for the menus: arrows move focus spatially between focusable items, Enter / Space activate cards,
// Esc calls the current screen's back handler. One shared tooltip for [data-tip] elements. Browser only (call from functions).
const FOCUSABLE = 'button:not([disabled]), [role="button"]:not([aria-disabled="true"]), [role="tab"], [role="radio"], input:not([disabled]), select:not([disabled]), [data-nav]';

export class MenuNav {
  constructor() { this.root = null; this.onBack = null; this.on = (e) => this.key(e); window.addEventListener('keydown', this.on, true); this.tip = null; this.bindTip(); }
  /** make `root` the active screen; `onBack` runs on Esc; the first `[data-default]` (else first item) gets focus */
  set(root, onBack, focus = true) {
    this.root = root; this.onBack = onBack || null;
    if (focus) requestAnimationFrame(() => { if (this.root !== root) return; const d = root.querySelector('[data-default]') || this.items()[0]; d?.focus({ preventScroll: true }); });
  }
  clear() { this.root = null; this.onBack = null; this.hideTip(); }
  items() { return this.root ? [...this.root.querySelectorAll(FOCUSABLE)].filter((e) => e.offsetParent !== null && !e.closest('[inert]')) : []; }
  key(e) {
    if (!this.root) return;
    const t = e.target, tag = t?.tagName, k = e.key;
    if (k === 'Escape') { if (this.onBack) { e.preventDefault(); e.stopImmediatePropagation(); this.onBack(); } return; }
    const typing = tag === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox';
    if ((k === 'Enter' || k === ' ') && t && t.getAttribute && /button|tab|radio/.test(t.getAttribute('role') || '') && tag !== 'BUTTON') { e.preventDefault(); t.click(); return; }
    if (!/^Arrow(Left|Right|Up|Down)$/.test(k)) return;
    if (typing && (k === 'ArrowLeft' || k === 'ArrowRight')) return;
    if (tag === 'INPUT' && t.type === 'range' && (k === 'ArrowLeft' || k === 'ArrowRight')) return;   // slider keeps its own arrows
    if (tag === 'SELECT') return;
    e.preventDefault(); e.stopImmediatePropagation();
    const list = this.items(); if (!list.length) return;
    const cur = list.includes(t) ? t : null;
    if (!cur) { list[0].focus(); return; }
    const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    let best = null, bs = Infinity;
    for (const c of list) {
      if (c === cur) continue;
      const q = c.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
      const along = dx * dir[0] + dy * dir[1], across = Math.abs(dx * dir[1] - dy * dir[0]);
      if (along <= 2) continue;
      const s = along + across * 2.2;
      if (s < bs) { bs = s; best = c; }
    }
    if (!best) {   // wrap vertically / horizontally
      const i = list.indexOf(cur); best = list[(i + (dir[0] + dir[1] > 0 ? 1 : list.length - 1)) % list.length];
    }
    best.focus({ preventScroll: true }); best.scrollIntoView?.({ block: 'nearest' });
  }
  // ---- tooltips: any element with data-tip="Title|line|line" (also shown on keyboard focus) ----
  bindTip() {
    const tip = this.tip = document.createElement('div'); tip.id = 'mtip'; document.body.appendChild(tip);
    const show = (el) => {
      const raw = el.dataset.tip; if (!raw) return;
      const [title, ...lines] = raw.split('|');
      tip.innerHTML = `<b></b>${lines.map(() => '<span></span>').join('')}`;
      tip.firstChild.textContent = title; lines.forEach((l, i) => { tip.children[i + 1].textContent = l; });
      tip.classList.add('on');
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      let x = r.left + r.width / 2 - w / 2, y = r.top - h - 10; if (y < 6) y = r.bottom + 10;
      tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, x)) + 'px'; tip.style.top = Math.max(6, Math.min(innerHeight - h - 6, y)) + 'px';
    };
    this.over = (e) => { const el = e.target.closest?.('[data-tip]'); if (el) show(el); else this.hideTip(); };
    this.foc = (e) => { const el = e.target.closest?.('[data-tip]'); if (el) show(el); };
    document.addEventListener('mouseover', this.over); document.addEventListener('focusin', this.foc); document.addEventListener('focusout', () => this.hideTip());
  }
  hideTip() { this.tip?.classList.remove('on'); }
  dispose() { window.removeEventListener('keydown', this.on, true); document.removeEventListener('mouseover', this.over); document.removeEventListener('focusin', this.foc); this.tip?.remove(); }
}
