import { h, icon } from '../core/dom.js';
import { formatInline, stripMarkup } from '../core/format.js';
import { input } from '../input/InputManager.js';

/**
 * Works Cited dialog, built on the native <dialog> element (focus is kept
 * inside it, Esc closes it, and the page behind is inert).
 *
 * Entries come from works-cited.json and are listed alphabetically, as MLA
 * requires (ignoring a leading quotation mark or "A/An/The"), with a hanging
 * indent. *Asterisks* in an entry render as italics for titles.
 *
 * While open, an empty input context sits on top of the input stack, so keys
 * meant for a running interaction cannot fire behind the dialog.
 */
export class WorksCited {
  #blocker = null;

  constructor({ worksCited, mount }) {
    const entries = [...worksCited].sort((a, b) => sortKey(a.mla).localeCompare(sortKey(b.mla)));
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
        entries.map((entry) => h('li', { class: 'works-cited__entry', id: `source-${entry.id}`, html: formatInline(entry.mla) })),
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

function sortKey(mla) {
  return stripMarkup(mla)
    .replace(/^["'“‘]+/, '')
    .replace(/^(a|an|the)\s+/i, '')
    .toLowerCase();
}
