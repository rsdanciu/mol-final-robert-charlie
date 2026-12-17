import * as THREE from 'three';
import { buildFigure } from './rig.js';
import { createNameLabel } from './label.js';
import { getCharacterDef } from './characters.js';
import { getMove } from '../animation/moves.js';
import { buildClip } from '../animation/clips.js';
import { disposeObject } from '../three/Stage.js';

/**
 * A character = shared rig + its own THREE.AnimationMixer + floating label.
 *
 *   const sartre = createCharacter('sartre');
 *   stage.content.add(sartre.root);
 *   stage.addUpdate((dt) => sartre.update(dt));
 *   sartre.play('idle');                       // looping move: cross-fades
 *   await sartre.play('someOneShot');          // one-shot: resolves when it ends,
 *                                              // then cross-fades back to the loop
 *
 * Moves come from the shared library (src/animation/moves.js), so the same
 * move name works on every character. Clips are built once per character and
 * cached, because position keys depend on that character's proportions.
 */
export class Character {
  #clips = new Map();
  /** Current looping action (idle, a stance). */
  base = null;
  /** Current one-shot: { action, resolve, returnTo, fade }. */
  oneShot = null;
  /** A finished one-shot that is holding its last pose (returnTo: null). */
  held = null;

  constructor(def) {
    this.def = def;
    this.id = def.id;
    Object.assign(this, buildFigure(def)); // root, joints, sockets, materials, shadow, height, proportions, rest
    this.root.name = def.id; // must not equal a joint name
    this.root.userData.character = this;

    this.label = createNameLabel(def.label ?? def.id, def.colors?.top);
    this.label.position.set(0, this.height + 0.12, 0);
    this.root.add(this.label);

    this.mixer = new THREE.AnimationMixer(this.root);
    this.mixer.addEventListener('finished', this.#onFinished);
  }

  /**
   * Plays a move by name.
   * @param {string} name
   * @param {{ fade?: number, timeScale?: number, weight?: number, startAt?: number,
   *           returnTo?: 'base' | string | null }} [options]
   *   returnTo (one-shots only): 'base' (default) cross-fades back to the current
   *   loop, a move name plays that loop next, null holds the final pose.
   * @returns {Promise<{ finished: boolean }>} one-shots resolve when they end
   *   (finished: true) or are interrupted (finished: false); loops resolve at once.
   */
  play(name, options = {}) {
    const move = getMove(name);
    if (!move) {
      console.warn(`[character] "${this.id}" was asked to play unknown move "${name}".`);
      return Promise.resolve({ finished: false });
    }
    const action = this.mixer.clipAction(this.#clip(move));
    const fade = options.fade ?? move.fade;
    this.#releaseHeld(fade, action);
    action.setEffectiveTimeScale(options.timeScale ?? 1);
    action.setEffectiveWeight(options.weight ?? 1);

    if (move.loop) {
      if (this.base === action && action.isRunning() && !this.oneShot) return Promise.resolve({ finished: false });
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
      action.reset();
      if (options.startAt) action.time = options.startAt % move.duration;
      action.fadeIn(fade).play();
      this.#interruptOneShot(fade);
      if (this.base && this.base !== action) this.base.fadeOut(fade);
      this.base = action;
      return Promise.resolve({ finished: false });
    }

    this.#interruptOneShot(fade, action);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.reset();
    action.fadeIn(fade).play();
    if (this.base) this.base.fadeOut(fade);
    return new Promise((resolve) => {
      this.oneShot = { action, resolve, fade, returnTo: options.returnTo === undefined ? 'base' : options.returnTo };
    });
  }

  /** Fades every action out (back to the rest pose). */
  stop(fade = 0.3) {
    this.#interruptOneShot(fade);
    this.#releaseHeld(fade);
    this.base?.fadeOut(fade);
    this.base = null;
  }

  /** Slow motion / fast forward for this character only (1 = normal). */
  setTimeScale(scale) {
    this.mixer.timeScale = scale;
  }

  /** Attaches a prop to a socket ('handL' | 'handR'). */
  attach(object, socket = 'handR') {
    const target = this.sockets[socket];
    if (!target) throw new Error(`[character] Unknown socket "${socket}". Use: ${Object.keys(this.sockets).join(', ')}.`);
    target.add(object);
    return object;
  }

  showLabel(visible) {
    this.label.visible = visible;
  }

  update(dt) {
    this.mixer.update(dt);
    // Keep the blob shadow under the hips when moves shift the body.
    this.shadow.position.x = this.joints.hips.position.x;
    this.shadow.position.z = this.joints.hips.position.z;
  }

  dispose() {
    this.#interruptOneShot(0);
    this.mixer.removeEventListener('finished', this.#onFinished);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    // The label's DOM element is only removed when the label itself leaves its
    // parent (removing the root is not enough), so detach it explicitly.
    this.label.removeFromParent();
    this.root.removeFromParent();
    disposeObject(this.root);
  }

  #releaseHeld(fade, replacement = null) {
    if (this.held && this.held !== replacement) this.held.fadeOut(fade);
    this.held = null;
  }

  #clip(move) {
    if (!this.#clips.has(move.name)) this.#clips.set(move.name, buildClip(move, this));
    return this.#clips.get(move.name);
  }

  #interruptOneShot(fade, replacement = null) {
    const shot = this.oneShot;
    if (!shot) return;
    this.oneShot = null;
    if (shot.action !== replacement) shot.action.fadeOut(fade);
    shot.resolve({ finished: false });
  }

  #onFinished = (event) => {
    const shot = this.oneShot;
    if (!shot || event.action !== shot.action) return;
    this.oneShot = null;
    const { action, fade, returnTo, resolve } = shot;
    if (returnTo === 'base' && this.base) {
      action.fadeOut(fade);
      this.base.enabled = true;
      this.base.setEffectiveWeight(1);
      this.base.fadeIn(fade).play();
    } else if (typeof returnTo === 'string' && returnTo !== 'base') {
      action.fadeOut(fade);
      this.play(returnTo, { fade });
    } else if (returnTo === null) {
      this.held = action; // keeps the final pose until the next play()/stop()
    }
    resolve({ finished: true });
  };
}

/** Creates a character from an id in characters.js or from a custom definition object. */
export function createCharacter(idOrDef) {
  const def = typeof idOrDef === 'string' ? getCharacterDef(idOrDef) : idOrDef;
  if (!def) throw new Error(`[character] Unknown character "${idOrDef}".`);
  return new Character(def);
}
