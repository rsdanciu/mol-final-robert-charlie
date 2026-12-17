import { Emitter } from '../core/emitter.js';
import { STORAGE_KEY } from '../core/config.js';

/**
 * Tracks completed steps and decides what is unlocked.
 *
 * Rules
 *  - Module 1 is always unlocked. Module N unlocks once every step of the
 *    modules before it is complete (modules unlock strictly in order).
 *  - Inside a module, step K can be opened once steps 1..K-1 are complete.
 *  - The "Next" button is enabled only when the current step is complete.
 *  - Dev mode (?dev=1): every module and step can be opened, and progress
 *    lives in memory only, so testing never overwrites real saved progress.
 *
 * Progress is saved in localStorage as step keys ("<moduleId>/<stepId>").
 * Saved keys that no longer exist in the content are ignored.
 *
 * Events: 'change' ({ mi, si }) when a step becomes complete, 'reset'.
 */
export class Progress extends Emitter {
  constructor(modules, { dev = false } = {}) {
    super();
    this.modules = modules;
    this.dev = dev;
    this.persist = !dev;
    this.validKeys = new Set(modules.flatMap((m) => m.steps.map((s) => Progress.key(m.id, s.id))));
    this.completed = new Set(this.persist ? this.#load() : []);
  }

  static key(moduleId, stepId) {
    return `${moduleId}/${stepId}`;
  }

  #keyAt(mi, si) {
    const mod = this.modules[mi];
    const step = mod?.steps[si];
    return mod && step ? Progress.key(mod.id, step.id) : null;
  }

  isStepComplete(mi, si) {
    const k = this.#keyAt(mi, si);
    return k !== null && this.completed.has(k);
  }

  /** Marks a step complete. Returns true if it was not complete before. */
  completeStep(mi, si) {
    const k = this.#keyAt(mi, si);
    if (k === null || this.completed.has(k)) return false;
    this.completed.add(k);
    this.#save();
    this.emit('change', { mi, si });
    return true;
  }

  isModuleComplete(mi) {
    const mod = this.modules[mi];
    return !!mod && mod.steps.every((_, si) => this.isStepComplete(mi, si));
  }

  isModuleUnlocked(mi) {
    if (this.dev) return true;
    for (let i = 0; i < mi; i++) if (!this.isModuleComplete(i)) return false;
    return mi >= 0 && mi < this.modules.length;
  }

  isStepReachable(mi, si) {
    if (this.dev) return true;
    if (!this.isModuleUnlocked(mi)) return false;
    for (let i = 0; i < si; i++) if (!this.isStepComplete(mi, i)) return false;
    return true;
  }

  /** First incomplete step in content order, or null when everything is complete. */
  firstIncomplete() {
    for (let mi = 0; mi < this.modules.length; mi++) {
      const steps = this.modules[mi].steps;
      for (let si = 0; si < steps.length; si++) {
        if (!this.isStepComplete(mi, si)) return { mi, si };
      }
    }
    return null;
  }

  get totalSteps() {
    return this.validKeys.size;
  }

  get completedCount() {
    let n = 0;
    for (const k of this.completed) if (this.validKeys.has(k)) n++;
    return n;
  }

  get fraction() {
    return this.totalSteps === 0 ? 0 : this.completedCount / this.totalSteps;
  }

  allComplete() {
    return this.firstIncomplete() === null;
  }

  reset() {
    this.completed.clear();
    this.#save();
    this.emit('reset');
  }

  #load() {
    try {
      const data = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
      if (Array.isArray(data?.completed)) {
        return data.completed.filter((k) => typeof k === 'string' && this.validKeys.has(k));
      }
    } catch (err) {
      console.warn('[progress] Saved progress could not be read; starting fresh.', err);
    }
    return [];
  }

  #save() {
    if (!this.persist) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ completed: [...this.completed], savedAt: new Date().toISOString() }),
      );
    } catch (err) {
      // Private browsing or storage full: the session still works, it just won't be remembered.
      console.warn('[progress] Progress could not be saved.', err);
    }
  }
}
