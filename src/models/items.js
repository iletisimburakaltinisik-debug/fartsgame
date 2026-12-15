// Ground pickup models for ITEM_VISUALS (~0.4-0.6 m, base on y = 0, emissive glint in the item colour).
import * as THREE from 'three';
import { ITEM_VISUALS } from '../contracts.js';
import { getMat, glowMat, shade, makeMaterial } from './materials.js';
import * as G from './geo.js';

const gold = getMat(0xffc83a, { metalness: 0.65, roughness: 0.3, emissive: 0x8a5a00, emissiveIntensity: 0.35 });
const white = makeMaterial(0xf8f4ea, 'matte');

function bottle(g, col) {
  const liquid = glowMat(col, 0.9, { roughness: 0.3 });
  G.put(g, G.sphere(0.17, 8, 6), liquid, 0, 0.17, 0, null, [1, 1.0, 1]);
  G.put(g, G.cyl(0.07, 0.09, 0.16, 6, 'b'), getMat(shade(col, 0.9), { emissive: col, emissiveIntensity: 0.5, roughness: 0.3 }), 0, 0.3, 0);
  G.put(g, G.cyl(0.085, 0.085, 0.04, 6), gold, 0, 0.47, 0);
  G.put(g, G.cyl(0.06, 0.07, 0.07, 6, 'b'), getMat(0x9a6a3a), 0, 0.47, 0);   // cork
  G.put(g, G.box(0.04, 0.12, 0.03), white, -0.09, 0.2, 0.13, [0, 0.4, 0.2]);   // highlight
  G.put(g, G.torus(0.14, 0.02, 4, 10), gold, 0, 0.22, 0, [Math.PI / 2, 0, 0]);   // gold band
}

function ring(g, col) {
  const t = G.torus(0.16, 0.055, 6, 12);
  G.put(g, t, gold, 0, 0.2, 0, [0.15, 0, 0]);
  G.put(g, G.ico(0.07, 0), glowMat(0xff2a3a, 1.8), 0, 0.38, 0.0, [0.4, 0.4, 0]);
  G.put(g, G.box(0.1, 0.05, 0.1), gold, 0, 0.34, 0, [0, 0.8, 0]);
  G.put(g, G.cyl(0.18, 0.2, 0.06, 8, 'b'), getMat(0x7a2a1a), 0, 0, 0);          // little cushion
}

function boot(g, x, ang, col) {
  const b = new THREE.Group(); b.position.set(x, 0, 0); b.rotation.y = ang; g.add(b);
  const m = makeMaterial(col, 'matte');
  G.put(b, G.box(0.17, 0.12, 0.34, 'b'), m, 0, 0, 0.05);                         // foot
  G.put(b, G.box(0.15, 0.3, 0.17, 'b'), m, 0, 0.1, -0.05);                       // shaft
  G.put(b, G.box(0.17, 0.05, 0.19), gold, 0, 0.38, -0.05);                       // cuff
  G.put(b, G.box(0.17, 0.04, 0.36, 'b'), getMat(0x1c6a50), 0, 0, 0.05);          // sole
  for (const sx of [1, -1]) {                                                    // wings
    for (let i = 0; i < 3; i++) G.put(b, G.box(0.02, 0.05, 0.2 - i * 0.04, 'b'), white, sx * 0.11, 0.2 + i * 0.045, -0.12 - (0.2 - i * 0.04) * 0.4 + 0.1, [0, 0, sx * (0.5 + i * 0.12)]).position.x = sx * (0.14 + i * 0.03);
  }
}
function boots(g, col) { boot(g, 0.14, 0.15, col); boot(g, -0.14, -0.15, col); }

function amulet(g, col) {
  G.put(g, G.torus(0.2, 0.014, 4, 14), gold, 0, 0.02, 0, [Math.PI / 2, 0, 0], [1, 1.2, 1]);   // chain loop
  G.put(g, G.box(0.16, 0.06, 0.16), gold, 0, 0.1, 0.14, [0, 0.8, 0]);
  G.put(g, G.ico(0.11, 0), glowMat(col, 1.5), 0, 0.22, 0.14, null, [1, 1.3, 0.8]);
  G.put(g, G.ico(0.2, 1), glowMat(col, 0.8, { opacity: 0.18 }), 0, 0.22, 0.14, null, null, false);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; G.put(g, G.cone(0.025, 0.07, 4, 'b'), gold, Math.sin(a) * 0.12, 0.2, 0.14 + Math.cos(a) * 0.12, [Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2]); }
}

function tome(g, col) {
  const cover = makeMaterial(0x7a2a2a, 'matte');
  G.put(g, G.box(0.36, 0.16, 0.46, 'b'), cover, 0, 0, 0);
  G.put(g, G.box(0.31, 0.12, 0.42, 'b'), glowMat(0xfff6c0, 0.5), 0.03, 0.02, 0.0);                 // pages
  G.put(g, G.box(0.05, 0.17, 0.47, 'b'), shade(0x7a2a2a, 0.8) && getMat(0x5a1a1a), -0.17, 0, 0);    // spine
  for (const z of [0.2, -0.2]) G.put(g, G.box(0.06, 0.18, 0.06, 'b'), gold, 0.16, -0.005, z * 1.1);
  G.put(g, G.box(0.37, 0.03, 0.12), gold, 0, 0.165, 0.0);
  G.put(g, G.ico(0.07, 0), glowMat(col, 2.0), 0, 0.2, 0, null, [1, 0.7, 1]);                       // glowing gem on the cover
  G.put(g, G.torus(0.13, 0.012, 4, 12), glowMat(col, 1.4), 0, 0.17, 0, [Math.PI / 2, 0, 0]);
  G.put(g, G.ico(0.28, 1), glowMat(col, 0.8, { opacity: 0.14 }), 0, 0.15, 0, null, [1, 0.6, 1], false);
}

function blade(g, col) {
  const s = new THREE.Group(); g.add(s);
  G.put(s, G.cyl(0.03, 0.03, 0.16, 5, 'b'), getMat(0x3a2418), 0, -0.14, 0);
  G.put(s, G.sphere(0.045, 5, 4), gold, 0, -0.15, 0);
  G.put(s, G.box(0.28, 0.05, 0.07), gold, 0, 0.02, 0);
  G.put(s, G.box(0.1, 0.42, 0.03, 'b'), getMat(0xd0d4e0, { metalness: 0.6, roughness: 0.3 }), 0, 0.04, 0);
  G.put(s, G.pyramid(0.1, 0.12, 0.03), getMat(0xd0d4e0, { metalness: 0.6, roughness: 0.3 }), 0, 0.46, 0);
  G.put(s, G.box(0.115, 0.43, 0.02, 'b'), glowMat(col, 1.5, { opacity: 0.9 }), 0, 0.04, 0).scale.set(1, 1, 0.9);
  G.put(s, G.box(0.03, 0.4, 0.045, 'b'), glowMat(0xffe0a0, 2.0), 0, 0.05, 0);
  s.rotation.set(0, 0.5, 1.15);        // leaning, resting on the guard tip
}

function scroll(g, col) {
  const parch = makeMaterial(col, 'cloth');
  const r = new THREE.Group(); r.position.y = 0.11; g.add(r);
  G.put(r, G.cyl(0.11, 0.11, 0.44, 8), parch, 0, 0, 0, [0, 0, Math.PI / 2]);
  G.put(r, G.cyl(0.05, 0.05, 0.5, 6), getMat(0x9a6a3a), 0, 0, 0, [0, 0, Math.PI / 2]);
  for (const sx of [1, -1]) G.put(r, G.cyl(0.075, 0.075, 0.02, 8), getMat(0xb08850), sx * 0.255, 0, 0, [0, 0, Math.PI / 2]);
  G.put(r, G.cyl(0.115, 0.115, 0.07, 8), makeMaterial(0xff2a3a, 'matte'), 0, 0, 0, [0, 0, Math.PI / 2]);      // ribbon
  G.put(r, G.cyl(0.06, 0.06, 0.04, 8), glowMat(0xd02030, 0.9), 0, 0.1, 0.0, [0, 0, 0]);                           // wax seal
  G.put(r, G.box(0.02, 0.1, 0.05), makeMaterial(0xff2a3a, 'matte'), 0.0, 0.0, 0.13, [0.3, 0, 0]);
}

const BUILDERS = { potion_heal: bottle, potion_mana: bottle, ring_might: ring, boots_haste: boots, amulet_ward: amulet, tome_wisdom: tome, blade_ember: blade, scroll_return: scroll };

export function buildItem(itemId) {
  const v = ITEM_VISUALS[itemId];
  const fn = BUILDERS[itemId];
  if (!v || !fn) throw new Error(`buildItemModel: unknown item "${itemId}"`);
  const root = new THREE.Group();
  root.name = itemId;
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  fn(body, v.color);
  // rest the body on y = 0
  const box = new THREE.Box3().setFromObject(body);
  if (box.min.y !== 0 && Number.isFinite(box.min.y)) body.position.y -= box.min.y;
  // pickup glow: flat ring + disc on the ground, and a small star glint floating above
  const ringM = new THREE.Mesh(G.ring(0.3, 0.38, 20), getMat(v.color, { emissive: v.color, emissiveIntensity: 1.3, opacity: 0.55, roughness: 1 }));
  const disc = new THREE.Mesh(G.disc(0.3, 20), getMat(v.color, { emissive: v.color, emissiveIntensity: 0.8, opacity: 0.18, roughness: 1 }));
  for (const m of [ringM, disc]) { m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.castShadow = false; root.add(m); }
  const top = box.max.y - box.min.y;
  const glint = new THREE.Group(); glint.position.y = top + 0.18; glint.name = 'glint'; root.add(glint);
  const gm = glowMat(v.color, 2.2, { opacity: 0.95 });
  for (const rz of [0, Math.PI / 2]) G.put(glint, G.box(0.16, 0.025, 0.025), gm, 0, 0, 0, [0, 0, rz], null, false);
  G.put(glint, G.ico(0.03, 0), glowMat(0xffffff, 2.5), 0, 0, 0, null, null, false);
  root.userData = { itemId, height: top + 0.3, footprint: [1, 1] };
  return root;
}
