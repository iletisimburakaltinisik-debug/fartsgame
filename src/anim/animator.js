// Animator: THREE.AnimationMixer wrapper with manual (smooth) weight blending, synchronised
// idle/walk/run locomotion and procedural layers applied AFTER the mixer each frame:
//   breathing, lean into turns, head look-at, additive hit flinch, spring-damper cloth
//   (cape_*, tabard_*, mount tail) and foot IK on slopes (ctx.groundAt + the rig's solveTwoBoneIK).
//
// update(dt, ctx?)  ctx = { groundAt?(x,z)->y, velocity?: Vector3 (world m/s), turnRate?: rad/s (+ = turning left),
//                           lookAt?: Vector3 (world point the head follows) }
import * as THREE from 'three';
import { getClips } from './clips.js';
import { solveTwoBoneIK } from '../rig/ik.js';

const ONE_SHOT = new Set(['attack', 'die', 'levelup']);
const LOCO = ['idle', 'walk', 'run'];
const D2R = Math.PI / 180;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrapPi = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const pitchOf = (q) => 2 * Math.atan2(q.x, q.w);     // dominant X rotation of a small-ish quaternion
const rollOf = (q) => 2 * Math.atan2(q.z, q.w);

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

// cloth chain parameters: kc = coupling to the previous link, kg = pull towards the wind/gravity target
const CLOTH = {
  cape:   { names: ['cape_0', 'cape_1', 'cape_2'], kc: [80, 26, 14], kg: [10, 14, 18], wind: 0.055, relMin: -0.12, relMax: 1.15 },
  tabard: { names: ['tabard_0', 'tabard_1'], kc: [60, 20], kg: [9, 13], wind: 0.03, relMin: -0.75, relMax: 0.4 },
};

export class Animator {
  constructor(model) {
    this.model = model;
    this.mixer = new THREE.AnimationMixer(model.root);
    this.clips = getClips(model.rig, model.attackStyle || 'sword');
    this.actions = {};
    this.w = {};                 // smoothed raw weights
    this._current = 'idle';
    this._mode = 'loco';         // 'loco' | 'work' | one-shot name
    this._fade = 0.22;
    this._moveSpeed = 0;
    this._moveExplicit = false;
    this._phase = 0;
    this._fresh = true;
    this._t = Math.random() * 100;
    this._breath = Math.random() * 6.28;
    this._lookTarget = null;

    const rig = model.rig;
    this.rig = rig;
    this.mounted = rig.type === 'mounted';
    const pre = this.mounted ? 'rider_' : '';
    const B = rig.bones;
    this.pre = pre;
    this.build = (rig.options && (this.mounted ? rig.options.riderBuild : rig.options.build)) || 'normal';
    this.scale = (rig.dims?.height || 1.8) / 1.8;

    // locomotion strides
    this.walkStride = this.clips.walk.userData.strideSpeed || 1.6;
    this.runStride = (this.clips.run || this.clips.walk).userData.strideSpeed || this.walkStride * 2.4;

    // actions: create and activate every clip once (weight 0) so the mixer saves the rest state of every
    // bound property before any procedural layer touches it.
    for (const name of Object.keys(this.clips)) this._get(name);
    for (const name of Object.keys(this.actions)) { this.w[name] = 0; }
    this.w.idle = 1;
    this.actions.idle.time = Math.random() * this.clips.idle.duration;
    this._applyWeights();

    // ---- procedural layer setup ----
    const slot = (n) => B[n] || null;
    this.sl = {
      hips: slot(pre + 'hips') || slot('hips'), spine: slot(pre + 'spine'), chest: slot(pre + 'chest'),
      neck: slot(pre + 'neck'), head: slot(pre + 'head'),
    };
    this.mountBody = this.mounted ? B.body : null;
    this.mountTorso = this.mounted ? B.torso : null;
    this.mountTail = this.mounted ? B.tail : null;
    // slot accumulators (rotation offsets in radians): 0 hips 1 spine 2 chest 3 neck 4 head 5 mountBody 6 mountTorso 7 tail
    this.acc = new Float32Array(8 * 3);
    this.chains = [];
    for (const [kind, def] of Object.entries(CLOTH)) {
      const bones = def.names.map((n) => B[pre + n]).filter(Boolean);
      if (bones.length === def.names.length) {
        this.chains.push({ kind, def, bones, p: new Float32Array(bones.length), pv: new Float32Array(bones.length), r: new Float32Array(bones.length), rv: new Float32Array(bones.length) });
      }
    }
    this.tail = this.mountTail ? { p: 0, pv: 0, r: 0, rv: 0 } : null;

    // bones we modify -> restore their mixer-written state at the start of each frame
    const touched = new Set();
    for (const b of Object.values(this.sl)) if (b) touched.add(b);
    if (this.mountBody) touched.add(this.mountBody);
    if (this.mountTorso) touched.add(this.mountTorso);
    if (this.mountTail) touched.add(this.mountTail);
    for (const c of this.chains) c.bones.forEach((b) => touched.add(b));
    this.ik = this._buildIK();
    for (const l of this.ik.legs) { touched.add(l.upper); touched.add(l.lower); touched.add(l.foot); }
    if (this.ik.hips) touched.add(this.ik.hips);
    this.touched = [...touched];
    this.saved = this.touched.map(() => new THREE.Quaternion());
    this.savedPos = this.ik.hips ? new THREE.Vector3() : null;

    // smoothed procedural state
    this.sv = { fwd: 0, left: 0, acc: 0, turn: 0, lean: 0, pitch: 0 };
    this.prevFwd = 0;
    this.lastYaw = model.root.rotation.y;
    this.look = { yaw: 0, pitch: 0, w: 0 };
    this.flinch = { x: 0, vx: 0, z: 0, vz: 0, y: 0, vy: 0, x2: 0, vx2: 0, z2: 0, vz2: 0, active: false };
    this.ikState = { shift: 0, w: 0 };
    this.dead = false;
  }

  get current() { return this._current; }
  get moveSpeed() { return this._moveSpeed; }

  /** true once a one-shot (attack/die/levelup) has played to its end */
  get finished() {
    const a = this.actions[this._current];
    return !!a && ONE_SHOT.has(this._current) && a.time >= a.getClip().duration - 1e-4 && a.timeScale >= 0;
  }

  _get(name) {
    let a = this.actions[name];
    if (!a) {
      a = this.mixer.clipAction(this.clips[name]);
      if (ONE_SHOT.has(name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      else a.setLoop(THREE.LoopRepeat, Infinity);
      a.setEffectiveWeight(0);
      a.play();
      this.actions[name] = a;
    }
    return a;
  }

  // ---------------------------------------------------------------- playback
  play(name, opts = {}) {
    const { fade, duration, speed } = opts;
    if (!this.clips[name]) name = 'idle';
    this._fade = Math.max(0.06, fade != null ? (name === 'attack' || name === 'die' ? fade : Math.max(fade, 0.2)) : 0.22);
    if (LOCO.includes(name)) {
      this._mode = 'loco';
      if (name === 'idle') { this._moveSpeed = 0; this._moveExplicit = false; }
      else if (speed != null) { this._moveSpeed = speed * (name === 'run' ? this.runStride : this.walkStride); this._moveExplicit = false; }
      else if (!this._moveExplicit || this._moveSpeed < 0.2) this._moveSpeed = name === 'run' ? this.runStride : this.walkStride;
      this._current = name;
      return this;
    }
    const next = this._get(name);
    const clipDur = this.clips[name].duration;
    let ts = speed != null ? speed : 1;
    if (duration > 0) ts = clipDur / duration;
    next.timeScale = ts;
    if (ONE_SHOT.has(name)) { next.reset(); next.timeScale = ts; next.play(); this.w[name] = this.w[name] || 0; }
    this._mode = name;
    this._current = name;
    return this;
  }

  /** metres per second the unit moves; blends idle -> walk -> run continuously (also resumes locomotion). */
  setMoveSpeed(v) {
    this._moveSpeed = Math.max(0, v || 0);
    this._moveExplicit = true;
    if (this._mode === 'loco') {
      const v = this._moveSpeed;
      this._current = v < 0.15 ? 'idle' : this.clips.run && v > 0.5 * (1.15 * this.walkStride + 0.85 * this.runStride) ? 'run' : 'walk';
    }
    return this;
  }

  /** additive flinch. direction = world direction the blow travels (attacker -> victim). */
  hit(direction, strength = 1) {
    if (this._mode === 'die') return this;
    const yaw = this.model.root.rotation.y;
    const dx = direction ? direction.x : 0, dz = direction ? direction.z : 1;
    const len = Math.hypot(dx, dz) || 1;
    const fwd = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / len;     // + = pushed along the unit's facing
    const left = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / len;
    const f = this.flinch, k = 480 * strength * D2R;
    f.vx += k * fwd; f.vz += -k * left;
    f.vy += (left >= 0 ? 1 : -1) * k * 0.25 * Math.abs(fwd + 0.3);
    f.active = true;
    return this;
  }

  setLookTarget(v) { this._lookTarget = v || null; return this; }

  hitTime(name = 'attack') {
    const c = this.clips[name] || this.clips.attack;
    return c.userData?.hitTime ?? 0.5;
  }

  /** metres per second the walk clip covers at speed 1 (no foot sliding) */
  get strideSpeed() { return this.walkStride; }

  // ---------------------------------------------------------------- weights
  _targets() {
    const t = {};
    for (const n of Object.keys(this.actions)) t[n] = 0;
    if (this._mode === 'loco') {
      const v = this._moveSpeed, ws = this.walkStride, rs = this.runStride;
      const s1 = sstep(0.12, 0.55 * ws, v);
      const s2 = this.clips.run ? sstep(1.15 * ws, 0.85 * rs, v) : 0;
      t.idle = 1 - s1; t.walk = s1 * (1 - s2); if (this.clips.run) t.run = s1 * s2;
      this._s2 = s2;
    } else t[this._mode] = 1;
    return t;
  }

  _applyWeights() {
    let sum = 0;
    for (const n in this.w) sum += this.w[n];
    if (sum < 1e-5) { this.w.idle = 1; sum = 1; }
    for (const n in this.actions) {
      const a = this.actions[n], e = this.w[n] / sum;
      a.setEffectiveWeight(e);
      a.enabled = e > 0.0004;
    }
  }

  _stepWeights(dt) {
    const t = this._targets();
    const fresh = this._fresh;
    const k = fresh ? 1 : 1 - Math.exp(-dt * 4 / Math.max(0.08, this._fade));
    if (dt > 0) this._fresh = false;
    if (!fresh && this._mode === 'loco' && this.w.idle > 0.97 && t.idle < 0.9) this._phase = Math.random();   // desync crowds when starting to move
    for (const n in this.w) {
      let w = this.w[n] + (t[n] - this.w[n]) * k;
      if (Math.abs(t[n] - w) < 0.002 || fresh) w = t[n];
      this.w[n] = w;
    }
    this._applyWeights();
    // synchronised locomotion phase
    const A = this.actions, ws = this.walkStride, rs = this.runStride;
    const wd = this.clips.walk.duration, rd = (this.clips.run || this.clips.walk).duration;
    if (this._mode === 'loco') {
      const v = this._moveSpeed;
      const rateW = Math.max(v, 0.55 * ws) / (ws * wd);
      const rateR = Math.max(v, 0.8 * rs) / (rs * rd);
      this._phase = (this._phase + dt * (rateW + (rateR - rateW) * (this._s2 || 0))) % 1;
    }
    A.walk.timeScale = 0; A.walk.time = this._phase * wd;
    if (A.run) { A.run.timeScale = 0; A.run.time = this._phase * rd; }
    if (this._mode === 'loco' || this.w.idle > 0.001) A.idle.timeScale = 1;
  }

  // ---------------------------------------------------------------- update
  update(dt, ctx) {
    if (!(dt >= 0)) return;
    // restore the mixer-written pose of every bone the layers touched last frame
    for (let i = 0; i < this.touched.length; i++) this.touched[i].quaternion.copy(this.saved[i]);
    if (this.savedPos) this.ik.hips.position.copy(this.savedPos);

    this._stepWeights(dt);
    this.mixer.update(dt);

    this.dead = this._mode === 'die';
    for (let i = 0; i < this.touched.length; i++) this.saved[i].copy(this.touched[i].quaternion);
    if (this.savedPos) this.savedPos.copy(this.ik.hips.position);
    if (dt <= 0) return;
    this._layers(Math.min(dt, 0.05), ctx || {});
  }

  _layers(dt, ctx) {
    const root = this.model.root;
    this._t += dt;
    const sv = this.sv, acc = this.acc;
    acc.fill(0);

    // ---- kinematic input: local forward speed, acceleration, turn rate
    const yaw = root.rotation.y;
    let fwd, left;
    if (ctx.velocity) {
      const s = Math.sin(yaw), c = Math.cos(yaw);
      fwd = ctx.velocity.x * s + ctx.velocity.z * c; left = ctx.velocity.x * c - ctx.velocity.z * s;
    } else { fwd = this._mode === 'loco' ? this._moveSpeed : 0; left = 0; }
    fwd = clamp(fwd, -8, 14);
    let turn = ctx.turnRate;
    if (turn == null) turn = clamp(wrapPi(yaw - this.lastYaw) / dt, -9, 9);
    this.lastYaw = yaw;
    const kf = 1 - Math.exp(-dt * 9), kt = 1 - Math.exp(-dt * 7);
    sv.fwd += (fwd - sv.fwd) * kf;
    sv.left += (left - sv.left) * kf;
    sv.turn += (turn - sv.turn) * kt;
    const accel = clamp((sv.fwd - this.prevFwd) / dt, -14, 14);
    this.prevFwd = sv.fwd;
    sv.acc += (accel - sv.acc) * (1 - Math.exp(-dt * 6));

    const alive = !this.dead;
    const moving = clamp(Math.abs(sv.fwd) / (this.walkStride + 0.001), 0, 2);
    const build = this.build;

    if (alive) {
      // ---- breathing
      const rate = 2 * Math.PI * (0.27 + 0.32 * Math.min(moving, 2));
      this._breath += dt * rate;
      const b = Math.sin(this._breath);
      const bAmp = (build === 'bulky' ? 1.7 : build === 'thin' ? 0.45 : 1) * (1 - 0.45 * Math.min(moving, 1)) * (this._mode === 'loco' || this._mode === 'work' ? 1 : 0.7);
      acc[3 * 2] -= b * 0.022 * bAmp;                    // chest: inhale = bend back (negative X)
      acc[3 * 1] -= b * 0.008 * bAmp;
      acc[3 * 4] += b * 0.010 * bAmp;                    // head counter

      // ---- lean into turns + forward lean on acceleration
      const spd = clamp(Math.abs(sv.fwd) / 3, 0, 1.3);
      const leanT = clamp(-sv.turn * (0.045 + 0.09 * spd), -0.26, 0.26);     // roll about +Z, - = lean left
      sv.lean += (leanT - sv.lean) * (1 - Math.exp(-dt * 8));
      const pitchT = clamp(sv.acc * 0.012, -0.09, 0.13);
      sv.pitch += (pitchT - sv.pitch) * (1 - Math.exp(-dt * 7));
      const mf = this.mounted ? 0.6 : 1;
      if (this.mounted) {
        acc[3 * 5 + 2] += sv.lean * 0.7 * mf; acc[3 * 5] += sv.pitch * 0.5;
        acc[3 * 1 + 2] -= sv.lean * 0.25; acc[3 * 2 + 2] -= sv.lean * 0.2;
        acc[3 * 1] += sv.pitch; acc[3 * 2] += sv.pitch * 0.5;
      } else {
        acc[2] += sv.lean * 0.4; acc[3 * 1 + 2] += sv.lean * 0.3; acc[3 * 2 + 2] += sv.lean * 0.3;
        acc[0] += sv.pitch * 0.4; acc[3 * 1] += sv.pitch * 0.4; acc[3 * 2] += sv.pitch * 0.4;
      }

      // ---- head look-at
      const tgt = ctx.lookAt || this._lookTarget;
      const lk = this.look;
      let wantW = 0, ty = 0, tp = 0;
      if (tgt && this._mode !== 'levelup') {
        root.updateWorldMatrix(true, false);
        const e = root.matrixWorld.elements;
        const rx = tgt.x - e[12], rz = tgt.z - e[14];
        const s = Math.sin(yaw), c = Math.cos(yaw);
        const lz = rx * s + rz * c, lx = rx * c - rz * s;
        const dist = Math.hypot(lx, lz);
        if (dist > 0.3) {
          const ya = Math.atan2(lx, lz);
          wantW = 1 - sstep(1.55, 2.3, Math.abs(ya));
          ty = clamp(ya, -1.15, 1.15);
          const eye = (this.rig.dims?.height || 1.8) * 0.93;
          tp = clamp(Math.atan2(tgt.y - (e[13] + eye), dist), -0.5, 0.5);
        }
      }
      if (this._mode === 'loco' && moving > 0.4) wantW *= 0.55;
      const kl = 1 - Math.exp(-dt * 7);
      lk.w += (wantW - lk.w) * kl;
      if (wantW > 0) { lk.yaw += (ty - lk.yaw) * kl; lk.pitch += (tp - lk.pitch) * kl; }
      if (lk.w > 0.003) {
        const y = lk.yaw * lk.w, p = -lk.pitch * lk.w;
        acc[3 * 3 + 1] += y * 0.35; acc[3 * 4 + 1] += y * 0.55; acc[3 * 2 + 1] += y * 0.1;
        acc[3 * 3] += p * 0.3; acc[3 * 4] += p * 0.6;
      }

      // ---- hit flinch (two coupled springs: body and a lagging head)
      const f = this.flinch;
      if (f.active) {
        const w1 = 21, z1 = 0.3, w2 = 15, z2 = 0.33;
        f.vx += (-w1 * w1 * f.x - 2 * z1 * w1 * f.vx) * dt; f.x += f.vx * dt;
        f.vz += (-w1 * w1 * f.z - 2 * z1 * w1 * f.vz) * dt; f.z += f.vz * dt;
        f.vy += (-w1 * w1 * f.y - 2 * z1 * w1 * f.vy) * dt; f.y += f.vy * dt;
        f.vx2 += (w2 * w2 * (f.x - f.x2) - 2 * z2 * w2 * f.vx2) * dt; f.x2 += f.vx2 * dt;
        f.vz2 += (w2 * w2 * (f.z - f.z2) - 2 * z2 * w2 * f.vz2) * dt; f.z2 += f.vz2 * dt;
        if (Math.abs(f.x) + Math.abs(f.z) + Math.abs(f.y) + Math.abs(f.vx) * 0.05 + Math.abs(f.vz) * 0.05 + Math.abs(f.vy) * 0.05 < 0.002) { f.active = false; f.x = f.z = f.y = f.vx = f.vz = f.vy = f.x2 = f.z2 = f.vx2 = f.vz2 = 0; }
        else {
          acc[0] += f.x * 0.25; acc[2] += f.z * 0.25;
          acc[3 * 1] += f.x * 0.4; acc[3 * 1 + 2] += f.z * 0.4; acc[3 * 1 + 1] += f.y * 0.5;
          acc[3 * 2] += f.x * 0.55; acc[3 * 2 + 2] += f.z * 0.55; acc[3 * 2 + 1] += f.y * 0.5;
          acc[3 * 3] += f.x * 0.2; acc[3 * 3 + 2] += f.z * 0.2;
          acc[3 * 4] += (f.x2 - f.x) * 0.9 - f.x * 0.2; acc[3 * 4 + 2] += (f.z2 - f.z) * 0.9 - f.z * 0.2; acc[3 * 4 + 1] += f.y * 0.8;
        }
      }
    }

    // ---- write rotation offsets
    const sl = this.sl;
    this._apply(sl.hips, 0); this._apply(sl.spine, 1); this._apply(sl.chest, 2); this._apply(sl.neck, 3); this._apply(sl.head, 4);
    this._apply(this.mountBody, 5); this._apply(this.mountTorso, 6);

    if (!this.dead) {
      this._cloth(dt, sv);
      if (ctx.groundAt) this._footIK(dt, ctx.groundAt);
      else if (this.ikState.w > 0) this._footIK(dt, null);
    }
  }

  _apply(bone, i) {
    if (!bone) return;
    const acc = this.acc, x = acc[3 * i], y = acc[3 * i + 1], z = acc[3 * i + 2];
    if (x === 0 && y === 0 && z === 0) return;
    _q.set(x * 0.5, y * 0.5, z * 0.5, 1).normalize();
    bone.quaternion.multiply(_q);
  }

  // ---------------------------------------------------------------- cloth (spring-damper chains)
  _cloth(dt, sv) {
    if (this.chains.length === 0 && !this.tail) return;
    const sl = this.sl;
    // pitch / roll of the body the cloth hangs from (from the final bone rotations)
    let th = 0, rh = 0;
    if (sl.hips) { th += pitchOf(sl.hips.quaternion); rh += rollOf(sl.hips.quaternion); }
    if (sl.spine) { th += pitchOf(sl.spine.quaternion); rh += rollOf(sl.spine.quaternion); }
    let hipsP = sl.hips ? pitchOf(sl.hips.quaternion) : 0, hipsR = sl.hips ? rollOf(sl.hips.quaternion) : 0;
    if (this.mountBody) { const mp = pitchOf(this.mountBody.quaternion), mr = rollOf(this.mountBody.quaternion); th += mp; rh += mr; hipsP += mp; hipsR += mr; }
    if (sl.chest) { th += pitchOf(sl.chest.quaternion); rh += rollOf(sl.chest.quaternion); }
    let legDrive = 0;
    const B = this.rig.bones, pre = this.pre;
    if (!this.mounted && B.upperLeg_L && B.upperLeg_R) legDrive = Math.min(0, pitchOf(B.upperLeg_L.quaternion), pitchOf(B.upperLeg_R.quaternion)) * 0.6;
    const fwd = sv.fwd, turn = sv.turn;
    const sub = dt > 0.026 ? 2 : 1, h = dt / sub;
    const flutterAmp = clamp(Math.abs(fwd) / 3.5, 0, 1.4);
    for (const ch of this.chains) {
      const isCape = ch.kind === 'cape', def = ch.def, n = ch.bones.length;
      const base = isCape ? th : hipsP, baseR = isCape ? rh : hipsR;
      for (let s = 0; s < sub; s++) {
        for (let i = 0; i < n; i++) {
          const prevP = i === 0 ? base : ch.p[i - 1], prevR = i === 0 ? baseR : ch.r[i - 1];
          const mul = 1 + 0.35 * i;
          let tp, tr;
          if (isCape) {
            tp = clamp(def.wind * fwd + 0.012 * sv.acc, -0.1, 0.62) * mul + 0.05 * flutterAmp * Math.sin(this._t * 9 + i * 1.4);
            tr = -clamp(turn * 0.07, -0.55, 0.55) * (1 + 0.5 * i) - sv.left * 0.05 + 0.04 * flutterAmp * Math.sin(this._t * 7.3 + i * 1.9 + 1);
          } else {
            tp = clamp(def.wind * fwd + 0.008 * sv.acc, -0.05, 0.28) + legDrive * (1 - 0.3 * i) + 0.02 * flutterAmp * Math.sin(this._t * 8 + i);
            tr = -clamp(turn * 0.04, -0.3, 0.3) - sv.left * 0.03;
          }
          const kc = def.kc[i], kg = def.kg[i], c = 2 * 0.34 * Math.sqrt(kc + kg);
          ch.pv[i] += (-kc * (ch.p[i] - prevP) - kg * (ch.p[i] - tp) - c * ch.pv[i]) * h; ch.p[i] += ch.pv[i] * h;
          ch.rv[i] += (-kc * (ch.r[i] - prevR) - kg * (ch.r[i] - tr) - c * ch.rv[i]) * h; ch.r[i] += ch.rv[i] * h;
          const relP = ch.p[i] - prevP;
          if (relP > def.relMax) { ch.p[i] = prevP + def.relMax; ch.pv[i] *= 0.5; }
          else if (relP < def.relMin) { ch.p[i] = prevP + def.relMin; ch.pv[i] *= 0.5; }
          const relR = ch.r[i] - prevR;
          if (relR > 0.8) { ch.r[i] = prevR + 0.8; ch.rv[i] *= 0.5; } else if (relR < -0.8) { ch.r[i] = prevR - 0.8; ch.rv[i] *= 0.5; }
        }
      }
      for (let i = 0; i < n; i++) {
        const prevP = i === 0 ? base : ch.p[i - 1], prevR = i === 0 ? baseR : ch.r[i - 1];
        const rp = (ch.p[i] - prevP) * 0.5, rr = (ch.r[i] - prevR) * 0.5;
        _q.set(Math.sin(rp), 0, 0, Math.cos(rp));
        _q2.set(0, 0, Math.sin(rr), Math.cos(rr));
        ch.bones[i].quaternion.copy(_q).multiply(_q2);
      }
    }
    if (this.tail) {
      const t = this.tail;
      const tp = clamp(0.05 * fwd + 0.01 * sv.acc, -0.1, 0.5), tr = -clamp(turn * 0.12, -0.6, 0.6);
      for (let s = 0; s < sub; s++) {
        t.pv += (-20 * (t.p - tp) - 2 * 0.3 * 4.5 * t.pv) * h; t.p += t.pv * h;
        t.rv += (-20 * (t.r - tr) - 2 * 0.3 * 4.5 * t.rv) * h; t.r += t.rv * h;
      }
      const wob = 0.05 * Math.sin(this._t * 6) * clamp(fwd / 4, 0, 1.2);
      const rp = (t.p) * 0.5, rr = (t.r + wob) * 0.5;
      _q.set(Math.sin(rp), 0, 0, Math.cos(rp)); _q2.set(0, 0, Math.sin(rr), Math.cos(rr));
      this.mountTail.quaternion.multiply(_q).multiply(_q2);
    }
  }

  // ---------------------------------------------------------------- foot IK
  _buildIK() {
    const B = this.rig.bones;
    const sum = (bone) => { let y = 0; for (let b = bone; b && b !== this.rig.root; b = b.parent) y += b.position.y; return y; };
    const legs = [];
    const defs = this.mounted
      ? [['frontLegUpper_L', 'frontLegLower_L', 'frontFoot_L'], ['frontLegUpper_R', 'frontLegLower_R', 'frontFoot_R'], ['backLegUpper_L', 'backLegLower_L', 'backFoot_L'], ['backLegUpper_R', 'backLegLower_R', 'backFoot_R']]
      : [['upperLeg_L', 'lowerLeg_L', 'foot_L'], ['upperLeg_R', 'lowerLeg_R', 'foot_R']];
    for (const [u, l, f] of defs) {
      if (B[u] && B[l] && B[f]) legs.push({ names: [u, l, f], upper: B[u], lower: B[l], foot: B[f], ankle: sum(B[f]), target: new THREE.Vector3(), origQ: new THREE.Quaternion() });
    }
    return { legs, hips: this.mounted ? B.body : B.hips };
  }

  _footIK(dt, groundAt) {
    const ik = this.ik, st = this.ikState, legs = ik.legs;
    if (!legs.length) return;
    if (!groundAt) { st.w = 0; st.shift = 0; return; }
    const root = this.model.root;
    const maxD = 0.4 * this.scale * (this.mounted ? 1.8 : 1);
    let want = 0, shiftT = 0;
    if (this._mode !== 'levelup') {
      root.updateWorldMatrix(true, false);
      this.rig.root.updateMatrixWorld(true);
      const base = root.matrixWorld.elements[13];
      let mn = Infinity, mx = -Infinity;
      for (const l of legs) {
        const e = l.foot.matrixWorld.elements;
        const px = e[12], py = e[13], pz = e[14];
        const g = groundAt(px, pz);
        let d = clamp(g - base, -maxD, maxD);
        l.delta = d; l.gx = px; l.gy = py; l.gz = pz;
        mn = Math.min(mn, d); mx = Math.max(mx, d);
      }
      if (Math.max(Math.abs(mn), Math.abs(mx)) > (this.mounted ? 0.02 : 0.006)) {
        want = 1;
        shiftT = mn * 0.8 + mx * 0.2;                     // hips sink towards the lower foot, but not so far the higher leg cannot reach
      }
    }
    st.w += (want - st.w) * (1 - Math.exp(-dt * 10));
    st.shift += (shiftT - st.shift) * (1 - Math.exp(-dt * 14));
    if (!want && st.w < 0.01 && Math.abs(st.shift) < 0.002) { st.w = 0; st.shift = 0; return; }
    const hips = ik.hips;
    hips.position.y += st.shift * st.w;
    // world-space ground normal at the unit for the foot tilt
    const e0 = root.matrixWorld.elements, ex = e0[12], ez = e0[14], e = 0.35;
    const gxm = groundAt(ex - e, ez), gxp = groundAt(ex + e, ez), gzm = groundAt(ex, ez - e), gzp = groundAt(ex, ez + e);
    _n.set((gxm - gxp) / (2 * e), 1, (gzm - gzp) / (2 * e)).normalize();
    _q3.setFromUnitVectors(_up, _n);
    const flat = this.mounted ? 0 : 1;
    for (const l of legs) {
      l.origQ.setFromRotationMatrix(l.foot.matrixWorld);
      const lift = Math.max(0, l.gy - (e0[13] + l.ankle));     // height of the animated foot above its flat-ground spot
      const gnd = groundAt(l.gx, l.gz);
      let ty = l.gy + l.delta;
      ty = Math.max(ty, gnd + l.ankle);
      // blend by moving the target (the rig's own weight parameter is not exact for partial blends)
      l.target.set(l.gx, l.gy + (ty - l.gy) * st.w, l.gz);
      l.planted = 1 - sstep(0.015, 0.1, lift);
    }
    for (const l of legs) {
      solveTwoBoneIK(this.rig, l.names[0], l.names[1], l.names[2], l.target, null, 1);
      if (flat) {
        // keep the foot flat on the slope while it is planted
        _q2.copy(_q3);
        _q2.slerp(_q.identity(), 1 - l.planted * st.w);      // tilt only when planted
        _q2.multiply(l.origQ);
        l.lower.updateWorldMatrix(true, false);
        l.lower.getWorldQuaternion(_q);
        l.foot.quaternion.copy(_q.invert().multiply(_q2));
      }
    }
  }

  dispose() {
    for (let i = 0; i < this.touched.length; i++) this.touched[i].quaternion.copy(this.saved[i]);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model.root);
    this.actions = {};
  }
}
