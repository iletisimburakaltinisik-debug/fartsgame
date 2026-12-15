// Procedural, tileable DataTextures (Node-safe, no canvas). Owner: art director.
// getTexture(kind, { repeat }) -> cached DataTexture.
//   kinds: noise fabric leather metal stone wood skin bone fur bark grass dirt rock
//   each also as '<kind>_normal' (tangent-space normal map) and '<kind>_rough'
//   (roughness in the G channel, as three.js reads it).
// Colour maps are near-neutral luminance multipliers (mean ~0.85-0.95, slight tint)
// so they modulate material.color; they are sRGB.
import * as THREE from 'three';

export const TEXTURE_KINDS = ['noise', 'fabric', 'leather', 'metal', 'stone', 'wood', 'skin', 'bone', 'fur', 'bark', 'grass', 'dirt', 'rock'];
const SIZE = { stone: 512, rock: 512, wood: 512, metal: 512 };   // others 256

// ---------- periodic noise toolkit ----------
function hash(x, y, s) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
const smooth = (t) => t * t * (3 - 2 * t);
// value noise, periodic with periods px, py (integers)
function vnoise(x, y, px, py, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = smooth(x - x0), fy = smooth(y - y0);
  const ax = ((x0 % px) + px) % px, bx = (ax + 1) % px;
  const ay = ((y0 % py) + py) % py, by = (ay + 1) % py;
  const a = hash(ax, ay, s), b = hash(bx, ay, s), c = hash(ax, by, s), d = hash(bx, by, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
// u,v in 0..1 (tile); fbm with per-axis base frequency fx, fy
function fbm(u, v, fx, fy, oct, s, gain = 0.5) {
  let sum = 0, amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const m = 1 << o;
    sum += amp * vnoise(u * fx * m, v * fy * m, fx * m, fy * m, s + o * 17);
    tot += amp; amp *= gain;
  }
  return sum / tot;
}
// periodic worley: returns [f1, f2]
function worley(u, v, n, s) {
  const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j;
    const wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
    const px = cx + hash(wx, wy, s), py = cy + hash(wx, wy, s + 99);
    const d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  return [f1, f2];
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, t) => a + (b - a) * t;

// ---------- height / tint generators: (u, v, N) -> [height 0..1, rough 0..1, tintR, tintG, tintB] ----------
// tint is multiplied into luminance; keep within ~0.9..1.1
const GEN = {
  noise(u, v) {
    const h = fbm(u, v, 4, 4, 5, 1);
    return [h, 0.8, 1, 1, 1];
  },
  fabric(u, v) {
    const n = 28, tu = u * n, tv = v * n;
    const iu = Math.floor(tu), iv = Math.floor(tv);
    const over = ((iu + iv) & 1) === 0;                       // plain weave
    const fu = tu - iu, fv = tv - iv;
    const warp = Math.sin(fu * Math.PI), weft = Math.sin(fv * Math.PI);
    let h = over ? warp * (0.55 + 0.45 * weft) : weft * (0.55 + 0.45 * warp);
    h = h * 0.85 + (fbm(u, v, 24, 24, 2, 3) - 0.5) * 0.25 + (fbm(u, v, 3, 3, 3, 4) - 0.5) * 0.2;
    return [clamp01(h), 0.95, 1, 1, 1];
  },
  leather(u, v) {
    const [f1, f2] = worley(u, v, 22, 5);
    const crease = clamp01((f2 - f1) * 2.6);
    const h = crease * 0.7 + fbm(u, v, 40, 40, 2, 6) * 0.3;
    return [h, 0.55 + 0.25 * (1 - crease), 1.02, 0.98, 0.94];
  },
  metal(u, v) {
    // brushed along x + hairline scratches
    let h = fbm(u, v, 3, 220, 3, 7, 0.55) * 0.55 + fbm(u, v, 12, 90, 2, 8) * 0.25;
    for (let i = 0; i < 9; i++) {
      const y0 = hash(i, 1, 21), slope = (hash(i, 2, 21) - 0.5) * 0.25, len = 0.25 + hash(i, 3, 21) * 0.5, x0 = hash(i, 4, 21);
      let dx = u - x0; dx -= Math.round(dx);
      if (Math.abs(dx) < len * 0.5) {
        const y = y0 + slope * dx; let dy = v - y; dy -= Math.round(dy);
        const d = Math.abs(dy) * 512;
        if (d < 1.2) h -= (1.2 - d) * 0.18 * (1 - Math.abs(dx) / (len * 0.5));
      }
    }
    h = clamp01(h);
    return [h, 0.25 + (1 - h) * 0.35, 0.97, 0.98, 1.02];
  },
  stone(u, v) {
    // staggered blocks 4 cols x 6 rows with mortar, per-block tone + chips
    const rows = 6, cols = 4;
    const r = Math.floor(v * rows), off = (r & 1) ? 0.5 : 0;
    const uu = (u * cols + off), c = Math.floor(uu);
    const fu = uu - c, fv = v * rows - r;
    const e = Math.min(fu, 1 - fu, fv * 0.62, (1 - fv) * 0.62);
    const mortar = smooth(clamp01(e / 0.07));
    const tone = hash(((c % cols) + cols) % cols, r, 31);
    const chips = fbm(u, v, 16, 16, 4, 9);
    const h = mortar * (0.62 + 0.18 * tone + 0.2 * chips) + 0.0;
    const shade = 0.82 + tone * 0.2 + (chips - 0.5) * 0.2;
    const k = mortar > 0.2 ? shade : 0.55;
    return [h, 0.92, k * 1.0, k * 0.99, k * 0.97];
  },
  wood(u, v) {
    // planks (4 across) with warped rings running along y
    const planks = 4, p = Math.floor(u * planks), fu = u * planks - p;
    const warp = fbm(u, v, 3, 2, 3, 11) * 2.2 + hash(p, 0, 12) * 6;
    const rings = Math.sin((fu * 7 + warp * 3 + fbm(u, v, 6, 3, 2, 13) * 2) * Math.PI);
    const grain = fbm(u, v, 80, 4, 2, 14);
    const seam = smooth(clamp01(Math.min(fu, 1 - fu) / 0.025));
    const h = (0.5 + 0.28 * rings + 0.22 * grain) * (0.35 + 0.65 * seam);
    const tone = 0.9 + hash(p, 1, 15) * 0.15;
    return [h, 0.8 - 0.15 * grain, tone * 1.03, tone, tone * 0.93];
  },
  skin(u, v) {
    const pores = fbm(u, v, 90, 90, 2, 16);
    const blotch = fbm(u, v, 4, 4, 4, 17);
    const h = 0.45 + pores * 0.35 + blotch * 0.2;
    const rosy = (blotch - 0.5) * 0.14;
    return [h, 0.62 + pores * 0.12, 0.96 + rosy + 0.06, 0.96 - rosy * 0.4, 0.94 - rosy * 0.6];
  },
  bone(u, v) {
    const [f1, f2] = worley(u, v, 5, 18);
    const crack = clamp01((f2 - f1) * 7);
    const h = 0.7 * fbm(u, v, 6, 6, 5, 19) + 0.3 * crack;
    const stain = fbm(u, v, 3, 5, 3, 20);
    const k = 0.85 + stain * 0.2 + (crack < 0.2 ? -0.1 : 0);
    return [h, 0.6, k * 1.02, k, k * 0.92];
  },
  fur(u, v) {
    // Short fur: fine strands running along v (48 per tile across u, 2 along v => elongated, not speckle),
    // with soft clumps. Low octave count so nothing reads as pebbles at close zoom.
    const strand = fbm(u, v, 48, 2, 2, 22, 0.45);
    const clump = fbm(u, v, 5, 3, 2, 23);
    const h = strand * 0.75 + clump * 0.25;
    return [h, 0.9, 0.8 + h * 0.2, 0.78 + h * 0.2, 0.76 + h * 0.2];
  },
  bark(u, v) {
    // ridged vertical furrows
    const w = fbm(u, v, 5, 3, 3, 24);
    const r = 1 - Math.abs(fbm(u + w * 0.12, v, 9, 2, 4, 25) * 2 - 1);
    const h = Math.pow(r, 1.6) * 0.8 + fbm(u, v, 30, 6, 2, 26) * 0.2;
    return [h, 0.95, 0.78 + h * 0.3, 0.76 + h * 0.28, 0.74 + h * 0.26];
  },
  grass(u, v) {
    // Review 4: calmer meadow. Blades are a faint fine grain (not fur streaks); the colour comes from soft tuft/patch variation.
    const blades = fbm(u, v, 64, 64, 2, 27, 0.6);
    const tufts = fbm(u, v, 9, 9, 4, 28);
    const h = blades * 0.25 + tufts * 0.75;
    const pat = fbm(u, v, 3, 3, 3, 29);
    return [h, 0.88, 0.88 + h * 0.14 + (pat - 0.5) * 0.12, 0.9 + h * 0.14, 0.82 + h * 0.1];
  },
  dirt(u, v) {
    const [f1] = worley(u, v, 26, 30);
    const peb = smooth(clamp01(1 - f1 * 2.2)) * 0.5;
    const h = fbm(u, v, 5, 5, 5, 31) * 0.55 + peb + fbm(u, v, 60, 60, 2, 32) * 0.12;
    return [clamp01(h), 0.95, 0.85 + h * 0.2, 0.83 + h * 0.18, 0.78 + h * 0.15];
  },
  rock(u, v) {
    const [f1, f2] = worley(u, v, 6, 33);
    const crack = clamp01((f2 - f1) * 5.5);
    const ridged = 1 - Math.abs(fbm(u, v, 5, 5, 5, 34) * 2 - 1);
    const h = (0.55 * ridged + 0.45 * fbm(u, v, 12, 12, 4, 35)) * (0.5 + 0.5 * crack);
    const strata = Math.sin((v + fbm(u, v, 2, 2, 2, 36) * 0.4) * Math.PI * 14) * 0.04;
    const k = 0.78 + h * 0.3 + strata;
    return [h, 0.9, k * 1.0, k * 0.98, k * 1.03];
  },
};

// Strength of the normal map per kind (height scale in texel units)
const BUMP = { noise: 2, fabric: 1.8, leather: 3.5, metal: 1.4, stone: 5, wood: 2.4, skin: 1.2, bone: 2.2, fur: 1.6, bark: 5, grass: 1.2, dirt: 3, rock: 5.5 };

const cache = new Map();
const fields = new Map();   // kind -> { size, h, rough, col }

function field(kind) {
  let f = fields.get(kind);
  if (f) return f;
  const g = GEN[kind];
  if (!g) throw new Error(`unknown texture kind '${kind}'`);
  const size = SIZE[kind] || 256;
  const n = size * size;
  const h = new Float32Array(n), rough = new Float32Array(n), col = new Float32Array(n * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const r = g((x + 0.5) / size, (y + 0.5) / size);
    h[i] = r[0]; rough[i] = r[1];
    col[i * 3] = r[2]; col[i * 3 + 1] = r[3]; col[i * 3 + 2] = r[4];
  }
  f = { size, h, rough, col };
  fields.set(kind, f);
  return f;
}

function finish(data, size, srgb) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  t.userData.shared = true;
  return t;
}

function build(name) {
  let kind = name, mode = 'color';
  if (name.endsWith('_normal')) { kind = name.slice(0, -7); mode = 'normal'; }
  else if (name.endsWith('_rough')) { kind = name.slice(0, -6); mode = 'rough'; }
  if (!GEN[kind]) throw new Error(`unknown texture kind '${name}'`);
  const { size, h, rough, col } = field(kind);
  const data = new Uint8Array(size * size * 4);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  const s = BUMP[kind] || 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = i * 4;
    if (mode === 'normal') {
      // Sobel-ish, wrapped; +Y up (OpenGL convention, three.js default)
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) * 0.25;
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * 0.25;
      let nx = -dx * s * 4, ny = dy * s * 4, nz = 1;       // image row 0 = v 0 (flipY false): +v down => flip
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      data[o] = (nx * 0.5 + 0.5) * 255; data[o + 1] = (ny * 0.5 + 0.5) * 255; data[o + 2] = (nz * 0.5 + 0.5) * 255; data[o + 3] = 255;
    } else if (mode === 'rough') {
      data[o] = 255; data[o + 1] = clamp01(rough[i]) * 255; data[o + 2] = 255; data[o + 3] = 255;   // G = roughness multiplier
    } else {
      data[o] = clamp01(col[i * 3]) * 255; data[o + 1] = clamp01(col[i * 3 + 1]) * 255; data[o + 2] = clamp01(col[i * 3 + 2]) * 255; data[o + 3] = 255;
    }
  }
  return finish(data, size, mode === 'color');
}

/**
 * getTexture('stone' | 'stone_normal' | 'stone_rough', { repeat: 4 | [4, 2] })
 * Same args -> same texture object. A non-default repeat returns a cached clone
 * (shares the pixel data, own repeat).
 */
export function getTexture(kind, opts = {}) {
  let base = cache.get(kind);
  if (!base) { base = build(kind); cache.set(kind, base); }
  const rep = opts.repeat;
  if (rep == null || (rep === 1)) return base;
  const [rx, ry] = Array.isArray(rep) ? rep : [rep, rep];
  if (rx === 1 && ry === 1) return base;
  const key = `${kind}@${rx}x${ry}`;
  let t = cache.get(key);
  if (!t) {
    t = base.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    t.userData.shared = true;
    cache.set(key, t);
  }
  return t;
}
