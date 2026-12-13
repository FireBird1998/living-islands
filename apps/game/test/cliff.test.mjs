import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cliffLayout } from "../src/simulation/cliff-layout.ts";
import {
  createController,
  physicsReady,
} from "../src/simulation/controller.ts";
import { activateFirstLight } from "../src/world/first-light.ts";

const source = readFileSync(
  new URL("../src/fixtures/first-light.openui", import.meta.url),
  "utf8",
);
const scene = activateFirstLight(null, source, 0).active.scenario;
await physicsReady;
function walk(actor, x, z) {
  for (let i = 0; i < 420; i++) {
    const pose = actor.pose();
    const dx = x - pose.x,
      dz = z - pose.z,
      distance = Math.hypot(dx, dz);
    if (distance < 0.09) return true;
    actor.step(dx / distance, -dz / distance, 0, false);
  }
  return false;
}
test("both banks, all stops and the return trip are connected on foot", () => {
  const layout = cliffLayout(scene);
  const actor = createController(scene, layout.solids);
  try {
    const route = layout.trail.slice(1);
    for (const [x, z] of [...route, ...route.slice().reverse()]) {
      assert.ok(
        walk(actor, x, z),
        JSON.stringify({ goal: [x, z], pose: actor.pose() }),
      );
      assert.equal(actor.pose().returns, 0);
      assert.equal(actor.pose().grounded, true);
    }
  } finally {
    actor.dispose();
  }
});
test("both rails hold, stepping off the ridge returns to safe footing", () => {
  for (const side of [-1, 1]) {
    const actor = createController(scene, cliffLayout(scene).solids);
    try {
      assert.ok(walk(actor, 1, -17));
      for (let i = 0; i < 55; i++) actor.step(side, 0, 0, false);
      const p = actor.pose();
      assert.ok((p.x - 1) * side > 1 && Math.abs(p.x - 1) < 1.2 && p.grounded);
      assert.ok(walk(actor, 1, 0));
      for (let i = 0; i < 200 && actor.pose().returns === 0; i++)
        actor.step(0, -1, 0, false);
      assert.equal(actor.pose().returns, 1);
      assert.ok(
        Math.abs(actor.pose().x - 1) < 0.15 &&
          actor.pose().z > 3.3 &&
          actor.pose().z < 3.5,
      );
      assert.ok(actor.pose().grounded);
    } finally {
      actor.dispose();
    }
  }
});
test("a deliberate barrier stops the same walk on the bridge", () => {
  const route = cliffLayout(scene, true);
  const actor = createController(scene, route.solids);
  try {
    assert.ok(walk(actor, 1, -14));
    assert.equal(walk(actor, 1, -21), false);
    assert.ok(actor.pose().z > -17 && actor.pose().z < -16);
    assert.equal(actor.pose().returns, 0);
    console.log("Blocked at crossing", actor.pose());
  } finally {
    actor.dispose();
  }
});

test("the cottage doorway, waterfall pool and flowers are approachable on the dense route", () => {
  const program = readFileSync(
    new URL("../src/fixtures/first-light-dense.openui", import.meta.url),
    "utf8",
  );
  const grove = activateFirstLight(null, program, 0).active.scenario;
  const layout = cliffLayout(grove);
  assert.equal(layout.solids.filter((s) => s.kind === "trunk").length, 64);
  const actor = createController(grove, layout.solids);
  try {
    for (const [x, z] of [
      [-3, -9],
      [1, -12],
      [1, -22],
      [7, -23.4],
      [3, -23],
      [3, -30],
      [10, -30],
      [11.8, -29],
      [10, -29],
      [9, -38],
    ]) {
      assert.ok(
        walk(actor, x, z),
        JSON.stringify({ x, z, pose: actor.pose() }),
      );
      assert.ok(actor.pose().grounded);
      assert.equal(actor.pose().returns, 0);
    }
  } finally {
    actor.dispose();
  }
});

test("an infeasible edit preserves the active cliff and names the anchor", () => {
  const current = activateFirstLight(null, source, 0).active;
  for (const [before, after, anchor] of [
    ["1, -17", "1, 4", /footbridge/],
    ["1, -17", "20, -17", /footbridge/],
    ["9, -38", "10, -31", /outlook/],
    ["9, -38", "10, -5", /outlook/],
    ["-3, -9", "-1.4, -1", /flower-patch/],
    ["-3, -9", "7, -9", /flower-patch/],
    ["-3, -9", "6.5, -9", /flower-patch/],
  ]) {
    const result = activateFirstLight(
      current,
      source.replace(before, after),
      1,
    );
    assert.equal(result.accepted, false, after);
    assert.equal(result.active, current);
    assert.match(result.diagnostic, anchor);
  }
});

test("missed jumps beyond the outlook restore supported far-bank footing twice", () => {
  const layout = cliffLayout(scene);
  const actor = createController(scene, layout.solids);
  try {
    for (const [x, z] of layout.trail.slice(1)) assert.ok(walk(actor, x, z));
    for (let attempt = 1; attempt <= 2; attempt++) {
      for (let i = 0; i < 100 && actor.pose().returns < attempt; i++)
        actor.step(0, 1, 0, i === 0, 6.4);
      const p = actor.pose();
      assert.equal(p.returns, attempt);
      assert.ok(
        p.grounded && p.z < -37.5 && p.z >= -40.5 && Math.abs(p.x - 9) < 0.15,
        JSON.stringify(p),
      );
    }
  } finally {
    actor.dispose();
  }
});
