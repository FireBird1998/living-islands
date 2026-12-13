import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import grove from "../assets/grove/grove.json" with { type: "json" };
import { measureScenery, validateGrove } from "../assets/validate-grove.mjs";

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

test("a lifted plank obstructs the deck even with all corners under the rails", async () => {
  const data = await readFile(
    new URL("../assets/grove/Footbridge.glb", import.meta.url),
  );
  const { scene } = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    "",
  );
  const positions = scene.children[0].geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const z = positions.getZ(i);
    if (
      Math.abs(positions.getX(i)) > 1.499 &&
      Math.abs(positions.getY(i)) < 0.0001 &&
      z > 0 &&
      z < 0.31
    )
      positions.setY(i, 0.57);
  }
  assert.throws(
    () =>
      measureScenery(
        scene,
        grove.models.find((m) => m.id === "Footbridge"),
      ),
    /deck obstruction/,
  );
});
