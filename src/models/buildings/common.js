// Shared building surfaces. S() = tinted shared base material (colour in vertex colours -> few draw calls),
// M() = unique material (emissive glows, gems).
import { PALETTES, registerNightGlow } from '../../art/index.js';
import { M, S } from './detail.js';

const PH = PALETTES.human, PO = PALETTES.orc, PU = PALETTES.undead;
const stone = (c) => S(c, 'stone', { repeat: 1 }), roofStone = (c) => S(c, 'stone', { repeat: 2 }), wood = (c) => S(c, 'wood', { repeat: 1.5 });
const metal = (c) => S(c, 'metal', { roughness: 0.4, metalness: 0.5 }), bark = (c) => S(c, 'bark', { repeat: 1.5 }), leather = (c) => S(c, 'leather', { repeat: 1.5 });
const bone = (c) => S(c, 'bone', { repeat: 1 }), dirt = (c) => S(c, 'dirt', { repeat: 1 }), matte = (c) => S(c, 'matte', { repeat: 2 }), dark = (c) => S(c, 'matte', { repeat: 2 });
const glow = (c) => M(c, 'glow', { emissive: 1.25 });

export const H = {
  stone: stone(PH.stone), stoneD: stone(0xb4aea0), stoneL: stone(0xf2eee2), white: stone(0xf6f4ee),
  plaster: matte(0xf4e8c6), beam: wood(0x70441f), wood: wood(PH.wood), woodD: wood(0x5e3b1c), door: wood(0x4a2c18),
  thatchA: S(0xf0c850, 'fur', { repeat: 2 }), thatchB: S(0xccaa44, 'fur', { repeat: 2 }),
  slate: roofStone(PH.roof), slateD: roofStone(0x1f55b0), thatch: S(0xf0c850, 'fur', { repeat: 2 }), thatchD: S(0xc89828, 'fur', { repeat: 2 }),
  gold: metal(PH.accent), iron: metal(0x4c4c58), steel: metal(PH.metal), dark: dark(0x1a1426),
  dirt: dirt(0x9a6a38), soil: dirt(0x6a4528), crop: S(0x6fc02e, 'grass', { repeat: 1 }), wheat: S(0xe8c030, 'grass', { repeat: 1 }),
  glow: M(0xffc866, 'matte', { emissive: { color: 0xffb040, intensity: 1.1 }, textured: false, roughness: 0.4 }),
  blueGlow: glow(0x7ac0ff), crystal: M(0x8ad0ff, 'glow', { emissive: 1.4 }),
};
export const O = {
  log: bark(0x8a5528), logD: bark(0x5a3418), logL: wood(0xb07838), plank: wood(0x8a6034),
  hide: leather(0xd8b070), hideR: leather(PO.primary), hideD: leather(0xa87a46), roof: S(0xc4562a, 'cloth', { repeat: 2 }), footing: S(0x7a7468, 'stone', { repeat: 1 }), drum: leather(0xe8d8b0),
  bone: bone(PO.tusk), boneY: bone(PO.accent), iron: metal(0x6a6670), rust: metal(0x8a4a28), dark: dark(0x1c1410),
  dirt: dirt(0xb07838), sand: dirt(0xe0b870), stone: S(PO.stone, 'rock', { repeat: 1 }), rope: S(0xc8a060, 'cloth', { repeat: 3 }),
  blue: glow(0x60b8ff), fire: glow(0xff8a20), fireHot: glow(0xffe090),
};
export const U = {
  obs: stone(0x5a5478), obsD: stone(0x453c70), obsL: stone(0x8a84b4), roof: roofStone(0x5a28a8), roofD: roofStone(PU.roof),
  purple: S(PU.cloth, 'cloth', { repeat: 2 }), bone: bone(PU.skin), boneD: bone(PU.boneDark), dark: dark(0x140c20),
  iron: metal(0x4a4658), rust: metal(0x7a4a30), ground: dirt(0x3a2a52), soil: dirt(0x4a3a30), wood: wood(0x4a3a52),
  green: glow(0x5dffa8), purpleG: glow(0xb060ff), runeG: M(0x7a30d0, 'glow', { emissive: 0.8 }), gem: M(0x5dffa8, 'glow', { emissive: 1.4 }),
};

// Night glow (art director, Phase 8): windows, lanterns and braziers brighten after dusk. `day` is each material's
// current emissiveIntensity, so the daytime look is unchanged. Always-on eyes and magic glows are NOT registered.
registerNightGlow(H.glow, { night: 2.3 });
registerNightGlow(H.blueGlow, { night: 2.2 });
registerNightGlow(O.fire, { night: 2.6 });
registerNightGlow(O.fireHot, { night: 2.6 });
registerNightGlow(O.blue, { night: 2.2 });
registerNightGlow(U.green, { night: 2.0 });
registerNightGlow(U.purpleG, { night: 2.0 });
registerNightGlow(U.gem, { night: 2.2 });
