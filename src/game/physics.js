// Physics (recipe 23): Rapier, cosmetic only. Ragdolls, building debris, falling trees,
// bouncing items, stuck arrows. It reads the simulation but never writes to it, never
// touches Math.random (own PRNG) and the game runs identically with `?physics=0`.
// Fixed 60 Hz step with render interpolation.
import * as THREE from 'three';
import { makePropVisual, makeProjectileVisual, disposeVisual } from './assets.js';

const rigGlob = import.meta.glob('../rig/index.js');   // tolerate a missing / broken rig module
let R = null;                                           // Rapier module
let RIG = null;                                         // src/rig module (for getRagdollSpec)

// Async init: loads the WASM (inlined in the compat build). Resolves to false when unavailable.
export async function loadPhysics() {
  try {
    const m = await import('@dimforge/rapier3d-compat');
    R = m.default || m;
    await R.init();
  } catch (e) { console.warn('[physics] Rapier unavailable, running without physics', e); R = null; return false; }
  const g = rigGlob['../rig/index.js'];
  if (g) { try { RIG = await g(); } catch (e) { console.warn('[physics] rig module unavailable', e); } }
  return true;
}

const STEP = 1 / 60, GRAVITY = -16;
const MAX_RAGDOLLS = 24, MAX_DEBRIS = 90, MAX_TREES = 10, MAX_ARROWS = 48, MAX_ITEMS = 24;
const RAGDOLL_SETTLE = 3.4, RAGDOLL_SINK = 2.2;        // seconds of simulation, then freeze, then sink
const G_TERRAIN = 1, G_RAGDOLL = 2, G_DEBRIS = 4, G_MISC = 8;
const grp = (m, f) => (m << 16) | f;

function rng(seed) {                                    // mulberry32: independent of Math.random
  let a = (seed | 0) + 0x6d2b79f5;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// A tracked dynamic body: previous/current transform for render interpolation.
class Dyn {
  constructor(rb) {
    this.rb = rb; const t = rb.translation(), r = rb.rotation();
    this.p0 = new THREE.Vector3(t.x, t.y, t.z); this.p1 = this.p0.clone();
    this.q0 = new THREE.Quaternion(r.x, r.y, r.z, r.w); this.q1 = this.q0.clone();
  }
  capture() { this.p0.copy(this.p1); this.q0.copy(this.q1); }
  read() { const t = this.rb.translation(), r = this.rb.rotation(); this.p1.set(t.x, t.y, t.z); this.q1.set(r.x, r.y, r.z, r.w); }
  pos(a, out) { return out.lerpVectors(this.p0, this.p1, a); }
  quat(a, out) { return out.slerpQuaternions(this.q0, this.q1, a); }
}

export class Physics {
  constructor(world, opts = {}) {
    if (!R) throw new Error('Physics: call loadPhysics() first');
    this.w = world; this.scene = world.scene;
    this.world = new R.World({ x: 0, y: GRAVITY, z: 0 });
    this.world.timestep = STEP;
    this.acc = 0; this.dyns = new Set();
    this.ragdolls = []; this.debris = []; this.trees = []; this.arrows = []; this.items = []; this.falling = [];
    this.specFn = opts.specFn || ((rig) => (RIG && typeof RIG.getRagdollSpec === 'function' ? RIG.getRagdollSpec(rig) : null));
    this.stats = { ragdolls: 0, debris: 0 };
    this.buildTerrain();
    this.debrisBox = new THREE.BoxGeometry(1, 1, 1);
    this.heap = [];
  }

  // ---------------------------------------------------------------- setup
  buildTerrain() {
    const w = this.w, W = w.W, H = w.H, vh = w.terrain.vh, S = W + 1;
    // Rapier: heights matrix stored column-major with rows along z, columns along x.
    const heights = new Float32Array((H + 1) * (W + 1));
    for (let vi = 0; vi <= W; vi++) for (let vj = 0; vj <= H; vj++) heights[vi * (H + 1) + vj] = vh[vj * S + vi];
    const rb = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(W / 2, 0, H / 2));
    const cd = R.ColliderDesc.heightfield(H, W, heights, { x: W, y: 1, z: H }).setFriction(1.0).setRestitution(0.0).setCollisionGroups(grp(G_TERRAIN, 0xffff));
    this.world.createCollider(cd, rb);
    this.terrainBody = rb;
  }

  dyn(rb) { const d = new Dyn(rb); this.dyns.add(d); return d; }
  drop(d) { if (!d || !this.dyns.has(d)) return; this.dyns.delete(d); try { this.world.removeRigidBody(d.rb); } catch { /* already gone */ } }

  // ---------------------------------------------------------------- update
  update(dt) {
    dt = Math.min(dt, 0.1);
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP && n < 6) {
      for (const d of this.dyns) d.capture();
      this.preStep();
      this.world.step();
      for (const d of this.dyns) d.read();
      this.acc -= STEP; n++;
    }
    if (this.acc > STEP) this.acc = 0;
    const alpha = this.acc / STEP;
    this.updateRagdolls(dt, alpha);
    this.updateDebris(dt, alpha);
    this.updateTrees(dt, alpha);
    this.updateItems(dt, alpha);
    this.updateArrows(dt, alpha);
    this.stats.ragdolls = this.ragdolls.filter((r) => !r.frozen).length; this.stats.debris = this.debris.length;
  }
  preStep() { for (const rd of this.ragdolls) if (!rd.frozen) this.applyLimits(rd); }

  // ---------------------------------------------------------------- ragdolls
  onUnitDeath(u, killer) {
    const w = this.w;
    if (w.quiet || u.ragdoll || !u.model?.rig) return;
    const spec = this.specFn(u.model.rig);
    if (!Array.isArray(spec) || !spec.length) return;            // no spec yet: die clip fallback
    try { this.spawnRagdoll(u, killer, spec); } catch (e) { console.warn('[physics] ragdoll failed', e); u.ragdoll = null; }
  }

  spawnRagdoll(u, killer, spec) {
    // cap: the oldest active ragdoll freezes first
    const active = this.ragdolls.filter((r) => !r.frozen);
    if (active.length >= MAX_RAGDOLLS) this.freeze(active[0]);
    const rig = u.model.rig, root = u.model.root, rnd = rng(u.id * 7919 + 13);
    root.position.set(u.x, u.gy, u.z); root.rotation.y = u.facing; root.updateMatrixWorld(true);
    const rd = { u, root, rig, parts: [], byBone: new Map(), age: 0, frozen: false, frozenAt: 0, owned: false, done: false };
    // push direction: away from the killer, else random
    let dx = Math.sin(u.facing) * -1, dz = Math.cos(u.facing) * -1;
    if (killer && (killer.x !== u.x || killer.z !== u.z)) { const l = Math.hypot(u.x - killer.x, u.z - killer.z) || 1; dx = (u.x - killer.x) / l; dz = (u.z - killer.z) / l; }
    else { const a = rnd() * 6.283; dx = Math.cos(a); dz = Math.sin(a); }
    const push = 1.5 + rnd() * 2.0, lift = 1.5 + rnd() * 1.5;
    const names = new Set(spec.map((s) => s.bone));
    const bp = new THREE.Vector3(), bq = new THREE.Quaternion();
    for (const s of spec) {
      const bone = rig.bones[s.bone]; if (!bone) continue;
      bone.getWorldPosition(bp); bone.getWorldQuaternion(bq);
      // capsule centre/axis are given in the bone's local space (rig.getRagdollSpec); fall back to a child-bone axis
      let axisL, centerL, len, radius = Math.max(0.02, s.radius || 0.06);
      if (s.axis && s.center) { axisL = new THREE.Vector3(...s.axis); centerL = new THREE.Vector3(...s.center); len = Math.max(0.01, s.length || 0.1); }
      else {
        const cb = bone.children.find((c) => c.isBone);
        axisL = cb ? cb.position.clone().normalize() : new THREE.Vector3(0, 1, 0); if (!axisL.lengthSq()) axisL.set(0, 1, 0);
        const L = cb ? cb.position.length() : 0.2; centerL = axisL.clone().multiplyScalar(L / 2); len = Math.max(0.01, (s.length || L) - 0);
      }
      const qAxis = new THREE.Quaternion().setFromUnitVectors(UP, axisL.clone().normalize());
      const qc = bq.clone().multiply(qAxis);                                   // body frame: local +Y along the bone axis
      const center = bone.localToWorld(centerL.clone());
      const rb = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(center.x, center.y, center.z).setRotation({ x: qc.x, y: qc.y, z: qc.z, w: qc.w })
        .setLinearDamping(0.25).setAngularDamping(1.6).setCanSleep(true));
      const cd = R.ColliderDesc.capsule(Math.max(0.005, len / 2), radius).setFriction(0.9).setRestitution(0.05).setCollisionGroups(grp(G_RAGDOLL, G_TERRAIN));
      if (s.mass > 0) cd.setMass(s.mass * 0.4); else cd.setDensity(2);
      this.world.createCollider(cd, rb);
      const part = { s, bone, rb, d: this.dyn(rb), len: len + 2 * radius, radius, qOff: qAxis.clone().invert(), originInBody: centerL.clone().negate().applyQuaternion(qAxis.clone().invert()), top: !(s.parent && names.has(s.parent) && rig.bones[s.parent]), parent: null, joint: null, rest: null, max: 0 };
      rb.setLinvel({ x: dx * push + (rnd() - 0.5), y: lift, z: dz * push + (rnd() - 0.5) }, true);
      rb.setAngvel({ x: (rnd() - 0.5) * 3, y: (rnd() - 0.5) * 3, z: (rnd() - 0.5) * 3 }, true);
      rd.parts.push(part); rd.byBone.set(s.bone, part);
    }
    if (!rd.parts.length) { u.ragdoll = null; return; }
    // joints (spherical at the child's bone origin) + soft swing limits
    for (const p of rd.parts) {
      const par = rd.byBone.get(p.s.parent);
      if (!par || par === p) continue;
      p.parent = par;
      const t0 = p.d.p1, o = _v.copy(p.bone.getWorldPosition(_v2));   // child bone origin (world)
      const pt = par.rb.translation(), pr = par.rb.rotation(), ct = p.rb.translation(), cr = p.rb.rotation();
      const pQ = new THREE.Quaternion(pr.x, pr.y, pr.z, pr.w), cQ = new THREE.Quaternion(cr.x, cr.y, cr.z, cr.w);
      void t0;
      const a1 = new THREE.Vector3().copy(o).sub(new THREE.Vector3(pt.x, pt.y, pt.z)).applyQuaternion(pQ.clone().invert());
      const a2 = new THREE.Vector3().copy(o).sub(new THREE.Vector3(ct.x, ct.y, ct.z)).applyQuaternion(cQ.clone().invert());
      p.joint = this.world.createImpulseJoint(R.JointData.spherical({ x: a1.x, y: a1.y, z: a1.z }, { x: a2.x, y: a2.y, z: a2.z }), par.rb, p.rb, true);
      p.rest = pQ.clone().invert().multiply(cQ);
      const lim = p.s.limits || {};
      p.max = Math.max(0.25, Math.min(2.6, Math.max(lim.swing ?? 1.2, (lim.twist ?? 0.6) * 0.8) + 0.1));
    }
    u.ragdoll = rd; this.ragdolls.push(rd);
    u.anim = 'die';
  }

  // soft cone limit: push the child back toward its rest orientation when it bends past `max`
  applyLimits(rd) {
    for (const p of rd.parts) {
      if (!p.parent) continue;
      const pr = p.parent.rb.rotation(), cr = p.rb.rotation();
      _q.set(pr.x, pr.y, pr.z, pr.w).invert().multiply(_q2.set(cr.x, cr.y, cr.z, cr.w));       // rel = inv(qp) * qc
      _q.multiply(_q2.copy(p.rest).invert());                                                  // deviation from rest (parent frame)
      if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
      const ang = 2 * Math.acos(Math.min(1, _q.w));
      if (ang <= p.max) continue;
      const sn = Math.sqrt(1 - _q.w * _q.w) || 1;
      _v.set(_q.x / sn, _q.y / sn, _q.z / sn).applyQuaternion(_q2.set(pr.x, pr.y, pr.z, pr.w));  // world axis
      const I = p.rb.mass() * (p.len * p.len / 12 + p.radius * p.radius) + 1e-5;
      const k = (ang - p.max) * 10 * I;
      if (!Number.isFinite(k) || !Number.isFinite(_v.x + _v.y + _v.z)) { if (!this._warned) { this._warned = true; console.warn('[physics] non-finite limit torque', p.s.bone, ang, I, _q.toArray()); } continue; }
      p.rb.applyTorqueImpulse({ x: -_v.x * k, y: -_v.y * k, z: -_v.z * k }, true);
      p.parent.rb.applyTorqueImpulse({ x: _v.x * k * 0.5, y: _v.y * k * 0.5, z: _v.z * k * 0.5 }, true);
    }
  }

  // drive the bones from the (interpolated) bodies
  poseRagdoll(rd, alpha) {
    const pq = _q, pp = _v2;
    for (const p of rd.parts) {
      p.d.quat(alpha, _q2);                          // body world quat
      p.d.pos(alpha, _v);                            // body world centre
      const bone = p.bone, par = bone.parent;
      par.updateWorldMatrix(true, false);
      const bq = new THREE.Quaternion().copy(_q2).multiply(p.qOff);         // desired bone world quat
      par.matrixWorld.decompose(pp, pq, _s);
      bone.quaternion.copy(pq.invert().multiply(bq));
      if (p.top) {
        const origin = p.originInBody.clone().applyQuaternion(_q2).add(_v);
        bone.position.copy(par.worldToLocal(origin));
      }
      bone.updateMatrix();
    }
  }

  freeze(rd) {
    if (rd.frozen) return;
    this.poseRagdoll(rd, 1);
    for (const p of rd.parts) this.drop(p.d);
    rd.frozen = true; rd.frozenAt = rd.age;
  }

  updateRagdolls(dt, alpha) {
    const fog = this.w.fog;
    for (let i = this.ragdolls.length - 1; i >= 0; i--) {
      const rd = this.ragdolls[i], u = rd.u;
      rd.age += dt;
      if (!rd.frozen) {
        this.poseRagdoll(rd, alpha);
        let asleep = rd.age > 1.2;
        if (asleep) for (const p of rd.parts) if (!p.rb.isSleeping()) { asleep = false; break; }
        if (rd.age > RAGDOLL_SETTLE || asleep) this.freeze(rd);
      } else {
        const t = rd.age - rd.frozenAt - 0.5;                       // sink after a short rest
        if (t > 0) rd.root.position.y = u.gy - t * (1.1 + t * 0.4);
        if (t > RAGDOLL_SINK) { this.finishRagdoll(rd); this.ragdolls.splice(i, 1); continue; }
      }
      if (rd.owned && fog) rd.root.visible = fog.unitVisible(u);
    }
  }
  finishRagdoll(rd) {
    for (const p of rd.parts) this.drop(p.d);
    rd.done = true; rd.u.ragdoll = null;
    if (rd.owned) { this.scene.remove(rd.root); rd.u.animator?.dispose?.(); disposeVisual(rd.root); }
  }
  // the world is about to drop a dead unit: keep its model while the ragdoll lives
  adopt(u) {
    const rd = u.ragdoll;
    if (!rd || rd.done) return false;
    rd.owned = true; return true;
  }

  // ---------------------------------------------------------------- building collapse
  onBuildingCollapse(b) {
    const w = this.w; if (w.quiet) return;
    const rnd = rng(b.id * 131 + 7), mats = [];
    b.mesh.traverse((o) => { if (o.isMesh && o.material && !Array.isArray(o.material) && !o.material.transparent && !(o.material.emissiveIntensity > 0.5)) mats.push(o.material); });
    if (!mats.length) return;
    const n = Math.max(8, Math.min(26, Math.round(b.w * b.d * 1.8)));
    const room = Math.max(0, MAX_DEBRIS - this.debris.length);
    for (let i = 0; i < Math.min(n, room); i++) {
      const sx = 0.22 + rnd() * 0.5 * Math.min(1.6, Math.max(b.w, b.d) / 3 + 0.5), sy = 0.18 + rnd() * 0.4, sz = 0.22 + rnd() * 0.5;
      const x = b.x + (rnd() - 0.5) * b.w * 0.9, z = b.z + (rnd() - 0.5) * b.d * 0.9, y = b.gy + 0.4 + rnd() * Math.min(b.height * 0.8, 4);
      const mesh = new THREE.Mesh(this.debrisBox, mats[Math.floor(rnd() * mats.length)]);
      mesh.scale.set(sx, sy, sz); mesh.castShadow = true; mesh.position.set(x, y, z); this.scene.add(mesh);
      const rb = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(randQuat(rnd)).setLinearDamping(0.15).setAngularDamping(0.5));
      this.world.createCollider(R.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setDensity(1.2).setFriction(0.8).setRestitution(0.2).setCollisionGroups(grp(G_DEBRIS, G_TERRAIN | G_DEBRIS)), rb);
      const ox = x - b.x, oz = z - b.z, l = Math.hypot(ox, oz) || 1, sp = 1.2 + rnd() * 3.2;
      rb.setLinvel({ x: (ox / l) * sp, y: 2 + rnd() * 4.5, z: (oz / l) * sp }, true);
      rb.setAngvel({ x: (rnd() - 0.5) * 8, y: (rnd() - 0.5) * 8, z: (rnd() - 0.5) * 8 }, true);
      this.debris.push({ mesh, d: this.dyn(rb), age: 0, life: 3 + rnd() * 3, s: [sx, sy, sz], b });
    }
  }
  updateDebris(dt, alpha) {
    const fog = this.w.fog;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const c = this.debris[i]; c.age += dt;
      c.d.pos(alpha, c.mesh.position); c.d.quat(alpha, c.mesh.quaternion);
      const f = c.age > c.life - 0.8 ? Math.max(0.001, (c.life - c.age) / 0.8) : 1;
      c.mesh.scale.set(c.s[0] * f, c.s[1] * f, c.s[2] * f);
      if (fog?.enabled) c.mesh.visible = fog.vis(c.b.x, c.b.z);
      if (c.age >= c.life) { this.scene.remove(c.mesh); this.drop(c.d); this.debris.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- trees
  onTreeFall(t) {
    const w = this.w; if (w.quiet || this.trees.length >= MAX_TREES) return;
    let obj;
    try { obj = makePropVisual('tree', (t.variant || 0) * 17 + 3); } catch { return; }
    const box = new THREE.Box3().setFromObject(obj), h = Math.max(1.5, box.max.y);
    const sc = 0.85 + ((t.seed || 0) % 7) * 0.05;
    obj.scale.set(sc, sc, sc); obj.rotation.y = ((t.seed || 0) * 2.399) % (Math.PI * 2);
    const gy = w.heightAt(t.x, t.z), H = h * sc, rnd = rng((t.seed || 1) * 31 + t.i * 7 + t.j);
    obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(obj);
    const base = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(t.x, gy, t.z));
    const rb = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(t.x, gy + H * 0.5 + 0.02, t.z).setAngularDamping(0.4).setLinearDamping(0.05));
    const col = this.world.createCollider(R.ColliderDesc.cuboid(0.22, H / 2, 0.22).setDensity(0.6).setFriction(0.9).setRestitution(0.1).setCollisionGroups(grp(G_MISC, 0)), rb);   // no ground contact while it pivots on the stump
    const joint = this.world.createImpulseJoint(R.JointData.spherical({ x: 0, y: 0, z: 0 }, { x: 0, y: -H / 2 - 0.02, z: 0 }), base, rb, true);
    const a = rnd() * Math.PI * 2;
    const dx = Math.cos(a), dz = Math.sin(a);
    rb.setAngvel({ x: dz * 0.9, y: 0, z: -dx * 0.9 }, true); rb.setLinvel({ x: dx * 0.3, y: 0, z: dz * 0.3 }, true);
    this.trees.push({ obj, d: this.dyn(rb), base, joint, col, age: 0, H, released: false, t });
  }
  updateTrees(dt, alpha) {
    const fog = this.w.fog;
    for (let i = this.trees.length - 1; i >= 0; i--) {
      const f = this.trees[i]; f.age += dt;
      f.d.pos(alpha, _v); f.d.quat(alpha, _q);
      f.obj.quaternion.copy(_q);
      f.obj.position.copy(_v.add(_v2.set(0, -f.H / 2 - 0.02, 0).applyQuaternion(_q)));
      if (!f.released && f.age > 1.5) { f.released = true; f.col.setCollisionGroups(grp(G_MISC, G_TERRAIN)); try { this.world.removeImpulseJoint(f.joint, true); } catch { /* ignore */ } }
      if (fog?.enabled) f.obj.visible = fog.vis(f.t.x, f.t.z);
      if (f.age > 3.4) f.obj.position.y -= (f.age - 3.4) * 0.8;
      if (f.age > 5) { this.scene.remove(f.obj); disposeVisual(f.obj); this.drop(f.d); try { this.world.removeRigidBody(f.base); } catch { /* ignore */ } this.trees.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- items
  onItemDrop(it) {
    const w = this.w; if (w.quiet || this.items.length >= MAX_ITEMS) return;
    const rnd = rng(Math.abs(it.id) * 977 + 5);
    const gy = it.gy, y0 = gy + 0.9;
    const rb = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(it.x, y0, it.z).enabledTranslations(false, true, false).enabledRotations(false, true, false).setLinearDamping(0.1));
    const col = R.ColliderDesc.ball(0.2).setRestitution(0.62).setFriction(0.4).setCollisionGroups(grp(G_MISC, G_TERRAIN));
    col.setRestitutionCombineRule(R.CoefficientCombineRule.Max);
    this.world.createCollider(col, rb);
    rb.setLinvel({ x: 0, y: 3 + rnd() * 2, z: 0 }, true); rb.setAngvel({ x: 0, y: 5 + rnd() * 5, z: 0 }, true);
    const d = this.dyn(rb);
    it.phys = { d, age: 0, spin: 0 };
    this.items.push(it);
  }
  updateItems(dt, alpha) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i], ph = it.phys;
      if (!ph || it.dead) { if (ph) this.drop(ph.d); it.phys = null; this.items.splice(i, 1); continue; }
      ph.age += dt;
      ph.d.pos(alpha, _v);
      it.mesh.position.y = _v.y - 0.2 + 0.0;                       // sphere centre -> model base
      it.model.rotation.y = ph.d.rb.rotation().y * 2 + ph.age * 3;
      const v = ph.d.rb.linvel();
      if (ph.age > 0.4 && Math.abs(v.y) < 0.5 && _v.y - it.gy < 0.5) ph.rest = (ph.rest || 0) + dt; else ph.rest = 0;
      if (ph.rest > 0.15 || ph.age > 3) { this.drop(ph.d); it.phys = null; this.items.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- arrows
  // called from world.updateProjectiles at impact. `aim` is the impact point, `missed` for high-ground misses.
  onProjectileHit(p, aim, missed) {
    const w = this.w; if (w.quiet) return;
    const k = p.kind || 'arrow';
    if (k === 'fireball' || k === 'spirit' || k === 'shadow') return;
    if (w.fog?.enabled && !w.fog.vis(aim.x, aim.z)) return;
    if (this.arrows.length >= MAX_ARROWS) this.removeArrow(0);
    let mesh;
    try { mesh = makeProjectileVisual(k); } catch { return; }
    mesh.position.copy(p.mesh.position); mesh.quaternion.copy(p.mesh.quaternion);
    const t = p.target;
    if (missed) {
      const dir = _v.set(0, 0, 1).applyQuaternion(p.mesh.quaternion).clone();
      mesh.position.copy(p.mesh.position); this.scene.add(mesh);
      const rb = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(mesh.position.x, mesh.position.y, mesh.position.z).setRotation({ x: mesh.quaternion.x, y: mesh.quaternion.y, z: mesh.quaternion.z, w: mesh.quaternion.w }).setLinearDamping(0.2));
      this.world.createCollider(R.ColliderDesc.capsule(0.3, 0.03).setDensity(1).setCollisionGroups(grp(G_MISC, G_TERRAIN)), rb);
      rb.setLinvel({ x: dir.x * 7, y: dir.y * 7 + 1.5, z: dir.z * 7 }, true);
      this.arrows.push({ mesh, d: this.dyn(rb), age: 0, life: 9, flying: true, x: aim.x, z: aim.z });
      return;
    }
    if (t && t.kind === 'unit' && !t.dead && t.model?.root) {
      const root = t.model.root; root.updateMatrixWorld(true);
      mesh.position.copy(root.worldToLocal(_v.copy(p.mesh.position)));
      mesh.quaternion.copy(_q.copy(root.quaternion).invert().multiply(p.mesh.quaternion));
      root.add(mesh); this.arrows.push({ mesh, parent: root, age: 0, life: 6, x: aim.x, z: aim.z });
    } else {
      this.scene.add(mesh); this.arrows.push({ mesh, age: 0, life: 8, x: aim.x, z: aim.z });
    }
  }
  removeArrow(i) { const a = this.arrows[i]; if (!a) return; (a.parent || this.scene).remove(a.mesh); this.drop(a.d); this.arrows.splice(i, 1); }
  updateArrows(dt, alpha) {
    const w = this.w;
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i]; a.age += dt;
      if (a.d && a.flying) {
        a.d.pos(alpha, a.mesh.position);
        const v = a.d.rb.linvel();
        if (v.x * v.x + v.y * v.y + v.z * v.z > 1) { _v.set(v.x, v.y, v.z).normalize(); a.mesh.quaternion.setFromUnitVectors(_v2.set(0, 0, 1), _v); }
        if (a.mesh.position.y < w.heightAt(a.mesh.position.x, a.mesh.position.z) + 0.12 || a.age > 2) { a.flying = false; this.drop(a.d); a.d = null; }   // stuck in the ground
      }
      if (a.age > a.life) this.removeArrow(i);
    }
  }
}

function randQuat(rnd) {
  const u1 = rnd(), u2 = rnd() * 6.2832, u3 = rnd() * 6.2832, a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  return { x: a * Math.sin(u2), y: a * Math.cos(u2), z: b * Math.sin(u3), w: b * Math.cos(u3) };
}
