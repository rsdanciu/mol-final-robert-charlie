import * as THREE from 'three';
import { DEFAULT_PROPORTIONS, JOINTS } from '../characters/rig.js';

/**
 * Converts move data (src/animation/moves.js) into a THREE.AnimationClip for
 * one character.
 *
 * - Rotation keys are relative to the shared rest pose, so they are the same
 *   for every character.
 * - Position keys are offsets added to THIS character's rest position and
 *   scaled by its leg length, so moves fit tall and short builds alike.
 * - three.js can only interpolate quaternion tracks linearly, so eased motion
 *   is "baked": each segment is sampled at BAKE_FPS with its easing curve
 *   (quaternions use slerp between samples).
 *
 * Track names are "<joint>.quaternion" / "<joint>.position". The mixer is
 * rooted at the character, so names resolve inside that character only.
 */
const BAKE_FPS = 30;

const EASES = {
  linear: (x) => x,
  in: (x) => 1 - Math.cos((x * Math.PI) / 2),
  out: (x) => Math.sin((x * Math.PI) / 2),
  inOut: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  step: (x) => (x < 1 ? 0 : 1),
};

const DEG = Math.PI / 180;
const DEFAULT_LEG = DEFAULT_PROPORTIONS.legUpper + DEFAULT_PROPORTIONS.legLower;
const warned = new Set();
const _euler = new THREE.Euler();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _q = new THREE.Quaternion();

/**
 * @param {object} move  a registered move
 * @param {{ rest: object, proportions: object }} figure  output of buildFigure()
 */
export function buildClip(move, figure) {
  const tracks = [];
  const p = figure.proportions;
  const posScale = ((p.legUpper + p.legLower) * p.scale) / DEFAULT_LEG;

  for (const [joint, channels] of Object.entries(move.tracks ?? {})) {
    if (!JOINTS.includes(joint)) {
      warnOnce(`[moves] "${move.name}" animates unknown joint "${joint}". Valid joints: ${JOINTS.join(', ')}.`);
      continue;
    }
    if (channels.rot?.length) {
      const keys = normalizeKeys(channels.rot, move.duration);
      const { times, values } = bake(keys, 4, (from, to, k, out, o) => {
        toQuaternion(from, _qa);
        toQuaternion(to, _qb);
        _q.slerpQuaternions(_qa, _qb, k);
        out[o] = _q.x;
        out[o + 1] = _q.y;
        out[o + 2] = _q.z;
        out[o + 3] = _q.w;
      });
      tracks.push(new THREE.QuaternionKeyframeTrack(`${joint}.quaternion`, times, values));
    }
    if (channels.pos?.length) {
      const rest = figure.rest[joint].position;
      const keys = normalizeKeys(channels.pos, move.duration);
      const { times, values } = bake(keys, 3, (from, to, k, out, o) => {
        out[o] = rest.x + (from[0] + (to[0] - from[0]) * k) * posScale;
        out[o + 1] = rest.y + (from[1] + (to[1] - from[1]) * k) * posScale;
        out[o + 2] = rest.z + (from[2] + (to[2] - from[2]) * k) * posScale;
      });
      tracks.push(new THREE.VectorKeyframeTrack(`${joint}.position`, times, values));
    }
  }

  const clip = new THREE.AnimationClip(move.name, move.duration, tracks);
  clip.optimize();
  return clip;
}

/** Sorts keys, clamps them to [0, duration] and pads both ends so the clip covers its full length. */
function normalizeKeys(keys, duration) {
  const sorted = keys
    .map(([t, v, ease]) => [Math.min(Math.max(t, 0), duration), v, ease])
    .sort((a, b) => a[0] - b[0]);
  if (sorted[0][0] > 0) sorted.unshift([0, sorted[0][1], 'linear']);
  const last = sorted[sorted.length - 1];
  if (last[0] < duration) sorted.push([duration, last[1], 'linear']);
  return sorted;
}

function bake(keys, stride, write) {
  const times = [];
  const values = [];
  const push = (t, from, to, k) => {
    times.push(t);
    const o = values.length;
    values.length += stride;
    write(from, to, k, values, o);
  };
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1, easeName = 'inOut'] = keys[i + 1];
    const ease = EASES[easeName] ?? EASES.inOut;
    const span = t1 - t0;
    const samples = span > 0 ? Math.max(1, Math.ceil(span * BAKE_FPS)) : 1;
    for (let s = 0; s < samples; s++) {
      const u = s / samples;
      push(t0 + span * u, v0, v1, ease(u));
    }
  }
  const [tLast, vLast] = keys[keys.length - 1];
  push(tLast, vLast, vLast, 1);
  return { times, values };
}

function toQuaternion([x, y, z], target) {
  _euler.set(x * DEG, y * DEG, z * DEG, 'XYZ');
  return target.setFromEuler(_euler);
}

function warnOnce(message) {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(message);
}
