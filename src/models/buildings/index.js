import * as THREE from 'three';
import { getMat, teamMat } from '../materials.js';
import * as G from '../geo.js';
import { buildHuman } from './human.js';
import { buildOrc } from './orc.js';
import { buildUndead } from './undead.js';

export function buildBuilding(id, tc, visual) {
  const root = new THREE.Group();
  root.name = id;
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const b = visual.faction === 'human' ? buildHuman : visual.faction === 'orc' ? buildOrc : buildUndead;
  const info = b(id, tc, body);
  const [fw, fd] = visual.footprint;
  body.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = info.height > 3; } });

  // dirt foot ring so the building never blends into the grass (kept inside the footprint)
  G.put(root, G.box(fw - 0.06, 0.05, fd - 0.06, 'b'), getMat(0xb07838), 0, 0, 0, null, null, false).receiveShadow = true;

  // construction site: ground patch + corner poles, shown while t < 1
  const site = new THREE.Group(); site.name = 'site'; root.add(site);
  const ww = fw - 0.3, dd = fd - 0.3;
  G.put(site, G.box(ww, 0.12, dd, 'b'), getMat(0x5a4632), 0, 0, 0, null, null, false).receiveShadow = true;
  const wood = getMat(0x8a6a3a);
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    G.put(site, G.box(0.12, info.height * 0.55, 0.12, 'b'), wood, x * ww * 0.5, 0.1, z * dd * 0.5);
    G.put(site, G.box(0.04, 0.04, dd, 'c'), wood, x * ww * 0.5, info.height * 0.3, 0).rotation.y = 0;
  }
  G.put(site, G.box(ww, 0.14, 0.05), teamMat(tc), 0, info.height * 0.5, dd * 0.5, null, null, false);

  root.userData = { footprint: [fw, fd], height: info.height, buildingTypeId: id };
  root.userData.setProgress = (t) => {
    t = Math.max(0, Math.min(1, t));
    root.userData.progress = t;
    body.visible = t > 0.02;
    body.scale.set(1, Math.max(0.05, 0.12 + 0.88 * t), 1);
    site.visible = t < 1;
  };
  root.userData.setProgress(1);
  return root;
}
