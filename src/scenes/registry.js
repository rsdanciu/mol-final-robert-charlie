/**
 * Registries that connect step JSON to code:
 *   { "type": "animation",   "animationId": "x" }   → animations.get('x')
 *   { "type": "interaction", "interactionId": "y" } → interactions.get('y')
 *
 * Register scenes in src/scenes/index.js (one line each).
 *
 * A scene is a factory: factory(ctx) → controller
 *
 *   ctx = {
 *     stage,          // Stage: scene, camera, `content` group, setCameraPose(), addUpdate()
 *     panel,          // HTMLElement in the step card for this scene's own UI (buttons, status)
 *     complete(),     // call once the step's completion rule is met: enables "Next"
 *     setProgress(k), // optional 0..1 progress shown in the step card
 *     wasComplete,    // true if the user had already completed this step (e.g. a replay)
 *     dev,            // true in dev mode (?dev=1)
 *   }
 *
 *   controller = {
 *     update?(dt, elapsed), // called every rendered frame while the step is open
 *     dispose(),            // remove EVERYTHING the scene added (characters, input contexts, DOM)
 *   }
 *
 * Animation scenes call complete() when they finish playing. Interaction
 * scenes call complete() when the user has done what the step requires.
 * When the step closes, the step view calls dispose(), clears stage.content
 * as a safety net, and eases the camera back to its default pose.
 */
function createRegistry(kind) {
  const factories = new Map();
  return {
    kind,
    register(id, factory) {
      if (typeof factory !== 'function') throw new Error(`[scenes] ${kind} "${id}" must be a factory function.`);
      if (factories.has(id)) console.warn(`[scenes] ${kind} "${id}" was registered twice; the later one wins.`);
      factories.set(id, factory);
    },
    get: (id) => factories.get(id) ?? null,
    has: (id) => factories.has(id),
    list: () => [...factories.keys()],
  };
}

export const animations = createRegistry('animation');
export const interactions = createRegistry('interaction');
