import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createExplorer } from "../src/rendering/explorer.ts";
import { cliffLayout } from "../src/simulation/cliff-layout.ts";
import {
  createController,
  physicsReady,
} from "../src/simulation/controller.ts";
import { activateFirstLight } from "../src/world/first-light.ts";

const program = readFileSync(
  new URL("../src/fixtures/first-light.openui", import.meta.url),
  "utf8",
);
const scene = activateFirstLight(null, program, 0).active.scenario;
const bytes = readFileSync(new URL("../assets/explorer.glb", import.meta.url));
await physicsReady;
test("supporting boots stay planted through a full reversal, stop and landing", async () => {
  const model = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    "",
  );
  const actor = createExplorer(model);
  const controller = createController(scene, cliffLayout(scene).solids);
  try {
    const feet = ["BootL", "BootR"].map((name) =>
      actor.root.getObjectByName(name),
    );
    const last = [null, null];
    let drift = 0,
      contacts = 0;
    const clips = new Set();
    for (let tick = 1; tick <= 132; tick++) {
      const p = controller.step(
        0,
        tick <= 20 ? 1 : tick <= 40 ? -1 : tick >= 110 ? 1 : 0,
        0,
        tick === 55,
      );
      const { root } = actor;
      const distance = Math.hypot(p.x - root.position.x, p.z - root.position.z);
      root.position.set(p.x, p.y, p.z);
      const delta = p.heading - root.rotation.y;
      const angle = Math.atan2(Math.sin(delta), Math.cos(delta));
      root.rotation.y += angle * (1 - Math.exp(-24 / 60));
      actor.animate(distance, p.grounded, 1 / 60, false, angle);
      clips.add(actor.clip);
      feet.forEach((foot, i) => {
        const position = foot.getWorldPosition(new Vector3());
        if (p.grounded && position.y - p.y < 0.102) {
          if (last[i]) {
            drift = Math.max(
              drift,
              Math.hypot(position.x - last[i].x, position.z - last[i].z),
            );
            contacts++;
          }
          last[i] = position;
        } else last[i] = null;
      });
    }
    console.log("Blended contact", { drift, contacts, clips: [...clips] });
    for (const name of ["Turn", "Walk", "Land", "Jump", "Fall", "Idle"])
      assert.ok(clips.has(name));
    assert.ok(contacts > 35);
    assert.ok(drift < 0.004, "planted slip in metres " + drift);
  } finally {
    actor.dispose();
    controller.dispose();
  }
});

import catalogue from "../assets/explorer.json" with { type: "json" };
import { measureExplorer } from "../assets/validate-character.mjs";

test("the handoff rejects a renamed skin, twisted emblem or scaled pack", async () => {
  const model = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    "",
  );
  const skin = model.scene.getObjectByName("ExplorerSkin");
  skin.name = "ExplorerSkim";
  assert.throws(() => measureExplorer(model, catalogue), /ExplorerSkin/);
  skin.name = "ExplorerSkin";
  const jump = model.animations.find((clip) => clip.name === "Jump");
  for (const trackName of ["Emblem.quaternion", "Pack.scale"]) {
    const track = jump.tracks.find((t) => t.name === trackName);
    assert.ok(track);
    const initial = track.values.slice();
    if (trackName.endsWith("scale")) track.values.fill(1.5);
    else
      for (let i = 0; i < track.values.length; i += 4)
        track.values.set([0.6, 0, 0, 0.8], i);
    assert.throws(() => measureExplorer(model, catalogue), /socket/);
    track.values.set(initial);
  }
});

test("a stop at different stride phases cannot kick a planted boot up for one frame", async () => {
  const model = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    "",
  );
  const actor = createExplorer(model);
  try {
    for (const frames of [110, 113, 116, 119, 122, 125, 128]) {
      actor.root.position.set(0, 0, 0);
      actor.animate(0, true, 1 / 60, false, 0, true);
      for (let i = 0; i < frames; i++) {
        actor.root.position.z -= 0.06;
        actor.animate(0.06, true, 1 / 60);
      }
      const feet = ["BootL", "BootR"].map((name) =>
        actor.root.getObjectByName(name),
      );
      const heights = feet.map(() => []);
      for (let i = 0; i < 30; i++) {
        actor.animate(0, true, 1 / 60);
        feet.forEach((foot, i) => {
          heights[i].push(foot.getWorldPosition(new Vector3()).y);
        });
      }
      for (const values of heights) {
        for (let i = 1; i < values.length - 1; i++)
          assert.ok(
            values[i] - Math.max(values[i - 1], values[i + 1]) < 0.013,
            JSON.stringify({ frames, values }),
          );
        assert.ok(Math.abs(values.at(-1) - 0.082) < 0.003);
      }
    }
  } finally {
    actor.dispose();
  }
});
