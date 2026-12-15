// Humanoid clips: idle, walk, work, die and the attack styles.
// Poses are authored with a shorthand ("spec") and expanded to bone eulers by pose().
//   uL uR  upper arm [x,y,z]      lL lR  elbow x (or [x,y,z])     hL hR  hand [x,y,z]
//   sp ch nk hd  spine/chest/neck/head [x,y,z]    hp hips rotation [x,y,z]
//   ulL ulR upper leg [x,y,z]     llL llR knee x    fL fR foot extra x (added to auto flat-foot)
//   h  hips position offset [dx,dy,dz] (metres)
import { sampleKeys, sin, cos, pos as pz, buildClip } from './keys.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, t) => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };

export const LEG_KEYS = ['ulL', 'ulR', 'llL', 'llR', 'fL', 'fR', 'fzL', 'fzR', 'h', 'hp'];

const arr = (v) => (v == null ? null : Array.isArray(v) ? v.slice() : [v, 0, 0]);

// build: 'normal' | 'bulky' | 'thin'
export function pose(s, build = 'normal', pre = '') {
  const p = {};
  const set = (bone, v) => { const a = arr(v); if (a) p[pre + bone] = a; };
  set('upperArm_L', s.uL); set('upperArm_R', s.uR);
  set('lowerArm_L', s.lL); set('lowerArm_R', s.lR);
  set('hand_L', s.hL); set('hand_R', s.hR);
  set('spine', s.sp); set('chest', s.ch); set('neck', s.nk); set('head', s.hd);
  set('hips', s.hp);
  set('upperLeg_L', s.ulL); set('upperLeg_R', s.ulR);
  set('lowerLeg_L', s.llL); set('lowerLeg_R', s.llR);
  const ul = (v) => (arr(v) || [0, 0, 0])[0];
  const kn = (v) => (arr(v) || [0, 0, 0])[0];
  if (s.ulL != null || s.llL != null || s.fL != null) set('foot_L', [-(ul(s.ulL) + kn(s.llL)) + (s.fL || 0), 0, 0]);
  if (s.ulR != null || s.llR != null || s.fR != null) set('foot_R', [-(ul(s.ulR) + kn(s.llR)) + (s.fR || 0), 0, 0]);
  if (s.fzL != null) p[pre + 'foot_L'] = (p[pre + 'foot_L'] || [0, 0, 0]).slice(), p[pre + 'foot_L'][2] = s.fzL;
  if (s.fzR != null) p[pre + 'foot_R'] = (p[pre + 'foot_R'] || [0, 0, 0]).slice(), p[pre + 'foot_R'][2] = s.fzR;
  if (build === 'bulky') {
    const add = (bone, x) => { const k = pre + bone; (p[k] || (p[k] = [0, 0, 0]))[0] += x; };
    add('spine', 5); add('chest', 7); add('neck', 6); add('head', -8);
    for (const b of ['upperArm_L', 'upperArm_R']) { const k = pre + b; (p[k] || (p[k] = [0, 0, 0])); p[k][2] += b.endsWith('L') ? 7 : -7; }
  }
  return p;
}

export function makeKey(spec, build, pre = '') {
  const k = { t: spec.t, p: pose(spec, build, pre), pos: {}, bl: spec.bl };
  if (spec.h) k.pos[pre + 'hips'] = spec.h.slice();
  return k;
}
export const keysFrom = (specs, build, pre = '') => specs.map((s) => makeKey(s, build, pre));

// ---------------------------------------------------------------------------
// Arm "hold" per attack style, used by idle and (reduced swing) walk.
// ---------------------------------------------------------------------------
export const HOLD = {
  sword: { uL: [-12, 0, 6], lL: -50, uR: [-22, 0, -6], lR: -45 },
  axe2h: { uL: [-38, 0, -8], lL: -50, uR: [-38, 0, 8], lR: -48 },
  bow:   { uL: [-30, 0, 4], lL: -30, uR: [-12, 0, -8], lR: -40 },
  throw: { uL: [-8, 0, 6], lL: -25, uR: [-14, 0, -8], lR: -40 },
  lance: { uL: [-30, 0, 4], lL: -55, uR: [-25, 0, -8], lR: -60 },
  cast:  { uL: [-14, 0, 6], lL: -35, uR: [-22, 0, -8], lR: -42 },
};
const holdOf = (style) => HOLD[style] || HOLD.sword;

// ---------------------------------------------------------------------------
// idle  (2.4 s loop)
// ---------------------------------------------------------------------------
export function idleSpecs(style, build) {
  if (build === 'bulky') return bulkyIdleSpecs(style);
  const hd = holdOf(style);
  const thin = build === 'thin';
  const mk = (t, br, look, shift, extra = {}) => ({
    t,
    uL: [hd.uL[0] - br * 1.5, hd.uL[1], hd.uL[2]], lL: hd.lL, uR: [hd.uR[0] - br * 1.5, hd.uR[1], hd.uR[2]], lR: hd.lR,
    sp: [br * 0.8, 0, shift * 1.5], ch: [br * 1.4, -look * 0.4, -shift], hd: [-br * 1.2 + (extra.nod || 0), look, 0],
    ulL: [-4, 0, 0], ulR: [-4, 0, 0], llL: 8 + shift * 0.6, llR: 8 - shift * 0.6,
    h: [shift * 0.006, 0, 0],
    ...extra,
  });
  if (thin) {
    // stiff, with sudden little head twitches
    return [
      mk(0, 0, 0, 0), mk(0.18, 1, 0, 0), mk(0.30, 1.2, 14, 0.4, { nod: 3 }), mk(0.34, 1.2, 14, 0.4, { nod: 3 }),
      mk(0.55, 0.3, 14, 0, { nod: 0 }), mk(0.60, 0.3, -12, -0.5), mk(0.80, 1.2, -12, -0.5), mk(0.84, 0.6, 0, 0), mk(1, 0, 0, 0),
    ];
  }
  return [mk(0, 0, 0, 0), mk(0.25, 1.4, 6, 0.6), mk(0.5, 0.2, 14, 1), mk(0.75, 1.4, -8, -0.5), mk(1, 0, 0, 0)];
}

// ---------------------------------------------------------------------------
// walk  (1.0 s per full cycle)
// ---------------------------------------------------------------------------
// flattened sine: more constant leg angular speed through mid-stance -> less foot sliding
const K = 0.93, KN = Math.asin(K);
const shape = (s) => Math.asin(K * s) / KN;

export function walkSpecs(style, build) {
  if (build === 'bulky') return bulkyWalkSpecs(style);
  const hd = holdOf(style);
  const thin = build === 'thin', bulky = build === 'bulky';
  const A = bulky ? 24 : thin ? 23 : 25;       // hip swing (deg); small angle keeps the hip bob to ~5 cm
  const B = bulky ? 30 : thin ? 20 : 32;       // arm swing
  const N = thin ? 8 : 16;
  const holdL = style === 'bow' || style === 'axe2h' || style === 'lance' || style === 'sword' ? 0.3 : 0.85;
  const holdR = style === 'axe2h' || style === 'lance' || style === 'cast' ? 0.3 : 0.85;
  return sampleKeys(N, (ph) => {
    const sL = sin(ph), sR = -sL;                 // forward swing amount of each leg (+ = forward)
    const cL = cos(ph), cR = -cL;
    const leg = (s, c) => [-A * shape(s), 0, 0];
    const knee = (s, c) => (4 + (c <= 0 ? 20 * c * c : 64 * c * (thin ? 0.85 : 1)) + 30 * Math.pow(pz(-s), 3));
    const foot = (s, c) => 24 * pz(-s) * pz(-s);   // toe-off while the leg is behind
    const aL = B * sL, aR = B * sR;                 // arm swings opposite its leg
    return {
      uL: [hd.uL[0] * holdL + aL * (1 - holdL * 0.8), 0, hd.uL[2] + 3], lL: hd.lL * holdL + (-22 - 24 * pz(-sL)) * (1 - holdL),
      uR: [hd.uR[0] * holdR + aR * (1 - holdR * 0.8), 0, hd.uR[2] - 3], lR: hd.lR * holdR + (-22 - 24 * pz(-sR)) * (1 - holdR),
      hp: [0, -6 * sL, 0],
      sp: [bulky ? 3 : 1, 3 * sL, 0], ch: [thin ? 0 : 2, 7 * sL, 0], hd: [-2, -5 * sL * 0.8, 0],
      ulL: leg(sL, cL), ulR: leg(sR, cR),
      llL: knee(sL, cL), llR: knee(sR, cR),
      fL: foot(sL, cL), fR: foot(sR, cR),
      h: [0.012 * cos(ph), 0, 0],
    };
  });
}


// ---------------------------------------------------------------------------
// run  (loop, same phase convention as walk so walk <-> run blends stay in step:
//        sL = sin(ph) = forward swing of the left leg; contact of the left foot at ph ~ 0.25)
// ---------------------------------------------------------------------------
export const RUN_DUR = { normal: 0.66, thin: 0.72, bulky: 0.6 };
export function runSpecs(style, build) {
  const hd = holdOf(style);
  const thin = build === 'thin', bulky = build === 'bulky';
  const A = bulky ? 36 : thin ? 34 : 42;       // leg reach (deg)
  const B = bulky ? 62 : thin ? 40 : 58;       // arm swing
  const lean = bulky ? 12 : thin ? 8 : 9;
  const holdL = style === 'bow' || style === 'axe2h' || style === 'lance' || style === 'sword' ? 0.3 : 0.8;
  const holdR = style === 'axe2h' || style === 'lance' || style === 'cast' ? 0.3 : 0.8;
  return sampleKeys(24, (ph) => {
    const sL = sin(ph), sR = -sL, cL = cos(ph), cR = -cL;
    const hip = (s) => -(s > 0 ? A * shape(s) : A * 0.72 * shape(s));
    const knee = (s, c) => 12 + (c > 0 ? 84 * Math.pow(c, 1.5) : 26 * c * c) + 26 * Math.pow(pz(-s), 3);
    const toe = (s) => 28 * pz(-s) * pz(-s);
    const roll = bulky ? -9 * cL : 0;
    const zL = bulky ? 8 + 3 * pz(cL) : 0, zR = bulky ? -(8 + 3 * pz(cR)) : 0;
    const flex = (s, h) => hd.lL * h + (-78 - 26 * pz(-s)) * (1 - h);
    const out = {
      uL: [hd.uL[0] * holdL + B * sL * (1 - holdL * 0.8), 0, hd.uL[2] + 3 + (bulky ? 5 * pz(-sL) : 0)],
      lL: flex(sL, holdL),
      uR: [hd.uR[0] * holdR + B * sR * (1 - holdR * 0.8), 0, hd.uR[2] - 3 - (bulky ? 5 * pz(-sR) : 0)],
      lR: flex(sR, holdR),
      hp: [3, -9 * sL, roll],
      sp: [lean * 0.5, 4 * sL, -0.7 * roll], ch: [lean * 0.7 + 1.5 * cos(ph * 2), 11 * sL, -0.7 * roll],
      nk: [-lean * 0.35, 0, 0], hd: [-lean * 0.7 + (bulky ? 3 * cos(ph * 2 + 0.2) : 0), -8 * sL, 0.4 * roll],
      ulL: [hip(sL), bulky ? 5 : 0, zL], ulR: [hip(sR), bulky ? -5 : 0, zR],
      llL: knee(sL, cL), llR: knee(sR, cR),
      fL: toe(sL), fR: toe(sR),
      h: [bulky ? -0.05 * cL : 0.012 * cL, 0, 0],
    };
    if (bulky) { out.fzL = -(roll + zL); out.fzR = -(roll + zR); }
    return out;
  });
}

// ---------------------------------------------------------------------------
// Jaw (open angle in degrees about X; positive = chin down). Orcs roar on attack / levelup,
// undead clack, humans only shout a little. Subtle in idle.
// ---------------------------------------------------------------------------
const bumpT = (t, c, w) => Math.exp(-(((t - c) / w) ** 2));
export function jawFn(kind, build, hit = 0.5) {
  const orc = build === 'bulky', und = build === 'thin';
  const TAU = Math.PI * 2;
  if (orc) {
    switch (kind) {
      case 'attack': return (t) => 34 * (smooth(0.03, hit - 0.05, t) - smooth(hit + 0.08, hit + 0.34, t)) * (1 + 0.08 * Math.sin(t * 90)) + 3;
      case 'levelup': return (t) => 38 * (smooth(0.2, 0.4, t) - smooth(0.85, 1.0, t) * 0.4) * (1 + 0.07 * Math.sin(t * 80)) + 3;
      case 'die': return (t) => 4 + 36 * smooth(0.05, 0.3, t);
      case 'run': return (t) => 11 + 7 * Math.cos(t * TAU * 2);
      case 'walk': return (t) => 4 + 3 * Math.cos(t * TAU * 2);
      default: return (t) => 3 + 2.5 * Math.sin(t * TAU * 2) + 9 * bumpT(t, 0.9, 0.025);
    }
  }
  if (und) {
    const clack = (t, c, a) => a * bumpT(t, c, 0.022);
    switch (kind) {
      case 'attack': return (t) => clack(t, hit - 0.32, 18) + clack(t, hit - 0.21, 22) + clack(t, hit - 0.1, 26) + 34 * bumpT(t, hit + 0.02, 0.07);
      case 'levelup': return (t) => [0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76].reduce((a, c) => a + clack(t, c, 22), 0);
      case 'die': return (t) => 38 * smooth(0.05, 0.4, t) + clack(t, 0.62, 10);
      case 'run': return (t) => 4 + 12 * pz(Math.sin(t * TAU * 4));
      case 'walk': return (t) => 2 + 8 * bumpT(t, 0.25, 0.04) + 8 * bumpT(t, 0.75, 0.04);
      default: return (t) => clack(t, 0.31, 14) + clack(t, 0.355, 12) + clack(t, 0.81, 10) + clack(t, 0.85, 14) + 1.5;
    }
  }
  switch (kind) {
    case 'attack': return (t) => 14 * bumpT(t, hit - 0.04, 0.12);
    case 'levelup': return (t) => 22 * smooth(0.25, 0.45, t) * (1 - 0.5 * smooth(0.85, 1, t));
    case 'die': return (t) => 30 * smooth(0.05, 0.4, t);
    case 'run': return (t) => 4 + 3 * Math.cos(t * TAU * 2);
    default: return () => 0;
  }
}

// ---------------------------------------------------------------------------
// Follow-through filters ({ bone: [delay s, damping ratio] }): the distal bones trail the proximal ones.
// ---------------------------------------------------------------------------
export function lagFor(kind, build, pre = '') {
  const f = build === 'bulky' ? 1.5 : build === 'thin' ? 0.6 : 1;
  const z = build === 'thin' ? 0.9 : build === 'bulky' ? 0.45 : 0.55;
  const L = (d, zz = z) => [d * f, zz];
  const base = { head: L(0.06), neck: L(0.04), chest: L(0.025), hand_L: L(0.045, 0.45) };
  let o;
  if (kind === 'attack') o = { head: L(0.05), neck: L(0.035), chest: L(0.02), hand_L: L(0.035, 0.45) };
  else if (kind === 'die') o = { head: L(0.07, 0.4), neck: L(0.05, 0.4), hand_L: L(0.05, 0.4), hand_R: L(0.05, 0.4), lowerArm_L: L(0.04, 0.4), lowerArm_R: L(0.04, 0.4) };
  else if (kind === 'idle') o = { ...base, hand_R: L(0.05, 0.5), lowerArm_L: L(0.04), lowerArm_R: L(0.04) };
  else if (kind === 'work') o = { ...base, lowerArm_L: L(0.03) };
  else o = { ...base, lowerArm_L: L(0.035), lowerArm_R: L(0.035) };   // walk, run, levelup
  const r = {};
  for (const [b, v] of Object.entries(o)) r[pre + b] = v;
  return r;
}

// ---------------------------------------------------------------------------
// ORC (bulky) personality: comic waddle walk, breathing idle, heavy attacks, levelup.
// ---------------------------------------------------------------------------
export const BULKY_WALK_DUR = 0.85;
const bump = (t, c, w) => Math.exp(-(((t - c) / w) ** 2));

function bulkyWalkSpecs(style) {
  const hd = holdOf(style);
  const A = 27, B = 46;                 // leg swing / arm swing (deg)
  const holdL = style === 'bow' || style === 'axe2h' || style === 'lance' || style === 'sword' ? 0.3 : 0.85;
  const holdR = style === 'axe2h' || style === 'lance' || style === 'cast' ? 0.3 : 0.85;
  return sampleKeys(16, (ph) => {
    const sL = sin(ph), sR = -sL, cL = cos(ph);
    const roll = -10 * cL;                // + = left hip up (left foot planted around ph 0.5)
    const leg = (s) => [-A * shape(s), 0, 0];
    const knee = (s, c) => 10 + (c <= 0 ? 16 * c * c : 62 * c) + 26 * Math.pow(pz(-s), 3);
    const foot = (s) => 22 * pz(-s) * pz(-s);
    const cR = -cL;
    const zL = 10 + 3 * pz(cL), zR = -(10 + 3 * pz(cR));
    const armL = (s) => hd.lL;
    return {
      uL: [hd.uL[0] * holdL + B * sL * (1 - holdL * 0.8), 0, hd.uL[2] + 4 + 6 * pz(-sL)],
      lL: hd.lL * holdL + (-32 - 30 * pz(-sL)) * (1 - holdL),
      uR: [hd.uR[0] * holdR + B * sR * (1 - holdR * 0.8), 0, hd.uR[2] - 4 - 6 * pz(-sR)],
      lR: hd.lR * holdR + (-32 - 30 * pz(-sR)) * (1 - holdR),
      hp: [0, -7 * sL, roll],
      sp: [6, 4 * sL, -0.8 * roll], ch: [4 + 2 * cos(ph * 2), 10 * sL, -0.8 * roll],
      nk: [2, 0, 0], hd: [-4 + 4 * cos(ph * 2 + 0.2), -7 * sL, 0.5 * roll],
      ulL: [leg(sL)[0], 6, zL], ulR: [leg(sR)[0], -6, zR],
      llL: knee(sL, cL), llR: knee(sR, cR),
      fL: foot(sL), fR: foot(sR),
      fzL: -(roll + zL), fzR: -(roll + zR),
      h: [-0.06 * cL, 0, 0],
    };
  });
}

// Orc idle only (ART_REVIEW #10): the brute's axe clipped through the right shoulder pad.
// DROP: upper arm X in degrees (+ = arm swings down/back), ~4 cm lower hand at arm length.
// WRIST: hand_R X in radians, tilts the weapon haft off the pad.
const BULKY_IDLE_DROP_R = 4;
const BULKY_IDLE_WRIST_R = 0.1 * 180 / Math.PI;
function bulkyIdleSpecs(style) {
  const hd = holdOf(style);
  return sampleKeys(12, (ph) => {
    const br = sin(ph * 2 + 0.0);         // breathing, 2 per loop
    const sh = sin(ph);                    // slow weight shift
    const clench = bump(ph, 0.24, 0.05) + bump(ph, 0.33, 0.04);
    const roll = bump(ph, 0.66, 0.07);     // shoulder roll
    const snort = bump(ph, 0.9, 0.03);
    const sway = 5 * sin(ph + 0.15);
    return {
      uL: [hd.uL[0] - 3 * br + sway - 10 * roll, 0, hd.uL[2] + 2 + 2.5 * br + 9 * roll], lL: hd.lL - 22 * clench - 3 * br,
      uR: [hd.uR[0] + BULKY_IDLE_DROP_R - 3 * br - sway * 0.6 - 10 * roll, 0, hd.uR[2] - 2 - 2.5 * br - 9 * roll], lR: hd.lR - 6 * clench,
      hL: [-22 * clench, 0, 0],
      hR: [BULKY_IDLE_WRIST_R, 0, 0],
      hp: [0, 0, 2.5 * sh],
      sp: [3 - 3 * br + 2 * snort, 3 * sh, -2 * sh], ch: [3 - 7 * br + 3 * snort + 3 * roll, -10 * roll + 3 * sh, 0], nk: [1, 0, 0],
      hd: [-3 + 2 * br - 5 * snort, 22 * sin(ph - 0.3) * (1 - roll), 4 * sh],
      ulL: [-4, 0, 9], ulR: [-4, 0, -9], llL: 12 + 2 * sh, llR: 12 - 2 * sh,
      fzL: -9 - 2.5 * sh, fzR: 9 - 2.5 * sh,
      h: [0.025 * sh, 0, 0],
    };
  });
}

// ---- attack transform for the orc: bigger wind-up, short hold, overshoot, wide crouched stance
const TORSO = ['sp', 'ch', 'hd', 'hp'];
const ARMS = ['uL', 'lL', 'uR', 'lR'];
const amp = (s, base, f, fields) => {
  const o = { ...s };
  for (const k of fields) {
    if (s[k] == null) continue;
    const a = arr(s[k]), b = arr(base[k]) || [0, 0, 0];
    o[k] = [b[0] + (a[0] - b[0]) * f, b[1] + (a[1] - b[1]) * f, b[2] + (a[2] - b[2]) * f];
  }
  return o;
};
function bulkyAttack(a) {
  const base = a.specs[0];
  const hi = a.specs.findIndex((s) => Math.abs(s.t - a.hit) < 1e-6);
  const out = a.specs.map((s, i) => {
    let o = s;
    if (i > 0 && i < hi) o = amp(amp(o, base, 0.9, TORSO), base, 1.1, ARMS);
    else if (i > hi && i < a.specs.length - 2) o = amp(amp(o, base, 1.15, TORSO), base, 1.15, ARMS);
    // wide, bent-kneed stance
    const lz = arr(o.ulL) || [0, 0, 0], rz = arr(o.ulR) || [0, 0, 0];
    const ulL = [lz[0], lz[1], lz[2] + 7], ulR = [rz[0], rz[1], rz[2] - 7];
    const sq = i === hi ? 10 : 0;     // squash on impact
    return { ...o, ulL, ulR, llL: (o.llL == null ? 14 : o.llL) + 8 + sq, llR: (o.llR == null ? 10 : o.llR) + 8 + sq, fzL: -ulL[2], fzR: -ulR[2] };
  });
  // hold the wind-up peak briefly
  if (hi > 1) {
    const pk = out[hi - 1], t = pk.t + (a.hit - pk.t) * 0.45;
    const hold = { ...pk, t, sp: [(arr(pk.sp) || [0, 0, 0])[0] - 3, ...(arr(pk.sp) || [0, 0, 0]).slice(1)], ch: [(arr(pk.ch) || [0, 0, 0])[0] - 4, ...(arr(pk.ch) || [0, 0, 0]).slice(1)] };
    out.splice(hi, 0, hold);
  }
  return { ...a, dur: a.dur * 1.15, specs: out };
}

// ---------------------------------------------------------------------------
// levelup (1.3 s one-shot): crouch, spring up with both arms raised and the weapon high, land, hold.
// ---------------------------------------------------------------------------
export function levelupSpecs(style) {
  const hd = holdOf(style);
  const up = (t, o = {}) => ({
    t, uL: [-168, 0, -12], lL: -22, uR: [-172, 0, 12], lR: -20,
    sp: [-6, 0, 0], ch: [-12, 0, 0], hd: [-14, 0, 0], ulL: [-6, 0, 5], ulR: [-6, 0, -5], llL: 10, llR: 10, bl: [0, 1, 0.05], ...o,
  });
  return [
    { t: 0, uL: hd.uL, lL: hd.lL, uR: hd.uR, lR: hd.lR, ...stance, bl: [0, 0.6, 0.8] },
    { t: 0.16, uL: [18, 0, 16], lL: -25, uR: [20, 0, -16], lR: -30, ulL: [-34, 0, 8], ulR: [-30, 0, -8], llL: 60, llR: 56, sp: [14, 0, 0], ch: [18, 0, 0], hd: [6, 0, 0], h: [0, -0.1, 0.02], bl: [0, 0.3, 0.9] },
    up(0.38, { ulL: [-30, 0, 6], ulR: [-24, 0, -6], llL: 55, llR: 45, h: [0, 0.16, 0] }),
    up(0.54, { uL: [-176, 0, -16], uR: [-176, 0, 16], ulL: [-22, 0, 6], ulR: [-18, 0, -6], llL: 38, llR: 34, sp: [-8, 0, 0], ch: [-16, 0, 0], h: [0, 0.03, 0] }),
    up(0.70, { uL: [-162, 0, -14], uR: [-166, 0, 14], llL: 22, llR: 22, ch: [-14, 6, 0] }),
    up(0.86, { uL: [-166, 0, -14], uR: [-176, 0, 14], ch: [-12, -5, 0] }),
    up(1, { uL: [-150, 0, -12], uR: [-156, 0, 12], ch: [-8, 0, 0], bl: [0, 1, 0.1] }),
  ];
}

// ---------------------------------------------------------------------------
// work  (1.0 s loop): hammer / pick swing with hand_R
// ---------------------------------------------------------------------------
function workSpecsRaw() {
  const base = { uL: [-35, 0, -6], lL: -60, ulL: [-12, 0, 0], ulR: [8, 0, 0], llL: 22, llR: 12 };
  return [
    { t: 0,    ...base, uR: [-125, 0, -14], lR: -105, sp: [-6, 0, 0], ch: [-8, -6, 0], hd: [-4, 0, 0], h: [0, 0, 0] },
    { t: 0.14, ...base, uR: [-145, 0, -14], lR: -85, sp: [-10, 0, 0], ch: [-12, -8, 0], hd: [-6, 0, 0], llL: 14, llR: 6 },
    { t: 0.38, ...base, uR: [-48, 0, -6], lR: -22, sp: [14, 0, 0], ch: [20, 8, 0], hd: [8, 0, 0], llL: 40, llR: 26, ulL: [-24, 0, 0], ulR: [14, 0, 0], h: [0, 0, 0.04] },
    { t: 0.47, ...base, uR: [-58, 0, -8], lR: -34, sp: [10, 0, 0], ch: [14, 6, 0], hd: [6, 0, 0], llL: 32, llR: 20, ulL: [-20, 0, 0], ulR: [12, 0, 0] },
    { t: 0.78, ...base, uR: [-100, 0, -12], lR: -95, sp: [-2, 0, 0], ch: [-3, -3, 0], hd: [-2, 0, 0] },
    { t: 1,    ...base, uR: [-125, 0, -14], lR: -105, sp: [-6, 0, 0], ch: [-8, -6, 0], hd: [-4, 0, 0] },
  ];
}

// ---------------------------------------------------------------------------
// attacks. Return { dur, hit, specs }. hit = fraction where the blow lands / missile leaves.
// All specs include a stance (legs) which mounted riders drop.
// ---------------------------------------------------------------------------
const stance = { ulL: [-10, 0, 3], ulR: [10, 0, -3], llL: 14, llR: 10 };

function attackSpecsRaw(style) {
  switch (style) {
    case 'axe2h': return {
      dur: 1.0, hit: 0.46, specs: [
        { t: 0,    uL: [-38, 0, -8], lL: -50, uR: [-38, 0, 8], lR: -48, ...stance, sp: [2, 0, 0], ch: [3, 0, 0] },
        { t: 0.10, uL: [-60, 0, -8], lL: -60, uR: [-60, 0, 8], lR: -58, ulL: [-14, 0, 5], ulR: [14, 0, -5], llL: 18, llR: 18, sp: [-4, 0, 0], ch: [-6, 6, 0] },
        { t: 0.30, uL: [-168, 0, -6], lL: -35, uR: [-168, 0, 6], lR: -35, ulL: [-18, 0, 6], ulR: [12, 0, -6], llL: 28, llR: 30, sp: [-14, 0, 0], ch: [-16, 8, 0], hd: [-8, 0, 0], h: [0, 0, -0.06] },
        { t: 0.38, uL: [-176, 0, -6], lL: -30, uR: [-176, 0, 6], lR: -30, ulL: [-18, 0, 6], ulR: [12, 0, -6], llL: 28, llR: 30, sp: [-18, 0, 0], ch: [-20, 6, 0], hd: [-10, 0, 0], h: [0, 0, -0.08] },
        { t: 0.46, uL: [-62, 0, -4], lL: -12, uR: [-62, 0, 4], lR: -12, ulL: [-34, 0, 6], ulR: [20, 0, -6], llL: 40, llR: 20, sp: [14, 0, 0], ch: [26, -4, 0], hd: [10, 0, 0], h: [0, 0, 0.2] },
        { t: 0.58, uL: [-38, 0, -4], lL: -8, uR: [-38, 0, 4], lR: -8, ulL: [-34, 0, 6], ulR: [20, 0, -6], llL: 42, llR: 22, sp: [18, 0, 0], ch: [30, -4, 0], hd: [12, 0, 0], h: [0, 0, 0.22] },
        { t: 0.82, uL: [-38, 0, -8], lL: -40, uR: [-38, 0, 8], lR: -42, ulL: [-16, 0, 3], ulR: [12, 0, -3], llL: 20, llR: 14, sp: [8, 0, 0], ch: [12, 0, 0], h: [0, 0, 0.08] },
        { t: 1,    uL: [-38, 0, -8], lL: -50, uR: [-38, 0, 8], lR: -48, ...stance, sp: [2, 0, 0], ch: [3, 0, 0] },
      ],
    };
    case 'bow': return {
      dur: 1.0, hit: 0.5, specs: [
        { t: 0,    uL: [-30, 0, 4], lL: -30, uR: [-12, 0, -8], lR: -40, ...stance },
        { t: 0.16, uL: [-88, 0, 2], lL: -4, uR: [-60, 0, -30], lR: -105, ulL: [-8, 0, 5], ulR: [8, 0, -5], llL: 10, llR: 10, ch: [0, 10, 0], hd: [0, 10, 0] },
        { t: 0.42, uL: [-90, 0, 2], lL: -2, uR: [-14, -40, -86], lR: -116, ulL: [-8, 0, 5], ulR: [8, 0, -5], llL: 10, llR: 10, ch: [0, 14, 0], sp: [0, 6, 0], hd: [0, 22, 0] },
        { t: 0.50, uL: [-90, 0, 2], lL: -2, uR: [-60, 0, -30], lR: -50, ulL: [-8, 0, 5], ulR: [8, 0, -5], llL: 10, llR: 10, ch: [-2, 10, 0], sp: [0, 4, 0], hd: [0, 18, 0] },
        { t: 0.60, uL: [-92, 0, 3], lL: -2, uR: [-30, 0, -50], lR: -35, ulL: [-8, 0, 5], ulR: [8, 0, -5], llL: 10, llR: 10, ch: [-4, 10, 0], hd: [0, 18, 0] },
        { t: 0.82, uL: [-60, 0, 3], lL: -15, uR: [-20, 0, -14], lR: -45, ...stance, ch: [0, 4, 0] },
        { t: 1,    uL: [-30, 0, 4], lL: -30, uR: [-12, 0, -8], lR: -40, ...stance },
      ],
    };
    case 'throw': return {
      dur: 0.9, hit: 0.46, specs: [
        { t: 0,    uL: [-8, 0, 6], lL: -25, uR: [-14, 0, -8], lR: -40, ...stance },
        { t: 0.26, uL: [-70, 0, 4], lL: -10, uR: [48, 0, -40], lR: -35, ulL: [-16, 0, 4], ulR: [14, 0, -4], llL: 16, llR: 20, ch: [-6, -34, 0], sp: [-6, -10, 0], hd: [0, 24, 0], h: [0, 0, -0.06] },
        { t: 0.36, uL: [-80, 0, 4], lL: -8, uR: [58, 0, -52], lR: -28, ulL: [-26, 0, 4], ulR: [16, 0, -4], llL: 28, llR: 24, ch: [-10, -40, 0], sp: [-8, -12, 0], hd: [0, 28, 0], h: [0, 0, 0.0] },
        { t: 0.46, uR: [-148, 0, -12], lR: -10, uL: [-40, 0, 20], lL: -30, ulL: [-36, 0, 4], ulR: [20, 0, -4], llL: 36, llR: 14, ch: [14, 24, 0], sp: [12, 10, 0], hd: [0, -8, 0], h: [0, 0, 0.18] },
        { t: 0.60, uR: [-80, 0, 18], lR: -8, uL: [-20, 0, 12], lL: -40, ulL: [-36, 0, 4], ulR: [20, 0, -4], llL: 36, llR: 14, ch: [22, 30, 0], sp: [14, 12, 0], hd: [6, -10, 0], h: [0, 0, 0.2] },
        { t: 1,    uL: [-8, 0, 6], lL: -25, uR: [-14, 0, -8], lR: -40, ...stance },
      ],
    };
    case 'lance': return {
      dur: 1.0, hit: 0.46, specs: [
        { t: 0,    uL: [-30, 0, 4], lL: -55, uR: [-40, 0, -10], lR: -70, ...stance, ch: [0, 0, 0] },
        { t: 0.26, uL: [-34, 0, 4], lL: -58, uR: [22, 0, -14], lR: -78, ulL: [-12, 0, 4], ulR: [12, 0, -4], llL: 14, llR: 14, ch: [-6, -26, 0], sp: [-4, -8, 0], h: [0, 0, -0.04] },
        { t: 0.34, uL: [-34, 0, 4], lL: -58, uR: [28, 0, -14], lR: -80, ulL: [-12, 0, 4], ulR: [12, 0, -4], llL: 14, llR: 14, ch: [-8, -30, 0], sp: [-4, -10, 0], h: [0, 0, -0.05] },
        { t: 0.46, uL: [-40, 0, 2], lL: -50, uR: [-86, 0, -4], lR: -4, ulL: [-22, 0, 4], ulR: [14, 0, -4], llL: 22, llR: 14, ch: [10, 22, 0], sp: [8, 8, 0], hd: [0, -6, 0], h: [0, 0, 0.14] },
        { t: 0.62, uL: [-40, 0, 2], lL: -50, uR: [-80, 0, -4], lR: -8, ulL: [-22, 0, 4], ulR: [14, 0, -4], llL: 22, llR: 14, ch: [12, 24, 0], sp: [8, 8, 0], hd: [0, -8, 0], h: [0, 0, 0.15] },
        { t: 1,    uL: [-30, 0, 4], lL: -55, uR: [-40, 0, -10], lR: -70, ...stance, ch: [0, 0, 0] },
      ],
    };
    case 'cast': return {
      dur: 1.1, hit: 0.5, specs: [
        { t: 0,    uL: [-14, 0, 6], lL: -35, uR: [-22, 0, -8], lR: -42, ...stance },
        { t: 0.16, uL: [-52, 0, 8], lL: -70, uR: [-120, 0, -10], lR: -30, ulL: [-6, 0, 4], ulR: [6, 0, -4], llL: 10, llR: 10, sp: [-5, 0, 0], ch: [-6, 0, 0], hd: [-8, 0, 0] },
        { t: 0.30, uL: [-66, 0, 12], lL: -72, uR: [-168, 0, -6], lR: -18, ulL: [-4, 0, 6], ulR: [8, 0, -6], llL: 8, llR: 14, sp: [-10, 0, 0], ch: [-12, 0, 0], hd: [-14, 0, 0], h: [0, 0, -0.04] },
        { t: 0.36, uL: [-70, 0, 14], lL: -76, uR: [-172, 0, -8], lR: -16, ulL: [-4, 0, 6], ulR: [8, 0, -6], llL: 8, llR: 14, sp: [-14, 2, 0], ch: [-16, -2, 0], hd: [-16, 3, 0], h: [0, 0, -0.05] },
        { t: 0.42, uL: [-68, 0, 14], lL: -78, uR: [-170, 0, -8], lR: -18, ulL: [-4, 0, 6], ulR: [8, 0, -6], llL: 8, llR: 14, sp: [-18, -2, 0], ch: [-20, 2, 0], hd: [-18, -3, 0], h: [0, 0, -0.06] },
        { t: 0.50, uL: [-92, -4, -4], lL: -6, uR: [-96, 4, -4], lR: -8, ulL: [-30, 0, 5], ulR: [16, 0, -5], llL: 34, llR: 14, sp: [12, 0, 0], ch: [22, 0, 0], hd: [8, 0, 0], h: [0, 0, 0.16] },
        { t: 0.64, uL: [-96, -4, -4], lL: -4, uR: [-100, 4, -4], lR: -6, ulL: [-30, 0, 5], ulR: [16, 0, -5], llL: 34, llR: 14, sp: [14, 0, 0], ch: [24, 0, 0], hd: [8, 0, 0], h: [0, 0, 0.17] },
        { t: 0.84, uL: [-40, 0, 8], lL: -50, uR: [-50, 0, -8], lR: -45, ulL: [-14, 0, 4], ulR: [10, 0, -4], llL: 16, llR: 12, sp: [5, 0, 0], ch: [8, 0, 0], h: [0, 0, 0.06] },
        { t: 1,    uL: [-14, 0, 6], lL: -35, uR: [-22, 0, -8], lR: -42, ...stance },
      ],
    };
    case 'sword':
    default: return {
      dur: 0.9, hit: 0.44, specs: [
        { t: 0,    uL: [-12, 0, 6], lL: -50, uR: [-22, 0, -6], lR: -45, ...stance },
        { t: 0.10, uL: [-16, 0, 8], lL: -54, uR: [-60, 0, -20], lR: -70, ulL: [-10, 0, 3], ulR: [10, 0, -3], llL: 16, llR: 14, ch: [-2, -10, 0] },
        { t: 0.28, uL: [-20, 0, 10], lL: -58, uR: [-132, 0, -42], lR: -105, ulL: [-14, 0, 4], ulR: [14, 0, -4], llL: 20, llR: 20, sp: [-6, -8, 0], ch: [-8, -34, 0], hd: [0, 14, 0], h: [0, 0, -0.06] },
        { t: 0.36, uL: [-22, 0, 10], lL: -60, uR: [-140, 0, -46], lR: -110, ulL: [-14, 0, 4], ulR: [14, 0, -4], llL: 20, llR: 20, sp: [-8, -10, 0], ch: [-10, -38, 0], hd: [0, 16, 0], h: [0, 0, -0.07] },
        { t: 0.44, uL: [-30, 0, 4], lL: -62, uR: [-84, 0, 6], lR: -16, ulL: [-32, 0, 4], ulR: [20, 0, -4], llL: 36, llR: 16, sp: [8, 12, 0], ch: [8, 30, 0], hd: [0, -14, 0], h: [0, 0, 0.16] },
        { t: 0.58, uL: [-30, 0, 4], lL: -62, uR: [-44, 0, 44], lR: -12, ulL: [-32, 0, 4], ulR: [20, 0, -4], llL: 36, llR: 16, sp: [10, 16, 0], ch: [10, 42, 0], hd: [0, -18, 0], h: [0, 0, 0.18] },
        { t: 0.80, uL: [-16, 0, 8], lL: -54, uR: [-30, 0, 10], lR: -40, ulL: [-16, 0, 3], ulR: [12, 0, -3], llL: 18, llR: 12, sp: [4, 6, 0], ch: [4, 14, 0], h: [0, 0, 0.06] },
        { t: 1,    uL: [-12, 0, 6], lL: -50, uR: [-22, 0, -6], lR: -45, ...stance },
      ],
    };
  }
}

// ---------------------------------------------------------------------------
// die (1.2 s): stagger, buckle, fall on the back, lie flat. Ends with hips rotated -90 deg about X.
// ---------------------------------------------------------------------------
export function dieSpecs(build, hipLie) {
  const thin = build === 'thin';
  const specs = [
    { t: 0,    uL: [-12, 0, 6], lL: -50, uR: [-22, 0, -6], lR: -45, ...stance },
    { t: 0.10, uL: [10, 0, 30], lL: -20, uR: [14, 0, -30], lR: -20, ulL: [-8, 0, 3], ulR: [8, 0, -3], llL: 18, llR: 14, sp: [-10, 0, 0], ch: [-14, 0, 0], hd: [-18, 0, 0], h: [0, 0, -0.05] },
    { t: 0.30, uL: [30, 0, 56], lL: -10, uR: [26, 0, -56], lR: -10, ulL: [-30, 0, 4], ulR: [-10, 0, -4], llL: 70, llR: 60, sp: [-6, 0, 4], ch: [-12, 0, 6], hd: [-22, 0, 8], hp: [-14, 0, 0], h: [0, -0.34, -0.14] },
    { t: 0.55, uL: [20, 0, 66], lL: -12, uR: [20, 0, -66], lR: -12, ulL: [-34, 0, 8], ulR: [-30, 0, -8], llL: 80, llR: 70, sp: [-4, 0, 0], ch: [-8, 0, 0], hd: [-14, 0, 0], hp: [-58, 0, 0], h: [0, -0.5, -0.3] },
    { t: 0.80, uL: [-4, 0, 70], lL: -8, uR: [-4, 0, -70], lR: -8, ulL: [-8, 0, 10], ulR: [-4, 0, -10], llL: 24, llR: 18, sp: [0, 0, 0], ch: [0, 0, 0], hd: [-6, 0, 0], hp: [-92, 0, 0], h: [0, hipLie + 0.03, -0.55], bl: [-0.3, 0.05, 0.95] },
    { t: 1,    uL: [0, 0, 62], lL: -6, uR: [0, 0, -62], lR: -6, ulL: [0, 0, 9], ulR: [0, 0, -9], llL: 6, llR: 4, sp: [0, 0, 0], ch: [0, 0, 0], hd: [-4, 0, 0], hp: [-90, 0, 0], h: [0, hipLie, -0.6], bl: [-0.3, 0.05, 0.95] },
  ];
  if (thin) { // bones scatter: extra stiff jolts
    specs.splice(2, 0, { t: 0.2, uL: [20, 0, 40], lL: -15, uR: [18, 0, -40], lR: -15, ulL: [-16, 0, 4], ulR: [-4, 0, -4], llL: 40, llR: 30, sp: [-8, 0, 2], ch: [-13, 0, 3], hd: [-24, 10, 4], hp: [-6, 0, 0], h: [0, -0.18, -0.08] });
  }
  return specs;
}
export { stance };

// ---------------------------------------------------------------------------
// Held-item orientation. The modeler mounts weapons with a fixed tilt on hand_R (see TEAM_NOTES /
// src/models/units/parts.js hold()); WEAPON_TILT mirrors those values (radians about hand X).
// Keys carry `bl` = desired world direction of the item's long axis; solveBlades() then rotates
// hand_R about X so the weapon points there (wrist action), so blades/axes/staffs read correctly.
// ---------------------------------------------------------------------------
export const WEAPON_TILT = { sword: 1.05, axe2h: 0.8, throw: 1.2, lance: 1.45, cast: 0.12, work: 1.0, bow: 0, bite: 0 };

const BL = {
  sword: { 0: [0, .45, .9], .10: [0, .8, .35], .28: [0, .95, -.3], .36: [0, .9, -.45], .44: [-.1, -.15, 1], .58: [.8, -.55, .3], .80: [.3, .3, .9], 1: [0, .45, .9] },
  axe2h: { 0: [0, .8, .5], .10: [0, .9, .2], .30: [0, .6, -.8], .38: [0, .4, -.9], .46: [0, -.55, .85], .58: [0, -.9, .4], .82: [0, .5, .8], 1: [0, .8, .5] },
  throw: { 0: [0, .35, .94], .26: [0, .3, .95], .36: [0, .35, .9], .46: [0, .25, 1], .60: [0, -.1, 1], 1: [0, .35, .94] },
  lance: { 0: [0, .1, 1], .26: [0, .1, 1], .34: [0, .05, 1], .46: [0, -.05, 1], .62: [0, -.05, 1], 1: [0, .1, 1] },
  cast:  { 0: [0, 1, .15], .16: [0, 1, .1], .30: [0, 1, 0], .36: [0, 1, 0], .42: [0, 1, -.1], .50: [0, .35, 1], .64: [0, .4, 1], .84: [0, .9, .4], 1: [0, 1, .15] },
  work:  { 0: [0, .9, -.4], .14: [0, .8, -.6], .38: [0, -.7, .7], .47: [0, -.5, .8], .78: [0, .6, .2], 1: [0, .9, -.4] },
};
const withBlades = (style, specs) => {
  const tbl = BL[style];
  if (!tbl) return specs;
  return specs.map((s) => (tbl[s.t] ? { ...s, bl: tbl[s.t] } : s));
};
export function attackSpecs(style, build) {
  let a = attackSpecsRaw(style);
  a = { ...a, specs: withBlades(style, a.specs) };
  return build === 'bulky' ? bulkyAttack(a) : a;
}
export function workSpecs() { return withBlades('work', workSpecsRaw()); }
