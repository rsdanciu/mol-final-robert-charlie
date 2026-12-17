import { VideoPlayer } from '../VideoPlayer.js';

/** "video" step: see VideoPlayer for loading, pausing and completion rules. */
export function renderVideo({ step, label, container, stage, complete, isComplete }) {
  const player = new VideoPlayer({ step, stepLabel: label, stage, wasComplete: isComplete(), onComplete: complete });
  player.mount(container);
  player.activate(); // the user has reached this step: loading may start now
  if (step.mustWatch !== true) complete();
  return { dispose: () => player.dispose() };
}
