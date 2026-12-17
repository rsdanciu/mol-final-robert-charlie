import { h, icon } from '../core/dom.js';
import { formatInline } from '../core/format.js';
import { isPlaceholder } from '../core/config.js';
import { input } from '../input/InputManager.js';

/**
 * Works Cited dialog, built on the native <dialog> element (focus is kept
 * inside it, Esc closes it, and the page behind is inert).
 *
 * Entries come from works-cited.json and are listed EXACTLY as written and in
 * the file's order: the authors' completed Works Cited page is shown as they
 * wrote it (no re-sorting, no corrections), with a hanging indent.
 * *Asterisks* in an entry render as italics for titles.
 *
 * Entries still [PLACEHOLDER] (sources that quotes link to but that have no
 * entry yet) are hidden from visitors; dev mode lists them at the end, marked.
 *
 * While open, an empty input context sits on top of the input stack, so keys
 * meant for a running interaction cannot fire behind the dialog.
 */
export class WorksCited {
  #blocker = null;

  constructor({ worksCited, mount, dev = false }) {
    const entries = worksCited.filter((entry) => dev || !isPlaceholder(entry.mla));
    this.dialog = h(
      'dialog',
      { class: 'modal glass', 'aria-labelledby': 'works-cited-title' },
      h(
        'header',
        { class: 'modal__header' },
        h('h2', { id: 'works-cited-title', class: 'modal__title' }, 'Works Cited'),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onClick: () => this.close() }, icon('close')),
      ),
      h(
        'ul',
        { class: 'works-cited' },
        entries.map((entry) =>
          isPlaceholder(entry.mla)
            ? h('li', { class: 'works-cited__entry is-placeholder', id: `source-${entry.id}` }, `${entry.mla} (dev only: no entry yet for "${entry.id}")`)
            : h('li', { class: 'works-cited__entry', id: `source-${entry.id}`, html: formatInline(entry.mla) }),
        ),
      ),
    );
    // Clicking the backdrop (outside the dialog box) closes it.
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.close();
    });
    this.dialog.addEventListener('close', () => this.#unblock());
    mount.append(this.dialog);
  }

  open() {
    if (this.dialog.open) return;
    this.#blocker = input.createContext('works-cited-dialog', {}).activate();
    this.dialog.showModal();
  }

  close() {
    if (this.dialog.open) this.dialog.close(); // fires "close" → #unblock
  }

  #unblock() {
    this.#blocker?.dispose();
    this.#blocker = null;
  }
}

