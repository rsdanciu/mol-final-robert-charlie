/**
 * Every animation and interaction scene is registered here, one line each,
 * so this file is the complete list of ids that module JSON may use.
 */
import { animations, interactions } from './registry.js';
import { devRigShowcase } from './animations/devRigShowcase.js';
import { devInputTest } from './interactions/devInputTest.js';
import { swordfight } from './interactions/swordfight.js';

// ---- animation steps ("animationId") -------------------------------------
// DEV/TEST ONLY: checks the shared rig, colors, proportions and labels.
animations.register('dev-rig-showcase', devRigShowcase);

// ---- interaction steps ("interactionId") ---------------------------------
// DEV/TEST ONLY: checks the input module (keys + on-screen buttons) and that
// one clip plays on two differently proportioned rigs.
interactions.register('dev-input-test', devInputTest);
// Module 3: the sword fight (data: public/json/interactions/swordfight.json).
interactions.register('swordfight', swordfight);

export { animations, interactions };
