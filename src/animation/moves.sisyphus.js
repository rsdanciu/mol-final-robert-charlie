import { registerMoves } from './moves.js';

/**
 * Moves for the Sisyphus scene behind Janet (src/narration/backdrops/sisyphus.js).
 * Like every move they use only the shared joints.
 *
 *   sisyphus-push    leaning into the boulder, arms forward, slow driving steps (loop)
 *   sisyphus-slump   the boulder slips away: arms drop, head sinks (one-shot, holds)
 *   sisyphus-trudge  a slow, heavy walk back down (loop)
 */
const ARM_PUSH_L = [-96, 0, -8];
const ARM_PUSH_R = [-96, 0, 8];
const ELBOW_PUSH = [-24, 0, 0];

registerMoves({
  'sisyphus-push': {
    duration: 1.6,
    loop: true,
    fade: 0.35,
    tracks: {
      hips: { pos: [[0, [0, -0.05, 0]], [0.4, [0, -0.03, 0]], [0.8, [0, -0.05, 0]], [1.2, [0, -0.03, 0]], [1.6, [0, -0.05, 0]]] },
      spine: { rot: [[0, [30, -3, 0]], [0.8, [32, 3, 0]], [1.6, [30, -3, 0]]] },
      head: { rot: [[0, [-24, 0, 0]], [0.8, [-20, 0, 0]], [1.6, [-24, 0, 0]]] },
      upperArmL: { rot: [[0, ARM_PUSH_L], [0.8, [-92, 0, -8]], [1.6, ARM_PUSH_L]] },
      upperArmR: { rot: [[0, [-92, 0, 8]], [0.8, ARM_PUSH_R], [1.6, [-92, 0, 8]]] },
      lowerArmL: { rot: [[0, ELBOW_PUSH], [0.8, [-30, 0, 0]], [1.6, ELBOW_PUSH]] },
      lowerArmR: { rot: [[0, [-30, 0, 0]], [0.8, ELBOW_PUSH], [1.6, [-30, 0, 0]]] },
      upperLegL: { rot: [[0, [-34, 0, 0]], [0.8, [16, 0, 0]], [1.6, [-34, 0, 0]]] },
      upperLegR: { rot: [[0, [16, 0, 0]], [0.8, [-34, 0, 0]], [1.6, [16, 0, 0]]] },
      lowerLegL: { rot: [[0, [26, 0, 0]], [0.5, [14, 0, 0]], [0.8, [18, 0, 0]], [1.2, [52, 0, 0]], [1.6, [26, 0, 0]]] },
      lowerLegR: { rot: [[0, [18, 0, 0]], [0.4, [52, 0, 0]], [0.8, [26, 0, 0]], [1.3, [14, 0, 0]], [1.6, [18, 0, 0]]] },
    },
  },

  'sisyphus-slump': {
    duration: 1.4,
    fade: 0.25,
    tracks: {
      hips: { pos: [[0, [0, -0.05, 0]], [0.6, [0, -0.01, 0]], [1.4, [0, -0.02, 0]]] },
      spine: { rot: [[0, [30, 0, 0]], [0.5, [6, 0, 0]], [1.4, [16, 0, 0]]] },
      head: { rot: [[0, [-24, 0, 0]], [0.5, [-8, 0, 0]], [1.4, [26, 0, 0]]] },
      upperArmL: { rot: [[0, ARM_PUSH_L], [0.6, [-30, 0, 4]], [1.4, [2, 0, 4]]] },
      upperArmR: { rot: [[0, ARM_PUSH_R], [0.6, [-30, 0, -4]], [1.4, [2, 0, -4]]] },
      lowerArmL: { rot: [[0, ELBOW_PUSH], [1.4, [-6, 0, 0]]] },
      lowerArmR: { rot: [[0, ELBOW_PUSH], [1.4, [-6, 0, 0]]] },
      upperLegL: { rot: [[0, [-20, 0, 0]], [0.8, [0, 0, 0]], [1.4, [0, 0, 0]]] },
      upperLegR: { rot: [[0, [10, 0, 0]], [0.8, [0, 0, 0]], [1.4, [0, 0, 0]]] },
      lowerLegL: { rot: [[0, [20, 0, 0]], [0.8, [4, 0, 0]], [1.4, [4, 0, 0]]] },
      lowerLegR: { rot: [[0, [20, 0, 0]], [0.8, [4, 0, 0]], [1.4, [4, 0, 0]]] },
    },
  },

  'sisyphus-trudge': {
    duration: 1.2,
    loop: true,
    fade: 0.3,
    tracks: {
      hips: { pos: [[0, [0, -0.02, 0]], [0.3, [0, 0.004, 0]], [0.6, [0, -0.02, 0]], [0.9, [0, 0.004, 0]], [1.2, [0, -0.02, 0]]] },
      spine: { rot: [[0, [12, -4, 0]], [0.6, [12, 4, 0]], [1.2, [12, -4, 0]]] },
      head: { rot: [[0, [20, 3, 0]], [0.6, [20, -3, 0]], [1.2, [20, 3, 0]]] },
      upperLegL: { rot: [[0, [-18, 0, 0]], [0.6, [16, 0, 0]], [1.2, [-18, 0, 0]]] },
      upperLegR: { rot: [[0, [16, 0, 0]], [0.6, [-18, 0, 0]], [1.2, [16, 0, 0]]] },
      lowerLegL: { rot: [[0, [4, 0, 0]], [0.6, [10, 0, 0]], [0.85, [38, 0, 0]], [1.2, [4, 0, 0]]] },
      lowerLegR: { rot: [[0, [10, 0, 0]], [0.25, [38, 0, 0]], [0.6, [4, 0, 0]], [1.2, [10, 0, 0]]] },
      upperArmL: { rot: [[0, [10, 0, 4]], [0.6, [-8, 0, 4]], [1.2, [10, 0, 4]]] },
      upperArmR: { rot: [[0, [-8, 0, -4]], [0.6, [10, 0, -4]], [1.2, [-8, 0, -4]]] },
      lowerArmL: { rot: [[0, [-8, 0, 0]], [1.2, [-8, 0, 0]]] },
      lowerArmR: { rot: [[0, [-8, 0, 0]], [1.2, [-8, 0, 0]]] },
    },
  },
});
