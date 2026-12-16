// Arena (MOBA) landmark models: faction cores, fountain, shop. Same smooth Phase 6 kit language as the buildings.
// Origin = footprint centre, base y = 0, front = +Z. Static geometry is cached per id; animated parts are
// separate child groups driven by userData.update(dt) (cheap: rotations, scales, bobs only).
import * as THREE from 'three';
import { ARENA_VISUALS } from '../contracts.js';
import * as D from './buildings/detail.js';
import { H, O, U } from './buildings/common.js';
import { getMat } from './materials.js';
import { registerNightGlow } from '../art/index.js';

const { rbox, lathe, TEAM } = D;
const BM = (gold, wood) => ({ team: TEAM, gold, wood, goldM: gold });
const torus = (R, r, a = 10, b = 48) => new THREE.TorusGeometry(R, r, a, b);
const glowM = (c, i = 1.5, night = 0) => { const m = D.M(c, 'glow', { emissive: i }); return night ? registerNightGlow(m, { night }) : m; };

const slotCache = new Map();
/** Builds (once per id+name) a merged Kit layer and instantiates it for the team colour into a new Group. */
function layer(id, name, tc, fn) {
  const key = `${id}:${name}`;
  let c = slotCache.get(key);
  if (!c) { const K = new D.Kit({ dirt: 0.22 }); fn(K); c = { slots: K.compile(), tris: K.tris }; slotCache.set(key, c); }
  const g = new THREE.Group(); g.name = name;
  D.instantiate(c.slots, tc, g);
  return g;
}
/** Triangles of every layer built so far for an id (layers are shared by all instances). */
export function arenaTris(id) { let t = 0; for (const [k, v] of slotCache) if (k.startsWith(id + ':')) t += v.tris; return t; }

function finish(id, root, parts, height, update, fw, fd) {
  root.userData = { footprint: [fw, fd], height, buildingTypeId: id, parts };
  let time = Math.random() * 10;
  root.userData.update = (dt) => { time += dt; if (root.userData.progress >= 1) update(dt, time); };
  // construction / collapse support: the static body grows from the ground; animated parts show only when complete
  root.userData.setProgress = (t) => {
    t = Math.max(0, Math.min(1, t));
    root.userData.progress = t;
    for (const p of parts.static) { p.visible = t > 0.02; p.scale.set(1, Math.max(0.05, 0.12 + 0.88 * t), 1); }
    for (const p of parts.animated) p.visible = t >= 1;
  };
  root.userData.setProgress(1);
  return root;
}

// ============================================================================= human core: Sunspire Heart
function humanCore(tc) {
  const id = 'human_core';
  const root = new THREE.Group(); root.name = id;
  const bm = BM(H.gold, H.woodD);
  const base = layer(id, 'base', tc, (K) => {
    K.add(lathe([[0, 0], [2.95, 0], [2.95, 0.3], [2.8, 0.4], [0, 0.4]], 40, { uvs: 0.6 }), H.stoneD);
    K.add(lathe([[0, 0.4], [2.5, 0.4], [2.5, 0.8], [2.38, 0.9], [0, 0.9]], 40, { uvs: 0.6 }), H.stone);
    K.add(lathe([[0, 0.9], [2.0, 0.9], [2.0, 1.3], [1.9, 1.38], [0, 1.38]], 40, { uvs: 0.6 }), H.stoneL);
    K.add(lathe([[1.98, 1.1], [2.04, 1.12], [2.04, 1.2], [1.98, 1.22]], 40, { uvs: 1 }), H.gold, { wear: 0.2 });
    D.stoneSteps(K, H.stoneL, 1.8, 3, 0.13, 0.25, 0, 0, 2.3);
    // central spire: tapered shaft with gold bands
    K.add(lathe([[0, 1.38], [0.95, 1.38], [0.95, 1.7], [0.7, 1.9], [0.5, 4.0], [0.38, 6.2], [0.24, 7.6], [0.12, 8.2], [0, 8.3]], 12, { uvs: 0.8 }), H.white);
    K.add(lathe([[0.62, 3.0], [0.7, 3.05], [0.7, 3.25], [0.62, 3.3]], 24, { uvs: 1 }), H.gold, { wear: 0.1 });
    K.add(lathe([[0.4, 5.6], [0.46, 5.65], [0.46, 5.85], [0.4, 5.9]], 24, { uvs: 1 }), H.gold, { wear: 0.1 });
    K.add(lathe([[0.1, 8.1], [0.2, 8.2], [0.14, 8.45], [0.0, 8.5]], 16, { uvs: 1 }), H.gold, { wear: 0 });
    for (let i = 0; i < 4; i++) K.at({ ry: i * Math.PI / 2 + Math.PI / 4 }, () => K.add(rbox(0.07, 2.4, 0.05, { lvl: 0, uvs: 1 }), H.glow, { y: 3.6, z: 0.5, wear: 0 }));
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) K.at({ x: sx * 2.05, z: sz * 2.05, y: 0.9 }, () => {
      D.towerBody(K, H.stoneL, 0.3, 3.7, { rTop: 0.26, seg: 16, bands: 3 });
      K.add(lathe([[0.26, 3.6], [0.38, 3.7], [0.38, 3.8], [0, 3.85]], 16, { uvs: 1 }), H.gold, { wear: 0 });
      K.add(D.crystal(0.12, 0.34, 8), H.crystal, { y: 3.83, wear: 0 });
      K.at({ y: 3.45, z: 0.28 * sz, ry: sz > 0 ? 0 : Math.PI }, () => D.banner(K, bm, { w: 0.5, h: 1.6, amp: 0.04, notch: 0.3, phase: sx * 2 }));
    });
    for (const s of [-1, 1]) D.lantern(K, H.iron, H.glow, s * 1.2, 1.38, 1.85, 2.2);
  });
  const crown = layer(id, 'crown', tc, (K) => {
    const gold = D.M(0xffd860, 'glow', { emissive: 1.3 });
    K.add(D.crystal(0.5, 1.5, 8), gold, { wear: 0 });
    K.add(D.crystal(0.5, 1.0, 8).rotateX(Math.PI), gold, { wear: 0 });
  });
  crown.position.y = 9.4; crown.userData.base = 9.4;
  root.add(base, crown);
  const rings = [], tilts = [];
  [[1.75, 0.35, 0.6], [2.15, 1.1, -0.45], [2.45, 2.0, 0.3]].forEach(([R, tilt, spd], i) => {
    const g = layer(id, 'ring' + i, tc, (K) => {
      K.add(torus(R, 0.075 + i * 0.01, 10, 64), H.gold, { wear: 0 });
      K.add(torus(R - 0.1, 0.03, 8, 64), H.glow, { wear: 0 });
      const n = 10 + i * 2;
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; K.add(rbox(0.12, 0.2, 0.12, { r: 0.03, anchor: 'c', uvs: 1 }), H.gold, { x: Math.cos(a) * R, y: Math.sin(a) * R, rz: a, wear: 0 }); }
      K.add(D.blob(0.1, { detail: 2, amp: 0.05 }), H.crystal, { x: R, wear: 0 });
    });
    const tg = new THREE.Group(); tg.position.y = 5.1; tg.rotation.set(tilt, i * 1.1, i * 0.7);
    tg.add(g); root.add(tg);
    g.userData.spd = spd; rings.push(g); tilts.push(tg);
  });
  const halo = layer(id, 'halo', tc, (K) => K.add(lathe([[2.3, 0], [2.42, 0.0], [2.45, 0.02], [2.3, 0.02]], 48, { uvs: 0.1 }), H.glow, { wear: 0 }));
  halo.position.y = 1.4; root.add(halo);
  const parts = { static: [base], animated: [crown, halo, ...tilts] };
  finish(id, root, parts, 10.4, (dt, t) => {
    for (const r of rings) r.rotation.z += r.userData.spd * dt;
    tilts[1].rotation.y += 0.25 * dt;
    crown.position.y = crown.userData.base + Math.sin(t * 1.4) * 0.18; crown.rotation.y += dt * 0.8;
    halo.scale.setScalar(1 + Math.sin(t * 2) * 0.03);
  }, 6, 6);
  return root;
}

// ============================================================================= orc core: Warbrand Totem
function orcFace(K, s, y, ry, tusk = 1) {
  K.at({ y, ry, s: s * 1.15 }, () => K.at({ z: 0.5 }, () => {
    K.add(D.blob(0.8, { detail: 2, amp: 0.07, squash: [1.05, 0.88, 0.85], seed: 4 }), O.logL);
    K.add(rbox(1.4, 0.22, 0.34, { r: 0.09, lvl: 1, anchor: 'c', uvs: 0.9 }), O.logD, { y: 0.26, z: 0.55 });
    for (const sx of [-1, 1]) {
      K.add(lathe([[0, 0], [0.12, 0], [0.1, 0.05], [0, 0.07]], 14, { uvs: 1 }).rotateX(Math.PI / 2), O.fire, { x: sx * 0.31, y: 0.1, z: 0.64, wear: 0 });
      K.add(rbox(0.1, 0.55, 0.03, { r: 0.012, anchor: 'c', uvs: 1 }), D.S(0xc0201a, 'matte', { repeat: 2 }), { x: sx * 0.5, y: -0.1, z: 0.64, rz: sx * 0.12, wear: 0 });
      K.add(lathe([[0.06, 0], [0.05, 0.25 * tusk], [0, 0.55 * tusk]], 10, { uvs: 1 }), O.bone, { x: sx * 0.3, y: -0.45, z: 0.62, rx: 0.25, wear: 0 });
      K.add(D.blob(0.2, { detail: 1, amp: 0.1, squash: [0.35, 1, 0.8] }), O.logD, { x: sx * 0.86, y: 0.05, z: -0.05 });
    }
    K.add(rbox(0.26, 0.46, 0.34, { r: 0.1, lvl: 1, anchor: 'c', uvs: 0.9 }), O.logD, { y: -0.08, z: 0.7 });
    K.add(rbox(0.8, 0.12, 0.1, { r: 0.04, lvl: 1, anchor: 'c', uvs: 1 }), O.dark, { y: -0.4, z: 0.64 });
  }));
}
function orcCore(tc) {
  const id = 'orc_core';
  const root = new THREE.Group(); root.name = id;
  const bm = { team: TEAM, gold: O.boneY, wood: O.logD, goldM: O.bone };
  const base = layer(id, 'base', tc, (K) => {
    K.add(lathe([[0, 0], [2.85, 0], [2.9, 0.2], [2.7, 0.55], [0, 0.55]], 40, { uvs: 0.5, bump: 0.05 }), O.stone);
    K.add(lathe([[0, 0.5], [2.5, 0.5], [2.55, 0.75], [2.3, 0.95], [0, 0.95]], 40, { uvs: 0.5, wobble: 0.01 }), O.hide);
    K.add(torus(2.45, 0.07, 8, 56).rotateX(Math.PI / 2), O.rope, { y: 0.78, wear: 0 });
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; K.add(lathe([[0.1, 0], [0.07, 0.4], [0, 0.85]], 8, { uvs: 1 }), O.bone, { x: Math.sin(a) * 2.62, y: 0.5, z: Math.cos(a) * 2.62, rx: Math.cos(a) * 0.3, rz: -Math.sin(a) * 0.3, wear: 0.4 }); }
    K.add(rbox(2.2, 0.5, 2.2, { r: 0.1, lvl: 2, sub: 0.5, bump: 0.02, anchor: 'b' }), O.stone, { y: 0.9 });
    let y = 1.4;
    [1.9, 1.7, 1.55, 1.4].forEach((hh, i) => {
      const w = 1.9 - i * 0.18;
      K.add(lathe([[0, 0], [0.64 - i * 0.04, 0], [0.7 - i * 0.04, 0.1], [0.7 - i * 0.04, hh * 0.88], [0.64 - i * 0.04, hh * 0.98], [0, hh * 0.98]], 20, { uvs: 0.7, bump: 0.02 }), i % 2 ? O.log : O.logD, { y: y - hh * 0.1 });
      for (const ry of [0, Math.PI]) orcFace(K, 1.0 - i * 0.12, y + hh * 0.5, ry, i === 0 ? 1.3 : 1);
      K.add(lathe([[0.8 - i * 0.07, 0], [1.05 - i * 0.07, 0.05], [1.05 - i * 0.07, 0.12], [0.8 - i * 0.07, 0.2]], 20, { uvs: 1 }), O.boneY, { y: y + hh - 0.05, wear: 0.3 });
      y += hh * 0.92;
    });
    K.add(D.blob(0.55, { detail: 3, amp: 0.05, squash: [1, 0.9, 1.1] }), O.bone, { y: y + 0.35 });
    for (const s of [-1, 1]) {
      K.add(lathe([[0.16, 0], [0.12, 0.8], [0.05, 1.5], [0, 1.9]], 12, { uvs: 1 }), O.bone, { x: s * 0.5, y: y + 0.45, rz: -s * 0.9, wear: 0.2 });
      K.add(lathe([[0, 0], [0.12, 0.0], [0.1, 0.12], [0, 0.14]], 12).rotateX(Math.PI / 2), O.fire, { x: s * 0.2, y: y + 0.4, z: 0.46, wear: 0 });
    }
    for (const [yy, ww, hh] of [[5.6, 3.6, 2.4], [3.5, 3.0, 1.8]]) {
      D.beam(K, O.log, [-ww / 2, yy, 0], [ww / 2, yy, 0], 0.16, 0.16);
      for (const s of [-1, 1]) K.add(D.blob(0.14, { detail: 2, amp: 0.08 }), O.bone, { x: s * (ww / 2 + 0.05), y: yy, z: 0 });
      for (const s of [-1, 1]) K.at({ x: s * (ww / 2 - 0.4), y: yy - 0.05, z: 1.05 }, () => D.banner(K, bm, { w: 0.65, h: hh, amp: 0.06, notch: 0.3, phase: s * 3 + yy }));
    }
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) K.at({ x: sx * 2.1, z: sz * 2.1, y: 0.9 }, () => {
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; K.add(lathe([[0.07, 0], [0.05, 0.7], [0, 1.1]], 8, { uvs: 1 }), O.bone, { x: Math.sin(a) * 0.22, rx: -Math.cos(a) * 0.2, rz: Math.sin(a) * 0.2, wear: 0.2 }); }
      K.add(lathe([[0, 0.9], [0.3, 0.95], [0.38, 1.12], [0.3, 1.2], [0, 1.1]], 16, { uvs: 1 }), O.iron);
      K.add(D.blob(0.2, { detail: 2, amp: 0.2, squash: [1.2, 0.6, 1.2] }), O.dark, { y: 1.15 });
    });
  });
  root.add(base);
  const flames = [];
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const f = layer(id, 'flame', tc, (K) => { D.flame(K, O.fire, 0, 0, 0, 2.2, O.fireHot); D.flame(K, O.fire, 0.12, 0, 0.05, 1.3); D.flame(K, O.fire, -0.1, 0, -0.07, 1.5); });
    f.position.set(sx * 2.1, 2.1, sz * 2.1); f.userData.ph = sx * 1.7 + sz * 0.9; root.add(f); flames.push(f);
  }
  const top = layer(id, 'topflame', tc, (K) => D.flame(K, O.fire, 0, 0, 0, 3.0, O.fireHot));
  top.position.set(0, 8.4, 0); root.add(top);
  const parts = { static: [base], animated: [...flames, top] };
  finish(id, root, parts, 10.6, (dt, t) => {
    for (const f of flames) {
      const k = 1 + 0.18 * Math.sin(t * 11 + f.userData.ph) + 0.1 * Math.sin(t * 23 + f.userData.ph * 2);
      f.scale.set(1 + (k - 1) * 0.5, k, 1 + (k - 1) * 0.5); f.rotation.y += dt * 1.5;
    }
    top.scale.set(1, 1 + 0.12 * Math.sin(t * 9) + 0.08 * Math.sin(t * 17), 1);
  }, 6, 6);
  return root;
}

// ============================================================================= undead core: Reliquary of Ash
function undeadCore(tc) {
  const id = 'undead_core';
  const root = new THREE.Group(); root.name = id;
  const bm = { team: TEAM, gold: U.bone, wood: U.dark, goldM: U.bone };
  const base = layer(id, 'base', tc, (K) => {
    K.add(lathe([[0, 0], [2.95, 0], [2.95, 0.35], [2.75, 0.45], [0, 0.45]], 8, { uvs: 0.5 }), U.obsD);
    K.add(lathe([[0, 0.45], [2.4, 0.45], [2.4, 0.9], [2.25, 1.0], [0, 1.0]], 8, { uvs: 0.5 }), U.obs);
    K.add(lathe([[0, 1.0], [1.8, 1.0], [1.8, 1.4], [1.7, 1.5], [0, 1.5]], 8, { uvs: 0.5 }), U.obsL);
    K.add(lathe([[2.0, 0.0], [2.2, 0.0], [2.2, 0.02], [2.0, 0.02]], 8, { uvs: 0.5 }), U.green, { y: 0.455, wear: 0 });
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; K.add(rbox(0.06, 0.02, 0.4, { lvl: 0, anchor: 'c' }), U.green, { x: Math.sin(a) * 2.6, y: 0.47, z: Math.cos(a) * 2.6, ry: a, wear: 0 }); }
    D.stoneSteps(K, U.obsL, 1.6, 3, 0.13, 0.22, 0, 0, 2.2);
    K.add(lathe([[0, 1.5], [0.8, 1.5], [0.6, 1.9], [0.4, 2.3], [0.55, 2.6], [0.5, 2.7], [0, 2.7]], 12, { uvs: 0.8 }), U.obs);
    K.add(lathe([[0.45, 2.5], [0.62, 2.58], [0.62, 2.7], [0.1, 2.76]], 24, { uvs: 1 }), U.iron, { wear: 0.2 });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 2.4, 1.2, c * 2.4), new THREE.Vector3(s * 2.55, 3.2, c * 2.55), new THREE.Vector3(s * 1.9, 6.0, c * 1.9),
        new THREE.Vector3(s * 0.9, 8.2, c * 0.9), new THREE.Vector3(0, 9.3, 0)]);
      const tube = new THREE.TubeGeometry(curve, 32, 0.15, 10, false);
      const P = tube.attributes.position, seg = 32, rad = 11;
      for (let j = 0; j <= seg; j++) { const t = j / seg, k = 1 - 0.55 * t, cp = curve.getPoint(t); for (let m = 0; m < rad; m++) { const ii = j * rad + m; P.setXYZ(ii, cp.x + (P.getX(ii) - cp.x) * k, cp.y + (P.getY(ii) - cp.y) * k, cp.z + (P.getZ(ii) - cp.z) * k); } }
      tube.computeVertexNormals();
      K.add(tube, U.bone, { wear: 0.4 });
      K.add(D.blob(0.26, { detail: 2, amp: 0.1, squash: [1, 0.8, 1], seed: i }), U.bone, { x: s * 2.4, y: 1.2, z: c * 2.4 });
      for (const t of [0.25, 0.45, 0.65]) { const p = curve.getPoint(t); K.add(D.blob(0.2 - t * 0.1, { detail: 2, amp: 0.08, seed: i + 3 }), U.bone, { x: p.x, y: p.y, z: p.z }); }
      D.skull(K, U.bone, U.green, s * 2.45, 2.0, c * 2.45, a, 1.8, { horns: i % 2 === 0 });
    }
    K.add(D.blob(0.5, { detail: 3, amp: 0.05, squash: [1, 0.9, 1.1] }), U.bone, { y: 9.55 });
    D.skull(K, U.bone, U.green, 0, 9.85, 0.0, 0, 1.4, { horns: true });
    for (const [x, z, ry] of [[0, 1.0, 0], [0, -1.0, Math.PI], [1.0, 0, Math.PI / 2], [-1.0, 0, -Math.PI / 2]]) K.at({ x, y: 2.65, z, ry }, () => D.banner(K, bm, { w: 0.6, h: 1.9, amp: 0.05, notch: 0.3, phase: x + z }));
  });
  root.add(base);
  const soul = layer(id, 'soul', tc, (K) => {
    K.add(lathe([[0, -0.9], [0.4, -0.5], [0.6, 0.1], [0.5, 0.7], [0.25, 1.4], [0.0, 2.1]], 16, { uvs: 1, wobble: 0.1 }), U.green, { wear: 0 });
    K.add(lathe([[0, -0.6], [0.22, -0.3], [0.3, 0.1], [0.2, 0.6], [0, 1.3]], 12, { uvs: 1 }), D.M(0xd8ffe8, 'glow', { emissive: 1.8 }), { wear: 0 });
  });
  soul.position.y = 4.6; soul.userData.base = 4.6; soul.userData.sc = 1.6; root.add(soul);
  const wisps = [];
  for (let i = 0; i < 4; i++) {
    const w = layer(id, 'wisp', tc, (K) => K.add(lathe([[0, -0.15], [0.09, 0], [0.07, 0.15], [0, 0.4]], 8, { uvs: 1 }), U.green, { wear: 0 }));
    w.userData.a = i * Math.PI / 2; w.userData.r = 1.15 + (i % 2) * 0.25;
    w.position.set(Math.sin(w.userData.a) * w.userData.r, 5.2, Math.cos(w.userData.a) * w.userData.r);
    root.add(w); wisps.push(w);
  }
  const parts = { static: [base], animated: [soul, ...wisps] };
  finish(id, root, parts, 10.2, (dt, t) => {
    soul.position.y = soul.userData.base + Math.sin(t * 1.3) * 0.28; soul.rotation.y += dt * 0.9;
    soul.scale.set(1.6, 1.6 * (1 + 0.07 * Math.sin(t * 7) + 0.04 * Math.sin(t * 13)), 1.6);
    wisps.forEach((w, i) => { const a = w.userData.a + t * (0.7 + i * 0.08); w.position.set(Math.sin(a) * w.userData.r, soul.position.y + 0.3 + Math.sin(t * 2 + i) * 0.5, Math.cos(a) * w.userData.r); w.scale.setScalar(0.8 + 0.3 * Math.sin(t * 5 + i)); });
  }, 6, 6);
  return root;
}

// ============================================================================= fountain: Wellspring
function fountain(tc) {
  const id = 'fountain';
  const root = new THREE.Group(); root.name = id;
  const marble = H.white, trim = H.stoneL;
  const base = layer(id, 'base', tc, (K) => {
    K.add(lathe([[0, 0], [2.4, 0], [2.4, 0.2], [2.3, 0.28], [0, 0.28]], 32, { uvs: 0.5 }), H.stoneD);
    K.add(lathe([[2.35, 0.2], [2.25, 0.3], [2.23, 0.95], [2.35, 1.05, true], [2.35, 1.2], [2.2, 1.24], [2.0, 1.2], [2.0, 1.0], [2.05, 0.4], [0, 0.4]], 36, { uvs: 0.5 }), marble);
    K.add(torus(2.18, 0.06, 8, 40).rotateX(Math.PI / 2), H.gold, { y: 1.24, wear: 0 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; K.add(rbox(0.6, 0.5, 0.06, { r: 0.02, lvl: 1, anchor: 'c', uvs: 1 }), trim, { x: Math.sin(a) * 2.27, y: 0.68, z: Math.cos(a) * 2.27, ry: a }); K.add(D.blob(0.09, { detail: 0, amp: 0.02 }), H.gold, { x: Math.sin(a) * 2.32, y: 0.68, z: Math.cos(a) * 2.32, wear: 0 }); }
    K.add(lathe([[0, 0.4], [0.8, 0.4], [0.8, 0.6], [0.6, 0.8], [0.34, 1.1], [0.28, 2.0], [0.4, 2.2], [0.8, 2.3], [0.9, 2.45], [0.5, 2.55], [0, 2.55]], 20, { uvs: 0.8 }), marble);
    K.add(lathe([[0.28, 1.4], [0.36, 1.45], [0.36, 1.6], [0.28, 1.65]], 24, { uvs: 1 }), H.gold, { wear: 0 });
    K.add(lathe([[0, 2.5], [0.3, 2.5], [0.2, 2.9], [0.1, 3.3], [0.22, 3.4], [0.05, 3.6], [0, 3.6]], 20, { uvs: 1 }), marble);
    for (let i = 0; i < 4; i++) K.at({ ry: i * Math.PI / 2 }, () => { K.add(D.blob(0.2, { detail: 2, amp: 0.05, squash: [1, 0.9, 0.9] }), trim, { y: 2.0, z: 0.3 }); K.add(lathe([[0.06, 0], [0.05, 0.25], [0.0, 0.28]], 10, { uvs: 1 }).rotateX(Math.PI / 2), H.gold, { y: 1.95, z: 0.45, wear: 0 }); });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; K.at({ x: Math.sin(a) * 2.15, z: Math.cos(a) * 2.15, ry: a }, () => { K.add(lathe([[0.07, 0], [0.05, 2.0], [0, 2.1]], 8, { uvs: 1 }), H.gold, { wear: 0.1 }); K.add(D.blob(0.1, { detail: 2, amp: 0.02 }), H.gold, { y: 2.12, wear: 0 }); K.at({ y: 1.95, z: 0.08 }, () => D.banner(K, BM(H.gold, H.woodD), { w: 0.4, h: 1.0, amp: 0.04, notch: 0.3, phase: i * 2 })); }); }
  });
  const col = tc ?? 0x2a6fdb;
  const bright = new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.25).getHex();
  const waterMat = getMat(bright, { emissive: col, emissiveIntensity: 1.2, opacity: 0.72, roughness: 0.15 });
  const jetMat = getMat(bright, { emissive: col, emissiveIntensity: 1.6, opacity: 0.6, roughness: 0.15 });
  // Night glow (art director, Phase 8): fountain water and jets brighten after dusk; the ripple and orb stay as they are.
  registerNightGlow(waterMat, { night: 2.0 });
  registerNightGlow(jetMat, { night: 2.2 });
  const shared = (g) => { g.userData.shared = true; return g; };
  const water = new THREE.Mesh(shared(new THREE.CircleGeometry(2.0, 48).rotateX(-Math.PI / 2)), waterMat);
  water.position.y = 0.88; water.name = 'water'; water.renderOrder = 1;
  const jets = new THREE.Group(); jets.position.y = 3.3; jets.name = 'jets';
  const arcGeo = shared(new THREE.TorusGeometry(0.9, 0.05, 8, 24, Math.PI * 0.95));
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group(); arm.rotation.y = i * Math.PI / 2;
    const arc = new THREE.Mesh(arcGeo, jetMat); arc.position.set(0.9, -0.1, 0); arc.scale.set(1, 1.15, 1);
    arm.add(arc); jets.add(arm);
  }
  const ripple = new THREE.Mesh(shared(new THREE.RingGeometry(0.9, 1.0, 48).rotateX(-Math.PI / 2)), getMat(0xffffff, { emissive: bright, emissiveIntensity: 1.5, opacity: 0.45, roughness: 0.2 }));
  ripple.position.y = 0.9;
  const orb = new THREE.Mesh(shared(new THREE.SphereGeometry(0.28, 20, 14)), getMat(0xffffff, { emissive: bright, emissiveIntensity: 2, opacity: 0.85 }));
  orb.position.y = 3.95;
  root.add(base, water, jets, ripple, orb);
  const parts = { static: [base], animated: [water, jets, ripple, orb] };
  finish(id, root, parts, 4.3, (dt, t) => {
    jets.rotation.y += dt * 0.5;
    ripple.scale.setScalar(0.3 + ((t * 0.6) % 1) * 2.0);
    orb.position.y = 3.95 + Math.sin(t * 2) * 0.08; orb.scale.setScalar(1 + 0.08 * Math.sin(t * 4));
    water.position.y = 0.88 + Math.sin(t * 1.5) * 0.01;
  }, 5, 5);
  return root;
}

// ============================================================================= shop: Wandering Merchant
function shop(tc) {
  const id = 'shop';
  const root = new THREE.Group(); root.name = id;
  const wood = H.wood, woodD = H.woodD;
  const canvasA = D.S(0xf2e4c0, 'cloth', { repeat: 2, side: THREE.DoubleSide });
  const base = layer(id, 'base', tc, (K) => {
    K.add(rbox(2.8, 0.14, 2.8, { r: 0.04, sub: 0.7, bump: 0.01 }), H.stoneD);
    for (const [x, z, h] of [[-1.25, -1.15, 2.8], [1.25, -1.15, 2.8], [-1.25, 1.15, 2.2], [1.25, 1.15, 2.2]]) D.post(K, woodD, x, 0.1, z, h, 0.07, { seg: 10, wobble: 0.02 });
    D.beam(K, woodD, [-1.25, 2.85, -1.15], [1.25, 2.85, -1.15], 0.1, 0.1);
    D.beam(K, woodD, [-1.25, 2.28, 1.15], [1.25, 2.28, 1.15], 0.1, 0.1);
    for (const s of [-1, 1]) D.beam(K, woodD, [s * 1.25, 2.85, -1.15], [s * 1.25, 2.28, 1.15], 0.09, 0.09);
    const roofPt = (u, v) => [(u - 0.5) * 3.0, 2.95 - v * 0.62 + 0.04 * Math.sin(u * 20 + v * 2) - (v > 0.93 ? (v - 0.93) * 0.8 * Math.abs(Math.sin(u * Math.PI * 6)) : 0), -1.3 + v * 2.7];
    for (let i = 0; i < 6; i++) K.add(D.clothGrid(3, 6, (u, v) => roofPt((i + u) / 6, v), 0.8), i % 2 ? TEAM : canvasA, { uvj: false, wear: 0.15 });
    K.add(D.clothGrid(6, 4, (u, v) => [(u - 0.5) * 2.5, 2.8 - v * 2.5, -1.18 + 0.03 * Math.sin(u * 14)]), D.S(0x8a6a48, 'cloth', { repeat: 2, side: THREE.DoubleSide }), { uvj: false });
    K.add(rbox(2.3, 0.9, 0.7, { r: 0.04, sub: 0.5, bump: 0.01, uvs: 0.9 }), wood, { y: 0.14, z: 0.55 });
    K.add(rbox(2.5, 0.08, 0.9, { r: 0.03, uvs: 0.9 }), H.beam, { y: 1.04, z: 0.55 });
    K.add(rbox(2.0, 0.07, 0.35, { r: 0.02, uvs: 0.9 }), wood, { y: 1.55, z: -0.95 });
    K.add(rbox(2.0, 0.07, 0.35, { r: 0.02, uvs: 0.9 }), wood, { y: 0.8, z: -0.95 });
    [0xe03a4a, 0x3a7aff, 0x5ae06a, 0xb060ff, 0xffc83a].forEach((c, i) => {
      const x = -0.85 + i * 0.4;
      K.add(lathe([[0, 0], [0.06, 0.005], [0.1, 0.06], [0.08, 0.14], [0.04, 0.2], [0.04, 0.27], [0, 0.27]], 14, { uvs: 2 }), glowM(c, 0.9, 2.0), { x, y: 1.12, z: 0.7, wear: 0 });
      K.add(lathe([[0, 0], [0.045, 0], [0.045, 0.05], [0, 0.05]], 8, { uvs: 2 }), wood, { x, y: 1.37, z: 0.7, wear: 0 });
    });
    K.at({ x: -0.65, y: 1.8, z: -1.05 }, () => {
      K.add(rbox(0.07, 0.8, 0.02, { r: 0.008, anchor: 'c', uvs: 1 }), H.steel, { rz: 0.35 });
      K.add(rbox(0.3, 0.05, 0.04, { r: 0.015, anchor: 'c' }), H.gold, { x: 0.12, y: -0.38, rz: 0.35 });
    });
    K.at({ x: 0.1, y: 1.8, z: -1.05 }, () => {
      K.add(lathe([[0, -0.4], [0.025, -0.4], [0.025, 0.4], [0, 0.4]], 8, { uvs: 1 }), woodD, { rz: -0.2 });
      K.add(D.blob(0.18, { detail: 2, amp: 0.05, squash: [1.2, 1, 0.2] }), H.steel, { x: -0.08, y: 0.3, rz: -0.2 });
    });
    K.add(lathe([[0, 0], [0.3, 0], [0.32, 0.04], [0.3, 0.08], [0, 0.1]], 24, { uvs: 1 }).rotateX(Math.PI / 2), D.S(0xb07a40, 'wood', { repeat: 1 }), { x: 0.85, y: 1.8, z: -1.07 });
    K.add(D.blob(0.1, { detail: 2, amp: 0.02 }), H.iron, { x: 0.85, y: 1.8, z: -1.0 });
    K.add(rbox(0.5, 0.45, 0.5, { r: 0.03, uvs: 1.2 }), wood, { x: -1.0, y: 0.14, z: 1.05, ry: 0.3 });
    K.add(rbox(0.38, 0.36, 0.38, { r: 0.03, uvs: 1.2 }), woodD, { x: -1.0, y: 0.59, z: 1.05, ry: -0.2 });
    D.barrel(K, wood, H.iron, 1.0, 0.14, 1.05, 1.0);
    K.add(D.blob(0.28, { detail: 3, amp: 0.1, squash: [1, 1.1, 0.9] }), D.S(0xc8a874, 'cloth', { repeat: 2 }), { x: 1.0, y: 0.38, z: -0.5 });
    K.add(rbox(0.5, 0.45, 0.4, { r: 0.03, uvs: 1.2 }), wood, { x: -0.9, y: 0.14, z: -0.7 });
    for (const s of [-1, 1]) { K.add(rbox(0.015, 0.45, 0.015, { lvl: 0, anchor: 'b' }), H.iron, { x: s * 1.1, y: 1.85, z: 1.15 }); D.lantern(K, H.iron, H.glow, s * 1.1, 1.62, 1.15, 1.3); }
    K.add(rbox(0.5, 0.3, 0.04, { r: 0.015, anchor: 'c', uvs: 1 }), woodD, { x: 0, y: 1.95, z: 1.2 });
    K.add(lathe([[0, 0], [0.07, 0], [0.09, 0.08], [0, 0.1]], 12).rotateX(Math.PI / 2), H.gold, { y: 1.95, z: 1.23, wear: 0 });
  });
  root.add(base);
  const lamps = [];
  for (const s of [-1, 1]) {
    const f = layer(id, 'lamp', tc, (K) => D.flame(K, H.glow, 0, 0, 0, 0.4));
    f.position.set(s * 1.1, 1.67, 1.15); f.userData.ph = s; root.add(f); lamps.push(f);
  }
  const parts = { static: [base], animated: lamps };
  finish(id, root, parts, 3.0, (dt, t) => { for (const f of lamps) f.scale.set(1, 1 + 0.15 * Math.sin(t * 9 + f.userData.ph * 3) + 0.08 * Math.sin(t * 21), 1); }, 3, 3);
  return root;
}

const BUILDERS = { human_core: humanCore, orc_core: orcCore, undead_core: undeadCore, fountain, shop };

export function buildArena(id, teamColor) {
  const v = ARENA_VISUALS[id];
  const fn = BUILDERS[id];
  if (!v || !fn) throw new Error(`buildArenaModel: unknown arena id "${id}"`);
  const root = fn(teamColor ?? 0x2a6fdb);
  root.userData.footprint = [...v.footprint];
  return root;
}
