import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  checkVisitorSkin,
  validateVisitor,
} from "../assets/validate-visitor.mjs";
import { cueTimes, encounter, flight } from "../src/simulation/encounter.ts";
import { activateFirstLight } from "../src/world/first-light.ts";

const source = readFileSync(
  new URL("../src/fixtures/first-light.openui", import.meta.url),
  "utf8",
);
const scene = activateFirstLight(null, source, 0).active.scenario;
test("one pass per walk starts on foot and continues when the explorer leaves", () => {
  const here = { x: 9, z: -38, grounded: true },
    away = { ...here, x: 10, z: -31 };
  for (const start of [100, 800]) {
    const step = encounter(scene);
    assert.equal(step(start - 5, here), undefined);
    assert.equal(step(start - 4, { ...away, grounded: false }), undefined);
    assert.equal(step(start - 3, here), undefined);
    assert.equal(step(start - 2, away), undefined);
    assert.equal(step(start - 1, { ...here, grounded: false }), undefined);
    const trace = new Map();
    for (let t = 0; t < 1200; t++) {
      const state = step(start + t, t > 0 && t < 940 ? away : here);
      assert.equal(state.start, start);
      if (!trace.has(state.cue)) trace.set(state.cue, t);
    }
    assert.deepEqual(Object.fromEntries(trace), cueTimes);
  }
});
test("the arc banks over the outlook and descends continuously into the cloud layer", () => {
  const last = flight(scene, cueTimes.gone);
  assert.ok(last.y < -7 && flight(scene, 0).y < -7 && flight(scene, 435).y > 4);
  for (let t = 1; t <= cueTimes.gone; t++) {
    const a = flight(scene, t - 1),
      b = flight(scene, t);
    assert.ok(a.x < b.x && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.1);
  }
});
test("the original bank clip loops and moves both fins and spine", async () => {
  await validateVisitor();
});

test("reject extra geometry, a bad fourth joint and incomplete weights", async () => {
  const bytes = readFileSync(
    new URL("../assets/driftwhale.glb", import.meta.url),
  );
  const { scene } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    "",
  );
  const skin = checkVisitorSkin(scene);
  const copy = skin.clone();
  scene.add(copy);
  assert.throws(() => checkVisitorSkin(scene), /one mesh/);
  scene.remove(copy);
  const { skinIndex, skinWeight } = skin.geometry.attributes;
  const original = skinIndex.getW(100);
  skinIndex.setW(100, skin.skeleton.bones.length);
  assert.throws(() => checkVisitorSkin(scene), /joint index/);
  skinIndex.setW(100, original);
  skinWeight.setX(100, 0.5);
  assert.throws(() => checkVisitorSkin(scene), /weight total/);
});
