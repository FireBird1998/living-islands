import {
  type CliffLayout,
  cliffLayout,
  type Solid,
} from "../simulation/cliff-layout.ts";
import { footing } from "../simulation/companion-path.ts";
import type { FirstLight } from "../world/first-light.ts";
import { activateFirstLight } from "../world/first-light.ts";
import type { ActiveFixture } from "../world/static-scene.ts";
import { explorerPanel } from "./explorer-panel.ts";
import "./inspector.css";

export interface Readout {
  quality?: string;
  sessionId: string;
  tick: number;
  revision: number;
  droppedTicks: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  cue?: string;
  returns: number;
  sighting: string;
  discoveries: number;
  companion?: { state: string; x: number; z: number };
  calls: number;
  triangles: number;
  paused: boolean;
}

type Fixture = ActiveFixture<FirstLight>;
const kinds: Record<keyof FirstLight["landmarks"] | "Forest", Solid["kind"][]> =
  {
    Spawn: ["bank"],
    Bridge: ["deck", "rail", "barrier"],
    Cottage: ["cottage", "wheel"],
    Waterfall: ["cascade"],
    Observation: [],
    Lookout: ["bank"],
    Forest: ["trunk"],
  };

export function describe(layout: CliffLayout, id: string) {
  const world = layout.source;
  const entity = world.entities.find((e) => e.id === id);
  if (!entity) return "Choose an ID to inspect its collision.";
  const role = Object.entries({
    ...world.landmarks,
    Forest: world.forest,
  }).find(([, e]) => e.id === id)?.[0] as keyof typeof kinds;
  const [x, , z] = entity.position;
  const solids = layout.solids.filter(
    (s) =>
      kinds[role].includes(s.kind) &&
      (s.kind !== "bank" ||
        (Math.abs(s.x - x) <= s.w / 2 && Math.abs(s.z - z) <= s.d / 2)),
  );
  return [
    `${role}  ·  ${entity.position.join("  /  ")} m`,
    ...solids.map(
      (s) =>
        `${s.kind}  ${[s.w, s.h, s.d].map((v) => Number(v.toFixed(2))).join(" × ")} m  @  ${[s.x, s.y, s.z].map((v) => Number(v.toFixed(2))).join(", ")}`,
    ),
    ...(solids.length ? [] : ["No solid"]),
  ].join("\n");
}

function validate(current: Fixture | null, source: string) {
  const result = activateFirstLight(current, source, current?.revision ?? 0);
  if (!result.accepted) return result;
  const scene = result.active.scenario;
  const [x, , z] = scene.landmarks.Spawn.position;
  const reason =
    scene.seed > 0xffffffff
      ? "Seed must be at most 4294967295."
      : !footing(cliffLayout(scene), 0.32)(x, z)
        ? "The spawn must be clear of obstacles."
        : null;
  if (reason) return { accepted: false as const, diagnostic: reason };
  return result;
}
export function inspector(
  initial: Fixture,
  restart: (fixture: Fixture) => void,
) {
  const panel = document.createElement("aside");
  panel.id = "inspector";
  panel.setAttribute("aria-label", "Live inspector");
  panel.innerHTML = `<header><span>FIRST LIGHT &nbsp; / &nbsp; LOCAL</span><a id="scenario" target="_blank" rel="noopener">Open scenario ↗</a></header>
 <h1>Live inspector</h1>
 <div class="facts"><div>Seed<b id="liveSeed"></b></div><div>Content<b id="content"></b></div><div>Activation<b id="activation"></b></div></div>
 <p id="identity"></p>
 <section><h2>World</h2>
 <select id="entities" aria-label="Parsed entity"></select>
 <pre id="collision"></pre><pre id="status"></pre></section>
 <section><h2>Performance</h2><pre id="performance"></pre></section>
 <section><label for="program">OpenUI source</label>
 <textarea id="program" rows="10" spellcheck="false" wrap="soft" autocapitalize="off"></textarea>
 <div role="alert" id="diagnostic"></div>
 <footer><button id="apply">Apply source</button><button id="reset">Reset walk</button></footer></section>`;
  document.body.classList.add("inspecting");
  document.body.append(panel);
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    panel.querySelector<T>(`#${id}`) as T;
  const editor = get<HTMLTextAreaElement>("program");
  const select = get<HTMLSelectElement>("entities");
  const reset = get<HTMLButtonElement>("reset"),
    apply = get<HTMLButtonElement>("apply");
  const diagnostic = get("diagnostic");
  apply.disabled = reset.disabled = true;
  let active = initial;
  function presentSource() {
    const scene = active.scenario;
    editor.readOnly = true;
    get("identity").textContent = "Loading…";
    editor.value = active.program;
    const link = new URL(location.href);
    link.searchParams.set("seed", String(scene.seed));
    link.hash = new URLSearchParams({ source: active.program }).toString();
    get<HTMLAnchorElement>("scenario").href = link.href;
    get("liveSeed").textContent = String(scene.seed);
    get("content").textContent = String(scene.contentRevision);
    get("activation").textContent = String(active.revision);
  }
  const automation = explorerPanel(panel, () => stage(active));
  function stage(fixture: Fixture) {
    automation.clear();
    active = fixture;
    apply.disabled = reset.disabled = true;
    delete panel.dataset.session;
    delete panel.dataset.tick;
    select.replaceChildren();
    get("collision").textContent =
      get("status").textContent =
      get("performance").textContent =
        "";
    diagnostic.textContent = "";
    presentSource();
    restart(active);
  }
  apply.onclick = () => {
    const result = validate(active, editor.value);
    if (!result.accepted) {
      diagnostic.textContent = result.diagnostic;
      return;
    }
    stage(result.active);
  };
  reset.onclick = () => stage(active);
  // Fragments stay local. Never reflect unvalidated source into a link.
  const linked = new URLSearchParams(location.hash.slice(1)).get("source");
  if (linked !== null) {
    const result = validate(null, linked);
    if (result.accepted) active = result.active;
    else diagnostic.textContent = result.diagnostic;
  }
  presentSource();
  return {
    get fixture() {
      return active;
    },
    connect(
      layout: CliffLayout,
      quality: string,
      started: number,
      capture: () => string,
    ) {
      const update = automation.connect(layout, capture);
      const scene = layout.source;
      editor.readOnly = false;
      select.replaceChildren(
        new Option("Select an entity…", ""),
        ...scene.entities.map((e) => new Option(e.id, e.id)),
      );
      const describeSelection = () => {
        get("collision").textContent = describe(layout, select.value);
      };
      select.onchange = describeSelection;
      describeSelection();
      reset.disabled = apply.disabled = false;
      const times: number[] = [];
      let last = 0,
        painted = -Infinity,
        load = 0;
      return (now: number, frame: Readout) => {
        update?.(now, frame);
        if (!load) load = performance.now() - started;
        if (last && !frame.paused && now > last) times.push(now - last);
        if (times.length > 120) times.shift();
        last = frame.paused ? 0 : now;
        if (now - painted < 160) return;
        painted = now;
        const sorted = [...times].sort((a, b) => a - b);
        const ms = (q: number) =>
          sorted[Math.floor((sorted.length - 1) * q)]?.toFixed(1) ?? "–";
        const fox = frame.companion;
        const pos = (x: number, z: number) =>
          `${x.toFixed(2)} / ${z.toFixed(2)}`;
        get("identity").textContent =
          `${document.body.dataset.build}  ·  ${frame.quality ?? quality}  ·  ${frame.sessionId.slice(-8)}`;
        get("status").textContent = [
          `Tick ${frame.tick}   ·   Revision ${frame.revision}${frame.paused ? "   ·   Paused" : ""}`,
          `Explorer  ${pos(frame.x, frame.z)}`,
          fox ? `Lumi  ${fox.state}  ${pos(fox.x, fox.z)}` : "",
          `Sight  ${frame.sighting}   ·   Journal ${frame.discoveries}`,
        ].join("\n");
        get("performance").textContent = [
          `${frame.calls} calls   ·   ${frame.triangles} triangles`,
          `Frame p50 / p95  ${ms(0.5)} / ${ms(0.95)} ms`,
          `Load ${load.toFixed(0)} ms   ·   Dropped ticks ${frame.droppedTicks}`,
        ].join("\n");
        panel.dataset.tick = String(frame.tick);
        panel.dataset.session = frame.sessionId;
      };
    },
    dispose() {
      automation.clear();
      document.body.classList.remove("inspecting");
      panel.remove();
    },
  };
}
