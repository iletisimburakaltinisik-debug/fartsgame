// Ambient environment particles (Phase 7). Camera-centred, pooled, no per-frame allocation.
// createAmbient(scene, { quality, seed, bounds, getHeight }) -> Ambient
//   2 draw calls: one additive Points (motes/pollen, fireflies, spirit motes), one instanced quad
//   mesh (leaves, ash flakes, ground mist). Node-safe (no DOM at import).
import * as THREE from 'three';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const T_MOTE = 0, T_FLY = 1, T_SPIRIT = 2, T_LEAF = 3, T_ASH = 4, T_MIST = 5;
const COUNTS = { [T_MOTE]: 520, [T_FLY]: 90, [T_SPIRIT]: 150, [T_LEAF]: 36, [T_ASH]: 130, [T_MIST]: 28 };
const NPTS_TYPES = 3;

const PT_VERT = /* glsl */`
attribute vec4 aCol; attribute float aSize; attribute float aKind;
uniform float uScale;
uniform vec3 uCap;   // max on-screen px per kind: x = dust motes, y = fireflies, z = spirit motes
uniform vec3 uFloor; // min on-screen px per kind (same order)
varying vec4 vCol; varying float vKind; varying float vBoost;
void main() {
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vCol = aCol; vKind = aKind;
  // perspective size attenuation (world size * focal / depth), screen size clamped per kind
  float cap = aKind < 0.5 ? uCap.x : (aKind < 1.5 ? uCap.y : uCap.z);
  float floorPx = aKind < 0.5 ? uFloor.x : (aKind < 1.5 ? uFloor.y : uFloor.z);
  float raw = aSize * uScale / max(0.1, -mv.z);
  gl_PointSize = clamp(raw, floorPx, cap);
  // points pushed up to the floor are bigger than their true footprint: compensate brightness (1..2.5)
  vBoost = clamp(floorPx / max(raw, 0.1), 1.0, 2.5);
  gl_Position = projectionMatrix * mv;
}`;
const PT_FRAG = /* glsl */`
varying vec4 vCol; varying float vKind; varying float vBoost;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0; float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float fly = step(0.5, vKind) * step(vKind, 1.5);
  float core = exp(-r2 * mix(5.0, 16.0, fly));
  float halo = exp(-r2 * 3.0) * mix(0.28, 0.4, fly);
  float a = min(1.0, (core + halo) * (1.0 - smoothstep(0.55, 1.0, r2)) * vCol.a * vBoost);
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol.rgb, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a; gl_FragColor.a *= 0.88;
}`;
const Q_VERT = /* glsl */`
attribute vec4 iPos; attribute vec4 iCol; attribute vec4 iRot;
varying vec2 vUv; varying vec4 vCol; varying float vKind; varying float vFlip; varying float vSeed;
void main() {
  vec2 q = position.xy;
  vUv = uv; vCol = iCol; vKind = iRot.z; vFlip = cos(iRot.y); vSeed = iRot.y;
  float sz = iPos.w, c = cos(iRot.x), s = sin(iRot.x);
  if (iRot.z > 1.5) {
    vec2 l = vec2(q.x * iRot.w, q.y) * sz;
    vec2 r = vec2(l.x * c - l.y * s, l.x * s + l.y * c);
    gl_Position = projectionMatrix * viewMatrix * vec4(iPos.xyz + vec3(r.x, 0.0, r.y), 1.0);
  } else {
    vec4 vp = viewMatrix * vec4(iPos.xyz, 1.0);
    vec2 l = vec2(q.x * iRot.w, q.y * (0.2 + 0.8 * abs(vFlip))) * sz;
    vp.xy += vec2(l.x * c - l.y * s, l.x * s + l.y * c);
    gl_Position = projectionMatrix * vp;
  }
}`;
const Q_FRAG = /* glsl */`
varying vec2 vUv; varying vec4 vCol; varying float vKind; varying float vFlip; varying float vSeed;
void main() {
  vec2 p = vUv * 2.0 - 1.0; float a; vec3 col = vCol.rgb;
  if (vKind < 0.5) {
    float w = 0.8 * sqrt(max(1.0 - p.y * p.y, 0.0)) * (1.0 - 0.3 * p.y);
    a = 1.0 - smoothstep(w - 0.14, w, abs(p.x));
    col *= (0.7 + 0.4 * abs(vFlip)) * (1.0 - 0.25 * exp(-p.x * p.x * 70.0));
  } else if (vKind < 1.5) {
    float r = length(p * vec2(1.0, 1.15));
    a = (1.0 - smoothstep(0.3, 0.95, r)) * (0.65 + 0.35 * sin(p.x * 9.0 + vSeed) * sin(p.y * 8.0 + vSeed * 1.7));
    col *= 0.8 + 0.3 * abs(vFlip);
  } else {
    float r = length(p);
    a = pow(1.0 - smoothstep(0.0, 1.0, r), 1.7);
    a *= 0.72 + 0.28 * sin(p.x * 4.0 + vSeed) * sin(p.y * 3.6 + vSeed * 1.3);
  }
  a *= vCol.a;
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Ambient {
  constructor(scene, { quality = 'high', seed = 4242, bounds = null, getHeight = null } = {}) {
    this.scene = scene;
    this.quality = quality;
    this.q = quality === 'low' ? 0.3 : quality === 'medium' ? 0.65 : 1;
    this.rng = mulberry(seed);
    this.bounds = bounds || { minX: -1e5, maxX: 1e5, minZ: -1e5, maxZ: 1e5 };
    this.getHeight = getHeight || (() => 0);
    this.density = 1;
    /** live tuning: fireflies 0..1 (raise at dusk), dust/leaves/mist multipliers */
    this.params = { fireflies: 0.75, dust: 1, leaves: 1, mist: 1 };
    this.zones = [];
    this.time = 0; this.frame = 0;
    this.cx = 0; this.cz = 0; this.R = 30; this.hasCenter = false;
    this.pxHeight = 900;

    // pool layout (ordered by type so points come first)
    const types = [T_MOTE, T_FLY, T_SPIRIT, T_LEAF, T_ASH, T_MIST];
    this.tStart = []; this.tCount = [];
    let n = 0; this.nPts = 0;
    for (const t of types) {
      let c = Math.round(COUNTS[t] * this.q);
      if (t === T_MIST && quality === 'low') c = 0;
      this.tStart[t] = n; this.tCount[t] = c; n += c;
      if (t < NPTS_TYPES) this.nPts = n;
    }
    this.N = n; this.nQuad = n - this.nPts;
    const N = n;
    this.f = {};
    for (const k of ['x', 'z', 'h', 'vx', 'vz', 'vh', 'ph', 'sz', 'rank', 'vis', 'visT', 'age', 'rot', 'spin', 'r', 'g', 'b', 'a', 'e']) this.f[k] = new Float32Array(N);
    this.type = new Uint8Array(N);
    for (const t of types) for (let i = 0; i < this.tCount[t]; i++) { const id = this.tStart[t] + i; this.type[id] = t; this.f.rank[id] = (i + 0.5) / this.tCount[t]; }

    this.group = new THREE.Group(); this.group.name = 'ambient';
    // --- points
    const P = this.nPts;
    const pg = new THREE.BufferGeometry();
    this.pPos = new THREE.BufferAttribute(new Float32Array(P * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.pCol = new THREE.BufferAttribute(new Float32Array(P * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.pSize = new THREE.BufferAttribute(new Float32Array(P), 1).setUsage(THREE.DynamicDrawUsage);
    const kind = new Float32Array(P); for (let i = 0; i < P; i++) kind[i] = this.type[i];
    pg.setAttribute('position', this.pPos); pg.setAttribute('aCol', this.pCol); pg.setAttribute('aSize', this.pSize);
    pg.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    this.pointMat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1200 }, uCap: { value: new THREE.Vector3(6, 12, 10) }, uFloor: { value: new THREE.Vector3(1.5, 3.5, 3) } }, vertexShader: PT_VERT, fragmentShader: PT_FRAG,
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    });
    this.points = new THREE.Points(pg, this.pointMat);
    this.points.frustumCulled = false; this.points.renderOrder = 6; this.points.name = 'ambient_points';
    this.group.add(this.points);
    // --- quads (leaves, ash, mist)
    const Q = Math.max(1, this.nQuad);
    const base = new THREE.PlaneGeometry(1, 1);
    const qg = new THREE.InstancedBufferGeometry();
    qg.index = base.index;
    qg.setAttribute('position', base.getAttribute('position')); qg.setAttribute('uv', base.getAttribute('uv'));
    qg.setAttribute('normal', base.getAttribute('normal')); // GTAO normal pass needs it
    this.qPos = new THREE.InstancedBufferAttribute(new Float32Array(Q * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.qCol = new THREE.InstancedBufferAttribute(new Float32Array(Q * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.qRot = new THREE.InstancedBufferAttribute(new Float32Array(Q * 4), 4).setUsage(THREE.DynamicDrawUsage);
    qg.setAttribute('iPos', this.qPos); qg.setAttribute('iCol', this.qCol); qg.setAttribute('iRot', this.qRot);
    qg.instanceCount = this.nQuad;
    this.quadMat = new THREE.ShaderMaterial({
      vertexShader: Q_VERT, fragmentShader: Q_FRAG, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    });
    this.quads = new THREE.Mesh(qg, this.quadMat);
    this.quads.frustumCulled = false; this.quads.renderOrder = 5; this.quads.matrixAutoUpdate = false; this.quads.name = 'ambient_quads';
    this.quads.visible = this.nQuad > 0;
    this.group.add(this.quads);
    scene.add(this.group);

    this._dir = new THREE.Vector3();
    for (let i = 0; i < N; i++) { this.respawn(i, true); this.f.age[i] = 99; this.f.vis[i] = 0; }
  }

  // ------------------------------------------------------------------ API
  setZone(x, z, radius, kind = 'undead') {
    for (const zn of this.zones) if (zn.kind === kind && Math.abs(zn.x - x) < 0.5 && Math.abs(zn.z - z) < 0.5) { zn.r = radius; return; }
    this.zones.push({ x, z, r: radius, kind });
  }
  clearZones() { this.zones.length = 0; }
  setDensity(d) { this.density = clamp(+d || 0, 0, 1); }
  /** optional: viewport height in device px so Points size matches the canvas (auto from window otherwise) */
  setViewportHeight(px) { this.pxHeight = px; }
  setBounds(b) { this.bounds = b; }

  zoneMask(x, z, kind) {
    let m = 0;
    for (let k = 0; k < this.zones.length; k++) {
      const zn = this.zones[k]; if (zn.kind !== kind) continue;
      const d = Math.hypot(x - zn.x, z - zn.z);
      const v = 1 - sstep(zn.r * 0.55, zn.r * 1.1, d);
      if (v > m) m = v;
    }
    return m;
  }
  _pickZone(kind) {
    let n = 0; for (const zn of this.zones) if (zn.kind === kind) n++;
    if (!n) return null;
    let k = Math.floor(this.rng() * n);
    for (const zn of this.zones) if (zn.kind === kind && k-- === 0) return zn;
    return null;
  }
  _nearHint(x, z) { // cheap value-noise patches where fireflies prefer to live (forest-edge stand-in)
    const s = Math.sin(x * 0.11 + 1.3) * Math.sin(z * 0.13 + 0.7) + 0.5 * Math.sin(x * 0.27 - z * 0.21 + 2.0);
    return s;
  }

  // ------------------------------------------------------------------ spawning
  respawn(i, anywhere) {
    const F = this.f, rng = this.rng, t = this.type[i], B = this.bounds;
    const R = this.R, cx = this.cx, cz = this.cz;
    let x = 0, z = 0, ok = false;
    const inVol = (px, pz) => px > B.minX && px < B.maxX && pz > B.minZ && pz < B.maxZ && Math.abs(px - cx) < R * 0.97 && Math.abs(pz - cz) < R * 0.97;
    if (t === T_SPIRIT || t === T_ASH) {
      for (let k = 0; k < 5 && !ok; k++) {
        const zn = this._pickZone('undead'); if (!zn) break;
        const a = rng() * 6.2832, d = Math.sqrt(rng()) * zn.r;
        x = zn.x + Math.cos(a) * d; z = zn.z + Math.sin(a) * d; ok = inVol(x, z);
      }
    } else if (t === T_FLY) {
      for (let k = 0; k < 8 && !ok; k++) {
        const zn = rng() < 0.7 ? this._pickZone('forest') : null;
        if (zn) { const a = rng() * 6.2832, d = zn.r * (0.75 + rng() * 0.4); x = zn.x + Math.cos(a) * d; z = zn.z + Math.sin(a) * d; ok = inVol(x, z); }
        else { x = cx + (rng() * 2 - 1) * R; z = cz + (rng() * 2 - 1) * R; ok = inVol(x, z) && this._nearHint(x, z) > 0.55; }
      }
    } else {
      for (let k = 0; k < 4 && !ok; k++) { x = cx + (rng() * 2 - 1) * R; z = cz + (rng() * 2 - 1) * R; ok = inVol(x, z); }
    }
    if (!ok) { // dormant: parked far away, invisible, retried later
      F.x[i] = cx + 1e4; F.z[i] = cz + 1e4; F.h[i] = 0; F.age[i] = -1; F.e[i] = 0; F.a[i] = 0; F.visT[i] = 0; return;
    }
    F.x[i] = x; F.z[i] = z; F.age[i] = 0; F.ph[i] = rng() * 100; F.vis[i] = 0;
    const wind = 0.35;
    switch (t) {
      case T_MOTE: {
        F.h[i] = 0.4 + rng() * 7; F.vx[i] = wind * (0.4 + rng() * 0.6); F.vz[i] = (rng() - 0.5) * 0.25; F.vh[i] = (rng() - 0.35) * 0.12;
        F.sz[i] = 0.04 + rng() * rng() * 0.03; // ~5-6 px at 9 m, capped at 6 px
        const pol = rng() < 0.3;
        F.r[i] = pol ? 1.0 : 1.0; F.g[i] = pol ? 0.85 : 0.82; F.b[i] = pol ? 0.35 : 0.55; F.a[i] = 0.22 + rng() * 0.3;
        break;
      }
      case T_FLY:
        F.h[i] = 0.4 + rng() * 1.8; F.vx[i] = 0; F.vz[i] = 0; F.vh[i] = 0; F.sz[i] = 0.075 + rng() * 0.03; // ~9-13 px at 9 m, capped at 12 px
        F.r[i] = 0.75 + rng() * 0.2; F.g[i] = 1.0; F.b[i] = 0.25; F.a[i] = 0.95; F.e[i] = 0.35 + rng() * 0.5; // e = blink rate
        break;
      case T_SPIRIT:
        F.h[i] = 0.3 + rng() * 2.4; F.vx[i] = (rng() - 0.5) * 0.15; F.vz[i] = (rng() - 0.5) * 0.15; F.vh[i] = 0.12 + rng() * 0.2;
        F.sz[i] = 0.07 + rng() * 0.03; F.r[i] = 0.35; // ~8-10 px at 9 m, capped at 10 px
        F.g[i] = 1.0; F.b[i] = 0.6; F.a[i] = 0.5 + rng() * 0.3;
        break;
      case T_LEAF: {
        F.h[i] = anywhere ? 0.5 + rng() * 8 : 6 + rng() * 4; F.vx[i] = wind * 1.4; F.vz[i] = (rng() - 0.5) * 0.4; F.vh[i] = -(0.55 + rng() * 0.4);
        F.sz[i] = 0.26 + rng() * 0.14; F.rot[i] = rng() * 6.28; F.spin[i] = (rng() - 0.5) * 2.2;
        const c = rng();
        if (c < 0.4) { F.r[i] = 0.55; F.g[i] = 0.5; F.b[i] = 0.12; } else if (c < 0.75) { F.r[i] = 0.7; F.g[i] = 0.42; F.b[i] = 0.1; } else { F.r[i] = 0.42; F.g[i] = 0.55; F.b[i] = 0.16; }
        F.a[i] = 0.9; break;
      }
      case T_ASH:
        F.h[i] = anywhere ? 0.3 + rng() * 5 : 3 + rng() * 3; F.vx[i] = (rng() - 0.3) * 0.25; F.vz[i] = (rng() - 0.5) * 0.25; F.vh[i] = -(0.12 + rng() * 0.2);
        F.sz[i] = 0.07 + rng() * 0.07; F.rot[i] = rng() * 6.28; F.spin[i] = (rng() - 0.5) * 3;
        F.r[i] = 0.42; F.g[i] = 0.42; F.b[i] = 0.46; F.a[i] = 0.55; break;
      case T_MIST:
        F.h[i] = 0.35 + rng() * 0.35; F.vx[i] = wind * 0.35; F.vz[i] = (rng() - 0.5) * 0.1; F.vh[i] = 0;
        F.sz[i] = 7 + rng() * 7; F.rot[i] = rng() * 3.14; F.spin[i] = (rng() - 0.5) * 0.02; F.e[i] = 1.6 + rng() * 1.2; // e = aspect
        F.r[i] = 0.72; F.g[i] = 0.8; F.b[i] = 0.88; F.a[i] = 0.1 + rng() * 0.06; break;
    }
  }

  // ------------------------------------------------------------------ update
  update(dt, camera, isVisible) {
    dt = Math.min(dt, 0.1);
    this.time += dt; this.frame++;
    const F = this.f, N = this.N, gh = this.getHeight, B = this.bounds, time = this.time, prm = this.params;
    // camera-centre: view ray hits the ground
    if (camera) {
      const d = camera.getWorldDirection(this._dir), p = camera.position;
      let gy = 0, dist = 30;
      for (let k = 0; k < 3; k++) {
        const t = d.y < -0.05 ? (p.y - gy) / -d.y : 30;
        const tx = p.x + d.x * t, tz = p.z + d.z * t;
        gy = gh(tx, tz); dist = t; this._tx = tx; this._tz = tz;
      }
      const tx = clamp(this._tx, B.minX, B.maxX), tz = clamp(this._tz, B.minZ, B.maxZ);
      const wasInit = !this.hasCenter;
      if (wasInit) { this.cx = tx; this.cz = tz; } else { const k = Math.min(1, dt * 4); this.cx += (tx - this.cx) * k; this.cz += (tz - this.cz) * k; }
      this.R += (clamp(dist * 0.85, 16, 42) - this.R) * Math.min(1, dt * 2);
      if (wasInit) { this.hasCenter = true; for (let i = 0; i < N; i++) this.respawn(i, true); }
      if (typeof window !== 'undefined' && window.innerHeight) this.pxHeight = window.innerHeight * (window.devicePixelRatio || 1);
      const fov = camera.fov || 40;
      this.pointMat.uniforms.uScale.value = this.pxHeight / (2 * Math.tan(fov * Math.PI / 360));
    }
    const R = this.R, cx = this.cx, cz = this.cz, dens = this.density;
    const PO = this.pPos.array, PC = this.pCol.array, PS = this.pSize.array;
    const QP = this.qPos.array, QC = this.qCol.array, QR = this.qRot.array;
    const windX = 0.35 * (1 + 0.5 * Math.sin(time * 0.17)), windZ = 0.12 * Math.sin(time * 0.11 + 1);
    const nPts = this.nPts, visK = Math.min(1, dt * 2.5);
    const sweep = this.frame & 3;

    for (let i = 0; i < N; i++) {
      const t = this.type[i];
      let x = F.x[i], z = F.z[i], h = F.h[i];
      if (F.age[i] < 0) { // dormant: retry occasionally
        if (((i + this.frame) & 31) === 0 && this.hasCenter) this.respawn(i, true);
        x = F.x[i]; z = F.z[i];
      } else {
        F.age[i] += dt;
        const ph = F.ph[i];
        // motion
        switch (t) {
          case T_MOTE:
            x += (F.vx[i] * (windX / 0.35) + Math.sin(time * 0.5 + ph) * 0.08) * dt;
            z += (F.vz[i] + windZ + Math.cos(time * 0.4 + ph * 1.3) * 0.08) * dt;
            h += (F.vh[i] + Math.sin(time * 0.7 + ph * 2) * 0.06) * dt;
            if (h > 8) h = 0.4; else if (h < 0.25) h = 7.5;
            break;
          case T_FLY:
            x += (Math.sin(time * 0.6 + ph) + Math.sin(time * 1.37 + ph * 2.1) * 0.5) * 0.28 * dt;
            z += (Math.cos(time * 0.5 + ph * 1.7) + Math.sin(time * 1.1 + ph * 0.6) * 0.5) * 0.28 * dt;
            h += Math.sin(time * 0.8 + ph * 3) * 0.16 * dt;
            h = clamp(h, 0.3, 2.4);
            break;
          case T_SPIRIT:
            x += (F.vx[i] + Math.sin(time * 0.9 + ph) * 0.18) * dt; z += (F.vz[i] + Math.cos(time * 0.8 + ph * 1.4) * 0.18) * dt;
            h += F.vh[i] * dt;
            if (h > 4) { h = 0.2; F.age[i] = 0; }
            break;
          case T_LEAF: {
            const sp = 0.9 + 0.6 * Math.sin(time * 0.6 + ph);
            x += (windX * 1.4 + Math.sin(time * 1.3 + ph) * sp) * dt; z += (F.vz[i] + windZ + Math.cos(time * 1.3 + ph) * sp) * dt;
            h += (F.vh[i] * (0.6 + 0.4 * Math.abs(Math.cos(time * 1.9 + ph)))) * dt;
            F.rot[i] += F.spin[i] * dt;
            if (h < 0.08) this.respawn(i, false);
            break;
          }
          case T_ASH:
            x += (F.vx[i] + Math.sin(time * 0.8 + ph) * 0.15) * dt; z += (F.vz[i] + Math.cos(time * 0.7 + ph) * 0.15) * dt;
            h += F.vh[i] * dt; F.rot[i] += F.spin[i] * dt;
            if (h < 0.1) this.respawn(i, false);
            break;
          case T_MIST:
            x += (windX * 0.35 + Math.sin(time * 0.07 + ph) * 0.15) * dt; z += (F.vz[i] + Math.cos(time * 0.06 + ph) * 0.12) * dt;
            F.rot[i] += F.spin[i] * dt;
            break;
        }
        F.x[i] = x; F.z[i] = z; F.h[i] = h;
        if (x < B.minX || x > B.maxX || z < B.minZ || z > B.maxZ || Math.abs(x - cx) > R || Math.abs(z - cz) > R) { this.respawn(i, true); x = F.x[i]; z = F.z[i]; h = F.h[i]; }
      }

      // visibility target (fog of war / density / quality), refreshed round-robin
      if (F.age[i] >= 0) {
        if (((i + sweep) & 3) === 0) {
          let v = (isVisible ? isVisible(x, z) : true) ? 1 : 0;
          const lim = t === T_FLY ? dens * prm.fireflies : t === T_MOTE ? dens * prm.dust : t === T_LEAF ? dens * prm.leaves : t === T_MIST ? dens * prm.mist : dens;
          if (F.rank[i] > lim) v = 0;
          if (t === T_SPIRIT || t === T_ASH) v *= this.zoneMask(x, z, 'undead') > 0.02 ? 1 : 0;
          F.visT[i] = v;
        }
        F.vis[i] += (F.visT[i] - F.vis[i]) * visK;
      } else F.vis[i] += (0 - F.vis[i]) * visK;

      const gy = gh(x, z);
      let y = gy + h, a = F.a[i] * F.vis[i];
      const edge = 1 - sstep(R * 0.7, R * 0.97, Math.max(Math.abs(x - cx), Math.abs(z - cz)));
      a *= edge * sstep(0, 1.2, F.age[i] < 0 ? 0 : F.age[i]);
      let size = F.sz[i], r = F.r[i], g = F.g[i], b = F.b[i];
      if (t === T_MOTE) a *= 0.75 + 0.25 * Math.sin(time * 1.1 + F.ph[i] * 3);
      else if (t === T_FLY) {
        const s = Math.sin(time * F.e[i] * 2.6 + F.ph[i]);
        a *= Math.pow(clamp(s * 0.5 + 0.55, 0, 1), 1.6);
        a *= 0.5 + 1.2 * prm.fireflies; // brighter at dusk
      } else if (t === T_SPIRIT) {
        a *= (0.55 + 0.45 * Math.sin(time * 1.2 + F.ph[i])) * this.zoneMask(x, z, 'undead') * (1 - sstep(2.8, 4, h));
      } else if (t === T_ASH) a *= this.zoneMask(x, z, 'undead') * sstep(0.1, 0.6, h);
      else if (t === T_LEAF) a *= sstep(0.08, 0.5, h);
      else if (t === T_MIST) {
        const um = this.zoneMask(x, z, 'undead');
        r = r + (0.5 - r) * um; g = g + (0.85 - g) * um; b = b + (0.7 - b) * um; a *= 1 + um * 0.8;
        const rr = size * 0.5;
        y = Math.max(gy, gh(x + rr, z), gh(x - rr, z), gh(x, z + rr), gh(x, z - rr)) + h;
      }

      if (i < nPts) {
        const o3 = i * 3, o4 = i * 4;
        PO[o3] = x; PO[o3 + 1] = y; PO[o3 + 2] = z;
        PC[o4] = r; PC[o4 + 1] = g; PC[o4 + 2] = b; PC[o4 + 3] = a;
        PS[i] = size;
      } else {
        const o4 = (i - nPts) * 4;
        QP[o4] = x; QP[o4 + 1] = y; QP[o4 + 2] = z; QP[o4 + 3] = size;
        QC[o4] = r; QC[o4 + 1] = g; QC[o4 + 2] = b; QC[o4 + 3] = a;
        QR[o4] = F.rot[i]; QR[o4 + 1] = t === T_MIST || t === T_ASH ? F.ph[i] : time * 2.2 + F.ph[i];
        QR[o4 + 2] = t === T_LEAF ? 0 : t === T_ASH ? 1 : 2;
        QR[o4 + 3] = t === T_MIST ? F.e[i] : t === T_LEAF ? 0.55 : 1;
      }
    }
    this.pPos.needsUpdate = true; this.pCol.needsUpdate = true; this.pSize.needsUpdate = true;
    if (this.nQuad) { this.qPos.needsUpdate = true; this.qCol.needsUpdate = true; this.qRot.needsUpdate = true; }
  }

  dispose() {
    this.scene.remove(this.group);
    this.points.geometry.dispose(); this.pointMat.dispose();
    this.quads.geometry.dispose(); this.quadMat.dispose();
  }
}

export function createAmbient(scene, opts = {}) { return new Ambient(scene, opts); }
export { Ambient };
