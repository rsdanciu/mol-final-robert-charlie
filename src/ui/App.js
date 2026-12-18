import { isPlaceholder } from '../core/config.js';
import { Emitter } from '../core/emitter.js';
import { h, icon } from '../core/dom.js';
import { formatBlocks, formatInline, stripMarkup } from '../core/format.js';
import { renderStep, STEP_HINTS, stepMode } from './steps/index.js';
import { ModuleNav } from './ModuleNav.js';
import { WorksCited } from './WorksCited.js';

/** At this width and above the module sidebar is always visible; below it is a drawer. */
const WIDE_LAYOUT = '(min-width: 1024px)';

/**
 * The orientation shell: landing screen, step screen (meta row, glass step
 * card, Back/Next bar), completion screen, module sidebar and Works Cited.
 *
 * Navigation rules
 *  - goTo() refuses steps that are not reachable yet (Progress rules), except in dev mode.
 *  - "Next" is disabled until the current step is complete; on the last step it reads "Finish".
 *  - The URL hash mirrors the open step (#/<moduleId>/<stepId>) for refresh and
 *    deep links; locked targets are ignored. history.replaceState is used, so the
 *    browser Back button leaves the site instead of stepping through the flow.
 *
 * Events: 'navigate' ({ mi, si } | null) whenever the open step changes;
 * 'screen' ({ screen, module }) whenever the screen is set (drives the background's time of day).
 */
export class App extends Emitter {
  current = null;
  #view = null;
  #insetFrame = 0;

  constructor({ root, stage, content, progress, dev }) {
    super();
    this.root = root;
    this.stage = stage;
    this.content = content;
    this.progress = progress;
    this.dev = dev;
    this.modules = content.modules;
    this.wide = window.matchMedia(WIDE_LAYOUT);
    this.#build();
    this.#toggleNav(false);

    progress.on('change', () => this.#refresh());
    progress.on('reset', () => this.#refresh());
    window.addEventListener('hashchange', this.#onHashChange);
    window.addEventListener('keydown', this.#onKeyDown);
    window.addEventListener('resize', this.#queueInsets);
    this.wide.addEventListener('change', () => {
      this.#toggleNav(false);
      this.#queueInsets();
    });
    const observer = new ResizeObserver(this.#queueInsets);
    for (const el of [this.topbar, this.sidebar, this.stepCard]) observer.observe(el);
  }

  // ---- screens ---------------------------------------------------------------

  start() {
    const target = this.#parseHash();
    if (target?.complete && this.progress.allComplete()) this.showCompletion();
    else if (target && !target.complete && this.progress.isStepReachable(target.mi, target.si)) this.goTo(target.mi, target.si);
    else this.showLanding();
  }

  showLanding() {
    this.#closeStep();
    this.#setScreen('landing');
    const p = this.progress;
    this.beginLabel.textContent = p.totalSteps > 0 && p.allComplete() ? 'Review' : p.completedCount > 0 ? 'Continue' : 'Begin';
    this.#writeHash('');
    this.#refresh();
  }

  showCompletion() {
    this.#closeStep();
    this.#setScreen('complete');
    this.#writeHash('complete');
    this.#refresh();
    this.completion.focus({ preventScroll: true });
  }

  /** Opens step `si` of module `mi`. Returns false if it is not reachable. */
  goTo(mi, si) {
    const mod = this.modules[mi];
    const step = mod?.steps[si];
    if (!step) return false;
    if (!this.progress.isStepReachable(mi, si)) {
      console.warn(`[app] Step "${mod.id}/${step.id}" is locked.`);
      return false;
    }
    this.#closeStep();
    this.current = { mi, si };
    this.#setScreen('step', stepMode(step, this.stage));
    this.stepCard.dataset.type = step.type;
    this.stepBody.replaceChildren();
    this.stepBody.scrollTop = 0;

    const label = `${mod.id}/${step.id}`;
    try {
      this.#view = renderStep({
        step,
        label,
        container: this.stepBody,
        stage: this.stage,
        sourcesById: this.content.sourcesById,
        quizzesById: this.content.quizzesById,
        dev: this.dev,
        complete: () => this.#completeStep(mi, si),
        isComplete: () => this.progress.isStepComplete(mi, si),
        advance: () => this.#move(1),
      });
    } catch (err) {
      console.error(`[app] Step "${label}" failed to render; it counts as complete.`, err);
      this.#view = null;
      this.#completeStep(mi, si);
    }

    this.#writeHash(`${encodeURIComponent(mod.id)}/${encodeURIComponent(step.id)}`);
    this.#toggleNav(false);
    this.#refresh();
    this.live.textContent = `Module ${mi + 1} of ${this.modules.length}, step ${si + 1} of ${mod.steps.length}`;
    this.stepBody.focus({ preventScroll: true });
    this.emit('navigate', this.current);
    return true;
  }

  // ---- building ----------------------------------------------------------------

  #build() {
    const { site } = this.content;
    document.title = stripMarkup(site.title);
    this.root.classList.add('app');

    this.menuBtn = h(
      'button',
      { class: 'icon-btn topbar__menu', type: 'button', 'aria-label': 'Modules', 'aria-expanded': 'false', 'aria-controls': 'module-nav', onClick: () => this.#toggleNav() },
      icon('menu'),
    );
    this.progressFill = h('div', { class: 'progress__fill' });
    this.progressBar = h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Overall progress', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, this.progressFill);
    this.progressLabel = h('span', { class: 'progress__label' }, '0%');
    this.topbar = h(
      'header',
      { class: 'topbar glass' },
      this.menuBtn,
      h('div', { class: 'topbar__title', html: formatInline(site.title) }),
      h('div', { class: 'topbar__progress' }, this.progressBar, this.progressLabel),
      h('button', { class: 'glass-btn btn-sm', type: 'button', onClick: () => this.worksCited.open() }, icon('book'), h('span', { class: 'btn-text' }, 'Works Cited')),
    );

    this.nav = new ModuleNav({ modules: this.modules, progress: this.progress, onSelect: (mi, si) => this.goTo(mi, si) });
    this.sidebar = h('aside', { id: 'module-nav', class: 'sidebar glass', 'aria-label': 'Modules' }, h('h2', { class: 'sidebar__title' }, 'Modules'), this.nav.el);
    const scrim = h('div', { class: 'scrim', onClick: () => this.#toggleNav(false) });

    this.beginLabel = h('span', {}, 'Begin');
    const landing = h(
      'section',
      { class: 'screen screen--landing glass' },
      h('h1', { class: 'landing__title', html: formatInline(site.title) }),
      h('p', { class: 'landing__subtitle', html: formatInline(site.subtitle) }),
      h('button', { class: 'glass-btn btn-primary btn-lg', type: 'button', onClick: () => this.#begin() }, this.beginLabel, icon('right')),
    );

    this.stepMeta = h('div', { class: 'step-meta' });
    this.stepBody = h('div', { class: 'step-body', tabindex: '-1' });
    this.stepCard = h('article', { class: 'step-card glass' }, this.stepBody);
    this.backBtn = h('button', { class: 'glass-btn', type: 'button', onClick: () => this.#move(-1) }, icon('left'), h('span', { class: 'btn-text' }, 'Back'));
    this.nextLabel = h('span', {}, 'Next');
    this.nextBtn = h('button', { class: 'glass-btn btn-primary next-btn', type: 'button', onClick: () => this.#move(1) }, this.nextLabel, icon('right'));
    this.dots = h('div', { class: 'step-dots', 'aria-hidden': 'true' });
    this.hint = h('span', { class: 'step-nav__hint' });
    const stepScreen = h(
      'section',
      { class: 'screen screen--step' },
      this.stepMeta,
      this.stepCard,
      h('nav', { class: 'step-nav glass', 'aria-label': 'Step navigation' }, this.backBtn, h('div', { class: 'step-nav__center' }, this.dots, this.hint), this.nextBtn),
    );

    // Completion texts still [PLACEHOLDER] are left out for visitors (dev mode shows them), like Works Cited entries.
    const shown = (value) => this.dev || !isPlaceholder(value);
    this.completion = h(
      'section',
      { class: 'screen screen--complete glass', tabindex: '-1' },
      shown(site.completionTitle) ? h('h1', { class: 'landing__title', html: formatInline(site.completionTitle) }) : null,
      shown(site.completionBody) ? h('div', { class: 'prose', html: formatBlocks(site.completionBody) }) : null,
      h('button', { class: 'glass-btn', type: 'button', onClick: () => this.goTo(0, 0) }, 'Review modules'),
    );

    this.live = h('div', { class: 'visually-hidden', 'aria-live': 'polite' });
    this.root.append(this.topbar, this.sidebar, scrim, h('main', { class: 'main' }, landing, stepScreen, this.completion), this.live);
    this.worksCited = new WorksCited({ worksCited: this.content.worksCited, mount: this.root, dev: this.dev });
  }

  // ---- state → DOM ---------------------------------------------------------------

  #refresh() {
    const p = this.progress;
    const pct = Math.round(p.fraction * 100);
    this.progressFill.style.transform = `scaleX(${p.fraction})`;
    this.progressBar.setAttribute('aria-valuenow', String(pct));
    this.progressLabel.textContent = `${pct}%`;
    this.nav.render(this.current);
    if (!this.current) return;

    const { mi, si } = this.current;
    const mod = this.modules[mi];
    const step = mod.steps[si];
    const done = p.isStepComplete(mi, si);
    this.stepMeta.replaceChildren(
      h('span', { class: 'step-meta__module' }, `Module ${mi + 1} of ${this.modules.length}`),
      h('span', { class: 'step-meta__title', html: formatInline(mod.title) }),
      h('span', { class: 'step-meta__step' }, `Step ${si + 1} of ${mod.steps.length}`),
    );
    this.nextBtn.disabled = !done;
    this.nextLabel.textContent = this.#neighbor(mi, si, 1) ? 'Next' : 'Finish';
    this.backBtn.disabled = !this.#neighbor(mi, si, -1);
    this.hint.textContent = done ? '' : STEP_HINTS[step.type] ?? '';
    this.dots.replaceChildren(
      ...mod.steps.map((_, i) =>
        h('span', { class: `dot${p.isStepComplete(mi, i) ? ' is-complete' : ''}${i === si ? ' is-current' : ''}` }),
      ),
    );
  }

  #setScreen(screen, mode) {
    this.root.dataset.screen = screen;
    if (mode) this.root.dataset.mode = mode;
    else delete this.root.dataset.mode;
    this.#queueInsets();
    this.emit('screen', { screen, module: this.current?.mi ?? null });
  }

  #completeStep(mi, si) {
    if (!this.progress.completeStep(mi, si)) return;
    if (this.current?.mi !== mi || this.current?.si !== si) return;
    // Restart the "ready" pulse on the Next button.
    this.nextBtn.classList.remove('is-ready');
    void this.nextBtn.offsetWidth;
    this.nextBtn.classList.add('is-ready');
    this.live.textContent = 'Step complete.';
  }

  #closeStep() {
    if (this.#view) {
      try {
        this.#view.dispose();
      } catch (err) {
        console.error('[app] A step failed to clean up:', err);
      }
      this.#view = null;
    }
    if (this.current) {
      this.current = null;
      this.emit('navigate', null);
    }
  }

  // ---- navigation helpers ----------------------------------------------------------

  #begin() {
    const next = this.progress.firstIncomplete() ?? this.#neighbor(0, -1, 1);
    if (next) this.goTo(next.mi, next.si);
  }

  #move(direction) {
    if (!this.current) return;
    const { mi, si } = this.current;
    if (direction > 0 && !this.progress.isStepComplete(mi, si)) return;
    const target = this.#neighbor(mi, si, direction);
    if (target) this.goTo(target.mi, target.si);
    else if (direction > 0) this.showCompletion();
  }

  /** The step before/after (mi, si) in content order, skipping empty modules. */
  #neighbor(mi, si, direction) {
    const mods = this.modules;
    if (direction > 0) {
      if (mods[mi] && si + 1 < mods[mi].steps.length) return { mi, si: si + 1 };
      for (let m = mi + 1; m < mods.length; m++) if (mods[m].steps.length) return { mi: m, si: 0 };
    } else {
      if (si > 0) return { mi, si: si - 1 };
      for (let m = mi - 1; m >= 0; m--) if (mods[m].steps.length) return { mi: m, si: mods[m].steps.length - 1 };
    }
    return null;
  }

  #toggleNav(open = !this.root.classList.contains('nav-open')) {
    const drawer = !this.wide.matches;
    const isOpen = drawer && open;
    this.root.classList.toggle('nav-open', isOpen);
    this.menuBtn.setAttribute('aria-expanded', String(isOpen));
    this.sidebar.inert = drawer && !isOpen; // closed drawer: out of the tab order
  }

  #onKeyDown = (event) => {
    if (event.key === 'Escape' && this.root.classList.contains('nav-open')) this.#toggleNav(false);
  };

  // ---- URL hash ------------------------------------------------------------------------

  #writeHash(path) {
    const url = `${location.pathname}${location.search}${path ? `#/${path}` : ''}`;
    if (url !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(null, '', url);
  }

  #parseHash() {
    const raw = location.hash.replace(/^#\/?/, '');
    if (!raw) return null;
    if (raw === 'complete') return { complete: true };
    const [moduleId, stepId] = raw.split('/').map((part) => decodeURIComponent(part ?? ''));
    const mi = this.modules.findIndex((m) => m.id === moduleId);
    const si = mi >= 0 ? this.modules[mi].steps.findIndex((s) => s.id === stepId) : -1;
    return mi >= 0 && si >= 0 ? { mi, si } : null;
  }

  #onHashChange = () => {
    const target = this.#parseHash();
    if (target?.complete && this.progress.allComplete()) return this.showCompletion();
    if (target && !target.complete && this.progress.isStepReachable(target.mi, target.si)) {
      if (target.mi !== this.current?.mi || target.si !== this.current?.si) this.goTo(target.mi, target.si);
      return;
    }
    // Locked or unknown target: put the hash back to where the user really is.
    if (this.current) {
      const mod = this.modules[this.current.mi];
      this.#writeHash(`${encodeURIComponent(mod.id)}/${encodeURIComponent(mod.steps[this.current.si].id)}`);
    } else {
      this.#writeHash(this.root.dataset.screen === 'complete' ? 'complete' : '');
    }
  };

  // ---- 3D framing ------------------------------------------------------------------------

  /** Tells the stage which window areas are covered by UI, so 3D content stays centred in view. */
  #queueInsets = () => {
    if (this.#insetFrame) return;
    this.#insetFrame = requestAnimationFrame(() => {
      this.#insetFrame = 0;
      const screen = this.root.dataset.screen;
      const top = this.topbar.getBoundingClientRect().bottom;
      const left = this.wide.matches && screen !== 'landing' ? this.sidebar.getBoundingClientRect().right : 0;
      const bottom =
        screen === 'step' && ['scene', 'narration'].includes(this.root.dataset.mode)
          ? Math.max(0, window.innerHeight - this.stepCard.getBoundingClientRect().top)
          : 0;
      this.stage.setViewInset({ left, top, bottom });
    });
  };
}
