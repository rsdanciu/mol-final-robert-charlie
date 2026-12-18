import * as THREE from 'three';

/**
 * One part of Janet's script drawn in WebGL (Three.js), in the stage's
 * screen-space overlay (CSS pixels, y up: screen (x, y) is (x, -y)).
 *
 * How the reveal works
 *  - The part is laid out with the page's own system fonts and drawn ONCE
 *    into a canvas texture (sharp at the screen's pixel ratio, no font files).
 *  - Every word becomes its own quad in a single mesh (one draw call), with
 *    its order as a vertex attribute. A shader reveals the words one after
 *    another: each rises into place, sharpens out of a blur and settles from
 *    a glow color to white. No per-word work happens on the CPU per frame;
 *    only the `uTime` uniform changes.
 *  - A rounded, frosted-looking bubble behind the words is drawn with a
 *    signed-distance shader (crisp corners at any size). When Janet speaks
 *    for herself (a monologue part) it gets a speech-bubble tail pointing
 *    down at her, blended into the box by the same distance field.
 *
 * The text is also given to screen readers as plain text (see the step
 * renderer); WebGL text alone would be invisible to them.
 */

/** Colors per kind (sRGB hex). Words are white; the header and the glow use the accent. */
export const THEMES = Object.freeze({
  quote: { accent: '#7cc8ff', edge: '#5aaaff' },
  analysis: { accent: '#8ab4ff', edge: '#7aa2ff' },
  janet: { accent: '#6fe0ff', edge: '#3fc4ff' },
});

const TEXT = '#f4f6ff';
const DIM = '#b9c0dc';
const FILL = '#0d1228';
const FILL_ALPHA = 0.88; // opaque enough over the bright neighborhood
/** Speech-bubble tail: length below the box and half its base width, CSS pixels. */
export const TAIL = Object.freeze({ length: 18, halfBase: 13 });

/** Reveal pacing, in seconds. */
export const REVEAL = Object.freeze({ stagger: 0.05, duration: 0.6, reducedStagger: 0, reducedDuration: 0.25 });

let measureContext = null;
const measurer = () => (measureContext ??= document.createElement('canvas').getContext('2d'));

let fontCache = null;
function fonts() {
  if (!fontCache) {
    const css = getComputedStyle(document.documentElement);
    fontCache = {
      ui: css.getPropertyValue('--font-ui').trim() || 'system-ui, sans-serif',
      read: css.getPropertyValue('--font-read').trim() || 'Georgia, serif',
    };
  }
  return fontCache;
}

function fontFor(run, size, family, italicBase, weight = 400) {
  return `${italicBase || run.italic ? 'italic ' : ''}${run.bold ? 700 : weight} ${size.toFixed(2)}px ${family}`;
}

function measure(runs, size, family, italicBase, weight, letterSpacing = 0) {
  const ctx = measurer();
  ctx.letterSpacing = `${letterSpacing}px`;
  let width = 0;
  for (const run of runs) {
    ctx.font = fontFor(run, size, family, italicBase, weight);
    width += ctx.measureText(run.text).width;
  }
  ctx.letterSpacing = '0px';
  return width;
}

/**
 * Lays out a part inside maxWidth x maxHeight, shrinking the font (down to
 * minFontSize) until it fits. Returns item boxes relative to the panel's
 * top-left corner.
 */
export function layoutPart(part, { kind, label, maxWidth, maxHeight, fontSize, minFontSize = 13 }) {
  let size = fontSize;
  let layout = null;
  for (let i = 0; i < 14; i++) {
    layout = tryLayout(part, kind, label, maxWidth, size);
    if (layout.height <= maxHeight || size <= minFontSize) break;
    size = Math.max(minFontSize, size * 0.92);
  }
  return layout;
}

function tryLayout(part, kind, label, maxWidth, size) {
  const quote = kind === 'quote';
  const family = quote ? fonts().read : fonts().ui;
  const padX = size * 1.15;
  const padY = size * 0.95;
  const innerWidth = Math.max(80, maxWidth - 2 * padX);
  const items = [];
  let widest = 0;

  // Header chip text ("QUOTE", "ANALYSIS", "JANET"): an interface label.
  const headerSize = Math.max(10.5, size * 0.56);
  const spacing = headerSize * 0.16;
  const headerRuns = [{ text: `✦ ${label.toUpperCase()}`, bold: true, italic: false }];
  const headerWidth = measure(headerRuns, headerSize, fonts().ui, false, 700, spacing);
  items.push({ runs: headerRuns, x: padX, y: padY, w: headerWidth, h: headerSize * 1.5, size: headerSize, family: fonts().ui, italicBase: false, weight: 700, spacing, tint: 2, order: 0 });
  widest = headerWidth;
  let y = padY + headerSize * 1.5 + size * 0.45;

  const flow = (tokens, fontSizeHere, lineHeight, tint, italicBase, startOrder, orderStep) => {
    const space = measure([{ text: ' ', bold: false, italic: false }], fontSizeHere, family, italicBase, 400);
    let x = 0;
    let order = startOrder;
    let lineHasWords = false;
    for (const token of tokens) {
      if (token.br) {
        x = 0;
        y += lineHeight;
        lineHasWords = false;
        continue;
      }
      const w = measure(token.runs, fontSizeHere, family, italicBase, 400);
      if (lineHasWords && x + w > innerWidth) {
        x = 0;
        y += lineHeight;
      }
      items.push({ runs: token.runs, x: padX + x, y, w, h: lineHeight, size: fontSizeHere, family, italicBase, weight: 400, spacing: 0, tint, order });
      order += orderStep;
      widest = Math.max(widest, x + w);
      x += w + space;
      lineHasWords = true;
    }
    y += lineHeight;
    return order;
  };

  const lineHeight = size * (quote ? 1.5 : 1.55);
  const next = flow(part.words, size, lineHeight, 0, quote, 1, 1);
  if (part.caption) {
    y += size * 0.5;
    const captionSize = Math.max(11, size * 0.7);
    flow(part.caption, captionSize, captionSize * 1.45, 1, false, next, 0.35);
  }

  const width = Math.min(maxWidth, Math.ceil(widest + 2 * padX));
  const height = Math.ceil(y + padY);
  const lastOrder = items.reduce((m, it) => Math.max(m, it.order), 0);
  return { width, height, items, fontSize: size, lastOrder };
}

/** Converts '#rrggbb' to a vec3 of sRGB values (the overlay shaders output display colors directly). */
function srgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

const WORD_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uStagger;
  uniform float uDuration;
  uniform float uRise;
  uniform float uOut;
  attribute float aOrder;
  attribute vec2 aCenter;
  attribute float aTint;
  varying vec2 vUv;
  varying float vT;
  varying float vTint;
  void main() {
    float t = clamp((uTime - aOrder * uStagger) / uDuration, 0.0, 1.0);
    float e = 1.0 - pow(1.0 - t, 3.0);
    vec2 p = aCenter + (position.xy - aCenter) * (0.8 + 0.2 * e);
    p.y -= (1.0 - e) * uRise;
    p.y += uOut * uRise * 0.9;
    vUv = uv;
    vT = t;
    vTint = aTint;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
  }
`;

const WORD_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uTexel;
  uniform vec3 uText;
  uniform vec3 uDim;
  uniform vec3 uAccent;
  uniform float uOut;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vT;
  varying float vTint;
  float alphaAt(vec2 uv) { return texture2D(uMap, uv).a; }
  void main() {
    float blur = (1.0 - smoothstep(0.0, 0.8, vT)) * 7.0;
    float a = alphaAt(vUv);
    if (blur > 0.05) {
      vec2 o = uTexel * blur;
      a = a * 0.24
        + (alphaAt(vUv + vec2(o.x, 0.0)) + alphaAt(vUv - vec2(o.x, 0.0)) + alphaAt(vUv + vec2(0.0, o.y)) + alphaAt(vUv - vec2(0.0, o.y))) * 0.13
        + (alphaAt(vUv + o) + alphaAt(vUv - o) + alphaAt(vUv + vec2(o.x, -o.y)) + alphaAt(vUv + vec2(-o.x, o.y))) * 0.06;
    }
    vec3 base = vTint > 1.5 ? uAccent : (vTint > 0.5 ? uDim : uText);
    vec3 color = mix(min(uAccent * 1.3, vec3(1.0)), base, smoothstep(0.3, 1.0, vT));
    float alpha = a * smoothstep(0.0, 0.4, vT) * (1.0 - uOut) * uOpacity;
    gl_FragColor = vec4(color, alpha);
  }
`;

const BUBBLE_VERTEX = /* glsl */ `
  uniform float uShow;
  varying vec2 vP;
  void main() {
    vP = position.xy;
    vec3 p = position * (0.93 + 0.07 * uShow);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const BUBBLE_FRAGMENT = /* glsl */ `
  uniform vec2 uHalf;
  uniform float uRadius;
  uniform float uShow;
  uniform float uOut;
  uniform vec3 uFill;
  uniform float uFillAlpha;
  uniform vec3 uEdge;
  uniform vec3 uTail; // x offset from the centre, length, enabled (0/1)
  uniform float uTailBase;
  varying vec2 vP;
  float roundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  // Isosceles triangle with its tip at the origin and its base at y = q.y (Inigo Quilez).
  float triangle(vec2 p, vec2 q) {
    p.x = abs(p.x);
    vec2 a = p - q * clamp(dot(p, q) / dot(q, q), 0.0, 1.0);
    vec2 b = p - q * vec2(clamp(p.x / q.x, 0.0, 1.0), 1.0);
    float s = -sign(q.y);
    vec2 d = min(vec2(dot(a, a), s * (p.x * q.y - p.y * q.x)), vec2(dot(b, b), s * (p.y - q.y)));
    return -sqrt(d.x) * sign(d.y);
  }
  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }
  void main() {
    float d = roundedBox(vP, uHalf, uRadius);
    if (uTail.z > 0.5) {
      vec2 tip = vec2(uTail.x, -uHalf.y - uTail.y);
      d = smin(d, triangle(vP - tip, vec2(uTailBase, uTail.y + 8.0)), 5.0);
    }
    float inside = 1.0 - smoothstep(-0.75, 0.75, d);
    // Soft vertical sheen like the glass panels: lighter at the top.
    float sheen = clamp(vP.y / (uHalf.y * 2.0) + 0.5, 0.0, 1.0);
    vec3 fill = uFill + vec3(0.07, 0.07, 0.11) * sheen;
    float edge = 1.0 - smoothstep(0.0, 1.3, abs(d + 0.6));
    vec3 color = mix(fill, uEdge, edge * 0.85);
    float alpha = inside * uFillAlpha;
    alpha = max(alpha, edge * 0.6);
    // Outer glow and drop shadow.
    float outside = step(0.0, d);
    float glow = exp(-d / 9.0) * 0.28 * outside;
    float shadow = (1.0 - smoothstep(0.0, 22.0, d - 6.0)) * 0.35 * outside;
    color = mix(color, uEdge, glow / max(alpha + glow + shadow, 1e-3) * outside);
    alpha += glow + shadow * (1.0 - glow);
    gl_FragColor = vec4(color * (1.0 - shadow * outside * 0.8), alpha * uShow * (1.0 - uOut));
  }
`;

export class TextPanel {
  /** Seconds since the reveal started. */
  time = 0;
  /** 0 → 1 while the panel leaves. */
  out = 0;

  /**
   * @param layout   result of layoutPart()
   * @param options  { kind, pixelRatio, reducedMotion, tail }
   *   tail: x of the speech-bubble tail's tip, from the panel's left edge (null = no tail)
   */
  constructor(layout, { kind, pixelRatio = 1, reducedMotion = false, tail = null }) {
    this.layout = layout;
    this.width = layout.width;
    this.height = layout.height;
    const theme = THEMES[kind] ?? THEMES.analysis;
    const stagger = reducedMotion ? REVEAL.reducedStagger : REVEAL.stagger;
    const duration = reducedMotion ? REVEAL.reducedDuration : REVEAL.duration;
    this.total = layout.lastOrder * stagger + duration;
    this.stagger = stagger;
    this.duration = duration;

    this.group = new THREE.Group();
    this.group.name = 'narrationPanel';

    // ---- bubble ---------------------------------------------------------------
    const margin = 40; // room for the glow and shadow around the rounded box
    this.bubbleUniforms = {
      uHalf: { value: new THREE.Vector2(this.width / 2, this.height / 2) },
      uRadius: { value: Math.min(22, this.height / 2) },
      uShow: { value: 0 },
      uOut: { value: 0 },
      uFill: { value: srgb(FILL) },
      uFillAlpha: { value: FILL_ALPHA },
      uEdge: { value: srgb(theme.edge) },
      uTail: { value: new THREE.Vector3(0, TAIL.length, 0) },
      uTailBase: { value: TAIL.halfBase },
    };
    this.setTail(tail);
    const bubble = new THREE.Mesh(
      new THREE.PlaneGeometry(this.width + 2 * margin, this.height + 2 * margin),
      new THREE.ShaderMaterial({
        uniforms: this.bubbleUniforms,
        vertexShader: BUBBLE_VERTEX,
        fragmentShader: BUBBLE_FRAGMENT,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    bubble.position.set(this.width / 2, -this.height / 2, 0);
    bubble.renderOrder = 1;
    this.group.add(bubble);

    // ---- words -----------------------------------------------------------------
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(this.width * pixelRatio));
    canvas.height = Math.max(1, Math.ceil(this.height * pixelRatio));
    const ctx = canvas.getContext('2d');
    ctx.scale(pixelRatio, pixelRatio);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    for (const item of layout.items) {
      let x = item.x;
      ctx.letterSpacing = `${item.spacing}px`;
      for (const run of item.runs) {
        ctx.font = fontFor(run, item.size, item.family, item.italicBase, item.weight);
        ctx.fillText(run.text, x, item.y + item.h / 2);
        x += ctx.measureText(run.text).width;
      }
    }
    ctx.letterSpacing = '0px';
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    const n = layout.items.length;
    const positions = new Float32Array(n * 12);
    const uvs = new Float32Array(n * 8);
    const orders = new Float32Array(n * 4);
    const centers = new Float32Array(n * 8);
    const tints = new Float32Array(n * 4);
    const indices = [];
    this.wordCenters = [];
    layout.items.forEach((item, i) => {
      const m = item.size * 0.45; // room for the blur and italic overhang
      const x0 = Math.max(0, item.x - m);
      const x1 = Math.min(this.width, item.x + item.w + m);
      const y0 = Math.max(0, item.y - m * 0.2);
      const y1 = Math.min(this.height, item.y + item.h + m * 0.2);
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const corners = [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ];
      corners.forEach(([x, y], k) => {
        const v = i * 4 + k;
        positions.set([x, -y, 0], v * 3);
        uvs.set([x / this.width, 1 - y / this.height], v * 2);
        orders[v] = item.order;
        centers.set([cx, -cy], v * 2);
        tints[v] = item.tint;
      });
      const v = i * 4;
      indices.push(v, v + 2, v + 1, v, v + 3, v + 2);
      this.wordCenters.push({ x: cx, y: cy, order: item.order, w: x1 - x0 });
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute('aOrder', new THREE.BufferAttribute(orders, 1));
    geometry.setAttribute('aCenter', new THREE.BufferAttribute(centers, 2));
    geometry.setAttribute('aTint', new THREE.BufferAttribute(tints, 1));
    geometry.setIndex(indices);

    this.wordUniforms = {
      uMap: { value: this.texture },
      uTexel: { value: new THREE.Vector2(pixelRatio / canvas.width, pixelRatio / canvas.height) },
      uTime: { value: 0 },
      uStagger: { value: stagger },
      uDuration: { value: duration },
      uRise: { value: reducedMotion ? 0 : layout.fontSize * 0.7 },
      uOut: { value: 0 },
      uOpacity: { value: 1 },
      uText: { value: srgb(TEXT) },
      uDim: { value: srgb(DIM) },
      uAccent: { value: srgb(theme.accent) },
    };
    const words = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: this.wordUniforms,
        vertexShader: WORD_VERTEX,
        fragmentShader: WORD_FRAGMENT,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    words.renderOrder = 2;
    words.frustumCulled = false;
    this.group.add(words);
  }

  /** Moves the speech-bubble tail's tip to x (from the panel's left edge), or removes it (null). */
  setTail(x) {
    const u = this.bubbleUniforms.uTail.value;
    if (x === null || x === undefined) {
      u.z = 0;
      return;
    }
    const limit = this.width / 2 - Math.min(22, this.height / 2) - TAIL.halfBase;
    u.x = Math.max(-limit, Math.min(limit, x - this.width / 2));
    u.z = 1;
  }

  /** Top-left corner on screen, CSS pixels. */
  setPosition(x, y) {
    this.x = x;
    this.y = y;
    this.group.position.set(Math.round(x), -Math.round(y), 0);
  }

  get revealed() {
    return this.time >= this.total;
  }

  /** How many items (header, words, caption words) have started to appear. */
  startedCount() {
    if (this.stagger === 0) return this.time > 0 ? this.wordCenters.length : 0;
    return this.wordCenters.filter((w) => this.time >= w.order * this.stagger).length;
  }

  finishReveal() {
    this.time = this.total;
  }

  update(dt, leaving = false) {
    if (leaving) this.out = Math.min(1, this.out + dt / 0.32);
    else this.time += dt;
    this.wordUniforms.uTime.value = this.time;
    this.wordUniforms.uOut.value = this.out;
    this.bubbleUniforms.uShow.value = Math.min(1, this.time / 0.35);
    this.bubbleUniforms.uOut.value = this.out;
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((obj) => {
      obj.geometry?.dispose();
      obj.material?.dispose();
    });
    this.texture.dispose();
  }
}
