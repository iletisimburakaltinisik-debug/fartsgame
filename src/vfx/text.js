// Floating text: tiny 5x7 bitmap font rasterised into cached THREE.DataTextures (no canvas).
import * as THREE from 'three';

const G = {};
const def = (ch, rows) => { G[ch] = rows.split(' '); };
def('A', '.###. #...# #...# ##### #...# #...# #...#'); def('B', '####. #...# #...# ####. #...# #...# ####.');
def('C', '.#### #.... #.... #.... #.... #.... .####'); def('D', '####. #...# #...# #...# #...# #...# ####.');
def('E', '##### #.... #.... ####. #.... #.... #####'); def('F', '##### #.... #.... ####. #.... #.... #....');
def('G', '.#### #.... #.... #.### #...# #...# .###.'); def('H', '#...# #...# #...# ##### #...# #...# #...#');
def('I', '##### ..#.. ..#.. ..#.. ..#.. ..#.. #####'); def('J', '..### ...#. ...#. ...#. ...#. #..#. .##..');
def('K', '#...# #..#. #.#.. ##... #.#.. #..#. #...#'); def('L', '#.... #.... #.... #.... #.... #.... #####');
def('M', '#...# ##.## #.#.# #.#.# #...# #...# #...#'); def('N', '#...# ##..# #.#.# #..## #...# #...# #...#');
def('O', '.###. #...# #...# #...# #...# #...# .###.'); def('P', '####. #...# #...# ####. #.... #.... #....');
def('Q', '.###. #...# #...# #...# #.#.# #..#. .##.#'); def('R', '####. #...# #...# ####. #.#.. #..#. #...#');
def('S', '.#### #.... #.... .###. ....# ....# ####.'); def('T', '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..');
def('U', '#...# #...# #...# #...# #...# #...# .###.'); def('V', '#...# #...# #...# #...# #...# .#.#. ..#..');
def('W', '#...# #...# #...# #.#.# #.#.# ##.## #...#'); def('X', '#...# #...# .#.#. ..#.. .#.#. #...# #...#');
def('Y', '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..'); def('Z', '##### ....# ...#. ..#.. .#... #.... #####');
def('0', '.###. #...# #..## #.#.# ##..# #...# .###.'); def('1', '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.');
def('2', '.###. #...# ....# ...#. ..#.. .#... #####'); def('3', '####. ....# ....# .###. ....# ....# ####.');
def('4', '...#. ..##. .#.#. #..#. ##### ...#. ...#.'); def('5', '##### #.... ####. ....# ....# #...# .###.');
def('6', '..##. .#... #.... ####. #...# #...# .###.'); def('7', '##### ....# ...#. ..#.. .#... .#... .#...');
def('8', '.###. #...# #...# .###. #...# #...# .###.'); def('9', '.###. #...# #...# .#### ....# ...#. .##..');
def('+', '..... ..#.. ..#.. ##### ..#.. ..#.. .....'); def('-', '..... ..... ..... ##### ..... ..... .....');
def('!', '..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..'); def('.', '..... ..... ..... ..... ..... .##.. .##..');
def(',', '..... ..... ..... ..... ..#.. ..#.. .#...'); def('%', '##..# ##..# ...#. ..#.. .#... #..## #..##');
def('?', '.###. #...# ....# ...#. ..#.. ..... ..#..'); def("'", '..#.. ..#.. .#... ..... ..... ..... .....');
def(':', '..... ..#.. ..... ..... ..#.. ..... .....'); def('/', '....# ....# ...#. ..#.. .#... #.... #....');
def(' ', '..... ..... ..... ..... ..... ..... .....');

const K = 5, PAD = 5;
const cache = new Map();

/** -> { texture, aspect } for a string (cached). */
export function getTextTexture(str) {
  str = String(str).toUpperCase().slice(0, 14);
  let e = cache.get(str);
  if (e) return e;
  const L = str.length;
  const gw = (6 * L - 1) * K, gh = 7 * K, W = gw + PAD * 2, H = gh + PAD * 2;
  const mask = new Float32Array(W * H);
  for (let c = 0; c < L; c++) {
    const rows = G[str[c]] || G['?'];
    for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (rows[y][x] === '#') {
      for (let dy = 0; dy < K; dy++) for (let dx = 0; dx < K; dx++) mask[(PAD + y * K + dy) * W + PAD + c * 6 * K + x * K + dx] = 1;
    }
  }
  const blur = (src, r) => {
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0, n = 0;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H) { n++; continue; }
        s += src[yy * W + xx]; n++;
      }
      out[y * W + x] = s / n;
    }
    return out;
  };
  const glyph = blur(mask, 1);
  const dil = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let m = 0;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      if (i * i + j * j > 11) continue;
      const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      if (mask[yy * W + xx] > m) m = mask[yy * W + xx];
    }
    dil[y * W + x] = m;
  }
  const outline = blur(dil, 1);
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = y * W + x, o = ((H - 1 - y) * W + x) * 4;
    const g = Math.min(1, glyph[s] * 1.6), a = Math.max(g, Math.min(1, outline[s] * 1.4));
    const grad = 0.8 + 0.2 * (1 - y / H);
    const v = 0.08 + (grad - 0.08) * g;
    data[o] = data[o + 1] = data[o + 2] = Math.round(v * 255); data[o + 3] = Math.round(a * 255);
  }
  const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = true;
  texture.needsUpdate = true;
  e = { texture, aspect: W / H };
  cache.set(str, e);
  return e;
}
