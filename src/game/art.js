// Optional art-direction module (src/art/index.js, owned by the art director).
// import.meta.glob tolerates a missing file; every consumer has a fallback.
const glob = import.meta.glob('../art/index.js');
let ART = null;

export async function loadArt() {
  const f = glob['../art/index.js'];
  if (f) { try { ART = await f(); } catch (e) { console.warn('[art] unavailable', e); } }
  return ART;
}
export const getArt = () => ART;
export const TEAM_COLORS_VIVID = () => ART?.TEAM_COLORS_VIVID || null;
