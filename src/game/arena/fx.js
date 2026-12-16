// VFX bridge for Arena effects: tries a VFX_EFFECTS_P8 id, falls back silently (no console noise) when the
// effect is not in the VFX module yet, and lets the caller draw a simple replacement.
const missing = new Set();

export function trySp(w, id, params) {
  const fx = w.fx;
  if (!fx.on || missing.has(id)) return null;
  const p = params.position;
  if (fx.vis && p && !fx.vis(p.x, p.z)) return null;
  const warn = console.warn; let unknown = false;
  console.warn = (...a) => { if (typeof a[0] === 'string' && a[0].includes('unknown effect')) unknown = true; else warn.apply(console, a); };
  let h = null;
  try { h = fx.vfx.spawn(id, params); } catch { /* fall back */ } finally { console.warn = warn; }
  if (unknown || (!h && !fx.vfx)) missing.add(id);
  return h;
}

// spawn `id` at (x,z) on the ground; returns the handle or null (then `fallback()` ran)
export function groundFx(w, id, x, z, extra, fallback) {
  const h = trySp(w, id, { position: { x, y: w.heightAt(x, z), z }, ...extra });
  if (!h && fallback) fallback();
  return h;
}
export function followFx(w, id, u, extra, fallback) {
  const h = trySp(w, id, { position: { x: u.x, y: u.gy, z: u.z }, follow: u.model.root, groundY: u.gy, ...extra });
  if (!h && fallback) fallback();
  return h;
}
export const hasFx = (id) => !missing.has(id);
