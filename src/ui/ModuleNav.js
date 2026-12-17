import { h, icon } from '../core/dom.js';
import { formatInline } from '../core/format.js';
import { STEP_LABELS } from './steps/index.js';

/**
 * Sidebar list of modules (locked / open / complete). The current module also
 * lists its steps; steps that cannot be reached yet are disabled.
 * Re-rendered on every navigation or progress change (the lists are short).
 */
export class ModuleNav {
  constructor({ modules, progress, onSelect }) {
    this.modules = modules;
    this.progress = progress;
    this.onSelect = onSelect;
    this.el = h('ol', { class: 'module-list' });
  }

  render(current) {
    const { modules, progress } = this;
    this.el.replaceChildren(
      ...modules.map((mod, mi) => {
        const unlocked = progress.isModuleUnlocked(mi);
        const complete = mod.steps.length > 0 && progress.isModuleComplete(mi);
        const isCurrent = current?.mi === mi;
        const state = complete ? 'complete' : unlocked ? 'open' : 'locked';
        const stateIcon = complete ? icon('check', 'Completed') : unlocked ? null : icon('lock', 'Locked');

        const item = h(
          'li',
          { class: `module-item is-${state}${isCurrent ? ' is-current' : ''}` },
          h(
            'button',
            {
              class: 'module-item__btn',
              type: 'button',
              disabled: !unlocked || mod.steps.length === 0,
              'aria-current': isCurrent ? 'true' : null,
              onClick: () => this.onSelect(mi, this.#resumeIndex(mi)),
            },
            h('span', { class: 'module-item__index' }, String(mi + 1)),
            h('span', { class: 'module-item__title', html: formatInline(mod.title) }),
            stateIcon,
          ),
        );

        if (isCurrent) {
          item.append(
            h(
              'ol',
              { class: 'step-list' },
              mod.steps.map((step, si) => {
                const done = progress.isStepComplete(mi, si);
                const reachable = progress.isStepReachable(mi, si);
                const here = current.si === si;
                return h(
                  'li',
                  {},
                  h(
                    'button',
                    {
                      class: `step-item${done ? ' is-complete' : ''}${here ? ' is-current' : ''}`,
                      type: 'button',
                      disabled: !reachable,
                      'aria-current': here ? 'step' : null,
                      onClick: () => this.onSelect(mi, si),
                    },
                    h('span', { class: 'step-item__num' }, String(si + 1)),
                    h('span', { class: 'step-item__type' }, STEP_LABELS[step.type] ?? String(step.type)),
                    done ? icon('check', 'Completed') : reachable ? null : icon('lock', 'Locked'),
                  ),
                );
              }),
            ),
          );
        }
        return item;
      }),
    );
  }

  /** First incomplete step of a module (or its first step when all are done). */
  #resumeIndex(mi) {
    const steps = this.modules[mi].steps;
    for (let si = 0; si < steps.length; si++) {
      if (!this.progress.isStepComplete(mi, si)) return si;
    }
    return 0;
  }
}
