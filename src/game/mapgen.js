import { generateTerrain } from './terrain.js';
// Deterministic map generator: bases, mines, forests, rocks and terrain colours.
export const MAP_W = 112, MAP_H = 112;

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(i, j, seed) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function valueNoise(x, z, seed) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j, seed), b = hash2(i + 1, j, seed), c = hash2(i, j + 1, seed), d = hash2(i + 1, j + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// Map is point-symmetric (180 degrees) so both sides are fair.
export function generateMap(seed = 1) {
  const rng = mulberry32(seed * 7919 + 13);
  const W = MAP_W, H = MAP_H;
  const mirror = (gx, gz, w = 1, d = 1) => [W - gx - w, H - gz - d];

  const bases = [
    { hall: { gx: 15, gz: 93 }, mine: { gx: 22, gz: 86 }, workerDir: [1, -1] },
  ];
  { const [hx, hz] = mirror(15, 93, 5, 5), [mx, mz] = mirror(22, 86, 3, 3); bases.push({ hall: { gx: hx, gz: hz }, mine: { gx: mx, gz: mz }, workerDir: [-1, 1] }); }
  const mines = [];
  for (const b of bases) mines.push({ ...b.mine });
  { const m = { gx: 30, gz: 48 }; mines.push(m); const [a, b] = mirror(30, 48, 3, 3); mines.push({ gx: a, gz: b }); }

  // forest cluster centres (mirrored)
  const clusters = [[27, 104, 5], [10, 81, 5], [41, 76, 5]];
  for (let k = 0; k < 7; k++) clusters.push([10 + rng() * 92, 10 + rng() * 92, 4 + rng() * 4]);
  const all = [];
  for (const c of clusters) { all.push(c); all.push([W - c[0], H - c[1], c[2]]); }

  const terrain = generateTerrain(W, H);
  // neutral creep camps (point-symmetric): guard the contested mines, the NW/SE corners and the north/south middle
  const camps = [];
  const campDefs = [
    { x: 36.5, z: 53.5, units: ['neutral_golem', 'neutral_bandit', 'neutral_bandit'], name: 'Mine camp' },
    { x: 14.5, z: 17.5, units: ['neutral_ogre', 'neutral_golem', 'neutral_bandit'], name: 'Corner camp' },
    { x: 56.5, z: 93.5, units: ['neutral_ogre', 'neutral_bandit', 'neutral_bandit'], name: 'Roadside camp' },
  ];
  for (const c of campDefs) {
    for (const [x, z] of [[c.x, c.z], [W - c.x, H - c.z]]) {
      // snap to the nearest flat cell
      let best = [x, z], bd = Infinity;
      for (let j = Math.floor(z) - 6; j <= Math.floor(z) + 6; j++) for (let i = Math.floor(x) - 6; i <= Math.floor(x) + 6; i++) {
        if (i < 4 || j < 4 || i >= W - 4 || j >= H - 4) continue;
        let ok = true;
        for (let dj = -2; dj <= 2 && ok; dj++) for (let di = -2; di <= 2; di++) if (!terrain.flat[(j + dj) * W + i + di]) { ok = false; break; }
        if (ok) { const d = Math.hypot(i + 0.5 - x, j + 0.5 - z); if (d < bd) { bd = d; best = [i + 0.5, j + 0.5]; } }
      }
      camps.push({ id: camps.length, x: best[0], z: best[1], units: c.units.slice(), name: c.name });
    }
  }
  const clearZones = [];
  for (const b of bases) clearZones.push({ x: b.hall.gx + 2.5, z: b.hall.gz + 2.5, r: 10 });
  const nearMine = (i, j) => mines.some((m) => i >= m.gx - 2 && i < m.gx + 5 && j >= m.gz - 2 && j < m.gz + 5);
  const inClear = (i, j) => clearZones.some((c) => Math.hypot(i + 0.5 - c.x, j + 0.5 - c.z) < c.r) || camps.some((c) => Math.hypot(i + 0.5 - c.x, j + 0.5 - c.z) < 5.5);

  const taken = new Uint8Array(W * H);
  const trees = [], rocks = [];
  const addTree = (i, j) => {
    if (i < 0 || j < 0 || i >= W || j >= H || taken[j * W + i] || !terrain.flat[j * W + i]) return;
    if (inClear(i, j) || nearMine(i, j)) return;
    taken[j * W + i] = 1; trees.push({ i, j, variant: Math.floor(rng() * 6), seed: Math.floor(rng() * 1000) });
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const edge = Math.min(i, j, W - 1 - i, H - 1 - j);
    if (edge === 0) addTree(i, j);
    else if (edge === 1 && hash2(i, j, seed) < 0.75) addTree(i, j);
    else if (edge === 2 && hash2(i, j, seed + 5) < 0.85) addTree(i, j);
    else if (edge === 3 && hash2(i, j, seed + 7) < 0.6) addTree(i, j);
    else if (edge === 4 && hash2(i, j, seed + 8) < 0.3) addTree(i, j);
    let dens = 0;
    for (const [cx, cz, r] of all) {
      const d = Math.hypot(i - cx, j - cz);
      if (d < r * 1.3) dens = Math.max(dens, 1 - d / (r * 1.3));
    }
    if (dens > 0.12 && hash2(i, j, seed + 11) < Math.min(0.9, dens * 1.3) && valueNoise(i * 0.35, j * 0.35, seed) > 0.3) addTree(i, j);
  }
  // rocks (mirrored)
  for (let k = 0; k < 22; k++) {
    const i = 6 + Math.floor(rng() * (W - 12)), j = 6 + Math.floor(rng() * (H - 12));
    for (const [a, b] of [[i, j], [W - 1 - i, H - 1 - j]]) {
      if (taken[b * W + a] || !terrain.flat[b * W + a] || inClear(a, b) || nearMine(a, b)) continue;
      taken[b * W + a] = 2; rocks.push({ i: a, j: b, seed: Math.floor(rng() * 1000) });
    }
  }

  // per-vertex colour ingredients (painted in scenery.paintTerrain using the art palette)
  const V = (W + 1) * (H + 1);
  const nA = new Float32Array(V), nB = new Float32Array(V), dirtAmt = new Float32Array(V), treeDark = new Float32Array(V);
  for (const t of trees) for (let dj = 0; dj <= 1; dj++) for (let di = 0; di <= 1; di++) treeDark[(t.j + dj) * (W + 1) + t.i + di] += 0.35;
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const k = j * (W + 1) + i;
    nA[k] = valueNoise(i * 0.12, j * 0.12, seed + 3) * 0.6 + valueNoise(i * 0.45, j * 0.45, seed + 9) * 0.4;
    nB[k] = hash2(i, j, seed + 21);
    let dd = 0;
    for (const z of clearZones) dd = Math.max(dd, 1 - Math.max(0, Math.hypot(i - z.x, j - z.z) - 4) / 6);
    for (const m of mines) dd = Math.max(dd, 0.9 - Math.max(0, Math.hypot(i - m.gx - 1.5, j - m.gz - 1.5) - 2.5) / 3);
    for (const c of camps) dd = Math.max(dd, 0.8 - Math.max(0, Math.hypot(i - c.x, j - c.z) - 2) / 3);
    dirtAmt[k] = Math.max(0, Math.min(1, dd)) * 0.45;
    treeDark[k] = Math.min(1, treeDark[k]) * 0.7;
  }
  return { seed, W, H, bases, mines, camps, trees, rocks, terrain, nA, nB, dirtAmt, treeDark, colors: null, cellColor: new Uint8Array(W * H * 3) };
}
