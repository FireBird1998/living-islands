import { AnimationMixer, MathUtils, Quaternion, SkinnedMesh } from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import type { CompanionPose } from "../simulation/companion.ts";
import { createPerformance } from "./performance.ts";

// Route coordinates and behaviours come from the fixed-step companion.
// The model faces +Z and uses a 48 cm authored trot cycle.
export function createLumi({ scene, animations }: GLTF) {
  const skin = scene.getObjectByName("LumiSkin");
  const head = scene.getObjectByName("Head");
  if (!(skin instanceof SkinnedMesh) || !head) throw Error("Missing Lumi rig");
  const mixer = new AnimationMixer(scene);
  const motion = createPerformance(mixer, scene);
  const clips = new Map(animations.map((clip) => [clip.name, clip]));
  for (const name of ["Wait", "Follow", "LookBack", "Investigate"])
    if (!clips.has(name)) throw Error(`Missing Lumi clip ${name}`);
  const base = new Quaternion().copy(head.quaternion);
  let glance = 0,
    travel = 0,
    orientation = Math.PI;
  let current: CompanionPose["clip"] = "Wait";
  skin.castShadow = true;
  return {
    root: scene,
    show(
      previous: CompanionPose,
      pose: CompanionPose,
      alpha: number,
      dt: number,
      lookUp: boolean,
      reduced: boolean,
    ) {
      const { lerp, damp } = MathUtils;
      scene.position.set(
        lerp(previous.x, pose.x, alpha),
        0,
        lerp(previous.z, pose.z, alpha),
      );
      const heading = lerp(previous.heading, pose.heading, alpha);
      const target = lookUp && pose.clip === "Wait" ? Math.PI : heading;
      const error = target - orientation;
      orientation +=
        Math.atan2(Math.sin(error), Math.cos(error)) * (1 - Math.exp(-15 * dt));
      scene.rotation.y = orientation;
      current = pose.clip;
      const clip = clips.get(current);
      if (!clip) throw Error(`Missing Lumi clip ${current}`);
      const distance = lerp(previous.travelled, pose.travelled, alpha);
      motion.play(clip);
      if (current === "Follow")
        mixer
          .clipAction(clip)
          .setEffectiveTimeScale(
            dt > 0
              ? (Math.max(0, distance - travel) * clip.duration) / (dt * 0.48)
              : 0,
          );
      travel = distance;
      head.quaternion.copy(base);
      motion.update(reduced && current === "Wait" ? Math.min(dt, 0.016) : dt);
      base.copy(head.quaternion);
      glance = damp(glance, lookUp ? -0.53 : 0, 10, dt);
      head.rotateX(glance);
    },
    get pitch() {
      return glance;
    },
    get clip() {
      return current;
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      scene.removeFromParent();
      skin.geometry.dispose();
      skin.skeleton.dispose();
      for (const mat of [skin.material].flat()) mat.dispose();
    },
  };
}
