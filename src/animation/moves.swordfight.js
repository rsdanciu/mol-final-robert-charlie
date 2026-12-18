import { SWORDFIGHT } from '../core/config.js';
import { registerMoves } from './moves.js';

/**
 * THE SWORD FIGHT'S CLIP MODULE (Module 3, interactionId "swordfight").
 *
 * Every move of the fight is a named keyframe clip here, in the shared move
 * format (src/animation/moves.js), so it plays through each character's
 * THREE.AnimationMixer on the shared rig. The names are the ones the authors
 * listed and the ones public/json/interactions/swordfight.json uses:
 *
 *   idle             guard stance, sword held up in front (loop)
 *   attack_overhead  Power: overhead swing that lands on Love's raised sword
 *   attack_heavy     Power: a bigger wind-up and a harder overhead blow
 *   block_pushback   Love: high block, pushed back a step (the scene moves her root)
 *   knockdown_knee   Love: high block, then knocked down to one knee (holds)
 *   stand_up         Love: rises from the knee back to guard
 *   raise_sword      Power: raises the sword high for a final blow (holds)
 *   parry            Love: sweeps the blade up and out, deflecting the blow (never a strike)
 *   disarmed_recoil  Power: swings down, the sword is knocked away, recoils (holds)
 *   drop_sword       Love: lowers the arm and lets go of the sword (holds)
 *   extend_hand      Love: reaches an open hand toward Power (holds)
 *   bow_head         Power: lowers its head (holds)
 *
 * They are registered as "swordfight:<name>" (SWORDFIGHT_MOVE(name)) so this
 * fight's "idle" does not replace the project-wide "idle" every other figure uses.
 *
 * Conventions (see the axis cheat sheet in moves.js): the figure faces +Z and
 * its right hand holds the sword (socket handR). The fight mounts the sword in
 * line with the forearm (tilted 10° forward, like a grip), so the blade
 * continues the lower arm: arm hanging = blade down, forearm raised forward =
 * blade up and forward. upperArm X negative raises the arm forward/up; lowerArm
 * X negative bends the elbow; lowerArm Z turns the forearm sideways (the high
 * block angles the blade a little across).
 * Moves that end in "holds" are played with returnTo: null by the fight.
 */
/** The clip names (kept in src/core/config.js so the Node content check can use them too). */
export const SWORDFIGHT_CLIPS = SWORDFIGHT.clips;

export const SWORDFIGHT_MOVE = (name) => `swordfight:${name}`;

/**
 * Tempo of the fight's one-shot clips (prompt 15: "increase the duration of each
 * animation"). Every key time below is written at the original pace and
 * stretched by this factor; the scripted events in the fight scene use the same
 * factor so they stay in sync. The guard idle keeps its own pace.
 */
export const FIGHT_TEMPO = 1.6;

// ---- shared poses ----------------------------------------------------------------
// Guard: sword arm forward, elbow bent, blade up and forward.
const G = {
  hips: [0, -0.03, 0],
  spine: [4, 0, 0],
  head: [-2, 0, 0],
  upperArmR: [-40, 0, -8],
  lowerArmR: [-95, 0, 0],
  upperArmL: [-20, 0, 14],
  lowerArmL: [-50, 0, 0],
  upperLegL: [-14, 0, 5],
  lowerLegL: [16, 0, 0],
  upperLegR: [10, 0, -5],
  lowerLegR: [14, 0, 0],
};
// High block: sword arm raised above the head, blade up and slightly back, angled
// across a little so the downward blow meets it.
const BLOCK = {
  upperArmR: [-150, 0, -6],
  lowerArmR: [-40, 0, 30],
  upperArmL: [-140, 0, 10],
  lowerArmL: [-45, 0, 0],
  spine: [-4, 0, 0],
  head: [-14, 0, 0],
};
// One knee: left knee on the ground, right foot planted in front, sword lowered.
const KNEEL = {
  hips: [0, -0.4, 0],
  upperLegL: [8, 0, 4],
  lowerLegL: [96, 0, 0],
  upperLegR: [-84, 0, -6],
  lowerLegR: [86, 0, 0],
  spine: [16, 0, 0],
  head: [10, 0, 0],
  upperArmR: [-24, 0, -16],
  lowerArmR: [-30, 0, 0],
  upperArmL: [-8, 0, 18],
  lowerArmL: [-36, 0, 0],
};
// Raised: sword lifted high over the head for a blow.
const RAISED = {
  upperArmR: [-176, 0, -6],
  lowerArmR: [-22, 0, 0],
  upperArmL: [-40, 0, 18],
  lowerArmL: [-60, 0, 0],
  spine: [-8, 0, 0],
  head: [-8, 0, 0],
};
// Arms down, empty-handed (after dropping the sword).
const LOWERED = { upperArmR: [-4, 0, -6], lowerArmR: [-8, 0, 0], upperArmL: [-6, 0, 8], lowerArmL: [-12, 0, 0], head: [6, 0, 0], spine: [2, 0, 0] };
// The open hand toward Power.
const REACH = { upperArmR: [-80, 0, 0], lowerArmR: [-6, 0, 0], upperArmL: [-6, 0, 8], lowerArmL: [-12, 0, 0], spine: [10, 0, 0], head: [-4, 0, 0] };
// Power after the disarm: arms half up, leaning back.
const RECOILED = { upperArmR: [-35, 0, -16], lowerArmR: [-40, 0, 0], upperArmL: [-30, 0, 20], lowerArmL: [-50, 0, 0], spine: [-8, 0, 0], head: [-6, 0, 0] };

/** rot track from [time, pose] pairs for one joint, missing poses fall back to the guard. */
function track(joint, keys) {
  return { rot: keys.map(([t, pose, ease]) => [t, pose[joint] ?? G[joint], ...(ease ? [ease] : [])]) };
}

/** Builds a move from [time, pose, ease?] keys; every joint follows the same key times. */
function poses(duration, keys, { loop = false, fade = 0.25, tempo = FIGHT_TEMPO } = {}) {
  const timed = keys.map(([t, ...rest]) => [t * tempo, ...rest]);
  const joints = ['spine', 'head', 'upperArmR', 'lowerArmR', 'upperArmL', 'lowerArmL', 'upperLegL', 'lowerLegL', 'upperLegR', 'lowerLegR'];
  const tracks = Object.fromEntries(joints.map((j) => [j, track(j, timed)]));
  tracks.hips = { pos: timed.map(([t, pose, ease]) => [t, pose.hips ?? G.hips, ...(ease ? [ease] : [])]) };
  return { duration: duration * tempo, loop, fade, tracks };
}

const merge = (...parts) => Object.assign({}, G, ...parts);

const STRIKE_WINDUP = { upperArmR: [-172, 0, -6], lowerArmR: [-45, 0, 0], spine: [-10, 0, 0], head: [-10, 0, 0] };
const STRIKE_CONTACT = { upperArmR: [-88, 0, -4], lowerArmR: [-4, 0, 0], spine: [16, 0, 0], head: [-4, 0, 0], upperLegL: [-26, 0, 5], lowerLegL: [24, 0, 0] };
const HEAVY_WINDUP = { ...STRIKE_WINDUP, upperArmR: [-178, 0, -10], lowerArmR: [-70, 0, 0], spine: [-16, -18, 0], head: [-12, 10, 0] };
const HEAVY_CONTACT = { ...STRIKE_CONTACT, upperArmR: [-78, 0, -4], lowerArmR: [0, 0, 0], spine: [24, 6, 0] };

const out = 'out';
const inn = 'in';

registerMoves({
  [SWORDFIGHT_MOVE('idle')]: {
    duration: 2.6,
    loop: true,
    fade: 0.35,
    tracks: {
      ...poses(
        2.6,
        [
          [0, G],
          [1.3, merge({ spine: [6, 0, 0], upperArmR: [-42, 0, -8], hips: [0, -0.04, 0] })],
          [2.6, G],
        ],
        { tempo: 1 },
      ).tracks,
    },
  },

  [SWORDFIGHT_MOVE('attack_overhead')]: poses(1.5, [
    [0, G],
    [0.45, merge(STRIKE_WINDUP)],
    [0.72, merge(STRIKE_CONTACT), inn],
    [0.95, merge(STRIKE_CONTACT)],
    [1.5, G],
  ]),

  [SWORDFIGHT_MOVE('attack_heavy')]: poses(1.9, [
    [0, G],
    [0.7, merge(HEAVY_WINDUP)],
    [1.0, merge(HEAVY_CONTACT), inn],
    [1.25, merge(HEAVY_CONTACT, { spine: [28, 6, 0] })],
    [1.9, G],
  ]),

  [SWORDFIGHT_MOVE('block_pushback')]: poses(1.6, [
    [0, G],
    [0.4, merge(BLOCK), out],
    [0.72, merge(BLOCK)],
    [0.95, merge(BLOCK, { spine: [-14, 0, 0], head: [-18, 0, 0], upperLegL: [-30, 0, 5], lowerLegL: [10, 0, 0] }), out],
    [1.6, G],
  ]),

  [SWORDFIGHT_MOVE('knockdown_knee')]: poses(2.0, [
    [0, G],
    [0.6, merge(BLOCK), out],
    [1.0, merge(BLOCK)],
    [1.45, merge(KNEEL), out],
    [2.0, merge(KNEEL)],
  ]),

  [SWORDFIGHT_MOVE('stand_up')]: poses(1.4, [
    [0, merge(KNEEL)],
    [0.5, merge(KNEEL, { spine: [26, 0, 0], hips: [0, -0.3, 0] })],
    [1.1, merge({ spine: [8, 0, 0] })],
    [1.4, G],
  ]),

  [SWORDFIGHT_MOVE('raise_sword')]: poses(1.3, [
    [0, G],
    [0.8, merge(RAISED), out],
    [1.3, merge(RAISED)],
  ]),

  [SWORDFIGHT_MOVE('parry')]: poses(1.3, [
    [0, G],
    [0.25, merge({ upperArmR: [-60, 0, 10], lowerArmR: [-80, 0, 0], spine: [6, 10, 0] })],
    [0.42, merge({ upperArmR: [-145, 0, -45], lowerArmR: [-10, 0, 0], spine: [-4, -12, 0], head: [-10, 0, 0] }), out],
    [0.75, merge({ upperArmR: [-140, 0, -50], lowerArmR: [-10, 0, 0], spine: [-2, -10, 0] })],
    [1.3, G],
  ]),

  [SWORDFIGHT_MOVE('disarmed_recoil')]: poses(1.8, [
    [0, merge(RAISED)],
    [0.38, merge(STRIKE_CONTACT), inn],
    [0.46, merge(STRIKE_CONTACT, { upperArmR: [-140, 0, -40], lowerArmR: [-30, 0, 0] }), out],
    [0.85, merge({ upperArmR: [-100, 0, -30], lowerArmR: [-60, 0, 0], upperArmL: [-70, 0, 30], lowerArmL: [-60, 0, 0], spine: [-18, 0, 0], head: [-16, 0, 0], upperLegL: [6, 0, 5], upperLegR: [24, 0, -5] }), out],
    [1.8, merge(RECOILED)],
  ]),

  [SWORDFIGHT_MOVE('drop_sword')]: poses(1.0, [
    [0, G],
    [0.3, merge({ upperArmR: [-25, 0, -12], lowerArmR: [-20, 0, 0], head: [8, 0, 0] })],
    [1.0, merge(LOWERED)],
  ]),

  [SWORDFIGHT_MOVE('extend_hand')]: poses(1.4, [
    [0, merge(LOWERED)],
    [0.9, merge(REACH), out],
    [1.4, merge(REACH)],
  ]),

  [SWORDFIGHT_MOVE('bow_head')]: poses(2.2, [
    [0, merge(RECOILED)],
    [0.8, merge({ upperArmR: [-30, 0, -14], lowerArmR: [-34, 0, 0], upperArmL: [-26, 0, 18], lowerArmL: [-40, 0, 0], spine: [-4, 0, 0], head: [0, 0, 0] })],
    [2.2, merge({ upperArmR: [-2, 0, -6], lowerArmR: [-10, 0, 0], upperArmL: [-2, 0, 6], lowerArmL: [-10, 0, 0], spine: [12, 0, 0], head: [34, 0, 0] })],
  ]),
});
