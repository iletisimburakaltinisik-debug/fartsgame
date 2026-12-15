// Mount bodies (horse / wolf / skeletal horse), Phase 6 (modeler B): smooth furred bodies skinned to the quadruped bones.
// Same API as before: buildHorse(rig, opts) / buildWolf(rig, opts) add SkinnedMeshes under rig.root.
import * as THREE from 'three';
import { PALETTES, vcMaterial, makeMaterial } from '../materials.js';
import { Kit, restPos, V, lerp, curve, rng, ellipsoid, grid, bbox, lathe, mergeGeos, prepare, sculpt, lumpy, smoothNormals, subsetTris } from './body.js';
import { tube, spline, longBone, finishKit, glowBucket } from './undead_parts.js';

const zTube = (pts, prof, o = {}) => tube(pts, prof, { ref: [1, 0, 0], fwd: [0, 1, 0], ...o });
const shadeHex = (hex, f) => { const c = new THREE.Color(hex); c.multiplyScalar(f); return c.getHex(); };

function newKit(rig, teamColor, name) { const k = new Kit(rig, { teamColor, name }); k.group = 'mount'; return k; }

/** Legs for both mounts. spec: { up (upper radius), mid (knee-ish), can (cannon), hoof, hind (hock offset), color, skeletal, paw } */
function legs(kit, spec) {
  const { color, hoofColor = 0x2a2420 } = spec;
  for (const f of ['front', 'back']) for (const S of ['L', 'R']) {
    const U = kit.pos(`${f}LegUpper_${S}`), K = kit.pos(`${f}LegLower_${S}`), A = kit.pos(`${f}Foot_${S}`);
    const hind = f === 'back', x = U.x;
    const top = V(x, U.y + spec.lift, U.z + (hind ? 0.02 : 0));
    const hockZ = hind ? -spec.hind : 0;
    if (spec.skeletal) {
      kit.add('bone', longBone([x, top.y - 0.1, top.z], [x, K.y, K.z + hockZ * 0.5], spec.can * 1.2, 1.3, 1.5, { radial: 6, step: 0.14 }), { color });
      kit.add('bone', ellipsoid([x, K.y, K.z + hockZ * 0.5], [spec.can * 1.8, spec.can * 1.6, spec.can * 1.8], { w: 7, h: 5 }), { color });
      kit.add('bone', longBone([x, K.y - 0.02, K.z + hockZ * 0.5], [x, A.y + 0.03, A.z], spec.can, 1.3, 1.6, { radial: 6, step: 0.14 }), { color });
      kit.add('bone', ellipsoid([x, A.y + 0.03, A.z], [spec.can * 1.7, spec.can * 1.4, spec.can * 1.7], { w: 7, h: 5 }), { color });
    } else {
      const pts = spline([[x, top.y, top.z], [x, lerp(top.y, K.y, 0.5), lerp(top.z, K.z, 0.5) + hockZ * 0.3], [x, K.y + 0.02, K.z + hockZ]], 8);
      kit.add('fur', tube(pts, (t) => lerp(spec.up, spec.mid, Math.pow(t, 0.8)), { radial: 10, step: 0.06, capRings: 2 }), { color });
      kit.add('fur', ellipsoid([x, K.y, K.z + hockZ], [spec.mid * 1.05, spec.mid * 1.2, spec.mid * 1.1], { w: 10, h: 7 }), { color });
      kit.add('fur', tube([[x, K.y - 0.02, K.z + hockZ * 0.9], [x, A.y + 0.05, A.z]], (t) => lerp(spec.mid * 0.85, spec.can, t), { radial: 8, step: 0.08, capRings: 2 }), { color });
      kit.add('fur', ellipsoid([x, A.y + 0.04, A.z], [spec.can * 1.35, spec.can * 1.2, spec.can * 1.45], { w: 7, h: 5 }), { color });
    }
    if (spec.paw) { // paw: toes + claws
      kit.add('fur', ellipsoid([x, 0.05, A.z + 0.04], [spec.can * 1.9, 0.06, 0.1], { w: 12, h: 8 }), { color: spec.pawColor ?? color, bones: [`${f}Foot_${S}`, `${f}LegLower_${S}`] });
      for (const cx of [-1, 0, 1]) kit.add('bone', tube([[x + cx * 0.028, 0.03, A.z + 0.12], [x + cx * 0.032, 0.005, A.z + 0.17]], (t) => 0.012 * (1 - 0.8 * t), { radial: 5, step: 0.05, capRings: 1 }), { color: 0x2a2420, bones: [`${f}Foot_${S}`] });
    } else {
      kit.add('bone', lathe([[0, -0.0], [0.07, 0.0], [0.082, 0.015], [0.066, 0.1], [0.045, 0.115], [0, 0.115]], 14).translate(x, A.y - 0.1, A.z + 0.02), { color: hoofColor, bones: [`${f}Foot_${S}`] });
    }
  }
}

function tail(kit, color, { n = 7, len = 0.7, root, spread = 0.05, glow = false, bucket = 'fur', thick = 0.03 } = {}) {
  const r = rng(21);
  for (let i = 0; i < n; i++) {
    const sx = (i / (n - 1) - 0.5) * 2 * spread, j = r();
    const pts = [[sx * 0.3, root.y, root.z], [sx, root.y - 0.18, root.z - 0.14 - j * 0.04], [sx * 1.6, root.y - len * 0.6, root.z - 0.2 - j * 0.1], [sx * 1.9 + (j - 0.5) * 0.05, root.y - len, root.z - 0.2 - j * 0.14]];
    kit.add(bucket, tube(spline(pts, 8), (t) => thick * (1 - 0.8 * t * t) + 0.004, { radial: 6, step: 0.07, capRings: 2 }), { color, bones: ['tail', 'body'] });
  }
}


/** Stirrups tied to the rider's seated feet: leather from the saddle bar to an iron ring around where the foot sits. */
function stirrups(kit, { barY, barZ, barX, iron = 0xd8b050, leather = 0x4a2e1c, out = 0.05 } = {}) {
  const rig = kit.rig, rd = rig.dims.rider;
  if (!rig.bones.rider_upperLeg_L || !rd) return;
  for (const sx of [1, -1]) {
    const S = sx > 0 ? 'L' : 'R';
    const H = restPos(rig, 'rider_upperLeg_' + S), K = restPos(rig, 'rider_lowerLeg_' + S), A = restPos(rig, 'rider_foot_' + S);
    const U = H.distanceTo(K), L = K.distanceTo(A);
    // seated pose (animator SEAT): thigh 80 deg forward, shin 70 deg back => ankle position relative to the saddle
    const fx = H.x + sx * 0.145 + sx * out, fy = H.y - 0.174 * U - 0.985 * L, fz = H.z + 0.985 * U + 0.174 * L;
    const ah = rd.ankleHeight ?? 0.12, fl = rd.footLength ?? 0.25;
    const cy = fy - ah * 0.8, cz = fz + fl * 0.3, ry = 0.075, rz = 0.065;
    const pts = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 2; pts.push([fx, cy + Math.sin(a) * ry, cz + Math.cos(a) * rz]); }
    kit.add('metal', tube(pts, 0.011, { radial: 8, step: 0.05, capRings: 1 }), { color: iron, bones: ['saddle', 'body', 'torso'] });
    kit.add('metal', bbox([fx, cy - ry, cz], [0.1, 0.014, 0.12], 0.006, 1), { color: iron, bones: ['saddle', 'body', 'torso'] });
    kit.add('leather', tube(spline([[sx * barX, barY, barZ], [fx - sx * 0.02, lerp(barY, cy + ry, 0.5), lerp(barZ, cz, 0.5)], [fx, cy + ry, cz]], 8), 0.014, { radial: 6, step: 0.06, capRings: 1 }), { color: leather, bones: ['saddle', 'body', 'torso'] });
  }
}

/** finishKit, then calmer surface detail for the big mount surfaces (no pebble fur, no weave moire). */
function mountFinish(kit, teamColor) {
  const meshes = finishKit(kit, teamColor, makeMaterial, vcMaterial, THREE.DoubleSide);
  for (const m of meshes) {
    const b = m.userData.bucket;
    if (b === 'fur') m.material = vcMaterial('fur', { roughness: 0.9 });   // textured strands (normalScale capped at 0.25 by the art module)
    else if (b === 'skin') m.material = vcMaterial('fur', { textured: false, roughness: 0.9 });
    else if (b === 'team') m.material = makeMaterial(teamColor ?? 0xd9822b, 'cloth', { side: THREE.DoubleSide, repeat: 0.6, normalScale: 0.06 });
  }
  return meshes;
}

// ---- horse helpers ------------------------------------------------------------------------------------------------
const H_RX = curve([[0, 0.2], [0.15, 0.29], [0.5, 0.29], [0.8, 0.28], [1, 0.17]]);
const H_RY = curve([[0, 0.3], [0.15, 0.36], [0.5, 0.36], [0.8, 0.39], [1, 0.3]]);
const H_CY = curve([[0, 0.1], [0.15, 0.02], [0.5, 0.0], [0.8, -0.02], [1, -0.04]]);
const H_BY = 1.22, H_Z0 = -0.92, H_Z1 = 1.0;
const barrel = (z) => { const t = Math.min(1, Math.max(0, (z - H_Z0) / (H_Z1 - H_Z0))); return { rx: H_RX(t), ry: H_RY(t), cy: H_BY + H_CY(t) }; };

/** Ring around an axis point: centre c, tangent T, half-sizes (rx along X, rz in the YZ plane). */
function ring(c, T, rx, rz, n = 14) {
  const t = V(...T).normalize(), e2 = V(0, 1, 0).addScaledVector(t, -t.y).normalize();
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pts.push([c[0] + Math.cos(a) * rx, c[1] + e2.y * Math.sin(a) * rz, c[2] + e2.z * Math.sin(a) * rz]); }
  return pts;
}

/** Draped caparison / saddle cloth wrapped on the barrel: both sides in one grid, scalloped hem, folds. */
function drape(kit, { drop = 0.34, scallops = 7, z0 = -0.6, z1 = 0.9, off = 0.04, tatter = 0, gold = true, bucket = 'team' } = {}) {
  for (const sx of [1, -1]) {
    const g = grid(18, 9, (u, v) => {
      const z = lerp(z0, z1, u), b = barrel(z), edge = Math.min(u, 1 - u);
      const sc = Math.sin(u * Math.PI * scallops);
      const hem = drop * (1 + 0.0) + 0.05 * Math.abs(sc) * (1 + tatter * 3) - 0.1 * Math.pow(Math.max(0, 0.12 - edge) / 0.12, 2) * 0.0;
      const vb = 0.55;
      let x, y;
      const fold = Math.sin(u * Math.PI * 9 + v * 2) * 0.012 * v;
      if (v <= vb) { const th = (v / vb) * 1.55; x = sx * ((b.rx + off) * Math.sin(th) + fold); y = b.cy + (b.ry + off) * Math.cos(th); }
      else { const w = (v - vb) / (1 - vb); x = sx * (b.rx + off + w * 0.12 + fold * 1.5); y = b.cy - hem * w + (1 - w) * 0.0; }
      // ends curve in at front and back
      const z2 = z + (u < 0.5 ? -1 : 1) * Math.pow(Math.abs(u - 0.5) * 2, 6) * 0.0;
      return [x, y, z2];
    }, { uvRep: [2, 1] });
    kit.add(bucket, g, { bones: ['body', 'torso', 'saddle'], lateral: 1.5, topology: 0 });
    if (gold) { // trim along the hem
      const tr = grid(18, 1, (u, v) => {
        const z = lerp(z0, z1, u), b = barrel(z), sc = Math.sin(u * Math.PI * scallops), hem = drop + 0.05 * Math.abs(sc) * (1 + tatter * 3);
        return [sx * (b.rx + off + 0.12 + 0.012 + v * 0.002), b.cy - hem + v * 0.028 - 0.0, z];
      });
      kit.add('metal', tr, { color: 0xffc83a, bones: ['body', 'torso', 'saddle'], lateral: 1.5, topology: 0 });
    }
  }
}

export function buildHorse(rig, { teamColor, coat = 0xe2d2b6, mane = 0x5a4030, caparison = false, skeletal = false, glow = 0x5fd3a0 } = {}) {
  const kit = newKit(rig, teamColor, skeletal ? 'skhorse' : 'horse');
  const bw = rig.dims.mount.bodyWidth / 2, by = H_BY;
  const sk = skeletal;
  const col = sk ? 0xeee6c6 : coat;
  const bk = (g, o) => kit.add(sk ? 'bone' : 'fur', g, { color: col, ...o });
  const nk = spline([[0, 1.42, 0.8], [0, 1.78, 1.04], [0, 2.17, 1.36]], 10);
  const hd = spline([[0, 2.28, 1.35], [0, 2.1, 1.58], [0, 1.9, 1.85]], 12);   // head axis
  const hT = [0, -0.58, 0.81];
  const hAt = (t) => hd[Math.min(hd.length - 1, Math.round(t * (hd.length - 1)))];
  if (!sk) {
    const body = zTube([[0, by, H_Z0], [0, by, H_Z1]], (t) => [H_RX(t) * bw / 0.31, H_RY(t), 0, H_CY(t)], { radial: 26, step: 0.06, capRings: 6 });
    sculpt(body, [
      { c: [0.25, 1.22, -0.7], r: [0.2, 0.32, 0.3], k: 0.06, mirror: true }, { c: [0.26, 1.28, 0.68], r: [0.16, 0.3, 0.26], k: 0.04, mirror: true },
      { c: [0, 1.6, 0.62], r: [0.1, 0.08, 0.2], k: 0.04 }, { c: [0, 1.6, -0.85], r: [0.18, 0.1, 0.2], k: 0.03 }, { c: [0, 0.95, 0.1], r: [0.2, 0.08, 0.4], k: -0.03 },
    ]);
    lumpy(body, { amp: 0.005, freq: 16, seed: 2 });
    bk(body);
    const dr = rng(31);   // grey dapples on the flanks (vertex colour patches, slightly proud of the skin)
    for (let i = 0; i < 26; i++) {
      const z = lerp(-0.7, 0.85, dr()), a = (dr() - 0.5) * 2.4, b = barrel(z), sx = dr() < 0.5 ? 1 : -1, r = 0.03 + dr() * 0.035;
      const px = sx * b.rx * Math.cos(a) * 0.99, py = b.cy + b.ry * Math.sin(a) * 0.99 + 0.04;
      kit.add('fur', ellipsoid([px, py, z], [0.014, r, r * 1.2], { w: 8, h: 6 }), { color: 0xa8a49c, bones: ['body', 'torso'] });
    }
    bk(zTube(nk, (t) => [lerp(0.2, 0.1, Math.pow(t, 0.8)), lerp(0.3, 0.15, t), 0, 0], { radial: 20, step: 0.06, capRings: 4, fwd: [0, 0, 1] }), { bones: ['torso', 'neck', 'head'] });
    // head: skull taper, brow, cheeks, muzzle, nostrils
    const prW = curve([[0, 0.108], [0.22, 0.12], [0.5, 0.082], [0.78, 0.062], [1, 0.07]]), prD = curve([[0, 0.14], [0.25, 0.13], [0.5, 0.09], [0.8, 0.07], [1, 0.078]]);
    const hg = tube(hd, (t) => [prW(t), prD(t)], { radial: 18, step: 0.04, capRings: 4, ref: [1, 0, 0], fwd: [0, 0, 1] });
    sculpt(hg, [{ c: [0.1, 2.12, 1.52], r: [0.06, 0.1, 0.12], k: 0.025, mirror: true }, { c: [0, 2.22, 1.45], r: [0.04, 0.08, 0.12], k: 0.015 }, { c: [0.0, 2.0, 1.68], r: [0.03, 0.12, 0.08], k: 0.012 }]);
    bk(hg, { bones: ['head', 'neck'] });
    bk(tube(spline([[0, 2.1, 1.5], [0, 1.94, 1.73], [0, 1.87, 1.82]], 8), (t) => [0.062 * (1 - 0.1 * t) + 0.01, 0.058 + 0.01], { radial: 12, step: 0.04, capRings: 3, ref: [1, 0, 0], fwd: [0, 0, 1] }), { bones: ['jaw'] });
    bk(ellipsoid([0, 1.88, 1.9], [0.07, 0.045, 0.055], { w: 12, h: 8 }), { bones: ['head'] });                         // muzzle / lips
    for (const sx of [1, -1]) {
      bk(ellipsoid([sx * 0.095, 2.06, 1.5], [0.05, 0.1, 0.1], { w: 10, h: 8 }), { bones: ['head', 'jaw'] });          // cheek / jowl
      bk(ellipsoid([sx * 0.05, 1.93, 1.86], [0.034, 0.03, 0.034], { w: 8, h: 6 }), { bones: ['head'] });             // nostril flare
      kit.add('eyes', ellipsoid([sx * 0.056, 1.935, 1.895], [0.016, 0.018, 0.012], { w: 8, h: 5 }), { color: 0x2a1614, bones: ['head'] });   // nostril
      bk(ellipsoid([sx * 0.104, 2.19, 1.49], [0.042, 0.05, 0.05], { w: 10, h: 8 }), { bones: ['head'] });              // eye socket bulge
      kit.add('eyes', ellipsoid([sx * 0.118, 2.185, 1.505], [0.025, 0.03, 0.03], { w: 10, h: 8 }), { color: 0x1a0e08, bones: ['head'] });
      kit.add('eyes', ellipsoid([sx * 0.126, 2.19, 1.52], [0.007, 0.008, 0.007], { w: 6, h: 4 }), { color: 0xffffff, bones: ['head'] });
      bk(tube([[sx * 0.075, 2.3, 1.31], [sx * 0.095, 2.46, 1.26], [sx * 0.07, 2.58, 1.25]], (t) => [0.04 * Math.sin(Math.PI * (0.2 + t * 0.7)) + 0.004, 0.017], { radial: 8, step: 0.05, capRings: 2, capA: 'flat', ref: [1, 0, 0], fwd: [0, 0, 1] }), { bones: ['head'] });
      kit.add('leather', ellipsoid([sx * 0.082, 2.43, 1.275], [0.015, 0.06, 0.012], { w: 6, h: 5 }), { color: 0x6a4a40, bones: ['head'] });
    }
    // mane tufts and forelock
    const rr = rng(8);
    for (let i = 0; i < 12; i++) {
      const t = i / 11, c = nk[Math.min(nk.length - 1, Math.round(t * (nk.length - 1)))];
      const base = [0, c[1] + 0.17 * (1 - 0.4 * t), c[2] - 0.1 * (1 - 0.4 * t)], sd = 0.09 + rr() * 0.04;
      kit.add('fur', tube([base, [sd * 0.5, base[1] + 0.02, base[2] - 0.05], [sd, base[1] - 0.15, base[2] - 0.08], [sd * 1.1, base[1] - 0.28 - rr() * 0.05, base[2] - 0.07]], (u) => 0.04 * (1 - 0.7 * u) + 0.006, { radial: 6, step: 0.06, capRings: 2 }), { color: mane, bones: ['neck', 'head', 'torso'] });
    }
    kit.add('fur', tube([[0, 2.32, 1.4], [0, 2.3, 1.5], [0, 2.18, 1.56]], (t) => 0.03 * (1 - 0.7 * t) + 0.005, { radial: 6, step: 0.05, capRings: 2 }), { color: mane, bones: ['head'] });
    legs(kit, { up: 0.14, mid: 0.07, can: 0.043, hind: 0.09, lift: 0.2, color: coat });
    tail(kit, mane, { root: V(0, 1.6, -0.82), len: 0.85, spread: 0.06, thick: 0.036 });
    // bridle + reins (leather), brass bit rings
    const BL = 0x3a2414;
    const ra = (t, rx, rz, th = 0.014) => kit.add('leather', tube(ring(hAt(t), hT, rx, rz, 14), th, { radial: 6, step: 0.05, capRings: 1 }), { color: BL, bones: ['head'] });
    ra(0.78, 0.082, 0.088); ra(0.12, 0.125, 0.15); ra(0.26, 0.122, 0.14, 0.01);
    for (const sx of [1, -1]) {
      kit.add('leather', tube([[sx * 0.12, 2.26, 1.38], [sx * 0.114, 2.12, 1.55], [sx * 0.078, 1.95, 1.8]], 0.009, { radial: 5, step: 0.06, capRings: 1 }), { color: BL, bones: ['head'] });
      kit.add('metal', ellipsoid([sx * 0.075, 1.9, 1.83], [0.012, 0.022, 0.022], { w: 8, h: 6 }), { color: 0xd8b050, bones: ['head'] });
      const x0 = sx * 0.078;
      kit.add('leather', tube(spline([[x0, 1.9, 1.83], [sx * 0.15, 1.92, 1.52], [sx * 0.2, 1.84, 1.1], [sx * 0.2, 1.8, 0.7], [sx * 0.08, 1.74, 0.5]], 14), 0.008, { radial: 5, step: 0.07, capRings: 1 }), { color: 0x5a3a24, bones: ['head', 'neck', 'torso', 'saddle'] });
    }
  } else {
    // ---- skeletal horse: bold ribs, spine, pelvis, skull, leg bones, ghost mane/tail
    const sp = []; for (let i = 0; i < 9; i++) { const z = -0.8 + i * 0.21; sp.push([0, 1.58 + 0.02 * Math.sin(i * 0.5), z]); bk(ellipsoid(sp[i], [0.04, 0.036, 0.06], { w: 8, h: 5 }), { bones: ['body', 'torso'] }); }
    bk(tube(sp, 0.022, { radial: 6, step: 0.08, capRings: 2 }), { bones: ['body', 'torso'] });
    for (let i = 0; i < 7; i++) {
      const z = -0.25 + i * 0.18, rxm = 0.31 * (0.82 + 0.2 * Math.sin(i / 8 * 3.0)), ry = 0.4;
      for (const sx of [1, -1]) {
        const pts = []; for (let j = 0; j <= 8; j++) { const ph = j / 8 * 2.85; pts.push([sx * (0.03 + (rxm - 0.03) * Math.sin(ph)), 1.2 + ry * Math.cos(ph), z + 0.04 * (j / 8)]); }
        bk(tube(pts, (t) => 0.024 * (1 - 0.3 * t), { radial: 5, step: 0.09, capRings: 1 }), { bones: ['torso', 'body'] });
      }
    }
    bk(tube([[0, 0.84, 0.7], [0, 0.82, -0.3]], 0.026, { radial: 6, step: 0.1, capRings: 1 }), { bones: ['torso', 'body'] });   // sternum bar
    for (const sx of [1, -1]) { bk(ellipsoid([sx * 0.2, 1.46, -0.78], [0.1, 0.17, 0.07], { w: 8, h: 6 }), { bones: ['body'] }); bk(ellipsoid([sx * 0.22, 1.44, 0.7], [0.06, 0.22, 0.12], { w: 8, h: 6 }), { bones: ['torso'] }); }
    bk(ellipsoid([0, 1.48, -0.86], [0.14, 0.1, 0.12], { w: 8, h: 6 }), { bones: ['body'] });
    for (let i = 0; i < nk.length; i += 2) bk(ellipsoid(nk[i], [0.045, 0.045, 0.045], { w: 8, h: 5 }), { bones: ['neck', 'torso', 'head'] });
    bk(tube(nk, 0.026, { radial: 6, step: 0.07, capRings: 2 }), { bones: ['neck', 'torso', 'head'] });
    const prW = curve([[0, 0.1], [0.25, 0.11], [0.55, 0.07], [1, 0.07]]), prD = curve([[0, 0.14], [0.25, 0.125], [0.55, 0.075], [1, 0.075]]);
    bk(tube(hd, (t) => [prW(t), prD(t)], { radial: 12, step: 0.05, capRings: 3, ref: [1, 0, 0], fwd: [0, 0, 1] }), { bones: ['head', 'neck'] });
    bk(tube(spline([[0, 2.08, 1.5], [0, 1.93, 1.72], [0, 1.87, 1.8]], 8), 0.036, { radial: 8, step: 0.05, capRings: 2 }), { bones: ['jaw'] });
    for (const sx of [1, -1]) {
      kit.add('bone', ellipsoid([sx * 0.09, 2.17, 1.48], [0.05, 0.055, 0.055], { w: 10, h: 8 }), { color: 0x1a1224, bones: ['head'] });
      kit.add(glowBucket(glow), ellipsoid([sx * 0.095, 2.17, 1.51], [0.024, 0.024, 0.022], { w: 8, h: 6 }), { color: glow, bones: ['head'] });
      kit.add('bone', ellipsoid([sx * 0.035, 1.93, 1.87], [0.02, 0.03, 0.02], { w: 6, h: 5 }), { color: 0x1a1224, bones: ['head'] });
      bk(tube([[sx * 0.065, 2.28, 1.32], [sx * 0.085, 2.45, 1.27]], (t) => [0.034 * (1 - 0.7 * t) + 0.004, 0.012], { radial: 6, step: 0.06, capRings: 2, ref: [1, 0, 0], fwd: [0, 0, 1] }), { bones: ['head'] });
    }
    for (let i = 0; i < 6; i++) { const u = (i / 5 - 0.5) * 0.09; kit.add('bone', ellipsoid([u, 1.88, 1.9], [0.011, 0.02, 0.01], { w: 5, h: 4 }), { color: 0xf6f1de, bones: ['head'] }); }
    legs(kit, { can: 0.032, hind: 0.08, lift: 0.1, color: 0xeee6c6, skeletal: true, hoofColor: 0x3a3048 });
    const gb = glowBucket(glow), rr = rng(5);
    for (let i = 0; i < 4; i++) { const c = nk[Math.round(i / 3 * (nk.length - 1))]; const sd = 0.07 + rr() * 0.04;
      kit.add(gb, tube([[0, c[1] + 0.08, c[2] - 0.05], [sd, c[1] - 0.05, c[2] - 0.1], [sd * 1.2, c[1] - 0.24 - rr() * 0.1, c[2] - 0.1]], (u) => 0.026 * (1 - 0.8 * u) + 0.004, { radial: 5, step: 0.07, capRings: 1 }), { color: glow, bones: ['neck', 'torso', 'head'] }); }
    tail(kit, glow, { root: V(0, 1.58, -0.84), len: 0.9, spread: 0.07, bucket: gb, thick: 0.03, n: 3 });
  }
  // saddle
  const saddleY = 1.64;
  kit.add('leather', mergeGeos([bbox([0, saddleY, 0.05], [0.4, 0.06, 0.5], 0.025, 1), bbox([0, saddleY + 0.06, -0.24], [0.36, 0.12, 0.08], 0.03, 1), bbox([0, saddleY + 0.07, 0.3], [0.1, 0.1, 0.06], 0.025, 1)].map((g) => prepare(g))), { color: 0x4a2e1c, bones: ['saddle', 'body', 'torso'] });
  stirrups(kit, { barX: 0.3, barY: saddleY - 0.02, barZ: 0.1, out: caparison ? 0.12 : 0.04 });
  if (caparison) {
    drape(kit, { drop: 0.36, scallops: 7, z0: -0.62, z1: 0.9 });
    // chest cloth with a scalloped hem + peytral plate + chamfron shell
    kit.add('team', grid(10, 6, (u, v) => { const a = (u - 0.5) * 2.2; return [Math.sin(a) * (0.26 + v * 0.04), 1.5 - v * 0.55 - Math.abs(Math.sin(u * Math.PI * 5)) * 0.04 * v, 0.96 + Math.cos(a) * 0.12 + v * 0.06 - 0.12]; }, { uvRep: [1, 1] }), { bones: ['torso', 'neck'], lateral: 1.5, topology: 0 });
    kit.add('metal', ellipsoid([0, 1.43, 0.93], [0.25, 0.26, 0.12], { w: 14, h: 8 }), { color: 0xd0d8ea, bones: ['torso'] });
    const ch = tube(hd, (t) => { const pw = [0.108, 0.12, 0.082, 0.062, 0.07]; return [(0.108 + (0.07 - 0.108) * t) * 1.18 + 0.012, (0.14 + (0.078 - 0.14) * t) * 1.15 + 0.012]; }, { radial: 16, step: 0.05, capRings: 2, ref: [1, 0, 0], fwd: [0, 0, 1] });
    const shell = subsetTris(prepare(ch), (x, y, z) => ((y - 2.28) * 0.81 + (z - 1.35) * 0.58) > 0.03 && z > 1.42 && z < 1.88);
    kit.add('metal', shell, { color: 0xd0d8ea, bones: ['head'] });
    kit.add('metal', ellipsoid([0, 2.1, 1.66], [0.03, 0.08, 0.04], { w: 8, h: 6 }), { color: 0xffc83a, bones: ['head'] });
  } else if (sk) drape(kit, { drop: 0.3, scallops: 6, z0: -0.5, z1: 0.75, tatter: 0.4, gold: true });
  mountFinish(kit, teamColor);
  return {};
}

export function buildWolf(rig, { teamColor, coat = 0x9c9a94, belly = 0xe0dccf } = {}) {
  const kit = newKit(rig, teamColor, 'wolf');
  const P = (n) => kit.pos(n);
  const by = 0.98, bw = rig.dims.mount.bodyWidth / 2;
  const rxC = curve([[0, 0.19], [0.2, 0.25], [0.5, 0.24], [0.78, 0.28], [1, 0.18]]), ryC = curve([[0, 0.24], [0.2, 0.29], [0.5, 0.27], [0.78, 0.34], [1, 0.27]]), cyC = curve([[0, 0.08], [0.2, 0.04], [0.5, 0.02], [0.8, -0.0], [1, -0.03]]);
  const body = zTube([[0, by, -0.78], [0, by, 0.9]], (t) => [rxC(t), ryC(t), 0, cyC(t)], { radial: 24, step: 0.06, capRings: 6 });
  sculpt(body, [{ c: [0.2, 1.0, 0.65], r: [0.15, 0.25, 0.25], k: 0.04, mirror: true }, { c: [0.19, 0.95, -0.55], r: [0.15, 0.22, 0.25], k: 0.04, mirror: true }, { c: [0, 1.2, 0.55], r: [0.14, 0.1, 0.2], k: 0.05 }]);
  lumpy(body, { amp: 0.004, freq: 9, seed: 4 });
  const fur = (g, o = {}) => kit.add('fur', g, { color: coat, ...o });
  fur(body);
  // pale belly + chest patch
  kit.add('fur', ellipsoid([0, 0.78, 0.25], [0.15, 0.1, 0.6], { w: 14, h: 8 }), { color: belly });
  // neck + ruff
  const nk = spline([[0, 1.08, 0.7], [0, 1.2, 0.98], [0, 1.28, 1.14]], 8);
  fur(zTube(nk, (t) => [lerp(0.23, 0.15, t), lerp(0.26, 0.17, t), 0, 0], { radial: 18, step: 0.06, capRings: 4, fwd: [0, 0, 1] }), { bones: ['torso', 'neck', 'head'] });
  const rr = rng(3);
  for (let i = 0; i < 26; i++) { // ruff + hackles
    const a = rr() * Math.PI * 2, t = rr(), c = nk[Math.round(t * (nk.length - 1))];
    const o = [Math.cos(a) * 0.15, Math.sin(a) * 0.17, 0];
    fur(tube([[c[0] + o[0] * 0.7, c[1] + o[1] * 0.7, c[2]], [c[0] + o[0] * 1.1, c[1] + o[1] * 1.15 - 0.02, c[2] + 0.05]], (u) => 0.035 * (1 - 0.9 * u) + 0.004, { radial: 5, step: 0.05, capRings: 2 }), { color: i % 3 ? coat : belly, bones: ['neck', 'torso', 'head'] });
  }
  for (let i = 0; i < 9; i++) { const z = 0.75 - i * 0.2; fur(tube([[0, by + 0.22 + (z > 0.3 ? 0.03 : 0), z], [0, by + 0.32, z - 0.1]], (u) => 0.03 * (1 - 0.9 * u) + 0.004, { radial: 5, step: 0.05, capRings: 2 }), { color: shadeHex(coat, 0.7), bones: ['body', 'torso'] }); }
  // head: skull, long snout, ears
  const hp = P('head');
  const hg = tube(spline([[0, 1.3, 1.12], [0, 1.26, 1.3], [0, 1.2, 1.5]], 8), (t) => [curve([[0, 0.15], [0.35, 0.155], [0.65, 0.09], [1, 0.065]])(t), curve([[0, 0.16], [0.35, 0.15], [0.65, 0.09], [1, 0.07]])(t)], { radial: 16, step: 0.04, capRings: 4, ref: [1, 0, 0], fwd: [0, 1, 0] });
  sculpt(hg, [{ c: [0.1, 1.27, 1.25], r: [0.06, 0.07, 0.1], k: 0.02, mirror: true }]);
  fur(hg, { bones: ['head', 'neck'] });
  kit.add('fur', tube(spline([[0, 1.18, 1.24], [0, 1.12, 1.4], [0, 1.1, 1.5]], 6), (t) => [0.062 - 0.015 * t, 0.034], { radial: 12, step: 0.05, capRings: 3, ref: [1, 0, 0], fwd: [0, 0, 1] }), { color: belly, bones: ['jaw'] });
  kit.add('eyes', ellipsoid([0, 1.17, 1.55], [0.028, 0.02, 0.03], { w: 8, h: 6 }), { color: 0x0e0a0a, bones: ['head'] });
  const tk = [];
  for (const sx of [1, -1]) {
    fur(tube([[sx * 0.075, 1.4, 1.1], [sx * 0.09, 1.52, 1.08], [sx * 0.075, 1.62, 1.06]], (t) => [0.045 * (1 - 0.85 * t) + 0.004, 0.018], { radial: 8, step: 0.05, capRings: 3, ref: [1, 0, 0], fwd: [0, 0, 1] }), { bones: ['head'] });
    kit.add('eyes', ellipsoid([sx * 0.085, 1.34, 1.34], [0.018, 0.012, 0.025], { w: 8, h: 5 }), { color: 0xffb020, bones: ['head'] });
    kit.add(glowBucket(0xffa020), ellipsoid([sx * 0.088, 1.34, 1.355], [0.011, 0.008, 0.014], { w: 6, h: 4 }), { color: 0xffa020, bones: ['head'] });
    kit.add('bone', tube([[sx * 0.03, 1.115, 1.37], [sx * 0.03, 1.08, 1.4]], (t) => 0.009 * (1 - 0.8 * t) + 0.001, { radial: 5, step: 0.05, capRings: 1 }), { color: 0xf0ead8, bones: ['head'] });
    kit.add('bone', tube([[sx * 0.028, 1.1, 1.36], [sx * 0.028, 1.135, 1.39]], (t) => 0.008 * (1 - 0.8 * t) + 0.001, { radial: 5, step: 0.05, capRings: 1 }), { color: 0xf0ead8, bones: ['jaw'] });
  }
  kit.add('eyes', ellipsoid([0, 1.215, 1.52], [0.028, 0.02, 0.022], { w: 8, h: 6 }), { color: 0x1a1010, bones: ['head'] });
  legs(kit, { up: 0.125, mid: 0.075, can: 0.05, hind: 0.1, lift: 0.14, color: coat, paw: true, pawColor: shadeHex(coat, 0.85) });
  // bushy tail
  const tl = tube(spline([[0, 1.0, -0.76], [0, 0.96, -0.98], [0, 0.78, -1.14], [0, 0.6, -1.2]], 8), (t) => [0.05 + 0.04 * Math.sin(t * 3) , 0.05 + 0.04 * Math.sin(t * 3)], { radial: 12, step: 0.06, capRings: 4 });
  lumpy(tl, { amp: 0.008, freq: 9, seed: 6 });
  fur(tl, { bones: ['tail', 'body'] });
  kit.add('fur', ellipsoid([0, 0.6, -1.2], [0.04, 0.06, 0.05], { w: 8, h: 6 }), { color: 0x3a3030, bones: ['tail'] });
  // saddle blanket in team colour + harness
  const tmat = 'team';
  for (const sx of [1, -1]) kit.add(tmat, grid(10, 5, (u, v) => [sx * (0.25 + v * 0.04 + 0.02 * Math.sin(u * 3)), 1.2 - v * 0.2, -0.3 + u * 0.7], { uvRep: [1.5, 1] }), { bones: ['body', 'torso', 'saddle'], lateral: 1.5, topology: 0 });
  kit.add(tmat, grid(8, 3, (u, v) => [(u - 0.5) * 0.46, 1.215 + 0.0 + Math.sin(u * 3.14) * 0.05, -0.4 + v * 0.8], { uvRep: [1, 1] }), { bones: ['body', 'torso', 'saddle'], lateral: 1.5, topology: 0 });
  kit.add('leather', bbox([0, 1.25, 0.05], [0.3, 0.05, 0.4], 0.02), { color: 0x3a2414, bones: ['saddle', 'body', 'torso'] });
  stirrups(kit, { barX: 0.26, barY: 1.22, barZ: 0.1, out: 0.03, iron: 0xb8b0a0, leather: 0x3a2414 });
  kit.add('leather', tube([[-0.22, 1.05, 0.62], [0, 1.0, 0.7], [0.22, 1.05, 0.62]], 0.022, { radial: 6, step: 0.06, capRings: 1 }), { color: 0x3a2414, bones: ['torso'] });
  for (const sx of [1, -1]) kit.add('bone', tube([[sx * 0.24, 1.1, 0.7], [sx * 0.3, 1.2, 0.74]], (t) => 0.03 * (1 - 0.9 * t) + 0.003, { radial: 6, step: 0.05, capRings: 2 }), { color: 0xf0ead8, bones: ['torso'] });
  mountFinish(kit, teamColor);
  return {};
}
