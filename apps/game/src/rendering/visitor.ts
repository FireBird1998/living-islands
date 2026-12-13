import {
  AnimationMixer,
  Group,
  MeshStandardMaterial,
  SkinnedMesh,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import model from "../../assets/driftwhale.glb?url";
import { cueTimes, flight, type Passage } from "../simulation/encounter.ts";
import { tickRate } from "../simulation/fixed-session.ts";
import type { FirstLight } from "../world/first-light.ts";

export async function loadVisitor(world: FirstLight) {
  const { scene, animations } = await new GLTFLoader().loadAsync(model);
  const skin = scene.getObjectByName("DriftwhaleSkin");
  const bank = animations.find((clip) => clip.name === "Bank");
  if (
    !(skin instanceof SkinnedMesh) ||
    !(skin.material instanceof MeshStandardMaterial) ||
    !bank
  )
    throw Error("Missing visitor rig or banking motion");
  const material = skin.material;
  material.transparent = true;
  // Catch the gold cheek markings even while the back is in shade.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(.44,.25,.06) * smoothstep(.3,.56, diffuseColor.r - diffuseColor.b);`,
    );
  };
  let wake = 0;
  const root = new Group();
  root.name = "DistantVisitor";
  root.visible = false;
  root.add(scene);
  skin.frustumCulled = false;
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(bank).play();
  function show(state: Passage | undefined, alpha: number) {
    root.visible = !!state && state.cue !== "gone";
    if (!state || !root.visible) return;
    const elapsed = state.elapsed + alpha;
    wake = Math.min(1, elapsed / 55, (cueTimes.gone - elapsed) / 85);
    material.opacity = Math.max(
      0,
      Math.min(1, (elapsed - 90) / 80, (cueTimes.gone - elapsed) / 85),
    );
    const { x, y, z, pitch, yaw } = flight(world, elapsed);
    root.position.set(x, y, z);
    root.rotation.set(pitch, yaw, 0, "YXZ");
    mixer.setTime(elapsed / tickRate);
  }
  return {
    root,
    show,
    get wake() {
      return wake;
    },
    dispose() {
      root.removeFromParent();
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      skin.skeleton.dispose();
      skin.geometry.dispose();
      material.dispose();
    },
  };
}
