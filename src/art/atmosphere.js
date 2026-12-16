// Atmosphere (Phase 7, art director): height fog + distance fog with sun-coloured in-scatter.
//
//   const atmo = createAtmosphere(scene, { quality, mapSize, getHeight });
//   each frame: atmo.update(dt, camera)        quality change: atmo.setQuality('low'|'medium'|'high')
//   atmo.patch(root)  // optional: force-patch materials of a freshly added object right away
//   atmo.dispose()    // fully reversible: every patched material gets its original shader back
//
// How it works: every lit mesh material (Standard/Physical/Lambert/Phong/Toon with fog:true) gets its
// `onBeforeCompile` wrapped (the original hook, e.g. the game's fog-of-war patch, still runs first) and
// its `#include <fog_fragment>` replaced by FOG_FRAGMENT below. The uniforms are SHARED objects, so one
// update per frame drives every material. Nothing in THREE.ShaderChunk is modified. The scene is
// re-scanned every SCAN_INTERVAL seconds so materials added later (units, terrain chunks, props) get
// patched too (one recompile each). Node-safe: no DOM access.
import * as THREE from 'three';

export const ATMOSPHERE = {
  heightFogDensity: 0.026,   // extinction per metre at the fog base (low ground)
  heightFogTop: 12,           // metres above the base where the fog has thinned to ~2 %
  distNear: 60,             // distance fog start (m)
  distFar: 280,              // distance fog full strength (m)
  sunScatter: 0.75,          // 0..1 strength of the warm in-scatter toward the sun
  distMax: 0.88,             // distance fog never fully hides things
  heightMax: 0.48,           // height fog opacity ceiling
  lowTint: [0.86, 0.96, 1.10],   // low ground haze leans teal/blue
  sunTint: [1.55, 1.12, 0.62],   // multiplier on the fog colour toward the sun (golden)
};

const SCAN_INTERVAL = 0.35;

// Shared uniforms (one set per process; created lazily so import stays side-effect free).
function makeUniforms() {
  return {
    atmoA: { value: new THREE.Vector4(ATMOSPHERE.heightFogDensity, 4 / ATMOSPHERE.heightFogTop, 0, ATMOSPHERE.sunScatter) }, // density, k, baseY, scatter
    atmoB: { value: new THREE.Vector4(ATMOSPHERE.distNear, ATMOSPHERE.distFar, ATMOSPHERE.distMax, ATMOSPHERE.heightMax) },
    atmoSun: { value: new THREE.Vector3(-0.55, 1.0, 0.45).normalize() },
    atmoLow: { value: new THREE.Vector3(...ATMOSPHERE.lowTint) },
    atmoSunTint: { value: new THREE.Vector3(...ATMOSPHERE.sunTint) },
  };
}

const VERT_DECL = 'varying vec3 vAtmoView;\n';
const FRAG_DECL = `
varying vec3 vAtmoView;
uniform vec4 atmoA;       // x density, y falloff k, z base height, w sun scatter
uniform vec4 atmoB;       // x dist near, y dist far, z dist max, w height max
uniform vec3 atmoSun;     // world-space direction toward the sun
uniform vec3 atmoLow;     // colour multiplier of low-ground haze
uniform vec3 atmoSunTint; // colour multiplier toward the sun
`;
const FOG_FRAGMENT = `
#ifdef USE_FOG
{
  float aDist = length(vAtmoView);
  vec3 aDirV = vAtmoView / max(aDist, 1e-4);
  vec3 aDirW = transpose(mat3(viewMatrix)) * aDirV;                 // world-space view ray
  // distance fog (smooth, eased)
  float fd = smoothstep(atmoB.x, atmoB.y, aDist);
  fd = fd * fd * (3.0 - 2.0 * fd) * 0.5 + fd * 0.5;
  fd *= atmoB.z;
  // exponential height fog: optical depth integrated analytically along the ray
  float cy = cameraPosition.y - atmoA.z;
  float dy = aDirW.y * aDist;
  float kk = atmoA.y;
  float expo = exp(-kk * clamp(cy, -4.0, 60.0));
  float t = clamp(kk * dy, -30.0, 30.0);
  float seg = abs(t) < 1e-3 ? aDist : (1.0 - exp(-t)) / (t / aDist);
  float optical = atmoA.x * expo * max(seg, 0.0);
  float fh = (1.0 - exp(-optical)) * atmoB.w;
  float fa = 1.0 - (1.0 - fd) * (1.0 - fh);
  // colour: base fog colour, bluer in the valleys, golden toward the sun
  float lowAmt = clamp(fh / max(atmoB.w, 1e-3), 0.0, 1.0);
  vec3 aCol = fogColor * mix(vec3(1.0), atmoLow, lowAmt * 0.8);
  float sd = max(dot(aDirW, atmoSun), 0.0);
  float scatter = (pow(sd, 5.0) * 0.8 + pow(sd, 1.5) * 0.2) * atmoA.w * clamp(fa * 1.6, 0.0, 1.0);
  aCol *= mix(vec3(1.0), atmoSunTint, scatter);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, aCol, clamp(fa, 0.0, 1.0));
}
#endif
`;

function patchable(m) {
  return m && m.fog !== false && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial);
}

export function createAtmosphere(scene, opts = {}) {
  let quality = opts.quality || 'high';
  const mapSize = opts.mapSize || 128;
  const getHeight = opts.getHeight || null;
  const uniforms = makeUniforms();
  const params = { ...ATMOSPHERE };
  const patched = new Set();   // materials we modified
  let active = false, scanT = 0, time = 0, disposed = false;
  let sunLight = null;

  // Fog base = low terrain level (10th percentile of a coarse height sample): fog is densest there.
  let baseY = 0;
  if (getHeight) {
    const hs = [], n = 24, W = typeof mapSize === 'number' ? mapSize : (mapSize.x ?? mapSize.w ?? 128), H = typeof mapSize === 'number' ? mapSize : (mapSize.z ?? mapSize.h ?? W);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const v = getHeight((i + 0.5) / n * W, (j + 0.5) / n * H);
      if (Number.isFinite(v)) hs.push(v);
    }
    hs.sort((a, b) => a - b);
    if (hs.length) baseY = hs[Math.floor(hs.length * 0.1)] - 0.3;
  }
  uniforms.atmoA.value.z = baseY;

  function patchMaterial(m) {
    if (!patchable(m) || m.userData.atmoPatched) return;
    const origBefore = m.onBeforeCompile, origKey = m.customProgramCacheKey;
    m.userData.atmoPatched = true;
    m.userData.atmoOrig = { onBeforeCompile: Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? origBefore : null, customProgramCacheKey: Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? origKey : null };
    m.onBeforeCompile = function (shader, renderer) {
      origBefore.call(this, shader, renderer);
      if (!shader.vertexShader.includes('#include <fog_vertex>') || !shader.fragmentShader.includes('#include <fog_fragment>')) return;
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = VERT_DECL + shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n#ifdef USE_FOG\nvAtmoView = mvPosition.xyz;\n#endif');
      shader.fragmentShader = FRAG_DECL + shader.fragmentShader.replace('#include <fog_fragment>', FOG_FRAGMENT);
    };
    m.customProgramCacheKey = function () { return origKey.call(this) + '|atmo1'; };
    m.needsUpdate = true;
    patched.add(m);
  }
  function unpatchMaterial(m) {
    const o = m.userData.atmoOrig;
    if (!o) return;
    if (o.onBeforeCompile) m.onBeforeCompile = o.onBeforeCompile; else delete m.onBeforeCompile;
    if (o.customProgramCacheKey) m.customProgramCacheKey = o.customProgramCacheKey; else delete m.customProgramCacheKey;
    delete m.userData.atmoPatched; delete m.userData.atmoOrig;
    m.needsUpdate = true;
  }
  function patch(root = scene) {
    root.traverse((o) => {
      const mat = o.material;
      if (!mat) return;
      if (Array.isArray(mat)) mat.forEach(patchMaterial); else patchMaterial(mat);
    });
  }
  function activate() { if (active) return; active = true; patch(scene); }
  function deactivate() { if (!active) return; active = false; for (const m of patched) unpatchMaterial(m); patched.clear(); }

  function applyParams() {
    const p = params;
    uniforms.atmoA.value.set(p.heightFogDensity, 4 / Math.max(p.heightFogTop, 0.5), baseY, p.sunScatter);
    uniforms.atmoB.value.set(p.distNear, p.distFar, p.distMax, p.heightMax);
    uniforms.atmoLow.value.set(...p.lowTint);
    uniforms.atmoSunTint.value.set(...p.sunTint);
    if (scene.fog && scene.fog.isFog) { scene.fog.near = p.distNear; scene.fog.far = p.distFar; }   // unpatched materials stay consistent
  }
  applyParams();
  if (quality !== 'low') activate();

  return {
    params,
    get quality() { return quality; },
    get active() { return active; },
    uniforms,
    patch,
    /** call after editing `params` (update() also re-applies it every frame, cheap). */
    update(dt = 0.016, camera) {
      if (disposed) return;
      time += dt;
      if (!active) return;
      applyParams();
      // sun direction follows the scene's key light
      if (!sunLight || !sunLight.parent) sunLight = scene.getObjectByName('sun');
      if (sunLight) uniforms.atmoSun.value.copy(sunLight.position).sub(sunLight.target ? sunLight.target.position : new THREE.Vector3()).normalize();
      // slow breathing: fog density drifts +-8 % so it never looks frozen
      uniforms.atmoA.value.x = params.heightFogDensity * (1 + 0.08 * Math.sin(time * 0.21) + 0.04 * Math.sin(time * 0.57 + 1.3));
      scanT -= dt;
      if (scanT <= 0) { scanT = SCAN_INTERVAL; patch(scene); }
    },
    setQuality(q) {
      quality = q;
      if (q === 'low') deactivate(); else activate();
    },
    dispose() { disposed = true; deactivate(); },
  };
}
