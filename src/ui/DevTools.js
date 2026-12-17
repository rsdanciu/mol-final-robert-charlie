import { h } from '../core/dom.js';
import { STEP_LABELS } from './steps/index.js';

/**
 * Developer mode tools (?dev=1). main.js loads this file with a dynamic
 * import, so regular visitors never download it.
 *
 *  - FPS counter: rendered frames per second, CPU time per frame, draw calls,
 *    triangles, or why the render loop is paused.
 *  - Step jumper: open any step of any module (dev mode unlocks everything).
 *  - "Complete step" and "Reset progress". Dev progress lives in memory only.
 *  - How many content problems were found at startup (details in the console).
 *
 * Next-button gating still applies in dev mode, so completion rules can be
 * tested; use the jumper or "Complete step" to skip ahead. Quiz steps also show
 * their own "Skip quiz" button (steps/quiz.js).
 */
export class DevTools {
  constructor({ app, stage, progress, content, report }) {
    this.stage = stage;
    this.fpsValue = h('strong', {}, '--');
    this.fpsDetail = h('small', { class: 'dev-fps__detail' });
    const toggle = h(
      'button',
      { class: 'dev-panel__toggle', type: 'button', 'aria-expanded': 'false', onClick: () => this.#toggle() },
      h('span', { class: 'dev-badge' }, 'DEV'),
      h('span', { class: 'dev-fps' }, 'FPS ', this.fpsValue, ' ', this.fpsDetail),
    );
    this.toggleBtn = toggle;

    this.select = h(
      'select',
      {
        class: 'dev-select',
        'aria-label': 'Jump to step',
        onChange: () => {
          if (!this.select.value) return;
          const [mi, si] = this.select.value.split(':').map(Number);
          app.goTo(mi, si);
        },
      },
      h('option', { value: '' }, 'Jump to step…'),
      content.modules.map((mod, mi) =>
        h(
          'optgroup',
          { label: `Module ${mi + 1} (${mod.id})` },
          mod.steps.map((step, si) =>
            h('option', { value: `${mi}:${si}` }, `${mi + 1}.${si + 1} ${STEP_LABELS[step.type] ?? step.type} (${step.id})`),
          ),
        ),
      ),
    );

    const errors = report.errors.length;
    const warnings = report.warnings.length;
    this.panel = h(
      'section',
      { class: 'dev-panel glass', 'aria-label': 'Developer tools' },
      toggle,
      h(
        'div',
        { class: 'dev-panel__body', hidden: true },
        this.select,
        h(
          'div',
          { class: 'dev-panel__row' },
          h('button', { class: 'glass-btn btn-sm', type: 'button', onClick: () => app.current && progress.completeStep(app.current.mi, app.current.si) }, 'Complete step'),
          h('button', { class: 'glass-btn btn-sm', type: 'button', onClick: () => this.#reset(app, progress) }, 'Reset progress'),
        ),
        h(
          'p',
          { class: `dev-status${errors ? ' has-errors' : ''}` },
          errors + warnings === 0 ? 'Content: no problems found.' : `Content: ${errors} error(s), ${warnings} warning(s). See the console.`,
        ),
      ),
    );
    document.body.append(this.panel);

    app.on('navigate', (pos) => {
      this.select.value = pos ? `${pos.mi}:${pos.si}` : '';
    });
    if (app.current) this.select.value = `${app.current.mi}:${app.current.si}`;
    this.#tick();
    setInterval(() => this.#tick(), 500);
  }

  /** Clears progress, then reopens the current step so it starts fresh too (e.g. a passed quiz). */
  #reset(app, progress) {
    const at = app.current;
    progress.reset();
    if (at) app.goTo(at.mi, at.si);
  }

  #toggle() {
    const body = this.panel.querySelector('.dev-panel__body');
    body.hidden = !body.hidden;
    this.toggleBtn.setAttribute('aria-expanded', String(!body.hidden));
  }

  #tick() {
    const { stage } = this;
    if (!stage.available) {
      this.fpsValue.textContent = '--';
      this.fpsDetail.textContent = 'no WebGL';
    } else if (stage.running) {
      const info = stage.renderer.info.render;
      this.fpsValue.textContent = String(stage.fps);
      this.fpsDetail.textContent = `${stage.frameMs.toFixed(1)} ms · ${info.calls} draws · ${compact(info.triangles)} tris`;
    } else {
      this.fpsValue.textContent = '0';
      this.fpsDetail.textContent = `paused: ${stage.pauseReasons.join(', ')}`;
    }
  }
}

function compact(n) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}
