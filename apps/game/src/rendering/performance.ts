import type { AnimationAction, AnimationClip, AnimationMixer } from "three";

// Interruptions blend from the current weights, including a partly faded
// destination. Keep its existing phase so the paws don't suddenly switch.
export function createPerformance(mixer: AnimationMixer) {
  const sources = new Map<AnimationAction, number>();
  let target: AnimationAction | undefined,
    elapsed = 0;
  return {
    play(clip: AnimationClip) {
      const next = mixer.clipAction(clip);
      if (target === next) return;
      for (const action of sources.keys())
        sources.set(action, action.getEffectiveWeight());
      if (!sources.has(next)) {
        next
          .reset()
          .setEffectiveWeight(target ? 0 : 1)
          .play();
        sources.set(next, target ? 0 : 1);
      }
      target = next;
      elapsed = 0;
    },
    update(seconds: number) {
      elapsed = Math.min(0.2, elapsed + seconds);
      const t = elapsed / 0.2;
      const f = t * t * (3 - 2 * t);
      for (const [action, start] of sources) {
        if (t === 1 && action !== target) {
          action.stop();
          sources.delete(action);
        } else
          action.setEffectiveWeight(
            start * (1 - f) + (action === target ? f : 0),
          );
      }
      mixer.update(seconds);
    },
  };
}
