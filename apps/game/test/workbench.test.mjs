import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import scene from "../src/fixtures/training-ground.json" with { type: "json" };
import { launchRunner } from "../src/workbench/runner.ts";
import { activateFirstLight } from "../src/world/first-light.ts";

function createClock() {
  const frames = new Map();
  let index = 0;
  return {
    requestAnimationFrame(fn) {
      frames.set(++index, fn);
      return index;
    },
    cancelAnimationFrame(id) {
      frames.delete(id);
    },
    take() {
      assert.equal(frames.size, 1);
      const [id, fn] = frames.entries().next().value;
      frames.delete(id);
      return fn;
    },
    get count() {
      return frames.size;
    },
  };
}
test("old fixture callbacks are inert across reset, switching, pause, resume and abort", () => {
  const clock = createClock(),
    ticks = [];
  const runner = launchRunner(clock, (tick) => ticks.push(tick));
  runner.start(scene, 17);
  const stale = clock.take();
  const ids = new Set();
  for (let i = 0; i < 12; i++) {
    const { id, scenario } = runner.session;
    assert.match(id, /^fixture-/);
    assert.equal(scenario.seed, 17);
    ids.add(id);
    runner.reset();
    stale(30 + i);
    assert.equal(clock.count, 1);
  }
  assert.equal(ids.size, 12);
  assert.deepEqual(ticks, []);
  clock.take()(100);
  clock.take()(150);
  assert.deepEqual(ticks, [0, 3]);
  const beforePause = clock.take();
  runner.pause();
  runner.resume();
  beforePause(500);
  clock.take()(1000);
  assert.deepEqual(ticks, [0, 3, 3]);
  const switched = clock.take();
  runner.select();
  assert.equal(runner.session, undefined);
  runner.start({ ...scene, id: "other" }, 42);
  switched(1200);
  assert.equal(runner.session.scenario.id, "other");
  const aborted = clock.take();
  runner.abort();
  aborted(1400);
  assert.equal(clock.count, 0);
  assert.equal(runner.phase, "aborted");
  assert.deepEqual(ticks, [0, 3, 3]);
});
test("invalid seeds cannot replace the active fixture", () => {
  const runner = launchRunner(createClock(), () => {});
  runner.start(scene, 0);
  const active = runner.session;
  for (const bad of [-1, NaN, 1.5, 2 ** 32]) {
    assert.throws(() => runner.start(scene, bad), RangeError);
    assert.equal(runner.session, active);
  }
  runner.abort();
});

test("the running fixture retains its authored landmarks and forest after reset", () => {
  const runner = launchRunner(createClock(), () => {});
  for (const [file, count] of [
    ["first-light", 32],
    ["first-light-dense", 64],
  ]) {
    const program = readFileSync(
      new URL(`../src/fixtures/${file}.openui`, import.meta.url),
      "utf8",
    );
    const source = activateFirstLight(null, program, 0).active.scenario;
    runner.start(source, 99);
    for (let i = 0; i < 3; i++) {
      const scene = runner.session.scenario;
      assert.equal(scene.forest?.count, count);
      assert.deepEqual(scene.landmarks, source.landmarks);
      assert.equal(scene.seed, 99);
      assert.equal(source.seed, 42);
      assert.ok(Object.isFrozen(scene));
      runner.reset();
    }
    runner.abort();
  }
});
