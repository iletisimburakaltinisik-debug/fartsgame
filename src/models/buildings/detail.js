// Detailed smooth-geometry kit for buildings, props and items (modeler, Phase 6).
// Everything here makes fresh BufferGeometry with position/normal/uv, indexed,
// UVs in metres * UVS so the procedural textures from src/art tile at world scale.
// A `Kit` collects parts and merges them per material (few draw calls).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeMaterial } from '../../art/index.js';

export const UVS = 0.45;            // 1 texture tile per ~2.2 m
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ noise
function h3(x, y, z) { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); }
const sm = (t) => t * t * (3 - 2 * t);
export function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = sm(x - xi), yf = sm(y - yi), zf = sm(z - zi);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), xf), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), xf), yf),
    l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), xf), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), xf), yf), zf);
}
export function fbm(x, y, z, oct = 3) {
  let a = 0.5, s = 0, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, z * f); f *= 2.03; a *= 0.5; }
  return s / (1 - Math.pow(0.5, oct));
}

// ------------------------------------------------------------------ geometry builders
function finish(pos, nor, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Bevelled box. o: r bevel radius, lvl 0 plain / 1 chamfer / 2 round, sub interior spacing, bump (noise amplitude), anchor 'b'|'c'. */
export function rbox(w, h, d, o = {}) {
  const lvl = o.lvl ?? 1;
  const r = lvl === 0 ? 0 : Math.min(o.r ?? 0.035, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const half = [w / 2, h / 2, d / 2], inner = half.map((v) => v - r);
  const sub = (o.sub || 0) * 1.7, bump = o.bump || 0, bf = o.freq || 2.5, uvs = o.uvs ?? UVS;
  const coords = (i) => {
    const hh = half[i], inn = inner[i], c = [-hh];
    if (r > 0) { if (lvl >= 2) c.push(-inn - 0.414 * r); c.push(-inn); }
    const a = r > 0 ? -inn : -hh, b = r > 0 ? inn : hh;
    if (sub > 0) { const n = Math.max(1, Math.round((b - a) / sub)); for (let k = 1; k < n; k++) c.push(a + (b - a) * k / n); }
    if (r > 0) { c.push(inn); if (lvl >= 2) c.push(inn + 0.414 * r); }
    c.push(hh);
    return c;
  };
  const C = [coords(0), coords(1), coords(2)];
  const pos = [], nor = [], uv = [], idx = [];
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    const b = (a + 1) % 3, c = (a + 2) % 3, cb = C[b], cc = C[c];
    const base = pos.length / 3;
    for (let ic = 0; ic < cc.length; ic++) for (let ib = 0; ib < cb.length; ib++) {
      const p = [0, 0, 0]; p[a] = s * half[a]; p[b] = cb[ib]; p[c] = cc[ic];
      let n = [0, 0, 0]; n[a] = s;
      let q = p;
      if (r > 0) {
        q = [Math.max(-inner[0], Math.min(inner[0], p[0])), Math.max(-inner[1], Math.min(inner[1], p[1])), Math.max(-inner[2], Math.min(inner[2], p[2]))];
        const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], L = Math.hypot(dx, dy, dz) || 1;
        n = [dx / L, dy / L, dz / L];
        q = [q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r];
      }
      if (bump) {
        const k = (fbm(q[0] * bf + 11, q[1] * bf + 3, q[2] * bf + 7, 3) - 0.5) * 2 * bump;
        q = [q[0] + n[0] * k, q[1] + n[1] * k, q[2] + n[2] * k];
      }
      pos.push(q[0], q[1], q[2]); nor.push(n[0], n[1], n[2]);
      // face UV in metres: vertical axis is y for side faces
      let u, v;
      if (a === 1) { u = p[0]; v = p[2]; } else if (a === 0) { u = p[2]; v = p[1]; } else { u = p[0]; v = p[1]; }
      uv.push(u * uvs, v * uvs);
    }
    const nb = cb.length, nc = cc.length;
    const tri = [];
    for (let j = 0; j < nc - 1; j++) for (let i = 0; i < nb - 1; i++) {
      const i0 = base + j * nb + i, i1 = i0 + 1, i2 = i0 + nb, i3 = i2 + 1;
      tri.push(i0, i1, i2, i1, i3, i2);
    }
    // orientation check against the face normal
    const A = new THREE.Vector3().fromArray(pos, tri[0] * 3), B = new THREE.Vector3().fromArray(pos, tri[1] * 3), Cc = new THREE.Vector3().fromArray(pos, tri[2] * 3);
    const cr = B.sub(A).cross(Cc.sub(A));
    if (cr.getComponent(a) * s < 0) for (let k = 0; k < tri.length; k += 3) { const t = tri[k + 1]; tri[k + 1] = tri[k + 2]; tri[k + 2] = t; }
    idx.push(...tri);
  }
  const g = finish(pos, nor, uv, idx);
  if (o.anchor !== 'c') g.translate(0, h / 2, 0);
  return g;
}

/** Surface of revolution. profile: [[r, y, sharp?], ...] bottom to top (outward normal = left of travel direction). */
export function lathe(profile, seg = 24, o = {}) {
  const uvs = o.uvs ?? UVS, bump = o.bump || 0, ang = o.arc ?? TAU, wob = o.wobble || 0;
  const pts = [];
  const N = profile.length;
  const segN = (i) => { // outward normal of segment i->i+1
    const [r0, y0] = profile[i], [r1, y1] = profile[i + 1];
    const dr = r1 - r0, dy = y1 - y0, L = Math.hypot(dr, dy) || 1;
    return [dy / L, -dr / L];
  };
  let len = 0;
  for (let i = 0; i < N; i++) {
    const [r, y, sharp] = profile[i];
    if (i > 0) len += Math.hypot(r - profile[i - 1][0], y - profile[i - 1][1]);
    const nA = i > 0 ? segN(i - 1) : null, nB = i < N - 1 ? segN(i) : null;
    if (sharp && nA && nB) { pts.push({ r, y, n: nA, v: len }); pts.push({ r, y, n: nB, v: len }); }
    else {
      let n = nA && nB ? [nA[0] + nB[0], nA[1] + nB[1]] : (nA || nB);
      const L = Math.hypot(n[0], n[1]) || 1; pts.push({ r, y, n: [n[0] / L, n[1] / L], v: len });
    }
  }
  let rmax = 0.01; for (const p of profile) rmax = Math.max(rmax, p[0]);
  const rep = Math.max(1, Math.round(rmax * ang * uvs));
  const pos = [], nor = [], uv = [], idx = [];
  const M = pts.length;
  for (let j = 0; j <= seg; j++) {
    const t = j / seg, th = t * ang, s = Math.sin(th), c = Math.cos(th);
    for (const p of pts) {
      let rr = p.r;
      if (bump || wob) rr += (fbm(s * p.r * 3 + 5, p.y * 3, c * p.r * 3 + 9, 3) - 0.5) * 2 * bump + wob * Math.sin(th * 5 + p.y * 3) * p.r;
      pos.push(s * rr, p.y, c * rr);
      nor.push(s * p.n[0], p.n[1], c * p.n[0]);
      uv.push(t * rep, p.v * uvs);
    }
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < M - 1; i++) {
    const a = j * M + i, b = a + M, c = a + 1, d = b + 1;
    if (Math.abs(pts[i].y - pts[i + 1].y) < 1e-6 && Math.abs(pts[i].r - pts[i + 1].r) < 1e-6) continue; // sharp duplicate
    idx.push(a, c, b, c, d, b);
  }
  // fix winding by checking first usable triangle
  const g = finish(pos, nor, uv, idx);
  const P = g.attributes.position, Nn = g.attributes.normal;
  const A = new THREE.Vector3().fromBufferAttribute(P, idx[0]), B = new THREE.Vector3().fromBufferAttribute(P, idx[1]), Cc = new THREE.Vector3().fromBufferAttribute(P, idx[2]);
  const cr = B.sub(A).cross(Cc.sub(A)), n0 = new THREE.Vector3().fromBufferAttribute(Nn, idx[0]);
  if (cr.dot(n0) < 0) { const ix = g.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } }
  return g;
}

/** Cylinder-ish with bevelled ends, tapering, optional hex etc. base at y=0. */
export function column(rBot, rTop, h, seg = 16, o = {}) {
  const b = o.bevel ?? Math.min(0.03, rBot * 0.3);
  const pr = [[0, 0], [rBot - b, 0], [rBot, b], [rTop, h - b], [rTop - b, h], [0, h]];
  return lathe(pr, seg, o);
}

/** Shingled / thatched sloped quad. A,B eave corners, C,D ridge corners (C above B, D above A). */
export function patch(A, B, C, D, o = {}) {
  const rows = o.rows ?? 10, lip = o.lip ?? 0.05, wave = o.wave ?? 0.012, rough = o.rough ?? 0.008, uvs = o.uvs ?? UVS;
  A = new THREE.Vector3(...A); B = new THREE.Vector3(...B); C = new THREE.Vector3(...C); D = new THREE.Vector3(...D);
  const wlen = Math.max(A.distanceTo(B), D.distanceTo(C));
  const tiles = o.tiles ?? Math.max(2, Math.round(wlen / (o.tileW ?? 0.26)));
  const cols = tiles;
  const n = new THREE.Vector3().crossVectors(B.clone().sub(A), D.clone().sub(A)).normalize();
  if (n.lengthSq() < 0.5) n.crossVectors(B.clone().sub(A), C.clone().sub(A)).normalize();
  let flip = false;
  if (n.y < 0) { n.negate(); flip = true; }
  const pos = [], uv = [], idx = [];
  const eave = new THREE.Vector3(), top = new THREE.Vector3(), p = new THREE.Vector3();
  const prof = [[0, 1], [0.58, 0.35], [1, 0]]; // [t within row, offset factor]
  const slope = A.distanceTo(D);
  let prevLast = 0;
  for (let r = 0; r < rows; r++) {
    const base = pos.length / 3;
    for (const [t, f] of prof) {
      const v = (r + t) / rows;
      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        eave.lerpVectors(A, B, u); top.lerpVectors(D, C, u);
        p.lerpVectors(eave, top, v);
        const tilePhase = ((j + (r & 1)) & 1) ? 1 : 0;
        const off = f * lip + wave * (tilePhase - 0.5) * (f > 0.2 ? 1 : 0.4) + (h3(j, r, (t * 7) | 0) - 0.5) * rough * 2;
        p.addScaledVector(n, off);
        pos.push(p.x, p.y, p.z);
        uv.push(u * wlen * uvs, v * slope * uvs);
      }
    }
    const W = cols + 1;
    if (r > 0) {
      const sb = pos.length / 3;
      for (let j = 0; j <= cols; j++) { for (const src of [prevLast + j, base + j]) { pos.push(pos[src * 3], pos[src * 3 + 1], pos[src * 3 + 2]); uv.push(uv[src * 2], uv[src * 2 + 1]); } }
      for (let j = 0; j < cols; j++) { const a = sb + j * 2, b = a + 2, c = a + 1, d = b + 1; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
    }
    prevLast = base + 2 * W;
    for (let k = 0; k < 2; k++) for (let j = 0; j < cols; j++) {
      const a = base + k * W + j, b = a + 1, c = a + W, d = c + 1;
      if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // ensure normals face along n
  const nm = g.attributes.normal; let s = 0; for (let i = 0; i < nm.count; i += 7) s += nm.getY(i);
  if (s < 0 && n.y > 0.1) { const ix = g.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } g.computeVertexNormals(); }
  return g;
}

/** Cone roof with shingle rows (sawtooth lathe). */
export function coneRoof(rBase, h, seg = 24, o = {}) {
  const rows = o.rows ?? 8, lip = o.lip ?? 0.05, rTop = o.rTop ?? 0, curve = o.curve ?? 0;
  const prof = [];
  const slopeAng = Math.atan2(rBase - rTop, h);
  for (let r = 0; r < rows; r++) {
    for (const [t, f] of [[0, 1], [0.58, 0.35], [1, 0]]) {
      const v = (r + t) / rows;
      let rad = rBase + (rTop - rBase) * v, y = h * v;
      if (curve) { const k = Math.pow(v, 1 + curve); rad = rBase + (rTop - rBase) * k; y = h * (1 - Math.pow(1 - v, 1 + curve * 0.6)); }
      const off = f * lip;
      rad += off * Math.cos(slopeAng); y += off * Math.sin(slopeAng);
      prof.push([Math.max(0, rad), y, t === 0 && r > 0]);
    }
  }
  prof.unshift([rBase * 0.6, -0.05]);
  const g = lathe(prof, seg, { bump: o.bump || 0.006, wobble: o.wobble || 0 });
  return g;
}

/** Flat shape extrude with soft bevels, box-mapped UVs, smooth normals. Centered in z. */
export function extrude(shape, depth, bevel = 0.015, curveSeg = 10, uvs = UVS) {
  let g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: Math.max(3, Math.round(curveSeg * 0.55)) });
  g.clearGroups(); g.deleteAttribute('uv'); g.deleteAttribute('normal');
  if (bevel > 0) { g = mergeVertices(g, 1e-4); g.computeVertexNormals(); }
  else g = toCreasedNormals(g, 0.7);
  boxUV(g, uvs);
  g.translate(0, 0, -depth / 2);
  return g;
}
export function boxUV(g, uvs = UVS) {
  const P = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = P.getX(i); v = P.getZ(i); } else if (ax >= az) { u = P.getZ(i); v = P.getY(i); } else { u = P.getX(i); v = P.getY(i); }
    uv[i * 2] = u * uvs; uv[i * 2 + 1] = v * uvs;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
export function archShape(w, h, hole = false) {
  const s = new THREE.Shape(), r = w / 2, hh = Math.max(0.001, h - r);
  s.moveTo(-r, 0); s.lineTo(-r, hh); s.absarc(0, hh, r, Math.PI, 0, true); s.lineTo(r, 0); s.lineTo(-r, 0);
  return s;
}
export function archRing(w, h, f, depth, bevel = 0.015) {
  const R = w / 2 + f, r = w / 2, hh = h - r, s = new THREE.Shape();
  s.moveTo(-R, -0.03); s.lineTo(-R, hh); s.absarc(0, hh, R, Math.PI, 0, true); s.lineTo(R, -0.03); s.lineTo(-R, -0.03);
  const hole = new THREE.Path();
  hole.moveTo(-r, 0.0); hole.lineTo(r, 0.0); hole.lineTo(r, hh); hole.absarc(0, hh, r, 0, Math.PI, false); hole.lineTo(-r, 0.0);
  s.holes.push(hole);
  return extrude(s, depth, bevel, 12);
}
export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Sculpted lumpy sphere/rock. */
export function blob(r, o = {}) {
  const detail = o.detail ?? 3, seed = o.seed ?? 1, amp = o.amp ?? 0.28, fr = o.freq ?? 1.4, sq = o.squash ?? [1, 1, 1];
  const flatBase = o.flatBase ?? null, ridged = o.ridged ?? 0, strata = o.strata ?? 0, uvs = o.uvs ?? UVS;
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const P = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize();
    const nx = v.x * fr + seed * 7.13, ny = v.y * fr + seed * 3.71, nz = v.z * fr + seed * 5.29;
    let k = fbm(nx, ny, nz, 4) - 0.5;
    if (ridged) k += ridged * (0.5 - Math.abs(fbm(nx * 1.7, ny * 1.7, nz * 1.7, 3) - 0.5)) * 1.2;
    let rr = 1 + k * amp * 2;
    let y = v.y * rr * r * sq[1];
    if (strata) y += Math.round(y / strata) * 0.0 + Math.sin(y * 18 / Math.max(r, 0.3)) * strata * 0.15;
    let px = v.x * rr * r * sq[0], pz = v.z * rr * r * sq[2];
    if (flatBase !== null && y < flatBase) { y = flatBase + (y - flatBase) * 0.12; }
    P.setXYZ(i, px, y, pz);
  }
  g.computeVertexNormals();
  g = g.toNonIndexed();
  // per-triangle box projection so textures do not smear
  const N = g.attributes.normal, PP = g.attributes.position, uv = new Float32Array(PP.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < PP.count; t += 3) {
    a.fromBufferAttribute(PP, t); b.fromBufferAttribute(PP, t + 1); c.fromBufferAttribute(PP, t + 2);
    const fn = b.clone().sub(a).cross(c.clone().sub(a));
    const ax = Math.abs(fn.x), ay = Math.abs(fn.y), az = Math.abs(fn.z);
    for (let k = 0; k < 3; k++) {
      const x = PP.getX(t + k), y = PP.getY(t + k), z = PP.getZ(t + k);
      let u, w;
      if (ay >= ax && ay >= az) { u = x; w = z; } else if (ax >= az) { u = z; w = y; } else { u = x; w = y; }
      uv[(t + k) * 2] = u * uvs; uv[(t + k) * 2 + 1] = w * uvs;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (o.base) g.translate(0, o.base, 0);
  return g;
}
/** Vertex colours on a geometry: fn(x,y,z,nx,ny,nz) -> [r,g,b]. */
export function paint(g, fn) {
  const P = g.attributes.position, N = g.attributes.normal, col = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const c = fn(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i));
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// ------------------------------------------------------------------ materials
const vcCache = new Map();
/** Cached clone of a shared material with vertexColors on (for baked wear/AO tint). */
export function vcMat(mat) {
  let m = vcCache.get(mat);
  if (!m) { m = mat.clone(); m.vertexColors = true; m.userData = { ...mat.userData, shared: true, vc: true }; vcCache.set(mat, m); }
  return m;
}
const MC = new Map();
/** makeMaterial with the building-scale default tiling. */
export function M(color, kind = 'matte', opts = {}) {
  const key = color + kind + JSON.stringify(opts);
  let m = MC.get(key);
  if (!m) { m = makeMaterial(color, kind, opts); MC.set(key, m); }
  return m;
}
export const DS = THREE.DoubleSide;
/** Tinted surface: one shared white base material per (kind, opts); the colour lives in the vertex colours, so many
 *  colours of the same kind merge into one draw call. */
export class Surf { constructor(base, tint) { this.base = base; this.tint = new THREE.Color(tint); } }
export function S(color, kind = 'matte', opts = {}) { return new Surf(M(0xffffff, kind, opts), color); }

// ------------------------------------------------------------------ Kit
export const TEAM = 'team', TEAM_D = 'teamD', TEAM_M = 'teamM';
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
let jit = 1;

export class Kit {
  constructor(o = {}) { this.parts = new Map(); this.moss = o.moss || null; this.dirt = o.dirt ?? 0.34; this.tris = 0; this.stack = []; }
  /** Run fn with a local frame {x,y,z,rx,ry,rz,s} applied to everything added inside. */
  at(f, fn) {
    const e = new THREE.Euler(f.rx || 0, f.ry || 0, f.rz || 0, 'YXZ'), s = f.s ?? 1;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(f.x || 0, f.y || 0, f.z || 0), new THREE.Quaternion().setFromEuler(e), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
    if (this.stack.length) m.premultiply(this.stack[this.stack.length - 1]);
    this.stack.push(m); fn(this); this.stack.pop();
    return this;
  }
  /** add(geo, mat, {x,y,z, rx,ry,rz, s, m, q, wear, tint, uvj}) */
  add(geo, mat, o = {}) {
    if (geo.userData?.shared) geo = geo.clone();
    if (mat instanceof Surf) { o = { ...o }; const t = mat.tint.clone(); if (o.tint !== undefined) t.multiply(new THREE.Color(o.tint)); o.tint = t.getHex(); o._tintC = t; mat = mat.base; }
    const m = o.m ? o.m.clone() : new THREE.Matrix4();
    if (!o.m) {
      _p.set(o.x || 0, o.y || 0, o.z || 0);
      if (o.q) _q.copy(o.q); else { _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); _q.setFromEuler(_e); }
      const s = o.s ?? 1; if (Array.isArray(s)) _s.set(s[0], s[1], s[2]); else _s.set(s, s, s);
      m.compose(_p, _q, _s);
    }
    if (this.stack.length) m.premultiply(this.stack[this.stack.length - 1]);
    geo.applyMatrix4(m);
    if (m.determinant() < 0 && geo.index) { const ix = geo.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } }
    // ensure index + only pos/normal/uv
    if (!geo.index) { const n = geo.attributes.position.count, a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; geo.setIndex(new THREE.BufferAttribute(a, 1)); }
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') geo.deleteAttribute(k);
    // uv jitter so repeated blocks do not line up
    if (o.uvj !== false) {
      const uv = geo.attributes.uv, ox = (h3(jit, 1, 2) * 8) | 0 ? h3(jit, 1, 2) : 0.3, oy = h3(jit, 3, 4); jit++;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + ox, uv.getY(i) + oy);
    }
    // baked wear: ground dirt/moss + mottling
    const P = geo.attributes.position, N = geo.attributes.normal;
    const glow = typeof mat !== 'string' && mat.userData?.kind === 'glow';
    const wear = glow ? 0 : (o.wear ?? 1);
    const tint = o._tintC || (o.tint !== undefined ? new THREE.Color(o.tint) : null);
    if (!geo.attributes.color) {
      const col = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        let r = 1, g = 1, b = 1;
        if (wear > 0) {
          const mott = 0.93 + 0.14 * fbm(x * 1.3 + 4, y * 1.3, z * 1.3 + 9, 2);
          const gd = y < 0 ? 0 : Math.min(1, y / 0.9), dirtF = 1 - (1 - (0.55 + 0.45 * sm(gd))) * wear * (this.dirt / 0.34);
          r = g = b = mott * dirtF;
          if (this.moss) {
            const mw = (1 - sm(Math.min(1, Math.max(0, y) / 0.7))) * 0.55 + Math.max(0, N.getY(i)) * 0.18;
            const mm = Math.max(0, mw * (0.55 + fbm(x * 3, y * 2, z * 3, 2)) - 0.12);
            r = r * (1 - mm) + 0.38 * mm * mott; g = g * (1 - mm) + 0.72 * mm * mott; b = b * (1 - mm) + 0.22 * mm * mott;
          }
        }
        if (tint) { r *= tint.r; g *= tint.g; b *= tint.b; }
        col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const key = mat;
    let list = this.parts.get(key); if (!list) { list = []; this.parts.set(key, list); }
    list.push(geo); this.tris += geo.index.count / 3;
    if (globalThis.__KITLOG) globalThis.__KITLOG.push([geo.index.count / 3, new Error().stack.split('\n').slice(2, 4).map((l) => l.trim().replace(/.*\//, '')).join(' < ')]);
    return geo;
  }
  /** -> [{ geo, mat }] merged per material (mat may be a TEAM* sentinel string). */
  compile() {
    const out = [];
    for (const [mat, list] of this.parts) out.push({ geo: list.length === 1 ? list[0] : mergeGeometries(list, false), mat });
    for (const s of out) s.geo.userData.shared = true;
    return out;
  }
}
const teamCache = new Map();
export function resolveMat(m, tc) {
  if (typeof m !== 'string') return m.userData?.kind === 'glow' ? m : vcMat(m);
  const k = m + tc;
  let r = teamCache.get(k);
  if (!r) {
    const base = new THREE.Color(tc ?? 0xd9822b);
    if (m === TEAM) r = vcMat(makeMaterial(base.getHex(), 'cloth', { side: DS, emissive: 0.12, repeat: 2 }));
    else if (m === TEAM_D) r = vcMat(makeMaterial(base.clone().multiplyScalar(0.62).getHex(), 'cloth', { side: DS, repeat: 2 }));
    else r = vcMat(makeMaterial(base.getHex(), 'matte', { emissive: 0.1 }));
    teamCache.set(k, r);
  }
  return r;
}
export function instantiate(slots, tc, parent) {
  for (const s of slots) {
    const mesh = new THREE.Mesh(s.geo, resolveMat(s.mat, tc));
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
  }
}

// ------------------------------------------------------------------ composite helpers (operate on a Kit)
/** Oriented beam between two points (bevelled box, length along its local X). */
export function beam(K, mat, a, b, t = 0.14, t2 = t, o = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().normalize());
  const mid = A.clone().add(B).multiplyScalar(0.5);
  K.add(rbox(L, t, t2, { r: Math.min(0.03, t * 0.25), anchor: 'c', uvs: o.uvs ?? 0.9, lvl: o.lvl ?? (t < 0.13 && t2 < 0.13 ? 0 : 1) }), mat, { x: mid.x, y: mid.y, z: mid.z, q, uvj: true });
}
/** Upright post (lathe log) with optional pointed top. */
export function post(K, mat, x, y, z, h, r = 0.1, o = {}) {
  const tipH = o.tip ?? 0, rt = o.rTop ?? r * 0.92;
  const pr = [[0, 0], [r * 0.9, 0], [r, 0.03], [rt, h - tipH - 0.02]];
  if (tipH > 0) { pr.push([rt * 0.98, h - tipH]); pr.push([rt * 0.55, h - tipH * 0.35]); pr.push([0.006, h]); } else { pr.push([rt * 0.9, h]); pr.push([0, h]); }
  K.add(lathe(pr, o.seg ?? 10, { wobble: o.wobble ?? 0.04, bump: o.bump ?? 0.012, uvs: 0.9 }), mat, { x, y, z, rx: o.rx || 0, rz: o.rz || 0, ry: o.ry || 0 });
}

// ---- roofs
function ridgeCap(K, mat, len, y, o = {}) {
  K.add(rbox(len, o.t ?? 0.14, o.w ?? 0.26, { r: 0.06, lvl: 2, anchor: 'c', uvs: 0.9 }), mat, { y });
}
/** Gable roof, ridge along local X, eave level at y=0 (wall top), apex H. Call inside K.at(...) for position/yaw. */
export function gableRoof(K, o) {
  const { L, W, H, over = 0.28, mat, wallMat, capMat, trimMat, rows, lip, tileW, wave, rough, endOver = 0.14, gables = true, fascia = true } = o;
  const sl = H / (W / 2), zE = W / 2 + over, yE = -over * sl, lx = L / 2 + endOver;
  const R = rows ?? Math.max(5, Math.round(Math.hypot(zE, H - yE) / 0.27));
  const po = { rows: R, lip: lip ?? 0.05, tileW, wave, rough };
  const slopes = [
    [[-lx, yE, zE], [lx, yE, zE], [lx, H, 0], [-lx, H, 0]],
    [[lx, yE, -zE], [-lx, yE, -zE], [-lx, H, 0], [lx, H, 0]],
  ];
  if (o.rowMats) {
    // alternating shingle-row materials: one patch per course, row r uses rowMats[r % 2]
    const R = po.rows, V = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
    for (const [A, B, C, Dd] of slopes) for (let r = 0; r < R; r++) {
      const v0 = r / R, v1 = (r + 1) / R;
      K.add(patch(V(A, Dd, v0), V(B, C, v0), V(B, C, v1), V(A, Dd, v1), { ...po, rows: 1 }), o.rowMats[r % 2]);
    }
  } else {
    for (const [A, B, C, Dd] of slopes) K.add(patch(A, B, C, Dd, po), mat);
  }
  ridgeCap(K, capMat || trimMat || mat, L + endOver * 2 + 0.12, H + 0.02, o.ridgeT ? { t: o.ridgeT } : {});
  if (gables && wallMat) for (const s of [1, -1]) {
    const sh = new THREE.Shape(); sh.moveTo(-W / 2, 0); sh.lineTo(W / 2, 0); sh.lineTo(0, H); sh.lineTo(-W / 2, 0);
    const g = extrude(sh, 0.12, 0.012, 4);
    K.add(g, wallMat, { x: s * (L / 2 - 0.02), ry: s * Math.PI / 2 });
  }
  if (fascia && trimMat) {
    for (const s of [1, -1]) {
      beam(K, trimMat, [-lx, yE + 0.05, s * zE], [lx, yE + 0.05, s * zE], 0.1, 0.14);
      for (const e of [1, -1]) beam(K, trimMat, [e * lx, yE + 0.02, s * zE], [e * lx, H + 0.02, 0], 0.1, 0.13);
    }
  }
}
/** Hip roof (ridge along X, length L-W) or pyramid when ridge length 0. */
export function hipRoof(K, o) {
  const { L, W, H, over = 0.25, mat, capMat, trimMat, rows, lip, tileW, ridge } = o;
  const rl = Math.max(0, ridge ?? (L - W)) / 2;
  const sl = H / (Math.min(L, W) / 2), yE = -over * sl, xe = L / 2 + over, ze = W / 2 + over;
  const R = rows ?? Math.max(5, Math.round(Math.hypot(Math.min(xe, ze), H - yE) / 0.27));
  const po = { rows: R, lip: lip ?? 0.05, tileW };
  K.add(patch([-xe, yE, ze], [xe, yE, ze], [rl, H, 0], [-rl, H, 0], po), mat);
  K.add(patch([xe, yE, -ze], [-xe, yE, -ze], [-rl, H, 0], [rl, H, 0], po), mat);
  K.add(patch([xe, yE, ze], [xe, yE, -ze], [rl, H, 0], [rl, H, 0], po), mat);
  K.add(patch([-xe, yE, -ze], [-xe, yE, ze], [-rl, H, 0], [-rl, H, 0], po), mat);
  if (rl > 0.05) ridgeCap(K, capMat || mat, rl * 2 + 0.2, H + 0.02);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) beam(K, capMat || trimMat || mat, [sx * xe, yE + 0.04, sz * ze], [sx * rl, H + 0.03, 0], 0.11, 0.11, { uvs: 1.2 });
  if (trimMat) {
    beam(K, trimMat, [-xe, yE + 0.05, ze], [xe, yE + 0.05, ze], 0.1, 0.14); beam(K, trimMat, [-xe, yE + 0.05, -ze], [xe, yE + 0.05, -ze], 0.1, 0.14);
    beam(K, trimMat, [xe, yE + 0.05, -ze], [xe, yE + 0.05, ze], 0.14, 0.1); beam(K, trimMat, [-xe, yE + 0.05, -ze], [-xe, yE + 0.05, ze], 0.14, 0.1);
  }
}
/** Round tower body with stone courses: lathe with slight batter and bands. */
export function towerBody(K, mat, r, h, o = {}) {
  const seg = o.seg ?? 20, rt = o.rTop ?? r * 0.92, bands = o.bands ?? Math.round(h / 1.1);
  const pr = [[0, 0], [r * 1.12, 0], [r * 1.12, 0.1], [r * 1.05, 0.34, true], [r, 0.42]];
  for (let i = 1; i <= bands; i++) {
    const t = i / bands, rr = r + (rt - r) * t, y = 0.42 + (h - 0.42) * t;
    pr.push([rr, y - 0.05]); pr.push([rr * 1.025, y - 0.03, true]); pr.push([rr * 1.025, y + 0.02]);
  }
  pr.pop(); pr.pop(); pr.push([rt, h]); pr.push([0, h]);
  K.add(lathe(pr, seg, { bump: o.bump ?? 0.012, uvs: 0.4 }), mat, { y: o.y || 0 });
}
/** Crenellated parapet ring (merlons as bevelled blocks) around radius r. */
export function merlonRing(K, mat, r, y, n, w = 0.3, h = 0.34, d = 0.2) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    K.add(rbox(w, h, d, { lvl: 0, uvs: 0.9 }), mat, { x: Math.sin(a) * r, y, z: Math.cos(a) * r, ry: a });
  }
}
export function merlonBox(K, mat, w, d, y, step = 0.5, h = 0.34, t = 0.22) {
  const nx = Math.max(2, Math.round(w / step)), nz = Math.max(2, Math.round(d / step));
  for (let i = 0; i < nx; i += 2) for (const z of [d / 2 - t / 2, -d / 2 + t / 2]) K.add(rbox(step * 0.85, h, t, { lvl: 0, uvs: 0.9 }), mat, { x: -w / 2 + (i + 0.5) * w / nx, y, z });
  for (let i = 1; i < nz - 1; i += 2) for (const x of [w / 2 - t / 2, -w / 2 + t / 2]) K.add(rbox(t, h, step * 0.85, { lvl: 0, uvs: 0.9 }), mat, { x, y, z: -d / 2 + (i + 0.5) * d / nz });
}
// ---- openings
/** Arched door in a stone surround on a wall facing +Z at local origin (wall surface z=0, base y=0). */
export function archDoor(K, m, o = {}) {
  const w = o.w ?? 0.9, h = o.h ?? 1.5, f = o.f ?? 0.12;
  K.add(archRing(w, h, f, 0.2), m.frame, { y: 0, z: 0.03 });
  K.add(extrude(archShape(w, h), 0.08, 0.012, 14), m.door, { z: 0.0, y: 0 });
  // plank gaps: vertical dark grooves
  const n = Math.max(2, Math.round(w / 0.22));
  for (let i = 1; i < n; i++) K.add(rbox(0.014, h - w * 0.28, 0.02, { lvl: 0, anchor: 'b' }), m.dark || m.iron, { x: -w / 2 + w * i / n, y: 0.08, z: 0.062 });
  // iron straps with hinge scrolls and studs
  for (const yy of [h * 0.2, h * 0.55]) {
    K.add(rbox(w * 0.96, 0.085, 0.025, { r: 0.01, anchor: 'c' }), m.iron, { y: yy, z: 0.07 });
    for (const s of [-1, 1]) {
      K.add(lathe([[0, -0.07], [0.04, -0.06], [0.05, 0], [0.035, 0.07], [0, 0.08]], 8, { uvs: 0.9 }).rotateZ(Math.PI / 2), m.iron, { x: s * (w / 2 - 0.02), y: yy, z: 0.075, s: [1, 1, 0.5] });
    }
    for (let i = 0; i < 5; i++) K.add(lathe([[0, 0], [0.022, 0], [0.02, 0.012], [0.01, 0.022], [0, 0.024]], 6, { uvs: 0.9 }).rotateX(Math.PI / 2), m.iron, { x: -w * 0.34 + i * w * 0.17, y: yy, z: 0.085 });
  }
  // ring handle
  for (const s of [-1, 1]) K.add(new THREE.TorusGeometry(0.06, 0.012, 6, 14), m.iron, { x: s * 0.1, y: h * 0.42, z: 0.09 });
  // keystone
  K.add(rbox(0.2, 0.22, 0.24, { r: 0.025 }), m.frame2 || m.frame, { y: h + f * 0.55, z: 0.04 });
  // threshold
  K.add(rbox(w + 2 * f + 0.2, 0.08, 0.35, { r: 0.025 }), m.frame, { y: 0, z: 0.1 });
}
/** Window with stone frame, glowing glass, mullions and sill. Wall faces +Z. */
export function arcWindow(K, m, o = {}) {
  const w = o.w ?? 0.34, h = o.h ?? 0.7, f = o.f ?? 0.07;
  K.add(archRing(w, h, f, 0.14, 0), m.frame, { z: 0.02 });
  const glass = extrude(archShape(w, h), 0.04, 0, 12);
  K.add(glass, m.glow, { z: 0.0, wear: 0 });
  K.add(rbox(0.025, h - 0.05, 0.04, { lvl: 0, anchor: 'b' }), m.iron || m.frame, { y: 0.02, z: 0.03 });
  K.add(rbox(w, 0.025, 0.04, { lvl: 0, anchor: 'c' }), m.iron || m.frame, { y: h * 0.45, z: 0.03 });
  K.add(rbox(w + 2 * f + 0.1, 0.06, 0.2, { r: 0.015 }), m.frame, { y: -0.05, z: 0.08 });
  if (o.shutters) for (const s of [-1, 1]) K.add(rbox(w * 0.5, h * 0.9, 0.04, { r: 0.01, uvs: 0.9 }), m.wood, { x: s * (w / 2 + f + w * 0.28), y: 0.02, z: 0.06 });
}
export function rectWindow(K, m, o = {}) {
  const w = o.w ?? 0.5, h = o.h ?? 0.45, f = o.f ?? 0.06;
  K.add(rbox(w + 2 * f, h + 2 * f, 0.1, { r: 0.02, anchor: 'c', uvs: 0.9 }), m.frame, { y: h / 2, z: 0.02 });
  K.add(rbox(w, h, 0.04, { lvl: 0, anchor: 'c' }), m.glow, { y: h / 2, z: 0.07, wear: 0 });
  K.add(rbox(0.03, h, 0.05, { lvl: 0, anchor: 'c' }), m.frame, { y: h / 2, z: 0.08 });
  K.add(rbox(w, 0.03, 0.05, { lvl: 0, anchor: 'c' }), m.frame, { y: h / 2, z: 0.08 });
  K.add(rbox(w + 2 * f + 0.12, 0.05, 0.16, { r: 0.012 }), m.frame, { y: -0.03, z: 0.08 });
  if (o.shutters) for (const s of [-1, 1]) K.add(rbox(w * 0.5, h + 0.04, 0.035, { r: 0.008, uvs: 0.9 }), m.wood, { x: s * (w / 2 + f + w * 0.26), y: h / 2, z: 0.07 });
}
/** Narrow arrow slit. */
export function slit(K, mat, h = 0.5, w = 0.07) {
  K.add(extrude(archShape(w, h), 0.06, 0, 6), mat, { z: 0.0 });
}
// ---- cloth
/** Cloth grid; fn(u,v) -> [x,y,z]. Double-sided material expected. */
export function clothGrid(cols, rows, fn, uvs = 0.8) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i / cols, v = j / rows, p = fn(u, v); pos.push(p[0], p[1], p[2]); uv.push(p[0] * uvs + p[2] * uvs * 0.3 + 0.0, p[1] * uvs);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** Hanging banner in the XY plane (local), top edge at y=0, front toward +Z: rod, cloth with folds, trim, swallow tail. */
export function banner(K, m, o = {}) {
  const w = o.w ?? 0.8, h = o.h ?? 1.5, amp = o.amp ?? 0.05, ph = o.phase ?? 0, notch = o.notch ?? 0.16, freq = o.freq ?? 2.5;
  const fold = (u, v) => amp * Math.sin(u * Math.PI * 2 * freq + ph + v * 1.3) * (0.15 + 0.85 * v) + 0.015 * Math.sin(v * 9 + u * 3);
  const len = (u) => h * (1 - notch * (1 - Math.abs(2 * u - 1)));
  const pt = (u, v, off = 0) => [(u - 0.5) * w, -len(u) * v - 0.04, fold(u, v) + off];
  K.add(clothGrid(10, 10, (u, v) => pt(u, v)), o.cloth || m.team, { uvj: false });
  if (m.gold) {
    K.add(clothGrid(10, 1, (u, v) => { const p = pt(u, v * 0.08, 0.012); return p; }), m.gold, { uvj: false, wear: 0.2 });
    K.add(clothGrid(2, 6, (u, v) => { const uu = 0.43 + u * 0.14, p = pt(uu, 0.2 + v * 0.45, 0.014); return p; }), m.gold, { uvj: false, wear: 0.2 });
    K.add(clothGrid(6, 2, (u, v) => { const uu = 0.5 + (u - 0.5) * 0.5 - 0 , p = pt(uu, 0.5 + v * 0.05, 0.014); return p; }), m.gold, { uvj: false, wear: 0.2 });
  }
  K.add(lathe([[0, -0.01], [0.022, -0.01], [0.022, 0.0], [0.02, w + 0.2], [0, w + 0.2]], 8, { uvs: 0.9 }).rotateZ(Math.PI / 2).translate((w + 0.2) / 2, 0, 0), m.wood, { y: 0.0, wear: 0.4 });
  for (const s of [-1, 1]) K.add(lathe([[0, 0], [0.04, 0.0], [0.04, 0.02], [0.02, 0.05], [0.0, 0.08]], 8, { uvs: 0.9 }).rotateZ(-s * Math.PI / 2), m.goldM || m.gold || m.wood, { x: s * (w / 2 + 0.1), wear: 0 });
}
/** Teardrop flame in glow material (no shadow cost; tiny). */
export function flame(K, mat, x, y, z, s = 1, matHot) {
  K.add(lathe([[0, 0], [0.09, 0.03], [0.11, 0.1], [0.08, 0.22], [0.04, 0.34], [0.0, 0.46]], 10, { uvs: 0.9, wobble: 0.08 }), mat, { x, y, z, s, wear: 0 });
  if (matHot) K.add(lathe([[0, 0], [0.05, 0.03], [0.06, 0.09], [0.035, 0.2], [0, 0.3]], 8, { uvs: 0.9 }), matHot, { x, y, z, s, wear: 0 });
}
/** Small skull: cranium, brow, cheeks, jaw, glowing sockets. Faces +Z. */
export function skull(K, bone, glow, x, y, z, ry = 0, s = 1, o = {}) {
  K.at({ x, y, z, ry, s }, () => {
    K.add(blob(0.12, { detail: 2, amp: 0.05, freq: 2, squash: [0.95, 1.0, 1.05], seed: 3 }), bone, { y: 0.02 });
    K.add(rbox(0.12, 0.06, 0.1, { r: 0.025, lvl: 2, anchor: 'c', uvs: 2 }), bone, { y: -0.08, z: 0.045 });
    for (const sx of [-1, 1]) {
      K.add(lathe([[0, 0], [0.04, 0], [0.035, 0.02], [0, 0.03]], 8, { uvs: 2 }).rotateX(Math.PI / 2), o.socket || glow, { x: sx * 0.05, y: 0.015, z: 0.105, wear: 0 });
      K.add(rbox(0.075, 0.018, 0.03, { r: 0.008, anchor: 'c', uvs: 2 }), bone, { x: sx * 0.05, y: 0.055, z: 0.105 });
    }
    K.add(rbox(0.02, 0.04, 0.03, { r: 0.008, anchor: 'c', uvs: 2 }), o.socket || glow, { y: -0.03, z: 0.12, wear: 0 });
    if (o.horns) for (const sx of [-1, 1]) K.add(lathe([[0.03, 0], [0.025, 0.1], [0, 0.2]], 6, { uvs: 2 }), bone, { x: sx * 0.1, y: 0.08, rz: -sx * 0.9 });
  });
}
/** Straight bone with knobbed ends along local +Y, base at y=0. */
export function boneGeo(len, r = 0.03, seg = 8) {
  const k = r * 1.7;
  return lathe([[0, 0], [k * 0.7, 0.0], [k, k * 0.8], [r * 1.2, k * 1.8], [r, len * 0.5], [r * 1.2, len - k * 1.8], [k, len - k * 0.8], [k * 0.7, len], [0, len]], seg, { uvs: 1.2 });
}
/** Smooth gem-ish blob for gold nuggets/crystals. */
export function crystal(r, h, seg = 6) {
  return lathe([[0, -r * 0.8], [r * 0.7, -r * 0.2, true], [r, 0.0], [r * 0.85, h * 0.55, true], [0.0, h]], seg, { uvs: 1.5 });
}
/** Barrel, crate, sack helpers */
export function barrel(K, wood, iron, x, y, z, s = 1) {
  K.add(lathe([[0, 0], [0.2, 0], [0.24, 0.1], [0.28, 0.3], [0.24, 0.55], [0.2, 0.6], [0, 0.6]], 14, { uvs: 1.4 }), wood, { x, y, z, s });
  for (const yy of [0.12, 0.48]) K.add(new THREE.TorusGeometry(0.255 - Math.abs(yy - 0.3) * 0.22, 0.012, 5, 16).rotateX(Math.PI / 2), iron, { x, y: y + yy * s, z, s });
}
export function lantern(K, iron, glowM, x, y, z, s = 1) {
  K.at({ x, y, z, s }, () => {
    K.add(lathe([[0, 0], [0.06, 0], [0.06, 0.02], [0.05, 0.03], [0, 0.03]], 8, { uvs: 2 }), iron);
    K.add(lathe([[0.04, 0.03], [0.05, 0.1], [0.04, 0.17]], 8, { uvs: 2 }), glowM, { wear: 0 });
    K.add(lathe([[0.075, 0.17], [0.06, 0.2], [0.0, 0.26]], 8, { uvs: 2 }), iron);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; K.add(rbox(0.012, 0.15, 0.012, { lvl: 0, anchor: 'b' }), iron, { x: Math.sin(a) * 0.05, y: 0.03, z: Math.cos(a) * 0.05 }); }
  });
}
export function stoneSteps(K, mat, w, n, rise = 0.12, run = 0.28, x = 0, y = 0, z = 0) {
  for (let i = 0; i < n; i++) K.add(rbox(w - i * 0.06, rise * (n - i), run + 0.04, { r: 0.025, bump: 0.008, sub: 0.5, anchor: 'b' }), mat, { x, y, z: z + i * run });
}
