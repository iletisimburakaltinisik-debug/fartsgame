// Animation module (animator). Public API: createAnimator(model), getClips(rig, attackStyle).
import { Animator } from './animator.js';
import { getClips } from './clips.js';

export function createAnimator(model) { return new Animator(model); }
export { getClips };
export function strideSpeed(rig, attackStyle = 'sword') { return getClips(rig, attackStyle).walk.userData.strideSpeed; }
