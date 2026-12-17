import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

/**
 * Floating name label: an HTML element positioned by CSS2DRenderer.
 *
 * Why HTML instead of a canvas-texture sprite: text stays sharp at every
 * zoom level and pixel ratio, it can use the same glass style as the menus,
 * and screen readers are not involved (the label layer is aria-hidden).
 * CSS2DRenderer only writes one transform per label per frame.
 *
 * The outer element is positioned by three.js (it owns its transform), so the
 * floating bob animation runs on the inner element in CSS.
 */
export function createNameLabel(text, color = '#8ab4ff') {
  const element = document.createElement('div');
  element.className = 'name-label';

  const inner = document.createElement('div');
  inner.className = 'name-label__inner';
  const dot = document.createElement('span');
  dot.className = 'name-label__dot';
  dot.style.background = color;
  const name = document.createElement('span');
  name.className = 'name-label__text';
  name.textContent = text;
  inner.append(dot, name);
  element.append(inner);

  const label = new CSS2DObject(element);
  label.name = 'nameLabel';
  label.center.set(0.5, 1); // anchor the label's bottom-centre above the head
  return label;
}
