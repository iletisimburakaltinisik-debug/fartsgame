// Scene dressing: lights, terrain mesh and instanced static props (trees, rocks).
import * as THREE from 'three';
import { simplifyGeometry } from './lod.js';
import { makePropVisual } from './assets.js';
import { getArt } from './art.js';

export function createLights(scene) {
  scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x4a5a38, 0.85));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera; c.left = -34; c.right = 34; c.top = 34; c.bottom = -34; c.near = 1; c.far = 160;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  return sun;
}

// Fallback palette when src/art is missing (same shape as TERRAIN from the art director).
const FALLBACK_TERRAIN = {
  levels: [
    { grass: 0x3d7a2c, grassAlt: 0x2f6a24, cliff: 0x6b5340, rim: 0x8cae58 },
    { grass: 0x5e9434, grassAlt: 0x4c8230, cliff: 0x76583e, rim: 0xb0c868 },
    { grass: 0x8aa23c, grassAlt: 0x788f36, cliff: 0x86603e, rim: 0xd8dc88 },
  ],
  dirt: 0x9a7240, cliffDark: 0x3f2a28, ramp: 0xb88a4a, forestFloor: 0x2a6a22, heightTint: 0.1,
};
const col = (v) => new THREE.Color(v);

// Writes vertex colours (map.colors) and minimap colours (map.cellColor) from the terrain palette.
export function paintTerrain(map, T = FALLBACK_TERRAIN) {
  const W = map.W, H = map.H, S = W + 1, t = map.terrain, vh = t.vh;
  const colors = new Float32Array(S * (H + 1) * 3);
  const lv = (T.levels || FALLBACK_TERRAIN.levels).map((l) => ({ grass: col(l.grass), alt: col(l.grassAlt), cliff: col(l.cliff), rim: col(l.rim) }));
  const dirt = col(T.dirt), dark = col(T.cliffDark || 0x3f2a28), rampC = col(T.ramp || T.dirt), forest = col(T.forestFloor || 0x2a6a22);
  const tint = T.heightTint ?? 0.1;
  const tmp = new THREE.Color(), tmp2 = new THREE.Color();
  const rampVert = new Float32Array(S * (H + 1));
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (t.ramp[j * W + i]) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) rampVert[(j + b) * S + i + a] += 0.25;
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const k = j * S + i, h = vh[k];
    let mx = h, mn = h;
    for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a > W || b > H) continue; const v = vh[b * S + a]; if (v > mx) mx = v; if (v < mn) mn = v; }
    const level = Math.max(0, Math.min(2, Math.round(h / 2)));
    const L = lv[level], hh = Math.max(0, Math.min(2, h / 2));
    const lo = lv[Math.floor(hh)], hi = lv[Math.min(2, Math.ceil(hh))], f = hh - Math.floor(hh);
    // base grass: blend of the two bands, noisy
    tmp.copy(lo.grass).lerp(hi.grass, f).lerp(L.alt, map.nA[k] * 0.7).offsetHSL(0, 0, (map.nB[k] - 0.5) * 0.08 + h * tint * 0.04);
    // dirt around bases / mines, dark forest floor
    { const s0 = Math.min(1, map.dirtAmt[k] / 0.45); const sm = s0 * s0 * (3 - 2 * s0); map.dirtSoft = map.dirtSoft || new Float32Array(S * (H + 1)); map.dirtSoft[k] = sm * 0.45 * (0.6 + 0.8 * map.nA[k]); }
    tmp.lerp(dirt, map.dirtSoft[k]);
    tmp.lerp(forest, map.treeDark[k] * (1 - map.dirtSoft[k]));
    if (rampVert[k] > 0) { const rv = rampVert[k] * rampVert[k] * (3 - 2 * rampVert[k]); tmp.lerp(rampC, rv * (0.4 + 0.3 * map.nB[k])); }
    colors[k * 3] = tmp.r; colors[k * 3 + 1] = tmp.g; colors[k * 3 + 2] = tmp.b;
  }
  if (map.postPaint) map.postPaint(map, colors, T);   // arena: roads, base yards, river bed
  map.colors = colors;
  // minimap: band colour per cell, dark rock for cliffs
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, q = k * 3;
    let c;
    if (t.cliff[k]) c = tmp.copy(dark);
    else {
      const o = (j * S + i) * 3;
      c = tmp.setRGB(colors[o], colors[o + 1], colors[o + 2]);
      if (t.ramp[k]) c.lerp(rampC, 0.5);
      c.multiplyScalar(0.8 + 0.12 * t.level[k]);
    }
    map.cellColor[q] = Math.min(255, c.r * 255); map.cellColor[q + 1] = Math.min(255, c.g * 255); map.cellColor[q + 2] = Math.min(255, c.b * 255);
  }
}

// Terrain: two meshes (grass ground / rock cliffs), smooth analytic normals, UVs in world metres so the art
// module's tileable textures (grass / rock + normal + roughness maps) tint through the vertex colours.
// Falls back to plain vertex-coloured Lambert when src/art is missing.
const TEX_M = 6;   // metres per texture tile
export function createTerrain(scene, map, T, fog, art) {
  paintTerrain(map, T);
  const W = map.W, H = map.H, S = W + 1, vh = map.terrain.vh;
  const SUB = 8;
  const lvc = (T?.levels || FALLBACK_TERRAIN.levels).map((l) => ({ cliff: col(l.cliff), rim: col(l.rim) }));
  const rockGrey = col(0x7a6858), rimC = col(0x9a8a78), darkC = col(T?.cliffDark || 0x3f2a28), cc = new THREE.Color();
  const G = { pos: [], nor: [], col: [], uv: [] }, R = { pos: [], nor: [], col: [], uv: [] };
  // smooth ground normal at a vertex from central differences (steps larger than a cliff are ignored)
  const hv = (i, j, h0) => { const v = vh[Math.max(0, Math.min(H, j)) * S + Math.max(0, Math.min(W, i))]; return Math.abs(v - h0) > 1.2 ? h0 : v; };
  const nrm = (i, j) => { const h0 = vh[j * S + i], dx = (hv(i + 1, j, h0) - hv(i - 1, j, h0)) / 2, dz = (hv(i, j + 1, h0) - hv(i, j - 1, h0)) / 2, L = Math.hypot(dx, 1, dz); return [-dx / L, 1 / L, -dz / L]; };
  const put = (i, j) => {
    const k = j * S + i, n = nrm(i, j);
    G.pos.push(i, vh[k], j); G.nor.push(n[0], n[1], n[2]); G.col.push(map.colors[k * 3], map.colors[k * 3 + 1], map.colors[k * 3 + 2]); G.uv.push(i / TEX_M, j / TEX_M);
  };
  // wall texture: one repeat per 4 m, u runs along the wall axis (x for walls facing z, z for walls facing x), v = height
  const CM = 4;
  let alongX = true;
  const putC = (x, y, z, c, n) => { R.pos.push(x, y, z); R.nor.push(n[0], n[1], n[2]); R.col.push(c.r, c.g, c.b); R.uv.push((alongX ? x : z) / CM, y / CM); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = vh[j * S + i], b = vh[j * S + i + 1], c = vh[(j + 1) * S + i], d = vh[(j + 1) * S + i + 1];
    if (map.terrain.cliff[j * W + i]) {
      const mx = Math.max(a, b, c, d), mn = Math.min(a, b, c, d), L = lvc[Math.min(2, Math.max(0, Math.round(mx / 2)))];
      alongX = Math.abs((b + d) - (a + c)) < Math.abs((c + d) - (a + b));
      const hAt = (u, v) => a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
      const colAt = (u, v) => {
        const h = hAt(u, v), t = (h - mn) / Math.max(0.01, mx - mn);
        cc.copy(L.cliff).lerp(rockGrey, 0.4).multiplyScalar(0.8 + 0.2 * t);
        if (t < 0.12) cc.lerp(darkC, 0.25 * (1 - t / 0.12));
        const r = Math.max(0, Math.min(1, (h - (mx - 0.4)) / 0.15));
        if (r > 0) cc.lerp(rimC, 0.7 * r);
        return cc;
      };
      const v = (u, w) => {
        const dx = (b - a) + (a - b - c + d) * w, dz = (c - a) + (a - b - c + d) * u, Ln = Math.hypot(dx, 1, dz);
        putC(i + u, hAt(u, w), j + w, colAt(u, w), [-dx / Ln, 1 / Ln, -dz / Ln]);
      };
      for (let q = 0; q < SUB; q++) for (let p = 0; p < SUB; p++) {
        const u0 = p / SUB, u1 = (p + 1) / SUB, w0 = q / SUB, w1 = (q + 1) / SUB;
        v(u0, w0); v(u0, w1); v(u1, w0); v(u1, w0); v(u0, w1); v(u1, w1);
      }
      continue;
    }
    // split along the diagonal that best follows the surface
    if (Math.abs(a - d) <= Math.abs(b - c)) { put(i, j); put(i, j + 1); put(i + 1, j); put(i + 1, j); put(i, j + 1); put(i + 1, j + 1); }
    else { put(i, j); put(i, j + 1); put(i + 1, j + 1); put(i, j); put(i + 1, j + 1); put(i + 1, j); }
  }
  // materials: art textures (tinted by vertex colours) or plain Lambert
  const mk = (kind, rep) => {
    let m = null;
    try {
      const base = art?.makeMaterial?.(0xffffff, kind, { repeat: rep, roughness: 0.95 });
      if (base) { m = base.clone(); m.vertexColors = true; m.flatShading = false; }
    } catch (e) { console.warn('[art] terrain material failed', e); }
    if (!m) m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.userData = { ...m.userData, shared: false };
    fog?.applyTo(m);
    return m;
  };
  const build = (B, mat) => {
    if (!B.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
  };
  const mesh = build(G, mk('grass', 1));
  build(R, mk('rock', 1));
  // outer skirt
  // skirt: the playfield grass material in the edge colour of level 0, so the map border does not turn flat dark green
  const sm = mk('grass', 1), L0 = (T?.levels || FALLBACK_TERRAIN.levels)[0];
  sm.vertexColors = false; sm.color.copy(col(L0.grass)).lerp(col(L0.grassAlt), 0.35).multiplyScalar(1.05);
  const sg = new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2);
  const suv = sg.attributes.uv, spos = sg.attributes.position;
  for (let q = 0; q < suv.count; q++) suv.setXY(q, (spos.getX(q) + W / 2) / TEX_M, (spos.getZ(q) + H / 2) / TEX_M);
  const skirt = new THREE.Mesh(sg, sm);
  skirt.position.set(W / 2, map.arena ? -1.5 : -0.05, H / 2);   // arena: sits below the river bed skirt.receiveShadow = true; scene.add(skirt);
  return mesh;
}

const TILE = 14;
// Instanced forest / rocks. Each variant's template model is flattened into
// one InstancedMesh per sub-mesh, so a thousand trees cost a handful of draws.
export class StaticProps {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.groups = new Map(); this.tiles = []; this.farCache = new Map(); this.lodOn = true; // key -> {meshes:[{inst, count}], ...}
    this.build('tree', world.treeList, 6, (t) => t.variant);
    this.build('rock', world.rocks.map((r) => ({ x: r.i + 0.5, z: r.j + 0.5, seed: r.seed, variant: r.seed % 3, rock: true })), 3, (t) => t.variant);
    world.treeVis = this;
  }
  build(kind, items, variants, variantOf) {
    const byVar = Array.from({ length: variants }, () => []);
    for (const it of items) byVar[variantOf(it)].push(it);
    const dummy = new THREE.Object3D(), tint = new THREE.Color(), white = new THREE.Color(1, 1, 1);
    byVar.forEach((list, v) => {
      if (!list.length) return;
      const tpl = makePropVisual(kind, v * 17 + 3);
      tpl.position.set(0, 0, 0); tpl.rotation.set(0, 0, 0); tpl.scale.set(1, 1, 1); tpl.updateMatrixWorld(true);
      const meshes = [];
      tpl.traverse((o) => { if (o.isMesh) meshes.push(o); });
      // leaf-like (green) sub-meshes get a per-instance tint from TERRAIN.treeLeaf
      const leaf = kind === 'tree' ? (getArt()?.TERRAIN?.treeLeaf || null) : null;
      const LEAF_VALUE = 0.62, GLB_LIFT = 0.4, GLB_BLEND = 0.55;   // jewel-green canopy: max channel 0.62 instead of neon 1.0 (tune 0.55-0.7)
      const leafCols = leaf ? leaf.map((c) => { const k = new THREE.Color(c); const m = Math.max(k.r, k.g, k.b) || 1; return k.multiplyScalar(LEAF_VALUE / m); }) : null;
      const isGlb = !!tpl.userData.glb;
      const glbTint = new THREE.Color(), lift = (t, a, bl) => Math.min(5, Math.pow(Math.max(0.05, t * GLB_LIFT * (bl > 0.8 ? 1.7 : 1)) / a, bl));
      // spatial tiles: each tile gets its own InstancedMeshes with a real bounding sphere, so off-screen forest is frustum-culled
      const tiles = new Map();
      for (const it of list) { const key = Math.floor(it.x / TILE) + ',' + Math.floor(it.z / TILE); if (!tiles.has(key)) tiles.set(key, []); tiles.get(key).push(it); }
      for (const tl of tiles.values()) {
      const tileInsts = [];
      const insts = meshes.map((m) => {
        const inst = new THREE.InstancedMesh(m.geometry, this.world.fog?.enabled ? this.world.fog.applyTo(m.material.clone()) : m.material, tl.length);
        inst.castShadow = true; inst.receiveShadow = false; inst.frustumCulled = false;   // enabled per tile below
        // leaf sub-meshes: modeler flag (userData.leaf), or fallback when the material/vertex colour is green
        // (the leaf material is white, so the green test also averages the vertex colours)
        const mc = m.material.color, vc = m.geometry.attributes.color;
        let vr = 0, vg = 0, vb = 0;
        if (vc) { for (let i = 0; i < vc.count; i++) { vr += vc.getX(i); vg += vc.getY(i); vb += vc.getZ(i); } }
        const isGreen = (r, g, b) => g > r * 1.05 && g >= b;
        const greenMat = !!(mc && isGreen(mc.r, mc.g, mc.b)) || (vc && isGreen(vr, vg, vb));
        inst.userData.tint = !!(leafCols && (m.userData.leaf || greenMat));
        if (vc && vc.count) inst.userData.avg = [Math.max(vr / vc.count, 0.01), Math.max(vg / vc.count, 0.01), Math.max(vb / vc.count, 0.01)];
        if (inst.userData.tint) {   // leaves: big flat clumps, no fur-like texture detail
          if (inst.material === m.material) inst.material = m.material.clone();
          const lm = inst.material; lm.map = null; lm.normalMap = null; lm.bumpMap = null; lm.roughnessMap = null; if ('roughness' in lm) lm.roughness = 0.8; lm.needsUpdate = true;
        }
        this.scene.add(inst); tileInsts.push(inst);
        return { inst, local: m.matrixWorld.clone() };
      });
      const m4 = new THREE.Matrix4();
      tl.forEach((it, k) => {
        const s = 0.85 + ((it.seed || k) % 7) * 0.05, ry = ((it.seed || k) * 2.399) % (Math.PI * 2);
        dummy.position.set(it.x, this.world.heightAt(it.x, it.z), it.z); dummy.rotation.set(0, ry, 0); dummy.scale.set(s, s * (0.9 + ((it.seed || 0) % 5) * 0.04), s); dummy.updateMatrix();
        for (const { inst, local } of insts) { m4.multiplyMatrices(dummy.matrix, local); inst.setMatrixAt(k, m4); }
        if (leafCols) {
          const base = leafCols[(it.seed || k) % leafCols.length], j = 0.92 + (((it.seed || k) * 7) % 17) / 100;
          tint.copy(base).multiplyScalar(j);
          for (const { inst } of insts) {
            if (!inst.userData.tint) continue;
            if (isGlb && inst.userData.avg) {
              // GLB canopies carry baked (dark, linear) leaf colour: lift it towards the palette colour instead of multiplying it down
              const a = inst.userData.avg;
              const bl = Math.max(a[0], a[1], a[2]) < 0.15 ? 0.92 : GLB_BLEND;   // dark conifers get lifted almost fully, bright broadleaf only nudged
              glbTint.setRGB(lift(base.r, a[0], bl), lift(base.g, a[1], bl), lift(base.b, a[2], bl)).multiplyScalar(j);
              inst.setColorAt(k, glbTint);
            } else inst.setColorAt(k, tint);
          }
        }
        it.instIdx = k; it.instGroup = insts;
      });
      for (const { inst } of insts) { inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true; }
      for (const inst of tileInsts) { inst.frustumCulled = true; inst.computeBoundingSphere(); }
      if (kind === 'tree') {   // far LOD twin (clustered, ~10 % of the triangles, no shadow casting); toggled per tile by distance in update()
        const far = [];
        for (const e of insts) {
          const src = e.inst, tc = src.geometry.index ? src.geometry.index.count / 3 : src.geometry.attributes.position.count / 3;
          let fg = this.farCache.get(src.geometry.uuid);
          if (!fg) { fg = simplifyGeometry(src.geometry, Math.max(40, Math.round(tc * 0.1))); this.farCache.set(src.geometry.uuid, fg); }
          const f = new THREE.InstancedMesh(fg, src.material, tl.length);
          f.instanceMatrix.array.set(src.instanceMatrix.array); if (src.instanceColor) { f.instanceColor = src.instanceColor.clone(); }
          f.castShadow = false; f.receiveShadow = false; f.visible = false; f.computeBoundingSphere(); this.scene.add(f); far.push(f); e.far = f;
        }
        let cx = 0, cz = 0; for (const it of tl) { cx += it.x; cz += it.z; }
        this.tiles.push({ x: cx / tl.length, z: cz / tl.length, near: tileInsts, far, isFar: false });
      }
      }
    });
  }
  remove(t) {
    if (!t.instGroup) return;
    const z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { inst, far } of t.instGroup) { inst.setMatrixAt(t.instIdx, z); inst.instanceMatrix.needsUpdate = true; if (far) { far.setMatrixAt(t.instIdx, z); far.instanceMatrix.needsUpdate = true; } }
  }
  /** swap tiles beyond `r` metres of (x, z) to the far LOD (camera target distance); returns triangle-free stats for the debug overlay */
  update(x, z, r) {
    const hyst = 3;
    for (const t of this.tiles) {
      const d = Math.hypot(t.x - x, t.z - z), far = this.lodOn && (t.isFar ? d > r - hyst : d > r + hyst);
      if (far === t.isFar) continue;
      t.isFar = far;
      for (const m of t.near) m.visible = !far;
      for (const m of t.far) m.visible = far;
    }
  }
}
