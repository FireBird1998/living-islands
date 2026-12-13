import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import model from "../../assets/explorer.glb?url";
import { trailSound } from "../audio/trail";
import base from "../fixtures/first-light.openui?raw";
import dense from "../fixtures/first-light-dense.openui?raw";
import { physicsReady, startCourse } from "../play/course";
import { createCliff } from "../rendering/cliff";
import { createExplorer } from "../rendering/explorer";
import { loadGrove } from "../rendering/grove";
import { mountViewport } from "../rendering/viewport";
import { loadVisitor } from "../rendering/visitor";
import { cliffLayout } from "../simulation/cliff-layout";
import { activateFirstLight } from "../world/first-light";
import { settings } from "./settings";

if (!import.meta.env.DEV) throw new Error("Development only");
const query = new URLSearchParams(location.search);
const program = query.has("dense") ? dense : base;
const fixture = activateFirstLight(null, program, 0);
const message = document.querySelector("output") as HTMLOutputElement;
const pause = document.querySelector("button") as HTMLButtonElement;
let retired = false;
let dispose: (() => void) | undefined;
function fail(text: string) {
  dispose?.();
  message.textContent = text;
  pause.hidden = true;
}

async function start() {
  if (!fixture.accepted) return fail(fixture.diagnostic);
  const seed = Number(query.get("seed") ?? fixture.active.scenario.seed);
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)
    return fail("Choose an integer seed from 0 to 4294967295.");
  const scene = Object.freeze({ ...fixture.active.scenario, seed });
  const layout = cliffLayout(scene, query.has("blocked"));
  await physicsReady;
  if (retired) return;
  const grove = query.has("blockout") ? undefined : await loadGrove();
  const visitor = grove
    ? await loadVisitor(scene).catch((error) => {
        grove.dispose();
        throw error;
      })
    : undefined;
  const explorer = await new GLTFLoader()
    .loadAsync(model)
    .then(createExplorer)
    .catch((error) => {
      visitor?.dispose();
      grove?.dispose();
      throw error;
    });
  if (retired) {
    visitor?.dispose();
    grove?.dispose();
    explorer.dispose();
    return;
  }
  const host = document.querySelector("main") as HTMLElement;
  const detail = grove
    ? query.get("quality") === "low"
      ? "low"
      : "high"
    : undefined;
  const view = mountViewport(
    host,
    () =>
      createCliff(
        scene,
        layout,
        !visitor && query.has("scale"),
        grove,
        detail,
        detail,
      ),
    () => fail("Graphics lost. Reload to restart."),
  );
  if (!view) {
    visitor?.dispose();
    grove?.dispose();
    explorer.dispose();
    return fail("This scene needs WebGL 2.");
  }
  view.canvas.setAttribute(
    "aria-label",
    "First Light cliff, mill and crossing",
  );
  const panel = settings();
  const leave = startCourse(
    view,
    scene,
    pause,
    layout,
    panel,
    explorer,
    visitor,
    trailSound(layout, panel.profile),
  );
  message.textContent = layout.blocked ? "Blocked crossing" : "First Light";
  pause.hidden = false;
  dispose = () => {
    leave();
    view.dispose();
    dispose = undefined;
  };
}
function leavePage(event: PageTransitionEvent) {
  if (!event.persisted) {
    retired = true;
    dispose?.();
  }
}
window.addEventListener("pagehide", leavePage);
start().catch((error) => fail(String(error)));
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    window.removeEventListener("pagehide", leavePage);
    retired = true;
    dispose?.();
  });
