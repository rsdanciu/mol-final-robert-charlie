/**
 * Time-of-day looks for the neighborhood (src/three/environment.js).
 *
 * The background changes as the user moves through the course: the landing
 * screen is a soft dawn, each module has its own time of day (cycling if more
 * modules are added), and the completion screen is a warm sunset. Changes
 * cross-fade over a few seconds.
 *
 * These are aesthetic choices only (bright, saturated, whimsical, in the
 * spirit of The Good Place's neighborhood), not interpretations of content.
 *
 * Colors are sRGB hex. sunDir is a direction toward the sun (it also aims the
 * key light). glow values drive lamp globes and house windows (0 = off).
 */
export const THEMES = Object.freeze({
  dawn: {
    skyTop: '#7db7ff',
    skyHorizon: '#ffd6e6',
    skyBottom: '#f3c9de',
    sunColor: '#fff1cf',
    sunDir: [-0.45, 0.22, -1],
    hemiSky: '#dce9ff',
    hemiGround: '#9a8a7c',
    hemiIntensity: 1.6,
    keyColor: '#ffe9d2',
    keyIntensity: 2.4,
    rimColor: '#ffc2dd',
    rimIntensity: 1.0,
    ground: '#7fc96a',
    cloud: '#fff4fa',
    particles: '#ffffff',
    particleSize: 0.06,
    particleOpacity: 0.45,
    butterflies: 1,
    glow: 0.15,
  },
  morning: {
    skyTop: '#4f9dff',
    skyHorizon: '#c9ecff',
    skyBottom: '#bfe3f2',
    sunColor: '#fffbe8',
    sunDir: [0.5, 0.55, -1],
    hemiSky: '#e4f1ff',
    hemiGround: '#968a78',
    hemiIntensity: 1.8,
    keyColor: '#fff6e8',
    keyIntensity: 2.7,
    rimColor: '#bfe0ff',
    rimIntensity: 1.0,
    ground: '#78d35c',
    cloud: '#ffffff',
    particles: '#ffffff',
    particleSize: 0.06,
    particleOpacity: 0.4,
    butterflies: 1,
    glow: 0,
  },
  afternoon: {
    skyTop: '#5c8fe8',
    skyHorizon: '#ffe3a6',
    skyBottom: '#f7d79a',
    sunColor: '#ffe2a0',
    sunDir: [-0.6, 0.3, -1],
    hemiSky: '#ffe9c4',
    hemiGround: '#a08a6a',
    hemiIntensity: 1.6,
    keyColor: '#ffd9a0',
    keyIntensity: 2.6,
    rimColor: '#ffb98a',
    rimIntensity: 1.1,
    ground: '#9ccc52',
    cloud: '#fff1d6',
    particles: '#fff3c4',
    particleSize: 0.07,
    particleOpacity: 0.5,
    butterflies: 1,
    glow: 0.1,
  },
  dusk: {
    skyTop: '#3a2f7a',
    skyHorizon: '#ff9aa2',
    skyBottom: '#c77b9a',
    sunColor: '#ffb27a',
    sunDir: [0.35, 0.05, -1],
    hemiSky: '#b7a6ff',
    hemiGround: '#6a5a6e',
    hemiIntensity: 1.2,
    keyColor: '#ffb08a',
    keyIntensity: 1.7,
    rimColor: '#9f8bff',
    rimIntensity: 1.4,
    ground: '#4f8f5c',
    cloud: '#ffc4d6',
    particles: '#ffe58a',
    particleSize: 0.15,
    particleOpacity: 0.95,
    butterflies: 0,
    glow: 1,
  },
  sunset: {
    skyTop: '#5b4bb5',
    skyHorizon: '#ffb37a',
    skyBottom: '#e89a8a',
    sunColor: '#ffcf8a',
    sunDir: [0, 0.12, -1],
    hemiSky: '#ffd2b8',
    hemiGround: '#8a7268',
    hemiIntensity: 1.4,
    keyColor: '#ffc59a',
    keyIntensity: 2.1,
    rimColor: '#c9a2ff',
    rimIntensity: 1.2,
    ground: '#6fae58',
    cloud: '#ffd9c2',
    particles: '#ffe7a8',
    particleSize: 0.11,
    particleOpacity: 0.75,
    butterflies: 0.5,
    glow: 0.6,
  },
});

/** Module order → time of day (cycles if there are more modules). */
const MODULE_THEMES = ['morning', 'afternoon', 'dusk'];

/** Theme for the app's current screen: { screen: 'landing' | 'step' | 'complete', module: index | null }. */
export function themeFor({ screen, module }) {
  if (screen === 'complete') return 'sunset';
  if (screen === 'step' && Number.isInteger(module)) return MODULE_THEMES[module % MODULE_THEMES.length];
  return 'dawn';
}
