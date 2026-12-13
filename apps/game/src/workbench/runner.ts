import { FixedSession } from "../simulation/fixed-session.ts";
import type { Scenario } from "../simulation/scenario.ts";

import type { FirstLight } from "../world/first-light.ts";

type Projection = Scenario | FirstLight;
export type Phase = "ready" | "running" | "paused" | "aborted";
type Clock = Pick<Window, "requestAnimationFrame" | "cancelAnimationFrame">;

export function launchRunner(clock: Clock, report: (tick: number) => void) {
  let phase: Phase = "ready";
  let run: FixedSession | undefined;
  // FixedSession owns only the common simulation fields. Keep the authored
  // route and vegetation alongside that clock for replay and presentation.
  let active: Readonly<{ id: string; scenario: Projection }> | undefined;
  let pending: number | undefined;
  function cancel() {
    if (pending !== undefined) clock.cancelAnimationFrame(pending);
    pending = undefined;
  }
  function schedule(current: FixedSession) {
    const frame = clock.requestAnimationFrame((now) => {
      if (run !== current || phase !== "running" || frame !== pending) return;
      pending = undefined;
      current.frame(now, () => {});
      report(current.tick);
      if (run === current && phase === "running" && pending === undefined)
        schedule(current);
    });
    pending = frame;
  }
  function clear(next: "ready" | "aborted") {
    cancel();
    run?.dispose();
    run = undefined;
    active = undefined;
    phase = next;
  }
  function start(scene: Projection, seed: number) {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)
      throw new RangeError("Use a seed from 0 to 4294967295");
    const fresh = new FixedSession(`fixture-${crypto.randomUUID()}`, {
      ...scene,
      seed,
    });
    const scenario =
      "landmarks" in scene
        ? Object.freeze({ ...scene, seed })
        : fresh.session.scenario;
    clear("ready");
    active = Object.freeze({ id: fresh.session.id, scenario });
    run = fresh;
    phase = "running";
    schedule(fresh);
  }
  return {
    get phase() {
      return phase;
    },
    get tick() {
      return run?.tick ?? 0;
    },
    get session() {
      return active;
    },
    start,
    select: () => clear("ready"),
    abort: () => clear("aborted"),
    reset() {
      if (active) start(active.scenario, active.scenario.seed);
    },
    pause() {
      if (!run || phase !== "running") return;
      cancel();
      run.pause();
      phase = "paused";
    },
    resume() {
      if (!run || phase !== "paused") return;
      phase = "running";
      run.resume();
      schedule(run);
    },
  };
}
