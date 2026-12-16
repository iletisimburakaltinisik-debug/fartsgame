// Day / night cycle (Phase 8, art director).
//
//   const dn = createDayNight(stage, { quality, atmosphere, postfx });   // stage = setupScene(...) result
//   dn.setTime(0.5)          0 = midnight, 0.25 dawn (sunrise), 0.5 noon, 0.75 dusk (sunset)
//   dn.speed = 1             cycle speed multiplier: 1 = one full cycle per DAY_CYCLE.seconds (480 s); 0 = frozen
//   each frame:  dn.update(dt, camera)     (call AFTER stage.update(target) and BEFORE atmosphere.update)
//   dn.time  dn.phase ('dawn'|'day'|'dusk'|'night')  dn.isNight  dn.nightGlow (0..1)
//
// What it drives (everything is a continuous function of the clock, so nothing pops):
//   * the key light: sun (golden, long pink/orange shadows at dawn and dusk) by day, a cool blue MOON by night
//     (same DirectionalLight, so the shadow camera keeps following the target; the swap happens at zero intensity),
//     hemisphere + fill light colours and intensities
//   * the sky sphere (gradient, sunrise/sunset glow toward the sun, sun disc, moon disc, stars as Points)
//   * scene fog colour / range and the atmosphere params (height fog, sun scatter tint)
//   * the post-FX time-of-day grade layer (postfx.setGradeMod, layered over the engineer's situational grades)
//   * nightGlow: a 0..1 value plus a registry of emissive materials (registerNightGlow) that brighten at night
// Node-safe: no DOM access. update() allocates nothing.
import * as THREE from 'three';
import { DAY_CYCLE } from '../contracts.js';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------------------
// Keyframes. t (clock) -> state name. Segments are eased with smoothstep.
// ---------------------------------------------------------------------------
const KEY_T = [0.00, 0.17, 0.25, 0.34, 0.66, 0.75, 0.84, 1.00];
const KEY_S = ['night', 'night', 'dawn', 'day', 'day', 'dusk', 'night', 'night'];
export const DAYNIGHT_KEYS = {
  // sky*: gradient colours; fog: scene fog + sky horizon; hemi*: hemisphere light; sun*: key light by day
  // (moon values are constants below); fill*: shadow-side bounce; glow*: sunrise/sunset band colour + amount;
  // scatter/sunTint/lowTint/density/near/far: atmosphere params.
  day: {   // = the Phase 7 look, unchanged
    skyTop: 0x3a76cc, skyMid: 0x82b0de, skyHorizon: 0xc6d6de, skyGround: 0xa8b8a0, fog: 0xc6d6de,
    hemiSky: 0x86acea, hemiGround: 0xc09a68, hemiI: 1.2, sun: 0xffe0aa, sunI: 2.7, fill: 0x5a5ab8, fillI: 0.7,
    glow: 0xffd890, glowAmt: 0.0, scatter: 0.75, sunTint: [1.55, 1.12, 0.62], lowTint: [0.86, 0.96, 1.10], density: 0.026, near: 60, far: 280,
  },
  dawn: {  // pink-gold, long shadows
    skyTop: 0x4a5ca8, skyMid: 0xd890a8, skyHorizon: 0xffc088, skyGround: 0xb8a090, fog: 0xe8b4a0,
    hemiSky: 0xa0b8e4, hemiGround: 0xe0a47c, hemiI: 1.35, sun: 0xffa860, sunI: 3.2, fill: 0x8a6cb8, fillI: 0.5,
    glow: 0xffa070, glowAmt: 1.0, scatter: 1.05, sunTint: [1.75, 1.02, 0.66], lowTint: [0.92, 0.95, 1.08], density: 0.028, near: 55, far: 255,
  },
  dusk: {  // deep orange-magenta, long shadows
    skyTop: 0x2c2a78, skyMid: 0xa8407c, skyHorizon: 0xff7a3a, skyGround: 0x8a6070, fog: 0xc8786c,
    hemiSky: 0x90a0d8, hemiGround: 0xb07044, hemiI: 1.3, sun: 0xff8438, sunI: 3.4, fill: 0x5a4a9a, fillI: 0.5,
    glow: 0xff5a30, glowAmt: 1.0, scatter: 1.2, sunTint: [1.85, 0.92, 0.52], lowTint: [0.95, 0.90, 1.10], density: 0.026, near: 55, far: 255,
  },
  night: { // cool moonlight, readable
    skyTop: 0x0b1440, skyMid: 0x18306e, skyHorizon: 0x2e4c8e, skyGround: 0x1a2a54, fog: 0x1e305e,
    hemiSky: 0x7e92d0, hemiGround: 0x34406c, hemiI: 1.05, sun: 0xff7a30, sunI: 2.4, fill: 0x7088d8, fillI: 1.0,   // fill = cool rim light from behind the moon: separates silhouettes at night
    glow: 0x3a5aa0, glowAmt: 0.0, scatter: 0.30, sunTint: [0.78, 0.98, 1.55], lowTint: [0.82, 0.95, 1.25], density: 0.030, near: 50, far: 235,
  },
};
const GRADE_OF = { night: 'night', dawn: 'dawn', day: 'default', dusk: 'dusk' };
const MOON = { color: 0xb8d0ff, intensity: 1.7, discColor: 0xe6eeff };

// Packed layout: [name, size]. Colours are stored linear (THREE.Color converts from sRGB hex).
const LAYOUT = [
  ['skyTop', 3], ['skyMid', 3], ['skyHorizon', 3], ['skyGround', 3], ['fog', 3], ['hemiSky', 3], ['hemiGround', 3],
  ['hemiI', 1], ['sun', 3], ['sunI', 1], ['fill', 3], ['fillI', 1], ['glow', 3], ['glowAmt', 1],
  ['scatter', 1], ['sunTint', 3], ['lowTint', 3], ['density', 1], ['near', 1], ['far', 1],
];
const COLOR_FIELDS = new Set(['skyTop', 'skyMid', 'skyHorizon', 'skyGround', 'fog', 'hemiSky', 'hemiGround', 'sun', 'fill', 'glow']);
const OFF = {}; let N_FLOATS = 0;
for (const [k, n] of LAYOUT) { OFF[k] = N_FLOATS; N_FLOATS += n; }
function pack(state) {
  const v = new Float32Array(N_FLOATS), c = new THREE.Color();
  for (const [k, n] of LAYOUT) {
    const s = state[k];
    if (COLOR_FIELDS.has(k)) { c.setHex(s); v[OFF[k]] = c.r; v[OFF[k] + 1] = c.g; v[OFF[k] + 2] = c.b; }
    else if (n === 1) v[OFF[k]] = s;
    else for (let i = 0; i < 3; i++) v[OFF[k] + i] = s[i];
  }
  return v;
}

// ---------------------------------------------------------------------------
// Night-glow registry: emissive materials (windows, lanterns, braziers) that get brighter after sunset.
// Module level, so the modeler can register at import time, before any DayNight exists.
// ---------------------------------------------------------------------------
const glowMats = new Set();
let glowVersion = 0;
/**
 * registerNightGlow(material, { day, night, boost = 1.6 }): emissiveIntensity goes day -> night with nightGlow.
 * `day` defaults to the material's current emissiveIntensity (so the daytime look is unchanged), `night` to
 * max(day * boost, day + 0.4). Safe to call many times; returns the material.
 */
export function registerNightGlow(material, o = {}) {
  if (!material) return material;
  const day = o.day ?? material.userData.nightGlow?.day ?? material.emissiveIntensity ?? 1;
  const night = o.night ?? material.userData.nightGlow?.night ?? Math.max(day * (o.boost ?? 1.6), day + 0.4);
  material.userData.nightGlow = { day, night };
  if (!glowMats.has(material)) { glowMats.add(material); glowVersion++; }
  return material;
}
/** applyNightGlow(material, strength 0..1): set one material by hand (registers it with defaults if needed). */
export function applyNightGlow(material, strength) {
  if (!material) return;
  const g = material.userData.nightGlow || registerNightGlow(material).userData.nightGlow;
  material.emissiveIntensity = g.day + (g.night - g.day) * Math.min(1, Math.max(0, strength));
}

// ---------------------------------------------------------------------------
// Sky shader: same gradient as the Phase 7 vertex-coloured sphere, plus sunrise/sunset glow, sun and moon discs.
// ---------------------------------------------------------------------------
const SKY_VERT = `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAG = `
uniform vec3 uTop, uMid, uHorizon, uGround, uGlow, uSunCol, uMoonCol;
uniform float uGlowAmt;
uniform vec3 uSunDir, uMoonDir;
uniform float uMoonVis, uSunI;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float t = pow(max(h, 0.0), 0.6);
  vec3 up = mix(mix(uHorizon, uMid, t / 0.45), mix(uMid, uTop, (t - 0.45) / 0.55), step(0.45, t));
  vec3 col = h >= 0.0 ? up : mix(uHorizon, uGround, min(1.0, -h * 4.0));
  // sunrise / sunset band, strongest toward the sun, never fully absent around the horizon
  vec2 hs = normalize(uSunDir.xz + vec2(1e-4)), hd = normalize(d.xz + vec2(1e-4));
  float az = max(dot(hs, hd), 0.0); az = 0.3 + 0.7 * az * az;
  float band = exp(-max(h, 0.0) * 3.2) * smoothstep(-0.3, 0.0, h);
  col = mix(col, uGlow, clamp(uGlowAmt * band * az, 0.0, 1.0));
  // sun: halo + disc (HDR, so bloom catches it)
  float sd = dot(d, uSunDir);
  float vis = smoothstep(-0.03, 0.02, h);
  col += uSunCol * (pow(max(sd, 0.0), 220.0) * 0.55 + pow(max(sd, 0.0), 14.0) * 0.10) * vis * smoothstep(0.0, 1.0, uSunI);
  col = mix(col, uSunCol * 3.2, smoothstep(0.99955, 0.99972, sd) * vis * smoothstep(0.0, 1.0, uSunI));
  // moon: halo + disc with a few maria and limb darkening
  float md = dot(d, uMoonDir);
  col += uMoonCol * (pow(max(md, 0.0), 160.0) * 0.16 + pow(max(md, 0.0), 22.0) * 0.05) * uMoonVis * vis;
  float disc = smoothstep(0.99880, 0.99900, md);
  if (disc > 0.0) {
    vec3 mr = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir)); vec3 mu = cross(uMoonDir, mr);
    vec2 p = vec2(dot(d, mr), dot(d, mu)) / 0.0447;
    float lit = 0.80 + 0.20 * (1.0 - dot(p, p));
    #ifndef LOW
    float maria = smoothstep(0.42, 0.10, length(p - vec2(-0.30, 0.25))) * 0.30 + smoothstep(0.32, 0.08, length(p - vec2(0.28, -0.12))) * 0.24 + smoothstep(0.22, 0.05, length(p - vec2(-0.05, -0.50))) * 0.20 + smoothstep(0.14, 0.03, length(p - vec2(0.45, 0.42))) * 0.16;
    lit *= 1.0 - maria;
    #endif
    col = mix(col, uMoonCol * 1.25 * lit, disc * uMoonVis * vis);
  }
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;   // dither: no banding in the dark gradient
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const STAR_VERT = `
attribute float aSize; attribute float aPhase; attribute vec3 aColor;
uniform float uTime, uAlpha, uScale;
varying vec3 vCol; varying float vA;
void main() {
  float tw = 0.72 + 0.28 * sin(uTime * (1.2 + aPhase * 1.8) + aPhase * 40.0);
  vCol = aColor;
  vA = uAlpha * tw * smoothstep(0.0, 0.10, position.y / 560.0);
  gl_PointSize = aSize * uScale * (0.85 + 0.3 * tw);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const STAR_FRAG = `
varying vec3 vCol; varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, d) * vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vCol * 1.3, a);
  #include <colorspace_fragment>
}`;

function makeStars(count) {
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count), phase = new Float32Array(count);
  let s = 1337; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };   // deterministic
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const y = 0.02 + rnd() * 0.98, a = rnd() * TAU, r = Math.sqrt(1 - y * y);   // upper hemisphere, uniform on the sphere
    pos[i * 3] = Math.cos(a) * r * 560; pos[i * 3 + 1] = y * 560; pos[i * 3 + 2] = Math.sin(a) * r * 560;
    const k = rnd();
    c.setHex(k < 0.55 ? 0xffffff : k < 0.8 ? 0xcfe0ff : k < 0.93 ? 0xfff0cc : 0xffc8b0);
    const br = 0.45 + rnd() * 0.55;
    col[i * 3] = c.r * br; col[i * 3 + 1] = c.g * br; col[i * 3 + 2] = c.b * br;
    const q = rnd(); size[i] = q > 0.97 ? 3.6 : q > 0.8 ? 2.4 : 1.5;
    phase[i] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  return g;
}

// ---------------------------------------------------------------------------
export function createDayNight(stage, opts = {}) {
  let quality = opts.quality || stage.quality || 'high';
  const atmo = opts.atmosphere || null;
  const postfx = opts.postfx || null;
  const { sun, hemi, fill, sky } = stage;
  const scene = sun.parent;
  const dir = stage.dir || new THREE.Vector3(-0.55, 1.0, 0.45).normalize();
  const dist = stage.dist || 90;

  const keys = {}; for (const k of Object.keys(DAYNIGHT_KEYS)) keys[k] = pack(DAYNIGHT_KEYS[k]);
  const cur = new Float32Array(N_FLOATS);

  // --- sky material + stars --------------------------------------------------
  const skyU = {
    uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() }, uGlowAmt: { value: 0 }, uSunCol: { value: new THREE.Color() }, uMoonCol: { value: new THREE.Color(MOON.discColor) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, -1, 0) }, uMoonVis: { value: 0 }, uSunI: { value: 1 },
  };
  const oldSkyMat = sky.material;
  const skyMat = new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false, defines: quality === 'low' ? { LOW: 1 } : {} });
  sky.material = skyMat;

  const starU = { uTime: { value: 0 }, uAlpha: { value: 0 }, uScale: { value: 1 } };
  let stars = null, starMat = null;
  function buildStars() {
    if (stars) { sky.remove(stars); stars.geometry.dispose(); starMat.dispose(); stars = null; }
    if (quality === 'low') return;
    starMat = new THREE.ShaderMaterial({ uniforms: starU, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    stars = new THREE.Points(makeStars(quality === 'high' ? 1400 : 700), starMat);
    stars.name = 'stars'; stars.renderOrder = -9; stars.frustumCulled = false;
    sky.add(stars);
  }
  buildStars();

  // --- grade blending ----------------------------------------------------------
  const presets = postfx?.gradePresets || null;
  const timeGrade = presets ? JSON.parse(JSON.stringify(presets.default)) : null;   // preallocated, mutated in place
  const gradeKeys = timeGrade ? Object.keys(timeGrade) : [];

  // --- state ---------------------------------------------------------------------
  const sunDir = new THREE.Vector3(0, 1, 0), moonDir = new THREE.Vector3(0, -1, 0), lightDir = new THREE.Vector3();
  const col = new THREE.Color(), colM = new THREE.Color(MOON.color), tmpC = new THREE.Color();
  const sunCol = new THREE.Color();
  const AZ0 = Math.atan2(0.45, -0.55);   // noon azimuth = the Phase 7 sun direction
  const hasShadowIntensity = 'intensity' in sun.shadow;
  let appliedGlowVersion = -1, lastGlow = -1, firstApply = true, starsTime = 0;

  const dn = {
    speed: 0,
    /** 0..1 strength of the time-of-day grade layer (1 = full, 0 = off). */
    gradeStrength: 1,
    time: 0.5, phase: 'day', isNight: false, nightGlow: 0,
    sunElevation: 55, starAlpha: 0,
    sunDir, moonDir,
    /** shared uniform for custom shaders: { nightGlow: {value} } */
    uniforms: { nightGlow: { value: 0 } },
    /** the blended time-of-day grade (read-only; null without postfx) */
    timeGrade,
    get quality() { return quality; },
    setTime(t) { dn.time = ((t % 1) + 1) % 1; apply(); },
    update(dt = 0.016, camera) {
      void camera;
      starsTime += dt; starU.uTime.value = starsTime;
      if (dn.speed > 0 && dt > 0) { dn.time = (dn.time + dt * dn.speed / DAY_CYCLE.seconds) % 1; apply(); }
      else if (firstApply || appliedGlowVersion !== glowVersion) apply();
    },
    setQuality(q) {
      if (q === quality) return;
      const wasLow = quality === 'low'; quality = q;
      if (wasLow !== (q === 'low')) { if (q === 'low') skyMat.defines.LOW = 1; else delete skyMat.defines.LOW; skyMat.needsUpdate = true; }
      buildStars(); apply();
    },
    dispose() {
      sky.material = oldSkyMat; skyMat.dispose();
      if (stars) { sky.remove(stars); stars.geometry.dispose(); starMat.dispose(); stars = null; }
      postfx?.setGradeMod?.(null);
    },
  };

  function apply() {
    firstApply = false;
    const t = dn.time;
    // ---- segment + eased fraction
    let i = 0; while (i < KEY_T.length - 2 && t >= KEY_T[i + 1]) i++;
    const f = sstep(KEY_T[i], KEY_T[i + 1], t);
    const A = keys[KEY_S[i]], B = keys[KEY_S[i + 1]];
    for (let k = 0; k < N_FLOATS; k++) cur[k] = A[k] + (B[k] - A[k]) * f;

    // ---- sun / moon geometry
    const eSun = 8 * DEG + 47 * DEG * Math.sin(TAU * (t - 0.25));
    const az = AZ0 + (t - 0.5) * TAU;
    const ce = Math.cos(eSun);
    sunDir.set(Math.cos(az) * ce, Math.sin(eSun), Math.sin(az) * ce);
    moonDir.copy(sunDir).negate();
    const eMoon = -eSun;
    const fs = sstep(-3 * DEG, 10 * DEG, eSun);
    const fm = sstep(3 * DEG, 22 * DEG, eMoon);
    dn.sunElevation = eSun / DEG;
    dn.nightGlow = 1 - sstep(-8 * DEG, 18 * DEG, eSun);   // ~0.4 at the dusk peak (8 deg): windows start lighting at dusk
    dn.starAlpha = 1 - sstep(-10 * DEG, 2 * DEG, eSun);
    dn.isNight = t >= DAY_CYCLE.nightStart || t < DAY_CYCLE.nightEnd;
    dn.phase = dn.isNight ? 'night' : t < 0.31 ? 'dawn' : t < 0.69 ? 'day' : 'dusk';
    dn.uniforms.nightGlow.value = dn.nightGlow;

    // ---- key light: sun by day, moon by night (swap at eSun = -3 deg where both are 0)
    const useSun = eSun > -3 * DEG;
    const eL = Math.max(useSun ? eSun : eMoon, (useSun ? 14 : 16) * DEG), aL = useSun ? az : az + Math.PI, cl = Math.cos(eL);
    lightDir.set(Math.cos(aL) * cl, Math.sin(eL), Math.sin(aL) * cl);
    // grazing light lights flat ground poorly (N.L = sin elevation): compensate up to x1.7 so dawn/dusk ground keeps its colour
    const comp = Math.min(1.7, Math.max(1, 0.45 / Math.sin(eL)));
    const sI = cur[OFF.sunI] * fs * comp, mI = MOON.intensity * fm * Math.min(1.3, comp), tot = sI + mI;
    sunCol.setRGB(cur[OFF.sun], cur[OFF.sun + 1], cur[OFF.sun + 2]);
    col.copy(sunCol).multiplyScalar(sI); tmpC.copy(colM).multiplyScalar(mI); col.add(tmpC);
    if (tot > 1e-4) col.multiplyScalar(1 / tot);
    sun.color.copy(col); sun.intensity = tot;
    dir.copy(lightDir);
    sun.position.copy(sun.target.position).addScaledVector(dir, dist);
    const night = 1 - fs;
    sun.shadow.radius = 3 + 3 * night;                   // soft moon shadows
    if (hasShadowIntensity) sun.shadow.intensity = 1 - 0.30 * Math.max(night, 1 - sstep(10 * DEG, 35 * DEG, eSun));   // softer, lighter long shadows at dawn/dusk/night

    // ---- hemisphere + fill
    hemi.color.setRGB(cur[OFF.hemiSky], cur[OFF.hemiSky + 1], cur[OFF.hemiSky + 2]);
    hemi.groundColor.setRGB(cur[OFF.hemiGround], cur[OFF.hemiGround + 1], cur[OFF.hemiGround + 2]);
    hemi.intensity = cur[OFF.hemiI];
    fill.color.setRGB(cur[OFF.fill], cur[OFF.fill + 1], cur[OFF.fill + 2]);
    fill.intensity = cur[OFF.fillI];
    fill.position.set(-dir.x * 60, 24, -dir.z * 60);

    // ---- sky
    skyU.uTop.value.setRGB(cur[OFF.skyTop], cur[OFF.skyTop + 1], cur[OFF.skyTop + 2]);
    skyU.uMid.value.setRGB(cur[OFF.skyMid], cur[OFF.skyMid + 1], cur[OFF.skyMid + 2]);
    skyU.uHorizon.value.setRGB(cur[OFF.skyHorizon], cur[OFF.skyHorizon + 1], cur[OFF.skyHorizon + 2]);
    skyU.uGround.value.setRGB(cur[OFF.skyGround], cur[OFF.skyGround + 1], cur[OFF.skyGround + 2]);
    skyU.uGlow.value.setRGB(cur[OFF.glow], cur[OFF.glow + 1], cur[OFF.glow + 2]);
    skyU.uGlowAmt.value = cur[OFF.glowAmt];
    skyU.uSunCol.value.copy(sunCol); skyU.uSunDir.value.copy(sunDir); skyU.uSunI.value = fs;
    skyU.uMoonDir.value.copy(moonDir); skyU.uMoonVis.value = sstep(-1 * DEG, 5 * DEG, eMoon);
    starU.uAlpha.value = dn.starAlpha;
    if (stars) stars.rotation.y = t * TAU * 0.5;

    // ---- fog + atmosphere
    const fr = cur[OFF.fog], fg = cur[OFF.fog + 1], fb = cur[OFF.fog + 2];
    if (scene) {
      if (scene.fog) {
        scene.fog.color.setRGB(fr, fg, fb);
        if (!atmo || !atmo.active) { scene.fog.near = cur[OFF.near] * 110 / 60; scene.fog.far = cur[OFF.far] * 360 / 280; }
      }
      if (scene.background && scene.background.isColor) scene.background.setRGB(fr, fg, fb);
    }
    if (atmo?.params) {
      const p = atmo.params;
      p.sunScatter = cur[OFF.scatter]; p.heightFogDensity = cur[OFF.density]; p.distNear = cur[OFF.near]; p.distFar = cur[OFF.far];
      for (let k = 0; k < 3; k++) { p.sunTint[k] = cur[OFF.sunTint + k]; p.lowTint[k] = cur[OFF.lowTint + k]; }
    }

    // ---- grade layer
    if (postfx?.setGradeMod && timeGrade) {
      const gA = presets[GRADE_OF[KEY_S[i]]], gB = presets[GRADE_OF[KEY_S[i + 1]]], d = presets.default, s = dn.gradeStrength;
      for (let q = 0; q < gradeKeys.length; q++) {
        const k = gradeKeys[q], out = timeGrade[k], a = gA[k] ?? d[k], b = gB[k] ?? d[k], dv = d[k];
        if (Array.isArray(out)) for (let c = 0; c < out.length; c++) { const v = a[c] + (b[c] - a[c]) * f; out[c] = dv[c] + (v - dv[c]) * s; }
        else { const v = a + (b - a) * f; timeGrade[k] = dv + (v - dv) * s; }
      }
      postfx.setGradeMod(timeGrade);
    }

    // ---- emissive night-glow materials
    if (Math.abs(dn.nightGlow - lastGlow) > 0.002 || appliedGlowVersion !== glowVersion) {
      lastGlow = dn.nightGlow; appliedGlowVersion = glowVersion;
      for (const m of glowMats) { const g = m.userData.nightGlow; m.emissiveIntensity = g.day + (g.night - g.day) * dn.nightGlow; }
    }
  }

  dn.time = opts.time ?? 0.5;
  apply();
  return dn;
}
