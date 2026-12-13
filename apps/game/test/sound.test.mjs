import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { bearing, surfaceAt } from "../src/audio/spatial.ts";
import { createExplorer } from "../src/rendering/explorer.ts";

test("the caption bearing follows the camera and stays centred at the source", () => {
  const ear = { x: 5, z: -4 },
    east = { x: 8, z: -4 };
  assert.deepEqual(bearing(ear, 0, east), {
    pan: 1,
    distance: 3,
    direction: "right",
  });
  assert.equal(bearing(ear, Math.PI, east).direction, "left");
  assert.equal(bearing(ear, Math.PI / 2, east).direction, "behind");
  assert.equal(bearing(ear, -Math.PI / 2, east).direction, "ahead");
  assert.ok(Math.abs(bearing(ear, -Math.PI / 2, ear).pan) < 0.001);
});
test("one surface is chosen at either seam from the actual collision deck", () => {
  const layout = { solids: [{ kind: "deck", x: 2, z: -15, w: 3, d: 8 }] };
  for (const side of [-1, 1]) {
    assert.equal(surfaceAt(layout, { x: 2, z: -15 + side * 4 }), "grass");
    assert.equal(surfaceAt(layout, { x: 2, z: -15 + side * 3.99 }), "wood");
  }
  assert.equal(surfaceAt(layout, { x: 4, z: -15 }), "grass");
});

test("foot strikes alternate at walk and run, with no steps in air, on reset or pushing a wall", async () => {
  const bytes = readFileSync(
    new URL("../assets/explorer.glb", import.meta.url),
  );
  const model = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    "",
  );
  const actor = createExplorer(model);
  try {
    for (const speed of [3.6, 6.2]) {
      actor.animate(0, true, 1 / 60, false, 0, true);
      assert.equal(actor.contact, undefined);
      const steps = [];
      for (let i = 0; i < 180; i++) {
        actor.root.position.z -= speed / 60;
        actor.animate(speed / 60, true);
        if (actor.contact) {
          assert.notEqual(steps.at(-1)?.side, actor.contact.side);
          steps.push(actor.contact);
        }
      }
      const expected = (3 * speed) / (speed === 3.6 ? 0.72 : 0.92);
      assert.ok(
        Math.abs(steps.length - expected) <= 2,
        JSON.stringify({ speed, expected, steps }),
      );
      for (let i = 0; i < 30; i++) {
        actor.animate(0, true);
        assert.equal(actor.contact, undefined);
        actor.animate(0.04, false);
        assert.equal(actor.contact, undefined);
      }
    }
  } finally {
    actor.dispose();
  }
});
