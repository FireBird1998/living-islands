import trainingGround from "./fixtures/training-ground.json";
import { createStage } from "./rendering/stage";
import { mountViewport } from "./rendering/viewport";
import { decodeScenario } from "./simulation/scenario";

const scenario = decodeScenario(trainingGround);
function element<T extends HTMLElement>(selector: string): T {
  const target = document.querySelector<T>(selector);
  if (!target) throw new Error(`Missing element ${selector}`);
  return target;
}
const host = element<HTMLElement>("#stage");
const status = element<HTMLElement>("#status");
const restart = element<HTMLButtonElement>("#restart");
const build = element<HTMLOutputElement>("#build");
build.textContent = import.meta.env.DEV
  ? "Development build"
  : "Production build";

const play = element<HTMLButtonElement>("#play");
const pause = element<HTMLButtonElement>("#pause");
const bindings = element<HTMLElement>(".bindings");
let leave: (() => void) | undefined;
function stop() {
  leave?.();
  leave = undefined;
  document.body.classList.remove("playing");
  pause.hidden = bindings.hidden = true;
  play.hidden = false;
  play.disabled = false;
  play.textContent = "Explore";
}
let viewport: ReturnType<typeof mountViewport> = null;
function unavailable(message: string) {
  stop();
  play.hidden = true;
  viewport = null;
  status.textContent = message;
  status.hidden = false;
  restart.textContent = "Retry graphics";
  restart.focus();
}
function start() {
  stop();
  viewport?.dispose();
  status.hidden = true;
  restart.textContent = "Restart scene";
  viewport = mountViewport(
    host,
    () => createStage(scenario),
    () =>
      unavailable(
        "The graphics connection was lost. Retry to reload the island.",
      ),
  );
  if (!viewport)
    unavailable(
      "This scene needs WebGL 2. Enable hardware acceleration or use a compatible browser, then retry.",
    );
}
async function enter() {
  const view = viewport;
  if (!view || leave || play.disabled) return;
  play.disabled = true;
  play.textContent = "Loading…";
  try {
    const course = await import("./play/course");
    await course.physicsReady;
    if (view !== viewport) return;
    leave = course.startCourse(view, scenario, pause);
    document.body.classList.add("playing");
    play.hidden = true;
    pause.hidden = bindings.hidden = false;
  } catch (error) {
    if (view !== viewport) return;
    console.error(error);
    view.dispose();
    unavailable("The training ground could not start. Retry to load it again.");
  }
}
play.addEventListener("click", enter);
restart.addEventListener("click", start);
start();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    stop();
    play.removeEventListener("click", enter);
    restart.removeEventListener("click", start);
    viewport?.dispose();
    viewport = null;
  });
