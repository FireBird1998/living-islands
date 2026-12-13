import {
  AnimationMixer,
  Color,
  DirectionalLight,
  HemisphereLight,
  Scene,
  SkinnedMesh,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import explorer from "../../assets/explorer.glb?url";
import lumi from "../../assets/lumi.glb?url";
import { createPerformance } from "../rendering/performance";
import { mountViewport } from "../rendering/viewport";

if (!import.meta.env.DEV) throw new Error("Development only");
const panel = document.querySelector("nav") as HTMLElement;
const host = document.querySelector("main") as HTMLElement;
const info = document.querySelector("output") as HTMLOutputElement;
let retired = false;
let dispose: (() => void) | undefined;
async function start() {
  const fox = new URLSearchParams(location.search).get("actor") === "lumi";
  const name = fox ? "Lumi" : "Explorer";
  const asset = await new GLTFLoader().loadAsync(fox ? lumi : explorer);
  const scene = new Scene();
  scene.background = new Color(0x233a44);
  const skin = asset.scene.getObjectByName(`${name}Skin`);
  if (!(skin instanceof SkinnedMesh)) throw new Error("Missing skin");
  const mixer = new AnimationMixer(asset.scene);
  const performance = createPerformance(mixer, fox ? asset.scene : undefined);
  const cleanup = () => {
    mixer.stopAllAction();
    mixer.uncacheRoot(asset.scene);
    skin.geometry.dispose();
    skin.skeleton.dispose();
    for (const mat of [skin.material].flat()) mat.dispose();
    panel.replaceChildren();
  };
  if (retired) {
    cleanup();
    return;
  }
  const key = new DirectionalLight(0xffedda, 2.1);
  key.position.set(-3, 4, 4);
  const rim = new DirectionalLight(0xffc777, 2.6);
  rim.position.set(1, 3, -3);
  scene.add(
    new HemisphereLight(0xfff8ec, 0xc2d0e1, 1.85),
    key,
    rim,
    asset.scene,
  );
  const view = mountViewport(
    host,
    () => ({ scene, dispose: cleanup }),
    () => {
      info.textContent = "Graphics lost. Reload to restart.";
    },
  );
  if (!view) {
    cleanup();
    throw new Error("This viewer requires WebGL 2.");
  }
  dispose = view.dispose;
  view.canvas.setAttribute("aria-label", `${name} motion study`);
  let angle = 0,
    last = 0,
    spin = false,
    paused = false;
  let distant = false;
  const target = new Vector3();
  function button(text: string, onClick: () => void) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.onclick = onClick;
    panel.append(b);
    return b;
  }
  for (const [name, a] of [
    ["Front", 0],
    ["Quarter", 0.76],
    ["Side", Math.PI / 2],
    ["Back", Math.PI],
  ] as const)
    button(name, () => {
      distant = false;
      angle = a;
      spin = false;
    });
  if (fox)
    button("Trail distance", () => {
      distant = true;
      spin = false;
      angle = -0.62;
    });
  button("Rotate", () => {
    spin = !spin;
  });
  const toggle = button("Pause", () => {
    paused = !paused;
    toggle.textContent = paused ? "Resume" : "Pause";
  });
  for (const clip of asset.animations) {
    const b = button(clip.name, () => {
      performance.play(clip);
      info.textContent = `${name} / ${clip.name}`;
      for (const el of panel.querySelectorAll("button[aria-pressed]"))
        el.setAttribute("aria-pressed", "false");
      b.setAttribute("aria-pressed", "true");
    });
    b.setAttribute("aria-pressed", "false");
    if (clip.name === (fox ? "Wait" : "Idle")) b.click();
  }
  view.setFrame((now) => {
    const dt = Math.min(0.07, (now - last) / 1000);
    last = now;
    if (!paused) {
      performance.update(dt);
      if (spin) angle += dt * 0.82;
    }
    asset.scene.rotation.y = angle;
    const fov = distant ? 48 : 38;
    if (view.camera.fov !== fov) {
      view.camera.fov = fov;
      view.camera.updateProjectionMatrix();
    }
    target.set(0, distant ? 1.65 : fox ? 0.31 : 0.74, 0);
    view.camera.position.set(
      0,
      distant ? 2.65 : fox ? 0.49 : 0.94,
      distant
        ? 5.6
        : Math.max(fox ? 1.44 : 2.94, (fox ? 1.17 : 1.91) / view.camera.aspect),
    );
    view.camera.lookAt(target);
  });
}
start().catch((e) => {
  info.textContent = String(e);
});
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    retired = true;
    dispose?.();
  });
