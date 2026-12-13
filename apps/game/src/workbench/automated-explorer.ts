import { english } from "../locales/en.ts";
import type { CliffLayout } from "../simulation/cliff-layout.ts";
import { tickRate } from "../simulation/fixed-session.ts";
import type { Readout } from "./inspector.ts";

type Sample = Pick<
  Readout,
  | "x"
  | "z"
  | "tick"
  | "yaw"
  | "sighting"
  | "discoveries"
  | "paused"
  | "cue"
  | "returns"
>;
type Result = "running" | "passed" | "failed" | "aborted";
type Edge = { tick: number; code: string; down: boolean };
const steps = [
  "Find flowers",
  "Observe",
  "Read journal",
  "Approach bridge",
  "Reach deck",
  "Cross bridge",
  "Leave deck",
  "Pass mill",
  "Clear cottage",
  "Approach falls",
  "Visit falls",
  "Reach outlook",
  "Watch pass",
  "Turn freely",
] as const;
const limits = [15, 3, 4, 12, 5, 12, 5, 12, 10, 10, 12, 12, 21, 4];

function obstruction(layout: CliffLayout, p: Sample) {
  return layout.solids.find(
    (s) =>
      s.kind !== "deck" &&
      s.kind !== "bank" &&
      Math.hypot(
        Math.max(0, Math.abs(s.x - p.x) - s.w / 2),
        Math.max(0, Math.abs(s.z - p.z) - s.d / 2),
      ) < 0.43,
  );
}

// Use the authored public trail for navigation. Read the current pose,
// observation and rendered journal. Only the keyboard adapter can act.
export function explore(
  layout: CliffLayout,
  send: (code: string, down: boolean) => void,
) {
  const held = new Set<string>();
  const inputs: Edge[] = [];
  const passed: { name: string; tick: number }[] = [];
  let result: Result = "running",
    i = 0,
    start = 0,
    lastMotion = 0,
    lastTick = 0,
    reading = 0,
    turn = 0;
  let closing = false;
  let best = Infinity;
  const cues = new Set<string>();
  let bankYaw: number | undefined,
    bankResponse = 0;
  let failure:
    | {
        step: string;
        tick: number;
        reason: string;
        position: number[];
        collision?: string;
        lastInput?: Edge;
      }
    | undefined;
  const step = () => steps[i];
  function key(code: string, down: boolean) {
    inputs.push({ tick: lastTick, code, down });
    send(code, down);
  }
  function press(code: string) {
    key(code, true);
    key(code, false);
  }
  function hold(...keys: string[]) {
    for (const code of held)
      if (!keys.includes(code)) {
        key(code, false);
        held.delete(code);
      }
    for (const code of keys)
      if (!held.has(code)) {
        held.add(code);
        key(code, true);
      }
  }
  function fail(p: Sample, reason: string) {
    failure = {
      step: step(),
      tick: p.tick,
      reason,
      position: [p.x, p.z],
      collision: obstruction(layout, p)?.kind,
      lastInput: inputs.at(-1),
    };
    result = "failed";
    hold();
  }
  function advance(p: Sample) {
    hold();
    passed.push({ name: step(), tick: p.tick });
    if (i === steps.length - 1) {
      result = "passed";
      return;
    }
    i++;
    lastMotion = start = p.tick;
    best = Infinity;
  }
  function update(now: number, p: Sample, entry: string | null) {
    if (result !== "running") return;
    lastTick = p.tick;
    if (p.returns) return fail(p, "Unexpected return to safety");
    if (i === 2) {
      // The journal pauses simulation ticks. Bound its own wait in real time.
      if (now - reading > limits[i] * 1000)
        return fail(
          p,
          closing
            ? "Journal did not close"
            : "Journal did not show one observation",
        );
      if (closing) {
        if (!p.paused && entry === null) advance(p);
        return;
      }
      if (
        p.paused &&
        entry === english.title &&
        p.discoveries === 1 &&
        now - reading > 640
      ) {
        closing = true;
        press("Escape");
      }
      return;
    }
    if (p.paused) {
      hold();
      return;
    }
    if (p.tick - start > limits[i] * tickRate) return fail(p, "Step timed out");
    if (i === 1) {
      if (p.discoveries === 1) {
        reading = now;
        press("KeyJ");
        advance(p);
      }
      return;
    }
    if (i === 12) {
      if (p.cue) cues.add(p.cue);
      if (p.cue === "bank") {
        bankYaw ??= p.yaw;
        bankResponse = bankYaw - p.yaw;
        if (bankResponse < 0.24) hold("ArrowRight");
        else hold();
      } else if (bankYaw !== undefined && bankResponse < 0.24)
        return fail(p, "Turn ignored during bank");
      if (p.cue === "gone") {
        if (!cues.has("rise") || !cues.has("bank"))
          return fail(p, "Incomplete encounter");
        turn = p.yaw;
        advance(p);
      }
      return;
    }
    if (i === 13) {
      if (Math.abs(p.yaw - turn) > 0.42 && p.discoveries === 1) advance(p);
      else hold("ArrowRight");
      return;
    }
    const [x, z] = layout.trail[i === 0 ? 2 : i];
    const dx = x - p.x,
      dz = z - p.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.29) {
      if (i === 0) {
        hold();
        if (p.sighting !== "visible") return fail(p, "Observation unavailable");
        press("KeyE");
      }
      advance(p);
      return;
    }
    if (distance < best - 0.04) {
      best = distance;
      lastMotion = p.tick;
    }
    const angle = Math.atan2(-dx, -dz) - p.yaw;
    const delta = Math.atan2(Math.sin(angle), Math.cos(angle));
    const keys: string[] = [];
    if (Math.abs(delta) > 0.07)
      keys.push(delta > 0 ? "ArrowLeft" : "ArrowRight");
    if (Math.abs(delta) < 0.35) {
      if (p.tick - lastMotion >= tickRate)
        return fail(p, "No forward progress");
      keys.push("KeyW");
      if (distance > 1.6) keys.push("ShiftLeft");
    } else lastMotion = p.tick;
    hold(...keys);
  }
  return {
    update,
    abort() {
      if (result === "running") {
        result = "aborted";
        hold();
      }
    },
    report() {
      return {
        result,
        step: step(),
        tick: lastTick,
        timeout: limits[i],
        inputs,
        bankResponse,
        cues: [...cues],
        passed,
        failure,
      };
    },
  };
}
export function journalTitle() {
  const entries = document.querySelectorAll(
    "dialog.field-book[open] article h2",
  );
  return entries.length === 1 ? entries[0].textContent : null;
}
