import * as THREE from 'three';
import { glowTexture, radialTexture } from './textures.js';

/**
 * The ambient world that is always present behind the UI: background, fog,
 * lights, a glowing floor disc, colored glow orbs and slow particles.
 *
 * Design notes
 *  - The bright orbs exist for the glassmorphism UI: frosted panels need color
 *    behind them to blur, or the glass reads as flat grey.
 *  - Everything is unlit sprites / basic materials except the characters, so
 *    the ambient scene costs only a handful of draw calls.
 *  - No real-time shadows: characters use blob shadows (see characters/rig.js).
 */
const BACKGROUND = '#0b1020';

const ORBS = [
  { color: '#7c5cff', position: [-7, 4, -14], size: 11 },
  { color: '#1fd1c1', position: [8, 2.5, -16], size: 12 },
  { color: '#ff5fa2', position: [2, 7.5, -21], size: 10 },
  { color: '#ffb547', position: [-11, 1.5, -23], size: 9 },
  { color: '#4f8cff', position: [12, 6, -25], size: 13 },
];

const PARTICLE_COUNT = 220;

export function createEnvironment(stage) {
  const { scene } = stage;
  const group = new THREE.Group();
  group.name = 'environment';

  scene.background = new THREE.Color(BACKGROUND);
  scene.fog = new THREE.Fog(BACKGROUND, 14, 42);

  // Lighting: soft sky/ground fill, warm key, cool rim for readable silhouettes.
  const hemi = new THREE.HemisphereLight('#c7d6ff', '#1a1230', 1.2);
  const key = new THREE.DirectionalLight('#fff1e0', 2.0);
  key.position.set(3, 6, 5);
  const rim = new THREE.DirectionalLight('#8ab4ff', 1.6);
  rim.position.set(-4, 3, -5);
  group.add(hemi, key, rim);

  // Floor: a glowing disc plus one thin ring marking the stage edge.
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(9, 64),
    new THREE.MeshBasicMaterial({
      map: radialTexture('floor', [
        [0, 'rgba(138,180,255,0.30)'],
        [0.55, 'rgba(90,110,200,0.10)'],
        [1, 'rgba(0,0,0,0)'],
      ]),
      transparent: true,
      depthWrite: false,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = -2;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.97, 4.0, 128),
    new THREE.MeshBasicMaterial({ color: '#8ab4ff', transparent: true, opacity: 0.22, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.002;
  ring.renderOrder = -1;
  group.add(floor, ring);

  // Glow orbs (additive sprites, unaffected by fog).
  const orbs = ORBS.map((def, i) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: def.color,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    sprite.scale.setScalar(def.size);
    sprite.position.fromArray(def.position);
    sprite.userData = { home: sprite.position.clone(), phase: i * 1.7 };
    group.add(sprite);
    return sprite;
  });

  // Slow drifting particles for depth.
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 30;
    positions[i * 3 + 1] = Math.random() * 10;
    positions[i * 3 + 2] = -Math.random() * 25 + 4;
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particles = new THREE.Points(
    particleGeometry,
    new THREE.PointsMaterial({
      map: glowTexture(),
      color: '#cfe0ff',
      size: 0.09,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  group.add(particles);
  scene.add(group);

  const animate = !stage.reducedMotion;
  const removeUpdate = stage.addUpdate((dt, t) => {
    if (!animate) return;
    for (const orb of orbs) {
      const { home, phase } = orb.userData;
      orb.position.x = home.x + Math.sin(t * 0.05 + phase) * 1.6;
      orb.position.y = home.y + Math.sin(t * 0.07 + phase * 1.3) * 0.9;
    }
    const attr = particleGeometry.attributes.position;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      let y = attr.array[i * 3 + 1] + dt * 0.12;
      if (y > 10) y = 0;
      attr.array[i * 3 + 1] = y;
    }
    attr.needsUpdate = true;
  });

  return {
    group,
    dispose() {
      removeUpdate();
      scene.remove(group);
    },
  };
}
