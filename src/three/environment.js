import * as THREE from 'three';
import { glowTexture } from './textures.js';
import { createNeighborhood } from './neighborhood.js';
import { THEMES } from './themes.js';

/**
 * The ambient world that is always present behind the UI, styled after the
 * bright, whimsical neighborhood of The Good Place: a gradient sky with a sun
 * and drifting clouds, a lawn, a pastel tiled plaza (the stage), colorful
 * swaying trees, pastel houses, lamp posts, butterflies by day, fireflies at
 * dusk, and a small frozen-yogurt shop as an easter egg (neighborhood.js).
 *
 * The background is not static: it moves all the time (clouds, trees,
 * butterflies, particles, the shop's swirl), and its time of day changes
 * through the course (themes.js): dawn on the landing screen, a different time
 * of day per module, sunset on the completion screen, cross-fading over ~3 s.
 *
 *   const environment = createEnvironment(stage);
 *   environment.setTheme('dusk');
 *
 * Rendering notes
 *  - NeutralToneMapping keeps the pastel colors close to their hex values
 *    (ACES, used before, mutes and darkens bright saturated colors).
 *  - The sky is a shader dome that goes through the same tone mapping and
 *    color conversion as the lit scene, and the fog uses the sky's horizon
 *    color, so distant houses melt into the horizon.
 *  - No real-time shadows: blob shadows only. About 35 draw calls in total.
 */
const TRANSITION_SECONDS = 3;
const PARTICLE_COUNT = 220;

const COLOR_KEYS = ['skyTop', 'skyHorizon', 'skyBottom', 'sunColor', 'hemiSky', 'hemiGround', 'keyColor', 'rimColor', 'ground', 'cloud', 'particles'];
const NUMBER_KEYS = ['hemiIntensity', 'keyIntensity', 'rimIntensity', 'particleSize', 'particleOpacity', 'butterflies', 'glow'];

export function createEnvironment(stage) {
  const { scene, renderer } = stage;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;

  const group = new THREE.Group();
  group.name = 'environment';

  // ---- sky dome -----------------------------------------------------------------
  const skyUniforms = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uBottom: { value: new THREE.Color() },
    uSunColor: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(150, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uBottom;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 dir = normalize(vDir);
          float h = dir.y;
          vec3 color = h > 0.0 ? mix(uHorizon, uTop, pow(smoothstep(0.0, 0.75, h), 0.8)) : mix(uHorizon, uBottom, smoothstep(0.0, -0.15, h));
          float sun = max(dot(dir, normalize(uSunDir)), 0.0);
          color += uSunColor * (pow(sun, 900.0) * 4.0 + pow(sun, 40.0) * 0.35 + pow(sun, 6.0) * 0.12);
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.background = null;
  scene.fog = new THREE.Fog('#c9ecff', 26, 95);

  // ---- lights -------------------------------------------------------------------
  const hemi = new THREE.HemisphereLight('#ffffff', '#55704a', 1.6);
  const key = new THREE.DirectionalLight('#ffffff', 2.5);
  const rim = new THREE.DirectionalLight('#ffffff', 1.0);
  rim.position.set(-4, 3, -5);

  // ---- ground: lawn, plaza (the stage) and its ring ------------------------------
  const lawnMaterial = new THREE.MeshStandardMaterial({ color: '#78d35c', roughness: 1 });
  const lawn = new THREE.Mesh(new THREE.CircleGeometry(140, 64), lawnMaterial);
  lawn.rotation.x = -Math.PI / 2;
  lawn.renderOrder = -3;
  const plaza = new THREE.Mesh(
    new THREE.CircleGeometry(4.6, 72),
    new THREE.MeshStandardMaterial({ map: plazaTexture(), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.004;
  plaza.renderOrder = -2;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.6, 4.75, 128),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.006;

  // ---- drifting particles: pollen by day, fireflies at dusk ----------------------
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 30;
    positions[i * 3 + 1] = Math.random() * 6;
    positions[i * 3 + 2] = -Math.random() * 25 + 4;
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particleMaterial = new THREE.PointsMaterial({
    map: glowTexture(),
    color: '#ffffff',
    size: 0.06,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const particles = new THREE.Points(particleGeometry, particleMaterial);

  const neighborhood = createNeighborhood({ reducedMotion: stage.reducedMotion });
  group.add(sky, hemi, key, rim, lawn, plaza, ring, neighborhood.group, particles);
  scene.add(group);

  // ---- themes ---------------------------------------------------------------------
  const current = stateOf(THEMES.dawn);
  let from = stateOf(THEMES.dawn);
  let target = stateOf(THEMES.dawn);
  let themeName = 'dawn';
  let progress = 1;
  const apply = () => {
    skyUniforms.uTop.value.copy(current.skyTop);
    skyUniforms.uHorizon.value.copy(current.skyHorizon);
    skyUniforms.uBottom.value.copy(current.skyBottom);
    skyUniforms.uSunColor.value.copy(current.sunColor);
    skyUniforms.uSunDir.value.copy(current.sunDir);
    scene.fog.color.copy(current.skyHorizon);
    hemi.color.copy(current.hemiSky);
    hemi.groundColor.copy(current.hemiGround);
    hemi.intensity = current.hemiIntensity;
    key.color.copy(current.keyColor);
    key.intensity = current.keyIntensity;
    key.position.copy(current.sunDir).multiplyScalar(20).setY(Math.max(4, current.sunDir.y * 20 + 6));
    rim.color.copy(current.rimColor);
    rim.intensity = current.rimIntensity;
    lawnMaterial.color.copy(current.ground);
    particleMaterial.color.copy(current.particles);
    particleMaterial.size = current.particleSize;
    particleMaterial.opacity = current.particleOpacity;
    neighborhood.applyTheme(current);
  };
  apply();

  const animate = !stage.reducedMotion;
  const removeUpdate = stage.addUpdate((dt, t) => {
    if (progress < 1) {
      progress = Math.min(1, progress + dt / (animate ? TRANSITION_SECONDS : 0.3));
      const k = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
      lerpState(current, from, target, k);
      apply();
    }
    if (neighborhood.group.visible) neighborhood.update(dt, t);
    if (!animate) return;
    const attr = particleGeometry.attributes.position;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      let y = attr.array[i * 3 + 1] + dt * 0.1;
      if (y > 6) y = 0;
      attr.array[i * 3 + 1] = y;
      attr.array[i * 3] += Math.sin(t * 0.6 + i) * dt * 0.05;
    }
    attr.needsUpdate = true;
  });

  return {
    group,
    get theme() {
      return themeName;
    },
    /** Cross-fades to a theme from themes.js ('dawn', 'morning', 'afternoon', 'dusk', 'sunset'). */
    setTheme(name) {
      if (!THEMES[name] || name === themeName) return;
      themeName = name;
      from = cloneState(current);
      target = stateOf(THEMES[name]);
      progress = 0;
    },
    /**
     * Shows or hides the neighborhood and the plaza, for a step that brings its
     * own set (the sword fight's arena, src/three/arena.js). Sky, lights, lawn
     * and particles stay. The step turns them back on when it closes.
     */
    setScenery(visible) {
      neighborhood.group.visible = visible;
      plaza.visible = visible;
      ring.visible = visible;
    },
    dispose() {
      removeUpdate();
      scene.remove(group);
    },
  };
}

function stateOf(theme) {
  const state = {};
  for (const k of COLOR_KEYS) state[k] = new THREE.Color(theme[k]);
  for (const k of NUMBER_KEYS) state[k] = theme[k];
  state.sunDir = new THREE.Vector3(...theme.sunDir).normalize();
  return state;
}

function cloneState(s) {
  const copy = {};
  for (const k of COLOR_KEYS) copy[k] = s[k].clone();
  for (const k of NUMBER_KEYS) copy[k] = s[k];
  copy.sunDir = s.sunDir.clone();
  return copy;
}

function lerpState(out, a, b, k) {
  for (const key of COLOR_KEYS) out[key].copy(a[key]).lerp(b[key], k);
  for (const key of NUMBER_KEYS) out[key] = a[key] + (b[key] - a[key]) * k;
  out.sunDir.copy(a.sunDir).lerp(b.sunDir, k).normalize();
}

/** Pastel tiled plaza: rings of cream tiles with a soft rosette in the middle. */
function plazaTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const c = size / 2;
  g.fillStyle = '#ecdccb';
  g.fillRect(0, 0, size, size);
  const rings = 9;
  const tints = ['#f1d6e3', '#d6ecdf', '#eddcc6', '#d3e3f5'];
  for (let r = rings; r >= 1; r--) {
    const radius = (r / rings) * c;
    g.fillStyle = tints[r % tints.length];
    g.beginPath();
    g.arc(c, c, radius, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#c9b29d';
    g.lineWidth = 3;
    g.stroke();
    const tiles = 8 + r * 6;
    for (let t = 0; t < tiles; t++) {
      const a = (t / tiles) * Math.PI * 2 + r * 0.3;
      const inner = ((r - 1) / rings) * c;
      g.beginPath();
      g.moveTo(c + Math.cos(a) * inner, c + Math.sin(a) * inner);
      g.lineTo(c + Math.cos(a) * radius, c + Math.sin(a) * radius);
      g.stroke();
    }
  }
  // Rosette
  g.fillStyle = '#ffd1e3';
  for (let p = 0; p < 8; p++) {
    const a = (p / 8) * Math.PI * 2;
    g.beginPath();
    g.ellipse(c + Math.cos(a) * 46, c + Math.sin(a) * 46, 40, 18, a, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#ffe9a8';
  g.beginPath();
  g.arc(c, c, 26, 0, Math.PI * 2);
  g.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
