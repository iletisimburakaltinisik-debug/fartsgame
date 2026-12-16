// Phase 8 effects (loot, economy, torches, hero abilities). Registered into the same EFFECTS table.
// Params are documented in docs/TEAM_NOTES.md ([vfx] Phase 8).
import * as THREE from 'three';
import { TILE as T } from './textures.js';
import { hot, mixc } from './particles.js';
import { reg, rate, puffs, sparks, glow, fl, smooth } from './effects.js';

const TAU = Math.PI * 2;
const { sin, cos, min, max } = Math;

/** 1 while running, falls to 0 over `d` s after stop (<= 0 means finished). */
function fadeOut(h, d = 0.45) {
  if (!h.stopped) return 1;
  if (h.tStop === undefined) h.tStop = h.age;
  return 1 - (h.age - h.tStop) / d;
}

// ---------------------------------------------------------------- light pillar mesh (soft beam)
let _cyl = null, _pillarMat = null;
function pillarMaterial() {
  if (_pillarMat) return _pillarMat;
  _pillarMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: 1 }, uTime: { value: 0 }, uTop: { value: 0.5 } },
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV; varying float vY; varying float vA;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = -mv.xyz; vY = position.y; vA = atan(position.x, position.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uAlpha; uniform float uTime; uniform float uTop;
      varying vec3 vN; varying vec3 vV; varying float vY; varying float vA;
      void main() {
        float f = abs(dot(normalize(vN), normalize(vV)));
        float body = pow(f, 1.8) * 0.28 + pow(f, 5.0) * 0.32;
        float up = smoothstep(0.0, 0.025, vY) * (1.0 - smoothstep(uTop, 1.0, vY));
        float band = 0.86 + 0.14 * sin(vY * 34.0 - uTime * 2.6 + vA * 2.0);
        float a = uAlpha * up * body * band;
        gl_FragColor = vec4(uColor * a, 1.0);
        if (a < 0.002) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
  });
  return _pillarMat;
}
class Pillar {
  constructor(fx, color, top = 0.5) {
    if (!_cyl) { _cyl = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true); _cyl.translate(0, 0.5, 0); }   // has normals
    this.fx = fx;
    this.mesh = new THREE.Mesh(_cyl, pillarMaterial().clone());
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false;
    this.u = this.mesh.material.uniforms; this.u.uTop.value = top;
    this.setColor(color);
    fx.group.add(this.mesh);
  }
  setColor(c) { const a = hot(c, 1); this.u.uColor.value.setRGB(min(a[0], 1.3), min(a[1], 1.3), min(a[2], 1.3)); }
  set(x, y, z, r, height, alpha, time) {
    this.mesh.position.set(x, y, z); this.mesh.scale.set(max(r, 1e-3), max(height, 1e-3), max(r, 1e-3));
    this.u.uAlpha.value = alpha; this.u.uTime.value = time; this.mesh.visible = alpha > 0.003;
  }
  dispose() { this.fx.group.remove(this.mesh); this.mesh.material.dispose(); }
}

// ---------------------------------------------------------------- loot_beam
reg('loot_beam', (fx, h) => {
  const s = h.scale, c = h.color ?? 0xffffff, H = (h.p.height ?? 9) * s, R = 0.42 * s;
  const pil = new Pillar(fx, c, 0.45);
  h.cleanup = () => pil.dispose();
  return (dt) => {
    const f = fadeOut(h);
    if (f <= 0) return false;
    const a = smooth(0, 0.5, h.age) * f, { x, y, z } = h.pos, gy = h.p.groundY ?? y;
    pil.set(x, gy, z, R, H, 0.8 * a, h.age);
    glow(fx, x, gy + 0.25, z, 1.0 * s, 1.0 * s, fl(dt), hot(c, 0.8), 0.22 * a);
    fx.gadd({ x, y: gy, z, life: fl(dt), s0: 2.6 * s, s1: 2.6 * s, tile: T.soft, c0: hot(c, 1.1), a0: 0.22 * a, fadeIn: 0.05 });
    fx.gadd({ x, y: gy, z, life: fl(dt), s0: 1.7 * s, s1: 1.7 * s, tile: T.ring, c0: hot(c, 1.3), a0: (0.35 + 0.15 * sin(h.age * 2.4)) * a, fadeIn: 0.05 });
    for (let i = rate(h, 'm', 5 * fx.q * a, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = Math.sqrt(fx.rnd()) * 0.5 * s;
      fx.add({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vy: 1.0 + fx.rnd() * 1.4, life: 2.2 + fx.rnd() * 1.2, s0: 0.2 * s, s1: 0.04, tile: T.sparkle, noise: 0.7, c0: hot(c, 1.6), c1: hot(c, 0.9), a0: 0.85, fadeIn: 0.25 });
    }
    return true;
  };
}, { duration: Infinity });

// ---------------------------------------------------------------- gold_pop
reg('gold_pop', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, c = h.color ?? 0xffc830, gy = h.gy, amount = Math.round(h.p.amount ?? 10);
  fx.add({ x, y, z, life: 0.28, s0: 0.5 * s, s1: 2.2 * s, tile: T.star, c0: hot(0xfff0b0, 1.9), c1: c, a0: 0.95, fadeIn: 0.05 });
  glow(fx, x, y, z, 0.6 * s, 2.0 * s, 0.4, hot(c, 1.2), 0.55);
  const n = fx.n(Math.min(14, 6 + (amount > 50 ? 4 : 0) + (amount > 200 ? 4 : 0)));
  for (let i = 0; i < n; i++) {
    const an = fx.rnd() * TAU, v = (1.2 + fx.rnd() * 2.2) * s;
    fx.add({ x, y, z, vx: cos(an) * v, vy: (3.2 + fx.rnd() * 3.4) * s, vz: sin(an) * v, life: 0.9 + fx.rnd() * 0.5, s0: (0.5 + fx.rnd() * 0.15) * s, s1: 0.4 * s, tile: T.sparkle, rot: fx.rnd() * 6, spin: (fx.rnd() - 0.5) * 18, grav: 15, drag: 0.4, floor: gy + 0.05, bounce: 0.45, c0: hot(0xffd860, 1.6), c1: hot(0xd89010, 1.0), a0: 1, a1: 0, hold: 0.55, fadeIn: 0 });
    if (i % 2 === 0) fx.add({ x, y, z, vx: cos(an) * v * 0.6, vy: (2 + fx.rnd() * 2) * s, vz: sin(an) * v * 0.6, life: 0.5, s0: 0.35 * s, s1: 0.05, tile: T.star, rot: fx.rnd() * 6, grav: 8, c0: hot(0xffffff, 1.8), c1: c, a0: 0.9, fadeIn: 0 });
  }
  fx.gadd({ x, y: gy, z, life: 0.5, s0: 0.3, s1: 2.0 * s, tile: T.ring, c0: hot(c, 1.5), a0: 0.7 });
  fx.text('+' + amount, x, y + 0.9 * s, z, 0xffd23a, 0.75 * s, 1.3, 1.5 * s);
  return () => false;
}, { air: true });

// ---------------------------------------------------------------- respawn
reg('respawn', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, c = h.color ?? 0xbfe4ff, gy = y, dur = 1.9, R = (h.p.radius ?? 1.6) * s;
  const pil = new Pillar(fx, c, 0.55);
  h.cleanup = () => pil.dispose();
  fx.add({ x, y: gy + 0.6, z, life: 0.4, s0: 1.5 * s, s1: 5 * s, tile: T.soft, c0: hot(0xffffff, 1.7), c1: c, a0: 0.9, fadeIn: 0.05 });
  fx.gadd({ x, y: gy, z, life: 0.9, s0: 0.5, s1: 2.8 * R, tile: T.wave, c0: hot(c, 1.5), a0: 0.85 });
  fx.gadd({ x, y: gy, z, life: 0.7, s0: 0.4, s1: 2.2 * R, tile: T.ring, c0: hot(0xffffff, 1.5), a0: 0.9 });
  fx.gadd({ x, y: gy, z, life: dur, hold: 0.4, s0: 1.8 * R, s1: 1.9 * R, rot: fx.rnd() * 6, spin: 1.0, tile: T.rune, c0: hot(c, 1.5), a0: 0.85, fadeIn: 0.12 });
  fx.light(x, gy + 2, z, c, 55, 11, 0.9);
  return (dt) => {
    const t = h.age / dur;
    if (t >= 1) return false;
    const a = smooth(0, 0.12, t) * (1 - smooth(0.62, 1, t));
    pil.set(x, gy, z, 0.6 * s * (0.85 + 0.25 * (1 - t)), 8 * s, 0.6 * a, h.age);
    glow(fx, x, gy + 0.3, z, 2.2 * s, 2.2 * s, fl(dt), hot(c, 1.0), 0.4 * a);
    if (t < 0.7) for (let i = rate(h, 'm', 46 * fx.q, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = R * (0.6 + 0.6 * fx.rnd());
      fx.add({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vx: -cos(an) * d * 1.5, vy: 2.5 + fx.rnd() * 3.5, vz: -sin(an) * d * 1.5, life: 0.7 + fx.rnd() * 0.5, s0: 0.24 * s, s1: 0.05, tile: T.sparkle, c0: hot(0xffffff, 1.8), c1: c, a0: 1, fadeIn: 0.2, drag: 0.5 });
    }
    return true;
  };
}, { duration: Infinity });

// ---------------------------------------------------------------- torch_flame (cheap: no real light)
reg('torch_flame', (fx, h) => {
  const s = h.scale, c = h.color ?? 0xff9a30, ph = fx.rnd() * 100, low = fx.quality === 'low';
  return (dt) => {
    const f = fadeOut(h, 0.3);
    if (f <= 0) return false;
    const { x, y, z } = h.pos, gy = h.p.groundY ?? 0;
    const fk = (0.82 + 0.18 * sin((h.age + ph) * 21) * sin((h.age + ph) * 8.3) + 0.08 * sin((h.age + ph) * 47)) * f;
    glow(fx, x, y + 0.1 * s, z, 0.9 * s * fk, 0.9 * s * fk, fl(dt), hot(0xffc070, 1.4), 0.7 * f);
    if (!low) glow(fx, x, y + 0.15 * s, z, 2.6 * s * fk, 2.6 * s * fk, fl(dt), hot(c, 0.9), 0.17 * f);
    if (y - gy < 5) fx.gadd({ x, y: gy, z, life: fl(dt), s0: 4.2 * s * fk, s1: 4.2 * s * fk, tile: T.soft, c0: hot(c, 0.9), a0: 0.1 * f, fadeIn: 0.05 });
    for (let i = rate(h, 'f', (low ? 9 : 15) * f, dt); i > 0; i--) {
      fx.add({ x: x + (fx.rnd() - 0.5) * 0.08 * s, y: y - 0.02, z: z + (fx.rnd() - 0.5) * 0.08 * s, vx: (fx.rnd() - 0.5) * 0.2, vy: (0.7 + fx.rnd() * 0.6) * s, vz: (fx.rnd() - 0.5) * 0.2, life: 0.38 + fx.rnd() * 0.18, s0: 0.62 * s, s1: 0.14 * s, tile: T.flame, rot: (fx.rnd() - 0.5) * 0.4, c0: hot(0xffc060, 1.3), c1: 0xc02000, a0: 0.9, noise: 0.5, drag: 0.5, fadeIn: 0.1 });
    }
    if (!low) for (let i = rate(h, 'e', 1.6 * f, dt); i > 0; i--) {
      fx.add({ x, y: y + 0.1 * s, z, vx: (fx.rnd() - 0.5) * 0.5, vy: 0.8 + fx.rnd() * 0.8, vz: (fx.rnd() - 0.5) * 0.5, life: 0.9 + fx.rnd() * 0.6, s0: 0.09 * s, s1: 0.02, tile: T.sparkle, noise: 2, grav: -0.2, c0: hot(0xffd070, 1.8), c1: 0xff3000, a0: 1 });
    }
    return true;
  };
}, { duration: Infinity });

// ---------------------------------------------------------------- fountain_aura
reg('fountain_aura', (fx, h) => {
  const s = h.scale, R = (h.p.radius ?? 1.8) * s, c = h.color ?? 0x6fd6ff, low = fx.quality === 'low';
  return (dt) => {
    const f = fadeOut(h, 0.6);
    if (f <= 0) return false;
    const a = smooth(0, 0.8, h.age) * f, { x, y, z } = h.pos;
    const pulse = 0.85 + 0.15 * sin(h.age * 1.7);
    fx.gadd({ x, y, z, life: fl(dt), s0: 3.0 * R * pulse, s1: 3.0 * R * pulse, tile: T.soft, c0: hot(c, 1.0), a0: 0.4 * a, fadeIn: 0.05 });
    if (!low) fx.gadd({ x, y, z, life: fl(dt), s0: 2.2 * R, s1: 2.2 * R, rot: h.age * 0.25, tile: T.rune, c0: hot(c, 1.3), a0: 0.4 * a, fadeIn: 0.05 });
    for (let i = rate(h, 'p', 0.45 * a, dt); i > 0; i--) fx.gadd({ x, y, z, life: 2.2, s0: 0.6 * R, s1: 2.3 * R, tile: T.ring, c0: hot(c, 1.3), a0: 0.4, fadeIn: 0.2 });
    for (let i = rate(h, 'm', 13 * fx.q * a, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = Math.sqrt(fx.rnd()) * R * 0.95;
      fx.add({ x: x + cos(an) * d, y: y + 0.15, z: z + sin(an) * d, vx: -sin(an) * 0.2, vy: 0.5 + fx.rnd() * 0.9, vz: cos(an) * 0.2, life: 1.5 + fx.rnd() * 1.0, s0: 0.3 * s, s1: 0.06, tile: T.sparkle, noise: 0.9, c0: hot(0xeaffff, 1.7), c1: hot(c, 1.0), a0: 0.9, fadeIn: 0.3 });
    }
    if (!low) for (let i = rate(h, 'w', 2.2 * a, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = Math.sqrt(fx.rnd()) * R * 0.8;
      fx.add({ x: x + cos(an) * d, y: y + 0.2, z: z + sin(an) * d, vy: 0.35 + fx.rnd() * 0.3, life: 2.4, s0: 0.9 * s, s1: 1.8 * s, tile: T.wisp, rot: fx.rnd() * 6, spin: 0.2, c0: hot(c, 1.1), a0: 0.18, noise: 0.5, fadeIn: 0.35 });
    }
    return true;
  };
}, { duration: Infinity });

// ---------------------------------------------------------------- aegis_ward (hex shield bubble mesh)
let _ico = null, _shieldMat = null;
function shieldMaterial() {
  if (_shieldMat) return _shieldMat;
  _shieldMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(1, 0.8, 0.3) }, uAlpha: { value: 1 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vObj; varying vec3 vN; varying vec3 vV;
      void main() {
        vObj = normalize(position); vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uAlpha; uniform float uTime;
      varying vec3 vObj; varying vec3 vN; varying vec3 vV;
      float hexEdge(vec2 p) {
        vec2 s = vec2(1.7320508, 1.0);
        vec4 hc = floor(vec4(p, p - vec2(1.0, 0.5)) / s.xyxy) + 0.5;
        vec4 hh = vec4(p - hc.xy * s, p - (hc.zw + 0.5) * s);
        vec2 q = dot(hh.xy, hh.xy) < dot(hh.zw, hh.zw) ? hh.xy : hh.zw;
        q = abs(q);
        float d = max(dot(q, normalize(vec2(1.0, 1.7320508))), q.x);
        return smoothstep(0.40, 0.49, d);
      }
      void main() {
        vec3 a3 = abs(vObj); vec2 p;
        if (a3.x > a3.y && a3.x > a3.z) p = vObj.yz; else if (a3.y > a3.z) p = vObj.xz; else p = vObj.xy;
        float e = hexEdge(p * 3.4);
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(f, 2.2);
        float sweep = smoothstep(0.55, 1.0, sin(vObj.y * 3.0 - uTime * 2.4 + vObj.x * 1.5));
        float a = uAlpha * (0.015 + rim * 0.2 + e * (0.08 + 0.2 * sweep + 0.1 * rim));
        gl_FragColor = vec4(uColor * a, 1.0);
        if (a < 0.002) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
  });
  return _shieldMat;
}
reg('aegis_ward', (fx, h) => {
  const s = h.scale, R = (h.p.radius ?? 1.45) * s, cy = (h.p.height ?? 0.95) * s, c = h.color ?? 0xffa430;
  if (!_ico) _ico = new THREE.IcosahedronGeometry(1, 3);   // has normals
  const mesh = new THREE.Mesh(_ico, shieldMaterial().clone());
  mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;
  const cc = hot(c, 1); mesh.material.uniforms.uColor.value.setRGB(min(cc[0], 1.2), min(cc[1], 1.2), min(cc[2], 1.2));
  fx.group.add(mesh);
  h.cleanup = () => { fx.group.remove(mesh); mesh.material.dispose(); };
  const x0 = h.pos.x, y0 = h.pos.y, z0 = h.pos.z;
  fx.add({ x: x0, y: y0 + cy, z: z0, life: 0.3, s0: 1.4 * R, s1: 3.6 * R, tile: T.soft, c0: hot(0xfff0b0, 1.6), c1: c, a0: 0.7, fadeIn: 0.05 });
  fx.gadd({ x: x0, y: y0, z: z0, life: 0.7, s0: 0.4, s1: 3.0 * R, tile: T.wave, c0: hot(c, 1.5), a0: 0.8 });
  return (dt) => {
    const f = fadeOut(h, 0.45);
    if (f <= 0) return false;
    const { x, y, z } = h.pos, t = h.age;
    const pop = t < 0.3 ? (0.55 + 0.6 * smooth(0, 0.3, t)) : 1.15 - 0.15 * smooth(0.3, 0.55, t);
    const k = pop * (1 + 0.012 * sin(t * 5)) * (f < 1 ? 0.9 + 0.1 * f : 1);
    mesh.position.set(x, y + cy, z); mesh.scale.setScalar(R * k); mesh.rotation.y = t * 0.35;
    const u = mesh.material.uniforms; u.uAlpha.value = smooth(0, 0.15, t) * f * (0.9 + 0.1 * sin(t * 6)); u.uTime.value = t;
    mesh.visible = u.uAlpha.value > 0.003;
    fx.gadd({ x, y, z, life: fl(dt), s0: 2.2 * R, s1: 2.2 * R, tile: T.soft, c0: hot(c, 1.0), a0: 0.25 * f, fadeIn: 0.05 });
    fx.gadd({ x, y, z, life: fl(dt), s0: 1.9 * R, s1: 1.9 * R, rot: -t * 0.7, tile: T.rune, c0: hot(c, 1.4), a0: 0.45 * f, fadeIn: 0.05 });
    for (let i = rate(h, 'm', 9 * fx.q * f, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, el = (fx.rnd() - 0.2) * 1.2, rr = R * cos(el);
      fx.add({ x: x + cos(an) * rr, y: y + cy + sin(el) * R, z: z + sin(an) * rr, vy: 0.4 + fx.rnd() * 0.5, life: 0.9, s0: 0.18 * s, s1: 0.03, tile: T.sparkle, c0: hot(0xfff0b0, 1.8), c1: c, a0: 0.9, fadeIn: 0.3 });
    }
    return true;
  };
}, { duration: 6 });

// ---------------------------------------------------------------- blood_roar
reg('blood_roar', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, R = h.p.radius ?? 5 * s, k = R / 5, c = h.color ?? 0xe02a18, gy = y, dur = 1.1;
  fx.add({ x, y: gy + 1.2, z, life: 0.3, s0: 1.4 * k, s1: 5.5 * k, tile: T.soft, c0: hot(0xff9060, 1.8), c1: c, a0: 0.9, fadeIn: 0.05 });
  fx.add({ x, y: gy + 1.2, z, life: 0.2, s0: 1.0 * k, s1: 3.2 * k, tile: T.star, c0: hot(0xffffff, 1.8), c1: c, a0: 0.9, fadeIn: 0.05 });
  fx.gadd({ x, y: gy, z, life: 0.7, s0: 0.5, s1: 2.5 * R, tile: T.wave, c0: hot(c, 1.7), a0: 0.95 });
  fx.gadd({ x, y: gy, z, life: 0.55, s0: 0.5, s1: 1.8 * R, tile: T.ring, c0: hot(0xffa070, 1.5), a0: 0.85 });
  fx.gadd({ x, y: gy, z, life: 1.4, hold: 0.35, s0: 1.7 * R, s1: 1.8 * R, rot: fx.rnd() * 6, spin: -0.8, tile: T.rune, c0: hot(0xe02010, 1.5), a0: 0.85, fadeIn: 0.1 });
  fx.gadd({ x, y: gy, z, life: 1.3, s0: 1.6 * R, s1: 1.3 * R, tile: T.soft, c0: hot(0xc01808, 1.0), a0: 0.35, fadeIn: 0.1 });
  fx.gnorm({ x, y: gy, z, life: 1.0, s0: 0.8, s1: 2.6 * R, tile: T.dustring, c0: 0x8a5a3a, a0: 0.4 });
  puffs(fx, x, gy, z, { n: fx.n(10), r: 0.5, sp: 4 * k, up: 0.8, s0: 0.7, s1: 2.2, life: 1.1, col: 0x8a6a4a, a: 0.4 });
  fx.light(x, gy + 1.5, z, 0xff3a20, 70, 13 * k, 0.7);
  return (dt) => {
    if (h.age >= dur) return false;
    for (let i = rate(h, 'm', 70 * fx.q * (1 - h.age / dur), dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = R * (0.2 + 0.8 * fx.rnd());
      fx.add({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vx: cos(an) * 0.6, vy: 2.2 + fx.rnd() * 3.2, vz: sin(an) * 0.6, life: 0.7 + fx.rnd() * 0.6, s0: 0.22 * k + 0.08, s1: 0.04, tile: T.sparkle, noise: 1.2, c0: hot(0xff8040, 1.8), c1: 0xb01008, a0: 1, fadeIn: 0.15 });
    }
    for (let i = rate(h, 's', 22 * fx.q, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = R * (0.7 + 0.35 * fx.rnd());
      fx.add({ x: x + cos(an) * d, y: gy + 0.2, z: z + sin(an) * d, vy: 3 + fx.rnd() * 2.5, life: 0.6, s0: 0.5 * k, s1: 0.25 * k, tile: T.streak, stretch: 0.9, c0: hot(0xff6030, 1.6), c1: 0x800808, a0: 0.7, fadeIn: 0.1 });
    }
    return true;
  };
}, { duration: Infinity });

// ---------------------------------------------------------------- rampage
reg('rampage', (fx, h) => {
  const c = h.color ?? 0xff4a1a, ph = fx.rnd() * 50, low = fx.quality === 'low';
  return (dt) => {
    const f = fadeOut(h, 0.6);
    if (f <= 0) return false;
    const s = h.scale, a = smooth(0, 0.5, h.age) * f, { x, y, z } = h.pos, gy = y, t = h.age + ph;
    const pulse = 0.8 + 0.2 * sin(t * 9) * sin(t * 3.1);
    const R = 1.5 * s;
    fx.gadd({ x, y: gy, z, life: fl(dt), s0: 3.4 * s * pulse, s1: 3.4 * s * pulse, tile: T.soft, c0: hot(c, 1.1), a0: 0.4 * a, fadeIn: 0.05 });
    fx.gadd({ x, y: gy, z, life: fl(dt), s0: 2.6 * s, s1: 2.6 * s, rot: t * 0.9, tile: T.rune, c0: hot(0xff3010, 1.5), a0: 0.6 * a, fadeIn: 0.05 });
    glow(fx, x, y + 1.0 * s, z, 2.6 * s * pulse, 2.6 * s * pulse, fl(dt), hot(c, 1.0), 0.36 * a);
    for (let i = rate(h, 'p', 0.9 * a, dt); i > 0; i--) fx.gadd({ x, y: gy, z, life: 0.9, s0: 0.8 * s, s1: 3.6 * s, tile: T.ring, c0: hot(0xff6a30, 1.5), a0: 0.55, fadeIn: 0.1 });
    for (let i = rate(h, 'f', (low ? 16 : 34) * a, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = R * (0.3 + 0.5 * fx.rnd());
      fx.add({ x: x + cos(an) * d, y: gy + 0.6 * s, z: z + sin(an) * d, vx: 0, vy: (1.6 + fx.rnd() * 1.6) * s, vz: 0, life: 0.6 + fx.rnd() * 0.35, s0: (1.0 + fx.rnd() * 0.5) * s, s1: 0.3 * s, tile: T.flame, rot: (fx.rnd() - 0.5) * 0.5, c0: hot(0xff6a20, 1.3), c1: 0xa01000, a0: 0.9, noise: 1.0, drag: 0.4, fadeIn: 0.15 });
    }
    for (let i = rate(h, 'e', (low ? 7 : 14) * a, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = R * (0.2 + 0.7 * fx.rnd());
      fx.add({ x: x + cos(an) * d, y: gy + 0.3 * s + fx.rnd() * 1.3 * s, z: z + sin(an) * d, vx: (fx.rnd() - 0.5) * 0.6, vy: 1.3 + fx.rnd() * 2.0, vz: (fx.rnd() - 0.5) * 0.6, life: 1.0 + fx.rnd() * 0.8, s0: 0.14 * s, s1: 0.03, tile: T.sparkle, noise: 2.2, grav: -0.3, c0: hot(0xffc060, 1.8), c1: 0xff2000, a0: 1 });
    }
    if (!low) for (let i = rate(h, 's', 2.5 * a, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = R * 0.5 * fx.rnd();
      fx.norm({ x: x + cos(an) * d, y: gy + 1.6 * s, z: z + sin(an) * d, vy: 1.0 + fx.rnd() * 0.8, life: 1.5 + fx.rnd() * 0.6, s0: 0.7 * s, s1: 1.8 * s, tile: T.smoke, rot: fx.rnd() * 6, c0: 0x3a1a14, c1: 0x2a2220, a0: 0.3, noise: 0.6, fadeIn: 0.3 });
    }
    return true;
  };
}, { duration: 6 });

// ---------------------------------------------------------------- sunlance
reg('sunlance', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, R = h.p.radius ?? 2.6 * s, k = R / 2.6, c = h.color ?? 0xffa020, gy = y, delay = max(0.15, h.p.delay ?? 1);
  const beam = new Pillar(fx, c, 0.6), core = new Pillar(fx, 0xffd890, 0.6), thin = new Pillar(fx, 0xffb848, 0.6);
  h.cleanup = () => { beam.dispose(); core.dispose(); thin.dispose(); };
  const BH = 45;
  let struck = false, tS = 0;
  const total = delay + 1.7;
  return (dt) => {
    const t = h.age;
    if (t >= total) return false;
    if (!struck) {
      const p = min(1, t / delay), e = p * p * (3 - 2 * p);
      fx.gadd({ x, y: gy, z, life: fl(dt), s0: 2.0 * R, s1: 2.0 * R, tile: T.ring, c0: hot(c, 1.5), a0: 0.55 + 0.35 * e, fadeIn: 0.05 });
      fx.gadd({ x, y: gy, z, life: fl(dt), s0: 2.0 * R * (1 - 0.8 * (1 - e)) , s1: 2.0 * R * (1 - 0.8 * (1 - e)), tile: T.ring, c0: hot(0xffffff, 1.4), a0: 0.4 * p, fadeIn: 0.05 });
      fx.gadd({ x, y: gy, z, life: fl(dt), s0: 2.5 * R, s1: 2.5 * R, tile: T.soft, c0: hot(c, 1.2), a0: 0.1 + 0.4 * e, fadeIn: 0.05 });
      fx.gadd({ x, y: gy, z, life: fl(dt), s0: 1.75 * R, s1: 1.75 * R, rot: t * 1.4, tile: T.rune, c0: hot(0xffe070, 1.5), a0: 0.35 + 0.45 * e, fadeIn: 0.05 });
      thin.set(x, gy, z, 0.07 * R, BH, 0.5 * smooth(0.2, 1, p), t);
      for (let i = rate(h, 'w', (10 + 30 * p) * fx.q, dt); i > 0; i--) {
        const an = fx.rnd() * TAU, d = R * (0.2 + 0.8 * fx.rnd());
        fx.add({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vy: 1.2 + fx.rnd() * 2.2 + 2 * p, life: 0.7, s0: 0.2 * k + 0.05, s1: 0.04, tile: T.sparkle, c0: hot(0xfff0b0, 1.7), c1: c, a0: 0.9, fadeIn: 0.2, noise: 0.5 });
      }
      if (t >= delay) {
        struck = true; tS = t; thin.set(0, 0, 0, 0, 0, 0, 0);
        fx.add({ x, y: gy + 0.8, z, life: 0.3, s0: 2 * k, s1: 9 * k, tile: T.soft, c0: hot(0xffffff, 2), c1: c, a0: 1, fadeIn: 0.03 });
        fx.add({ x, y: gy + 1.2, z, life: 0.25, s0: 1.5 * k, s1: 6 * k, tile: T.star, c0: hot(0xffffff, 2), c1: c, a0: 1, fadeIn: 0.03 });
        fx.gadd({ x, y: gy, z, life: 0.7, s0: 0.5, s1: 3.0 * R, tile: T.wave, c0: hot(0xffe080, 1.8), a0: 0.95 });
        fx.gadd({ x, y: gy, z, life: 0.5, s0: 0.5, s1: 2.0 * R, tile: T.ring, c0: hot(0xffffff, 1.6), a0: 0.9 });
        fx.gadd({ x, y: gy, z, life: 2.2, s0: 2.1 * R, s1: 1.8 * R, tile: T.soft, c0: hot(0xff8a20, 1.1), a0: 0.45, fadeIn: 0.05 });
        fx.gadd({ x, y: gy, z, life: 2.4, hold: 0.25, s0: 1.9 * R, s1: 1.9 * R, rot: fx.rnd() * 6, tile: T.cracks, c0: hot(0xff7a18, 1.5), a0: 0.8, fadeIn: 0.04 });
        fx.gnorm({ x, y: gy, z, life: 9, hold: 0.6, s0: 1.9 * R, s1: 2.0 * R, tile: T.blotch, rot: fx.rnd() * 6, c0: 0x120c08, a0: 0.68, fadeIn: 0.05 });
        sparks(fx, x, gy + 0.3, z, { n: fx.n(44), sp: 11 * k, flat: true, grav: 6, life: 0.6, c0: 0xffffff, c1: c, size: 0.22 * k + 0.05, floor: gy + 0.05, boost: 1.6 });
        puffs(fx, x, gy, z, { n: fx.n(10), r: R * 0.5, sp: 3 * k, up: 1.2, s0: 0.8, s1: 2.6, life: 1.4, col: 0x8a7a68, a: 0.4 });
        fx.light(x, gy + 3, z, 0xffe090, 160, 18 * k, 0.8);
      }
    } else {
      const u = t - tS, a = smooth(0, 0.12, u) * (1 - smooth(0.4, 1.0, u));
      const w = R * 0.5 * (1 + 0.05 * sin(t * 40));
      beam.set(x, gy, z, w, BH, 0.7 * a, t);
      core.set(x, gy, z, w * 0.35, BH, 0.5 * a, t * 1.5);
      glow(fx, x, gy + 0.5, z, 3.2 * R * a + 0.01, 3.2 * R * a + 0.01, fl(dt), hot(0xffd070, 1.2), 0.35 * a);
      if (u < 0.9) for (let i = rate(h, 'e', 50 * fx.q * (1 - u), dt); i > 0; i--) {
        const an = fx.rnd() * TAU, d = R * (0.1 + 0.9 * fx.rnd());
        fx.add({ x: x + cos(an) * d, y: gy + 0.2, z: z + sin(an) * d, vx: cos(an) * 0.5, vy: 2 + fx.rnd() * 5, vz: sin(an) * 0.5, life: 0.8 + fx.rnd() * 0.7, s0: 0.18 * k + 0.05, s1: 0.03, tile: T.sparkle, grav: 3, c0: hot(0xffe090, 1.8), c1: 0xff2000, a0: 1, noise: 1 });
      }
    }
    return true;
  };
}, { duration: Infinity });

// ---------------------------------------------------------------- grave_chill
function frostMotes(fx, x, y, z, s, n) {
  for (let i = 0; i < n; i++) {
    const an = fx.rnd() * TAU, d = 0.4 * s * Math.sqrt(fx.rnd());
    fx.add({ x: x + cos(an) * d, y: y + 0.1 + fx.rnd() * 1.2 * s, z: z + sin(an) * d, vx: (fx.rnd() - 0.5) * 0.4, vy: 0.3 + fx.rnd() * 0.8, vz: (fx.rnd() - 0.5) * 0.4, life: 0.9 + fx.rnd() * 0.6, s0: 0.2 * s, s1: 0.04, tile: i % 3 === 0 ? T.star : T.sparkle, rot: fx.rnd() * 6, c0: hot(0xe8ffff, 1.7), c1: 0x50c8e8, a0: 0.9, fadeIn: 0.2, noise: 0.6 });
  }
}
reg('grave_chill', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, R = h.p.radius ?? 5 * s, k = R / 5, c = h.color ?? 0x62e8dc, gy = y;
  // slow-marker mode: persistent frost motes on a follow target (no nova)
  if (h.p.slow) {
    h.duration = h.p.duration ?? 3;
    return (dt) => {
      const f = fadeOut(h, 0.4);
      if (f <= 0) return false;
      const { x: px, y: py, z: pz } = h.pos;
      fx.gadd({ x: px, y: py, z: pz, life: fl(dt), s0: 1.8 * s, s1: 1.8 * s, tile: T.soft, c0: hot(c, 1.0), a0: 0.3 * f, fadeIn: 0.05 });
      frostMotes(fx, px, py, pz, s, rate(h, 'm', 10 * fx.q * f, dt));
      return true;
    };
  }
  fx.add({ x, y: gy + 0.6, z, life: 0.35, s0: 1.4 * k, s1: 6 * k, tile: T.soft, c0: hot(0xe8ffff, 1.7), c1: c, a0: 0.8, fadeIn: 0.05 });
  fx.gadd({ x, y: gy, z, life: 0.8, s0: 0.5, s1: 2.5 * R, tile: T.wave, c0: hot(c, 1.6), a0: 0.9 });
  fx.gadd({ x, y: gy, z, life: 0.65, s0: 0.5, s1: 1.9 * R, tile: T.ring, c0: hot(0xcaffff, 1.5), a0: 0.9 });
  fx.gadd({ x, y: gy, z, life: 2.0, hold: 0.4, s0: 1.8 * R, s1: 1.9 * R, rot: fx.rnd() * 6, spin: 0.6, tile: T.rune, c0: hot(0x58b8ff, 1.5), a0: 0.8, fadeIn: 0.12 });
  fx.gadd({ x, y: gy, z, life: 3.6, hold: 0.45, s0: 1.9 * R, s1: 2.0 * R, rot: fx.rnd() * 6, tile: T.cracks, c0: hot(0x7af0e8, 1.3), a0: 0.7, fadeIn: 0.05 });
  fx.gadd({ x, y: gy, z, life: 3.0, hold: 0.3, s0: 1.8 * R, s1: 1.8 * R, tile: T.soft, c0: hot(0x3aa8c8, 0.9), a0: 0.3, fadeIn: 0.1 });
  fx.gnorm({ x, y: gy, z, life: 6, hold: 0.6, s0: 1.8 * R, s1: 1.9 * R, tile: T.blotch, rot: fx.rnd() * 6, c0: 0xcdeeee, a0: 0.22, fadeIn: 0.06 });
  for (let i = 0; i < fx.n(26); i++) {
    const an = fx.rnd() * TAU, d = R * (0.2 + 0.8 * fx.rnd()), v = 3 + fx.rnd() * 4;
    fx.norm({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vx: cos(an) * 0.8, vy: v, vz: sin(an) * 0.8, life: 0.8 + fx.rnd() * 0.4, s0: (0.2 + fx.rnd() * 0.25) * (0.6 + k * 0.4), s1: 0.12, tile: T.shard, rot: fx.rnd() * 6, spin: (fx.rnd() - 0.5) * 8, grav: 12, floor: gy + 0.05, c0: hot(0xd8ffff, 1.2), c1: hot(0x78d0e8, 0.9), a0: 1, a1: 0, hold: 0.5, fadeIn: 0 });
  }
  puffs(fx, x, gy, z, { n: fx.n(12), r: R * 0.6, sp: 2.5 * k, up: 0.4, s0: 1.0, s1: 3.0, life: 1.8, col: 0xbfe8ee, a: 0.3, noise: 0.4 });
  fx.light(x, gy + 1.5, z, 0x70e8ff, 55, 13 * k, 0.8);
  if (h.p.points) for (const p of h.p.points) frostMotes(fx, p.x, p.y, p.z, 1, fx.n(12));
  const dur = 1.6;
  return (dt) => {
    if (h.age >= dur) return false;
    for (let i = rate(h, 'm', 45 * fx.q * (1 - h.age / dur), dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = R * Math.sqrt(fx.rnd());
      fx.add({ x: x + cos(an) * d, y: gy + 1 + fx.rnd() * 3, z: z + sin(an) * d, vy: -0.4 - fx.rnd() * 0.8, life: 1.0 + fx.rnd() * 0.6, s0: 0.17 * k + 0.05, s1: 0.04, tile: T.sparkle, noise: 1, c0: hot(0xe8ffff, 1.7), c1: 0x58c8f0, a0: 0.9, fadeIn: 0.25 });
    }
    return true;
  };
}, { duration: Infinity });

// ---------------------------------------------------------------- bone_storm
reg('bone_storm', (fx, h) => {
  const c = h.color ?? 0x7affc0, low = fx.quality === 'low', N = low ? 5 : 8, ph = fx.rnd() * 6;
  return (dt) => {
    const f = fadeOut(h, 0.6);
    if (f <= 0) return false;
    const s = h.scale, a = smooth(0, 0.5, h.age) * f, { x, y, z } = h.pos, t = h.age, R = (h.p.radius ?? 2.1) * s, w = 3.4;
    fx.gadd({ x, y, z, life: fl(dt), s0: 2.2 * R, s1: 2.2 * R, rot: -t * 0.8, tile: T.rune, c0: hot(c, 1.3), a0: 0.55 * a, fadeIn: 0.05 });
    fx.gadd({ x, y, z, life: fl(dt), s0: 2.6 * R, s1: 2.6 * R, tile: T.soft, c0: hot(0x30c890, 0.9), a0: 0.28 * a, fadeIn: 0.05 });
    glow(fx, x, y + 0.9 * s, z, 2.0 * R, 2.0 * R, fl(dt), hot(c, 0.8), 0.14 * a);
    for (let i = 0; i < N; i++) {
      const ang = t * w + ph + (i / N) * TAU, band = i % 3;
      const rr = R * (0.8 + 0.18 * sin(t * 2.1 + i * 1.7)) * (0.8 + 0.2 * a);
      const yy = y + (0.25 + band * 0.62 + 0.25 * sin(t * 2.6 + i)) * s;
      const px = x + cos(ang) * rr, pz = z + sin(ang) * rr;
      fx.norm({ x: px, y: yy, z: pz, life: fl(dt), s0: 0.95 * s, s1: 0.95 * s, rot: ang * 2 + i, tile: T.shard, c0: hot(0xece4c4, 1.1), c1: hot(0xece4c4, 1.1), a0: 0.95 * a, fadeIn: 0.1 });
      fx.add({ x: px, y: yy, z: pz, vx: -sin(ang) * w * rr, vy: 0, vz: cos(ang) * w * rr, life: 0.22, s0: 0.38 * s, s1: 0.1 * s, tile: T.streak, stretch: 0.28, c0: hot(c, 1.6), c1: hot(0x2a9a80, 1.0), a0: 0.65 * a, fadeIn: 0.1 });
    }
    for (let i = rate(h, 'g', (low ? 3 : 7) * a, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = R * (0.4 + 0.6 * fx.rnd());
      fx.add({ x: x + cos(an) * d, y: y + 0.2 * s, z: z + sin(an) * d, vx: -sin(an) * 1.0, vy: 0.9 + fx.rnd() * 1.2, vz: cos(an) * 1.0, life: 1.0 + fx.rnd() * 0.5, s0: 0.2 * s, s1: 0.04, tile: T.sparkle, noise: 1, c0: hot(0xb0ffe0, 1.7), c1: 0x20a080, a0: 0.9, fadeIn: 0.2 });
    }
    if (!low) for (let i = rate(h, 'd', 3 * a, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = R * (0.6 + 0.5 * fx.rnd());
      fx.norm({ x: x + cos(an) * d, y: y + 0.15, z: z + sin(an) * d, vx: -sin(an) * 1.4, vy: 0.3, vz: cos(an) * 1.4, life: 1.2, s0: 0.5 * s, s1: 1.4 * s, tile: T.smoke, rot: fx.rnd() * 6, c0: 0x6a8a84, c1: 0x4a625e, a0: 0.2, fadeIn: 0.3, noise: 0.5 });
    }
    return true;
  };
}, { duration: 6 });

void mixc; void puffs;
