import * as THREE from 'three';
import { shadowTexture } from '../three/textures.js';

/**
 * The ONE shared stylized figure that every character is built from.
 *
 * Joint hierarchy (every character has exactly these names):
 *
 *   root (character Group, placed in the world by scene code)
 *   └─ hips
 *      ├─ spine
 *      │  ├─ head
 *      │  ├─ upperArmL ─ lowerArmL ─ (handL socket)
 *      │  └─ upperArmR ─ lowerArmR ─ (handR socket)
 *      ├─ upperLegL ─ lowerLegL
 *      └─ upperLegR ─ lowerLegR
 *
 * Conventions that make every animation clip reusable on every character:
 *  - The figure faces +Z. Its LEFT side is +X ("L" joints), its right is -X.
 *  - Every joint's rest rotation is identity: standing straight, arms down.
 *    Clips therefore store rotations relative to that same rest pose.
 *  - Joint names are camelCase because three.js animation tracks reserve "."
 *    in node names ("upperArmL.quaternion" is a valid track name).
 *  - Characters differ only in proportions (lengths/widths) and colors; the
 *    joint names, axes and rest pose never change.
 *  - Sockets (handL/handR) are attachment points for props such as a sword.
 *    They are children of the lower arms, so props follow the hands.
 *  - Optional `style` details (hair, skirt, shirt collar, detailed face,
 *    buttons) are extra meshes on the same joints. They never add joints, so
 *    every move still plays on every character.
 */
export const JOINTS = Object.freeze([
  'hips',
  'spine',
  'head',
  'upperArmL',
  'lowerArmL',
  'upperArmR',
  'lowerArmR',
  'upperLegL',
  'lowerLegL',
  'upperLegR',
  'lowerLegR',
]);

export const SOCKETS = Object.freeze(['handL', 'handR']);

/** Lengths in meters before `scale` is applied. Characters override any subset. */
export const DEFAULT_PROPORTIONS = Object.freeze({
  scale: 1,
  legUpper: 0.42,
  legLower: 0.42,
  legRadius: 0.075,
  hipWidth: 0.2, // distance between the two hip joints
  torso: 0.5,
  torsoWidth: 0.36,
  torsoDepth: 0.22,
  shoulderWidth: 0.44, // distance between the two shoulder joints
  armUpper: 0.3,
  armLower: 0.28,
  armRadius: 0.055,
  neck: 0.07,
  head: 0.27, // diameter
});

/**
 * Neutral defaults. Skin uses one abstract cool grey for every figure on
 * purpose (see CLAUDE.md, "Character design"); the authors can change it.
 */
export const DEFAULT_COLORS = Object.freeze({
  skin: '#b9bfcc',
  top: '#6c7a96',
  bottom: '#2a2f45',
  accent: '#e8ecf5',
  // Optional, default to the colors above: sleeves → top, legs (lower legs) → bottom,
  // shoes → accent, collar → accent. hair and lips are used only by the matching style options.
  hair: '#2b2118',
  lips: '#8a4a5c',
});

/**
 * Optional extra detail. Defaults keep the original simple mannequin.
 *   hair:    null | 'gathered'   (crown, sides and back, a side-swept fringe, low ponytail)
 *   skirt:   false | true        (A-line skirt from the waist to the knees)
 *   collar:  'ring' | 'shirt'    (accent ring, or shirt collar points with a shirt front)
 *   face:    'simple' | 'detailed' (eyes only, or eyes with highlights, brows, nose, smile)
 *   buttons: 0..n                (small buttons down the front of the top)
 */
export const DEFAULT_STYLE = Object.freeze({ hair: null, skirt: false, collar: 'ring', face: 'simple', buttons: 0 });

const ANKLE_HEIGHT = 0.065;
const FOOT_RADIUS = 0.045;

// Geometry is cached by size and shared by every character (never disposed per character).
const geometryCache = new Map();
function cached(key, create) {
  if (!geometryCache.has(key)) {
    const geometry = create();
    geometry.userData.shared = true;
    geometryCache.set(key, geometry);
  }
  return geometryCache.get(key);
}
const capsule = (r, h) => cached(`capsule:${r.toFixed(4)}:${h.toFixed(4)}`, () => new THREE.CapsuleGeometry(r, Math.max(0.001, h), 6, 16));
const sphere = (r) => cached(`sphere:${r.toFixed(4)}`, () => new THREE.SphereGeometry(r, 24, 16));
const plane = () => cached('plane', () => new THREE.PlaneGeometry(1, 1));

/**
 * Builds a figure. Each figure gets its own materials (so one character can
 * flash, fade or recolor without affecting others); geometry is shared.
 *
 * @returns {{ root: THREE.Group, joints: Record<string, THREE.Object3D>,
 *   sockets: Record<string, THREE.Object3D>, materials: Record<string, THREE.Material>,
 *   shadow: THREE.Mesh, height: number, proportions: object,
 *   rest: Record<string, { position: THREE.Vector3, quaternion: THREE.Quaternion }> }}
 */
export function buildFigure({ proportions = {}, colors = {}, style = {} } = {}) {
  const p = { ...DEFAULT_PROPORTIONS, ...proportions };
  const c = { ...DEFAULT_COLORS, ...colors };
  const st = { ...DEFAULT_STYLE, ...style };
  const L = (v) => v * p.scale;

  const materials = {
    skin: surface(c.skin),
    top: surface(c.top),
    bottom: surface(c.bottom),
    accent: surface(c.accent),
    sleeves: surface(c.sleeves ?? c.top),
    legs: surface(c.legs ?? c.bottom),
    shoes: surface(c.shoes ?? c.accent),
    collar: surface(c.collar ?? c.accent),
    hair: new THREE.MeshStandardMaterial({ color: c.hair, roughness: 0.48, metalness: 0.05, side: THREE.DoubleSide }),
    lips: surface(c.lips),
    eye: new THREE.MeshBasicMaterial({ color: '#141824' }),
    eyeLight: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    shadow: new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
  };

  const joints = {};
  const sockets = {};
  const addJoint = (name, parent, x, y, z = 0) => {
    const j = new THREE.Object3D();
    j.name = name;
    j.position.set(x, y, z);
    parent.add(j);
    joints[name] = j;
    return j;
  };
  const addPart = (parent, geometry, material, y = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    parent.add(mesh);
    return mesh;
  };
  /** A limb capsule that starts slightly above its joint and ends exactly at the next joint. */
  const addLimb = (parent, radius, length, material) =>
    addPart(parent, capsule(radius, Math.max(0.001, length - radius)), material, -(length - radius) / 2);

  const root = new THREE.Group();

  // Hips sit at leg length + ankle height so the feet touch y = 0.
  const hipY = L(p.legUpper) + L(p.legLower) + L(ANKLE_HEIGHT);
  const hips = addJoint('hips', root, 0, hipY);
  addPart(hips, capsule(L(p.legRadius * 1.3), L(p.hipWidth)), materials.bottom).rotation.z = Math.PI / 2;

  // Torso: a capsule flattened front-to-back.
  const spine = addJoint('spine', hips, 0, L(0.04));
  const torsoRadius = L(p.torsoWidth) / 2;
  const torso = addPart(spine, capsule(torsoRadius, Math.max(0.001, L(p.torso) - 2 * torsoRadius)), materials.top, L(p.torso) / 2);
  torso.scale.z = p.torsoDepth / p.torsoWidth;
  // Neck plus a collar.
  addPart(spine, capsule(L(0.045), L(p.neck)), materials.skin, L(p.torso) + L(p.neck) / 2 - L(0.02));
  /** Approximate depth of the torso surface in front of the spine at height y (for details on the chest). */
  const frontZ = (y) => {
    const capCentre = L(p.torso) - torsoRadius;
    const dy = Math.max(0, y - capCentre, torsoRadius - y);
    return Math.sqrt(Math.max(0, torsoRadius ** 2 - dy ** 2)) * (p.torsoDepth / p.torsoWidth);
  };
  if (st.collar === 'shirt') {
    // Two collar points around the neck and a V of shirt showing under the top.
    for (const sx of [1, -1]) {
      const wing = addPart(spine, sphere(L(0.042)), materials.collar, L(p.torso) - L(0.02));
      wing.position.set(sx * L(0.04), L(p.torso) - L(0.025), frontZ(L(p.torso) - L(0.025)) * 0.75);
      wing.scale.set(1.25, 0.42, 0.75);
      wing.rotation.set(0.5, 0, sx * 0.55);
    }
    const front = addPart(spine, sphere(L(0.06)), materials.collar, L(p.torso) - L(0.075));
    front.position.z = frontZ(L(p.torso) - L(0.075)) - L(0.012);
    front.scale.set(0.75, 1.3, 0.3);
  } else {
    addPart(spine, sphere(L(0.07)), materials.accent, L(p.torso) - L(0.015)).scale.set(1.5, 0.45, 1.2);
  }
  for (let i = 0; i < st.buttons; i++) {
    const y = L(p.torso) * (0.6 - i * 0.14);
    const button = addPart(spine, sphere(L(0.011)), materials.eye, y);
    button.position.z = frontZ(y) + L(0.004);
  }

  // Head with two small eyes on the +Z side so facing direction is readable.
  const head = addJoint('head', spine, 0, L(p.torso) + L(p.neck));
  const headRadius = L(p.head) / 2;
  const R = headRadius;
  addPart(head, sphere(R), materials.skin, R).scale.set(0.92, 1, 0.96);
  if (st.face === 'detailed') {
    for (const side of [1, -1]) {
      const eye = new THREE.Mesh(sphere(R * 0.12), materials.eye);
      eye.position.set(side * R * 0.33, R * 1.05, R * 0.82);
      eye.scale.set(1, 1.15, 0.6);
      head.add(eye);
      const glint = new THREE.Mesh(sphere(R * 0.035), materials.eyeLight);
      glint.position.set(side * R * 0.33 + R * 0.035, R * 1.1, R * 0.9);
      head.add(glint);
      const brow = new THREE.Mesh(capsule(R * 0.028, R * 0.17), materials.hair);
      brow.position.set(side * R * 0.33, R * 1.34, R * 0.82);
      brow.rotation.set(-0.35, 0, Math.PI / 2 - side * 0.14);
      head.add(brow);
    }
    const nose = new THREE.Mesh(sphere(R * 0.075), materials.skin);
    nose.position.set(0, R * 0.86, R * 0.94);
    nose.scale.set(0.8, 1, 0.85);
    head.add(nose);
    const smile = new THREE.Mesh(
      cached(`smile:${R.toFixed(4)}`, () => new THREE.TorusGeometry(R * 0.2, R * 0.03, 6, 20, Math.PI)),
      materials.lips,
    );
    smile.position.set(0, R * 0.66, R * 0.84);
    smile.rotation.set(-0.3, 0, Math.PI); // lower half of the ring: a smile
    head.add(smile);
  } else {
    for (const side of [1, -1]) {
      const eye = new THREE.Mesh(sphere(R * 0.11), materials.eye);
      eye.position.set(side * R * 0.36, R * 1.08, R * 0.86);
      head.add(eye);
    }
  }
  if (st.hair === 'gathered') addGatheredHair(head, R, materials, cached);

  // Arms (L = +X). Shoulders sit just under the top of the torso.
  const shoulderY = L(p.torso) - L(p.armRadius) * 1.4;
  for (const [side, sx] of [['L', 1], ['R', -1]]) {
    const upper = addJoint(`upperArm${side}`, spine, (sx * L(p.shoulderWidth)) / 2, shoulderY);
    addLimb(upper, L(p.armRadius), L(p.armUpper), materials.sleeves);
    const lower = addJoint(`lowerArm${side}`, upper, 0, -L(p.armUpper));
    addLimb(lower, L(p.armRadius * 0.9), L(p.armLower), materials.sleeves);
    const hand = new THREE.Object3D();
    hand.name = `hand${side}`;
    hand.position.y = -L(p.armLower);
    lower.add(hand);
    sockets[`hand${side}`] = hand;
    addPart(hand, sphere(L(p.armRadius * 1.25)), materials.skin, -L(p.armRadius * 0.6));
  }

  // Legs, ending in accent-colored feet that point forward (+Z).
  for (const [side, sx] of [['L', 1], ['R', -1]]) {
    const upper = addJoint(`upperLeg${side}`, hips, (sx * L(p.hipWidth)) / 2, 0);
    addLimb(upper, L(p.legRadius), L(p.legUpper), materials.bottom);
    const lower = addJoint(`lowerLeg${side}`, upper, 0, -L(p.legUpper));
    addLimb(lower, L(p.legRadius * 0.88), L(p.legLower), materials.legs);
    const foot = addPart(lower, capsule(L(FOOT_RADIUS), L(0.12)), materials.shoes, -L(p.legLower) - L(ANKLE_HEIGHT - FOOT_RADIUS));
    foot.rotation.x = Math.PI / 2;
    foot.position.z = L(0.05);
  }

  if (st.skirt) {
    // A-line skirt from just above the hip joint to the knees, wide enough at the hem for walking.
    const waist = Math.max(L(p.torsoWidth) / 2, L(p.hipWidth) / 2 + L(p.legRadius)) * 1.06;
    const hem = waist + L(0.12);
    const length = L(p.legUpper) * 0.98;
    const skirt = addPart(
      hips,
      cached(`skirt:${waist.toFixed(4)}:${hem.toFixed(4)}:${length.toFixed(4)}`, () => {
        const profile = [];
        for (let i = 0; i <= 8; i++) {
          const t = i / 8;
          profile.push(new THREE.Vector2(waist + (hem - waist) * Math.pow(t, 1.25), L(0.08) - (length + L(0.08)) * t));
        }
        return new THREE.LatheGeometry(profile, 36);
      }),
      materials.bottom,
    );
    skirt.scale.z = 0.88;
    materials.bottom.side = THREE.DoubleSide; // the inside shows from low camera angles
  }

  // Blob shadow: far cheaper than real-time shadow maps and reads well on the glowing floor.
  const shadow = new THREE.Mesh(plane(), materials.shadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  shadow.scale.setScalar(Math.max(L(p.shoulderWidth), L(p.hipWidth)) * 2.2);
  shadow.renderOrder = -1;
  root.add(shadow);

  root.traverse((obj) => {
    if (obj.isMesh) obj.frustumCulled = true;
  });

  const rest = {};
  for (const name of JOINTS) {
    rest[name] = { position: joints[name].position.clone(), quaternion: joints[name].quaternion.clone() };
  }

  const height = L(p.legUpper) + L(p.legLower) + L(ANKLE_HEIGHT) + L(0.04) + L(p.torso) + L(p.neck) + L(p.head);
  return { root, joints, sockets, materials, shadow, height, proportions: p, rest };
}

/**
 * Hair for style.hair = 'gathered': a crown, sides and back that leave the face
 * open, a side-swept fringe and a low ponytail. All parts hang on the head joint.
 */
function addGatheredHair(head, R, materials, cached) {
  const part = (geometry, position, scale = [1, 1, 1], rotation = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(geometry, materials.hair);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.rotation.set(...rotation);
    head.add(mesh);
    return mesh;
  };
  const key = R.toFixed(4);
  // Crown: the top of a sphere, down to a hairline above the brows.
  part(cached(`hair-crown:${key}`, () => new THREE.SphereGeometry(R * 1.07, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.36)), [0, R * 1.0, -R * 0.03], [0.95, 1, 0.98]);
  // Sides and back: a band with a gap of +-75 degrees around the face (+Z).
  const gap = THREE.MathUtils.degToRad(75);
  part(
    cached(`hair-back:${key}`, () => new THREE.SphereGeometry(R * 1.09, 32, 16, Math.PI / 2 + gap, Math.PI * 2 - 2 * gap, Math.PI * 0.12, Math.PI * 0.6)),
    [0, R * 1.0, -R * 0.04],
    [0.96, 1, 0.99],
  );
  // Side-swept fringe from a side part.
  part(cached(`hair-fringe:${key}`, () => new THREE.SphereGeometry(R * 0.5, 20, 12)), [R * 0.22, R * 1.66, R * 0.62], [1.3, 0.34, 0.8], [0.45, 0.15, -0.38]);
  // Low ponytail with a tie.
  part(capsule(R * 0.19, R * 0.8), [0, R * 0.12, -R * 1.02], [1, 1, 0.85], [0.28, 0, 0]);
  const tie = new THREE.Mesh(sphere(R * 0.13), materials.accent);
  tie.position.set(0, R * 0.56, -R * 0.98);
  head.add(tie);
}

function surface(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.05 });
}
