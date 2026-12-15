// Scene dressing: lights, terrain mesh and instanced static props (trees, rocks).
import * as THREE from 'three';
import { makePropVisual } from './assets.js';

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

export function createTerrain(scene, map) {
  const W = map.W, H = map.H;
  const pos = new Float32Array((W + 1) * (H + 1) * 3);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const o = (j * (W + 1) + i) * 3; pos[o] = i; pos[o + 1] = 0; pos[o + 2] = j; }
  const idx = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, b = a + 1, c = a + W + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(map.colors, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true; scene.add(mesh);
  // outer skirt
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1f3318 }));
  skirt.position.set(W / 2, -0.05, H / 2); skirt.receiveShadow = true; scene.add(skirt);
  return mesh;
}

// Instanced forest / rocks. Each variant's template model is flattened into
// one InstancedMesh per sub-mesh, so a thousand trees cost a handful of draws.
export class StaticProps {
  constructor(scene, world) {
    this.scene = scene; this.groups = new Map(); // key -> {meshes:[{inst, count}], ...}
    this.build('tree', world.treeList, 6, (t) => t.variant);
    this.build('rock', world.rocks.map((r) => ({ x: r.i + 0.5, z: r.j + 0.5, seed: r.seed, variant: r.seed % 3, rock: true })), 3, (t) => t.variant);
    world.treeVis = this;
  }
  build(kind, items, variants, variantOf) {
    const byVar = Array.from({ length: variants }, () => []);
    for (const it of items) byVar[variantOf(it)].push(it);
    const dummy = new THREE.Object3D();
    byVar.forEach((list, v) => {
      if (!list.length) return;
      const tpl = makePropVisual(kind, v * 17 + 3);
      tpl.position.set(0, 0, 0); tpl.rotation.set(0, 0, 0); tpl.scale.set(1, 1, 1); tpl.updateMatrixWorld(true);
      const meshes = [];
      tpl.traverse((o) => { if (o.isMesh) meshes.push(o); });
      const insts = meshes.map((m) => {
        const inst = new THREE.InstancedMesh(m.geometry, m.material, list.length);
        inst.castShadow = true; inst.receiveShadow = false; inst.frustumCulled = false;
        this.scene.add(inst);
        return { inst, local: m.matrixWorld.clone() };
      });
      const m4 = new THREE.Matrix4();
      list.forEach((it, k) => {
        const s = 0.85 + ((it.seed || k) % 7) * 0.05, ry = ((it.seed || k) * 2.399) % (Math.PI * 2);
        dummy.position.set(it.x, 0, it.z); dummy.rotation.set(0, ry, 0); dummy.scale.set(s, s * (0.9 + ((it.seed || 0) % 5) * 0.04), s); dummy.updateMatrix();
        for (const { inst, local } of insts) { m4.multiplyMatrices(dummy.matrix, local); inst.setMatrixAt(k, m4); }
        it.instIdx = k; it.instGroup = insts;
      });
      for (const { inst } of insts) inst.instanceMatrix.needsUpdate = true;
    });
  }
  remove(t) {
    if (!t.instGroup) return;
    const z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { inst } of t.instGroup) { inst.setMatrixAt(t.instIdx, z); inst.instanceMatrix.needsUpdate = true; }
  }
}
