/**
 * Developer mode is on when the URL has ?dev=1, for example
 * http://localhost:5173/mol-final-robert-charlie/?dev=1
 *
 * Dev mode unlocks every module, adds a step jumper, shows an FPS counter,
 * and keeps progress in memory only (it never overwrites saved progress).
 */
export const DEV_MODE = new URLSearchParams(window.location.search).get('dev') === '1';
