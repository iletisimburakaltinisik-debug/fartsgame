// Shared unit building blocks: segment helper, generic humanoid body, heads, weapons, shields.
//
// WEAPON FRAME (documented in TEAM_NOTES): every hand-held item is authored with the grip at the
// origin and its long axis along +Y. `hold()` then tilts it for the hand_R / hand_L bone.
import * as THREE from 'three';
import { getMat, glowMat, teamMat, teamDarkMat, shade } from '../materials.js';
import * as G from '../geo.js';

export const M = {
  steel: getMat(0xc9cdd8, { metalness: 0.55, roughness: 0.35 }),
  steelD: getMat(0x8a90a0, { metalness: 0.5, roughness: 0.45 }),
  iron: getMat(0x5a5e68, { metalness: 0.4, roughness: 0.6 }),
  rust: getMat(0x8a5a3a, { metalness: 0.3, roughness: 0.8 }),
  wood: getMat(0x8a6238),
  woodD: getMat(0x5a3d22),
  leather: getMat(0x6b4a2b),
  leatherD: getMat(0x45301c),
  gold: getMat(0xe8c040, { metalness: 0.6, roughness: 0.35, emissive: 0x6a4a00, emissiveIntensity: 0.25 }),
  bone: getMat(0xe6e2cc),
  boneD: getMat(0xb0aa90),
  black: getMat(0x14121a),
  white: getMat(0xf2f2f2),
  cloth: getMat(0xd8c9a0),
};

/** Cylinder from point a to b (arrays), radius rA at a, rB at b. */
export function segment(parent, a, b, rA, rB, mat, seg = 6) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va); const len = dir.length();
  const m = new THREE.Mesh(G.cyl(rB, rA, 1, seg), mat);
  m.scale.set(1, len, 1);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}

/** Hold a weapon group: tilt about X (0 = blade up along +Y, PI/2 = blade forward along +Z). */
export function hold(parent, obj, tiltX = 1.05, s = 1, x = 0, y = 0, z = 0) {
  const h = new THREE.Group();
  h.rotation.x = tiltX; h.scale.setScalar(s); h.position.set(x, y, z);
  h.add(obj); parent.add(h);
  return h;
}

// ---------------------------------------------------------------------------
// Generic humanoid body (rigid parts on the bones). cfg:
//   prefix ('' | 'rider_'), dims, skin, chest, waist, pants, boots, sleeve, glove, thick (1 normal),
//   skeleton (bone look), pad {mat, r}, noLegs, robe {mat, trim, len}
// ---------------------------------------------------------------------------
export function buildBody(rig, cfg) {
  const pre = cfg.prefix || '';
  const d = cfg.dims || rig.dims;
  const B = (n) => rig.bones[pre + n];
  const t = cfg.thick ?? 1;
  const hk = d.height / 1.8;
  const skin = cfg.skin, chestM = cfg.chest ?? skin, waistM = cfg.waist ?? chestM, pantsM = cfg.pants ?? skin;
  const bootsM = cfg.boots ?? pantsM, sleeveM = cfg.sleeve ?? skin, gloveM = cfg.glove ?? skin;
  const sk = !!cfg.skeleton;

  // pelvis
  const pw = d.hipWidth + 0.2 * t * hk;
  G.put(B('hips'), G.box(pw, 0.2 * hk, d.torsoDepth * 1.0), cfg.pelvis ?? pantsM, 0, 0.0, 0);
  // spine (waist)
  const ww = d.torsoWidth * (sk ? 0.35 : 0.95), wd = d.torsoDepth * (sk ? 0.5 : 1.0);
  G.put(B('spine'), G.box(ww, d.spineLength * 1.05, wd, 'b'), waistM, 0, -0.02, 0);
  // chest
  const cw = d.torsoWidth * (sk ? 0.55 : 1.18), cd = d.torsoDepth * (sk ? 0.7 : 1.2);
  G.put(B('chest'), G.box(cw, d.chestLength * 1.05, cd, 'b'), chestM, 0, -0.01, 0);
  if (sk) {
    for (let i = 0; i < 3; i++) {
      const y = d.chestLength * (0.2 + i * 0.28);
      G.put(B('chest'), G.box(d.torsoWidth * (1.15 - i * 0.12), 0.035 * hk, d.torsoDepth * 1.15), M.bone, 0, y, 0);
    }
    G.put(B('spine'), G.box(0.05, d.spineLength, 0.05, 'b'), M.boneD, 0, 0, -d.torsoDepth * 0.2);
  }
  // neck
  G.put(B('neck'), G.cyl(0.05 * hk * t, 0.06 * hk * t, d.neckLength + 0.05, 5, 'b'), cfg.neck ?? skin, 0, 0, 0);

  // arms + legs
  const rU = 0.085 * hk * t, rL = 0.07 * hk * t;
  for (const s of ['L', 'R']) {
    const sx = s === 'L' ? 1 : -1;
    const ua = B('upperArm_' + s), la = B('lowerArm_' + s), hand = B('hand_' + s);
    if (cfg.pad) { // shoulder pad on the upper arm bone
      G.put(ua, G.sphere(cfg.pad.r * hk, 6, 4), cfg.pad.mat, sx * 0.02, 0.02, 0, null, [1.1, 0.7, 1.1]);
    }
    G.put(ua, G.limb(rU, rL * 1.05, d.upperArmLength, 6), sleeveM);
    G.put(ua, G.sphere(rU * 1.15, 5, 4), sleeveM, 0, 0, 0);
    G.put(la, G.limb(rL * 1.05, rL * 0.9, d.lowerArmLength, 6), cfg.forearm ?? sleeveM);
    G.put(la, G.sphere(rL * 1.0, 5, 4), cfg.forearm ?? sleeveM, 0, 0, 0);
    // hand: chunky fist
    G.put(hand, G.box(rL * 2.1, d.handLength * 0.75, rL * 2.1, 't'), gloveM, 0, rL * 0.5, 0);
    if (!cfg.noLegs) {
      const ul = B('upperLeg_' + s), ll = B('lowerLeg_' + s), ft = B('foot_' + s);
      const lr = 0.1 * hk * t;
      G.put(ul, G.limb(lr, lr * 0.85, d.upperLegLength, 6), pantsM);
      G.put(ul, G.sphere(lr * 1.05, 5, 4), pantsM);
      G.put(ll, G.limb(lr * 0.88, lr * 0.75, d.lowerLegLength, 6), bootsM);
      G.put(ll, G.sphere(lr * 0.9, 5, 4), pantsM);
      const fh = Math.max(d.ankleHeight ?? 0.1, 0.1);
      G.put(ft, G.box(lr * 1.7, fh * 0.9, d.footLength * 0.85, 'c'), cfg.shoe ?? bootsM, 0, -fh * 0.45 + 0.02, d.footLength * 0.22);
    }
  }
  if (cfg.robe) { // skirt hanging from the hips bone, hides the legs
    const r = cfg.robe, len = r.len ?? (d.hipHeight - 0.18);
    G.put(B('hips'), G.cyl(d.torsoWidth * 0.72, d.torsoWidth * 1.15 * (r.flare ?? 1), len, 8, 't'), r.mat, 0, 0.05, 0);
    if (r.trim) G.put(B('hips'), G.cyl(d.torsoWidth * 1.17 * (r.flare ?? 1), d.torsoWidth * 1.2 * (r.flare ?? 1), 0.07, 8, 'c'), r.trim, 0, -len + 0.05, 0);
    if (r.sash) G.put(B('spine'), G.cyl(d.torsoWidth * 0.62, d.torsoWidth * 0.62, 0.08, 8), r.sash, 0, d.spineLength * 0.5, 0);
  }
}

// ---------------------------------------------------------------------------
// Heads (attach to bone head). Return the head radius for hats.
// ---------------------------------------------------------------------------
export function humanHead(head, d, { skin, hair = 0x6b4a2b, beard = null, eyes = 0x20202a }) {
  const hs = d.headSize * 1.2;
  const sm = getMat(skin);
  G.put(head, G.sphere(hs * 0.52, 8, 6), sm, 0, hs * 0.5, 0, null, [1, 1.08, 1.02]);
  G.put(head, G.box(hs * 0.14, hs * 0.16, hs * 0.2), sm, 0, hs * 0.44, hs * 0.5);          // nose
  G.put(head, G.box(hs * 0.14, hs * 0.1, hs * 0.05), getMat(eyes), hs * 0.17, hs * 0.56, hs * 0.47);
  G.put(head, G.box(hs * 0.14, hs * 0.1, hs * 0.05), getMat(eyes), -hs * 0.17, hs * 0.56, hs * 0.47);
  if (hair !== null) G.put(head, G.sphere(hs * 0.54, 7, 4), getMat(hair), 0, hs * 0.62, -hs * 0.06, [-0.25, 0, 0], [1, 0.8, 1.05]);
  if (beard !== null) {
    const bm = getMat(beard);
    G.put(head, G.cone(hs * 0.42, hs * 1.05, 6, 'b'), bm, 0, hs * 0.18 - hs * 0.95, hs * 0.2, [Math.PI + 0.18, 0, 0], [1, 1, 0.8]);
    G.put(head, G.box(hs * 0.5, hs * 0.1, hs * 0.1), bm, 0, hs * 0.36, hs * 0.46);
  }
  return hs;
}

export function orcHead(head, d, { skin, tuskMat = M.bone, mohawk = null, eyeGlow = 0xff4020, jawScale = 1 }) {
  const hs = d.headSize * 1.25;
  const sm = getMat(skin), dk = getMat(shade(skin, 0.7));
  G.put(head, G.box(hs * 0.95, hs * 0.7, hs * 0.9), sm, 0, hs * 0.6, 0, [0.08, 0, 0]);             // skull
  G.put(head, G.box(hs * 0.98 * jawScale, hs * 0.4, hs * 0.8), sm, 0, hs * 0.2, hs * 0.1);          // heavy jaw
  G.put(head, G.box(hs * 1.0, hs * 0.14, hs * 0.3), dk, 0, hs * 0.78, hs * 0.38);                   // brow
  G.put(head, G.box(hs * 0.18, hs * 0.1, hs * 0.05), glowMat(eyeGlow, 1.2), hs * 0.2, hs * 0.66, hs * 0.45);
  G.put(head, G.box(hs * 0.18, hs * 0.1, hs * 0.05), glowMat(eyeGlow, 1.2), -hs * 0.2, hs * 0.66, hs * 0.45);
  G.put(head, G.box(hs * 0.25, hs * 0.18, hs * 0.2), dk, 0, hs * 0.5, hs * 0.5);                    // snout
  for (const sx of [1, -1]) {
    G.put(head, G.cone(hs * 0.07, hs * 0.38, 4, 'b'), tuskMat, sx * hs * 0.3, hs * 0.28, hs * 0.5, [0.25, 0, -sx * 0.1]);
    G.put(head, G.cone(hs * 0.1, hs * 0.4, 4, 'b'), sm, sx * hs * 0.55, hs * 0.65, -hs * 0.05, [0, 0, -sx * 1.25]); // ear
  }
  if (mohawk !== null) {
    const mm = getMat(mohawk);
    for (let i = 0; i < 4; i++) G.put(head, G.cone(hs * 0.1, hs * (0.45 - i * 0.04), 4, 'b'), mm, 0, hs * 0.92, hs * (0.28 - i * 0.2), [-0.15, 0, 0]);
  }
  return hs;
}

export function skullHead(head, d, { glow = 0x5fd3a0, bone = 0xe6e2cc, jaw = true }) {
  const hs = d.headSize * 1.25;
  const bm = getMat(bone), dk = getMat(0x14121a);
  G.put(head, G.sphere(hs * 0.52, 8, 6), bm, 0, hs * 0.58, -0.01, null, [0.95, 1.0, 1.0]);
  G.put(head, G.box(hs * 0.44, hs * 0.26, hs * 0.5), bm, 0, hs * 0.22, hs * 0.18);                   // upper teeth block
  for (const sx of [1, -1]) {
    G.put(head, G.box(hs * 0.25, hs * 0.24, hs * 0.1), dk, sx * hs * 0.2, hs * 0.58, hs * 0.44);     // sockets
    G.put(head, G.ico(hs * 0.075, 0), glowMat(glow, 2.0), sx * hs * 0.2, hs * 0.58, hs * 0.47);
  }
  G.put(head, G.box(hs * 0.08, hs * 0.14, hs * 0.06), dk, 0, hs * 0.4, hs * 0.5);                    // nose hole
  if (jaw) G.put(head, G.box(hs * 0.4, hs * 0.13, hs * 0.42), getMat(shade(bone, 0.9)), 0, hs * 0.06, hs * 0.14);
  return hs;
}

// ---------------------------------------------------------------------------
// Weapons: grip at origin, long axis +Y.
// ---------------------------------------------------------------------------
export function sword(len = 0.85, { blade = M.steel, guard = M.gold, grip = M.leatherD, curved = false } = {}) {
  const g = new THREE.Group();
  G.put(g, G.cyl(0.03, 0.03, 0.22, 5), grip, 0, 0, 0);
  G.put(g, G.sphere(0.05, 5, 4), guard, 0, -0.12, 0);
  G.put(g, G.box(0.3, 0.06, 0.08), guard, 0, 0.12, 0);
  if (curved) {
    G.put(g, G.box(0.11, len * 0.55, 0.025, 'b'), blade, 0, 0.14, 0, [0.0, 0, 0]);
    G.put(g, G.box(0.13, len * 0.5, 0.025, 'b'), blade, 0, 0.14 + len * 0.5, -0.07, [-0.35, 0, 0]);
  } else {
    G.put(g, G.box(0.1, len, 0.03, 'b'), blade, 0, 0.14, 0);
    G.put(g, G.pyramid(0.1, 0.16, 0.03), blade, 0, 0.14 + len, 0);
    G.put(g, G.box(0.02, len, 0.045, 'b'), M.steelD, 0, 0.14, 0);
  }
  return g;
}
export function axe2h(headMat = M.steel, shaft = M.woodD, spikeMat = M.bone) {
  const g = new THREE.Group();
  G.put(g, G.cyl(0.035, 0.04, 1.7, 5), shaft, 0, 0.35, 0);
  G.put(g, G.sphere(0.06, 5, 4), M.iron, 0, -0.5, 0);
  for (const sz of [1, -1]) { // double bit
    G.put(g, G.box(0.05, 0.62, 0.34, 'c'), headMat, 0, 1.0, sz * 0.2, [0, 0, 0], [1, 1, 1]);
    G.put(g, G.box(0.04, 0.82, 0.07, 'c'), M.steel, 0, 1.0, sz * 0.37);
  }
  G.put(g, G.cone(0.05, 0.3, 4, 'b'), spikeMat, 0, 1.2, 0);
  G.put(g, G.box(0.1, 0.1, 0.12), M.iron, 0, 1.0, 0);
  return g;
}
export function hammer() {
  const g = new THREE.Group();
  G.put(g, G.cyl(0.03, 0.035, 0.7, 5), M.wood, 0, 0.15, 0);
  G.put(g, G.box(0.14, 0.14, 0.3), M.iron, 0, 0.55, 0);
  return g;
}
export function pickaxe() {
  const g = new THREE.Group();
  G.put(g, G.cyl(0.035, 0.04, 1.0, 5), M.wood, 0, 0.2, 0);
  G.put(g, G.box(0.06, 0.07, 0.7), M.iron, 0, 0.7, 0);
  G.put(g, G.cone(0.04, 0.2, 4, 'b'), M.iron, 0, 0.7, 0.45, [Math.PI / 2, 0, 0]);
  G.put(g, G.cone(0.04, 0.2, 4, 'b'), M.iron, 0, 0.7, -0.45, [-Math.PI / 2, 0, 0]);
  return g;
}
export function shovel() {
  const g = new THREE.Group();
  G.put(g, G.cyl(0.03, 0.035, 1.0, 5), M.woodD, 0, 0.25, 0);
  G.put(g, G.box(0.06, 0.06, 0.12), M.woodD, 0, 0.78, 0);
  G.put(g, G.box(0.26, 0.34, 0.03, 'b'), M.iron, 0, -0.35, 0.0);
  G.put(g, G.pyramid(0.26, 0.16, 0.03), M.iron, 0, -0.5, 0, [Math.PI, 0, 0]);
  return g;
}
export function spear(len = 1.6, head = M.steel) {
  const g = new THREE.Group();
  G.put(g, G.cyl(0.025, 0.03, len, 5), M.wood, 0, len * 0.25, 0);
  G.put(g, G.pyramid(0.12, 0.3, 0.04), head, 0, len * 0.25 + len * 0.5, 0);
  G.put(g, G.cyl(0.04, 0.04, 0.08, 5), getMat(0xb03020), 0, len * 0.25 + len * 0.5 - 0.03, 0);
  return g;
}
export function lance(teamColor) {
  const g = new THREE.Group();
  G.put(g, G.cyl(0.03, 0.045, 2.6, 6), M.wood, 0, 0.9, 0);
  G.put(g, G.cone(0.07, 0.4, 6, 'b'), M.steel, 0, 2.2, 0);
  G.put(g, G.cyl(0.09, 0.09, 0.08, 6), M.steelD, 0, 0.3, 0);
  // pennant
  G.put(g, G.box(0.02, 0.2, 0.5, 'b'), teamMat(teamColor), 0, 1.75, -0.28);
  return g;
}
export function roundShield(mat, rim, boss, r = 0.3) {
  const g = new THREE.Group();
  G.put(g, G.cyl(r, r, 0.05, 10), mat, 0, 0, 0, [0, 0, Math.PI / 2]);
  G.put(g, G.cyl(r * 1.06, r * 1.06, 0.035, 10), rim, 0, 0, 0, [0, 0, Math.PI / 2]);
  G.put(g, G.sphere(r * 0.28, 6, 4), boss, 0.04, 0, 0, null, [0.5, 1, 1]);
  return g;
}
const kiteCache = new Map();
function kiteGeo(w, h, t) {
  const key = `${w},${h},${t}`;
  let g = kiteCache.get(key);
  if (!g) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, h * 0.5); s.lineTo(w / 2, h * 0.5); s.lineTo(w / 2, h * 0.1);
    s.lineTo(0, -h * 0.55); s.lineTo(-w / 2, h * 0.1); s.closePath();
    g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
    g.translate(0, 0, -t / 2);
    g.rotateY(Math.PI / 2); // faces +X
    g.userData.shared = true;
    kiteCache.set(key, g);
  }
  return g;
}
export function kiteShield(teamColor, w = 0.5, h = 0.75) {
  const g = new THREE.Group();
  G.put(g, kiteGeo(w, h, 0.05), M.steel, 0, 0, 0);
  G.put(g, kiteGeo(w * 0.8, h * 0.8, 0.07), teamMat(teamColor), 0.0, 0.02, 0, null, [1, 1, 1]);
  G.put(g, G.box(0.09, h * 0.7, 0.07), M.gold, 0.0, 0.02, 0, null, null).position.x = 0.01;
  G.put(g, G.sphere(0.08, 6, 4), M.gold, 0.05, 0.1, 0);
  return g;
}
/** Bow: limbs along +Y, belly bulging toward +Z, string behind (-Z). Grip at origin. */
export function bow(len = 1.25, wood = M.wood, string = M.white) {
  const g = new THREE.Group();
  const arc = 2.0, r = len / arc;
  const holder = new THREE.Group(); holder.rotation.y = -Math.PI / 2; // torus plane XY -> ZY, +X -> +Z
  const t = new THREE.Mesh(G.torus(r, 0.03, 5, 8, arc), wood);
  t.rotation.z = -arc / 2; t.position.x = -r; t.castShadow = true;
  holder.add(t); g.add(holder);
  const half = r * Math.sin(arc / 2);
  const back = r * (1 - Math.cos(arc / 2));
  G.put(g, G.cyl(0.006, 0.006, half * 2, 3), string, 0, 0, -back);
  G.put(g, G.box(0.05, 0.16, 0.06), M.leatherD, 0, 0, 0.0);
  return g;
}
export function quiver(teamColor) {
  const g = new THREE.Group();
  G.put(g, G.cyl(0.07, 0.06, 0.5, 6), M.leather, 0, 0, 0);
  for (let i = 0; i < 4; i++) G.put(g, G.cyl(0.012, 0.012, 0.18, 3), M.wood, (i - 1.5) * 0.03, 0.3, (i % 2) * 0.02);
  for (let i = 0; i < 4; i++) G.put(g, G.box(0.04, 0.05, 0.02), M.white, (i - 1.5) * 0.03, 0.4, (i % 2) * 0.02);
  return g;
}

// Casters ------------------------------------------------------------------
export function crystalStaff({ wood = M.wood, orb, orbHalo, len = 1.9, claw = M.gold }) {
  const g = new THREE.Group();
  G.put(g, G.cyl(0.03, 0.04, len, 5), wood, 0, len * 0.3, 0);
  const top = len * 0.3 + len / 2;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    G.put(g, G.cone(0.025, 0.2, 4, 'b'), claw, Math.cos(a) * 0.07, top - 0.05, Math.sin(a) * 0.07, [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]);
  }
  G.put(g, G.ico(0.12, 0), glowMat(orb, 2.0), 0, top + 0.14, 0);
  G.put(g, G.ico(0.2, 1), glowMat(orb, 1.0, { opacity: 0.28 }), 0, top + 0.14, 0, null, null, false);
  g.userData.tipY = top + 0.14;
  return g;
}
export function totemStaff({ orb = 0x60b8ff, len = 1.8 }) {
  const g = new THREE.Group();
  G.put(g, G.cyl(0.045, 0.055, len, 5), M.woodD, 0, len * 0.3, 0);
  const top = len * 0.3 + len / 2;
  G.put(g, G.box(0.28, 0.06, 0.06), M.bone, 0, top - 0.2, 0);
  for (const sx of [1, -1]) {
    G.put(g, G.box(0.04, 0.22, 0.02), getMat(0x3aa0d0), sx * 0.13, top - 0.34, 0);
    G.put(g, G.box(0.03, 0.18, 0.02), getMat(0xd04030), sx * 0.2, top - 0.3, 0);
  }
  G.put(g, G.box(0.14, 0.12, 0.14), M.bone, 0, top - 0.06, 0);
  G.put(g, G.cone(0.06, 0.18, 4, 'b'), M.bone, 0, top + 0.05, 0);
  G.put(g, G.ico(0.14, 0), glowMat(orb, 2.2), 0, top + 0.3, 0);
  G.put(g, G.ico(0.24, 1), glowMat(orb, 1.0, { opacity: 0.25 }), 0, top + 0.3, 0, null, null, false);
  g.userData.tipY = top + 0.3;
  return g;
}
export function scytheStaff({ orb = 0xb060ff, len = 2.0 }) {
  const g = new THREE.Group();
  G.put(g, G.cyl(0.03, 0.04, len, 5), getMat(0x2a2030), 0, len * 0.3, 0);
  const top = len * 0.3 + len / 2;
  // skull
  G.put(g, G.sphere(0.1, 6, 4), M.bone, 0, top + 0.1, 0);
  G.put(g, G.box(0.09, 0.07, 0.1), M.bone, 0, top + 0.02, 0.05);
  G.put(g, G.box(0.03, 0.03, 0.03), glowMat(orb, 2.5), 0.04, top + 0.12, 0.09);
  G.put(g, G.box(0.03, 0.03, 0.03), glowMat(orb, 2.5), -0.04, top + 0.12, 0.09);
  G.put(g, G.ico(0.16, 1), glowMat(orb, 1.0, { opacity: 0.3 }), 0, top + 0.1, 0, null, null, false);
  // curved blade (arc of torus) sweeping forward off the shaft below the skull
  const bl = new THREE.Mesh(G.torus(0.34, 0.028, 4, 8, 1.7), M.steelD);
  bl.rotation.set(0, Math.PI / 2, 0); bl.rotation.z = 0.5;
  bl.position.set(0, top - 0.18, -0.02); bl.castShadow = true;
  const bh = new THREE.Group(); bh.add(bl); bh.rotation.y = 0; g.add(bh);
  G.put(g, G.pyramid(0.07, 0.2, 0.03), M.steelD, 0, top - 0.15, 0.34, [Math.PI / 2, 0, 0]);
  g.userData.tipY = top + 0.1;
  return g;
}

// Hats ----------------------------------------------------------------------
export function wizardHat(head, hs, mat, trim, tall = 1) {
  G.put(head, G.cyl(hs * 0.95, hs * 0.95, 0.04, 8), mat, 0, hs * 0.85, 0);
  G.put(head, G.cyl(hs * 0.56, hs * 0.62, hs * 0.45, 8, 'b'), mat, 0, hs * 0.85, 0, [-0.1, 0, 0]);
  G.put(head, G.cyl(hs * 0.6, hs * 0.64, 0.07, 8), trim, 0, hs * 0.92, 0);
  G.put(head, G.cone(hs * 0.5, hs * 1.1 * tall, 8, 'b'), mat, 0, hs * 1.25, -hs * 0.06, [-0.2, 0, 0]);
  G.put(head, G.cone(hs * 0.3, hs * 0.8 * tall, 6, 'b'), mat, 0, hs * 2.15 * tall - hs * 0.1, -hs * 0.35, [-0.75, 0, 0]);
}

// Cloth helpers -------------------------------------------------------------
/** Front + back panel hanging from the chest bone (tabard / loincloth). */
export function tabard(bone, d, mat, trim, len = 0.55, wide = 0.9) {
  const top = d.chestLength * 0.92;
  const w = d.torsoWidth * wide * 1.15, zf = d.torsoDepth * 0.62;
  for (const z of [zf, -zf]) {
    G.put(bone, G.box(w, len, 0.03, 't'), mat, 0, top, z);
    if (trim) G.put(bone, G.box(w, 0.05, 0.04, 't'), trim, 0, top - len, z);
  }
  for (const sx of [1, -1]) G.put(bone, G.box(0.05, 0.1, d.torsoDepth * 1.3), mat, sx * w * 0.42, top, 0); // shoulder straps
}
/** Cape hanging down the back from the chest bone. */
export function cape(bone, d, mat, len = 1.0, w = 1.1, trim = null) {
  const top = d.chestLength * 0.95, z = -d.torsoDepth * 0.72;
  G.put(bone, G.box(d.torsoWidth * w, len, 0.04, 't'), mat, 0, top, z, [0.08, 0, 0]);
  G.put(bone, G.box(d.torsoWidth * (w + 0.5), 0.1, 0.12), mat, 0, top, z + 0.04);
  if (trim) G.put(bone, G.box(d.torsoWidth * w, 0.05, 0.05, 't'), trim, 0, top - len, z - 0.07, [0.08, 0, 0]);
}
export function belt(bone, d, mat, buckle = M.gold) {
  G.put(bone, G.box(d.torsoWidth * 1.0, 0.08, d.torsoDepth * 1.05), mat, 0, d.spineLength * 0.15, 0);
  G.put(bone, G.box(0.1, 0.1, 0.04), buckle, 0, d.spineLength * 0.15, d.torsoDepth * 0.55);
}
