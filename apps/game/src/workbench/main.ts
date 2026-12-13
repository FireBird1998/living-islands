import { readPad } from "../play/gamepad";
import "./style.css";
import standard from "../fixtures/first-light.openui?raw";
import dense from "../fixtures/first-light-dense.openui?raw";
import course from "../fixtures/training-ground.openui?raw";
import { activateFirstLight } from "../world/first-light.ts";
import { activateFixture } from "../world/fixture.ts";
import { drawMap } from "./map.ts";
import { launchRunner } from "./runner.ts";

if (!import.meta.env.DEV) throw new Error("Development only");

const fixtures = [
  {
    title: "First Light",
    variant: "Restored grove",
    result: activateFirstLight(null, standard, 0),
  },
  {
    title: "First Light",
    variant: "Dense woodland",
    result: activateFirstLight(null, dense, 0),
  },
  {
    title: "Training ground",
    variant: "Foundations",
    result: activateFixture(null, course, 0),
  },
];
const buttons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-choice]"),
);
function element<T extends Element = HTMLElement>(id: string) {
  const el = document.querySelector<T>(`#${id}`);
  if (!el) throw new Error(`Missing workbench element ${id}`);
  return el;
}
const seed = element<HTMLInputElement>("seed");
const start = element<HTMLButtonElement>("start");
const pause = element<HTMLButtonElement>("pause");
const reset = element<HTMLButtonElement>("reset");
const abort = element<HTMLButtonElement>("abort");
const tick = element("tick");
const runner = launchRunner(window, (value) => {
  tick.textContent = String(value);
});
let index = 0;

function refresh() {
  const fixture = fixtures[index];
  const phase = element("phase");
  phase.dataset.state = runner.phase;
  phase.textContent = runner.phase;
  const session = runner.session;
  tick.textContent = String(runner.tick);
  element("run").textContent = session?.id.slice(-8) ?? "—";
  element("title").textContent = fixture.title;
  element("description").textContent = fixture.variant;
  const scene = session?.scenario ?? fixture.result.active?.scenario;
  const valid = seed.validity.valid;
  element("activeSeed").textContent = valid ? seed.value : "—";
  element("error").textContent = !fixture.result.accepted
    ? fixture.result.diagnostic
    : valid
      ? ""
      : "Enter a whole number from 0 to 4294967295.";
  element("revision").textContent = String(scene?.contentRevision ?? "—");
  start.disabled = !!session || !valid || !fixture.result.accepted;
  pause.disabled = reset.disabled = abort.disabled = !session;
  pause.textContent = runner.phase === "paused" ? "Resume" : "Pause";
  for (const [i, btn] of buttons.entries())
    btn.setAttribute("aria-pressed", String(i === index));
  const walk = element<HTMLAnchorElement>("walk");
  walk.style.display =
    valid && scene?.id === "first-light" ? "inline-block" : "none";
  walk.href = `/cliff.html?seed=${seed.valueAsNumber}${index === 1 ? "&dense" : ""}`;
  const inspect = element<HTMLAnchorElement>("inspect");
  inspect.style.display = walk.style.display;
  inspect.href = `${walk.href}&inspect`;
  const svg = element<SVGSVGElement>("map");
  if (valid && scene)
    drawMap(svg, scene, session?.scenario.seed ?? seed.valueAsNumber);
  else svg.replaceChildren();
}

function select(next: number) {
  runner.select();
  index = (next + fixtures.length) % fixtures.length;
  seed.value = String(fixtures[index].result.active?.scenario.seed ?? 42);
  refresh();
}
buttons.forEach((button, i) => {
  button.onclick = () => select(i);
});
seed.oninput = () => {
  runner.select();
  refresh();
};
function adjust(change: number) {
  if (change > 0) seed.stepUp();
  else seed.stepDown();
  runner.select();
  refresh();
}
const less = element<HTMLButtonElement>("less"),
  more = element<HTMLButtonElement>("more");
less.onclick = () => adjust(-1);
more.onclick = () => adjust(1);
start.onclick = () => {
  const result = fixtures[index].result;
  if (result.accepted && seed.validity.valid)
    runner.start(result.active.scenario, seed.valueAsNumber);
  refresh();
};
const inactive = () => document.hidden || !document.hasFocus();
pause.onclick = () => {
  if (runner.phase === "paused") {
    if (inactive()) return;
    runner.resume();
  } else runner.pause();
  refresh();
};
reset.onclick = () => {
  runner.reset();
  refresh();
};
abort.onclick = () => {
  runner.abort();
  refresh();
};
const prev = () => select(index - 1),
  next = () => select(index + 1);
const keys: Record<string, () => void> = {
  ArrowLeft: prev,
  ArrowRight: next,
  ArrowUp: () => more.click(),
  ArrowDown: () => less.click(),
  KeyS: () => start.click(),
  KeyP: () => pause.click(),
  KeyR: () => reset.click(),
  Escape: () => abort.click(),
};
const events = new AbortController();
const { signal } = events;
window.addEventListener(
  "keydown",
  (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing)
      return;
    if (event.target === seed && event.code.startsWith("Arrow")) return;
    const action = keys[event.code];
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) action();
  },
  { signal },
);

const actions = new Map<number, () => void>([
  [0, keys.KeyS],
  [1, keys.Escape],
  [2, keys.KeyR],
  [
    3,
    () => {
      const link = element<HTMLAnchorElement>("walk");
      if (link.getClientRects().length) link.click();
    },
  ],
  [9, keys.KeyP],
  [12, keys.ArrowUp],
  [13, keys.ArrowDown],
  [14, prev],
  [15, next],
]);
let held = true;
let polling = 0;
function poll() {
  const pad = inactive() ? null : readPad();
  const pressed = Array.from(actions.keys()).find(
    (i) => pad?.buttons[i]?.pressed,
  );
  if (pressed !== undefined && !held) actions.get(pressed)?.();
  held = !pad || pressed !== undefined;
  polling = requestAnimationFrame(poll);
}
function suspend() {
  held = true;
  if (runner.phase === "running") {
    runner.pause();
    refresh();
  }
}
window.addEventListener("blur", suspend, { signal });
document.addEventListener(
  "visibilitychange",
  () => {
    if (document.hidden) suspend();
  },
  { signal },
);
select(0);
poll();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    runner.abort();
    events.abort();
    cancelAnimationFrame(polling);
  });
