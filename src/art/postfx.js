// Post-processing: AO + emissive bloom + colour grade + AA + tone-mapped output.
// Browser only (needs a WebGL renderer). NOT imported by index.js.
//   const fx = createPostFX(renderer, scene, camera, { quality: 'high' });
//   each frame: fx.render(dt)   on resize: fx.setSize(w, h)   fx.setQuality('low')
// The renderer keeps its toneMapping (ACES set by setupScene); OutputPass applies it,
// so the scene is rendered in linear HDR into half-float targets (bloom sees values > 1).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';

export const POSTFX = {
  high:   { ao: true,  aoSamples: 16, aoScale: 1.0,  bloom: true,  bloomScale: 0.5, smaa: true,  msaa: 0 },
  medium: { ao: true,  aoSamples: 8,  aoScale: 0.5,  bloom: true,  bloomScale: 0.25, smaa: true,  msaa: 0 },
  low:    { ao: false, aoSamples: 8,  aoScale: 0.5,  bloom: false, bloomScale: 0.25, smaa: false, msaa: 4 },
};
// ---------------------------------------------------------------------------
// Colour correction (runs on linear HDR, before OutputPass tone-mapping).
//   lift/gamma/gain per channel, shadow/highlight split toning (multiplicative tints),
//   filmic contrast curve around mid grey, saturation + vibrance, tinted vignette.
// All numbers live in GRADES; presets blend smoothly with setGrade(nameOrObject, seconds).
// ---------------------------------------------------------------------------
export const GRADES = {
  // Painterly high-fantasy: golden highlights, teal/violet shadows, rich but not garish.
  default: {
    lift: [0.004, 0.008, 0.016],      // added in the darks (cool, keeps shadows from going black)
    gamma: [1.0, 1.0, 1.02],          // >1 brightens mids of that channel
    gain: [1.04, 1.0, 0.95],          // warm highlights
    shadowTint: [0.90, 1.00, 1.14],   // teal-violet in shadows (multiplier)
    highlightTint: [1.10, 1.03, 0.90],// golden in highlights (multiplier)
    splitBalance: 0.0,                // -1 more shadow tint .. +1 more highlight tint
    contrast: 1.12, pivot: 0.18,
    saturation: 1.10, vibrance: 0.30,
    vignette: 0.30, vignetteSoftness: 0.65, vignetteTint: [0.80, 0.86, 1.0],
    exposure: 1.0,
  },
  // Undead dusk (Phase 7b, stronger): violet-teal shadows, sickly desaturated greens in the
  // mids, darker vignette. Readable: exposure and contrast kept so units and terrain still separate.
  undead_dusk: {
    lift: [0.014, 0.018, 0.042],      // violet-teal lift in the darks (never black)
    gamma: [0.94, 1.03, 1.08],        // mids: red down, sickly green up, blue up
    gain: [0.88, 0.97, 1.06],
    shadowTint: [0.80, 0.94, 1.36],   // strong violet-teal shadows
    highlightTint: [0.92, 1.04, 0.96],// highlights leaning sickly green, not golden
    splitBalance: -0.35,
    contrast: 1.20, pivot: 0.18,
    saturation: 0.80, vibrance: 0.12, // desaturated overall; vibrance low so greens stay grey-green
    vignette: 0.72, vignetteSoftness: 0.5, vignetteTint: [0.52, 0.58, 0.92],
    exposure: 0.94,
  },
  // Battle: punchier, hotter highlights, more contrast and vignette focus.
  battle: {
    lift: [0.003, 0.005, 0.012],
    gamma: [1.0, 0.99, 1.0],
    gain: [1.07, 1.0, 0.92],
    shadowTint: [0.92, 0.98, 1.10],
    highlightTint: [1.14, 1.02, 0.84],
    splitBalance: 0.15,
    contrast: 1.22, pivot: 0.18,
    saturation: 1.18, vibrance: 0.35,
    vignette: 0.40, vignetteSoftness: 0.6, vignetteTint: [0.82, 0.78, 0.92],
    exposure: 1.02,
  },
};
// Phase 8 time-of-day presets. DayNight blends default <-> dawn / dusk / night along the clock and layers
// the result over whatever situational grade is active (setGradeMod below), so they are rarely set directly.
GRADES.dawn = {   // pink-gold: warm gold highlights, lavender shadows, slightly soft contrast
  lift: [0.010, 0.008, 0.018], gamma: [1.02, 0.99, 1.0], gain: [1.10, 1.0, 0.90],
  shadowTint: [1.00, 0.90, 1.20], highlightTint: [1.24, 1.04, 0.80], splitBalance: 0.10,
  contrast: 1.12, pivot: 0.18, saturation: 1.18, vibrance: 0.32,
  vignette: 0.34, vignetteSoftness: 0.65, vignetteTint: [0.92, 0.74, 0.90], exposure: 1.0,
};
GRADES.dusk = {   // deep orange-magenta: hot highlights, plum shadows, a touch more contrast
  lift: [0.010, 0.008, 0.020], gamma: [1.02, 0.99, 1.0], gain: [1.08, 0.98, 0.92],
  shadowTint: [1.00, 0.88, 1.18], highlightTint: [1.22, 1.0, 0.80], splitBalance: 0.10,
  contrast: 1.14, pivot: 0.18, saturation: 1.10, vibrance: 0.28,
  vignette: 0.36, vignetteSoftness: 0.6, vignetteTint: [0.90, 0.74, 0.90], exposure: 1.0,
};
GRADES.night = {  // cool moonlight, less cyan-saturated, more contrast; warm-ish highlights so lamps/units pop against the blue
  lift: [0.012, 0.018, 0.036], gamma: [0.98, 1.02, 1.05], gain: [0.90, 0.97, 1.12],
  shadowTint: [0.86, 0.96, 1.26], highlightTint: [1.02, 1.02, 1.14], splitBalance: -0.05,
  contrast: 1.20, pivot: 0.18, saturation: 0.80, vibrance: 0.10,
  vignette: 0.50, vignetteSoftness: 0.55, vignetteTint: [0.50, 0.58, 0.92], exposure: 1.28,
};
export const GRADE = GRADES.default;   // legacy name (kept for older callers)

const GRADE_KEYS = Object.keys(GRADES.default);
const resolveGrade = (g) => {
  const base = typeof g === 'string' ? (GRADES[g] || GRADES.default) : g || GRADES.default;
  const out = {};
  for (const k of GRADE_KEYS) {
    const v = base[k] ?? GRADES.default[k];
    out[k] = Array.isArray(v) ? v.slice() : v;
  }
  return out;
};
// Time-of-day layer (setGradeMod): the difference between a grade and GRADES.default, applied on top of the
// situational grade: multiplicative for colour multipliers, additive for offsets.
const MOD_MULT = ['gamma', 'gain', 'shadowTint', 'highlightTint', 'vignetteTint', 'saturation', 'exposure'];
const MOD_ADD = ['lift', 'splitBalance', 'contrast', 'vibrance', 'vignette'];
const newMod = () => { const m = { on: false, mult: {}, add: {} }; for (const k of MOD_MULT) m.mult[k] = Array.isArray(GRADES.default[k]) ? [1, 1, 1] : [1]; for (const k of MOD_ADD) m.add[k] = Array.isArray(GRADES.default[k]) ? [0, 0, 0] : [0]; return m; };
const lerpGrade = (a, b, t, out) => {
  for (const k of GRADE_KEYS) {
    const x = a[k], y = b[k];
    if (Array.isArray(x)) for (let i = 0; i < x.length; i++) out[k][i] = x[i] + (y[i] - x[i]) * t;
    else out[k] = x + (y - x) * t;
  }
  return out;
};

const GradeShader = {
  name: 'GradeShader',
  uniforms: {
    tDiffuse: { value: null },
    lift: { value: new THREE.Vector3() }, gamma: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3() },
    shadowTint: { value: new THREE.Vector3() }, highlightTint: { value: new THREE.Vector3() }, vignetteTint: { value: new THREE.Vector3() },
    splitBalance: { value: 0 }, contrast: { value: 1 }, pivot: { value: 0.18 }, saturation: { value: 1 }, vibrance: { value: 0 },
    vignette: { value: 0 }, vignetteSoftness: { value: 0.6 }, exposure: { value: 1 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec3 lift, gamma, gain, shadowTint, highlightTint, vignetteTint;
    uniform float splitBalance, contrast, pivot, saturation, vibrance, vignette, vignetteSoftness, exposure;
    varying vec2 vUv;
    float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    void main(){
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 c = max(src.rgb, 0.0) * exposure;
      // lift / gamma / gain
      c = c * gain + lift * (1.0 - clamp(c, 0.0, 1.0));
      c = pow(max(c, 1e-5), 1.0 / max(gamma, vec3(0.05)));
      // split toning: weights from luminance (linear: mid grey = 0.18)
      float l = luma(c);
      float wS = (1.0 - smoothstep(0.02, 0.30, l)) * clamp(1.0 - splitBalance, 0.0, 1.5);
      float wH = smoothstep(0.20, 1.4, l) * clamp(1.0 + splitBalance, 0.0, 1.5);
      c *= mix(vec3(1.0), shadowTint, clamp(wS, 0.0, 1.0));
      c *= mix(vec3(1.0), highlightTint, clamp(wH, 0.0, 1.0));
      // filmic contrast around the pivot (power curve keeps HDR values sane)
      c = pivot * pow(max(c / pivot, 1e-5), vec3(contrast));
      // saturation + vibrance (vibrance lifts only the less saturated colours)
      l = luma(c);
      float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
      float sat = (mx - mn) / max(mx, 1e-4);
      float boost = saturation * (1.0 + vibrance * (1.0 - sat));
      c = max(mix(vec3(l), c, boost), 0.0);
      // tinted vignette
      float r = length((vUv - 0.5) * vec2(1.0, 0.85)) * 1.45;
      float v = smoothstep(1.0 - vignetteSoftness, 1.05, r);
      c = mix(c, c * vignetteTint, v * clamp(vignette * 2.0, 0.0, 1.0));
      c *= 1.0 - vignette * v;
      gl_FragColor = vec4(c, src.a);
    }`,
};

export function createPostFX(renderer, scene, camera, opts = {}) {
  let quality = POSTFX[opts.quality] ? opts.quality : 'high';
  const size = new THREE.Vector2();
  renderer.getSize(size);
  let w = size.x || 1, h = size.y || 1;
  const pr = renderer.getPixelRatio?.() || 1;

  const target = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: POSTFX[quality].msaa });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);

  const renderPass = new RenderPass(scene, camera);
  const ao = new GTAOPass(scene, camera, w, h);
  ao.output = GTAOPass.OUTPUT.Default;
  // GTAO re-renders the scene with an override MeshNormalMaterial; sprites/Points/transparent or depthWrite:false
  // objects (VFX text, particles, soft glows) would become solid black/opaque quads there. Hide them for the AO pass.
  const aoHidden = [];
  const aoExcluded = (o) => {
    if (o.isSprite || o.isPoints || o.isLine) return true;
    const m = o.material;
    if (!m) return false;
    if (Array.isArray(m)) return m.some((x) => x.transparent || x.depthWrite === false);
    return m.transparent || m.depthWrite === false;
  };
  const aoRender = ao.render.bind(ao);
  ao.render = function (r, wb, rb, dt, ma) {
    scene.traverseVisible((o) => { if (o !== scene && (o.isMesh || o.isSprite || o.isPoints || o.isLine) && aoExcluded(o)) { o.visible = false; aoHidden.push(o); } });
    try { aoRender(r, wb, rb, dt, ma); }
    finally { for (let i = 0; i < aoHidden.length; i++) aoHidden[i].visible = true; aoHidden.length = 0; }
  };
  ao.blendIntensity = 1.0;
  ao.updateGtaoMaterial({ radius: 1.3, distanceExponent: 1.4, thickness: 1.5, scale: 2.4, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  // Bloom: threshold above sunlit surfaces (~1.2) so only emissive (glow kind, intensity 2.2) blooms.
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.7, 0.8, 1.35);
  const grade = new ShaderPass(GradeShader);
  // grade state: current values are blended from -> to over time (setGrade)
  let gradeCur = resolveGrade('default'), gradeFrom = resolveGrade('default'), gradeTo = resolveGrade('default');
  let gradeT = 1, gradeDur = 0;
  const mod = newMod();   // time-of-day layer (see setGradeMod)
  const pushGrade = () => {
    const u = grade.uniforms, g = gradeCur, mm = mod.mult, ma = mod.add, on = mod.on;
    const v3 = (vec, k) => { const a = g[k]; if (on && mm[k]) vec.set(a[0] * mm[k][0], a[1] * mm[k][1], a[2] * mm[k][2]); else if (on && ma[k]) vec.set(a[0] + ma[k][0], a[1] + ma[k][1], a[2] + ma[k][2]); else vec.set(a[0], a[1], a[2]); };
    const f1 = (k) => on ? (mm[k] ? g[k] * mm[k][0] : ma[k] ? g[k] + ma[k][0] : g[k]) : g[k];
    v3(u.lift.value, 'lift'); v3(u.gamma.value, 'gamma'); v3(u.gain.value, 'gain');
    v3(u.shadowTint.value, 'shadowTint'); v3(u.highlightTint.value, 'highlightTint'); v3(u.vignetteTint.value, 'vignetteTint');
    u.splitBalance.value = f1('splitBalance'); u.contrast.value = Math.max(0.5, f1('contrast')); u.pivot.value = g.pivot;
    u.saturation.value = Math.max(0, f1('saturation')); u.vibrance.value = f1('vibrance'); u.vignette.value = Math.max(0, f1('vignette'));
    u.vignetteSoftness.value = g.vignetteSoftness; u.exposure.value = f1('exposure');
  };
  pushGrade();
  const output = new OutputPass();
  const smaa = new SMAAPass(w * pr, h * pr);

  composer.addPass(renderPass);
  composer.addPass(ao);
  composer.addPass(bloom);
  composer.addPass(grade);
  composer.addPass(output);
  composer.addPass(smaa);

  function apply() {
    const q = POSTFX[quality];
    ao.enabled = q.ao;
    if (q.ao) { ao.updateGtaoMaterial({ samples: q.aoSamples }); }
    bloom.enabled = q.bloom;
    bloom.strength = quality === 'high' ? 0.55 : 0.4;
    smaa.enabled = q.smaa;
    composer.renderTarget1.samples = q.msaa; composer.renderTarget2.samples = q.msaa;
  }
  apply();

  return {
    composer, passes: { renderPass, ao, bloom, grade, output, smaa },
    get quality() { return quality; },
    render(dt) {
      if (gradeT < 1) {
        gradeT = Math.min(1, gradeT + (dt || 0) / Math.max(gradeDur, 1e-4));
        const k = gradeT * gradeT * (3 - 2 * gradeT);
        lerpGrade(gradeFrom, gradeTo, k, gradeCur); pushGrade();
      }
      composer.render(dt);
    },
    /** setGrade('default'|'undead_dusk'|'battle'|{partial grade}, blendSeconds = 0). Objects override 'default' per key. */
    setGrade(g, blendSeconds = 0) {
      gradeTo = resolveGrade(g);
      if (blendSeconds > 0) { gradeFrom = resolveGrade(gradeCur); gradeT = 0; gradeDur = blendSeconds; }
      else { gradeCur = resolveGrade(gradeTo); gradeT = 1; pushGrade(); }
    },
    /**
     * Time-of-day layer (Phase 8, used by createDayNight). setGradeMod(grade | name | null): the layer is the
     * difference between `grade` and GRADES.default, multiplied/added on top of the situational grade set with
     * setGrade, so 'battle' / 'undead_dusk' still work at night (they blend independently, no fighting).
     * Pass null to remove it. No allocation when `grade` is a full grade object.
     */
    setGradeMod(g) {
      if (!g) { mod.on = false; pushGrade(); return; }
      const src = typeof g === 'string' ? resolveGrade(g) : g, d = GRADES.default;
      for (const k of MOD_MULT) { const a = src[k] ?? d[k], b = d[k], m = mod.mult[k]; if (Array.isArray(b)) for (let i = 0; i < 3; i++) m[i] = a[i] / b[i]; else m[0] = a / b; }
      for (const k of MOD_ADD) { const a = src[k] ?? d[k], b = d[k], m = mod.add[k]; if (Array.isArray(b)) for (let i = 0; i < 3; i++) m[i] = a[i] - b[i]; else m[0] = a - b; }
      mod.on = true; pushGrade();
    },
    /** The presets table, so other art modules (daynight.js) need not import this heavy file. */
    gradePresets: GRADES,
    get grade() { return gradeCur; },
    setSize(nw, nh) { w = nw; h = nh; composer.setSize(nw, nh); },
    setQuality(q) { if (POSTFX[q]) { quality = q; apply(); } },
    dispose() { composer.dispose(); for (const p of composer.passes) p.dispose?.(); },
  };
}
