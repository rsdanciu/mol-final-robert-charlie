import { PATHS } from './config.js';

/**
 * Every runtime URL is built from Vite's BASE_URL so the same code works on
 * localhost (`/mol-final-robert-charlie/`) and on GitHub Pages
 * (`https://<user>.github.io/mol-final-robert-charlie/`). Never write a URL
 * that starts with "/" by hand.
 */
export const BASE_URL = import.meta.env.BASE_URL; // always ends with "/"

/** URL for any file inside public/. `relativePath` is relative to public/. */
export function assetUrl(relativePath) {
  const clean = String(relativePath).replace(/^\/+/, '');
  return BASE_URL + encodeURI(clean);
}

/** public/json/<file> */
export const jsonUrl = (file) => assetUrl(PATHS.json + file);
/** public/json/modules/<file> */
export const moduleUrl = (file) => assetUrl(PATHS.modules + file);
/** public/json/quizzes/<file> */
export const quizUrl = (file) => assetUrl(PATHS.quizzes + file);
/** public/json/interactions/<file> (data files of interaction scenes) */
export const interactionUrl = (file) => assetUrl(PATHS.interactions + file);
/** public/assets/videos/<file> */
export const videoUrl = (file) => assetUrl(PATHS.videos + file);
/** public/assets/videos/posters/<file> */
export const posterUrl = (file) => assetUrl(PATHS.posters + file);
/** public/assets/videos/captions/<file> */
export const captionsUrl = (file) => assetUrl(PATHS.captions + file);
