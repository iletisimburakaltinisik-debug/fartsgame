// Weapons, shields, armour plates and headgear for the Phase 6 characters (modeler A).
// Every builder returns an array of parts [{ bucket, geo, color }]; held props are authored in the weapon frame
// (grip at the origin, long axis +Y, blade/edge facing +Z where it matters) and placed with holdParts().
// Armour is authored in rig space and placed with addParts(kit, parts, { bones }).
import * as THREE from 'three';
import {
  V, sm01, lerp, clamp, rng, smoothNormals, prepare, xf, sculpt, lumpy, ellipsoid, bbox, lathe, tube, capsule, grid, taper, rotAbout,
} from './sculpt.js';

export const COL = {
  steel: 0xcfd9ea, steelD: 0x8e9cbc, gold: 0xffc83a, goldD: 0xd9951a, leather: 0x8a5428, leatherD: 0x4e2e16, wood: 0x9a6a3a, woodD: 0x6a4426,
  iron: 0x7d7886, ironD: 0x4c4856, rust: 0xa8643a, bone: 0xf1e6c4, boneD: 0xcdbf98, red: 0xc8421f, cream: 0xf0e2b8,
};
const part = (bucket, geo, color) => ({ bucket, geo, color });

/** Add parts to a kit. o: { bones, cloth } */
export function addParts(kit, parts, o = {}) {
  for (const p of parts) kit.add(p.bucket, p.geo, { color: p.color, ...o });
}
/** Hold parts (weapon frame) on a bone: tilt about X, scale, offset. */
export function holdParts(kit, parts, bone, o = {}) {
  for (const p of parts) kit.hold(p.bucket, p.geo, bone, { ...o, color: p.color });
}
const torusGeo = (R, r, rot = [0, 0, 0], pos = [0, 0, 0], sc = [1, 1, 1], seg = 18) => {
  const g = new THREE.TorusGeometry(R, r, 5, seg); xf(g, { rot, pos, scale: sc }); return smoothNormals(g);
};
export { torusGeo };

/** Extrude a 2D shape (XY) with bevelled edges: depth along Z, centred. */
export function extrude(shape, depth = 0.03, bevel = 0.008, curveSeg = 12) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: curveSeg });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}
const shapeOf = (pts) => { const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); s.closePath(); return s; };

// ---------------------------------------------------------------------------
// Weapons
// ---------------------------------------------------------------------------
/** Straight or curved blade along +Y from y0, tapering to a point. */
export function blade(y0, len, w, thick, { curve = 0, tipSharp = 0.22 } = {}) {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; const y = y0 + len * t; pts.push([0, y, curve * len * t * t]); }
  const g = tube(pts, (t) => [w * 0.5 * (1 - 0.18 * t) * (t > 1 - tipSharp ? Math.pow(Math.max(0, (1 - t) / tipSharp), 0.7) * 0.97 + 0.03 : 1), thick * 0.5 * (1 - 0.4 * t)],
    { radial: 10, step: 0.05, capA: 'flat', capB: 'flat', ref: [1, 0, 0], fwd: [0, 0, 1] });
  return g;
}
export function sword(len = 0.9, { curved = 0, bladeCol = 0xe4ebf6, guard = COL.gold, grip = COL.leatherD, w = 0.07, fancy = true } = {}) {
  const P = [];
  P.push(part('leather', tube([[0, -0.1, 0], [0, 0.1, 0]], (t) => 0.02 + 0.003 * Math.sin(t * 38), { radial: 10, step: 0.012, capRings: 3 }), grip));
  P.push(part('metal', ellipsoid([0, -0.118, 0], [0.032, 0.032, 0.032], { w: 12, h: 8 }), guard));
  P.push(part('metal', bbox([0, 0.115, 0], [0.2, 0.028, 0.036], 0.012), guard));
  for (const s of [1, -1]) P.push(part('metal', ellipsoid([s * 0.1, 0.115, 0], [0.02, 0.02, 0.02], { w: 10, h: 6 }), guard));
  P.push(part('metal', ellipsoid([0, 0.135, 0], [0.03, 0.03, 0.03], { w: 10, h: 6 }), guard));
  P.push(part('metal', blade(0.13, len, w, 0.014, { curve: curved }), bladeCol));
  if (fancy) P.push(part('metal', blade(0.2, len * 0.7, w * 0.22, 0.02, { curve: curved }), 0x9aa8c4));   // fuller
  return P;
}
export function hammerSmall() {
  const P = [];
  P.push(part('wood', tube([[0, -0.1, 0], [0, 0.55, 0]], (t) => 0.026 - 0.004 * t, { radial: 10, step: 0.05, capRings: 3 }), COL.wood));
  P.push(part('metal', bbox([0, 0.55, 0], [0.09, 0.1, 0.2], 0.02), COL.iron));
  P.push(part('metal', bbox([0, 0.55, 0.12], [0.1, 0.12, 0.03], 0.012), COL.steelD));
  P.push(part('metal', bbox([0, 0.55, -0.12], [0.05, 0.07, 0.04], 0.015), COL.steelD));
  return P;
}
export function pickaxe() {
  const P = [];
  P.push(part('wood', tube([[0, -0.2, 0], [0, 0.85, 0]], (t) => 0.03 - 0.005 * t, { radial: 10, step: 0.06, capRings: 3 }), COL.woodD));
  // curved double pick head
  const pts = []; for (let i = 0; i <= 10; i++) { const a = (i / 10 - 0.5) * 1.5; pts.push([0, 0.85 + (1 - Math.cos(a)) * 0.2, Math.sin(a) * 0.4]); }
  P.push(part('metal', tube(pts, (t) => 0.03 * Math.pow(Math.sin(Math.PI * t), 0.5) + 0.004, { radial: 10, step: 0.05, capA: 'sphere', capB: 'sphere', ref: [1, 0, 0], fwd: [0, 1, 0] }), COL.iron));
  P.push(part('metal', bbox([0, 0.85, 0], [0.07, 0.08, 0.1], 0.02), COL.ironD));
  return P;
}
export function axe2h(len = 1.55, headCol = 0xdde4f0) {
  const P = [];
  P.push(part('wood', tube([[0, -0.45, 0], [0, len - 0.45, 0]], (t) => 0.033 + 0.003 * Math.sin(t * 60), { radial: 10, step: 0.06, capRings: 3 }), COL.woodD));
  P.push(part('metal', ellipsoid([0, -0.47, 0], [0.045, 0.05, 0.045], { w: 12, h: 8 }), COL.iron));
  const yH = len - 0.55;
  for (const s of [1, -1]) {
    const sh = new THREE.Shape();
    sh.moveTo(0.0, 0.09); sh.quadraticCurveTo(0.2, 0.24, 0.3, 0.3); sh.quadraticCurveTo(0.24, 0.0, 0.3, -0.3); sh.quadraticCurveTo(0.2, -0.24, 0.0, -0.09); sh.closePath();
    const g = extrude(sh, 0.03, 0.009); g.rotateY(-Math.PI / 2); g.scale(1, 1, s); g.translate(0, yH, 0);
    P.push(part('metal', g, headCol));
    const edge = extrude(shapeOf([[0.25, 0.27], [0.31, 0.29], [0.31, -0.29], [0.25, -0.27]]), 0.012, 0.004); edge.rotateY(-Math.PI / 2); edge.scale(1, 1, s); edge.translate(0, yH, 0);
    P.push(part('metal', edge, 0xf4f8ff));
  }
  P.push(part('metal', bbox([0, yH, 0], [0.09, 0.2, 0.12], 0.02), COL.ironD));
  P.push(part('bone', taper(0.04, 0.005, 0.3, 10, 3), COL.bone));
  P[P.length - 1].geo.translate(0, yH + 0.1, 0);
  for (let i = 0; i < 2; i++) P.push(part('leather', tube([[0, 0.05 + i * 0.12, 0], [0, 0.07 + i * 0.12, 0]], () => 0.041, { radial: 10, step: 0.01, capA: 'rim', capB: 'rim', thick: 0.006 }), COL.leatherD));
  return P;
}
export function warhammer() {
  const P = [];
  P.push(part('wood', tube([[0, -0.4, 0], [0, 0.95, 0]], () => 0.036, { radial: 10, step: 0.06, capRings: 3 }), COL.woodD));
  P.push(part('metal', ellipsoid([0, -0.42, 0], [0.05, 0.05, 0.05], { w: 12, h: 8 }), COL.gold));
  P.push(part('metal', bbox([0, 0.95, 0], [0.17, 0.2, 0.34], 0.03), COL.steel));
  for (const s of [1, -1]) {
    P.push(part('metal', bbox([0, 0.95, s * 0.19], [0.19, 0.22, 0.04], 0.015), COL.gold));
    P.push(part('metal', tube([[0, 1.05, 0], [0, 1.28, 0]], (t) => 0.06 * (1 - t) + 0.005, { radial: 10, step: 0.04, capRings: 3 }), COL.gold));
    break;
  }
  P.push(part('metal', tube([[0, 1.05, 0], [0, 1.3, 0]], (t) => 0.05 * (1 - t) + 0.004, { radial: 10, step: 0.04, capRings: 3 }), COL.gold));
  P.push(part('metal', bbox([0, 0.95, -0.19], [0.19, 0.22, 0.04], 0.015), COL.gold));
  return P;
}
export function cleaver() {
  const P = [];
  P.push(part('wood', tube([[0, -0.35, 0], [0, 0.4, 0]], () => 0.036, { radial: 10, step: 0.06, capRings: 3 }), COL.woodD));
  P.push(part('metal', ellipsoid([0, -0.37, 0], [0.05, 0.05, 0.05], { w: 12, h: 8 }), COL.goldD));
  const sh = new THREE.Shape();
  sh.moveTo(0, 0.0); sh.lineTo(0.05, 0.02); sh.lineTo(0.05, 0.9); sh.quadraticCurveTo(0.2, 1.0, 0.34, 0.92); sh.lineTo(0.38, 0.2); sh.quadraticCurveTo(0.2, 0.05, 0.0, 0.0); sh.closePath();
  const g = extrude(sh, 0.04, 0.012); g.rotateY(-Math.PI / 2); g.translate(0, 0.3, 0.0);
  P.push(part('metal', g, 0xb8bfd0));
  const e = extrude(shapeOf([[0.28, 0.2], [0.4, 0.2], [0.36, 0.9], [0.3, 0.95]]), 0.014, 0.005); e.rotateY(-Math.PI / 2); e.translate(0, 0.3, 0);
  P.push(part('metal', e, 0xeef2fa));
  P.push(part('metal', bbox([0, 0.3, 0.02], [0.07, 0.06, 0.1], 0.02), COL.gold));
  return P;
}
export function spear(len = 1.5, { head = 0xdde4f0, band = COL.red } = {}) {
  const P = [];
  P.push(part('wood', tube([[0, -0.45, 0], [0, len - 0.45, 0]], (t) => 0.024 + 0.002 * (1 - t), { radial: 10, step: 0.08, capRings: 3 }), COL.wood));
  const sh = new THREE.Shape(); sh.moveTo(0, -0.04); sh.quadraticCurveTo(0.09, 0.02, 0.07, 0.12); sh.lineTo(0, 0.32); sh.lineTo(-0.07, 0.12); sh.quadraticCurveTo(-0.09, 0.02, 0, -0.04);
  const g = extrude(sh, 0.022, 0.007); g.translate(0, len - 0.45, 0);
  P.push(part('metal', g, head));
  P.push(part('cloth', tube([[0, len - 0.52, 0], [0, len - 0.47, 0]], () => 0.034, { radial: 10, step: 0.01, capA: 'rim', capB: 'rim', thick: 0.006 }), band));
  // tassel
  P.push(part('cloth', tube([[0, len - 0.5, 0.03], [0, len - 0.62, 0.06]], (t) => 0.02 * (1 - 0.6 * t), { radial: 8, step: 0.03, capRings: 3 }), band));
  return P;
}
export function lance(teamCol) {
  const P = [];
  P.push(part('wood', tube([[0, -0.9, 0], [0, 1.7, 0]], (t) => 0.034 - 0.01 * t, { radial: 12, step: 0.08, capRings: 3 }), COL.wood));
  P.push(part('metal', taper(0.05, 0.003, 0.42, 12, 4), COL.steel)); P[P.length - 1].geo.translate(0, 1.7, 0);
  P.push(part('metal', tube([[0, -0.5, 0], [0, -0.35, 0]], () => 0.08, { radial: 14, step: 0.02, capA: 'sphere', capB: 'sphere', capRings: 3 }), COL.steelD));   // vamplate grip guard
  P.push(part('team', grid(8, 4, (u, v) => [0.0 + Math.sin(v * 3 + u * 2) * 0.02, 1.62 - v * 0.2 - u * 0.05, -0.02 - u * 0.5 * (1 - v * 0.2)]), 0xffffff));
  return P;
}
export function kiteShield(w = 0.5, h = 0.78, { teamBucket = 'team', rim = COL.steel, boss = COL.gold } = {}) {
  // faces +X (outer side of the left arm); authored in a frame: x = out, y = up, z = across
  const P = [];
  const outline = (k) => { const s = new THREE.Shape(); const a = w / 2 * k, t = h * 0.52 * k, b = -h * 0.58 * k; s.moveTo(-a, t); s.lineTo(a, t); s.quadraticCurveTo(a * 1.05, 0.0, a * 0.5, b * 0.55); s.quadraticCurveTo(a * 0.15, b * 0.9, 0, b); s.quadraticCurveTo(-a * 0.15, b * 0.9, -a * 0.5, b * 0.55); s.quadraticCurveTo(-a * 1.05, 0.0, -a, t); return s; };
  const fix = (g) => { g.rotateY(Math.PI / 2); return g; };   // shape XY -> faces +X
  P.push(part('metal', fix(extrude(outline(1), 0.045, 0.012)), rim));
  const face = extrude(outline(0.86), 0.06, 0.01); P.push(part('team', fix(face), 0xffffff));
  P.push(part('metal', fix(extrude(shapeOf([[-0.03, h * 0.46], [0.03, h * 0.46], [0.03, -h * 0.5], [-0.03, -h * 0.5]]), 0.07, 0.01)), boss));
  P.push(part('metal', fix(extrude(shapeOf([[-w * 0.36, h * 0.18], [w * 0.36, h * 0.18], [w * 0.36, h * 0.12], [-w * 0.36, h * 0.12]]), 0.07, 0.008)), boss));
  P.push(part('metal', ellipsoid([0.05, h * 0.15, 0], [0.04, 0.06, 0.06], { w: 14, h: 10 }), boss));
  return P;
}
export function towerShield(w = 0.62, h = 1.12) {
  const P = [];
  const sh = new THREE.Shape(); const a = w / 2;
  sh.moveTo(-a, h / 2); sh.lineTo(a, h / 2); sh.lineTo(a, -h * 0.2); sh.quadraticCurveTo(a * 0.9, -h * 0.45, 0, -h / 2); sh.quadraticCurveTo(-a * 0.9, -h * 0.45, -a, -h * 0.2); sh.closePath();
  const fix = (g) => { g.rotateY(Math.PI / 2); return g; };
  P.push(part('metal', fix(extrude(sh, 0.05, 0.014)), COL.gold));
  const sh2 = new THREE.Shape(); const b = a * 0.8, hh = h * 0.43;
  sh2.moveTo(-b, hh); sh2.lineTo(b, hh); sh2.lineTo(b, -hh * 0.35); sh2.quadraticCurveTo(b * 0.9, -hh * 0.85, 0, -hh); sh2.quadraticCurveTo(-b * 0.9, -hh * 0.85, -b, -hh * 0.35); sh2.closePath();
  P.push(part('team', fix(extrude(sh2, 0.07, 0.01)), 0xffffff));
  // sun emblem: disc + 8 rays
  P.push(part('metal', ellipsoid([0.05, h * 0.08, 0], [0.025, w * 0.17, w * 0.17], { w: 18, h: 8 }), COL.gold));
  for (let i = 0; i < 8; i++) {
    const an = (i / 8) * Math.PI * 2, g = taper(w * 0.05, 0.004, w * 0.16, 8, 2);
    g.translate(0, w * 0.17, 0); g.rotateX(an); g.translate(0.05, h * 0.08, 0);
    P.push(part('metal', g, COL.gold));
  }
  return P;
}
export function roundShield(r = 0.34, { face = COL.wood, rim = COL.iron, boss = COL.steelD, teamFace = false } = {}) {
  const P = [];
  const g = lathe([[0, 0.0], [r * 0.95, 0.0], [r, 0.02], [r, 0.045], [r * 0.95, 0.055], [r * 0.2, 0.07], [r * 0.2, 0.1], [0, 0.12]], 32);
  g.rotateZ(-Math.PI / 2);   // axis +Y -> +X
  P.push(part(teamFace ? 'team' : 'wood', g, teamFace ? 0xffffff : face));
  P.push(part('metal', torusGeo(r * 0.98, 0.015, [0, Math.PI / 2, 0], [0.035, 0, 0], [1, 1, 1], 32), rim));
  P.push(part('metal', ellipsoid([0.09, 0, 0], [0.05, r * 0.24, r * 0.24], { w: 20, h: 10 }), boss));
  return P;
}
export function bow(len = 1.3, { wood = COL.wood } = {}) {
  const P = [], n = 14, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n - 0.5; pts.push([0, t * len, 0.18 * (1 - Math.pow(Math.abs(t) * 2, 1.7)) - 0.09]); }
  P.push(part('wood', tube(pts, (t) => 0.024 * (1 - 0.55 * Math.abs(t - 0.5) * 2) + 0.004, { radial: 10, step: 0.05, capRings: 3, ref: [1, 0, 0], fwd: [0, 0, 1] }), wood));
  const top = pts[0], bot = pts[n];
  P.push(part('cloth', tube([[0, bot[1], bot[2]], [0, top[1], top[2]]], () => 0.004, { radial: 5, step: 0.3, capRings: 1 }), 0xf0ead8));
  P.push(part('leather', tube([[0, -0.1, -0.09], [0, 0.1, -0.09]], () => 0.03, { radial: 10, step: 0.03, capRings: 3 }), COL.leatherD));
  return P;
}
export function quiver() {
  const P = [];
  P.push(part('leather', tube([[0, -0.28, 0], [0, 0.3, 0]], (t) => 0.075 - 0.02 * (1 - t), { radial: 14, step: 0.05, capA: 'sphere', capB: 'rim', thick: 0.01 }), COL.leather));
  P.push(part('metal', tube([[0, 0.26, 0], [0, 0.3, 0]], () => 0.08, { radial: 14, step: 0.01, capA: 'rim', capB: 'rim', thick: 0.006 }), COL.gold));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, x = Math.cos(a) * 0.03, z = Math.sin(a) * 0.03;
    P.push(part('wood', tube([[x, 0.28, z], [x * 1.4, 0.5, z * 1.4]], () => 0.008, { radial: 6, step: 0.1, capRings: 2 }), COL.woodD));
    P.push(part('cloth', tube([[x * 1.35, 0.46, z * 1.35], [x * 1.45, 0.52, z * 1.45]], (t) => 0.022 * (1 - t) + 0.004, { radial: 6, step: 0.03, capRings: 2 }), i % 2 ? 0xf4f4f0 : 0x40a040));
  }
  return P;
}
export function crystalStaff({ len = 2.0, orb = 0xffa030, wood = COL.wood } = {}) {
  const P = [];
  const top = len * 0.62;
  P.push(part('wood', tube([[0, -len * 0.38, 0.0], [0.0, top, 0]], (t) => 0.03 + 0.004 * (1 - t) + 0.004 * Math.sin(t * 24), { radial: 10, step: 0.06, capRings: 3 }), wood));
  for (let i = 0; i < 4; i++) {   // gold claws holding the crystal
    const a = (i / 4) * Math.PI * 2 + 0.4;
    P.push(part('metal', tube([[Math.cos(a) * 0.035, top - 0.04, Math.sin(a) * 0.035], [Math.cos(a) * 0.11, top + 0.1, Math.sin(a) * 0.11], [Math.cos(a) * 0.05, top + 0.24, Math.sin(a) * 0.05]], (t) => 0.014 * (1 - 0.7 * t) + 0.003, { radial: 8, step: 0.03, capRings: 3 }), COL.gold));
  }
  P.push(part('metal', tube([[0, top - 0.08, 0], [0, top - 0.02, 0]], (t) => 0.05 + 0.02 * t, { radial: 12, step: 0.02, capRings: 3 }), COL.gold));
  P.push(part(`glow:${orb.toString(16).padStart(6, '0')}`, ellipsoid([0, top + 0.1, 0], [0.065, 0.1, 0.065], { w: 16, h: 12 }), orb));
  return P;
}
export function totemStaff({ len = 1.9, orb = 0x45c8ff } = {}) {
  const P = [];
  const top = len * 0.6;
  P.push(part('wood', tube([[0, -len * 0.4, 0], [0, top, 0]], (t) => 0.042 + 0.006 * (1 - t) + 0.005 * Math.sin(t * 18), { radial: 10, step: 0.06, capRings: 3 }), COL.woodD));
  P.push(part('bone', ellipsoid([0, top + 0.02, 0], [0.075, 0.085, 0.07], { w: 16, h: 12 }), COL.bone));               // skull
  P.push(part('bone', bbox([0, top - 0.04, 0.045], [0.07, 0.05, 0.05], 0.015), COL.bone));
  for (const s of [1, -1]) P.push(part(`glow:${orb.toString(16).padStart(6, '0')}`, ellipsoid([s * 0.03, top + 0.03, 0.062], [0.016, 0.018, 0.012], { w: 8, h: 6 }), orb));
  for (const s of [1, -1]) {   // horns/feathers
    P.push(part('bone', tube([[s * 0.06, top + 0.05, 0], [s * 0.16, top + 0.12, 0], [s * 0.2, top + 0.26, 0]], (t) => 0.02 * (1 - t) + 0.004, { radial: 8, step: 0.03, capRings: 3 }), COL.bone));
    P.push(part('cloth', grid(4, 8, (u, v) => [s * (0.045 + u * 0.03), top - 0.05 - v * 0.34, 0.0 + Math.sin(v * 5) * 0.02]), s > 0 ? 0x45c8ff : 0xe05020));
  }
  P.push(part(`glow:${orb.toString(16).padStart(6, '0')}`, ellipsoid([0, top + 0.28, 0], [0.085, 0.085, 0.085], { w: 16, h: 12 }), orb));
  for (let i = 0; i < 3; i++) { const a = i * 2.1; P.push(part('bone', tube([[Math.cos(a) * 0.03, top + 0.12, Math.sin(a) * 0.03], [Math.cos(a) * 0.1, top + 0.22, Math.sin(a) * 0.1], [Math.cos(a) * 0.04, top + 0.36, Math.sin(a) * 0.04]], (t) => 0.012 * (1 - 0.6 * t) + 0.003, { radial: 6, step: 0.04, capRings: 2 }), COL.bone)); }
  return P;
}

// ---------------------------------------------------------------------------
// Armour (rig space). `h` is the head info from buildHead: { C, R, hs, hp, Q, surf }.
// ---------------------------------------------------------------------------
/** Dome helmet: steel skull cap with brim, optional nasal bar, cheek guards, crest. */
export function openHelm(h, { col = COL.steel, trim = COL.gold, nasal = true, cheeks = true, crest = null, rise = 1.0, brow = 0.2, orc = false } = {}) {
  const P = [], { C, R, hs, hp } = h;
  const k = 1.1;
  const cap = ellipsoid([C[0], C[1] + 0.02 * hs, C[2] - 0.01 * hs], [R[0] * k, R[1] * 1.04 * rise, R[2] * k * 1.02], { w: 24, h: 10, theta: [0, 1.62] });
  P.push(part('metal', cap, col));
  const yb = C[1] + R[1] * 0.12;
  P.push(part('metal', torusGeo(R[0] * k * 0.97, 0.014 * hs / 0.25, [Math.PI / 2, 0, 0], [C[0], yb + 0.02 * hs, C[2] - 0.01 * hs], [1, R[2] / R[0] * 1.03, 1], 24), trim));
  if (nasal) P.push(part('metal', bbox([C[0], hp.y + 0.62 * hs, hp.z + h.surf(0, 0.62) * hs + 0.012], [0.04 * hs, 0.34 * hs, 0.022 * hs], 0.006), col));
  if (cheeks) for (const s of [1, -1]) {
    const sh = new THREE.Shape(); sh.moveTo(-0.08, 0.1); sh.lineTo(0.08, 0.1); sh.quadraticCurveTo(0.1, -0.1, 0.03, -0.2); sh.lineTo(-0.03, -0.2); sh.quadraticCurveTo(-0.1, -0.1, -0.08, 0.1);
    const g = extrude(sh, 0.014, 0.005); g.scale(hs * 1.1, hs * 1.1, 1); g.rotateY(s * Math.PI / 2 * 0.0);
    xf(g, { rot: [0, s * 1.2, 0], pos: [C[0] + s * R[0] * 0.98, yb - 0.05 * hs, C[2] + R[2] * 0.25] });
    P.push(part('metal', g, col));
  }
  if (crest) {
    const g = grid(12, 5, (u, v) => { const a = (u - 0.5) * 2.4; return [0, C[1] + R[1] * (0.95 + 0.35 * Math.cos(a * 0.8) * (1 - v * 0.0)) - v * 0.0, C[2] + R[2] * 1.1 * Math.sin(a)]; });
    // crest as a rounded fin: tube over the skull
    const pts = []; for (let i = 0; i <= 10; i++) { const a = (i / 10 - 0.5) * 2.6; pts.push([C[0], C[1] + R[1] * 1.02 * Math.cos(a) + R[1] * 0.1, C[2] + R[2] * 1.05 * Math.sin(a) - 0.0]); }
    P.push(part('team', tube(pts, (t) => [0.02 * hs / 0.25 * 1.2, 0.07 * hs * (0.4 + 0.6 * Math.sin(Math.PI * t))], { radial: 12, step: 0.03, capRings: 3, ref: [1, 0, 0], fwd: [0, 1, 0] }), 0xffffff));
  }
  return P;
}
/** Great helm (full plate helm with slit and breaths), for the knight. */
export function greatHelm(h, { col = COL.steel, trim = COL.gold, plume = null } = {}) {
  const P = [], { C, R, hs, hp } = h;
  const prof = [[0, hp.y - 0.04 * hs], [R[0] * 0.98, hp.y - 0.04 * hs], [R[0] * 1.14, hp.y + 0.2 * hs], [R[0] * 1.16, hp.y + 0.7 * hs], [R[0] * 1.08, hp.y + 1.0 * hs], [R[0] * 0.8, hp.y + 1.2 * hs], [R[0] * 0.3, hp.y + 1.3 * hs], [0, hp.y + 1.32 * hs]];
  const g = lathe(prof.map((p) => [p[0], p[1]]), 32); g.translate(C[0] - 0.0, 0, C[2] - 0.01 * hs); g.scale(1, 1, R[2] / R[0] * 1.02);
  g.translate(0, 0, C[2] * (1 - R[2] / R[0] * 1.02) * 0);
  P.push(part('metal', g, col));
  // visor slit (dark), cross bar, breaths
  const zf = C[2] + R[2] * 1.18;
  P.push(part('eyes', bbox([C[0], hp.y + 0.56 * hs, zf], [R[0] * 1.5, 0.07 * hs, 0.03 * hs], 0.006), 0x0a0a10));
  P.push(part('metal', bbox([C[0], hp.y + 0.56 * hs, zf + 0.012], [0.05 * hs, 0.5 * hs, 0.026 * hs], 0.008), trim));
  P.push(part('metal', bbox([C[0], hp.y + 0.64 * hs, zf + 0.012], [R[0] * 1.9, 0.045 * hs, 0.026 * hs], 0.008), trim));
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) P.push(part('eyes', ellipsoid([C[0] + s * 0.07 * hs, hp.y + (0.12 + i * 0.06) * hs, zf - 0.02 * hs + i * 0.0], [0.014 * hs, 0.014 * hs, 0.01 * hs], { w: 8, h: 6 }), 0x0a0a10));
  P.push(part('metal', torusGeo(R[0] * 1.16, 0.012 * hs / 0.25, [Math.PI / 2, 0, 0], [C[0], hp.y + 0.2 * hs, C[2] - 0.01 * hs], [1, R[2] / R[0] * 1.02, 1], 36), trim));
  if (plume) {
    const pts = []; for (let i = 0; i <= 10; i++) { const a = i / 10; pts.push([C[0], hp.y + 1.3 * hs + Math.sin(a * 2.4) * 0.22 * hs, C[2] + 0.1 * hs - a * 0.7 * hs]); }
    P.push(part('team', tube(pts, (t) => [0.03 * hs / 0.25 * 1.1, 0.13 * hs * Math.sin(Math.PI * (0.1 + 0.9 * t)) + 0.01], { radial: 14, step: 0.03, capRings: 4, ref: [1, 0, 0], fwd: [0, 1, 0] }), 0xffffff));
    P.push(part('metal', bbox([C[0], hp.y + 1.3 * hs, C[2]], [0.05 * hs, 0.06 * hs, 0.07 * hs], 0.01), trim));
  }
  return P;
}
/** Wizard hat: wide brim, bent cone, band. */
export function wizardHat(h, { col = 0x2a3f9a, band = COL.gold, tall = 1.2 } = {}) {
  const P = [], { C, R, hs, hp } = h;
  const yb = hp.y + 0.72 * hs;
  const brim = lathe([[0, 0.0], [R[0] * 1.2, 0.0], [R[0] * 2.0, 0.012], [R[0] * 2.15, 0.035], [R[0] * 2.1, 0.05], [R[0] * 1.6, 0.04], [R[0] * 1.05, 0.04]], 40);
  brim.translate(C[0], yb, C[2]); P.push(part('cloth', brim, col));
  const pts = []; const n = 12;
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([C[0], yb + 0.03 + t * 0.9 * hs * tall, C[2] - Math.pow(t, 2.2) * 0.8 * hs * tall - 0.0 * t]); }
  P.push(part('cloth', tube(pts, (t) => [R[0] * 1.05 * Math.pow(1 - t, 0.9) * (1 + 0.1 * Math.sin(t * 20)) + 0.01, R[2] * 1.07 * Math.pow(1 - t, 0.9) + 0.01], { radial: 28, step: 0.04, capRings: 5, capA: 'none', ref: [1, 0, 0], fwd: [0, 0, 1] }), col));
  P.push(part('metal', tube([[C[0], yb + 0.012, C[2]], [C[0], yb + 0.075, C[2]]], () => [R[0] * 1.1, R[2] * 1.12], { radial: 28, step: 0.01, capA: 'rim', capB: 'rim', thick: 0.008 }), band));
  P.push(part('metal', bbox([C[0], yb + 0.045, C[2] + R[2] * 1.12], [0.07 * hs, 0.06 * hs, 0.012], 0.006), COL.goldD));
  return P;
}
/** Pauldron: layered domed plates over the shoulder joint. Authored for the LEFT (+X); mirror for R. */
export function pauldron(J, r, { col = COL.steel, trim = COL.gold, layers = 3, spikes = 0, spike = COL.bone, side = 1 } = {}) {
  const P = [];
  for (let i = 0; i < layers; i++) {
    const rr = r * (1 - i * 0.07), y = J.y - i * r * 0.42 + r * 0.2;
    const g = ellipsoid([0, 0, 0], [rr * 1.15, rr * 0.8, rr * 1.15], { w: 16, h: 6, theta: [0, 1.5] });
    g.translate(0, 0.0, 0); xf(g, { rot: [0, 0, side * -0.4], pos: [J.x + side * r * 0.12, y, J.z] });
    P.push(part('metal', g, col));
    P.push(part('metal', torusGeo(rr * 1.12, r * 0.045, [Math.PI / 2, 0, 0], [0, 0, 0], [1, 1, 1], 18), trim));
    const last = P[P.length - 1].geo; xf(last, { rot: [0, 0, side * -0.4], pos: [J.x + side * r * 0.12, y - rr * 0.02, J.z] });
  }
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 1.6 - 0.8;
    const base = [J.x + side * (r * 0.3 + Math.sin(a) * r * 0.7), J.y + r * 0.35 + Math.cos(a) * r * 0.5, J.z + Math.sin(a * 0.7) * r * 0.3];
    P.push(part('bone', tube([base, [base[0] + side * r * 0.25 * Math.sin(a), base[1] + r * 0.7, base[2] + r * 0.2 * Math.cos(a)]], (t) => r * 0.14 * (1 - t) + r * 0.012, { radial: 10, step: 0.04, capRings: 3 }), spike));
  }
  return P;
}
/** Horn pair for a helmet. */
export function horns(h, { col = COL.bone, len = 0.9, up = 1.0 } = {}) {
  const P = [], { C, R, hs, hp } = h;
  for (const s of [1, -1]) {
    const a = [C[0] + s * R[0] * 0.92, C[1] + R[1] * 0.35, C[2] - R[2] * 0.05];
    const pts = [a, [a[0] + s * 0.32 * hs, a[1] + 0.12 * hs * up, a[2] + 0.0], [a[0] + s * 0.55 * hs * len, a[1] + 0.46 * hs * up * len, a[2] + 0.06 * hs], [a[0] + s * 0.5 * hs * len, a[1] + 0.9 * hs * up * len, a[2] + 0.16 * hs]];
    P.push(part('bone', tube(pts, (t) => 0.095 * hs * (1 - 0.93 * t) + 0.004, { radial: 14, step: 0.025, capRings: 4, ref: [0, 0, 1], fwd: [1, 0, 0] }), col));
    P.push(part('metal', tube([a, [a[0] + s * 0.14 * hs, a[1] + 0.05 * hs, a[2]]], () => 0.115 * hs, { radial: 14, step: 0.01, capA: 'rim', capB: 'rim', thick: 0.008, ref: [0, 0, 1], fwd: [0, 1, 0] }), COL.gold));
  }
  return P;
}

// ---------------------------------------------------------------------------
// Armour kits built from the body (B = createBody result). Rigid plates follow one bone, cuirass/cloth flex.
// ---------------------------------------------------------------------------
const side = (s) => (s === 'L' ? 1 : -1);
/** Full plate arm: rerebrace, couter, vambrace, pauldron, gauntlet. */
export function plateArms(B, s, { col = COL.steel, trim = COL.gold, layers = 3, spikes = 0, spike = COL.bone, pad = 1, gaunt = true, gauntCol, mail = null } = {}) {
  const { kit, sc } = B, sg = side(s), [J] = B.armEnds(s), E = B.P('lowerArm_' + s);
  const k = 0.016 * sc;
  if (mail) B.arm(s, { off: 0.011 * sc, s0: 0, s1: 0.95, bucket: 'metal', color: mail, capB: 'rim', bones: B.armBones(s) });
  B.arm(s, { off: k, s0: 0.2, s1: 0.5, bucket: 'metal', color: col, capA: 'rim', capB: 'rim', bones: ['upperArm_' + s] });
  kit.add('metal', ellipsoid([E.x, E.y + 0.005 * sc, E.z - 0.012 * sc], [0.052 * sc * (B.prof.arm[4][1] / 0.04) ** 0.5, 0.06 * sc, 0.06 * sc], { w: 20, h: 12 }), { color: trim, bones: ['upperArm_' + s, 'lowerArm_' + s] });
  B.arm(s, { off: k, s0: 0.6, s1: 0.94, bucket: 'metal', color: col, capA: 'rim', capB: 'rim', bones: ['lowerArm_' + s] });
  B.arm(s, { off: k + 0.004 * sc, s0: 0.92, s1: 0.96, bucket: 'metal', color: trim, capA: 'rim', capB: 'rim', bones: ['lowerArm_' + s] });
  addParts(kit, pauldron(J, 0.085 * sc * pad, { side: sg, col, trim, layers, spikes, spike }), { bones: ['upperArm_' + s] });
  if (gaunt) B.hand(s, { simple: true, off: 0.011 * sc, bucket: 'metal', color: gauntCol ?? col, bones: ['lowerArm_' + s, 'hand_' + s] });
}
/** Plate leg: cuisse, poleyn, greave, sabaton. */
export function plateLegs(B, s, { col = COL.steelD, trim = COL.gold, boot = true } = {}) {
  const { kit, sc } = B, k = 0.016 * sc, [H, A] = B.legEnds(s), K = B.P('lowerLeg_' + s);
  B.leg(s, { off: k, s0: 0.1, s1: 0.5, bucket: 'metal', color: col, capA: 'rim', capB: 'rim', bones: ['upperLeg_' + s, 'hips'] });
  kit.add('metal', ellipsoid([K.x, K.y, K.z + 0.012 * sc], [0.058 * sc, 0.06 * sc, 0.06 * sc], { w: 18, h: 12 }), { color: trim, bones: ['upperLeg_' + s, 'lowerLeg_' + s] });
  B.leg(s, { off: k, s0: 0.58, s1: 0.93, bucket: 'metal', color: col, capA: 'rim', capB: 'rim', bones: ['lowerLeg_' + s] });
  if (boot) B.foot(s, { kind: 'boot', bucket: 'metal', color: col, shaft: 0.02 * sc, off: 0.01 * sc, bones: ['lowerLeg_' + s, 'foot_' + s] });
}
/** Breastplate with keel ridge, gorget and faulds. */
export function cuirass(B, { col = COL.steel, trim = COL.gold, y0, faulds = 3 } = {}) {
  const { kit, sc, torsoAt } = B;
  const yA = y0 ?? B.spineY + 0.02 * sc;
  const ops = B.torsoOps({ abs: false, muscleK: 0.7 });
  const cf = torsoAt(B.chestY + 0.1 * sc);
  ops.push({ c: [0, B.chestY + 0.08 * sc, cf.front + 0.01], r: [0.03 * sc, 0.16 * sc, 0.06 * sc], k: 0.016 * sc, dir: [0, 0, 1] });
  B.torso({ off: 0.017 * sc, y0: yA, y1: B.neckY - 0.01 * sc, bucket: 'metal', color: col, capA: 'rim', capB: 'rim', ops, bones: ['spine', 'chest', 'neck'] });
  // trim bands
  B.torso({ off: 0.02 * sc, y0: yA, y1: yA + 0.03 * sc, bucket: 'metal', color: trim, capA: 'rim', capB: 'rim', ops: [], bones: ['spine', 'chest'] });
  // gorget ring
  const T = torsoAt(B.neckY);
  kit.add('metal', tube([[0, B.neckY - 0.02 * sc, 0], [0, B.neckY + 0.04 * sc, 0]], (t) => [B.prof.neck * sc * 1.55, B.prof.neck * sc * 1.55], { radial: 20, step: 0.015, capA: 'rim', capB: 'rim', thick: 0.01 }), { color: col, bones: ['neck', 'chest'] });
  // faulds: overlapping skirt lames from the waist
  for (let i = 0; i < faulds; i++) {
    const y = B.hipsY + 0.04 * sc - i * 0.05 * sc, T2 = torsoAt(Math.max(y, B.hipsY - 0.02 * sc));
    const g = tube([[0, y, 0], [0, y - 0.06 * sc, 0]], (t) => [T2.a + (0.02 + i * 0.012 + t * 0.01) * sc, T2.b + (0.02 + i * 0.012 + t * 0.01) * sc, 0, T2.z], { radial: 24, step: 0.03, capA: 'rim', capB: 'rim', thick: 0.01 });
    kit.add('metal', g, { color: i === 0 ? trim : col, bones: ['hips'] });
  }
}
/** Soft flat cap. */
export function flatCap(h, { col = 0x6a4a2a, band = null } = {}) {
  const P = [], { C, R, hs } = h;
  P.push(part('cloth', ellipsoid([C[0], C[1] + 0.04 * hs, C[2] - 0.02 * hs], [R[0] * 1.07, R[1] * 0.98, R[2] * 1.08], { w: 32, h: 14, theta: [0, 1.38] }), col));
  P.push(part('cloth', ellipsoid([C[0], C[1] + R[1] * 0.32, C[2] + R[2] * 0.9], [R[0] * 0.9, 0.04 * hs, R[2] * 0.5], { w: 20, h: 8 }), col));
  P.push(part('cloth', tube([[C[0], C[1] + R[1] * 0.28, C[2] - 0.02 * hs], [C[0], C[1] + R[1] * 0.4, C[2] - 0.02 * hs]], () => [R[0] * 1.09, R[2] * 1.1], { radial: 28, step: 0.01, capA: 'rim', capB: 'rim', thick: 0.008 }), band ?? col));
  return P;
}
/** Hood over the head: open face, pointed tail behind. */
export function hood(h, { col = 0x3fa040, trim = 0x2a7a30 } = {}) {
  const P = [], { C, R, hs } = h;
  const g = ellipsoid([C[0], C[1] + 0.02 * hs, C[2] - 0.03 * hs], [R[0] * 1.14, R[1] * 1.08, R[2] * 1.14], { w: 36, h: 24 });
  const sub = subsetFace(g, (x, y, z) => !((z - C[2]) > R[2] * 0.42 && Math.abs(x - C[0]) < R[0] * 0.78 && y < C[1] + R[1] * 0.55 && y > C[1] - R[1] * 0.78));
  lumpy(sub, { amp: 0.012, freq: 22, seed: 4 });
  P.push(part('cloth', sub, col));
  P.push(part('cloth', tube([[C[0], C[1] + 0.1 * hs, C[2] - R[2] * 0.9], [C[0], C[1] - 0.1 * hs, C[2] - R[2] * 1.5], [C[0], C[1] - 0.45 * hs, C[2] - R[2] * 1.45]], (t) => 0.1 * hs * (1 - 0.85 * t) + 0.01, { radial: 14, step: 0.03, capRings: 4 }), col));
  return P;
}
function subsetFace(g, pred) {   // keep triangles whose centroid passes the predicate
  prepare(g);
  const pos = g.attributes.position, idx = g.index, keep = [];
  for (let f = 0; f < idx.count; f += 3) {
    const a = idx.getX(f), b = idx.getX(f + 1), c = idx.getX(f + 2);
    if (pred((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3, (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3)) keep.push(a, b, c);
  }
  g.setIndex(keep);
  return g;
}
export { subsetFace };
