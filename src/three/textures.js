import * as THREE from 'three';

/**
 * Procedural textures drawn on a canvas, so the scene needs no image downloads.
 * Results are cached and marked shared (disposeObject skips them).
 */
const cache = new Map();

/** Radial gradient texture. `stops` = [[offset 0..1, cssColor], ...] */
export function radialTexture(key, stops, size = 128) {
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.shared = true;
  cache.set(key, texture);
  return texture;
}

/** Soft white glow used for orbs and particles (tinted by material color). */
export function glowTexture() {
  return radialTexture('glow', [
    [0, 'rgba(255,255,255,1)'],
    [0.35, 'rgba(255,255,255,0.4)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
}

/** Soft dark disc used as a cheap "blob" contact shadow under characters. */
export function shadowTexture() {
  return radialTexture('shadow', [
    [0, 'rgba(0,0,0,0.55)'],
    [0.6, 'rgba(0,0,0,0.25)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
}
