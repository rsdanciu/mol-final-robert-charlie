import './styles/base.css';
import './styles/glass.css';
import './styles/layout.css';
import './styles/steps.css';

import { DEV_MODE } from './core/devMode.js';
import { h } from './core/dom.js';
import { loadContent } from './content/loader.js';
import { validateContent, validateRegistrations } from './content/validate.js';
import { createStage } from './three/Stage.js';
import { createEnvironment } from './three/environment.js';
import { themeFor } from './three/themes.js';
import { animations, interactions } from './scenes/index.js';
import { input } from './input/InputManager.js';
import { Progress } from './state/progress.js';
import { App } from './ui/App.js';

/**
 * Boot order:
 *  1. Start the 3D stage right away, so the background is alive while content loads.
 *  2. Wait for the stale-page check (built pages only, see vite.config.js): an
 *     outdated page reloads itself before it can pair old code with new content.
 *     Then load every JSON file (through BASE_URL) and validate it; problems go to the console.
 *  3. Build the orientation UI and open the landing screen (or the step in the URL hash).
 *  4. Dev mode (?dev=1): load the developer tools.
 */
async function boot() {
  const root = document.getElementById('app');
  const stage = createStage({
    container: document.getElementById('stage'),
    labelContainer: document.getElementById('labels'),
  });
  const environment = stage.available ? createEnvironment(stage) : null;
  stage.environment = environment; // scenes may swap the scenery (the sword-fight arena)
  stage.start();

  const loading = h('div', { class: 'boot-status', role: 'status' }, 'Loading…');
  root.append(loading);

  await (window.__buildCheck ?? true);

  let content;
  try {
    content = await loadContent();
  } catch (err) {
    console.error('[app] Content could not be loaded:', err);
    loading.replaceWith(
      h(
        'div',
        { class: 'boot-status boot-status--error glass', role: 'alert' },
        h('p', {}, 'The content could not be loaded.'),
        DEV_MODE ? h('pre', {}, String(err.message)) : null,
        h('button', { class: 'glass-btn', type: 'button', onClick: () => location.reload() }, 'Try again'),
      ),
    );
    return;
  }
  loading.remove();

  const report = validateContent(content);
  report.errors.push(
    ...validateRegistrations(content.modules, { hasAnimation: animations.has, hasInteraction: interactions.has }),
  );

  const progress = new Progress(content.modules, { dev: DEV_MODE });
  const app = new App({ root, stage, content, progress, dev: DEV_MODE });
  // The neighborhood's time of day follows the user through the course.
  if (environment) app.on('screen', (state) => environment.setTheme(themeFor(state)));
  app.start();

  if (DEV_MODE) {
    const { DevTools } = await import('./ui/DevTools.js');
    new DevTools({ app, stage, progress, content, report });
    // Console access while debugging, e.g. __orientation.stage.scene
    window.__orientation = { app, stage, progress, content, input, animations, interactions, environment };
    console.info('[dev] Developer mode is on. Objects are available as window.__orientation.');
  }
}

boot();
