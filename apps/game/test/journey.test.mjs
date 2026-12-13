import assert from "node:assert/strict";
import test from "node:test";
import { explore } from "../src/workbench/automated-explorer.ts";

const layout = {
  trail: [
    [0, 0],
    [0, 0],
    [0, -5],
  ],
  solids: [],
};
const pose = {
  x: 0,
  z: 0,
  yaw: 0,
  tick: 1,
  returns: 0,
  paused: false,
  discoveries: 0,
  sighting: "out-of-range",
};
test("abort releases held keys and ignores subsequent observations", () => {
  const edges = [];
  const agent = explore(layout, (...edge) => edges.push(edge));
  agent.update(0, pose, null);
  agent.abort();
  const before = structuredClone(agent.report());
  agent.update(1000, { ...pose, tick: 61 }, null);
  assert.deepEqual(agent.report(), before);
  assert.equal(before.result, "aborted");
  assert.deepEqual(edges, [
    ["KeyW", true],
    ["ShiftLeft", true],
    ["KeyW", false],
    ["ShiftLeft", false],
  ]);
});
test("a hidden observation cannot be collected and first failure stays fixed", () => {
  const agent = explore(layout, () => assert.fail("No input expected"));
  agent.update(0, { ...pose, z: -5, sighting: "occluded" }, null);
  const first = structuredClone(agent.report());
  assert.equal(first.failure.tick, 1);
  assert.equal(first.failure.reason, "Observation unavailable");
  agent.update(300, { ...pose, tick: 34, returns: 1 }, null);
  assert.deepEqual(agent.report(), first);
});
test("journal verification has a timeout even with frozen simulation ticks", () => {
  const agent = explore(layout, () => {});
  agent.update(0, { ...pose, z: -5, sighting: "visible" }, null);
  agent.update(16, { ...pose, discoveries: 1, tick: 2 }, null);
  agent.update(4210, { ...pose, tick: 2, paused: true, discoveries: 1 }, null);
  assert.equal(agent.report().failure.step, "Read journal");
  assert.equal(agent.report().failure.tick, 2);
});

test("a visible entry does not pass until Escape actually closes it", () => {
  const agent = explore(layout, () => {});
  agent.update(0, { ...pose, z: -5, sighting: "visible" }, null);
  agent.update(16, { ...pose, discoveries: 1, tick: 2 }, null);
  const frozen = { ...pose, tick: 2, paused: true, discoveries: 1 };
  agent.update(730, frozen, "Meadow butterfly");
  agent.update(900, frozen, "Meadow butterfly");
  assert.equal(agent.report().step, "Read journal");
  assert.equal(
    agent.report().inputs.filter((i) => i.down && i.code === "Escape").length,
    1,
  );
  agent.update(60000, frozen, "Meadow butterfly");
  assert.equal(agent.report().failure.reason, "Journal did not close");
  assert.equal(agent.report().failure.tick, 2);
});
