import { h } from '../../core/dom.js';
import { renderQuote, renderText } from './reading.js';
import { renderVideo } from './video.js';
import { renderScene } from './scene.js';

/** Layout mode per step type (drives CSS: reading card, large video, or compact panel over the 3D stage). */
export const STEP_MODES = Object.freeze({
  text: 'reading',
  quote: 'reading',
  video: 'video',
  animation: 'scene',
  interaction: 'scene',
});

/** Interface labels for the module sidebar (step types, not content). */
export const STEP_LABELS = Object.freeze({
  text: 'Text',
  quote: 'Quote',
  video: 'Video',
  animation: 'Animation',
  interaction: 'Interaction',
});

/** Shown beside the disabled Next button until the step is complete. */
export const STEP_HINTS = Object.freeze({
  text: 'Scroll to the end to continue',
  quote: 'Scroll to the end to continue',
  video: 'Watch the whole video to continue',
  animation: 'Watch the animation to continue',
  interaction: 'Complete the activity to continue',
});

const RENDERERS = {
  text: renderText,
  quote: renderQuote,
  video: renderVideo,
  animation: renderScene,
  interaction: renderScene,
};

/**
 * Renders one step into ctx.container and returns { dispose }.
 * ctx = { step, label, container, stage, sourcesById, dev, complete(), isComplete() }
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
