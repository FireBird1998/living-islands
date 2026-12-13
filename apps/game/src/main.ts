import trainingGround from "./fixtures/training-ground.json";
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

let viewport: ReturnType<typeof mountViewport> = null;
function unavailable(message: string) {
  viewport = null;
  status.textContent = message;
  status.hidden = false;
  restart.textContent = "Retry graphics";
  restart.focus();
}
function start() {
  viewport?.dispose();
  status.hidden = true;
  restart.textContent = "Restart scene";
  viewport = mountViewport(host, scenario, () =>
    unavailable(
      "The graphics connection was lost. Retry to reload the island.",
    ),
  );
  if (!viewport)
    unavailable(
      "This scene needs WebGL 2. Enable hardware acceleration or use a compatible browser, then retry.",
    );
}
restart.addEventListener("click", start);
start();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    restart.removeEventListener("click", start);
    viewport?.dispose();
  });
