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
});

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
export function buildFigure({ proportions = {}, colors = {} } = {}) {
  const p = { ...DEFAULT_PROPORTIONS, ...proportions };
  const c = { ...DEFAULT_COLORS, ...colors };
  const L = (v) => v * p.scale;

  const materials = {
    skin: surface(c.skin),
    top: surface(c.top),
    bottom: surface(c.bottom),
    accent: surface(c.accent),
    eye: new THREE.MeshBasicMaterial({ color: '#141824' }),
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
  // Neck plus an accent collar.
  addPart(spine, capsule(L(0.045), L(p.neck)), materials.skin, L(p.torso) + L(p.neck) / 2 - L(0.02));
  addPart(spine, sphere(L(0.07)), materials.accent, L(p.torso) - L(0.015)).scale.set(1.5, 0.45, 1.2);

  // Head with two small eyes on the +Z side so facing direction is readable.
  const head = addJoint('head', spine, 0, L(p.torso) + L(p.neck));
  const headRadius = L(p.head) / 2;
  addPart(head, sphere(headRadius), materials.skin, headRadius).scale.set(0.92, 1, 0.96);
  for (const side of [1, -1]) {
    const eye = new THREE.Mesh(sphere(headRadius * 0.11), materials.eye);
    eye.position.set(side * headRadius * 0.36, headRadius * 1.08, headRadius * 0.86);
    head.add(eye);
  }

  // Arms (L = +X). Shoulders sit just under the top of the torso.
  const shoulderY = L(p.torso) - L(p.armRadius) * 1.4;
  for (const [side, sx] of [['L', 1], ['R', -1]]) {
    const upper = addJoint(`upperArm${side}`, spine, (sx * L(p.shoulderWidth)) / 2, shoulderY);
    addLimb(upper, L(p.armRadius), L(p.armUpper), materials.top);
    const lower = addJoint(`lowerArm${side}`, upper, 0, -L(p.armUpper));
    addLimb(lower, L(p.armRadius * 0.9), L(p.armLower), materials.top);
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
    addLimb(lower, L(p.legRadius * 0.88), L(p.legLower), materials.bottom);
    const foot = addPart(lower, capsule(L(FOOT_RADIUS), L(0.12)), materials.accent, -L(p.legLower) - L(ANKLE_HEIGHT - FOOT_RADIUS));
    foot.rotation.x = Math.PI / 2;
    foot.position.z = L(0.05);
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

function surface(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.05 });
}
