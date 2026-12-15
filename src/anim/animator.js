// Animator: THREE.AnimationMixer wrapper with crossfades, one-shots and hitTime.
import * as THREE from 'three';
import { getClips } from './clips.js';

const ONE_SHOT = new Set(['attack', 'die', 'levelup']);

export class Animator {
  constructor(model) {
    this.model = model;
    this.mixer = new THREE.AnimationMixer(model.root);
    this.clips = getClips(model.rig, model.attackStyle || 'sword');
    this.actions = {};
    this._current = 'idle';
    this._action = null;
    this.play('idle', { fade: 0 });
  }

  get current() { return this._current; }

  /** true once a one-shot (attack/die) has played to its end */
  get finished() {
    const a = this._action;
    return !!a && ONE_SHOT.has(this._current) && a.time >= a.getClip().duration - 1e-4 && a.timeScale >= 0;
  }

  _get(name) {
    let a = this.actions[name];
    if (!a) {
      a = this.mixer.clipAction(this.clips[name]);
      if (ONE_SHOT.has(name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      else a.setLoop(THREE.LoopRepeat, Infinity);
      this.actions[name] = a;
    }
    return a;
  }

  play(name, opts = {}) {
    const { fade = 0.15, duration, speed } = opts;
    if (!this.clips[name]) name = 'idle';
    const next = this._get(name);
    const prev = this._action;
    const oneShot = ONE_SHOT.has(name);
    const clipDur = this.clips[name].duration;
    let ts = speed != null ? speed : 1;
    if (duration > 0) ts = clipDur / duration;
    next.timeScale = ts;

    if (prev === next) {
      if (oneShot) { next.reset(); next.play(); }   // restart attack
      return this;
    }
    next.reset();
    if (name === 'idle') next.time = Math.random() * clipDur;       // desync crowds
    else if (name === 'walk' || name === 'work') next.time = Math.random() * clipDur * 0.0;
    next.enabled = true;
    next.setEffectiveWeight(1);
    if (prev && fade > 0) next.crossFadeFrom(prev, fade, false);
    else if (prev) prev.stop();
    next.play();
    this._action = next;
    this._current = name;
    return this;
  }

  update(dt) { this.mixer.update(dt); }

  hitTime(name = 'attack') {
    const c = this.clips[name] || this.clips.attack;
    return c.userData?.hitTime ?? 0.5;
  }

  /** metres per second the walk clip covers at speed 1 (no foot sliding) */
  get strideSpeed() { return this.clips.walk.userData.strideSpeed; }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model.root);
    this.actions = {};
    this._action = null;
  }
}
