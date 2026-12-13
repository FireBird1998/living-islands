import invalid from "./fixtures/missing-reference.openui?raw";
import trainingGround from "./fixtures/training-ground.json";
import authored from "./fixtures/training-ground.openui?raw";
import { createStage } from "./rendering/stage";
import { mountViewport } from "./rendering/viewport";
import { decodeScenario } from "./simulation/scenario";
import { activateFixture } from "./world/fixture";

const initial = activateFixture(null, authored, 0);
const scenario = initial.active?.scenario ?? decodeScenario(trainingGround);
function element<T extends HTMLElement>(selector: string): T {
  const target = document.querySelector<T>(selector);
  if (!target) throw new Error(`Missing element ${selector}`);
  return target;
}
const fixture = element<HTMLElement>("#fixture");
if (!initial.accepted) {
  fixture.hidden = false;
  fixture.textContent = `Using fallback training ground. ${initial.diagnostic}`;
} else if (new URLSearchParams(location.search).has("trace")) {
  const active = initial.active;
  fixture.hidden = false;
  const summary = element<HTMLElement>("#identity");
  summary.textContent = `${scenario.id} · seed ${scenario.seed} · edit ${active.revision} · ${scenario.entities.map((e) => e.id).join(", ")}`;
  const reject = element<HTMLButtonElement>("#reject");
  reject.onclick = () => {
    const result = activateFixture(active, invalid, active.revision);
    element<HTMLElement>("#diagnostic").textContent =
      !result.accepted && result.active === active
        ? `Kept edit ${active.revision}. ${result.diagnostic}`
        : "Fixture rejection check failed";
  };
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
