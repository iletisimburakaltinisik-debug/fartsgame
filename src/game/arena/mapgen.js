// Arena map generator (Node-safe, deterministic). Square 112x112 map, 3 lanes between the
// bottom-left and top-right bases, a diagonal river with shallow fords, jungle camps on
// high-ground patches. Returns the same shape as the RTS generateMap() plus an `arena` block.
import { mulberry32, valueNoise, MAP_W, MAP_H } from '../mapgen.js';
import { LEVEL_H, CLIFF_DIFF } from '../terrain.js';
import { TOWER_FRACTIONS } from './data.js';

export const WATER_Y = -0.22;
const hash2 = (i, j, seed) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const W = MAP_W, H = MAP_H;
export const mirrorPt = ([x, z]) => [W - x, H - z];

// lane polylines for team 0 (bottom-left) towards team 1 (top-right)
export const LANE_TOP = [[13, 90], [14, 76], [14, 56], [14, 38], [17, 24], [26, 16], [40, 14], [58, 14], [76, 14], [90, 16]];
export const LANE_MID = [[24, 88], [40, 72], [56, 56], [72, 40], [88, 24]];
export const LANE_BOT = LANE_TOP.map(mirrorPt).reverse();
export const LANES = { top: LANE_TOP, mid: LANE_MID, bot: LANE_BOT };

export function polyLength(p) { let L = 0; for (let k = 1; k < p.length; k++) L += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); return L; }
// point at fraction f (0..1) along the polyline, plus its unit direction
export function pointAt(p, f) {
  const total = polyLength(p); let s = Math.max(0, Math.min(1, f)) * total;
  for (let k = 1; k < p.length; k++) {
    const dx = p[k][0] - p[k - 1][0], dz = p[k][1] - p[k - 1][1], L = Math.hypot(dx, dz);
    if (s <= L || k === p.length - 1) { const t = Math.min(1, s / L); return { x: p[k - 1][0] + dx * t, z: p[k - 1][1] + dz * t, dx: dx / L, dz: dz / L }; }
    s -= L;
  }
  return { x: p[0][0], z: p[0][1], dx: 1, dz: 0 };
}
export function distToPoly(p, x, z) {
  let best = Infinity;
  for (let k = 1; k < p.length; k++) {
    const ax = p[k - 1][0], az = p[k - 1][1], bx = p[k][0], bz = p[k][1], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}
// progress (0..1) of the point on the polyline nearest to (x,z)
export function progressOn(p, x, z) {
  let best = Infinity, bs = 0, acc = 0; const total = polyLength(p);
  for (let k = 1; k < p.length; k++) {
    const ax = p[k - 1][0], az = p[k - 1][1], bx = p[k][0], bz = p[k][1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (L * L)));
    const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (d < best) { best = d; bs = acc + L * t; }
    acc += L;
  }
  return bs / total;
}

// team-0 half; the other half is the 180-degree mirror
const PLATEAUS = [[24, 56, 10, 10], [60, 80, 10, 10]];                // i0, j0, w, d  (level 1 = 2 m)
const RAMPS = [
  { i0: 34, j0: 59, ni: 4, nj: 4, axis: 'x', hiFirst: true, hi: 1, lo: 0 },   // east side of the first patch
  { i0: 63, j0: 76, ni: 4, nj: 4, axis: 'z', hiFirst: false, hi: 1, lo: 0 },  // north side of the second patch
];
// river along x = z, with fords (axial positions) of half length
const RIVER = { from: 26, to: 86, hw: 2.2, bank: 3.2, depth: 1.3, fords: [{ t: 40, hl: 2.6 }, { t: 56, hl: 5.5 }, { t: 72, hl: 2.6 }] };

function riverCarve(vi, vj) {
  const t = (vi + vj) / 2, v = Math.abs(vi - vj) / Math.SQRT2;
  const ax = smooth(RIVER.from, RIVER.from + 8, t) * smooth(RIVER.to, RIVER.to - 8, t);
  if (ax <= 0) return 0;
  const prof = 1 - smooth(RIVER.hw, RIVER.hw + RIVER.bank, v);
  if (prof <= 0) return 0;
  let ford = 0;
  for (const f of RIVER.fords) ford = Math.max(ford, 1 - smooth(f.hl, f.hl + 3, Math.abs(t - f.t)));
  return -RIVER.depth * ax * prof * ((1 - ford) + ford * 0.34);
}

function buildTerrain() {
  const level = new Uint8Array(W * H);
  const inMap = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
  for (const [i0, j0, w, d] of PLATEAUS) for (const [a, b] of [[i0, j0], [W - i0 - w, H - j0 - d]])
    for (let j = b; j < b + d; j++) for (let i = a; i < a + w; i++) level[j * W + i] = 1;
  const vh = new Float32Array((W + 1) * (H + 1));
  for (let vj = 0; vj <= H; vj++) for (let vi = 0; vi <= W; vi++) {
    let m = 0;
    for (const [di, dj] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (inMap(vi + di, vj + dj)) m = Math.max(m, level[(vj + dj) * W + vi + di]);
    vh[vj * (W + 1) + vi] = m * LEVEL_H;
  }
  const ramps = [];
  for (const r of RAMPS) { ramps.push(r); ramps.push({ ...r, i0: W - r.i0 - r.ni, j0: H - r.j0 - r.nj, hiFirst: !r.hiFirst }); }
  const ramp = new Uint8Array(W * H), rampNear = new Uint8Array(W * H);
  for (const r of ramps) {
    const n = r.axis === 'x' ? r.ni : r.nj;
    for (let vj = r.j0; vj <= r.j0 + r.nj; vj++) for (let vi = r.i0; vi <= r.i0 + r.ni; vi++) {
      let t = r.axis === 'x' ? (vi - r.i0) / n : (vj - r.j0) / n;
      if (!r.hiFirst) t = 1 - t;
      vh[vj * (W + 1) + vi] = (r.hi + (r.lo - r.hi) * t) * LEVEL_H;
    }
    for (let j = r.j0; j < r.j0 + r.nj; j++) for (let i = r.i0; i < r.i0 + r.ni; i++) ramp[j * W + i] = 1;
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!ramp[j * W + i]) continue;
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) if (inMap(i + di, j + dj)) rampNear[(j + dj) * W + i + di] = 1;
  }
  // river
  for (let vj = 0; vj <= H; vj++) for (let vi = 0; vi <= W; vi++) { const c = riverCarve(vi, vj); if (c) vh[vj * (W + 1) + vi] += c; }
  const cliff = new Uint8Array(W * H), flat = new Uint8Array(W * H), cellLevel = new Uint8Array(W * H), water = new Uint8Array(W * H), deep = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = vh[j * (W + 1) + i], b = vh[j * (W + 1) + i + 1], c = vh[(j + 1) * (W + 1) + i], d = vh[(j + 1) * (W + 1) + i + 1];
    const mn = Math.min(a, b, c, d), mx = Math.max(a, b, c, d), k = j * W + i;
    cellLevel[k] = Math.max(0, Math.round(((a + b + c + d) / 4) / LEVEL_H));
    if (!ramp[k] && mx - mn > CLIFF_DIFF) cliff[k] = 1;
    else if (!ramp[k] && mx - mn < 0.01 && !rampNear[k]) flat[k] = 1;
    if (mn < WATER_Y) water[k] = 1;
    if ((a + b + c + d) / 4 < -0.62) deep[k] = 1;
  }
  return { level: cellLevel, vh, cliff, ramp, flat, ramps, water, deep };
}

export function generateArenaMap(seed = 1) {
  const rng = mulberry32(seed * 7919 + 101);
  const terrain = buildTerrain();

  // ---- structures (team 0 side, mirrored for team 1) ----
  const rect = (gx, gz, w, d) => ({ gx, gz, w, d, x: gx + w / 2, z: gz + d / 2 });
  const mrect = (r) => rect(W - r.gx - r.w, H - r.gz - r.d, r.w, r.d);
  const base0 = { core: rect(7, 99, 6, 6), coreTowers: [rect(14, 94, 2, 2), rect(15, 104, 2, 2)], fountain: rect(22, 100, 5, 5), shop: rect(6, 87, 3, 3) };
  const base1 = { core: mrect(base0.core), coreTowers: base0.coreTowers.map(mrect), fountain: mrect(base0.fountain), shop: mrect(base0.shop) };
  const bases = [base0, base1];
  const spawnCenter = [{ x: 17, z: 96 }, { x: W - 17, z: H - 96 }];

  // lane towers: tiers 1..3 per lane, fractions measured from the owner's base
  const towers = [];
  for (const [lane, poly] of Object.entries(LANES)) {
    for (const team of [0, 1]) for (const tier of [1, 2, 3]) {
      const f = team === 0 ? TOWER_FRACTIONS[tier] : 1 - TOWER_FRACTIONS[tier];
      const p = pointAt(poly, f), off = team === 0 ? 3.2 : -3.2;   // lateral offset: off the road, mirrored for symmetry
      const gx = Math.round(p.x - p.dz * off - 1), gz = Math.round(p.z + p.dx * off - 1);
      towers.push({ team, lane, tier, gx, gz, w: 2, d: 2, x: gx + 1, z: gz + 1 });
    }
  }

  // ---- neutral camps ----
  const campDefs = [
    { x: 29, z: 61, units: ['neutral_golem', 'neutral_bandit', 'neutral_bandit'], name: 'Highland camp' },
    { x: 26, z: 38, units: ['neutral_ogre', 'neutral_bandit'], name: 'Thicket camp' },
    { x: 65, z: 85, units: ['neutral_ogre', 'neutral_ogre'], name: 'Ridge camp' },
  ];
  const camps = [];
  for (const c of campDefs) {
    for (const [x, z] of [[c.x, c.z], [W - c.x, H - c.z]]) {
      let best = [x, z], bd = Infinity;
      for (let j = Math.floor(z) - 6; j <= Math.floor(z) + 6; j++) for (let i = Math.floor(x) - 6; i <= Math.floor(x) + 6; i++) {
        if (i < 4 || j < 4 || i >= W - 4 || j >= H - 4) continue;
        let ok = true;
        for (let dj = -2; dj <= 2 && ok; dj++) for (let di = -2; di <= 2; di++) if (!terrain.flat[(j + dj) * W + i + di]) { ok = false; break; }
        if (ok) { const d = Math.hypot(i + 0.5 - x, j + 0.5 - z); if (d < bd) { bd = d; best = [i + 0.5, j + 0.5]; } }
      }
      camps.push({ id: camps.length, x: best[0], z: best[1], units: c.units.slice(), name: c.name, team: x === c.x ? 0 : 1 });
    }
  }

  // ---- distance fields ----
  const laneD = new Float32Array((W + 1) * (H + 1)).fill(99);
  const polys = Object.values(LANES);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { let d = 99; for (const p of polys) d = Math.min(d, distToPoly(p, i, j)); laneD[j * (W + 1) + i] = d; }
  const yardD = (x, z) => Math.min(Math.hypot(x - spawnCenter[0].x, z - spawnCenter[0].z), Math.hypot(x - spawnCenter[1].x, z - spawnCenter[1].z));
  const nearCamp = (x, z, r) => camps.some((c) => Math.hypot(x - c.x, z - c.z) < r);

  // ---- trees & rocks ----
  const taken = new Uint8Array(W * H);
  const trees = [], rocks = [];
  const addTree = (i, j) => {
    if (i < 0 || j < 0 || i >= W || j >= H || taken[j * W + i] || !terrain.flat[j * W + i] || terrain.water[j * W + i]) return;
    const x = i + 0.5, z = j + 0.5;
    if (laneD[j * (W + 1) + i] < 4.6 || yardD(x, z) < 17 || nearCamp(x, z, 5.5)) return;
    for (const bs of bases) { for (const r of [bs.core, bs.fountain, bs.shop, ...bs.coreTowers]) if (x > r.gx - 2 && x < r.gx + r.w + 2 && z > r.gz - 2 && z < r.gz + r.d + 2) return; }
    for (const t of towers) if (Math.abs(x - t.x) < 4 && Math.abs(z - t.z) < 4) return;
    taken[j * W + i] = 1; trees.push({ i, j, variant: Math.floor(rng() * 6), seed: Math.floor(rng() * 1000) });
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const edge = Math.min(i, j, W - 1 - i, H - 1 - j);
    if (edge === 0) addTree(i, j);
    else if (edge === 1 && hash2(i, j, seed) < 0.75) addTree(i, j);
    else if (edge === 2 && hash2(i, j, seed + 5) < 0.85) addTree(i, j);
    else if (edge === 3 && hash2(i, j, seed + 7) < 0.6) addTree(i, j);
    else if (edge === 4 && hash2(i, j, seed + 8) < 0.3) addTree(i, j);
    else {
      const ld = laneD[j * (W + 1) + i];
      const n = valueNoise(i * 0.11, j * 0.11, seed + 3) * 0.6 + valueNoise(i * 0.37, j * 0.37, seed + 9) * 0.4;
      if (ld > 5 && ld < 9 && hash2(i, j, seed + 13) < 0.35 && n > 0.35) addTree(i, j);             // flanks that shape the lanes
      else if (ld >= 9 && n > 0.46 && hash2(i, j, seed + 11) < 0.78) addTree(i, j);                // jungle
    }
  }
  for (let k = 0; k < 18; k++) {
    const i = 8 + Math.floor(rng() * (W - 16)), j = 8 + Math.floor(rng() * (H - 16));
    for (const [a, b] of [[i, j], [W - 1 - i, H - 1 - j]]) {
      if (taken[b * W + a] || !terrain.flat[b * W + a] || terrain.water[b * W + a] || laneD[b * (W + 1) + a] < 6 || yardD(a + 0.5, b + 0.5) < 17 || nearCamp(a + 0.5, b + 0.5, 5.5)) continue;
      taken[b * W + a] = 2; rocks.push({ i: a, j: b, seed: Math.floor(rng() * 1000) });
    }
  }

  // ---- colour ingredients ----
  const V = (W + 1) * (H + 1);
  const nA = new Float32Array(V), nB = new Float32Array(V), dirtAmt = new Float32Array(V), treeDark = new Float32Array(V), roadAmt = new Float32Array(V);
  for (const t of trees) for (let dj = 0; dj <= 1; dj++) for (let di = 0; di <= 1; di++) treeDark[(t.j + dj) * (W + 1) + t.i + di] += 0.35;
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const k = j * (W + 1) + i;
    nA[k] = valueNoise(i * 0.12, j * 0.12, seed + 3) * 0.6 + valueNoise(i * 0.45, j * 0.45, seed + 9) * 0.4;
    nB[k] = hash2(i, j, seed + 21);
    const yd = yardD(i, j);
    const road = 1 - smooth(2.3, 4.0, laneD[k] + (nB[k] - 0.5) * 0.9);
    const yard = 1 - smooth(11, 17, yd + (nB[k] - 0.5) * 2);
    roadAmt[k] = Math.max(road, yard * 0.9);
    let dd = 0;
    for (const c of camps) dd = Math.max(dd, 0.8 - Math.max(0, Math.hypot(i - c.x, j - c.z) - 2) / 3);
    dirtAmt[k] = Math.max(0, Math.min(1, dd)) * 0.45;
    treeDark[k] = Math.min(1, treeDark[k]) * 0.7;
  }
  const blockedCells = [];
  for (let k = 0; k < W * H; k++) if (terrain.deep[k]) blockedCells.push(k);

  const map = { seed, W, H, arena: true, bases: [], mines: [], camps, trees, rocks, terrain, nA, nB, dirtAmt, treeDark, colors: null, cellColor: new Uint8Array(W * H * 3), blockedCells, roadAmt };
  map.arenaInfo = { bases, towers, lanes: LANES, spawnCenter, river: RIVER };
  // painted after the standard palette pass: dirt roads, base yards, river bed
  map.postPaint = (m, colors, T) => {
    const dirtHex = T?.dirt ?? 0x9a7240, roadC = [((dirtHex >> 16) & 255) / 255, ((dirtHex >> 8) & 255) / 255, (dirtHex & 255) / 255];
    for (let k = 0; k < V; k++) {
      const h = m.terrain.vh[k], ra = m.roadAmt[k];
      let r = colors[k * 3], g = colors[k * 3 + 1], b = colors[k * 3 + 2];
      if (ra > 0.001) {
        const f = ra * 0.92, v = 0.9 + 0.2 * m.nB[k];
        r += (roadC[0] * v - r) * f; g += (roadC[1] * v - g) * f; b += (roadC[2] * v - b) * f;
      }
      if (h < -0.05) {      // river bed: sand at the banks, deep teal in the middle
        const d = Math.min(1, -h / 1.1);
        const f = Math.min(1, 0.35 + d * 0.65);
        r += (0.28 - 0.1 * d - r) * f; g += (0.46 - 0.04 * d - g) * f; b += (0.46 + 0.04 * d - b) * f;
      }
      colors[k * 3] = r; colors[k * 3 + 1] = g; colors[k * 3 + 2] = b;
    }
  };
  return map;
}
