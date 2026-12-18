import * as THREE from 'three';
import { SWORDFIGHT_MOVE } from '../../animation/moves.swordfight.js';
import { createCharacter } from '../../characters/Character.js';
import { createSword } from '../../characters/props.js';
import { h } from '../../core/dom.js';
import { formatBlocks } from '../../core/format.js';
import { interactionUrl } from '../../core/paths.js';
import { swordfightProblems } from '../../content/validate.js';
import { input } from '../../input/InputManager.js';

/**
 * THE SWORD FIGHT (Module 3, interactionId "swordfight").
 *
 * A short, fixed script read from public/json/interactions/swordfight.json:
 * two characters (Love and Power) on the shared rig, each holding a sword on
 * the right hand socket, and an ordered list of beats. Both start in their
 * guard idle, facing each other. The user advances one beat at a time with
 * the single on-screen button (labelled with the beat's buttonLabel) or the
 * Space key, through the shared input module. While a beat plays the input is
 * disabled. A beat plays its loveClip and powerClip (names from the clip
 * module, src/animation/moves.swordfight.js) and shows its caption.
 *
 * Scripted events tied to clips (no timing for the user, no health):
 *  - block_pushback: Love is pushed back a step.
 *  - disarmed_recoil: Power's sword is taken off its hand, added to the scene
 *    itself, flies in an arc and lands on the ground; Power steps back.
 *  - drop_sword: Love's sword leaves her hand and falls to the ground.
 *  - extend_hand: Love steps toward Power.
 * After the last beat the final poses hold, the step completes and a Replay
 * button restarts the fight from the beginning. In dev mode "Skip fight"
 * plays the remaining beats at high speed.
 */
const LOVE_X = -1.05;
const POWER_X = 1.1;
const SKIP_SPEED = 12;
/** The sword sits in line with the forearm, tilted 10° forward like a grip (the socket's +Z points forward at rest). */
const SWORD_GRIP = THREE.MathUtils.degToRad(80);

/** Clips that end back in the guard idle; every other clip holds its last pose. */
const RETURNS_TO_IDLE = new Set(['attack_overhead', 'attack_heavy', 'block_pushback', 'stand_up', 'parry']);

/** Seconds into a clip at which its scripted event happens. */
const EVENTS = {
  block_pushback: [{ at: 0.72, run: (f) => f.slide('love', -0.45, 0.4) }],
  disarmed_recoil: [
    { at: 0.44, run: (f) => f.disarmPower() },
    { at: 0.5, run: (f) => f.slide('power', -0.3, 0.45) },
  ],
  drop_sword: [{ at: 0.32, run: (f) => f.dropLoveSword() }],
  extend_hand: [{ at: 0.05, run: (f) => f.slide('love', 0.35, 0.8) }],
};

export function swordfight({ stage, panel, complete, dev }) {
  let disposed = false;
  let fight = null;
  let data = null;

  // ---- panel (UI labels only; every content string comes from the JSON) ----------
  const caption = h('div', { class: 'swordfight__caption prose', 'aria-live': 'polite' });
  const count = h('span', { class: 'swordfight__count' });
  const actions = h('div', { class: 'swordfight__actions' });
  const replay = h('button', { class: 'glass-btn btn-sm', type: 'button', hidden: true, onClick: () => restart() }, 'Replay');
  const skip = dev ? h('button', { class: 'glass-btn btn-sm dev-only', type: 'button', onClick: () => fight?.skip() }, 'Skip fight (dev)') : null;
  actions.append(replay, ...(skip ? [skip] : []));
  panel.append(h('div', { class: 'swordfight' }, h('div', { class: 'swordfight__info' }, count), caption, actions));

  const controls = input.createContext('swordfight', {
    advance: { keys: ['Space'], label: '…', hint: 'Space' },
  });
  controls.mountButtons(actions, { className: 'swordfight__buttons' });
  const advanceButton = actions.querySelector('[data-action="advance"]');
  advanceButton?.classList.add('btn-primary');
  actions.prepend(...actions.querySelectorAll('.swordfight__buttons'));
  const advanceLabel = advanceButton?.querySelector('.action-btn__label');
  controls.onPress('advance', () => fight?.next());
  controls.setEnabled(false);
  controls.activate();

  stage.setCameraPose({ position: [0, 1.95, 7.3], target: [0, 1.4, 0] }, 1.0); // room for Power's raised sword

  fetch(interactionUrl('swordfight.json'), { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((json) => {
      if (disposed) return;
      const problems = swordfightProblems(json);
      if (problems.length) throw new Error(problems.join(' '));
      data = json;
      fight = new Fight(data);
    })
    .catch((err) => {
      if (disposed) return;
      console.error(`[swordfight] public/json/interactions/swordfight.json could not be used: ${err.message}`);
      panel.append(h('p', { class: 'scene-notice' }, 'This part could not be shown.'));
      complete(); // like other scenes, a broken file never traps the user
    });

  function restart() {
    fight?.dispose();
    replay.hidden = true;
    caption.replaceChildren();
    fight = new Fight(data);
  }

  // ---- one run of the fight ------------------------------------------------------
  class Fight {
    index = 0; // next beat
    playing = false;
    speed = 1;
    clock = 0;
    timers = [];
    slides = [];
    flights = [];

    constructor(def) {
      this.beats = def.beats;
      this.love = makeFighter(def.characters.love, 'love');
      this.power = makeFighter(def.characters.power, 'power');
      this.love.character.root.position.set(LOVE_X, 0, 0);
      this.love.character.root.rotation.y = Math.PI / 2; // faces +X, toward Power
      this.power.character.root.position.set(POWER_X, 0, 0);
      this.power.character.root.rotation.y = -Math.PI / 2;
      stage.content.add(this.love.character.root, this.power.character.root);
      this.love.character.play(SWORDFIGHT_MOVE('idle'), { fade: 0 });
      this.power.character.play(SWORDFIGHT_MOVE('idle'), { fade: 0, startAt: 1.1 });
      this.syncUi();
    }

    get done() {
      return this.index >= this.beats.length;
    }

    syncUi() {
      const beat = this.beats[Math.min(this.index, this.beats.length - 1)];
      count.textContent = `${this.index + (this.playing ? 1 : 0)} / ${this.beats.length}`; // beats played (or playing)
      if (advanceLabel) advanceLabel.textContent = beat.buttonLabel;
      if (advanceButton) advanceButton.hidden = this.done;
      controls.setEnabled(!this.playing && !this.done);
      if (skip) skip.hidden = this.done;
    }

    /** Plays the next beat (the user pressed the button or Space). */
    next() {
      if (this.playing || this.done) return;
      const beat = this.beats[this.index];
      this.playing = true;
      caption.innerHTML = formatBlocks(beat.caption);
      this.syncUi();
      Promise.all([this.run(this.love, beat.loveClip), this.run(this.power, beat.powerClip)]).then(() => {
        if (this !== fight) return;
        this.index += 1;
        this.playing = false;
        this.syncUi();
        if (this.done) {
          this.speed = 1;
          complete();
          replay.hidden = false;
        } else if (this.speed > 1) {
          this.next();
        }
      });
    }

    /** Plays one clip name or a list of clip names in order on a fighter, with their scripted events. */
    async run(fighter, clips) {
      for (const name of [].concat(clips ?? [])) {
        if (this !== fight) return;
        const start = this.clock;
        for (const event of EVENTS[name] ?? []) this.timers.push({ at: start + event.at, run: event.run });
        const returnTo = RETURNS_TO_IDLE.has(name) ? SWORDFIGHT_MOVE('idle') : null;
        await fighter.character.play(SWORDFIGHT_MOVE(name), { returnTo });
      }
    }

    /** Dev: plays every remaining beat quickly. */
    skip() {
      if (this.done) return;
      this.speed = SKIP_SPEED;
      this.love.character.setTimeScale(SKIP_SPEED);
      this.power.character.setTimeScale(SKIP_SPEED);
      if (!this.playing) this.next();
    }

    /** Moves a fighter `toward` meters toward the other one (negative = away) over `seconds`. */
    slide(who, toward, seconds) {
      const root = this[who].character.root;
      const direction = who === 'love' ? 1 : -1; // Love faces +X, Power faces -X
      this.slides.push({ root, from: root.position.x, to: root.position.x + toward * direction, t: 0, seconds });
    }

    disarmPower() {
      const sword = this.power.sword;
      if (!sword.parent) return;
      stage.content.attach(sword); // keeps its world position, rotation and size
      const from = sword.position.clone();
      const to = new THREE.Vector3(POWER_X + 1.25, 0.035, 0.9);
      const end = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -2.2, 0));
      this.flights.push({ sword, from, to, peak: 1.4, startQ: sword.quaternion.clone(), endQ: end, spins: 2, t: 0, seconds: 1.15 });
    }

    dropLoveSword() {
      const sword = this.love.sword;
      if (!sword.parent) return;
      stage.content.attach(sword);
      const from = sword.position.clone();
      const to = new THREE.Vector3(from.x + 0.15, 0.035, from.z + 0.35);
      const end = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.4, 0));
      this.flights.push({ sword, from, to, peak: 0.05, startQ: sword.quaternion.clone(), endQ: end, spins: 0, t: 0, seconds: 0.45 });
    }

    update(dt) {
      const step = dt * this.speed;
      this.clock += step;
      for (const timer of this.timers.filter((t) => t.at <= this.clock)) timer.run(this);
      this.timers = this.timers.filter((t) => t.at > this.clock);
      this.love.character.update(dt);
      this.power.character.update(dt);

      for (const s of this.slides) {
        s.t = Math.min(s.seconds, s.t + step);
        const k = s.t / s.seconds;
        s.root.position.x = s.from + (s.to - s.from) * (1 - (1 - k) * (1 - k));
      }
      this.slides = this.slides.filter((s) => s.t < s.seconds);

      for (const f of this.flights) {
        f.t = Math.min(f.seconds, f.t + step);
        const k = f.t / f.seconds;
        f.sword.position.lerpVectors(f.from, f.to, k);
        f.sword.position.y = THREE.MathUtils.lerp(f.from.y, f.to.y, k * k) + f.peak * 4 * k * (1 - k);
        f.sword.quaternion.slerpQuaternions(f.startQ, f.endQ, k);
        if (f.spins) f.sword.rotateX(Math.PI * 2 * f.spins * k);
      }
      this.flights = this.flights.filter((f) => f.t < f.seconds);
    }

    dispose() {
      this.timers = [];
      for (const fighter of [this.love, this.power]) {
        fighter.sword.removeFromParent();
        fighter.character.dispose();
      }
    }
  }

  function makeFighter(def, id) {
    const scale = Number(def.scale) || 1;
    const character = createCharacter({ id: `swordfight-${id}`, label: def.name, colors: def.colors, proportions: { scale } });
    const sword = createSword();
    sword.scale.setScalar(scale); // the rig scales its lengths, so the sword is sized to match
    // The blade continues the lower arm (see moves.swordfight.js), turned flat side out so it reads from the side camera.
    sword.rotation.set(SWORD_GRIP, 0, Math.PI / 2);
    character.attach(sword, 'handR');
    return { character, sword };
  }

  return {
    update(dt) {
      fight?.update(dt);
    },
    dispose() {
      disposed = true;
      fight?.dispose();
      fight = null;
      controls.dispose();
    },
  };
}
