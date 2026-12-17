import { h } from '../../core/dom.js';
import { renderQuote, renderText } from './reading.js';
import { renderVideo } from './video.js';
import { renderScene } from './scene.js';
import { renderQuiz } from './quiz.js';

/** Layout mode per step type (drives CSS: reading card, large video, or compact panel over the 3D stage). */
export const STEP_MODES = Object.freeze({
  text: 'reading',
  quote: 'reading',
  analysis: 'reading',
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
  video: 'Video',
  animation: 'Animation',
  interaction: 'Interaction',
  quiz: 'Quiz',
});

/** Shown beside the disabled Next button until the step is complete. */
export const STEP_HINTS = Object.freeze({
  text: 'Scroll to the end to continue',
  quote: 'Scroll to the end to continue',
  analysis: 'Scroll to the end to continue',
  video: 'Watch the whole video to continue',
  animation: 'Watch the animation to continue',
  interaction: 'Complete the activity to continue',
  quiz: 'Pass the quiz to continue',
});

const RENDERERS = {
  text: renderText,
  quote: renderQuote,
  analysis: renderText, // same "body" field, layout and completion rule as text
  video: renderVideo,
  animation: renderScene,
  interaction: renderScene,
  quiz: renderQuiz,
};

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
