// Mounted clips: mount idle / gallop / attack / die with a rider seated on the saddle.
import * as THREE from 'three';
import { sampleKeys, sin, cos, pos as pz, buildClip, solveBlades, poseRig, worldPos, quatToEulerDeg } from './keys.js';
import { pose, attackSpecs, stance, LEG_KEYS, HOLD, WEAPON_TILT, jawFn, lagFor } from './humanoid.js';

const FEET = ['frontFoot_L', 'frontFoot_R', 'backFoot_L', 'backFoot_R'];
const bump = (t, c, w) => Math.exp(-(((t - c) / w) ** 2));

// Rider seat (legs only, in shorthand)
// ABD = upper-leg abduction (deg, outward). Rider feet must clear the barrel (see the numeric check in the scratchpad).
export const ABD = 34;
export const SEAT = { ulL: [-80, 0, ABD], ulR: [-80, 0, -ABD], llL: 70, llR: 70 };

const merge = (...ps) => { const o = {}; for (const p of ps) for (const [k, v] of Object.entries(p)) o[k] = v.slice(); return o; };
const addP = (p, bone, x = 0, y = 0, z = 0) => { const c = p[bone] || (p[bone] = [0, 0, 0]); c[0] += x; c[1] += y; c[2] += z; return p; };

// ---- mount pose helpers ---------------------------------------------------
// leg(f) puts the 4 legs from a phase function. cfg tunes amplitudes per mount.
function legsPose(p, cfg, ph, offs) {
  const side = (pre, sd, off, A, K) => {
    const s = sin(ph - off), c = cos(ph - off);
    const u = -A * s, l = 8 + K * pz(c) + 10 * pz(-s);
    p[`${pre}LegUpper_${sd}`] = [u, 0, 0];
    p[`${pre}LegLower_${sd}`] = [l, 0, 0];
    p[`${pre}Foot_${sd}`] = [-(u + l) * 0.8, 0, 0];
  };
  side('front', 'L', offs.fL, cfg.fAf ?? cfg.Af, cfg.fKf ?? cfg.Kf);
  side('front', 'R', offs.fR, cfg.fAf ?? cfg.Af, cfg.fKf ?? cfg.Kf);
  side('back', 'L', offs.bL, cfg.Ab, cfg.Kb);
  side('back', 'R', offs.bR, cfg.Ab, cfg.Kb);
}

const CFG = {
  horse: { Af: 34, Kf: 85, Ab: 30, Kb: 75, fAf: 22, fKf: 50 },
  wolf:  { Af: 38, Kf: 80, Ab: 34, Kb: 80, fAf: 24, fKf: 48 },
};
const CFG_WALK = {
  horse: { Af: 26, Kf: 52, Ab: 22, Kb: 44 },
  wolf:  { Af: 30, Kf: 56, Ab: 26, Kb: 50 },
};
const MOUNT_LAG = { neck: [0.07, 0.5], head: [0.06, 0.45], tail: [0.09, 0.35], jaw: [0.04, 0.5] };
const mountLag = (kind, rb) => ({ ...MOUNT_LAG, ...lagFor(kind, rb, 'rider_') });
// 4-beat walk: hind R, fore R, hind L, fore L
function walkMountPose(ph, cfg, kind) {
  const p = {};
  legsPose(p, cfg, ph, { bR: 0.0, fR: 0.25, bL: 0.5, fL: 0.75 });
  p.body = [1.2 * sin(ph * 2 + 0.3), 1.5 * sin(ph), 0];
  p.torso = [-1.2 * sin(ph * 2 + 0.6), -1.5 * sin(ph), 0];
  p.neck = [(kind === 'wolf' ? 12 : 4) + 5 * sin(ph * 2 - 0.4), 5 * sin(ph), 0];
  p.head = [(kind === 'wolf' ? 6 : 2) - 4 * sin(ph * 2 - 0.7), -6 * sin(ph), 0];
  p.jaw = [kind === 'wolf' ? 6 + 3 * cos(ph * 2) : 2, 0, 0];
  p.tail = [16 + 5 * sin(ph * 2 - 0.5), 0, 14 * sin(ph)];
  return p;
}

function galloPose(ph, cfg) {
  const p = {};
  // gallop sequence: hind R, hind L, fore R, fore L
  legsPose(p, cfg, ph, { bR: 0.0, bL: 0.10, fR: 0.38, fL: 0.48 });
  p.body = [5 * sin(ph + 0.1), 0, 0];
  p.torso = [-4 * sin(ph + 0.35), 0, 0];
  p.neck = [14 + 7 * sin(ph - 0.1), 0, 0];
  p.head = [-6 - 4 * sin(ph - 0.2), 0, 0];
  p.jaw = [6, 0, 0];
  p.tail = [28 + 12 * sin(ph - 0.3), 6 * sin(ph * 2), 0];
  return p;
}

function idleMountPose(ph, cfg, kind) {
  const p = {};
  const br = sin(ph);
  p.body = [br * 0.5, 0, 0];
  p.torso = [-br * 0.8, 0, 0];
  p.neck = [-4 + br * 2.5 + 3 * bump(ph, 0.5, 0.12), 8 * sin(ph - 0.1), 0];
  p.head = [4 + 4 * bump(ph, 0.5, 0.12) - br * 2, 10 * sin(ph - 0.25), 0];
  p.jaw = [2 + 2 * pz(br), 0, 0];
  p.tail = [14 + 4 * br, 0, 12 * sin(ph * 2)];
  // pawing with the front right leg once per cycle
  const paw = bump(ph, 0.62, 0.07);
  p.frontLegUpper_R = [-34 * paw, 0, 0];
  p.frontLegLower_R = [70 * paw, 0, 0];
  p.frontFoot_R = [-36 * paw, 0, 0];
  return p;
}

// mount stands (legs straight) with an action pose on top for attacks
function attackMountPose(t, hit, kind) {
  const p = idleMountPose(0, null, kind);
  const rear = bump(t, hit - 0.16, 0.12), dip = bump(t, hit + 0.04, 0.10);
  p.body = [-7 * rear + 6 * dip, 0, 0];
  p.torso = [-6 * rear + 4 * dip, 0, 0];
  p.neck = [-14 * rear + 22 * dip, 0, 0];
  p.head = [-10 * rear + 12 * dip, 0, 0];
  p.jaw = [4 * rear, 0, 0];
  p.tail = [20 + 18 * dip, 0, 6 * Math.sin(t * 20)];
  const step = bump(t, hit - 0.06, 0.12);
  p.frontLegUpper_L = [-32 * step - 10 * rear, 0, 0];
  p.frontLegLower_L = [55 * step + 20 * rear, 0, 0];
  p.frontFoot_L = [-23 * step * 0.8, 0, 0];
  p.backLegUpper_L = [14 * rear, 0, 0]; p.backLegUpper_R = [14 * rear, 0, 0];
  p.backLegLower_L = [10 * rear, 0, 0]; p.backLegLower_R = [10 * rear, 0, 0];
  return p;
}

function groundCfg(rig, rest) {
  poseRig(rig, rest, {}, {});
  let mn = Infinity;
  for (const f of FEET) mn = Math.min(mn, worldPos(rig, f).y);
  return { bones: FEET, posBone: 'body', restMin: mn };
}

// rider "world placement": set rider_hips so its world transform is (P, Q)
const _m = new THREE.Matrix4(), _t = new THREE.Matrix4(), _qq = new THREE.Quaternion(), _pp = new THREE.Vector3(), _s = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
function placeRider(rig, rest, key, P, Q) {
  poseRig(rig, rest, key.p, key.pos);
  rig.bones.saddle.updateWorldMatrix(true, false);
  _m.copy(rig.bones.saddle.matrixWorld).invert();
  _t.compose(P, Q, _one);
  _m.multiply(_t).decompose(_pp, _qq, _s);
  key.pos.rider_hips = [_pp.x - rest.rider_hips.x, _pp.y - rest.rider_hips.y, _pp.z - rest.rider_hips.z];
  key.p.rider_hips = quatToEulerDeg('rider_hips', _qq);
}
// Rider path: seated (follows saddle) until t0, then blends to the targets (piecewise linear in world space).
function riderPost(targets, t0, bladeTilt) {
  const tq = targets.map((r) => ({ t: r.t, P: new THREE.Vector3(...r.P), Q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r.E[0] * Math.PI / 180, r.E[1] * Math.PI / 180, r.E[2] * Math.PI / 180, 'XYZ')) }));
  return (k, rig, rest) => {
    if (k.t < t0) return;
    // world transform if left seated
    poseRig(rig, rest, k.p, k.pos);
    const Ps = worldPos(rig, 'rider_hips');
    const Qs = new THREE.Quaternion(); rig.bones.rider_hips.getWorldQuaternion(Qs);
    let P, Q;
    if (k.t <= tq[0].t) {
      const f = (k.t - t0) / (tq[0].t - t0), e = f * f * (3 - 2 * f);
      P = Ps.clone().lerp(tq[0].P, e); Q = Qs.clone().slerp(tq[0].Q, e);
    } else {
      let i = 0;
      while (i < tq.length - 2 && k.t > tq[i + 1].t) i++;
      const f = Math.min(1, (k.t - tq[i].t) / (tq[i + 1].t - tq[i].t));
      P = tq[i].P.clone().lerp(tq[i + 1].P, f); Q = tq[i].Q.clone().slerp(tq[i + 1].Q, f);
    }
    placeRider(rig, rest, k, P, Q);
    if (bladeTilt != null) {
      const w = Math.min(1, Math.max(0, (k.t - 0.4) / 0.4));
      const tmp = { p: { ...k.p }, pos: k.pos, bl: [-0.3, 0.05, 0.95] };
      solveBlades(rig, rest, [tmp], bladeTilt, 'rider_');
      const h = tmp.p.rider_hand_R;
      if (h) k.p.rider_hand_R = [h[0] * w, 0, 0];
    }
  };
}

// ---------------------------------------------------------------------------
export function buildMountedClips(rig, rest, style, ctx) {
  const mount = rig.options.mount || 'horse';
  const rb = rig.options.riderBuild || 'normal';
  const cfg = CFG[mount];
  const ground = groundCfg(rig, rest);
  const clips = {};
  const hold = HOLD[style] || HOLD.sword;
  // where the carried weapon points while idling / galloping
  const carry = style === 'lance' ? { idle: [0, 0.9, 0.45], gallop: [0, 0.3, 1] } : { idle: [0, 0.75, 0.65], gallop: [0, 0.6, 0.8] };
  const riderBase = (extra = {}) => pose({ ...SEAT, sp: [5, 0, 0], ch: [3, 0, 0], ...extra }, rb, 'rider_');

  // ---- idle (2.4 s) ----
  const jawR = (kind, hit) => ({ bone: 'rider_jaw', fn: jawFn(kind, rb, hit) });
  const idleKeys = sampleKeys(8, (ph) => {
    const p = idleMountPose(ph, cfg, mount);
    const r = riderBase({ uL: [hold.uL[0] - 6, 0, 4], lL: -58, uR: hold.uR, lR: hold.lR,
      sp: [5 + 1.2 * sin(ph), 0, 0], ch: [3 + 1.5 * sin(ph), 4 * sin(ph - 0.1), 0], hd: [-2, 8 * sin(ph - 0.25), 0] });
    return { p: merge(p, r), pos: {}, bl: carry.idle };
  });
  const preC = (ks) => solveBlades(rig, rest, ks, WEAPON_TILT[style] || 0, 'rider_');
  const tension = rb === 'thin' ? 0.8 : 1;
  clips.idle = buildClip(rig, rest, 'idle', 2.4, idleKeys, { loop: true, ground, pre: WEAPON_TILT[style] ? preC : null, tension, lag: mountLag('idle', rb), jaw: jawR('idle') });
  clips.work = buildClip(rig, rest, 'work', 2.4, idleKeys, { loop: true, ground, pre: WEAPON_TILT[style] ? preC : null, tension, lag: mountLag('idle', rb), jaw: jawR('idle') });
  clips.work.name = 'work';

  const strideOf = (clip, dur, duty) => {
    let zmin = Infinity, zmax = -Infinity;
    for (const k of clip.userData.keys) {
      poseRig(rig, rest, k.p, k.pos);
      const z = worldPos(rig, 'frontFoot_L').z - worldPos(rig, 'torso').z;
      zmin = Math.min(zmin, z); zmax = Math.max(zmax, z);
    }
    return (zmax - zmin) / (duty * dur);
  };

  // ---- walk: 4-beat walk (1.0 s), rider swaying gently ----
  const wcfg = CFG_WALK[mount];
  const wdur = mount === 'wolf' ? 0.8 : 1.0;
  const wk = sampleKeys(16, (ph) => {
    const p = walkMountPose(ph, wcfg, mount);
    const r = riderBase({ uL: [hold.uL[0] - 8, 0, 4], lL: -58, uR: hold.uR, lR: hold.lR,
      sp: [6 - 1.5 * sin(ph * 2 + 0.2), 3 * sin(ph), 0], ch: [3 + 1.2 * sin(ph * 2 + 0.2), -5 * sin(ph), 0], hd: [-3, 4 * sin(ph - 0.2), 0] });
    return { p: merge(p, r), pos: { body: [0.012 * sin(ph), 0, 0] }, bl: carry.idle };
  });
  const walk = buildClip(rig, rest, 'walk', wdur, wk, { loop: true, ground, pre: WEAPON_TILT[style] ? preC : null, tension, lag: mountLag('walk', rb), jaw: jawR('walk') });
  walk.userData.strideSpeed = strideOf(walk, wdur, 0.68);
  clips.walk = walk;

  // ---- run = gallop (0.6 s) ----
  const rdur = mount === 'wolf' ? 0.52 : 0.6;
  const gal = sampleKeys(24, (ph) => {
    const p = galloPose(ph, cfg);
    const bobR = sin(ph + 0.1);
    const r = riderBase({ uL: [-38, 0, 4], lL: -58, uR: [hold.uR[0] - 10, 0, hold.uR[2]], lR: hold.lR,
      sp: [14 + 2 * bobR, 0, 0], ch: [8 - 3 * bobR, 0, 0], nk: [-4, 0, 0], hd: [-8, 0, 0] });
    return { p: merge(p, r), pos: { body: [0, 0.03 * pz(sin(ph + 0.2)), 0] }, bl: carry.gallop };
  });
  // wolf: paws touch down on the ground plane, so the whole body is raised 0.04 m in the run (review #10)
  const runLift = mount === 'wolf' ? (k) => { k.pos.body[1] += 0.04; } : null;
  const run = buildClip(rig, rest, 'run', rdur, gal, { loop: true, ground, pre: WEAPON_TILT[style] ? preC : null, tension, lag: mountLag('run', rb), jaw: jawR('run'), post: runLift });
  run.userData.strideSpeed = strideOf(run, rdur, 0.42);
  clips.run = run;

  // ---- attack (rider layer + mount lunge) ----
  const a = attackSpecs(style);
  const specs = a.specs.map((s) => {
    const c = { ...s };
    for (const k of LEG_KEYS) delete c[k];
    return c;
  });
  const dur = Math.max(1.0, a.dur);
  const atkKeys = specs.map((s) => {
    const r = pose({ ...SEAT, ...s, sp: addV(s.sp, [5, 0, 0]), ch: addV(s.ch, [3, 0, 0]) }, rb, 'rider_');
    const m = attackMountPose(s.t, a.hit, mount);
    return { t: s.t, p: merge(m, r), pos: {}, bl: s.bl };
  });
  clips.attack = buildClip(rig, rest, 'attack', dur, atkKeys, { ground, pre: (ks) => solveBlades(rig, rest, ks, WEAPON_TILT[style] || 0, 'rider_'), tension, lag: mountLag('attack', rb), jaw: jawR('attack', a.hit) });
  clips.attack.userData.hitTime = a.hit;

  // ---- levelup (1.4 s): mount rears, rider throws both arms (and weapon) up ----
  {
    const arms = (t, o = {}) => ({ t, uL: [-168, 0, -12], lL: -20, uR: [-172, 0, 12], lR: -18, ch: [-12, 0, 0], sp: [-2, 0, 0], hd: [-14, 0, 0], ...o });
    const lk = [
      { t: 0, uL: hold.uL, lL: hold.lL, uR: hold.uR, lR: hold.lR },
      arms(0.3, { uL: [-120, 0, -10], uR: [-126, 0, 10] }),
      arms(0.5), arms(0.75, { uL: [-160, 0, -14], uR: [-164, 0, 14] }), arms(1),
    ].map((r) => {
      const m = attackMountPose(r.t, 0.62, mount);
      const rp = pose({ ...SEAT, ...r, sp: addV(r.sp, [5, 0, 0]), ch: addV(r.ch, [3, 0, 0]) }, rb, 'rider_');
      return { t: r.t, p: merge(m, rp), pos: {}, bl: r.t > 0 ? [0, 1, 0.05] : carry.idle };
    });
    clips.levelup = buildClip(rig, rest, 'levelup', 1.4, lk, { ground, pre: (ks) => solveBlades(rig, rest, ks, WEAPON_TILT[style] || 0, 'rider_'), tension, lag: mountLag('levelup', rb), jaw: jawR('levelup') });
  }

  // ---- die (1.5 s): mount rolls onto its side, rider is thrown and lies beside it ----
  const hipY = rig.dims.mount.backHeight;
  const restLow = 0.32;                   // pivot height once lying on its side
  const mkKey = (t, bodyRot, bodyDy, mountExtra, rider, riderPose) => {
    const k = { t, p: { ...mountExtra, body: bodyRot }, pos: { body: [0, bodyDy, rider?.slide || 0] } };
    Object.assign(k.p, pose(riderPose || { ...SEAT }, rb, 'rider_'));
    k.rider = rider;
    return k;
  };
  const front = (u, l) => ({ frontLegUpper_L: [u, 0, 0], frontLegUpper_R: [u, 0, 0], frontLegLower_L: [l, 0, 0], frontLegLower_R: [l, 0, 0] });
  const back = (u, l) => ({ backLegUpper_L: [u, 0, 0], backLegUpper_R: [u, 0, 0], backLegLower_L: [l, 0, 0], backLegLower_R: [l, 0, 0] });
  const sx = rest.body.z + rig.bones.saddle.position.z;
  const keysD = [
    mkKey(0, [0, 0, 0], 0, { ...front(0, 0), neck: [0, 0, 0] }, null, { ...SEAT, sp: [5, 0, 0], uL: [-30, 0, 4], lL: -55, uR: [-25, 0, -8], lR: -60 }),
    mkKey(0.18, [-22, 0, 0], 0.05, { ...front(-50, 60), ...back(20, 20), neck: [-28, 0, 0], head: [-18, 0, 0], jaw: [30, 0, 0], tail: [50, 0, 0] }, null,
      { ...SEAT, sp: [-14, 0, 0], ch: [-12, 0, 0], uL: [-70, 0, 30], uR: [-70, 0, -30], lL: -20, lR: -20 }),
    mkKey(0.5, [-6, 0, 30], -0.45, { ...front(-30, 80), ...back(30, 70), neck: [-10, 20, 0], head: [8, 0, 10], jaw: [20, 0, 0] }, { P: [-0.3, 1.9, sx - 0.2], E: [-40, 0, 50] },
      { ...SEAT, uL: [-120, 0, 30], uR: [-120, 0, -30], lL: -20, lR: -20 }),
    mkKey(0.78, [0, 0, 70], -(hipY - restLow) * 0.85, { ...front(-30, 60), ...back(20, 50), neck: [0, 20, -10], head: [0, 0, 0], jaw: [10, 0, 0] }, { P: [-1.0, 0.7, sx - 0.5], E: [-70, 0, 20] },
      { ...SEAT, uL: [-30, 0, 60], uR: [-30, 0, -60], lL: -10, lR: -10, ulL: [-30, 0, 20], ulR: [-10, 0, -20], llL: 30, llR: 20 }),
    mkKey(1, [0, 0, 90], -(hipY - restLow), { ...front(-12, 30), ...back(14, 30), neck: [0, 28, -14], head: [0, 0, 0], jaw: [10, 0, 0], tail: [0, 0, 20] }, { P: [-1.2, 0.14, sx - 0.2], E: [-90, 0, 0] },
      { uL: [0, 0, 62], uR: [0, 0, -62], lL: -6, lR: -6, ulL: [0, 0, 9], ulR: [0, 0, -9], llL: 6, llR: 4, hd: [-4, 0, 0] }),
  ];
  const targets = keysD.filter((k) => k.rider && k.rider.P).map((k) => ({ t: k.t, P: k.rider.P, E: k.rider.E }));
  const dk = keysD.map((k) => ({ t: k.t, p: k.p, pos: k.pos }));
  const dieClip = buildClip(rig, rest, 'die', 1.5, dk, {
    ground: { ...ground, liftOnly: true }, lag: { neck: [0.06, 0.4], tail: [0.08, 0.35] }, jaw: jawR('die'),
    post: riderPost(targets, 0.3, WEAPON_TILT[style] ? WEAPON_TILT[style] : null),
  });
  clips.die = dieClip;
  return clips;
}

const addV = (a, b) => { const o = (a || [0, 0, 0]).slice(); o[0] += b[0]; o[1] += b[1]; o[2] += b[2]; return o; };
