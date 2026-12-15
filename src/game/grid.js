// Walkability grid + A* pathfinding. World x,z map directly to cells: cell (i, j)
// covers x in [i, i+1), z in [j, j+1) (CELL_SIZE = 1).

export function distToRect(x, z, r) {
  const dx = Math.max(r.x0 - x, 0, x - (r.x0 + r.w)), dz = Math.max(r.z0 - z, 0, z - (r.z0 + r.d));
  return Math.hypot(dx, dz);
}

export class Grid {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.blocked = new Uint8Array(w * h);      // 1 = static obstacle
    this.owner = new Array(w * h).fill(null);  // entity occupying the cell
  }
  inside(i, j) { return i >= 0 && j >= 0 && i < this.w && j < this.h; }
  idx(i, j) { return j * this.w + i; }
  isBlocked(i, j) { return !this.inside(i, j) || this.blocked[this.idx(i, j)] === 1; }
  walkableAt(x, z) { return !this.isBlocked(Math.floor(x), Math.floor(z)); }
  entityAt(x, z) { const i = Math.floor(x), j = Math.floor(z); return this.inside(i, j) ? this.owner[this.idx(i, j)] : null; }

  occupy(x0, z0, w, d, ent) {
    for (let j = z0; j < z0 + d; j++) for (let i = x0; i < x0 + w; i++) {
      if (!this.inside(i, j)) continue;
      const k = this.idx(i, j); this.blocked[k] = 1; this.owner[k] = ent;
    }
  }
  release(x0, z0, w, d) {
    for (let j = z0; j < z0 + d; j++) for (let i = x0; i < x0 + w; i++) {
      if (!this.inside(i, j)) continue;
      const k = this.idx(i, j); this.blocked[k] = 0; this.owner[k] = null;
    }
  }
  areaFree(x0, z0, w, d) {
    for (let j = z0; j < z0 + d; j++) for (let i = x0; i < x0 + w; i++) if (this.isBlocked(i, j)) return false;
    return true;
  }

  // Line of sight across walkable cells (for path smoothing).
  lineClear(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const steps = Math.ceil(len / 0.3);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const x = ax + dx * t, z = az + dz * t;
      // check a little sideways too, so paths keep clear of corners
      if (!this.walkableAt(x, z) || !this.walkableAt(x + 0.3, z + 0.3) || !this.walkableAt(x - 0.3, z - 0.3)
        || !this.walkableAt(x + 0.3, z - 0.3) || !this.walkableAt(x - 0.3, z + 0.3)) return false;
    }
    return true;
  }

  nearestWalkable(x, z, maxR = 12) {
    const ci = Math.floor(x), cj = Math.floor(z);
    if (!this.isBlocked(ci, cj)) return [ci, cj];
    let best = null, bestD = Infinity;
    for (let r = 1; r <= maxR; r++) {
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || this.isBlocked(i, j)) continue;
        const d = (i + 0.5 - x) ** 2 + (j + 0.5 - z) ** 2;
        if (d < bestD) { bestD = d; best = [i, j]; }
      }
      if (best) return best;
    }
    return null;
  }

  // A* from world (sx,sz) to world (gx,gz). If `rect` {x0,z0,w,d} is given the
  // goal is any walkable cell adjacent to that rectangle (buildings, mines, trees).
  // Returns an array of world points [x, z] (smoothed), or null.
  findPath(sx, sz, gx, gz, rect = null, maxNodes = 9000) {
    let start = this.nearestWalkable(sx, sz, 4);
    if (!start) return null;
    let goal = null;
    if (!rect) {
      goal = this.nearestWalkable(gx, gz, 16);
      if (!goal) return null;
    }
    const W = this.w;
    const si = start[0], sj = start[1];
    const isGoal = rect
      ? (i, j) => i >= rect.x0 - 1 && i <= rect.x0 + rect.w && j >= rect.z0 - 1 && j <= rect.z0 + rect.d
      : (i, j) => i === goal[0] && j === goal[1];
    const hx = rect ? rect.x0 + rect.w / 2 : goal[0] + 0.5;
    const hz = rect ? rect.z0 + rect.d / 2 : goal[1] + 0.5;
    const hr = rect ? Math.max(rect.w, rect.d) / 2 : 0;
    const H = (i, j) => Math.max(0, Math.hypot(i + 0.5 - hx, j + 0.5 - hz) - hr);

    const g = new Map(); const came = new Map();
    const heap = new MinHeap();
    const sk = sj * W + si;
    g.set(sk, 0); heap.push(sk, H(si, sj));
    let bestK = sk, bestH = H(si, sj);
    let found = -1, n = 0;
    const closed = new Set();
    while (heap.size && n++ < maxNodes) {
      const k = heap.pop();
      if (closed.has(k)) continue;
      closed.add(k);
      const i = k % W, j = (k - i) / W;
      if (isGoal(i, j)) { found = k; break; }
      const h = H(i, j);
      if (h < bestH) { bestH = h; bestK = k; }
      const gk = g.get(k);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (this.isBlocked(ni, nj)) continue;
        if (di && dj && (this.isBlocked(i + di, j) || this.isBlocked(i, j + dj))) continue;
        const nk = nj * W + ni;
        if (closed.has(nk)) continue;
        const ng = gk + (di && dj ? 1.4142 : 1);
        if (ng < (g.get(nk) ?? Infinity)) {
          g.set(nk, ng); came.set(nk, k); heap.push(nk, ng + H(ni, nj));
        }
      }
    }
    const end = found >= 0 ? found : bestK;
    const cells = [];
    for (let k = end; k !== undefined; k = came.get(k)) cells.push(k);
    cells.reverse();
    const pts = cells.map((k) => { const i = k % W; return [i + 0.5, (k - i) / W + 0.5]; });
    if (!rect && found >= 0) pts[pts.length - 1] = this.walkableAt(gx, gz) ? [gx, gz] : pts[pts.length - 1];
    // string pulling
    const out = [];
    let anchor = [sx, sz];
    let idx = 0;
    while (idx < pts.length - 1) {
      let far = idx + 1;
      for (let t = pts.length - 1; t > idx + 1; t--) if (this.lineClear(anchor[0], anchor[1], pts[t][0], pts[t][1])) { far = t; break; }
      out.push(pts[far]); anchor = pts[far]; idx = far;
    }
    if (!out.length) out.push(pts[pts.length - 1]);
    return out;
  }
}

class MinHeap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(key, pri) {
    const k = this.k, p = this.p; let i = k.length; k.push(key); p.push(pri);
    while (i > 0) { const par = (i - 1) >> 1; if (p[par] <= p[i]) break;[k[i], k[par]] = [k[par], k[i]];[p[i], p[par]] = [p[par], p[i]]; i = par; }
  }
  pop() {
    const k = this.k, p = this.p; const top = k[0]; const lk = k.pop(), lp = p.pop();
    if (k.length) {
      k[0] = lk; p[0] = lp; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < k.length && p[l] < p[m]) m = l; if (r < k.length && p[r] < p[m]) m = r;
        if (m === i) break;[k[i], k[m]] = [k[m], k[i]];[p[i], p[m]] = [p[m], p[i]]; i = m;
      }
    }
    return top;
  }
}
