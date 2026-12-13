import assert from "node:assert/strict";
import test from "node:test";
import grove from "../assets/grove/grove.json" with { type: "json" };
import { validateGrove } from "../assets/validate-grove.mjs";

test("the six original scenery models have matching dimensions and pivots", async () => {
  const reports = await validateGrove();
  assert.equal(reports.length, 6);
  assert.ok(reports.find((r) => r.id === "Waterwheel").radius < 1.55);
});
test("a duplicate, shifted pivot and substituted geometry fail the handoff", async () => {
  const bad = structuredClone(grove);
  bad.models[1].id = bad.models[0].id;
  await assert.rejects(validateGrove(bad), /model identities/);
  const shifted = structuredClone(grove);
  shifted.models[1].origin = "ground-centre";
  await assert.rejects(validateGrove(shifted), /origin/);
  const wrong = structuredClone(grove);
  wrong.models[0].bounds[0][1] = 1;
  await assert.rejects(validateGrove(wrong), /unexpected bounds/);
});
