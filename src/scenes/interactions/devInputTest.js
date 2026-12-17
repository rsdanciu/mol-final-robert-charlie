import '../../animation/moves.dev.js';
import { createCharacter } from '../../characters/Character.js';
import { createSword } from '../../characters/props.js';
import { input } from '../../input/InputManager.js';
import { h } from '../../core/dom.js';

/**
 * DEV/TEST ONLY (interactionId "dev-input-test").
 *
 * Proves the foundations the sword fight will use:
 *  - the input module maps keys AND on-screen buttons to the same named actions,
 *  - one keyframe clip plays on two rigs with different proportions,
 *  - props attach to a hand socket (Test Rig A holds a sword),
 *  - an interaction calls complete() when its rule is met (here: every action used once).
 * The test rigs are neutral mannequins, not any of the project's characters.
 */
const ACTIONS = {
  devRaiseRight: { keys: ['KeyJ'], label: 'Raise right arm', move: 'dev-raise-arm-r' },
  devRaiseLeft: { keys: ['KeyK'], label: 'Raise left arm', move: 'dev-raise-arm-l' },
  devSquat: { keys: ['KeyL'], label: 'Squat', move: 'dev-squat' },
};

export function devInputTest({ stage, panel, complete }) {
  const rigA = createCharacter({
    id: 'devRigA',
    label: 'Test Rig A',
    colors: { top: '#8a94ad', bottom: '#3a4256', accent: '#d6dbe6' },
    proportions: { scale: 1.08, shoulderWidth: 0.48 },
  });
  const rigB = createCharacter({
    id: 'devRigB',
    label: 'Test Rig B',
    colors: { top: '#a3a9b8', bottom: '#4a4f5e', accent: '#d6dbe6' },
    proportions: { scale: 0.86, legUpper: 0.38, legLower: 0.38, head: 0.3 },
  });
  rigA.root.position.set(-0.9, 0, 0);
  rigA.root.rotation.y = 0.25;
  rigB.root.position.set(0.9, 0, 0);
  rigB.root.rotation.y = -0.25;
  rigA.attach(createSword(), 'handR');
  rigA.play('idle');
  rigB.play('idle', { startAt: 1.3 });
  stage.content.add(rigA.root, rigB.root);
  stage.setCameraPose({ position: [0, 1.5, 5.2], target: [0, 1.0, 0] }, 1.0);

  const controls = input.createContext(
    'dev-input-test',
    Object.fromEntries(Object.entries(ACTIONS).map(([name, a]) => [name, { keys: a.keys, label: a.label }])),
  );
  panel.append(h('p', { class: 'dev-note' }, 'Dev test: use each key or button once.'));
  const bar = controls.mountButtons(panel);

  const used = new Set();
  controls.onAnyPress(({ action }) => {
    for (const rig of [rigA, rigB]) rig.play(ACTIONS[action].move);
    used.add(action);
    bar.querySelector(`[data-action="${action}"]`)?.classList.add('is-done');
    if (used.size === Object.keys(ACTIONS).length) complete();
  });
  controls.activate();

  return {
    update(dt) {
      rigA.update(dt);
      rigB.update(dt);
    },
    dispose() {
      controls.dispose();
      rigA.dispose();
      rigB.dispose();
    },
  };
}
