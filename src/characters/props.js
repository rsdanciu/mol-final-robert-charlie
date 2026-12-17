import * as THREE from 'three';

/**
 * Props that characters can hold. Attach them to a hand socket:
 *   character.attach(createSword(), 'handR');
 *
 * Socket frame: the origin is the wrist; at rest (arm hanging down) local +Z
 * points forward, the same way the figure faces. A sword is modeled with its
 * grip at the origin and its blade along +Z, so it points forward from the fist.
 *
 * `sword.userData.base` / `.tip` are empty markers at both ends of the blade.
 * Read their world positions (getWorldPosition) for blade-contact checks or
 * swing trails during the sword fight.
 */
export function createSword({
  bladeLength = 0.85,
  bladeColor = '#dfe6f2',
  guardColor = '#c9a45c',
  gripColor = '#3a2a1e',
} = {}) {
  const sword = new THREE.Group();
  sword.name = 'sword';

  const metal = new THREE.MeshStandardMaterial({ color: bladeColor, roughness: 0.3, metalness: 0.25 });
  const guardMaterial = new THREE.MeshStandardMaterial({ color: guardColor, roughness: 0.45, metalness: 0.3 });
  const gripMaterial = new THREE.MeshStandardMaterial({ color: gripColor, roughness: 0.8 });

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 10), gripMaterial);
  grip.rotation.x = Math.PI / 2;
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 8), guardMaterial);
  pommel.position.z = -0.095;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.03), guardMaterial);
  guard.position.z = 0.095;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, bladeLength), metal);
  blade.position.z = 0.11 + bladeLength / 2;
  const tipCone = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 4), metal);
  tipCone.rotation.x = Math.PI / 2; // cone axis +Y → blade axis +Z
  tipCone.scale.set(1, 1, 0.27); // flatten to match the blade's thin edge
  tipCone.position.z = 0.11 + bladeLength + 0.045;
  sword.add(grip, pommel, guard, blade, tipCone);

  const base = new THREE.Object3D();
  base.name = 'swordBase';
  base.position.z = 0.11;
  const tip = new THREE.Object3D();
  tip.name = 'swordTip';
  tip.position.z = 0.11 + bladeLength + 0.09;
  sword.add(base, tip);
  sword.userData.base = base;
  sword.userData.tip = tip;
  return sword;
}
