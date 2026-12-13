import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import catalogue from "../assets/lumi.json" with { type: "json" };
import { measureLumi, validateLumi } from "../assets/validate-lumi.mjs";
import { createLumi } from "../src/rendering/lumi.ts";

test("Lumi keeps contact and switches wait, follow and an interrupted fade without a pose jump", async () => {
  const report = await validateLumi();
  assert.equal(report.joints, 20);
  assert.equal(report.transition.jump, 0);
  assert.ok(report.measurements.Follow.maxDrift < 0.002);
});
async function loadLumi() {
  const data = await readFile(new URL("../assets/lumi.glb", import.meta.url));
  const asset = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    "",
  );
  return asset;
}
async function tamper(joint, property) {
  const asset = await loadLumi();
  const clip = asset.animations.find((c) => c.name === "Follow");
  const track = clip.tracks.find((t) => t.name === `${joint}.${property}`);
  assert.ok(track);
  const size = track.getValueSize();
  for (let i = size; i < track.values.length; i += size)
    track.values.copyWithin(i, 0, size);
  return () => measureLumi(asset, catalogue);
}
test("a frozen ear, tail, gaze or paw cannot pass handoff", async () => {
  for (const joint of ["EarL", "EarR", "Brush", "Tail"])
    assert.throws(await tamper(joint, "quaternion"), /ears and tail/);
  assert.throws(await tamper("EyeR", "position"), /eye motion/);
  assert.throws(await tamper("PawForeR", "quaternion"), /paw tilt/);
});

test("a duplicate skin or incorrect rigid joint weights fail validation", async () => {
  const asset = await loadLumi();
  const skin = asset.scene.getObjectByName("LumiSkin");
  const copy = skin.clone();
  copy.name = "LumiCopy";
  asset.scene.add(copy);
  assert.throws(() => measureLumi(asset, catalogue), /one mesh/);
  copy.removeFromParent();
  const { skinWeight, skinIndex } = skin.geometry.attributes;
  skinWeight.setY(1, 0.2);
  assert.throws(() => measureLumi(asset, catalogue), /rigid weight/);
  skinWeight.setY(1, 0);
  skinIndex.setZ(1, 99);
  assert.throws(() => measureLumi(asset, catalogue), /joint index/);
});

test("the route advances Lumi by a full stride at sprint speed and releases the glance", async () => {
  const asset = await loadLumi();
  const actor = createLumi(asset);
  const pose = { x: 0, z: 0, heading: 0, travelled: 0, clip: "Follow" };
  const paw = asset.scene.getObjectByName("PawForeL");
  for (let i = 0; i < 30; i++) actor.show(pose, pose, 1, 1 / 60, false, false);
  const localPaw = () =>
    actor.root.worldToLocal(paw.getWorldPosition(paw.position.clone()));
  const start = localPaw();
  for (let i = 0; i < 4; i++) {
    pose.travelled += 0.12;
    pose.z += 0.12;
    actor.show(pose, pose, 1, 1 / 60, false, false);
    if (i === 1) assert.ok(start.distanceTo(localPaw()) > 0.01);
  }
  assert.ok(start.distanceTo(localPaw()) < 0.0001);
  assert.equal(actor.root.position.z, 0.48);
  pose.clip = "Wait";
  for (let i = 0; i < 45; i++) actor.show(pose, pose, 1, 1 / 60, true, false);
  assert.ok(actor.pitch < -0.5);
  for (let i = 0; i < 60; i++) actor.show(pose, pose, 1, 1 / 60, false, false);
  assert.ok(Math.abs(actor.pitch) < 0.001);
  actor.dispose();
});
