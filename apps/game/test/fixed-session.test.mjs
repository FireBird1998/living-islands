import assert from "node:assert/strict";
import test from "node:test";
import source from "../src/fixtures/training-ground.json" with { type: "json" };
import { FixedSession } from "../src/simulation/fixed-session.ts";

const press = {
  action: "inspect",
  source: "keyboard",
  phase: "press",
  value: 1,
};
const release = { ...press, phase: "release", value: 0 };
const intent = {
  sessionId: "run",
  requestId: "a",
  actor: "start",
  action: "inspect",
  target: "stone",
  expectedRevision: 0,
  args: {},
};
const trace = [
  { ...press, tick: 1 },
  { ...press, tick: 2 },
  { ...release, tick: 3 },
  { ...press, tick: 3 },
  { ...release, tick: 8 },
  { ...press, source: "gamepad", tick: 59 },
];

function replay(hz) {
  const driver = new FixedSession("run", source);
  for (const item of trace) assert.ok(driver.queue(item));
  const consumed = [];
  for (let n = 0; n <= hz; n++) {
    driver.frame((1000 * n) / hz, ({ tick, inputs }) => {
      for (const input of inputs) {
        consumed.push([tick, input.phase]);
        if (input.phase === "press") {
          const result = driver.apply({
            ...intent,
            requestId: String(tick),
            expectedRevision: driver.session.revision,
          });
          assert.equal(result.accepted, true);
        }
      }
    });
  }
  return {
    ticks: driver.tick,
    consumed,
    events: driver.events,
    revision: driver.session.revision,
  };
}

test("one second of the same trace produces identical ordered events", () => {
  const baseline = replay(60);
  assert.equal(baseline.ticks, 60);
  assert.equal(baseline.revision, 3);
  assert.deepEqual(baseline.consumed, [
    [1, "press"],
    [3, "release"],
    [3, "press"],
    [8, "release"],
    [59, "press"],
  ]);
  assert.deepEqual(
    baseline.events.map((e) => e.tick),
    [1, 3, 59],
  );
  for (const hz of [30, 120]) assert.deepEqual(replay(hz), baseline);
  console.log("seed", source.seed, "30/60/120 Hz", JSON.stringify(baseline));
});

test("a short tap survives render-only frames and each edge is consumed once", () => {
  const driver = new FixedSession("run", source);
  const edges = [];
  const step = ({ inputs }) => edges.push(...inputs);
  driver.frame(0, step);
  driver.queue(press);
  driver.frame(8, step);
  assert.deepEqual(edges, []);
  driver.queue(release);
  driver.queue(release);
  driver.frame(34, step);
  assert.deepEqual(edges, [
    { ...press, tick: 1 },
    { ...release, tick: 1 },
  ]);
  assert.equal(driver.queue({ ...press, tick: 1 }), false);
});

test("duplicate and stale commands cannot commit an event", () => {
  const driver = new FixedSession("run", source);
  for (const patch of [
    { action: "other" },
    { actor: "unknown" },
    { target: "unknown" },
  ]) {
    assert.equal(driver.apply({ ...intent, ...patch }).accepted, false);
  }
  assert.equal(driver.apply(intent).accepted, true);
  assert.equal(
    driver.apply({ ...intent, requestId: "b" }).reason,
    "stale-revision",
  );
  assert.equal(
    driver.apply({ ...intent, expectedRevision: 1 }).reason,
    "invalid-or-duplicate-request",
  );
  assert.equal(driver.events.length, 1);
  assert.equal(driver.session.revision, 1);
});

test("pause clears pressed and queued input, fractional time and hidden backlog", () => {
  const driver = new FixedSession("run", source);
  const inputs = [];
  const step = (data) => inputs.push(...data.inputs);
  driver.frame(0, step);
  driver.queue(press);
  driver.frame(31, step);
  driver.queue(release);
  driver.pause();
  assert.equal(driver.apply(intent).reason, "paused");
  assert.equal(driver.queue(press), false);
  driver.frame(120000, assert.fail);
  driver.resume();
  driver.frame(130000, assert.fail);
  driver.frame(130010, assert.fail);
  driver.frame(130017, step);
  assert.equal(driver.tick, 2);
  assert.equal(inputs.length, 1);
  driver.queue(press);
  driver.frame(130035, step);
  assert.equal(inputs.length, 2);
});

test("a visible stall drops excess wall time without skipping simulated ticks", () => {
  const driver = new FixedSession("run", source);
  driver.frame(0, assert.fail);
  const ticks = [];
  const step = (data) => ticks.push(data.tick);
  assert.deepEqual(driver.frame(1000, step), {
    steps: 5,
    dropped: 55,
    alpha: 0,
  });
  driver.frame(1000, assert.fail);
  driver.frame(1017, step);
  assert.deepEqual(ticks, [1, 2, 3, 4, 5, 6]);
});

test("reset invalidates both the old driver and old callbacks", () => {
  const old = new FixedSession("run", source);
  old.apply(intent);
  old.queue(press);
  const next = old.reset();
  old.resume();
  assert.equal(old.apply(intent).reason, "disposed");
  assert.equal(old.queue(press), false);
  assert.deepEqual(old.events, []);
  old.frame(1000, assert.fail);
  assert.equal(next.apply(intent).reason, "stale-session");
  assert.equal(next.tick, 0);
  assert.equal(next.session.revision, 0);
  assert.deepEqual(next.session.scenario, source);
  assert.deepEqual(next.events, []);
});

test("gamepad changes coalesce without suppressing other sources", () => {
  const driver = new FixedSession("run", source);
  const change = { ...press, source: "gamepad", phase: "change", value: 0.5 };
  driver.frame(0, assert.fail);
  driver.queue(change);
  driver.queue(change);
  driver.queue(press);
  driver.queue({ ...change, value: 0 });
  assert.equal(driver.queue({ ...change, value: NaN }), false);
  driver.frame(17, ({ inputs }) =>
    assert.deepEqual(
      inputs.map((i) => i.value),
      [0.5, 1, 0],
    ),
  );
});

test("a pause inside a tick stops the current catch-up batch", () => {
  const driver = new FixedSession("run", source);
  driver.frame(0, assert.fail);
  driver.frame(200, () => driver.pause());
  assert.equal(driver.tick, 1);
  driver.resume();
  driver.frame(2000, assert.fail);
});

test("readers cannot rewrite revisions, fixture data or event history", () => {
  const driver = new FixedSession("run", source);
  assert.equal(driver.apply(intent).accepted, true);
  assert.throws(() => {
    driver.session.revision = 0;
  }, TypeError);
  assert.throws(() => {
    driver.session.scenario.entities[0].position[0] = 3;
  }, TypeError);
  assert.throws(() => {
    driver.events[0].target = "fake";
  }, TypeError);
  assert.equal(
    driver.apply({ ...intent, requestId: "b" }).reason,
    "stale-revision",
  );
  assert.equal(driver.events.length, 1);
});

test("immediate resume cannot restore the interrupted batch", () => {
  const driver = new FixedSession("run", source);
  driver.frame(0, assert.fail);
  driver.frame(100, () => {
    driver.pause();
    driver.resume();
  });
  assert.equal(driver.tick, 1);
  driver.frame(2000, assert.fail);
});

test("queued input preserves exactly the normalized fields it validated", () => {
  const driver = new FixedSession("run", source);
  let reads = 0;
  const input = Object.create(press, {
    value: { get: () => (++reads === 1 ? 1 : NaN) },
  });
  driver.frame(0, assert.fail);
  assert.equal(driver.queue(input), true);
  driver.frame(17, ({ inputs }) =>
    assert.deepEqual(inputs, [{ ...press, tick: 1 }]),
  );
  assert.equal(reads, 1);
});

test("a nested command cannot commit twice at the same revision", () => {
  const driver = new FixedSession("run", source);
  const outer = {
    ...intent,
    get actor() {
      assert.equal(
        driver.apply({ ...intent, requestId: "nested" }).accepted,
        true,
      );
      return intent.actor;
    },
  };
  assert.equal(driver.apply(outer).reason, "stale-revision");
  assert.deepEqual(
    driver.events.map((e) => e.id),
    ["run/nested"],
  );
  assert.equal(driver.session.revision, 1);
});
