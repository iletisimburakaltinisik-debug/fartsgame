// Vertex-clustering mesh simplifier (Node-safe, no dependencies) used for far LODs of instanced props (trees).
// The model loader only provides far LODs for units; GLB trees are ~2600 triangles each, so the game builds its own.
import * as THREE from 'three';

/** Returns an indexed copy of `geo` with roughly <= `target` triangles (position, normal, color, uv are averaged per cell). */
export function simplifyGeometry(geo, target) {
  const pos = geo.attributes.position, idx = geo.index, nor = geo.attributes.normal, col = geo.attributes.color, uv = geo.attributes.uv;
  const triCount = (idx ? idx.count : pos.count) / 3;
  if (triCount <= target) return geo;
  geo.computeBoundingBox();
  const bb = geo.boundingBox, size = new THREE.Vector3().subVectors(bb.max, bb.min), maxD = Math.max(size.x, size.y, size.z, 1e-3);
  const ind = (i) => (idx ? idx.getX(i) : i);
  let best = null;
  for (let G = 4; G <= 64; G = Math.ceil(G * 1.25)) {
    const cs = maxD / G, map = new Map(), cl = [];
    const cellOf = new Int32Array(pos.count);
    for (let v = 0; v < pos.count; v++) {
      const k = Math.floor((pos.getX(v) - bb.min.x) / cs) + ',' + Math.floor((pos.getY(v) - bb.min.y) / cs) + ',' + Math.floor((pos.getZ(v) - bb.min.z) / cs);
      let c = map.get(k);
      if (c === undefined) { c = cl.length; map.set(k, c); cl.push({ n: 0, p: [0, 0, 0], nr: [0, 0, 0], c: [0, 0, 0], u: [0, 0] }); }
      cellOf[v] = c; const o = cl[c]; o.n++;
      o.p[0] += pos.getX(v); o.p[1] += pos.getY(v); o.p[2] += pos.getZ(v);
      if (nor) { o.nr[0] += nor.getX(v); o.nr[1] += nor.getY(v); o.nr[2] += nor.getZ(v); }
      if (col) { o.c[0] += col.getX(v); o.c[1] += col.getY(v); o.c[2] += col.getZ(v); }
      if (uv) { o.u[0] += uv.getX(v); o.u[1] += uv.getY(v); }
    }
    const tris = [];
    for (let t = 0; t < triCount; t++) {
      const a = cellOf[ind(t * 3)], b = cellOf[ind(t * 3 + 1)], c = cellOf[ind(t * 3 + 2)];
      if (a !== b && b !== c && a !== c) tris.push(a, b, c);
    }
    best = { cl, tris };
    if (tris.length / 3 <= target) break;
  }
  const { cl, tris } = best;
  const used = new Map(), remap = [];
  for (const c of tris) if (!used.has(c)) { used.set(c, used.size); remap.push(c); }
  const n = remap.length, P = new Float32Array(n * 3), N = nor ? new Float32Array(n * 3) : null, C = col ? new Float32Array(n * col.itemSize) : null, U = uv ? new Float32Array(n * 2) : null;
  remap.forEach((ci, i) => {
    const o = cl[ci], s = 1 / o.n;
    P[i * 3] = o.p[0] * s; P[i * 3 + 1] = o.p[1] * s; P[i * 3 + 2] = o.p[2] * s;
    if (N) { const l = Math.hypot(...o.nr) || 1; N[i * 3] = o.nr[0] / l; N[i * 3 + 1] = o.nr[1] / l; N[i * 3 + 2] = o.nr[2] / l; }
    if (C) { C[i * col.itemSize] = o.c[0] * s; C[i * col.itemSize + 1] = o.c[1] * s; C[i * col.itemSize + 2] = o.c[2] * s; if (col.itemSize === 4) C[i * 4 + 3] = 1; }
    if (U) { U[i * 2] = o.u[0] * s; U[i * 2 + 1] = o.u[1] * s; }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  if (N) g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  if (C) g.setAttribute('color', new THREE.BufferAttribute(C, col.itemSize));
  if (U) g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setIndex(tris.map((c) => used.get(c)));
  g.computeBoundingSphere(); g.userData.shared = true;
  return g;
}
