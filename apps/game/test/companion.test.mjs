import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cliffLayout } from "../src/simulation/cliff-layout.ts";
import { createCompanion } from "../src/simulation/companion.ts";
import { distance } from "../src/simulation/companion-path.ts";
import {
  createController,
  physicsReady,
} from "../src/simulation/controller.ts";
import { activateFirstLight } from "../src/world/first-light.ts";

const source = readFileSync(
  new URL("../src/fixtures/first-light-dense.openui", import.meta.url),
  "utf8",
);
const scene = activateFirstLight(null, source, 0).active.scenario;
await physicsReady;
function harness(layout) {
  const fox = createCompanion(layout);
  const states = new Set(),
    clips = new Set();
  let pose = fox.pose();
  function move(p, n = 1) {
    for (let i = 0; i < n; i++) {
      const prev = pose;
      pose = fox.step({ grounded: true, ...p });
      states.add(pose.state);
      clips.add(pose.clip);
      assert.ok(distance(prev, pose) <= 7.35 / 60 + 0.00001, "no teleport");
      for (const dx of [-0.2, 0.2])
        for (const dz of [-0.2, 0.2]) {
          assert.ok(
            layout.solids.some(
              (s) =>
                (s.kind === "bank" || s.kind === "deck") &&
                Math.abs(s.x - pose.x - dx) <= s.w / 2 &&
                Math.abs(s.z - pose.z - dz) <= s.d / 2,
            ),
            "off course",
          );
        }
      for (const s of layout.solids)
        if (s.kind !== "bank" && s.kind !== "deck")
          assert.ok(
            Math.abs(s.x - pose.x) > s.w / 2 + 0.2 ||
              Math.abs(s.z - pose.z) > s.d / 2 + 0.2,
            s.kind,
          );
    }
    return pose;
  }
  return { states, clips, move };
}

test("Lumi notices the patch, pauses to investigate, looks back and rejoins on a detour", () => {
  const h = harness(cliffLayout(scene));
  for (let i = 0; i <= 100; i++) h.move({ x: -i * 0.01, z: -i * 0.055 });
  h.move({ x: -1, z: -5.5 }, 180);
  for (const state of ["follow", "curiosity", "look-back", "rejoin", "wait"])
    assert.ok(h.states.has(state), state);
  for (const clip of ["Wait", "Follow", "LookBack", "Investigate"])
    assert.ok(h.clips.has(clip), clip);
  const end = { x: 5, z: -8 };
  assert.ok(distance(h.move(end, 180), end) < 1.5);
});
test("the explorer can arrive first and leave during an invitation", () => {
  const h = harness(cliffLayout(scene));
  const plant = { x: -3, z: -9 };
  assert.ok(distance(h.move(plant, 150), plant) < 1.5);
  assert.ok(!h.states.has("look-back"));
  const other = harness(cliffLayout(scene));
  for (let i = 0; i < 100; i++) other.move({ x: -1, z: -0.055 * i });
  assert.ok(other.states.has("curiosity"));
  // Reverse once Lumi has run ahead, then abandon the patch.
  const ahead = other.move({ x: -1, z: -5.445 }, 35);
  assert.ok(distance(ahead, { x: -1, z: -5.2 }) > 1.3);
  assert.equal(other.move({ x: -1, z: -5.2 }).state, "rejoin");
  assert.ok(!other.states.has("look-back"));
});
test("a bridge reversal leaves explorer poses identical and Lumi can return and cross again", () => {
  const layout = cliffLayout(scene);
  const walk = (h) => {
    const controller = createController(scene, layout.solids);
    const trace = [];
    try {
      for (const [x, z] of [
        [1, -12],
        [1, -17],
        [1, -11],
        [1, -22],
        [3, -29],
        [7, -30],
      ]) {
        let p = controller.pose();
        for (let i = 0; i < 320 && distance(p, { x, z }) > 0.1; i++) {
          p = controller.step(
            Math.abs(x - p.x) > 0.06 ? Math.sign(x - p.x) : 0,
            Math.abs(z - p.z) > 0.06 ? Math.sign(p.z - z) : 0,
            0,
            false,
          );
          trace.push(p);
          const friend = h?.move(p);
          if (friend && Math.abs(p.z + 17) < 4) {
            const gap = distance(friend, p);
            assert.ok(
              gap > 0.65,
              `bridge separation ${gap} at tick ${trace.length}`,
            );
          }
        }
        assert.ok(distance(p, { x, z }) < 0.11);
        assert.equal(p.returns, 0);
      }
      if (h) assert.ok(distance(h.move(trace.at(-1), 120), trace.at(-1)) < 1.5);
      return trace;
    } finally {
      controller.dispose();
    }
  };
  const h = harness(layout);
  const baseline = walk();
  const together = walk(h);
  assert.deepEqual(together, baseline);
  console.log("Matching Rapier ticks", baseline.length);
  assert.ok(h.states.has("rejoin"));
});
test("Lumi never passes a blocked bridge or cuts through the cottage", () => {
  for (const blocked of [true, false]) {
    const h = harness(cliffLayout(scene, blocked));
    const goal = { x: 7, z: -30 };
    const p = h.move(goal, 500);
    if (blocked) assert.ok(p.z > -17);
    else assert.ok(distance(p, goal) < 1.5, JSON.stringify(p));
  }
});

for (const speed of [3.6, 6.4])
  test(`a player overtaking on the way to the flowers at ${speed} m/s cancels the invitation`, () => {
    const layout = cliffLayout(scene);
    const h = harness(layout);
    const player = createController(scene, layout.solids);
    try {
      let arrived = false;
      for (let i = 0; i < 340; i++) {
        const { x, z } = player.pose();
        const p = player.step(
          Math.abs(x + 3) > 0.08 ? Math.sign(-3 - x) : 0,
          Math.abs(z + 9) > 0.08 ? Math.sign(z + 9) : 0,
          0,
          false,
          speed,
        );
        const fox = h.move(p);
        if (!arrived && distance(p, { x: -3, z: -9 }) < 1.5) {
          arrived = true;
          assert.ok(distance(fox, { x: -3, z: -9 }) > 1.5);
        }
      }
      assert.ok(arrived && h.states.has("curiosity"));
      assert.ok(!h.states.has("look-back"), "stale invitation");
    } finally {
      player.dispose();
    }
  });

test("a detour beside either bridge approach keeps Lumi with the explorer", () => {
  for (const speed of [3.6, 6.4]) {
    const layout = cliffLayout(scene);
    const h = harness(layout);
    const player = createController(scene, layout.solids);
    try {
      for (const [x, z] of [
        [6, -12],
        [1, -12],
        [1, -17],
        [1, -12],
        [-5, -12],
        [1, -12],
        [1, -22],
        [6, -22],
      ]) {
        let p = player.pose();
        for (let i = 0; i < 360 && distance(p, { x, z }) > 0.12; i++) {
          p = player.step(
            Math.abs(x - p.x) > 0.08 ? Math.sign(x - p.x) : 0,
            Math.abs(z - p.z) > 0.08 ? Math.sign(p.z - z) : 0,
            0,
            false,
            speed,
          );
          h.move(p);
        }
        assert.ok(distance(p, { x, z }) <= 0.12);
        const fox = h.move(p, 160);
        assert.ok(
          distance(fox, p) < 1.86,
          `detour to ${x},${z} leaves a gap of ${distance(fox, p)}`,
        );
      }
    } finally {
      player.dispose();
    }
  }
});

test("Lumi settles beside the explorer at the outlook and follows them away", () => {
  const h = harness(cliffLayout(scene));
  const vista = { x: 9, z: -38 };
  const resting = h.move(vista, 720);
  assert.equal(resting.clip, "Wait");
  assert.ok(
    Math.abs(resting.x - vista.x) > 1 && distance(resting, vista) < 1.5,
  );
  const still = h.move(vista, 120);
  assert.equal(still.travelled, resting.travelled);
  assert.equal(still.clip, "Wait");
  const sidestep = {
    x: vista.x + Math.sign(still.x - vista.x) * 0.42,
    z: vista.z,
  };
  const shifted = h.move(sidestep, 150);
  assert.ok(
    Math.abs(shifted.x - sidestep.x) > 1 && distance(shifted, sidestep) < 1.5,
  );
  assert.equal(shifted.clip, "Wait");
  const back = { x: 10, z: -31 };
  assert.ok(distance(h.move(back, 150), back) < 1.5);
});
