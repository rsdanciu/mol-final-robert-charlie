import { Timeline } from '../../animation/Timeline.js';
import { CHARACTER_IDS } from '../../characters/characters.js';
import { createCharacter } from '../../characters/Character.js';

/**
 * DEV/TEST ONLY (animationId "dev-rig-showcase").
 *
 * Lines up all seven characters, each built from the shared rig and playing
 * the shared "idle" clip, so colors, proportions and floating labels can be
 * checked. The camera eases in, and the step completes when the timeline
 * ends, which exercises the "Next stays disabled until the animation finishes"
 * rule. This is a technical test, not content.
 */
const DURATION = 6;
const SPACING = 1.15;

export function devRigShowcase({ stage, complete, setProgress }) {
  const count = CHARACTER_IDS.length;
  const figures = CHARACTER_IDS.map((id, i) => {
    const figure = createCharacter(id);
    const x = (i - (count - 1) / 2) * SPACING;
    const z = -0.08 * x * x; // gentle arc
    figure.root.position.set(x, 0, z);
    figure.root.rotation.y = Math.atan2(-x, 7.2 - z) * 0.6; // turn partly toward the camera
    figure.play('idle', { startAt: Math.random() * 4 }); // de-synchronize the shared clip
    stage.content.add(figure.root);
    return figure;
  });

  stage.setCameraPose({ position: [0, 1.7, 9.2], target: [0, 1.0, 0] }, 0);
  const timeline = new Timeline()
    .call(0.2, () => stage.setCameraPose({ position: [0, 1.45, 7.0], target: [0, 1.05, 0] }, DURATION - 1))
    .wait(DURATION)
    .onComplete(complete);

  return {
    update(dt) {
      timeline.update(dt);
      setProgress(timeline.progress);
      for (const figure of figures) figure.update(dt);
    },
    dispose() {
      for (const figure of figures) figure.dispose();
    },
  };
}
