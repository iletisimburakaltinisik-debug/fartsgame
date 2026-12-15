// Keyframe helpers: Euler-degree poses -> QuaternionKeyframeTrack / VectorKeyframeTrack.
// A key is { t: 0..1 fraction of the clip, p: { bone: [xDeg,yDeg,zDeg] }, pos: { bone: [dx,dy,dz] } }.
// Missing bones in a key are at rest (0,0,0). `pos` offsets are added to the bone's rest position.
import * as THREE from 'three';

const D2R = Math.PI / 180;
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();

// Euler order per bone family. Arms: swing (X) first, then abduct (Z), then yaw (Y).
export function orderFor(bone) {
  const b = bone.startsWith('rider_') ? bone.slice(6) : bone;
  if (/^(upperArm|shoulder)/.test(b)) return 'YZX';
  if (/^(spine|chest|hips|body|torso)/.test(b)) return 'YXZ';
  return 'XYZ';
}

export function eulerToQuat(bone, x, y, z, out = new THREE.Quaternion()) {
  _e.set(x * D2R, y * D2R, z * D2R, orderFor(bone));
  return out.setFromEuler(_e);
}

export function quatToEulerDeg(bone, q) {
  _e.setFromQuaternion(q, orderFor(bone));
  return [_e.x / D2R, _e.y / D2R, _e.z / D2R];
}

// Add [x,y,z] degrees onto pose[bone]
export function addTo(pose, bone, x = 0, y = 0, z = 0) {
  const c = pose[bone] || (pose[bone] = [0, 0, 0]);
  c[0] += x; c[1] += y; c[2] += z;
  return pose;
}

// ----- forward kinematics on a live rig (used to ground feet / verify) -----
export function restState(rig) {
  const st = {};
  for (const n of ['hips', 'body', 'rider_hips']) if (rig.bones[n]) st[n] = rig.bones[n].position.clone();
  return st;
}

export function resetRig(rig, rest) {
  for (const b of Object.values(rig.bones)) b.quaternion.identity();
  for (const [n, p] of Object.entries(rest)) rig.bones[n].position.copy(p);
}

export function poseRig(rig, rest, pose, pos = {}) {
  resetRig(rig, rest);
  for (const [n, e] of Object.entries(pose)) {
    if (rig.bones[n]) eulerToQuat(n, e[0], e[1], e[2], rig.bones[n].quaternion);
  }
  for (const [n, d] of Object.entries(pos)) {
    if (rig.bones[n]) rig.bones[n].position.set(rest[n].x + d[0], rest[n].y + d[1], rest[n].z + d[2]);
  }
  rig.root.updateMatrixWorld(true);
}

export function worldPos(rig, bone, out = new THREE.Vector3()) {
  return out.setFromMatrixPosition(rig.bones[bone].matrixWorld);
}

// ---------------------------------------------------------------------------
// Smooth resampling. Sparse authored keys -> dense uniform keys, interpolated with a
// shape-preserving cubic Hermite (PCHIP: C1, no overshoot, zero velocity at turning points and
// holds -> natural ease-in/out, anticipation and settle). Loops wrap around seamlessly.
// tension < 1 flattens tangents (stop-and-go, used for the jerky undead).
// ---------------------------------------------------------------------------
function tangents(ts, ys, loop, tension) {
  const n = ts.length, m = new Array(n).fill(0);
  if (n < 2) return m;
  const seg = (i) => { // segment i: node i -> node i+1 (wrapping for loops)
    const j = (i + 1) % n;
    const h = (j > i ? ts[j] : 1 + ts[0]) - ts[i];
    return { h, d: (ys[j] - ys[i]) / h };
  };
  for (let i = 0; i < n; i++) {
    if (!loop && (i === 0 || i === n - 1)) continue;
    const L = seg((i - 1 + n) % n), R = seg(i);
    if (L.d * R.d <= 0) continue;
    const w1 = 2 * R.h + L.h, w2 = R.h + 2 * L.h;
    m[i] = ((w1 + w2) / (w1 / L.d + w2 / R.d)) * tension;
  }
  return m;
}

export function resampleKeys(keys, N, loop, tension = 1) {
  const nodes = loop ? keys.slice(0, -1) : keys;
  const n = nodes.length;
  const ts = nodes.map((k) => k.t);
  const chans = new Map();      // 'p|bone' / 'pos|bone' -> { kind, bone, tan: [m0,m1,m2], val: [[...n]x3] }
  for (const kind of ['p', 'pos']) {
    const names = new Set();
    for (const k of nodes) Object.keys(k[kind] || {}).forEach((b) => names.add(b));
    for (const b of names) {
      const val = [0, 1, 2].map((c) => nodes.map((k) => ((k[kind] || {})[b] || [0, 0, 0])[c] || 0));
      chans.set(kind + '|' + b, { kind, bone: b, val, tan: val.map((v) => tangents(ts, v, loop, tension)) });
    }
  }
  const out = [];
  let j = 0;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    if (loop && i === N) { out.push({ t: 1, p: JSON.parse(JSON.stringify(out[0].p)), pos: JSON.parse(JSON.stringify(out[0].pos)) }); break; }
    const last = loop ? n : n - 1;
    while (j < last - 1 && t >= (j + 1 < n ? ts[j + 1] : 1) - 1e-9) j++;
    const j2 = (j + 1) % n;
    const t0 = ts[j], t1 = j + 1 < n ? ts[j + 1] : 1 + ts[0];
    const h = t1 - t0, u = h > 0 ? Math.min(1, Math.max(0, (t - t0) / h)) : 0;
    const u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    const k = { t, p: {}, pos: {}, bl: undefined };
    for (const c of chans.values()) {
      const r = [0, 0, 0];
      for (let q = 0; q < 3; q++) {
        const y0 = c.val[q][j], y1 = c.val[q][j2];
        r[q] = h00 * y0 + h10 * h * c.tan[q][j] + h01 * y1 + h11 * h * c.tan[q][j2];
      }
      k[c.kind][c.bone] = r;
    }
    out.push(k);
  }
  out[0].t = 0; out[out.length - 1].t = 1;
  return out;
}

// Overlapping action / follow-through: pass the channel of each bone through a 2nd-order
// lag (damped spring, delay ~ 2*zeta/w, overshoot for zeta < 1). lag = { bone: [delaySeconds, zeta] }.
export function lagKeys(keys, duration, lag, loop) {
  const N = keys.length - 1, dt = duration / N;
  for (const [bone, spec] of Object.entries(lag)) {
    const [delay, zeta = 0.55] = spec;
    if (!delay) continue;
    const w = (2 * zeta) / delay;
    const sub = Math.max(2, Math.ceil((w * dt) / 0.3)), h = dt / sub;   // keep w*h small: stable semi-implicit step
    if (!keys.some((k) => k.p[bone])) continue;
    for (let c = 0; c < 3; c++) {
      const x = keys.map((k) => (k.p[bone] || [0, 0, 0])[c]);
      if (x.every((v) => Math.abs(v - x[0]) < 1e-6) && !x[0]) continue;
      let y = x[0], v = 0;
      const res = new Array(N + 1);
      const passes = loop ? 3 : 1;
      for (let ps = 0; ps < passes; ps++) {
        for (let i = 0; i < N + (loop ? 0 : 1); i++) {
          for (let s = 0; s < sub; s++) { v += (w * w * (x[i] - y) - 2 * zeta * w * v) * h; y += v * h; }
          if (ps === passes - 1) res[i] = y;
        }
      }
      if (loop) res[N] = res[0];
      for (let i = 0; i <= N; i++) { const a = keys[i].p[bone] || (keys[i].p[bone] = [0, 0, 0]); a[c] = res[i]; }
    }
  }
}

// Build a clip from keys.
//   opts.loop     -> force last key = first key
//   opts.ground   -> { bones: [footBones], posBone: 'hips'|'body' } lift posBone so lowest foot rests on the ground
//   opts.post     -> optional fn(key, rig, rest) called after ground fix to tweak key (e.g. rider placement)
//   opts.fps      -> dense sampling rate (default 40)
//   opts.tension  -> 1 = smooth (default), <1 = snappier stop-and-go interpolation
//   opts.lag      -> { bone: [delay, zeta] } follow-through filter
//   opts.jaw      -> { bone, fn(frac) -> degrees } open angle of the jaw
export function buildClip(rig, rest, name, duration, keys, opts = {}) {
  keys = keys.map((k) => ({ t: k.t, p: { ...k.p }, pos: { ...(k.pos || {}) }, bl: k.bl }));
  if (opts.pre) opts.pre(keys.slice().sort((a, b) => a.t - b.t));
  keys.sort((a, b) => a.t - b.t);
  if (opts.loop) {
    const f = keys[0];
    keys[keys.length - 1] = { t: 1, p: JSON.parse(JSON.stringify(f.p)), pos: JSON.parse(JSON.stringify(f.pos)) };
  }
  if (keys[0].t !== 0) keys.unshift({ t: 0, p: { ...keys[0].p }, pos: { ...keys[0].pos } });
  if (keys[keys.length - 1].t !== 1) { const l = keys[keys.length - 1]; keys.push({ t: 1, p: { ...l.p }, pos: { ...l.pos } }); }

  const N = Math.max(8, Math.round(duration * (opts.fps || 40)));
  keys = resampleKeys(keys, N, !!opts.loop, opts.tension ?? 1);
  if (opts.lag) lagKeys(keys, duration, opts.lag, !!opts.loop);
  if (opts.ground) {
    const { bones, posBone } = opts.ground;
    const restMin = opts.ground.restMin;
    for (const k of keys) {
      poseRig(rig, rest, k.p, opts.ground.liftOnly ? k.pos : {});
      let mn = Infinity;
      for (const b of bones) mn = Math.min(mn, worldPos(rig, b).y);
      const dy = opts.ground.liftOnly ? Math.max(0, restMin - mn) : restMin - mn;
      const cur = k.pos[posBone] || [0, 0, 0];
      k.pos[posBone] = [cur[0], cur[1] + dy, cur[2]];
    }
  }
  if (opts.post) for (const k of keys) opts.post(k, rig, rest);
  if (opts.jaw && rig.bones[opts.jaw.bone]) for (const k of keys) k.p[opts.jaw.bone] = [opts.jaw.fn(k.t), 0, 0];

  const rotBones = new Set(), posBones = new Set();
  for (const k of keys) { Object.keys(k.p).forEach((b) => rotBones.add(b)); Object.keys(k.pos).forEach((b) => posBones.add(b)); }
  const times = keys.map((k) => k.t * duration);
  const tracks = [];
  for (const b of rotBones) {
    if (!rig.bones[b]) continue;
    const vals = [];
    let prev = null, moving = false;
    for (const k of keys) {
      const e = k.p[b] || [0, 0, 0];
      eulerToQuat(b, e[0], e[1], e[2], _q);
      if (prev && prev.dot(_q) < 0) { _q.x = -_q.x; _q.y = -_q.y; _q.z = -_q.z; _q.w = -_q.w; }
      prev = (prev || new THREE.Quaternion()).copy(_q);
      vals.push(_q.x, _q.y, _q.z, _q.w);
      if (Math.abs(_q.w) < 0.999999) moving = true;
    }
    if (!moving) continue;     // identity all the way: bone stays at rest (the mixer blends with the rest pose)
    tracks.push(new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, vals));
  }
  for (const b of posBones) {
    if (!rig.bones[b]) continue;
    const r = rest[b];
    const vals = [];
    for (const k of keys) {
      const d = k.pos[b] || [0, 0, 0];
      vals.push(r.x + d[0], r.y + d[1], r.z + d[2]);
    }
    tracks.push(new THREE.VectorKeyframeTrack(`${b}.position`, times, vals));
  }
  const clip = new THREE.AnimationClip(name, duration, tracks);
  clip.userData = { keys };
  return clip;
}

// Sample a function f(phase 0..1, i) into N+1 keys (last == first for loops)
export function sampleKeys(n, fn) {
  const keys = [];
  for (let i = 0; i <= n; i++) {
    const ph = i / n;
    const k = fn(ph, i);
    k.t = ph;
    keys.push(k);
  }
  return keys;
}
export const sin = (ph) => Math.sin(ph * Math.PI * 2);
export const cos = (ph) => Math.cos(ph * Math.PI * 2);
export const pos = (v) => Math.max(0, v);
export { D2R };

// Solve hand_R wrist rotation so the held item's long axis points along key.bl (world dir).
// tilt = the modeler's hold() tilt (radians about hand X); item axis in hand frame = Rx(tilt) * (0,1,0).
const _qf = new THREE.Quaternion(), _d = new THREE.Vector3(), _w = new THREE.Vector3(), _rx = new THREE.Quaternion();
const _ax = new THREE.Vector3(1, 0, 0);
export function solveBlades(rig, rest, keys, tilt, pre = '') {
  const fore = rig.bones[pre + 'lowerArm_R'];
  for (const k of keys) {
    if (!k.bl) continue;
    poseRig(rig, rest, k.p, k.pos);
    fore.getWorldQuaternion(_qf);
    _d.set(k.bl[0], k.bl[1], k.bl[2]).normalize();
    let best = 0, bestCost = Infinity;
    for (let deg = -170; deg <= 170; deg += 2) {
      _rx.setFromAxisAngle(_ax, deg * D2R + tilt);
      _w.set(0, 1, 0).applyQuaternion(_rx).applyQuaternion(_qf);
      const cost = Math.acos(Math.max(-1, Math.min(1, _w.dot(_d)))) + 0.0015 * Math.abs(deg);
      if (cost < bestCost) { bestCost = cost; best = deg; }
    }
    const h = pre + 'hand_R';
    k.p[h] = [best, 0, 0];
  }
}
