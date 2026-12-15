// Human buildings: bevelled stone, shingle roofs, timber, banners. All geometry goes into a Kit.
import * as THREE from 'three';
import * as D from './detail.js';
import { H } from './common.js';

const { rbox, lathe, beam, TEAM, TEAM_D, TEAM_M } = D;
const DM = { frame: H.stoneL, door: H.door, iron: H.iron, dark: H.dark, glow: H.glow, wood: H.woodD };
const BM = { team: TEAM, gold: H.gold, wood: H.woodD, goldM: H.gold };
const face = (K, d, ry, fn) => K.at({ x: Math.sin(ry) * d, z: Math.cos(ry) * d, ry }, fn);

function hall(K) {
  K.add(rbox(4.5, 0.36, 4.5, { r: 0.06, sub: 0.6, bump: 0.01 }), H.stoneD);
  K.add(rbox(4.0, 2.8, 4.0, { r: 0.05, sub: 0.5, bump: 0.014 }), H.stone, { y: 0.3 });
  // corner quoins
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < 5; i++) {
    const w = i % 2 ? 0.34 : 0.26;
    K.add(rbox(w + 0.06, 0.34, w + 0.06, { lvl: 0, uvs: 0.9 }), H.stoneL, { x: sx * (2.0 - w / 2 + 0.03), y: 0.42 + i * 0.52, z: sz * (2.0 - w / 2 + 0.03) });
  }
  K.add(rbox(4.2, 0.16, 4.2, { r: 0.04, sub: 0.6 }), H.stoneL, { y: 2.98 });
  D.merlonBox(K, H.stoneL, 4.0, 4.0, 3.14, 0.5, 0.36, 0.22);
  K.add(rbox(2.7, 2.7, 2.7, { r: 0.05, sub: 0.5, bump: 0.012 }), H.stoneL, { y: 3.1 });
  K.add(rbox(2.9, 0.16, 2.9, { r: 0.04, sub: 0.6 }), H.stone, { y: 5.7 });
  K.at({ y: 5.8 }, () => {
    D.hipRoof(K, { L: 2.9, W: 2.9, H: 1.8, over: 0.2, mat: H.slate, trimMat: H.beam, rows: 9 });
    K.add(lathe([[0, 1.7], [0.06, 1.7], [0.09, 1.9], [0.04, 2.1], [0.07, 2.2], [0, 2.45]], 10, { uvs: 1 }), H.gold, { y: 0 });
    K.add(lathe([[0, 0], [0.12, 0], [0.1, 0.12], [0, 0.14]], 10), H.gold, { y: 1.78 });
    K.add(rbox(0.04, 0.04, 0.0 + 0.5, { lvl: 0 }), H.gold, { y: 2.2, x: 0 });
    K.at({ x: 0.0, y: 2.38, z: 0, ry: 0.5 }, () => D.banner(K, BM, { w: 0.9, h: 0.7, amp: 0.05, notch: 0.25 }));
  });
  // corner towers
  for (const [x, z] of [[1.78, 1.78], [-1.78, 1.78], [1.78, -1.78], [-1.78, -1.78]]) K.at({ x, z }, () => {
    D.towerBody(K, H.stone, 0.62, 4.1, { rTop: 0.58, seg: 16, bands: 4 });
    K.add(lathe([[0.55, 3.9], [0.72, 4.05], [0.74, 4.2], [0.68, 4.3], [0.0, 4.3]], 20, { uvs: 0.5 }), H.stoneL);
    K.add(lathe([[0.58, 1.9], [0.64, 1.9], [0.64, 2.0], [0.58, 2.0]], 20, { uvs: 1 }), H.gold, { wear: 0.3 });
    K.at({ y: 4.28 }, () => { K.add(D.coneRoof(0.8, 1.6, 16, { rows: 5, lip: 0.045, curve: 0.25 }), H.slate); K.add(lathe([[0, 1.5], [0.05, 1.5], [0.07, 1.65], [0.03, 1.8], [0, 2.0]], 8), H.gold); });
    for (const a of [0.8, 2.4, 3.9, 5.5]) K.at({ x: Math.sin(a) * 0.6, z: Math.cos(a) * 0.6, ry: a, y: 3.0 }, () => D.slit(K, H.dark, 0.5));
    K.at({ y: 5.95, ry: x * z > 0 ? 0.3 : -0.3 }, () => D.banner(K, BM, { w: 0.5, h: 0.45, amp: 0.04, notch: 0.3, phase: x }));
  });
  // gate + steps + torches + banners
  face(K, 2.0, 0, () => {
    D.archDoor(K, DM, { w: 1.1, h: 1.55, f: 0.14 });
    D.stoneSteps(K, H.stoneD, 1.7, 2, 0.1, 0.2, 0, 0.0, 0.12);
    K.at({ y: 2.98, z: 0.08 }, () => D.banner(K, BM, { w: 1.5, h: 0.95, amp: 0.05, freq: 3, notch: 0.2 }));
    for (const s of [-1, 1]) {
      K.at({ x: s * 0.95, y: 1.2, z: 0.04 }, () => { K.add(rbox(0.08, 0.6, 0.08, { r: 0.02, uvs: 1 }), H.iron, { y: 0.0 }); });
      D.lantern(K, H.iron, H.glow, s * 0.86, 1.05, 0.2, 1.2);
    }
    for (const x of [-1.2, 1.2]) K.at({ x, y: 1.3 }, () => D.arcWindow(K, DM, { w: 0.3, h: 0.62 }));
  });
  for (const ry of [Math.PI / 2, -Math.PI / 2, Math.PI]) face(K, 2.0, ry, () => {
    for (const x of [-1.0, 1.0]) K.at({ x, y: 1.4 }, () => D.arcWindow(K, DM, { w: 0.32, h: 0.7 }));
  });
  for (const ry of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) face(K, 1.35, ry, () => {
    for (const x of ry === 0 ? [-0.85, 0.85] : [0]) K.at({ x, y: 3.8 }, () => D.arcWindow(K, DM, { w: 0.32, h: 0.9 }));
    K.at({ y: 5.0 }, () => D.slit(K, H.glow, 0.4, 0.12));
  });
  face(K, 1.35, 0, () => K.at({ y: 5.5, z: 0.08 }, () => D.banner(K, BM, { w: 0.8, h: 1.7, phase: 0.5 })));
  // keep side banners
  face(K, 1.35, Math.PI / 2, () => K.at({ x: 0.0, y: 5.4, z: 0.08 }, () => D.banner(K, BM, { w: 0.7, h: 1.5, phase: 2 })));
  face(K, 1.35, -Math.PI / 2, () => K.at({ x: 0.0, y: 5.4, z: 0.08 }, () => D.banner(K, BM, { w: 0.7, h: 1.5, phase: 4 })));
  return { height: 8.2 };
}

function barracks(K) {
  K.add(rbox(3.7, 1.1, 3.0, { r: 0.05, sub: 0.5, bump: 0.014 }), H.stone, { z: -0.3 });
  K.add(rbox(3.8, 0.14, 3.1, { r: 0.04, sub: 0.7 }), H.stoneL, { y: 1.05, z: -0.3 });
  // timber frame upper storey (plaster infill + beams)
  K.add(rbox(3.5, 1.45, 2.8, { r: 0.04, sub: 0.7, bump: 0.01, uvs: 0.6 }), H.plaster, { y: 1.15, z: -0.3 });
  K.at({ z: -0.3 }, () => {
    for (const s of [1, -1]) {
      for (let i = 0; i <= 4; i++) { const x = -1.72 + i * 0.86; D.post(K, H.beam, x, 1.12, s * 1.42, 1.5, 0.07, { seg: 8, wobble: 0.02 }); }
      beam(K, H.beam, [-1.78, 1.2, s * 1.43], [1.78, 1.2, s * 1.43], 0.12, 0.12);
      beam(K, H.beam, [-1.78, 2.55, s * 1.43], [1.78, 2.55, s * 1.43], 0.14, 0.14);
      for (const x of [-1.29, 1.29]) beam(K, H.beam, [x - 0.43, 1.2, s * 1.44], [x + 0.43, 2.55, s * 1.44], 0.07, 0.07);
      for (const z of [-0.7, 0, 0.7]) D.post(K, H.beam, s * 1.77, 1.12, z, 1.5, 0.07, { seg: 8 });
    }
    beam(K, H.beam, [-1.78, 1.2, 1.43], [-1.78, 1.2, -1.43], 0.12, 0.12);
    beam(K, H.beam, [1.78, 1.2, 1.43], [1.78, 1.2, -1.43], 0.12, 0.12);
    // projecting beam ends (end grain)
    for (let i = 0; i < 5; i++) K.add(rbox(0.12, 0.12, 0.3, { r: 0.02, uvs: 1.5 }), H.beam, { x: -1.72 + i * 0.86, y: 1.3, z: 1.52 });
  });
  K.at({ y: 2.6, z: -0.3 }, () => D.gableRoof(K, { L: 3.7, W: 3.2, H: 1.5, over: 0.3, mat: H.slate, wallMat: H.plaster, capMat: H.slateD, trimMat: H.beam, rows: 11 }));
  // front: door, windows, rack, shields
  K.at({ z: 1.1 }, () => {
    D.archDoor(K, DM, { w: 0.86, h: 1.3, f: 0.1 });
    for (const x of [-1.15, 1.15]) K.at({ x, y: 1.55 }, () => D.rectWindow(K, { frame: H.beam, glow: H.glow, wood: H.slate }, { w: 0.42, h: 0.4, shutters: true }));
    K.add(rbox(1.1, 0.12, 0.3, { r: 0.03, uvs: 1 }), H.beam, { y: 1.55, z: 0.12 });
  });
  for (const x of [-1.15, 1.15]) K.at({ x, y: 0.5, z: 1.1 }, () => D.rectWindow(K, { frame: H.stoneL, glow: H.glow, wood: H.slate }, { w: 0.3, h: 0.32 }));
  // weapon rack
  K.at({ x: 0, z: 1.75 }, () => {
    for (const s of [-1, 1]) D.post(K, H.woodD, s * 0.7, 0, 0, 1.15, 0.045, { seg: 8, wobble: 0.01 });
    beam(K, H.woodD, [-0.72, 1.12, 0], [0.72, 1.12, 0], 0.07, 0.07); beam(K, H.woodD, [-0.72, 0.5, 0], [0.72, 0.5, 0], 0.07, 0.07);
    for (let i = 0; i < 5; i++) {
      const x = -0.5 + i * 0.25;
      K.add(lathe([[0, 0], [0.014, 0], [0.014, 1.3], [0, 1.3]], 6, { uvs: 1 }), H.wood, { x, y: 0.05, z: 0.04, rx: -0.12 });
      K.add(lathe([[0, 0], [0.04, 0], [0.012, 0.18], [0, 0.22]], 6, { uvs: 1 }), H.steel, { x, y: 1.28, z: -0.12, rx: -0.12 });
    }
    for (const x of [-0.3, 0.3]) { K.add(rbox(0.05, 0.5, 0.012, { lvl: 0, uvs: 1 }), H.steel, { x, y: 0.55, z: 0.1, rz: 0.05 }); K.add(rbox(0.2, 0.03, 0.03, { lvl: 0, uvs: 1 }), H.gold, { x, y: 0.7, z: 0.1 }); }
  });
  // team shields and wall banner
  K.at({ x: -1.77, z: 0.4, ry: -Math.PI / 2 }, () => {
    for (let i = 0; i < 3; i++) {
      K.at({ x: -0.55 + i * 0.55, y: 1.85 }, () => {
        K.add(lathe([[0.24, 0], [0.22, 0.03], [0.1, 0.055], [0, 0.06]], 20).rotateX(Math.PI / 2), TEAM_M, { z: 0.02, wear: 0.4 });
        K.add(lathe([[0.08, 0.0], [0.06, 0.03], [0, 0.04]], 12).rotateX(Math.PI / 2), H.gold, { z: 0.08 });
        K.add(new THREE.TorusGeometry(0.235, 0.014, 6, 24), H.gold, { z: 0.03 });
      });
    }
  });
  K.at({ x: 1.3, y: 3.3, z: 1.82 }, () => D.banner(K, BM, { w: 0.55, h: 1.1, phase: 1 }));
  // chimney
  K.add(rbox(0.5, 1.6, 0.5, { r: 0.03, sub: 0.4, bump: 0.01 }), H.stoneD, { x: 1.2, y: 2.8, z: -1.1 });
  K.add(rbox(0.62, 0.1, 0.62, { r: 0.03 }), H.stoneL, { x: 1.2, y: 4.35, z: -1.1 });
  K.add(rbox(0.38, 0.03, 0.38, { lvl: 0 }), H.dark, { x: 1.2, y: 4.44, z: -1.1 });
  return { height: 4.6 };
}

function farm(K) {
  // field
  K.add(rbox(2.7, 0.1, 1.25, { r: 0.04, sub: 0.5, bump: 0.01 }), H.soil, { z: 0.9 });
  for (let i = 0; i < 5; i++) {
    const z = 0.45 + i * 0.22;
    K.add(rbox(2.4, 0.12, 0.13, { r: 0.05, lvl: 1, sub: 0.6, bump: 0.01 }), H.soil, { y: 0.07, z });
    for (let j = 0; j < 7; j++) {
      const x = -1.05 + j * 0.35 + (i % 2) * 0.05, hh = 0.2 + ((i * 7 + j * 3) % 5) * 0.02;
      K.add(lathe([[0, 0], [0.05, 0], [0.05, hh * 0.5], [0, hh + 0.05]], 5, { uvs: 1.4 }), i % 2 ? H.wheat : H.crop, { x, y: 0.12, z, ry: j });
    }
  }
  // fence
  for (let i = 0; i < 8; i++) D.post(K, H.woodD, -1.4 + i * 0.4, 0, 1.55, 0.52, 0.04, { tip: 0.07, seg: 7, wobble: 0.01 });
  beam(K, H.wood, [-1.42, 0.4, 1.56], [1.42, 0.4, 1.56], 0.05, 0.04); beam(K, H.wood, [-1.42, 0.22, 1.56], [1.42, 0.22, 1.56], 0.05, 0.04);
  for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) D.post(K, H.woodD, s * 1.4, 0, 0.45 + i * 0.55, 0.52, 0.04, { tip: 0.07, seg: 7 }); beam(K, H.wood, [s * 1.4, 0.4, 0.4], [s * 1.4, 0.4, 1.5], 0.04, 0.05); }
  // cottage
  K.add(rbox(2.0, 0.4, 1.6, { r: 0.04, sub: 0.5, bump: 0.012 }), H.stoneD, { z: -0.75 });
  K.add(rbox(1.84, 1.1, 1.44, { r: 0.04, sub: 0.6, bump: 0.01, uvs: 0.6 }), H.plaster, { y: 0.38, z: -0.75 });
  for (const x of [-0.9, 0.9]) for (const z of [-1.47, -0.03]) D.post(K, H.beam, x, 0.36, z, 1.14, 0.06, { seg: 8, wobble: 0.01 });
  beam(K, H.beam, [-0.93, 1.45, -0.02], [0.93, 1.45, -0.02], 0.1, 0.1); beam(K, H.beam, [-0.93, 0.9, -0.02], [0.93, 0.9, -0.02], 0.08, 0.08);
  K.at({ y: 1.48, z: -0.75 }, () => D.gableRoof(K, { L: 2.1, W: 1.7, H: 1.05, over: 0.3, mat: H.thatch, rowMats: [H.thatchA, H.thatchB], wallMat: H.plaster, capMat: H.thatchD, ridgeT: 0.1, rows: 9, lip: 0.08, tileW: 0.18, wave: 0.03, rough: 0.02, fascia: false, endOver: 0.2 }));
  K.at({ z: -0.03 }, () => {
    D.archDoor(K, DM, { w: 0.54, h: 0.95, f: 0.07 });
    K.at({ x: 0.62, y: 0.55 }, () => D.rectWindow(K, { frame: H.beam, glow: H.glow, wood: TEAM_M }, { w: 0.3, h: 0.28, shutters: true }));
    K.at({ x: -0.62, y: 0.55 }, () => D.rectWindow(K, { frame: H.beam, glow: H.glow, wood: TEAM_M }, { w: 0.3, h: 0.28, shutters: true }));
  });
  K.add(rbox(0.36, 0.9, 0.36, { r: 0.03, sub: 0.4 }), H.stoneD, { x: 0.55, y: 2.0, z: -1.1 });
  K.add(rbox(0.46, 0.08, 0.46, { r: 0.02 }), H.stoneL, { x: 0.55, y: 2.9, z: -1.1 });
  // team awning + flag + hay
  K.add(D.clothGrid(8, 6, (u, v) => [(u - 0.5) * 1.1, 1.18 - v * 0.2, 0.02 + v * 0.42 + 0.02 * Math.sin(u * 20)]), TEAM, { x: -0.3, z: -0.02, uvj: false });
  K.add(rbox(1.2, 0.05, 0.05, { lvl: 0 }), H.beam, { x: -0.3, y: 1.2, z: 0.0 });
  K.at({ x: -0.95, y: 2.9, z: -1.25 }, () => { D.post(K, H.woodD, 0, -0.9, 0, 1.1, 0.025, { seg: 6 }); D.banner(K, BM, { w: 0.5, h: 0.8, notch: 0.25 }); });
  for (const [x, z, r] of [[1.0, 0.1, 0.0], [1.15, 0.45, 0.7]]) K.add(lathe([[0, -0.2], [0.24, -0.2], [0.27, -0.1], [0.27, 0.1], [0.24, 0.2], [0, 0.2]], 14, { uvs: 1.4 }).rotateZ(Math.PI / 2), H.thatch, { x, y: 0.27, z, ry: r });
  return { height: 3.0 };
}

function sanctum(K) {
  K.add(lathe([[0, 0], [1.98, 0], [2.0, 0.1], [1.9, 0.3], [1.8, 0.36], [0, 0.36]], 32, { uvs: 0.4, bump: 0.01 }), H.stoneD);
  D.towerBody(K, H.white, 1.62, 3.3, { rTop: 1.5, seg: 32, bands: 4, bump: 0.01, y: 0.3 });
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; K.add(rbox(0.2, 3.1, 0.2, { r: 0.05, lvl: 2, uvs: 0.9 }), H.stoneL, { x: Math.sin(a) * 1.62, y: 0.4, z: Math.cos(a) * 1.62, ry: a }); K.add(rbox(0.3, 0.14, 0.3, { r: 0.04, uvs: 0.9 }), H.gold, { x: Math.sin(a) * 1.62, y: 3.4, z: Math.cos(a) * 1.62, ry: a }); }
  K.add(lathe([[1.5, 3.55], [1.72, 3.6], [1.74, 3.72], [1.55, 3.8], [1.2, 3.8]], 32, { uvs: 0.9 }), H.gold, { wear: 0.2 });
  D.towerBody(K, H.white, 1.12, 2.3, { rTop: 1.0, seg: 28, bands: 3, bump: 0.01, y: 3.75 });
  K.add(lathe([[1.0, 6.0], [1.28, 6.05], [1.3, 6.18], [1.05, 6.25], [0, 6.25]], 28, { uvs: 0.9 }), H.gold, { wear: 0.2 });
  K.at({ y: 6.2 }, () => {
    K.add(D.coneRoof(1.42, 2.4, 28, { rows: 11, lip: 0.05, curve: 0.35 }), H.slate);
    K.add(lathe([[0, 2.3], [0.07, 2.3], [0.1, 2.5], [0.05, 2.7], [0, 2.8]], 10, { uvs: 1 }), H.gold);
    for (let i = 0; i < 3; i++) K.add(new THREE.TorusGeometry(1.0 - i * 0.28 - 0.0, 0.025, 6, 28).rotateX(Math.PI / 2), H.gold, { y: 0.7 + i * 0.6 + 0.12 * i });
  });
  K.add(D.crystal(0.16, 0.5, 6), H.crystal, { y: 9.05, wear: 0 });
  // door, windows with glow
  face(K, 1.62 - 0.02, 0, () => { D.archDoor(K, { ...DM, glow: H.blueGlow }, { w: 0.9, h: 1.5, f: 0.12 }); D.stoneSteps(K, H.stoneD, 1.6, 3, 0.1, 0.26, 0, 0, 0.12); });
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4, -Math.PI / 4]) face(K, 1.6, a, () => K.at({ y: 1.9 }, () => D.arcWindow(K, { ...DM, glow: H.blueGlow }, { w: 0.34, h: 0.9 })));
  for (const a of [0.8, 2.4, 3.9, 5.5, 0, Math.PI]) face(K, 1.1, a, () => K.at({ y: 4.5 }, () => D.arcWindow(K, { ...DM, glow: H.blueGlow }, { w: 0.28, h: 0.7 })));
  // orbiting crystals
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.4, r = 1.78, y = 3.6 + (i % 2) * 1.0 + i * 0.28;
    K.add(D.crystal(0.14 + (i % 2) * 0.04, 0.46, 6), H.crystal, { x: Math.sin(a) * r, y, z: Math.cos(a) * r, rx: 0.3, rz: i, ry: i, wear: 0 });
  }
  // banners around the drum and gate
  for (const [a, y] of [[0.5, 3.4], [-0.5, 3.4], [Math.PI / 2, 3.2], [-Math.PI / 2, 3.2], [Math.PI, 3.2]]) face(K, 1.66, a, () => K.at({ y, z: 0.05 }, () => D.banner(K, BM, { w: 0.62, h: 1.8, phase: a * 3, amp: 0.045 })));
  return { height: 9.4 };
}

function tower(K) {
  D.towerBody(K, H.stone, 0.8, 4.0, { rTop: 0.74, seg: 24, bands: 5, bump: 0.01 });
  K.add(lathe([[0.74, 3.9], [0.98, 4.05], [1.0, 4.18], [1.0, 4.5], [0.96, 4.56], [0.8, 4.56]], 24, { uvs: 0.7 }), H.stoneL);
  K.add(lathe([[0.82, 1.7], [0.86, 1.7], [0.86, 1.82], [0.82, 1.82]], 24, { uvs: 1 }), H.gold, { wear: 0.3 });
  D.merlonRing(K, H.stoneL, 0.88, 4.5, 8, 0.36, 0.38, 0.22);
  K.add(lathe([[0, 4.5], [0.92, 4.5], [0.92, 4.56], [0, 4.56]], 24), H.stoneD);
  face(K, 0.78, 0, () => D.archDoor(K, DM, { w: 0.5, h: 0.95, f: 0.07 }));
  for (const a of [1.57, 3.14, 4.7, 0.8, 5.5]) face(K, 0.76, a, () => K.at({ y: 2.7 }, () => D.slit(K, H.dark, 0.55, 0.08)));
  face(K, 0.76, 1.57, () => K.at({ y: 3.5 }, () => D.arcWindow(K, DM, { w: 0.2, h: 0.35 })));
  K.at({ x: 0, y: 4.2, z: 1.0 }, () => D.banner(K, BM, { w: 0.78, h: 1.7, amp: 0.045 }));
  K.at({ x: 0.0, y: 4.55, z: 0 }, () => { D.post(K, H.woodD, 0, 0, 0, 1.5, 0.03, { seg: 8 }); K.at({ x: 0.0, y: 1.45, z: 0, ry: 0.4 }, () => D.banner(K, BM, { w: 0.9, h: 0.55, notch: 0.3, amp: 0.05 })); K.add(lathe([[0, 0], [0.05, 0], [0.04, 0.1], [0, 0.14]], 8), H.gold, { y: 1.5 }); });
  K.add(lathe([[0.0, 0], [0.5, 0], [0.5, 0.4], [0, 0.4]], 8), H.stoneD, { y: 0.0, wear: 0 });
  return { height: 6.4 };
}

export function buildHuman(id, K) {
  switch (id) {
    case 'human_hall': return hall(K);
    case 'human_barracks': return barracks(K);
    case 'human_farm': return farm(K);
    case 'human_sanctum': return sanctum(K);
    case 'human_tower': return tower(K);
  }
  throw new Error(`unknown building ${id}`);
}
