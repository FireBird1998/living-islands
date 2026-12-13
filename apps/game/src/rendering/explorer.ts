import { AnimationMixer, Group, MathUtils, SkinnedMesh } from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { footContact } from "./foot-contact.ts";
export function createExplorer({ scene, animations }: GLTF) {
  const skin = scene.getObjectByName("ExplorerSkin");
  if (!(skin instanceof SkinnedMesh)) throw new Error("Missing explorer rig");
  skin.castShadow = true;
  const root = new Group();
  scene.rotation.y = Math.PI;
  root.add(scene);
  const feet = [footContact(root, "L"), footContact(root, "R")];
  const mixer = new AnimationMixer(scene);
  const clips = animations.map((clip) => ({
    clip,
    action: mixer.clipAction(clip),
  }));
  for (const { clip, action } of clips) {
    action.setEffectiveWeight(Number(clip.name === "Idle")).play();
  }
  let contact: ReturnType<(typeof feet)[number]["apply"]>;
  let firstStrike = true;
  let stride = 0,
    pace = 0;
  let gait = 0,
    ground = true,
    lastY = 0,
    land = 0,
    turn = 0,
    active = "Idle",
    speed = 0;
  const seconds = (name: string) =>
    clips.find((c) => c.clip.name === name)?.clip.duration ?? 0;
  function animate(
    distance: number,
    grounded: boolean,
    dt = 1 / 60,
    reduced = false,
    angle = 0,
    reset = false,
  ) {
    const y = root.position.y;
    if (reset) {
      ground = true;
      land = turn = speed = gait = 0;
      active = "Idle";
      for (const { clip, action } of clips)
        action.reset().setEffectiveWeight(Number(clip.name === "Idle"));
    }
    const vertical = y - lastY;
    lastY = y;
    if (grounded && !ground) land = seconds("Land");
    if (ground && grounded && Math.abs(angle) > 1.45 && !turn)
      turn = seconds("Turn");
    ground = grounded;
    if (!ground) land = turn = 0;
    const moving = distance > 0.0001;
    speed = moving
      ? MathUtils.damp(speed, distance / Math.max(dt, 0.001), 20, dt)
      : 0;
    const run = MathUtils.smoothstep(speed, 4, 6);
    // Share stride phase across gaits. Advance by travelled metres so
    // leaning against a wall never plays a full-speed treadmill cycle.
    if (reset || !ground) {
      stride = pace = 0;
      firstStrike = true;
    }
    if (ground && moving) {
      const advance = distance / MathUtils.lerp(1.44, 1.84, run);
      gait = (gait + advance) % 1;
      stride += advance;
      pace = speed;
    }
    const next = !ground
      ? vertical > 0.0001
        ? "Jump"
        : "Fall"
      : land > 0
        ? "Land"
        : turn > 0
          ? "Turn"
          : moving
            ? run > 0.5
              ? "Run"
              : "Walk"
            : "Idle";
    const weights: Record<string, number> = {};
    if (!ground) weights[next] = 1;
    else {
      const landing = land > 0 ? (moving ? 0.34 : 1) : 0;
      const pivot = turn > 0 && !landing ? (moving ? 0.3 : 0.8) : 0;
      const gaitWeight = 1 - landing - pivot;
      weights.Land = landing;
      weights.Turn = pivot;
      weights.Idle = moving ? 0 : gaitWeight;
      weights.Walk = moving ? gaitWeight * (1 - run) : 0;
      weights.Run = moving ? gaitWeight * run : 0;
    }
    for (const { action, clip } of clips) {
      const name = clip.name;
      if (
        (name === next &&
          next !== active &&
          ["Jump", "Land", "Turn"].includes(name)) ||
        (name === "Turn" && turn === clip.duration)
      )
        action.reset();
      if (name === "Walk" || name === "Run") action.time = gait * clip.duration;
      else if (name === "Idle" || name === "Fall")
        action.time = (action.time + dt) % clip.duration;
      else action.time = Math.min(action.time + dt, clip.duration);
      if (name === "Idle" && reduced) action.time = 0;
      const target = weights[name] ?? 0;
      const weight = MathUtils.damp(
        action.getEffectiveWeight(),
        target,
        32,
        dt,
      );
      action.setEffectiveWeight(weight < 0.0001 ? 0 : weight);
    }
    active = next;
    land = Math.max(land - dt, 0);
    turn = Math.max(turn - dt, 0);
    for (const foot of feet) foot.restore();
    mixer.update(0);
    contact = undefined;
    for (const foot of feet) {
      const plant = foot.apply(grounded, reset, dt, moving);
      // A full stride has two contacts. Filter tiny re-anchors during
      // slow stick movement, but allow a short step to settle at rest.
      if (
        plant &&
        (stride >= 0.33 ||
          ((firstStrike || !moving) && pace > 1 && stride >= 0.1))
      ) {
        firstStrike = false;
        contact = plant;
        stride = 0;
      }
    }
  }
  return {
    root,
    animate,
    get contact() {
      return contact;
    },
    get clip() {
      return active;
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      root.removeFromParent();
      skin.geometry.dispose();
      skin.skeleton.dispose();
      for (const material of [skin.material].flat()) material.dispose();
    },
  };
}
