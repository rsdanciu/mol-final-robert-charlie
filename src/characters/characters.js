/**
 * CHARACTER DEFINITIONS
 *
 * Every character is the same shared figure (src/characters/rig.js). Only the
 * label text, colors and proportions differ, so every animation clip plays on
 * every character.
 *
 * The colors and proportions below are arbitrary visual identifiers, chosen
 * only so the figures are easy to tell apart at a glance. They are NOT
 * interpretations of any philosopher or character, and the figures are
 * deliberately abstract: they are not modeled on real people or actors.
 * Skin uses the same neutral mannequin grey for everyone (rig.js
 * DEFAULT_COLORS.skin); how each figure should be represented is the
 * authors' decision. Change any value here; nothing else depends on it.
 *
 * Any proportion left out falls back to DEFAULT_PROPORTIONS in rig.js.
 *
 * Janet is the narrator (src/narration/). Robert asked for her to be "somewhat
 * recognizable" without exact replication, so she alone uses the optional
 * detail styles (hair, skirt, shirt collar, fuller face) and colors that echo
 * her costume in *The Good Place*: a purple top with buttons over a white
 * blouse, a darker skirt, dark hair gathered back. These come from general
 * memory of the costume, not a reference image; compare and adjust freely.
 * Her face is a stylized cartoon, not a likeness of the actor, and her skin
 * stays the shared neutral grey like everyone else's (the authors' call).
 */
export const CHARACTERS = Object.freeze({
  sartre: {
    id: 'sartre',
    label: 'Sartre',
    colors: { top: '#4f6bed', bottom: '#262b40', accent: '#ffd166' },
    proportions: { scale: 0.94, head: 0.29, shoulderWidth: 0.42 },
  },
  camus: {
    id: 'camus',
    label: 'Camus',
    colors: { top: '#ef6f6c', bottom: '#33313b', accent: '#f7f3e3' },
    proportions: { scale: 1.0, legUpper: 0.45, legLower: 0.44, torso: 0.48 },
  },
  deBeauvoir: {
    id: 'deBeauvoir',
    label: 'de Beauvoir',
    colors: { top: '#9b5de5', bottom: '#2d2a3e', accent: '#f4a261' },
    proportions: { scale: 0.97, shoulderWidth: 0.4, torsoWidth: 0.33, neck: 0.08 },
  },
  fanon: {
    id: 'fanon',
    label: 'Fanon',
    colors: { top: '#06a77d', bottom: '#24323a', accent: '#f9c74f' },
    proportions: { scale: 1.02, torso: 0.54, shoulderWidth: 0.46 },
  },
  sisyphus: {
    id: 'sisyphus',
    label: 'Sisyphus',
    colors: { top: '#f28f3b', bottom: '#3b3049', accent: '#8ecae6' },
    proportions: { scale: 1.03, torsoWidth: 0.4, armRadius: 0.062, legRadius: 0.082 },
  },
  evelyn: {
    id: 'evelyn',
    label: 'Evelyn',
    colors: { top: '#e84a8a', bottom: '#2c2c54', accent: '#7bdff2' },
    proportions: { scale: 0.92, armUpper: 0.29, head: 0.28, torsoDepth: 0.2 },
  },
  michael: {
    id: 'michael',
    label: 'Michael',
    colors: { top: '#43bccd', bottom: '#2f2f2f', accent: '#ff9f1c' },
    proportions: { scale: 1.07, shoulderWidth: 0.45, torsoWidth: 0.38 },
  },
  janet: {
    id: 'janet',
    label: 'Janet',
    colors: {
      top: '#6a3f9e',
      sleeves: '#f3f0f8',
      collar: '#f7f5fb',
      bottom: '#4e2d78',
      legs: '#3a3447',
      shoes: '#2a2331',
      accent: '#c7adff',
      hair: '#3b2a20',
      lips: '#b0566f',
    },
    proportions: { scale: 0.95, shoulderWidth: 0.38, torsoWidth: 0.31, torsoDepth: 0.19, armRadius: 0.047, legRadius: 0.064, hipWidth: 0.18, neck: 0.075 },
    style: { hair: 'gathered', skirt: true, collar: 'shirt', face: 'detailed', buttons: 3 },
  },
});

export const CHARACTER_IDS = Object.freeze(Object.keys(CHARACTERS));

export function getCharacterDef(id) {
  return CHARACTERS[id] ?? null;
}
