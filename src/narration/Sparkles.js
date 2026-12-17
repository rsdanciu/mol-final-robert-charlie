import * as THREE from 'three';

/**
 * Four-pointed sparkles in the screen-space overlay (CSS pixels, y up).
 * A fixed pool in one THREE.Points draw call; new sparkles recycle the oldest.
 * Used when Janet appears or disappears and as each word materializes.
 */
const VERTEX = /* glsl */ `
  attribute float aLife;
  attribute float aSize;
  attribute float aHue;
  uniform float uPixelRatio;
  varying float vLife;
  varying float vHue;
  void main() {
    vLife = aLife;
    vHue = aHue;
    gl_PointSize = aSize * uPixelRatio * (0.4 + 0.6 * sin(aLife * 3.14159));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying float vLife;
  varying float vHue;
  void main() {
    if (vLife <= 0.0) discard;
    vec2 p = gl_PointCoord - 0.5;
    float core = smoothstep(0.22, 0.0, length(p));
    float star = max(1.0 - abs(p.x) * 9.0, 0.0) * smoothstep(0.5, 0.0, abs(p.y))
               + max(1.0 - abs(p.y) * 9.0, 0.0) * smoothstep(0.5, 0.0, abs(p.x));
    float a = clamp(core + star * 0.8, 0.0, 1.0) * sin(vLife * 3.14159);
    gl_FragColor = vec4(mix(uColorA, uColorB, vHue), a);
  }
`;

export class Sparkles {
  #next = 0;
  #active = 0;

  constructor({ count = 360, pixelRatio = 1 } = {}) {
    this.count = count;
    this.position = new Float32Array(count * 3);
    this.velocity = new Float32Array(count * 2);
    this.life = new Float32Array(count); // 1 → 0
    this.rate = new Float32Array(count); // life lost per second
    this.size = new Float32Array(count);
    this.hue = new Float32Array(count);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    geometry.setAttribute('aHue', new THREE.BufferAttribute(this.hue, 1));
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: pixelRatio },
        uColorA: { value: new THREE.Vector3(0.84, 0.76, 1.0) },
        uColorB: { value: new THREE.Vector3(1.0, 0.87, 0.6) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    this.points.name = 'sparkles';
  }

  setPixelRatio(ratio) {
    this.material.uniforms.uPixelRatio.value = ratio;
  }

  /**
   * Emits `count` sparkles around screen point (x, y) (CSS pixels from the top-left).
   * spread: radius of the emission area; speed: pixels per second; size: pixels.
   */
  emit(x, y, { count = 3, spread = 10, spreadY = spread, speed = 40, life = 0.8, size = 14, up = 0 } = {}) {
    for (let k = 0; k < count; k++) {
      const i = this.#next;
      this.#next = (this.#next + 1) % this.count;
      const angle = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random());
      this.position[i * 3] = x + Math.cos(angle) * spread * r;
      this.position[i * 3 + 1] = -(y + Math.sin(angle) * spreadY * r);
      const v = speed * (0.4 + Math.random() * 0.6);
      this.velocity[i * 2] = Math.cos(angle) * v;
      this.velocity[i * 2 + 1] = -Math.sin(angle) * v + up;
      this.life[i] = 1;
      this.rate[i] = 1 / (life * (0.6 + Math.random() * 0.6));
      this.size[i] = size * (0.6 + Math.random() * 0.8);
      this.hue[i] = Math.random() < 0.3 ? 1 : 0;
    }
    this.#active = this.count;
    const attrs = this.points.geometry.attributes;
    attrs.aSize.needsUpdate = true;
    attrs.aHue.needsUpdate = true;
  }

  update(dt) {
    if (this.#active === 0) return;
    let alive = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] = Math.max(0, this.life[i] - this.rate[i] * dt);
      this.position[i * 3] += this.velocity[i * 2] * dt;
      this.position[i * 3 + 1] += this.velocity[i * 2 + 1] * dt;
      this.velocity[i * 2] *= 1 - 1.5 * dt;
      this.velocity[i * 2 + 1] *= 1 - 1.5 * dt;
      if (this.life[i] > 0) alive++;
    }
    const attrs = this.points.geometry.attributes;
    attrs.position.needsUpdate = true;
    attrs.aLife.needsUpdate = true;
    this.#active = alive;
  }

  clear() {
    this.life.fill(0);
    this.points.geometry.attributes.aLife.needsUpdate = true;
    this.#active = 0;
  }
}
