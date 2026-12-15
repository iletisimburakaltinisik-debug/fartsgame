// Procedural sprite atlas for the VFX module (Node-safe THREE.DataTexture, no canvas).
// 4x4 tiles of 128 px. Channel R = density, G = shade (used by normal-blended sprites).
import * as THREE from 'three';

export const TILE = {
  soft: 0, smoke: 1, streak: 2, star: 3, ring: 4, rune: 5, flame: 6, shard: 7,
  blotch: 8, wave: 9, sparkle: 10, cracks: 11, wisp: 12, dustring: 13, sigil: 14, plus: 15,
};

const N = 128;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, o = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; }
  return s;
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}
const line = (d, w) => Math.exp(-(d * d) / (w * w));
const edge = (r) => 1 - sstep(0.82, 1.0, r);

// every fn(u, v) with u, v in [-1, 1] (v up) returns [density, shade]
const FN = [];
FN[TILE.soft] = (u, v) => { const r = Math.hypot(u, v); return [Math.exp(-r * r * 6) * edge(r), 1]; };
FN[TILE.smoke] = (u, v) => {
  const r = Math.hypot(u, v), n = fbm(u * 2.2 + 3.1, v * 2.2 + 7.7, 5);
  const d = sstep(1.0, 0.18, r + (n - 0.5) * 0.95) * edge(r);
  const lit = clamp(0.5 + v * 0.45 - u * 0.15 + (n - 0.5) * 0.9);
  return [d * (0.55 + 0.45 * n * 1.6), 0.55 + 0.6 * lit];
};
FN[TILE.streak] = (u, v) => {
  const ax = Math.abs(u), ay = Math.abs(v);
  const d = Math.exp(-ay * ay * 70) * (1 - sstep(0.25, 1.0, ax)) * (0.45 + 0.55 * Math.exp(-ax * ax * 3));
  return [d, 1];
};
FN[TILE.star] = (u, v) => {
  const ax = Math.abs(u), ay = Math.abs(v), r = Math.hypot(u, v);
  const h = Math.exp(-v * v * 600) * (1 - sstep(0.05, 1, ax)), vv = Math.exp(-u * u * 600) * (1 - sstep(0.05, 1, ay));
  const dg = 0.5 * (Math.exp(-((u - v) ** 2) * 500) + Math.exp(-((u + v) ** 2) * 500)) * (1 - sstep(0.05, 0.7, r)) * 0.5;
  const core = Math.exp(-r * r * 22) * 0.9;
  return [clamp(h + vv + dg + core) * edge(r), 1];
};
FN[TILE.ring] = (u, v) => {
  const r = Math.hypot(u, v);
  const band = Math.exp(-(((r - 0.82) / 0.065) ** 2)), inner = 0.1 * sstep(0.82, 0.3, r) * sstep(0.0, 0.2, r);
  return [clamp(band + inner) * (1 - sstep(0.93, 1.0, r)), 1];
};
FN[TILE.rune] = (u, v) => {
  const r = Math.hypot(u, v), th = Math.atan2(v, u);
  let d = line(r - 0.93, 0.018) + 0.8 * line(r - 0.79, 0.012) + 0.7 * line(r - 0.3, 0.012);
  const tick = (Math.cos(th * 24) > 0.55 ? 1 : 0) * sstep(0.79, 0.81, r) * (1 - sstep(0.91, 0.93, r));
  d += tick * 0.7;
  for (let t = 0; t < 2; t++) {
    const pts = [];
    for (let k = 0; k < 3; k++) { const a = (t ? -Math.PI / 2 : Math.PI / 2) + k * 2 * Math.PI / 3; pts.push([Math.cos(a) * 0.74, Math.sin(a) * 0.74]); }
    for (let k = 0; k < 3; k++) { const a = pts[k], b = pts[(k + 1) % 3]; d += 0.75 * line(segDist(u, v, a[0], a[1], b[0], b[1]), 0.014); }
  }
  d += 0.5 * Math.exp(-r * r * 14) * 0.5 + 0.12 * sstep(0.93, 0.5, r);
  return [clamp(d) * (1 - sstep(0.97, 1.0, r)), 1];
};
FN[TILE.flame] = (u, v) => {
  const yy = (v + 0.88) / 1.78;
  if (yy < 0 || yy > 1) return [0, 1];
  const wob = (fbm(u * 2.4 + 1.3, v * 2.4, 4) - 0.5) * 0.7 * (0.2 + yy);
  const xd = u + wob;
  const w = 0.8 * Math.pow(Math.sin(Math.PI * Math.pow(yy, 0.75)), 0.7) * (1 - yy * 0.25);
  const body = Math.exp(-Math.pow(Math.abs(xd) / Math.max(0.05, w * 0.6), 2.0));
  const d = body * sstep(0, 0.12, yy) * (1 - sstep(0.4, 1, yy)) * (0.65 + 0.55 * fbm(u * 3 + 9, v * 3, 3));
  return [clamp(d * 1.15), 1 - yy * 0.3];
};
FN[TILE.shard] = (u, v) => {
  const x = u * 0.8, y = v * 1.35, r = Math.hypot(x, y), th = Math.atan2(y, x);
  const R = 0.5 + 0.07 * Math.sin(th * 3 + 1.1) + 0.045 * Math.sin(th * 5 + 0.3) + 0.03 * hash(Math.floor((th + 3.2) * 1.5), 5);
  const d = sstep(R, R - 0.05, r);
  const sh = clamp(0.62 + (-u * 0.5 + v * 0.55) * 0.9 + (vnoise(u * 5, v * 5) - 0.5) * 0.3, 0.3, 1.2);
  return [d * (1 - sstep(0.9, 1, Math.hypot(u, v))), sh];
};
FN[TILE.blotch] = (u, v) => {
  const r = Math.hypot(u, v), th = Math.atan2(v, u);
  const R = 0.38 + 0.2 * Math.sin(th * 3 + 0.7) + 0.1 * Math.sin(th * 7 + 2) + 0.18 * (fbm(Math.cos(th) * 1.6 + 5, Math.sin(th) * 1.6 + 2, 3) - 0.4);
  let d = sstep(R, R - 0.07, r);
  for (let k = 0; k < 7; k++) {
    const a = hash(k, 1) * 6.28, dd = 0.58 + hash(k, 2) * 0.3, rr = 0.035 + hash(k, 3) * 0.07;
    d = Math.max(d, sstep(rr, rr * 0.5, Math.hypot(u - Math.cos(a) * dd, v - Math.sin(a) * dd)));
  }
  return [d * (0.85 + 0.15 * vnoise(u * 6, v * 6)) * (1 - sstep(0.93, 1, r)), 0.7 + 0.5 * vnoise(u * 4 + 9, v * 4)];
};
FN[TILE.wave] = (u, v) => {
  const r = Math.hypot(u, v);
  const body = Math.pow(sstep(0.1, 0.9, r), 2.2) * (1 - sstep(0.88, 0.98, r));
  const rim = 0.9 * Math.exp(-(((r - 0.9) / 0.03) ** 2));
  return [clamp(body * 0.6 + rim) * (1 - sstep(0.97, 1, r)), 1];
};
FN[TILE.sparkle] = (u, v) => {
  const a = Math.pow(Math.abs(u), 0.6667) + Math.pow(Math.abs(v), 0.6667), r = Math.hypot(u, v);
  const d = sstep(1.0, 0.1, a) + Math.exp(-r * r * 30) * 0.6;
  return [clamp(d) * edge(r), 1];
};
const CRACKS = [];
for (let k = 0; k < 11; k++) CRACKS.push([hash(k, 9) * Math.PI * 2, 0.5 + hash(k, 4) * 0.45, hash(k, 7)]);
FN[TILE.cracks] = (u, v) => {
  const r = Math.hypot(u, v), th = Math.atan2(v, u);
  let d = 0;
  for (const [a, len, j] of CRACKS) {
    let da = Math.abs(th - a); if (da > Math.PI) da = Math.PI * 2 - da;
    if (da > 1.3) continue;
    const bend = (vnoise(r * 6 + j * 20, j * 9) - 0.5) * 0.25;
    const perp = r * Math.sin(Math.abs(da + bend));
    d = Math.max(d, line(perp, 0.012 + 0.02 * (1 - r)) * (1 - sstep(len * 0.55, len, r)) * sstep(0.02, 0.12, r));
  }
  d *= 0.65 + 0.5 * vnoise(u * 9, v * 9);
  return [clamp(d + 0.5 * Math.exp(-r * r * 40) * 0.5), 0.8];
};
FN[TILE.wisp] = (u, v) => {
  const head = Math.exp(-((u * u + (v - 0.4) * (v - 0.4)) / 0.035));
  const s = (0.5 - v) / 1.3;
  let tail = 0;
  if (s > 0 && s < 1) {
    const xo = 0.28 * Math.sin(s * 5.2) * s, w = 0.13 * (1 - s) + 0.015;
    tail = Math.exp(-(((u - xo) / w) ** 2)) * (1 - s) * 0.85;
  }
  const eyes = Math.max(Math.exp(-(((u + 0.075) ** 2 + (v - 0.43) ** 2) / 0.0012)), Math.exp(-(((u - 0.075) ** 2 + (v - 0.43) ** 2) / 0.0012)));
  return [clamp(head * 0.9 + tail) * (1 - 0.7 * eyes) * edge(Math.hypot(u, v)), 1];
};
FN[TILE.dustring] = (u, v) => {
  const r = Math.hypot(u, v), n = fbm(u * 3 + 4, v * 3 + 1, 4);
  return [Math.exp(-(((r - 0.68) / 0.22) ** 2)) * (0.45 + 1.1 * n) * edge(r) * 0.9, 0.7 + 0.4 * n];
};
FN[TILE.sigil] = (u, v) => {
  const r = Math.hypot(u, v);
  let d = line(r - 0.93, 0.018) + 0.8 * line(r - 0.85, 0.01) + 0.6 * line(r - 0.2, 0.01);
  const p = [];
  for (let k = 0; k < 5; k++) { const a = Math.PI / 2 + k * 2 * Math.PI / 5; p.push([Math.cos(a) * 0.85, Math.sin(a) * 0.85]); }
  for (let k = 0; k < 5; k++) { const a = p[k], b = p[(k + 2) % 5]; d += 0.85 * line(segDist(u, v, a[0], a[1], b[0], b[1]), 0.014); }
  for (let k = 0; k < 5; k++) d += 0.8 * Math.exp(-(((u - p[k][0]) ** 2 + (v - p[k][1]) ** 2) / 0.003));
  d += 0.1 * sstep(0.93, 0.3, r);
  return [clamp(d) * (1 - sstep(0.97, 1, r)), 1];
};
FN[TILE.plus] = (u, v) => {
  const bar = (a, b) => sstep(0.24, 0.17, Math.abs(a)) * sstep(0.74, 0.64, Math.abs(b));
  const d = Math.max(bar(u, v), bar(v, u)) + 0.35 * Math.exp(-(u * u + v * v) * 4);
  return [clamp(d) * edge(Math.hypot(u, v)), 1];
};

let atlas = null;
export function getAtlas() {
  if (atlas) return atlas;
  const W = N * 4, data = new Uint8Array(W * W * 4);
  for (let tile = 0; tile < 16; tile++) {
    const fn = FN[tile], ox = (tile % 4) * N, oy = Math.floor(tile / 4) * N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = ((i + 0.5) / N) * 2 - 1, v = ((j + 0.5) / N) * 2 - 1;
      let [d, s] = fn(u, v);
      if (i < 1 || j < 1 || i > N - 2 || j > N - 2) d = 0;
      const o = ((oy + j) * W + ox + i) * 4;
      const dd = Math.round(clamp(d) * 255), ss = Math.round(clamp(s, 0, 1.2) / 1.2 * 255);
      data[o] = dd; data[o + 1] = ss; data[o + 2] = dd; data[o + 3] = 255;
    }
  }
  atlas = new THREE.DataTexture(data, W, W, THREE.RGBAFormat, THREE.UnsignedByteType);
  atlas.colorSpace = THREE.NoColorSpace;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.magFilter = THREE.LinearFilter;
  atlas.generateMipmaps = true;
  atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
  atlas.needsUpdate = true;
  return atlas;
}
