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

async function loadActor() {
  const bytes = readFileSync(
    new URL("../assets/explorer.glb", import.meta.url),
  );
  const model = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    "",
  );
  return createExplorer(model);
}
test("foot strikes alternate at walk and run, with no steps in air, on reset or pushing a wall", async () => {
  const actor = await loadActor();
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
      for (let i = 0; i < 15; i++) actor.animate(0, true);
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

import { axis } from "../src/play/profile.ts";
import { cliffLayout } from "../src/simulation/cliff-layout.ts";
import {
  createController,
  physicsReady,
} from "../src/simulation/controller.ts";
import { activateFirstLight } from "../src/world/first-light.ts";

test("a short walk still sounds when a swinging boot settles after release", async () => {
  const actor = await loadActor();
  try {
    let contacts = 0;
    for (let burst = 0; burst < 10; burst++) {
      for (let i = 0; i < 35; i++) {
        const travel = i < 5 ? 0.06 : 0;
        actor.root.position.z -= travel;
        actor.animate(travel, true);
        if (actor.contact) contacts++;
      }
    }
    console.log("settled", contacts);
    assert.ok(contacts >= 7 && contacts <= 10);
  } finally {
    actor.dispose();
  }
});
test("slow stick travel cannot turn pin adjustments into extra footsteps", async () => {
  await physicsReady;
  const scene = activateFirstLight(
    null,
    readFileSync(
      new URL("../src/fixtures/first-light.openui", import.meta.url),
      "utf8",
    ),
    0,
  ).active.scenario;
  for (const stick of [0.203, 0.237]) {
    const actor = await loadActor();
    const motion = createController(scene, cliffLayout(scene).solids);
    try {
      const contacts = [];
      let total = 0;
      for (let i = 0; i < 1320; i++) {
        const p = motion.step(0, i < 120 ? 0 : axis(stick, 0.18), 0, false);
        const root = actor.root.position;
        const d = Math.hypot(root.x - p.x, root.z - p.z);
        if (i >= 120) total += d;
        root.set(p.x, p.y, p.z);
        actor.animate(d, p.grounded);
        if (actor.contact) contacts.push(total);
      }
      console.log("slow", stick, total, contacts);
      assert.ok(Math.abs(contacts.length - total / 0.72) <= 1);
      for (let i = 1; i < contacts.length; i++)
        assert.ok(contacts[i] - contacts[i - 1] > 0.45);
    } finally {
      motion.dispose();
      actor.dispose();
    }
  }
});

test("the first short step sounds once whether the boot lands before or after stopping", async () => {
  for (const moving of [5, 6, 7]) {
    const actor = await loadActor();
    try {
      let strikes = 0;
      for (let i = 0; i < moving + 20; i++) {
        const d = i < moving ? 0.06 : 0;
        actor.root.position.z -= d;
        actor.animate(d, true);
        if (actor.contact) strikes++;
      }
      assert.equal(strikes, 1, "moving frames " + moving);
    } finally {
      actor.dispose();
    }
  }
});
