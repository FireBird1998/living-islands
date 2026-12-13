import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { axis, newProfile, rebind } from "../src/play/profile.ts";
import { cliffLayout } from "../src/simulation/cliff-layout.ts";
import { physicsReady } from "../src/simulation/controller.ts";
import { createMotion } from "../src/simulation/motion.ts";
import { activateFirstLight } from "../src/world/first-light.ts";

const scene = activateFirstLight(
  null,
  readFileSync(
    new URL("../src/fixtures/first-light.openui", import.meta.url),
    "utf8",
  ),
  0,
).active.scenario;
const layout = cliffLayout(scene);
await physicsReady;

function run(source, fast) {
  const m = createMotion(scene, layout.solids);
  const trace = [];
  try {
    for (let tick = 1; tick <= 110; tick++) {
      const inputs = [];
      function push(action, value = 1, phase = "press") {
        inputs.push({ source, action, value, phase, tick });
      }
      if (tick === 1) {
        if (source === "keyboard") push("forward");
        else push("y", -1, "change");
        if (fast) push(source === "keyboard" ? "run" : "padRun");
      }
      if (tick === 12 || tick === 24) push("jump");
      if (tick === 41) {
        if (source === "keyboard") {
          push("forward", 0, "release");
          push("back");
        } else push("y", 1, "change");
      }
      if (tick === 66) m.clear();
      trace.push(m.step({ tick, inputs }));
    }
    return trace;
  } finally {
    m.dispose();
  }
}
test("recorded keyboard and stick edges replay the same run, airborne reverse and landing", () => {
  const trace = run("keyboard", true);
  assert.deepEqual(trace, run("keyboard", true));
  assert.deepEqual(trace, run("gamepad", true));
  const walk = run("keyboard", false);
  assert.ok(trace[39].z < walk[39].z - 1.3);
  assert.ok(trace[40].z > trace[39].z);
  assert.equal(trace[11].grounded, false);
  assert.equal(trace[52].grounded, true);
  assert.ok(Math.max(...trace.map((p) => p.y)) < 1.01);
  assert.ok(Math.abs(trace[65].z - trace.at(-1).z) < 0.001);
});

test("dead zone and remapping do not leak to another walk", () => {
  const a = newProfile();
  const b = newProfile();
  rebind(a.keys, "jump", "KeyW");
  rebind(a.buttons, "pause", 0);
  assert.equal(a.keys.forward, "Space");
  assert.equal(b.keys.forward, "KeyW");
  assert.equal(a.buttons.jump, 9);
  assert.equal(b.buttons.jump, 0);
  assert.equal(axis(0.18), 0);
  assert.equal(axis(-0.19, 0.25), 0);
  assert.equal(axis(NaN), 0);
  assert.equal(axis(-2), -1);
  assert.ok(Math.abs(axis(0.59) - 0.5) < 1e-10);
});
