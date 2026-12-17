import { registerMoves } from './moves.js';

/**
 * DEV/TEST ONLY moves, used by the dev-input-test interaction to prove that
 * keyframe clips play through THREE.AnimationMixer on rigs with different
 * proportions. They are simple test motions, not choreography; delete this
 * file (and its import) once real moves exist.
 */
registerMoves({
  'dev-raise-arm-r': {
    duration: 1.4,
    fade: 0.15,
    tracks: {
      upperArmR: { rot: [[0, [0, 0, -4]], [0.45, [-165, 0, -8], 'out'], [0.9, [-165, 0, -8]], [1.4, [0, 0, -4]]] },
      lowerArmR: { rot: [[0, [-8, 0, 0]], [0.45, [-15, 0, 0]], [0.9, [-15, 0, 0]], [1.4, [-8, 0, 0]]] },
      spine: { rot: [[0, [0, 0, 0]], [0.45, [0, 0, -4]], [0.9, [0, 0, -4]], [1.4, [0, 0, 0]]] },
    },
  },
  'dev-raise-arm-l': {
    duration: 1.4,
    fade: 0.15,
    tracks: {
      upperArmL: { rot: [[0, [0, 0, 4]], [0.45, [-165, 0, 8], 'out'], [0.9, [-165, 0, 8]], [1.4, [0, 0, 4]]] },
      lowerArmL: { rot: [[0, [-8, 0, 0]], [0.45, [-15, 0, 0]], [0.9, [-15, 0, 0]], [1.4, [-8, 0, 0]]] },
      spine: { rot: [[0, [0, 0, 0]], [0.45, [0, 0, 4]], [0.9, [0, 0, 4]], [1.4, [0, 0, 0]]] },
    },
  },
  'dev-squat': {
    duration: 1.6,
    fade: 0.15,
    tracks: {
      hips: { pos: [[0, [0, 0, 0]], [0.6, [0, -0.3, -0.09]], [1.0, [0, -0.3, -0.09]], [1.6, [0, 0, 0]]] },
      spine: { rot: [[0, [0, 0, 0]], [0.6, [28, 0, 0]], [1.0, [28, 0, 0]], [1.6, [0, 0, 0]]] },
      upperLegL: { rot: [[0, [0, 0, 0]], [0.6, [-60, 0, 0]], [1.0, [-60, 0, 0]], [1.6, [0, 0, 0]]] },
      upperLegR: { rot: [[0, [0, 0, 0]], [0.6, [-60, 0, 0]], [1.0, [-60, 0, 0]], [1.6, [0, 0, 0]]] },
      lowerLegL: { rot: [[0, [0, 0, 0]], [0.6, [100, 0, 0]], [1.0, [100, 0, 0]], [1.6, [0, 0, 0]]] },
      lowerLegR: { rot: [[0, [0, 0, 0]], [0.6, [100, 0, 0]], [1.0, [100, 0, 0]], [1.6, [0, 0, 0]]] },
      upperArmL: { rot: [[0, [0, 0, 4]], [0.6, [-75, 0, 6]], [1.0, [-75, 0, 6]], [1.6, [0, 0, 4]]] },
      upperArmR: { rot: [[0, [0, 0, -4]], [0.6, [-75, 0, -6]], [1.0, [-75, 0, -6]], [1.6, [0, 0, -4]]] },
    },
  },
});
