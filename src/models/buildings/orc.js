// Orc buildings: log walls, hide roofs, bone spikes, skulls, war banners.
import * as THREE from 'three';
import * as D from './detail.js';
import { O } from './common.js';

const { rbox, lathe, beam, TEAM, TEAM_D, TEAM_M } = D;
const BM = { team: TEAM, gold: O.boneY, wood: O.logD, goldM: O.bone };
const face = (K, d, ry, fn) => K.at({ x: Math.sin(ry) * d, z: Math.cos(ry) * d, ry }, fn);

/** horizontal log along local +Y (rotate it yourself) */
const logG = (len, r, seg = 8) => lathe([[0, 0], [r * 0.82, 0], [r, 0.03], [r, len - 0.03], [r * 0.82, len], [0, len]], seg, { wobble: 0.03, bump: 0.012, uvs: 0.9 });
function logX(K, mat, x, y, z, len, r = 0.24) { K.add(logG(len, r), mat, { x: x - len / 2, y, z, rz: -Math.PI / 2 }); }
function logZ(K, mat, x, y, z, len, r = 0.24) { K.add(logG(len, r), mat, { x, y, z: z - len / 2, rx: Math.PI / 2 }); }
function spikePost(K, x, z, h, r = 0.11, y = 0, tip = 0.35) { D.post(K, O.log, x, y, z, h, r, { tip, seg: 8, wobble: 0.05 }); }
const tie = (K, x, y, z, r, ry = 0) => K.add(new THREE.TorusGeometry(r, 0.018, 5, 14).rotateX(Math.PI / 2), O.rope, { x, y, z, ry });
function spikes(K, mat, n, fn, len = 0.4, r = 0.07) {
  for (let i = 0; i < n; i++) { const p = fn(i); K.add(lathe([[0, 0], [r, 0], [r * 0.8, len * 0.3], [r * 0.3, len * 0.75], [0, len]], 6, { uvs: 1.4 }), mat, p); }
}
function crudeDoor(K, w, h, withSkull = true) {
  K.add(D.extrude(D.archShape(w, h), 0.1, 0.012, 10), O.dark, { z: 0.0 });
  for (const s of [-1, 1]) D.post(K, O.logD, s * (w / 2 + 0.1), 0, 0.05, h + 0.1, 0.09, { seg: 8, tip: 0.0 });
  beam(K, O.logD, [-w / 2 - 0.2, h + 0.05, 0.06], [w / 2 + 0.2, h + 0.05, 0.06], 0.16, 0.16);
  K.add(D.clothGrid(6, 6, (u, v) => [-w / 2 - 0.02 + u * 0.28, h - v * h * 0.7, 0.1 + 0.03 * Math.sin(v * 7 + u * 4)]), O.hideD, { uvj: false });
  if (withSkull) D.skull(K, O.bone, O.blue, 0, h + 0.3, 0.1, 0, 1.4, { socket: O.blue });
}

function hall(K) {
  K.add(rbox(4.5, 0.3, 4.3, { r: 0.06, sub: 0.6, bump: 0.025 }), O.stone);
  // log walls: 6 courses, notched corners (ends overshoot)
  for (let i = 0; i < 6; i++) {
    const y = 0.3 + i * 0.5 + 0.25, m = i % 2 ? O.log : O.logD, off = i % 2 ? 0.0 : 0.12;
    for (const s of [1, -1]) { logX(K, m, 0, y, s * 1.75 + s * off * 0.3, 4.2, 0.26); logZ(K, m, s * 1.9 + s * off * 0.3, y + 0.25, 0, 3.8, 0.26); }
  }
  for (const [x, z] of [[2.05, 1.9], [-2.05, 1.9], [2.05, -1.9], [-2.05, -1.9]]) spikePost(K, x, z, 4.1, 0.17, 0, 0.5);
  // hide roof
  K.at({ y: 3.3 }, () => {
    D.gableRoof(K, { L: 4.3, W: 4.2, H: 2.7, over: 0.3, mat: O.roof, wallMat: O.hide, capMat: O.logD, trimMat: O.logD, rows: 9, lip: 0.1, tileW: 0.4, wave: 0.05, rough: 0.025, endOver: 0.2 });
    for (let i = 0; i < 6; i++) { const x = -1.9 + i * 0.76; K.add(D.lathe([[0, 0], [0.1, 0], [0.06, 0.25], [0.0, 0.62]], 6), O.boneY, { x, y: 2.65, z: 0 }); }
    for (const sx of [1, -1]) for (const s2 of [1, -1]) {
      beam(K, O.logL, [sx * 2.2, 1.9, -s2 * 0.7], [sx * 2.2, 3.0, s2 * 0.7], 0.14, 0.14);
      K.add(lathe([[0, 0], [0.08, 0], [0.04, 0.25], [0, 0.5]], 6), O.bone, { x: sx * 2.2, y: 3.0, z: s2 * 0.7, rx: s2 * 0.5 });
    }
    // red hide patches on the slope + team hide strips
    for (const [x, y] of [[-1.3, 1.0], [0.9, 1.5], [-0.2, 0.55]]) K.add(D.patch([x - 0.55, y - 0.3, 2.0 - y * 0.74], [x + 0.55, y - 0.3, 2.0 - y * 0.74], [x + 0.5, y + 0.3, 2.0 - (y + 0.6) * 0.74], [x - 0.5, y + 0.3, 2.0 - (y + 0.6) * 0.74], { rows: 3, lip: 0.07 }), O.hideR, { y: 0.0, z: 0.0, wear: 0.4 });
  });
  // entrance
  K.at({ z: 1.78 + 0.28 }, () => { crudeDoor(K, 1.0, 1.9); });
  for (const sx of [1, -1]) { spikePost(K, sx * 1.0, 2.3, 2.7, 0.13, 0, 0.4); D.skull(K, O.bone, O.blue, sx * 1.0, 2.45, 2.42, 0, 1.5, { socket: O.blue }); }
  D.skull(K, O.bone, O.blue, 0, 3.4, 2.1, 0, 2.2, { socket: O.blue, horns: true });
  // team war banners (large)
  K.at({ x: -2.15, y: 3.8, z: 1.9, ry: Math.PI / 2 }, () => D.banner(K, BM, { w: 1.0, h: 2.2, amp: 0.07 }));
  K.at({ x: 2.15, y: 3.8, z: 1.9, ry: -Math.PI / 2 }, () => D.banner(K, BM, { w: 1.0, h: 2.2, amp: 0.07, phase: 2 }));
  K.at({ x: 0, y: 3.15, z: 2.12 }, () => D.banner(K, BM, { w: 1.7, h: 1.0, amp: 0.06, freq: 3 }));
  // bone spikes along the wall tops, brazier
  spikes(K, O.bone, 8, (i) => ({ x: -1.6 + i * 0.46, y: 3.0, z: 2.0, rx: 0.9 }), 0.45, 0.06);
  for (const s of [-1, 1]) {
    K.add(lathe([[0, 0.5], [0.04, 0.5], [0.04, 0.0]], 6), O.iron, { x: s * 1.8, z: 2.5 });
    K.add(lathe([[0.2, 0.5], [0.13, 0.4], [0.0, 0.38]], 10), O.iron, { x: s * 1.8, z: 2.5 });
    D.flame(K, O.fire, s * 1.8, 0.5, 2.5, 1.1, O.fireHot);
  }
  tie(K, 2.05, 2.4, 1.9, 0.19); tie(K, -2.05, 2.4, 1.9, 0.19);
  return { height: 6.9 };
}

function barracks(K) {
  K.add(lathe([[0, 0], [2.0, 0], [2.0, 0.08], [0, 0.1]], 28, { bump: 0.02, uvs: 0.5 }), O.sand);
  K.add(lathe([[1.45, 0.02], [1.95, 0.02], [1.95, 0.14], [1.45, 0.1]], 28, { bump: 0.03, uvs: 0.5 }), O.dirt);
  const n = 20;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI / 2) < 0.4) continue;
    const h = 2.1 + ((i * 7) % 4) * 0.25;
    spikePost(K, Math.cos(a) * 1.8, Math.sin(a) * 1.8, h, 0.15, 0, 0.4);
  }
  K.add(new THREE.TorusGeometry(1.8, 0.05, 6, 48).rotateX(Math.PI / 2), O.rope, { y: 1.0 });
  K.add(new THREE.TorusGeometry(1.8, 0.05, 6, 48).rotateX(Math.PI / 2), O.rope, { y: 1.7 });
  // gate
  for (const sx of [1, -1]) { D.post(K, O.logL, sx * 0.62, 0, 1.8, 3.1, 0.2, { tip: 0.5, seg: 8 }); D.skull(K, O.bone, O.blue, sx * 0.62, 2.4, 2.02, 0, 1.6, { socket: O.blue }); }
  beam(K, O.logD, [-0.7, 2.5, 1.8], [0.7, 2.5, 1.8], 0.2, 0.2);
  K.at({ x: 0, y: 2.5, z: 1.92 }, () => D.banner(K, BM, { w: 1.0, h: 1.2, amp: 0.06 }));
  // war drum with team band
  K.at({ x: -0.75, y: 0.1, z: -0.2 }, () => {
    K.add(lathe([[0, 0], [0.4, 0.0], [0.5, 0.2], [0.55, 0.45], [0.5, 0.65], [0.0, 0.68]], 20), O.logD);
    K.add(lathe([[0.0, 0.72], [0.5, 0.7], [0.54, 0.68]], 20), O.drum);
    K.add(lathe([[0.512, 0.3], [0.56, 0.32], [0.56, 0.5], [0.52, 0.52]], 20), TEAM_M);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; K.add(rbox(0.04, 0.5, 0.02, { lvl: 0, uvs: 1 }), O.rope, { x: Math.sin(a) * 0.53, y: 0.1, z: Math.cos(a) * 0.53, ry: a, rx: 0.2 }); }
    for (const s of [-1, 1]) K.add(lathe([[0, 0], [0.025, 0], [0.025, 0.5], [0.05, 0.55], [0, 0.6]], 6), O.logL, { x: s * 0.2, y: 0.74, z: 0.1, rx: 1.3, rz: s * 0.3 });
  });
  // war pole
  K.at({ x: 0.4, y: 0.1, z: 0.1 }, () => {
    D.post(K, O.log, 0, 0, 0, 3.8, 0.1, { tip: 0.0, seg: 8 });
    D.skull(K, O.bone, O.blue, 0, 3.95, 0, 0, 1.4, { socket: O.blue, horns: true });
    K.at({ y: 3.6, ry: 0.6 }, () => D.banner(K, BM, { w: 0.9, h: 1.6, amp: 0.07 }));
  });
  // weapon rack
  K.at({ x: 1.0, z: -1.0 }, () => {
    for (const s of [-1, 1]) D.post(K, O.logD, s * 0.6, 0, 0, 1.1, 0.05, { seg: 6 });
    beam(K, O.logD, [-0.6, 1.0, 0], [0.6, 1.0, 0], 0.07, 0.07);
    for (let i = 0; i < 4; i++) { K.add(rbox(0.05, 0.75, 0.025, { r: 0.01, uvs: 1 }), O.iron, { x: -0.4 + i * 0.27, y: 0.35, z: 0.03 }); K.add(rbox(0.13, 0.06, 0.04, { r: 0.012, uvs: 1 }), O.rust, { x: -0.4 + i * 0.27, y: 0.32, z: 0.03 }); }
  });
  return { height: 4.3 };
}

function farm(K) {
  K.add(lathe([[0, 0], [1.42, 0], [1.4, 0.12], [0, 0.14]], 20, { bump: 0.02 }), O.dirt);
  // stone footing ring 0.15 m high: separates the hut base from the red/brown dirt yard
  K.add(lathe([[1.16, 0], [1.44, 0], [1.46, 0.08], [1.43, 0.15], [1.16, 0.15]], 20, { bump: 0.02, uvs: 0.6 }), O.footing);
  K.add(lathe([[1.2, 0.1], [1.26, 0.4], [1.28, 0.8], [1.2, 1.1], [1.0, 1.1]], 20, { wobble: 0.03, bump: 0.02, uvs: 0.7 }), O.hide);
  K.add(lathe([[1.28, 0.55], [1.32, 0.62], [1.34, 0.9], [1.28, 0.96]], 20, { uvs: 0.7 }), TEAM_M);
  K.at({ y: 1.0 }, () => K.add(D.coneRoof(1.55, 2.2, 20, { rows: 6, lip: 0.1, curve: 0.2, bump: 0.02, wobble: 0.03 }), O.roof));
  for (const a of [0.3, 2.4]) K.add(lathe([[0, 0], [0.05, 0], [0.04, 0.6], [0, 0.7]], 6, { wobble: 0.04 }), O.logL, { y: 2.95, ry: a, rx: 0.4, rz: 0.1 });
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.5; K.add(D.clothGrid(5, 6, (u, v) => [(u - 0.5) * 0.5 * (1 - v * 0.3), -v * 0.95, 0.02 * Math.sin(u * 7)]), O.hideR, { x: Math.sin(a) * 1.3, y: 1.0, z: Math.cos(a) * 1.3, ry: a, rx: 0.0, uvj: false }); }
  K.at({ z: 1.27 }, () => crudeDoor(K, 0.6, 0.85, false));
  D.skull(K, O.bone, O.blue, 0, 1.5, 1.45, 0, 1.3, { socket: O.blue });
  for (const [x, z, h] of [[1.1, 1.0, 1.0], [-1.0, 1.1, 0.8]]) { D.post(K, O.logD, x, 0, z, h + 0.5, 0.04, { seg: 6 }); }
  K.at({ x: 1.1, y: 1.4, z: 1.0 }, () => D.banner(K, BM, { w: 0.5, h: 0.8, notch: 0.25 }));
  // team banners 0.7 x 1.1 m on the hut front, either side of the door, hung on the wall
  for (const s of [-1, 1]) face(K, 1.33, s * 0.55, () => K.at({ y: 1.2 }, () => D.banner(K, BM, { w: 0.7, h: 1.1, amp: 0.04, notch: 0.2 })));
  beam(K, O.logD, [-1.1, 0.9, 1.1], [-0.4, 0.9, 1.6], 0.05, 0.05);
  spikes(K, O.bone, 5, (i) => ({ x: -0.6 + i * 0.3, y: 1.12, z: 1.28, rx: 1.0 }), 0.3, 0.04);
  return { height: 3.6 };
}

function spiritlodge(K) {
  K.add(lathe([[0, 0], [1.95, 0], [1.93, 0.14], [0, 0.16]], 24, { bump: 0.02 }), O.dirt);
  K.add(lathe([[1.7, 0.1], [1.75, 0.5], [1.7, 1.0], [1.4, 1.0]], 24, { wobble: 0.02, bump: 0.02, uvs: 0.7 }), O.hide);
  K.add(lathe([[1.76, 0.6], [1.82, 0.64], [1.82, 0.92], [1.74, 0.96]], 24, { uvs: 0.7 }), TEAM_M);
  K.at({ y: 1.0 }, () => K.add(D.coneRoof(1.85, 2.5, 24, { rows: 7, lip: 0.1, curve: 0.3, bump: 0.02, wobble: 0.02 }), O.roof));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.26; K.add(D.clothGrid(5, 6, (u, v) => [(u - 0.5) * 0.45 * (1 - v * 0.4), -v * 1.25, 0.025 * Math.sin(u * 8 + i)]), O.hideR, { x: Math.sin(a) * 1.72, y: 1.0, z: Math.cos(a) * 1.72, ry: a, uvj: false }); }
  // totem pole through the roof
  K.add(lathe([[0, 0.1], [0.34, 0.1], [0.3, 0.3], [0.28, 5.6], [0, 5.7]], 12, { wobble: 0.03, bump: 0.012, uvs: 0.8 }), O.log);
  [1.5, 2.5, 3.5, 4.5].forEach((y, i) => {
    K.add(rbox(0.7, 0.85, 0.7, { r: 0.1, lvl: 2, bump: 0.02, sub: 0.3 }), i % 2 ? O.logL : O.logD, { y: y - 0.1, ry: i * 0.5 });
    K.at({ y: y + 0.28, ry: i * 0.5 }, () => {
      for (const s of [-1, 1]) K.add(lathe([[0, 0], [0.07, 0], [0.06, 0.04], [0, 0.07]], 8).rotateX(Math.PI / 2), O.blue, { x: s * 0.14, z: 0.34, wear: 0 });
      K.add(rbox(0.3, 0.07, 0.07, { r: 0.02 }), O.dark, { y: -0.2, z: 0.35 });
      K.add(lathe([[0, 0], [0.05, 0], [0, 0.22]], 6), O.bone, { x: 0.1, y: -0.2, z: 0.36, rx: Math.PI });
      K.add(lathe([[0, 0], [0.05, 0], [0, 0.22]], 6), O.bone, { x: -0.1, y: -0.2, z: 0.36, rx: Math.PI });
    });
  });
  for (const s of [1, -1]) { beam(K, O.logD, [s * 0.1, 5.3, 0], [s * 1.0, 5.55, 0], 0.12, 0.1); K.add(lathe([[0, 0], [0.07, 0], [0, 0.4]], 6), O.bone, { x: s * 1.0, y: 5.55, rz: -s * 1.2 }); }
  K.add(lathe([[0, 5.7], [0.3, 5.7], [0.15, 6.0], [0, 6.2]], 8), O.bone);
  K.add(D.crystal(0.2, 0.55, 8), O.blue, { y: 6.2, wear: 0 });
  K.add(new THREE.TorusGeometry(0.42, 0.02, 6, 24).rotateX(Math.PI / 2 - 0.3), O.blue, { y: 6.55, wear: 0 });
  // bone chimes
  K.add(new THREE.TorusGeometry(0.95, 0.04, 6, 24).rotateX(Math.PI / 2), O.logD, { y: 4.4 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; K.add(D.boneGeo(0.4 + (i % 3) * 0.12, 0.025, 6), O.bone, { x: Math.sin(a) * 0.95, y: 4.4 - (0.4 + (i % 3) * 0.12), z: Math.cos(a) * 0.95, wear: 0.3 }); }
  K.at({ z: 1.7 }, () => crudeDoor(K, 0.7, 1.1, false));
  for (const sx of [1, -1]) { D.post(K, O.logD, sx * 1.05, 0, 1.85, 1.5, 0.08, { seg: 8, tip: 0.1 }); K.add(D.crystal(0.14, 0.34, 6), O.blue, { x: sx * 1.05, y: 1.65, z: 1.85, wear: 0 }); }
  K.at({ x: 1.6, y: 2.3, z: 1.1, ry: 0.6 }, () => D.banner(K, BM, { w: 0.6, h: 1.3 }));
  K.at({ x: -1.6, y: 2.3, z: 1.1, ry: -0.6 }, () => D.banner(K, BM, { w: 0.6, h: 1.3, phase: 3 }));
  return { height: 7.0 };
}

function tower(K) {
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) D.post(K, O.log, x * 0.62, 0, z * 0.62, 3.7, 0.12, { seg: 8, rx: -z * 0.05, rz: x * 0.05, tip: 0 });
  for (const y of [0.9, 1.9, 2.8]) for (const s of [1, -1]) { beam(K, O.logD, [-0.62, y, s * 0.6], [0.62, y, s * 0.6], 0.07, 0.07); beam(K, O.logD, [s * 0.6, y, -0.62], [s * 0.6, y, 0.62], 0.07, 0.07); }
  for (const s of [1, -1]) { beam(K, O.logD, [-0.62, 0.9, s * 0.6], [0.62, 2.8, s * 0.6], 0.06, 0.06); beam(K, O.logD, [0.62, 0.9, s * 0.6], [-0.62, 2.8, s * 0.6], 0.06, 0.06); }
  K.add(rbox(1.9, 0.18, 1.9, { r: 0.04, uvs: 0.9, sub: 0.4 }), O.plank, { y: 3.4 });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const x = Math.max(-0.9, Math.min(0.9, Math.cos(a) * 1.25)), z = Math.max(-0.9, Math.min(0.9, Math.sin(a) * 1.25));
    D.post(K, O.log, x, 3.55, z, 0.9, 0.065, { tip: 0.3, seg: 7 });
  }
  beam(K, O.logD, [-0.9, 3.95, 0.9], [0.9, 3.95, 0.9], 0.07, 0.07); beam(K, O.logD, [-0.9, 3.95, -0.9], [0.9, 3.95, -0.9], 0.07, 0.07);
  for (const [x, z] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) D.post(K, O.logD, x, 3.55, z, 1.4, 0.06, { seg: 6 });
  K.at({ y: 4.7 }, () => K.add(D.coneRoof(1.05, 1.0, 12, { rows: 4, lip: 0.08, bump: 0.02, wobble: 0.03 }), O.roof));
  K.add(lathe([[0, 0], [0.04, 0], [0, 0.35]], 6), O.bone, { y: 5.65 });
  D.skull(K, O.bone, O.blue, 0, 3.75, 1.0, 0, 1.3, { socket: O.blue });
  K.at({ x: 0, y: 3.9, z: 1.0 }, () => D.banner(K, BM, { w: 1.3, h: 1.0, amp: 0.05, freq: 3 }));
  K.at({ x: 1.0, y: 3.95, z: 0.0, ry: Math.PI / 2 }, () => D.banner(K, BM, { w: 0.9, h: 0.8 }));
  for (const sx of [0.14, -0.14]) beam(K, O.logD, [sx + 0.3, 0.0, 1.0], [sx + 0.3, 3.4, 0.85], 0.06, 0.06);
  for (let i = 0; i < 8; i++) beam(K, O.logD, [0.16, 0.3 + i * 0.4, 0.98 - i * 0.02], [0.44, 0.3 + i * 0.4, 0.98 - i * 0.02], 0.04, 0.05);
  return { height: 5.8 };
}

export function buildOrc(id, K) {
  switch (id) {
    case 'orc_hall': return hall(K);
    case 'orc_barracks': return barracks(K);
    case 'orc_farm': return farm(K);
    case 'orc_spiritlodge': return spiritlodge(K);
    case 'orc_tower': return tower(K);
  }
  throw new Error(`unknown building ${id}`);
}
