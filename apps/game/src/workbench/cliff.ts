import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import model from "../../assets/explorer.glb?url";
import lumiModel from "../../assets/lumi.glb?url";
import { trailSound } from "../audio/trail";
import base from "../fixtures/first-light.openui?raw";
import dense from "../fixtures/first-light-dense.openui?raw";
import { physicsReady, startCourse } from "../play/course";
import { createCliff } from "../rendering/cliff";
import { createExplorer } from "../rendering/explorer";
import { loadGrove } from "../rendering/grove";
import { createLumi } from "../rendering/lumi";
import { mountViewport } from "../rendering/viewport";
import { loadVisitor } from "../rendering/visitor";
import { cliffLayout } from "../simulation/cliff-layout";
import type { FirstLight } from "../world/first-light";
import { activateFirstLight } from "../world/first-light";
import type { ActiveFixture } from "../world/static-scene";
import { inspector } from "./inspector";
import { settings } from "./settings";

if (!import.meta.env.DEV) throw new Error("Development only");
const query = new URLSearchParams(location.search);
const program = query.has("dense") ? dense : base;
const requested = query.get("seed");
const seed = requested === null ? undefined : Number(requested);
const fixture = activateFirstLight(
  null,
  seed !== undefined && query.has("inspect")
    ? program.replace(
        /("first-light",\s*)\d+,/,
        (_, prefix) => `${prefix + seed},`,
      )
    : program,
  0,
);
const message = document.querySelector("output") as HTMLOutputElement;
const pause = document.querySelector("button") as HTMLButtonElement;
let retired = false;
let dispose: (() => void) | undefined;
function fail(text: string) {
  tools?.dispose();
  tools = undefined;
  dispose?.();
  message.textContent = text;
  pause.hidden = true;
}

let tools: ReturnType<typeof inspector> | undefined;
async function start(active: ActiveFixture<FirstLight>) {
  const started = performance.now();
  dispose?.();
  pause.hidden = true;
  message.textContent = "Loading…";
  const scene = tools
    ? active.scenario
    : Object.freeze({ ...active.scenario, seed: seed ?? active.scenario.seed });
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
  const lumi = grove
    ? await new GLTFLoader()
        .loadAsync(lumiModel)
        .then(createLumi)
        .catch((error) => {
          visitor?.dispose();
          grove.dispose();
          explorer.dispose();
          throw error;
        })
    : undefined;
  if (retired) {
    lumi?.dispose();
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
    lumi?.dispose();
    visitor?.dispose();
    grove?.dispose();
    explorer.dispose();
    return fail("This scene needs WebGL 2.");
  }
  view.canvas.setAttribute(
    "aria-label",
    "First Light cliff, mill and crossing",
  );
  const panel = settings(detail);
  panel.inspect = tools?.connect(layout, detail ?? "blockout", started, () => {
    view.drawInitialFrame();
    return view.canvas.toDataURL();
  });
  const leave = startCourse(
    view,
    scene,
    pause,
    layout,
    panel,
    explorer,
    visitor,
    trailSound(layout, panel.profile),
    lumi,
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
function launch(active: ActiveFixture<FirstLight>) {
  start(active).catch((error) => fail(String(error)));
}
if (
  seed !== undefined &&
  (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)
)
  fail("Choose an integer seed from 0 to 4294967295.");
else if (!fixture.accepted) fail(fixture.diagnostic);
else {
  if (query.has("inspect")) tools = inspector(fixture.active, launch);
  launch(tools?.fixture ?? fixture.active);
}
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    window.removeEventListener("pagehide", leavePage);
    tools?.dispose();
    retired = true;
    dispose?.();
  });
