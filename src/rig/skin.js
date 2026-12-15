// Automatic skinning (rigger). Node-safe: no DOM.
//
// skinGeometry(rig, geometry, opts) computes smooth skin weights for a BufferGeometry that was
// authored in REST pose in rig-root space and returns a THREE.SkinnedMesh bound to rig.skeleton.
//
// How the weights are made (all in rest pose, bone local rotations are identity):
//  1. Every bone becomes a SEGMENT (bone origin -> its main child origin, or a fixed "tip" for leaf
//     bones such as head, hand, foot) with a radius estimate taken from rig.dims.
//  2. For every vertex the distance to each candidate segment is divided by that segment's radius
//     (so the wide torso and a thin arm compete fairly where they touch). The nearest segment is the
//     PRIMARY bone; every other bone gets a Gaussian "lateral" weight from the difference of the
//     normalised distances, which gives soft seams (armpit, crotch, shoulder).
//  3. Along a bone chain (spine, arm, leg, cape...) the primary bone is blended with its chain
//     neighbours over +-falloff metres around the joint with a smoothstep, 50/50 exactly at the joint.
//     That is what lets elbows/knees/hips bend without tearing.
//  4. The 4 strongest influences are kept and the weights are normalised to sum to exactly 1.
//  5. Cloth: opts.cloth 'cape' / 'tabard' blends the weights of vertices behind the back (cape) or in
//     front of the hips (tabard) and below the attachment point towards the cape_N / tabard_N chain.
import * as THREE from 'three';
import { RIDER_PREFIX } from '../contracts.js';

export const SKIN_DEFAULTS = {
  falloff: 0.08,      // metres of joint blend zone on a 1.8 m humanoid (scaled by build height)
  lateral: 0.25,      // softness (in radii) of the seam between neighbouring limbs/torso
  maxInfluences: 4,
};

const smooth01 = (x) => { const c = x < 0 ? 0 : x > 1 ? 1 : x; return c * c * (3 - 2 * c); };
const CLOTH_RE = /^(cape_|tabard_)/;

// ---------------------------------------------------------------------------
// Segment table (cached per rig)
// ---------------------------------------------------------------------------
const cache = new WeakMap();

function restPos(bone) {
  let x = 0, y = 0, z = 0;
  for (let b = bone; b; b = b.parent && b.parent.isBone ? b.parent : null) { x += b.position.x; y += b.position.y; z += b.position.z; }
  return [x, y, z];
}
const add = (p, o) => [p[0] + o[0], p[1] + o[1], p[2] + o[2]];

/**
 * Segment description of every skinnable bone of a rig.
 * Returns { list: [{ name, base, group, boneIndex, a, b, len, dir, radius, F, bias, cloth, next, prev }], byName }
 * a/b are rest-pose rig-root positions; next/prev are chain neighbours (indices into list or -1).
 */
export function getSkinSegments(rig) {
  const hit = cache.get(rig);
  if (hit) return hit;
  const list = [];
  const byName = {};
  const boneIndex = new Map(rig.skeleton.bones.map((b, i) => [b.name, i]));

  const push = (name, base, group, a, b, radius, F, bias = 1) => {
    if (!rig.bones[name]) return;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const dir = len > 1e-6 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len, (b[2] - a[2]) / len] : [0, 1, 0];
    const e = { name, base, group, boneIndex: boneIndex.get(name), a, b, len, dir, radius, F, bias, cloth: CLOTH_RE.test(base), next: -1, prev: -1 };
    byName[name] = list.length;
    list.push(e);
  };

  const humanoid = (pre, D, group) => {
    const P = (n) => restPos(rig.bones[pre + n]);
    const sc = D.height / 1.8;
    const tw = D.torsoWidth, hw = D.hipWidth, hs = D.headSize;
    const F = SKIN_DEFAULTS.falloff * sc;
    const link = D.capeLink ?? 0.25 * sc;
    const seg = (n, end, r, bias = 1) => push(pre + n, n, group, P(n), end, r, F, bias);
    const hipsPos = P('hips');
    push(pre + 'hips', 'hips', group, add(hipsPos, [0, -hw * 0.45, 0]), P('spine'), tw * 0.5, F);
    seg('spine', P('chest'), tw * 0.5);
    seg('chest', P('neck'), tw * 0.52);
    seg('neck', P('head'), hs * 0.3);
    seg('head', add(P('head'), [0, hs, 0]), hs * 0.55);
    push(pre + 'jaw', 'jaw', group, P('jaw'), add(P('jaw'), [0, -0.26 * hs, 0.42 * hs]), hs * 0.3, F * 0.5);
    for (const s of ['L', 'R']) {
      seg('shoulder_' + s, P('upperArm_' + s), tw * 0.2, 1.4);
      seg('upperArm_' + s, P('lowerArm_' + s), tw * 0.15);
      seg('lowerArm_' + s, P('hand_' + s), tw * 0.125);
      seg('hand_' + s, add(P('hand_' + s), [0, -D.handLength, 0]), tw * 0.12);
      seg('upperLeg_' + s, P('lowerLeg_' + s), hw * 0.45);
      seg('lowerLeg_' + s, P('foot_' + s), hw * 0.33);
      seg('foot_' + s, add(P('foot_' + s), [0, -D.ankleHeight * 0.85, D.footLength * 0.75]), hw * 0.28);
    }
    seg('cape_0', P('cape_1'), tw * 0.25);
    seg('cape_1', P('cape_2'), tw * 0.25);
    seg('cape_2', add(P('cape_2'), [0, -link, 0]), tw * 0.25);
    seg('tabard_0', P('tabard_1'), tw * 0.3);
    seg('tabard_1', add(P('tabard_1'), [0, -link, 0]), tw * 0.3);
  };

  const quadruped = () => {
    const md = rig.dims.mount ?? rig.dims;
    const P = (n) => restPos(rig.bones[n]);
    const bw = md.bodyWidth, hl = md.headLength;
    const F = SKIN_DEFAULTS.falloff * 1.5 * (md.backHeight / 1.6);
    const sc = md.backHeight / 1.6;
    const sg = (n, end, r) => push(n, n, 'mount', P(n), end, r, F);
    sg('body', P('torso'), bw * 0.55);
    sg('torso', P('neck'), bw * 0.55);
    sg('neck', P('head'), bw * 0.25);
    const slope = md.backHeight > 1.3 ? 0.5 : 0.25;
    sg('head', add(P('head'), [0, -slope * hl, 0.75 * hl]), bw * 0.25);
    push('jaw', 'jaw', 'mount', P('jaw'), add(P('jaw'), [0, -0.12 * hl, 0.6 * hl]), bw * 0.12, F * 0.5);
    sg('tail', add(P('tail'), [0, -0.45 * sc, -0.2 * sc]), bw * 0.1);
    for (const f of ['front', 'back']) for (const s of ['L', 'R']) {
      const u = `${f}LegUpper_${s}`, l = `${f}LegLower_${s}`, ft = `${f}Foot_${s}`;
      sg(u, P(l), bw * 0.17);
      sg(l, P(ft), bw * 0.1);
      sg(ft, add(P(ft), [0, -md.ankleHeight * 0.9, 0.12 * sc]), bw * 0.085);
    }
  };

  if (rig.type === 'humanoid') humanoid('', rig.dims, 'body');
  else {
    quadruped();
    humanoid(RIDER_PREFIX, rig.dims.rider, 'rider');
  }

  // Chain links: a bone's `next` is the child bone whose origin equals its segment end.
  for (const e of list) {
    const bone = rig.bones[e.name];
    for (const c of bone.children) {
      if (!c.isBone || byName[c.name] === undefined) continue;
      const cp = restPos(c);
      if (Math.hypot(cp[0] - e.b[0], cp[1] - e.b[1], cp[2] - e.b[2]) < 1e-5 && !CLOTH_RE.test(e.base) === !CLOTH_RE.test(list[byName[c.name]].base)) {
        e.next = byName[c.name]; list[e.next].prev = byName[e.name]; break;
      }
    }
  }
  // Skeleton hop distances between segments (used to stop unrelated limbs that merely touch,
  // e.g. a hand beside the thigh, from stealing each other's weights).
  const adj = new Map();
  for (const b of rig.skeleton.bones) adj.set(b.name, []);
  for (const b of rig.skeleton.bones) if (b.parent && b.parent.isBone) { adj.get(b.name).push(b.parent.name); adj.get(b.parent.name).push(b.name); }
  const N = list.length;
  const hops = new Uint8Array(N * N).fill(255);
  list.forEach((e, i) => {
    const dist = new Map([[e.name, 0]]); const queue = [e.name];
    while (queue.length) { const c = queue.shift(); for (const nb of adj.get(c)) if (!dist.has(nb)) { dist.set(nb, dist.get(c) + 1); queue.push(nb); } }
    list.forEach((o, j) => { hops[i * N + j] = Math.min(254, dist.get(o.name) ?? 254); });
  });
  const out = { list, byName, hops };
  cache.set(rig, out);
  return out;
}

// ---------------------------------------------------------------------------
// Weight solver
// ---------------------------------------------------------------------------
// Pairwise label cost of the topology regulariser (by skeleton hops): unrelated limbs that merely
// touch (hand vs thigh) must not share a mesh neighbourhood, neighbouring bones may.
const HOP_COST = [0, 0.05, 0.12, 0.4, 1, 1];
const hopCost = (h) => HOP_COST[h > 5 ? 5 : h];
// lateral (seam) weight multiplier by hops from the primary bone
const HOP_LATERAL = [1, 1, 1, 0.35, 0.08, 0];
const hopLat = (h) => HOP_LATERAL[h > 5 ? 5 : h];

// Normalised distance of a point to every candidate segment -> q (length n).
function distances(seg, cands, x, y, z, gate, q) {
  const L = seg.list;
  for (let k = 0; k < cands.length; k++) {
    const e = L[cands[k]];
    const px = x - e.a[0], py = y - e.a[1], pz = z - e.a[2];
    const t = px * e.dir[0] + py * e.dir[1] + pz * e.dir[2];
    const tc = t < 0 ? 0 : t > e.len ? e.len : t;
    const dx = px - e.dir[0] * tc, dy = py - e.dir[1] * tc, dz = pz - e.dir[2] * tc;
    let qq = Math.sqrt(dx * dx + dy * dy + dz * dz) * e.bias / e.radius;
    if (gate && gate[k] !== undefined) { const g = gate[k](x, y, z); qq = g > 0.02 ? qq / g : 1e9; }
    q[k] = qq;
  }
}

// Weights of a point given its normalised distances q and its (regularised) primary candidate `best`.
function weightsFor(seg, cands, best, x, y, z, falloffOverride, lateral, q, w) {
  const L = seg.list, n = cands.length, N = L.length;
  const pe = L[cands[best]];
  const inv = 1 / lateral;
  const qp = q[best];
  for (let k = 0; k < n; k++) {
    if (k === best) { w[k] = 1; continue; }
    const d = Math.max(0, q[k] - qp) * inv;
    w[k] = d > 3 ? 0 : Math.exp(-d * d) * hopLat(seg.hops[cands[best] * N + cands[k]]);
  }
  // chain blending around the primary bone's joints (50/50 exactly at the joint)
  const F = falloffOverride ?? pe.F;
  const t = (x - pe.a[0]) * pe.dir[0] + (y - pe.a[1]) * pe.dir[1] + (z - pe.a[2]) * pe.dir[2];
  let keep = 1;
  if (pe.next >= 0) {
    const kk = cands.indexOf(pe.next);
    if (kk >= 0) {
      const a = 1 - smooth01(((pe.len - t) / F + 1) * 0.5);
      keep *= 1 - a; if (a > w[kk]) w[kk] = a;
    }
  }
  if (pe.prev >= 0) {
    const kk = cands.indexOf(pe.prev);
    if (kk >= 0) {
      const a = 1 - smooth01((t / F + 1) * 0.5);
      keep *= 1 - a; if (a > w[kk]) w[kk] = a;
    }
  }
  w[best] = keep;
}

function top4(cands, w, n, max, outIdx, outW) {
  let c = 0;
  for (let k = 0; k < n; k++) {
    const v = w[k];
    if (v < 1e-3) continue;
    if (c === max && v <= outW[max - 1]) continue;
    if (c < max) c++;
    let i = c - 1;
    while (i > 0 && outW[i - 1] < v) { outW[i] = outW[i - 1]; outIdx[i] = outIdx[i - 1]; i--; }
    outW[i] = v; outIdx[i] = cands[k];
  }
  return c;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
/**
 * skinGeometry(rig, geometry, opts?) -> THREE.SkinnedMesh
 *   geometry  BufferGeometry in REST pose, rig-root space (or bone-local, see opts.localTo).
 *             skinIndex / skinWeight attributes are added to it (the geometry is NOT cloned unless
 *             opts.localTo is used, so do not share one geometry between rigs of different builds).
 *   opts:
 *     material   THREE.Material (default: grey MeshStandardMaterial)
 *     bones      array of bone names; weights are only assigned to these (e.g. ['head'] for a helmet)
 *     group      'rider' | 'mount' (mounted rigs: restrict to the rider or the mount bones)
 *     cloth      'cape' | 'tabard': vertices behind the back / in front of the belt below the
 *                attachment follow cape_N / tabard_N (rider_ versions on mounted rigs)
 *     falloff    joint blend half-width in metres (default 0.08 * height/1.8)
 *     localTo    bone name: the geometry is authored in that bone's local rest frame
 *     name       mesh name
 *     lateral    seam softness in bone radii (default 0.25)
 *     influences max influences per vertex, 1..4 (default 4)
     topology   strength of the mesh-connectivity regulariser (default 0.25, 0 = off): vertices joined
                by an edge prefer related bones, so a hand mesh beside the thigh never gets thigh weights
 */
export function skinGeometry(rig, geometry, opts = {}) {
  if (!rig || !rig.skeleton || !rig.bones) throw new Error('skinGeometry: first argument must be a rig from createRig()');
  if (!geometry || !geometry.attributes || !geometry.attributes.position) throw new Error('skinGeometry: geometry has no position attribute');
  const seg = getSkinSegments(rig);
  const L = seg.list;
  const group = opts.group ?? (rig.type === 'mounted' && opts.cloth ? 'rider' : null);
  const prefix = rig.type === 'mounted' ? RIDER_PREFIX : '';

  if (opts.localTo) {
    const b = rig.bones[opts.localTo];
    if (!b) throw new Error(`skinGeometry: unknown localTo bone "${opts.localTo}". Valid bones: ${Object.keys(rig.bones).join(', ')}`);
    const p = restPos(b);
    geometry = geometry.clone();
    geometry.applyMatrix4(new THREE.Matrix4().makeTranslation(p[0], p[1], p[2]));
  }

  // candidate (non-cloth) bones
  let cands = [];
  if (opts.bones) {
    for (const n of opts.bones) {
      if (!rig.bones[n]) throw new Error(`skinGeometry: unknown bone "${n}" in opts.bones. Valid bones: ${Object.keys(rig.bones).join(', ')}`);
      if (seg.byName[n] !== undefined) cands.push(seg.byName[n]);
    }
    if (!cands.length) throw new Error('skinGeometry: opts.bones contains no skinnable bone');
  } else {
    cands = L.map((e, i) => i).filter((i) => {
      const e = L[i];
      if (e.cloth || e.base === 'jaw') return false;
      return !group || e.group === group;
    });
  }
  const explicitCloth = !!opts.bones;
  if (!explicitCloth) cands = cands.filter((i) => !L[i].cloth);

  // cloth candidates + gates
  let clothCands = null, clothGate = null;
  if (opts.cloth) {
    if (opts.cloth !== 'cape' && opts.cloth !== 'tabard') throw new Error(`skinGeometry: opts.cloth must be 'cape' or 'tabard', got "${opts.cloth}"`);
    const names = opts.cloth === 'cape' ? ['cape_0', 'cape_1', 'cape_2'] : ['tabard_0', 'tabard_1'];
    clothCands = names.map((n) => seg.byName[prefix + n]).filter((i) => i !== undefined);
    if (!clothCands.length) throw new Error(`skinGeometry: rig has no ${opts.cloth} bones`);
    const D = rig.type === 'mounted' ? rig.dims.rider : rig.dims;
    const start = L[clothCands[0]];
    const F = opts.falloff ?? start.F;
    const dep = D.torsoDepth;
    const sgn = opts.cloth === 'cape' ? -1 : 1;
    clothGate = (x, y, z) => {
      const kz = smooth01((sgn * z - 0.12 * dep) / (0.30 * dep));
      const ky = smooth01((start.a[1] + F - y) / (2 * F));
      return kz * ky;
    };
  }

  const pos = geometry.attributes.position;
  const count = pos.count;
  const maxInf = Math.max(1, Math.min(4, opts.influences ?? SKIN_DEFAULTS.maxInfluences));
  const lateral = opts.lateral ?? SKIN_DEFAULTS.lateral;
  const falloff = opts.falloff;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);

  // jaw gate (only active when 'jaw' is a candidate next to the head)
  const gate = [];
  cands.forEach((ci, k) => {
    const e = L[ci];
    if (e.base === 'jaw') {
      const hs = e.radius / 0.3;
      gate[k] = (x, y, z) => smooth01((e.a[1] + 0.12 * hs - y) / (0.3 * hs)) * smooth01((z - (e.a[2] - 0.35 * hs)) / (0.3 * hs));
    }
  });

  const nb = cands.length, nc = clothCands ? clothCands.length : 0;
  const idx = new Array(8).fill(0), wt = new Array(8).fill(0);
  const idx2 = new Array(8).fill(0), wt2 = new Array(8).fill(0);
  const N = L.length;

  // --- weld coincident vertices into nodes (identical weights, so no cracks at UV/normal seams)
  const nodeOf = new Int32Array(count);
  const nodeVert = [];
  { const key = new Map(); const Q = 1e4;
    for (let v = 0; v < count; v++) {
      const k = `${Math.round(pos.getX(v) * Q)},${Math.round(pos.getY(v) * Q)},${Math.round(pos.getZ(v) * Q)}`;
      let id = key.get(k);
      if (id === undefined) { id = nodeVert.length; key.set(k, id); nodeVert.push(v); }
      nodeOf[v] = id;
    } }
  const nn = nodeVert.length;
  // --- 1. normalised distances of every node to every candidate bone
  const Qm = new Float32Array(nn * nb);
  const qrow = new Float64Array(nb);
  const label = new Int16Array(nn);
  for (let i = 0; i < nn; i++) {
    const v = nodeVert[i];
    distances(seg, cands, pos.getX(v), pos.getY(v), pos.getZ(v), gate, qrow);
    let best = 0;
    for (let k = 0; k < nb; k++) { Qm[i * nb + k] = qrow[k]; if (qrow[k] < qrow[best]) best = k; }
    label[i] = best;
  }
  // --- 2. topology regularisation: neighbours on the mesh should agree on (related) bones
  if (geometry.index || count >= 3) {
    const ia = geometry.index ? geometry.index.array : null;
    const triCount = ia ? ia.length / 3 : Math.floor(count / 3);
    const nbrSet = Array.from({ length: nn }, () => new Set());
    for (let f = 0; f < triCount; f++) {
      const a = nodeOf[ia ? ia[f * 3] : f * 3], b = nodeOf[ia ? ia[f * 3 + 1] : f * 3 + 1], c = nodeOf[ia ? ia[f * 3 + 2] : f * 3 + 2];
      if (a !== b) { nbrSet[a].add(b); nbrSet[b].add(a); }
      if (b !== c) { nbrSet[b].add(c); nbrSet[c].add(b); }
      if (a !== c) { nbrSet[a].add(c); nbrSet[c].add(a); }
    }
    const nbrs = nbrSet.map((st) => Int32Array.from(st));
    const lam = opts.topology ?? 0.25;
    if (lam > 0) for (let it = 0; it < 6; it++) {
      let changed = 0;
      for (let i = 0; i < nn; i++) {
        const nl = nbrs[i]; if (!nl.length) continue;
        let bestK = label[i], bestC = Infinity;
        for (let k = 0; k < nb; k++) {
          const qk = Qm[i * nb + k]; if (qk >= 1e8) continue;
          let c = qk;
          const rowK = cands[k] * N;
          for (let m = 0; m < nl.length; m++) c += lam * hopCost(seg.hops[rowK + cands[label[nl[m]]]]);
          if (c < bestC) { bestC = c; bestK = k; }
        }
        if (bestK !== label[i]) { label[i] = bestK; changed++; }
      }
      if (!changed) break;
    }
  }
  // --- 3. weights per node
  const nodeIdx = new Uint16Array(nn * 4), nodeW = new Float32Array(nn * 4);
  const w = new Float64Array(Math.max(nb, nc, 1));
  const q2 = new Float64Array(Math.max(nc, 1)), w2 = new Float64Array(Math.max(nc, 1));
  for (let i = 0; i < nn; i++) {
    const v = nodeVert[i];
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
    for (let k = 0; k < nb; k++) qrow[k] = Qm[i * nb + k];
    weightsFor(seg, cands, label[i], x, y, z, falloff, lateral, qrow, w);
    let c = top4(cands, w, nb, 4, idx, wt);
    if (clothCands) {
      const k = clothGate(x, y, z);
      if (k > 0.001) {
        // blend: (1-k) * body + k * cloth
        distances(seg, clothCands, x, y, z, null, q2);
        let bc = 0; for (let m = 1; m < nc; m++) if (q2[m] < q2[bc]) bc = m;
        weightsFor(seg, clothCands, bc, x, y, z, falloff, lateral, q2, w2);
        let s1 = 0; for (let m = 0; m < c; m++) s1 += wt[m];
        const c2 = top4(clothCands, w2, nc, 4, idx2, wt2);
        let s2 = 0; for (let m = 0; m < c2; m++) s2 += wt2[m];
        const merged = new Map();
        for (let m = 0; m < c; m++) merged.set(idx[m], (1 - k) * wt[m] / s1);
        for (let m = 0; m < c2; m++) merged.set(idx2[m], (merged.get(idx2[m]) ?? 0) + k * wt2[m] / s2);
        const arr = [...merged.entries()].sort((p, r) => r[1] - p[1]).slice(0, 4);
        c = arr.length;
        for (let m = 0; m < c; m++) { idx[m] = arr[m][0]; wt[m] = arr[m][1]; }
      }
    }
    const use = Math.min(c, maxInf);
    let sum = 0; for (let m = 0; m < use; m++) sum += wt[m];
    for (let m = 0; m < use; m++) { nodeIdx[i * 4 + m] = L[idx[m]].boneIndex; nodeW[i * 4 + m] = wt[m] / sum; }
  }
  for (let v = 0; v < count; v++) {
    const i = nodeOf[v];
    for (let m = 0; m < 4; m++) { skinIndex[v * 4 + m] = nodeIdx[i * 4 + m]; skinWeight[v * 4 + m] = nodeW[i * 4 + m]; }
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));

  const material = opts.material ?? new THREE.MeshStandardMaterial({ color: 0xb0b0b0, roughness: 0.8 });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = opts.name ?? 'skinned';
  mesh.bind(rig.skeleton, new THREE.Matrix4());
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
