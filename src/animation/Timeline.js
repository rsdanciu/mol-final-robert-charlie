/**
 * Small scripting timeline for explanatory animations and interactions.
 *
 *   const tl = new Timeline()
 *     .call(0, () => figure.play('idle'))
 *     .tween(0.5, 2, (k) => object.position.setX(k * 3), Ease.inOutSine)
 *     .wait(4)
 *     .onComplete(() => done());
 *   stage.addUpdate((dt) => tl.update(dt));
 *
 * Times are in seconds from the start. The timeline completes once its time
 * passes the latest call, tween end, or wait.
 */
export const Ease = {
  linear: (x) => x,
  inSine: (x) => 1 - Math.cos((x * Math.PI) / 2),
  outSine: (x) => Math.sin((x * Math.PI) / 2),
  inOutSine: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  outCubic: (x) => 1 - Math.pow(1 - x, 3),
  inOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
};

export class Timeline {
  time = 0;
  duration = 0;
  paused = false;
  #items = [];
  #done = false;
  #onComplete = [];

  call(at, fn) {
    this.#items.push({ kind: 'call', at, fn, fired: false });
    this.duration = Math.max(this.duration, at);
    return this;
  }

  tween(at, length, fn, ease = Ease.inOutSine) {
    this.#items.push({ kind: 'tween', at, length, fn, ease, finished: false });
    this.duration = Math.max(this.duration, at + length);
    return this;
  }

  wait(until) {
    this.duration = Math.max(this.duration, until);
    return this;
  }

  onComplete(fn) {
    this.#onComplete.push(fn);
    return this;
  }

  get done() {
    return this.#done;
  }

  get progress() {
    return this.duration > 0 ? Math.min(1, this.time / this.duration) : 1;
  }

  update(dt) {
    if (this.#done || this.paused) return;
    this.time += dt;
    for (const item of this.#items) {
      if (item.kind === 'call') {
        if (!item.fired && this.time >= item.at) {
          item.fired = true;
          item.fn();
        }
      } else if (!item.finished && this.time >= item.at) {
        const k = item.length > 0 ? Math.min(1, (this.time - item.at) / item.length) : 1;
        item.fn(item.ease(k));
        if (k >= 1) item.finished = true;
      }
    }
    if (this.time >= this.duration) {
      this.#done = true;
      for (const fn of this.#onComplete) fn();
    }
  }
}
