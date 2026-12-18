import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { createCharacter } from '../../characters/Character.js';
import { disposeObject } from '../../three/Stage.js';
import '../../animation/moves.sisyphus.js';

/**
 * SISYPHUS BACKDROP: shown behind Janet's narration on steps whose JSON has
 * "backdrop": { "id": "sisyphus", "speech": "..." }.
 *
 * A simple low-poly mountain stands between Janet's two spots (bottom
 * centre of the free screen area). Sisyphus pushes a boulder up its long
 * slope; near the top the boulder rolls back down, he slumps, trudges down
 * after it (on the front side of the slope, so he never walks through it),
 * steps behind it and starts again. The loop takes about 18 seconds.
 *
 * Speech: while a part of Janet's text that mentions Sisyphus is on screen,
 * a speech bubble with the step's "speech" text appears over his head (HTML
 * in the label layer, like the name labels). The text comes from the JSON
 * only; until the authors write it, it is [PLACEHOLDER].
 *
 * Placement follows the screen layout (see place()): the whole scene is
 * scaled so it fills a fixed share of the free area, on every screen shape.
 */

// Mountain profile in meters (before the scene is scaled to the screen).
const FOOT = new THREE.Vector2(-4.2, 0); // where the long slope meets the ground
const PEAK = new THREE.Vector2(0.9, 3.3);
const RIGHT_FOOT = new THREE.Vector2(3.4, 0);
const DEPTH = 1.9;
const BEVEL = 0.1;
const BOULDER_R = 0.5;
const AHEAD = 1.3; // along the path from Sisyphus's feet to the boulder's contact point

const SLOPE = PEAK.clone().sub(FOOT);
const SLOPE_LEN = SLOPE.length();
const UP = SLOPE.clone().normalize();
const NORMAL = new THREE.Vector2(-UP.y, UP.x);

// Path positions (meters along the ground, then up the slope; negative = flat ground left of the foot).
const BOULDER_REST = -0.45;
const START = BOULDER_REST - AHEAD;
const TOP = SLOPE_LEN - AHEAD - 0.3;
const FRONT_LANE = 0.62; // z of the way down, in front of the boulder's lane

// Loop timing, seconds.
const PUSH_SPEED = 0.62;
const ROLL_SECONDS = 2.1;
const SLUMP_SECONDS = 1.5;
const WALK_SPEED = 1.15;
const TURN_SECONDS = 0.7;

const SCENE_MIN_X = FOOT.x + START - 0.6;
const SCENE_MAX_X = RIGHT_FOOT.x + 0.3;
const SCENE_HEIGHT = PEAK.y + 2.2; // the peak plus room for the label and bubble

/** Matches the lines that make Sisyphus speak: any part of Janet's text that names him. */
export const SISYPHUS_MENTION = /Sisyphus/;

/** Point on the path at s (meters), on the surface (bevel included). */
function pathPoint(s, target = new THREE.Vector2()) {
  if (s <= 0) return target.set(FOOT.x + s, 0);
  const along = Math.min(s, SLOPE_LEN);
  return target.copy(FOOT).addScaledVector(UP, along).addScaledVector(NORMAL, BEVEL);
}

function pathNormal(s, target = new THREE.Vector2()) {
  return s <= 0 ? target.set(0, 1) : target.copy(NORMAL);
}

export function createSisyphusBackdrop(stage, spec = {}) {
  const reducedMotion = stage.reducedMotion;
  const group = new THREE.Group();
  group.name = 'sisyphusBackdrop';
  const scene = new THREE.Group(); // centred horizontally inside `group`
  scene.position.x = -(SCENE_MIN_X + SCENE_MAX_X) / 2;
  group.add(scene);

  // ---- mountain -----------------------------------------------------------------
  const shape = new THREE.Shape();
  shape.moveTo(FOOT.x, FOOT.y);
  shape.lineTo(PEAK.x, PEAK.y);
  shape.lineTo(PEAK.x + 0.55, PEAK.y - 0.55);
  shape.lineTo(PEAK.x + 0.9, PEAK.y - 0.7);
  shape.lineTo(PEAK.x + 1.5, PEAK.y - 1.75);
  shape.lineTo(PEAK.x + 1.9, PEAK.y - 2.05);
  shape.lineTo(RIGHT_FOOT.x, RIGHT_FOOT.y);
  shape.closePath();
  const rockGeometry = new THREE.ExtrudeGeometry(shape, {
    depth: DEPTH,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 1,
  });
  rockGeometry.translate(0, 0, -DEPTH / 2);
  const mountain = new THREE.Mesh(rockGeometry, [
    // Faces: the front and back (in shade toward the camera) get a little self-light so the rock stays light grey.
    new THREE.MeshStandardMaterial({ color: '#b7aca2', emissive: '#4a433d', roughness: 0.95, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#d9cdbf', emissive: '#2a2622', roughness: 0.92, flatShading: true }),
  ]);
  mountain.name = 'mountain';
  scene.add(mountain);

  // A few loose stones at the foot so it reads as rock, not a ramp.
  const stoneMaterial = new THREE.MeshStandardMaterial({ color: '#9b8f85', roughness: 0.95, flatShading: true });
  const stoneGeometry = new THREE.DodecahedronGeometry(1, 0);
  for (const [x, z, r] of [
    [RIGHT_FOOT.x + 0.1, 0.55, 0.22],
    [RIGHT_FOOT.x - 0.5, -0.7, 0.16],
    [FOOT.x - 0.2, -0.75, 0.18],
    [0.4, 1.0, 0.14],
  ]) {
    const stone = new THREE.Mesh(stoneGeometry, stoneMaterial);
    stone.position.set(x, r * 0.6, z);
    stone.scale.set(r * 1.3, r, r);
    stone.rotation.set(x, z, r * 9);
    scene.add(stone);
  }

  // ---- boulder ------------------------------------------------------------------
  const boulder = new THREE.Mesh(
    new THREE.IcosahedronGeometry(BOULDER_R, 1),
    new THREE.MeshStandardMaterial({ color: '#8a8178', emissive: '#211d1a', roughness: 0.9, flatShading: true }),
  );
  boulder.name = 'boulder';
  scene.add(boulder);

  // ---- Sisyphus -----------------------------------------------------------------
  const sisyphus = createCharacter('sisyphus');
  sisyphus.shadow.visible = false; // a flat blob would cut into the slope
  sisyphus.showLabel(false);
  scene.add(sisyphus.root);

  const bubbleElement = document.createElement('div');
  bubbleElement.className = 'speech-bubble';
  const bubbleText = document.createElement('div');
  bubbleText.className = 'speech-bubble__inner';
  bubbleElement.append(bubbleText);
  const bubble = new CSS2DObject(bubbleElement);
  bubble.name = 'sisyphusSpeech';
  bubble.center.set(0.5, 1);
  bubble.position.set(0, sisyphus.height + 0.18, 0);
  bubble.visible = false;
  sisyphus.root.add(bubble);

  // ---- state --------------------------------------------------------------------
  let phase = 'push';
  let t = 0;
  let s = reducedMotion ? (START + TOP) * 0.5 : START; // Sisyphus on the path
  let sb = s + AHEAD; // boulder contact point on the path
  let rollFrom = 0;
  let lane = 0;
  let yaw = Math.PI / 2;
  let targetYaw = yaw;
  let show = 0; // pop in/out
  let showTarget = 1;
  let speaking = false;
  let text = '';
  let disposed = false;
  let placed = false; // hidden until place() has put it on screen

  const p2 = new THREE.Vector2();
  const n2 = new THREE.Vector2();
  const place2 = (object, s2, lift, z) => {
    pathPoint(s2, p2);
    pathNormal(s2, n2);
    object.position.set(p2.x + n2.x * lift, p2.y + n2.y * lift, z);
  };

  sisyphus.play('sisyphus-push', { fade: 0 });
  if (reducedMotion) sisyphus.setTimeScale(0);

  function setSpec(next = {}) {
    text = typeof next.speech === 'string' ? next.speech : '';
    bubbleText.textContent = text;
    // The live region in the step reads the bubble too; this layer is aria-hidden.
  }
  setSpec(spec);

  function step(dt) {
    if (reducedMotion) return;
    t += dt;
    if (phase === 'push') {
      s = Math.min(TOP, s + PUSH_SPEED * dt);
      sb = s + AHEAD;
      if (s >= TOP) {
        phase = 'roll';
        t = 0;
        rollFrom = sb;
        sisyphus.play('sisyphus-slump', { returnTo: null });
      }
    } else if (phase === 'roll') {
      // The boulder slips back: it speeds up down the slope and settles on the flat ground.
      const k = Math.min(1, t / ROLL_SECONDS);
      const eased = k < 0.8 ? 0.9 * (k / 0.8) ** 2 : 0.9 + 0.1 * (1 - (1 - (k - 0.8) / 0.2) ** 2);
      sb = rollFrom + (BOULDER_REST - rollFrom) * eased;
      if (t >= SLUMP_SECONDS) {
        targetYaw = -Math.PI / 2;
        lane = Math.min(FRONT_LANE, lane + dt * 1.6);
      }
      if (k >= 1 && t >= SLUMP_SECONDS + 0.3) {
        phase = 'down';
        t = 0;
        sisyphus.play('sisyphus-trudge');
      }
    } else if (phase === 'down') {
      lane = Math.min(FRONT_LANE, lane + dt * 1.6);
      s = Math.max(START, s - WALK_SPEED * dt);
      if (s <= START) {
        phase = 'turn';
        t = 0;
        targetYaw = Math.PI / 2;
        sisyphus.play('sisyphus-push', { fade: 0.5 });
      }
    } else if (phase === 'turn') {
      lane = Math.max(0, lane - dt * (FRONT_LANE / TURN_SECONDS));
      if (t >= TURN_SECONDS) {
        lane = 0;
        phase = 'push';
        t = 0;
      }
    }
  }

  return {
    id: 'sisyphus',
    group,
    character: sisyphus,
    setSpec,

    /** True when a part's words (not its citation) should make Sisyphus speak. */
    mentions(part) {
      return SISYPHUS_MENTION.test(String(part?.spoken ?? ''));
    },

    speak(on) {
      speaking = Boolean(on) && text.trim() !== '';
      bubbleElement.classList.toggle('is-visible', speaking);
    },

    get speechText() {
      return text;
    },

    /**
     * Places and scales the scene at the bottom centre of the free area.
     * Returns the screen y (CSS px) of the scene's top, bubble included, so the
     * narrator can keep Janet's text above it.
     */
    place(view, camera, wide) {
      const x = view.left + view.width / 2;
      const baseY = view.top + view.height * (wide ? 0.86 : 0.92);
      const base = stage.screenToFloor(x, baseY, camera) ?? new THREE.Vector3(0, 0, 2);
      base.z = THREE.MathUtils.clamp(base.z, -4, 3.4);
      group.position.copy(base);
      group.rotation.y = Math.atan2(camera.position.x - base.x, camera.position.z - base.z);
      // Measure at scale 1, then scale to the share of the screen the scene may use.
      const halfWidth = (SCENE_MAX_X - SCENE_MIN_X) / 2;
      const right = new THREE.Vector3(Math.cos(group.rotation.y), 0, -Math.sin(group.rotation.y));
      const a = stage.projectToScreen(base.clone().addScaledVector(right, -halfWidth), camera);
      const b = stage.projectToScreen(base.clone().addScaledVector(right, halfWidth), camera);
      const top = stage.projectToScreen(base.clone().setY(PEAK.y), camera);
      const widthPx = Math.max(1, Math.abs(b.x - a.x));
      const heightPx = Math.max(1, baseY - top.y);
      const wantWidth = view.width * (wide ? 0.32 : 0.46);
      const wantHeight = view.height * (wide ? 0.36 : 0.24);
      const scale = Math.min(wantWidth / widthPx, wantHeight / heightPx);
      this.scale = scale;
      placed = true;
      group.scale.setScalar(Math.max(0.001, scale * easeOutBack(show)));
      group.updateMatrixWorld(true);
      const room = stage.projectToScreen(base.clone().setY(SCENE_HEIGHT * scale), camera).y;
      return Math.min(room, baseY - heightPx * scale - 70);
    },

    update(dt) {
      step(dt);
      show += (showTarget - show) * Math.min(1, dt * (reducedMotion ? 30 : 5));
      if (Math.abs(showTarget - show) < 0.002) show = showTarget;
      group.scale.setScalar(Math.max(0.001, (this.scale ?? 1) * easeOutBack(show)));
      group.visible = placed && show > 0.01;
      sisyphus.showLabel(show > 0.98 && !speaking);
      bubble.visible = show > 0.98; // shown/hidden by its CSS class, so it can fade

      yaw = dampAngle(yaw, targetYaw, 6, dt);
      sisyphus.root.rotation.y = yaw;
      place2(sisyphus.root, s, 0, lane);
      place2(boulder, sb, BOULDER_R, 0);
      boulder.rotation.z = -sb / BOULDER_R;
      sisyphus.update(dt);
    },

    /** Starts leaving; `finished` turns true once it has shrunk away. */
    leave() {
      showTarget = 0;
      this.speak(false);
    },

    get finished() {
      return showTarget === 0 && show === 0;
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      bubble.removeFromParent();
      bubbleElement.remove();
      sisyphus.dispose();
      group.removeFromParent();
      disposeObject(group);
      stoneGeometry.dispose();
    },
  };
}

function easeOutBack(x) {
  if (x >= 1) return 1;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function dampAngle(current, target, lambda, dt) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}
