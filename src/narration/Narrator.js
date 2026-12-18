import * as THREE from 'three';
import { createCharacter } from '../characters/Character.js';
import { radialTexture } from '../three/textures.js';
import '../animation/moves.janet.js';
import { layoutPart, TAIL, TextPanel } from './TextPanel.js';
import { Sparkles } from './Sparkles.js';
import { createSisyphusBackdrop } from './backdrops/sisyphus.js';

/**
 * THE NARRATOR: Janet presents every quote, analysis and "janet" step.
 *
 * One narrator exists per stage and outlives single steps, so on consecutive
 * narrated steps (quote → analysis) Janet stays on stage and simply moves on;
 * she only vanishes when the user reaches a step without narration.
 *
 * A step starts a NarrationSession with a script (src/narration/script.js).
 * For each part of the script:
 *   1. Janet travels to the next spot, alternating sides: she walks one time
 *      and teleports the next (with sparkles); the first time she appears
 *      she pops in and waves.
 *   2. She turns toward the text spot and opens an arm toward it, and the
 *      part materializes word by word (TextPanel).
 *   3. The user continues (button, → key, or a click/tap on the stage). A
 *      click while Janet is traveling or the words are still appearing
 *      finishes that first; clicking Janet herself makes her wave or twirl.
 * The step completes once the last part has fully appeared.
 *
 * Layout: in the area not covered by UI (stage.viewRect). Wide areas put
 * Janet in one side column and the text in the rest; tall, narrow areas
 * (phones) put Janet small at the bottom and the text above her. The text
 * shrinks to fit when a part is long for the space.
 *
 * Monologue parts (Janet speaking for herself, see script.js): Janet goes to
 * the centre of the free area, stands in her spotlight facing the viewer with
 * a hand on her chest, and the line appears in a speech bubble above her.
 *
 * Backdrops: a step's "backdrop" ({ id, ... }) adds a small scene behind the
 * narration (BACKDROPS below). It stays while consecutive steps use the same
 * backdrop, sits at the bottom centre between Janet's two spots, and keeps
 * the text above it. A backdrop may react to parts (Sisyphus speaks when a
 * part mentions him).
 *
 * Reduced motion: no walking, popping, sparkles or rising words; parts fade in.
 */
/** Registered backdrops: id → factory(stage, spec). Keep in step with BACKDROP_IDS in src/core/config.js. */
const BACKDROPS = Object.freeze({ sisyphus: createSisyphusBackdrop });

const WALK_SPEED = 2.2; // meters per second across the floor
const WALK_CYCLE_SPEED = 1.35; // floor speed of janet-walk at timeScale 1
const APPEAR_SECONDS = 0.42;
const VANISH_SECONDS = 0.24;
const HIDE_DELAY_MS = 160; // lets the next step keep Janet if it is narrated too
const START_FRAMES = 2; // frames to wait so the step's layout and view insets settle

const narrators = new WeakMap();

/** The narrator for a stage (created on first use). */
export function getNarrator(stage) {
  let narrator = narrators.get(stage);
  if (!narrator) {
    narrator = new Narrator(stage);
    narrators.set(stage, narrator);
  }
  return narrator;
}

export class Narrator {
  session = null;
  /** 'hidden' | 'appearing' | 'shown' | 'vanishing' */
  presence = 'hidden';
  /** Side of the current spot: 0 = Janet on the left, 1 = on the right. */
  side = 0;
  #motion = null;
  #yaw = 0;
  #targetYaw = 0;
  #spin = 0;
  #hideTimer = 0;
  #spot = 0;
  #leaving = new Set();
  #viewKey = '';
  #raycaster = new THREE.Raycaster();
  /** The current backdrop controller (or null) and the ones still shrinking away. */
  backdrop = null;
  #oldBackdrops = new Set();

  constructor(stage) {
    this.stage = stage;
    this.reducedMotion = stage.reducedMotion;

    this.janet = createCharacter('janet');
    this.janet.root.visible = false;
    this.janet.showLabel(false);
    this.janet.play('janet-idle');
    this.spotlight = createSpotlight();
    this.world = new THREE.Group();
    this.world.name = 'narrator';
    this.world.add(this.janet.root, this.spotlight.group);
    stage.scene.add(this.world);

    this.screen = new THREE.Group();
    this.screen.name = 'narratorScreen';
    this.sparkles = new Sparkles({ pixelRatio: stage.renderer.getPixelRatio() });
    this.screen.add(this.sparkles.points);
    stage.overlay.add(this.screen);

    this.canvas = stage.renderer.domElement;
    stage.addUpdate((dt) => this.#update(dt));
    stage.on('view', (rect) => {
      const key = `${rect.left},${rect.top},${rect.width},${rect.height}`;
      if (key === this.#viewKey) return;
      this.#viewKey = key;
      this.sparkles.setPixelRatio(stage.renderer.getPixelRatio());
      this.session?.relayout();
    });
  }

  // ---- sessions ------------------------------------------------------------------

  /**
   * Starts narrating `script`. hooks: onPart(index, total), onShown(index),
   * onComplete() (last part fully shown), onEnd() (continue after the last part).
   */
  begin(script, hooks = {}) {
    clearTimeout(this.#hideTimer);
    if (this.session) this.session.dispose();
    this.setBackdrop(script.backdrop);
    const session = new NarrationSession(this, script, hooks);
    this.session = session;
    this.canvas.addEventListener('click', this.#onClick);
    this.canvas.style.cursor = 'pointer';
    return session;
  }

  /** Called by NarrationSession.dispose(). Janet leaves unless another session starts right away. */
  release(session) {
    if (this.session !== session) return;
    this.session = null;
    this.canvas.removeEventListener('click', this.#onClick);
    this.canvas.style.cursor = '';
    clearTimeout(this.#hideTimer);
    this.#hideTimer = setTimeout(() => {
      if (!this.session) {
        this.vanish();
        this.setBackdrop(null);
      }
    }, HIDE_DELAY_MS);
  }

  /** Shows the backdrop described by spec ({ id, ... }), keeps the current one if the id matches, or removes it (null). */
  setBackdrop(spec) {
    const id = spec?.id ?? null;
    if (this.backdrop && this.backdrop.id === id) {
      this.backdrop.setSpec(spec);
      return;
    }
    if (this.backdrop) {
      this.backdrop.leave();
      this.#oldBackdrops.add(this.backdrop);
      this.backdrop = null;
    }
    const factory = id ? BACKDROPS[id] : null;
    if (id && !factory) console.error(`[narration] Unknown backdrop "${id}". Registered: ${Object.keys(BACKDROPS).join(', ')}.`);
    if (!factory) return;
    this.backdrop = factory(this.stage, spec);
    this.world.add(this.backdrop.group);
  }

  /** Fades a text panel out and disposes it afterwards. */
  retire(panel) {
    if (panel) this.#leaving.add(panel);
  }

  // ---- layout --------------------------------------------------------------------

  /**
   * Where Janet stands and where the text goes for a spot on `side` (0 left,
   * 1 right), or, for a monologue part, in the centre with the text above her.
   */
  layout(side, { monologue = false } = {}) {
    const { stage } = this;
    const V = stage.viewRect;
    const cam = stage.layoutCamera();
    const wide = V.width / V.height >= 1.05;
    const pad = THREE.MathUtils.clamp(V.width * 0.03, 12, 32);
    const fontSize = wide ? THREE.MathUtils.clamp(V.height * 0.031, 17, 25) : THREE.MathUtils.clamp(V.width * 0.045, 15, 18);
    const backdropTop = this.backdrop ? this.backdrop.place(V, cam, wide) : Infinity;

    if (monologue) {
      const centerX = V.left + V.width / 2;
      const position = this.#placeOnFloor(centerX, (wide ? 0.5 : 0.36) * V.height, V, cam);
      const headY = stage.projectToScreen(position.clone().setY(this.janet.height + 0.22), cam).y;
      const half = Math.min(300, V.width / 2 - pad);
      const region = {
        x0: centerX - half,
        x1: centerX + half,
        y0: V.top + pad,
        y1: Math.max(V.top + pad + 100, headY - TAIL.length - 6),
        alignX: 'center',
        alignY: 'end',
      };
      return { wide, position, region, fontSize, monologue: true };
    }

    let screenX = wide ? (side === 0 ? V.left + V.width * 0.2 : V.right - V.width * 0.2) : V.left + V.width * (side === 0 ? 0.3 : 0.7);
    if (this.backdrop && !wide) screenX = V.left + V.width * (side === 0 ? 0.15 : 0.85); // room for the backdrop in the middle
    const position = this.#placeOnFloor(screenX, (wide ? 0.52 : 0.3) * V.height, V, cam);
    const headY = stage.projectToScreen(position.clone().setY(this.janet.height + 0.3), cam).y;

    let region;
    if (wide) {
      const x0 = side === 0 ? V.left + V.width * 0.36 : V.left + pad;
      const x1 = side === 0 ? V.right - pad : V.right - V.width * 0.36;
      const y1 = Math.max(V.top + pad + 140, Math.min(V.bottom - pad, backdropTop - pad));
      const centerY = this.backdrop ? (V.top + pad + y1) / 2 : V.top + V.height * 0.44;
      region = { x0, x1, y0: V.top + pad, y1, alignX: side === 0 ? 'start' : 'end', alignY: 'center', centerY };
    } else {
      region = { x0: V.left + pad, x1: V.right - pad, y0: V.top + pad, y1: Math.max(V.top + pad + 120, Math.min(headY - 14, backdropTop - 8)), alignX: 'center', alignY: 'end' };
    }
    return { wide, position, region, fontSize };
  }

  /** Finds the floor point under screen x where Janet appears `desired` pixels tall (bisection on the feet's screen y). */
  #placeOnFloor(x, desired, V, cam) {
    const { stage } = this;
    let lo = V.top + V.height * 0.45;
    let hi = V.bottom - V.height * 0.03;
    let best = null;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      const point = stage.screenToFloor(x, mid, cam);
      if (!point) {
        lo = mid; // above the horizon: go lower on screen
        continue;
      }
      best = point;
      const top = stage.projectToScreen(point.clone().setY(this.janet.height), cam).y;
      if (mid - top < desired) lo = mid;
      else hi = mid;
    }
    best ??= stage.screenToFloor(x, hi, cam) ?? new THREE.Vector3();
    best.y = 0;
    best.z = THREE.MathUtils.clamp(best.z, -5, 3.2);
    return best;
  }

  /** Janet's position on screen (current camera), CSS pixels. */
  janetOnScreen(heightFraction = 0.55) {
    const p = this.janet.root.position.clone();
    p.y += this.janet.height * heightFraction;
    return this.stage.projectToScreen(p);
  }

  // ---- Janet's movement ------------------------------------------------------------

  appear(position, done) {
    const root = this.janet.root;
    root.position.copy(position);
    root.visible = true;
    root.scale.setScalar(0.001);
    this.presence = 'appearing';
    this.janet.showLabel(false);
    this.janet.play('janet-idle', { fade: 0 });
    this.faceCamera(0, true);
    this.#motion = { type: 'appear', t: 0, duration: this.reducedMotion ? 0.001 : APPEAR_SECONDS, done };
    this.#burst();
  }

  vanish(done) {
    if (this.presence === 'hidden') {
      done?.();
      return;
    }
    this.presence = 'vanishing';
    this.janet.showLabel(false);
    this.#motion = { type: 'vanish', t: 0, duration: this.reducedMotion ? 0.001 : VANISH_SECONDS, done };
    this.#burst();
  }

  /** mode: 'walk' | 'teleport'. Appears instead when Janet is not on stage. */
  moveTo(position, mode, done) {
    if (this.presence === 'hidden' || this.presence === 'vanishing') return this.appear(position, done);
    const root = this.janet.root;
    if (root.position.distanceTo(position) < 0.05) {
      done?.();
      return;
    }
    if (this.reducedMotion) {
      root.position.copy(position);
      done?.();
      return;
    }
    if (mode === 'teleport') {
      this.vanish(() => this.appear(position, done));
      return;
    }
    this.#spin = 0;
    const from = root.position.clone();
    const to = position.clone();
    this.#targetYaw = Math.atan2(to.x - from.x, to.z - from.z);
    this.janet.showLabel(true);
    this.janet.play('janet-walk', { timeScale: WALK_SPEED / WALK_CYCLE_SPEED, fade: 0.15 });
    this.#motion = { type: 'walk', t: 0, duration: Math.max(0.5, from.distanceTo(to) / WALK_SPEED), from, to, done };
  }

  /** New target for the current trip (after a resize), or a jump when Janet is standing. */
  retarget(position) {
    const m = this.#motion;
    if (m?.type === 'walk') m.to.copy(position);
    else this.janet.root.position.copy(position);
  }

  /** Completes the current movement at once (the user clicked to skip ahead). */
  finishMotion() {
    for (let guard = 0; this.#motion && guard < 6; guard++) {
      this.#motion.t = this.#motion.duration;
      this.#stepMotion(0);
    }
  }

  get moving() {
    return this.#motion !== null;
  }

  /** Turns Janet toward the camera, plus `offset` radians (positive turns toward screen right). */
  faceCamera(offset = 0, snap = false) {
    const cam = this.stage.camera.position;
    const p = this.janet.root.position;
    this.#targetYaw = Math.atan2(cam.x - p.x, cam.z - p.z) + offset;
    if (snap) this.#yaw = this.#targetYaw;
  }

  /** A little reaction when Janet herself is clicked: a wave or a twirl. */
  react() {
    if (this.presence !== 'shown' || this.#motion) return;
    if (Math.random() < 0.5) this.janet.play('janet-wave');
    else this.#motion = { type: 'spin', t: 0, duration: this.reducedMotion ? 0.001 : 0.8 };
    const p = this.janetOnScreen(1.02);
    if (!this.reducedMotion) this.sparkles.emit(p.x, p.y, { count: 10, spread: 24, speed: 60, life: 0.7, size: 13, up: 30 });
  }

  #burst() {
    if (this.reducedMotion) return;
    const p = this.janetOnScreen(0.5);
    this.sparkles.emit(p.x, p.y, { count: 30, spread: 34, spreadY: 80, speed: 130, life: 0.9, size: 18 });
  }

  #stepMotion(dt) {
    const m = this.#motion;
    if (!m) return;
    const root = this.janet.root;
    m.t = Math.min(m.duration, m.t + dt);
    const k = m.duration > 0 ? m.t / m.duration : 1;
    if (m.type === 'appear') {
      root.scale.setScalar(Math.max(0.001, easeOutBack(k)));
      this.#spin = (1 - k) * -1.4;
    } else if (m.type === 'vanish') {
      root.scale.setScalar(Math.max(0.001, 1 - k * k * k));
      this.#spin = k * 1.6;
    } else if (m.type === 'walk') {
      root.position.lerpVectors(m.from, m.to, k * k * (3 - 2 * k));
    } else if (m.type === 'spin') {
      this.#spin = (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2) * Math.PI * 2;
    }
    if (m.t < m.duration) return;

    this.#motion = null;
    this.#spin = 0;
    if (m.type === 'appear') {
      root.scale.setScalar(1);
      this.presence = 'shown';
      this.janet.showLabel(true);
    } else if (m.type === 'vanish') {
      root.scale.setScalar(1);
      root.visible = false;
      this.presence = 'hidden';
    } else if (m.type === 'walk') {
      root.position.copy(m.to);
      this.janet.play('janet-idle', { fade: 0.25 });
      this.faceCamera();
    }
    m.done?.();
  }

  // ---- frame update and input --------------------------------------------------------

  #update(dt) {
    this.sparkles.update(dt);
    if (this.janet.root.visible) {
      this.#stepMotion(dt);
      this.#yaw = dampAngle(this.#yaw, this.#targetYaw, 9, dt);
      this.janet.root.rotation.y = this.#yaw + this.#spin;
      this.janet.update(dt);
    }

    const session = this.session;
    const spotlit = session && (session.script.kind === 'janet' || session.script.parts[session.index]?.monologue);
    const spotTarget = spotlit && this.presence !== 'hidden' ? 1 : 0;
    this.#spot += (spotTarget - this.#spot) * Math.min(1, dt * 4);
    this.spotlight.set(this.#spot, this.janet.root.position);

    for (const panel of this.#leaving) {
      panel.update(dt, true);
      if (panel.out >= 1) {
        panel.dispose();
        this.#leaving.delete(panel);
      }
    }
    this.backdrop?.update(dt);
    for (const old of this.#oldBackdrops) {
      old.update(dt);
      if (old.finished) {
        old.dispose();
        this.#oldBackdrops.delete(old);
      }
    }
    this.session?.update(dt);
  }

  #onClick = (event) => {
    const session = this.session;
    if (!session) return;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.#raycaster.setFromCamera(ndc, this.stage.camera);
    const hitJanet = this.janet.root.visible && this.#raycaster.intersectObject(this.janet.root, true).length > 0;
    if (hitJanet && this.presence === 'shown' && !this.#motion) this.react();
    else session.next();
  };
}

/**
 * One narrated step. Created by Narrator.begin(); the step renderer calls
 * next(), previous(), setHidden() and dispose().
 *
 * phase: 'waiting' (layout settling) → 'moving' (Janet traveling) →
 *        ('greeting', first appearance only) → 'revealing' → 'shown'
 */
export class NarrationSession {
  index = -1;
  phase = 'waiting';
  panel = null;
  hidden = false;
  #frames = START_FRAMES;
  #greet = false;
  #wait = 0;
  #trips = 0;
  #sparkled = 0;

  constructor(narrator, script, hooks) {
    this.n = narrator;
    this.script = script;
    this.hooks = hooks;
    const onStage = narrator.presence === 'shown' || narrator.presence === 'appearing';
    this.startSide = onStage ? 1 - narrator.side : 0; // continuing Janet crosses to the other side first
  }

  get count() {
    return this.script.parts.length;
  }

  get active() {
    return this.n.session === this;
  }

  update(dt) {
    if (this.phase === 'waiting') {
      if (--this.#frames <= 0) this.show(0);
      return;
    }
    if (this.phase === 'greeting') {
      this.#wait -= dt;
      if (this.#wait <= 0) this.#present();
    }
    if (this.panel && (this.phase === 'revealing' || this.phase === 'shown')) {
      this.panel.update(dt);
      this.#sparkleWords();
      if (this.phase === 'revealing' && this.panel.revealed) this.#shown();
    }
  }

  /** Shows part `i`: Janet travels, then the words appear. */
  show(i) {
    if (!this.active || i < 0 || i >= this.count) return;
    this.index = i;
    this.phase = 'moving';
    this.n.retire(this.panel);
    this.panel = null;
    const side = (this.startSide + i) % 2;
    this.n.side = side;
    this.layout = this.#layoutFor(i);
    this.n.backdrop?.speak(false);
    this.hooks.onPart?.(i, this.count);
    const arrived = () => {
      if (this.active && this.index === i && this.phase === 'moving') this.#arrived();
    };
    const presence = this.n.presence;
    if (presence === 'hidden' || presence === 'vanishing') {
      this.#greet = true;
      this.n.appear(this.layout.position, arrived);
    } else {
      this.n.moveTo(this.layout.position, this.#trips++ % 2 === 0 ? 'walk' : 'teleport', arrived);
    }
  }

  /** Continue: finish what is in progress, or go to the next part, or end. */
  next() {
    if (!this.active) return;
    switch (this.phase) {
      case 'moving':
        this.n.finishMotion();
        break;
      case 'greeting':
        this.#present();
        break;
      case 'revealing':
        this.panel.finishReveal();
        this.panel.update(0);
        this.#shown();
        break;
      case 'shown':
        if (this.index < this.count - 1) this.show(this.index + 1);
        else this.hooks.onEnd?.();
        break;
      default:
        break;
    }
  }

  previous() {
    if (this.active && this.phase !== 'waiting' && this.index > 0) this.show(this.index - 1);
  }

  /** Hides the text (while the full-text view is open); Janet stays. */
  setHidden(hidden) {
    this.hidden = hidden;
    if (this.panel) this.panel.group.visible = !hidden;
  }

  /** Re-fits the current part after the window or the uncovered area changed. */
  relayout() {
    if (!this.active || this.index < 0) return;
    this.layout = this.#layoutFor(this.index);
    if (this.n.presence === 'shown' || this.n.moving) this.n.retarget(this.layout.position);
    if (this.panel) {
      const time = this.panel.time;
      this.panel.dispose();
      this.panel = this.#buildPanel(this.script.parts[this.index], time);
      this.#sparkled = this.panel.startedCount();
    }
  }

  dispose() {
    if (this.active) this.n.backdrop?.speak(false);
    this.n.retire(this.panel);
    this.panel = null;
    this.phase = 'done';
    this.n.release(this);
  }

  #arrived() {
    if (this.#greet && !this.n.reducedMotion) {
      this.#greet = false;
      this.phase = 'greeting';
      this.#wait = 0.85;
      this.n.faceCamera();
      this.n.janet.play('janet-wave');
      return;
    }
    this.#greet = false;
    this.#present();
  }

  #present() {
    if (this.n.moving) this.n.finishMotion();
    this.phase = 'revealing';
    const part = this.script.parts[this.index];
    this.panel = this.#buildPanel(part, 0);
    this.#sparkled = 0;
    const backdrop = this.n.backdrop;
    backdrop?.speak(backdrop.mentions(part));
    if (part.monologue) {
      // Speaking about herself: facing the viewer, a hand on her chest.
      this.n.faceCamera(0);
      this.n.janet.play('janet-self');
      return;
    }
    const janetX = this.n.janetOnScreen().x;
    const towardRight = this.panel.x + this.panel.width / 2 > janetX;
    this.n.faceCamera(towardRight ? 0.38 : -0.38);
    // Facing the camera, Janet's left arm points to screen right.
    this.n.janet.play(towardRight ? 'janet-present-l' : 'janet-present-r');
  }

  #layoutFor(i) {
    return this.n.layout(this.n.side, { monologue: Boolean(this.script.parts[i]?.monologue) });
  }

  #shown() {
    this.phase = 'shown';
    this.hooks.onShown?.(this.index);
    if (this.index === this.count - 1) this.hooks.onComplete?.();
  }

  #buildPanel(part, time) {
    const { region, fontSize } = this.layout;
    const V = this.n.stage.viewRect;
    const kind = part.kind ?? this.script.kind;
    const layout = layoutPart(part, {
      kind,
      label: part.label ?? this.script.label,
      maxWidth: Math.min(660, region.x1 - region.x0),
      maxHeight: region.y1 - region.y0,
      fontSize,
    });
    const panel = new TextPanel(layout, {
      kind,
      pixelRatio: this.n.stage.renderer.getPixelRatio(),
      reducedMotion: this.n.reducedMotion,
    });
    const x =
      region.alignX === 'start' ? region.x0 : region.alignX === 'end' ? region.x1 - panel.width : (region.x0 + region.x1 - panel.width) / 2;
    const y =
      region.alignY === 'end'
        ? Math.max(region.y0, region.y1 - panel.height)
        : THREE.MathUtils.clamp((region.centerY ?? V.top + V.height / 2) - panel.height / 2, region.y0, Math.max(region.y0, region.y1 - panel.height));
    panel.setPosition(x, y);
    if (this.layout.monologue) {
      // The tail points at Janet's head where she will stand.
      const head = this.n.stage.projectToScreen(this.layout.position.clone().setY(this.n.janet.height * 0.9), this.n.stage.layoutCamera());
      panel.setTail(head.x - x);
    }
    panel.time = time;
    panel.update(0);
    panel.group.visible = !this.hidden;
    this.n.screen.add(panel.group);
    return panel;
  }

  /** A couple of sparkles at each word as it starts to appear. */
  #sparkleWords() {
    const panel = this.panel;
    const started = panel.startedCount();
    if (this.hidden || this.n.reducedMotion) {
      this.#sparkled = started;
      return;
    }
    let budget = 14; // finishing a reveal early would otherwise burst every word at once
    while (this.#sparkled < started) {
      const word = panel.wordCenters[this.#sparkled++];
      if (budget-- <= 0) continue;
      this.n.sparkles.emit(panel.x + word.x, panel.y + word.y, { count: 2, spread: word.w / 2, spreadY: 5, speed: 22, life: 0.75, size: 11, up: 24 });
    }
  }
}

/** Soft beam and floor glow over Janet, faded in for "janet" steps. */
function createSpotlight() {
  const group = new THREE.Group();
  group.name = 'janetSpotlight';
  const uniforms = { uOpacity: { value: 0 }, uColor: { value: new THREE.Vector3(0.7, 0.88, 1.0) } };
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 1.05, 5.4, 40, 1, true),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        varying float vY;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vY = uv.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying float vY;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float facing = pow(abs(dot(vNormal, vView)), 2.0);
          float a = facing * mix(0.2, 0.05, vY) * uOpacity;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  beam.position.y = 2.7;
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 48),
    new THREE.MeshBasicMaterial({
      map: radialTexture('janet-spot-blue', [
        [0, 'rgba(190,228,255,0.9)'],
        [0.5, 'rgba(140,200,255,0.35)'],
        [1, 'rgba(0,0,0,0)'],
      ]),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0,
    }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.006;
  glow.renderOrder = -1;
  group.add(beam, glow);
  group.visible = false;
  return {
    group,
    set(opacity, position) {
      group.visible = opacity > 0.01;
      uniforms.uOpacity.value = opacity;
      glow.material.opacity = 0.6 * opacity;
      group.position.set(position.x, 0, position.z);
    },
  };
}

function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function dampAngle(current, target, lambda, dt) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}
