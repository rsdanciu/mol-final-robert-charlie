/**
 * Project-wide constants. Change values here instead of scattering literals.
 *
 * This file must stay free of browser- and Vite-only APIs (no window, no
 * import.meta.env) because scripts/validate-content.mjs imports it in Node.
 */

/** The only text allowed in content fields until real content is written by the authors. */
export const PLACEHOLDER = '[PLACEHOLDER]';

/** True when a content value is still the placeholder token (or empty). */
export function isPlaceholder(value) {
  return typeof value !== 'string' || value.trim() === '' || value.trim() === PLACEHOLDER;
}

/** Step types allowed in public/json/modules/<id>.json and the fields each one requires. */
export const STEP_FIELDS = Object.freeze({
  text: ['body'],
  quote: ['text', 'sourceId', 'location'],
  analysis: ['body'],
  janet: ['body'],
  video: ['file', 'poster', 'captions', 'mustWatch'],
  animation: ['animationId'],
  interaction: ['interactionId'],
  quiz: ['quizId'],
});

export const STEP_TYPES = Object.freeze(Object.keys(STEP_FIELDS));

/**
 * Optional fields of narrated steps (quote, analysis, janet):
 *   "monologue": { "after": "<a sentence of the text>", "lines": ["...", "..."] }
 *       Janet speaks for herself (centered, speech bubbles) right after that sentence appears.
 *   "backdrop": { "id": "<one of BACKDROP_IDS>", "speech": "..." }
 *       A small scene behind the narration; "speech" is what its character says
 *       when a part mentions him.
 */
export const NARRATED_TYPES = Object.freeze(['quote', 'analysis', 'janet']);

/**
 * The sword fight (Module 3, public/json/interactions/swordfight.json): the clip
 * names a beat may use (each is a move in src/animation/moves.swordfight.js)
 * and the two characters the file must define.
 */
export const SWORDFIGHT = Object.freeze({
  clips: Object.freeze([
    'idle',
    'attack_overhead',
    'attack_heavy',
    'block_pushback',
    'knockdown_knee',
    'stand_up',
    'raise_sword',
    'parry',
    'disarmed_recoil',
    'drop_sword',
    'extend_hand',
    'bow_head',
  ]),
  characters: Object.freeze(['love', 'power']),
});

/** Backdrops registered in src/narration/Narrator.js (BACKDROPS). */
export const BACKDROP_IDS = Object.freeze(['sisyphus']);

/** Folder layout under public/ (served at import.meta.env.BASE_URL). */
export const PATHS = Object.freeze({
  json: 'json/',
  modules: 'json/modules/',
  quizzes: 'json/quizzes/',
  interactions: 'json/interactions/',
  videos: 'assets/videos/',
  posters: 'assets/videos/posters/',
  captions: 'assets/videos/captions/',
});

/** Rendering budget. */
export const RENDER = Object.freeze({
  /** Never render more device pixels than 2x CSS pixels (4K/Retina screens would otherwise cost 4-9x). */
  maxPixelRatio: 2,
  /** Frame limiter target. Displays faster than ~90 Hz are held near this rate; 0 disables the limiter. */
  targetFps: 60,
  /** Largest simulation step after a hitch, so animations never jump. */
  maxDeltaSeconds: 0.1,
});

/** Video rules, checked by scripts/validate-content.mjs and the player. */
export const VIDEO_RULES = Object.freeze({
  /** "Under 50 MB" as decimal megabytes: stricter than GitHub's 50 MiB warning line. */
  maxBytes: 50_000_000,
  /** "720p": the SHORTER side may be at most 720 px, so portrait phone video (e.g. 540x960) is allowed. */
  maxShortSide: 720,
  /** Seconds a mustWatch video may be scrubbed past the furthest point already watched. */
  seekTolerance: 1.0,
});

/** Shape of every public/json/quizzes/<moduleId>.json. The pass mark itself is "passScore" in each file. */
export const QUIZ_RULES = Object.freeze({
  questions: 5,
  /** 2 to 4 choices per question (2 allows True/False questions, prompt 14). */
  minChoices: 2,
  maxChoices: 4,
});

/** localStorage key for saved progress. Bump the version suffix if the saved shape changes. */
export const STORAGE_KEY = 'mol-final:progress:v1';
