import { h, icon } from '../../core/dom.js';
import { formatBlocks } from '../../core/format.js';
import { input } from '../../input/InputManager.js';
import { buildScript } from '../../narration/script.js';
import { getNarrator } from '../../narration/Narrator.js';
import { quoteFigure, renderQuote, renderText, watchReadThrough } from './reading.js';

/**
 * "quote", "analysis" and "janet" steps: Janet presents the text part by part
 * (src/narration/Narrator.js) while the step card becomes a compact control
 * bar at the bottom ("narration" mode).
 *
 * Controls: Continue (button, → key, or a click/tap on the stage), Previous
 * (button or ← key), and "Show text", which opens the full text in the card
 * (for re-reading, screen readers and anyone who prefers plain text).
 *
 * Completion: the last part has fully appeared, OR the full text was opened
 * and scrolled to the end. Every part is also announced to screen readers.
 *
 * Without WebGL the step falls back to the plain reading card.
 */
export function renderNarration(ctx) {
  const { step, container, stage, sourcesById, dev, complete, advance } = ctx;
  if (!stage.available) return step.type === 'quote' ? renderQuote(ctx) : renderText(ctx);

  const script = buildScript(step, { sourcesById, dev });
  const count = h('span', { class: 'narration__count' });
  const textLabel = h('span', { class: 'btn-text' }, 'Show text');
  const textButton = h('button', { class: 'glass-btn btn-sm narration__text-btn', type: 'button', 'aria-expanded': 'false' }, icon('book'), textLabel);
  const actions = h('div', { class: 'narration__actions' }, textButton);
  const bar = h(
    'div',
    { class: 'narration__bar' },
    h('div', { class: 'narration__info' }, h('span', { class: `narration__chip narration__chip--${script.kind}` }, script.label), count),
    actions,
  );
  const transcript = h(
    'div',
    { class: 'narration__transcript', hidden: true },
    step.type === 'quote' ? quoteFigure({ step, sourcesById, dev }) : h('div', { class: 'prose', html: formatBlocks(step.body) }),
  );
  const live = h('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  container.append(bar, transcript, live);

  const controls = input.createContext('narration', {
    previous: { keys: ['ArrowLeft'], label: 'Previous', hint: '←' },
    next: { keys: ['ArrowRight'], label: 'Continue', hint: '→' },
  });
  controls.mountButtons(actions, { className: 'narration__buttons' });
  const nextButton = actions.querySelector('[data-action="next"]');
  const nextLabel = nextButton.querySelector('.action-btn__label');
  nextButton.classList.add('btn-primary');

  let index = 0;
  let shownIndex = -1;
  const sync = () => {
    count.textContent = `Part ${index + 1} of ${script.parts.length}`;
    controls.setActionEnabled('previous', index > 0);
    nextLabel.textContent = index === script.parts.length - 1 && shownIndex === index ? 'Next step' : 'Continue';
  };

  const narrator = getNarrator(stage);
  const session = narrator.begin(script, {
    onPart(i) {
      index = i;
      sync();
    },
    onShown(i) {
      shownIndex = i;
      const part = script.parts[i];
      const backdrop = narrator.backdrop;
      const speech = backdrop?.mentions(part) ? backdrop.speechText.trim() : '';
      // The speech bubble lives in the aria-hidden label layer, so it is read here.
      live.textContent = speech ? `${part.plain} ${backdrop.character.def.label}: ${speech}` : part.plain;
      sync();
    },
    onComplete: complete,
    onEnd: advance,
  });
  controls.onPress('next', () => session.next());
  controls.onPress('previous', () => session.previous());
  controls.activate();
  sync();

  let readWatch = null;
  textButton.addEventListener('click', () => {
    const open = transcript.hidden;
    transcript.hidden = !open;
    textButton.setAttribute('aria-expanded', String(open));
    textLabel.textContent = open ? 'Hide text' : 'Show text';
    session.setHidden(open);
    readWatch?.dispose();
    readWatch = open ? watchReadThrough(container, complete) : null;
  });

  return {
    dispose() {
      readWatch?.dispose();
      controls.dispose();
      session.dispose();
    },
  };
}
