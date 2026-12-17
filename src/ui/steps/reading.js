import { h } from '../../core/dom.js';
import { formatBlocks, formatInline } from '../../core/format.js';

/**
 * "text", "analysis" and "quote" steps.
 *
 * Completion rule: the step completes once its content has been scrolled to
 * the end. If everything already fits on screen, it completes right away.
 */
export function renderText({ step, container, complete }) {
  container.append(h('div', { class: 'prose', html: formatBlocks(step.body) }));
  return watchReadThrough(container, complete);
}

export function renderQuote({ step, container, complete, sourcesById, dev }) {
  const source = sourcesById.get(step.sourceId);
  // A missing source is logged as a console error at startup (validate.js);
  // only dev mode also shows it on the page.
  const cite = source
    ? h('cite', { class: 'quote__source', html: formatInline(source.mla) })
    : dev
      ? h('span', { class: 'quote__missing' }, `Missing works-cited entry "${step.sourceId}"`)
      : null;
  container.append(
    h(
      'figure',
      { class: 'quote' },
      h('blockquote', { class: 'quote__text', html: formatBlocks(step.text) }),
      h('figcaption', { class: 'quote__caption' }, cite, h('span', { class: 'quote__location' }, String(step.location ?? ''))),
    ),
  );
  return watchReadThrough(container, complete);
}

/** Calls `complete` once `scroller` has been scrolled to (near) the bottom. */
export function watchReadThrough(scroller, complete) {
  let done = false;
  const check = () => {
    if (done) return;
    if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 24) {
      done = true;
      complete();
      cleanup();
    }
  };
  const observer = new ResizeObserver(check);
  observer.observe(scroller);
  scroller.addEventListener('scroll', check, { passive: true });
  const frame = requestAnimationFrame(check); // after the first layout
  function cleanup() {
    observer.disconnect();
    scroller.removeEventListener('scroll', check);
    cancelAnimationFrame(frame);
  }
  return { dispose: cleanup };
}
