import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { meadowPlan } from "../src/rendering/meadow-plan.ts";
import { cliffLayout } from "../src/simulation/cliff-layout.ts";
import { activateFirstLight } from "../src/world/first-light.ts";

const source = readFileSync(
  new URL("../src/fixtures/first-light.openui", import.meta.url),
  "utf8",
);
const scene = activateFirstLight(null, source, 0).active.scenario;
test("Low thins the exact same rooted clusters without changing their scale or colour", () => {
  const layout = cliffLayout(scene),
    plan = meadowPlan(layout);
  const high = [...plan.patches("high")],
    low = [...plan.patches("low")];
  const lookup = new Map(high.map((p) => [p.x, p]));
  assert.ok(low.length > 2000 && high.length > low.length * 2.95);
  for (const p of low) assert.deepEqual(p, lookup.get(p.x));
  const other = meadowPlan(cliffLayout({ ...scene, seed: 1 }));
  assert.notDeepEqual(high[0], other.patches("high").next().value);
});
test("the planting strip leaves the trail, mill and observation point readable", () => {
  for (const seed of [0, 42, 4294967295]) {
    const layout = cliffLayout({ ...scene, seed }),
      plan = meadowPlan(layout);
    const [fx, , fz] = scene.landmarks.Observation.position;
    for (const [x, z] of layout.trail) assert.ok(plan.distance(x, z) < 1e-6);
    for (const { x, z, height, flower } of plan.patches("high")) {
      assert.ok(plan.distance(x, z) >= 1.14);
      if (Math.hypot(x - fx, z - fz) < 1.15) {
        assert.ok(height < 0.12);
        assert.equal(flower, false);
      }
      for (const solid of layout.solids.filter(
        (s) => s.kind === "wheel" || s.kind === "cottage",
      ))
        assert.ok(
          Math.abs(solid.x - x) > solid.w / 2 ||
            Math.abs(solid.z - z) > solid.d / 2,
        );
    }
  }
});
