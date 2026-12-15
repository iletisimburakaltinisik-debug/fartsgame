// Skeletal anatomy + undead props for the Phase 6 units (modeler B). Node-safe.
// Everything is authored in REST pose in rig-root space and added to a Kit (body.js) bucket.
import * as THREE from 'three';
import {
  V, lerp, clamp, rng, sm01, ellipsoid, tube as tube0, grid, bbox, lathe, mergeGeos, prepare, sculpt, lumpy, xf, rotAbout, subsetTris, smoothNormals, paint,
} from './body.js';

export const IVORY = [0xf0e9cc, 0xe9e0bb, 0xf4efd8, 0xe0d5ae];
export const DARK = 0x1a1224;
/** tube() that also accepts a constant radius. */
export const tube = (pts, prof, o) => tube0(pts, typeof prof === 'number' ? () => prof : prof, o);

/** Smooth polyline through control points (Catmull-Rom). */
export function spline(pts, n = 24) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))), false, 'catmullrom', 0.5);
  return c.getPoints(n).map((v) => [v.x, v.y, v.z]);
}

/** A long bone: shaft with bulbous ends. */
export function longBone(a, b, r, ea = 1.6, eb = 1.8, o = {}) {
  const prof = (t) => r * (1 + (ea - 1) * Math.exp(-Math.pow(t / 0.13, 2)) + (eb - 1) * Math.exp(-Math.pow((1 - t) / 0.13, 2)));
  return tube([a, b], prof, { radial: o.radial ?? 7, step: o.step ?? 0.04, capRings: 2, ref: o.ref ?? [1, 0, 0], fwd: o.fwd ?? [0, 0, 1] });
}

/**
 * Full skeleton body (no skull): spine, ribcage, pelvis, clavicles, arms with fist hands, legs, feet.
 * o: { thick (bone radius x), seed, arms (true), legs (true), quality (0.6..1) }
 */
export function skeleton(kit, o = {}) {
  const d = kit.prefix ? kit.rig.dims.rider : kit.rig.dims;
  const P = (n) => kit.pos(n);
  const s = d.height / 1.75, k = o.thick ?? 1, q = o.quality ?? 1;
  const rnd = rng(o.seed ?? 3);
  const add = (g, hex) => kit.add('bone', g, { color: hex ?? IVORY[(rnd() * 4) | 0] });
  const hips = P('hips'), neck = P('neck'), head = P('head'), chest = P('chest');
  const rad = o.rad ?? Math.round(8 * q);
  const armoured = o.armoured === true;
  // --- spine --------------------------------------------------------------------------------------------------
  const N = 10, y0 = hips.y + 0.03 * s, y1 = head.y - 0.012 * s;
  const zc = (t) => -(0.012 + 0.034 * Math.sin(Math.PI * clamp(t * 1.12, 0, 1))) * s;
  const cord = [];
  for (let i = 0; i < (armoured ? 3 : N); i++) {
    const t = armoured ? 0.8 + i * 0.1 : i / (N - 1), y = lerp(y0, y1, t), r = lerp(0.025, 0.014, t) * s * k;
    add(ellipsoid([0, y, zc(t)], [r, (y1 - y0) / N * 0.46, r * 0.9], { w: 8, h: 5 }));
    cord.push([0, y, zc(t) - 0.013 * s]);
  }
  add(tube(cord, 0.0075 * s * k, { radial: 6, step: 0.03, capRings: 2 }));
  // --- ribcage ----------------------------------------------------------------------------------------------------
  const yT = neck.y - 0.045 * s, dy = 0.028 * s;
  const WF = [0.55, 0.72, 0.86, 0.95, 1, 1, 0.97, 0.9, 0.82, 0.7];
  const nRib = armoured ? 0 : q < 0.75 ? 5 : 6;
  const zFront = 0.004 * s + 0.058 * s;
  for (let i = 0; i < nRib; i++) {
    const wf = WF[Math.round(i * 9 / (nRib - 1))], y = yT - i * dy * (10 / nRib), rx = 0.118 * s * wf * (0.85 + 0.15 * k), rz = 0.058 * s * (0.75 + 0.25 * wf);
    for (const sg of [1, -1]) {
      const pts = [];
      for (let j = 0; j <= 9; j++) {
        const ph = (j / 9) * 2.95;
        pts.push([sg * (0.014 * s + (rx - 0.014 * s) * Math.sin(ph)), y - 0.036 * s * Math.pow(ph / 2.95, 1.6), 0.004 * s - rz * Math.cos(ph)]);
      }
      add(tube(pts, (t) => 0.0078 * s * k * (1 - 0.25 * t), { radial: 4, step: 0.04 * s, capRings: 1 }));
    }
  }
  if (nRib) add(tube([[0, neck.y - 0.035 * s, zFront + 0.004 * s], [0, neck.y - 0.045 * s - (nRib - 0.6) * dy * (10 / nRib), zFront + 0.01 * s]], (t) => [0.021 * s * k * (1 - 0.35 * t), 0.0085 * s * k], { radial: 10, step: 0.02, capRings: 3, ref: [1, 0, 0], fwd: [0, 0, 1] }), 0xe6dcb8);
  // --- pelvis --------------------------------------------------------------------------------------------------------
  for (const sg of [1, -1]) {
    const il = ellipsoid([sg * 0.088 * s, hips.y + 0.035 * s, -0.012 * s], [0.05 * s * k, 0.066 * s, 0.024 * s * k], { w: 9, h: 6 });
    rotAbout(il, [sg * 0.088 * s, hips.y, 0], [0.12, sg * 0.45, sg * 0.25]);
    smoothNormals(il); add(il);
    add(ellipsoid([sg * 0.06 * s, hips.y - 0.045 * s, -0.018 * s], [0.026 * s * k, 0.03 * s, 0.026 * s * k], { w: 8, h: 5 }));
  }
  add(ellipsoid([0, hips.y + 0.012 * s, -0.048 * s], [0.04 * s * k, 0.062 * s, 0.02 * s], { w: 8, h: 6 }));
  add(tube(spline([[-0.058 * s, hips.y - 0.05 * s, 0.002], [-0.03 * s, hips.y - 0.066 * s, 0.038 * s], [0.03 * s, hips.y - 0.066 * s, 0.038 * s], [0.058 * s, hips.y - 0.05 * s, 0.002]], 10), 0.0085 * s * k, { radial: 4, step: 0.03, capRings: 1 }));
  // --- shoulders, arms, hands --------------------------------------------------------------------------------
  for (const S of ['L', 'R']) {
    const sx = S === 'L' ? 1 : -1;
    const J = P('upperArm_' + S), E = P('lowerArm_' + S), W = P('hand_' + S);
    if (o.arms !== false) {
      add(tube([[sx * 0.014 * s, neck.y - 0.03 * s, 0.05 * s], [sx * 0.07 * s, neck.y - 0.02 * s, 0.034 * s], [J.x - sx * 0.026 * s, J.y + 0.014 * s, -0.004 * s]], (t) => 0.0088 * s * k * (1 + 0.5 * t * t), { radial: 8, step: 0.02, capRings: 3 }));
      const sc = ellipsoid([sx * 0.088 * s, chest.y + 0.1 * s, -0.066 * s], [0.056 * s, 0.064 * s, 0.011 * s], { w: 9, h: 6 });
      rotAbout(sc, [sx * 0.088 * s, chest.y + 0.1 * s, -0.066 * s], [0.1, -sx * 0.4, 0]); smoothNormals(sc); add(sc);
      add(ellipsoid([J.x, J.y, J.z], [0.03 * s * k, 0.028 * s * k, 0.028 * s * k], { w: 9, h: 6 }));
      add(longBone(J, E, 0.0145 * s * k, 1.3, 1.5, { radial: 7 }));
      add(ellipsoid([E.x, E.y, E.z], [0.022 * s * k, 0.022 * s * k, 0.022 * s * k], { w: 8, h: 6 }));
      add(ellipsoid([E.x, E.y - 0.012 * s, E.z - 0.02 * s], [0.012 * s, 0.018 * s, 0.014 * s], { w: 8, h: 6 }));
      for (const [zz, r0, r1] of [[-0.011, 1.15, 0.8], [0.011, 0.8, 1.15]]) {
        const a = [E.x, E.y - 0.02 * s, E.z + zz * s], b = [W.x, W.y + 0.01 * s, W.z + zz * 0.6 * s];
        add(tube([a, b], (t) => 0.0105 * s * k * lerp(r0, r1, t) * (1 + 0.5 * Math.exp(-Math.pow((1 - t) / 0.12, 2))), { radial: 7, step: 0.04, capRings: 2 }));
      }
      // fist hand: back-of-hand block, metacarpals, curled fingers, thumb
      const hy = W.y;
      add(ellipsoid([W.x, hy - 0.04 * s, W.z], [0.014 * s * k, 0.024 * s, 0.03 * s], { w: 8, h: 5 }));
      const nF = q < 0.6 ? 0 : q < 0.7 ? 2 : 3;
      if (nF === 0) add(ellipsoid([W.x, hy - 0.1 * s, W.z], [0.02 * s * k, 0.03 * s, 0.032 * s], { w: 8, h: 5 }));
      for (let i = 0; i < nF; i++) {
        const z = (nF === 2 ? (0.5 - i) * 2.4 : (1 - i) * 1.5) * 0.0105 * s * k * 1.15;
        add(tube([[W.x, hy - 0.035 * s, W.z + z], [W.x + sx * 0.003 * s, hy - 0.072 * s, W.z + z]], 0.0052 * s * k, { radial: 6, step: 0.02, capRings: 2 }));
        const fp = spline([[W.x + sx * 0.003 * s, hy - 0.072 * s, W.z + z], [W.x + sx * 0.011 * s, hy - 0.1 * s, W.z + z], [W.x - sx * 0.0 * s, hy - 0.124 * s, W.z + z], [W.x - sx * 0.016 * s, hy - 0.116 * s, W.z + z], [W.x - sx * 0.024 * s, hy - 0.094 * s, W.z + z]], 8);
        add(tube(fp, (t) => 0.0058 * s * k * (1 - 0.22 * t), { radial: 4, step: 0.03, capRings: 1 }));
      }
      if (nF) add(tube(spline([[W.x - sx * 0.008 * s, hy - 0.038 * s, W.z + 0.022 * s], [W.x - sx * 0.02 * s, hy - 0.07 * s, W.z + 0.04 * s], [W.x - sx * 0.026 * s, hy - 0.102 * s, W.z + 0.032 * s]], 6), 0.0066 * s * k, { radial: 4, step: 0.03, capRings: 1 }));
    }
    // --- legs ---------------------------------------------------------------------------------------------------
    if (o.legs !== false) {
      const H = P('upperLeg_' + S), Kn = P('lowerLeg_' + S), A = P('foot_' + S);
      add(ellipsoid([H.x - sx * 0.018 * s, H.y - 0.004 * s, H.z], [0.027 * s * k, 0.027 * s * k, 0.027 * s * k], { w: 8, h: 6 }));
      const fem = [[H.x - sx * 0.016 * s, H.y - 0.006 * s, 0], [H.x + sx * 0.01 * s, H.y - 0.05 * s, 0], [Kn.x, lerp(H.y, Kn.y, 0.5), 0.014 * s], [Kn.x, Kn.y + 0.026 * s, 0.004 * s]];
      add(tube(spline(fem, 14), (t) => 0.0185 * s * k * (1 + 0.45 * Math.exp(-Math.pow(t / 0.14, 2)) + 0.5 * Math.exp(-Math.pow((1 - t) / 0.13, 2))), { radial: 7, step: 0.04, capRings: 2 }));
      add(ellipsoid([Kn.x, Kn.y, Kn.z], [0.031 * s * k, 0.025 * s * k, 0.029 * s * k], { w: 8, h: 6 }));
      if (q >= 0.6) add(ellipsoid([Kn.x, Kn.y + 0.004 * s, Kn.z + 0.03 * s], [0.017 * s, 0.02 * s, 0.011 * s], { w: 8, h: 5 }));
      add(longBone([Kn.x, Kn.y - 0.018 * s, Kn.z + 0.004 * s], [A.x, A.y + 0.022 * s, A.z], 0.0145 * s * k, 1.5, 1.4, { radial: 7 }));
      if (q >= 0.6) add(longBone([Kn.x + sx * 0.024 * s, Kn.y - 0.03 * s, Kn.z - 0.008 * s], [A.x + sx * 0.022 * s, A.y + 0.02 * s, A.z - 0.006 * s], 0.0078 * s * k, 1.4, 1.5, { radial: 6 }));
      // foot: talus, heel, midfoot, five metatarsal + toe rays
      if (q >= 0.6) add(ellipsoid([A.x, A.y - 0.025 * s, A.z + 0.005 * s], [0.026 * s * k, 0.024 * s, 0.032 * s], { w: 8, h: 5 }));
      if (q >= 0.6) add(ellipsoid([A.x, A.y - 0.085 * s, A.z - 0.035 * s], [0.02 * s * k, 0.03 * s, 0.042 * s], { w: 8, h: 5 }));
      if (q >= 0.6) add(ellipsoid([A.x, A.y - 0.09 * s, A.z + 0.045 * s], [0.026 * s * k, 0.018 * s, 0.03 * s], { w: 8, h: 5 }));
      if (q < 0.6) add(ellipsoid([A.x, A.y - 0.1 * s, A.z + 0.07 * s], [0.026 * s * k, 0.02 * s, 0.09 * s], { w: 8, h: 5 }));
      else for (let jj = 0; jj < 3; jj++) {
        const j = jj * 2;
        const x = A.x - sx * 0.022 * s + sx * j * 0.011 * s, y = A.y - 0.119 * s;
        add(tube([[lerp(A.x, x, 0.6), A.y - 0.1 * s, A.z + 0.06 * s], [x, y, A.z + 0.15 * s], [x + sx * 0.002 * s, y - 0.003 * s, A.z + (0.205 - j * 0.006) * s]],
          (t) => (0.009 - 0.003 * t) * s * k, { radial: 5, step: 0.045, capRings: 1 }));
      }
    }
  }
}

/**
 * Skull (head bone) + mandible and lower teeth (jaw bone) + glowing eyes.
 * o: { size (1.1), glow (hex), tint (hex), cracked, crack }
 * Returns { hs, C, Q, surf } so helmets/crowns can sit on it.
 */
export function skull(kit, o = {}) {
  const d = kit.prefix ? kit.rig.dims.rider : kit.rig.dims;
  const hs = d.headSize * (o.size ?? 1.12);
  const hp = kit.pos('head');
  const Q = (x, y, z) => [hp.x + x * hs, hp.y + y * hs, hp.z + z * hs];
  const R = [0.45 * hs, 0.5 * hs, 0.5 * hs], C = Q(0, 0.5, -0.02);
  const surf = (x, y) => { const xn = (x * hs) / R[0], yn = (hp.y + y * hs - C[1]) / R[1]; return -0.02 + (R[2] / hs) * Math.sqrt(Math.max(0.02, 1 - xn * xn - yn * yn)); };
  const g = ellipsoid(C, R, o.lite ? { w: 24, h: 16 } : { w: 30, h: 20 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {   // narrow the lower face, pull the maxilla forward
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const yn = (y - C[1]) / R[1];
    if (yn < 0.05) { const t = sm01((0.05 - yn) * 1.1); x = C[0] + (x - C[0]) * (1 - 0.3 * t); if (z > C[2]) z += 0.05 * hs * t * sm01((z - C[2]) / R[2]); }
    p.setXYZ(i, x, y, z);
  }
  smoothNormals(g);
  const tint = o.tint ?? 0xeee6c6;
  paint(g, tint);
  const E = 0.185, yE = 0.57;
  sculpt(g, [
    { c: Q(E, yE + 0.1, surf(E, yE + 0.1) - 0.03), r: [0.22 * hs, 0.06 * hs, 0.13 * hs], k: 0.06 * hs, mirror: true },
    { c: Q(0, yE + 0.09, surf(0, yE + 0.09) - 0.02), r: [0.1 * hs, 0.05 * hs, 0.1 * hs], k: 0.03 * hs },
    { c: Q(E, yE, surf(E, yE) - 0.025), r: [0.15 * hs, 0.12 * hs, 0.13 * hs], k: -0.05 * hs, mirror: true },
    { c: Q(0.29, 0.4, surf(0.29, 0.4) - 0.04), r: [0.15 * hs, 0.1 * hs, 0.15 * hs], k: 0.05 * hs, mirror: true },
        { c: Q(0, 0.5, surf(0, 0.5) - 0.0), r: [0.03 * hs, 0.08 * hs, 0.06 * hs], k: 0.03 * hs },
    { c: Q(0.43, 0.55, 0.0), r: [0.1 * hs, 0.17 * hs, 0.22 * hs], k: -0.025 * hs, mirror: true },
    { c: Q(0, 0.2, surf(0, 0.2) - 0.02), r: [0.2 * hs, 0.07 * hs, 0.12 * hs], k: 0.02 * hs },
  ]);
  if (o.crack !== false) {  // a suture and a crack
    sculpt(g, [{ c: Q(0.1, 0.95, 0.12), r: [0.012 * hs, 0.2 * hs, 0.2 * hs], k: -0.02 * hs, col: 0xb8aa80, colAmt: 0.8 },
      { c: Q(-0.2, 0.86, 0.3), r: [0.012 * hs, 0.14 * hs, 0.12 * hs], k: -0.012 * hs, col: 0xa89870, colAmt: 0.8 }]);
  }
  kit.add('bone', g, { bones: ['head'] });
  // dark socket patches, bone rims and a nasal cavity (geometry, the base mesh is too coarse to carve them)
  const dark = [], rims = [];
  for (const sx of [1, -1]) {
    const ex = sx * E;
    dark.push(ellipsoid(Q(ex, yE, surf(ex, yE) - 0.02), [0.135 * hs, 0.108 * hs, 0.05 * hs], { w: 20, h: 12 }));
    const ring = [];
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, x = ex + Math.cos(a) * 0.15, y = yE + Math.sin(a) * 0.12 + (Math.sin(a) > 0 ? 0.01 : 0); ring.push(Q(x, y, surf(Math.abs(x), y) + 0.012)); }
    rims.push(tube(ring, 0.026 * hs, { radial: 6, step: 0.02, capRings: 1 }));
  }
  dark.push(ellipsoid(Q(0, 0.39, surf(0, 0.39) - 0.0), [0.055 * hs, 0.09 * hs, 0.05 * hs], { w: 14, h: 10 }));
  kit.add('bone', mergeGeos(dark.map((x) => prepare(x, DARK))), { bones: ['head'] });
  kit.add('bone', mergeGeos(rims.map((x) => prepare(x, 0xd8cca4))), { bones: ['head'] });
  // upper teeth
  const teeth = [], lower = [];
  const nT = o.lite ? 5 : 7;
  for (let i = 0; i < nT; i++) {
    const u = (i / (nT - 1) - 0.5) * 2, x = u * 0.17, z = 0.285 - u * u * 0.11;
    teeth.push(ellipsoid(Q(x, 0.075, z), [0.027 * hs, 0.05 * hs, 0.022 * hs], { w: 6, h: 4 }));
    lower.push(ellipsoid(Q(x, -0.015, z + 0.01), [0.025 * hs, 0.044 * hs, 0.021 * hs], { w: 6, h: 4 }));
  }
  kit.add('bone', mergeGeos(teeth.map((x) => prepare(x, 0xf6f1de))), { bones: ['head'] });
  // mandible
  const jaw = [];
  const U = spline([Q(-0.34, 0.3, -0.04), Q(-0.33, 0.04, -0.02), Q(-0.26, -0.08, 0.12), Q(-0.14, -0.1, 0.29), Q(0, -0.1, 0.36), Q(0.14, -0.1, 0.29), Q(0.26, -0.08, 0.12), Q(0.33, 0.04, -0.02), Q(0.34, 0.3, -0.04)], 28);
  jaw.push(tube(U, (t) => 0.044 * hs * (1 - 0.3 * Math.abs(t - 0.5) * 2) + 0.01 * hs, { radial: 7, step: 0.03, capRings: 2, ref: [0, 1, 0], fwd: [0, 0, 1] }));
  jaw.push(ellipsoid(Q(0, -0.05, 0.36), [0.09 * hs, 0.06 * hs, 0.05 * hs], { w: 10, h: 8 }));
  kit.add('bone', mergeGeos(jaw.map((x) => prepare(x, 0xe6dcb8))), { bones: ['jaw'] });
  kit.add('bone', mergeGeos(lower.map((x) => prepare(x, 0xf6f1de))), { bones: ['jaw'] });
  // glowing eyes in the sockets
  const gl = o.glow ?? 0x5dffa8;
  const eyes = [];
  for (const sx of [1, -1]) eyes.push(ellipsoid(Q(sx * E, yE, surf(E, yE) + 0.025), [0.05 * hs, 0.05 * hs, 0.04 * hs], { w: 12, h: 8 }));
  kit.add('glow:' + gl.toString(16).padStart(6, '0'), mergeGeos(eyes.map((x) => prepare(x, gl))), { bones: ['head'] });
  return { hs, C, R, Q, surf, hp };
}

// ----------------------------------------------------------------------------------------------------------------
// Rigid-ish props on a bone (grip at origin, long axis +Y, like hold())
// ----------------------------------------------------------------------------------------------------------------
const hexKey = (c) => 'glow:' + c.toString(16).padStart(6, '0');
export const glowBucket = hexKey;

/** Straight/curved blade: elliptical cross-section tapering to a point. */
export function blade(len, w, th, { curve = 0, y0 = 0, tip = 0.22, seed = 1 } = {}) {
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([0, y0 + t * len, curve * t * t * len]); }
  const g = tube(pts, (t) => [w * (t < 1 - tip ? 1 - 0.1 * t : (1 - t) / tip * 0.9 + 0.02), th * (t < 1 - tip ? 1 : 0.45 + 0.55 * (1 - t) / tip), 0, 0],
    { radial: 8, step: 0.12, capA: 'flat', capB: 'flat', ref: [1, 0, 0], fwd: [0, 0, 1] });
  return g;
}

/** Rusty arming sword / greatsword. Returns { metal: geo[], wood: geo[], glow?: geo[] } in grip frame. */
export function swordParts(len = 0.8, { w = 0.04, rune = null, curve = 0 } = {}) {
  const metal = [], wood = [], glow = [];
  const b = blade(len, w, 0.009, { y0: 0.1, curve });
  metal.push(prepare(b));
  metal.push(prepare(bbox([0, 0.108, 0], [w * 5.2, 0.03, 0.036], 0.012, 1)));
  metal.push(prepare(ellipsoid([w * 2.6, 0.108, 0], [0.018, 0.022, 0.02], { w: 10, h: 8 })));
  metal.push(prepare(ellipsoid([-w * 2.6, 0.108, 0], [0.018, 0.022, 0.02], { w: 10, h: 8 })));
  wood.push(prepare(tube([[0, -0.16, 0], [0, 0.1, 0]], (t) => 0.017 - 0.002 * Math.sin(t * 18), { radial: 8, step: 0.08, capRings: 2 })));
  metal.push(prepare(ellipsoid([0, -0.17, 0], [0.026, 0.024, 0.026], { w: 8, h: 6 })));
  if (rune) {
    for (let i = 0; i < 5; i++) glow.push(prepare(bbox([0, 0.2 + i * (len * 0.16), 0.0095], [w * 0.5, len * 0.07, 0.004], 0.0015), rune));
  }
  return { metal, wood, glow };
}

/** Put a prop's parts onto a bone through the kit. */
export function holdParts(kit, bone, parts, { tilt = 1.05, scale = 1, pos = [0, 0, 0], metalColor = 0x9a8570, woodColor = 0x4a3220, glowColor = 0x5dffa8, boneColor = 0xeee6c6, leatherColor = 0x4a2e1c } = {}) {
  const put = (bucket, list, color) => { if (list && list.length) kit.hold(bucket, mergeGeos(list.map((g) => prepare(g))), bone, { tilt, scale, pos, color }); };
  const colored = (list) => list; // geometries may carry their own colours; kit.hold only paints when `color` is given
  put('metal', parts.metal, parts.metalColor ?? metalColor);
  put('wood', parts.wood, parts.woodColor ?? woodColor);
  put('bone', parts.bone, parts.boneColor ?? boneColor);
  put('leather', parts.leather, parts.leatherColor ?? leatherColor);
  if (parts.glow && parts.glow.length) kit.hold(hexKey(glowColor), mergeGeos(parts.glow.map((g) => prepare(g))), bone, { tilt, scale, pos, color: glowColor });
}

/** Scythe-staff topped with a glowing skull (necromancer). */
export function scytheStaffParts(len = 2.0, glow = 0xb060ff) {
  const wood = [], metal = [], bone = [], gl = [];
  wood.push(prepare(tube([[0, -0.5, 0], [0, len * 0.62, 0]], (t) => 0.026 + 0.004 * Math.sin(t * 40), { radial: 12, step: 0.05, capRings: 3 })));
  const top = len * 0.62;
  // skull on top
  const sk = ellipsoid([0, top + 0.13, 0], [0.085, 0.095, 0.095], { w: 20, h: 14 }); bone.push(prepare(sk, 0xeee6c6));
  bone.push(prepare(ellipsoid([0, top + 0.06, 0.05], [0.055, 0.04, 0.05], { w: 12, h: 8 }), 0xe6dcb8));
  for (const sx of [1, -1]) gl.push(prepare(ellipsoid([sx * 0.036, top + 0.14, 0.075], [0.022, 0.026, 0.02], { w: 10, h: 8 }), glow));
  gl.push(prepare(ellipsoid([0, top + 0.26, 0], [0.04, 0.05, 0.04], { w: 12, h: 8 }), glow));
  gl.push(prepare(tube([[0, top + 0.03, -0.085], [0, top + 0.12, -0.1], [0, top + 0.2, -0.08]], 0.012, { radial: 6, step: 0.03, capRings: 2 }), glow));
  // curved scythe blade sweeping forward under the skull
  const pts = spline([[0, top - 0.08, 0.03], [0, top - 0.14, 0.18], [0, top - 0.2, 0.34], [0, top - 0.3, 0.46]], 12);
  metal.push(prepare(tube(pts, (t) => [0.006 + 0.026 * (1 - t) * (1 - t * 0.2), 0.034 * (1 - t) + 0.004], { radial: 12, step: 0.03, capA: 'sphere', capB: 'flat', ref: [1, 0, 0], fwd: [0, 1, 0] }), 0x5a5470));
  // iron ring + bone claws
  metal.push(prepare(ellipsoid([0, top - 0.02, 0], [0.04, 0.025, 0.04], { w: 14, h: 8 }), 0x4a4460));
  return { wood, metal, bone, glow: gl, tipY: top + 0.13, glowColor: glow };
}

/** Shovel for the gravedigger. */
export function shovelParts() {
  const wood = [], metal = [];
  wood.push(prepare(tube([[0, -0.35, 0], [0, 0.95, 0]], (t) => 0.021, { radial: 10, step: 0.05, capRings: 3 })));
  wood.push(prepare(tube([[-0.07, -0.36, 0], [0.07, -0.36, 0]], 0.018, { radial: 10, step: 0.03, capRings: 3 })));
  const blade = ellipsoid([0, 1.07, 0], [0.11, 0.17, 0.012], { w: 20, h: 12 });
  const p = blade.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) + x * x * 1.6); if (p.getY(i) > 1.07) p.setX(i, x * (1 - (p.getY(i) - 1.07) * 0.9)); }
  smoothNormals(blade); metal.push(prepare(blade));
  metal.push(prepare(tube([[0, 0.9, 0], [0, 1.0, 0]], 0.03, { radial: 10, step: 0.03, capRings: 2 })));
  return { wood, metal, metalColor: 0x6d6a78, woodColor: 0x5a4030 };
}

/** Lance with a pennant (rider). */
export function lanceParts(len = 2.6, pennantHex = 0x7a2fd0) {
  const wood = [], metal = [], cloth = [];
  wood.push(prepare(tube([[0, -0.8, 0], [0, len - 0.8 - 0.4, 0]], (t) => 0.026 + 0.012 * (1 - t), { radial: 12, step: 0.06, capRings: 3 })));
  const t0 = len - 0.8 - 0.4;
  metal.push(prepare(tube([[0, t0, 0], [0, t0 + 0.42, 0]], (t) => 0.03 * (1 - t) + 0.003, { radial: 10, step: 0.03, capA: 'flat', capB: 'sphere' })));
  metal.push(prepare(lathe([[0, -0.7], [0.07, -0.66], [0.075, -0.4], [0.045, -0.34], [0, -0.34]], 16)));
  const cl = grid(10, 6, (u, v) => [0.002, t0 - 0.05 - v * 0.2 + (u * 0.0), -u * 0.5 + Math.sin(u * 6 + v) * 0.03 * u], { uvRep: [1, 1] });
  return { wood, metal, cloth: [cl], woodColor: 0x3a2a48, metalColor: 0x6d6a80, pennant: cl };
}

/** Round shield in the lowerArm_L bone's local frame: face normal +X. Returns { face, rim, boss } geometries. */
export function roundShieldGeo(r, pos = [0.06, 0, 0]) {
  const face = lathe([[0, 0.05], [r * 0.12, 0.048], [r * 0.3, 0.036], [r * 0.7, 0.022], [r * 0.93, 0.012], [r * 0.97, 0.0], [r * 0.85, -0.012], [0, -0.016]], 24);
  const rim = tube(Array.from({ length: 41 }, (_, i) => { const a = i / 40 * Math.PI * 2; return [0, Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97]; }), 0.017, { radial: 6, step: 0.07, capRings: 1, capA: 'sphere', capB: 'sphere' });
  const boss = ellipsoid([0, 0.05, 0], [r * 0.2, 0.05, r * 0.2], { w: 18, h: 10 });
  for (const g of [face, boss]) { g.rotateZ(-Math.PI / 2); }
  for (const g of [face, rim, boss]) g.rotateY(-0.75);
  boss.translate(0, 0, 0);
  for (const g of [face, rim, boss]) g.translate(pos[0], pos[1], pos[2]);
  return { face, rim, boss };
}

/** Finish a kit, then swap cloth/team materials for finer-weave ones (units are small, the default tile is too coarse). */
export function finishKit(kit, teamColor, makeMaterial, vcMaterial, THREE_DS) {
  const meshes = kit.finish();
  for (const m of meshes) {
    const b = m.userData.bucket;
    if (b === 'cloth') m.material = vcMaterial('cloth', { side: THREE_DS, repeat: 2, normalScale: 0.18 });
    else if (b === 'fur') m.material = vcMaterial('fur', { repeat: 4, normalScale: 0.3 });
    else if (b === 'team') m.material = makeMaterial(teamColor ?? 0xd9822b, 'cloth', { side: THREE_DS, repeat: 2, normalScale: 0.18 });
  }
  return meshes;
}
