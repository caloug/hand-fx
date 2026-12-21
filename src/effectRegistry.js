// Single source of truth for effects, categories and presets. Add an effect = add it to EFFECTS.
import * as heart from './effects/heartExplosion.js';
import * as fireworks from './effects/fireworks.js';
import * as rain from './effects/rain.js';
import * as laser from './effects/laserBurst.js';
import * as golden from './effects/goldenCelebration.js';
import * as kame from './effects/kamehameha.js';
import * as fire from './effects/fireHands.js';
import * as ice from './effects/iceHands.js';
import * as lightning from './effects/lightningHands.js';
import * as hole from './effects/blackHole.js';
import * as portal from './effects/portal.js';
import * as draw from './effects/magicDrawing.js';
import * as fingerLaser from './effects/fingerLasers.js';
import * as trails from './effects/handTrails.js';
import * as skel from './effects/skeletonHands.js';
import * as clap from './effects/clapExplosion.js';
import * as glitch from './effects/glitchTransition.js';
import * as cheek from './effects/cheekPinch.js';
import * as stars from './effects/starDust.js';
import * as vanish from './effects/vanish.js';
import * as viewer from './effects/modelViewer.js';
import * as flower from './effects/flowerBloom.js';

const reg = (mod, Cls) => ({ ...mod.def, create: (api, def, s) => new Cls(api, def, s) });

export const EFFECTS = [
  reg(vanish, vanish.Vanish), // first: it repaints the picture, everything else draws on top of the empty room
  reg(heart, heart.HeartExplosion), reg(fireworks, fireworks.Fireworks), reg(rain, rain.Rainstorm),
  reg(laser, laser.LaserBurst), reg(golden, golden.GoldenCelebration),
  reg(clap, clap.ClapExplosion), reg(kame, kame.Kamehameha), reg(fire, fire.FireHands),
  reg(ice, ice.IceHands), reg(lightning, lightning.LightningHands), reg(hole, hole.BlackHole),
  reg(portal, portal.Portal), reg(draw, draw.MagicDrawing), reg(fingerLaser, fingerLaser.FingerLasers),
  reg(viewer, viewer.ModelViewer), reg(trails, trails.HandTrails), reg(skel, skel.SkeletonHands), reg(stars, stars.StarDust), reg(flower, flower.FlowerBloom), reg(glitch, glitch.Glitch), reg(cheek, cheek.CheekPinch),
];
// Glitch is a post effect and Cheek Pinch rewrites the picture: they sit last in registry order on purpose.
export const EFFECT_BY_ID = Object.fromEntries(EFFECTS.map((d) => [d.id, d]));

export const CATEGORIES = ['Trending', 'Reactions', 'Magic', 'Energy', 'Drawing', 'Funny', 'Experimental'];

export function effectsIn(cat) {
  if (cat === 'Trending') return EFFECTS.filter((e) => e.tags?.includes('Trending'));
  return EFFECTS.filter((e) => e.category === cat);
}

export const PRESETS = [
  { id: 'reactions', name: 'Reactions', desc: 'Hearts, fireworks and rain', effects: ['heart_explosion', 'fireworks', 'rainstorm', 'laser_burst', 'golden_celebration'] },
  { id: 'wizard', name: 'Wizard', desc: 'Fire, ice, lightning and portals', effects: ['fire_hands', 'ice_hands', 'lightning_hands', 'portal', 'black_hole', 'kamehameha'] },
  { id: 'neon', name: 'Neon Creator', desc: 'Draw and trail in light', effects: ['magic_drawing', 'hand_trails', 'finger_lasers', 'laser_burst'] },
  { id: 'galaxy', name: 'Galaxy', desc: 'Stars, black holes and cosmic energy', effects: ['star_dust', 'black_hole', 'kamehameha', 'hand_trails', 'portal'], settings: { magic_drawing: { style: 'galaxy' }, hand_trails: { colors: 'solid' } } },
  { id: 'chaos', name: 'Chaos', desc: 'Everything at once', effects: EFFECTS.filter((e) => !e.experimental && e.id !== 'finger_lasers' && e.id !== 'vanish').map((e) => e.id) },
  { id: 'celebration', name: 'Celebration', desc: 'Confetti, claps and fireworks', effects: ['golden_celebration', 'fireworks', 'clap_explosion', 'heart_explosion'] },
];
