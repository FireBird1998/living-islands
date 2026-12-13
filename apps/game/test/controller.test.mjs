import assert from "node:assert/strict";
import test from "node:test";
import source from "../src/fixtures/training-ground.json" with { type: "json" };
import {
  createController,
  physicsReady,
} from "../src/simulation/controller.ts";

await physicsReady;
function setup(t) {
  const controller = createController(source);
  t.after(() => controller.dispose());
  return controller;
}
test("Rapier capsule hits the left pillar and stops without penetrating", (t) => {
  const c = setup(t);
  for (let i = 0; i < 90; i++) c.step(0, 1, 0, false);
  const hit = c.pose();
  console.log("pillar", hit);
  assert.ok(hit.z < -1.1 && hit.z > -1.31);
  assert.ok(hit.grounded);
  for (let i = 0; i < 30; i++) c.step(0, 0, 0, false);
  assert.ok(Math.abs(c.pose().z - hit.z) < 0.01);
});
test("camera-relative motion rotates and normalized diagonal speed matches", (t) => {
  const c = setup(t);
  const p = c.step(0, 1, Math.PI / 2, false);
  assert.ok(p.x < -0.055 && Math.abs(p.z) < 0.002);
  const q = c.step(1, 1, 0, false);
  assert.ok(Math.abs(Math.hypot(q.x - p.x, q.z - p.z) - 0.06) < 0.002);
});
test("a jump lands, ignores airborne presses and can repeat", (t) => {
  const c = setup(t);
  for (let repeat = 0; repeat < 2; repeat++) {
    const heights = [];
    for (let i = 0; i < 55; i++)
      heights.push(c.step(0, 0, 0, i === 0 || i === 13).y);
    console.log("apex", Math.max(...heights));
    assert.ok(Math.max(...heights) > 0.85 && Math.max(...heights) < 1.1);
    assert.ok(c.pose().grounded && c.pose().y < 0.03);
  }
});
test("the unsupported ledge falls back to the safe pad twice", (t) => {
  const c = setup(t);
  for (let fall = 1; fall <= 2; fall++) {
    let min = 0;
    for (let i = 0; i < 180 && c.pose().returns < fall; i++)
      min = Math.min(min, c.step(0, -1, 0, false).y);
    assert.ok(min < -2);
    const p = c.pose();
    console.log("return", p);
    assert.equal(p.returns, fall);
    assert.ok(Math.hypot(p.x, p.y, p.z) < 0.03 && p.grounded);
  }
});
