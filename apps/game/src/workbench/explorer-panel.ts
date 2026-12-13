import type { CliffLayout } from "../simulation/cliff-layout.ts";
import { explore, journalTitle } from "./automated-explorer.ts";
import type { Readout } from "./inspector.ts";

export function explorerPanel(panel: HTMLElement, start: () => void) {
  const section = document.createElement("section");
  section.id = "journey";
  section.innerHTML = `<h2>Automated explorer</h2>
 <footer><button id="run-route" disabled>Run from spawn</button><button id="stop-route" disabled>Abort</button></footer>
 <pre role="status" id="progress">Ready for a clean walk.</pre>
 <a id="report" download="walk.json" hidden>Save trace</a>
 <a id="failure" download="failure.png" hidden>Save frame</a>`;
  panel.querySelector("section")?.before(section);
  const run = section.querySelector("#run-route") as HTMLButtonElement;
  const stop = section.querySelector("#stop-route") as HTMLButtonElement;
  const output = section.querySelector("#progress") as HTMLElement;
  const trace = section.querySelector("#report") as HTMLAnchorElement;
  const image = section.querySelector("#failure") as HTMLAnchorElement;
  let pending = false;
  let active: ReturnType<typeof explore> | undefined;
  function clear() {
    active?.abort();
    active = undefined;
    run.disabled = stop.disabled = true;
    delete section.dataset.result;
    if (trace.href) URL.revokeObjectURL(trace.href);
    trace.removeAttribute("href");
    image.removeAttribute("href");
    trace.hidden = image.hidden = true;
    output.textContent = "Loading a clean walk…";
  }
  run.onclick = () => {
    pending = true;
    start();
  };
  stop.onclick = () => {
    active?.abort();
  };
  return {
    clear,
    connect(layout: CliffLayout, capture: () => string) {
      run.disabled = false;
      output.textContent = "Ready for a clean walk.";
      if (!pending) return;
      pending = false;
      run.disabled = true;
      stop.disabled = false;
      section.dataset.result = "running";
      const canvas = document.querySelector("canvas") as HTMLCanvasElement;
      active = explore(layout, (code, down) =>
        canvas.dispatchEvent(
          new KeyboardEvent(down ? "keydown" : "keyup", {
            code,
            bubbles: true,
            cancelable: true,
          }),
        ),
      );
      const agent = active;
      let painted = -Infinity;
      return (now: number, frame: Readout) => {
        if (active !== agent) return;
        agent.update(now, frame, frame.paused ? journalTitle() : null);
        const report = agent.report();
        const { result, step, tick, inputs, timeout, failure } = report;
        if (result === "running" && now - painted < 120) return;
        painted = now;
        const last = failure?.lastInput ?? inputs.at(-1);
        const lines = [
          `${result} · ${step} · Tick ${tick}`,
          `${timeout} s limit · ${inputs.length} inputs${last ? ` · ${last.code} ${last.down ? "↓" : "↑"}` : ""}`,
        ];
        if (failure)
          lines.push(
            `${failure.reason} · ${failure.collision ?? "no contact"}`,
            `Position ${failure.position.map((n) => n.toFixed(2)).join(" / ")}`,
          );
        output.textContent = lines.join("\n");
        if (result === "running") return;
        active = undefined;
        section.dataset.result = result;
        run.disabled = false;
        stop.disabled = true;
        const data = {
          ...report,
          build: document.body.dataset.build,
          seed: layout.source.seed,
          revision: layout.source.contentRevision,
          blocked: layout.blocked,
          session: frame.sessionId,
          observation: frame.sighting,
          discoveries: frame.discoveries,
        };
        trace.href = URL.createObjectURL(
          new Blob([JSON.stringify(data, null, 2)], {
            type: "application/json",
          }),
        );
        trace.hidden = false;
        if (failure) {
          image.href = capture();
          image.hidden = false;
        }
      };
    },
  };
}
