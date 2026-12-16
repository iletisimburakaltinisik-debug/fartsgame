// Effect recipes. Each recipe is (fx, handle) => update(dt) -> keepAlive.
// `fx` is the VFX instance (emit helpers), `h` the handle (pos, target, scale, color, age, stopped ...).
import * as THREE from 'three';
import { TILE as T } from './textures.js';
import { hot, mixc } from './particles.js';

const TAU = Math.PI * 2;
const { sin, cos, min, max, PI } = Math;
export const EFFECTS = {};
export const reg = (id, fn, opts = {}) => { EFFECTS[id] = { fn, ...opts }; };

// Saturated cores (review: bloom at threshold 1.35 washed soul and crystal glows to white).
// Additive colour intensity stays <= 1.6 and the only white is a tiny core sprite.
export const SOUL_GREEN = 0x7dffb0;
export const CRYSTAL_BLUE = 0x4db8ff;

const _d = new THREE.Vector3();
export function rate(h, key, r, dt) {
  h.acc = h.acc || {};
  const a = (h.acc[key] || 0) + r * dt, n = Math.floor(a);
  h.acc[key] = a - n;
  return n;
}
const pick = (fx, arr) => arr[Math.floor(fx.rnd() * arr.length) % arr.length];
export const smooth = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** dust / smoke puffs on the ground (normal blending) */
export function puffs(fx, x, y, z, { n = 6, r = 0.3, sp = 1.2, up = 0.5, s0 = 0.5, s1 = 1.5, life = 1.1, col = 0xa08a68, a = 0.5, drag = 2, noise = 0.6, tile = T.smoke } = {}) {
  for (let i = 0; i < n; i++) {
    const an = fx.rnd() * TAU, d = r * fx.rnd(), v = sp * (0.45 + fx.rnd() * 0.75);
    fx.norm({
      x: x + cos(an) * d, y: y + 0.1 + fx.rnd() * 0.15, z: z + sin(an) * d, vx: cos(an) * v, vy: up * (0.4 + fx.rnd()), vz: sin(an) * v,
      life: life * (0.75 + fx.rnd() * 0.5), s0: s0 * (0.7 + fx.rnd() * 0.6), s1: s1 * (0.75 + fx.rnd() * 0.5), tile, rot: fx.rnd() * TAU, spin: (fx.rnd() - 0.5) * 0.9,
      c0: hot(col, 1.12), c1: hot(col, 0.82), a0: a, a1: 0, drag, noise, fadeIn: 0.15,
    });
  }
}
/** streak sparks */
export function sparks(fx, x, y, z, { n = 10, sp = 5, up = 2, grav = 12, life = 0.4, c0 = 0xfff0c0, c1 = 0xff6a20, size = 0.2, stretch = 0.3, floor, flat = false, dx = 0, dz = 0, bias = 0, boost = 1.5 } = {}) {
  for (let i = 0; i < n; i++) {
    fx.dir(_d);
    let vx = _d.x + dx * bias, vy = flat ? 0.15 + fx.rnd() * 0.4 : _d.y * 0.6 + up * 0.25, vz = _d.z + dz * bias;
    const v = sp * (0.4 + fx.rnd() * 0.8);
    fx.add({
      x, y, z, vx: vx * v, vy: vy * v + (flat ? 0 : up * fx.rnd()), vz: vz * v, life: life * (0.6 + fx.rnd() * 0.8), s0: size * (0.7 + fx.rnd() * 0.6), s1: size * 0.3,
      tile: T.streak, stretch, drag: 1.4, grav, c0: hot(c0, boost), c1, a0: 1, a1: 0, floor, bounce: 0.3, fadeIn: 0,
    });
  }
}
export function glow(fx, x, y, z, s0, s1, life, c, a = 0.8, tile = T.soft) {
  fx.add({ x, y, z, life, s0, s1, tile, c0: c, c1: c, a0: a, a1: 0, fadeIn: 0.06 });
}

// ---------------------------------------------------------------- impacts
reg('hit_spark', (fx, h) => {
  const s = h.scale * 1.6, { x, y, z } = h.pos, c = h.color ?? 0xffd27a;
  let dx = 0, dz = 0;
  if (h.hasTarget) { dx = x - h.target.x; dz = z - h.target.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
  fx.add({ x, y, z, life: 0.17, s0: 0.5 * s, s1: 1.7 * s, rot: fx.rnd() * TAU, tile: T.star, c0: hot(0xffffff, 1.9), c1: c, a0: 1, fadeIn: 0.05 });
  glow(fx, x, y, z, 0.5 * s, 1.5 * s, 0.26, hot(c, 1.2), 0.8);
  sparks(fx, x, y, z, { n: fx.n(12), sp: 6.5 * s, up: 2, grav: 13, life: 0.38, c0: 0xfff0c0, c1: mixc(c, 0xff4010, 0.6), size: 0.2 * s, dx, dz, bias: 1.2 });
  for (let i = 0; i < fx.n(4); i++) fx.add({ x, y, z, vx: (fx.rnd() - 0.5) * 2 + dx, vy: fx.rnd() * 1.5, vz: (fx.rnd() - 0.5) * 2 + dz, life: 0.5 + fx.rnd() * 0.4, s0: 0.14 * s, s1: 0.03, tile: T.sparkle, grav: 4, drag: 1, c0: hot(c, 1.6), c1: 0xff3000, a0: 1 });
  return () => false;
}, { air: true });

reg('hit_blood', (fx, h) => {
  const s = h.scale * 1.6, { x, y, z } = h.pos, c = h.color ?? 0xa8101a, gy = h.gy;
  let dx = 0, dz = 0;
  if (h.hasTarget) { dx = x - h.target.x; dz = z - h.target.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
  for (let i = 0; i < fx.n(16); i++) {
    fx.dir(_d); const v = (2 + fx.rnd() * 4.5) * s;
    fx.norm({
      x, y, z, vx: (_d.x + dx * 1.4) * v, vy: (_d.y * 0.5 + 0.6) * v, vz: (_d.z + dz * 1.4) * v, life: 0.5 + fx.rnd() * 0.5, s0: (0.1 + fx.rnd() * 0.1) * s, s1: 0.06 * s,
      tile: T.streak, stretch: 0.14, grav: 15, drag: 0.4, c0: hot(c, 1.1), c1: hot(c, 0.55), a0: 0.95, a1: 0.6, floor: gy + 0.03, fadeIn: 0, rot: fx.rnd() * TAU,
    });
  }
  for (let i = 0; i < fx.n(4); i++) fx.norm({ x, y, z, vx: dx * 1.2 + (fx.rnd() - 0.5), vy: fx.rnd() * 0.8, vz: dz * 1.2 + (fx.rnd() - 0.5), life: 0.45, s0: 0.3 * s, s1: 1.0 * s, tile: T.smoke, rot: fx.rnd() * 6, c0: hot(c, 0.8), c1: hot(c, 0.5), a0: 0.4, drag: 3, fadeIn: 0.1 });
  fx.gnorm({ x: x + dx * 0.5 * s, y: gy, z: z + dz * 0.5 * s, life: 4.5, hold: 0.55, s0: 0.5 * s, s1: (0.8 + fx.rnd() * 0.5) * s, rot: fx.rnd() * TAU, tile: T.blotch, c0: hot(c, 0.7), c1: hot(c, 0.5), a0: 0.8, a1: 0, fadeIn: 0.04 });
  return () => false;
}, { air: true });

reg('hit_bone', (fx, h) => {
  const s = h.scale * 1.6, { x, y, z } = h.pos, c = h.color ?? 0xece4c4, gy = h.gy;
  let dx = 0, dz = 0;
  if (h.hasTarget) { dx = x - h.target.x; dz = z - h.target.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
  fx.add({ x, y, z, life: 0.14, s0: 0.4 * s, s1: 1.2 * s, tile: T.star, c0: hot(0xe8ffe8, 1.4), c1: 0x7affc0, a0: 0.9, fadeIn: 0.05 });
  for (let i = 0; i < fx.n(10); i++) {
    fx.dir(_d); const v = (2.5 + fx.rnd() * 4) * s;
    fx.norm({
      x, y, z, vx: (_d.x + dx) * v, vy: (_d.y * 0.5 + 0.7) * v, vz: (_d.z + dz) * v, life: 0.8 + fx.rnd() * 0.5, s0: (0.13 + fx.rnd() * 0.12) * s, s1: 0.1 * s, tile: T.shard,
      rot: fx.rnd() * TAU, spin: (fx.rnd() - 0.5) * 24, grav: 14, floor: gy + 0.04, bounce: 0.35, c0: hot(c, 1.1), c1: hot(c, 0.8), a0: 1, a1: 0, hold: 0.6, fadeIn: 0,
    });
  }
  puffs(fx, x, y - 0.3, z, { n: fx.n(3), r: 0.2, sp: 0.8, up: 0.5, s0: 0.35 * s, s1: 1.0 * s, life: 0.7, col: 0xd5ccb0, a: 0.4 });
  for (let i = 0; i < fx.n(5); i++) fx.add({ x, y, z, vx: (fx.rnd() - 0.5) * 1.5, vy: 0.5 + fx.rnd() * 1.5, vz: (fx.rnd() - 0.5) * 1.5, life: 0.8, s0: 0.14 * s, s1: 0.03, tile: T.sparkle, grav: -0.5, c0: 0x7affc0, c1: 0x20c070, a0: 0.9 });
  return () => false;
}, { air: true });

reg('dust_puff', (fx, h) => {
  const s = h.scale * 1.4, { x, y, z } = h.pos, c = h.color ?? 0xa08a68;
  puffs(fx, x, y, z, { n: fx.n(7), r: 0.35 * s, sp: 1.5 * s, up: 0.6 * s, s0: 0.5 * s, s1: 1.7 * s, life: 1.2, col: c, a: 0.55 });
  fx.gnorm({ x, y, z, life: 0.9, s0: 0.5 * s, s1: 3 * s, tile: T.dustring, c0: c, c1: c, a0: 0.3, a1: 0, rot: fx.rnd() * TAU });
  return () => false;
});
reg('footstep_dust', (fx, h) => {
  const s = h.scale * 1.6, { x, y, z } = h.pos, c = h.color ?? 0xa08a68;
  puffs(fx, x, y, z, { n: fx.n(3), r: 0.15 * s, sp: 0.55 * s, up: 0.3 * s, s0: 0.22 * s, s1: 0.65 * s, life: 0.7, col: c, a: 0.32 });
  return () => false;
});

// ---------------------------------------------------------------- projectile trails
/** shared projectile driver: ribbon trail + per-frame emitter; `end` runs once on arrival / stop */
function projectile(fx, h, cfg) {
  const tr = fx.trail(cfg.trail);
  h.cleanup = () => tr.dispose();
  let ended = false;
  return (dt) => {
    const done = h.stopped || h.arrived;
    if (!done) { tr.push(h.pos.x, h.pos.y, h.pos.z); if (cfg.frame) cfg.frame(fx, h, dt); }
    else if (!ended) { ended = true; tr.push(h.pos.x, h.pos.y, h.pos.z); if (cfg.end) cfg.end(fx, h); }
    return tr.update(dt) || !done;
  };
}
export const fl = (dt) => max(dt * 1.6, 0.03);

reg('arrow_trail', (fx, h) => {
  const s = h.scale * 1.4, c = h.color ?? 0xfff2d0;
  return projectile(fx, h, {
    trail: { life: 0.28, width: 0.16 * s, c0: hot(c, 1.3), c1: 0xb8a070, a0: 0.7, spacing: 0.25, taper: 1 },
    frame: (fx, h, dt) => { for (let i = rate(h, 'g', 14, dt); i > 0; i--) fx.add({ x: h.pos.x, y: h.pos.y, z: h.pos.z, vx: (fx.rnd() - 0.5) * 0.4, vy: (fx.rnd() - 0.5) * 0.4, vz: (fx.rnd() - 0.5) * 0.4, life: 0.3, s0: 0.07 * s, s1: 0.01, tile: T.sparkle, c0: hot(c, 1.3), a0: 0.8 }); },
  });
}, { speed: 30, tail: 0.35 });

reg('spear_trail', (fx, h) => {
  const s = h.scale * 1.2, c = h.color ?? 0xdfeaff;
  return projectile(fx, h, {
    trail: { life: 0.4, width: 0.3 * s, c0: hot(c, 1.4), c1: 0x8aa0d0, a0: 0.8, spacing: 0.2, taper: 1.2 },
    frame: (fx, h, dt) => {
      glow(fx, h.pos.x, h.pos.y, h.pos.z, 0.5 * s, 0.5 * s, fl(dt), hot(c, 1.0), 0.28);
      for (let i = rate(h, 'g', 22, dt); i > 0; i--) fx.add({ x: h.pos.x + (fx.rnd() - 0.5) * 0.15, y: h.pos.y + (fx.rnd() - 0.5) * 0.15, z: h.pos.z + (fx.rnd() - 0.5) * 0.15, vx: -h.vel.x * 0.05, vy: (fx.rnd() - 0.5), vz: -h.vel.z * 0.05, life: 0.35, s0: 0.14 * s, s1: 0.03, tile: T.streak, stretch: 0.3, c0: hot(c, 1.4), a0: 0.8 });
    },
  });
}, { speed: 24, tail: 0.45 });

reg('fireball_trail', (fx, h) => {
  const s = h.scale * 1.2, c = h.color ?? 0xff8a22;
  return projectile(fx, h, {
    trail: { life: 0.5, width: 0.75 * s, c0: hot(0xffe0a0, 1.5), c1: mixc(c, 0x601000, 0.6), a0: 0.85, spacing: 0.15, taper: 0.9 },
    frame: (fx, h, dt) => {
      const { x, y, z } = h.pos;
      fx.add({ x, y, z, life: fl(dt), s0: 1.7 * s, s1: 1.7 * s, tile: T.soft, c0: hot(c, 1.3), a0: 0.55, fadeIn: 0 });
      fx.add({ x, y, z, life: fl(dt), s0: 1.0 * s, s1: 1.0 * s, tile: T.flame, rot: (fx.rnd() - 0.5) * 0.6, c0: hot(0xfff0b0, 1.8), a0: 0.9, fadeIn: 0 });
      fx.add({ x, y, z, life: fl(dt), s0: 0.9 * s, s1: 0.9 * s, tile: T.star, rot: fx.rnd() * 6, c0: hot(0xffffff, 1.6), a0: 0.35, fadeIn: 0 });
      for (let i = rate(h, 'f', 38 * fx.q, dt); i > 0; i--) fx.add({ x: x + (fx.rnd() - 0.5) * 0.3, y: y + (fx.rnd() - 0.5) * 0.3, z: z + (fx.rnd() - 0.5) * 0.3, vx: -h.vel.x * 0.12 + (fx.rnd() - 0.5), vy: 0.5 + fx.rnd(), vz: -h.vel.z * 0.12 + (fx.rnd() - 0.5), life: 0.35 + fx.rnd() * 0.25, s0: 0.75 * s, s1: 0.15 * s, tile: T.flame, rot: (fx.rnd() - 0.5) * 0.7, c0: hot(0xffc060, 1.5), c1: 0xc02000, a0: 0.9, noise: 1.0 });
      for (let i = rate(h, 'e', 34 * fx.q, dt); i > 0; i--) fx.add({ x, y, z, vx: -h.vel.x * 0.1 + (fx.rnd() - 0.5) * 1.6, vy: 0.4 + fx.rnd() * 1.4, vz: -h.vel.z * 0.1 + (fx.rnd() - 0.5) * 1.6, life: 0.5 + fx.rnd() * 0.6, s0: 0.12 * s, s1: 0.03, tile: T.sparkle, grav: -1, noise: 2, c0: hot(0xffd070, 1.7), c1: 0xff2000, a0: 1 });
      for (let i = rate(h, 's', 14 * fx.q, dt); i > 0; i--) fx.norm({ x, y, z, vx: (fx.rnd() - 0.5) * 0.6, vy: 0.6 + fx.rnd() * 0.5, vz: (fx.rnd() - 0.5) * 0.6, life: 0.9 + fx.rnd() * 0.5, s0: 0.4 * s, s1: 1.3 * s, tile: T.smoke, rot: fx.rnd() * 6, spin: (fx.rnd() - 0.5), c0: 0x4a403a, c1: 0x2a2622, a0: 0.4, noise: 0.8, fadeIn: 0.2 });
      fx.light(x, y, z, 0xff8a30, 25, 8, 0.2, h);
    },
  });
}, { speed: 13, tail: 0.7 });

reg('spirit_bolt', (fx, h) => {
  const s = h.scale * 1.3, c = h.color ?? 0x55d0ff;
  return projectile(fx, h, {
    trail: { life: 0.45, width: 0.55 * s, c0: hot(0xe8fbff, 1.5), c1: mixc(c, 0x1030c0, 0.6), a0: 0.85, spacing: 0.12, taper: 0.9 },
    frame: (fx, h, dt) => {
      const { x, y, z } = h.pos;
      glow(fx, x, y, z, 1.5 * s, 1.5 * s, fl(dt), hot(c, 1.3), 0.6);
      fx.add({ x, y, z, life: fl(dt), s0: 0.65 * s, s1: 0.65 * s, tile: T.soft, c0: hot(0xffffff, 2), a0: 0.95, fadeIn: 0 });
      fx.add({ x, y, z, life: fl(dt), s0: 1.2 * s, s1: 1.2 * s, tile: T.star, rot: h.age * 3, c0: hot(0xcff4ff, 1.5), a0: 0.5, fadeIn: 0 });
      const vl = h.vel.length() || 1; _d.copy(h.vel).multiplyScalar(1 / vl);
      let ax = -_d.z, az = _d.x; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
      const bx = _d.y * az, by = _d.z * ax - _d.x * az, bz = -_d.y * ax;
      for (let k = 0; k < 2; k++) {
        const an = h.age * 17 + k * PI, r = 0.38 * s;
        fx.add({ x: x + (ax * cos(an) + bx * sin(an)) * r, y: y + (by * sin(an)) * r, z: z + (az * cos(an) + bz * sin(an)) * r, life: 0.32, s0: 0.2 * s, s1: 0.05, tile: T.soft, c0: hot(c, 1.8), c1: 0x2040ff, a0: 0.9, fadeIn: 0 });
      }
      for (let i = rate(h, 'w', 16 * fx.q, dt); i > 0; i--) fx.add({ x, y, z, vx: (fx.rnd() - 0.5) * 1.2, vy: (fx.rnd() - 0.2) * 1.2, vz: (fx.rnd() - 0.5) * 1.2, life: 0.55, s0: 0.4 * s, s1: 0.1, tile: T.wisp, rot: (fx.rnd() - 0.5), c0: hot(c, 1.4), c1: 0x2060ff, a0: 0.7, noise: 1.2 });
      fx.light(x, y, z, 0x55d0ff, 14, 7, 0.2, h);
    },
    end: (fx, h) => {
      const { x, y, z } = h.pos;
      if (!h.arrived) return;
      fx.add({ x, y, z, life: 0.2, s0: 0.8 * s, s1: 2.6 * s, tile: T.star, c0: hot(0xffffff, 1.9), c1: c, a0: 1, fadeIn: 0.05 });
      glow(fx, x, y, z, 1.0 * s, 3.0 * s, 0.4, hot(c, 1.2), 0.8);
      sparks(fx, x, y, z, { n: fx.n(16), sp: 5 * s, up: 1, grav: 5, life: 0.5, c0: 0xe8fbff, c1: 0x2060ff, size: 0.22 * s });
      fx.gadd({ x, y: h.gy, z, life: 0.5, s0: 0.5 * s, s1: 3 * s, tile: T.wave, c0: hot(c, 1.2), a0: 0.6 });
      fx.light(x, y, z, 0x55d0ff, 40, 8, 0.3);
    },
  });
}, { speed: 14, tail: 0.7, air: true });

reg('shadow_bolt', (fx, h) => {
  const s = h.scale * 1.3, c = h.color ?? 0xa040ff;
  return projectile(fx, h, {
    trail: { life: 0.5, width: 0.6 * s, c0: hot(0xd8a0ff, 1.4), c1: 0x3a1070, a0: 0.8, spacing: 0.14, taper: 0.9 },
    frame: (fx, h, dt) => {
      const { x, y, z } = h.pos;
      fx.norm({ x, y, z, life: fl(dt), s0: 0.95 * s, s1: 0.95 * s, tile: T.smoke, rot: h.age * 2, c0: 0x120620, c1: 0x120620, a0: 0.9, fadeIn: 0 });
      glow(fx, x, y, z, 2.2 * s, 2.2 * s, fl(dt), hot(c, 1.4), 0.75);
      fx.add({ x, y, z, life: fl(dt), s0: 0.5 * s, s1: 0.5 * s, tile: T.soft, c0: hot(0xe8c8ff, 2), a0: 0.8, fadeIn: 0 });
      for (let i = rate(h, 's', 26 * fx.q, dt); i > 0; i--) fx.norm({ x: x + (fx.rnd() - 0.5) * 0.3, y: y + (fx.rnd() - 0.5) * 0.3, z: z + (fx.rnd() - 0.5) * 0.3, vx: (fx.rnd() - 0.5) * 0.8, vy: 0.3 + fx.rnd() * 0.6, vz: (fx.rnd() - 0.5) * 0.8, life: 0.8 + fx.rnd() * 0.5, s0: 0.35 * s, s1: 1.1 * s, tile: T.smoke, rot: fx.rnd() * 6, spin: (fx.rnd() - 0.5), c0: 0x3a1a60, c1: 0x140824, a0: 0.5, noise: 1.2, fadeIn: 0.2 });
      for (let i = rate(h, 'm', 20 * fx.q, dt); i > 0; i--) fx.add({ x: x + (fx.rnd() - 0.5) * 0.4, y: y + (fx.rnd() - 0.5) * 0.4, z: z + (fx.rnd() - 0.5) * 0.4, vx: (fx.rnd() - 0.5) * 1.2, vy: fx.rnd() * 0.8, vz: (fx.rnd() - 0.5) * 1.2, life: 0.7, s0: 0.17 * s, s1: 0.03, tile: T.sparkle, c0: hot(0x5dffa8, 1.4), c1: 0x1a6040, a0: 0.8, noise: 2 });
      fx.light(x, y, z, 0xa040ff, 14, 7, 0.2, h);
    },
    end: (fx, h) => { if (h.arrived) EFFECTS.shadow_burst.fn(fx, Object.assign(Object.create(h), { scale: 0.55 * s, color: undefined })); },
  });
}, { speed: 11, tail: 0.8, air: true });

// ---------------------------------------------------------------- spells
reg('shadow_burst', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, c = h.color ?? 0xb060ff, R = 2.5 * s, gy = h.gy;
  fx.add({ x, y: y + 0.8 * s, z, life: 0.25, s0: 1 * s, s1: 5 * s, tile: T.soft, c0: hot(c, 2), a0: 0.9, fadeIn: 0.05 });
  fx.add({ x, y: y + 0.8 * s, z, life: 0.2, s0: 1.2 * s, s1: 3 * s, tile: T.star, c0: hot(0xf0d8ff, 2), a0: 1, fadeIn: 0.05, rot: 0.3 });
  fx.gadd({ x, y: gy, z, life: 0.55, s0: 0.5 * s, s1: 2.3 * R, tile: T.wave, c0: hot(c, 1.3), a0: 0.8 });
  fx.gadd({ x, y: gy, z, life: 1.3, hold: 0.45, s0: 1.8 * R, s1: 1.9 * R, rot: fx.rnd() * 6, spin: -0.7, tile: T.sigil, c0: hot(c, 1.1), a0: 0.85, fadeIn: 0.15 });
  fx.gnorm({ x, y: gy, z, life: 6, hold: 0.55, s0: 1.8 * R, s1: 1.8 * R, tile: T.blotch, rot: fx.rnd() * 6, c0: 0x120820, a0: 0.6, fadeIn: 0.05 });
  for (let i = 0; i < fx.n(30); i++) {
    const an = fx.rnd() * TAU, out = (2.5 + fx.rnd() * 4.5) * s, sw = (2 + fx.rnd() * 3) * s;
    fx.add({ x: x + cos(an) * 0.3, y: y + 0.2 + fx.rnd() * 0.8 * s, z: z + sin(an) * 0.3, vx: cos(an) * out - sin(an) * sw, vy: 0.5 + fx.rnd() * 2.2, vz: sin(an) * out + cos(an) * sw, life: 0.8 + fx.rnd() * 0.6, s0: (0.4 + fx.rnd() * 0.3) * s, s1: 0.1 * s, tile: pick(fx, [T.soft, T.wisp, T.sparkle]), rot: fx.rnd() * 6, c0: hot(c, 1.7), c1: 0x401880, a0: 0.9, drag: 2.2, noise: 1.5 });
  }
  for (let i = 0; i < fx.n(9); i++) {
    const an = fx.rnd() * TAU, o = fx.rnd() * 1.2 * s;
    fx.norm({ x: x + cos(an) * o, y: y + 0.3, z: z + sin(an) * o, vx: cos(an) * 1.2 * s, vy: 0.6 + fx.rnd() * 1.4, vz: sin(an) * 1.2 * s, life: 1.2 + fx.rnd() * 0.6, s0: 0.8 * s, s1: 2.4 * s, tile: T.smoke, rot: fx.rnd() * 6, spin: (fx.rnd() - 0.5), c0: 0x2c1448, c1: 0x120820, a0: 0.7, drag: 1.5, noise: 1, fadeIn: 0.12 });
  }
  for (let i = 0; i < fx.n(6); i++) fx.add({ x: x + (fx.rnd() - 0.5) * 2 * s, y: y + 0.2, z: z + (fx.rnd() - 0.5) * 2 * s, vx: 0, vy: 1.2 + fx.rnd(), vz: 0, life: 1.5, s0: 0.8 * s, s1: 1.1 * s, tile: T.wisp, rot: (fx.rnd() - 0.5) * 0.4, c0: hot(0x5dffa8, 1.2), c1: 0x2a9a6a, a0: 0.75, noise: 0.6, fadeIn: 0.2 });
  fx.light(x, y + 1, z, 0xa040ff, 45, 10, 0.5);
  return () => false;
}, { air: true });

reg('fireball_explode', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, c = h.color ?? 0xff8a22, gy = h.gy;
  fx.add({ x, y, z, life: 0.45, hold: 0.44, s0: 1.5 * s, s1: 5 * s, tile: T.star, rot: fx.rnd() * 6, c0: hot(0xffffff, 1.6), c1: 0xffd080, a0: 0.9, fadeIn: 0.04 }); // flash held ~0.2 s (review #16)
  fx.gnorm({ x, y: gy + 0.01, z, life: 0.9, hold: 0.5, s0: 1.7 * s, s1: 2.5 * s, tile: T.ring, c0: 0xff8a1a, a0: 0.9, fadeIn: 0.03 }); // orange ring decal, radius ~1.2 m (review #16)
  fx.add({ x, y, z, life: 0.45, s0: 1.6 * s, s1: 5 * s, tile: T.soft, c0: hot(0xffc060, 1.1), c1: c, a0: 0.6, fadeIn: 0.05 });
  for (let i = 0; i < fx.n(16); i++) {
    fx.dir(_d); const v = (1.5 + fx.rnd() * 4) * s;
    fx.add({ x, y, z, vx: _d.x * v, vy: abs(_d.y) * v * 0.8 + 0.6, vz: _d.z * v, life: 0.55 + fx.rnd() * 0.45, s0: (0.9 + fx.rnd() * 0.5) * s, s1: (2.4 + fx.rnd() * 1.2) * s, tile: T.smoke, rot: fx.rnd() * 6, spin: (fx.rnd() - 0.5) * 2, c0: hot(pick(fx, [0xff8a22, 0xff6a14, 0xff5a10]), 1.2), c1: 0x5a0c00, a0: 0.7, drag: 3, noise: 1.5, fadeIn: 0.05 });
  }
  for (let i = 0; i < fx.n(12); i++) {
    const an = fx.rnd() * TAU, d = fx.rnd() * 1.1 * s;
    fx.add({ x: x + cos(an) * d, y, z: z + sin(an) * d, vx: cos(an) * 1.5, vy: (2.5 + fx.rnd() * 3.5) * s, vz: sin(an) * 1.5, life: 0.5 + fx.rnd() * 0.4, s0: 1.5 * s, s1: 0.6 * s, tile: T.flame, rot: (fx.rnd() - 0.5) * 0.5, c0: hot(0xff7a1c, 1.2), c1: 0xa01800, a0: 0.9, drag: 1.5, noise: 1.2 });
  }
  sparks(fx, x, y, z, { n: fx.n(28), sp: 10 * s, up: 4, grav: 13, life: 0.7, c0: 0xffe0a0, c1: 0xff3000, size: 0.24 * s, floor: gy + 0.03 });
  for (let i = 0; i < fx.n(24); i++) {
    fx.dir(_d);
    fx.add({ x, y, z, vx: _d.x * 3 * s, vy: 1 + abs(_d.y) * 5 * s, vz: _d.z * 3 * s, life: 1 + fx.rnd() * 1.2, s0: 0.14 * s, s1: 0.03, tile: T.sparkle, grav: -0.8, drag: 1, noise: 2.5, c0: hot(0xffd070, 1.8), c1: 0xff2000, a0: 1, fadeIn: 0.05 });
  }
  for (let i = 0; i < fx.n(11); i++) {
    const an = fx.rnd() * TAU, d = fx.rnd() * 1.4 * s;
    fx.norm({ x: x + cos(an) * d, y: y + 0.5, z: z + sin(an) * d, vx: cos(an) * 1.0 * s, vy: (1.3 + fx.rnd() * 2) * s, vz: sin(an) * 1.0 * s, life: 1.8 + fx.rnd() * 1.0, s0: 1.2 * s, s1: 4.2 * s, tile: T.smoke, rot: fx.rnd() * 6, spin: (fx.rnd() - 0.5) * 0.6, c0: 0x3a322c, c1: 0x58504a, a0: 0.55, drag: 1, noise: 0.9, fadeIn: 0.1 });
  }
  fx.gadd({ x, y: gy, z, life: 0.5, s0: 1 * s, s1: 8 * s, tile: T.wave, c0: hot(c, 1.4), a0: 0.85 });
  fx.gadd({ x, y: gy, z, life: 1.8, hold: 0.1, s0: 4 * s, s1: 3 * s, tile: T.soft, c0: hot(0xff5a10, 1.1), a0: 0.55, fadeIn: 0.05 });
  fx.gnorm({ x, y: gy, z, life: 9, hold: 0.6, s0: 5 * s, s1: 5.2 * s, tile: T.blotch, rot: fx.rnd() * 6, c0: 0x120c08, a0: 0.7, fadeIn: 0.03 });
  fx.light(x, y + 1, z, 0xff8a30, 90, 14 * s, 0.55);
  return () => false;
}, { air: true });
const abs = Math.abs;

reg('chain_spark_arc', (fx, h) => {
  const c = h.color ?? 0x8fd0ff, s = h.scale;
  const pts = (h.p.points && h.p.points.length > 1 ? h.p.points : [h.pos, h.target || new THREE.Vector3(h.pos.x + 3, h.pos.y, h.pos.z)]).map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const g = fx.ribbon(), k = fx.ribbon(), b = fx.ribbon();
    segs.push({ g, k, b, a: pts[i], z: pts[i + 1], t0: i * 0.07, fired: false });
  }
  h.cleanup = () => segs.forEach((e) => { fx.ribbons.release(e.g); fx.ribbons.release(e.k); fx.ribbons.release(e.b); });
  let reroll = 0, ended = false;
  const dur = h.duration === Infinity ? 0.45 : h.duration;
  if (h.duration === Infinity) h.duration = dur + segs.length * 0.07;
  return (dt) => {
    reroll -= dt;
    const life = h.age;
    let any = false;
    for (const e of segs) {
      const t = (life - e.t0) / dur;
      if (t < 0) { any = true; continue; }
      if (t >= 1) { for (const r of [e.g, e.k, e.b]) if (r) r.n = 0; continue; }
      any = true;
      if (!e.fired) {
        e.fired = true;
        const { x, y, z } = e.z;
        fx.add({ x, y, z, life: 0.22, s0: 0.6 * s, s1: 2.2 * s, tile: T.star, rot: fx.rnd() * 6, c0: hot(0xffffff, 2), c1: c, a0: 1, fadeIn: 0.05 });
        glow(fx, x, y, z, 1 * s, 2.6 * s, 0.4, hot(c, 1.3), 0.7);
        sparks(fx, x, y, z, { n: fx.n(10), sp: 4 * s, up: 2, grav: 8, life: 0.45, c0: 0xffffff, c1: c, size: 0.2 * s });
        fx.light(x, y, z, 0x8fd0ff, 30, 8, 0.3);
        fx.gnorm({ x, y: h.gy, z, life: 4, hold: 0.5, s0: 0.5 * s, s1: 0.9 * s, tile: T.blotch, rot: fx.rnd() * 6, c0: 0x15110e, a0: 0.5, fadeIn: 0.05 });
      }
      const env = Math.pow(1 - t, 0.7) * (0.75 + 0.25 * fx.rnd());
      if (reroll <= 0 || !e.init) {
        e.init = true;
        fx.bolt(e.g, e.a, e.z, { amp: 0.1, width: 0.55 * s, color: c, alpha: 0.5 * env });
        fx.bolt(e.k, e.a, e.z, { amp: 0.1, width: 0.12 * s, color: 0xffffff, alpha: 1.4 * env });
        const m = new THREE.Vector3().lerpVectors(e.a, e.z, 0.3 + 0.4 * fx.rnd());
        const end = new THREE.Vector3((fx.rnd() - 0.5) * 2.2, (fx.rnd() - 0.4) * 1.4, (fx.rnd() - 0.5) * 2.2).add(m);
        fx.bolt(e.b, m, end, { segs: 10, amp: 0.2, width: 0.2 * s, color: c, alpha: 0.7 * env });
      } else {
        for (const r of [e.g, e.k, e.b]) if (r) for (let i = 0; i < r.n; i++) r.c[i * 4 + 3] *= 1;
      }
      for (const r of [e.g, e.k]) if (r) for (let i = 0; i < r.n; i++) r.c[i * 4 + 3] = r.c[i * 4 + 3] * 0.985 + 0;
      glow(fx, e.a.x, e.a.y, e.a.z, 1.2 * s, 1.2 * s, fl(dt), hot(c, 1.2), 0.25 * env);
    }
    if (reroll <= 0) reroll = 0.045;
    if (!any && !ended) ended = true;
    return any && !ended;
  };
}, { duration: Infinity, air: true });

reg('flame_burst', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, R = h.p.radius ?? 3.5 * s, k = R / 3.5, c = h.color ?? 0xff8a22, gy = h.gy, dur = 1.0;
  fx.add({ x, y: gy + 0.6, z, life: 0.25, s0: 2 * k, s1: 7 * k, tile: T.soft, c0: hot(0xffe0a0, 1.8), c1: c, a0: 0.9 });
  fx.gadd({ x, y: gy, z, life: 1.4, hold: 0.4, s0: 2 * R, s1: 2.05 * R, rot: fx.rnd() * 6, spin: 0.6, tile: T.rune, c0: hot(0xffa030, 1.5), a0: 0.9, fadeIn: 0.12 });
  fx.gadd({ x, y: gy, z, life: 0.55, s0: 0.5, s1: 2.5 * R, tile: T.wave, c0: hot(0xffb040, 1.5), a0: 0.85 });
  fx.gadd({ x, y: gy, z, life: 1.4, s0: 1.7 * R, s1: 1.5 * R, tile: T.soft, c0: hot(0xff5a10, 1.1), a0: 0.45, fadeIn: 0.1 });
  fx.gnorm({ x, y: gy, z, life: 8, hold: 0.6, s0: 1.9 * R, s1: 2.0 * R, tile: T.blotch, rot: fx.rnd() * 6, c0: 0x15100a, a0: 0.62, fadeIn: 0.1 });
  sparks(fx, x, gy + 0.3, z, { n: fx.n(36), sp: 12 * k, flat: true, grav: 4, life: 0.5, c0: 0xffe0a0, c1: 0xff4000, size: 0.22 * k, floor: gy + 0.05 });
  fx.light(x, gy + 2, z, 0xff8a30, 100, 16 * k, 0.9);
  h.cleanup = null;
  return (dt) => {
    if (h.age < dur) {
      for (let i = rate(h, 'f', 130 * fx.q, dt); i > 0; i--) {
        const an = fx.rnd() * TAU, d = Math.sqrt(fx.rnd()) * R * 0.88;
        fx.add({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vx: 0, vy: (3.5 + fx.rnd() * 5) * (0.7 + 0.3 * k), vz: 0, life: 0.55 + fx.rnd() * 0.45, s0: (1.8 + fx.rnd() * 1.0) * k, s1: 0.9 * k, tile: T.flame, rot: (fx.rnd() - 0.5) * 0.5, c0: hot(0xff7a1c, 1.2), c1: 0xb01800, a0: 0.9, drag: 0.6, noise: 1.0 });
      }
      for (let i = rate(h, 'c', 40 * fx.q, dt); i > 0; i--) fx.add({ x: x + (fx.rnd() - 0.5) * R * 0.5, y: gy + 0.2, z: z + (fx.rnd() - 0.5) * R * 0.5, vx: 0, vy: 6 + fx.rnd() * 4, vz: 0, life: 0.5, s0: 1.8 * k, s1: 0.8 * k, tile: T.soft, c0: hot(0xffc060, 1.5), a0: 0.55, noise: 0.8 });
      for (let i = rate(h, 'e', 60 * fx.q, dt); i > 0; i--) {
        const an = fx.rnd() * TAU, d = Math.sqrt(fx.rnd()) * R;
        fx.add({ x: x + cos(an) * d, y: gy + 0.2, z: z + sin(an) * d, vx: 0, vy: 3 + fx.rnd() * 5, vz: 0, life: 0.9 + fx.rnd() * 0.8, s0: 0.14 * k, s1: 0.03, tile: T.sparkle, grav: -1, noise: 3, c0: hot(0xffd070, 1.8), c1: 0xff2000, a0: 1 });
      }
      if (h.age > 0.15) for (let i = rate(h, 's', 22 * fx.q, dt); i > 0; i--) {
        const an = fx.rnd() * TAU, d = Math.sqrt(fx.rnd()) * R * 0.5;
        fx.norm({ x: x + cos(an) * d, y: gy + 3.5 * k, z: z + sin(an) * d, vx: (fx.rnd() - 0.5), vy: 1.5 + fx.rnd() * 1.5, vz: (fx.rnd() - 0.5), life: 1.4 + fx.rnd(), s0: 1.5 * k, s1: 4 * k, tile: T.smoke, rot: fx.rnd() * 6, c0: 0x3a2e26, c1: 0x4a423c, a0: 0.45, noise: 0.8, fadeIn: 0.2 });
      }
      fx.light(x, gy + 2.5, z, 0xff8a30, 55 * (1 - h.age / dur * 0.5), 14 * k, 0.15, h);
    }
    return h.age < dur;
  };
}, { duration: Infinity, air: false });

reg('raise_bones', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, R = h.p.radius ?? 2 * s, k = R / 2, c = h.color ?? 0x5dffa8, gy = h.gy, dur = 0.9;
  fx.gadd({ x, y: gy, z, life: 1.7, hold: 0.45, s0: 2.5 * R, s1: 2.6 * R, rot: fx.rnd() * 6, spin: -0.6, tile: T.rune, c0: hot(c, 1.5), a0: 0.9, fadeIn: 0.2 });
  fx.gadd({ x, y: gy, z, life: 1.5, hold: 0.35, s0: 1.5 * R, s1: 1.55 * R, rot: 1, spin: 0.9, tile: T.sigil, c0: hot(c, 1.2), a0: 0.6, fadeIn: 0.2 });
  fx.gadd({ x, y: gy, z, life: 1.5, s0: 2 * R, s1: 1.6 * R, tile: T.soft, c0: hot(c, 0.8), a0: 0.4, fadeIn: 0.25 });
  fx.gnorm({ x, y: gy, z, life: 7, hold: 0.6, s0: 2.2 * R, s1: 2.2 * R, tile: T.cracks, rot: fx.rnd() * 6, c0: 0x07040c, a0: 0.9, fadeIn: 0.05 });
  fx.gadd({ x, y: gy, z, life: 1.2, hold: 0.2, s0: 2.2 * R, s1: 2.2 * R, tile: T.cracks, rot: 0, c0: hot(c, 1.4), a0: 0.55, fadeIn: 0.1 });
  puffs(fx, x, gy, z, { n: fx.n(10), r: R * 0.9, sp: 0.8 * k, up: 0.8, s0: 0.8 * k, s1: 2 * k, life: 1.3, col: 0x6a5a78, a: 0.4 });
  fx.light(x, gy + 1, z, 0x5dffa8, 50, 9, 1.2);
  return (dt) => {
    if (h.age < dur) {
      for (let i = rate(h, 'b', 28 * fx.q, dt); i > 0; i--) {
        const an = fx.rnd() * TAU, d = Math.sqrt(fx.rnd()) * R * 0.85;
        fx.norm({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vx: (fx.rnd() - 0.5) * 1.5, vy: (4 + fx.rnd() * 4) * (0.7 + 0.3 * k), vz: (fx.rnd() - 0.5) * 1.5, life: 1.0 + fx.rnd() * 0.6, s0: (0.2 + fx.rnd() * 0.2) * k, s1: 0.18 * k, tile: T.shard, rot: fx.rnd() * TAU, spin: (fx.rnd() - 0.5) * 14, grav: 14, floor: gy + 0.04, bounce: 0.3, c0: 0xf2ecd0, c1: 0xc8c0a0, a0: 1, hold: 0.6, fadeIn: 0 });
      }
      for (let i = rate(h, 'm', 55 * fx.q, dt); i > 0; i--) {
        const an = fx.rnd() * TAU, d = R * (0.4 + 0.5 * fx.rnd());
        fx.add({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vx: -sin(an) * 1.5, vy: 2.5 + fx.rnd() * 2.5, vz: cos(an) * 1.5, life: 0.9 + fx.rnd() * 0.5, s0: 0.28 * k, s1: 0.06, tile: T.sparkle, c0: hot(0x9affd0, 1.8), c1: 0x20a060, a0: 0.9, noise: 1.5 });
      }
      for (let i = rate(h, 'l', 20 * fx.q, dt); i > 0; i--) {
        const an = fx.rnd() * TAU, d = R * 0.9 * Math.sqrt(fx.rnd());
        fx.add({ x: x + cos(an) * d, y: gy + 0.3, z: z + sin(an) * d, vx: 0, vy: 5, vz: 0, life: 0.6, s0: 0.45 * k, s1: 0.25 * k, tile: T.streak, stretch: 0.9, c0: hot(c, 1.2), a0: 0.5 });
      }
    }
    return h.age < dur;
  };
}, { duration: Infinity });

reg('rallying_strike', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, R = h.p.radius ?? 4 * s, k = R / 4, c = h.color ?? 0xffd040, gy = h.gy;
  fx.add({ x, y: gy + 0.5, z, life: 0.3, s0: 2 * k, s1: 7 * k, tile: T.soft, c0: hot(0xfff0b0, 1.8), c1: c, a0: 0.9 });
  fx.add({ x, y: gy + 0.9, z, life: 0.22, s0: 1.5 * k, s1: 4 * k, tile: T.star, c0: hot(0xffffff, 2), a0: 1, fadeIn: 0.04 });
  fx.gadd({ x, y: gy, z, life: 0.65, s0: 0.5, s1: 2.5 * R, tile: T.wave, c0: hot(c, 1.6), a0: 0.9 });
  fx.gadd({ x, y: gy, z, life: 0.5, s0: 0.5, s1: 1.7 * R, tile: T.ring, c0: hot(0xffffff, 1.5), a0: 0.9 });
  fx.gadd({ x, y: gy, z, life: 1.2, hold: 0.35, s0: 1.8 * R, s1: 1.9 * R, rot: fx.rnd() * 6, spin: 0.8, tile: T.rune, c0: hot(0xffe070, 1.5), a0: 0.85, fadeIn: 0.12 });
  fx.gadd({ x, y: gy, z, life: 1.1, s0: 1.4 * R, s1: 1.2 * R, tile: T.soft, c0: hot(c, 0.9), a0: 0.4, fadeIn: 0.1 });
  for (let i = 0; i < fx.n(12); i++) {
    const an = fx.rnd() * TAU, d = fx.rnd() * 0.5 * R;
    fx.add({ x: x + cos(an) * d, y: gy + 0.2, z: z + sin(an) * d, vy: 9 + fx.rnd() * 3, life: 0.7, s0: 0.5 * k, s1: 0.3 * k, tile: T.streak, stretch: 0.9, c0: hot(0xfff0b0, 1.6), c1: c, a0: 0.8, fadeIn: 0.05 });
  }
  sparks(fx, x, gy + 0.3, z, { n: fx.n(40), sp: 14 * k, flat: true, grav: 2, life: 0.5, c0: 0xffffff, c1: c, size: 0.22 * k, floor: gy + 0.05, boost: 1.6 });
  for (let i = 0; i < fx.n(34); i++) {
    const an = fx.rnd() * TAU, d = fx.rnd() * R * 0.9;
    fx.add({ x: x + cos(an) * d, y: gy + 0.2, z: z + sin(an) * d, vx: 0, vy: 1.5 + fx.rnd() * 3, vz: 0, life: 0.9 + fx.rnd() * 0.8, s0: 0.3 * k, s1: 0.06, tile: T.sparkle, grav: -1, noise: 1.5, c0: hot(0xffe890, 1.8), c1: 0xff9010, a0: 1, fadeIn: 0.15 });
  }
  fx.light(x, gy + 1.5, z, 0xffd060, 80, 14 * k, 0.6);
  return () => false;
});

reg('earthshaker_slam', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, R = h.p.radius ?? 5 * s, k = R / 5, c = h.color ?? 0xb08a58, gy = h.gy;
  fx.add({ x, y: gy + 0.3, z, life: 0.2, s0: 2 * k, s1: 5 * k, tile: T.soft, c0: hot(0xffe8c0, 1.5), a0: 0.8 });
  fx.gadd({ x, y: gy, z, life: 0.55, s0: 0.5, s1: 2.3 * R, tile: T.wave, c0: hot(0xe0b078, 1.3), a0: 0.7 });
  fx.gnorm({ x, y: gy, z, life: 9, hold: 0.65, s0: 2.1 * R, s1: 2.1 * R, tile: T.cracks, rot: fx.rnd() * 6, c0: 0x120a06, a0: 0.9, fadeIn: 0.03 });
  fx.gnorm({ x, y: gy, z, life: 9, hold: 0.65, s0: 1.2 * R, s1: 1.2 * R, tile: T.blotch, rot: fx.rnd() * 6, c0: 0x2a1c10, a0: 0.5, fadeIn: 0.03 });
  fx.gadd({ x, y: gy, z, life: 1.0, s0: 2.1 * R, s1: 2.1 * R, tile: T.cracks, rot: 0, c0: hot(0xffa040, 1.2), a0: 0.5, hold: 0.0, fadeIn: 0.05 });
  for (let i = 0; i < fx.n(26); i++) {
    const an = (i / fx.n(26)) * TAU + fx.rnd() * 0.3, v = (R * 3.0) * (0.6 + fx.rnd() * 0.5);
    fx.norm({ x: x + cos(an) * 0.6, y: gy + 0.2, z: z + sin(an) * 0.6, vx: cos(an) * v, vy: 0.6 + fx.rnd() * 1.5, vz: sin(an) * v, life: 1.1 + fx.rnd() * 0.8, s0: 0.9 * k, s1: 3 * k, tile: T.smoke, rot: fx.rnd() * 6, spin: (fx.rnd() - 0.5), c0: hot(c, 1.2), c1: hot(c, 0.85), a0: 0.6, drag: 3.2, noise: 0.8, fadeIn: 0.1 });
  }
  for (let i = 0; i < fx.n(7); i++) fx.norm({ x: x + (fx.rnd() - 0.5), y: gy + 0.3, z: z + (fx.rnd() - 0.5), vx: (fx.rnd() - 0.5), vy: 1.6 + fx.rnd() * 2.2, vz: (fx.rnd() - 0.5), life: 1.3, s0: 1.2 * k, s1: 3.2 * k, tile: T.smoke, rot: fx.rnd() * 6, c0: hot(c, 1.1), c1: hot(c, 0.8), a0: 0.5, drag: 1, noise: 0.8, fadeIn: 0.1 });
  for (let i = 0; i < fx.n(26); i++) {
    const an = fx.rnd() * TAU, v = (1 + fx.rnd() * 4) * k;
    fx.norm({ x: x + cos(an) * 0.5, y: gy + 0.2, z: z + sin(an) * 0.5, vx: cos(an) * v, vy: (5 + fx.rnd() * 6) * (0.7 + 0.3 * k), vz: sin(an) * v, life: 1.3 + fx.rnd() * 0.6, s0: (0.22 + fx.rnd() * 0.3) * k, s1: 0.2 * k, tile: T.shard, rot: fx.rnd() * TAU, spin: (fx.rnd() - 0.5) * 16, grav: 20, floor: gy + 0.05, bounce: 0.3, c0: pick(fx, [0x8a7a68, 0x6a5a48, 0xa09080]), c1: 0x5a4a3a, a0: 1, hold: 0.7, fadeIn: 0 });
  }
  sparks(fx, x, gy + 0.3, z, { n: fx.n(22), sp: 9 * k, flat: true, grav: 4, life: 0.4, c0: 0xffd8a0, c1: 0xc06a20, size: 0.2 * k, floor: gy + 0.05 });
  fx.light(x, gy + 1, z, 0xffc070, 55, 12 * k, 0.4);
  return () => false;
});

reg('soul_drain', (fx, h) => {
  const s = h.scale, c = h.color ?? SOUL_GREEN, A = h.pos, B = h.target || new THREE.Vector3(A.x + 3, A.y, A.z);
  const g = fx.ribbon(), k = fx.ribbon();
  h.cleanup = () => { fx.ribbons.release(g); fx.ribbons.release(k); };
  const dur = h.duration === Infinity ? 0.9 : h.duration; if (h.duration === Infinity) h.duration = dur;
  glow(fx, B.x, B.y, B.z, 1 * s, 3 * s, 0.4, hot(c, 1.0), 0.45);
  fx.norm({ x: B.x, y: B.y, z: B.z, life: 0.7, s0: 0.8 * s, s1: 2.2 * s, tile: T.smoke, c0: 0x153a2a, c1: 0x0a2018, a0: 0.5 });
  return (dt) => {
    const t = h.age / dur, env = min(1, h.age / 0.12) * min(1, max(0, (dur - h.age) / 0.25));
    const n = 26, dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, len = Math.hypot(dx, dy, dz) || 1;
    const px = -dz / (Math.hypot(dx, dz) || 1), pz = dx / (Math.hypot(dx, dz) || 1);
    for (const [r, w, col, a] of [[g, 0.5 * s, c, 0.5], [k, 0.09 * s, hot(c, 1.3), 0.9]]) {
      if (!r) continue;
      r.n = n;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1), wave = sin(u * 9 - h.age * 14) * 0.22 * sin(PI * u) * (1 + 0.5 * sin(h.age * 7));
        r.set(i, A.x + dx * u + px * wave, A.y + dy * u + 0.25 * sin(u * 6 + h.age * 9) * sin(PI * u), A.z + dz * u + pz * wave, w * (0.6 + 0.4 * sin(PI * u)), mixc(col, c, 0.0), a * env * (0.5 + 0.5 * sin(PI * u)));
      }
    }
    if (!h.stopped) {
      for (let i = rate(h, 'w', 38 * fx.q, dt); i > 0; i--) {
        const sp = len / (0.45 + fx.rnd() * 0.25), j = 0.6;
        fx.add({ x: B.x + (fx.rnd() - 0.5) * j, y: B.y + (fx.rnd() - 0.5) * j, z: B.z + (fx.rnd() - 0.5) * j, vx: dx * -sp / len, vy: -dy * sp / len + (fx.rnd() - 0.3), vz: dz * -sp / len, life: len / sp * 0.95, s0: 0.3 * s, s1: 0.12 * s, tile: T.sparkle, c0: hot(c, 1.4), c1: 0x20c060, a0: 0.8, noise: 2, fadeIn: 0.1 });
      }
      for (let i = rate(h, 'g', 22 * fx.q, dt); i > 0; i--) {
        const an = fx.rnd() * TAU, r = 0.9 * s;
        fx.add({ x: A.x + cos(an) * r, y: A.y + (fx.rnd() - 0.5) * 0.6, z: A.z + sin(an) * r, vx: -cos(an) * 1.5, vy: 0.3, vz: -sin(an) * 1.5, life: 0.5, s0: 0.22 * s, s1: 0.05, tile: T.soft, c0: hot(c, 1.3), a0: 0.8 });
      }
      glow(fx, A.x, A.y, A.z, 1.1 * s, 1.1 * s, fl(dt), hot(c, 1.0), 0.3 * env);
      glow(fx, B.x, B.y, B.z, 1.0 * s, 1.0 * s, fl(dt), hot(c, 1.0), 0.25 * env);
    }
    return t < 1;
  };
}, { duration: Infinity, air: true });

// ---------------------------------------------------------------- feedback
reg('levelup', (fx, h) => {
  const s = h.scale * 1.25, { x, y, z } = h.pos, c = h.color ?? 0xffd860, gy = h.gy, dur = 1.1;
  fx.gadd({ x, y: gy, z, life: 0.85, s0: 0.6, s1: 4.2 * s, tile: T.ring, c0: hot(c, 1.7), a0: 0.95 });
  fx.gadd({ x, y: gy, z, life: 0.9, s0: 0.4, s1: 3 * s, tile: T.wave, c0: hot(0xfff0c0, 1.4), a0: 0.55 });
  fx.gadd({ x, y: gy, z, life: 1.7, hold: 0.4, s0: 2.6 * s, s1: 2.7 * s, rot: 0, spin: 1.1, tile: T.rune, c0: hot(c, 1.6), a0: 0.9, fadeIn: 0.15 });
  fx.gadd({ x, y: gy, z, life: 1.4, s0: 2.8 * s, s1: 2.2 * s, tile: T.soft, c0: hot(c, 0.9), a0: 0.5, fadeIn: 0.1 });
  fx.add({ x, y: gy + 0.6, z, life: 0.35, s0: 1 * s, s1: 4 * s, tile: T.star, c0: hot(0xffffff, 2), c1: c, a0: 1, fadeIn: 0.05 });
  for (let i = 0; i < fx.n(18); i++) {
    const an = fx.rnd() * TAU, v = 1.5 + fx.rnd() * 3;
    fx.add({ x, y: gy + 0.3, z, vx: cos(an) * v, vy: 2 + fx.rnd() * 4, vz: sin(an) * v, life: 0.9 + fx.rnd() * 0.5, s0: 0.28 * s, s1: 0.06, tile: T.sparkle, grav: 4, drag: 1, c0: hot(0xfff0b0, 1.8), c1: 0xff9010, a0: 1 });
  }
  fx.light(x, gy + 1.2, z, 0xffd060, 45, 8, 0.9);
  return (dt) => {
    if (h.age < dur) {
      for (let i = rate(h, 'p', 36 * fx.q, dt); i > 0; i--) {
        const an = fx.rnd() * TAU, d = 0.35 * s * (0.5 + 0.7 * fx.rnd());
        fx.add({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vy: 4.5 + fx.rnd() * 3, life: 0.65, s0: 0.3 * s, s1: 0.18 * s, tile: T.streak, stretch: 1.0, c0: hot(0xfff4c0, 1.8), c1: c, a0: 0.75, fadeIn: 0.1 });
      }
      for (let i = rate(h, 'k', 44 * fx.q, dt); i > 0; i--) {
        const an = fx.rnd() * TAU, d = 0.75 * s;
        fx.add({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vx: -sin(an) * 1.6, vy: 1.4 + fx.rnd() * 2.6, vz: cos(an) * 1.6, life: 1.0 + fx.rnd() * 0.4, s0: 0.3 * s, s1: 0.06, tile: T.sparkle, c0: hot(0xffe890, 1.9), c1: 0xffa020, a0: 1, noise: 0.8 });
      }
    }
    return h.age < dur;
  };
});

reg('heal', (fx, h) => {
  const s = h.scale * 1.3, { x, y, z } = h.pos, gy = h.gy, dur = 1.0;
  const CORE = 0xffe9a0, RIM = 0xff7ab8; // review #5: warm gold-white core, pink rim, readable on grass
  fx.gnorm({ x, y: gy, z, life: 0.9, hold: 0.5, s0: 0.55 * 1.3, s1: 3.9 * s * 1.3, tile: T.ring, c0: 0x0c5a2a, a0: 0.35 }); // dark underlay, slightly wider so it shows as an outline
  fx.gadd({ x, y: gy, z, life: 0.9, hold: 0.5, s0: 0.5 * 1.3, s1: 3.6 * s * 1.3, tile: T.ring, c0: hot(CORE, 1.0), c1: RIM, a0: 0.9 });
  fx.gadd({ x, y: gy, z, life: 1.3, s0: 3.2 * s, s1: 2 * s, tile: T.soft, c0: hot(CORE, 0.9), a0: 0.45, fadeIn: 0.15 });
  glow(fx, x, gy + 0.9, z, 1.4 * s, 2.4 * s, 0.7, hot(CORE, 0.9), 0.35);
  for (let i = 0; i < fx.n(5); i++) {
    const an = (i / 5) * TAU + fx.rnd(), d = (0.4 + fx.rnd() * 0.4) * s;
    fx.add({ x: x + cos(an) * d, y: gy + 0.2 + fx.rnd() * 0.8, z: z + sin(an) * d, vy: 0.9 + fx.rnd() * 0.8, life: 1.1 + fx.rnd() * 0.4, s0: 0.6 * s, s1: 0.42 * s, tile: T.plus, c0: hot(CORE, 1.5), c1: RIM, a0: 0.95, fadeIn: 0.2 });
  }
  return (dt) => {
    if (h.age < dur) for (let i = rate(h, 's', 38 * fx.q, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = 0.5 * s;
      fx.add({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vx: -sin(an) * 0.8, vy: 1.2 + fx.rnd() * 2, vz: cos(an) * 0.8, life: 0.9, s0: 0.32 * s, s1: 0.06, tile: T.sparkle, c0: hot(0xfff4c8, 1.8), c1: RIM, a0: 1, noise: 0.6 });
    }
    return h.age < dur;
  };
});

reg('mana', (fx, h) => {
  const s = h.scale * 1.3, { x, y, z } = h.pos, c = h.color ?? CRYSTAL_BLUE, gy = h.gy, dur = 1.0;
  // review #5: saturated blue core #3a8aff, ring #1a3cff at 60%, white sparkle; ground rings x1.3
  fx.gadd({ x, y: gy, z, life: 1.0, hold: 0.5, s0: 4 * s * 1.3, s1: 1.0 * s * 1.3, tile: T.ring, c0: hot(0x1a3cff, 1.0), a0: 0.6, fadeIn: 0.1 });
  fx.gadd({ x, y: gy, z, life: 1.3, hold: 0.3, s0: 2.6 * s * 1.3, s1: 2.6 * s * 1.3, spin: 1, tile: T.sigil, c0: hot(0x1a3cff, 1.0), a0: 0.6, fadeIn: 0.2 });
  glow(fx, x, gy + 0.9, z, 1.4 * s, 2.4 * s, 0.7, hot(c, 1.2), 0.4);
  return (dt) => {
    if (h.age < dur) for (let i = rate(h, 's', 42 * fx.q, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = (1.4 - 0.7 * h.age) * s;
      fx.add({ x: x + cos(an) * d, y: gy + 0.1 + fx.rnd() * 0.4, z: z + sin(an) * d, vx: -cos(an) * 0.8 - sin(an) * 0.9, vy: 1.0 + fx.rnd() * 2, vz: -sin(an) * 0.8 + cos(an) * 0.9, life: 1.0, s0: 0.3 * s, s1: 0.06, tile: T.sparkle, c0: hot(c, 1.3), c1: c, a0: 1, noise: 0.8 });
    }
    return h.age < dur;
  };
});

reg('aura_pulse', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, c = h.color ?? 0xffd860, gy = h.gy, R = h.p.radius ?? 4 * s;
  fx.gadd({ x, y: gy, z, life: 1.1, s0: 0.5, s1: 2 * R, tile: T.wave, c0: hot(c, 1.2), a0: 0.8 });
  fx.gadd({ x, y: gy, z, life: 1.0, s0: 0.5, s1: 1.9 * R, tile: T.ring, c0: hot(c, 1.5), a0: 0.9 });
  fx.gadd({ x, y: gy, z, life: 1.0, hold: 0.3, s0: 1.2 * R, s1: 1.3 * R, rot: fx.rnd() * 6, spin: 0.5, tile: T.rune, c0: hot(c, 1.1), a0: 0.55, fadeIn: 0.2 });
  for (let i = 0; i < fx.n(14); i++) {
    const an = fx.rnd() * TAU, d = R * (0.5 + 0.45 * fx.rnd());
    fx.add({ x: x + cos(an) * d, y: gy + 0.1, z: z + sin(an) * d, vy: 1 + fx.rnd() * 1.4, life: 1.0 + fx.rnd() * 0.5, s0: 0.24, s1: 0.05, tile: T.sparkle, c0: hot(c, 1.8), a0: 0.9, fadeIn: 0.4, grav: -0.3 });
  }
  return () => false;
});

reg('item_glint', (fx, h) => {
  const s = h.scale * 1.4, c = h.color ?? 0xffe070;
  return (dt) => {
    if (h.stopped) return false;
    const { x, y, z } = h.pos;
    glow(fx, x, y + 0.45 * s, z, 0.7 * s, 0.7 * s, fl(dt), hot(c, 1.0), 0.16, T.soft);
    for (let i = rate(h, 't', 2.2, dt); i > 0; i--) {
      fx.add({ x: x + (fx.rnd() - 0.5) * 0.5 * s, y: y + (0.3 + fx.rnd() * 0.5) * s, z: z + (fx.rnd() - 0.5) * 0.5 * s, life: 0.8, s0: 1.0 * s, s1: 0.35 * s, rot: fx.rnd() * 3, spin: 1.5, tile: T.star, c0: hot(0xffffff, 1.7), c1: c, a0: 1, fadeIn: 0.3 });
    }
    for (let i = rate(h, 's', 2.5, dt); i > 0; i--) fx.add({ x: x + (fx.rnd() - 0.5) * 0.4 * s, y: y + 0.2 * s, z: z + (fx.rnd() - 0.5) * 0.4 * s, vy: 0.4 + fx.rnd() * 0.5, life: 1.0, s0: 0.12 * s, s1: 0.03, tile: T.sparkle, c0: hot(c, 1.6), a0: 0.9, fadeIn: 0.3 });
    return true;
  };
}, { duration: Infinity });

reg('item_pickup', (fx, h) => {
  const s = h.scale * 1.4, { x, y, z } = h.pos, c = h.color ?? 0xffe070, gy = h.gy;
  fx.add({ x, y: y + 0.3, z, life: 0.3, s0: 0.8 * s, s1: 3.2 * s, tile: T.star, c0: hot(0xffffff, 2), c1: c, a0: 1, fadeIn: 0.05 });
  glow(fx, x, y + 0.3, z, 1.0 * s, 3.4 * s, 0.5, hot(c, 1.2), 0.8);
  fx.gadd({ x, y: gy, z, life: 0.5, s0: 0.3, s1: 2.2 * s, tile: T.ring, c0: hot(c, 1.6), a0: 0.85 });
  for (let i = 0; i < fx.n(16); i++) {
    const an = fx.rnd() * TAU, v = 0.8 + fx.rnd() * 2;
    fx.add({ x, y: y + 0.3, z, vx: cos(an) * v, vy: 1.8 + fx.rnd() * 2.5, vz: sin(an) * v, life: 0.7 + fx.rnd() * 0.4, s0: 0.22 * s, s1: 0.04, tile: T.sparkle, grav: 4, drag: 0.8, c0: hot(0xfff0b0, 1.8), c1: c, a0: 1 });
  }
  return () => false;
});

// ---------------------------------------------------------------- buildings & world
reg('building_fire', (fx, h) => {
  const s = h.scale, R = h.p.radius ?? 1.8 * s, H = h.p.height ?? 2.0 * s, c = h.color ?? 0xff8a22;
  h.intensity = h.p.intensity ?? 1;
  return (dt) => {
    if (h.stopped) return false;
    const I = max(0, min(1.5, h.intensity)), { x, y, z } = h.pos, kk = R / 1.8;
    for (let i = rate(h, 'f', 70 * I * kk * fx.q, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = Math.sqrt(fx.rnd()) * R * 1.1, up = H * (0.55 + 0.6 * fx.rnd());
      fx.add({ x: x + cos(an) * d, y: y + up, z: z + sin(an) * d, vx: (fx.rnd() - 0.5) * 0.4, vy: 1.4 + fx.rnd() * 1.8, vz: (fx.rnd() - 0.5) * 0.4, life: 0.5 + fx.rnd() * 0.5, s0: (0.9 + fx.rnd() * 0.7) * min(1.4, 0.6 + kk * 0.5), s1: 0.25, tile: T.flame, rot: (fx.rnd() - 0.5) * 0.5, c0: hot(0xff7a1c, 1.2), c1: mixc(c, 0xa01800, 0.7), a0: 0.8, noise: 1.2, drag: 0.4 });
    }
    for (let i = rate(h, 'g', 10 * I * kk * fx.q, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = Math.sqrt(fx.rnd()) * R * 0.8;
      fx.add({ x: x + cos(an) * d, y: y + H * (0.7 + 0.5 * fx.rnd()), z: z + sin(an) * d, vy: 0.6, life: 0.6, s0: 2.6 * kk, s1: 1.3 * kk, tile: T.soft, c0: hot(c, 1.0), a0: 0.3 * min(1, I) });
    }
    for (let i = rate(h, 'e', 14 * I * kk * fx.q, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = Math.sqrt(fx.rnd()) * R;
      fx.add({ x: x + cos(an) * d, y: y + H * (0.6 + 0.5 * fx.rnd()), z: z + sin(an) * d, vx: 0.4 + fx.rnd() * 0.4, vy: 1.5 + fx.rnd() * 2, vz: (fx.rnd() - 0.5) * 0.5, life: 1.2 + fx.rnd() * 1.0, s0: 0.12, s1: 0.03, tile: T.sparkle, grav: -0.3, noise: 2, c0: hot(0xffd070, 1.8), c1: 0xff2000, a0: 1 });
    }
    for (let i = rate(h, 's', 9 * I * kk * fx.q, dt); i > 0; i--) {
      const an = fx.rnd() * TAU, d = Math.sqrt(fx.rnd()) * R * 0.7;
      fx.norm({ x: x + cos(an) * d, y: y + H * (0.8 + 0.5 * fx.rnd()), z: z + sin(an) * d, vx: 0.5 + fx.rnd() * 0.5, vy: 1.4 + fx.rnd() * 1.2, vz: 0.15 + fx.rnd() * 0.3, life: 2.2 + fx.rnd() * 1.2, s0: 1.1 * kk, s1: 3.6 * kk, tile: T.smoke, rot: fx.rnd() * 6, spin: (fx.rnd() - 0.5) * 0.4, c0: 0x2a2522, c1: 0x4a4540, a0: 0.4 * min(1, I + 0.2), noise: 0.7, fadeIn: 0.2 });
    }
    fx.light(x, y + H * 0.8, z, 0xff8a30, (28 + 14 * Math.sin(h.age * 17) * Math.sin(h.age * 7.3)) * min(1, I), 9 * kk + 3, 0.2, h);
    return true;
  };
}, { duration: Infinity });

reg('building_collapse', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, R = h.p.radius ?? 3 * s, k = R / 3, gy = h.gy, dur = 1.3;
  fx.gadd({ x, y: gy, z, life: 0.35, s0: 1, s1: 3 * R, tile: T.wave, c0: hot(0xd8c4a0, 1.0), a0: 0.45 });
  fx.gnorm({ x, y: gy, z, life: 1.4, s0: 1 * R, s1: 3.4 * R, tile: T.dustring, c0: 0xb8a888, a0: 0.55, rot: fx.rnd() * 6, fadeIn: 0.05 });
  fx.gnorm({ x, y: gy, z, life: 12, hold: 0.75, s0: 2.2 * R, s1: 2.2 * R, tile: T.blotch, rot: fx.rnd() * 6, c0: 0x2a2218, a0: 0.65, fadeIn: 0.2 });
  for (let i = 0; i < fx.n(24); i++) {
    const an = fx.rnd() * TAU, d = R * (0.3 + 0.6 * fx.rnd()), v = (3 + fx.rnd() * 4) * k;
    fx.norm({ x: x + cos(an) * d, y: gy + 0.3 + fx.rnd(), z: z + sin(an) * d, vx: cos(an) * v, vy: 0.5 + fx.rnd() * 1.5, vz: sin(an) * v, life: 1.8 + fx.rnd() * 1.3, s0: 1.6 * k, s1: 4.8 * k, tile: T.smoke, rot: fx.rnd() * 6, spin: (fx.rnd() - 0.5) * 0.5, c0: pick(fx, [0xa89678, 0xb8a888, 0x988a72]), c1: 0x7a6e5a, a0: 0.6, drag: 2.0, noise: 0.7, fadeIn: 0.1 });
  }
  for (let i = 0; i < fx.n(12); i++) {
    const an = fx.rnd() * TAU, d = R * 0.4 * fx.rnd();
    fx.norm({ x: x + cos(an) * d, y: gy + 0.5, z: z + sin(an) * d, vx: (fx.rnd() - 0.5), vy: (2 + fx.rnd() * 3) * k, vz: (fx.rnd() - 0.5), life: 2.2 + fx.rnd(), s0: 2.2 * k, s1: 5.5 * k, tile: T.smoke, rot: fx.rnd() * 6, c0: 0x9a8c74, c1: 0x6a6052, a0: 0.5, drag: 0.8, noise: 0.8, fadeIn: 0.15 });
  }
  for (let i = 0; i < fx.n(44); i++) {
    const an = fx.rnd() * TAU, v = (2 + fx.rnd() * 5) * k;
    fx.norm({ x: x + cos(an) * R * 0.3 * fx.rnd(), y: gy + 0.6 + fx.rnd() * 1.2, z: z + sin(an) * R * 0.3 * fx.rnd(), vx: cos(an) * v, vy: (4 + fx.rnd() * 6) * (0.7 + 0.3 * k), vz: sin(an) * v, life: 1.6 + fx.rnd() * 1.0, s0: (0.25 + fx.rnd() * 0.35) * k, s1: 0.25 * k, tile: T.shard, rot: fx.rnd() * TAU, spin: (fx.rnd() - 0.5) * 14, grav: 17, floor: gy + 0.05, bounce: 0.3, c0: pick(fx, [0x7a5a38, 0x9a948a, 0x5a4028, 0x8a8478]), c1: 0x4a3a28, a0: 1, hold: 0.75, fadeIn: 0 });
  }
  fx.light(x, gy + 1.5, z, 0xffb060, 40, 12, 0.5);
  return (dt) => {
    if (h.age < dur) {
      for (let i = rate(h, 'r', 18 * fx.q, dt); i > 0; i--) {
        const an = fx.rnd() * TAU, d = R * Math.sqrt(fx.rnd());
        puffs(fx, x + cos(an) * d, gy, z + sin(an) * d, { n: 1, r: 0.2, sp: 0.6, up: 1, s0: 0.8 * k, s1: 2.2 * k, life: 1.5, col: 0xa89678, a: 0.45 });
      }
      for (let i = rate(h, 's', 10 * fx.q, dt); i > 0; i--) fx.norm({ x: x + (fx.rnd() - 0.5) * R, y: gy + 1, z: z + (fx.rnd() - 0.5) * R, vx: 0.4, vy: 2 + fx.rnd(), vz: 0.2, life: 2.0, s0: 1.3 * k, s1: 4 * k, tile: T.smoke, rot: fx.rnd() * 6, c0: 0x3a342e, c1: 0x514a44, a0: 0.4, noise: 0.7, fadeIn: 0.2 });
    }
    return h.age < dur;
  };
}, { duration: Infinity });

reg('construction_dust', (fx, h) => {
  const s = h.scale * 1.0, { x, y, z } = h.pos, R = h.p.radius ?? 2 * s, gy = h.gy, c = h.color ?? 0xb0a080;
  for (let i = 0; i < fx.n(7); i++) {
    const an = fx.rnd() * TAU, d = R * (0.5 + 0.5 * fx.rnd());
    puffs(fx, x + cos(an) * d, gy, z + sin(an) * d, { n: 1, r: 0.2, sp: 0.5, up: 0.9, s0: 0.4 * s, s1: 1.3 * s, life: 1.2, col: c, a: 0.38 });
  }
  const an = fx.rnd() * TAU, px = x + cos(an) * R * 0.7, pz = z + sin(an) * R * 0.7;
  fx.add({ x: px, y: gy + 0.9, z: pz, life: 0.12, s0: 0.3 * s, s1: 0.8 * s, tile: T.star, c0: hot(0xfff0c0, 1.6), a0: 0.8, fadeIn: 0.05 });
  for (let i = 0; i < fx.n(6); i++) fx.norm({ x: px, y: gy + 0.9, z: pz, vx: (fx.rnd() - 0.5) * 3, vy: 1.5 + fx.rnd() * 2.5, vz: (fx.rnd() - 0.5) * 3, life: 0.7, s0: 0.16 * s, s1: 0.12 * s, tile: T.shard, rot: fx.rnd() * 6, spin: (fx.rnd() - 0.5) * 18, grav: 12, floor: gy + 0.04, c0: pick(fx, [0xc8a060, 0xa88048]), a0: 1, hold: 0.5, fadeIn: 0 });
  return () => false;
});

reg('tree_fall', (fx, h) => {
  const s = h.scale, { x, y, z } = h.pos, H = h.p.height ?? 4 * s, gy = h.gy, fall = h.p.fallTime ?? 0.9;
  let dx, dz;
  if (h.hasTarget) { dx = h.target.x - x; dz = h.target.z - z; } else { const a = fx.rnd() * TAU; dx = cos(a); dz = sin(a); }
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const leafCols = [0x3aa83a, 0x6ac83a, 0x2f8a28, 0x4ab84a];
  let landed = false;
  return (dt) => {
    const t = min(1, h.age / fall), th = t * t * (PI / 2), cx = x + dx * sin(th) * H, cy = gy + cos(th) * H, cz = z + dz * sin(th) * H;
    if (!landed) {
      for (let i = rate(h, 'l', 55 * fx.q, dt); i > 0; i--) {
        const f = 0.55 + 0.45 * fx.rnd();
        fx.norm({ x: x + (cx - x) * f + (fx.rnd() - 0.5) * 1.2, y: gy + (cy - gy) * f + (fx.rnd() - 0.5) * 0.8, z: z + (cz - z) * f + (fx.rnd() - 0.5) * 1.2, vx: (fx.rnd() - 0.5) * 1.5 + dx, vy: 0.2 * fx.rnd(), vz: (fx.rnd() - 0.5) * 1.5 + dz, life: 1.0 + fx.rnd() * 0.7, s0: 0.3 * s, s1: 0.24 * s, tile: T.shard, rot: fx.rnd() * TAU, spin: (fx.rnd() - 0.5) * 8, grav: 2.2, drag: 1.4, noise: 3, floor: gy + 0.03, c0: pick(fx, leafCols), c1: 0x2a7a20, a0: 1, hold: 0.6, fadeIn: 0 });
      }
      for (let i = rate(h, 'd', 8 * fx.q, dt); i > 0; i--) puffs(fx, x, gy, z, { n: 1, r: 0.3, sp: 0.7, up: 0.5, s0: 0.3 * s, s1: 1 * s, life: 0.9, a: 0.3 });
      if (h.age >= fall) {
        landed = true;
        const tx = x + dx * H * 0.9, tz = z + dz * H * 0.9;
        for (let i = 0; i < fx.n(8); i++) { const an = fx.rnd() * TAU; puffs(fx, tx + cos(an) * 0.8, gy, tz + sin(an) * 0.8, { n: 1, r: 0.3, sp: 1.8, up: 0.9, s0: 0.7 * s, s1: 2.3 * s, life: 1.3, a: 0.5 }); }
        fx.gnorm({ x: tx, y: gy, z: tz, life: 1.0, s0: 0.8 * s, s1: 4 * s, tile: T.dustring, c0: 0xa08a68, a0: 0.4, rot: fx.rnd() * 6, fadeIn: 0.05 });
        for (let i = 0; i < fx.n(26); i++) {
          const an = fx.rnd() * TAU, v = 1 + fx.rnd() * 3;
          fx.norm({ x: tx + cos(an) * 0.5, y: gy + 0.4, z: tz + sin(an) * 0.5, vx: cos(an) * v, vy: 1.5 + fx.rnd() * 3, vz: sin(an) * v, life: 1.0 + fx.rnd() * 0.8, s0: 0.2 * s, s1: 0.16 * s, tile: T.shard, rot: fx.rnd() * TAU, spin: (fx.rnd() - 0.5) * 10, grav: 6, drag: 0.6, noise: 2, floor: gy + 0.03, c0: pick(fx, leafCols), a0: 1, hold: 0.6, fadeIn: 0 });
        }
      }
    }
    return h.age < fall + 0.1;
  };
});

reg('death_soul', (fx, h) => {
  const s = h.scale * 1.5, { x, y, z } = h.pos, c = h.color ?? SOUL_GREEN, gy = h.gy, dur = 2.6;
  fx.gadd({ x, y: gy, z, life: 1.2, s0: 0.4, s1: 2.4 * s, tile: T.ring, c0: hot(c, 1.0), a0: 0.5 });
  fx.gadd({ x, y: gy, z, life: 1.6, s0: 1.8 * s, s1: 1.4 * s, tile: T.soft, c0: hot(c, 0.7), a0: 0.35, fadeIn: 0.2 });
  for (let i = 0; i < fx.n(8); i++) fx.add({ x: x + (fx.rnd() - 0.5) * s, y: gy + 0.2, z: z + (fx.rnd() - 0.5) * s, vy: 0.8 + fx.rnd(), life: 1.4, s0: 0.2 * s, s1: 0.03, tile: T.sparkle, c0: hot(c, 1.4), a0: 0.8, noise: 1.2 });
  return (dt) => {
    const t = h.age / dur;
    if (t >= 1) return false;
    const env = smooth(0, 0.18, t) * (1 - smooth(0.7, 1, t)), e = 1 - (1 - t) * (1 - t);
    const sx = x + sin(h.age * 2.6) * 0.3 * s, sy = y + 0.5 * s + e * 2.8 * s, sz = z + cos(h.age * 2.1) * 0.25 * s;
    fx.norm({ x: sx, y: sy - 0.2 * s, z: sz, life: fl(dt), s0: 2.6 * s, s1: 2.6 * s, tile: T.soft, c0: 0x04301f, a0: 0.6 * env, fadeIn: 0 });
    // saturated flame body (was mixed to white 0.7, which bloomed to white)
    fx.add({ x: sx, y: sy, z: sz, life: fl(dt), s0: 2.2 * s, s1: 2.2 * s, tile: T.wisp, rot: sin(h.age * 2.6) * 0.25, c0: hot(c, 1.2), c1: hot(c, 0.7), a0: 0.8 * env, fadeIn: 0 });
    // tiny white-hot core, the only white in the effect
    fx.add({ x: sx, y: sy, z: sz, life: fl(dt), s0: 0.42 * s, s1: 0.42 * s, tile: T.soft, c0: hot(0xffffff, 1.2), c1: c, a0: 0.55 * env, fadeIn: 0 });
    glow(fx, sx, sy, sz, 3.2 * s, 3.2 * s, fl(dt), hot(c, 0.9), 0.35 * env);
    for (let i = rate(h, 'm', 22 * fx.q, dt); i > 0; i--) fx.add({ x: sx + (fx.rnd() - 0.5) * 0.3, y: sy - 0.1, z: sz + (fx.rnd() - 0.5) * 0.3, vx: (fx.rnd() - 0.5) * 0.4, vy: -0.2 - fx.rnd() * 0.3, vz: (fx.rnd() - 0.5) * 0.4, life: 0.9, s0: 0.17 * s, s1: 0.03, tile: T.sparkle, c0: hot(c, 1.3), a0: 0.7 * env, noise: 1 });
    return true;
  };
});

reg('selection_pulse', (fx, h) => {
  const { x, y, z } = h.pos, s = h.scale, c = h.color ?? 0x7affb0, R = h.p.radius ?? 1.2 * s, gy = h.gy;
  fx.gadd({ x, y: gy, z, life: 0.55, hold: 0.1, s0: 1.6 * R, s1: 3.3 * R, tile: T.ring, c0: hot(c, 1.7), a0: 0.95, fadeIn: 0.05 });
  fx.gadd({ x, y: gy, z, life: 0.4, s0: 1.5 * R, s1: 2.6 * R, tile: T.soft, c0: hot(c, 0.8), a0: 0.3 });
  return () => false;
});

reg('rally_flag', (fx, h) => {
  const s = h.scale * 1.2, c = h.color ?? 0xffd040, H = 2.2 * s;
  const pole = fx.ribbon(), flag = fx.ribbon(), beam = fx.ribbon();
  h.cleanup = () => { fx.ribbons.release(pole); fx.ribbons.release(flag); fx.ribbons.release(beam); };
  const base = hot(c, 1);
  return (dt) => {
    const { x, y, z } = h.pos, env = h.stopped ? 0 : min(1, h.age / 0.2);
    if (h.stopped && h.age > h.stopT + 0.01) return false;
    if (h.stopped && !h.stopT) h.stopT = h.age;
    if (pole) { pole.n = 2; pole.set(0, x, y, z, 0.07 * s, [1, 0.95, 0.8], 0.9 * env); pole.set(1, x, y + H, z, 0.07 * s, [1, 0.95, 0.8], 0.9 * env); }
    if (beam) { beam.n = 2; beam.set(0, x, y, z, 0.7 * s, base, 0.22 * env); beam.set(1, x, y + 4 * s, z, 0.25 * s, base, 0); }
    if (flag) {
      const n = 12; flag.n = n;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        flag.set(i, x + u * 1.5 * s, y + H - 0.4 * s * u + sin(h.age * 6 - u * 5) * 0.1 * s * u, z + sin(h.age * 5 - u * 6 + 1) * 0.2 * s * u, 0.75 * s * (1 - 0.6 * u), mixc(c, 0xffffff, 0.25 * (1 - u)), 0.95 * env);
      }
    }
    for (let i = rate(h, 'r', 0.9, dt); i > 0; i--) fx.gadd({ x, y: h.gy, z, life: 1.1, s0: 0.5 * s, s1: 2.6 * s, tile: T.ring, c0: hot(c, 1.5), a0: 0.6 * env });
    fx.gadd({ x, y: h.gy, z, life: fl(dt), s0: 1.6 * s, s1: 1.6 * s, tile: T.soft, c0: hot(c, 0.8), a0: 0.25 * env, fadeIn: 0 });
    for (let i = rate(h, 's', 8 * fx.q, dt); i > 0; i--) fx.add({ x: x + (fx.rnd() - 0.5) * 0.8 * s, y: y + 0.1, z: z + (fx.rnd() - 0.5) * 0.8 * s, vy: 0.8 + fx.rnd() * 1.2, life: 1.2, s0: 0.15 * s, s1: 0.03, tile: T.sparkle, c0: hot(c, 1.7), a0: 0.9, noise: 0.8 });
    return true;
  };
}, { duration: 4 });

reg('miss_text', (fx, h) => {
  const { x, y, z } = h.pos, s = h.scale;
  fx.text(h.p.text ?? 'MISS', x, y, z, h.color ?? 0xe6e8f4, 0.8 * s, 1.1, 1.6 * s);
  return () => false;
});
