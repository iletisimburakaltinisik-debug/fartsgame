// Camera-facing ribbon pool: trails that follow moving things and lightning arcs.
import * as THREE from 'three';
import { rgb } from './particles.js';

export const MAXN = 48;

const VERT = /* glsl */`
attribute vec4 aColor; varying vec4 vCol; varying vec2 vUv2;
void main() { vCol = aColor; vUv2 = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */`
varying vec4 vCol; varying vec2 vUv2;
void main() {
  float e = 1.0 - abs(vUv2.y * 2.0 - 1.0);
  float a = vCol.a * smoothstep(0.0, 0.55, e);
  vec3 c = vCol.rgb * (0.55 + 0.9 * e * e);
  gl_FragColor = vec4(c, a);
  if (a < 0.003) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a; gl_FragColor.a *= 0.88;
}`;

let sharedIndex = null;
function indexAttr() {
  if (sharedIndex) return sharedIndex;
  const idx = [];
  for (let i = 0; i < MAXN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  sharedIndex = new THREE.BufferAttribute(new Uint16Array(idx), 1);
  return sharedIndex;
}

export class Ribbon {
  constructor(material) {
    this.n = 0; this.used = false;
    this.p = new Float32Array(MAXN * 3); this.w = new Float32Array(MAXN); this.c = new Float32Array(MAXN * 4);
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(MAXN * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(MAXN * 8), 4).setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(MAXN * 4);
    for (let i = 0; i < MAXN; i++) { const u = i / (MAXN - 1); uv[i * 4] = u; uv[i * 4 + 1] = 0; uv[i * 4 + 2] = u; uv[i * 4 + 3] = 1; }
    g.setAttribute('position', this.pos); g.setAttribute('aColor', this.col); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    // GTAO re-renders every Mesh with MeshNormalMaterial; without a normal that is NaN -> black strips under post-FX.
    const nrm = new Float32Array(MAXN * 6); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setIndex(indexAttr());
    g.setDrawRange(0, 0);
    this.geometry = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6;
  }
  /** set point i: position, width, colour [r,g,b] and alpha. */
  set(i, x, y, z, w, c, a) {
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.w[i] = w * 1.4;
    this.c[i * 4] = c[0]; this.c[i * 4 + 1] = c[1]; this.c[i * 4 + 2] = c[2]; this.c[i * 4 + 3] = a;
  }
  flush(cam) {
    const n = this.n;
    if (!this.used || n < 2) { this.mesh.visible = false; return; }
    const P = this.p, V = this.pos.array, C = this.col.array, W = this.w;
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
      let tx = P[i1 * 3] - P[i0 * 3], ty = P[i1 * 3 + 1] - P[i0 * 3 + 1], tz = P[i1 * 3 + 2] - P[i0 * 3 + 2];
      let vx = 0, vy = 1, vz = 0;
      if (cam) { vx = cam.x - P[i * 3]; vy = cam.y - P[i * 3 + 1]; vz = cam.z - P[i * 3 + 2]; }
      let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx;
      let l = Math.hypot(sx, sy, sz);
      if (l < 1e-6) { sx = 1; sy = 0; sz = 0; l = 1; }
      const k = W[i] * 0.5 / l;
      sx *= k; sy *= k; sz *= k;
      const o = i * 6;
      V[o] = P[i * 3] - sx; V[o + 1] = P[i * 3 + 1] - sy; V[o + 2] = P[i * 3 + 2] - sz;
      V[o + 3] = P[i * 3] + sx; V[o + 4] = P[i * 3 + 1] + sy; V[o + 5] = P[i * 3 + 2] + sz;
      const c = i * 8;
      for (let j = 0; j < 4; j++) { C[c + j] = this.c[i * 4 + j]; C[c + 4 + j] = this.c[i * 4 + j]; }
    }
    // remap uv.x to 0..1 over the used length
    this.geometry.setDrawRange(0, (n - 1) * 6);
    this.pos.needsUpdate = true; this.col.needsUpdate = true;
    this.mesh.visible = true;
  }
}

export class RibbonPool {
  constructor(group, count) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, side: THREE.DoubleSide,
    });
    this.list = [];
    for (let i = 0; i < count; i++) { const r = new Ribbon(this.material); this.list.push(r); group.add(r.mesh); }
  }
  acquire() {
    for (const r of this.list) if (!r.used) { r.used = true; r.n = 0; return r; }
    return null;
  }
  release(r) { if (r) { r.used = false; r.n = 0; r.mesh.visible = false; } }
  flush(cam) { for (const r of this.list) if (r.used) r.flush(cam); }
  dispose() { for (const r of this.list) r.geometry.dispose(); this.material.dispose(); }
}

/** Motion trail: record head positions, fade them over `life`. */
export class Trail {
  constructor(pool, { life = 0.5, width = 0.3, c0 = 0xffffff, c1 = 0xffffff, a0 = 1, spacing = 0.12, taper = 1, maxPts = 36 } = {}) {
    this.ribbon = pool.acquire(); this.pool = pool;
    this.life = life; this.width = width; this.c0 = rgb(c0); this.c1 = rgb(c1); this.a0 = a0;
    this.spacing = spacing; this.taper = taper; this.max = Math.min(maxPts, MAXN);
    this.pts = new Float32Array(this.max * 4); this.n = 0;
  }
  push(x, y, z) {
    const p = this.pts;
    if (this.n === 0 || Math.hypot(x - p[0], y - p[1], z - p[2]) > this.spacing) {
      if (this.n < this.max) this.n++;
      p.copyWithin(4, 0, (this.n - 1) * 4);
    }
    p[0] = x; p[1] = y; p[2] = z; p[3] = 0;
  }
  update(dt) {
    const p = this.pts;
    for (let i = 0; i < this.n; i++) p[i * 4 + 3] += dt;
    while (this.n > 0 && p[(this.n - 1) * 4 + 3] > this.life) this.n--;
    const r = this.ribbon;
    if (!r) return this.n > 0;
    r.n = this.n;
    for (let i = 0; i < this.n; i++) {
      const u = Math.min(1, p[i * 4 + 3] / this.life), pos = i / Math.max(1, this.n - 1);
      const w = this.width * Math.pow(1 - u, this.taper) * (0.25 + 0.75 * Math.min(1, (this.n - i) / 3 + 0.3));
      const c = [this.c0[0] + (this.c1[0] - this.c0[0]) * u, this.c0[1] + (this.c1[1] - this.c0[1]) * u, this.c0[2] + (this.c1[2] - this.c0[2]) * u];
      r.set(i, p[i * 4], p[i * 4 + 1], p[i * 4 + 2], w, c, this.a0 * Math.pow(1 - u, 1.4));
      void pos;
    }
    return this.n > 0;
  }
  dispose() { this.pool.release(this.ribbon); this.ribbon = null; }
}

/** Fill a ribbon with a jagged lightning bolt from a to b (Vector3-like). */
export function fillBolt(r, a, b, rng, { segs = 22, amp = 0.12, width = 0.3, color = 0xffffff, alpha = 1, taper = true } = {}) {
  if (!r) return;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz) || 1;
  const dir = [dx / len, dy / len, dz / len];
  let p1 = [-dir[2], 0, dir[0]]; const l1 = Math.hypot(p1[0], p1[2]) || 1; p1 = [p1[0] / l1, 0, p1[2] / l1];
  const p2 = [dir[1] * p1[2] - dir[2] * p1[1], dir[2] * p1[0] - dir[0] * p1[2], dir[0] * p1[1] - dir[1] * p1[0]];
  const n = Math.min(MAXN, segs + 1), o1 = new Float32Array(n), o2 = new Float32Array(n);
  for (let i = 1; i < n - 1; i++) { o1[i] = (rng() * 2 - 1); o2[i] = (rng() * 2 - 1); }
  for (let i = 1; i < n - 1; i++) { o1[i] = o1[i] * 0.7 + (o1[i - 1] + o1[i + 1]) * 0.15; o2[i] = o2[i] * 0.7 + (o2[i - 1] + o2[i + 1]) * 0.15; }
  const c = rgb(color), A = amp * Math.min(len, 8);
  r.n = n;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), env = Math.pow(Math.sin(Math.PI * t), 0.6) * A;
    const j = (c1, c2) => c1 * o1[i] * env + c2 * o2[i] * env;
    const w = width * (taper ? 0.55 + 0.45 * Math.sin(Math.PI * t) : 1) * (0.8 + 0.4 * rng());
    r.set(i, a.x + dx * t + j(p1[0], p2[0]), a.y + dy * t + j(p1[1], p2[1]), a.z + dz * t + j(p1[2], p2[2]), w, c, alpha * (0.35 + 0.65 * Math.min(1, Math.sin(Math.PI * t) * 3)));
  }
}
