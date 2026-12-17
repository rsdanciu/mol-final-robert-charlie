import { h } from '../../core/dom.js';
import { renderText } from './reading.js';
import { renderNarration } from './narration.js';
import { renderVideo } from './video.js';
import { renderScene } from './scene.js';
import { renderQuiz } from './quiz.js';

/**
 * Layout mode per step type (drives CSS): reading card, large video, compact
 * panel over the 3D stage ("scene"), or Janet's narration ("narration": a
 * compact control bar while the text appears on the stage).
 */
export const STEP_MODES = Object.freeze({
  text: 'reading',
  quote: 'narration',
  analysis: 'narration',
  janet: 'narration',
  video: 'video',
  animation: 'scene',
  interaction: 'scene',
  quiz: 'reading',
});

/** Interface labels for the module sidebar (step types, not content). */
export const STEP_LABELS = Object.freeze({
  text: 'Text',
  quote: 'Quote',
  analysis: 'Analysis',
  janet: 'Janet',
  video: 'Video',
  animation: 'Animation',
  interaction: 'Interaction',
  quiz: 'Quiz',
});

/** Shown beside the disabled Next button until the step is complete. */
export const STEP_HINTS = Object.freeze({
  text: 'Scroll to the end to continue',
  quote: 'Go through every part to continue',
  analysis: 'Go through every part to continue',
  janet: 'Go through every part to continue',
  video: 'Watch the whole video to continue',
  animation: 'Watch the animation to continue',
  interaction: 'Complete the activity to continue',
  quiz: 'Pass the quiz to continue',
});

const RENDERERS = {
  text: renderText,
  quote: renderNarration,
  analysis: renderNarration,
  janet: renderNarration,
  video: renderVideo,
  animation: renderScene,
  interaction: renderScene,
  quiz: renderQuiz,
};

/** The layout mode for a step; narrated steps use the reading card when WebGL is unavailable. */
export function stepMode(step, stage) {
  const mode = STEP_MODES[step.type] ?? 'reading';
  return mode === 'narration' && !stage.available ? 'reading' : mode;
}

/**
 * Renders one step into ctx.container and returns { dispose }.
 * ctx = { step, label, container, stage, sourcesById, quizzesById, dev, complete(), isComplete(), advance() }
 */
export function renderStep(ctx) {
  const render = RENDERERS[ctx.step.type];
  if (!render) {
    console.error(`[app] Step "${ctx.label}" has unsupported type "${ctx.step.type}"; it counts as complete.`);
    if (ctx.dev) ctx.container.append(h('p', { class: 'scene-notice' }, `Unsupported step type "${ctx.step.type}"`));
    ctx.complete();
    return { dispose() {} };
  }
  return render(ctx) ?? { dispose() {} };
}
