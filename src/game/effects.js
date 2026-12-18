// Lightweight visual effects: one pooled particle system + transient meshes/lines.
import * as THREE from 'three';

const CAP = 2000;

// Soft round sprite (procedural DataTexture, Node-safe). Without a map, THREE.Points render as flat SQUARE quads: these were the
// scattered square orange / green particles seen in battle screenshots (burn sparks, stun sparks, summon fade, fallback bursts).
let spriteTex = null;
function softSprite() {
  if (spriteTex) return spriteTex;
  const N = 32, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.hypot((x + 0.5) / N * 2 - 1, (y + 0.5) / N * 2 - 1), a = Math.max(0, 1 - r), k = Math.round(255 * a * a * (3 - 2 * a));
    const i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = k;
  }
  spriteTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); spriteTex.needsUpdate = true; spriteTex.colorSpace = THREE.SRGBColorSpace;
  return spriteTex;
}

export class Effects {
  constructor(scene, heightAt = () => 0) {
    this.scene = scene; this.h = heightAt;
    this.pos = new Float32Array(CAP * 3); this.col = new Float32Array(CAP * 3);
    this.vel = new Float32Array(CAP * 3); this.life = new Float32Array(CAP); this.maxLife = new Float32Array(CAP);
    this.base = new Float32Array(CAP * 3); this.grav = new Float32Array(CAP);
    this.head = 0;
    for (let i = 0; i < CAP; i++) this.pos[i * 3 + 1] = -1000;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const m = new THREE.PointsMaterial({ size: 0.55, map: softSprite(), alphaTest: 0.01, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; scene.add(this.points);
    this.items = []; // transient objects {obj, t, life, update(t01), done}
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 40); this.ringGeo.rotateX(-Math.PI / 2);
    this.cylGeo = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
  }

  // ---- VFX module bridge (src/vfx via createVFX). Without it every semantic method falls back to the old particles. ----
  setVFX(vfx, world) { this.vfx = vfx; this.w = world; }
  get on() { return !!this.vfx && !this.w?.quiet; }
  /** spawn a VFX effect, gated by fog of war at its position. */
  sp(id, params) {
    if (!this.on) return null;
    const p = params.position;
    if (this.vis && !this.vis(p.x, p.z)) return null;
    return this.vfx.spawn(id, params);
  }
  hit(t, a, proj) {
    const gy = t.gy || 0, y = gy + (t.kind === 'building' ? Math.min(t.height * 0.5, 2.5) : t.height * 0.6);
    if (!this.on) { this.burst(t.x, y, t.z, { color: 0xffddaa, count: 4, speed: 1.2, life: 0.3, up: 1, gravity: 3 }); return; }
    const position = { x: t.x, y, z: t.z }, target = a ? { x: a.x, y, z: a.z } : undefined;
    if (t.kind === 'building') { this.sp('hit_spark', { position, target, groundY: gy, scale: 1.3 }); if (Math.random() < 0.5) this.sp('dust_puff', { position, groundY: gy, scale: 0.5 }); return; }
    const f = t.def?.faction, armored = (t.def?.armor || 0) >= 4;
    if (f === 'undead') this.sp('hit_bone', { position, target, groundY: gy });
    else if (armored && proj !== 'bolt') this.sp('hit_spark', { position, target, groundY: gy });
    else this.sp('hit_blood', { position, target, groundY: gy, color: f === 'orc' || f === 'neutral' ? 0x4aa020 : 0xa8101a });
  }
  trail(kind, mesh) {
    if (!this.on) return null;
    const id = { arrow: 'arrow_trail', bone: 'arrow_trail', bolt: 'arrow_trail', spear: 'spear_trail', fireball: 'fireball_trail', spirit: 'spirit_bolt', shadow: 'shadow_bolt' }[kind] || 'arrow_trail';
    return this.sp(id, { position: mesh.position, follow: mesh, groundY: mesh.position.y - 1 });
  }
  projHit(p, a, missed) {
    if (p.trail) { this.vfx?.stop(p.trail); p.trail = null; }
    const gy = this.h(a.x, a.z), target = p.src ? { x: p.src.x, y: a.y, z: p.src.z } : undefined;
    if (!this.on) { this.burst(a.x, a.y, a.z, { color: p.kind === 'shadow' ? 0xaa55ff : p.kind === 'spirit' ? 0x88ccff : p.kind === 'fireball' ? 0xff8822 : 0xcccccc, count: 5, speed: 1.2, life: 0.35, up: 1, gravity: 3 }); return; }
    const position = { x: a.x, y: a.y, z: a.z };
    if (p.kind === 'fireball') this.sp('fireball_explode', { position, groundY: gy, scale: 0.45 });
    else if (p.kind === 'shadow') this.sp('shadow_burst', { position, groundY: gy, scale: 0.3 });
    else if (p.kind === 'spirit') this.sp('hit_spark', { position, groundY: gy, target, color: 0x8fd0ff, scale: 1.2 });
    else if (!missed && p.target) this.hit(p.target, p.src, p.kind);
    else this.sp('dust_puff', { position, groundY: gy, scale: 0.35 });
  }
  /** ground-aligned effect at (x,z). */
  at(id, x, z, extra = {}) { return this.sp(id, { position: { x, y: this.h(x, z), z }, ...extra }); }

  emit(x, y, z, vx, vy, vz, life, r, g, b, gravity = 0) {
    if (this.vis && !this.vis(x, z)) return;   // fog of war: no sparks in the dark
    const i = this.head; this.head = (this.head + 1) % CAP;
    const k = i * 3;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
    this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.base[k] = r; this.base[k + 1] = g; this.base[k + 2] = b;
    this.life[i] = life; this.maxLife[i] = life; this.grav[i] = gravity;
  }

  burst(x, y, z, { color = 0xffa030, count = 24, speed = 3, life = 0.8, up = 2, gravity = 4, spread = 1 } = {}) {
    const c = new THREE.Color(color);
    for (let n = 0; n < count; n++) {
      const a = Math.random() * Math.PI * 2, s = Math.random() * speed * spread;
      this.emit(x, y, z, Math.cos(a) * s, up * (0.3 + Math.random()), Math.sin(a) * s, life * (0.6 + Math.random() * 0.6), c.r, c.g, c.b, gravity);
    }
  }
  dust(x, z, radius = 2, count = 30) {
    for (let n = 0; n < count; n++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * radius;
      this.emit(x + Math.cos(a) * d, this.h(x + Math.cos(a) * d, z + Math.sin(a) * d) + 0.3, z + Math.sin(a) * d, Math.cos(a) * 0.8, 1 + Math.random() * 1.5, Math.sin(a) * 0.8, 1.2 + Math.random(), 0.35, 0.3, 0.25, -0.5);
    }
  }
  // expanding ground ring
  ring(x, z, radius, color = 0xffaa33, life = 0.6, y = 0.08) {
    y += this.h(x, z);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(this.ringGeo, mat); m.position.set(x, y, z); this.scene.add(m);
    this.items.push({ obj: m, t: 0, life, mat, update: (t) => { const s = radius * (0.2 + 0.8 * t); m.scale.set(s, 1, s); mat.opacity = 0.9 * (1 - t); } });
  }
  // vertical glowing column (fire pillar / soul pillar)
  pillar(x, z, radius, height, color = 0xff7a20, life = 0.7) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(this.cylGeo, mat), base = this.h(x, z); m.position.set(x, base, z); this.scene.add(m);
    this.items.push({ obj: m, t: 0, life, mat, update: (t) => { const h = height * Math.min(1, t * 4); m.scale.set(radius * (1 - t * 0.5), Math.max(0.01, h), radius * (1 - t * 0.5)); m.position.y = base + h / 2; mat.opacity = 0.7 * (1 - t); } });
  }
  // jagged lightning between points
  lightning(pts, color = 0xaad8ff, life = 0.35) {
    const group = new THREE.Group();
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
    const mk = () => {
      const v = [];
      for (let s = 0; s < pts.length - 1; s++) {
        const a = pts[s], b = pts[s + 1], n = 8;
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n;
          const j = (t) => (t === 0 || t === 1 ? 0 : 0.35);
          const p = (t) => [a.x + (b.x - a.x) * t + (Math.random() - 0.5) * j(t), a.y + (b.y - a.y) * t + (Math.random() - 0.5) * j(t), a.z + (b.z - a.z) * t + (Math.random() - 0.5) * j(t)];
          v.push(...p(t0), ...p(t1));
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      return new THREE.LineSegments(g, mat);
    };
    for (let i = 0; i < 3; i++) group.add(mk());
    this.scene.add(group);
    this.items.push({ obj: group, t: 0, life, mat, geoms: true, update: (t) => { mat.opacity = 1 - t; } });
    for (const p of pts) this.burst(p.x, p.y, p.z, { color, count: 8, speed: 2, life: 0.4, up: 1, gravity: 2 });
  }

  update(dt) {
    const pos = this.pos, col = this.col, vel = this.vel, life = this.life;
    for (let i = 0; i < CAP; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const k = i * 3;
      if (life[i] <= 0) { pos[k + 1] = -1000; continue; }
      vel[k + 1] -= this.grav[i] * dt;
      pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
      const fl = this.h(pos[k], pos[k + 2]) + 0.02;
      if (pos[k + 1] < fl) { pos[k + 1] = fl; vel[k + 1] *= -0.2; }
      const f = life[i] / this.maxLife[i];
      col[k] = this.base[k] * f; col[k + 1] = this.base[k + 1] * f; col[k + 2] = this.base[k + 2] * f;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    for (let n = this.items.length - 1; n >= 0; n--) {
      const it = this.items[n];
      it.t += dt;
      const t = Math.min(1, it.t / it.life);
      it.update(t);
      if (t >= 1) {
        this.scene.remove(it.obj); it.mat.dispose();
        if (it.geoms) it.obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
        this.items.splice(n, 1);
      }
    }
  }
}
