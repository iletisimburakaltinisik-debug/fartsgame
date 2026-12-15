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

// Insert n-1 linearly interpolated keys between each pair (so ground contact is solved on a fine grid).
function densify(keys, n) {
  const out = [];
  const lerpMap = (a, b, f, zero) => {
    const o = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = a[k] || zero, y = b[k] || zero;
      o[k] = [x[0] + (y[0] - x[0]) * f, x[1] + (y[1] - x[1]) * f, x[2] + (y[2] - x[2]) * f];
    }
    return o;
  };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    for (let j = 0; j < n; j++) {
      const f = j / n;
      out.push(j === 0 ? a : { t: a.t + (b.t - a.t) * f, p: lerpMap(a.p, b.p, f, [0, 0, 0]), pos: lerpMap(a.pos, b.pos, f, [0, 0, 0]) });
    }
  }
  out.push(keys[keys.length - 1]);
  return out;
}

// Build a clip from keys.
//   opts.loop     -> force last key = first key
//   opts.ground   -> { bones: [footBones], posBone: 'hips'|'body' } lift posBone so lowest foot rests on the ground
//   opts.post     -> optional fn(key, rig, rest) called after ground fix to tweak key (e.g. rider placement)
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

  if (opts.ground || opts.densify) keys = densify(keys, opts.densify || 4);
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

  const rotBones = new Set(), posBones = new Set();
  for (const k of keys) { Object.keys(k.p).forEach((b) => rotBones.add(b)); Object.keys(k.pos).forEach((b) => posBones.add(b)); }
  const times = keys.map((k) => k.t * duration);
  const tracks = [];
  for (const b of rotBones) {
    if (!rig.bones[b]) continue;
    const vals = [];
    let prev = null;
    for (const k of keys) {
      const e = k.p[b] || [0, 0, 0];
      eulerToQuat(b, e[0], e[1], e[2], _q);
      if (prev && prev.dot(_q) < 0) { _q.x = -_q.x; _q.y = -_q.y; _q.z = -_q.z; _q.w = -_q.w; }
      prev = (prev || new THREE.Quaternion()).copy(_q);
      vals.push(_q.x, _q.y, _q.z, _q.w);
    }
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
