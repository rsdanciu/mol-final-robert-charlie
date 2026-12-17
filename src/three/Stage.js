import * as THREE from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { Emitter } from '../core/emitter.js';
import { RENDER } from '../core/config.js';

/** Default camera framing (scene units are meters; figures are ~1.7 m tall). */
export const DEFAULT_CAMERA = Object.freeze({ position: [0, 1.55, 7.2], target: [0, 1.05, 0], fov: 40 });

/** Scenes are framed for this aspect; narrower screens widen the FOV so nothing important is cropped. */
const REFERENCE_ASPECT = 1.6;
const MAX_FOV = 75;
/**
 * Frame limiter: skip a display frame if less than this fraction of the target
 * interval has passed. 0.66 keeps 60-90 Hz displays at full rate (no stutter from
 * timing jitter) and halves 120 Hz+ displays to ~60 fps.
 */
const FRAME_SKIP_RATIO = 0.66;

/**
 * Owns the WebGL renderer, the CSS2D label renderer, the scene, the camera and
 * the one render loop for the whole app.
 *
 * The loop runs only while nothing has asked it to pause. Each system adds and
 * removes its own named reason, so they never undo each other:
 *   'hidden'  – browser tab is hidden (visibilitychange)
 *   'video'   – a video step is playing (VideoPlayer)
 *   'context' – the WebGL context was lost (GPU reset); resumes when restored
 *
 * Per-frame work: stage.addUpdate(fn) → fn(dt, elapsed), dt in seconds.
 * Step content (animations, interactions) goes in stage.content and is
 * cleared between steps.
 */
export class Stage extends Emitter {
  available = true;
  fps = 0;
  frameMs = 0;
  elapsed = 0;
  /** Gentle idle camera sway; turned off automatically for prefers-reduced-motion. */
  drift = true;

  #updates = new Set();
  #reasons = new Set();
  #started = false;
  #running = false;
  #last = 0;
  #frameInterval = RENDER.targetFps > 0 ? 1000 / RENDER.targetFps : 0;
  #frames = 0;
  #cpuMs = 0;
  #statsStart = 0;
  #fovBase = DEFAULT_CAMERA.fov;
  #size = { width: 1, height: 1 };
  #insetTarget = { left: 0, right: 0, top: 0, bottom: 0 };
  #inset = { left: 0, right: 0, top: 0, bottom: 0 };
  #cam = {
    from: { p: new THREE.Vector3(), t: new THREE.Vector3(), fov: DEFAULT_CAMERA.fov },
    to: { p: new THREE.Vector3(), t: new THREE.Vector3(), fov: DEFAULT_CAMERA.fov },
    base: { p: new THREE.Vector3(), t: new THREE.Vector3(), fov: DEFAULT_CAMERA.fov },
    progress: 1,
    duration: 0,
  };

  constructor({ container, labelContainer }) {
    super();
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(pixelRatio());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.domElement.className = 'label-layer';
    labelContainer.appendChild(this.labelRenderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(DEFAULT_CAMERA.fov, 1, 0.1, 200);
    this.content = new THREE.Group();
    this.content.name = 'stepContent';
    this.scene.add(this.content);

    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.setCameraPose(DEFAULT_CAMERA, 0);

    window.addEventListener('resize', this.#onResize);
    document.addEventListener('visibilitychange', this.#onVisibility);
    this.renderer.domElement.addEventListener('webglcontextlost', this.#onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.#onContextRestored);
    if (document.hidden) this.#reasons.add('hidden');
    this.#onResize();
  }

  // ---- loop control ------------------------------------------------------

  start() {
    this.#started = true;
    this.#sync();
  }

  pause(reason) {
    this.#reasons.add(reason);
    this.#sync();
  }

  resume(reason) {
    this.#reasons.delete(reason);
    this.#sync();
  }

  get running() {
    return this.#running;
  }

  get pauseReasons() {
    return [...this.#reasons];
  }

  addUpdate(fn) {
    this.#updates.add(fn);
    return () => this.#updates.delete(fn);
  }

  removeUpdate(fn) {
    this.#updates.delete(fn);
  }

  /** Draws one frame without advancing time (used while paused, e.g. after a resize). */
  renderOnce() {
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  }

  /** Removes and disposes everything in stage.content (called between steps). */
  clearContent() {
    for (const child of [...this.content.children]) {
      this.content.remove(child);
      disposeObject(child);
    }
  }

  // ---- camera --------------------------------------------------------------

  /**
   * Moves the camera to { position:[x,y,z], target:[x,y,z], fov? } over
   * `duration` seconds (0 = cut). Steps call this instead of moving the camera
   * directly so that leaving a step can always ease back to DEFAULT_CAMERA.
   */
  setCameraPose({ position, target, fov }, duration = 0.8) {
    const cam = this.#cam;
    cam.to.p.fromArray(position);
    cam.to.t.fromArray(target);
    cam.to.fov = fov ?? cam.to.fov;
    if (duration <= 0) {
      cam.base.p.copy(cam.to.p);
      cam.base.t.copy(cam.to.t);
      cam.base.fov = cam.to.fov;
      cam.progress = 1;
      this.#applyCamera();
      return;
    }
    cam.from.p.copy(cam.base.p);
    cam.from.t.copy(cam.base.t);
    cam.from.fov = cam.base.fov;
    cam.progress = 0;
    cam.duration = duration;
  }

  resetCamera(duration = 0.8) {
    this.setCameraPose(DEFAULT_CAMERA, duration);
  }

  /**
   * Tells the stage which parts of the window are covered by UI (CSS pixels).
   * The camera projection is shifted and widened so the scene is framed in
   * the uncovered area instead of behind the sidebar or step card. Changes
   * are eased while the loop runs and applied at once while it is paused.
   */
  setViewInset({ left = 0, right = 0, top = 0, bottom = 0 }) {
    Object.assign(this.#insetTarget, { left, right, top, bottom });
    if (!this.#running) {
      Object.assign(this.#inset, this.#insetTarget);
      this.#updateProjection();
      this.renderOnce();
    }
  }

  // ---- internals -----------------------------------------------------------

  #sync() {
    const shouldRun = this.#started && this.#reasons.size === 0;
    if (shouldRun === this.#running) return;
    this.#running = shouldRun;
    if (shouldRun) {
      this.#last = 0; // first frame after a pause uses a nominal dt (no jump)
      this.#frames = 0;
      this.#cpuMs = 0;
      this.#statsStart = performance.now();
      this.renderer.setAnimationLoop(this.#frame);
    } else {
      this.renderer.setAnimationLoop(null);
      this.fps = 0;
    }
    this.emit('runstate', { running: shouldRun, reasons: this.pauseReasons });
  }

  #frame = (time) => {
    if (this.#frameInterval > 0 && this.#last > 0 && time - this.#last < this.#frameInterval * FRAME_SKIP_RATIO) {
      return;
    }
    const cpuStart = performance.now();
    const dt = this.#last > 0 ? Math.min((time - this.#last) / 1000, RENDER.maxDeltaSeconds) : 1 / 60;
    this.#last = time;
    this.elapsed += dt;

    this.#updateCamera(dt);
    for (const fn of this.#updates) {
      try {
        fn(dt, this.elapsed);
      } catch (err) {
        console.error('[stage] A per-frame update threw and was removed:', err);
        this.#updates.delete(fn);
      }
    }
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);

    this.#frames++;
    this.#cpuMs += performance.now() - cpuStart;
    const span = time - this.#statsStart;
    if (span >= 500) {
      this.fps = Math.round((this.#frames * 1000) / span);
      this.frameMs = this.#cpuMs / this.#frames;
      this.#frames = 0;
      this.#cpuMs = 0;
      this.#statsStart = time;
    }
  };

  #updateCamera(dt) {
    // Ease the view inset toward its target (exponential smoothing, ~0.25 s).
    let insetMoved = false;
    const k = 1 - Math.exp(-dt * 12);
    for (const side of ['left', 'right', 'top', 'bottom']) {
      const diff = this.#insetTarget[side] - this.#inset[side];
      if (Math.abs(diff) > 0.5) {
        this.#inset[side] += diff * k;
        insetMoved = true;
      } else if (diff !== 0) {
        this.#inset[side] = this.#insetTarget[side];
        insetMoved = true;
      }
    }
    if (insetMoved) this.#updateProjection();

    const cam = this.#cam;
    if (cam.progress < 1) {
      cam.progress = Math.min(1, cam.progress + dt / cam.duration);
      const k = easeInOutCubic(cam.progress);
      cam.base.p.lerpVectors(cam.from.p, cam.to.p, k);
      cam.base.t.lerpVectors(cam.from.t, cam.to.t, k);
      cam.base.fov = cam.from.fov + (cam.to.fov - cam.from.fov) * k;
    }
    this.#applyCamera();
  }

  #applyCamera() {
    const { base } = this.#cam;
    this.camera.position.copy(base.p);
    if (this.drift && !this.reducedMotion) {
      const t = this.elapsed;
      this.camera.position.x += Math.sin(t * 0.13) * 0.12;
      this.camera.position.y += Math.sin(t * 0.17) * 0.05;
    }
    this.camera.lookAt(base.t);
    if (base.fov !== this.#fovBase) {
      this.#fovBase = base.fov;
      this.#updateProjection();
    }
  }

  /**
   * Projection = the pose's vertical FOV, framed inside the uncovered part of
   * the window (see setViewInset), widened on screens narrower than
   * REFERENCE_ASPECT so the sides of the scene are not cropped.
   */
  #updateProjection() {
    const { width, height } = this.#size;
    const inset = this.#inset;
    const visibleW = Math.max(1, width - inset.left - inset.right);
    const visibleH = Math.max(1, height - inset.top - inset.bottom);
    const visibleAspect = visibleW / visibleH;
    const toRad = THREE.MathUtils.degToRad;

    let fov = this.#fovBase;
    if (visibleAspect < REFERENCE_ASPECT) {
      fov = THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(toRad(fov) / 2) * REFERENCE_ASPECT) / visibleAspect));
    }
    fov = Math.min(fov, MAX_FOV);
    // Grow the full-canvas FOV so `fov` spans just the visible height, then shift its centre.
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(toRad(fov) / 2) * height) / visibleH));
    this.camera.aspect = width / height;
    const dx = (inset.left - inset.right) / 2;
    const dy = (inset.top - inset.bottom) / 2;
    if (dx !== 0 || dy !== 0) this.camera.setViewOffset(width, height, -dx, -dy, width, height);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  #onResize = () => {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.#size = { width, height };
    this.renderer.setPixelRatio(pixelRatio()); // DPR changes when a window moves between monitors
    this.renderer.setSize(width, height);
    this.labelRenderer.setSize(width, height);
    this.#updateProjection();
    // Resizing clears the canvas; redraw once so a paused stage never shows a blank frame.
    if (!this.#running) this.renderOnce();
  };

  #onVisibility = () => {
    if (document.hidden) this.pause('hidden');
    else this.resume('hidden');
  };

  #onContextLost = (event) => {
    event.preventDefault(); // allows the browser to restore the context
    console.warn('[stage] WebGL context lost; rendering paused until it is restored.');
    this.pause('context');
  };

  #onContextRestored = () => {
    console.info('[stage] WebGL context restored.');
    this.resume('context');
  };

  dispose() {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this.#onResize);
    document.removeEventListener('visibilitychange', this.#onVisibility);
    this.clearContent();
    this.renderer.dispose();
  }
}

/** Stand-in used when WebGL is unavailable, so text and video steps still work. */
export class NullStage extends Emitter {
  available = false;
  fps = 0;
  frameMs = 0;
  running = false;
  pauseReasons = ['no-webgl'];
  drift = false;
  start() {}
  pause() {}
  resume() {}
  addUpdate() {
    return () => {};
  }
  removeUpdate() {}
  renderOnce() {}
  clearContent() {}
  setCameraPose() {}
  resetCamera() {}
  setViewInset() {}
}

export function createStage(options) {
  try {
    return new Stage(options);
  } catch (err) {
    console.error('[stage] WebGL is unavailable; 3D steps will be skipped.', err);
    return new NullStage();
  }
}

function pixelRatio() {
  return Math.min(window.devicePixelRatio || 1, RENDER.maxPixelRatio);
}

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Frees GPU memory for an object tree. Shared geometry/material caches opt out with userData.shared. */
export function disposeObject(root) {
  root.traverse((obj) => {
    // CSS2D labels: their DOM element must be removed explicitly or it stays on screen.
    if (obj.isCSS2DObject && obj.element?.parentNode) obj.element.remove();
    if (obj.geometry && !obj.geometry.userData?.shared) obj.geometry.dispose();
    const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of materials) {
      if (m.userData?.shared) continue;
      if (m.map && !m.map.userData?.shared) m.map.dispose();
      m.dispose();
    }
  });
}
