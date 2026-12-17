import { h, icon } from '../../core/dom.js';
import { animations, interactions } from '../../scenes/index.js';

/**
 * "animation" and "interaction" steps: runs a registered scene on the 3D stage
 * (see src/scenes/registry.js for the scene contract).
 *
 * The step card switches to a compact panel at the bottom ("scene" mode) so the
 * stage stays visible. Animation steps get a progress bar and, once finished, a
 * Replay button. When the step closes, the scene is disposed, stage.content is
 * cleared as a safety net, and the camera eases back to its default pose.
 */
export function renderScene({ step, label, container, stage, complete, isComplete, dev }) {
  const isAnimation = step.type === 'animation';
  const registry = isAnimation ? animations : interactions;
  const id = isAnimation ? step.animationId : step.interactionId;
  const factory = registry.get(id);

  const panel = h('div', { class: 'scene-panel' });
  const fill = h('div', { class: 'scene-progress__fill' });
  const replay = h('button', { class: 'glass-btn btn-sm', hidden: true, onClick: () => restart() }, icon('replay'), h('span', {}, 'Replay'));
  container.append(panel);
  if (isAnimation) {
    container.append(h('div', { class: 'scene-controls' }, h('div', { class: 'scene-progress', 'aria-hidden': 'true' }, fill), replay));
  }

  if (!factory || !stage.available) {
    const reason = !stage.available ? '3D graphics are not available on this device.' : `No ${registry.kind} is registered as "${id}".`;
    console.warn(`[scene] Step "${label}": ${reason} The step counts as complete.`);
    if (dev || !stage.available) panel.append(h('p', { class: 'scene-notice' }, reason));
    complete();
    return { dispose() {} };
  }

  let controller = null;
  let removeUpdate = null;

  const finished = () => {
    complete();
    replay.hidden = false;
  };

  const start = () => {
    fill.style.transform = 'scaleX(0)';
    try {
      controller = factory({
        stage,
        panel,
        complete: finished,
        setProgress: (k) => {
          fill.style.transform = `scaleX(${Math.min(1, Math.max(0, k))})`;
        },
        wasComplete: isComplete(),
        dev,
      });
      removeUpdate = stage.addUpdate((dt, elapsed) => controller?.update?.(dt, elapsed));
    } catch (err) {
      console.error(`[scene] ${registry.kind} "${id}" failed to start:`, err);
      panel.append(h('p', { class: 'scene-notice' }, 'This part could not be shown.'));
      complete();
    }
  };

  const stop = () => {
    removeUpdate?.();
    removeUpdate = null;
    try {
      controller?.dispose();
    } catch (err) {
      console.error(`[scene] ${registry.kind} "${id}" failed to clean up:`, err);
    }
    controller = null;
    stage.clearContent();
    panel.replaceChildren();
  };

  const restart = () => {
    stop();
    replay.hidden = true;
    start();
  };

  if (isAnimation && isComplete()) replay.hidden = false;
  start();

  return {
    dispose() {
      stop();
      stage.resetCamera();
    },
  };
}
