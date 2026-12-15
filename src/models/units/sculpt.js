// Geometry sculpting toolkit for the Phase 6 smooth characters (modeler A).
// Node-safe. Every function returns/edits a THREE.BufferGeometry with position, normal, uv, color.
// All shapes are authored in REST pose in rig-root space (metres), then skinned by Kit (body.js).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export { RoundedBoxGeometry };
/** Global detail knobs (near = default for the game, far = LOD). Read by every primitive below. */
export const DET = { radial: 0.68, step: 1.7, seg: 0.75, far: false };
export function setDetail(level) {
  if (level === 'far') Object.assign(DET, { radial: 0.4, step: 7, seg: 0.35, far: true });
  else Object.assign(DET, { radial: 0.68, step: 1.7, seg: 0.75, far: false });
}
const dseg = (n, min) => Math.max(min, Math.round(n * DET.seg));
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const sm01 = (x) => { const c = x < 0 ? 0 : x > 1 ? 1 : x; return c * c * (3 - 2 * c); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Seeded RNG. */
export function rng(seed) {
  let a = seed | 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Smooth 1D curve through [t, v] control points (cubic Hermite, Catmull-Rom tangents), clamped at the ends. */
export function curve(pts) {
  const n = pts.length;
  return (t) => {
    if (t <= pts[0][0]) return pts[0][1];
    if (t >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 1; while (pts[i][0] < t) i++;
    const [t0, v0] = pts[i - 1], [t1, v1] = pts[i], h = t1 - t0, u = (t - t0) / h;
    const m0 = i >= 2 ? (v1 - pts[i - 2][1]) / (t1 - pts[i - 2][0]) : (v1 - v0) / h;
    const m1 = i < n - 1 ? (pts[i + 1][1] - v0) / (pts[i + 1][0] - t0) : (v1 - v0) / h;
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * h * m1;
  };
}

// ---------------------------------------------------------------------------
// Normals / colours / attribute hygiene
// ---------------------------------------------------------------------------
/** Area-weighted normals welded by position (no seams at UV/ring seams). */
export function smoothNormals(geo) {
  const pos = geo.attributes.position, idx = geo.index, n = pos.count;
  const key = new Map(); const grp = new Int32Array(n); let g = 0;
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    let id = key.get(k); if (id === undefined) { id = g++; key.set(k, id); } grp[i] = id;
  }
  const acc = new Float32Array(g * 3);
  const tri = idx ? idx.count / 3 : Math.floor(n / 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let f = 0; f < tri; f++) {
    const i0 = idx ? idx.getX(f * 3) : f * 3, i1 = idx ? idx.getX(f * 3 + 1) : f * 3 + 1, i2 = idx ? idx.getX(f * 3 + 2) : f * 3 + 2;
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
    b.sub(a); c.sub(a); b.cross(c);
    for (const i of [i0, i1, i2]) { const o = grp[i] * 3; acc[o] += b.x; acc[o + 1] += b.y; acc[o + 2] += b.z; }
  }
  const nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const o = grp[i] * 3; let x = acc[o], y = acc[o + 1], z = acc[o + 2];
    const l = Math.hypot(x, y, z) || 1; nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return geo;
}

/** Fill the colour attribute with one colour (hex). */
export function paint(geo, hex) {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
/** Make sure a geometry has position/normal/uv/color and an index (so it can be merged). */
export function prepare(geo, hex) {
  if (!geo.attributes.normal) smoothNormals(geo);
  const n = geo.attributes.position.count;
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (hex !== undefined || !geo.attributes.color) paint(geo, hex ?? 0xffffff);
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight'].includes(k)) geo.deleteAttribute(k);
  if (!geo.index) { const ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; geo.setIndex(new THREE.BufferAttribute(ix, 1)); }
  return geo;
}
/** Merge prepared geometries (same attribute set) into one. */
export function mergeGeos(list) {
  const names = ['position', 'normal', 'uv', 'color'];
  if (list[0].attributes.skinIndex) names.push('skinIndex', 'skinWeight');
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const out = new THREE.BufferGeometry();
  for (const nm of names) {
    const src = list[0].attributes[nm]; const sz = src.itemSize;
    const arr = new (src.array.constructor)(nv * sz); let o = 0;
    for (const g of list) { arr.set(g.attributes[nm].array, o); o += g.attributes[nm].array.length; }
    out.setAttribute(nm, new THREE.BufferAttribute(arr, sz));
  }
  const ix = new Uint32Array(ni); let io = 0, vo = 0;
  for (const g of list) { const a = g.index.array; for (let i = 0; i < a.length; i++) ix[io + i] = a[i] + vo; io += a.length; vo += g.attributes.position.count; }
  out.setIndex(new THREE.BufferAttribute(ix, 1));
  return out;
}
/** Triangles whose centroid satisfies pred(x,y,z) -> new compact geometry (attributes copied). */
export function subsetTris(geo, pred) {
  const pos = geo.attributes.position, idx = geo.index;
  const keep = []; const remap = new Map(); const order = [];
  const tri = idx.count / 3;
  for (let f = 0; f < tri; f++) {
    const a = idx.getX(f * 3), b = idx.getX(f * 3 + 1), c = idx.getX(f * 3 + 2);
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3, cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    if (!pred(cx, cy, cz)) continue;
    for (const v of [a, b, c]) { if (!remap.has(v)) { remap.set(v, order.length); order.push(v); } keep.push(remap.get(v)); }
  }
  const out = new THREE.BufferGeometry();
  for (const nm of ['position', 'normal', 'uv', 'color']) {
    const src = geo.attributes[nm]; if (!src) continue; const sz = src.itemSize; const arr = new Float32Array(order.length * sz);
    order.forEach((v, i) => { for (let k = 0; k < sz; k++) arr[i * sz + k] = src.array[v * sz + k]; });
    out.setAttribute(nm, new THREE.BufferAttribute(arr, sz));
  }
  out.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1));
  return out;
}

// ---------------------------------------------------------------------------
// Transforms
// ---------------------------------------------------------------------------
/** Apply translate/rotate(euler xyz)/scale to a geometry (returns it). */
export function xf(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, order = 'XYZ' } = {}) {
  const m = new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], order)),
    Array.isArray(scale) ? V(...scale) : V(scale, scale, scale));
  geo.applyMatrix4(m);
  return geo;
}
/** Mirror in X (flip winding). */
export function mirrorX(geo) {
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i));
  const n = geo.attributes.normal; if (n) for (let i = 0; i < n.count; i++) n.setX(i, -n.getX(i));
  const ix = geo.index; if (ix) for (let i = 0; i < ix.count; i += 3) { const b = ix.getX(i + 1), c = ix.getX(i + 2); ix.setX(i + 1, c); ix.setX(i + 2, b); }
  return geo;
}
/** Rotate geometry about a pivot. */
export function rotAbout(geo, pivot, rot, order = 'XYZ') {
  const m = new THREE.Matrix4().makeTranslation(pivot[0], pivot[1], pivot[2])
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], order)))
    .multiply(new THREE.Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]));
  geo.applyMatrix4(m); return geo;
}

// ---------------------------------------------------------------------------
// Sculpting: push/pull vertices along their normal with a smooth blob; optional vertex colour.
// op: { c:[x,y,z], r:[rx,ry,rz] | n, k (metres, + = out), dir?:[x,y,z] (override normal), col?:hex, colAmt?:0..1, mirror?:bool }
// ---------------------------------------------------------------------------
export function sculpt(geo, ops) {
  if (!geo.attributes.normal) smoothNormals(geo);
  if (!geo.attributes.color) paint(geo, 0xffffff);
  const pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color, n = pos.count;
  const list = [];
  for (const o of ops) {
    const r = typeof o.r === 'number' ? [o.r, o.r, o.r] : o.r;
    list.push({ ...o, r });
    if (o.mirror) list.push({ ...o, r, c: [-o.c[0], o.c[1], o.c[2]], dir: o.dir ? [-o.dir[0], o.dir[1], o.dir[2]] : undefined });
  }
  const tmp = new THREE.Color();
  for (const o of list) {
    const [cx, cy, cz] = o.c, [rx, ry, rz] = o.r;
    const dc = o.col !== undefined ? new THREE.Color(o.col) : null;
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz;
      const q = dx * dx + dy * dy + dz * dz; if (q >= 1) continue;
      const w = (1 - q) * (1 - q);
      if (o.k) {
        let nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
        if (o.dir) { nx = o.dir[0]; ny = o.dir[1]; nz = o.dir[2]; }
        pos.setXYZ(i, x + nx * o.k * w, y + ny * o.k * w, z + nz * o.k * w);
      }
      if (dc) { const a = w * (o.colAmt ?? 1); tmp.setRGB(col.getX(i), col.getY(i), col.getZ(i)).lerp(dc, a); col.setXYZ(i, tmp.r, tmp.g, tmp.b); }
    }
  }
  smoothNormals(geo);
  return geo;
}
/** Seeded surface noise (lumps, folds, warts): displaces along normals by amp * value-noise(freq). */
export function lumpy(geo, { amp = 0.01, freq = 18, seed = 1, band = null } = {}) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const r = rng(seed); const ph = [r() * 6, r() * 6, r() * 6, r() * 6, r() * 6, r() * 6];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (band && !band(x, y, z)) continue;
    const v = Math.sin(x * freq + ph[0]) * Math.sin(y * freq * 0.9 + ph[1]) + Math.sin(z * freq * 1.1 + ph[2]) * Math.sin(x * freq * 0.7 + ph[3]) + Math.sin((y + z) * freq * 0.8 + ph[4]) * 0.6;
    const d = v * amp * 0.4;
    pos.setXYZ(i, x + nor.getX(i) * d, y + nor.getY(i) * d, z + nor.getZ(i) * d);
  }
  return smoothNormals(geo);
}

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------
/** Ellipsoid centred at c with radii r (smooth, uv'd). */
export function ellipsoid(c, r, { w = 16, h = 10, theta, phi } = {}) {
  const g = new THREE.SphereGeometry(1, dseg(w, 6), dseg(h, 4), 0, Math.PI * 2, theta?.[0] ?? 0, theta?.[1] ?? Math.PI);
  if (phi) g.rotateY(phi);
  g.scale(r[0], r[1], r[2]); g.translate(c[0], c[1], c[2]);
  return smoothNormals(g);
}
/** Sphere cap (like a dome) opening down -Y, radii r, centre c; angle = polar extent (rad). */
export function dome(c, r, angle = Math.PI / 2, { w = 24, h = 10 } = {}) {
  return ellipsoid(c, r, { w, h, theta: [0, angle] });
}
/** Bevelled box (rounded edges), centred at c. */
export function bbox(c, size, radius = 0.01, seg = 2) {
  if (Math.max(size[0], size[1], size[2]) < 0.075) seg = 1;
  const r = Math.min(radius, Math.min(size[0], size[1], size[2]) * 0.49);
  const g = new RoundedBoxGeometry(size[0], size[1], size[2], DET.far ? 1 : seg, r);
  g.translate(c[0], c[1], c[2]);
  return smoothNormals(g);
}
/** Lathe about +Y through the origin. profile: [[radius, y], ...] bottom -> top. */
export function lathe(profile, seg = 24, { phiStart = 0, phiLength = Math.PI * 2 } = {}) {
  const g = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), dseg(seg, 8), phiStart, phiLength);
  return smoothNormals(g);
}
/** Cone/cylinder-like tapered shape (smooth, capped) along +Y from y=0..h at origin. */
export function taper(rBot, rTop, h, seg = 16, rings = 4) {
  const prof = [[0, 0]];
  for (let i = 0; i <= rings; i++) { const t = i / rings; prof.push([lerp(rBot, rTop, t), h * t]); }
  prof.push([0, h]);
  return lathe(prof, seg);
}

/**
 * tube(points, prof, opts) -> sweep a (possibly elliptical, off-centre) cross-section along a polyline.
 *   points  [[x,y,z], ...] (or Vector3)
 *   prof    (t in 0..1 along the path) -> r | [rx, rz, cx = 0, cz = 0]   rx along `ref`, rz along `fwd`
 *   opts    radial (20), step (0.03 m between rings), capA/capB 'sphere' | 'rim' | 'flat' | 'none',
 *           capRings (6), capKA/capKB (cap depth scale, 1 = hemisphere), thick (rim thickness), ref [1,0,0], fwd [0,0,1], vRep
 */
export function tube(points, prof, o = {}) {
  const radial = Math.max(DET.far ? 5 : 6, Math.round((o.radial ?? 20) * DET.radial)), step = (o.step ?? 0.03) * DET.step, capN = DET.far ? 2 : (o.capRings ?? 3), thick = o.thick ?? 0.012;
  const P = points.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + P[i].distanceTo(P[i - 1]));
  const L = Math.max(1e-6, cum[cum.length - 1]);
  const segAt = (s) => { let i = 1; while (i < P.length - 1 && cum[i] < s) i++; return i; };
  const tanAt = (s) => { const i = segAt(s); return P[i].clone().sub(P[i - 1]).normalize(); };
  const posAt = (s) => { const i = segAt(s); const u = clamp((s - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]), 0, 1); return P[i - 1].clone().lerp(P[i], u); };
  const ev = (t) => { const v = prof(clamp(t, 0, 1)); return Array.isArray(v) ? [v[0], v[1] ?? v[0], v[2] ?? 0, v[3] ?? 0] : [v, v, 0, 0]; };
  const ref = V(...(o.ref ?? [1, 0, 0])), fwd = V(...(o.fwd ?? [0, 0, 1]));
  const ca = o.capA ?? 'sphere', cb = o.capB ?? 'sphere';
  const rings = [];
  const capRings = (type, sc, sgn) => {
    const out = []; const r0 = ev(sc / L); const rr = Math.max(r0[0], r0[1]);
    if (type === 'sphere') for (let i = 1; i <= capN; i++) { const ph = (i / capN) * Math.PI / 2; out.push({ sc, ext: sgn * rr * Math.sin(ph) * (sgn < 0 ? (o.capKA ?? 1) : (o.capKB ?? 1)), f: Math.cos(ph), dr: 0 }); }
    else if (type === 'rim') { for (let i = 1; i <= 2; i++) { const ph = (i / 2) * Math.PI / 2; out.push({ sc, ext: sgn * thick * 0.6 * Math.sin(ph), f: 1, dr: -thick * (1 - Math.cos(ph)) }); } out.push({ sc, ext: sgn * thick * 0.6, f: 0, dr: 0 }); }
    else if (type === 'flat') out.push({ sc, ext: 0, f: 0, dr: 0 });
    return sgn < 0 ? out.reverse() : out;
  };
  rings.push(...capRings(ca, 0, -1));
  const n = Math.max(1, Math.ceil(L / step));
  for (let i = 0; i <= n; i++) rings.push({ sc: (i / n) * L, ext: 0, f: 1, dr: 0 });
  rings.push(...capRings(cb, L, 1));
  const pos = [], uv = [], idx = [];
  let hand = null;
  rings.forEach((rg, ri) => {
    const T = tanAt(rg.sc), c = posAt(rg.sc).addScaledVector(T, rg.ext);
    const e1 = ref.clone().addScaledVector(T, -ref.dot(T)); if (e1.lengthSq() < 1e-8) e1.set(1, 0, 0).addScaledVector(T, -T.x); e1.normalize();
    let e2 = fwd.clone().addScaledVector(T, -fwd.dot(T)).addScaledVector(e1, -fwd.dot(e1));
    if (e2.lengthSq() < 1e-8) e2 = new THREE.Vector3().crossVectors(T, e1); e2.normalize();
    if (hand === null) hand = new THREE.Vector3().crossVectors(e1, e2).dot(T) >= 0 ? 1 : -1;
    const [rx, rz, cx, cz] = ev(rg.sc / L);
    const ax = Math.max(0, rx * rg.f + rg.dr), az = Math.max(0, rz * rg.f + rg.dr);
    for (let k = 0; k <= radial; k++) {
      const th = (k / radial) * Math.PI * 2, co = Math.cos(th) * ax + cx, si = Math.sin(th) * az + cz;
      pos.push(c.x + e1.x * co + e2.x * si, c.y + e1.y * co + e2.y * si, c.z + e1.z * co + e2.z * si);
      uv.push((k / radial) * (o.uRep ?? 1), (rg.sc + rg.ext) / 0.6 * (o.vRep ?? 1));
    }
    if (ri > 0) for (let k = 0; k < radial; k++) {
      const a = (ri - 1) * (radial + 1) + k, b = ri * (radial + 1) + k, cc = a + 1, d = b + 1;
      if (hand > 0) idx.push(a, cc, b, cc, d, b); else idx.push(a, b, cc, cc, b, d);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return smoothNormals(g);
}

/** Capsule from a to b with radius profile r(t) (number or fn). */
export function capsule(a, b, r, o = {}) {
  const f = typeof r === 'function' ? r : () => r;
  return tube([a, b], f, { radial: 12, step: 0.04, capRings: 4, ...o });
}

/**
 * grid(nx, ny, fn(u, v) -> [x, y, z], opts) -> a smooth double-sided-ready sheet (u across, v down) for cloth.
 * thick > 0 makes a closed slab (front + back sheet offset along the normal + edge strips) - not needed when the
 * cloth material is double sided, which is the default for the 'cloth' buckets.
 */
export function grid(nx, ny, fn, { uvRep = [1, 1] } = {}) {
  nx = Math.max(2, Math.round(nx * Math.sqrt(DET.seg))); ny = Math.max(1, Math.round(ny * (DET.far ? 0.5 : 0.85)));
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx, v = j / ny; const p = fn(u, v);
    pos.push(p[0], p[1], p[2]); uv.push(u * uvRep[0], v * uvRep[1]);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return smoothNormals(g);
}
