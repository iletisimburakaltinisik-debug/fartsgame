// Small DOM helpers shared by both HUDs: inventory slot click / drag-out-to-drop and the day/night clock.

const PHASE_NAME = { dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Night' };

/** HUD clock html: sun / moon icon, game time and day phase. */
export function clockHtml(g, seconds) {
  const dn = g.dayNight, t = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  if (!dn) return t;
  const ph = dn.phase || 'day';
  return `<i class="dn dn-${ph}" title="${PHASE_NAME[ph] || ''}"></i> ${t} <small>${PHASE_NAME[ph] || ''}</small>`;
}

/**
 * Inventory slots inside `container` (elements with data-i). Left click -> click(i) (on release, unless dragged);
 * dragging the slot out of the HUD onto the game canvas -> drop(i); right click / shift-click -> alt(i).
 * The panels re-render often, so everything is tracked by slot index, not by element.
 */
export function slotDrag(container, canvas, { has, glyph, click, drop, alt }) {
  let d = null, ghost = null;
  const over = (e) => document.elementFromPoint(e.clientX, e.clientY);
  const move = (e) => {
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
      d.moved = true;
      const [gl, col] = glyph(d.i);
      ghost = document.createElement('div'); ghost.className = 'slotghost'; ghost.textContent = gl; ghost.style.color = '#' + col.toString(16).padStart(6, '0');
      document.body.appendChild(ghost);
    }
    if (ghost) { ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; }
  };
  const up = (e) => {
    window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
    const dd = d; d = null; if (ghost) { ghost.remove(); ghost = null; }
    if (!dd || e.button !== 0) return;
    const t = over(e);
    if (!dd.moved) { const el = t?.closest?.('[data-i]'); if (el && +el.dataset.i === dd.i && container.contains(el)) click(dd.i); return; }
    if (t && (t === canvas || t.id === 'bars' || t.id === 'hud' || t.id === 'game')) drop(dd.i);
  };
  container.addEventListener('mousedown', (e) => {
    const el = e.target.closest('[data-i]'); if (!el) return;
    const i = +el.dataset.i; if (!has(i)) return;
    e.preventDefault();
    if (e.button === 2 || (e.button === 0 && e.shiftKey)) { alt(i); return; }
    if (e.button !== 0) return;
    d = { i, x: e.clientX, y: e.clientY, moved: false };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  });
}
