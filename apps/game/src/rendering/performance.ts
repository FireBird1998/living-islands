import {
  type AnimationAction,
  type AnimationClip,
  type AnimationMixer,
  type Object3D,
  Vector3,
} from "three";

// A blend of rotations can extend a leg farther than either source clip.
// Keep each sole above the actor's plane, even on a rotated stage.
function contacts(model: Object3D) {
  const local = new Vector3();
  return ["ForeL", "ForeR", "HindL", "HindR"].map((suffix) => {
    const paw = model.getObjectByName(`Paw${suffix}`);
    if (!paw?.parent) throw Error(`Missing paw ${suffix}`);
    const parent = paw.parent;
    const original = paw.position.clone();
    return {
      restore() {
        paw.position.copy(original);
      },
      constrain() {
        original.copy(paw.position);
        model.worldToLocal(paw.getWorldPosition(local));
        if (local.y >= 0.032) return;
        local.y = 0.032;
        paw.position.copy(parent.worldToLocal(model.localToWorld(local)));
      },
    };
  });
}

// Interruptions blend from the current weights, including a partly faded
// destination. Keep its existing phase so the paws don't suddenly switch.
export function createPerformance(mixer: AnimationMixer, fox?: Object3D) {
  const paws = fox ? contacts(fox) : [];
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
      for (const paw of paws) paw.restore();
      mixer.update(seconds);
      for (const paw of paws) paw.constrain();
    },
  };
}
