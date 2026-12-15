// Cached primitive geometry helpers + a tiny "put a mesh in a group" helper.
import * as THREE from 'three';

const cache = new Map();
function cached(key, fn) {
  let g = cache.get(key);
  if (!g) { g = fn(); g.userData.shared = true; cache.set(key, g); }
  return g;
}
// anchor: 'c' centre, 'b' bottom at y=0 (grows up), 't' top at y=0 (hangs down)
function anchorY(g, h, anchor) {
  if (anchor === 'b') g.translate(0, h / 2, 0);
  else if (anchor === 't') g.translate(0, -h / 2, 0);
  return g;
}
const n = (v) => Math.round(v * 1000) / 1000;

export function box(w, h, d, anchor = 'c') {
  return cached(`box${n(w)},${n(h)},${n(d)}${anchor}`, () => anchorY(new THREE.BoxGeometry(w, h, d), h, anchor));
}
export function cyl(rTop, rBot, h, seg = 6, anchor = 'c') {
  return cached(`cyl${n(rTop)},${n(rBot)},${n(h)},${seg}${anchor}`, () => anchorY(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1), h, anchor));
}
export function cone(r, h, seg = 6, anchor = 'b') {
  return cached(`cone${n(r)},${n(h)},${seg}${anchor}`, () => anchorY(new THREE.ConeGeometry(r, h, seg, 1), h, anchor));
}
/** Square pyramid whose base is w wide (axis-aligned). */
export function pyramid(w, h, d = w, anchor = 'b') {
  return cached(`pyr${n(w)},${n(h)},${n(d)}${anchor}`, () => {
    const g = new THREE.ConeGeometry(0.5 * Math.SQRT2, 1, 4, 1);
    g.rotateY(Math.PI / 4); g.scale(w, h, d);
    return anchorY(g, h, anchor);
  });
}
export function sphere(r, ws = 6, hs = 4) {
  return cached(`sph${n(r)},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
}
export function ico(r, detail = 0) {
  return cached(`ico${n(r)},${detail}`, () => new THREE.IcosahedronGeometry(r, detail));
}
export function torus(r, tube, rs = 5, ts = 10, arc = Math.PI * 2) {
  return cached(`tor${n(r)},${n(tube)},${rs},${ts},${n(arc)}`, () => new THREE.TorusGeometry(r, tube, rs, ts, arc));
}
/** Cylinder/cone lying along Z (for projectiles), centred. */
export function zcyl(rFront, rBack, len, seg = 5) {
  return cached(`zcyl${n(rFront)},${n(rBack)},${n(len)},${seg}`, () => {
    const g = new THREE.CylinderGeometry(rFront, rBack, len, seg, 1);
    g.rotateX(Math.PI / 2); // +Y -> +Z
    return g;
  });
}
/** Gable roof: ridge along X, width (z) w, height h, length (x) l; base at y=0. */
export function gable(l, h, w, anchor = 'b') {
  return cached(`gab${n(l)},${n(h)},${n(w)}${anchor}`, () => {
    const x = l / 2, z = w / 2;
    const p = [
      [-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], [-x, h, 0], [x, h, 0],
    ];
    const tris = [
      [0, 4, 5], [0, 5, 1],          // back slope
      [3, 2, 5], [3, 5, 4],          // front slope
      [0, 3, 4], [1, 5, 2],          // gable ends
      [0, 1, 2], [0, 2, 3],          // bottom
    ];
    const pos = [];
    for (const t of tris) for (const i of t) pos.push(...p[i]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    if (anchor === 'c') g.translate(0, -h / 2, 0);
    return g;
  });
}
/** Lumpy rock: icosahedron with seeded vertex jitter and flattened base. */
export function rock(r, seed, detail = 1) {
  return cached(`rock${n(r)},${seed},${detail}`, () => {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const p = g.attributes.position;
    let s = (seed * 9301 + 49297) % 233280;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const map = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = `${n(p.getX(i))},${n(p.getY(i))},${n(p.getZ(i))}`;
      let f = map.get(k);
      if (!f) { f = 0.75 + rnd() * 0.5; map.set(k, f); }
      let y = p.getY(i) * f * 0.8;
      if (y < -r * 0.3) y = -r * 0.3;
      p.setXYZ(i, p.getX(i) * f, y, p.getZ(i) * f);
    }
    g.translate(0, r * 0.3, 0);
    g.computeVertexNormals();
    return g;
  });
}
/** Tapered limb hanging from y=0 down by len. */
export function limb(rTop, rBot, len, seg = 6) {
  return cyl(rTop, rBot, len, seg, 't');
}

/** Add a mesh to `parent`. rot/scale optional arrays. Returns the mesh. */
export function put(parent, geo, mat, x = 0, y = 0, z = 0, rot = null, scale = null, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = shadow;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}
export function group(parent, x = 0, y = 0, z = 0, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z); g.rotation.y = ry;
  if (parent) parent.add(g);
  return g;
}

/** Upper hemisphere (open at the bottom), base at y=0. */
export function dome(r, ws = 8, hs = 4) {
  return cached(`dome${n(r)},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, Math.PI / 2));
}

/** Like put() but Euler order YXZ: yaw first, then tilt about the yawed local X (for leaning slats). */
export function putY(parent, geo, mat, x, y, z, ry = 0, rx = 0, scale = null, shadow = true) {
  const m = put(parent, geo, mat, x, y, z, null, scale, shadow);
  m.rotation.order = 'YXZ'; m.rotation.set(rx, ry, 0);
  return m;
}

/** Flat ring / disc in the XY plane (rotate -PI/2 about X to lay on the ground). */
export function ring(rIn, rOut, seg = 24) {
  return cached(`ring${n(rIn)},${n(rOut)},${seg}`, () => new THREE.RingGeometry(rIn, rOut, seg));
}
export function disc(r, seg = 24) {
  return cached(`disc${n(r)},${seg}`, () => new THREE.CircleGeometry(r, seg));
}
