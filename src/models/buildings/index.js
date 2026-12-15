import * as THREE from 'three';
import { getMat } from '../materials.js';
import * as D from './detail.js';
import { buildHuman } from './human.js';
import { buildOrc } from './orc.js';
import { buildUndead } from './undead.js';

// Geometry is generated once per building type, then shared by every instance (only the team material differs).
const cache = new Map();
function compiled(id, visual) {
  let c = cache.get(id);
  if (c) return c;
  const K = new D.Kit({ moss: visual.faction === 'orc' ? true : null, dirt: visual.faction === 'undead' ? 0.4 : 0.34 });
  const info = (visual.faction === 'human' ? buildHuman : visual.faction === 'orc' ? buildOrc : buildUndead)(id, K);
  c = { slots: K.compile(), height: info.height, tris: K.tris };
  cache.set(id, c);
  return c;
}
export function buildingTris(id, visual) { return compiled(id, visual).tris; }

const ground = {
  human: [D.M(0x9a7a50, 'dirt', { repeat: 2 })], orc: [D.M(0x7a5a38, 'dirt', { repeat: 2 })], undead: [D.M(0x3a2c4a, 'dirt', { repeat: 2 })],
};
const siteCache = new Map();
const S = { wood: D.S(0x8a6a3a, 'wood', { repeat: 2 }), dirt: D.S(0x5a4632, 'dirt', { repeat: 1 }), rock: D.S(0x9a9a9a, 'rock', { repeat: 1 }) };
function siteSlots(id, fw, fd, height) {
  let c = siteCache.get(id); if (c) return c;
  const K = new D.Kit({ dirt: 0.2 }), ww = fw - 0.3, dd = fd - 0.3, ph = height * 0.5;
  K.add(D.rbox(ww, 0.14, dd, { r: 0.04, sub: 0.8, bump: 0.02 }), S.dirt);
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) K.add(D.lathe([[0, 0], [0.07, 0], [0.07, ph], [0.05, ph + 0.05], [0, ph + 0.1]], 8, { wobble: 0.03, uvs: 0.9 }), S.wood, { x: x * ww * 0.5, y: 0.1, z: z * dd * 0.5 });
  for (const s of [1, -1]) {
    D.beam(K, S.wood, [-ww / 2, ph * 0.9, s * dd * 0.5], [ww / 2, ph * 0.9, s * dd * 0.5], 0.1, 0.1);
    D.beam(K, S.wood, [s * ww * 0.5, ph * 0.9, -dd / 2], [s * ww * 0.5, ph * 0.9, dd / 2], 0.1, 0.1);
  }
  K.add(D.rbox(ww * 0.6, 0.08, 0.7, { r: 0.02, uvs: 0.9 }), S.wood, { y: 0.35, z: 0.2 });
  K.add(D.clothGrid(10, 6, (u, v) => [(u - 0.5) * ww, ph * 0.9 - v * 0.7, dd * 0.5 + 0.03 + 0.04 * Math.sin(u * 14)]), D.TEAM, { uvj: false });
  K.add(D.blob(0.3, { detail: 2, amp: 0.2, squash: [1, 0.7, 1] }), S.rock, { x: ww * 0.25, z: -dd * 0.25 });
  K.add(D.blob(0.22, { detail: 2, amp: 0.2, seed: 3, squash: [1, 0.7, 1] }), S.rock, { x: ww * 0.1, z: -dd * 0.3 });
  c = K.compile(); siteCache.set(id, c); return c;
}
export function buildBuilding(id, tc, visual) {
  const root = new THREE.Group();
  root.name = id;
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const info = compiled(id, visual);
  D.instantiate(info.slots, tc, body);
  const [fw, fd] = visual.footprint;
  // fit inside the footprint and centre on it (the check allows no overhang)
  if (!info.fit) {
    const bb = new THREE.Box3(); for (const sl of info.slots) { sl.geo.computeBoundingBox(); bb.union(sl.geo.boundingBox); }
    const sx = bb.max.x - bb.min.x, sz = bb.max.z - bb.min.z;
    info.fit = { s: Math.min(1, (fw - 0.08) / sx, (fd - 0.08) / sz), cx: (bb.max.x + bb.min.x) / 2, cz: (bb.max.z + bb.min.z) / 2 };
  }
  const fit = info.fit;
  body.scale.setScalar(fit.s); body.position.set(-fit.cx * fit.s, 0, -fit.cz * fit.s);

  // dirt foot pad so the building never blends into the grass (kept inside the footprint)
  const pad = new THREE.Mesh(D.rbox(fw - 0.06, 0.06, fd - 0.06, { r: 0.025, anchor: 'b', uvs: 0.5 }), ground[visual.faction][0]);
  pad.receiveShadow = true; pad.position.y = -0.02; pad.userData.pad = true; root.add(pad);

  // construction site: ground patch + corner poles + team cloth, shown while t < 1
  const site = new THREE.Group(); site.name = 'site'; root.add(site);
  D.instantiate(siteSlots(id, fw, fd, info.height), tc, site);

  root.userData = { footprint: [fw, fd], height: info.height * fit.s, buildingTypeId: id };
  root.userData.setProgress = (t) => {
    t = Math.max(0, Math.min(1, t));
    root.userData.progress = t;
    body.visible = t > 0.02;
    body.scale.set(fit.s, fit.s * Math.max(0.05, 0.12 + 0.88 * t), fit.s);
    site.visible = t < 1;
  };
  root.userData.setProgress(1);
  return root;
}
