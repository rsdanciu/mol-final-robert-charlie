import { registerMoves } from './moves.js';

/**
 * Janet's moves (the narrator, src/narration/). Like every move they use only
 * the shared joints, so they would play on any character.
 *
 *   janet-idle       hands clasped in front at the waist, small sway and head tilt (loop)
 *   janet-walk       brisk walk cycle (loop; the narrator matches its speed to her travel)
 *   janet-present-l  opens her left arm toward text on her left (screen right), then relaxes
 *   janet-present-r  the same with her right arm (text on screen left)
 *   janet-wave       a friendly wave with her right hand
 *   janet-self       speaking about herself: right hand to her chest, left hand
 *                    opening a little, a small nod (used for monologue parts)
 */
const CLASP_L = [-12, -40, -8];
const CLASP_R = [-12, 40, 8];
const CLASP_ELBOW = [-74, 0, 0];

registerMoves({
  'janet-idle': {
    duration: 4.6,
    loop: true,
    fade: 0.35,
    tracks: {
      hips: { pos: [[0, [0, 0, 0]], [2.3, [0, -0.006, 0]], [4.6, [0, 0, 0]]] },
      spine: { rot: [[0, [1, 0, 0]], [2.3, [2.5, 0, 1.2]], [4.6, [1, 0, 0]]] },
      head: { rot: [[0, [2, 0, -5]], [1.5, [0, 4, -7]], [3.1, [3, -3, -4]], [4.6, [2, 0, -5]]] },
      upperArmL: { rot: [[0, CLASP_L], [2.3, [-14, -40, -9]], [4.6, CLASP_L]] },
      upperArmR: { rot: [[0, CLASP_R], [2.3, [-14, 40, 9]], [4.6, CLASP_R]] },
      lowerArmL: { rot: [[0, CLASP_ELBOW], [2.3, [-77, 0, 0]], [4.6, CLASP_ELBOW]] },
      lowerArmR: { rot: [[0, CLASP_ELBOW], [2.3, [-77, 0, 0]], [4.6, CLASP_ELBOW]] },
    },
  },

  'janet-walk': {
    duration: 0.9,
    loop: true,
    fade: 0.18,
    tracks: {
      hips: { pos: [[0, [0, -0.018, 0]], [0.225, [0, 0.006, 0]], [0.45, [0, -0.018, 0]], [0.675, [0, 0.006, 0]], [0.9, [0, -0.018, 0]]] },
      spine: { rot: [[0, [4, -5, 0]], [0.45, [4, 5, 0]], [0.9, [4, -5, 0]]] },
      head: { rot: [[0, [-3, 4, 0]], [0.45, [-3, -4, 0]], [0.9, [-3, 4, 0]]] },
      upperLegL: { rot: [[0, [-20, 0, 0]], [0.45, [18, 0, 0]], [0.9, [-20, 0, 0]]] },
      upperLegR: { rot: [[0, [18, 0, 0]], [0.45, [-20, 0, 0]], [0.9, [18, 0, 0]]] },
      lowerLegL: { rot: [[0, [4, 0, 0]], [0.45, [10, 0, 0]], [0.65, [42, 0, 0]], [0.9, [4, 0, 0]]] },
      lowerLegR: { rot: [[0, [10, 0, 0]], [0.2, [42, 0, 0]], [0.45, [4, 0, 0]], [0.9, [10, 0, 0]]] },
      upperArmL: { rot: [[0, [16, 0, 5]], [0.45, [-18, 0, 5]], [0.9, [16, 0, 5]]] },
      upperArmR: { rot: [[0, [-18, 0, -5]], [0.45, [16, 0, -5]], [0.9, [-18, 0, -5]]] },
      lowerArmL: { rot: [[0, [-14, 0, 0]], [0.45, [-26, 0, 0]], [0.9, [-14, 0, 0]]] },
      lowerArmR: { rot: [[0, [-26, 0, 0]], [0.45, [-14, 0, 0]], [0.9, [-26, 0, 0]]] },
    },
  },

  'janet-self': {
    duration: 3.2,
    fade: 0.3,
    tracks: {
      upperArmR: { rot: [[0, CLASP_R], [0.5, [-26, 24, 16], 'out'], [2.6, [-26, 24, 16]], [3.2, CLASP_R]] },
      lowerArmR: { rot: [[0, CLASP_ELBOW], [0.5, [-104, 0, 0], 'out'], [2.6, [-104, 0, 0]], [3.2, CLASP_ELBOW]] },
      upperArmL: { rot: [[0, CLASP_L], [0.6, [-22, -6, 16]], [2.6, [-22, -6, 16]], [3.2, CLASP_L]] },
      lowerArmL: { rot: [[0, CLASP_ELBOW], [0.6, [-46, 0, 0]], [2.6, [-46, 0, 0]], [3.2, CLASP_ELBOW]] },
      spine: { rot: [[0, [0, 0, 0]], [0.5, [-3, 0, 0]], [2.6, [-2, 0, 1]], [3.2, [0, 0, 0]]] },
      head: { rot: [[0, [0, 0, 0]], [0.6, [7, 0, 5]], [1.3, [1, 0, -3]], [2.1, [6, 0, 4]], [2.6, [3, 0, 2]], [3.2, [0, 0, 0]]] },
    },
  },

  'janet-present-l': present(1),
  'janet-present-r': present(-1),

  'janet-wave': {
    duration: 1.6,
    fade: 0.2,
    tracks: {
      upperArmR: { rot: [[0, CLASP_R], [0.3, [-8, 0, -148], 'out'], [1.3, [-8, 0, -148]], [1.6, CLASP_R]] },
      lowerArmR: {
        rot: [[0, CLASP_ELBOW], [0.3, [-12, 0, 18]], [0.5, [-12, 0, -22]], [0.7, [-12, 0, 18]], [0.9, [-12, 0, -22]], [1.1, [-12, 0, 18]], [1.3, [-12, 0, 0]], [1.6, CLASP_ELBOW]],
      },
      upperArmL: { rot: [[0, CLASP_L], [0.3, [-4, 0, 6]], [1.3, [-4, 0, 6]], [1.6, CLASP_L]] },
      lowerArmL: { rot: [[0, CLASP_ELBOW], [0.3, [-12, 0, 0]], [1.3, [-12, 0, 0]], [1.6, CLASP_ELBOW]] },
      head: { rot: [[0, [0, 0, 0]], [0.3, [-2, 0, -9]], [1.3, [-2, 0, -9]], [1.6, [0, 0, 0]]] },
      spine: { rot: [[0, [0, 0, 0]], [0.3, [0, 0, 3]], [1.3, [0, 0, 3]], [1.6, [0, 0, 0]]] },
    },
  },
});

/** Opens one arm toward the text. side 1 = her left arm (+X), -1 = her right arm. */
function present(side) {
  const arm = side > 0 ? 'L' : 'R';
  const other = side > 0 ? 'R' : 'L';
  const clasp = side > 0 ? CLASP_L : CLASP_R;
  const otherClasp = side > 0 ? CLASP_R : CLASP_L;
  const open = [-42, side * -12, side * 44];
  const relaxed = [-4, 0, side * -5];
  return {
    duration: 2.8,
    fade: 0.25,
    tracks: {
      [`upperArm${arm}`]: { rot: [[0, clasp], [0.5, open, 'out'], [2.2, open], [2.8, clasp]] },
      [`lowerArm${arm}`]: { rot: [[0, CLASP_ELBOW], [0.5, [-28, 0, 0], 'out'], [2.2, [-28, 0, 0]], [2.8, CLASP_ELBOW]] },
      [`upperArm${other}`]: { rot: [[0, otherClasp], [0.5, relaxed], [2.2, relaxed], [2.8, otherClasp]] },
      [`lowerArm${other}`]: { rot: [[0, CLASP_ELBOW], [0.5, [-14, 0, 0]], [2.2, [-14, 0, 0]], [2.8, CLASP_ELBOW]] },
      head: { rot: [[0, [0, 0, 0]], [0.5, [2, side * 16, side * 5]], [2.2, [2, side * 16, side * 5]], [2.8, [0, 0, 0]]] },
      spine: { rot: [[0, [0, 0, 0]], [0.5, [0, side * 9, 0]], [2.2, [0, side * 9, 0]], [2.8, [0, 0, 0]]] },
    },
  };
}
