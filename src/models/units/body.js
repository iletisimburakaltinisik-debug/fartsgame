// Shared sculpting/body module for the Phase 6 detailed characters (modeler A).
//
//   const rig = createRig(...);                       // from src/rig
//   const kit = new Kit(rig, { teamColor, prefix: '' });   // prefix 'rider_' for mounted riders
//   const B = createBody(kit, PROFILES.human, { skin: 0xf2b88a, ... });   // landmarks + layered shells
//   B.torso({...}); B.arm('L'); B.leg('L'); B.head({...}); B.hand('L'); ...
//   kit.add('metal', geometry, { color, bones: ['chest'] });           // armour plate, rigid on a bone
//   kit.finish();                                      // merges per surface bucket -> one SkinnedMesh each
//
// Buckets (= draw calls): skin, cloth, team, leather, metal, bone, fur, eyes, wood, and 'glow:<hex>'.
// Every geometry is authored in REST pose in rig-root space; Kit skins it with the rigger's skinGeometry.
import * as THREE from 'three';
import { skinGeometry } from '../../rig/index.js';
import { makeMaterial } from '../../art/index.js';
import { vcMaterial } from '../materials.js';
import {
  DET, setDetail, V, sm01, lerp, clamp, rng, curve, smoothNormals, paint, prepare, mergeGeos, subsetTris, xf, sculpt, lumpy,
  ellipsoid, bbox, lathe, tube, capsule, grid, mirrorX,
} from './sculpt.js';

export * from './sculpt.js';

export function restPos(rig, name) {
  const b = rig.bones[name];
  if (!b) throw new Error(`restPos: unknown bone ${name}`);
  let x = 0, y = 0, z = 0;
  for (let o = b; o && o.isBone; o = o.parent) { x += o.position.x; y += o.position.y; z += o.position.z; }
  return V(x, y, z);
}

// ---------------------------------------------------------------------------
// Kit: collects skinned geometry per surface bucket and builds the SkinnedMeshes
// ---------------------------------------------------------------------------
const DUMMY = new THREE.MeshBasicMaterial();
const ALIAS = { eyes: 'skin', bone: 'skin', wood: 'leather' };   // merge rare kinds into the main ones: <= 6 draw calls
const BUCKETS = {
  skin: () => vcMaterial('skin'),
  cloth: () => vcMaterial('cloth', { side: THREE.DoubleSide }),
  leather: () => vcMaterial('leather'),
  metal: () => vcMaterial('metal'),
  bone: () => vcMaterial('bone'),
  wood: () => vcMaterial('wood'),
  fur: () => vcMaterial('fur'),
  eyes: () => vcMaterial('eyes'),
};

export class Kit {
  /** opts: { teamColor, prefix: '' | 'rider_', name } */
  constructor(rig, { teamColor = null, prefix = '', name = 'unit' } = {}) {
    this.rig = rig; this.prefix = prefix; this.teamColor = teamColor; this.name = name;
    this.group = prefix ? 'rider' : null;
    this.buckets = new Map(); this.meshes = [];
  }
  pos(boneName) { return restPos(this.rig, this.prefix + boneName); }
  /**
   * add(bucket, geometry, { color, bones, cloth, falloff, lateral, localTo, influences, topology })
   * bones: unprefixed bone names the geometry may follow (default: whole body). A single bone = rigid.
   */
  add(bucket, geo, o = {}) {
    if (!geo) return null;
    bucket = ALIAS[bucket] ?? bucket;
    if (DET.far && !bucket.startsWith('glow')) { geo.computeBoundingBox(); const bb = geo.boundingBox; if (Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) < 0.16) return null; }
    prepare(geo, o.color);
    const bones = o.bones ? o.bones.map((n) => this.prefix + n) : undefined;
    const sk = skinGeometry(this.rig, geo, {
      material: DUMMY, bones, group: bones ? undefined : this.group, cloth: o.cloth,
      falloff: o.falloff, lateral: o.lateral, influences: o.influences, topology: o.topology,
      localTo: o.localTo ? this.prefix + o.localTo : undefined,
    });
    let arr = this.buckets.get(bucket); if (!arr) { arr = []; this.buckets.set(bucket, arr); }
    arr.push(sk.geometry);
    return sk.geometry;
  }
  /** Rigid prop authored in its own frame (grip at origin, long axis +Y): tilt about X, scaled, offset, on one bone. */
  hold(bucket, geo, boneName, { tilt = 1.05, scale = 1, pos = [0, 0, 0], rotY = 0, color } = {}) {
    const m = new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rotY, 0, 'YXZ')), V(scale, scale, scale));
    geo.applyMatrix4(m);
    return this.add(bucket, geo, { color, bones: [boneName], localTo: boneName });
  }
  material(bucket) {
    if (bucket === 'team') return makeMaterial(this.teamColor ?? 0xd9822b, 'cloth', { side: THREE.DoubleSide, repeat: 3.2, normalScale: 0.3 });
    if (bucket.startsWith('glow:')) return makeMaterial(parseInt(bucket.slice(5), 16), 'glow');
    const f = BUCKETS[bucket]; if (!f) throw new Error(`Kit: unknown bucket ${bucket}`);
    return f();
  }
  /** Merge per bucket -> SkinnedMesh, add under rig.root. Returns the meshes. */
  finish() {
    for (const [bucket, list] of this.buckets) {
      if (!list.length) continue;
      const geo = mergeGeos(list);
      const mesh = new THREE.SkinnedMesh(geo, this.material(bucket));
      mesh.name = `${this.name}_${bucket}`;
      mesh.bind(this.rig.skeleton, new THREE.Matrix4());
      mesh.castShadow = true; mesh.receiveShadow = bucket === 'skin' || bucket === 'cloth';
      mesh.frustumCulled = false;
      mesh.userData.bucket = bucket;
      mesh.userData.lod = DET.far ? 'far' : 'near';
      if (DET.far) mesh.visible = false;
      this.rig.root.add(mesh);
      this.meshes.push(mesh);
    }
    this.buckets.clear();
    return this.meshes;
  }
}

// ---------------------------------------------------------------------------
// Body proportions. Radii are metres at 1.8 m height (scaled by dims.height/1.8).
// ---------------------------------------------------------------------------
export const PROFILES = {
  human: {
    torsoW: [[0, 0.80], [0.14, 1.04], [0.40, 0.84], [0.68, 1.02], [0.86, 0.98], [0.95, 0.80], [1, 0.46]],
    torsoD: [[0, 0.95], [0.14, 1.08], [0.40, 0.92], [0.68, 1.02], [0.88, 0.84], [1, 0.52]],
    torsoZ: [[0, -0.03], [0.14, -0.07], [0.40, 0.0], [0.68, 0.03], [1, 0.0]],
    arm: [[0, 0.064], [0.1, 0.062], [0.28, 0.050], [0.42, 0.043], [0.53, 0.040], [0.64, 0.046], [0.82, 0.036], [1, 0.029]],
    leg: [[0, 0.088], [0.12, 0.090], [0.3, 0.076], [0.45, 0.056], [0.523, 0.051], [0.62, 0.057], [0.78, 0.046], [0.93, 0.034], [1, 0.032]],
    neck: 0.052, neckLean: 0, head: { w: 0.45, h: 0.50, d: 0.44, jawTaper: 0.30 }, hand: 0.27, foot: 0.052, muscle: 1, belly: 0,
  },
  orc: {
    torsoW: [[0, 0.82], [0.14, 1.0], [0.36, 1.04], [0.62, 1.0], [0.82, 0.98], [0.93, 0.86], [1, 0.5]],
    torsoD: [[0, 0.95], [0.14, 1.2], [0.36, 1.6], [0.62, 1.35], [0.82, 1.25], [0.93, 0.95], [1, 0.6]],
    torsoZ: [[0, -0.03], [0.14, -0.08], [0.36, 0.20], [0.62, 0.10], [0.82, 0.12], [1, 0.12]],
    arm: [[0, 0.105], [0.1, 0.105], [0.28, 0.082], [0.45, 0.072], [0.53, 0.076], [0.66, 0.132], [0.84, 0.128], [1, 0.102]],
    leg: [[0, 0.125], [0.12, 0.128], [0.3, 0.112], [0.45, 0.090], [0.55, 0.080], [0.66, 0.094], [0.82, 0.076], [0.95, 0.062], [1, 0.060]],
    neck: 0.095, neckLean: 0.045, head: { w: 0.50, h: 0.46, d: 0.50, jawTaper: 0.08 }, hand: 0.34, foot: 0.075, muscle: 1.5, belly: 1,
  },
};

const SKIN_DARK = 0.78;
const shadeHex = (hex, f) => { const c = new THREE.Color(hex); c.multiplyScalar(f); return c.getHex(); };

/**
 * createBody(kit, profile, cfg) -> body object with landmarks and shell builders.
 * cfg: { skin (hex), height scale override, muscle (x), hip... }
 */
export function createBody(kit, prof, cfg = {}) {
  const rig = kit.rig;
  const d = kit.prefix ? rig.dims.rider : rig.dims;
  const sc = d.height / 1.8;
  const P = (n) => kit.pos(n);
  const skin = cfg.skin ?? 0xf2b88a, skinD = cfg.skinDark ?? shadeHex(skin, SKIN_DARK);
  const mus = (cfg.muscle ?? 1) * prof.muscle;
  const hipsP = P('hips'), chestP = P('chest'), neckP = P('neck'), headP = P('head'), spineP = P('spine');
  const shoulderY = P('upperArm_L').y;
  const hw = d.hipWidth, td = d.torsoDepth;
  const yBot = hipsP.y - hw * 0.5, yTop = neckP.y + 0.02 * sc;
  const armR = curve(prof.arm), legR = curve(prof.leg);
  // torso half-width scale: arms must not collide with the chest (chest hugs the arm's inner edge)
  const sw = d.shoulderWidth / 2;
  const W0 = sw - prof.arm[3][1] * sc * (cfg.armK ?? 1) - 0.014 * sc;
  const wC = curve(prof.torsoW), dC = curve(prof.torsoD), zC = curve(prof.torsoZ);
  const U = (y) => clamp((y - yBot) / (yTop - yBot), 0, 1);
  const tA = (y) => W0 * wC(U(y)), tB = (y) => td * 0.5 * dC(U(y)) * (cfg.depthK ?? 1), tZ = (y) => td * zC(U(y)) * (cfg.depthK ?? 1);
  const torsoAt = (y) => ({ a: tA(y), b: tB(y), z: tZ(y), front: tZ(y) + tB(y), back: tZ(y) - tB(y) });

  const B = {
    kit, rig, d, sc, prof, skin, skinD, mus, P, torsoAt, yBot, yTop, W0, shoulderY,
    hipsY: hipsP.y, chestY: chestP.y, neckY: neckP.y, headY: headP.y, spineY: spineP.y,
    SK: { torso: ['hips', 'spine', 'chest', 'neck'], head: ['head'], jaw: ['jaw'] },
  };
  const armBones = (s) => ['chest', 'shoulder_' + s, 'upperArm_' + s, 'lowerArm_' + s, 'hand_' + s];
  const legBones = (s) => ['hips', 'upperLeg_' + s, 'lowerLeg_' + s, 'foot_' + s];
  B.armBones = armBones; B.legBones = legBones;

  // ---- torso ---------------------------------------------------------------
  B.torsoOps = (extra = {}) => {
    const ops = [];
    const mu = mus * (extra.muscleK ?? 1);
    const yc = lerp(chestP.y, neckP.y, 0.45), yk = chestP.y + 0.02;
    const f = (y) => torsoAt(y);
    // pecs, abs, lats, glutes
    const cf = f(yc);
    ops.push({ c: [0.45 * cf.a, yc, cf.front - 0.01 * sc], r: [0.62 * cf.a, 0.075 * sc, 0.09 * sc], k: 0.016 * mu * sc, mirror: true });
    ops.push({ c: [0.0, yc + 0.01 * sc, cf.front - 0.005], r: [0.012 * sc, 0.07 * sc, 0.05 * sc], k: -0.008 * sc, dir: [0, 0, 1] });   // sternum groove
    const ck = f(yk);
    ops.push({ c: [0.62 * ck.a, yk, ck.back + 0.02 * sc], r: [0.55 * ck.a, 0.14 * sc, 0.1 * sc], k: 0.012 * mu * sc, mirror: true });  // lats
    const cb = f(chestP.y + 0.12 * sc);
    ops.push({ c: [0.0, chestP.y + 0.12 * sc, cb.back + 0.01], r: [0.01 * sc, 0.28 * sc, 0.04 * sc], k: -0.008 * sc, dir: [0, 0, -1] });   // spine groove
    ops.push({ c: [0.45 * cb.a, chestP.y + 0.14 * sc, cb.back + 0.02], r: [0.5 * cb.a, 0.08 * sc, 0.08 * sc], k: 0.014 * mu * sc, mirror: true });   // shoulder blades
    const gh = f(hipsP.y - 0.02 * sc);
    ops.push({ c: [0.4 * gh.a, hipsP.y - 0.04 * sc, gh.back + 0.015], r: [0.55 * gh.a, 0.08 * sc, 0.09 * sc], k: 0.022 * sc, mirror: true });   // glutes
    if (extra.abs !== false) for (let i = 0; i < 3; i++) {
      const y = spineP.y + (0.16 - i * 0.07) * sc, g = f(y);
      ops.push({ c: [0.18 * g.a, y, g.front - 0.005], r: [0.2 * g.a, 0.032 * sc, 0.05 * sc], k: 0.007 * mu * sc, mirror: true });
    }
    if (prof.belly) {
      const y = spineP.y + 0.08 * sc, g = f(y);
      ops.push({ c: [0, y, g.front - 0.02], r: [0.7 * g.a, 0.17 * sc, 0.12 * sc], k: 0.035 * prof.belly * (extra.bellyK ?? 1) * sc });
      ops.push({ c: [0, y - 0.03 * sc, g.front + 0.01], r: [0.025 * sc, 0.025 * sc, 0.03 * sc], k: -0.014 * sc });   // navel
    }
    if (prof.neckLean) { // trapezius hump
      const y = neckP.y - 0.06 * sc, g = f(y);
      ops.push({ c: [0, y, g.back + 0.02], r: [0.7 * g.a, 0.14 * sc, 0.12 * sc], k: 0.05 * sc });
    }
    return ops;
  };
  /**
   * torso({ off, y0, y1, bucket, color, capA, capB, bones, ops }) - one shell of the torso. off = metres outside the skin.
   * Returns the geometry (already added to the kit unless add:false).
   */
  B.torso = (o = {}) => {
    const off = o.off ?? 0, y0 = o.y0 ?? yBot, y1 = o.y1 ?? yTop;
    const g = tube([[0, y0, 0], [0, y1, 0]], (t) => { const y = lerp(y0, y1, t), k = o.rk ? o.rk(y) : 1; return [tA(y) * k + off, tB(y) * k + off, 0, tZ(y)]; },
      { radial: o.radial ?? 20, step: 0.05 * sc, capA: o.capA ?? 'sphere', capB: o.capB ?? 'sphere', capKA: 0.35, capKB: 0.35, ref: [1, 0, 0], fwd: [0, 0, 1], thick: o.thick ?? 0.012 });
    sculpt(g, o.ops ?? B.torsoOps({ abs: !o.noAbs }).map((p) => ({ ...p, k: p.k ? p.k * (o.sculptK ?? 1) : p.k })));
    if (o.add !== false) kit.add(o.bucket ?? 'skin', g, { color: o.color ?? skin, bones: o.bones ?? B.SK.torso });
    return g;
  };
  // shoulder/neck yoke: trapezius ridge from the neck to the shoulder caps
  B.yoke = (o = {}) => {
    const off = o.off ?? 0; const gs = [];
    for (const s of [1, -1]) {
      const a = [s * 0.05 * sc, neckP.y - 0.015 * sc, -0.012 * sc], b = [s * (sw - 0.02 * sc), shoulderY - 0.012 * sc, -0.004];
      gs.push(tube([a, b], (t) => [lerp(0.04, 0.048, t) * sc + off, 0.062 * sc + off], { radial: 10, step: 0.04 * sc, capRings: 4, ref: [0, 1, 0], fwd: [0, 0, 1] }));
    }
    const g = mergeGeos(gs.map((x) => prepare(x)));
    if (o.add !== false) kit.add(o.bucket ?? 'skin', g, { color: o.color ?? skin, bones: ['chest', 'neck', 'shoulder_L', 'shoulder_R', 'upperArm_L', 'upperArm_R'] });
    return g;
  };
  B.neck = (o = {}) => {
    const r = prof.neck * sc * (o.k ?? 1) + (o.off ?? 0);
    const lean = prof.neckLean * sc;
    const g = tube([[0, neckP.y - 0.05 * sc, lean * 0.1], [0, headP.y + 0.055 * sc, lean]], (t) => [lerp(r * 1.12, r * 0.92, t), lerp(r * 1.12, r * 0.98, t)],
      { radial: 18, step: 0.025 * sc, capRings: 3, ref: [1, 0, 0], fwd: [0, 0, 1], capA: 'sphere', capB: 'sphere' });
    if (o.add !== false) kit.add(o.bucket ?? 'skin', g, { color: o.color ?? skin, bones: ['chest', 'neck', 'head'] });
    return g;
  };

  // ---- arms ------------------------------------------------------------------
  B.armEnds = (s) => {
    const J = P('upperArm_' + s), W = P('hand_' + s);
    return [J, W, P('lowerArm_' + s)];
  };
  /** arm('L', { off, s0, s1, bucket, color, capB }) : s in 0..1 along shoulder->wrist; off = shell thickness. */
  B.arm = (s, o = {}) => {
    const [J, W] = B.armEnds(s); const s0 = o.s0 ?? 0, s1 = o.s1 ?? 1, off = o.off ?? 0, k = (cfg.armK ?? 1) * (o.k ?? 1);
    const a = J.clone().lerp(W, s0), b = J.clone().lerp(W, s1);
    const g = tube([a, b], (t) => { const ss = lerp(s0, s1, t); const r = armR(ss) * sc * k * (o.rk ? o.rk(ss) : 1) + off; return [r * 0.97, r * 1.03]; },
      { radial: o.radial ?? 16, step: 0.05 * sc, capA: o.capA ?? 'sphere', capB: o.capB ?? (s1 >= 1 ? 'sphere' : 'rim'), thick: o.thick ?? 0.012, ref: [1, 0, 0], fwd: [0, 0, 1] });
    // biceps / triceps / forearm muscle
    const sx = s === 'L' ? 1 : -1, L = J.distanceTo(W), ua = d.upperArmLength;
    const ops = [
      { c: [J.x, J.y - ua * 0.38, J.z + armR(0.3) * sc * 0.8], r: [0.05 * sc, ua * 0.28, 0.05 * sc], k: 0.007 * mus * sc },
      { c: [J.x, J.y - ua * 0.4, J.z - armR(0.3) * sc * 0.8], r: [0.05 * sc, ua * 0.3, 0.05 * sc], k: 0.007 * mus * sc },
      { c: [J.x + sx * armR(0.1) * sc * 0.6, J.y - 0.03 * sc, J.z], r: [0.07 * sc, 0.08 * sc, 0.07 * sc], k: 0.01 * mus * sc },   // deltoid
    ];
    if (off === 0) sculpt(g, ops);
    if (o.add !== false) kit.add(o.bucket ?? 'skin', g, { color: o.color ?? skin, bones: o.bones ?? armBones(s) });
    return g;
  };

  // ---- legs / feet -------------------------------------------------------------
  B.legEnds = (s) => [P('upperLeg_' + s), P('foot_' + s)];
  B.leg = (s, o = {}) => {
    const [H, A] = B.legEnds(s); const s0 = o.s0 ?? 0, s1 = o.s1 ?? 1, off = o.off ?? 0, k = (cfg.legK ?? 1) * (o.k ?? 1);
    const a = H.clone().lerp(A, s0), b = H.clone().lerp(A, s1);
    const g = tube([a, b], (t) => { const ss = lerp(s0, s1, t); const r = legR(ss) * sc * k * (o.rk ? o.rk(ss) : 1) + off; return [r, r * 1.02]; },
      { radial: o.radial ?? 16, step: 0.05 * sc, capA: o.capA ?? 'sphere', capB: o.capB ?? (s1 >= 1 ? 'sphere' : 'rim'), thick: o.thick ?? 0.012, ref: [1, 0, 0], fwd: [0, 0, 1] });
    if (off === 0) {
      const sx = s === 'L' ? 1 : -1, ul = d.upperLegLength;
      sculpt(g, [
        { c: [H.x + sx * 0.012, H.y - ul * 0.38, H.z + 0.05 * sc], r: [0.07 * sc, ul * 0.3, 0.07 * sc], k: 0.012 * mus * sc },     // quads
        { c: [H.x, H.y - ul * 0.3, H.z - 0.06 * sc], r: [0.07 * sc, ul * 0.25, 0.07 * sc], k: 0.009 * mus * sc },                   // hamstrings
        { c: [H.x + sx * 0.006, A.y + d.lowerLegLength * 0.62, H.z - 0.04 * sc], r: [0.05 * sc, 0.1 * sc, 0.06 * sc], k: 0.012 * mus * sc },   // calf
      ]);
    }
    if (o.add !== false) kit.add(o.bucket ?? 'skin', g, { color: o.color ?? skin, bones: o.bones ?? legBones(s) });
    return g;
  };
  /**
   * foot(s, { off, kind: 'boot' | 'bare', shaft (m of shaft above the ankle), bucket, color, toe: 1 })
   * a chunky smooth boot / bare foot with a flat sole.
   */
  B.foot = (s, o = {}) => {
    const A = P('foot_' + s), off = o.off ?? 0, w = prof.foot * sc * (o.k ?? 1) + off;
    const fl = d.footLength, ah = d.ankleHeight;
    const parts = [];
    // main foot body: ellipsoid heel-to-toe, flattened sole
    const cz = A.z + fl * 0.30, cy = ah * 0.52;
    const g = ellipsoid([A.x, cy, cz], [w * 1.0, ah * 0.62 + off, fl * 0.62 + off], { w: 12, h: 8 });
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {   // flat sole, toe-box slightly lifted, heel round
      let y = p.getY(i), z = p.getZ(i);
      if (y < 0.012 + 0) y = 0.012 + (y - 0.012) * 0.12;
      if (z > A.z + fl * 0.55) y += (z - (A.z + fl * 0.55)) * 0.35;
      p.setY(i, Math.max(0.004, y));
    }
    smoothNormals(g); parts.push(g);
    // ankle collar / shaft
    const shaft = o.shaft ?? 0.1 * sc;
    if (o.kind !== 'bare' || o.ankle !== false) {
      const sh = tube([[A.x, 0.03 * sc, A.z - 0.005], [A.x, ah + shaft, A.z - 0.012]], (t) => { const r = lerp(w * 1.05, o.kind === 'bare' ? w * 0.75 : w * 1.12, t); return [r, r * 1.05]; },
        { radial: 12, step: 0.05, capA: 'sphere', capB: o.kind === 'bare' ? 'sphere' : 'rim', thick: 0.014, ref: [1, 0, 0], fwd: [0, 0, 1] });
      parts.push(sh);
    }
    if (o.toes && !DET.far) { // bare toes
      for (let i = 0; i < 4; i++) parts.push(ellipsoid([A.x + (1.5 - i) * w * 0.4 * (s === 'L' ? 1 : -1), 0.026 * sc, A.z + fl * 0.88 - Math.abs(1.5 - i) * 0.008], [w * 0.2, 0.026 * sc, w * 0.26], { w: 10, h: 8 }));
    }
    const geo = mergeGeos(parts.map((x) => prepare(x)));
    // built for an ankle at y = ankleHeight; riders' ankle bone sits higher, so lift the boot onto the real bone
    const dy = A.y - ah;
    if (Math.abs(dy) > 1e-6) geo.translate(0, dy, 0);
    // standing units: plant the lowest point of the foot on the ground (y = 0). Riders keep their authored height (stirrups).
    if (!kit.prefix) { geo.computeBoundingBox(); geo.translate(0, -geo.boundingBox.min.y, 0); }
    if (o.add !== false) kit.add(o.bucket ?? 'skin', geo, { color: o.color ?? skin, bones: o.bones ?? ['lowerLeg_' + s, 'foot_' + s] });
    return geo;
  };

  // ---- hands (mitts with a thumb; fist by default) ------------------------------
  B.hand = (s, o = {}) => {
    const W = P('hand_' + s), sx = s === 'L' ? 1 : -1, hl = d.handLength * (o.lenK ?? 1);
    const R = (o.R ?? hl * prof.hand) + (o.off ?? 0), off = o.off ?? 0;
    const parts = [];
    parts.push(ellipsoid([W.x, W.y - hl * 0.36, W.z], [R * 0.82, R * 1.02, R * 1.0], { w: 10, h: 6 }));            // palm / back of the hand
    parts.push(ellipsoid([W.x, W.y - 0.06 * hl, W.z], [R * 0.62, R * 0.62, R * 0.7], { w: 8, h: 5 }));            // wrist
    if (o.simple || DET.far) {   // gauntlet / mitt: one knuckle block
      parts.push(ellipsoid([W.x + sx * R * 0.25, W.y - hl * 0.78, W.z], [R * 0.7, R * 0.42, R * 1.05], { w: 10, h: 6 }));
      parts.push(ellipsoid([W.x - sx * R * 0.3, W.y - hl * 0.6, W.z + R * 0.8], [R * 0.3, R * 0.5, R * 0.3], { w: 6, h: 4 }));
    } else {
      for (let i = 0; i < 2; i++) {   // two finger pairs curled around a grip along Z (index+middle in front)
        const z = (0.5 - i) * R * 1.0 + R * 0.05, rr = R * 0.43 + off * 0.6;
        const pts = [[W.x + sx * R * 0.40, W.y - hl * 0.52, W.z + z], [W.x + sx * R * 0.62, W.y - hl * 0.74, W.z + z], [W.x + sx * R * 0.34, W.y - hl * 0.92 - R * 0.05, W.z + z],
          [W.x - sx * R * 0.18, W.y - hl * 0.88, W.z + z], [W.x - sx * R * 0.40, W.y - hl * 0.66, W.z + z]];
        parts.push(tube(pts, (t) => rr * (1 - 0.18 * t), { radial: 8, step: 0.06, capRings: 2, ref: [0, 0, 1], fwd: [1, 0, 0] }));
      }
      const tp = [[W.x - sx * R * 0.3, W.y - hl * 0.28, W.z + R * 0.62], [W.x - sx * R * 0.46, W.y - hl * 0.52, W.z + R * 1.0], [W.x - sx * R * 0.24, W.y - hl * 0.76, W.z + R * 1.12]];
      parts.push(tube(tp, (t) => (R * 0.27 + off * 0.6) * (1 - 0.15 * t), { radial: 8, step: 0.05, capRings: 2, ref: [1, 0, 0], fwd: [0, 0, 1] }));
    }
    const g = mergeGeos(parts.map((x) => prepare(x)));
    if (o.add !== false) kit.add(o.bucket ?? 'skin', g, { color: o.color ?? skin, bones: o.bones ?? ['lowerArm_' + s, 'hand_' + s] });
    return g;
  };

  // ---- full bare body --------------------------------------------------------------
  B.bare = (o = {}) => {
    B.torso({ color: o.torso ?? skin, noAbs: o.noAbs });
    B.neck({ color: skin });
    B.yoke({ color: skin });
    for (const s of ['L', 'R']) { B.arm(s, { color: skin }); B.leg(s, { color: skin }); B.hand(s, { color: o.hand ?? skin }); if (!o.noFeet) B.foot(s, { kind: 'bare', toes: true, color: skin }); }
  };

  B.head = (o = {}) => buildHead(B, o);
  return B;
}

// ---------------------------------------------------------------------------
// Head with a face: skull (head bone) + jaw (jaw bone) + eyes, brows, ears, nose, mouth, teeth.
// o: { kind: 'human' | 'orc' | 'skull'?, skin, lip, eye: iris colour, brow: colour, mood (rad: + = angry), tusk, hs, ear: 'round'|'long'|null,
//      noseK, browK, nostrils, warts, add }
// returns { C, R, hs, front(x,y), skull, jaw }
// ---------------------------------------------------------------------------
export function buildHead(B, o = {}) {
  const { kit, prof, sc } = B;
  const kind = o.kind ?? 'human';
  const orc = kind === 'orc';
  const hs = (o.hs ?? B.d.headSize) * (o.size ?? 1);
  const Hp = B.P('head');
  const lean = prof.neckLean * sc;
  const hp = V(Hp.x, Hp.y, Hp.z + lean * (o.lean ?? 1));
  const hd = prof.head;
  const R = [hd.w * hs * (o.wK ?? 1), hd.h * hs, hd.d * hs * (o.dK ?? 1)];
  const C = [hp.x, hp.y + 0.5 * hs - (orc ? 0.01 * hs : 0), hp.z - 0.03 * hs];
  const skin = o.skin ?? B.skin, skinD = o.skinDark ?? B.skinD;
  const lipCol = o.lip ?? (orc ? 0x3a5a28 : shadeHex(skin, 0.82) & 0xffffff);
  const lipC2 = o.lip ?? (orc ? 0x3a5a28 : 0xc86a62);
  const Q = (x, y, z) => [hp.x + x * hs, hp.y + y * hs, hp.z + z * hs];
  let surf = (x, y) => { const xn = (x * hs) / R[0], yn = (hp.y + y * hs - C[1]) / R[1]; return (C[2] - hp.z) / hs + (R[2] / hs) * Math.sqrt(Math.max(0.02, 1 - xn * xn - yn * yn)); };
  const g = ellipsoid(C, R, { w: 30, h: 20 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const yn = (y - C[1]) / R[1];
    if (yn < 0) {
      const t = sm01(-yn * 1.1);
      x = C[0] + (x - C[0]) * (1 - hd.jawTaper * t);
      if (z > C[2]) z += (orc ? 0.12 : 0.035) * hs * t * sm01((z - C[2]) / R[2]);   // chin / underbite jut
    }
    if (orc && yn > 0.2 && z > C[2]) z -= 0.07 * hs * sm01((yn - 0.2) * 1.5) * sm01((z - C[2]) / R[2]);   // sloping orc forehead
    p.setXYZ(i, x, y, z);
  }
  smoothNormals(g);
  const nk = (o.noseK ?? 1) * 0.85, bk = o.browK ?? 1;
  const ops = [];
  const E = orc ? 0.185 : 0.175, yE = orc ? 0.56 : 0.55;
  ops.push({ c: Q(E, yE + 0.095, surf(E, yE + 0.09) - 0.03), r: [0.22 * hs, 0.08 * hs, 0.13 * hs], k: (orc ? 0.09 : 0.04) * hs * bk, mirror: true });
  ops.push({ c: Q(0, yE + 0.09, surf(0, yE + 0.09) - 0.02), r: [0.12 * hs, 0.07 * hs, 0.1 * hs], k: (orc ? 0.06 : 0.02) * hs * bk });
  ops.push({ c: Q(E, yE, surf(E, yE) - 0.03), r: [0.13 * hs, 0.09 * hs, 0.11 * hs], k: -(orc ? 0.06 : 0.04) * hs, mirror: true, col: skinD, colAmt: 0.4 });
  ops.push({ c: Q(0.27, 0.40, surf(0.27, 0.4) - 0.04), r: [0.16 * hs, 0.12 * hs, 0.15 * hs], k: (orc ? 0.06 : 0.04) * hs, mirror: true });
  ops.push({ c: Q(0.36, 0.2, 0.1), r: [0.14 * hs, 0.16 * hs, 0.22 * hs], k: (orc ? 0.06 : 0.025) * hs, mirror: true });
  ops.push({ c: Q(0, 0.07, surf(0, 0.07) - 0.04), r: [0.15 * hs, 0.1 * hs, 0.13 * hs], k: (orc ? 0.07 : 0.04) * hs });
  ops.push({ c: Q(0, 0.14, surf(0, 0.14) - 0.0), r: [0.12 * hs, 0.05 * hs, 0.1 * hs], k: -0.012 * hs });    // dent under the lower lip
  if (orc) {
    ops.push({ c: Q(0, 0.14, surf(0, 0.14) + 0.0), r: [0.2 * hs, 0.07 * hs, 0.1 * hs], k: 0.03 * hs, col: skinD, colAmt: 0.3 });
    const r = rng(o.seed ?? 7);
    for (let i = 0; i < (o.warts ?? 6); i++) { const x = (r() - 0.5) * 0.8, y = 0.3 + r() * 0.45; ops.push({ c: Q(x, y, surf(x, y) - 0.01), r: [0.03 * hs, 0.03 * hs, 0.03 * hs], k: 0.022 * hs, col: skinD, colAmt: 0.6 }); }
  } else {
    ops.push({ c: Q(0, 0.78, surf(0, 0.78) - 0.04), r: [0.32 * hs, 0.16 * hs, 0.16 * hs], k: 0.016 * hs });
  }
  paint(g, skin);
  sculpt(g, ops);
  if (o.lumps) lumpy(g, { amp: o.lumps, freq: 40, seed: 3 });
  const yM = 0.225, yCut = hp.y + yM * hs;
  prepare(g);
  const analytic = surf;
  const gp = g.attributes.position;
  const surfA = (x, y) => {   // actual sculpted front surface (hs units, relative to the head origin)
    const X = hp.x + x * hs, Y = hp.y + y * hs; let best = -1e9;
    for (let i = 0; i < gp.count; i++) { const dx = gp.getX(i) - X, dy = gp.getY(i) - Y; if (dx * dx + dy * dy < 0.0001 && gp.getZ(i) > best) best = gp.getZ(i); }
    return best > -1e8 ? (best - hp.z) / hs : analytic(x, y);
  };
  surf = surfA;
  const skull = subsetTris(g, (x, y) => y >= yCut);
  const jaw = subsetTris(g, (x, y) => y < yCut);
  const add = o.add !== false;
  const parts = { skull, jaw, C, R, hs, hp, Q, surf, yM };
  if (add) { kit.add('skin', skull, { bones: ['head'] }); kit.add('skin', jaw, { bones: ['jaw'] }); }
  if (DET.far) { if (add) { const hs2 = hs; kit.add('skin', ellipsoid(Q(0.0, 0.4, surf(0, 0.4) - 0.0), [0.1 * hs2, 0.1 * hs2, 0.08 * hs2], { w: 8, h: 6 }), { color: skin, bones: ['head'] }); for (const sx of [1, -1]) kit.add('skin', ellipsoid(Q(sx * E, yE, surf(E, yE) - 0.03), [0.08 * hs2, 0.07 * hs2, 0.06 * hs2], { w: 6, h: 4 }), { color: 0x101018, bones: ['head'] }); if (orc && o.tusk !== 0) for (const sx of [1, -1]) kit.add('skin', tube([Q(sx * 0.2, 0.12, surf(0.2, 0.15)), Q(sx * 0.235, 0.5, surf(0.2, 0.15) + 0.08)], (t) => 0.04 * hs * (1 - 0.9 * t) + 0.003, { radial: 6, step: 0.1, capRings: 1 }), { color: 0xf4e8c0, bones: ['jaw'] }); } return parts; }
  // eyes ------------------------------------------------------------------
  const re = (orc ? 0.07 : 0.085) * hs * (o.eyeK ?? 1);
  const mood = o.mood ?? (orc ? 0.45 : 0.1);
  const eyes = [], lids = [];
  for (const sx of [1, -1]) {
    const ex = sx * E * hs, ey = hp.y + yE * hs, ez = hp.z + (surf(E, yE) - 0.03) * hs;
    const ek = orc ? 0.82 : 1;
    const white = ellipsoid([ex, ey, ez], [re, re * ek, re * 0.92], { w: 12, h: 8 }); paint(white, o.sclera ?? (orc ? 0xf3e8b0 : 0xfdfcf8));
    const iris = ellipsoid([ex - sx * re * 0.04, ey, ez + re * 0.5], [re * 0.58, re * 0.58 * ek, re * 0.42], { w: 10, h: 6 }); paint(iris, o.eye ?? (orc ? 0xe0a010 : 0x3a78c0));
    const pupil = ellipsoid([ex - sx * re * 0.04, ey, ez + re * 0.8], [re * 0.28, re * 0.28 * ek, re * 0.2], { w: 8, h: 5 }); paint(pupil, 0x0a0608);
    const spec = ellipsoid([ex + sx * re * 0.2, ey + re * 0.25, ez + re * 0.97], [re * 0.13, re * 0.13, re * 0.1], { w: 6, h: 4 }); paint(spec, 0xffffff);
    eyes.push(white, iris, pupil, spec);
    const lid = ellipsoid([ex, ey + re * 0.05, ez + re * 0.04], [re * 1.14, re * 1.12 * ek, re * 1.0], { w: 14, h: 5, theta: [0, orc ? 1.22 : 1.05] });
    paint(lid, skin);
    lid.applyMatrix4(new THREE.Matrix4().makeTranslation(ex, ey, ez).multiply(new THREE.Matrix4().makeRotationZ(-sx * mood * 0.55)).multiply(new THREE.Matrix4().makeTranslation(-ex, -ey, -ez)));
    smoothNormals(lid); lids.push(lid);
  }
  if (add) {
    kit.add('eyes', mergeGeos(eyes.map((x) => prepare(x))), { bones: ['head'] });
    kit.add('skin', mergeGeos(lids.map((x) => prepare(x))), { bones: ['head'], color: skin });
  }
  // brows ----------------------------------------------------------------------
  const browCol = o.brow ?? (orc ? skinD : 0x6b4a2b);
  const brows = [];
  for (const sx of [1, -1]) {
    const yb = yE + 0.13, lo = mood * 0.1;
    const q = [[sx * 0.05, yb - lo], [sx * 0.2, yb + 0.012], [sx * 0.33, yb - 0.025 + lo * 0.5]];
    brows.push(tube(q.map(([x, y]) => Q(x, y, surf(Math.abs(x), y) + (orc ? 0.0 : 0.012))), (t) => (orc ? 0.06 : 0.036) * hs * (1 - 0.35 * t) * (o.browThick ?? 1), { radial: 10, step: 0.02 * sc, capRings: 4, ref: [0, 1, 0], fwd: [0, 0, 1] }));
  }
  if (add) kit.add('skin', mergeGeos(brows.map((x) => prepare(x, browCol))), { bones: ['head'] });
  // nose (separate volumes: crisp at any mesh density) ------------------------
  const nose = [];
  const nz = surf(0, 0.4);
  if (orc) {
    nose.push(ellipsoid(Q(0, 0.43, nz + 0.0), [0.1 * hs * nk, 0.1 * hs, 0.11 * hs], { w: 16, h: 12 }));
    for (const sx of [1, -1]) {
      nose.push(ellipsoid(Q(sx * 0.1, 0.385, nz - 0.02), [0.06 * hs, 0.05 * hs, 0.06 * hs], { w: 12, h: 8 }));
      nose.push(prepare(ellipsoid(Q(sx * 0.045, 0.37, nz + 0.085), [0.03 * hs, 0.02 * hs, 0.022 * hs], { w: 8, h: 6 }), 0x1a1008));
    }
  } else {
    nose.push(tube([Q(0, 0.54, surf(0, 0.54) - 0.02), Q(0, 0.45, nz + 0.0), Q(0, 0.385, nz + 0.06 * nk)], (t) => [0.04 * hs * (1 + 0.3 * t) * nk, 0.045 * hs * (1 + 0.3 * t)], { radial: 14, step: 0.015, capRings: 4, ref: [1, 0, 0], fwd: [0, 0, 1] }));
    for (const sx of [1, -1]) {
      nose.push(ellipsoid(Q(sx * 0.062, 0.385, nz + 0.03), [0.04 * hs, 0.036 * hs, 0.042 * hs], { w: 10, h: 8 }));
      nose.push(prepare(ellipsoid(Q(sx * 0.032, 0.365, nz + 0.062), [0.016 * hs, 0.012 * hs, 0.014 * hs], { w: 8, h: 6 }), 0x2a1410));
    }
  }
  if (add) kit.add('skin', mergeGeos(nose.map((x) => prepare(x, x.attributes.color ? undefined : skin))), { bones: ['head'] });
  // lips: two tubes; mouth gap shows the dark interior ----------------------
  if (add) {
    const lipPts = (y0, amp, n = 9) => { const a = []; for (let i = 0; i < n; i++) { const u = (i / (n - 1) - 0.5) * 2, x = u * (orc ? 0.17 : 0.115); a.push(Q(x, y0 + amp * (1 - Math.abs(u)) - 0.012 * u * u, surf(Math.abs(x), y0 + 0.0) - 0.012 + 0.004 * (1 - Math.abs(u)))); } return a; };
    const lr = (orc ? 0.036 : 0.034) * hs;
    const up = tube(lipPts(yM + 0.022, 0.012), (t) => lr * (0.55 + 0.45 * Math.sin(Math.PI * t)) * (orc ? 0.8 : 1), { radial: 10, step: 0.012, capRings: 4, ref: [0, 1, 0], fwd: [0, 0, 1] });
    const lo = tube(lipPts(yM - 0.022, -0.006), (t) => lr * 1.15 * (0.55 + 0.45 * Math.sin(Math.PI * t)), { radial: 10, step: 0.012, capRings: 4, ref: [0, 1, 0], fwd: [0, 0, 1] });
    kit.add('skin', prepare(up, orc ? 0x44642a : 0xc47868), { bones: ['head'] });
    kit.add('skin', prepare(lo, orc ? 0x44642a : 0xc47868), { bones: ['jaw'] });
    const inside = ellipsoid(Q(0, yM + 0.0, 0.18), [0.16 * hs, 0.05 * hs, 0.22 * hs], { w: 14, h: 8 });
    kit.add('eyes', prepare(inside, 0x2a0a0c), { bones: ['head'] });
    // ears
    const ears = [];
    if (o.ear !== null) for (const sx of [1, -1]) {
      if (orc || o.ear === 'long') {
        ears.push(tube([Q(sx * 0.42, 0.55, -0.02), Q(sx * 0.72, 0.68, -0.08), Q(sx * 1.02, 0.92, -0.22)], (t) => [0.05 * hs * (1 - t * 0.92) + 0.004, 0.1 * hs * (1 - t * 0.85) + 0.004], { radial: 12, step: 0.02 * sc, capRings: 4, ref: [0, 0, 1], fwd: [0, 1, 0] }));
        ears.push(prepare(ellipsoid(Q(sx * 0.62, 0.62, -0.05), [0.02 * hs, 0.06 * hs, 0.05 * hs], { w: 10, h: 8 }), skinD));
      } else {
        ears.push(ellipsoid(Q(sx * 0.46, 0.5, -0.05), [0.035 * hs, 0.12 * hs, 0.085 * hs], { w: 14, h: 10 }));
      }
    }
    if (ears.length) kit.add('skin', mergeGeos(ears.map((x) => prepare(x, x.attributes.color ? undefined : skin))), { bones: ['head'] });
    // teeth + tongue
    const upper = [], lower = [];
    const nT = orc ? 6 : 7;
    for (let i = 0; i < nT; i++) {
      const u = (i / (nT - 1) - 0.5) * 2, x = u * (orc ? 0.15 : 0.12), z = surf(Math.abs(x), yM) - 0.08 - Math.abs(u) * 0.05;
      upper.push(ellipsoid(Q(x, yM + 0.014, z), [0.026 * hs, 0.032 * hs, 0.018 * hs], { w: 6, h: 4 }));
      lower.push(ellipsoid(Q(x, yM - 0.014, z + 0.005), [0.026 * hs, 0.03 * hs, 0.018 * hs], { w: 6, h: 4 }));
    }
    const toothC = orc ? 0xe8dcb0 : 0xf4efe0;
    kit.add('bone', mergeGeos(upper.map((x) => prepare(x, toothC))), { bones: ['head'] });
    kit.add('bone', mergeGeos(lower.map((x) => prepare(x, toothC))), { bones: ['jaw'] });
    kit.add('eyes', prepare(ellipsoid(Q(0, yM - 0.035, 0.18), [0.1 * hs, 0.025 * hs, 0.15 * hs], { w: 12, h: 8 }), 0xb04058), { bones: ['jaw'] });
    if (orc && o.tusk !== 0) {
      const tk = o.tusk ?? 1;
      for (const sx of [1, -1]) {
        const zf = surf(0.2, 0.15);
        kit.add('bone', tube([Q(sx * 0.2, 0.12, zf - 0.04), Q(sx * 0.26, 0.26, zf + 0.04 * tk), Q(sx * 0.235, 0.12 + 0.36 * tk, zf + 0.085 * tk)], (t) => 0.045 * hs * (1 - 0.92 * t) + 0.003, { radial: 12, step: 0.02 * sc, capRings: 4, ref: [1, 0, 0], fwd: [0, 0, 1] }), { bones: ['jaw'], color: o.tuskColor ?? 0xf4e8c0 });
      }
    }
  }
  return parts;
}

// ---------------------------------------------------------------------------
// Hair, beard, brow helpers (volumes over the head)
// ---------------------------------------------------------------------------
/** Hair cap over the head ellipsoid with lumps. o: { color, back (m), fringe, bun, bucket } */
export function hairCap(B, head, o = {}) {
  const { hs, C, R, hp } = head;
  const g = ellipsoid([C[0], C[1] + 0.012 * hs, C[2] - 0.02 * hs], [R[0] * 1.08, R[1] * 1.07, R[2] * 1.08], { w: 28, h: 18 });
  const fr = o.fringe ?? 0.0;
  const sub = subsetTris(prepare(g), (x, y, z) => {
    const yn = (y - hp.y) / hs, zn = (z - C[2]) / hs;
    const lineY = 0.62 - fr * 0.1 - 0.36 * sm01(-zn / 0.42);       // hairline: high at the front, low at the back
    return yn > lineY - Math.abs(x - C[0]) / hs * 0.15;
  });
  lumpy(sub, { amp: 0.016 * hs / 0.25, freq: 26, seed: o.seed ?? 5 });
  if (o.bun) B.kit.add(o.bucket ?? 'fur', ellipsoid([C[0], C[1] + R[1] * 0.75, C[2] - R[2] * 0.7], [0.14 * hs, 0.12 * hs, 0.14 * hs], { w: 14, h: 10 }), { color: o.color, bones: ['head'] });
  B.kit.add(o.bucket ?? 'fur', sub, { color: o.color ?? 0x6b4a2b, bones: ['head'] });
  // sideburns
  for (const sx of [1, -1]) B.kit.add(o.bucket ?? 'fur', ellipsoid([C[0] + sx * R[0] * 0.95, C[1] - R[1] * 0.1, C[2] + R[2] * 0.12], [0.03 * hs, 0.13 * hs, 0.06 * hs], { w: 10, h: 8 }), { color: o.color ?? 0x6b4a2b, bones: ['head'] });
  return sub;
}

/** Beard: chin mass hanging from the jaw (long = hanging length in head-sizes), moustache. */
export function beard(B, head, o = {}) {
  const { hs, hp, surf, Q } = head; const sc = B.sc;
  const len = (o.len ?? 0.5) * hs, wd = (o.width ?? 1) * hs;
  const col = o.color ?? 0xf0f0f4;
  const top = Q(0, 0.3, surf(0, 0.3) - 0.1), bot = Q(0, 0.12 - (o.len ?? 0.5) * 1.0, surf(0, 0.1) + 0.03 + (o.jut ?? 0.1));
  const g = tube([top, Q(0, 0.1, surf(0, 0.1) + 0.0), bot], (t) => [wd * (0.40 - 0.38 * Math.pow(t, 1.6)) * (t < 0.2 ? 0.95 + t : 1) + 0.004, wd * (0.2 - 0.17 * t) + 0.004],
    { radial: 24, step: 0.02 * sc, capRings: 5, ref: [1, 0, 0], fwd: [0, 0, 1], capA: 'sphere', capB: 'sphere' });
  // flatten the upper beard against the cheeks, add strand lumps
  lumpy(g, { amp: 0.02 * hs / 0.25, freq: 30, seed: 11 });
  const parts = [g];
  for (const sx of [1, -1]) {   // cheek whiskers
    parts.push(ellipsoid(Q(sx * 0.3, 0.26, surf(0.3, 0.26) - 0.055), [0.1 * hs, 0.17 * hs, 0.1 * hs], { w: 14, h: 10 }));
    // moustache
    parts.push(tube([Q(sx * 0.02, 0.285, surf(0.02, 0.285) + 0.005), Q(sx * 0.13, 0.27, surf(0.13, 0.27) - 0.005), Q(sx * 0.27, 0.22, surf(0.2, 0.22) - 0.02)], (t) => 0.036 * hs * (1 - 0.7 * t) + 0.003, { radial: 10, step: 0.015, capRings: 4, ref: [0, 1, 0], fwd: [0, 0, 1] }));
  }
  B.kit.add(o.bucket ?? 'fur', mergeGeos(parts.map((x) => prepare(x, col))), { bones: ['head', 'jaw'] });
  return g;
}

// ---------------------------------------------------------------------------
// Cloth: grids skinned to the cape_ / tabard_ chains
// ---------------------------------------------------------------------------
/** Front tabard from the belt down. o: { bucket, color, y0, len, width, flare, gap, trim, trimBucket, trimColor, folds } */
export function tabard(B, o = {}) {
  const { kit, sc, torsoAt } = B;
  const y0 = o.y0 ?? B.spineY + 0.04 * sc, len = o.len ?? B.d.tabardLength * 1.1, gap = o.gap ?? 0.02 * sc;
  const w0 = (o.width ?? 0.95), flare = o.flare ?? 0.25, folds = o.folds ?? 1;
  const thigh = 0.1 * sc;
  const g = grid(14, 12, (u, v) => {
    const y = y0 - v * len, T = torsoAt(Math.max(y, B.hipsY - 0.02 * sc));
    const hw = (T.a * w0 + 0.01) * (1 + flare * v * v);
    const x = (u - 0.5) * 2 * hw;
    const zT = T.z + T.b * Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / (T.a * 1.04)), 2)));
    let z = Math.max(zT, thigh * 0.96) + gap + v * 0.02 * sc + Math.sin(u * Math.PI * 7) * 0.008 * sc * v * folds;
    if (o.robe) { const r = o.robe, vv = clamp((r.yTop - y) / (r.yTop - r.yBot), 0, 1); z = Math.max(z, T.z * (1 - vv) + (T.b * 1.06 + 0.014 * sc + r.flare * 0.17 * sc * Math.pow(vv, 1.3)) * (1 + r.amp * vv + 0.005) + 0.012 * sc); }
    return [x, y - Math.abs(x) * 0.0, z + Math.pow(Math.abs(u - 0.5) * 2, 3) * -0.0];
  }, { uvRep: [1.5, 1.5] });
  kit.add(o.bucket ?? 'team', g, { color: o.color, cloth: 'tabard', bones: ['hips', 'spine', 'chest', 'upperLeg_L', 'upperLeg_R'] });
  if (o.trim) {
    const e = grid(14, 1, (u, v) => { const y = y0 - len + v * -0.004; const T = torsoAt(Math.max(y, B.hipsY - 0.02 * sc)); const hw = (T.a * w0 + 0.01) * (1 + flare); const x = (u - 0.5) * 2 * hw;
      const zT = T.z + T.b * Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / (T.a * 1.04)), 2))); return [x, y + (v) * 0.045 * sc, Math.max(zT, thigh * 0.96) + gap + 0.02 * sc + 0.004]; });
    kit.add(o.trimBucket ?? 'metal', e, { color: o.trimColor ?? 0xffc83a, cloth: 'tabard', bones: ['hips', 'spine', 'chest', 'upperLeg_L', 'upperLeg_R'] });
  }
  return g;
}

/** Back panel / cape from the shoulders. o: { bucket, color, len, width, flare, y0, gap } */
export function cape(B, o = {}) {
  const { kit, sc, torsoAt, d } = B;
  const y0 = o.y0 ?? B.shoulderY + 0.02 * sc, len = o.len ?? d.capeLength * 0.95, gap = o.gap ?? 0.025 * sc, w0 = o.width ?? 1.05, flare = o.flare ?? 0.55;
  const g = grid(16, 14, (u, v) => {
    const y = y0 - v * len, T = torsoAt(Math.max(y, B.hipsY - 0.05 * sc));
    const hw = (T.a * w0 * 1.12) * (1 + flare * v) + 0.01;
    const x = (u - 0.5) * 2 * hw;
    const zT = T.z - T.b * Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / (T.a * 1.1)), 2)));
    const z = Math.min(zT, -0.07 * sc) - gap - v * v * 0.07 * sc * (o.drag ?? 1) - Math.sin(u * Math.PI * 6 + 0.7) * 0.012 * sc * v;
    return [x, y, z];
  }, { uvRep: [1.5, 2] });
  kit.add(o.bucket ?? 'team', g, { color: o.color, cloth: 'cape', bones: ['chest', 'spine', 'hips', 'neck'] });
  return g;
}

/** Skirt / robe: a closed wrap from y0 down to the hem, folds growing toward the hem. */
export function robe(B, o = {}) {
  const { kit, sc, torsoAt } = B;
  const y0 = o.y0 ?? B.spineY + 0.04 * sc, y1 = o.y1 ?? 0.1 * sc, flare = o.flare ?? 0.9, folds = o.folds ?? 14, amp = o.amp ?? 0.03;
  const yTop = o.yTop ?? y0, yBot = o.yBot ?? y1, ex = o.extra ?? 0;
  const g = grid(30, o.rows ?? 10, (u, v) => {
    const y = lerp(y0, y1, v), vv = clamp((yTop - y) / Math.max(1e-6, yTop - yBot), 0, 1), T = torsoAt(Math.max(y, B.hipsY - 0.03 * sc));
    const th = u * Math.PI * 2, f = 1 + (amp * vv + 0.005) * Math.sin(th * folds + vv * 3);
    const rx = (T.a * 1.06 + 0.012 * sc + ex + flare * 0.2 * sc * Math.pow(vv, 1.3)) * f, rz = (T.b * 1.06 + 0.014 * sc + ex + flare * 0.17 * sc * Math.pow(vv, 1.3)) * f;
    return [Math.sin(th) * rx, y, T.z * (1 - vv) + Math.cos(th) * rz];
  }, { uvRep: [3, 1.5] });
  kit.add(o.bucket ?? 'cloth', g, { color: o.color, bones: ['hips', 'spine', 'upperLeg_L', 'upperLeg_R', 'lowerLeg_L', 'lowerLeg_R'], lateral: 1.6, topology: 0 });
  return g;
}

/** Belt around the waist with a buckle and optional pouch. */
export function belt(B, o = {}) {
  const { kit, sc, torsoAt } = B;
  const y = o.y ?? B.spineY + 0.075 * sc, w = o.w ?? 0.045 * sc;
  const T = torsoAt(y), off = o.off ?? 0.016 * sc;
  const g = tube([[0, y - w / 2, 0], [0, y + w / 2, 0]], (t) => [T.a + off, T.b + off, 0, T.z], { radial: 20, step: 0.03, capA: 'rim', capB: 'rim', thick: 0.01, ref: [1, 0, 0], fwd: [0, 0, 1] });
  kit.add('leather', g, { color: o.color ?? 0x5a3418, bones: ['hips', 'spine'] });
  const bk = bbox([0, y, T.z + T.b + off + 0.004], [0.06 * sc, w * 1.15, 0.014], 0.006);
  kit.add('metal', bk, { color: o.buckle ?? 0xffc83a, bones: ['spine'] });
  if (o.pouch) {
    const px = T.a * 0.7 * o.pouch, pz = T.z + T.b * 0.72 + off;
    kit.add('leather', bbox([px, y - 0.06 * sc, pz], [0.07 * sc, 0.085 * sc, 0.04 * sc], 0.012), { color: 0x6a4020, bones: ['hips'] });
    kit.add('metal', ellipsoid([px, y - 0.04 * sc, pz + 0.021], [0.01, 0.01, 0.006], { w: 8, h: 6 }), { color: 0xffc83a, bones: ['hips'] });
  }
  return g;
}
