// Pooled instanced quad layers (billboards and flat ground decals) and colour helpers.
import * as THREE from 'three';
import { getAtlas } from './textures.js';

export const STRIDE = 32;
const SIZE_BOOST = 1.45;   // billboard sprites read small from an RTS camera
const HDR = 1.3;           // clamp channel values so ACES does not wash glows out to white
const _c = new THREE.Color();
const cache = new Map();
/** colour (hex number | THREE.Color | [r,g,b] linear) -> [r,g,b] linear. */
export function rgb(c) {
  if (Array.isArray(c)) return c;
  if (c && c.isColor) return [c.r, c.g, c.b];
  let r = cache.get(c);
  if (!r) { _c.setHex(c); r = [_c.r, _c.g, _c.b]; cache.set(c, r); }
  return r;
}
export const hot = (c, k) => { const a = rgb(c); return [a[0] * k, a[1] * k, a[2] * k]; };
export const mixc = (a, b, t) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

const VERT = /* glsl */`
attribute vec4 iPosSize; attribute vec4 iColor; attribute vec4 iMisc; attribute vec3 iVel;
varying vec2 vUv; varying vec4 vCol; varying float vTile;
void main() {
  vec2 q = position.xy;
  vUv = uv; vCol = iColor; vTile = iMisc.y;
  float sz = iPosSize.w;
  float cr = cos(iMisc.x), sr = sin(iMisc.x);
  #ifdef GROUND
    vec2 r = vec2(q.x * cr - q.y * sr, q.x * sr + q.y * cr) * sz;
    vec3 wp = iPosSize.xyz + vec3(r.x, 0.04, -r.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  #else
    vec4 vp = viewMatrix * vec4(iPosSize.xyz, 1.0);
    vec2 off;
    if (iMisc.w > 0.5) {
      vec2 d = (viewMatrix * vec4(iVel, 0.0)).xy; float l = length(d);
      d = l > 1e-4 ? d / l : vec2(1.0, 0.0);
      off = (d * q.x * iMisc.z + vec2(-d.y, d.x) * q.y) * sz;
    } else off = vec2(q.x * cr - q.y * sr, q.x * sr + q.y * cr) * sz;
    vp.xy += off;
    gl_Position = projectionMatrix * vp;
  #endif
}`;
const FRAG = /* glsl */`
uniform sampler2D map;
varying vec2 vUv; varying vec4 vCol; varying float vTile;
void main() {
  float tile = floor(vTile + 0.5);
  vec2 auv = (vec2(mod(tile, 4.0), floor(tile / 4.0)) + clamp(vUv, 0.002, 0.998)) / 4.0;
  vec4 t = texture2D(map, auv);
  #ifdef ADDITIVE
    gl_FragColor = vec4(vCol.rgb, vCol.a * t.r);
  #else
    float sh = t.g * 1.2;
    gl_FragColor = vec4(vCol.rgb * (0.5 + 0.6 * sh), vCol.a * t.r);
  #endif
  if (gl_FragColor.a < 0.003) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef ADDITIVE
    gl_FragColor.rgb *= gl_FragColor.a; gl_FragColor.a *= OCC;
  #endif
}`;

export class QuadLayer {
  constructor({ cap, additive, ground, order, rng }) {
    this.cap = cap; this.n = 0; this.rng = rng; this.ground = !!ground;
    this.a = new Float32Array(cap * STRIDE);
    const g = new THREE.InstancedBufferGeometry();
    const base = new THREE.PlaneGeometry(1, 1);
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('uv', base.getAttribute('uv'));
    g.setAttribute('normal', base.getAttribute('normal')); // GTAO normal pass needs it (else NaN -> black under post-FX)
    this.iPos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.iCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.iMisc = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.iVel = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPosSize', this.iPos); g.setAttribute('iColor', this.iCol);
    g.setAttribute('iMisc', this.iMisc); g.setAttribute('iVel', this.iVel);
    g.instanceCount = 0;
    this.geometry = g;
    const defines = {};
    if (ground) defines.GROUND = ''; if (additive) { defines.ADDITIVE = ''; defines.OCC = '0.88'; }
    this.material = new THREE.ShaderMaterial({
      uniforms: { map: { value: getAtlas() } }, vertexShader: VERT, fragmentShader: FRAG, defines,
      transparent: true, depthWrite: false, depthTest: true, blending: additive ? THREE.CustomBlending : THREE.NormalBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.matrixAutoUpdate = false;
  }

  /** o: x y z vx vy vz life s0 s1 rot spin c0 c1 a0 a1 tile drag grav stretch noise floor bounce fadeIn hold */
  emit(o) {
    if (this.n >= this.cap) return;
    const A = this.a, i = this.n++ * STRIDE;
    A[i] = o.x; A[i + 1] = o.y; A[i + 2] = o.z;
    A[i + 3] = o.vx || 0; A[i + 4] = o.vy || 0; A[i + 5] = o.vz || 0;
    A[i + 6] = 0; A[i + 7] = Math.max(0.02, o.life || 1);
    const sz = this.ground ? 1 : SIZE_BOOST;
    A[i + 8] = (o.s0 ?? 1) * sz; A[i + 9] = (o.s1 ?? o.s0 ?? 1) * sz;
    A[i + 10] = o.rot || 0; A[i + 11] = o.spin || 0;
    const c0 = rgb(o.c0 ?? 0xffffff), c1 = rgb(o.c1 ?? o.c0 ?? 0xffffff);
    const k0 = Math.min(1, HDR / Math.max(c0[0], c0[1], c0[2], 1e-3)), k1 = Math.min(1, HDR / Math.max(c1[0], c1[1], c1[2], 1e-3));
    A[i + 12] = c0[0] * k0; A[i + 13] = c0[1] * k0; A[i + 14] = c0[2] * k0;
    A[i + 15] = c1[0] * k1; A[i + 16] = c1[1] * k1; A[i + 17] = c1[2] * k1;
    A[i + 18] = o.a0 ?? 1; A[i + 19] = o.a1 ?? 0; A[i + 20] = o.tile || 0;
    A[i + 21] = o.drag || 0; A[i + 22] = o.grav || 0; A[i + 23] = o.stretch || 0;
    A[i + 24] = o.noise || 0; A[i + 25] = o.floor ?? -1e9; A[i + 26] = o.bounce || 0;
    A[i + 27] = o.fadeIn ?? 0.1; A[i + 28] = this.rng() * 100; A[i + 29] = o.hold || 0;
  }

  update(dt, time) {
    const A = this.a, P = this.iPos.array, C = this.iCol.array, M = this.iMisc.array, V = this.iVel.array;
    let n = this.n;
    for (let k = 0; k < n;) {
      const i = k * STRIDE;
      const age = A[i + 6] + dt, life = A[i + 7];
      if (age >= life) { n--; if (k < n) A.copyWithin(i, n * STRIDE, n * STRIDE + STRIDE); continue; }
      A[i + 6] = age;
      const t = age / life;
      let vx = A[i + 3], vy = A[i + 4], vz = A[i + 5];
      const drag = A[i + 21];
      if (drag) { const f = Math.max(0, 1 - drag * dt); vx *= f; vy *= f; vz *= f; }
      vy -= A[i + 22] * dt;
      const nz = A[i + 24];
      if (nz) {
        const sd = A[i + 28], x0 = A[i], y0 = A[i + 1], z0 = A[i + 2];
        vx += (Math.sin(y0 * 1.7 + time * 1.3 + sd) + Math.sin(z0 * 2.3 + time * 0.9 + sd * 1.7)) * nz * dt;
        vy += (Math.sin(z0 * 1.9 + time * 1.1 + sd * 0.7) + Math.sin(x0 * 2.1 + time * 1.4 + sd * 1.3)) * nz * 0.5 * dt;
        vz += (Math.sin(x0 * 1.5 + time * 1.2 + sd * 1.1) + Math.sin(y0 * 2.2 + time * 0.8 + sd * 0.3)) * nz * dt;
      }
      let x = A[i] + vx * dt, y = A[i + 1] + vy * dt, z = A[i + 2] + vz * dt;
      const fl = A[i + 25];
      if (y < fl) {
        y = fl;
        if (A[i + 26] > 0 && vy < -0.6) { vy = -vy * A[i + 26]; vx *= 0.7; vz *= 0.7; A[i + 11] *= 0.5; } else { vy = 0; vx *= 0.8; vz *= 0.8; A[i + 11] = 0; }
      }
      A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = vx; A[i + 4] = vy; A[i + 5] = vz;
      const rot = A[i + 10] + A[i + 11] * dt; A[i + 10] = rot;
      const te = 1 - (1 - t) * (1 - t);
      const size = A[i + 8] + (A[i + 9] - A[i + 8]) * te;
      const hold = A[i + 29], tt = t > hold ? (t - hold) / (1 - hold) : 0;
      let a = A[i + 18] + (A[i + 19] - A[i + 18]) * tt;
      const fi = A[i + 27];
      if (t < fi) { const q = t / fi; a *= q * q * (3 - 2 * q); }
      const o4 = k * 4;
      P[o4] = x; P[o4 + 1] = y; P[o4 + 2] = z; P[o4 + 3] = size;
      C[o4] = A[i + 12] + (A[i + 15] - A[i + 12]) * t; C[o4 + 1] = A[i + 13] + (A[i + 16] - A[i + 13]) * t;
      C[o4 + 2] = A[i + 14] + (A[i + 17] - A[i + 14]) * t; C[o4 + 3] = a;
      const st = A[i + 23];
      M[o4] = rot; M[o4 + 1] = A[i + 20];
      if (st > 0) { const sp = Math.sqrt(vx * vx + vy * vy + vz * vz); M[o4 + 2] = Math.min(10, 1 + st * sp); M[o4 + 3] = 1; } else { M[o4 + 2] = 1; M[o4 + 3] = 0; }
      V[k * 3] = vx; V[k * 3 + 1] = vy; V[k * 3 + 2] = vz;
      k++;
    }
    this.n = n;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n > 0) { this.iPos.needsUpdate = true; this.iCol.needsUpdate = true; this.iMisc.needsUpdate = true; this.iVel.needsUpdate = true; }
  }

  clear() { this.n = 0; this.geometry.instanceCount = 0; this.mesh.visible = false; }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
