// Terrain elevation: 3 height levels (2 m apart), ramps and cliffs. Pure data (Node-safe).
// Cells are 1x1; vertex grid is (W+1)x(H+1). Upper cells are flat: a vertex takes the
// highest level of the cells touching it, so the cliff band is the lower cell next to a
// plateau. Ramps override vertex heights linearly along one axis.
export const LEVEL_H = 2;          // metres per level
export const CLIFF_DIFF = 1.0;     // corner height spread above which a cell is a cliff

// Ramps for the "base 0" half (bottom-left); mirrored 180 degrees for the other half.
// i0,j0 = first cell, ni,nj = size in cells, axis = direction of slope, hiFirst = high end at i0/j0.
const RAMPS = [
  { i0: 32, j0: 91, ni: 5, nj: 4, axis: 'x', hiFirst: true, hi: 2, lo: 1 },   // plateau -> shelf (east)
  { i0: 30, j0: 59, ni: 4, nj: 5, axis: 'z', hiFirst: false, hi: 1, lo: 0 },  // shelf -> valley (north)
  { i0: 46, j0: 84, ni: 5, nj: 4, axis: 'x', hiFirst: true, hi: 1, lo: 0 },   // shelf -> valley (east)
  { i0: 44, j0: 54, ni: 5, nj: 4, axis: 'x', hiFirst: false, hi: 1, lo: 0 },  // central hill (west side; mirrored = east side)
];

export function generateTerrain(W, H) {
  const level = new Uint8Array(W * H);
  const inMap = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
  const raise = (fn, lv) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (fn(i, j)) level[j * W + i] = Math.max(level[j * W + i], lv); };
  const half = (fn) => (i, j) => fn(i, j) || fn(W - 1 - i, H - 1 - j);
  // shelf (level 1) and plateau (level 2) in the bottom-left corner, with a bevelled inner corner
  const shelf = (i, j) => i < 46 && j >= 64 && !(i > 36 && j < 74 && Math.hypot(i - 36, j - 74) > 10);
  const plateau = (i, j) => i < 32 && j >= 76 && !(i > 22 && j < 86 && Math.hypot(i - 22, j - 86) > 10);
  raise(half(shelf), 1); raise(half(plateau), 2);
  // central hill (level 1)
  raise((i, j) => Math.hypot(i + 0.5 - W / 2, j + 0.5 - H / 2) < 7.2, 1);

  const vh = new Float32Array((W + 1) * (H + 1));
  for (let vj = 0; vj <= H; vj++) for (let vi = 0; vi <= W; vi++) {
    let m = 0;
    for (const [di, dj] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (inMap(vi + di, vj + dj)) m = Math.max(m, level[(vj + dj) * W + vi + di]);
    vh[vj * (W + 1) + vi] = m * LEVEL_H;
  }
  const ramps = [];
  for (const r of RAMPS) {
    ramps.push(r);
    ramps.push({ ...r, i0: W - r.i0 - r.ni, j0: H - r.j0 - r.nj, hiFirst: !r.hiFirst });
  }
  const ramp = new Uint8Array(W * H), rampNear = new Uint8Array(W * H);
  for (const r of ramps) {
    const n = r.axis === 'x' ? r.ni : r.nj;
    for (let vj = r.j0; vj <= r.j0 + r.nj; vj++) for (let vi = r.i0; vi <= r.i0 + r.ni; vi++) {
      let t = r.axis === 'x' ? (vi - r.i0) / n : (vj - r.j0) / n;
      if (!r.hiFirst) t = 1 - t;               // t = 0 at the high end
      vh[vj * (W + 1) + vi] = (r.hi + (r.lo - r.hi) * t) * LEVEL_H;
    }
    for (let j = r.j0; j < r.j0 + r.nj; j++) for (let i = r.i0; i < r.i0 + r.ni; i++) ramp[j * W + i] = 1;
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!ramp[j * W + i]) continue;
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) if (inMap(i + di, j + dj)) rampNear[(j + dj) * W + i + di] = 1;
  }
  // classify cells
  const cliff = new Uint8Array(W * H), flat = new Uint8Array(W * H), cellLevel = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = vh[j * (W + 1) + i], b = vh[j * (W + 1) + i + 1], c = vh[(j + 1) * (W + 1) + i], d = vh[(j + 1) * (W + 1) + i + 1];
    const mn = Math.min(a, b, c, d), mx = Math.max(a, b, c, d), k = j * W + i;
    cellLevel[k] = Math.round(((a + b + c + d) / 4) / LEVEL_H);
    if (!ramp[k] && mx - mn > CLIFF_DIFF) cliff[k] = 1;
    else if (!ramp[k] && mx - mn < 0.01 && !rampNear[k]) flat[k] = 1;
  }
  return { level: cellLevel, vh, cliff, ramp, flat, ramps };
}

// Bilinear height at world (x,z).
export function sampleHeight(vh, W, H, x, z) {
  x = Math.min(W - 1e-4, Math.max(0, x)); z = Math.min(H - 1e-4, Math.max(0, z));
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, S = W + 1;
  const a = vh[j * S + i], b = vh[j * S + i + 1], c = vh[(j + 1) * S + i], d = vh[(j + 1) * S + i + 1];
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
