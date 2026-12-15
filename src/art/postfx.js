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
export const GRADE = { saturation: 1.12, contrast: 1.06, vignette: 0.28, shadowTint: [0.93, 0.95, 1.08], highlightTint: [1.06, 1.02, 0.94] };

const GradeShader = {
  name: 'GradeShader',
  uniforms: {
    tDiffuse: { value: null },
    saturation: { value: GRADE.saturation }, contrast: { value: GRADE.contrast }, vignette: { value: GRADE.vignette },
    shadowTint: { value: new THREE.Vector3(...GRADE.shadowTint) }, highlightTint: { value: new THREE.Vector3(...GRADE.highlightTint) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float saturation, contrast, vignette; uniform vec3 shadowTint, highlightTint;
    varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturation);                       // saturation
      c.rgb *= mix(shadowTint, highlightTint, smoothstep(0.05, 0.9, l)); // split tone: cool shadows, warm lights
      c.rgb = (c.rgb - 0.18) * contrast + 0.18;                      // contrast around mid grey (linear)
      vec2 d = vUv - 0.5; float v = 1.0 - vignette * smoothstep(0.35, 0.95, length(d) * 1.35);
      c.rgb *= v;
      gl_FragColor = vec4(max(c.rgb, 0.0), c.a);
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
  ao.blendIntensity = 1.0;
  ao.updateGtaoMaterial({ radius: 1.3, distanceExponent: 1.4, thickness: 1.5, scale: 2.4, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  // Bloom: threshold above sunlit surfaces (~1.2) so only emissive (glow kind, intensity 2.2) blooms.
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.7, 0.8, 1.35);
  const grade = new ShaderPass(GradeShader);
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
    render(dt) { composer.render(dt); },
    setSize(nw, nh) { w = nw; h = nh; composer.setSize(nw, nh); },
    setQuality(q) { if (POSTFX[q]) { quality = q; apply(); } },
    dispose() { composer.dispose(); for (const p of composer.passes) p.dispose?.(); },
  };
}
