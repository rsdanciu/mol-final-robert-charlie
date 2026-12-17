/**
 * MOVE LIBRARY: keyframe data for the shared rig.
 *
 * A move is data, not code, and it names joints instead of meshes, so the same
 * move plays on every character (see src/characters/rig.js for the joint list
 * and axis conventions). src/animation/clips.js turns a move into a
 * THREE.AnimationClip for a specific character, and Character.play() runs it
 * through that character's THREE.AnimationMixer.
 *
 * Format
 *   registerMoves({
 *     moveName: {
 *       duration: 1.2,          // seconds
 *       loop: false,            // true = repeats (idle, stances); false = one-shot
 *       fade: 0.2,              // optional default cross-fade, seconds
 *       tracks: {
 *         jointName: {
 *           rot: [[time, [xDeg, yDeg, zDeg], ease?], ...],   // rotation from rest (Euler XYZ, degrees)
 *           pos: [[time, [x, y, z], ease?], ...],            // offset from rest position (meters, default build)
 *         },
 *       },
 *     },
 *   });
 *
 *   ease (optional, per key) shapes the motion INTO that key:
 *   'inOut' (default), 'in', 'out', 'linear', 'step'.
 *
 * Axis cheat sheet (figure faces +Z, its left side is +X):
 *   upperArm X negative  → arm swings forward/up      lowerArm X negative → elbow bends
 *   upperArmL Z positive → left arm out to the side   upperArmR Z negative → right arm out
 *   upperLeg X negative  → thigh forward               lowerLeg X positive → knee bends
 *   spine/head X positive → lean/nod forward           Y → turn left (+) / right (-)
 *   pos offsets are scaled to each character's leg length, so a crouch fits any build.
 *
 * Looping moves should end on the same values they start with.
 * Sword-fight moves will live in their own file (e.g. moves.sword.js) and call
 * registerMoves() the same way. Nothing here is choreography.
 */
const MOVES = new Map();

export function registerMoves(definitions) {
  for (const [name, move] of Object.entries(definitions)) {
    if (MOVES.has(name)) console.warn(`[moves] Move "${name}" was registered twice; the later one wins.`);
    MOVES.set(name, Object.freeze({ fade: 0.25, loop: false, ...move, name }));
  }
}

export function getMove(name) {
  return MOVES.get(name) ?? null;
}

export function listMoves() {
  return [...MOVES.keys()];
}

// ---- Core moves used everywhere ------------------------------------------

registerMoves({
  /** Subtle breathing and weight shift so characters never stand frozen. */
  idle: {
    duration: 4,
    loop: true,
    fade: 0.4,
    tracks: {
      hips: { pos: [[0, [0, 0, 0]], [2, [0, -0.008, 0]], [4, [0, 0, 0]]] },
      spine: { rot: [[0, [0, 0, 0]], [2, [2, 0, 0.8]], [4, [0, 0, 0]]] },
      head: { rot: [[0, [0, 0, 0]], [1.3, [-2, 4, 0]], [2.7, [1, -3, 0]], [4, [0, 0, 0]]] },
      upperArmL: { rot: [[0, [0, 0, 4]], [2, [3, 0, 6]], [4, [0, 0, 4]]] },
      upperArmR: { rot: [[0, [0, 0, -4]], [2, [3, 0, -6]], [4, [0, 0, -4]]] },
      lowerArmL: { rot: [[0, [-8, 0, 0]], [2, [-11, 0, 0]], [4, [-8, 0, 0]]] },
      lowerArmR: { rot: [[0, [-8, 0, 0]], [2, [-11, 0, 0]], [4, [-8, 0, 0]]] },
    },
  },
});
